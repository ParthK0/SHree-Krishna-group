import { createClient, SupabaseClient } from '@supabase/supabase-js';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;

const supabaseUrl = env?.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = env?.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const API_BASE_URL = env?.VITE_API_URL?.trim().replace(/\/$/, '') || '';

export const isSupabaseEnabled = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseEnabled
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
