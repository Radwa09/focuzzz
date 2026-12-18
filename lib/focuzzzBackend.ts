import { RealtimeChannel, User } from '@supabase/supabase-js';
import { loadStore, saveStore } from './storage';
import { ADMIN_EMAIL, FOCUZZZ_WEB_ORIGIN, SUPABASE_KEY, SUPABASE_URL, getSupabaseClient } from './supabase';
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
  sessionType?: 'focus' | 'break';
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
  weekMinutes: number[];
  todayWeekIndex: number;
  todaySessions: number;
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

/**
 * Graceful Column-Fallback Wrapper:
 * Catches PostgREST missing-column errors (`PGRST204` / `42703`), strips the
 * unrecognized column from the payload, and immediately retries so writes
 * never fail against the live schema even without manual SQL migrations.
 */
function extractMissingColumn(errMsg: string): string | null {
  // PostgREST: "Could not find the 'foo_bar' column of 'tasks' in the schema cache"
  const pgrst = errMsg.match(/Could not find the '([^']+)' column/i);
  if (pgrst?.[1]) return pgrst[1];
  // Postgres 42703: 'column tasks.foo_bar does not exist' or 'column "foo_bar" of relation ...'
  const pg1 = errMsg.match(/column "([^"]+)"/i);
  if (pg1?.[1]) return pg1[1];
  const pg2 = errMsg.match(/column [a-z0-9_]+\.([a-z0-9_]+) does not exist/i);
  if (pg2?.[1]) return pg2[1];
  return null;
}

async function adaptiveWrite(
  table: string,
  op: 'insert' | 'upsert' | 'update',
  initialPayload: Record<string, any>,
  opts?: { onConflict?: string; match?: Record<string, any> }
): Promise<{ error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase not configured' };

  const payload = { ...initialPayload };
  for (let attempt = 0; attempt < 8; attempt++) {
    if (Object.keys(payload).length === 0) return { error: null };
    let res: { error: any };
    if (op === 'insert') {
      res = await sb.from(table).insert(payload);
    } else if (op === 'upsert') {
      res = await sb.from(table).upsert(payload, opts?.onConflict ? { onConflict: opts.onConflict } : undefined);
    } else {
      let q = sb.from(table).update(payload);
      if (opts?.match) {
        for (const [k, v] of Object.entries(opts.match)) q = q.eq(k, v);
      }
      res = await q;
    }

    if (!res.error) return { error: null };
    const code = res.error.code || '';
    const msg = res.error.message || '';
    if (code === '42501') return { error: msg }; // RLS violation, don't retry
    if (code === 'PGRST204' || code === '42703' || msg.includes('schema cache') || msg.includes('does not exist')) {
      const badCol = extractMissingColumn(msg);
      if (badCol && badCol in payload) {
        delete payload[badCol];
        continue;
      }
    }
    return { error: msg };
  }
  return { error: 'Exceeded adaptive write retries' };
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
        emailRedirectTo: FOCUZZZ_WEB_ORIGIN,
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
      emailRedirectTo: FOCUZZZ_WEB_ORIGIN,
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
  const cleanEmail = email.trim();
  const prefix = cleanEmail.split('@')[0] || 'Student';
  const safeBase = prefix.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'student';
  const uniqueUsername = `${safeBase}_${Math.random().toString(36).slice(2, 7)}`;
  const { error } = await sb.auth.signInWithOtp({
    email: cleanEmail,
    options: {
      emailRedirectTo: FOCUZZZ_WEB_ORIGIN,
      data: {
        full_name: prefix,
        display_name: prefix,
        name: prefix,
        username: uniqueUsername,
      },
    },
  });
  return { error: error?.message ?? null };
}

export async function resetUserPassword(email: string) {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: FOCUZZZ_WEB_ORIGIN });
  return { error: error?.message ?? null };
}

export async function signInWithGoogle() {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase is not configured.' };
  const providers = await fetchEnabledAuthProviders();
  if (!providers.google) {
    return {
      error:
        'Google sign-in is not enabled on this Focuzzz backend yet. Please sign in with Email/Password or Magic Link.',
    };
  }
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: FOCUZZZ_WEB_ORIGIN } });
  return { error: error?.message ?? null };
}

export async function signOutUser() {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.auth.signOut();
}

/**
 * In-app Delete Account helper:
 * Permanently removes the signed-in user's personal records from Supabase tables,
 * clears local device storage, and signs the user out cleanly.
 */
