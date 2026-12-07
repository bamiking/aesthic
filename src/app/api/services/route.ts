import { NextResponse } from "next/server";
import { isSupabaseConfigured, getSupabaseConfig } from "@/lib/supabase/config";
import type { Service } from "@/lib/types";
import { createClient } from "@supabase/supabase-js";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      services: [],
      configured: false,
      setupMessage: "Online booking is being prepared while the studio sets its services and hours.",
    });
  }
  const { url, publishableKey } = getSupabaseConfig();
  const supabase = createClient(url, publishableKey);
  const { data, error } = await supabase
    .from("services")
    .select("id, category, name, description, price_ngn, duration_minutes, is_active")
    .eq("is_active", true)
    .order("category")
    .order("name");

  if (error) {
    console.error("Could not load public services:", error.message);
    return NextResponse.json({ error: "Services are temporarily unavailable." }, { status: 503 });
  }
  return NextResponse.json({ services: (data ?? []) as Service[], configured: true });
}
