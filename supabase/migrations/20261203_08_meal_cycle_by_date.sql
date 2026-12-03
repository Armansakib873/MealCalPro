-- =====================================================================
-- MealCal Pro — 08: A meal row belongs to the cycle that contains its DATE
--
-- Bug: the 8:05 PM auto entry writes tomorrow's row (its Day meal) into the
-- ACTIVE cycle. On the last day of a month the active cycle is still the old
-- one, so the 1st of the new month landed in the old cycle (1 Apr, 1 May,
-- 1 Sep, 1 Nov, 1 Dec). Effects: the new cycle's tracker missed that date
-- (1 Dec night meals vanished), the old cycle counted its Day meal twice
-- (row + boundary), and if a new month starts before the admin creates the
-- new cycle, every new-month meal inflated the old cycle.
--
-- Rule now:
--   * meals.cycle_id and meal_day_reports.cycle_id are always set from the date
--     (meal_date / session_date) by a trigger, whoever writes the row
--   * a date that no cycle covers yet is HELD (cycle_id = NULL): it counts
--     nowhere, so the old cycle's totals stay clean
--   * creating a cycle (or changing its dates) attaches every held / misplaced
--     row inside its date range
-- =====================================================================

-- Held rows need a NULL cycle
alter table public.meals alter column cycle_id drop not null;

-- The cycle that covers a date (NULL if none yet)
create or replace function public.cycle_for_date(p_date date) returns bigint
language sql stable security definer set search_path = public as $$
  select id from cycles where p_date between start_date and end_date
  order by is_active desc, id desc limit 1
$$;

create or replace function public.trg_meals_cycle_by_date() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.cycle_id := cycle_for_date(new.meal_date);
  return new;
end $$;
drop trigger if exists trg_aa_meals_cycle_by_date on public.meals;
create trigger trg_aa_meals_cycle_by_date before insert or update on public.meals
  for each row execute function trg_meals_cycle_by_date();

create or replace function public.trg_reports_cycle_by_date() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.cycle_id := cycle_for_date(new.session_date);
  return new;
end $$;
drop trigger if exists trg_aa_reports_cycle_by_date on public.meal_day_reports;
create trigger trg_aa_reports_cycle_by_date before insert or update on public.meal_day_reports
  for each row execute function trg_reports_cycle_by_date();

-- A new cycle (or new dates) picks up its held rows — silently, no audit copies
create or replace function public.attach_rows_to_cycles() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; k int;
begin
  perform set_config('mealcal.silent', 'on', true);
  perform set_config('mealcal.system', 'on', true);
  perform set_config('mealcal.purge',  'on', true);
  update meals set cycle_id = cycle_id      -- the BEFORE trigger recomputes it
   where cycle_id is distinct from cycle_for_date(meal_date);
  get diagnostics n = row_count;
  update meal_day_reports set cycle_id = cycle_id
   where cycle_id is distinct from cycle_for_date(session_date);
  get diagnostics k = row_count;
  perform set_config('mealcal.purge',  'off', true);
  perform set_config('mealcal.system', 'off', true);
  perform set_config('mealcal.silent', 'off', true);
  return n + k;
end $$;
revoke execute on function public.attach_rows_to_cycles() from public, anon, authenticated;

create or replace function public.trg_cycles_attach() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform attach_rows_to_cycles();
  return null;
end $$;
revoke execute on function public.trg_cycles_attach() from public, anon, authenticated;
drop trigger if exists trg_cycles_attach on public.cycles;
create trigger trg_cycles_attach after insert or update of start_date, end_date on public.cycles
  for each row execute function trg_cycles_attach();

