// Block renderer: every public page is a list of blocks authored in TNL Studio.
// Each block type here matches an entry in the admin's block library.

import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { handleSpotlightPointerMove } from "@/components/site/SpotlightCard";
import { EASE_OUT_EXPO, SIGNAL_EASE, SIGNAL_EASE_LEAVE } from "@/lib/motion/presets";
import {
    Activity as ActivityIcon,
    ArrowRight,
    ArrowUpRight,
    ChevronLeft,
    ChevronRight,
    Download,
    GraduationCap,
    Mail,
    MapPin,
    Minus,
    Pause,
    Play,
    Plus,
    Radio,
    Users,
    Wrench,
} from "lucide-react";
import { pick, pickProp, useLocale } from "@/lib/i18n/i18n";
import { categoryKey, localizeCategory } from "@/lib/i18n/categoryLabels";
import { usePartners, usePosts, usePublicCollection, useSettings, useStats } from "@/lib/api/hooks";
import { EmptyState, FilterChip, SectionHeading, SignalStateSwap, Spinner, formatDate } from "@/components/site/Primitives";
import { PublicRequestError } from "@/components/site/PublicRequestError";
const MemberSections = lazy(() => import("@/components/site/MemberSections").then(module => ({ default: module.MemberSections })));
const ContactForm = lazy(() => import("@/components/site/ContactForm").then(module => ({ default: module.ContactForm })));
import { CountUp } from "@/components/site/CountUp";
import { SignalHero } from "@/components/site/SignalHero";
const SignalGallery = lazy(() => import("@/components/site/SignalGallery").then(module => ({ default: module.SignalGallery })));
import "./signal-media-hover.css";
import "./signal-cta-band.css";
const ActivityCollection = lazy(() => import("@/components/site/ActivityCollection").then(module => ({ default: module.ActivityCollection })));
const PublicationsCatalogue = lazy(() => import("@/components/site/PublicationsCatalogue").then(module => ({ default: module.PublicationsCatalogue })));
import type { Block, CollectionField, CollectionItem } from "@/lib/types/types";
import { visibleCmsBlocks } from "@/lib/utils/cms-blocks";
import { getContactMapLinks } from "@/lib/utils/contact-map";
import "@/components/site/partners-marquee.css";

const ICONS = [Radio, Wrench, GraduationCap, Users, ActivityIcon];

interface Tile {
    name?: string;
    name_id?: string;
    title?: string;
    title_id?: string;
    description?: string;
    description_id?: string;
    eyebrow?: string;
    eyebrow_id?: string;
    items?: string[];
    items_id?: string[];
    url?: string;
}

