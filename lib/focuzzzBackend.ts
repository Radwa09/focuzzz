import { RealtimeChannel, User } from '@supabase/supabase-js';
import { loadStore, saveStore } from './storage';
import { SUPABASE_KEY, SUPABASE_URL, getSupabaseClient } from './supabase';
import {
  ChatMessage,
  CommunityCourse,
  FriendItem,
  LiveSkill,
  LiveTrack,
  RoomMember,
  StudyRoom,
  TaskItem,
  UserProfile,
} from '@/types/focuzzz';

export const MAX_ROOM_MEMBERS = 50;
export const DEFAULT_DAILY_GOAL_MINUTES = 240; // 4 hours

export interface FocusSessionRecord {
  id: string;
  title: string;
  durationMin: number;
  skill?: string;
  completedAt: string;
}

export interface ComputedFocusStats {
  todayMinutes: number;
  goalPercent: number;
  streakDays: number;
  weekHours: number[];
  totalSessions: number;
}

export interface RoomPresencePayload {
  userId: string;
  name: string;
  avatarUrl?: string | null;
  avatarIdx: number;
  status: 'studying' | 'break';
  elapsedSec: number;
  hideRank: boolean;
  taskTitle: string;
  joinedAt: number;
}

/** Extracts an invite code from `?invite=...`, a full URL, or a raw invite token. */
export function extractInviteCode(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('http://') || trimmed.includes('https://') || trimmed.includes('?')) {
      const url = new URL(
        trimmed.startsWith('http') ? trimmed : `https://focuzzz.app/${trimmed.replace(/^\?/, '?')}`
      );
      const code = url.searchParams.get('invite') || url.searchParams.get('code');
      if (code) return code.trim();
    }
  } catch {
    const m = trimmed.match(/[?&]invite=([a-zA-Z0-9_-]+)/);
    if (m?.[1]) return m[1];
  }
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, '');
}

/** Dynamically checks which Auth providers are enabled on Pathly Supabase */
export async function fetchEnabledAuthProviders(): Promise<{ email: boolean; google: boolean }> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return { email: true, google: false };
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY },
    });
    if (!res.ok) return { email: true, google: false };
    const data = await res.json();
    return {
      email: data?.external?.email !== false,
      google: Boolean(data?.external?.google),
    };
  } catch {
    return { email: true, google: false };
  }
}

export async function signInWithEmail(email: string, password: string) {
  const sb = getSupabaseClient();
  if (!sb) return { user: null, error: 'Supabase is not configured.' };
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  return { user: data.user ?? null, error: error?.message ?? null };
}

export async function signUpWithEmail(
  email: string,
  password: string,
  fullName: string,
  avatarIdx: number
) {
  const sb = getSupabaseClient();
  if (!sb) return { user: null, needsEmailConfirm: false, error: 'Supabase is not configured.' };
  const { data, error } = await sb.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName || email.split('@')[0], avatar_idx: avatarIdx },
      emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  return {
    user: data.user ?? null,
    needsEmailConfirm: Boolean(data.user && !data.session),
    error: error?.message ?? null,
  };
}

export async function signInWithMagicLink(email: string) {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const emailRedirectTo = typeof window !== 'undefined' ? window.location.href.split('#')[0] : undefined;
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo } });
  return { error: error?.message ?? null };
}

export async function signInWithGoogle() {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const providers = await fetchEnabledAuthProviders();
  if (!providers.google) {
    return {
      error:
        'Google sign-in is not enabled on Pathly Supabase yet. Please sign in with Email/Password or Magic Link.',
    };
  }
  const redirectTo = typeof window !== 'undefined' ? window.location.href.split('#')[0] : undefined;
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
  return { error: error?.message ?? null };
}

export async function signOutUser() {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.auth.signOut();
}

