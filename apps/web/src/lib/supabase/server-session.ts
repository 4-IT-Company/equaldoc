import { cache } from "react";
import { DEMO_ACCOUNTS, getDemoAccountByRole, type DemoSession } from "@/lib/demo-auth";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CourseRole } from "@/types/database";

const VALID_ROLES = new Set<CourseRole>([
  "lecturer",
  "assistant",
  "volunteer",
  "student",
]);

function normalizeRole(value: unknown): CourseRole {
  if (typeof value === "string" && VALID_ROLES.has(value as CourseRole)) {
    return value as CourseRole;
  }
  return "student";
}

export interface ServerSessionLookupResult {
  authenticated: boolean;
  supabaseConfigured: boolean;
  session: DemoSession | null;
}

/**
 * Resolves the authoritative authenticated user session on the server from
 * Supabase Auth SSR cookies and the `public.users` profile table.
 * Shared by Server Components (to eliminate SSR role flash) and `GET /api/auth/session`.
 */
export const getServerSessionDetails = cache(loadServerSessionDetails);

async function loadServerSessionDetails(): Promise<ServerSessionLookupResult> {
  if (!isSupabaseServerConfigured()) {
    return { authenticated: false, supabaseConfigured: false, session: null };
  }

  const supabase = await createSupabaseServerClient();

  // Verify the access token locally (asymmetric JWT signing keys, JWKS cached
  // in-process) to learn the user id, then fetch the Auth user record and the
  // profile row in parallel instead of one after the other.
  const { data: claimsData } = await supabase.auth.getClaims();
  const claimedUserId =
    typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  if (!claimedUserId) {
    return { authenticated: false, supabaseConfigured: true, session: null };
  }

  const [
    {
      data: { user },
      error,
    },
    { data: profile },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("users")
      .select("id, email, full_name, created_at")
      .eq("id", claimedUserId)
      .maybeSingle(),
  ]);

  if (error || !user || user.id !== claimedUserId) {
    return { authenticated: false, supabaseConfigured: true, session: null };
  }

  const matchedDemo = DEMO_ACCOUNTS.find(
    (a) => a.email.toLowerCase() === (user.email ?? "").toLowerCase()
  );
  const metaRole = normalizeRole(
    matchedDemo?.role ?? user.user_metadata?.role ?? "student"
  );
  const template = getDemoAccountByRole(metaRole);

  const fullName =
    profile?.full_name ||
    (typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : "") ||
    matchedDemo?.fullName ||
    user.email?.split("@")[0] ||
    "Campus User";

  // Guarantee public.users row exists via user-scoped RLS (id = auth.uid())
  if (!profile) {
    await supabase.from("users").upsert(
      {
        id: user.id,
        email: user.email ?? "",
        full_name: fullName,
      },
      { onConflict: "id" }
    );
  }

  const stableTimestamp =
    profile?.created_at || user.created_at || "2026-01-01T00:00:00.000Z";

  const session: DemoSession = {
    user: {
      id: user.id,
      email: profile?.email || user.email || "",
      full_name: fullName,
      created_at: stableTimestamp,
    },
    role: metaRole,
    roleLabel: template.roleLabel,
    workspaceMode:
      metaRole === "volunteer"
        ? "private_accommodation"
        : "classroom_official",
    isSimulated: false,
    isDemoAccount: Boolean(matchedDemo),
    signedInAt: user.last_sign_in_at || stableTimestamp,
  };

  return { authenticated: true, supabaseConfigured: true, session };
}

/**
 * Convenience wrapper for App Router Server Components: safely returns `null`
 * if unauthenticated or if Supabase is running in offline JSON fallback mode.
 */
export async function getServerInitialSession(): Promise<DemoSession | null> {
  try {
    const res = await getServerSessionDetails();
    return res.authenticated ? res.session : null;
  } catch {
    return null;
  }
}
