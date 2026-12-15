import { RealtimeChannel, User } from '@supabase/supabase-js';
import { loadStore, saveStore } from './storage';
import { ADMIN_EMAIL, SUPABASE_KEY, SUPABASE_URL, getSupabaseClient } from './supabase';
import {
  ActivityEventType,
  ActivityLogEntry,
  AdminUserSummary,
  ChatMessage,
  CommunityCourse,
  FriendItem,
  LiveSkill,
  LiveTrack,
  RoomJoinRequest,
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
  durationSeconds: number;
  durationMin: number;
  taskId?: string;
  skill?: string;
  completedAt: string;
}

export interface ComputedFocusStats {
  todayMinutes: number;
  totalFocusMinutes: number;
  goalPercent: number;
  streakDays: number;
  longestStreak: number;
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

type TaskExtraMeta = Pick<TaskItem, 'tag' | 'min' | 'skill' | 'lessonId' | 'ytUrl'>;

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
  if (!sb) return { user: null, needsEmailConfirm: false, error: 'Supabase is not configured.' };
  const cleanEmail = email.trim();
  const { data, error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
  if (!error && data.user) {
    return { user: data.user, needsEmailConfirm: false, error: null };
  }

  // First-time bootstrap for the primary admin account if not yet registered in Supabase Auth
  if (
    cleanEmail.toLowerCase() === 'aliradwa999@gmail.com' &&
    error?.message?.toLowerCase().includes('invalid login credentials')
  ) {
    const signUpRes = await sb.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { full_name: 'Radwa', display_name: 'Radwa' },
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });
    if (!signUpRes.error && signUpRes.data.user) {
      if (signUpRes.data.session) {
        return { user: signUpRes.data.user, needsEmailConfirm: false, error: null };
      }
      return { user: signUpRes.data.user, needsEmailConfirm: true, error: null };
    }
    return {
      user: null,
      needsEmailConfirm: false,
      error: signUpRes.error?.message || error.message,
    };
  }

  return { user: null, needsEmailConfirm: false, error: error?.message ?? null };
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

/**
 * 1. Real User Profile & Permanent Avatar Persistence
 * Priority: profiles.avatar_url (custom DB photo) -> user_metadata.custom_avatar_url -> user_metadata.avatar_url -> Google OAuth picture
 */
export async function loadUserProfile(user: User): Promise<UserProfile> {
  const meta = user.user_metadata || {};
  const metaPhoto = meta.custom_avatar_url || meta.avatar_url || meta.picture || null;
  const emailLower = (user.email || '').trim().toLowerCase();
  const isPrimaryAdmin =
    emailLower === 'aliradwa999@gmail.com' ||
    Boolean(ADMIN_EMAIL && emailLower && emailLower === ADMIN_EMAIL);

  const fallback: UserProfile = {
    id: user.id,
    email: user.email || '',
    displayName:
      meta.full_name ||
      meta.display_name ||
      meta.name ||
      (isPrimaryAdmin ? 'Radwa' : user.email?.split('@')[0] || 'Student'),
    username: meta.username || user.email?.split('@')[0],
    avatarUrl: metaPhoto,
    avatarIdx: typeof meta.avatar_idx === 'number' ? meta.avatar_idx : 0,
    dailyGoalMinutes: DEFAULT_DAILY_GOAL_MINUTES,
    isAdmin: isPrimaryAdmin,
    createdAt: user.created_at,
    lastSeenAt: new Date().toISOString(),
  };

  const sb = getSupabaseClient();
  if (!sb) return fallback;
  try {
    const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (error) {
      console.warn('[Focuzzz] profiles select error:', error.message);
      return fallback;
    }
    if (!data) {
      await ensureUserProfileSynced(user, fallback.displayName, fallback.avatarUrl || null);
      return fallback;
    }
    return {
      id: user.id,
      email: data.email || user.email || '',
      displayName: data.display_name || data.full_name || data.username || fallback.displayName,
      username: data.username || fallback.username,
      avatarUrl: data.avatar_url || data.avatar || data.photo_url || fallback.avatarUrl,
      avatarIdx: typeof data.avatar_idx === 'number' ? data.avatar_idx : fallback.avatarIdx,
      dailyGoalMinutes: Number(data.daily_goal_minutes) || DEFAULT_DAILY_GOAL_MINUTES,
      isAdmin: Boolean(data.is_admin) || isPrimaryAdmin,
      createdAt: data.created_at || user.created_at,
      lastSeenAt: data.last_seen_at || new Date().toISOString(),
    };
  } catch (err) {
    console.warn('[Focuzzz] loadUserProfile exception:', err);
    return fallback;
  }
}

