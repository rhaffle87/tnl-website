// Public site shell: locale provider, chrome, announcement popup, SEO head tags,
// and the maintenance notice. Renders fully without a backend.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AnnouncementPopup, MobileRegistrationBar, SiteFooter, SiteHeader } from "@/components/site/Chrome";
import { BackToTop } from "@/components/site/BackToTop";
import { ReadingProgressBar } from "@/components/site/ReadingProgressBar";
import { SmoothScrollProvider } from "@/components/site/SmoothScrollProvider";
import { useSignalScrollReveal } from "@/lib/motion/reveal";
import { LOCALE_STORAGE_KEY, LocaleContext, STRINGS, pick, useLocale, type Locale, type StringKey } from "@/lib/i18n/i18n";
import { useApplyThemeTokens, useThemeMode } from "@/lib/theme/theme";
import { useEvent, usePage, usePagePreview, usePost, useSettings } from "@/lib/api/hooks";
import { ApiError } from "@/lib/api/api";

const ROUTE_META: Record<string, { titleId: string; titleEn: string; descId: string; descEn: string }> = {
    "/": {
        titleId: "Laboratorium Jaringan Telekomunikasi — Institut Teknologi Sepuluh Nopember",
        titleEn: "Telecommunication Network Laboratory — Institut Teknologi Sepuluh Nopember",
        descId: "Laboratorium Jaringan Telekomunikasi (TNL) Departemen Teknik Elektro FTEIC ITS Surabaya. Riset, praktikum, pelatihan, dan inovasi jaringan modern.",
        descEn: "Telecommunication Network Laboratory (TNL), Department of Electrical Engineering, ITS Surabaya. Research, practicum, and network engineering.",
    },
    "/member": {
        titleId: "Tim & Peneliti — Laboratorium Jaringan Telekomunikasi ITS",
        titleEn: "People & Researchers — Telecommunication Network Laboratory ITS",
        descId: "Profil dosen pembina, asisten laboratorium, dan alumni Laboratorium Jaringan Telekomunikasi Teknik Elektro ITS Surabaya.",
        descEn: "Faculty advisors, laboratory assistants, and alumni of the Telecommunication Network Laboratory, ITS Surabaya.",
    },
    "/activity": {
        titleId: "Aktivitas & Fasilitas — Laboratorium Jaringan Telekomunikasi ITS",
        titleEn: "Activities & Facilities — Telecommunication Network Laboratory ITS",
        descId: "Kegiatan riset, praktikum jaringan telekomunikasi, fasilitas testbed B-301, dan sertifikasi industri di Lab TNL ITS.",
        descEn: "Research activities, network engineering practicum, B-301 testbed facilities, and industrial certifications.",
    },
    "/open-house": {
        titleId: "Pendaftaran Open House TNL 2026 — Laboratorium Jaringan Telekomunikasi ITS",
        titleEn: "TNL Open House 2026 Registration — Telecommunication Network Laboratory ITS",
        descId: "Pendaftaran Open House Laboratorium Jaringan Telekomunikasi ITS. Eksplorasi fasilitas testbed, riset telekomunikasi, dan konsultasi asisten lab.",
        descEn: "Register for TNL Open House 2026. Explore laboratory testbed facilities, research initiatives, and talk with lab assistants.",
    },
    "/news": {
        titleId: "Berita & Pengumuman — Laboratorium Jaringan Telekomunikasi ITS",
        titleEn: "News & Announcements — Telecommunication Network Laboratory ITS",
        descId: "Kabar terbaru seputar riset, pengumuman praktikum, open recruitment asisten, dan prestasi Lab TNL ITS.",
        descEn: "Latest updates on telecommunications research, practicum schedules, recruitment, and lab achievements.",
    },
    "/publications": {
        titleId: "Publikasi Ilmiah — Laboratorium Jaringan Telekomunikasi ITS",
        titleEn: "Scientific Publications — Telecommunication Network Laboratory ITS",
        descId: "Daftar publikasi jurnal, prosiding konferensi internasional IEEE/Scopus oleh peneliti Lab TNL ITS.",
        descEn: "Academic journals, IEEE conference proceedings, and research papers from TNL researchers.",
    },
    "/contact": {
        titleId: "Kontak & Lokasi — Laboratorium Jaringan Telekomunikasi ITS",
        titleEn: "Contact & Location — Telecommunication Network Laboratory ITS",
        descId: "Hubungi Laboratorium Jaringan Telekomunikasi ITS. Ruang B-301 Gedung B Lantai 3 Teknik Elektro ITS Surabaya.",
        descEn: "Contact Telecommunication Network Laboratory ITS. Room B-301, 3rd Floor Electrical Engineering Building, ITS Surabaya.",
    },
    "/verify": {
        titleId: "Verifikasi e-Sertifikat — Laboratorium Jaringan Telekomunikasi ITS",
        titleEn: "Verify e-Certificate — Telecommunication Network Laboratory ITS",
        descId: "Sistem validasi keaslian sertifikat kegiatan, pelatihan, dan praktikum resmi dari Laboratorium Jaringan Telekomunikasi ITS.",
        descEn: "Authenticity validation system for official activity, training, and practicum certificates issued by Telecommunication Network Laboratory ITS.",
    },
    "/terms": {
        titleId: "Ketentuan Penggunaan — Laboratorium Jaringan Telekomunikasi ITS",
        titleEn: "Terms of Use — Telecommunication Network Laboratory ITS",
        descId: "Ketentuan hukum penggunaan situs, modul praktikum, dan portal verifikasi sertifikat Laboratorium Jaringan Telekomunikasi ITS.",
        descEn: "Terms and conditions of using the Telecommunication Network Laboratory ITS website, practicum modules, and certificate verification portals.",
    },
    "/privacy": {
        titleId: "Kebijakan Privasi (UU PDP No. 27/2022) — Laboratorium Jaringan Telekomunikasi ITS",
        titleEn: "Privacy Policy (Indonesian PDP Law) — Telecommunication Network Laboratory ITS",
        descId: "Kebijakan perlindungan data pribadi sesuai UU No. 27 Tahun 2022 (UU PDP) di Laboratorium Jaringan Telekomunikasi ITS.",
        descEn: "Comprehensive personal data protection policy under Indonesian Law No. 27/2022 (UU PDP) at Telecommunication Network Laboratory ITS.",
    },
};

