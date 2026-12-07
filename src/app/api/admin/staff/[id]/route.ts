import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { response } = await requireAdmin();
  if (response) return response;
  const { id } = await context.params;
  const { error } = await createSupabaseAdminClient().from("staff").update({ is_active: false }).eq("id", id);
  if (error) {
    console.error("Could not deactivate staff member:", error.message);
    return NextResponse.json({ error: "Staff member could not be deactivated." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