/** Guaranteed client-side profile upsert fallback storing id, email, display_name, avatar_url, is_admin, last_seen_at */
export async function ensureUserProfileSynced(
  user: User,
  displayName?: string,
  avatarUrl?: string | null
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  const meta = user.user_metadata || {};
  const emailLower = (user.email || '').trim().toLowerCase();
  const isPrimaryAdmin =
    emailLower === 'aliradwa999@gmail.com' ||
    Boolean(ADMIN_EMAIL && emailLower && emailLower === ADMIN_EMAIL);
  const name =
    displayName ||
    meta.full_name ||
    meta.display_name ||
    meta.name ||
    (isPrimaryAdmin ? 'Radwa' : user.email?.split('@')[0] || 'Student');
  const photo = avatarUrl ?? meta.custom_avatar_url ?? meta.avatar_url ?? meta.picture ?? null;
  const now = new Date().toISOString();

  const payloads: Array<Record<string, any>> = [
    {
      id: user.id,
      email: user.email || null,
      display_name: name,
      avatar_url: photo,
      last_seen_at: now,
      ...(isPrimaryAdmin ? { is_admin: true } : {}),
    },
    { id: user.id, email: user.email || null, display_name: name, avatar_url: photo, last_seen_at: now },
    { id: user.id, display_name: name, avatar_url: photo },
    { id: user.id, avatar_url: photo },
  ];

  for (const payload of payloads) {
    const { error } = await sb.from('profiles').upsert(payload, { onConflict: 'id' });
    if (!error) return;
    if (error.code === '42501') {
      console.warn('[Focuzzz] profiles upsert blocked by RLS:', error.message);
      return;
    }
  }
}

/** Active Heartbeat: updates `profiles.last_seen_at` on app open, focus start, or periodic ping */
export async function sendActiveHeartbeat(user: User): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  const now = new Date().toISOString();
  const { error } = await sb.from('profiles').update({ last_seen_at: now }).eq('id', user.id);
  if (error && error.code !== '42703') {
    console.warn('[Focuzzz] heartbeat update warning:', error.message);
  }
}

/** Activity & Co-Study Event Logger (`user_signed_up`, `user_logged_in`, `room_joined`, `focus_session_completed`) */
export async function logActivityEvent(
  user: User,
  opts: {
    eventType: ActivityEventType;
    userName: string;
    userAvatarUrl?: string | null;
    roomId?: string | null;
    roomName?: string | null;
    coPresentUserIds?: string[];
    coPresentNames?: string[];
    durationMinutes?: number;
  }
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  const { error } = await sb.from('activity_logs').insert({
    user_id: user.id,
    user_name: opts.userName || user.email?.split('@')[0] || 'Student',
    user_email: user.email || null,
    user_avatar_url: opts.userAvatarUrl || null,
    event_type: opts.eventType,
    room_id: opts.roomId || null,
    room_name: opts.roomName || null,
    co_present_user_ids: opts.coPresentUserIds || [],
    co_present_names: opts.coPresentNames || [],
    duration_minutes: opts.durationMinutes ?? null,
    created_at: new Date().toISOString(),
  });
  if (error) {
    console.warn('[Focuzzz] activity_logs insert notice (run supabase/admin_activity_migration.sql if missing):', error.message);
  }
}

/** Admin-Only Query: Fetches all registered users (`profiles` + total focus hours) and chronological `activity_logs` */
export async function loadAdminMonitorData(): Promise<{
  users: AdminUserSummary[];
  logs: ActivityLogEntry[];
  error: string | null;
}> {
  const sb = getSupabaseClient();
  if (!sb) return { users: [], logs: [], error: 'Supabase not configured' };

  try {
    const [{ data: profData, error: profErr }, { data: logData, error: logErr }, { data: sessData }] =
      await Promise.all([
        sb.from('profiles').select('*').order('last_seen_at', { ascending: false }).limit(200),
        sb.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(60),
        sb.from('study_sessions').select('user_id, duration_minutes, duration_seconds').limit(1000),
      ]);

    const minsByUser = new Map<string, number>();
    for (const s of (sessData || []) as any[]) {
      const uid = String(s.user_id || '');
      const m = Math.max(1, Number(s.duration_minutes ?? Math.round((Number(s.duration_seconds) || 60) / 60)));
      minsByUser.set(uid, (minsByUser.get(uid) || 0) + m);
    }

    const users: AdminUserSummary[] = ((profData || []) as any[]).map((p) => ({
      id: String(p.id),
      email: p.email || '',
      displayName: p.display_name || p.full_name || p.username || p.email?.split('@')[0] || 'Student',
      avatarUrl: p.avatar_url || p.avatar || null,
      avatarIdx: typeof p.avatar_idx === 'number' ? p.avatar_idx : 0,
      createdAt: p.created_at || undefined,
      lastSeenAt: p.last_seen_at || p.updated_at || undefined,
      totalFocusMinutes: minsByUser.get(String(p.id)) || 0,
      isAdmin: Boolean(p.is_admin),
    }));

    const logs: ActivityLogEntry[] = ((logData || []) as any[]).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      userName: r.user_name || r.user_email?.split('@')[0] || 'Student',
      userEmail: r.user_email || undefined,
      userAvatarUrl: r.user_avatar_url || null,
      eventType: r.event_type as ActivityEventType,
      roomId: r.room_id || null,
      roomName: r.room_name || null,
      coPresentUserIds: Array.isArray(r.co_present_user_ids) ? r.co_present_user_ids : [],
      coPresentNames: Array.isArray(r.co_present_names) ? r.co_present_names : [],
      durationMinutes: r.duration_minutes ?? null,
      createdAt: r.created_at || new Date().toISOString(),
    }));

    const errMsg = profErr?.message || logErr?.message || null;
    return { users, logs, error: errMsg };
  } catch (err: any) {
    return { users: [], logs: [], error: err?.message || 'Failed to load admin data' };
  }
}

