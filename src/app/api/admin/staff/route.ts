import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

const staffSchema = z.object({
  display_name: z.string().trim().min(2).max(100),
});

export async function POST(request: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;
  const parsed = staffSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid staff name." }, { status: 400 });
  const { data, error } = await createSupabaseAdminClient().from("staff").insert(parsed.data).select().single();
  if (error) {
    console.error("Could not add staff member:", error.message);
    return NextResponse.json({ error: "Staff member could not be added." }, { status: 500 });
  }
  return NextResponse.json({ staff: data }, { status: 201 });
}
