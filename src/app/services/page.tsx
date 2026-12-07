import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ServicesSection } from "@/app/components/services-section";
import { SiteHeader } from "@/app/components/site-header";

export const metadata: Metadata = {
  title: "Beauty Services | Aesthetics by Kel",
  description: "Explore lash extensions, manicure, pedicure and tattoo services at Aesthetics by Kel in Akure.",
};

export default function ServicesPage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="subpage-hero services-subpage-hero">
          <p className="eyebrow"><span /> A BEAUTY STUDIO IN AKURE</p>
          <h1>Thoughtful treatments.<br /><em>Beautifully you.</em></h1>
          <p>Explore our lash, manicure, pedicure and tattoo services, with details and pricing set by the studio.</p>
        </section>
        <ServicesSection fullPage />
        <section className="subpage-cta">
          <p className="eyebrow"><span /> YOUR NEXT LITTLE RITUAL</p>
          <h2>Found your <em>treatment?</em></h2>
          <Link className="button button-gold" href="/#booking">Book an appointment <ArrowRight size={15} /></Link>
        </section>
      </main>
      <footer className="site-footer">
        <Link className="brand-lockup footer-brand" href="/">
          <span className="brand-monogram">K</span>
          <span><span className="brand-name">Aesthetics <i>by</i> Kel</span><span className="brand-caption">BEAUTY · AKURE</span></span>
        </Link>
        <span className="footer-note">A little beauty. A lot of care.</span>
        <Link className="footer-admin-link" href="/admin/login">Studio admin</Link>
        <span className="copyright">© {new Date().getFullYear()} Aesthetics by Kel</span>
      </footer>
    </>
  );
}
