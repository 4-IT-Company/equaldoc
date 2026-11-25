import { NextResponse } from "next/server";
import {
  applyServerWorkspaceMutation,
  getServerWorkspaceSnapshot,
  type ServerWorkspaceMutation,
} from "@/lib/server-db";
import {
  checkSupabaseHealth,
  isSupabaseServerConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkWorkerHealth } from "@/lib/worker-client";

async function resolveAuthenticatedUserId(): Promise<string | null> {
  if (!isSupabaseServerConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/**
 * GET /api/workspace
 * Returns the live authenticated workspace state from Supabase PostgreSQL +
 * Private Storage Signed URLs (or atomic JSON fallback), plus FastAPI Worker
 * and Supabase database health status.
 */
export async function GET() {
  const supabaseConfigured = isSupabaseServerConfigured();
  const userId = await resolveAuthenticatedUserId();

  if (supabaseConfigured && !userId) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const [state, workerHealth, databaseHealth] = await Promise.all([
    getServerWorkspaceSnapshot(userId),
    checkWorkerHealth(),
    checkSupabaseHealth(),
  ]);

  return NextResponse.json(
    {
      state,
      workerHealth,
      databaseHealth,
    },
    { status: 200 }
  );
}

/**
 * POST /api/workspace
 * Persists a workspace mutation directly to Supabase PostgreSQL / Storage
 * (scoped to the authenticated user) or local atomic JSON fallback.
 */
export async function POST(request: Request) {
  try {
    const supabaseConfigured = isSupabaseServerConfigured();
    const userId = await resolveAuthenticatedUserId();

    if (supabaseConfigured && !userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const body = (await request.json()) as ServerWorkspaceMutation;
    if (!body || typeof body.type !== "string") {
      return NextResponse.json(
        { error: "Invalid workspace mutation payload" },
        { status: 400 }
      );
    }

    const result = await applyServerWorkspaceMutation(body, userId);
    if (result.error) {
      return NextResponse.json(
        { ok: false, error: result.error, state: result.state },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        state: result.state,
        joinedCourseId: result.joinedCourseId,
      },
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to persist workspace mutation";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
