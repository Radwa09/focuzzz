import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jmlywnencedbherpyayr.supabase.co';

export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  // Publishable (public) key fallback so bundled/CI builds without env vars
  // still reach the backend; row-level security is what protects the data.
  'sb_publishable_siWMqJZvScgjYzHNybKptQ_wxYAxr8B';

export const PATHLY_APP_ORIGIN =
  process.env.NEXT_PUBLIC_FOCUZZZ_STUDY_ORIGIN || 'https://focuzzz-study.vercel.app';

export const ADMIN_EMAIL = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'aliradwa999@gmail.com')
  .trim()
  .toLowerCase();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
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
