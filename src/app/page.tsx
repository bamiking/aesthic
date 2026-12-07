import { ArrowDown, ArrowRight, MapPin, Sparkles } from "lucide-react";
import { SiteHeader } from "@/app/components/site-header";
import { ServicesSection } from "@/app/components/services-section";
import { GallerySection } from "@/app/components/gallery-section";
import { BookingFlow } from "@/app/components/booking-flow";
import { ContactSection } from "@/app/components/contact-section";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="hero">
          <div className="hero-image" role="img" aria-label="A calm, elegant beauty studio" />
          <div className="hero-shade" />
          <div className="hero-content">
            <p className="hero-kicker"><span /> A BEAUTY STUDIO IN AKURE <span /></p>
            <h1>A Touch of Elegance.<br /><em>A Timeless Beauty.</em></h1>
            <p className="hero-copy">A little space to slow down, feel cared for and leave feeling beautifully, unmistakably you.</p>
            <a href="#booking" className="button button-gold">Book an appointment <ArrowRight size={16} /></a>
            <a className="hero-scroll" href="#about"><span>SCROLL TO DISCOVER</span><ArrowDown size={14} /></a>
          </div>
          <div className="hero-stamp"><span>THE ART OF</span><Sparkles size={17} /><span>SELF-CARE</span></div>
        </section>

        <section className="intro-section" id="about">
          <div className="intro-mark">K</div>
          <div className="intro-copy">
            <p className="eyebrow"><span /> A WELCOME FROM KEL</p>
            <h2>Beauty should feel<br />like <em>coming home.</em></h2>
            <p>Aesthetics by Kel is a beauty studio shaped by care, craft and a belief that feeling good in your own skin is always in style. From considered lash artistry to beautifully finished hands and feet, each visit is personal, unhurried and all about you.</p>
            <p className="intro-signature">With care, Kel <span>✳</span></p>
          </div>
          <div className="intro-photo" role="img" aria-label="A quiet moment of beauty and self-care" />
          <div className="intro-location"><MapPin size={14} /> AKURE, ONDO STATE</div>
        </section>

        <ServicesSection />

        <section className="quote-band">
          <div className="quote-ornament">✳</div>
          <p>“A little time for yourself<br />can change <em>everything.</em>”</p>
          <span>THE AESTHETICS BY KEL PROMISE</span>
        </section>

        <GallerySection />

        <section className="booking-section" id="booking">
          <div className="booking-aside">
            <p className="eyebrow"><span /> YOUR NEXT LITTLE RITUAL</p>
            <h2>Make room<br />for <em>you.</em></h2>
            <p>Choose your treatment, find a time that feels right, and leave the rest to us.</p>
            <div className="booking-assurance"><span>✳</span> Every appointment is reserved just for you.</div>
          </div>
          <BookingFlow />
        </section>

        <ContactSection />
      </main>
      <footer className="site-footer">
        <a className="brand-lockup footer-brand" href="#top">
          <span className="brand-monogram">K</span>
          <span><span className="brand-name">Aesthetics <i>by</i> Kel</span><span className="brand-caption">BEAUTY · AKURE</span></span>
        </a>
        <span className="footer-note">A little beauty. A lot of care.</span>
        <a className="footer-admin-link" href="/admin/login">Studio admin</a>
        <span className="copyright">© {new Date().getFullYear()} Aesthetics by Kel</span>
      </footer>
    </>
  );
}
