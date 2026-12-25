import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut, Maximize2 } from "lucide-react";
import { cn } from "@/lib/utils/utils";
import { useLocale } from "@/lib/i18n/i18n";
import "./media-carousel.css";
import "./signal-media-hover.css";

export interface CarouselImage {
    url: string;
    alt?: string;
    caption?: string;
    decorative?: boolean;
}

/** A manual gallery: images never advance while visitors read the page. */
export function FadeCarousel({ images, aspectRatio = "aspect-video", className, onImageClick, showControls = true }: {
    images: (string | CarouselImage)[];
    aspectRatio?: string;
    className?: string;
    onImageClick?: (index: number) => void;
    showControls?: boolean;
}) {
    const { t, locale } = useLocale();
    const normalized = images.map(image => typeof image === "string" ? { url: image } : image);
    const [index, setIndex] = useState(0);
    const [announced, setAnnounced] = useState(false);
    const pointerStartX = useRef<number | null>(null);
    const count = normalized.length;
    const current = count ? index % count : 0;
    const select = (next: number) => { setIndex((next + count) % count); setAnnounced(true); };
    if (!count) return null;
    return <div className={cn("group signal-media-hover relative overflow-clip rounded-2xl bg-[var(--gsm-obsidian)]", aspectRatio, className)}
        role="group" aria-roledescription={t("carousel_roledescription")} aria-label={locale === "id" ? "Galeri foto" : "Photo gallery"}
        onPointerDown={event => { if (!(event.target as HTMLElement).closest(".tnl-carousel-control")) pointerStartX.current = event.clientX; }}
        onPointerUp={event => {
            if (pointerStartX.current === null) return;
            const delta = event.clientX - pointerStartX.current;
            pointerStartX.current = null;
            if (count > 1 && Math.abs(delta) >= 40) select(current + (delta < 0 ? 1 : -1));
        }} onPointerCancel={() => { pointerStartX.current = null; }}>
        {normalized.map((image, position) => {
            const content = <><img src={image.url} alt={image.alt || `${t("carousel_slide")} ${position + 1}`} width={1200} height={900}
                className="h-full w-full object-cover" loading="lazy" />
                {image.caption ? <div className="tnl-carousel-caption absolute bottom-3 left-3 right-3"><span>{image.caption}</span></div> : null}</>;
            const slideClass = cn("tnl-carousel-slide absolute inset-0 border-0 p-0 text-left", position === current && "tnl-carousel-slide-active z-10");
            return onImageClick ? <button key={image.url + position} type="button" hidden={position !== current} className={slideClass}
                aria-label={`${t("carousel_zoom_in")}: ${image.alt || `${t("carousel_slide")} ${position + 1}`}`} onClick={() => onImageClick(position)}>{content}</button>
                : <div key={image.url + position} hidden={position !== current} className={slideClass}>{content}</div>;
        })}
        {count > 1 && showControls ? <div className="tnl-carousel-manual-controls">
            <button type="button" className="tnl-carousel-control tnl-carousel-chip h-11 w-11" aria-label={t("carousel_previous")} onClick={() => select(current - 1)}><ChevronLeft className="size-4" aria-hidden="true" /></button>
            <span aria-hidden="true" data-testid="carousel-counter">{String(current + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}</span>
            <button type="button" className="tnl-carousel-control tnl-carousel-chip h-11 w-11" aria-label={t("carousel_next")} onClick={() => select(current + 1)}><ChevronRight className="size-4" aria-hidden="true" /></button>
        </div> : null}
        {onImageClick ? <button type="button" className="tnl-carousel-control tnl-carousel-chip absolute top-3 right-3 z-20 flex size-11 items-center justify-center rounded-full" aria-label={t("carousel_zoom_in")} onClick={() => onImageClick(current)}><Maximize2 className="size-4" aria-hidden="true" /></button> : null}
        <span className="sr-only" role="status" aria-live="polite">{announced ? `${t("carousel_slide")} ${current + 1} / ${count}` : ""}</span>
    </div>;
}

export function ImageLightboxModal({
    images,
    initialIndex = 0,
    isOpen = true,
    onClose,
    ariaLabel,
    testId,
    closeTestId,
    imageTestId,
}: {
    images: (string | CarouselImage)[];
    initialIndex?: number;
    isOpen?: boolean;
    onClose: () => void;
    ariaLabel?: string;
    testId?: string;
    closeTestId?: string;
    imageTestId?: string;
}) {
    const { t } = useLocale();
    const normalized: CarouselImage[] = images.map((img) =>
        typeof img === "string" ? { url: img, alt: t("activity_full_preview") } : img
    );

    const [lastImages, setLastImages] = useState({ input: images, normalized });
    if (isOpen && normalized.length > 0 && images !== lastImages.input) {
        setLastImages({ input: images, normalized });
    }
    const renderedImages = isOpen && normalized.length > 0 ? normalized : lastImages.normalized;

    const [hasOpened, setHasOpened] = useState(isOpen);
    if (isOpen && !hasOpened) setHasOpened(true);

    const [currentIndex, setCurrentIndex] = useState(initialIndex);
    const [zoomed, setZoomed] = useState(false);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const stageSwipeX = useRef<number | null>(null);
    const onCloseRef = useRef(onClose);
    const imageCountRef = useRef(renderedImages.length);
    useLayoutEffect(() => {
        onCloseRef.current = onClose;
        imageCountRef.current = renderedImages.length;
    });

    const [previousSelection, setPreviousSelection] = useState({ initialIndex, isOpen });
    if (initialIndex !== previousSelection.initialIndex || isOpen !== previousSelection.isOpen) {
        setPreviousSelection({ initialIndex, isOpen });
        setCurrentIndex(initialIndex);
        setZoomed(false);
    }

    // Handle ESC and arrows; scroll containment is handled natively via dialog:modal CSS.
    useEffect(() => {
        if (!isOpen || !imageCountRef.current) return;
        const dialog = dialogRef.current;
        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (dialog && !dialog.open) {
            if (typeof dialog.showModal === "function") dialog.showModal();
            else dialog.setAttribute("open", "");
        }
        closeButtonRef.current?.focus();

        const handleKeyDown = (e: KeyboardEvent) => {
            const total = imageCountRef.current;
            if (e.key === "Escape") {
                e.preventDefault();
                onCloseRef.current();
            } else if (e.key === "ArrowLeft" && total > 1) {
                setCurrentIndex((prev) => (prev > 0 ? prev - 1 : total - 1));
                setZoomed(false);
            } else if (e.key === "ArrowRight" && total > 1) {
                setCurrentIndex((prev) => (prev < total - 1 ? prev + 1 : 0));
                setZoomed(false);
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            if (dialog?.open) {
                if (typeof dialog.close === "function") dialog.close();
                else dialog.removeAttribute("open");
            }
            if (opener?.isConnected) opener.focus();
        };
    }, [isOpen]);

    if ((!isOpen && !hasOpened) || renderedImages.length === 0) return null;

    const safeIndex = ((currentIndex % renderedImages.length) + renderedImages.length) % renderedImages.length;
    const currentImg = renderedImages[safeIndex];

    const dialogNode = (
        <dialog
            ref={dialogRef}
            className="tnl-lightbox-dialog signal-native-dialog fixed inset-0 z-[200] m-0 h-dvh w-screen max-h-none max-w-none flex-col items-center justify-between border-0 bg-black/90 p-4 text-white backdrop-blur-xl select-none"
            aria-label={ariaLabel || t("carousel_lightbox")}
            data-lenis-prevent
            data-testid={testId}
            onCancel={(event) => { event.preventDefault(); onCloseRef.current(); }}
            onClick={(event) => { if (event.target === event.currentTarget) onCloseRef.current(); }}
        >
            {/* Top Bar */}
            <div
                className="flex w-full max-w-7xl items-center justify-between py-2 text-white/80"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center gap-3">
                    <span className="sr-only" role="status" aria-live="polite">
                        {`${safeIndex + 1} / ${renderedImages.length}`}
                    </span>
                    <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wider text-[var(--tnl-tan)]">
                        {safeIndex + 1} / {renderedImages.length}
                    </span>
                    {currentImg.caption && (
                        <p className="text-sm font-medium text-white/90 line-clamp-1">
                            {currentImg.caption}
                        </p>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setZoomed(!zoomed)}
                        aria-label={zoomed ? t("carousel_zoom_out") : t("carousel_zoom_in")}
                        className="tnl-carousel-control flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-tan)]"
                    >
                        {zoomed ? <ZoomOut className="h-4 w-4" aria-hidden="true" /> : <ZoomIn className="h-4 w-4" aria-hidden="true" />}
                    </button>
                    <button
                        ref={closeButtonRef}
                        type="button"
                        onClick={() => onCloseRef.current()}
                        aria-label={t("carousel_close")}
                        data-testid={closeTestId}
                        className="tnl-carousel-control flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/80 transition-colors hover:bg-[var(--tnl-danger)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-tan)]"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
            </div>

            {/* Main Stage */}
            <div
                className={cn(
                    "relative flex flex-1 w-full max-w-7xl items-center justify-center py-2 touch-pan-y",
                    zoomed ? "overflow-auto" : "overflow-hidden",
                )}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                    if (zoomed || (e.target as HTMLElement).closest(".tnl-carousel-control")) return;
                    stageSwipeX.current = e.clientX;
                }}
                onPointerUp={(e) => {
                    if (stageSwipeX.current === null) return;
                    const delta = e.clientX - stageSwipeX.current;
                    stageSwipeX.current = null;
                    if (renderedImages.length > 1 && Math.abs(delta) >= 48) {
                        setCurrentIndex((prev) =>
                            delta < 0
                                ? (prev < renderedImages.length - 1 ? prev + 1 : 0)
                                : (prev > 0 ? prev - 1 : renderedImages.length - 1),
                        );
                        setZoomed(false);
                    }
                }}
                onPointerCancel={() => { stageSwipeX.current = null; }}
            >
                {renderedImages.length > 1 && (
                    <button
                        type="button"
                        onClick={() => {
                            setCurrentIndex((prev) => (prev > 0 ? prev - 1 : renderedImages.length - 1));
                            setZoomed(false);
                        }}
                        aria-label={t("carousel_previous")}
                        className="tnl-carousel-control tnl-carousel-chip absolute left-2 z-10 flex h-11 w-11 items-center justify-center rounded-full"
                    >
                        <ChevronLeft className="h-6 w-6" aria-hidden="true" />
                    </button>
                )}

                <div
                    key={safeIndex}
                    className={cn(
                        "tnl-lightbox-image flex items-center justify-center transition-transform duration-300",
                        zoomed ? "scale-150 cursor-zoom-out overflow-auto" : "scale-100 cursor-zoom-in"
                    )}
                    onClick={() => setZoomed(!zoomed)}
                >
                    <img
                        src={currentImg.url}
                        alt={currentImg.decorative ? "" : currentImg.alt || `${t("carousel_slide")} ${safeIndex + 1}`}
                        className="max-h-[72vh] max-w-full rounded-[var(--tnl-radius-card)] object-contain"
                        data-testid={imageTestId}
                    />
                </div>

                {renderedImages.length > 1 && (
                    <button
                        type="button"
                        onClick={() => {
                            setCurrentIndex((prev) => (prev < renderedImages.length - 1 ? prev + 1 : 0));
                            setZoomed(false);
                        }}
                        aria-label={t("carousel_next")}
                        className="tnl-carousel-control tnl-carousel-chip absolute right-2 z-10 flex h-11 w-11 items-center justify-center rounded-full"
                    >
                        <ChevronRight className="h-6 w-6" aria-hidden="true" />
                    </button>
                )}
            </div>

            {/* Thumbnail Strip */}
            {renderedImages.length > 1 && (
                <div
                    className="flex max-w-full items-center gap-2 overflow-x-auto py-3 px-4"
                    onClick={(e) => e.stopPropagation()}
                >
                    {renderedImages.map((img, idx) => (
                        <button
                            key={img.url + idx}
                            type="button"
                            onClick={() => {
                                setCurrentIndex(idx);
                                setZoomed(false);
                            }}
                            aria-label={`${t("carousel_slide")} ${idx + 1}`}
                            aria-current={idx === safeIndex ? "true" : undefined}
                            className={cn(
                                "tnl-carousel-control tnl-lightbox-thumb h-14 w-20 shrink-0 overflow-clip rounded-lg border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-tan)]",
                                idx === safeIndex
                                    ? "tnl-lightbox-thumb-active border-[var(--tnl-tan)] opacity-100"
                                    : "border-transparent opacity-55"
                            )}
                        >
                            <img src={img.url} alt={img.decorative ? "" : img.alt || `${t("carousel_slide")} ${idx + 1}`} className="h-full w-full object-cover" />
                        </button>
                    ))}
                </div>
            )}
        </dialog>
    );

    return typeof document !== "undefined" ? createPortal(dialogNode, document.body) : dialogNode;
}
