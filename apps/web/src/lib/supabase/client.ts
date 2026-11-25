import { createBrowserClient } from "@supabase/ssr";

const FALLBACK_URL = "http://127.0.0.1:54321";
const FALLBACK_ANON_KEY = "demo-fallback-anon-key";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url && key && key !== "your-supabase-anon-key");
}

/**
 * Browser-side Supabase client for Client Components (Auth, Realtime, Storage).
 */
export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || FALLBACK_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || FALLBACK_ANON_KEY
  );
}
