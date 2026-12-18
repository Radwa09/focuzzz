-- ============================================================================
-- Focuzzz: Grant Authenticated Write Permissions on `public.tasks`
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard/project/jmlywnencedbherpyayr/sql/new)
-- ============================================================================

grant select, insert, update, delete on public.tasks to authenticated;
alter table public.tasks enable row level security;

drop policy if exists "focuzzz_tasks_own_all" on public.tasks;
create policy "focuzzz_tasks_own_all"
  on public.tasks for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
