// Dedicated CMS editor view — WordPress/Payload style two-column form.
//
// Left column  : grouped content cards (Basic Details, Bilingual Content with an
//                EN/ID tab switcher, rich text, tags, links, repeaters, galleries).
// Right column : sticky inspector (Publishing & Visibility, Featured Media,
//                Classification, Private / Internal fields).
//
// All API calls (paths, verbs, payloads) mirror the old inline editor exactly —
// this file is UI/routing only.

import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Eye, History, Monitor, Save, Smartphone } from "lucide-react";
import { apiGet, apiPost, apiPatch } from "@/lib/api/api";
import { useMe } from "@/lib/api/hooks";
import { canAccessScope, canSeePrivateMemberFields } from "@/lib/auth/rbac";
import { AdminCard, AdminErrorBanner, AdminSelect, AdminStatusBadge, AdminSwitch, ConfirmButton, IssueList, StatusPill, adminError, issuesFromError } from "@/pages/admin/AdminUI";
import { AdminActionMenu } from "@/components/admin/AdminActions";
import { Spinner } from "@/components/site/Primitives";
import { InlineMediaField, MultiMediaField } from "@/components/admin/media";
import { useAdminLocale, useAdminT } from "@/lib/i18n/admin-i18n";
import { RichTextField } from "@/components/admin/editor";
import { TagChipsField, KeyValueMapEditor, ObjectListRepeater, FormFieldsBuilder } from "@/components/admin/repeaters";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ArticlePortalPreview, postForPreview } from "@/components/admin/ArticlePortalPreview";
import { EventPortalPreview, eventForPreview, type PreviewDevice } from "@/components/admin/EventPortalPreview";
import {
    RESOURCE_SPECS,
    emptyDraft,
    toForm,
    toPayload,
    type FieldSpec,
    type ResourceSpec,
    type Row,
} from "@/pages/admin/ContentManager";
import type { FormField, Member, QualityIssue } from "@/lib/types/types";

/* ------------------------------------------------------------------ helpers */

type SetField = (key: string, value: unknown) => void;
type SaveAction = "save" | "publish" | "unpublish";

interface Ctx {
    resource: string;
    itemId: string | null;
    members: Member[];
    t: ReturnType<typeof useAdminT>;
}

interface FieldGroup {
    primary: FieldSpec;
    secondary?: FieldSpec;
}

// Types whose input renders its own label (so the wrapper skips the outer <label>).
const SELF_LABELLED = new Set(["media", "media_list", "key_value", "repeater", "form_fields", "tags"]);

function stripLang(label: string): string {
    return label.replace(/\s*\((?:English|Bahasa Indonesia)\)\s*$/i, "").trim();
}

function hasContent(value: unknown): boolean {
    if (value === null || value === undefined) return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "string") return value.trim().length > 0;
    if (typeof value === "object") return Object.keys(value as object).length > 0;
    return Boolean(value);
}

// Pair every "key" field with its "key_id" Bahasa-Indonesia sibling.
function buildGroups(spec: ResourceSpec): FieldGroup[] {
    const byKey = new Map(spec.fields.map((f) => [f.key, f]));
    const groups: FieldGroup[] = [];
    const consumed = new Set<string>();
    for (const field of spec.fields) {
        if (consumed.has(field.key)) continue;
        if (field.key.endsWith("_id")) {
            groups.push({ primary: field });
            consumed.add(field.key);
            continue;
        }
        const sibling = byKey.get(`${field.key}_id`);
        if (sibling) {
            groups.push({ primary: field, secondary: sibling });
            consumed.add(field.key);
            consumed.add(sibling.key);
        } else {
            groups.push({ primary: field });
            consumed.add(field.key);
        }
    }
    return groups;
}

type Bucket =
    | "basic"
    | "bilingual"
    | "richtext"
    | "tags"
    | "links"
    | "repeater"
    | "followup"
    | "galleries"
    | "publish"
    | "media"
    | "classification"
    | "private";

function bucketOf(group: FieldGroup, spec: ResourceSpec): Bucket {
    const field = group.primary;
    if (field.key.startsWith("announcement_")) return "followup";
    if (group.secondary) return "bilingual";
    if (/private|internal/i.test(field.label)) return "private";
    switch (field.type) {
        case "media":
            return "media";
        case "media_list":
            return "galleries";
        case "tags":
            return "tags";
        case "key_value":
            return "links";
        case "repeater":
        case "form_fields":
        case "member_multiselect":
            return "repeater";
        case "html":
            return "richtext";
        case "checkbox":
            return field.key === spec.publishField ? "publish" : field.key.startsWith("show_") ? "publish" : "classification";
        case "select":
            return field.key === spec.publishField ? "publish" : "classification";
        case "number":
            return field.key === "order" ? "publish" : "classification";
        default:
            return "basic";
    }
}

function bucketize(groups: FieldGroup[], spec: ResourceSpec): Record<Bucket, FieldGroup[]> {
    const out: Record<Bucket, FieldGroup[]> = {
        basic: [],
        bilingual: [],
        richtext: [],
        tags: [],
        links: [],
        repeater: [],
        followup: [],
        galleries: [],
        publish: [],
        media: [],
        classification: [],
        private: [],
    };
    for (const group of groups) out[bucketOf(group, spec)].push(group);
    return out;
}

const EMPTY_BUCKETS: Record<Bucket, FieldGroup[]> = {
    basic: [], bilingual: [], richtext: [], tags: [], links: [], repeater: [], followup: [],
    galleries: [], publish: [], media: [], classification: [], private: [],
};

/* --------------------------------------------------------------- primitives */

function SectionCard({
    title,
    description,
    children,
    testId,
}: {
    title: string;
    description?: string;
    children: ReactNode;
    testId?: string;
}) {
    return (
        <AdminCard testId={testId}>
            <header className="mb-4 border-b pb-3" style={{ borderColor: "var(--tnl-border)" }}>
                <h2 className="text-balance text-base font-semibold text-[var(--tnl-heading)]">{title}</h2>
                {description ? <p className="mt-1 text-pretty text-xs leading-5 text-[var(--tnl-muted)]">{description}</p> : null}
            </header>
            <div className="space-y-4">{children}</div>
        </AdminCard>
    );
}

/* ------------------------------------------------------------- field render */

