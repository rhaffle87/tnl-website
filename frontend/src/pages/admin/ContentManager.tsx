// Generic content manager — LIST VIEW ONLY. One screen serves every content
// type. Fields are declared per resource so admins see plain-language labels,
// not raw JSON. The dedicated create/edit form lives in ContentEditor.tsx and
// is mounted on its own routes (/new and /:id).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Download, Link2, Plus, Search } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api/api";
import { useMe } from "@/lib/api/hooks";
import { canAccessScope } from "@/lib/auth/rbac";
import { useAdminLocale, useAdminT } from "@/lib/i18n/admin-i18n";
import { apiHref } from "@/lib/utils/utils";
import { AdminCard, AdminErrorBanner, AdminLoadMore, AdminPageHeader, adminError } from "@/pages/admin/AdminUI";
import { ADMIN_ACTION_BUTTON_CLASS, AdminActionMenu } from "@/components/admin/AdminActions";
import { ContentTableRow } from "@/components/admin/ContentTableRow";
import { Spinner } from "@/components/site/Primitives";
import { MEMBER_SOCIAL_PRESETS, POST_SEO_PRESETS, type RepeaterFieldSpec, type PresetKeyConfig } from "@/components/admin/repeaters";
import { CollectionsManager } from "@/components/admin/CollectionsManager";
import type { ListResponse, QualityIssue } from "@/lib/types/types";

export type FieldType =
    | "text"
    | "textarea"
    | "html"
    | "number"
    | "select"
    | "checkbox"
    | "tags"
    | "date"
    | "json"
    | "key_value"
    | "repeater"
    | "form_fields"
    | "member_multiselect"
    | "media"
    | "media_list";

export interface FieldSpec {
    key: string;
    label: string;
    type: FieldType;
    help?: string;
    placeholder?: string;
    options?: string[];
    group?: string;
    folder?: string;
    aspect?: "square" | "video" | "auto";
    accept?: "image" | "document" | "all";
    presetKeys?: PresetKeyConfig[];
    repeaterFields?: RepeaterFieldSpec[];
    itemTitleField?: string;
    itemSubtitleField?: string;
    emptyMessage?: string;
    addButtonLabel?: string;
}

export interface ResourceSpec {
    label: string;
    labelId?: string;
    help: string;
    helpId?: string;
    titleField: string;
    publishField: "status" | "published";
    fields: FieldSpec[];
}

const BILINGUAL = (key: string, label: string, type: FieldType = "text", help?: string): FieldSpec[] => [
    { key, label: `${label} (English)`, type, help },
    { key: `${key}_id`, label: `${label} (Bahasa Indonesia)`, type },
];

const EVENT_MODULE_FIELDS: RepeaterFieldSpec[] = [
    { key: "title", label: "Title (English)", type: "text", placeholder: "e.g. Introduction to Packet Tracer" },
    { key: "title_id", label: "Title (Bahasa Indonesia)", type: "text", placeholder: "e.g. Pengenalan Cisco Packet Tracer" },
    { key: "detail", label: "Detail (English)", type: "textarea", placeholder: "Syllabus topic details..." },
    { key: "detail_id", label: "Detail (Bahasa Indonesia)", type: "textarea", placeholder: "Rincian silabus..." },
    { key: "date", label: "Date (YYYY-MM-DD)", type: "text", placeholder: "e.g. 2026-11-28", width: "half" },
];

const EVENT_CONTACT_FIELDS: RepeaterFieldSpec[] = [
    { key: "name", label: "Name / Division", type: "text", placeholder: "e.g. Training Division, TNL" },
    { key: "email", label: "Email", type: "text", placeholder: "e.g. telconnetlab@gmail.com", width: "half" },
    { key: "phone", label: "Phone / WhatsApp", type: "text", placeholder: "e.g. +628****7890", width: "half" },
];

const EVENT_ACCEPTED_FIELDS: RepeaterFieldSpec[] = [
    { key: "name", label: "Full Name", type: "text", placeholder: "e.g. Maesiela P", width: "half" },
    { key: "nrp", label: "NRP / NIM", type: "text", placeholder: "e.g. 5028241051", width: "half" },
];

const MEDIA_ITEM_FIELDS: RepeaterFieldSpec[] = [
    { key: "url", label: "Photo / Asset", type: "media", folder: "events", aspect: "video" },
    { key: "alt", label: "Description / Alt text", type: "text", placeholder: "Short description of photo" },
];

const MEMBER_PROJECT_FIELDS: RepeaterFieldSpec[] = [
    { key: "title", label: "Project Title (English)", type: "text" },
    { key: "title_id", label: "Project Title (Bahasa Indonesia)", type: "text" },
    { key: "year", label: "Year", type: "text", placeholder: "e.g. 2025", width: "half" },
    { key: "role", label: "Role (English)", type: "text", placeholder: "e.g. Principal Investigator", width: "half" },
    { key: "role_id", label: "Role (Bahasa Indonesia)", type: "text", placeholder: "e.g. Ketua Peneliti", width: "half" },
    { key: "description", label: "Description (English)", type: "textarea" },
    { key: "description_id", label: "Description (Bahasa Indonesia)", type: "textarea" },
];

const PRACTICUM_RESOURCE_FIELDS: RepeaterFieldSpec[] = [
    { key: "title", label: "Resource Title", type: "text", placeholder: "e.g. Modul 01: Subnetting Guide (PDF)" },
    { key: "file_url", label: "File Attachment", type: "media", folder: "academic", accept: "all" },
    { key: "file_type", label: "File Format", type: "select", options: ["pdf", "pkt", "py", "zip", "docx", "other"], width: "half" },
];

