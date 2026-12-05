import { useState } from "react";
import { useLocale } from "@/lib/i18n/i18n";
import { describe, expect, it, vi, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RegistrationDialog } from "@/components/site/RegistrationDialog";
import { getRegistrationState } from "@/components/site/RegistrationForm";
import { renderWithProviders } from "./test-utils";

const event = {
  id: "ev-1",
  title: "Open House",
  title_id: "Open House",
  type: "event",
  description: "",
  description_id: "",
  status: "published",
  poster_urls: [],
  documentation: [],
  capacity: 10,
  price: 0,
  modules: [],
  contacts: [],
  form_fields: [
    { id: "f1", label: "Nama Lengkap", type: "text", required: true, options: [] },
    { id: "f2", label: "Email", type: "email", required: true, options: [] },
  ],
  needs_review: false,
  issues: [],
  created_at: "",
  updated_at: "",
  version: 1,
} as any;

afterEach(() => {
  vi.unstubAllGlobals();
});

function ConsentChangeHarness() {
  const [revision, setRevision] = useState("a".repeat(64));
  const { setLocale } = useLocale();
  const policy = { revision, notice: {
    en: { label: "English notice", detail: "English scope" },
    id: { label: "Persetujuan Indonesia", detail: "Cakupan Indonesia" },
  } };
  return <><button onClick={() => setRevision("b".repeat(64))}>Change revision</button><button onClick={() => setLocale("en")}>Change consent language</button><RegistrationDialog event={{ ...event, registration_policy: policy }} onClose={vi.fn()} /></>;
}

