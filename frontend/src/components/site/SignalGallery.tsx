import { useState } from "react";
import { SectionHeading } from "./Primitives";
import { ImageLightboxModal } from "@/components/site/MediaCarousel";
import { pick, pickProp, useLocale } from "@/lib/i18n/i18n";
import "./signal-editorial.css";
import "./signal-media-hover.css";

type Photo = { url: string; alt?: string; alt_id?: string; caption?: string; caption_id?: string; decorative?: boolean };
const text = (value: unknown) => typeof value === "string" ? value : "";
export function SignalGallery({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const images: Photo[] = Array.isArray(props.images) ? props.images.flatMap((image: unknown) => {
        if (!image || typeof image !== "object" || !("url" in image) || typeof image.url !== "string" || !image.url.trim()) return [];
        const entry = image as Record<string, unknown>;
        return [{ url: image.url, alt: text(entry.alt), alt_id: text(entry.alt_id),
            caption: text(entry.caption), caption_id: text(entry.caption_id), decorative: entry.decorative === true }];
    }) : [];
    const [selected, setSelected] = useState<number | null>(null);
    const photo = selected !== null ? images[selected] : undefined;
    const alt = (image: Photo) => image.decorative ? "" : pick(locale, image.alt, image.alt_id);
    const label = (image: Photo) => pick(locale, image.caption, image.caption_id) || alt(image) || (locale === "id" ? "Lihat gambar" : "View image");
    if (!images.length) return null;
    return (
        <section className="tnl-section signal-gallery" data-testid="block-gallery">
            <div className="tnl-container">
                {pickProp(locale, props, "heading") && <SectionHeading title={pickProp(locale, props, "heading")} testId="gallery-heading" />}
                {pickProp(locale, props, "note") && <p className="signal-gallery-note">{pickProp(locale, props, "note")}</p>}
                <div className="signal-gallery-grid signal-scroll-exit">
                    {images.map((image, index) => (
                        <button key={`${image.url}-${index}`} type="button" className="signal-gallery-item tnl-scroll-reveal inline-flex min-h-[44px] w-full flex-col" data-testid={`gallery-item-${index}`} onClick={() => setSelected(index)}>
                            <span className="signal-gallery-media signal-media-hover block w-full" style={{ aspectRatio: "16 / 9" }}><img src={image.url} alt={alt(image)} width="1600" height="900" className="h-full w-full object-cover" loading="lazy" /></span>
                            <span className="signal-gallery-caption"><span><span className="signal-photo-index">{String(index + 1).padStart(2, "0")} / </span>{label(image)}</span><span aria-hidden="true">↗</span></span>
                        </button>
                    ))}
                </div>
                <ImageLightboxModal
                    images={images.map(image => ({ url: image.url, alt: alt(image), caption: label(image), decorative: image.decorative }))}
                    initialIndex={selected ?? 0}
                    isOpen={photo !== undefined}
                    onClose={() => setSelected(null)}
                    ariaLabel={photo ? label(photo) : undefined}
                    testId="gallery-lightbox"
                    imageTestId="gallery-lightbox-img"
                />
            </div>
        </section>
    );
}