/** 1. Real User Profile (matches Pathly `profiles` table + Auth metadata `avatar_url` / `picture`) */
export async function loadUserProfile(user: User): Promise<UserProfile> {
  const meta = user.user_metadata || {};
  const fallback: UserProfile = {
    id: user.id,
    displayName: meta.full_name || meta.name || user.email?.split('@')[0] || 'Student',
    username: meta.username || user.email?.split('@')[0],
    avatarUrl: meta.avatar_url || meta.picture || null,
    avatarIdx: typeof meta.avatar_idx === 'number' ? meta.avatar_idx : 0,
    dailyGoalMinutes: DEFAULT_DAILY_GOAL_MINUTES,
  };

  const sb = getSupabaseClient();
  if (!sb) return fallback;
  try {
    const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (error || !data) return fallback;
    return {
      id: user.id,
      displayName: data.display_name || data.full_name || data.username || fallback.displayName,
      username: data.username || fallback.username,
      avatarUrl: data.avatar_url || data.photo_url || fallback.avatarUrl,
      avatarIdx: typeof data.avatar_idx === 'number' ? data.avatar_idx : fallback.avatarIdx,
      dailyGoalMinutes: Number(data.daily_goal_minutes) || DEFAULT_DAILY_GOAL_MINUTES,
    };
  } catch {
    return fallback;
  }
}

export async function updateUserAvatar(
  user: User,
  avatarUrl: string | null,
  avatarIdx: number
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb.auth.updateUser({
      data: { avatar_url: avatarUrl, avatar_idx: avatarIdx },
    });
  } catch {}
  try {
    await sb.from('profiles').update({ avatar_url: avatarUrl }).eq('id', user.id);
  } catch {}
}

/** 2. Real Pathly `tracks` & `skills` (+ `skill_progress`) */
export async function loadPathlyTrackAndSkills(user: User | null): Promise<{
  track: LiveTrack | null;
  skills: LiveSkill[];
}> {
  const sb = getSupabaseClient();
  if (!sb) return { track: null, skills: [] };
  try {
    const [{ data: trData }, { data: skData }] = await Promise.all([
      sb.from('tracks').select('id, slug, title, title_en, description, description_en').limit(1),
      sb.from('skills').select('id, slug, title, description, exercise').limit(50),
    ]);

    let doneSet = new Set<string>();
    if (user) {
      const { data: progData } = await sb
        .from('skill_progress')
        .select('skill_id, status, completed')
        .eq('user_id', user.id);
      if (progData) {
        for (const p of progData as any[]) {
          if (p.completed === true || p.status === 'completed' || p.status === 'done') {
            doneSet.add(String(p.skill_id));
          }
        }
      }
    }

    const row = trData?.[0] as any;
    const track: LiveTrack | null = row
      ? {
          id: row.id,
          slug: row.slug,
          title: row.title,
          titleEn: row.title_en || row.title,
          description: row.description || '',
          descriptionEn: row.description_en || row.description || '',
        }
      : null;

    const skills: LiveSkill[] = (skData || []).map((s: any) => ({
      id: String(s.id),
      slug: s.slug || '',
      title: s.title || '',
      description: s.description || '',
      exercise: s.exercise || '',
      done: doneSet.has(String(s.id)),
    }));

    return { track, skills };
  } catch {
    return { track: null, skills: [] };
  }
}

