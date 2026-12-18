/**
 * Bidirectional IntersectionObserver pop-slide-in / pop-slide-out reveal primitive
 * for `.tnl-scroll-reveal`, `.signal-reveal-rise`, `.signal-reveal-clip`, `.signal-reveal-rule`,
 * `.signal-pop`, and auto-discovered public content blocks inside `#main-content`.
 *
 * Contract:
 * - Default state without JS / observer is visible (`opacity: 1`).
 * - Elements inside or above the viewport at scan time stay immediately visible, and compact
 *   elements continue being observed so scrolling past them pops them out and scrolling back pops
 *   them cleanly back in.
 * - `prefers-reduced-motion: reduce` marks everything `"visible"` immediately without observing.
 * - Disconnecting an observer restores any `"pending"` / `"exited-*"` nodes to `"visible"`.
 */
import { useEffect } from "react";

export type RevealVariant = "rise" | "clip" | "rule";

const REVEAL_SELECTOR = ".tnl-scroll-reveal, .signal-reveal-rise, .signal-reveal-clip, .signal-reveal-rule, .signal-pop";
const AUTO_POP_SELECTOR = [
    ".signal-inner-hero h1",
    ".signal-inner-hero p",
    "section > .tnl-container > header",
    "section > .tnl-container > h2",
    ".signal-feature-tile",
    ".signal-about-tile",
    ".signal-about-narrative > p",
    ".signal-about-location",
    ".signal-research-row",
    ".signal-directory-link",
    ".signal-stats-cell",
    ".signal-gallery-item",
    ".signal-timeline li",
    ".tnl-card",
    "article",
    ".member-directory-card",
    ".event-story-heading",
    ".portal-band > .tnl-container > header",
    ".portal-band .portal-card",
    ".legal-note",
    ".utility-card",
    ".editorial-publication-row",
].join(", ");
const MAX_STAGGER_INDEX = 5;

function shouldSkipAutoPop(el: HTMLElement): boolean {
    if (el.closest(".signal-hero, dialog, [role='dialog'], .signal-marquee, nav, [data-reveal-ignore]")) {
        return true;
    }
    const ancestor = el.parentElement?.closest(
        ".tnl-scroll-reveal, .signal-reveal-rise, .signal-reveal-clip, .signal-pop, .tnl-card, article",
    );
    return Boolean(ancestor);
}

