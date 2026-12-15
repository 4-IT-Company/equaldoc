import { NextResponse } from "next/server";
import {
  DEMO_ACCOUNTS,
  getDemoAccountByRole,
  type DemoSession,
} from "@/lib/demo-auth";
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

export async function GET() {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { authenticated: false, supabaseConfigured: false, session: null },
      { status: 200 }
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json(
        { authenticated: false, supabaseConfigured: true, session: null },
        { status: 200 }
      );
    }

    const { data: profile } = await supabase
      .from("users")
      .select("id, email, full_name, created_at")
      .eq("id", user.id)
      .maybeSingle();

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

    const session: DemoSession = {
      user: {
        id: user.id,
        email: profile?.email || user.email || "",
        full_name: fullName,
        created_at:
          profile?.created_at || user.created_at || new Date().toISOString(),
      },
      role: metaRole,
      roleLabel: template.roleLabel,
      workspaceMode:
        metaRole === "volunteer"
          ? "private_accommodation"
          : "classroom_official",
      isSimulated: false,
      isDemoAccount: Boolean(matchedDemo),
      signedInAt: new Date().toISOString(),
    };

    return NextResponse.json(
      { authenticated: true, supabaseConfigured: true, session },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        authenticated: false,
        supabaseConfigured: true,
        session: null,
        error: err instanceof Error ? err.message : "Failed to read session",
      },
      { status: 500 }
    );
  }
}
