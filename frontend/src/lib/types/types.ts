// Hand-written mirrors of the backend Pydantic models (backend/models/*.py).
// Nothing infers across the Python boundary — when a model changes, change its
// interface here in the same edit.

export interface MemberSocial {
  scholar?: string | null;
  sinta?: string | null;
  scopus?: string | null;
  instagram?: string | null;
  linkedin?: string | null;
  github?: string | null;
  cv_url?: string | null;
}

export interface MemberProject {
  title: string;
  title_id?: string | null;
  year?: string | null;
  role?: string | null;
  role_id?: string | null;
  funding?: string | null;
  description?: string | null;
  description_id?: string | null;
}

export interface Member {
  id: string;
  name: string;
  title_prefix?: string | null;
  role: string;
  position?: string | null;
  position_label?: string | null;
  position_label_id?: string | null;
  division?: string | null;
  division_id?: string | null;
  batch?: string | null;
  bio?: string | null;
  bio_id?: string | null;
  email_public?: string | null;
  email_personal?: string | null;
  phone?: string | null;
  nim?: string | null;
  birth_info?: string | null;
  address?: string | null;
  show_nim: boolean;
  show_personal_email: boolean;
  photo_url?: string | null;
  photo_alt?: string | null;
  expertise: string[];
  social: MemberSocial;
  projects?: MemberProject[];
  is_head: boolean;
  quote?: string | null;
  quote_id?: string | null;
  status: string;
  order: number;
  published: boolean;
  needs_review: boolean;
  issues: QualityIssue[];
  created_at: string;
  updated_at: string;
}

export interface QualityIssue {
  field: string;
  severity: "error" | "warning" | "info";
  code: string;
  message: string;
  hint?: string;
}

export interface PostSEO {
  title?: string | null;
  description?: string | null;
  og_image_url?: string | null;
}

export interface Post {
  id: string;
  title: string;
  title_id?: string | null;
  subtitle?: string | null;
  subtitle_id?: string | null;
  slug?: string | null;
  excerpt?: string | null;
  excerpt_id?: string | null;
  body: string;
  body_id: string;
  category: string;
  tags: string[];
  cover_url?: string | null;
  cover_alt?: string | null;
  hero_image?: string | null;
  hero_position?: "center" | "top" | "bottom";
  portal_accent?: "sand" | "sage" | "pearl";
  gallery_images?: string[];
  source_url?: string | null;
  source_label?: string | null;
  featured?: boolean;
  author?: string | null;
  status: string;
  published_at?: string | null;
  seo: PostSEO;
  needs_review: boolean;
  issues: QualityIssue[];
  created_at: string;
  updated_at: string;
  related?: Post[];
}

export interface EventModule {
  title: string;
  title_id?: string | null;
  detail?: string | null;
  detail_id?: string | null;
  date?: string | null;
}

export interface EventContact {
  name: string;
  phone?: string | null;
  email?: string | null;
}

export interface FormField {
  type: string;
  label: string;
  label_id?: string | null;
  required: boolean;
  options: string[];
  options_id?: string[];
  show_if_field?: string | null;
  show_if_value?: string | null;
  section?: "auto" | "details" | "responses" | "documents";
}

export interface MediaItemRef {
  url: string;
  alt: string;
}

export interface AcceptedParticipant {
  name: string;
  nrp: string;
}

export interface EventAnnouncementCheckResult {
  status: "accepted" | "not_selected";
  nrp: string;
  name?: string | null;
  event_title: string;
  event_title_id?: string | null;
  headline: string;
  headline_id?: string | null;
  subtitle: string;
  subtitle_id?: string | null;
  message?: string | null;
  message_id?: string | null;
  whatsapp_group_url?: string;
  next_steps?: EventModule[];
}

