import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import "./utility-editorial.css";
import { BlockRenderer } from "@/components/site/Blocks";
import { Spinner } from "@/components/site/Primitives";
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
    const isId = locale === "id";
    const query = useQuery({
        queryKey: ["public", "consent-policy", revision],
        queryFn: () => apiGet<PolicyArchive>(`/public/consent-policies/${encodeURIComponent(revision)}`),
        retry: false,
        staleTime: Infinity,
    });
    return (
        <div className="utility-editorial legal-editorial" data-testid="archived-consent-policy">
            <header className="utility-masthead print:border-b-2 print:py-6">
                <div className="tnl-container space-y-4">
                    <div className="legal-metadata">
                        <span className="break-all">{revision}</span>
                    </div>
                    <h1 className="utility-title">{isId ? "Arsip kebijakan persetujuan" : "Consent policy archive"}</h1>
                    <div className="legal-masthead-actions flex flex-wrap gap-3 pt-2 print:hidden">
                        <Link to="/privacy" className="utility-button">
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isId ? "Kebijakan Privasi Terbaru" : "Current Privacy Policy"}</span>
                        </Link>
                        <Link to="/terms" className="utility-button">
                            <span>{isId ? "Ketentuan Penggunaan" : "Terms of Use"}</span>
                        </Link>
                    </div>
                </div>
            </header>

            <div className="tnl-container tnl-section space-y-8">
                {query.isPending ? <Spinner label={isId ? "Memuat kebijakan…" : "Loading policy…"} /> : null}
                {query.isError ? (
                    <div role="alert" className="legal-note legal-note-danger max-w-3xl space-y-3">
                        <p>{isId ? "Revisi kebijakan tidak tersedia. Muat ulang halaman pendaftaran untuk meninjau kebijakan terbaru." : "This policy revision is unavailable. Reload the registration page to review the current policy."}</p>
                        <button type="button" className="utility-button" onClick={() => void query.refetch()}>
                            {isId ? "Coba lagi" : "Retry"}
                        </button>
                    </div>
                ) : null}
                {query.data ? (() => {
                    const localizedNotice = query.data.payload.notice[locale] ?? query.data.payload.notice.en ?? query.data.payload.notice.id;
                    return localizedNotice ? (
                        <aside className="legal-note legal-note-accent max-w-3xl space-y-2">
                            <p className="font-semibold text-[var(--tnl-heading)]">{localizedNotice.label}</p>
                            <p className="text-sm">{localizedNotice.detail}</p>
                        </aside>
                    ) : null;
                })() : null}
                {query.data ? (
                    <div className="legal-reading space-y-12">
                        {["privacy", "terms"].map(slug => {
                            const docsBySlug = query.data.payload.fallback.documents[slug];
                            const document = docsBySlug?.[locale] ?? docsBySlug?.en ?? docsBySlug?.id;
                            const cms = legalCmsContent(query.data.payload.cms_supplements[slug], locale);
                            return document ? (
                                <section key={slug} className="space-y-6">
                                    <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">{cms.title || document.title}</h2>
                                    {cms.description ? <p>{cms.description}</p> : null}
                                    {document.sections.map(section => (
                                        <p key={section.id} className="whitespace-pre-line text-sm leading-relaxed">{section.text}</p>
                                    ))}
                                    {cms.blocks.length ? <BlockRenderer blocks={cms.blocks} /> : null}
                                </section>
                            ) : null;
                        })}
                    </div>
                ) : null}
            </div>
        </div>
    );
}
