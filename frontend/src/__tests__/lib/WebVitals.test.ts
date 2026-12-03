import { afterEach, describe, expect, it, vi } from "vitest";
import { createPerformanceReporter, pageKind, permitsPerformance } from "@/lib/performance/web-vitals";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const hidden = async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();
};

describe("first-party performance reporting", () => {
    it("excludes private/legal routes and respects browser privacy preferences", () => {
        for (const route of ["/admin", "/admin/login", "/verify/secret", "/privacy", "/terms", "/preview/id"]) {
            expect(pageKind(route)).toBeNull();
        }
        expect(pageKind("/activity/events/private-slug")).toBe("event");
        expect(pageKind("/lab/admin/login", "/lab/")).toBeNull();
        expect(pageKind("/lab/activity/events/slug", "/lab/")).toBe("event");
        expect(permitsPerformance({ doNotTrack: "1" } as Navigator)).toBe(false);
        expect(permitsPerformance({ globalPrivacyControl: true } as unknown as Navigator)).toBe(false);
        expect(permitsPerformance({ doNotTrack: null } as Navigator)).toBe(true);
    });
    it("falls back once on hide and sends only allowlisted aggregate fields", async () => {
        vi.stubGlobal("fetchLater", undefined);
        const fetch = vi.fn().mockResolvedValue({}); vi.stubGlobal("fetch", fetch);
        const reporter = createPerformanceReporter("event", "mobile");
        reporter.record({ name: "LCP", value: 1200, id: "private-id", url: "/person" } as never);
        reporter.record({ name: "LCP", value: 1400 });
        reporter.record({ name: "CLS", value: .05 });
        reporter.record({ name: "EMAIL", value: 1 });
        reporter.record({ name: "INP", value: NaN });
        expect(fetch).not.toHaveBeenCalled();
        await hidden(); await hidden();
        expect(fetch).toHaveBeenCalledTimes(1);
        const [url, request] = fetch.mock.calls[0];
        expect(url).toBe("/api/public/performance");
        expect(JSON.parse(request.body)).toEqual({ page_kind: "event", device: "mobile", metrics: [
            { name: "LCP", value: 1400 }, { name: "CLS", value: .05 },
        ] });
        expect(request).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", keepalive: true });
        reporter.stop();
    });
    it("replaces a deferred snapshot, prevents fallback duplication and aborts on disable", async () => {
        const deferred = vi.fn(); vi.stubGlobal("fetchLater", deferred);
        const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
        const reporter = createPerformanceReporter("home", "desktop");
        reporter.record({ name: "LCP", value: 1000 });
        const first = deferred.mock.calls[0][1].signal;
        reporter.record({ name: "CLS", value: 0 });
        expect(first.aborted).toBe(true);
        expect(deferred).toHaveBeenCalledTimes(2);
        await hidden(); expect(fetch).not.toHaveBeenCalled();
        reporter.stop();
        expect(deferred.mock.calls[1][1].signal.aborted).toBe(true);
        reporter.record({ name: "INP", value: 10 });
        expect(deferred).toHaveBeenCalledTimes(2);
    });
    it("recovers to fallback if the deferred API rejects its queue", async () => {
        vi.stubGlobal("fetchLater", vi.fn(() => { throw new Error("quota"); }));
        const fetch = vi.fn().mockResolvedValue({}); vi.stubGlobal("fetch", fetch);
        const reporter = createPerformanceReporter("home", "desktop");
        reporter.record({ name: "LCP", value: 1000 });
        await hidden(); expect(fetch).toHaveBeenCalledTimes(1);
        reporter.stop();
    });
});
