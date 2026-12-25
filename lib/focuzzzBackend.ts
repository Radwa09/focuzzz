import { RealtimeChannel, User } from '@supabase/supabase-js';
import { loadStore, saveStore } from './storage';
import { authRedirect, SUPABASE_KEY, SUPABASE_URL, getSupabaseClient } from './supabase';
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
    if (Object.keys(payload).length === 0) return { error: 'Unsupported columns' };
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
      res = await q.select('id').single();
    }

    if (!res.error) return { error: null };
    const code = res.error.code || '';
    const msg = res.error.message || '';
    if (code === '42501') return { error: msg }; // RLS violation, don't retry
    if (code === 'PGRST204' || code === '42703' || msg.includes('schema cache') || msg.includes('does not exist')) {
      const badCol = extractMissingColumn(msg);
      if (badCol && !['id', 'user_id', 'title', 'body', 'room_id', 'sender_id'].includes(badCol) && badCol in payload) {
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
      return code?.trim() || '';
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
      emailRedirectTo: authRedirect(),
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
      emailRedirectTo: authRedirect(),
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
  const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirect() });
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
  const redirectTo = authRedirect();
  const native = redirectTo.startsWith('app.focuzzz.mobile:');
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google', options: { redirectTo, skipBrowserRedirect: native },
  });
  if (native && data.url) window.open(data.url, '_system');
  return { error: error?.message ?? null };
}

export async function signOutUser() {
  const sb = getSupabaseClient();
  if (!sb) return;
  const { error } = await sb.auth.signOut({ scope: 'local' });
  return error;
}

// Auth deletion must be atomic on the server. Never report success after partial table deletes.
export async function deleteUserAccountData(user: User): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase unavailable' };
  const { data, error } = await sb.rpc('delete_my_focuzzz_account', { expected_user: user.id });
  if (error || data !== true) return { ok: false, error: 'Account deletion unavailable. Please contact support.' };
  await signOutUser();
  const store = window.localStorage;
  for (const key of Object.keys(store)) {
    if (key.startsWith('fz_pwa_') && key.endsWith('_' + user.id)) store.removeItem(key);
  }
  return { ok: true, error: null };
}

/**
 * 1. Real User Profile & Permanent Avatar Persistence
 * Priority: profiles.avatar_url (custom DB photo) -> user_metadata.custom_avatar_url -> user_metadata.avatar_url -> Google OAuth picture
 */
export async function loadUserProfile(user: User): Promise<UserProfile> {
  const meta = user.user_metadata || {};
  const metaPhoto = meta.custom_avatar_url || meta.avatar_url || meta.picture || null;
  const fallback: UserProfile = {
    id: user.id,
    email: user.email || '',
    displayName:
      meta.full_name ||
      meta.display_name ||
      meta.name ||
      (user.email?.split('@')[0] || 'Student'),
    username: meta.username || user.email?.split('@')[0],
    avatarUrl: metaPhoto,
    avatarIdx: typeof meta.avatar_idx === 'number' ? meta.avatar_idx : 0,
    dailyGoalMinutes: loadStore(`daily_goal_${user.id}`, Number(meta.daily_goal_minutes) || DEFAULT_DAILY_GOAL_MINUTES),
    isAdmin: false,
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
    const { data: preferences } = await sb.from('user_preferences')
      .select('daily_goal_seconds').eq('user_id', user.id).maybeSingle();
    const savedLocalGoal = loadStore<number | null>(`daily_goal_${user.id}`, null);
    const metaGoal = Number(meta.daily_goal_minutes) || 0;
    const pendingGoal = queue(user.id).find(w => w.kind === 'goal');
    const resolvedGoal = pendingGoal?.kind === 'goal' ? pendingGoal.minutes :
      Math.round(Number(preferences?.daily_goal_seconds) / 60) || Number(data.daily_goal_minutes) || metaGoal || savedLocalGoal || DEFAULT_DAILY_GOAL_MINUTES;
    saveStore(`daily_goal_${user.id}`, resolvedGoal);
    return {
      id: user.id,
      email: data.email || user.email || '',
      displayName: data.display_name || data.full_name || data.username || fallback.displayName,
      username: data.username || fallback.username,
      avatarUrl: data.avatar_url || data.avatar || data.photo_url || fallback.avatarUrl,
      avatarIdx: typeof data.avatar_idx === 'number' ? data.avatar_idx : fallback.avatarIdx,
      dailyGoalMinutes: resolvedGoal,
      isAdmin: data.is_admin === true,
      createdAt: data.created_at || user.created_at,
      lastSeenAt: data.last_seen_at || new Date().toISOString(),
    };
  } catch (err) {
    console.warn('[Focuzzz] loadUserProfile exception:', err);
    return fallback;
  }
}

