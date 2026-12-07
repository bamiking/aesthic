import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";

export async function GET() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !isSupabaseAdminConfigured()) {
    return NextResponse.json({ timeZone: "Africa/Lagos", hours: [] });
  }
  const admin = createSupabaseAdminClient();
  const [{ data: settings, error: settingsError }, { data: staff, error: staffError }] = await Promise.all([
    admin.from("business_settings").select("time_zone").eq("id", 1).single(),
    admin.from("staff").select("id").eq("is_active", true),
  ]);
  if (settingsError || staffError) {
    console.error("Could not load public business information:", settingsError?.message ?? staffError?.message);
    return NextResponse.json({ error: "Business information is temporarily unavailable." }, { status: 503 });
  }
  const staffIds = (staff ?? []).map((person) => person.id);
  if (!staffIds.length) return NextResponse.json({ timeZone: settings.time_zone, hours: [] });

  const { data: hours, error } = await admin.from("availability")
    .select("weekday, opens_at, closes_at")
    .in("staff_id", staffIds)
    .order("weekday")
    .order("opens_at");
  if (error) {
    console.error("Could not load public opening hours:", error.message);
    return NextResponse.json({ error: "Business hours are temporarily unavailable." }, { status: 503 });
  }
  const uniqueHours = Array.from(new Map((hours ?? []).map((item) => [
    `${item.weekday}:${item.opens_at}:${item.closes_at}`,
    item,
  ])).values());
  return NextResponse.json({ timeZone: settings.time_zone, hours: uniqueHours });
}
