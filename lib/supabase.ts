import { Capacitor, registerPlugin } from '@capacitor/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jmlywnencedbherpyayr.supabase.co';

export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  // Publishable (public) key fallback so bundled/CI builds without env vars
  // still reach the backend; row-level security is what protects the data.
  'sb_publishable_siWMqJZvScgjYzHNybKptQ_wxYAxr8B';

export const APP_VERSION = '1.1.4';
export const BUILD_NUMBER = 6;
export const SUPPORT_EMAIL = 'a7medmo2511@gmail.com';

export const FOCUZZZ_WEB_ORIGIN =
  process.env.NEXT_PUBLIC_FOCUZZZ_WEB_ORIGIN ||
  process.env.NEXT_PUBLIC_PATHLY_APP_ORIGIN ||
  'https://focuzzz-study.vercel.app';

export const NATIVE_CALLBACK = 'app.focuzzz.mobile://auth/callback';

export const AuthBrowser = registerPlugin<{ open(options: { url: string }): Promise<void> }>('AuthBrowser');

// A disconnected device must never wait indefinitely for a session or sign-up request.
export async function fetchWithDeadline(input: RequestInfo | URL, init?: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const cancel = () => controller.abort();
  const signal = init?.signal;
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

export function authRedirect() {
  if (Capacitor.isNativePlatform()) return NATIVE_CALLBACK;
  return typeof window === 'undefined' ? FOCUZZZ_WEB_ORIGIN : window.location.origin + '/';
}

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

// This id only selects local data. It cannot authorize a cloud operation.
const authKey = 'sb-' + new URL(SUPABASE_URL).hostname.split('.')[0] + '-auth-token';
export function cachedAccountId(): string | null {
  try {
    const id = JSON.parse(localStorage.getItem(authKey) || 'null')?.user?.id;
    return typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  } catch { return null; }
}

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      global: { fetch: fetchWithDeadline },
      auth: {
        storageKey: authKey,
        persistSession: true,
        autoRefreshToken: true,
        flowType: 'pkce',
        detectSessionInUrl: !Capacitor.isNativePlatform(),
      },
      realtime: {
        params: {
          eventsPerSecond: 4,
        },
      },
    });
  }
  return client;
}
