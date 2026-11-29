import { useState } from "react";
import { SectionHeading } from "./Primitives";
import { ImageLightboxModal } from "@/components/site/MediaCarousel";
import { pick, pickProp, useLocale } from "@/lib/i18n/i18n";
import "./signal-editorial.css";

type Photo = { url: string; alt?: string; caption?: string; caption_id?: string };
export function SignalGallery({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const images = Array.isArray(props.images) ? (props.images as Photo[]).filter(image => image && typeof image.url === "string" && image.url) : [];
    const [selected, setSelected] = useState<number | null>(null);
    const photo = selected !== null ? images[selected] : undefined;
    const label = (image: Photo) => pick(locale, image.caption || image.alt, image.caption_id || image.alt);
    if (!images.length) return null;
    return (
        <section className="tnl-section signal-gallery" data-testid="block-gallery">
            <div className="tnl-container">
                {pickProp(locale, props, "heading") && <SectionHeading title={pickProp(locale, props, "heading")} testId="gallery-heading" />}
                {pickProp(locale, props, "note") && <p className="signal-gallery-note">{pickProp(locale, props, "note")}</p>}
                <div className="signal-gallery-grid">
                    {images.map((image, index) => (
                        <button key={`${image.url}-${index}`} type="button" className="signal-gallery-item tnl-scroll-reveal inline-flex min-h-[44px] w-full flex-col" data-testid={`gallery-item-${index}`} onClick={() => setSelected(index)}>
                            <span className="signal-gallery-media block w-full overflow-hidden" style={{ aspectRatio: "16 / 9" }}><img src={image.url} alt={image.alt || label(image)} width="1600" height="900" className="h-full w-full object-cover" loading="lazy" /></span>
                            <span className="signal-gallery-caption"><span><span className="signal-photo-index">{String(index + 1).padStart(2, "0")} / </span>{label(image)}</span><span aria-hidden="true">↗</span></span>
                        </button>
                    ))}
                </div>
                <ImageLightboxModal
                    images={images.map(image => ({ url: image.url, alt: image.alt || label(image), caption: label(image) }))}
                    initialIndex={selected ?? 0}
                    isOpen={photo !== undefined}
                    onClose={() => setSelected(null)}
                    ariaLabel={photo ? label(photo) : undefined}
                    testId="gallery-lightbox"
                />
            </div>
        </section>
    );
}
