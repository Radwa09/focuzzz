import { RealtimeChannel, User } from '@supabase/supabase-js';
import { loadStore, saveStore } from './storage';
import { SUPABASE_KEY, SUPABASE_URL, getSupabaseClient } from './supabase';
import { ChatMessage, CommunityCourse, TaskItem } from '@/types/focuzzz';

export const MAX_ROOM_MEMBERS = 50;
export const DAILY_GOAL_MINUTES = 240; // 4 hours

export interface FocusSessionRecord {
  id: string;
  title: string;
  durationMin: number;
  skill?: string;
  completedAt: string; // ISO date string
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
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://focuzzz.app/${trimmed.replace(/^\?/, '?')}`);
      const code = url.searchParams.get('invite') || url.searchParams.get('code');
      if (code) return code.trim();
    }
  } catch {
    const m = trimmed.match(/[?&]invite=([a-zA-Z0-9_-]+)/);
    if (m?.[1]) return m[1];
  }
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, '');
}

/** Auth helpers */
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

export async function signInWithMagicLink(email: string) {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const emailRedirectTo = typeof window !== 'undefined' ? window.location.href.split('#')[0] : undefined;
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo },
  });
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
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo },
  });
  return { error: error?.message ?? null };
}

export async function signOutUser() {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.auth.signOut();
}

/** Real Focus Sessions & Streak Calculation */
function localDateKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function computeFocusStats(sessions: FocusSessionRecord[]): ComputedFocusStats {
  const now = new Date();
  const todayKey = localDateKey(now.toISOString());

  let todayMinutes = 0;
  const dayMinutes = new Map<string, number>();

  for (const s of sessions) {
    const k = localDateKey(s.completedAt);
    dayMinutes.set(k, (dayMinutes.get(k) || 0) + s.durationMin);
    if (k === todayKey) todayMinutes += s.durationMin;
  }

  // Consecutive streak days (counting today or starting from yesterday if none yet today)
  let streakDays = 0;
  const cursor = new Date(now);
  if (!dayMinutes.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (dayMinutes.has(localDateKey(cursor.toISOString()))) {
    streakDays++;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Last 7 days hours array (oldest -> today)
  const weekHours: number[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const mins = dayMinutes.get(localDateKey(d.toISOString())) || 0;
    weekHours.push(Number((mins / 60).toFixed(1)));
  }

  const goalPercent = Math.min(100, Math.round((todayMinutes / DAILY_GOAL_MINUTES) * 100));
  return {
    todayMinutes,
    goalPercent,
    streakDays,
    weekHours,
    totalSessions: sessions.length,
  };
}

export async function loadFocusSessions(user: User | null): Promise<FocusSessionRecord[]> {
  const local = loadStore<FocusSessionRecord[]>('sessions', []);
  if (!user) return local;
  const sb = getSupabaseClient();
  if (!sb) return local;
  try {
    const { data, error } = await sb
      .from('focus_sessions')
      .select('id, title, duration_minutes, skill, completed_at')
      .eq('user_id', user.id)
      .order('completed_at', { ascending: false })
      .limit(200);
    if (error || !data) return local;
    const remote: FocusSessionRecord[] = data.map((row: any) => ({
      id: String(row.id),
      title: row.title || 'Focus Session',
      durationMin: Number(row.duration_minutes) || 1,
      skill: row.skill || undefined,
      completedAt: row.completed_at || new Date().toISOString(),
    }));
    // Merge unique by id
    const map = new Map<string, FocusSessionRecord>();
    for (const s of [...local, ...remote]) map.set(s.id, s);
    const merged = Array.from(map.values()).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    saveStore('sessions', merged);
    return merged;
  } catch {
    return local;
  }
}

export async function recordFocusSession(
  user: User | null,
  record: FocusSessionRecord
): Promise<FocusSessionRecord[]> {
  const existing = loadStore<FocusSessionRecord[]>('sessions', []);
  const next = [record, ...existing];
  saveStore('sessions', next);

  if (user) {
    const sb = getSupabaseClient();
    if (sb) {
      try {
        await sb.from('focus_sessions').insert({
          user_id: user.id,
          title: record.title,
          duration_minutes: record.durationMin,
          skill: record.skill || null,
          completed_at: record.completedAt,
        });
      } catch {
        // Table may not exist yet; local persistence already succeeded
      }
    }
  }
  return next;
}

/** Cloud sync helpers for Community Public Courses, Tasks & Friends (graceful fallback) */
export async function loadPublicCoursesFromCloud(
  fallback: CommunityCourse[]
): Promise<CommunityCourse[]> {
  const sb = getSupabaseClient();
  if (!sb) return fallback;
  try {
    const { data, error } = await sb
      .from('focuzzz_courses')
      .select('*')
      .eq('is_public', true)
      .order('created_at', { ascending: false })
      .limit(40);
    if (error || !data || data.length === 0) return fallback;
    const mapped: CommunityCourse[] = data.map((r: any) => ({
      id: String(r.id),
      title: r.title,
      desc: r.description || '',
      cat: r.category || 'Data Eng',
      author: r.author_name || 'Pathly Peer',
      isPublic: Boolean(r.is_public),
      enrolled: false,
      dur: r.duration || 'YouTube',
      url: r.youtube_url,
      videoId: r.video_id || 'qWNHsaszXRs',
      res: r.resource_url || undefined,
    }));
    const ids = new Set(mapped.map((c) => c.id));
    return [...mapped, ...fallback.filter((c) => !ids.has(c.id))];
  } catch {
    return fallback;
  }
}

export async function publishCourseToCloud(user: User | null, course: CommunityCourse): Promise<void> {
  if (!user) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb.from('focuzzz_courses').insert({
      user_id: user.id,
      title: course.title,
      description: course.desc,
      category: course.cat,
      author_name: course.author,
      is_public: course.isPublic,
      youtube_url: course.url,
      video_id: course.videoId,
      resource_url: course.res || null,
    });
  } catch {
    // Graceful fallback to local state
  }
}

export async function syncTasksToCloud(user: User | null, tasks: TaskItem[]): Promise<void> {
  saveStore('tasks', tasks);
  if (!user) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb.from('focuzzz_user_state').upsert({
      user_id: user.id,
      tasks_json: tasks,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Graceful fallback
  }
}

export async function sendFriendRequestCloud(user: User | null, targetHandleOrCode: string): Promise<void> {
  if (!user) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb.from('focuzzz_friend_requests').insert({
      sender_id: user.id,
      target_handle: targetHandleOrCode,
      created_at: new Date().toISOString(),
    });
  } catch {
    // Graceful fallback
  }
}

/** Supabase Realtime Room Subscription (Presence for live desk lamps + Broadcast for Chat & Warmth) */
export function subscribeToStudyRoom(
  roomKey: string,
  myPresence: RoomPresencePayload,
  callbacks: {
    onPresenceSync: (peers: RoomPresencePayload[]) => void;
    onChatBroadcast: (msg: ChatMessage & { senderName: string }) => void;
    onWarmthBroadcast: (fromName: string, toName: string) => void;
    onCapacityExceeded?: () => void;
  }
): {
  channel: RealtimeChannel | null;
  updatePresence: (patch: Partial<RoomPresencePayload>) => void;
  broadcastChat: (msg: ChatMessage & { senderName: string }) => void;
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
  const channel = sb.channel(`focuzzz-room:${roomKey}`, {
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
      channel.send({ type: 'broadcast', event: 'room_warmth', payload: { fromName, toName } }).catch(() => {});
    },
    unsubscribe: () => {
      sb.removeChannel(channel);
    },
  };
}
