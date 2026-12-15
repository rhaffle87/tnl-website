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
                    <div className="tnl-container signal-scroll-fade grid items-end gap-6 py-2.5 lg:grid-cols-[1.35fr_0.85fr] lg:py-3.5">
                        <div className="min-w-0">
                            <p className="activity-kicker">ROOM B-301 · {t("nav_activity")}</p>
                            <h1 data-testid="inner-hero-title">{pickProp(locale, props, "title") || t("nav_activity")}</h1>
                            <p data-testid="inner-hero-description">{pickProp(locale, props, "description") || t("events_subtitle")}</p>
                        </div>
                        <div className="activity-telemetry-panel" aria-hidden="true">
                            <div className="activity-telemetry-head">
                                <span className="inline-flex items-center gap-2 text-[var(--tnl-tan)]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                    {locale === "id" ? "RUANG B-301 AKTIF" : "ROOM B-301 ACTIVE"}
                                </span>
                                <span className="text-[color-mix(in_srgb,var(--tnl-inverse-foreground)_62%,transparent)]">ITS SURABAYA</span>
                            </div>
                            <svg
                                viewBox="0 0 320 36"
                                height="32"
                                className="mt-2.5 w-full overflow-visible"
                                fill="none"
                            >
                                <line
                                    x1="0"
                                    y1="28"
                                    x2="320"
                                    y2="28"
                                    stroke="color-mix(in srgb, var(--tnl-inverse-foreground) 14%, transparent)"
                                    strokeWidth="1"
                                />
                                <path
                                    d="M0 28 L36 28 C48 28 54 14 66 14 C78 14 84 26 98 26 L128 26 C142 26 150 6 164 6 C178 6 186 24 202 24 L232 24 C244 24 250 12 262 12 C274 12 280 28 294 28 L320 28"
                                    stroke="var(--tnl-tan)"
                                    strokeWidth="1.4"
                                    strokeLinecap="round"
                                />
                                <circle cx="66" cy="14" r="2.2" fill="var(--tnl-tan)" />
                                <circle cx="164" cy="6" r="2.5" fill="var(--tnl-inverse-foreground)" />
                                <circle cx="262" cy="12" r="2.2" fill="var(--tnl-tan)" />
                            </svg>
                            <div className="mt-2.5 grid grid-cols-3 gap-4 text-left">
                                <div>
                                    <p className="activity-telemetry-label">{locale === "id" ? "Perangkat" : "Instruments"}</p>
                                    <p className="activity-telemetry-value">67</p>
                                </div>
                                <div>
                                    <p className="activity-telemetry-label">{locale === "id" ? "Klaster" : "Clusters"}</p>
                                    <p className="activity-telemetry-value">3</p>
                                </div>
                                <div>
                                    <p className="activity-telemetry-label">{locale === "id" ? "Praktikum" : "Modules"}</p>
                                    <p className="activity-telemetry-value">5</p>
                                </div>
                            </div>
                            <p className="activity-telemetry-foot">
                                5G SDR · USRP B210/X300 · DWDM · SDN/P4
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
