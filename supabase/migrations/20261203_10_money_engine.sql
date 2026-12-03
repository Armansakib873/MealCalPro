-- =====================================================================
-- MealCal Pro — 10: One money engine, one-step cycle close, small-change rule,
--                   cycle-end reminder and health check
--
-- cycle_balances(cycle)  → the ONLY place balances are calculated. Every page reads it.
--   meals of a cycle = Night of start..end + Day of start+1..end+1 (a session is
--   Night of D + Day of D+1), guests included; rate = approved expenses / meals;
--   balance = deposits (not pending) − meals × rate.
-- close_cycle(name, start, end) → checks, closes the active cycle, opens the next one
--   and carries dues in ONE transaction (all or nothing).
-- Small-change rule (small_change_limit() = ৳2):
--   * dues are carried in whole taka; balances under ±৳2 are not carried
--   * everything dropped by that rounding is kept on the closed cycle as round_off
--   * a due with less than ৳1 left to settle counts as settled
-- cycle_end_reminder() (daily, pg_cron) → staff notice on the last day / after it.
-- health_check() / health_repair(key) → admin data checks with one-tap fixes.
-- =====================================================================

create or replace function public.small_change_limit() returns numeric
language sql immutable as $$ select 2::numeric $$;

alter table public.cycles add column if not exists round_off numeric not null default 0;

