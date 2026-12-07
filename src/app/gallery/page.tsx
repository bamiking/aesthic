import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GallerySection } from "@/app/components/gallery-section";
import { SiteHeader } from "@/app/components/site-header";

export const metadata: Metadata = {
  title: "Beauty Gallery | Aesthetics by Kel",
  description: "Browse lash, manicure and pedicure looks from Aesthetics by Kel in Akure.",
};

export default function GalleryPage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="subpage-hero gallery-subpage-hero">
          <p className="eyebrow"><span /> A LITTLE INSPIRATION</p>
          <h1>Beauty in the<br /><em>details.</em></h1>
          <p>Browse the looks and details we love creating at the studio.</p>
        </section>
        <GallerySection fullPage />
        <section className="subpage-cta">
          <p className="eyebrow"><span /> READY FOR YOUR OWN LOOK?</p>
          <h2>Your moment is <em>waiting.</em></h2>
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
