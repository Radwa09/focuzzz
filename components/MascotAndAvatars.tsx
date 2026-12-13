'use client';

import React, { useEffect, useId, useState } from 'react';
import { AVATAR_PRESETS } from '@/data/rooms';
import { AvatarLook, MoodKey } from '@/types/focuzzz';

export function StandaloneCatMascot({
  mode = 'sleep',
  compact = false,
}: {
  mode?: 'sleep' | 'wake' | 'study';
  compact?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const isSleep = mode === 'sleep';
  const isStudy = mode === 'study';
  const sizeCls = compact ? 'w-[120px] h-[84px]' : 'w-[216px] h-[150px]';

  return (
    <svg
      data-mascot-mode={mode}
      viewBox="0 0 220 154"
      className={`${sizeCls} mx-auto block overflow-visible`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`mh-${uid}`} cx="50%" cy="54%" r="48%">
          <stop offset="0%" style={{ stopColor: 'var(--a1)', stopOpacity: isStudy ? 0.3 : 0.2 }} />
          <stop offset="55%" style={{ stopColor: 'var(--a2)', stopOpacity: 0.08 }} />
          <stop offset="100%" style={{ stopColor: 'var(--a1)', stopOpacity: 0 }} />
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="84" rx="86" ry="60" fill={`url(#mh-${uid})`} />
      <g transform="translate(168, 28)">
        <circle cx="0" cy="0" r="10" style={{ fill: 'var(--lamp)', opacity: 0.92 }} />
        <circle cx="4.6" cy="-2.6" r="9" style={{ fill: 'var(--bg)' }} />
      </g>
      <path
        d="M48 34 L50 28.5 L52 34 L57.5 36 L52 38 L50 43.5 L48 38 L42.5 36 Z"
        style={{ fill: 'var(--a2)', opacity: 0.82 }}
      >
        <animate attributeName="opacity" values="0.82;0.24;0.82" dur="3.1s" repeatCount="indefinite" />
      </path>
      <circle cx="38" cy="70" r="2.1" style={{ fill: 'var(--lamp)', opacity: 0.6 }}>
        <animate attributeName="opacity" values="0.6;0.18;0.6" dur="2.6s" repeatCount="indefinite" />
      </circle>

      {isSleep && (
        <g fontFamily="Fredoka, Inter, sans-serif" fontWeight="700" style={{ fill: 'var(--a2)' }}>
          <text x="136" y="42" fontSize="12" style={{ animation: 'zzzFloat 2.8s ease-in-out infinite' }}>
            z
          </text>
          <text x="148" y="30" fontSize="16" style={{ animation: 'zzzFloat 2.8s ease-in-out 0.7s infinite' }}>
            Z
          </text>
          <text x="160" y="18" fontSize="11" style={{ animation: 'zzzFloat 2.8s ease-in-out 1.4s infinite' }}>
            z
          </text>
        </g>
      )}

      <ellipse cx="110" cy="136" rx="52" ry="7.5" fill="rgba(0,0,0,0.34)" />

      <g transform="translate(56, 32)">
        <g style={{ animation: `catBob ${isStudy ? '2.6s' : '4.2s'} ease-in-out infinite` }}>
          <path
            d="M84 90 Q108 86 105 63 Q104 56 98 58"
            fill="none"
            stroke="#FAF7F2"
            strokeWidth="8.5"
            strokeLinecap="round"
          />
          <ellipse cx="54" cy="76" rx="34" ry="26" fill="#FAF7F2" />
          <ellipse cx="54" cy="83" rx="22" ry="15" fill="#F1ECE4" opacity="0.75" />
          <path d="M29 44 L33 17 L50 35 Z M79 44 L75 17 L58 35 Z" fill="#FAF7F2" />
          <path
            d="M33.5 39 L36 24 L46.5 35.5 Z M74.5 39 L72 24 L61.5 35.5 Z"
            style={{ fill: 'var(--a2)', opacity: 0.55 }}
          />
          <circle cx="54" cy="49" r="25" fill="#FAF7F2" />

          {isStudy && (
            <>
              <path
                d="M27.5 47 A26.5 26.5 0 0 1 80.5 47"
                fill="none"
                style={{ stroke: 'var(--a1)' }}
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              <rect
                x="23"
                y="42"
                width="8.5"
                height="15"
                rx="4.2"
                style={{ fill: 'var(--a2)', stroke: 'var(--bg)', strokeWidth: 1.3 }}
              />
              <rect
                x="76.5"
                y="42"
                width="8.5"
                height="15"
                rx="4.2"
                style={{ fill: 'var(--a2)', stroke: 'var(--bg)', strokeWidth: 1.3 }}
              />
            </>
          )}

          {isSleep ? (
            <>
              <path d="M40.5 49 Q45 53.5 49.5 49" fill="none" stroke="#231D29" strokeWidth="2.1" strokeLinecap="round" />
              <path d="M58.5 49 Q63 53.5 67.5 49" fill="none" stroke="#231D29" strokeWidth="2.1" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="45" cy="48.5" r="3.3" fill="#231D29" />
              <circle cx="63" cy="48.5" r="3.3" fill="#231D29" />
              <circle cx="43.8" cy="47.2" r="1.15" fill="#FFFFFF" />
              <circle cx="61.8" cy="47.2" r="1.15" fill="#FFFFFF" />
            </>
          )}

          <ellipse cx="37.5" cy="54" rx="4.2" ry="2.4" style={{ fill: 'var(--a1)', opacity: 0.32 }} />
          <ellipse cx="70.5" cy="54" rx="4.2" ry="2.4" style={{ fill: 'var(--a1)', opacity: 0.32 }} />
          <path
            d="M26 51 L33 52 M25 56 L33 55.5 M82 51 L75 52 M83 56 L75 55.5"
            stroke="#CFC7BC"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d={isSleep ? 'M51 54.5 Q54 56.5 57 54.5' : 'M50 53.8 Q54 58.2 58 53.8'}
            fill="none"
            stroke="#231D29"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <rect x="33" y="66.5" width="42" height="7.5" rx="3.75" style={{ fill: 'var(--a1)' }} />
          <circle cx="54" cy="74.5" r="3.6" style={{ fill: 'var(--lamp)', stroke: 'var(--bg)', strokeWidth: 1.2 }} />

          {isStudy ? (
            <>
              <g transform="translate(24, 80)">
                <path d="M30 22 L4 17 L8 2 L30 7 Z" fill="#FAF7F2" style={{ stroke: 'var(--a2)', strokeWidth: 1.3 }} />
                <path d="M30 22 L56 17 L52 2 L30 7 Z" fill="#F1ECE4" style={{ stroke: 'var(--a2)', strokeWidth: 1.3 }} />
                <line x1="12" y1="8" x2="25" y2="11" style={{ stroke: 'var(--muted)' }} strokeWidth="1.2" strokeLinecap="round" />
                <line x1="11" y1="13" x2="24" y2="16" style={{ stroke: 'var(--muted)' }} strokeWidth="1.2" strokeLinecap="round" />
                <line x1="35" y1="11" x2="48" y2="8" style={{ stroke: 'var(--muted)' }} strokeWidth="1.2" strokeLinecap="round" />
                <line x1="36" y1="16" x2="49" y2="13" style={{ stroke: 'var(--muted)' }} strokeWidth="1.2" strokeLinecap="round" />
              </g>
              <g transform="translate(86, 80)">
                <path
                  d="M7 -2 Q5 -7 7 -11"
                  fill="none"
                  stroke="#FAF7F2"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  opacity="0.7"
                  style={{ animation: 'steamRise 2.4s ease-in-out infinite' }}
                />
                <rect x="1" y="1" width="14" height="15" rx="4" style={{ fill: 'var(--surface-2)', stroke: 'var(--a2)', strokeWidth: 1.3 }} />
                <path d="M15 5 Q19 5 19 9 Q19 13 15 13" fill="none" style={{ stroke: 'var(--a2)', strokeWidth: 1.8 }} strokeLinecap="round" />
              </g>
            </>
          ) : (
            <>
              {isSleep && (
                <g transform="translate(8, 86)">
                  <rect x="0" y="2" width="26" height="12" rx="3" style={{ fill: 'var(--surface-2)', stroke: 'var(--a2)', strokeWidth: 1.3 }} />
                  <line x1="4" y1="6" x2="22" y2="6" style={{ stroke: 'var(--a1)', opacity: 0.6 }} strokeWidth="1.5" strokeLinecap="round" />
                </g>
              )}
              <g transform="translate(41, 76)">
                <path
                  d="M9 -3 Q6 -10 9 -15"
                  fill="none"
                  stroke="#FAF7F2"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0.7"
                  style={{ animation: 'steamRise 2.6s ease-in-out infinite' }}
                />
                <path
                  d="M16 -3 Q13 -10 16 -15"
                  fill="none"
                  stroke="#FAF7F2"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0.7"
                  style={{ animation: 'steamRise 2.6s ease-in-out .85s infinite' }}
                />
                <rect x="2" y="1" width="22" height="22" rx="6" style={{ fill: 'var(--surface-2)', stroke: 'var(--a2)', strokeWidth: 1.5 }} />
                <rect x="3" y="9" width="20" height="5" style={{ fill: 'var(--a1)', opacity: 0.75 }} />
                <path d="M24 6 Q30 6 30 12 Q30 18 24 18" fill="none" style={{ stroke: 'var(--a2)', strokeWidth: 2.4 }} strokeLinecap="round" />
              </g>
            </>
          )}

          <ellipse cx="42" cy="89" rx="6.2" ry="4.6" fill="#FAF7F2" stroke="#E5DED4" strokeWidth="1" />
          <ellipse cx="66" cy="89" rx="6.2" ry="4.6" fill="#FAF7F2" stroke="#E5DED4" strokeWidth="1" />
        </g>
      </g>
    </svg>
  );
}

export function CafeWindowScene({ mood, running }: { mood: MoodKey; running: boolean }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 340 150" className="w-full h-full block" aria-hidden="true">
      <defs>
        <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#17112B" />
          <stop offset="1" stopColor="#3D244D" />
        </linearGradient>
        <clipPath id={`arch-${uid}`}>
          <path d="M18 150 V78 C18 26 76 8 170 8 C264 8 322 26 322 78 V150 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#arch-${uid})`}>
        <rect x="0" y="0" width="340" height="150" fill={`url(#sky-${uid})`} />
        <circle cx="72" cy="42" r="1.7" fill="#FFF6EE" opacity="0.85">
          <animate attributeName="opacity" values="0.85;0.2;0.85" dur="3.4s" repeatCount="indefinite" />
        </circle>
        <circle cx="220" cy="34" r="1.9" fill="#FDBA74" opacity="0.9">
          <animate attributeName="opacity" values="0.9;0.2;0.9" dur="2.8s" repeatCount="indefinite" />
        </circle>
        <g transform="translate(262, 40)">
          <circle cx="0" cy="0" r="14.5" fill="#FDE68A" />
          <circle cx="6.2" cy="-4" r="13" fill="#17112B" />
        </g>
        <g opacity="0.22" style={{ animation: 'cloudDrift 16s ease-in-out infinite' }}>
          <ellipse cx="96" cy="84" rx="40" ry="10" fill="#FFF6EE" />
          <ellipse cx="248" cy="96" rx="36" ry="9" fill="#FFF6EE" />
        </g>
        {mood === 'rain' &&
          Array.from({ length: 10 }, (_, i) => (
            <line
              key={i}
              x1={38 + i * 28}
              y1="12"
              x2={32 + i * 28}
              y2={24 + (i % 3) * 5}
              stroke="#BAE6FD"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0"
              style={{ animation: `rainStreak ${(1.1 + (i % 4) * 0.3).toFixed(2)}s linear ${(-i * 0.2).toFixed(2)}s infinite` }}
            />
          ))}
        <line x1="170" y1="6" x2="170" y2="138" stroke="#2C2444" strokeWidth="3.5" opacity="0.65" />
        <line x1="16" y1="94" x2="324" y2="94" stroke="#2C2444" strokeWidth="3.5" opacity="0.65" />
      </g>
      <path
        d="M18 146 V78 C18 26 76 8 170 8 C264 8 322 26 322 78 V146"
        fill="none"
        stroke="rgba(251,146,60,0.32)"
        strokeWidth="4"
      />
      <rect x="8" y="136" width="324" height="14" rx="7" fill="#2C2444" stroke="rgba(251,146,60,0.26)" strokeWidth="1.5" />
      <g transform="translate(52, 104)">
        <path d="M9 2 Q6 -5 9 -10" fill="none" stroke="#FFF6EE" strokeWidth="1.5" strokeLinecap="round" style={{ animation: 'steamRise 2.6s ease-in-out infinite' }} />
        <path d="M15 2 Q12 -5 15 -10" fill="none" stroke="#FFF6EE" strokeWidth="1.5" strokeLinecap="round" style={{ animation: 'steamRise 2.6s ease-in-out .9s infinite' }} />
        <rect x="2" y="7" width="20" height="22" rx="5" fill="#FDBA74" />
        <path d="M22 12 Q28 12 28 18 Q28 24 22 24" fill="none" stroke="#FDBA74" strokeWidth="3" />
      </g>
      <g transform="translate(228, 90)">
        {!running && (
          <g fontFamily="Fredoka, Inter, sans-serif" fontWeight="700" fill="#FDBA74">
            <text x="42" y="6" fontSize="9" style={{ animation: 'zzzFloat 2.8s ease-in-out infinite' }}>z</text>
            <text x="50" y="-3" fontSize="12" style={{ animation: 'zzzFloat 2.8s ease-in-out .7s infinite' }}>Z</text>
          </g>
        )}
        <g style={{ animation: `catBob ${running ? '2.4s' : '3.8s'} ease-in-out infinite` }}>
          <path d="M42 42 Q56 40 54 27" fill="none" stroke="#FFF8F0" strokeWidth="4.8" strokeLinecap="round" />
          <ellipse cx="25" cy="34" rx="19" ry="14" fill="#FFF8F0" />
          <path d="M12 19 L14 6 L23 15 Z M38 19 L36 6 L27 15 Z" fill="#FFF8F0" />
          <path d="M14.5 16 L15.5 10 L21 15 Z M35.5 16 L34.5 10 L29 15 Z" fill="#FB923C" />
          <circle cx="25" cy="23" r="13.5" fill="#FFF8F0" />
          {running ? (
            <>
              <path d="M11 22 A14 14 0 0 1 39 22" fill="none" stroke="#FB923C" strokeWidth="2.5" strokeLinecap="round" />
              <rect x="8.5" y="19" width="4.5" height="8" rx="2.2" fill="#FDBA74" />
              <rect x="37" y="19" width="4.5" height="8" rx="2.2" fill="#FDBA74" />
              <circle cx="20.5" cy="23" r="1.9" fill="#231626" />
              <circle cx="29.5" cy="23" r="1.9" fill="#231626" />
            </>
          ) : (
            <>
              <path d="M18 23 Q20.5 25.5 23 23" fill="none" stroke="#231626" strokeWidth="1.5" strokeLinecap="round" />
              <path d="M27 23 Q29.5 25.5 32 23" fill="none" stroke="#231626" strokeWidth="1.5" strokeLinecap="round" />
            </>
          )}
          <circle cx="16.5" cy="26" r="2.2" fill="#FB923C" opacity="0.45" />
          <circle cx="33.5" cy="26" r="2.2" fill="#FB923C" opacity="0.45" />
          <path d="M23 26 Q25 28.2 27 26" fill="none" stroke="#231626" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="13" y="32.5" width="24" height="5" rx="2.5" fill="#FB923C" />
        </g>
      </g>
    </svg>
  );
}

