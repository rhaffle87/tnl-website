// The CMS activity_tabs marker places the selected public collection in authored order.
import { usePage } from "@/lib/api/hooks";
import { ApiError } from "@/lib/api/api";
import { Spinner } from "@/components/site/Primitives";
import { useLocale } from "@/lib/i18n/i18n";
import { BlockRenderer } from "@/components/site/Blocks";
import { ActivityCollection } from "@/components/site/ActivityCollection";
import { PublicRequestError } from "@/components/site/PublicRequestError";
import type { Block } from "@/lib/types/types";
import "./activity-editorial.css";

export { EventCard } from "@/components/site/ActivityCollection";

export function ActivityContent({ blocks }: { blocks?: Block[] }) {
    const { t } = useLocale();
    return <div className="activity-editorial" data-testid="activity-page">
        {blocks ? <BlockRenderer blocks={blocks} renderers={{ activity_tabs: () => <ActivityCollection /> }} /> : <>
            <header className="activity-masthead">
                <div className="tnl-container">
                    <p className="activity-kicker">TNL / {t("nav_activity")}</p>
                    <h1>{t("nav_activity")}</h1>
                    <p>{t("events_subtitle")}</p>
                </div>
            </header>
            <ActivityCollection />
        </>}
    </div>;
}

export default function ActivityPage() {
    const query = usePage("activity");
    const { locale, t } = useLocale();
    if (query.isLoading && !query.data) return <div className="tnl-container tnl-section"><Spinner label={t("loading")} /></div>;
    const unavailable = query.isError && !query.data && !(query.error instanceof ApiError && query.error.status === 404);
    return <>
        {query.isError ? <div className="tnl-container mt-4"><PublicRequestError locale={locale} onRetry={() => void query.refetch()} retrying={query.isFetching} stale={Boolean(query.data)} testId="activity-cms-error" /></div> : null}
        {!unavailable ? <ActivityContent blocks={query.data?.blocks} /> : null}
    </>;
}
