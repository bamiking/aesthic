import { createHash, randomBytes, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/supabase/config";
import { sendBookingEmail, sendOwnerBookingEmail, sendOwnerWhatsAppNotification } from "@/lib/notifications";

const bookingSchema = z.object({
  serviceId: z.string().uuid(),
  startsAt: z.string().datetime({ offset: true }),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(32),
  email: z.string().trim().email().max(254),
  notes: z.string().trim().max(1000).optional().default(""),
  policiesAccepted: z.literal("true"),
});

export async function POST(request: NextRequest) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Submit your booking details and try again." }, { status: 400 });
  }
  const parsed = bookingSchema.safeParse({
    serviceId: form.get("serviceId"),
    startsAt: form.get("startsAt"),
    fullName: form.get("fullName"),
    phone: form.get("phone"),
    email: form.get("email"),
    notes: form.get("notes") ?? "",
    policiesAccepted: form.get("policiesAccepted"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Check your booking details and try again." }, { status: 400 });
  }
  const referenceImage = form.get("referenceImage");
  const allowedTypes = new Map([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
  ]);
  if (referenceImage !== null && (!(referenceImage instanceof File)
    || !allowedTypes.has(referenceImage.type)
    || referenceImage.size > 5 * 1024 * 1024)) {
    return NextResponse.json({ error: "Upload a JPG, PNG or WebP reference image up to 5 MB." }, { status: 400 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Online booking is not configured yet." }, { status: 503 });
  }

  let referenceImagePath: string | null = null;
  if (referenceImage instanceof File && referenceImage.size > 0) {
    referenceImagePath = `${randomUUID()}.${allowedTypes.get(referenceImage.type)}`;
    const upload = await createSupabaseAdminClient().storage
      .from("appointment-references")
      .upload(referenceImagePath, Buffer.from(await referenceImage.arrayBuffer()), {
        contentType: referenceImage.type,
        upsert: false,
      });
    if (upload.error) {
      console.error("Appointment reference upload failed:", upload.error.message);
      return NextResponse.json({ error: "The reference image could not be uploaded. Please try again." }, { status: 500 });
    }
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { url, publishableKey } = getSupabaseConfig();
  const supabase = createClient(url, publishableKey);
  const { data, error } = await supabase.rpc("create_appointment", {
    p_service_id: parsed.data.serviceId,
    p_starts_at: parsed.data.startsAt,
    p_full_name: parsed.data.fullName,
    p_phone: parsed.data.phone,
    p_email: parsed.data.email,
    p_notes: parsed.data.notes,
    p_manage_token_hash: tokenHash,
    p_policies_accepted: parsed.data.policiesAccepted === "true",
    p_reference_image_path: referenceImagePath,
  }).single();

  if (error) {
    if (referenceImagePath) {
      const { error: cleanupError } = await createSupabaseAdminClient().storage
        .from("appointment-references")
        .remove([referenceImagePath]);
      if (cleanupError) console.error("Could not remove unused appointment reference:", cleanupError.message);
    }
    if (error.code === "23P01" || error.message.includes("slot_no_longer_available")) {
      return NextResponse.json({
        error: "That time was just booked. Please choose another available time.",
      }, { status: 409 });
    }
    if (error.message.includes("service_unavailable")) {
      return NextResponse.json({ error: "This service cannot currently be booked. Please choose another." }, { status: 409 });
    }
    console.error("Booking request failed:", error.code, error.message);
    return NextResponse.json({ error: "We could not save your appointment. Please try again." }, { status: 500 });
  }

  const appointment = data as {
    appointment_id: string;
    starts_at: string;
    service_name: string;
  };
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? request.nextUrl.origin;
  const manageUrl = `${siteUrl}/booking/manage?id=${encodeURIComponent(appointment.appointment_id)}&token=${encodeURIComponent(token)}`;
  const displayTime = new Intl.DateTimeFormat("en-NG", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(appointment.starts_at));
  const emailResult = await sendBookingEmail({
    name: parsed.data.fullName,
    email: parsed.data.email,
    service: appointment.service_name,
    startsAt: displayTime,
    manageUrl,
  });
  const ownerEmailResult = await sendOwnerBookingEmail({
    name: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email,
    notes: parsed.data.notes,
    service: appointment.service_name,
    startsAt: displayTime,
  });
  const whatsappResult = await sendOwnerWhatsAppNotification(appointment.service_name, displayTime);
  if (!ownerEmailResult.sent && !whatsappResult.sent) {
    console.error("New booking owner notification was not delivered:", ownerEmailResult.reason);
  }

  return NextResponse.json({
    appointmentId: appointment.appointment_id,
    manageToken: token,
    manageUrl,
    startsAt: appointment.starts_at,
    serviceName: appointment.service_name,
    emailSent: emailResult.sent,
    emailNotice: emailResult.reason,
    ownerNotified: ownerEmailResult.sent || whatsappResult.sent,
    ownerNotice: ownerEmailResult.reason,
  }, { status: 201 });
}
