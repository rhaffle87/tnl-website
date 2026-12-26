// Lab photos + publication import — the two admin screens that keep real content flowing in.

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Camera, Check, Download, ImageOff, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { apiHref, formatErrorDetail } from "@/lib/utils/utils";
import { apiDelete, apiGet, apiPost } from "@/lib/api/api";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminStatusBadge, AdminSwitch, adminError } from "@/pages/admin/AdminUI";
import { Spinner } from "@/components/site/Primitives";
import type { CrossrefHit, CrossrefSearch, ImportResult, LabPhotoSlot, LabPhotoSlots, MediaAsset } from "@/lib/types/types";
import { MediaPickerModal } from "@/components/admin/media/MediaPickerModal";
import { AdminActionMenu } from "@/components/admin/AdminActions";

// Small local form primitives: AdminUI exports a value/onChange Field, these wrap arbitrary
// controls (file inputs, numeric boxes) so the labels stay consistent with the rest of the CMS.
function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--tnl-body)]">{label}</span>
            {children}
        </label>
    );
}

function EmptyRow({ colSpan, label }: { colSpan: number; label: string }) {
    return (
        <tr>
            <td colSpan={colSpan} className="px-4 py-8 text-center text-sm text-[var(--tnl-body)]">
                {label}
            </td>
        </tr>
    );
}

