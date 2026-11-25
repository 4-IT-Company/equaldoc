import { NextResponse } from "next/server";
import { PublishDocumentRequestSchema } from "@/lib/schemas";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isFormulaIssue } from "@/types/database";

/**
 * POST /api/documents/publish
 * Academic Integrity Gatekeeper (SSOT ADR-004):
 * Blocks publishing if ANY mathematical equation issue is not individually
 * verified or failed deterministic Temml compilation.
 */
export async function POST(request: Request) {
  try {
    if (isSupabaseServerConfigured()) {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return NextResponse.json(
          { error: "Authentication required" },
          { status: 401 }
        );
      }
    }

    const body: unknown = await request.json();
    const parsed = PublishDocumentRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid publish payload", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const unverifiedFormulas = parsed.data.issues.filter(
      (item) =>
        isFormulaIssue(item.issue_type) &&
        (item.status !== "verified" || item.temml_compile_passed === false)
    );

    if (unverifiedFormulas.length > 0) {
      return NextResponse.json(
        {
          published: false,
          error:
            "Publish locked: Every mathematical equation must pass validation and be individually verified by a reviewer first.",
          blockingIssueIds: unverifiedFormulas.map((item) => item.id),
        },
        { status: 422 }
      );
    }

    return NextResponse.json(
      {
        published: true,
        documentId: parsed.data.documentId,
        publishedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body" },
      { status: 400 }
    );
  }
}
