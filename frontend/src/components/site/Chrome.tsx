// Public chrome uses CMS settings with static-preview-safe defaults.

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import {
    ArrowRight,
    ArrowUp,
    ArrowUpRight,
    Globe,
    Instagram,
    MapPin,
    Menu,
    Moon,
    Sun,
    X,
} from "lucide-react";
import { useLocale, pick } from "@/lib/i18n/i18n";
import { useThemeMode } from "@/lib/theme/theme";
import { useFocusTrap } from "@/lib/a11y/useFocusTrap";
import { useEvents, useSettings } from "@/lib/api/hooks";
import { TnlLogo } from "@/components/site/TnlLogo";
import { useSmoothScroll } from "@/components/site/SmoothScrollProvider";
import { getRegistrationCopy, getRegistrationState } from "@/lib/utils/registration-state";
import { parseInstagram } from "@/lib/utils/instagram";
import { SIGNAL_DUR_LEAVE, SIGNAL_EASE, SIGNAL_EASE_LEAVE, SIGNAL_RISE, SPRING_MICRO } from "@/lib/motion/presets";
import type { LabEvent, SiteSettings } from "@/lib/types/types";
import "./signal-chrome.css";
import { ReadingProgressBar } from "@/components/site/ReadingProgressBar";
import "./signal-footer.css";

const NAV = [
    { key: "nav_home", to: "/" },
    { key: "nav_member", to: "/member" },
    {
        key: "nav_activity",
        to: "/activity",
        children: [
            { key: "nav_rd", to: "/activity?tab=rd" },
            { key: "nav_training", to: "/activity?tab=practicum" },
            { key: "nav_events", to: "/activity?tab=events" },
            { key: "nav_assistant", to: "/activity?tab=assistant" },
        ],
    },
    { key: "nav_news", to: "/news" },
    { key: "nav_publications", to: "/publications" },
    { key: "nav_contact", to: "/contact" },
] as const;

const DESKTOP_NAV_WIDTH = 1280;
const DESKTOP_NAV_MEDIA = "(min-width: 80rem)";

function isDesktopNavViewport(): boolean {
    if (typeof window === "undefined") return false;
    if (typeof window.matchMedia === "function") return window.matchMedia(DESKTOP_NAV_MEDIA).matches;
    return window.innerWidth >= DESKTOP_NAV_WIDTH;
}
const JOIN_ROUTE = "/activity?tab=events";
const ACTIVITY = NAV[2];

function activityTab(location: ReturnType<typeof useLocation>) {
    if (location.pathname !== "/activity") return null;
    const tab = new URLSearchParams(location.search).get("tab");
    return tab === "training" ? "practicum" : tab || "rd";
}

