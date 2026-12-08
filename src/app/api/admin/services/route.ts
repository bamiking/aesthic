import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

const serviceSchema = z.object({
  category: z.enum(["LASH EXTENSIONS", "MANICURE", "PEDICURE", "TATTOO"]),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).default(""),
  price_ngn: z.number().nonnegative().nullable(),
  duration_minutes: z.number().int().min(5).max(720).nullable(),
  is_active: z.boolean().default(true),
});

export async function POST(request: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;
  const parsed = serviceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid service name, price and duration." }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const deletedSince = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
  const { data: recentlyDeleted, error: lookupError } = await admin
    .from("services")
    .select("id")
    .eq("category", parsed.data.category)
    .eq("name", parsed.data.name)
    .eq("is_active", false)
    .gte("deleted_at", deletedSince)
    .limit(1)
    .maybeSingle();
  if (lookupError) {
    console.error("Could not check recently deleted services:", lookupError.message);
    return NextResponse.json({ error: "Service could not be saved." }, { status: 500 });
  }
  if (recentlyDeleted) {
    return NextResponse.json({
      error: "This service was deleted recently. Restore it from Recently deleted instead of adding it again.",
    }, { status: 409 });
  }

  const { data, error } = await admin
    .from("services")
    .insert(parsed.data)
    .select()
    .single();
  if (error) {
    console.error("Could not create service:", error.message);
    if (parsed.data.category === "TATTOO" && error.code === "23514" && error.message.includes("services_category_check")) {
      return NextResponse.json({
        error: "Tattoo is not enabled in the database yet. Apply supabase/migrations/202612070001_add_tattoo_category.sql in the Supabase SQL Editor, then try again.",
      }, { status: 503 });
    }
    if (error.code === "23505") {
      return NextResponse.json({ error: "An active service with this category and name already exists." }, { status: 409 });
    }
    return NextResponse.json({ error: "Service could not be saved." }, { status: 500 });
  }
  return NextResponse.json({ service: data }, { status: 201 });
}
