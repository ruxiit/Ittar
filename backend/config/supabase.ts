import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import config from './index.js';

const { url, anonKey, serviceRoleKey } = config.supabase;

/**
 * Checks whether valid Supabase credentials have been set in config/index.ts.
 */
export function isSupabaseConfigured(): boolean {
  return (
    Boolean(url) &&
    !url.includes('YOUR_PROJECT_ID') &&
    Boolean(anonKey) &&
    !anonKey.includes('YOUR_SUPABASE_ANON_KEY')
  );
}

/**
 * Public Supabase client using the anon key.
 * Returns null until valid credentials are placed in config/index.ts.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(url, anonKey)
  : null;

/**
 * Admin Supabase client using the service role key (server-side only).
 * Returns null until valid credentials are placed in config/index.ts.
 */
export const supabaseAdmin: SupabaseClient | null =
  isSupabaseConfigured() &&
  Boolean(serviceRoleKey) &&
  !serviceRoleKey.includes('YOUR_SUPABASE_SERVICE_ROLE_KEY')
    ? createClient(url, serviceRoleKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })
    : null;
