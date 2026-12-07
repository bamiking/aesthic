import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const restoreWindowMs = 10 * 24 * 60 * 60 * 1000;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Service cleanup is not configured." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const cutoff = new Date(Date.now() - restoreWindowMs).toISOString();
  const admin = createSupabaseAdminClient();
  const { data: expiredServices, error: expiredError } = await admin
    .from("services")
    .select("id")
    .eq("is_active", false)
    .lt("deleted_at", cutoff);
  if (expiredError) {
    console.error("Could not load expired services:", expiredError.message);
    return NextResponse.json({ error: "Expired services could not be loaded." }, { status: 503 });
  }

  const expiredIds = (expiredServices ?? []).map((service) => service.id);
  if (!expiredIds.length) return NextResponse.json({ purged: 0, retainedForAppointmentHistory: 0 });

  const { data: appointmentReferences, error: referenceError } = await admin
    .from("appointments")
    .select("service_id")
    .in("service_id", expiredIds);
  if (referenceError) {
    console.error("Could not check appointment history before service cleanup:", referenceError.message);
    return NextResponse.json({ error: "Appointment history could not be checked." }, { status: 503 });
  }

  const referencedIds = new Set((appointmentReferences ?? []).map((appointment) => appointment.service_id));
  const purgeIds = expiredIds.filter((id) => !referencedIds.has(id));
  if (!purgeIds.length) {
    return NextResponse.json({ purged: 0, retainedForAppointmentHistory: referencedIds.size });
  }

  const { data: deletedServices, error: deleteError } = await admin
    .from("services")
    .delete()
    .in("id", purgeIds)
    .select("id");
  if (deleteError) {
    console.error("Could not purge expired services:", deleteError.message);
    return NextResponse.json({ error: "Expired services could not be removed." }, { status: 503 });
  }

  return NextResponse.json({
    purged: deletedServices?.length ?? 0,
    retainedForAppointmentHistory: referencedIds.size,
  });
}