function renderControl(field: FieldSpec, form: Record<string, unknown>, setField: SetField, ctx: Ctx): ReactNode {
    const id = `field-${field.key}`;
    const value = form[field.key];
    const testId = `content-field-${field.key}`;

    switch (field.type) {
        case "html":
            return (
                <RichTextField
                    id={id}
                    value={String(value ?? "")}
                    onChange={(html) => setField(field.key, html)}
                    placeholder={field.placeholder}
                    defaultFolder={ctx.resource}
                    attachedTo={{ resource: ctx.resource, item_id: ctx.itemId }}
                    testId={testId}
                />
            );

        case "textarea":
            return (
                <textarea
                    id={id}
                    className="tnl-field font-sans text-sm"
                    rows={5}
                    value={String(value ?? "")}
                    onChange={(e) => setField(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    data-testid={testId}
                />
            );

        case "json":
            return (
                <textarea
                    id={id}
                    className="tnl-field font-mono text-sm"
                    rows={6}
                    value={String(value ?? "")}
                    onChange={(e) => setField(field.key, e.target.value)}
                    data-testid={testId}
                />
            );

        case "tags":
            return (
                <TagChipsField
                    label={field.label}
                    value={value as string[]}
                    onChange={(tags) => setField(field.key, tags)}
                    help={field.help}
                    testId={testId}
                />
            );

        case "key_value":
            return (
                <KeyValueMapEditor
                    label={field.label}
                    value={value as Record<string, string>}
                    onChange={(val) => setField(field.key, val)}
                    presetKeys={field.presetKeys}
                    help={field.help}
                    testId={testId}
                />
            );

        case "repeater":
            return (
                <ObjectListRepeater
                    label={field.label}
                    value={value as Array<Record<string, unknown>>}
                    onChange={(items) => setField(field.key, items)}
                    fields={field.repeaterFields || []}
                    itemTitleField={field.itemTitleField}
                    itemSubtitleField={field.itemSubtitleField}
                    help={field.help}
                    emptyMessage={field.emptyMessage}
                    addButtonLabel={field.addButtonLabel}
                    defaultFolder={field.folder || ctx.resource}
                    testId={testId}
                />
            );

        case "form_fields":
            return (
                <FormFieldsBuilder
                    label={field.label}
                    value={value as FormField[]}
                    onChange={(fields) => setField(field.key, fields)}
                    help={field.help}
                    testId={testId}
                />
            );

        case "select":
            // House select: h-9, pinned chevron — never the 46px browser arrow
            // that `tnl-field` leaves behind in the editor's dense columns.
            return (
                <AdminSelect
                    id={id}
                    className="font-sans text-sm"
                    value={String(value ?? "")}
                    onChange={(e) => setField(field.key, e.target.value)}
                    data-testid={testId}
                >
                    {field.options?.map((opt) => (
                        <option key={opt} value={opt}>
                            {opt}
                        </option>
                    ))}
                </AdminSelect>
            );

        case "checkbox":
            // Shared design-system switch: no raw "Yes"/"No" pill, no native checkbox.
            return (
                <AdminSwitch
                    label={field.label}
                    checked={Boolean(value)}
                    onCheckedChange={(next) => setField(field.key, next)}
                    testId={testId}
                    labelHidden
                />
            );

        case "member_multiselect": {
            const selectedIds = Array.isArray(value) ? (value as string[]) : [];
            return (
                <div id={id} className="rounded-lg border p-3" style={{ borderColor: "var(--tnl-border)" }} data-testid={testId}>
                    <p className="mb-2 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                        {ctx.t("adminEditorMemberMultiselectHelp")}
                    </p>
                    <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                        {ctx.members.map((m) => {
                            const checked = selectedIds.includes(m.id);
                            return (
                                <label key={m.id} className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-1 text-xs hover:bg-[var(--tnl-surface)]">
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) => {
                                            const next = e.target.checked ? [...selectedIds, m.id] : selectedIds.filter((x) => x !== m.id);
                                            setField(field.key, next);
                                        }}
                                        className="h-3.5 w-3.5 rounded"
                                    />
                                    <span className="font-medium">{m.name}</span>
                                    <span className="rounded bg-[var(--tnl-surface-2)] px-1.5 py-0.5 text-xs text-[var(--tnl-link)]">
                                        {m.role}
                                        {m.division ? ` · ${m.division}` : ""}
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                </div>
            );
        }

        case "media":
            return (
                <InlineMediaField
                    label={field.label}
                    value={String(value ?? "")}
                    onChange={(url) => setField(field.key, url)}
                    defaultFolder={field.folder || ctx.resource}
                    attachedTo={{ resource: ctx.resource, item_id: ctx.itemId }}
                    aspect={field.aspect || "video"}
                    accept={field.accept || "image"}
                    help={field.help}
                    testId={testId}
                />
            );

        case "media_list":
            return (
                <MultiMediaField
                    label={field.label}
                    value={value as string[]}
                    onChange={(urls) => setField(field.key, urls)}
                    defaultFolder={field.folder || ctx.resource}
                    attachedTo={{ resource: ctx.resource, item_id: ctx.itemId }}
                    help={field.help}
                    testId={testId}
                />
            );

        default:
            if (field.type === "text" && field.options?.length) {
                const currentText = String(value ?? "");
                const normalized = currentText.trim().toLowerCase();
                return (
                    <div className="space-y-2">
                        <input
                            id={id}
                            type="text"
                            list={`${id}-presets`}
                            className="tnl-field font-sans text-sm"
                            value={currentText}
                            onChange={(e) => setField(field.key, e.target.value)}
                            placeholder={field.placeholder}
                            data-testid={testId}
                        />
                        <datalist id={`${id}-presets`}>
                            {field.options.map((opt) => (
                                <option key={opt} value={opt} />
                            ))}
                        </datalist>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${field.label} presets`}>
                            {field.options.map((opt) => {
                                const selected = normalized === opt.toLowerCase();
                                return (
                                    <button
                                        key={opt}
                                        type="button"
                                        onClick={() => setField(field.key, opt)}
                                        aria-pressed={selected}
                                        className={`min-h-11 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                                            selected
                                                ? "border-[var(--tnl-green)] bg-[var(--tnl-green)] text-[var(--primary-foreground)]"
                                                : "border-[var(--tnl-border)] text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                        }`}
                                        data-testid={`${testId}-preset-${opt}`}
                                    >
                                        {opt}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                );
            }
            return (
                <input
                    id={id}
                    type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
                    className={`tnl-field text-sm ${field.key === "code" || field.key === "slug" ? "font-mono" : "font-sans"}`}
                    value={String(value ?? "")}
                    onChange={(e) => setField(field.key, field.type === "number" ? Number(e.target.value) : e.target.value)}
                    placeholder={field.placeholder}
                    data-testid={testId}
                />
            );
    }
}

function FieldBlock({ field, form, setField, ctx }: { field: FieldSpec; form: Record<string, unknown>; setField: SetField; ctx: Ctx }) {
    const t = useAdminT();
    if (ctx.resource === "events") {
        if (field.key === "whatsapp_group_url") field = { ...field, label: t("adminEventWhatsApp"), help: t("adminEventWhatsAppHelp") };
        if (field.key === "registration_deadline") field = { ...field, help: t("adminEventDeadlineHelp") };
        if (field.key === "registration_extended_deadline") field = { ...field, label: t("adminEventExtendedDeadline"), help: t("adminEventExtendedDeadlineHelp") };
        if (field.key === "registration_extended_note" || field.key === "registration_extended_note_id") {
            field = { ...field, label: t("adminEventExtendedNote"), help: t("adminEventExtendedNoteHelp") };
        }
        if (field.key === "capacity") field = { ...field, help: t("adminEventCapacityHelp") };
        if (field.key === "cover_image") field = { ...field, label: t("adminEventPoster"), help: t("adminEventPosterHelp") };
        if (field.key === "hero_image") field = { ...field, label: t("adminEventHero"), help: t("adminEventHeroHelp") };
        if (field.key === "hero_position") field = { ...field, label: t("adminEventFocus") };
        if (field.key === "portal_accent") field = { ...field, label: t("adminEventAccent") };
    }
    const showLabel = !SELF_LABELLED.has(field.type);
    return (
        <div className="space-y-1.5">
            {showLabel ? (
                <label htmlFor={`field-${field.key}`} className="block text-sm font-medium text-[var(--tnl-heading)]">
                    {stripLang(field.label)}
                </label>
            ) : null}
            {renderControl(field, form, setField, ctx)}
            {field.help && showLabel ? (
                <p className="text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                    {field.help}
                </p>
            ) : null}
        </div>
    );
}

function BilingualCard({
    groups,
    form,
    setField,
    ctx,
}: {
    groups: FieldGroup[];
    form: Record<string, unknown>;
    setField: SetField;
    ctx: Ctx;
}) {
    const t = useAdminT();
    const [lang, setLang] = useState<"en" | "id">("en");
    const enHas = groups.some((g) => hasContent(form[g.primary.key]));
    const idHas = groups.some((g) => g.secondary && hasContent(form[g.secondary.key]));

    return (
        <SectionCard
            title={t("adminEditorBilingualTitle")}
            description={t("adminEditorBilingualDesc")}
            testId="content-section-bilingual"
        >
            <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--tnl-border)] bg-[var(--card)] p-1">
                {(["en", "id"] as const).map((code) => {
                    const active = lang === code;
                    const tabHasContent = code === "en" ? enHas : idHas;
                    return (
                        <button
                            key={code}
                            type="button"
                            onClick={() => setLang(code)}
                            aria-pressed={active}
                            className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                                active
                                    ? "bg-[var(--tnl-green)] text-[var(--primary-foreground)]"
                                    : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                            }`}
                            data-testid={`content-lang-${code}`}
                        >
                            {code === "en" ? "English" : "Bahasa Indonesia"}
                            {!active && tabHasContent ? (
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--tnl-green)]" data-testid={`content-lang-dot-${code}`} />
                            ) : null}
                        </button>
                    );
                })}
            </div>

            <div className="space-y-4" data-testid="content-bilingual-fields">
                {groups.map((group) => {
                    const field = lang === "en" ? group.primary : group.secondary ?? group.primary;
                    return <FieldBlock key={field.key} field={field} form={form} setField={setField} ctx={ctx} />;
                })}
            </div>
        </SectionCard>
    );
}

function parseAcceptedSpreadsheetPaste(raw: string): Array<{ name: string; nrp: string }> {
    const rows: Array<{ name: string; nrp: string }> = [];
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let name = "";
        let nrp = "";
        if (trimmed.includes("\t")) {
            const parts = trimmed.split("\t").map((p) => p.trim()).filter(Boolean);
            if (parts.length >= 2) {
                const nrpPart = parts.find((p) => /\d{5,}/.test(p.replace(/\D/g, "")));
                const namePart = parts.find((p) => p !== nrpPart);
                if (nrpPart && namePart) {
                    name = namePart;
                    nrp = nrpPart.replace(/\D/g, "");
                }
            }
        } else if (trimmed.includes(",")) {
            const parts = trimmed.split(",").map((p) => p.trim()).filter(Boolean);
            if (parts.length >= 2) {
                const nrpPart = parts.find((p) => /\d{5,}/.test(p.replace(/\D/g, "")));
                const namePart = parts.find((p) => p !== nrpPart);
                if (nrpPart && namePart) {
                    name = namePart;
                    nrp = nrpPart.replace(/\D/g, "");
                }
            }
        } else {
            const match = trimmed.match(/^(.*?)\s+(\d{5,})$/);
            if (match) {
                name = match[1].trim();
                nrp = match[2].trim();
            }
        }
        if (name && nrp) rows.push({ name, nrp });
    }
    return rows;
}

function FollowUpAnnouncementCard({
    groups,
    form,
    setField,
    ctx,
    publicSlug,
    publishedNow,
}: {
    groups: FieldGroup[];
    form: Record<string, unknown>;
    setField: SetField;
    ctx: Ctx;
    publicSlug?: string;
    publishedNow: boolean;
}) {
    const t = useAdminT();
    const [lang, setLang] = useState<"en" | "id">("en");
    const [bulkPaste, setBulkPaste] = useState("");
    const enabled = Boolean(form.announcement_enabled);
    const toggleGroup = groups.find((g) => g.primary.key === "announcement_enabled");
    const bilingualGroups = groups.filter((g) => Boolean(g.secondary));
    const otherGroups = groups.filter((g) => g.primary.key !== "announcement_enabled" && !g.secondary);
    const acceptedList = Array.isArray(form.announcement_accepted_list)
        ? (form.announcement_accepted_list as Array<{ name?: string; nrp?: string }>)
        : [];

    const applyBulkPaste = (mode: "merge" | "replace") => {
        const parsed = parseAcceptedSpreadsheetPaste(bulkPaste);
        if (!parsed.length) {
            toast.error(t("adminEditorAnnouncementInvalidFormat"));
            return;
        }
        const byNrp = new Map<string, { name: string; nrp: string }>();
        if (mode === "merge") {
            for (const item of acceptedList) {
                const key = String(item.nrp ?? "").replace(/\D/g, "");
                if (key) byNrp.set(key, { name: String(item.name ?? "").trim(), nrp: key });
            }
        }
        for (const row of parsed) {
            byNrp.set(row.nrp, row);
        }
        const merged = Array.from(byNrp.values());
        setField("announcement_accepted_list", merged);
        setBulkPaste("");
        toast.success(
            (mode === "merge" ? t("adminEditorAnnouncementAdded") : t("adminEditorAnnouncementReplaced"))
                .replace("{count}", String(merged.length)),
        );
    };

    const announcementPath = publicSlug ? `/activity/events/${encodeURIComponent(publicSlug)}/announcement` : "";
    const shortAnnouncementPath = publicSlug ? `/announcement/${encodeURIComponent(publicSlug)}` : "";

    return (
        <SectionCard
            title={t("adminEditorAnnouncementTitle")}
            description={t("adminEditorAnnouncementDesc")}
            testId="content-section-followup"
        >
            {toggleGroup ? <FieldBlock field={toggleGroup.primary} form={form} setField={setField} ctx={ctx} /> : null}

            {publishedNow && enabled && announcementPath ? (
                <div className="rounded-lg border p-3 text-xs space-y-2" style={{ borderColor: "var(--tnl-border)", background: "var(--tnl-surface-2)" }} data-testid="content-announcement-links">
                    <p className="font-semibold text-[var(--tnl-heading)]">{t("adminEditorAnnouncementPublicUrl")}</p>
                    <div className="flex flex-wrap items-center gap-3">
                        <Link to={announcementPath} className="font-mono text-[var(--tnl-link)] underline underline-offset-4">
                            {announcementPath}
                        </Link>
                        <Link to={shortAnnouncementPath} className="font-mono text-[var(--tnl-link)] underline underline-offset-4">
                            {shortAnnouncementPath}
                        </Link>
                    </div>
                </div>
            ) : null}

            {bilingualGroups.length ? (
                <div className="space-y-4 rounded-lg border p-4" style={{ borderColor: "var(--tnl-border)" }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--tnl-tan-text)]">{t("adminEditorAnnouncementSectionTitle")}</p>
                        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--tnl-border)] bg-[var(--card)] p-1">
                            {(["en", "id"] as const).map((code) => {
                                const active = lang === code;
                                return (
                                    <button
                                        key={code}
                                        type="button"
                                        onClick={() => setLang(code)}
                                        aria-pressed={active}
                                        className={`min-h-11 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                                            active
                                                ? "bg-[var(--tnl-green)] text-[var(--primary-foreground)]"
                                                : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                        }`}
                                        data-testid={`followup-lang-${code}`}
                                    >
                                        {code === "id" ? "Bahasa Indonesia" : "English"}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    {bilingualGroups.map((group) => {
                        const field = lang === "en" ? group.primary : group.secondary ?? group.primary;
                        return <FieldBlock key={field.key} field={field} form={form} setField={setField} ctx={ctx} />;
                    })}
                </div>
            ) : null}

            {otherGroups.map((group) => (
                <div key={group.primary.key} className="space-y-3">
                    {group.primary.key === "announcement_accepted_list" ? (
                        <div className="rounded-lg border p-3.5 space-y-2.5" style={{ borderColor: "var(--tnl-border)", background: "var(--tnl-surface-2)" }} data-testid="announcement-bulk-paste-box">
                            <p className="text-xs font-semibold text-[var(--tnl-heading)]">{t("adminEditorAnnouncementBulkLabel")}</p>
                            <textarea
                                rows={4}
                                value={bulkPaste}
                                onChange={(e) => setBulkPaste(e.target.value)}
                                placeholder={"Maesiela P\t5028241051\nAisyah Nurjingga Dewantara\t5008241100"}
                                className="tnl-field font-mono text-xs"
                                data-testid="announcement-bulk-paste-input"
                            />
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => applyBulkPaste("merge")}
                                    disabled={!bulkPaste.trim()}
                                    className="tnl-btn tnl-btn-primary h-11 min-h-11 px-3 text-sm"
                                    data-testid="announcement-bulk-paste-merge"
                                >
                                    {t("adminEditorAnnouncementAddList")}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyBulkPaste("replace")}
                                    disabled={!bulkPaste.trim()}
                                    className="tnl-btn tnl-btn-outline h-11 min-h-11 px-3 text-sm"
                                    data-testid="announcement-bulk-paste-replace"
                                >
                                    {t("adminEditorAnnouncementReplaceList")}
                                </button>
                            </div>
                        </div>
                    ) : null}
                    <FieldBlock field={group.primary} form={form} setField={setField} ctx={ctx} />
                </div>
            ))}
        </SectionCard>
    );
}

/* ------------------------------------------------------------------- editor */

const SINGULARS: Record<string, string> = {
    posts: "News article",
    members: "Member",
    events: "Event",
    activities: "Activity",
    projects: "Project",
    publications: "Publication",
    partners: "Partner",
    practicum: "Module",
    equipment: "Equipment",
};

const SINGULARS_ID: Record<string, string> = {
    posts: "Artikel berita",
    members: "Anggota",
    events: "Acara",
    activities: "Aktivitas",
    projects: "Proyek",
    publications: "Publikasi",
    partners: "Mitra",
    practicum: "Modul",
    equipment: "Peralatan",
};

export default function ContentEditor() {
    const params = useParams<{ resource: string; id?: string }>();
    const resource = params.resource ?? "posts";
    const routeId = params.id;
    const isNew = !routeId;
    const navigate = useNavigate();
    const t = useAdminT();
    const qc = useQueryClient();
    const { data: me } = useMe();

    const baseSpec = RESOURCE_SPECS[resource];
    const meRole = me?.role;
    const specHasScope = canAccessScope(me, resource);
    const canEditContent = (!meRole || ["super_admin", "editor", "contributor"].includes(meRole)) && specHasScope;
    const canPublishContent = (!meRole || ["super_admin", "editor"].includes(meRole)) && specHasScope;
    const canSeePrivateEvents = useMemo(() => {
        if (!me) return false;
        if (me.role === "super_admin") return true;
        if (!["editor", "contributor"].includes(me.role ?? "")) return false;
        return canAccessScope(me, "events");
    }, [me]);
    const showPrivateMembers = !me || canSeePrivateMemberFields(me);
    const spec = useMemo(() => {
        if (!baseSpec) return baseSpec;
        const privateEventKeys = new Set(["whatsapp_group_url", "announcement_whatsapp_url", "announcement_accepted_list"]);
        const privateMemberKeys = new Set(["phone", "email_personal", "nim", "birth_info", "address"]);
        return {
            ...baseSpec,
            fields: baseSpec.fields.filter((field) => {
                if (resource === "events" && privateEventKeys.has(field.key)) return canSeePrivateEvents;
                if (resource === "members" && privateMemberKeys.has(field.key)) return showPrivateMembers;
                return true;
            }),
        };
    }, [baseSpec, resource, canSeePrivateEvents, showPrivateMembers]);
    const listUrl = `/admin/content/${resource}`;

    const [form, setForm] = useState<Record<string, unknown>>({});
    const [issues, setIssues] = useState<QualityIssue[]>([]);
    const [snapshot, setSnapshot] = useState<string | null>(null);
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<{ message: string; action: SaveAction } | null>(null);
    const [saveResult, setSaveResult] = useState<SaveAction | null>(null);
    const saveErrorRef = useRef<HTMLDivElement>(null);
    const formRef = useRef(form);
    useEffect(() => { formRef.current = form; }, [form]);

    // Autosave & Recovery states
    const draftKey = useMemo(() => `tnl-draft:${resource}:${routeId ?? "new"}`, [resource, routeId]);
    const [localDraftInfo, setLocalDraftInfo] = useState<{ timestamp: string; form: Record<string, unknown> } | null>(null);
    const [browserCopy, setBrowserCopy] = useState<{ key: string; snapshot: string } | null>(null);
    const [browserCopyError, setBrowserCopyError] = useState(false);
    const recoveryChecked = useRef<string | null>(null);
    const editorKey = `${resource}:${routeId ?? "__new__"}`;
    const formSnapshot = useMemo(() => JSON.stringify(form), [form]);

    // Live preview states
    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewDevice, setPreviewDevice] = useState<PreviewDevice>(() => typeof window !== "undefined" && window.innerWidth < 640 ? "mobile" : typeof window !== "undefined" && window.innerWidth < 1100 ? "tablet" : "desktop");
    const [customPreviewWidth, setCustomPreviewWidth] = useState<number | null>(null);
    const [diffRevId, setDiffRevId] = useState<string | null>(null);
    const [previewLang, setPreviewLang] = useState<"en" | "id">("en");
    const { locale: interfaceLocale } = useAdminLocale();
    const dateLoc = interfaceLocale === "id" ? "id-ID" : "en-GB";
    const [revisionsOpen, setRevisionsOpen] = useState(false);

    const { data: revisionsData, isLoading: revisionsLoading, error: revisionsError } = useQuery({
        queryKey: ["admin", "content-revisions", resource, routeId],
        queryFn: () => apiGet<{ items: Array<{ id: string; saved_at?: string; saved_by?: string; [k: string]: unknown }> }>(`/admin/content/${resource}/${routeId}/revisions`),
        enabled: !isNew && Boolean(routeId) && revisionsOpen,
        retry: false,
    });

    const restoreRevision = useMutation({
        mutationFn: (revisionId: string) => apiPost<Row>(`/admin/content/${resource}/${routeId}/revisions/${revisionId}/restore`, {}),
        onSuccess: (restored) => {
            if (spec) {
                const next = toForm(restored, spec);
                setForm(next);
                setSnapshot(JSON.stringify(next));
            }
            try {
                localStorage.removeItem(draftKey);
            } catch {
                /* ignore storage errors */
            }
            setLocalDraftInfo(null);
            setIssues((restored?.issues as QualityIssue[]) ?? []);
            setSaveError(null);
            setSaveResult(null);
            setBrowserCopy(null);
            qc.setQueryData(["admin", "content", resource, routeId], restored);
            void qc.invalidateQueries({ queryKey: ["admin", "content", resource] });
            void qc.invalidateQueries({ queryKey: ["admin", "content-revisions", resource, routeId] });
            toast.success(t("adminContentRevisionsRestored"));
        },
        onError: (err) => toast.error(adminError(err, t("adminContentRevisionsRestoreError"))),
    });

    const needsMembers = Boolean(spec?.fields.some((f) => f.type === "member_multiselect"));
    const { data: membersList } = useQuery({
        queryKey: ["admin", "members-lookup"],
        queryFn: () => apiGet<Member[]>("/public/members"),
        retry: false,
        enabled: needsMembers,
    });

    const { data: row, isLoading, error, refetch } = useQuery({
        queryKey: ["admin", "content", resource, routeId],
        queryFn: () => apiGet<Row>(`/admin/content/${resource}/${encodeURIComponent(routeId!)}`),
        retry: false,
        enabled: Boolean(spec) && !isNew,
    });

    // Hydrate the form exactly once per item (or once for a new item).
    if (spec && me && (isNew || row) && loadedKey !== editorKey) {
        const key = editorKey;
        setSaveError(null);
        setSaveResult(null);
        setLocalDraftInfo(null);
        setBrowserCopy(null);
        setBrowserCopyError(false);
        if (isNew) {
            const draft = emptyDraft(spec, canPublishContent);
            setForm(draft);
            setSnapshot(JSON.stringify(draft));
            setLoadedKey(key);
            setIssues([]);
        } else if (row) {
            const next = toForm(row, spec);
            setForm(next);
            setSnapshot(JSON.stringify(next));
            setLoadedKey(key);
            setIssues((row.issues as QualityIssue[]) ?? []);
        }
    }

    // Check for existing local autosave on hydration
    useEffect(() => {
        if (loadedKey !== editorKey || recoveryChecked.current === draftKey) return;
        recoveryChecked.current = draftKey;
        try {
            const raw = localStorage.getItem(draftKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed?.form && snapshot && JSON.stringify(parsed.form) !== snapshot && JSON.stringify(parsed.form) !== formSnapshot) {
                    // Storage is an external system; hydrate only after the item identity is committed.
                    // eslint-disable-next-line react/set-state-in-effect
                    setLocalDraftInfo({
                        timestamp: parsed.timestamp || new Date().toISOString(),
                        form: parsed.form,
                    });
                }
            }
        } catch {
            /* ignore localStorage errors */
        }
    }, [loadedKey, editorKey, draftKey, snapshot, formSnapshot]);

    const dirty = snapshot !== null && formSnapshot !== snapshot;
    const groups = useMemo(() => (spec ? buildGroups(spec) : []), [spec]);
    const buckets = useMemo(() => (spec ? bucketize(groups, spec) : EMPTY_BUCKETS), [groups, spec]);
    const ctx = useMemo<Ctx>(() => ({ resource, itemId: isNew ? null : routeId ?? null, members: membersList ?? [], t }), [resource, isNew, routeId, membersList, t]);

    // Debounced autosave effect (5s after last keystroke when dirty)
    useEffect(() => {
        if (!dirty || loadedKey !== editorKey) return;
        const timer = setTimeout(() => {
            try {
                const now = new Date().toISOString();
                localStorage.setItem(draftKey, JSON.stringify({ timestamp: now, form }));
                setBrowserCopy({ key: draftKey, snapshot: formSnapshot });
                setBrowserCopyError(false);
            } catch {
                setBrowserCopyError(true);
            }
        }, 5000);
        return () => clearTimeout(timer);
    }, [form, formSnapshot, dirty, loadedKey, editorKey, draftKey]);

    const setField: SetField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

    const invalidate = () => {
        void qc.invalidateQueries({ queryKey: ["admin", "content", resource] });
        void qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
        void qc.invalidateQueries({ queryKey: ["admin", "review-queue"] });
    };

    const saveMutation = useMutation({
        mutationFn: async ({ payload }: { payload: Record<string, unknown>; submittedForm: Record<string, unknown>; action: SaveAction }) => {
            if (!isNew && routeId) return apiPatch<Row>(`/admin/content/${resource}/${encodeURIComponent(routeId)}`, payload);
            return apiPost<Row>(`/admin/content/${resource}`, payload);
        },
        onMutate: () => setSaveError(null),
        onSuccess: async (saved, { submittedForm, action }) => {
            const unchanged = JSON.stringify(formRef.current) === JSON.stringify(submittedForm);
            if (unchanged) {
                try {
                    localStorage.removeItem(draftKey);
                } catch {
                    /* Server persistence succeeded even if browser cleanup is unavailable. */
                }
                setBrowserCopy(null);
                setBrowserCopyError(false);
            } else if (isNew && saved?.id) {
                try {
                    localStorage.setItem(`tnl-draft:${resource}:${saved.id}`, JSON.stringify({ timestamp: new Date().toISOString(), form: formRef.current }));
                    localStorage.removeItem(draftKey);
                } catch {
                    setBrowserCopyError(true);
                }
            }
            setLocalDraftInfo(null);
            if (saved?.id) {
                await qc.cancelQueries({ queryKey: ["admin", "content", resource, saved.id], exact: true });
                qc.setQueryData(["admin", "content", resource, saved.id], saved);
            }
            invalidate();
            setSaveResult(action);
            setIssues((saved?.issues as QualityIssue[]) ?? []);
            if (spec) {
                const next = toForm(saved, spec);
                // Only the submitted values were acknowledged; keep later keystrokes dirty.
                setForm((current) => {
                    const merged = { ...next };
                    for (const [key, value] of Object.entries(current)) {
                        if (JSON.stringify(value) !== JSON.stringify(submittedForm[key])) merged[key] = value;
                    }
                    return merged;
                });
                setSnapshot(JSON.stringify(next));
            }
            if (isNew) {
                if (saved?.id) {
                    setLoadedKey(`${resource}:${saved.id}`);
                    navigate(`/admin/content/${resource}/${saved.id}`, { replace: true });
                } else {
                    navigate(listUrl, { replace: true });
                }
                return;
            }
        },
        onError: (err, { action }) => {
            const found = issuesFromError(err);
            if (found.length) setIssues(found);
            setSaveError({ message: adminError(err, t("adminEditorSaveFailed")), action });
        },
    });

    // Dirty-state confirmation — beforeunload for reload/close, plus an explicit
    // guard on the in-app Back / Cancel controls.
    useEffect(() => {
        if (!dirty) return;
        const handler = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", handler);
        return () => window.removeEventListener("beforeunload", handler);
    }, [dirty]);

    const confirmLeave = () => !dirty || window.confirm(t("adminPagesDiscardChanges"));
    const onBack = (e: MouseEvent<HTMLAnchorElement>) => {
        if (!confirmLeave()) e.preventDefault();
    };
    const onCancel = () => {
        if (confirmLeave()) navigate(listUrl);
    };

    const submit = () => {
        if (!spec || !canEditContent || saveMutation.isPending || restoreRevision.isPending) return;
        try {
            const payload = toPayload(form, spec, (label) => t("adminContentInvalidJsonField").replace("{label}", label));
            if (publishedNow) {
                const wasLiveValue = spec.publishField === "published" ? row?.published === true : row?.status === "published";
                const requestedUnpublish = spec.publishField === "published" ? form.published === false : form.status === "draft";
                if (!(canPublishContent && wasLiveValue && requestedUnpublish)) {
                    payload.save_as_draft = true;
                }
            }
            saveMutation.mutate({ payload, submittedForm: form, action: "save" });
        } catch (err) {
            setSaveError({ message: adminError(err, t("adminEditorSaveFailed")), action: "save" });
        }
    };

    const publishSaved = (willPublish: boolean) => {
        if (!spec || dirty || saveMutation.isPending || restoreRevision.isPending) return;
        const action = willPublish ? "publish" : "unpublish";
        const value = spec.publishField === "published" ? willPublish : willPublish ? "published" : "draft";
        saveMutation.mutate({ payload: spec.publishField === "published" ? { published: willPublish } : { status: value }, submittedForm: form, action });
    };

    if (!spec) {
        return (
            <AdminCard testId="content-editor-unknown" className="p-6">
                <h1 className="text-lg font-semibold text-[var(--tnl-heading)]">{t("adminContentUnknownType").replace(": {resource}", "")}</h1>
                <p className="mt-1 text-sm text-[var(--tnl-body)]">{interfaceLocale === "id" ? "Pilih tipe konten dari menu di sebelah kiri." : "Pick a content type from the menu on the left."}</p>
            </AdminCard>
        );
    }

    if (!isNew && !row) {
        if (error) return <AdminErrorBanner message={adminError(error, t("adminContentLoadError"))} onRetry={() => void refetch()} />;
        return (
            <div data-testid="content-editor-loading" className="p-6">
                {isLoading ? (
                    <Spinner label={t("adminLoading")} />
                ) : (
                    <p className="text-sm text-[var(--tnl-body)]">{interfaceLocale === "id" ? "Item ini tidak ditemukan atau mungkin sudah dihapus." : "We could not find this item. It may have been deleted."}</p>
                )}
            </div>
        );
    }

    const publishedNow = !isNew && (row?.live_status !== undefined
        ? row.live_status === "published"
        : spec.publishField === "published" ? Boolean(row?.published) : row?.status === "published");
    const willPublish = spec.publishField === "published" ? Boolean(form.published) : form.status === "published";
    const statusAction = saveMutation.isPending ? saveMutation.variables?.action : null;
    const singularLabel = interfaceLocale === "id" ? (SINGULARS_ID[resource] ?? spec.label) : (SINGULARS[resource] ?? spec.label);
    const title = isNew
        ? (interfaceLocale === "id" ? `${singularLabel} Baru` : `New ${singularLabel}`)
        : String(form[spec.titleField] ?? "") || t("adminContentUntitled");

    return (
        <div className="cms-content-editor" data-testid={`content-editor-${resource}`}>
            {/* Sticky action bar — Save is always reachable without scrolling. */}
            <div
                className="cms-editor-bar sticky top-0 z-20 -mx-4 -mt-4 mb-4 border-b px-4 py-3 lg:-mx-6 lg:-mt-6 lg:px-6"
                style={{
                    borderColor: "var(--tnl-border)",
                    background: "var(--card)",
                    boxShadow: "0 12px 24px -24px color-mix(in srgb, var(--tnl-heading) 60%, transparent)",
                }}
                data-testid="content-editor-bar"
            >
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-[1_1_18rem] flex-wrap items-start gap-2">
                        <Link
                            to={listUrl}
                            onClick={onBack}
                            className="tnl-btn tnl-btn-outline min-h-11 min-w-11 shrink-0 px-3 text-sm"
                            aria-label={t("adminBack")}
                            data-testid="content-editor-back"
                        >
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                            <span className="hidden sm:inline">{t("adminBack")}</span>
                        </Link>
                        <div className="min-w-0 flex-[1_1_12rem]">
                            <h1 className="line-clamp-2 break-words text-lg font-semibold text-[var(--tnl-heading)]" title={title} data-testid="content-editor-title">
                                {title}
                            </h1>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                {isNew
                                    ? <AdminStatusBadge variant="neutral" label={t("adminEditorNewItem")} testId="content-editor-status" />
                                    : <StatusPill published={publishedNow} testId="content-editor-status" />}
                                {dirty ? (
                                    <AdminStatusBadge variant="warning" testId="content-dirty-badge">
                                        {t("adminEditorUnsaved")}
                                    </AdminStatusBadge>
                                ) : null}
                                {saveError ? <button type="button" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-[var(--tnl-danger)] underline underline-offset-4" onClick={() => saveErrorRef.current?.scrollIntoView({ block: "center" })} data-testid="content-save-error-link">{t("adminEditorViewSaveError")}</button> : null}
                            </div>
                        </div>
                    </div>

                    <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setPreviewOpen(true)}
                            className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
                            data-testid="content-preview-button"
                        >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                            {t("adminPagesPreview")}
                        </button>
                        {canEditContent ? (
                            <button
                                type="button"
                                onClick={submit}
                                disabled={saveMutation.isPending || restoreRevision.isPending}
                                aria-busy={saveMutation.isPending && statusAction === "save"}
                                className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm"
                                data-testid="content-save-button"
                            >
                                <Save className="h-4 w-4" aria-hidden="true" />
                                {saveMutation.isPending && statusAction === "save"
                                    ? t("adminEditorSavingServer")
                                    : isNew
                                        ? willPublish
                                            ? t("adminEditorCreatePublish")
                                            : t("adminEditorCreateDraft")
                                        : publishedNow ? t("adminDraftSave") : willPublish ? t("adminEditorSavePublish") : t("adminEditorSaveChanges")}
                            </button>
                        ) : null}
                        <AdminActionMenu
                            label={t("adminMoreActions")}
                            testId="content-editor-more-actions"
                            items={[
                                ...(resource === "events" && publishedNow && row ? [{
                                    id: "public-event",
                                    label: t("adminContentViewEventPage"),
                                    href: `/activity/events/${encodeURIComponent(String(row.has_draft ? row.id : row.slug || row.id))}`,
                                    testId: "content-editor-public-event",
                                }] : []),
                                ...(resource === "posts" && publishedNow && row ? [{
                                    id: "public-post",
                                    label: interfaceLocale === "id" ? "Lihat artikel live" : "View live article",
                                    href: `/news/${encodeURIComponent(String(row.has_draft ? row.id : row.slug || row.id))}`,
                                    testId: "content-editor-public-post",
                                }] : []),
                                {
                                    id: "cancel",
                                    label: t("adminCancel"),
                                    onSelect: onCancel,
                                    testId: "content-cancel-button",
                                },
                                ...(!isNew && (row?.has_draft || !publishedNow) && ["editor", "super_admin"].includes(me?.role ?? "") ? [{
                                    id: "publish",
                                    label: statusAction === "publish" ? t("adminEditorPublishing") : t("adminDraftPublish"),
                                    busy: saveMutation.isPending && statusAction === "publish",
                                    disabled: dirty || saveMutation.isPending || restoreRevision.isPending,
                                    onSelect: () => publishSaved(true),
                                    testId: "content-publish-saved-button",
                                }] : []),
                                ...(!isNew && publishedNow && ["editor", "super_admin"].includes(me?.role ?? "") ? [{
                                    id: "unpublish",
                                    label: statusAction === "unpublish" ? t("adminEditorUnpublishing") : t("adminUnpublish"),
                                    busy: saveMutation.isPending && statusAction === "unpublish",
                                    disabled: dirty || saveMutation.isPending || restoreRevision.isPending,
                                    onSelect: () => publishSaved(false),
                                    testId: "content-unpublish-button",
                                }] : []),
                            ]}
                        />
                    </div>
                </div>
            </div>

            <div className="cms-editor-state mb-4 space-y-2 text-sm text-[var(--tnl-body)]">
                <p role="status" aria-atomic="true" aria-busy={saveMutation.isPending || restoreRevision.isPending} data-testid="content-save-status">
                    {saveError ? t("adminEditorSaveFailed") : dirty ? t("adminEditorUnsavedServer") : isNew ? t("adminEditorNotSavedServer") : saveResult === "publish" && publishedNow ? t("adminEditorPublishedResult") : saveResult === "unpublish" && !publishedNow ? t("adminEditorUnpublishedResult") : t("adminEditorSavedServer")}
                </p>
                <p data-testid="content-publication-summary">
                    {publishedNow ? row?.has_draft ? t("adminEditorDraftOnServer") : t("adminEditorLive") : t("adminEditorUnpublished")}
                </p>
                {dirty && browserCopy?.key === draftKey && browserCopy.snapshot === formSnapshot ? (
                    <p className="text-xs" data-testid="content-autosave-indicator">{t("adminEditorBrowserCopy")}</p>
                ) : null}
                {dirty && browserCopyError ? <p className="text-xs text-[var(--tnl-danger)]" data-testid="content-browser-copy-error">{t("adminEditorBrowserCopyError")}</p> : null}
                {saveError ? (
                    <div ref={saveErrorRef} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--tnl-danger)] p-3" data-testid="content-save-error">
                        <p className="min-w-0 break-words text-[var(--tnl-danger)]">{saveError.message}</p>
                        <button type="button" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" disabled={saveMutation.isPending || restoreRevision.isPending || (dirty && saveError.action !== "save")} onClick={() => saveError.action === "publish" ? publishSaved(true) : saveError.action === "unpublish" ? publishSaved(false) : submit()} data-testid="content-save-retry">{t("adminEditorRetry")}</button>
                    </div>
                ) : null}
            </div>

            {localDraftInfo ? (
                <div
                    className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--gsm-accent)]/40 bg-[var(--gsm-accent)]/10 px-4 py-3 text-sm text-[var(--tnl-heading)]"
                    data-testid="content-draft-banner"
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="h-2 w-2 rounded-full bg-[var(--gsm-accent)] shrink-0" />
                        <span>
                            {t("adminEditorRecoveryFound").replace("{time}", new Date(localDraftInfo.timestamp).toLocaleTimeString(dateLoc, { hour: "2-digit", minute: "2-digit" }))}
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setForm(localDraftInfo.form);
                                try {
                                    localStorage.setItem(draftKey, JSON.stringify({ timestamp: new Date().toISOString(), form: localDraftInfo.form }));
                                    setBrowserCopy({ key: draftKey, snapshot: JSON.stringify(localDraftInfo.form) });
                                    setBrowserCopyError(false);
                                } catch {
                                    setBrowserCopy(null);
                                    setBrowserCopyError(true);
                                }
                                setLocalDraftInfo(null);
                                toast.success(t("adminEditorRecoveryRestored"));
                            }}
                            className="tnl-btn tnl-btn-primary h-11 min-h-11 px-3 text-sm"
                            data-testid="content-restore-draft-btn"
                        >
                            {t("adminEditorRecoveryRestore")}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                try {
                                    localStorage.removeItem(draftKey);
                                } catch {
                                    /* ignore */
                                }
                                setLocalDraftInfo(null);
                                setBrowserCopy(null);
                            }}
                            className="tnl-btn tnl-btn-outline h-11 min-h-11 px-3 text-sm"
                            data-testid="content-discard-draft-btn"
                        >
                            {t("adminEditorRecoveryDiscard")}
                        </button>
                    </div>
                </div>
            ) : null}

            {issues.length ? (
                <div className="mb-6">
                    <p className="mb-2 text-sm font-semibold text-[var(--tnl-heading)]">{t("adminEditorContentChecks")}</p>
                    <IssueList issues={issues} testId="content-editor-issues" />
                </div>
            ) : null}

            {resource === "events" ? (
                <aside className="mb-4 rounded-lg border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-4 text-sm" data-testid="content-event-portal">
                    <p className="text-[var(--tnl-body)]">{t("adminEventPortalAutomatic")}</p>
                    {publishedNow && row ? (
                        <Link to={`/activity/events/${encodeURIComponent(String(row.has_draft ? row.id : row.slug || row.id))}`} className="mt-2 inline-flex min-h-11 items-center font-semibold text-[var(--tnl-link)] underline underline-offset-4" data-testid="content-event-portal-link">
                            {t("adminContentViewEventPage")}
                        </Link>
                    ) : <p className="mt-2 text-[var(--tnl-body)]">{t("adminEventPortalDraft")}</p>}
                </aside>
            ) : null}

            {resource === "posts" ? (
                <aside className="mb-4 rounded-lg border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-4 text-sm" data-testid="content-post-portal">
                    <p className="text-[var(--tnl-body)]">
                        {interfaceLocale === "id"
                            ? "Artikel berita, publikasi, dan blog tampil di portal editorial grandeur dengan gambar sampul sebagai hero bawaan."
                            : "News, publications, and blog dispatches open in the grandeur editorial portal with your cover image as the built-in hero."}
                    </p>
                    {publishedNow && row ? (
                        <Link to={`/news/${encodeURIComponent(String(row.has_draft ? row.id : row.slug || row.id))}`} className="mt-2 inline-flex min-h-11 items-center font-semibold text-[var(--tnl-link)] underline underline-offset-4" data-testid="content-post-portal-link">
                            {interfaceLocale === "id" ? "Buka artikel live" : "Open live article"}
                        </Link>
                    ) : null}
                </aside>
            ) : null}

            <div className="cms-editor-columns grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
                {/* Left: grouped content cards */}
                <div className="space-y-4">
                    {buckets.basic.length ? (
                        <SectionCard
                            title={t("adminEditorBasicDetails")}
                            description={t("adminEditorBasicDetailsDesc")}
                            testId="content-section-basic"
                        >
                            {buckets.basic.map((group) => (
                                <FieldBlock key={group.primary.key} field={group.primary} form={form} setField={setField} ctx={ctx} />
                            ))}
                        </SectionCard>
                    ) : null}

                    {buckets.bilingual.length ? (
                        <BilingualCard groups={buckets.bilingual} form={form} setField={setField} ctx={ctx} />
                    ) : null}

                    {buckets.richtext.length ? (
                        <SectionCard title={t("adminEditorDetailedArticle")} description={t("adminEditorDetailedArticleDesc")} testId="content-section-richtext">
                            {buckets.richtext.map((group) => (
                                <FieldBlock key={group.primary.key} field={group.primary} form={form} setField={setField} ctx={ctx} />
                            ))}
                        </SectionCard>
                    ) : null}

                    {buckets.repeater.map((group) => (
                        <SectionCard
                            key={group.primary.key}
                            title={group.primary.label}
                            description={group.primary.help}
                            testId={`content-section-${group.primary.key}`}
                        >
                            <FieldBlock field={group.primary} form={form} setField={setField} ctx={ctx} />
                        </SectionCard>
                    ))}

                    {buckets.followup.length ? (
                        <FollowUpAnnouncementCard
                            groups={buckets.followup}
                            form={form}
                            setField={setField}
                            ctx={ctx}
                            publicSlug={row ? String(row.slug || row.id || "") : undefined}
                            publishedNow={publishedNow}
                        />
                    ) : null}

                    {buckets.tags.length ? (
                        <SectionCard title={t("adminEditorTopicsTags")} description={t("adminEditorTopicsTagsDesc")} testId="content-section-tags">
                            {buckets.tags.map((group) => (
                                <FieldBlock key={group.primary.key} field={group.primary} form={form} setField={setField} ctx={ctx} />
                            ))}
                        </SectionCard>
                    ) : null}

                    {buckets.links.length ? (
                        <SectionCard title={t("adminEditorLinksReferences")} description={t("adminEditorLinksReferencesDesc")} testId="content-section-links">
                            {buckets.links.map((group) => (
                                <FieldBlock key={group.primary.key} field={group.primary} form={form} setField={setField} ctx={ctx} />
                            ))}
                        </SectionCard>
                    ) : null}

                    {buckets.galleries.length ? (
                        <SectionCard title={t("adminEditorGalleries")} description={t("adminEditorGalleriesDesc")} testId="content-section-galleries">
                            {buckets.galleries.map((group) => (
                                <FieldBlock key={group.primary.key} field={group.primary} form={form} setField={setField} ctx={ctx} />
                            ))}
                        </SectionCard>
                    ) : null}
                </div>

                {/* Right: sticky inspector */}
                <div className="space-y-4 xl:sticky xl:top-36" data-testid="content-inspector">
                    {buckets.publish.length ? (
                        <SectionCard title={t("adminEditorPublishing")} testId="content-section-publish">
                            {buckets.publish.map((group) => (
                                <FieldBlock key={group.primary.key} field={group.primary} form={form} setField={setField} ctx={ctx} />
                            ))}
                        </SectionCard>
                    ) : null}

                    {buckets.media.length ? (
                        <SectionCard title={t("adminEditorFeaturedMedia")} testId="content-section-media">
                            {buckets.media.map((group) => (
                                <FieldBlock key={group.primary.key} field={group.primary} form={form} setField={setField} ctx={ctx} />
                            ))}
                        </SectionCard>
                    ) : null}

                    {buckets.classification.length ? (
                        <SectionCard title={t("adminEditorClassification")} testId="content-section-classification">
                            {buckets.classification.map((group) => (
                                <FieldBlock key={group.primary.key} field={group.primary} form={form} setField={setField} ctx={ctx} />
                            ))}
                        </SectionCard>
                    ) : null}

                    {buckets.private.length ? (
                        <SectionCard
                            title={t("adminEditorPrivateInternal")}
                            description={t("adminHidden")}
                            testId="content-section-private"
                        >
                            {buckets.private.map((group) => (
                                <FieldBlock key={group.primary.key} field={group.primary} form={form} setField={setField} ctx={ctx} />
                            ))}
                        </SectionCard>
                    ) : null}

                    {!isNew && routeId ? (
                        <AdminCard testId="content-revisions-panel">
                            <button
                                type="button"
                                onClick={() => setRevisionsOpen((v) => !v)}
                                aria-expanded={revisionsOpen}
                                className="flex min-h-11 w-full items-center justify-between text-left text-sm font-semibold text-[var(--tnl-heading)]"
                                data-testid="content-revisions-toggle"
                            >
                                <span className="inline-flex items-center gap-2">
                                    <History className="h-4 w-4" aria-hidden="true" />
                                    {t("adminContentRevisions")}
                                </span>
                                <span className="text-xs font-normal text-[var(--tnl-body)]">{revisionsOpen ? "−" : "+"}</span>
                            </button>
                            {revisionsOpen ? (
                                <div className="mt-3 space-y-2 border-t pt-3" style={{ borderColor: "var(--tnl-border)" }}>
                                    {revisionsLoading ? (
                                        <p role="status" className="text-xs text-[var(--tnl-body)]">{t("adminLoading")}</p>
                                    ) : revisionsError ? (
                                        <p role="alert" className="text-xs text-[var(--tnl-danger)]">{t("adminContentRevisionsLoadError")}</p>
                                    ) : (revisionsData?.items ?? []).length === 0 ? (
                                        <p className="text-xs text-[var(--tnl-body)]" data-testid="content-revisions-empty">{t("adminContentRevisionsEmpty")}</p>
                                    ) : (
                                        <ul className="space-y-2">
                                            {(revisionsData?.items ?? []).map((rev) => {
                                                const revTitle = String(rev[spec.titleField] ?? rev.title ?? rev.name ?? rev.id);
                                                const isDiffOpen = diffRevId === rev.id;
                                                const ignoreKeys = new Set(["id", "saved_at", "saved_by", "updated_at", "created_at", "doc_id", "resource"]);
                                                const formatDiffVal = (v: unknown) => {
                                                    if (v === null || v === undefined || v === "") return "—";
                                                    const raw = typeof v === "string" ? v : JSON.stringify(v);
                                                    return raw.length > 120 ? `${raw.slice(0, 117)}…` : raw;
                                                };
                                                const diffRows = isDiffOpen
                                                    ? [...new Set([...Object.keys(rev), ...Object.keys(form)])]
                                                        .filter((k) => !ignoreKeys.has(k))
                                                        .map((k) => ({ key: k, before: formatDiffVal(rev[k]), after: formatDiffVal(form[k]) }))
                                                        .filter((r) => r.before !== r.after)
                                                    : [];
                                                return (
                                                    <li key={rev.id} className="space-y-2 rounded-lg border p-2.5 text-xs" style={{ borderColor: "var(--tnl-border)" }} data-testid={`content-revision-${rev.id}`}>
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <div className="min-w-0">
                                                                <p className="truncate font-medium text-[var(--tnl-heading)]">{revTitle}</p>
                                                                <p className="text-[11px] text-[var(--tnl-body)]">
                                                                    {rev.saved_by || t("adminContentRevisionsUnknownAuthor")}
                                                                    {rev.saved_at ? ` · ${new Date(rev.saved_at).toLocaleString(dateLoc)}` : ""}
                                                                </p>
                                                            </div>
                                                            <div className="flex flex-wrap items-center gap-1.5">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setDiffRevId(isDiffOpen ? null : rev.id)}
                                                                    aria-expanded={isDiffOpen}
                                                                    className="tnl-btn tnl-btn-outline min-h-11 px-2.5 text-xs"
                                                                    data-testid={`content-revision-compare-${rev.id}`}
                                                                >
                                                                    {t(isDiffOpen ? "adminEditorRevHideDiff" : "adminEditorRevCompare")}
                                                                </button>
                                                                {canEditContent ? (
                                                                    <ConfirmButton
                                                                        label={t("adminContentRevisionsRestore")}
                                                                        confirmLabel={t("adminConfirm")}
                                                                        question={t("adminContentRevisionsRestoreQuestion")}
                                                                        onConfirm={async () => { await restoreRevision.mutateAsync(rev.id); }}
                                                                        testId={`content-revision-restore-${rev.id}`}
                                                                    />
                                                                ) : null}
                                                            </div>
                                                        </div>
                                                        {isDiffOpen ? (
                                                            <div className="rounded-md border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-2.5 space-y-2" data-testid={`content-revision-diff-${rev.id}`}>
                                                                {diffRows.length === 0 ? (
                                                                    <p className="text-[11px] text-[var(--tnl-muted)]">{t("adminEditorRevNoDiff")}</p>
                                                                ) : (
                                                                    diffRows.slice(0, 12).map((row) => (
                                                                        <div key={row.key} className="space-y-1 border-b border-[var(--tnl-border)] pb-2 last:border-0 last:pb-0 font-mono text-[11px]">
                                                                            <p className="font-semibold text-[var(--tnl-heading)]">{row.key}</p>
                                                                            <p className="rounded px-1.5 py-0.5 break-words" style={{ background: "color-mix(in srgb, var(--tnl-danger) 12%, transparent)", color: "var(--tnl-danger)" }}>
                                                                                − {row.before}
                                                                            </p>
                                                                            <p className="rounded px-1.5 py-0.5 break-words" style={{ background: "color-mix(in srgb, var(--gsm-emerald) 14%, transparent)", color: "var(--tnl-emerald-text, var(--gsm-emerald))" }}>
                                                                                + {row.after}
                                                                            </p>
                                                                        </div>
                                                                    ))
                                                                )}
                                                            </div>
                                                        ) : null}
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </div>
                            ) : null}
                        </AdminCard>
                    ) : null}
                </div>
            </div>

            {/* Modal: Preview as Visitor */}
            <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
                <DialogContent size="xl" className="cms-preview-modal max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0" data-testid="content-preview-modal">
                    <div className="flex flex-wrap items-center justify-between border-b px-6 py-4 bg-[var(--tnl-surface)]" style={{ borderColor: "var(--tnl-border)" }}>
                        <div className="flex items-center gap-3">
                            <DialogTitle className="text-base font-semibold text-[var(--tnl-heading)]">{interfaceLocale === "id" ? "Pratinjau halaman" : "Page preview"}</DialogTitle>
                            <span className="rounded bg-[var(--muted)] px-2 py-0.5 text-xs text-[var(--tnl-body)] font-mono">
                                /{resource === "events" ? "activity/events" : resource}/{String(form.slug || routeId || "preview")}
                            </span>
                        </div>
                        <div className="cms-preview-controls flex flex-wrap items-center gap-2">
                            <div className="inline-flex flex-wrap items-center rounded-lg border border-[var(--tnl-border)] p-1">
                                <button
                                    type="button"
                                    onClick={() => { setPreviewDevice("desktop"); setCustomPreviewWidth(null); }}
                                    aria-pressed={previewDevice === "desktop"}
                                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                                        previewDevice === "desktop" ? "bg-[var(--tnl-action-bg)] text-[var(--tnl-action-fg)]" : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                    }`}
                                    data-testid="content-preview-device-desktop"
                                >
                                    <Monitor className="h-3.5 w-3.5" /> {t("adminEditorDesktopLabel")}
                                </button>
                                <button type="button" onClick={() => { setPreviewDevice("tablet"); setCustomPreviewWidth(null); }} aria-pressed={previewDevice === "tablet"}
                                    className={`inline-flex min-h-11 items-center rounded-md px-3 text-xs font-medium transition-colors ${previewDevice === "tablet" ? "bg-[var(--tnl-action-bg)] text-[var(--tnl-action-fg)]" : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"}`}
                                    data-testid="content-preview-device-tablet">Tablet</button>
                                <button
                                    type="button"
                                    onClick={() => { setPreviewDevice("mobile"); setCustomPreviewWidth(null); }}
                                    aria-pressed={previewDevice === "mobile"}
                                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                                        previewDevice === "mobile" ? "bg-[var(--tnl-action-bg)] text-[var(--tnl-action-fg)]" : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                    }`}
                                    data-testid="content-preview-device-mobile"
                                >
                                    <Smartphone className="h-3.5 w-3.5" /> {t("adminEditorMobileLabel")}
                                </button>
                            </div>
                            <label className="hidden lg:inline-flex items-center gap-2 rounded-lg border border-[var(--tnl-border)] px-2.5 h-11 text-[11px] font-mono text-[var(--tnl-muted)]">
                                <span>{t("adminEditorPreviewWidth")}</span>
                                <input
                                    type="range"
                                    min={360}
                                    max={1280}
                                    step={10}
                                    value={customPreviewWidth ?? (previewDevice === "mobile" ? 390 : previewDevice === "tablet" ? 768 : 1120)}
                                    onChange={(e) => {
                                        const val = Number(e.target.value);
                                        setCustomPreviewWidth(val);
                                        setPreviewDevice(val <= 520 ? "mobile" : val <= 900 ? "tablet" : "desktop");
                                    }}
                                    aria-label={t("adminEditorPreviewWidth")}
                                    className="w-24 accent-[var(--tnl-green)]"
                                    data-testid="content-preview-width-slider"
                                />
                                <span className="tabular-nums w-11 text-right">{customPreviewWidth ?? (previewDevice === "mobile" ? 390 : previewDevice === "tablet" ? 768 : 1120)}px</span>
                            </label>
                            <div className="inline-flex items-center rounded-lg border border-[var(--tnl-border)] p-1">
                                <button
                                    type="button"
                                    onClick={() => setPreviewLang("en")}
                                    aria-pressed={previewLang === "en"}
                                    className={`inline-flex min-h-11 items-center rounded-md px-3 text-xs font-medium transition-colors ${
                                        previewLang === "en" ? "bg-[var(--tnl-action-bg)] text-[var(--tnl-action-fg)]" : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                    }`}
                                    data-testid="content-preview-lang-en"
                                >
                                    EN
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPreviewLang("id")}
                                    aria-pressed={previewLang === "id"}
                                    className={`inline-flex min-h-11 items-center rounded-md px-3 text-xs font-medium transition-colors ${
                                        previewLang === "id" ? "bg-[var(--tnl-action-bg)] text-[var(--tnl-action-fg)]" : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                    }`}
                                    data-testid="content-preview-lang-id"
                                >
                                    ID
                                </button>
                            </div>
                        </div>
                    </div>

                    {resource === "events" ? <div className="cms-event-preview-body" data-testid="content-preview-body">
                        <p className="cms-preview-notice">{interfaceLocale === "id" ? "Pratinjau tata letak. Formulir dinonaktifkan; ketersediaan tanggal dan kuota tetap dihitung server." : "Layout preview. Forms are disabled; date and capacity availability are calculated by the server."}</p>
                        <EventPortalPreview event={eventForPreview(toPayload(form, spec))} device={previewDevice} locale={previewLang} customWidth={customPreviewWidth} onClose={() => setPreviewOpen(false)} />
                    </div> : resource === "posts" ? <div className="cms-event-preview-body" data-testid="content-preview-body">
                        <p className="cms-preview-notice">{interfaceLocale === "id" ? "Pratinjau portal editorial langsung memakai gambar sampul atau hero kustom Anda." : "Live editorial portal preview using your cover image or custom hero artwork."}</p>
                        <ArticlePortalPreview post={postForPreview(toPayload(form, spec))} device={previewDevice} locale={previewLang} customWidth={customPreviewWidth} onClose={() => setPreviewOpen(false)} />
                    </div> : <div className="flex-1 overflow-y-auto p-6 bg-[var(--tnl-surface-2)]" data-testid="content-preview-body">
                        <div
                            style={customPreviewWidth ? { width: `${customPreviewWidth}px`, maxWidth: "100%" } : undefined}
                            className={customPreviewWidth ? "mx-auto rounded-xl border shadow-sm bg-[var(--card)] p-6 transition-[width] duration-150" : previewDevice === "mobile" ? "w-[390px] max-w-full mx-auto rounded-2xl border shadow-xl bg-[var(--card)] p-5 overflow-hidden transition-all" : "max-w-3xl mx-auto bg-[var(--card)] rounded-xl border p-8 shadow-sm"}
                        >
                            <div className="space-y-4">
                                <div className="text-xs uppercase font-mono tracking-wider text-[var(--tnl-muted)]">{t("adminEditorPreviewHeader").replace("{label}", spec.label)}</div>
                                <h1 className="tnl-h2 text-2xl font-bold">{title}</h1>
                                <p className="text-sm leading-relaxed text-[var(--tnl-body)]">
                                    {String(previewLang === "id" && form.description_id ? form.description_id : form.description || t("adminEditorPreviewFallback"))}
                                </p>
                            </div>
                        </div>
                    </div>}
                </DialogContent>
            </Dialog>
        </div>
    );
}