export function subscribeAdminActivityRealtime(onChange: () => void): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => { };
  const ch = sb
    .channel('focuzzz-admin-activity')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_logs' }, () => onChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => onChange())
    .subscribe();
  return () => {
    sb.removeChannel(ch);
  };
}

/** Compresses an uploaded image file to a crisp 320x320 JPEG blob + data URL fallback */
async function compressAvatarImage(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const size = 320;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve({ blob, dataUrl });
          else reject(new Error('Blob compression failed'));
        },
        'image/jpeg',
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('Invalid image file'));
    };
    img.src = objUrl;
  });
}

/**
 * Uploads an image file to Supabase Storage (`avatars` bucket), falling back to an optimized data URL
 * if bucket write RLS isn't enabled, then permanently saves to BOTH `profiles.avatar_url` and Auth metadata.
 */
export async function uploadAndSaveAvatarFile(
  user: User,
  file: File,
  avatarIdx: number
): Promise<{ avatarUrl: string | null; error: string | null }> {
  try {
    const { blob, dataUrl } = await compressAvatarImage(file);
    const sb = getSupabaseClient();
    let finalUrl = dataUrl;

    if (sb) {
      const storagePath = `${user.id}/avatar-${Date.now()}.jpg`;
      const { error: uploadErr } = await sb.storage
        .from('avatars')
        .upload(storagePath, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
      if (!uploadErr) {
        const { data: pub } = sb.storage.from('avatars').getPublicUrl(storagePath);
        if (pub?.publicUrl) finalUrl = pub.publicUrl;
      } else {
        console.warn('[Focuzzz] Storage upload fallback to compressed dataUrl:', uploadErr.message);
      }
    }

    const saveRes = await updateUserAvatar(user, finalUrl, avatarIdx);
    return { avatarUrl: finalUrl, error: saveRes.error };
  } catch (err: any) {
    return { avatarUrl: null, error: err?.message || 'Failed to process image' };
  }
}

export async function updateUserAvatar(
  user: User,
  avatarUrl: string | null,
  avatarIdx: number
): Promise<{ error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase not configured' };

  let lastError: string | null = null;

  // 1. Sync to Auth user_metadata (custom_avatar_url prevents Google OAuth from overwriting)
  const { error: authErr } = await sb.auth.updateUser({
    data: { custom_avatar_url: avatarUrl, avatar_url: avatarUrl, avatar_idx: avatarIdx },
  });
  if (authErr) {
    console.warn('[Focuzzz] auth.updateUser avatar error:', authErr.message);
    lastError = authErr.message;
  }

  // 2. Sync to Pathly `profiles` table via upsert -> fallback update
  const { error: profErr } = await sb
    .from('profiles')
    .upsert({ id: user.id, avatar_url: avatarUrl }, { onConflict: 'id' });
  if (profErr) {
    console.warn('[Focuzzz] profiles upsert avatar error, trying update:', profErr.message);
    const { error: updErr } = await sb
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', user.id);
    if (updErr) {
      console.warn('[Focuzzz] profiles update avatar error:', updErr.message);
      lastError = lastError || updErr.message;
    }
  }

  return { error: lastError };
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

    const doneSet = new Set<string>();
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
  } catch (err) {
    console.warn('[Focuzzz] loadPathlyTrackAndSkills error:', err);
    return { track: null, skills: [] };
  }
}

