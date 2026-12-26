// Page builder: list of pages, then a block workbench with add / reorder /
// duplicate / hide / delete, live preview link and revision restore.

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useInRouterContext, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
    ArrowDown,
    ArrowUp,
    ChevronDown,
    Copy,
    Eye,
    EyeOff,
    History,
    Plus,
    Save,
} from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/api";
import { useMe } from "@/lib/api/hooks";
import type { PropertyEditorDraft } from "@/components/admin/repeaters/KeyValueMapEditor";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminSectionHeader, AdminStatusBadge, ConfirmButton, IssueList, adminError, issuesFromError } from "@/pages/admin/AdminUI";
import { AdminActionMenu } from "@/components/admin/AdminActions";
import { Spinner } from "@/components/site/Primitives";
import { InlineMediaField, MultiMediaField } from "@/components/admin/media";
import { KeyValueMapEditor, type PresetKeyConfig } from "@/components/admin/repeaters";
import { DEFAULT_CTA_BAND_PROPS } from "@/components/site/Blocks";
import { useAdminLocale, useAdminT, type AdminStringKey } from "@/lib/i18n/admin-i18n";
import { ReusableBlocks } from "@/components/admin/ReusableBlocks";
import type { Block, ListResponse, PageDoc, PageRevisionBrief, QualityIssue } from "@/lib/types/types";

type WorkingPage = PageDoc & { has_draft?: boolean; live_status?: string; meta_description?: string | null; meta_description_id?: string | null };

const BLOCK_LIBRARY: { type: string; label: AdminStringKey; description: AdminStringKey }[] = [
    { type: "hero", label: "adminPagesWidgetHero", description: "adminPagesWidgetHeroDescription" },
    { type: "inner_hero", label: "adminPagesWidgetInnerHero", description: "adminPagesWidgetInnerHeroDescription" },
    { type: "rich_text", label: "adminPagesWidgetRichText", description: "adminPagesWidgetRichTextDescription" },
    { type: "image", label: "adminImage", description: "adminPagesWidgetImageDescription" },
    { type: "gallery", label: "adminPagesWidgetGallery", description: "adminPagesWidgetGalleryDescription" },
    { type: "video", label: "adminVideo", description: "adminPagesWidgetVideoDescription" },
    { type: "feature_tiles", label: "adminPagesWidgetFeatureTiles", description: "adminPagesWidgetFeatureTilesDescription" },
    { type: "stats", label: "adminPagesWidgetStats", description: "adminPagesWidgetStatsDescription" },
    { type: "numbered_cards", label: "adminPagesWidgetNumberedCards", description: "adminPagesWidgetNumberedCardsDescription" },
    { type: "about", label: "adminPagesWidgetAbout", description: "adminPagesWidgetAboutDescription" },
    { type: "carousel", label: "adminPagesWidgetCarousel", description: "adminPagesWidgetCarouselDescription" },
    { type: "quick_links", label: "adminPagesWidgetQuickLinks", description: "adminPagesWidgetQuickLinksDescription" },
    { type: "member_sections", label: "adminPagesWidgetMemberSections", description: "adminPagesWidgetMemberSectionsDescription" },
    { type: "news_feed", label: "adminPagesWidgetNewsFeed", description: "adminPagesWidgetNewsFeedDescription" },
    { type: "partners", label: "adminPagesWidgetPartners", description: "adminPagesWidgetPartnersDescription" },
    { type: "cta_band", label: "adminPagesWidgetCtaBand", description: "adminPagesWidgetCtaBandDescription" },
    { type: "contact_panel", label: "adminPagesWidgetContactPanel", description: "adminPagesWidgetContactPanelDescription" },
    { type: "contact_form", label: "adminPagesWidgetContactForm", description: "adminPagesWidgetContactFormDescription" },
    { type: "map", label: "adminPagesWidgetMap", description: "adminPagesWidgetMapDescription" },
    { type: "timeline", label: "adminPagesWidgetTimeline", description: "adminPagesWidgetTimelineDescription" },
    { type: "accordion", label: "adminPagesWidgetAccordion", description: "adminPagesWidgetAccordionDescription" },
    { type: "download_list", label: "adminPagesWidgetDownloadList", description: "adminPagesWidgetDownloadListDescription" },
    { type: "html", label: "adminPagesWidgetHtml", description: "adminPagesWidgetHtmlDescription" },
    { type: "collection_list", label: "adminCollectionWidget", description: "adminCollectionWidgetDescription" },
    { type: "activity_tabs", label: "adminPagesWidgetActivityTabs", description: "adminPagesWidgetActivityTabsDescription" },
    { type: "publication_list", label: "adminPagesWidgetPublicationList", description: "adminPagesWidgetPublicationListDescription" },
];