export interface LabEvent {
    registration_policy?: {
        revision: string;
        notice: Record<"en" | "id", { label: string; detail: string }>;
    };
  id: string;
  title: string;
  title_id?: string | null;
  slug?: string | null;
  type: string;
  description: string;
  description_id: string;
  cover_image?: string | null;
  hero_image?: string | null;
  hero_position?: "center" | "top" | "bottom";
  portal_accent?: "sand" | "sage" | "pearl";
  poster_urls: string[];
  gallery_images?: string[];
  whatsapp_group_url?: string | null;
  documentation: MediaItemRef[];
  start_date?: string | null;
  end_date?: string | null;
  reg_open_date?: string | null;
  reg_close_date?: string | null;
  registration_deadline?: string | null;
  registration_extended_deadline?: string | null;
  registration_extended_note?: string | null;
  registration_extended_note_id?: string | null;
  registration_open?: boolean;
  capacity: number;
  price: number;
  location?: string | null;
  location_id?: string | null;
  modules: EventModule[];
  contacts: EventContact[];
  form_fields: FormField[];
  announcement_enabled?: boolean;
  announcement_title?: string | null;
  announcement_title_id?: string | null;
  announcement_intro?: string | null;
  announcement_intro_id?: string | null;
  announcement_accepted_headline?: string | null;
  announcement_accepted_headline_id?: string | null;
  announcement_accepted_subtitle?: string | null;
  announcement_accepted_subtitle_id?: string | null;
  announcement_accepted_message?: string | null;
  announcement_accepted_message_id?: string | null;
  announcement_rejected_headline?: string | null;
  announcement_rejected_headline_id?: string | null;
  announcement_rejected_subtitle?: string | null;
  announcement_rejected_subtitle_id?: string | null;
  announcement_rejected_message?: string | null;
  announcement_rejected_message_id?: string | null;
  announcement_whatsapp_url?: string | null;
  announcement_accepted_list?: AcceptedParticipant[];
  announcement_next_steps?: EventModule[];
  status: string;
  needs_review: boolean;
  issues: QualityIssue[];
  created_at: string;
  updated_at: string;
  // Computed server-side:
  registration_unavailable?: boolean;
  registration_state?: "open" | "not_yet_open" | "closed_manual" | "closed_deadline" | "closed_event" | "full";
  event_status?: "upcoming" | "ongoing" | "past";
  server_today?: string;
  reg_status?: "open" | "upcoming" | "closed" | "past" | "full";
  seats_left?: number | null;
  spots_left?: number | null;
  registered_count?: number;
  is_full?: boolean;
  is_deadline_passed?: boolean;
  is_registration_extended?: boolean;
  original_registration_deadline?: string | null;
  effective_registration_deadline?: string | null;
  registration_closed?: boolean;
  closed_reason?: "full" | "deadline" | "closed" | "upcoming" | "past" | null;
  waitlist_open?: boolean;
}

export interface Activity {
  id: string;
  title: string;
  title_id?: string | null;
  category: string;
  description: string;
  description_id: string;
  cover_image?: string | null;
  gallery_images?: string[];
  date?: string | null;
  images: MediaItemRef[];
  order: number;
  published: boolean;
  needs_review: boolean;
  issues: QualityIssue[];
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  kind: string;
  title: string;
  title_id?: string | null;
  year?: string | null;
  location?: string | null;
  location_id?: string | null;
  participants?: string | null;
  focus?: string | null;
  focus_id?: string | null;
  description: string;
  description_id: string;
  background: string;
  background_id?: string | null;
  modules: EventModule[];
  impact: EventModule[];
  images: MediaItemRef[];
  cluster?: string | null;
  tags: string[];
  is_testbed: boolean;
  status: string;
  verified: boolean;
  verified_by?: string | null;
  verified_date?: string | null;
  needs_review: boolean;
  issues: QualityIssue[];
  created_at: string;
  updated_at: string;
}

export interface Publication {
  id: string;
  title: string;
  title_id?: string | null;
  authors?: string | null;
  venue?: string | null;
  year?: number | null;
  ptype: string;
  url?: string | null;
  doi?: string | null;
  abstract: string;
  abstract_id?: string | null;
  tags: string[];
  linked_member_ids?: string[];
  linked_members?: { id: string; name: string; role: string; division?: string | null }[];
  status: string;
  needs_review: boolean;
  issues: QualityIssue[];
  created_at: string;
  updated_at: string;
}

export interface Partner {
  id: string;
  name: string;
  url?: string | null;
  logo_url?: string | null;
  category?: string | null;
  category_id?: string | null;
  order: number;
  published: boolean;
  needs_review: boolean;
  issues: QualityIssue[];
  created_at: string;
  updated_at: string;
}

export interface PracticumResource {
  id?: string;
  title: string;
  title_id?: string | null;
  /** Undefined when module downloads are restricted (anonymous / viewer / API key). */
  file_url?: string;
  file_type?: string;
  size_bytes?: number | null;
  updated_at?: string;
}

export interface PracticumShift {
  id?: string;
  day: string;
  time_slot: string;
  coordinator_name: string;
  quota?: number;
  room?: string;
  notes?: string | null;
}

