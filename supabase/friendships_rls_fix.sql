-- ============================================================================
-- Focuzzz: Complete Friends (`user_low_id`/`user_high_id`) + Missing Table Grants Fix
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard/project/jmlywnencedbherpyayr/sql/new)
-- ============================================================================

-- 1. Fix missing authenticated GRANTs spotted in live QA (profiles, course_progress, activity_logs)
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.course_progress to authenticated;
grant select, insert on public.activity_logs to authenticated;

-- 2. Grants & Row Level Security on `public.friendships` (`user_low_id`, `user_high_id`, `requested_by`, `state`)
grant select, insert, update, delete on public.friendships to authenticated;
alter table public.friendships enable row level security;

drop policy if exists "focuzzz_friendships_select_own" on public.friendships;
create policy "focuzzz_friendships_select_own"
  on public.friendships for select
  to authenticated
  using (auth.uid() = user_low_id or auth.uid() = user_high_id);

drop policy if exists "focuzzz_friendships_insert_self" on public.friendships;
create policy "focuzzz_friendships_insert_self"
  on public.friendships for insert
  to authenticated
  with check (
    auth.uid() = requested_by
    and (auth.uid() = user_low_id or auth.uid() = user_high_id)
    and user_low_id <> user_high_id
  );

drop policy if exists "focuzzz_friendships_update_participant" on public.friendships;
create policy "focuzzz_friendships_update_participant"
  on public.friendships for update
  to authenticated
  using (auth.uid() = user_low_id or auth.uid() = user_high_id)
  with check (auth.uid() = user_low_id or auth.uid() = user_high_id);

drop policy if exists "focuzzz_friendships_delete_participant" on public.friendships;
create policy "focuzzz_friendships_delete_participant"
  on public.friendships for delete
  to authenticated
  using (auth.uid() = user_low_id or auth.uid() = user_high_id);

-- 3. Enable Realtime on `public.friendships`
do $$
begin
  begin
    alter publication supabase_realtime add table public.friendships;
  exception when duplicate_object then null;
  end;
end $$;
