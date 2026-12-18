import { useId, useRef, useState } from "react";
import {
    ArrowLeft,
    ArrowRight,
    ChevronDown,
    ChevronUp,
    ExternalLink,
    ImageIcon,
    Loader2,
    Plus,
    Trash2,
    Upload,
} from "lucide-react";
import { toast } from "sonner";
import { MediaPickerModal } from "./MediaPickerModal";
import type { MediaAsset } from "@/lib/types/types";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { apiHref } from "@/lib/utils/utils";
import { ADMIN_ACTION_BUTTON_CLASS, AdminActionMenu } from "@/components/admin/AdminActions";

export interface MultiMediaFieldProps {
    label?: string;
    value?: string[] | string | null;
    onChange: (urls: any) => void;
    rawString?: boolean; // if true, converts array to comma-separated string
    defaultFolder?: string;
    attachedTo?: { resource: string; item_id?: string | null } | null;
    help?: string;
    testId?: string;
    disabled?: boolean;
}

interface RawUrlsTextareaProps {
    id: string;
    urlList: string[];
    onCommit: (urls: string[]) => void;
    label?: string;
    disabled: boolean;
    testId: string;
    t: ReturnType<typeof useAdminT>;
}

function RawUrlsTextarea({ id, urlList, onCommit, label, disabled, testId, t }: RawUrlsTextareaProps) {
    const externalKey = urlList.join(", ");
    const [rawText, setRawText] = useState(externalKey);
    const [prevKey, setPrevKey] = useState(externalKey);
    const [lastEmittedKey, setLastEmittedKey] = useState(externalKey);
    if (prevKey !== externalKey) {
        setPrevKey(externalKey);
        if (lastEmittedKey !== externalKey) {
            setRawText(externalKey);
            setLastEmittedKey(externalKey);
        }
    }

    return (
        <div className="pt-1.5 space-y-1">
            <textarea
                id={id}
                rows={3}
                value={rawText}
                onChange={(e) => {
                    const raw = e.target.value;
                    setRawText(raw);
                    const split = raw.split(",").map((s) => s.trim()).filter(Boolean);
                    setLastEmittedKey(split.join(", "));
                    onCommit(split);
                }}
                placeholder="https://..., https://..."
                aria-label={label ? t("adminMediaRawUrlsFor").replace("{label}", label) : t("adminMediaRawUrls")}
                className="tnl-field font-mono text-xs py-1.5"
                disabled={disabled}
                data-testid={`${testId}-raw-textarea`}
            />
            <p className="text-xs text-[var(--tnl-body)]">
                {t("adminMediaRawHelp")}
            </p>
        </div>
    );
}

