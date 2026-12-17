import { NextResponse } from "next/server";
import { canUploadDocument } from "@/lib/rbac";
import {
  EQUADOC_STORAGE_BUCKET,
  isSupabaseServerConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isValidUuid,
  normalizeUuidOrNew,
  resolveSupabaseCourseActor,
} from "@/lib/supabase/workspace-repo";

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/**
 * POST /api/documents/upload-url
 * Mints a short-lived Supabase Storage signed upload URL (`equadoc-slides`) so
 * large lecture decks (up to 50 MB) bypass Vercel's 4.5 MB serverless body cap.
 * Returns `{ mode: "offline_multipart" }` when Supabase is not configured.
 */
export async function POST(request: Request) {
  try {
    if (!isSupabaseServerConfigured()) {
      return NextResponse.json(
        { mode: "offline_multipart" },
        { status: 200 }
      );
    }

    const userSupabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await userSupabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      courseId?: unknown;
      documentId?: unknown;
      fileName?: unknown;
      fileSize?: unknown;
    } | null;

    const courseId = String(body?.courseId ?? "").trim();
    const fileName = String(body?.fileName ?? "").trim();
    const fileSize = Number(body?.fileSize ?? 0);

    if (!isValidUuid(courseId)) {
      return NextResponse.json(
        { error: "Valid Supabase course UUID is required for direct upload." },
        { status: 400 }
      );
    }

    const lowerName = fileName.toLowerCase();
    if (!lowerName.endsWith(".pptx") && !lowerName.endsWith(".pdf")) {
      return NextResponse.json(
        { error: "Only .pptx or .pdf files are supported." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 50 MB." },
        { status: 400 }
      );
    }

    const actor = await resolveSupabaseCourseActor(
      user.id,
      courseId,
      userSupabase
    );
    if (!actor || !actor.isMember) {
      return NextResponse.json(
        { error: "You are not a member of the target course." },
        { status: 403 }
      );
    }
    if (!canUploadDocument(actor.role, actor.workspaceMode)) {
      return NextResponse.json(
        {
          error:
            "Upload denied: Volunteers and Readers can only upload lecture decks inside Private Study workspaces.",
        },
        { status: 403 }
      );
    }

    const documentId = normalizeUuidOrNew(
      typeof body?.documentId === "string" ? body.documentId : undefined
    );
    const baseName = fileName.split(/[\\/]/).pop() || "lecture_deck.pptx";
    const safeFileName =
      baseName.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "") ||
      "lecture_deck.pptx";
    const storagePath = `${courseId}/${documentId}/${safeFileName}`;

    const { data, error } = await userSupabase.storage
      .from(EQUADOC_STORAGE_BUCKET)
      .createSignedUploadUrl(storagePath, { upsert: true });

    if (error || !data?.signedUrl || !data?.token) {
      return NextResponse.json(
        {
          error:
            error?.message ||
            "Failed to create signed upload URL in Supabase Storage.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        mode: "supabase_signed_upload",
        documentId,
        storagePath: data.path || storagePath,
        signedUrl: data.signedUrl,
        token: data.token,
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to initialize direct upload.",
      },
      { status: 500 }
    );
  }
}
