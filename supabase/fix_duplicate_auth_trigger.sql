-- ============================================================================
-- Focuzzz: Fix Duplicate `auth.users` Trigger Causing `23505 profiles_pkey` on Magic Link / Sign-Up
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard/project/jmlywnencedbherpyayr/sql/new)
-- ============================================================================

-- Drop any legacy/duplicate AFTER INSERT triggers on auth.users that insert into public.profiles without ON CONFLICT
do $$
declare
  r record;
begin
  for r in
    select tgname
    from pg_trigger
    where tgrelid = 'auth.users'::regclass
      and not tgisinternal
      and tgname <> 'on_auth_user_created_focuzzz'
  loop
    execute format('drop trigger if exists %I on auth.users;', r.tgname);
  end loop;
end $$;
