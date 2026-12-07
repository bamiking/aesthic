import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/relations";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const parsed = z.object({
    token: z.string().regex(/^[a-f0-9]{64}$/),
  }).safeParse({ token: request.nextUrl.searchParams.get("token") });
  if (!parsed.success) return NextResponse.json({ error: "This appointment link is invalid." }, { status: 404 });

  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
  const { data, error } = await createSupabaseAdminClient()
    .from("appointments")
    .select("id, service_id, starts_at, status, duration_minutes, price_ngn, services(name)")
    .eq("id", id)
    .eq("manage_token_hash", tokenHash)
    .maybeSingle();
  if (error) {
    console.error("Could not load appointment management details:", error.message);
    return NextResponse.json({ error: "Appointment management is temporarily unavailable." }, { status: 503 });
  }
  if (!data) return NextResponse.json({ error: "This appointment link is invalid." }, { status: 404 });
  return NextResponse.json({
    appointment: {
      ...data,
      service_name: one(data.services)?.name ?? "Beauty treatment",
    },
  });
}
