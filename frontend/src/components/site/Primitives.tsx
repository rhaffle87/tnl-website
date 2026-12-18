// Small presentational primitives shared by the public site.

import type { ComponentPropsWithoutRef, MouseEvent, ReactNode } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Inbox } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils/utils";
import { SIGNAL_EASE, SIGNAL_EASE_LEAVE, SPRING_MICRO } from "@/lib/motion/presets";
import { useLocale } from "@/lib/i18n/i18n";

export function SignalStateSwap({
    stateKey,
    children,
    className,
}: {
    stateKey: string;
    children: ReactNode;
    className?: string;
}) {
    const reducedMotion = useReducedMotion();
    return (
        <AnimatePresence mode="wait" initial={false}>
            <m.div
                key={stateKey}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{
                    ...(reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }),
                    transition: { duration: reducedMotion ? 0 : 0.14, ease: SIGNAL_EASE_LEAVE },
                }}
                transition={{ duration: reducedMotion ? 0 : 0.22, ease: SIGNAL_EASE }}
                className={className}
            >
                {children}
            </m.div>
        </AnimatePresence>
    );
}

export function SectionHeading({
    title,
    count,
    countLabel,
    description,
    testId,
    light = false,
}: {
    title: string;
    count?: number;
    countLabel?: string;
    description?: string;
    testId?: string;
    light?: boolean;
}) {
    return (
        <div className="tnl-scroll-reveal mb-8 sm:mb-10" data-testid={testId}>
            <div className="flex items-stretch gap-3">
                <span className={cn("tnl-accent-bar", light && "bg-[var(--tnl-tan)]")} aria-hidden="true" />
                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
                    <h2
                        className={cn("tnl-h2 min-w-0 font-bold tracking-tight", light && "text-[var(--tnl-inverse-foreground)]")}
                    >
                        {title}
                    </h2>
                    {typeof count === "number" && countLabel ? (
                        <span className="tnl-count-chip" data-testid={testId ? `${testId}-count` : undefined}>
                            {count} {countLabel}
                        </span>
                    ) : null}
                </div>
            </div>
            {description ? (
                <p
                    className={cn("mt-3 max-w-3xl text-base", light ? "text-[var(--tnl-inverse-muted)]" : "text-[var(--tnl-body)]")}
                >
                    {description}
                </p>
            ) : null}
        </div>
    );
}

export function EmptyState({
    title,
    body,
    testId,
    icon,
    as = "h3",
}: {
    title: string;
    body: string;
    testId?: string;
    icon?: ReactNode;
    as?: "h1" | "h2" | "h3";
}) {
    const Heading = as;
    const reducedMotion = useReducedMotion();
    return (
        <m.div
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.24, ease: SIGNAL_EASE }}
            className="tnl-card flex flex-col items-center justify-center px-6 py-14 text-center"
            data-testid={testId ?? "empty-state"}
        >
            <div
                className="mb-4 flex h-14 w-14 items-center justify-center rounded-full"
                style={{ background: "color-mix(in srgb, var(--tnl-tan) 18%, transparent)" }}
                aria-hidden="true"
            >
                {icon ?? <Inbox className="h-7 w-7" style={{ color: "var(--tnl-tan-text)" }} />}
            </div>
            <Heading className={as === "h1" ? "tnl-h2" : as === "h2" ? "tnl-h3" : "tnl-h4"}>{title}</Heading>
            <p className="mt-2 max-w-md text-sm text-[var(--tnl-body)]">{body}</p>
        </m.div>
    );
}

export function Spinner({ label, variant = "inline" }: { label?: string; variant?: "inline" | "cards" }) {
    if (variant === "cards") {
        // Skeleton cards mirror the card grid that replaces them, so content swaps in without a layout jump.
        return (
            <div className="py-8" role="status" aria-busy="true" data-testid="loading-spinner">
                {label ? <span className="sr-only">{label}</span> : null}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="tnl-skeleton-card">
                            <span className="tnl-skeleton aspect-[16/10] w-full" />
                            <span className="tnl-skeleton h-4 w-3/4" />
                            <span className="tnl-skeleton h-3 w-full" />
                            <span className="tnl-skeleton h-3 w-1/2" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }
    return (
        <div className="flex items-center justify-center gap-3 py-12" role="status" data-testid="loading-spinner">
            <span
                className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--tnl-border)]"
                style={{ borderTopColor: "var(--tnl-green)" }}
                aria-hidden="true"
            />
            {label ? <span className="text-sm text-[var(--tnl-body)]">{label}</span> : null}
        </div>
    );
}

export function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
    const { t } = useLocale();
    return (
        <nav aria-label={t("breadcrumb_aria")} className="mb-4" data-testid="breadcrumb">
            <ol className="flex flex-wrap items-center gap-2 text-sm text-[var(--tnl-muted)]">
                {items.map((item, i) => (
                    <li key={`${item.label}-${i}`} className="flex items-center gap-2">
                        {item.to ? (
                            item.to.startsWith("/") ? (
                                <Link to={item.to} viewTransition className="transition-colors hover:text-[var(--tnl-link)]">
                                    {item.label}
                                </Link>
                            ) : (
                                <a href={item.to} className="transition-colors hover:text-[var(--tnl-link)]">
                                    {item.label}
                                </a>
                            )
                        ) : (
                            <span style={{ color: "var(--tnl-heading)" }}>{item.label}</span>
                        )}
                        {i < items.length - 1 ? <span aria-hidden="true">/</span> : null}
                    </li>
                ))}
            </ol>
        </nav>
    );
}

export function FilterChip({
    label,
    active,
    onSelect,
    layoutId,
    role,
    testId,
    ...tabProps
}: {
    label: string;
    active: boolean;
    onSelect: () => void;
    layoutId?: string;
    role?: "tab";
    testId?: string;
} & Pick<ComponentPropsWithoutRef<"button">, "id" | "aria-controls">) {
    const reduceMotion = useReducedMotion();
    return (
        <button
            {...tabProps}
            type="button"
            role={role}
            aria-selected={role === "tab" ? active : undefined}
            aria-pressed={role === "tab" ? undefined : active}
            tabIndex={role === "tab" ? (active ? 0 : -1) : undefined}
            onClick={onSelect}
            className="relative inline-flex min-h-[44px] items-center rounded-full border px-4 py-2 text-sm font-medium transition-colors"
            style={{ borderColor: active ? "var(--primary)" : "var(--tnl-border)", background: active && !(layoutId && !reduceMotion) ? "var(--primary)" : undefined }}
            data-testid={testId}
        >
            {active && layoutId && !reduceMotion ? (
                <m.span
                    layoutId={layoutId}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full"
                    style={{ background: "var(--primary)" }}
                    transition={SPRING_MICRO}
                />
            ) : null}
            <span className="relative z-10" style={{ color: active ? "var(--primary-foreground)" : "inherit" }}>
                {label}
            </span>
        </button>
    );
}

export { formatDate } from "@/lib/utils/utils";

/** Intercepts anchor clicks inside CMS preview panes so navigation stays contained. */
export function handlePreviewAnchorClick(e: MouseEvent<HTMLElement>): void {
    const anchor = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
    if (!anchor) return;
    e.preventDefault();
    e.stopPropagation();
    const href = anchor.getAttribute("href") || "";
    if (href.startsWith("#")) {
        const target = anchor.ownerDocument.getElementById(href.slice(1));
        target?.scrollIntoView({ block: "start" });
        target?.focus();
    }
}
