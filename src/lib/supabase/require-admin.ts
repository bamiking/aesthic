import { NextResponse } from "next/server";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "./config";
import { createSupabaseServerClient } from "./server";

export async function requireAdmin() {
  if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    return {
      response: NextResponse.json({ error: "Administrator access is not configured." }, { status: 503 }),
      supabase: null,
    };
  }
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user || user.app_metadata.role !== "admin") {
    return {
      response: NextResponse.json({ error: "Administrator access is required." }, { status: 401 }),
      supabase: null,
    };
  }

  return { response: null, supabase };
}
