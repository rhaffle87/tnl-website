import { useEffect, useRef, useState, useCallback } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut, Maximize2 } from "lucide-react";
import { cn } from "@/lib/utils/utils";
import { useLocale } from "@/lib/i18n/i18n";
import "./media-carousel.css";

export interface CarouselImage {
    url: string;
    alt?: string;
    caption?: string;
}

export function FadeCarousel({
    images,
    aspectRatio = "aspect-video",
    className,
    intervalMs = 3000,
    onImageClick,
    showControls = true,
}: {
    images: (string | CarouselImage)[];
    aspectRatio?: string;
    className?: string;
    intervalMs?: number;
    onImageClick?: (index: number) => void;
    showControls?: boolean;
}) {
    const { t } = useLocale();
    const normalized: CarouselImage[] = images.map((img) =>
        typeof img === "string" ? { url: img, alt: "Activity media" } : img
    );

    const [current, setCurrent] = useState(0);
    const [paused, setPaused] = useState(false);
    const pointerStartX = useRef<number | null>(null);

    const count = normalized.length;

    const next = useCallback(() => {
        if (count <= 1) return;
        setCurrent((prev) => (prev + 1) % count);
    }, [count]);

    const prev = useCallback(() => {
        if (count <= 1) return;
        setCurrent((prev) => (prev - 1 + count) % count);
    }, [count]);

    useEffect(() => {
        if (paused || count <= 1) return;
        const timer = setInterval(next, intervalMs);
        return () => clearInterval(timer);
    }, [paused, count, intervalMs, next]);

    if (count === 0) return null;

    return (
        <div
            className={cn("group relative overflow-hidden rounded-2xl bg-[var(--gsm-obsidian)]", aspectRatio, className)}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => {
                setPaused(false);
                pointerStartX.current = null;
            }}
            onFocusCapture={() => setPaused(true)}
            onBlurCapture={() => setPaused(false)}
            onPointerDown={(e) => {
                if (e.target instanceof HTMLElement && e.target.closest(".tnl-carousel-control")) return;
                pointerStartX.current = e.clientX;
            }}
            onPointerUp={(e) => {
                if (pointerStartX.current === null || count <= 1) return;
                const delta = e.clientX - pointerStartX.current;
                pointerStartX.current = null;
                if (delta <= -40) next();
                else if (delta >= 40) prev();
            }}
            onPointerCancel={() => { pointerStartX.current = null; }}
        >
            {count > 1 && (
                <div className="tnl-carousel-counter" aria-hidden="true" data-testid="carousel-counter">
                    {String(current + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
                </div>
            )}
            {normalized.map((img, i) => (
                <button
                    key={img.url + i}
                    type="button"
                    aria-label={`${t("carousel_slide")} ${i + 1}`}
                    className={cn(
                        "tnl-carousel-slide absolute inset-0 border-0 p-0 text-left transition-opacity duration-700 ease-in-out",
                        i === current ? "tnl-carousel-slide-active opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
                    )}
                    onClick={() => onImageClick?.(i)}
                >
                    <img
                        src={img.url}
                        alt={img.alt || `${t("carousel_slide")} ${i + 1}`}
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        loading={i === 0 ? "eager" : "lazy"}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-60 group-hover:opacity-80 transition-opacity" aria-hidden="true" />

                    {img.caption && (
                        <div className="tnl-carousel-caption absolute bottom-3 left-3 right-3 text-left">
                            <span className="inline-block rounded-full px-3 py-1 text-xs font-medium text-white border" style={{ backgroundColor: "color-mix(in srgb, var(--gsm-obsidian) 78%, transparent)", borderColor: "var(--tnl-inverse-border)" }}>
                                {img.caption}
                            </span>
                        </div>
                    )}
                </button>
            ))}

            {count > 1 && showControls && (
                <>
                    {/* Navigation Buttons */}
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            prev();
                        }}
                        aria-label={t("carousel_previous")}
                        className="tnl-carousel-control tnl-carousel-chip absolute left-2.5 top-1/2 -translate-y-1/2 z-20 flex h-11 w-11 items-center justify-center rounded-full"
                    >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            next();
                        }}
                        aria-label={t("carousel_next")}
                        className="tnl-carousel-control tnl-carousel-chip absolute right-2.5 top-1/2 -translate-y-1/2 z-20 flex h-11 w-11 items-center justify-center rounded-full"
                    >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {/* Dot Indicators */}
                    <div className="absolute bottom-3 right-3 z-20 flex items-center gap-0.5">
                        {normalized.map((_, idx) => (
                            <button
                                key={idx}
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setCurrent(idx);
                                }}
                                aria-label={`${t("carousel_slide")} ${idx + 1}`}
                                aria-current={idx === current ? "true" : undefined}
                                className="tnl-carousel-control group flex h-11 w-11 items-center justify-center rounded-full bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-tan)]"
                            >
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        "relative block overflow-hidden rounded-full transition-all duration-300",
                                        idx === current
                                            ? "h-1.5 w-6 bg-white/30"
                                            : "h-1.5 w-1.5 bg-white/40 group-hover:bg-white/75"
                                    )}
                                >
                                    {idx === current ? (
                                        <span
                                            key={`${current}-${intervalMs}`}
                                            className="tnl-carousel-progress"
                                            style={{
                                                animationDuration: `${intervalMs}ms`,
                                                animationPlayState: paused ? "paused" : "running",
                                            }}
                                        />
                                    ) : null}
                                </span>
                            </button>
                        ))}
                    </div>
                </>
            )}

            {/* Quick Zoom Indicator */}
            {onImageClick && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onImageClick(current);
                    }}
                    aria-label={t("carousel_zoom_in")}
                    className="tnl-carousel-control tnl-carousel-chip absolute top-3 right-3 z-20 flex h-11 w-11 items-center justify-center rounded-full"
                >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
            )}
        </div>
    );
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
    const normalized: CarouselImage[] = images.map((img) =>
        typeof img === "string" ? { url: img, alt: "Activity full preview" } : img
    );

    const [currentIndex, setCurrentIndex] = useState(initialIndex);
    const [zoomed, setZoomed] = useState(false);
    const { t } = useLocale();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        setCurrentIndex(initialIndex);
        setZoomed(false);
    }, [initialIndex, isOpen]);

    // Handle ESC and arrows
    useEffect(() => {
        if (!isOpen) return;
        const dialog = dialogRef.current;
        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const previousOverflow = document.body.style.overflow;
        if (dialog && typeof dialog.showModal === "function") dialog.showModal();
        else dialog?.setAttribute("open", "");
        closeButtonRef.current?.focus();
        document.body.style.overflow = "hidden";

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                onClose();
            } else if (e.key === "ArrowLeft") {
                setCurrentIndex((prev) => (prev > 0 ? prev - 1 : normalized.length - 1));
                setZoomed(false);
            } else if (e.key === "ArrowRight") {
                setCurrentIndex((prev) => (prev < normalized.length - 1 ? prev + 1 : 0));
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
            document.body.style.overflow = previousOverflow;
            opener?.focus();
        };
    }, [isOpen, onClose, normalized.length]);

    if (!isOpen || normalized.length === 0) return null;

    const currentImg = normalized[currentIndex];

    return (
        <dialog
            ref={dialogRef}
            className="fixed inset-0 z-[200] m-0 flex h-dvh w-screen max-h-none max-w-none flex-col items-center justify-between border-0 bg-black/90 p-4 text-white backdrop-blur-xl animate-fade-in select-none"
            aria-label={ariaLabel || t("carousel_lightbox")}
            data-lenis-prevent
            data-testid={testId}
            onCancel={(event) => { event.preventDefault(); onClose(); }}
            onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
        >
            {/* Top Bar */}
            <div
                className="flex w-full max-w-7xl items-center justify-between py-2 text-white/80"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center gap-3">
                    <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wider text-[var(--tnl-tan)]">
                        {currentIndex + 1} / {normalized.length}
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
                        onClick={onClose}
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
                className="relative flex flex-1 w-full max-w-7xl items-center justify-center overflow-hidden py-2"
                onClick={(e) => e.stopPropagation()}
            >
                {normalized.length > 1 && (
                    <button
                        type="button"
                        onClick={() => {
                            setCurrentIndex((prev) => (prev > 0 ? prev - 1 : normalized.length - 1));
                            setZoomed(false);
                        }}
                        aria-label={t("carousel_previous")}
                        className="tnl-carousel-control tnl-carousel-chip absolute left-2 z-10 flex h-11 w-11 items-center justify-center rounded-full"
                    >
                        <ChevronLeft className="h-6 w-6" aria-hidden="true" />
                    </button>
                )}

                <div
                    key={currentIndex}
                    className={cn(
                        "tnl-lightbox-image flex items-center justify-center transition-transform duration-300",
                        zoomed ? "scale-150 cursor-zoom-out overflow-auto" : "scale-100 cursor-zoom-in"
                    )}
                    onClick={() => setZoomed(!zoomed)}
                >
                    <img
                        src={currentImg.url}
                        alt={currentImg.alt || "Enlarged activity photo"}
                        className="max-h-[72vh] max-w-full rounded-[var(--tnl-radius-card)] object-contain"
                        data-testid={imageTestId}
                    />
                </div>

                {normalized.length > 1 && (
                    <button
                        type="button"
                        onClick={() => {
                            setCurrentIndex((prev) => (prev < normalized.length - 1 ? prev + 1 : 0));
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
            {normalized.length > 1 && (
                <div
                    className="flex max-w-full items-center gap-2 overflow-x-auto py-3 px-4"
                    onClick={(e) => e.stopPropagation()}
                >
                    {normalized.map((img, idx) => (
                        <button
                            key={img.url + idx}
                            type="button"
                            onClick={() => {
                                setCurrentIndex(idx);
                                setZoomed(false);
                            }}
                            aria-label={`${t("carousel_slide")} ${idx + 1}`}
                            aria-current={idx === currentIndex ? "true" : undefined}
                            className={cn(
                                "tnl-carousel-control h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-tan)]",
                                idx === currentIndex
                                    ? "border-[var(--tnl-tan)] scale-105 shadow-md"
                                    : "border-transparent opacity-50 hover:opacity-100"
                            )}
                        >
                            <img src={img.url} alt={img.alt || `${t("carousel_slide")} ${idx + 1}`} className="h-full w-full object-cover" />
                        </button>
                    ))}
                </div>
            )}
        </dialog>
    );
}
