'use client';

import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';

export function ServiceWorkerRegister() {
  useEffect(() => {
    // Native Capacitor APK already serves the static export locally from bundled assets
    if (Capacitor.isNativePlatform()) return;
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);
  return null;
}
