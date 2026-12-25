import { Capacitor } from '@capacitor/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jmlywnencedbherpyayr.supabase.co';

export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  // Publishable (public) key fallback so bundled/CI builds without env vars
  // still reach the backend; row-level security is what protects the data.
  'sb_publishable_siWMqJZvScgjYzHNybKptQ_wxYAxr8B';

export const APP_VERSION = '1.1.1';
export const BUILD_NUMBER = 3;
export const SUPPORT_EMAIL = 'a7medmo2511@gmail.com';

export const FOCUZZZ_WEB_ORIGIN =
  process.env.NEXT_PUBLIC_FOCUZZZ_WEB_ORIGIN ||
  process.env.NEXT_PUBLIC_PATHLY_APP_ORIGIN ||
  'https://focuzzz-study.vercel.app';

export const NATIVE_CALLBACK = 'app.focuzzz.mobile://auth/callback';

export function authRedirect() {
  if (Capacitor.isNativePlatform()) return NATIVE_CALLBACK;
  return typeof window === 'undefined' ? FOCUZZZ_WEB_ORIGIN : window.location.origin + '/';
}

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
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
