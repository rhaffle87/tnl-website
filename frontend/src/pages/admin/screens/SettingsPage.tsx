import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowUp, Check, Copy, FileJson, KeyRound, Upload } from "lucide-react";
import { apiGet, apiPost, apiPut } from "@/lib/api/api";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminSectionHeader, AdminSelect, AdminStatusBadge, AdminSwitch, adminError } from "@/pages/admin/AdminUI";
import { Spinner } from "@/components/site/Primitives";
import { InlineMediaField } from "@/components/admin/media";
import { cn } from "@/lib/utils/utils";
import type { FigmaImportTokensResult, FigmaSyncStatus, FigmaTokenResult, SiteSettings } from "@/lib/types/types";

function Field({ label, value, onChange, help, testId, type = "text" }: { label: string; value: string; onChange: (v: string) => void; help?: string; testId: string; type?: "text" | "number" }) {
    const fieldId = useId();
    return (
        <div>
            <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium">{label}</label>
            <input id={fieldId} type={type} step={type === "number" ? 1 : undefined} className="tnl-field" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} data-testid={testId} />
            {help ? <p className="mt-1 text-xs" style={{ color: "var(--tnl-tan-text)" }}>{help}</p> : null}
        </div>
    );
}

export function SettingsPage() {
    const t = useAdminT();
    const qc = useQueryClient();
    const analyticsId = useId();
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin", "settings"],
        queryFn: () => apiGet<SiteSettings>("/admin/settings"),
        retry: false,
    });
    const [form, setForm] = useState<Partial<SiteSettings> | null>(null);
    const [retentionDraft, setRetentionDraft] = useState<string | null>(null);
    const [figmaRawJson, setFigmaRawJson] = useState("");
    const [jsonImportPreview, setJsonImportPreview] = useState<Record<string, unknown> | null>(null);
    const [generatedToken, setGeneratedToken] = useState<string | null>(null);
    const [copiedToken, setCopiedToken] = useState(false);
    const [activeSection, setActiveSection] = useState("settings-identity");
    const [isStuck, setIsStuck] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);
    const railRef = useRef<HTMLDivElement>(null);
    const sentinelRef = useRef<HTMLDivElement>(null);
    const topBtnRef = useRef<HTMLButtonElement>(null);
    const isDirty = form !== null || retentionDraft !== null;
    const current = { ...(data ?? {}), ...(form ?? {}) } as SiteSettings;

    const sectionItems = useMemo(
        () => [
            { id: "settings-identity", label: t("adminSettingsNavIdentity") },
            { id: "settings-logos", label: t("adminSettingsNavLogos") },
            { id: "settings-contact", label: t("adminSettingsNavContact") },
            { id: "settings-announcement", label: t("adminSettingsNavPopup") },
            { id: "settings-privacy", label: t("adminSettingsNavPrivacy") },
            { id: "settings-focus", label: t("adminSettingsNavFocus") },
            { id: "settings-design", label: t("adminSettingsNavDesign") },
        ],
        [t],
    );

    const getScrollContainer = useCallback(() => document.getElementById("admin-main"), []);

    useEffect(() => {
        if (isLoading || isError || !data) return;

        const scroller = getScrollContainer();
        const prefersNativeScrollTarget =
            typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("scroll-target-group", "auto");

        const updateMetrics = () => {
            const scrollTop = scroller ? scroller.scrollTop : window.scrollY;
            const maxScroll = scroller
                ? Math.max(1, scroller.scrollHeight - scroller.clientHeight)
                : Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
            const progress = Math.max(0, Math.min(1, scrollTop / maxScroll));
            railRef.current?.style.setProperty("--tnl-scroll-progress", progress.toFixed(3));
            const nextScrolled = scrollTop > 180;
            setIsScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));
        };

        let raf = 0;
        const onScroll = () => {
            if (raf) return;
            raf = window.requestAnimationFrame(() => {
                raf = 0;
                updateMetrics();
            });
        };

        const scrollTarget: EventTarget = scroller ?? window;
        scrollTarget.addEventListener("scroll", onScroll, { passive: true });
        updateMetrics();

        let stuckObserver: IntersectionObserver | null = null;
        if (typeof IntersectionObserver !== "undefined" && sentinelRef.current) {
            stuckObserver = new IntersectionObserver(
                ([entry]) => {
                    setIsStuck(!entry.isIntersecting);
                },
                { root: scroller, threshold: [0] },
            );
            stuckObserver.observe(sentinelRef.current);
        }

        let spyObserver: IntersectionObserver | null = null;
        if (typeof IntersectionObserver !== "undefined") {
            spyObserver = new IntersectionObserver(
                (entries) => {
                    const visible = entries.find((entry) => entry.isIntersecting);
                    if (visible?.target.id) {
                        setActiveSection(visible.target.id);
                    }
                },
                { root: scroller, rootMargin: "-15% 0px -65% 0px", threshold: 0 },
            );
            for (const item of sectionItems) {
                const node = document.getElementById(item.id);
                if (node) spyObserver.observe(node);
            }
        }

        const onScrollEnd = () => {
            if (!prefersNativeScrollTarget) return;
            const nativeCurrent = railRef.current?.querySelector<HTMLAnchorElement>("a:target-current");
            const href = nativeCurrent?.getAttribute("href");
            if (href?.startsWith("#")) {
                setActiveSection(href.slice(1));
            }
        };
        if (prefersNativeScrollTarget) {
            scrollTarget.addEventListener("scrollend", onScrollEnd);
        }

        return () => {
            if (raf) window.cancelAnimationFrame(raf);
            scrollTarget.removeEventListener("scroll", onScroll);
            if (prefersNativeScrollTarget) {
                scrollTarget.removeEventListener("scrollend", onScrollEnd);
            }
            stuckObserver?.disconnect();
            spyObserver?.disconnect();
        };
    }, [data, getScrollContainer, isError, isLoading, sectionItems]);

    const scrollToSection = (id: string) => {
        const target = document.getElementById(id);
        if (!target) return;
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
        setActiveSection(id);
        if (typeof target.scrollIntoView === "function") {
            target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
        }
        target.focus({ preventScroll: true });
    };

    const scrollToTop = () => {
        const scroller = getScrollContainer();
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
        const behavior: ScrollBehavior = reduced ? "auto" : "smooth";
        if (scroller && typeof scroller.scrollTo === "function") {
            scroller.scrollTo({ top: 0, behavior });
            scroller.focus({ preventScroll: true });
        } else if (typeof window.scrollTo === "function") {
            window.scrollTo({ top: 0, behavior });
        }
    };

    const { data: figmaStatus, refetch: refetchFigmaStatus } = useQuery<FigmaSyncStatus>({
        queryKey: ["admin", "figma", "status"],
        queryFn: () => apiGet<FigmaSyncStatus>("/admin/figma/status"),
        retry: false,
    });

    const generateToken = useMutation({
        mutationFn: () => apiPost<FigmaTokenResult>("/admin/figma/token"),
        onSuccess: (res) => {
            setGeneratedToken(res.token);
            void refetchFigmaStatus();
            toast.success(t("adminSettingsFigmaTokenCreated"));
        },
        onError: (err) => toast.error(adminError(err, t("adminSettingsFigmaTokenError"))),
    });

    const importTokensMutation = useMutation({
        mutationFn: (payload: Record<string, unknown>) => apiPost<FigmaImportTokensResult>("/admin/figma/import-tokens", payload),
        onSuccess: (res) => {
            void qc.invalidateQueries({ queryKey: ["admin", "settings"] });
            void qc.invalidateQueries({ queryKey: ["admin", "theme"] });
            void qc.invalidateQueries({ queryKey: ["public", "settings"] });
            setFigmaRawJson("");
            setJsonImportPreview(null);
            toast.success(
                t("adminSettingsFigmaImported").replace(
                    "{status}",
                    t(res.all_pass ? "adminSettingsFigmaPass" : "adminSettingsFigmaCheckTheme"),
                ),
            );
        },
        onError: (err) => toast.error(adminError(err, t("adminSettingsFigmaImportError"))),
    });

    const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const parsed = JSON.parse(event.target?.result as string) as Record<string, unknown>;
                setFigmaRawJson(JSON.stringify(parsed, null, 2));
                setJsonImportPreview(parsed);
            } catch {
                toast.error(t("adminSettingsFigmaInvalidJson"));
            }
        };
        reader.readAsText(file);
    };

    const handleJsonPaste = (text: string) => {
        setFigmaRawJson(text);
        if (!text.trim()) {
            setJsonImportPreview(null);
            return;
        }
        try {
            const parsed = JSON.parse(text) as Record<string, unknown>;
            setJsonImportPreview(parsed);
        } catch {
            setJsonImportPreview(null);
        }
    };

    const save = useMutation({
        mutationFn: () => {
            const resolvedRetention =
                retentionDraft !== null ? Number.parseInt(retentionDraft, 10) : Number(current.retention_days ?? 90);
            const safeRetention = Number.isFinite(resolvedRetention) ? Math.max(1, Math.min(3650, resolvedRetention)) : 90;
            const raw: Record<string, unknown> = {
                site_title: current.site_title,
                site_title_id: current.site_title_id,
                short_name: current.short_name,
                logo_url: current.logo_url,
                logo_url_dark: current.logo_url_dark,
                its_logo_url: current.its_logo_url,
                contact: current.contact,
                social: current.social,
                seo: current.seo,
                focus_areas: (current.focus_areas ?? [])
                    .map((item) => ({ name: item.name.trim(), name_id: (item.name_id ?? "").trim() }))
                    .filter((item) => item.name || item.name_id),
                language_default: current.language_default,
                analytics_snippet: current.analytics_snippet,
                web_vitals_enabled: Boolean(current.web_vitals_enabled),
                maintenance_mode: current.maintenance_mode,
                announcement: current.announcement,
                retention_days: safeRetention,
            };
            const payload = Object.fromEntries(
                Object.entries(raw).filter(([, value]) => value !== null && value !== undefined),
            );
            return apiPut<SiteSettings>("/admin/settings", payload);
        },
    });

    const saveSettings = async () => {
        try {
            const saved = await save.mutateAsync();
            qc.setQueryData(["admin", "settings"], saved);
            setForm(null);
            setRetentionDraft(null);
            void qc.invalidateQueries({ queryKey: ["admin", "settings"] });
            void qc.invalidateQueries({ queryKey: ["public", "settings"] });
            toast.success(t("adminSettingsSaved"));
        } catch (err) {
            toast.error(adminError(err, t("adminSettingsSaveError")));
        }
    };

    const set = (patch: Partial<SiteSettings>) => setForm((prev) => ({ ...(prev ?? {}), ...patch }));

    return (
        <div className="space-y-4" data-testid="settings-page">
            <AdminPageHeader
                title={t("adminSettingsTitle")}
                description={t("adminSettingsDescription")}
                actions={
                    <button type="button" onClick={() => void saveSettings()} disabled={isLoading || isError || !data || save.isPending} className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm" data-testid="settings-save-button">
                        {t("adminSettingsSave")}
                    </button>
                }
                testId="settings-header"
            />

            {isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : isError || !data ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminSettingsLoadError"))}
                    onRetry={() => void refetch()}
                />
            ) : (
            <div className="tnl-settings-shell">
                <div ref={sentinelRef} className="h-0 w-full pointer-events-none" aria-hidden="true" />
                <div
                    ref={railRef}
                    className={cn("tnl-settings-rail-wrap", isStuck && "is-stuck")}
                    data-testid="settings-scroll-rail"
                >
                    <div className="tnl-settings-rail">
                        <div className="tnl-settings-progress" aria-hidden="true" />
                        <nav aria-label={t("adminSettingsSectionNavAria")} className="tnl-settings-spy-nav">
                            {sectionItems.map((sec) => {
                                const active = activeSection === sec.id;
                                return (
                                    <a
                                        key={sec.id}
                                        href={`#${sec.id}`}
                                        className={cn("tnl-settings-spy-link", active && "target-current")}
                                        aria-current={active ? "true" : undefined}
                                        data-testid={`settings-nav-${sec.id.replace("settings-", "")}`}
                                        onClick={(e) => {
                                            e.preventDefault();
                                            scrollToSection(sec.id);
                                        }}
                                    >
                                        {sec.label}
                                    </a>
                                );
                            })}
                        </nav>

                        {(isDirty || isStuck || isScrolled) && (
                            <div className="flex shrink-0 items-center gap-2">
                                {isDirty && (
                                    <span
                                        className="inline-flex items-center rounded-full border border-[var(--tnl-warning-border)] bg-[var(--tnl-warning-bg)] px-2.5 py-1 text-xs font-medium text-[var(--tnl-warning-ink)]"
                                        data-testid="settings-unsaved-badge"
                                    >
                                        {t("adminSettingsUnsaved")}
                                    </span>
                                )}
                                {(isStuck || isDirty) && (
                                    <button
                                        type="button"
                                        onClick={() => void saveSettings()}
                                        disabled={save.isPending}
                                        className="tnl-btn tnl-btn-primary h-11 min-h-11 px-3 text-sm"
                                        data-testid="settings-sticky-save-button"
                                    >
                                        {t("adminSettingsSave")}
                                    </button>
                                )}
                                <button
                                    ref={topBtnRef}
                                    type="button"
                                    onClick={scrollToTop}
                                    aria-label={t("adminSettingsBackToTop")}
                                    title={t("adminSettingsBackToTop")}
                                    aria-hidden={!isScrolled}
                                    tabIndex={isScrolled ? 0 : -1}
                                    className={cn("tnl-settings-top-btn", isScrolled && "is-scrolled")}
                                    data-testid="settings-back-to-top"
                                >
                                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                <div className="tnl-settings-bento" data-testid="settings-bento-grid">
                    <div className="tnl-settings-bento-col" data-testid="settings-bento-col-left">
                        <section id="settings-identity" tabIndex={-1} className="tnl-settings-section">
                            <AdminCard>
                                <AdminSectionHeader title={t("adminSettingsIdentity")} />
                                <div className="mt-3 space-y-3">
                                    <Field label={t("adminSettingsNameEn")} value={current.site_title} onChange={(v) => set({ site_title: v })} testId="settings-title-en" />
                                    <Field label={t("adminSettingsNameId")} value={current.site_title_id} onChange={(v) => set({ site_title_id: v })} testId="settings-title-id" />
                                    <Field label={t("adminSettingsShortName")} value={current.short_name} onChange={(v) => set({ short_name: v })} testId="settings-short-name" />
                                    <div>
                                        <label className="block text-sm font-medium">
                                            <span className="mb-1.5 block">{t("adminSettingsDefaultLang")}</span>
                                            <AdminSelect
                                                value={current.language_default}
                                                onChange={(e) => set({ language_default: e.target.value })}
                                                data-testid="settings-language"
                                            >
                                                <option value="id">Bahasa Indonesia</option>
                                                <option value="en">English</option>
                                            </AdminSelect>
                                        </label>
                                    </div>
                                </div>
                            </AdminCard>
                        </section>

                        <section id="settings-contact" tabIndex={-1} className="tnl-settings-section">
                            <AdminCard>
                                <AdminSectionHeader title={t("adminSettingsContact")} />
                                <div className="mt-3 space-y-3">
                                    <Field label={t("adminSettingsEmail")} value={current.contact?.email ?? ""} onChange={(v) => set({ contact: { ...current.contact, email: v } })} testId="settings-contact-email" />
                                    <Field label={t("adminSettingsPhone")} value={current.contact?.phone ?? ""} onChange={(v) => set({ contact: { ...current.contact, phone: v } })} help={t("adminSettingsPhoneHelp")} testId="settings-contact-phone" />
                                    <Field label={t("adminSettingsRoom")} value={current.contact?.room ?? ""} onChange={(v) => set({ contact: { ...current.contact, room: v } })} testId="settings-contact-room" />
                                    <Field label={t("adminSettingsAddressEn")} value={current.contact?.address ?? ""} onChange={(v) => set({ contact: { ...current.contact, address: v } })} testId="settings-contact-address" />
                                    <Field label={t("adminSettingsAddressId")} value={current.contact?.address_id ?? ""} onChange={(v) => set({ contact: { ...current.contact, address_id: v } })} testId="settings-contact-address-id" />
                                    <Field label={t("adminSettingsMapsUrl")} value={current.contact?.maps_url ?? ""} onChange={(v) => set({ contact: { ...current.contact, maps_url: v } })} testId="settings-contact-maps-url" />
                                    <Field label="Instagram" value={current.social?.instagram ?? ""} onChange={(v) => set({ social: { ...current.social, instagram: v } })} testId="settings-instagram" />
                                    <Field label="YouTube" value={current.social?.youtube ?? ""} onChange={(v) => set({ social: { ...current.social, youtube: v } })} testId="settings-youtube" />
                                    <Field label="LinkedIn" value={current.social?.linkedin ?? ""} onChange={(v) => set({ social: { ...current.social, linkedin: v } })} testId="settings-linkedin" />
                                    <Field label="GitHub" value={current.social?.github ?? ""} onChange={(v) => set({ social: { ...current.social, github: v } })} testId="settings-github" />
                                </div>
                            </AdminCard>
                        </section>

                        <section id="settings-privacy" tabIndex={-1} className="tnl-settings-section">
                            <AdminCard>
                                <AdminSectionHeader title={t("adminSettingsPrivacySection")} />
                                <div className="mt-3 space-y-3">
                                    <Field label={t("adminSettingsSearchDesc")} value={current.seo?.default_description ?? ""} onChange={(v) => set({ seo: { ...current.seo, default_description: v } })} testId="settings-seo-description" />
                                    <Field label={t("adminSettingsSearchDescId")} value={current.seo?.default_description_id ?? ""} onChange={(v) => set({ seo: { ...current.seo, default_description_id: v } })} testId="settings-seo-description-id" />
                                    <Field label={t("adminSettingsSeoTitleTemplate")} value={current.seo?.title_template ?? ""} onChange={(v) => set({ seo: { ...current.seo, title_template: v } })} testId="settings-seo-title-template" />
                                    <Field
                                        label={t("adminSettingsRetention")}
                                        type="number"
                                        value={retentionDraft ?? String(current.retention_days ?? 90)}
                                        onChange={(v) => {
                                            setRetentionDraft(v);
                                            const parsed = Number.parseInt(v, 10);
                                            if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 3650) {
                                                set({ retention_days: parsed });
                                            }
                                        }}
                                        help={t("adminSettingsRetentionHelp")}
                                        testId="settings-retention"
                                    />
                                    <div>
                                        <label htmlFor={analyticsId} className="mb-1.5 block text-sm font-medium">{t("adminSettingsAnalytics")}</label>
                                        <textarea id={analyticsId} className="tnl-field font-mono text-xs" rows={4} value={current.analytics_snippet ?? ""} onChange={(e) => set({ analytics_snippet: e.target.value })} data-testid="settings-analytics" />
                                    </div>
                                    <AdminSwitch
                                        label={t("adminSettingsWebVitals")}
                                        checked={Boolean(current.web_vitals_enabled)}
                                        onCheckedChange={(next) => set({ web_vitals_enabled: next })}
                                        testId="settings-web-vitals"
                                    />
                                    <p className="text-xs text-[var(--tnl-muted)]">{t("adminSettingsWebVitalsHelp")}</p>
                                    <AdminSwitch
                                        label={t("adminSettingsMaintenance")}
                                        checked={Boolean(current.maintenance_mode)}
                                        onCheckedChange={(next) => set({ maintenance_mode: next })}
                                        testId="settings-maintenance"
                                    />
                                </div>
                            </AdminCard>
                        </section>

                        <section id="settings-focus" tabIndex={-1} className="tnl-settings-section">
                            <AdminCard>
                                <AdminSectionHeader title={t("adminSettingsFocusAreasTitle")} description={t("adminSettingsFocusAreasDesc")} />
                                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                    <label className="block text-sm font-medium">
                                        <span className="mb-1.5 block">{t("adminSettingsEnglishLabel")}</span>
                                        <textarea
                                            className="tnl-field min-h-32"
                                            value={(current.focus_areas ?? []).map((item) => item.name).join("\n")}
                                            onChange={(e) => {
                                                const lines = e.target.value.split("\n");
                                                const existing = current.focus_areas ?? [];
                                                const count = Math.max(
                                                    lines.length,
                                                    existing.reduce((last, item, idx) => ((item.name_id ?? "").trim() ? idx + 1 : last), 0),
                                                );
                                                set({
                                                    focus_areas: Array.from({ length: count }, (_, idx) => ({
                                                        name: lines[idx] ?? "",
                                                        name_id: existing[idx]?.name_id ?? "",
                                                    })),
                                                });
                                            }}
                                            aria-label={t("adminSettingsFocusAreasEnAria")}
                                            data-testid="settings-focus-areas-en"
                                        />
                                    </label>
                                    <label className="block text-sm font-medium">
                                        <span className="mb-1.5 block">{t("adminSettingsIndonesianLabel")}</span>
                                        <textarea
                                            className="tnl-field min-h-32"
                                            value={(current.focus_areas ?? []).map((item) => item.name_id ?? "").join("\n")}
                                            onChange={(e) => {
                                                const lines = e.target.value.split("\n");
                                                const existing = current.focus_areas ?? [];
                                                const count = Math.max(
                                                    lines.length,
                                                    existing.reduce((last, item, idx) => (item.name.trim() ? idx + 1 : last), 0),
                                                );
                                                set({
                                                    focus_areas: Array.from({ length: count }, (_, idx) => ({
                                                        name: existing[idx]?.name ?? "",
                                                        name_id: lines[idx] ?? "",
                                                    })),
                                                });
                                            }}
                                            aria-label={t("adminSettingsFocusAreasIdAria")}
                                            data-testid="settings-focus-areas-id"
                                        />
                                    </label>
                                </div>
                            </AdminCard>
                        </section>
                    </div>

                    <div className="tnl-settings-bento-col" data-testid="settings-bento-col-right">
                        <section id="settings-logos" tabIndex={-1} className="tnl-settings-section">
                            <AdminCard>
                                <AdminSectionHeader title={t("adminSettingsLogos")} />
                                <div className="mt-3 space-y-4">
                                    <InlineMediaField
                                        label={t("adminSettingsLogoLight")}
                                        value={current.logo_url}
                                        onChange={(url) => set({ logo_url: url })}
                                        defaultFolder="general"
                                        aspect="square"
                                        testId="settings-logo-url"
                                    />
                                    <InlineMediaField
                                        label={t("adminSettingsLogoDark")}
                                        value={current.logo_url_dark}
                                        onChange={(url) => set({ logo_url_dark: url })}
                                        defaultFolder="general"
                                        aspect="square"
                                        testId="settings-logo-dark-url"
                                    />
                                    <InlineMediaField
                                        label={t("adminSettingsLogoIts")}
                                        value={current.its_logo_url}
                                        onChange={(url) => set({ its_logo_url: url })}
                                        defaultFolder="general"
                                        aspect="square"
                                        testId="settings-its-logo-url"
                                    />
                                    <InlineMediaField
                                        label={t("adminSettingsOgImage")}
                                        value={current.seo?.og_image_url}
                                        onChange={(url) => set({ seo: { ...current.seo, og_image_url: url } })}
                                        defaultFolder="general"
                                        aspect="video"
                                        testId="settings-og-image-url"
                                    />
                                </div>
                            </AdminCard>
                        </section>

                        <section id="settings-announcement" tabIndex={-1} className="tnl-settings-section">
                            <AdminCard>
                                <AdminSectionHeader title={t("adminSettingsAnnouncement")} />
                                <div className="mt-3 space-y-3">
                                    <AdminSwitch
                                        label={t("adminSettingsShowPopup")}
                                        checked={Boolean(current.announcement?.enabled)}
                                        onCheckedChange={(next) => set({ announcement: { ...current.announcement, enabled: next } })}
                                        testId="settings-announcement-enabled"
                                    />
                                    <label className="block">
                                        <span className="mb-1 block text-sm font-medium text-[var(--tnl-heading)]">{t("adminSettingsAnnouncementSource")}</span>
                                        <AdminSelect
                                            value={current.announcement?.source ?? "latest_event"}
                                            onChange={(e) => set({ announcement: { ...current.announcement, source: e.target.value === "manual" ? "manual" : "latest_event" } })}
                                            data-testid="settings-announcement-source"
                                        >
                                            <option value="latest_event">{t("adminSettingsLatestEvent")}</option>
                                            <option value="manual">{t("adminSettingsManualAnnouncement")}</option>
                                        </AdminSelect>
                                        <span className="mt-1 block text-xs text-[var(--tnl-body)]">{t("adminSettingsAnnouncementSourceHelp")}</span>
                                    </label>
                                    <label className="block">
                                        <span className="mb-1 block text-sm font-medium text-[var(--tnl-heading)]">{t("adminSettingsPresentation")}</span>
                                        <AdminSelect
                                            value={current.announcement?.style ?? "modal"}
                                            onChange={(e) =>
                                                set({
                                                    announcement: {
                                                        ...current.announcement,
                                                        style: e.target.value === "card" ? "card" : "modal",
                                                    },
                                                })
                                            }
                                            data-testid="settings-announcement-style"
                                        >
                                            <option value="modal">{t("adminSettingsStyleModal")}</option>
                                            <option value="card">{t("adminSettingsStyleCard")}</option>
                                        </AdminSelect>
                                        <span className="mt-1 block text-xs text-[var(--tnl-body)]">
                                            {t("adminSettingsStyleHelp")}
                                        </span>
                                    </label>
                                    {current.announcement?.source === "manual" && (
                                        <>
                                            <Field label={t("adminSettingsTitleEn")} value={current.announcement?.title ?? ""} onChange={(v) => set({ announcement: { ...current.announcement, title: v } })} testId="settings-announcement-title" />
                                            <Field label={t("adminSettingsTitleId")} value={current.announcement?.title_id ?? ""} onChange={(v) => set({ announcement: { ...current.announcement, title_id: v } })} testId="settings-announcement-title-id" />
                                            <Field label={t("adminSettingsMsgEn")} value={current.announcement?.body ?? ""} onChange={(v) => set({ announcement: { ...current.announcement, body: v } })} testId="settings-announcement-body" />
                                            <Field label={t("adminSettingsMsgId")} value={current.announcement?.body_id ?? ""} onChange={(v) => set({ announcement: { ...current.announcement, body_id: v } })} testId="settings-announcement-body-id" />
                                            <Field label={t("adminSettingsCtaLabel")} value={current.announcement?.cta_label ?? ""} onChange={(v) => set({ announcement: { ...current.announcement, cta_label: v } })} testId="settings-announcement-cta-label" />
                                            <Field label={t("adminSettingsCtaLabelId")} value={current.announcement?.cta_label_id ?? ""} onChange={(v) => set({ announcement: { ...current.announcement, cta_label_id: v } })} testId="settings-announcement-cta-label-id" />
                                            <Field label={t("adminSettingsCtaUrl")} value={current.announcement?.url ?? ""} onChange={(v) => set({ announcement: { ...current.announcement, url: v } })} testId="settings-announcement-cta-url" />
                                        </>
                                    )}
                                </div>
                            </AdminCard>
                        </section>

                        <section id="settings-design" tabIndex={-1} className="tnl-settings-section space-y-4">
                            <AdminCard>
                                <AdminSectionHeader title={t("adminSettingsGsmCardTitle")} />
                                <div className="mt-3 space-y-3">
                                    <div className="rounded-lg border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-xs font-semibold text-[var(--tnl-heading)]">{t("adminSettingsGsmActive")}</span>
                                            <AdminStatusBadge variant="published">
                                                {current.theme_tokens?.gsm_edition_label || "GSM Kabinet Keberlanjutan 2026"}
                                            </AdminStatusBadge>
                                        </div>
                                        <div className="mt-3 flex items-center gap-2">
                                            <span className="text-xs text-[var(--tnl-muted)]">{t("adminSettingsGsmPalette")}</span>
                                            <div className="flex items-center gap-1.5">
                                                <span className="h-4 w-4 rounded-full border border-[var(--gsm-border-input)] inline-block bg-[var(--gsm-primary)]" title="Primary (CMS)" />
                                                <span className="h-4 w-4 rounded-full border border-[var(--gsm-border-input)] inline-block bg-[var(--gsm-emerald)]" title="Emerald Glow (CMS)" />
                                                <span className="h-4 w-4 rounded-full border border-[var(--gsm-border-input)] inline-block bg-[var(--gsm-obsidian)]" title="Obsidian Dark (CMS)" />
                                                <span className="h-4 w-4 rounded-full border border-[var(--gsm-border-input)] inline-block bg-[var(--gsm-accent)]" title="Accent Warm Sand (CMS)" />
                                            </div>
                                        </div>
                                        <p className="mt-2 text-xs text-[var(--tnl-muted)]">
                                            {t("adminSettingsGsmHelp")}
                                        </p>
                                    </div>
                                    <Link
                                        to="/admin/theme"
                                        className="tnl-btn tnl-btn-outline inline-flex items-center justify-center w-full h-11 min-h-11 text-sm font-semibold"
                                        data-testid="settings-goto-theme-button"
                                    >
                                        {t("adminSettingsManageTheme")}
                                    </Link>
                                </div>
                            </AdminCard>

                            <AdminCard>
                                <AdminSectionHeader
                                    title={
                                        <span className="inline-flex items-center gap-2">
                                            <FileJson className="h-4 w-4 text-[var(--tnl-tan-text)]" aria-hidden="true" />
                                            {t("adminSettingsFigmaImportTitle")}
                                        </span>
                                    }
                                    description={t("adminSettingsFigmaImportDesc")}
                                />

                                <div className="mt-3 space-y-3">
                                    <div>
                                        <label htmlFor="settings-figma-json-file" className="block text-xs font-medium mb-1">{t("adminSettingsFigmaFileLabel")}</label>
                                        <input
                                            id="settings-figma-json-file"
                                            type="file"
                                            accept=".json,application/json"
                                            onChange={handleFileUpload}
                                            className="block w-full text-xs text-[var(--tnl-muted)] file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[var(--tnl-green)] file:text-[var(--primary-foreground)] hover:file:opacity-90"
                                        />
                                    </div>

                                    <div>
                                        <label htmlFor="settings-figma-json-paste" className="block text-xs font-medium mb-1">{t("adminSettingsFigmaPasteLabel")}</label>
                                        <textarea
                                            id="settings-figma-json-paste"
                                            rows={4}
                                            className="tnl-field font-mono text-xs"
                                            placeholder='{"primary": {"value": "#223027"}, "emerald": {"value": "#5D8A6B"}, "accent": {"value": "#A8977B"}}'
                                            value={figmaRawJson}
                                            onChange={(e) => handleJsonPaste(e.target.value)}
                                        />
                                    </div>

                                    {jsonImportPreview && (
                                        <div className="rounded-lg border p-2.5 bg-[var(--gsm-bg-elevated)] border-[var(--gsm-emerald)] text-xs text-[var(--tnl-emerald-text)]">
                                            <span className="font-semibold block mb-1">{t("adminSettingsFigmaValidJson")}</span>
                                            <span className="text-xs">{t("adminSettingsFigmaValidJsonDesc")}</span>
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (!jsonImportPreview) {
                                                toast.error(t("adminSettingsFigmaNeedJson"));
                                                return;
                                            }
                                            importTokensMutation.mutate(jsonImportPreview);
                                        }}
                                        disabled={!jsonImportPreview || importTokensMutation.isPending}
                                        className="tnl-btn tnl-btn-primary w-full h-11 min-h-11 text-sm font-semibold flex items-center justify-center gap-1.5"
                                        data-testid="settings-import-figma-tokens-button"
                                    >
                                        <Upload className="h-4 w-4" />
                                        {t(importTokensMutation.isPending ? "adminSettingsFigmaApplying" : "adminSettingsFigmaApplyDraft")}
                                    </button>
                                </div>
                            </AdminCard>

                            <AdminCard>
                                <AdminSectionHeader
                                    title={
                                        <span className="inline-flex items-center gap-2">
                                            <KeyRound className="h-4 w-4 text-[var(--tnl-emerald-text)]" aria-hidden="true" />
                                            {t("adminSettingsFigmaPluginTitle")}
                                        </span>
                                    }
                                    description={t("adminSettingsFigmaPluginDesc")}
                                />

                                <div className="mt-3 space-y-3">
                                    <div className="rounded-lg border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-3 text-xs space-y-1.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-[var(--tnl-muted)]">{t("adminSettingsFigmaTokenStatus")}</span>
                                            <AdminStatusBadge variant={figmaStatus?.configured ? "published" : "warning"}>
                                                {figmaStatus?.configured ? t("adminSettingsFigmaConfigured").replace("{prefix}", figmaStatus.prefix ?? "") : t("adminSettingsFigmaUnconfigured")}
                                            </AdminStatusBadge>
                                        </div>
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-[var(--tnl-muted)]">{t("adminSettingsFigmaEndpoint")}</span>
                                            <code className="font-mono text-xs break-all p-1 bg-[var(--tnl-surface-2)] rounded">
                                                {figmaStatus?.endpoint_sync_frame || "https://labtnl.site/api/admin/figma/sync-frame"}
                                            </code>
                                        </div>
                                    </div>

                                    {generatedToken && (
                                        <div className="rounded-lg border border-[var(--tnl-warning-border)] bg-[var(--tnl-warning-bg)] p-3">
                                            <span className="mb-1 block text-xs font-bold text-[var(--tnl-warning-ink)]">
                                                {t("adminSettingsFigmaSaveTokenNow")}
                                            </span>
                                            <p className="text-xs text-[var(--tnl-body)] mb-2">
                                                {t("adminSettingsFigmaTokenOnce")}
                                            </p>
                                            <div className="flex items-center gap-1.5">
                                                <input
                                                    type="text"
                                                    readOnly
                                                    value={generatedToken}
                                                    aria-label={t("adminSettingsGeneratedFigmaTokenAria")}
                                                    className="tnl-field font-mono text-xs flex-1"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        try {
                                                            await navigator.clipboard.writeText(generatedToken);
                                                            setCopiedToken(true);
                                                            setTimeout(() => setCopiedToken(false), 2000);
                                                            toast.success(t("adminSettingsFigmaTokenCopied"));
                                                        } catch {
                                                            toast.error(t("adminSettingsFigmaTokenCopyError"));
                                                        }
                                                    }}
                                                    aria-label={t("adminSettingsFigmaCopyTokenAria")}
                                                    className="tnl-btn tnl-btn-outline shrink-0 h-11 min-h-11 px-3 text-sm"
                                                >
                                                    {copiedToken ? <Check className="h-4 w-4 text-[var(--tnl-emerald-text)]" /> : <Copy className="h-4 w-4" />}
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => generateToken.mutate()}
                                            disabled={generateToken.isPending}
                                            className="tnl-btn tnl-btn-outline flex-1 h-11 min-h-11 text-sm font-semibold flex items-center justify-center gap-1.5"
                                            data-testid="settings-generate-figma-token-button"
                                        >
                                            <KeyRound className="h-4 w-4" />
                                            {generateToken.isPending ? t("adminSettingsFigmaProcessing") : figmaStatus?.configured ? t("adminSettingsFigmaRotateToken") : t("adminSettingsFigmaGenerateToken")}
                                        </button>
                                    </div>
                                </div>
                            </AdminCard>
                        </section>
                    </div>
                </div>
            </div>
            )}
        </div>
    );
}
