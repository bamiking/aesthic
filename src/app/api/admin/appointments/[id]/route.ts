import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { sendAppointmentConfirmationEmail, sendAppointmentUpdateEmail } from "@/lib/notifications";
import { one } from "@/lib/relations";

const updateSchema = z.union([
  z.object({ status: z.enum(["pending", "confirmed", "cancelled", "completed"]) }),
  z.object({
    startsAt: z.string().datetime({ offset: true }),
    staffId: z.string().uuid(),
  }),
]);

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { response, supabase } = await requireAdmin();
  if (response || !supabase) {
    return response ?? NextResponse.json({ error: "Administrator access is required." }, { status: 401 });
  }
  const { id } = await context.params;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid appointment update." }, { status: 400 });
  const admin = createSupabaseAdminClient();

  if ("startsAt" in parsed.data) {
    const { data, error } = await supabase.rpc("admin_reschedule_appointment", {
      p_appointment_id: id,
      p_staff_id: parsed.data.staffId,
      p_new_starts_at: parsed.data.startsAt,
    });
    if (error || !data) {
      if (error?.code === "23P01" || error?.message.includes("slot_no_longer_available")) {
        return NextResponse.json({ error: "That time is unavailable for this technician." }, { status: 409 });
      }
      if (error) console.error("Admin reschedule failed:", error.code, error.message);
      return NextResponse.json({ error: "Appointment could not be rescheduled." }, { status: error ? 500 : 404 });
    }

    const { data: appointment, error: appointmentError } = await admin
      .from("appointments")
      .select("customers(full_name, email), services(name)")
      .eq("id", id)
      .single();
    if (appointmentError) console.error("Could not load customer for reschedule notification:", appointmentError.message);
    const customer = one(appointment?.customers);
    const email = customer?.email ?? null;
    const service = one(appointment?.services)?.name ?? "your service";
    const notification = await sendAppointmentUpdateEmail(
      email,
      service,
      new Intl.DateTimeFormat("en-NG", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(parsed.data.startsAt)),
      "rescheduled",
      customer?.full_name ?? "there",
    );
    return NextResponse.json({
      success: true,
      emailSent: notification.sent,
      emailNotice: notification.notice,
    });
  }

  const { data: before, error: lookupError } = await admin
    .from("appointments")
    .select("status, starts_at, customers(full_name, email), services(name)")
    .eq("id", id)
    .maybeSingle();
  if (lookupError) {
    console.error("Could not load appointment before update:", lookupError.message);
    return NextResponse.json({ error: "Appointment could not be updated." }, { status: 500 });
  }
  if (!before) return NextResponse.json({ error: "Appointment could not be found." }, { status: 404 });
  if (parsed.data.status === "completed") {
    if (before.status !== "confirmed") {
      return NextResponse.json({ error: "Only confirmed appointments can be marked completed." }, { status: 409 });
    }
  }
  const { data: updated, error } = await admin
    .from("appointments")
    .update({ status: parsed.data.status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", before.status)
    .select("id")
    .maybeSingle();
  if (error) {
    if (error.code === "23514" && error.message.includes("appointments_status_check")) {
      return NextResponse.json({
        error: "Completed appointments are not enabled in the database yet. Apply the completed appointments migration in Supabase, then try again.",
      }, { status: 503 });
    }
    console.error("Admin appointment update failed:", error.message);
    return NextResponse.json({ error: "Appointment could not be updated." }, { status: 500 });
  }
  if (!updated) return NextResponse.json({ error: "This appointment has changed. Refresh the dashboard and try again." }, { status: 409 });
  let confirmationEmail: { emailSent: boolean; emailNotice: string | null } | null = null;
  if (before.status === "pending" && parsed.data.status === "confirmed") {
    const customer = one(before.customers);
    const startsAt = new Intl.DateTimeFormat("en-NG", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone: "Africa/Lagos",
    }).format(new Date(before.starts_at));
    const result = await sendAppointmentConfirmationEmail(
      customer?.email ?? null,
      customer?.full_name ?? "there",
      one(before.services)?.name ?? "your service",
      startsAt,
    );
    confirmationEmail = { emailSent: result.sent, emailNotice: result.reason };
  }
  if (parsed.data.status === "cancelled") {
    const customer = one(before.customers);
    const notification = await sendAppointmentUpdateEmail(
      customer?.email ?? null,
      one(before?.services)?.name ?? "your service",
      "",
      before.status === "pending" ? "rejected" : "cancelled",
      customer?.full_name ?? "there",
    );
    return NextResponse.json({
      success: true,
      emailSent: notification.sent,
      emailNotice: notification.notice,
    });
  }
  return NextResponse.json({ success: true, ...confirmationEmail });
}