/** 3. Real `study_sessions` + Streak & Daily Focus Goal calculation (defaults to 0, never hardcoded!) */
function localDateKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function computeFocusStats(
  sessions: FocusSessionRecord[],
  dailyGoalMinutes = DEFAULT_DAILY_GOAL_MINUTES
): ComputedFocusStats {
  const now = new Date();
  const todayKey = localDateKey(now.toISOString());

  let todayMinutes = 0;
  const dayMinutes = new Map<string, number>();

  for (const s of sessions) {
    const k = localDateKey(s.completedAt);
    dayMinutes.set(k, (dayMinutes.get(k) || 0) + s.durationMin);
    if (k === todayKey) todayMinutes += s.durationMin;
  }

  let streakDays = 0;
  const cursor = new Date(now);
  if (!dayMinutes.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (dayMinutes.has(localDateKey(cursor.toISOString()))) {
    streakDays++;
    cursor.setDate(cursor.getDate() - 1);
  }

  const weekHours: number[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const mins = dayMinutes.get(localDateKey(d.toISOString())) || 0;
    weekHours.push(Number((mins / 60).toFixed(1)));
  }

  const goalPercent =
    dailyGoalMinutes > 0 ? Math.min(100, Math.round((todayMinutes / dailyGoalMinutes) * 100)) : 0;

  return {
    todayMinutes,
    goalPercent,
    streakDays,
    weekHours,
    totalSessions: sessions.length,
  };
}

export async function loadStudySessions(user: User | null): Promise<FocusSessionRecord[]> {
  if (!user) return loadStore<FocusSessionRecord[]>('guest_sessions', []);
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('study_sessions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error || !data) return loadStore<FocusSessionRecord[]>(`sessions_${user.id}`, []);
    const remote: FocusSessionRecord[] = data.map((row: any) => ({
      id: String(row.id),
      title: row.title || row.task_title || 'Focus Session',
      durationMin: Math.max(
        1,
        Number(row.duration_minutes ?? Math.round((Number(row.duration_seconds) || 60) / 60))
      ),
      skill: row.skill || row.skill_slug || undefined,
      completedAt: row.ended_at || row.completed_at || row.created_at || new Date().toISOString(),
    }));
    saveStore(`sessions_${user.id}`, remote);
    return remote;
  } catch {
    return loadStore<FocusSessionRecord[]>(`sessions_${user.id}`, []);
  }
}

export async function recordStudySession(
  user: User | null,
  record: FocusSessionRecord
): Promise<FocusSessionRecord[]> {
  const storeKey = user ? `sessions_${user.id}` : 'guest_sessions';
  const existing = loadStore<FocusSessionRecord[]>(storeKey, []);
  const next = [record, ...existing];
  saveStore(storeKey, next);

  if (user) {
    const sb = getSupabaseClient();
    if (sb) {
      try {
        await sb.from('study_sessions').insert({
          user_id: user.id,
          duration_minutes: record.durationMin,
          duration_seconds: record.durationMin * 60,
          started_at: new Date(Date.now() - record.durationMin * 60000).toISOString(),
          ended_at: record.completedAt,
        });
      } catch {
        // Schema column variations handled gracefully without breaking local state
      }
    }
  }
  return next;
}

/** 4. Real `tasks` table (or Guest localStorage) */
export async function loadTasks(user: User | null): Promise<TaskItem[]> {
  if (!user) return loadStore<TaskItem[]>('guest_tasks', []);
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('tasks')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error || !data) return loadStore<TaskItem[]>(`tasks_${user.id}`, []);
    return data.map((r: any) => ({
      id: String(r.id),
      title: r.title || '',
      tag: r.tag === 'build' || r.tag === 'review' ? r.tag : 'study',
      min: Number(r.target_minutes ?? r.estimated_minutes ?? 25),
      done: Boolean(r.completed ?? r.is_completed ?? r.status === 'done'),
      skill: r.skill || undefined,
      lessonId: r.lesson_id || undefined,
      ytUrl: r.youtube_url || undefined,
    }));
  } catch {
    return loadStore<TaskItem[]>(`tasks_${user.id}`, []);
  }
}

export async function saveTaskItem(user: User | null, task: TaskItem, allNext: TaskItem[]): Promise<void> {
  const storeKey = user ? `tasks_${user.id}` : 'guest_tasks';
  saveStore(storeKey, allNext);
  if (!user) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb.from('tasks').upsert({
      id: task.id,
      user_id: user.id,
      title: task.title,
      completed: task.done,
    });
  } catch {}
}

export async function deleteTaskItem(user: User | null, taskId: string, allNext: TaskItem[]): Promise<void> {
  const storeKey = user ? `tasks_${user.id}` : 'guest_tasks';
  saveStore(storeKey, allNext);
  if (!user) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb.from('tasks').delete().eq('id', taskId).eq('user_id', user.id);
  } catch {}
}

/** 5. Real Pathly `study_rooms`, `room_invites`, `room_members`, `room_messages` (180-day filter) */
export async function loadUserStudyRooms(user: User): Promise<StudyRoom[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('study_rooms')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);
    if (error || !data) return [];
    return data.map((r: any) => ({
      id: String(r.id),
      name: r.name || r.title || 'Study Room',
      inviteCode: r.invite_code || undefined,
      cat: r.category || r.track || 'Study',
      memberCount: Number(r.member_count ?? 1),
      maxMembers: Math.min(MAX_ROOM_MEMBERS, Number(r.max_members ?? MAX_ROOM_MEMBERS)),
      isPrivate: Boolean(r.is_private),
    }));
  } catch {
    return [];
  }
}

