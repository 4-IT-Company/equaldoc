import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export const EQUADOC_STORAGE_BUCKET = "equadoc-slides";

let cachedAdminClient: SupabaseClient | null = null;

export function isSupabaseServerConfigured(): boolean {
  return Boolean(
    isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

/**
 * Server-only Supabase admin client (bypasses RLS for server API routes,
 * demo user auto-provisioning, and short-lived Signed URL generation).
 * Never import this file in Client Components.
 */
export function createSupabaseAdminClient(): SupabaseClient {
  if (cachedAdminClient) return cachedAdminClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment."
    );
  }

  cachedAdminClient = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return cachedAdminClient;
}

export interface SupabaseHealthStatus {
  configured: boolean;
  connected: boolean;
  host: string | null;
  bucketReady: boolean;
  error?: string;
}

export async function checkSupabaseHealth(): Promise<SupabaseHealthStatus> {
  if (!isSupabaseServerConfigured()) {
    return {
      configured: false,
      connected: false,
      host: null,
      bucketReady: false,
    };
  }

  let host: string | null = null;
  try {
    host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).host;
  } catch {
    host = null;
  }

  try {
    const admin = createSupabaseAdminClient();
    const [{ error: tableErr }, { data: bucketData, error: bucketErr }] =
      await Promise.all([
        admin.from("courses").select("id", { head: true, count: "exact" }),
        admin.storage.getBucket(EQUADOC_STORAGE_BUCKET),
      ]);

    if (tableErr) {
      return {
        configured: true,
        connected: false,
        host,
        bucketReady: false,
        error: tableErr.message,
      };
    }

    return {
      configured: true,
      connected: true,
      host,
      bucketReady: Boolean(bucketData && !bucketErr),
      error: bucketErr?.message,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      host,
      bucketReady: false,
      error: err instanceof Error ? err.message : "Supabase health check failed",
    };
  }
}
