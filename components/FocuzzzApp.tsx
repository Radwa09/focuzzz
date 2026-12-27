'use client';

import { InstallGuide } from './InstallGuide';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { User } from '@supabase/supabase-js';
import { ALL_LESSONS, extractYouTubeId } from '@/data/courses';
import { THEMES, TXT } from '@/data/i18n';
import {
  DEFAULT_DAILY_GOAL_MINUTES,
  FocusSessionRecord,
  FriendLivePresence,
  RoomPresencePayload,
  addFriendByHandle,
  computeFocusStats,
  createStudyRoom,
  deleteTaskItem,
  deleteUserAccountData,
  flushPending,
  pendingCount,
  extractInviteCode,
  joinRoomMembership,
  loadCommunityCourses,
  loadRealFriends,
  loadRoomJoinRequests,
  loadRoomMembersFromDb,
  loadRoomMessages180d,
  loadStudySessions,
  loadSyncedCourses,
  loadTasks,
  loadUserProfile,
  logActivityEvent,
  mergeRoomMembers,
  migrateGuestSessionsToUser,
  migrateGuestTasksToUser,
  persistRoomMessage,
  presenceToRoomMembers,
  publishSyncedCourse,
  persistStudySession,
  localSessionHistory,
  removeFriend,
  resolveInviteRoom,
  respondToFriendRequest,
  respondToJoinRequest,
  saveCommunityCourses,
  saveTaskItem,
  searchProfilesForFriend,
  sendActiveHeartbeat,
  sendRoomJoinRequest,
  signOutUser,
  subscribeFriendshipsChanges,
  subscribeGlobalFriendsPresence,
  subscribeRoomMembersChanges,
  subscribeToStudyRoom,
  subscribeUserRealtimeSync,
  syncCourseProgress,
  updateUserAvatar,
  updateUserDailyGoal,
  uploadAndSaveAvatarFile,
} from '@/lib/focuzzzBackend';
import { ambientAudio } from '@/lib/ambientAudio';
import {
  PersistedTimerState,
  WakeLockController,
  acquireScreenWakeLock,
  syncTimerNotifications,
  completeTimerNotification,
  clearPersistedTimer,
  computeTimerSnapshot,
  dispatchFocusNotification,
  dispatchFriendStudyingNotification,
  ensureNotificationChannel,
  formatDurationHuman,
  loadPersistedTimer,
  requestNotificationPermission,
  savePersistedTimer,
  setNotificationAccentColor,
} from '@/lib/focusEngine';
import { loadStore, saveStore } from '@/lib/storage';
import { syncFocusBlockerLang, syncFocusBlockerSession } from '@/lib/focusBlocker';
import { cachedAccountId, NATIVE_CALLBACK, getSupabaseClient } from '@/lib/supabase';
import {
  AuthMode,
  ChatMessage,
  CommunityCourse,
  FriendItem,
  LangKey,
  MoodKey,
  PrivacySettings,
  RoomJoinRequest,
  RoomMember,
  SessionReceipt,
  StudyRoom,
  TabKey,
  TaskItem,
  ThemeKey,
  TimerMode,
  TopBannerAlert,
  VideoWatchProgress,
  YouTubeLesson,
} from '@/types/focuzzz';
import { AuthGateModal, AuthScreen } from './AuthScreen';
import { CoursesTab } from './CoursesTab';
import { FocusTab } from './FocusTab';
import { ImmersiveFocusOverlay } from './ImmersiveFocusOverlay';
import { LoungeTab } from './LoungeTab';
import { Modals } from './Modals';
import { PulseTab } from './PulseTab';
import { TasksTab } from './TasksTab';
import { MiniPlayerLesson } from './YouTubeMiniPlayer';

