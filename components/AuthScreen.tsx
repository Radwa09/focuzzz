'use client';

import React, { useState } from 'react';
import { THEMES, TXT } from '@/data/i18n';
import { AVATAR_PRESETS } from '@/data/rooms';
import { LangKey, ThemeKey } from '@/types/focuzzz';
import { AvatarSVG, StandaloneCatMascot, WebCalloutCard } from './MascotAndAvatars';

export function AuthScreen({
  lang,
  theme,
  userName,
  avatarIdx,
  onPickAvatar,
  onOpenThemeSheet,
  onToggleLang,
  onEnterApp,
  onOpenWebsite,
}: {
  lang: LangKey;
  theme: ThemeKey;
  userName: string;
  avatarIdx: number;
  onPickAvatar: (idx: number) => void;
  onOpenThemeSheet: () => void;
  onToggleLang: () => void;
  onEnterApp: (name?: string) => void;
  onOpenWebsite: () => void;
}) {
  const L = TXT[lang];
  const [isSignup, setIsSignup] = useState(false);
  const [awake, setAwake] = useState(false);
  const [nameInput, setNameInput] = useState(userName);
  const activeThemeObj = THEMES.find((t) => t.k === theme) || THEMES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAwake(true);
    onEnterApp(nameInput.trim() || undefined);
  };

  return (
    <div className="flex flex-col min-h-[100dvh] justify-between px-5 pt-5 pb-6">
      {/* Header: Brand + Theme Studio Pill + AR/EN */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <svg width="15" height="15" viewBox="0 0 24 24" className="shrink-0" aria-hidden="true">
            <path d="M20.2 14.8A8.5 8.5 0 0 1 9.2 3.8a8.5 8.5 0 1 0 11 11z" style={{ fill: 'var(--lamp)' }} />
          </svg>
          <span className="font-fun text-base font-bold truncate" style={{ color: 'var(--ink)' }} dir="ltr">
            Focuzzz
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            id="theme-pill-btn"
            onClick={onOpenThemeSheet}
            className="card-panel press h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer"
            style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)' }}
          >
            <span
              className="w-3.5 h-3.5 rounded-full block shrink-0"
              style={{ background: activeThemeObj.fill, boxShadow: '0 0 8px var(--halo)' }}
            />
            <span>{L.themeBtn}</span>
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            className="card-panel press h-8 px-2.5 rounded-full font-mono-ed text-xs font-bold cursor-pointer"
            style={{ color: 'var(--ink)' }}
            dir="ltr"
          >
            {lang === 'ar' ? 'EN' : 'ع'}
          </button>
        </div>
      </div>

      {/* Standalone State-Aware Cat Mascot (Sleeps zZz -> Wakes on Input Focus) */}
      <div className="mt-2 text-center">
        <StandaloneCatMascot mode={awake ? 'wake' : 'sleep'} />
        <h1 className="font-fun text-[34px] font-bold leading-tight mt-1 mb-0" style={{ color: 'var(--ink)' }} dir="ltr">
          Focuzzz
        </h1>
        <p className="text-[13px] mt-1 mb-0 mx-auto max-w-[290px] leading-relaxed" style={{ color: 'var(--muted)' }}>
          {L.tagline}
        </p>
      </div>

      {/* Theme-Adaptive Login / Sign Up Form */}
      <form
        onSubmit={handleSubmit}
        onFocus={() => setAwake(true)}
        className="card-panel mt-4 p-4 rounded-[26px] flex flex-col gap-2.5"
      >
        {isSignup && (
          <>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={L.namePh}
              className="h-11 rounded-xl px-3.5 text-sm font-medium"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <div>
              <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                {L.pickAvatar}
              </div>
              <div className="flex justify-center gap-2.5">
                {AVATAR_PRESETS.map((av, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onPickAvatar(idx)}
                    className="press w-12 h-12 rounded-full p-0 overflow-hidden cursor-pointer bg-transparent"
                    style={{
                      border: `2px solid ${avatarIdx === idx ? 'var(--a1)' : 'var(--line)'}`,
                      boxShadow: avatarIdx === idx ? '0 0 16px var(--halo)' : 'none',
                    }}
                  >
                    <AvatarSVG look={av} size={48} mood="focus" />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <input
          id="auth-email"
          type="email"
          placeholder={L.emailPh}
          className="h-11 rounded-xl px-3.5 text-sm"
          style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
        />
        <input
          id="auth-pass"
          type="password"
          placeholder={L.passPh}
          className="h-11 rounded-xl px-3.5 text-sm"
          style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
        />
        <button type="submit" className="primary-btn h-11 rounded-xl font-fun text-sm font-bold cursor-pointer mt-1">
          {isSignup ? L.signupBtn : L.loginBtn}
        </button>

        <button
          type="button"
          onClick={() => onEnterApp()}
          className="card-panel press h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)' }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24">
            <path
              style={{ fill: 'var(--a2)' }}
              d="M21.35 11.1H12v2.9h5.35c-.25 1.4-1.5 4.1-5.35 4.1-3.2 0-5.85-2.65-5.85-5.9S8.8 6.3 12 6.3c1.85 0 3.1.8 3.8 1.45l2.6-2.5C16.75 3.7 14.6 2.8 12 2.8 6.9 2.8 2.8 6.9 2.8 12s4.1 9.2 9.2 9.2c5.3 0 8.8-3.7 8.8-8.95 0-.6-.05-1.05-.15-1.15z"
            />
          </svg>
          <span>{L.googleBtn}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsSignup((v) => !v)}
          className="bg-transparent border-0 text-xs font-semibold cursor-pointer py-1"
          style={{ color: 'var(--a2)' }}
        >
          {isSignup ? L.toLogin : L.toSignup}
        </button>
      </form>

      <div>
        <button
          type="button"
          id="guest-demo-btn"
          onClick={() => onEnterApp()}
          className="press mt-3 w-full h-11 rounded-2xl text-xs font-bold cursor-pointer"
          style={{ background: 'var(--soft)', border: '1px dashed var(--line-strong)', color: 'var(--ink)' }}
        >
          {L.guestDemo}
        </button>
        <WebCalloutCard text={L.webBannerText} btnLabel={L.webBannerBtn} onOpen={onOpenWebsite} compact />
      </div>
    </div>
  );
}