/** 3. Real `study_sessions` + Accurate Day-by-Day Streak & Daily Focus Goal calculation */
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
  let totalFocusMinutes = 0;
  const dayMinutes = new Map<string, number>();

  for (const s of sessions) {
    const mins = Math.max(1, Number(s.durationMin) || Math.round((Number(s.durationSeconds) || 60) / 60));
    const k = localDateKey(s.completedAt);
    dayMinutes.set(k, (dayMinutes.get(k) || 0) + mins);
    totalFocusMinutes += mins;
    if (k === todayKey) todayMinutes += mins;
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

  // Compute longest consecutive streak across all recorded days
  const sortedDays = Array.from(dayMinutes.keys()).sort();
  let longestStreak = streakDays;
  let runLen = 0;
  let prevDayMs: number | null = null;
  for (const dk of sortedDays) {
    const [yy, mm, dd] = dk.split('-').map(Number);
    const curMs = Date.UTC(yy, mm - 1, dd);
    if (prevDayMs !== null && curMs - prevDayMs === 86_400_000) {
      runLen++;
    } else {
      runLen = 1;
    }
    if (runLen > longestStreak) longestStreak = runLen;
    prevDayMs = curMs;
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
    totalFocusMinutes,
    goalPercent,
    streakDays,
    longestStreak,
    weekHours,
    totalSessions: sessions.length,
  };
}

export async function loadStudySessions(user: User | null): Promise<FocusSessionRecord[]> {
  if (!user) return loadStore<FocusSessionRecord[]>('guest_sessions', []);
  const local = loadStore<FocusSessionRecord[]>(`sessions_${user.id}`, []);
  const sb = getSupabaseClient();
  if (!sb) return local;
  try {
    const { data, error } = await sb
      .from('study_sessions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) {
      console.warn('[Focuzzz] study_sessions select error:', error.message);
      return local;
    }
    const remote: FocusSessionRecord[] = (data || []).map((row: any) => {
      const sec = Number(row.duration_seconds ?? (Number(row.duration_minutes) || 1) * 60);
      const min = Math.max(1, Number(row.duration_minutes ?? Math.round(sec / 60)));
      return {
        id: String(row.id),
        title: row.title || row.task_title || 'Focus Session',
        durationSeconds: sec,
        durationMin: min,
        taskId: row.task_id ? String(row.task_id) : undefined,
        skill: row.skill || row.skill_slug || undefined,
        completedAt: row.ended_at || row.completed_at || row.created_at || new Date().toISOString(),
      };
    });
    // Merge remote (source of truth) + any unsynced local sessions
    const map = new Map<string, FocusSessionRecord>();
    for (const s of [...local, ...remote]) map.set(s.id, s);
    const merged = Array.from(map.values()).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    saveStore(`sessions_${user.id}`, merged);
    return merged;
  } catch (err) {
    console.warn('[Focuzzz] loadStudySessions exception:', err);
    return local;
  }
}

export async function recordStudySession(
  user: User | null,
  record: FocusSessionRecord
): Promise<{ sessions: FocusSessionRecord[]; dbError: string | null }> {
  const storeKey = user ? `sessions_${user.id}` : 'guest_sessions';
  const existing = loadStore<FocusSessionRecord[]>(storeKey, []);
  const next = [record, ...existing];
  saveStore(storeKey, next);

  if (!user) return { sessions: next, dbError: null };
  const sb = getSupabaseClient();
  if (!sb) return { sessions: next, dbError: 'Supabase not configured' };

  const startedAt = new Date(new Date(record.completedAt).getTime() - record.durationSeconds * 1000).toISOString();
  const isUuid = (v?: string) => Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));

  const payloads: Array<Record<string, any>> = [
    {
      user_id: user.id,
      ...(isUuid(record.taskId) ? { task_id: record.taskId } : {}),
      task_title: record.title,
      subject: record.skill || record.title,
      source: 'mobile',
      duration_seconds: record.durationSeconds,
      duration_minutes: record.durationMin,
      started_at: startedAt,
      ended_at: record.completedAt,
      completed_at: record.completedAt,
    },
    {
      user_id: user.id,
      ...(isUuid(record.taskId) ? { task_id: record.taskId } : {}),
      duration_seconds: record.durationSeconds,
      duration_minutes: record.durationMin,
      started_at: startedAt,
      ended_at: record.completedAt,
    },
    {
      user_id: user.id,
      duration_seconds: record.durationSeconds,
      started_at: startedAt,
      ended_at: record.completedAt,
    },
    {
      user_id: user.id,
      duration_minutes: record.durationMin,
      completed_at: record.completedAt,
    },
  ];

  let lastErr: string | null = null;
  for (const payload of payloads) {
    const { error } = await sb.from('study_sessions').insert(payload);
    if (!error) {
      lastErr = null;
      break;
    }
    lastErr = error.message;
    console.warn('[Focuzzz] study_sessions insert attempt failed:', error.message);
    if (error.code === '42501') break; // RLS policy violation, don't retry
  }

  // Sync updated streak & total focus minutes to `profiles` for instant web/mobile parity
  const stats = computeFocusStats(next);
  const nowIso = new Date().toISOString();
  const profilePayloads: Array<Record<string, any>> = [
    {
      total_focus_minutes: stats.totalFocusMinutes,
      current_streak: stats.streakDays,
      longest_streak: stats.longestStreak,
      last_seen_at: nowIso,
    },
    { last_seen_at: nowIso },
  ];
  for (const pp of profilePayloads) {
    const { error: pErr } = await sb.from('profiles').update(pp).eq('id', user.id);
    if (!pErr) break;
    if (pErr.code === '42501') break;
  }

  return { sessions: next, dbError: lastErr };
}

