// Public registration dialog: modal chrome around the shared RegistrationForm.

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useLocale, pick } from "@/lib/i18n/i18n";
import type { LabEvent } from "@/lib/types/types";
import { RegistrationForm } from "@/components/site/RegistrationForm";

export function RegistrationDialog({ event, onClose }: { event: LabEvent; onClose: () => void }) {
    const { locale, t } = useLocale();
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        const previousOverflow = document.body.style.overflow;
        if (dialog && typeof dialog.showModal === "function") dialog.showModal();
        else dialog?.setAttribute("open", "");
        document.body.style.overflow = "hidden";
        return () => {
            if (dialog?.open) {
                if (typeof dialog.close === "function") dialog.close();
                else dialog.removeAttribute("open");
            }
            document.body.style.overflow = previousOverflow;
        };
    }, []);

    return (
        <dialog
            ref={dialogRef}
            className="fixed inset-0 z-[110] m-0 flex h-dvh w-screen max-h-none max-w-none items-center justify-center overflow-y-auto bg-transparent p-4 backdrop:bg-transparent"
            aria-labelledby="registration-dialog-title"
            data-testid="registration-dialog"
            onCancel={(event) => { event.preventDefault(); onClose(); }}
            onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
        >
            <div className="absolute inset-0 backdrop-blur-sm animate-fade-in" style={{ background: "color-mix(in srgb, var(--gsm-obsidian) 60%, transparent)" }} onClick={onClose} aria-hidden="true" />
            <div className="tnl-card relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto p-0 animate-pop" onClick={(event) => event.stopPropagation()}>
                <div className="tnl-hero-gradient sticky top-0 z-10 flex items-start justify-between gap-4 px-7 py-5">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--tnl-tan)" }}>
                            {t("register_title")}
                        </p>
                        <h2 id="registration-dialog-title" className="tnl-h5 mt-1 text-[19px] text-[var(--tnl-inverse-foreground)]">
                            {pick(locale, event.title, event.title_id)}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
                        aria-label={t("close")}
                        data-testid="registration-close-button"
                    >
                        <X className="h-4 w-4 text-white" />
                    </button>
                </div>


                <RegistrationForm event={event} onClose={onClose} />
            </div>
        </dialog>
    );
}
