// Publications: filter by year and type, link out to DOI / publisher.

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, ExternalLink, FileText, Users, X } from "lucide-react";
import { toast } from "sonner";
import { usePublications } from "@/lib/api/hooks";
import type { Publication } from "@/lib/types/types";
import { pick, useLocale } from "@/lib/i18n/i18n";
import { localizePublicationType } from "@/lib/i18n/categoryLabels";
import { EmptyState, SectionHeading, SignalStateSwap } from "@/components/site/Primitives";
import { PublicRequestError } from "@/components/site/PublicRequestError";

import "@/pages/editorial-content.css";

export function PublicationsCatalogue() {
    const { t, locale } = useLocale();
    const { data: publications, isLoading, isError, isFetching, refetch } = usePublications();
    const [year, setYear] = useState<string>("");
    const [ptype, setPtype] = useState<string>("");
    const [search, setSearch] = useState<string>("");
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    }, []);

    const list = useMemo(() => publications ?? [], [publications]);
    const years = useMemo(
        () => Array.from(new Set(list.map((p) => p.year).filter(Boolean))).sort((a, b) => Number(b) - Number(a)),
        [list],
    );
    const types = useMemo(() => Array.from(new Set(list.map((p) => p.ptype).filter(Boolean))), [list]);
    const q = search.trim().toLowerCase();
    const filtered = list.filter((p) => {
        if (year && String(p.year) !== year) return false;
        if (ptype && p.ptype !== ptype) return false;
        if (!q) return true;
        return [p.title, p.title_id, p.authors, p.venue, p.doi, p.abstract, p.abstract_id, ...(p.tags ?? [])].some((v) => String(v || "").toLowerCase().includes(q));
    });

    // Built as single strings: a multi-expression child inside <option> is invalid HTML.
    const yearAllLabel = `${t("year")}: ${locale === "id" ? "Semua" : "All"}`;
    const typeAllLabel = `${t("category")}: ${t("all_categories")}`;

    const copyCitation = async (pub: Publication) => {
        const authors = pub.authors?.trim() ? `${pub.authors.replace(/\.$/, "")}. ` : "";
        const year = pub.year ? `(${pub.year}). ` : "";
        const venue = pub.venue ? `${pub.venue.replace(/\.$/, "")}. ` : "";
        const link = pub.doi ? `https://doi.org/${pub.doi}` : pub.url || "";
        const citation = `${authors}${pub.title}. ${year}${venue}${link}`.replace(/\s+/g, " ").trim();
        try {
            await navigator.clipboard.writeText(citation);
            setCopiedId(pub.id);
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
            copyTimerRef.current = setTimeout(() => setCopiedId((curr) => (curr === pub.id ? null : curr)), 2000);
            toast.success(locale === "id" ? "Sitasi disalin ke papan klip." : "Citation copied to clipboard.");
        } catch {
            toast.error(locale === "id" ? "Gagal menyalin sitasi." : "Failed to copy citation.");
        }
    };

    return (
            <section className="tnl-section editorial-content editorial-publications" style={{ background: "var(--tnl-surface)" }}>
                <div className="tnl-container editorial-bibliography-layout">
                    <SectionHeading
                        title={t("nav_publications")}
                        count={filtered.length}
                        countLabel={locale === "id" ? "publikasi" : filtered.length === 1 ? "publication" : "publications"}
                        testId="publications-heading"
                    />

                    {list.length ? (
                        <div className="editorial-publication-filters" role="group" aria-label={locale === "id" ? "Filter publikasi" : "Publication filters"}>
                            <input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={locale === "id" ? "Cari judul, penulis, DOI…" : "Search title, author, DOI…"}
                                aria-label={locale === "id" ? "Cari publikasi" : "Search publications"}
                                className="tnl-field"
                                data-testid="publications-search-input"
                            />
                            <select
                                value={year}
                                onChange={(e) => setYear(e.target.value)}
                                className="tnl-field sm:max-w-[180px]"
                                aria-label={t("year")}
                                data-testid="publications-year-filter"
                            >
                                <option value="">{yearAllLabel}</option>
                                {years.map((y) => (
                                    <option key={y} value={String(y)}>
                                        {y}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={ptype}
                                onChange={(e) => setPtype(e.target.value)}
                                className="tnl-field pr-8 sm:max-w-[235px]"
                                aria-label={t("category")}
                                data-testid="publications-type-filter"
                            >
                                <option value="">{typeAllLabel}</option>
                                {types.map((p) => (
                                    <option key={p} value={p}>
                                        {localizePublicationType(p, locale)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    ) : null}

                    <div className="editorial-bibliography-results">
                    {list.length && (search.trim() || year || ptype) ? (
                        <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label={locale === "id" ? "Filter aktif" : "Active filters"} data-testid="publications-active-chips">
                            {search.trim() ? (
                                <button type="button" className="tnl-filter-chip-active" onClick={() => setSearch("")} data-testid="publications-chip-search">
                                    <span>{locale === "id" ? "Cari" : "Search"}: {search.trim()}</span>
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            ) : null}
                            {year ? (
                                <button type="button" className="tnl-filter-chip-active" onClick={() => setYear("")} data-testid="publications-chip-year">
                                    <span>{t("year")}: {year}</span>
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            ) : null}
                            {ptype ? (
                                <button type="button" className="tnl-filter-chip-active" onClick={() => setPtype("")} data-testid="publications-chip-type">
                                    <span>{localizePublicationType(ptype, locale)}</span>
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            ) : null}
                            {filtered.length > 0 ? (
                                <button
                                    type="button"
                                    onClick={() => { setYear(""); setPtype(""); setSearch(""); }}
                                    className="min-h-[44px] px-2 text-xs font-semibold hover:underline"
                                    style={{ color: "var(--tnl-link)" }}
                                >
                                    {locale === "id" ? "Hapus semua" : "Clear all"}
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                    <SignalStateSwap stateKey={`${year}|${ptype}|${q}|${Boolean(isLoading && !publications)}|${Boolean(isError && !publications)}|${filtered.length === 0}`}>
                    {isError ? <PublicRequestError locale={locale} onRetry={() => void refetch()} retrying={isFetching} stale={Boolean(publications)} testId="publications-request-error" /> : null}
                    {isLoading && !publications ? (
                        <div className="space-y-4 pt-2" data-testid="publications-skeleton" aria-busy="true">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="tnl-skeleton-card">
                                    <div className="flex gap-2">
                                        <span className="tnl-skeleton h-5 w-20" />
                                        <span className="tnl-skeleton h-5 w-12" />
                                    </div>
                                    <span className="tnl-skeleton h-6 w-3/4" />
                                    <span className="tnl-skeleton h-4 w-1/2" />
                                </div>
                            ))}
                        </div>
                    ) : isError && !publications ? null : list.length > 0 && filtered.length === 0 ? (
                        <div className="public-collection-empty" role="status" data-testid="publications-no-results">
                            <h2>{locale === "id" ? "Tidak ada publikasi yang cocok" : "No matching publications"}</h2>
                            <p>{locale === "id" ? "Coba kata kunci lain atau hapus filter untuk melihat seluruh katalog." : "Try another search or clear the filters to browse the catalogue."}</p>
                            <button type="button" className="tnl-btn tnl-btn-outline" onClick={() => { setYear(""); setPtype(""); setSearch(""); }}>
                                {locale === "id" ? "Hapus filter" : "Clear filters"}
                            </button>
                        </div>
                    ) : filtered.length === 0 ? (
                        <EmptyState
                            title={t("coming_soon")}
                            body={t("empty_publications")}
                            testId="publications-empty-state"
                            icon={<FileText className="h-7 w-7" style={{ color: "var(--tnl-tan-text)" }} />}
                        />
                    ) : (
                        <ol className="editorial-bibliography" aria-label={t("nav_publications")}>
                            {filtered.map((pub) => (
                                <li key={pub.id}>
                                <article
                                    className="editorial-publication tnl-scroll-reveal"
                                    data-testid={`publication-${pub.id}`}
                                >
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="tnl-count-chip">{localizePublicationType(pub.ptype, locale)}</span>
                                        {pub.year ? (
                                            <span className="text-sm" style={{ color: "var(--tnl-body)" }}>
                                                {pub.year}
                                            </span>
                                        ) : null}
                                    </div>
                                    <h3 className="mt-3 text-[19px] font-bold leading-snug">{pick(locale, pub.title, pub.title_id)}</h3>
                                    {pub.authors ? (
                                        <p className="mt-1.5 text-sm" style={{ color: "var(--tnl-body)" }}>
                                            {pub.authors}
                                        </p>
                                    ) : null}
                                    {pub.linked_members && pub.linked_members.length > 0 ? (
                                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5" data-testid={`publication-linked-members-${pub.id}`}>
                                            <span className="text-xs font-semibold" style={{ color: "var(--tnl-tan-text)" }}>
                                                {locale === "id" ? "Tim TNL:" : "TNL Team:"}
                                            </span>
                                            {pub.linked_members.map((m) => (
                                                <Link
                                                    key={m.id}
                                                    to={`/member?highlight=${m.id}`}
                                                    className="editorial-author-link"
                                                    data-testid={`pub-author-link-${pub.id}-${m.id}`}
                                                >
                                                    <Users className="h-3 w-3" />
                                                    {m.name}
                                                </Link>
                                            ))}
                                        </div>
                                    ) : null}
                                    {pub.venue ? (
                                        <p className="mt-0.5 text-sm italic" style={{ color: "var(--tnl-tan-text)" }}>
                                            {pub.venue}
                                        </p>
                                    ) : null}
                                    {(pub.abstract || pub.abstract_id) ? <details className="publication-abstract">
                                        <summary>{locale === "id" ? "Abstrak" : "Abstract"}</summary>
                                        <p>{pick(locale, pub.abstract, pub.abstract_id)}</p>
                                    </details> : null}
                                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                                        {pub.url || pub.doi ? (
                                            <a
                                                href={pub.url || `https://doi.org/${pub.doi}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex min-h-[44px] min-w-0 max-w-full items-center gap-2 text-sm font-semibold hover:underline"
                                                style={{ color: "var(--tnl-link)" }}
                                                data-testid={`publication-link-${pub.id}`}
                                            >
                                                <span className="min-w-0 [overflow-wrap:anywhere]">{pub.doi ? `DOI ${pub.doi}` : t("read_more")}</span>
                                                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                                            </a>
                                        ) : null}
                                        <button
                                            type="button"
                                            onClick={() => copyCitation(pub)}
                                            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold hover:underline"
                                            style={{ color: "var(--tnl-link)" }}
                                            data-testid={`publication-copy-citation-${pub.id}`}
                                        >
                                            <span className="tnl-t-copy-swap" data-copied={copiedId === pub.id ? "true" : "false"} aria-hidden="true">
                                                <Copy className="tnl-t-copy-icon h-3.5 w-3.5" />
                                                <Check className="tnl-t-check-icon h-3.5 w-3.5" />
                                            </span>
                                            <span>{copiedId === pub.id ? (locale === "id" ? "Tersalin" : "Copied") : (locale === "id" ? "Salin sitasi" : "Copy citation")}</span>
                                        </button>
                                    </div>
                                </article>
                                </li>
                            ))}
                        </ol>
                    )}
                    </SignalStateSwap>
                    </div>
                </div>
            </section>
    );
}
