'use client';

import React, { useState } from 'react';
import { TXT } from '@/data/i18n';
import { AVATAR_PRESETS } from '@/data/rooms';
import { ComputedFocusStats } from '@/lib/focuzzzBackend';
import { LangKey, PrivacySettings } from '@/types/focuzzz';
import { AvatarSVG, UserAvatar, WebCalloutCard } from './MascotAndAvatars';

export function PulseTab({
  lang,
  privacy,
  stats,
  doneTasksCount,
  totalTasksCount,
  isGuest,
  userName,
  photoUrl,
  avatarIdx,
  onUpdateAvatar,
  onUploadAvatarFile,
  onTogglePrivacy,
  onOpenFriends,
  onOpenThemeSheet,
  onPickLang,
  onSignOut,
  onOpenWebsite,
}: {
  lang: LangKey;
  privacy: PrivacySettings;
  stats: ComputedFocusStats;
  doneTasksCount: number;
  totalTasksCount: number;
  isGuest: boolean;
  userName: string;
  photoUrl?: string | null;
  avatarIdx: number;
  onUpdateAvatar: (url: string | null, idx: number) => void;
  onUploadAvatarFile: (file: File) => Promise<void>;
  onTogglePrivacy: (k: keyof PrivacySettings) => void;
  onOpenFriends: () => void;
  onOpenThemeSheet: () => void;
  onPickLang: (l: LangKey) => void;
  onSignOut: () => void;
  onOpenWebsite: () => void;
}) {
  const L = TXT[lang];
  const ar = lang === 'ar';
  const [urlInput, setUrlInput] = useState(photoUrl || '');
  const [uploading, setUploading] = useState(false);
  const max = Math.max(4, ...stats.weekHours);
  const H = 96;
  const hrs = Math.floor(stats.todayMinutes / 60);
  const mins = stats.todayMinutes % 60;
  const todayLabel = ar ? `${hrs} س ${String(mins).padStart(2, '0')} د` : `${hrs}h ${String(mins).padStart(2, '0')}m`;
  const weekSum = stats.weekHours.reduce((a, b) => a + b, 0);
  const weekAvg = weekSum / 7;

  const toggles: Array<[keyof PrivacySettings, string, string]> = [
    ['broadcastLive', L.t1, L.d1],
    ['hideRank', L.t2, L.d2],
    ['studyBuddy', L.t3, L.d3],
    ['autoMuteChat', L.t4, L.d4],
  ];

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await onUploadAvatarFile(file);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <span className="font-mono-ed text-[10.5px] uppercase" style={{ color: 'var(--muted)' }}>
          {L.pulseScreen}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenFriends}
            className="card-panel press h-7 px-2.5 rounded-full text-[11px] font-semibold cursor-pointer"
            style={{ color: 'var(--a2)', borderColor: 'var(--a1)' }}
          >
            + {L.addFriend}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="card-panel press h-7 px-2.5 rounded-full text-[11px] font-semibold cursor-pointer"
            style={{ color: 'var(--muted)' }}
          >
            {isGuest ? L.signInNow : L.signOut}
          </button>
        </div>
      </div>

      <h1 className="font-ed text-[25px] font-semibold leading-tight mt-3 mb-0">{L.pulseTitle}</h1>

      <div className="grid grid-cols-2 gap-2.5 mt-4">
        <div className="card-panel col-span-2 p-4 rounded-2xl flex items-baseline justify-between">
          <div>
            <div className="font-mono-ed text-[10.5px] uppercase" style={{ color: 'var(--muted)' }}>
              {L.today}
            </div>
            <div dir="ltr" className="font-ed text-[34px] leading-none mt-1 text-start">
              {todayLabel}
            </div>
          </div>
          <div className="text-end">
            <div className="font-mono-ed text-xs font-semibold" style={{ color: 'var(--a2)' }}>
              {stats.goalPercent}% {L.ofGoal}
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--muted)' }}>
              {stats.totalSessions} {ar ? 'جلسة مسجلة' : 'sessions logged'}
            </div>
          </div>
        </div>
        <div className="card-panel p-3.5 rounded-2xl">
          <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
            {L.tasksDone}
          </div>
          <div dir="ltr" className="font-ed text-[28px] leading-none mt-1 text-start">
            {doneTasksCount} <span className="text-sm font-sans" style={{ color: 'var(--muted)' }}>/ {totalTasksCount}</span>
          </div>
        </div>
        <div className="card-panel p-3.5 rounded-2xl">
          <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
            {L.streak}
          </div>
          <div className="font-ed text-[28px] leading-none mt-1">
            🔥 {stats.streakDays} <span className="text-xs font-sans" style={{ color: 'var(--muted)' }}>{L.nights}</span>
          </div>
        </div>
        <div className="card-panel col-span-2 p-4 rounded-2xl">
          <div className="flex justify-between items-baseline">
            <span className="font-ed text-lg font-semibold">{L.week}</span>
            <span className="font-mono-ed text-[11px]" style={{ color: 'var(--muted)' }}>
              {weekSum.toFixed(1)}h · {weekAvg.toFixed(1)}h avg
            </span>
          </div>
          <div className="flex items-end gap-2 h-[122px] mt-3.5">
            {stats.weekHours.map((v, i) => {
              const today = i === 6;
              return (
                <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full">
                  <span dir="ltr" className="font-mono-ed text-[10px]" style={{ color: today ? 'var(--a2)' : 'var(--muted)' }}>
                    {v.toFixed(1)}
                  </span>
                  <div
                    className="bar-grow w-full max-w-[22px] rounded-t-md"
                    style={{
                      height: `${Math.max(4, Math.round((v / max) * H))}px`,
                      background: today ? 'var(--a1)' : 'var(--surface-2)',
                      border: `1px solid ${today ? 'var(--a1)' : 'var(--line)'}`,
                    }}
                  />
                  <span className="text-[10px]" style={{ color: today ? 'var(--ink)' : 'var(--muted)' }}>
                    {L.days[i]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Real Profile Photo Upload / URL & Character Avatar Picker */}
      <section className="card-panel mt-4 p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full overflow-hidden shrink-0" style={{ border: '2px solid var(--a1)' }}>
            <UserAvatar photoUrl={photoUrl} name={userName} avatarIdx={avatarIdx} size={48} mood="focus" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-ed text-base font-bold m-0 truncate">{L.profilePhotoTitle}</h2>
            <div className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
              {userName || (isGuest ? L.guestBadge : L.you)}
            </div>
          </div>
          <label className="primary-btn h-8 px-3 rounded-xl text-[11px] font-bold inline-flex items-center cursor-pointer shrink-0">
            <span>{uploading ? L.authLoading : L.uploadPhotoBtn}</span>
            <input type="file" accept="image/*" disabled={uploading} onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        <div className="flex gap-2 mt-3">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder={L.photoUrlPh}
            className="flex-1 h-9 rounded-xl px-3 text-xs"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
          />
          <button
            type="button"
            onClick={() => onUpdateAvatar(urlInput.trim() || null, avatarIdx)}
            className="card-panel press h-9 px-3 rounded-xl text-[11px] font-bold cursor-pointer"
            style={{ color: 'var(--a2)', borderColor: 'var(--a1)' }}
          >
            {L.savePhotoBtn}
          </button>
        </div>

        <div className="flex items-center justify-center gap-2.5 mt-3">
          {AVATAR_PRESETS.map((av, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setUrlInput('');
                onUpdateAvatar(null, idx);
              }}
              className="press w-11 h-11 rounded-full p-0 overflow-hidden cursor-pointer bg-transparent"
              style={{
                border: `2px solid ${!photoUrl && avatarIdx === idx ? 'var(--a1)' : 'var(--line)'}`,
                boxShadow: !photoUrl && avatarIdx === idx ? '0 0 14px var(--halo)' : 'none',
              }}
            >
              <AvatarSVG look={av} size={44} mood="focus" />
            </button>
          ))}
        </div>
      </section>

      {/* Privacy & Auto-Mute Room Chat */}
      <section className="card-panel mt-4 p-4 rounded-2xl">
        <h2 className="font-ed text-xl font-semibold m-0">{L.privacy}</h2>
        <p className="text-xs mt-0.5 mb-2" style={{ color: 'var(--muted)' }}>
          {L.privacySub}
        </p>
        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
          {toggles.map(([k, title, desc]) => {
            const on = privacy[k];
            const knobLeft = on !== ar ? '21px' : '3px';
            return (
              <div key={k} className="flex items-center gap-3 py-3" style={{ borderColor: 'var(--line)' }}>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold">{title}</div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                    {desc}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => onTogglePrivacy(k)}
                  className="press relative w-[44px] h-[26px] shrink-0 rounded-full p-0 cursor-pointer"
                  style={{
                    border: `1px solid ${on ? 'var(--a1)' : 'var(--line-strong)'}`,
                    background: on ? 'var(--a1)' : 'var(--bg)',
                  }}
                >
                  <span
                    className="absolute top-[3px] w-[18px] h-[18px] rounded-full transition-all"
                    style={{ left: knobLeft, background: on ? 'var(--on-a1)' : 'var(--muted)' }}
                  />
                </button>
              </div>
            );
          })}
        </div>
        <div className="font-mono-ed text-[10.5px] mt-2 space-y-1" style={{ color: 'var(--muted)' }}>
          <div>· {L.note1}</div>
          <div>· {L.note2}</div>
        </div>
      </section>

      {/* Theme Studio & Language */}
      <section className="card-panel mt-4 p-4 rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-ed text-xl font-semibold m-0">{L.themeStudio}</h2>
          <button type="button" onClick={onOpenThemeSheet} className="primary-btn h-8 px-3 rounded-xl text-xs font-bold cursor-pointer">
            {L.themeBtn}
          </button>
        </div>
        <div className="flex gap-2 mt-3">
          {([
            ['ar', 'العربية'],
            ['en', 'English'],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => onPickLang(k)}
              className={`${k === lang ? 'primary-btn' : 'press'} flex-1 h-9 rounded-xl text-xs font-semibold cursor-pointer`}
              style={
                k === lang
                  ? undefined
                  : { background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--muted)' }
              }
            >
              {lbl}
            </button>
          ))}
        </div>
      </section>

      <WebCalloutCard text={L.webBannerText} btnLabel={L.webBannerBtn} onOpen={onOpenWebsite} />
    </div>
  );
}
