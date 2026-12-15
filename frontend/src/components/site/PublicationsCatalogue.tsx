// Publications: filter by year and type, link out to DOI / publisher.

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, FileText, Copy } from "lucide-react";
import { toast } from "sonner";
import { usePublications } from "@/lib/api/hooks";
import type { Publication } from "@/lib/types/types";
import { useLocale } from "@/lib/i18n/i18n";
import { EmptyState, SectionHeading, SignalStateSwap } from "@/components/site/Primitives";
import { PublicRequestError } from "@/components/site/PublicRequestError";

import "@/pages/editorial-content.css";

export function PublicationsCatalogue() {
    const { t, locale } = useLocale();
    const { data: publications, isLoading, isError, isFetching, refetch } = usePublications();
    const [year, setYear] = useState<string>("");
    const [ptype, setPtype] = useState<string>("");
    const [search, setSearch] = useState<string>("");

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
        return [p.title, p.authors, p.venue, p.doi, ...(p.tags ?? [])].some((v) => String(v || "").toLowerCase().includes(q));
    });

    // Built as single strings: a multi-expression child inside <option> is invalid HTML.
    const yearAllLabel = locale === "id" ? "Semua tahun" : "All years";
    const typeAllLabel = locale === "id" ? "Semua kategori" : "All categories";

    const copyCitation = async (pub: Publication) => {
        const authors = pub.authors?.trim() ? `${pub.authors.replace(/\.$/, "")}. ` : "";
        const year = pub.year ? `(${pub.year}). ` : "";
        const venue = pub.venue ? `${pub.venue.replace(/\.$/, "")}. ` : "";
        const link = pub.doi ? `https://doi.org/${pub.doi}` : pub.url || "";
        const citation = `${authors}${pub.title}. ${year}${venue}${link}`.replace(/\s+/g, " ").trim();
        try {
            await navigator.clipboard.writeText(citation);
            toast.success(locale === "id" ? "Sitasi disalin ke papan klip." : "Citation copied to clipboard.");
        } catch {
            toast.error(locale === "id" ? "Gagal menyalin sitasi." : "Failed to copy citation.");
        }
    };

    return (
            <section className="tnl-section editorial-content editorial-publications">
                <div className="tnl-container editorial-bibliography-layout">
                    <SectionHeading
                        title={t("nav_publications")}
                        count={filtered.length}
                        countLabel={t("nav_publications").toLowerCase()}
                        testId="publications-heading"
                    />

                    <div className="editorial-publication-filters" role="group" aria-label={locale === "id" ? "Filter publikasi" : "Publication filters"}>
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={locale === "id" ? "Cari judul, penulis, DOI…" : "Search title, author, DOI…"}
                            aria-label={locale === "id" ? "Cari publikasi" : "Search publications"}
                            className="tnl-field"
                            disabled={!list.length && isLoading}
                            data-testid="publications-search-input"
                        />
                        <select
                            value={year}
                            onChange={(e) => setYear(e.target.value)}
                            className="tnl-field sm:max-w-[160px]"
                            aria-label={t("year")}
                            disabled={!list.length && isLoading}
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
                            className="tnl-field sm:max-w-[180px]"
                            aria-label={t("category")}
                            disabled={!list.length && isLoading}
                            data-testid="publications-type-filter"
                        >
                            <option value="">{typeAllLabel}</option>
                            {types.map((p) => (
                                <option key={p} value={p}>
                                    {p}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="editorial-bibliography-results">
                    <SignalStateSwap stateKey={`${year}|${ptype}|${q}|${Boolean(isLoading && !publications)}|${Boolean(isError && !publications)}|${filtered.length === 0}`}>
                    {isError ? <PublicRequestError locale={locale} onRetry={() => void refetch()} retrying={isFetching} stale={Boolean(publications)} testId="publications-request-error" /> : null}
                    {isLoading && !publications ? (
                        <ol className="editorial-bibliography" data-testid="publications-skeleton" aria-busy="true" aria-label={t("loading")}>
                            {[1, 2, 3, 4, 5, 6].map((i) => (
                                <li key={i} className="editorial-publication">
                                    <div className="editorial-pub-rail flex flex-col gap-1.5">
                                        <span className="tnl-skeleton h-4 w-12" />
                                        <span className="tnl-skeleton h-3 w-16" />
                                    </div>
                                    <div className="editorial-pub-main space-y-2">
                                        <span className="tnl-skeleton block h-5 w-4/5" />
                                        <span className="tnl-skeleton block h-3.5 w-3/5" />
                                    </div>
                                    <div className="editorial-pub-actions flex gap-3">
                                        <span className="tnl-skeleton h-5 w-16" />
                                    </div>
                                </li>
                            ))}
                        </ol>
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
                                <li key={pub.id} className="signal-scroll-fade">
                                <article
                                    className="editorial-publication tnl-scroll-reveal"
                                    data-testid={`publication-${pub.id}`}
                                >
                                    <div className="editorial-pub-rail flex flex-wrap items-baseline gap-2 md:flex-col md:gap-0.5">
                                        {pub.year ? (
                                            <span className="font-mono text-xs font-semibold tabular-nums" style={{ color: "var(--foreground)" }}>
                                                {pub.year}
                                            </span>
                                        ) : null}
                                        <span className="tnl-count-chip">{pub.ptype}</span>
                                    </div>
                                    <div className="editorial-pub-main min-w-0">
                                        <h3 className="text-[15.5px] font-medium leading-snug">{pub.title}</h3>
                                        {(pub.authors || pub.venue) ? (
                                            <p className="mt-0.5 text-[13px] leading-snug" style={{ color: "var(--tnl-body)" }}>
                                                {pub.authors}
                                                {pub.authors && pub.venue ? " · " : ""}
                                                {pub.venue ? <em style={{ color: "var(--tnl-tan-text)" }}>{pub.venue}</em> : null}
                                            </p>
                                        ) : null}
                                        {pub.linked_members && pub.linked_members.length > 0 ? (
                                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0" data-testid={`publication-linked-members-${pub.id}`}>
                                                <span className="text-[12px] font-medium" style={{ color: "var(--tnl-tan-text)" }}>
                                                    {locale === "id" ? "Tim TNL:" : "TNL Team:"}
                                                </span>
                                                {pub.linked_members.map((m) => (
                                                    <Link
                                                        key={m.id}
                                                        to={`/member?highlight=${m.id}`}
                                                        className="editorial-author-link"
                                                        data-testid={`pub-author-link-${pub.id}-${m.id}`}
                                                    >
                                                        {m.name}
                                                    </Link>
                                                ))}
                                            </div>
                                        ) : null}
                                        {pub.abstract ? (
                                            <details className="publication-abstract">
                                                <summary>{locale === "id" ? "Abstrak" : "Abstract"}</summary>
                                                <p>{pub.abstract}</p>
                                            </details>
                                        ) : null}
                                    </div>
                                    <div className="editorial-pub-actions flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1">
                                        {pub.url || pub.doi ? (
                                            <a
                                                href={pub.url || `https://doi.org/${pub.doi}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex min-h-[44px] min-w-0 max-w-full items-center gap-1 text-xs font-semibold hover:underline"
                                                style={{ color: "var(--tnl-link)" }}
                                                data-testid={`publication-link-${pub.id}`}
                                            >
                                                <span className="min-w-0 [overflow-wrap:anywhere]">{pub.doi ? `DOI ${pub.doi}` : t("read_more")}</span>
                                                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                            </a>
                                        ) : null}
                                        <button
                                            type="button"
                                            onClick={() => copyCitation(pub)}
                                            className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium hover:underline"
                                            style={{ color: "var(--tnl-tan-text)" }}
                                            data-testid={`publication-copy-citation-${pub.id}`}
                                        >
                                            <Copy className="h-3 w-3" aria-hidden="true" />
                                            {locale === "id" ? "Sitasi" : "Cite"}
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