export function AvatarSVG({
  look,
  size = 48,
  mood = 'focus',
}: {
  look: AvatarLook;
  size?: number;
  mood?: 'focus' | 'sleepy' | 'break';
}) {
  const uid = useId().replace(/:/g, '');
  const tilt = mood === 'sleepy' ? -6 : mood === 'break' ? 4 : 0;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="block w-full h-full">
      <defs>
        <clipPath id={`av-${uid}`}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
      </defs>
      <g clipPath={`url(#av-${uid})`}>
        <circle cx="32" cy="32" r="32" fill={look.bg} />
        <path d="M9 66c1.6-12.5 10.5-18.8 23-18.8S53.4 53.5 55 66z" fill={look.shirt} />
        <rect x="28.8" y="40" width="6.4" height="8.6" rx="3" fill={look.skin} />
        <g transform={`rotate(${tilt} 32 40)`}>
          {look.kind === 'bun' && <circle cx="32" cy="13" r="6.5" fill={look.hair} />}
          {look.kind === 'cat' && (
            <>
              <path d="M18.5 24 20 9.5l9.5 8z M45.5 24 44 9.5l-9.5 8z" fill={look.skin} />
              <path d="M21 19.5 21.8 13l4.6 4z M43 19.5 42.2 13l-4.6 4z" fill="#F9A8D4" />
            </>
          )}
          <circle cx="32" cy="30" r="14.5" fill={look.skin} />
          {look.kind === 'bun' && (
            <path d="M17.5 30c0-9.5 6.3-15 14.5-15s14.5 5.5 14.5 15c-3-4.5-8-7-14.5-7s-11.5 2.5-14.5 7z" fill={look.hair} />
          )}
          {look.kind === 'beanie' && (
            <>
              <path d="M16.5 28a15.5 15.5 0 0 1 31 0z" fill={look.hair} />
              <circle cx="32" cy="11.4" r="3" fill={look.shirt} />
              <rect x="16" y="25" width="32" height="5" rx="2.5" fill={look.shirt} />
            </>
          )}
          {mood === 'focus' && (
            <>
              <path d="M13 33a19 19 0 0 1 38 0" fill="none" stroke="#E5E7F0" strokeWidth="2.2" />
              <rect x="10.5" y="30" width="5.5" height="10" rx="2.75" fill="#E5E7F0" />
              <rect x="48" y="30" width="5.5" height="10" rx="2.75" fill="#E5E7F0" />
            </>
          )}
          {mood === 'sleepy' ? (
            <>
              <path d="M24 31 Q27 33.5 30 31" fill="none" stroke="#231D29" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M34 31 Q37 33.5 40 31" fill="none" stroke="#231D29" strokeWidth="1.8" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="27" cy="30.5" r="2.1" fill="#231D29" />
              <circle cx="37" cy="30.5" r="2.1" fill="#231D29" />
            </>
          )}
          <path d="M29 36.5 Q32 39 35 36.5" fill="none" stroke="#231D29" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}

