import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

interface ScrollToOptions {
    offset?: number;
    immediate?: boolean;
    duration?: number;
    easing?: (t: number) => number;
}
interface SmoothScrollContextValue {
    scrollTo: (target: string | number | HTMLElement, options?: ScrollToOptions) => void;
}
const SmoothScrollContext = createContext<SmoothScrollContextValue>({ scrollTo: () => {} });
export function useSmoothScroll() { return useContext(SmoothScrollContext); }

/** Keep wheel, touch, keyboard and browser Find under browser control. */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
    const location = useLocation();
    const scrollTo = useCallback((target: string | number | HTMLElement, options?: ScrollToOptions) => {
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
        const behavior: ScrollBehavior = options?.immediate || reduced ? "instant" : "smooth";
        const element = typeof target === "string" ? document.getElementById(target.replace(/^#/, "")) : target;
        if (typeof element === "number") window.scrollTo({ top: element, behavior });
        else if (element instanceof HTMLElement) {
            window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY + (options?.offset ?? -96), behavior });
        }
    }, []);
    useEffect(() => {
        if (location.pathname.startsWith("/admin")) return;
        if (!location.hash) { scrollTo(0, { immediate: true }); return; }
        let id = location.hash.slice(1);
        try { id = decodeURIComponent(id); } catch { /* Treat malformed escapes as a literal ID. */ }
        const reveal = () => {
            const target = document.getElementById(id);
            if (!target) return false;
            scrollTo(target, { immediate: true });
            return true;
        };
        if (reveal()) return;
        // A CMS target can arrive after its route while its public query loads.
        const observer = new MutationObserver(() => { if (reveal()) observer.disconnect(); });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => observer.disconnect();
    }, [location.pathname, location.hash, scrollTo]);
    const value = useMemo(() => ({ scrollTo }), [scrollTo]);
    return <SmoothScrollContext.Provider value={value}>{children}</SmoothScrollContext.Provider>;
}
export default SmoothScrollProvider;