/** 4. Strict Per-User `tasks` Table Sync + Guest-to-Auth Migration */
function loadTaskMetaMap(userId: string): Record<string, TaskExtraMeta> {
  return loadStore<Record<string, TaskExtraMeta>>(`tasks_meta_${userId}`, {});
}

function saveTaskMetaMap(userId: string, map: Record<string, TaskExtraMeta>): void {
  saveStore(`tasks_meta_${userId}`, map);
}

export async function loadTasks(user: User | null): Promise<TaskItem[]> {
  if (!user) return loadStore<TaskItem[]>('guest_tasks', []);
  const metaMap = loadTaskMetaMap(user.id);
  const localFallback = loadStore<TaskItem[]>(`tasks_${user.id}`, []);
  const sb = getSupabaseClient();
  if (!sb) return localFallback;

  try {
    const { data, error } = await sb
      .from('tasks')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) {
      console.warn('[Focuzzz] tasks select error:', error.message);
      return localFallback;
    }
    const remote: TaskItem[] = (data || []).map((r: any) => {
      const id = String(r.id);
      const extra = metaMap[id];
      return {
        id,
        title: r.title || '',
        tag: (r.tag === 'build' || r.tag === 'review' ? r.tag : extra?.tag) || 'study',
        min: Number(r.target_minutes ?? r.estimated_minutes ?? extra?.min ?? 25),
        done: Boolean(r.completed ?? r.is_completed ?? r.status === 'done'),
        skill: r.skill || extra?.skill || undefined,
        lessonId: r.lesson_id || extra?.lessonId || undefined,
        ytUrl: r.youtube_url || extra?.ytUrl || undefined,
      };
    });
    saveStore(`tasks_${user.id}`, remote);
    return remote;
  } catch (err) {
    console.warn('[Focuzzz] loadTasks exception:', err);
    return localFallback;
  }
}

export async function saveTaskItem(
  user: User | null,
  task: TaskItem,
  allNext: TaskItem[]
): Promise<{ error: string | null }> {
  const storeKey = user ? `tasks_${user.id}` : 'guest_tasks';
  saveStore(storeKey, allNext);
  if (!user) return { error: null };

  // Persist rich client metadata (tag, target minutes, linked YouTube lesson) per user_id
  const metaMap = loadTaskMetaMap(user.id);
  metaMap[task.id] = {
    tag: task.tag,
    min: task.min,
    skill: task.skill,
    lessonId: task.lessonId,
    ytUrl: task.ytUrl,
  };
  saveTaskMetaMap(user.id, metaMap);

  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase not configured' };

  const payloads: Array<Record<string, any>> = [
    {
      id: task.id,
      user_id: user.id,
      title: task.title,
      completed: task.done,
      is_completed: task.done,
      tag: task.tag,
      target_minutes: task.min,
      skill: task.skill || null,
      lesson_id: task.lessonId || null,
      youtube_url: task.ytUrl || null,
    },
    {
      id: task.id,
      user_id: user.id,
      title: task.title,
      completed: task.done,
      tag: task.tag,
      target_minutes: task.min,
      skill: task.skill || null,
      lesson_id: task.lessonId || null,
      youtube_url: task.ytUrl || null,
    },
    {
      id: task.id,
      user_id: user.id,
      title: task.title,
      completed: task.done,
    },
    {
      id: task.id,
      user_id: user.id,
      title: task.title,
      is_completed: task.done,
    },
  ];

  let lastErr: string | null = null;
  for (const payload of payloads) {
    const { error } = await sb.from('tasks').upsert(payload, { onConflict: 'id' });
    if (!error) return { error: null };
    lastErr = error.message;
    console.warn('[Focuzzz] tasks upsert attempt failed:', error.message);
    if (error.code === '42501') break;
  }
  return { error: lastErr };
}

export async function deleteTaskItem(
  user: User | null,
  taskId: string,
  allNext: TaskItem[]
): Promise<{ error: string | null }> {
  const storeKey = user ? `tasks_${user.id}` : 'guest_tasks';
  saveStore(storeKey, allNext);
  if (!user) return { error: null };

  const metaMap = loadTaskMetaMap(user.id);
  delete metaMap[taskId];
  saveTaskMetaMap(user.id, metaMap);

  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase not configured' };

  const { error } = await sb.from('tasks').delete().eq('id', taskId).eq('user_id', user.id);
  if (error) {
    console.warn('[Focuzzz] tasks delete error:', error.message);
    return { error: error.message };
  }
  return { error: null };
}

