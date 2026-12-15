// News index and article pages.

import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, BookOpen, Calendar, Copy, Expand, Sparkles, User } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api";
import { usePost } from "@/lib/api/hooks";
import { pick, useLocale } from "@/lib/i18n/i18n";
import { localizeCategory } from "@/lib/i18n/categoryLabels";
import { Breadcrumb, EmptyState, formatDate } from "@/components/site/Primitives";
import { PublicRequestError } from "@/components/site/PublicRequestError";
import { ImageLightboxModal } from "@/components/site/MediaCarousel";
import { TnlLogo } from "@/components/site/TnlLogo";
import type { Post } from "@/lib/types/types";
import { CmsPage } from "@/pages/Home";
import "./editorial-content.css";
import "./article-portal.css";

function isSafeLink(url: string | null | undefined): string | null {
    const val = (url || "").trim();
    if (!val || val.startsWith("//") || val.startsWith("/\\")) return null;
    if (/^(?:https?:\/\/|\/)/i.test(val) && !/^\s*javascript:/i.test(val)) return val;
    return null;
}

function estimateReadingMinutes(html: string): number {
    const plain = (html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (!plain) return 1;
    const words = plain.split(" ").filter(Boolean).length;
    return Math.max(1, Math.round(words / 200));
}

export default function NewsPage() {
    return <div className="editorial-content editorial-news-index"><CmsPage slug="news" testId="news-page" /></div>;
}

export function NewsArticleView({
    post,
    preview = false,
    staleError = null,
}: {
    post: Post;
    preview?: boolean;
    staleError?: { onRetry: () => void; retrying: boolean } | null;
}) {
    const location = useLocation();
    const { locale, t } = useLocale();
    const title = pick(locale, post.title, post.title_id);
    const subtitle = pick(locale, post.subtitle, post.subtitle_id) || pick(locale, post.excerpt, post.excerpt_id);
    const body = locale === "id" ? post.body_id || post.body : post.body || post.body_id;
    const localizedCategory = localizeCategory(post.category, locale);
    const hasCustomBackdrop = Boolean(post.hero_image || post.cover_url);
    const heroImage = post.hero_image || post.cover_url || "/assets/events/portal-network.svg";
    const galleryImages = [...new Set((post.gallery_images ?? []).filter((u): u is string => Boolean(u && u !== post.cover_url)))];
    const safeSourceUrl = isSafeLink(post.source_url);
    const sourceLabel = (post.source_label || "").trim() || (locale === "id" ? "Buka referensi" : "View source");
    const readingMinutes = estimateReadingMinutes(body);
    const [activeLightboxImage, setActiveLightboxImage] = useState<{ url: string; alt: string } | null>(null);
    const bodyRef = useRef<HTMLDivElement | null>(null);

    // Sanitized article HTML is injected as markup; enhance inline images after mount.
    useEffect(() => {
        const container = bodyRef.current;
        if (!container) return;
        const images = Array.from(container.querySelectorAll("img"));
        images.forEach((image) => {
            image.setAttribute("role", "button");
            image.tabIndex = 0;
            if (!image.getAttribute("aria-label")) {
                const desc = (image.alt || title || "").trim();
                image.setAttribute(
                    "aria-label",
                    locale === "id" ? `Perbesar gambar: ${desc}` : `Enlarge image: ${desc}`,
                );
            }
            if (!image.hasAttribute("width") && !image.hasAttribute("height")) {
                image.style.aspectRatio = "16 / 9";
            }
        });
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            const target = event.target;
            if (!(target instanceof Element) || target.tagName !== "IMG" || target.getAttribute("role") !== "button") return;
            event.preventDefault();
            const image = target as HTMLImageElement;
            setActiveLightboxImage({ url: image.currentSrc || image.src, alt: image.alt || title });
        };
        container.addEventListener("keydown", handleKeyDown);
        return () => container.removeEventListener("keydown", handleKeyDown);
    }, [post.body, post.body_id, locale, title, activeLightboxImage]);

    const copyLink = async () => {
        if (preview) {
            toast.success(locale === "id" ? "Tautan artikel siap dibagikan." : "Article link ready to share.");
            return;
        }
        try {
            const canonical = `${window.location.origin}${location.pathname}`;
            await navigator.clipboard.writeText(canonical);
            toast.success(locale === "id" ? "Tautan artikel disalin." : "Article link copied.");
        } catch {
            toast.error(locale === "id" ? "Gagal menyalin tautan." : "Failed to copy link.");
        }
    };

    const hasRail = Boolean(post.cover_url || (post.tags && post.tags.length > 0) || safeSourceUrl);

    return (
        <article
            className="editorial-content editorial-article article-portal"
            data-testid="news-article-page"
            data-preview={preview || undefined}
            data-hero-artwork={hasCustomBackdrop ? "custom" : "automatic"}
            data-hero-position={post.hero_position || "center"}
            data-portal-accent={post.portal_accent || "sand"}
            onClickCapture={preview ? (e) => {
                const anchor = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
                if (!anchor) return;
                e.preventDefault();
                e.stopPropagation();
                const href = anchor.getAttribute("href") || "";
                if (href.startsWith("#")) {
                    const target = anchor.ownerDocument.getElementById(href.slice(1));
                    target?.scrollIntoView({ block: "start" });
                    target?.focus();
                }
            } : undefined}
        >
            {staleError ? (
                <div className="tnl-container pt-4">
                    <PublicRequestError onRetry={staleError.onRetry} retrying={staleError.retrying} locale={locale} testId="article-request-failure" stale />
                </div>
            ) : null}

            <header className="article-masthead">
                <div className="article-backdrop" aria-hidden="true" data-testid="article-hero-backdrop">
                    <img src={heroImage} alt="" fetchPriority="high" width={1600} height={900} />
                </div>
                <div className="tnl-container">
                    <div className="article-topline">
                        <Breadcrumb items={[{ label: t("nav_home"), to: "/" }, { label: t("nav_news"), to: "/news" }, { label: title }]} />
                        <span className="article-imprint">TNL / ITS</span>
                    </div>

                    <div className="article-hero">
                        <div className="article-hero-copy">
                            <div className="article-eyebrow">
                                <span className="article-category-badge">{localizedCategory}</span>
                                {post.featured ? (
                                    <span className="article-featured-badge" data-testid="article-featured-badge">
                                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                                        {locale === "id" ? "Sorotan" : "Featured"}
                                    </span>
                                ) : null}
                            </div>

                            <h1 className="article-title" data-testid="article-title">
                                {title}
                            </h1>

                            {subtitle ? (
                                <p className="article-lead" data-testid="article-subtitle">
                                    {subtitle}
                                </p>
                            ) : null}

                            <div className="article-host">
                                <TnlLogo variant="white" className="size-8 shrink-0" />
                                <p>
                                    Laboratorium Jaringan Telekomunikasi
                                    <span>Institut Teknologi Sepuluh Nopember</span>
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="article-facts-bar">
                    <dl className="article-facts" aria-label={locale === "id" ? "Metadata artikel" : "Article metadata"}>
                        <div>
                            <dt><Calendar className="h-3.5 w-3.5" aria-hidden="true" />{t("published_on")}</dt>
                            <dd data-testid="article-date">
                                <time dateTime={post.published_at || undefined}>
                                    {formatDate(post.published_at, locale) || (locale === "id" ? "Segera terbit" : "Draft edition")}
                                </time>
                            </dd>
                        </div>
                        <div>
                            <dt><User className="h-3.5 w-3.5" aria-hidden="true" />{locale === "id" ? "Penulis" : "Written by"}</dt>
                            <dd>{post.author || "Telecommunication Network Laboratory"}</dd>
                        </div>
                        <div>
                            <dt><BookOpen className="h-3.5 w-3.5" aria-hidden="true" />{locale === "id" ? "Waktu baca" : "Reading time"}</dt>
                            <dd>{locale === "id" ? `${readingMinutes} menit baca` : `${readingMinutes} min read`}</dd>
                        </div>
                    </dl>
                        <div className="article-fact-actions">
                            <button
                                type="button"
                                onClick={copyLink}
                                className="article-hero-btn"
                                data-testid="article-copy-link-button"
                            >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                {locale === "id" ? "Salin tautan" : "Copy link"}
                            </button>
                            {safeSourceUrl ? (
                                <a
                                    href={safeSourceUrl}
                                    target={safeSourceUrl.startsWith("http") ? "_blank" : undefined}
                                    rel={safeSourceUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                                    className="article-hero-btn article-hero-btn-primary"
                                    data-testid="article-source-link"
                                >
                                    {sourceLabel}
                                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                            ) : null}
                        </div>
                    </div>
                </div>
            </header>

            <div className="article-nav-shell">
                <nav className="tnl-container article-nav" aria-label={locale === "id" ? "Navigasi artikel" : "Article navigation"}>
                    <Link to="/news" viewTransition={!preview}>
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("back_to_news")}
                    </Link>
                    <a href="#article-content">{locale === "id" ? "Naskah utama" : "Article"}</a>
                    {galleryImages.length > 0 ? <a href="#article-gallery">{locale === "id" ? "Galeri" : "Gallery"}</a> : null}
                    {post.related?.length ? <a href="#article-related">{t("related_news")}</a> : null}
                </nav>
            </div>

            <div className="article-body-shell">
                <div className="tnl-container article-section-grid">
                    {hasRail ? (
                        <aside className="article-rail" aria-label={locale === "id" ? "Materi pelengkap" : "Supporting materials"}>
                            {post.cover_url ? (
                                <figure className="article-plate">
                                    <p className="article-rail-label">{locale === "id" ? "Foto utama" : "Lead visual"}</p>
                                    <button
                                        type="button"
                                        aria-label={locale === "id" ? "Perbesar gambar sampul artikel" : "Zoom article cover image"}
                                        className="article-plate-btn"
                                        onClick={() => setActiveLightboxImage({ url: post.cover_url!, alt: post.cover_alt || title })}
                                        data-testid="article-cover-zoom"
                                    >
                                        <img
                                            src={post.cover_url}
                                            alt={post.cover_alt || title}
                                            width="1600"
                                            height="900"
                                            loading="lazy"
                                            style={{
                                                viewTransitionName: preview
                                                    ? undefined
                                                    : `news-cover-${(post.slug || post.id || "post").replace(/[^a-zA-Z0-9_-]/g, "-")}`,
                                            }}
                                        />
                                    </button>
                                    <figcaption>
                                        <span>{post.cover_alt || title}</span>
                                        <Expand className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    </figcaption>
                                </figure>
                            ) : null}

                            {safeSourceUrl ? (
                                <div className="article-rail-card">
                                    <p className="article-rail-label" style={{ marginBlockEnd: 0 }}>
                                        {locale === "id" ? "Referensi & Tautan" : "Reference & Publication"}
                                    </p>
                                    <a
                                        href={safeSourceUrl}
                                        target={safeSourceUrl.startsWith("http") ? "_blank" : undefined}
                                        rel={safeSourceUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                                        className="article-rail-link"
                                    >
                                        {sourceLabel}
                                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    </a>
                                </div>
                            ) : null}

                            {post.tags?.length ? (
                                <div>
                                    <p className="article-rail-label">{locale === "id" ? "Topik terkait" : "Topics"}</p>
                                    <div className="flex flex-wrap gap-2">
                                        {post.tags.map((tag) => (
                                            <span key={tag} className="tnl-count-chip" data-testid={`article-tag-${tag}`}>
                                                #{tag}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            ) : null}
                        </aside>
                    ) : null}

                    <div
                        id="article-content"
                        className="editorial-reading-column"
                        style={!hasRail ? { gridColumn: "1 / -1", maxInlineSize: "52rem" } : undefined}
                    >
                        <div
                            ref={bodyRef}
                            className="editorial-article-body"
                            onClick={(e) => {
                                const target = e.target as HTMLElement;
                                if (target.tagName === "IMG") {
                                    const image = target as HTMLImageElement;
                                    setActiveLightboxImage({ url: image.currentSrc || image.src, alt: image.alt || title });
                                }
                            }}
                        >
                            {/* Sanitized server-side before storage (or sanitized in CMS preview helper). */}
                            <div className="tnl-prose editorial-prose max-w-none" dangerouslySetInnerHTML={{ __html: body }} data-testid="article-body" />
                        </div>

                        {galleryImages.length > 0 ? (
                            <section id="article-gallery" className="article-gallery" aria-label={locale === "id" ? "Galeri artikel" : "Article gallery"}>
                                {galleryImages.map((url, idx) => (
                                    <button
                                        key={`${url}-${idx}`}
                                        type="button"
                                        className="article-gallery-item text-left"
                                        aria-label={`${title} — ${idx + 1}`}
                                        onClick={() => setActiveLightboxImage({ url, alt: `${title} — ${idx + 1}` })}
                                        data-testid={`article-gallery-item-${idx}`}
                                    >
                                        <img src={url} alt={`${title} — ${idx + 1}`} loading="lazy" width={900} height={560} />
                                    </button>
                                ))}
                            </section>
                        ) : null}

                        {post.related?.length ? (
                            <div id="article-related" className="editorial-related mt-12">
                                <h2 className="tnl-h3 font-bold tracking-tight mb-5">{t("related_news")}</h2>
                                <div>
                                    {post.related.map((rel) => (
                                        <Link
                                            key={rel.id}
                                            to={`/news/${encodeURIComponent(rel.slug || rel.id)}`}
                                            viewTransition={!preview}
                                            className="editorial-related-link"
                                            data-testid={`related-article-${rel.slug}`}
                                        >
                                            <span className="tnl-count-chip">{localizeCategory(rel.category, locale)}</span>
                                            <h3 className="mt-3 text-[17px] font-bold leading-snug">{pick(locale, rel.title, rel.title_id)}</h3>
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        ) : null}

                        <div className="mt-10">
                            <Link to="/news" viewTransition={!preview} className="tnl-btn tnl-btn-outline" data-testid="article-back-link">
                                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                                {t("back_to_news")}
                            </Link>
                        </div>
                    </div>
                </div>
            </div>

            <ImageLightboxModal
                images={activeLightboxImage ? [activeLightboxImage] : []}
                isOpen={activeLightboxImage !== null}
                onClose={() => setActiveLightboxImage(null)}
                testId="article-lightbox"
                closeTestId="article-lightbox-close"
                imageTestId="article-lightbox-img"
            />
        </article>
    );
}

export function NewsArticlePage() {
    const { slug } = useParams<{ slug: string }>();
    const { locale, t } = useLocale();
    const { data: post, isLoading, isError, isFetching, error, refetch } = usePost(slug);

    if (isLoading && !post) {
        return (
            <div className="tnl-container tnl-section space-y-6" data-testid="article-loading-skeleton" aria-busy="true">
                <div className="tnl-skeleton h-4 w-32" />
                <div className="tnl-skeleton h-10 w-3/4" />
                <div className="tnl-skeleton h-4 w-48" />
                <div className="tnl-skeleton h-64 w-full rounded-[var(--tnl-radius-card)]" />
                <div className="space-y-3 pt-4">
                    <div className="tnl-skeleton h-4 w-full" />
                    <div className="tnl-skeleton h-4 w-full" />
                    <div className="tnl-skeleton h-4 w-2/3" />
                </div>
            </div>
        );
    }

    if (isError && !post && !(error instanceof ApiError && error.status === 404)) {
        return (
            <div className="tnl-container tnl-section" data-testid="article-request-error">
                <PublicRequestError onRetry={() => void refetch()} retrying={isFetching} locale={locale} testId="article-request-failure" />
                <div className="mt-6">
                    <Link to="/news" className="tnl-btn tnl-btn-outline" data-testid="article-back-button">
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        {t("back_to_news")}
                    </Link>
                </div>
            </div>
        );
    }

    if (!post) {
        return (
            <div className="tnl-container tnl-section" data-testid="article-not-found">
                <EmptyState {...({ as: "h1" } as { as?: "h1" })} title={t("not_found_title")} body={t("not_found_body")} testId="article-empty-state" />
                <div className="mt-6">
                    <Link to="/news" className="tnl-btn tnl-btn-outline" data-testid="article-back-button">
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        {t("back_to_news")}
                    </Link>
                </div>
            </div>
        );
    }

    return <NewsArticleView post={post} staleError={isError ? { onRetry: () => void refetch(), retrying: isFetching } : null} />;
}
