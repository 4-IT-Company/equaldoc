import { NextResponse } from "next/server";
import { canReviewAndEdit } from "@/lib/rbac";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { draftNextImages } from "@/lib/supabase/image-drafts";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isValidUuid,
  resolveSupabaseCourseActor,
} from "@/lib/supabase/workspace-repo";

export const maxDuration = 140;

/**
 * POST /api/documents/drafts  { docId, retryFailed? }
 * Writes AI descriptions for the deck's next few pictures and reports the real progress.
 * The browser calls it again until `done` reaches `total`.
 */
export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Not available offline." }, { status: 400 });
  }
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    docId?: unknown;
    retryFailed?: unknown;
  } | null;
  const docId = String(body?.docId ?? "");
  const { data: doc } = isValidUuid(docId)
    ? await supabase
        .from("documents")
        .select("id, course_id")
        .eq("id", docId)
        .maybeSingle()
    : { data: null };
  if (!doc) {
    return NextResponse.json({ error: "This deck no longer exists." }, { status: 404 });
  }

  const actor = await resolveSupabaseCourseActor(user.id, String(doc.course_id), supabase);
  if (!actor?.isMember || !canReviewAndEdit(actor.role)) {
    return NextResponse.json(
      { error: "Only people who can review this deck can request descriptions." },
      { status: 403 }
    );
  }

  try {
    return NextResponse.json(
      await draftNextImages({ supabase, docId, retryFailed: body?.retryFailed === true })
    );
  } catch (err) {
    console.error(`image drafts failed for ${docId}:`, err);
    return NextResponse.json(
      { error: "Image descriptions are unavailable right now." },
      { status: 502 }
    );
  }
}
