import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/supabase/config";

const querySchema = z.object({
  serviceId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse({
    serviceId: request.nextUrl.searchParams.get("serviceId"),
    date: request.nextUrl.searchParams.get("date"),
  });
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid service and date." }, { status: 400 });
  const date = new Date(`${parsed.data.date}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== parsed.data.date) {
    return NextResponse.json({ error: "Choose a valid appointment date." }, { status: 400 });
  }
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (date < today || date.getTime() > today.getTime() + 366 * 24 * 60 * 60 * 1000) {
    return NextResponse.json({ error: "Choose a date within the next year." }, { status: 400 });
  }
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Online booking is being set up." }, { status: 503 });

  const { url, publishableKey } = getSupabaseConfig();
  const supabase = createClient(url, publishableKey);
  const { data, error } = await supabase.rpc("get_available_slots", {
    p_service_id: parsed.data.serviceId,
    p_date: parsed.data.date,
  });
  if (error) {
    console.error("Could not load appointment availability:", error.message);
    return NextResponse.json({ error: "Availability is temporarily unavailable." }, { status: 503 });
  }
  return NextResponse.json({ slots: data ?? [] });
}
