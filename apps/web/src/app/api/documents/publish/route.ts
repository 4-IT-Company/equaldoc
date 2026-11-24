import { NextResponse } from "next/server";
import { PublishDocumentRequestSchema } from "@/lib/schemas";
import { isFormulaIssue } from "@/types/database";

/**
 * POST /api/documents/publish
 * Academic Integrity Gatekeeper (SSOT ADR-004):
 * Blocks publishing if ANY mathematical equation issue is not individually
 * verified or failed deterministic Temml compilation.
 */
export async function POST(request: Request) {
  try {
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
            "Publish locked (ADR-004): every mathematical equation must pass Temml compilation and be individually verified by a human reviewer.",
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