export async function deleteUserAccountData(user: User): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  try {
    if (sb) {
      // Best-effort cleanup across all user-scoped tables (gracefully skips missing tables/RLS limits)
      const cleanups = [
        sb.from('tasks').delete().eq('user_id', user.id),
        sb.from('study_sessions').delete().eq('user_id', user.id),
        sb.from('course_progress').delete().eq('user_id', user.id),
        sb.from('courses').delete().eq('user_id', user.id),
        sb.from('room_messages').delete().eq('sender_id', user.id),
        sb.from('room_members').delete().eq('user_id', user.id),
        sb.from('room_join_requests').delete().eq('requester_id', user.id),
        sb.from('friendships').delete().or(`user_id.eq.${user.id},friend_id.eq.${user.id}`),
        sb.from('activity_logs').delete().eq('user_id', user.id),
        sb.from('profiles').delete().eq('id', user.id),
      ];
      await Promise.allSettled(cleanups);
      await sb.auth.signOut();
    }

    if (typeof window !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && (k.includes(user.id) || k.startsWith('fz_pwa_') || k === 'focuzzz_guest_mode')) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    }

    return { ok: true, error: null };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Could not complete account deletion.' };
  }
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
    const savedLocalGoal = loadStore<number | null>(`daily_goal_${user.id}`, null);
    const metaGoal = Number(meta.daily_goal_minutes) || 0;
    const resolvedGoal =
      Number(data.daily_goal_minutes) || metaGoal || savedLocalGoal || DEFAULT_DAILY_GOAL_MINUTES;
    return {
      id: user.id,
      email: data.email || user.email || '',
      displayName: data.display_name || data.full_name || data.username || fallback.displayName,
      username: data.username || fallback.username,
      avatarUrl: data.avatar_url || data.avatar || data.photo_url || fallback.avatarUrl,
      avatarIdx: typeof data.avatar_idx === 'number' ? data.avatar_idx : fallback.avatarIdx,
      dailyGoalMinutes: resolvedGoal,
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
  await adaptiveWrite(
    'profiles',
    'upsert',
    {
      id: user.id,
      display_name: name,
      updated_at: now,
      ...(photo ? { avatar_url: photo } : {}),
      ...(isPrimaryAdmin ? { is_admin: true } : {}),
    },
    { onConflict: 'id' }
  );
}

