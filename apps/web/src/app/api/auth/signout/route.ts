import { NextResponse } from "next/server";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * POST /api/auth/signout
 * Clears Supabase SSR auth cookies cleanly on the server.
 */
export async function POST() {
  try {
    if (isSupabaseServerConfigured()) {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Sign out failed",
      },
      { status: 500 }
    );
  }
}