const PRACTICUM_SHIFT_FIELDS: RepeaterFieldSpec[] = [
    { key: "day", label: "Day", type: "select", options: ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"], width: "half" },
    { key: "time_slot", label: "Time Slot", type: "text", placeholder: "e.g. 08:00 - 10:00 WIB", width: "half" },
    { key: "coordinator_name", label: "PIC / Assistant in Charge", type: "text", placeholder: "e.g. Daffa & Fathur" },
    { key: "quota", label: "Quota", type: "number", width: "half", defaultValue: 20 },
    { key: "room", label: "Room", type: "text", placeholder: "Ruang B-301", width: "half", defaultValue: "Ruang B-301" },
    { key: "notes", label: "Notes", type: "text", placeholder: "e.g. Shift A / B" },
];

export const RESOURCE_SPECS: Record<string, ResourceSpec> = {
    posts: {
        label: "News",
        labelId: "Berita",
        help: "News dispatches, publications, and blog articles. Cover images automatically drive the grandeur hero; fill both languages for the site switcher.",
        helpId: "Kabar berita, publikasi, dan artikel blog. Gambar sampul otomatis mengisi bagian utama; lengkapi kedua bahasa untuk pengalih bahasa.",
        titleField: "title",
        publishField: "status",
        fields: [
            ...BILINGUAL("title", "Title"),
            ...BILINGUAL("subtitle", "Hero subtitle / deck", "text", "Optional editorial subtitle shown below the hero headline. Falls back to the short summary."),
            ...BILINGUAL("excerpt", "Short summary", "textarea", "One or two sentences shown on the news cards and search previews."),
            ...BILINGUAL("body", "Article body", "html", "Basic formatting is allowed; anything unsafe is removed automatically."),
            { key: "slug", label: "URL slug", type: "text", placeholder: "auto-generated-from-title", help: "Custom URL under /news/<slug>. Leave blank to generate from the title." },
            {
                key: "category",
                label: "Category",
                type: "text",
                options: ["Announcement", "Research", "Publication", "Blog", "Activity Report", "Achievement", "Training", "Community Service"],
                placeholder: "e.g. Research, Publication, Blog, Announcement",
                help: "Pick a preset or type any custom category for news, publications, or blog dispatches.",
            },
            { key: "author", label: "Written by", type: "text", placeholder: "e.g. Telecommunication Network Laboratory" },
            { key: "published_at", label: "Publish date", type: "date", help: "Optional publish date (YYYY-MM-DD). Leave empty to set automatically when published." },
            { key: "source_label", label: "Reference / Publication button label", type: "text", placeholder: "e.g. Read paper on IEEE Xplore" },
            { key: "source_url", label: "Reference / Publication URL", type: "text", placeholder: "https://doi.org/... or https://ieeexplore.ieee.org/..." },
            { key: "cover_url", label: "Cover & default hero image", type: "media", folder: "posts", aspect: "video", help: "Shown on news cards and used automatically as the grandeur hero backdrop when no separate hero artwork is set." },
            { key: "cover_alt", label: "Cover image description", type: "text", help: "Required whenever there is a cover image." },
            { key: "hero_image", label: "Custom hero artwork (optional)", type: "media", folder: "posts", aspect: "video", help: "Optional wide backdrop specifically for the article hero. Leave empty to use the cover image." },
            { key: "hero_position", label: "Hero image focus", type: "select", options: ["center", "top", "bottom"] },
            { key: "portal_accent", label: "Hero accent palette", type: "select", options: ["sand", "sage", "pearl"] },
            { key: "gallery_images", label: "Gallery images", type: "media_list", folder: "posts", help: "Optional documentation photos displayed below the article body." },
            { key: "tags", label: "Tags", type: "tags", help: "Separate with commas." },
            { key: "seo", label: "Search & social preview", type: "key_value", presetKeys: POST_SEO_PRESETS, help: "Optional title, description and preview image for this article." },
            { key: "featured", label: "Featured article", type: "checkbox", help: "Highlight this article as a featured editorial dispatch." },
            { key: "status", label: "Status", type: "select", options: ["draft", "published"] },
        ],
    },
    members: {
        label: "Members",
        labelId: "Anggota",
        help: "Lecturers, researchers and the assistant team. Personal details stay private unless you allow them.",
        helpId: "Dosen pembina, peneliti, dan tim asisten. Data pribadi tetap terjaga kerahasiaannya kecuali Anda mengizinkannya tampil.",
        titleField: "name",
        publishField: "published",
        fields: [
            { key: "name", label: "Full name with titles", type: "text" },
            { key: "role", label: "Kind of member", type: "select", options: ["lecturer", "researcher", "assistant"] },
            { key: "position", label: "Position", type: "select", options: ["coordinator", "head", "vice", "staff", "member"] },
            { key: "position_label", label: "Position as written", type: "text", help: "For example “Head of Practicum”." },
            { key: "division", label: "Division", type: "select", options: ["BPH", "Academic", "Research", "Social", "Internal", "External"] },
            { key: "batch", label: "Batch", type: "text", help: "For example 2026/2027. Assistants only." },
            ...BILINGUAL("bio", "Short biography", "textarea"),
            ...BILINGUAL("quote", "Quote", "textarea", "Shown on the Head of Laboratory banner."),
            { key: "email_public", label: "Public email", type: "text" },
            { key: "photo_url", label: "Photo", type: "media", folder: "members", aspect: "square", help: "Profile photo of member or assistant." },
            { key: "photo_alt", label: "Photo description", type: "text" },
            { key: "expertise", label: "Areas of expertise", type: "tags", help: "Type and press Enter or comma." },
            { key: "social", label: "Profile links & Socials", type: "key_value", presetKeys: MEMBER_SOCIAL_PRESETS, help: "Add LinkedIn, Google Scholar, Scopus, SINTA, Instagram, GitHub, Website, etc." },
            { key: "projects", label: "Research Projects", type: "repeater", repeaterFields: MEMBER_PROJECT_FIELDS, itemTitleField: "title", itemSubtitleField: "year", addButtonLabel: "+ Add Research Project", emptyMessage: "No research projects listed." },
            { key: "is_head", label: "This person is the Head of Laboratory", type: "checkbox" },
            { key: "status", label: "Active or alumni", type: "select", options: ["active", "alumni"] },
            { key: "nim", label: "NIM / NRP (private)", type: "text" },
            { key: "show_nim", label: "Show NIM/NRP publicly", type: "checkbox" },
            { key: "email_personal", label: "Personal email (private)", type: "text" },
            { key: "phone", label: "Phone / WhatsApp (private)", type: "text" },
            { key: "birth_info", label: "Place & Date of Birth / TTL (private)", type: "text" },
            { key: "address", label: "Home address (private)", type: "textarea" },
            { key: "show_personal_email", label: "Show personal email publicly", type: "checkbox" },
            { key: "order", label: "Display order", type: "number" },
            { key: "published", label: "Visible on the website", type: "checkbox" },
        ],
    },
    events: {
        label: "Events & Programs",
        labelId: "Acara & Program",
        help: "Training, recruitment and workshops. Set the dates, media carousel, and the registration form here.",
        helpId: "Pelatihan, rekrutmen, dan lokakarya. Atur jadwal, galeri media, serta formulir pendaftaran di sini.",
        titleField: "title",
        publishField: "status",
        fields: [
            ...BILINGUAL("title", "Title"),
            { key: "type", label: "Kind", type: "select", options: ["training", "recruitment", "workshop", "practicum", "social", "open_house"] },
            ...BILINGUAL("description", "Description", "textarea"),
            { key: "cover_image", label: "Event poster", type: "media", folder: "events", aspect: "auto", help: "The complete poster appears below the hero. Keep its original proportions." },
            { key: "hero_image", label: "Hero artwork", type: "media", folder: "events", aspect: "video", help: "Use a wide image without text. Leave empty for the automatic network artwork." },
            { key: "hero_position", label: "Hero image focus", type: "select", options: ["center", "top", "bottom"] },
            { key: "portal_accent", label: "Portal accent", type: "select", options: ["sand", "sage", "pearl"] },
            { key: "gallery_images", label: "Gallery images", type: "media_list", folder: "events", help: "Posters and documentation photos. Several images become a carousel." },
            { key: "whatsapp_group_url", label: "Post-registration WhatsApp group URL", type: "text", help: "Official WhatsApp group invite link (https://chat.whatsapp.com/...) shown only in the confirmation screen and email after a successful registration." },
            { key: "start_date", label: "Starts on", type: "date" },
            { key: "end_date", label: "Ends on", type: "date" },
            { key: "reg_open_date", label: "Registration opens", type: "date" },
            { key: "registration_deadline", label: "Registration deadline", type: "date", help: "After this date the Register button closes automatically. Leave empty to close by capacity only." },
            { key: "registration_extended_deadline", label: "Extended registration deadline", type: "date" },
            ...BILINGUAL("registration_extended_note", "Extended registration note"),
            { key: "registration_open", label: "Registration open", type: "checkbox", help: "Untick to close registration manually, regardless of dates and capacity." },
            { key: "capacity", label: "Capacity", type: "number", help: "0 means no limit. Once full, registration automatically locks." },
            { key: "price", label: "Fee in rupiah", type: "number", help: "0 means free." },
            ...BILINGUAL("location", "Location"),
            { key: "modules", label: "Agenda & Modules", type: "repeater", repeaterFields: EVENT_MODULE_FIELDS, itemTitleField: "title", itemSubtitleField: "date", addButtonLabel: "+ Add Agenda / Module", emptyMessage: "No agenda or module items yet." },
            { key: "contacts", label: "Contact People", type: "repeater", repeaterFields: EVENT_CONTACT_FIELDS, itemTitleField: "name", itemSubtitleField: "phone", addButtonLabel: "+ Add Contact Person", emptyMessage: "No contact people listed." },
            { key: "form_fields", label: "Registration Form", type: "form_fields", help: "Visual builder for registration questions. Real-time preview available." },
            { key: "announcement_enabled", label: "Enable Selection Announcement Page", type: "checkbox", help: "Activate the post-registration NRP lookup & selection result page for this event." },
            ...BILINGUAL("announcement_title", "Announcement Page Title"),
            ...BILINGUAL("announcement_intro", "Announcement Intro", "textarea", "Brief guidance displayed above the NRP verification input."),
            ...BILINGUAL("announcement_accepted_headline", "Accepted Headline", "text", "Default: SELAMAT! / CONGRATULATIONS!"),
            ...BILINGUAL("announcement_accepted_subtitle", "Accepted Subtitle", "text", "Default: Kamu Dinyatakan Lolos Seleksi"),
            ...BILINGUAL("announcement_accepted_message", "Accepted Follow-Up Message", "textarea", "Welcome instructions, onboarding guidance, or next steps for accepted participants."),
            ...BILINGUAL("announcement_rejected_headline", "Not-Selected Headline", "text", "Default: Terima kasih sudah mendaftar"),
            ...BILINGUAL("announcement_rejected_subtitle", "Not-Selected Subtitle", "text", "Default: Mohon Maaf, Kamu Belum Lolos Seleksi"),
            ...BILINGUAL("announcement_rejected_message", "Not-Selected Appreciation Message", "textarea", "Warm closing note and encouragement for participants who were not selected."),
            { key: "announcement_whatsapp_url", label: "Accepted Participants WhatsApp Group Link", type: "text", help: "Private invite link (https://chat.whatsapp.com/...) revealed ONLY when a participant's NRP matches the accepted list." },
            { key: "announcement_accepted_list", label: "Accepted Participants (Private NRP List)", type: "repeater", repeaterFields: EVENT_ACCEPTED_FIELDS, itemTitleField: "name", itemSubtitleField: "nrp", addButtonLabel: "+ Add Accepted Participant", emptyMessage: "No accepted participants added yet." },
            { key: "announcement_next_steps", label: "Post-Selection Next Steps / Schedule", type: "repeater", repeaterFields: EVENT_MODULE_FIELDS, itemTitleField: "title", itemSubtitleField: "date", addButtonLabel: "+ Add Next Step", emptyMessage: "No post-selection schedule items yet." },
            { key: "status", label: "Status", type: "select", options: ["draft", "published"] },
        ],
    },
    activities: {
        label: "Activities",
        labelId: "Kegiatan",
        help: "The assistant team's recurring activities, shown as alternating rows.",
        helpId: "Kegiatan rutin tim asisten laboratorium yang ditampilkan secara bergantian.",
        titleField: "title",
        publishField: "published",
        fields: [
            ...BILINGUAL("title", "Title"),
            { key: "category", label: "Category", type: "select", options: ["social", "internal", "academic"] },
            ...BILINGUAL("description", "Description", "textarea"),
            { key: "date", label: "Date", type: "date" },
            { key: "cover_image", label: "Cover image", type: "media", folder: "events", aspect: "video", help: "Main banner image." },
            { key: "gallery_images", label: "Gallery images", type: "media_list", folder: "events", help: "Carousel images for this activity." },
            { key: "order", label: "Display order", type: "number" },
            { key: "published", label: "Visible on the website", type: "checkbox" },
        ],
    },
    projects: {
        label: "Projects",
        labelId: "Proyek & Riset",
        help: "Research and community projects. Statistics and funding claims must be verified before publishing.",
        helpId: "Proyek riset dan pengabdian masyarakat. Statistik dan klaim pendanaan wajib diverifikasi sebelum diterbitkan.",
        titleField: "title",
        publishField: "status",
        fields: [
            { key: "kind", label: "Kind", type: "select", options: ["rd", "social"] },
            ...BILINGUAL("title", "Title"),
            ...BILINGUAL("description", "Description", "textarea"),
            { key: "background", label: "Background", type: "textarea" },
            { key: "cluster", label: "Research cluster", type: "text" },
            { key: "focus", label: "Focus technology", type: "text" },
            { key: "year", label: "Year", type: "text" },
            { key: "location", label: "Location", type: "text" },
            { key: "participants", label: "Participants", type: "text" },
            { key: "tags", label: "Tags", type: "tags", help: "Type and press Enter or comma." },
            { key: "modules", label: "Modules", type: "repeater", repeaterFields: EVENT_MODULE_FIELDS, itemTitleField: "title", addButtonLabel: "+ Add Module", emptyMessage: "No project modules." },
            { key: "impact", label: "Impact & Milestones", type: "repeater", repeaterFields: EVENT_MODULE_FIELDS, itemTitleField: "title", addButtonLabel: "+ Add Milestone", emptyMessage: "No impact milestones." },
            { key: "images", label: "Project Photos", type: "repeater", repeaterFields: MEDIA_ITEM_FIELDS, itemTitleField: "alt", addButtonLabel: "+ Add Photo", folder: "general", emptyMessage: "No project photos." },
            { key: "is_testbed", label: "This is a testbed", type: "checkbox" },
            { key: "verified", label: "Details verified", type: "checkbox", help: "Tick only once someone has checked the facts." },
            { key: "verified_by", label: "Verified by (role)", type: "text" },
            { key: "verified_date", label: "Verified on", type: "date" },
            { key: "status", label: "Status", type: "select", options: ["draft", "published"] },
        ],
    },
    publications: {
        label: "Publications",
        labelId: "Publikasi",
        help: "Journal articles and conference papers from the laboratory.",
        helpId: "Artikel jurnal dan makalah konferensi ilmiah dari laboratorium.",
        titleField: "title",
        publishField: "status",
        fields: [
            { key: "title", label: "Title", type: "text" },
            { key: "authors", label: "Authors", type: "text" },
            { key: "linked_member_ids", label: "Linked Lab Members (Co-Authors)", type: "member_multiselect", help: "Select TNL lecturers, researchers, or assistants who are co-authors." },
            { key: "venue", label: "Journal or conference", type: "text" },
            { key: "year", label: "Year", type: "number" },
            { key: "ptype", label: "Kind", type: "select", options: ["journal", "conference", "book", "other"] },
            { key: "doi", label: "DOI", type: "text" },
            { key: "url", label: "Link", type: "text" },
            { key: "abstract", label: "Abstract", type: "textarea" },
            { key: "tags", label: "Tags", type: "tags", help: "Type with commas." },
            { key: "status", label: "Status", type: "select", options: ["draft", "published"] },
        ],
    },
    partners: {
        label: "Partners",
        labelId: "Mitra",
        help: "Organisations shown in the partner strip.",
        helpId: "Institusi dan organisasi yang ditampilkan pada deretan mitra laboratorium.",
        titleField: "name",
        publishField: "published",
        fields: [
            { key: "name", label: "Name", type: "text" },
            ...BILINGUAL("category", "Category label", "text", "Optional label shown below the partner name. Leave empty to hide."),
            { key: "url", label: "Website", type: "text" },
            { key: "logo_url", label: "Logo", type: "media", folder: "partners", aspect: "square", help: "Partner or institution logo." },
            { key: "order", label: "Display order", type: "number" },
            { key: "published", label: "Visible on the website", type: "checkbox" },
        ],
    },
    practicum: {
        label: "Training",
        labelId: "Pelatihan & Praktikum",
        help: "The laboratory training modules students follow, with downloadable resources and shift schedules.",
        helpId: "Modul praktikum dan pelatihan laboratorium lengkap dengan berkas unduhan serta jadwal shift.",
        titleField: "name",
        publishField: "published",
        fields: [
            { key: "code", label: "Module code", type: "text" },
            ...BILINGUAL("name", "Module name"),
            ...BILINGUAL("description", "Description", "textarea"),
            { key: "semester", label: "Semester", type: "text" },
            { key: "cover_image", label: "Cover image", type: "media", folder: "practicum", aspect: "video", help: "Preview image for practicum card." },
            { key: "gallery_images", label: "Gallery image links", type: "media_list", folder: "practicum", help: "Carousel images for this practicum module." },
            {
                key: "available_to_download",
                label: "Available to download",
                type: "checkbox",
                help: "Allow visitors to download module files on the website. When unchecked, download links stay hidden and visitors are asked to contact an assistant.",
            },
            {
                key: "resources",
                label: "Downloadable Resources (PDF/PKT/PY/ZIP)",
                type: "repeater",
                repeaterFields: PRACTICUM_RESOURCE_FIELDS,
                itemTitleField: "title",
                itemSubtitleField: "file_type",
                addButtonLabel: "+ Add Resource File",
                folder: "academic",
                emptyMessage: "No downloadable resources added.",
            },
            {
                key: "shifts",
                label: "Shift Schedules (B-301)",
                type: "repeater",
                repeaterFields: PRACTICUM_SHIFT_FIELDS,
                itemTitleField: "day",
                itemSubtitleField: "time_slot",
                addButtonLabel: "+ Add Shift Schedule",
                emptyMessage: "No shift schedules configured.",
            },
            { key: "order", label: "Display order", type: "number" },
            { key: "published", label: "Visible on the website", type: "checkbox" },
        ],
    },
    equipment: {
        label: "Lab Equipment",
        labelId: "Peralatan Lab",
        help: "Hardware, server clusters, SDRs and testing equipment in Room B-301.",
        helpId: "Perangkat keras, klaster server, SDR, dan alat ukur di Ruang B-301.",
        titleField: "name",
        publishField: "published",
        fields: [
            ...BILINGUAL("name", "Equipment name"),
            {
                key: "category",
                label: "Category",
                type: "text",
                options: ["server", "sdr", "networking", "optical", "test_tool", "VoIP & Telephony", "other"],
                placeholder: "e.g. server, sdr, VoIP & Telephony, 5G Testbed",
                help: "Pick a preset below or type any custom category name. Custom categories automatically appear as filter tabs on the website.",
            },
            {
                key: "category_id",
                label: "Category (Indonesian)",
                type: "text",
                placeholder: "Opsional: label kategori versi Bahasa Indonesia",
                help: "Optional Bahasa Indonesia label for custom categories. Leave empty to use the category name above.",
            },
            ...BILINGUAL("specs", "Technical specifications", "textarea", "Detailed hardware specs, RF coverage, ports, software integrations."),
            { key: "photo_url", label: "Photo", type: "media", folder: "equipment", aspect: "video", help: "Photo of equipment in room B-301." },
            { key: "photo_alt", label: "Photo description", type: "text" },
            { key: "gallery_images", label: "Gallery image links", type: "media_list", folder: "equipment", help: "Carousel images for this equipment." },
            { key: "quantity", label: "Quantity", type: "number" },
            {
                key: "location",
                label: "Location",
                type: "text",
                options: [
                    "Ruang B-301 · Lemari 1",
                    "Ruang B-301 · Lemari 2",
                    "Ruang B-301 · Lemari 3",
                    "Ruang B-301 (Server Rack 1)",
                    "Ruang B-301 (Network Rack 2)",
                ],
                placeholder: "e.g. Ruang B-301 · Lemari 1",
                help: "Pick a cabinet/rack preset or type a custom location. Locations with 'Lemari 1/2/3' feed the public cabinet quick-filters.",
            },
            {
                key: "status",
                label: "Operating status",
                type: "select",
                options: ["available", "in_use", "maintenance"],
            },
            { key: "serial_number", label: "Serial number (Internal / Private)", type: "text", help: "Hidden from public view." },
            { key: "asset_code", label: "ITS Asset Code (Internal / Private)", type: "text", help: "Hidden from public view." },
            { key: "internal_notes", label: "Internal maintainer notes (Private)", type: "textarea", help: "Hidden from public view." },
            { key: "order", label: "Display order", type: "number" },
            { key: "published", label: "Visible on the website", type: "checkbox" },
        ],
    },
};

export type Row = Record<string, unknown> & { id: string; issues?: QualityIssue[]; needs_review?: boolean };

export function emptyDraft(spec: ResourceSpec, allowDefaultPublish = true): Record<string, unknown> {
    const draft: Record<string, unknown> = {};
    for (const field of spec.fields) {
        if (field.type === "checkbox") draft[field.key] = field.key === "published" ? allowDefaultPublish : field.key === "registration_open";
        else if (field.type === "number") draft[field.key] = 0;
        else if (field.type === "tags" || field.type === "media_list" || field.type === "member_multiselect") draft[field.key] = [];
        else if (field.type === "media") draft[field.key] = "";
        else if (field.type === "key_value") draft[field.key] = {};
        else if (field.type === "repeater" || field.type === "form_fields") draft[field.key] = [];
        else if (field.type === "json") draft[field.key] = "";
        else if (field.type === "select" || (field.type === "text" && field.options?.length)) draft[field.key] = field.options?.[0] ?? "";
        else draft[field.key] = "";
    }
    return draft;
}

// Legacy image fields (poster_urls, documentation, images) are no longer edited
// separately; their URLs are surfaced in gallery_images and pruned server-side when removed.
function mergedGallery(row: Row): string[] {
    const urls: string[] = [];
    const push = (v: unknown) => {
        const s = typeof v === "string" ? v.trim() : "";
        if (s && !urls.includes(s)) urls.push(s);
    };
    const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []);
    asList(row.gallery_images).forEach(push);
    asList(row.poster_urls).forEach(push);
    for (const key of ["documentation", "images"]) {
        for (const item of asList(row[key])) push(typeof item === "object" && item ? (item as { url?: unknown }).url : item);
    }
    return urls;
}