export function MultiMediaField({
    label,
    value,
    onChange,
    rawString = false,
    defaultFolder = "general",
    attachedTo,
    help,
    testId = "multi-media-field",
    disabled = false,
}: MultiMediaFieldProps) {
    const t = useAdminT();
    const rawId = useId();
    const [pickerOpen, setPickerOpen] = useState(false);
    const [rawOpen, setRawOpen] = useState(false);
    const [isUploadingBatch, setIsUploadingBatch] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Normalize value to array of non-empty strings
    const urlList: string[] = Array.isArray(value)
        ? value.filter(Boolean)
        : typeof value === "string"
        ? value
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
        : [];

    const emitChange = (newList: string[]) => {
        if (rawString) {
            onChange(newList.join(", "));
        } else {
            onChange(newList);
        }
    };

    const handleRemove = (index: number) => {
        const next = [...urlList];
        next.splice(index, 1);
        emitChange(next);
    };

    const handleMove = (index: number, direction: -1 | 1) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= urlList.length) return;
        const next = [...urlList];
        const [moved] = next.splice(index, 1);
        next.splice(targetIndex, 0, moved);
        emitChange(next);
    };

    const handleSelectFromPicker = (items: MediaAsset[]) => {
        if (items.length > 0) {
            const newUrls = items.map((it) => it.url);
            // Append newly chosen URLs avoiding duplicate consecutive items
            const merged = Array.from(new Set([...urlList, ...newUrls]));
            emitChange(merged);
            toast.success(t("adminMediaGalleryAdded").replace("{count}", String(newUrls.length)));
        }
    };

    const handleUploadFiles = async (files: FileList | File[]) => {
        const fileArr = Array.from(files);
        if (fileArr.length === 0) return;

        setIsUploadingBatch(true);
        const uploadedUrls: string[] = [];

        for (const file of fileArr) {
            try {
                const formData = new FormData();
                formData.append("file", file);
                formData.append("folder", defaultFolder || "general");
                formData.append("optimize", "true");
                formData.append("auto_alt", "true");

                if (attachedTo?.resource) {
                    formData.append("attached_resource", attachedTo.resource);
                    if (attachedTo.item_id) {
                        formData.append("attached_item_id", attachedTo.item_id);
                    }
                }

                const res = await fetch(apiHref("/admin/media"), {
                    method: "POST",
                    body: formData,
                });

                if (res.ok) {
                    const asset = (await res.json()) as MediaAsset;
                    uploadedUrls.push(asset.url);
                }
            } catch {
                // Continue with other files
            }
        }

        setIsUploadingBatch(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
        const failedCount = fileArr.length - uploadedUrls.length;
        if (uploadedUrls.length > 0) {
            const merged = [...urlList, ...uploadedUrls];
            emitChange(merged);
            toast.success(t("adminMediaGalleryUploaded").replace("{count}", String(uploadedUrls.length)));
            if (failedCount > 0) {
                toast.error(`${t("adminMediaGalleryUploadError")} (${failedCount}/${fileArr.length})`);
            }
        } else {
            toast.error(t("adminMediaGalleryUploadError"));
        }
    };

    return (
        <div className="space-y-2" data-testid={testId}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                {label && (
                    <label htmlFor={rawId} className="block text-sm font-medium text-[var(--tnl-heading)]">
                        {label} {urlList.length > 0 && <span className="text-xs text-[var(--tnl-body)]">({urlList.length})</span>}
                    </label>
                )}
                <button
                    type="button"
                    onClick={() => setRawOpen(!rawOpen)}
                    className="min-h-11 min-w-11 text-xs text-[var(--tnl-body)] hover:text-[var(--tnl-heading)] inline-flex items-center gap-1 underline transition-colors"
                    aria-expanded={rawOpen}
                    aria-controls={rawId}
                    data-testid={`${testId}-raw-toggle`}
                >
                    <span>{t(rawOpen ? "adminMediaRawHide" : "adminMediaRawShow")}</span>
                    {rawOpen ? <ChevronUp className="h-3 w-3" aria-hidden="true" /> : <ChevronDown className="h-3 w-3" aria-hidden="true" />}
                </button>
            </div>

            {/* Hidden file input */}
            <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*"
                onChange={(e) => {
                    if (disabled || isUploadingBatch) return;
                    if (e.target.files) void handleUploadFiles(e.target.files);
                }}
                className="hidden"
                disabled={disabled || isUploadingBatch}
                data-testid={`${testId}-file-input`}
            />

            {/* Thumbnails Grid if items exist */}
            {urlList.length > 0 && (
                <div
                    className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-2.5 p-2 rounded-xl border border-[var(--tnl-border)] bg-black/[0.02] dark:bg-white/[0.02]"
                    data-testid={`${testId}-grid`}
                >
                    {urlList.map((url, idx) => (
                        <div
                            key={`${url}-${idx}`}
                            className="relative min-w-0 rounded-lg overflow-hidden border border-[var(--tnl-border)] bg-[var(--tnl-surface-2)] flex flex-col"
                            data-testid={`${testId}-item-${idx}`}
                        >
                            <img
                                src={url}
                                alt={`${t("adminGenericAlt")} ${idx + 1}`}
                                className="aspect-square w-full object-cover"
                                onError={(e) => {
                                    (e.target as HTMLElement).style.display = "none";
                                }}
                            />

                            {/* Top badge with index */}
                            <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-black/70 text-white shadow-xs">
                                #{idx + 1}
                            </div>

                            <div className="flex items-center justify-between border-t border-[var(--tnl-border)] bg-[var(--card)] p-1.5 text-[var(--tnl-heading)]" data-testid={`${testId}-controls-${idx}`}>
                                <div className="flex items-center gap-0.5">
                                    <button
                                        type="button"
                                        onClick={() => handleMove(idx, -1)}
                                        disabled={idx === 0 || disabled || isUploadingBatch}
                                        className="h-11 min-h-11 w-11 min-w-11 rounded-md flex items-center justify-center hover:bg-[var(--accent)] disabled:opacity-30"
                                        aria-label={t("adminMediaGalleryMoveEarlier").replace("{index}", String(idx + 1))}
                                        data-testid={`${testId}-move-left-${idx}`}
                                    >
                                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleMove(idx, 1)}
                                        disabled={idx === urlList.length - 1 || disabled || isUploadingBatch}
                                        className="h-11 min-h-11 w-11 min-w-11 rounded-md flex items-center justify-center hover:bg-[var(--accent)] disabled:opacity-30"
                                        aria-label={t("adminMediaGalleryMoveLater").replace("{index}", String(idx + 1))}
                                        data-testid={`${testId}-move-right-${idx}`}
                                    >
                                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                </div>

                                <AdminActionMenu
                                    label={t("adminMediaGalleryActions").replace("{index}", String(idx + 1))}
                                    testId={`${testId}-actions-${idx}`}
                                    iconOnly
                                    disabled={disabled || isUploadingBatch}
                                    items={[
                                        { id: `${testId}-view-${idx}`, label: t("adminMediaViewFull"), icon: ExternalLink, href: url, target: "_blank", rel: "noreferrer", testId: `${testId}-view-${idx}` },
                                        { id: `${testId}-remove-${idx}`, label: t("adminRemove"), icon: Trash2, danger: true, separatorBefore: true, testId: `${testId}-remove-${idx}`, onSelect: () => handleRemove(idx), confirm: { question: t("adminMediaGalleryRemoveQuestion").replace("{index}", String(idx + 1)), confirmLabel: t("adminRemove") } },
                                    ]}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Dropzone & Action bar */}
            <div
                onDragEnter={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                }}
                onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                }}
                onDragLeave={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                }}
                onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (disabled || isUploadingBatch) return;
                    if (e.dataTransfer.files) void handleUploadFiles(e.dataTransfer.files);
                }}
                className={`rounded-xl border-2 border-dashed p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 transition-colors ${
                    isDragging
                        ? "border-[var(--tnl-green)] bg-[var(--tnl-green)]/10"
                        : "border-[var(--tnl-border)] bg-black/[0.01] dark:bg-white/[0.01]"
                }`}
                data-testid={`${testId}-dropzone`}
            >
                <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-[var(--tnl-link)]/10 text-[var(--tnl-link)] flex items-center justify-center shrink-0">
                        {isUploadingBatch ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                    </div>
                    <div>
                        <p className="text-xs font-semibold text-[var(--tnl-heading)]">
                            {t(isUploadingBatch ? "adminMediaGalleryUploading" : "adminMediaGalleryDrop")}
                        </p>
                        <p className="text-xs text-[var(--tnl-body)]">
                            {t("adminMediaGalleryHelp")}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={disabled || isUploadingBatch}
                        className={ADMIN_ACTION_BUTTON_CLASS}
                        data-testid={`${testId}-upload-btn`}
                    >
                        <Upload className="h-4 w-4" aria-hidden="true" /> {t("adminMediaUploadPhotos")}
                    </button>
                    <button
                        type="button"
                        onClick={() => setPickerOpen(true)}
                        disabled={disabled || isUploadingBatch}
                        className="tnl-btn tnl-btn-primary h-11 min-h-11 px-3 text-sm"
                        data-testid={`${testId}-add-library-btn`}
                    >
                        <Plus className="h-4 w-4" aria-hidden="true" /> {t("adminMediaAddLibrary")}
                    </button>
                </div>
            </div>

            {/* Raw URLs fallback */}
            {rawOpen && (
                <RawUrlsTextarea
                    id={rawId}
                    urlList={urlList}
                    onCommit={emitChange}
                    label={label}
                    disabled={disabled || isUploadingBatch}
                    testId={testId}
                    t={t}
                />
            )}

            {help && !rawOpen && (
                <p className="text-xs text-[var(--tnl-body)]" style={{ color: "var(--tnl-tan-text)" }}>
                    {help}
                </p>
            )}

            {/* Media Picker Modal */}
            <MediaPickerModal
                open={pickerOpen}
                onOpenChange={setPickerOpen}
                mode="multiple"
                accept="image"
                defaultFolder={defaultFolder}
                attachedTo={attachedTo}
                selectedUrls={urlList}
                onSelect={handleSelectFromPicker}
            />
        </div>
    );
}
