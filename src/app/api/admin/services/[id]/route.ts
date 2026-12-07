import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

const updateSchema = z.object({
  category: z.enum(["LASH EXTENSIONS", "MANICURE", "PEDICURE", "TATTOO"]).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  price_ngn: z.number().nonnegative().nullable().optional(),
  duration_minutes: z.number().int().min(5).max(720).nullable().optional(),
});

type RouteContext = { params: Promise<{ id: string }> };
const restoreWindowMs = 10 * 24 * 60 * 60 * 1000;

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { response } = await requireAdmin();
  if (response) return response;
  const { id } = await context.params;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    return NextResponse.json({ error: "Enter valid service updates." }, { status: 400 });
  }
  const { data, error } = await createSupabaseAdminClient()
    .from("services")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("is_active", true)
    .select()
    .single();
  if (error) {
    console.error("Could not update service:", error.message);
    return NextResponse.json({ error: "Service could not be updated." }, { status: 500 });
  }
  return NextResponse.json({ service: data });
}

export async function POST(_request: NextRequest, context: RouteContext) {
  const { response } = await requireAdmin();
  if (response) return response;
  const { id } = await context.params;
  const admin = createSupabaseAdminClient();
  const { data: service, error: lookupError } = await admin
    .from("services")
    .select("id, is_active, deleted_at")
    .eq("id", id)
    .maybeSingle();
  if (lookupError) {
    console.error("Could not find service to restore:", lookupError.message);
    return NextResponse.json({ error: "Service could not be restored." }, { status: 500 });
  }
  if (!service) return NextResponse.json({ error: "Service could not be found." }, { status: 404 });
  if (service.is_active) return NextResponse.json({ error: "This service is already active." }, { status: 409 });
  if (!service.deleted_at || Date.now() - new Date(service.deleted_at).getTime() >= restoreWindowMs) {
    return NextResponse.json({ error: "The 10-day restore period for this service has expired." }, { status: 410 });
  }

  const deletedSince = new Date(Date.now() - restoreWindowMs).toISOString();
  const { data: restored, error } = await admin
    .from("services")
    .update({ is_active: true, deleted_at: null, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("is_active", false)
    .gte("deleted_at", deletedSince)
    .select()
    .maybeSingle();
  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "An active service with this category and name already exists." }, { status: 409 });
    }
    console.error("Could not restore service:", error.message);
    return NextResponse.json({ error: "Service could not be restored." }, { status: 500 });
  }
  if (!restored) return NextResponse.json({ error: "The 10-day restore period for this service has expired." }, { status: 410 });
  return NextResponse.json({ service: restored });
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { response } = await requireAdmin();
  if (response) return response;
  const { id } = await context.params;
  const { data: archived, error } = await createSupabaseAdminClient()
    .from("services")
    .update({ is_active: false, deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("is_active", true)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not archive service:", error.message);
    return NextResponse.json({ error: "Service could not be archived." }, { status: 500 });
  }
  if (!archived) return NextResponse.json({ error: "This service is already inactive or could not be found." }, { status: 409 });
  return NextResponse.json({ success: true });
}
