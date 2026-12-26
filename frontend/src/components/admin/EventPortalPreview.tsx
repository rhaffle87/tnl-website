import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EventPortal } from "@/pages/EventPortal";
import { LocaleContext, STRINGS, type Locale } from "@/lib/i18n/i18n";
import type { LabEvent } from "@/lib/types/types";

export type PreviewDevice = "desktop" | "tablet" | "mobile";
export const PREVIEW_WIDTHS = { desktop: 1280, tablet: 768, mobile: 320 } as const;
const DOCUMENT = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TNL event preview</title></head><body style="margin:0"><main id="portal-preview-root"></main></body></html>';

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
    const frame = useRef<HTMLIFrameElement>(null);
    const [mount, setMount] = useState<HTMLElement | null>(null);
    const copyStyles = () => {
        const doc = frame.current?.contentDocument;
        if (!doc) return;
        doc.head.querySelectorAll("[data-preview-style]").forEach(node => node.remove());
        document.head.querySelectorAll('style,link[rel="stylesheet"]').forEach(node => {
            const clone = node.cloneNode(true) as HTMLElement;
            clone.dataset.previewStyle = "true";
            if (clone instanceof HTMLLinkElement) clone.href = (node as HTMLLinkElement).href;
            doc.head.appendChild(clone);
        });
        doc.documentElement.className = document.documentElement.className;
        doc.documentElement.style.cssText = document.documentElement.style.cssText;
        doc.documentElement.lang = locale;
        setMount(doc.getElementById("portal-preview-root"));
    };
    useEffect(() => { if (frame.current?.contentDocument) frame.current.contentDocument.documentElement.lang = locale; }, [locale]);
    useEffect(() => {
        const doc = mount?.ownerDocument;
        if (!doc || !onClose) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") { event.preventDefault(); onClose(); }
        };
        doc.addEventListener("keydown", onKey);
        return () => doc.removeEventListener("keydown", onKey);
    }, [mount, onClose]);

    return <div className="cms-preview-canvas" role="region" tabIndex={0} aria-label={locale === "id" ? "Kanvas pratinjau portal acara" : "Event portal preview canvas"}>
        <iframe ref={frame} srcDoc={DOCUMENT} sandbox="allow-same-origin" referrerPolicy="no-referrer" onLoad={copyStyles}
            title={locale === "id" ? "Pratinjau portal acara" : "Event portal preview"} data-testid="event-portal-preview-frame"
            className="cms-portal-preview-frame" style={{ width: customWidth ?? PREVIEW_WIDTHS[device] }} />
        {mount ? createPortal(<LocaleContext.Provider value={{ locale, setLocale: () => {}, t: key => STRINGS[locale][key] }}>
            <EventPortal event={event} preview />
        </LocaleContext.Provider>, mount) : null}
    </div>;
}
