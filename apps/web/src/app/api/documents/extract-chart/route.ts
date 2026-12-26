import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { canReviewAndEdit } from "@/lib/rbac";
import {
  getServerCourseContextForDocument,
  resolveRequestFallbackRole,
} from "@/lib/server-db";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isValidUuid,
  resolveSupabaseCourseActor,
} from "@/lib/supabase/workspace-repo";
import {
  extractChartWithWorker,
  WorkerHttpError,
} from "@/lib/worker-client";
import type { ChartTableData } from "@/types/database";

export const maxDuration = 60;

const ExtractChartRequestSchema = z.object({
  documentId: z.string().min(1),
  courseId: z.string().optional(),
  slideIndex: z.number().int().min(1).max(1000),
  caption: z.string().max(300).optional(),
  contextText: z.string().max(1500).optional(),
  cropImageBase64: z.string().max(8_000_000).nullable().optional(),
});

function decodeBase64Image(dataUri: string): { blob: Blob; ext: string } | null {
  if (!dataUri.startsWith("data:image/")) return null;
  const commaIdx = dataUri.indexOf(",");
  if (commaIdx === -1) return null;
  const header = dataUri.slice(5, commaIdx);
  const mime = header.split(";")[0] || "image/png";
  const b64 = dataUri.slice(commaIdx + 1);
  if (!b64) return null;
  const bytes = Buffer.from(b64, "base64");
  if (bytes.byteLength === 0) return null;
  const ext = mime.includes("jpeg") || mime.includes("jpg") ? "jpg" : "png";
  return { blob: new Blob([bytes], { type: mime }), ext };
}

function isTrustedSupabaseStorageUrl(candidate: string): boolean {
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) return false;
  try {
    const parsed = new URL(candidate);
    const supabaseOrigin = new URL(configuredUrl).origin;
    return (
      parsed.protocol === "https:" &&
      parsed.origin === supabaseOrigin &&
      parsed.pathname.startsWith("/storage/v1/")
    );
  } catch {
    return false;
  }
}

function buildStarterTemplate(caption?: string): ChartTableData {
  const cleanCaption =
    caption?.trim() || "Structured Data Table (Edit Series Values)";
  return {
    caption: cleanCaption,
    headers: ["Category", "Value"],
    rows: [
      ["Group A", "0"],
      ["Group B", "0"],
    ],
  };
}

/**
 * POST /api/documents/extract-chart (SSOT P1-01)
 * Forwards chart crop image to FastAPI `/worker/extract-chart` when available.
 * If the worker is currently in `stub_p1_01`, offline, or a native PPTX
 * `<c:chart>` has no bitmap crop, returns a clean editable starter template so
 * reviewers can author & verify WCAG 1.3.1 semantic tables immediately.
 */
