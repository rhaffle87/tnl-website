import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SiteFooter, SiteHeader } from "@/components/site/Chrome";
import { useSettings } from "@/lib/api/hooks";
import { renderWithProviders } from "./test-utils";

vi.mock("@/lib/api/hooks", () => ({
  useSettings: vi.fn(() => ({ data: undefined })),
  useEvents: vi.fn(() => ({ data: [] })),
}));

const dialogPrototype = HTMLDialogElement.prototype;
const dialogMethods = {
  showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); },
  close(this: HTMLDialogElement) { this.removeAttribute("open"); },
};
const nativeDescriptors = Object.getOwnPropertyDescriptors(dialogPrototype);

beforeEach(() => {
  vi.mocked(useSettings).mockReturnValue({ data: undefined } as ReturnType<typeof useSettings>);
  localStorage.setItem("tnl-locale", "en");
  vi.stubGlobal("innerWidth", 1279);
  const baseMatchMedia = window.matchMedia;
  vi.stubGlobal("matchMedia", (query: string) => {
    const base = typeof baseMatchMedia === "function" ? baseMatchMedia(query) : null;
    if (query === "(min-width: 80rem)") {
      return {
        ...(base ?? {}),
        matches: window.innerWidth >= 1280,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => false),
      };
    }
    return base ?? {
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    };
  });
  // jsdom does not implement the browser top layer.
  for (const [name, value] of Object.entries(dialogMethods)) {
    Object.defineProperty(dialogPrototype, name, { configurable: true, value });
  }
});

afterEach(() => {
  cleanup();
  for (const name of Object.keys(dialogMethods)) {
    const descriptor = nativeDescriptors[name];
    if (descriptor) Object.defineProperty(dialogPrototype, name, descriptor);
    else Reflect.deleteProperty(dialogPrototype, name);
  }
  vi.unstubAllGlobals();
  document.body.style.removeProperty("overflow");
});

