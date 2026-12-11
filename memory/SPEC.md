# TNL Studio — living spec

> Living source reference updated on 11 December 2026 (`main` @ `1f55c0a`). Seed fixtures
> and dated operational evidence below do not describe current CMS records or replace a live
> host check. Consult the [README](../README.md), [changelog](../CHANGELOG.md), and the
> applicable dated release report for release identity and verification scope.

Public website + custom CMS for the **Telecommunication Network Laboratory (TNL)**,
Department of Electrical Engineering, Institut Teknologi Sepuluh Nopember (ITS), Surabaya.
Room **B-301**, Building B.

## Stack as built

FastAPI `0.165.1` + Uvicorn `0.55.0` + MongoDB (Motor `3.7.1`) + Redis backend on 8001
(Docker `python:3.15-slim`, CI Python `3.11`/`3.12`), API routes on `APIRouter(prefix="/api")`.
Vite `8.4.1` + React `19.3.1` + TypeScript `7.0.2` strict frontend on 3000 (Docker build
`node:26-slim` + `nginx:alpine`), relative `/api` calls through `frontend/src/lib/api/api.ts`,
TanStack Query `5.108.4` for API reads/writes.

## Data model (Mongo collections)

`users`, `sessions`, `settings` (singleton id="settings", holds contact + theme tokens),
`pages` (block lists + revisions), `posts`, `members`, `events`, `activities`, `projects`,
`publications`, `partners`, `practicum`, `equipment`, `registrations`, `messages`, `media`,
`api_keys`, `audit_log`, `saved_blocks`, `collections_def`, `collection_items`, `outbox`,
`workflow_events`, `consent_policies`, and `performance_daily`.
Most content IDs are string UUIDs; singleton settings and content-addressed policy
revisions use explicit keys. Date representation is field-specific (BSON datetimes, ISO
timestamps or date-only calendar values).

## Key flows

- **Public site** combines source-defined routes/pages with CMS pages whose `blocks[]`
  are rendered by `BlockRenderer`; not every route is a `pages` record.
- **EN/ID** — content fields may carry a `*_id` twin; UI strings live under
  `frontend/src/lib/i18n/`.
- **Events** compute canonical `registration_state`, separate `event_status`, and legacy
  `reg_status` server-side. Registration dates use the configured business timezone
  (default WIB), with inclusive opening/deadline dates. An explicit deadline can extend
  registration beyond the event end date (`extended_registration_deadline`); full events
  can accept a waitlist while open and closed/full events surface distinct status badges.
  Setting `registration_deadline` clears legacy `reg_close_date`.
- **Event Selection Announcement Portal** (`/activity/events/:slug/announcement`,
  `/announcement/:slug`) — whole-page `100svh` 2-step NRP lookup verified server-side via
  rate-limited `POST /api/public/events/{slug}/announcement/check`; accepted lists
  (`announcement_accepted_list`) and WhatsApp invite URLs (`announcement_whatsapp_url`) stay
  in private projections and never leak in `GET /api/public/events`.
- **Equipment & Media** — Equipment supports manual custom categories in CMS with matching
  dynamic filter pills on `/activity`. Upload sniffing supports AVIF magic bytes and preserves
  ZIP-based `.pkt` extensions while blocking unsupported spoofed documents (`415`).
- **Registration** is unique per email AND per NIM per event; over capacity → waitlist.
  Honeypot + rate limit + optional Turnstile; new registrations require the displayed
  policy revision and EN/ID consent locale; the accepted policy is archived. Registrar exports
  (CSV/XLSX) honor active `event_id`/`status` filters and apply `formula_safe` CSV
  neutralization. Technical controls do not establish legal compliance or backfill evidence
  for historical registrations.
- **Quality gates** (`lib/quality.py`) run on every save and BLOCK publishing while any
  `severity: "error"` remains (`orcid`/`website` in `MemberSocial`, optional `funding` in
  `MemberProject`, `news_feed`/`collection_list` `count` excluded from `unverified_claim`,
  plain-text `&` preserved on `cta_band`). Failing items appear in Needs review.
- **Theme editor** has draft/published tokens; publishing is blocked when a colour pair
  fails WCAG AA contrast.

## Local content advisor — `backend/lib/advisor.py`

1. `review_draft()` — publish checks: substance score, placeholder probability,
   unverified-claim flag; merged into the item's issue list.
2. `triage_message()` — contact inbox category + urgency + spam probability.
Both are deterministic and offline (no API key, no network, no SDK) and fail SOFT
(`ai_ok: false` only when there is nothing to judge), so a save or a signup never
blocks on an external service. Issue codes (`ai_placeholder`, `ai_thin`,
`ai_unverified_claim`) stay identical to the old external implementation.

## Temporary feature flags — `frontend/src/lib/utils/features.ts`

`doorCheckIn` and `certificates` default to false: the two Registrar desks are hidden
temporarily. Set `VITE_FEATURE_DOOR_CHECKIN=true` / `VITE_FEATURE_CERTIFICATES=true` at build
time to restore them. Backend endpoints remain live and tested — hiding the UI never deletes
registration or certificate data.

## Admin list hygiene

- `GET /admin/api-keys?status=active|revoked` returns `items` plus `counts`;
  `DELETE /admin/api-keys/{id}/purge` permanently removes a revoked key only (409 if active).
