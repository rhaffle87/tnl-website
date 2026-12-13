import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ArticlePortalPreview, postForPreview } from "@/components/admin/ArticlePortalPreview";
import { NewsArticleView } from "@/pages/NewsPage";
import { RESOURCE_SPECS, toForm, toPayload } from "@/pages/admin/ContentManager";
import { LocaleContext, STRINGS } from "@/lib/i18n/i18n";

const draftInput = {
    title: "Draft IEEE Access Paper",
    title_id: "Draf Publikasi IEEE Access",
    subtitle: "Optical beamformer synthesis",
    subtitle_id: "Sintesis beamformer optik",
    category: "Publication",
    cover_url: "/media/cover.webp",
    hero_image: "",
    hero_position: "top",
    portal_accent: "pearl",
    body: '<script>alert(1)</script><p onclick="evil()">Published research text</p>',
    body_id: "<p>Naskah riset Bahasa Indonesia</p>",
    published_at: "2026-11-10T08:00:00Z",
    source_url: "https://doi.org/10.1109/test",
    source_label: "IEEE Xplore",
    featured: true,
    tags: ["radar", "ieee"],
    gallery_images: ["/media/fig1.webp"],
};

function wrap(children: React.ReactNode) {
    return (
        <MemoryRouter>
            <LocaleContext.Provider value={{ locale: "en", setLocale: () => {}, t: (key) => STRINGS.en[key] }}>
                {children}
            </LocaleContext.Provider>
        </MemoryRouter>
    );
}

describe("CMS Article Portal preview & fields", () => {
    it("whitelists public article data and sanitizes unsafe HTML in postForPreview", () => {
        const post = postForPreview(draftInput);
        expect(post.cover_url).toBe("/media/cover.webp");
        expect(post.portal_accent).toBe("pearl");
        expect(post.hero_position).toBe("top");
        expect(post.body).not.toContain("<script");
        expect(post.body).not.toContain("onclick");
        expect(post.body).toContain("Published research text");
    });

    it("renders the editorial article view in an isolated sandboxed preview frame across devices", () => {
        render(wrap(<NewsArticleView post={postForPreview(draftInput)} preview />));
        expect(screen.getByRole("heading", { level: 1, name: draftInput.title })).toBeVisible();
        expect(screen.getByTestId("article-hero-backdrop").querySelector("img")).toHaveAttribute("src", "/media/cover.webp");

        const { rerender } = render(wrap(<ArticlePortalPreview post={postForPreview(draftInput)} device="tablet" locale="id" />));
        const frame = screen.getByTestId("article-portal-preview-frame") as HTMLIFrameElement;
        expect(frame).toHaveAttribute("sandbox", "allow-same-origin");
        expect(frame.style.width).toBe("768px");
        frame.contentDocument!.body.innerHTML = '<div id="article-preview-root"></div>';
        fireEvent.load(frame);
        expect(within(frame.contentDocument!.body).getByRole("heading", { level: 1, name: draftInput.title_id })).toBeInTheDocument();
        expect(frame.contentDocument!.documentElement.lang).toBe("id");

        rerender(wrap(<ArticlePortalPreview post={postForPreview(draftInput)} device="mobile" locale="en" />));
        expect(frame).toHaveClass("w-[390px]");
        expect(frame.style.width).toBe("390px");
        expect(within(frame.contentDocument!.body).getByRole("heading", { level: 1, name: draftInput.title })).toBeInTheDocument();
    });

    it("exposes CMS news/publication/blog fields and round-trips published_at cleanly", () => {
        const spec = RESOURCE_SPECS.posts;
        const fieldKeys = spec.fields.map((f) => f.key);
        expect(fieldKeys).toEqual(
            expect.arrayContaining([
                "subtitle",
                "subtitle_id",
                "slug",
                "category",
                "published_at",
                "source_label",
                "source_url",
                "cover_url",
                "hero_image",
                "hero_position",
                "portal_accent",
                "gallery_images",
                "featured",
            ]),
        );
        const categoryField = spec.fields.find((f) => f.key === "category")!;
        expect(categoryField.type).toBe("text");
        expect(categoryField.options).toEqual(expect.arrayContaining(["Publication", "Blog", "Research", "Announcement"]));

        const form = toForm({ id: "p1", ...draftInput }, spec);
        expect(form.published_at).toBe("2026-11-10");
        const payload = toPayload({ ...form, published_at: "", slug: "   " }, spec);
        expect(payload.published_at).toBeNull();
        expect(payload.slug).toBeNull();
        vi.restoreAllMocks();
    });
});
