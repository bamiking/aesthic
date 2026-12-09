"use client";

import { ChangeEvent, FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  Check,
  Clock3,
  ImagePlus,
  LoaderCircle,
  LogOut,
  Plus,
  RefreshCw,
  Scissors,
  Settings2,
  Trash2,
  Users,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { formatDuration, formatNaira } from "@/lib/format";
import { formatInTimeZone, localDateTimeToIso } from "@/lib/date-time";
import { one } from "@/lib/relations";
import type { AppointmentStatus } from "@/lib/types";

type ServiceRow = {
  id: string;
  category: "LASH EXTENSIONS" | "MANICURE" | "PEDICURE" | "TATTOO";
  name: string;
  description: string;
  price_ngn: number | null;
  duration_minutes: number | null;
  is_active: boolean;
  deleted_at: string | null;
};
type StaffRow = { id: string; display_name: string; is_active: boolean };
type AvailabilityRow = { id: string; staff_id: string; weekday: number; opens_at: string; closes_at: string };
type BlockRow = { id: string; staff_id: string | null; starts_at: string; ends_at: string; reason: string };
type GalleryRow = { id: string; image_url: string; category: string; alt_text: string };
type AppointmentRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  duration_minutes: number;
  price_ngn: number | null;
  notes: string;
  reference_image_url: string | null;
  services: { name: string; category: string } | { name: string; category: string }[] | null;
  staff: { id: string; display_name: string } | { id: string; display_name: string }[] | null;
  customers: { full_name: string; phone: string; email: string | null } | { full_name: string; phone: string; email: string | null }[] | null;
};
type DashboardData = {
  appointments: AppointmentRow[];
  appointmentCount: number;
  appointmentPage: number;
  completedAppointments: AppointmentRow[];
  completedAppointmentCount: number;
  completedAppointmentPage: number;
  bookingTotals: { today: number; this_week: number; this_month: number } | null;
  services: ServiceRow[];
  deletedServices: ServiceRow[];
  staff: StaffRow[];
  availability: AvailabilityRow[];
  blockedPeriods: BlockRow[];
  gallery: GalleryRow[];
  settings: { time_zone: string; slot_interval_minutes: number; location: string };
};
type ApiFailure = Error & { status?: number };

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const categories = ["LASH EXTENSIONS", "MANICURE", "PEDICURE", "TATTOO"] as const;

async function requestApi<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => ({})) as { error?: string } & T;
  if (!response.ok) {
    const failure = new Error(body.error ?? "The request could not be completed.") as ApiFailure;
    failure.status = response.status;
    throw failure;
  }
  return body;
}

