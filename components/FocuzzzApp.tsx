'use client';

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
  ensureUserProfileSynced,
  extractInviteCode,
  joinRoomMembership,
  loadCommunityCourses,
  loadPathlyTrackAndSkills,
  loadRealFriends,
  loadRoomJoinRequests,
  loadRoomMembersFromDb,
  loadRoomMessages180d,
  loadStudySessions,
  loadSyncedCourses,
  loadTasks,
  loadUserProfile,
  loadUserStudyRooms,
  logActivityEvent,
  mergeRoomMembers,
  migrateGuestSessionsToUser,
  migrateGuestTasksToUser,
  persistRoomMessage,
  presenceToRoomMembers,
  publishSyncedCourse,
  recordStudySession,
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
  subscribeRoomJoinRequests,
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
  cancelAllTimerNotifications,
  cancelOngoingTimerNotification,
  cancelSessionCompletionNotification,
  clearPersistedTimer,
  computeTimerSnapshot,
  dispatchFocusNotification,
  dispatchFriendStudyingNotification,
  ensureNotificationChannel,
  formatDurationHuman,
  loadPersistedTimer,
  playCozyChime,
  requestNotificationPermission,
  savePersistedTimer,
  scheduleSessionCompletionNotification,
  setNotificationAccentColor,
  showOngoingTimerNotification,
} from '@/lib/focusEngine';
import { loadStore, saveStore } from '@/lib/storage';
import { syncFocusBlockerLang, syncFocusBlockerSession } from '@/lib/focusBlocker';
import { FOCUZZZ_WEB_ORIGIN, getSupabaseClient } from '@/lib/supabase';
import {
  AuthMode,
  ChatMessage,
  CommunityCourse,
  FriendItem,
  LangKey,
  LiveSkill,
  LiveTrack,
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
  // Real Pathly Auth & User Profile (Zero Mock Users)
  const [auth, setAuth] = useState<AuthMode>('login');
  const [authInitialView, setAuthInitialView] = useState<'welcome' | 'form'>('welcome');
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
  const pendingDeletesRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // 100% Real Data State (Zero Hardcoded Dummy Arrays)
  const [sessions, setSessions] = useState<FocusSessionRecord[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [courses, setCourses] = useState<CommunityCourse[]>([]);
  const [liveTrack, setLiveTrack] = useState<LiveTrack | null>(null);
  const [liveSkills, setLiveSkills] = useState<LiveSkill[]>([]);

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
  const [openSkill, setOpenSkill] = useState<LiveSkill | null>(null);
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
  const focusStats = useMemo(() => computeFocusStats(sessions, dailyGoalMin), [sessions, dailyGoalMin]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  };

  const showBanner = (alert: TopBannerAlert) => {
    setTopBanner(alert);
    setTimeout(() => setTopBanner((cur) => (cur === alert ? null : cur)), 5500);
  };

  const openFocuzzzWebsite = () => {
    if (typeof window !== 'undefined') {
      window.open(FOCUZZZ_WEB_ORIGIN, '_blank', 'noopener,noreferrer');
    }
  };

  const openSignInForm = () => {
    setAuthGateOpen(false);
    setAuthInitialView('form');
    try {
      window.localStorage.removeItem('focuzzz_guest_mode');
    } catch { }
    setAuth('login');
  };

  const hydrateUserData = async (u: User | null) => {
    if (!u) {
      setUserName(loadStore<string>('guest_name', ''));
      setPhotoUrl(loadStore<string | null>('guest_photo', null));
      setAvatarIdx(loadStore<number>('guest_av', 0));
      setIsAdmin(false);
      setDailyGoalMin(loadStore<number>('guest_daily_goal', DEFAULT_DAILY_GOAL_MINUTES) || DEFAULT_DAILY_GOAL_MINUTES);
      setSessions(await loadStudySessions(null));
      setTasks(await loadTasks(null));
      setCourses(await loadSyncedCourses(null));
      setRooms([]);
      setActiveRoom(null);
      setFriends([]);
      setChatMsgs([]);
      const { track, skills } = await loadPathlyTrackAndSkills(null);
      setLiveTrack(track);
      setLiveSkills(skills);
      return;
    }

    // Guaranteed profile row sync + heartbeat on login/open
    await ensureUserProfileSynced(u);
    sendActiveHeartbeat(u);

    const [profile, sess, userTasks, syncedCourses, userRooms, joinReqs, userFriends, pathlyData] = await Promise.all([
      loadUserProfile(u),
      loadStudySessions(u),
      loadTasks(u),
      loadSyncedCourses(u),
      loadUserStudyRooms(u),
      loadRoomJoinRequests(u),
      loadRealFriends(u),
      loadPathlyTrackAndSkills(u),
    ]);

    // Migrate any tasks created in Guest mode right before signing in (once, deduplicated)
    const syncedTasks = await migrateGuestTasksToUser(u, userTasks);

    setUserName(profile.displayName);
    setPhotoUrl(profile.avatarUrl || null);
    setAvatarIdx(profile.avatarIdx);
    setIsAdmin(Boolean(profile.isAdmin));
    setDailyGoalMin(profile.dailyGoalMinutes);
    const migrated = await migrateGuestSessionsToUser(u, sess);
    setSessions(migrated.sessions);
    setDailyGoalMin(loadStore<number>(`daily_goal_${u.id}`, profile.dailyGoalMinutes) || profile.dailyGoalMinutes);
    if (migrated.migratedCount > 0) {
      showToast(TXT[lang].guestMigratedToast.replace('{n}', String(migrated.migratedCount)));
    }
    setTasks(syncedTasks);

    if (loggedLoginRef.current !== u.id) {
      loggedLoginRef.current = u.id;
      logActivityEvent(u, {
        eventType: 'user_logged_in',
        userName: profile.displayName,
        userAvatarUrl: profile.avatarUrl,
      });
    }
    setCourses(syncedCourses);
    setRooms(userRooms);
    setIncomingRequests(joinReqs.incoming);
    setOutgoingRequests(joinReqs.outgoing);
    if (userRooms.length > 0 && !activeRoom) setActiveRoom(userRooms[0]);
    setFriends(userFriends);
    setLiveTrack(pathlyData.track);
    setLiveSkills(pathlyData.skills);
  };

  // Synchronously adopt <head> script's authoritative theme + lang + persistent Guest Mode BEFORE browser paint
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

    // Persistent Guest Mode: never kick guest users back to Sign-In on reload/lock/offline
    try {
      if (window.localStorage.getItem('focuzzz_guest_mode') === 'true') {
        setAuth('app');
      }
    } catch { }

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
      if (supaUser) hydrateUserData(supaUser);
    };
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [supaUser]);

  // 1. Parse ?invite=... and subscribe to Supabase Auth
  useEffect(() => {

    if (typeof window !== 'undefined') {
      const code = extractInviteCode(window.location.search);
      if (code) setPendingInvite(code);
    }

    const sb = getSupabaseClient();
    if (!sb) {
      hydrateUserData(null);
      return;
    }

    sb.auth.getSession().then(({ data }) => {
      const u = data.session?.user ?? null;
      setSupaUser(u);
      if (u) setAuth('app');
      hydrateUserData(u);
    });

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      setSupaUser(u);
      if (u) setAuth('app');
      hydrateUserData(u);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // 2. Auto-join pending ?invite=... once authenticated
  useEffect(() => {
    if (supaUser && pendingInvite) {
      const code = pendingInvite;
      setPendingInvite(null);
      resolveInviteRoom(supaUser, code).then((room) => {
        if (!room) return;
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
    let lastSyncAt = 0;

    const refreshAll = async (force = false) => {
      const now = Date.now();
      if (!force && now - lastSyncAt < 4000) return;
      lastSyncAt = now;
      const [profile, sess, userTasks, syncedCourses] = await Promise.all([
        loadUserProfile(u),
        loadStudySessions(u),
        loadTasks(u),
        loadSyncedCourses(u),
      ]);
      setUserName(profile.displayName);
      setPhotoUrl(profile.avatarUrl || null);
      setDailyGoalMin(profile.dailyGoalMinutes);
      const migrated = await migrateGuestSessionsToUser(u, sess);
    setSessions(migrated.sessions);
    setDailyGoalMin(loadStore<number>(`daily_goal_${u.id}`, profile.dailyGoalMinutes) || profile.dailyGoalMinutes);
    if (migrated.migratedCount > 0) {
      showToast(TXT[lang].guestMigratedToast.replace('{n}', String(migrated.migratedCount)));
    }
      setTasks(userTasks);
      setCourses(syncedCourses);
    };

    const unsub = subscribeUserRealtimeSync(u.id, {
      onSessionsChange: () => {
        loadStudySessions(u).then(setSessions);
      },
      onProfileChange: () => {
        loadUserProfile(u).then((p) => {
          setUserName(p.displayName);
          setPhotoUrl(p.avatarUrl || null);
          setDailyGoalMin(p.dailyGoalMinutes);
        });
      },
      onTasksChange: () => {
        loadTasks(u).then(setTasks);
      },
      onCoursesChange: () => {
        loadSyncedCourses(u).then(setCourses);
      },
    });

    const unsubReqs = subscribeRoomJoinRequests(u.id, {
      onIncomingRequest: () => {
        loadRoomJoinRequests(u).then((res) => {
          setIncomingRequests(res.incoming);
          setOutgoingRequests(res.outgoing);
          if (res.incoming.length > 0) {
            const latest = res.incoming[0];
            showBanner({
              type: 'friend',
              text:
                lang === 'ar'
                  ? `🔔 ${latest.requesterName || 'طالب'} يطلب الانضمام لغرفة «${latest.roomName}»`
                  : `🔔 ${latest.requesterName || 'A student'} requested to join “${latest.roomName}”`,
            });
          }
        });
      },
      onOutgoingUpdate: ({ roomId, status }) => {
        loadRoomJoinRequests(u).then((res) => {
          setIncomingRequests(res.incoming);
          setOutgoingRequests(res.outgoing);
        });
        if (status === 'accepted') {
          loadUserStudyRooms(u).then((allRooms) => {
            setRooms(allRooms);
            const target = allRooms.find((r) => r.id === roomId);
            if (target) {
              setActiveRoom(target);
              setTab('lounge');
              showBanner({
                type: 'friend',
                text:
                  lang === 'ar'
                    ? `✨ تمت الموافقة! انضممتِ الآن لغرفة «${target.name}»`
                    : `✨ Request accepted! You entered “${target.name}”`,
              });
            }
          });
        }
      },
    });

    const unsubFriendsDb = subscribeFriendshipsChanges(u.id, () => {
      loadRealFriends(u).then((nextFriends) => {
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
        roomId: activeRoom?.id || null,
        roomName: activeRoom?.name || null,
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
      unsub();
      unsubReqs();
      unsubFriendsDb();
      friendsPresence.unsubscribe();
      friendsPresenceRef.current = null;
      stopPoll();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onWinFocus);
    };
  }, [supaUser?.id]);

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

    // Persist membership in `room_members` (if open) and load all persisted room members + 180d chat
    const refreshRoomMembers = () => {
      loadRoomMembersFromDb(activeRoom.id, supaUser.id).then(setDbRoomMembers);
    };
    joinRoomMembership(supaUser, activeRoom.id).then(refreshRoomMembers);
    const unsubMembers = subscribeRoomMembersChanges(activeRoom.id, refreshRoomMembers);
    loadRoomMessages180d(activeRoom.id).then(setChatMsgs);

    const myName = userName || supaUser.email?.split('@')[0] || TXT[lang].you;
    const sub = subscribeToStudyRoom(
      activeRoom.id,
      {
        userId: supaUser.id,
        name: myName,
        avatarUrl: photoUrl,
        avatarIdx,
        status: run && privacy.broadcastLive ? 'studying' : 'break',
        elapsedSec: elapsed,
        hideRank: privacy.hideRank,
        taskTitle: activeTaskId ? tasks.find((t) => t.id === activeTaskId)?.title || '' : '',
        joinedAt: Date.now(),
      },
      {
        onPresenceSync: (peers) => {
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
        onChatBroadcast: (msg) => {
          setChatMsgs((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (!(runRef.current && autoMuteRef.current)) {
            showToast(`💬 ${msg.senderName}: ${msg.text || '🎟️'}`);
          }
        },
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
      unsubMembers();
      sub.unsubscribe();
      realtimeRef.current = null;
    };
  }, [supaUser, auth, activeRoom?.id]);

  // Update Realtime presence when desk-lamp status, photo, hideRank, or active task changes
  useEffect(() => {
    realtimeRef.current?.updatePresence({
      avatarUrl: photoUrl,
      avatarIdx,
      status: run && privacy.broadcastLive ? 'studying' : 'break',
      elapsedSec: elapsed,
      hideRank: privacy.hideRank,
      taskTitle: activeTaskId ? tasks.find((t) => t.id === activeTaskId)?.title || '' : '',
    });
  }, [run, privacy.broadcastLive, privacy.hideRank, activeTaskId, photoUrl, avatarIdx]);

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
      roomId: activeRoom?.id || null,
      roomName: activeRoom?.name || null,
      taskTitle: activeTaskId ? tasks.find((t) => t.id === activeTaskId)?.title || '' : activeSkill || '',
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
    cancelOngoingTimerNotification().catch(() => {});
    const saved = loadPersistedTimer();
    if (!saved) return;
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
      if (saved.run && saved.mode !== 'up' && saved.targetDurationMs !== null) {
        const remMs = Math.max(1000, saved.targetDurationMs - snap.totalElapsedMs);
        scheduleSessionCompletionNotification(
          Date.now() + remMs,
          TXT[lang].sessionCompleteTitle,
          TXT[lang].sessionCompleteBody
        ).catch(() => {});
      }
    }
  }, []);

  // Helper: update persisted timer state & sync React UI
  const commitTimerState = (next: PersistedTimerState) => {
    timerStateRef.current = next;
    savePersistedTimer(next);
    const snap = computeTimerSnapshot(next, Date.now());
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

    isBackgroundedRef.current = false;
    cancelOngoingTimerNotification().catch(() => {});

    // Once permission check/dialog resolves, schedule exact completion alarm (and ongoing banner if backgrounded)
    permPromise
      .then((granted) => {
        if (!granted) return;
        const latest = timerStateRef.current;
        if (!latest.run) return;
        const snap = computeTimerSnapshot(latest, Date.now());
        if (latest.mode !== 'up' && latest.targetDurationMs !== null) {
          const remainingMs = Math.max(1000, latest.targetDurationMs - snap.totalElapsedMs);
          scheduleSessionCompletionNotification(
            Date.now() + remainingMs,
            TXT[lang].sessionCompleteTitle,
            TXT[lang].sessionCompleteBody
          ).catch(() => {});
        } else {
          cancelSessionCompletionNotification().catch(() => {});
        }

        if (isBackgroundedRef.current || (typeof document !== 'undefined' && document.hidden)) {
          const taskLabel =
            (latest.activeTaskId ? tasksRef.current.find((t) => t.id === latest.activeTaskId)?.title : '') ||
            latest.activeSkill ||
            (lang === 'ar' ? 'تركيز حر' : 'Free Focus');
          const endTs =
            latest.mode !== 'up' && latest.targetDurationMs !== null
              ? Date.now() + Math.max(1000, latest.targetDurationMs - snap.totalElapsedMs)
              : null;
          showOngoingTimerNotification({
            lang,
            taskLabel,
            mode: latest.mode,
            sessionType: latest.sessionType,
            elapsedSec: snap.elapsedSec,
            endTimestampMs: endTs,
          }).catch(() => {});
        }
      })
      .catch(() => {});
  };

  const pauseActiveTimer = () => {
    const cur = timerStateRef.current;
    if (!cur.run) return;
    cancelAllTimerNotifications().catch(() => {});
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
    finishingRef.current = false;
    cancelAllTimerNotifications().catch(() => {});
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
    if (auth !== 'app') return;

    const tickFromClock = (fromResume = false) => {
      const cur = timerStateRef.current;
      if (!cur.run) return;
      const snap = computeTimerSnapshot(cur, Date.now());
      setElapsed(snap.elapsedSec);
      if (cur.mode !== 'up') setRem(snap.remSec);

      if (snap.finished && !finishingRef.current) {
        finishingRef.current = true;
        cancelAllTimerNotifications().catch(() => {});
        commitTimerState({
          ...cur,
          run: false,
          stopped: true,
          startTime: null,
          pausedElapsedMs: cur.targetDurationMs ?? snap.totalElapsedMs,
        });
        playCozyChime();
        if (!fromResume || !Capacitor.isNativePlatform()) {
          dispatchFocusNotification(TXT[lang].sessionCompleteTitle, TXT[lang].sessionCompleteBody, {
            tag: 'focuzzz-complete',
            urgent: true,
          });
        }
        if (fromResume) {
          showToast(TXT[lang].autoFinishedToast);
        }
        handleFinishTask();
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
      if (cur.run) {
        const snap = computeTimerSnapshot(cur, Date.now());
        if (!snap.finished) {
          const taskLabel =
            (cur.activeTaskId ? tasksRef.current.find((t) => t.id === cur.activeTaskId)?.title : '') ||
            cur.activeSkill ||
            (lang === 'ar' ? 'تركيز حر' : 'Free Focus');
          const endTimestampMs =
            cur.mode !== 'up' && cur.targetDurationMs !== null
              ? Date.now() + Math.max(1000, cur.targetDurationMs - snap.totalElapsedMs)
              : null;

          showOngoingTimerNotification({
            lang,
            taskLabel,
            mode: cur.mode,
            sessionType: cur.sessionType,
            elapsedSec: snap.elapsedSec,
            endTimestampMs,
          }).catch(() => {});

          if (endTimestampMs !== null) {
            scheduleSessionCompletionNotification(
              endTimestampMs,
              TXT[lang].sessionCompleteTitle,
              TXT[lang].sessionCompleteBody
            ).catch(() => {});
          }
        }
      }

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
      if (cur.run && strictFocusLockRef.current) {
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
      cancelOngoingTimerNotification().catch(() => {});
      tickFromClock(true);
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
      isBackgroundedRef.current = false;
      cancelOngoingTimerNotification().catch(() => {});
      tickFromClock(true);
    };

    if (!document.hidden) startTicker();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    // Native Android/Capacitor appStateChange hook for reliable background/foreground detection
    let capListenerHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) handleBackgrounded();
        else handleForegrounded();
      })
        .then((h) => {
          capListenerHandle = h;
        })
        .catch(() => {});
    }

    // Immediate catch-up check on mount/effect start
    tickFromClock(true);

    return () => {
      stopTicker();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
      capListenerHandle?.remove().catch(() => {});
    };
  }, [auth, lang, keepAwake]);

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
    setOpenSkill(null);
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
        saveStore(supaUser ? `tasks_${supaUser.id}` : 'guest_tasks', nextTasks);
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
    setActiveTaskId(task.id);
    setActiveSkill(null);
    setTab('focus');
    startOrResumeTimer({ nextMode: 'up', resetElapsed: true, taskId: task.id, skill: null });
  };

  const handleFinishTask = async () => {
    const activeLessonObj = miniPlayer || resolveActiveLesson();
    if (activeLessonObj?.videoId) {
      const vp = videoProgressMap[activeLessonObj.videoId];
      const pct = vp?.percent ?? 0;
      const done = Boolean(vp?.completed || pct >= 90);
      if (!done) {
        showVideoLockedHint(pct);
        return;
      }
    }
    const cur = timerStateRef.current;
    const snap = computeTimerSnapshot(cur, Date.now());
    const durationSeconds = Math.max(0, snap.elapsedSec);
    const loggedMin = Math.floor(durationSeconds / 60);
    const isBreak = cur.sessionType === 'break';
    const skillLabel =
      activeSkill && (isBreak || !/break|استراحة/i.test(activeSkill)) ? activeSkill : null;
    const title = activeTask
      ? activeTask.title
      : skillLabel || (cur.mode === 'up' ? L.countUp : `${cur.mode}m Pomodoro`);
    if (activeTask) {
      const updatedTask = { ...activeTask, done: true };
      const nextTasks = tasks.map((t) => (t.id === activeTask.id ? updatedTask : t));
      setTasks(nextTasks);
      const { error: tErr } = await saveTaskItem(supaUser, updatedTask, nextTasks);
      if (tErr) console.warn('[Focuzzz] Task completion sync warning:', tErr);
    }

    // Never inflate focus: sessions under 60s are not logged (task is still marked done above if applicable)
    if (durationSeconds < 60) {
      resetActiveTimer(cur.mode);
      setActiveTaskId(null);
      setActiveSkill(null);
      showToast(L.sessionTooShort);
      return;
    }

    const { sessions: updatedSessions, dbError } = await recordStudySession(supaUser, {
      id: 'sess-' + Date.now(),
      title,
      durationSeconds,
      durationMin: loggedMin,
      sessionType: isBreak ? 'break' : 'focus',
      taskId: activeTask?.id,
      skill: activeTask?.skill || skillLabel || undefined,
      completedAt: new Date().toISOString(),
    });
    setSessions(updatedSessions);
    if (isBreak) {
      resetActiveTimer(cur.mode);
      setActiveTaskId(null);
      setActiveSkill(null);
      showToast(L.breakDone);
      return;
    }
    if (dbError) console.warn('[Focuzzz] Session cloud sync notice:', dbError);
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

  const handleDeleteTask = (id: string) => {
    const target = tasksRef.current.find((t) => t.id === id);
    if (!target) return;
    setTasks(tasksRef.current.filter((t) => t.id !== id));
    const owner = supaUser;
    const timer = setTimeout(() => {
      pendingDeletesRef.current.delete(id);
      deleteTaskItem(owner, id, tasksRef.current.filter((t) => t.id !== id));
      setUndoTask((cur) => (cur?.id === id ? null : cur));
    }, 5000);
    pendingDeletesRef.current.set(id, timer);
    setUndoTask(target);
  };

  const handleUndoDelete = () => {
    if (!undoTask) return;
    const pending = pendingDeletesRef.current.get(undoTask.id);
    if (pending) clearTimeout(pending);
    pendingDeletesRef.current.delete(undoTask.id);
    setTasks([undoTask, ...tasksRef.current.filter((t) => t.id !== undoTask.id)]);
    setUndoTask(null);
  };

  const handleChangeDailyGoal = (min: number) => {
    const clamped = Math.max(15, Math.min(720, Math.round(min)));
    setDailyGoalMin(clamped);
    updateUserDailyGoal(supaUser, clamped);
    showToast(L.goalSavedToast);
  };

  const handleShareReceipt = () => {
    if (!receipt) return;
    requireAuth('lounge', () => {
      const newMsg: ChatMessage = {
        id: 'c-' + Date.now(),
        userId: supaUser?.id,
        senderName: userName || L.you,
        senderAvatarUrl: photoUrl,
        senderAvatarIdx: avatarIdx,
        time: receipt.time,
        ticket: { title: receipt.title, min: receipt.min, streak: receipt.streak },
      };
      setChatMsgs((prev) => [...prev, newMsg]);
      realtimeRef.current?.broadcastChat(newMsg);
      if (supaUser && activeRoom) {
        persistRoomMessage(supaUser, activeRoom.id, `🎟️ ${receipt.title} (${receipt.min}m)`);
      }
      setReceipt(null);
      setTab('lounge');
      setLoungeSeg('chat');
      showToast(L.ticketShared);
    });
  };

  const handleAuthSuccess = (user: User, name?: string) => {
    try {
      window.localStorage.removeItem('focuzzz_guest_mode');
    } catch { }
    setSupaUser(user);
    if (name) setUserName(name);
    setAuth('app');
    setAuthGateOpen(false);
    hydrateUserData(user);

    if (pendingAction === 'lounge') setTab('lounge');
    else if (pendingAction === 'friends') setFriendsModalOpen(true);
    else if (pendingAction === 'upload') setUploadCourseOpen(true);
    setPendingAction(null);
  };

  const handleUpdateAvatar = async (url: string | null, idx: number) => {
    setPhotoUrl(url);
    setAvatarIdx(idx);
    if (supaUser) {
      const { error } = await updateUserAvatar(supaUser, url, idx);
      showToast(error ? `${L.photoSavedToast} (${error})` : L.photoSavedToast);
    } else {
      saveStore('guest_photo', url);
      saveStore('guest_av', idx);
      showToast(L.photoSavedToast);
    }
  };

  const handleUploadAvatarFile = async (file: File) => {
    if (supaUser) {
      const { avatarUrl, error } = await uploadAndSaveAvatarFile(supaUser, file, avatarIdx);
      if (avatarUrl) setPhotoUrl(avatarUrl);
      showToast(error ? `${L.photoSavedToast} (${error})` : L.photoSavedToast);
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

  const navItems: Array<{ k: TabKey; label: string; d: string }> = [
    { k: 'focus', label: L.nav.focus, d: 'M12 6v6l4 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z' },
    { k: 'tasks', label: L.nav.tasks, d: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6l1 1 2-2 M4.5 12l1 1 2-2 M4.5 18l1 1 2-2' },
    { k: 'lounge', label: L.nav.lounge, d: 'M4 20h16 M8 20v-5h8v5 M10 15l1.2-6h1.6L14 15' },
    { k: 'path', label: L.nav.path, d: 'M5 19l4-6 4 2 6-9' },
    { k: 'pulse', label: L.nav.pulse, d: 'M3 12h4l2.5-6 4 12 3-8 1.5 2H21' },
  ];

  const myFriendCode = supaUser ? `@${userName || supaUser.email?.split('@')[0] || supaUser.id.slice(0, 8)}` : '—';

  if (!clientReady) {
    return (
      <div className="pwa-stage">
        <div className="pwa-shell flex flex-col" />
      </div>
    );
  }

  return (
    <div className="pwa-stage">
      <div className={`pwa-shell flex flex-col ${run && tab === 'focus' ? 'sanctuary' : ''}`}>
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
                    const target = rooms.find((r) => r.id === topBanner.roomId) || {
                      id: topBanner.roomId!,
                      name: topBanner.roomName!,
                      memberCount: 1,
                      maxMembers: 50,
                    };
                    setActiveRoom(target);
                    setTab('lounge');
                    setTopBanner(null);
                    showToast(L.joinOk.replace('{r}', target.name));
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
          <div className="flex-1 overflow-y-auto no-scrollbar">
            <AuthScreen
              lang={lang}
              theme={theme}
              userName={userName}
              avatarIdx={avatarIdx}
              pendingInvite={pendingInvite}
              initialView={authInitialView}
              onPickAvatar={(idx) => {
                setAvatarIdx(idx);
                saveStore('guest_av', idx);
              }}
              onOpenThemeSheet={() => setThemeSheetOpen(true)}
              onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
              onAuthSuccess={handleAuthSuccess}
              onContinueGuest={() => {
                try {
                  window.localStorage.setItem('focuzzz_guest_mode', 'true');
                } catch { }
                setAuth('app');
              }}
              onOpenWebsite={openFocuzzzWebsite}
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
                        hydrateUserData(supaUser);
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
                  onSignInNow={openSignInForm}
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
                  onFinishTask={handleFinishTask}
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
                  isGuest={isGuest}
                  tasks={tasks}
                  courses={courses}
                  skills={liveSkills}
                  activeTaskId={activeTaskId}
                  videoProgressMap={videoProgressMap}
                  onSignInNow={openSignInForm}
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
                    saveTaskItem(supaUser, updated, next);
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
                    saveTaskItem(supaUser, item, next);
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
                  onChangeSeg={setLoungeSeg}
                  onToggleRanks={() => setHideAllRanks((v) => !v)}
                  onOpenRooms={() => setRoomsModalOpen(true)}
                  onOpenFriends={() => requireAuth('friends', () => setFriendsModalOpen(true))}
                  onEnterRoom={(rm) => {
                    setActiveRoom(rm);
                    showToast(L.joinOk.replace('{r}', rm.name));
                  }}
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
                  onSendChat={(text) => {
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
                    setChatMsgs((prev) => [...prev, msg]);
                    realtimeRef.current?.broadcastChat(msg);
                    if (supaUser && activeRoom) persistRoomMessage(supaUser, activeRoom.id, text);
                  }}
                  onJoinFriendRoom={(roomId, roomName) => {
                    const existing = rooms.find((r) => r.id === roomId);
                    setActiveRoom(existing || { id: roomId, name: roomName, memberCount: 1, maxMembers: 50 });
                    showToast(L.joinOk.replace('{r}', roomName));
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

              {tab === 'path' && (
                <CoursesTab
                  lang={lang}
                  isGuest={isGuest}
                  communityCourses={courses}
                  onSignInNow={openSignInForm}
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
                      id: 'task-' + Date.now(),
                      title: c.title,
                      tag: 'study',
                      min: 45,
                      done: false,
                      lessonId: c.id,
                    };
                    const next = [newTask, ...tasks];
                    setTasks(next);
                    saveTaskItem(supaUser, newTask, next);
                    showToast(L.taskLinkedToast.replace('{t}', c.title));
                  }}
                  onAddLessonToTasks={(ls: YouTubeLesson) => {
                    if (tasks.some((t) => t.lessonId === ls.id && !t.done)) {
                      showToast(L.alreadyLinkedToast);
                      return;
                    }
                    const newTask: TaskItem = {
                      id: 'task-' + Date.now(),
                      title: ls.title[lang],
                      tag: 'study',
                      min: 30,
                      done: false,
                      lessonId: ls.id,
                    };
                    const next = [newTask, ...tasks];
                    setTasks(next);
                    saveTaskItem(supaUser, newTask, next);
                    showToast(L.taskLinkedToast.replace('{t}', ls.title[lang]));
                  }}
                  onWatchLesson={handleOpenMiniPlayer}
                  onOpenWebsite={openFocuzzzWebsite}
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
                    resetActiveTimer('up');
                    try {
                      window.localStorage.removeItem('focuzzz_guest_mode');
                    } catch { }
                    if (supaUser) {
                      await signOutUser();
                      setSupaUser(null);
                      setAuthInitialView('welcome');
                    } else {
                      setAuthInitialView('form');
                    }
                    setAuth('login');
                  }}
                  onOpenWebsite={openFocuzzzWebsite}
                  onDeleteAccount={async () => {
                    resetActiveTimer('up');
                    if (supaUser) {
                      const res = await deleteUserAccountData(supaUser);
                      if (!res.ok) return res;
                      setSupaUser(null);
                    } else if (typeof window !== 'undefined') {
                      const keys: string[] = [];
                      for (let i = 0; i < window.localStorage.length; i++) {
                        const k = window.localStorage.key(i);
                        if (k && (k.startsWith('fz_pwa_') || k === 'focuzzz_guest_mode' || k.startsWith('focuzzz_'))) {
                          keys.push(k);
                        }
                      }
                      keys.forEach((k) => window.localStorage.removeItem(k));
                    }
                    setTasks([]);
                    setSessions([]);
                    setRooms([]);
                    setActiveRoom(null);
                    setFriends([]);
                    setChatMsgs([]);
                    setPhotoUrl(null);
                    setUserName('');
                    setAuthInitialView('welcome');
                    setAuth('login');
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
            {!run && (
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
                    onClick={() => setTab(t.k)}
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
          receipt={receipt}
          themeSheetOpen={themeSheetOpen}
          uploadCourseOpen={uploadCourseOpen}
          friendsModalOpen={friendsModalOpen}
          roomsModalOpen={roomsModalOpen}
          openSkill={openSkill}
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
            setOpenSkill(null);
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
          onPublishCourse={(c) => {
            const next = [c, ...courses];
            setCourses(next);
            saveCommunityCourses(supaUser, next);
            publishSyncedCourse(supaUser, c);
            setUploadCourseOpen(false);
            showToast(L.courseAdded);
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
          onJoinRoom={(room) => {
            setActiveRoom(room);
            setRoomsModalOpen(false);
            setTab('lounge');
            showToast(L.joinOk.replace('{r}', room.name));
          }}
          onJoinInvite={async (raw) => {
            if (!supaUser) return;
            const room = await resolveInviteRoom(supaUser, raw);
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
            if (!supaUser) return;
            const created = await createStudyRoom(supaUser, name);
            if (!created) return;
            setActiveRoom(created);
            setRooms((prev) => [created, ...prev]);
            setRoomsModalOpen(false);
            setTab('lounge');
            showToast(L.joinOk.replace('{r}', created.name));
          }}
          onStartSkill={(sk) => {
            setActiveSkill(sk.title);
            setActiveTaskId(null);
            setOpenSkill(null);
            setTab('focus');
            startOrResumeTimer({ nextMode: 'up', resetElapsed: true, taskId: null, skill: sk.title });
          }}
          onAddSkillTask={(sk) => {
            if (tasks.some((t) => t.skill === sk.title && !t.done)) {
              showToast(L.alreadyLinkedToast);
              return;
            }
            const newTask: TaskItem = {
              id: 'task-' + Date.now(),
              title: sk.title,
              tag: 'study',
              min: 35,
              done: false,
              skill: sk.title,
            };
            const next = [newTask, ...tasks];
            setTasks(next);
            saveTaskItem(supaUser, newTask, next);
            setOpenSkill(null);
            showToast(L.taskLinkedToast.replace('{t}', sk.title));
          }}
        />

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
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-50 pointer-events-none max-w-[90%]">
            <div
              className="card-panel anim-up px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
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
