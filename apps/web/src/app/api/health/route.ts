import { NextResponse } from "next/server";
import {
  checkSupabaseHealth,
  isSupabaseServerConfigured,
} from "@/lib/supabase/admin";
import { checkWorkerHealth } from "@/lib/worker-client";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * Non-secret operational status endpoint used by Docker Compose healthchecks,
 * deployment verification, and live demo pre-flight checks.
 */
export async function GET() {
  const [workerHealth, supabaseHealth] = await Promise.all([
    checkWorkerHealth(),
    checkSupabaseHealth(),
  ]);

  const supabaseConfigured = isSupabaseServerConfigured();
  const mode = supabaseConfigured ? "supabase" : "offline_json";

  return NextResponse.json(
    {
      ok: true,
      service: "equadoc-web",
      mode,
      workerConfigured: Boolean(
        process.env.FASTAPI_WORKER_URL ||
          process.env.WORKER_URL ||
          process.env.NEXT_PUBLIC_FASTAPI_WORKER_URL
      ),
      workerReachable: Boolean(workerHealth?.status),
      workerVisionProvider: workerHealth?.vision_provider ?? null,
      workerVisionModel: workerHealth?.vision_model ?? null,
      supabaseConfigured,
      supabaseConnected: supabaseHealth.connected,
      bucketReady: supabaseHealth.bucketReady,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