const CTA_BAND_PRESETS: PresetKeyConfig[] = [
    { key: "eyebrow", label: "Kicker (English)", labelId: "Kicker (Inggris)", placeholder: "ROOM B-301 · SURABAYA", placeholderId: "ROOM B-301 · SURABAYA" },
    { key: "eyebrow_id", label: "Kicker (Bahasa Indonesia)", labelId: "Kicker (Bahasa Indonesia)", placeholder: "RUANG B-301 · SURABAYA", placeholderId: "RUANG B-301 · SURABAYA" },
    { key: "title", label: "Headline (English)", labelId: "Judul Utama (Inggris)", placeholder: "Interested in collaborating with Laboratory TNL?", placeholderId: "Interested in collaborating with Laboratory TNL?" },
    { key: "title_id", label: "Headline (Bahasa Indonesia)", labelId: "Judul Utama (Bahasa Indonesia)", placeholder: "Tertarik berkolaborasi dengan Laboratorium TNL?", placeholderId: "Tertarik berkolaborasi dengan Laboratorium TNL?" },
    { key: "title_before", label: "Split Title Before (EN)", labelId: "Awal Judul Terpisah (EN)", placeholder: "Optional prefix before accent", placeholderId: "Opsional awal sebelum aksen (EN)" },
    { key: "title_accent", label: "Split Title Accent (EN)", labelId: "Kata Aksen Judul (EN)", placeholder: "Optional italic accent word", placeholderId: "Opsional kata aksen miring (EN)" },
    { key: "title_after", label: "Split Title After (EN)", labelId: "Akhir Judul Terpisah (EN)", placeholder: "Optional suffix after accent", placeholderId: "Opsional akhir setelah aksen (EN)" },
    { key: "title_before_id", label: "Split Title Before (ID)", labelId: "Awal Judul Terpisah (ID)", placeholder: "Optional prefix before accent (ID)", placeholderId: "Opsional awal judul (ID)" },
    { key: "title_accent_id", label: "Split Title Accent (ID)", labelId: "Kata Aksen Judul (ID)", placeholder: "Optional italic accent word (ID)", placeholderId: "Opsional kata aksen miring (ID)" },
    { key: "title_after_id", label: "Split Title After (ID)", labelId: "Akhir Judul Terpisah (ID)", placeholder: "Optional suffix after accent (ID)", placeholderId: "Opsional akhir judul (ID)" },
    { key: "body", label: "Body Copy (English)", labelId: "Teks Isi (Inggris)", placeholder: "Supporting paragraph...", placeholderId: "Supporting paragraph..." },
    { key: "body_id", label: "Body Copy (Bahasa Indonesia)", labelId: "Teks Isi (Bahasa Indonesia)", placeholder: "Paragraf pendukung...", placeholderId: "Paragraf pendukung..." },
    { key: "button_label", label: "Primary Button Label (EN)", labelId: "Label Tombol Utama (EN)", placeholder: "Collaborate with us", placeholderId: "Collaborate with us" },
    { key: "button_label_id", label: "Primary Button Label (ID)", labelId: "Label Tombol Utama (ID)", placeholder: "Kolaborasi Riset", placeholderId: "Kolaborasi Riset" },
    { key: "button_url", label: "Primary Button URL", labelId: "URL Tombol Utama", placeholder: "/contact", placeholderId: "/contact" },
    { key: "secondary_label", label: "Secondary Button Label (EN)", labelId: "Label Tombol Sekunder (EN)", placeholder: "Optional second CTA label", placeholderId: "Optional second CTA label" },
    { key: "secondary_label_id", label: "Secondary Button Label (ID)", labelId: "Label Tombol Sekunder (ID)", placeholder: "Opsional label CTA kedua (ID)", placeholderId: "Opsional label CTA kedua (ID)" },
    { key: "secondary_url", label: "Secondary Button URL", labelId: "URL Tombol Sekunder", placeholder: "/activity", placeholderId: "/activity" },
];

export default function PagesList() {
    const inRouter = useInRouterContext();
    return inRouter ? <PagesListWithRouter /> : <PagesListStandalone />;
}

function PagesListWithRouter() {
    const [searchParams, setSearchParams] = useSearchParams();
    const selected = searchParams.get("selected");
    const setSelected = (nextId: string | null) => {
        setSearchParams((prev) => {
            const updated = new URLSearchParams(prev);
            if (nextId) updated.set("selected", nextId);
            else updated.delete("selected");
            return updated;
        }, { replace: true });
    };
    return <PagesListContent inRouter selected={selected} setSelected={setSelected} />;
}

function PagesListStandalone() {
    const [selected, setSelected] = useState<string | null>(() => new URLSearchParams(window.location.search).get("selected"));
    return <PagesListContent inRouter={false} selected={selected} setSelected={setSelected} />;
}