/** Active Heartbeat: updates `profiles.updated_at` / `last_seen_at` on app open or focus start */
export async function sendActiveHeartbeat(user: User): Promise<void> {
  const now = new Date().toISOString();
  await adaptiveWrite('profiles', 'update', { updated_at: now, last_seen_at: now }, { match: { id: user.id } });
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
      if (s.session_type === 'break' || s.mode === 'break') continue;
      const uid = String(s.user_id || '');
      const sec = Number(s.duration_seconds ?? (s.duration_minutes ? Number(s.duration_minutes) * 60 : 0));
      if (sec < 60) continue;
      const m = Number(s.duration_minutes ?? Math.floor(sec / 60));
      minsByUser.set(uid, (minsByUser.get(uid) || 0) + Math.max(0, m));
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

export async function updateUserDailyGoal(user: User | null, minutes: number): Promise<void> {
  const clamped = Math.max(15, Math.min(720, Math.round(minutes)));
  saveStore(user ? `daily_goal_${user.id}` : 'guest_daily_goal', clamped);
  if (!user) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  await Promise.all([
    sb.auth.updateUser({ data: { daily_goal_minutes: clamped } }).catch(() => { }),
    adaptiveWrite('profiles', 'update', { daily_goal_minutes: clamped, updated_at: new Date().toISOString() }, { match: { id: user.id } }),
  ]);
}

/** 2. Real Focuzzz `tracks` & `skills` (+ `skill_progress`) */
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
        .select('skill_id, state')
        .eq('user_id', user.id);
      if (progData) {
        for (const p of progData as any[]) {
          if (p.state === 'done' || p.state === 'completed') {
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

function isBreakSession(s: { sessionType?: string; title?: string; mode?: string }): boolean {
  if (s.sessionType === 'break' || s.mode === 'break') return true;
  const t = (s.title || '').toLowerCase();
  return t.includes('short break') || t.includes('long break') || t.includes('استراحة');
}

export function computeFocusStats(
  sessions: FocusSessionRecord[],
  dailyGoalMinutes = DEFAULT_DAILY_GOAL_MINUTES
): ComputedFocusStats {
  const now = new Date();
  const todayKey = localDateKey(now.toISOString());

  let todaySeconds = 0;
  let totalFocusSeconds = 0;
  let todaySessions = 0;
  let validFocusCount = 0;
  const daySeconds = new Map<string, number>();

  for (const s of sessions) {
    // Strictly exclude Break sessions and ultra-short (<60s) accidental sessions
    if (isBreakSession(s)) continue;
    const rawSec =
      typeof s.durationSeconds === 'number' && s.durationSeconds > 0
        ? s.durationSeconds
        : Math.round((Number(s.durationMin) || 0) * 60);
    if (rawSec < 60) continue;

    validFocusCount++;
    const k = localDateKey(s.completedAt);
    daySeconds.set(k, (daySeconds.get(k) || 0) + rawSec);
    totalFocusSeconds += rawSec;
    if (k === todayKey) {
      todaySeconds += rawSec;
      todaySessions++;
    }
  }

  const todayMinutes = Math.floor(todaySeconds / 60);
  const totalFocusMinutes = Math.floor(totalFocusSeconds / 60);

  let streakDays = 0;
  const cursor = new Date(now);
  if (!daySeconds.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (daySeconds.has(localDateKey(cursor.toISOString()))) {
    streakDays++;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Compute longest consecutive streak across all recorded days
  const sortedDays = Array.from(daySeconds.keys()).sort();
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

  // Dynamic calendar week aligned to Sat(0) -> Fri(6) using actual new Date().getDay()
  const todayWeekIndex = (now.getDay() + 1) % 7;
  const weekMinutes: number[] = [];
  const weekHours: number[] = [];
  for (let idx = 0; idx < 7; idx++) {
    const d = new Date(now);
    d.setDate(now.getDate() - todayWeekIndex + idx);
    const secs = daySeconds.get(localDateKey(d.toISOString())) || 0;
    const mins = Math.floor(secs / 60);
    weekMinutes.push(mins);
    weekHours.push(Number((mins / 60).toFixed(2)));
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
    weekMinutes,
    todayWeekIndex,
    todaySessions,
    totalSessions: validFocusCount,
  };
}

export async function loadStudySessions(user: User | null): Promise<FocusSessionRecord[]> {
  if (!user) return loadStore<FocusSessionRecord[]>('guest_sessions', []);
  const local = loadStore<FocusSessionRecord[]>(`sessions_${user.id}`, []);
  const sb = getSupabaseClient();
  if (!sb) return local;
  try {
    // Live schema columns: id, user_id, task_id, room_id, skill_id, mode, started_at, ended_at
    const { data, error } = await sb
      .from('study_sessions')
      .select('*')
      .eq('user_id', user.id)
      .order('ended_at', { ascending: false })
      .limit(300);
    if (error) {
      console.warn('[Focuzzz] study_sessions select error:', error.message);
      return local;
    }
    const remote: FocusSessionRecord[] = (data || []).map((row: any) => {
      const startedMs = row.started_at ? new Date(row.started_at).getTime() : 0;
      const endedIso = row.ended_at || row.completed_at || row.created_at || new Date().toISOString();
      const endedMs = new Date(endedIso).getTime();
      const derivedSec =
        startedMs && endedMs > startedMs ? Math.max(0, Math.round((endedMs - startedMs) / 1000)) : 0;
      const sec = Number(row.duration_seconds ?? (row.duration_minutes ? Number(row.duration_minutes) * 60 : derivedSec));
      const min = Number(row.duration_minutes ?? Math.floor(sec / 60));
      const title = row.title || row.task_title || (row.mode === 'break' ? 'Break' : row.mode === 'pomodoro' ? 'Pomodoro Session' : 'Focus Session');
      const sessionType: 'focus' | 'break' =
        row.session_type === 'break' || row.mode === 'break' || isBreakSession({ title, mode: row.mode })
          ? 'break'
          : 'focus';
      return {
        id: String(row.id),
        title,
        durationSeconds: sec,
        durationMin: min,
        sessionType,
        taskId: row.task_id ? String(row.task_id) : undefined,
        skill: row.skill || row.skill_slug || (row.skill_id ? String(row.skill_id) : undefined),
        completedAt: endedIso,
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
  const normalized: FocusSessionRecord = {
    ...record,
    sessionType: record.sessionType === 'break' ? 'break' : 'focus',
  };
  const next = [normalized, ...existing];
  saveStore(storeKey, next);

  if (!user) return { sessions: next, dbError: null };

  const startedAt = new Date(new Date(normalized.completedAt).getTime() - normalized.durationSeconds * 1000).toISOString();
  const isUuid = (v?: string) => Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
  const isBreak = normalized.sessionType === 'break';

  // Matches exact live `study_sessions` columns while adaptiveWrite strips any optional extra columns gracefully
  const { error: dbError } = await adaptiveWrite('study_sessions', 'insert', {
    user_id: user.id,
    ...(isUuid(normalized.taskId) ? { task_id: normalized.taskId } : {}),
    mode: isBreak ? 'break' : normalized.title.toLowerCase().includes('pomodoro') ? 'pomodoro' : 'focus',
    session_type: normalized.sessionType,
    started_at: startedAt,
    ended_at: normalized.completedAt,
    duration_seconds: normalized.durationSeconds,
    duration_minutes: normalized.durationMin,
    task_title: normalized.title,
    source: 'mobile',
  });

  // Only update focus stats/streaks on profiles for non-break focus sessions
  if (!isBreak) {
    const stats = computeFocusStats(next);
    const nowIso = new Date().toISOString();
    await adaptiveWrite(
      'profiles',
      'update',
      {
        updated_at: nowIso,
        total_focus_minutes: stats.totalFocusMinutes,
        current_streak: stats.streakDays,
        longest_streak: stats.longestStreak,
        last_seen_at: nowIso,
      },
      { match: { id: user.id } }
    );
  }

  return { sessions: next, dbError };
}

/** Migrates local Guest focus sessions/streak & daily goal into the newly signed-in user's Supabase account */
export async function migrateGuestSessionsToUser(
  user: User,
  existingUserSessions: FocusSessionRecord[]
): Promise<{ sessions: FocusSessionRecord[]; migratedCount: number }> {
  const guestSessions = loadStore<FocusSessionRecord[]>('guest_sessions', []);
  const guestGoal = loadStore<number | null>('guest_daily_goal', null);
  if (guestGoal && guestGoal !== DEFAULT_DAILY_GOAL_MINUTES) {
    await updateUserDailyGoal(user, guestGoal);
    saveStore('guest_daily_goal', null);
  }
  if (guestSessions.length === 0) return { sessions: existingUserSessions, migratedCount: 0 };

  const existingKeys = new Set(existingUserSessions.map((s) => `${s.completedAt}|${s.durationSeconds}`));
  const toMigrate = guestSessions.filter(
    (gs) => !isBreakSession(gs) && gs.durationSeconds >= 60 && !existingKeys.has(`${gs.completedAt}|${gs.durationSeconds}`)
  );

  let merged = [...existingUserSessions];
  for (const gs of toMigrate) {
    const res = await recordStudySession(user, { ...gs, sessionType: 'focus' });
    merged = res.sessions;
  }

  saveStore('guest_sessions', []);
  return { sessions: merged, migratedCount: toMigrate.length };
}

/** 4. Strict Per-User `tasks` Table Sync + Guest-to-Auth Migration */
function loadTaskMetaMap(userId: string): Record<string, TaskExtraMeta> {
  return loadStore<Record<string, TaskExtraMeta>>(`tasks_meta_${userId}`, {});
}

function saveTaskMetaMap(userId: string, map: Record<string, TaskExtraMeta>): void {
  saveStore(`tasks_meta_${userId}`, map);
}

function loadPendingTaskIds(userId: string): string[] {
  return loadStore<string[]>(`pending_tasks_${userId}`, []);
}

function savePendingTaskIds(userId: string, ids: string[]): void {
  saveStore(`pending_tasks_${userId}`, Array.from(new Set(ids)));
}

export async function loadTasks(user: User | null): Promise<TaskItem[]> {
  if (!user) return loadStore<TaskItem[]>('guest_tasks', []);
  const metaMap = loadTaskMetaMap(user.id);
  const localFallback = loadStore<TaskItem[]>(`tasks_${user.id}`, []);
  const pendingIds = new Set(loadPendingTaskIds(user.id));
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
      const isDone =
        Boolean(r.completed_at) ||
        r.state === 'done' ||
        r.state === 'completed' ||
        Boolean(r.completed ?? r.is_completed ?? r.status === 'done');
      return {
        id,
        title: r.title || '',
        tag: (r.tag === 'build' || r.tag === 'review' ? r.tag : extra?.tag) || 'study',
        min: Number(r.target_minutes ?? r.estimated_minutes ?? extra?.min ?? 25),
        done: isDone,
        skill: r.skill || extra?.skill || undefined,
        lessonId: r.lesson_id || extra?.lessonId || undefined,
        ytUrl: r.youtube_url || extra?.ytUrl || undefined,
      };
    });

    // Never wipe locally-created/edited tasks that are still pending DB sync (offline or missing DB GRANT)
    const remoteIds = new Set(remote.map((t) => t.id));
    const unsyncedLocal = localFallback.filter((t) => pendingIds.has(t.id) && !remoteIds.has(t.id));
    const merged = [...unsyncedLocal, ...remote];

    const stillPending = Array.from(pendingIds).filter((id) => !remoteIds.has(id));
    if (stillPending.length !== pendingIds.size) {
      savePendingTaskIds(user.id, stillPending);
    }

    saveStore(`tasks_${user.id}`, merged);
    return merged;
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

  // Mark pending immediately so any concurrent poll cannot wipe the optimistic task
  const prevPending = loadPendingTaskIds(user.id);
  savePendingTaskIds(user.id, [...prevPending, task.id]);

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

  const isUuid = (v?: string) => Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
  const nowIso = new Date().toISOString();

  // Matches exact live `tasks` columns: id, user_id, title, state, completed_at, updated_at
  // while adaptiveWrite strips any optional columns not present in PostgREST schema cache
  const res = await adaptiveWrite(
    'tasks',
    'upsert',
    {
      ...(isUuid(task.id) ? { id: task.id } : {}),
      user_id: user.id,
      title: task.title,
      state: task.done ? 'done' : 'todo',
      completed_at: task.done ? nowIso : null,
      updated_at: nowIso,
      completed: task.done,
      is_completed: task.done,
      tag: task.tag,
      target_minutes: task.min,
      lesson_id: task.lessonId || null,
      youtube_url: task.ytUrl || null,
    },
    { onConflict: 'id' }
  );

  if (!res.error) {
    savePendingTaskIds(
      user.id,
      loadPendingTaskIds(user.id).filter((id) => id !== task.id)
    );
  }
  return res;
}

export async function deleteTaskItem(
  user: User | null,
  taskId: string,
  allNext: TaskItem[]
): Promise<{ error: string | null }> {
  const storeKey = user ? `tasks_${user.id}` : 'guest_tasks';
  saveStore(storeKey, allNext);
  if (!user) return { error: null };

  savePendingTaskIds(
    user.id,
    loadPendingTaskIds(user.id).filter((id) => id !== taskId)
  );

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
        .select('id, display_name, email, avatar_url')
        .in('id', hostIds);
      for (const p of (profs || []) as any[]) {
        hostMap.set(String(p.id), {
          name: p.display_name || p.full_name || p.username || 'Host',
          avatarUrl: p.avatar_url || null,
        });
      }
    }

    const roomIds = rows.map((r) => String(r.id));
    const memberCountMap = new Map<string, number>();
    if (roomIds.length > 0) {
      const { data: allMemRows } = await sb
        .from('room_members')
        .select('room_id')
        .in('room_id', roomIds);
      for (const m of (allMemRows || []) as any[]) {
        const rid = String(m.room_id);
        memberCountMap.set(rid, (memberCountMap.get(rid) || 0) + 1);
      }
    }

    return rows.map((r: any) => {
      const hid = r.owner_id || r.created_by ? String(r.owner_id || r.created_by) : undefined;
      const host = hid ? hostMap.get(hid) : undefined;
      const rid = String(r.id);
      const liveCount = memberCountMap.get(rid);
      return {
        id: rid,
        name: r.name || r.title || 'Study Room',
        inviteCode: r.invite_code || undefined,
        cat: r.category || r.track || 'Study',
        memberCount: Math.max(1, liveCount ?? Number(r.member_count ?? 1)),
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

/** Persists the current user's membership in `public.room_members` when entering an open room */
export async function joinRoomMembership(user: User, roomId: string): Promise<void> {
  if (!roomId || roomId.startsWith('invite-') || roomId.startsWith('room-')) return;
  await adaptiveWrite(
    'room_members',
    'upsert',
    { room_id: roomId, user_id: user.id, role: 'member' },
    { onConflict: 'room_id,user_id' }
  );
}

/** Loads all persisted members of a room from `public.room_members` joined with `public.profiles` */
export async function loadRoomMembersFromDb(
  roomId: string,
  myUserId: string | null
): Promise<RoomMember[]> {
  const sb = getSupabaseClient();
  if (!sb || !roomId || roomId.startsWith('invite-') || roomId.startsWith('room-')) return [];
  try {
    const { data: memRows, error: memErr } = await sb
      .from('room_members')
      .select('*')
      .eq('room_id', roomId)
      .limit(MAX_ROOM_MEMBERS);
    if (memErr || !memRows || memRows.length === 0) return [];

    const userIds = Array.from(
      new Set((memRows as any[]).map((m) => String(m.user_id || '')).filter(Boolean))
    );
    if (userIds.length === 0) return [];

    const { data: profs } = await sb
      .from('profiles')
      .select('id, display_name, email, avatar_url, last_seen_at')
      .in('id', userIds);

    const profMap = new Map<string, any>();
    for (const p of (profs || []) as any[]) {
      profMap.set(String(p.id), p);
    }

    const nowMs = Date.now();
    return userIds.map((uid) => {
      const p = profMap.get(uid);
      const lastSeenMs = p?.last_seen_at ? new Date(p.last_seen_at).getTime() : 0;
      const recentlyActive = lastSeenMs > 0 && nowMs - lastSeenMs < 5 * 60_000;
      return {
        id: uid,
        userId: uid,
        name: p?.display_name || p?.full_name || p?.username || 'Student',
        sec: 0,
        active: recentlyActive,
        mood: recentlyActive ? 'focus' : 'break',
        me: myUserId === uid,
        hideRank: false,
        avatarUrl: p?.avatar_url || null,
        avatarIdx: typeof p?.avatar_idx === 'number' ? p.avatar_idx : 0,
        task: '',
      };
    });
  } catch (err) {
    console.warn('[Focuzzz] loadRoomMembersFromDb fallback:', err);
    return [];
  }
}

/** Merges persisted `room_members` rows with live Supabase Realtime Presence peers so all room members show */
export function mergeRoomMembers(
  dbMembers: RoomMember[],
  livePeers: RoomPresencePayload[],
  myUserId: string | null
): RoomMember[] {
  const byId = new Map<string, RoomMember>();
  for (const m of dbMembers) {
    byId.set(m.userId, { ...m, me: myUserId === m.userId });
  }
  for (const p of livePeers) {
    const existing = byId.get(p.userId);
    byId.set(p.userId, {
      id: p.userId,
      userId: p.userId,
      name: p.name || existing?.name || 'Student',
      sec: Math.max(p.elapsedSec || 0, existing?.sec || 0),
      active: p.status === 'studying',
      mood: p.status === 'studying' ? 'focus' : 'break',
      me: myUserId === p.userId,
      hideRank: p.hideRank,
      avatarUrl: p.avatarUrl || existing?.avatarUrl || null,
      avatarIdx: typeof p.avatarIdx === 'number' ? p.avatarIdx : existing?.avatarIdx || 0,
      task: p.taskTitle || existing?.task || '',
    });
  }
  return Array.from(byId.values());
}

/** Subscribes to live `public.room_members` changes for the active room */
export function subscribeRoomMembersChanges(roomId: string, onChange: () => void): () => void {
  const sb = getSupabaseClient();
  if (!sb || !roomId || roomId.startsWith('invite-') || roomId.startsWith('room-')) return () => {};
  const ch = sb
    .channel(`focuzzz-room-members:${roomId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${roomId}` },
      () => onChange()
    )
    .subscribe();
  return () => {
    sb.removeChannel(ch);
  };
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
      .limit(100);
    if (error || !data || data.length === 0) return { incoming: [], outgoing: [] };

    const rows = data as any[];
    const userIds = Array.from(
      new Set(rows.map((r) => String(r.requester_id || r.user_id || '')).filter(Boolean))
    );
    const roomIds = Array.from(new Set(rows.map((r) => String(r.room_id || '')).filter(Boolean)));

    const [profRes, roomRes] = await Promise.all([
      userIds.length > 0
        ? sb.from('profiles').select('id, display_name, email, avatar_url').in('id', userIds)
        : Promise.resolve({ data: [] }),
      roomIds.length > 0
        ? sb.from('study_rooms').select('id, name, created_by').in('id', roomIds)
        : Promise.resolve({ data: [] }),
    ]);

    const profMap = new Map<string, { name: string; avatarUrl: string | null }>();
    for (const p of ((profRes.data || []) as any[])) {
      profMap.set(String(p.id), {
        name: p.display_name || (p.email ? String(p.email).split('@')[0] : 'Student'),
        avatarUrl: p.avatar_url || null,
      });
    }
    const roomMap = new Map<string, { name: string; hostId: string }>();
    for (const rm of ((roomRes.data || []) as any[])) {
      roomMap.set(String(rm.id), {
        name: rm.name || 'Study Room',
        hostId: String(rm.created_by || ''),
      });
    }

    const mapped: RoomJoinRequest[] = rows.map((r) => {
      const reqUid = String(r.requester_id || r.user_id || '');
      const rid = String(r.room_id || '');
      const reqProf = profMap.get(reqUid);
      const rmInfo = roomMap.get(rid);
      const rawStatus = r.state || r.status || 'pending';
      return {
        id: String(r.id || `${rid}:${reqUid}`),
        roomId: rid,
        roomName: rmInfo?.name || 'Study Room',
        requesterId: reqUid,
        requesterName: reqProf?.name || 'Student',
        requesterAvatarUrl: reqProf?.avatarUrl || null,
        hostId: String(r.host_id || rmInfo?.hostId || ''),
        status: (rawStatus === 'accepted' || rawStatus === 'rejected' ? rawStatus : 'pending') as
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
  const hostId = room.hostId;
  const res = await adaptiveWrite('room_join_requests', 'insert', {
    room_id: room.id,
    requester_id: user.id,
    user_id: user.id,
    ...(hostId ? { host_id: hostId } : {}),
    state: 'pending',
    status: 'pending',
  });
  if (res.error) return { ok: false, error: res.error };
  return { ok: true };
}

export async function respondToJoinRequest(
  user: User,
  req: RoomJoinRequest,
  decision: 'accepted' | 'rejected'
): Promise<{ ok: boolean; error?: string }> {
  const res = await adaptiveWrite(
    'room_join_requests',
    'update',
    { state: decision, status: decision },
    { match: { id: req.id } }
  );
  if (res.error) return { ok: false, error: res.error };
  if (decision === 'accepted') {
    await adaptiveWrite('room_members', 'upsert', { room_id: req.roomId, user_id: req.requesterId, role: 'member' });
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
  if (!sb || !userId) return () => { };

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
    // Live schema columns: id, name, description, created_by, created_at
    const { data, error } = await sb
      .from('study_rooms')
      .insert({ name, created_by: user.id })
      .select('*')
      .single();
    if (error || !data) {
      if (error) console.warn('[Focuzzz] createStudyRoom fallback:', error.message);
      return { id: 'room-' + Date.now(), name, hostId: user.id, memberCount: 1, maxMembers: MAX_ROOM_MEMBERS };
    }
    try {
      await adaptiveWrite('room_members', 'upsert', { room_id: data.id, user_id: user.id, role: 'host' });
    } catch { }
    return {
      id: String(data.id),
      name: data.name || name,
      hostId: user.id,
      inviteCode: data.invite_code || undefined,
      memberCount: 1,
      maxMembers: MAX_ROOM_MEMBERS,
    };
  } catch {
    return { id: 'room-' + Date.now(), name, hostId: user.id, memberCount: 1, maxMembers: MAX_ROOM_MEMBERS };
  }
}

export async function resolveInviteRoom(user: User, rawCode: string): Promise<StudyRoom | null> {
  const code = extractInviteCode(rawCode);
  if (!code || code.length < 4) return null;
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    // 1. Strictly validate against real `room_invites` records
    const { data: inv } = await sb
      .from('room_invites')
      .select('room_id, code')
      .eq('code', code)
      .maybeSingle();
    if (inv?.room_id) {
      const { data: room } = await sb.from('study_rooms').select('*').eq('id', inv.room_id).maybeSingle();
      if (!room) return null;
      await adaptiveWrite('room_members', 'upsert', { room_id: inv.room_id, user_id: user.id, role: 'member' });
      return {
        id: String(inv.room_id),
        name: room.name || `Room #${code.slice(0, 8)}`,
        inviteCode: code,
        hostId: room.created_by ? String(room.created_by) : undefined,
        memberCount: Number(room.member_count ?? 1),
        maxMembers: MAX_ROOM_MEMBERS,
      };
    }

    // 2. Also allow joining directly by an exact existing `study_rooms.id` UUID
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code);
    if (isUuid) {
      const { data: room } = await sb.from('study_rooms').select('*').eq('id', code).maybeSingle();
      if (room) {
        await adaptiveWrite('room_members', 'upsert', { room_id: room.id, user_id: user.id, role: 'member' });
        return {
          id: String(room.id),
          name: room.name || 'Study Room',
          inviteCode: code,
          hostId: room.created_by ? String(room.created_by) : undefined,
          memberCount: Number(room.member_count ?? 1),
          maxMembers: MAX_ROOM_MEMBERS,
        };
      }
    }
  } catch (err) {
    console.warn('[Focuzzz] resolveInviteRoom error:', err);
  }
  // Never fabricate a fake room for an invalid invite code
  return null;
}

export async function loadRoomMessages180d(roomId: string): Promise<ChatMessage[]> {
  const sb = getSupabaseClient();
  if (!sb || roomId.startsWith('invite-') || roomId.startsWith('room-')) return [];
  try {
    const cutoff = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString();
    // Live schema columns: id, room_id, sender_id, body, created_at
    const { data, error } = await sb
      .from('room_messages')
      .select('id, room_id, sender_id, body, created_at')
      .eq('room_id', roomId)
      .gte('created_at', cutoff)
      .order('created_at', { ascending: true })
      .limit(100);
    if (error || !data) return [];
    const senderIds = Array.from(new Set((data as any[]).map((m) => m.sender_id).filter(Boolean).map(String)));
    const profMap = new Map<string, string>();
    if (senderIds.length > 0) {
      const { data: profs } = await sb.from('profiles').select('id, display_name').in('id', senderIds);
      for (const p of (profs || []) as any[]) {
        profMap.set(String(p.id), p.display_name || 'Member');
      }
    }
    return (data as any[]).map((m) => {
      const d = new Date(m.created_at || Date.now());
      const sid = String(m.sender_id || '');
      return {
        id: String(m.id),
        userId: sid || undefined,
        senderName: profMap.get(sid) || 'Member',
        senderAvatarUrl: null,
        senderAvatarIdx: 0,
        time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        text: m.body || m.content || m.message || '',
      };
    });
  } catch {
    return [];
  }
}

export async function persistRoomMessage(user: User, roomId: string, content: string): Promise<void> {
  if (roomId.startsWith('invite-') || roomId.startsWith('room-')) return;
  await adaptiveWrite('room_messages', 'insert', {
    room_id: roomId,
    sender_id: user.id,
    body: content,
  });
}

export interface FriendSearchResult {
  userId: string;
  name: string;
  handle: string;
  email?: string;
  avatarUrl?: string | null;
  avatarIdx: number;
}

export interface FriendLivePresence {
  userId: string;
  name: string;
  avatarUrl?: string | null;
  status: 'studying' | 'online' | 'break';
  roomId?: string | null;
  roomName?: string | null;
  taskTitle?: string;
  startedAt?: number;
}

/** 6. Real `friendships` (`user_low_id`, `user_high_id`, `requested_by`, `state`) joined with `profiles` */
export async function loadRealFriends(user: User): Promise<FriendItem[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('friendships')
      .select('*')
      .or(`user_low_id.eq.${user.id},user_high_id.eq.${user.id}`)
      .limit(100);
    if (error || !data || data.length === 0) return [];

    const activeRows = (data as any[]).filter((f) => {
      const st = f.state || f.status || 'pending';
      return st !== 'declined' && st !== 'rejected' && st !== 'blocked';
    });
    if (activeRows.length === 0) return [];

    const otherIds = Array.from(
      new Set(
        activeRows
          .map((f: any) => String(f.user_low_id === user.id ? f.user_high_id : f.user_low_id))
          .filter((id) => id && id !== user.id)
      )
    );
    if (otherIds.length === 0) return [];

    const { data: profs } = await sb
      .from('profiles')
      .select('id, display_name, email, avatar_url, last_seen_at')
      .in('id', otherIds);
    const profMap = new Map<string, any>();
    for (const p of (profs || []) as any[]) {
      profMap.set(String(p.id), p);
    }

    const nowMs = Date.now();
    const list: FriendItem[] = [];
    for (const row of activeRows) {
      const peerId = String(row.user_low_id === user.id ? row.user_high_id : row.user_low_id);
      if (!peerId || peerId === user.id) continue;
      const p = profMap.get(peerId) || {};
      const st = row.state || row.status || 'pending';
      const friendshipStatus: FriendItem['friendshipStatus'] =
        st === 'accepted'
          ? 'accepted'
          : row.requested_by === user.id
            ? 'pending_outgoing'
            : 'pending_incoming';
      const lastSeenMs = p.last_seen_at ? new Date(p.last_seen_at).getTime() : 0;
      const recentlyOnline = lastSeenMs > 0 && nowMs - lastSeenMs < 5 * 60_000;

      list.push({
        id: String(row.id || peerId),
        friendshipId: row.id ? String(row.id) : undefined,
        userId: peerId,
        name: p.display_name || (p.email ? String(p.email).split('@')[0] : 'Focuzzz Peer'),
        handle: p.email || '',
        email: p.email || undefined,
        friendshipStatus,
        status: recentlyOnline ? 'online' : 'offline',
        sec: 0,
        avatarUrl: p.avatar_url || null,
        avatarIdx: 0,
        lastSeenAt: p.last_seen_at || undefined,
      });
    }

    const order: Record<FriendItem['friendshipStatus'], number> = {
      pending_incoming: 0,
      accepted: 1,
      pending_outgoing: 2,
    };
    return list.sort((a, b) => order[a.friendshipStatus] - order[b.friendshipStatus]);
  } catch {
    return [];
  }
}

export async function searchProfilesForFriend(user: User, query: string): Promise<FriendSearchResult[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const clean = query.replace(/^@/, '').replace(/[,()]/g, '').trim();
  if (clean.length < 2) return [];
  const like = `%${clean}%`;

  try {
    const res = await sb
      .from('profiles')
      .select('id, display_name, email, avatar_url')
      .or(`email.ilike.${like},display_name.ilike.${like}`)
      .limit(8);
    if (res.error || !res.data) return [];
    return (res.data as any[])
      .filter((p) => String(p.id) !== user.id)
      .map((p) => ({
        userId: String(p.id),
        name: p.display_name || (p.email ? String(p.email).split('@')[0] : 'Focuzzz Peer'),
        handle: p.email || '',
        email: p.email || undefined,
        avatarUrl: p.avatar_url || null,
        avatarIdx: 0,
      }));
  } catch {
    return [];
  }
}

export async function addFriendByHandle(
  user: User,
  query: string,
  opts?: { targetUserId?: string }
): Promise<{ ok: boolean; autoAccepted?: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase not configured' };

  try {
    let targetId = opts?.targetUserId?.trim() || '';
    if (!targetId) {
      const clean = query.replace(/^@/, '').replace(/[,()]/g, '').trim();
      if (!clean) return { ok: false, error: 'Enter an email or name' };

      const foundRes = await sb
        .from('profiles')
        .select('id')
        .or(`email.ilike.${clean},display_name.ilike.${clean}`)
        .limit(1)
        .maybeSingle();

      if (foundRes.error) return { ok: false, error: foundRes.error.message };
      if (!foundRes.data?.id) return { ok: false, error: 'User not found in Focuzzz' };
      targetId = String(foundRes.data.id);
    }

    if (targetId === user.id) {
      return { ok: false, error: 'You cannot add yourself as a friend' };
    }

    // Canonical pair ordering (`user_low_id < user_high_id`) matching Pathly `public.friendships`
    const [lowId, highId] = user.id < targetId ? [user.id, targetId] : [targetId, user.id];

    const { data: existing } = await sb
      .from('friendships')
      .select('id, user_low_id, user_high_id, requested_by, state')
      .eq('user_low_id', lowId)
      .eq('user_high_id', highId)
      .limit(1)
      .maybeSingle();

    if (existing) {
      if (existing.state === 'accepted') {
        return { ok: false, error: 'Already friends!' };
      }
      if (existing.requested_by !== user.id && existing.state === 'pending') {
        const { error: updErr } = await sb
          .from('friendships')
          .update({ state: 'accepted', accepted_at: new Date().toISOString() })
          .eq('id', existing.id);
        if (updErr) return { ok: false, error: updErr.message };
        return { ok: true, autoAccepted: true };
      }
      return { ok: false, error: 'Friend request already sent' };
    }

    const { error: insErr } = await sb.from('friendships').insert({
      user_low_id: lowId,
      user_high_id: highId,
      requested_by: user.id,
      state: 'pending',
    });
    if (insErr) return { ok: false, error: insErr.message };
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Could not send request' };
  }
}

export async function respondToFriendRequest(
  user: User,
  friendshipId: string,
  action: 'accept' | 'decline'
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb || !friendshipId) return { ok: false, error: 'Invalid request' };
  try {
    if (action === 'accept') {
      const { error } = await sb
        .from('friendships')
        .update({ state: 'accepted', accepted_at: new Date().toISOString() })
        .eq('id', friendshipId)
        .or(`user_low_id.eq.${user.id},user_high_id.eq.${user.id}`);
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    }
    const { error } = await sb
      .from('friendships')
      .delete()
      .eq('id', friendshipId)
      .or(`user_low_id.eq.${user.id},user_high_id.eq.${user.id}`);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Action failed' };
  }
}

export async function removeFriend(
  user: User,
  friendshipId: string
): Promise<{ ok: boolean; error?: string }> {
  return respondToFriendRequest(user, friendshipId, 'decline');
}

export function subscribeFriendshipsChanges(
  userId: string,
  onChange: () => void
): () => void {
  const sb = getSupabaseClient();
  if (!sb || !userId) return () => {};
  const ch = sb
    .channel(`focuzzz-friendships-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'friendships', filter: `user_low_id=eq.${userId}` },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'friendships', filter: `user_high_id=eq.${userId}` },
      () => onChange()
    )
    .subscribe();

  return () => {
    sb.removeChannel(ch);
  };
}

export function subscribeGlobalFriendsPresence(
  userId: string,
  initialPayload: FriendLivePresence,
  onSync: (presenceMap: Record<string, FriendLivePresence>) => void
): { updatePresence: (next: FriendLivePresence) => void; unsubscribe: () => void } {
  const sb = getSupabaseClient();
  if (!sb || !userId) {
    return { updatePresence: () => {}, unsubscribe: () => {} };
  }

  let latestPayload = initialPayload;
  const ch: RealtimeChannel = sb.channel('focuzzz-friends-live', {
    config: { presence: { key: userId } },
  });

  const emitMap = () => {
    const state = ch.presenceState<FriendLivePresence>();
    const map: Record<string, FriendLivePresence> = {};
    for (const [key, list] of Object.entries(state)) {
      if (!list || list.length === 0) continue;
      // Prefer an active 'studying' entry if user has multiple tabs/devices open
      const studying = list.find((p) => p.status === 'studying');
      const entry = studying || list[0];
      map[entry.userId || key] = entry;
    }
    onSync(map);
  };

  ch.on('presence', { event: 'sync' }, emitMap)
    .on('presence', { event: 'join' }, emitMap)
    .on('presence', { event: 'leave' }, emitMap)
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        try {
          await ch.track(latestPayload);
        } catch {
          // ignore
        }
      }
    });

  return {
    updatePresence: (next: FriendLivePresence) => {
      latestPayload = next;
      ch.track(next).catch(() => {});
    },
    unsubscribe: () => {
      sb.removeChannel(ch);
    },
  };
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
      author: String(r.author_name || r.author || 'Focuzzz Community').replace(/Pathly/gi, 'Focuzzz'),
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
  if (!sb || !userId) return () => { };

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
