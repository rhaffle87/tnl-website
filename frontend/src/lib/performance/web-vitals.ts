import { apiUrl } from "@/lib/api/api";

type Metric = { name: string; value: number };
type DeferredFetch = (url: string, init: RequestInit & { activateAfter?: number }) => unknown;
let initialized: Promise<void> | undefined;
let consume: ((metric: Metric) => void) | undefined;

export function pageKind(path: string, basePath = import.meta.env.BASE_URL): string | null {
    const base = basePath.replace(/\/$/, "");
    if (base && (path === base || path.startsWith(`${base}/`))) path = path.slice(base.length) || "/";
    if (/^\/(admin|verify|privacy|terms|preview)(\/|$)/.test(path)) return null;
    if (path === "/") return "home";
    if (path.startsWith("/activity/events/")) return "event";
    for (const kind of ["activity", "news", "publications", "member", "contact"]) {
        if (path === `/${kind}` || path.startsWith(`/${kind}/`)) return kind;
    }
    return "other";
}

export function permitsPerformance(nav: Navigator = navigator): boolean {
    return nav.doNotTrack !== "1" && !(nav as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
}

// Every observation belongs to this document's initial navigation, not a SPA route.
const navigation = typeof performance === "undefined" ? undefined : performance.getEntriesByType?.("navigation")[0];
const initialPath = navigation?.name ? new URL(navigation.name).pathname : typeof location === "undefined" ? "/" : location.pathname;

export function createPerformanceReporter(kind: string, device: "mobile" | "desktop") {
    const metrics = new Map<string, number>();
    let pending: AbortController | undefined;
    let sent = false;
    let stopped = false;
    const deferred = (globalThis as typeof globalThis & { fetchLater?: DeferredFetch }).fetchLater;
    const request = (): RequestInit => ({
        method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page_kind: kind, device,
            metrics: [...metrics].map(([name, value]) => ({ name, value })) }),
    });
    const flush = () => {
        if (stopped || sent || pending || !metrics.size || document.visibilityState !== "hidden") return;
        sent = true;
        void fetch(apiUrl("/public/performance"), { ...request(), keepalive: true }).catch(() => {});
    };
    const onHidden = () => { queueMicrotask(flush); };
    document.addEventListener("visibilitychange", onHidden);
    return {
        record(metric: Metric) {
            if (stopped || sent || !["CLS", "INP", "LCP"].includes(metric.name) ||
                !Number.isFinite(metric.value) || metric.value < 0) return;
            metrics.set(metric.name, metric.value);
            if (deferred) {
                pending?.abort();
                pending = new AbortController();
                try {
                    deferred.call(globalThis, apiUrl("/public/performance"), {
                        ...request(), signal: pending.signal,
                    });
                    // Replace the queued snapshot; send on document deactivation.
                    // A successful queue suppresses the fallback to avoid duplicates.
                } catch { pending = undefined; }
            }
        },
        stop() {
            stopped = true;
            pending?.abort();
            document.removeEventListener("visibilitychange", onHidden);
        },
    };
}

export async function startPerformanceCollection(): Promise<() => void> {
    const kind = pageKind(initialPath);
    if (!kind || !permitsPerformance()) return () => {};
    const reporter = createPerformanceReporter(kind, matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop");
    consume = reporter.record;
    initialized ??= import("web-vitals").then(({ onCLS, onINP, onLCP }) => {
        const report = (metric: Metric) => consume?.(metric);
        onCLS(report); onINP(report); onLCP(report);
    }).catch(() => { initialized = undefined; });
    await initialized;
    return () => { if (consume === reporter.record) consume = undefined; reporter.stop(); };
}
