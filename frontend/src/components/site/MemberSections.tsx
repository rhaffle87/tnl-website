// Member page sections: Head of Laboratory feature banner, lecturer grid,
// assistants under batch tabs grouped by division with colored role chips,
// and a detail modal. Private fields only render when the admin enabled them.

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import "@/pages/activity-editorial.css";
import "@/components/site/member-profile.css";
import "@/components/site/signal-media-hover.css";
import { useSearchParams } from "react-router-dom";
import { m, AnimatePresence, useReducedMotion } from "motion/react";
import { DIALOG_EXIT_TRANSITION, DIALOG_TRANSITION, SIGNAL_DUR_ENTER, SIGNAL_DUR_LEAVE, SIGNAL_EASE, SIGNAL_EASE_LEAVE } from "@/lib/motion/presets";

const SHEET_TRANSITION = { duration: SIGNAL_DUR_ENTER, ease: SIGNAL_EASE } as const;
const SHEET_EXIT_TRANSITION = { duration: SIGNAL_DUR_LEAVE, ease: SIGNAL_EASE_LEAVE } as const;
const MOBILE_SHEET_MEDIA = "(max-width: 640px)";

function useIsMobileSheet(): boolean {
    const [matches, setMatches] = useState(() =>
        typeof window !== "undefined" && typeof window.matchMedia === "function"
            ? window.matchMedia(MOBILE_SHEET_MEDIA).matches
            : false,
    );
    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
        const mql = window.matchMedia(MOBILE_SHEET_MEDIA);
        const update = () => setMatches(mql.matches);
        update();
        if (typeof mql.addEventListener === "function") {
            mql.addEventListener("change", update);
            return () => mql.removeEventListener("change", update);
        }
        mql.addListener(update);
        return () => mql.removeListener(update);
    }, []);
    return matches;
}
import { ArrowRight, BookOpen, Briefcase, ExternalLink, FileText, Github, Instagram, Linkedin, Mail, Users, X } from "lucide-react";
import { pick, useLocale } from "@/lib/i18n/i18n";
import { useMembers, usePublications } from "@/lib/api/hooks";
import { EmptyState, FilterChip, SectionHeading, SignalStateSwap, Spinner } from "@/components/site/Primitives";
import type { Member } from "@/lib/types/types";

const ACTIVE_DIVISIONS = ["BPH", "Academic", "Research", "Social", "Internal", "External"];
const ALUMNI_DIVISIONS = ["Coordinator", "Academics", "Event", "Media", "Research"];

function getInitials(name: string): string {
    if (!name) return "TNL";
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function normalizeRoleText(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    const coHeadOf = trimmed.match(/^co-?head\s+of\s+(.+)$/i);
    if (coHeadOf) return `Expert Staff of ${coHeadOf[1]}`;
    if (/^co-?head$/i.test(trimmed)) return "Expert Staff";
    if (/^staff$/i.test(trimmed)) return "Staff";
    if (/^vice$/i.test(trimmed)) return "Expert Staff";
    if (/^head$/i.test(trimmed)) return "Head";
    if (/^coordinator$/i.test(trimmed)) return "Coordinator";
    return trimmed;
}

function normalizeBioRole(text: string): string {
    return text.replace(/\bco-?head\s+of\s+/gi, "Expert Staff of ");
}

function roleChip(member: Member): { label: string; bg: string; fg: string } {
    const pos = (member.position || "").toLowerCase();
    const rawLabel = member.position_label || member.position || (member.role === "assistant" ? "Assistant" : "");
    const label = normalizeRoleText(rawLabel);
    const labelLower = label.toLowerCase();
    const div = member.division || "";

    // BPH or Coordinator (board)
    if (
        pos.includes("coordinator") ||
        pos.includes("koordinator") ||
        div === "BPH" ||
        div === "Coordinator"
    ) {
        return { label, bg: "var(--primary)", fg: "var(--primary-foreground)" };
    }

    // Division heads, expert staff, leads, vices
    if (
        pos.includes("head") ||
        pos.includes("lead") ||
        pos.includes("vice") ||
        pos.includes("kepala") ||
        pos.includes("wakil") ||
        labelLower.includes("expert staff")
    ) {
        return { label, bg: "var(--secondary)", fg: "var(--secondary-foreground)" };
    }

    // Default staff / member
    return { label, bg: "var(--muted)", fg: "var(--foreground)" };
}

function formatInstagram(raw?: string | null): { handle: string; url: string } | null {
    if (!raw) return null;
    const clean = raw.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/$/, "");
    if (!clean) return null;
    return {
        handle: `@${clean}`,
        url: `https://instagram.com/${clean}`,
    };
}

