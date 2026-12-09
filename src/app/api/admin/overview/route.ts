import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { one } from "@/lib/relations";

const pageSize = 50;

export async function GET(request: NextRequest) {
  const { response, supabase } = await requireAdmin();
  if (response || !supabase) {
    return response ?? NextResponse.json({ error: "Administrator access is required." }, { status: 401 });
  }
  const pageValue = Number(request.nextUrl.searchParams.get("page") ?? "0");
  if (!Number.isInteger(pageValue) || pageValue < 0 || pageValue > 10000) {
    return NextResponse.json({ error: "Invalid appointment page." }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();
  const appointmentSelection = "id, starts_at, ends_at, duration_minutes, price_ngn, status, notes, reference_image_path, services(name, category), staff(id, display_name), customers(full_name, phone, email)";
  const completedPageValue = Number(request.nextUrl.searchParams.get("completedPage") ?? "0");
  if (!Number.isInteger(completedPageValue) || completedPageValue < 0 || completedPageValue > 10000) {
    return NextResponse.json({ error: "Invalid completed appointment page." }, { status: 400 });
  }
  const deletedServicesCutoff = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
  const [appointments, completedAppointments, services, deletedServices, staff, availability, blocks, gallery, settings, totals] = await Promise.all([
    admin.from("appointments").select(appointmentSelection, { count: "exact" })
      .neq("status", "completed").order("starts_at", { ascending: false })
      .range(pageValue * pageSize, (pageValue + 1) * pageSize - 1),
    admin.from("appointments").select(appointmentSelection, { count: "exact" })
      .eq("status", "completed").order("starts_at", { ascending: false })
      .range(completedPageValue * pageSize, (completedPageValue + 1) * pageSize - 1),
    admin.from("services").select("*").eq("is_active", true).order("category").order("name"),
    admin.from("services").select("*").eq("is_active", false).gte("deleted_at", deletedServicesCutoff).order("deleted_at", { ascending: false }),
    admin.from("staff").select("*").order("created_at"),
    admin.from("availability").select("id, staff_id, weekday, opens_at, closes_at").order("weekday"),
    admin.from("blocked_periods").select("*").order("starts_at"),
    admin.from("gallery_items").select("*").order("created_at", { ascending: false }),
    admin.from("business_settings").select("*").eq("id", 1).single(),
    supabase.rpc("get_admin_booking_totals"),
  ]);
  const failed = [appointments, completedAppointments, services, deletedServices, staff, availability, blocks, gallery, settings, totals].find((item) => item.error);
  if (failed?.error) {
    console.error("Could not load admin overview:", failed.error.message);
    return NextResponse.json({ error: "Dashboard data is temporarily unavailable." }, { status: 503 });
  }

  const referencePaths = Array.from(new Set([
    ...(appointments.data ?? []),
    ...(completedAppointments.data ?? []),
  ].flatMap((appointment) => appointment.reference_image_path ? [appointment.reference_image_path] : [])));
  const signedImages = referencePaths.length
    ? await admin.storage.from("appointment-references").createSignedUrls(referencePaths, 3600)
    : { data: [], error: null };
  if (signedImages.error) {
    console.error("Could not sign appointment reference images:", signedImages.error.message);
    return NextResponse.json({ error: "Appointment reference images are temporarily unavailable." }, { status: 503 });
  }
  const signedUrlByPath = new Map((signedImages.data ?? []).map((image) => [image.path, image.signedUrl]));
  const withSignedImage = <T extends { reference_image_path: string | null }>(appointment: T) => ({
    ...appointment,
    reference_image_url: appointment.reference_image_path
      ? signedUrlByPath.get(appointment.reference_image_path) ?? null
      : null,
  });

  return NextResponse.json({
    appointments: (appointments.data ?? []).map(withSignedImage),
    appointmentCount: appointments.count ?? 0,
    appointmentPage: pageValue,
    completedAppointments: (completedAppointments.data ?? []).map(withSignedImage),
    completedAppointmentCount: completedAppointments.count ?? 0,
    completedAppointmentPage: completedPageValue,
    bookingTotals: one(totals.data),
    services: services.data,
    deletedServices: deletedServices.data,
    staff: staff.data,
    availability: availability.data,
    blockedPeriods: blocks.data,
    gallery: gallery.data,
    settings: settings.data,
  });
}