export async function POST(request: Request) {
  try {
    let authenticatedUserId: string | null = null;
    let userSupabase: SupabaseClient | undefined;

    if (isSupabaseServerConfigured()) {
      userSupabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await userSupabase.auth.getUser();
      if (!user) {
        return NextResponse.json(
          { error: "Authentication required" },
          { status: 401 }
        );
      }
      authenticatedUserId = user.id;
    }

    const body: unknown = await request.json();
    const parsed = ExtractChartRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid chart extraction request", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const {
      documentId,
      courseId,
      slideIndex,
      caption,
      contextText,
      cropImageBase64,
    } = parsed.data;

    // Role & membership authorization
    if (isSupabaseServerConfigured() && authenticatedUserId) {
      let targetCourseId = courseId && isValidUuid(courseId) ? courseId : null;
      if (!targetCourseId && isValidUuid(documentId) && userSupabase) {
        const { data: docRow } = await userSupabase
          .from("documents")
          .select("course_id")
          .eq("id", documentId)
          .maybeSingle();
        if (docRow?.course_id) targetCourseId = String(docRow.course_id);
      }
      if (targetCourseId) {
        const actor = await resolveSupabaseCourseActor(
          authenticatedUserId,
          targetCourseId,
          userSupabase
        );
        if (!actor || !actor.isMember || !canReviewAndEdit(actor.role)) {
          return NextResponse.json(
            {
              error:
                "Only Lecturers, Teaching Assistants, and Volunteers can extract or edit chart tables.",
            },
            { status: 403 }
          );
        }
      }
    } else {
      const fallbackRole = resolveRequestFallbackRole(request);
      if (!canReviewAndEdit(fallbackRole)) {
        return NextResponse.json(
          {
            error:
              "Only Lecturers, Teaching Assistants, and Volunteers can extract or edit chart tables.",
          },
          { status: 403 }
        );
      }
      await getServerCourseContextForDocument(documentId);
    }

    // Resolve image blob cleanly (rejecting arbitrary external URLs to prevent SSRF)
    let imageBlob: Blob | null = null;
    let fileName = `slide-${slideIndex}-chart.png`;

    if (typeof cropImageBase64 === "string" && cropImageBase64.trim().length > 0) {
      const trimmed = cropImageBase64.trim();
      if (trimmed.startsWith("data:image/")) {
        const decoded = decodeBase64Image(trimmed);
        if (!decoded) {
          return NextResponse.json(
            { error: "Malformed chart data URI." },
            { status: 400 }
          );
        }
        imageBlob = decoded.blob;
        fileName = `slide-${slideIndex}-chart.${decoded.ext}`;
      } else if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        if (!isTrustedSupabaseStorageUrl(trimmed)) {
          return NextResponse.json(
            { error: "Untrusted chart image origin." },
            { status: 400 }
          );
        }
        const imgRes = await fetch(trimmed, { cache: "no-store" });
        if (imgRes.ok) {
          imageBlob = await imgRes.blob();
        }
      } else {
        return NextResponse.json(
          { error: "Unsupported chart image payload." },
          { status: 400 }
        );
      }
    }

    if (imageBlob) {
      try {
        const workerRes = await extractChartWithWorker({
          documentId,
          slideIndex,
          chartImageBlob: imageBlob,
          fileName,
          contextText: contextText ?? caption,
        });

        if (
          workerRes.status !== "stub_p1_01" &&
          Array.isArray(workerRes.headers) &&
          workerRes.headers.length > 0 &&
          Array.isArray(workerRes.rows) &&
          workerRes.rows.length > 0
        ) {
          return NextResponse.json(
            {
              ok: true,
              mode: "live_worker",
              status: workerRes.status,
              note: workerRes.note ?? null,
              confidence: workerRes.confidence ?? null,
              chartType: workerRes.chart_type ?? "other",
              provider: workerRes.provider ?? "gemini",
              cacheHit: Boolean(workerRes.cache_hit),
              table: {
                caption:
                  workerRes.caption || caption || `Slide ${slideIndex} Chart Data`,
                headers: workerRes.headers.map((h) => String(h)),
                rows: workerRes.rows.map((r) => r.map((cell) => String(cell))),
              },
            },
            { status: 200 }
          );
        }

        return NextResponse.json(
          {
            ok: true,
            mode: "manual_template",
            status: workerRes.status,
            note: workerRes.note ?? null,
            notice:
              workerRes.status === "stub_p1_01"
                ? "Worker returned stub template (stub_p1_01). Enter the chart's headers and cell values below."
                : "Chart extractor returned no tabular rows. Enter the chart's headers and cell values below.",
            table: buildStarterTemplate(caption),
          },
          { status: 200 }
        );
      } catch (err) {
        if (err instanceof WorkerHttpError) {
          const isQuota =
            err.reasonCode === "quota_exceeded" || err.status === 429;
          return NextResponse.json(
            {
              ok: true,
              mode: "manual_template",
              status: isQuota ? "vision_quota_exceeded" : "worker_error",
              note: err.reasonCode,
              notice: isQuota
                ? "Vision AI quota temporarily reached — starter table ready for manual data entry."
                : `Chart extractor returned ${err.reasonCode} — starter table ready for manual data entry.`,
              table: buildStarterTemplate(caption),
            },
            { status: 200 }
          );
        }
        return NextResponse.json(
          {
            ok: true,
            mode: "manual_template",
            status: "worker_unavailable",
            notice:
              "The chart could not be read automatically. Fill in the starter table by hand.",
            table: buildStarterTemplate(caption),
          },
          { status: 200 }
        );
      }
    }

    // Native PPTX <c:chart> XML or diagram without raster bitmap crop
    return NextResponse.json(
      {
        ok: true,
        mode: "manual_template",
        status: "no_bitmap_crop",
        notice:
          "Starter semantic table created from slide metadata. Fill in exact chart categories and values below.",
        table: buildStarterTemplate(caption),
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
