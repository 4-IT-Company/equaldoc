import { NextResponse } from "next/server";
import { getServerSessionDetails } from "@/lib/supabase/server-session";

export async function GET() {
  try {
    const result = await getServerSessionDetails();
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        authenticated: false,
        supabaseConfigured: true,
        session: null,
        error: err instanceof Error ? err.message : "Failed to read session",
      },
      { status: 500 }
    );
  }
}