// ---------------------------------------------------------------- lab photos
function SlotCard({ slot, onChanged }: { slot: LabPhotoSlot; onChanged: () => void }) {
    const t = useAdminT();
    const [file, setFile] = useState<File | null>(null);
    const [selectedMedia, setSelectedMedia] = useState<MediaAsset | null>(null);
    const [alt, setAlt] = useState("");
    const [busy, setBusy] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const upload = async () => {
        if (!file && !selectedMedia) {
            toast.error(t("adminPagesChoosePhoto"));
            return;
        }
        if (!alt.trim()) {
            toast.error(t("adminPagesDescribePhoto"));
            return;
        }
        setBusy(true);
        try {
            const body = new FormData();
            if (file) body.append("file", file);
            if (selectedMedia) body.append("media_id", selectedMedia.id);
            body.append("alt", alt.trim());
            const res = await fetch(apiHref(`/admin/lab-photos/${encodeURIComponent(slot.id)}`), { method: "POST", body });
            if (!res.ok) {
                const errBody = await res.json().catch(() => null);
                toast.error(formatErrorDetail(errBody, t("adminPagesUploadPhotoError")));
                return;
            }
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = "";
            setSelectedMedia(null);
            setAlt("");
            onChanged();
            toast.success(`${slot.label} ${t("adminPagesPhotoUploadedSuffix")}`);
        } catch (err) {
            toast.error(adminError(err, t("adminPagesUploadPhotoError")));
        } finally {
            setBusy(false);
        }
    };

    const clear = useMutation({
        mutationFn: () => apiDelete<{ ok: boolean }>(`/admin/lab-photos/${slot.id}`),
        onSuccess: () => {
            onChanged();
            toast.success(t("adminPagesPhotoRemoved"));
        },
        onError: (err) => toast.error(adminError(err, t("adminPagesClearSlotError"))),
    });

    return (
        <AdminCard testId={`lab-photo-slot-${slot.id}`}>
            <div className="flex flex-col items-start gap-4 sm:flex-row">
                <div className="h-24 w-32 shrink-0 overflow-hidden rounded-xl bg-[var(--tnl-surface-2)]">
                    {slot.url ? (
                        <img src={slot.url} alt={slot.alt ?? slot.label} className="h-full w-full object-cover" />
                    ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--tnl-body)]">
                            <ImageOff className="h-6 w-6" aria-hidden="true" />
                        </div>
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold" data-testid={`lab-photo-label-${slot.id}`}>{slot.label}</h3>
                        {slot.is_illustrative ? (
                            <AdminStatusBadge variant="warning" testId={`lab-photo-illustrative-${slot.id}`}>
                                {t("adminPagesStockPhoto")}
                            </AdminStatusBadge>
                        ) : slot.has_photo ? (
                            <AdminStatusBadge variant="published" testId={`lab-photo-real-${slot.id}`}>
                                <Check className="h-3 w-3" aria-hidden="true" /> {t("adminPagesYourPhoto")}
                            </AdminStatusBadge>
                        ) : (
                            <AdminStatusBadge variant="neutral">{t("adminPagesEmptyPhoto")}</AdminStatusBadge>
                        )}
                    </div>
                    <p className="mt-1 text-xs text-[var(--tnl-body)]">{slot.hint}</p>
                    {slot.alt ? <p className="mt-1 truncate text-xs italic text-[var(--tnl-body)]">{slot.alt}</p> : null}
                </div>
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1.4fr_auto] lg:items-end">
                    <Labelled label={t("adminPagesPhoto")}>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => {
                                const nextFile = e.target.files?.[0] ?? null;
                                setFile(nextFile);
                                if (nextFile) setSelectedMedia(null);
                            }}
                            className="tnl-field h-11 min-h-11 py-1.5 text-sm file:mr-3 file:min-h-[32px] file:rounded-md file:border-0 file:bg-[var(--tnl-surface-2)] file:px-3 file:py-1 file:text-xs file:font-medium file:text-[var(--tnl-heading)]"
                            data-testid={`lab-photo-file-${slot.id}`}
                        />
                        <button
                            type="button"
                            onClick={() => setPickerOpen(true)}
                            className="tnl-btn tnl-btn-outline mt-2 h-11 min-h-11 w-full text-sm"
                            data-testid={`lab-photo-library-${slot.id}`}
                        >
                            {selectedMedia ? selectedMedia.filename : t("adminMediaBrowseLibrary")}
                        </button>
                        {selectedMedia ? (
                            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[var(--tnl-body)]">
                                <span className="truncate">{selectedMedia.alt}</span>
                                <button
                                    type="button"
                                    onClick={() => setSelectedMedia(null)}
                                    className="inline-flex min-h-11 shrink-0 items-center px-2 underline hover:text-[var(--tnl-heading)]"
                                >
                                    {t("adminClear")}
                                </button>
                            </div>
                        ) : null}
                </Labelled>
                <Labelled label={t("adminPagesPhotoDescriptionLabel")}>
                    <input
                        value={alt}
                        onChange={(e) => setAlt(e.target.value)}
                        placeholder={t("adminPagesPhotoPlaceholder")}
                        className="tnl-field h-11 min-h-11 text-sm"
                        data-testid={`lab-photo-alt-${slot.id}`}
                    />
                </Labelled>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => void upload()}
                        disabled={busy}
                        className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm disabled:opacity-60"
                        data-testid={`lab-photo-upload-${slot.id}`}
                    >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
                        {t("adminReplace")}
                    </button>
                    {slot.has_photo ? <AdminActionMenu
                        label={t("adminRowActions").replace("{name}", slot.label)}
                        testId={`lab-photo-actions-${slot.id}`}
                        iconOnly
                        items={[{
                            id: `lab-photo-clear-${slot.id}`,
                            label: t("adminClear"),
                            testId: `lab-photo-clear-${slot.id}`,
                            danger: true,
                            confirm: { confirmLabel: t("adminConfirm"), question: `${t("adminClear")} ${slot.label}?` },
                            onSelect: () => clear.mutateAsync(),
                        }]}
                    /> : null}
                </div>
            </div>
            <MediaPickerModal
                open={pickerOpen}
                onOpenChange={setPickerOpen}
                defaultFolder="lab-photos"
                mode="single"
                accept="image"
                selectedUrls={selectedMedia ? [selectedMedia.url] : []}
                onSelect={(items) => {
                    const next = items[0] ?? null;
                    setSelectedMedia(next);
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                    if (next?.alt) setAlt(next.alt);
                }}
            />
        </AdminCard>
    );
}

