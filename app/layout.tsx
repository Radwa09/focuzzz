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
      { url: '/logo.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/icon-192.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0A0A0B',
};

const THEME_INIT_SCRIPT = `(function(){try{var bg={obsidian:'#0A0A0B',cosmic:'#0B0914',cafe:'#161224',abyss:'#091124',lavender:'#F3EEFF'};var rawT=localStorage.getItem('fz_pwa_theme');var t=rawT?JSON.parse(rawT):'obsidian';if(!bg[t])t='obsidian';var rawL=localStorage.getItem('fz_pwa_lang');var l=rawL?JSON.parse(rawL):'en';if(l!=='ar'&&l!=='en')l='en';var d=document.documentElement;d.dataset.theme=t;d.style.backgroundColor=bg[t];d.lang=l;d.dir=l==='ar'?'rtl':'ltr';var s=document.createElement('style');s.id='fz-no-trans';s.textContent='*,*::before,*::after{transition:none!important}';document.head.appendChild(s);window.addEventListener('DOMContentLoaded',function(){if(document.body)document.body.style.backgroundColor=bg[t];requestAnimationFrame(function(){requestAnimationFrame(function(){var el=document.getElementById('fz-no-trans');if(el)el.remove();});});});}catch(e){document.documentElement.dataset.theme='obsidian';document.documentElement.style.backgroundColor='#0A0A0B';document.documentElement.lang='en';document.documentElement.dir='ltr';}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" data-theme="obsidian" style={{ backgroundColor: '#0A0A0B' }} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@500;600;700;800&family=Cairo:wght@400;500;600;700;800&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Fredoka:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body style={{ backgroundColor: '#0A0A0B' }} suppressHydrationWarning>
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
