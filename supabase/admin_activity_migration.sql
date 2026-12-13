-- ============================================================================
-- Focuzzz / Pathly: Idempotent Admin Provisioning, Profile Sync & Co-Study Logs
-- Run once in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/jmlywnencedbherpyayr/sql/new
-- ============================================================================

-- 1. Ensure `public.profiles` has tracking & admin columns
alter table public.profiles
  add column if not exists email text,
  add column if not exists display_name text,
  add column if not exists avatar_url text,
  add column if not exists is_admin boolean not null default false,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists last_seen_at timestamptz not null default now();

-- 2. Idempotently find aliradwa999@gmail.com in auth.users and upsert into public.profiles with is_admin = true
insert into public.profiles (id, email, display_name, is_admin, created_at, last_seen_at)
select
  u.id,
  u.email,
  coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), nullif(u.raw_user_meta_data ->> 'full_name', ''), 'Radwa'),
  true,
  coalesce(u.created_at, now()),
  now()
from auth.users u
where lower(u.email) = lower('aliradwa999@gmail.com')
on conflict (id) do update set
  email = excluded.email,
  display_name = coalesce(nullif(public.profiles.display_name, ''), 'Radwa'),
  is_admin = true,
  last_seen_at = now();

-- 3. Create `public.activity_logs` for sign-ups, logins, room co-study joins & completed focus sessions
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_name text,
  user_email text,
  user_avatar_url text,
  event_type text not null check (
    event_type in (
      'user_signed_up',
      'user_logged_in',
      'room_joined',
      'focus_session_completed'
    )
  ),
  room_id text,
  room_name text,
  co_present_user_ids text[] not null default '{}',
  co_present_names text[] not null default '{}',
  duration_minutes int,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_created_at on public.activity_logs (created_at desc);
create index if not exists idx_activity_logs_user_id on public.activity_logs (user_id);

-- 4. Postgres Trigger on `auth.users` insert -> guarantees `profiles` row + `user_signed_up` log
create or replace function public.handle_new_focuzzz_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_avatar text;
  v_admin boolean;
begin
  v_admin := lower(coalesce(new.email, '')) = lower('aliradwa999@gmail.com');
  v_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'display_name', ''),
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    case when v_admin then 'Radwa' else split_part(coalesce(new.email, ''), '@', 1) end,
    'Student'
  );
  v_avatar := coalesce(
    new.raw_user_meta_data ->> 'custom_avatar_url',
    new.raw_user_meta_data ->> 'avatar_url',
    new.raw_user_meta_data ->> 'picture'
  );

  insert into public.profiles (id, email, display_name, avatar_url, is_admin, created_at, last_seen_at)
  values (new.id, new.email, v_name, v_avatar, v_admin, now(), now())
  on conflict (id) do update set
    email = coalesce(excluded.email, public.profiles.email),
    display_name = coalesce(nullif(public.profiles.display_name, ''), excluded.display_name),
    avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
    is_admin = public.profiles.is_admin or excluded.is_admin,
    last_seen_at = now();

  insert into public.activity_logs (user_id, user_name, user_email, user_avatar_url, event_type)
  values (new.id, v_name, new.email, v_avatar, 'user_signed_up');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_focuzzz on auth.users;
create trigger on_auth_user_created_focuzzz
  after insert on auth.users
  for each row execute function public.handle_new_focuzzz_user();

-- 5. Strict Admin-Only Row Level Security (RLS) Policies
alter table public.activity_logs enable row level security;

create or replace function public.is_focuzzz_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_admin = true
  )
  or lower(coalesce(auth.jwt() ->> 'email', '')) = lower('aliradwa999@gmail.com');
$$;

drop policy if exists "Users insert own activity logs" on public.activity_logs;
create policy "Users insert own activity logs"
  on public.activity_logs
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users or admins read activity logs" on public.activity_logs;
create policy "Users or admins read activity logs"
  on public.activity_logs
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_focuzzz_admin());

drop policy if exists "Admins can read all profiles" on public.profiles;
create policy "Admins can read all profiles"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id or public.is_focuzzz_admin());

drop policy if exists "Users upsert own profile" on public.profiles;
create policy "Users upsert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Admins can read all study_rooms" on public.study_rooms;
create policy "Admins can read all study_rooms"
  on public.study_rooms
  for select
  to authenticated
  using (public.is_focuzzz_admin());

drop policy if exists "Admins can read all study_sessions" on public.study_sessions;
create policy "Admins can read all study_sessions"
  on public.study_sessions
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_focuzzz_admin());

-- 6. Enable Realtime on activity_logs for live Admin Monitor updates
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'activity_logs'
  ) then
    alter publication supabase_realtime add table public.activity_logs;
  end if;
end $$;

