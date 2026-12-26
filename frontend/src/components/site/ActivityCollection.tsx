// Activity collections selected by the approved header's URL links.
// Event cards carry an automatic Open/Upcoming/Past status computed
// server-side, a poster carousel, module list, WhatsApp contact chips and a
// registration button that disables itself after the close date.

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import "@/pages/activity-editorial.css";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, m, useReducedMotion } from "motion/react";

import {
    Calendar,
    ChevronLeft,
    ChevronRight,
    Clock,
    Cpu,
    Download,
    ExternalLink,
    FileCode,
    FileText,
    FlaskConical,
    GraduationCap,
    Layers,
    Lock,
    MapPin,
    Maximize2,
    MessageCircle,
    Network,
    Phone,
    Radio,
    Search,
    Server,
    Sparkles,
    Users,
    Wrench,
    X,
} from "lucide-react";
import { useActivities, useEquipment, useEvents, usePracticum, useProjects } from "@/lib/api/hooks";
import { pick, useLocale } from "@/lib/i18n/i18n";
import { localizeDay, localizeEventType } from "@/lib/i18n/categoryLabels";
import { SIGNAL_EASE, SIGNAL_EASE_LEAVE } from "@/lib/motion/presets";
import { EmptyState, SectionHeading, SignalStateSwap, Spinner, formatDate } from "@/components/site/Primitives";
import { PublicRequestError } from "@/components/site/PublicRequestError";
import { getRegistrationCopy, getRegistrationState } from "@/lib/utils/registration-state";
import { FadeCarousel, ImageLightboxModal, type CarouselImage } from "@/components/site/MediaCarousel";
import type { Activity, Equipment, LabEvent, PracticumModule, Project } from "@/lib/types/types";

type TabKey = "rd" | "practicum" | "events" | "assistant";

const PRESET_EQUIP_LABELS = {
    server: "category_server",
    sdr: "category_sdr",
    networking: "category_networking",
    optical: "category_optical",
    test_tool: "category_test_tool",
    other: "category_other",
} as const;
type PresetEquipKey = keyof typeof PRESET_EQUIP_LABELS;

function equipmentCategoryLabel(
    category: string,
    categoryId: string | null | undefined,
    locale: "en" | "id",
    t: ReturnType<typeof useLocale>["t"],
): string {
    const norm = (category || "").trim().toLowerCase();
    if (norm in PRESET_EQUIP_LABELS) {
        if (locale === "id" && categoryId?.trim()) return categoryId.trim();
        return t(PRESET_EQUIP_LABELS[norm as PresetEquipKey]);
    }
    return pick(locale, category, categoryId).trim() || t("category_other");
}


function normalizeTab(raw: string | null): TabKey {
    if (raw === "training") return "practicum";
    if (raw && (raw === "rd" || raw === "practicum" || raw === "events" || raw === "assistant")) {
        return raw as TabKey;
    }
    return "rd";
}


function waLink(phone: string): string {
    const digits = phone.replace(/\D/g, "");
    const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
    return `https://wa.me/${normalized}`;
}

