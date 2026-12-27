'use client';

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { TimerMode } from '@/types/focuzzz';
import { hideNativeTimerNotification, showNativeTimerNotification } from '@/lib/focusBlocker';

const TIMER_STORAGE_KEY = 'focuzzz_active_timer_v2';
export const FOCUZZZ_CHANNEL_ID = 'focuzzz-timer-alerts';
export const FOCUZZZ_ONGOING_CHANNEL_ID = 'focuzzz-timer-ongoing';
const COMPLETION_NOTIF_ID = 1001;
const REMINDER_NOTIF_ID = 1002;
const TEST_NOTIF_ID = 1003;
const ONGOING_NOTIF_ID = 1004;
const FRIEND_NOTIF_ID_BASE = 2100;
const SMALL_ICON_NAME = 'ic_stat_focuzzz';
let activeNotifAccentColor = '#7C3AED';

export function setNotificationAccentColor(hex: string): void {
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
    activeNotifAccentColor = hex;
  }
}

let channelCreated = false;

export type NotifPermState = 'granted' | 'denied' | 'prompt';

/**
 * Create (and repair if needed) the high-importance Android notification channel `focuzzz-timer`
 * so Android 8+ displays heads-up notifications with the OS default notification sound & vibration.
 */
export async function ensureNotificationChannel(): Promise<void> {
  if (typeof window === 'undefined' || !Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android' || channelCreated) return;
  try {
    // Repair any older channel that pointed to a non-existent res/raw/default URI
    try {
      const existing = await LocalNotifications.listChannels();
      const ch = existing.channels?.find((c) => c.id === FOCUZZZ_CHANNEL_ID);
      if (ch && typeof ch.sound === 'string' && ch.sound.includes('/raw/default')) {
        await LocalNotifications.deleteChannel({ id: FOCUZZZ_CHANNEL_ID });
      }
    } catch {
      // Ignore listChannels errors
    }

    await LocalNotifications.createChannel({
      id: FOCUZZZ_CHANNEL_ID,
      name: 'Focuzzz Timer Alerts',
      description: 'Session completion alarms and focus reminders (sound & vibration)',
      importance: 5,
      visibility: 0,
      vibration: true,
      lights: true,
      lightColor: '#7C3AED',
    });

    await LocalNotifications.createChannel({
      id: FOCUZZZ_ONGOING_CHANNEL_ID,
      name: 'Focuzzz Active Timer',
      description: 'Silent live countdown / count-up timer in the notification shade',
      importance: 2,
      visibility: 0,
      vibration: false,
      lights: false,
    });
    channelCreated = true;
  } catch {
    // Channel may already exist or platform doesn't support channels
  }
}

export async function getNotificationPermissionStatus(): Promise<NotifPermState> {
  if (typeof window === 'undefined') return 'prompt';
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      if (res.display === 'granted') return (await LocalNotifications.areEnabled()).value ? 'granted' : 'denied';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'prompt';
    }
  }
  if (!('Notification' in window)) return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export interface PersistedTimerState {
  sessionId?: string;
  ownerId?: string | null;
  mode: TimerMode;
  sessionType?: 'focus' | 'break';
  run: boolean;
  stopped: boolean;
  startTime: number | null; // Absolute timestamp (Date.now()) when current running segment started
  pausedElapsedMs: number; // Accumulated elapsed milliseconds before current running segment
  targetDurationMs: number | null; // Target ms for countdown modes (null for count-up)
  activeTaskId: string | null;
  activeSkill: string | null;
  interruptions: number;
  wasInterrupted: boolean;
}

export interface TimerSnapshot {
  elapsedSec: number;
  remSec: number;
  totalElapsedMs: number;
  finished: boolean;
}

export interface SmartDurationResult {
  minutes: number | null;
  previewEn: string;
  previewAr: string;
}

/**
 * Parse flexible human-readable duration strings like:
 * "2h", "1h 30m", "1h30m", "1.5h", "45m", "120m", "90", "2س", "1س 30د", "45د"
 */