describe("RegistrationDialog accessibility", () => {
  it("temporarily disables registration when the current policy cannot be loaded", () => {
    const unavailable = { ...event, registration_state: "open", registration_unavailable: true };
    expect(getRegistrationState(unavailable)).toEqual({ full: false, closed: true, waitlist: false });
    localStorage.setItem("tnl-locale", "en");
    renderWithProviders(<RegistrationDialog event={unavailable} onClose={vi.fn()} />);
    expect(screen.getByText("Please try again shortly.")).toBeInTheDocument();
    expect(screen.queryByTestId("registration-consent-checkbox")).not.toBeInTheDocument();
  });

  it("withdraws the checked agreement when its revision or language changes", () => {
    localStorage.setItem("tnl-locale", "id");
    renderWithProviders(<ConsentChangeHarness />);
    fireEvent.click(screen.getByTestId("registration-consent-checkbox"));
    expect(screen.getByTestId("registration-consent-checkbox")).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Change revision" }));
    expect(screen.getByTestId("registration-consent-checkbox")).not.toBeChecked();
    fireEvent.click(screen.getByTestId("registration-consent-checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Change consent language" }));
    expect(screen.getByTestId("registration-consent-checkbox")).not.toBeChecked();
  });


  it("displays and submits the same policy revision and locale", async () => {
    localStorage.setItem("tnl-locale", "id");
    const fetchMock = vi.fn(async (_input: unknown, _init?: RequestInit) => ({ ok: true, json: async () => ({ ok: true, status: "accepted", id: "consent-bound" }) }));
    vi.stubGlobal("fetch", fetchMock);
    const policy = { revision: "a".repeat(64), notice: {
      en: { label: "Reviewed English consent", detail: "English scope" },
      id: { label: "Persetujuan revisi tertentu", detail: "Cakupan revisi tertentu" },
    } };
    renderWithProviders(<RegistrationDialog event={{ ...event, registration_policy: policy }} onClose={vi.fn()} />);
    expect(screen.getByText(policy.notice.id.label)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Baca revisi kebijakan yang disetujui" })).toHaveAttribute("href", `/privacy?revision=${policy.revision}`);
    fireEvent.submit(screen.getByTestId("registration-form"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = fetchMock.mock.calls.find(call => call[0] === "/api/registrations/ev-1")?.[1]?.body as FormData;
    expect(body.get("consent_policy_revision")).toBe(policy.revision);
    expect(body.get("consent_locale")).toBe("id");
  });

  it.each(["en", "id"] as const)("localizes a changed-policy rejection in %s", async locale => {
    localStorage.setItem("tnl-locale", locale);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 409, json: async () => ({ detail: { code: "consent_policy_changed", message: "Server fallback" } }) })));
    renderWithProviders(<RegistrationDialog event={event} onClose={vi.fn()} />);
    fireEvent.submit(screen.getByTestId("registration-form"));
    const errors = await screen.findByTestId("registration-errors");
    expect(errors).toHaveTextContent(locale === "id" ? "Muat ulang dan tinjau kembali" : "Reload and review");
    expect(errors).not.toHaveTextContent("Server fallback");
  });

  it("restores the opener when React unmounts the dialog", () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Open registration";
    document.body.append(trigger);
    trigger.focus();
    try {
      const { unmount } = renderWithProviders(<RegistrationDialog event={event} onClose={vi.fn()} />);
      expect(screen.getByRole("heading", { name: "Open House", level: 1 })).toHaveFocus();
      unmount();
      expect(trigger).toHaveFocus();
    } finally {
      trigger.remove();
    }
  });

  it.each([
    ["open", false, { full: false, closed: false, waitlist: false }],
    ["full", true, { full: true, closed: false, waitlist: true }],
    ["full", false, { full: true, closed: true, waitlist: false }],
    ["not_yet_open", true, { full: false, closed: true, waitlist: false }],
    ["closed_manual", true, { full: false, closed: true, waitlist: false }],
    ["closed_deadline", true, { full: false, closed: true, waitlist: false }],
    ["closed_event", true, { full: false, closed: true, waitlist: false }],
  ] as const)("uses canonical %s over conflicting legacy flags", (registration_state, waitlist_open, expected) => {
    expect(getRegistrationState({ registration_state, waitlist_open, reg_status: "past", closed_reason: "past", is_full: true, registration_closed: true })).toEqual(expected);
  });

  it.each(["en", "id"] as const)("explains upcoming registration in the direct form in %s", locale => {
    localStorage.setItem("tnl-locale", locale);
    renderWithProviders(<RegistrationDialog event={{ ...event, registration_state: "not_yet_open", reg_open_date: "2026-12-02" }} onClose={vi.fn()} />);
    expect(screen.getByTestId("registration-closed-dialog")).toHaveTextContent(locale === "id"
      ? "Pendaftaran dibuka pada 2 Desember 2026." : "Registration opens on 2 December 2026.");
    expect(screen.queryByTestId("registration-submit-button")).not.toBeInTheDocument();
  });

  it("keeps an allowed waitlist open despite the full-event closed flag", () => {
    expect(getRegistrationState({ is_full: true, reg_status: "full", closed_reason: "full", registration_closed: true, waitlist_open: true } as any))
      .toEqual({ full: true, closed: false, waitlist: true });
    expect(getRegistrationState({ is_full: true, reg_status: "full", closed_reason: "deadline", waitlist_open: true, is_deadline_passed: true } as any))
      .toEqual({ full: true, closed: true, waitlist: false });
  });

  it("marks per-field validity, links field errors, and uses danger tokens", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      json: async () => ({ detail: { missing: ["Nama Lengkap"], errors: [] } }),
    })));
    renderWithProviders(<RegistrationDialog event={event} onClose={vi.fn()} />);
    fireEvent.click(screen.getByTestId("registration-submit-button"));

    await waitFor(() => expect(screen.getByTestId("registration-errors")).toBeInTheDocument());
    const name = screen.getByTestId("registration-field-f_nama-lengkap");
    expect(name).toHaveAttribute("aria-invalid", "true");
    // Error rendering and the passive focus effect are separate React phases.
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAttribute("aria-describedby", "reg-f_nama-lengkap-error");
    const fieldError = document.getElementById("reg-f_nama-lengkap-error");
    expect(fieldError).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("registration-field-f_email")).toHaveAttribute("aria-invalid", "false");

    expect(screen.getByTestId("registration-errors").getAttribute("style")).toContain("var(--tnl-danger)");
    const label = screen.getByText("Nama Lengkap");
    const asterisk = label.querySelector("span") as HTMLElement;
    expect(asterisk.getAttribute("style")).toContain("var(--tnl-danger)");
  });

  it("renders no raw error colours", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      json: async () => ({ detail: "Registration failed" }),
    })));
    const { container } = render(<RegistrationDialog event={event} onClose={vi.fn()} />);
    fireEvent.click(screen.getByTestId("registration-submit-button"));
    await waitFor(() => expect(screen.getByTestId("registration-errors")).toBeInTheDocument());
    expect(container.innerHTML).not.toContain("#b91c1c");
    await waitFor(() => expect(screen.getByTestId("registration-errors")).toHaveFocus());
  });

  it("does not show an unrelated fallback form when an event has no configured fields", () => {
    renderWithProviders(<RegistrationDialog event={{ ...event, form_fields: [] }} onClose={vi.fn()} />);
    expect(screen.getByTestId("registration-form-unavailable")).toHaveAttribute("role", "status");
    expect(screen.queryByTestId("registration-submit-button")).not.toBeInTheDocument();
  });

  it("submits a full event and shows the waitlist response without exposing a WhatsApp URL", async () => {
    localStorage.setItem("tnl-locale", "en");
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        id: "registration-1",
        status: "waitlisted",
        message: "The event is full. Your registration is on the waitlist.",
        whatsapp_group_url: "https://chat.whatsapp.com/private-invite",
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const fullEvent = { ...event, is_full: true, reg_status: "full", closed_reason: "full", waitlist_open: true };
    renderWithProviders(<RegistrationDialog event={fullEvent} onClose={vi.fn()} />);

    expect(screen.getByTestId("registration-form")).toBeInTheDocument();
    fireEvent.submit(screen.getByTestId("registration-form"));

    expect(await screen.findByTestId("registration-success")).toHaveAttribute("role", "status");
    expect(screen.getByText("Added to the waiting list")).toBeInTheDocument();
    expect(screen.getByText("The event is full. Your registration is on the waitlist.")).toBeInTheDocument();
    expect(screen.queryByTestId("registration-wa-group-card")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/registrations/ev-1", expect.objectContaining({ method: "POST", cache: "no-store" }));
  });

  it("preserves WhatsApp instructions for accepted registrations only", async () => {
    localStorage.setItem("tnl-locale", "en");
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        id: "registration-2",
        status: "accepted",
        message: "Registration received.",
        whatsapp_group_url: "https://chat.whatsapp.com/accepted-invite",
      }),
    })));
    renderWithProviders(<RegistrationDialog event={event} onClose={vi.fn()} />);
    fireEvent.submit(screen.getByTestId("registration-form"));

    expect(await screen.findByTestId("registration-wa-group-card")).toBeInTheDocument();
    expect(screen.getByTestId("registration-wa-group-join-button")).toHaveAttribute("href", "https://chat.whatsapp.com/accepted-invite");
  });

  it("uses native modal behavior, closes on Escape, and restores body scrolling", () => {
    const onClose = vi.fn();
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const { unmount } = render(<RegistrationDialog event={event} onClose={onClose} />);

    const dialog = screen.getByTestId("registration-dialog");
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog).toHaveAttribute("open");
    expect(dialog).not.toHaveAttribute("role");
    expect(dialog).not.toHaveAttribute("aria-modal");
    expect(document.body.style.overflow).toBe("");
    expect(dialog).toHaveAttribute("data-lenis-prevent");
    expect(screen.getByTestId("registration-dialog-scroll")).toHaveAttribute("data-lenis-prevent");

    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(onClose).toHaveBeenCalled();

    unmount();
    expect(document.body.style.overflow).toBe("");
    opener.remove();
  });

  it("closes on Escape keydown and restores focus to invoking trigger when closed via open prop", () => {
    function ControlledHost() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Trigger registration</button>
          <RegistrationDialog event={event} open={open} onClose={() => setOpen(false)} />
        </>
      );
    }
    renderWithProviders(<ControlledHost />);
    const trigger = screen.getByRole("button", { name: "Trigger registration" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByTestId("registration-dialog");
    expect(dialog).toHaveAttribute("open");
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
