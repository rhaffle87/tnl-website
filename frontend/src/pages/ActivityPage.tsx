// The CMS activity_tabs marker places the selected public collection in authored order.
import { usePage } from "@/lib/api/hooks";
import { ApiError } from "@/lib/api/api";
import { Spinner } from "@/components/site/Primitives";
import { pickProp, useLocale } from "@/lib/i18n/i18n";
import { BlockRenderer } from "@/components/site/Blocks";
import { ActivityCollection } from "@/components/site/ActivityCollection";
import { PublicRequestError } from "@/components/site/PublicRequestError";
import type { Block } from "@/lib/types/types";
import "./activity-editorial.css";

export { EventCard } from "@/components/site/ActivityCollection";

export function ActivityContent({ blocks }: { blocks?: Block[] }) {
    const { locale, t } = useLocale();
    return <div className="activity-editorial" data-testid="activity-page">
        {blocks ? <BlockRenderer blocks={blocks} renderers={{
            inner_hero: (props) => (
                <section className="activity-masthead activity-obsidian-masthead" data-testid="block-inner-hero">
                    <div className="tnl-container signal-scroll-fade grid items-end gap-6 py-5 lg:grid-cols-[1.35fr_0.85fr] lg:py-6">
                        <div className="min-w-0">
                            <p className="activity-kicker">ROOM B-301 · {t("nav_activity")}</p>
                            <h1 data-testid="inner-hero-title">{pickProp(locale, props, "title") || t("nav_activity")}</h1>
                            <p data-testid="inner-hero-description">{pickProp(locale, props, "description") || t("events_subtitle")}</p>
                        </div>
                        <div className="activity-telemetry-panel" aria-hidden="true">
                            <div className="flex items-center justify-between border-b border-white/10 pb-2.5 text-xs">
                                <span className="inline-flex items-center gap-2 font-mono font-semibold uppercase tracking-[0.12em] text-[var(--tnl-tan)]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                    {locale === "id" ? "RUANG B-301 AKTIF" : "ROOM B-301 ACTIVE"}
                                </span>
                                <span className="font-mono text-white/60">ITS SURABAYA</span>
                            </div>
                            <div className="mt-3 grid grid-cols-3 gap-3 text-left">
                                <div>
                                    <p className="font-mono text-[11px] uppercase tracking-wider text-white/55">{locale === "id" ? "Perangkat" : "Instruments"}</p>
                                    <p className="mt-0.5 text-lg font-medium tabular-nums text-[var(--tnl-inverse-foreground)]">67</p>
                                </div>
                                <div>
                                    <p className="font-mono text-[11px] uppercase tracking-wider text-white/55">{locale === "id" ? "Klaster" : "Clusters"}</p>
                                    <p className="mt-0.5 text-lg font-medium tabular-nums text-[var(--tnl-inverse-foreground)]">3</p>
                                </div>
                                <div>
                                    <p className="font-mono text-[11px] uppercase tracking-wider text-white/55">{locale === "id" ? "Praktikum" : "Modules"}</p>
                                    <p className="mt-0.5 text-lg font-medium tabular-nums text-[var(--tnl-inverse-foreground)]">5</p>
                                </div>
                            </div>
                            <p className="mt-3 border-t border-white/10 pt-2.5 font-mono text-[11px] tracking-[0.08em] text-white/65">
                                5G &amp; SDR · USRP B210 / X300 · OPTICAL DWDM · SDN &amp; P4
                            </p>
                        </div>
                    </div>
                </section>
            ),
            activity_tabs: () => <ActivityCollection />,
        }} /> : <>
            <header className="tnl-container activity-masthead">
                <p className="activity-kicker">TNL / {t("nav_activity")}</p>
                <h1>{t("nav_activity")}</h1>
                <p>{t("events_subtitle")}</p>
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
