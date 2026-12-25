import { Capacitor, registerPlugin } from '@capacitor/core';

export interface BlockableApp {
  packageName: string;
  label: string;
}

export interface FocusBlockerStatus {
  usageAccessEnabled?: boolean;
  overlayEnabled?: boolean;
  accessibilityEnabled: boolean;
  blockerReady?: boolean;
  sessionActive: boolean;
  blockedPackages: string[];
  blockAll: boolean;
}

interface FocusBlockerPlugin {
  getStatus(): Promise<FocusBlockerStatus>;
  openUsageAccessSettings(): Promise<void>;
  openOverlaySettings(): Promise<void>;
  openAppInfoSettings(): Promise<void>;
  openAccessibilitySettings(): Promise<void>;
  getInstalledApps(): Promise<{ apps: BlockableApp[] }>;
  setBlockedApps(options: { packages: string[] }): Promise<void>;
  setBlockAll(options: { blockAll: boolean }): Promise<void>;
  setLang(options: { lang: 'ar' | 'en' }): Promise<void>;
  setSessionActive(options: { active: boolean; endsAtMs: number }): Promise<void>;
  showTimerNotification(options: {
    title: string;
    body: string;
    baseMs: number;
    countDown: boolean;
    accent: string;
    subtitle: string;
    publicBody: string;
  }): Promise<void>;
  hideTimerNotification(): Promise<void>;
}

const FocusBlocker = registerPlugin<FocusBlockerPlugin>('FocusBlocker');

/** True only inside the Android app, where real app blocking is possible. */
export function isFocusBlockerAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getFocusBlockerStatus(): Promise<FocusBlockerStatus | null> {
  if (!isFocusBlockerAvailable()) return null;
  try {
    return await FocusBlocker.getStatus();
  } catch {
    return null;
  }
}

export async function openUsageAccessSettings(): Promise<void> {
  if (!isFocusBlockerAvailable()) return;
  try {
    await FocusBlocker.openUsageAccessSettings();
  } catch {
    // ignore
  }
}

export async function openOverlaySettings(): Promise<void> {
  if (!isFocusBlockerAvailable()) return;
  try {
    await FocusBlocker.openOverlaySettings();
  } catch {
    // ignore
  }
}

export async function openAppInfoSettings(): Promise<void> {
  if (!isFocusBlockerAvailable()) return;
  try {
    await FocusBlocker.openAppInfoSettings();
  } catch {
    // ignore
  }
}

export async function openFocusBlockerSettings(): Promise<void> {
  if (!isFocusBlockerAvailable()) return;
  try {
    await FocusBlocker.openAccessibilitySettings();
  } catch {
    // Settings could not be opened; the UI keeps showing the enable step.
  }
}

export async function listBlockableApps(): Promise<BlockableApp[]> {
  if (!isFocusBlockerAvailable()) return [];
  try {
    const { apps } = await FocusBlocker.getInstalledApps();
    return apps;
  } catch {
    return [];
  }
}

export async function saveBlockedApps(packages: string[]): Promise<void> {
  if (!isFocusBlockerAvailable()) return;
  try {
    await FocusBlocker.setBlockedApps({ packages });
  } catch {
    // Native side unavailable; selection is retried next time it changes.
  }
}

/**
 * Tells Android whether a focus session is running right now.
 * Blocking only happens while this is true (and Strict Focus Lock is on).
 */
export async function syncFocusBlockerSession(active: boolean, endsAtMs = 0): Promise<void> {
  if (!isFocusBlockerAvailable()) return;
  try {
    await FocusBlocker.setSessionActive({ active, endsAtMs });
  } catch {
    // Older APK without the plugin: blocking simply stays off.
  }
}

/** Live chronometer timer notification (Android only). Returns false on older APKs. */
export async function showNativeTimerNotification(options: {
  title: string;
  body: string;
  baseMs: number;
  countDown: boolean;
  accent: string;
  subtitle: string;
  publicBody: string;
}): Promise<boolean> {
  if (!isFocusBlockerAvailable()) return false;
  try {
    await FocusBlocker.showTimerNotification(options);
    return true;
  } catch {
    return false;
  }
}

export async function hideNativeTimerNotification(): Promise<void> {
  if (!isFocusBlockerAvailable()) return;
  try {
    await FocusBlocker.hideTimerNotification();
  } catch {
    // Older APK without the method.
  }
}

/** Block-everything mode: every app except Focuzzz, home, and phone. */
export async function saveBlockAll(blockAll: boolean): Promise<void> {
  if (!isFocusBlockerAvailable()) return;
  try {
    await FocusBlocker.setBlockAll({ blockAll });
  } catch {
    // Older APK without the method.
  }
}

/** Syncs the active UI language ('ar' | 'en') to Android native BlockActivity. */
export async function syncFocusBlockerLang(lang: 'ar' | 'en'): Promise<void> {
  if (!isFocusBlockerAvailable()) return;
  try {
    await FocusBlocker.setLang({ lang });
  } catch {
    // Older APK without the method.
  }
}
