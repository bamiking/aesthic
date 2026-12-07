import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/supabase/config";
import { sendBookingEmail, sendOwnerWhatsAppNotification } from "@/lib/notifications";

const bookingSchema = z.object({
  serviceId: z.string().uuid(),
  startsAt: z.string().datetime({ offset: true }),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(32),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  notes: z.string().trim().max(1000).optional().default(""),
});

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = bookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check your booking details and try again." }, { status: 400 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Online booking is not configured yet." }, { status: 503 });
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
    p_email: parsed.data.email || null,
    p_notes: parsed.data.notes,
    p_manage_token_hash: tokenHash,
  }).single();

  if (error) {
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
    email: parsed.data.email || null,
    service: appointment.service_name,
    startsAt: displayTime,
    manageUrl,
  });
  const whatsappResult = await sendOwnerWhatsAppNotification(appointment.service_name, displayTime);

  return NextResponse.json({
    appointmentId: appointment.appointment_id,
    manageToken: token,
    manageUrl,
    startsAt: appointment.starts_at,
    serviceName: appointment.service_name,
    emailSent: emailResult.sent,
    emailNotice: emailResult.reason,
    ownerNotified: whatsappResult.sent,
  }, { status: 201 });
}
