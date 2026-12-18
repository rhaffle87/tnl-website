import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Calendar, MapPin } from "lucide-react";
import { useSubmitRegistration } from "@/lib/api/hooks";
import { pick, useLocale } from "@/lib/i18n/i18n";
import { localizeEventType } from "@/lib/i18n/categoryLabels";
import type { LabEvent } from "@/lib/types/types";
import { TnlLogo } from "@/components/site/TnlLogo";
import { formatDate, handlePreviewAnchorClick } from "@/components/site/Primitives";
import { ImageLightboxModal, type CarouselImage } from "@/components/site/MediaCarousel";
import { getRegistrationCopy, getRegistrationState, RegistrationForm } from "@/components/site/RegistrationForm";
import "./utility-editorial.css";
import "./activity-editorial.css";
import "./event-portal.css";

/** One editorial portal for every event, populated entirely by its CMS record. */
export function EventPortal({ event, preview = false }: { event: LabEvent; preview?: boolean }) {
    return preview ? <EventPortalContent event={event} preview /> : <LiveEventPortal event={event} />;
}

function LiveEventPortal({ event }: { event: LabEvent }) {
    const submitRegistration = useSubmitRegistration(event.id);
    return <EventPortalContent event={event} submitRegistration={submitRegistration} />;
}

