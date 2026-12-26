begin;

create table public.nutrition_plans (
  user_id uuid not null references public.user_profiles on delete cascade,
  effective_date date not null,
  review_week_start date,
  targets jsonb not null check (
    jsonb_typeof(targets) = 'object'
    and targets ?& array['calories','protein','carbs','fat','fiber','iron','calcium','vitamin_d','b12','vitamin_c','sodium']
    and jsonb_typeof(targets -> 'calories') = 'number'
    and (targets ->> 'calories')::numeric > 0
  ),
  primary key (user_id, effective_date),
  unique (user_id, review_week_start),
  check (review_week_start is null or (
    extract(isodow from review_week_start) = 1 and effective_date >= review_week_start + 7
  ))
);

alter table public.nutrition_plans enable row level security;
revoke all on public.nutrition_plans from public, anon, authenticated;
grant select, insert, update on public.nutrition_plans to authenticated;
create policy own_nutrition_plans on public.nutrition_plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.apply_weekly_plan(p_week_start date, p_targets jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  today date := timezone('Asia/Kolkata', now())::date;
  last_monday date := date_trunc('week', today::timestamp)::date - 7;
  profile public.user_profiles;
  existing public.nutrition_plans;
  current_calories numeric;
  calories numeric := (p_targets ->> 'calories')::numeric;
begin
  select * into strict profile from public.user_profiles where user_id = auth.uid() for update;
  if p_week_start is distinct from last_monday then raise exception 'The review week has changed. Reload the app.'; end if;

  select * into existing from public.nutrition_plans
    where user_id = auth.uid() and review_week_start = p_week_start;
  if found then
    if existing.targets = p_targets then return; end if;
    raise exception 'A plan has already been applied for this review.';
  end if;

  select (targets ->> 'calories')::numeric into current_calories from public.nutrition_plans
    where user_id = auth.uid() and effective_date <= today order by effective_date desc limit 1;
  current_calories := coalesce(current_calories, (profile.targets -> 'targets' ->> 'calories')::numeric);
  if calories is null or current_calories is null
    or calories < (case when profile.sex = 'Male' then 1500 else 1200 end)
    or abs(calories - current_calories) > 100 or calories = current_calories then
    raise exception 'Target no longer matches your active plan. Reload the app.';
  end if;

  insert into public.nutrition_plans(user_id, effective_date, review_week_start, targets)
    values(auth.uid(), today, p_week_start, p_targets)
  on conflict(user_id, effective_date) do update
    set review_week_start = excluded.review_week_start, targets = excluded.targets;
end $$;

-- An explicit nutrition profile edit takes effect today and preserves prior targets.
create function public.update_nutrition_profile(p_profile jsonb, p_targets jsonb, p_plans jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  profile public.user_profiles := jsonb_populate_record(null::public.user_profiles, p_profile);
  today date := timezone('Asia/Kolkata', now())::date;
  start_date date;
begin
  select p.start_date into strict start_date from public.user_profiles p
    where user_id = auth.uid() for update;
  update public.user_profiles set
    name=profile.name, age=profile.age, sex=profile.sex, height_cm=profile.height_cm,
    weight_kg=profile.weight_kg, target_kg=profile.target_kg, activity=profile.activity,
    diet_type=profile.diet_type, weeks=profile.weeks, targets=p_targets
    where user_id = auth.uid();

  insert into public.nutrition_plans(user_id, effective_date, targets)
    select auth.uid(), plan.effective_date, plan.targets
      from jsonb_to_recordset(p_plans) as plan(effective_date date, targets jsonb)
      where plan.effective_date = start_date and plan.effective_date < today
    on conflict(user_id, effective_date) do nothing;

  insert into public.nutrition_plans(user_id, effective_date, targets)
    values(auth.uid(), today, p_targets -> 'targets')
    on conflict(user_id, effective_date) do update set targets=excluded.targets;
end $$;

revoke execute on function public.apply_weekly_plan(date, jsonb),
  public.update_nutrition_profile(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.apply_weekly_plan(date, jsonb),
  public.update_nutrition_profile(jsonb, jsonb, jsonb) to authenticated;

commit;
