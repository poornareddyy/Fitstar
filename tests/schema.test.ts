import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { readFileSync } from 'node:fs'
import { calculate, startProfile, targetsForCalories } from '../lib/engine'

test('migration, repeated import, portion snapshots, owner isolation and atomic writes', async () => {
  const db = new PGlite({ extensions: { pg_trgm } })
  const a = '00000000-1234-4000-b000-000000000001',
    b = a.replace(/1$/, '2')
  await db.exec(`create role authenticated; create role anon; create role service_role;
 create schema auth; grant usage on schema auth to authenticated;
 create table auth.users(id uuid primary key);
 insert into auth.users values('${a}'),('${b}');
 create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid')::uuid$$;`)
  for (const path of [
    'migrations/001_fitstar',
    'seed',
    'migrations/002_personal_recipes',
    'migrations/003_weekly_nutrition_plans',
    'migrations/004_food_references',
    'catalog',
    'seed',
  ])
    await db.exec(readFileSync('supabase/' + path + '.sql', 'utf8'))
  const count = async (table: string) =>
    (await db.query('select count(*)::int as n from ' + table)).rows[0] as { n: number }
  assert.equal(
    (await count('foods')).n,
    JSON.parse(readFileSync('public/catalog.json', 'utf8')).length + 137,
  )
  await db.exec(`set role authenticated; set app.uid='${a}';
 insert into user_profiles(user_id,name,age,sex,height_cm,weight_kg,target_kg,activity,diet_type,weeks,start_date,targets)
 values(auth.uid(),'A',30,'Female',165,66,60,'Sedentary','Vegetarian',15,current_date,'{}');`)
  const portion = { id: a, food_id: 'roti', unit: 'medium roti', quantity: 2 }
  const log = (items: unknown[]) =>
    db.query("select log_food(current_date,'Lunch',$1::jsonb)", [JSON.stringify(items)])
  await log([portion])
  await db.query("select save_combo($1,'Two rotis',$2::jsonb)", [a, JSON.stringify([portion])])
  assert.deepEqual(
    (await db.query("select grams::int g,(totals->>'calories')::real k from meal_log_items")).rows,
    [{ g: 70, k: 192.5 }],
  )
  await assert.rejects(
    log([
      { ...portion, id: b },
      { ...portion, id: crypto.randomUUID(), unit: 'bad' },
    ]),
  )
  assert.equal((await count('meal_log_items')).n, 1)
  await assert.rejects(
    db.query("select log_food(current_date,'Lunch',$1::jsonb,true)", [
      JSON.stringify([{ ...portion, id: crypto.randomUUID() }]),
    ]),
    /already contains food/,
  )
  await db.exec(
    "reset role; update foods set calories_per_100g=500, serving_units=jsonb_set(serving_units, '{medium roti}', '40') where id='roti'; set role authenticated",
  )
  await db.query('update meal_log_items set quantity=3 where id=$1', [a])
  assert.deepEqual(
    (await db.query("select grams::int g,(totals->>'calories')::real k from meal_log_items")).rows,
    [{ g: 105, k: 288.75 }],
  )
  const ingredients = [{ food_id: 'roti', unit: 'g', quantity: 100 }]
  const recipe = (
    await db.query(
      `insert into personal_recipes(id,user_id,name,cooked_grams,serving_grams,serving_label,ingredients)
    values($1,auth.uid(),'Roti wrap',200,100,'piece',$2::jsonb)
    returning diet_type,(nutrition->>'calories')::float8 kcal`,
      [b, JSON.stringify(ingredients)],
    )
  ).rows[0]
  assert.deepEqual(recipe, { diet_type: 'Vegan', kcal: 250 })
  const recipePortion = { id: crypto.randomUUID(), recipe_id: b, unit: 'piece', quantity: 1 }
  await log([recipePortion])
  await db.query("select save_combo($1,'Wrap',$2::jsonb)", [b, JSON.stringify([recipePortion])])
  assert.deepEqual(
    (
      await db.query(
        "select grams::int g,(totals->>'calories')::real k from meal_log_items where recipe_id=$1",
        [b],
      )
    ).rows,
    [{ g: 100, k: 250 }],
  )
  const missingID = crypto.randomUUID()
  const mixed = await db.query(
    `insert into personal_recipes(id,user_id,name,cooked_grams,serving_grams,serving_label,ingredients)
      values($1,auth.uid(),'Nutrition test',200,100,'bowl',$2::jsonb)
      returning diet_type,nutrition->'b12' as b12,nutrition->'fiber' as fiber,
         (nutrition->>'protein')::numeric>0 as measured`,
    [
      missingID,
      JSON.stringify(
        ['indb-asc144', 'cofid-13-145', 'roti'].map((food_id) => ({ food_id, unit: 'g', quantity: 60 })),
      ),
    ],
  )
  assert.deepEqual(mixed.rows, [{ diet_type: null, b12: null, fiber: null, measured: true }])
  const mixedEntry = crypto.randomUUID()
  await log([{ id: mixedEntry, recipe_id: missingID, unit: 'bowl', quantity: 1 }])
  await db.query('update meal_log_items set quantity=2 where id=$1', [mixedEntry])
  assert.deepEqual(
    (
      await db.query(
        "select totals ? 'b12' as has_key,totals->'b12' as b12,(totals->>'calories')::numeric>0 as kcal from meal_log_items where id=$1",
        [mixedEntry],
      )
    ).rows,
    [{ has_key: true, b12: null, kcal: true }],
  )
  await assert.rejects(db.exec('delete from foods'))
  await db.exec(`set app.uid='${b}'`)
  for (const t of [
    'user_profiles',
    'meal_logs',
    'meal_log_items',
    'combo_items',
    'saved_combos',
    'personal_recipes',
  ])
    assert.equal((await count(t)).n, 0)
  await assert.rejects(db.exec(`insert into daily_checklists(user_id,date) values('${a}',current_date)`))
  await db.exec(`insert into user_profiles(user_id,name,age,sex,height_cm,weight_kg,target_kg,activity,diet_type,weeks,start_date,targets)
    values(auth.uid(),'B',30,'Female',165,66,60,'Sedentary','Vegetarian',15,current_date,'{}');`)
  await assert.rejects(log([{ ...recipePortion, id: crypto.randomUUID() }]))
  assert.equal((await count('meal_logs')).n, 0)
  const profile = {
    ...startProfile(),
    name: 'B',
    sex: 'Female' as const,
    height_cm: 165,
    weight_kg: 66,
    target_kg: 60,
    age: 30,
    weeks: 15,
    activity: 'Moderately Active' as const,
  }
  const initial = calculate(profile)
  const adjusted = targetsForCalories(profile, initial.targets.calories - 100)
  await db.query(
    "update user_profiles set targets=$1::jsonb, start_date=timezone('Asia/Kolkata',now())::date-45",
    [JSON.stringify(initial)],
  )
  const applyPlan = (targets: object, daysAgo = 7) =>
    db.query(
      "select apply_weekly_plan(date_trunc('week', timezone('Asia/Kolkata', now()))::date - $1::int, $2::jsonb)",
      [daysAgo, JSON.stringify(targets)],
    )
  await assert.rejects(applyPlan(adjusted, 14), /week has changed/)
  await assert.rejects(applyPlan({ ...adjusted, calories: 1100 }), /no longer matches/)
  await applyPlan(adjusted)
  await applyPlan(adjusted)
  assert.equal((await count('nutrition_plans')).n, 1)
  await assert.rejects(applyPlan(initial.targets), /already been applied/)
  const start = (await db.query<{ date: string }>('select start_date::text as date from user_profiles'))
    .rows[0].date
  const edited = { ...profile, target_kg: 62 }
  await db.query('select update_nutrition_profile($1::jsonb,$2::jsonb,$3::jsonb)', [
    JSON.stringify(edited),
    JSON.stringify(calculate(edited)),
    JSON.stringify([{ effective_date: start, targets: initial.targets }]),
  ])
  assert.equal((await count('nutrition_plans')).n, 2)
  assert.equal(
    (
      await db.query<{ n: number }>(
        'select count(*)::int as n from nutrition_plans where review_week_start is not null',
      )
    ).rows[0].n,
    1,
  )
  await db.exec(`set app.uid='${a}'`)
  assert.equal((await count('nutrition_plans')).n, 0)
  await db.exec(`reset role; delete from auth.users where id='${a}'`)
  assert.equal((await count('personal_recipes')).n, 0)
  await db.close()
})
