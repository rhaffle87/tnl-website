import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useEquipment, useEvents, usePublications } from "@/lib/api/hooks";
import { pick, useLocale } from "@/lib/i18n/i18n";
import { formatDate } from "@/components/site/Primitives";
import "./home-evidence.css";
import "./signal-media-hover.css";

/** Public catalogue excerpts. Missing collections never create placeholder sections. */
export function HomeEvidence() {
    const { locale } = useLocale();
    const equipmentQuery = useEquipment();
    const publicationQuery = usePublications();
    const eventQuery = useEvents();
    const { data: equipment } = equipmentQuery;
    const { data: publications } = publicationQuery;
    const { data: events } = eventQuery;
    const facilities = [...(equipment ?? [])]
        .sort((a, b) => Number(Boolean(b.photo_url)) - Number(Boolean(a.photo_url)))
        .slice(0, 2);
    const papers = [...(publications ?? [])].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)).slice(0, 2);
    const event = events?.find(item => item.event_status !== "past" && item.reg_status !== "past");
    const failed = equipmentQuery.isError || publicationQuery.isError || eventQuery.isError;
    const loading = !failed && !facilities.length && !papers.length && !event && (equipmentQuery.isLoading || publicationQuery.isLoading || eventQuery.isLoading);
    if (loading) {
        return <div className="home-evidence" data-testid="home-evidence" aria-busy="true">
            <section className="tnl-section">
                <div className="tnl-container space-y-6">
                    <div className="tnl-skeleton h-8 w-60" />
                    <div className="home-facility-grid">
                        <div className="tnl-skeleton h-64 w-full" />
                        <div className="tnl-skeleton h-64 w-full" />
                    </div>
                </div>
            </section>
        </div>;
    }
    if (!facilities.length && !papers.length && !event && !failed) return null;
    const retry = () => { void Promise.all([equipmentQuery.refetch(), publicationQuery.refetch(), eventQuery.refetch()]); };
    return <div className="home-evidence" data-testid="home-evidence">
        {failed ? <aside className="tnl-container home-evidence-error" role="status" data-testid="home-evidence-error">
            <p>{locale === "id" ? "Beberapa sorotan belum dapat dimuat." : "Some public highlights could not be loaded."}</p>
            <button type="button" onClick={retry}>{locale === "id" ? "Coba lagi" : "Try again"}</button>
        </aside> : null}
        {facilities.length ? <section className="tnl-section" aria-labelledby="home-facilities-title">
            <div className="tnl-container">
                <div className="home-evidence-heading tnl-scroll-reveal"><h2 id="home-facilities-title">{locale === "id" ? "Di dalam laboratorium" : "Inside the laboratory"}</h2>
                    <Link to="/activity?tab=rd#equipment" viewTransition>{locale === "id" ? "Jelajahi fasilitas" : "Explore the facilities"}<ArrowRight aria-hidden="true" /></Link></div>
                <div className="home-facility-grid">{facilities.map(item => <article key={item.id} className="tnl-scroll-reveal">
                    {item.photo_url ? <div className="home-facility-media signal-media-hover"><img src={item.photo_url} alt={item.photo_alt || pick(locale, item.name, item.name_id)} loading="lazy" width={900} height={675} className="signal-reveal-clip" /></div> : null}
                    <h3>{pick(locale, item.name, item.name_id)}</h3>
                    <p>{pick(locale, item.specs, item.specs_id)}</p>
                </article>)}</div>
            </div>
        </section> : null}
        {papers.length ? <section className="tnl-section home-publications" aria-labelledby="home-publications-title"><div className="tnl-container home-publications-layout">
            <div className="home-evidence-heading tnl-scroll-reveal"><h2 id="home-publications-title">{locale === "id" ? "Dari katalog publikasi" : "From the publication catalogue"}</h2>
                <Link to="/publications" viewTransition>{locale === "id" ? "Seluruh publikasi" : "All publications"}<ArrowRight aria-hidden="true" /></Link></div>
            <ol>{papers.map(paper => <li key={paper.id} className="tnl-scroll-reveal"><p className="home-evidence-meta">{[paper.year, paper.venue].filter(Boolean).join(" · ")}</p>
                <h3>{paper.doi || paper.url ? <a href={paper.doi ? `https://doi.org/${paper.doi}` : paper.url!} target="_blank" rel="noopener noreferrer">{pick(locale, paper.title, paper.title_id)}</a> : pick(locale, paper.title, paper.title_id)}</h3>
                {paper.authors ? <p>{paper.authors}</p> : null}</li>)}</ol>
        </div></section> : null}
        {event ? <section className="tnl-section home-event" aria-labelledby="home-event-title"><div className="tnl-container home-event-layout tnl-scroll-reveal">
            <div><p className="home-evidence-meta">{locale === "id" ? "Acara TNL" : "TNL event"}</p><h2 id="home-event-title">{pick(locale, event.title, event.title_id)}</h2>
                {event.start_date ? <p><time dateTime={event.start_date}>{formatDate(event.start_date, locale)}</time>{event.location ? ` · ${pick(locale, event.location, event.location_id)}` : ""}</p> : null}</div>
            <Link to={`/activity/events/${encodeURIComponent(event.slug || event.id)}`} viewTransition className="tnl-btn tnl-btn-primary">{locale === "id" ? "Lihat acara" : "View event"}<ArrowRight aria-hidden="true" className="size-4" /></Link>
        </div></section> : null}
    </div>;
}
