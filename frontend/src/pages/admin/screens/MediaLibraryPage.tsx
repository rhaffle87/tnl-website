import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Eye, FileText, Upload, X } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/api";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { apiHref, formatErrorDetail } from "@/lib/utils/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AdminActionMenu } from "@/components/admin/AdminActions";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminSectionHeader, AdminSelect, AdminStatusBadge, adminError } from "@/pages/admin/AdminUI";
import { Spinner } from "@/components/site/Primitives";
import type { MediaAsset } from "@/lib/types/types";

interface ExtendedMediaAsset extends MediaAsset {
    readonly?: boolean;
    registrant_name?: string;
    event_title?: string;
}

export function MediaLibrary() {
    const t = useAdminT();
    const qc = useQueryClient();
    const [alt, setAlt] = useState("");
    const [folder, setFolder] = useState("general");
    const [file, setFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [videoUrl, setVideoUrl] = useState("");
    const [search, setSearch] = useState("");
    const [filterFolder, setFilterFolder] = useState("all");
    const [offset, setOffset] = useState(0);
    const [previewAsset, setPreviewAsset] = useState<ExtendedMediaAsset | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const limit = 48;

    const { data, isLoading, error, refetch } = useQuery({
        queryKey: ["admin", "media", search, filterFolder, offset],
        queryFn: () => {
            const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
            if (search.trim()) params.set("q", search.trim());
            if (filterFolder !== "all") params.set("folder", filterFolder);
            return apiGet<{ items: ExtendedMediaAsset[]; folders: string[]; total: number; limit: number; offset: number }>(`/admin/media?${params.toString()}`);
        },
        retry: false,
    });

    const refresh = () => void qc.invalidateQueries({ queryKey: ["admin", "media"] });

    const upload = async () => {
        if (uploading) return;
        if (!file || !alt.trim()) {
            toast.error(t("adminMediaLibNeedFileAndAlt"));
            return;
        }
        setUploading(true);
        try {
            const body = new FormData();
            body.append("file", file);
            body.append("alt", alt.trim());
            body.append("folder", folder || "general");
            const res = await fetch(apiHref("/admin/media"), { method: "POST", body });
            if (!res.ok) {
                const errBody = await res.json().catch(() => null);
                toast.error(formatErrorDetail(errBody, t("adminUploadFailed")));
                return;
            }
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = "";
            setAlt("");
            refresh();
            toast.success(t("adminMediaLibUploaded"));
        } catch (err) {
            toast.error(adminError(err, t("adminUploadFailed")));
        } finally {
            setUploading(false);
        }
    };

    const addVideo = useMutation({
        mutationFn: () => apiPost<MediaAsset>("/admin/media/video", { url: videoUrl, alt: alt.trim() || t("adminVideo"), folder: "video" }),
        onSuccess: () => {
            setVideoUrl("");
            refresh();
            toast.success(t("adminMediaLibVideoAdded"));
        },
        onError: (err) => toast.error(adminError(err, t("adminMediaLibVideoError"))),
    });

    const remove = useMutation({
        mutationFn: (id: string) => apiDelete<{ ok: boolean }>(`/admin/media/${id}`),
        onSuccess: () => {
            if (items.length <= 1 && offset > 0) {
                setOffset((v) => Math.max(0, v - limit));
            }
            refresh();
            toast.success(t("adminMediaLibDeleted"));
        },
        onError: (err) => toast.error(adminError(err, t("adminMediaLibDeleteError"))),
    });

    const items = data?.items ?? [];
    const folders = (data?.folders ?? []).filter((value) => value !== "test");
    const total = data?.total ?? items.length;
    const folderLabel = (value: string) => (value === "registrations" ? "Registrants" : value);

    return (
        <div className="space-y-4" data-testid="media-library-page">
            <AdminPageHeader
                title={t("adminMediaLibTitle")}
                description={t("adminMediaLibDescription")}
                testId="media-header"
            />

            <AdminCard>
                <AdminSectionHeader title={t("adminMediaLibUploadHeading")} />
                <div className="mt-3 grid gap-3 lg:grid-cols-4">
                    <input ref={fileInputRef} type="file" className="tnl-field h-11 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[var(--tnl-surface-2)] file:px-3 file:py-1 file:text-xs file:font-medium file:text-[var(--tnl-heading)]" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label={t("adminMediaLibChooseFile")} data-testid="media-file-input" />
                    <input className="tnl-field" placeholder={t("adminMediaLibWhatShows")} value={alt} onChange={(e) => setAlt(e.target.value)} aria-label={t("adminAltText")} data-testid="media-alt-input" />
                    <input className="tnl-field" placeholder={t("adminMediaLibFolderPlaceholder")} value={folder} onChange={(e) => setFolder(e.target.value)} aria-label={t("adminFolder")} data-testid="media-folder-input" />
                    <button type="button" onClick={() => void upload()} disabled={uploading} className="tnl-btn tnl-btn-primary h-11 min-h-11" data-testid="media-upload-button">
                        <Upload className="h-4 w-4" aria-hidden="true" />
                        {t("adminUpload")}
                    </button>
                </div>
                <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_auto]">
                    <input className="tnl-field" placeholder={t("adminMediaLibYoutubePlaceholder")} value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} aria-label="YouTube link" data-testid="media-video-input" />
                    <button type="button" onClick={() => addVideo.mutate()} className="tnl-btn tnl-btn-outline h-11 min-h-11" disabled={!videoUrl.trim() || addVideo.isPending} data-testid="media-video-add-button">
                        {t("adminMediaLibAddVideo")}
                    </button>
                </div>
            </AdminCard>

            <div className="flex flex-wrap items-center gap-3">
                <input
                    type="search"
                    className="tnl-field sm:max-w-sm"
                    placeholder={t("adminMediaLibSearchPlaceholder")}
                    value={search}
                    onChange={(e) => {
                        setSearch(e.target.value);
                        setOffset(0);
                    }}
                    aria-label={t("adminMediaLibSearchLabel")}
                    data-testid="media-search-input"
                />
                <AdminSelect
                    className="h-11 min-h-11"
                    value={filterFolder}
                    onChange={(e) => {
                        setFilterFolder(e.target.value);
                        setOffset(0);
                    }}
                    aria-label={t("adminFolder")}
                    data-testid="media-folder-filter"
                >
                    <option value="all">{t("adminMediaFolderAll")}</option>
                    {folders.map((value) => (
                        <option key={value} value={value}>{folderLabel(value)}</option>
                    ))}
                </AdminSelect>
                <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[var(--tnl-border)] bg-[var(--card)] p-1">
                    {["all", ...(folders.includes("registrations") ? ["registrations"] : [])].map((cat) => {
                        const active = filterFolder === cat;
                        return (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => {
                                    setFilterFolder(cat);
                                    setOffset(0);
                                }}
                                aria-pressed={active}
                                className={`inline-flex min-h-11 items-center rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                                    active
                                        ? "bg-[var(--tnl-green)] text-[var(--primary-foreground)]"
                                        : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                }`}
                                data-testid={`media-category-pill-${cat}`}
                            >
                                {cat === "all" ? t("adminMediaFolderAll") : "Registrants"}
                            </button>
                        );
                    })}
                </div>
            </div>

            {error ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminMediaLibLoadError"))}
                    onRetry={() => void refetch()}
                />
            ) : isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : items.length === 0 ? (
                <AdminCard>
                    <p className="text-sm text-[var(--tnl-body)]" data-testid="media-empty">{t("adminMediaEmpty")}</p>
                </AdminCard>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {items.map((asset) => {
                        const isRegUpload = Boolean(asset.readonly || asset.folder === "registrations");
                        return (
                        <AdminCard key={asset.id} className="flex flex-col">
                            <button
                                type="button"
                                onClick={() => setPreviewAsset(asset)}
                                className="group relative block h-32 w-full overflow-hidden rounded-lg border border-[var(--tnl-border)] bg-[var(--tnl-surface)] text-left"
                                aria-label={`Preview ${asset.filename}`}
                                data-testid={`media-preview-trigger-${asset.id}`}
                            >
                                {asset.kind === "image" ? (
                                    <img src={asset.url} alt={asset.alt} className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]" loading="lazy" />
                                ) : (
                                    <div className="flex h-full items-center justify-center">
                                        <span className="text-xs font-semibold uppercase">{asset.kind}</span>
                                    </div>
                                )}
                                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-1 text-[11px] font-medium text-white opacity-90 group-hover:opacity-100">
                                    <Eye className="h-3 w-3" aria-hidden="true" />
                                    Preview
                                </span>
                            </button>
                            <div className="mt-3 flex items-center justify-between gap-2">
                                <p className="truncate text-sm font-medium" title={asset.filename}>{asset.filename}</p>
                                {isRegUpload ? <AdminStatusBadge variant="neutral">Registrant</AdminStatusBadge> : null}
                            </div>
                            <p className="mt-1 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                                {isRegUpload ? asset.alt : t("adminMediaLibUsedIn").replace("{count}", String(asset.used_in ?? 0))}
                            </p>
                            {!isRegUpload ? (
                                <input
                                    key={`${asset.id}:${asset.alt ?? ""}`}
                                    className="tnl-field mt-2 h-11 min-h-11 text-sm"
                                    defaultValue={asset.alt}
                                    onBlur={(e) => {
                                        if (e.target.value !== asset.alt) {
                                            void apiPatch(`/admin/media/${asset.id}`, { alt: e.target.value })
                                                .then(() => {
                                                    refresh();
                                                    toast.success(t("adminMediaLibAltUpdated"));
                                                })
                                                .catch((err) => toast.error(adminError(err, t("adminMediaLibAltUpdateError"))));
                                        }
                                    }}
                                    aria-label={t("adminAltText")}
                                    data-testid={`media-alt-${asset.id}`}
                                />
                            ) : null}
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setPreviewAsset(asset)}
                                    className="tnl-btn tnl-btn-outline h-11 min-h-11 px-3 text-sm"
                                    data-testid={`media-open-preview-${asset.id}`}
                                >
                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                    Preview
                                </button>
                                <AdminActionMenu
                                    label={t("adminRowActions").replace("{name}", asset.filename)}
                                    testId={`media-actions-${asset.id}`}
                                    iconOnly
                                    items={[
                                        {
                                            id: `media-copy-${asset.id}`,
                                            label: t("adminMediaLibCopyLink"),
                                            testId: `media-copy-${asset.id}`,
                                            onSelect: async () => {
                                                try {
                                                    await navigator.clipboard.writeText(asset.url);
                                                    toast.success(t("adminMediaLibLinkCopied"));
                                                } catch {
                                                    toast.error(t("adminMediaLibLinkCopyError"));
                                                }
                                            },
                                        },
                                        ...(!isRegUpload ? [{
                                            id: `media-delete-${asset.id}`,
                                            label: t("adminDelete"),
                                            testId: `media-delete-${asset.id}`,
                                            danger: true,
                                            confirm: { confirmLabel: t("adminMediaLibDeleteConfirm"), question: t("adminMediaLibDeleteQuestion") },
                                            onSelect: () => remove.mutateAsync(asset.id),
                                        }] : []),
                                    ]}
                                />
                            </div>
                        </AdminCard>
                        );
                    })}
                </div>
            )}
            {!error && !isLoading && (offset > 0 || total > limit) ? (
                <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[var(--tnl-body)]">
                        {offset + 1}-{Math.min(offset + items.length, total)} / {total}
                    </span>
                    <div className="flex gap-2">
                        <button type="button" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" disabled={offset === 0} onClick={() => setOffset((value) => Math.max(0, value - limit))}>
                            Previous
                        </button>
                        <button type="button" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" disabled={offset + limit >= total} onClick={() => setOffset((value) => value + limit)}>
                            Next
                        </button>
                    </div>
                </div>
            ) : null}

            <Dialog open={Boolean(previewAsset)} onOpenChange={(open) => { if (!open) setPreviewAsset(null); }}>
                <DialogContent
                    size="xl"
                    showCloseButton={false}
                    data-testid="media-preview-dialog"
                    className="max-h-[85dvh] overflow-y-auto border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-5 shadow-2xl"
                >
                    {previewAsset ? (
                        <>
                            <DialogHeader className="border-b border-[var(--tnl-border)] pb-3">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <DialogTitle className="truncate text-sm font-semibold text-[var(--tnl-heading)]">{previewAsset.filename}</DialogTitle>
                                        <DialogDescription className="mt-0.5 text-xs text-[var(--tnl-tan-text)]">{previewAsset.alt}</DialogDescription>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <a
                                            href={previewAsset.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
                                        >
                                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                            Open
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() => setPreviewAsset(null)}
                                            className="tnl-btn tnl-btn-primary h-11 min-h-11 px-3 text-sm"
                                            aria-label={t("adminCancel")}
                                        >
                                            <X className="h-4 w-4" aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            </DialogHeader>
                            <div className="mt-2 flex max-h-[70vh] items-center justify-center overflow-auto rounded-xl bg-black/5 p-3">
                                {previewAsset.kind === "image" ? (
                                    <img src={previewAsset.url} alt={previewAsset.alt} className="max-h-[62vh] w-auto rounded-lg object-contain" />
                                ) : previewAsset.kind === "video" ? (
                                    <iframe src={previewAsset.url} title={previewAsset.filename} className="aspect-video w-full rounded-lg" allowFullScreen />
                                ) : (
                                    <div className="py-10 text-center space-y-3">
                                        <FileText className="mx-auto h-10 w-10 text-[var(--tnl-tan-text)]" aria-hidden="true" />
                                        <p className="text-sm text-[var(--tnl-body)]">{previewAsset.filename}</p>
                                        <a href={previewAsset.url} download className="tnl-btn tnl-btn-primary inline-flex h-11 min-h-11 text-sm">
                                            Download file
                                        </a>
                                    </div>
                                )}
                            </div>
                        </>
                    ) : null}
                </DialogContent>
            </Dialog>
        </div>
    );
}
