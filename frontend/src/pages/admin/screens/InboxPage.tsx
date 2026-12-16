import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { apiGet, apiPatch, apiPost } from "@/lib/api/api";
import { useAdminLocale, useAdminT } from "@/lib/i18n/admin-i18n";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminStatusBadge, adminError } from "@/pages/admin/AdminUI";
import { useMe } from "@/lib/api/hooks";
import { Spinner } from "@/components/site/Primitives";
import { MailOutbox } from "@/components/admin/MailOutbox";
import type { ContactMessage } from "@/lib/types/types";

export function InboxPage() {
    const { locale } = useAdminLocale();
    const loc = locale === "id" ? "id-ID" : "en-GB";
    const t = useAdminT();
    const qc = useQueryClient();
    const { data: me } = useMe();
    const canReadOutbox = !me?.role || me.role === "super_admin";
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin", "messages"],
        queryFn: () => apiGet<{ items: (ContactMessage & { reply_delivery?: string })[]; counts: Record<string, number> }>("/admin/messages"),
        retry: false,
    });
    const [replyTo, setReplyTo] = useState<string | null>(null);
    const [replyBody, setReplyBody] = useState("");

    const refresh = () => {
        void qc.invalidateQueries({ queryKey: ["admin", "messages"] });
        void qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    };

    const triageAll = useMutation({
        mutationFn: () => apiPost<{ triaged: number; examined: number }>("/admin/messages/triage-all"),
        onSuccess: (res) => {
            refresh();
            toast.success(
                t("adminInboxSortedToast")
                    .replace("{triaged}", String(res.triaged))
                    .replace("{examined}", String(res.examined)),
            );
        },
        onError: (err) => toast.error(adminError(err, t("adminInboxSortError"))),
    });

    const reply = useMutation({
        mutationFn: (id: string) => apiPatch<ContactMessage>(`/admin/messages/${id}`, { reply_body: replyBody }),
        onSuccess: () => {
            refresh();
            setReplyTo(null);
            setReplyBody("");
            toast.success(t("adminOutboxQueued"));
        },
        onError: (err) => toast.error(adminError(err, t("adminInboxReplyError"))),
    });

    const archive = useMutation({
        mutationFn: (id: string) => apiPatch<ContactMessage>(`/admin/messages/${id}`, { status: "archived" }),
        onSuccess: () => {
            refresh();
            toast.success(t("adminInboxArchivedToast"));
        },
        onError: (err) => toast.error(adminError(err, t("adminActionFailed"))),
    });

    const items = data?.items ?? [];

    return (
        <div className="space-y-4" data-testid="inbox-page">
            <AdminPageHeader
                title={t("adminInboxTitle")}
                description={t("adminInboxDescription")}
                actions={
                    <button type="button" onClick={() => triageAll.mutate()} className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" disabled={triageAll.isPending} data-testid="inbox-triage-button">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        {t(triageAll.isPending ? "adminInboxSorting" : "adminInboxSort")}
                    </button>
                }
                testId="inbox-header"
            />
            {isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : isError ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminActionFailed"))}
                    onRetry={() => void refetch()}
                />
            ) : items.length === 0 ? (
                <AdminCard>
                    <p className="text-sm text-[var(--tnl-body)]" data-testid="inbox-empty">{t("adminInboxEmpty")}</p>
                </AdminCard>
            ) : (
                <div className="space-y-4">
                    {items.map((msg) => (
                        <AdminCard key={msg.id}>
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0 flex-[1_1_16rem]">
                                    <h2 className="break-words text-balance text-base font-semibold" data-testid={`message-subject-${msg.id}`}>{msg.subject}</h2>
                                    <p className="mt-0.5 break-words text-xs text-[var(--tnl-muted)]">
                                        {msg.name} · {msg.email} · {new Date(msg.created_at).toLocaleString(loc)}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {msg.triage?.ai_ok ? (
                                        <>
                                            <AdminStatusBadge variant="neutral" testId={`message-category-${msg.id}`}>{msg.triage.category}</AdminStatusBadge>
                                            <AdminStatusBadge variant="neutral">{msg.triage.urgency_label}</AdminStatusBadge>
                                            {(msg.triage.spam_probability ?? 0) > 0.7 ? (
                                                <AdminStatusBadge variant="error">{t("adminInboxLikelySpam")}</AdminStatusBadge>
                                            ) : null}
                                        </>
                                    ) : null}
                                    <AdminStatusBadge variant="neutral" className="font-medium capitalize">{msg.status}</AdminStatusBadge>
                                </div>
                            </div>
                            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--tnl-body)]">{msg.body}</p>
                            {msg.reply_delivery ? <p className="mt-2 text-xs" role="status">{t("adminOutbox")}: {msg.reply_delivery}</p> : null}
                            <div className="mt-4 flex flex-wrap gap-2">
                                <button type="button" onClick={() => { setReplyBody(""); setReplyTo(replyTo === msg.id ? null : msg.id); }} className="tnl-btn tnl-btn-outline h-11 min-h-11 px-3 text-sm" data-testid={`message-reply-${msg.id}`}>
                                    {t("adminInboxReplyByEmail")}
                                </button>
                                <button
                                    type="button"
                                    disabled={archive.isPending && archive.variables === msg.id}
                                    onClick={() => archive.mutate(msg.id)}
                                    className="tnl-btn tnl-btn-outline h-11 min-h-11 px-3 text-sm"
                                    data-testid={`message-archive-${msg.id}`}
                                >
                                    {t("adminInboxArchive")}
                                </button>
                            </div>
                            {replyTo === msg.id ? (
                                <div className="mt-3">
                                    <textarea className="tnl-field" rows={4} value={replyBody} onChange={(e) => setReplyBody(e.target.value)} aria-label={t("adminInboxReplyLabel")} data-testid={`message-reply-body-${msg.id}`} />
                                    <button type="button" onClick={() => reply.mutate(msg.id)} className="tnl-btn tnl-btn-primary mt-2 h-11 min-h-11 text-sm" disabled={!replyBody.trim() || reply.isPending} data-testid={`message-send-${msg.id}`}>
                                        {t("adminInboxSendReply")}
                                    </button>
                                </div>
                            ) : null}
                        </AdminCard>
                    ))}
                </div>
            )}
            {canReadOutbox ? <MailOutbox /> : null}
        </div>
    );
}