/** Renders a real circular user profile image (`avatarUrl`) with graceful `onError` fallback to customizable AvatarSVG or initial badge */
export function UserAvatar({
  photoUrl,
  name,
  avatarIdx = 0,
  size = 40,
  mood = 'focus',
}: {
  photoUrl?: string | null;
  name?: string;
  avatarIdx?: number;
  size?: number;
  mood?: 'focus' | 'sleepy' | 'break';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const look = AVATAR_PRESETS[avatarIdx] || AVATAR_PRESETS[0];

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={name || 'User avatar'}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover block rounded-full"
      />
    );
  }
  return <AvatarSVG look={look} size={size} mood={mood} />;
}

export function WebCalloutCard({
  text,
  btnLabel,
  onOpen,
  compact = false,
}: {
  text: string;
  btnLabel: string;
  onOpen: () => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`web-callout-card card-panel ${compact ? 'mt-3 p-3' : 'mt-5 p-3.5'} rounded-2xl flex items-center justify-between gap-3`}
      style={{
        background: 'linear-gradient(135deg, var(--surface), var(--soft))',
        borderColor: 'var(--line-strong)',
      }}
    >
      <p className={`${compact ? 'text-[11px]' : 'text-[12px]'} leading-relaxed m-0 flex-1`} style={{ color: 'var(--ink)' }}>
        {text}
      </p>
      <button
        type="button"
        onClick={onOpen}
        className="press shrink-0 h-8 px-3 rounded-full text-[11px] font-bold cursor-pointer"
        style={{
          background: 'var(--a1)',
          color: 'var(--on-a1)',
          border: 'none',
          boxShadow: '0 4px 14px var(--halo)',
        }}
      >
        {btnLabel}
      </button>
    </div>
  );
}
