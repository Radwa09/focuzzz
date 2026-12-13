'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { ALL_LESSONS, INITIAL_COMMUNITY_COURSES, extractYouTubeId } from '@/data/courses';
import { TXT } from '@/data/i18n';
import {
  AVATAR_PRESETS,
  DEFAULT_TASKS,
  INITIAL_CHAT,
  INITIAL_FRIENDS,
  INITIAL_MEMBERS,
  MY_FRIEND_CODE,
} from '@/data/rooms';
import {
  FocusSessionRecord,
  MAX_ROOM_MEMBERS,
  RoomPresencePayload,
  computeFocusStats,
  extractInviteCode,
  loadFocusSessions,
  loadPublicCoursesFromCloud,
  publishCourseToCloud,
  recordFocusSession,
  sendFriendRequestCloud,
  signOutUser,
  subscribeToStudyRoom,
  syncTasksToCloud,
} from '@/lib/focuzzzBackend';
import { loadStore, saveStore } from '@/lib/storage';
import { PATHLY_APP_ORIGIN, getSupabaseClient } from '@/lib/supabase';
import {
  AuthMode,
  ChatMessage,
  CommunityCourse,
  FriendItem,
  LangKey,
  MoodKey,
  PrivacySettings,
  RoomMember,
  SessionReceipt,
  SkillNode,
  TabKey,
  TaskItem,
  ThemeKey,
  TimerMode,
  TopBannerAlert,
  YouTubeLesson,
} from '@/types/focuzzz';
import { AuthGateModal, AuthScreen } from './AuthScreen';
import { CoursesTab } from './CoursesTab';
import { FocusTab } from './FocusTab';
import { LoungeTab } from './LoungeTab';
import { Modals } from './Modals';
import { PulseTab } from './PulseTab';
import { TasksTab } from './TasksTab';
import { MiniPlayerLesson } from './YouTubeMiniPlayer';

