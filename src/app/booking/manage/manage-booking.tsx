"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react";
import type { AvailableSlot } from "@/lib/types";
import { formatDuration, formatNaira } from "@/lib/format";
import { dateKeyInTimeZone } from "@/lib/date-time";

type AppointmentInfo = {
  id: string;
  service_id: string;
  starts_at: string;
  status: string;
  duration_minutes: number;
  price_ngn: number | null;
  service_name: string;
};

function todayValue() {
  return dateKeyInTimeZone(new Date(), "Africa/Lagos");
}

export default function ManageBookingPage() {
  const search = useSearchParams();
  const id = search.get("id") ?? "";
  const token = search.get("token") ?? "";
  const [appointment, setAppointment] = useState<AppointmentInfo | null>(null);
  const [date, setDate] = useState(todayValue);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [selectedTime, setSelectedTime] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const missingLink = !id || !token;

  useEffect(() => {
    if (!id || !token) {
      return;
    }
    fetch(`/api/appointments/manage/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`)
      .then(async (response) => {
        const result = await response.json() as { appointment?: AppointmentInfo; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Appointment could not be loaded.");
        setAppointment(result.appointment ?? null);
      })
      .catch((error: unknown) => setErrorMessage(error instanceof Error ? error.message : "Appointment could not be loaded."))
      .finally(() => setLoading(false));
  }, [id, token]);

  useEffect(() => {
    if (!appointment || !["pending", "confirmed"].includes(appointment.status) || !date) return;
    const controller = new AbortController();
    fetch(`/api/availability?serviceId=${encodeURIComponent(appointment.service_id)}&date=${encodeURIComponent(date)}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { slots?: AvailableSlot[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Availability could not be loaded.");
        setSlots(result.slots ?? []);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setErrorMessage(error instanceof Error ? error.message : "Availability could not be loaded.");
        }
      });
    return () => controller.abort();
  }, [appointment, date]);

  async function update(action: "cancel" | "reschedule") {
    setSaving(true);
    setErrorMessage("");
    const response = await fetch("/api/appointments/manage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, appointmentId: id, token, ...(action === "reschedule" ? { startsAt: selectedTime } : {}) }),
    }).catch(() => null);
    if (!response) {
      setErrorMessage("We could not reach the appointment service. Please try again.");
      setSaving(false);
      return;
    }
    const result = await response.json() as { error?: string; success?: boolean; emailSent?: boolean; emailNotice?: string | null };
    if (!response.ok) {
      setErrorMessage(result.error ?? "Your appointment could not be updated.");
      setSaving(false);
      return;
    }
    const actionNotice = action === "cancel"
      ? "Your appointment is cancelled. Its time is now available."
      : "Your appointment has been rescheduled.";
    setNotice(result.emailSent === false && result.emailNotice
      ? `${actionNotice} ${result.emailNotice}`
      : actionNotice);
    setAppointment((current) => current && action === "cancel"
      ? { ...current, status: "cancelled" }
      : current ? { ...current, starts_at: selectedTime } : null);
    setSelectedTime("");
    setSaving(false);
  }

  return (
    <main className="manage-page">
      <header className="manage-header">
        <Link className="brand-lockup" href="/">
          <span className="brand-monogram">K</span>
          <span><span className="brand-name">Aesthetics <i>by</i> Kel</span><span className="brand-caption">BEAUTY · AKURE</span></span>
        </Link>
      </header>
      <section className="manage-card">
        <Link className="manage-back" href="/"><ArrowLeft size={14} /> Return to the studio</Link>
        {missingLink ? <p className="form-error" role="alert">This appointment link is incomplete.</p> : loading ? <p className="manage-loading"><LoaderCircle className="spin" size={18} /> Loading your appointment</p> : (
          <>
            <p className="eyebrow"><span /> APPOINTMENT DETAILS</p>
            <h1>A little time<br />for <em>you.</em></h1>
            {appointment && (
              <>
                <div className="manage-summary">
                  <span>{appointment.service_name}</span>
                  <strong>{new Intl.DateTimeFormat("en-NG", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(appointment.starts_at))}</strong>
                  <small>{formatDuration(appointment.duration_minutes)} · {formatNaira(appointment.price_ngn)}</small>
                  <small className={`status-pill status-${appointment.status}`}>{appointment.status}</small>
                </div>
                {["pending", "confirmed"].includes(appointment.status) && (
                  <>
                    <div className="manage-reschedule">
                      <label className="field">
                        <span>Choose a new date</span>
                        <input type="date" min={todayValue()} value={date} onChange={(event) => { setDate(event.target.value); setSlots([]); setSelectedTime(""); }} />
                      </label>
                      <div className="manage-slots">
                        <span>Available times</span>
                        <div className="slot-list">
                          {slots.map((slot) => (
                            <button type="button" className={selectedTime === slot.starts_at ? "time-slot selected" : "time-slot"} key={slot.starts_at} onClick={() => setSelectedTime(slot.starts_at)}>
                              {new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" }).format(new Date(slot.starts_at))}
                            </button>
                          ))}
                          {!slots.length && <small>No times are available on this date.</small>}
                        </div>
                      </div>
                      <button className="button button-gold" disabled={!selectedTime || saving} onClick={() => void update("reschedule")}>
                        {saving ? <LoaderCircle className="spin" size={15} /> : <>Reschedule appointment <ArrowRight size={15} /></>}
                      </button>
                    </div>
                    <button className="manage-cancel" disabled={saving} onClick={() => {
                      if (window.confirm("Cancel your appointment? The time will be released for someone else.")) void update("cancel");
                    }}>Cancel this appointment</button>
                  </>
                )}
                {appointment.status === "completed" && (
                  <p className="manage-notice">This appointment has been completed and can no longer be changed.</p>
                )}
              </>
            )}
            {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
            {notice && <p className="manage-notice" role="status">{notice}</p>}
          </>
        )}
      </section>
    </main>
  );
}
