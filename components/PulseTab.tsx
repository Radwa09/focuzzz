'use client';

import React, { useEffect, useState } from 'react';
import { TXT } from '@/data/i18n';
import { AVATAR_PRESETS } from '@/data/rooms';
import { APP_VERSION, BUILD_NUMBER, SUPPORT_EMAIL } from '@/lib/supabase';
import { isValidHttpUrl } from '@/lib/validation';
import {
  NotifPermState,
  exactAlarmAllowed,
  openAlarmSettings,
  formatDurationHuman,
  getNotificationPermissionStatus,
  parseSmartDuration,
  requestNotificationPermission,
  sendTestFocusNotification,
} from '@/lib/focusEngine';
import { ComputedFocusStats } from '@/lib/focuzzzBackend';
import {
  BlockableApp,
  getFocusBlockerStatus,
  isFocusBlockerAvailable,
  listBlockableApps,
  openAppInfoSettings,
  openFocusBlockerSettings,
  openOverlaySettings,
  openUsageAccessSettings,
  saveBlockedApps,
  saveBlockAll,
} from '@/lib/focusBlocker';
import { LangKey, PrivacySettings } from '@/types/focuzzz';
import { AdminMonitor } from './AdminMonitor';
import { AvatarSVG, UserAvatar, WebCalloutCard } from './MascotAndAvatars';