export function FocuzzzApp() {
  // Auth & Pathly User State
  const [auth, setAuth] = useState<AuthMode>('login');
  const [supaUser, setSupaUser] = useState<User | null>(null);
  const [userName, setUserName] = useState('');
  const [avatarIdx, setAvatarIdx] = useState(0);
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<null | 'lounge' | 'friends' | 'upload'>(null);
  const [pendingInvite, setPendingInvite] = useState<string | null>(null);

  const [theme, setTheme] = useState<ThemeKey>('obsidian');
  const [lang, setLang] = useState<LangKey>('ar');
  const [tab, setTab] = useState<TabKey>('focus');

  // Timer state
  const [mode, setMode] = useState<TimerMode>('up');
  const [elapsed, setElapsed] = useState(0);
  const [rem, setRem] = useState(25 * 60);
  const [run, setRun] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [mood, setMood] = useState<MoodKey>('cafe');
  const [lofi, setLofi] = useState(true);

  // Real Focus History (for Streak & 4h Goal Ring)
  const [sessions, setSessions] = useState<FocusSessionRecord[]>([]);

  // Tasks & Courses
  const [tasks, setTasks] = useState<TaskItem[]>(DEFAULT_TASKS);
  const [courses, setCourses] = useState<CommunityCourse[]>(INITIAL_COMMUNITY_COURSES);
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [activeSkill, setActiveSkill] = useState<string | null>(null);
  const [miniPlayer, setMiniPlayer] = useState<MiniPlayerLesson | null>(null);

  // Lounge & Realtime Social
  const [roomKey, setRoomKey] = useState('data-eng-late-nights');
  const [roomName, setRoomName] = useState(TXT.ar.roomName);
  const [loungeSeg, setLoungeSeg] = useState<'members' | 'prod' | 'chat'>('members');
  const [hideAllRanks, setHideAllRanks] = useState(false);
  const [members, setMembers] = useState<RoomMember[]>(INITIAL_MEMBERS);
  const [livePeers, setLivePeers] = useState<RoomPresencePayload[]>([]);
  const [chatMsgs, setChatMsgs] = useState<ChatMessage[]>(INITIAL_CHAT);
  const [friends, setFriends] = useState<FriendItem[]>(INITIAL_FRIENDS);
  const [privacy, setPrivacy] = useState<PrivacySettings>({
    broadcastLive: true,
    hideRank: false,
    studyBuddy: false,
    autoMuteChat: true,
  });

  // Modals & Toasts
  const [themeSheetOpen, setThemeSheetOpen] = useState(false);
  const [uploadCourseOpen, setUploadCourseOpen] = useState(false);
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [roomsModalOpen, setRoomsModalOpen] = useState(false);
  const [openSkill, setOpenSkill] = useState<SkillNode | null>(null);
  const [receipt, setReceipt] = useState<SessionReceipt | null>(null);
  const [topBanner, setTopBanner] = useState<TopBannerAlert | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const realtimeRef = useRef<ReturnType<typeof subscribeToStudyRoom> | null>(null);
  const runRef = useRef(run);
  const autoMuteRef = useRef(privacy.autoMuteChat);
  runRef.current = run;
  autoMuteRef.current = privacy.autoMuteChat;

  const isGuest = !supaUser;
  const L = TXT[lang];
  const myLook = AVATAR_PRESETS[avatarIdx] || AVATAR_PRESETS[0];

  const focusStats = useMemo(() => computeFocusStats(sessions), [sessions]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  };

  const showBanner = (alert: TopBannerAlert) => {
    setTopBanner(alert);
    setTimeout(() => setTopBanner((cur) => (cur === alert ? null : cur)), 5500);
  };

  const openPathlyWebsite = () => {
    if (typeof window !== 'undefined') {
      window.open(PATHLY_APP_ORIGIN, '_blank', 'noopener,noreferrer');
    }
  };

  // 1. Hydrate local state, parse ?invite=..., and subscribe to Supabase Auth
  useEffect(() => {
    setTheme(loadStore<ThemeKey>('theme', 'obsidian'));
    setLang(loadStore<LangKey>('lang', 'ar'));
    setUserName(loadStore<string>('name', ''));
    setAvatarIdx(loadStore<number>('av', 0));
    setTasks(loadStore<TaskItem[]>('tasks', DEFAULT_TASKS));
    const localCourses = loadStore<CommunityCourse[]>('courses', INITIAL_COMMUNITY_COURSES);
    setCourses(localCourses);
    loadPublicCoursesFromCloud(localCourses).then(setCourses);

    // Check URL for ?invite=...
    if (typeof window !== 'undefined') {
      const code = extractInviteCode(window.location.search);
      if (code) {
        setPendingInvite(code);
      }
    }

    const sb = getSupabaseClient();
    if (!sb) {
      loadFocusSessions(null).then(setSessions);
      return;
    }

    sb.auth.getSession().then(({ data }) => {
      const u = data.session?.user ?? null;
      setSupaUser(u);
      if (u) {
        const metaName = (u.user_metadata?.full_name as string) || u.email?.split('@')[0] || '';
        if (metaName) setUserName(metaName);
        if (typeof u.user_metadata?.avatar_idx === 'number') setAvatarIdx(u.user_metadata.avatar_idx);
        setAuth('app');
      }
      loadFocusSessions(u).then(setSessions);
    });

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      setSupaUser(u);
      if (u) {
        const metaName = (u.user_metadata?.full_name as string) || u.email?.split('@')[0] || '';
        if (metaName) setUserName(metaName);
        setAuth('app');
        loadFocusSessions(u).then(setSessions);
      }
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
      setRoomKey(`invite-${code}`);
      setRoomName(`Room #${code.slice(0, 8)}`);
      setTab('lounge');
      setAuth('app');
      showToast(TXT[lang].inviteJoinedToast.replace('{c}', code.slice(0, 10)));
    }
  }, [supaUser, pendingInvite, lang]);

  // 3. Sync HTML attributes for theme & RTL/LTR
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    saveStore('theme', theme);
    saveStore('lang', lang);
  }, [theme, lang]);

  // 4. Live Supabase Realtime Room Subscription (authenticated users)
  useEffect(() => {
    if (!supaUser || auth !== 'app') {
      realtimeRef.current?.unsubscribe();
      realtimeRef.current = null;
      setLivePeers([]);
      return;
    }

    const myName = userName || supaUser.email?.split('@')[0] || TXT[lang].you;
    const sub = subscribeToStudyRoom(
      roomKey,
      {
        userId: supaUser.id,
        name: myName,
        avatarIdx,
        status: run && privacy.broadcastLive ? 'studying' : 'break',
        elapsedSec: elapsed,
        hideRank: privacy.hideRank,
        taskTitle: activeTaskId ? tasks.find((t) => t.id === activeTaskId)?.title[lang] || '' : '',
        joinedAt: Date.now(),
      },
      {
        onPresenceSync: (peers) => setLivePeers(peers),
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
        onCapacityExceeded: () => {
          showToast(TXT[lang].roomFullToast);
        },
      }
    );

    realtimeRef.current = sub;
    return () => {
      sub.unsubscribe();
      realtimeRef.current = null;
    };
  }, [supaUser, auth, roomKey]);

  // Update Realtime presence when desk-lamp status, hideRank, or active task changes
  useEffect(() => {
    realtimeRef.current?.updatePresence({
      status: run && privacy.broadcastLive ? 'studying' : 'break',
      elapsedSec: elapsed,
      hideRank: privacy.hideRank,
      taskTitle: activeTaskId ? tasks.find((t) => t.id === activeTaskId)?.title[lang] || '' : '',
    });
  }, [run, privacy.broadcastLive, privacy.hideRank, activeTaskId, lang]);

  // 5. Live 1-second tick engine
  useEffect(() => {
    if (auth !== 'app') return;
    const id = setInterval(() => {
      if (run) {
        if (mode === 'up') {
          setElapsed((e) => e + 1);
        } else {
          setRem((r) => (r > 0 ? r - 1 : 0));
        }
      }
      setMembers((prev) => prev.map((m) => (m.active ? { ...m, sec: m.sec + 1 } : m)));
      setFriends((prev) => prev.map((f) => (f.status === 'studying' ? { ...f, sec: f.sec + 1 } : f)));
    }, 1000);
    return () => clearInterval(id);
  }, [auth, run, mode]);

  // Merge live Supabase Realtime peers into the Lounge board (up to 50 members)
  const mergedMembers: RoomMember[] = useMemo(() => {
    const realtimeMapped: RoomMember[] = livePeers.map((p) => ({
      id: `rt-${p.userId}`,
      name: { ar: p.name, en: p.name },
      sec: p.elapsedSec,
      active: p.status === 'studying',
      mood: p.status === 'studying' ? 'focus' : 'break',
      me: supaUser?.id === p.userId,
      look: AVATAR_PRESETS[p.avatarIdx] || AVATAR_PRESETS[0],
      task: { ar: p.taskTitle || 'جلسة تركيز', en: p.taskTitle || 'Focus session' },
    }));
    const baseWithoutMe = realtimeMapped.some((m) => m.me) ? members.filter((m) => !m.me) : members;
    return [...realtimeMapped, ...baseWithoutMe].slice(0, MAX_ROOM_MEMBERS);
  }, [livePeers, members, supaUser]);

  const activeTask = activeTaskId ? tasks.find((t) => t.id === activeTaskId) || null : null;

  const resolveActiveLesson = (): MiniPlayerLesson | null => {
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

  /** Auth Gate helper: guests get the friendly Sleeping Cat Pathly prompt */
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
    setTab('focus');
    setOpenSkill(null);
  };

  const handleStartTask = (task: TaskItem) => {
    setActiveTaskId(task.id);
    setActiveSkill(null);
    setMode('up');
    setElapsed(0);
    setStopped(false);
    setRun(true);
    setTab('focus');
  };

  const handleFinishTask = async () => {
    const loggedMin = Math.max(1, Math.round(elapsed / 60));
    const title = activeTask ? activeTask.title[lang] : activeSkill || L.countUp;
    if (activeTask) {
      const nextTasks = tasks.map((t) => (t.id === activeTask.id ? { ...t, done: true } : t));
      setTasks(nextTasks);
      syncTasksToCloud(supaUser, nextTasks);
    }

    // Persist completed focus session to Supabase + localStorage for real Streak & Daily Goal Ring
    const updatedSessions = await recordFocusSession(supaUser, {
      id: 'sess-' + Date.now(),
      title,
      durationMin: loggedMin,
      skill: activeTask?.skill || activeSkill || undefined,
      completedAt: new Date().toISOString(),
    });
    setSessions(updatedSessions);

    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setRun(false);
    setStopped(false);
    setElapsed(0);
    setActiveTaskId(null);
    setActiveSkill(null);
    setReceipt({ title, min: loggedMin, time, shared: false });
    showBanner({
      type: 'task',
      text: L.taskBannerText.replace('{t}', title).replace('{m}', String(loggedMin)),
    });
  };

  const handleShareReceipt = () => {
    if (!receipt) return;
    requireAuth('lounge', () => {
      const newMsg: ChatMessage = {
        id: 'c-' + Date.now(),
        memberIdx: 4,
        time: receipt.time,
        ticket: { title: receipt.title, min: receipt.min },
      };
      setChatMsgs((prev) => [...prev, newMsg]);
      realtimeRef.current?.broadcastChat({ ...newMsg, senderName: userName || L.you });
      setReceipt(null);
      setTab('lounge');
      setLoungeSeg('chat');
      showToast(L.ticketShared);
    });
  };

  const handleJoinRoomOrInvite = (rawInput: string) => {
    const code = extractInviteCode(rawInput);
    if (!code) return;
    setRoomKey(code.toLowerCase());
    setRoomName(rawInput.includes('http') || code.length > 14 ? `Room #${code.slice(0, 8)}` : rawInput);
    setRoomsModalOpen(false);
    setTab('lounge');
    showToast(L.inviteJoinedToast.replace('{c}', code.slice(0, 12)));
  };

  const handleAuthSuccess = (user: User, name?: string) => {
    setSupaUser(user);
    const resolved = name || (user.user_metadata?.full_name as string) || user.email?.split('@')[0] || '';
    if (resolved) {
      setUserName(resolved);
      saveStore('name', resolved);
    }
    setAuth('app');
    setAuthGateOpen(false);
    loadFocusSessions(user).then(setSessions);

    if (pendingAction === 'lounge') setTab('lounge');
    else if (pendingAction === 'friends') setFriendsModalOpen(true);
    else if (pendingAction === 'upload') setUploadCourseOpen(true);
    setPendingAction(null);
  };

  const navItems: Array<{ k: TabKey; label: string; d: string }> = [
    { k: 'focus', label: L.nav.focus, d: 'M12 6v6l4 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z' },
    { k: 'tasks', label: L.nav.tasks, d: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6l1 1 2-2 M4.5 12l1 1 2-2 M4.5 18l1 1 2-2' },
    { k: 'lounge', label: L.nav.lounge, d: 'M4 20h16 M8 20v-5h8v5 M10 15l1.2-6h1.6L14 15' },
    { k: 'path', label: L.nav.path, d: 'M5 19l4-6 4 2 6-9' },
    { k: 'pulse', label: L.nav.pulse, d: 'M3 12h4l2.5-6 4 12 3-8 1.5 2H21' },
  ];

  return (
    <div className="pwa-stage">
      <div className={`pwa-shell flex flex-col ${run && tab === 'focus' ? 'sanctuary' : ''}`}>
        {/* Subtle Desktop-Only Top Dynamic Island / Status Bar */}
        <div className="hidden md:flex items-center justify-between px-7 pt-3 pb-1 shrink-0 select-none" aria-hidden="true">
          <span className="font-mono-ed text-[11px] font-semibold" style={{ color: 'var(--ink)' }}>
            9:41
          </span>
          <div className="w-[96px] h-[24px] rounded-full bg-black/90 border border-white/10" />
          <div className="flex items-center gap-1.5 opacity-80">
            <span className="w-3.5 h-2 rounded-[2px] border border-current inline-block" />
          </div>
        </div>

        {/* Top Drop-Down Dynamic Notification Banner */}
        {topBanner && (
          <div className="absolute top-3 md:top-11 left-3 right-3 z-40">
            <div
              className="card-panel anim-banner px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2.5"
              style={{ borderColor: 'var(--a1)', boxShadow: '0 14px 40px rgba(0,0,0,0.55), 0 0 24px var(--halo)' }}
            >
              <div className="text-xs font-semibold leading-snug flex-1">{topBanner.text}</div>
              {topBanner.type === 'friend' && (
                <button
                  type="button"
                  onClick={() => {
                    setTopBanner(null);
                    requireAuth('lounge', () => setTab('lounge'));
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
              onPickAvatar={(idx) => {
                setAvatarIdx(idx);
                saveStore('av', idx);
              }}
              onOpenThemeSheet={() => setThemeSheetOpen(true)}
              onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
              onAuthSuccess={handleAuthSuccess}
              onContinueGuest={() => setAuth('app')}
              onOpenWebsite={openPathlyWebsite}
            />
          </div>
        ) : (
          <>
            <main className="flex-1 px-4 pt-3 pb-32 overflow-y-auto no-scrollbar">
              {tab === 'focus' && (
                <FocusTab
                  lang={lang}
                  theme={theme}
                  mode={mode}
                  elapsed={elapsed}
                  rem={rem}
                  run={run}
                  stopped={stopped}
                  mood={mood}
                  lofi={lofi}
                  myLook={myLook}
                  goalPercent={focusStats.goalPercent}
                  streakDays={focusStats.streakDays}
                  isGuest={isGuest}
                  activeTask={activeTask}
                  activeSkill={activeSkill}
                  activeLesson={resolveActiveLesson()}
                  miniPlayer={miniPlayer}
                  members={mergedMembers}
                  onOpenThemeSheet={() => setThemeSheetOpen(true)}
                  onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
                  onGoTasks={() => setTab('tasks')}
                  onSwitchTask={() => {
                    setRun(false);
                    setStopped(false);
                    setActiveTaskId(null);
                    setActiveSkill(null);
                    setTab('tasks');
                  }}
                  onWatchLesson={handleOpenMiniPlayer}
                  onCloseMiniPlayer={() => setMiniPlayer(null)}
                  onSelectMode={(m) => {
                    setMode(m);
                    setRun(false);
                    setStopped(false);
                    if (m === 'up') setElapsed(0);
                    else setRem(m * 60);
                  }}
                  onToggleRun={() => {
                    if (run) {
                      setRun(false);
                      setStopped(true);
                    } else {
                      setRun(true);
                      setStopped(false);
                    }
                  }}
                  onRestart={() => {
                    setRun(false);
                    setStopped(false);
                    setElapsed(0);
                    if (mode !== 'up') setRem(mode * 60);
                    showToast(L.restarted);
                  }}
                  onFinishTask={handleFinishTask}
                  onToggleLofi={() => setLofi((v) => !v)}
                  onSelectMood={setMood}
                  onWarmRoom={() => {
                    requireAuth('lounge', () => {
                      realtimeRef.current?.broadcastWarmth(userName || L.you, roomName);
                      showToast(L.warmToast);
                    });
                  }}
                />
              )}

              {tab === 'tasks' && (
                <TasksTab
                  lang={lang}
                  tasks={tasks}
                  courses={courses}
                  activeTaskId={activeTaskId}
                  onToggleDone={(id) => {
                    const target = tasks.find((t) => t.id === id);
                    const next = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
                    setTasks(next);
                    syncTasksToCloud(supaUser, next);
                    if (target && !target.done) {
                      showBanner({
                        type: 'task',
                        text: L.taskBannerText.replace('{t}', target.title[lang]).replace('{m}', String(target.min)),
                      });
                    }
                  }}
                  onDeleteTask={(id) => {
                    const next = tasks.filter((t) => t.id !== id);
                    setTasks(next);
                    syncTasksToCloud(supaUser, next);
                  }}
                  onSaveTask={(item) => {
                    const exists = tasks.some((t) => t.id === item.id);
                    const next = exists ? tasks.map((t) => (t.id === item.id ? item : t)) : [item, ...tasks];
                    setTasks(next);
                    syncTasksToCloud(supaUser, next);
                  }}
                  onStartTask={handleStartTask}
                  onWatchLesson={handleOpenMiniPlayer}
                />
              )}

              {tab === 'lounge' && (
                <LoungeTab
                  lang={lang}
                  roomName={roomName}
                  members={mergedMembers}
                  chatMsgs={chatMsgs}
                  friends={friends}
                  privacy={privacy}
                  hideAllRanks={hideAllRanks}
                  loungeSeg={loungeSeg}
                  onChangeSeg={setLoungeSeg}
                  onToggleRanks={() => setHideAllRanks((v) => !v)}
                  onOpenRooms={() => setRoomsModalOpen(true)}
                  onOpenFriends={() => requireAuth('friends', () => setFriendsModalOpen(true))}
                  onWarmMember={(n) => {
                    realtimeRef.current?.broadcastWarmth(userName || L.you, n);
                    showToast(L.warmSent.replace('{n}', n));
                  }}
                  onSendChat={(text) => {
                    const d = new Date();
                    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                    const msg: ChatMessage = { id: 'c-' + Date.now(), memberIdx: 4, time, text };
                    setChatMsgs((prev) => [...prev, msg]);
                    realtimeRef.current?.broadcastChat({ ...msg, senderName: userName || L.you });
                  }}
                  onJoinFriendRoom={(r) => handleJoinRoomOrInvite(r)}
                />
              )}

              {tab === 'path' && (
                <CoursesTab
                  lang={lang}
                  communityCourses={courses}
                  onOpenUpload={() => requireAuth('upload', () => setUploadCourseOpen(true))}
                  onToggleEnroll={(id) => {
                    const next = courses.map((c) => (c.id === id ? { ...c, enrolled: !c.enrolled } : c));
                    setCourses(next);
                    saveStore('courses', next);
                  }}
                  onAddCourseToTasks={(c) => {
                    const newTask: TaskItem = {
                      id: Date.now(),
                      title: { ar: c.title, en: c.title },
                      tag: 'study',
                      min: 45,
                      done: false,
                      lessonId: c.id,
                    };
                    const next = [newTask, ...tasks];
                    setTasks(next);
                    syncTasksToCloud(supaUser, next);
                    showToast(L.taskLinkedToast.replace('{t}', c.title));
                  }}
                  onAddLessonToTasks={(ls: YouTubeLesson) => {
                    const newTask: TaskItem = {
                      id: Date.now(),
                      title: ls.title,
                      tag: 'study',
                      min: 30,
                      done: false,
                      lessonId: ls.id,
                    };
                    const next = [newTask, ...tasks];
                    setTasks(next);
                    syncTasksToCloud(supaUser, next);
                    showToast(L.taskLinkedToast.replace('{t}', ls.title[lang]));
                  }}
                  onWatchLesson={handleOpenMiniPlayer}
                  onOpenSkill={(sk) => setOpenSkill(sk)}
                  onOpenWebsite={openPathlyWebsite}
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
                  onTogglePrivacy={(k) => setPrivacy((p) => ({ ...p, [k]: !p[k] }))}
                  onOpenFriends={() => requireAuth('friends', () => setFriendsModalOpen(true))}
                  onOpenThemeSheet={() => setThemeSheetOpen(true)}
                  onPickLang={setLang}
                  onSignOut={async () => {
                    setRun(false);
                    if (supaUser) await signOutUser();
                    setSupaUser(null);
                    setAuth('login');
                  }}
                  onOpenWebsite={openPathlyWebsite}
                />
              )}
            </main>

            {/* Floating Bottom 5-Tab Navigation Bar */}
            <nav
              aria-label="Primary"
              className="absolute bottom-3 left-3 right-3 z-30 p-1.5 rounded-[22px] flex items-center gap-1"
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
                    onClick={() => {
                      if (t.k === 'lounge') {
                        requireAuth('lounge', () => setTab('lounge'));
                      } else {
                        setTab(t.k);
                      }
                    }}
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
          </>
        )}

        {/* Friendly Sleeping Cat Auth Gate Modal for Guests */}
        {authGateOpen && (
          <AuthGateModal
            lang={lang}
            hasInvite={Boolean(pendingInvite)}
            onSignIn={() => {
              setAuthGateOpen(false);
              setAuth('login');
            }}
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
          friends={friends}
          userName={userName}
          onCloseAll={() => {
            setReceipt(null);
            setThemeSheetOpen(false);
            setUploadCourseOpen(false);
            setFriendsModalOpen(false);
            setRoomsModalOpen(false);
            setOpenSkill(null);
          }}
          onShareReceipt={handleShareReceipt}
          onPickTheme={(t) => {
            setTheme(t);
            setThemeSheetOpen(false);
          }}
          onPublishCourse={async (c) => {
            const next = [c, ...courses];
            setCourses(next);
            saveStore('courses', next);
            setUploadCourseOpen(false);
            await publishCourseToCloud(supaUser, c);
            showToast(L.courseAdded);
          }}
          onAddFriendPeer={async (peerId) => {
            await sendFriendRequestCloud(supaUser, peerId);
            showToast(L.friendCodeAdded);
          }}
          onCopyFriendCode={() => {
            navigator.clipboard?.writeText(MY_FRIEND_CODE).catch(() => {});
          }}
          onJoinRoom={handleJoinRoomOrInvite}
          onStartSkill={(sk) => {
            setActiveSkill(sk.name);
            setActiveTaskId(null);
            setOpenSkill(null);
            setMode('up');
            setElapsed(0);
            setRun(true);
            setTab('focus');
          }}
          onAddSkillTask={(sk) => {
            const newTask: TaskItem = {
              id: Date.now(),
              title: sk.lessonTitle,
              tag: 'study',
              min: 35,
              done: false,
              skill: sk.name,
              ytUrl: `https://www.youtube.com/watch?v=${sk.lessonVideoId}`,
            };
            const next = [newTask, ...tasks];
            setTasks(next);
            syncTasksToCloud(supaUser, next);
            setOpenSkill(null);
            showToast(L.taskLinkedToast.replace('{t}', sk.lessonTitle[lang]));
          }}
          onWatchLesson={handleOpenMiniPlayer}
        />

        {/* Toast Pill */}
        {toast && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
            <div
              className="card-panel anim-up px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap"
              style={{ borderColor: 'var(--a1)', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}
            >
              {toast}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