function LightPlaceholder({ member, isModal }: { member: Member; isModal?: boolean }) {
    const initials = getInitials(member.name);
    return (
        <div
            className={`flex h-full w-full flex-col items-center justify-center member-photo-placeholder select-none ${
                isModal ? "p-8 min-h-[260px]" : "p-4"
            }`}
            aria-label={`Photo pending for ${member.name}`}
        >
            <div
                className={`flex items-center justify-center rounded-full border border-[var(--tnl-border)] font-bold ${
                    isModal ? "h-24 w-24 text-2xl" : "h-16 w-16 text-lg"
                }`}
            >
                {initials}
            </div>
            <span className="mt-2.5 text-xs font-mono font-medium text-[var(--tnl-body)] tracking-wider uppercase">
                {member.batch ? `Batch ${member.batch}` : "TNL"}
            </span>
            <span className="text-xs text-[var(--tnl-body)]">Photo Pending</span>
        </div>
    );
}

function SocialLinks({ member }: { member: Member }) {
    const { locale } = useLocale();
    const links = [
        { url: member.social?.scholar, Icon: ExternalLink, label: "Google Scholar" },
        { url: member.social?.sinta, Icon: ExternalLink, label: "SINTA" },
        { url: member.social?.scopus, Icon: ExternalLink, label: "Scopus" },
        { url: member.social?.linkedin, Icon: Linkedin, label: "LinkedIn" },
        { url: member.social?.github, Icon: Github, label: "GitHub" },
    ].filter((l) => l.url);
    if (!links.length) return null;
    return (
        <section
            className="member-profile-section member-profile-socials"
            aria-labelledby="member-profile-socials-title"
            data-testid={`member-socials-${member.id}`}
        >
            <h3 id="member-profile-socials-title">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {locale === "id" ? "Tautan Akademik & Sosial" : "Academic & Social Links"}
            </h3>
            <div className="member-profile-list">
                {links.map(({ url, Icon, label }) => (
                    <a
                        key={label}
                        href={url as string}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="member-profile-social-link inline-flex min-h-[44px] items-center"
                        data-testid={`member-social-${label.toLowerCase().replace(/\s+/g, "-")}`}
                    >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {label}
                    </a>
                ))}
            </div>
        </section>
    );
}

