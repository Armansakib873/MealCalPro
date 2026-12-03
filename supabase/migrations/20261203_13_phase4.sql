-- =====================================================================
-- MealCal Pro — 13: Mess settings, monthly PDF reports, tracker bulk edit
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Limits now come from Mess Settings (app_config), with safe defaults
-- ---------------------------------------------------------------------
create or replace function public.small_change_limit() returns numeric
language sql stable security definer set search_path = public as $$
  select least(10, greatest(0, coalesce(
    (select nullif(value_text, '')::numeric from app_config where key_name = 'small_change_limit'), 2)))
$$;

create or replace function public.cycle_retention_months() returns int
language sql stable security definer set search_path = public as $$
  select least(36, greatest(3, coalesce(
    (select nullif(value_text, '')::int from app_config where key_name = 'retention_months'), 12)))
$$;

-- ---------------------------------------------------------------------
-- 2. Save Mess Settings (admin) — one validated call
-- ---------------------------------------------------------------------
create or replace function public.save_mess_settings(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_name text := nullif(trim(coalesce(p->>'mess_name', '')), '');
  v_logo text := nullif(trim(coalesce(p->>'mess_logo', '')), '');
  v_ret int := (p->>'retention_months')::int;
  v_small numeric := (p->>'small_change_limit')::numeric;
  v_dn boolean := (p->>'default_night_on')::boolean;
  v_dd boolean := (p->>'default_day_on')::boolean;
begin
  if not is_admin() then raise exception 'Only the admin can change Mess Settings.' using errcode = '42501'; end if;
  if v_name is not null and length(v_name) > 40 then raise exception 'Mess name: 40 characters at most.'; end if;
  if v_logo is not null and v_logo !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/avatars/' then
    raise exception 'Logo must be uploaded in the app.';
  end if;
  if v_ret is null or v_ret < 3 or v_ret > 36 then raise exception 'Keep history: 3 to 36 months.'; end if;
  if v_small is null or v_small < 0 or v_small > 10 then raise exception 'Small-change limit: ৳0 to ৳10.'; end if;

  insert into app_config (key_name, value_text) values
    ('mess_name', coalesce(v_name, '')), ('mess_logo', coalesce(v_logo, '')),
    ('retention_months', v_ret::text), ('small_change_limit', v_small::text),
    ('default_night_on', coalesce(v_dn, true)::text), ('default_day_on', coalesce(v_dd, true)::text)
  on conflict (key_name) do update set value_text = excluded.value_text;

  -- New members start with these default meals
  execute format('alter table public.members alter column default_night_on set default %L', coalesce(v_dn, true));
  execute format('alter table public.members alter column default_day_on set default %L', coalesce(v_dd, true));
  return json_build_object('ok', true);
end $$;
revoke execute on function public.save_mess_settings(jsonb) from public, anon;
grant execute on function public.save_mess_settings(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Monthly PDF reports — private bucket, readable by approved members
-- ---------------------------------------------------------------------
alter table public.cycles add column if not exists report_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reports', 'reports', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

drop policy if exists reports_read on storage.objects;
create policy reports_read on storage.objects for select to authenticated
  using (bucket_id = 'reports' and public.is_approved_member());
drop policy if exists reports_write on storage.objects;
create policy reports_write on storage.objects for insert to authenticated
  with check (bucket_id = 'reports' and public.is_staff());
drop policy if exists reports_update on storage.objects;
create policy reports_update on storage.objects for update to authenticated
  using (bucket_id = 'reports' and public.is_staff()) with check (bucket_id = 'reports' and public.is_staff());

create or replace function public.set_cycle_report(p_cycle bigint, p_path text) returns json
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  if not is_staff() then raise exception 'Only an admin or manager can save reports.' using errcode = '42501'; end if;
  if p_path !~ '^cycle-[0-9]+/[A-Za-z0-9_.-]+\.pdf$' then raise exception 'Bad report path.'; end if;
  perform set_config('mealcal.silent', 'on', true);
  update cycles set report_path = p_path where id = p_cycle returning * into c;
  perform set_config('mealcal.silent', 'off', true);
  if c.id is null then raise exception 'Cycle not found.'; end if;
  perform notify('cycle.report', 'other', 'Monthly report ready · ' || c.name || ' · tap to open', null,
                 array['cycle', 'report'], jsonb_build_object('cycle_id', c.id, 'path', p_path));
  return json_build_object('ok', true);
end $$;
revoke execute on function public.set_cycle_report(bigint, text) from public, anon;
grant execute on function public.set_cycle_report(bigint, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Tracker bulk edit (staff): many cells in one transaction, one notice.
--    items: [{member_id, session_date, night?:0|1, day?:0|1}]
--      night → meals(session_date).night_count, day → meals(session_date+1).day_count
--    Returns the previous values so the app can undo.
-- ---------------------------------------------------------------------
create or replace function public.tracker_bulk_set(p_items jsonb, p_label text default null) returns json
language plpgsql security definer set search_path = public as $$
declare
  it jsonb; v_m bigint; v_d date; prev jsonb := '[]'::jsonb; n int := 0;
  o_n numeric; o_d numeric;
begin
  if not is_staff() then raise exception 'Only an admin or manager can bulk edit.' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Nothing selected.'; end if;
  if jsonb_array_length(p_items) > 1000 then raise exception 'Too many cells at once (max 1000).'; end if;
  perform set_config('mealcal.silent', 'on', true);
  for it in select * from jsonb_array_elements(p_items) loop
    v_m := (it->>'member_id')::bigint; v_d := (it->>'session_date')::date;
    select night_count into o_n from meals where member_id = v_m and meal_date = v_d;
    select day_count into o_d from meals where member_id = v_m and meal_date = v_d + 1;
    prev := prev || jsonb_build_object('member_id', v_m, 'session_date', v_d,
                                       'night', coalesce(o_n, 0), 'day', coalesce(o_d, 0));
    if it ? 'night' then
      insert into meals (member_id, meal_date, night_count, day_count, guest_night_count, guest_day_count)
      values (v_m, v_d, greatest(0, least(1, (it->>'night')::numeric)), 0, 0, 0)
      on conflict (member_id, meal_date) do update set night_count = excluded.night_count, updated_at = now();
    end if;
    if it ? 'day' then
      insert into meals (member_id, meal_date, night_count, day_count, guest_night_count, guest_day_count)
      values (v_m, v_d + 1, 0, greatest(0, least(1, (it->>'day')::numeric)), 0, 0)
      on conflict (member_id, meal_date) do update set day_count = excluded.day_count, updated_at = now();
    end if;
    n := n + 1;
  end loop;
  perform set_config('mealcal.silent', 'off', true);
  perform notify('tracker.bulk', 'meal',
    'Tracker bulk edit · ' || n || ' cell' || case when n = 1 then '' else 's' end
      || coalesce(' · ' || nullif(trim(p_label), ''), '') || by_suffix(null),
    null, array['tracker', 'by-staff'], jsonb_build_object('cells', n));
  return json_build_object('ok', true, 'cells', n, 'previous', prev);
end $$;
revoke execute on function public.tracker_bulk_set(jsonb, text) from public, anon;
grant execute on function public.tracker_bulk_set(jsonb, text) to authenticated;