export function toForm(row: Row, spec: ResourceSpec): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const field of spec.fields) {
        let value = row[field.key];
        if (field.key === "hero_position") value = value || "center";
        if (field.key === "portal_accent") value = value || "sand";
        if (field.key === "published_at" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) value = value.slice(0, 10);
        if (field.key === "registration_deadline" && !value) value = row.reg_close_date;
        if (field.key === "registration_open") value = row.registration_open !== false;
        if (field.key === "gallery_images" && (spec.label === RESOURCE_SPECS.events.label || spec.label === RESOURCE_SPECS.activities.label)) value = mergedGallery(row);
        if ((field.key === "whatsapp_group_url" || field.key === "announcement_whatsapp_url" || field.key === "announcement_accepted_list") && !Object.hasOwn(row, field.key)) continue;
        if (field.type === "tags" || field.type === "media_list") {
            out[field.key] = Array.isArray(value) ? value : (typeof value === "string" ? value.split(",").map((s) => s.trim()).filter(Boolean) : []);
        } else if (field.type === "media") {
            out[field.key] = String(value ?? "");
        } else if (field.type === "key_value") {
            out[field.key] = typeof value === "object" && value !== null ? value : {};
        } else if (field.type === "repeater" || field.type === "form_fields" || field.type === "member_multiselect") {
            out[field.key] = Array.isArray(value) ? value : [];
        } else if (field.type === "json") {
            out[field.key] = value === undefined ? "" : JSON.stringify(value, null, 2);
        } else if (field.type === "checkbox") {
            out[field.key] = Boolean(value);
        } else if (field.type === "number") {
            out[field.key] = typeof value === "number" ? value : 0;
        } else {
            out[field.key] = value ?? "";
        }
    }
    return out;
}