export interface PracticumModule {
  id: string;
  code?: string | null;
  name: string;
  name_id?: string | null;
  description: string;
  description_id: string;
  cover_image?: string | null;
  gallery_images?: string[];
  semester?: string | null;
  semester_id?: string | null;
  available_to_download?: boolean;
  resources?: PracticumResource[];
  shifts?: PracticumShift[];
  /** True when the current session may download module files (assistant roles and above). */
  can_access_modules?: boolean;
  /** True when module URLs / shift schedules were stripped by the redaction layer. */
  resources_restricted?: boolean;
  resources_count?: number;
  shifts_count?: number;
  order: number;
  published: boolean;
  needs_review: boolean;
  issues: QualityIssue[];
  created_at: string;
  updated_at: string;
}

export interface Equipment {
  id: string;
  name: string;
  name_id?: string | null;
  category: "server" | "sdr" | "networking" | "optical" | "test_tool" | "other" | string;
  category_id?: string | null;
  specs: string;
  specs_id?: string | null;
  photo_url?: string | null;
  photo_alt?: string | null;
  gallery_images?: string[];
  quantity: number;
  location: string;
  location_id?: string | null;
  status: "available" | "in_use" | "maintenance" | string;
  serial_number?: string | null;
  asset_code?: string | null;
  internal_notes?: string | null;
  order: number;
  published: boolean;
  needs_review?: boolean;
  issues?: QualityIssue[];
  created_at: string;
  updated_at: string;
}

export interface Block {
  id: string;
  type: string;
  props: Record<string, unknown>;
  hidden: boolean;
}

export interface PageRevisionBrief {
  id: string;
  saved_at: string;
  saved_by: string;
  title: string;
  block_count: number;
}

export interface PageDoc {
  id: string;
  slug: string;
  title: string;
  title_id?: string | null;
  meta_description?: string | null;
  meta_description_id?: string | null;
  blocks: Block[];
  status: string;
  is_system: boolean;
  revisions?: PageRevisionBrief[];
  needs_review: boolean;
  issues: QualityIssue[];
  created_at: string;
  updated_at: string;
}

export interface ContactInfo {
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  address_id?: string | null;
  room: string;
  maps_url?: string | null;
}

export interface SocialLinks {
  instagram?: string | null;
  youtube?: string | null;
  linkedin?: string | null;
  github?: string | null;
}

export interface SeoDefaults {
  title_template: string;
  title_template_id?: string | null;
  default_description?: string | null;
  default_description_id?: string | null;
  og_image_url?: string | null;
}

export interface FocusArea {
  name: string;
  name_id?: string | null;
}

export interface AnnouncementSettings {
  enabled: boolean;
  /** Missing source follows the latest published event; manual uses the copy below. */
  source?: "latest_event" | "manual";
  title?: string | null;
  title_id?: string | null;
  body?: string | null;
  body_id?: string | null;
  /** Manual CTA. An empty label follows the target's registration availability. */
  cta_label?: string | null;
  cta_label_id?: string | null;
  url?: string | null;
  /** "modal" blocks the page; "card" floats without intercepting scroll or clicks. */
  style?: "modal" | "card";
  version: number;
}

export interface ThemeTokens {
  color_black: string;
  color_tan: string;
  color_tan_text: string;
  color_green: string;
  color_green_hover: string;
  color_surface: string;
  color_border: string;
  color_body: string;
  font_heading: string;
  font_body: string;
  radius_card: number;
  radius_button: number;
  section_spacing: number;
  // Semantic GSM tokens for cross-period sustainability
  primary_color?: string;
  emerald_color?: string;
  obsidian_color?: string;
  accent_color?: string;
  accent_hover_color?: string;
  gsm_edition_label?: string;
}

export interface SiteSettings {
  id: string;
  site_title: string;
  site_title_id: string;
  short_name: string;
  logo_url?: string | null;
  logo_url_dark?: string | null;
  its_logo_url?: string | null;
  contact: ContactInfo;
  social: SocialLinks;
  seo: SeoDefaults;
  focus_areas: FocusArea[];
  language_default: string;
  analytics_snippet: string;
  web_vitals_enabled?: boolean;
  maintenance_mode: boolean;
  announcement: AnnouncementSettings;
  theme_tokens?: ThemeTokens;
  retention_days: number;
  updated_at: string;
  server_today?: string;
}

export interface PublicStats {
  lecturers: number;
  assistants: number;
  research_tracks: number;
  room: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "super_admin" | "editor" | "contributor" | "registrar" | "viewer";
  divisions: string[];
  member_id?: string | null;
  must_change_password?: boolean;
  active: boolean;
  totp_enabled: boolean;
  invite_pending?: boolean;
  invite_expires_at?: string | null;
  recovery_codes_remaining?: number;
  created_at?: string | null;
  last_login_at?: string | null;
}

