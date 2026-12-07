import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendAppointmentReminderEmail } from "@/lib/notifications";
import { one } from "@/lib/relations";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Reminder delivery is not configured." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const now = Date.now();
  const from = new Date(now + 23 * 60 * 60 * 1000).toISOString();
  const until = new Date(now + 25 * 60 * 60 * 1000).toISOString();
  const admin = createSupabaseAdminClient();
  const { data: appointments, error } = await admin
    .from("appointments")
    .select("id, starts_at, customers(email), services(name)")
    .eq("status", "confirmed")
    .is("reminder_sent_at", null)
    .gte("starts_at", from)
    .lte("starts_at", until)
    .limit(100);

  if (error) {
    console.error("Could not load appointment reminders:", error.message);
    return NextResponse.json({ error: "Reminders could not be loaded." }, { status: 503 });
  }

  let sent = 0;
  for (const appointment of appointments ?? []) {
    const email = one(appointment.customers)?.email;
    if (!email) continue;
    const service = one(appointment.services)?.name ?? "your treatment";
    const time = new Intl.DateTimeFormat("en-NG", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone: "Africa/Lagos",
    }).format(new Date(appointment.starts_at));
    const result = await sendAppointmentReminderEmail(email, service, time);
    if (!result.sent) continue;

    const update = await admin.from("appointments")
      .update({ reminder_sent_at: new Date().toISOString() })
      .eq("id", appointment.id)
      .is("reminder_sent_at", null);
    if (update.error) {
      console.error("Reminder was sent but its delivery record failed:", update.error.message);
      continue;
    }
    sent += 1;
  }
  return NextResponse.json({ sent });
}