export function toPayload(
    form: Record<string, unknown>,
    spec: ResourceSpec,
    invalidJsonMessage?: (fieldLabel: string) => string,
): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const field of spec.fields) {
        if (!Object.hasOwn(form, field.key)) continue;
        const value = form[field.key];
        if (field.type === "tags") {
            const list = Array.isArray(value)
                ? value
                : String(value ?? "")
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean);
            out[field.key] = list;
        } else if (field.type === "media_list") {
            const list = Array.isArray(value)
                ? value
                : typeof value === "string"
                ? value.split(",").map((s) => s.trim()).filter(Boolean)
                : [];
            out[field.key] = list;
        } else if (field.type === "media") {
            out[field.key] = String(value ?? "").trim();
        } else if (field.type === "key_value") {
            if (typeof value === "string") {
                const text = value.trim();
                out[field.key] = text ? JSON.parse(text) : {};
            } else if (typeof value === "object" && value !== null) {
                out[field.key] = value;
            } else {
                out[field.key] = {};
            }
        } else if (field.type === "repeater" || field.type === "form_fields" || field.type === "member_multiselect") {
            if (typeof value === "string") {
                const text = value.trim();
                out[field.key] = text ? JSON.parse(text) : [];
            } else if (Array.isArray(value)) {
                out[field.key] = value;
            } else {
                out[field.key] = [];
            }
        } else if (field.type === "json") {
            const text = String(value ?? "").trim();
            if (!text) continue;
            try {
                out[field.key] = JSON.parse(text);
            } catch {
                throw new Error(invalidJsonMessage ? invalidJsonMessage(field.label) : `“${field.label}” is not valid. Check the brackets and commas.`);
            }
        } else if (field.type === "checkbox") {
            out[field.key] = Boolean(value);
        } else if (field.type === "number") {
            out[field.key] = Number(value) || 0;
        } else if (field.key === "published_at" || field.key === "slug") {
            const text = String(value ?? "").trim();
            out[field.key] = text || null;
        } else {
            out[field.key] = value ?? "";
        }
    }
    return out;
}

