import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { LocaleContext, STRINGS, type Locale } from "@/lib/i18n/i18n";

export type PreviewDevice = "desktop" | "tablet" | "mobile";
export const PREVIEW_WIDTHS: Record<PreviewDevice, number> = {
    desktop: 1280,
    tablet: 768,
    mobile: 390,
};

/** Shared isolated iframe host for CMS portal previews (event & article). */
export function PortalPreviewFrame({
    documentTitle,
    rootId,
    canvasLabel,
    frameTitle,
    testId,
    device,
    locale,
    onClose,
    customWidth,
    children,
}: {
    documentTitle: string;
    rootId: string;
    canvasLabel: string;
    frameTitle: string;
    testId: string;
    device: PreviewDevice;
    locale: Locale;
    onClose?: () => void;
    customWidth?: number | null;
    children: ReactNode;
}) {
    const frame = useRef<HTMLIFrameElement>(null);
    const [mount, setMount] = useState<HTMLElement | null>(null);
    const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${documentTitle}</title></head><body style="margin:0"><main id="${rootId}"></main></body></html>`;

    const copyStyles = () => {
        const doc = frame.current?.contentDocument;
        if (!doc) return;
        doc.head.querySelectorAll("[data-preview-style]").forEach((node) => node.remove());
        document.head.querySelectorAll('style,link[rel="stylesheet"]').forEach((node) => {
            const clone = node.cloneNode(true) as HTMLElement;
            clone.dataset.previewStyle = "true";
            if (clone instanceof HTMLLinkElement) clone.href = (node as HTMLLinkElement).href;
            doc.head.appendChild(clone);
        });
        doc.documentElement.className = document.documentElement.className;
        doc.documentElement.style.cssText = document.documentElement.style.cssText;
        doc.documentElement.lang = locale;
        setMount(doc.getElementById(rootId));
    };

    useEffect(() => {
        if (frame.current?.contentDocument) frame.current.contentDocument.documentElement.lang = locale;
    }, [locale]);

    useEffect(() => {
        const doc = mount?.ownerDocument;
        if (!doc || !onClose) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            }
        };
        doc.addEventListener("keydown", onKey);
        return () => doc.removeEventListener("keydown", onKey);
    }, [mount, onClose]);

    return (
        <div className="cms-preview-canvas" role="region" tabIndex={0} aria-label={canvasLabel}>
            <iframe
                ref={frame}
                srcDoc={srcDoc}
                sandbox="allow-same-origin"
                referrerPolicy="no-referrer"
                onLoad={copyStyles}
                title={frameTitle}
                data-testid={testId}
                className={device === "mobile" ? "cms-portal-preview-frame w-[390px]" : "cms-portal-preview-frame"}
                style={{ width: customWidth ?? PREVIEW_WIDTHS[device] }}
            />
            {mount
                ? createPortal(
                      <LocaleContext.Provider value={{ locale, setLocale: () => {}, t: (key) => STRINGS[locale][key] }}>
                          {children}
                      </LocaleContext.Provider>,
                      mount,
                  )
                : null}
        </div>
    );
}
