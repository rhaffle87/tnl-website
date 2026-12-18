// Shared post-registration WhatsApp group invite card (used by the registration
// dialog and the Open House page) so the copy handler and copy live in one place.

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useLocale } from "@/lib/i18n/i18n";

export function WhatsAppInviteCard({ url, testIdPrefix = "registration-wa-group" }: { url: string; testIdPrefix?: string }) {
    const { locale } = useLocale();
    const [copied, setCopied] = useState(false);
    const timer = useRef<number | undefined>(undefined);

    useEffect(() => () => window.clearTimeout(timer.current), []);

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            toast.success(locale === "id" ? "Tautan grup WhatsApp berhasil disalin!" : "WhatsApp group link copied!");
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error(locale === "id" ? "Gagal menyalin tautan." : "Could not copy the link.");
        }
    };

    return (
        <div
            className="tnl-scroll-reveal rounded-xl border border-[var(--gsm-emerald)] bg-[var(--gsm-bg-elevated)] p-5 text-left max-w-md mx-auto space-y-3"
            data-testid={`${testIdPrefix}-card`}
        >
            <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--gsm-primary)] text-[var(--primary-foreground)] shadow-sm">
                    <MessageCircle className="h-5 w-5" />
                </div>
                <div>
                    <h4 className="text-sm font-bold text-[var(--tnl-emerald-text)]">
                        {locale === "id"
                            ? "Langkah Terakhir: Gabung Grup WhatsApp Peserta"
                            : "Final Step: Join the Participant WhatsApp Group"}
                    </h4>
                    <p className="mt-1 text-xs text-[var(--gsm-text-secondary)] leading-relaxed">
                        {locale === "id"
                            ? "Seluruh pengumuman jadwal, ruang praktikum, dan panduan teknis akan dibagikan melalui grup resmi peserta."
                            : "All schedule updates, room instructions, and technical guides will be shared in the official participant group."}
                    </p>
                </div>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tnl-btn tnl-btn-primary px-4 text-xs font-bold"
                    data-testid={`${testIdPrefix}-join-button`}
                >
                    <span>{locale === "id" ? "Gabung Grup WhatsApp Sekarang ↗" : "Join WhatsApp Group Now ↗"}</span>
                </a>
                <button
                    type="button"
                    onClick={handleCopy}
                    className="tnl-btn tnl-btn-outline px-3 text-xs font-semibold"
                    data-testid={`${testIdPrefix}-copy-button`}
                >
                    {copied ? (
                        <>
                            <Check className="h-3.5 w-3.5 text-[var(--tnl-emerald-text)]" />
                            <span>{locale === "id" ? "Tersalin!" : "Copied!"}</span>
                        </>
                    ) : (
                        <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>{locale === "id" ? "Salin Tautan Grup" : "Copy Group Link"}</span>
                        </>
                    )}
                </button>
            </div>
        </div>
    );
}
