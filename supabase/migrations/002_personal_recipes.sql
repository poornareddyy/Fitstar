begin;

create table public.personal_recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  cooked_grams numeric not null check (cooked_grams > 0 and cooked_grams <= 50000),
  serving_grams numeric not null check (serving_grams > 0 and serving_grams <= cooked_grams),
  serving_label text not null check (
    length(trim(serving_label)) between 1 and 30 and lower(trim(serving_label)) not in ('g', 'ml')
  ),
  ingredients jsonb not null check (jsonb_array_length(ingredients) between 1 and 50),
  nutrition jsonb not null,
  diet_type public.diet not null,
  unique (user_id, id)
);
alter table public.personal_recipes enable row level security;
revoke all on public.personal_recipes from public, anon, authenticated;
grant select, insert on public.personal_recipes to authenticated;
create policy read_own_recipes on public.personal_recipes for select to authenticated
  using (user_id = (select auth.uid()));
create policy create_own_recipes on public.personal_recipes for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Recipes use catalogue ingredients. The server calculates per-100g values from the cooked yield.
create function public.compute_recipe() returns trigger language plpgsql security invoker
set search_path = '' as $$
declare
  ingredient record;
  food public.foods;
  grams numeric;
  nutrient text;
  value numeric;
  totals jsonb := '{}';
  diet_rank integer := 1;
  diets public.diet[] := array['Vegan','Vegetarian','Eggetarian','Non-Vegetarian']::public.diet[];
begin
  new.serving_label := lower(trim(new.serving_label));
  if not (new.cooked_grams > 0 and new.cooked_grams <= 50000) then
    raise exception 'Invalid cooked weight';
  end if;
  for ingredient in select * from jsonb_to_recordset(new.ingredients)
    as i(food_id text, unit text, quantity numeric)
  loop
    select * into strict food from public.foods where id = ingredient.food_id;
    grams := (food.serving_units ->> ingredient.unit)::numeric * ingredient.quantity;
    if grams is null or not (grams > 0 and grams <= 50000 and ingredient.quantity <= 10000) then
      raise exception 'Invalid ingredient serving';
    end if;
    diet_rank := greatest(diet_rank, array_position(diets, food.diet_type));
    foreach nutrient in array array['calories','protein','carbs','fat','fiber',
      'iron','calcium','vitamin_d','b12','vitamin_c','sodium']
    loop
      value := case when nutrient = 'calories' then food.calories_per_100g
        else (to_jsonb(food) ->> nutrient)::numeric end;
      totals := jsonb_set(totals, array[nutrient], to_jsonb(
        coalesce((totals ->> nutrient)::numeric, 0) + value * grams / new.cooked_grams
      ));
    end loop;
  end loop;
  new.nutrition := totals;
  new.diet_type := diets[diet_rank];
  return new;
end $$;
create trigger recipe_nutrition before insert on public.personal_recipes
for each row execute function public.compute_recipe();

alter table public.meal_log_items
  alter column food_id drop not null,
  add column recipe_id uuid,
  add check (num_nonnulls(food_id, recipe_id) = 1),
  add foreign key (user_id, recipe_id) references public.personal_recipes(user_id, id);
alter table public.combo_items
  alter column food_id drop not null,
  add column recipe_id uuid,
  add check (num_nonnulls(food_id, recipe_id) = 1),
  add foreign key (user_id, recipe_id) references public.personal_recipes(user_id, id);

create or replace function public.compute_item() returns trigger language plpgsql security invoker
set search_path = '' as $$
declare
  food public.foods;
  recipe public.personal_recipes;
  grams_per_unit numeric;
  grams numeric;
  density jsonb;
begin
  if new.recipe_id is not null then
    select * into strict recipe from public.personal_recipes
      where id = new.recipe_id and user_id = new.user_id;
    grams_per_unit := case new.unit when 'g' then 1 when recipe.serving_label then recipe.serving_grams end;
    density := recipe.nutrition;
  else
    select * into strict food from public.foods where id = new.food_id;
    grams_per_unit := (food.serving_units ->> new.unit)::numeric;
    density := to_jsonb(food) - 'calories_per_100g' || jsonb_build_object('calories', food.calories_per_100g);
  end if;
  grams := grams_per_unit * new.quantity;
  if grams is null or not (grams > 0 and grams <= 50000) then raise exception 'Invalid serving'; end if;

  if tg_table_name = 'meal_log_items' then
    new.grams := grams;
    if tg_op = 'UPDATE' and (new.food_id, new.recipe_id) is not distinct from (old.food_id, old.recipe_id) then
      -- A portion adjustment keeps the nutrient density used for the original entry.
      if new.unit = old.unit then new.grams := old.grams * new.quantity / old.quantity; end if;
      if new.grams > 50000 then raise exception 'Invalid serving'; end if;
      select jsonb_object_agg(key, value::numeric * new.grams / old.grams)
        into new.totals from jsonb_each_text(old.totals);
    else
      select jsonb_object_agg(key, value::numeric * grams / 100)
        into new.totals from jsonb_each_text(density)
        where key in ('calories','protein','carbs','fat','fiber','iron','calcium',
          'vitamin_d','b12','vitamin_c','sodium');
    end if;
  end if;
  return new;
end $$;

drop function public.log_food(date, public.meal_kind, jsonb);
create function public.log_food(
  p_date date, p_type public.meal_kind, p_items jsonb, p_only_empty boolean default false
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare mid uuid;
begin
  if coalesce(jsonb_array_length(p_items),0) = 0 then raise exception 'Empty meal'; end if;
  insert into public.meal_logs(user_id,date,meal_type) values(auth.uid(),p_date,p_type)
    on conflict(user_id,date,meal_type) do update set meal_type=excluded.meal_type returning id into mid;
  if p_only_empty and exists (select 1 from public.meal_log_items where meal_id = mid) then
    raise exception 'This meal already contains food. Reload to see the latest diary.';
  end if;
  insert into public.meal_log_items(id,user_id,meal_id,food_id,recipe_id,quantity,unit)
  select x.id,auth.uid(),mid,x.food_id,x.recipe_id,x.quantity,x.unit
    from jsonb_to_recordset(p_items) as x(id uuid,food_id text,recipe_id uuid,quantity numeric,unit text);
  return mid;
end $$;

create or replace function public.save_combo(p_id uuid,p_name text,p_items jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if coalesce(jsonb_array_length(p_items),0) = 0 then raise exception 'Empty combo'; end if;
  insert into public.saved_combos(id,user_id,name) values(p_id,auth.uid(),p_name);
  insert into public.combo_items(user_id,combo_id,food_id,recipe_id,quantity,unit)
  select auth.uid(),p_id,x.food_id,x.recipe_id,x.quantity,x.unit
    from jsonb_to_recordset(p_items) as x(food_id text,recipe_id uuid,quantity numeric,unit text);
end $$;
revoke execute on function public.log_food,public.compute_recipe from public,anon;
grant execute on function public.log_food to authenticated;

commit;
