// Public registration dialog: modal chrome around the shared RegistrationForm.

import { useEffect, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { useLocale, pick } from "@/lib/i18n/i18n";
import type { LabEvent } from "@/lib/types/types";
import { RegistrationForm } from "@/components/site/RegistrationForm";
import "./registration-dialog.css";

export function RegistrationDialog({ event, onClose, open = true }: { event: LabEvent; onClose: () => void; open?: boolean }) {
    const { locale, t } = useLocale();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleRef = useRef<HTMLHeadingElement>(null);
    const onCloseRef = useRef(onClose);
    useLayoutEffect(() => { onCloseRef.current = onClose; });

    useEffect(() => {
        if (!open) return;
        const dialog = dialogRef.current;
        const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (dialog && !dialog.open) {
            if (typeof dialog.showModal === "function") dialog.showModal();
            else dialog.setAttribute("open", "");
        }
        titleRef.current?.focus();
        return () => {
            if (dialog?.open) {
                if (typeof dialog.close === "function") dialog.close();
                else dialog.removeAttribute("open");
            }
            // React may detach the dialog before this cleanup runs, so native
            // close alone cannot reliably restore its previously focused node.
            if (returnFocus?.isConnected) returnFocus.focus();
        };
    }, [open]);

    return (
        <dialog
            ref={dialogRef}
            className="registration-dialog signal-native-dialog"
            data-lenis-prevent
            aria-labelledby="registration-dialog-title"
            data-testid="registration-dialog"
            onCancel={(event) => { event.preventDefault(); onCloseRef.current(); }}
            onKeyDown={(event) => {
                if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    onCloseRef.current();
                }
            }}
            onClick={(event) => { if (event.target === event.currentTarget) onCloseRef.current(); }}
        >
            <div className="registration-dialog-panel tnl-card" onClick={(event) => event.stopPropagation()}>
                <div className="registration-dialog-header tnl-hero-gradient">
                    <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--tnl-tan)" }}>
                            {t("register_title")}
                        </p>
                        <h1 ref={titleRef} id="registration-dialog-title" tabIndex={-1} className="tnl-h5 mt-1 text-[19px] text-[var(--tnl-inverse-foreground)] outline-none">
                            {pick(locale, event.title, event.title_id)}
                        </h1>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        aria-label={t("close")}
                        data-testid="registration-close-button"
                    >
                        <X className="h-4 w-4 text-white" />
                    </button>
                </div>


                <div className="registration-dialog-body" data-lenis-prevent data-testid="registration-dialog-scroll">
                    <p className="registration-dialog-intro">
                        {locale === "id" ? "Lengkapi formulir berikut. Kolom bertanda * wajib diisi." : "Complete the form below. Fields marked * are required."}
                    </p>
                    <RegistrationForm event={event} onClose={onClose} grouped />
                </div>
            </div>
        </dialog>
    );
}