function EventPortalContent({ event, preview = false, submitRegistration }: {
    event: LabEvent;
    preview?: boolean;
    submitRegistration?: { mutateAsync: (data: FormData) => Promise<unknown> };
}) {
    const { locale, t } = useLocale();
    const [lightboxState, setLightboxState] = useState<{ items: CarouselImage[]; index: number } | null>(null);
    const key = event.slug || event.id;
    const title = pick(locale, event.title, event.title_id);
    const description = pick(locale, event.description, event.description_id);
    const heroImage = event.hero_image || "/assets/events/portal-network.svg";
    const { closed, waitlist } = getRegistrationState(event);
    const copy = getRegistrationCopy(event, locale);
    const originalDeadline = (event.original_registration_deadline || event.registration_deadline || event.reg_close_date || "").trim();
    const extendedDeadline = (event.registration_extended_deadline || "").trim();
    const isExtended = Boolean(event.is_registration_extended || (extendedDeadline && (!originalDeadline || extendedDeadline > originalDeadline)));
    const showExtendedActive = isExtended && !closed && Boolean(extendedDeadline);
    const extendedNote = pick(locale, event.registration_extended_note, event.registration_extended_note_id)
        || (locale === "id" ? "Waktu pendaftaran diperpanjang untuk peserta baru." : "Additional time is open for new registrations.");
    const images = useMemo(
        () => [...new Set([event.cover_image, ...(event.poster_urls ?? []), ...(event.gallery_images ?? [])].filter((url): url is string => Boolean(url)))],
        [event.cover_image, event.poster_urls, event.gallery_images],
    );
    const galleryLightboxItems: CarouselImage[] = useMemo(
        () => images.map((url, idx) => ({ url, alt: idx === 0 ? title : `${title} — ${idx + 1}` })),
        [images, title],
    );
    const docLightboxItems: CarouselImage[] = useMemo(
        () => (event.documentation ?? []).map((doc, idx) => ({ url: doc.url, alt: doc.alt || `${title} — ${t("documentation")} ${idx + 1}` })),
        [event.documentation, title, t],
    );
    const scheduleLabel = event.event_status === "ongoing" ? (locale === "id" ? "Berlangsung" : "In progress")
        : event.event_status === "past" ? t("reg_past") : t("reg_upcoming");
    const type = localizeEventType(event.type, locale) || t("nav_events").toUpperCase();
    const overviewLabel = locale === "id" ? "Tentang acara" : "About the event";
    const registrationLabel = locale === "id" ? "Pendaftaran" : "Registration";
    const contactsLabel = locale === "id" ? "Kontak panitia" : "Event contacts";
    const announcementEnabled = Boolean(event.announcement_enabled);
    const announcementHref = `/activity/events/${encodeURIComponent(key)}/announcement`;
    const announcementLabel = locale === "id" ? "Cek Hasil Seleksi" : "Check Selection Result";

    return (
        <article className="utility-editorial event-portal" data-testid="event-portal" data-preview={preview || undefined} data-hero-artwork={event.hero_image ? "custom" : "automatic"} data-hero-position={event.hero_position || "center"} data-portal-accent={event.portal_accent || "sand"}
            onClickCapture={preview ? handlePreviewAnchorClick : undefined}>
            <header className="utility-masthead portal-masthead">
                <div className="portal-backdrop" aria-hidden="true" data-testid="event-hero-backdrop">
                    <img src={heroImage} alt="" fetchPriority="high" width={1600} height={900} />
                </div>
                <div className="tnl-container">
                    <div className="portal-topline">
                        <Link to="/activity?tab=events" viewTransition className="portal-back" data-testid="event-detail-back">
                            <ArrowLeft aria-hidden="true" className="size-4" />{locale === "id" ? "Semua acara" : "All events"}
                        </Link>
                        <span className="portal-imprint">TNL / ITS</span>
                    </div>
                    <div className="portal-hero" data-has-media={images.length > 0}>
                        <div className="portal-hero-copy">
                            <div className="portal-eyebrow">
                                <p data-testid={`event-type-badge-${key}`}>{type}</p>
                                {event.event_status ? <span className="portal-status" data-testid={`event-status-badge-${key}`}>{scheduleLabel}</span> : null}
                                {showExtendedActive ? <span className="portal-extended-badge" data-testid={`event-extended-badge-${key}`}>{locale === "id" ? "Pendaftaran diperpanjang" : "Extended registration"}</span> : null}
                                {announcementEnabled ? <span className="portal-extended-badge" data-testid={`event-announcement-badge-${key}`}>{locale === "id" ? "Hasil seleksi diumumkan" : "Selection results open"}</span> : null}
                            </div>
                            <h1 className="utility-title portal-title" data-testid={`event-title-${key}`}>{title}</h1>
                            <div className="portal-host"><TnlLogo variant="white" className="size-9 shrink-0" /><p>{locale === "id" ? "Laboratorium Jaringan Telekomunikasi" : "Telecommunication Network Laboratory"}<span>Institut Teknologi Sepuluh Nopember</span></p></div>
                            <div className="portal-hero-action">
                                {closed && announcementEnabled ? (
                                    <Link to={announcementHref} viewTransition className="utility-button utility-button-primary" data-testid={`event-announcement-cta-${key}`}>
                                        {announcementLabel}
                                        <ArrowRight aria-hidden="true" className="size-4" />
                                    </Link>
                                ) : closed ? (
                                    <button type="button" disabled className="utility-button" data-testid={`event-register-button-${key}`}>{copy.label}</button>
                                ) : (
                                    <a href="#form-section" className="utility-button utility-button-primary" data-testid={`event-register-button-${key}`}>{copy.label}<ArrowRight aria-hidden="true" className="size-4" /></a>
                                )}
                                {closed && announcementEnabled ? (
                                    <p className="portal-note" data-testid={`event-reg-note-${key}`}>
                                        {locale === "id"
                                            ? "Pendaftaran telah ditutup. Silakan masukkan NRP Anda di halaman pengumuman untuk mengecek hasil seleksi."
                                            : "Registration has closed. Enter your NRP on the announcement page to check your selection status."}
                                    </p>
                                ) : copy.note ? <p className="portal-note" data-testid={`event-reg-note-${key}`}>{copy.note}</p> : null}
                            </div>
                        </div>
                    </div>
                    <dl className="portal-facts portal-hero-facts" aria-label={locale === "id" ? "Informasi acara" : "Event information"}>
                        <div><dt><Calendar aria-hidden="true" className="size-4" />{t("date")}</dt><dd data-testid={`event-date-${key}`}>
                            {event.start_date ? <time dateTime={event.start_date}>{formatDate(event.start_date, locale)}</time> : (locale === "id" ? "Akan diumumkan" : "To be announced")}
                            {event.end_date && event.end_date !== event.start_date ? <> – <time dateTime={event.end_date}>{formatDate(event.end_date, locale)}</time></> : null}
                        </dd></div>
                        {event.location || event.location_id ? <div><dt><MapPin aria-hidden="true" className="size-4" />{t("location")}</dt><dd>{pick(locale, event.location, event.location_id)}</dd></div> : null}
                        {showExtendedActive ? <div className="portal-hero-fact-extended"><dt>{locale === "id" ? "Diperpanjang hingga" : "Extended until"}</dt><dd data-testid={`event-extended-deadline-${key}`}><time dateTime={extendedDeadline}>{formatDate(extendedDeadline, locale)}</time></dd></div> : null}
                    </dl>
                </div>
            </header>
            <div className="portal-nav-shell"><nav className="tnl-container portal-nav" aria-label={locale === "id" ? "Navigasi acara" : "Event navigation"}>
                {description ? <a href="#event-overview">{overviewLabel}</a> : null}
                {event.modules?.length ? <a href="#event-program-title">{t("modules")}</a> : null}
                <a href="#form-section">{registrationLabel}</a>
                {announcementEnabled ? <Link to={announcementHref} viewTransition>{locale === "id" ? "Pengumuman Seleksi" : "Selection Results"}</Link> : null}
                {event.contacts?.length ? <a href="#event-contact-title">{contactsLabel}</a> : null}
            </nav></div>
            {description || images.length ? <section className="portal-section" aria-labelledby="event-overview">
                <div className="tnl-container portal-section-grid">
                    <div className="portal-section-heading"><p className="portal-label">{locale === "id" ? "Kenali programnya" : "The experience"}</p><h2 id="event-overview" tabIndex={-1}>{overviewLabel}</h2>
                        {images.length ? <figure className="open-house-figure portal-poster">
                            <button
                                type="button"
                                className="portal-media-trigger"
                                aria-label={`${t("carousel_zoom_in")}: ${title}`}
                                onClick={() => setLightboxState({ items: galleryLightboxItems, index: 0 })}
                            >
                                <img src={images[0]} alt={title} loading="lazy" width={800} height={1000} />
                            </button>
                            <figcaption><span>{locale === "id" ? "Acara TNL" : "A TNL event"}</span><span>{type}</span></figcaption>
                        </figure> : null}
                    </div>
                    <div className="portal-description"><p>{description}</p></div>
                </div>
            </section> : null}
            {images.length > 1 ? <section className="portal-gallery tnl-container" aria-label={locale === "id" ? "Galeri acara" : "Event gallery"}>
                {images.slice(1).map((url, i) => (
                    <button
                        key={url}
                        type="button"
                        className="portal-media-trigger"
                        aria-label={`${t("carousel_zoom_in")}: ${title} — ${i + 2}`}
                        onClick={() => setLightboxState({ items: galleryLightboxItems, index: i + 1 })}
                    >
                        <img src={url} alt={`${title} — ${i + 2}`} loading="lazy" width={800} height={1000} />
                    </button>
                ))}
            </section> : null}
            {event.modules?.length ? <section className="portal-section" aria-labelledby="event-program-title"><div className="tnl-container portal-section-grid">
                <div className="portal-section-heading"><p className="portal-label">{locale === "id" ? "Rangkaian acara" : "On the programme"}</p><h2 id="event-program-title" tabIndex={-1}>{t("modules")}</h2></div>
                <ol className="portal-program">{event.modules.map((module, i) => <li key={i} data-testid={`event-module-${key}-${i}`}>
                    <span className="portal-program-number" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                    <div><h3>{pick(locale, module.title, module.title_id)}</h3><p>{pick(locale, module.detail, module.detail_id)}</p>{module.date ? <time dateTime={module.date}>{formatDate(module.date, locale)}</time> : null}</div>
                </li>)}</ol>
            </div></section> : null}
            <section className="portal-section portal-registration" aria-labelledby="form-section">
                <div className="tnl-container open-house-registration portal-section-grid">
                    <div className="portal-section-heading"><p className="portal-label">{registrationLabel}</p><p className="portal-registration-title">{locale === "id" ? "Mulai dari sini." : "Your place starts here."}</p>
                        <p className="portal-note">{locale === "id" ? "Lengkapi formulir sesuai data Anda. Informasi pendaftaran dan tindak lanjut akan ditampilkan setelah pengiriman berhasil." : "Complete the form with your details. Your registration status and next steps will appear after a successful submission."}</p>
                        {announcementEnabled ? (
                            <div className="portal-extended-card" data-testid={`event-announcement-card-${key}`}>
                                <img src="/assets/events/portal-selection-seal.svg" alt="" aria-hidden="true" className="portal-extended-seal" width={180} height={180} />
                                <p className="portal-extended-eyebrow">{locale === "id" ? "Tahap selanjutnya · Pengumuman seleksi" : "Next stage · Selection results"}</p>
                                <p className="portal-extended-new">{pick(locale, event.announcement_title, event.announcement_title_id) || (locale === "id" ? "Pengumuman Hasil Seleksi" : "Selection Results Announcement")}</p>
                                <p className="portal-extended-note">
                                    {pick(locale, event.announcement_intro, event.announcement_intro_id) || (locale === "id"
                                        ? "Masukkan NRP Anda untuk mengecek status kelulusan seleksi dan tautan koordinasi lanjutan."
                                        : "Enter your NRP to check your selection result and next-stage coordination link.")}
                                </p>
                                <div className="pt-1 relative z-10">
                                    <Link to={announcementHref} viewTransition className="tnl-btn tnl-btn-primary inline-flex min-h-11 items-center gap-2 text-sm">
                                        {announcementLabel}
                                        <ArrowRight aria-hidden="true" className="size-4" />
                                    </Link>
                                </div>
                            </div>
                        ) : null}
                        {showExtendedActive && extendedDeadline ? (
                            <div className="portal-extended-card" data-testid={`event-extended-card-${key}`}>
                                <img src="/assets/events/portal-extended-seal.svg" alt="" aria-hidden="true" className="portal-extended-seal" width={180} height={120} />
                                <p className="portal-extended-eyebrow">{locale === "id" ? "Pendaftaran diperpanjang" : "Extended registration"}</p>
                                <div className="portal-extended-dates">
                                    {originalDeadline ? (
                                        <>
                                            <del className="portal-extended-old"><time dateTime={originalDeadline}>{formatDate(originalDeadline, locale)}</time></del>
                                            <ArrowRight aria-hidden="true" className="size-4" />
                                        </>
                                    ) : null}
                                    <time className="portal-extended-new" dateTime={extendedDeadline}>{formatDate(extendedDeadline, locale)}</time>
                                </div>
                                <p className="portal-extended-note">{extendedNote}</p>
                            </div>
                        ) : (event.effective_registration_deadline || event.registration_deadline || event.reg_close_date) ? (
                            (() => {
                                const fallbackDeadline = event.effective_registration_deadline || event.registration_deadline || event.reg_close_date || "";
                                return (
                                    <div className="portal-deadline"><span>{locale === "id" ? "Batas pendaftaran" : "Registration deadline"}</span><time dateTime={fallbackDeadline}>{formatDate(fallbackDeadline, locale)}</time></div>
                                );
                            })()
                        ) : null}
                    </div>
                    <div className="open-house-form portal-form">
                        <div className="portal-form-heading"><h2 id="form-section" tabIndex={-1}>{locale === "id" ? "Formulir Pendaftaran" : "Registration Form"}</h2>{waitlist ? <p className="portal-note">{copy.note}</p> : null}</div>
                        <fieldset className="portal-form-fields" disabled={preview} aria-label={preview ? (locale === "id" ? "Formulir pratinjau, pengiriman dinonaktifkan" : "Preview form, submissions disabled") : undefined}>
                            <RegistrationForm event={event} submitRegistration={submitRegistration} grouped preview={preview} />
                        </fieldset>
                    </div>
                </div>
            </section>
            {event.contacts?.length ? <section className="portal-section portal-contacts" aria-labelledby="event-contact-title"><div className="tnl-container portal-section-grid">
                <div className="portal-section-heading"><p className="portal-label">{locale === "id" ? "Tetap terhubung" : "Get in touch"}</p><h2 id="event-contact-title" tabIndex={-1}>{contactsLabel}</h2></div>
                <ul className="portal-contact-list">{event.contacts.map((contact, i) => {
                    const digits = (contact.phone || "").replace(/\D/g, "");
                    return <li key={i} data-testid={`event-contact-${key}-${i}`}><h3>{contact.name}</h3><div>
                        {contact.phone ? <a href={`https://wa.me/${digits.startsWith("0") ? `62${digits.slice(1)}` : digits}`} target="_blank" rel="noopener noreferrer">WhatsApp<span className="sr-only">: {contact.name}</span><ArrowRight aria-hidden="true" className="size-4" /></a> : null}
                        {contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}<ArrowRight aria-hidden="true" className="size-4" /></a> : null}
                    </div></li>;
                })}</ul>
            </div></section> : null}
            {event.documentation?.length ? <section className="portal-section" aria-labelledby="event-documentation-title"><div className="tnl-container">
                <div className="portal-section-heading portal-documentation-heading"><h2 id="event-documentation-title">{t("documentation")}</h2></div>
                <div className="portal-documentation">{event.documentation.map((doc, i) => (
                    <button
                        key={i}
                        type="button"
                        className="portal-media-trigger"
                        aria-label={`${t("carousel_zoom_in")}: ${doc.alt || `${title} ${i + 1}`}`}
                        onClick={() => setLightboxState({ items: docLightboxItems, index: i })}
                    >
                        <img src={doc.url} alt={doc.alt} loading="lazy" width={900} height={675} data-testid={`event-doc-${key}-${i}`} />
                    </button>
                ))}</div>
            </div></section> : null}
            <ImageLightboxModal
                images={lightboxState?.items ?? []}
                initialIndex={lightboxState?.index ?? 0}
                isOpen={lightboxState !== null}
                onClose={() => setLightboxState(null)}
            />
        </article>
    );
}
