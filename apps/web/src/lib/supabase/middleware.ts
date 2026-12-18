import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const FALLBACK_URL = "http://127.0.0.1:54321";
const FALLBACK_ANON_KEY = "demo-fallback-anon-key";

const PUBLIC_EXACT_ROUTES = new Set<string>([
  "/",
  "/login",
  "/courses/calc-2/read/bab-4-integral",
]);

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT_ROUTES.has(pathname)) return true;
  if (pathname.startsWith("/api/auth")) return true;
  if (pathname.startsWith("/api/documents/sample")) return true;
  if (pathname.startsWith("/api/math/validate")) return true;
  return false;
}

function isProtectedWorkspacePath(pathname: string): boolean {
  if (PUBLIC_EXACT_ROUTES.has(pathname)) return false;
  return pathname === "/courses" || pathname.startsWith("/courses/");
}

function isProtectedApiPath(pathname: string): boolean {
  if (isPublicPath(pathname)) return false;
  return (
    pathname.startsWith("/api/workspace") ||
    pathname.startsWith("/api/documents/inspect") ||
    pathname.startsWith("/api/documents/publish") ||
    pathname.startsWith("/api/documents/extract-chart")
  );
}

/**
 * Refreshes Supabase SSR auth session cookies on incoming requests and
 * enforces route-level authentication across `/courses/**` and protected APIs.
 * Wired via `src/proxy.ts` (Next.js 16).
 */
export async function updateSupabaseSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const { pathname, search } = request.nextUrl;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Skip live session enforcement only if Supabase env vars are missing
  if (!url || !key || key === "your-supabase-anon-key") {
    if (pathname === "/courses" || pathname.startsWith("/courses/")) {
      supabaseResponse.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(
    url || FALLBACK_URL,
    key || FALLBACK_ANON_KEY,
    {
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
    }
  );

  // getClaims() refreshes an expired session like getUser() did, but verifies the
  // access token locally against the cached JWKS (ES256 signing keys) instead of
  // a network round trip to Supabase Auth on every request. Pages and APIs still
  // load the full user server-side before reading or mutating data.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? claimsData.claims : null;

  if (!user && isProtectedApiPath(pathname)) {
    return NextResponse.json(
      { error: "Authentication required. Please sign in at /login." },
      { status: 401 }
    );
  }

  if (!user && isProtectedWorkspacePath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (
    user &&
    pathname === "/login" &&
    request.nextUrl.searchParams.get("switch") !== "1"
  ) {
    const coursesUrl = request.nextUrl.clone();
    coursesUrl.pathname = "/courses";
    coursesUrl.search = "";
    return NextResponse.redirect(coursesUrl);
  }

  if (pathname === "/courses" || pathname.startsWith("/courses/")) {
    supabaseResponse.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return supabaseResponse;
}
