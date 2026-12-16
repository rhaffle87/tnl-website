import { afterEach, describe, it, expect, vi } from "vitest";
import { screen, fireEvent, waitFor, act } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import OpenHousePage from "@/pages/OpenHousePage";
import { VerifyPage } from "@/pages/UtilityPages";
import { renderWithProviders } from "./test-utils";
import * as api from "@/lib/api/api";

vi.mock("@/lib/api/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/hooks")>();
  return {
    ...actual,
    useEvent: vi.fn().mockReturnValue({
      data: {
        id: "open-house-event-1",
        title: "Open House TNL 2026",
        title_id: "Open House Lab TNL 2026",
        reg_status: "open",
        status: "published",
        registration_closed: false,
        waitlist_open: true,
        seats_left: 25,
        location: "Room B-301",
        start_date: "2026-11-28T09:00:00+07:00",
        gallery_images: [],
        form_fields: [
          { id: "name", label: "Nama Lengkap", type: "text", required: true, options: [] },
          { id: "nrp", label: "NRP (Nomor Registrasi Pokok)", type: "text", required: true, options: [] },
          { id: "batch", label: "Angkatan", type: "select", required: true, options: ["2024", "2025"] },
          { id: "motivation", label: "Mengapa kamu tertarik untuk ikut Open House TNL?", type: "textarea", required: true, options: [] },
          { id: "proof", label: "Bukti Follow Instagram @tnlab_its", type: "file", required: true, options: [] },
        ],
      },
      isLoading: false,
    }),
  };
});

afterEach(() => vi.unstubAllGlobals());

