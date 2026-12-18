import type { Metadata, Viewport } from 'next';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import './globals.css';

export const metadata: Metadata = {
  title: 'Focuzzz — Cozy Social Study Sanctuary',
  description:
    'Study together in live cozy rooms, track your count-up focus sessions, and watch Arabic YouTube courses with Focuzzz.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Focuzzz',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0A0A0B',
};

const THEME_INIT_SCRIPT = `(function(){try{var bg={obsidian:'#0A0A0B',amoled:'#000000',cosmic:'#0B0914',cafe:'#161224',abyss:'#091124',espresso:'#120D0A',slate:'#0F172A',crimson:'#130A10',lavender:'#F3EEFF'};var rawT=localStorage.getItem('fz_pwa_theme');var t=rawT?JSON.parse(rawT):'obsidian';if(!bg[t])t='obsidian';var rawL=localStorage.getItem('fz_pwa_lang');var l=rawL?JSON.parse(rawL):'en';if(l!=='ar'&&l!=='en')l='en';var d=document.documentElement;d.dataset.theme=t;d.style.backgroundColor=bg[t];d.lang=l;d.dir=l==='ar'?'rtl':'ltr';var s=document.createElement('style');s.id='fz-no-trans';s.textContent='*,*::before,*::after{transition:none!important}';document.head.appendChild(s);window.addEventListener('DOMContentLoaded',function(){if(document.body)document.body.style.backgroundColor=bg[t];requestAnimationFrame(function(){requestAnimationFrame(function(){var el=document.getElementById('fz-no-trans');if(el)el.remove();});});});}catch(e){document.documentElement.dataset.theme='obsidian';document.documentElement.style.backgroundColor='#0A0A0B';document.documentElement.lang='en';document.documentElement.dir='ltr';}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" data-theme="obsidian" style={{ backgroundColor: '#0A0A0B' }} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body style={{ backgroundColor: '#0A0A0B' }} suppressHydrationWarning>
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
