import { NextResponse } from "next/server";
import { z } from "zod";
import { canReviewAndEdit } from "@/lib/rbac";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isValidUuid,
  resolveSupabaseCourseActor,
  resolveSupabaseUserGlobalRole,
} from "@/lib/supabase/workspace-repo";
import { normalizeWalkthrough } from "@/lib/walkthrough";
import { draftWalkthroughWithWorker } from "@/lib/worker-client";
import { resolveRequestFallbackRole } from "@/lib/server-db";

export const maxDuration = 60;

const RequestSchema = z.object({
  courseId: z.string().min(1),
  latex: z.string().min(1).max(2000),
  context: z.string().max(1500).optional(),
});

/** Asks the worker for draft steps. Nothing is saved; a reviewer edits and approves them. */
export async function POST(request: Request) {
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid draft request" }, { status: 400 });
  }
  const { courseId, latex, context } = parsed.data;

  // Each call spends AI quota, so only reviewers of this course may make it.
  if (isSupabaseServerConfigured()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    // Built-in sample courses (such as "calc-2") have no database row, so use the account's role.
    const actor = isValidUuid(courseId)
      ? await resolveSupabaseCourseActor(user.id, courseId, supabase)
      : { isMember: true, role: await resolveSupabaseUserGlobalRole(user.id, supabase) };
    if (!actor || !actor.isMember || !canReviewAndEdit(actor.role)) {
      return NextResponse.json({ error: "Only course reviewers can draft steps." }, { status: 403 });
    }
  } else if (!canReviewAndEdit(resolveRequestFallbackRole(request))) {
    return NextResponse.json({ error: "Only course reviewers can draft steps." }, { status: 403 });
  }

  try {
    const draft = await draftWalkthroughWithWorker({ latex, context_text: context });
    const walkthrough = normalizeWalkthrough({ steps: draft.steps, approvedBy: null });
    if (!walkthrough) {
      return NextResponse.json(
        { error: "No steps were drafted. Add them by hand." },
        { status: 502 }
      );
    }
    return NextResponse.json({ steps: walkthrough.steps });
  } catch {
    return NextResponse.json(
      { error: "AI drafting is unavailable right now. Add the steps by hand." },
      { status: 502 }
    );
  }
}
