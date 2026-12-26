import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useLocale } from "@/lib/i18n/i18n";

const RING_RADIUS = 20;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function BackToTop({ hidden = false }: { hidden?: boolean } = {}) {
    const { locale } = useLocale();
    const [visible, setVisible] = useState(false);
    const [footerVisible, setFooterVisible] = useState(false);
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        if (typeof window === "undefined") return;
        let raf = 0;
        const update = () => {
            raf = 0;
            const y = window.scrollY || document.documentElement.scrollTop || 0;
            const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
            setVisible(y > 480);
            setProgress(Math.min(1, Math.max(0, y / max)));
        };
        const onScroll = () => {
            if (!raf) raf = window.requestAnimationFrame(update);
        };
        update();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => {
            window.removeEventListener("scroll", onScroll);
            if (raf) window.cancelAnimationFrame(raf);
        };
    }, []);

    useEffect(() => {
        if (typeof window === "undefined" || typeof IntersectionObserver !== "function") return;
        const footer = document.querySelector('footer[data-testid="site-footer"], footer.signal-footer');
        if (!footer) return;
        const io = new IntersectionObserver(
            (entries) => {
                setFooterVisible(entries.some((entry) => entry.isIntersecting));
            },
            { threshold: 0.01 },
        );
        io.observe(footer);
        return () => io.disconnect();
    }, []);

    if (!visible || footerVisible || hidden) return null;

    const scrollToTop = () => {
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    };

    const dashOffset = RING_CIRCUMFERENCE * (1 - progress);

    return (
        <button
            type="button"
            onClick={scrollToTop}
            aria-label={locale === "id" ? "Kembali ke atas" : "Back to top"}
            className="tnl-back-to-top"
            data-testid="back-to-top-button"
        >
            <svg className="absolute inset-0 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                <circle cx="24" cy="24" r={RING_RADIUS} fill="none" stroke="var(--tnl-border)" strokeWidth="2" opacity="0.55" />
                <circle
                    cx="24"
                    cy="24"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="var(--tnl-link)"
                    strokeWidth="2.25"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="round"
                />
            </svg>
            <ArrowUp className="relative z-10 h-4 w-4" aria-hidden="true" />
        </button>
    );
}