// ---------------------------------------------------------------- event card
export function EventCard({ event, detail = false }: { event: LabEvent; detail?: boolean }) {
    const eventKey = event.slug || event.id;
    const Heading = detail ? "h1" : "h3";
    const Subheading = detail ? "h2" : "h4";
    const sectionId = useId();
    const { locale, t } = useLocale();
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    const status = event.event_status ?? event.reg_status ?? "closed";
    const registration = getRegistrationState(event);
    const isClosed = registration.closed;
    const canRegister = !isClosed;

    const eventImages: CarouselImage[] = useMemo(() => {
        const list: CarouselImage[] = [];
        if (event.cover_image) {
            list.push({ url: event.cover_image, alt: pick(locale, event.title, event.title_id) });
        }
        (event.poster_urls ?? []).forEach((u, i) => {
            if (!list.some((item) => item.url === u)) {
                list.push({ url: u, alt: `${pick(locale, event.title, event.title_id)} ${t("poster_word")} ${i + 1}` });
            }
        });
        (event.gallery_images ?? []).forEach((u, i) => {
            if (!list.some((item) => item.url === u)) {
                list.push({ url: u, alt: `${pick(locale, event.title, event.title_id)} ${t("gallery_word")} ${i + 1}` });
            }
        });
        return list;
    }, [event, locale, t]);

    const statusLabel = event.event_status
        ? event.event_status === "ongoing"
            ? (locale === "id" ? "Berlangsung" : "In progress")
            : event.event_status === "upcoming" ? t("reg_upcoming") : t("reg_past")
        : status === "open" && !isClosed
            ? t("reg_open")
            : status === "upcoming"
                ? t("reg_upcoming")
                : (status === "full" || event.is_full)
                    ? registration.waitlist
                        ? (locale === "id" ? "DAFTAR TUNGGU TERBUKA" : "WAITLIST OPEN")
                        : (locale === "id" ? "KUOTA PENUH" : "QUOTA FULL")
                    : status === "past"
                        ? t("reg_past")
                        : t("reg_closed");

    const { label: registerBtnLabel, note } = getRegistrationCopy(event, locale);
    const originalDeadline = (event.original_registration_deadline || event.registration_deadline || event.reg_close_date || "").trim();
    const extendedDeadline = (event.registration_extended_deadline || "").trim();
    const isExtended = Boolean(event.is_registration_extended || (extendedDeadline && (!originalDeadline || extendedDeadline > originalDeadline)));
    const legacyClosure = !event.registration_state && Boolean(
        event.is_deadline_passed ||
        ["closed", "past"].includes(event.reg_status ?? "") ||
        ["deadline", "closed", "past"].includes(event.closed_reason ?? ""),
    );
    const notYetOpen = event.registration_state === "not_yet_open" || (!event.registration_state && !legacyClosure &&
        (event.reg_status === "upcoming" || event.closed_reason === "upcoming"));
    const isPastOrClosed = isClosed && !notYetOpen && (!registration.full || legacyClosure || event.event_status === "past");
    const isSlotsFull = !isPastOrClosed && !notYetOpen && (
        registration.full || (typeof event.seats_left === "number" && event.seats_left <= 0)
    );
    const seatsBadgeLabel = isPastOrClosed
        ? null
        : notYetOpen
            ? t("reg_not_yet_open")
            : isSlotsFull
                ? (registration.waitlist ? t("reg_full_waitlist") : t("reg_full_label"))
                : typeof event.seats_left === "number"
                    ? `${event.seats_left} ${t("seats_left")}`
                    : null;

    const eventTypeLabel = localizeEventType(event.type, locale);

    return (
        <article
            className={`activity-record tnl-scroll-reveal${detail ? " event-story" : ""}`}
            data-testid={`event-card-${eventKey}`}
        >
            <div className="activity-record-header">
                <span className="activity-category" data-testid={`event-type-badge-${eventKey}`}>{eventTypeLabel}</span>
                <span className="activity-category" data-status={status} data-testid={`event-status-badge-${eventKey}`}>{statusLabel}</span>
                {isExtended && canRegister ? (
                    <span className="activity-category activity-category-extended" data-testid={`event-extended-badge-${eventKey}`}>
                        {locale === "id" ? "DIPERPANJANG" : "EXTENDED"}
                    </span>
                ) : null}
                {event.announcement_enabled ? (
                    <span className="activity-category activity-category-extended" data-testid={`event-announcement-badge-${eventKey}`}>
                        {locale === "id" ? "PENGUMUMAN SELEKSI" : "RESULTS ANNOUNCED"}
                    </span>
                ) : null}
                {seatsBadgeLabel ? (
                    <span className="ml-auto text-xs font-semibold" style={{ color: "var(--tnl-tan-text)" }} data-testid={`event-seats-${eventKey}`}>
                        {seatsBadgeLabel}
                    </span>
                ) : null}
            </div>

            {detail ? (
                <header className="event-story-heading">
                    <Heading className="event-detail-title" data-testid={`event-title-${eventKey}`}>
                        {pick(locale, event.title, event.title_id)}
                    </Heading>
                    <p className="event-intro">{pick(locale, event.description, event.description_id)}</p>
                </header>
            ) : null}

            <div className={`event-record-layout${eventImages.length ? " has-media" : ""}`}>
                {eventImages.length ? <div className="event-record-media">
                        <>
                            <FadeCarousel
                                images={eventImages}
                                aspectRatio="aspect-[4/3]"
                                className="h-full w-full"
                                onImageClick={(idx) => setLightboxIndex(idx)}
                            />
                            <ImageLightboxModal
                                images={eventImages}
                                initialIndex={lightboxIndex ?? 0}
                                isOpen={lightboxIndex !== null}
                                onClose={() => setLightboxIndex(null)}
                            />
                        </>
                </div> : null}

                <div className="event-record-body">
                    {!detail ? <>
                    <Heading className="event-list-title" data-testid={`event-title-${eventKey}`}>
                        {pick(locale, event.title, event.title_id)}
                    </Heading>
                    <p className="event-intro">
                        {pick(locale, event.description, event.description_id)}
                    </p>
                    </> : null}

                    <dl className="event-metadata">
                        <div>
                            <dt>
                                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("date")}
                            </dt>
                            <dd data-testid={`event-date-${eventKey}`}>
                                {event.start_date ? <time dateTime={event.start_date}>{formatDate(event.start_date, locale)}</time> : "—"}
                                {event.end_date && event.end_date !== event.start_date ? <> – <time dateTime={event.end_date}>{formatDate(event.end_date, locale)}</time></> : null}
                            </dd>
                        </div>
                        <div>
                            <dt>
                                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("location")}
                            </dt>
                            <dd>{pick(locale, event.location, event.location_id) || "—"}</dd>
                        </div>
                        {isExtended && extendedDeadline && canRegister ? (
                            <div>
                                <dt>
                                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                                    {locale === "id" ? "Diperpanjang hingga" : "Extended until"}
                                </dt>
                                <dd data-testid={`event-extended-deadline-${eventKey}`}>
                                    <time dateTime={extendedDeadline}>{formatDate(extendedDeadline, locale)}</time>
                                </dd>
                            </div>
                        ) : null}
                    </dl>

                    <div className="event-actions">
                        {!detail && event.announcement_enabled ? (
                            <Link to={`/activity/events/${encodeURIComponent(eventKey)}/announcement`} viewTransition className="tnl-btn tnl-btn-primary inline-flex min-h-11 items-center gap-2" data-testid={`event-announcement-link-${eventKey}`}>
                                <span>{locale === "id" ? "Cek Hasil Seleksi" : "Check Selection Result"}</span>
                                <span className="sr-only">: {pick(locale, event.title, event.title_id)}</span>
                                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                            </Link>
                        ) : null}
                        {!detail ? (
                            <Link to={`/activity/events/${encodeURIComponent(eventKey)}`} viewTransition className="tnl-btn tnl-btn-tan inline-flex min-h-11 items-center gap-2" data-testid={`event-portal-link-${eventKey}`}>
                                <span>{locale === "id" ? "Portal acara" : "Event portal"}</span>
                                <span className="sr-only">: {pick(locale, event.title, event.title_id)}</span>
                                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                            </Link>
                        ) : null}
                        {detail ? canRegister ? (
                            <a href="#form-section" className="tnl-btn tnl-btn-primary" data-testid={`event-register-button-${eventKey}`}>
                                {registerBtnLabel}
                            </a>
                        ) : <button type="button" disabled className="tnl-btn tnl-btn-primary" data-testid={`event-register-button-${eventKey}`}>{registerBtnLabel}</button> : null}
                        {note && !canRegister ? <p className="event-registration-note" data-testid={`event-reg-note-${eventKey}`}>{note}</p> : null}
                    </div>

                    {detail && event.modules?.length ? (
                        <section className="event-program" aria-labelledby={`${sectionId}-program`}>
                            <Subheading id={`${sectionId}-program`} className="event-section-title">
                                {t("modules")}
                            </Subheading>
                            <ol>
                                {event.modules.map((m, i) => (
                                    <li key={i} className="flex gap-3 text-sm" data-testid={`event-module-${eventKey}-${i}`}>
                                        <span className="font-bold" style={{ color: "var(--tnl-tan-text)" }}>
                                            {String(i + 1).padStart(2, "0")}
                                        </span>
                                        <span>
                                            <span className="font-semibold">{pick(locale, m.title, m.title_id)}</span>
                                            {(m.detail || m.detail_id) ? (
                                                <span className="block text-[var(--tnl-body)]">
                                                    {pick(locale, m.detail, m.detail_id)}
                                                </span>
                                            ) : null}
                                            {m.date ? (
                                                <span className="block text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                                                    {formatDate(m.date, locale)}
                                                </span>
                                            ) : null}
                                        </span>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    ) : null}

                    {detail && event.contacts?.length ? (
                        <div className="event-contacts">
                            {event.contacts.map((c, i) =>
                                c.phone ? (
                                    <a
                                        key={i}
                                        href={waLink(c.phone)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="event-contact-link"
                                        style={{ borderColor: "var(--tnl-border)" }}
                                        data-testid={`event-contact-${eventKey}-${i}`}
                                    >
                                        <MessageCircle className="h-3.5 w-3.5" style={{ color: "var(--tnl-link)" }} aria-hidden="true" />
                                        {c.name}
                                    </a>
                                ) : (
                                    <span
                                        key={i}
                                        className="event-contact-link"
                                        style={{ borderColor: "var(--tnl-border)" }}
                                        data-testid={`event-contact-${eventKey}-${i}`}
                                    >
                                        {c.name}
                                        {c.email ? <> · <a className="activity-detail-link" href={`mailto:${c.email}`}>{c.email}</a></> : null}
                                    </span>
                                ),
                            )}
                        </div>
                    ) : null}

                </div>
            </div>

            {detail && event.documentation?.length ? (
                <section className="event-documentation" aria-labelledby={`${sectionId}-documentation`}>
                    <Subheading id={`${sectionId}-documentation`} className="event-section-title">
                        {t("documentation")}
                    </Subheading>
                    <div className="event-documentation-grid">
                        {event.documentation.map((doc, i) => (
                            <span key={i} className="signal-media-hover block aspect-[4/3] rounded-[2px]">
                                <img
                                    src={doc.url}
                                    alt={doc.alt}
                                    width={800}
                                    height={600}
                                    className="event-documentation-image"
                                    loading="lazy"
                                    data-testid={`event-doc-${eventKey}-${i}`}
                                />
                            </span>
                        ))}
                    </div>
                </section>
            ) : null}

        </article>
    );
}

// ---------------------------------------------------------------- assistant rows
function AssistantMediaGallery({
    images,
    title,
    onOpenFullscreen,
}: {
    images: CarouselImage[];
    title: string;
    onOpenFullscreen: (index: number) => void;
}) {
    const { locale, t } = useLocale();
    const reduceMotion = useReducedMotion();
    const trackRef = useRef<HTMLDivElement | null>(null);
    const rafRef = useRef<number | null>(null);
    const programmaticTargetRef = useRef<number | null>(null);
    const scrollUnlockTimerRef = useRef<number | null>(null);
    const [current, setCurrent] = useState(0);
    const [announced, setAnnounced] = useState(false);
    const count = images.length;
    const safeCurrent = count ? ((current % count) + count) % count : 0;
    const safeCurrentRef = useRef(safeCurrent);
    useLayoutEffect(() => { safeCurrentRef.current = safeCurrent; }, [safeCurrent]);

    useEffect(() => {
        const track = trackRef.current;
        if (!track) return;
        if (count <= 1) {
            track.scrollLeft = 0;
            return;
        }

        if (track.clientWidth > 0) {
            track.scrollLeft = safeCurrentRef.current * track.clientWidth;
        }

        const clearProgrammaticLock = () => {
            programmaticTargetRef.current = null;
            if (scrollUnlockTimerRef.current !== null) {
                window.clearTimeout(scrollUnlockTimerRef.current);
                scrollUnlockTimerRef.current = null;
            }
        };

        const onScroll = () => {
            if (rafRef.current !== null) return;
            rafRef.current = window.requestAnimationFrame(() => {
                rafRef.current = null;
                const width = track.clientWidth;
                if (width <= 0) return;
                const nearest = Math.max(0, Math.min(count - 1, Math.round(track.scrollLeft / width)));
                const target = programmaticTargetRef.current;
                if (target !== null) {
                    if (nearest === target && Math.abs(track.scrollLeft - target * width) <= 2) {
                        clearProgrammaticLock();
                    } else {
                        return;
                    }
                }
                if (nearest !== safeCurrentRef.current) {
                    setCurrent(nearest);
                    setAnnounced(true);
                }
            });
        };

        const onScrollEnd = () => {
            if (programmaticTargetRef.current !== null) {
                clearProgrammaticLock();
            }
        };

        track.addEventListener("scroll", onScroll, { passive: true });
        track.addEventListener("scrollend", onScrollEnd);
        track.addEventListener("pointerdown", clearProgrammaticLock, { passive: true });
        track.addEventListener("wheel", clearProgrammaticLock, { passive: true });
        track.addEventListener("touchstart", clearProgrammaticLock, { passive: true });

        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(() => {
                const width = track.clientWidth;
                if (width > 0) {
                    track.scrollLeft = safeCurrentRef.current * width;
                }
            });
            observer.observe(track);
        }

        return () => {
            track.removeEventListener("scroll", onScroll);
            track.removeEventListener("scrollend", onScrollEnd);
            track.removeEventListener("pointerdown", clearProgrammaticLock);
            track.removeEventListener("wheel", clearProgrammaticLock);
            track.removeEventListener("touchstart", clearProgrammaticLock);
            observer?.disconnect();
            clearProgrammaticLock();
            if (rafRef.current !== null) {
                window.cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
        };
    }, [count]);

    const goToSlide = (targetIndex: number) => {
        if (!count) return;
        const nextIdx = ((targetIndex % count) + count) % count;
        setCurrent(nextIdx);
        setAnnounced(true);
        const track = trackRef.current;
        if (track && typeof track.scrollTo === "function") {
            programmaticTargetRef.current = nextIdx;
            if (scrollUnlockTimerRef.current !== null) {
                window.clearTimeout(scrollUnlockTimerRef.current);
            }
            scrollUnlockTimerRef.current = window.setTimeout(() => {
                programmaticTargetRef.current = null;
                scrollUnlockTimerRef.current = null;
            }, 650);
            track.scrollTo({
                left: nextIdx * track.clientWidth,
                behavior: reduceMotion ? "instant" : "smooth",
            });
        }
    };

    const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (count <= 1) return;
        if (e.key === "ArrowLeft") {
            e.preventDefault();
            goToSlide(safeCurrent - 1);
        } else if (e.key === "ArrowRight") {
            e.preventDefault();
            goToSlide(safeCurrent + 1);
        } else if (e.key === "Home") {
            e.preventDefault();
            goToSlide(0);
        } else if (e.key === "End") {
            e.preventDefault();
            goToSlide(count - 1);
        }
    };

    if (!count) return null;

    return (
        <div
            className="assistant-media-stage"
            role="region"
            aria-roledescription={count > 1 ? t("carousel_roledescription") : undefined}
            aria-label={title ? `${title} — ${locale === "id" ? "Galeri foto" : "Photo gallery"}` : (locale === "id" ? "Galeri foto" : "Photo gallery")}
            onKeyDown={handleStageKeyDown}
            data-testid="assistant-media-carousel"
        >
            <div className="assistant-media-viewport" data-multi={count > 1 ? "true" : undefined}>
                <div
                    ref={trackRef}
                    className="assistant-media-track"
                    tabIndex={count > 1 ? 0 : undefined}
                    role={count > 1 ? "group" : undefined}
                    aria-label={count > 1 ? (locale === "id" ? "Daftar foto" : "Slides") : undefined}
                >
                    {images.map((img, idx) => (
                        <div
                            key={`${img.url}-${idx}`}
                            role={count > 1 ? "group" : undefined}
                            aria-roledescription={count > 1 ? t("slide_roledescription") : undefined}
                            aria-label={count > 1 ? `${idx + 1} / ${count}` : undefined}
                            className="assistant-media-slide"
                        >
                            <button
                                type="button"
                                tabIndex={idx === safeCurrent ? 0 : -1}
                                className="assistant-media-trigger"
                                aria-label={`${t("carousel_zoom_in")}: ${img.alt || `${t("carousel_slide")} ${idx + 1}`}`}
                                onClick={() => onOpenFullscreen(idx)}
                            >
                                <img
                                    src={img.url}
                                    alt={img.alt || `${t("carousel_slide")} ${idx + 1}`}
                                    width={1200}
                                    height={750}
                                    loading="lazy"
                                />
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            <div className="assistant-media-bar">
                {count > 1 ? (
                    <>
                        <div className="assistant-media-nav">
                            <button
                                type="button"
                                className="assistant-media-btn"
                                aria-label={t("carousel_previous")}
                                onClick={() => goToSlide(safeCurrent - 1)}
                            >
                                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                className="assistant-media-btn"
                                aria-label={t("carousel_next")}
                                onClick={() => goToSlide(safeCurrent + 1)}
                            >
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>

                        <div className="assistant-media-slides">
                            <div className="assistant-media-dots" role="group" aria-label={locale === "id" ? "Pilih slide" : "Choose a slide"}>
                                {images.map((_, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        className="assistant-media-dot"
                                        aria-label={`${t("carousel_slide")} ${idx + 1} / ${count}`}
                                        aria-current={idx === safeCurrent ? "true" : undefined}
                                        onClick={() => goToSlide(idx)}
                                        data-testid={`assistant-media-dot-${idx}`}
                                    />
                                ))}
                            </div>
                            <span className="assistant-media-counter" aria-hidden="true" data-testid="assistant-media-counter">
                                {String(safeCurrent + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
                            </span>
                        </div>
                    </>
                ) : null}

                <button
                    type="button"
                    className="assistant-media-btn assistant-media-fullscreen"
                    aria-label={t("carousel_zoom_in")}
                    onClick={() => onOpenFullscreen(safeCurrent)}
                    data-testid="assistant-media-fullscreen"
                >
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>

            {count > 1 ? (
                <span className="sr-only" role="status" aria-live="polite">
                    {announced ? `${t("carousel_slide")} ${safeCurrent + 1} / ${count}` : ""}
                </span>
            ) : null}
        </div>
    );
}

function ActivityRow({ activity, index }: { activity: Activity; index: number }) {
    const { locale, t } = useLocale();
    const categoryLabel = activity.category === "academic" ? t("activity_academic")
        : activity.category === "social" ? t("activity_social")
        : activity.category === "internal" ? t("activity_internal")
        : activity.category;
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    const flip = index % 2 === 1;

    const activityImages: CarouselImage[] = useMemo(() => {
        const list: CarouselImage[] = [];
        const cover = activity.cover_image?.trim();
        if (cover) {
            list.push({ url: cover, alt: pick(locale, activity.title, activity.title_id) });
        }
        (activity.gallery_images ?? []).forEach((u, i) => {
            const url = typeof u === "string" ? u.trim() : "";
            if (url && !list.some((item) => item.url === url)) {
                list.push({ url, alt: `${pick(locale, activity.title, activity.title_id)} ${i + 1}` });
            }
        });
        (activity.images ?? []).forEach((img, i) => {
            const url = typeof img?.url === "string" ? img.url.trim() : "";
            if (url && !list.some((item) => item.url === url)) {
                list.push({ url, alt: img.alt || `${pick(locale, activity.title, activity.title_id)} ${i + 1}` });
            }
        });
        return list;
    }, [activity, locale]);

    return (
        <article
            className="assistant-story tnl-scroll-reveal relative grid items-center gap-8 py-10 lg:grid-cols-2"
            data-testid={`activity-row-${activity.id}`}
        >
            <div className={flip ? "lg:order-2" : ""}>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span
                        className="activity-category capitalize"
                        data-testid={`activity-category-${activity.id}`}
                    >
                        {categoryLabel}
                    </span>
                    {activity.date ? (
                        <span className="tnl-count-chip" data-testid={`activity-date-${activity.id}`}>
                            {formatDate(activity.date, locale)}
                        </span>
                    ) : null}
                </div>
                <h3 className="tnl-h4 text-[21px] sm:text-[25px]">{pick(locale, activity.title, activity.title_id)}</h3>
                <p className="mt-3 text-base leading-relaxed text-[var(--tnl-body)]">
                    {pick(locale, activity.description, activity.description_id)}
                </p>
            </div>

            <div className={flip ? "lg:order-1" : ""}>
                <div className="assistant-story-media signal-reveal-clip relative">
                    {activityImages.length ? (
                        <>
                            <AssistantMediaGallery
                                images={activityImages}
                                title={pick(locale, activity.title, activity.title_id)}
                                onOpenFullscreen={(idx) => setLightboxIndex(idx)}
                            />
                            <ImageLightboxModal
                                images={activityImages}
                                initialIndex={lightboxIndex ?? 0}
                                isOpen={lightboxIndex !== null}
                                onClose={() => setLightboxIndex(null)}
                            />
                        </>
                    ) : (
                        <div className="activity-placeholder flex h-64 items-center justify-center" aria-hidden="true">
                            <Sparkles className="h-10 w-10" style={{ color: "var(--tnl-tan-text)" }} />
                        </div>
                    )}
                </div>
            </div>
            <span className="sr-only">{t("documentation")}</span>
        </article>
    );
}

// ---------------------------------------------------------------- R&D
function ProjectCard({ project }: { project: Project }) {
    const { locale, t } = useLocale();
    return (
        <article
            className="project-record tnl-scroll-reveal flex flex-col justify-between"
            data-testid={`project-card-${project.id}`}
        >
            <div className="project-metadata flex flex-wrap items-center gap-2">
                {project.cluster ? <span className="tnl-count-chip">{project.cluster}</span> : null}
                {project.year ? (
                    <span className="text-sm" style={{ color: "var(--tnl-body)" }}>
                        {project.year}
                    </span>
                ) : null}
            </div>
            <h3 className="mt-3 text-[19px] font-bold leading-snug">{pick(locale, project.title, project.title_id)}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--tnl-body)]">
                {pick(locale, project.description, project.description_id)}
            </p>
            {project.tags?.length ? (
                <div className="project-tags mt-4 flex flex-wrap gap-2">
                    {project.tags.map((tag) => (
                        <span
                            key={tag}
                            className="rounded-full border px-2.5 py-1 text-xs"
                            style={{ borderColor: "var(--tnl-border)", color: "var(--tnl-tan-text)" }}
                        >
                            {tag}
                        </span>
                    ))}
                </div>
            ) : null}
            {project.focus || project.focus_id ? (
                <p className="mt-3 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                    {t("focus_technology")}: {pick(locale, project.focus, project.focus_id)}
                </p>
            ) : null}
        </article>
    );
}

function formatBytes(bytes?: number | null): string {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ResourceIcon({ type }: { type?: string }) {
    const t = (type || "").toLowerCase();
    if (t === "pdf") return <FileText className="h-4 w-4 shrink-0" style={{ color: "var(--tnl-link)" }} />;
    if (t === "pkt") return <Layers className="h-4 w-4 shrink-0" style={{ color: "var(--tnl-link)" }} />;
    if (t === "py" || t === "txt" || t === "json") return <FileCode className="h-4 w-4 shrink-0" style={{ color: "var(--tnl-link)" }} />;
    return <Download className="h-4 w-4 shrink-0" style={{ color: "var(--tnl-link)" }} />;
}


type CabinetKey = "all" | "lemari-1" | "lemari-2" | "lemari-3";

const CABINET_BENTO_META = [
    { key: "lemari-1", titleKey: "equipment_cabinet_1_title", subKey: "equipment_cabinet_1_sub" },
    { key: "lemari-2", titleKey: "equipment_cabinet_2_title", subKey: "equipment_cabinet_2_sub" },
    { key: "lemari-3", titleKey: "equipment_cabinet_3_title", subKey: "equipment_cabinet_3_sub" },
] as const;

function equipmentCabinetKey(location?: string | null, locationId?: string | null): CabinetKey | null {
    const match = `${location || ""} ${locationId || ""}`.match(/\b(?:lemari|cabinet)\s*(1|2|3)\b/i);
    if (!match) return null;
    return `lemari-${match[1]}` as CabinetKey;
}

function localizedEquipmentLocation(location: string | undefined, locationId: string | null | undefined, locale: "en" | "id"): string {
    if (locale === "id" && locationId?.trim()) return locationId.trim();
    if (!location) return locale === "id" ? "Ruang B-301" : "Room B-301";
    if (locale === "en") {
        return location
            .replace(/^Ruang\s+B-301/i, "Room B-301")
            .replace(/\bLemari\s+(\d+)\b/gi, "Cabinet $1");
    }
    return location
        .replace(/^Room\s+B-301/i, "Ruang B-301")
        .replace(/\bCabinet\s+(\d+)\b/gi, "Lemari $1");
}

function parseEquipmentSpecs(raw: string): { brand: string | null; summary: string } {
    const clean = (raw || "").trim();
    if (!clean) return { brand: null, summary: "" };
    const sepIndex = clean.indexOf(" · ");
    if (sepIndex === -1) return { brand: null, summary: clean };
    const prefix = clean.slice(0, sepIndex).trim();
    const rest = clean.slice(sepIndex + 3).trim();
    const brandMatch = prefix.match(/^(?:Brand|Merk):\s*(.+)$/i);
    if (brandMatch) {
        return { brand: brandMatch[1].trim(), summary: rest };
    }
    if (/^(?:Unbranded \/ Lab Inventory|Inventaris Lab)$/i.test(prefix)) {
        return { brand: null, summary: rest };
    }
    return { brand: null, summary: clean };
}

function formatEquipmentQuantity(item: Equipment, locale: "en" | "id"): string | null {
    if (!item.quantity) return null;
    const rawName = `${item.name || ""} ${item.name_id || ""}`;
    if (/\(\s*1\s*(?:Kotak|Box)\s*\)/i.test(rawName)) {
        return locale === "id" ? "1 Kotak" : "1 Box";
    }
    if (/\(\s*1\s*Set\s*\)/i.test(rawName)) {
        return "1 Set";
    }
    return locale === "id"
        ? `${item.quantity} Unit`
        : `${item.quantity} ${item.quantity === 1 ? "Unit" : "Units"}`;
}

function EquipmentCategoryIcon({ category, className = "h-4 w-4" }: { category: string; className?: string }) {
    const norm = (category || "").trim().toLowerCase();
    if (norm === "server") return <Server className={className} aria-hidden="true" />;
    if (norm === "sdr") return <Radio className={className} aria-hidden="true" />;
    if (norm === "networking") return <Network className={className} aria-hidden="true" />;
    if (norm === "optical") return <FlaskConical className={className} aria-hidden="true" />;
    if (norm.includes("voip") || norm.includes("telepon")) return <Phone className={className} aria-hidden="true" />;
    if (norm === "test_tool") return <Wrench className={className} aria-hidden="true" />;
    return <Cpu className={className} aria-hidden="true" />;
}

/** Unobstructed minimalist media frame for featured equipment without duplicate caption overlays. */
function EquipmentMediaFrame({
    images,
    onImageClick,
}: {
    images: CarouselImage[];
    onImageClick: (index: number) => void;
}) {
    const { locale, t } = useLocale();
    const [index, setIndex] = useState(0);
    const count = images.length;
    const current = count ? index % count : 0;
    const select = (next: number) => setIndex((next + count) % count);

    if (!count) return null;

    return (
        <div
            className="equipment-bento-media group"
            role="group"
            aria-roledescription={t("carousel_roledescription")}
            aria-label={locale === "id" ? "Galeri perangkat" : "Equipment gallery"}
        >
            {images.map((image, position) => (
                <button
                    key={`${image.url}-${position}`}
                    type="button"
                    hidden={position !== current}
                    className={`equipment-media-slide${position === current ? " is-active" : ""}`}
                    aria-label={`${t("carousel_zoom_in")}: ${image.alt || `${t("carousel_slide")} ${position + 1}`}`}
                    onClick={() => onImageClick(position)}
                >
                    <img
                        src={image.url}
                        alt={image.alt || `${t("carousel_slide")} ${position + 1}`}
                        loading="lazy"
                        width={1200}
                        height={750}
                    />
                </button>
            ))}

            <button
                type="button"
                className="equipment-media-expand"
                aria-label={t("carousel_zoom_in")}
                onClick={() => onImageClick(current)}
            >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {count > 1 ? (
                <div className="equipment-media-nav">
                    <button
                        type="button"
                        className="equipment-media-arrow"
                        aria-label={t("carousel_previous")}
                        onClick={() => select(current - 1)}
                    >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <div className="equipment-media-dots" aria-hidden="true">
                        {images.map((img, pos) => (
                            <span
                                key={img.url + pos}
                                className={`equipment-media-dot${pos === current ? " is-active" : ""}`}
                            />
                        ))}
                    </div>
                    <button
                        type="button"
                        className="equipment-media-arrow"
                        aria-label={t("carousel_next")}
                        onClick={() => select(current + 1)}
                    >
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                </div>
            ) : null}
        </div>
    );
}

function featuredBentoSpanClass(index: number, total: number): string {
    if (total === 1) return "is-span-12 is-horizontal";
    if (total === 2) return "is-span-6";
    if (index === 0) return "is-span-7";
    if (index === 1) return "is-span-5";
    if (total === 4 && index >= 2) return "is-span-6";
    return "is-span-4";
}

function EquipmentBentoCard({
    item,
    index,
    featured,
    spanClass,
}: {
    item: Equipment;
    index: number;
    featured: boolean;
    spanClass?: string;
}) {
    const { locale, t } = useLocale();
    const reducedMotion = useReducedMotion();
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

    const statusLabel =
        item.status === "available"
            ? t("status_available")
            : item.status === "in_use"
                ? t("status_in_use")
                : t("status_maintenance");

    const displayName = pick(locale, item.name, item.name_id);
    const categoryLabel = equipmentCategoryLabel(item.category, item.category_id, locale, t);
    const { brand, summary } = parseEquipmentSpecs(pick(locale, item.specs, item.specs_id));
    const quantityBadge = formatEquipmentQuantity(item, locale);
    const locationText = localizedEquipmentLocation(item.location, item.location_id, locale);

    const images: CarouselImage[] = useMemo(() => {
        const list: CarouselImage[] = [];
        if (item.photo_url) {
            list.push({ url: item.photo_url, alt: item.photo_alt || displayName });
        }
        (item.gallery_images ?? []).forEach((img, i) => {
            if (!list.some((existing) => existing.url === img)) {
                list.push({ url: img, alt: `${item.photo_alt || displayName} ${i + 1}` });
            }
        });
        return list;
    }, [item, displayName]);

    const enterProps = reducedMotion
        ? {}
        : {
            initial: { opacity: 0, y: 10 },
            animate: { opacity: 1, y: 0 },
            transition: {
                duration: 0.36,
                delay: Math.min(index, 12) * 0.02,
                ease: SIGNAL_EASE,
            },
        };

    if (featured && images.length > 0) {
        return (
            <m.article
                {...enterProps}
                className={`equipment-featured-card ${spanClass ?? ""}`}
                data-testid={`equipment-card-${item.id}`}
            >
                <EquipmentMediaFrame images={images} onImageClick={(idx) => setLightboxIndex(idx)} />
                <ImageLightboxModal
                    images={images}
                    initialIndex={lightboxIndex ?? 0}
                    isOpen={lightboxIndex !== null}
                    onClose={() => setLightboxIndex(null)}
                />
                <header className="equipment-bento-header">
                    <span className="equipment-bento-cat">
                        <EquipmentCategoryIcon category={item.category} className="h-3.5 w-3.5" />
                        {categoryLabel}
                    </span>
                    <span className="equipment-bento-status" data-testid={`equipment-status-${item.id}`}>
                        <span className="equipment-status-dot" data-status={item.status} aria-hidden="true" />
                        {statusLabel}
                    </span>
                </header>
                <h3>{displayName}</h3>
                {summary || brand ? (
                    <div className="equipment-bento-specs">
                        {brand ? <span className="equipment-brand-pill">{brand}</span> : null}
                        {summary ? <p>{summary}</p> : null}
                    </div>
                ) : null}
                <footer className="equipment-bento-footer">
                    <span className="equipment-bento-meta">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {locationText}
                    </span>
                    {quantityBadge ? <span className="equipment-qty-badge">{quantityBadge}</span> : null}
                </footer>
            </m.article>
        );
    }

    return (
        <m.article
            {...enterProps}
            className="equipment-bento-tile"
            data-testid={`equipment-card-${item.id}`}
        >
            <header className="equipment-bento-header">
                <span className="equipment-bento-cat">
                    <EquipmentCategoryIcon category={item.category} className="h-3.5 w-3.5" />
                    {categoryLabel}
                </span>
                <span className="equipment-tile-right">
                    {quantityBadge ? <span className="equipment-qty-badge">{quantityBadge}</span> : null}
                    <span
                        className="equipment-bento-status equipment-bento-status-compact"
                        data-testid={`equipment-status-${item.id}`}
                        title={statusLabel}
                    >
                        <span className="equipment-status-dot" data-status={item.status} aria-hidden="true" />
                        <span className="sr-only">{statusLabel}</span>
                    </span>
                </span>
            </header>
            <h3>{displayName}</h3>
            {summary || brand ? (
                <div className="equipment-bento-specs">
                    {brand ? <span className="equipment-brand-pill">{brand}</span> : null}
                    {summary ? <p>{summary}</p> : null}
                </div>
            ) : null}
            <footer className="equipment-bento-footer">
                <span className="equipment-bento-meta">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {locationText}
                </span>
                <span className="equipment-bento-status-text">{statusLabel}</span>
            </footer>
        </m.article>
    );
}

function PracticumCard({ mod, index }: { mod: PracticumModule; index: number }) {
    const { locale, t } = useLocale();
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    const resources = mod.resources ?? [];
    const shifts = mod.shifts ?? [];
    // Downloads depend on the CMS available_to_download flag (and presence of file_url);
    // shift schedules stay assistant-only.
    const downloadsLocked =
        mod.resources_restricted === true ||
        mod.available_to_download === false ||
        (resources.length > 0 && resources.every((r) => !r.file_url));
    const shiftsLocked = mod.can_access_modules === false;
    const locked = downloadsLocked;
    const resourceCount = mod.resources_count ?? resources.length;
    const shiftCount = mod.shifts_count ?? shifts.length;
    const fmt = (s: string, n: number) => s.replace("{{count}}", String(n));
    const contactHref = `/contact?topic=academic&ref=practicum-${mod.code || mod.id}`;

    const images: CarouselImage[] = useMemo(() => {
        const list: CarouselImage[] = [];
        if (mod.cover_image) {
            list.push({ url: mod.cover_image, alt: pick(locale, mod.name, mod.name_id), caption: pick(locale, mod.name, mod.name_id) });
        }
        (mod.gallery_images ?? []).forEach((img, i) => {
            if (!list.some((existing) => existing.url === img)) {
                list.push({ url: img, alt: `${pick(locale, mod.name, mod.name_id)} ${i + 1}`, caption: pick(locale, mod.name, mod.name_id) });
            }
        });
        return list;
    }, [mod, locale]);

    return (
        <article
            className="practicum-record tnl-scroll-reveal flex flex-col"
            data-testid={`practicum-card-${mod.id}`}
        >
            <div>
                <div className="flex items-baseline justify-between gap-2">
                    <span className="practicum-index" aria-hidden="true">
                        {String(index + 1).padStart(2, "0")}
                    </span>
                    {mod.code ? (
                        <span className="tnl-count-chip text-xs">
                            {mod.code}
                            {pick(locale, mod.semester, mod.semester_id) ? ` · ${pick(locale, mod.semester, mod.semester_id)}` : ""}
                        </span>
                    ) : null}
                </div>

                {images.length > 0 ? (
                    <div className="mt-4 mb-3">
                        <FadeCarousel
                            images={images}
                            aspectRatio="aspect-[16/9]"
                            className="rounded-xl border border-[var(--tnl-border)] overflow-hidden"
                            onImageClick={(idx) => setLightboxIndex(idx)}
                        />
                        <ImageLightboxModal
                            images={images}
                            initialIndex={lightboxIndex ?? 0}
                            isOpen={lightboxIndex !== null}
                            onClose={() => setLightboxIndex(null)}
                        />
                    </div>
                ) : null}

                <h3 className="mt-3 text-[19px] font-bold leading-snug">{pick(locale, mod.name, mod.name_id)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--tnl-body)]">
                    {pick(locale, mod.description, mod.description_id)}
                </p>

                {resources.length || (locked && resourceCount) ? (
                    <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--tnl-border)" }}>
                        <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>
                            <Download className="h-3.5 w-3.5" />
                            {t("resources")} ({resourceCount})
                        </h4>
                        {locked ? (
                            <div data-testid={`practicum-locked-${mod.id}`} className="flex flex-col gap-2">
                                {resources.map((res, idx) => (
                                    <div
                                        key={res.id || idx}
                                        className="practicum-resource-link flex items-center justify-between gap-2 opacity-75"
                                        aria-disabled="true"
                                    >
                                        <div className="flex min-w-0 items-center gap-2">
                                            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                            <span className="min-w-0 truncate font-medium">{pick(locale, res.title, res.title_id)}</span>
                                        </div>
                                        <span className="shrink-0 rounded px-1.5 py-0.5 text-xs font-mono border" style={{ borderColor: "var(--tnl-border)", color: "var(--tnl-body)" }}>
                                            {res.file_type?.toUpperCase() || t("file_badge")}
                                            {res.size_bytes ? ` · ${formatBytes(res.size_bytes)}` : ""}
                                        </span>
                                    </div>
                                ))}
                                {resourceCount > resources.length
                                    ? <p className="text-xs" style={{ color: "var(--tnl-body)" }}>{fmt(t("practicum_locked_resources"), resourceCount)}</p>
                                    : null}
                            </div>
                        ) : (
                            <div className="flex flex-col gap-2">
                                {resources.map((res, idx) => (
                                    <a
                                        key={res.id || idx}
                                        href={res.file_url}
                                        download
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="practicum-resource-link group"
                                        data-testid={`practicum-resource-${mod.id}-${idx}`}
                                    >
                                        <div className="flex min-w-0 items-center gap-2">
                                            <ResourceIcon type={res.file_type} />
                                            <span className="font-medium group-hover:underline">{pick(locale, res.title, res.title_id)}</span>
                                        </div>
                                        <span className="shrink-0 rounded px-1.5 py-0.5 text-xs font-mono border" style={{ borderColor: "var(--tnl-border)", color: "var(--tnl-body)" }}>
                                            {res.file_type?.toUpperCase() || t("file_badge")}
                                            {res.size_bytes ? ` · ${formatBytes(res.size_bytes)}` : ""}
                                        </span>
                                    </a>
                                ))}
                            </div>
                        )}
                    </div>
                ) : null}

                {shifts.length ? (
                    <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--tnl-border)" }}>
                        <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>
                            <Clock className="h-3.5 w-3.5" />
                            {t("shift_schedule")}
                        </h4>
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-sm" aria-label={`${t("shift_schedule")} — ${pick(locale, mod.name, mod.name_id)}`}>
                                <thead>
                                    <tr className="border-b text-xs font-semibold" style={{ borderColor: "var(--tnl-border)", color: "var(--tnl-tan-text)" }}>
                                        <th scope="col" className="py-1.5 pr-2">{t("day")}</th>
                                        <th scope="col" className="py-1.5 px-2">{t("time_slot")}</th>
                                        <th scope="col" className="py-1.5 px-2">{t("coordinator")}</th>
                                        <th scope="col" className="py-1.5 pl-2">{t("room")}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y" style={{ borderColor: "var(--tnl-border)" }}>
                                    {shifts.map((sh, idx) => (
                                        <tr key={sh.id || idx}>
                                            <td className="py-2 pr-2 font-semibold" style={{ color: "var(--tnl-link)" }}>{localizeDay(sh.day, locale)}</td>
                                            <td className="py-2 px-2 whitespace-nowrap">{sh.time_slot}</td>
                                            <td className="py-2 px-2">{sh.coordinator_name}</td>
                                            <td className="py-2 pl-2 whitespace-nowrap" style={{ color: "var(--tnl-body)" }}>{sh.room || "—"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : shiftsLocked && shiftCount ? (
                    <p className="mt-5 border-t pt-4 text-xs" style={{ borderColor: "var(--tnl-border)", color: "var(--tnl-body)" }}>
                        {fmt(t("practicum_locked_shifts"), shiftCount)}
                    </p>
                ) : null}

                {downloadsLocked && (resources.length > 0 || resourceCount > 0) ? (
                    <div
                        className="mt-5 rounded-xl border p-4"
                        style={{ borderColor: "var(--tnl-border)" }}
                        data-testid={`practicum-assistant-lock-${mod.id}`}
                    >
                        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("practicum_locked_title")}
                        </p>
                        <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--tnl-body)" }}>
                            {t("practicum_locked_note")}
                        </p>
                        <Link
                            to={contactHref}
                            data-testid={`practicum-contact-cta-${mod.id}`}
                            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors hover:opacity-80"
                            style={{ borderColor: "var(--tnl-border)", color: "var(--tnl-link)" }}
                        >
                            <MessageCircle className="h-4 w-4" aria-hidden="true" />
                            {t("practicum_contact_cta")}
                        </Link>
                    </div>
                ) : null}
            </div>
        </article>
    );
}

export function ActivityCollection() {
    const { locale, t } = useLocale();
    const reducedMotion = useReducedMotion();
    const [params, setParams] = useSearchParams();
    // URL remains the single selection source; in-page sliding tabs also update it.
    const tab = normalizeTab(params.get("tab"));
    const tabList: { key: TabKey; label: string }[] = [
        { key: "rd", label: t("nav_rd") },
        { key: "practicum", label: t("nav_practicum") },
        { key: "events", label: t("nav_events") },
        { key: "assistant", label: t("nav_assistant") },
    ];
    const selectTab = (next: TabKey) => {
        const updated = new URLSearchParams(params);
        updated.set("tab", next);
        setParams(updated, { replace: false });
    };
    const [equipCat, setEquipCat] = useState<string>("all");
    const [equipCabinet, setEquipCabinet] = useState<CabinetKey>("all");
    const [equipQuery, setEquipQuery] = useState("");
    const [debouncedEquipQuery, setDebouncedEquipQuery] = useState("");

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedEquipQuery(equipQuery.trim().toLowerCase()), 180);
        return () => window.clearTimeout(timer);
    }, [equipQuery]);


    const projectsQuery = useProjects(undefined, { enabled: tab === "rd" });
    const practicumQuery = usePracticum({ enabled: tab === "practicum" });
    const equipmentQuery = useEquipment(undefined, { enabled: tab === "rd" });
    const eventsQuery = useEvents(undefined, { enabled: tab === "events" });
    const activitiesQuery = useActivities(undefined, { enabled: tab === "assistant" });
    const { data: projects, isLoading: projectsLoading, isError: projectsError, isFetching: projectsFetching, refetch: retryProjects } = projectsQuery;
    const { data: practicum, isLoading: practicumLoading, isError: practicumError, isFetching: practicumFetching, refetch: retryPracticum } = practicumQuery;
    const { data: equipment, isLoading: equipLoading, isError: equipError, isFetching: equipFetching, refetch: retryEquipment } = equipmentQuery;
    const { data: events, isLoading: eventsLoading, isError: eventsError, isFetching: eventsFetching, refetch: retryEvents } = eventsQuery;
    const { data: activities, isLoading: activitiesLoading, isError: activitiesError, isFetching: activitiesFetching, refetch: retryActivities } = activitiesQuery;

    const clusters = useMemo(() => (projects ?? []).filter((p) => p.kind === "rd" && !p.is_testbed), [projects]);
    const testbeds = useMemo(() => (projects ?? []).filter((p) => p.is_testbed), [projects]);
    const outreach = useMemo(() => (projects ?? []).filter((p) => p.kind === "social" && !p.is_testbed), [projects]);

    const equipmentCategories = useMemo(() => {
        const primaryPresets: PresetEquipKey[] = ["server", "sdr", "networking", "optical", "test_tool"];
        const counts = new Map<string, number>();
        for (const eq of equipment ?? []) {
            const norm = (eq.category || "").trim().toLowerCase() || "other";
            counts.set(norm, (counts.get(norm) ?? 0) + 1);
        }
        const list: Array<{ key: string; testIdKey: string; label: string; count: number }> = [
            { key: "all", testIdKey: "all", label: t("all_equipment"), count: (equipment ?? []).length },
            ...primaryPresets.map((key) => ({
                key,
                testIdKey: key,
                label: t(PRESET_EQUIP_LABELS[key]),
                count: counts.get(key) ?? 0,
            })),
        ];
        const seen = new Set<string>(Object.keys(PRESET_EQUIP_LABELS));
        for (const eq of equipment ?? []) {
            const norm = (eq.category || "").trim().toLowerCase();
            if (!norm || seen.has(norm)) continue;
            seen.add(norm);
            list.push({
                key: norm,
                testIdKey: norm.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "custom",
                label: equipmentCategoryLabel(eq.category, eq.category_id, locale, t),
                count: counts.get(norm) ?? 0,
            });
        }
        list.push({ key: "other", testIdKey: "other", label: t("category_other"), count: counts.get("other") ?? 0 });
        return list;
    }, [equipment, locale, t]);

    const cabinetStats = useMemo(() => {
        const items = equipment ?? [];
        const totalUnits = items.reduce((sum, eq) => sum + (eq.quantity || 1), 0);
        const byCabinet: Record<"lemari-1" | "lemari-2" | "lemari-3", { items: number; units: number }> = {
            "lemari-1": { items: 0, units: 0 },
            "lemari-2": { items: 0, units: 0 },
            "lemari-3": { items: 0, units: 0 },
        };
        for (const eq of items) {
            const key = equipmentCabinetKey(eq.location, eq.location_id);
            if (key && key !== "all") {
                byCabinet[key].items += 1;
                byCabinet[key].units += eq.quantity || 1;
            }
        }
        return { totalItems: items.length, totalUnits, byCabinet };
    }, [equipment]);

    const filteredEquip = useMemo(() => {
        if (!equipment) return [];
        const q = equipQuery.trim().toLowerCase();
        return equipment.filter((eq) => {
            if (equipCat !== "all" && (eq.category || "").trim().toLowerCase() !== equipCat) return false;
            if (equipCabinet !== "all" && equipmentCabinetKey(eq.location, eq.location_id) !== equipCabinet) return false;
            if (q) {
                const haystack = [
                    eq.name,
                    eq.name_id,
                    eq.specs,
                    eq.specs_id,
                    eq.location,
                    eq.location_id,
                    localizedEquipmentLocation(eq.location, eq.location_id, locale),
                    eq.category,
                    eq.category_id,
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
    }, [equipment, equipCat, equipCabinet, equipQuery, locale]);

    const featuredEquip = useMemo(
        () => filteredEquip.filter((eq) => Boolean(eq.photo_url) || (eq.gallery_images?.length ?? 0) > 0),
        [filteredEquip],
    );
    const catalogEquip = useMemo(
        () => filteredEquip.filter((eq) => !eq.photo_url && (eq.gallery_images?.length ?? 0) === 0),
        [filteredEquip],
    );
    const hasCabinetTiles =
        cabinetStats.byCabinet["lemari-1"].items > 0 ||
        cabinetStats.byCabinet["lemari-2"].items > 0 ||
        cabinetStats.byCabinet["lemari-3"].items > 0;
    const equipFilterStateKey = `${equipCat}-${equipCabinet}-${debouncedEquipQuery}-${Boolean(equipLoading && !equipment)}`;
    const equipResultsNode = (
        <>
            {equipError ? (
                <div className="mt-8">
                    <PublicRequestError
                        onRetry={() => void retryEquipment()}
                        retrying={equipFetching}
                        locale={locale}
                        testId="equipment-error"
                        stale={Boolean(equipment)}
                    />
                </div>
            ) : null}
            {equipLoading && !equipment ? (
                <div className="mt-8">
                    <Spinner variant="cards" label={t("loading")} />
                </div>
            ) : equipError && !equipment ? null : filteredEquip.length === 0 ? (
                <div className="mt-8">
                    <EmptyState
                        title={t("coming_soon")}
                        body={
                            equipCat !== "all" || equipCabinet !== "all" || equipQuery.trim()
                                ? t("equipment_no_matches")
                                : t("coming_soon_body")
                        }
                        testId="equipment-empty-state"
                        icon={<Cpu className="h-7 w-7" style={{ color: "var(--tnl-tan-text)" }} />}
                    />
                    {equipCat !== "all" || equipCabinet !== "all" || equipQuery.trim() ? (
                        <div className="mt-4 flex justify-center">
                            <button
                                type="button"
                                onClick={() => {
                                    setEquipCat("all");
                                    setEquipCabinet("all");
                                    setEquipQuery("");
                                }}
                                className="tnl-btn tnl-btn-outline"
                                data-testid="equipment-reset-filters"
                            >
                                {t("equipment_reset_filters")}
                            </button>
                        </div>
                    ) : null}
                </div>
            ) : (
                <div className="equipment-bento-tiers">
                    {featuredEquip.length > 0 ? (
                        <div className="equipment-tier-block">
                            {catalogEquip.length > 0 ? (
                                <p className="equipment-tier-label">
                                    <span>{t("equipment_tier_featured")}</span>
                                    <span className="tabular-nums">{featuredEquip.length}</span>
                                </p>
                            ) : null}
                            <div className="equipment-bento-featured">
                                {featuredEquip.map((item, idx) => (
                                    <EquipmentBentoCard
                                        key={item.id}
                                        item={item}
                                        index={idx}
                                        featured
                                        spanClass={featuredBentoSpanClass(idx, featuredEquip.length)}
                                    />
                                ))}
                            </div>
                        </div>
                    ) : null}

                    {catalogEquip.length > 0 ? (
                        <div className="equipment-tier-block">
                            <p className="equipment-tier-label">
                                <span>{t("equipment_tier_catalog")}</span>
                                <span className="tabular-nums">{catalogEquip.length}</span>
                            </p>
                            <div className="equipment-bento-catalog">
                                {catalogEquip.map((item, idx) => (
                                    <EquipmentBentoCard
                                        key={item.id}
                                        item={item}
                                        index={idx}
                                        featured={false}
                                    />
                                ))}
                            </div>
                        </div>
                    ) : null}
                </div>
            )}
        </>
    );

    return (
            <section className="tnl-section activity-editorial activity-collection">
                <div className="tnl-container">
                    <div
                        role="tablist"
                        aria-label={t("nav_activity")}
                        className="activity-inpage-tablist"
                        data-testid="activity-inpage-tabs"
                        onKeyDown={(event) => {
                            const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
                            const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
                            if (current < 0) return;
                            let next = current;
                            if (event.key === "ArrowRight") next = (current + 1) % buttons.length;
                            else if (event.key === "ArrowLeft") next = (current - 1 + buttons.length) % buttons.length;
                            else if (event.key === "Home") next = 0;
                            else if (event.key === "End") next = buttons.length - 1;
                            else return;
                            event.preventDefault();
                            buttons[next].focus();
                            buttons[next].click();
                        }}
                    >
                        {tabList.map((item) => {
                            const active = tab === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    role="tab"
                                    id={`activity-tab-${item.key}`}
                                    aria-selected={active}
                                    aria-controls={`activity-panel-${item.key}`}
                                    tabIndex={active ? 0 : -1}
                                    onClick={() => selectTab(item.key)}
                                    className="activity-inpage-tab"
                                    data-testid={`activity-inpage-tab-${item.key}`}
                                >
                                    {active && !reducedMotion ? (
                                        <m.span
                                            layoutId="activity-tab-pill"
                                            className="activity-inpage-tab-pill"
                                            aria-hidden="true"
                                            transition={{ type: "spring", stiffness: 420, damping: 34 }}
                                        />
                                    ) : active ? (
                                        <span className="activity-inpage-tab-pill" aria-hidden="true" />
                                    ) : null}
                                    <span className="relative z-10">{item.label}</span>
                                </button>
                            );
                        })}
                    </div>
                    <SignalStateSwap stateKey={tab}>
                    {tab === "rd" ? (
                        <div role="region" id="activity-panel-rd" aria-label={t("nav_rd")} data-testid="activity-panel-rd">
                            <SectionHeading
                                title={t("research_clusters")}
                                count={clusters.length}
                                countLabel={locale === "id" ? "klaster" : clusters.length === 1 ? "cluster" : "clusters"}
                                testId="rd-clusters-heading"
                            />
                            {projectsError ? (
                                <PublicRequestError
                                    onRetry={() => void retryProjects()}
                                    retrying={projectsFetching}
                                    locale={locale}
                                    testId="rd-projects-error"
                                    stale={Boolean(projects)}
                                />
                            ) : null}
                            {projectsLoading && !projects ? (
                                <Spinner variant="cards" label={t("loading")} />
                            ) : projectsError && !projects ? null : clusters.length === 0 ? (
                                <EmptyState
                                    title={t("coming_soon")}
                                    body={t("empty_projects")}
                                    testId="rd-empty-state"
                                    icon={<FlaskConical className="h-7 w-7" style={{ color: "var(--tnl-tan-text)" }} />}
                                />
                            ) : (
                                <div className="research-collection">
                                    {clusters.map((p) => (
                                        <ProjectCard key={p.id} project={p} />
                                    ))}
                                </div>
                            )}

                            {testbeds.length ? (
                                <div className="mt-14">
                                    <SectionHeading title={t("testbeds")} count={testbeds.length} countLabel={locale === "id" ? "testbed" : testbeds.length === 1 ? "testbed" : "testbeds"} testId="testbeds-heading" />
                                    <div className="research-collection research-testbeds">
                                        {testbeds.map((p) => (
                                            <ProjectCard key={p.id} project={p} />
                                        ))}
                                    </div>
                                </div>
                            ) : null}

                            {outreach.length ? (
                                <div className="mt-14">
                                    <SectionHeading title={t("outreach")} count={outreach.length} countLabel={locale === "id" ? "kegiatan" : outreach.length === 1 ? "programme" : "programmes"} testId="outreach-heading" />
                                    <div className="research-collection research-outreach">
                                        {outreach.map((p) => (
                                            <ProjectCard key={p.id} project={p} />
                                        ))}
                                    </div>
                                </div>
                            ) : null}

                            <div className="activity-equipment-section" id="equipment" data-testid="lab-equipment-section">
                                <SectionHeading
                                    title={t("lab_equipment")}
                                    description={t("equipment_subtitle")}
                                    count={filteredEquip.length}
                                    countLabel={locale === "id" ? "perangkat" : filteredEquip.length === 1 ? "item" : "items"}
                                    testId="equipment-heading"
                                />

                                {(equipment?.length ?? 0) > 0 && hasCabinetTiles ? (
                                    <div
                                        className="equipment-bento-telemetry"
                                        role="group"
                                        aria-label={t("equipment_overview")}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => setEquipCabinet("all")}
                                            aria-pressed={equipCabinet === "all"}
                                            className={`equipment-telemetry-tile equipment-telemetry-overview${equipCabinet === "all" ? " is-selected" : ""}`}
                                            data-testid="equipment-cabinet-filter-all"
                                        >
                                            <span className="equipment-telemetry-kicker">{t("all_equipment")}</span>
                                            <strong className="equipment-telemetry-value">{cabinetStats.totalItems}</strong>
                                            <span className="equipment-telemetry-sub">
                                                {cabinetStats.totalUnits} {cabinetStats.totalUnits === 1 ? t("equipment_unit_singular") : t("equipment_units_suffix")} · {t("equipment_overview")}
                                            </span>
                                        </button>

                                        {CABINET_BENTO_META.map(({ key: cabKey, titleKey, subKey }) => {
                                            const stat = cabinetStats.byCabinet[cabKey];
                                            if (!stat.items) return null;
                                            const active = equipCabinet === cabKey;
                                            return (
                                                <button
                                                    key={cabKey}
                                                    type="button"
                                                    onClick={() => setEquipCabinet(active ? "all" : cabKey)}
                                                    aria-pressed={active}
                                                    className={`equipment-telemetry-tile${active ? " is-selected" : ""}`}
                                                    data-testid={`equipment-cabinet-filter-${cabKey}`}
                                                >
                                                    <span className="equipment-telemetry-kicker">{t(titleKey)}</span>
                                                    <strong className="equipment-telemetry-value">{stat.items}</strong>
                                                    <span className="equipment-telemetry-sub">{t(subKey)}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                ) : null}

                                <div className="equipment-controls-bar">
                                    <div className="equipment-filters" role="group" aria-label={t("lab_equipment")}>
                                        {equipmentCategories.map((cat) => (
                                            <button
                                                key={cat.key}
                                                type="button"
                                                onClick={() => setEquipCat(cat.key)}
                                                aria-pressed={equipCat === cat.key}
                                                className={`equipment-filter${equipCat === cat.key ? " is-selected" : ""}`}
                                                data-testid={`equipment-cat-filter-${cat.testIdKey}`}
                                            >
                                                <span>{cat.label}</span>
                                                {cat.count > 0 ? (
                                                    <span className="equipment-filter-count" aria-hidden="true">{cat.count}</span>
                                                ) : null}
                                            </button>
                                        ))}
                                    </div>

                                    {(equipment?.length ?? 0) > 0 ? (
                                        <div className="equipment-search-wrap">
                                            <Search className="equipment-search-icon h-4 w-4" aria-hidden="true" />
                                            <input
                                                type="search"
                                                value={equipQuery}
                                                onChange={(e) => setEquipQuery(e.target.value)}
                                                placeholder={t("equipment_search_placeholder")}
                                                aria-label={t("equipment_search_placeholder")}
                                                className="equipment-search-input"
                                                data-testid="equipment-search-input"
                                            />
                                            {equipQuery ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setEquipQuery("")}
                                                    aria-label={t("equipment_clear_search")}
                                                    className="equipment-search-clear"
                                                    data-testid="equipment-search-clear"
                                                >
                                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                                </button>
                                            ) : null}
                                        </div>
                                    ) : null}
                                </div>

                                {(equipCat !== "all" || equipCabinet !== "all" || equipQuery.trim()) ? (
                                    <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label={locale === "id" ? "Filter peralatan aktif" : "Active equipment filters"} data-testid="equipment-active-chips">
                                        {equipCat !== "all" ? (
                                            <button type="button" className="tnl-filter-chip-active" onClick={() => setEquipCat("all")}>
                                                <span>{equipmentCategories.find((c) => c.key === equipCat)?.label ?? equipCat}</span>
                                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                            </button>
                                        ) : null}
                                        {equipCabinet !== "all" ? (
                                            <button type="button" className="tnl-filter-chip-active" onClick={() => setEquipCabinet("all")}>
                                                <span>{t(CABINET_BENTO_META.find((c) => c.key === equipCabinet)?.titleKey ?? "equipment_overview")}</span>
                                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                            </button>
                                        ) : null}
                                        {equipQuery.trim() ? (
                                            <button type="button" className="tnl-filter-chip-active" onClick={() => setEquipQuery("")}>
                                                <span>{locale === "id" ? "Cari" : "Search"}: {equipQuery.trim()}</span>
                                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                            </button>
                                        ) : null}
                                        {filteredEquip.length > 0 ? (
                                            <button
                                                type="button"
                                                onClick={() => { setEquipCat("all"); setEquipCabinet("all"); setEquipQuery(""); }}
                                                className="min-h-[36px] px-2 text-xs font-semibold hover:underline"
                                                style={{ color: "var(--tnl-link)" }}
                                            >
                                                {t("equipment_reset_filters")}
                                            </button>
                                        ) : null}
                                    </div>
                                ) : null}

                                {reducedMotion ? (
                                    <div key={equipFilterStateKey}>{equipResultsNode}</div>
                                ) : (
                                    <AnimatePresence mode="wait">
                                        <m.div
                                            key={equipFilterStateKey}
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            transition={{ duration: 0.16, ease: SIGNAL_EASE_LEAVE }}
                                        >
                                            {equipResultsNode}
                                        </m.div>
                                    </AnimatePresence>
                                )}
                            </div>
                        </div>
                    ) : null}

                    {tab === "practicum" ? (
                        <div role="region" id="activity-panel-practicum" aria-label={t("nav_practicum")} data-testid="activity-panel-practicum">
                            <SectionHeading
                                title={t("practicum_modules")}
                                count={(practicum ?? []).length}
                                countLabel={locale === "id" ? "modul" : (practicum ?? []).length === 1 ? "module" : "modules"}
                                testId="practicum-heading"
                            />
                            {practicumError ? (
                                <PublicRequestError
                                    onRetry={() => void retryPracticum()}
                                    retrying={practicumFetching}
                                    locale={locale}
                                    testId="practicum-error"
                                    stale={Boolean(practicum)}
                                />
                            ) : null}
                            {practicumLoading && !practicum ? (
                                <Spinner variant="cards" label={t("loading")} />
                            ) : practicumError && !practicum ? null : (practicum ?? []).length === 0 ? (
                                <EmptyState title={t("coming_soon")} body={t("coming_soon_body")} testId="practicum-empty-state" />
                            ) : (
                                <div className="practicum-collection">
                                    {(practicum ?? []).map((mod, i) => (
                                        <PracticumCard key={mod.id} mod={mod} index={i} />
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : null}

                    {tab === "events" ? (
                        <div role="region" id="activity-panel-events" aria-label={t("nav_events")} data-testid="activity-panel-events">
                            <SectionHeading
                                title={t("events_heading")}
                                description={t("events_subtitle")}
                                count={(events ?? []).length}
                                countLabel={locale === "id" ? "acara" : (events ?? []).length === 1 ? "event" : "events"}
                                testId="events-heading"
                            />
                            {eventsError ? (
                                <PublicRequestError
                                    onRetry={() => void retryEvents()}
                                    retrying={eventsFetching}
                                    locale={locale}
                                    testId="events-error"
                                    stale={Boolean(events)}
                                />
                            ) : null}
                            {eventsLoading && !events ? (
                                <Spinner variant="cards" label={t("loading")} />
                            ) : eventsError && !events ? null : (events ?? []).length === 0 ? (
                                <EmptyState
                                    title={t("coming_soon")}
                                    body={t("empty_events")}
                                    testId="events-empty-state"
                                    icon={<GraduationCap className="h-7 w-7" style={{ color: "var(--tnl-tan-text)" }} />}
                                />
                            ) : (
                                <div className="event-collection">
                                    {(events ?? []).map((ev) => (
                                        <EventCard key={ev.id} event={ev} />
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : null}

                    {tab === "assistant" ? (
                        <div role="region" id="activity-panel-assistant" aria-label={t("nav_assistant")} data-testid="activity-panel-assistant">
                            <SectionHeading
                                title={t("nav_assistant")}
                                count={(activities ?? []).length}
                                countLabel={locale === "id" ? "kegiatan" : (activities ?? []).length === 1 ? "activity" : "activities"}
                                testId="assistant-activity-heading"
                            />
                            {activitiesError ? (
                                <PublicRequestError
                                    onRetry={() => void retryActivities()}
                                    retrying={activitiesFetching}
                                    locale={locale}
                                    testId="activities-error"
                                    stale={Boolean(activities)}
                                />
                            ) : null}
                            {activitiesLoading && !activities ? (
                                <Spinner variant="cards" label={t("loading")} />
                            ) : activitiesError && !activities ? null : (activities ?? []).length === 0 ? (
                                <EmptyState
                                    title={t("coming_soon")}
                                    body={t("empty_activities")}
                                    testId="activities-empty-state"
                                    icon={<Users className="h-7 w-7" style={{ color: "var(--tnl-tan-text)" }} />}
                                />
                            ) : (
                                <div className="divide-y" style={{ borderColor: "var(--tnl-border)" }}>
                                    {(activities ?? []).map((a, i) => (
                                        <ActivityRow key={a.id} activity={a} index={i} />
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : null}
                    </SignalStateSwap>
                </div>
            </section>
    );
}
