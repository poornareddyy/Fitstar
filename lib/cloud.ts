import { createClient } from '@supabase/supabase-js'
import {
  type Food,
  type Store,
  calculate,
  type Meal,
  type Item,
  type NutritionPlan,
  type Portion,
  type Profile,
  emptyStore,
} from './engine'
import { type Mutation } from './store'

import { getRecipeId, recipeFoodId, type Recipe } from './food-planning'

type StoredPortion = { food_id: string | null; recipe_id: string | null; unit: string; quantity: number }

function encodePortion({ food_id, unit, quantity }: Portion): StoredPortion {
  const recipe_id = getRecipeId(food_id)
  return { food_id: recipe_id ? null : food_id, recipe_id, unit, quantity }
}

function decodePortion(row: StoredPortion): Portion {
  return {
    food_id: row.recipe_id ? recipeFoodId(row.recipe_id) : row.food_id!,
    unit: row.unit,
    quantity: row.quantity,
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
export const cloud = url && anon ? createClient(url, anon) : null
// Use stable ordering and bounded concurrency for large reference tables.
async function all(table: string, sort = 'id', columns = '*') {
  const size = 500
  const page = async (offset: number) => {
    const { data, count, error } = await cloud!
      .from(table)
      .select(columns, offset === 0 ? { count: 'exact' } : {})
      .order(sort)
      .range(offset, offset + size - 1)
    if (error) throw error
    return { data, count }
  }
  const { data: rows, count } = await page(0)
  const total = count ?? rows.length
  for (let offset = size; offset < total; offset += size * 5) {
    const batch = Array.from({ length: Math.min(5, Math.ceil((total - offset) / size)) }, (_, i) =>
      page(offset + i * size),
    )
    for (const next of await Promise.all(batch)) rows.push(...next.data)
  }
  if (rows.length !== total) throw Error('Some records could not be loaded. Please reload.')
  return rows as unknown as Record<string, any>[]
}
export async function readCloud() {
  const { data, error } = await cloud!.from('user_profiles').select('*').maybeSingle()
  if (error) throw error
  const foods = (await all('foods')) as Food[]
  if (!foods.length) throw Error('The food catalogue is empty. Apply supabase/seed.sql.')
  if (!data) return { foods, store: null }
  const { user_id, targets, created_at, ...p } = data
  const s = emptyStore(p as Profile)
  const [logs, items, checks, weights, combos, recipes, nutritionPlans] = await Promise.all([
    all('meal_logs'),
    all('meal_log_items'),
    all('daily_checklists', 'date'),
    all('weight_logs', 'date'),
    all('saved_combos', 'id', 'id,name,combo_items(food_id,recipe_id,unit,quantity)'),
    all('personal_recipes'),
    all('nutrition_plans', 'effective_date', 'effective_date,review_week_start,targets'),
  ])
  const parents = Object.fromEntries(logs.map((l) => [l.id, l]))
  for (const i of items.sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const l = parents[i.meal_id]
    if (!l) continue
    const day = (s.diary[l.date] ??= {})
    ;(day[l.meal_type as Meal] ??= []).push({ ...i, ...decodePortion(i as StoredPortion) } as Item)
  }
  s.weights = weights as Store['weights']
  s.habits = Object.fromEntries(checks.map(({ date, ...h }) => [date, h]))
  s.combos = combos.map((c) => ({
    id: c.id,
    name: c.name,
    items: (c.combo_items as StoredPortion[]).map(decodePortion),
  }))
  s.recipes = recipes as Recipe[]
  s.nutritionPlans = nutritionPlans as NutritionPlan[]
  return { foods, store: s }
}
export async function writeCloud(s: Store, m: Mutation, user_id: string) {
  const db = cloud!
  const upsert = async (table: string, values: object) => {
    const { error } = await db.from(table).upsert({ ...values, user_id })
    if (error) throw error
  }
  switch (m.type) {
    case 'profile':
      if (m.plans?.length)
        return db
          .rpc('update_nutrition_profile', {
            p_profile: s.profile,
            p_targets: calculate(s.profile),
            p_plans: m.plans,
          })
          .throwOnError()
      await upsert('user_profiles', { ...s.profile, targets: calculate(s.profile) })
      if (m.initial) await upsert('weight_logs', s.weights[0])
      return
    case 'weekly-plan':
      return db
        .rpc('apply_weekly_plan', {
          p_week_start: m.plan.review_week_start,
          p_targets: m.plan.targets,
        })
        .throwOnError()
    case 'habit':
      return upsert('daily_checklists', { ...m.value, date: m.date })
    case 'weight':
      return upsert('weight_logs', m.value)
    case 'log':
      return db
        .rpc('log_food', {
          p_date: m.date,
          p_type: m.meal,
          p_items: m.items.map((item) => ({ id: item.id, ...encodePortion(item) })),
          p_only_empty: m.onlyEmpty ?? false,
        })
        .throwOnError()
    case 'edit-serving':
      return db
        .from('meal_log_items')
        .update({ quantity: m.item.quantity, unit: m.item.unit })
        .eq('id', m.item.id)
        .select('id')
        .single()
        .throwOnError()
    case 'recipe': {
      const { nutrition, diet_type, ...draft } = m.recipe
      return db
        .from('personal_recipes')
        .insert({ ...draft, user_id })
        .throwOnError()
    }
    case 'remove':
      return db.from('meal_log_items').delete().eq('id', m.id).throwOnError()
    case 'combo':
      return db
        .rpc('save_combo', {
          p_id: m.combo.id,
          p_name: m.combo.name,
          p_items: m.combo.items.map(encodePortion),
        })
        .throwOnError()
    case 'forget':
      return db.from('saved_combos').delete().eq('id', m.id).throwOnError()
  }
}