-- Auto entry: find the existing row by date only (cycle comes from the trigger)
create or replace function public.handle_auto_meal_entry(force_run boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cycle bigint;
  v_today date := local_now()::date;   -- session (bazar) date: its NIGHT meal
  v_tomorrow date := local_now()::date + 1; -- + the next date's DAY meal
  v_items jsonb; v_tn numeric; v_td numeric; v_tg numeric;
begin
  if auth.uid() is not null and not is_staff() then raise exception 'Only an admin or manager can run the meal entry.' using errcode = '42501'; end if;
  if not force_run and exists (select 1 from system_logs where log_date = v_today) then return; end if;
  v_cycle := active_cycle_id();
  if v_cycle is null then raise exception 'No active cycle found'; end if;

  perform manage_meal_plans(v_today);
  perform set_config('mealcal.silent', 'on', true);

  insert into meals (cycle_id, member_id, meal_date, day_count, night_count, guest_day_count, guest_night_count, updated_at)
  select v_cycle, m.id, v_today,
         coalesce(ex.day_count, 0),
         coalesce(mp.night_count, case when m.default_night_on and m.meal_shutdown_at is null then 1 else 0 end),
         coalesce(ex.guest_day_count, 0),
         coalesce(mp.guest_night_count, 0), now()
  from members m
  left join meal_plans mp on mp.member_id = m.id and mp.plan_date = v_today
  left join meals ex on ex.member_id = m.id and ex.meal_date = v_today
  where m.is_approved and (m.archived_from_cycle_id is null or m.archived_from_cycle_id > v_cycle)
  on conflict (member_id, meal_date) do update
    set night_count = excluded.night_count, guest_night_count = excluded.guest_night_count, updated_at = now();

  insert into meals (cycle_id, member_id, meal_date, day_count, night_count, guest_day_count, guest_night_count, updated_at)
  select v_cycle, m.id, v_tomorrow,
         coalesce(mp.day_count, case when m.default_day_on and m.meal_shutdown_at is null then 1 else 0 end),
         coalesce(ex.night_count, 0),
         coalesce(mp.guest_day_count, 0),
         coalesce(ex.guest_night_count, 0), now()
  from members m
  left join meal_plans mp on mp.member_id = m.id and mp.plan_date = v_tomorrow
  left join meals ex on ex.member_id = m.id and ex.meal_date = v_tomorrow
  where m.is_approved and (m.archived_from_cycle_id is null or m.archived_from_cycle_id > v_cycle)
  on conflict (member_id, meal_date) do update
    set day_count = excluded.day_count, guest_day_count = excluded.guest_day_count, updated_at = now();

  -- Snapshot of who was counted for this session (night of v_today + day of v_tomorrow)
  select coalesce(jsonb_agg(jsonb_build_object('member_id', x.id, 'name', x.name, 'night', x.n, 'guest_night', x.gn, 'day', x.d, 'guest_day', x.gd) order by x.name), '[]'::jsonb),
         coalesce(sum(x.n),0), coalesce(sum(x.d),0), coalesce(sum(x.gn + x.gd),0)
    into v_items, v_tn, v_td, v_tg
  from (
    select m.id, m.name,
           coalesce(a.night_count,0) n, coalesce(a.guest_night_count,0) gn,
           coalesce(b.day_count,0) d, coalesce(b.guest_day_count,0) gd
    from members m
    left join meals a on a.member_id = m.id and a.meal_date = v_today
    left join meals b on b.member_id = m.id and b.meal_date = v_tomorrow
    where m.is_approved and (m.archived_from_cycle_id is null or m.archived_from_cycle_id > v_cycle)
  ) x
  where x.n + x.gn + x.d + x.gd > 0;

  insert into meal_day_reports (cycle_id, session_date, night_date, day_date, items, total_night, total_day, total_guest, updated_at)
  values (v_cycle, v_today, v_today, v_tomorrow, v_items, v_tn, v_td, v_tg, now())
  on conflict (session_date) do update
    set cycle_id = excluded.cycle_id, items = excluded.items, total_night = excluded.total_night,
        total_day = excluded.total_day, total_guest = excluded.total_guest, updated_at = now();

  insert into system_logs (log_date, executed_at, details)
  values (v_today, now(), 'Automated meal entry executed successfully')
  on conflict (log_date) do update set executed_at = now(), details = 'Automated meal entry forced/re-executed';
  perform set_config('mealcal.silent', 'off', true);

  perform notify('tracker.sent', 'meal',
    'Meal count sent to tracker · Session ' || dlabel(v_today) || ' · Night ' || v_tn::int || ' (' || dlabel(v_today) || ')'
      || ' · Day ' || v_td::int || ' (' || dlabel(v_tomorrow) || ')'
      || case when v_tg > 0 then ' · Guests ' || v_tg::int else '' end
      || case when force_run then by_suffix(null) else '' end,
    null, array['tracker','meal','report'], jsonb_build_object('session_date', v_today));
end $$;
revoke execute on function public.handle_auto_meal_entry(boolean) from public, anon;
grant execute on function public.handle_auto_meal_entry(boolean) to authenticated;

-- Repair rows already in the wrong cycle (1st of Apr, May, Sep, Nov, Dec 2026)
select public.attach_rows_to_cycles();
