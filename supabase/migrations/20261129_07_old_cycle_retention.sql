-- =====================================================================
-- MealCal Pro — 07: Keep only the last 12 months of cycles
--
-- RULE: whenever a new cycle is created, every cycle that ENDED more than
-- 12 months before the new cycle STARTS is deleted, together with its data:
--   meals, deposits, expenses, dues carried out of / into it   (FK cascade)
--   meal_day_reports of those dates / that cycle
--   meal_plans (schedule cards) dated before the cutoff
--   notifications and audit_log rows created before the cutoff
-- Example: creating "January 2027" (starts 2027-01-01) → cutoff 2026-01-01
--          → "Initial Cycle" (ended 2025-12-31) is removed, Jan–Dec 2026 stay.
--
-- Safety:
--   * the active cycle and the new cycle are never deleted
--   * dues carried INTO a kept cycle stay (their "from" link just becomes empty)
--   * archived members stay archived (their archive point moves to the oldest
--     kept cycle, which keeps them hidden exactly as before)
--   * runs silently (no per-row notifications / audit rows) and then posts
--     ONE notification listing what was removed
--   * retention length lives in one place: public.cycle_retention_months()
-- =====================================================================

-- How many months of history to keep (change here only)
create or replace function public.cycle_retention_months() returns int
language sql immutable as $$ select 12 $$;

-- Cycles that would be removed if a cycle starting on p_new_start were created
create or replace function public.cycles_due_for_purge(p_new_start date)
returns table (id bigint, name text, start_date date, end_date date)
language sql stable security definer set search_path = public as $$
  select c.id::bigint, c.name::text, c.start_date, c.end_date
  from cycles c
  where c.end_date < (p_new_start - make_interval(months => cycle_retention_months()))::date
    and not coalesce(c.is_active, false)
  order by c.start_date
$$;
revoke execute on function public.cycles_due_for_purge(date) from public, anon;
grant execute on function public.cycles_due_for_purge(date) to authenticated;

-- Dues carried into a kept cycle must survive their source cycle being deleted
alter table public.cycle_dues drop constraint if exists cycle_dues_from_cycle_id_fkey;
alter table public.cycle_dues add constraint cycle_dues_from_cycle_id_fkey
  foreign key (from_cycle_id) references public.cycles(id) on delete set null;

-- Audit trail: skip the row-by-row copies while a purge is running
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('mealcal.purge', true), '') = 'on' then return null; end if;
  if tg_op = 'UPDATE' and to_jsonb(old) = to_jsonb(new) then return null; end if;
  insert into audit_log (table_name, row_id, action, actor_user, actor_member_id, old_data, new_data)
  values (tg_table_name,
          (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id',
          tg_op, auth.uid(), my_member_id(),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

-- The purge itself
create or replace function public.purge_old_cycles(p_new_start date, p_keep_id bigint default null)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_cutoff date := (p_new_start - make_interval(months => cycle_retention_months()))::date;
  v_ids bigint[];
  v_names text;
  v_min_kept bigint;
  v_cycles int := 0; v_plans int := 0; v_reports int := 0; v_notifs int := 0; v_audit int := 0;
begin
  select array_agg(id order by start_date), string_agg(name, ', ' order by start_date)
    into v_ids, v_names
  from cycles_due_for_purge(p_new_start)
  where p_keep_id is null or id <> p_keep_id;

  if v_ids is null then
    return json_build_object('ok', true, 'cycles', 0, 'cutoff', v_cutoff);
  end if;

  perform set_config('mealcal.silent', 'on', true);
  perform set_config('mealcal.system', 'on', true);
  perform set_config('mealcal.purge',  'on', true);

  -- Archived members keep their hidden state
  select min(id) into v_min_kept from cycles where not (id = any(v_ids));
  update members set archived_from_cycle_id = v_min_kept
   where archived_from_cycle_id = any(v_ids);

  delete from meal_day_reports where cycle_id = any(v_ids) or session_date < v_cutoff;
  get diagnostics v_reports = row_count;
  delete from meal_plans where plan_date < v_cutoff;
  get diagnostics v_plans = row_count;
  delete from notifications where cycle_id = any(v_ids) or created_at < v_cutoff;
  get diagnostics v_notifs = row_count;
  delete from audit_log where created_at < v_cutoff;
  get diagnostics v_audit = row_count;

  -- meals / deposits / expenses / cycle_dues go with their cycle (on delete cascade)
  delete from cycles where id = any(v_ids);
  get diagnostics v_cycles = row_count;

  perform set_config('mealcal.purge',  'off', true);
  perform set_config('mealcal.system', 'off', true);
  perform set_config('mealcal.silent', 'off', true);

  perform notify('cycle.purged', 'other',
    'Old data cleaned · removed ' || v_cycles || ' cycle' || case when v_cycles = 1 then '' else 's' end
      || ' older than ' || cycle_retention_months() || ' months (' || v_names || ')',
    null, array['cycle'],
    jsonb_build_object('cycles', v_cycles, 'names', v_names, 'cutoff', v_cutoff,
                       'meal_plans', v_plans, 'reports', v_reports, 'notifications', v_notifs, 'audit', v_audit),
    'staff');

  return json_build_object('ok', true, 'cycles', v_cycles, 'names', v_names, 'cutoff', v_cutoff,
                           'meal_plans', v_plans, 'reports', v_reports, 'notifications', v_notifs, 'audit', v_audit);
end $$;
-- Only the database (the trigger below) runs the purge
revoke execute on function public.purge_old_cycles(date, bigint) from public, anon, authenticated;

-- The rule: a new cycle triggers the clean-up
create or replace function public.trg_cycles_retention() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform purge_old_cycles(new.start_date, new.id);
  return null;
end $$;
revoke execute on function public.trg_cycles_retention() from public, anon, authenticated;

drop trigger if exists trg_cycles_zz_retention on public.cycles;
-- "zz" name → runs after trg_cycles_notify, so "New cycle started" is posted first
create trigger trg_cycles_zz_retention after insert on public.cycles
  for each row execute function trg_cycles_retention();
