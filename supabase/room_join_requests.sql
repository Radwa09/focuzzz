-- ============================================================================
-- Focuzzz Room Discovery & Owner-Approved Join Requests Migration
-- Idempotent SQL for Supabase (https://jmlywnencedbherpyayr.supabase.co)
-- Safe to run multiple times in Supabase SQL Editor.
-- ============================================================================

-- 1. Ensure `study_rooms` supports approval flag & host ownership
alter table public.study_rooms
  add column if not exists requires_approval boolean not null default false;

-- 2. Create `room_join_requests` table
create table if not exists public.room_join_requests (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  requester_id uuid not null references auth.users(id) on delete cascade,
  host_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now()
);

create index if not exists idx_room_join_requests_host_status
  on public.room_join_requests (host_id, status, created_at desc);

create index if not exists idx_room_join_requests_requester
  on public.room_join_requests (requester_id, room_id);

-- 3. Enable Row Level Security (RLS)
alter table public.room_join_requests enable row level security;

-- Requesters can insert their own pending join requests
drop policy if exists "focuzzz_join_req_requester_insert" on public.room_join_requests;
create policy "focuzzz_join_req_requester_insert"
  on public.room_join_requests for insert
  with check (auth.uid() = requester_id);

-- Requesters can view their own requests; Room Hosts can view requests for their rooms
drop policy if exists "focuzzz_join_req_select" on public.room_join_requests;
create policy "focuzzz_join_req_select"
  on public.room_join_requests for select
  using (auth.uid() = requester_id or auth.uid() = host_id);

-- Room Hosts can accept or decline requests for their rooms
drop policy if exists "focuzzz_join_req_host_update" on public.room_join_requests;
create policy "focuzzz_join_req_host_update"
  on public.room_join_requests for update
  using (auth.uid() = host_id)
  with check (auth.uid() = host_id);

-- 4. Enable Supabase Realtime (`postgres_changes`) for live host alerts & instant entry
do $$
begin
  begin
    alter publication supabase_realtime add table public.room_join_requests;
  exception when duplicate_object then null;
  end;
end $$;
