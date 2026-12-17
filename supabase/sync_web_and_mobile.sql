-- ============================================================================
-- Focuzzz Bi-Directional Web (focuzzz-study.vercel.app) <-> Mobile/APK Sync
-- Idempotent SQL Migration for Supabase (https://jmlywnencedbherpyayr.supabase.co)
-- Safe to run multiple times in Supabase SQL Editor.
-- ============================================================================

-- 1. Align `profiles` table columns for unified stats, streaks, and avatars
alter table public.profiles
  add column if not exists total_focus_minutes integer default 0,
  add column if not exists current_streak integer default 0,
  add column if not exists longest_streak integer default 0,
  add column if not exists daily_goal_minutes integer default 240,
  add column if not exists avatar_url text,
  add column if not exists last_seen_at timestamptz default now();

-- 2. Align `study_sessions` table columns for web & mobile parity
alter table public.study_sessions
  add column if not exists duration_minutes integer,
  add column if not exists duration_seconds integer,
  add column if not exists subject text,
  add column if not exists task_title text,
  add column if not exists source text default 'web',
  add column if not exists completed_at timestamptz default now();

create index if not exists idx_study_sessions_user_created
  on public.study_sessions (user_id, created_at desc);

-- 3. Align `tasks` table columns (supports both `completed` and `is_completed`)
alter table public.tasks
  add column if not exists completed boolean default false,
  add column if not exists is_completed boolean default false,
  add column if not exists tag text default 'study',
  add column if not exists target_minutes integer default 25,
  add column if not exists skill text,
  add column if not exists lesson_id text,
  add column if not exists youtube_url text;

create index if not exists idx_tasks_user_created
  on public.tasks (user_id, created_at desc);

-- 4. Create unified `courses` table (user-uploaded & public community courses)
create table if not exists public.courses (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text default '',
  category text default 'Study',
  author_name text default 'Community',
  is_public boolean not null default true,
  duration text default 'YouTube',
  youtube_url text default '',
  video_id text default '',
  resource_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_courses_public_created
  on public.courses (is_public, created_at desc);

-- 5. Create unified `course_progress` table (enrollment & completion per user)
create table if not exists public.course_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null,
  enrolled boolean not null default true,
  completed boolean not null default false,
  completed_lessons jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

-- 6. Enable Row Level Security (RLS) on all shared sync tables
alter table public.profiles enable row level security;
alter table public.study_sessions enable row level security;
alter table public.tasks enable row level security;
alter table public.courses enable row level security;
alter table public.course_progress enable row level security;

-- 7. Idempotent RLS Policies (`auth.uid() = user_id`)
-- profiles
drop policy if exists "focuzzz_profiles_own_select" on public.profiles;
create policy "focuzzz_profiles_own_select"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "focuzzz_profiles_own_upsert" on public.profiles;
create policy "focuzzz_profiles_own_upsert"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "focuzzz_profiles_own_update" on public.profiles;
create policy "focuzzz_profiles_own_update"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- study_sessions
drop policy if exists "focuzzz_sessions_own_all" on public.study_sessions;
create policy "focuzzz_sessions_own_all"
  on public.study_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- tasks
drop policy if exists "focuzzz_tasks_own_all" on public.tasks;
create policy "focuzzz_tasks_own_all"
  on public.tasks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- courses (public courses readable by anyone including guests, private/write restricted to owner)
grant select on public.courses to anon, authenticated;

drop policy if exists "focuzzz_courses_read" on public.courses;
create policy "focuzzz_courses_read"
  on public.courses for select
  to anon, authenticated
  using (is_public = true or auth.uid() = user_id);

drop policy if exists "focuzzz_courses_own_write" on public.courses;
create policy "focuzzz_courses_own_write"
  on public.courses for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- course_progress
drop policy if exists "focuzzz_course_progress_own_all" on public.course_progress;
create policy "focuzzz_course_progress_own_all"
  on public.course_progress for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 8. Enable Supabase Realtime (`postgres_changes`) for instant bi-directional sync
do $$
begin
  begin
    alter publication supabase_realtime add table public.profiles;
  exception when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.study_sessions;
  exception when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.tasks;
  exception when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.courses;
  exception when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.course_progress;
  exception when duplicate_object then null;
  end;
end $$;
