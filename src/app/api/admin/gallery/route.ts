import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

const categorySchema = z.enum(["LASH EXTENSIONS", "MANICURE", "PEDICURE", "TATTOO"]);
const allowedTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function POST(request: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;
  const form = await request.formData();
  const file = form.get("file");
  const category = categorySchema.safeParse(form.get("category"));
  const altText = z.string().trim().max(200).safeParse(form.get("altText") ?? "");
  if (!(file instanceof File) || !category.success || !altText.success || !allowedTypes.has(file.type) || file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "Upload a JPG, PNG or WebP image up to 5 MB." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const path = `${randomUUID()}.${allowedTypes.get(file.type)}`;
  const upload = await admin.storage.from("salon-gallery").upload(path, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (upload.error) {
    console.error("Gallery upload failed:", upload.error.message);
    return NextResponse.json({ error: "Image could not be uploaded." }, { status: 500 });
  }
  const imageUrl = admin.storage.from("salon-gallery").getPublicUrl(path).data.publicUrl;
  const { data, error } = await admin.from("gallery_items").insert({
    image_url: imageUrl,
    storage_path: path,
    category: category.data,
    alt_text: altText.data,
  }).select().single();
  if (error) {
    await admin.storage.from("salon-gallery").remove([path]);
    console.error("Gallery record could not be saved:", error.message);
    return NextResponse.json({ error: "Image could not be added to the gallery." }, { status: 500 });
  }
  return NextResponse.json({ image: data }, { status: 201 });
}
