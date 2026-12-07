"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const homePage = pathname === "/";
  const links = [
    ["The studio", homePage ? "#about" : "/#about"],
    ["Our services", "/services"],
    ["The gallery", "/gallery"],
    ["Contact", homePage ? "#contact" : "/#contact"],
  ];
  const bookingHref = homePage ? "#booking" : "/#booking";

  return (
    <header className="site-header" id="top">
      <div className="header-inner">
        <Link className="brand-lockup" href="/" aria-label="Aesthetics by Kel home">
          <span className="brand-monogram">K</span>
          <span>
            <span className="brand-name">Aesthetics <i>by</i> Kel</span>
            <span className="brand-caption">BEAUTY · AKURE</span>
          </span>
        </Link>
        <button
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span />
          <span />
        </button>
        <nav className={menuOpen ? "site-nav is-open" : "site-nav"}>
          {links.map(([label, href]) => (
            <Link key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</Link>
          ))}
          <Link className="nav-book-link" href={bookingHref} onClick={() => setMenuOpen(false)}>
            Book an appointment <span aria-hidden="true">↗</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
