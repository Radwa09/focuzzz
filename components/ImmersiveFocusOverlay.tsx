'use client';

import React, { useEffect, useRef, useState } from 'react';
import { TXT } from '@/data/i18n';
import { formatTimerClock } from '@/lib/focusEngine';
import { LangKey, ThemeKey, TimerMode } from '@/types/focuzzz';

const HOLD_DURATION_MS = 3000;
const RING_RADIUS = 122;
const RING_CIRC = 2 * Math.PI * RING_RADIUS; // ~766.55
const HOLD_RADIUS = 30;
const HOLD_CIRC = 2 * Math.PI * HOLD_RADIUS; // ~188.5

const IMMERSIVE_TICKS = Array.from({ length: 60 }, (_, i) => {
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

export function ImmersiveFocusOverlay({
  lang,
  theme = 'obsidian',
  mode,
  elapsed,
  rem,
  taskTitle,
  sessionType = 'focus',
  interruptions,
  wakeLockActive,
  onToggleWakeLock,
  onExitPause,
}: {
  lang: LangKey;
  theme?: ThemeKey;
  mode: TimerMode;
  elapsed: number;
  rem: number;
  taskTitle: string;
  sessionType?: 'focus' | 'break';
  interruptions: number;
  wakeLockActive: boolean;
  onToggleWakeLock: () => void;
  onExitPause: () => void;
}) {
  const L = TXT[lang];
  const isLavender = theme === 'lavender';
  const isObsidian = theme === 'obsidian';
  const isCountUp = mode === 'up';
  const clockSec = isCountUp ? elapsed : rem;
  const prog = isCountUp
    ? (elapsed % 3600) / 3600
    : Math.min(1, Math.max(0, 1 - rem / ((mode as number) * 60)));
  const ringOffset = (RING_CIRC * (1 - prog)).toFixed(2);
  const angleRad = ((prog * 360 - 90) * Math.PI) / 180;
  const headX = (150 + RING_RADIUS * Math.cos(angleRad)).toFixed(2);
  const headY = (150 + RING_RADIUS * Math.sin(angleRad)).toFixed(2);

  // 3-second Hold-to-Exit state
  const [holding, setHolding] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0); // 0..1
  const [earlyHint, setEarlyHint] = useState(false);

  const holdStartRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const cancelHold = (showHintIfShort: boolean) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const wasShort =
      showHintIfShort &&
      !completedRef.current &&
      holdStartRef.current !== null &&
      performance.now() - holdStartRef.current < HOLD_DURATION_MS;

    holdStartRef.current = null;
    setHolding(false);
    setHoldProgress(0);

    if (wasShort) {
      setEarlyHint(true);
      setTimeout(() => setEarlyHint(false), 2200);
    }
  };

  const startHold = (e: React.PointerEvent | React.KeyboardEvent) => {
    e.preventDefault();
    completedRef.current = false;
    setEarlyHint(false);
    setHolding(true);
    holdStartRef.current = performance.now();

    const step = (now: number) => {
      if (holdStartRef.current === null) return;
      const pct = Math.min(1, (now - holdStartRef.current) / HOLD_DURATION_MS);
      setHoldProgress(pct);
      if (pct >= 1) {
        completedRef.current = true;
        holdStartRef.current = null;
        setHolding(false);
        setHoldProgress(0);
        onExitPause();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const remainingHoldSec = Math.max(1, Math.ceil(((1 - holdProgress) * HOLD_DURATION_MS) / 1000));

  const inkCol = isLavender ? '#0F0A1E' : '#F5F0E6';
  const mutedCol = isLavender ? '#5B5470' : '#B5ACA0';
  const accent1 = isLavender ? '#6D28D9' : '#E06D53';
  const accent2 = isLavender ? '#7C3AED' : '#F4A261';

  return (
    <div
      id="immersive-focus-overlay"
      className="absolute inset-0 z-40 flex flex-col items-center justify-between px-6 pt-safe pb-safe select-none overflow-hidden"
      style={{
        background: isLavender ? '#F3EEFF' : 'var(--bg, #09090B)',
        color: inkCol,
      }}
    >
      {/* Full-Bleed Scenic Lavender Mountain Cabin Background — STRICTLY on Study Violet (Lavender) ONLY */}
      {isLavender ? (
        <>
          <img
            src="/timer-bg.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center"
            style={{ opacity: 0.92 }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(243,238,255,0.86) 0%, rgba(243,238,255,0.28) 38%, rgba(243,238,255,0.42) 72%, rgba(243,238,255,0.92) 100%)',
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[340px] h-[340px] rounded-full"
          style={{
            background: 'radial-gradient(circle, var(--halo) 0%, transparent 70%)',
            filter: 'blur(34px)',
            animation: 'pulseBreath 6.5s ease-in-out infinite',
          }}
        />
      )}

      {/* Top Minimal Status Strip (No Navigation, No Settings) */}
      <div className="focus-tools relative z-10 w-full flex items-center justify-between gap-2 pt-2">
        <div
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10.5px] font-semibold tracking-wider uppercase backdrop-blur-md"
          style={{
            background: isLavender ? 'rgba(255, 255, 255, 0.72)' : 'rgba(17, 17, 19, 0.65)',
            border: `1px solid ${isLavender ? 'rgba(109, 40, 217, 0.28)' : 'rgba(224, 109, 83, 0.36)'}`,
            color: accent1,
          }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ background: accent1, animation: 'dotBlink 1.8s infinite' }}
          />
          <span>{L.deepFocusBadge}</span>
        </div>

        <button
          type="button"
          onClick={onToggleWakeLock}
          className="press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10.5px] font-semibold cursor-pointer backdrop-blur-md"
          style={{
            background: isLavender ? 'rgba(255, 255, 255, 0.72)' : 'rgba(17, 17, 19, 0.65)',
            border: `1px solid ${wakeLockActive ? accent2 : isLavender ? 'rgba(109,40,217,0.22)' : 'rgba(245, 240, 230, 0.16)'}`,
            color: wakeLockActive ? accent1 : mutedCol,
          }}
          title={wakeLockActive ? L.screenAwakeOn : L.screenAwakeOff}
        >
          <span>{wakeLockActive ? '☀️' : '🌙'}</span>
          <span>{wakeLockActive ? L.screenAwakeOn : L.screenAwakeOff}</span>
        </button>
      </div>

      {/* Centerpiece: Sleeping Cat Icon + Frosted Glass Ring + Tabular Clock */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto w-full">
        {/* Sleeping Cat Icon right above the clock ring */}
        <div className="focus-companion mb-2" style={{ animation: 'catBob 4.2s ease-in-out infinite' }}>
          <svg
            viewBox="0 0 128 112"
            width="74"
            height="64"
            aria-hidden="true"
            style={{
              filter: isLavender
                ? 'drop-shadow(0 0 1.2px #4C1D95) drop-shadow(0 3px 5px rgba(76,29,149,0.35))'
                : undefined,
            }}
          >
            <g transform="translate(96, 20)">
              <circle cx="0" cy="0" r="8" fill={accent2} />
              <circle cx="3.8" cy="-2" r="7.2" fill={isLavender ? '#F3EEFF' : '#111113'} />
            </g>
            <text
              x="79"
              y="34"
              fontFamily="sans-serif"
              fontWeight="800"
              fontSize="11"
              fill={accent1}
              style={{ animation: 'zzzFloat 2.8s ease-out infinite' }}
            >
              z
            </text>
            <text
              x="87"
              y="22"
              fontFamily="sans-serif"
              fontWeight="800"
              fontSize="14"
              fill={accent2}
              style={{ animation: 'zzzFloat 2.8s 0.9s ease-out infinite' }}
            >
              Z
            </text>
            <g transform="translate(10, 12)">
              <path
                d="M84 82 Q105 78 102 58 Q101 52 96 54"
                fill="none"
                stroke="#FAF7F2"
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              <ellipse cx="54" cy="70" rx="31" ry="23" fill="#FAF7F2" />
              <path d="M31 41 L35 16 L50 33 Z M77 41 L73 16 L58 33 Z" fill="#FAF7F2" />
              <path d="M35 37 L37.5 23 L47 33.5 Z M73 37 L70.5 23 L61 33.5 Z" fill={accent1} opacity="0.7" />
              <circle cx="54" cy="46" r="23" fill="#FAF7F2" />
              <path d="M41 46 Q45.5 50 50 46" fill="none" stroke="#1C1917" strokeWidth="2.3" strokeLinecap="round" />
              <path d="M58 46 Q62.5 50 67 46" fill="none" stroke="#1C1917" strokeWidth="2.3" strokeLinecap="round" />
              <path d="M51 51.5 Q54 53.5 57 51.5" fill="none" stroke="#1C1917" strokeWidth="1.7" strokeLinecap="round" />
              <rect x="35" y="61" width="38" height="7" rx="3.5" fill={accent1} />
              <circle cx="54" cy="68.5" r="3.4" fill={accent2} />
            </g>
          </svg>
        </div>

        {/* Frosted Glass Progress Ring on Study Violet; Horology Ring on Obsidian */}
        <div
          className={`focus-ring relative w-[274px] h-[274px] rounded-full flex items-center justify-center ${
            isLavender ? 'backdrop-blur-md bg-white/65' : isObsidian ? '' : 'backdrop-blur-md bg-[#111113]/70'
          }`}
          style={{
            background: isObsidian ? '#0A0A0B' : undefined,
            border: isLavender
              ? '1px solid rgba(109, 40, 217, 0.30)'
              : isObsidian
                ? 'none'
                : '1px solid rgba(244, 162, 97, 0.28)',
            boxShadow: isLavender
              ? '0 18px 48px rgba(109, 40, 217, 0.18), inset 0 1px 0 rgba(255,255,255,0.8)'
              : isObsidian
                ? 'none'
                : '0 22px 54px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(245,240,230,0.08)',
          }}
        >
          <svg viewBox="0 0 300 300" className="absolute inset-0 w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="immersiveRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={isObsidian ? '#FFFFFF' : accent1} />
                <stop offset="100%" stopColor={isObsidian ? '#FFFFFF' : accent2} />
              </linearGradient>
            </defs>
            {IMMERSIVE_TICKS.map((t) => {
              const isCardinal = t.i % 15 === 0;
              return (
                <line
                  key={t.i}
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={isObsidian ? (isCardinal ? '#52525B' : '#2A2A2E') : inkCol}
                  strokeOpacity={isObsidian ? 1 : t.major ? 0.38 : 0.16}
                  strokeWidth={isCardinal && isObsidian ? 1.6 : t.major ? 1.5 : 1}
                  strokeLinecap="round"
                />
              );
            })}
            <circle
              cx="150"
              cy="150"
              r={RING_RADIUS}
              fill="none"
              stroke={isObsidian ? '#1E1E22' : isLavender ? 'rgba(109,40,217,0.14)' : 'rgba(245, 240, 230, 0.10)'}
              strokeWidth={isObsidian ? '1.3' : '4'}
            />
            <circle
              cx="150"
              cy="150"
              r={RING_RADIUS}
              fill="none"
              stroke={isObsidian ? '#FFFFFF' : 'url(#immersiveRingGrad)'}
              strokeWidth={isObsidian ? '2.4' : '5'}
              strokeLinecap="round"
              strokeDasharray={RING_CIRC.toFixed(2)}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 150 150)"
              style={{
                transition: 'stroke-dashoffset 0.5s linear',
                filter: isObsidian
                  ? 'none'
                  : `drop-shadow(0 0 10px ${isLavender ? 'rgba(109,40,217,0.45)' : 'rgba(224,109,83,0.6)'})`,
              }}
            />
            {isObsidian ? (
              <circle cx={headX} cy={headY} r="4.8" fill="#0A0A0B" stroke="#FFFFFF" strokeWidth="2.2" />
            ) : (
              <>
                <circle cx={headX} cy={headY} r="5.5" fill={accent2} />
                <circle cx={headX} cy={headY} r="2.2" fill={isLavender ? '#FFFFFF' : '#111113'} />
              </>
            )}
          </svg>

          <div className="relative z-10 flex flex-col items-center text-center px-6">
            <span
              className="font-mono-ed text-[10px] uppercase font-medium mb-1.5"
              style={{
                color: isObsidian ? '#7A7A85' : accent1,
                letterSpacing: lang === 'ar' ? '0' : isObsidian ? '0.2em' : '0.12em',
              }}
            >
              {sessionType === 'break' ? L.onBreakStatus : L.running}
            </span>
            <div
              id="immersive-timer-clock"
              dir="ltr"
              role="timer"
              className={
                isObsidian
                  ? 'tabular font-normal tracking-tight leading-none'
                  : 'font-sans tabular-nums font-medium tracking-tight leading-none'
              }
              style={{
                fontSize: isObsidian ? (clockSec >= 3600 ? '46px' : '58px') : clockSec >= 3600 ? '42px' : '54px',
                color: isObsidian ? '#FFFFFF' : inkCol,
                fontFamily: isObsidian ? "'Cormorant Garamond', Georgia, serif" : undefined,
              }}
            >
              {formatTimerClock(clockSec)}
            </div>
            {isObsidian ? (
              <div className="mt-2.5 inline-flex items-center gap-1.5 max-w-[180px]">
                <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                <span className="text-[11px] font-normal truncate" style={{ color: '#8E8E98' }}>
                  {taskTitle || (lang === 'ar' ? 'تركيز حر' : 'Free Focus')}
                </span>
              </div>
            ) : (
              <div
                className="mt-2 text-[11px] font-sans tabular-nums font-semibold tracking-wider"
                style={{ color: mutedCol }}
              >
                {isCountUp ? (L.countUp.includes('∞') ? L.countUp : `${L.countUp} ∞`) : `${mode}m`}
              </div>
            )}
          </div>
        </div>

        {/* Current Task Name & Interruption Counter */}
        <div className="focus-subject mt-4 text-center max-w-[290px]">
          <div
            className="inline-block px-3.5 py-1.5 rounded-full text-[14px] font-semibold leading-snug truncate max-w-full backdrop-blur-md"
            style={{
              background: isLavender ? 'rgba(255,255,255,0.68)' : 'rgba(17,17,19,0.65)',
              border: `1px solid ${isLavender ? 'rgba(109,40,217,0.2)' : 'rgba(245,240,230,0.12)'}`,
              color: inkCol,
            }}
          >
            {taskTitle || (lang === 'ar' ? 'جلسة تركيز عميق' : 'Deep Focus Session')}
          </div>
          {interruptions > 0 && (
            <div
              className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-sans tabular-nums font-semibold backdrop-blur-md"
              style={{
                background: isLavender ? 'rgba(109, 40, 217, 0.14)' : 'rgba(224, 109, 83, 0.20)',
                border: `1px solid ${accent1}`,
                color: accent1,
              }}
            >
              <span>⚠</span>
              <span>
                {L.interruptedBadge}: {interruptions}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Anti-Brain-Rot 3-Second Hold Button */}
      <div className="focus-leave relative z-10 flex flex-col items-center pb-3">
        <button
          type="button"
          id="hold-to-exit-btn"
          onKeyDown={e => {
            if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) startHold(e);
          }}
          onKeyUp={e => { if (e.key === 'Enter' || e.key === ' ') cancelHold(true); }}
          onBlur={() => cancelHold(false)}
          onPointerDown={startHold}
          onPointerUp={() => cancelHold(true)}
          onPointerLeave={() => cancelHold(false)}
          onPointerCancel={() => cancelHold(false)}
          onContextMenu={(e) => e.preventDefault()}
          className="relative w-[76px] h-[76px] rounded-full grid place-items-center cursor-pointer touch-none select-none border-0 bg-transparent transition-transform duration-150"
          style={{
            transform: holding ? 'scale(0.94)' : 'scale(1)',
          }}
          aria-label={L.holdToExit}
        >
          <svg viewBox="0 0 72 72" className="absolute inset-0 w-full h-full -rotate-90" aria-hidden="true">
            <circle
              cx="36"
              cy="36"
              r={HOLD_RADIUS}
              fill={isLavender ? 'rgba(255,255,255,0.72)' : 'rgba(17,17,19,0.72)'}
              stroke={isLavender ? 'rgba(109,40,217,0.28)' : 'rgba(245, 240, 230, 0.22)'}
              strokeWidth="3"
            />
            <circle
              cx="36"
              cy="36"
              r={HOLD_RADIUS}
              fill="none"
              stroke="url(#immersiveRingGrad)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={HOLD_CIRC.toFixed(2)}
              strokeDashoffset={(HOLD_CIRC * (1 - holdProgress)).toFixed(2)}
            />
          </svg>
          <span
            className="relative z-10 font-sans tabular-nums text-xs font-bold"
            style={{ color: holding ? accent1 : inkCol }}
          >
            {holding ? `${remainingHoldSec}s` : '⏸'}
          </span>
        </button>

        <div
          className="mt-2.5 text-[11.5px] font-semibold text-center transition-colors"
          style={{ color: earlyHint || holding ? accent1 : mutedCol }}
        >
          {holding ? L.holdKeeping : earlyHint ? L.keepHoldingHint : L.holdToExit}
        </div>
      </div>
    </div>
  );
}
