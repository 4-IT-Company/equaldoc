import { NextResponse } from "next/server";
import { MathValidateRequestSchema } from "@/lib/schemas";
import { compileLatexToMathML } from "@/lib/temml";
import { canReviewAndEdit } from "@/lib/rbac";
import { resolveRequestFallbackRole } from "@/lib/server-db";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { retryFormulaWithWorker } from "@/lib/worker-client";

export const maxDuration = 60;

/**
 * POST /api/math/validate
 * Node.js deterministic Temml validation layer (SSOT ADR-002).
 * Validates LaTeX syntax and serializes W3C Presentation MathML with
 * `<annotation encoding="application/x-tex">`.
 *
 * When `allowRetry: true` is passed and Attempt 1 fails, automatically invokes
 * Python FastAPI `POST /worker/retry-formula` (max 1x) and re-compiles. The
 * retry calls the Vision LLM, so it needs a signed-in user (or, in offline
 * mode, a reviewing demo role); compile-only checks stay open.
 */
async function canRequestVisionRetry(request: Request): Promise<boolean> {
  if (isSupabaseServerConfigured()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  }
  return canReviewAndEdit(resolveRequestFallbackRole(request));
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const parsed = MathValidateRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          valid: false,
          mathml: null,
          error: "Invalid request payload",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const attempt1 = compileLatexToMathML(parsed.data.latex, {
      displayMode: parsed.data.displayMode,
      annotate: parsed.data.annotate,
    });

    if (attempt1.valid) {
      return NextResponse.json(
        {
          ...attempt1,
          retried: false,
          needsManualEdit: false,
        },
        { status: 200 }
      );
    }

    const allowRetry = body.allowRetry === true;
    if (allowRetry && !(await canRequestVisionRetry(request))) {
      return NextResponse.json(
        {
          ...attempt1,
          retried: false,
          needsManualEdit: true,
          error: "Authentication required for AI formula correction",
        },
        { status: 401 }
      );
    }
    if (allowRetry) {
      try {
        const retryRes = await retryFormulaWithWorker({
          issue_id:
            typeof body.issueId === "string" ? body.issueId : undefined,
          crop_image_base64:
            typeof body.cropImageBase64 === "string"
              ? body.cropImageBase64
              : undefined,
          failed_latex: parsed.data.latex,
          temml_error: attempt1.error ?? "Temml compilation failed",
          context_text:
            typeof body.contextText === "string" ? body.contextText : undefined,
        });

        const attempt2 = compileLatexToMathML(retryRes.corrected_latex, {
          displayMode: parsed.data.displayMode,
          annotate: parsed.data.annotate,
        });

        return NextResponse.json(
          {
            ...attempt2,
            retried: true,
            retryNote: retryRes.note,
            retryProvider: retryRes.provider,
            needsManualEdit: !attempt2.valid || retryRes.needs_manual_edit,
          },
          { status: attempt2.valid ? 200 : 422 }
        );
      } catch {
        // Fall through to Attempt 1 error if worker unreachable
      }
    }

    return NextResponse.json(
      {
        ...attempt1,
        retried: false,
        needsManualEdit: true,
      },
      { status: 422 }
    );
  } catch {
    return NextResponse.json(
      { valid: false, mathml: null, error: "Malformed JSON request body" },
      { status: 400 }
    );
  }
}
