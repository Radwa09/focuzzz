'use client';

import React, { useMemo, useState } from 'react';
import { MOODS, TAGS, THEMES, TXT } from '@/data/i18n';
import { formatTimerClock, parseSmartDuration } from '@/lib/focusEngine';
import { LangKey, MoodKey, RoomMember, TaskItem, ThemeKey, TimerMode } from '@/types/focuzzz';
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
  mood,
  lofi,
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
  members,
  onPickTheme,
  onOpenThemeSheet,
  onToggleLang,
  onGoTasks,
  onGoPulse,
  onSignInNow,
  onSwitchTask,
  onWatchLesson,
  onCloseMiniPlayer,
  onSelectMode,
  onToggleRun,
  onRestart,
  onFinishTask,
  onToggleLofi,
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
  mood: MoodKey;
  lofi: boolean;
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
  members: RoomMember[];
  onPickTheme: (t: ThemeKey) => void;
  onOpenThemeSheet: () => void;
  onToggleLang: () => void;
  onGoTasks: () => void;
  onGoPulse: () => void;
  onSignInNow: () => void;
  onSwitchTask: () => void;
  onWatchLesson: (lesson: MiniPlayerLesson) => void;
  onCloseMiniPlayer: () => void;
  onSelectMode: (m: TimerMode) => void;
  onToggleRun: () => void;
  onRestart: () => void;
  onFinishTask: () => void;
  onToggleLofi: () => void;
  onSelectMood: (m: MoodKey) => void;
  onWarmRoom: () => void;
}) {
  const L = TXT[lang];
  const [customOpen, setCustomOpen] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const parsedCustom = useMemo(() => parseSmartDuration(customInput), [customInput]);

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

  const hasActiveFocus = !!(activeTask || activeSkill);
  const activeTitle = activeTask ? activeTask.title : activeSkill || '';
  const activeTag = activeTask ? TAGS.find((g) => g.k === activeTask.tag) || TAGS[0] : null;
  const statusText = run ? L.running : stopped ? L.stopped : L.ready;
  const curThemeObj = THEMES.find((t) => t.k === theme) || THEMES[0];

  const renderControls = () => {
    if (stopped) {
      return (
        <div className="mt-4 flex flex-col items-center gap-2.5">
          {hasActiveFocus && (
            <button
              type="button"
              onClick={onFinishTask}
              className="primary-btn w-full max-w-[260px] h-12 rounded-full font-fun text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>✦</span>
              <span>{L.finishBtn}</span>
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
          className="card-panel press w-11 h-11 rounded-2xl grid place-items-center cursor-pointer"
          style={{ color: 'var(--muted)' }}
        >
          ↺
        </button>
        <button
          type="button"
          onClick={onToggleRun}
          id="timer-toggle-btn"
          className="primary-btn h-12 px-7 min-w-[148px] rounded-2xl font-sans text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>{run ? '⏸' : '▶'}</span>
          <span>{run ? L.stopBtn : stopped ? L.resumeBtn : L.startBtn}</span>
        </button>
        <button
          type="button"
          onClick={onToggleLofi}
          aria-label="Audio"
          className="card-panel press w-11 h-11 rounded-2xl grid place-items-center cursor-pointer"
          style={{
            color: lofi ? 'var(--ink)' : 'var(--muted)',
            borderColor: lofi ? 'var(--line-strong)' : 'var(--line)',
          }}
        >
          🎧
        </button>
      </div>
    );
  };

  const nowDate = new Date();
  const dateEyebrow = nowDate
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    .toUpperCase();
  const greetingText =
    lang === 'ar'
      ? `مساء الخير، ${myName || L.you}`
      : `Good evening, ${myName || L.you}`;
  const greetingSub =
    lang === 'ar'
      ? 'مصباح المكتب دافئ والليلة هادئة — ابدأ وقتما تستعد.'
      : 'The desk lamp is warm and the night is quiet — begin when ready.';
  const whisperLine = run
    ? lang === 'ar'
      ? 'الليلة هادئة ومصباحك مضاء — واصل التركيز.'
      : 'Quiet focus — the desk lamp glows beside you.'
    : lang === 'ar'
      ? 'متوقف مؤقتًا — مصباح المكتب يبقى دافئًا لأجلك.'
      : 'Paused — the desk lamp stays warm for you.';

  return (
    <div>
      {/* Observatory Header: Date Eyebrow + Brand + 5 Circular Theme Switcher Dots + AR/EN */}
      <header className="fo-dim flex items-center justify-between gap-2 pb-2.5" style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="min-w-0">
          <div className="font-mono-ed text-[9.5px] uppercase tracking-widest" style={{ color: 'var(--muted)' }} dir="ltr">
            {dateEyebrow} · LATE
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <img
              src="/logo.png"
              alt="Focuzzz"
              width={18}
              height={18}
              className="w-[18px] h-[18px] rounded-[5px] shrink-0 object-cover"
            />
            <span className="font-ed text-[18px] font-semibold leading-none truncate" dir="ltr">
              <span style={{ color: 'var(--ink)' }}>Focu</span>
              <span style={{ color: 'var(--brand-zzz, #7C3AED)' }}>zzz</span>
            </span>
            {isAdmin && !isGuest && (
              <button
                type="button"
                onClick={onGoPulse}
                className="press text-[8.5px] px-1.5 py-0.5 rounded-full font-bold border-0 cursor-pointer"
                style={{ background: 'var(--a1)', color: 'var(--on-a1)' }}
              >
                ADMIN
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isGuest && (
            <button
              type="button"
              onClick={onSignInNow}
              className="primary-btn h-7 px-2.5 rounded-full text-[10.5px] font-bold cursor-pointer"
            >
              {L.signInNow}
            </button>
          )}
          {/* Circular Theme Switcher Dots (All 4 Dark Themes + Study Violet) */}
          <div
            className="card-panel h-8 px-2 rounded-full inline-flex items-center gap-1.5"
            role="group"
            aria-label={L.themeStudio}
          >
            {THEMES.map((th) => {
              const active = theme === th.k;
              return (
                <button
                  key={th.k}
                  type="button"
                  data-theme-dot={th.k}
                  onClick={() => (active ? onOpenThemeSheet() : onPickTheme(th.k))}
                  className="press w-4 h-4 rounded-full border-0 cursor-pointer transition-transform"
                  style={{
                    background: th.fill,
                    boxShadow: active ? `0 0 0 2px var(--bg), 0 0 0 3.5px ${th.sw}` : 'none',
                    transform: active ? 'scale(1.12)' : 'scale(1)',
                  }}
                  title={th.k}
                  aria-label={`Theme ${th.k}`}
                />
              );
            })}
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            className="card-panel press w-8 h-8 rounded-full font-mono-ed text-[11px] font-semibold cursor-pointer grid place-items-center"
            style={{ color: 'var(--ink)' }}
            dir="ltr"
          >
            {lang === 'ar' ? 'EN' : 'ع'}
          </button>
        </div>
      </header>

      {/* Editorial Serif Greeting + Goal Ring Avatar */}
      <div className="fo-dim flex items-center justify-between gap-3 mt-3.5">
        <div className="min-w-0">
          <h1 className="font-ed text-[25px] font-medium leading-tight m-0 truncate" style={{ color: 'var(--ink)' }}>
            {greetingText}
          </h1>
          <p className="text-[11.5px] mt-1 mb-0 leading-relaxed" style={{ color: 'var(--muted)' }}>
            {greetingSub}
          </p>
        </div>
        <div className="flex flex-col items-center shrink-0">
          <button
            type="button"
            onClick={onGoPulse}
            className="relative w-11 h-11 bg-transparent border-0 p-0 cursor-pointer"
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
              <UserAvatar photoUrl={myPhotoUrl} name={myName} avatarIdx={myAvatarIdx} size={36} mood="focus" />
            </span>
          </button>
          <span
            className="inline-flex items-center gap-0.5 mt-1 px-1.5 py-0.5 rounded-full font-sans tabular-nums text-[9.5px] font-bold"
            style={{ background: 'var(--soft)', color: 'var(--a2)' }}
          >
            🔥 {streakDays}
          </span>
        </div>
      </div>

      {/* Active Task Banner OR Select Task Pill */}
      {hasActiveFocus ? (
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
                  <span>{L.activeTaskLbl}</span>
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
      )}

      {/* Collapsible In-App YouTube Mini-Player (right above the count-up timer) */}
      {miniPlayer && (
        <YouTubeMiniPlayer
          lesson={miniPlayer}
          labels={{
            miniPlayerTitle: L.miniPlayerTitle,
            collapsePlayer: L.collapsePlayer,
            expandPlayer: L.expandPlayer,
            openYt: L.openYt,
          }}
          onClose={onCloseMiniPlayer}
        />
      )}

      {/* Mode / Preset Strip + Smart Custom Time Input */}
      <div className="fo-dim flex items-center justify-center gap-1.5 mt-3.5 flex-wrap">
        {(['up', 25, 50, 60, 90] as TimerMode[]).map((v) => {
          const on = v === mode;
          return (
            <button
              key={String(v)}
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
          id="custom-time-toggle-btn"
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

      {/* GIANT TIMER CENTERPIECE */}
      {isCafe ? (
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
            <div className="mb-1">
              <StandaloneCatMascot mode={run ? 'study' : 'sleep'} compact />
            </div>
            {/* Frosted Glass Dial on Study Violet; Original Clean Minimal Dial on the 4 Dark Themes */}
            <div
              className={
                isLavender
                  ? 'relative w-[256px] h-[256px] mx-auto rounded-full backdrop-blur-md bg-white/65'
                  : 'relative w-[256px] h-[256px] mx-auto'
              }
              style={
                isLavender
                  ? {
                      border: '1px solid rgba(109, 40, 217, 0.28)',
                      boxShadow:
                        '0 14px 40px rgba(109, 40, 217, 0.16), inset 0 1px 0 rgba(255,255,255,0.75)',
                    }
                  : undefined
              }
            >
              {isCosmic && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-6 rounded-full"
                  style={{
                    background: 'conic-gradient(from 0deg, var(--a1), var(--a2), transparent, var(--a1))',
                    filter: 'blur(36px)',
                    opacity: run ? 0.52 : 0.2,
                    animation: 'spinSlow 26s linear infinite',
                  }}
                />
              )}
              {run && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2 rounded-full"
                  style={{ border: '1px solid var(--a1)', animation: 'pulseBreath 5s ease-in-out infinite' }}
                />
              )}
              <svg viewBox="0 0 300 300" className="absolute inset-0 w-full h-full" aria-hidden="true">
                {DIAL_TICKS.map((t) => (
                  <line
                    key={t.i}
                    x1={t.x1}
                    y1={t.y1}
                    x2={t.x2}
                    y2={t.y2}
                    stroke="var(--ink)"
                    strokeOpacity={t.major ? 0.42 : 0.18}
                    strokeWidth={t.major ? 1.5 : 1}
                    strokeLinecap="round"
                  />
                ))}
                <circle cx="150" cy="150" r="120" fill="none" stroke="var(--line)" strokeWidth="1.2" />
                <circle
                  cx="150"
                  cy="150"
                  r="120"
                  fill="none"
                  stroke="var(--a1)"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeDasharray="753.98"
                  strokeDashoffset={ringOff}
                  transform="rotate(-90 150 150)"
                  style={{
                    transition: 'stroke-dashoffset .85s linear',
                    filter: isCosmic ? 'drop-shadow(0 0 8px var(--a1))' : 'none',
                  }}
                />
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
                <circle cx={hx} cy={hy} r="5" fill="var(--a2)" />
                <circle cx={hx} cy={hy} r="2" fill="var(--bg)" />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-8">
                <span className="font-mono-ed text-[10px] uppercase font-bold tracking-wider" style={{ color: run ? 'var(--a1)' : 'var(--muted)' }}>
                  {statusText}
                </span>
                <div
                  id="timer-clock"
                  dir="ltr"
                  role="timer"
                  className={
                    isObsidian
                      ? 'tabular text-[56px] font-normal leading-none mt-1.5'
                      : 'font-sans tabular-nums text-[50px] font-medium leading-none mt-1.5'
                  }
                  style={{
                    color: 'var(--ink)',
                    fontFamily: isObsidian ? 'var(--clock-font)' : undefined,
                  }}
                >
                  {fmtMMSS(clockSec)}
                </div>
                <span className="font-mono-ed text-[10.5px] font-medium mt-2 truncate max-w-[180px]" style={{ color: 'var(--muted)' }}>
                  {hasActiveFocus ? `• ${activeTitle}` : isCountUp ? `${L.countUp} ∞` : `${mode}m`}
                </span>
              </div>
            </div>
            {renderControls()}
          </div>
        </div>
      )}

      {/* Ambient Mood Pills — Clean Compact Row / 2x2 Grid + Poetic Whisper Line */}
      <div className="fo-dim grid grid-cols-4 gap-1.5 mt-4">
        {MOODS.map((m) => {
          const on = m.k === mood;
          return (
            <button
              key={m.k}
              type="button"
              onClick={() => onSelectMood(m.k)}
              className="press h-8 px-2 rounded-xl text-[10.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                background: on ? 'var(--surface-2)' : 'var(--surface)',
                border: `1px solid ${on ? 'var(--line-strong)' : 'var(--line)'}`,
                color: on ? 'var(--ink)' : 'var(--muted)',
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: m.col }} />
              <span className="truncate">{m[lang].split(' ').slice(-1)[0]}</span>
              {on && lofi && (
                <span className="inline-flex items-end gap-[1.5px] h-2 shrink-0">
                  <span className="w-[1.5px] h-full bg-current origin-bottom" style={{ animation: 'eqWave .7s ease-in-out infinite alternate' }} />
                  <span className="w-[1.5px] h-full bg-current origin-bottom" style={{ animation: 'eqWave .9s -.3s ease-in-out infinite alternate' }} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="fo-dim font-ed italic text-center text-[13px] mt-3 mb-0" style={{ color: 'var(--muted)' }}>
        {whisperLine}
      </p>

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
              {members.filter((m) => m.active).length} {L.studyingNow}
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
