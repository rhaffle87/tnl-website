import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BlockRenderer } from "@/components/site/Blocks";
import type { Block } from "@/lib/types/types";
import { renderWithProviders } from "./test-utils";

function renderBlock(type: string, props: Record<string, unknown>) {
  return renderWithProviders(<BlockRenderer blocks={[{ id: "legacy", type, hidden: false, props }]} />);
}

describe("CMS block contract resilience", () => {
  beforeEach(() => localStorage.setItem("tnl-locale", "en"));
  afterEach(() => { cleanup(); localStorage.removeItem("tnl-locale"); });

  it("ignores invalid legacy downloads while retaining useful localized links", () => {
    localStorage.setItem("tnl-locale", "id");
    renderBlock("download_list", { files: [null, 4, [], { url: {}, label: "invalid" },
      { url: "/guide.pdf", label: "Guide", label_id: "Panduan" }] });
    expect(screen.getByRole("link", { name: "Panduan" })).toHaveAttribute("href", "/guide.pdf");
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it.each(["about", "feature_tiles", "numbered_cards", "timeline", "accordion", "quick_links"])(
    "renders valid %s entries alongside malformed legacy entries", type => {
      const key = type === "numbered_cards" || type === "quick_links" ? "cards" : type === "timeline" ? "steps" : type === "accordion" ? "items" : "tiles";
      renderBlock(type, { [key]: [null, [], "invalid", { title: {}, name: {}, description: {} },
        { title: "Useful content", description: "A valid explanation", url: "/contact" }] });
      if (type === "accordion") {
        const trigger = screen.getByRole("button", { name: /Useful content/ });
        if (trigger.getAttribute("aria-expanded") !== "true") fireEvent.click(trigger);
      }
      expect(screen.getByText("A valid explanation")).toBeInTheDocument();
    },
  );

  it("filters object-valued hardware items without losing valid specifications", () => {
    renderBlock("about", { tiles: [{ title: "Hardware", items: [{ invalid: true }, "Core router", null] }] });
    expect(screen.getByText("Core router")).toBeInTheDocument();
    expect(screen.getAllByTestId(/about-testbed-item-/)).toHaveLength(1);
  });

  it("skips malformed legacy envelopes without hiding a valid sibling", () => {
    const blocks = [null, 4, { id: "broken", type: "image", props: null },
      { id: "good", type: "inner_hero", props: { title: "Valid page" } }] as unknown as Block[];
    renderWithProviders(<BlockRenderer blocks={blocks} />);
    expect(screen.getByRole("heading", { name: "Valid page" })).toBeInTheDocument();
  });

  it.each(["en", "id"])("uses %s image alternative text and caption", locale => {
    localStorage.setItem("tnl-locale", locale);
    renderBlock("image", { url: "/router.webp", alt: "Core router", alt_id: "Router inti", caption: "Network equipment", caption_id: "Perangkat jaringan" });
    expect(screen.getByRole("img")).toHaveAttribute("alt", locale === "id" ? "Router inti" : "Core router");
    expect(screen.getByText(locale === "id" ? "Perangkat jaringan" : "Network equipment")).toBeInTheDocument();
  });

  it("preserves explicit decorative images", () => {
    renderBlock("image", { url: "/texture.webp", alt: "Legacy label", decorative: true });
    expect(screen.getByRole("presentation")).toHaveAttribute("alt", "");
  });

  it("localizes gallery alternatives consistently in thumbnails and lightboxes", async () => {
    localStorage.setItem("tnl-locale", "id");
    renderBlock("gallery", { images: [null, { url: "/router.webp", alt: "Core router", alt_id: "Router inti", caption: "Network equipment", caption_id: "Perangkat jaringan" }] });
    expect(await screen.findByRole("img")).toHaveAttribute("alt", "Router inti");
    fireEvent.click(screen.getByTestId("gallery-item-0"));
    expect(screen.getByTestId("gallery-lightbox-img")).toHaveAttribute("alt", "Router inti");
  });

  it("ignores invalid gallery text fields without crashing adjacent photos", async () => {
    renderBlock("gallery", { images: [{ url: "/router.webp", alt: {}, caption: {} }, { url: "/team.webp", alt: "Laboratory team" }] });
    expect(await screen.findByRole("img", { name: "Laboratory team" })).toBeInTheDocument();
  });

  it("falls back to meaningful English hero alt when the Indonesian alt is blank", () => {
    localStorage.setItem("tnl-locale", "id");
    renderBlock("hero", { title: "Research", image_url: "/router.webp", image_alt: "Core router", image_alt_id: "" });
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Core router");
  });

  it("honors explicit decorative hero images even when legacy alt exists", () => {
    renderBlock("hero", { title: "Research", image_url: "/router.webp", image_alt: "Core router", decorative: true });
    expect(screen.getByRole("presentation")).toHaveAttribute("alt", "");
  });

  it("keeps decorative gallery images decorative in the lightbox", async () => {
    renderBlock("gallery", { images: [{ url: "/texture.webp", alt: "Legacy label", decorative: true }] });
    fireEvent.click(await screen.findByTestId("gallery-item-0"));
    expect(screen.getByTestId("gallery-lightbox-img")).toHaveAttribute("alt", "");
  });
});
