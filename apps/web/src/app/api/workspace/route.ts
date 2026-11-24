import { NextResponse } from "next/server";
import {
  applyServerWorkspaceMutation,
  readServerDb,
  type ServerWorkspaceMutation,
} from "@/lib/server-db";
import { checkWorkerHealth } from "@/lib/worker-client";

/**
 * GET /api/workspace
 * Returns the live server-persisted workspace state (.data/equadoc-db.json)
 * along with FastAPI worker health status.
 */
export async function GET() {
  const [db, workerHealth] = await Promise.all([
    Promise.resolve(readServerDb()),
    checkWorkerHealth(),
  ]);

  return NextResponse.json(
    {
      state: db,
      workerHealth,
    },
    { status: 200 }
  );
}

/**
 * POST /api/workspace
 * Persists a workspace mutation directly to the Next.js server database.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ServerWorkspaceMutation;
    if (!body || typeof body.type !== "string") {
      return NextResponse.json(
        { error: "Invalid workspace mutation payload" },
        { status: 400 }
      );
    }

    const updated = applyServerWorkspaceMutation(body);
    return NextResponse.json({ ok: true, state: updated }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to persist workspace mutation";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
