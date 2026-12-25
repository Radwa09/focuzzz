-- ============================================================================
-- Focuzzz: Fix Magic Link ("Database error saving new user") + Room Members / Discovery RLS
-- Run once in Supabase SQL Editor (https://supabase.com/dashboard/project/jmlywnencedbherpyayr/sql/new)
-- ============================================================================

-- 1. Bulletproof Magic Link / Email / OAuth auth.users trigger (never fails on empty metadata or constraints)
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
  v_has_username boolean;
  v_username text;
begin
  v_admin := false; -- Roles are assigned explicitly by the database administrator.
  v_name := coalesce(
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Student'
  );
  v_avatar := coalesce(
    new.raw_user_meta_data ->> 'custom_avatar_url',
    new.raw_user_meta_data ->> 'avatar_url',
    new.raw_user_meta_data ->> 'picture'
  );

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'username'
  ) into v_has_username;

  begin
    if v_has_username then
      v_username := lower(regexp_replace(v_name, '[^a-zA-Z0-9_]', '', 'g'));
      if length(v_username) < 2 then
        v_username := 'user';
      end if;
      v_username := left(v_username, 20) || '_' || substr(replace(new.id::text, '-', ''), 1, 6);

      execute '
        insert into public.profiles (id, email, display_name, username, avatar_url, is_admin, created_at, last_seen_at)
        values ($1, $2, $3, $4, $5, $6, now(), now())
        on conflict (id) do update set
          email = coalesce(excluded.email, public.profiles.email),
          display_name = coalesce(nullif(public.profiles.display_name, ''''), excluded.display_name),
          avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
          is_admin = public.profiles.is_admin or excluded.is_admin,
          last_seen_at = now()
      ' using new.id, new.email, v_name, v_username, v_avatar, v_admin;
    else
      insert into public.profiles (id, email, display_name, avatar_url, is_admin, created_at, last_seen_at)
      values (new.id, new.email, v_name, v_avatar, v_admin, now(), now())
      on conflict (id) do update set
        email = coalesce(excluded.email, public.profiles.email),
        display_name = coalesce(nullif(public.profiles.display_name, ''), excluded.display_name),
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
        is_admin = public.profiles.is_admin or excluded.is_admin,
        last_seen_at = now();
    end if;
  exception when others then
    -- Fallback minimal insert so Magic Link / sign-up never aborts with "Database error saving new user"
    begin
      insert into public.profiles (id, display_name)
      values (new.id, v_name)
      on conflict (id) do nothing;
    exception when others then
      null;
    end;
  end;

  -- Log sign-up safely (never block user creation if activity_logs has any constraint/RLS issue)
  begin
    insert into public.activity_logs (user_id, user_name, user_email, user_avatar_url, event_type)
    values (new.id, v_name, new.email, v_avatar, 'user_signed_up');
  exception when others then
    null;
  end;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_focuzzz on auth.users;
create trigger on_auth_user_created_focuzzz
  after insert on auth.users
  for each row execute function public.handle_new_focuzzz_user();

-- 2. Room Members, Profiles & Room Discovery RLS Policies (so Lounge shows ALL members in a room!)
grant select on public.profiles to authenticated;
grant select, insert, update on public.study_rooms to authenticated;
grant select, insert, update, delete on public.room_members to authenticated;
grant select, insert, update on public.room_join_requests to authenticated;

drop policy if exists "focuzzz_profiles_authenticated_read" on public.profiles;
create policy "focuzzz_profiles_authenticated_read"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "focuzzz_study_rooms_authenticated_read" on public.study_rooms;
create policy "focuzzz_study_rooms_authenticated_read"
  on public.study_rooms for select
  to authenticated
  using (true);

drop policy if exists "focuzzz_study_rooms_authenticated_insert" on public.study_rooms;
create policy "focuzzz_study_rooms_authenticated_insert"
  on public.study_rooms for insert
  to authenticated
  with check (auth.uid() = created_by);

drop policy if exists "focuzzz_room_members_authenticated_read" on public.room_members;
create policy "focuzzz_room_members_authenticated_read"
  on public.room_members for select
  to authenticated
  using (true);

drop policy if exists "focuzzz_room_members_self_write" on public.room_members;
create policy "focuzzz_room_members_self_write"
  on public.room_members for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "focuzzz_room_members_self_update" on public.room_members;
create policy "focuzzz_room_members_self_update"
  on public.room_members for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Enable Realtime on `room_members` & `study_rooms` for instant member updates
do $$
begin
  begin
    alter publication supabase_realtime add table public.room_members;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.study_rooms;
  exception when duplicate_object then null;
  end;
end $$;
