import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NewsArticleView } from "@/pages/NewsPage";
import { normalizeHtml, sanitizePreviewHtml } from "@/components/admin/editor/RichTextField";
import { LocaleContext, STRINGS, type Locale } from "@/lib/i18n/i18n";
import type { PreviewDevice } from "@/components/admin/EventPortalPreview";
import type { Post } from "@/lib/types/types";

export const ARTICLE_PREVIEW_WIDTHS: Record<PreviewDevice, number> = {
    desktop: 1280,
    tablet: 768,
    mobile: 390,
};

const DOCUMENT =
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TNL article preview</title></head><body style="margin:0"><main id="article-preview-root"></main></body></html>';

/** Whitelists public article fields and sanitizes draft HTML for preview rendering. */
export function postForPreview(input: Record<string, unknown>): Post {
    const text = (key: string) => (typeof input[key] === "string" ? (input[key] as string) : "");
    const strings = (key: string): string[] =>
        Array.isArray(input[key]) ? input[key].filter((value): value is string => typeof value === "string") : [];
    const safeDate = text("published_at");
    const rawBody = text("body");
    const rawBodyId = text("body_id");

    return {
        id: text("id") || "draft-post-preview",
        slug: text("slug") || "draft-post-preview",
        title: text("title") || "Untitled Article",
        title_id: text("title_id") || null,
        subtitle: text("subtitle") || null,
        subtitle_id: text("subtitle_id") || null,
        excerpt: text("excerpt") || null,
        excerpt_id: text("excerpt_id") || null,
        body: rawBody ? sanitizePreviewHtml(normalizeHtml(rawBody)) : "<p>No content written yet.</p>",
        body_id: rawBodyId ? sanitizePreviewHtml(normalizeHtml(rawBodyId)) : "",
        category: text("category") || "Announcement",
        tags: strings("tags"),
        cover_url: text("cover_url") || null,
        cover_alt: text("cover_alt") || null,
        hero_image: text("hero_image") || null,
        hero_position: ["top", "bottom"].includes(text("hero_position"))
            ? (text("hero_position") as "top" | "bottom")
            : "center",
        portal_accent: ["sage", "pearl"].includes(text("portal_accent"))
            ? (text("portal_accent") as "sage" | "pearl")
            : "sand",
        gallery_images: strings("gallery_images"),
        source_url: text("source_url") || null,
        source_label: text("source_label") || null,
        featured: Boolean(input.featured),
        author: text("author") || null,
        status: "draft",
        published_at: safeDate || null,
        seo: {},
        needs_review: false,
        issues: [],
        created_at: "",
        updated_at: "",
        related: [],
    };
}

/** Renders the grandeur editorial article portal inside an isolated frame for CMS preview. */
export function ArticlePortalPreview({
    post,
    device,
    locale,
    onClose,
    customWidth,
}: {
    post: Post;
    device: PreviewDevice;
    locale: Locale;
    onClose?: () => void;
    customWidth?: number | null;
}) {
    const frame = useRef<HTMLIFrameElement>(null);
    const [mount, setMount] = useState<HTMLElement | null>(null);

    const copyStyles = () => {
        const doc = frame.current?.contentDocument;
        if (!doc) return;
        doc.head.querySelectorAll("[data-preview-style]").forEach((node) => node.remove());
        document.head.querySelectorAll('style,link[rel="stylesheet"]').forEach((node) => {
            const clone = node.cloneNode(true) as HTMLElement;
            clone.dataset.previewStyle = "true";
            if (clone instanceof HTMLLinkElement) clone.href = (node as HTMLLinkElement).href;
            doc.head.appendChild(clone);
        });
        doc.documentElement.className = document.documentElement.className;
        doc.documentElement.style.cssText = document.documentElement.style.cssText;
        doc.documentElement.lang = locale;
        setMount(doc.getElementById("article-preview-root"));
    };

    useEffect(() => {
        if (frame.current?.contentDocument) frame.current.contentDocument.documentElement.lang = locale;
    }, [locale]);

    useEffect(() => {
        const doc = mount?.ownerDocument;
        if (!doc || !onClose) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            }
        };
        doc.addEventListener("keydown", onKey);
        return () => doc.removeEventListener("keydown", onKey);
    }, [mount, onClose]);

    return (
        <div
            className="cms-preview-canvas"
            role="region"
            tabIndex={0}
            aria-label={locale === "id" ? "Kanvas pratinjau artikel editorial" : "Editorial article preview canvas"}
        >
            <iframe
                ref={frame}
                srcDoc={DOCUMENT}
                sandbox="allow-same-origin"
                referrerPolicy="no-referrer"
                onLoad={copyStyles}
                title={locale === "id" ? "Pratinjau artikel editorial" : "Editorial article preview"}
                data-testid="article-portal-preview-frame"
                className={device === "mobile" ? "cms-portal-preview-frame w-[390px]" : "cms-portal-preview-frame"}
                style={{ width: customWidth ?? ARTICLE_PREVIEW_WIDTHS[device] }}
            />
            {mount
                ? createPortal(
                      <LocaleContext.Provider value={{ locale, setLocale: () => {}, t: (key) => STRINGS[locale][key] }}>
                          <NewsArticleView post={post} preview />
                      </LocaleContext.Provider>,
                      mount,
                  )
                : null}
        </div>
    );
}