function PagesListContent({
    inRouter,
    selected,
    setSelected,
}: {
    inRouter: boolean;
    selected: string | null;
    setSelected: (nextId: string | null) => void;
}) {
    const t = useAdminT();
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin", "pages"],
        queryFn: () => apiGet<ListResponse<PageDoc>>("/admin/pages"),
        retry: false,
    });
    const qc = useQueryClient();
    const [newSlug, setNewSlug] = useState("");
    const [newTitle, setNewTitle] = useState("");

    const createPage = useMutation({
        mutationFn: () => apiPost<PageDoc>("/admin/pages", { slug: newSlug || newTitle, title: newTitle }),
        onSuccess: (page) => {
            void qc.invalidateQueries({ queryKey: ["admin", "pages"] });
            setNewSlug("");
            setNewTitle("");
            setSelected(page.id);
            toast.success(t("adminPagesCreated"));
        },
        onError: (err) => toast.error(adminError(err, t("adminPagesCreateError"))),
    });

    if (selected) {
        return <PageBuilder pageId={selected} onBack={() => setSelected(null)} />;
    }

    const pages = data?.items ?? [];

    return (
        <div className="space-y-4" data-testid="pages-list-page">
            <AdminPageHeader
                title={t("adminPagesTitle")}
                description={t("adminPagesDescription")}
                actions={
                    inRouter ? (
                        <Link to="/admin/content/collections" className="tnl-btn tnl-btn-outline">{t("adminCollections")}</Link>
                    ) : (
                        <a href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/admin/content/collections`} className="tnl-btn tnl-btn-outline">{t("adminCollections")}</a>
                    )
                }
                testId="pages-header"
            />

            <AdminCard>
                <AdminSectionHeader title={t("adminPagesCreateHeading")} />
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                    <input
                        className="tnl-field"
                        placeholder={t("adminPagesTitlePlaceholder")}
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        aria-label={t("adminPagesNewTitle")}
                        data-testid="new-page-title-input"
                    />
                    <input
                        className="tnl-field"
                        placeholder={t("adminPagesSlugPlaceholder")}
                        value={newSlug}
                        onChange={(e) => setNewSlug(e.target.value)}
                        aria-label={t("adminPagesNewSlug")}
                        data-testid="new-page-slug-input"
                    />
                    <button
                        type="button"
                        onClick={() => createPage.mutate()}
                        className="tnl-btn tnl-btn-primary h-11 min-h-11"
                        disabled={!newTitle.trim() || createPage.isPending}
                        data-testid="new-page-create-button"
                    >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {t("adminCreate")}
                    </button>
                </div>
            </AdminCard>

            {isLoading ? (
                <Spinner label={t("adminPagesLoading")} />
            ) : isError ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminActionFailed"))}
                    onRetry={() => void refetch()}
                />
            ) : pages.length === 0 ? (
                <AdminCard>
                    <p className="text-sm text-[var(--tnl-body)]" data-testid="pages-empty">
                        {t("adminPagesEmpty")}
                    </p>
                </AdminCard>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {pages.map((page) => (
                        <button
                            key={page.id}
                            type="button"
                            onClick={() => setSelected(page.id)}
                            className="block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gsm-border-focus)]"
                            data-testid={`page-card-${page.slug}`}
                        >
                            <AdminCard hoverable className="h-full">
                                <div className="flex items-center justify-between gap-3">
                                    <h3 className="text-base font-semibold text-[var(--tnl-heading)]">{page.title}</h3>
                                    <AdminStatusBadge variant={page.status === "published" ? "published" : "draft"} />
                                </div>
                                <p className="mt-1 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                                    /{page.slug === "home" ? "" : page.slug}
                                </p>
                                <p className="mt-3 text-sm text-[var(--tnl-body)]">{(page.blocks ?? []).length} {t("adminPagesWidgetCount")}</p>
                            </AdminCard>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function PageBuilder({ pageId, onBack }: { pageId: string; onBack: () => void }) {
    const { locale } = useAdminLocale();
    const loc = locale === "id" ? "id-ID" : "en-GB";
    const t = useAdminT();
    const invalidJson = t("adminPagesInvalidJson");
    const qc = useQueryClient();
    const { data: me } = useMe();
    const [showLibrary, setShowLibrary] = useState(false);
    const [showRevisions, setShowRevisions] = useState(false);
    const [editingBlock, setEditingBlock] = useState<string | null>(null);
    const [propsText, setPropsText] = useState("");
    const [propsBaseline, setPropsBaseline] = useState("");
    const [metadataDirty, setMetadataDirty] = useState(false);
    const [metadataGeneration, setMetadataGeneration] = useState(0);
    const [blockGeneration, setBlockGeneration] = useState(0);
    const [metadataDraft, setMetadataDraft] = useState<PageMetadata | null>(null);
    const [initialMetadata, setInitialMetadata] = useState<PageMetadata | null>(null);
    const [propertyDraft, setPropertyDraft] = useState<PropertyEditorDraft>({ fields: {} });
    const [recovery, setRecovery] = useState<PageRecovery | null>(null);
    const [recoveryError, setRecoveryError] = useState(false);
    const checkedRecovery = useRef<string | null>(null);
    const [loadedRecovery, setLoadedRecovery] = useState<string | null>(null);
    const [propsError, setPropsError] = useState<string | null>(null);
    const [visualPropsValid, setVisualPropsValid] = useState(true);
    const [issues, setIssues] = useState<QualityIssue[]>([]);
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const blockDirty = editingBlock !== null && (propsText !== propsBaseline || !visualPropsValid);
    const dirty = blockDirty || metadataDirty;
    const recoveryKey = me?.id && me.role ? `tnl-page-recovery:${encodeURIComponent(me.id)}:${encodeURIComponent(pageId)}` : null;

    const { data: page, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin", "page", pageId],
        queryFn: () => apiGet<WorkingPage>(`/admin/pages/${pageId}`),
        retry: false,
    });

    const {
        data: revisions,
        isLoading: revisionsLoading,
        isError: revisionsError,
        error: revisionsErr,
        refetch: refetchRevisions,
    } = useQuery({
        queryKey: ["admin", "page-revisions", pageId],
        queryFn: () => apiGet<ListResponse<PageRevisionBrief>>(`/admin/pages/${pageId}/revisions`),
        retry: false,
        enabled: showRevisions,
    });

    const serverBlockText = editingBlock === null ? null : JSON.stringify(page?.blocks?.find((block) => block.id === editingBlock)?.props ?? {}, null, 2);
    if (serverBlockText !== null && !blockDirty && serverBlockText !== propsBaseline) {
        setPropertyDraft({ fields: {} });
        setBlockGeneration((value) => value + 1);
        setPropsText(serverBlockText);
        setPropsBaseline(serverBlockText);
    }

    useEffect(() => {
        if (!recoveryKey || !page || checkedRecovery.current === recoveryKey) return;
        if (checkedRecovery.current && checkedRecovery.current !== recoveryKey) {
            setEditingBlock(null);
            setPropsText("");
            setPropsBaseline("");
            setVisualPropsValid(true);
            setPropertyDraft({ fields: {} });
            setBlockGeneration((value) => value + 1);
            setMetadataDirty(false);
            setInitialMetadata(null);
            setMetadataDraft(null);
            setMetadataGeneration((value) => value + 1);
        }
        checkedRecovery.current = recoveryKey;
        setRecovery(null);
        try {
            const raw = sessionStorage.getItem(recoveryKey);
            if (!raw) return;
            const found = readRecovery(raw, me!.id, pageId);
            // Restore the external session-storage snapshot after the authenticated owner is committed.
            // eslint-disable-next-line react/set-state-in-effect
            if (found) setRecovery(found);
            else sessionStorage.removeItem(recoveryKey);
        } catch { setRecoveryError(true); }
        finally { setLoadedRecovery(recoveryKey); }
    }, [recoveryKey, page, me, pageId]);

    useEffect(() => {
        if (!recoveryKey || loadedRecovery !== recoveryKey || recovery) return;
        try {
            if (!dirty) { sessionStorage.removeItem(recoveryKey); return; }
            const copy: PageRecovery = {
                version: 1, owner: me!.id, pageId, timestamp: Date.now(),
                metadata: metadataDirty ? metadataDraft : null,
                block: blockDirty && editingBlock ? { id: editingBlock, text: propsText, valid: visualPropsValid, editor: propertyDraft } : null,
            };
            const serialized = JSON.stringify(copy);
            if (serialized.length > MAX_RECOVERY_SIZE) throw new Error("Recovery limit");
            sessionStorage.setItem(recoveryKey, serialized);
            // Report whether the external storage write succeeded; this cannot be derived from form state.
            // eslint-disable-next-line react/set-state-in-effect
            setRecoveryError(false);
        } catch { setRecoveryError(true); }
    }, [recoveryKey, loadedRecovery, recovery, dirty, metadataDirty, metadataDraft, blockDirty, editingBlock, propsText, visualPropsValid, propertyDraft, me, pageId]);

    const discardRecovery = () => {
        if (recoveryKey) {
            try { sessionStorage.removeItem(recoveryKey); } catch { setRecoveryError(true); }
        }
        setRecovery(null);
    };

    // Closing/reloading and explicit in-app navigation must not silently drop edits.
    useEffect(() => {
        if (!dirty) return;
        const beforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("beforeunload", beforeUnload);
        return () => window.removeEventListener("beforeunload", beforeUnload);
    }, [dirty]);

    useEffect(() => {
        if (!dirty && !busy) return;
        const guardLink = (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
            if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
            const destination = new URL(link.href, window.location.href);
            if (destination.pathname === window.location.pathname && destination.search === window.location.search) return;
            if (busyRef.current || (dirty && !window.confirm(t("adminPagesDiscardChanges")))) {
                event.preventDefault();
                event.stopPropagation();
            } else if (recoveryKey) {
                try { sessionStorage.removeItem(recoveryKey); } catch { /* Leaving is explicitly approved. */ }
            }
        };
        document.addEventListener("click", guardLink, true);
        return () => document.removeEventListener("click", guardLink, true);
    }, [dirty, busy, t, recoveryKey]);

    const confirmDiscard = () => !dirty || window.confirm(t("adminPagesDiscardChanges"));
    const leave = () => { if (!busyRef.current && confirmDiscard()) { discardRecovery(); onBack(); } };

    // Invalid JSON must be reported inline instead of silently discarded.
    const [validatedProps, setValidatedProps] = useState({ text: propsText, invalidJson });
    if (validatedProps.text !== propsText || validatedProps.invalidJson !== invalidJson) {
        setValidatedProps({ text: propsText, invalidJson });
        try {
            const parsed: unknown = propsText.trim() ? JSON.parse(propsText) : {};
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("object required");
            setPropsError(null);
        } catch {
            setPropsError(invalidJson);
        }
    }

    const refresh = (updated?: PageDoc) => {
        if (updated) qc.setQueryData(["admin", "page", pageId], updated);
        void qc.invalidateQueries({ queryKey: ["admin", "pages"] });
    };

    const mutate = <T,>(fn: () => Promise<T>, success: string, onSuccess?: (result: T) => void): Promise<void> => {
        if (busyRef.current) return Promise.resolve();
        busyRef.current = true;
        setBusy(true);
        // Cancel in-flight query writes so an old GET cannot overwrite this mutation.
        return qc.cancelQueries({ queryKey: ["admin", "page", pageId], exact: true })
            .then(fn)
            .then((res) => {
                refresh(res as unknown as PageDoc);
                onSuccess?.(res);
                toast.success(success);
            })
            .catch((err) => {
                const found = issuesFromError(err);
                if (found.length) setIssues(found);
                toast.error(adminError(err, t("adminPagesSaveError")));
                void qc.invalidateQueries({ queryKey: ["admin", "page", pageId] });
            })
            .finally(() => {
                busyRef.current = false;
                setBusy(false);
            });
    };

    if (isError && !page) {
        return (
            <AdminErrorBanner
                message={adminError(error, t("adminPagesLoadError"))}
                onRetry={() => void refetch()}
            />
        );
    }
    if (isLoading || !page) {
        return <Spinner label={t("adminPagesLoadingPage")} />;
    }

    const blocks = page.blocks ?? [];
    const missingRecoveryBlock = Boolean(recovery?.block && !blocks.some((block) => block.id === recovery.block!.id));

    const move = (index: number, delta: number) => {
        const next = [...blocks];
        const target = index + delta;
        if (target < 0 || target >= next.length) return;
        [next[index], next[target]] = [next[target], next[index]];
        mutate(() => apiPost<PageDoc>(`/admin/pages/${pageId}/reorder`, { order: next.map((b) => b.id) }), t("adminPagesOrderUpdated"));
    };

    const addBlock = (type: string) => {
        setShowLibrary(false);
        const defaultProps = type === "collection_list"
            ? { collection_key: "" }
            : type === "cta_band"
                ? { ...DEFAULT_CTA_BAND_PROPS }
                : {};
        mutate(() => apiPost<PageDoc>(`/admin/pages/${pageId}/blocks`, { type, props: defaultProps }), t("adminPagesWidgetAdded"));
    };

    const saveProps = (block: Block) => {
        let parsed: Record<string, unknown>;
        try {
            parsed = propsText.trim() ? JSON.parse(propsText) : {};
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("object required");
        } catch {
            setPropsError(invalidJson);
            return;
        }
        mutate(() => apiPatch<PageDoc>(`/admin/pages/${pageId}/blocks/${block.id}`, { props: parsed }), t("adminPagesWidgetUpdated"), (updated) => {
            const text = JSON.stringify(updated.blocks?.find((item) => item.id === block.id)?.props ?? parsed, null, 2);
            setPropsText(text);
            setPropsBaseline(text);
            setVisualPropsValid(true);
            setPropertyDraft({ fields: {} });
            setBlockGeneration((value) => value + 1);
        });
    };

    const replacePropsText = (text: string) => {
        if (!visualPropsValid && !window.confirm(t("adminPagesDiscardChanges"))) return;
        // The outer JSON/media source becomes authoritative; remount local visual/raw drafts.
        setPropsText(text);
        setPropertyDraft({ fields: {} });
        setVisualPropsValid(true);
        setBlockGeneration((value) => value + 1);
    };

    const publish = (status: string) => {
        if (busyRef.current || dirty) return;
        setIssues([]);
        qc.setQueryData<WorkingPage>(["admin", "page", pageId], (old) => (old ? { ...old, status } : old));
        mutate(() => apiPatch<PageDoc>(`/admin/pages/${pageId}`, { status }), status === "published" ? t("adminPagesPublished") : t("adminPagesUnpublished"));
    };

    return (
        <div className="cms-content-editor space-y-4" data-testid={`page-builder-${page.slug}`}>
            {/* Sticky Action Bar */}
            <div
                className="cms-editor-bar sticky top-0 z-20 -mx-4 -mt-4 border-b px-4 lg:-mx-6 lg:-mt-6 lg:px-6"
                style={{
                    borderColor: "var(--tnl-border)",
                    background: "var(--card)",
                    boxShadow: "0 12px 24px -24px color-mix(in srgb, var(--tnl-heading) 60%, transparent)",
                }}
                data-testid="page-builder-sticky-bar"
            >
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-[1_1_16rem]">
                        <h1 className="truncate text-lg font-semibold text-[var(--tnl-heading)]" data-testid="page-builder-title">
                            {page.title}
                        </h1>
                        <p className="text-xs text-[var(--tnl-body)] truncate">
                            /{page.slug === "home" ? "" : page.slug} · {t("adminStatus")}: <span className="font-semibold capitalize">{page.status === "published" ? t("adminPublished").toLowerCase() : page.status === "draft" ? t("adminDraft").toLowerCase() : page.status}</span>
                        </p>
                    </div>

                    <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
                        <button type="button" onClick={leave} disabled={busy} className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" data-testid="page-back-button">
                            {t("adminPagesAllPages")}
                        </button>
                        {page.status === "published" ? (
                            <>
                            {page.has_draft ? <button type="button" onClick={() => publish("published")} disabled={busy || dirty} aria-busy={busy} className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm disabled:opacity-60" data-testid="page-publish-button">{t("adminDraftPublish")}</button> : null}
                            </>
                        ) : (
                            <button type="button" onClick={() => publish("published")} disabled={busy || dirty} aria-busy={busy} className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm disabled:opacity-60" data-testid="page-publish-button">
                                {t("adminPublish")}
                            </button>
                        )}
                        <AdminActionMenu
                            label={t("adminMoreActions")}
                            testId="page-more-actions"
                            items={[
                                {
                                    id: "preview",
                                    label: t("adminPagesPreview"),
                                    href: `${import.meta.env.BASE_URL.replace(/\/$/, "")}/p/${encodeURIComponent(page.slug)}?preview=${encodeURIComponent(page.id)}`,
                                    target: "_blank",
                                    rel: "noopener noreferrer",
                                    testId: "page-preview-link",
                                },
                                {
                                    id: "revisions",
                                    label: t("adminPagesRevisions"),
                                    icon: History,
                                    onSelect: () => setShowRevisions((v) => !v),
                                    testId: "page-revisions-button",
                                },
                                ...(page.status === "published" ? [{
                                    id: "unpublish",
                                    label: t("adminUnpublish"),
                                    disabled: busy || dirty,
                                    onSelect: () => publish("draft"),
                                    testId: "page-unpublish-button",
                                }] : []),
                            ]}
                        />
                    </div>
                </div>
            </div>

            {isError ? <AdminErrorBanner message={adminError(error, t("adminPagesLoadError"))} onRetry={() => void refetch()} /> : null}
            {recovery ? <AdminCard>
                <p className="text-sm">{t("adminEditorRecoveryFound").replace("{time}", new Date(recovery.timestamp).toLocaleString(loc))}</p>
                {missingRecoveryBlock ? <div className="mt-3 space-y-2">
                    <p role="alert" className="text-sm">{t("adminPagesRecoveryMissingBlock")}</p>
                    <label htmlFor="missing-widget-recovery" className="block text-sm">{t("adminPagesRecoverySettings")}</label>
                    <textarea id="missing-widget-recovery" className="tnl-field min-h-32 font-mono" readOnly value={JSON.stringify(recovery.block, null, 2)} />
                </div> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={missingRecoveryBlock || busy} className="tnl-btn tnl-btn-primary h-11 min-h-11" data-testid="page-recovery-restore" onClick={() => {
                        if (!confirmDiscard()) return;
                        const saved = recovery;
                        setInitialMetadata(saved.metadata);
                        setMetadataGeneration((value) => value + 1);
                        if (saved.block && blocks.some((block) => block.id === saved.block!.id)) {
                            setEditingBlock(saved.block.id);
                            setPropsText(saved.block.text);
                            setPropsBaseline(JSON.stringify(blocks.find((block) => block.id === saved.block!.id)!.props ?? {}, null, 2));
                            setVisualPropsValid(saved.block.valid);
                            setPropertyDraft(saved.block.editor);
                        }
                        setRecovery(null);
                    }}>{t("adminEditorRecoveryRestore")}</button>
                    <button type="button" className="tnl-btn tnl-btn-outline h-11 min-h-11" data-testid="page-recovery-discard" onClick={discardRecovery}>{t("adminEditorRecoveryDiscard")}</button>
                </div>
            </AdminCard> : null}
            {recoveryError ? <p role="alert" className="text-sm text-[var(--tnl-danger)]">{t("adminEditorBrowserCopyError")}</p> : null}

            {page.has_draft ? <p className="text-sm" role="status">{t("adminDraftStaged")}</p> : null}
            {dirty ? <p className="text-sm" role="status" data-testid="page-local-unsaved">{t("adminEditorUnsavedServer")}</p> : null}
            <PageDetails key={`${page.id}:${metadataGeneration}`} page={page} initialValues={initialMetadata} busy={busy} onValuesChange={setMetadataDraft} onDirtyChange={setMetadataDirty} onSave={(values) => mutate(() => apiPatch<PageDoc>(`/admin/pages/${pageId}`, values), t("adminPagesWidgetUpdated"))} onDelete={() => {
                if (busyRef.current || !confirmDiscard()) return;
                busyRef.current = true;
                setBusy(true);
                return apiDelete(`/admin/pages/${pageId}`).then(() => { discardRecovery(); void qc.invalidateQueries({ queryKey: ["admin", "pages"] }); onBack(); }, (err) => { toast.error(adminError(err, t("adminPagesSaveError"))); }).finally(() => { busyRef.current = false; setBusy(false); });
            }} />

            {issues.length ? (
                <AdminCard>
                    <p className="mb-2 text-sm font-semibold">{t("adminPagesCannotPublish")}</p>
                    <IssueList issues={issues} testId="page-builder-issues" />
                </AdminCard>
            ) : null}

            <ReusableBlocks pageId={pageId} blocks={blocks} onApplied={refresh} />

            {showRevisions ? (
                <AdminCard>
                    <AdminSectionHeader title={t("adminPagesRevisions")} />
                    {revisionsLoading ? (
                        <div className="mt-3"><Spinner label={t("adminLoading")} /></div>
                    ) : revisionsError ? (
                        <div className="mt-3">
                            <AdminErrorBanner
                                message={adminError(revisionsErr, t("adminActionFailed"))}
                                onRetry={() => void refetchRevisions()}
                            />
                        </div>
                    ) : (
                    <ul className="mt-3 space-y-2 text-sm">
                        {(revisions?.items ?? []).map((rev) => (
                            <li
                                key={rev.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--tnl-border)] px-4 py-3"
                                data-testid={`revision-${rev.id}`}
                            >
                                <span>
                                    {new Date(rev.saved_at).toLocaleString(loc)} · {rev.saved_by || t("adminPagesUnknownAuthor")} · {rev.block_count} {t("adminPagesWidgetCount")}
                                </span>
                                <ConfirmButton label={t("adminPagesRestore")} confirmLabel={t("adminPagesRestore")} question={t("adminRestoreRevisionQuestion")} variant="primary" disabled={busy} onConfirm={() => {
                                    if (!confirmDiscard()) return;
                                    return mutate(() => apiPost<PageDoc>(`/admin/pages/${pageId}/revisions/${rev.id}/restore`), t("adminPagesRestored"), () => {
                                        setEditingBlock(null);
                                        setPropsText("");
                                        setPropsBaseline("");
                                        setVisualPropsValid(true);
                                        setMetadataDirty(false);
                                        setInitialMetadata(null);
                                        setPropertyDraft({ fields: {} });
                                        discardRecovery();
                                        setMetadataGeneration((value) => value + 1);
                                    });
                                }} testId={`revision-restore-${rev.id}`} />
                            </li>
                        ))}
                        {!(revisions?.items ?? []).length ? (
                            <li className="text-[var(--tnl-body)]">{t("adminPagesNoRevisions")}</li>
                        ) : null}
                    </ul>
                    )}
                </AdminCard>
            ) : null}

            <div>
                <button type="button" onClick={() => setShowLibrary((v) => !v)} className="tnl-btn tnl-btn-primary h-11 min-h-11" data-testid="add-widget-button">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t("adminPagesAddWidget")}
                </button>
            </div>

            {showLibrary ? (
                <AdminCard>
                    <AdminSectionHeader title={t("adminPagesChooseWidget")} />
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {BLOCK_LIBRARY.map((item) => (
                            <button
                                key={item.type}
                                type="button"
                                onClick={() => addBlock(item.type)}
                                disabled={busy}
                                className="rounded-xl border border-[var(--tnl-border)] bg-[var(--card)] p-4 text-left transition-colors hover:border-[var(--tnl-green)] disabled:opacity-50"
                                data-testid={`widget-option-${item.type}`}
                            >
                                <span className="block text-sm font-bold">{t(item.label)}</span>
                                <span className="mt-1 block text-xs" style={{ color: "var(--tnl-body)" }}>
                                    {t(item.description)}
                                </span>
                            </button>
                        ))}
                    </div>
                </AdminCard>
            ) : null}

            <div className="space-y-3">
                {blocks.map((block, index) => {
                    const meta = BLOCK_LIBRARY.find((b) => b.type === block.type);
                    return (
                        <AdminCard key={block.id} className={block.hidden ? "opacity-60" : ""}>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>
                                        {String(index + 1).padStart(2, "0")}
                                    </span>
                                    <h3 className="text-base font-semibold text-[var(--tnl-heading)]" data-testid={`block-title-${block.id}`}>
                                        {meta ? t(meta.label) : block.type}
                                        {block.hidden ? t("adminPagesHiddenSuffix") : ""}
                                    </h3>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (busyRef.current || (blockDirty && !window.confirm(t("adminPagesDiscardChanges")))) return;
                                            setEditingBlock(editingBlock === block.id ? null : block.id);
                                            setVisualPropsValid(true);
                                            setPropertyDraft({ fields: {} });
                                            const text = JSON.stringify(block.props ?? {}, null, 2);
                                            setPropsText(text);
                                            setPropsBaseline(text);
                                        }}
                                        disabled={busy}
                                        aria-expanded={editingBlock === block.id}
                                        className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
                                        data-testid={`block-edit-${block.id}`}
                                    >
                                        {t("adminSettings")}
                                    </button>
                                    <AdminActionMenu
                                        label={t("adminRowActions").replace("{name}", meta ? t(meta.label) : block.type)}
                                        iconOnly
                                        disabled={busy}
                                        testId={`block-actions-${block.id}`}
                                        items={[
                                            { id: "up", label: t("adminPagesMoveUp"), icon: ArrowUp, disabled: index === 0 || busy, onSelect: () => move(index, -1), testId: `block-up-${block.id}` },
                                            { id: "down", label: t("adminPagesMoveDown"), icon: ArrowDown, disabled: index === blocks.length - 1 || busy, onSelect: () => move(index, 1), testId: `block-down-${block.id}` },
                                            { id: "toggle", label: block.hidden ? t("adminPagesShowWidget") : t("adminPagesHideWidget"), icon: block.hidden ? EyeOff : Eye, disabled: busy, onSelect: () => mutate(() => apiPatch<PageDoc>(`/admin/pages/${pageId}/blocks/${block.id}`, { hidden: !block.hidden }), block.hidden ? t("adminPagesWidgetShown") : t("adminPagesWidgetHidden")), testId: `block-toggle-${block.id}` },
                                            { id: "duplicate", label: t("adminPagesDuplicateWidget"), icon: Copy, disabled: busy, onSelect: () => mutate(() => apiPost<PageDoc>(`/admin/pages/${pageId}/blocks/${block.id}/duplicate`), t("adminPagesWidgetDuplicated")), testId: `block-duplicate-${block.id}` },
                                            { id: "delete", label: t("adminRemove"), danger: true, separatorBefore: true, disabled: busy, onSelect: () => {
                                                if (editingBlock === block.id && blockDirty && !window.confirm(t("adminPagesDiscardChanges"))) return;
                                                return mutate(() => apiDelete<PageDoc>(`/admin/pages/${pageId}/blocks/${block.id}`), t("adminPagesWidgetRemoved"), () => {
                                                    if (editingBlock === block.id) { setEditingBlock(null); setVisualPropsValid(true); }
                                                });
                                            }, confirm: { question: t("adminPagesRemoveQuestion"), confirmLabel: t("adminPagesRemoveConfirm") }, testId: `block-delete-${block.id}` },
                                        ]}
                                    />
                                </div>
                            </div>

                            {editingBlock === block.id ? (
                                <fieldset disabled={busy} className="mt-4 min-w-0 space-y-3">
                                    <legend className="sr-only">{t("adminPagesWidgetSettings")}</legend>
                                    {block.type === "image" && (
                                        <InlineMediaField
                                            label={t("adminPagesBlockImage")}
                                            value={(() => {
                                                try {
                                                    const p = JSON.parse(propsText);
                                                    return p.url || "";
                                                } catch {
                                                    return "";
                                                }
                                            })()}
                                            onChange={(newUrl) => {
                                                try {
                                                    const p = JSON.parse(propsText);
                                                    p.url = newUrl;
                                                    replacePropsText(JSON.stringify(p, null, 2));
                                                } catch {
                                                    setPropsError(invalidJson);
                                                }
                                            }}
                                            defaultFolder="pages"
                                            aspect="video"
                                            testId={`block-image-picker-${block.id}`}
                                        />
                                    )}

                                    {block.type === "gallery" && (
                                        <MultiMediaField
                                            label={t("adminPagesGalleryImages")}
                                            value={(() => {
                                                try {
                                                    const p = JSON.parse(propsText);
                                                    if (Array.isArray(p.images)) {
                                                        return p.images.map((im: any) => (typeof im === "string" ? im : im.url)).filter(Boolean);
                                                    }
                                                    return [];
                                                } catch {
                                                    return [];
                                                }
                                            })()}
                                            onChange={(newUrls: string[]) => {
                                                try {
                                                    const p = JSON.parse(propsText);
                                                    const remaining: unknown[] = Array.isArray(p.images) ? [...p.images] : [];
                                                    p.images = newUrls.map((url) => {
                                                        const existing = remaining.findIndex((item) => typeof item === "string" ? item === url : item !== null && typeof item === "object" && "url" in item && item.url === url);
                                                        return existing < 0 ? { url, alt: "" } : remaining.splice(existing, 1)[0];
                                                    });
                                                    replacePropsText(JSON.stringify(p, null, 2));
                                                } catch {
                                                    setPropsError(invalidJson);
                                                }
                                            }}
                                            defaultFolder="pages"
                                            testId={`block-gallery-picker-${block.id}`}
                                        />
                                    )}

                                    <div className="pt-1">
                                        {!propsError ? <KeyValueMapEditor
                                            key={`${block.id}:${metadataGeneration}:${blockGeneration}`}
                                            initialDraft={propertyDraft}
                                            onDraftChange={setPropertyDraft}
                                            label={t("adminPagesWidgetSettings")}
                                            presetKeys={block.type === "cta_band" ? CTA_BAND_PRESETS : undefined}
                                            value={(() => {
                                                try {
                                                    return JSON.parse(propsText);
                                                } catch {
                                                    return {};
                                                }
                                            })()}
                                            onChange={(newObj) => {
                                                setPropsText(JSON.stringify(newObj, null, 2));
                                            }}
                                            onValidityChange={setVisualPropsValid}
                                            help={t("adminPagesPropsHelp")}
                                            testId={`block-props-${block.id}`}
                                        /> : null}
                                    </div>
                                    <details className="pt-1">
                                        <summary className="flex min-h-11 cursor-pointer items-center text-xs font-medium text-[var(--tnl-tan-text)]">
                                            {t("adminPagesRawJson")}
                                        </summary>
                                        <div className="mt-2">
                                            <label htmlFor={`props-raw-${block.id}`} className="mb-1 block text-xs font-medium">
                                                {t("adminPagesPropsJson")}
                                            </label>
                                            <textarea
                                                id={`props-raw-${block.id}`}
                                                aria-label={t("adminPagesPropsJson")}
                                                rows={4}
                                                value={propsText}
                                                aria-invalid={Boolean(propsError)}
                                                aria-describedby={propsError ? `props-error-${block.id}` : undefined}
                                                onChange={(e) => replacePropsText(e.target.value)}
                                                className={`tnl-field font-mono text-xs ${propsError ? "border-[var(--tnl-danger)]" : ""}`}
                                            />
                                        </div>
                                    </details>
                                    {propsError ? (
                                        <p id={`props-error-${block.id}`} role="alert" data-testid="pages-json-error" className="mt-2 text-xs text-[var(--tnl-danger)]">
                                            {propsError}
                                        </p>
                                    ) : null}
                                    <button type="button" onClick={() => saveProps(block)} disabled={Boolean(propsError) || !visualPropsValid || busy} className="tnl-btn tnl-btn-primary mt-3 h-11 min-h-11 text-sm disabled:opacity-50" data-testid={`block-props-save-${block.id}`}>
                                        <Save className="h-4 w-4" aria-hidden="true" />
                                        {t("adminPagesSaveSettings")}
                                    </button>
                                </fieldset>
                            ) : null}
                        </AdminCard>
                    );
                })}
                {blocks.length === 0 ? (
                    <AdminCard>
                        <p className="text-sm text-[var(--tnl-body)]" data-testid="page-builder-empty">
                            {t("adminPagesEmptyBuilder")}
                        </p>
                    </AdminCard>
                ) : null}
            </div>
        </div>
    );
}

type PageMetadata = { title: string; title_id: string; meta_description: string; meta_description_id: string };
const pageMetadata = (page: WorkingPage): PageMetadata => ({ title: page.title, title_id: page.title_id ?? "", meta_description: page.meta_description ?? "", meta_description_id: page.meta_description_id ?? "" });
const MAX_RECOVERY_SIZE = 750_000;
type PageRecovery = { version: 1; owner: string; pageId: string; timestamp: number; metadata: PageMetadata | null; block: { id: string; text: string; valid: boolean; editor: PropertyEditorDraft } | null };
function readRecovery(raw: string, owner: string, pageId: string): PageRecovery | null {
    if (raw.length > MAX_RECOVERY_SIZE) return null;
    const value = JSON.parse(raw) as PageRecovery;
    if (!value || value.version !== 1 || value.owner !== owner || value.pageId !== pageId || !Number.isFinite(value.timestamp) || Date.now() - value.timestamp > 86_400_000 || value.timestamp > Date.now() + 60_000) return null;
    if (value.metadata && Object.keys(pageMetadata({} as WorkingPage)).some((key) => typeof value.metadata![key as keyof PageMetadata] !== "string")) return null;
    if (value.block && (typeof value.block.id !== "string" || typeof value.block.text !== "string" || typeof value.block.valid !== "boolean" || !value.block.editor || typeof value.block.editor.fields !== "object" || !value.block.editor.fields || Array.isArray(value.block.editor.fields) || Object.values(value.block.editor.fields).some((text) => typeof text !== "string") || (value.block.editor.rawText !== undefined && typeof value.block.editor.rawText !== "string"))) return null;
    return value;
}

function PageDetails({ page, onSave, onDelete, busy, onDirtyChange, onValuesChange, initialValues }: { page: WorkingPage; onSave: (values: PageMetadata) => void; onDelete: () => void | Promise<void>; busy: boolean; onDirtyChange: (dirty: boolean) => void; onValuesChange: (values: PageMetadata) => void; initialValues: PageMetadata | null }) {
    const t = useAdminT();
    const [values, setValues] = useState(() => initialValues ?? pageMetadata(page));
    const serverSnapshot = JSON.stringify(pageMetadata(page));
    const previousServer = useRef(serverSnapshot);
    const dirty = JSON.stringify(values) !== serverSnapshot;
    useEffect(() => {
        // Only clean fields follow ordinary refetches. A deliberate restore remounts this form.
        const previous = previousServer.current;
        previousServer.current = serverSnapshot;
        setValues((current) => JSON.stringify(current) === previous ? JSON.parse(serverSnapshot) as PageMetadata : current);
    }, [serverSnapshot]);
    useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
    useEffect(() => { onValuesChange(values); }, [values, onValuesChange]);
    const update = (key: keyof PageMetadata, value: string) => setValues((current) => ({ ...current, [key]: value }));
    return <details className="group rounded-xl border border-[var(--tnl-border)] bg-[var(--card)] px-4 py-1.5 shadow-xs">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold">
            {t("adminPageMetadata")}
            <ChevronDown className="h-4 w-4 text-[var(--tnl-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <form className="pb-3 pt-2" aria-label={t("adminPageMetadata")} aria-busy={busy} onSubmit={(event) => { event.preventDefault(); if (!busy) onSave(values); }}>
            <fieldset disabled={busy} className="min-w-0 space-y-3">
            <legend className="sr-only">{t("adminPageMetadata")}</legend>
            <div>
                <label htmlFor="page-title-en" className="mb-1.5 block text-sm font-medium">{t("adminTitle")} (English)</label>
                <input id="page-title-en" name="title" className="tnl-field" value={values.title} onChange={(event) => update("title", event.target.value)} required />
            </div>
            <div>
                <label htmlFor="page-title-id" className="mb-1.5 block text-sm font-medium">{t("adminTitle")} (Bahasa Indonesia)</label>
                <input id="page-title-id" name="title_id" className="tnl-field" value={values.title_id} onChange={(event) => update("title_id", event.target.value)} />
            </div>
            <div>
                <label htmlFor="page-description-en" className="mb-1.5 block text-sm font-medium">{t("adminPageDescriptionEn")}</label>
                <textarea id="page-description-en" name="meta_description" className="tnl-field" value={values.meta_description} onChange={(event) => update("meta_description", event.target.value)} />
            </div>
            <div>
                <label htmlFor="page-description-id" className="mb-1.5 block text-sm font-medium">{t("adminPageDescriptionId")}</label>
                <textarea id="page-description-id" name="meta_description_id" className="tnl-field" value={values.meta_description_id} onChange={(event) => update("meta_description_id", event.target.value)} />
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
                <button type="submit" className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm">{t("adminSave")}</button>
                {!page.is_system ? <ConfirmButton label={t("adminDelete")} question={t("adminPageDeleteQuestion")} confirmLabel={t("adminConfirm")} onConfirm={onDelete} testId="page-delete" /> : null}
            </div>
            </fieldset>
        </form>
    </details>;
}
