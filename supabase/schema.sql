-- Optional Focuzzz Cloud Tables for Pathly Supabase (jmlywnencedbherpyayr.supabase.co)
-- Run in Supabase SQL Editor to enable persistent cloud history alongside Supabase Realtime.

create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  duration_minutes int not null check (duration_minutes > 0),
  skill text,
  completed_at timestamptz not null default now()
);

create table if not exists public.focuzzz_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text default '',
  category text default 'Data Eng',
  author_name text not null,
  is_public boolean not null default true,
  youtube_url text not null,
  video_id text not null,
  resource_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.focuzzz_user_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tasks_json jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.focuzzz_friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  target_handle text not null,
  created_at timestamptz not null default now()
);

alter table public.focus_sessions enable row level security;
alter table public.focuzzz_courses enable row level security;
alter table public.focuzzz_user_state enable row level security;
alter table public.focuzzz_friend_requests enable row level security;

create policy "Users manage own focus sessions" on public.focus_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Public courses readable by all" on public.focuzzz_courses
  for select using (is_public = true or auth.uid() = user_id);

create policy "Users manage own courses" on public.focuzzz_courses
  for insert with check (auth.uid() = user_id);

create policy "Users manage own state" on public.focuzzz_user_state
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users send friend requests" on public.focuzzz_friend_requests
  for insert with check (auth.uid() = sender_id);
