-- ============================================================================
-- Focuzzz: End-to-End Friends (`public.friendships`) RLS & Realtime Setup
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard/project/jmlywnencedbherpyayr/sql/new)
-- ============================================================================

-- 1. Grants & Row Level Security on `public.friendships`
grant select, insert, update, delete on public.friendships to authenticated;
alter table public.friendships enable row level security;

-- Read own friendships (sent or received)
drop policy if exists "focuzzz_friendships_select_own" on public.friendships;
create policy "focuzzz_friendships_select_own"
  on public.friendships for select
  to authenticated
  using (auth.uid() = user_id or auth.uid() = friend_id);

-- Send a friend request (only as yourself, and never to yourself)
drop policy if exists "focuzzz_friendships_insert_self" on public.friendships;
create policy "focuzzz_friendships_insert_self"
  on public.friendships for insert
  to authenticated
  with check (auth.uid() = user_id and user_id <> friend_id);

-- Accept a friend request (recipient can update status to 'accepted')
drop policy if exists "focuzzz_friendships_update_participant" on public.friendships;
create policy "focuzzz_friendships_update_participant"
  on public.friendships for update
  to authenticated
  using (auth.uid() = friend_id or auth.uid() = user_id)
  with check (auth.uid() = friend_id or auth.uid() = user_id);

-- Decline, cancel, or remove a friendship (either participant)
drop policy if exists "focuzzz_friendships_delete_participant" on public.friendships;
create policy "focuzzz_friendships_delete_participant"
  on public.friendships for delete
  to authenticated
  using (auth.uid() = user_id or auth.uid() = friend_id);

-- 2. Enable Realtime on `public.friendships` for instant incoming request & accept sync
do $$
begin
  begin
    alter publication supabase_realtime add table public.friendships;
  exception when duplicate_object then null;
  end;
end $$;
