begin;

-- A source may report energy and macros without some nutrients, a diet tag,
-- or household measures. Keep unknowns separate from reported zeroes.
alter table public.foods
  alter column diet_type drop not null,
  alter column fiber drop not null,
  alter column iron drop not null,
  alter column calcium drop not null,
  alter column vitamin_d drop not null,
  alter column b12 drop not null,
  alter column vitamin_c drop not null,
  alter column sodium drop not null,
  drop constraint foods_serving_units_check,
  add constraint foods_serving_units_check check (
    jsonb_typeof(serving_units)='object' and serving_units @> '{"g":1}'
  );

alter table public.personal_recipes alter column diet_type drop not null;
-- The fifth rank indicates that an ingredient has an unknown diet tag.
create or replace function public.compute_recipe() returns trigger language plpgsql security invoker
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
    diet_rank := greatest(diet_rank, coalesce(array_position(diets, food.diet_type), 5));
    foreach nutrient in array array['calories','protein','carbs','fat','fiber',
      'iron','calcium','vitamin_d','b12','vitamin_c','sodium']
    loop
      value := case when nutrient = 'calories' then food.calories_per_100g
        else (to_jsonb(food) ->> nutrient)::numeric end;
      if value is null or totals -> nutrient = 'null'::jsonb then
        totals := jsonb_set(totals, array[nutrient], 'null'::jsonb);
      else
        totals := jsonb_set(totals, array[nutrient], to_jsonb(
          coalesce((totals ->> nutrient)::numeric, 0) + value * grams / new.cooked_grams
        ));
      end if;
    end loop;
  end loop;
  new.nutrition := totals;
  new.diet_type := diets[diet_rank];
  return new;
end $$;

commit;
