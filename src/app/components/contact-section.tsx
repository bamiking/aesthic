"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Camera, MapPin } from "lucide-react";

type BusinessHours = { weekday: number; opens_at: string; closes_at: string };
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function ContactSection() {
  const [hours, setHours] = useState<BusinessHours[]>([]);

  useEffect(() => {
    fetch("/api/business")
      .then(async (response) => {
        const result = await response.json() as { hours?: BusinessHours[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Business hours could not be loaded.");
        setHours(result.hours ?? []);
      })
      .catch((error: unknown) => console.error("Business information request failed:", error));
  }, []);

  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "");
  const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE;
  const instagramUrl = process.env.NEXT_PUBLIC_INSTAGRAM_URL;
  const hoursByDay = weekdays.map((day, weekday) => ({
    day,
    ranges: hours.filter((item) => item.weekday === weekday)
      .map((item) => `${item.opens_at.slice(0, 5)}–${item.closes_at.slice(0, 5)}`),
  })).filter((item) => item.ranges.length > 0);

  return (
    <section className="contact-section" id="contact">
      <div className="contact-intro">
        <p className="eyebrow"><span /> WE’D LOVE TO WELCOME YOU</p>
        <h2>Find your way<br />to <em>feeling lovely.</em></h2>
        <p>We’re here for your questions, your next appointment and all the little details in between.</p>
      </div>
      <div className="contact-details">
        <div className="contact-item">
          <span className="contact-label">COME FIND US</span>
          <p>Akure, Ondo State<br />Nigeria</p>
          <span className="contact-extra"><MapPin size={13} /> Location details to be added</span>
        </div>
        <div className="contact-item">
          <span className="contact-label">SAY HELLO</span>
          {phone ? <a className="contact-phone" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a> : <p>Phone number to be added</p>}
          {whatsappNumber ? (
            <a className="whatsapp-link" href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">Message us on WhatsApp <ArrowRight size={14} /></a>
          ) : <button className="whatsapp-link" type="button" disabled>WhatsApp contact details to be added</button>}
        </div>
        <div className="contact-item">
          <span className="contact-label">FOLLOW ALONG</span>
          {instagramUrl
            ? <a className="instagram-link" href={instagramUrl} target="_blank" rel="noreferrer"><Camera size={16} /> Instagram</a>
            : <p>Instagram details to be added</p>}
        </div>
        <div className="contact-item">
          <span className="contact-label">WHEN TO VISIT</span>
          {hoursByDay.length ? (
            <ul className="opening-hours">
              {hoursByDay.map((item) => <li key={item.day}><span>{item.day}</span><strong>{item.ranges.join(" · ")}</strong></li>)}
            </ul>
          ) : <p>By appointment<br />Opening hours to be confirmed</p>}
        </div>
      </div>
    </section>
  );
}