function MobileNav({ open, id, title, onClose, triggerRef, desktopFocusRef }: {
    open: boolean;
    id: string;
    title: string;
    onClose: () => void;
    triggerRef: RefObject<HTMLButtonElement | null>;
    desktopFocusRef: RefObject<HTMLAnchorElement | null>;
}) {
    const { t, locale } = useLocale();
    const location = useLocation();
    const tab = activityTab(location);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);

    useLayoutEffect(() => {
        if (!open) return;
        const dialog = dialogRef.current!;
        const { body } = document;
        const overflow = body.style.getPropertyValue("overflow");
        const priority = body.style.getPropertyPriority("overflow");
        const trigger = triggerRef.current;
        const desktopFocus = desktopFocusRef.current;

        if (!dialog.open) {
            if (typeof dialog.showModal === "function") dialog.showModal();
            else dialog.setAttribute("open", "");
        }
        closeRef.current?.focus();
        // Native modality also covers nodes added to the background while open.
        const background = Array.from(body.children).filter(
            (element) => element !== dialog && !element.hasAttribute("inert"),
        );
        background.forEach((element) => element.setAttribute("inert", ""));
        body.style.setProperty("overflow", "hidden", priority);

        return () => {
            background.forEach((element) => element.removeAttribute("inert"));
            body.style.setProperty("overflow", overflow, priority);
            if (dialog.open) {
                if (typeof dialog.close === "function") dialog.close();
                else dialog.removeAttribute("open");
            }
            const focusTarget = isDesktopNavViewport() ? desktopFocus : trigger;
            focusTarget?.focus({ preventScroll: true });
        };
    }, [open, desktopFocusRef, triggerRef]);

    function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
        if (event.key === "Escape") {
            event.preventDefault();
            onClose();
        } else if (event.key === "Tab") {
            const links = event.currentTarget.querySelectorAll<HTMLAnchorElement>("a[href]");
            const first = closeRef.current;
            const last = links[links.length - 1];
            if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
                event.preventDefault();
                (event.shiftKey ? last : first)?.focus();
            }
        }
    }

    return createPortal(
        <dialog
            ref={dialogRef}
            id={id}
            className="signal-mobile-dialog signal-native-dialog"
            aria-modal="true"
            aria-labelledby={`${id}-title`}
            onCancel={(event) => { event.preventDefault(); onClose(); }}
            onKeyDown={handleKeyDown}
            data-testid="mobile-nav-panel"
            data-lenis-prevent
        >
            <div className="signal-mobile-top">
                <div className="tnl-container signal-mobile-heading">
                    <div className="signal-mobile-masthead">
                        <h2 id={`${id}-title`} className="signal-chrome-kicker">{locale === "id" ? "Navigasi" : "Navigation"}</h2>
                        <p>{title}</p>
                    </div>
                    <button ref={closeRef} type="button" className="signal-control signal-close" onClick={onClose}>
                        {locale === "id" ? "Tutup" : "Close"}
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <nav className="tnl-container signal-mobile-index" aria-label={locale === "id" ? "Navigasi seluler" : "Mobile navigation"}>
                <ul className="signal-mobile-primary" role="list">
                    {NAV.map((item, index) => (
                        <li key={item.key} style={{ "--stagger-i": index } as CSSProperties}>
                            <Link
                                to={item.to}
                                onClick={onClose}
                                viewTransition
                                aria-current={location.pathname === item.to ? (tab ? "location" : "page") : undefined}
                                className="signal-mobile-link"
                                data-testid={`mobile-nav-${item.key.slice(4)}-link`}
                            >
                                <span className="signal-chrome-kicker" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                                <span className="signal-mobile-label">{t(item.key)}</span>
                                <ArrowRight className="signal-mobile-arrow" aria-hidden="true" />
                            </Link>
                        </li>
                    ))}
                </ul>
                <div className="signal-mobile-aside">
                    <div role="group" aria-labelledby={`${id}-activity`}>
                        <h3 id={`${id}-activity`} className="signal-chrome-kicker">{t("nav_activity")}</h3>
                        <ul className="signal-mobile-subnav" role="list">
                            {ACTIVITY.children.map((child) => (
                                <li key={child.key}>
                                    <Link
                                        to={child.to}
                                        onClick={onClose}
                                        viewTransition
                                        aria-current={child.to === `/activity?tab=${tab}` ? "page" : undefined}
                                        data-testid={`mobile-nav-${child.key.slice(4)}-link`}
                                    >
                                        {t(child.key)}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <Link to={JOIN_ROUTE} onClick={onClose} viewTransition className="signal-join" data-testid="mobile-join-us-button">
                        {t("join_us")} <ArrowUpRight className="signal-join-arrow h-4 w-4" aria-hidden="true" />
                    </Link>
                </div>
            </nav>
        </dialog>,
        document.body,
    );
}

function LogoMark() {
    return (
        <span className="signal-brand-mark flex shrink-0 items-center justify-center" aria-hidden="true">
            <TnlLogo variant="auto" alt="" width={36} height={36} priority className="h-9 w-9" />
        </span>
    );
}

export function SiteHeader() {
    const { t, locale, setLocale } = useLocale();
    const { data: settings } = useSettings();
    const location = useLocation();
    const tab = activityTab(location);
    const dialogId = useId();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const logoRef = useRef<HTMLAnchorElement>(null);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [hasOpenedMobile, setHasOpenedMobile] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const [hoveredNav, setHoveredNav] = useState<string | null>(null);
    const [hoveredSubnav, setHoveredSubnav] = useState<string | null>(null);
    const reducedMotion = useReducedMotion();
    const { isDark: dark, toggleTheme } = useThemeMode();

    const [menuLocation, setMenuLocation] = useState(location.key);
    if (menuLocation !== location.key) {
        setMenuLocation(location.key);
        setMobileOpen(false);
    }

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 24);
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    useEffect(() => {
        if (!mobileOpen) return;
        const closeOnDesktop = () => {
            if (isDesktopNavViewport()) setMobileOpen(false);
        };
        closeOnDesktop();
        window.addEventListener("resize", closeOnDesktop);
        return () => window.removeEventListener("resize", closeOnDesktop);
    }, [mobileOpen]);


    const title = pick(locale, settings?.site_title, settings?.site_title_id).trim() ||
        (locale === "id" ? "Laboratorium Jaringan Telekomunikasi" : "Telecommunication Network Laboratory");
    const shortName = settings?.short_name?.trim() || "TNL";
    const compactTitle = /\bITS\b/i.test(shortName) ? shortName : `${shortName} · ITS`;
    const brandMeta = locale === "id" ? "Departemen Teknik Elektro · ITS" : "Electrical Engineering · ITS";


    const headerRef = useRef<HTMLElement>(null);
    useEffect(() => {
        const el = headerRef.current;
        if (!el || typeof window === "undefined") return;
        const apply = () => {
            const h = Math.round(el.getBoundingClientRect().height);
            if (h > 0) document.documentElement.style.setProperty("--tnl-header-height", `${h}px`);
        };
        apply();
        if (typeof ResizeObserver === "function") {
            const ro = new ResizeObserver(apply);
            ro.observe(el);
            return () => ro.disconnect();
        }
        window.addEventListener("resize", apply);
        return () => window.removeEventListener("resize", apply);
    }, [location.pathname, location.search]);

    return (
        <>
            <header ref={headerRef} className="signal-header" data-event-portal={/^(\/activity\/events\/[^/]+(?:\/announcement)?|\/announcement\/[^/]+|\/open-house|\/news\/[^/]+)\/?$/.test(location.pathname) ? "true" : undefined} data-scrolled={scrolled ? "true" : undefined} data-testid="site-header">
                <div className="tnl-container signal-header-row">
                    <Link ref={logoRef} to="/" viewTransition className="signal-brand" title={title} data-testid="header-logo-link">
                        <LogoMark />
                        <span className="signal-brand-copy">
                            <span className="signal-brand-title">
                                <span className="signal-brand-title-full">{title}</span>
                                <span className="signal-brand-title-compact" aria-hidden="true">{compactTitle}</span>
                            </span>
                            <span className="signal-brand-meta">
                                {brandMeta}
                            </span>
                        </span>
                    </Link>
                    <nav
                        className="signal-desktop-nav signal-main-nav"
                        aria-label={locale === "id" ? "Navigasi utama" : "Main navigation"}
                        data-motion-bar={!reducedMotion ? "true" : undefined}
                        onMouseLeave={() => setHoveredNav(null)}
                    >
                        {NAV.map((item) => {
                            const isCurrent = location.pathname === item.to;
                            const showHoverPill = hoveredNav === item.key;
                            return (
                                <Link
                                    key={item.key}
                                    to={item.to}
                                    viewTransition
                                    aria-current={isCurrent ? (tab ? "location" : "page") : undefined}
                                    data-testid={`nav-${item.key.slice(4)}-link`}
                                    onMouseEnter={() => setHoveredNav(item.key)}
                                    onFocus={() => setHoveredNav(item.key)}
                                    onBlur={() => setHoveredNav(null)}
                                >
                                    {!reducedMotion && showHoverPill ? (
                                        <m.span
                                            layoutId="signal-nav-hover-pill"
                                            className="signal-nav-pill"
                                            aria-hidden="true"
                                            transition={SPRING_MICRO}
                                        />
                                    ) : null}
                                    <span className="signal-nav-label">{t(item.key)}</span>
                                    {!reducedMotion && isCurrent ? (
                                        <m.span
                                            layoutId="signal-nav-active-bar"
                                            className="signal-nav-active-bar"
                                            aria-hidden="true"
                                            transition={SPRING_MICRO}
                                        />
                                    ) : null}
                                </Link>
                            );
                        })}
                    </nav>
                    <div className="signal-header-controls">
                        <button
                            type="button"
                            onClick={() => setLocale(locale === "en" ? "id" : "en")}
                            className="signal-control signal-language"
                            aria-label={`${locale.toUpperCase()} - ${t("language")}: ${locale === "en" ? "English" : "Bahasa Indonesia"}`}
                            data-testid="language-toggle-button"
                        >
                            <Globe className="h-4 w-4" aria-hidden="true" />
                            {locale.toUpperCase()}
                        </button>
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="signal-control"
                            aria-label={dark ? t("light_mode") : t("dark_mode")}
                            data-testid="theme-toggle-button"
                        >
                            <span key={dark ? "sun" : "moon"} className="signal-icon-swap inline-flex items-center justify-center">
                                {dark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
                            </span>
                        </button>
                        <Link to={JOIN_ROUTE} viewTransition className="signal-join signal-header-join" data-testid="header-join-us-button">
                            {t("join_us")} <ArrowUpRight className="signal-join-arrow h-4 w-4" aria-hidden="true" />
                        </Link>
                        <button
                            ref={triggerRef}
                            type="button"
                            onClick={() => {
                                if (!isDesktopNavViewport()) {
                                    setHasOpenedMobile(true);
                                    setMobileOpen(true);
                                }
                            }}
                            className="signal-control signal-menu-trigger"
                            aria-label={locale === "id" ? "Buka menu navigasi" : "Open navigation menu"}
                            aria-haspopup="dialog"
                            aria-expanded={mobileOpen}
                            aria-controls={mobileOpen ? dialogId : undefined}
                            data-testid="mobile-menu-button"
                        >
                            <span>Menu</span>
                            <Menu className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </div>
                </div>
                <nav
                    className="tnl-container signal-desktop-nav signal-desktop-subnav"
                    aria-label={t("nav_activity")}
                    hidden={location.pathname !== ACTIVITY.to}
                    data-motion-bar={!reducedMotion ? "true" : undefined}
                    onMouseLeave={() => setHoveredSubnav(null)}
                >
                    {ACTIVITY.children.map((child) => {
                        const isCurrentSub = child.to === `/activity?tab=${tab}`;
                        const showSubHoverPill = hoveredSubnav === child.key;
                        return (
                            <Link
                                key={child.key}
                                to={child.to}
                                viewTransition
                                aria-current={isCurrentSub ? "page" : undefined}
                                data-testid={`nav-${child.key.slice(4)}-link`}
                                onMouseEnter={() => setHoveredSubnav(child.key)}
                                onFocus={() => setHoveredSubnav(child.key)}
                                onBlur={() => setHoveredSubnav(null)}
                            >
                                {!reducedMotion && showSubHoverPill ? (
                                    <m.span
                                        layoutId="signal-subnav-hover-pill"
                                        className="signal-nav-pill"
                                        aria-hidden="true"
                                        transition={SPRING_MICRO}
                                    />
                                ) : null}
                                <span className="signal-nav-label">{t(child.key)}</span>
                                {!reducedMotion && isCurrentSub ? (
                                    <m.span
                                        layoutId="signal-subnav-active-bar"
                                        className="signal-nav-active-bar"
                                        aria-hidden="true"
                                        transition={SPRING_MICRO}
                                    />
                                ) : null}
                            </Link>
                        );
                    })}
                </nav>
                <ReadingProgressBar />
            </header>
            {(mobileOpen || hasOpenedMobile) && (
                <MobileNav
                    open={mobileOpen}
                    id={dialogId}
                    title={title}
                    onClose={() => setMobileOpen(false)}
                    triggerRef={triggerRef}
                    desktopFocusRef={logoRef}
                />
            )}
        </>
    );
}

export interface FooterProps {
    lang?: "en" | "id";
    settings?: (Partial<SiteSettings> & {
        site_name?: { en?: string; id?: string };
        contact_email?: string;
        contact_address?: { en?: string; id?: string };
        instagram_handle?: string;
        instagram_url?: string;
        copyright?: { en?: string; id?: string };
    }) | null;
}

const FOOTER_COPY = {
    en: {
        labName: "Telecommunication Network Laboratory",
        labShortDesc:
            "Teaching, research, and network engineering innovation under the Department of Electrical Engineering, ITS Surabaya.",
        leadBefore: "Let’s build resilient ",
        leadAccent: "networks",
        leadAfter: " together.",
        reachLabel: "Write to the lab",
        exploreTitle: "Explore",
        resourcesTitle: "Lab & resources",
        verifyBadge: "Verify e-Certificate",
        backToTop: "Back to top",
        rights:
            "Department of Electrical Engineering, Institut Teknologi Sepuluh Nopember, Surabaya. All rights reserved.",
        terms: "Terms of Use",
        privacy: "Privacy Policy",
        navLinks: [
            { label: "Home", to: "/" },
            { label: "Member", to: "/member" },
            { label: "Activity", to: "/activity" },
            { label: "News", to: "/news" },
            { label: "Publications", to: "/publications" },
            { label: "Contact", to: "/contact" },
        ],
        resourceLinks: [
            { label: "Research & Testbeds", to: "/activity?tab=rd" },
            { label: "Training & Shifts", to: "/activity?tab=practicum" },
            { label: "Events & Registration", to: "/activity?tab=events" },
            { label: "Lab Equipment (B-301)", to: "/activity?tab=rd#equipment" },
            { label: "Verify Certificate", to: "/verify" },
        ],
    },
    id: {
        labName: "Laboratorium Jaringan Telekomunikasi",
        labShortDesc:
            "Pendidikan, penelitian, dan inovasi rekayasa jaringan di bawah Departemen Teknik Elektro, ITS Surabaya.",
        leadBefore: "Mari membangun ",
        leadAccent: "jaringan",
        leadAfter: " yang tangguh, bersama.",
        reachLabel: "Hubungi laboratorium",
        exploreTitle: "Jelajahi",
        resourcesTitle: "Lab & sumber daya",
        verifyBadge: "Verifikasi e-Sertifikat",
        backToTop: "Kembali ke atas",
        rights:
            "Departemen Teknik Elektro, Institut Teknologi Sepuluh Nopember, Surabaya. Hak cipta dilindungi.",
        terms: "Ketentuan Penggunaan",
        privacy: "Kebijakan Privasi",
        navLinks: [
            { label: "Beranda", to: "/" },
            { label: "Anggota", to: "/member" },
            { label: "Kegiatan", to: "/activity" },
            { label: "Berita", to: "/news" },
            { label: "Publikasi", to: "/publications" },
            { label: "Kontak", to: "/contact" },
        ],
        resourceLinks: [
            { label: "Riset & Testbed", to: "/activity?tab=rd" },
            { label: "Pelatihan & Shift", to: "/activity?tab=practicum" },
            { label: "Event & Registrasi", to: "/activity?tab=events" },
            { label: "Perangkat Lab (B-301)", to: "/activity?tab=rd#equipment" },
            { label: "Verifikasi Sertifikat", to: "/verify" },
        ],
    },
} as const;

// The closing wordmark is decorative; each letter rises on its own when the footer is reached.
const FOOTER_WORDMARK = ["T", "N", "L"] as const;

export function SiteFooter({
    lang: propLang,
    settings: propSettings,
}: FooterProps = {}) {
    const { locale } = useLocale();
    const { data: fetchedSettings } = useSettings();
    const lang = propLang ?? locale;
    const settings: FooterProps["settings"] = propSettings !== undefined ? propSettings : fetchedSettings;
    const t = FOOTER_COPY[lang];
    const title = pick(lang, settings?.site_title, settings?.site_title_id).trim() ||
        pick(lang, settings?.site_name?.en, settings?.site_name?.id).trim() || t.labName;
    const email = settings?.contact_email || settings?.contact?.email || "telconnetlab@gmail.com";
    const address = settings?.contact_address?.[lang] ||
        pick(lang, settings?.contact?.address, settings?.contact?.address_id).trim() ||
        (lang === "id"
            ? "Gedung B, Ruang B-301, Departemen Teknik Elektro, ITS, Surabaya"
            : "Building B, Room B-301, Dept. of Electrical Engineering, ITS, Surabaya");
    const instagram = parseInstagram(settings?.social?.instagram, "tnlab_its");
    const igUrl = settings?.instagram_url || instagram?.url || "https://www.instagram.com/tnlab_its/";
    const igHandle = settings?.instagram_handle || instagram?.handle || "@tnlab_its";
    const { scrollTo } = useSmoothScroll();
    const [copyrightYear] = useState(() => new Date().getFullYear());
    const footerRef = useRef<HTMLElement>(null);
    const location = useLocation();
    const reducedMotion = useReducedMotion();
    const [footerRevealed, setFooterRevealed] = useState(() => {
        if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return true;
        return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    });

    // Each [data-reveal] block pops in swiftly on viewport entry and tucks back out on exit.
    useEffect(() => {
        const root = footerRef.current;
        if (!root) return;
        const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]:not([data-revealed])"));
        const show = (element: Element) => element.setAttribute("data-revealed", "true");
        if (reducedMotion || typeof IntersectionObserver === "undefined" || targets.length === 0) {
            targets.forEach(show);
            root.dataset.footerRevealed = "true";
            return;
        }
        const remaining = new Set<Element>(targets);
        let observer: IntersectionObserver | undefined;
        const reveal = (element: Element) => {
            show(element);
            if (remaining.delete(element) && remaining.size === 0) {
                setFooterRevealed(true);
            }
        };
        const sweepPassedTargets = () => {
            for (const el of Array.from(remaining)) {
                const rect = el.getBoundingClientRect();
                if (rect && rect.bottom < 0) {
                    reveal(el);
                }
            }
        };
        const focus = (event: FocusEvent) => {
            if (!(event.target instanceof Element)) return;
            const block = event.target.closest("[data-reveal]");
            if (block && root.contains(block)) reveal(block);
        };
        try {
            observer = new IntersectionObserver(
                (entries) => {
                    for (const entry of entries) {
                        if (entry.isIntersecting || (entry.boundingClientRect?.bottom ?? 0) < 0) {
                            reveal(entry.target);
                            sweepPassedTargets();
                        } else if ((entry.boundingClientRect?.top ?? 0) > (window.innerHeight || 800)) {
                            entry.target.removeAttribute("data-revealed");
                        }
                    }
                },
                { threshold: 0.08, rootMargin: "0px" },
            );
            targets.forEach((element) => observer!.observe(element));
            // Content is visible unless observation has actually started successfully.
            root.dataset.footerRevealReady = "true";
            root.addEventListener("focus", focus, true);
        } catch {
            observer?.disconnect();
            targets.forEach(show);
            root.dataset.footerRevealed = "true";
        }
        return () => {
            observer?.disconnect();
            root.removeEventListener("focus", focus, true);
            delete root.dataset.footerRevealReady;
        };
    }, [reducedMotion]);

    // A soft gold light follows the cursor across the footer; it is skipped for touch and reduced motion.
    useEffect(() => {
        const root = footerRef.current;
        if (!root || reducedMotion || !window.matchMedia?.("(pointer: fine)").matches) return;
        let frame = 0;
        let point: { x: number; y: number } | null = null;
        let box: DOMRect | null = null;
        const invalidateBox = () => {
            box = null;
        };
        const refreshBox = () => {
            box = root.getBoundingClientRect();
        };
        const paint = () => {
            frame = 0;
            if (!point) return;
            const currentBox = box ?? root.getBoundingClientRect();
            box = currentBox;
            root.style.setProperty("--glow-x", `${point.x - currentBox.left}px`);
            root.style.setProperty("--glow-y", `${point.y - currentBox.top}px`);
        };
        const move = (event: PointerEvent) => {
            if (event.pointerType === "touch") return;
            point = { x: event.clientX, y: event.clientY };
            if (!frame) frame = requestAnimationFrame(paint);
        };
        root.addEventListener("pointerenter", refreshBox, { passive: true });
        root.addEventListener("pointermove", move, { passive: true });
        window.addEventListener("resize", invalidateBox, { passive: true });
        window.addEventListener("scroll", invalidateBox, { passive: true });
        return () => {
            root.removeEventListener("pointerenter", refreshBox);
            root.removeEventListener("pointermove", move);
            window.removeEventListener("resize", invalidateBox);
            window.removeEventListener("scroll", invalidateBox);
            if (frame) cancelAnimationFrame(frame);
            root.style.removeProperty("--glow-x");
            root.style.removeProperty("--glow-y");
        };
    }, [reducedMotion]);

    // Scroll-linked wordmark fallback for browsers without CSS view() timelines.
    useEffect(() => {
        const root = footerRef.current;
        if (!root || reducedMotion || typeof IntersectionObserver === "undefined") return;
        const supportsViewTimeline =
            typeof CSS !== "undefined" &&
            typeof CSS.supports === "function" &&
            CSS.supports("(animation-timeline: view()) and (animation-range: entry)");
        if (supportsViewTimeline) return;
        let active = true;
        let observer: IntersectionObserver | undefined;
        root.style.removeProperty("--wordmark-progress");
        try {
            observer = new IntersectionObserver(
                (entries) => {
                    if (!active) return;
                    for (const entry of entries) {
                        const viewportH = window.innerHeight || 800;
                        const rootH = entry.rootBounds?.height || viewportH;
                        const boxH = entry.boundingClientRect.height || rootH;
                        const maxRatio = Math.min(1, rootH / boxH);
                        const nonScrollable = document.documentElement.scrollHeight <= viewportH + 2;
                        const footerFullyInView = entry.boundingClientRect.bottom <= viewportH + 24;
                        const settledByRatio = entry.intersectionRatio >= maxRatio * 0.6;
                        const progress = (nonScrollable || footerFullyInView || settledByRatio)
                            ? 1
                            : Math.min(1, Math.max(0, entry.intersectionRatio / (maxRatio * 0.6)));
                        root.style.setProperty("--wordmark-progress", progress.toFixed(3));
                    }
                },
                { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
            );
            root.dataset.wordmarkScrollFallback = "true";
            observer.observe(root);
        } catch {
            observer?.disconnect();
            delete root.dataset.wordmarkScrollFallback;
            root.style.removeProperty("--wordmark-progress");
        }
        return () => {
            active = false;
            observer?.disconnect();
            delete root.dataset.wordmarkScrollFallback;
            root.style.removeProperty("--wordmark-progress");
        };
    }, [reducedMotion]);

    // Short or initially visible pages can stall CSS view() timelines at opacity: 0;
    // mark the wordmark settled immediately when the footer starts in view or the page cannot scroll.
    useEffect(() => {
        const root = footerRef.current;
        if (!root) return;
        if (reducedMotion) {
            delete root.dataset.wordmarkSettled;
            return;
        }
        const evaluate = (forceReset: boolean) => {
            const viewportHeight = window.innerHeight || 800;
            const nonScrollable = document.documentElement.scrollHeight <= viewportHeight + 2;
            const initiallyInView = window.scrollY <= 2 && root.getBoundingClientRect().top < viewportHeight;
            if (nonScrollable || initiallyInView) {
                root.dataset.wordmarkSettled = "true";
            } else if (forceReset || window.scrollY <= 2) {
                delete root.dataset.wordmarkSettled;
            }
        };
        evaluate(true);
        const frame = window.requestAnimationFrame(() => evaluate(true));
        const onResize = () => evaluate(false);
        window.addEventListener("resize", onResize, { passive: true });
        const resizeObserver = typeof ResizeObserver === "function"
            ? new ResizeObserver(onResize)
            : undefined;
        if (document.body) resizeObserver?.observe(document.body);
        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener("resize", onResize);
            resizeObserver?.disconnect();
        };
    }, [reducedMotion, location.pathname, location.search]);

    return (
        <footer
            ref={footerRef}
            className="signal-footer"
            data-footer-revealed={footerRevealed ? "true" : "false"}
            data-testid="site-footer"
        >
            <div className="signal-footer-wordmark" aria-hidden="true" data-testid="footer-wordmark">
                {FOOTER_WORDMARK.map((letter, index) => (
                    <span key={letter} className="signal-footer-letter" style={{ "--letter-index": index } as CSSProperties}>{letter}</span>
                ))}
            </div>
            <div className="tnl-container">
                <div className="signal-footer-top-row">
                    <div className="signal-footer-lead" data-reveal>
                        <Link to="/" viewTransition className="signal-footer-home" data-testid="footer-brand">
                            <span className="signal-footer-mark" aria-hidden="true">
                                <TnlLogo variant="light" className="h-6 w-6" />
                            </span>
                            <span className="signal-footer-name">{title}</span>
                        </Link>
                        <h2 className="signal-footer-statement">
                            {t.leadBefore}<em>{t.leadAccent}</em>{t.leadAfter}
                        </h2>
                        <a href={`mailto:${email}`} className="signal-footer-mail" data-testid="footer-email-link">
                            <span>{email}</span>
                            <ArrowUpRight className="signal-footer-mail-arrow h-5 w-5" aria-hidden="true" />
                        </a>

                    <p className="signal-footer-address">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        <span data-testid="footer-address">{address}</span>
                    </p>
                    </div>

                    <nav className="signal-footer-group" aria-label={t.exploreTitle} data-reveal>
                        <h3 className="signal-footer-group-label">{t.exploreTitle}</h3>
                        <ul>
                            {t.navLinks.map((item) => (
                                <li key={item.to}>
                                    <Link
                                        to={item.to}
                                        viewTransition
                                        className="signal-footer-link"
                                        data-testid={`footer-${item.to === "/" ? "home" : item.to.slice(1)}-link`}
                                    >
                                        {item.label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>

                    <nav className="signal-footer-group" aria-label={t.resourcesTitle} data-reveal>
                        <h3 className="signal-footer-group-label">{t.resourcesTitle}</h3>
                        <ul>
                            {t.resourceLinks.map((item) => (
                                <li key={item.to}>
                                    <Link to={item.to} viewTransition className="signal-footer-link">
                                        {item.label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                </div>

                <div className="signal-footer-utility" data-reveal>
                    <p className="signal-footer-institution" data-testid="footer-institution-line">
                        © {copyrightYear} {lang === "id" ? "Departemen Teknik Elektro, ITS Surabaya." : "Department of Electrical Engineering, ITS Surabaya."}
                    </p>                    <a
                        href={igUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Instagram ${igHandle}`}
                        className="signal-footer-icon-link"
                        data-testid="footer-instagram-link"
                    >
                        <Instagram className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{igHandle}</span>
                    </a>
                    <div className="signal-footer-legal">
                        <Link to="/terms" viewTransition className="signal-footer-link" data-testid="footer-terms-link">{t.terms}</Link>
                        <Link to="/privacy" viewTransition className="signal-footer-link" data-testid="footer-privacy-link">{t.privacy}</Link>
                    </div>
                    <button type="button" className="signal-footer-top" onClick={() => scrollTo(0, {
                        duration: 0.8,
                        immediate: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
                    })} data-testid="footer-back-to-top-button">
                        <span>{t.backToTop}</span>
                        <span className="signal-footer-top-icon" aria-hidden="true">
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                    </button>
                </div>
            </div>
        </footer>
    );
}

// The label has to match the destination: "Register now" is only honest when the
// button actually opens a registration page. An announcement whose CMS label was
// left blank must not promise sign-ups on a page that has none.
export function isRegistrationTarget(target: string): boolean {
    const [rawPath, query = ""] = (target || "").split(/[?#]/, 2);
    const path = rawPath.replace(/\/+$/, "") || "/";
    if (/^\/activity\/events\/[^/]+$/i.test(path)) return true;
    if (/^\/activity$/i.test(path)) {
        const tab = new URLSearchParams(query).get("tab");
        return !tab || tab === "events";
    }
    return /^\/(?:events|join|open-house)(?:\/|$)/i.test(path);
}

export function getLatestPublishedEvent(events: LabEvent[] | undefined): LabEvent | undefined {
    const timestamp = (value?: string | null) => {
        const raw = value?.trim() || "";
        const utc = raw.includes("T") && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? `${raw}Z` : raw;
        const time = Date.parse(utc);
        return Number.isFinite(time) ? time : 0;
    };
    let latest: LabEvent | undefined;
    let latestTime = -Infinity;
    for (const event of Array.isArray(events) ? events : []) {
        if (event.status !== "published") continue;
        const time = timestamp(event.created_at) || timestamp(event.start_date);
        if (!latest || time > latestTime || (time === latestTime && event.id > latest.id)) {
            latest = event;
            latestTime = time;
        }
    }
    return latest;
}

export function AnnouncementPopup({ onOpenChange }: { onOpenChange?: (open: boolean) => void } = {}) {
    const { t, locale } = useLocale();
    const reducedMotion = useReducedMotion();
    const { data: settings } = useSettings();
    const { data: events } = useEvents();
    const announcement = settings?.announcement;
    const automatic = announcement?.source !== "manual";
    const latestEvent = automatic ? getLatestPublishedEvent(events) : undefined;
    const enabled = Boolean(announcement?.enabled && (!automatic || latestEvent));
    const key = enabled ? `tnl-announcement-${announcement!.version}${latestEvent ? `-event-${latestEvent.id}` : ""}` : "";
    const [openKey, setOpenKey] = useState("");
    const [previousAnnouncement, setPreviousAnnouncement] = useState(key);
    if (previousAnnouncement !== key) {
        setPreviousAnnouncement(key);
        setOpenKey("");
    }
    const open = Boolean(enabled && key && openKey === key);
    // The shell needs to know when this surface is up so the registration bar never
    // competes for the same fixed bottom space.
    const onOpenChangeRef = useRef(onOpenChange);
    useLayoutEffect(() => { onOpenChangeRef.current = onOpenChange; });
    const dialogRef = useRef<HTMLDivElement>(null);
    const show = useCallback((next: boolean) => {
        setOpenKey(next ? key : "");
        onOpenChangeRef.current?.(next);
    }, [key]);
    // A floating card is not a dialog: it must never swallow Escape, block the
    // page behind it, or blur the content the visitor came for.
    const asCard = announcement?.style === "card";

    useEffect(() => {
        onOpenChangeRef.current?.(false);
        if (!enabled || !key) return;
        try {
            if (localStorage.getItem(key) === "dismissed") return;
        } catch {}
        const timer = window.setTimeout(() => show(true), 900);
        return () => window.clearTimeout(timer);
    }, [enabled, key, show]);

    const dismiss = useCallback(() => {
        try {
            if (key) localStorage.setItem(key, "dismissed");
        } catch {}
        show(false);
    }, [key, show]);

    // The modal surface shares the admin dialogs' focus trap: Tab cycles inside
    // the panel, Escape dismisses, and focus returns to the opener. A floating
    // card stays out of the trap — it must never swallow Escape or block the
    // page behind it.
    useFocusTrap(open && !asCard && Boolean(announcement?.enabled), dialogRef, { onEscape: dismiss });

    const ctaTarget = latestEvent
        ? `/activity/events/${encodeURIComponent(latestEvent.slug || latestEvent.id)}`
        : announcement?.url || "/activity?tab=events";
    const registrationTarget = isRegistrationTarget(ctaTarget);
    const targetPath = ctaTarget.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
    const eventSlug = targetPath.match(/^\/(?:activity\/events|events)\/([^/]+)$/i)?.[1];
    const publicEvents = Array.isArray(events) ? events : [];
    const selectedEvent = latestEvent ?? publicEvents.find((event) => event.status === "published" && (
        eventSlug
            ? event.slug === eventSlug || event.id === eventSlug || encodeURIComponent(event.slug || "") === eventSlug || encodeURIComponent(event.id) === eventSlug
            : targetPath === "/open-house"
                ? event.slug === "open-house-tnl"
                : ["/activity", "/events", "/join"].includes(targetPath)
                    ? event.slug === "open-house-tnl"
                    : false
    )) ?? (!eventSlug && targetPath !== "/open-house" && ["/activity", "/events", "/join"].includes(targetPath)
        ? publicEvents.find((event) => event.status === "published")
        : undefined);
    // A registration CTA is only meaningful when its selected event can accept
    // registrations or waitlist entries.
    const registration = selectedEvent ? getRegistrationState(selectedEvent) : undefined;
    const closedRegistration = registrationTarget && (!registration || registration.closed);
    const ctaLabel =
        (!automatic && announcement && pick(locale, announcement.cta_label, announcement.cta_label_id)) ||
        (!registrationTarget || closedRegistration ? t("read_more") : registration?.waitlist
            ? (locale === "id" ? "Daftar Tunggu" : "Join Waitlist")
            : t("register_now"));
    const title = latestEvent ? pick(locale, latestEvent.title, latestEvent.title_id) : (announcement ? pick(locale, announcement.title, announcement.title_id) : "");
    const body = latestEvent ? pick(locale, latestEvent.description, latestEvent.description_id) : (announcement ? pick(locale, announcement.body, announcement.body_id) : "");

    const enterTransition = reducedMotion ? { duration: 0 } : { duration: 0.28, ease: SIGNAL_EASE };
    const exitTransition = reducedMotion ? { duration: 0 } : { duration: SIGNAL_DUR_LEAVE, ease: SIGNAL_EASE_LEAVE };
    const backdropTransition = reducedMotion ? { duration: 0 } : { duration: 0.22, ease: SIGNAL_EASE };

    // One continuous editorial surface — no hard two-tone split, one accent rule.
    const panel = (
        <m.div
            initial={reducedMotion ? false : { opacity: 0, y: SIGNAL_RISE, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ ...(reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }), transition: exitTransition }}
            transition={enterTransition}
            className={`tnl-announcement-panel relative z-10 w-full max-w-[460px] rounded-2xl border border-[var(--tnl-border)] bg-[var(--tnl-surface)] shadow-2xl ${asCard ? "tnl-announcement-card-panel" : "tnl-announcement-modal-panel"}`}
            data-lenis-prevent
            // The shared focus trap suppresses native focus scrolling.
            onFocusCapture={(event) => event.target.scrollIntoView?.({ block: "nearest", inline: "nearest" })}
        >
            <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ background: "linear-gradient(90deg, var(--gsm-primary, var(--tnl-green)), var(--gsm-accent))" }}
            />

            <div className="tnl-announcement-header flex items-start justify-between gap-4 px-5 pt-5 sm:px-7 sm:pt-6">
                <span className="tnl-announcement-badge tnl-mono-label inline-flex items-center gap-2 rounded-full border border-[var(--tnl-border)] bg-[var(--tnl-surface-2)] px-2.5 py-1 font-bold uppercase text-[var(--tnl-body)]">
                    <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--tnl-green)]" />
                    <span className="tnl-announcement-badge-text">{t("announcement")}</span>
                </span>
                <button
                    type="button"
                    onClick={dismiss}
                    aria-label={pick(locale, "Close announcement", "Tutup pengumuman")}
                    className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--tnl-body)] transition-colors hover:bg-[var(--tnl-surface-2)] hover:text-[var(--tnl-heading)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-link)]"
                    data-testid="announcement-close-button"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>

            <div className="tnl-announcement-content px-5 pb-5 pt-4 sm:px-7 sm:pb-7">
                <h2
                    id="announcement-title"
                    className="text-xl font-semibold leading-snug tracking-tight text-[var(--tnl-heading)]"
                >
                    {title}
                </h2>
                {body && (
                    <p className="mt-3 text-sm leading-relaxed text-[var(--tnl-body)]">
                        {body}
                    </p>
                )}

                <div className="tnl-announcement-actions mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
                    <button
                        type="button"
                        onClick={dismiss}
                        className="tnl-btn tnl-btn-outline w-full sm:w-auto"
                        data-testid="announcement-dismiss-button"
                    >
                        {t("dismiss")}
                    </button>
                    <Link
                        to={ctaTarget}
                        onClick={dismiss}
                        viewTransition
                        className="tnl-btn tnl-btn-primary inline-flex w-full items-center justify-center gap-1.5 sm:w-auto"
                        data-testid="announcement-cta-button"
                    >
                        <span>{ctaLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </Link>
                </div>
            </div>
        </m.div>
    );

    const shown = Boolean(announcement?.enabled && open);

    return (
        <AnimatePresence>
            {shown ? (
                asCard ? (
                    <aside
                        key="announcement-card"
                        className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[95] flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6"
                        aria-live="polite"
                        data-testid="announcement-popup"
                        data-announcement-style="card"
                    >
                        <div className="tnl-announcement-card-wrapper pointer-events-auto w-full max-w-[360px] sm:max-w-[400px]">
                            {panel}
                        </div>
                    </aside>
                ) : (
                    <div
                        key="announcement-modal"
                        ref={dialogRef}
                        className="tnl-announcement-modal fixed inset-0 z-[100] flex items-end justify-center p-4 sm:items-center"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="announcement-title"
                        data-testid="announcement-popup"
                        data-announcement-style="modal"
                        data-lenis-prevent
                    >
                        <m.div
                            initial={reducedMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0, transition: exitTransition }}
                            transition={backdropTransition}
                            className="absolute inset-0 bg-black/45 backdrop-blur-[3px]"
                            onClick={dismiss}
                            aria-hidden="true"
                        />
                        {panel}
                    </div>
                )
            ) : null}
        </AnimatePresence>
    );
}

export function MobileRegistrationBar({ announcementOpen = false }: { announcementOpen?: boolean } = {}) {
    const location = useLocation();
    const { t, locale } = useLocale();
    const reducedMotion = useReducedMotion();
    const { data: events } = useEvents();
    const [dismissed, setDismissed] = useState(() => {
        try {
            return sessionStorage.getItem("tnl-dismiss-reg-bar") === "true";
        } catch {
            return false;
        }
    });
    const barRef = useRef<HTMLElement>(null);
    const suppressed =
        dismissed ||
        announcementOpen ||
        location.pathname === "/open-house" ||
        (location.pathname === "/activity" && new URLSearchParams(location.search).get("tab") === "events") ||
        location.pathname.startsWith("/activity/events/") ||
        location.pathname.startsWith("/announcement/") ||
        location.pathname.startsWith("/admin");
    const list = events ?? [];
    const openEvents = list.filter((e) => e.status === "published" && !getRegistrationState(e).closed);
    const activeEvent = openEvents.find((e) => e.slug === "open-house-tnl") ?? openEvents[0];
    const visible = !suppressed && !!activeEvent;
    const eventTitle = activeEvent ? pick(locale, activeEvent.title, activeEvent.title_id) || "Open House TNL" : "";

    useLayoutEffect(() => {
        const bar = barRef.current;
        if (!visible || !bar) return;
        const root = document.documentElement;
        const property = "--tnl-registration-bar-height";
        const previous = root.style.getPropertyValue(property);
        const priority = root.style.getPropertyPriority(property);
        let disposed = false;
        // Include the real safe-area padding and enlarged/localized text. Hidden
        // desktop bars measure zero, so they never leave an empty mobile spacer.
        const measure = () => {
            if (!disposed) root.style.setProperty(property, `${Math.ceil(bar.getBoundingClientRect().height)}px`);
        };
        measure();
        const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
        observer?.observe(bar);
        window.addEventListener("resize", measure);
        document.fonts?.addEventListener("loadingdone", measure);
        void document.fonts?.ready.then(measure);
        return () => {
            disposed = true;
            observer?.disconnect();
            window.removeEventListener("resize", measure);
            document.fonts?.removeEventListener("loadingdone", measure);
            if (previous) root.style.setProperty(property, previous, priority);
            else root.style.removeProperty(property);
        };
    }, [visible, locale, eventTitle]);

    const targetUrl = activeEvent
        ? (activeEvent.slug === "open-house-tnl"
            ? "/open-house"
            : `/activity/events/${encodeURIComponent(activeEvent.slug || activeEvent.id)}`)
        : "/open-house";

    const handleDismiss = () => {
        setDismissed(true);
        try {
            sessionStorage.setItem("tnl-dismiss-reg-bar", "true");
        } catch {}
    };

    return (
        <AnimatePresence>
            {visible && activeEvent ? (
                <m.aside
                    key="mobile-registration-bar"
                    ref={barRef}
                    initial={reducedMotion ? false : { opacity: 0, y: SIGNAL_RISE }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{
                        ...(reducedMotion ? { opacity: 0 } : { opacity: 0, y: SIGNAL_RISE }),
                        transition: reducedMotion ? { duration: 0 } : { duration: SIGNAL_DUR_LEAVE, ease: SIGNAL_EASE_LEAVE },
                    }}
                    transition={reducedMotion ? { duration: 0 } : { duration: 0.28, ease: SIGNAL_EASE }}
                    aria-label={t("registration_bar_aria")}
                    className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--tnl-inverse-border)] bg-[var(--gsm-obsidian)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl sm:hidden"
                    data-testid="mobile-registration-bar"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-1 basis-24 flex-col pr-1">
                            <span className="tnl-eyebrow text-xs text-[var(--tnl-inverse-muted)] flex items-center gap-1.5 font-bold">
                                <span className="h-2 w-2 rounded-full bg-[var(--gsm-emerald)] animate-pulse" aria-hidden="true" />
                                {getRegistrationState(activeEvent).waitlist
                                    ? (locale === "id" ? "Daftar tunggu terbuka" : "Waitlist open")
                                    : t("reg_open")}
                            </span>
                            <p className="truncate text-xs font-semibold text-[var(--tnl-inverse-foreground)] mt-0.5">
                                {eventTitle}
                            </p>
                        </div>
                        <div className="flex max-w-full flex-wrap items-center gap-2">
                            <Link
                                to={targetUrl}
                                className="inline-flex min-h-[max(2.75rem,44px)] items-center justify-center rounded-lg px-3.5 py-2 text-xs font-bold transition-transform active:scale-95 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-inverse-foreground)]"
                                style={{
                                    background: "var(--gsm-primary)",
                                    color: "var(--tnl-inverse-foreground)",
                                }}
                                data-testid="mobile-reg-cta-button"
                            >
                                {getRegistrationCopy(activeEvent, locale).label} →
                            </Link>
                            <button
                                type="button"
                                onClick={handleDismiss}
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--tnl-inverse-muted)] hover:text-[var(--tnl-inverse-foreground)] hover:bg-[var(--tnl-inverse-border)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-inverse-foreground)]"
                                aria-label={t("registration_bar_close")}
                                data-testid="mobile-reg-close-button"
                            >
                                <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                </m.aside>
            ) : null}
        </AnimatePresence>
    );
}
