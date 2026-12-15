import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  applyServerWorkspaceMutation,
  getServerWorkspaceSnapshot,
  resolveRequestFallbackRole,
  type ServerWorkspaceMutation,
} from "@/lib/server-db";
import {
  checkSupabaseHealth,
  isSupabaseServerConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkWorkerHealth } from "@/lib/worker-client";

async function resolveAuthenticatedContext(): Promise<{
  userId: string | null;
  supabase?: SupabaseClient;
}> {
  if (!isSupabaseServerConfigured()) return { userId: null };
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { userId: user?.id ?? null, supabase };
}

/**
 * GET /api/workspace
 * Returns the live authenticated workspace state from Supabase PostgreSQL +
 * Private Storage Signed URLs (or atomic JSON fallback), plus FastAPI Worker
 * and Supabase database health status.
 */
export async function GET() {
  const supabaseConfigured = isSupabaseServerConfigured();
  const { userId, supabase } = await resolveAuthenticatedContext();

  if (supabaseConfigured && !userId) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const [state, workerHealth, databaseHealth] = await Promise.all([
    getServerWorkspaceSnapshot(userId, supabase),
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
    const { userId, supabase } = await resolveAuthenticatedContext();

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

    const fallbackRole = resolveRequestFallbackRole(request);
    const result = await applyServerWorkspaceMutation(
      body,
      userId,
      fallbackRole,
      supabase
    );
    if (result.error) {
      return NextResponse.json(
        { ok: false, error: result.error, state: result.state },
        { status: result.status ?? 404 }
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
