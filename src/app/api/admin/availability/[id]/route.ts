import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { response } = await requireAdmin();
  if (response) return response;
  const { id } = await context.params;
  const { error } = await createSupabaseAdminClient().from("availability").delete().eq("id", id);
  if (error) {
    console.error("Could not remove opening hours:", error.message);
    return NextResponse.json({ error: "Opening hours could not be removed." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
