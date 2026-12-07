import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

const blockSchema = z.object({
  staff_id: z.string().uuid().nullable(),
  starts_at: z.string().datetime({ offset: true }),
  ends_at: z.string().datetime({ offset: true }),
  reason: z.string().trim().max(200).default("Unavailable"),
}).refine((value) => new Date(value.ends_at) > new Date(value.starts_at));

export async function POST(request: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;
  const parsed = blockSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid blocked time range." }, { status: 400 });
  const { data, error } = await createSupabaseAdminClient().from("blocked_periods").insert(parsed.data).select().single();
  if (error) {
    console.error("Could not add blocked period:", error.message);
    return NextResponse.json({ error: "Unavailable time could not be blocked." }, { status: 500 });
  }
  return NextResponse.json({ blockedPeriod: data }, { status: 201 });
}
