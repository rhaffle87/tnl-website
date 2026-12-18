import { useQuery } from "@tanstack/react-query";
import { BlockRenderer } from "@/components/site/Blocks";
import { apiGet } from "@/lib/api/api";
import { useLocale } from "@/lib/i18n/i18n";
import type { PageDoc } from "@/lib/types/types";
import { legalCmsContent } from "@/lib/content/legal-policy";

interface PolicyArchive {
    revision: string;
    payload: {
        notice: Record<"en" | "id", { label: string; detail: string }>;
        fallback: { documents: Record<string, Record<"en" | "id", { title: string; sections: { id: string; text: string }[] }>> };
        cms_supplements: Record<string, Partial<Pick<PageDoc, "title" | "title_id" | "blocks">>>;
    };
}

export function ArchivedConsentPolicy({ revision }: { revision: string }) {
    const { locale } = useLocale();
    const query = useQuery({
        queryKey: ["public", "consent-policy", revision],
        queryFn: () => apiGet<PolicyArchive>(`/public/consent-policies/${encodeURIComponent(revision)}`),
        retry: false,
        staleTime: Infinity,
    });
    return <div className="utility-editorial legal-editorial" data-testid="archived-consent-policy">
        <div className="tnl-container space-y-8 py-12 sm:py-20">
            <header className="space-y-3">
                <h1 className="tnl-h2">{locale === "id" ? "Arsip kebijakan persetujuan" : "Consent policy archive"}</h1>
                <p className="break-all text-xs font-mono">{revision}</p>
            </header>
            {query.isPending ? <p role="status">{locale === "id" ? "Memuat kebijakan…" : "Loading policy…"}</p> : null}
            {query.isError ? <div role="alert" className="space-y-3">
                <p>{locale === "id" ? "Revisi kebijakan tidak tersedia. Muat ulang halaman pendaftaran untuk meninjau kebijakan terbaru." : "This policy revision is unavailable. Reload the registration page to review the current policy."}</p>
                <button type="button" className="tnl-btn tnl-btn-secondary" onClick={() => void query.refetch()}>{locale === "id" ? "Coba lagi" : "Retry"}</button>
            </div> : null}
            {query.data ? (() => {
                const localizedNotice = query.data.payload.notice[locale] ?? query.data.payload.notice.en ?? query.data.payload.notice.id;
                return localizedNotice ? <aside className="max-w-3xl space-y-2">
                    <p className="font-medium">{localizedNotice.label}</p>
                    <p className="text-sm">{localizedNotice.detail}</p>
                </aside> : null;
            })() : null}
            {query.data ? ["privacy", "terms"].map(slug => {
                const docsBySlug = query.data.payload.fallback.documents[slug];
                const document = docsBySlug?.[locale] ?? docsBySlug?.en ?? docsBySlug?.id;
                const cms = legalCmsContent(query.data.payload.cms_supplements[slug], locale);
                return document ? <section key={slug} className="max-w-3xl space-y-6">
                    <h2 className="tnl-h3">{cms.title || document.title}</h2>
                    {cms.description ? <p>{cms.description}</p> : null}
                    {document.sections.map(section => <p key={section.id} className="whitespace-pre-line text-sm leading-relaxed">{section.text}</p>)}
                    {cms.blocks.length ? <BlockRenderer blocks={cms.blocks} /> : null}
                </section> : null;
            }) : null}
        </div>
    </div>;
}
