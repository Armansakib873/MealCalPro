-- =====================================================================
-- MealCal Pro · Migration 06 · Fix: "Failed to save plan" for normal users
--
-- An upsert (INSERT … ON CONFLICT DO UPDATE) fires the BEFORE INSERT trigger first,
-- even when the card already exists. The INSERT branch compared every slot with the
-- member's DEFAULTS, so a night toggle could be rejected because the same card's Day
-- value (which belongs to the previous, locked session) differed from the default.
--
-- Fix: if the card already exists, the INSERT branch does nothing; the BEFORE UPDATE
-- branch that follows judges only the values that really change.
-- =====================================================================
create or replace function public.meal_plans_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o_night numeric; o_day numeric; o_gn numeric; o_gd numeric;
  m record;
begin
  new.night_count := greatest(0, least(coalesce(new.night_count,0), 1));
  new.day_count   := greatest(0, least(coalesce(new.day_count,0), 1));
  new.guest_night_count := greatest(0, least(coalesce(new.guest_night_count,0), 20));
  new.guest_day_count   := greatest(0, least(coalesce(new.guest_day_count,0), 20));
  new.updated_at := now();
  if is_system() or is_staff() then return new; end if;

  if tg_op = 'UPDATE' then
    o_night := old.night_count; o_day := old.day_count; o_gn := old.guest_night_count; o_gd := old.guest_day_count;
  else
    -- Upsert onto an existing card: let the UPDATE check decide (it sees the real old values)
    if exists (select 1 from meal_plans where member_id = new.member_id and plan_date = new.plan_date) then
      return new;
    end if;
    select default_night_on, default_day_on, meal_shutdown_at into m from members where id = new.member_id;
    o_night := case when m.default_night_on and m.meal_shutdown_at is null then 1 else 0 end;
    o_day   := case when m.default_day_on and m.meal_shutdown_at is null then 1 else 0 end;
    o_gn := 0; o_gd := 0;
  end if;

  if (new.night_count is distinct from o_night or new.guest_night_count is distinct from o_gn)
     and is_slot_locked(new.plan_date, 'night') then
    raise exception 'Night meal for % is locked (bazar time or past session). Ask an admin.', dlabel(new.plan_date) using errcode = '42501';
  end if;
  if (new.day_count is distinct from o_day or new.guest_day_count is distinct from o_gd)
     and is_slot_locked(new.plan_date, 'day') then
    raise exception 'Day meal for % is locked (bazar time or past session). Ask an admin.', dlabel(new.plan_date) using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.meal_plans_guard() from public, anon, authenticated;

-- =====================================================================
-- Change a default meal with an explicit choice (one clean notification):
--   p_apply_existing = true  → also switch every OPEN schedule card from the
--                               current session onward (locked/past ones are untouched)
--   p_apply_existing = false → only cards created later follow the new default
-- =====================================================================
create or replace function public.set_default_meal(p_slot text, p_on boolean, p_apply_existing boolean,
                                                   p_member_id bigint default null)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_member bigint := coalesce(p_member_id, my_member_id());
  m record;
  v_from date := current_session_date();      -- first night card that can change
  v_first date;                                -- first card date for this slot
  v_last date;
  v_cards int := 0;
  v_label text := case when p_slot = 'day' then 'Day' else 'Night' end;
begin
  if p_slot not in ('day','night') then raise exception 'Unknown meal.'; end if;
  if not (is_staff() or (is_approved_member() and v_member = my_member_id())) then
    raise exception 'You can only change your own meals.' using errcode = '42501';
  end if;
  select * into m from members where id = v_member for update;
  if m.id is null or not m.is_approved then raise exception 'Member not found.'; end if;

  if not is_staff() and is_slot_locked(v_from, 'night') then v_from := v_from + 1; end if;
  v_first := case when p_slot = 'day' then v_from + 1 else v_from end;
  select max(plan_date) into v_last from meal_plans where member_id = v_member;

  perform set_config('mealcal.silent', 'on', true);
  perform set_config('mealcal.system', 'on', true);
  if p_slot = 'day' then
    update members set default_day_on = p_on where id = v_member;
  else
    update members set default_night_on = p_on where id = v_member;
  end if;
  if p_apply_existing then
    if p_slot = 'day' then
      update meal_plans set day_count = case when p_on then 1 else 0 end
       where member_id = v_member and plan_date >= v_first and day_count is distinct from (case when p_on then 1 else 0 end);
    else
      update meal_plans set night_count = case when p_on then 1 else 0 end
       where member_id = v_member and plan_date >= v_first and night_count is distinct from (case when p_on then 1 else 0 end);
    end if;
    get diagnostics v_cards = row_count;
  end if;
  perform set_config('mealcal.silent', 'off', true);
  perform set_config('mealcal.system', 'off', true);

  perform notify(case when p_on then 'meal.default.on' else 'meal.default.off' end, 'meal',
    m.name || ' · Default ' || v_label || ' meal ' || case when p_on then 'OFF → ON' else 'ON → OFF' end
      || case when p_apply_existing
              then ' · all ' || v_label || ' meals turned ' || case when p_on then 'ON' else 'OFF' end || ' from ' || dlabel(v_first)
                   || ' (' || v_cards || ' card' || case when v_cards = 1 then '' else 's' end || ' changed)'
              else ' · existing cards unchanged; applies to new cards after ' || dlabel(coalesce(v_last, v_first + 7)) end
      || by_suffix(m.id),
    m.id, array['meal', 'default', p_slot] || case when p_apply_existing then array['important'] else '{}' end,
    jsonb_build_object('slot', p_slot, 'on', p_on, 'from', v_first, 'cards', v_cards));
  return json_build_object('ok', true, 'from', v_first, 'cards', v_cards, 'last_card', v_last);
end $$;
revoke execute on function public.set_default_meal(text, boolean, boolean, bigint) from public, anon;
grant execute on function public.set_default_meal(text, boolean, boolean, bigint) to authenticated;
