import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import ContactPage from "@/pages/ContactPage";
import { createTestQueryClient, renderWithProviders } from "./test-utils";
import * as api from "@/lib/api/api";
import { useLocale } from "@/lib/i18n/i18n";

function LocaleSwitcher() {
  const { setLocale } = useLocale();
  return <button onClick={() => setLocale("id")}>Switch to Indonesian</button>;
}

vi.mock("@/lib/api/hooks", async (original) => ({
  ...await original<typeof import("@/lib/api/hooks")>(),
  usePage: vi.fn(() => ({ data: { blocks: [
    { id: "intro", type: "inner_hero", props: {}, hidden: false },
    { id: "panel", type: "contact_panel", props: {}, hidden: false },
    { id: "form", type: "contact_form", props: {}, hidden: false },
    { id: "map", type: "map", props: {}, hidden: false },
  ] }, isLoading: false })),
}));

describe("ContactPage Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it("renders a compact contact introduction without a duplicate information strip", () => {
    renderWithProviders(<ContactPage />, { route: "/contact" });

    expect(screen.getByText(/RUANG B-301 · SURABAYA|ROOM B-301 · SURABAYA/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: /Hubungi Kami|Contact the Lab/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Building B, Room B-301|Gedung B, Ruang B-301/i).length).toBeGreaterThan(0);
    expect(screen.queryByTestId("contact-quick-info-strip")).not.toBeInTheDocument();
    expect(screen.queryByText(/1.2 hari|1.2 business days/i)).not.toBeInTheDocument();
  });

  it("renders laboratory address card with coordinates and copy address button", async () => {
    renderWithProviders(<ContactPage />, { route: "/contact" });

    expect(screen.getByTestId("contact-address-card")).toBeInTheDocument();
    expect(screen.getByText("-7.2849799, 112.7958691")).toBeInTheDocument();

    const copyBtn = screen.getByTestId("copy-address-button");
    expect(copyBtn).toBeInTheDocument();

    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringMatching(/Building B, Room B-301|Gedung B, Ruang B-301/i)
      );
      expect(copyBtn).toHaveTextContent(/Address Copied!|Alamat Tersalin!/i);
    });
  });

  it("renders official channels and copies email", async () => {
    renderWithProviders(<ContactPage />, { route: "/contact" });

    expect(screen.getByTestId("contact-channels-card")).toBeInTheDocument();
    expect(screen.getByTestId("official-email-link")).toHaveAttribute("href", "mailto:telconnetlab@gmail.com");
    expect(screen.getByTestId("official-instagram-link")).toHaveAttribute("href", expect.stringContaining("instagram.com"));

    const copyEmailBtn = screen.getByTestId("copy-email-button");
    fireEvent.click(copyEmailBtn);
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith("telconnetlab@gmail.com");
      expect(copyEmailBtn).toHaveTextContent(/^(Copied|Tersalin)$/i);
    });
  });

  it("clicking quick topic pills populates the subject field", async () => {
    renderWithProviders(<ContactPage />, { route: "/contact" });

    const subjectInput = (await screen.findByTestId("contact-subject-input")) as HTMLInputElement;
    expect(subjectInput.value).toBe("");

    const researchPill = screen.getByTestId("topic-pill-research");
    fireEvent.click(researchPill);
    expect(subjectInput.value).toMatch(/Kolaborasi Riset|Research Collaboration/i);

    const trainingPill = screen.getByTestId("topic-pill-training");
    fireEvent.click(trainingPill);
    expect(subjectInput.value).toMatch(/Pelatihan & Sertifikasi|Training & Certification/i);
  });

  it("validates required fields including PDP consent", async () => {
    renderWithProviders(<ContactPage />, { route: "/contact" });

    const submitBtn = await screen.findByTestId("contact-submit-button");
    fireEvent.click(submitBtn);

    expect(await screen.findByTestId("contact-name-error")).toBeInTheDocument();
    expect(screen.getByTestId("contact-email-error")).toBeInTheDocument();
    expect(screen.getByTestId("contact-subject-error")).toBeInTheDocument();
    expect(screen.getByTestId("contact-message-error")).toBeInTheDocument();
    expect(screen.getByTestId("contact-consent-error")).toBeInTheDocument();
  });

  it("submits message successfully when form is filled and consent is checked", async () => {
    window.localStorage.setItem("tnl-locale", "en");
    const apiPostSpy = vi.spyOn(api, "apiPost").mockResolvedValue({
      ok: true,
      message: "Thank you — your message has been received.",
    });

    renderWithProviders(<ContactPage />, { route: "/contact" });

    fireEvent.change(await screen.findByTestId("contact-name-input"), { target: { value: "Ahmad Dahlan" } });
    fireEvent.change(screen.getByTestId("contact-email-input"), { target: { value: "ahmad@example.com" } });
    fireEvent.change(screen.getByTestId("contact-subject-input"), { target: { value: "Inquiry on 5G lab facilities" } });
    fireEvent.change(screen.getByTestId("contact-message-input"), { target: { value: "We would like to visit the lab next month." } });
    fireEvent.click(screen.getByTestId("contact-pdp-consent-checkbox"));

    fireEvent.click(screen.getByTestId("contact-submit-button"));

    await waitFor(() => {
      expect(apiPostSpy).toHaveBeenCalledWith("/contact", {
        name: "Ahmad Dahlan",
        email: "ahmad@example.com",
        subject: "Inquiry on 5G lab facilities",
        message: "We would like to visit the lab next month.",
        company_website: "",
        consent: true,
        consent_locale: "en",
        consent_notice_version: "contact-page-v1",
      });
    });

    expect(await screen.findByTestId("contact-form-success")).toBeInTheDocument();
    expect(screen.getByTestId("send-another-message-button")).toBeInTheDocument();

    // Resetting form returns to empty form
    fireEvent.click(screen.getByTestId("send-another-message-button"));
    expect(screen.getByTestId("contact-form")).toBeInTheDocument();
  });

  it("replaces the stale seeded CMS campus search with the exact B301 lab pin", () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["public", "settings"], {
      contact: { maps_url: "https://www.google.com/maps/search/?api=1&query=Gedung+B+Teknik+Elektro+ITS+Surabaya" },
    });
    renderWithProviders(<ContactPage />, { route: "/contact", queryClient });

    expect(screen.getByTestId("map-open-google-maps")).toHaveAttribute("href", expect.stringContaining("/maps/place/B301+Laboratorium+Jaringan+Telekomunikasi/"));
    const embed = new URL(screen.getByTestId("google-maps-iframe").getAttribute("src")!);
    const directions = new URL(screen.getByTestId("map-get-directions").getAttribute("href")!);
    expect(embed.searchParams.get("q")).toBe("-7.2849799,112.7958691");
    expect(directions.searchParams.get("destination")).toBe("-7.2849799,112.7958691");
  });

  it("respects a future CMS place override across all map actions, not its camera center", () => {
    const queryClient = createTestQueryClient();
    const mapsUrl = "https://www.google.com/maps/place/New+Lab/@-7.1,112.1,19z/data=!3d-7.285123!4d112.796456";
    queryClient.setQueryData(["public", "settings"], { contact: { maps_url: mapsUrl } });
    renderWithProviders(<ContactPage />, { route: "/contact", queryClient });

    expect(screen.getByTestId("map-open-google-maps")).toHaveAttribute("href", mapsUrl);
    const embed = new URL(screen.getByTestId("google-maps-iframe").getAttribute("src")!);
    const directions = new URL(screen.getByTestId("map-get-directions").getAttribute("href")!);
    expect(embed.searchParams.get("q")).toBe("-7.285123,112.796456");
    expect(directions.searchParams.get("destination")).toBe("-7.285123,112.796456");
    expect(screen.getByText("-7.285123, 112.796456")).toBeInTheDocument();
  });

  it("does not use decorative pulsing status dots on contact surfaces", async () => {
    const { container } = renderWithProviders(<ContactPage />, { route: "/contact" });
    await screen.findByTestId("contact-form");
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(0);
  });

  it("keeps contact metadata labels at least 12px", async () => {
    const { container } = renderWithProviders(<ContactPage />, { route: "/contact" });
    await screen.findByTestId("contact-form");
    const tiny = Array.from(container.querySelectorAll<HTMLElement>("[class]")).filter((el) =>
      (el.getAttribute("class") ?? "").includes("text-[11px]"),
    );
    expect(tiny).toHaveLength(0);
  });

  it("renders the exact B301 lab pin in the map and both map actions", () => {
    renderWithProviders(<ContactPage />, { route: "/contact" });

    const exactLabUrl = "https://www.google.com/maps/place/B301+Laboratorium+Jaringan+Telekomunikasi/@-7.284889,112.7957677,20.25z/data=!4m6!3m5!1s0x2dd7fa6d2673efe5:0xc868a50c14fc032a!8m2!3d-7.2849799!4d112.7958691!16s%2Fg%2F11fyzdl2s7?entry=ttu&g_ep=EgoyMDI2MTExOC4xIKXMDSoASAFQAw%3D%3D";
    expect(screen.getByTestId("contact-map-section")).toBeInTheDocument();
    expect(screen.getByTestId("map-open-google-maps")).toHaveAttribute("href", exactLabUrl);
    const directions = new URL(screen.getByTestId("map-get-directions").getAttribute("href")!);
    expect(directions.pathname).toBe("/maps/dir/");
    expect(directions.searchParams.get("api")).toBe("1");
    expect(directions.searchParams.get("destination")).toBe("-7.2849799,112.7958691");

    const iframe = screen.getByTestId("google-maps-iframe");
    const embed = new URL(iframe.getAttribute("src")!);
    expect(embed.searchParams.get("q")).toBe("-7.2849799,112.7958691");
    expect(embed.searchParams.get("output")).toBe("embed");
    expect(embed.searchParams.get("z")).toBe("20");
    expect(iframe).toBeInTheDocument();
    expect(iframe).toHaveAttribute("title", "Lokasi Laboratorium Jaringan Telekomunikasi ITS - Gedung B Ruang B-301");
    expect(iframe).toHaveAttribute("loading", "lazy");
    expect(iframe).toHaveAttribute("referrerPolicy", "no-referrer-when-downgrade");
  });
  it("announces a failed request, retains input, and prevents duplicate submissions", async () => {
    let reject!: (reason: Error) => void;
    const request = new Promise((_, fail) => { reject = fail; });
    const post = vi.spyOn(api, "apiPost").mockReturnValue(request as never);
    renderWithProviders(<ContactPage />, { route: "/contact" });
    await screen.findByTestId("contact-form");
    for (const [id, value] of [["name", "Test visitor"], ["email", "visitor@example.test"], ["subject", "Research visit"], ["message", "May we arrange a laboratory visit?"]]) {
      fireEvent.change(screen.getByTestId(`contact-${id}-input`), { target: { value } });
    }
    fireEvent.click(screen.getByTestId("contact-pdp-consent-checkbox"));
    fireEvent.submit(screen.getByTestId("contact-form"));
    fireEvent.submit(screen.getByTestId("contact-form"));
    expect(post).toHaveBeenCalledOnce();
    reject(new Error("Unavailable"));
    const summary = await screen.findByTestId("contact-error-summary");
    await waitFor(() => expect(summary).toHaveFocus());
    expect(screen.getByTestId("contact-message-input")).toHaveValue("May we arrange a laboratory visit?");
    expect(screen.getByTestId("contact-submit-button")).toBeEnabled();
  });

  it("requires acceptance again when the displayed consent language changes", async () => {
    window.localStorage.setItem("tnl-locale", "en");
    renderWithProviders(<><LocaleSwitcher /><ContactPage /></>, { route: "/contact" });
    const consent = await screen.findByTestId("contact-pdp-consent-checkbox");
    expect(consent).toBeRequired();
    fireEvent.click(consent);
    expect(consent).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Switch to Indonesian" }));
    expect(consent).not.toBeChecked();
  });

});
