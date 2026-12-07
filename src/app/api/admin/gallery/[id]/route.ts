import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { response } = await requireAdmin();
  if (response) return response;
  const { id } = await context.params;
  const admin = createSupabaseAdminClient();
  const { data: image, error: lookupError } = await admin
    .from("gallery_items")
    .select("storage_path")
    .eq("id", id)
    .single();
  if (lookupError) {
    console.error("Could not find gallery image:", lookupError.message);
    return NextResponse.json({ error: "Gallery image could not be found." }, { status: 404 });
  }
  const { error } = await admin.from("gallery_items").delete().eq("id", id);
  if (error) {
    console.error("Could not remove gallery image:", error.message);
    return NextResponse.json({ error: "Gallery image could not be removed." }, { status: 500 });
  }
  if (image.storage_path) {
    const removal = await admin.storage.from("salon-gallery").remove([image.storage_path]);
    if (removal.error) {
      console.error("Gallery record was removed but storage cleanup failed:", removal.error.message);
      return NextResponse.json({ success: true, warning: "Image record removed; stored file cleanup needs attention." });
    }
  }
  return NextResponse.json({ success: true });
}