export function FocuzzzApp() {
  // Accounts are optional. The local workspace is the default route.
  const [auth, setAuth] = useState<AuthMode>('app');
  const [supaUser, setSupaUser] = useState<User | null>(null);
  const [userName, setUserName] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [avatarIdx, setAvatarIdx] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [dailyGoalMin, setDailyGoalMin] = useState(DEFAULT_DAILY_GOAL_MINUTES);
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<null | 'lounge' | 'friends' | 'upload'>(null);
  const [pendingInvite, setPendingInvite] = useState<string | null>(null);

  // Match SSR default ('obsidian' / 'en'); clientHydrated gates first UI paint until <head> theme+lang are adopted in useLayoutEffect
  const [clientReady, setClientReady] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [cachedId, setCachedId] = useState<string | null>(null);
  const localOwner = supaUser ?? (cachedId ? { id: cachedId, localOnly: true } : null);
  const [pendingWrites, setPendingWrites] = useState(0);
  const currentUid = useRef<string | null | undefined>(undefined);
  const hydration = useRef(0);
  const [isOnline, setIsOnline] = useState(true);
  const [theme, setTheme] = useState<ThemeKey>('obsidian');
  const [lang, setLang] = useState<LangKey>('en');
  const themeHydratedRef = useRef(false);

  const applyThemeImmediate = (next: ThemeKey) => {
    const found = THEMES.find((t) => t.k === next) || THEMES[0];
    setTheme(found.k);
    setNotificationAccentColor(found.sw);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = found.k;
      document.documentElement.style.backgroundColor = found.bg;
      if (document.body) document.body.style.backgroundColor = found.bg;
    }
    saveStore('theme', found.k);
  };
  const [tab, setTab] = useState<TabKey>('focus');

  // Timer state (timestamp-backed for sleep/background accuracy)
  const [mode, setMode] = useState<TimerMode>('up');
  const [elapsed, setElapsed] = useState(0);
  const [rem, setRem] = useState(25 * 60);
  const [run, setRun] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [sessionType, setSessionType] = useState<'focus' | 'break'>('focus');
  const [undoTask, setUndoTask] = useState<TaskItem | null>(null);
  const [interruptions, setInterruptions] = useState(0);
  const [keepAwake, setKeepAwake] = useState(true);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [mood, setMood] = useState<MoodKey>('cafe');
  const [lofi, setLofi] = useState(false);
  const [ambientVol, setAmbientVol] = useState(0.35);

  const timerStateRef = useRef<PersistedTimerState>({
    mode: 'up',
    sessionType: 'focus',
    run: false,
    stopped: false,
    startTime: null,
    pausedElapsedMs: 0,
    targetDurationMs: null,
    activeTaskId: null,
    activeSkill: null,
    interruptions: 0,
    wasInterrupted: false,
  });
  const wakeLockRef = useRef<WakeLockController | null>(null);
  const finishingRef = useRef(false);
  const finishedAt = useRef<number | null>(null);
  const finishLatest = useRef<() => void>(() => {});
  const pendingDeletesRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // 100% Real Data State (Zero Hardcoded Dummy Arrays)
  const [sessions, setSessions] = useState<FocusSessionRecord[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [courses, setCourses] = useState<CommunityCourse[]>([]);

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [activeSkill, setActiveSkill] = useState<string | null>(null);
  const [miniPlayer, setMiniPlayer] = useState<MiniPlayerLesson | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem('focuzzz_active_miniplayer');
      return raw ? (JSON.parse(raw) as MiniPlayerLesson) : null;
    } catch {
      return null;
    }
  });
  const [videoProgressMap, setVideoProgressMap] = useState<Record<string, VideoWatchProgress>>({});

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (miniPlayer) {
        window.sessionStorage.setItem('focuzzz_active_miniplayer', JSON.stringify(miniPlayer));
      } else {
        window.sessionStorage.removeItem('focuzzz_active_miniplayer');
      }
    } catch {
      // ignore storage quota errors
    }
  }, [miniPlayer]);

  // Real Study Rooms, Join Requests, Presence Members, Chat (180d) & Friends
  const [rooms, setRooms] = useState<StudyRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<StudyRoom | null>(null);
  const [incomingRequests, setIncomingRequests] = useState<RoomJoinRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<RoomJoinRequest[]>([]);
  const [loungeSeg, setLoungeSeg] = useState<'members' | 'prod' | 'chat'>('members');
  const [hideAllRanks, setHideAllRanks] = useState(false);
  const [dbRoomMembers, setDbRoomMembers] = useState<RoomMember[]>([]);
  const [livePeers, setLivePeers] = useState<RoomPresencePayload[]>([]);
  const [chatMsgs, setChatMsgs] = useState<ChatMessage[]>([]);
  const chatRef = useRef<ChatMessage[]>([]);
  useLayoutEffect(() => { chatRef.current = chatMsgs; }, [chatMsgs]);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [friendPresenceMap, setFriendPresenceMap] = useState<Record<string, FriendLivePresence>>({});
  const [privacy, setPrivacy] = useState<PrivacySettings>({
    broadcastLive: true,
    hideRank: false,
    studyBuddy: false,
    autoMuteChat: true,
    strictFocusLock: false,
    muteFriendAlerts: false,
  });

  // Modals & Toasts
  const [themeSheetOpen, setThemeSheetOpen] = useState(false);
  const [uploadCourseOpen, setUploadCourseOpen] = useState(false);
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [roomsModalOpen, setRoomsModalOpen] = useState(false);
  const [receipt, setReceipt] = useState<SessionReceipt | null>(null);
  const [topBanner, setTopBanner] = useState<TopBannerAlert | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const realtimeRef = useRef<ReturnType<typeof subscribeToStudyRoom> | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const friendsPresenceRef = useRef<ReturnType<typeof subscribeGlobalFriendsPresence> | null>(null);
  const friendPresenceInitRef = useRef(false);
  const prevFriendStudyingRef = useRef<Record<string, number>>({});
  const friendsRef = useRef<FriendItem[]>(friends);
  const loggedLoginRef = useRef<string | null>(null);
  const loggedRoomJoinRef = useRef<string | null>(null);
  const runRef = useRef(run);
  const tasksRef = useRef(tasks);
  const miniPlayerRef = useRef<MiniPlayerLesson | null>(miniPlayer);
  const videoProgressRef = useRef<Record<string, VideoWatchProgress>>(videoProgressMap);
  const langRef = useRef<LangKey>(lang);
  const isBackgroundedRef = useRef(false);
  const autoMuteRef = useRef(privacy.autoMuteChat);
  const strictFocusLockRef = useRef(privacy.strictFocusLock);
  const muteFriendAlertsRef = useRef(privacy.muteFriendAlerts);
  runRef.current = run;
  tasksRef.current = tasks;
  miniPlayerRef.current = miniPlayer;
  videoProgressRef.current = videoProgressMap;
  langRef.current = lang;
  friendsRef.current = friends;
  autoMuteRef.current = privacy.autoMuteChat;
  strictFocusLockRef.current = privacy.strictFocusLock;
  muteFriendAlertsRef.current = privacy.muteFriendAlerts;

  // Android app blocking follows the timer: on only during a running focus
  // session with Strict Focus Lock enabled (never during breaks).
  useEffect(() => {
    const active = run && sessionType === 'focus' && privacy.strictFocusLock;
    let endsAtMs = 0;
    if (active) {
      const cur = timerStateRef.current;
      endsAtMs =
        cur.startTime !== null && cur.targetDurationMs !== null
          ? cur.startTime + Math.max(0, cur.targetDurationMs - cur.pausedElapsedMs)
          : Date.now() + 12 * 60 * 60 * 1000; // count-up failsafe cap
    }
    syncFocusBlockerSession(active, endsAtMs);
  }, [run, sessionType, privacy.strictFocusLock]);

  // Hydrate persisted per-user video watch progress map so watch progress survives reloads & tab switches
  useEffect(() => {
    const key = `video_progress_${supaUser?.id || 'guest'}`;
    const saved = loadStore<Record<string, VideoWatchProgress>>(key, {});
    setVideoProgressMap(saved || {});
  }, [supaUser?.id]);

  const isGuest = !supaUser;
  const L = TXT[lang];
  const [today, setToday] = useState(() => new Date().toDateString());
  useEffect(() => {
    const refreshDate = () => setToday(new Date().toDateString());
    const id = setInterval(refreshDate, 60000);
    document.addEventListener('visibilitychange', refreshDate);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', refreshDate); };
  }, []);
  const focusStats = useMemo(() => computeFocusStats(sessions, dailyGoalMin), [sessions, dailyGoalMin, today]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  };

  const showBanner = (alert: TopBannerAlert) => {
    setTopBanner(alert);
    setTimeout(() => setTopBanner((cur) => (cur === alert ? null : cur)), 5500);
  };

  const openSignInForm = () => {
    setAuthGateOpen(false);
    setAuth('login');
  };

  const closeAuth = () => {
    setAuth('app');
    setPendingAction(null);
    if (tab === 'lounge') setTab('focus');
  };

  const hydrateUserData = async (u: User | null) => {
    const seq = ++hydration.current;
    const stale = () => seq !== hydration.current || currentUid.current !== (u?.id ?? null);
    if (!u) {
      setUserName(loadStore<string>('guest_name', ''));
      setPhotoUrl(loadStore<string | null>('guest_photo', null));
      setAvatarIdx(loadStore<number>('guest_av', 0));
      setIsAdmin(false);
      setDailyGoalMin(loadStore<number>('guest_daily_goal', DEFAULT_DAILY_GOAL_MINUTES) || DEFAULT_DAILY_GOAL_MINUTES);
      setSessions(loadStore('guest_sessions', []));
      setTasks(loadStore('guest_tasks', []));
      setCourses(loadCommunityCourses(null));
      setRooms([]);
      setActiveRoom(null);
      setFriends([]);
      setChatMsgs([]);
      const catalog = await loadSyncedCourses(null);
      if (!stale()) setCourses(catalog);
      return;
    }

    setTasks(loadStore(`tasks_${u.id}`, []));
    setSessions(loadStore(`sessions_${u.id}`, []));
    setCourses(loadCommunityCourses(u));
    setDailyGoalMin(loadStore(`daily_goal_${u.id}`, DEFAULT_DAILY_GOAL_MINUTES));
    void flushPending(u);
    const [profile, sess, userTasks, catalog, joinReqs, userFriends] = await Promise.all([
      loadUserProfile(u),
      loadStudySessions(u),
      loadTasks(u),
      loadSyncedCourses(u),
      loadRoomJoinRequests(u),
      loadRealFriends(u),
    ]);

    if (stale()) return;
    // Migrate any tasks created in Guest mode right before signing in (once, deduplicated)
    const syncedTasks = await migrateGuestTasksToUser(u, loadStore(`tasks_${u.id}`, userTasks));

    setUserName(profile.displayName);
    setPhotoUrl(profile.avatarUrl || null);
    setAvatarIdx(profile.avatarIdx);
    setIsAdmin(Boolean(profile.isAdmin));
    const migrated = await migrateGuestSessionsToUser(u, sess);
    if (stale()) return;
    setSessions(loadStore(`sessions_${u.id}`, migrated.sessions));
    setDailyGoalMin(loadStore<number>(`daily_goal_${u.id}`, profile.dailyGoalMinutes) || profile.dailyGoalMinutes);
    if (migrated.migratedCount > 0) {
      showToast(TXT[lang].guestMigratedToast.replace('{n}', String(migrated.migratedCount)));
    }
    if (stale()) return;
    setTasks(loadStore(`tasks_${u.id}`, syncedTasks));

    if (loggedLoginRef.current !== u.id) {
      loggedLoginRef.current = u.id;
      logActivityEvent(u, {
        eventType: 'user_logged_in',
        userName: profile.displayName,
        userAvatarUrl: profile.avatarUrl,
      });
    }
    setCourses(loadStore(`courses_${u.id}`, catalog));
    setRooms(joinReqs.rooms);
    setIncomingRequests(joinReqs.incoming);
    setOutgoingRequests(joinReqs.outgoing);

    setFriends(userFriends);
  };

  // Synchronously adopt <head> script's authoritative theme + lang BEFORE browser paint
  useLayoutEffect(() => {
    const domTheme = document.documentElement.dataset.theme as ThemeKey | undefined;
    const matched = THEMES.find((t) => t.k === domTheme);
    if (matched) {
      setTheme(matched.k);
      setNotificationAccentColor(matched.sw);
    }
    const domLang = document.documentElement.lang as LangKey | undefined;
    const resolvedLang: LangKey =
      domLang === 'ar' || domLang === 'en' ? domLang : loadStore<LangKey>('lang', 'en');
    setLang(resolvedLang);
    document.documentElement.lang = resolvedLang;
    document.documentElement.dir = resolvedLang === 'ar' ? 'rtl' : 'ltr';
    syncFocusBlockerLang(resolvedLang);

    const id = cachedAccountId();
    setCachedId(id);
    setTasks(loadStore(id ? 'tasks_' + id : 'guest_tasks', []));
    setSessions(id ? localSessionHistory(id) : loadStore('guest_sessions', []));
    setDailyGoalMin(loadStore(id ? 'daily_goal_' + id : 'guest_daily_goal', DEFAULT_DAILY_GOAL_MINUTES));
    setCourses(loadCommunityCourses(null));

    // Restore persisted privacy/focus settings (Strict Focus Lock defaults to OFF)
    const savedPrivacy = loadStore<Partial<PrivacySettings> | null>('privacy_settings', null);
    if (savedPrivacy) {
      setPrivacy((prev) => ({
        ...prev,
        ...savedPrivacy,
        strictFocusLock: Boolean(savedPrivacy.strictFocusLock),
      }));
    }

    // Mark native Capacitor platform for precise safe-area styling & create Android notification channel
    if (Capacitor.isNativePlatform()) {
      document.documentElement.classList.add('capacitor-native');
      ensureNotificationChannel().catch(() => {});
    }

    themeHydratedRef.current = true;
    setClientReady(true);
  }, []);

  // Track online/offline connectivity so timer, local tasks & ambient audio keep working seamlessly offline
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);
    const goOnline = () => {
      setIsOnline(true);
      if (!supaUser && cachedId) void getSupabaseClient()?.auth.getSession();
      else void hydrateUserData(supaUser);
    };
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [supaUser, cachedId]);

  const ownerId = localOwner?.id;
  useEffect(() => {
    const refresh = () => setPendingWrites(ownerId ? pendingCount(ownerId) : 0);
    refresh();
    window.addEventListener('focuzzz-sync', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('focuzzz-sync', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [ownerId]);

  // Connectivity events often precede usable DNS, internet access or token refresh.
  useEffect(() => {
    if (!ownerId || !isOnline || (!pendingWrites && supaUser)) return;
    let stopped = false;
    let delay = 4000;
    let timer: ReturnType<typeof setTimeout>;
    const retry = async () => {
      if (stopped || !navigator.onLine) return;
      try {
        if (supaUser && currentUid.current === ownerId) await flushPending(supaUser);
        else await getSupabaseClient()?.auth.getSession();
      } catch { /* Keep the queue for the next attempt. */ } finally {
        if (!stopped && (!supaUser || pendingCount(ownerId))) {
          delay = Math.min(delay * 2, 60000);
          timer = setTimeout(retry, delay);
        }
      }
    };
    timer = setTimeout(retry, delay);
    return () => { stopped = true; clearTimeout(timer); };
  }, [ownerId, isOnline, !!pendingWrites, supaUser]);

  // Supabase sends INITIAL_SESSION on subscribe. Avoid a concurrent getSession and duplicate migrations.
  useEffect(() => {
    const invite = new URLSearchParams(window.location.search).get('invite');
    if (invite) {
      setPendingInvite(extractInviteCode(invite));
      setTab('lounge');
    }
    const sb = getSupabaseClient();
    if (!sb) {
      currentUid.current = null;
      setAuthReady(true);
      void hydrateUserData(null);
      return;
    }
    // A stale token can leave INITIAL_SESSION pending while Android is offline.
    // Keep accepting a later restored account without blocking guests or the timer.
    const fallback = setTimeout(() => {
      if (currentUid.current !== undefined) return;
      currentUid.current = null;
      setAuthReady(true);
      if (!cachedAccountId()) void hydrateUserData(null);
    }, 1500);
    let deferred: ReturnType<typeof setTimeout>;
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      clearTimeout(fallback);
      const u = session?.user ?? null;
      const uid = u?.id ?? null;
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (u && event === 'TOKEN_REFRESHED') setTimeout(() => {
        if (currentUid.current === uid) void flushPending(u);
      }, 0);
      if (!u && event === 'INITIAL_SESSION' && cachedAccountId()) {
        setAuthReady(true);
        return;
      }
      setCachedId(null);
      if (currentUid.current === uid && event !== 'SIGNED_OUT') return;
      const previous = currentUid.current;
      currentUid.current = uid;
      setSupaUser(u);
      setAuthReady(true);
      if ((previous && previous !== uid) || (timerStateRef.current.ownerId && timerStateRef.current.ownerId !== uid)) {
        resetActiveTimer('up');
        setTab('focus');
        setUserName(''); setPhotoUrl(null); setIsAdmin(false);
        setAvatarIdx(0); setDailyGoalMin(DEFAULT_DAILY_GOAL_MINUTES);
        setSessions([]); setTasks([]); setCourses([]); setRooms([]); setFriends([]);
        setActiveRoom(null); setChatMsgs([]); setIncomingRequests([]); setOutgoingRequests([]);
        setFriendPresenceMap({});
        setActiveTaskId(null); setActiveSkill(null); setMiniPlayer(null);
        setTopBanner(null); setReceipt(null); setUndoTask(null);
        setRoomsModalOpen(false); setFriendsModalOpen(false); setUploadCourseOpen(false);
        if (event !== 'PASSWORD_RECOVERY') setRecovering(false);
        loggedLoginRef.current = null;
      }
      if (u) {
        setTasks(loadStore(`tasks_${u.id}`, []));
        setSessions(loadStore(`sessions_${u.id}`, []));
        setAuth('app');
        setAuthGateOpen(false);
      } else if (event === 'SIGNED_OUT' || previous) {
        setPendingAction(null);
        setAuth('app');
      }
      if (!u) {
        setTasks(loadStore('guest_tasks', []));
        setSessions(loadStore('guest_sessions', []));
      }
      // Run additional SDK calls outside the auth callback lock.
      clearTimeout(deferred);
      deferred = setTimeout(() => void hydrateUserData(u), 0);
    });
    return () => {
      clearTimeout(deferred);
      clearTimeout(fallback);
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb || !Capacitor.isNativePlatform()) return;
    let disposed = false;
    let lastCode = '';
    const open = async (raw?: string) => {
      if (!raw || disposed || !raw.startsWith(NATIVE_CALLBACK)) return;
      const failure = () => showToast(langRef.current === 'ar' ? 'تعذّر الدخول. جرّب رابط جديد.' : 'Sign-in failed. Try a new link.');
      try {
        const url = new URL(raw);
        if (url.protocol + '//' + url.host + url.pathname !== NATIVE_CALLBACK) return;
        const code = url.searchParams.get('code');
        if (!code) return failure();
        if (code === lastCode) return;
        lastCode = code;
        const { error } = await sb.auth.exchangeCodeForSession(code);
        if (!disposed && error) failure();
      } catch {
        if (!disposed) failure();
      }
    };
    const handle = CapApp.addListener('appUrlOpen', e => void open(e.url));
    void CapApp.getLaunchUrl().then(launch => open(launch?.url));
    return () => { disposed = true; void handle.then(h => h.remove()); };
  }, []);

  // 2. Auto-join pending ?invite=... once authenticated
  useEffect(() => {
    if (supaUser && pendingInvite) {
      const code = pendingInvite;
      setPendingInvite(null);
      resolveInviteRoom(supaUser, code, lang).then((room) => {
        if (currentUid.current !== supaUser.id) return;
        if (!room) return showToast(lang === 'ar' ? 'تعذّر فتح الدعوة' : 'Could not open invite');
        history.replaceState(null, '', location.pathname);
        setActiveRoom(room);
        setRooms((prev) => (prev.some((r) => r.id === room.id) ? prev : [room, ...prev]));
        setTab('lounge');
        setAuth('app');
        showToast(TXT[lang].inviteJoinedToast.replace('{c}', code.slice(0, 10)));
      });
    }
  }, [supaUser, pendingInvite, lang]);

  // 3. Sync RTL/LTR when user toggles language (never overwrite theme on mount)
  useEffect(() => {
    if (!themeHydratedRef.current) return;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    syncFocusBlockerLang(lang);
    saveStore('lang', lang);
  }, [lang]);

  // Active Heartbeat every 2 minutes + whenever starting a focus session
  useEffect(() => {
    if (!supaUser || auth !== 'app') return;
    sendActiveHeartbeat(supaUser);
    const id = setInterval(() => sendActiveHeartbeat(supaUser), 120_000);
    return () => clearInterval(id);
  }, [supaUser, auth, run]);

  // 3b. Bi-Directional Realtime Sync (focuzzz-study.vercel.app <-> focuzzz-web.vercel.app / APK)
  // Subscribes to postgres_changes + silently refetches on visibilitychange/focus
  useEffect(() => {
    if (!supaUser) return;
    const u = supaUser;
    let disposed = false;
    let lastSyncAt = 0;

    const refreshAll = async (force = false) => {
      const now = Date.now();
      if (!navigator.onLine || (!force && now - lastSyncAt < 4000)) return;
      lastSyncAt = now;
      void flushPending(u);
      const [profile, sess, userTasks, catalog] = await Promise.all([
        loadUserProfile(u),
        loadStudySessions(u),
        loadTasks(u),
        loadSyncedCourses(u),
      ]);
      if (disposed) return;
      setIsAdmin(profile.isAdmin === true);
      setUserName(profile.displayName);
      setPhotoUrl(profile.avatarUrl || null);
      setDailyGoalMin(profile.dailyGoalMinutes);
      setSessions(loadStore(`sessions_${u.id}`, sess));
      setTasks(loadStore(`tasks_${u.id}`, userTasks));
      setCourses(loadStore(`courses_${u.id}`, catalog));
    };

    const unsub = subscribeUserRealtimeSync(u.id, {
      onSessionsChange: () => {
        loadStudySessions(u).then(rows => { if (!disposed) setSessions(rows); });
      },
      onProfileChange: () => {
        loadUserProfile(u).then((p) => {
          if (disposed) return;
          setIsAdmin(p.isAdmin === true);
          setUserName(p.displayName);
          setPhotoUrl(p.avatarUrl || null);
          setDailyGoalMin(p.dailyGoalMinutes);
        });
      },
      onTasksChange: () => {
        loadTasks(u).then(rows => { if (!disposed) setTasks(rows); });
      },
      onCoursesChange: () => {
        loadSyncedCourses(u).then(rows => { if (!disposed) setCourses(rows); });
      },
    });

    const unsubFriendsDb = subscribeFriendshipsChanges(u.id, () => {
      loadRealFriends(u).then((nextFriends) => {
        if (disposed) return;
        setFriends((prev) => {
          const prevIncomingIds = new Set(
            prev.filter((f) => f.friendshipStatus === 'pending_incoming').map((f) => f.id)
          );
          const brandNew = nextFriends.find(
            (f) => f.friendshipStatus === 'pending_incoming' && !prevIncomingIds.has(f.id)
          );
          if (brandNew) {
            const curLang = langRef.current;
            showBanner({
              type: 'friend',
              text:
                curLang === 'ar'
                  ? `👋 ${brandNew.name} أرسل لك طلب صداقة`
                  : `👋 ${brandNew.name} sent you a friend request`,
            });
          }
          return nextFriends;
        });
      });
    });

    friendPresenceInitRef.current = false;
    prevFriendStudyingRef.current = {};
    const initialFriendStatus: FriendLivePresence['status'] =
      runRef.current && sessionType === 'focus' && privacy.broadcastLive
        ? 'studying'
        : runRef.current && sessionType === 'break'
          ? 'break'
          : 'online';

    const friendsPresence = subscribeGlobalFriendsPresence(
      u.id,
      {
        userId: u.id,
        name: userName || u.email?.split('@')[0] || 'Student',
        avatarUrl: photoUrl,
        status: initialFriendStatus,
        roomId: privacy.broadcastLive ? activeRoom?.id : null,
        roomName: privacy.broadcastLive ? activeRoom?.name : null,
        startedAt: initialFriendStatus === 'studying' ? Date.now() : undefined,
      },
      (map) => {
        setFriendPresenceMap(map);
        const acceptedFriends = friendsRef.current.filter((f) => f.friendshipStatus === 'accepted');

        if (!friendPresenceInitRef.current) {
          friendPresenceInitRef.current = true;
          const seed: Record<string, number> = {};
          for (const f of acceptedFriends) {
            const live = map[f.userId];
            if (live?.status === 'studying') {
              seed[f.userId] = live.startedAt || Date.now();
            }
          }
          prevFriendStudyingRef.current = seed;
          return;
        }

        const prevMap = prevFriendStudyingRef.current;
        const nextMap: Record<string, number> = {};
        for (const f of acceptedFriends) {
          const live = map[f.userId];
          if (live?.status === 'studying') {
            const stamp = live.startedAt || 1;
            nextMap[f.userId] = stamp;
            const prevStamp = prevMap[f.userId];
            if (!prevStamp || (live.startedAt && live.startedAt > prevStamp)) {
              if (!muteFriendAlertsRef.current) {
                const curLang = langRef.current;
                const copy = TXT[curLang];
                const bannerText = live.roomName
                  ? copy.friendStartedInRoom.replace('{n}', f.name).replace('{r}', live.roomName)
                  : copy.friendStartedStudying.replace('{n}', f.name);
                showBanner({
                  type: 'friend',
                  text: bannerText,
                  roomId: live.roomId || undefined,
                  roomName: live.roomName || undefined,
                });
                dispatchFriendStudyingNotification({
                  friendId: f.userId,
                  friendName: f.name,
                  lang: curLang,
                  roomName: live.roomName || undefined,
                });
              }
            }
          }
        }
        prevFriendStudyingRef.current = nextMap;
      }
    );
    friendsPresenceRef.current = friendsPresence;

    // Battery-friendly background sync: pause polling completely while hidden; sync once on visibilitychange
    let pollId: ReturnType<typeof setInterval> | null = null;
    const startPoll = () => {
      if (pollId) return;
      pollId = setInterval(() => {
        if (!document.hidden) refreshAll(false);
      }, 15_000);
    };
    const stopPoll = () => {
      if (pollId) {
        clearInterval(pollId);
        pollId = null;
      }
    };

    const onVis = () => {
      if (document.hidden) {
        stopPoll();
      } else {
        refreshAll(false);
        startPoll();
      }
    };
    const onWinFocus = () => refreshAll(false);

    if (!document.hidden) startPoll();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onWinFocus);

    return () => {
      disposed = true;
      unsub();
      unsubFriendsDb();
      friendsPresence.unsubscribe();
      friendsPresenceRef.current = null;
      stopPoll();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onWinFocus);
    };
  }, [supaUser?.id]);

  useEffect(() => {
    if (!supaUser || (tab !== 'lounge' && !roomsModalOpen)) return;
    let disposed = false;
    let busy = false;
    const refresh = async () => {
      if (busy || document.hidden || !navigator.onLine) return;
      busy = true;
      const result = await loadRoomJoinRequests(supaUser);
      busy = false;
      if (disposed || !result.ok) return;
      setRooms(result.rooms);
      setIncomingRequests(result.incoming);
      setOutgoingRequests(result.outgoing);
      setActiveRoom(active => active && result.rooms.some(r => r.id === active.id && !r.requiresApproval) ? active : null);
    };
    void refresh();
    const interval = setInterval(refresh, 15000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      disposed = true;
      clearInterval(interval);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [supaUser?.id, tab, roomsModalOpen]);

  // 4. Load 180-day room chat & subscribe to Supabase Realtime Presence/Broadcast for activeRoom
  useEffect(() => {
    if (!supaUser || auth !== 'app' || !activeRoom) {
      realtimeRef.current?.unsubscribe();
      realtimeRef.current = null;
      setDbRoomMembers([]);
      setLivePeers([]);
      loggedRoomJoinRef.current = null;
      return;
    }

    let disposed = false;
    setChatMsgs([]);
    setDbRoomMembers([]);
    setLivePeers([]);
    const refreshRoomMembers = () => {
      loadRoomMembersFromDb(activeRoom.id, supaUser.id).then(rows => {
        if (!disposed) setDbRoomMembers(rows);
      });
    };
    refreshRoomMembers();
    const unsubMembers = subscribeRoomMembersChanges(activeRoom.id, refreshRoomMembers);
    const refreshChat = () => {
      if (document.hidden || !navigator.onLine) return;
      const initial = new Set(chatRef.current.map(m => m.id));
      void loadRoomMessages180d(activeRoom.id).then(history => {
        if (disposed || !history.length) return;
        setChatMsgs(live => {
          const known = new Map(live.map(message => [message.id, message]));
          // Keep newer broadcasts that arrived while the history request was in flight.
          const recent = live.filter(message => !initial.has(message.id) && !history.some(h => h.id === message.id));
          return [...history.map(message => known.get(message.id) || message), ...recent].slice(-100);
        });
      });
    };
    refreshChat();
    const chatPoll = setInterval(refreshChat, 20000);
    window.addEventListener('online', refreshChat);
    document.addEventListener('visibilitychange', refreshChat);

    const myName = userName || supaUser.email?.split('@')[0] || TXT[lang].you;
    const sub = subscribeToStudyRoom(
      activeRoom.id,
      {
        userId: supaUser.id,
        name: myName,
        avatarUrl: photoUrl,
        avatarIdx,
        status: run && sessionType === 'focus' && privacy.broadcastLive ? 'studying' : 'break',
        elapsedSec: privacy.broadcastLive && sessionType === 'focus' ? elapsed : 0,
        hideRank: privacy.hideRank,
        taskTitle: privacy.broadcastLive && activeTaskId ? tasks.find((t) => t.id === activeTaskId)?.title || '' : '',
        joinedAt: Date.now(),
      },
      {
        onPresenceSync: (peers) => {
          if (disposed) return;
          setLivePeers(peers);
          const joinKey = `${supaUser.id}:${activeRoom.id}`;
          if (loggedRoomJoinRef.current !== joinKey && peers.length > 0) {
            loggedRoomJoinRef.current = joinKey;
            const others = peers.filter((p) => p.userId !== supaUser.id);
            logActivityEvent(supaUser, {
              eventType: 'room_joined',
              userName: myName,
              userAvatarUrl: photoUrl,
              roomId: activeRoom.id,
              roomName: activeRoom.name,
              coPresentUserIds: others.map((o) => o.userId),
              coPresentNames: others.map((o) => o.name),
            });
          }
        },
        onChatBroadcast: refreshChat,
        onWarmthBroadcast: (fromName, toName) => {
          if (!(runRef.current && autoMuteRef.current)) {
            showToast(`✦ ${fromName} → ${toName}`);
          }
        },
        onCapacityExceeded: () => showToast(TXT[lang].roomFullToast),
      }
    );

    realtimeRef.current = sub;
    return () => {
      disposed = true;
      clearInterval(chatPoll);
      window.removeEventListener('online', refreshChat);
      document.removeEventListener('visibilitychange', refreshChat);
      unsubMembers();
      sub.unsubscribe();
      realtimeRef.current = null;
    };
  }, [supaUser, auth, activeRoom?.id]);

  // Update Realtime presence when desk-lamp status, photo, hideRank, or active task changes
  useEffect(() => {
    realtimeRef.current?.updatePresence({
      name: userName || L.you,
      avatarUrl: photoUrl,
      avatarIdx,
      status: run && sessionType === 'focus' && privacy.broadcastLive ? 'studying' : 'break',
      elapsedSec: privacy.broadcastLive && sessionType === 'focus' ? elapsed : 0,
      hideRank: privacy.hideRank,
      taskTitle: privacy.broadcastLive && activeTaskId ? tasks.find((t) => t.id === activeTaskId)?.title || '' : '',
    });
  }, [run, sessionType, privacy.broadcastLive, privacy.hideRank, activeTaskId, photoUrl, avatarIdx, userName]);

  // Keep global Friends Live Presence in sync with focus state & active room
  const focusStartedStampRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!supaUser || !friendsPresenceRef.current) return;
    const isFocusing = run && sessionType === 'focus' && privacy.broadcastLive;
    if (isFocusing) {
      if (!focusStartedStampRef.current) focusStartedStampRef.current = Date.now();
    } else {
      focusStartedStampRef.current = undefined;
    }
    const status: FriendLivePresence['status'] = isFocusing
      ? 'studying'
      : run && sessionType === 'break'
        ? 'break'
        : 'online';
    friendsPresenceRef.current.updatePresence({
      userId: supaUser.id,
      name: userName || supaUser.email?.split('@')[0] || 'Student',
      avatarUrl: photoUrl,
      status,
      roomId: privacy.broadcastLive ? activeRoom?.id : null,
      roomName: privacy.broadcastLive ? activeRoom?.name : null,
      taskTitle: privacy.broadcastLive && activeTaskId ? tasks.find((t) => t.id === activeTaskId)?.title || '' : privacy.broadcastLive ? activeSkill || '' : '',
      startedAt: focusStartedStampRef.current,
    });
  }, [supaUser, run, sessionType, privacy.broadcastLive, activeRoom, activeTaskId, activeSkill, userName, photoUrl]);

  const liveFriends = useMemo<FriendItem[]>(() => {
    const merged = friends.map((f) => {
      if (f.friendshipStatus !== 'accepted') return f;
      const live = friendPresenceMap[f.userId];
      if (!live) return f;
      return {
        ...f,
        status: live.status,
        roomId: live.roomId || f.roomId,
        roomName: live.roomName || f.roomName,
        taskTitle: live.taskTitle || f.taskTitle,
      };
    });
    const statusWeight: Record<FriendItem['status'], number> = {
      studying: 0,
      online: 1,
      break: 2,
      offline: 3,
    };
    const fsWeight: Record<FriendItem['friendshipStatus'], number> = {
      pending_incoming: 0,
      accepted: 1,
      pending_outgoing: 2,
    };
    return [...merged].sort((a, b) => {
      if (fsWeight[a.friendshipStatus] !== fsWeight[b.friendshipStatus]) {
        return fsWeight[a.friendshipStatus] - fsWeight[b.friendshipStatus];
      }
      return statusWeight[a.status] - statusWeight[b.status];
    });
  }, [friends, friendPresenceMap]);

  // 5. Hydrate persisted timestamp timer on mount (survives reloads & device sleep)
  useEffect(() => {
    const saved = loadPersistedTimer();
    if (!saved || (saved.ownerId && saved.ownerId !== cachedAccountId())) return;
    timerStateRef.current = saved;
    setMode(saved.mode);
    setActiveTaskId(saved.activeTaskId);
    setActiveSkill(
      saved.sessionType !== 'break' && saved.activeSkill && /break|استراحة/i.test(saved.activeSkill)
        ? null
        : saved.activeSkill
    );
    setSessionType(saved.sessionType === 'break' ? 'break' : 'focus');
    setInterruptions(saved.interruptions);
    const snap = computeTimerSnapshot(saved, Date.now());
    setElapsed(snap.elapsedSec);
    setRem(saved.mode === 'up' ? 0 : snap.remSec);
    if (snap.finished) {
      setRun(false);
      setStopped(true);
    } else {
      setRun(saved.run);
      setStopped(saved.stopped);
    }
  }, []);

  const notificationTask = tasks.find(t => t.id === activeTaskId)?.title || activeSkill || '';
  const refreshNotification = (hidden: boolean) => {
    const current = timerStateRef.current;
    if (!current.run) return;
    const label = tasksRef.current.find(t => t.id === current.activeTaskId)?.title || current.activeSkill || '';
    void syncTimerNotifications(current, langRef.current, label, hidden);
  };

  // Android keeps one silent clock visible, including during foreground study.
  // Web cards are snapshots and are shown only while away.
  useEffect(() => {
    if (authReady && auth === 'app' && run) refreshNotification(document.hidden);
  }, [authReady, auth, run, mode, sessionType, notificationTask, lang, theme]);

  // Helper: update persisted timer state & sync React UI
  const commitTimerState = (next: PersistedTimerState) => {
    timerStateRef.current = next;
    savePersistedTimer(next);
    const snap = computeTimerSnapshot(next, Date.now());
    setElapsed(snap.elapsedSec);
    setMode(next.mode);
    setRun(next.run);
    setStopped(next.stopped);
    setSessionType(next.sessionType === 'break' ? 'break' : 'focus');
    setRem(next.mode === 'up' ? 0 : snap.remSec);
    setInterruptions(next.interruptions);
  };

  const startOrResumeTimer = (overrides?: {
    nextMode?: TimerMode;
    resetElapsed?: boolean;
    taskId?: string | null;
    skill?: string | null;
    sessionType?: 'focus' | 'break';
  }) => {
    finishingRef.current = false;
    // Immediately check & request notification permission inside the Start click gesture
    const permPromise = requestNotificationPermission();
    const cur = timerStateRef.current;
    const nextMode = overrides?.nextMode !== undefined ? overrides.nextMode : cur.mode;
    const reset = Boolean(overrides?.resetElapsed);
    const nextPausedMs = reset ? 0 : cur.pausedElapsedMs;
    const nextTargetMs = nextMode === 'up' ? null : nextMode * 60_000;
    const nextTaskId = overrides?.taskId !== undefined ? overrides.taskId : activeTaskId;
    const nextSkill = overrides?.skill !== undefined ? overrides.skill : activeSkill;
    const nextType: 'focus' | 'break' = overrides?.sessionType ?? (reset ? 'focus' : cur.sessionType ?? 'focus');

    const now = Date.now();
    commitTimerState({
      sessionId: reset || !cur.sessionId ? crypto.randomUUID() : cur.sessionId,
      ownerId: localOwner?.id ?? null,
      mode: nextMode,
      sessionType: nextType,
      run: true,
      stopped: false,
      startTime: now,
      pausedElapsedMs: nextPausedMs,
      targetDurationMs: nextTargetMs,
      activeTaskId: nextTaskId,
      activeSkill: nextSkill,
      interruptions: reset ? 0 : cur.interruptions,
      wasInterrupted: reset ? false : cur.wasInterrupted,
    });

    void permPromise.then(granted => {
      if (granted && timerStateRef.current.startTime === now) refreshNotification(document.hidden);
    });
  };

  const pauseActiveTimer = () => {
    const cur = timerStateRef.current;
    if (!cur.run) return;
    void syncTimerNotifications(null, langRef.current, '', false);
    const snap = computeTimerSnapshot(cur, Date.now());
    commitTimerState({
      ...cur,
      run: false,
      stopped: true,
      startTime: null,
      pausedElapsedMs: snap.totalElapsedMs,
    });
  };

  const resetActiveTimer = (nextMode: TimerMode = mode) => {
    if (!finishingRef.current) void syncTimerNotifications(null, langRef.current, '', false);
    finishingRef.current = false;
    clearPersistedTimer();
    const targetMs = nextMode === 'up' ? null : nextMode * 60_000;
    timerStateRef.current = {
      mode: nextMode,
      sessionType: 'focus',
      run: false,
      stopped: false,
      startTime: null,
      pausedElapsedMs: 0,
      targetDurationMs: targetMs,
      activeTaskId,
      activeSkill,
      interruptions: 0,
      wasInterrupted: false,
    };
    setMode(nextMode);
    setSessionType('focus');
    setRun(false);
    setStopped(false);
    setElapsed(0);
    setRem(nextMode === 'up' ? 0 : nextMode * 60);
    setInterruptions(0);
  };

  // Screen Wake Lock management during active Deep Focus Mode
  useEffect(() => {
    let cancelled = false;
    const syncWakeLock = async () => {
      if (auth === 'app' && run && keepAwake) {
        if (!wakeLockRef.current) {
          const ctrl = await acquireScreenWakeLock();
          if (!cancelled && ctrl) {
            wakeLockRef.current = ctrl;
            setWakeLockActive(true);
          } else if (ctrl) {
            ctrl.release();
          }
        }
      } else if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        if (!cancelled) setWakeLockActive(false);
      }
    };
    syncWakeLock();
    return () => {
      cancelled = true;
    };
  }, [auth, run, keepAwake]);

  useEffect(() => {
    return () => {
      wakeLockRef.current?.release();
      wakeLockRef.current = null;
      ambientAudio.dispose();
    };
  }, []);

  // Procedural Web Audio Ambient Sound Engine (Rain / Deep Orbit / Quiet Library / Warm Café)
  useEffect(() => {
    if (lofi && auth === 'app') {
      ambientAudio.start(mood, ambientVol);
    } else {
      ambientAudio.stop();
    }
  }, [lofi, mood, auth]);

  useEffect(() => {
    ambientAudio.setVolume(ambientVol);
  }, [ambientVol]);

  // Battery-friendly 1000ms timestamp-delta ticker (pauses UI interval completely while document.hidden)
  useEffect(() => {
    if (auth !== 'app' || !authReady) return;

    const tickFromClock = (fromResume = false) => {
      const cur = timerStateRef.current;
      if (!cur.run) return;
      const snap = computeTimerSnapshot(cur, Date.now());
      setElapsed(snap.elapsedSec);
      if (cur.mode !== 'up') setRem(snap.remSec);

      if (snap.finished && !finishingRef.current) {
        finishingRef.current = true;
        finishedAt.current = (cur.startTime ?? Date.now()) + (cur.targetDurationMs ?? 0) - cur.pausedElapsedMs;
        void completeTimerNotification(cur, langRef.current);
        commitTimerState({
          ...cur,
          run: false,
          stopped: true,
          startTime: null,
          pausedElapsedMs: cur.targetDurationMs ?? snap.totalElapsedMs,
        });
        if (fromResume) {
          showToast(TXT[lang].autoFinishedToast);
        }
        finishLatest.current();
      }
    };

    let tickId: ReturnType<typeof setInterval> | null = null;
    const startTicker = () => {
      if (tickId) return;
      tickId = setInterval(() => {
        if (document.hidden) return;
        tickFromClock(false);
        setLivePeers((prev) =>
          prev.length > 0 ? prev.map((p) => (p.status === 'studying' ? { ...p, elapsedSec: p.elapsedSec + 1 } : p)) : prev
        );
      }, 1000);
    };
    const stopTicker = () => {
      if (tickId) {
        clearInterval(tickId);
        tickId = null;
      }
    };

    const handleBackgrounded = () => {
      if (isBackgroundedRef.current) return;
      isBackgroundedRef.current = true;
      stopTicker();
      const cur = timerStateRef.current;
      if (cur.run) refreshNotification(true);

      // Gentle local notification reminder if user leaves/backgrounds app while a lesson video is unfinished
      const activeVid = miniPlayerRef.current;
      if (activeVid) {
        const vp = videoProgressRef.current[activeVid.videoId];
        const pct = vp?.percent ?? 0;
        const done = Boolean(vp?.completed || pct >= 90);
        if (!done) {
          const curLang = langRef.current;
          const title =
            curLang === 'ar' ? 'فيديو الدرس لسه مخلصش 🐾' : "Lesson video isn't finished yet 🐾";
          const body =
            curLang === 'ar'
              ? `ارجع كمّل «${activeVid.title}» (${pct}% مكتمل)`
              : `Come back to finish “${activeVid.title}” (${pct}% watched)`;
          dispatchFocusNotification(title, body, { tag: 'focuzzz-unfinished-video', urgent: false }).catch(() => {});
        }
      }

      // Optional Strict Focus Lock (OFF by default): only remind/log if user opted in
      if (cur.run && cur.sessionType === 'focus' && strictFocusLockRef.current) {
        const updated: PersistedTimerState = {
          ...cur,
          interruptions: cur.interruptions + 1,
          wasInterrupted: true,
        };
        timerStateRef.current = updated;
        savePersistedTimer(updated);
        setInterruptions(updated.interruptions);
        dispatchFocusNotification(TXT[lang].returnToStudyTitle, TXT[lang].returnToStudyBody, {
          tag: 'focuzzz-return',
          urgent: true,
        });
      }
    };

    const handleForegrounded = () => {
      isBackgroundedRef.current = false;
      tickFromClock(true);
      refreshNotification(false);
      startTicker();
      const cur = timerStateRef.current;
      if (cur.run && keepAwake && !wakeLockRef.current) {
        acquireScreenWakeLock().then((ctrl) => {
          if (ctrl) {
            wakeLockRef.current = ctrl;
            setWakeLockActive(true);
          }
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) handleBackgrounded();
      else handleForegrounded();
    };

    const handleWindowFocus = () => {
      if (!document.hidden) handleForegrounded();
    };

    if (!document.hidden) startTicker();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    // Native Android/Capacitor appStateChange hook for reliable background/foreground detection
    let disposed = false;
    let capListenerHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) handleBackgrounded();
        else handleForegrounded();
      })
        .then((h) => {
          if (disposed) void h.remove();
          else capListenerHandle = h;
        })
        .catch(() => {});
    }

    // Immediate catch-up check on mount/effect start
    tickFromClock(true);

    return () => {
      stopTicker();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
      disposed = true;
      capListenerHandle?.remove().catch(() => {});
    };
  }, [auth, authReady, lang, keepAwake]);

  const roomMembers: RoomMember[] = useMemo(
    () =>
      dbRoomMembers.length > 0
        ? mergeRoomMembers(dbRoomMembers, livePeers, supaUser?.id || null)
        : presenceToRoomMembers(livePeers, supaUser?.id || null),
    [dbRoomMembers, livePeers, supaUser]
  );

  const activeTask = activeTaskId ? tasks.find((t) => t.id === activeTaskId) || null : null;

    const resolveActiveLessonRaw = (): MiniPlayerLesson | null => {
    if (activeTask?.lessonId) {
      const builtIn = ALL_LESSONS.find((l) => l.id === activeTask.lessonId);
      if (builtIn) {
        return { videoId: builtIn.videoId, title: builtIn.title[lang], channel: builtIn.channel, url: builtIn.url };
      }
      const cc = courses.find((c) => c.id === activeTask.lessonId);
      if (cc) {
        return { videoId: cc.videoId, title: cc.title, channel: cc.author, url: cc.url };
      }
    }
    if (activeTask?.ytUrl?.trim()) {
      return {
        videoId: extractYouTubeId(activeTask.ytUrl),
        title: L.customYt,
        channel: 'YouTube',
        url: activeTask.ytUrl.trim(),
      };
    }
    return null;
  };

  const resolveActiveLesson = (): MiniPlayerLesson | null => {
    const l = resolveActiveLessonRaw();
    return l && l.videoId ? l : null;
  };

  const requireAuth = (action: 'lounge' | 'friends' | 'upload', onAllowed: () => void) => {
    if (isGuest) {
      setPendingAction(action);
      setAuthGateOpen(true);
      return;
    }
    onAllowed();
  };

  const handleOpenMiniPlayer = (lesson: MiniPlayerLesson) => {
    setMiniPlayer(lesson);
    if (!activeTaskId) {
      setActiveSkill(lesson.title);
    }
    setTab('focus');

    requestAnimationFrame(() => {
      mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  const handleVideoPlay = (lesson: MiniPlayerLesson) => {
    const label = activeTaskId ? undefined : lesson.title;
    if (!activeTaskId) {
      setActiveSkill(lesson.title);
    }
    if (!runRef.current) {
      startOrResumeTimer({
        sessionType: 'focus',
        skill: label,
      });
    }
  };

  const handleVideoPause = (_lesson: MiniPlayerLesson) => {
    if (runRef.current) {
      pauseActiveTimer();
    }
  };

  const handleVideoEnd = (lesson: MiniPlayerLesson) => {
    if (runRef.current) {
      pauseActiveTimer();
    }
    showBanner({
      type: 'task',
      text:
        lang === 'ar'
          ? `✦ اكتمل فيديو «${lesson.title}»! يمكنك الآن إنهاء المهمة`
          : `✦ Finished watching “${lesson.title}”! You can now mark the task complete`,
    });
  };

  const handleVideoProgress = (
    lesson: MiniPlayerLesson,
    watchedSec: number,
    durationSec: number,
    completed: boolean
  ) => {
    const safeDur = Math.max(0, durationSec);
    const safeWatched = Math.max(0, watchedSec);
    const pct = safeDur > 0 ? Math.min(100, Math.round((safeWatched / safeDur) * 100)) : completed ? 100 : 0;
    const isDone = Boolean(completed || pct >= 90);

    setVideoProgressMap((prev) => {
      const existing = prev[lesson.videoId];
      const bestWatched = Math.max(safeWatched, existing?.watchedSec ?? 0);
      const bestDur = safeDur || existing?.durationSec || 0;
      const bestPct = bestDur > 0 ? Math.min(100, Math.round((bestWatched / bestDur) * 100)) : Math.max(pct, existing?.percent ?? 0);
      const bestDone = Boolean(isDone || existing?.completed || bestPct >= 90);
      if (
        existing &&
        Math.floor(existing.watchedSec) === Math.floor(bestWatched) &&
        Math.floor(existing.durationSec) === Math.floor(bestDur) &&
        existing.completed === bestDone
      ) {
        return prev;
      }
      const nextMap: Record<string, VideoWatchProgress> = {
        ...prev,
        [lesson.videoId]: {
          watchedSec: bestWatched,
          durationSec: bestDur,
          percent: bestDone ? Math.max(bestPct, 90) : bestPct,
          completed: bestDone,
          updatedAt: new Date().toISOString(),
        },
      };
      saveStore(`video_progress_${supaUser?.id || 'guest'}`, nextMap);
      return nextMap;
    });

    setTasks((prevTasks) => {
      let changed = false;
      const nextTasks = prevTasks.map((t) => {
        const linkedVid =
          (t.lessonId ? ALL_LESSONS.find((l) => l.id === t.lessonId)?.videoId || courses.find((c) => c.id === t.lessonId)?.videoId : null) ||
          (t.ytUrl ? extractYouTubeId(t.ytUrl) : null);
        if (linkedVid !== lesson.videoId) return t;
        const bestWatched = Math.max(safeWatched, t.watchedSec ?? 0);
        const bestDur = safeDur || t.durationSec || 0;
        const bestDone = Boolean(isDone || t.videoCompleted || (bestDur > 0 && bestWatched / bestDur >= 0.9));
        if (
          Math.floor(t.watchedSec ?? 0) === Math.floor(bestWatched) &&
          Math.floor(t.durationSec ?? 0) === Math.floor(bestDur) &&
          Boolean(t.videoCompleted) === bestDone
        ) {
          return t;
        }
        changed = true;
        return { ...t, watchedSec: bestWatched, durationSec: bestDur, videoCompleted: bestDone };
      });
      if (changed) {
        saveStore(localOwner ? `tasks_${localOwner.id}` : 'guest_tasks', nextTasks);
      }
      return changed ? nextTasks : prevTasks;
    });
  };

  const handleWarnUnfinishedExit = (_lesson: MiniPlayerLesson, percent: number) => {
    showBanner({
      type: 'task',
      text:
        lang === 'ar'
          ? `الفيديو لسه مخلصش (${percent}%)! اضغط مطوّلاً 3 ثواني للخروج`
          : `Video isn't finished yet (${percent}%)! Hold for 3 seconds to exit.`,
    });
  };

  const showVideoLockedHint = (percent: number) => {
    showToast(
      lang === 'ar'
        ? `🔒 أكمل مشاهدة الفيديو أولاً لإنهاء المهمة (${percent}%)`
        : `🔒 Finish watching the video first to complete (${percent}%)`
    );
  };

  const handleStartTask = (task: TaskItem) => {
    if (activeTaskId === task.id && stopped) {
      setTab('focus');
      startOrResumeTimer();
      return;
    }
    if (elapsed > 0 && !window.confirm(lang === 'ar' ? 'بدء مهمة جديدة هيلغي الوقت الحالي. تكمّل؟' : 'Discard the current timer and start this task?')) return;
    setActiveTaskId(task.id);
    setActiveSkill(null);
    setTab('focus');
    startOrResumeTimer({ nextMode: 'up', resetElapsed: true, taskId: task.id, skill: null });
  };

  const handleFinishTask = (automatic = false) => {
    const cur = timerStateRef.current;
    if (!automatic && finishingRef.current) return;
    let markDone = cur.sessionType !== 'break';
    const activeLessonObj = markDone ? resolveActiveLesson() : null;
    if (activeLessonObj?.videoId) {
      const vp = videoProgressMap[activeLessonObj.videoId];
      const pct = vp?.percent ?? 0;
      const done = Boolean(vp?.completed || pct >= 90);
      if (!done) {
        showVideoLockedHint(pct);
        if (!automatic) return;
        markDone = false;
      }
    }
    finishingRef.current = automatic;
    const snap = computeTimerSnapshot(cur, Date.now());
    const durationSeconds = Math.max(0, snap.elapsedSec);
    const loggedMin = Math.floor(durationSeconds / 60);
    const isBreak = cur.sessionType === 'break';
    const skillLabel =
      activeSkill && (isBreak || !/break|استراحة/i.test(activeSkill)) ? activeSkill : null;
    const title = activeTask
      ? activeTask.title
      : skillLabel || (cur.mode === 'up' ? L.countUp : `${cur.mode}m Pomodoro`);
    if (markDone && activeTask) {
      const updatedTask = { ...activeTask, done: true };
      const nextTasks = tasks.map((t) => (t.id === activeTask.id ? updatedTask : t));
      setTasks(nextTasks);
      void saveTaskItem(localOwner, updatedTask, nextTasks);
    }

    // Never inflate focus: sessions under 60s are not logged (task is still marked done above if applicable)
    if (durationSeconds < 60) {
      resetActiveTimer(cur.mode);
      setActiveTaskId(null);
      setActiveSkill(null);
      showToast(L.sessionTooShort);
      return;
    }

    const record: FocusSessionRecord = {
      id: cur.sessionId || crypto.randomUUID(),
      title,
      durationSeconds,
      durationMin: loggedMin,
      sessionType: isBreak ? 'break' : 'focus',
      taskId: activeTask?.id,
      skill: activeTask?.skill || skillLabel || undefined,
      completedAt: new Date(automatic && finishedAt.current ? finishedAt.current : Date.now()).toISOString(),
    };
    const saved = persistStudySession(localOwner, record);
    if (!saved) {
      finishingRef.current = false;
      showToast(lang === 'ar' ? 'التخزين ممتلئ. وفر مساحة وحاول حفظ الجلسة تاني.' : 'Storage full. Free space and finish again.');
      return;
    }
    const updatedSessions = saved.sessions;
    setSessions(updatedSessions);
    if (isBreak) {
      resetActiveTimer(cur.mode);
      setActiveTaskId(null);
      setActiveSkill(null);
      showToast(L.breakDone);
      return;
    }
    if (supaUser) {
      logActivityEvent(supaUser, {
        eventType: 'focus_session_completed',
        userName: userName || supaUser.email?.split('@')[0] || L.you,
        userAvatarUrl: photoUrl,
        roomId: activeRoom?.id || null,
        roomName: activeRoom?.name || null,
        durationMinutes: loggedMin,
      });
    }
    const nextStats = computeFocusStats(updatedSessions, dailyGoalMin);

    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    resetActiveTimer(cur.mode);
    setActiveTaskId(null);
    setActiveSkill(null);
    setReceipt({ title, min: loggedMin, durationSec: durationSeconds, streak: nextStats.streakDays, time, shared: false });
    showBanner({
      type: 'task',
      text: L.taskBannerText.replace('{t}', title).replace('{m}', formatDurationHuman(durationSeconds, lang)),
    });
  };

  finishLatest.current = () => handleFinishTask(true);

  const handleDeleteTask = (id: string) => {
    const target = tasksRef.current.find((t) => t.id === id);
    if (!target) return;
    if (target.id === activeTaskId) {
      if (elapsed > 0 && !window.confirm(lang === 'ar' ? 'حذف المهمة هيلغي المؤقت الحالي. تكمّل؟' : 'Delete this task and discard its timer?')) return;
      resetActiveTimer('up');
      setActiveTaskId(null);
      setActiveSkill(null);
    }
    const next = tasksRef.current.filter(t => t.id !== id);
    setTasks(next);
    void deleteTaskItem(localOwner, id, next);
    const timer = setTimeout(() => {
      pendingDeletesRef.current.delete(id);
      setUndoTask(cur => cur?.id === id ? null : cur);
    }, 5000);
    pendingDeletesRef.current.set(id, timer);
    setUndoTask(target);
  };

  const handleUndoDelete = () => {
    if (!undoTask) return;
    const pending = pendingDeletesRef.current.get(undoTask.id);
    if (pending) clearTimeout(pending);
    pendingDeletesRef.current.delete(undoTask.id);
    const next = [undoTask, ...tasksRef.current.filter(t => t.id !== undoTask.id)];
    setTasks(next);
    void saveTaskItem(localOwner, undoTask, next);
    setUndoTask(null);
  };

  const handleChangeDailyGoal = (min: number) => {
    const clamped = Math.max(5, Math.min(480, Math.round(min)));
    setDailyGoalMin(clamped);
    void updateUserDailyGoal(localOwner, clamped).then(() => {
      if (!supaUser || !pendingCount(supaUser.id)) showToast(L.goalSavedToast);
    });
  };

  const enterRoom = async (room: StudyRoom, approved = false) => {
    if (!supaUser) return;
    const accepted = outgoingRequests.find(r => r.roomId === room.id)?.status === 'accepted';
    if (room.requiresApproval && room.hostId !== supaUser.id && !approved && !accepted) {
      setRoomsModalOpen(false);
      setTab('lounge');
      showToast(lang === 'ar' ? 'اطلب الانضمام من قائمة الغرف' : 'Request access in the room directory');
      return;
    }
    if (room.rules && !window.confirm((lang === 'ar' ? 'موافق على قواعد الغرفة؟' : 'Accept the room rules?') + '\n\n' + room.rules)) return;
    const ok = await joinRoomMembership(room);
    if (currentUid.current !== supaUser.id) return;
    if (!ok) return showToast(lang === 'ar' ? 'تعذّر دخول الغرفة. حاول تاني.' : 'Could not enter this room. Try again.');
    const joined = { ...room, requiresApproval: false, rules: undefined, rulesVersion: undefined };
    setRooms(prev => prev.map(r => r.id === room.id ? joined : r));
    setActiveRoom(joined);
    setLoungeSeg('members');
    setRoomsModalOpen(false);
    setTab('lounge');
    showToast(L.joinOk.replace('{r}', room.name));
  };

  const sendChat = async (msg: ChatMessage, body: string) => {
    if (!supaUser || !activeRoom) return false;
    const sub = realtimeRef.current;
    const id = await persistRoomMessage(supaUser, activeRoom.id, body);
    if (sub !== realtimeRef.current) return false;
    if (!id) {
      showToast(lang === 'ar' ? 'تعذّر الإرسال. حاول تاني.' : 'Message not sent. Please retry.');
      return false;
    }
    const saved = { ...msg, id };
    setChatMsgs(prev => prev.some(m => m.id === id) ? prev : [...prev, saved]);
    sub?.broadcastChat();
    return true;
  };

  const handleShareReceipt = () => {
    if (!receipt) return;
    requireAuth('lounge', async () => {
      if (!activeRoom) {
        showToast(lang === 'ar' ? 'ادخل غرفة الأول علشان تشارك الجلسة' : 'Join a room before sharing your session');
        return;
      }
      const newMsg: ChatMessage = {
        id: 'c-' + Date.now(),
        userId: supaUser?.id,
        senderName: userName || L.you,
        senderAvatarUrl: photoUrl,
        senderAvatarIdx: avatarIdx,
        time: receipt.time,
        ticket: { title: receipt.title, min: receipt.min, streak: receipt.streak },
      };
      if (!await sendChat(newMsg, `🎟️ ${receipt.title} (${receipt.min}m)`)) return;
      setReceipt(null);
      setTab('lounge');
      setLoungeSeg('chat');
      showToast(L.ticketShared);
    });
  };

  // Resume the requested action for email, OAuth and magic-link sessions alike.
  useEffect(() => {
    if (!supaUser || !pendingAction || recovering) return;
    if (pendingAction === 'lounge') setTab('lounge');
    else if (pendingAction === 'friends') setFriendsModalOpen(true);
    else if (pendingAction === 'upload') setUploadCourseOpen(true);
    setPendingAction(null);
  }, [supaUser, pendingAction, recovering]);

  const handleUpdateAvatar = async (url: string | null, idx: number) => {
    if (supaUser) {
      const { error } = await updateUserAvatar(supaUser, url, idx);
      if (!error) { setPhotoUrl(url); setAvatarIdx(idx); }
      showToast(error ? (lang === 'ar' ? 'تعذّر مزامنة الصورة' : 'Photo sync failed') : L.photoSavedToast);
    } else {
      setPhotoUrl(url); setAvatarIdx(idx);
      saveStore('guest_photo', url);
      saveStore('guest_av', idx);
      showToast(L.photoSavedToast);
    }
  };

  const handleUploadAvatarFile = async (file: File) => {
    if (supaUser) {
      const { avatarUrl, error } = await uploadAndSaveAvatarFile(supaUser, file, avatarIdx);
      if (avatarUrl && !error) setPhotoUrl(avatarUrl);
      showToast(error ? (lang === 'ar' ? 'تعذّر مزامنة الصورة' : 'Photo sync failed') : L.photoSavedToast);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotoUrl(reader.result);
          saveStore('guest_photo', reader.result);
          showToast(L.photoSavedToast);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  useLayoutEffect(() => { mainScrollRef.current?.scrollTo(0, 0); }, [tab]);

  const backAction = useRef<() => void>(() => {});
  backAction.current = () => {
    if (recovering) setRecovering(false);
    else if (authGateOpen) { setAuthGateOpen(false); setPendingAction(null); }
    else if (themeSheetOpen) setThemeSheetOpen(false);
    else if (uploadCourseOpen) setUploadCourseOpen(false);
    else if (friendsModalOpen) setFriendsModalOpen(false);
    else if (roomsModalOpen) setRoomsModalOpen(false);
    else if (auth !== 'app') closeAuth();
    else if (receipt) setReceipt(null);
    else if (run && !miniPlayer) showToast(L.holdToExit);
    else if (tab !== 'focus') setTab('focus');
    else if (miniPlayer) setMiniPlayer(null);
    else void CapApp.minimizeApp();
  };
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = CapApp.addListener('backButton', () => backAction.current());
    return () => { void listener.then(h => h.remove()); };
  }, []);

  const navItems: Array<{ k: TabKey; label: string; d: string }> = [
    { k: 'focus', label: L.nav.focus, d: 'M12 6v6l4 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z' },
    { k: 'tasks', label: L.nav.tasks, d: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6l1 1 2-2 M4.5 12l1 1 2-2 M4.5 18l1 1 2-2' },
    { k: 'lounge', label: L.nav.lounge, d: 'M4 20h16 M8 20v-5h8v5 M10 15l1.2-6h1.6L14 15' },
    { k: 'courses', label: L.nav.courses, d: 'M4 5h16v14H4z M10 9l5 3-5 3z' },
    { k: 'pulse', label: L.nav.pulse, d: 'M3 12h4l2.5-6 4 12 3-8 1.5 2H21' },
  ];

  const myFriendCode = supaUser ? `@${userName || supaUser.email?.split('@')[0] || supaUser.id.slice(0, 8)}` : '—';

  if (!clientReady) {
    return (
      <div className="pwa-stage">
        <div className="pwa-shell flex flex-col items-center justify-center gap-2" role="status">
          <img src="/logo.png" alt="" width={56} height={56} className="rounded-2xl" />
          <span className="font-fun text-lg font-bold">Focuzzz</span>
        </div>
      </div>
    );
  }

  return (
    <div className="pwa-stage">
      <div className={`pwa-shell flex flex-col ${run && tab === 'focus' ? 'sanctuary' : ''}`}>
        {recovering && <RecoveryForm lang={lang} onClose={() => setRecovering(false)} />}
        {/* Top Drop-Down Dynamic Notification Banner (100% theme-coordinated) */}
        {topBanner && (
          <div className="absolute top-safe-banner left-3 right-3 z-50">
            <div
              className="card-panel anim-banner px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2.5"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--a1)',
                color: 'var(--ink)',
                boxShadow: '0 14px 40px rgba(0,0,0,0.45), 0 0 24px var(--halo)',
              }}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--a1)' }} />
              <div className="text-xs font-semibold leading-snug flex-1">{topBanner.text}</div>
              {topBanner.type === 'friend' && topBanner.roomId && topBanner.roomName && (
                <button
                  type="button"
                  onClick={() => {
                    const target = rooms.find(r => r.id === topBanner.roomId);
                    setTopBanner(null);
                    if (target) void enterRoom(target);
                    else setRoomsModalOpen(true);
                  }}
                  className="primary-btn h-7 px-2.5 rounded-lg text-[10.5px] font-bold shrink-0 cursor-pointer"
                >
                  {L.joinRoomBtn}
                </button>
              )}
              <button
                type="button"
                onClick={() => setTopBanner(null)}
                className="bg-transparent border-0 text-xs cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {auth !== 'app' ? (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar" key="account">
            <AuthScreen
              lang={lang}
              theme={theme}
              userName={userName}
              avatarIdx={avatarIdx}
              pendingInvite={pendingInvite}
              initialSignup={auth === 'signup'}
              onPickAvatar={(idx) => {
                setAvatarIdx(idx);
                saveStore('guest_av', idx);
              }}
              onOpenThemeSheet={() => setThemeSheetOpen(true)}
              onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
              onContinueGuest={closeAuth}
            />
          </div>
        ) : (
          <>
            <main ref={mainScrollRef} className="flex-1 px-safe pt-safe pb-nav-scroll overflow-y-auto no-scrollbar">
              {/* Clean Offline Banner & Retry State (Timer, Tasks & Ambient Audio remain 100% usable offline) */}
              {!isOnline && (
                <div
                  id="offline-banner"
                  className="card-panel mb-3 px-3 py-2 rounded-2xl flex items-center justify-between gap-2"
                  style={{ borderColor: 'var(--line-strong)', background: 'var(--surface-2)' }}
                >
                  <div className="text-[11px] leading-snug min-w-0" style={{ color: 'var(--ink)' }}>
                    <span className="font-bold">{lang === 'ar' ? 'وضع عدم الاتصال' : 'Offline mode'}</span>
                    <span style={{ color: 'var(--muted)' }}>
                      {lang === 'ar'
                        ? ' · المؤقت والمهام والصوت تعمل محليًا. الغرف والمزامنة تحتاج إنترنت.'
                        : ' · Timer, tasks & audio work locally. Rooms, sync & YouTube need internet.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
                      setIsOnline(onlineNow);
                      if (onlineNow) {
                        if (supaUser || !cachedId) void hydrateUserData(supaUser);
                    else void getSupabaseClient()?.auth.getSession();
                        showToast(lang === 'ar' ? 'تمت استعادة الاتصال ✦' : 'Back online — syncing ✦');
                      } else {
                        showToast(lang === 'ar' ? 'لا يزال الجهاز غير متصل بالإنترنت' : 'Still offline — local focus stays active');
                      }
                    }}
                    className="primary-btn h-7 px-2.5 rounded-xl text-[10.5px] font-bold shrink-0 cursor-pointer"
                  >
                    {lang === 'ar' ? 'إعادة' : 'Retry'}
                  </button>
                </div>
              )}
              {pendingWrites > 0 && (
                <div className="card-panel flex items-center justify-between gap-3 rounded-2xl mb-3 px-3 text-xs" role="status">
                  <span>{lang === 'ar' ? `في انتظار المزامنة (${pendingWrites})` : `${pendingWrites} pending changes`}</span>
                  <button className="min-h-11 bg-transparent font-bold" style={{color: 'var(--a2)'}}
                    disabled={!isOnline} onClick={() => supaUser ? void flushPending(supaUser) : void getSupabaseClient()?.auth.getSession()}>
                    {!isOnline ? (lang === 'ar' ? 'محفوظ على الجهاز' : 'Saved locally') : (lang === 'ar' ? 'مزامنة' : 'Sync now')}
                  </button>
                </div>
              )}
              {/* Keep FocusTab mounted while a lesson video is active so switching to Pulse/Settings (e.g. to toggle Strict Focus Lock) never unmounts or exits the video */}
              {(tab === 'focus' || miniPlayer !== null) && (
                <div className={tab === 'focus' ? 'block' : 'hidden'}>
                  <FocusTab
                  lang={lang}
                  theme={theme}
                  mode={mode}
                  elapsed={elapsed}
                  rem={rem}
                  run={run}
                  stopped={stopped}
                  sessionType={sessionType}
                  mood={mood}
                  lofi={lofi}
                  ambientVol={ambientVol}
                  myPhotoUrl={photoUrl}
                  myAvatarIdx={avatarIdx}
                  myName={userName || L.you}
                  goalPercent={focusStats.goalPercent}
                  streakDays={focusStats.streakDays}
                  isGuest={isGuest}
                  isAdmin={isAdmin}
                  activeRoomName={activeRoom?.name || null}
                  activeTask={activeTask}
                  activeSkill={activeSkill}
                  activeLesson={resolveActiveLesson()}
                  miniPlayer={miniPlayer}
                  videoProgressMap={videoProgressMap}
                  members={roomMembers}
                  onPickTheme={applyThemeImmediate}
                  onOpenThemeSheet={() => setThemeSheetOpen(true)}
                  onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
                  onGoTasks={() => setTab('tasks')}
                  onGoPulse={() => setTab('pulse')}
                  onSwitchTask={() => {
                    resetActiveTimer(mode);
                    setActiveTaskId(null);
                    setActiveSkill(null);
                    setTab('tasks');
                  }}
                  onWatchLesson={handleOpenMiniPlayer}
                  onVideoPlay={handleVideoPlay}
                  onVideoPause={handleVideoPause}
                  onVideoEnd={handleVideoEnd}
                  onVideoProgress={handleVideoProgress}
                  onWarnUnfinishedExit={handleWarnUnfinishedExit}
                  onCloseMiniPlayer={() => setMiniPlayer(null)}
                  onSelectMode={(m) => {
                    if (m === mode) return;
                    if (elapsed && !window.confirm(lang === 'ar' ? 'تغيير المدة هيلغي الوقت الحالي. تكمّل؟' : 'Change duration and discard elapsed time?')) return;
                    resetActiveTimer(m);
                  }}
                  onToggleRun={() => {
                    if (run) {
                      pauseActiveTimer();
                    } else {
                      startOrResumeTimer();
                    }
                  }}
                  onRestart={() => {
                    resetActiveTimer(mode);
                    showToast(L.restarted);
                  }}
                  onFinishTask={() => handleFinishTask()}
                  onToggleLofi={() => setLofi((v) => !v)}
                  onChangeAmbientVol={setAmbientVol}
                  onSelectMood={(m) => {
                    setMood(m);
                    if (!lofi) setLofi(true);
                  }}
                  onWarmRoom={() => {
                    requireAuth('lounge', () => {
                      if (!activeRoom) {
                        setTab('lounge');
                        return;
                      }
                      realtimeRef.current?.broadcastWarmth(userName || L.you, activeRoom.name);
                      showToast(L.warmToast);
                    });
                  }}
                  />
                </div>
              )}

              {tab === 'tasks' && (
                <TasksTab
                  lang={lang}
                  tasks={tasks}
                  courses={courses}
                  activeTaskId={activeTaskId}
                  videoProgressMap={videoProgressMap}
                  onVideoLockedHint={showVideoLockedHint}
                  onToggleDone={(id) => {
                    const target = tasks.find((t) => t.id === id);
                    if (!target) return;
                    if (!target.done) {
                      const linkedVid =
                        (target.lessonId
                          ? ALL_LESSONS.find((l) => l.id === target.lessonId)?.videoId ||
                            courses.find((c) => c.id === target.lessonId)?.videoId
                          : null) || (target.ytUrl ? extractYouTubeId(target.ytUrl) : null);
                      if (linkedVid) {
                        const vp = videoProgressMap[linkedVid];
                        const pct = vp?.percent ?? 0;
                        const done = Boolean(vp?.completed || target.videoCompleted || pct >= 90);
                        if (!done) {
                          showVideoLockedHint(pct);
                          return;
                        }
                      }
                    }
                    const updated = { ...target, done: !target.done };
                    const next = tasks.map((t) => (t.id === id ? updated : t));
                    setTasks(next);
                    saveTaskItem(localOwner, updated, next);
                    if (!target.done) {
                      showBanner({
                        type: 'task',
                        text: L.taskDoneBanner.replace('{t}', target.title),
                      });
                    }
                  }}
                  onDeleteTask={handleDeleteTask}
                  onSaveTask={(item) => {
                    const exists = tasks.some((t) => t.id === item.id);
                    const next = exists ? tasks.map((t) => (t.id === item.id ? item : t)) : [item, ...tasks];
                    setTasks(next);
                    saveTaskItem(localOwner, item, next);
                  }}
                  onStartTask={handleStartTask}
                  onWatchLesson={handleOpenMiniPlayer}
                />
              )}

              {tab === 'lounge' && (
                <LoungeTab
                  lang={lang}
                  isGuest={isGuest}
                  currentUserId={supaUser?.id || null}
                  rooms={rooms}
                  activeRoom={activeRoom}
                  incomingRequests={incomingRequests}
                  outgoingRequests={outgoingRequests}
                  members={roomMembers}
                  chatMsgs={chatMsgs}
                  friends={liveFriends}
                  privacy={privacy}
                  hideAllRanks={hideAllRanks}
                  loungeSeg={loungeSeg}
                  onSignInNow={openSignInForm}
                  onSignUp={() => setAuth('signup')}
                  onChangeSeg={setLoungeSeg}
                  onToggleRanks={() => setHideAllRanks((v) => !v)}
                  onOpenRooms={() => setRoomsModalOpen(true)}
                  onOpenFriends={() => requireAuth('friends', () => setFriendsModalOpen(true))}
                  onEnterRoom={enterRoom}
                  onRequestJoinRoom={async (rm) => {
                    if (!supaUser) return;
                    const res = await sendRoomJoinRequest(supaUser, rm);
                    if (res.ok) {
                      const updated = await loadRoomJoinRequests(supaUser);
                      setIncomingRequests(updated.incoming);
                      setOutgoingRequests(updated.outgoing);
                      showToast(
                        lang === 'ar'
                          ? `تم إرسال طلب الانضمام إلى «${rm.name}» ✦`
                          : `Join request sent to “${rm.name}” ✦`
                      );
                    } else {
                      showToast(res.error || 'Could not send request');
                    }
                  }}
                  onRespondJoinRequest={async (req, decision) => {
                    if (!supaUser) return;
                    const res = await respondToJoinRequest(supaUser, req, decision);
                    if (!res.ok) return showToast(lang === 'ar' ? 'تعذّر تحديث الطلب' : 'Could not update request');
                    if (res.ok) {
                      const updated = await loadRoomJoinRequests(supaUser);
                      setIncomingRequests(updated.incoming);
                      setOutgoingRequests(updated.outgoing);
                      showToast(
                        decision === 'accepted'
                          ? lang === 'ar'
                            ? `تم قبول ${req.requesterName} في الغرفة ✦`
                            : `Accepted ${req.requesterName} into the room ✦`
                          : lang === 'ar'
                            ? 'تم رفض الطلب'
                            : 'Request declined'
                      );
                    }
                  }}
                  onWarmMember={(n) => {
                    realtimeRef.current?.broadcastWarmth(userName || L.you, n);
                    showToast(L.warmSent.replace('{n}', n));
                  }}
                  onSendChat={async (text) => {
                    const d = new Date();
                    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                    const msg: ChatMessage = {
                      id: 'c-' + Date.now(),
                      userId: supaUser?.id,
                      senderName: userName || L.you,
                      senderAvatarUrl: photoUrl,
                      senderAvatarIdx: avatarIdx,
                      time,
                      text,
                    };
                    return sendChat(msg, text);
                  }}
                  onJoinFriendRoom={(roomId, roomName) => {
                    const existing = rooms.find((r) => r.id === roomId);
                    if (existing) void enterRoom(existing);
                    else setRoomsModalOpen(true);
                  }}
                  onRespondFriendRequest={async (friendshipId, action) => {
                    if (!supaUser) return;
                    const res = await respondToFriendRequest(supaUser, friendshipId, action);
                    if (res.ok) {
                      showToast(action === 'accept' ? L.friendAcceptedToast : L.friendDeclinedToast);
                      loadRealFriends(supaUser).then(setFriends);
                    } else {
                      showToast(res.error || L.noResults);
                    }
                  }}
                />
              )}

              {tab === 'courses' && (
                <CoursesTab
                  lang={lang}
                  communityCourses={courses}
                  onOpenUpload={() => requireAuth('upload', () => setUploadCourseOpen(true))}
                  onToggleEnroll={(id) => {
                    let nextEnrolled = true;
                    const next = courses.map((c) => {
                      if (c.id !== id) return c;
                      nextEnrolled = !c.enrolled;
                      return { ...c, enrolled: nextEnrolled };
                    });
                    setCourses(next);
                    saveCommunityCourses(supaUser, next);
                    syncCourseProgress(supaUser, id, nextEnrolled);
                  }}
                  onAddCourseToTasks={(c) => {
                    if (tasks.some((t) => t.lessonId === c.id && !t.done)) {
                      showToast(L.alreadyLinkedToast);
                      return;
                    }
                    const newTask: TaskItem = {
                      id: crypto.randomUUID(),
                      title: c.title,
                      tag: 'study',
                      min: 45,
                      done: false,
                      lessonId: c.id,
                    };
                    const next = [newTask, ...tasks];
                    setTasks(next);
                    saveTaskItem(localOwner, newTask, next);
                    showToast(L.taskLinkedToast.replace('{t}', c.title));
                  }}
                  onAddLessonToTasks={(ls: YouTubeLesson) => {
                    if (tasks.some((t) => t.lessonId === ls.id && !t.done)) {
                      showToast(L.alreadyLinkedToast);
                      return;
                    }
                    const newTask: TaskItem = {
                      id: crypto.randomUUID(),
                      title: ls.title[lang],
                      tag: 'study',
                      min: 30,
                      done: false,
                      lessonId: ls.id,
                    };
                    const next = [newTask, ...tasks];
                    setTasks(next);
                    saveTaskItem(localOwner, newTask, next);
                    showToast(L.taskLinkedToast.replace('{t}', ls.title[lang]));
                  }}
                  onWatchLesson={handleOpenMiniPlayer}
                />
              )}

              {tab === 'pulse' && (
                <PulseTab
                  lang={lang}
                  privacy={privacy}
                  stats={focusStats}
                  doneTasksCount={tasks.filter((t) => t.done).length}
                  totalTasksCount={tasks.length}
                  isGuest={isGuest}
                  isAdmin={isAdmin}
                  userName={userName}
                  userEmail={supaUser?.email || null}
                  dailyGoalMin={dailyGoalMin}
                  onChangeGoal={handleChangeDailyGoal}
                  photoUrl={photoUrl}
                  avatarIdx={avatarIdx}
                  onUpdateAvatar={handleUpdateAvatar}
                  onUploadAvatarFile={handleUploadAvatarFile}
                  onRequireAuthForPhoto={() => setAuthGateOpen(true)}
                  onTogglePrivacy={(k) =>
                    setPrivacy((p) => {
                      const next = { ...p, [k]: !p[k] };
                      saveStore('privacy_settings', next);
                      return next;
                    })
                  }
                  onOpenFriends={() => requireAuth('friends', () => setFriendsModalOpen(true))}
                  onOpenThemeSheet={() => setThemeSheetOpen(true)}
                  onPickLang={setLang}
                  onSignOut={async () => {
                    if (!supaUser) { openSignInForm(); return; }
                    const error = await signOutUser();
                    if (error) showToast(lang === 'ar' ? 'تعذّر تسجيل الخروج. حاول تاني.' : 'Sign out failed. Try again.');
                  }}
                  onDeleteAccount={async () => {
                    if (supaUser) {
                      const res = await deleteUserAccountData(supaUser);
                      if (!res.ok) return res;
                      setSupaUser(null);
                    } else if (typeof window !== 'undefined') {
                      const keys: string[] = [];
                      for (let i = 0; i < window.localStorage.length; i++) {
                        const k = window.localStorage.key(i);
                        if (k && (k.startsWith('fz_pwa_guest_') || k === 'focuzzz_guest_mode' || k === 'fz_pwa_video_progress_guest')) {
                          keys.push(k);
                        }
                      }
                      keys.forEach((k) => window.localStorage.removeItem(k));
                    }
                    resetActiveTimer('up');
                    setTasks([]);
                    setSessions([]);
                    setRooms([]);
                    setActiveRoom(null);
                    setFriends([]);
                    setChatMsgs([]);
                    setPhotoUrl(null);
                    setUserName('');
                    setAuth('app');
                    setTab('focus');
                    void hydrateUserData(null);
                    showToast(
                      lang === 'ar' ? 'تم حذف بيانات الحساب بنجاح' : 'Account data deleted'
                    );
                    return { ok: true, error: null };
                  }}
                />
              )}
            </main>

            {/* Fullscreen Immersive Deep Focus Mode (Disabled while a lesson video is active so the video stays visible) */}
            {run && !miniPlayer && (
              <ImmersiveFocusOverlay
                lang={lang}
                theme={theme}
                mode={mode}
                elapsed={elapsed}
                rem={rem}
                sessionType={sessionType}
                taskTitle={activeTask ? activeTask.title : activeSkill || ''}
                interruptions={interruptions}
                wakeLockActive={wakeLockActive}
                onToggleWakeLock={() => setKeepAwake((v) => !v)}
                onExitPause={pauseActiveTimer}
              />
            )}

            {/* Floating Bottom 5-Tab Navigation Bar */}
            {(!run || miniPlayer) && (
            <nav
              aria-label="Primary"
              className="absolute bottom-nav-safe z-30 p-1.5 rounded-[22px] flex items-center gap-1"
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--line-strong)',
                backdropFilter: 'blur(20px)',
                boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
              }}
            >
              {navItems.map((t) => {
                const on = tab === t.k;
                return (
                  <button
                    key={t.k}
                    type="button"
                    data-nav={t.k}
                    aria-current={on ? 'page' : undefined}
                    onClick={() => { setTab(t.k); mainScrollRef.current?.scrollTo(0, 0); }}
                    className="press flex-1 min-w-0 min-h-[48px] px-1 rounded-[16px] flex flex-col items-center justify-center gap-0.5 border-0 cursor-pointer"
                    style={{
                      background: on ? 'var(--soft)' : 'transparent',
                      color: on ? 'var(--ink)' : 'var(--muted)',
                    }}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke={on ? 'var(--a1)' : 'currentColor'}
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d={t.d} />
                    </svg>
                    <span className="text-[10px] font-semibold truncate max-w-full">{t.label}</span>
                  </button>
                );
              })}
            </nav>
            )}
          </>
        )}

        {/* Friendly Sleeping Cat Auth Gate Modal for Guests */}
        {authGateOpen && (
          <AuthGateModal
            lang={lang}
            hasInvite={Boolean(pendingInvite)}
            onSignIn={openSignInForm}
            onClose={() => {
              setAuthGateOpen(false);
              setPendingAction(null);
            }}
          />
        )}

        {/* Modals & Bottom Sheets */}
        <Modals
          lang={lang}
          theme={theme}
          receipt={auth === 'app' ? receipt : null}
          themeSheetOpen={themeSheetOpen}
          uploadCourseOpen={uploadCourseOpen}
          friendsModalOpen={friendsModalOpen}
          roomsModalOpen={roomsModalOpen}
          friends={liveFriends}
          rooms={rooms}
          userName={userName}
          userPhotoUrl={photoUrl}
          userAvatarIdx={avatarIdx}
          myFriendCode={myFriendCode}
          onCloseAll={() => {
            setReceipt(null);
            setThemeSheetOpen(false);
            setUploadCourseOpen(false);
            setFriendsModalOpen(false);
            setRoomsModalOpen(false);

          }}
          onShareReceipt={handleShareReceipt}
          onStartBreak={(mins) => {
            setReceipt(null);
            setActiveTaskId(null);
            setActiveSkill(mins === 5 ? (lang === 'ar' ? 'استراحة قصيرة (5 د)' : 'Short Break (5m)') : lang === 'ar' ? 'استراحة طويلة (15 د)' : 'Long Break (15m)');
            setTab('focus');
            startOrResumeTimer({
              nextMode: mins,
              sessionType: 'break',
              resetElapsed: true,
              taskId: null,
              skill: mins === 5 ? (lang === 'ar' ? 'استراحة قصيرة (5 د)' : 'Short Break (5m)') : lang === 'ar' ? 'استراحة طويلة (15 د)' : 'Long Break (15m)',
            });
          }}
          onPickTheme={(t) => {
            applyThemeImmediate(t);
            setThemeSheetOpen(false);
          }}
          onPublishCourse={async (c) => {
            if (!await publishSyncedCourse(supaUser, c)) return false;
            const next = [c, ...courses.filter(course => course.id !== c.id)];
            setCourses(next);
            saveCommunityCourses(supaUser, next);
            setUploadCourseOpen(false);
            showToast(L.courseAdded);
            return true;
          }}
          onSearchFriends={async (query) => {
            if (!supaUser) return [];
            return searchProfilesForFriend(supaUser, query);
          }}
          onAddFriendByHandle={async (query, targetUserId) => {
            if (!supaUser) return;
            const res = await addFriendByHandle(supaUser, query, { targetUserId });
            showToast(
              res.ok
                ? res.autoAccepted
                  ? L.friendAcceptedToast
                  : L.friendCodeAdded
                : res.error || L.noResults
            );
            if (res.ok) loadRealFriends(supaUser).then(setFriends);
          }}
          onRespondFriendRequest={async (friendshipId, action) => {
            if (!supaUser) return;
            const res = await respondToFriendRequest(supaUser, friendshipId, action);
            if (res.ok) {
              showToast(action === 'accept' ? L.friendAcceptedToast : L.friendDeclinedToast);
              loadRealFriends(supaUser).then(setFriends);
            } else {
              showToast(res.error || L.noResults);
            }
          }}
          onRemoveFriend={async (friendshipId) => {
            if (!supaUser) return;
            const res = await removeFriend(supaUser, friendshipId);
            if (res.ok) {
              showToast(L.friendRemovedToast);
              loadRealFriends(supaUser).then(setFriends);
            } else {
              showToast(res.error || L.noResults);
            }
          }}
          onCopyFriendCode={() => {
            navigator.clipboard?.writeText(myFriendCode).catch(() => { });
          }}
          onJoinRoom={enterRoom}
          onJoinInvite={async (raw) => {
            if (!supaUser) return;
            const room = await resolveInviteRoom(supaUser, raw, lang);
            if (!room) {
              showToast(
                lang === 'ar'
                  ? 'كود الدعوة غير صحيح أو منتهي الصلاحية.'
                  : 'Invalid or expired invite code.'
              );
              return;
            }
            setActiveRoom(room);
            setRooms((prev) => (prev.some((r) => r.id === room.id) ? prev : [room, ...prev]));
            setRoomsModalOpen(false);
            setTab('lounge');
            showToast(L.inviteJoinedToast.replace('{c}', (room.inviteCode || room.name).slice(0, 12)));
          }}
          onCreateRoom={async (name) => {
            if (!supaUser) return false;
            const created = await createStudyRoom(supaUser, name);
            if (!created) {
              showToast(lang === 'ar' ? 'تعذّر إنشاء الغرفة. راجع الاتصال.' : 'Could not create room. Check your connection.');
              return false;
            }
            setActiveRoom(created);
            setRooms((prev) => [created, ...prev]);
            setRoomsModalOpen(false);
            setTab('lounge');
            showToast(L.joinOk.replace('{r}', created.name));
            return true;
          }}
        />

        {!run && auth === 'app' && !recovering && <InstallGuide lang={lang} />}

        {/* Undo Delete Toast (5s) */}
        {undoTask && (
          <div className="absolute bottom-36 left-1/2 -translate-x-1/2 z-50">
            <div
              className="card-panel anim-up px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap flex items-center gap-3"
              style={{ borderColor: 'var(--a1)', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}
            >
              <span>{L.taskDeletedToast}</span>
              <button
                type="button"
                onClick={handleUndoDelete}
                className="bg-transparent border-0 p-0 text-xs font-bold cursor-pointer underline"
                style={{ color: 'var(--a2)' }}
              >
                {L.undoLabel}
              </button>
            </div>
          </div>
        )}

        {/* Toast Pill (100% theme-coordinated) */}
        {toast && (
          <div role="status" className="absolute bottom-24 left-1/2 -translate-x-1/2 z-[90] pointer-events-none w-max max-w-[90%]">
            <div
              className="card-panel anim-up px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 whitespace-normal break-words"
              style={{
                background: 'var(--surface)',
                color: 'var(--ink)',
                borderColor: 'var(--a1)',
                boxShadow: '0 10px 30px rgba(0,0,0,0.42), 0 0 18px var(--halo)',
              }}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--a1)' }} />
              <span className="truncate">{toast}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function RecoveryForm({ lang, onClose }: { lang: LangKey; onClose: () => void }) {
  const ar = lang === 'ar';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div role="dialog" aria-modal="true" className="absolute inset-0 z-[100] grid place-items-center bg-black/70 p-5">
      <form className="card-panel rounded-3xl p-5 grid gap-4 w-full" onSubmit={async event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const password = String(values.get('password'));
        if (password !== values.get('confirm')) return setError(ar ? 'كلمتا المرور مختلفتان' : 'Passwords do not match');
        setBusy(true);
        const res = await getSupabaseClient()?.auth.updateUser({ password });
        setBusy(false);
        if (!res || res.error) setError(ar ? 'تعذّر الحفظ. جرّب رابطًا جديدًا.' : 'Could not save. Try a new reset link.');
        else onClose();
      }}>
        <h2 className="font-bold">{ar ? 'كلمة مرور جديدة' : 'Set a new password'}</h2>
        {['password', 'confirm'].map((name, i) =>
          <input key={name} name={name} type="password" required minLength={8} autoComplete="new-password"
            placeholder={i ? (ar ? 'تأكيد كلمة المرور' : 'Confirm password') : (ar ? '٨ أحرف على الأقل' : 'At least 8 characters')}
            className="rounded-xl p-3 bg-transparent border" />)}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary-btn rounded-xl p-3">{TXT[lang].save}</button>
        <button type="button" onClick={onClose}>{TXT[lang].cancel}</button>
      </form>
    </div>
  );
}
