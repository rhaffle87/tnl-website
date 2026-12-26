import { EventPortal } from "@/pages/EventPortal";
import { PortalPreviewFrame, PREVIEW_WIDTHS, type PreviewDevice } from "@/components/admin/PortalPreviewFrame";
import type { Locale } from "@/lib/i18n/i18n";
import type { LabEvent } from "@/lib/types/types";

export { PREVIEW_WIDTHS, type PreviewDevice };

/** Explicit public fields only: private invites and publication history stay out. */
export function eventForPreview(input: Record<string, unknown>): LabEvent {
    const text = (key: string) => typeof input[key] === "string" ? input[key] as string : "";
    const strings = (key: string): string[] => Array.isArray(input[key]) ? input[key].filter((value): value is string => typeof value === "string") : [];
    const records = (key: string): Record<string, unknown>[] => Array.isArray(input[key]) ? input[key].filter((value): value is Record<string, unknown> => value !== null && typeof value === "object") : [];
    const modules = records("modules").map(value => ({ title: String(value.title || ""), title_id: String(value.title_id || ""), detail: String(value.detail || ""), detail_id: String(value.detail_id || ""), date: String(value.date || "") }));
    const contacts = records("contacts").map(value => ({ name: String(value.name || ""), email: String(value.email || ""), phone: String(value.phone || "") }));
    const origDeadline = text("registration_deadline");
    const extDeadline = text("registration_extended_deadline");
    const isExtended = Boolean(extDeadline && (!origDeadline || extDeadline > origDeadline));
    return {
        id: text("id") || "draft-preview", slug: text("slug") || "draft-preview", title: text("title"), title_id: text("title_id"), type: text("type"),
        description: text("description"), description_id: text("description_id"), hero_image: text("hero_image"),
        hero_position: ["top", "bottom"].includes(text("hero_position")) ? text("hero_position") as "top" | "bottom" : "center",
        portal_accent: ["sage", "pearl"].includes(text("portal_accent")) ? text("portal_accent") as "sage" | "pearl" : "sand",
        cover_image: text("cover_image"), poster_urls: strings("poster_urls"), gallery_images: strings("gallery_images"),
        documentation: records("documentation").map(value => ({ url: String(value.url || ""), alt: String(value.alt || "") })), modules, contacts,
        form_fields: records("form_fields").filter(value => typeof value.label === "string" && typeof value.type === "string").map(value => ({ ...value, options: Array.isArray(value.options) ? value.options.filter(option => typeof option === "string") : [] })) as unknown as LabEvent["form_fields"],
        start_date: text("start_date"), end_date: text("end_date"), registration_deadline: origDeadline,
        registration_extended_deadline: extDeadline || null,
        registration_extended_note: text("registration_extended_note") || null,
        registration_extended_note_id: text("registration_extended_note_id") || null,
        is_registration_extended: isExtended,
        original_registration_deadline: origDeadline || null,
        effective_registration_deadline: (isExtended ? extDeadline : origDeadline) || null,
        announcement_enabled: Boolean(input.announcement_enabled),
        announcement_title: text("announcement_title"),
        announcement_title_id: text("announcement_title_id"),
        announcement_intro: text("announcement_intro"),
        announcement_intro_id: text("announcement_intro_id"),
        location: text("location"), location_id: text("location_id"), capacity: Number(input.capacity) || 0, price: Number(input.price) || 0,
        registration_state: input.registration_open === false ? "closed_manual" : "open",
        status: "draft", needs_review: false, issues: [], created_at: "", updated_at: "",
    };
}

/** A real viewport with the public renderer; no registration mutation hook mounts. */
export function EventPortalPreview({ event, device, locale, onClose, customWidth }: { event: LabEvent; device: PreviewDevice; locale: Locale; onClose?: () => void; customWidth?: number | null }) {
    return (
        <PortalPreviewFrame
            documentTitle="TNL event preview"
            rootId="portal-preview-root"
            canvasLabel={locale === "id" ? "Kanvas pratinjau portal acara" : "Event portal preview canvas"}
            frameTitle={locale === "id" ? "Pratinjau portal acara" : "Event portal preview"}
            testId="event-portal-preview-frame"
            device={device}
            locale={locale}
            onClose={onClose}
            customWidth={customWidth}
        >
            <EventPortal event={event} preview />
        </PortalPreviewFrame>
    );
}
