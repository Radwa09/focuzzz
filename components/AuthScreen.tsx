'use client';

import React, { useEffect, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { THEMES, TXT } from '@/data/i18n';
import { AVATAR_PRESETS } from '@/data/rooms';
import {
  fetchEnabledAuthProviders,
  resetUserPassword,
  signInWithEmail,
  signInWithGoogle,
  signInWithMagicLink,
  signUpWithEmail,
} from '@/lib/focuzzzBackend';
import { LangKey, ThemeKey } from '@/types/focuzzz';
import { AvatarSVG, StandaloneCatMascot, WebCalloutCard } from './MascotAndAvatars';

export function AuthScreen({
  lang,
  theme,
  userName,
  avatarIdx,
  pendingInvite,
  initialView = 'welcome',
  onPickAvatar,
  onOpenThemeSheet,
  onToggleLang,
  onAuthSuccess,
  onContinueGuest,
  onOpenWebsite,
}: {
  lang: LangKey;
  theme: ThemeKey;
  userName: string;
  avatarIdx: number;
  pendingInvite?: string | null;
  initialView?: 'welcome' | 'form';
  onPickAvatar: (idx: number) => void;
  onOpenThemeSheet: () => void;
  onToggleLang: () => void;
  onAuthSuccess: (user: User, name?: string) => void;
  onContinueGuest: () => void;
  onOpenWebsite: () => void;
}) {
  const L = TXT[lang];
  const [view, setView] = useState<'welcome' | 'form'>(pendingInvite ? 'form' : initialView);
  const [isSignup, setIsSignup] = useState(false);
  const [awake, setAwake] = useState(false);
  const [nameInput, setNameInput] = useState(userName);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const activeThemeObj = THEMES.find((t) => t.k === theme) || THEMES[0];

  useEffect(() => {
    fetchEnabledAuthProviders().then((p) => setGoogleEnabled(p.google));
  }, []);

  const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
  const pwHasMinLen = password.length >= 8;
  const pwHasLetter = /[A-Za-z\u0600-\u06FF]/.test(password);
  const pwHasNumber = /\d/.test(password);
  const pwMatches = confirmPassword.length > 0 && password === confirmPassword;

  const getSignupPasswordError = (): string | null => {
    const missingAr: string[] = [];
    const missingEn: string[] = [];
    if (!pwHasMinLen) {
      missingAr.push('8 أحرف على الأقل');
      missingEn.push('at least 8 characters');
    }
    if (!pwHasLetter) {
      missingAr.push('حرف واحد على الأقل');
      missingEn.push('at least 1 letter');
    }
    if (!pwHasNumber) {
      missingAr.push('رقم واحد على الأقل');
      missingEn.push('at least 1 number');
    }
    if (missingEn.length > 0) {
      return lang === 'ar'
        ? `كلمة المرور غير مكتملة — يجب أن تحتوي على: ${missingAr.join('، ')}.`
        : `Password requirements missing: ${missingEn.join(', ')}.`;
    }
    if (password !== confirmPassword) {
      return lang === 'ar'
        ? 'كلمتا المرور غير متطابقتين — يرجى التأكد من تطابقهما.'
        : 'Passwords do not match — please re-enter to confirm.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAwake(true);
    setErrorMsg(null);
    setInfoMsg(null);
    if (!isValidEmail(email)) {
      setErrorMsg(lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Please enter a valid email address.');
      return;
    }
    if (isSignup) {
      const pwErr = getSignupPasswordError();
      if (pwErr) {
        setErrorMsg(pwErr);
        return;
      }
    } else if (password.length < 6) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى إدخال كلمة المرور (6 أحرف على الأقل).'
          : 'Please enter your password (at least 6 characters).'
      );
      return;
    }
    setLoading(true);
    if (isSignup) {
      const res = await signUpWithEmail(email.trim(), password, nameInput.trim(), avatarIdx);
      setLoading(false);
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.needsEmailConfirm) {
        setInfoMsg(L.authConfirmEmail);
      } else if (res.user) {
        onAuthSuccess(res.user, nameInput.trim() || undefined);
      }
    } else {
      const res = await signInWithEmail(email.trim(), password);
      setLoading(false);
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.needsEmailConfirm) {
        setInfoMsg(L.authConfirmEmail);
      } else if (res.user) {
        onAuthSuccess(res.user);
      }
    }
  };

  const handleGoogle = async () => {
    setAwake(true);
    setErrorMsg(null);
    setLoading(true);
    const { error } = await signInWithGoogle();
    if (error) {
      setLoading(false);
      setErrorMsg(error);
    } else {
      setLoading(false);
    }
  };

  const handleMagicLink = async () => {
    setAwake(true);
    setErrorMsg(null);
    setInfoMsg(null);
    if (!isValidEmail(email)) {
      setErrorMsg(L.enterEmailFirst);
      return;
    }
    setLoading(true);
    const { error } = await signInWithMagicLink(email.trim());
    setLoading(false);
    if (error) setErrorMsg(error);
    else setInfoMsg(L.magicLinkSent);
  };

  const handleResetPassword = async () => {
    setAwake(true);
    setErrorMsg(null);
    setInfoMsg(null);
    if (!isValidEmail(email)) {
      setErrorMsg(
        lang === 'ar'
          ? 'أدخل بريدك الإلكتروني أولاً لإرسال رابط إعادة تعيين كلمة المرور.'
          : 'Enter your email address first to receive a password reset link.'
      );
      return;
    }
    setLoading(true);
    const { error } = await resetUserPassword(email.trim());
    setLoading(false);
    if (error) setErrorMsg(error);
    else
      setInfoMsg(
        lang === 'ar'
          ? `تم إرسال رابط إعادة تعيين كلمة المرور إلى ${email.trim()} ✨ تحقق من البريد والرسائل غير المرغوبة.`
          : `Password reset link sent to ${email.trim()} ✨ Check your inbox and spam folder.`
      );
  };

  return (
    <div className="flex flex-col min-h-full justify-between px-5 pt-safe pb-safe">
      {/* Header: Brand + Theme Studio Pill + AR/EN */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/logo.png"
            alt="Focuzzz"
            width={24}
            height={24}
            className="w-6 h-6 rounded-lg shrink-0 object-cover"
          />
          <span className="font-fun text-base font-bold truncate" dir="ltr">
            <span style={{ color: 'var(--ink)' }}>Focu</span>
            <span style={{ color: 'var(--brand-zzz, #6D28D9)' }}>zzz</span>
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
        <StandaloneCatMascot mode={view === 'form' && awake ? 'wake' : 'sleep'} />
        <h1 className="font-fun text-[34px] font-bold leading-tight mt-1 mb-0" dir="ltr">
          <span style={{ color: 'var(--ink)' }}>Focu</span>
          <span style={{ color: 'var(--brand-zzz, #6D28D9)' }}>zzz</span>
        </h1>
        <p className="text-[12.5px] mt-1.5 mb-0 mx-auto max-w-[290px] leading-relaxed" style={{ color: 'var(--muted)' }}>
          {pendingInvite ? L.authGateInvite : view === 'welcome' ? L.welcomeSub : L.tagline}
        </p>
      </div>

      {view === 'welcome' ? (
        <div className="mt-5 flex flex-col gap-3">
          <div className="card-panel p-4 rounded-[26px] flex flex-col gap-2.5">
            <button
              type="button"
              id="welcome-signin-btn"
              onClick={() => {
                setAwake(true);
                setView('form');
              }}
              className="primary-btn w-full h-12 rounded-2xl font-fun text-sm font-bold cursor-pointer"
            >
              {L.welcomePrimaryBtn}
            </button>
            <button
              type="button"
              id="guest-demo-btn"
              onClick={onContinueGuest}
              className="card-panel press w-full h-11 rounded-2xl text-xs font-bold cursor-pointer"
              style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)' }}
            >
              {L.guestDemo}
            </button>
          </div>
          <WebCalloutCard text={L.webBannerText} btnLabel={L.webBannerBtn} onOpen={onOpenWebsite} compact />
        </div>
      ) : (
        <>
          {/* Theme-Adaptive Pathly Login / Sign Up Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            onFocus={() => setAwake(true)}
            className="card-panel mt-3.5 p-4 rounded-[26px] flex flex-col gap-2.5"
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
                    className="press w-11 h-11 rounded-full p-0 overflow-hidden cursor-pointer bg-transparent"
                    style={{
                      border: `2px solid ${avatarIdx === idx ? 'var(--a1)' : 'var(--line)'}`,
                      boxShadow: avatarIdx === idx ? '0 0 16px var(--halo)' : 'none',
                    }}
                  >
                    <AvatarSVG look={av} size={44} mood="focus" />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <input
          id="auth-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder={L.emailPh}
          className="h-11 rounded-xl px-3.5 text-sm"
          style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
        />
        <div className="relative">
          <input
            id="auth-pass"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={L.passPh}
            className="w-full h-11 rounded-xl ps-3.5 pe-11 text-sm"
            style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={
              showPassword
                ? lang === 'ar'
                  ? 'إخفاء كلمة المرور'
                  : 'Hide password'
                : lang === 'ar'
                  ? 'إظهار كلمة المرور'
                  : 'Show password'
            }
            className="absolute inset-y-0 end-1.5 my-auto w-9 h-9 rounded-lg grid place-items-center bg-transparent border-0 cursor-pointer"
            style={{ color: showPassword ? 'var(--a2)' : 'var(--muted)' }}
          >
            {showPassword ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>

        {isSignup && (
          <>
            <div className="relative">
              <input
                id="auth-pass-confirm"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={lang === 'ar' ? 'تأكيد كلمة المرور' : 'Confirm password'}
                className="w-full h-11 rounded-xl ps-3.5 pe-11 text-sm"
                style={{ background: 'var(--bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                aria-label={
                  showConfirmPassword
                    ? lang === 'ar'
                      ? 'إخفاء تأكيد كلمة المرور'
                      : 'Hide confirm password'
                    : lang === 'ar'
                      ? 'إظهار تأكيد كلمة المرور'
                      : 'Show confirm password'
                }
                className="absolute inset-y-0 end-1.5 my-auto w-9 h-9 rounded-lg grid place-items-center bg-transparent border-0 cursor-pointer"
                style={{ color: showConfirmPassword ? 'var(--a2)' : 'var(--muted)' }}
              >
                {showConfirmPassword ? (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
            <div className="px-1 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px]">
              <span style={{ color: pwHasMinLen ? 'var(--a2)' : 'var(--muted)' }}>
                {pwHasMinLen ? '✓' : '○'} {lang === 'ar' ? '8+ أحرف' : '8+ chars'}
              </span>
              <span style={{ color: pwHasLetter ? 'var(--a2)' : 'var(--muted)' }}>
                {pwHasLetter ? '✓' : '○'} {lang === 'ar' ? 'حرف واحد' : '1 letter'}
              </span>
              <span style={{ color: pwHasNumber ? 'var(--a2)' : 'var(--muted)' }}>
                {pwHasNumber ? '✓' : '○'} {lang === 'ar' ? 'رقم واحد' : '1 number'}
              </span>
              {confirmPassword.length > 0 && (
                <span style={{ color: pwMatches ? 'var(--a2)' : '#FDA4AF' }}>
                  {pwMatches ? '✓' : '✕'} {lang === 'ar' ? 'تطابق كلمة المرور' : 'Matches'}
                </span>
              )}
            </div>
          </>
        )}

        {!isSignup && (
          <div className="flex justify-end -mt-1">
            <button
              type="button"
              disabled={loading}
              onClick={handleResetPassword}
              className="text-[11px] font-semibold bg-transparent border-0 p-0 cursor-pointer"
              style={{ color: 'var(--a2)' }}
            >
              {lang === 'ar' ? 'نسيت كلمة المرور؟' : 'Forgot password?'}
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="text-[11.5px] px-3 py-2 rounded-xl" style={{ background: 'rgba(244,63,94,0.14)', color: '#FDA4AF' }}>
            {errorMsg}
          </div>
        )}
        {infoMsg && (
          <div className="text-[11.5px] px-3 py-2 rounded-xl" style={{ background: 'var(--soft)', color: 'var(--a2)' }}>
            {infoMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="primary-btn h-11 rounded-xl font-fun text-sm font-bold cursor-pointer mt-0.5 disabled:opacity-60"
        >
          {loading ? L.authLoading : isSignup ? L.signupBtn : L.loginBtn}
        </button>

        {googleEnabled && (
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogle}
            className="card-panel press h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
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
        )}
        {(
          <button
            type="button"
            id="magic-link-btn"
            disabled={loading}
            onClick={handleMagicLink}
            className="card-panel press h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            style={{ color: 'var(--ink)', borderColor: 'var(--line-strong)' }}
          >
            <span>{L.magicLinkBtn}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setIsSignup((v) => !v);
            setConfirmPassword('');
            setErrorMsg(null);
            setInfoMsg(null);
          }}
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
              onClick={onContinueGuest}
              className="press mt-3 w-full h-11 rounded-2xl text-xs font-bold cursor-pointer"
              style={{ background: 'var(--soft)', border: '1px dashed var(--line-strong)', color: 'var(--ink)' }}
            >
              {L.guestDemo}
            </button>
            <WebCalloutCard text={L.webBannerText} btnLabel={L.webBannerBtn} onOpen={onOpenWebsite} compact />
          </div>
        </>
      )}
    </div>
  );
}

/** Friendly Sleeping Cat Auth Gate shown to Guests when tapping Lounge, Add Friend, or Upload Public Course */
export function AuthGateModal({
  lang,
  hasInvite,
  onSignIn,
  onClose,
}: {
  lang: LangKey;
  hasInvite?: boolean;
  onSignIn: () => void;
  onClose: () => void;
}) {
  const L = TXT[lang];
  return (
    <div id="auth-gate-modal" className="absolute inset-0 z-[70] flex items-center justify-center p-5">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute inset-0 bg-black/72 backdrop-blur-sm border-0 cursor-pointer"
      />
      <div
        role="dialog"
        aria-modal="true"
        className="card-panel anim-up relative z-10 w-full max-w-[340px] rounded-3xl p-5 text-center"
        style={{ borderColor: 'var(--line-strong)', boxShadow: '0 24px 64px rgba(0,0,0,0.65), 0 0 36px var(--halo)' }}
      >
        <StandaloneCatMascot mode="sleep" compact />
        <h2 className="font-ed text-xl font-bold mt-2 mb-0">{L.authGateTitle}</h2>
        <p className="text-xs mt-1.5 mb-0 leading-relaxed" style={{ color: 'var(--muted)' }}>
          {hasInvite ? L.authGateInvite : L.authGateSub}
        </p>
        <div className="flex flex-col gap-2 mt-4">
          <button
            type="button"
            id="auth-gate-cta"
            onClick={onSignIn}
            className="primary-btn w-full h-11 rounded-xl text-xs font-bold cursor-pointer"
          >
            {L.authGateCta}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="card-panel press w-full h-10 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--muted)' }}
          >
            {L.authGateLater}
          </button>
        </div>
      </div>
    </div>
  );
}