/** Migrates any tasks created in Guest Mode to the newly signed-in user's account once, then clears guest_tasks */
export async function migrateGuestTasksToUser(user: User, existingUserTasks: TaskItem[]): Promise<TaskItem[]> {
  const guestTasks = loadStore<TaskItem[]>('guest_tasks', []);
  if (guestTasks.length === 0) return existingUserTasks;

  const existingTitles = new Set(existingUserTasks.map((t) => t.title.trim().toLowerCase()));
  const toMigrate = guestTasks.filter((gt) => !existingTitles.has(gt.title.trim().toLowerCase()));
  let merged = [...existingUserTasks];

  for (const gt of toMigrate) {
    const freshId =
      typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : gt.id;
    const migrated: TaskItem = { ...gt, id: freshId };
    merged = [migrated, ...merged];
    await saveTaskItem(user, migrated, merged);
  }

  saveStore('guest_tasks', []);
  return merged;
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
      .limit(40);
    if (error) {
      console.warn('[Focuzzz] study_rooms select error:', error.message);
      return [];
    }
    const rows = (data || []) as any[];
    const hostIds = Array.from(
      new Set(rows.map((r) => r.owner_id || r.created_by).filter(Boolean).map(String))
    );
    const hostMap = new Map<string, { name: string; avatarUrl: string | null }>();
    if (hostIds.length > 0) {
      const { data: profs } = await sb
        .from('profiles')
        .select('id, display_name, full_name, username, avatar_url')
        .in('id', hostIds);
      for (const p of (profs || []) as any[]) {
        hostMap.set(String(p.id), {
          name: p.display_name || p.full_name || p.username || 'Host',
          avatarUrl: p.avatar_url || null,
        });
      }
    }

    return rows.map((r: any) => {
      const hid = r.owner_id || r.created_by ? String(r.owner_id || r.created_by) : undefined;
      const host = hid ? hostMap.get(hid) : undefined;
      return {
        id: String(r.id),
        name: r.name || r.title || 'Study Room',
        inviteCode: r.invite_code || undefined,
        cat: r.category || r.track || 'Study',
        memberCount: Number(r.member_count ?? 1),
        maxMembers: Math.min(MAX_ROOM_MEMBERS, Number(r.max_members ?? MAX_ROOM_MEMBERS)),
        isPrivate: Boolean(r.is_private),
        requiresApproval: Boolean(r.requires_approval ?? r.is_private),
        hostId: hid,
        hostName: host?.name || (hid === user.id ? 'You' : 'Host'),
        hostAvatarUrl: host?.avatarUrl || null,
      };
    });
  } catch {
    return [];
  }
}

/** 5b. Owner-Approved Room Join Requests (`room_join_requests`) */
export async function loadRoomJoinRequests(user: User): Promise<{
  incoming: RoomJoinRequest[];
  outgoing: RoomJoinRequest[];
}> {
  const sb = getSupabaseClient();
  if (!sb) return { incoming: [], outgoing: [] };
  try {
    const { data, error } = await sb
      .from('room_join_requests')
      .select('*')
      .or(`host_id.eq.${user.id},requester_id.eq.${user.id}`)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error || !data) return { incoming: [], outgoing: [] };

    const rows = data as any[];
    const userIds = Array.from(new Set(rows.map((r) => String(r.requester_id)).filter(Boolean)));
    const roomIds = Array.from(new Set(rows.map((r) => String(r.room_id)).filter(Boolean)));

    const [profRes, roomRes] = await Promise.all([
      userIds.length > 0
        ? sb.from('profiles').select('id, display_name, full_name, username, avatar_url').in('id', userIds)
        : Promise.resolve({ data: [] }),
      roomIds.length > 0
        ? sb.from('study_rooms').select('id, name, title').in('id', roomIds)
        : Promise.resolve({ data: [] }),
    ]);

    const profMap = new Map<string, { name: string; avatarUrl: string | null }>();
    for (const p of ((profRes.data || []) as any[])) {
      profMap.set(String(p.id), {
        name: p.display_name || p.full_name || p.username || 'Student',
        avatarUrl: p.avatar_url || null,
      });
    }
    const roomMap = new Map<string, string>();
    for (const rm of ((roomRes.data || []) as any[])) {
      roomMap.set(String(rm.id), rm.name || rm.title || 'Study Room');
    }

    const mapped: RoomJoinRequest[] = rows.map((r) => {
      const reqProf = profMap.get(String(r.requester_id));
      return {
        id: String(r.id),
        roomId: String(r.room_id),
        roomName: roomMap.get(String(r.room_id)) || 'Study Room',
        requesterId: String(r.requester_id),
        requesterName: reqProf?.name || 'Student',
        requesterAvatarUrl: reqProf?.avatarUrl || null,
        hostId: String(r.host_id),
        status: (r.status === 'accepted' || r.status === 'rejected' ? r.status : 'pending') as
          | 'pending'
          | 'accepted'
          | 'rejected',
        createdAt: r.created_at || new Date().toISOString(),
      };
    });

    return {
      incoming: mapped.filter((r) => r.hostId === user.id && r.status === 'pending'),
      outgoing: mapped.filter((r) => r.requesterId === user.id),
    };
  } catch (err) {
    console.warn('[Focuzzz] loadRoomJoinRequests fallback:', err);
    return { incoming: [], outgoing: [] };
  }
}