-- ---------------------------------------------------------------------
-- The engine
-- ---------------------------------------------------------------------
create or replace function public.cycle_balances(p_cycle bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  c record;
  v_exp numeric; v_dep numeric; v_meals numeric; v_rate numeric;
  v_members json;
begin
  if auth.uid() is not null and not is_approved_member() and not is_system() then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  select * into c from cycles where id = p_cycle;
  if c.id is null then raise exception 'Cycle % not found', p_cycle; end if;

  select coalesce(sum(amount), 0) into v_exp from expenses where cycle_id = p_cycle and status = 'approved';
  select coalesce(sum(amount), 0) into v_dep from deposits where cycle_id = p_cycle and status <> 'pending';

  select coalesce(sum(case when meal_date between c.start_date and c.end_date then night_count + guest_night_count else 0 end)
                + sum(case when meal_date between c.start_date + 1 and c.end_date + 1 then day_count + guest_day_count else 0 end), 0)
    into v_meals
  from meals where meal_date between c.start_date and c.end_date + 1;
  v_rate := case when v_meals > 0 then v_exp / v_meals else 0 end;

  with cm as (
    select member_id,
           sum(case when meal_date between c.start_date and c.end_date then night_count else 0 end) as night,
           sum(case when meal_date between c.start_date + 1 and c.end_date + 1 then day_count else 0 end) as day,
           sum(case when meal_date between c.start_date and c.end_date then guest_night_count else 0 end) as guest_night,
           sum(case when meal_date between c.start_date + 1 and c.end_date + 1 then guest_day_count else 0 end) as guest_day
    from meals where meal_date between c.start_date and c.end_date + 1
    group by member_id
  )
  select coalesce(json_agg(row_to_json(x) order by x.name), '[]'::json) into v_members
  from (
    select m.id as member_id, m.name,
           coalesce(cm.night, 0) as night, coalesce(cm.day, 0) as day,
           coalesce(cm.guest_night, 0) + coalesce(cm.guest_day, 0) as guest,
           coalesce(cm.night + cm.day + cm.guest_night + cm.guest_day, 0) as meals,
           coalesce(d.dep, 0) as deposits,
           round(coalesce(cm.night + cm.day + cm.guest_night + cm.guest_day, 0) * v_rate, 2) as cost,
           round(coalesce(d.dep, 0) - coalesce(cm.night + cm.day + cm.guest_night + cm.guest_day, 0) * v_rate, 2) as balance,
           coalesce(e.amt, 0) as bazar_amount, coalesce(e.cnt, 0) as bazar_count,
           coalesce(du.due, 0) as carried_due, coalesce(du.left_amt, 0) as carried_left,
           (m.archived_from_cycle_id is null or p_cycle < m.archived_from_cycle_id) as active
    from members m
    left join cm on cm.member_id = m.id
    left join (select member_id, sum(amount) dep from deposits where cycle_id = p_cycle and status <> 'pending' group by member_id) d
           on d.member_id = m.id
    left join (select member_id, sum(amount) amt, count(*) cnt from expenses where cycle_id = p_cycle and status = 'approved' group by member_id) e
           on e.member_id = m.id
    left join (select member_id, sum(due_amount) due,
                      sum(case when status <> 'settled' then due_amount - coalesce(settled_amount, 0) else 0 end) left_amt
                 from cycle_dues where to_cycle_id = p_cycle group by member_id) du
           on du.member_id = m.id
    where m.is_approved
      and ((m.archived_from_cycle_id is null or p_cycle < m.archived_from_cycle_id)
           or cm.member_id is not null or d.member_id is not null)
  ) x;

  return json_build_object(
    'cycle_id', c.id, 'name', c.name, 'start_date', c.start_date, 'end_date', c.end_date, 'is_active', c.is_active,
    'total_expense', v_exp, 'total_deposits', v_dep, 'total_meals', v_meals, 'rate', v_rate,
    'cash', round(v_dep - v_exp, 2), 'round_off', c.round_off, 'members', v_members);
end $$;
revoke execute on function public.cycle_balances(bigint) from public, anon;
grant execute on function public.cycle_balances(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- Small change: a due with less than ৳1 left counts as settled
-- ---------------------------------------------------------------------
create or replace function public.trg_cycle_dues_small_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from 'settled'
     and abs(abs(new.due_amount) - abs(coalesce(new.settled_amount, 0))) < 1
     and (abs(coalesce(new.settled_amount, 0)) > 0 or abs(new.due_amount) < 1) then
    new.status := 'settled';
    new.settled_at := coalesce(new.settled_at, now());
  end if;
  return new;
end $$;
revoke execute on function public.trg_cycle_dues_small_change() from public, anon, authenticated;
drop trigger if exists trg_aa_cycle_dues_small_change on public.cycle_dues;
create trigger trg_aa_cycle_dues_small_change before insert or update on public.cycle_dues
  for each row execute function trg_cycle_dues_small_change();

-- ---------------------------------------------------------------------
-- Close the active cycle and open the next one — all or nothing
-- ---------------------------------------------------------------------
create or replace function public.close_cycle(p_name text, p_start date, p_end date) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_old bigint; o record; v_new bigint; b json; r json;
  v_pdep int; v_pexp int; v_open int; v_cash numeric;
  v_carried int := 0; v_round numeric := 0; v_bal numeric; v_due numeric;
begin
  if not is_staff() then raise exception 'Only an admin or manager can close a cycle.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('mealcal.close_cycle'));

  v_old := active_cycle_id();
  if v_old is null then raise exception 'No active cycle to close.'; end if;
  select * into o from cycles where id = v_old;

  p_name := nullif(trim(coalesce(p_name, '')), '');
  if p_name is null then raise exception 'Give the new cycle a name.'; end if;
  if p_start is null or p_end is null or p_end < p_start then raise exception 'Check the new cycle dates.'; end if;
  if p_start <= o.end_date then
    raise exception 'The new cycle must start after % ends (%).', o.name, o.end_date;
  end if;
  if exists (select 1 from cycles where daterange(start_date, end_date, '[]') && daterange(p_start, p_end, '[]')) then
    raise exception 'These dates overlap another cycle.';
  end if;

  -- Same checks as the close screen, repeated here so nothing slips through
  select count(*) into v_pdep from deposits where cycle_id = v_old and status = 'pending';
  select count(*) into v_pexp from expenses where cycle_id = v_old and status = 'pending';
  select count(*) into v_open from cycle_dues
   where to_cycle_id = v_old and status <> 'settled' and abs(abs(due_amount) - abs(coalesce(settled_amount, 0))) >= 1;
  if v_pdep > 0 or v_pexp > 0 then raise exception 'Approve or reject % pending deposit(s) and % pending expense(s) first.', v_pdep, v_pexp; end if;
  if v_open > 0 then raise exception '% carried due(s) are still unpaid.', v_open; end if;

  b := cycle_balances(v_old);
  v_cash := (b->>'cash')::numeric;
  if abs(v_cash) >= small_change_limit() then
    raise exception 'Cash in hand is % — it must be within ৳% of zero before closing.', tk(v_cash), small_change_limit();
  end if;

  perform set_config('mealcal.system', 'on', true);
  update cycles set is_active = false where id = v_old;
  insert into cycles (name, start_date, end_date, is_active) values (p_name, p_start, p_end, true) returning id into v_new;

  for r in select * from json_array_elements(b->'members') loop
    v_bal := (r->>'balance')::numeric;
    if abs(v_bal) < small_change_limit() then
      v_round := v_round + v_bal;               -- too small to carry
    else
      v_due := round(v_bal);                    -- whole taka
      v_round := v_round + (v_bal - v_due);
      insert into cycle_dues (from_cycle_id, to_cycle_id, member_id, due_amount, status, settled_amount)
      values (v_old, v_new, (r->>'member_id')::bigint, v_due, 'pending', 0);
      v_carried := v_carried + 1;
    end if;
  end loop;
  update cycles set round_off = round(v_round, 2) where id = v_old;
  perform set_config('mealcal.system', 'off', true);

  return json_build_object('ok', true, 'closed', v_old, 'new_cycle', v_new, 'carried', v_carried,
                           'round_off', round(v_round, 2), 'rate', round((b->>'rate')::numeric, 4));
end $$;
revoke execute on function public.close_cycle(text, date, date) from public, anon;
grant execute on function public.close_cycle(text, date, date) to authenticated;

-- ---------------------------------------------------------------------
-- Cycle end reminder (staff only, once a day)
-- ---------------------------------------------------------------------
create or replace function public.cycle_end_reminder() returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_today date := local_now()::date; v_days int;
begin
  select * into c from cycles where id = active_cycle_id();
  if c.id is null then return; end if;
  if v_today = c.end_date then
    perform notify('cycle.ending', 'other',
      c.name || ' ends tonight · settle deposits, expenses and dues, then create the next cycle', null,
      array['cycle', 'reminder'], jsonb_build_object('cycle_id', c.id), 'staff');
  elsif v_today > c.end_date then
    v_days := v_today - c.end_date;
    perform notify('cycle.overdue', 'other',
      c.name || ' ended ' || v_days || ' day' || case when v_days = 1 then '' else 's' end
        || ' ago · meals from ' || dlabel(c.end_date + 1) || ' are on hold until the next cycle is created', null,
      array['cycle', 'reminder'], jsonb_build_object('cycle_id', c.id, 'days', v_days), 'staff');
  end if;
end $$;
revoke execute on function public.cycle_end_reminder() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('cycle-end-reminder') where exists (select 1 from cron.job where jobname = 'cycle-end-reminder');
  perform cron.schedule('cycle-end-reminder', '0 4 * * *', 'select public.cycle_end_reminder()');  -- 10:00 AM Dhaka
end $$;

-- ---------------------------------------------------------------------
-- Health check + one-tap repairs (admin / manager)
-- ---------------------------------------------------------------------
create or replace function public.health_check() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  out jsonb := '[]'::jsonb; n int; v numeric; c record; v_today date := local_now()::date;
begin
  if not is_staff() then raise exception 'Only an admin or manager can run the health check.' using errcode = '42501'; end if;
  select * into c from cycles where id = active_cycle_id();

  select count(*) into n from cycles where is_active;
  if n <> 1 then out := out || jsonb_build_object('key','active','level','error','title', n || ' active cycles','detail','Exactly one cycle must be active.'); end if;

  select count(*) into n from cycles a join cycles b on a.id < b.id
   where daterange(a.start_date, a.end_date, '[]') && daterange(b.start_date, b.end_date, '[]');
  if n > 0 then out := out || jsonb_build_object('key','overlap','level','error','title', n || ' overlapping cycle pair(s)','detail','Two cycles cover the same dates. Fix their dates in the database.'); end if;

  select count(*) into n from meals where cycle_id is not null and cycle_id is distinct from cycle_for_date(meal_date);
  if n > 0 then out := out || jsonb_build_object('key','misfiled','level','error','title', n || ' meal row(s) in the wrong cycle','detail','Meals must belong to the cycle that covers their date.','fix','attach'); end if;

  select count(*) into n from meals where cycle_id is null;
  if n > 0 then out := out || jsonb_build_object('key','held','level','info','title', n || ' meal row(s) on hold','detail','Their dates are after the active cycle. They join the next cycle when it is created.'); end if;

  if c.id is not null and v_today > c.end_date then
    out := out || jsonb_build_object('key','ended','level','warn','title', c.name || ' has ended','detail','Settle money, then close it and create the next cycle.');
  end if;

  select count(*) into n from cycle_dues
   where status <> case when abs(coalesce(settled_amount,0)) >= abs(due_amount) - 0.004 then 'settled'
                        when abs(coalesce(settled_amount,0)) > 0.004 then 'settling' else 'pending' end
     and not (status = 'settled' and abs(abs(due_amount) - abs(coalesce(settled_amount,0))) < 1);
  if n > 0 then out := out || jsonb_build_object('key','due_status','level','warn','title', n || ' due(s) with a wrong status','detail','Paid amount and status do not match.','fix','due_status'); end if;

  select count(*), coalesce(sum(due_amount - coalesce(settled_amount,0)), 0) into n, v from cycle_dues
   where status <> 'settled' and abs(due_amount - coalesce(settled_amount,0)) < small_change_limit();
  if n > 0 then out := out || jsonb_build_object('key','tiny_dues','level','warn','title', n || ' tiny due(s) under ৳' || small_change_limit(),
     'detail','Total ' || tk(v) || '. Clear them into the cycle round-off.','fix','tiny_dues'); end if;

  if c.id is not null then
    select count(*) into n from deposits where cycle_id = c.id and status = 'pending' and created_at < now() - interval '3 days';
    if n > 0 then out := out || jsonb_build_object('key','old_dep','level','info','title', n || ' deposit request(s) waiting over 3 days','detail','Approve or reject them on the Deposits page.'); end if;
    select count(*) into n from expenses where cycle_id = c.id and status = 'pending' and created_at < now() - interval '3 days';
    if n > 0 then out := out || jsonb_build_object('key','old_exp','level','info','title', n || ' expense request(s) waiting over 3 days','detail','Approve or reject them on the Expenses page.'); end if;

    select count(*) into n from generate_series(greatest(c.start_date, v_today - 14), least(c.end_date, v_today - 1), interval '1 day') g(d)
     where not exists (select 1 from meal_day_reports r where r.session_date = g.d::date);
    if n > 0 then out := out || jsonb_build_object('key','missed_entry','level','warn','title', n || ' day(s) without an automatic meal entry (last 14 days)','detail','Run "Send to tracker" for those days or check the scheduler.'); end if;
  end if;

  return json_build_object('ok', jsonb_array_length(out) = 0, 'checked_at', now(), 'issues', out);
end $$;
revoke execute on function public.health_check() from public, anon;
grant execute on function public.health_check() to authenticated;

create or replace function public.health_repair(p_key text) returns json
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  if not is_staff() then raise exception 'Only an admin or manager can repair data.' using errcode = '42501'; end if;
  perform set_config('mealcal.silent', 'on', true);
  perform set_config('mealcal.system', 'on', true);
  if p_key = 'attach' then
    n := attach_rows_to_cycles();
  elsif p_key = 'due_status' then
    update cycle_dues set status = case when abs(coalesce(settled_amount,0)) >= abs(due_amount) - 0.004 then 'settled'
                                         when abs(coalesce(settled_amount,0)) > 0.004 then 'settling' else 'pending' end
     where status <> case when abs(coalesce(settled_amount,0)) >= abs(due_amount) - 0.004 then 'settled'
                          when abs(coalesce(settled_amount,0)) > 0.004 then 'settling' else 'pending' end
       and not (status = 'settled' and abs(abs(due_amount) - abs(coalesce(settled_amount,0))) < 1);
    get diagnostics n = row_count;
  elsif p_key = 'tiny_dues' then
    for r in select id, from_cycle_id, due_amount - coalesce(settled_amount,0) as left_amt from cycle_dues
              where status <> 'settled' and abs(due_amount - coalesce(settled_amount,0)) < small_change_limit() loop
      update cycles set round_off = round(round_off + r.left_amt, 2) where id = r.from_cycle_id;
      update cycle_dues set settled_amount = due_amount, status = 'settled', settled_at = now() where id = r.id;
      n := n + 1;
    end loop;
  else
    raise exception 'Unknown repair: %', p_key;
  end if;
  perform set_config('mealcal.system', 'off', true);
  perform set_config('mealcal.silent', 'off', true);
  if n > 0 then
    perform notify('health.repaired', 'other', 'Data repair · ' || p_key || ' · ' || n || ' row(s) fixed' || by_suffix(null),
                   null, array['admin'], jsonb_build_object('key', p_key, 'rows', n), 'staff');
  end if;
  return json_build_object('ok', true, 'key', p_key, 'rows', n);
end $$;
revoke execute on function public.health_repair(text) from public, anon;
grant execute on function public.health_repair(text) to authenticated;
