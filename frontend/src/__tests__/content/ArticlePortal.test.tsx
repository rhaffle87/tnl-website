import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route, Routes } from "react-router-dom";
import { NewsArticlePage } from "@/pages/NewsPage";
import { categoryKey, localizeCategory } from "@/lib/i18n/categoryLabels";
import { renderWithProviders } from "./test-utils";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/site/MemberSections", () => ({ MemberSections: () => null }));
vi.mock("@/lib/api/hooks", () => ({
    usePost: vi.fn(),
    useSettings: vi.fn(),
}));
import { usePost, useSettings } from "@/lib/api/hooks";

const basePost = {
    id: "post-1",
    slug: "multibeam-radar",
    title: "Multibeam CC-OFDM-MIMO radar and Hadamard array research in IEEE Access",
    title_id: "Riset radar CC-OFDM-MIMO multibeam di IEEE Access",
    subtitle: "Full-wave antenna array synthesis from Room B-301.",
    subtitle_id: "Sintesis antena larik gelombang penuh dari Ruang B-301.",
    excerpt: "Short fallback summary",
    category: "Publication",
    body: "<p>Experimental beam-steering results validated inside the laboratory anechoic setup.</p>",
    body_id: "<p>Hasil eksperimen pengarah berkas divalidasi di laboratorium.</p>",
    cover_url: "/media/radar-rack.jpg",
    cover_alt: "Radar server rack",
    hero_position: "top" as const,
    portal_accent: "sage" as const,
    gallery_images: ["/media/radar-rack.jpg", "/media/array-fig.jpg"],
    source_url: "https://ieeexplore.ieee.org/document/12345",
    source_label: "Read IEEE Access Paper",
    featured: true,
    author: "Dr. Lab Team",
    published_at: "2026-11-10T00:00:00Z",
    tags: ["radar", "mimo"],
    status: "published",
    seo: {},
    needs_review: false,
    issues: [],
    created_at: "",
    updated_at: "",
};

describe("Article portal grandeur layout", () => {
    beforeEach(() => {
        localStorage.setItem("tnl-locale", "en");
        vi.mocked(useSettings).mockReturnValue({ data: { contact: { email: "telconnetlab@gmail.com" } } } as never);
        vi.mocked(usePost).mockReturnValue({ data: basePost, isLoading: false } as never);
    });

    afterEach(() => cleanup());

    it("uses cover_url automatically as the high-priority hero backdrop when hero_image is unset", () => {
        renderWithProviders(
            <Routes><Route path="/news/:slug" element={<NewsArticlePage />} /></Routes>,
            { route: "/news/multibeam-radar" },
        );
        const article = screen.getByTestId("news-article-page");
        expect(article).toHaveClass("article-portal");
        expect(article).toHaveAttribute("data-hero-artwork", "custom");
        expect(article).toHaveAttribute("data-hero-position", "top");
        expect(article).toHaveAttribute("data-portal-accent", "sage");

        const backdropImg = screen.getByTestId("article-hero-backdrop").querySelector("img")!;
        expect(backdropImg).toHaveAttribute("src", "/media/radar-rack.jpg");
        expect(backdropImg).toHaveAttribute("fetchpriority", "high");
        expect(backdropImg).not.toHaveAttribute("loading", "lazy");

        expect(screen.getByTestId("article-subtitle")).toHaveTextContent(basePost.subtitle);
        expect(screen.getByTestId("article-featured-badge")).toBeInTheDocument();
        expect(screen.getByTestId("article-source-link")).toHaveAttribute("href", basePost.source_url);

        // Deduplicates cover_url from gallery strip and opens lightbox on gallery item click.
        expect(screen.getByTestId("article-gallery-item-0")).toBeInTheDocument();
        expect(screen.queryByTestId("article-gallery-item-1")).not.toBeInTheDocument();
        fireEvent.click(screen.getByTestId("article-gallery-item-0"));
        expect(screen.getByTestId("article-lightbox-img")).toHaveAttribute("src", "/media/array-fig.jpg");
    });

    it("prefers explicit hero_image over cover_url and falls back to automatic artwork when absent", () => {
        vi.mocked(usePost).mockReturnValue({
            data: { ...basePost, hero_image: "/media/custom-hero.jpg" },
            isLoading: false,
        } as never);
        const first = renderWithProviders(
            <Routes><Route path="/news/:slug" element={<NewsArticlePage />} /></Routes>,
            { route: "/news/multibeam-radar" },
        );
        expect(screen.getByTestId("article-hero-backdrop").querySelector("img")).toHaveAttribute("src", "/media/custom-hero.jpg");
        first.unmount();

        vi.mocked(usePost).mockReturnValue({
            data: { ...basePost, cover_url: null, hero_image: null },
            isLoading: false,
        } as never);
        renderWithProviders(
            <Routes><Route path="/news/:slug" element={<NewsArticlePage />} /></Routes>,
            { route: "/news/multibeam-radar" },
        );
        expect(screen.getByTestId("news-article-page")).toHaveAttribute("data-hero-artwork", "automatic");
        expect(screen.getByTestId("article-hero-backdrop").querySelector("img")).toHaveAttribute("src", "/assets/events/portal-network.svg");
    });

    it("drops unsafe javascript: source URLs and localizes new Publication/Blog categories", () => {
        expect(categoryKey("Publication")).toBe("publication");
        expect(localizeCategory("Publication", "id")).toBe("Publikasi");
        expect(categoryKey("Blog")).toBe("blog");
        expect(localizeCategory("Blog", "id")).toBe("Blog");

        vi.mocked(usePost).mockReturnValue({
            data: { ...basePost, source_url: "javascript:alert(1)" },
            isLoading: false,
        } as never);
        localStorage.setItem("tnl-locale", "id");
        renderWithProviders(
            <Routes><Route path="/news/:slug" element={<NewsArticlePage />} /></Routes>,
            { route: "/news/multibeam-radar" },
        );
        expect(screen.queryByTestId("article-source-link")).not.toBeInTheDocument();
        expect(screen.getAllByText("Publikasi").length).toBeGreaterThanOrEqual(1);
    });
});