export async function sendRoomJoinRequest(
  user: User,
  room: StudyRoom
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase not configured' };
  const hostId = room.hostId;
  if (!hostId) return { ok: false, error: 'Room host unavailable' };
  const { error } = await sb.from('room_join_requests').insert({
    room_id: room.id,
    requester_id: user.id,
    host_id: hostId,
    status: 'pending',
  });
  if (error) {
    console.warn('[Focuzzz] sendRoomJoinRequest error:', error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function respondToJoinRequest(
  user: User,
  req: RoomJoinRequest,
  decision: 'accepted' | 'rejected'
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase not configured' };
  const { error } = await sb
    .from('room_join_requests')
    .update({ status: decision })
    .eq('id', req.id)
    .eq('host_id', user.id);
  if (error) {
    console.warn('[Focuzzz] respondToJoinRequest error:', error.message);
    return { ok: false, error: error.message };
  }
  if (decision === 'accepted') {
    try {
      await sb.from('room_members').upsert({ room_id: req.roomId, user_id: req.requesterId });
    } catch { }
  }
  return { ok: true };
}

export function subscribeRoomJoinRequests(
  userId: string,
  callbacks: {
    onIncomingRequest: () => void;
    onOutgoingUpdate: (payload: { roomId: string; status: string }) => void;
  }
): () => void {
  const sb = getSupabaseClient();
  if (!sb || !userId) return () => {};

  const ch = sb
    .channel(`focuzzz-room-requests:${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'room_join_requests', filter: `host_id=eq.${userId}` },
      () => callbacks.onIncomingRequest()
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'room_join_requests', filter: `requester_id=eq.${userId}` },
      (payload: any) => {
        const row = payload?.new;
        if (row?.room_id && row?.status) {
          callbacks.onOutgoingUpdate({ roomId: String(row.room_id), status: String(row.status) });
        }
      }
    )
    .subscribe();

  return () => {
    sb.removeChannel(ch);
  };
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
      if (error) console.warn('[Focuzzz] createStudyRoom fallback:', error.message);
      return { id: 'room-' + Date.now(), name, memberCount: 1, maxMembers: MAX_ROOM_MEMBERS };
    }
    try {
      await sb.from('room_members').upsert({ room_id: data.id, user_id: user.id });
    } catch { }
    return {
      id: String(data.id),
      name: data.name || name,
      inviteCode: data.invite_code || undefined,
      memberCount: 1,
      maxMembers: MAX_ROOM_MEMBERS,
    };
  } catch {
    return { id: 'room-' + Date.now(), name, memberCount: 1, maxMembers: MAX_ROOM_MEMBERS };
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
        const { data: room } = await sb.from('study_rooms').select('*').eq('id', inv.room_id).maybeSingle();
        try {
          await sb.from('room_members').upsert({ room_id: inv.room_id, user_id: user.id });
        } catch { }
        return {
          id: String(inv.room_id),
          name: room?.name || `Room #${code.slice(0, 8)}`,
          inviteCode: code,
          memberCount: Number(room?.member_count ?? 1),
          maxMembers: MAX_ROOM_MEMBERS,
        };
      }
    } catch (err) {
      console.warn('[Focuzzz] resolveInviteRoom error:', err);
    }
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
    const { error } = await sb.from('room_messages').insert({ room_id: roomId, user_id: user.id, content });
    if (error) console.warn('[Focuzzz] room_messages insert error:', error.message);
  } catch { }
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
      avatarUrl: p.avatar_url || p.avatar || null,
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
    const { data: found, error: findErr } = await sb
      .from('profiles')
      .select('id')
      .or(`username.ilike.${clean},display_name.ilike.${clean}`)
      .limit(1)
      .maybeSingle();
    if (findErr) return { ok: false, error: findErr.message };
    if (!found?.id) return { ok: false, error: 'User not found in Pathly' };
    const { error: insErr } = await sb
      .from('friendships')
      .insert({ user_id: user.id, friend_id: found.id, status: 'pending' });
    if (insErr) return { ok: false, error: insErr.message };
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Could not send request' };
  }
}

/** 7. Real Uploaded / Community Courses + Bi-Directional Supabase `courses` & `course_progress` Sync */
export function loadCommunityCourses(user: User | null): CommunityCourse[] {
  const own = loadStore<CommunityCourse[]>(user ? `courses_${user.id}` : 'guest_courses', []);
  const pub = loadStore<CommunityCourse[]>('public_courses_shared', []);
  const map = new Map<string, CommunityCourse>();
  for (const c of [...own, ...pub]) map.set(c.id, c);
  return Array.from(map.values());
}

