import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, Download, ExternalLink, Eye, FileSpreadsheet, FileText, Mail, X } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/api";
import { useAdminLocale, useAdminT } from "@/lib/i18n/admin-i18n";
import { apiHref } from "@/lib/utils/utils";
import { FEATURES } from "@/lib/utils/features";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminSelect, AdminStatusBadge, adminError } from "@/pages/admin/AdminUI";
import { useMe } from "@/lib/api/hooks";
import { Spinner } from "@/components/site/Primitives";
import { AdminActionMenu, type AdminAction } from "@/components/admin/AdminActions";
import { PrivacyJobs } from "@/components/admin/PrivacyJobs";
import type { LabEvent, ListResponse, Registration } from "@/lib/types/types";

export function publishedEventQuota(events: LabEvent[] | undefined): number {
    return (events ?? [])
        .filter((ev) => ev.status === "published")
        .reduce((sum, ev) => sum + (ev.capacity || 0), 0);
}

export function totalEventQuota(events: LabEvent[] | undefined): number {
    return (events ?? []).reduce((sum, ev) => sum + (ev.capacity || 0), 0);
}

function fieldKey(label: string): string {
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `f_${slug || "field"}`;
}

function formatKeyLabel(key: string): string {
    return key.replace(/^f_/, "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function isImageUrl(url: string, name?: string): boolean {
    const target = `${name || ""} ${url.split("?")[0]}`.toLowerCase();
    return /\.(png|jpe?g|webp|gif|avif)\b/.test(target);
}

interface AttachmentValue {
    url: string;
    name?: string;
    absolute_url?: string;
}

function asAttachment(value: unknown): AttachmentValue | null {
    if (value && typeof value === "object" && "url" in value && typeof (value as { url?: unknown }).url === "string") {
        return value as AttachmentValue;
    }
    return null;
}

function displayNameFor(reg: Registration, fallback = "Participant"): string {
    if (reg.display_name && reg.display_name !== reg.email) return reg.display_name;
    const data = reg.data ?? {};
    for (const [k, v] of Object.entries(data)) {
        if (typeof v === "string" && (k.includes("nama") || k.includes("name")) && v.trim()) {
            return v.trim();
        }
    }
    return reg.email || (reg.nim ? `NRP ${reg.nim}` : fallback);
}

function answerEntriesFor(reg: Registration, event?: LabEvent): { key: string; label: string; value: unknown }[] {
    const data = reg.data ?? {};
    const fields = event?.form_fields ?? [];
    const seen = new Set<string>();
    const entries: { key: string; label: string; value: unknown }[] = [];
    for (const f of fields) {
        const key = fieldKey(f.label);
        seen.add(key);
        if (key in data) {
            entries.push({ key, label: f.label, value: data[key] });
        }
    }
    for (const [key, value] of Object.entries(data)) {
        if (!seen.has(key)) {
            entries.push({ key, label: formatKeyLabel(key), value });
        }
    }
    return entries;
}

function toDayKey(raw?: string | null): string | null {
    if (!raw) return null;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    // Registration instants are grouped by the same WIB calendar as admission.
    const parts = new Intl.DateTimeFormat("en", {
        timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(d);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value;
    return `${part("year")}-${part("month")}-${part("day")}`;
}

export function RegistrationTimelineChart({ event, items }: { event: LabEvent; items: Registration[] }) {
    const t = useAdminT();
    const dayCounts = new Map<string, number>();
    for (const reg of items) {
        const key = toDayKey(reg.created_at);
        if (key) dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    }
    const regDays = [...dayCounts.keys()].sort();
    const [mountedDay] = useState(() => new Date().toISOString());
    const declaredStart = toDayKey(event.reg_open_date) ?? regDays[0] ?? toDayKey(event.server_today) ?? toDayKey(mountedDay)!;
    const declaredEnd = toDayKey(event.reg_close_date || event.registration_deadline) ?? regDays[regDays.length - 1] ?? declaredStart;
    // Include actual submissions outside the configured window, and bucket the full
    // range into at most 24 bars instead of silently truncating after 90 days.
    const startKey = [declaredStart, regDays[0]].filter(Boolean).sort()[0];
    const endKey = [declaredEnd, regDays[regDays.length - 1], startKey].filter(Boolean).sort().at(-1)!;
    const startMs = new Date(startKey).getTime();
    const totalDays = Math.max(1, Math.round((new Date(endKey).getTime() - startMs) / 86_400_000) + 1);
    const step = Math.max(1, Math.ceil(totalDays / 24));
    const buckets: { label: string; count: number; cumulative: number }[] = [];
    for (let i = 0; i < totalDays; i += step) {
        const first = new Date(startMs + i * 86_400_000).toISOString().slice(5, 10);
        const last = new Date(startMs + Math.min(totalDays - 1, i + step - 1) * 86_400_000).toISOString().slice(5, 10);
        buckets.push({ label: first === last ? first : `${first}..${last}`, count: 0, cumulative: 0 });
    }
    for (const [date, count] of dayCounts) {
        const index = Math.floor((new Date(date).getTime() - startMs) / 86_400_000 / step);
        buckets[index].count += count;
    }
    let running = 0;
    for (const bucket of buckets) {
        running += bucket.count;
        bucket.cumulative = running;
    }
    const peakCount = Math.max(0, ...buckets.map((b) => b.count));
    const maxCount = Math.max(1, peakCount);

    return (
        <AdminCard testId="registration-timeline-chart">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--tnl-border)]">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>
                        {t("adminRegistrarTimelineTitle")}
                    </p>
                    <p className="text-xs text-[var(--tnl-body)]">
                        {event.title} · {startKey} → {endKey}
                    </p>
                    <p className="text-xs text-[var(--tnl-body)]">{t("adminRegistrarTimelineScope")}</p>
                </div>
                <div className="flex items-center gap-3 text-xs tabular-nums">
                    <span className="rounded-full border border-[var(--tnl-border)] bg-[var(--tnl-surface-2)] px-2.5 py-1 font-semibold">
                        {t("adminRegistrarTimelineLoaded").replace("{count}", String(items.length))}
                    </span>
                    <span className="text-[var(--tnl-tan-text)]">
                        {t("adminRegistrarTimelinePeak").replace("{count}", String(peakCount))} / {step === 1 ? t("adminRegistrarTimelineDay") : t("adminRegistrarTimelineDays").replace("{days}", String(step))}
                    </span>
                </div>
            </div>
            <div className="mt-4 flex h-28 items-end gap-1.5" role="img" aria-label={`${t("adminRegistrarTimelineLabel").replace("{event}", event.title)}. ${t("adminRegistrarTimelineScope")}`}>
                {buckets.map((b) => {
                    const heightPct = Math.max(b.count > 0 ? 12 : 4, Math.round((b.count / maxCount) * 100));
                    return (
                        <div key={b.label} className="group relative flex flex-1 flex-col items-center justify-end h-full min-w-0">
                            <div
                                className={`w-full rounded-t transition-all ${b.count > 0 ? "bg-[var(--gsm-primary)] group-hover:bg-[var(--gsm-emerald)]" : "bg-[var(--tnl-border)]/50"}`}
                                style={{ height: `${heightPct}%` }}
                                title={t("adminRegistrarTimelineBucket").replace("{date}", b.label).replace("{count}", String(b.count)).replace("{total}", String(b.cumulative))}
                            />
                        </div>
                    );
                })}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[var(--tnl-tan-text)]">
                <span>{buckets[0]?.label}</span>
                {buckets.length > 2 ? <span>{buckets[Math.floor(buckets.length / 2)]?.label}</span> : null}
                <span>{buckets[buckets.length - 1]?.label}</span>
            </div>
        </AdminCard>
    );
}

export function RegistrarPage() {
    const { locale } = useAdminLocale();
    const loc = locale === "id" ? "id-ID" : "en-GB";
    const t = useAdminT();
    const qc = useQueryClient();
    const statusLabel = (s: string) => {
        switch (s) {
            case "pending": return t("adminRegistrarStatusPending");
            case "accepted": return t("adminRegistrarStatusAccepted");
            case "rejected": return t("adminRegistrarStatusRejected");
            case "attended": return t("adminRegistrarStatusAttended");
            case "waitlisted": return t("adminRegistrarStatusWaitlisted");
            default: return s;
        }
    };
    const { data: me } = useMe();
    const canManage = ["super_admin", "registrar"].includes(me?.role ?? "");
    const [searchParams, setSearchParams] = useSearchParams();
    const eventId = searchParams.get("event_id") ?? "";
    const status = searchParams.get("status") ?? "";
    const limit = 200;
    const [offset, setOffset] = useState(0);
    const setEventId = (next: string) => {
        setOffset(0);
        setSearchParams((prev) => {
            const updated = new URLSearchParams(prev);
            if (next) updated.set("event_id", next);
            else updated.delete("event_id");
            return updated;
        }, { replace: true });
    };
    const setStatus = (next: string) => {
        setOffset(0);
        setSearchParams((prev) => {
            const updated = new URLSearchParams(prev);
            if (next) updated.set("status", next);
            else updated.delete("status");
            return updated;
        }, { replace: true });
    };
    const [checkinCode, setCheckinCode] = useState("");
    const [checkinResult, setCheckinResult] = useState<{ ok: boolean; text: string } | null>(null);
    const [bulkOpen, setBulkOpen] = useState(false);
    const [bulkEventId, setBulkEventId] = useState("");
    const [bulkStatus, setBulkStatus] = useState("");
    const [bulkSubject, setBulkSubject] = useState("");
    const [bulkBody, setBulkBody] = useState("");
    const [bulkResult, setBulkResult] = useState<string | null>(null);
    const [inspectReg, setInspectReg] = useState<Registration | null>(null);
    const [previewFile, setPreviewFile] = useState<AttachmentValue | null>(null);
    const [expandedCell, setExpandedCell] = useState<{ label: string; value: string; reg: Registration } | null>(null);
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [sortBy, setSortBy] = useState<"newest" | "name" | "status">("newest");

    const { data: events } = useQuery({
        queryKey: ["admin", "content", "events", "all"],
        queryFn: () => apiGet<ListResponse<LabEvent>>("/admin/content/events?limit=200"),
        retry: false,
    });

    useEffect(() => {
        if (!checkinResult) return;
        const timer = window.setTimeout(() => setCheckinResult(null), 8000);
        return () => window.clearTimeout(timer);
    }, [checkinResult]);

    const [isLive, setIsLive] = useState(true);
    const { data, isLoading, isError, error, refetch, dataUpdatedAt } = useQuery({
        queryKey: ["admin", "registrations", eventId, status, offset],
        queryFn: () =>
            apiGet<{ items: Registration[]; total: number; counts: Record<string, number> }>(
                `/admin/registrations?limit=${limit}&offset=${offset}${eventId ? `&event_id=${encodeURIComponent(eventId)}` : ""}${status ? `&status=${encodeURIComponent(status)}` : ""}`,
            ),
        retry: false,
        refetchInterval: (query) => {
            if (!isLive) return false;
            const err = query.state.error as { status?: number } | null;
            if (err && (err.status === 401 || err.status === 403)) return false;
            return 15_000;
        },
        refetchIntervalInBackground: false,
    });

    const refresh = () => {
        void qc.invalidateQueries({ queryKey: ["admin", "registrations"] });
        void qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
        void qc.invalidateQueries({ queryKey: ["admin", "privacy-jobs"] });
    };

    const setRegStatus = useMutation({
        mutationFn: ({ id, next }: { id: string; next: string }) => apiPatch<Registration>(`/admin/registrations/${id}`, { status: next }),
        onSuccess: () => {
            refresh();
            toast.success(t("adminRegistrarUpdated"));
        },
        onError: (err) => toast.error(adminError(err, t("adminRegistrarUpdateError"))),
    });

    const retentionSweep = useMutation({
        mutationFn: () => apiPost<{ ok: boolean; anonymized?: number; queued?: number }>("/admin/registrations/retention-sweep", {}),
        onSuccess: (res) => {
            refresh();
            const count = res.anonymized ?? res.queued ?? 0;
            toast.success(t("adminRegistrarRetentionSweepDone").replace("{count}", String(count)));
        },
        onError: (err) => toast.error(adminError(err, t("adminRegistrarRetentionSweepError"))),
    });

    const bulkEmail = useMutation({
        mutationFn: () => {
            const targetEvent = bulkEventId || eventId;
            if (!targetEvent) {
                return Promise.reject(new Error(t("adminRegistrarBulkEmailNeedEvent")));
            }
            return apiPost<{ ok: boolean; queued: number; failed: number; skipped: number }>("/admin/registrations/bulk-email", {
                event_id: targetEvent,
                status_filter: bulkStatus || null,
                subject: bulkSubject,
                body: bulkBody,
            });
        },
        onSuccess: (res) => {
            const msg = t("adminRegistrarBulkEmailResult")
                .replace("{queued}", String(res.queued))
                .replace("{skipped}", String(res.skipped))
                .replace("{failed}", String(res.failed));
            setBulkResult(msg);
            setBulkSubject("");
            setBulkBody("");
            void qc.invalidateQueries({ queryKey: ["admin", "outbox"] });
            toast.success(msg);
        },
        onError: (err) => toast.error(err instanceof Error && !("body" in err) ? err.message : adminError(err, t("adminRegistrarBulkEmailError"))),
    });

    const deleteReg = useMutation({
        mutationFn: (id: string) => apiDelete<{ ok: boolean }>(`/admin/registrations/${id}`),
        onSuccess: () => {
            refresh();
            toast.success(t("adminRegistrarDeleted"));
        },
        onError: (err) => toast.error(adminError(err, t("adminRegistrarDeleteError"))),
    });

    const checkin = useMutation({
        mutationFn: () => apiPost<{ name: string; message: string; nim?: string; time?: string }>("/admin/registrations/checkin", { code: checkinCode }),
        onSuccess: (res) => {
            refresh();
            setCheckinCode("");
            const when = res.time || new Date().toLocaleTimeString(loc);
            const who = res.nim ? `${res.name} · NRP ${res.nim}` : res.name;
            setCheckinResult({ ok: true, text: `${who} · ${when} · ${res.message}` });
            toast.success(`${res.name}: ${res.message}`);
        },
        onError: (err) => {
            const message = adminError(err, t("adminRegistrarCheckinNotFound"));
            setCheckinResult({ ok: false, text: message });
            toast.error(message);
        },
    });

    const issueCerts = useMutation({
        mutationFn: () => apiPost<{ ok: boolean; issued: number }>("/admin/registrations/issue-certificates", { event_id: eventId }),
        onSuccess: (res) => {
            refresh();
            toast.success(t("adminRegistrarIssuedToast").replace("{count}", String(res.issued)));
        },
        onError: (err) => toast.error(adminError(err, t("adminRegistrarIssuedError"))),
    });

    const rawItems = data?.items ?? [];
    const items = [...rawItems]
        .filter((reg) => {
            if (!dateFrom && !dateTo) return true;
            const day = toDayKey(reg.created_at);
            if (!day) return false;
            if (dateFrom && day < dateFrom) return false;
            if (dateTo && day > dateTo) return false;
            return true;
        })
        .sort((a, b) => {
            if (sortBy === "name") return displayNameFor(a).localeCompare(displayNameFor(b));
            if (sortBy === "status") return a.status.localeCompare(b.status);
            return (b.created_at || "").localeCompare(a.created_at || "");
        });
    const counts = data?.counts ?? {};
    const totalAcrossStatuses = Object.values(counts).reduce((sum, n) => sum + (typeof n === "number" ? n : 0), 0);
    const applyDatePreset = (days: number | null) => {
        if (days === null) {
            setDateFrom("");
            setDateTo("");
            return;
        }
        const now = new Date();
        const start = new Date(now.getTime() - (days - 1) * 86_400_000);
        setDateFrom(start.toISOString().slice(0, 10));
        setDateTo(now.toISOString().slice(0, 10));
    };
    const registered = data?.total ?? items.length;
    const allEvents = events?.items ?? [];
    const selectedEvent = eventId ? allEvents.find((ev) => ev.id === eventId) : undefined;
    const eventColumns = selectedEvent?.form_fields ?? [];
    const activeEventIds = new Set(items.map((reg) => reg.event_id));
    const quotaEvents = allEvents.filter((ev) => ev.status === "published" || activeEventIds.has(ev.id));
    const quota = eventId
        ? (selectedEvent?.capacity ?? 0)
        : totalEventQuota(quotaEvents);
    const quotaBreakdown = !eventId && quotaEvents.length > 0
        ? quotaEvents.map((ev) => `${ev.title}: ${ev.capacity || 0}`).join(" · ")
        : "";
    const rejected = counts.rejected ?? items.filter((reg) => reg.status === "rejected").length;
    const exportParams = new URLSearchParams();
    if (eventId) exportParams.set("event_id", eventId);
    if (status) exportParams.set("status", status);
    const exportQuery = exportParams.toString();
    const exportCsvUrl = apiHref(`/admin/registrations/export${exportQuery ? `?${exportQuery}` : ""}`);
    const excelParams = new URLSearchParams(exportParams);
    if (locale === "id") excelParams.set("lang", "id");
    const excelQuery = excelParams.toString();
    const exportExcelUrl = apiHref(`/admin/registrations/export-excel${excelQuery ? `?${excelQuery}` : ""}`);
    const exportScope = `${selectedEvent?.title || t("adminRegistrarAllEvents")}${status ? ` · ${status}` : ""} (${registered})`;

    const maintenanceActions: AdminAction[] = [];
    if (canManage && FEATURES.certificates) {
        maintenanceActions.push({
            id: "issue-certificates",
            label: !eventId
                ? `${t("adminRegistrarIssueCerts")} (${t("adminRegistrarIssueCertsDisabledTip")})`
                : t(issueCerts.isPending ? "adminRegistrarIssuingCerts" : "adminRegistrarIssueCerts"),
            icon: Award,
            disabled: !eventId || issueCerts.isPending,
            onSelect: () => { issueCerts.mutate(); },
            testId: "issue-certificates-btn",
        });
    }
    if (canManage) {
        maintenanceActions.push({
            id: "retention-sweep",
            label: t("adminRegistrarRetentionSweep"),
            separatorBefore: maintenanceActions.length > 0,
            danger: true,
            disabled: retentionSweep.isPending,
            onSelect: async () => { await retentionSweep.mutateAsync(); },
            confirm: { question: t("adminRegistrarRetentionSweepQuestion"), confirmLabel: t("adminConfirm") },
            testId: "registrar-retention-sweep",
        });
    }

    const renderAnswerCell = (value: unknown, regId: string, colKey: string, label?: string, reg?: Registration) => {
        const attachment = asAttachment(value);
        if (attachment) {
            return (
                <button
                    type="button"
                    onClick={() => setPreviewFile(attachment)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--tnl-border)] px-3 py-1.5 text-xs font-medium text-[var(--tnl-link)] hover:bg-[var(--tnl-surface-2)]"
                    data-testid={`registration-attachment-${regId}-${colKey}`}
                >
                    <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="max-w-[140px] truncate">{attachment.name || t("adminRegistrarAttachment")}</span>
                </button>
            );
        }
        if (value === undefined || value === null || value === "") {
            return <span className="text-xs text-[var(--tnl-tan-text)]">—</span>;
        }
        const text = String(value);
        if (reg && text.length > 60) {
            return (
                <button
                    type="button"
                    onClick={() => setExpandedCell({ label: label ?? formatKeyLabel(colKey), value: text, reg })}
                    className="group -mx-1.5 inline-flex min-h-11 items-center rounded-md px-1.5 py-1 text-left transition-colors hover:bg-[var(--tnl-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gsm-border-focus)]"
                    title={t("adminRegistrarExpandAnswer")}
                >
                    <span className="line-clamp-3 max-w-[200px] whitespace-normal break-words text-xs leading-relaxed text-[var(--tnl-body)] group-hover:text-[var(--tnl-heading)]">
                        {text}
                    </span>
                </button>
            );
        }
        return (
            <span className="line-clamp-3 max-w-[200px] whitespace-normal break-words text-xs leading-relaxed text-[var(--tnl-body)]" title={text}>
                {text}
            </span>
        );
    };

    const renderRegistrationActions = (reg: Registration, mobile = false) => {
        const suffix = `${mobile ? "-mobile" : ""}-${reg.id}`;
        const rowPending = (setRegStatus.isPending && setRegStatus.variables.id === reg.id)
            || (deleteReg.isPending && deleteReg.variables === reg.id);
        const actions: AdminAction[] = [];
        if (FEATURES.certificates && reg.certificate_code) {
            actions.push({
                id: "download-certificate",
                label: t("adminRegistrarDownloadCert"),
                href: apiHref(`/certificates/${encodeURIComponent(reg.certificate_code)}/pdf`),
                download: true,
                icon: Download,
                testId: `download-cert${suffix}`,
            });
        }
        if (canManage && FEATURES.doorCheckIn) {
            actions.push({
                id: "attended",
                label: t("adminRegistrarAttended"),
                disabled: rowPending,
                onSelect: () => { setRegStatus.mutate({ id: reg.id, next: "attended" }); },
                testId: `registration-${mobile ? "checkin" : "attended"}-${reg.id}`,
            });
        }
        if (canManage) {
            actions.push({
                id: "reject",
                label: t("adminRegistrarReject"),
                separatorBefore: actions.length > 0,
                danger: true,
                disabled: rowPending,
                onSelect: async () => { await setRegStatus.mutateAsync({ id: reg.id, next: "rejected" }); },
                confirm: {
                    question: t("adminRegistrarRejectQuestion").replace("{email}", reg.email || displayNameFor(reg)),
                    confirmLabel: t("adminRegistrarReject"),
                },
                testId: `registration-${mobile ? "reject" : "rejected"}-${reg.id}`,
            });
            actions.push({
                id: "delete",
                label: t("adminDelete"),
                separatorBefore: true,
                danger: true,
                disabled: rowPending,
                onSelect: async () => { await deleteReg.mutateAsync(reg.id); },
                confirm: {
                    question: t("adminRegistrarDeleteQuestion").replace("{email}", reg.email || displayNameFor(reg)),
                    confirmLabel: t("adminRegistrarDeleteEntry"),
                },
                testId: `registration-delete${suffix}`,
            });
        }
        return (
            <div className={`flex items-center gap-2${mobile ? "" : " justify-center"}`}>
                <button
                    type="button"
                    onClick={() => setInspectReg(reg)}
                    className="tnl-btn tnl-btn-outline h-11 min-h-[44px] min-w-[44px] text-xs"
                    data-testid={`registration-answers${suffix}`}
                >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>{t("adminRegistrarAnswers")}</span>
                </button>
                <AdminActionMenu
                    label={t("adminRegistrarActionsFor").replace("{email}", reg.email || displayNameFor(reg))}
                    items={actions}
                    iconOnly
                    disabled={rowPending}
                    testId={`registration-actions${suffix}`}
                />
            </div>
        );
    };

    const inspectEvent = inspectReg ? allEvents.find((ev) => ev.id === inspectReg.event_id) : undefined;
    const inspectEntries = inspectReg ? answerEntriesFor(inspectReg, inspectEvent) : [];

    return (
        <div className="space-y-4" data-testid="registrar-page">
            <AdminPageHeader
                title={t("adminRegistrarTitle")}
                description={t(FEATURES.doorCheckIn || FEATURES.certificates ? "adminRegistrarDescEnabled" : "adminRegistrarDescLimited")}
                actions={
                    <div className="flex flex-wrap items-center gap-2" data-testid="registrar-header-actions">
                        {canManage ? (
                            <button
                                type="button"
                                onClick={() => {
                                    if (!bulkOpen && !bulkEventId && eventId) setBulkEventId(eventId);
                                    setBulkOpen((v) => !v);
                                }}
                                aria-expanded={bulkOpen}
                                className="tnl-btn tnl-btn-outline h-11 min-h-[44px] min-w-[44px] text-sm"
                                data-testid="registrar-bulk-email-open"
                            >
                                <Mail className="h-4 w-4" aria-hidden="true" />
                                {t("adminRegistrarBulkEmail")}
                            </button>
                        ) : null}
                        <AdminActionMenu
                            label={t("adminRegistrarExport")}
                            items={[
                                { id: "export-excel", label: t("adminRegistrarExportExcel"), hint: exportScope, href: exportExcelUrl, icon: FileSpreadsheet, testId: "registrations-export-excel-button" },
                                { id: "export-csv", label: t("adminRegistrarExportCsv"), hint: exportScope, href: exportCsvUrl, icon: Download, testId: "registrations-export-button" },
                            ]}
                            testId="registrations-export-menu"
                        />
                        {maintenanceActions.length ? (
                            <AdminActionMenu label={t("adminRegistrarMore")} items={maintenanceActions} testId="registrar-more-menu" />
                        ) : null}
                    </div>
                }
                testId="registrar-header"
            />

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2" data-testid="registrations-live-status">
                <div className="flex flex-wrap items-center gap-3" data-testid="registrations-live-badge">
                    <span className="inline-flex items-center gap-2 text-xs font-medium">
                        <span className={`tnl-admin-live-badge-dot${isLive ? "" : " is-paused"}`} aria-hidden="true" />
                        {t(isLive ? "adminRegistrarLive" : "adminRegistrarPaused")}
                    </span>
                    <button
                        type="button"
                        onClick={() => setIsLive((v) => !v)}
                        className="tnl-btn tnl-btn-outline h-11 min-h-[44px] min-w-[44px] text-xs"
                        data-testid="registrations-live-toggle"
                        aria-pressed={isLive}
                    >
                        {t(isLive ? "adminRegistrarPause" : "adminRegistrarResume")}
                    </button>
                </div>
                <p className="text-xs text-[var(--tnl-tan-text)]" data-testid="registrations-last-updated">
                    {dataUpdatedAt ? t("adminRegistrarUpdatedAt").replace("{time}", new Date(dataUpdatedAt).toLocaleTimeString(loc)) : t("adminRegistrarWaiting")}
                </p>
            </div>

            {bulkOpen && canManage ? (
                <AdminCard testId="registrar-bulk-email-panel">
                    <div className="space-y-3">
                        <div className="grid gap-3 lg:grid-cols-2">
                            <AdminSelect
                                value={bulkEventId || eventId}
                                onChange={(e) => setBulkEventId(e.target.value)}
                                aria-label={t("adminRegistrarEventLabel")}
                                data-testid="bulk-email-event"
                            >
                                <option value="">{t("adminRegistrarAllEvents")}</option>
                                {allEvents.map((ev) => (
                                    <option key={ev.id} value={ev.id}>{ev.title}</option>
                                ))}
                            </AdminSelect>
                            <AdminSelect
                                value={bulkStatus}
                                onChange={(e) => setBulkStatus(e.target.value)}
                                aria-label={t("adminRegistrarStatusLabel")}
                                data-testid="bulk-email-status"
                            >
                                <option value="">{t("adminRegistrarAllStatuses")}</option>
                                {["accepted", "attended", "waitlisted", "pending"].map((s) => (
                                    <option key={s} value={s}>{statusLabel(s)}</option>
                                ))}
                            </AdminSelect>
                        </div>
                        <input
                            className="tnl-field"
                            placeholder={t("adminRegistrarBulkEmailSubject")}
                            value={bulkSubject}
                            onChange={(e) => setBulkSubject(e.target.value)}
                            aria-label={t("adminRegistrarBulkEmailSubject")}
                            data-testid="bulk-email-subject"
                        />
                        <textarea
                            className="tnl-field"
                            rows={4}
                            placeholder={t("adminRegistrarBulkEmailBody")}
                            value={bulkBody}
                            onChange={(e) => setBulkBody(e.target.value)}
                            aria-label={t("adminRegistrarBulkEmailBody")}
                            data-testid="bulk-email-body"
                        />
                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                onClick={() => bulkEmail.mutate()}
                                disabled={!(bulkEventId || eventId) || !bulkSubject.trim() || !bulkBody.trim() || bulkEmail.isPending}
                                className="tnl-btn tnl-btn-primary h-11 min-h-[44px] min-w-[44px] text-sm"
                                data-testid="bulk-email-submit"
                            >
                                {t(bulkEmail.isPending ? "adminRegistrarBulkEmailSending" : "adminRegistrarBulkEmailSend")}
                            </button>
                            {bulkResult ? <span role="status" className="text-xs font-medium text-[var(--tnl-body)]" data-testid="bulk-email-result">{bulkResult}</span> : null}
                        </div>
                    </div>
                </AdminCard>
            ) : null}

            <div className={`grid grid-cols-1 gap-3 ${rejected > 0 ? "sm:grid-cols-2" : ""}`} data-testid="checkin-kpi-strip">
                <AdminCard testId="checkin-kpi-registered">
                    <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>{t("adminRegistrarKpiRegistered")}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{registered} <span className="text-base font-medium" style={{ color: "var(--tnl-tan-text)" }}>/ {quota || "—"}</span></p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--tnl-border)" }}>
                        <div className="h-full rounded-full bg-[var(--tnl-green)]" style={{ width: `${quota ? Math.min(100, Math.round((registered / quota) * 100)) : 0}%` }} />
                    </div>
                    {quotaBreakdown ? (
                        <p className="mt-2 text-xs" style={{ color: "var(--tnl-tan-text)" }} data-testid="checkin-kpi-quota-breakdown">
                            {quotaBreakdown}
                        </p>
                    ) : null}
                </AdminCard>
                {rejected > 0 ? (
                    <AdminCard testId="checkin-kpi-rejected">
                        <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>{t("adminRegistrarKpiRejected")}</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--tnl-danger)]">{rejected}</p>
                    </AdminCard>
                ) : null}
            </div>

            {selectedEvent ? <RegistrationTimelineChart event={selectedEvent} items={items} /> : null}

            <AdminCard>
                <div className="space-y-3">
                    <div className="admin-segmented" role="group" aria-label={t("adminRegistrarStatusLabel")} data-testid="registrations-status-segmented">
                        {[
                            { value: "", label: t("adminRegistrarAllStatuses"), count: totalAcrossStatuses || data?.total },
                            ...["pending", "accepted", "attended", "waitlisted", "rejected"].map((s) => ({
                                value: s,
                                label: statusLabel(s),
                                count: counts[s],
                            })),
                        ].map((opt) => (
                            <button
                                key={opt.value || "all"}
                                type="button"
                                aria-pressed={status === opt.value}
                                onClick={() => setStatus(opt.value)}
                                className="admin-segmented-btn"
                                data-testid={`registrations-seg-${opt.value || "all"}`}
                            >
                                <span>{opt.label}</span>
                                {typeof opt.count === "number" ? (
                                    <span className="rounded-full bg-[var(--tnl-border)]/70 px-1.5 py-0.5 text-[10px] font-mono tabular-nums text-[var(--tnl-heading)]">
                                        {opt.count}
                                    </span>
                                ) : null}
                            </button>
                        ))}
                    </div>

                    <div className="grid gap-3 lg:grid-cols-2">
                        <AdminSelect value={eventId} onChange={(e) => setEventId(e.target.value)} aria-label={t("adminRegistrarEventLabel")} data-testid="registrations-event-filter">
                            <option value="">{t("adminRegistrarAllEvents")}</option>
                            {allEvents.map((ev) => (
                                <option key={ev.id} value={ev.id}>
                                    {ev.title}
                                </option>
                            ))}
                        </AdminSelect>
                        <AdminSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("adminRegistrarStatusLabel")} data-testid="registrations-status-filter">
                            <option value="">{t("adminRegistrarAllStatuses")}</option>
                            {["pending", "accepted", "rejected", "attended", "waitlisted"].map((s) => (
                                <option key={s} value={s}>
                                    {statusLabel(s)} {data?.counts?.[s] !== undefined ? `(${data.counts[s]})` : ""}
                                </option>
                            ))}
                        </AdminSelect>
                    </div>

                    <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[var(--tnl-border)] pt-3" data-testid="registrations-date-sort-bar">
                        <div className="flex flex-wrap items-end gap-2">
                            <label className="text-[11px] font-medium text-[var(--tnl-tan-text)]">
                                <span className="block mb-1">{t("adminRegistrarDateFrom")}</span>
                                <input
                                    type="date"
                                    value={dateFrom}
                                    onChange={(e) => setDateFrom(e.target.value)}
                                    className="tnl-field h-10 min-h-10 py-1 text-xs"
                                    data-testid="registrations-date-from"
                                />
                            </label>
                            <label className="text-[11px] font-medium text-[var(--tnl-tan-text)]">
                                <span className="block mb-1">{t("adminRegistrarDateTo")}</span>
                                <input
                                    type="date"
                                    value={dateTo}
                                    onChange={(e) => setDateTo(e.target.value)}
                                    className="tnl-field h-10 min-h-10 py-1 text-xs"
                                    data-testid="registrations-date-to"
                                />
                            </label>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <button type="button" onClick={() => applyDatePreset(7)} className="inline-flex min-h-10 items-center rounded-md border border-[var(--tnl-border)] px-2.5 text-xs font-medium hover:border-[var(--tnl-link)]" data-testid="registrations-date-preset-7d">{t("adminRegistrarDate7d")}</button>
                                <button type="button" onClick={() => applyDatePreset(30)} className="inline-flex min-h-10 items-center rounded-md border border-[var(--tnl-border)] px-2.5 text-xs font-medium hover:border-[var(--tnl-link)]" data-testid="registrations-date-preset-30d">{t("adminRegistrarDate30d")}</button>
                                {(dateFrom || dateTo) ? (
                                    <button type="button" onClick={() => applyDatePreset(null)} className="inline-flex min-h-10 items-center rounded-md border border-[var(--tnl-border)] px-2.5 text-xs font-medium text-[var(--tnl-link)] hover:border-[var(--tnl-link)]" data-testid="registrations-date-preset-all">{t("adminRegistrarDateAll")}</button>
                                ) : null}
                            </div>
                        </div>
                        <label className="text-[11px] font-medium text-[var(--tnl-tan-text)] min-w-[140px]">
                            <span className="block mb-1">{t("adminRegistrarSortLabel")}</span>
                            <AdminSelect
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value as "newest" | "name" | "status")}
                                aria-label={t("adminRegistrarSortLabel")}
                                data-testid="registrations-sort-select"
                            >
                                <option value="newest">{t("adminRegistrarSortNewest")}</option>
                                <option value="name">{t("adminRegistrarSortName")}</option>
                                <option value="status">{t("adminRegistrarSortStatus")}</option>
                            </AdminSelect>
                        </label>
                    </div>
                </div>
                {canManage && FEATURES.doorCheckIn ? (
                <div className="mt-4 rounded-xl border border-[var(--tnl-green)]/40 bg-[var(--tnl-green)]/5 p-3">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-link)" }}>{t("adminDoorCheckIn")}</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                            className="tnl-field h-11 text-base"
                            placeholder={t("adminRegistrarCheckinPlaceholder")}
                            value={checkinCode}
                            onChange={(e) => setCheckinCode(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    if (checkinCode.trim()) checkin.mutate();
                                }
                            }}
                            aria-label={t("adminRegistrarCheckinLabel")}
                            data-testid="checkin-code-input"
                        />
                        <button
                            type="button"
                            onClick={() => checkin.mutate()}
                            className="tnl-btn tnl-btn-primary h-11 min-h-[44px] whitespace-nowrap shrink-0 px-5 text-sm"
                            disabled={!checkinCode.trim() || checkin.isPending}
                            data-testid="checkin-submit-button"
                        >
                            {t(checkin.isPending ? "adminRegistrarCheckingIn" : "adminRegistrarCheckinAction")}
                        </button>
                    </div>
                    {checkinResult ? (
                        <div
                            className={`mt-3 flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm ${
                                checkinResult.ok
                                    ? "border-[var(--tnl-emerald-text)] bg-[var(--gsm-emerald)]/10 text-[var(--tnl-emerald-text)]"
                                    : "border-[var(--tnl-danger-border)] bg-[var(--tnl-danger)]/10 text-[var(--tnl-danger)]"
                            }`}
                            role={checkinResult.ok ? "status" : "alert"}
                            data-testid="checkin-result-banner"
                        >
                            <span className="flex-1 font-medium">{checkinResult.text}</span>
                            <button
                                type="button"
                                onClick={() => setCheckinResult(null)}
                                aria-label={t("adminRegistrarCheckinDismiss")}
                                className="inline-flex h-11 min-h-[44px] min-w-[44px] items-center justify-center rounded text-base leading-none"
                            >
                                ×
                            </button>
                        </div>
                    ) : null}
                </div>
                ) : null}
            </AdminCard>

            {isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : isError ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminActionFailed"))}
                    onRetry={() => void refetch()}
                />
            ) : items.length === 0 ? (
                <AdminCard>
                    <p className="text-sm text-[var(--tnl-body)]" data-testid="registrations-empty">{t("adminRegistrationsEmpty")}</p>
                </AdminCard>
            ) : (
            <>
            <div className="space-y-3 md:hidden" data-testid="registrations-mobile-cards">
                {items.map((reg) => {
                    const name = displayNameFor(reg, t("adminRegistrarParticipantFallback"));
                    const sub = reg.email || (reg.nim ? `NRP ${reg.nim}` : "");
                    return (
                        <AdminCard key={reg.id} testId={`registration-mobile-card-${reg.id}`}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="truncate font-semibold">{name}</p>
                                    {sub ? <p className="break-all text-xs" style={{ color: "var(--tnl-tan-text)" }}>{sub}</p> : null}
                                    {reg.email && reg.nim ? <p className="mt-0.5 font-mono text-xs">{reg.nim}</p> : null}
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                    <AdminStatusBadge variant={reg.status === "attended" || reg.status === "accepted" ? "published" : reg.status === "rejected" ? "error" : "neutral"}>
                                        {statusLabel(reg.status)}
                                    </AdminStatusBadge>
                                    {reg.anonymized ? <AdminStatusBadge variant="neutral">{t("adminRegistrarAnonymizedBadge")}</AdminStatusBadge> : null}
                                </div>
                            </div>
                            <p className="mt-2 text-xs" style={{ color: "var(--tnl-tan-text)" }}>{reg.event_title}</p>
                            {eventColumns.length > 0 ? (
                                <dl className="mt-3 space-y-1.5 border-t border-[var(--tnl-border)] pt-2.5 text-xs">
                                    {eventColumns.map((f) => {
                                        const k = fieldKey(f.label);
                                        return (
                                            <div key={k} className="flex items-start justify-between gap-2">
                                                <dt className="font-medium text-[var(--tnl-tan-text)]">{f.label}</dt>
                                                <dd className="text-right">{renderAnswerCell(reg.data?.[k], reg.id, k, f.label, reg)}</dd>
                                            </div>
                                        );
                                    })}
                                </dl>
                            ) : null}
                            <div className="mt-3">
                                {renderRegistrationActions(reg, true)}
                            </div>
                        </AdminCard>
                    );
                })}
            </div>

                <AdminCard className="hidden md:block">
                    <div className="cms-content-table-region overflow-x-auto">
                        <table className="cms-content-table w-full min-w-[44rem] text-sm" data-sticky-actions="" data-testid="registrations-table">
                        <caption className="sr-only">{t("adminRegistrarTitle")}</caption>
                        <thead>
                            <tr className="text-left text-[var(--tnl-tan-text)]">
                                <th scope="col" className="pr-4 font-semibold">{t("adminRegistrarColName")}</th>
                                <th scope="col" className="pr-4 font-semibold">{t("adminRegistrarColEvent")}</th>
                                <th scope="col" className="pr-4 font-semibold">{t("adminRegistrarColStatus")}</th>
                                {eventColumns.map((f) => (
                                    <th
                                        key={fieldKey(f.label)}
                                        scope="col"
                                        className="pr-4 align-bottom font-semibold min-w-[120px] max-w-[190px]"
                                        title={f.label}
                                    >
                                        <span className="line-clamp-2 whitespace-normal break-words leading-snug">{f.label}</span>
                                    </th>
                                ))}
                                {FEATURES.certificates ? <th scope="col" className="pr-4 font-semibold">{t("adminRegistrarColCert")}</th> : null}
                                <th scope="col" className="text-center font-semibold">{t("adminRegistrarActions")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((reg) => {
                                const name = displayNameFor(reg, t("adminRegistrarParticipantFallback"));
                                const sub = reg.email || (reg.nim ? `NRP ${reg.nim}` : "");
                                return (
                                <tr key={reg.id} className="tnl-t-row-enter align-top" data-testid={`registration-row-${reg.id}`}>
                                    <td className="pr-4">
                                        <span className="font-medium">{name}</span>
                                        {sub ? <span className="block text-xs" style={{ color: "var(--tnl-tan-text)" }}>{sub}</span> : null}
                                    </td>
                                    <td className="pr-4 whitespace-nowrap">{reg.event_title}</td>
                                     <td className="pr-4">
                                        <AdminStatusBadge variant={reg.status === "attended" || reg.status === "accepted" ? "published" : reg.status === "rejected" ? "error" : "neutral"}>
                                            {statusLabel(reg.status)}
                                        </AdminStatusBadge>
                                        {reg.anonymized ? <span className="ml-2"><AdminStatusBadge variant="neutral">{t("adminRegistrarAnonymizedBadge")}</AdminStatusBadge></span> : null}
                                    </td>
                                    {eventColumns.map((f) => {
                                        const k = fieldKey(f.label);
                                        return (
                                            <td key={k} className="pr-4 align-top max-w-[200px]">
                                                {renderAnswerCell(reg.data?.[k], reg.id, k, f.label, reg)}
                                            </td>
                                        );
                                    })}
                                    {FEATURES.certificates ? (
                                        <td className="pr-4">
                                            {reg.certificate_code ? (
                                                <span className="text-xs font-mono font-semibold">
                                                    {reg.certificate_code}
                                                </span>
                                            ) : (
                                                <span className="text-xs" style={{ color: "var(--tnl-tan-text)" }}>—</span>
                                            )}
                                        </td>
                                    ) : null}
                                    <td className="text-center">
                                        {renderRegistrationActions(reg)}
                                    </td>
                                </tr>
                                );
                            })}
                        </tbody>
                        </table>
                    </div>
                </AdminCard>
                {offset > 0 || registered > limit ? (
                    <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--tnl-body)]">
                            {offset + 1}-{Math.min(offset + items.length, registered)} / {registered}
                        </span>
                        <div className="flex gap-2">
                            <button type="button" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" disabled={offset === 0} onClick={() => setOffset((value) => Math.max(0, value - limit))}>
                                {t("adminPrevious")}
                            </button>
                            <button type="button" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" disabled={offset + limit >= registered} onClick={() => setOffset((value) => value + limit)}>
                                {t("adminNext")}
                            </button>
                        </div>
                    </div>
                ) : null}
            </>
            )}
            <PrivacyJobs />

            <Dialog open={Boolean(expandedCell)} onOpenChange={(open) => { if (!open) setExpandedCell(null); }}>
                <DialogContent
                    size="md"
                    showCloseButton={false}
                    data-testid="registration-cell-dialog"
                    className="max-h-[85dvh] overflow-y-auto border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-5 shadow-2xl"
                >
                    {expandedCell ? (
                        <>
                            <DialogHeader className="border-b border-[var(--tnl-border)] pb-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="text-xs font-mono uppercase tracking-wider text-[var(--tnl-tan-text)]">{displayNameFor(expandedCell.reg)}</p>
                                        <DialogTitle className="mt-1 text-sm font-semibold text-[var(--tnl-heading)] leading-snug">{expandedCell.label}</DialogTitle>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setExpandedCell(null)}
                                        className="tnl-btn tnl-btn-outline h-11 min-h-11 px-3 shrink-0"
                                        aria-label={t("adminCloseDialog")}
                                    >
                                        <X className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                </div>
                            </DialogHeader>
                            <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-[var(--tnl-border)] bg-[var(--card)] p-4 text-sm leading-relaxed text-[var(--tnl-body)] whitespace-pre-wrap break-words">
                                {expandedCell.value}
                            </div>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const target = expandedCell.reg;
                                        setExpandedCell(null);
                                        setInspectReg(target);
                                    }}
                                    className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
                                >
                                    {t("adminRegistrarViewAllAnswers")}
                                </button>
                            </div>
                        </>
                    ) : null}
                </DialogContent>
            </Dialog>

            <Dialog open={Boolean(inspectReg)} onOpenChange={(open) => { if (!open) setInspectReg(null); }}>
                <DialogContent
                    size="lg"
                    showCloseButton={false}
                    data-testid="registration-answers-dialog"
                    className="max-h-[85vh] overflow-y-auto border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-6 shadow-2xl"
                >
                    {inspectReg ? (
                        <>
                            <DialogHeader className="border-b border-[var(--tnl-border)] pb-4">
                                <div className="flex items-start justify-between gap-4">
                                    <div>
                                        <p className="text-xs font-mono uppercase tracking-wider text-[var(--tnl-tan-text)]">{inspectReg.event_title}</p>
                                        <DialogTitle className="mt-1 text-lg font-bold text-[var(--tnl-heading)]">{displayNameFor(inspectReg, t("adminRegistrarParticipantFallback"))}</DialogTitle>
                                        <DialogDescription className="text-xs text-[var(--tnl-body)]">
                                            {[inspectReg.email, inspectReg.nim ? `NRP ${inspectReg.nim}` : ""].filter(Boolean).join(" · ") || "—"}
                                        </DialogDescription>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setInspectReg(null)}
                                        className="tnl-btn tnl-btn-outline h-11 min-h-11 px-3"
                                        aria-label={t("adminCloseDialog")}
                                    >
                                        <X className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                </div>
                            </DialogHeader>

                            <dl className="mt-2 space-y-3">
                                {inspectEntries.length === 0 ? (
                                    <p className="text-sm text-[var(--tnl-body)]">{t("adminRegistrarNoFormFields")}</p>
                                ) : (
                                    inspectEntries.map((entry) => {
                                        const attachment = asAttachment(entry.value);
                                        return (
                                            <div key={entry.key} className="rounded-xl border border-[var(--tnl-border)] bg-[var(--card)] p-3.5">
                                                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--tnl-tan-text)]">{entry.label}</dt>
                                                <dd className="mt-1.5 text-sm text-[var(--tnl-heading)] whitespace-pre-wrap break-words">
                                                    {attachment ? (
                                                        <div className="space-y-2">
                                                            {isImageUrl(attachment.url, attachment.name) ? (
                                                                <img
                                                                    src={attachment.url}
                                                                    alt={attachment.name || entry.label}
                                                                    className="max-h-64 rounded-lg border border-[var(--tnl-border)] object-contain bg-[var(--tnl-surface-2)]"
                                                                />
                                                            ) : null}
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setPreviewFile(attachment)}
                                                                    className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
                                                                >
                                                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                                                    {attachment.name || t("adminRegistrarOpenPreview")}
                                                                </button>
                                                                <a
                                                                    href={attachment.url}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="inline-flex min-h-11 items-center gap-1 px-2 text-xs text-[var(--tnl-link)] hover:underline"
                                                                >
                                                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                                                    {t("adminRegistrarOpenOriginal")}
                                                                </a>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        String(entry.value ?? "—")
                                                    )}
                                                </dd>
                                            </div>
                                        );
                                    })
                                )}
                            </dl>
                        </>
                    ) : null}
                </DialogContent>
            </Dialog>

            <Dialog open={Boolean(previewFile)} onOpenChange={(open) => { if (!open) setPreviewFile(null); }}>
                <DialogContent
                    size="xl"
                    showCloseButton={false}
                    data-testid="registration-attachment-preview"
                    className="max-h-[85dvh] overflow-y-auto border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-5 shadow-2xl"
                >
                    {previewFile ? (
                        <>
                            <DialogHeader className="border-b border-[var(--tnl-border)] pb-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <DialogTitle className="min-w-0 truncate text-sm font-semibold">{previewFile.name || t("adminRegistrarAttachment")}</DialogTitle>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <a
                                            href={previewFile.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
                                        >
                                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                            {t("adminRegistrarOpenTab")}
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() => setPreviewFile(null)}
                                            className="tnl-btn tnl-btn-primary h-11 min-h-11 px-3 text-sm"
                                            aria-label={t("adminCloseDialog")}
                                        >
                                            <X className="h-4 w-4" aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            </DialogHeader>
                            <DialogDescription className="sr-only">{previewFile.name || t("adminRegistrarDocAttachment")}</DialogDescription>
                            <div className="mt-2 flex max-h-[70vh] items-center justify-center overflow-auto rounded-xl border border-[var(--tnl-border)] bg-[var(--tnl-surface-2)] p-3">
                                {isImageUrl(previewFile.url, previewFile.name) ? (
                                    <img src={previewFile.url} alt={previewFile.name || t("adminRegistrarPreviewLabel")} className="max-h-[64vh] w-auto rounded-lg object-contain" />
                                ) : (
                                    <div className="py-10 text-center space-y-3">
                                        <FileText className="mx-auto h-10 w-10 text-[var(--tnl-tan-text)]" aria-hidden="true" />
                                        <p className="text-sm text-[var(--tnl-body)]">{previewFile.name || t("adminRegistrarDocAttachment")}</p>
                                        <a href={previewFile.url} download className="tnl-btn tnl-btn-primary inline-flex h-11 min-h-11 text-sm">
                                            {t("adminMediaDownloadFile")}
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
