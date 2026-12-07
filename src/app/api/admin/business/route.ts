import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

const settingsSchema = z.object({
  time_zone: z.string().trim().min(1).max(64),
  slot_interval_minutes: z.number().int().min(5).max(180),
}).refine((value) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value.time_zone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}, { message: "Enter a valid IANA time zone." });

export async function PATCH(request: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter valid business settings." }, { status: 400 });
  const { data, error } = await createSupabaseAdminClient()
    .from("business_settings")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", 1)
    .select()
    .single();
  if (error) {
    console.error("Could not update business settings:", error.message);
    return NextResponse.json({ error: "Business settings could not be saved." }, { status: 500 });
  }
  return NextResponse.json({ settings: data });
}
