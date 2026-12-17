import { Capacitor, registerPlugin } from '@capacitor/core';

export interface BlockableApp {
  packageName: string;
  label: string;
}

export interface FocusBlockerStatus {
  accessibilityEnabled: boolean;
  sessionActive: boolean;
  blockedPackages: string[];
}

interface FocusBlockerPlugin {
  getStatus(): Promise<FocusBlockerStatus>;
  openAccessibilitySettings(): Promise<void>;
  getInstalledApps(): Promise<{ apps: BlockableApp[] }>;
  setBlockedApps(options: { packages: string[] }): Promise<void>;
  setSessionActive(options: { active: boolean; endsAtMs: number }): Promise<void>;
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
