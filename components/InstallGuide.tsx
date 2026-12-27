'use client';

import { Capacitor } from '@capacitor/core';
import { useEffect, useRef, useState } from 'react';
import { LangKey } from '@/types/focuzzz';

function installed() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function InstallGuide({ lang, inSettings = false }: { lang: LangKey; inSettings?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [arabic, setArabic] = useState(lang === 'ar');
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const [standalone, setStandalone] = useState(false);
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const params = new URLSearchParams(location.search);
    const isStandalone = installed();
    setStandalone(isStandalone);
    // Always share the clean install URL, never an invite, recovery token or OAuth code.
    setLink(location.origin + '/?install=1');
    if (!inSettings && params.get('install') === '1' && !isStandalone &&
        !params.has('code') && !params.has('invite') && !location.hash) {
      setArabic(params.get('lang') !== 'en');
      dialog.current?.showModal();
    }
  }, [inSettings]);

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Focuzzz', url: link });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch { setManual(true); }
  }
  const id = inSettings ? 'install-settings' : 'install-guide';
  return <>
    {inSettings && link && (
      <button type="button" id="open-install-guide" className="card-panel press mt-3 w-full min-h-11 rounded-xl text-sm font-semibold"
        style={{ color: 'var(--a2)' }} onClick={() => { setArabic(lang === 'ar'); dialog.current?.showModal(); }}>
        {standalone ? (lang === 'ar' ? 'شارك رابط التطبيق' : 'Share Focuzzz') :
          (lang === 'ar' ? 'تثبيت التطبيق ومشاركة الرابط' : 'Install or share Focuzzz')}
      </button>
    )}
    <dialog ref={dialog} id={id} aria-labelledby={id + '-title'} lang={arabic ? 'ar' : 'en'} dir={arabic ? 'rtl' : 'ltr'}
      className="install-guide" onClose={() => {
        if (!inSettings && location.search.includes('install=1')) {
          const url = new URL(location.href);
          url.searchParams.delete('install');
          history.replaceState(history.state, '', url);
        }
      }}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold" dir="ltr">
          <img src="/apple-touch-icon.png" alt="" width={44} height={44} className="rounded-xl"/> Focuzzz
        </div>
        <button type="button" className="card-panel min-h-11 rounded-full px-4 text-xs font-semibold"
          style={{ color: 'var(--ink)' }} onClick={() => setArabic(!arabic)}>{arabic ? 'English' : 'عربي'}</button>
      </div>
      <h1 id={id + '-title'} className="font-bold text-xl mt-5 mb-3">
        {arabic ? 'تثبيت التطبيق على الآيفون والآيباد' : 'Install on iPhone or iPad'}
      </h1>
      <ol className="flex flex-col gap-3 text-sm leading-relaxed list-none p-0 mb-5">
        {(arabic ? [
          <>افتح الرابط في <b dir="ltr">Safari</b> واضغط على زر المشاركة <ShareIcon />.</>,
          <>اختار <b>إضافة إلى الشاشة الرئيسية</b>. لو مش ظاهر، اضغط على «المزيد».</>,
          <>فعّل <b>فتح كتطبيق ويب</b> لو الخيار موجود، واضغط «إضافة».</>,
        ] : [
          <>Open this link in <b>Safari</b> and tap Share <ShareIcon />.</>,
          <>Choose <b>Add to Home Screen</b>. Tap More if the option is hidden.</>,
          <>Enable <b>Open as Web App</b> if shown, then tap Add.</>,
        ]).map((step,index) => <li key={index} className="flex items-start gap-3">
          <span className="grid place-items-center rounded-full w-7 h-7 shrink-0 font-bold"
            style={{ background: 'var(--soft)', color: 'var(--a2)' }}>{index+1}</span>
          <span>{step}</span>
        </li>)}
      </ol>
      <button type="button" className="primary-btn w-full rounded-2xl font-bold min-h-12"
        onClick={() => dialog.current?.close()}>{arabic ? 'افتح التطبيق دلوقتي' : 'Open Focuzzz now'}</button>
      <button type="button" onClick={share} className="w-full min-h-11 mt-1 font-semibold text-sm bg-transparent border-0" style={{color:'var(--a2)'}}>
        <ShareIcon /> {copied ? (arabic ? 'اتنسخ الرابط' : 'Link copied') : (arabic ? 'شارك رابط التثبيت' : 'Share install link')}
      </button>
      {manual && <input readOnly dir="ltr" className="w-full" value={link} onFocus={e=>e.target.select()} aria-label="Focuzzz URL"/>}
    </dialog>
  </>;
}

function ShareIcon() {
  return <svg aria-hidden="true" className="inline-block align-middle" width="19" height="19" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 15V2m-4 4 4-4 4 4M7 10H4v12h16V10h-3"/>
  </svg>;
}
