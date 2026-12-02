import { Link, useParams } from "react-router-dom";
import { useEvent, useSubmitRegistration } from "@/lib/api/hooks";
import { useLocale } from "@/lib/i18n/i18n";
import { EmptyState, Spinner } from "@/components/site/Primitives";
import { getRegistrationCopy, getRegistrationState, RegistrationForm } from "@/components/site/RegistrationForm";
import { EventCard } from "@/pages/ActivityPage";
import type { LabEvent } from "@/lib/types/types";
import "@/pages/activity-editorial.css";

function EventRegistration({ event }: { event: LabEvent }) {
    const { locale } = useLocale();
    const submitRegistration = useSubmitRegistration(event.id);
    const { waitlist } = getRegistrationState(event);

    return (
        <section className="max-w-2xl border-t border-[var(--tnl-border)] pt-8" aria-labelledby="form-section">
            <h2 id="form-section" tabIndex={-1} className="tnl-h3 scroll-mt-28 px-7 focus-visible:outline-2 focus-visible:outline-[var(--tnl-link)]">
                {locale === "id" ? "Formulir Pendaftaran" : "Registration Form"}
            </h2>
            {waitlist ? <p className="event-registration-note mt-3 px-7">{getRegistrationCopy(event, locale).note}</p> : null}
            <RegistrationForm event={event} submitRegistration={submitRegistration} />
        </section>
    );
}

/** Public CMS event detail. The existing API accepts either slug or public ID. */
export default function EventDetailPage() {
    const { slug } = useParams<{ slug: string }>();
    const { locale, t } = useLocale();
    const { data: event, isLoading, isError } = useEvent(slug);

    return (
        <div className="event-detail-editorial" data-testid="event-detail-page">
            <header className="event-detail-header">
                <div className="tnl-container">
                    <Link to="/activity?tab=events" className="activity-detail-link" data-testid="event-detail-back">
                        ← {locale === "id" ? "Semua acara" : "All events"}
                    </Link>
                    <p className="event-detail-kicker mt-4">TNL / {t("nav_events")}</p>
                </div>
            </header>
            <section className="tnl-container tnl-section event-detail-content" aria-label={t("nav_events")} aria-busy={isLoading}>
                {isLoading ? (
                    <div data-testid="event-detail-loading"><Spinner label={t("loading")} /></div>
                ) : isError || !event ? (
                    <EmptyState
                        title={locale === "id" ? "Acara tidak tersedia" : "Event unavailable"}
                        body={locale === "id" ? "Acara ini tidak ditemukan atau belum dipublikasikan. Kembali ke daftar acara untuk melihat kegiatan lainnya." : "This event could not be found or is not published. Return to all events to browse other activities."}
                        testId="event-detail-unavailable"
                    />
                ) : (
                    <div key={event.id}>
                        <EventCard event={event} detail />
                        <EventRegistration event={event} />
                    </div>
                )}
            </section>
        </div>
    );
}