function useHeadTags() {
    const { data: settings } = useSettings();
    const location = useLocation();
    const { locale } = useLocale();
    const postSlug = routeSlug(location.pathname, /^\/news\/([^/]+)\/?$/);
    const announcementSlug = routeSlug(location.pathname, /^\/activity\/events\/([^/]+)\/announcement\/?$/)
        || routeSlug(location.pathname, /^\/announcement\/([^/]+)\/?$/);
    const eventSlug = routeSlug(location.pathname, /^\/activity\/events\/([^/]+)\/?$/) || announcementSlug;
    const pageSlug = routeSlug(location.pathname, /^\/p\/([^/]+)\/?$/);
    const isPreview = new URLSearchParams(location.search).has("preview");
    const previewId = pageSlug ? new URLSearchParams(location.search).get("preview") || undefined : undefined;
    const postQuery = usePost(postSlug);
    const eventQuery = useEvent(eventSlug);
    const pageQuery = usePage(pageSlug, { enabled: !previewId });
    const previewQuery = usePagePreview(pageSlug, previewId);
    const dynamicQuery = postSlug ? postQuery : eventSlug ? eventQuery : pageSlug ? (previewId ? previewQuery : pageQuery) : undefined;
    const dynamicError = dynamicQuery?.error;
    const dynamicIsError = dynamicQuery?.isError;

    useEffect(() => {
        if (!settings) return;
        const dynamicLoading = postSlug
            ? postQuery.isLoading && !postQuery.data
            : eventSlug
                ? eventQuery.isLoading && !eventQuery.data
                : pageSlug && (previewId ? previewQuery.isLoading && !previewQuery.data : pageQuery.isLoading && !pageQuery.data);
        if (dynamicLoading) return;

        const dynamicPage = previewId ? previewQuery.data : pageQuery.data;
        const missingContent = dynamicIsError && dynamicError instanceof ApiError && dynamicError.status === 404;
        const unavailableContent = dynamicIsError && !missingContent;
        const certificateDetail = /^\/verify\/[^/]+\/?$/.test(location.pathname);
        const normalizedPath = location.pathname.replace(/\/+$/, "") || "/";
        const unknownRoute = !ROUTE_META[normalizedPath] && !postSlug && !eventSlug && !pageSlug && !certificateDetail;
    const localeDefaultTitleId = settings?.site_title_id || settings?.site_title;
    const localeDefaultTitleEn = settings?.site_title || settings?.site_title_id;
    const localeDefaultDescId = pick("id", settings?.seo?.default_description, settings?.seo?.default_description_id) || "";
    const localeDefaultDescEn = pick("en", settings?.seo?.default_description, settings?.seo?.default_description_id) || "";
    const metaInfo = postSlug && postQuery.data ? {
        titleId: postQuery.data.seo?.title || `${pick("id", postQuery.data.title, postQuery.data.title_id)} — Kabar Lab TNL ITS`,
        titleEn: postQuery.data.seo?.title || `${pick("en", postQuery.data.title, postQuery.data.title_id)} — TNL ITS News`,
        descId: postQuery.data.seo?.description || pick("id", postQuery.data.excerpt, postQuery.data.excerpt_id) || localeDefaultDescId,
        descEn: postQuery.data.seo?.description || pick("en", postQuery.data.excerpt, postQuery.data.excerpt_id) || localeDefaultDescEn,
    } : eventSlug && eventQuery.data ? {
        titleId: announcementSlug
            ? `${pick("id", eventQuery.data.announcement_title, eventQuery.data.announcement_title_id) || "Pengumuman Hasil Seleksi"} — ${pick("id", eventQuery.data.title, eventQuery.data.title_id)} — Laboratorium Jaringan Telekomunikasi ITS`
            : `${pick("id", eventQuery.data.title, eventQuery.data.title_id)} — Laboratorium Jaringan Telekomunikasi ITS`,
        titleEn: announcementSlug
            ? `${pick("en", eventQuery.data.announcement_title, eventQuery.data.announcement_title_id) || "Selection Results Announcement"} — ${pick("en", eventQuery.data.title, eventQuery.data.title_id)} — Telecommunication Network Laboratory ITS`
            : `${pick("en", eventQuery.data.title, eventQuery.data.title_id)} — Telecommunication Network Laboratory ITS`,
        descId: (announcementSlug ? pick("id", eventQuery.data.announcement_intro, eventQuery.data.announcement_intro_id) : undefined) || pick("id", eventQuery.data.description, eventQuery.data.description_id) || localeDefaultDescId,
        descEn: (announcementSlug ? pick("en", eventQuery.data.announcement_intro, eventQuery.data.announcement_intro_id) : undefined) || pick("en", eventQuery.data.description, eventQuery.data.description_id) || localeDefaultDescEn,
    } : pageSlug && dynamicPage ? {
        titleId: `${pick("id", dynamicPage.title, dynamicPage.title_id)} — Laboratorium Jaringan Telekomunikasi ITS`,
        titleEn: `${pick("en", dynamicPage.title, dynamicPage.title_id)} — Telecommunication Network Laboratory ITS`,
        descId: pick("id", dynamicPage.meta_description, dynamicPage.meta_description_id) || localeDefaultDescId,
        descEn: pick("en", dynamicPage.meta_description, dynamicPage.meta_description_id) || localeDefaultDescEn,
    } : ROUTE_META[normalizedPath] || {
        titleId: localeDefaultTitleId,
        titleEn: localeDefaultTitleEn,
        descId: localeDefaultDescId,
        descEn: localeDefaultDescEn,
    };

        const pageTitle = missingContent || unknownRoute
            ? locale === "id" ? "Halaman Tidak Ditemukan — TNL ITS" : "Page Not Found — TNL ITS"
            : unavailableContent ? locale === "id" ? "TNL ITS — Sementara Tidak Tersedia" : "TNL ITS — Temporarily Unavailable"
            : locale === "id" ? metaInfo.titleId : metaInfo.titleEn;
        const pageDesc = missingContent || unknownRoute
            ? locale === "id" ? "Halaman yang Anda cari tidak tersedia." : "The requested page is not available."
            : unavailableContent ? locale === "id" ? "Silakan coba lagi nanti." : "Please try again later."
            : locale === "id" ? metaInfo.descId : metaInfo.descEn;

        document.title = pageTitle;

        const ensure = (selector: string, create: () => HTMLElement): HTMLElement => {
            const matches = document.head.querySelectorAll<HTMLElement>(selector);
            let el = matches[0];
            matches.forEach((node, index) => { if (index > 0) node.remove(); });
            if (!el) {
                el = create();
                document.head.appendChild(el);
            }
            return el;
        };

        const metaDesc = ensure('meta[name="description"]', () => {
            const m = document.createElement("meta");
            m.setAttribute("name", "description");
            return m;
        });
        metaDesc.setAttribute("content", pageDesc);

        // Canonical URL
        const canonicalOrigin = new URL(
            document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href || "https://labtnl.site",
        ).origin;
        const basePath = import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL.slice(0, -1) : import.meta.env.BASE_URL;
        const eventIdentifier = eventQuery.data?.slug || eventQuery.data?.id;
        const publishedPath = eventSlug && eventIdentifier
            ? announcementSlug
                ? `/activity/events/${encodeURIComponent(eventIdentifier)}/announcement`
                : `/activity/events/${encodeURIComponent(eventIdentifier)}`
            : postSlug && postQuery.data?.slug
                ? `/news/${encodeURIComponent(postQuery.data.slug)}`
                : normalizedPath;
        const systemSlug = pageSlug && ["home", "member", "activity", "news", "publications", "contact", "terms", "privacy"].includes(pageSlug) ? pageSlug : undefined;
        const canonicalPath = `${basePath}${systemSlug ? systemSlug === "home" ? "/" : `/${systemSlug}` : publishedPath}`;
        const canonicalUrl = `${canonicalOrigin}${canonicalPath || "/"}`;
        const canonicalTag = ensure('link[rel="canonical"]', () => {
            const l = document.createElement("link");
            l.setAttribute("rel", "canonical");
            return l;
        });
        canonicalTag.setAttribute("href", canonicalUrl);

        // Open Graph
        const socialImage = postQuery.data?.seo?.og_image_url || postQuery.data?.cover_url || eventQuery.data?.cover_image || eventQuery.data?.poster_urls?.[0] || settings.seo?.og_image_url || "https://labtnl.site/assets/brand/tnl-logo-badge.png";
        const absoluteSocialImage = socialImage.startsWith("http") ? socialImage : `${canonicalOrigin}${socialImage.startsWith("/") ? "" : "/"}${socialImage}`;
        for (const [prop, value] of [
            ["og:title", pageTitle],
            ["og:description", pageDesc],
            ["og:type", postSlug ? "article" : "website"],
            ["og:url", canonicalUrl],
            ["og:image", absoluteSocialImage],
            ["og:locale", locale === "id" ? "id_ID" : "en_US"],
            ["og:locale:alternate", locale === "id" ? "en_US" : "id_ID"],
        ] as const) {
            const tag = ensure(`meta[property="${prop}"]`, () => {
                const m = document.createElement("meta");
                m.setAttribute("property", prop);
                return m;
            });
            tag.setAttribute("content", value);
        }

        // Twitter Cards
        for (const [name, value] of [
            ["twitter:card", "summary_large_image"],
            ["twitter:title", pageTitle],
            ["twitter:description", pageDesc],
            ["twitter:image", absoluteSocialImage],
        ] as const) {
            const tag = ensure(`meta[name="${name}"]`, () => {
                const m = document.createElement("meta");
                m.setAttribute("name", name);
                return m;
            });
            tag.setAttribute("content", value);
        }

        // Update the server's robots tag too, so noindex cannot leak into a later SPA route.
        const robots = ensure('meta[name="robots"]', () => {
            const meta = document.createElement("meta");
            meta.setAttribute("name", "robots");
            return meta;
        });
        robots.toggleAttribute("data-tnl-preview", false);
        if (isPreview) robots.setAttribute("data-tnl-preview", "1");
        const noindex = missingContent || unavailableContent || unknownRoute || certificateDetail;
        robots.setAttribute("content", isPreview ? "noindex,nofollow,noarchive"
            : noindex ? "noindex, follow" : "index, follow");

        if (isPreview || noindex) {
            document.head.querySelectorAll('script[data-tnl-jsonld="1"]').forEach((node) => node.remove());
            return;
        }

        // JSON-LD Structured Data
        const ld = ensure('script[data-tnl-jsonld="1"]', () => {
            const s = document.createElement("script");
            s.setAttribute("type", "application/ld+json");
            s.setAttribute("data-tnl-jsonld", "1");
            return s;
        });
        ld.textContent = JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ResearchOrganization",
            name: locale === "id" ? (settings.site_title_id || settings.site_title) : (settings.site_title || settings.site_title_id),
            alternateName: settings.short_name,
            url: `${canonicalOrigin}${basePath}/`,
            logo: `${canonicalOrigin}${basePath}/assets/brand/tnl-logo-badge.png`,
            email: settings.contact?.email ?? undefined,
            parentOrganization: {
                "@type": "CollegeOrUniversity",
                name: "Institut Teknologi Sepuluh Nopember",
                url: "https://www.its.ac.id",
            },
            address: {
                "@type": "PostalAddress",
                streetAddress: pick(locale, settings.contact?.address, settings.contact?.address_id) || (locale === "id" ? "Ruang B-301, Gedung B Lantai 3 Teknik Elektro ITS" : "Room B-301, 3rd Floor Building B Electrical Engineering ITS"),
                addressLocality: "Surabaya",
                addressRegion: locale === "id" ? "Jawa Timur" : "East Java",
                postalCode: "60111",
                addressCountry: "ID",
            },
        });
    }, [settings, location.pathname, location.search, locale, postSlug, eventSlug, announcementSlug, pageSlug, previewId, isPreview,
        dynamicError, dynamicIsError, postQuery.data, postQuery.isLoading, eventQuery.data, eventQuery.isLoading,
        pageQuery.data, pageQuery.isLoading, previewQuery.data, previewQuery.isLoading]);
}