function collectTargets(root: ParentNode, autoDiscover: boolean): HTMLElement[] {
    const seen = new Set<HTMLElement>(root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    if (autoDiscover) {
        for (const el of root.querySelectorAll<HTMLElement>(AUTO_POP_SELECTOR)) {
            if (seen.has(el) || shouldSkipAutoPop(el)) continue;
            el.classList.add("signal-pop");
            seen.add(el);
        }
    }
    return Array.from(seen);
}

export function observeSignalReveals(root: ParentNode = document): () => void {
    if (typeof window === "undefined") return () => {};

    const autoDiscover =
        root instanceof HTMLElement && (root.id === "main-content" || root.dataset.publicMotion === "true");
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    if (reduced || typeof IntersectionObserver === "undefined") {
        for (const el of collectTargets(root, autoDiscover)) {
            if (!el.dataset.revealState || el.dataset.revealState === "pending" || el.dataset.revealState.startsWith("exited")) {
                el.dataset.revealState = "visible";
            }
        }
        return () => {};
    }

    const tracked = new Set<HTMLElement>();
    let stopped = false;

    const observer = new IntersectionObserver(
        (entries) => {
            if (stopped) return;
            const viewportHeight = window.innerHeight || 800;
            let enterBatch = 0;

            for (const entry of entries) {
                const el = entry.target as HTMLElement;
                const prev = el.dataset.revealState;
                const rect = entry.boundingClientRect ?? el.getBoundingClientRect();
                const isTall = rect.height >= viewportHeight * 0.85;

                if (entry.isIntersecting || entry.intersectionRatio > 0) {
                    if (prev === "pending" || prev === "exited-bottom" || prev === "exited-top") {
                        el.style.setProperty("--reveal-i", String(Math.min(enterBatch, MAX_STAGGER_INDEX)));
                        enterBatch += 1;
                        el.dataset.revealState = prev === "exited-top" ? "entered-down" : "revealed";
                    } else if (!prev) {
                        el.dataset.revealState = "visible";
                    }
                    if (isTall) {
                        observer.unobserve(el);
                        tracked.delete(el);
                    }
                    continue;
                }

                // Never pop out tall containers (articles, long forms) or elements without layout box.
                if (rect.height <= 0 || isTall) continue;
                if (rect.bottom <= 2) {
                    el.dataset.revealState = "exited-top";
                } else if (rect.top >= viewportHeight - 2 && prev && prev !== "pending") {
                    el.dataset.revealState = "exited-bottom";
                }
            }
        },
        { threshold: 0.01, rootMargin: "0px 0px -3% 0px" },
    );

    const inspectElements = (elements: Iterable<HTMLElement>) => {
        const viewportHeight = window.innerHeight || 800;
        const viewportCutoff = viewportHeight * 0.98;
        for (const el of elements) {
            if (tracked.has(el)) continue;
            const rect = el.getBoundingClientRect();
            const isTall = rect.height >= viewportHeight * 0.85;

            // Zero-height/test-environment nodes stay immediately visible.
            if (rect.height === 0) {
                el.dataset.revealState = "visible";
                continue;
            }
            if (rect.top < viewportCutoff && rect.bottom > 0) {
                if (!el.dataset.revealState || el.dataset.revealState === "pending") {
                    el.dataset.revealState = "visible";
                }
                if (!isTall) {
                    tracked.add(el);
                    observer.observe(el);
                }
                continue;
            }
            if (!el.dataset.revealState || el.dataset.revealState === "pending") {
                el.dataset.revealState = rect.bottom <= 0 ? "exited-top" : "pending";
            }
            tracked.add(el);
            observer.observe(el);
        }
    };

    inspectElements(collectTargets(root, autoDiscover));

    const queued = new Set<HTMLElement>();
    let scheduled = 0;
    const mutationTarget = root instanceof Document ? root.body : root;
    const mutationObserver =
        typeof MutationObserver === "undefined" || !mutationTarget
            ? undefined
            : new MutationObserver((mutations) => {
                  for (const mutation of mutations) {
                      for (const node of mutation.addedNodes) {
                          if (!(node instanceof HTMLElement)) continue;
                          if (node.matches(REVEAL_SELECTOR) || (autoDiscover && node.matches(AUTO_POP_SELECTOR) && !shouldSkipAutoPop(node))) {
                              if (autoDiscover && !node.matches(REVEAL_SELECTOR)) node.classList.add("signal-pop");
                              queued.add(node);
                          }
                          for (const child of collectTargets(node, autoDiscover)) {
                              queued.add(child);
                          }
                      }
                  }
                  if (!queued.size || scheduled) return;
                  scheduled = window.requestAnimationFrame(() => {
                      scheduled = 0;
                      const batch = Array.from(queued);
                      queued.clear();
                      inspectElements(batch);
                  });
              });

    mutationObserver?.observe(mutationTarget, { childList: true, subtree: true });

    return () => {
        stopped = true;
        if (scheduled) window.cancelAnimationFrame(scheduled);
        mutationObserver?.disconnect();
        observer.disconnect();
        // Query navigation and effect replay can retain these same DOM nodes.
        // A disconnected observer must never leave their contents hidden.
        for (const el of tracked) {
            const st = el.dataset.revealState;
            if (st === "pending" || st === "exited-top" || st === "exited-bottom") {
                el.dataset.revealState = "visible";
            }
        }
        tracked.clear();
    };
}

export function useSignalScrollReveal(routeKey: string) {
    useEffect(() => {
        const main = document.getElementById("main-content");
        return observeSignalReveals(main ?? document);
    }, [routeKey]);
}