// Collections that carry a cover/photo for the thumbnail column.
const PHOTO_KEYS = ["photo_url", "cover_url", "cover_image", "logo_url"];

const EQUIPMENT_LOCATIONS = [
    { value: "", testId: "all", label: "All locations" },
    { value: "Lemari 1", testId: "lemari-1", label: "Lemari 1" },
    { value: "Lemari 2", testId: "lemari-2", label: "Lemari 2" },
    { value: "Lemari 3", testId: "lemari-3", label: "Lemari 3" },
] as const;

type StatusTab = "all" | "published" | "draft" | "needs_review";

// Backend caps a single content page at 200 rows; request smaller pages so the
// list can grow as the admin asks for more instead of silently truncating.
const CONTENT_PAGE_SIZE = 50;

function lastReportedTotal(pages: ListResponse<Row>[]): number | undefined {
    return pages.reduce<number | undefined>((total, page) => page.total ?? total, undefined);
}

export default function ContentManager() {
    const { resource = "posts" } = useParams<{ resource: string }>();
    return <ContentList key={resource} resource={resource} />;
}

function ContentList({ resource }: { resource: string }) {
    const spec = RESOURCE_SPECS[resource];
    const { locale } = useAdminLocale();
    const t = useAdminT();
    const qc = useQueryClient();
    const navigate = useNavigate();
    const { data: me } = useMe();
    const [params] = useSearchParams();
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [locationFilter, setLocationFilter] = useState("");
    const [tab, setTab] = useState<StatusTab>("all");
    const [selected, setSelected] = useState<string[]>([]);
    const [pendingIds, setPendingIds] = useState<string[]>([]);
    const pendingToggles = useRef<Set<string>>(new Set());
    const pendingDuplicates = useRef<Set<string>>(new Set());
    const [duplicatingIds, setDuplicatingIds] = useState<string[]>([]);
    const canDuplicateEvents = me?.active !== false && ["super_admin", "editor", "contributor"].includes(me?.role ?? "") && canAccessScope(me, "events");
    const meRole = me?.role;
    const scopeAllowed = canAccessScope(me, resource);
    const canCreateContent = (!meRole || ["super_admin", "editor", "contributor"].includes(meRole)) && scopeAllowed;
    const canPublishContent = (!meRole || ["super_admin", "editor"].includes(meRole)) && scopeAllowed;
    const canDeleteContent = (!meRole || ["super_admin", "editor"].includes(meRole)) && scopeAllowed;
    const listKey = ["admin", "content", resource, "list"] as const;

    const relinkMutation = useMutation({
        mutationFn: () => apiPost<{ ok: boolean; updated: number; total_with_links: number; total: number }>("/admin/publications/relink-authors"),
        onSuccess: (res) => {
            invalidate();
            toast.success(
                t("adminContentRelinkSuccess")
                    .replace("{scanned}", String(res.total))
                    .replace("{updated}", String(res.updated)),
            );
        },
        onError: (err) => toast.error(adminError(err, t("adminContentRelinkError"))),
    });

    const activeLocation = resource === "equipment" ? locationFilter : "";

    const { data, isLoading, error, isFetching, isFetchNextPageError, refetch, fetchNextPage, hasNextPage } = useInfiniteQuery({
        queryKey: activeLocation ? [...listKey, search, activeLocation, tab] : [...listKey, search, tab],
        initialPageParam: 0,
        queryFn: ({ pageParam }) => apiGet<ListResponse<Row>>(
            `/admin/content/${resource}?limit=${CONTENT_PAGE_SIZE}&offset=${pageParam}${search ? `&q=${encodeURIComponent(search)}` : ""}${activeLocation ? `&location=${encodeURIComponent(activeLocation)}` : ""}${tab !== "all" ? `&status=${tab}` : ""}`
        ),
        getNextPageParam: (lastPage, pages, lastOffset) => {
            const total = lastReportedTotal(pages);
            const loaded = pages.reduce((count, page) => count + page.items.length, 0);
            const more = total === undefined ? lastPage.items.length === CONTENT_PAGE_SIZE : loaded < total;
            return lastPage.items.length > 0 && more ? lastOffset + CONTENT_PAGE_SIZE : undefined;
        },
        retry: false,
        enabled: Boolean(spec),
    });

    // Debounce the search input: typing must not fire one request per keystroke.
    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchInput.trim()), 250);
        return () => clearTimeout(timer);
    }, [searchInput]);

    // Page caches are scoped to the resource, search, location, and server-side filter.
    const [selectionFilter, setSelectionFilter] = useState({ search, locationFilter, tab });
    if (selectionFilter.search !== search || selectionFilter.locationFilter !== locationFilter || selectionFilter.tab !== tab) {
        setSelectionFilter({ search, locationFilter, tab });
        setSelected([]);
    }

    const rows = useMemo(() => {
        const merged = new Map<string, Row>();
        for (const page of data?.pages ?? []) {
            for (const row of page.items) merged.set(row.id, row);
        }
        return Array.from(merged.values());
    }, [data]);
    const totalRows = lastReportedTotal(data?.pages ?? []);

    const isPublished = useCallback(
        (row: Row) => row.live_status !== undefined
            ? row.live_status === "published"
            : spec?.publishField === "published" ? Boolean(row.published) : row.status === "published",
        [spec?.publishField]
    );
    const selectedIds = useMemo(() => {
        const visibleIds = new Set(rows.map((row) => row.id));
        return new Set(selected.filter((id) => visibleIds.has(id)));
    }, [selected, rows]);
    if (selected.some((id) => !selectedIds.has(id))) {
        setSelected(selected.filter((id) => selectedIds.has(id)));
    }
    const allVisibleSelected = rows.length > 0 && rows.every((row) => selectedIds.has(row.id));
    const metaFor = useCallback((row: Row): string => {
        const candidates = ["authors", "venue", "year", "position_label", "role", "division", "category", "type", "kind", "start_date", "date", "location", "code", "semester"];
        const parts = candidates
            .map((k) => row[k])
            .filter((v) => v !== undefined && v !== null && String(v).trim() !== "")
            .map((v) => String(v))
            .slice(0, 3);
        if (resource === "equipment" && typeof row.quantity === "number" && row.quantity > 0) {
            parts.push(`${row.quantity} ${t(row.quantity === 1 ? "adminContentUnitSingular" : "adminContentUnitPlural")}`);
        }
        return parts.join(" · ");
    }, [resource, t]);

    const statusPatch = (willPublish: boolean): Partial<Row> =>
        spec?.publishField === "published"
            ? { published: willPublish }
            : { status: willPublish ? "published" : "draft" };

    const invalidateMeta = () => {
        void qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
        void qc.invalidateQueries({ queryKey: ["admin", "review-queue"] });
    };

    const invalidate = () => {
        void qc.invalidateQueries({ queryKey: ["admin", "content", resource] });
        invalidateMeta();
    };

    const resetContentPages = () => {
        qc.setQueriesData<InfiniteData<ListResponse<Row>>>({ queryKey: listKey }, (old) => old
            ? { ...old, pages: old.pages.slice(0, 1), pageParams: old.pageParams.slice(0, 1) }
            : old);
    };

    const updateCachedRow = (id: string, update: (row: Row) => Row, queryKey: readonly unknown[] = listKey) => {
        qc.setQueriesData<InfiniteData<ListResponse<Row>>>({ queryKey }, (old) => old
            ? { ...old, pages: old.pages.map((page) => ({ ...page, items: page.items.map((row) => row.id === id ? update(row) : row) })) }
            : old);
    };

    const deleteMutation = useMutation({
        mutationFn: (id: string) => apiDelete<{ ok: boolean }>(`/admin/content/${resource}/${id}`),
        onSuccess: (_res, id) => {
            // Restart pagination so deletions and records that shift across pages
            // are reconciled from the API rather than stale accumulated rows.
            resetContentPages();
            setSelected((prev) => prev.filter((selectedId) => selectedId !== id));
            invalidate();
            toast.success(t("adminContentDeletedToast"), {
                action: {
                    label: t("adminContentUndo"),
                    onClick: () => {
                        void apiPost(`/admin/content/${resource}/${id}/undo-delete`)
                            .then(() => {
                                resetContentPages();
                                invalidate();
                                toast.success(t("adminContentRestoredToast"));
                            })
                            .catch((e) => toast.error(adminError(e, t("adminContentRestoreError"))));
                    },
                },
            });
        },
        onError: (err) => toast.error(adminError(err, t("adminContentDeleteError"))),
    });

    const togglePublishMutation = useMutation({
        mutationFn: ({ id, willPublish }: { id: string; willPublish: boolean }) =>
            apiPut<Row>(`/admin/content/${resource}/${id}`, statusPatch(willPublish)),
        onMutate: async ({ id, willPublish }) => {
            await qc.cancelQueries({ queryKey: listKey });
            const previous = qc.getQueriesData<InfiniteData<ListResponse<Row>>>({ queryKey: listKey })
                .map(([queryKey, cached]) => [queryKey, cached?.pages.reduce<Row | undefined>(
                    (found, page) => page.items.find((row) => row.id === id) ?? found, undefined,
                )] as const);
            updateCachedRow(id, (row) => ({ ...row, ...statusPatch(willPublish), live_status: willPublish ? "published" : "draft", has_draft: false }));
            return { previous };
        },
        onSuccess: (saved, variables) => {
            updateCachedRow(variables.id, (row) => ({ ...row, ...saved }));
            invalidateMeta();
            toast.success(t(variables.willPublish ? "adminContentPublishedToast" : "adminContentDraftToast"));
        },
        onError: (err, variables, context) => {
            for (const [queryKey, previous] of context?.previous ?? []) {
                if (previous) updateCachedRow(variables.id, () => previous, queryKey);
            }
            toast.error(adminError(err, t("adminContentStatusError")));
        },
        onSettled: async (_res, _err, variables) => {
            pendingToggles.current.delete(variables.id);
            setPendingIds((prev) => prev.filter((id) => id !== variables.id));
            // A later toggle can cancel an earlier filtered refresh, even if it fails.
            if (pendingToggles.current.size === 0) {
                await qc.invalidateQueries({ queryKey: listKey, predicate: (query) => query.queryKey.at(-1) !== "all" });
            }
        },
    });

    const bulkMutation = useMutation({
        mutationFn: (action: string) => apiPost<{ updated: number; skipped: { title: string; reason: string }[] }>(`/admin/content/${resource}/bulk`, { ids: Array.from(selectedIds), action }),
        onSuccess: (res) => {
            resetContentPages();
            invalidate();
            setSelected([]);
            toast.success(t("adminContentBulkUpdated").replace("{count}", String(res.updated)));
            for (const skip of res.skipped ?? []) toast.error(`${skip.title}: ${skip.reason}`);
        },
        onError: (err) => toast.error(adminError(err, t("adminContentBulkError"))),
    });

    const duplicateMutation = useMutation({
        mutationFn: async (id: string) => {
            const draft = await apiPost<Row>(`/admin/content/events/${encodeURIComponent(id)}/duplicate`);
            if (typeof draft?.id !== "string" || !draft.id) throw new Error("Missing duplicate event ID.");
            return draft;
        },
        retry: false,
        onSuccess: (draft) => {
            // Refresh on return to the list, without replacing in-flight optimistic status changes.
            void qc.invalidateQueries({ queryKey: ["admin", "content", "events"], refetchType: "none" });
            invalidateMeta();
            toast.success(t("adminContentDuplicateSuccess"));
            navigate(`/admin/content/events/${encodeURIComponent(draft.id)}`);
        },
        onError: (err) => toast.error(adminError(err, t("adminContentDuplicateError"))),
        onSettled: (_draft, _err, id) => {
            pendingDuplicates.current.delete(id);
            setDuplicatingIds((previous) => previous.filter((pendingId) => pendingId !== id));
        },
    });

    // Backwards compatibility: the dashboard still deep-links to
    // /admin/content/:resource?edit=<id>. Forward it to the editor route.
    const legacyEditId = params.get("edit");
    const { mutate: publishItem } = togglePublishMutation;
    const { mutate: duplicateItem } = duplicateMutation;
    const { mutateAsync: deleteItem } = deleteMutation;
    const selectRow = useCallback((id: string, checked: boolean) => {
        setSelected((previous) => checked ? [...previous, id] : previous.filter((value) => value !== id));
    }, []);
    const toggleRow = useCallback((id: string, willPublish: boolean) => {
        if (pendingToggles.current.has(id)) return;
        pendingToggles.current.add(id);
        setPendingIds((previous) => [...previous, id]);
        publishItem({ id, willPublish });
    }, [publishItem]);
    const duplicateRow = useCallback((id: string) => {
        if (!canDuplicateEvents || pendingDuplicates.current.has(id)) return;
        pendingDuplicates.current.add(id);
        setDuplicatingIds((previous) => [...previous, id]);
        duplicateItem(id);
    }, [canDuplicateEvents, duplicateItem]);
    const deleteRow = useCallback((id: string) => deleteItem(id), [deleteItem]);

    if (spec && legacyEditId) {
        return <Navigate to={`/admin/content/${resource}/${legacyEditId}`} replace />;
    }

    if (resource === "collections") return <CollectionsManager />;
    if (!spec) {
        return (
            <div data-testid="content-unknown">
                <AdminPageHeader
                    title={t("adminContentUnknownType").replace(": {resource}", "")}
                    description={locale === "id" ? "Pilih tipe konten dari menu di sebelah kiri." : "Pick a content type from the menu on the left."}
                />
            </div>
        );
    }

    const photoKey = PHOTO_KEYS.find((k) => spec.fields.some((f) => f.key === k));

    const tabs: { id: StatusTab; label: string }[] = [
        { id: "all", label: t("adminAll") },
        { id: "published", label: t("adminPublished") },
        { id: "draft", label: t("adminDraft") },
        { id: "needs_review", label: t("adminContentNeedsReview") },
    ];

    const resourceLabel = locale === "id" && spec.labelId ? spec.labelId : spec.label;
    const resourceHelp = resource === "events"
        ? t("adminEventPortalAutomatic")
        : (locale === "id" && spec.helpId ? spec.helpId : spec.help);

    return (
        <div className="space-y-4" data-testid={`content-manager-${resource}`}>
            {me && !scopeAllowed ? (
                <div role="status" data-testid="content-scope-readonly-banner" className="rounded-xl border border-[var(--tnl-border)] bg-[var(--card)] px-4 py-3 text-sm text-[var(--tnl-body)]">
                    {t("adminScopeDenied")}
                </div>
            ) : null}
            <AdminPageHeader
                title={resourceLabel}
                description={resourceHelp}
                actions={
                    <>
                        {resource === "publications" ? (
                            <AdminActionMenu
                                label={t("adminMoreActions")}
                                testId="publications-more-actions"
                                items={[
                                    ...(canPublishContent ? [{
                                        id: "relink",
                                        label: relinkMutation.isPending ? t("adminContentRelinkRunning") : t("adminContentRelinkButton"),
                                        icon: Link2,
                                        disabled: relinkMutation.isPending,
                                        onSelect: () => relinkMutation.mutate(),
                                        testId: "publications-relink-button",
                                    }] : []),
                                    ...(canCreateContent ? [{
                                        id: "import",
                                        label: t("adminContentImportPapers"),
                                        icon: Download,
                                        to: "/admin/publications/import",
                                        testId: "publications-import-link",
                                    }] : []),
                                    {
                                        id: "export",
                                        label: t("adminContentExport"),
                                        href: apiHref(`/admin/content/${resource}/export/csv`),
                                        testId: "content-export-button",
                                    },
                                ]}
                            />
                        ) : (
                            <a href={apiHref(`/admin/content/${resource}/export/csv`)} className={ADMIN_ACTION_BUTTON_CLASS} data-testid="content-export-button">
                                {t("adminContentExport")}
                            </a>
                        )}
                        {canCreateContent ? (
                            <Link
                                to={`/admin/content/${resource}/new`}
                                className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm"
                                data-testid="content-add-button"
                            >
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                {t("adminContentAddNew")}
                            </Link>
                        ) : null}
                    </>
                }
                testId={`content-header-${resource}`}
            />

            {/* One-row filter bar: status tabs + search + bulk actions */}
            <div className="flex flex-wrap items-center gap-3" data-testid="content-filter-bar">
                <div
                    className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[var(--tnl-border)] bg-[var(--card)] p-1"
                >
                    {tabs.map((t) => {
                        const active = tab === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                    setTab(t.id);
                                    setSelected([]); // a hidden row must never survive a filter switch
                                }}
                                aria-pressed={active}
                                className={`min-h-11 min-w-11 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                                    active
                                        ? "bg-[var(--tnl-green)] text-[var(--primary-foreground)]"
                                        : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                }`}
                                data-testid={`content-tab-${t.id}`}
                            >
                                {t.label}{active && totalRows !== undefined && !error ? ` (${totalRows})` : ""}
                            </button>
                        );
                    })}
                </div>

                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    <div className="relative flex-1 sm:flex-none">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--tnl-body)]" aria-hidden="true" />
                        <input
                            type="search"
                            value={searchInput}
                            onChange={(e) => {
                                setSearchInput(e.target.value);
                                setSelected([]);
                            }}
                            placeholder={`${t("adminSearch")} ${resourceLabel.toLowerCase()}...`}
                            className="tnl-field w-full pl-9 sm:w-72"
                            aria-label={t("adminSearch")}
                            data-testid="content-search-input"
                        />
                    </div>
                    {tab !== "all" || searchInput.trim() || locationFilter ? (
                        <button
                            type="button"
                            className={ADMIN_ACTION_BUTTON_CLASS}
                            data-testid="content-clear-filters"
                            onClick={() => {
                                setTab("all");
                                setSearchInput("");
                                setSearch("");
                                setLocationFilter("");
                                setSelected([]);
                            }}
                        >
                            {t("adminClearFilters") ?? "Clear filters"}
                        </button>
                    ) : null}
                </div>

                {resource === "equipment" ? (
                    <div
                        className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[var(--tnl-border)] bg-[var(--card)] p-1"
                        role="group"
                        aria-label={t("adminContentFilterLocationAria")}
                        data-testid="content-location-filters"
                    >
                        {EQUIPMENT_LOCATIONS.map((loc) => {
                            const active = locationFilter === loc.value;
                            return (
                                <button
                                    key={loc.testId}
                                    type="button"
                                    onClick={() => {
                                        setLocationFilter(loc.value);
                                        setSelected([]);
                                    }}
                                    aria-pressed={active}
                                    className={`min-h-11 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                                        active
                                            ? "bg-[var(--tnl-green)] text-[var(--primary-foreground)]"
                                            : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                    }`}
                                    data-testid={`content-location-filter-${loc.testId}`}
                                >
                                    {loc.value === "" ? t("adminContentAllLocations") : loc.label}
                                </button>
                            );
                        })}
                    </div>
                ) : null}

                {selectedIds.size && (canPublishContent || canDeleteContent) ? (
                    <div
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--tnl-border)] bg-[var(--tnl-surface)] px-3 py-2"
                        data-testid="content-bulk-bar"
                    >
                        <span className="text-sm text-[var(--tnl-tan-text)]">
                            {selectedIds.size} {t("adminSelected")}
                        </span>
                        {canPublishContent ? (
                            <>
                                <button type="button" onClick={() => bulkMutation.mutate("publish")} disabled={bulkMutation.isPending} className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" data-testid="bulk-publish-button">
                                    {t("adminPublish")}
                                </button>
                                <button type="button" onClick={() => bulkMutation.mutate("unpublish")} disabled={bulkMutation.isPending} className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" data-testid="bulk-unpublish-button">
                                    {t("adminUnpublish")}
                                </button>
                            </>
                        ) : null}
                        {canDeleteContent ? (
                            <AdminActionMenu
                                label={t("adminMoreActions")}
                                testId="bulk-actions-menu"
                                disabled={bulkMutation.isPending}
                                items={[{
                                    id: "delete",
                                    label: t("adminDelete"),
                                    danger: true,
                                    separatorBefore: true,
                                    confirm: {
                                        confirmLabel: t("adminDeleteThem"),
                                        question: `${t("adminDelete")} ${selectedIds.size} ${t("adminItems")}?`,
                                    },
                                    onSelect: () => bulkMutation.mutateAsync("delete"),
                                    testId: "bulk-delete-button",
                                }]}
                            />
                        ) : null}
                    </div>
                ) : null}
            </div>

            {tab === "draft" ? <p className="text-xs text-[var(--tnl-body)]">{t("adminContentDraftFilterHelp")}</p> : null}
            {error ? (
                <AdminErrorBanner
                    testId="content-list-error"
                    message={adminError(error, t("adminContentLoadError"))}
                    onRetry={() => void (isFetchNextPageError ? fetchNextPage() : refetch())}
                />
            ) : null}
            {isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : rows.length === 0 ? (
                !error ? <AdminCard>
                    <p className="text-sm text-[var(--tnl-body)]" data-testid="content-empty">
                        {tab !== "all" || search || Boolean(locationFilter)
                            ? t("adminContentNoFilterMatch")
                            : t("adminContentEmptyCreate")}
                    </p>
                </AdminCard> : null
            ) : (
                <AdminCard>
                    <div className="cms-content-table-region overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-link)]" role="region" aria-label={spec.label} tabIndex={0}>
                    <table className="cms-content-table w-full min-w-[40rem] text-sm" data-sticky-actions="" data-testid="content-table" aria-busy={isFetching}>
                        <thead>
                            <tr className="text-left text-[var(--tnl-tan-text)]">
                                <th scope="col" className="w-12 pr-3 font-semibold">
                                    <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                                        <input
                                            type="checkbox"
                                            aria-label={t("adminContentSelectAll")}
                                            checked={allVisibleSelected}
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    setSelected((s) => Array.from(new Set([...s, ...rows.map((r) => r.id)])));
                                                } else {
                                                    const visibleIds = new Set(rows.map((r) => r.id));
                                                    setSelected((s) => s.filter((id) => !visibleIds.has(id)));
                                                }
                                            }}
                                            data-testid="content-select-all"
                                        />
                                    </label>
                                </th>
                                {photoKey ? <th scope="col" className="cms-media-column w-16 pr-4 font-semibold">{t("adminContentColPreview")}</th> : null}
                                <th scope="col" className="pr-4 font-semibold">{t("adminContentColTitle")}</th>
                                <th scope="col" className="w-40 pr-4 font-semibold">{t("adminContentColStatus")}</th>
                                <th scope="col" className="w-px whitespace-nowrap text-center font-semibold">{t("adminContentColActions")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <ContentTableRow
                                    key={row.id}
                                    row={row}
                                    resource={resource}
                                    title={String(row[spec.titleField] ?? t("adminContentUntitled"))}
                                    meta={metaFor(row)}
                                    photoKey={photoKey}
                                    thumb={photoKey ? String(row[photoKey] ?? "") : ""}
                                    published={isPublished(row)}
                                    selected={selectedIds.has(row.id)}
                                    pending={pendingIds.includes(row.id)}
                                    duplicating={duplicatingIds.includes(row.id)}
                                    canDuplicateEvents={canDuplicateEvents}
                                    canEdit={canCreateContent}
                                    canPublish={canPublishContent}
                                    canDelete={canDeleteContent}
                                    onSelect={selectRow}
                                    onToggle={toggleRow}
                                    onDuplicate={duplicateRow}
                                    onDelete={deleteRow}
                                />
                            ))}
                        </tbody>
                    </table>
                    </div>
                </AdminCard>
            )}
            <AdminLoadMore
                shown={rows.length}
                total={totalRows}
                loading={isFetching}
                hasMore={Boolean(data) && hasNextPage}
                announceCount
                countReady={Boolean(data)}
                onMore={() => {
                    if (isFetching) return;
                    setSelected([]); // page change is a filter change too
                    void fetchNextPage({ cancelRefetch: false });
                }}
                testId="load-more-content"
                countTestId="content-count"
            />
        </div>
    );
}
