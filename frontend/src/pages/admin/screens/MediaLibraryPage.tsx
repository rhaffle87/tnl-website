import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/api";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { AdminActionMenu } from "@/components/admin/AdminActions";
import { AdminErrorBanner, AdminPageHeader, AdminSectionHeader, AdminSelect, Panel, adminError } from "@/pages/admin/AdminUI";
import { Spinner } from "@/components/site/Primitives";
import type { MediaAsset } from "@/lib/types/types";

export function MediaLibrary() {
    const t = useAdminT();
    const qc = useQueryClient();
    const [alt, setAlt] = useState("");
    const [folder, setFolder] = useState("general");
    const [file, setFile] = useState<File | null>(null);
    const [videoUrl, setVideoUrl] = useState("");
    const [search, setSearch] = useState("");
    const [filterFolder, setFilterFolder] = useState("all");
    const [offset, setOffset] = useState(0);
    const limit = 48;

    const { data, isLoading, error, refetch } = useQuery({
        queryKey: ["admin", "media", search, filterFolder, offset],
        queryFn: () => {
            const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
            if (search.trim()) params.set("q", search.trim());
            if (filterFolder !== "all") params.set("folder", filterFolder);
            return apiGet<{ items: MediaAsset[]; folders: string[]; total: number; limit: number; offset: number }>(`/admin/media?${params.toString()}`);
        },
        retry: false,
    });

    const refresh = () => void qc.invalidateQueries({ queryKey: ["admin", "media"] });

    const upload = async () => {
        if (!file || !alt.trim()) {
            toast.error(t("adminMediaLibNeedFileAndAlt"));
            return;
        }
        const body = new FormData();
        body.append("file", file);
        body.append("alt", alt.trim());
        body.append("folder", folder || "general");
        const res = await fetch("/api/admin/media", { method: "POST", body });
        if (!res.ok) {
            const err = (await res.json().catch(() => null)) as { detail?: string } | null;
            toast.error(err?.detail ?? t("adminUploadFailed"));
            return;
        }
        setFile(null);
        setAlt("");
        refresh();
        toast.success(t("adminMediaLibUploaded"));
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
            refresh();
            toast.success(t("adminMediaLibDeleted"));
        },
        onError: (err) => toast.error(adminError(err, t("adminMediaLibDeleteError"))),
    });

    const items = data?.items ?? [];
    const folders = (data?.folders ?? []).filter((value) => value !== "test");
    const total = data?.total ?? items.length;

    return (
        <div data-testid="media-library-page">
            <AdminPageHeader
                title={t("adminMediaLibTitle")}
                description={t("adminMediaLibDescription")}
                testId="media-header"
            />

            <Panel className="mb-6">
                <AdminSectionHeader title={t("adminMediaLibUploadHeading")} />
                <div className="mt-3 grid gap-3 lg:grid-cols-4">
                    <input type="file" className="tnl-field pt-3" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label={t("adminMediaLibChooseFile")} data-testid="media-file-input" />
                    <input className="tnl-field" placeholder={t("adminMediaLibWhatShows")} value={alt} onChange={(e) => setAlt(e.target.value)} aria-label={t("adminAltText")} data-testid="media-alt-input" />
                    <input className="tnl-field" placeholder={t("adminMediaLibFolderPlaceholder")} value={folder} onChange={(e) => setFolder(e.target.value)} aria-label={t("adminFolder")} data-testid="media-folder-input" />
                    <button type="button" onClick={upload} className="tnl-btn tnl-btn-primary h-11 min-h-11" data-testid="media-upload-button">
                        <Upload className="h-4 w-4" aria-hidden="true" />
                        {t("adminUpload")}
                    </button>
                </div>
                <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_auto]">
                    <input className="tnl-field" placeholder={t("adminMediaLibYoutubePlaceholder")} value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} aria-label="YouTube link" data-testid="media-video-input" />
                    <button type="button" onClick={() => addVideo.mutate()} className="tnl-btn tnl-btn-outline h-11 min-h-11" disabled={!videoUrl.trim()} data-testid="media-video-add-button">
                        {t("adminMediaLibAddVideo")}
                    </button>
                </div>
            </Panel>

            <div className="mb-4 flex flex-wrap items-center gap-3">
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
                    {folders.map((value) => <option key={value} value={value}>{value}</option>)}
                </AdminSelect>
            </div>

            {error ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminMediaLibLoadError"))}
                    onRetry={() => void refetch()}
                />
            ) : isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : items.length === 0 ? (
                <Panel>
                    <p className="text-sm text-[var(--tnl-body)]" data-testid="media-empty">{t("adminMediaEmpty")}</p>
                </Panel>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {items.map((asset) => (
                        <Panel key={asset.id} className="p-4">
                            {asset.kind === "image" ? (
                                <img src={asset.url} alt={asset.alt} className="h-32 w-full rounded-[8px] object-cover" loading="lazy" />
                            ) : (
                                <div className="flex h-32 items-center justify-center rounded-[8px]" style={{ background: "var(--tnl-surface)" }}>
                                    <span className="text-xs font-semibold">{asset.kind}</span>
                                </div>
                            )}
                            <p className="mt-3 truncate text-sm font-medium" title={asset.filename}>{asset.filename}</p>
                            <p className="mt-1 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                                {t("adminMediaLibUsedIn").replace("{count}", String(asset.used_in ?? 0))}
                            </p>
                            <input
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
                            <div className="mt-3 flex flex-wrap items-center gap-2">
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
                                        {
                                            id: `media-delete-${asset.id}`,
                                            label: t("adminDelete"),
                                            testId: `media-delete-${asset.id}`,
                                            danger: true,
                                            confirm: { confirmLabel: t("adminMediaLibDeleteConfirm"), question: t("adminMediaLibDeleteQuestion") },
                                            onSelect: () => remove.mutateAsync(asset.id),
                                        },
                                    ]}
                                />
                            </div>
                        </Panel>
                    ))}
                </div>
            )}
            {!error && !isLoading && total > limit ? (
                <div className="mt-5 flex items-center justify-between gap-3">
                    <span className="text-xs text-[var(--tnl-body)]">
                        {offset + 1}-{Math.min(offset + items.length, total)} / {total}
                    </span>
                    <div className="flex gap-2">
                        <button type="button" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-xs" disabled={offset === 0} onClick={() => setOffset((value) => Math.max(0, value - limit))}>
                            Previous
                        </button>
                        <button type="button" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-xs" disabled={offset + limit >= total} onClick={() => setOffset((value) => value + limit)}>
                            Next
                        </button>
                    </div>
                </div>
            ) : null}
        </div>
    );
}