describe("OpenHouse & Certificate Verification", () => {
  it("OpenHousePage renders event-provided fields and requires consent", () => {
    renderWithProviders(<OpenHousePage />, { route: "/open-house" });

    // Verify Open House title is rendered
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Open House/i);

    // Verify form input fields
    const nameInput = screen.getByLabelText(/Nama Lengkap/i);
    expect(nameInput).toBeInTheDocument();

    const nrpInput = screen.getByLabelText(/NRP/i);
    expect(nrpInput).toBeInTheDocument();

    const consentCheckbox = screen.getByLabelText(/UU PDP|Persetujuan/i);
    expect(consentCheckbox).toBeInTheDocument();
  });

  it("VerifyPage renders search input and queries certificate status", async () => {
    vi.spyOn(api, "apiGet").mockResolvedValue({
      valid: true,
      code: "TNL-2026-TRA-ABCDEF",
      name: "Budi Santoso",
      event_title: "Cisco Packet Tracer Training",
      event_date: "2026-03-15",
      message: "This certificate is valid and officially issued.",
    });

    renderWithProviders(
      <Routes>
        <Route path="/verify" element={<VerifyPage />} />
        <Route path="/verify/:code" element={<VerifyPage />} />
      </Routes>,
      { route: "/verify" }
    );

    // Verify heading
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Verifikasi e-Sertifikat|Certificate Verification/i);

    // Find input and search button
    const input = screen.getByTestId("verify-input-code");
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "TNL-2026-TRA-ABCDEF" } });
    const searchBtn = screen.getByTestId("verify-submit-button");
    fireEvent.click(searchBtn);

    // Verify certificate details are displayed
    await waitFor(() => {
      expect(screen.getByText("Budi Santoso")).toBeInTheDocument();
      expect(screen.getByText(/TNL-2026-TRA-ABCDEF/i)).toBeInTheDocument();
    });
  });

  it("OpenHousePage renders WhatsApp invite card after registration when url returned", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        status: "accepted",
        message: "Registration received.",
        whatsapp_group_url: "https://chat.whatsapp.com/EXAMPLE_TEST_GROUP",
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<OpenHousePage />, { route: "/open-house" });

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), { target: { value: "Peserta Uji" } });
    fireEvent.change(screen.getByLabelText(/NRP/i), { target: { value: "5024201001" } });
    fireEvent.change(screen.getByLabelText(/Angkatan/i), { target: { value: "2025" } });
    fireEvent.change(screen.getByLabelText(/Mengapa kamu tertarik/i), {
      target: { value: "Tertarik belajar infrastruktur jaringan telekomunikasi dan cloud native." },
    });

    // Mock file input
    const file = new File(["dummy png"], "follow.png", { type: "image/png" });
    const fileInput = screen.getByLabelText(/Bukti Follow Instagram/i);
    Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
    fireEvent.change(fileInput, { target: { files: [file] } });

    // Ensure consent checkbox is checked
    const consent = screen.getByLabelText(/UU PDP|Persetujuan/i);
    fireEvent.click(consent);

    fireEvent.submit(fileInput.closest("form")!);

    // Verify WhatsApp card renders with join link and copy button
    const waCard = await screen.findByTestId("registration-wa-group-card");
    expect(waCard).toBeInTheDocument();

    const joinBtn = screen.getByTestId("registration-wa-group-join-button");
    expect(joinBtn).toHaveAttribute("href", "https://chat.whatsapp.com/EXAMPLE_TEST_GROUP");
    expect(joinBtn).toHaveAttribute("target", "_blank");
    expect(joinBtn).toHaveAttribute("rel", "noopener noreferrer");

    const copyBtn = screen.getByTestId("registration-wa-group-copy-button");
    expect(copyBtn).toBeInTheDocument();
    fireEvent.click(copyBtn);
    expect(fetchMock).toHaveBeenCalledWith("/api/registrations/open-house-event-1", expect.objectContaining({ method: "POST" }));
  });

  it("OpenHousePage does not render WhatsApp card if url is absent in response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, status: "accepted", message: "Registration received." }),
    })));

    renderWithProviders(<OpenHousePage />, { route: "/open-house" });

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), { target: { value: "Peserta Uji Dua" } });
    fireEvent.change(screen.getByLabelText(/NRP/i), { target: { value: "5024201002" } });
    fireEvent.change(screen.getByLabelText(/Angkatan/i), { target: { value: "2024" } });
    fireEvent.change(screen.getByLabelText(/Mengapa kamu tertarik/i), {
      target: { value: "Tertarik belajar switching dan routing praktikum laboratorium." },
    });

    const file = new File(["dummy png"], "follow.png", { type: "image/png" });
    const fileInput = screen.getByLabelText(/Bukti Follow Instagram/i);
    Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
    fireEvent.change(fileInput, { target: { files: [file] } });

    // Ensure consent checkbox is checked
    const consent = screen.getByLabelText(/UU PDP|Persetujuan/i);
    fireEvent.click(consent);

    fireEvent.submit(fileInput.closest("form")!);

    await screen.findByText(/Pendaftaran diterima/i);
    expect(screen.queryByTestId("registration-wa-group-card")).toBeNull();
  });
  it("retries a certificate service failure without declaring the certificate invalid", async () => {
    vi.restoreAllMocks();
    let verificationAttempts = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      if (String(input).includes("/api/verify/RETRY")) {
        verificationAttempts++;
        return Promise.resolve(verificationAttempts === 1
          ? { ok: false, status: 503, json: async () => ({ detail: "Unavailable" }) }
          : { ok: true, status: 200, json: async () => ({ valid: true, name: "Fixture owner", code: "RETRY", message: "Valid" }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderWithProviders(<Routes><Route path="/verify/:code" element={<VerifyPage />} /></Routes>, { route: "/verify/RETRY" });
    expect(await screen.findByTestId("verify-request-error")).toBeInTheDocument();
    expect(screen.queryByTestId("verify-invalid")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Try again|Coba lagi/ }));
    expect(await screen.findByText("Fixture owner")).toBeInTheDocument();
    expect(verificationAttempts).toBe(2);
  });

  it("ignores a delayed verification after navigating to another code", async () => {
    let resolveOld!: (data: unknown) => void;
    const old = new Promise(resolve => { resolveOld = resolve; });
    vi.spyOn(api, "apiGet").mockImplementation((path) => path === "/verify/OLD" ? old as never : Promise.resolve({ valid: true, name: "Current owner", message: "Valid" }) as never);
    const { useNavigate } = await import("react-router-dom");
    function Switch() { const navigate = useNavigate(); return <><button onClick={() => navigate("/verify/NEW")}>New code</button><VerifyPage /></>; }
    renderWithProviders(<Routes><Route path="/verify/:code" element={<Switch />} /></Routes>, { route: "/verify/OLD" });
    fireEvent.click(screen.getByRole("button", { name: "New code" }));
    expect(await screen.findByText("Current owner")).toBeInTheDocument();
    await act(async () => resolveOld({ valid: true, name: "Stale owner", message: "Valid" }));
    expect(screen.queryByText("Stale owner")).not.toBeInTheDocument();
    expect(screen.getByText("Current owner")).toBeInTheDocument();
  });

  it("localizes submitRegistrationRequest errors according to consent_locale", async () => {
    const missingMock = vi.fn(async () => ({
      ok: false,
      status: 422,
      json: async () => ({ detail: { missing: ["Nama Lengkap"] } }),
    }));
    vi.stubGlobal("fetch", missingMock);

    const fdId = new FormData();
    fdId.set("consent_locale", "id");
    await expect(api.submitRegistrationRequest("open-house-tnl", fdId)).rejects.toThrow("Nama Lengkap: Wajib diisi");

    const fdEn = new FormData();
    fdEn.set("consent_locale", "en");
    await expect(api.submitRegistrationRequest("open-house-tnl", fdEn)).rejects.toThrow("Nama Lengkap: This field is required");

    const failMock = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    vi.stubGlobal("fetch", failMock);
    await expect(api.submitRegistrationRequest("open-house-tnl", fdEn)).rejects.toThrow("Registration failed.");
    await expect(api.submitRegistrationRequest("open-house-tnl", fdId)).rejects.toThrow("Pendaftaran gagal.");
  });

  it("retains typed unsubmitted code on /verify when toggling locale", async () => {
    const { useLocale } = await import("@/lib/i18n/i18n");
    function LocaleVerify() {
      const { locale, setLocale } = useLocale();
      return (
        <>
          <button type="button" onClick={() => setLocale(locale === "id" ? "en" : "id")}>Toggle locale</button>
          <VerifyPage />
        </>
      );
    }
    renderWithProviders(<Routes><Route path="/verify" element={<LocaleVerify />} /></Routes>, { route: "/verify" });
    const input = screen.getByTestId("verify-input-code") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "TNL-UNSUBMITTED-99" } });
    fireEvent.click(screen.getByRole("button", { name: "Toggle locale" }));
    expect((screen.getByTestId("verify-input-code") as HTMLInputElement).value).toBe("TNL-UNSUBMITTED-99");
  });

});