export function parseSmartDuration(raw: string): SmartDurationResult {
  const cleaned = raw.trim().toLowerCase().replace(/،/g, ' ').replace(/\s+/g, ' ');
  if (!cleaned) {
    return { minutes: null, previewEn: '', previewAr: '' };
  }

  let totalMinutes: number | null = null;

  // Pattern 1: hours + optional minutes (e.g. "1h 30m", "1h30m", "1h 30", "2h", "1.5h", "2س", "1س 30د")
  const hmMatch = cleaned.match(
    /^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|س|ساعة|ساعات)(?:\s*(\d+)\s*(?:m|min|mins|minute|minutes|د|دقيقة|دقائق)?)?$/
  );
  if (hmMatch) {
    const hrs = parseFloat(hmMatch[1]);
    const mins = hmMatch[2] ? parseInt(hmMatch[2], 10) : 0;
    if (!Number.isNaN(hrs)) {
      totalMinutes = Math.round(hrs * 60 + mins);
    }
  } else {
    // Pattern 2: minutes with optional unit (e.g. "45m", "120m", "90", "45د")
    const mMatch = cleaned.match(/^(\d+)\s*(?:m|min|mins|minute|minutes|د|دقيقة|دقائق)?$/);
    if (mMatch) {
      totalMinutes = parseInt(mMatch[1], 10);
    }
  }

  if (totalMinutes === null || Number.isNaN(totalMinutes) || totalMinutes < 1) {
    return { minutes: null, previewEn: '', previewAr: '' };
  }

  // Clamp to max 12 hours (720 mins)
  const clamped = Math.min(720, Math.max(1, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;

  let previewEn = '';
  let previewAr = '';

  if (h > 0 && m > 0) {
    previewEn = `Set for ${h} ${h === 1 ? 'hour' : 'hours'} ${m} ${m === 1 ? 'min' : 'mins'} (${clamped} mins)`;
    const hAr = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${h} ساعات`;
    previewAr = `مضبوط على ${hAr} و${m} دقيقة (${clamped} دقيقة)`;
  } else if (h > 0) {
    previewEn = `Set for ${h} ${h === 1 ? 'hour' : 'hours'} (${clamped} mins)`;
    const hAr = h === 1 ? 'ساعة واحدة' : h === 2 ? 'ساعتين' : `${h} ساعات`;
    previewAr = `مضبوط على ${hAr} (${clamped} دقيقة)`;
  } else {
    previewEn = `Set for ${clamped} ${clamped === 1 ? 'min' : 'mins'}`;
    previewAr = `مضبوط على ${clamped} دقيقة`;
  }

  return { minutes: clamped, previewEn, previewAr };
}

export function formatTimerClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function computeTimerSnapshot(state: PersistedTimerState, now: number = Date.now()): TimerSnapshot {
  const runningDelta = state.run && state.startTime !== null ? Math.max(0, now - state.startTime) : 0;
  const totalElapsedMs = Math.max(0, state.pausedElapsedMs + runningDelta);

  if (state.mode === 'up') {
    return {
      elapsedSec: Math.floor(totalElapsedMs / 1000),
      remSec: 0,
      totalElapsedMs,
      finished: false,
    };
  }

  const targetMs = state.targetDurationMs ?? state.mode * 60_000;
  const remMs = Math.max(0, targetMs - totalElapsedMs);
  const finished = state.run && remMs <= 0;

  return {
    elapsedSec: Math.min(Math.floor(targetMs / 1000), Math.floor(totalElapsedMs / 1000)),
    remSec: Math.ceil(remMs / 1000),
    totalElapsedMs: Math.min(targetMs, totalElapsedMs),
    finished,
  };
}

export function loadPersistedTimer(): PersistedTimerState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    if (parsed.mode !== 'up' && typeof parsed.mode !== 'number') return null;
    return {
      sessionId: parsed.sessionId,
      ownerId: parsed.ownerId,
      mode: parsed.mode,
      sessionType: parsed.sessionType === 'break' ? 'break' : 'focus',
      run: Boolean(parsed.run),
      stopped: Boolean(parsed.stopped),
      startTime: typeof parsed.startTime === 'number' ? parsed.startTime : null,
      pausedElapsedMs: typeof parsed.pausedElapsedMs === 'number' ? parsed.pausedElapsedMs : 0,
      targetDurationMs: typeof parsed.targetDurationMs === 'number' ? parsed.targetDurationMs : null,
      activeTaskId: parsed.activeTaskId ?? null,
      activeSkill: parsed.activeSkill ?? null,
      interruptions: typeof parsed.interruptions === 'number' ? parsed.interruptions : 0,
      wasInterrupted: Boolean(parsed.wasInterrupted),
    };
  } catch {
    return null;
  }
}

export function savePersistedTimer(state: PersistedTimerState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function clearPersistedTimer(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TIMER_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Synthesize a gentle, cozy 3-note nocturnal bell chime via Web Audio API.
 */
export function playCozyChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5 warm triad
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.18);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.18 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.18 + 1.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.18);
      osc.stop(now + idx * 0.18 + 1.4);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 2200);
  } catch {
    // Audio playback blocked or unavailable
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) {
    try {
      const check = await LocalNotifications.checkPermissions();
      let granted = check.display === 'granted';
      if (!granted && check.display !== 'denied') {
        const req = await LocalNotifications.requestPermissions();
        granted = req.display === 'granted';
      }
      if (granted) {
        await ensureNotificationChannel();
      }
      return granted;
    } catch {
      return false;
    }
  }
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    // Call Notification.requestPermission() directly without any preceding await to preserve user-gesture context
    const res = await Notification.requestPermission();
    return res === 'granted';
  } catch {
    return false;
  }
}

/**
 * Schedule an exact OS-level background notification for countdown completion
 * via @capacitor/local-notifications (fires reliably even when locked/backgrounded).
 * Assumes permission was already checked/requested by caller or requests if needed.
 */
async function scheduleSessionCompletionNotification(fireAtMs: number, title: string, body: string) {
  if (!Capacitor.isNativePlatform() || fireAtMs <= Date.now()) return false;
  try {
    const exact = await LocalNotifications.checkExactNotificationSetting().catch(() => null);
    await LocalNotifications.schedule({
      notifications: [{
        id: COMPLETION_NOTIF_ID,
        channelId: FOCUZZZ_CHANNEL_ID,
        title,
        body,
        schedule: { at: new Date(fireAtMs), allowWhileIdle: true },
        // Never open Android Settings in the middle of a study session.
        isExactNotification: exact?.exact_alarm === 'granted',
        isExactMandatory: false,
        foreground: true,
        autoCancel: true,
        smallIcon: SMALL_ICON_NAME,
        largeIcon: 'ic_notif_cat',
        iconColor: activeNotifAccentColor,
      }],
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelSessionCompletionNotification(): Promise<void> {
  if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: COMPLETION_NOTIF_ID }] }).catch(() => {});
  } catch {
    // Ignore
  }
}

/**
 * Time-aware cozy greeting:
 * 00:00 - 04:59 -> Late night study / Good night (never "Good morning")
 * 05:00 - 11:59 -> Good morning
 * 12:00 - 16:59 -> Good afternoon
 * 17:00 - 23:59 -> Good evening
 */
export function getTimeGreeting(lang: 'ar' | 'en', date = new Date()): string {
  const hour = date.getHours();
  if (hour >= 0 && hour < 5) {
    return lang === 'ar' ? 'ليلة هادئة · مذاكرة آخر الليل' : 'Good night · Late night study';
  }
  if (hour < 12) {
    return lang === 'ar' ? 'صباح الخير' : 'Good morning';
  }
  if (hour < 17) {
    return lang === 'ar' ? 'مساء الخير' : 'Good afternoon';
  }
  return lang === 'ar' ? 'مساء النور' : 'Good evening';
}

export function formatDurationHuman(totalSeconds: number, lang: 'ar' | 'en'): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (hrs > 0) {
    return lang === 'ar'
      ? mins > 0
        ? `${hrs} س ${mins} د`
        : `${hrs} س`
      : mins > 0
        ? `${hrs}h ${mins}m`
        : `${hrs}h`;
  }
  if (mins > 0) {
    if (remSec > 0 && mins < 10) {
      return lang === 'ar' ? `${mins} د ${remSec} ث` : `${mins}m ${remSec}s`;
    }
    return lang === 'ar' ? `${mins} د` : `${mins}m`;
  }
  return lang === 'ar' ? `${remSec} ث` : `${remSec}s`;
}

export function studyNotification(state: PersistedTimerState, lang: 'ar' | 'en', taskLabel: string) {
  const ar = lang === 'ar';
  const rest = state.sessionType === 'break';
  const countDown = state.mode !== 'up';
  const duration = state.mode === 'up' ? 0 : state.mode * 60000;
  const start = (state.startTime ?? Date.now()) - state.pausedElapsedMs;
  const baseMs = countDown ? start + (state.targetDurationMs ?? duration) : start;
  const time = new Date(baseMs).toLocaleTimeString(ar ? 'ar-EG' : 'en', {
    hour: 'numeric', minute: '2-digit',
  });
  const subtitle = countDown ? (ar ? 'المتبقي' : 'Time left') : (ar ? 'وقت التركيز' : 'Elapsed');
  const title = rest ? (ar ? 'استراحة صغيرة ☕' : 'A little breather ☕')
    : (ar ? 'وقت المذاكرة 🐾' : 'Study time 🐾');
  const publicBody = countDown ? (ar ? `تنتهي الساعة ${time}` : `Ends at ${time}`)
    : (ar ? 'كل دقيقة بتفرق' : 'Every minute counts');
  const label = rest ? (ar ? 'خد نفس وارتاح' : 'Stretch and take a breath')
    : taskLabel.trim().replace(/\s+/g, ' ').slice(0, 100) || (ar ? 'خطوة بخطوة' : 'One step at a time');
  const body = `${label} · ${publicBody}`;
  const doneTitle = rest ? (ar ? 'خلصت الاستراحة 🐾' : 'Break complete 🐾')
    : (ar ? 'برافو، خلصت الجلسة ✨' : 'Session complete ✨');
  const doneBody = rest ? (ar ? 'جاهز لجولة مذاكرة جديدة؟' : 'Ready for another round?')
    : (ar ? 'خد نفس واشرب شوية ميّه.' : 'Take a breath and grab some water.');
  return { baseMs, countDown, title, body, subtitle, publicBody, doneTitle, doneBody };
}

async function showTimerCard(card: ReturnType<typeof studyNotification>) {
  const { title, body, baseMs, countDown, subtitle, publicBody } = card;
  // A static, ongoing Android card would leave a stale alert in Notification Center on iOS.
  if (Capacitor.getPlatform() === 'ios' || (countDown && baseMs <= Date.now())) return;
  if (Capacitor.isNativePlatform()) {
    try {
      const shown = await showNativeTimerNotification({
        title, body, baseMs, countDown, subtitle, publicBody, accent: activeNotifAccentColor,
      });
      if (shown) return;
      await ensureNotificationChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: ONGOING_NOTIF_ID,
            channelId: FOCUZZZ_ONGOING_CHANNEL_ID,
            title,
            body,
            ongoing: true,
            largeIcon: 'ic_notif_cat',
            autoCancel: false,
            isExactNotification: false,
            silent: true,
            smallIcon: SMALL_ICON_NAME,
            iconColor: activeNotifAccentColor,
          },
        ],
      });
      return;
    } catch {
      // Fall through to web fallback
    }
  }

  await dispatchFocusNotification(title, body, { tag: 'focuzzz-ongoing', urgent: false });
}

/**
 * Dismiss the live card on pause, reset or completion.
 */
export async function cancelOngoingTimerNotification(): Promise<void> {
  if (typeof window === 'undefined') return;

  if (Capacitor.isNativePlatform()) {
    await hideNativeTimerNotification();
    try {
      await LocalNotifications.cancel({ notifications: [{ id: ONGOING_NOTIF_ID }] }).catch(() => {});
      await LocalNotifications.removeDeliveredNotificationsById({ ids: [ONGOING_NOTIF_ID] }).catch(() => {});
    } catch {
      // Ignore
    }
  }

  try {
    if ('serviceWorker' in navigator) {
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'CLOSE_FOCUS_NOTIFICATION',
          tag: 'focuzzz-ongoing',
        });
      }
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.getNotifications === 'function') {
        const list = await reg.getNotifications({ tag: 'focuzzz-ongoing' });
        list.forEach((n) => n.close());
      }
    }
  } catch {
    // Ignore
  }
}

// Native calls are asynchronous. Serialize changes so a late permission result
// or a slow schedule cannot restore an old timer after pause or restart.
let notificationWork = Promise.resolve();
let version = 0;
let alarmAt: number | null = null;

export function syncTimerNotifications(state: PersistedTimerState | null, lang: 'ar' | 'en',
  taskLabel: string, hidden: boolean) {
  const request = ++version;
  notificationWork = notificationWork.then(async () => {
    if (request !== version) return;
    if (!state?.run || state.startTime === null) {
      alarmAt = null;
      await Promise.all([cancelOngoingTimerNotification(), cancelSessionCompletionNotification()]);
      return;
    }
    const card = studyNotification(state, lang, taskLabel);
    if (card.countDown && card.baseMs <= Date.now()) return;
    if (!Capacitor.isNativePlatform()) {
      if (hidden) await showTimerCard(card);
      else await cancelOngoingTimerNotification();
      return;
    }
    if (await getNotificationPermissionStatus() !== 'granted' || request !== version) return;
    await ensureNotificationChannel();
    if (!card.countDown) {
      await cancelSessionCompletionNotification();
      alarmAt = null;
    }
    await showTimerCard(card);
    if (request === version && card.countDown && alarmAt !== card.baseMs) {
      const scheduled = await scheduleSessionCompletionNotification(card.baseMs, card.doneTitle, card.doneBody);
      alarmAt = scheduled ? card.baseMs : null;
    }
  }).catch(() => {});
  return notificationWork;
}

export function completeTimerNotification(state: PersistedTimerState, lang: 'ar' | 'en') {
  const card = studyNotification(state, lang, '');
  ++version;
  notificationWork = notificationWork.then(async () => {
    const scheduled = alarmAt === card.baseMs;
    alarmAt = null;
    await cancelOngoingTimerNotification();
    // An Android alarm is already responsible for this alert, even in the foreground.
    if (!scheduled) {
      playCozyChime();
      await dispatchFocusNotification(card.doneTitle, card.doneBody, { tag: 'focuzzz-complete', urgent: true });
    }
  }).catch(() => {});
  return notificationWork;
}

export async function exactAlarmAllowed() {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return true;
  return (await LocalNotifications.checkExactNotificationSetting().catch(() => null))?.exact_alarm === 'granted';
}

export async function openAlarmSettings() {
  await LocalNotifications.changeExactNotificationSetting().catch(() => {});
}

export async function sendTestFocusNotification(lang: 'ar' | 'en'): Promise<boolean> {
  const granted = await requestNotificationPermission();
  if (!granted) return false;
  const title = lang === 'ar' ? 'إشعارات Focuzzz مفعّلة 🔔' : 'Focuzzz Notifications Active 🔔';
  const body =
    lang === 'ar'
      ? 'رائع! ستصلك تنبيهات المؤقت حتى عند قفل الشاشة.'
      : 'Awesome! Timer completion alerts will fire even when your screen is locked.';

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureNotificationChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TEST_NOTIF_ID,
            largeIcon: 'ic_notif_cat',
            channelId: FOCUZZZ_CHANNEL_ID,
            title,
            body,
            isExactNotification: false,
            foreground: true,
            autoCancel: true,
            smallIcon: SMALL_ICON_NAME,
            iconColor: activeNotifAccentColor,
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  await dispatchFocusNotification(title, body, { tag: 'focuzzz-test', urgent: false });
  return true;
}

export async function dispatchFriendStudyingNotification(opts: {
  friendId: string;
  friendName: string;
  lang: 'ar' | 'en';
  roomName?: string | null;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  const { friendId, friendName, lang, roomName } = opts;
  const title = lang === 'ar' ? 'Focuzzz · صديق بدأ المذاكرة' : 'Focuzzz · Friend Started Studying';
  const body = roomName
    ? lang === 'ar'
      ? `${friendName} بدأ المذاكرة في «${roomName}» — انضم إليه!`
      : `${friendName} started studying in “${roomName}” — join them!`
    : lang === 'ar'
      ? `${friendName} بدأ المذاكرة الآن — انضم إليه!`
      : `${friendName} started studying — join them!`;

  // Derive a stable numeric notification ID per friend so repeated alerts update cleanly
  let hash = 0;
  for (let i = 0; i < friendId.length; i++) {
    hash = (hash * 31 + friendId.charCodeAt(i)) % 900;
  }
  const notifId = FRIEND_NOTIF_ID_BASE + Math.abs(hash);

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureNotificationChannel();
      const check = await LocalNotifications.checkPermissions();
      if (check.display !== 'granted') return;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: notifId,
            channelId: FOCUZZZ_CHANNEL_ID,
            title,
            body,
            isExactNotification: false,
            foreground: true,
            autoCancel: true,
            smallIcon: SMALL_ICON_NAME,
            iconColor: activeNotifAccentColor,
          },
        ],
      });
      return;
    } catch {
      // Fall through to web notification fallback
    }
  }

  await dispatchFocusNotification(title, body, { tag: `focuzzz-friend-${friendId}`, urgent: false });
}

/**
 * Dispatch an immediate local notification via Capacitor LocalNotifications (on Android APK)
 * or Service Worker / Web Notification API (on browser/PWA).
 */
export async function dispatchFocusNotification(
  title: string,
  body: string,
  options?: { tag?: string; urgent?: boolean }
): Promise<void> {
  if (typeof window === 'undefined') return;

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureNotificationChannel();
      const check = await LocalNotifications.checkPermissions();
      if (check.display !== 'granted') return;
      await LocalNotifications.schedule({
        notifications: [
          {
            largeIcon: 'ic_notif_cat',
            id: options?.tag === 'focuzzz-complete' ? COMPLETION_NOTIF_ID : REMINDER_NOTIF_ID,
            channelId: FOCUZZZ_CHANNEL_ID,
            title,
            body,
            isExactNotification: false,
            foreground: true,
            autoCancel: true,
            smallIcon: SMALL_ICON_NAME,
            iconColor: activeNotifAccentColor,
          },
        ],
      });
      return;
    } catch {
      // Fall through to web notification fallback
    }
  }

  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const tag = options?.tag || 'focuzzz-focus';
  const urgent = Boolean(options?.urgent);

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag,
          requireInteraction: urgent,
          silent: tag === 'focuzzz-ongoing',
        });
        return;
      }
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'SHOW_FOCUS_NOTIFICATION',
          title,
          body,
          tag,
          urgent,
        });
        return;
      }
    }
  } catch {
    // Fall back to window Notification
  }

  try {
    new Notification(title, {
      body,
      icon: '/icon-192.png',
      silent: tag === 'focuzzz-ongoing',
      tag,
    });
  } catch {
    // Ignore if browser restricts direct Notification constructor
  }
}

export interface WakeLockController {
  release: () => Promise<void>;
}

export async function acquireScreenWakeLock(): Promise<WakeLockController | null> {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    wakeLock?: {
      request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
    };
  };
  if (!nav.wakeLock) return null;
  try {
    const sentinel = await nav.wakeLock.request('screen');
    return {
      release: async () => {
        try {
          await sentinel.release();
        } catch {
          // Already released
        }
      },
    };
  } catch {
    return null;
  }
}