- `GET /admin/audit?period=hour|day|week|month|year` and the matching `/admin/audit/export`
  parameter filter the activity log by time range. Unknown periods return 422.

## API contracts (current audit fixes)

- **Self-service TOTP:** `POST /admin/users/{id}/totp-setup` returns the provisioning payload;
  `POST /admin/users/{id}/totp-confirm` activates it with the one-time code. Keep the
  existing last-Super-Admin guard intact.
- **Upload signing:** `UPLOAD_SIGNING_SECRET` is preferred; the implementation falls back
  to `SESSION_SECRET`, then `JWT_SECRET`. URL generation fails closed if none is configured.
  Keep a dedicated stable secret private so links remain verifiable across deployments.
- **Public settings:** `/api/public/settings` serves an explicit allowlist only (contact/theme
  fields), never the full Settings document.
- **Outbox:** notification outbox routes are Super Admin only.
- **Certificates:** a certificate is issued only after the registration status is `attended`;
  verification of already-issued codes remains public.
- **Audit export:** `GET /admin/audit/export` accepts `offset` in addition to `period`, and
  returns header `X-Audit-Truncated` when results were cut short.
- **API keys:** keys carry `expires_at`; write scope implies read scope (a write key can also
  read published content).

## Auth & roles

Email+password (bcrypt) and Direct Google OIDC (PKCE) sign-in, both ending in the SAME
httpOnly cookie session (`tnl_session`, `sessions` collection). Google is restricted to
`its.ac.id`, `student.its.ac.id` plus `GOOGLE_ALLOWED_EMAILS`, and is **invite-only** —
the address must already exist as a user.

Roles: `super_admin`, `editor`, `contributor` (drafts only — cannot publish, delete Collection
items, or write Lab Photos slots), `registrar`, `viewer`. Division scoping narrows writes:
`media`→`posts`, `academics`→`practicum`, `event`→`activities`/`events`, `research`→`equipment`.
Decision point is `require(action)` in `lib/auth.py`; deny by default. Lab Photos writes
require `pages:edit`; Registrar management actions require `super_admin`/`registrar`;
outbox routes require `super_admin`. The last active Super Admin cannot be demoted or deleted.

## Seed fixtures (`backend/seed.py`)

These records are repository fixtures, not assertions about the live CMS. Every run
replaces seeded content and refreshes the configured Super Admin password. `--reset`
additionally drops application collections, including registrations and audit records.
A non-local `PUBLIC_SITE_URL` requires `--force` and `SEED_ADMIN_PASSWORD`; the URL guard
does not verify that `MONGO_URL` points to a disposable database. See README seed safety.

- Member fixtures include **Dr. Ir. Achmad Affandi, DEA.**, Eko Setijadi, Sri Rahayu,
  Prasetiyono Hari Mukti and assistant rosters. Their fixture names, roles, contact
  information and portraits do not establish current laboratory membership.
- Assistant records are grouped by Coordinator, Academics, Event, Media and Research,
  with lead/vice/staff ordering; inspect `seed_members()` for the current fixture list.
- Focus-area, assistant-activity, practicum and partner fixtures include ZTE, Huawei
  and ITS. Inspect `seed_settings()` for the seeded contact defaults and the public API
  for the currently published values, including the official social handle.
- Events include **Cisco Packet Tracer Training** and assistant recruitment fixtures;
  inspect `seed_events()` for current fixture dates/capacity and the API for live status.
- Despite its opening comment and `seed_unverified_drafts()` name, `seed.py` inserts R&D
  clusters, testbeds and a community project with `status="published"` and `verified=True`.
  Those fixture flags are not independent evidence of laboratory verification. This spec
  clarifies the discrepancy without changing the seed implementation.
- Publication fixtures include ISITIA, Sewagati, Jurnal RESTI, IEEE ICCE and Zenodo records;
  inspect the current `seed_publications()` list rather than inferring a live record count.
- Seeded news articles describe lab activities; inspect `seed_posts()` and the relevant
  sources before presenting their names, dates or claims as current public content.
- Hero highlights and the Head's quote are fixture copy with provenance recorded in the
  seed source. This source review does not re-verify the external pages or claims.
- Publication outbound links use each record's DOI/URL fields; fixture values and review
  evidence are separate from current production publication data.
- Member portrait fixtures are downloaded into the media library under `members/` at
  seed time; callers use a placeholder when `_store_remote_image()` returns `None`.
- Hero panel + a home gallery use 4 **illustrative** networking photos under
  `illustrative/`, captioned in EN/ID as "not a photo of Room B-301". Swap them in Media.
- Review R&D, testbed and community-project fixture claims with the laboratory before
  seeding a shared database; the implementation currently publishes them as verified.

## Deliberate deviations from the brief

- Stack is the pod's FastAPI + Vite template, not Next.js/Prisma/Auth.js — the same
  features are delivered on this stack (base path handled by the single-origin `/api`
  proxy; `PUBLIC_SITE_URL` drives sitemap/robots/OG).
- Block settings are edited as a typed JSON settings panel per block rather than
  per-field form widgets; drag-reorder is arrow-button reorder (keyboard accessible).
- Docker Compose is documented in the README for a clean clone. The original pod used
  supervisor; the production VM deployment uses systemd as recorded in the README.
