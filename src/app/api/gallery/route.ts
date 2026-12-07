import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ images: [] });
  const { url, publishableKey } = getSupabaseConfig();
  const supabase = createClient(url, publishableKey);
  const { data, error } = await supabase
    .from("gallery_items")
    .select("id, image_url, category, alt_text")
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not load gallery:", error.message);
    return NextResponse.json({ error: "Gallery is temporarily unavailable." }, { status: 503 });
  }
  return NextResponse.json({ images: data ?? [] });
}
