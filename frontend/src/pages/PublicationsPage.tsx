// A dedicated route and CMS preview share this authored composition.
import { usePage } from "@/lib/api/hooks";
import { ApiError } from "@/lib/api/api";
import { Spinner } from "@/components/site/Primitives";
import { BlockRenderer } from "@/components/site/Blocks";
import { PublicationsCatalogue } from "@/components/site/PublicationsCatalogue";
import { PublicRequestError } from "@/components/site/PublicRequestError";
import { useLocale } from "@/lib/i18n/i18n";
import type { Block } from "@/lib/types/types";
import "./editorial-content.css";

export function PublicationsContent({ blocks }: { blocks?: Block[] }) {
    return <div className="editorial-content editorial-publications" data-testid="publications-page">
        {blocks ? <BlockRenderer blocks={blocks} renderers={{ publication_list: () => <PublicationsCatalogue /> }} /> : <PublicationsCatalogue headingAs="h1" />}
    </div>;
}

export default function PublicationsPage() {
    const query = usePage("publications");
    const { locale, t } = useLocale();
    if (query.isLoading && !query.data) return <div className="tnl-container tnl-section"><Spinner label={t("loading")} /></div>;
    const unavailable = query.isError && !query.data && !(query.error instanceof ApiError && query.error.status === 404);
    return <>
        {query.isError ? <div className="tnl-container pt-4"><PublicRequestError locale={locale} onRetry={() => void query.refetch()} retrying={query.isFetching} stale={Boolean(query.data)} testId="publications-cms-error" /></div> : null}
        {!unavailable ? <PublicationsContent blocks={query.data?.blocks} /> : null}
    </>;
}