/** Create a missing profile without assigning roles from the client. */
export async function ensureUserProfileSynced(
  user: User,
  displayName?: string,
  avatarUrl?: string | null
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  const meta = user.user_metadata || {};
  const name =
    displayName ||
    meta.full_name ||
    meta.display_name ||
    meta.name ||
    (user.email?.split('@')[0] || 'Student');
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
    // The shared project stores compressed avatars on profiles, not in a public bucket.
    const { dataUrl: finalUrl } = await compressAvatarImage(file);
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

  // Never put base64 images into Auth metadata. It is copied into every access token.
  const { error } = await sb.from('profiles').update({ avatar_url: avatarUrl })
    .eq('id', user.id).select('id').single();
  if (error) return { error: error.message };
  const { error: authError } = await sb.auth.updateUser({
    data: { avatar_idx: avatarIdx, custom_avatar_url: null, avatar_url: null },
  });
  return { error: authError?.message || null };
}

export async function updateUserDailyGoal(user: User | null, minutes: number): Promise<void> {
  const clamped = Math.max(5, Math.min(480, Math.round(minutes)));
  saveStore(user ? `daily_goal_${user.id}` : 'guest_daily_goal', clamped);
  if (!user) return;
  await enqueue(user, { kind: 'goal', id: 'daily', minutes: clamped });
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
      .select('*,focus_intervals(started_at,ended_at)')
      .eq('user_id', user.id)
      .not('ended_at', 'is', null)
      .order('ended_at', { ascending: false })
      .limit(300);
    if (error) {
      console.warn('[Focuzzz] study_sessions select error:', error.message);
      return loadStore(`sessions_${user.id}`, local);
    }
    const remote: FocusSessionRecord[] = (data || []).filter(row => !row.state || row.state === 'completed').map((row: any) => {
      const startedMs = row.started_at ? new Date(row.started_at).getTime() : 0;
      const endedIso = row.ended_at || row.completed_at || row.created_at || new Date().toISOString();
      const endedMs = new Date(endedIso).getTime();
      const derivedSec =
        startedMs && endedMs > startedMs ? Math.max(0, Math.round((endedMs - startedMs) / 1000)) : 0;
      const focused = row.focus_intervals?.reduce((sum: number, interval: any) =>
        sum + Math.max(0, Date.parse(interval.ended_at) - Date.parse(interval.started_at)), 0);
      const sec = focused > 0 ? Math.round(focused / 1000)
        : Number(row.duration_seconds || row.duration_minutes * 60 || derivedSec);
      const min = Math.floor(sec / 60);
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
    // Older builds used a different local id. Reconcile those entries only by time and duration.
    const signatures = new Set(remote.map(sessionSignature));
    for (const row of loadStore(`sessions_${user.id}`, local)) {
      if (!isUuid(row.id) && signatures.has(sessionSignature(row))) continue;
      map.set(row.id, row);
    }
    for (const row of remote) map.set(row.id, row);
    const merged = Array.from(map.values()).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    saveStore(`sessions_${user.id}`, merged);
    return merged;
  } catch (err) {
    console.warn('[Focuzzz] loadStudySessions exception:', err);
    return local;
  }
}

const isUuid = (value?: string) => !!value && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const sessionSignature = (s: FocusSessionRecord) => Date.parse(s.completedAt) + '|' + s.durationSeconds;

export async function recordStudySession(user: User | null, record: FocusSessionRecord) {
  const key = user ? `sessions_${user.id}` : 'guest_sessions';
  const normalized = { ...record, id: isUuid(record.id) ? record.id : crypto.randomUUID() };
  const sessions = [normalized, ...loadStore<FocusSessionRecord[]>(key, []).filter(s => s.id !== normalized.id)];
  saveStore(key, sessions);
  if (!user) return { sessions, dbError: null };
  const dbError = await enqueue(user, { kind: 'session', id: normalized.id, record: normalized });
  return { sessions: loadStore(key, sessions), dbError };
}

/** Migrates local Guest focus sessions/streak & daily goal into the newly signed-in user's Supabase account */
export async function migrateGuestSessionsToUser(
  user: User,
  existingUserSessions: FocusSessionRecord[]
): Promise<{ sessions: FocusSessionRecord[]; migratedCount: number }> {
  const guestSessions = loadStore<FocusSessionRecord[]>('guest_sessions', []);
  const guestGoal = loadStore<number | null>('guest_daily_goal', null);
  if (guestGoal && guestGoal !== DEFAULT_DAILY_GOAL_MINUTES) {
    void updateUserDailyGoal(user, guestGoal);
    saveStore('guest_daily_goal', null);
  }
  if (guestSessions.length === 0) return { sessions: existingUserSessions, migratedCount: 0 };

  const existingKeys = new Set(existingUserSessions.map(sessionSignature));
  const toMigrate = guestSessions.filter(
    (gs) => !isBreakSession(gs) && gs.durationSeconds >= 60 && !existingKeys.has(sessionSignature(gs))
  );

  let merged = [...existingUserSessions];
  for (const gs of toMigrate) {
    void recordStudySession(user, { ...gs, sessionType: 'focus' });
    merged = loadStore(`sessions_${user.id}`, merged);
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

type Write =
  | { kind: 'session'; id: string; record: FocusSessionRecord }
  | { kind: 'task'; id: string; task: TaskItem | null; updatedAt: string }
  | { kind: 'goal'; id: 'daily'; minutes: number }
  | { kind: 'progress'; id: string; enrolled: boolean };
type Pending = Write & { version: string };
const queueKey = (uid: string) => `outbox_${uid}`;
const queue = (uid: string) => loadStore<Pending[]>(queueKey(uid), []);
const running = new Map<string, Promise<string | null>>();
const revisions = new Map<string, number>();

function storeQueue(uid: string, items: Pending[]) {
  revisions.set(uid, (revisions.get(uid) || 0) + 1);
  saveStore(queueKey(uid), items);
  window.dispatchEvent(new Event('focuzzz-sync'));
}

export function pendingCount(uid: string) {
  return queue(uid).length;
}

function enqueue(user: User, write: Write) {
  const rest = queue(user.id).filter(w => w.kind !== write.kind || w.id !== write.id);
  storeQueue(user.id, [...rest, { ...write, version: crypto.randomUUID() }]);
  return flushPending(user);
}

async function push(user: User, item: Pending) {
  const sb = getSupabaseClient();
  if (!sb) return 'Offline';
  if (item.kind === 'task') {
    const { error } = await sb.rpc('mobile_save_task', {
      p_id: item.id, p_task: item.task || null, p_user: user.id,
    });
    return error?.message || null;
  }
  if (item.kind === 'session') {
    const record = item.record;
    if (record.sessionType === 'break') return null;
    const { error } = await sb.rpc('mobile_record_focus', {
      p_user: user.id, p_id: record.id, p_seconds: record.durationSeconds,
      p_ended_at: record.completedAt, p_title: record.title,
      p_task_id: isUuid(record.taskId) ? record.taskId : null,
    });
    return error?.message || null;
  }
  if (item.kind === 'goal') {
    const { error } = await sb.rpc('update_daily_goal', { p_goal_seconds: Math.min(item.minutes, 480) * 60 });
    if (!error) saveStore(`daily_goal_${user.id}`, item.minutes);
    return error?.message || null;
  }
  const { error } = await sb.from('course_progress').upsert({
    user_id: user.id, course_id: item.id, enrolled: item.enrolled, updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id,course_id' });
  return error?.message || null;
}

// Serialize writes per account. A late response must never acknowledge a newer edit.
export function flushPending(user: User): Promise<string | null> {
  const uid = user.id;
  const active = running.get(uid);
  if (active) return active;
  const drain = async () => {
    const attempted = new Set<string>();
    let failure: string | null = null;
    let focusChanged = false;
    while (true) {
      const item = queue(uid).find(w => !attempted.has(w.version));
      if (!item) break;
      if (!navigator.onLine) return 'Offline';
      attempted.add(item.version);
      const error = await push(user, item).catch(() => 'Offline');
      if (error) {
        failure = error;
        continue;
      }
      if (item.kind === 'session' && item.record.sessionType !== 'break') focusChanged = true;
      storeQueue(uid, queue(uid).filter(w => w.version !== item.version));
    }
    if (focusChanged) {
      const stats = computeFocusStats(loadStore(`sessions_${uid}`, []));
      void adaptiveWrite('profiles', 'update', {
        total_focus_minutes: stats.totalFocusMinutes, current_streak: stats.streakDays,
        longest_streak: stats.longestStreak,
      }, { match: { id: uid } });
    }
    return failure;
  };
  const pending = Promise.resolve().then(drain).finally(() => running.delete(uid));
  running.set(uid, pending);
  return pending;
}

export async function loadTasks(user: User | null): Promise<TaskItem[]> {
  if (!user) return loadStore<TaskItem[]>('guest_tasks', []);
  const metaMap = loadTaskMetaMap(user.id);
  const localFallback = loadStore<TaskItem[]>(`tasks_${user.id}`, []);
  const legacy = loadStore<string[]>(`pending_tasks_${user.id}`, []);
  if (legacy.length) {
    for (const t of localFallback) {
      if (legacy.includes(t.id) && isUuid(t.id)) {
        void enqueue(user, { kind: 'task', id: t.id, task: t, updatedAt: new Date().toISOString() });
      }
    }
    saveStore(`pending_tasks_${user.id}`, []);
  }
  const revision = revisions.get(user.id);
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
      return loadStore(`tasks_${user.id}`, localFallback);
    }
    if (revision !== revisions.get(user.id)) return loadStore(`tasks_${user.id}`, localFallback);
    const remote: TaskItem[] = (data || []).filter(r => !r.archived_at).map((r: any) => {
      const id = String(r.id);
      const extra = metaMap[id];
      const isDone = r.state ? r.state === 'completed' :
        Boolean(r.completed_at || r.completed || r.is_completed);
      return {
        id,
        title: r.title || '',
        tag: (r.tag === 'build' || r.tag === 'review' || r.tag === 'study' ? r.tag : extra?.tag) || 'study',
        min: Number(r.estimate_seconds ? r.estimate_seconds / 60 : r.target_minutes ?? extra?.min ?? 25),
        done: isDone,
        skill: 'skill' in r ? r.skill || undefined : extra?.skill,
        lessonId: 'lesson_id' in r ? r.lesson_id || undefined : extra?.lessonId,
        ytUrl: 'youtube_url' in r ? r.youtube_url || undefined : extra?.ytUrl,
      };
    });

    const changed = new Set(queue(user.id).filter(w => w.kind === 'task').map(w => w.id));
    const merged = [
      ...localFallback.filter(t => changed.has(t.id)),
      ...remote.filter(t => !changed.has(t.id)),
    ];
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

  return { error: await enqueue(user, { kind: 'task', id: task.id, task, updatedAt: new Date().toISOString() }) };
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

  return { error: await enqueue(user, { kind: 'task', id: taskId, task: null, updatedAt: new Date().toISOString() }) };
}

/** Migrates any tasks created in Guest Mode to the newly signed-in user's account once, then clears guest_tasks */
export async function migrateGuestTasksToUser(user: User, existingUserTasks: TaskItem[]): Promise<TaskItem[]> {
  const guestTasks = loadStore<TaskItem[]>('guest_tasks', []);
  if (guestTasks.length === 0) return existingUserTasks;

  let merged = [...existingUserTasks];
  for (const gt of guestTasks) {
    if (merged.some(t => t.id === gt.id)) continue;
    const migrated = { ...gt, id: isUuid(gt.id) ? gt.id : crypto.randomUUID() };
    merged = [migrated, ...merged];
    void saveTaskItem(user, migrated, merged);
  }

  saveStore('guest_tasks', []);
  return merged;
}

/** 5. Real Pathly `study_rooms`, `room_invites`, `room_members`, `room_messages` (180-day filter) */
interface DirectoryRoom {
  id: string;
  name: string;
  capacity: number;
  members: number;
  state: 'available' | 'member' | 'pending' | 'approved' | 'declined';
  rules?: string;
  version?: number;
}

export async function loadRoomJoinRequests(user: User) {
  const sb = getSupabaseClient();
  const rooms: StudyRoom[] = [];
  const outgoing: RoomJoinRequest[] = [];
  const incoming: RoomJoinRequest[] = [];
  if (!sb) return { rooms, incoming, outgoing, ok: false };
  const [directory, requests] = await Promise.all([
    sb.rpc('room_directory'), sb.rpc('mobile_room_requests'),
  ]);
  if (!Array.isArray(directory.data)) return { rooms, incoming, outgoing, ok: false };
  if (Array.isArray(requests.data)) incoming.push(...requests.data);
  for (const r of directory.data as DirectoryRoom[]) {
    rooms.push({ id: r.id, name: r.name, memberCount: r.members, maxMembers: r.capacity,
      requiresApproval: r.state !== 'member', rules: r.rules, rulesVersion: r.version });
    if (r.state === 'approved' || r.state === 'pending') {
      outgoing.push({ id: r.id, roomId: r.id, roomName: r.name, requesterId: user.id,
        hostId: '', createdAt: '', status: r.state === 'approved' ? 'accepted' : 'pending' });
    }
  }
  return { rooms, incoming, outgoing, ok: true };
}

export async function joinRoomMembership(room: StudyRoom) {
  const sb = getSupabaseClient();
  if (!sb) return false;
  if (room.rulesVersion != null) {
    const { data, error } = await sb.rpc('room_application', {
      p_room: room.id, p_action: 'finish', p_version: room.rulesVersion,
    });
    if (!error && data === 'ok') return true;
  }
  const { data } = await sb.rpc('is_room_member', { p_room: room.id });
  return data === true;
}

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
      .eq('status', 'active')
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

    return userIds.map((uid) => {
      const p = profMap.get(uid);
      return {
        id: uid,
        userId: uid,
        name: p?.display_name || p?.full_name || p?.username || 'Student',
        sec: 0,
        active: false,
        mood: 'break',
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
async function roomAction(id: string, action: string, target?: string) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Offline' };
  const { data, error } = await sb.rpc('room_application', {
    p_room: id, p_action: action, p_target: target || null,
  });
  return { ok: !error && data === 'ok', error: error?.message || (data === 'ok' ? null : data) };
}

export function sendRoomJoinRequest(user: User, room: StudyRoom) {
  return roomAction(room.id, 'request');
}

export function respondToJoinRequest(user: User, req: RoomJoinRequest, decision: 'accepted' | 'rejected') {
  return roomAction(req.roomId, decision === 'accepted' ? 'accept' : 'decline', req.requesterId);
}

export async function createStudyRoom(user: User, name: string): Promise<StudyRoom | null> {
  const sb = getSupabaseClient();
  if (!sb || !name.trim()) return null;
  const { data, error } = await sb.rpc('create_study_room', { p_name: name.trim() });
  if (error || !data?.roomId) return null;
  return { id: data.roomId, name: data.room?.name || name.trim(), hostId: user.id,
    memberCount: 1, maxMembers: data.room?.capacity || MAX_ROOM_MEMBERS };
}

export async function resolveInviteRoom(user: User, rawCode: string, lang: 'ar' | 'en'): Promise<StudyRoom | null> {
  const sb = getSupabaseClient();
  const code = extractInviteCode(rawCode);
  if (!sb || !code) return null;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  const token = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
  const { data: room } = await sb.rpc('preview_room_invite', { p_token_hash: token });
  if (!room?.roomId) return null;
  if (!room.alreadyMember) {
    const question = lang === 'ar' ? 'موافق تنضم لغرفة ' : 'Join ';
    if (!window.confirm(question + room.name + '?\n\n' + (room.rulesText || ''))) return null;
    const { data, error } = await sb.rpc('join_room_by_invite', {
      p_token_hash: token, p_accepted_rules_version: room.rulesVersion,
    });
    if (error || !data?.roomId) return null;
  }
  return { id: room.roomId, name: room.name, memberCount: room.activeMemberCount + (room.alreadyMember ? 0 : 1),
    maxMembers: room.capacity };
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
      .is('deleted_at', null)
      .gte('created_at', cutoff)
      .order('created_at', { ascending: false })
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
    return (data as any[]).reverse().map((m) => {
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

export async function persistRoomMessage(user: User, roomId: string, content: string) {
  const sb = getSupabaseClient();
  if (!sb || !content.trim()) return null;
  const { data, error } = await sb.rpc('post_room_message', { p_room: roomId, p_body: content.trim() });
  return error || !data?.id ? null : String(data.id);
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
      return st === 'accepted' || st === 'pending';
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
          .eq('id', existing.id).eq('state', 'pending').neq('requested_by', user.id).select('id').single();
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
        .eq('id', friendshipId).eq('state', 'pending').neq('requested_by', user.id)
        .or(`user_low_id.eq.${user.id},user_high_id.eq.${user.id}`).select('id').single();
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    }
    const { error } = await sb
      .from('friendships')
      .delete()
      .eq('id', friendshipId)
      .or(`user_low_id.eq.${user.id},user_high_id.eq.${user.id}`).select('id').single();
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
  const pub = loadStore<CommunityCourse[]>('public_courses_shared', []).filter(c => c.isPublic).map(c => ({ ...c, enrolled: false }));
  const map = new Map<string, CommunityCourse>();
  for (const c of [...pub, ...own]) map.set(c.id, c);
  return Array.from(map.values());
}

export function saveCommunityCourses(user: User | null, list: CommunityCourse[]): void {
  saveStore(user ? `courses_${user.id}` : 'guest_courses', list);
  const pubOnly = list.filter((c) => c.isPublic).map(c => ({ ...c, enrolled: false }));
  saveStore('public_courses_shared', pubOnly);
}

export async function loadSyncedCourses(user: User | null): Promise<CommunityCourse[]> {
  const local = loadCommunityCourses(user);
  const revision = user && revisions.get(user.id);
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

    if (cErr || !courseRows) return loadCommunityCourses(user);

    if (user && revisions.get(user.id) !== revision) return loadCommunityCourses(user);
    const enrollment = new Map<string, boolean>();
    if (!user || progRes.error) {
      for (const course of local) enrollment.set(course.id, course.enrolled);
    }
    for (const row of progRes.data || []) enrollment.set(String(row.course_id), !!row.enrolled);
    if (user) {
      for (const w of queue(user.id)) if (w.kind === 'progress') enrollment.set(w.id, w.enrolled);
    }

    const remote: CommunityCourse[] = (courseRows as any[]).map((r) => ({
      id: String(r.id),
      title: r.title || 'Course',
      desc: r.description || r.desc || '',
      cat: r.category || r.cat || 'Study',
      author: String(r.author_name || r.author || 'Focuzzz Community').replace(/Pathly/gi, 'Focuzzz'),
      isPublic: r.is_public !== false,
      enrolled: enrollment.get(String(r.id)) ?? Boolean(user && r.user_id === user.id),
      dur: r.duration || r.dur || 'YouTube',
      url: r.youtube_url || r.url || '',
      videoId: r.video_id || '',
      res: r.resource_url || r.res || undefined,
    }));

    saveCommunityCourses(user, remote);
    return remote;
  } catch (err) {
    console.warn('[Focuzzz] loadSyncedCourses fallback:', err);
    return local;
  }
}

export async function publishSyncedCourse(user: User | null, course: CommunityCourse): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb || !user) return false;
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
  return !error;
}

export async function syncCourseProgress(user: User | null, courseId: string, enrolled: boolean): Promise<void> {
  if (!user) return;
  await enqueue(user, { kind: 'progress', id: courseId, enrolled });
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
    onChatBroadcast: () => void;
    onWarmthBroadcast: (fromName: string, toName: string) => void;
    onCapacityExceeded?: () => void;
  }
): {
  channel: RealtimeChannel | null;
  updatePresence: (patch: Partial<RoomPresencePayload>) => void;
  broadcastChat: () => void;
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
    .on('broadcast', { event: 'room_chat' }, () => {
      callbacks.onChatBroadcast();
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
    broadcastChat: () => {
      channel.send({ type: 'broadcast', event: 'room_chat', payload: {} }).catch(() => { });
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