function HeadBannerSkeleton() {
    return (
        <section className="tnl-section py-3" aria-hidden="true">
            <div className="tnl-container">
                <div className="member-head-feature min-h-[268px]">
                    <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 items-center">
                        <div className="tnl-skeleton w-full max-w-[200px] mx-auto md:mx-0 aspect-[3/4]" />
                        <div className="space-y-3">
                            <span className="tnl-skeleton block h-3 w-28" />
                            <span className="tnl-skeleton block h-9 w-72" />
                            <span className="tnl-skeleton block h-4 w-full max-w-[52ch]" />
                            <span className="tnl-skeleton block h-4 w-4/5 max-w-[44ch]" />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

function HeadBanner({ member, onOpen }: { member: Member; onOpen: (portrait: HTMLDivElement | null) => void }) {
    const { locale, t } = useLocale();
    const portraitRef = useRef<HTMLDivElement>(null);
    return (
        <section className="tnl-section py-3" data-testid="head-of-lab-banner">
            <div className="tnl-container">
                <div className="member-head-feature overflow-hidden">
                    <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 items-center">
                        <div ref={portraitRef} className="signal-media-hover w-full max-w-[200px] mx-auto md:mx-0 aspect-[3/4] overflow-hidden rounded-[4px] border border-[var(--tnl-border)] bg-[var(--muted)]">
                            {member.photo_url ? (
                                <img
                                    src={member.photo_url}
                                    alt={member.photo_alt || `Portrait of ${member.name}`}
                                    width="600"
                                    height="800"
                                    className="h-full w-full object-cover object-top"
                                    style={{ filter: "contrast(1.04) saturate(0.84)" }}
                                    loading="eager"
                                    fetchPriority="high"
                                    decoding="sync"
                                />
                            ) : (
                                <LightPlaceholder member={member} isModal />
                            )}
                        </div>
                        <div className="flex min-w-0 flex-col justify-center text-[var(--foreground)]">
                            <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: "var(--tnl-tan-text)" }}>
                                {t("head_of_lab")}
                            </p>
                            <h2 className="mt-1.5" style={{ fontFamily: "var(--font-quote, Georgia, serif)", fontSize: "clamp(1.75rem, 2.3vw, 2.25rem)", lineHeight: 1.15, fontWeight: 500, letterSpacing: "-0.025em", color: "var(--foreground)" }} data-testid="head-of-lab-name">
                                {member.name}
                            </h2>
                            <p className="mt-2 max-w-[60ch] text-sm leading-relaxed" style={{ color: "var(--tnl-body)" }}>
                                {pick(locale, member.bio, member.bio_id)}
                            </p>
                            {member.quote || member.quote_id ? (
                                <blockquote
                                    className="member-head-quote mt-2.5 max-w-[58ch] text-[14px] sm:text-[15px] leading-snug italic"
                                    style={{ borderColor: "var(--tnl-border)", color: "var(--foreground)" }}
                                    data-testid="head-of-lab-quote"
                                >
                                    “{pick(locale, member.quote, member.quote_id)}”
                                </blockquote>
                            ) : null}
                            <div className="mt-3 flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--tnl-border)]">
                                {member.email_public ? (
                                    <a
                                        href={`mailto:${member.email_public}`}
                                        className="inline-flex min-h-[44px] min-w-0 max-w-full items-center gap-2 text-sm font-medium hover:underline"
                                        style={{ color: "var(--tnl-link)" }}
                                        data-testid="head-of-lab-email-link"
                                    >
                                        <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        <span className="min-w-0 [overflow-wrap:anywhere]">{member.email_public}</span>
                                    </a>
                                ) : null}
                                <button
                                    type="button"
                                    onClick={() => onOpen(portraitRef.current)}
                                    className="member-profile-action ml-auto inline-flex min-h-[44px] items-center"
                                >
                                    {locale === "id" ? "Lihat profil & publikasi lengkap" : "View full profile & publications"}
                                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

function MemberCard({ member, onOpen, testId, eager = false }: { member: Member; onOpen: (portrait: HTMLDivElement | null) => void; testId: string; eager?: boolean }) {
    const { locale, t } = useLocale();
    const portraitRef = useRef<HTMLDivElement>(null);
    const chip = roleChip(member);
    const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
    const ig = formatInstagram(member.social?.instagram);
    const hasContacts = Boolean(member.email_public || member.social?.linkedin || ig);
    return (
        <article
            onClick={() => onOpen(portraitRef.current)}
            className={`member-directory-card flex h-full flex-col overflow-hidden text-left${eager ? "" : " tnl-scroll-reveal"}`}
            data-testid={testId}
        >
            <div ref={portraitRef} className="tnl-parallax-media signal-media-hover relative aspect-[3/4] w-full shrink-0 bg-[var(--muted)]">
                {member.photo_url && failedPhoto !== member.photo_url ? (
                    <img
                        src={member.photo_url}
                        onError={() => setFailedPhoto(member.photo_url!)}
                        alt={member.photo_alt || `Portrait of ${member.name}`}
                        width="600"
                        height="800"
                        className="h-full w-full object-cover object-top"
                        loading={eager ? "eager" : "lazy"}
                        decoding={eager ? "sync" : "async"}
                    />
                ) : (
                    <LightPlaceholder member={member} />
                )}
            </div>
            <div className="member-card-body flex flex-1 flex-col">
                <div>
                    <span
                        className="mb-2 inline-block max-w-full break-words rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ background: chip.bg, color: chip.fg }}
                    >
                        {chip.label}
                    </span>
                    <h3 className="text-base font-bold leading-snug">{member.name}</h3>
                    {member.batch ? (
                        <p className="mt-1 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                            Batch {member.batch}
                        </p>
                    ) : member.division ? (
                        <p className="mt-1 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                            {member.division}
                        </p>
                    ) : null}
                    {member.projects && member.projects.length > 0 ? (
                        <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium" style={{ color: "var(--tnl-tan-text)" }}>
                            <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                            {member.projects.length} {locale === "id" ? "Proyek Riset" : "Projects"}
                        </span>
                    ) : null}
                </div>
                <div className="member-card-footer mt-auto pt-3 flex flex-col gap-1">
                    {hasContacts ? (
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            {member.email_public ? (
                                <a
                                    href={`mailto:${member.email_public}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[var(--tnl-tan-text)] transition-colors hover:text-[var(--tnl-link)]"
                                    aria-label={`Email ${member.name}`}
                                    title={`Email ${member.name}`}
                                    data-testid={`member-card-email-${member.id}`}
                                >
                                    <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                </a>
                            ) : null}
                            {member.social?.linkedin ? (
                                <a
                                    href={member.social.linkedin}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[var(--tnl-tan-text)] transition-colors hover:text-[var(--tnl-link)]"
                                    aria-label={`${member.name} LinkedIn`}
                                    title={`${member.name} LinkedIn`}
                                    data-testid={`member-card-linkedin-${member.id}`}
                                >
                                    <Linkedin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                </a>
                            ) : null}
                            {ig ? (
                                <a
                                    href={ig.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[var(--tnl-tan-text)] transition-colors hover:underline"
                                    aria-label={`${member.name} Instagram`}
                                    title={`${member.name} Instagram`}
                                    data-testid={`member-card-instagram-${member.id}`}
                                >
                                    <Instagram className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                </a>
                            ) : null}
                        </div>
                    ) : null}
                    <button type="button" className="member-profile-action inline-flex min-h-[44px] items-center" aria-label={`${t("view_profile")}: ${member.name}`} onClick={(event) => { event.stopPropagation(); onOpen(portraitRef.current); }}>
                        {t("view_profile")} <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <span className="sr-only">{normalizeBioRole(pick(locale, member.bio, member.bio_id))}</span>
        </article>
    );
}

function MemberModal({ member, onClose, portraitTransition, isMobileSheet }: { member: Member; onClose: () => void; portraitTransition: boolean; isMobileSheet: boolean }) {
    const { locale, t } = useLocale();
    const reduceMotion = useReducedMotion();
    const instant = Boolean(reduceMotion || (portraitTransition && !isMobileSheet));
    const chip = roleChip(member);
    const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
    const { data: memberPubs } = usePublications({ member_id: member.id });
    const ig = formatInstagram(member.social?.instagram);
    const dialogRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef(onClose);
    useLayoutEffect(() => { closeRef.current = onClose; });
    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        dialogRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") closeRef.current();
            if (event.key === "Tab") {
                const items = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
                if (!items?.length) return;
                const first = items[0], last = items[items.length - 1];
                if (!dialogRef.current?.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
                else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
            }
        };
        window.addEventListener("keydown", handleKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { window.removeEventListener("keydown", handleKey); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus(); };
    }, []);

    return (
        <m.div
            initial={instant ? false : { opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 1, transition: { duration: instant ? 0 : SIGNAL_DUR_LEAVE } }}
            className="member-profile-overlay"
        >
            <m.div
                initial={instant ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: instant ? 0 : SIGNAL_DUR_LEAVE }}
                className="member-profile-backdrop"
                onClick={onClose}
                aria-hidden="true"
            />
            <m.div
                initial={instant ? false : isMobileSheet ? { opacity: 0, y: "100%" } : { opacity: 0, y: 12, scale: 0.985 }}
                animate={isMobileSheet ? { opacity: 1, y: 0 } : { opacity: 1, y: 0, scale: 1 }}
                exit={instant ? { opacity: 0 } : isMobileSheet ? { opacity: 0, y: "100%", transition: SHEET_EXIT_TRANSITION } : { opacity: 0, y: 8, scale: 0.985, transition: DIALOG_EXIT_TRANSITION }}
                transition={instant ? { duration: 0 } : isMobileSheet ? SHEET_TRANSITION : DIALOG_TRANSITION}
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="member-modal-name"
                data-testid="member-detail-modal"
                data-presentation={isMobileSheet ? "bottom-sheet" : "modal"}
                className="member-profile-dialog"
            >
                <header className="member-profile-header" data-testid="member-profile-header">
                    <button
                        type="button"
                        onClick={onClose}
                        className="member-profile-close"
                        aria-label={t("close")}
                        data-testid="member-modal-close-button"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <div className="member-profile-portrait" style={{ viewTransitionName: portraitTransition ? "member-portrait" : undefined }}>
                        {member.photo_url && failedPhoto !== member.photo_url ? (
                            <img
                                src={member.photo_url}
                                onError={() => setFailedPhoto(member.photo_url!)}
                                alt={member.photo_alt || `Portrait of ${member.name}`}
                                width="600"
                                height="800"
                                className="h-full w-full object-cover object-top"
                            />
                        ) : (
                            <div className="member-profile-initials" aria-label={`Photo pending for ${member.name}`}>
                                {getInitials(member.name)}
                            </div>
                        )}
                    </div>
                    <div className="member-profile-identity">
                        <span className="member-profile-role" style={{ background: chip.bg, color: chip.fg }}>
                            {chip.label}
                        </span>
                        <h2 id="member-modal-name" className="member-profile-name">{member.name}</h2>
                    </div>
                </header>
                <div
                    className="member-profile-body"
                    data-testid="member-profile-body"
                    data-lenis-prevent
                    tabIndex={0}
                    role="region"
                    aria-label={locale === "id" ? "Detail profil" : "Profile details"}
                >
                    {member.division || member.batch || (member.show_nim && member.nim) ? (
                        <div className="member-profile-meta">
                            {member.division ? <p>{t("division")}: {member.division}</p> : null}
                            {member.batch ? <p>{t("batch")}: {member.batch}</p> : null}
                            {member.show_nim && member.nim ? (
                                <p className="font-mono">{member.role === "lecturer" ? "NIP" : "NRP"}: {member.nim}</p>
                            ) : null}
                        </div>
                    ) : null}
                    <section className="member-profile-overview" aria-labelledby="member-profile-bio-title">
                        <h3 id="member-profile-bio-title" className="member-profile-section-title">{locale === "id" ? "Profil" : "Profile"}</h3>
                        <p className="member-profile-bio">
                            {normalizeBioRole(pick(locale, member.bio, member.bio_id))}
                        </p>
                        {member.expertise?.length ? (
                            <div className="member-profile-expertise">
                                <h4 className="member-profile-label">
                                    {t("expertise")}
                                </h4>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {member.expertise.map((e) => (
                                        <span key={e} className="member-profile-tag">
                                            {e}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ) : null}
                        <div className="member-profile-contacts">
                            {member.email_public ? (
                                <a
                                    href={`mailto:${member.email_public}`}
                                    className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium"
                                    style={{ color: "var(--tnl-link)" }}
                                    data-testid="member-modal-email-link"
                                >
                                    <Mail className="h-4 w-4" aria-hidden="true" />
                                    {member.email_public}
                                </a>
                            ) : null}
                            {member.social?.linkedin ? (
                                <a
                                    href={member.social.linkedin}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 text-sm font-medium text-[var(--tnl-link)] hover:underline"
                                    data-testid="member-modal-linkedin-link"
                                >
                                    <Linkedin className="h-4 w-4" aria-hidden="true" />
                                    LinkedIn Profile
                                </a>
                            ) : null}
                            {ig ? (
                                <a
                                    href={ig.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 text-sm font-medium text-[var(--tnl-link)] hover:underline"
                                >
                                    <Instagram className="h-4 w-4" aria-hidden="true" />
                                    {ig.handle}
                                </a>
                            ) : null}
                        </div>
                        {member.show_personal_email && member.email_personal ? (
                            <p className="mt-2 text-sm text-[var(--tnl-body)]">{member.email_personal}</p>
                        ) : null}
                        {member.social?.cv_url ? (
                            <a
                                href={member.social.cv_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="tnl-btn tnl-btn-outline mt-5 min-h-[44px] text-sm"
                                data-testid="member-modal-cv-link"
                            >
                                <FileText className="h-4 w-4" aria-hidden="true" />
                                {t("cv")}
                            </a>
                        ) : null}
                        </section>
                        {memberPubs && memberPubs.length > 0 ? (
                            <section className="member-profile-section" aria-labelledby="member-profile-publications-title" data-testid={`member-publications-${member.id}`}>
                                <h3 id="member-profile-publications-title">
                                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                    Selected Publications at TNL ({memberPubs.length})
                                </h3>
                                <div className="member-profile-list">
                                    {memberPubs.map((pub) => (
                                        <article key={pub.id} className="member-profile-record">
                                            <h4>{pub.title}</h4>
                                            <div className="member-profile-record-meta">
                                                <span>{pub.year}</span>
                                                {pub.venue && <span>· {pub.venue}</span>}
                                                {pub.doi && (
                                                    <a
                                                        href={`https://doi.org/${pub.doi}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 font-semibold text-[var(--tnl-link)] hover:underline"
                                                    >
                                                        DOI <ExternalLink className="h-3 w-3" />
                                                    </a>
                                                )}
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            </section>
                        ) : null}
                        {member.projects && member.projects.length > 0 ? (
                            <section className="member-profile-section" aria-labelledby="member-profile-projects-title" data-testid={`member-projects-${member.id}`}>
                                <h3 id="member-profile-projects-title">
                                    <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                                    {locale === "id" ? "Proyek Penelitian & Hibah" : "Research Projects & Grants"} ({member.projects.length})
                                </h3>
                                <div className="member-profile-list">
                                {member.projects.map((proj, idx) => {
                                        const projTitle = pick(locale, proj.title, proj.title_id);
                                        const projRole = pick(locale, proj.role, proj.role_id);
                                        const projDescription = pick(locale, proj.description, proj.description_id);
                                        return (
                                        <article
                                            key={idx}
                                            className="member-profile-record"
                                            data-testid={`member-project-item-${idx}`}
                                        >
                                            <h4>{projTitle}</h4>
                                            <div className="member-profile-record-meta">
                                                {proj.year ? (
                                                    <span>{proj.year}</span>
                                                ) : null}
                                                {projRole ? (
                                                    <span>{projRole}</span>
                                                ) : null}
                                                {proj.funding ? (
                                                    <span>{proj.funding}</span>
                                                ) : null}
                                            </div>
                                            {projDescription ? (
                                                <p>
                                                    {projDescription}
                                                </p>
                                            ) : null}
                                        </article>
                                        );
                                    })}
                                </div>
                            </section>
                        ) : null}
                        <SocialLinks member={member} />
                </div>
            </m.div>
        </m.div>
    );
}

export function MemberSections() {
    const { locale, t } = useLocale();
    const [statusFilter, setStatusFilter] = useState<"active" | "alumni">("active");
    // Fetch all members so switching to alumni never removes lecturers or Head of Lab
    const { data: members, isLoading } = useMembers();
    const [selected, setSelected] = useState<Member | null>(null);
    const [portraitTransition, setPortraitTransition] = useState(false);
    const transitionRef = useRef<ViewTransition | null>(null);
    const reduceMotion = useReducedMotion();
    const isMobileSheet = useIsMobileSheet();
    const batchId = useId();
    const batchPanelId = `${batchId}-panel`;
    const [searchParams] = useSearchParams();
    const highlightId = searchParams.get("highlight");

    useEffect(() => () => transitionRef.current?.skipTransition(), []);

    const openMember = (member: Member, portrait: HTMLDivElement | null) => {
        if (transitionRef.current) return;
        if (reduceMotion || isMobileSheet || !portrait || typeof document.startViewTransition !== "function") {
            setSelected(member);
            return;
        }
        // Transfer one name between snapshots; the directory stays mounted behind the dialog.
        portrait.style.viewTransitionName = "member-portrait";
        const transition = document.startViewTransition(() => {
            portrait.style.viewTransitionName = "";
            flushSync(() => {
                setPortraitTransition(true);
                setSelected(member);
            });
        });
        transitionRef.current = transition;
        const cleanup = () => {
            portrait.style.viewTransitionName = "";
            transitionRef.current = null;
            setPortraitTransition(false);
        };
        // A skipped transition still opens the profile and must release its temporary name.
        void transition.ready.catch(() => {});
        void transition.finished.then(cleanup, cleanup);
    };

    const list = useMemo(() => members ?? [], [members]);

    const highlightedMember = highlightId ? list.find((member) => member.id === highlightId) : undefined;
    const [previousHighlight, setPreviousHighlight] = useState(highlightedMember);
    if (highlightedMember !== previousHighlight) {
        setPreviousHighlight(highlightedMember);
        if (highlightedMember) setSelected(highlightedMember);
    }

    // Head of Lab and Lecturers are always active
    const head = list.find((m) => m.is_head && m.status === "active") || list.find((m) => m.is_head);
    const lecturers = list.filter((m) => !m.is_head && (m.role === "lecturer" || m.role === "researcher") && m.status === "active");

    // Assistants filtered strictly by statusFilter
    const assistants = useMemo(() => {
        return list.filter((m) => (m.role === "assistant" || m.role === "alumni") && m.status === statusFilter);
    }, [list, statusFilter]);

    const activeBatches = Array.from(new Set(assistants.map((member) => member.batch).filter(Boolean))).sort();

    // Available batches for alumni
    const alumniBatches = useMemo(
        () => Array.from(new Set(list.filter((m) => m.status === "alumni").map((a) => a.batch).filter(Boolean))).sort() as string[],
        [list],
    );
    const [alumniBatch, setAlumniBatch] = useState<string | null>(null);
    const activeAlumniBatch = alumniBatch && alumniBatches.includes(alumniBatch) ? alumniBatch : alumniBatches[0] ?? null;

    // Filtered assistants based on active vs alumni batch selection
    const currentAssistants = useMemo(() => {
        if (statusFilter === "active") {
            return assistants;
        }
        if (activeAlumniBatch) {
            return assistants.filter((a) => a.batch === activeAlumniBatch);
        }
        return assistants;
    }, [assistants, statusFilter, activeAlumniBatch]);

    // Group assistants by division with consistent 5-column grid
    const groups = useMemo(() => {
        const out: { label: string; members: Member[] }[] = [];
        const orderMap: Record<string, number> = { coordinator: 0, head: 1, vice: 2, staff: 3, member: 4 };
        const divisions = statusFilter === "active" ? ACTIVE_DIVISIONS : ALUMNI_DIVISIONS;

        for (const div of divisions) {
            const inDiv = currentAssistants
                .filter((m) => (m.division || "").toLowerCase() === div.toLowerCase())
                .sort((a, b) => {
                    const roleA = orderMap[(a.position || "").toLowerCase()] ?? 99;
                    const roleB = orderMap[(b.position || "").toLowerCase()] ?? 99;
                    if (roleA !== roleB) return roleA - roleB;
                    // Batch 2023 before Batch 2024
                    if (a.batch !== b.batch) return (a.batch || "").localeCompare(b.batch || "");
                    return a.order - b.order;
                });

            if (inDiv.length > 0) {
                out.push({ label: div, members: inDiv });
            }
        }

        // Remaining members if any
        const remaining = currentAssistants.filter(
            (m) => !divisions.some((d) => d.toLowerCase() === (m.division || "").toLowerCase())
        );
        if (remaining.length > 0) {
            out.push({ label: "Other Members", members: remaining });
        }

        return out;
    }, [currentAssistants, statusFilter]);

    const [activeSection, setActiveSection] = useState<"head" | "lecturers" | "assistants">("head");

    return (
        <div className="member-editorial">
            <nav aria-label={locale === "id" ? "Navigasi direktori anggota" : "Member directory sections"} className="tnl-container flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-[var(--tnl-border)] py-0.5 text-sm">
                <a
                    href="#head-of-lab"
                    onClick={() => setActiveSection("head")}
                    aria-current={activeSection === "head" ? "location" : undefined}
                    className={`inline-flex min-h-[44px] items-center border-b-2 transition-colors ${activeSection === "head" ? "border-[var(--foreground)] font-semibold text-[var(--foreground)]" : "border-transparent font-medium text-[var(--tnl-body)] hover:text-[var(--tnl-link)]"}`}
                >
                    {t("head_of_lab")}
                </a>
                <a
                    href="#lecturers"
                    onClick={() => setActiveSection("lecturers")}
                    aria-current={activeSection === "lecturers" ? "location" : undefined}
                    className={`inline-flex min-h-[44px] items-center border-b-2 transition-colors ${activeSection === "lecturers" ? "border-[var(--foreground)] font-semibold text-[var(--foreground)]" : "border-transparent font-medium text-[var(--tnl-body)] hover:text-[var(--tnl-link)]"}`}
                >
                    {t("lecturers")}
                </a>
                <a
                    href="#assistants"
                    onClick={() => setActiveSection("assistants")}
                    aria-current={activeSection === "assistants" ? "location" : undefined}
                    className={`inline-flex min-h-[44px] items-center border-b-2 transition-colors ${activeSection === "assistants" ? "border-[var(--foreground)] font-semibold text-[var(--foreground)]" : "border-transparent font-medium text-[var(--tnl-body)] hover:text-[var(--tnl-link)]"}`}
                >
                    {t("assistants")}
                </a>
            </nav>
            {isLoading && !members ? <HeadBannerSkeleton /> : head ? <div id="head-of-lab"><HeadBanner member={head} onOpen={(portrait) => openMember(head, portrait)} /></div> : null}

            <section id="lecturers" className="tnl-section pt-3" data-testid="lecturers-section">
                <div className="tnl-container">
                    <SectionHeading
                        title={t("lecturers")}
                        count={lecturers.length}
                        countLabel={t("members_count")}
                        testId="lecturers-heading"
                    />
                    {isLoading ? (
                        <div className="member-directory-grid" aria-hidden="true">
                            {[1, 2, 3].map((idx) => (
                                <div key={idx} className="member-directory-card flex flex-col">
                                    <div className="tnl-skeleton aspect-[3/4] w-full" />
                                    <div className="space-y-2 pt-3">
                                        <span className="tnl-skeleton block h-4 w-20" />
                                        <span className="tnl-skeleton block h-5 w-44" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : lecturers.length === 0 ? (
                        <EmptyState title={t("coming_soon")} body={t("empty_members")} testId="lecturers-empty-state" />
                    ) : (
                        <div className="member-directory-grid signal-scroll-fade">
                            {lecturers.map((m, idx) => (
                                <MemberCard key={m.id} member={m} eager={idx < 3} onOpen={(portrait) => openMember(m, portrait)} testId={`lecturer-card-${m.id}`} />
                            ))}
                        </div>
                    )}
                </div>
            </section>

            <section id="assistants" className="tnl-section member-assistants" data-testid="assistants-section">
                <div className="tnl-container">
                    <SectionHeading
                        title={t("assistants")}
                        count={currentAssistants.length}
                        countLabel={t("members_count")}
                        testId="assistants-heading"
                    />

                    <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                        {/* Left: Clean batch badge / tab */}
                        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("batch")} onKeyDown={(event) => {
                            const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
                            const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
                            if (current < 0) return;
                            let next: number;
                            if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
                            else if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
                            else if (event.key === "Home") next = 0;
                            else if (event.key === "End") next = tabs.length - 1;
                            else return;
                            event.preventDefault();
                            tabs[next].focus();
                            tabs[next].click();
                        }}>
                            {statusFilter === "active" ? (
                                <button
                                    type="button"
                                    role="tab"
                                    id={`${batchId}-active`}
                                    aria-controls={batchPanelId}
                                    aria-selected={true}
                                    className="relative inline-flex min-h-[44px] items-center rounded-full border px-4 py-2 text-sm font-medium transition-colors"
                                    style={{ background: "var(--primary)", color: "var(--primary-foreground)", borderColor: "var(--primary)" }}
                                    data-testid="member-active-batches-tab"
                                >
                                    {activeBatches.length ? `Batch ${activeBatches.join(" / ")}` : t("active")}
                                </button>
                            ) : (
                                alumniBatches.map((b, index) => (
                                    <FilterChip
                                        key={b}
                                        role="tab"
                                        id={`${batchId}-${index}`}
                                        aria-controls={batchPanelId}
                                        label={`Batch ${b}`}
                                        active={activeAlumniBatch === b}
                                        onSelect={() => setAlumniBatch(b)}
                                        layoutId="member-alumni-batch-pill"
                                        testId={`member-batch-${b.replace("/", "-")}-tab`}
                                    />
                                ))
                            )}
                        </div>

                        {/* Right: Active vs Alumni toggle */}
                        <div className="flex flex-wrap gap-2">
                            {(["active", "alumni"] as const).map((s) => (
                                <FilterChip
                                    key={s}
                                    label={s === "active" ? t("active") : t("alumni")}
                                    active={statusFilter === s}
                                    onSelect={() => setStatusFilter(s)}
                                    layoutId="member-status-pill"
                                    testId={`member-status-${s}-filter`}
                                />
                            ))}
                        </div>
                    </div>

                    <div role="tabpanel" id={batchPanelId} aria-labelledby={statusFilter === "active" ? `${batchId}-active` : activeAlumniBatch ? `${batchId}-${alumniBatches.indexOf(activeAlumniBatch)}` : undefined}>
                    <SignalStateSwap stateKey={`${statusFilter}-${activeAlumniBatch}-${isLoading}`}>
                    {isLoading ? (
                        <Spinner variant="cards" label={t("loading")} />
                    ) : groups.length === 0 ? (
                        <EmptyState
                            title={t("coming_soon")}
                            body={t("empty_members")}
                            testId="assistants-empty-state"
                            icon={<Users className="h-7 w-7" style={{ color: "var(--tnl-tan-text)" }} />}
                        />
                    ) : (
                        <div className="space-y-12">
                            {groups.map((group) => (
                                <div key={group.label} data-testid={`division-group-${group.label.toLowerCase().replace(/\s+/g, "-")}`}>
                                    <div className="mb-4 flex items-center gap-3">
                                        <h3 className="text-[19px] font-bold">{group.label}</h3>
                                        <span className="tnl-count-chip">
                                            {group.members.length} {t("members_count")}
                                        </span>
                                    </div>
                                    {/* Consistent 5-column grid for ALL divisions */}
                                    <div className="member-directory-grid signal-scroll-fade">
                                        {group.members.map((m) => (
                                            <MemberCard key={m.id} member={m} onOpen={(portrait) => openMember(m, portrait)} testId={`assistant-card-${m.id}`} />
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    </SignalStateSwap>
                    </div>
                </div>
            </section>

            <AnimatePresence>
                {selected ? <MemberModal key={selected.id} member={selected} portraitTransition={portraitTransition} isMobileSheet={isMobileSheet} onClose={() => { transitionRef.current?.skipTransition(); setSelected(null); }} /> : null}
            </AnimatePresence>
        </div>
    );
}

export function MemberSectionsPlaceholder() {
    return null;
}
