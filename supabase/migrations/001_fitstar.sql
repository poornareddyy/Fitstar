-- Apply to a new Supabase project before seed.sql.
begin;
create extension if not exists pg_trgm;
create type public.diet as enum ('Vegetarian','Eggetarian','Non-Vegetarian','Vegan');
create type public.meal_kind as enum ('Breakfast','Lunch','Evening Snack','Dinner','Pre-Workout','Post-Workout');
create table public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check(length(trim(name)) between 1 and 60),
  age int not null check(age between 18 and 100),
  sex text not null check(sex in ('Male','Female')),
  height_cm numeric not null check(height_cm between 100 and 250),
  weight_kg numeric not null check(weight_kg between 30 and 400),
  target_kg numeric not null check(target_kg between 30 and 400),
  activity text not null check(activity in ('Sedentary','Lightly Active','Moderately Active','Very Active','Athlete')),
  diet_type diet not null,
  weeks int not null check(weeks between 1 and 520),
  start_date date not null,
  targets jsonb not null check(jsonb_typeof(targets)='object'),
  water_goal int not null default 3000 check(water_goal between 250 and 8000),
  sleep_goal numeric not null default 8 check(sleep_goal between 1 and 24),
  supplements text[] not null default '{"Multivitamin"}',
  created_at timestamptz not null default now()
);
-- Keyed household units each store grams per one unit. Liquids include ml.
create table public.foods (
  id text primary key check(id ~ '^[a-z0-9_-]+$'),
  name text not null check(length(trim(name))>0),
  category text not null,
  diet_type diet not null,
  aliases text[] not null default '{}',
  calories_per_100g numeric not null check(calories_per_100g between 0 and 1000),
  protein numeric not null check(protein between 0 and 100),
  carbs numeric not null check(carbs between 0 and 100),
  fat numeric not null check(fat between 0 and 100),
  fiber numeric not null check(fiber between 0 and 100),
  iron numeric not null check(iron>=0),
  calcium numeric not null check(calcium>=0),
  vitamin_d numeric not null check(vitamin_d>=0),
  b12 numeric not null check(b12>=0),
  vitamin_c numeric not null check(vitamin_c>=0),
  sodium numeric not null check(sodium>=0),
  serving_units jsonb not null check(jsonb_typeof(serving_units)='object'
    and serving_units @> '{"g":1}' and serving_units - 'g' - 'ml' <> '{}'),
  default_unit text not null check(serving_units ? default_unit),
  source text not null
);
create index foods_name_search on public.foods using gin (name gin_trgm_ops);
create index foods_filter on public.foods(diet_type,category);
create index foods_aliases on public.foods using gin(aliases);
create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles on delete cascade,
  date date not null, meal_type meal_kind not null,
  created_at timestamptz not null default now(),
  unique(user_id,date,meal_type), unique(user_id,id)
);
create table public.meal_log_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  meal_id uuid not null,
  foreign key(user_id,meal_id) references public.meal_logs(user_id,id) on delete cascade,
  food_id text not null references public.foods,
  quantity numeric not null check(quantity>0 and quantity<=10000),
  unit text not null,
  grams numeric not null check(grams>0 and grams<=50000),
  totals jsonb not null,
  created_at timestamptz not null default now()
);
create index item_parent on public.meal_log_items(user_id,meal_id);
create table public.daily_checklists (
  user_id uuid not null references public.user_profiles on delete cascade,
  date date not null,
  water_ml int not null default 0 check(water_ml between 0 and 20000),
  sleep_hours numeric not null default 0 check(sleep_hours between 0 and 24),
  vitamins_taken text[] not null default '{}',
  workout_done boolean not null default false,
  goals jsonb not null default '{}',
  primary key(user_id,date)
);
create table public.weight_logs (
  user_id uuid not null references public.user_profiles on delete cascade,
  date date not null,
  weight_kg numeric not null check(weight_kg between 30 and 400),
  notes text not null default '',
  primary key(user_id,date)
);
create table public.saved_combos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles on delete cascade,
  name text not null check(length(trim(name)) between 1 and 80),
  unique(user_id,id)
);
create table public.combo_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  combo_id uuid not null,
  foreign key(user_id,combo_id) references public.saved_combos(user_id,id) on delete cascade,
  food_id text not null references public.foods,
  quantity numeric not null check(quantity>0 and quantity<=10000),
  unit text not null
);
create index combo_parent on public.combo_items(user_id,combo_id);

-- Snapshot computed nutrition. Editing the catalog never changes past intake.
create function public.compute_item() returns trigger language plpgsql security invoker
set search_path = '' as $$
declare f public.foods; g numeric; k numeric;
begin
  select * into strict f from public.foods where id=new.food_id;
  g := (f.serving_units ->> new.unit)::numeric * new.quantity;
  if g is null or g<=0 or g>50000 then raise exception 'Invalid serving'; end if;
  if tg_table_name='meal_log_items' then
    k:=g/100;
    new.grams := g;
    new.totals := jsonb_build_object('calories',f.calories_per_100g*k,
      'protein',f.protein*k,'carbs',f.carbs*k,'fat',f.fat*k,'fiber',f.fiber*k,
      'iron',f.iron*k,'calcium',f.calcium*k,'vitamin_d',f.vitamin_d*k,
      'b12',f.b12*k,'vitamin_c',f.vitamin_c*k,'sodium',f.sodium*k);
  end if;
  return new;
end $$;
create trigger snapshot before insert or update on public.meal_log_items
for each row execute function public.compute_item();
create trigger check_portion before insert or update on public.combo_items
for each row execute function public.compute_item();

-- A combo or a single portion is appended atomically, including on concurrent logs.
create function public.log_food(p_date date, p_type public.meal_kind, p_items jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare mid uuid;
begin
  if coalesce(jsonb_array_length(p_items),0)=0 then raise exception 'Empty meal'; end if;
  insert into public.meal_logs(user_id,date,meal_type) values(auth.uid(),p_date,p_type)
    on conflict(user_id,date,meal_type) do update set meal_type=excluded.meal_type
    returning id into mid;
  insert into public.meal_log_items(id,user_id,meal_id,food_id,quantity,unit)
  select x.id,auth.uid(),mid,x.food_id,x.quantity,x.unit
    from jsonb_to_recordset(p_items) as x(id uuid, food_id text,quantity numeric,unit text);
  return mid;
end $$;
create function public.save_combo(p_id uuid,p_name text,p_items jsonb)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if coalesce(jsonb_array_length(p_items),0)=0 then raise exception 'Empty combo'; end if;
  insert into public.saved_combos(id,user_id,name) values(p_id,auth.uid(),p_name);
  insert into public.combo_items(user_id,combo_id,food_id,quantity,unit)
  select auth.uid(),p_id,x.food_id,x.quantity,x.unit
    from jsonb_to_recordset(p_items) as x(food_id text,quantity numeric,unit text);
end $$;

alter table public.foods enable row level security;
revoke all on public.foods from public,anon,authenticated;
grant select on public.foods to authenticated;
grant all on public.foods to service_role;
create policy catalog_read on public.foods for select to authenticated using (true);
do $$
declare t text;
begin
  foreach t in array array['user_profiles','meal_logs','meal_log_items','daily_checklists',
      'weight_logs','saved_combos','combo_items'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select,insert,update,delete on public.%I to authenticated',t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()))',t);
  end loop;
end $$;
revoke execute on function public.log_food,public.save_combo,public.compute_item from public,anon;
grant execute on function public.log_food,public.save_combo to authenticated;
commit;
