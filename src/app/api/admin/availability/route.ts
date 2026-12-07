import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

const hoursSchema = z.object({
  staff_id: z.string().uuid(),
  weekday: z.number().int().min(0).max(6),
  opens_at: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  closes_at: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
}).refine((value) => value.closes_at > value.opens_at);

export async function POST(request: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;
  const parsed = hoursSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Set a valid opening and closing time." }, { status: 400 });

  const { data, error } = await createSupabaseAdminClient()
    .from("availability")
    .upsert(parsed.data, { onConflict: "staff_id,weekday" })
    .select()
    .single();
  if (error) {
    console.error("Could not save opening hours:", error.message);
    return NextResponse.json({ error: "Opening hours could not be saved." }, { status: 500 });
  }
  return NextResponse.json({ availability: data });
}
