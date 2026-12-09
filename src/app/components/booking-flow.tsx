"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Clock3, LoaderCircle, Sparkles } from "lucide-react";
import { formatDuration, formatNaira } from "@/lib/format";
import { dateKeyInTimeZone } from "@/lib/date-time";
import type { AvailableSlot, Service } from "@/lib/types";

type BookingResult = {
  appointmentId: string;
  manageToken: string;
  manageUrl: string;
  startsAt: string;
  serviceName: string;
  emailSent: boolean;
  emailNotice: string | null;
};

const fallbackServiceNames = [
  "Classic lashes", "Hybrid lashes", "Volume lashes", "Lash refills",
  "Basic manicure", "Gel manicure", "Nail art", "Nail grooming",
  "Basic pedicure", "Spa pedicure", "Foot exfoliation", "Nail polishing",
];

function localDateValue() {
  return dateKeyInTimeZone(new Date(), "Africa/Lagos");
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-NG", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

export function BookingFlow() {
  const [services, setServices] = useState<Service[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState(localDateValue);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [selectedTime, setSelectedTime] = useState("");
  const [availabilityMessage, setAvailabilityMessage] = useState("Choose a service and date to see available times.");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [booking, setBooking] = useState<BookingResult | null>(null);
  const [details, setDetails] = useState({ fullName: "", phone: "", email: "", notes: "" });
  const [referenceImage, setReferenceImage] = useState<File | null>(null);
  const [policiesAccepted, setPoliciesAccepted] = useState(false);

  useEffect(() => {
    fetch("/api/services")
      .then(async (response) => {
        if (!response.ok) throw new Error("Online booking is temporarily unavailable.");
        const result = await response.json() as { services: Service[]; configured: boolean; setupMessage?: string };
        setServices(result.services);
        if (!result.configured) setAvailabilityMessage(result.setupMessage ?? "Online booking is being set up.");
      })
      .catch((error: unknown) => {
        setAvailabilityMessage(error instanceof Error ? error.message : "Online booking is temporarily unavailable.");
      });
  }, []);

  const selectedService = useMemo(
    () => services.find((service) => service.id === serviceId) ?? null,
    [services, serviceId],
  );

  useEffect(() => {
    if (!selectedService || !date || !selectedService.duration_minutes) {
      return;
    }

    const controller = new AbortController();
    fetch(`/api/availability?serviceId=${encodeURIComponent(serviceId)}&date=${encodeURIComponent(date)}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { slots?: AvailableSlot[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Availability could not be loaded.");
        setSlots(result.slots ?? []);
        setAvailabilityMessage(result.slots?.length ? "" : "No available times on this date. Please try another day.");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setSlots([]);
        setAvailabilityMessage(error instanceof Error ? error.message : "Availability could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSlots(false);
      });
    return () => controller.abort();
  }, [selectedService, serviceId, date]);

  async function submitBooking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedService || !selectedTime) {
      setErrorMessage("Choose a service and an available time first.");
      return;
    }
    if (!reviewing) {
      setReviewing(true);
      setErrorMessage("");
      return;
    }
    setSubmitting(true);
    setErrorMessage("");
    const formData = new FormData();
    formData.set("serviceId", serviceId);
    formData.set("startsAt", selectedTime);
    formData.set("fullName", details.fullName);
    formData.set("phone", details.phone);
    formData.set("email", details.email);
    formData.set("notes", details.notes);
    formData.set("policiesAccepted", String(policiesAccepted));
    if (referenceImage) formData.set("referenceImage", referenceImage);
    const response = await fetch("/api/appointments", {
      method: "POST",
      body: formData,
    }).catch(() => null);
    if (!response) {
      setErrorMessage("We could not reach the booking service. Please try again.");
      setSubmitting(false);
      return;
    }
    const result = await response.json() as BookingResult & { error?: string };
    if (!response.ok) {
      setErrorMessage(result.error ?? "Your appointment could not be saved.");
      if (response.status === 409) {
        setSelectedTime("");
        const refresh = await fetch(`/api/availability?serviceId=${encodeURIComponent(serviceId)}&date=${encodeURIComponent(date)}`);
        if (refresh.ok) {
          const update = await refresh.json() as { slots: AvailableSlot[] };
          setSlots(update.slots);
        }
      }
      setSubmitting(false);
      return;
    }
    setBooking(result);
    setSubmitting(false);
  }

  if (booking) {
    return (
      <div className="booking-success" role="status">
        <span className="success-icon"><Check size={24} /></span>
        <p className="eyebrow"><span /> APPOINTMENT CONFIRMED</p>
        <h3>Your moment is <em>reserved.</em></h3>
        <p className="success-copy">Your {booking.serviceName} appointment is booked for {new Intl.DateTimeFormat("en-NG", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(booking.startsAt))}.</p>
        <p className="success-subcopy">{booking.emailSent ? "A confirmation email is on its way." : booking.emailNotice ?? "Your booking is saved. Keep this link to manage your appointment."}</p>
        <a className="button button-outline" href={booking.manageUrl}>Manage your appointment <ArrowRight size={16} /></a>
      </div>
    );
  }

  return (
    <form className="booking-form" onSubmit={submitBooking}>
      <div className="booking-form-heading">
        <span className="booking-step"><Sparkles size={16} /></span>
        <div>
          <p className="eyebrow">YOUR LITTLE MOMENT</p>
          <h3>Let’s find your <em>time.</em></h3>
        </div>
      </div>
      <div className="booking-grid">
        <label className="field">
          <span>01 · Select a service</span>
          <select required value={serviceId} onChange={(event) => {
            const nextId = event.target.value;
            setServiceId(nextId);
            setSlots([]);
            setSelectedTime("");
            setLoadingSlots(Boolean(services.find((service) => service.id === nextId)?.duration_minutes));
            setAvailabilityMessage("");
          }}>
            <option value="">Choose your treatment</option>
            {services.map((service) => (
              <option key={service.id} value={service.id} disabled={!service.duration_minutes}>
                {service.name}{!service.duration_minutes ? " — online booking soon" : ""}
              </option>
            ))}
          </select>
          {services.length === 0 && (
            <span className="field-hint">
              {availabilityMessage || `Online booking is being prepared for: ${fallbackServiceNames.slice(0, 3).join(", ")} and more.`}
            </span>
          )}
        </label>
        {selectedService && (
          <div className="selected-service-summary">
            <span>{formatNaira(selectedService.price_ngn)}</span>
            <span><Clock3 size={14} /> {formatDuration(selectedService.duration_minutes)}</span>
          </div>
        )}
        <label className="field">
          <span>02 · Choose a date</span>
          <input type="date" min={localDateValue()} value={date} onChange={(event) => {
            setDate(event.target.value);
            setSlots([]);
            setSelectedTime("");
            setLoadingSlots(Boolean(selectedService?.duration_minutes));
            setAvailabilityMessage("");
          }} required />
        </label>
        <div className="field slot-field">
          <span>03 · Choose a time</span>
          {loadingSlots ? (
            <p className="slot-message"><LoaderCircle className="spin" size={16} /> Finding your time</p>
          ) : slots.length ? (
            <div className="slot-list">
              {slots.map((slot) => (
                <button
                  type="button"
                  className={selectedTime === slot.starts_at ? "time-slot selected" : "time-slot"}
                  key={slot.starts_at}
                  onClick={() => setSelectedTime(slot.starts_at)}
                >
                  {formatTime(slot.starts_at)}
                </button>
              ))}
            </div>
          ) : <p className="slot-message">{selectedService && !selectedService.duration_minutes
            ? "This service is not available for online booking yet."
            : availabilityMessage || "Choose a service and date to see available times."}</p>}
        </div>
      </div>
      <div className="booking-divider" />
      <p className="booking-contact-label">A few details, so we can welcome you properly.</p>
      <div className="booking-grid contact-grid">
        <label className="field">
          <span>Your full name</span>
          <input autoComplete="name" minLength={2} maxLength={120} required value={details.fullName} onChange={(event) => setDetails({ ...details, fullName: event.target.value })} placeholder="How should we address you?" />
        </label>
        <label className="field">
          <span>Phone number</span>
          <input autoComplete="tel" type="tel" minLength={7} maxLength={32} required value={details.phone} onChange={(event) => setDetails({ ...details, phone: event.target.value })} placeholder="Your best contact number" />
        </label>
        <label className="field">
          <span>Email address</span>
          <input autoComplete="email" type="email" maxLength={254} required value={details.email} onChange={(event) => setDetails({ ...details, email: event.target.value })} placeholder="you@example.com" />
        </label>
        <label className="field">
          <span>Additional note <small>OPTIONAL</small></span>
          <textarea maxLength={1000} value={details.notes} onChange={(event) => setDetails({ ...details, notes: event.target.value })} placeholder="Anything you would like us to know?" />
        </label>
        <label className="field reference-image-field">
          <span>Tattoo reference image <small>OPTIONAL · JPG, PNG OR WEBP · MAX 5 MB</small></span>
          <input accept="image/jpeg,image/png,image/webp" type="file" onChange={(event) => setReferenceImage(event.target.files?.[0] ?? null)} />
          {referenceImage && <span className="field-hint">Selected: {referenceImage.name}</span>}
        </label>
      </div>
      <section className="booking-policies" aria-labelledby="booking-policies-heading">
        <h4 id="booking-policies-heading">A few studio policies</h4>
        <ul>
          <li><strong>Cancellation:</strong> Please cancel at least 24 hours before your appointment.</li>
          <li><strong>Late arrivals:</strong> A 15-minute grace period is allowed; later arrivals may need to be rescheduled.</li>
          <li><strong>Rescheduling:</strong> One reschedule is allowed with at least 24 hours’ notice.</li>
        </ul>
        <label className="policy-acceptance">
          <input type="checkbox" required checked={policiesAccepted} onChange={(event) => setPoliciesAccepted(event.target.checked)} />
          <span>I have read and agree to these booking policies.</span>
        </label>
      </section>
      {reviewing && selectedService && (
        <section className="booking-review" aria-label="Review appointment details">
          <div className="booking-review-title">
            <span>04 · YOUR APPOINTMENT</span>
            <strong>Review the details</strong>
          </div>
          <dl>
            <div><dt>Treatment</dt><dd>{selectedService.name}</dd></div>
            <div><dt>Date & time</dt><dd>{new Intl.DateTimeFormat("en-NG", { dateStyle: "full", timeZone: "Africa/Lagos" }).format(new Date(`${date}T12:00:00`))} · {formatTime(selectedTime)}</dd></div>
            <div><dt>Duration & price</dt><dd>{formatDuration(selectedService.duration_minutes)} · {formatNaira(selectedService.price_ngn)}</dd></div>
            <div><dt>Your name</dt><dd>{details.fullName}</dd></div>
            <div><dt>Phone</dt><dd>{details.phone}</dd></div>
            <div><dt>Email</dt><dd>{details.email}</dd></div>
            {details.notes && <div><dt>Notes</dt><dd>{details.notes}</dd></div>}
            {referenceImage && <div><dt>Tattoo reference</dt><dd>{referenceImage.name}</dd></div>}
          </dl>
        </section>
      )}
      <div className="booking-submit-row">
        <p>{reviewing ? "Your appointment is only confirmed once it has been securely saved." : "By booking, you reserve a private moment just for you."}</p>
        <button className="button button-gold" disabled={submitting || !selectedTime} type="submit">
          {submitting
            ? <><LoaderCircle className="spin" size={16} /> Securing your time</>
            : reviewing ? <>Confirm appointment <ArrowRight size={16} /></> : <>Review appointment <ArrowRight size={16} /></>}
        </button>
      </div>
      {reviewing && <button className="booking-edit-button" type="button" onClick={() => setReviewing(false)}>Edit appointment details</button>}
      {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
    </form>
  );
}
