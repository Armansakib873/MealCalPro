-- =====================================================================
-- MealCal Pro — 14: Members waiting for approval can READ everything
--
-- Decision by the mess admin: a person who signed up (has a members row) sees the
-- whole app read-only while waiting — meals, balances, deposits, expenses,
-- reports. Writing still needs approval (all write policies and RPC checks keep
-- using is_approved_member() / is_staff()). Anonymous visitors still see nothing.
-- =====================================================================

create or replace function public.is_member_reader() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid())
$$;
revoke execute on function public.is_member_reader() from public, anon;
grant execute on function public.is_member_reader() to authenticated;

-- Every SELECT policy that required approval now accepts any signed-up member
do $$ declare p record; q text; begin
  for p in select schemaname, tablename, policyname, qual from pg_policies
            where schemaname in ('public', 'storage') and cmd = 'SELECT' and qual like '%is_approved_member()%' loop
    q := replace(p.qual, 'is_approved_member()', 'is_member_reader()');
    execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, q);
  end loop;
end $$;

-- Read-only money functions accept them too
do $$ declare f text; d text; begin
  foreach f in array array['public.cycle_balances(bigint)', 'public.cycle_forecast(bigint)', 'public.rate_trend()'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('is_member_reader()' in d) = 0 then
      execute replace(d, 'not is_approved_member()', 'not is_member_reader()');
    end if;
  end loop;
end $$;