export interface GoogleAuthConfig {
  enabled: boolean;
  allowed_domains: string[];
  allowed_emails: string[];
  auth_base: string;
}

export interface AiTriage {
  ai_ok: boolean;
  category?: string;
  category_confidence?: number;
  urgency_level?: number;
  urgency_label?: string;
  spam_probability?: number;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  body: string;
  status: "new" | "replied" | "archived";
  created_at: string;
  replied_at?: string | null;
  triage?: AiTriage;
}

export interface Registration {
  id: string;
  event_id: string;
  event_title: string;
  data: Record<string, string | { url: string; name: string }>;
  email: string;
  nim: string;
  status: "pending" | "accepted" | "rejected" | "attended" | "waitlisted";
  consent: boolean;
  certificate_code?: string | null;
  notes: string;
  created_at: string;
  display_name?: string;
  anonymized?: boolean;
}

export interface MediaAsset {
  id: string;
  filename: string;
  original_name?: string;
  url: string;
  key: string;
  alt: string;
  folder: string;
  kind: "image" | "video" | "document";
  content_type: string;
  bytes: number;
  size_bytes?: number;
  created_at: string;
  width?: number;
  height?: number;
  webp_url?: string;
  sizes?: Record<string, string>;
  youtube_id?: string;
  thumbnail?: string;
  used_in?: number;
  attached_to?: {
    resource: string;
    item_id?: string | null;
  } | null;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  scopes: string[];
  prefix: string;
  active: boolean;
  calls: number;
  created_at: string;
  last_used_at?: string | null;
  key?: string;
}

export interface AuditEntry {
  id: string;
  actor_id: string;
  actor_email: string;
  action: string;
  resource: string;
  target_id?: string | null;
  detail: Record<string, unknown>;
  created_at: string;
}

export interface DashboardStats {
  posts: number;
  published_posts: number;
  members: number;
  events: number;
  open_events: number;
  registrations: number;
  pending_registrations: number;
  new_messages: number;
  media: number;
  needs_review: number;
}

export interface ContrastCheck {
  label: string;
  foreground: string;
  background: string;
  ratio: number;
  required: number;
  passes: boolean;
}

export interface ThemeResponse {
  draft: ThemeTokens;
  published: ThemeTokens;
  contrast: ContrastCheck[];
  default: ThemeTokens;
}

export interface FigmaSyncStatus {
  configured: boolean;
  prefix?: string | null;
  created_at?: string | null;
  endpoint_sync_frame: string;
  endpoint_import_tokens: string;
}

export interface FigmaTokenResult {
  ok: boolean;
  token: string;
  prefix: string;
  created_at: string;
  message: string;
}

export interface FigmaImportTokensResult {
  ok: boolean;
  tokens: ThemeTokens;
  contrast: ContrastCheck[];
  all_pass: boolean;
  message: string;
}

export interface ListResponse<T> {
  items: T[];
  total?: number;
  categories?: string[];
}

export interface ReviewQueueItem {
  resource: string;
  id: string;
  title: string;
  issues: QualityIssue[];
}

export interface CollectionField {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  options?: string[];
}

export interface CollectionDef {
  id: string;
  key: string;
  name: string;
  fields: CollectionField[];
  template: string;
  created_at: string;
}

export interface CollectionItem {
  id: string;
  collection_key: string;
  values: Record<string, unknown>;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface PublicCollectionResponse {
  definition: CollectionDef;
  items: CollectionItem[];
  total: number;
  offset?: number;
  limit?: number;
  has_more?: boolean;
}

export interface SavedBlock {
  id: string;
  name: string;
  block: Block;
  created_at: string;
}

export interface LabPhotoSlot {
  id: string;
  label: string;
  hint: string;
  url?: string | null;
  alt?: string | null;
  is_illustrative: boolean;
  has_photo: boolean;
}

export interface LabPhotoSlots {
  slots: LabPhotoSlot[];
  illustrative_count: number;
}

export interface CrossrefHit {
  doi: string;
  title: string;
  authors: string;
  venue: string;
  year?: number | null;
  ptype: string;
  abstract: string;
  citations: number;
  already_imported?: boolean;
}

export interface CrossrefSearch {
  items: CrossrefHit[];
  total: number;
}

export interface ImportResult {
  imported: { id: string; title: string; year: number; doi: string; blocking_issues: number }[];
  duplicates: string[];
  failed: string[];
  message: string;
}