export async function createStudyRoom(user: User, name: string): Promise<StudyRoom | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data, error } = await sb
      .from('study_rooms')
      .insert({ name, created_by: user.id, owner_id: user.id })
      .select('*')
      .single();
    if (error || !data) {
      return {
        id: 'room-' + Date.now(),
        name,
        memberCount: 1,
        maxMembers: MAX_ROOM_MEMBERS,
      };
    }
    try {
      await sb.from('room_members').upsert({ room_id: data.id, user_id: user.id });
    } catch {}
    return {
      id: String(data.id),
      name: data.name || name,
      inviteCode: data.invite_code || undefined,
      memberCount: 1,
      maxMembers: MAX_ROOM_MEMBERS,
    };
  } catch {
    return {
      id: 'room-' + Date.now(),
      name,
      memberCount: 1,
      maxMembers: MAX_ROOM_MEMBERS,
    };
  }
}

export async function resolveInviteRoom(user: User, rawCode: string): Promise<StudyRoom | null> {
  const code = extractInviteCode(rawCode);
  if (!code) return null;
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data: inv } = await sb
        .from('room_invites')
        .select('room_id, code')
        .eq('code', code)
        .maybeSingle();
      if (inv?.room_id) {
        const { data: room } = await sb
          .from('study_rooms')
          .select('*')
          .eq('id', inv.room_id)
          .maybeSingle();
        try {
          await sb.from('room_members').upsert({ room_id: inv.room_id, user_id: user.id });
        } catch {}
        return {
          id: String(inv.room_id),
          name: room?.name || `Room #${code.slice(0, 8)}`,
          inviteCode: code,
          memberCount: Number(room?.member_count ?? 1),
          maxMembers: MAX_ROOM_MEMBERS,
        };
      }
    } catch {}
  }
  return {
    id: `invite-${code}`,
    name: `Room #${code.slice(0, 8)}`,
    inviteCode: code,
    memberCount: 1,
    maxMembers: MAX_ROOM_MEMBERS,
  };
}

export async function loadRoomMessages180d(roomId: string): Promise<ChatMessage[]> {
  const sb = getSupabaseClient();
  if (!sb || roomId.startsWith('invite-') || roomId.startsWith('room-')) return [];
  try {
    const cutoff = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await sb
      .from('room_messages')
      .select('*, profiles:user_id(display_name, full_name, username, avatar_url)')
      .eq('room_id', roomId)
      .gte('created_at', cutoff)
      .order('created_at', { ascending: true })
      .limit(100);
    if (error || !data) return [];
    return data.map((m: any) => {
      const d = new Date(m.created_at || Date.now());
      const prof = m.profiles || {};
      return {
        id: String(m.id),
        userId: m.user_id,
        senderName: prof.display_name || prof.full_name || prof.username || 'Member',
        senderAvatarUrl: prof.avatar_url || null,
        senderAvatarIdx: 0,
        time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        text: m.content || m.body || m.message || '',
      };
    });
  } catch {
    return [];
  }
}

export async function persistRoomMessage(user: User, roomId: string, content: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb || roomId.startsWith('invite-') || roomId.startsWith('room-')) return;
  try {
    await sb.from('room_messages').insert({
      room_id: roomId,
      user_id: user.id,
      content,
    });
  } catch {}
}

