import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiGet, apiPost, apiPut } from "@/lib/api/api";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminSectionHeader, adminError } from "@/pages/admin/AdminUI";
import { AdminActionMenu } from "@/components/admin/AdminActions";
import { AdminColorField, opaqueColorForContrast } from "@/components/admin/AdminColorField";
import { applyThemeTokens } from "@/lib/theme/theme";
import { Spinner } from "@/components/site/Primitives";
import type { ThemeResponse, ThemeTokens } from "@/lib/types/types";

function themeRequestTokens(tokens: ThemeTokens): ThemeTokens {
    const next = { ...tokens };
    // Contrast checks require opaque hex; border alpha and authored invalid values stay unchanged.
    for (const key of ["primary_color", "emerald_color", "obsidian_color", "accent_color", "color_surface", "color_body", "color_tan_text", "color_green", "color_tan"] as const) {
        const value = next[key];
        if (typeof value === "string") next[key] = opaqueColorForContrast(value);
    }
    return next;
}

export function ThemePage() {
    const t = useAdminT();
    const qc = useQueryClient();
    const writeLock = useRef(false);
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin", "theme"],
        queryFn: () => apiGet<ThemeResponse>("/admin/theme"),
        retry: false,
    });
    const [draft, setDraft] = useState<ThemeTokens | null>(null);
    const tokens = draft ?? data?.draft ?? null;
    const fingerprint = JSON.stringify(tokens);
    const localEdits = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(data?.draft));
    const [contrastDraft, setContrastDraft] = useState<{ fingerprint: string; tokens: ThemeTokens } | null>(null);
    useEffect(() => {
        if (!tokens || !localEdits) return;
        const timer = window.setTimeout(() => setContrastDraft({ fingerprint, tokens }), 350);
        return () => window.clearTimeout(timer);
    }, [fingerprint, tokens, localEdits]);
    const { data: currentContrast, error: contrastError, isFetching: checkingContrast } = useQuery({
        queryKey: ["admin", "theme-contrast", contrastDraft?.fingerprint],
        queryFn: () => apiPost<Pick<ThemeResponse, "contrast">>("/admin/theme/contrast", themeRequestTokens(contrastDraft!.tokens)),
        enabled: localEdits && contrastDraft?.fingerprint === fingerprint,
        retry: false,
    });
    const checks = localEdits ? contrastDraft?.fingerprint === fingerprint ? currentContrast?.contrast ?? [] : [] : data?.contrast ?? [];

    const save = useMutation({
        mutationFn: (next: ThemeTokens) => apiPut<{ draft: ThemeTokens }>("/admin/theme/draft", themeRequestTokens(next)),
        onSuccess: (res, submitted) => {
            setDraft((current) => current && JSON.stringify(current) !== JSON.stringify(submitted) ? current : res.draft);
            void qc.invalidateQueries({ queryKey: ["admin", "theme"] });
            toast.success(t("adminThemeDraftSaved"));
        },
        onError: (err) => toast.error(adminError(err, t("adminThemeDraftError"))),
    });

    const publish = useMutation({
        mutationFn: (next: ThemeTokens) => apiPost<{ published: ThemeTokens }>("/admin/theme/publish", themeRequestTokens(next)),
        onSuccess: (res, submitted) => {
            setDraft((current) => current && JSON.stringify(current) !== JSON.stringify(submitted) ? current : res.published);
            applyThemeTokens(res.published);
            void qc.invalidateQueries({ queryKey: ["admin", "theme"] });
            void qc.invalidateQueries({ queryKey: ["public", "settings"] });
            toast.success(t("adminThemePublishedToast"));
        },
        onError: (err) => toast.error(adminError(err, t("adminThemePublishError"))),
    });

    const reset = useMutation({
        mutationFn: () => apiPost<{ draft: ThemeTokens }>("/admin/theme/reset"),
        onSuccess: (res) => {
            setDraft(res.draft);
            void qc.invalidateQueries({ queryKey: ["admin", "theme"] });
            toast.success(t("adminThemeResetToast"));
        },
        onError: (err) => toast.error(adminError(err, t("adminThemeResetError"))),
    });

    const writing = save.isPending || publish.isPending || reset.isPending;

    const writeTheme = async (action: "save" | "publish" | "reset") => {
        if (writeLock.current || writing || !tokens) return;
        writeLock.current = true;
        try {
            if (action === "save") await save.mutateAsync(tokens);
            else if (action === "publish") await publish.mutateAsync(tokens);
            else await reset.mutateAsync();
        } catch (error) {
            // Reset confirmations stay open for retry; the other mutations report their own errors.
            if (action === "reset") throw error;
        } finally {
            writeLock.current = false;
        }
    };

    const activePrimary = tokens?.primary_color || "#223027";
    const activeEmerald = tokens?.emerald_color || "#5D8A6B";
    const darkEmerald = activeEmerald.trim().toLowerCase() === "#5d8a6b" ? "#7FAE8D" : activeEmerald;
    const activeObsidian = tokens?.obsidian_color || "#0C100E";
    const activeAccent = tokens?.accent_color || "#A8977B";
    const activeTanText = tokens?.color_tan_text || "#6E604B";

    const colorKeys: { key: keyof ThemeTokens; label: string }[] = [
        { key: "color_tan_text", label: t("adminThemeAccentTextLabel") },
        { key: "color_green_hover", label: t("adminThemePrimaryHoverLabel") },
        { key: "color_surface", label: t("adminThemeSurfaceLabel") },
        { key: "color_border", label: t("adminThemeBorderLabel") },
        { key: "color_body", label: t("adminThemeBodyLabel") },
    ];

    const gsmKeys: { key: keyof ThemeTokens; label: string; desc: string; fallback: string }[] = [
        { key: "primary_color", label: t("adminThemePrimaryLabel"), desc: t("adminThemePrimaryDesc"), fallback: "#223027" },
        { key: "emerald_color", label: t("adminThemeEmeraldLabel"), desc: t("adminThemeEmeraldDesc"), fallback: "#5D8A6B" },
        { key: "obsidian_color", label: t("adminThemeObsidianLabel"), desc: t("adminThemeObsidianDesc"), fallback: "#0C100E" },
        { key: "accent_color", label: t("adminThemeAccentLabel"), desc: t("adminThemeAccentDesc"), fallback: "#A8977B" },
        { key: "accent_hover_color", label: t("adminThemeAccentHoverLabel"), desc: t("adminThemeAccentHoverDesc"), fallback: "#C2B091" },
    ];

    const resetToGsmStandard = () => {
        if (writeLock.current || writing || !tokens) return;
        setDraft({
            ...tokens,
            primary_color: "#223027",
            emerald_color: "#5D8A6B",
            obsidian_color: "#0C100E",
            accent_color: "#A8977B",
            accent_hover_color: "#C2B091",
            gsm_edition_label: "GSM Kabinet Keberlanjutan 2026",
            color_black: "#0C100E",
            color_tan: "#A8977B",
            color_tan_text: "#6E604B",
            color_green: "#223027",
            color_green_hover: "#1A251E",
            color_surface: "#FAF7F2",
            color_border: "rgba(34, 48, 39, 0.12)",
            color_body: "#141A16",
        });
        toast.info(t("adminThemeGsmPresetToast"));
    };

    const actionsDisabled = writing || !tokens || isLoading || isError;

    return (
        <div data-testid="theme-page" className="space-y-4">
            <AdminPageHeader
                title={t("adminThemeTitle")}
                description={t("adminThemeDescription")}
                actions={
                    <>
                        <AdminActionMenu
                            label={t("adminReset")}
                            testId="theme-reset-menu"
                            disabled={actionsDisabled}
                            items={[
                                { id: "theme-reset-gsm", label: t("adminThemeResetGsm"), danger: true, disabled: actionsDisabled, testId: "theme-reset-gsm-button", onSelect: resetToGsmStandard, confirm: { question: t("adminThemeResetGsmQuestion"), confirmLabel: t("adminThemeResetGsmConfirm") } },
                                { id: "theme-reset-db", label: t("adminThemeResetDb"), danger: true, disabled: actionsDisabled, testId: "theme-reset-button", onSelect: () => writeTheme("reset"), confirm: { question: t("adminThemeResetDbQuestion"), confirmLabel: t("adminThemeResetDbConfirm") } },
                            ]}
                        />
                        <button type="button" onClick={() => void writeTheme("save")} disabled={actionsDisabled} className="tnl-btn tnl-btn-outline h-11 min-h-[44px]" data-testid="theme-save-draft-button">
                            {t("adminDraftSave")}
                        </button>
                        <button type="button" onClick={() => void writeTheme("publish")} disabled={actionsDisabled} className="tnl-btn tnl-btn-primary h-11 min-h-[44px]" data-testid="theme-publish-button">
                            {t("adminThemePublish")}
                        </button>
                    </>
                }
                testId="theme-header"
            />

            {isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : isError || !tokens ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminThemeLoadError"))}
                    onRetry={() => void refetch()}
                />
            ) : (
            <>
            <AdminCard>
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <AdminSectionHeader
                        title={t("adminThemeEditionTitle")}
                        description={t("adminThemeEditionDesc")}
                    />
                    <div className="w-full sm:w-80">
                        <input
                            type="text"
                            className="tnl-field text-sm"
                            value={tokens.gsm_edition_label ?? "GSM Kabinet Keberlanjutan 2026"}
                            disabled={reset.isPending}
                            onChange={(e) => setDraft({ ...tokens, gsm_edition_label: e.target.value })}
                            placeholder={t("adminThemeEditionPlaceholder")}
                            aria-label={t("adminThemeEditionLabel")}
                        />
                    </div>
                </div>
            </AdminCard>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <AdminCard>
                    <AdminSectionHeader
                        className="mb-4 border-b border-[var(--tnl-border)] pb-3"
                        title={t("adminThemeCoreTitle")}
                        description={t("adminThemeCoreDesc")}
                    />
                    <div className="space-y-4">
                        {gsmKeys.map(({ key, label, desc, fallback }) => (
                            <AdminColorField
                                key={key}
                                label={label}
                                description={desc}
                                value={String(tokens[key] ?? fallback)}
                                onChange={(value) => setDraft({ ...tokens, [key]: value })}
                                disabled={reset.isPending}
                                testId={`theme-color-${key}`}
                                pickerTestId={`theme-gsm-${key}`}
                            />
                        ))}
                    </div>

                    <div className="border-t pt-4 mt-4 border-[var(--tnl-border)]" data-testid="theme-supporting-colours">
                        <AdminSectionHeader className="mb-3" title={t("adminThemeSupportingTitle")} />
                        <div className="space-y-4">
                            {colorKeys.map(({ key, label }) => (
                                <AdminColorField
                                    key={key}
                                    label={label}
                                    value={String(tokens[key] ?? "")}
                                    onChange={(value) => setDraft({ ...tokens, [key]: value })}
                                    disabled={reset.isPending}
                                    allowAlpha={key === "color_border"}
                                    testId={`theme-color-${key}`}
                                    pickerTestId={`theme-color-${key}`}
                                />
                            ))}
                        </div>
                    </div>
                </AdminCard>

                <div className="space-y-4">
                    <AdminCard>
                        <AdminSectionHeader
                            title={t("adminThemePreviewTitle")}
                            description={t("adminThemePreviewDesc")}
                        />

                        <div className="grid grid-cols-1 gap-3.5 mt-4 sm:grid-cols-2">
                            <div
                                className="rounded-xl p-4 border transition-colors shadow-sm"
                                style={{
                                    backgroundColor: tokens.color_surface || "#FAF7F2",
                                    color: tokens.color_body || "#141A16",
                                    borderColor: "color-mix(in srgb, var(--gsm-primary) 15%, transparent)",
                                }}
                            >
                                <div className="flex items-center justify-between pb-2 border-b border-[var(--tnl-border)]">
                                    <span className="text-xs font-bold tracking-wider uppercase opacity-80">{t("adminThemePreviewLightBadge")}</span>
                                    <span
                                        className="px-2 py-0.5 rounded-full text-xs font-bold"
                                        style={{
                                            backgroundColor: `color-mix(in srgb, ${activeEmerald} 16%, transparent)`,
                                            color: `color-mix(in srgb, ${activeEmerald} 35%, ${activeObsidian})`,
                                            border: `1px solid color-mix(in srgb, ${activeEmerald} 35%, transparent)`,
                                        }}
                                    >
                                        {t("adminThemeLivePulse")}
                                    </span>
                                </div>
                                <h3 className="text-sm font-extrabold mt-2.5" style={{ color: activePrimary }}>
                                    {t("adminThemeSampleTitle")}
                                </h3>
                                <p className="text-xs mt-1 opacity-80 line-clamp-2">
                                    {t("adminThemeSampleDesc")}
                                </p>
                                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        disabled
                                        aria-hidden="true"
                                        className="px-3 py-1.5 rounded-md text-xs font-bold shadow-sm opacity-70"
                                        style={{ backgroundColor: activePrimary, color: "var(--primary-foreground)" }}
                                    >
                                        {t("adminThemePreviewExplore")}
                                    </button>
                                    <span
                                        className="text-xs font-semibold underline underline-offset-2"
                                        style={{ color: activeTanText }}
                                    >
                                        {t("adminThemePreviewSyllabus")}
                                    </span>
                                </div>
                            </div>

                            <div
                                className="rounded-xl p-4 border transition-colors shadow-sm"
                                style={{
                                    backgroundColor: activeObsidian,
                                    color: "var(--tnl-inverse-foreground)",
                                    borderColor: "color-mix(in oklab, var(--gsm-emerald) 25%, transparent)",
                                }}
                            >
                                <div className="flex items-center justify-between pb-2 border-b border-[var(--tnl-inverse-border)]">
                                    <span className="text-xs font-bold tracking-wider uppercase" style={{ color: "var(--tnl-inverse-muted)" }}>{t("adminThemePreviewDarkBadge")}</span>
                                    <span
                                        className="px-2 py-0.5 rounded-full text-xs font-bold"
                                        style={{ backgroundColor: "color-mix(in oklab, var(--gsm-emerald) 20%, transparent)", color: darkEmerald, border: `1px solid color-mix(in oklab, ${darkEmerald} 25%, transparent)` }}
                                    >
                                        {t("adminThemeActiveNode")}
                                    </span>
                                </div>
                                <h3 className="text-sm font-extrabold mt-2.5" style={{ color: "var(--tnl-inverse-foreground)" }}>
                                    {t("adminThemeSampleTitle")}
                                </h3>
                                <p className="text-xs mt-1 line-clamp-2" style={{ color: "var(--tnl-inverse-muted)" }}>
                                    {t("adminThemeSampleDesc")}
                                </p>
                                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        disabled
                                        aria-hidden="true"
                                        className="px-3 py-1.5 rounded-md text-xs font-bold shadow-sm opacity-70"
                                        style={{ backgroundColor: activeAccent, color: activeObsidian }}
                                    >
                                        {t("adminThemePreviewRegister")}
                                    </button>
                                    <button
                                        type="button"
                                        disabled
                                        aria-hidden="true"
                                        className="px-2.5 py-1.5 rounded-md text-xs font-medium border opacity-70"
                                        style={{ borderColor: darkEmerald, color: darkEmerald }}
                                    >
                                        {t("adminThemePreviewSyllabusShort")}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </AdminCard>

                    <AdminCard>
                        <AdminSectionHeader
                            title={t("adminThemeContrastTitle")}
                            description={t("adminThemeContrastDesc")}
                        />
                        <ul className="mt-4 space-y-2" data-testid="theme-contrast-list">
                            <li className="text-xs text-[var(--tnl-body)]" data-testid="theme-contrast-scope">{t(localEdits ? contrastDraft?.fingerprint !== fingerprint || checkingContrast ? "adminThemeChecking" : "adminThemeCurrentChecks" : "adminThemeSavedChecks")}</li>
                            {localEdits && contrastDraft?.fingerprint === fingerprint && contrastError ? <li role="alert" className="text-sm text-[var(--tnl-danger)]">{t("adminThemeCheckError")}</li> : null}
                            {checks.map((check) => (
                                <li
                                    key={check.label}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-sm"
                                    style={{ borderColor: check.passes ? "var(--tnl-border)" : "var(--tnl-danger-border)" }}
                                    data-testid={`theme-contrast-${check.passes ? "pass" : "fail"}`}
                                >
                                    <span className="min-w-0 font-medium text-xs sm:text-sm [overflow-wrap:anywhere]">{check.label}</span>
                                    <span className="font-semibold text-xs shrink-0" style={{ color: check.passes ? "var(--tnl-emerald-text)" : "var(--tnl-danger)" }}>
                                        {check.ratio} {check.passes ? t("adminThemeContrastPass") : t("adminThemeContrastNeed").replace("{ratio}", String(check.required))}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </AdminCard>
                </div>
            </div>
            </>
            )}
        </div>
    );
}
