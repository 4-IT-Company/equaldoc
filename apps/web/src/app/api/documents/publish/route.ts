import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PublishDocumentRequestSchema } from "@/lib/schemas";
import {
  resolveRequestFallbackRole,
  verifyAndPublishServerDocument,
} from "@/lib/server-db";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/**
 * POST /api/documents/publish
 * Authoritative Academic Integrity Gatekeeper (SSOT ADR-004):
 * Ignores untrusted client issue statuses and re-checks PostgreSQL
 * `issues` + `fixes` (via user-scoped RLS) or server JSON store before
 * publishing `accessible-v{N}.html` and bumping `accessible_outputs`.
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
    const parsed = PublishDocumentRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid publish payload", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const fallbackRole = resolveRequestFallbackRole(request);
    const result = await verifyAndPublishServerDocument({
      documentId: parsed.data.documentId,
      userId: authenticatedUserId,
      fallbackRole,
      client: userSupabase,
      includeWorkspaceState: true,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          published: false,
          source: "database_recheck",
          error: result.error || "Publish verification failed.",
          blockingIssueIds: result.blockingIssueIds ?? [],
        },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        published: true,
        source: "database_recheck",
        documentId: result.documentId,
        versionNumber: result.versionNumber ?? 1,
        publishedAt: result.publishedAt ?? new Date().toISOString(),
        state: result.state,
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
