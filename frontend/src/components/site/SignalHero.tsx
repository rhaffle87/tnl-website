import { Fragment, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { pick, pickProp, useLocale } from "@/lib/i18n/i18n";
import "./signal-editorial.css";

const text = (props: Record<string, unknown>, key: string, fallback = "") => typeof props[key] === "string" ? props[key] as string : fallback;

/* Fallback motif for a hero without a photo: one amplitude-modulated carrier travelling a link of eight
 * relay points. It is drawn from a formula, not from data, and is labelled as an illustration below. */
const VIEW_W = 1200;
const VIEW_H = 160;
const BASE_Y = VIEW_H / 2;
const waveY = (x: number) => BASE_Y + (5 + 34 * Math.sin(x / 205 + 0.5) ** 2) * Math.sin(x / 7.2);
const WAVE_PATH = Array.from({ length: VIEW_W / 2 + 1 }, (_, i) => `${i ? "L" : "M"}${i * 2} ${waveY(i * 2).toFixed(1)}`).join("");
const RELAY_X = Array.from({ length: 8 }, (_, i) => 80 + i * 148);

/** One word per mask: each rises out of its own clipped box (see .signal-word). Spaces stay real text
 * nodes, so the heading is still read, copied and announced as ordinary words. */
function Words({ value, from }: { value: string; from: number }) {
    return (
        <>
            {value.split(/\s+/).filter(Boolean).map((word, i) => (
                <Fragment key={i}>
                    {i > 0 && " "}
                    <span className="signal-word"><span style={{ "--word-index": from + i } as CSSProperties}>{word}</span></span>
                </Fragment>
            ))}
        </>
    );
}

function Headline({ segments }: { segments: { value: string; accent?: boolean }[] }) {
    const clean = segments.filter((segment) => segment.value.trim());
    const entries = clean.reduce<{ segment: { value: string; accent?: boolean }; from: number }[]>((acc, segment) => {
        const prev = acc[acc.length - 1];
        const from = prev ? prev.from + prev.segment.value.trim().split(/\s+/).length : 0;
        return [...acc, { segment, from }];
    }, []);
    return (
        <>
            {entries.map(({ segment, from }, index) => {
                const words = <Words value={segment.value} from={from} />;
                return <Fragment key={index}>{index > 0 && " "}{segment.accent ? <em>{words}</em> : words}</Fragment>;
            })}
        </>
    );
}

export function SignalHero({ props }: { props: Record<string, unknown> }) {
    const { locale, t } = useLocale();
    const image = text(props, "image_url");
    const caption = pickProp(locale, props, "image_caption");
    const before = pickProp(locale, props, "title_before");
    const accent = pickProp(locale, props, "title_accent");
    const after = pickProp(locale, props, "title_after");
    const segments = before || accent || after
        ? [{ value: before }, { value: accent, accent: true }, { value: after }]
        : [{ value: pickProp(locale, props, "title") }];
    const secondaryLabel = pickProp(locale, props, "secondary_label");
    const secondaryUrl = text(props, "secondary_url", "/contact");
    const showSecondary = Boolean(secondaryLabel) && !(
        /^(?:join\s+us|gabung(?:\s+bersama\s+kami)?)$/i.test(secondaryLabel.trim()) &&
        secondaryUrl === "/activity?tab=events"
    );
    return (
        <section className="signal-hero" data-testid="block-hero">
            <div className="tnl-container signal-hero-layout">
                <div className="signal-hero-copy">
                    {text(props, "badge") ? <p className="tnl-eyebrow signal-kicker" data-testid="hero-badge"><span aria-hidden="true" />{pickProp(locale, props, "badge")}</p> : <span aria-hidden="true" />}
                    <h1 className="tnl-hero-title" data-testid="hero-title"><Headline segments={segments} /></h1>
                    <div className="signal-hero-foot">
                        <p className="signal-hero-intro" data-testid="hero-intro">{pickProp(locale, props, "intro")}</p>
                        <div className="signal-hero-actions items-center">
                            <Link to={text(props, "primary_url", "/activity")} viewTransition className="tnl-btn inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--tnl-inverse-foreground)] px-6 py-2.5 text-sm font-semibold text-[var(--gsm-obsidian)] transition-opacity hover:opacity-90" data-testid="hero-primary-cta-button">{pickProp(locale, props, "primary_label") || t("see_all")}<ArrowRight aria-hidden="true" className="signal-cta-arrow h-4 w-4" /></Link>
                            {showSecondary ? (
                                <Link to={secondaryUrl} viewTransition className="inline-flex min-h-[44px] items-center px-2 py-2 text-xs font-medium tracking-wide text-[var(--tnl-inverse-muted)] opacity-75 transition-opacity hover:opacity-100 hover:underline underline-offset-4" data-testid="hero-secondary-cta-button">{secondaryLabel}</Link>
                            ) : null}
                        </div>
                    </div>
                </div>
                <figure className="signal-hero-figure" data-testid="hero-emblem-container">
                    {image ? <>
                        <div className="signal-hero-frame">
                            <div className="signal-hero-parallax">
                                <img className="signal-hero-photo" src={image} alt={props.decorative === true ? "" : pick(locale, text(props, "image_alt"), text(props, "image_alt_id"))} fetchPriority="high" width="1600" height="686" />
                            </div>
                        </div>
                        {caption && <figcaption>{caption}</figcaption>}
                    </> : <>
                        <div className="signal-network" data-testid="hero-network-illustration" aria-hidden="true">
                            <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} fill="none">
                                <path className="signal-network-links" d={`M0 ${BASE_Y}H${VIEW_W}`} pathLength="1" />
                                <path className="signal-network-wave" d={WAVE_PATH} pathLength="1" strokeLinejoin="round" />
                                <path className="signal-network-pulse" d={WAVE_PATH} pathLength="1" strokeLinecap="round" />
                                <g>
                                    {RELAY_X.map((cx) => (
                                        <g key={cx} className="signal-network-node" style={{ "--node-delay": `${Math.round(1150 + (1700 * cx) / VIEW_W)}ms` } as CSSProperties}>
                                            <circle className="signal-network-halo" cx={cx} cy={BASE_Y} r="11" />
                                            <circle cx={cx} cy={BASE_Y} r="3.5" fill="currentColor" />
                                        </g>
                                    ))}
                                </g>
                            </svg>
                        </div>
                        <figcaption>{locale === "id" ? "Ilustrasi jaringan · bukan telemetri langsung" : "Network illustration · not live telemetry"}</figcaption>
                    </>}
                </figure>
            </div>
        </section>
    );
}