export function LabPhotosPage() {
    const t = useAdminT();
    const qc = useQueryClient();
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin", "lab-photos"],
        queryFn: () => apiGet<LabPhotoSlots>("/admin/lab-photos"),
        retry: false,
    });
    const { data: storage, error: storageError } = useQuery({
        queryKey: ["admin", "lab-photos", "storage"],
        queryFn: () => apiGet<{ backend: string; media_dir: string }>("/admin/lab-photos/storage"),
        retry: false,
    });
    const refresh = () => {
        void qc.invalidateQueries({ queryKey: ["admin", "lab-photos"] });
        void qc.invalidateQueries({ queryKey: ["public", "page", "home"] });
    };

    return (
        <div className="space-y-4" data-testid="lab-photos-page">
            <AdminPageHeader
                title={t("adminPagesLabPhotos")}
                description={t("adminPagesLabPhotosDescription")}
            />
            {storage ? (
                <AdminCard className="text-xs flex flex-wrap items-center gap-4" testId="lab-photos-storage-info">
                    <span className="font-semibold text-[var(--tnl-heading)]">{t("adminLabPhotosStorage")}:</span>
                    <span>
                        {t("adminLabPhotosStorageBackend")}: <code className="font-mono">{storage.backend}</code>
                    </span>
                    <span>
                        {t("adminLabPhotosStorageDir")}: <code className="font-mono break-all">{storage.media_dir}</code>
                    </span>
                </AdminCard>
            ) : storageError ? (
                <AdminErrorBanner
                    message={t("adminLabPhotosStorageError")}
                    testId="lab-photos-storage-error"
                />
            ) : null}
            {data && data.illustrative_count > 0 ? (
                <div
                    className="rounded-xl border border-[var(--tnl-warning-border)] bg-[var(--tnl-warning-bg)] px-4 py-3 text-sm text-[var(--tnl-warning-ink)]"
                    data-testid="lab-photos-stock-warning"
                >
                    <strong>{data.illustrative_count}</strong> {t(data.illustrative_count === 1 ? "adminPagesStockSlotSingular" : "adminPagesStockSlotPlural")} {t("adminPagesStockWarning")}
                </div>
            ) : null}
            {isLoading ? (
                <Spinner label={t("adminPagesLoadingPhotoSlots")} />
            ) : isError ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminActionFailed"))}
                    onRetry={() => void refetch()}
                />
            ) : (
                <div className="grid gap-4">
                    {(data?.slots ?? []).map((slot: LabPhotoSlot) => (
                        <SlotCard key={slot.id} slot={slot} onChanged={refresh} />
                    ))}
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------------- publication import
export function PublicationImportPage() {
    const t = useAdminT();
    const qc = useQueryClient();
    const [author, setAuthor] = useState("Achmad Affandi");
    const [q, setQ] = useState("");
    const [yearFrom, setYearFrom] = useState("2023");
    const [hits, setHits] = useState<CrossrefHit[] | null>(null);
    const [picked, setPicked] = useState<Record<string, boolean>>({});

    const search = useMutation({
        mutationFn: () => {
            const params = new URLSearchParams();
            if (q.trim()) params.set("q", q.trim());
            if (author.trim()) params.set("author", author.trim());
            if (yearFrom.trim()) params.set("year_from", yearFrom.trim());
            return apiGet<CrossrefSearch>(`/admin/publications/search?${params.toString()}`);
        },
        onSuccess: (data) => {
            setHits(data.items);
            setPicked({});
            if (!data.items.length) toast.info(t("adminPagesNoPapersToast"));
        },
        onError: (err) => toast.error(adminError(err, t("adminPagesSearchPapersError"))),
    });

    const doImport = useMutation({
        mutationFn: () =>
            apiPost<ImportResult>("/admin/publications/import", {
                dois: Object.keys(picked).filter((d) => picked[d]),
            }),
        onSuccess: (res) => {
            const summary = [`${res.imported.length} ${t("adminPagesImportedSummary")}`];
            if (res.duplicates.length) summary.push(`${res.duplicates.length} ${t("adminPagesDuplicateSummary")}`);
            if (res.failed.length) summary.push(`${res.failed.length} ${t("adminPagesFailedSummary")}`);
            toast.success(summary.join(", "));
            setPicked({});
            void search.mutateAsync().catch(() => undefined);
            void qc.invalidateQueries({ queryKey: ["admin", "content", "publications"] });
        },
        onError: (err) => toast.error(adminError(err, t("adminPagesImportPapersError"))),
    });

    const selectedCount = Object.values(picked).filter(Boolean).length;

    return (
        <div className="space-y-4" data-testid="publication-import-page">
            <AdminPageHeader
                title={t("adminPagesImportPublications")}
                description={t("adminPagesImportDescription")}
            />

            <AdminCard className="text-sm" testId="import-source-note">
                {t("adminPagesImportSourcePrefix")}<strong>Crossref</strong>{t("adminPagesImportSourceBody")}<strong>{t("adminPagesImportDrafts")}</strong>{t("adminPagesImportSourceSuffix")}
            </AdminCard>

            <AdminCard className="grid gap-3 lg:grid-cols-[1.2fr_1.2fr_0.6fr_auto] lg:items-end">
                <Labelled label={t("adminPagesAuthorName")}>
                    <input
                        value={author}
                        onChange={(e) => setAuthor(e.target.value)}
                        placeholder="Achmad Affandi"
                        className="tnl-field h-11 min-h-11 text-sm"
                        data-testid="import-author-input"
                    />
                </Labelled>
                <Labelled label={t("adminPagesTitleKeyword")}>
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder={t("adminPagesKeywordPlaceholder")}
                        className="tnl-field h-11 min-h-11 text-sm"
                        data-testid="import-query-input"
                    />
                </Labelled>
                <Labelled label={t("adminPagesPublishedFrom")}>
                    <input
                        value={yearFrom}
                        onChange={(e) => setYearFrom(e.target.value)}
                        inputMode="numeric"
                        className="tnl-field h-11 min-h-11 text-sm"
                        data-testid="import-year-input"
                    />
                </Labelled>
                <button
                    type="button"
                    onClick={() => search.mutate()}
                    disabled={search.isPending}
                    className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm disabled:opacity-60"
                    data-testid="import-search-button"
                >
                    {search.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
                    {t("adminSearch")}
                </button>
            </AdminCard>

            {hits ? (
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-[var(--tnl-body)]" data-testid="import-result-count">
                            {hits.length} {t(hits.length === 1 ? "adminPagesPaperSingular" : "adminPagesPaperPlural")} {t("adminPagesFound")}
                        </p>
                        <button
                            type="button"
                            onClick={() => doImport.mutate()}
                            disabled={!selectedCount || doImport.isPending}
                            className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm disabled:opacity-50"
                            data-testid="import-selected-button"
                        >
                            {doImport.isPending ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                                <Download className="h-4 w-4" aria-hidden="true" />
                            )}
                            {t("adminImport")} {selectedCount || ""} {t("adminPagesAsDraft")}
                        </button>
                    </div>

                    <AdminCard>
                        <div className="cms-content-table-region overflow-x-auto" role="region" tabIndex={0} aria-label={t("adminPagesImportPublications")}>
                        <table className="cms-content-table w-full min-w-[40rem] text-sm">
                            <thead>
                                <tr className="text-left text-[var(--tnl-tan-text)]">
                                    <th scope="col" className="w-12 pr-3 font-semibold">
                                        <span className="sr-only">{t("adminPagesSelectPaper")}</span>
                                    </th>
                                    <th scope="col" className="pr-4 font-semibold">{t("adminPagesPaperColumn")}</th>
                                    <th scope="col" className="w-24 pr-4 font-semibold">{t("adminPagesYearColumn")}</th>
                                    <th scope="col" className="w-28 text-right font-semibold">{t("adminPagesKindColumn")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {hits.length === 0 ? (
                                    <EmptyRow colSpan={4} label={t("adminPagesNoPapers")} />
                                ) : (
                                    hits.map((hit) => (
                                        <tr key={hit.doi} data-testid={`import-row-${hit.doi}`}>
                                            <td className="pr-3 align-top">
                                                <AdminSwitch
                                                    label={`${t("adminPagesSelectPaper")} ${hit.title}`}
                                                    labelHidden
                                                    checked={Boolean(picked[hit.doi])}
                                                    disabled={hit.already_imported}
                                                    onCheckedChange={(next) => setPicked((p) => ({ ...p, [hit.doi]: next }))}
                                                    testId={`import-check-${hit.doi}`}
                                                />
                                            </td>
                                            <td className="pr-4 align-top">
                                                <p className="font-medium leading-snug">{hit.title}</p>
                                                <p className="mt-0.5 text-xs text-[var(--tnl-body)]">{hit.authors || t("adminPagesAuthorsMissing")}</p>
                                                <p className="text-xs text-[var(--tnl-body)]">{hit.venue}</p>
                                                <a
                                                    href={`https://doi.org/${hit.doi}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="mt-1 inline-block text-xs font-medium text-[var(--tnl-link)] underline"
                                                >
                                                    DOI {hit.doi}
                                                </a>
                                                {hit.already_imported ? (
                                                    <AdminStatusBadge variant="neutral" testId={`import-already-${hit.doi}`} className="ml-2">
                                                        {t("adminPagesAlreadyImported")}
                                                    </AdminStatusBadge>
                                                ) : null}
                                            </td>
                                            <td className="pr-4 align-top">{hit.year ?? "—"}</td>
                                            <td className="text-right align-top capitalize">{hit.ptype}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                        </div>
                    </AdminCard>
                </div>
            ) : (
                <AdminCard className="flex items-center gap-3 px-5 py-8 text-sm">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                    {t("adminPagesSearchPrompt")}
                </AdminCard>
            )}
        </div>
    );
}
