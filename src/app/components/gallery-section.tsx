"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

type GalleryImage = { id: string; image_url: string; category: string; alt_text: string };
const galleryCategories = ["ALL", "LASH EXTENSIONS", "MANICURE", "PEDICURE", "TATTOO"] as const;

const inspiration: GalleryImage[] = [
  { id: "lash", image_url: "https://images.unsplash.com/photo-1583001809873-a128495da465?auto=format&fit=crop&w=900&q=85", category: "LASH EXTENSIONS", alt_text: "Soft, natural lash styling" },
  { id: "nails", image_url: "https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=900&q=85", category: "MANICURE", alt_text: "Elegant manicure detail" },
  { id: "studio", image_url: "https://images.unsplash.com/photo-1610992015732-2449b76344bc?auto=format&fit=crop&w=900&q=85", category: "MANICURE", alt_text: "A polished nail art finish" },
  { id: "pedicure", image_url: "https://images.unsplash.com/photo-1519014816548-bf5fe059798b?auto=format&fit=crop&w=900&q=85", category: "PEDICURE", alt_text: "A relaxing pedicure treatment" },
];

export function GallerySection({ fullPage = false }: { fullPage?: boolean }) {
  const [images, setImages] = useState<GalleryImage[]>(inspiration);
  const [selectedCategory, setSelectedCategory] = useState<(typeof galleryCategories)[number]>("ALL");
  const [galleryLoaded, setGalleryLoaded] = useState(false);
  const [hasStudioImages, setHasStudioImages] = useState(false);

  useEffect(() => {
    fetch("/api/gallery")
      .then(async (response) => {
        if (!response.ok) throw new Error("The gallery could not be refreshed.");
        const result = await response.json() as { images: GalleryImage[] };
        if (result.images.length) {
          setImages(result.images);
          setHasStudioImages(true);
        }
      })
      .catch((error: unknown) => console.error("Gallery request failed:", error))
      .finally(() => setGalleryLoaded(true));
  }, []);

  const categoryImages = selectedCategory === "ALL"
    ? images
    : images.filter((image) => image.category.toUpperCase() === selectedCategory);
  const displayedImages = fullPage ? categoryImages : categoryImages.slice(0, 3);

  return (
    <section className={`section gallery-section${fullPage ? " gallery-page-section" : ""}`} id="gallery">
      <div className="gallery-heading">
        <div>
          <p className="eyebrow"><span /> {fullPage ? "THE STUDIO GALLERY" : "A LITTLE INSPIRATION"}</p>
          <h2>{fullPage ? <>A look at our <em>work.</em></> : <>Beauty in the <em>details.</em></>}</h2>
        </div>
        <p>{fullPage
          ? "Browse lash, manicure, pedicure and tattoo looks from the studio."
          : <>Every look, a small work of art.<br />A glimpse of the care we love to give.</>}</p>
      </div>
      {fullPage && (
        <div className="gallery-filters" aria-label="Filter gallery by service">
          {galleryCategories.map((category) => (
            <button
              aria-pressed={selectedCategory === category}
              className={selectedCategory === category ? "gallery-filter is-selected" : "gallery-filter"}
              key={category}
              onClick={() => setSelectedCategory(category)}
              type="button"
            >
              {category === "ALL" ? "All work" : category}
            </button>
          ))}
        </div>
      )}
      <div className={fullPage ? "gallery-grid gallery-grid-full" : "gallery-grid"}>
        {displayedImages.map((image, index) => (
          <article className={`gallery-tile gallery-tile-${index + 1}`} key={image.id} aria-label={image.alt_text}>
            <div className="gallery-image" role="img" aria-label={image.alt_text} style={{ backgroundImage: `url("${image.image_url}")` }} />
            <div className="gallery-label">
              <span>{image.category}</span>
              <span className="gallery-arrow"><ArrowUpRight size={16} /></span>
            </div>
          </article>
        ))}
      </div>
      {!displayedImages.length && (
        <p className="gallery-empty">There are no gallery images in this category yet. Please check back soon.</p>
      )}
      {fullPage && galleryLoaded && !hasStudioImages && (
        <p className="gallery-empty">Sample inspiration is shown here until the studio uploads its own photos.</p>
      )}
      {!fullPage && (
        <Link className="button button-dark gallery-view-all" href="/gallery">View the full gallery <ArrowUpRight size={15} /></Link>
      )}
    </section>
  );
}
