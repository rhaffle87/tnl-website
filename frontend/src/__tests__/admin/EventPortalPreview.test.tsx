import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { EventPortal } from "@/pages/EventPortal";
import { EventPortalPreview, eventForPreview } from "@/components/admin/EventPortalPreview";
import { LocaleContext, STRINGS } from "@/lib/i18n/i18n";
import { useSubmitRegistration } from "@/lib/api/hooks";

vi.mock("@/lib/api/hooks", () => ({ useSubmitRegistration: vi.fn(() => { throw Error("A preview must not mount a live registration mutation"); }) }));
const draft = { title: "Draft research event", title_id: "Acara riset draft", description: "Public programme", type: "recruitment",
    cover_image: "/event-poster.webp", hero_image: "/assets/events/portal-network.svg", modules: [{ title: "Research session", detail: "Meet the team" }],
    form_fields: [{ label: "Name", type: "text", required: true, options: [] }], registration_open: true };
function wrap(children: React.ReactNode) {
    return <MemoryRouter><LocaleContext.Provider value={{ locale: "en", setLocale: () => {}, t: key => STRINGS.en[key] }}>{children}</LocaleContext.Provider></MemoryRouter>;
}

describe("Isolated event portal preview", () => {
    it("whitelists public draft data and drops private invites and history", () => {
        const event = eventForPreview({
            ...draft,
            registration_deadline: "2026-12-01",
            registration_extended_deadline: "2026-12-20",
            registration_extended_note: "Extra window open.",
            registration_extended_note_id: "Perpanjangan dibuka.",
            whatsapp_group_url: "PRIVATE_INVITE",
            participants: ["PRIVATE_PERSON"],
            revisions: ["PRIVATE_HISTORY"],
        });
        expect(event.hero_image).toBe(draft.hero_image);
        expect(event.form_fields).toEqual(draft.form_fields);
        expect(JSON.stringify(event)).not.toContain("PRIVATE_");
        expect(event.registration_state).toBe("open");
        expect(event.is_registration_extended).toBe(true);
        expect(event.effective_registration_deadline).toBe("2026-12-20");
        expect(event.registration_extended_note).toBe("Extra window open.");
        expect(eventForPreview({ ...draft, registration_open: false }).registration_state).toBe("closed_manual");
    });

    it("renders the actual public portal with disabled form and no submission hook", () => {
        const fetch = vi.spyOn(globalThis, "fetch");
        render(wrap(<EventPortal event={eventForPreview(draft)} preview />));
        expect(screen.getByRole("heading", { level: 1, name: draft.title })).toBeVisible();
        expect(screen.getByText("Research session")).toBeVisible();
        expect(screen.getByLabelText(/Name/)).toBeDisabled();
        fireEvent.submit(screen.getByTestId("registration-form"));
        expect(useSubmitRegistration).not.toHaveBeenCalled();
        expect(fetch).not.toHaveBeenCalled();
        fetch.mockRestore();
    });

    it("uses real device widths and renders the selected locale inside a script-disabled frame", () => {
        const { rerender } = render(wrap(<EventPortalPreview event={eventForPreview(draft)} device="tablet" locale="id" />));
        const frame = screen.getByTestId("event-portal-preview-frame") as HTMLIFrameElement;
        expect(frame).toHaveAttribute("sandbox", "allow-same-origin");
        expect(frame.style.width).toBe("768px");
        frame.contentDocument!.body.innerHTML = '<div id="portal-preview-root"></div>';
        fireEvent.load(frame);
        expect(within(frame.contentDocument!.body).getByRole("heading", { level: 1, name: draft.title_id })).toBeInTheDocument();
        expect(frame.contentDocument!.documentElement.lang).toBe("id");
        expect(within(frame.contentDocument!.body).getByRole("img", { name: draft.title_id })).toHaveAttribute("src", draft.cover_image);
        rerender(wrap(<EventPortalPreview event={eventForPreview(draft)} device="mobile" locale="en" />));
        expect(frame.style.width).toBe("320px");
        expect(within(frame.contentDocument!.body).getByRole("heading", { level: 1, name: draft.title })).toBeInTheDocument();
        expect(within(frame.contentDocument!.body).getByRole("img", { name: draft.title })).toHaveAttribute("src", draft.cover_image);
    });
});