function routeSlug(pathname: string, pattern: RegExp): string | undefined {
    const match = pathname.match(pattern);
    if (!match) return undefined;
    try {
        return decodeURIComponent(match[1]);
    } catch {
        return match[1];
    }
}

export function LocaleProvider({ children }: { children: ReactNode }) {
    const { data: settings } = useSettings();
    const [chosenLocale, setLocaleState] = useState<Locale | null>(() => {
        try {
            const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
            return stored === "en" || stored === "id" ? stored : null;
        } catch {
            return null;
        }
    });
    const locale: Locale = chosenLocale ?? (settings?.language_default === "en" ? "en" : "id");

    useEffect(() => {
        document.documentElement.lang = locale;
    }, [locale]);

    const value = useMemo(
        () => ({
            locale,
            setLocale: (l: Locale) => {
                setLocaleState(l);
                try {
                    localStorage.setItem(LOCALE_STORAGE_KEY, l);
                } catch {}
            },
            t: (key: StringKey) => STRINGS[locale][key] ?? STRINGS.en[key],
        }),
        [locale],
    );

    return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

function MaintenanceNotice() {
    const { data: settings } = useSettings();
    const { t } = useLocale();
    if (!settings?.maintenance_mode) return null;
    return (
        <div
            className="px-4 py-3 text-center text-sm font-medium"
            style={{ background: "var(--tnl-tan)", color: "var(--gsm-accent-ink)" }}
            data-testid="maintenance-banner"
        >
            {t("maintenance_notice")}
        </div>
    );
}

export default function SiteLayout() {
    useHeadTags();
    const { t } = useLocale();
    const { data: settings } = useSettings();
    useEffect(() => {
        if (!settings?.web_vitals_enabled) return;
        let disposed = false;
        let stop: (() => void) | undefined;
        void import("@/lib/performance/web-vitals").then(async ({ startPerformanceCollection }) => {
            if (disposed) return;
            const cleanup = await startPerformanceCollection();
            if (disposed) cleanup(); else stop = cleanup;
        }).catch(() => undefined);
        return () => { disposed = true; stop?.(); };
    }, [settings?.web_vitals_enabled]);
    const location = useLocation();
    useSignalScrollReveal(`${location.pathname}${location.search}`);
    // The announcement card and registration bar share the same fixed bottom
    // surface on small screens; only one of them may be mounted at a time.
    const [announcementOpen, setAnnouncementOpen] = useState(false);

    useApplyThemeTokens();
    useThemeMode();

    return (
        <SmoothScrollProvider>
            <div className="site-surface flex min-h-svh flex-col" style={{ background: "var(--background)" }}>
                <a href="#main-content" className="tnl-skip-link">{t("skip_to_content")}</a>
                <MaintenanceNotice />
                <SiteHeader />
                {/^\/news\/[^/]+\/?$/.test(location.pathname) ? <ReadingProgressBar /> : null}
                <main id="main-content" data-public-motion="true" tabIndex={-1} className="min-h-[calc(100dvh-73px)] flex-1 focus:outline-none">
                    <Outlet />
                </main>
                <SiteFooter />
                <BackToTop />
                <AnnouncementPopup onOpenChange={setAnnouncementOpen} />
                <MobileRegistrationBar announcementOpen={announcementOpen} />
            </div>
        </SmoothScrollProvider>
    );
}
