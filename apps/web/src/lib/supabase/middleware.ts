import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const FALLBACK_URL = "http://127.0.0.1:54321";
const FALLBACK_ANON_KEY = "demo-fallback-anon-key";

/**
 * Refreshes Supabase SSR auth session cookies on incoming requests.
 * Wire this into `src/proxy.ts` (Next.js 16) when enabling P0-06 RBAC auth.
 */
export async function updateSupabaseSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Skip live session check when running in local demo fallback mode without Supabase creds
  if (!url || !key || key === "your-supabase-anon-key") {
    return supabaseResponse;
  }

  const supabase = createServerClient(url || FALLBACK_URL, key || FALLBACK_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  await supabase.auth.getUser();
  return supabaseResponse;
}
