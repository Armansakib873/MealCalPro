-- =====================================================================
-- MealCal Pro — 09: One-time fix of the dues carried out of November 2026
--
-- November (cycle 29) was closed while the 1 Dec row was still filed in it,
-- so the 1 Dec Day meals (5) were counted twice: 349 meals instead of 344,
-- meal rate 67.4699 instead of 68.4506. This recomputes every member's
-- November balance the way the app does (deposits - meals x rate, meals =
-- November rows - 1 Nov Day + 1 Dec Day) and rewrites due_amount.
-- Money already settled is kept; status follows the normal rule.
-- Backup: mealcal_backup.cycle_dues_nov_fix_20261203
-- Safe to run again: it only changes rows whose amount differs.
-- =====================================================================
create schema if not exists mealcal_backup;
create table if not exists mealcal_backup.cycle_dues_nov_fix_20261203 as
  select *, now() as saved_at from public.cycle_dues where from_cycle_id = 29;

do $fix$
declare
  v_from bigint := 29;
  v_start date; v_end date; v_next date;
  v_exp numeric; v_meals numeric; v_rate numeric;
  v_changed int := 0; v_lines text;
begin
  select start_date, end_date into v_start, v_end from cycles where id = v_from;
  if v_start is null then raise exception 'Cycle % not found', v_from; end if;
  v_next := v_end + 1;

  select coalesce(sum(amount), 0) into v_exp from expenses where cycle_id = v_from and status = 'approved';

  create temp table _nov on commit drop as
  select m.member_id,
         sum(case when m.meal_date between v_start and v_end
                  then m.day_count + m.night_count + m.guest_day_count + m.guest_night_count else 0 end)
       - sum(case when m.meal_date = v_start then m.day_count + m.guest_day_count else 0 end)
       + sum(case when m.meal_date = v_next  then m.day_count + m.guest_day_count else 0 end) as meals
  from meals m
  where m.meal_date between v_start and v_next
  group by m.member_id;

  select sum(meals) into v_meals from _nov;
  v_rate := case when v_meals > 0 then v_exp / v_meals else 0 end;

  create temp table _bal on commit drop as
  select n.member_id,
         round(coalesce((select sum(d.amount) from deposits d
                          where d.cycle_id = v_from and d.member_id = n.member_id and d.status <> 'pending'), 0)
               - n.meals * v_rate, 2) as balance
  from _nov n;

  perform set_config('mealcal.silent', 'on', true);
  perform set_config('mealcal.system', 'on', true);

  with upd as (
    update cycle_dues cd
       set due_amount = b.balance,
           status = case when abs(coalesce(cd.settled_amount, 0)) >= abs(b.balance) - 0.004 then 'settled'
                         when abs(coalesce(cd.settled_amount, 0)) > 0.004 then 'settling' else 'pending' end,
           settled_at = case when abs(coalesce(cd.settled_amount, 0)) >= abs(b.balance) - 0.004
                             then coalesce(cd.settled_at, now()) else null end
      from _bal b, cycle_dues old
     where cd.from_cycle_id = v_from and cd.member_id = b.member_id
       and old.id = cd.id and cd.due_amount <> b.balance
    returning cd.member_id, old.due_amount as was, b.balance as now_amt
  )
  select count(*), string_agg(member_name(member_id) || ' ' || tk(was) || ' > ' || tk(now_amt), ', ' order by member_name(member_id))
    into v_changed, v_lines
  from upd;

  perform set_config('mealcal.system', 'off', true);
  perform set_config('mealcal.silent', 'off', true);

  if v_changed > 0 then
    perform notify('dues.corrected', 'other',
      'November 2026 dues corrected · 1 Dec Day meals were counted twice · meal rate '
        || round(v_rate, 2) || ' · ' || v_lines,
      null, array['cycle', 'dues'],
      jsonb_build_object('cycle_id', v_from, 'meals', v_meals, 'rate', round(v_rate, 4), 'changed', v_changed));
  end if;
  raise notice 'meals=%, rate=%, changed=%', v_meals, round(v_rate, 4), v_changed;
end $fix$;
