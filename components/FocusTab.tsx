'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { MOODS, TAGS, THEMES, TXT } from '@/data/i18n';
import { formatTimerClock, getTimeGreeting, parseSmartDuration } from '@/lib/focusEngine';
import { LangKey, MoodKey, RoomMember, TaskItem, ThemeKey, TimerMode, VideoWatchProgress } from '@/types/focuzzz';
import { CafeWindowScene, StandaloneCatMascot, UserAvatar } from './MascotAndAvatars';
import { MiniPlayerLesson, YouTubeMiniPlayer } from './YouTubeMiniPlayer';

const DIAL_TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i * 6 - 90) * (Math.PI / 180);
  const major = i % 5 === 0;
  const r1 = major ? 131 : 134;
  const r2 = 140;
  return {
    i,
    x1: (150 + r1 * Math.cos(a)).toFixed(1),
    y1: (150 + r1 * Math.sin(a)).toFixed(1),
    x2: (150 + r2 * Math.cos(a)).toFixed(1),
    y2: (150 + r2 * Math.sin(a)).toFixed(1),
    major,
  };
});

function fmtMMSS(sec: number) {
  return formatTimerClock(sec);
}

export function FocusTab({
  lang,
  theme,
  mode,
  elapsed,
  rem,
  run,
  stopped,
  sessionType,
  mood,
  lofi,
  ambientVol,
  myPhotoUrl,
  myAvatarIdx,
  myName,
  goalPercent,
  streakDays,
  isGuest,
  isAdmin,
  activeRoomName,
  activeTask,
  activeSkill,
  activeLesson,
  miniPlayer,
  videoProgressMap,
  members,
  onPickTheme,
  onOpenThemeSheet,
  onToggleLang,
  onGoTasks,
  onGoPulse,
  onSignInNow,
  onSwitchTask,
  onWatchLesson,
  onVideoPlay,
  onVideoPause,
  onVideoEnd,
  onVideoProgress,
  onWarnUnfinishedExit,
  onCloseMiniPlayer,
  onSelectMode,
  onToggleRun,
  onRestart,
  onFinishTask,
  onToggleLofi,
  onChangeAmbientVol,
  onSelectMood,
  onWarmRoom,
}: {
  lang: LangKey;
  theme: ThemeKey;
  mode: TimerMode;
  elapsed: number;
  rem: number;
  run: boolean;
  stopped: boolean;
  sessionType: 'focus' | 'break';
  mood: MoodKey;
  lofi: boolean;
  ambientVol: number;
  myPhotoUrl?: string | null;
  myAvatarIdx: number;
  myName: string;
  goalPercent: number;
  streakDays: number;
  isGuest: boolean;
  isAdmin: boolean;
  activeRoomName: string | null;
  activeTask: TaskItem | null;
  activeSkill: string | null;
  activeLesson: MiniPlayerLesson | null;
  miniPlayer: MiniPlayerLesson | null;
  videoProgressMap: Record<string, VideoWatchProgress>;
  members: RoomMember[];
  onPickTheme: (t: ThemeKey) => void;
  onOpenThemeSheet: () => void;
  onToggleLang: () => void;
  onGoTasks: () => void;
  onGoPulse: () => void;
  onSignInNow: () => void;
  onSwitchTask: () => void;
  onWatchLesson: (lesson: MiniPlayerLesson) => void;
  onVideoPlay: (lesson: MiniPlayerLesson) => void;
  onVideoPause: (lesson: MiniPlayerLesson) => void;
  onVideoEnd: (lesson: MiniPlayerLesson) => void;
  onVideoProgress: (lesson: MiniPlayerLesson, watchedSec: number, durationSec: number, completed: boolean) => void;
  onWarnUnfinishedExit: (lesson: MiniPlayerLesson, percent: number) => void;
  onCloseMiniPlayer: () => void;
  onSelectMode: (m: TimerMode) => void;
  onToggleRun: () => void;
  onRestart: () => void;
  onFinishTask: () => void;
  onToggleLofi: () => void;
  onChangeAmbientVol: (v: number) => void;
  onSelectMood: (m: MoodKey) => void;
  onWarmRoom: () => void;
}) {
  const L = TXT[lang];
  const [customOpen, setCustomOpen] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [videoFirstMode, setVideoFirstMode] = useState(true);
  const parsedCustom = useMemo(() => parseSmartDuration(customInput), [customInput]);

  useEffect(() => {
    if (miniPlayer?.videoId) {
      setVideoFirstMode(true);
    }
  }, [miniPlayer?.videoId]);

  const isCafe = theme === 'cafe';
  const isLavender = theme === 'lavender';
  const isObsidian = theme === 'obsidian';
  const isCosmic = theme === 'cosmic' || theme === 'abyss';
  const isCountUp = mode === 'up';
  const isStandardPreset = mode === 'up' || mode === 25 || mode === 50 || mode === 60 || mode === 90;
  const clockSec = isCountUp ? elapsed : rem;
  const prog = isCountUp ? (elapsed % 3600) / 3600 : Math.min(1, Math.max(0, 1 - rem / ((mode as number) * 60)));
  const ringOff = (753.98 * (1 - prog)).toFixed(2);
  const rad = ((prog * 360 - 90) * Math.PI) / 180;
  const hx = (150 + 120 * Math.cos(rad)).toFixed(2);
  const hy = (150 + 120 * Math.sin(rad)).toFixed(2);

  const applyCustomDuration = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!parsedCustom.minutes) return;
    onSelectMode(parsedCustom.minutes);
    setCustomOpen(false);
    setCustomInput('');
  };

  const hasActiveFocus = !!(activeTask || activeSkill || miniPlayer);
  const activeTitle = activeTask ? activeTask.title : activeSkill || miniPlayer?.title || '';
  const isVideoFirst = Boolean(miniPlayer && videoFirstMode);
  const activeVideoId = miniPlayer?.videoId || activeLesson?.videoId || null;
  const activeVideoProgress = activeVideoId ? videoProgressMap[activeVideoId] : undefined;
  const activeVideoPct = activeVideoProgress?.percent ?? 0;
  const activeVideoDone = Boolean(activeVideoProgress?.completed || activeVideoPct >= 90);
  const activeVideoLocked = Boolean(activeVideoId && !activeVideoDone);
  const activeTag = activeTask ? TAGS.find((g) => g.k === activeTask.tag) || TAGS[0] : null;
  const isBreak = sessionType === 'break';
  const statusText = run ? (isBreak ? L.onBreakStatus : L.running) : stopped ? L.stopped : L.ready;
  const curThemeObj = THEMES.find((t) => t.k === theme) || THEMES[0];
  const greetingText = getTimeGreeting(lang);

  const renderControls = () => {
    if (stopped) {
      const canSaveSession = !isBreak && (hasActiveFocus || elapsed >= 60);
      return (
        <div className="mt-4 flex flex-col items-center gap-2.5">
          {isBreak && (
            <button
              type="button"
              onClick={onRestart}
              className="primary-btn w-full max-w-[260px] h-12 rounded-full font-fun text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>☕</span>
              <span>{lang === 'ar' ? 'إنهاء الاستراحة' : 'End Break'}</span>
            </button>
          )}
          {!isBreak && elapsed < 60 && (
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              {lang === 'ar' ? 'الجلسة بتتحسب بعد دقيقة تركيز' : 'Focus time is recorded after one minute'}
            </p>
          )}
          {canSaveSession && (
            <button
              type="button"
              id="finish-task-btn"
              disabled={activeVideoLocked}
              onClick={onFinishTask}
              className="primary-btn w-full max-w-[260px] h-12 rounded-full font-fun text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span>{activeVideoLocked ? '🔒' : '✦'}</span>
              <span className="truncate px-2">
                {activeVideoLocked
                  ? lang === 'ar'
                    ? `أكمل الفيديو أولاً (${activeVideoPct}%)`
                    : `Finish video to complete (${activeVideoPct}%)`
                  : hasActiveFocus
                    ? L.finishBtn
                    : lang === 'ar'
                      ? 'حفظ جلسة التركيز'
                      : 'Save Focus Session'}
              </span>
            </button>
          )}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={onToggleRun}
              className="card-panel press h-10 px-4 rounded-full text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)' }}
            >
              ▶ {L.resumeBtn}
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="card-panel press h-10 px-4 rounded-full text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              ↺ {L.restartBtn}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-center gap-3 mt-4">
        <button
          type="button"
          onClick={onRestart}
          aria-label={L.restartBtn}
          className="card-panel press w-11 h-11 rounded-full grid place-items-center cursor-pointer"
          style={{ color: 'var(--muted)' }}
        >
          ↺
        </button>
        <button
          type="button"
          onClick={onToggleRun}
          id="timer-toggle-btn"
          className="primary-btn h-12 px-7 min-w-[144px] rounded-full font-fun text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>{run ? '⏸' : '▶'}</span>
          <span>{run ? L.stopBtn : stopped ? L.resumeBtn : L.startBtn}</span>
        </button>
        <button
          type="button"
          onClick={onToggleLofi}
          aria-label="Audio"
          className="card-panel press w-11 h-11 rounded-full grid place-items-center cursor-pointer"
          style={{
            color: lofi ? 'var(--a2)' : 'var(--muted)',
            borderColor: lofi ? 'var(--a1)' : 'var(--line)',
          }}
        >
          🎧
        </button>
      </div>
    );
  };

  return (
    <div>
      {/* Exact Focuzzz Header: Avatar + Logo + Non-Truncating Focuzzz + Streak & Compact Guest + Sign In + Themes + ع */}
      <header className="focus-header fo-dim flex items-center justify-between gap-1.5 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onGoPulse}
            className="relative w-10 h-10 shrink-0 bg-transparent border-0 p-0 cursor-pointer"
            title={L.goalRingLbl}
          >
            <svg viewBox="0 0 44 44" className="absolute inset-0 w-full h-full -rotate-90" aria-hidden="true">
              <circle cx="22" cy="22" r="19.5" fill="none" stroke="var(--line)" strokeWidth="2.5" />
              <circle
                cx="22"
                cy="22"
                r="19.5"
                fill="none"
                stroke="var(--a1)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="122.5"
                strokeDashoffset={(122.5 * (1 - Math.max(0.05, goalPercent / 100))).toFixed(1)}
              />
            </svg>
            <span className="absolute inset-[4px] rounded-full overflow-hidden block">
              <UserAvatar photoUrl={myPhotoUrl} name={myName} avatarIdx={myAvatarIdx} size={32} mood="focus" />
            </span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <img
                src="/logo.png"
                alt="Focuzzz"
                width={18}
                height={18}
                className="w-[18px] h-[18px] rounded-[5px] shrink-0 object-cover"
              />
              <span className="font-fun text-[15px] font-bold leading-none whitespace-nowrap shrink-0" dir="ltr">
                <span style={{ color: 'var(--ink)' }}>Focu</span>
                <span style={{ color: 'var(--brand-zzz, #7C3AED)' }}>zzz</span>
              </span>
            </div>
            <div className="flex items-center gap-1 mt-1">
              <span
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full font-sans tabular-nums text-[10px] font-bold shrink-0"
                style={{ background: 'var(--soft)', color: 'var(--a2)' }}
              >
                🔥 {streakDays}
              </span>
              {isAdmin && !isGuest ? (
                <button
                  type="button"
                  onClick={onGoPulse}
                  className="press text-[8.5px] px-1.5 py-0.5 rounded-full font-bold border-0 cursor-pointer shrink-0"
                  style={{ background: 'var(--a1)', color: 'var(--on-a1)' }}
                >
                  ADMIN
                </button>
              ) : (
                <span
                  className="account-badge text-[8.5px] px-1.5 py-0.5 rounded-full font-semibold whitespace-nowrap shrink-0"
                  style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}
                >
                  {isGuest ? (lang === 'ar' ? 'ضيف' : 'Guest') : L.signedInBadge}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isGuest && (
            <button
              type="button"
              onClick={onSignInNow}
              className="primary-btn h-8 px-3 rounded-full text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              {L.signInNow}
            </button>
          )}
          <button
            type="button"
            id="theme-pill-btn" aria-label={L.themeBtn}
            onClick={onOpenThemeSheet}
            className="card-panel press h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)', background: 'var(--surface)' }}
          >
            <span
              className="w-3.5 h-3.5 rounded-full block shrink-0"
              style={{
                background: curThemeObj.fill,
                boxShadow: '0 0 10px var(--halo)',
                border: '1px solid var(--a1)',
              }}
            />
            <span>{L.themeBtn}</span>
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            className="card-panel press w-8 h-8 rounded-full font-mono-ed text-[11px] font-semibold cursor-pointer grid place-items-center shrink-0"
            style={{ color: 'var(--ink)' }}
            dir="ltr"
          >
            {lang === 'ar' ? 'EN' : 'ع'}
          </button>
        </div>
      </header>

      {/* Subtle Time-Aware Cozy Greeting (00:00–04:59 = Good night / Late night study) */}
      <div className="fo-dim mt-2.5 flex items-center justify-between gap-2 px-0.5">
        <span className="text-[11.5px] font-medium truncate" style={{ color: 'var(--muted)' }}>
          {greetingText}
          {myName && !isGuest ? `, ${myName}` : ''}
        </span>
      </div>

      {/* Stable-Position In-App YouTube Mini-Player (Always visibly docked in BOTH Video-First & Clock Dial modes) */}
      {miniPlayer && (
        <YouTubeMiniPlayer
          lang={lang}
          lesson={miniPlayer}
          prominent={isVideoFirst}
          compact={!isVideoFirst}
          timerRunning={run}
          progress={videoProgressMap[miniPlayer.videoId]}
          labels={{
            miniPlayerTitle: L.miniPlayerTitle,
            collapsePlayer: L.collapsePlayer,
            expandPlayer: L.expandPlayer,
            openYt: L.openYt,
          }}
          modeToggleLabel={
            isVideoFirst
              ? lang === 'ar'
                ? '⏱ الساعة'
                : '⏱ Clock Dial'
              : lang === 'ar'
                ? '🎬 الفيديو'
                : '🎬 Video Focus'
          }
          onToggleViewMode={() => setVideoFirstMode((v) => !v)}
          onVideoPlay={onVideoPlay}
          onVideoPause={onVideoPause}
          onVideoEnd={onVideoEnd}
          onVideoProgress={onVideoProgress}
          onWarnUnfinishedExit={onWarnUnfinishedExit}
          onClose={onCloseMiniPlayer}
        />
      )}

      {/* Active Task Banner OR Select Task Pill (Only when no lesson video is docked) */}
      {!miniPlayer &&
        (hasActiveFocus ? (
          <div
            id="active-task-banner"
            className="card-panel anim-up mt-3.5 px-3.5 py-2.5 rounded-2xl"
            style={{ borderColor: 'var(--a1)', boxShadow: '0 0 24px var(--halo)' }}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ background: 'var(--a1)', animation: run ? 'dotBlink 1.5s infinite' : 'none' }}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-mono-ed text-[10px] uppercase" style={{ color: 'var(--a2)' }}>
                    <span>{isBreak ? (lang === 'ar' ? 'استراحة' : 'Break') : L.activeTaskLbl}</span>
                    {activeTag && (
                      <>
                        <span>·</span>
                        <span style={{ color: activeTag.col }}>{activeTag[lang]}</span>
                      </>
                    )}
                  </div>
                  <div className="text-[14px] font-semibold truncate mt-0.5">{activeTitle}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onSwitchTask}
                className="press h-7 px-2.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer"
                style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--muted)' }}
              >
                {L.backToList}
              </button>
            </div>
            {activeLesson && (
              <div className="mt-2.5 pt-2 flex items-center justify-between gap-2" style={{ borderTop: '1px solid var(--line)' }}>
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-5 h-5 rounded-md grid place-items-center text-[9px] shrink-0"
                    style={{ background: 'rgba(244,63,94,0.20)', color: '#FDA4AF' }}
                  >
                    ▶
                  </span>
                  <span className="text-[11.5px] font-medium truncate" style={{ color: 'var(--muted)' }}>
                    {activeLesson.title}
                  </span>
                </div>
                <button
                  type="button"
                  id="watch-active-btn"
                  onClick={() => onWatchLesson(activeLesson)}
                  className="press h-7 px-2.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                  style={{ background: 'var(--soft)', border: '1px solid var(--a1)', color: 'var(--ink)' }}
                >
                  {L.watchLesson}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="fo-dim mt-3.5 flex justify-center">
            <button
              type="button"
              onClick={onGoTasks}
              className="card-panel press inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium max-w-full cursor-pointer"
              style={{ color: 'var(--muted)', borderStyle: 'dashed' }}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--a2)' }} />
              <span className="truncate">{L.pickTaskPill}</span>
            </button>
          </div>
        ))}

      {/* Mode / Preset Strip + Smart Custom Time Input */}
      <div className="timer-presets fo-dim flex items-center justify-center gap-1.5 mt-3.5 flex-wrap">
        {(['up', 25, 50, 60, 90] as TimerMode[]).map((v) => {
          const on = v === mode;
          return (
            <button
              key={String(v)}
              aria-pressed={on}
              type="button"
              onClick={() => {
                setCustomOpen(false);
                onSelectMode(v);
              }}
              className="press h-7 px-2.5 rounded-full font-sans tabular-nums text-[11px] font-medium cursor-pointer"
              style={{
                background: on ? 'var(--soft)' : 'transparent',
                color: on ? 'var(--ink)' : 'var(--muted)',
                border: `1px solid ${on ? 'var(--a1)' : 'transparent'}`,
              }}
            >
              {v === 'up' ? L.countUp : `${v}m`}
            </button>
          );
        })}
        <button
          type="button"
          id="custom-time-toggle-btn" aria-expanded={customOpen}
          onClick={() => setCustomOpen((v) => !v)}
          className="press h-7 px-2.5 rounded-full font-sans tabular-nums text-[11px] font-semibold cursor-pointer"
          style={{
            background: customOpen || !isStandardPreset ? 'var(--soft)' : 'transparent',
            color: customOpen || !isStandardPreset ? 'var(--ink)' : 'var(--a2)',
            border: `1px solid ${customOpen || !isStandardPreset ? 'var(--a1)' : 'var(--line)'}`,
          }}
        >
          {!isStandardPreset && typeof mode === 'number' ? `⏱ ${mode}m` : `+ ${L.customTimeBtn}`}
        </button>
      </div>

      {/* Smart Focus Time Input (2h, 1h 30m, 45m, 120m) */}
      {customOpen && (
        <form
          onSubmit={applyCustomDuration}
          className="card-panel anim-up mt-2.5 px-3 py-2.5 rounded-2xl"
          style={{ borderColor: 'var(--line-strong)' }}
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              id="smart-time-input"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder={L.customTimePh}
              dir="ltr"
              autoFocus
              className="flex-1 h-9 px-3 rounded-xl text-xs font-sans tabular-nums"
              style={{
                background: 'var(--bg)',
                border: '1px solid var(--line)',
                color: 'var(--ink)',
              }}
            />
            <button
              type="submit"
              disabled={!parsedCustom.minutes}
              className="primary-btn h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40"
            >
              {L.customTimeApply}
            </button>
          </div>
          <div className="mt-1.5 text-[11px] font-medium px-1" style={{ color: parsedCustom.minutes ? 'var(--a2)' : 'var(--muted)' }}>
            {customInput.trim()
              ? parsedCustom.minutes
                ? lang === 'ar'
                  ? `✦ ${parsedCustom.previewAr}`
                  : `✦ ${parsedCustom.previewEn}`
                : L.customTimeInvalid
              : lang === 'ar'
                ? 'مثال: 2h أو 1h 30m أو 45m أو 120'
                : 'Examples: 2h, 1h 30m, 45m, 120m, or 90'}
          </div>
        </form>
      )}

      {/* GIANT TIMER CENTERPIECE OR COMPACT VIDEO-FIRST LIVE TIMER BAR */}
      {isVideoFirst ? (
        <section
          id="video-first-timer-bar"
          className="card-panel anim-up mt-3 p-4 rounded-[24px]"
          style={{
            borderColor: run ? 'var(--a1)' : 'var(--line-strong)',
            boxShadow: run ? '0 0 28px var(--halo)' : undefined,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ background: run ? 'var(--a1)' : 'var(--muted)', animation: run ? 'dotBlink 1.5s infinite' : 'none' }}
              />
              <div className="min-w-0">
                <div className="text-[12.5px] font-bold truncate" style={{ color: 'var(--ink)' }}>
                  {activeTitle || miniPlayer?.title}
                </div>
                <div
                  className="font-mono-ed text-[10px] uppercase font-semibold"
                  style={{ color: run ? 'var(--a2)' : 'var(--muted)' }}
                >
                  {statusText} · {isCountUp ? L.countUp : `${mode}m`}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setVideoFirstMode(false)}
              className="press h-7 px-2.5 rounded-full text-[10.5px] font-semibold shrink-0 cursor-pointer"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--muted)' }}
            >
              ⏱ {lang === 'ar' ? 'الساعة' : 'Clock Dial'}
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <div
              id="timer-clock"
              dir="ltr"
              role="timer"
              className="font-sans tabular-nums font-bold text-[42px] leading-none tracking-tight"
              style={{ color: 'var(--ink)' }}
            >
              {fmtMMSS(clockSec)}
            </div>
            <div className="text-[11px] text-end" style={{ color: 'var(--muted)' }}>
              {run
                ? lang === 'ar'
                  ? 'المؤقت يعمل مع الدرس ✦'
                  : 'Timer synced with lesson ✦'
                : lang === 'ar'
                  ? 'شغّل الفيديو لبدء التركيز تلقائيًا'
                  : 'Play video to auto-start timer'}
            </div>
          </div>

          {!isCountUp && (
            <div className="mt-2.5 w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg)' }}>
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.round(prog * 100)}%`, background: 'linear-gradient(90deg, var(--a1), var(--a2))' }}
              />
            </div>
          )}

          {renderControls()}
        </section>
      ) : isCafe ? (
        <section className="card-panel anim-up mt-3 rounded-[28px] overflow-hidden" style={{ borderColor: 'var(--line-strong)' }}>
          <div className="w-full h-[146px]">
            <CafeWindowScene mood={mood} running={run} />
          </div>
          <div className="px-5 pt-2 pb-5 text-center">
            <span
              className="font-mono-ed text-[10.5px] uppercase font-semibold"
              style={{ color: run ? 'var(--a1)' : 'var(--muted)' }}
            >
              {statusText}
            </span>
            <div id="timer-clock" dir="ltr" role="timer" className="font-sans tabular-nums font-bold text-[52px] leading-none mt-1">
              {fmtMMSS(clockSec)}
            </div>
            <div className="mt-3 mx-auto max-w-[230px] h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg)' }}>
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.round(prog * 100)}%`, background: 'linear-gradient(90deg, var(--a1), var(--a2))' }}
              />
            </div>
            {renderControls()}
          </div>
        </section>
      ) : (
        <div
          className={
            isLavender
              ? 'relative -mx-4 px-4 pt-3 pb-5 mt-2 text-center overflow-hidden'
              : 'mt-2 text-center'
          }
        >
          {/* Scenic Lavender Mountain Cabin Background — STRICTLY on Study Violet (Lavender) theme ONLY */}
          {isLavender && (
            <>
              <img
                src="/timer-bg.png"
                alt=""
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center"
                style={{ opacity: 0.9 }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, #F3EEFF 0%, rgba(243,238,255,0.18) 22%, rgba(243,238,255,0.26) 76%, #F3EEFF 100%)',
                }}
              />
            </>
          )}

          <div className="relative z-10">
            <div className="dial-mascot mb-1">
              <StandaloneCatMascot mode={run && !isBreak ? 'study' : 'sleep'} compact />
            </div>
            {/* Frosted Glass Dial on Study Violet; Original Clean Minimal Dial on the 4 Dark Themes */}
            <div
              role="button"
              tabIndex={0}
              onClick={onToggleRun}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onToggleRun();
                }
              }}
              aria-label={run ? L.stopBtn : L.startBtn}
              className={
                isLavender
                  ? 'relative dial-fluid mx-auto rounded-full backdrop-blur-md bg-white/65 cursor-pointer'
                  : 'relative dial-fluid mx-auto rounded-full cursor-pointer'
              }
              style={
                isLavender
                  ? {
                      border: '1px solid rgba(109, 40, 217, 0.28)',
                      boxShadow:
                        '0 14px 40px rgba(109, 40, 217, 0.16), inset 0 1px 0 rgba(255,255,255,0.75)',
                    }
                  : isObsidian
                    ? { background: '#0A0A0B' }
                    : isCosmic
                      ? { boxShadow: '0 0 36px var(--halo)' }
                      : undefined
              }
            >
              {run && !isObsidian && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2 rounded-full"
                  style={{ border: '1px solid var(--a1)', animation: 'pulseBreath 5s ease-in-out infinite' }}
                />
              )}
              <svg viewBox="0 0 300 300" className="absolute inset-0 w-full h-full" aria-hidden="true">
                {DIAL_TICKS.map((t) => {
                  const isCardinal = t.i % 15 === 0;
                  return (
                    <line
                      key={t.i}
                      x1={t.x1}
                      y1={t.y1}
                      x2={t.x2}
                      y2={t.y2}
                      stroke={isObsidian ? (isCardinal ? '#52525B' : '#2A2A2E') : 'var(--ink)'}
                      strokeOpacity={isObsidian ? 1 : t.major ? 0.42 : 0.18}
                      strokeWidth={isCardinal && isObsidian ? 1.6 : t.major ? 1.4 : 1}
                      strokeLinecap="round"
                    />
                  );
                })}
                <circle
                  cx="150"
                  cy="150"
                  r="120"
                  fill="none"
                  stroke={isObsidian ? '#1E1E22' : 'var(--line)'}
                  strokeWidth="1.2"
                />
                <circle
                  cx="150"
                  cy="150"
                  r="120"
                  fill="none"
                  stroke={isObsidian ? '#FFFFFF' : 'var(--a1)'}
                  strokeWidth={isObsidian ? '2.2' : '2.8'}
                  strokeLinecap="round"
                  strokeDasharray="753.98"
                  strokeDashoffset={ringOff}
                  transform="rotate(-90 150 150)"
                  style={{
                    transition: 'stroke-dashoffset .85s linear',
                    filter: isCosmic ? 'drop-shadow(0 0 8px var(--a1))' : 'none',
                  }}
                />
                {!isObsidian && (
                  <g
                    style={{
                      transformOrigin: '150px 150px',
                      animation: 'secondSweep 60s linear infinite',
                      animationPlayState: run ? 'running' : 'paused',
                      opacity: run ? 0.55 : 0,
                    }}
                  >
                    <line x1="150" y1="150" x2="150" y2="34" stroke="var(--a2)" strokeWidth="1" strokeLinecap="round" />
                  </g>
                )}
                {isObsidian ? (
                  <circle cx={hx} cy={hy} r="4.5" fill="#0A0A0B" stroke="#FFFFFF" strokeWidth="2" />
                ) : (
                  <>
                    <circle cx={hx} cy={hy} r="5" fill="var(--a2)" />
                    <circle cx={hx} cy={hy} r="2" fill="var(--bg)" />
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-8">
                <span
                  className="font-mono-ed text-[10px] uppercase font-medium"
                  style={{
                    color: isObsidian ? '#7A7A85' : run ? 'var(--a1)' : 'var(--muted)',
                    letterSpacing: lang === 'ar' ? '0' : isObsidian ? '0.2em' : '0.08em',
                  }}
                >
                  {statusText}
                </span>
                <div
                  id="timer-clock"
                  dir="ltr"
                  role="timer"
                  className={
                    isObsidian
                      ? 'tabular text-[56px] font-normal leading-none mt-2'
                      : 'font-sans tabular-nums text-[50px] font-medium leading-none mt-1.5'
                  }
                  style={{
                    color: isObsidian ? '#FFFFFF' : 'var(--ink)',
                    fontFamily: isObsidian ? "'Cormorant Garamond', Georgia, serif" : undefined,
                  }}
                >
                  {fmtMMSS(clockSec)}
                </div>
                {isObsidian ? (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 max-w-[175px]">
                    <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                    <span className="text-[11px] font-normal truncate" style={{ color: '#8E8E98' }}>
                      {hasActiveFocus ? activeTitle : lang === 'ar' ? 'تركيز حر' : 'Free Focus'}
                    </span>
                  </div>
                ) : (
                  <span className="font-mono-ed text-[10.5px] font-medium mt-2 truncate max-w-[180px]" style={{ color: 'var(--muted)' }}>
                    {hasActiveFocus ? `• ${activeTitle}` : isCountUp ? (L.countUp.includes('∞') ? L.countUp : `${L.countUp} ∞`) : `${mode}m`}
                  </span>
                )}
              </div>
            </div>
            {renderControls()}
          </div>
        </div>
      )}

      {/* Ambient Mood Pills — Clean Balanced 2x2 Grid */}
      <div className="fo-dim grid grid-cols-2 gap-2 mt-4">
        {MOODS.map((m) => {
          const on = m.k === mood;
          return (
            <button
              key={m.k}
              type="button"
              onClick={() => onSelectMood(m.k)}
              className="press h-9 px-3 rounded-xl text-[11.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{
                background: on ? 'var(--surface-2)' : 'var(--surface)',
                border: `1px solid ${on ? 'var(--line-strong)' : 'var(--line)'}`,
                color: on ? 'var(--ink)' : 'var(--muted)',
              }}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: m.col }} />
              <span className="truncate">{m[lang]}</span>
              {on && lofi && (
                <span className="inline-flex items-end gap-[1.5px] h-2.5 shrink-0">
                  <span className="w-[1.5px] h-full bg-current origin-bottom" style={{ animation: 'eqWave .7s ease-in-out infinite alternate' }} />
                  <span className="w-[1.5px] h-full bg-current origin-bottom" style={{ animation: 'eqWave .9s -.3s ease-in-out infinite alternate' }} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Ambient Volume Slider (visible when procedural Web Audio is active) */}
      {lofi && (
        <div className="fo-dim mt-2.5 px-3 py-2 rounded-xl card-panel flex items-center gap-2.5">
          <span className="text-xs shrink-0" style={{ color: 'var(--a2)' }}>
            🔊
          </span>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={ambientVol}
            onChange={(e) => onChangeAmbientVol(parseFloat(e.target.value))}
            aria-label="Ambient volume"
            className="flex-1 h-1.5 accent-[var(--a1)] cursor-pointer"
          />
          <span className="font-sans tabular-nums text-[10.5px] font-semibold w-8 text-end" style={{ color: 'var(--muted)' }}>
            {Math.round(ambientVol * 100)}%
          </span>
        </div>
      )}

      {/* Live Room Strip (Real room & live member count) */}
      <div className="fo-dim card-panel mt-4 px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {members.length > 0 ? (
            <div className="flex shrink-0">
              {members.slice(0, 3).map((m, pos) => (
                <span
                  key={m.id}
                  className="w-6 h-6 rounded-full overflow-hidden block"
                  style={{ border: '1.5px solid var(--bg)', marginInlineStart: pos ? '-7px' : 0 }}
                >
                  <UserAvatar photoUrl={m.avatarUrl} name={m.name} avatarIdx={m.avatarIdx} size={24} mood={m.mood} />
                </span>
              ))}
            </div>
          ) : (
            <span className="w-7 h-7 rounded-full grid place-items-center text-xs shrink-0" style={{ background: 'var(--soft)', color: 'var(--a2)' }}>
              🕯️
            </span>
          )}
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold truncate">{activeRoomName || L.noActiveRoom}</div>
            <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
              <span dir="ltr" className="tabular-nums">{members.filter((m) => m.active).length}</span>{' '}{L.studyingNow}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onWarmRoom}
          className="card-panel press w-9 h-9 rounded-xl grid place-items-center text-sm cursor-pointer"
          style={{ color: 'var(--a2)', borderColor: 'var(--line-strong)' }}
          title={L.warmBtn}
        >
          ✦
        </button>
      </div>
    </div>
  );
}