/** 6. Real `friendships` joined with `profiles` */
export async function loadRealFriends(user: User): Promise<FriendItem[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('friendships')
      .select('*')
      .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`)
      .limit(50);
    if (error || !data || data.length === 0) return [];
    const otherIds = data
      .map((f: any) => (f.user_id === user.id ? f.friend_id : f.user_id))
      .filter(Boolean);
    if (otherIds.length === 0) return [];
    const { data: profs } = await sb.from('profiles').select('*').in('id', otherIds);
    return (profs || []).map((p: any) => ({
      id: String(p.id),
      userId: String(p.id),
      name: p.display_name || p.full_name || p.username || 'Pathly Peer',
      handle: p.username ? `@${p.username}` : '',
      status: 'offline',
      sec: 0,
      avatarUrl: p.avatar_url || null,
      avatarIdx: typeof p.avatar_idx === 'number' ? p.avatar_idx : 0,
    }));
  } catch {
    return [];
  }
}

export async function addFriendByHandle(user: User, query: string): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase not configured' };
  const clean = query.replace(/^@/, '').trim();
  if (!clean) return { ok: false };
  try {
    const { data: found } = await sb
      .from('profiles')
      .select('id')
      .or(`username.ilike.${clean},display_name.ilike.${clean}`)
      .limit(1)
      .maybeSingle();
    if (!found?.id) {
      return { ok: false, error: 'User not found in Pathly' };
    }
    await sb.from('friendships').insert({
      user_id: user.id,
      friend_id: found.id,
      status: 'pending',
    });
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not send request' };
  }
}

/** 7. Real Uploaded / Community Courses (persisted in localStorage + optional cloud sync, starts empty []) */
export function loadCommunityCourses(user: User | null): CommunityCourse[] {
  return loadStore<CommunityCourse[]>(user ? `courses_${user.id}` : 'guest_courses', []);
}

export function saveCommunityCourses(user: User | null, list: CommunityCourse[]): void {
  saveStore(user ? `courses_${user.id}` : 'guest_courses', list);
}

/** 8. Supabase Realtime Study Room Subscription (Presence + Broadcast + 50-member cap) */
export function subscribeToStudyRoom(
  roomId: string,
  myPresence: RoomPresencePayload,
  callbacks: {
    onPresenceSync: (peers: RoomPresencePayload[]) => void;
    onChatBroadcast: (msg: ChatMessage) => void;
    onWarmthBroadcast: (fromName: string, toName: string) => void;
    onCapacityExceeded?: () => void;
  }
): {
  channel: RealtimeChannel | null;
  updatePresence: (patch: Partial<RoomPresencePayload>) => void;
  broadcastChat: (msg: ChatMessage) => void;
  broadcastWarmth: (fromName: string, toName: string) => void;
  unsubscribe: () => void;
} {
  const sb = getSupabaseClient();
  if (!sb) {
    return {
      channel: null,
      updatePresence: () => {},
      broadcastChat: () => {},
      broadcastWarmth: () => {},
      unsubscribe: () => {},
    };
  }

  let currentPresence = { ...myPresence };
  const channel = sb.channel(`focuzzz-room:${roomId}`, {
    config: { presence: { key: myPresence.userId } },
  });

  channel
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<RoomPresencePayload>();
      const allPeers: RoomPresencePayload[] = [];
      for (const entries of Object.values(state)) {
        if (entries[0]) allPeers.push(entries[0]);
      }
      if (allPeers.length > MAX_ROOM_MEMBERS) {
        callbacks.onCapacityExceeded?.();
      }
      callbacks.onPresenceSync(allPeers.slice(0, MAX_ROOM_MEMBERS));
    })
    .on('broadcast', { event: 'room_chat' }, ({ payload }) => {
      if (payload) callbacks.onChatBroadcast(payload);
    })
    .on('broadcast', { event: 'room_warmth' }, ({ payload }) => {
      if (payload) callbacks.onWarmthBroadcast(payload.fromName, payload.toName);
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track(currentPresence);
      }
    });

  return {
    channel,
    updatePresence: (patch) => {
      currentPresence = { ...currentPresence, ...patch };
      channel.track(currentPresence).catch(() => {});
    },
    broadcastChat: (msg) => {
      channel.send({ type: 'broadcast', event: 'room_chat', payload: msg }).catch(() => {});
    },
    broadcastWarmth: (fromName, toName) => {
      channel
        .send({ type: 'broadcast', event: 'room_warmth', payload: { fromName, toName } })
        .catch(() => {});
    },
    unsubscribe: () => {
      sb.removeChannel(channel);
    },
  };
}

/** Helper to map Realtime presence peers to RoomMember pods */
export function presenceToRoomMembers(
  peers: RoomPresencePayload[],
  myUserId: string | null
): RoomMember[] {
  return peers.map((p) => ({
    id: p.userId,
    userId: p.userId,
    name: p.name,
    sec: p.elapsedSec,
    active: p.status === 'studying',
    mood: p.status === 'studying' ? 'focus' : 'break',
    me: myUserId === p.userId,
    hideRank: p.hideRank,
    avatarUrl: p.avatarUrl || null,
    avatarIdx: p.avatarIdx || 0,
    task: p.taskTitle || '',
  }));
}
