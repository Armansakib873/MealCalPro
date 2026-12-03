-- =====================================================================
-- MealCal Pro — 12: Forecast, rate trend, due reminders, pending-member preview
-- =====================================================================

-- Internal calls (preview for pending members, cron jobs) may use the money engine
do $$ declare d text; begin
  d := pg_get_functiondef('public.cycle_balances(bigint)'::regprocedure);
  if position('and not is_system()' in d) = 0 then
    execute replace(d, 'not is_approved_member() then', 'not is_approved_member() and not is_system() then');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Month-end forecast for a cycle: spending and meals continue at the pace
-- of the last 7 days (or the whole cycle so far if it is younger).
-- ---------------------------------------------------------------------
create or replace function public.cycle_forecast(p_cycle bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  c record; b json; v_today date := local_now()::date;
  v_from date; v_days_done int; v_days_left int; v_win int;
  v_exp7 numeric; v_meal7 numeric; v_exp numeric; v_meals numeric;
  p_exp numeric; p_meals numeric;
begin
  if auth.uid() is not null and not is_approved_member() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select * into c from cycles where id = p_cycle;
  if c.id is null then raise exception 'Cycle % not found', p_cycle; end if;
  b := cycle_balances(p_cycle);
  v_exp := (b->>'total_expense')::numeric; v_meals := (b->>'total_meals')::numeric;
  v_days_done := greatest(1, least(v_today, c.end_date) - c.start_date + 1);
  v_days_left := greatest(0, c.end_date - greatest(v_today, c.start_date - 1));
  v_win := least(7, v_days_done);
  v_from := least(v_today, c.end_date) - v_win + 1;

  select coalesce(sum(amount), 0) into v_exp7 from expenses
   where cycle_id = p_cycle and status = 'approved' and expense_date between v_from and least(v_today, c.end_date);
  select coalesce(sum(case when meal_date between v_from and least(v_today, c.end_date) then night_count + guest_night_count else 0 end)
                + sum(case when meal_date between v_from + 1 and least(v_today, c.end_date) + 1 then day_count + guest_day_count else 0 end), 0)
    into v_meal7 from meals where meal_date between v_from and least(v_today, c.end_date) + 1;

  p_exp := v_exp + (v_exp7 / v_win) * v_days_left;
  p_meals := v_meals + (v_meal7 / v_win) * v_days_left;
  return json_build_object(
    'rate_now', (b->>'rate')::numeric, 'days_done', v_days_done, 'days_left', v_days_left,
    'projected_expense', round(p_exp, 2), 'projected_meals', round(p_meals, 1),
    'projected_rate', case when p_meals > 0 then round(p_exp / p_meals, 2) else 0 end,
    'pace_expense_per_day', round(v_exp7 / v_win, 2), 'pace_meals_per_day', round(v_meal7 / v_win, 1));
end $$;
revoke execute on function public.cycle_forecast(bigint) from public, anon;
grant execute on function public.cycle_forecast(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- Meal rate of every kept cycle (oldest first) for the trend chart
-- ---------------------------------------------------------------------
create or replace function public.rate_trend() returns json
language plpgsql stable security definer set search_path = public as $$
declare r record; b json; out jsonb := '[]'::jsonb;
begin
  if auth.uid() is not null and not is_approved_member() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  for r in select id, name, start_date from cycles order by start_date loop
    b := cycle_balances(r.id);
    out := out || jsonb_build_object('cycle_id', r.id, 'name', r.name, 'start_date', r.start_date,
      'rate', round((b->>'rate')::numeric, 2), 'meals', (b->>'total_meals')::numeric, 'expense', (b->>'total_expense')::numeric);
  end loop;
  return out::json;
end $$;
revoke execute on function public.rate_trend() from public, anon;
grant execute on function public.rate_trend() to authenticated;

-- ---------------------------------------------------------------------
-- Due reminders: a member below −৳2 for 3 days in a row gets a gentle notice,
-- then every 3 days while it lasts. Runs daily (pg_cron, 11:00 AM Dhaka).
-- ---------------------------------------------------------------------
create table if not exists public.member_due_streak (
  member_id bigint primary key references public.members(id) on delete cascade,
  since date not null,
  last_notified date
);
alter table public.member_due_streak enable row level security;
drop policy if exists member_due_streak_staff on public.member_due_streak;
create policy member_due_streak_staff on public.member_due_streak for select to authenticated using (is_staff());

create or replace function public.due_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_cycle bigint := active_cycle_id(); b json; r json; v_today date := local_now()::date;
  v_bal numeric; v_id bigint; s record; n int := 0;
begin
  if v_cycle is null then return 0; end if;
  b := cycle_balances(v_cycle);
  for r in select * from json_array_elements(b->'members') loop
    v_id := (r->>'member_id')::bigint; v_bal := (r->>'balance')::numeric;
    if (r->>'active')::boolean and v_bal <= -small_change_limit() then
      insert into member_due_streak (member_id, since) values (v_id, v_today) on conflict (member_id) do nothing;
      select * into s from member_due_streak where member_id = v_id;
      if v_today - s.since >= 3 and (s.last_notified is null or v_today - s.last_notified >= 3) then
        perform notify('due.reminder', 'deposit',
          'Friendly reminder · ' || (r->>'name') || ' is at ' || tk(v_bal) || ' for ' || (v_today - s.since) || ' days · please add a deposit',
          v_id, array['reminder', 'dues'], jsonb_build_object('balance', v_bal, 'days', v_today - s.since));
        update member_due_streak set last_notified = v_today where member_id = v_id;
        n := n + 1;
      end if;
    else
      delete from member_due_streak where member_id = v_id;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.due_reminders() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('due-reminders') where exists (select 1 from cron.job where jobname = 'due-reminders');
  perform cron.schedule('due-reminders', '0 5 * * *', 'select public.due_reminders()');
end $$;

-- ---------------------------------------------------------------------
-- Preview for a member who signed up but is not approved yet.
-- Mess-level facts only (no one's balance, deposits or e-mail): a stranger who
-- signs up must not see the members' money.
-- ---------------------------------------------------------------------
create or replace function public.pending_preview() returns json
language plpgsql security definer set search_path = public as $$
declare me record; c record; b json; v_today date := local_now()::date;
begin
  select * into me from members where user_id = auth.uid();
  if me.id is null then raise exception 'Not signed in.' using errcode = '42501'; end if;
  select * into c from cycles where id = active_cycle_id();
  perform set_config('mealcal.system', 'on', true);
  if c.id is not null then b := cycle_balances(c.id); end if;
  perform set_config('mealcal.system', 'off', true);
  return json_build_object(
    'me', json_build_object('name', me.name, 'approved', me.is_approved, 'signed_up', me.created_at),
    'cycle', case when c.id is null then null else json_build_object('name', c.name, 'start_date', c.start_date, 'end_date', c.end_date) end,
    'rate', round(coalesce((b->>'rate')::numeric, 0), 2),
    'total_meals', coalesce((b->>'total_meals')::numeric, 0),
    'total_expense', round(coalesce((b->>'total_expense')::numeric, 0)),
    'members', (select json_agg(json_build_object('name', split_part(name, ' ', 1), 'role', role) order by name)
                  from members where is_approved and archived_from_cycle_id is null),
    'menu', (select row_to_json(w) from weekly_menus w where w.day_index = extract(dow from v_today)::int limit 1),
    'config', (select json_object_agg(key_name, value_text) from app_config
                where key_name in ('lock_time_start', 'lock_time_end', 'auto_entry_time', 'ramadan_start', 'ramadan_end')));
end $$;
revoke execute on function public.pending_preview() from public, anon;
grant execute on function public.pending_preview() to authenticated;
