'use client';

import React, { useEffect, useRef, useState } from 'react';
import { TXT } from '@/data/i18n';
import { formatTimerClock } from '@/lib/focusEngine';
import { LangKey, TimerMode } from '@/types/focuzzz';

const HOLD_DURATION_MS = 3000;
const RING_RADIUS = 122;
const RING_CIRC = 2 * Math.PI * RING_RADIUS; // ~766.55
const HOLD_RADIUS = 30;
const HOLD_CIRC = 2 * Math.PI * HOLD_RADIUS; // ~188.5

export function ImmersiveFocusOverlay({
  lang,
  mode,
  elapsed,
  rem,
  taskTitle,
  interruptions,
  wakeLockActive,
  onToggleWakeLock,
  onExitPause,
}: {
  lang: LangKey;
  mode: TimerMode;
  elapsed: number;
  rem: number;
  taskTitle: string;
  interruptions: number;
  wakeLockActive: boolean;
  onToggleWakeLock: () => void;
  onExitPause: () => void;
}) {
  const L = TXT[lang];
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

  const startHold = (e: React.PointerEvent) => {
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

  return (
    <div
      id="immersive-focus-overlay"
      className="absolute inset-0 z-40 flex flex-col items-center justify-between px-6 pt-safe pb-safe select-none overflow-hidden"
      style={{
        background: '#111113',
        color: '#F5F0E6',
      }}
    >
      {/* Ambient Lo-Fi Nocturnal Glow (Terracotta Coral + Warm Amber — NO GREEN) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[340px] h-[340px] rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(224,109,83,0.22) 0%, rgba(244,162,97,0.09) 45%, transparent 72%)',
          filter: 'blur(28px)',
          animation: 'pulseBreath 6.5s ease-in-out infinite',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 left-1/2 -translate-x-1/2 w-[300px] h-[300px] rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(244,162,97,0.14) 0%, transparent 70%)',
          filter: 'blur(32px)',
        }}
      />

      {/* Top Minimal Status Strip (No Navigation, No Settings) */}
      <div className="relative z-10 w-full flex items-center justify-between gap-2 pt-2">
        <div
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10.5px] font-semibold tracking-wider uppercase"
          style={{
            background: 'rgba(224, 109, 83, 0.14)',
            border: '1px solid rgba(224, 109, 83, 0.32)',
            color: '#F4A261',
          }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ background: '#E06D53', animation: 'dotBlink 1.8s infinite' }}
          />
          <span>{L.deepFocusBadge}</span>
        </div>

        <button
          type="button"
          onClick={onToggleWakeLock}
          className="press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10.5px] font-semibold cursor-pointer"
          style={{
            background: wakeLockActive ? 'rgba(244, 162, 97, 0.16)' : 'rgba(245, 240, 230, 0.06)',
            border: `1px solid ${wakeLockActive ? 'rgba(244, 162, 97, 0.45)' : 'rgba(245, 240, 230, 0.12)'}`,
            color: wakeLockActive ? '#F4A261' : '#9E968C',
          }}
          title={wakeLockActive ? L.screenAwakeOn : L.screenAwakeOff}
        >
          <span>{wakeLockActive ? '☀️' : '🌙'}</span>
          <span>{wakeLockActive ? L.screenAwakeOn : L.screenAwakeOff}</span>
        </button>
      </div>

      {/* Centerpiece: Nocturnal Cat Icon + Glowing Terracotta Ring + Tabular Clock */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto w-full">
        {/* Sleeping Cat Icon Harmonized with App Icon */}
        <div className="mb-3" style={{ animation: 'catBob 4.2s ease-in-out infinite' }}>
          <svg viewBox="0 0 128 112" width="76" height="66" aria-hidden="true">
            {/* Crescent moon & subtle zZz */}
            <g transform="translate(96, 20)">
              <circle cx="0" cy="0" r="8" fill="#F4A261" />
              <circle cx="3.8" cy="-2" r="7.2" fill="#111113" />
            </g>
            <text
              x="79"
              y="34"
              fontFamily="sans-serif"
              fontWeight="800"
              fontSize="11"
              fill="#E06D53"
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
              fill="#F4A261"
              style={{ animation: 'zzzFloat 2.8s 0.9s ease-out infinite' }}
            >
              Z
            </text>
            {/* Cat silhouette matching app icon */}
            <g transform="translate(10, 12)">
              <path
                d="M84 82 Q105 78 102 58 Q101 52 96 54"
                fill="none"
                stroke="#F5F0E6"
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              <ellipse cx="54" cy="70" rx="31" ry="23" fill="#F5F0E6" />
              <path d="M31 41 L35 16 L50 33 Z M77 41 L73 16 L58 33 Z" fill="#F5F0E6" />
              <path d="M35 37 L37.5 23 L47 33.5 Z M73 37 L70.5 23 L61 33.5 Z" fill="#E06D53" opacity="0.7" />
              <circle cx="54" cy="46" r="23" fill="#F5F0E6" />
              {/* Peaceful closed eyes */}
              <path d="M41 46 Q45.5 50 50 46" fill="none" stroke="#1C1917" strokeWidth="2.3" strokeLinecap="round" />
              <path d="M58 46 Q62.5 50 67 46" fill="none" stroke="#1C1917" strokeWidth="2.3" strokeLinecap="round" />
              <path d="M51 51.5 Q54 53.5 57 51.5" fill="none" stroke="#1C1917" strokeWidth="1.7" strokeLinecap="round" />
              {/* Terracotta collar + amber bell */}
              <rect x="35" y="61" width="38" height="7" rx="3.5" fill="#E06D53" />
              <circle cx="54" cy="68.5" r="3.4" fill="#F4A261" />
            </g>
          </svg>
        </div>

        {/* Progress Ring & Ticking Timer */}
        <div className="relative w-[274px] h-[274px] flex items-center justify-center">
          <svg viewBox="0 0 300 300" className="absolute inset-0 w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="immersiveRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#E06D53" />
                <stop offset="100%" stopColor="#F4A261" />
              </linearGradient>
            </defs>
            {/* Subtle track */}
            <circle
              cx="150"
              cy="150"
              r={RING_RADIUS}
              fill="none"
              stroke="rgba(245, 240, 230, 0.09)"
              strokeWidth="4"
            />
            {/* Glowing terracotta/coral progress arc */}
            <circle
              cx="150"
              cy="150"
              r={RING_RADIUS}
              fill="none"
              stroke="url(#immersiveRingGrad)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={RING_CIRC.toFixed(2)}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 150 150)"
              style={{
                transition: 'stroke-dashoffset 0.5s linear',
                filter: 'drop-shadow(0 0 10px rgba(224, 109, 83, 0.65))',
              }}
            />
            {/* Orbiting warm amber dot */}
            <circle cx={headX} cy={headY} r="5.5" fill="#F4A261" />
            <circle cx={headX} cy={headY} r="2.2" fill="#111113" />
          </svg>

          <div className="relative z-10 flex flex-col items-center text-center px-6">
            <div
              id="immersive-timer-clock"
              dir="ltr"
              role="timer"
              className="font-sans tabular-nums font-light tracking-tight leading-none"
              style={{
                fontSize: clockSec >= 3600 ? '44px' : '58px',
                color: '#F5F0E6',
              }}
            >
              {formatTimerClock(clockSec)}
            </div>
            <div
              className="mt-2.5 text-[11px] font-sans tabular-nums font-medium uppercase tracking-widest"
              style={{ color: '#9E968C' }}
            >
              {isCountUp ? L.countUp : `${mode}m`}
            </div>
          </div>
        </div>

        {/* Current Task Name & Interruption Counter */}
        <div className="mt-5 text-center max-w-[290px]">
          <div className="text-[16px] font-semibold leading-snug truncate" style={{ color: '#F5F0E6' }}>
            {taskTitle || (lang === 'ar' ? 'جلسة تركيز عميق' : 'Deep Focus Session')}
          </div>
          {interruptions > 0 && (
            <div
              className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-sans tabular-nums font-semibold"
              style={{
                background: 'rgba(224, 109, 83, 0.16)',
                border: '1px solid rgba(224, 109, 83, 0.36)',
                color: '#F4A261',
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
      <div className="relative z-10 flex flex-col items-center pb-3">
        <button
          type="button"
          id="hold-to-exit-btn"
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
              fill="rgba(245, 240, 230, 0.05)"
              stroke="rgba(245, 240, 230, 0.16)"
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
            style={{ color: holding ? '#F4A261' : '#F5F0E6' }}
          >
            {holding ? `${remainingHoldSec}s` : '⏸'}
          </span>
        </button>

        <div
          className="mt-2.5 text-[11.5px] font-medium text-center transition-colors"
          style={{ color: earlyHint || holding ? '#F4A261' : '#9E968C' }}
        >
          {holding ? L.holdKeeping : earlyHint ? L.keepHoldingHint : L.holdToExit}
        </div>
      </div>
    </div>
  );
}
