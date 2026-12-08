"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Eye, Hand, PenTool, Sparkles } from "lucide-react";
import { formatNaira } from "@/lib/format";
import type { Service } from "@/lib/types";

const categories = [
  {
    name: "LASH EXTENSIONS",
    intro: "A considered finish, tailored to bring out the beauty that is already yours.",
    icon: Eye,
    fallback: ["Classic lashes", "Hybrid lashes", "Volume lashes", "Lash refills"],
  },
  {
    name: "MANICURE",
    intro: "Beautifully cared-for hands, finished with a little something special.",
    icon: Hand,
    fallback: ["Basic manicure", "Gel manicure", "Nail art", "Nail grooming"],
  },
  {
    name: "PEDICURE",
    intro: "A restorative moment for softer, polished, beautifully cared-for feet.",
    icon: Sparkles,
    fallback: ["Basic pedicure", "Spa pedicure", "Foot exfoliation", "Nail polishing"],
  },
  {
    name: "TATTOO",
    intro: "Thoughtful, custom tattoo artistry made personal to you.",
    icon: PenTool,
    fallback: [],
  },
] as const;

export function ServicesSection({ fullPage = false }: { fullPage?: boolean }) {
  const [services, setServices] = useState<Service[] | null>(null);
  const visibleCategories = fullPage ? categories : categories.slice(0, 3);

  useEffect(() => {
    fetch("/api/services")
      .then(async (response) => {
        if (!response.ok) throw new Error("Services are being prepared for online booking.");
        const result = await response.json() as { services: Service[] };
        setServices(result.services);
      })
      .catch(() => setServices([]));
  }, []);

  return (
    <section className={`section services-section${fullPage ? " services-page-section" : ""}`} id="services">
      <div className="section-heading">
        <p className="eyebrow"><span /> {fullPage ? "THE AESTHETICS BY KEL MENU" : "THE ART OF SELF-CARE"}</p>
        <h2>{fullPage ? <>Treatments made<br /><em>for you.</em></> : <>Thoughtful care.<br /><em>Beautifully you.</em></>}</h2>
        <p className="section-intro">{fullPage
          ? "Explore our lash, manicure, pedicure and tattoo treatments. Prices and appointment times are set by the studio."
          : "Every detail is considered, every visit is yours. Discover the little rituals that make you feel like yourself again."}</p>
      </div>
      <div className="service-grid">
        {visibleCategories.map((category, index) => {
          const Icon = category.icon;
          const allItems = services?.length
            ? services.filter((service) => service.category === category.name)
            : category.fallback.map((name) => ({
              id: name,
              name,
              category: category.name,
              description: "",
              price_ngn: null,
              duration_minutes: null,
              is_active: true,
            }));
          const showAllLashServices = fullPage || category.name !== "LASH EXTENSIONS";
          const items = showAllLashServices ? allItems : allItems.slice(0, 2);
          const categorySlug = category.name.toLowerCase().replace(/ /g, "-");
          return (
            <article className={`service-card service-card-${index + 1}`} id={`service-${categorySlug}`} key={category.name}>
              <div className="service-card-top">
                <span className="service-icon"><Icon size={20} strokeWidth={1.4} /></span>
                <span className="service-index">0{index + 1}</span>
              </div>
              <h3>{category.name}</h3>
              <p className="service-intro">{category.intro}</p>
              <ul>
                {items.map((service) => (
                  <li key={service.id}>
                    <span>{service.name}</span>
                    <span className="service-price">{formatNaira(service.price_ngn)}</span>
                  </li>
                ))}
              </ul>
              {!showAllLashServices && allItems.length > items.length && (
                <Link className="text-link" href={`/services#service-${categorySlug}`}>
                  More lash services <ArrowUpRight size={14} />
                </Link>
              )}
              <Link className="text-link" href="/#booking">Explore & book <ArrowUpRight size={14} /></Link>
            </article>
          );
        })}
      </div>
      {services?.length === 0 && (
        <p className="setup-note">Service details, prices and durations will be updated by the studio before online appointments open.</p>
      )}
      {services?.some((service) => service.duration_minutes) && (
        <p className="service-note">Appointment durations vary by service. The current details are shown when you book.</p>
      )}
      {!fullPage && (
        <Link className="button button-dark services-view-all" href="/services">View all services <ArrowUpRight size={15} /></Link>
      )}
    </section>
  );
}