function localInputValue(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function AdminDashboard() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [appointmentPage, setAppointmentPage] = useState(0);
  const [completedPage, setCompletedPage] = useState(0);
  const [newService, setNewService] = useState({ category: categories[0], name: "", description: "", price: "", duration: "" });
  const [newStaff, setNewStaff] = useState("");
  const [hoursDraft, setHoursDraft] = useState({ staffId: "", weekday: "1", opensAt: "09:00", closesAt: "17:00" });
  const [blockDraft, setBlockDraft] = useState({ staffId: "", startsAt: "", endsAt: "", reason: "" });
  const [galleryFile, setGalleryFile] = useState<File | null>(null);
  const [galleryCategory, setGalleryCategory] = useState<(typeof categories)[number]>(categories[0]);
  const [galleryAlt, setGalleryAlt] = useState("");
  const [reschedule, setReschedule] = useState<Record<string, { startsAt: string; staffId: string }>>({});

  const refresh = useCallback(async () => {
    setErrorMessage("");
    try {
      const result = await requestApi<DashboardData>(`/api/admin/overview?page=${appointmentPage}&completedPage=${completedPage}`);
      setData(result);
      if (!hoursDraft.staffId && result.staff[0]) {
        setHoursDraft((current) => ({ ...current, staffId: result.staff[0].id }));
      }
    } catch (error) {
      const failure = error as ApiFailure;
      if (failure.status === 401) {
        router.replace("/admin/login");
        return;
      }
      setErrorMessage(failure.message);
    } finally {
      setLoading(false);
    }
  }, [appointmentPage, completedPage, hoursDraft.staffId, router]);

  useEffect(() => {
    let active = true;
    requestApi<DashboardData>(`/api/admin/overview?page=${appointmentPage}&completedPage=${completedPage}`)
      .then((result) => {
        if (!active) return;
        setData(result);
        if (result.staff[0]) {
          setHoursDraft((current) => current.staffId ? current : { ...current, staffId: result.staff[0].id });
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        const failure = error as ApiFailure;
        if (failure.status === 401) router.replace("/admin/login");
        else setErrorMessage(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [appointmentPage, completedPage, router]);

  async function runAction(action: () => Promise<unknown>, success: string) {
    setSaving(true);
    setErrorMessage("");
    setNotice("");
    try {
      const result = await action();
      const message = typeof result === "object"
        && result !== null
        && "emailSent" in result
        && result.emailSent === false
        && "emailNotice" in result
        && typeof result.emailNotice === "string"
        ? `${success} ${result.emailNotice}`
        : success;
      setNotice(message);
      await refresh();
    } catch (error) {
      const failure = error as ApiFailure;
      if (failure.status === 401) router.replace("/admin/login");
      else setErrorMessage(failure.message);
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.signOut();
    if (error) setErrorMessage(error.message);
    else router.replace("/admin/login");
  }

  async function addService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = newService.price.trim() ? Number(newService.price) : null;
    const duration = newService.duration.trim() ? Number(newService.duration) : null;
    if ((price !== null && !Number.isFinite(price)) || (duration !== null && !Number.isInteger(duration))) {
      setErrorMessage("Enter a valid price and whole-number duration.");
      return;
    }
    await runAction(async () => {
      await requestApi("/api/admin/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: newService.category,
          name: newService.name,
          description: newService.description,
          price_ngn: price,
          duration_minutes: duration,
        }),
      });
      setNewService({ category: categories[0], name: "", description: "", price: "", duration: "" });
    }, "Service added.");
  }

  async function saveService(service: ServiceRow) {
    await runAction(() => requestApi(`/api/admin/services/${service.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(service),
    }), "Service updated.");
  }

  async function restoreService(service: ServiceRow) {
    await runAction(
      () => requestApi(`/api/admin/services/${service.id}`, { method: "POST" }),
      `${service.name} restored to your services.`,
    );
  }

  async function addStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async () => {
      const result = await requestApi<{ staff: StaffRow }>("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_name: newStaff }),
      });
      setNewStaff("");
      setHoursDraft((current) => ({ ...current, staffId: result.staff.id }));
    }, "Team member added.");
  }

  async function saveHours(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(() => requestApi("/api/admin/availability", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staff_id: hoursDraft.staffId,
        weekday: Number(hoursDraft.weekday),
        opens_at: hoursDraft.opensAt,
        closes_at: hoursDraft.closesAt,
      }),
    }), "Opening hours saved.");
  }

  async function addBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    await runAction(() => requestApi("/api/admin/blocks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staff_id: blockDraft.staffId || null,
        starts_at: localDateTimeToIso(blockDraft.startsAt, data.settings.time_zone),
        ends_at: localDateTimeToIso(blockDraft.endsAt, data.settings.time_zone),
        reason: blockDraft.reason || "Unavailable",
      }),
    }), "Unavailable time blocked.");
  }

  async function addGalleryImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!galleryFile) {
      setErrorMessage("Choose an image to upload.");
      return;
    }
    const form = new FormData();
    form.set("file", galleryFile);
    form.set("category", galleryCategory);
    form.set("altText", galleryAlt);
    await runAction(async () => {
      await requestApi("/api/admin/gallery", { method: "POST", body: form });
      setGalleryFile(null);
      setGalleryAlt("");
      const input = document.getElementById("gallery-file") as HTMLInputElement | null;
      if (input) input.value = "";
    }, "Gallery image uploaded.");
  }

  if (loading) {
    return <main className="admin-loading"><LoaderCircle className="spin" size={25} /> Opening your studio dashboard</main>;
  }

  if (!data) {
    return (
      <main className="admin-loading admin-load-error">
        <p>{errorMessage || "Dashboard data could not be loaded."}</p>
        <button className="button button-outline" onClick={() => void refresh()}>Try again</button>
      </main>
    );
  }

  const activeAppointments = data.appointments.filter((item) => item.status !== "cancelled");
  const bookingTotals = data.bookingTotals ?? { today: 0, this_week: 0, this_month: 0 };
  const sortedAppointments = [...data.appointments].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const pageCount = Math.max(1, Math.ceil(data.appointmentCount / 50));
  const completedPageCount = Math.max(1, Math.ceil(data.completedAppointmentCount / 50));

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Link className="brand-lockup" href="/">
          <span className="brand-monogram">K</span>
          <span><span className="brand-name">Aesthetics <i>by</i> Kel</span><span className="brand-caption">STUDIO DASHBOARD</span></span>
        </Link>
        <div className="dashboard-header-actions">
          <button className="dashboard-icon-button" onClick={() => void refresh()} aria-label="Refresh dashboard"><RefreshCw size={15} /></button>
          <button className="dashboard-logout" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button>
        </div>
      </header>
      <div className="dashboard-main">
        <div className="dashboard-welcome">
          <div>
            <p className="eyebrow"><span /> YOUR PRIVATE STUDIO</p>
            <h1>Good to see you, <em>Kel.</em></h1>
            <p>Here’s what’s happening at the studio.</p>
          </div>
          <span className="dashboard-location">{data.settings.location}</span>
        </div>

        {(errorMessage || notice) && (
          <div className={errorMessage ? "dashboard-alert is-error" : "dashboard-alert"} role={errorMessage ? "alert" : "status"}>
            {errorMessage || notice}
            <button onClick={() => { setErrorMessage(""); setNotice(""); }} aria-label="Dismiss message">×</button>
          </div>
        )}

        <div className="dashboard-stat-grid">
          <StatCard label="TODAY" value={bookingTotals.today} note="appointments" icon={<CalendarDays size={17} />} />
          <StatCard label="THIS WEEK" value={bookingTotals.this_week} note="appointments" icon={<Clock3 size={17} />} />
          <StatCard label="THIS MONTH" value={bookingTotals.this_month} note="appointments" icon={<Scissors size={17} />} />
          <StatCard label="YOUR TEAM" value={data.staff.filter((person) => person.is_active).length} note="active technicians" icon={<Users size={17} />} />
        </div>

        <section className="dashboard-panel" id="appointments">
          <div className="panel-heading">
            <div><p className="eyebrow">YOUR APPOINTMENTS</p><h2>Studio schedule</h2></div>
            <span className="panel-count">{activeAppointments.length} active</span>
          </div>
          {sortedAppointments.length ? (
            <div className="appointment-table-wrap">
              <table className="appointment-table">
                <thead><tr><th>CLIENT & SERVICE</th><th>DATE & TIME</th><th>TECHNICIAN</th><th>STATUS</th><th>UPDATE</th></tr></thead>
                <tbody>
                  {sortedAppointments.map((appointment) => {
                    const service = one(appointment.services);
                    const staff = one(appointment.staff);
                    const customer = one(appointment.customers);
                    const form = reschedule[appointment.id] ?? {
                      startsAt: localInputValue(new Date(appointment.starts_at)),
                      staffId: staff?.id ?? data.staff[0]?.id ?? "",
                    };
                    return (
                      <tr key={appointment.id}>
                        <td>
                          <strong>{customer?.full_name ?? "Client"}</strong>
                          <span>{service?.name ?? "Service"} · {customer?.phone ?? ""}</span>
                          {customer?.email && <a href={`mailto:${customer.email}`}>{customer.email}</a>}
                        </td>
                        <td>
                          <strong>{formatInTimeZone(appointment.starts_at, data.settings.time_zone)}</strong>
                          <span>{formatDuration(appointment.duration_minutes)} · {formatNaira(appointment.price_ngn)}</span>
                        </td>
                        <td>{staff?.display_name ?? "—"}</td>
                        <td><span className={`status-pill status-${appointment.status}`}>{appointment.status}</span></td>
                        <td>
                          {appointment.status !== "cancelled" ? (
                            <div className="appointment-actions">
                              {appointment.status === "confirmed" && (
                                <button
                                  className="small-action"
                                  disabled={saving}
                                  onClick={() => {
                                    if (window.confirm("Mark this appointment as completed?")) {
                                      void runAction(() => requestApi(`/api/admin/appointments/${appointment.id}`, {
                                        method: "PATCH",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ status: "completed" }),
                                      }), "Appointment marked completed.");
                                    }
                                  }}>
                                  Complete
                                </button>
                              )}
                              <button className="small-action" onClick={() => void runAction(() => requestApi(`/api/admin/appointments/${appointment.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ status: appointment.status === "confirmed" ? "pending" : "confirmed" }),
                              }), appointment.status === "confirmed" ? "Appointment set to pending." : "Appointment confirmed.")}>
                                {appointment.status === "confirmed" ? "Set pending" : "Approve"}
                              </button>
                              <details className="reschedule-details">
                                <summary>Reschedule</summary>
                                <form onSubmit={(event) => {
                                  event.preventDefault();
                                  if (!form.staffId) return;
                                  void runAction(() => requestApi(`/api/admin/appointments/${appointment.id}`, {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      startsAt: localDateTimeToIso(form.startsAt, data.settings.time_zone),
                                      staffId: form.staffId,
                                    }),
                                  }), "Appointment rescheduled.");
                                }}>
                                  <input aria-label="New appointment date and time" type="datetime-local" value={form.startsAt} onChange={(event) => setReschedule({ ...reschedule, [appointment.id]: { ...form, startsAt: event.target.value } })} required />
                                  <select aria-label="Technician" value={form.staffId} onChange={(event) => setReschedule({ ...reschedule, [appointment.id]: { ...form, staffId: event.target.value } })} required>
                                    {data.staff.filter((person) => person.is_active).map((person) => <option key={person.id} value={person.id}>{person.display_name}</option>)}
                                  </select>
                                  <button className="small-action" type="submit">Save time</button>
                                </form>
                              </details>
                              <button className="small-action danger-action" onClick={() => {
                                if (window.confirm("Cancel this appointment and release its time?")) {
                                  void runAction(() => requestApi(`/api/admin/appointments/${appointment.id}`, {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ status: "cancelled" }),
                                  }), "Appointment cancelled; the time is available again.");
                                }
                              }}>Cancel</button>
                            </div>
                          ) : <span className="cancelled-label">Slot released</span>}
                          {appointment.notes && <details className="client-note"><summary>Client note</summary><p>{appointment.notes}</p></details>}
                          {appointment.reference_image_url && <details className="client-note"><summary>Tattoo reference image</summary><p><a href={appointment.reference_image_url} target="_blank" rel="noreferrer">View uploaded image</a></p></details>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="empty-state">No appointments yet. New bookings will appear here.</p>}
          {data.appointmentCount > 50 && (
            <div className="table-pagination">
              <span>Page {appointmentPage + 1} of {pageCount} · {data.appointmentCount} appointments</span>
              <div>
                <button className="small-action" disabled={appointmentPage === 0} onClick={() => setAppointmentPage(appointmentPage - 1)}>Previous</button>
                <button className="small-action" disabled={appointmentPage + 1 >= pageCount} onClick={() => setAppointmentPage(appointmentPage + 1)}>Next</button>
              </div>
            </div>
          )}
        </section>

        <section className="dashboard-panel" id="completed-appointments">
          <div className="panel-heading">
            <div><p className="eyebrow">APPOINTMENT HISTORY</p><h2>Completed appointments</h2></div>
            <span className="panel-count">{data.completedAppointmentCount} completed</span>
          </div>
          {data.completedAppointments.length ? (
            <div className="appointment-table-wrap">
              <table className="appointment-table">
                <thead><tr><th>CLIENT & SERVICE</th><th>DATE & TIME</th><th>TECHNICIAN</th><th>STATUS</th><th>UPDATE</th></tr></thead>
                <tbody>
                  {data.completedAppointments.map((appointment) => {
                    const service = one(appointment.services);
                    const staff = one(appointment.staff);
                    const customer = one(appointment.customers);
                    return (
                      <tr key={appointment.id}>
                        <td>
                          <strong>{customer?.full_name ?? "Client"}</strong>
                          <span>{service?.name ?? "Service"} · {customer?.phone ?? ""}</span>
                          {customer?.email && <a href={`mailto:${customer.email}`}>{customer.email}</a>}
                        </td>
                        <td>
                          <strong>{formatInTimeZone(appointment.starts_at, data.settings.time_zone)}</strong>
                          <span>{formatDuration(appointment.duration_minutes)} · {formatNaira(appointment.price_ngn)}</span>
                        </td>
                        <td>{staff?.display_name ?? "—"}</td>
                        <td><span className="status-pill status-completed">completed</span></td>
                        <td>
                          <button className="small-action" disabled={saving} onClick={() => void runAction(() => requestApi(`/api/admin/appointments/${appointment.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ status: "confirmed" }),
                          }), "Appointment restored to the schedule.")}>
                            Restore to schedule
                          </button>
                          {appointment.notes && <details className="client-note"><summary>Client note</summary><p>{appointment.notes}</p></details>}
                          {appointment.reference_image_url && <details className="client-note"><summary>Tattoo reference image</summary><p><a href={appointment.reference_image_url} target="_blank" rel="noreferrer">View uploaded image</a></p></details>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="empty-state">Completed appointments will appear here.</p>}
          {data.completedAppointmentCount > 50 && (
            <div className="table-pagination">
              <span>Page {completedPage + 1} of {completedPageCount} · {data.completedAppointmentCount} completed appointments</span>
              <div>
                <button className="small-action" disabled={completedPage === 0} onClick={() => setCompletedPage(completedPage - 1)}>Previous</button>
                <button className="small-action" disabled={completedPage + 1 >= completedPageCount} onClick={() => setCompletedPage(completedPage + 1)}>Next</button>
              </div>
            </div>
          )}
        </section>

        <section className="dashboard-panel" id="services">
          <div className="panel-heading">
            <div><p className="eyebrow">TREATMENTS & PRICING</p><h2>Your services</h2></div>
            <span className="panel-count">{data.services.length} listed</span>
          </div>
          <div className="service-admin-list">
            {data.services.map((service) => (
              <ServiceEditor key={`${service.id}-${JSON.stringify(service)}`} service={service} onSave={saveService} onArchive={() => {
                if (window.confirm(`Remove ${service.name} from the public menu? You can restore it within 10 days.`)) {
                  void runAction(() => requestApi(`/api/admin/services/${service.id}`, { method: "DELETE" }), "Service moved to Recently deleted for 10 days.");
                }
              }} />
            ))}
          </div>
          <form className="admin-inline-form service-create-form" onSubmit={addService}>
            <label><span>Category</span><select value={newService.category} onChange={(event) => setNewService({ ...newService, category: event.target.value as typeof newService.category })}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
            <label><span>Service name</span><input value={newService.name} onChange={(event) => setNewService({ ...newService, name: event.target.value })} required placeholder="e.g. Signature gel manicure" /></label>
            <label><span>Price · ₦</span><input min="0" step="1" type="number" value={newService.price} onChange={(event) => setNewService({ ...newService, price: event.target.value })} placeholder="Not set" /></label>
            <label><span>Duration · minutes</span><input min="5" max="720" step="5" type="number" value={newService.duration} onChange={(event) => setNewService({ ...newService, duration: event.target.value })} placeholder="Not set" /></label>
            <label className="service-description-field"><span>Description</span><input maxLength={1000} value={newService.description} onChange={(event) => setNewService({ ...newService, description: event.target.value })} placeholder="A short service description" /></label>
            <button className="button button-dark" disabled={saving} type="submit"><Plus size={15} /> Add service</button>
          </form>
          <div className="deleted-services">
            <div className="deleted-services-heading">
              <div><p className="eyebrow">RESTORE WINDOW · 10 DAYS</p><h3>Recently deleted</h3></div>
              <span>{data.deletedServices.length} restorable</span>
            </div>
            {data.deletedServices.length ? data.deletedServices.map((service) => (
              <article className="deleted-service-row" key={service.id}>
                <div>
                  <strong>{service.name}</strong>
                  <span>{service.category} · {formatNaira(service.price_ngn)} · {formatDuration(service.duration_minutes)}</span>
                  {service.deleted_at && (
                    <small>
                      Restore before {formatInTimeZone(
                        new Date(new Date(service.deleted_at).getTime() + 10 * 24 * 60 * 60 * 1000).toISOString(),
                        data.settings.time_zone,
                      )}
                    </small>
                  )}
                </div>
                <button className="small-action" disabled={saving} onClick={() => void restoreService(service)}>Restore service</button>
              </article>
            )) : <p className="empty-state">Services you remove can be restored here for 10 days.</p>}
          </div>
        </section>

        <section className="dashboard-panel" id="availability">
          <div className="panel-heading">
            <div><p className="eyebrow">PEOPLE & AVAILABILITY</p><h2>Your team & opening hours</h2></div>
            <Settings2 size={18} />
          </div>
          <div className="team-grid">
            <div>
              <h3>Technicians</h3>
              {data.staff.length ? data.staff.map((person) => (
                <div className="staff-row" key={person.id}>
                  <span><strong>{person.display_name}</strong><small>{person.is_active ? "Active" : "Inactive"}</small></span>
                  {person.is_active && <button className="icon-action danger-action" aria-label={`Deactivate ${person.display_name}`} onClick={() => {
                    if (window.confirm(`Deactivate ${person.display_name}? Their future appointments remain in the history.`)) {
                      void runAction(() => requestApi(`/api/admin/staff/${person.id}`, { method: "DELETE" }), "Technician deactivated.");
                    }
                  }}><Trash2 size={14} /></button>}
                </div>
              )) : <p className="empty-state compact">Add a technician to enable appointment booking.</p>}
              <form className="admin-inline-form" onSubmit={addStaff}>
                <label><span>Add technician</span><input value={newStaff} onChange={(event) => setNewStaff(event.target.value)} required placeholder="Name shown to the studio" /></label>
                <button className="button button-dark" disabled={saving} type="submit"><Plus size={15} /> Add</button>
              </form>
            </div>
            <div>
              <h3>Weekly opening hours</h3>
              {data.availability.map((hours) => (
                <div className="hours-row" key={hours.id}>
                  <span>{data.staff.find((person) => person.id === hours.staff_id)?.display_name ?? "Technician"} · {weekdays[hours.weekday]}</span>
                  <strong>{hours.opens_at.slice(0, 5)} — {hours.closes_at.slice(0, 5)}</strong>
                  <button className="icon-action danger-action" aria-label={`Remove ${weekdays[hours.weekday]} hours`} onClick={() => void runAction(() => requestApi(`/api/admin/availability/${hours.id}`, { method: "DELETE" }), "Opening hours removed.")}><Trash2 size={13} /></button>
                </div>
              ))}
              <form className="hours-form" onSubmit={saveHours}>
                <label><span>Technician</span><select value={hoursDraft.staffId} onChange={(event) => setHoursDraft({ ...hoursDraft, staffId: event.target.value })} required>{data.staff.filter((person) => person.is_active).map((person) => <option key={person.id} value={person.id}>{person.display_name}</option>)}</select></label>
                <label><span>Day</span><select value={hoursDraft.weekday} onChange={(event) => setHoursDraft({ ...hoursDraft, weekday: event.target.value })}>{weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
                <label><span>Opens</span><input type="time" value={hoursDraft.opensAt} onChange={(event) => setHoursDraft({ ...hoursDraft, opensAt: event.target.value })} required /></label>
                <label><span>Closes</span><input type="time" value={hoursDraft.closesAt} onChange={(event) => setHoursDraft({ ...hoursDraft, closesAt: event.target.value })} required /></label>
                <button className="button button-dark" disabled={!data.staff.some((person) => person.is_active) || saving} type="submit"><Check size={14} /> Save hours</button>
              </form>
            </div>
          </div>
          <form className="admin-inline-form settings-form" onSubmit={(event) => {
            event.preventDefault();
            if (!data) return;
            void runAction(() => requestApi("/api/admin/business", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(data.settings),
            }), "Business settings saved.");
          }}>
            <label><span>Studio time zone</span><input value={data.settings.time_zone} onChange={(event) => setData({ ...data, settings: { ...data.settings, time_zone: event.target.value } })} required /></label>
            <label><span>Appointment start interval · min</span><input type="number" min="5" max="180" step="5" value={data.settings.slot_interval_minutes} onChange={(event) => setData({ ...data, settings: { ...data.settings, slot_interval_minutes: Number(event.target.value) } })} required /></label>
            <button className="button button-dark" disabled={saving} type="submit"><Check size={14} /> Save settings</button>
          </form>
          <form className="admin-inline-form block-form" onSubmit={addBlock}>
            <label><span>Block technician</span><select value={blockDraft.staffId} onChange={(event) => setBlockDraft({ ...blockDraft, staffId: event.target.value })}><option value="">All technicians</option>{data.staff.filter((person) => person.is_active).map((person) => <option key={person.id} value={person.id}>{person.display_name}</option>)}</select></label>
            <label><span>From · studio time</span><input type="datetime-local" value={blockDraft.startsAt} onChange={(event) => setBlockDraft({ ...blockDraft, startsAt: event.target.value })} required /></label>
            <label><span>Until · studio time</span><input type="datetime-local" value={blockDraft.endsAt} onChange={(event) => setBlockDraft({ ...blockDraft, endsAt: event.target.value })} required /></label>
            <label><span>Reason</span><input value={blockDraft.reason} onChange={(event) => setBlockDraft({ ...blockDraft, reason: event.target.value })} placeholder="Holiday, break, etc." /></label>
            <button className="button button-dark" disabled={saving} type="submit"><Plus size={14} /> Block time</button>
          </form>
          {data.blockedPeriods.map((block) => (
            <div className="block-row" key={block.id}>
              <span>{block.reason || "Unavailable"} · {block.staff_id ? data.staff.find((person) => person.id === block.staff_id)?.display_name : "All technicians"}</span>
              <strong>{formatInTimeZone(block.starts_at, data.settings.time_zone)} — {formatInTimeZone(block.ends_at, data.settings.time_zone)}</strong>
              <button className="icon-action danger-action" aria-label="Remove blocked time" onClick={() => void runAction(() => requestApi(`/api/admin/blocks/${block.id}`, { method: "DELETE" }), "Blocked time removed.")}><Trash2 size={13} /></button>
            </div>
          ))}
        </section>

        <section className="dashboard-panel" id="gallery">
          <div className="panel-heading">
            <div><p className="eyebrow">YOUR STUDIO STORIES</p><h2>Gallery</h2></div>
            <ImagePlus size={18} />
          </div>
          <form className="admin-inline-form gallery-upload-form" onSubmit={addGalleryImage}>
            <label><span>Choose an image · JPG, PNG or WebP, max 5 MB</span><input id="gallery-file" accept="image/jpeg,image/png,image/webp" type="file" onChange={(event: ChangeEvent<HTMLInputElement>) => setGalleryFile(event.target.files?.[0] ?? null)} required /></label>
            <label><span>Category</span><select value={galleryCategory} onChange={(event) => setGalleryCategory(event.target.value as typeof galleryCategory)}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
            <label><span>Image description</span><input maxLength={200} value={galleryAlt} onChange={(event) => setGalleryAlt(event.target.value)} placeholder="Accessible description" /></label>
            <button className="button button-dark" disabled={saving} type="submit"><ImagePlus size={15} /> Upload image</button>
          </form>
          {data.gallery.length ? (
            <div className="admin-gallery-grid">
              {data.gallery.map((image) => (
                <article className="admin-gallery-card" key={image.id}>
                  <div className="admin-gallery-image" role="img" aria-label={image.alt_text} style={{ backgroundImage: `url("${image.image_url}")` }} />
                  <div><span>{image.category}</span><button className="icon-action danger-action" aria-label="Remove image" onClick={() => void runAction(() => requestApi(`/api/admin/gallery/${image.id}`, { method: "DELETE" }), "Image removed from gallery.")}><Trash2 size={14} /></button></div>
                </article>
              ))}
            </div>
          ) : <p className="empty-state">Your uploaded images will appear here and on the public gallery.</p>}
        </section>
      </div>
      <footer className="dashboard-footer">Aesthetics by Kel · Akure, Ondo State, Nigeria</footer>
    </main>
  );
}

function StatCard({ label, value, note, icon }: { label: string; value: number; note: string; icon: ReactNode }) {
  return <article className="dashboard-stat"><span className="stat-icon">{icon}</span><span className="stat-label">{label}</span><strong>{value}</strong><small>{note}</small></article>;
}

function ServiceEditor({ service, onSave, onArchive }: { service: ServiceRow; onSave: (service: ServiceRow) => Promise<void>; onArchive: () => void }) {
  const [draft, setDraft] = useState(service);
  return (
    <div className={draft.is_active ? "service-admin-row" : "service-admin-row is-inactive"}>
      <label><span>Service name</span><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
      <label><span>Category</span><select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value as ServiceRow["category"] })}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
      <label><span>Price · ₦</span><input min="0" step="1" type="number" value={draft.price_ngn ?? ""} onChange={(event) => setDraft({ ...draft, price_ngn: event.target.value ? Number(event.target.value) : null })} placeholder="Not set" /></label>
      <label><span>Duration · min</span><input min="5" max="720" step="5" type="number" value={draft.duration_minutes ?? ""} onChange={(event) => setDraft({ ...draft, duration_minutes: event.target.value ? Number(event.target.value) : null })} placeholder="Not set" /></label>
      <label className="service-description-field"><span>Description</span><input value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
      <div className="service-admin-actions">
        <button className="small-action" onClick={() => void onSave(draft)}>Save</button>
        {draft.is_active && <button className="icon-action danger-action" aria-label={`Archive ${draft.name}`} onClick={onArchive}><Trash2 size={14} /></button>}
      </div>
    </div>
  );
}
