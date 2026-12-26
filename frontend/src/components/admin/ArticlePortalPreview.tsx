import { NewsArticleView } from "@/pages/NewsPage";
import { normalizeHtml, sanitizePreviewHtml } from "@/components/admin/editor/RichTextField";
import { PortalPreviewFrame, PREVIEW_WIDTHS, type PreviewDevice } from "@/components/admin/PortalPreviewFrame";
import type { Locale } from "@/lib/i18n/i18n";
import type { Post } from "@/lib/types/types";

export const ARTICLE_PREVIEW_WIDTHS: Record<PreviewDevice, number> = PREVIEW_WIDTHS;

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
    return (
        <PortalPreviewFrame
            documentTitle="TNL article preview"
            rootId="article-preview-root"
            canvasLabel={locale === "id" ? "Kanvas pratinjau artikel editorial" : "Editorial article preview canvas"}
            frameTitle={locale === "id" ? "Pratinjau artikel editorial" : "Editorial article preview"}
            testId="article-portal-preview-frame"
            device={device}
            locale={locale}
            onClose={onClose}
            customWidth={customWidth}
        >
            <NewsArticleView post={post} preview />
        </PortalPreviewFrame>
    );
}
