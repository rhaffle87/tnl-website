import { Link } from "react-router-dom";
import { ArrowRight, Calendar, MapPin, Users } from "lucide-react";
import { useSubmitRegistration } from "@/lib/api/hooks";
import { pick, useLocale } from "@/lib/i18n/i18n";
import type { LabEvent } from "@/lib/types/types";
import { FadeCarousel } from "@/components/site/MediaCarousel";
import { TnlLogo } from "@/components/site/TnlLogo";
import { formatDate } from "@/components/site/Primitives";
import { getRegistrationCopy, getRegistrationState, RegistrationForm } from "@/components/site/RegistrationForm";
import "./utility-editorial.css";
import "./activity-editorial.css";

/** The Open House portal structure, populated exclusively from the current CMS event. */
export function EventPortal({ event }: { event: LabEvent }) {
    const { locale, t } = useLocale();
    const submitRegistration = useSubmitRegistration(event.id);
    const key = event.slug || event.id;
    const title = pick(locale, event.title, event.title_id);
    const { closed, waitlist } = getRegistrationState(event);
    const copy = getRegistrationCopy(event, locale);
    const images = [...new Set([event.cover_image, ...(event.poster_urls ?? []), ...(event.gallery_images ?? [])].filter((url): url is string => Boolean(url)))].map(url => ({ url, alt: title }));
    const scheduleLabel = event.event_status === "ongoing" ? (locale === "id" ? "Berlangsung" : "In progress")
        : event.event_status === "past" ? t("reg_past") : t("reg_upcoming");
    const type = event.type === "open_house" ? "OPEN HOUSE" : event.type === "training" && locale === "id" ? "PELATIHAN"
        : event.type === "recruitment" && locale === "id" ? "REKRUTMEN" : (event.type || t("nav_events")).replaceAll("_", " ").toUpperCase();

    return (
        <article className="utility-editorial open-house-editorial" data-testid="event-portal">
            <section className="utility-masthead">
                <div className="tnl-container">
                    <Link to="/activity?tab=events" className="activity-detail-link mb-8 inline-flex min-h-11 items-center" data-testid="event-detail-back">
                        ← {locale === "id" ? "Semua acara" : "All events"}
                    </Link>
                    <div className={`grid grid-cols-1 gap-10 lg:gap-14 items-center ${images.length ? "lg:grid-cols-12" : ""}`}>
                        <div className={images.length ? "lg:col-span-7 space-y-6" : "max-w-3xl space-y-6"}>
                            <div className="flex flex-wrap items-center gap-3">
                                <TnlLogo variant="auto" className="h-9 w-9" />
                                <p className="utility-kicker" data-testid={`event-type-badge-${key}`}>{type} / TNL - ITS</p>
                                {event.event_status ? <span className="text-xs" data-testid={`event-status-badge-${key}`}>{scheduleLabel}</span> : null}
                            </div>
                            <h1 className="utility-title" data-testid={`event-title-${key}`}>{title}</h1>
                            <p className="whitespace-pre-line text-base sm:text-lg text-[var(--tnl-body)] leading-relaxed max-w-2xl">{pick(locale, event.description, event.description_id)}</p>
                            <dl className="event-metadata">
                                <div><dt><Calendar aria-hidden="true" className="h-4 w-4" />{t("date")}</dt>
                                    <dd data-testid={`event-date-${key}`}>
                                        {event.start_date ? <time dateTime={event.start_date}>{formatDate(event.start_date, locale)}</time> : "—"}
                                        {event.end_date && event.end_date !== event.start_date ? <> – <time dateTime={event.end_date}>{formatDate(event.end_date, locale)}</time></> : null}
                                    </dd>
                                </div>
                                {event.location || event.location_id ? <div><dt><MapPin aria-hidden="true" className="h-4 w-4" />{t("location")}</dt><dd>{pick(locale, event.location, event.location_id)}</dd></div> : null}
                                {event.capacity > 0 ? <div><dt><Users aria-hidden="true" className="h-4 w-4" />{locale === "id" ? "Kuota" : "Capacity"}</dt><dd>{event.capacity}{typeof event.seats_left === "number" ? ` · ${event.seats_left} ${t("seats_left")}` : ""}</dd></div> : null}
                            </dl>
                            <div className="space-y-3">
                                {closed ? <button type="button" disabled className="utility-button opacity-75" data-testid={`event-register-button-${key}`}>{copy.label}</button>
                                    : <a href="#form-section" className="utility-button utility-button-primary" data-testid={`event-register-button-${key}`}>{copy.label}<ArrowRight aria-hidden="true" className="h-4 w-4" /></a>}
                                {copy.note ? <p className="text-sm text-[var(--tnl-body)]" data-testid={`event-reg-note-${key}`}>{copy.note}</p> : null}
                            </div>
                        </div>
                        {images.length ? <div className="lg:col-span-5"><div className="open-house-figure"><FadeCarousel images={images} aspectRatio="aspect-[4/3]" className="open-house-media" /></div></div> : null}
                    </div>
                </div>
            </section>
            {event.modules?.length || event.contacts?.length || event.documentation?.length ? <div className="utility-section"><div className="tnl-container space-y-10">
                {event.modules?.length ? <section aria-labelledby="event-program-title"><h2 id="event-program-title" className="tnl-h3 mb-5">{t("modules")}</h2><ol className="space-y-4">{event.modules.map((module, i) => <li key={i} data-testid={`event-module-${key}-${i}`}><h3 className="font-semibold">{pick(locale, module.title, module.title_id)}</h3><p className="text-[var(--tnl-body)]">{pick(locale, module.detail, module.detail_id)}</p>{module.date ? <time dateTime={module.date}>{formatDate(module.date, locale)}</time> : null}</li>)}</ol></section> : null}
                {event.contacts?.length ? <section aria-labelledby="event-contact-title"><h2 id="event-contact-title" className="tnl-h3 mb-5">{locale === "id" ? "Kontak panitia" : "Event contacts"}</h2><ul className="flex flex-wrap gap-4">{event.contacts.map((contact, i) => {
                    const digits = (contact.phone || "").replace(/\D/g, "");
                    return <li key={i} data-testid={`event-contact-${key}-${i}`}>{contact.phone ? <a className="utility-button" href={`https://wa.me/${digits.startsWith("0") ? `62${digits.slice(1)}` : digits}`} target="_blank" rel="noopener noreferrer">{contact.name}</a> : <span>{contact.name}</span>}{contact.email ? <> · <a className="activity-detail-link" href={`mailto:${contact.email}`}>{contact.email}</a></> : null}</li>;
                })}</ul></section> : null}
                {event.documentation?.length ? <section aria-labelledby="event-documentation-title"><h2 id="event-documentation-title" className="tnl-h3 mb-5">{t("documentation")}</h2><div className="event-documentation-grid">{event.documentation.map((doc, i) => <img key={i} src={doc.url} alt={doc.alt} loading="lazy" className="event-documentation-image" data-testid={`event-doc-${key}-${i}`} />)}</div></section> : null}
            </div></div> : null}
            <section className="utility-section" aria-labelledby="form-section">
                <div className="tnl-container open-house-registration"><div className="open-house-form tnl-card p-0">
                    <h2 id="form-section" tabIndex={-1} className="tnl-h3 scroll-mt-28 px-7 pt-7 focus-visible:outline-2 focus-visible:outline-offset-4">{locale === "id" ? "Formulir Pendaftaran" : "Registration Form"}</h2>
                    {waitlist ? <p className="px-7 pt-3 text-sm">{copy.note}</p> : null}
                    <RegistrationForm event={event} submitRegistration={submitRegistration} />
                </div></div>
            </section>
        </article>
    );
}
