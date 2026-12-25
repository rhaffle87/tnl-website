// Scroll-triggered number count-up for stat tiles.
// The final value is always in the DOM for screen readers; the ticking digits are aria-hidden.
// Driven by a MotionValue rendered as a child, so ticking never re-renders the component tree.
// Users who prefer reduced motion see the final value at once.

import { useEffect, useRef, useState } from "react";
import { animate, m, useMotionValue, useTransform } from "motion/react";

const DURATION_SECONDS = 1.1;

export function CountUp({ value }: { value: string }) {
    const target = /^\d+$/.test(value) ? Number(value) : null;
    const ref = useRef<HTMLSpanElement>(null);
    const [ticking, setTicking] = useState(false);
    const [previousValue, setPreviousValue] = useState(value);
    if (value !== previousValue) {
        setPreviousValue(value);
        setTicking(false);
    }
    const progress = useMotionValue(0);
    const shown = useTransform(progress, (p) => (target === null ? value : String(Math.round(target * p))));

    useEffect(() => {
        progress.set(0);
        if (target === null || target === 0) return;
        if (typeof IntersectionObserver === "undefined") return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const node = ref.current;
        if (!node) return;

        let active = true;
        let controls: ReturnType<typeof animate> | undefined;
        const observer = new IntersectionObserver(
            (entries) => {
                if (!active || controls || !entries.some((entry) => entry.isIntersecting)) return;
                observer.disconnect();
                setTicking(true);
                controls = animate(progress, 1, {
                    duration: DURATION_SECONDS,
                    ease: [0.16, 1, 0.3, 1],
                    onComplete: () => { if (active) setTicking(false); },
                });
            },
            { threshold: 0.4 },
        );
        observer.observe(node);
        return () => {
            active = false;
            observer.disconnect();
            controls?.stop();
        };
    }, [value, target, progress]);

    return (
        <>
            <m.span ref={ref} aria-hidden="true" data-ticking={ticking ? "true" : undefined} className="tnl-t-count-drum inline-block">{ticking ? shown : value}</m.span>
            <span className="sr-only">{value}</span>
        </>
    );
}
