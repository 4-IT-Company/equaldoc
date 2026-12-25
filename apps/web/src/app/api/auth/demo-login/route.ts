import { NextResponse } from "next/server";
import {
  getDemoAccountByRole,
  type DemoSession,
} from "@/lib/demo-auth";
import { isDemoAccountEmail } from "@/lib/rbac";
import {
  createSupabaseAdminClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CourseRole } from "@/types/database";

const VALID_ROLES = new Set<CourseRole>([
  "lecturer",
  "assistant",
  "volunteer",
  "student",
]);

/**
 * POST /api/auth/demo-login
 * Provisions/authenticates a real Supabase Auth user for the selected
 * EqualDoc demo persona (`TA`, `ULD`, `Reader`, `Lecturer`) so evaluators get
 * 1-click sign-in backed by genuine Supabase JWT cookies & `auth.uid()`.
 */
export async function POST(request: Request) {
  try {
    if (process.env.DEMO_LOGIN_ENABLED === "false") {
      return NextResponse.json(
        { error: "Demo login is disabled in this environment." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      role?: unknown;
    };
    const role: CourseRole =
      typeof body.role === "string" && VALID_ROLES.has(body.role as CourseRole)
        ? (body.role as CourseRole)
        : "assistant";
    const account = getDemoAccountByRole(role);

    if (!isSupabaseServerConfigured()) {
      const now = new Date().toISOString();
      const offlineSession: DemoSession = {
        user: {
          id: account.id,
          email: account.email,
          full_name: account.fullName,
          created_at: now,
        },
        role: account.role,
        roleLabel: account.roleLabel,
        workspaceMode: account.workspaceMode,
        isSimulated: true,
        isDemoAccount: true,
        signedInAt: now,
      };
      return NextResponse.json(
        { ok: true, mode: "offline_demo", session: offlineSession },
        { status: 200 }
      );
    }

    const admin = createSupabaseAdminClient();
    const supabase = await createSupabaseServerClient();

    // Anti-escalation guard: forbid personal accounts from switching into demo roles
    const {
      data: { user: activeUser },
    } = await supabase.auth.getUser();
    if (activeUser && !isDemoAccountEmail(activeUser.email)) {
      return NextResponse.json(
        {
          error:
            "Demo role switching is disabled for personal accounts. Sign out first to switch to a demo persona.",
        },
        { status: 403 }
      );
    }

    // 1. Try signing in directly first
    let signInRes = await supabase.auth.signInWithPassword({
      email: account.email,
      password: account.password,
    });

    // 2. Auto-provision this demo persona in Supabase auth.users if first run
    if (signInRes.error || !signInRes.data.user) {
      const { data: listData } = await admin.auth.admin.listUsers({
        page: 1,
        perPage: 200,
      });
      const existing = listData?.users.find(
        (u) => u.email?.toLowerCase() === account.email.toLowerCase()
      );

      if (existing) {
        await admin.auth.admin.updateUserById(existing.id, {
          password: account.password,
          email_confirm: true,
          user_metadata: {
            full_name: account.fullName,
            role: account.role,
          },
        });
      } else {
        await admin.auth.admin.createUser({
          email: account.email,
          password: account.password,
          email_confirm: true,
          user_metadata: {
            full_name: account.fullName,
            role: account.role,
          },
        });
      }

      signInRes = await supabase.auth.signInWithPassword({
        email: account.email,
        password: account.password,
      });
    }

    if (signInRes.error || !signInRes.data.user) {
      return NextResponse.json(
        {
          error:
            signInRes.error?.message ||
            "Could not sign into demo persona in Supabase Auth.",
        },
        { status: 500 }
      );
    }

    const authUser = signInRes.data.user;
    await admin.from("users").upsert(
      {
        id: authUser.id,
        email: authUser.email ?? account.email,
        full_name: account.fullName,
      },
      { onConflict: "id" }
    );

    // Ensure seeded MA1201 demo membership stays aligned to this demo persona's canonical role
    const { data: calcDemoCourses } = await admin
      .from("courses")
      .select("id")
      .eq("course_code", "MA1201");
    if (calcDemoCourses && calcDemoCourses.length > 0) {
      const demoCourseIds = calcDemoCourses.map((c) => String(c.id));
      await admin
        .from("course_members")
        .update({ role: account.role })
        .eq("user_id", authUser.id)
        .in("course_id", demoCourseIds);
    }

    const session: DemoSession = {
      user: {
        id: authUser.id,
        email: authUser.email ?? account.email,
        full_name: account.fullName,
        created_at: authUser.created_at || new Date().toISOString(),
      },
      role: account.role,
      roleLabel: account.roleLabel,
      workspaceMode: account.workspaceMode,
      isSimulated: false,
      isDemoAccount: true,
      signedInAt: new Date().toISOString(),
    };

    return NextResponse.json(
      { ok: true, mode: "supabase_auth", session },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Demo authentication failed.",
      },
      { status: 500 }
    );
  }
}
