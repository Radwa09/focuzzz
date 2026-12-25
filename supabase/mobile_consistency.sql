-- Incremental migration for the shared web/mobile schema (room_directory and focus_intervals).
-- Run as one transaction. No direct writes to web tasks, intervals or memberships.
create or replace function public.mobile_save_task(p_user uuid, p_id uuid, p_task jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  done boolean := coalesce((p_task->>'done')::boolean,false);
  minutes integer := greatest(1,least(1440,coalesce((p_task->>'min')::int,25)));
  tz text;
begin
  if actor is null or actor is distinct from p_user or p_id is null then raise insufficient_privilege; end if;
  if p_task is null then
    update public.tasks set archived_at=now(), updated_at=now(), revision=revision+1
    where user_id=actor and id=p_id and archived_at is null;
    return p_id;
  end if;
  select timezone into strict tz from public.profiles where id=actor;
  insert into public.tasks as t
    (id,user_id,request_id,title,due_date,state,completed_at,completed,is_completed,
     estimate_seconds,target_minutes,tag,skill,lesson_id,youtube_url)
  values (p_id,actor,p_id,left(trim(p_task->>'title'),160),(now() at time zone tz)::date,
    case when done then 'completed' else 'open' end,case when done then now() end,done,done,
    minutes*60,minutes,left(p_task->>'tag',20),left(p_task->>'skill',160),
    left(p_task->>'lessonId',256),left(p_task->>'ytUrl',2048))
  on conflict(id) do update set title=excluded.title,state=excluded.state,
    completed_at=case when done then coalesce(t.completed_at,now()) end,
    completed=done,is_completed=done,estimate_seconds=excluded.estimate_seconds,
    target_minutes=minutes,tag=excluded.tag,skill=excluded.skill,lesson_id=excluded.lesson_id,
    youtube_url=excluded.youtube_url,updated_at=now(),archived_at=null,revision=t.revision+1
  where t.user_id=actor;
  if not found then raise insufficient_privilege; end if;
  return p_id;
end $$;

-- Offline personal study only. No room, leaderboard or running web session is modified.
create or replace function public.mobile_record_focus(
  p_user uuid, p_id uuid, p_seconds integer, p_ended_at timestamptz, p_title text, p_task_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  tz text;
  started timestamptz := p_ended_at - make_interval(secs=>p_seconds);
begin
  if actor is null or actor is distinct from p_user or p_id is null then raise insufficient_privilege; end if;
  if p_seconds is null or p_seconds not between 1 and 86400
     or p_ended_at is null or not isfinite(p_ended_at) or p_ended_at > now()+interval '10 minutes' then
    raise exception 'Invalid focus duration or clock' using errcode='22023';
  end if;
  select timezone into strict tz from public.profiles where id=actor;
  insert into public.study_sessions
    (id,user_id,request_id,task_id,mode,state,personal_timezone,started_at,ended_at,
     lease_until,duration_seconds,duration_minutes,task_title,source,completed_at)
  values (p_id,actor,p_id,(select id from public.tasks where id=p_task_id and user_id=actor),
    'free','completed',tz,started,p_ended_at,p_ended_at,p_seconds,p_seconds/60,left(p_title,160),'mobile',p_ended_at)
  on conflict(id) do nothing;
  if found then
    insert into public.focus_intervals(session_id,user_id,started_at,ended_at,close_reason)
    values(p_id,actor,started,p_ended_at,'stop');
  elsif not exists (select 1 from public.study_sessions where user_id=actor and id=p_id and source='mobile') then
    raise insufficient_privilege;
  end if;
  return p_id;
end $$;

create or replace function public.mobile_room_requests()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',q.room_id::text || ':' || q.applicant::text,
    'roomId',r.id,'roomName',r.name,'hostId',auth.uid(),'requesterId',p.id,
    'requesterName',p.display_name,'status','pending','createdAt',q.changed_at)
    order by q.changed_at desc),'[]'::jsonb)
  from public.room_join_requests q join public.study_rooms r on r.id=q.room_id
  join public.profiles p on p.id=q.applicant
  join public.room_members m on m.room_id=r.id and m.user_id=auth.uid()
  where m.role in ('owner','admin') and m.status='active' and r.archived_at is null and q.state='pending'
$$;
revoke all on function public.mobile_room_requests(), public.mobile_save_task(uuid,uuid,jsonb),
  public.mobile_record_focus(uuid,uuid,integer,timestamptz,text,uuid) from public,anon;
grant execute on function public.mobile_room_requests(), public.mobile_save_task(uuid,uuid,jsonb),
  public.mobile_record_focus(uuid,uuid,integer,timestamptz,text,uuid) to authenticated;
grant insert,update on public.courses to authenticated;

-- Only trusted server-side administration can change a profile's admin flag.
create or replace function public.guard_focuzzz_role()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and pg_trigger_depth() > 1 then
    new.is_admin := false;
  end if;
  if current_user in ('anon', 'authenticated') then
    if (tg_op = 'INSERT' and new.is_admin is true)
       or (tg_op = 'UPDATE' and new.is_admin is distinct from old.is_admin) then
      raise exception 'Role change not allowed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_focuzzz_role on public.profiles;
create trigger guard_focuzzz_role before insert or update of is_admin on public.profiles
for each row execute function public.guard_focuzzz_role();

create or replace function public.is_focuzzz_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id=auth.uid() and is_admin)
$$;

-- The web invite flow stays server-owned. Direct app writes may only request or reply.
alter table public.friendships drop constraint if exists friendships_state_check;
alter table public.friendships add constraint friendships_state_check
  check (state in ('accepted','revoked','pending'));
create or replace function public.mobile_friend_pair_allowed(a uuid,b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() in (a,b) and not exists (select 1 from public.user_blocks
    where (blocker_id=a and blocked_id=b) or (blocker_id=b and blocked_id=a))
$$;
revoke all on function public.mobile_friend_pair_allowed(uuid,uuid) from public,anon;
grant execute on function public.mobile_friend_pair_allowed(uuid,uuid) to authenticated;
drop policy if exists focuzzz_friend_request_guard on public.friendships;
create policy focuzzz_friend_request_guard on public.friendships as restrictive for insert to authenticated
with check (state='pending' and requested_by=auth.uid()
  and public.mobile_friend_pair_allowed(user_low_id,user_high_id));
drop policy if exists focuzzz_friend_reply_guard on public.friendships;
create policy focuzzz_friend_reply_guard on public.friendships as restrictive for update to authenticated
using (state='pending' and requested_by<>auth.uid())
with check (state='accepted' and requested_by<>auth.uid()
  and public.mobile_friend_pair_allowed(user_low_id,user_high_id));
revoke update on public.friendships from authenticated;
grant update(state,accepted_at) on public.friendships to authenticated;

create or replace function public.delete_my_focuzzz_account(expected_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user then
    raise exception 'Account mismatch' using errcode = '42501';
  end if;
  perform public.delete_my_account('DELETE');
  delete from auth.users where id = auth.uid();
  return found;
end;
$$;
revoke all on function public.delete_my_focuzzz_account(uuid) from public, anon;
grant execute on function public.delete_my_focuzzz_account(uuid) to authenticated;