describe("Signal Editorial chrome", () => {
  it("opens a modal navigation index with contained focus and restores the page on Escape", async () => {
    document.body.style.overflow = "clip";
    const { container } = renderWithProviders(<><SiteHeader /><main><button>Background action</button></main></>);
    const trigger = screen.getByTestId("mobile-menu-button");
    await userEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog).toHaveAttribute("open");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(container).toHaveAttribute("inert");
    expect(document.body.style.overflow).toBe("hidden");
    const close = within(dialog).getByRole("button", { name: "Close" });
    expect(close).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(within(dialog).getByTestId("mobile-join-us-button")).toHaveFocus();
    await userEvent.tab();
    expect(close).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(container).not.toHaveAttribute("inert");
    expect(document.body.style.overflow).toBe("clip");
    expect(trigger).toHaveFocus();
  });

  it("closes at 1280px and moves focus to the visible masthead", async () => {
    document.body.style.setProperty("overflow", "clip", "important");
    const { container } = renderWithProviders(<SiteHeader />, { route: "/news" });
    const preexistingInert = document.body.appendChild(document.createElement("div"));
    preexistingInert.setAttribute("inert", "");
    try {
      const trigger = screen.getByTestId("mobile-menu-button");
      await userEvent.click(trigger);
      fireEvent(window, new Event("resize"));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      vi.stubGlobal("innerWidth", 1280);
      fireEvent(window, new Event("resize"));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(container).not.toHaveAttribute("inert");
      expect(preexistingInert).toHaveAttribute("inert");
      expect(document.body.style.overflow).toBe("clip");
      expect(document.body.style.getPropertyPriority("overflow")).toBe("important");
      expect(screen.getByTestId("header-logo-link")).toHaveFocus();
      expect(screen.getByTestId("nav-news-link")).toHaveAttribute("aria-current", "page");
    } finally {
      preexistingInert.remove();
    }
  });

  it("closes from the Close button and restores trigger focus", async () => {
    renderWithProviders(<SiteHeader />);
    const trigger = screen.getByTestId("mobile-menu-button");
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("keeps the activity deep links and updates current-page state when navigating", async () => {
    renderWithProviders(<SiteHeader />, { route: "/activity?tab=training" });
    await userEvent.click(screen.getByTestId("mobile-menu-button"));
    const activity = screen.getByRole("group", { name: "Activity" });
    expect(within(activity).getByTestId("mobile-nav-training-link")).toHaveAttribute("aria-current", "page");
    expect(within(activity).getByTestId("mobile-nav-training-link")).toHaveTextContent(/^(Training|Pelatihan)$/);
    expect(screen.getByTestId("mobile-nav-activity-link")).toHaveAttribute("aria-current", "location");
    expect(within(activity).getByTestId("mobile-nav-rd-link")).toHaveAttribute("href", "/activity?tab=rd");
    await userEvent.click(screen.getByTestId("mobile-nav-rd-link"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("nav-rd-link")).toHaveAttribute("aria-current", "page");
  });

  it("marks the default research tab current on a bare activity route", async () => {
    renderWithProviders(<SiteHeader />, { route: "/activity" });
    await userEvent.click(screen.getByTestId("mobile-menu-button"));
    const activity = screen.getByRole("group", { name: "Activity" });
    expect(within(activity).getByTestId("mobile-nav-rd-link")).toHaveAttribute("aria-current", "page");
    expect(within(activity).getByTestId("mobile-nav-training-link")).not.toHaveAttribute("aria-current");
  });

  it("displays the CMS identity and switches its bilingual title", async () => {
    vi.mocked(useSettings).mockReturnValue({
      data: { site_title: "Signal Research Studio", site_title_id: "Studio Riset Sinyal", short_name: "SRS" },
    } as ReturnType<typeof useSettings>);
    renderWithProviders(<SiteHeader />);
    const brand = screen.getByTestId("header-logo-link");
    expect(brand).toHaveTextContent("Signal Research Studio");
    expect(brand).toHaveAccessibleName("Signal Research StudioElectrical Engineering · ITS");
    expect(brand.querySelector(".signal-brand-title-compact")).toHaveTextContent("SRS · ITS");
    expect(brand.querySelector(".signal-brand-title-compact")).toHaveAttribute("aria-hidden", "true");
    await userEvent.click(screen.getByTestId("language-toggle-button"));
    expect(brand).toHaveTextContent("Studio Riset Sinyal");
    expect(brand).toHaveAccessibleName("Studio Riset SinyalDepartemen Teknik Elektro · ITS");
  });

  it("preserves a CMS short name that already includes the institution", () => {
    vi.mocked(useSettings).mockReturnValue({ data: { short_name: "TNL ITS" } } as ReturnType<typeof useSettings>);
    renderWithProviders(<SiteHeader />);
    expect(screen.getByTestId("header-logo-link").querySelector(".signal-brand-title-compact")).toHaveTextContent(/^TNL ITS$/);
  });

  it("keeps the full fallback brand accessible alongside its compact mobile label", async () => {
    renderWithProviders(<SiteHeader />);
    const brand = screen.getByTestId("header-logo-link");
    expect(brand).toHaveAccessibleName("Telecommunication Network LaboratoryElectrical Engineering · ITS");
    expect(brand.querySelector(".signal-brand-title-full")).toHaveTextContent("Telecommunication Network Laboratory");
    expect(brand.querySelector(".signal-brand-title-compact")).toHaveTextContent("TNL · ITS");
    await userEvent.click(screen.getByTestId("language-toggle-button"));
    expect(brand).toHaveAccessibleName("Laboratorium Jaringan TelekomunikasiDepartemen Teknik Elektro · ITS");
  });

  it("uses and persists the shared theme preference used by the CMS", async () => {
    localStorage.setItem("tnl-theme", "dark");
    renderWithProviders(<SiteHeader />);

    const toggle = screen.getByTestId("theme-toggle-button");
    expect(toggle).toHaveAttribute("aria-label", "Light mode");
    expect(document.documentElement).toHaveClass("dark");

    await userEvent.click(toggle);
    expect(localStorage.getItem("tnl-theme")).toBe("light");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(toggle).toHaveAttribute("aria-label", "Dark mode");
  });

  it("links the footer row to the main sections and certificate verification", () => {
    renderWithProviders(<SiteFooter />);
    const nav = within(screen.getByRole("navigation", { name: "Explore" }));
    expect(nav.getByRole("link", { name: "Member" })).toHaveAttribute("href", "/member");
    expect(nav.getByRole("link", { name: "Activity" })).toHaveAttribute("href", "/activity");
    expect(nav.getByRole("link", { name: "News" })).toHaveAttribute("href", "/news");
    expect(nav.getByRole("link", { name: "Publications" })).toHaveAttribute("href", "/publications");
    expect(nav.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
    expect(nav.getByRole("link", { name: "Verify Certificate" })).toHaveAttribute("href", "/verify");
  });

  it("does not embed a collaboration CTA section inside the footer", () => {
    const { container } = renderWithProviders(<SiteFooter />, { route: "/" });
    expect(container.querySelector("[data-testid='footer-collaboration']")).toBeNull();
    expect(container.querySelector("[data-testid='footer-collab-cta-button']")).toBeNull();
    expect(screen.queryByRole("heading", { level: 2, name: /Interested in collaborating/i })).toBeNull();
  });

  it("reveals footer links immediately when reached by keyboard before an intersection", () => {
    const disconnect = vi.fn();
    vi.stubGlobal("IntersectionObserver", class {
      observe() {}
      unobserve() {}
      disconnect = disconnect;
    });
    const { unmount } = renderWithProviders(<SiteFooter />);
    const link = screen.getByTestId("footer-privacy-link");
    expect(link.closest("[data-reveal]")).not.toHaveAttribute("data-revealed", "true");
    fireEvent.focus(link);
    expect(link.closest("[data-reveal]")).toHaveAttribute("data-revealed", "true");
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it("keeps every footer block visible when observation cannot start", () => {
    vi.stubGlobal("IntersectionObserver", class {
      constructor() { throw new Error("Observer unavailable"); }
    });
    renderWithProviders(<SiteFooter />);
    const footer = screen.getByTestId("site-footer");
    expect(footer).toHaveAttribute("data-footer-revealed", "true");
    for (const block of footer.querySelectorAll("[data-reveal]")) {
      expect(block).toHaveAttribute("data-revealed", "true");
    }
  });

  it("retains clean single-heading footer markup without duplicating CTA blocks", () => {
    const { container } = renderWithProviders(<SiteFooter />, { route: "/" });
    expect(screen.getByTestId("site-footer")).toBeInTheDocument();
    expect(container.querySelector("[data-testid='footer-collaboration']")).toBeNull();
    expect(container.querySelector("[data-testid='section-collaboration-cta']")).toBeNull();
  });

  it("retains bilingual CMS identity and contact details in the footer", async () => {
    vi.mocked(useSettings).mockReturnValue({
      data: {
        site_title: "Signal Research Studio",
        site_title_id: "Studio Riset Sinyal",
        contact: { email: "desk@example.test", address: "Building C", address_id: "Gedung C", room: "C" },
        social: { instagram: "https://www.instagram.com/signal_studio/" },
      },
    } as ReturnType<typeof useSettings>);
    renderWithProviders(<><SiteHeader /><SiteFooter /></>);
    const footer = within(screen.getByTestId("site-footer"));
    expect(footer.getByTestId("footer-brand")).toHaveTextContent("Signal Research Studio");
    expect(footer.getByTestId("footer-address")).toHaveTextContent("Building C");
    expect(footer.getByTestId("footer-email-link")).toHaveAttribute("href", "mailto:desk@example.test");
    expect(footer.getByTestId("footer-instagram-link")).toHaveAttribute("href", "https://www.instagram.com/signal_studio/");
    await userEvent.click(screen.getByTestId("language-toggle-button"));
    expect(footer.getByTestId("footer-brand")).toHaveTextContent("Studio Riset Sinyal");
    expect(footer.getByTestId("footer-address")).toHaveTextContent("Gedung C");
  });

  it("keeps the footer to a contact CTA, one link row, and one utility strip", () => {
    renderWithProviders(<SiteFooter />, { route: "/" });
    const footer = screen.getByTestId("site-footer");
    const contact = footer.querySelector(".signal-footer-contact")!;
    const bar = footer.querySelector(".signal-footer-bar")!;
    const utility = footer.querySelector(".signal-footer-utility")!;
    expect(contact.querySelector("h2.signal-footer-heading")).not.toBeNull();
    expect(contact).toContainElement(screen.getByTestId("footer-email-link"));
    expect(Array.from(bar.children).map((child) => child.tagName)).toEqual(["NAV", "A"]);
    expect(bar).toContainElement(screen.getByTestId("footer-instagram-link"));
    expect(footer.querySelectorAll("h2")).toHaveLength(1);
    expect(footer.querySelectorAll("h3")).toHaveLength(0);
    expect(footer.querySelectorAll("nav")).toHaveLength(1);
    expect(utility).toContainElement(screen.getByTestId("footer-brand"));
  });

  it("gives every footer link the same hook in a single row of six", () => {
    renderWithProviders(<SiteFooter />, { route: "/" });
    const links = screen.getByTestId("site-footer").querySelectorAll("nav a");
    expect(links).toHaveLength(6);
    for (const link of Array.from(links)) expect(link).toHaveClass("signal-footer-link");
  });

  it("orders the utility strip as brand, institution, desk, legal pair, back to top", () => {
    renderWithProviders(<SiteFooter />, { route: "/" });
    const utility = screen.getByTestId("site-footer").querySelector(".signal-footer-utility")!;
    expect(Array.from(utility.children).map((child) => child.className.split(" ")[0])).toEqual([
      "signal-footer-home",
      "signal-footer-institution",
      "signal-footer-address",
      "signal-footer-legal",
      "signal-footer-top",
    ]);
    expect(within(utility as HTMLElement).getByTestId("footer-address")).toBeInTheDocument();
    expect(within(utility as HTMLElement).getAllByRole("link")).toHaveLength(3);
  });

  it("closes with a decorative flat TNL wordmark below the fine print", () => {
    renderWithProviders(<SiteFooter />, { route: "/" });
    const footer = screen.getByTestId("site-footer");
    const wordmark = footer.querySelector('[data-testid="footer-wordmark"]')!;
    expect(wordmark).toHaveAttribute("aria-hidden", "true");
    expect(wordmark).toHaveAttribute("data-reveal");
    expect(wordmark).toHaveTextContent("TNL");
    expect(wordmark.querySelectorAll(".signal-footer-letter")).toHaveLength(3);
    expect(footer.querySelector(".signal-footer-utility")!.compareDocumentPosition(wordmark) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const icon of Array.from(footer.querySelectorAll("nav a svg"))) {
      expect(icon).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("toggles the header scrolled appearance when the window scrolls past 24px", () => {
    Object.defineProperty(window, "scrollY", { value: 0, writable: true, configurable: true });
    renderWithProviders(<SiteHeader />);
    const header = screen.getByTestId("site-header");
    expect(header).not.toHaveAttribute("data-scrolled");

    Object.defineProperty(window, "scrollY", { value: 64, writable: true, configurable: true });
    fireEvent(window, new Event("scroll"));
    expect(header).toHaveAttribute("data-scrolled", "true");

    Object.defineProperty(window, "scrollY", { value: 0, writable: true, configurable: true });
    fireEvent(window, new Event("scroll"));
    expect(header).not.toHaveAttribute("data-scrolled");
  });

  it.each(["en", "id"] as const)("preserves all footer testids, links, and 3-letter TNL wordmark in %s", (lang) => {
    localStorage.setItem("tnl-locale", lang);
    renderWithProviders(<SiteFooter lang={lang} />, { route: "/" });
    const requiredIds = [
      "site-footer", "footer-wordmark", "footer-brand", "footer-email-link", "footer-address",
      "footer-member-link", "footer-activity-link", "footer-news-link",
      "footer-publications-link", "footer-contact-link", "footer-verify-link", "footer-institution-line",
      "footer-instagram-link", "footer-terms-link", "footer-privacy-link", "footer-back-to-top-button",
    ];
    for (const id of requiredIds) {
      expect(screen.getByTestId(id), id).toBeInTheDocument();
    }
    const letters = Array.from(screen.getByTestId("footer-wordmark").querySelectorAll(".signal-footer-letter"))
      .map((el) => el.textContent);
    expect(letters).toEqual(["T", "N", "L"]);
  });
});