function tiles(props: Record<string, unknown>, key: string): Tile[] {
    const value = props[key];
    if (!Array.isArray(value)) return [];
    // Published legacy documents can predate server-side shape validation.
    // Keep readable siblings without passing untrusted objects to React or pick().
    return value.filter(isRecord).map((entry) => ({
        name: textValue(entry.name), name_id: textValue(entry.name_id),
        title: textValue(entry.title), title_id: textValue(entry.title_id),
        description: textValue(entry.description), description_id: textValue(entry.description_id),
        eyebrow: textValue(entry.eyebrow), eyebrow_id: textValue(entry.eyebrow_id),
        items: textList(entry.items), items_id: textList(entry.items_id),
        url: textValue(entry.url),
    })).filter((entry) => entry.name || entry.name_id || entry.title || entry.title_id ||
        entry.description || entry.description_id || entry.eyebrow || entry.eyebrow_id ||
        entry.url || entry.items.length || entry.items_id.length);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function textValue(value: unknown): string | undefined {
    return typeof value === "string" ? value : undefined;
}

function textList(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function str(props: Record<string, unknown>, key: string, fallback = ""): string {
    const v = props[key];
    return typeof v === "string" ? v : fallback;
}

function num(props: Record<string, unknown>, key: string, fallback: number): number {
    const v = props[key];
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

// ---------------------------------------------------------------- hero
function HeroBlock({ props }: { props: Record<string, unknown> }) {
    return <SignalHero props={props} />;
}

function InnerHeroBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    return (
        <section className="signal-inner-hero" data-testid="block-inner-hero">
            <div className="tnl-container py-14 lg:py-20">
                <h1 className="tnl-hero-title font-bold" style={{ color: "var(--tnl-heading)" }} data-testid="inner-hero-title">
                    {pickProp(locale, props, "title")}
                </h1>
                <p className="mt-4 max-w-3xl text-base sm:text-lg" style={{ color: "var(--tnl-body)" }} data-testid="inner-hero-description">
                    {pickProp(locale, props, "description")}
                </p>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- stats
function StatsBlock() {
    const { t } = useLocale();
    const { data, isError } = useStats();
    const failed = isError && !data;
    const items = [
        { label: t("stat_lecturers"), value: failed ? "" : data ? String(data.lecturers) : "—", key: "lecturers" },
        { label: t("stat_assistants"), value: failed ? "" : data ? String(data.assistants) : "—", key: "assistants" },
        { label: t("stat_tracks"), value: failed ? "" : data ? String(data.research_tracks) : "—", key: "tracks" },
        { label: t("stat_room"), value: failed ? "" : data?.room ?? "B-301", key: "room" },
    ];
    return (
        <section className="border-y" style={{ background: "var(--gsm-obsidian)", borderColor: "var(--tnl-inverse-border)" }} data-testid="block-stats">
            <div className="tnl-container">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px" style={{ backgroundColor: "var(--tnl-inverse-border)" }} data-testid="stats-grid">
                {failed ? (
                    <p className="col-span-full p-5 text-center text-sm" style={{ color: "var(--tnl-inverse-muted)" }}>
                        {t("no_backend_note")}
                    </p>
                ) : (
                    items.map((item, idx) => (
                        <div
                            key={item.key}
                            className={`signal-stats-cell tnl-card-spotlight tnl-scroll-reveal flex min-w-0 flex-col justify-between break-words p-5 sm:p-6 lg:p-7 ${idx === 0 ? "col-span-2 lg:row-span-2 lg:justify-center" : idx === 1 ? "col-span-2" : "col-span-1"}`}
                            style={{ background: idx === 0 ? "color-mix(in srgb, var(--gsm-primary) 26%, var(--gsm-obsidian))" : "var(--gsm-obsidian)" }}
                            onPointerMove={handleSpotlightPointerMove}
                            data-testid={`stat-${item.key}`}
                        >
                            <div className={idx === 0 ? "" : "text-left sm:text-right"}>
                                <span className="signal-stats-index" aria-hidden="true">{String(idx + 1).padStart(2, "0")}</span>
                                <div
                                    className={`signal-stats-value font-bold font-mono tracking-tight tabular-nums leading-none ${idx === 0 ? "text-[52px] lg:text-[72px]" : "text-[34px] lg:text-[44px]"}`}
                                    style={{ color: idx === 0 ? "var(--gsm-accent)" : "var(--tnl-tan)" }}
                                >
                                    <CountUp value={item.value} />
                                </div>
                                <div
                                    className={`tnl-mono-label mt-2.5 uppercase ${idx === 0 ? "" : "sm:text-right"}`}
                                    style={{ color: "var(--tnl-inverse-muted)" }}
                                >
                                    {item.label}
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- about + feature tiles
function parseAboutSpecs(text: string): string[] {
    if (!text) return [];
    return text
        .replace(/^(integrated laboratory hosting|laboratorium terpadu yang dilengkapi)\s+/i, "")
        .split(/,|\band\b|\bdan\b/i)
        .map((part) => part.replace(/\s+/g, " ").replace(/^[\s.]+|[\s.]+$/g, ""))
        .filter((part) => part.length > 3 && part.length < 90)
        .slice(0, 6);
}

function AboutBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const list = tiles(props, "tiles");
    const location = pickProp(locale, props, "location");

    return (
        <section className="tnl-section signal-about" data-testid="block-about">
            <div className="tnl-container">
                <SectionHeading title={pickProp(locale, props, "heading")} testId="about-heading" />
                <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-14">
                    <div className="tnl-scroll-reveal lg:col-span-7">
                        <p
                            className="signal-about-body max-w-[54ch] text-lg leading-[1.65] text-[var(--tnl-body)] sm:text-[1.15rem]"
                            data-testid="about-body"
                        >
                            {pickProp(locale, props, "body") || pickProp(locale, props, "description")}
                        </p>
                        {location ? (
                            <div className="mt-8 border-t border-[var(--tnl-border)] pt-5" data-testid="about-location">
                                <div
                                    className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--tnl-muted)]"
                                    data-testid="about-location-line"
                                >
                                    <MapPin className="h-4 w-4 shrink-0" style={{ color: "var(--tnl-link)" }} aria-hidden="true" />
                                    <span>{location}</span>
                                </div>
                                <Link
                                    to="/contact"
                                    className="mt-2 inline-flex min-h-[44px] items-center text-xs font-medium text-[var(--tnl-link)] underline-offset-4 hover:underline"
                                >
                                    {locale === "id" ? "Lihat lokasi →" : "View location →"}
                                </Link>
                            </div>
                        ) : null}
                    </div>

                    <div className="space-y-7 divide-y divide-[var(--tnl-border)] lg:col-span-5">
                        {list.map((tile, i) => {
                            const heading = pick(locale, tile.title ?? tile.name, tile.title_id ?? tile.name_id);
                            const eyebrow = pickProp(locale, tile as Record<string, unknown>, "eyebrow") ||
                                `0${i + 1} · ${heading.toUpperCase()}`;
                            const isHardware = /testbed|facilit|fasilitas|hardware/i.test(heading);
                            const authored = locale === "id" && tile.items_id?.length ? tile.items_id : tile.items;
                            const description = pick(locale, tile.description, tile.description_id);
                            const items = isHardware
                                ? authored && authored.length
                                    ? authored
                                    : parseAboutSpecs(description)
                                : [];
                            return (
                                <div key={tile.name ?? tile.title ?? i} className="tnl-scroll-reveal pt-6 first:pt-0" data-testid={`about-topic-${i}`}>
                                    <div className="tnl-mono-label text-[var(--tnl-muted)]">
                                        {eyebrow}
                                    </div>
                                    <p className="mt-2 text-sm leading-relaxed text-[var(--tnl-body)]">{description}</p>
                                    {items.length ? (
                                        <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                                            {items.map((item, j) => (
                                                <li
                                                    key={`${item}-${j}`}
                                                    className="flex items-start gap-2 text-sm leading-relaxed text-[var(--tnl-body)]"
                                                    data-testid={`about-testbed-item-${j}`}
                                                >
                                                    <span
                                                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--gsm-emerald)]"
                                                        aria-hidden="true"
                                                    />
                                                    <span>{item}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : null}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </section>
    );
}

function FeatureTilesBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const list = tiles(props, "tiles");
    return (
        <section className="tnl-section" data-testid="block-feature-tiles">
            <div className="tnl-container">
                {pickProp(locale, props, "heading") ? (
                    <SectionHeading title={pickProp(locale, props, "heading")} testId="feature-tiles-heading" />
                ) : null}
                <div className={`grid gap-4 sm:grid-cols-2 ${list.length % 4 === 0 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
                    {list.map((tile, i) => {
                        const Icon = ICONS[i % ICONS.length];
                        return (
                            <div
                                key={i}
                                className="signal-feature-tile tnl-scroll-reveal"
                                data-testid={`feature-tile-${i}`}
                            >
                                <Icon className="mb-3 h-6 w-6" style={{ color: "var(--tnl-link)" }} aria-hidden="true" />
                                <h3 className="text-[18px] font-bold">{pick(locale, tile.title ?? tile.name, tile.title_id ?? tile.name_id)}</h3>
                                <p className="mt-2 text-sm text-[var(--tnl-body)]">{pick(locale, tile.description, tile.description_id)}</p>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- numbered cards
function NumberedCardsBlock({ props }: { props: Record<string, unknown> }) {
    const { locale, t } = useLocale();
    const cards = tiles(props, "cards");
    return (
        <section className="tnl-section signal-research" data-testid="block-numbered-cards">
            <div className="tnl-container signal-research-layout">
                <SectionHeading title={pickProp(locale, props, "heading")} count={cards.length} countLabel={locale === "id" ? "bidang" : "tracks"} testId="numbered-cards-heading" />
                <div>
                    {cards.map((card, i) => (
                        <article key={i} className="signal-research-row tnl-scroll-reveal" data-testid={`numbered-card-${i}`}>
                            <span className="signal-research-index">{String(i + 1).padStart(2, "0")}</span>
                            <div><h3>{pick(locale, card.title ?? card.name, card.title_id ?? card.name_id)}</h3><p>{pick(locale, card.description, card.description_id)}</p></div>
                        </article>
                    ))}
                    <Link to={str(props, "see_all_url", "/activity?tab=rd")} viewTransition className="signal-research-more" data-testid="numbered-cards-see-all-card">
                        {pickProp(locale, props, "see_all_label") || t("see_all")}<ArrowRight className="h-5 w-5" aria-hidden="true" />
                    </Link>
                </div>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- carousel
function CarouselBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const reducedMotion = useReducedMotion();
    const slides = tiles(props, "slides");
    const [index, setIndex] = useState(0);
    if (!slides.length) return null;
    const active = index % slides.length;
    const slide = slides[active];
    const progress = (active + 1) / slides.length;
    const go = (delta: number) => setIndex((active + delta + slides.length) % slides.length);
    return (
        <section className="tnl-section signal-study tnl-scroll-reveal" data-testid="block-carousel">
            <div className="tnl-container">
                <SectionHeading title={pickProp(locale, props, "heading")} testId="carousel-heading" />
                <div className="signal-study-layout">
                    <nav
                        className="signal-study-index"
                        aria-label={locale === "id" ? "Pilih bidang keilmuan" : "Choose a study track"}
                        onKeyDown={(event) => {
                            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                            const nextDelta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
                            event.preventDefault();
                            const nextIndex = (active + nextDelta + slides.length) % slides.length;
                            setIndex(nextIndex);
                            const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button");
                            buttons[nextIndex]?.focus();
                        }}
                    >
                        {slides.map((item, i) => (
                            <button key={i} type="button" aria-pressed={i === active} onClick={() => setIndex(i)} data-testid={`carousel-dot-${i}`}>
                                <span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                                {pick(locale, item.title ?? item.name, item.title_id ?? item.name_id)}
                                <ArrowRight aria-hidden="true" className="signal-study-arrow h-4 w-4" />
                            </button>
                        ))}
                    </nav>
                    <div className="signal-study-reading">
                        <div className="signal-study-slide" data-testid="carousel-slide" aria-live="polite" aria-atomic="true">
                            <AnimatePresence mode="wait" initial={false}>
                                <m.div
                                    key={active}
                                    initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                                    transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                                >
                                    <p className="signal-study-kicker">{locale === "id" ? "Bidang Keilmuan" : "Study track"}</p>
                                    <h3>{pick(locale, slide.title ?? slide.name, slide.title_id ?? slide.name_id)}</h3>
                                    <p>{pick(locale, slide.description, slide.description_id)}</p>
                                </m.div>
                            </AnimatePresence>
                        </div>
                        <div className="signal-study-progress-track" aria-hidden="true">
                            <div className="signal-study-progress-fill" style={{ transform: `scaleX(${progress})` }} />
                        </div>
                        <div className="signal-study-controls">
                            <span data-testid="carousel-position">{String(active + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
                            <div>
                                <button type="button" aria-label={locale === "id" ? "Bidang sebelumnya" : "Previous slide"} onClick={() => go(-1)} data-testid="carousel-prev-button"><ChevronLeft aria-hidden="true" className="h-5 w-5" /></button>
                                <button type="button" aria-label={locale === "id" ? "Bidang berikutnya" : "Next slide"} onClick={() => go(1)} data-testid="carousel-next-button"><ChevronRight aria-hidden="true" className="h-5 w-5" /></button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- quick links
function QuickLinksBlock({ props }: { props: Record<string, unknown> }) {
    const { locale, t } = useLocale();
    const cards = tiles(props, "cards");
    const heading = pickProp(locale, props, "heading");
    return (
        <section className="tnl-section" data-testid="block-quick-links">
            <div className="tnl-container">
                {heading ? <SectionHeading title={heading} testId="quick-links-heading" /> : null}
                <div className="grid gap-5 md:grid-cols-3">
                    {cards.map((card, i) => (
                        <Link
                            key={i}
                            to={card.url ?? "/"}
                            viewTransition
                            className="signal-directory-link tnl-scroll-reveal group"
                            data-testid={`quick-link-card-${i}`}
                        >
                            <h3 className="text-[21px] font-bold">{pick(locale, card.title, card.title_id)}</h3>
                            <p className="mt-2 flex-1 text-sm text-[var(--tnl-body)]">{pick(locale, card.description, card.description_id)}</p>
                            <span
                                className="mt-5 inline-flex items-center gap-2 text-sm font-semibold transition-transform group-hover:translate-x-1"
                                style={{ color: "var(--tnl-link)" }}
                            >
                                {t("read_more")} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </span>
                        </Link>
                    ))}
                </div>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- news feed
export function NewsFeedBlock({ props }: { props: Record<string, unknown> }) {
    const { locale, t } = useLocale();
    const reducedMotion = useReducedMotion();
    const pageSize = Math.min(50, Math.max(1, Math.floor(num(props, "count", 3))));
    const showFilters = props.show_filters === true;
    const [category, setCategory] = useState("");
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [page, setPage] = useState(1);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchInput.trim());
        }, 250);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const { data, isLoading, isFetching, isError, refetch } = usePosts({
        limit: pageSize,
        offset: showFilters ? (page - 1) * pageSize : 0,
        category: category || undefined,
        q: debouncedSearch || undefined,
    });
    const posts = useMemo(() => data?.items ?? [], [data?.items]);
    const total = data?.total ?? posts.length;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const firstResult = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const lastResult = Math.min(page * pageSize, total);

    const [masterCategories, setMasterCategories] = useState<string[]>([]);
    const categorySignature = JSON.stringify([data?.categories ?? [], posts.map((post) => post.category)]);
    const [categorySource, setCategorySource] = useState("");
    if (categorySource !== categorySignature) {
        setCategorySource(categorySignature);
        if (data?.categories && data.categories.length > 0) {
            setMasterCategories((prev) => {
                const incoming = data.categories as string[];
                if (prev.length === incoming.length && prev.every((v, i) => v === incoming[i])) {
                    return prev;
                }
                return incoming;
            });
        } else if (posts.length > 0) {
            setMasterCategories((prev) => {
                const current = Array.from(new Set(posts.map((p) => p.category))).filter(Boolean);
                const merged = Array.from(new Set([...prev, ...current]));
                return merged.length > prev.length ? merged : prev;
            });
        }
    }

    const categories = masterCategories.length > 0
        ? masterCategories
        : Array.from(new Set(posts.map((p) => p.category))).filter(Boolean);

    return (
        <section className="tnl-section" data-testid="block-news-feed">
            <div className="tnl-container">
                <SectionHeading
                    title={pickProp(locale, props, "heading") || t("latest_news")}
                    testId="news-feed-heading"
                />
                {showFilters ? (
                    <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                        <input
                            type="search"
                            value={searchInput}
                            onChange={(e) => {
                                setSearchInput(e.target.value);
                                setPage(1);
                            }}
                            placeholder={t("search_news")}
                            className="tnl-field sm:max-w-sm"
                            aria-label={t("search_news")}
                            data-testid="news-search-input"
                        />
                        <div className="flex flex-wrap gap-2">
                            <FilterChip
                                label={t("all_categories")}
                                active={category === ""}
                                onSelect={() => { setCategory(""); setPage(1); }}
                                layoutId="news-category-active-pill"
                                testId="news-category-all-button"
                            />
                            {categories.map((c) => (
                                <FilterChip
                                    key={c}
                                    label={localizeCategory(c, locale)}
                                    active={category === c}
                                    onSelect={() => { setCategory(c); setPage(1); }}
                                    layoutId="news-category-active-pill"
                                    testId={`news-category-${categoryKey(c)}-button`}
                                />
                            ))}
                        </div>
                    </div>
                ) : null}

                {isError ? (
                    <PublicRequestError
                        onRetry={() => void refetch()}
                        retrying={isFetching}
                        locale={locale}
                        testId="news-request-error"
                        stale={Boolean(data)}
                    />
                ) : null}
                <div>
                <AnimatePresence mode="wait" initial={false}>
                {isLoading && !data ? (
                    <m.div
                        key="news-loading"
                        initial={reducedMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: reducedMotion ? 0 : 0.16, ease: SIGNAL_EASE }}
                        className="py-8"
                    >
                        <Spinner variant="cards" label={t("loading")} />
                    </m.div>
                ) : posts.length === 0 && !isError ? (
                    <m.div
                        key={`news-empty-${category}-${debouncedSearch}`}
                        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{
                            ...(reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }),
                            transition: { duration: reducedMotion ? 0 : 0.14, ease: SIGNAL_EASE_LEAVE },
                        }}
                        transition={{ duration: reducedMotion ? 0 : 0.22, ease: SIGNAL_EASE }}
                    >
                        <EmptyState
                            title={category || debouncedSearch
                                ? locale === "id" ? "Tidak ada artikel yang cocok" : "No matching articles"
                                : t("coming_soon")}
                            body={category || debouncedSearch
                                ? locale === "id" ? "Coba kata kunci atau kategori lain." : "Try a different search or category."
                                : t("empty_news")}
                            testId="news-empty-state"
                        />
                    </m.div>
                ) : posts.length > 0 ? (
                    <m.div
                        key={`news-grid-${category}-${debouncedSearch}-${page}`}
                        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{
                            ...(reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }),
                            transition: { duration: reducedMotion ? 0 : 0.14, ease: SIGNAL_EASE_LEAVE },
                        }}
                        transition={{ duration: reducedMotion ? 0 : 0.22, ease: SIGNAL_EASE }}
                        className={`${showFilters ? "grid gap-5 md:grid-cols-2 lg:grid-cols-3" : "signal-news-grid"} ${isFetching && !isLoading ? "opacity-80 transition-opacity" : "transition-opacity"}`}
                    >
                        {posts.map((post) => (
                            <Link
                                key={post.id}
                                to={`/news/${encodeURIComponent(post.slug || post.id)}`}
                                viewTransition
                                className="tnl-card tnl-card-hover tnl-card-spotlight tnl-scroll-reveal group flex flex-col overflow-hidden p-0"
                                onPointerMove={handleSpotlightPointerMove}
                                data-testid={`news-card-${post.slug}`}
                            >
                                {post.cover_url ? (
                                    <div className="tnl-parallax-media signal-media-hover h-44 w-full">
                                        <img
                                            src={post.cover_url}
                                            alt={post.cover_alt ?? pick(locale, post.title, post.title_id)}
                                            width={800}
                                            height={450}
                                            className="h-full w-full object-cover"
                                            loading="lazy"
                                            style={{ viewTransitionName: `news-cover-${(post.slug || post.id || "post").replace(/[^a-zA-Z0-9_-]/g, "-")}` }}
                                        />
                                    </div>
                                ) : (
                                    <div className="tnl-parallax-media h-44 w-full" aria-hidden="true">
                                        <div className="tnl-hero-gradient h-full w-full" />
                                    </div>
                                )}
                                <div className="flex flex-1 flex-col p-6">
                                    <div className="mb-2 flex items-center gap-2 text-xs">
                                        <span className="tnl-count-chip">{localizeCategory(post.category, locale)}</span>
                                        <span className="text-[var(--tnl-body)]">{formatDate(post.published_at, locale)}</span>
                                    </div>
                                    <h3 className="text-[18px] font-bold leading-snug">{pick(locale, post.title, post.title_id)}</h3>
                                    <p className="mt-2 flex-1 text-sm text-[var(--tnl-body)]">{pick(locale, post.excerpt, post.excerpt_id)}</p>
                                    <span
                                        className="mt-4 inline-flex items-center gap-2 text-sm font-semibold transition-transform group-hover:translate-x-1"
                                        style={{ color: "var(--tnl-link)" }}
                                    >
                                        {t("read_more")} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                    </span>
                                </div>
                            </Link>
                        ))}
                    </m.div>
                ) : null}
                </AnimatePresence>
                </div>
                {showFilters && total > pageSize ? (
                    <nav className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-[var(--tnl-border)] pt-5 sm:flex-row" aria-label={locale === "id" ? "Halaman berita" : "News pages"} data-testid="news-pagination">
                        <p className="text-sm text-[var(--tnl-muted)]" aria-live="polite" data-testid="news-pagination-summary">
                            {locale === "id"
                                ? `Menampilkan ${firstResult}–${lastResult} dari ${total} artikel`
                                : `Showing ${firstResult}–${lastResult} of ${total} articles`}
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setPage((current) => Math.max(1, current - 1))}
                                disabled={page <= 1 || isFetching}
                                className="tnl-btn tnl-btn-outline min-h-[44px]"
                                data-testid="news-previous-page"
                            >
                                {locale === "id" ? "Sebelumnya" : "Previous"}
                            </button>
                            <span className="min-w-20 text-center text-sm tabular-nums text-[var(--tnl-body)]" data-testid="news-pagination-current">
                                {locale === "id" ? `Halaman ${page} dari ${pageCount}` : `Page ${page} of ${pageCount}`}
                            </span>
                            <button
                                type="button"
                                onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                                disabled={page >= pageCount || isFetching}
                                className="tnl-btn tnl-btn-outline min-h-[44px]"
                                data-testid="news-next-page"
                            >
                                {locale === "id" ? "Berikutnya" : "Next"}
                            </button>
                        </div>
                    </nav>
                ) : null}
                {!showFilters && posts.length > 0 ? (
                    <div className="mt-8">
                        <Link to="/news" viewTransition className="tnl-btn tnl-btn-outline" data-testid="news-see-all-button">
                            {t("see_all_news")} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </div>
                ) : null}
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- partners
function PartnersBlock({ props }: { props: Record<string, unknown> }) {
    const { locale, t } = useLocale();
    const { data: partners, isLoading, isError, isFetching, refetch } = usePartners();
    const [paused, setPaused] = useState(false);
    const list = partners ?? [];
    const failed = isError && list.length === 0;

    const renderPartner = (p: (typeof list)[0], keySuffix: string | number, isDuplicate = false) => {
        const category = pick(locale, p.category, p.category_id).trim();
        const content = (
            <div className="flex flex-col items-center justify-center shrink-0 w-auto px-2 transition-transform duration-300 hover:scale-105">
                <div className="flex h-16 md:h-20 w-auto items-center justify-center p-1">
                    {p.logo_url ? (
                        <span className="inline-flex h-16 md:h-20 items-center justify-center dark:rounded-xl dark:bg-[var(--tnl-inverse-foreground)]/92 dark:px-4 dark:py-2">
                            <img
                                src={p.logo_url}
                                alt={isDuplicate ? "" : `${p.name} ${t("logo_suffix")}`}
                                width="160"
                                height="64"
                                className="h-12 md:h-16 w-auto max-w-[180px] md:max-w-[220px] object-contain opacity-90 transition-opacity duration-200 hover:opacity-100"
                                loading="lazy"
                            />
                        </span>
                    ) : (
                        <span className="text-center text-sm md:text-base font-bold tracking-tight text-[var(--gsm-accent-ink)] dark:text-[var(--tnl-inverse-foreground)] whitespace-nowrap">
                            {p.name}
                        </span>
                    )}
                </div>
                <span className="mt-2 text-center text-xs font-semibold text-[var(--tnl-body)] dark:text-[var(--tnl-inverse-muted)] whitespace-nowrap">
                    {p.name.replace("Institut Teknologi Sepuluh Nopember", "ITS Surabaya")}
                </span>
                {category ? (
                    <span
                        className="tnl-mono-label mt-1 rounded-full px-2.5 py-0.5 font-bold whitespace-nowrap"
                        style={{
                            background: "color-mix(in srgb, var(--tnl-tan) 18%, transparent)",
                            color: "var(--tnl-tan-text)",
                        }}
                    >
                        {category}
                    </span>
                ) : null}
            </div>
        );

        return p.url ? (
            <a
                key={`${p.id}-${keySuffix}`}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={isDuplicate ? -1 : undefined}
                aria-hidden={isDuplicate || undefined}
                className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tnl-link)] shrink-0"
                data-testid={isDuplicate ? undefined : `partner-${p.name.toLowerCase().replace(/\s+/g, "-")}`}
            >
                {content}
            </a>
        ) : (
            <div
                key={`${p.id}-${keySuffix}`}
                aria-hidden={isDuplicate || undefined}
                className="shrink-0"
                data-testid={isDuplicate ? undefined : `partner-${p.name.toLowerCase().replace(/\s+/g, "-")}`}
            >
                {content}
            </div>
        );
    };

    return (
        <section className="tnl-section overflow-hidden" style={{ background: "var(--tnl-surface)" }} data-testid="block-partners">
            <div className="tnl-container">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <SectionHeading title={pickProp(locale, props, "heading") || t("partners")} testId="partners-heading" />
                    {list.length > 0 ? (
                        <button
                            type="button"
                            onClick={() => setPaused((p) => !p)}
                            aria-pressed={paused}
                            aria-label={
                                paused
                                    ? locale === "id" ? "Putar animasi mitra" : "Play partners marquee"
                                    : locale === "id" ? "Jeda animasi mitra" : "Pause partners marquee"
                            }
                            className="motion-reduce:hidden inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--tnl-border)] px-3.5 text-xs font-medium text-[var(--tnl-heading)] transition-colors hover:border-[var(--tnl-link)] hover:text-[var(--tnl-link)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gsm-border-focus)]"
                            data-testid="partners-marquee-toggle"
                        >
                            {paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
                            <span>{paused ? (locale === "id" ? "Putar" : "Play") : (locale === "id" ? "Jeda" : "Pause")}</span>
                        </button>
                    ) : null}
                </div>
                {failed ? (
                    <div className="mt-6">
                        <PublicRequestError onRetry={() => void refetch()} retrying={isFetching} locale={locale} testId="partners-request-error" />
                    </div>
                ) : !isLoading && list.length === 0 ? (
                    <EmptyState title={t("coming_soon")} body={t("coming_soon_body")} testId="partners-empty-state" />
                ) : paused ? (
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-6 sm:gap-8 md:gap-10 py-4" data-testid="partners-static-grid">
                        {list.map((p, idx) => renderPartner(p, `paused-${idx}`))}
                    </div>
                ) : (
                    <div className="partners-marquee-viewport group relative mt-6 w-full overflow-hidden py-4 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
                        <div
                            className="partners-marquee-track flex w-max items-center animate-marquee group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused] motion-reduce:[animation-play-state:paused]"
                            style={paused ? { animationPlayState: "paused" } : undefined}
                        >
                            <div className="flex items-center gap-6 sm:gap-8 md:gap-10 pr-6 sm:pr-8 md:pr-10">
                                {list.map((p, idx) => renderPartner(p, `track1-${idx}`))}
                            </div>
                            <div className="flex items-center gap-6 sm:gap-8 md:gap-10 pr-6 sm:pr-8 md:pr-10" aria-hidden="true">
                                {list.map((p, idx) => renderPartner(p, `track2-${idx}`, true))}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- CTA band
export const DEFAULT_CTA_BAND_PROPS = {
    eyebrow: "ROOM B-301 · SURABAYA",
    eyebrow_id: "RUANG B-301 · SURABAYA",
    title: "Interested in collaborating with Laboratory TNL?",
    title_id: "Tertarik berkolaborasi dengan Laboratorium TNL?",
    body: "We welcome joint research, industrial testbed partnerships, certified training, and academic initiatives at Institut Teknologi Sepuluh Nopember.",
    body_id: "Kami terbuka untuk riset bersama, kemitraan testbed industri, pelatihan tersertifikasi, dan inisiatif akademik di Institut Teknologi Sepuluh Nopember.",
    button_label: "Collaborate with us",
    button_label_id: "Kolaborasi Riset",
    button_url: "/contact",
    secondary_label: "",
    secondary_label_id: "",
    secondary_url: "",
};

function safeCtaTarget(raw: string): { to: string; external: boolean } | null {
    const clean = raw.trim();
    if (!clean) return null;
    if (clean.startsWith("/") && !clean.startsWith("//")) return { to: clean, external: false };
    if (clean.startsWith("#")) return { to: clean, external: false };
    if (/^https?:\/\//i.test(clean) || /^(mailto|tel):/i.test(clean)) return { to: clean, external: true };
    return null;
}

function CtaBandBlock({ props }: { props: Record<string, unknown> }) {
    const { locale, t } = useLocale();
    const kicker = pickProp(locale, props, "eyebrow") || t("cta_kicker");
    const before = pickProp(locale, props, "title_before");
    const accent = pickProp(locale, props, "title_accent");
    const after = pickProp(locale, props, "title_after");
    const plainTitle = pickProp(locale, props, "title");
    const hasSplitTitle = Boolean(before || accent || after);
    const body = pickProp(locale, props, "body") || t("cta_body");
    const label = pickProp(locale, props, "button_label") || pickProp(locale, props, "primary_label") || t("cta_button");
    const rawUrl = str(props, "button_url") || str(props, "primary_url") || "/contact";
    const primaryTarget = safeCtaTarget(rawUrl) ?? { to: "/contact", external: false };
    const secondaryLabel = pickProp(locale, props, "secondary_label");
    const secondaryTarget = safeCtaTarget(str(props, "secondary_url"));

    return (
        <section className="signal-cta-band tnl-scroll-reveal" data-testid="block-cta-band" aria-label={hasSplitTitle ? `${before} ${accent} ${after}`.trim() : plainTitle || t("cta_title")}>
            <div className="tnl-container signal-cta-inner">
                <div className="signal-cta-copy">
                    <p className="signal-cta-kicker tnl-scroll-reveal" data-testid="cta-band-kicker">
                        <span className="signal-cta-kicker-rule signal-reveal-rule" aria-hidden="true" />
                        <span>{kicker}</span>
                    </p>
                    <h2 className="signal-cta-title tnl-scroll-reveal" data-testid="cta-band-title">
                        {hasSplitTitle ? (
                            <>
                                {before ? <>{before} </> : null}
                                {accent ? <em>{accent}</em> : null}
                                {after ? <> {after}</> : null}
                            </>
                        ) : (
                            plainTitle || t("cta_title")
                        )}
                    </h2>
                    <p className="signal-cta-note tnl-scroll-reveal" data-testid="cta-band-body">
                        {body}
                    </p>
                </div>
                <div className="signal-cta-actions tnl-scroll-reveal">
                    {label ? (
                        primaryTarget.external ? (
                            <a
                                href={primaryTarget.to}
                                target={primaryTarget.to.startsWith("http") ? "_blank" : undefined}
                                rel={primaryTarget.to.startsWith("http") ? "noopener noreferrer" : undefined}
                                className="signal-cta-action"
                                data-testid="cta-band-link"
                            >
                                <span>{label}</span>
                                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                            </a>
                        ) : (
                            <Link to={primaryTarget.to} viewTransition className="signal-cta-action" data-testid="cta-band-link">
                                <span>{label}</span>
                                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                        )
                    ) : null}
                    {secondaryLabel && secondaryTarget ? (
                        secondaryTarget.external ? (
                            <a
                                href={secondaryTarget.to}
                                target={secondaryTarget.to.startsWith("http") ? "_blank" : undefined}
                                rel={secondaryTarget.to.startsWith("http") ? "noopener noreferrer" : undefined}
                                className="signal-cta-secondary"
                                data-testid="cta-band-secondary-link"
                            >
                                <span>{secondaryLabel}</span>
                                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                            </a>
                        ) : (
                            <Link to={secondaryTarget.to} viewTransition className="signal-cta-secondary" data-testid="cta-band-secondary-link">
                                <span>{secondaryLabel}</span>
                                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                        )
                    ) : null}
                </div>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- contact panel + map
function ContactPanelBlock() {
    const { t, locale } = useLocale();
    const { data: settings } = useSettings();
    const contact = settings?.contact;
    const items = [
        {
            icon: MapPin,
            label: locale === "id" ? "Alamat" : "Address",
            value: pick(locale, contact?.address, contact?.address_id)
                || (locale === "id" ? "Gedung B, Ruang B-301, ITS, Surabaya" : "Building B, Room B-301, ITS, Surabaya"),
            href: contact?.maps_url ? getContactMapLinks(contact.maps_url).openUrl : undefined,
            key: "address",
        },
        { icon: Mail, label: t("email"), value: contact?.email ?? "", href: contact?.email ? `mailto:${contact.email}` : undefined, key: "email" },
    ].filter((i) => i.value);

    return (
        <section className="tnl-section" data-testid="block-contact-panel">
            <div className="tnl-container grid gap-4 sm:grid-cols-2">
                {items.map(({ icon: Icon, label, value, href, key }) => (
                    <div key={key} className="tnl-card tnl-card-hover tnl-scroll-reveal flex gap-4 p-6" data-testid={`contact-tile-${key}`}>
                        <div
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px]"
                            style={{ background: "color-mix(in srgb, var(--tnl-green) 12%, transparent)" }}
                            aria-hidden="true"
                        >
                            <Icon className="h-5 w-5" style={{ color: "var(--tnl-link)" }} />
                        </div>
                        <div>
                            <div className="tnl-mono-label font-bold" style={{ color: "var(--tnl-tan-text)" }}>
                                {label}
                            </div>
                            {href ? (
                                <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="mt-1 block text-[15px] font-medium hover:underline">
                                    {value}
                                </a>
                            ) : (
                                <div className="mt-1 text-[15px] font-medium">{value}</div>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}

function MapBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const { data: settings } = useSettings();
    const label = pickProp(locale, props, "label") || "Institut Teknologi Sepuluh Nopember, Surabaya";
    const href = settings?.contact?.maps_url
        ? getContactMapLinks(settings.contact.maps_url).openUrl
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label)}`;
    return (
        <section className="tnl-section pt-0" data-testid="block-map">
            <div className="tnl-container">
                <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tnl-card tnl-card-hover flex flex-col items-center justify-center gap-3 px-6 py-16 text-center"
                    data-testid="map-open-link"
                >
                    <MapPin className="h-8 w-8" style={{ color: "var(--tnl-link)" }} aria-hidden="true" />
                    <span className="text-[17px] font-bold">{label}</span>
                    <span className="text-sm" style={{ color: "var(--tnl-link)" }}>
                        Google Maps <ArrowRight className="inline h-4 w-4" aria-hidden="true" />
                    </span>
                </a>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- rich text / html / gallery / video
function RichTextBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const html = locale === "id" ? str(props, "html_id") || str(props, "html") : str(props, "html") || str(props, "html_id");
    return (
        <section className="tnl-section" data-testid="block-rich-text">
            <div className="tnl-container">
                {/* Sanitized server-side by lib/publishing.py before storage and public projection. */}
                <div className="tnl-prose max-w-3xl" dangerouslySetInnerHTML={{ __html: html }} />
            </div>
        </section>
    );
}

function ImageBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const url = str(props, "url");
    const alt = props.decorative === true ? "" : pick(locale, str(props, "alt"), str(props, "alt_id"));
    const caption = pick(locale, str(props, "caption"), str(props, "caption_id"));
    if (!url) return null;
    return (
        <section className="tnl-section" data-testid="block-image">
            <div className="tnl-container">
                <div className="signal-reveal-clip signal-media-hover w-full rounded-[var(--tnl-radius-card)]" style={{ aspectRatio: "16 / 9" }}>
                    <img
                        src={url}
                        alt={alt}
                        width="1600"
                        height="900"
                        className="h-full w-full rounded-[var(--tnl-radius-card)] object-cover"
                        loading="lazy"
                    />
                </div>
                {caption ? (
                    <p className="mt-3 text-center text-sm" style={{ color: "var(--tnl-body)" }}>
                        {caption}
                    </p>
                ) : null}
            </div>
        </section>
    );
}

function GalleryBlock({ props }: { props: Record<string, unknown> }) {
    const { t } = useLocale();
    return <Suspense fallback={<div className="tnl-container tnl-section"><Spinner label={t("loading")} /></div>}><SignalGallery props={props} /></Suspense>;
}

function VideoBlock({ props }: { props: Record<string, unknown> }) {
    const url = str(props, "url");
    if (!url) return null;
    return (
        <section className="tnl-section" data-testid="block-video">
            <div className="tnl-container">
                <div className="signal-reveal-clip overflow-hidden rounded-[var(--tnl-radius-card)]" style={{ aspectRatio: "16 / 9" }}>
                    <iframe
                        src={url}
                        title={str(props, "title", "Video")}
                        className="h-full w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                    />
                </div>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- timeline / accordion / downloads
function TimelineBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const steps = tiles(props, "steps");
    if (!steps.length) return null;
    return (
        <section className="tnl-section signal-timeline" data-testid="block-timeline">
            <div className="tnl-container">
                {pickProp(locale, props, "heading") ? <SectionHeading title={pickProp(locale, props, "heading")} testId="timeline-heading" /> : null}
                <ol className="relative border-l-2 pl-8" style={{ borderColor: "var(--tnl-border)" }}>
                    {steps.map((step, i) => (
                        <li key={i} className="tnl-scroll-reveal relative pb-8 last:pb-0" data-testid={`timeline-step-${i}`}>
                            <span
                                className="absolute -left-[41px] flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-[var(--primary-foreground)]"
                                style={{ background: "var(--tnl-green)" }}
                                aria-hidden="true"
                            >
                                {i + 1}
                            </span>
                            <h3 className="text-[18px] font-bold">{pick(locale, step.title, step.title_id)}</h3>
                            <p className="mt-1.5 text-sm text-[var(--tnl-body)]">{pick(locale, step.description, step.description_id)}</p>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

function AccordionBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const items = tiles(props, "items");
    const [open, setOpen] = useState<number | null>(0);
    if (!items.length) return null;
    return (
        <section className="tnl-section signal-accordion" data-testid="block-accordion">
            <div className="tnl-container max-w-3xl">
                {pickProp(locale, props, "heading") ? <SectionHeading title={pickProp(locale, props, "heading")} testId="accordion-heading" /> : null}
                <div className="space-y-3">
                    {items.map((item, i) => {
                        const isOpen = open === i;
                        return (
                            <div
                                key={i}
                                className="tnl-card tnl-scroll-reveal overflow-hidden p-0"
                                data-open={isOpen ? "true" : undefined}
                                data-testid={`accordion-item-${i}`}
                            >
                                <button
                                    type="button"
                                    onClick={() => setOpen(isOpen ? null : i)}
                                    className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
                                    aria-expanded={isOpen}
                                    data-testid={`accordion-trigger-${i}`}
                                >
                                    <span className="flex min-w-0 items-baseline gap-3">
                                        <span className="signal-accordion-index" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                                        <span className="signal-accordion-title text-[17px] font-bold">{pick(locale, item.title, item.title_id)}</span>
                                    </span>
                                    <span className="signal-accordion-icon" aria-hidden="true">
                                        {isOpen ? <Minus className="h-5 w-5 shrink-0" style={{ color: "var(--tnl-link)" }} /> : <Plus className="h-5 w-5 shrink-0" style={{ color: "var(--tnl-link)" }} />}
                                    </span>
                                </button>
                                <div
                                    className="signal-accordion-collapse"
                                    aria-hidden={!isOpen}
                                    inert={!isOpen || undefined}
                                >
                                    <div>
                                        <div className="tnl-accordion-panel px-6 pb-5 text-sm leading-relaxed text-[var(--tnl-body)]">
                                            {pick(locale, item.description, item.description_id)}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

function DownloadListBlock({ props }: { props: Record<string, unknown> }) {
    const { locale } = useLocale();
    const files = Array.isArray(props.files) ? props.files.filter(isRecord)
        .filter((file) => typeof file.url === "string" && file.url.trim()) : [];
    if (!files.length) return null;
    return (
        <section className="tnl-section signal-downloads" data-testid="block-download-list">
            <div className="tnl-container max-w-3xl">
                {pickProp(locale, props, "heading") ? <SectionHeading title={pickProp(locale, props, "heading")} testId="downloads-heading" /> : null}
                <ul className="space-y-3">
                    {files.map((file, i) => (
                        <li key={i}>
                            <a
                                href={str(file, "url")}
                                className="tnl-card tnl-card-hover tnl-scroll-reveal flex items-center justify-between gap-4 px-6 py-4"
                                data-testid={`download-item-${i}`}
                            >
                                <span className="font-medium">{pick(locale, str(file, "label"), str(file, "label_id")) || str(file, "url")}</span>
                                <Download className="h-5 w-5 shrink-0" style={{ color: "var(--tnl-link)" }} aria-hidden="true" />
                            </a>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

function collectionText(value: unknown, locale: "en" | "id"): string {
    if (typeof value === "string") return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (typeof value === "number") return String(value);
    if (typeof value === "boolean") return value ? (locale === "id" ? "Ya" : "Yes") : (locale === "id" ? "Tidak" : "No");
    if (Array.isArray(value)) return value.map((entry) => collectionText(entry, locale)).filter(Boolean).join(", ");
    return "";
}

function collectionLink(value: string): { href: string; external: boolean } | undefined {
    const href = value.trim();
    if (href.startsWith("/") && !href.startsWith("//")) return { href, external: false };
    if (/^https?:\/\//i.test(href) || /^(mailto|tel):/i.test(href)) return { href, external: true };
    return undefined;
}

function collectionMedia(value: string): string | undefined {
    const src = value.trim();
    if (src.startsWith("/") && !src.startsWith("//")) return src;
    if (/^https?:\/\//i.test(src)) return src;
    return undefined;
}

function CollectionValue({ field, value, locale }: { field: CollectionField; value: unknown; locale: "en" | "id" }) {
    const text = collectionText(value, locale);
    if (!text) return null;
    if (field.type === "media") {
        const src = collectionMedia(text);
        const mediaAlt = field.label || (locale === "id" ? "Media koleksi" : "Collection media");
        return src ? <img src={src} alt={mediaAlt} width="1200" height="675" loading="lazy" className="aspect-video w-full rounded-lg object-cover" /> : null;
    }
    if (field.type === "url") {
        const link = collectionLink(text);
        if (!link) return <span>{text}</span>;
        return link.external
            ? <a href={link.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4" style={{ color: "var(--tnl-link)" }}>{text}</a>
            : <Link to={link.href} className="underline underline-offset-4" style={{ color: "var(--tnl-link)" }}>{text}</Link>;
    }
    return <span className="whitespace-pre-line">{text}</span>;
}

function CollectionFields({ fields, item, locale, excluded = [] }: {
    fields: CollectionField[];
    item: CollectionItem;
    locale: "en" | "id";
    excluded?: string[];
}) {
    const rows = fields.filter((field) => !excluded.includes(field.key) && collectionText(item.values[field.key], locale));
    if (!rows.length) return null;
    return (
        <dl className="mt-3 space-y-2 text-sm">
            {rows.map((field) => (
                <div key={field.key} className="flex flex-col gap-1 sm:flex-row sm:gap-3">
                    <dt className="font-semibold text-[var(--tnl-body)]">{field.label}</dt>
                    <dd className="min-w-0 text-[var(--tnl-muted)]"><CollectionValue field={field} value={item.values[field.key]} locale={locale} /></dd>
                </div>
            ))}
        </dl>
    );
}

function CustomCollectionBlock({ props }: { props: Record<string, unknown> }) {
    const { locale, t } = useLocale();
    const key = str(props, "collection_key");
    const pageSize = Math.min(100, Math.max(1, Math.floor(num(props, "count", 24))));
    const [page, setPage] = useState(1);
    const [previousKey, setPreviousKey] = useState(key);
    if (key !== previousKey) {
        setPreviousKey(key);
        setPage(1);
    }
    const query = usePublicCollection(key || undefined, { limit: pageSize, offset: (page - 1) * pageSize });
    const { data, isLoading, isError, isFetching, refetch } = query;

    const fields = data?.definition.fields ?? [];
    const items = data?.items.filter((item) => item.status === "published") ?? [];
    const total = data?.total ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const firstResult = total ? (page - 1) * pageSize + 1 : 0;
    const lastResult = Math.min(page * pageSize, total);
    if (data && page > pageCount) setPage(pageCount);
    const template = data?.definition.template;
    const title = pickProp(locale, props, "heading") || data?.definition.name;
    if (!key) return null;

    return (
        <section className="tnl-section" data-testid={`block-collection-${key}`}>
            <div className="tnl-container">
                {title ? <SectionHeading title={title} count={data?.total} testId={`collection-${key}-heading`} /> : null}
                {isError ? (
                    <PublicRequestError onRetry={() => void refetch()} retrying={isFetching} locale={locale} testId={`collection-${key}-error`} stale={Boolean(data)} />
                ) : null}
                <SignalStateSwap stateKey={`${key}-${page}-${Boolean(isLoading && !data)}-${items.length === 0}`}>
                {isLoading && !data ? (
                    <Spinner variant="cards" label={t("loading")} />
                ) : isError && !data ? null : items.length === 0 ? (
                    <EmptyState
                        title={locale === "id" ? "Belum ada konten" : "No content yet"}
                        body={locale === "id" ? "Konten untuk bagian ini akan ditampilkan setelah dipublikasikan." : "Items will appear here after they are published."}
                        testId={`collection-${key}-empty`}
                    />
                ) : template === "table" ? (
                    <div className="mt-6 overflow-x-auto rounded-xl border border-[var(--tnl-border)]">
                        <table className="w-full border-collapse text-left text-sm" data-testid={`collection-${key}-table`}>
                            <thead className="bg-[var(--tnl-surface)]">
                                <tr>{fields.map((field) => <th key={field.key} scope="col" className="px-4 py-3 font-semibold">{field.label}</th>)}</tr>
                            </thead>
                            <tbody>
                                {items.map((item) => (
                                    <tr key={item.id} className="border-t border-[var(--tnl-border)]">
                                        {fields.map((field) => <td key={field.key} className="px-4 py-3 align-top text-[var(--tnl-body)]"><CollectionValue field={field} value={item.values[field.key]} locale={locale} /></td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : template === "cards" ? (
                    <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid={`collection-${key}-cards`}>
                        {items.map((item) => {
                            const primary = fields.find((field) => ["title", "name"].includes(field.key)) ?? fields.find((field) => !["media", "url", "html"].includes(field.type));
                            const image = fields.find((field) => field.type === "media");
                            return (
                                <article key={item.id} className="tnl-card tnl-scroll-reveal flex flex-col p-6" data-testid={`collection-item-${item.id}`}>
                                    {image ? <CollectionValue field={image} value={item.values[image.key]} locale={locale} /> : null}
                                    {primary ? <h3 className="mt-3 text-lg font-semibold">{collectionText(item.values[primary.key], locale)}</h3> : null}
                                    <CollectionFields fields={fields} item={item} locale={locale} excluded={[primary?.key ?? "", image?.key ?? ""]} />
                                </article>
                            );
                        })}
                    </div>
                ) : (
                    <ul className="mt-6 divide-y divide-[var(--tnl-border)]" data-testid={`collection-${key}-list`}>
                        {items.map((item) => {
                            const primary = fields.find((field) => ["title", "name"].includes(field.key)) ?? fields.find((field) => !["media", "url", "html"].includes(field.type));
                            return (
                                <li key={item.id} className="tnl-scroll-reveal py-4" data-testid={`collection-item-${item.id}`}>
                                    {primary ? <h3 className="font-semibold">{collectionText(item.values[primary.key], locale)}</h3> : null}
                                    <CollectionFields fields={fields} item={item} locale={locale} excluded={[primary?.key ?? ""]} />
                                </li>
                            );
                        })}
                    </ul>
                )}
                </SignalStateSwap>
                {data && total > pageSize ? (
                    <nav className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-[var(--tnl-border)] pt-5 sm:flex-row" aria-label={locale === "id" ? "Halaman konten" : "Collection pages"} data-testid={`collection-${key}-pagination`}>
                        <p className="text-sm text-[var(--tnl-muted)]" aria-live="polite">
                            {locale === "id" ? `Menampilkan ${firstResult}–${lastResult} dari ${total} konten` : `Showing ${firstResult}–${lastResult} of ${total} items`}
                        </p>
                        <div className="flex items-center gap-2">
                            <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || isFetching} className="tnl-btn tnl-btn-outline min-h-[44px]" data-testid={`collection-${key}-previous`}>
                                {locale === "id" ? "Sebelumnya" : "Previous"}
                            </button>
                            <span className="min-w-20 text-center text-sm tabular-nums text-[var(--tnl-body)]" data-testid={`collection-${key}-current-page`}>
                                {locale === "id" ? `Halaman ${page} dari ${pageCount}` : `Page ${page} of ${pageCount}`}
                            </span>
                            <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount || isFetching} className="tnl-btn tnl-btn-outline min-h-[44px]" data-testid={`collection-${key}-next`}>
                                {locale === "id" ? "Berikutnya" : "Next"}
                            </button>
                        </div>
                    </nav>
                ) : null}
            </div>
        </section>
    );
}

// ---------------------------------------------------------------- dispatcher
export function BlockRenderer({ blocks, renderers }: { blocks: Block[]; renderers?: Partial<Record<string, () => ReactNode>> }) {
    return (
        <>
            {visibleCmsBlocks(blocks)
                .map((block) => (
                    <BlockView key={block.id} block={block} renderers={renderers} />
                ))}
        </>
    );
}

function BlockView({ block, renderers }: { block: Block; renderers?: Partial<Record<string, () => ReactNode>> }) {
    const props = isRecord(block.props) ? block.props : {};
    const { t } = useLocale();
    const override = renderers?.[block.type];
    if (override) return override();
    switch (block.type) {
        case "hero":
            return <HeroBlock props={props} />;
        case "inner_hero":
            return <InnerHeroBlock props={props} />;
        case "stats":
            return <StatsBlock />;
        case "about":
            return <AboutBlock props={props} />;
        case "feature_tiles":
            return <FeatureTilesBlock props={props} />;
        case "numbered_cards":
            return <NumberedCardsBlock props={props} />;
        case "carousel":
            return <CarouselBlock props={props} />;
        case "quick_links":
            return <QuickLinksBlock props={props} />;
        case "news_feed":
            return <NewsFeedBlock props={props} />;
        case "partners":
            return <PartnersBlock props={props} />;
        case "cta_band":
            return <CtaBandBlock props={props} />;
        case "contact_panel":
            return <ContactPanelBlock />;
        case "contact_form":
            return <Suspense fallback={<div className="tnl-container py-8"><Spinner label={t("loading")} /></div>}><ContactForm /></Suspense>;
        case "map":
            return <MapBlock props={props} />;
        case "rich_text":
        case "html":
            return <RichTextBlock props={props} />;
        case "image":
            return <ImageBlock props={props} />;
        case "gallery":
            return <GalleryBlock props={props} />;
        case "video":
            return <VideoBlock props={props} />;
        case "timeline":
            return <TimelineBlock props={props} />;
        case "accordion":
            return <AccordionBlock props={props} />;
        case "download_list":
            return <DownloadListBlock props={props} />;
        case "member_sections":
            return <Suspense fallback={<div className="tnl-container tnl-section"><Spinner label={t("loading")} /></div>}><MemberSections /></Suspense>;
        case "collection_list":
            return <CustomCollectionBlock props={props} />;
        case "activity_tabs":
            return <Suspense fallback={<div className="tnl-container tnl-section"><Spinner label={t("loading")} /></div>}><ActivityCollection /></Suspense>;
        case "publication_list":
            return <Suspense fallback={<div className="tnl-container tnl-section"><Spinner label={t("loading")} /></div>}><PublicationsCatalogue /></Suspense>;
        default:
            return null;
    }
}
