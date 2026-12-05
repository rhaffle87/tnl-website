import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { FadeCarousel, ImageLightboxModal } from "@/components/site/MediaCarousel";
import { STRINGS } from "@/lib/i18n/i18n";
import { renderWithProviders } from "../utils/test-utils";

const images = [
  { url: "/a.jpg", alt: "First photo", caption: "A" },
  { url: "/b.jpg", alt: "Second photo", caption: "B" },
];

function setLocale(locale: "en" | "id") {
  window.localStorage.setItem("tnl-locale", locale);
}

describe("MediaCarousel accessibility", () => {
  it("keeps localized, always-visible 44px controls and real slide buttons", () => {
    setLocale("id");
    const onImageClick = vi.fn();
    const { container } = renderWithProviders(
      <FadeCarousel images={images} onImageClick={onImageClick} />,
    );

    const prev = screen.getByRole("button", { name: STRINGS.id.carousel_previous });
    const next = screen.getByRole("button", { name: STRINGS.id.carousel_next });
    expect(prev).toHaveClass("h-11", "w-11");
    expect(next).toHaveClass("h-11", "w-11");
    expect(prev.className).not.toContain("opacity-0");
    expect(next.className).not.toContain("opacity-0");

    expect(screen.getByRole("group")).toHaveAccessibleName("Galeri foto");
    expect(screen.getByAltText("Second photo").closest("[hidden]")).not.toBeNull();
    fireEvent.click(next);
    expect(screen.getByAltText("Second photo").closest("[hidden]")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("2 / 2");
    fireEvent.click(prev);

    const slide = screen.getByAltText("First photo").closest("button");
    expect(slide).not.toBeNull();
    fireEvent.click(slide!);
    expect(onImageClick).toHaveBeenCalledWith(0);

    expect(screen.getByTestId("carousel-counter")).toHaveTextContent("01 / 02");
    expect(screen.getByRole("button", { name: STRINGS.id.carousel_zoom_in })).toBeInTheDocument();
    expect(container.innerHTML).not.toContain("#111613");
    expect(container.innerHTML).not.toContain("#C4B393");
  });

  it("switches slides on horizontal pointer swipe without altering button controls", () => {
    setLocale("en");
    const { container } = renderWithProviders(
      <FadeCarousel images={images} />,
    );
    const carousel = container.firstElementChild as HTMLElement;
    expect(screen.getByTestId("carousel-counter")).toHaveTextContent("01 / 02");
    fireEvent.pointerDown(carousel, { clientX: 240 });
    fireEvent.pointerUp(carousel, { clientX: 160 });
    expect(screen.getByTestId("carousel-counter")).toHaveTextContent("02 / 02");
  });

  it("localizes all lightbox controls and removes raw colours", () => {
    setLocale("id");
    const onClose = vi.fn();
    const { container } = renderWithProviders(<ImageLightboxModal images={images} onClose={onClose} />);

    expect(screen.getByRole("dialog")).toHaveAccessibleName(STRINGS.id.carousel_lightbox);
    for (const key of [
      "carousel_previous", "carousel_next", "carousel_zoom_in", "carousel_close",
    ] as const) {
      expect(screen.getByRole("button", { name: STRINGS.id[key] })).toBeInTheDocument();
    }
    for (const button of screen.getAllByRole("button")) {
      if (button.getAttribute("aria-label")) {
        // Focus ring is either an inline utility or the shared
        // .tnl-carousel-control:focus-visible rule in media-carousel.css.
        expect(
          button.className.includes("focus-visible:outline") ||
            button.className.includes("tnl-carousel-control"),
        ).toBe(true);
      }
    }
    expect(container.innerHTML).not.toContain("#C4B393");
  });

  it("closes on Escape key and returns focus to the invoking trigger", () => {
    setLocale("en");
    function LightboxHost() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Open gallery image</button>
          <ImageLightboxModal images={images} isOpen={open} onClose={() => setOpen(false)} />
        </>
      );
    }
    renderWithProviders(<LightboxHost />);
    const trigger = screen.getByRole("button", { name: "Open gallery image" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
