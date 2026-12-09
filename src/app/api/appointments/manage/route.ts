import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendAppointmentUpdateEmail } from "@/lib/notifications";
import { one } from "@/lib/relations";

const manageSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancel"),
    appointmentId: z.string().uuid(),
    token: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  z.object({
    action: z.literal("reschedule"),
    appointmentId: z.string().uuid(),
    token: z.string().regex(/^[a-f0-9]{64}$/),
    startsAt: z.string().datetime({ offset: true }),
  }),
]);

export async function POST(request: NextRequest) {
  const parsed = manageSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid appointment management request." }, { status: 400 });
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Appointment management is not configured." }, { status: 503 });

  const { url, publishableKey } = getSupabaseConfig();
  const supabase = createClient(url, publishableKey);
  const params = {
    p_appointment_id: parsed.data.appointmentId,
    p_manage_token_hash: createHash("sha256").update(parsed.data.token).digest("hex"),
  };
  const admin = createSupabaseAdminClient();
  const { data: existing, error: lookupError } = await admin
    .from("appointments")
    .select("starts_at, status, customers(email), services(name)")
    .eq("id", parsed.data.appointmentId)
    .eq("manage_token_hash", params.p_manage_token_hash)
    .maybeSingle();
  if (lookupError) {
    console.error("Could not verify appointment management link:", lookupError.message);
    return NextResponse.json({ error: "Appointment management is temporarily unavailable." }, { status: 503 });
  }
  if (!existing) return NextResponse.json({ error: "This appointment link is invalid." }, { status: 404 });
  if (existing.status === "completed") {
    return NextResponse.json({ error: "This appointment has been completed and can no longer be changed." }, { status: 409 });
  }

  const result = parsed.data.action === "cancel"
    ? await supabase.rpc("cancel_appointment", params)
    : await supabase.rpc("reschedule_appointment", {
      ...params,
      p_new_starts_at: parsed.data.startsAt,
    });

  if (result.error) {
    if (result.error.code === "23P01" || result.error.message.includes("slot_no_longer_available")) {
      return NextResponse.json({ error: "That time is no longer available. Please choose another." }, { status: 409 });
    }
    console.error("Appointment management failed:", result.error.code, result.error.message);
    return NextResponse.json({ error: "We could not update this appointment." }, { status: 500 });
  }
  if (!result.data) return NextResponse.json({ error: "This appointment link is invalid or the appointment has already changed." }, { status: 404 });

  const start = parsed.data.action === "reschedule" ? parsed.data.startsAt : existing.starts_at;
  const displayTime = new Intl.DateTimeFormat("en-NG", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(start));
  const serviceName = one(existing.services)?.name ?? "your service";
  const email = one(existing.customers)?.email ?? null;
  const notification = await sendAppointmentUpdateEmail(
    email,
    serviceName,
    displayTime,
    parsed.data.action === "cancel" ? "cancelled" : "rescheduled",
  );
  return NextResponse.json({
    success: true,
    emailSent: notification.sent,
    emailNotice: notification.notice,
  });
}
