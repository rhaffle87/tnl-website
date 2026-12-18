/**
 * Shared once-only IntersectionObserver reveal primitive for `.tnl-scroll-reveal`
 * and its three motion variants (`rise`, `clip`, `rule`).
 *
 * Contract:
 * - Default state without JS / observer is visible (`opacity: 1`).
 * - Elements already inside or above the viewport at scan time are marked
 *   `data-reveal-state="visible"` immediately and are never hidden.
 * - `prefers-reduced-motion: reduce` marks everything visible at once.
 * - Elements below the fold start at `pending`, reveal once when intersecting
 *   with a per-batch stagger capped at 6 items (indices 0..5), then unobserve.
 */
import { useEffect } from "react";

export type RevealVariant = "rise" | "clip" | "rule";

const REVEAL_SELECTOR = ".tnl-scroll-reveal, .signal-reveal-rise, .signal-reveal-clip, .signal-reveal-rule";
const MAX_STAGGER_INDEX = 5;

export function observeSignalReveals(root: ParentNode = document): () => void {
    if (typeof window === "undefined") return () => {};

    const targets = () => Array.from(root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduced || typeof IntersectionObserver === "undefined") {
        for (const el of targets()) {
            if (!el.dataset.revealState || el.dataset.revealState === "pending") el.dataset.revealState = "visible";
        }
        return () => {};
    }

    const pending = new Set<HTMLElement>();
    let stopped = false;
    const observer = new IntersectionObserver(
        (entries) => {
            if (stopped) return;
            let batchIndex = 0;
            for (const entry of entries) {
                if (!entry.isIntersecting && entry.intersectionRatio <= 0) continue;
                const el = entry.target as HTMLElement;
                observer.unobserve(el);
                pending.delete(el);
                if (el.dataset.revealState !== "pending") continue;
                el.style.setProperty("--reveal-i", String(Math.min(batchIndex, MAX_STAGGER_INDEX)));
                batchIndex += 1;
                el.dataset.revealState = "revealed";
            }
        },
        { threshold: 0.01, rootMargin: "0px 0px -4% 0px" },
    );

    const inspectElements = (elements: Iterable<HTMLElement>) => {
        const viewportCutoff = (window.innerHeight || 800) * 0.98;
        for (const el of elements) {
            if (el.dataset.revealState && el.dataset.revealState !== "pending") continue;
            if (pending.has(el)) continue;
            const rect = el.getBoundingClientRect();
            // Above-the-fold or zero-height/test-environment nodes stay immediately visible.
            if (rect.height === 0 || rect.top < viewportCutoff) {
                el.dataset.revealState = "visible";
                continue;
            }
            el.dataset.revealState = "pending";
            pending.add(el);
            observer.observe(el);
        }
    };

    inspectElements(targets());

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
                          if (node.matches(REVEAL_SELECTOR)) queued.add(node);
                          for (const child of node.querySelectorAll<HTMLElement>(REVEAL_SELECTOR)) queued.add(child);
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
        for (const el of pending) {
            if (el.dataset.revealState === "pending") el.dataset.revealState = "visible";
        }
        pending.clear();
    };
}

export function useSignalScrollReveal(routeKey: string) {
    useEffect(() => {
        const main = document.getElementById("main-content");
        return observeSignalReveals(main ?? document);
    }, [routeKey]);
}