export function saveCommunityCourses(user: User | null, list: CommunityCourse[]): void {
  saveStore(user ? `courses_${user.id}` : 'guest_courses', list);
  const pubOnly = list.filter((c) => c.isPublic);
  saveStore('public_courses_shared', pubOnly);
}

export async function loadSyncedCourses(user: User | null): Promise<CommunityCourse[]> {
  const local = loadCommunityCourses(user);
  const sb = getSupabaseClient();
  if (!sb) return local;

  try {
    const query = user
      ? sb.from('courses').select('*').or(`is_public.eq.true,user_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(100)
      : sb.from('courses').select('*').eq('is_public', true).order('created_at', { ascending: false }).limit(100);

    const [{ data: courseRows, error: cErr }, progRes] = await Promise.all([
      query,
      user
        ? sb.from('course_progress').select('course_id, enrolled, completed').eq('user_id', user.id)
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (cErr || !courseRows) return local;

    const enrolledSet = new Set<string>();
    for (const p of ((progRes?.data || []) as any[])) {
      if (p.enrolled || p.completed) enrolledSet.add(String(p.course_id));
    }

    const remote: CommunityCourse[] = (courseRows as any[]).map((r) => ({
      id: String(r.id),
      title: r.title || 'Course',
      desc: r.description || r.desc || '',
      cat: r.category || r.cat || 'Study',
      author: r.author_name || r.author || 'Community',
      isPublic: r.is_public !== false,
      enrolled: enrolledSet.has(String(r.id)) || Boolean(user && r.user_id === user.id),
      dur: r.duration || r.dur || 'YouTube',
      url: r.youtube_url || r.url || '',
      videoId: r.video_id || '',
      res: r.resource_url || r.res || undefined,
    }));

    const map = new Map<string, CommunityCourse>();
    for (const c of [...local, ...remote]) map.set(c.id, c);
    const merged = Array.from(map.values());
    saveCommunityCourses(user, merged);
    return merged;
  } catch (err) {
    console.warn('[Focuzzz] loadSyncedCourses fallback:', err);
    return local;
  }
}

export async function publishSyncedCourse(user: User | null, course: CommunityCourse): Promise<void> {
  if (!user) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  const { error } = await sb.from('courses').upsert(
    {
      id: course.id,
      user_id: user.id,
      title: course.title,
      description: course.desc,
      category: course.cat,
      author_name: course.author,
      is_public: course.isPublic,
      duration: course.dur,
      youtube_url: course.url,
      video_id: course.videoId,
      resource_url: course.res || null,
    },
    { onConflict: 'id' }
  );
  if (error) {
    console.warn('[Focuzzz] courses upsert notice (run supabase/sync_web_and_mobile.sql if missing):', error.message);
  }
}

export async function syncCourseProgress(user: User | null, courseId: string, enrolled: boolean): Promise<void> {
  if (!user) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  const { error } = await sb.from('course_progress').upsert(
    {
      user_id: user.id,
      course_id: courseId,
      enrolled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,course_id' }
  );
  if (error) {
    console.warn('[Focuzzz] course_progress upsert notice:', error.message);
  }
}

/**
 * 7b. Bi-Directional Supabase Realtime (`postgres_changes`) Sync
 * Keeps sessions, profile stats/streak, tasks, and courses live across focuzzz-study.vercel.app & Android APK.
 */
export function subscribeUserRealtimeSync(
  userId: string,
  callbacks: {
    onSessionsChange: () => void;
    onProfileChange: () => void;
    onTasksChange: () => void;
    onCoursesChange: () => void;
  }
): () => void {
  const sb = getSupabaseClient();
  if (!sb || !userId) return () => {};

  const ch = sb
    .channel(`focuzzz-user-sync:${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'study_sessions', filter: `user_id=eq.${userId}` },
      () => callbacks.onSessionsChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
      () => callbacks.onProfileChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${userId}` },
      () => callbacks.onTasksChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'course_progress', filter: `user_id=eq.${userId}` },
      () => callbacks.onCoursesChange()
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'courses' }, () =>
      callbacks.onCoursesChange()
    )
    .subscribe();

  return () => {
    sb.removeChannel(ch);
  };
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
      updatePresence: () => { },
      broadcastChat: () => { },
      broadcastWarmth: () => { },
      unsubscribe: () => { },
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
      channel.track(currentPresence).catch(() => { });
    },
    broadcastChat: (msg) => {
      channel.send({ type: 'broadcast', event: 'room_chat', payload: msg }).catch(() => { });
    },
    broadcastWarmth: (fromName, toName) => {
      channel
        .send({ type: 'broadcast', event: 'room_warmth', payload: { fromName, toName } })
        .catch(() => { });
    },
    unsubscribe: () => {
      sb.removeChannel(channel);
    },
  };
}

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