export function PulseTab({
  lang,
  privacy,
  stats,
  doneTasksCount,
  totalTasksCount,
  isGuest,
  isAdmin,
  userName,
  userEmail,
  dailyGoalMin,
  onChangeGoal,
  photoUrl,
  avatarIdx,
  onUpdateAvatar,
  onUploadAvatarFile,
  onRequireAuthForPhoto,
  onTogglePrivacy,
  onOpenFriends,
  onOpenThemeSheet,
  onPickLang,
  onSignOut,
  onOpenWebsite,
  onDeleteAccount,
}: {
  lang: LangKey;
  privacy: PrivacySettings;
  stats: ComputedFocusStats;
  doneTasksCount: number;
  totalTasksCount: number;
  isGuest: boolean;
  isAdmin: boolean;
  userName: string;
  userEmail?: string | null;
  dailyGoalMin: number;
  onChangeGoal: (min: number) => void;
  photoUrl?: string | null;
  avatarIdx: number;
  onUpdateAvatar: (url: string | null, idx: number) => void;
  onUploadAvatarFile: (file: File) => Promise<void>;
  onRequireAuthForPhoto: () => void;
  onTogglePrivacy: (k: keyof PrivacySettings) => void;
  onOpenFriends: () => void;
  onOpenThemeSheet: () => void;
  onPickLang: (l: LangKey) => void;
  onSignOut: () => void;
  onOpenWebsite: () => void;
  onDeleteAccount: () => Promise<{ ok: boolean; error: string | null }>;
}) {
  const L = TXT[lang];
  const ar = lang === 'ar';
  const [urlInput, setUrlInput] = useState(photoUrl || '');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [goalInput, setGoalInput] = useState('');
  const [goalError, setGoalError] = useState<string | null>(null);
  const parsedGoal = parseSmartDuration(goalInput);
  const fmtMins = (m: number) => (m <= 0 ? (lang === 'ar' ? '0 د' : '0m') : formatDurationHuman(Math.max(1, Math.round(m * 60)), lang));
  const [uploading, setUploading] = useState(false);
  const [exactAllowed, setExactAllowed] = useState(true);
  const [notifStatus, setNotifStatus] = useState<NotifPermState>('prompt');
  const blockerAvailable = isFocusBlockerAvailable();
  const [usageAccessEnabled, setUsageAccessEnabled] = useState<boolean>(false);
  const [overlayEnabled, setOverlayEnabled] = useState<boolean>(false);
  const [blockerEnabled, setBlockerEnabled] = useState<boolean | null>(null);
  const [blockerReady, setBlockerReady] = useState<boolean>(false);
  const [blockedApps, setBlockedApps] = useState<string[]>([]);
  const [blockAll, setBlockAll] = useState(false);
  const [blockableApps, setBlockableApps] = useState<BlockableApp[]>([]);
  const [appSearch, setAppSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notifNotice, setNotifNotice] = useState<string | null>(null);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setUrlInput(photoUrl || '');
  }, [photoUrl]);

  useEffect(() => {
    const refreshAlerts = () => {
      void getNotificationPermissionStatus().then(setNotifStatus);
      void exactAlarmAllowed().then(setExactAllowed);
    };
    refreshAlerts();
    window.addEventListener('focus', refreshAlerts);
    document.addEventListener('visibilitychange', refreshAlerts);
    return () => {
      window.removeEventListener('focus', refreshAlerts);
      document.removeEventListener('visibilitychange', refreshAlerts);
    };
  }, []);

  useEffect(() => {
    if (!blockerAvailable) return;
    const refresh = () => {
      getFocusBlockerStatus().then((status) => {
        if (!status) return;
        const usageOk = Boolean(status.usageAccessEnabled);
        const overlayOk = Boolean(status.overlayEnabled);
        const a11yOk = Boolean(status.accessibilityEnabled);
        setUsageAccessEnabled(usageOk);
        setOverlayEnabled(overlayOk);
        setBlockerEnabled(a11yOk);
        setBlockerReady(Boolean(status.blockerReady ?? ((usageOk && overlayOk) || a11yOk)));
        setBlockedApps(status.blockedPackages);
        setBlockAll(!!status.blockAll);
      });
    };
    refresh();
    // Re-check after returning from Android Settings.
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [blockerAvailable]);

  const togglePicker = async () => {
    const next = !pickerOpen;
    setPickerOpen(next);
    if (next && blockableApps.length === 0) {
      setBlockableApps(await listBlockableApps());
    }
  };

  const toggleBlockedApp = (packageName: string) => {
    const next = blockedApps.includes(packageName)
      ? blockedApps.filter((pkg) => pkg !== packageName)
      : [...blockedApps, packageName];
    setBlockedApps(next);
    saveBlockedApps(next);
  };

  const handleEnableNotif = async () => {
    setNotifNotice(null);
    const ok = await requestNotificationPermission();
    const next = await getNotificationPermissionStatus();
    setNotifStatus(next);
    setNotifNotice(
      ok
        ? lang === 'ar'
          ? 'تم تفعيل الإشعارات بنجاح ✨'
          : 'Notifications enabled ✨'
        : lang === 'ar'
          ? 'تم رفض الإذن — فعّل الإشعارات من إعدادات الجهاز.'
          : 'Permission denied — enable notifications in device Settings.'
    );
  };

  const handleTestNotif = async () => {
    setNotifNotice(null);
    const ok = await sendTestFocusNotification(lang);
    const next = await getNotificationPermissionStatus();
    setNotifStatus(next);
    setNotifNotice(
      ok
        ? lang === 'ar'
          ? 'تم إرسال إشعار تجريبي 🔔'
          : 'Test notification sent 🔔'
        : lang === 'ar'
          ? 'يرجى السماح بالإشعارات أولاً.'
          : 'Please allow notifications first.'
    );
  };

  const max = Math.max(60, ...stats.weekMinutes);
  const hrs = Math.floor(stats.todayMinutes / 60);
  const mins = stats.todayMinutes % 60;
  const todayLabel = ar ? `${hrs} س ${String(mins).padStart(2, '0')} د` : `${hrs}h ${String(mins).padStart(2, '0')}m`;
  const weekSum = stats.weekMinutes.reduce((a, b) => a + b, 0);
  const weekAvg = weekSum / 7;

  const toggles: Array<[keyof PrivacySettings, string, string]> = [
    ['broadcastLive', L.t1, L.d1],
    ['hideRank', L.t2, L.d2],
    ['studyBuddy', L.t3, L.d3],
    ['autoMuteChat', L.t4, L.d4],
    ['strictFocusLock', L.t5, L.d5],
    ['muteFriendAlerts', L.t6, L.d6],
  ];

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isGuest) {
      e.target.value = '';
      onRequireAuthForPhoto();
      return;
    }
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
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <span className="font-mono-ed text-[10.5px] uppercase" style={{ color: 'var(--muted)' }}>
          {L.pulseScreen}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenFriends}
            className="card-panel press min-h-10 whitespace-nowrap px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{ color: 'var(--a2)', borderColor: 'var(--a1)' }}
          >
            <span>+ {L.addFriend}</span>
            {isGuest && <span className="text-[9px] opacity-75">🔒</span>}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className={`${isGuest ? 'primary-btn' : 'card-panel press'} min-h-10 whitespace-nowrap px-3 rounded-full text-[11px] font-bold cursor-pointer`}
            style={isGuest ? undefined : { color: 'var(--muted)' }}
          >
            {isGuest ? L.signInNow : L.signOut}
          </button>
        </div>
      </div>

      <h1 className="font-ed text-[25px] font-semibold leading-tight mt-3 mb-0">{L.pulseTitle}</h1>

      {/* Crisp Geometric Tabular Numeric Stats Cards */}
      <div className="grid grid-cols-2 gap-2.5 mt-4">
        <div className="card-panel col-span-2 p-4 rounded-2xl flex items-baseline justify-between gap-2">
          <div>
            <div className="font-mono-ed text-[10.5px] uppercase" style={{ color: 'var(--muted)' }}>
              {L.today}
            </div>
            <div
              dir="ltr"
              className="font-sans tabular-nums font-bold tracking-tight text-[32px] leading-none mt-1.5 text-start"
            >
              {todayLabel}
            </div>
          </div>
          <div className="text-end">
            <div className="font-sans tabular-nums text-xs font-bold" style={{ color: 'var(--a2)' }}>
              {ar ? `${stats.goalPercent}% من هدف ${fmtMins(dailyGoalMin)}` : `${stats.goalPercent}% of ${fmtMins(dailyGoalMin)} goal`}
            </div>
            <div className="font-sans tabular-nums text-[11px] mt-1" style={{ color: 'var(--muted)' }}>
              {stats.todaySessions} {ar ? 'جلسة اليوم' : stats.todaySessions === 1 ? 'session today' : 'sessions today'} · {stats.totalSessions} {ar ? 'إجمالًا' : 'total'}
            </div>
          </div>
        </div>

        <div className="card-panel p-3.5 rounded-2xl">
          <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
            {L.tasksDone}
          </div>
          <div
            dir="ltr"
            className="font-sans tabular-nums font-bold tracking-tight text-[26px] leading-none mt-1.5 text-start"
          >
            {doneTasksCount}{' '}
            <span className="text-sm font-medium" style={{ color: 'var(--muted)' }}>
              / {totalTasksCount}
            </span>
          </div>
        </div>

        <div className="card-panel p-3.5 rounded-2xl">
          <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
            {L.streak}
          </div>
          <div className="font-sans tabular-nums font-bold tracking-tight text-[26px] leading-none mt-1.5">
            🔥 {stats.streakDays}{' '}
            <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              {L.nights}
            </span>
          </div>
        </div>

        {/* Editable Daily Focus Goal */}
        <div className="card-panel col-span-2 p-4 rounded-2xl">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-ed text-lg font-semibold">{L.dailyGoalTitle}</span>
            <span dir="ltr" className="font-sans tabular-nums text-xs font-bold" style={{ color: 'var(--a2)' }}>
              {fmtMins(dailyGoalMin)}
            </span>
          </div>
          <p className="text-[11px] mt-0.5 mb-0" style={{ color: 'var(--muted)' }}>
            {L.dailyGoalSub}
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {[60, 120, 180, 240, 360].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setGoalError(null);
                  setGoalInput('');
                  onChangeGoal(m);
                }}
                className="press h-7 px-2.5 rounded-full font-sans tabular-nums text-[11px] font-semibold cursor-pointer"
                style={{
                  background: dailyGoalMin === m ? 'var(--soft)' : 'var(--bg)',
                  border: `1px solid ${dailyGoalMin === m ? 'var(--a1)' : 'var(--line)'}`,
                  color: dailyGoalMin === m ? 'var(--ink)' : 'var(--muted)',
                }}
              >
                {m / 60}h
              </button>
            ))}
          </div>
          <form
            className="flex gap-2 mt-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (parsedGoal.minutes && (parsedGoal.minutes < 5 || parsedGoal.minutes > 480)) {
                setGoalError(ar ? 'اختار هدف من ٥ دقايق لـ ٨ ساعات.' : 'Choose between 5 minutes and 8 hours.');
                return;
              }
              if (!parsedGoal.minutes) {
                setGoalError(L.customTimeInvalid);
                return;
              }
              setGoalError(null);
              onChangeGoal(parsedGoal.minutes);
              setGoalInput('');
            }}
          >
            <input
              type="text"
              dir="ltr"
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              aria-label={L.dailyGoalTitle} placeholder={ar ? 'مثال 1h 30m' : 'e.g. 1h 30m'}
              className="flex-1 h-9 rounded-xl px-3 text-xs font-sans tabular-nums"
              style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
            <button type="submit" className="primary-btn h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer">
              {L.goalSaveBtn}
            </button>
          </form>
          {goalInput.trim() && parsedGoal.minutes ? (
            <div className="mt-1.5 text-[11px] font-medium" style={{ color: 'var(--a2)' }}>
              ✦ {ar ? parsedGoal.previewAr : parsedGoal.previewEn}
            </div>
          ) : null}
          {goalError && (
            <div className="mt-1.5 text-[11px] font-medium" style={{ color: '#FDA4AF' }}>
              {goalError}
            </div>
          )}
        </div>

        {/* This Week Bar Chart with Visible Vertical Pill Tracks (Sat - Fri) */}
        <div className="card-panel col-span-2 p-4 rounded-2xl">
          <div className="flex justify-between items-baseline gap-2">
            <span className="font-ed text-lg font-semibold">{L.week}</span>
            <span dir="ltr" className="font-sans tabular-nums text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
              {fmtMins(weekSum)} · {fmtMins(weekSum / 7)} {ar ? 'متوسط' : 'avg'}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2 mt-4">
            {stats.weekMinutes.map((v, i) => {
              const today = i === stats.todayWeekIndex;
              const fillPct = v > 0 ? Math.max(10, Math.min(100, Math.round((v / max) * 100))) : 0;
              return (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  <span
                    dir="ltr"
                    className="font-sans tabular-nums text-[10px] font-medium"
                    style={{ color: today ? 'var(--a2)' : 'var(--muted)' }}
                  >
                    {v >= 60 ? `${(v / 60).toFixed(1)}h` : `${v}m`}
                  </span>
                  <div
                    className="w-full max-w-[24px] h-24 rounded-full overflow-hidden flex items-end p-[2px]"
                    style={{
                      background: 'rgba(255, 255, 255, 0.06)',
                      border: `1px solid ${today ? 'var(--line-strong)' : 'var(--line)'}`,
                    }}
                  >
                    {fillPct > 0 && (
                      <div
                        className="bar-grow w-full rounded-full"
                        style={{
                          height: `${fillPct}%`,
                          background: today
                            ? 'linear-gradient(180deg, var(--a2), var(--a1))'
                            : 'var(--a1)',
                          boxShadow: today ? '0 0 12px var(--halo)' : 'none',
                        }}
                      />
                    )}
                  </div>
                  <span
                    className="text-[10.5px] font-semibold"
                    style={{ color: today ? 'var(--ink)' : 'var(--muted)' }}
                  >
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
            <div className="flex items-center gap-1.5">
              <h2 className="font-ed text-base font-bold m-0 leading-snug">{L.profilePhotoTitle}</h2>
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
              {isGuest
                ? `${L.guestBadge} · ${L.signInRequiredBadge}`
                : userEmail
                  ? `${userName} (${userEmail})`
                  : userName || L.signedInBadge}
            </div>
          </div>
          {isGuest ? (
            <button
              type="button"
              id="guest-upload-photo-btn"
              onClick={onRequireAuthForPhoto}
              className="card-panel press h-8 px-2.5 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              style={{ color: 'var(--a2)', borderColor: 'var(--a1)' }}
            >
              <span>🔒</span>
              <span>{L.uploadPhotoBtn}</span>
            </button>
          ) : (
            <label className="primary-btn h-8 px-3 rounded-xl text-[11px] font-bold inline-flex items-center cursor-pointer shrink-0">
              <span>{uploading ? L.authLoading : L.uploadPhotoBtn}</span>
              <input type="file" accept="image/*" disabled={uploading} onChange={handleFileUpload} className="hidden" />
            </label>
          )}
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
            onClick={() => {
              if (isGuest) {
                onRequireAuthForPhoto();
                return;
              }
              const raw = urlInput.trim();
              if (raw && !isValidHttpUrl(raw)) {
                setPhotoError(L.errInvalidPhotoUrl);
                return;
              }
              setPhotoError(null);
              onUpdateAvatar(raw || null, avatarIdx);
            }}
            className="card-panel press h-9 px-3 rounded-xl text-[11px] font-bold cursor-pointer"
            style={{ color: 'var(--a2)', borderColor: 'var(--a1)' }}
          >
            {L.savePhotoBtn}
          </button>
        </div>

        {photoError && (
          <div className="mt-2 text-[11px] font-medium px-3 py-2 rounded-xl" style={{ background: 'rgba(244,63,94,0.14)', color: '#FDA4AF' }}>
            {photoError}
          </div>
        )}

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


      {/* Android App Blocking (Strict Focus Lock) */}
      {blockerAvailable && (
        <section className="card-panel mt-4 p-4 rounded-2xl">
          <h2 className="font-ed text-xl font-semibold m-0">
            {ar ? 'حظر التطبيقات أثناء التركيز' : 'Block apps while focusing'}
          </h2>
          <p className="text-xs mt-0.5 mb-0" style={{ color: 'var(--muted)' }}>
            {ar
              ? 'اختار التطبيقات اللي تتقفل وقت جلسة التركيز لما قفل التركيز الصارم يكون مفعّل. الحظر بيشتغل بس أثناء الجلسة، وFocuzzz بيشوف اسم التطبيق المفتوح فقط — مش بيقرأ الشاشة ولا اللي بتكتبه.'
              : 'Pick the apps that get blocked during a focus session while Strict Focus Lock is on. Blocking only runs during the session, and Focuzzz only sees which app is open — never your screen or what you type.'}
          </p>

          {blockerReady ? (
            <p className="text-[11.5px] mt-3 font-semibold" style={{ color: 'var(--a2)' }}>
              {ar
                ? 'قفل التركيز جاهز ومفعّل ✓ (يحظر التطبيقات المشتتة أثناء الجلسة فقط)'
                : 'Focus Lock ready & enabled ✓ (blocks distractions during focus sessions only)'}
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-[11px] px-3 py-2 rounded-xl m-0" style={{ background: 'var(--soft)', color: 'var(--a2)' }}>
                {ar
                  ? 'فعّل هذين الإذنين السهلين (يشتغل بدون قيود Accessibility على أندرويد 13–15):'
                  : 'Enable these 2 simple permissions (works on Android 13–15 without Accessibility restrictions):'}
              </p>

              {/* Step 1: Usage Access */}
              <div
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl"
                style={{ background: 'var(--bg)', border: `1px solid ${usageAccessEnabled ? 'var(--a1)' : 'var(--line)'}` }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold">
                    {ar ? '1. صلاحية استخدام التطبيقات (Usage Access)' : '1. Usage Access'}
                  </div>
                  <div className="text-[10.5px]" style={{ color: usageAccessEnabled ? 'var(--a2)' : 'var(--muted)' }}>
                    {usageAccessEnabled
                      ? ar
                        ? 'مفعّلة ✓'
                        : 'Granted ✓'
                      : ar
                        ? 'مطلوبة لمعرفة التطبيق المفتوح أثناء التركيز'
                        : 'Required to detect distracting apps'}
                  </div>
                </div>
                {!usageAccessEnabled && (
                  <button
                    type="button"
                    onClick={openUsageAccessSettings}
                    className="primary-btn h-8 px-3 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    {ar ? 'تفعيل' : 'Enable'}
                  </button>
                )}
              </div>

              {/* Step 2: Display Over Other Apps */}
              <div
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl"
                style={{ background: 'var(--bg)', border: `1px solid ${overlayEnabled ? 'var(--a1)' : 'var(--line)'}` }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold">
                    {ar ? '2. الظهور فوق التطبيقات الأخرى (Overlay)' : '2. Display over other apps'}
                  </div>
                  <div className="text-[10.5px]" style={{ color: overlayEnabled ? 'var(--a2)' : 'var(--muted)' }}>
                    {overlayEnabled
                      ? ar
                        ? 'مفعّلة ✓'
                        : 'Granted ✓'
                      : ar
                        ? 'مطلوبة لإظهار شاشة التركيز فوق التطبيق المحظور'
                        : 'Required to show the focus shield over blocked apps'}
                  </div>
                </div>
                {!overlayEnabled && (
                  <button
                    type="button"
                    onClick={openOverlaySettings}
                    className="primary-btn h-8 px-3 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    {ar ? 'تفعيل' : 'Enable'}
                  </button>
                )}
              </div>

              {/* Optional Accessibility fallback + App Info shortcut */}
              {blockerEnabled === false && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
                    {ar ? 'أو استخدم Accessibility (من معلومات التطبيق ⋮):' : 'Or use Accessibility (App Info ⋮ → Allow restricted):'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={openAppInfoSettings}
                      className="press h-7 px-2 rounded-lg text-[10px] font-semibold cursor-pointer"
                      style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--muted)' }}
                    >
                      {ar ? 'معلومات التطبيق' : 'App Info'}
                    </button>
                    <button
                      type="button"
                      onClick={openFocusBlockerSettings}
                      className="press h-7 px-2 rounded-lg text-[10px] font-semibold cursor-pointer"
                      style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--muted)' }}
                    >
                      {ar ? 'إمكانية الوصول' : 'Accessibility'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !blockAll;
              setBlockAll(next);
              saveBlockAll(next);
            }}
            className="w-full flex items-center gap-3 mt-3 px-3 py-2.5 rounded-xl text-start cursor-pointer"
            style={{ background: 'var(--soft)', border: '1px solid var(--line)' }}
          >
            <span
              className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center text-[11px] font-bold"
              style={{
                border: `1px solid ${blockAll ? 'var(--a1)' : 'var(--line-strong)'}`,
                background: blockAll ? 'var(--a1)' : 'transparent',
                color: 'var(--on-a1)',
              }}
            >
              {blockAll ? '✓' : ''}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[13px] font-bold">
                {ar ? 'اقفل كل حاجة' : 'Block everything'}
              </span>
              <span className="block text-[11px]" style={{ color: 'var(--muted)' }}>
                {ar
                  ? 'كل التطبيقات تتقفل وقت الجلسة ما عدا Focuzzz والمكالمات والشاشة الرئيسية'
                  : 'Every app is blocked during the session except Focuzzz, calls, and the home screen'}
              </span>
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 mt-3">
            <span className="text-xs" style={{ color: 'var(--muted)' }}>
              {blockAll
                ? ar
                  ? 'وضع اقفل كل حاجة مفعّل'
                  : 'Block everything is on'
                : ar
                  ? `${blockedApps.length} تطبيق محظور`
                  : `${blockedApps.length} apps blocked`}
            </span>
            <button
              type="button"
              onClick={togglePicker}
              className="card-panel press h-9 px-3 rounded-xl text-[11px] font-bold cursor-pointer"
              style={{ color: 'var(--a2)', borderColor: 'var(--a1)' }}
            >
              {pickerOpen ? (ar ? 'إغلاق القائمة' : 'Close list') : ar ? 'اختيار التطبيقات' : 'Choose apps'}
            </button>
          </div>

          {pickerOpen && (
            <div className="mt-3">
              <input
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder={ar ? 'دوّر على تطبيق…' : 'Search apps…'}
                className="w-full h-10 px-3 rounded-xl text-xs outline-none"
                style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
              />
              <div className="mt-2 max-h-72 overflow-y-auto divide-y" style={{ borderColor: 'var(--line)' }}>
                {blockableApps
                  .filter((app) => app.label.toLowerCase().includes(appSearch.trim().toLowerCase()))
                  .map((app) => {
                    const checked = blockedApps.includes(app.packageName);
                    return (
                      <button
                        key={app.packageName}
                        type="button"
                        onClick={() => toggleBlockedApp(app.packageName)}
                        className="w-full flex items-center gap-3 py-2.5 text-start cursor-pointer bg-transparent"
                        style={{ borderColor: 'var(--line)' }}
                      >
                        <span
                          className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center text-[11px] font-bold"
                          style={{
                            border: `1px solid ${checked ? 'var(--a1)' : 'var(--line-strong)'}`,
                            background: checked ? 'var(--a1)' : 'transparent',
                            color: 'var(--on-a1)',
                          }}
                        >
                          {checked ? '✓' : ''}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[13px] font-semibold truncate">{app.label}</span>
                          <span className="block text-[10px] truncate" dir="ltr" style={{ color: 'var(--muted)' }}>
                            {app.packageName}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                {blockableApps.length === 0 && (
                  <p className="text-xs py-3" style={{ color: 'var(--muted)' }}>
                    {ar ? 'بنحمّل قائمة التطبيقات…' : 'Loading your apps…'}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Background Timer Notifications (Android Channel + Permission Status + Test) */}
      <section className="card-panel mt-4 p-4 rounded-2xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-ed text-xl font-semibold m-0">
              {lang === 'ar' ? 'الإشعارات والتنبيهات' : 'Notifications'}
            </h2>
            <p className="text-xs mt-0.5 mb-0" style={{ color: 'var(--muted)' }}>
              {lang === 'ar'
                ? 'مؤقت صامت أثناء المذاكرة وتنبيه عند انتهاء الجلسة أو الاستراحة'
                : 'A quiet study timer and an alert when focus or break time ends'}
            </p>
          </div>
          <span
            className="text-[10.5px] px-2.5 py-1 rounded-full font-bold uppercase shrink-0"
            style={{
              background: notifStatus === 'granted' ? 'var(--soft)' : 'var(--surface-2)',
              color: notifStatus === 'granted' ? 'var(--a2)' : 'var(--muted)',
              border: `1px solid ${notifStatus === 'granted' ? 'var(--a1)' : 'var(--line)'}`,
            }}
          >
            {notifStatus === 'granted'
              ? lang === 'ar'
                ? 'مفعّلة ✓'
                : 'Granted ✓'
              : notifStatus === 'denied'
                ? lang === 'ar'
                  ? 'مرفوضة'
                  : 'Denied'
                : lang === 'ar'
                  ? 'غير مفعّلة'
                  : 'Prompt'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-3">
          <button
            type="button"
            id="enable-notifications-btn"
            onClick={notifStatus === 'denied' && isFocusBlockerAvailable() ? openAppInfoSettings : handleEnableNotif}
            className="primary-btn h-9 rounded-xl text-xs font-bold cursor-pointer"
          >
            {notifStatus === 'denied' && isFocusBlockerAvailable()
              ? (ar ? 'فتح الإعدادات' : 'Open settings')
              : (ar ? 'تفعيل الإشعارات' : 'Enable Notifications')}
          </button>
          <button
            type="button"
            id="test-notifications-btn"
            onClick={handleTestNotif}
            className="card-panel press h-9 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)' }}
          >
            🔔 {lang === 'ar' ? 'إشعار تجريبي' : 'Test Notification'}
          </button>
        </div>

        {notifStatus === 'granted' && !exactAllowed && (
          <div className="mt-3 rounded-xl p-3 text-xs" style={{ background: 'var(--soft)' }}>
            <p>{ar ? 'ممكن التنبيه يتأخر لو الموبايل في وضع توفير الطاقة.' : 'Battery saving may delay your end alert.'}</p>
            <button type="button" className="min-h-11 font-bold" style={{ color: 'var(--a2)' }}
              onClick={openAlarmSettings}>
              {ar ? 'ضبط المنبّهات الدقيقة' : 'Allow precise alarms'}
            </button>
          </div>
        )}
        {notifNotice && (
          <div className="mt-2 text-[11px] font-medium" style={{ color: 'var(--a2)' }}>
            {notifNotice}
          </div>
        )}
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

      {/* Private Admin Activity Monitor — strictly visible ONLY when authenticated as Admin */}
      {isAdmin && !isGuest && <AdminMonitor lang={lang} />}

      {/* Legal, Privacy Policy, Terms & In-App Delete Account */}
      <section className="card-panel mt-4 p-4 rounded-2xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-ed text-xl font-semibold m-0">
              {ar ? 'الخصوصية والحساب' : 'Legal & Account'}
            </h2>
            <p className="text-xs mt-0.5 mb-0" style={{ color: 'var(--muted)' }}>
              {ar ? 'سياسة الخصوصية، الشروط، وإدارة بياناتك' : 'Privacy policy, terms, and account controls'}
            </p>
          </div>
          <span
            dir="ltr"
            className="font-mono-ed text-[10px] px-2 py-1 rounded-full shrink-0"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--muted)' }}
          >
            v{APP_VERSION} ({BUILD_NUMBER})
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-3">
          <button
            type="button"
            id="open-privacy-policy-btn"
            onClick={() => setLegalDoc('privacy')}
            className="card-panel press h-9 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)' }}
          >
            {ar ? 'سياسة الخصوصية' : 'Privacy Policy'}
          </button>
          <button
            type="button"
            id="open-terms-btn"
            onClick={() => setLegalDoc('terms')}
            className="card-panel press h-9 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)' }}
          >
            {ar ? 'شروط الاستخدام' : 'Terms of Service'}
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 pt-2.5" style={{ borderTop: '1px solid var(--line)' }}>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="text-[11px] font-medium no-underline truncate"
            style={{ color: 'var(--muted)' }}
          >
            ✉ {SUPPORT_EMAIL}
          </a>
          <button
            type="button"
            id="open-delete-account-btn"
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            className="press h-8 px-3 rounded-xl text-[11px] font-bold cursor-pointer shrink-0"
            style={{
              background: 'rgba(244, 63, 94, 0.14)',
              border: '1px solid rgba(244, 63, 94, 0.36)',
              color: '#FDA4AF',
            }}
          >
            {isGuest
              ? ar
                ? 'مسح البيانات المحلية'
                : 'Clear Local Data'
              : ar
                ? 'حذف الحساب'
                : 'Delete Account'}
          </button>
        </div>
      </section>

      {/* Privacy Policy / Terms of Service Sheet */}
      {legalDoc && (
        <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-3">
          <button
            type="button"
            aria-label="Close legal sheet"
            onClick={() => setLegalDoc(null)}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm border-0 cursor-pointer"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="card-panel anim-up relative z-10 w-full max-w-[368px] max-h-[82dvh] rounded-3xl p-5 flex flex-col"
            style={{ borderColor: 'var(--line-strong)' }}
          >
            <div className="flex items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
              <h3 className="font-ed text-xl font-bold m-0">
                {legalDoc === 'privacy'
                  ? ar
                    ? 'سياسة الخصوصية — Focuzzz'
                    : 'Privacy Policy — Focuzzz'
                  : ar
                    ? 'شروط الاستخدام — Focuzzz'
                    : 'Terms of Service — Focuzzz'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="card-panel press w-8 h-8 rounded-xl text-xs cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                ✕
              </button>
            </div>
            <div className="overflow-y-auto no-scrollbar mt-3 space-y-3 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              {legalDoc === 'privacy' ? (
                <>
                  <p className="m-0">
                    {ar
                      ? 'تحترم Focuzzz خصوصيتك. في وضع الضيف، تُحفظ مهامك وجلسات التركيز محليًا على جهازك فقط.'
                      : 'Focuzzz respects your privacy. In Guest Mode, your tasks, focus sessions, and preferences stay strictly on your device.'}
                  </p>
                  <p className="m-0">
                    {ar
                      ? 'عند تسجيل الدخول، نزامن بريدك الإلكتروني واسم العرض والصورة الشخصية ومهامك وجلسات التركيز ورسائل غرف المذاكرة (تُحفظ حتى 180 يومًا) عبر Supabase لتتمكن من المتابعة بين التطبيق والويب.'
                      : 'When signed in, we store your email, display name, optional profile photo, tasks, focus sessions, and study room messages (retained up to 180 days) in Supabase so your progress stays synced across mobile and web.'}
                  </p>
                  <p className="m-0">
                    {ar
                      ? 'لا نبيع بياناتك ولا نستخدم إعلانات طرف ثالث. يمكنك حذف حسابك وبياناتك في أي وقت من الإعدادات أو عبر التواصل معنا.'
                      : 'We never sell your data or run third-party ad trackers. You can delete your account and associated data anytime from Settings or by emailing us.'}
                  </p>
                  <p className="m-0 font-semibold" style={{ color: 'var(--ink)' }}>
                    {ar ? 'للاستفسارات وطلبات الخصوصية: ' : 'Privacy & support contact: '}
                    <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: 'var(--a2)' }}>
                      {SUPPORT_EMAIL}
                    </a>
                  </p>
                </>
              ) : (
                <>
                  <p className="m-0">
                    {ar
                      ? 'باستخدامك لتطبيق Focuzzz فإنك توافق على الحفاظ على بيئة مذاكرة محترمة وآمنة داخل الغرف المشتركة.'
                      : 'By using Focuzzz, you agree to keep shared study rooms respectful, constructive, and free of harassment or spam.'}
                  </p>
                  <p className="m-0">
                    {ar
                      ? 'أنت مسؤول عن الروابط والكورسات العامة التي تنشرها في مكتبة المجتمع، ويجب أن تحترم حقوق الملكية الفكرية.'
                      : 'You are responsible for any public course links or messages you share in the Community Library and Study Rooms.'}
                  </p>
                  <p className="m-0">
                    {ar
                      ? 'تُقدم الخدمة كما هي لمساعدتك على التركيز، ويمكنك حذف حسابك ومغادرة المنصة في أي وقت.'
                      : 'Focuzzz is provided as-is to support your study habits. You may delete your account and stop using the service at any time.'}
                  </p>
                  <p className="m-0 font-semibold" style={{ color: 'var(--ink)' }}>
                    {ar ? 'التواصل والدعم: ' : 'Support contact: '}
                    <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: 'var(--a2)' }}>
                      {SUPPORT_EMAIL}
                    </a>
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLegalDoc(null)}
              className="primary-btn mt-4 h-10 rounded-xl text-xs font-bold cursor-pointer shrink-0"
            >
              {ar ? 'فهمت' : 'Close'}
            </button>
          </div>
        </div>
      )}

      {/* Delete Account 2-Step Confirmation Modal */}
      {deleteOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Cancel account deletion"
            onClick={() => !deleting && setDeleteOpen(false)}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm border-0 cursor-pointer"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="card-panel anim-up relative z-10 w-full max-w-[348px] rounded-3xl p-5"
            style={{ borderColor: 'rgba(244, 63, 94, 0.42)' }}
          >
            <h3 className="font-ed text-xl font-bold m-0" style={{ color: '#FDA4AF' }}>
              {isGuest
                ? ar
                  ? 'مسح جميع البيانات المحلية؟'
                  : 'Clear all local data?'
                : ar
                  ? 'حذف حساب Focuzzz نهائيًا؟'
                  : 'Delete Focuzzz account?'}
            </h3>
            <p className="text-xs mt-2 mb-0 leading-relaxed" style={{ color: 'var(--muted)' }}>
              {isGuest
                ? ar
                  ? 'سيتم مسح جميع المهام وجلسات التركيز والإعدادات المحفوظة على هذا الجهاز.'
                  : 'This will remove all local tasks, focus sessions, and settings stored on this device.'
                : ar
                  ? `سيُحذف حسابك المشترك على الموبايل والويب وبياناته المرتبطة نهائيًا. لا يمكن التراجع. للدعم ${SUPPORT_EMAIL}.`
                  : `This permanently deletes your shared mobile and web account and its linked records. This cannot be undone. For help contact ${SUPPORT_EMAIL}.`}
            </p>
            <div className="mt-3">
              <label className="block text-[11px] font-semibold mb-1.5" style={{ color: 'var(--ink)' }}>
                {ar ? 'اكتب DELETE للتأكيد:' : 'Type DELETE to confirm:'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full h-10 rounded-xl px-3 text-xs font-mono-ed"
                style={{ background: 'var(--bg)', border: '1px solid var(--line-strong)', color: 'var(--ink)' }}
              />
            </div>
            {deleteError && (
              <div className="mt-2 text-[11px] px-3 py-2 rounded-xl" style={{ background: 'rgba(244,63,94,0.14)', color: '#FDA4AF' }}>
                {deleteError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteOpen(false)}
                className="card-panel press h-10 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                {L.cancel}
              </button>
              <button
                type="button"
                id="confirm-delete-account-btn"
                disabled={deleting || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                onClick={async () => {
                  setDeleting(true);
                  setDeleteError(null);
                  const res = await onDeleteAccount();
                  setDeleting(false);
                  if (!res.ok) {
                    setDeleteError(res.error || 'Failed to delete account');
                  } else {
                    setDeleteOpen(false);
                  }
                }}
                className="press h-10 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40"
                style={{
                  background: '#E11D48',
                  border: 'none',
                  color: '#FFFFFF',
                }}
              >
                {deleting ? L.authLoading : ar ? 'تأكيد الحذف' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <WebCalloutCard text={L.webBannerText} btnLabel={L.webBannerBtn} onOpen={onOpenWebsite} />
    </div>
  );
}
