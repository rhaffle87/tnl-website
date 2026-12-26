import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost } from "@/lib/api/api";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { apiHref } from "@/lib/utils/utils";
import { AdminActionMenu } from "@/components/admin/AdminActions";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminSelect, AdminStatusBadge, AdminSwitch, adminError } from "@/pages/admin/AdminUI";
import { Spinner } from "@/components/site/Primitives";
import type { ApiKeyRecord } from "@/lib/types/types";

export function ApiKeysPage() {
    const t = useAdminT();
    const qc = useQueryClient();
    const [status, setStatus] = useState("");
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin", "api-keys", status],
        queryFn: () => apiGet<{ items: ApiKeyRecord[]; counts: { active: number; revoked: number } }>(`/admin/api-keys${status ? `?status=${status}` : ""}`),
        retry: false,
    });
    const [name, setName] = useState("");
    const [write, setWrite] = useState(false);
    const [fresh, setFresh] = useState<string | null>(null);

    const create = useMutation({
        mutationFn: () => apiPost<ApiKeyRecord>("/admin/api-keys", { name, scopes: write ? ["read", "write"] : ["read"] }),
        onSuccess: (res) => {
            setFresh(res.key ?? null);
            setName("");
            void qc.invalidateQueries({ queryKey: ["admin", "api-keys"] });
            toast.success(t("adminApiKeysCreatedToast"));
        },
        onError: (err) => toast.error(adminError(err, t("adminApiKeysCreateError"))),
    });

    const revoke = useMutation({
        mutationFn: (id: string) => apiDelete<{ ok: boolean }>(`/admin/api-keys/${id}`),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: ["admin", "api-keys"] });
            toast.success(t("adminApiKeysRevokedToast"));
        },
        onError: (err) => toast.error(adminError(err, t("adminApiKeysRevokeError"))),
    });

    const purge = useMutation({
        mutationFn: (id: string) => apiDelete<{ ok: boolean }>(`/admin/api-keys/${id}/purge`),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: ["admin", "api-keys"] });
            toast.success(t("adminApiKeysPurgedToast"));
        },
        onError: (err) => toast.error(adminError(err, t("adminApiKeysPurgeError"))),
    });

    const keys = data?.items ?? [];

    return (
        <div className="space-y-4" data-testid="api-keys-page">
            <AdminPageHeader
                title={t("adminApiKeysTitle")}
                description={t("adminApiKeysDescription")}
                actions={
                    <a href={apiHref("/v1-docs/openapi")} target="_blank" rel="noopener noreferrer" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" data-testid="api-docs-link">
                        {t("adminApiKeysDocs")}
                    </a>
                }
                testId="api-keys-header"
            />

            <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="api-key-status-filter" className="text-xs font-bold uppercase tracking-wider text-[var(--tnl-tan-text)]">{t("adminStatus")}</label>
                <AdminSelect
                    id="api-key-status-filter"
                    data-testid="api-key-status-filter"
                    className="h-11 min-h-11 w-auto min-w-[160px]"
                    wrapperClassName="w-auto min-w-[160px]"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                >
                    <option value="">{t("adminApiKeysAll")} ({data?.counts ? data.counts.active + data.counts.revoked : "—"})</option>
                    <option value="active">{t("adminApiKeysActive")} ({data?.counts?.active ?? "—"})</option>
                    <option value="revoked">{t("adminApiKeysRevoked")} ({data?.counts?.revoked ?? "—"})</option>
                </AdminSelect>
            </div>

            <AdminCard>
                <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto]">
                    <input className="tnl-field" placeholder={t("adminApiKeysNamePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} aria-label={t("adminApiKeysNameAria")} data-testid="api-key-name-input" />
                    <AdminSwitch
                        className="items-center"
                        label={t("adminApiKeysAllowWrite")}
                        checked={write}
                        onCheckedChange={setWrite}
                        testId="api-key-write-checkbox"
                    />
                    <button type="button" onClick={() => create.mutate()} className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm" disabled={!name.trim() || create.isPending} data-testid="api-key-create-button">
                        {t("adminApiKeysCreate")}
                    </button>
                </div>
                {fresh ? (
                    <div className="mt-4 rounded-lg border px-4 py-3" style={{ borderColor: "var(--tnl-green)" }} data-testid="api-key-fresh">
                        <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>{t("adminApiKeysCopyNow")}</p>
                        <code className="mt-1 block break-all text-sm">{fresh}</code>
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
            ) : keys.length === 0 ? (
                <AdminCard>
                    <p className="text-sm text-[var(--tnl-body)]" data-testid="api-keys-empty">
                        {status === "active" ? t("adminApiKeysEmptyActive") : status === "revoked" ? t("adminApiKeysEmptyRevoked") : t("adminApiKeysEmptyAll")}
                    </p>
                </AdminCard>
            ) : (
                <AdminCard>
                    <div className="cms-content-table-region overflow-x-auto" role="region" tabIndex={0} aria-label={t("adminApiKeysTitle")}>
                    <table className="cms-content-table w-full min-w-[40rem] text-sm" data-sticky-actions="" data-testid="api-keys-table">
                        <thead>
                            <tr className="text-left text-[var(--tnl-tan-text)]">
                                <th scope="col" className="pr-4 font-semibold">{t("adminApiKeysColName")}</th>
                                <th scope="col" className="pr-4 font-semibold">{t("adminApiKeysColAllows")}</th>
                                <th scope="col" className="pr-4 text-right font-semibold tabular-nums">{t("adminApiKeysColCalls")}</th>
                                <th scope="col" className="pr-4 font-semibold">{t("adminStatus")}</th>
                                <th scope="col" className="text-center font-semibold">{t("adminApiKeysColActions")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {keys.map((key) => (
                                <tr key={key.id} data-testid={`api-key-row-${key.id}`}>
                                    <td className="pr-4">
                                        <span className="font-medium">{key.name}</span>
                                        <span className="block text-xs font-mono" style={{ color: "var(--tnl-tan-text)" }}>{key.prefix}…</span>
                                    </td>
                                    <td className="pr-4">{key.scopes.join(", ")}</td>
                                    <td className="pr-4 text-right tabular-nums">{key.calls}</td>
                                    <td className="pr-4">
                                        <AdminStatusBadge
                                            variant={key.active ? "published" : "neutral"}
                                            testId={`api-key-status-${key.id}`}
                                        >
                                            {t(key.active ? "adminApiKeysStatusActive" : "adminApiKeysStatusRevoked")}
                                        </AdminStatusBadge>
                                    </td>
                                    <td className="text-center">
                                        <div className="flex items-center justify-center">
                                            <AdminActionMenu
                                            label={t("adminRowActions").replace("{name}", key.name)}
                                            testId={`api-key-actions-${key.id}`}
                                            iconOnly
                                            items={[key.active ? {
                                                id: `api-key-revoke-${key.id}`,
                                                label: t("adminApiKeysRevoke"),
                                                testId: `api-key-revoke-${key.id}`,
                                                danger: true,
                                                confirm: { confirmLabel: t("adminApiKeysRevokeConfirm"), question: t("adminApiKeysRevokeQuestion") },
                                                onSelect: () => revoke.mutateAsync(key.id),
                                            } : {
                                                id: `api-key-purge-${key.id}`,
                                                label: t("adminDelete"),
                                                testId: `api-key-purge-${key.id}`,
                                                danger: true,
                                                confirm: { confirmLabel: t("adminApiKeysPurgeConfirm"), question: t("adminApiKeysPurgeQuestion") },
                                                onSelect: () => purge.mutateAsync(key.id),
                                            }]}
                                            />
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>
                </AdminCard>
            )}
        </div>
    );
}
