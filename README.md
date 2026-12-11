# TNL Studio — Telecommunication Network Laboratory (TNL), ITS Surabaya

Public website **and** custom CMS for the Telecommunication Network Laboratory,
Department of Electrical Engineering, Institut Teknologi Sepuluh Nopember — Room **B-301**,
Building B, Surabaya.

Built to be maintained by student lab assistants who rotate every one or two years.
CMS content, event portals, forms and supported appearance settings are managed from
`/admin`, with publishing guardrails. Shared templates, application behavior and the
fallback legal text remain in source code.

## Releases and maintenance

See the [changelog](CHANGELOG.md), [GitHub releases](https://github.com/rhaffle87/tnl-website/releases),
[repository maintenance policy](docs/ops/REPOSITORY-MAINTENANCE.md),
[3 December operational closeout](docs/ops/OPERATIONAL-CLOSEOUT-2026-12-03.md), and
[6 December completed operations record](memory/OPERATIONS-2026-12-06.md).
On 10 December 2026, all local `main` updates and Dependabot PRs `#29`–`#35` were consolidated on `main`
(`1f55c0a`, PR `#36`) with all 11 CI jobs passing and zero stale branches left open.
Release tags identify verified application commits; later documentation and
runtime-only changes are recorded separately.

## Current tech stack & runtime

- **Backend runtime:** FastAPI `0.165.1`, Uvicorn `0.55.0`, Motor `3.7.1`, PyMongo `4.20.2`, Cryptography `>=51.0.0`, bcrypt `5.1.0`, `nh3==0.3.8`; Docker image `python:3.15-slim` (CI tested on Python `3.11` & `3.12`), Redis, and MongoDB 7 (local Compose).
- **Frontend runtime:** React `19.3.1`, TypeScript `7.0.2`, Vite `8.4.1` (Rolldown), Tailwind CSS `4.3.5`, React Router `7.18.7`, TanStack Query `5.108.4`, Base UI `1.9.0`, Tiptap `3.35.1`, Motion `14.14.0`, Lucide React `1.87.0`; Docker build image `node:26-slim` served by `nginx:alpine`.
- **Verification tooling:** Ruff, Mypy (`models`, `lib/rate_limit.py`), pytest, oxlint `1.96.0`, Vitest `5.1.2`, `@testing-library/jest-dom` `8.0.0`, Playwright `1.65.2`.

---

## Quick start (clean clone)

```bash
cp backend/.env.example backend/.env     # then set local secrets and SEED_ADMIN_*
docker compose up --build                # mongodb + backend + frontend
docker compose exec backend python seed.py
```

Open <http://localhost:3000> for the site, <http://localhost:3000/admin/login> for the CMS.

`backend/.env` is the **single source of truth** for backend settings: `docker-compose.yml`
loads it with `env_file`. Do not re-declare those keys in the compose `environment:` block
(variables already in the environment win over the file and would silently shadow it).
Configure the required backend secrets locally before enabling protected features or
deploying. `UPLOAD_SIGNING_SECRET` may fall back to `SESSION_SECRET` and then `JWT_SECRET`
as documented below. Vite feature flags
(`VITE_FEATURE_*`) are read at **build time**, not runtime.
Change `SEED_ADMIN_PASSWORD` from its empty placeholder before the first seed on any server
reachable from outside your machine.

> **Seed safety:** even without `--reset`, `seed.py` replaces seeded CMS content and
> refreshes the configured Super Admin password. `--reset` additionally drops application
> collections, including registrations (personal data), messages, media, audit records and
> API keys; users and settings are preserved. A non-local `PUBLIC_SITE_URL` requires
> `--force` and `SEED_ADMIN_PASSWORD`. The local-site check is a URL-string guard, not
> verification that `MONGO_URL` points to a disposable database. Use a dedicated local
> database and never run either mode as routine production setup.

### Creating the first admin account

The seed script creates the Super Admin from `backend/.env`:

```
SEED_ADMIN_EMAIL=you@its.ac.id
SEED_ADMIN_PASSWORD=<choose a strong password>
SEED_ADMIN_NAME=TNL Lab Administrator
```

Re-running `python seed.py` refreshes that account's password — it is also the password
reset of last resort. Every further account is created by **invitation** from
*People & access*; the invited person sets their own password from the emailed link.
The system refuses to demote or delete the **last active Super Admin**, so nobody can
lock the laboratory out of its own site.

---

## Local development (without Docker)

```bash
cd backend  && uvicorn server:app --host 0.0.0.0 --port 8001 --reload
cd frontend && npm install && npm run dev          # http://localhost:3000
cd backend  && python seed.py                  # disposable local database only
```

MongoDB must be reachable at `MONGO_URL`. The frontend dev server proxies `/api/*` to
the backend, so frontend code only ever calls **relative** `/api` paths.

The Vite development server binds to loopback and does not allow cross-origin reads by
default. For an intentional development tunnel, set `TNL_DEV_HOST=0.0.0.0` and list the
exact tunnel hostnames in `TNL_DEV_ALLOWED_HOSTS` (comma-separated). Do not expose Vite as
the production server; serve the built bundle through the reverse proxy.

---

## Deployment

### Path A — Node/Python server behind a reverse proxy (recommended)

Serve the built frontend and the FastAPI app behind one origin, so `/api` resolves
without CORS:

```nginx
server {
  server_name labtnl.site;
  client_max_body_size 2M;

  location ~ ^/api/(?:admin/media|admin/lab-photos/|registrations/) {
    client_max_body_size 50M;
    proxy_pass http://127.0.0.1:8001;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location /api/ {
    proxy_pass http://127.0.0.1:8001/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    root /srv/lab-tnl/dist/;
    try_files $uri $uri/ /index.html;
  }
}
```

Set in `backend/.env`:

```
PUBLIC_SITE_URL=https://labtnl.site
APP_URL=https://labtnl.site
COOKIE_SECURE=true
CORS_ORIGINS=https://labtnl.site
```

`PUBLIC_SITE_URL` drives `sitemap.xml`, `robots.txt`, JSON-LD, OG tags, certificate
verification links and invitation emails. If deploying under a sub-path (for example `/lab-tnl`)
instead of root `/`, build the frontend with `NEXT_PUBLIC_BASE_PATH=/lab-tnl npm run build`,
set `PUBLIC_SITE_URL` and `APP_URL` to `https://labtnl.site/lab-tnl`, and prefix the Nginx
locations (`location ~ ^/lab-tnl/api/(?:admin/media|admin/lab-photos/|registrations/)` with
`rewrite ^/lab-tnl(/api/.*)$ $1 break;` + `client_max_body_size 50M;`, `location /lab-tnl/api/ { proxy_pass http://127.0.0.1:8001/api/; ... }`,
and `location /lab-tnl/ { alias /srv/lab-tnl/dist/; try_files $uri $uri/ /lab-tnl/index.html; }`).

Run the backend under systemd or supervisor, and restart after **any** `.env` change.

`robots.txt`, `sitemap.xml` and the per-page Open Graph tags are served by the backend under
`/api`, so the reverse proxy must route them explicitly or crawlers receive the SPA shell:

```nginx
location = /robots.txt  { proxy_pass http://127.0.0.1:8001/api/robots.txt; }
location = /sitemap.xml { proxy_pass http://127.0.0.1:8001/api/sitemap.xml; }
# Link-preview bots do not run JavaScript; hand them the server-rendered meta tags.
location / {
  if ($http_user_agent ~* "(facebookexternalhit|WhatsApp|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Googlebot|bingbot)") {
    rewrite ^ /api/seo/render?path=$uri break;
    proxy_pass http://127.0.0.1:8001;
  }
  try_files $uri $uri/ /index.html;
}
```

When the site is served under a sub-path, the router base and the `/api` prefix both follow
`NEXT_PUBLIC_BASE_PATH` (it is read by `vite.config.ts` as the Vite `base`). Verify with
`curl -s https://<host>/robots.txt | head` after every proxy change.

### Path B — static export of the public pages (host without Node)

The public site is a client-rendered bundle, so `npm run build` produces a folder of static
files you can upload anywhere:

```bash
cd frontend && npm run build                                 # → frontend/dist
# Optional for sub-path hosting:
# NEXT_PUBLIC_BASE_PATH=/lab-tnl npm run build
```

Upload `dist/` to the static host and proxy its `/api` to the backend. CMS content is read
at runtime, so publishing a new event automatically makes its portal available without
rebuilding the frontend. Rebuild for code, dependency or build-time flag changes.
The static files do not contain a snapshot of CMS data: without a working API, content
requests show a retryable error. A static host alone is not a complete deployment.

---

## What is in the box

### Public site

Home (hero with the B-301 badge, live stats, About, numbered research cards, Fields of
Study carousel, quick links, latest news, partner strip, announcement popup), Member
(Head of Laboratory banner, lecturer grid, assistants under batch tabs grouped by
division with colour-coded role chips and a detail modal, alumni filter), Activity
(R&D projects, Practicum, Training/Events, Assistant Activity, and Lab Equipment filtered
by dynamic custom categories), Event Portals (`/activity/events/:slug` & `/open-house`)
with accurate open, full/waitlist, extended-deadline, and closed status states, **Event
Selection Announcement Portal** (`/activity/events/:slug/announcement` and
`/announcement/:slug` whole-page `100svh` 2-step NRP lookup with accepted WhatsApp group
invite or selection apology screen), News with article pages, Publications, Contact, Terms,
Privacy, Certificate Verification (`/verify`), — plus any page an admin creates.

EN/ID toggle throughout, with responsive shared navigation and footer. The footer and
Contact page read shared Settings, but use different field precedence and fallback values
for some contact details. Verify the published contact information in both views after
changing it. Content lists provide tailored empty states where implemented.

### TNL Studio (`/admin`)

Block-based page builder with reorder, duplicate, hide, draft vs
published, preview links, `?selected=` router state sync, and one-click revision restore.
Content types with search, filters, custom equipment categories, configurable partner
category badges, legacy gallery-field pruning, and bulk actions. Structured **Follow-Up &
Selection Announcement** CMS controls on Events (`announcement_enabled`, bilingual accepted/
rejected copy, onboarding `next_steps`, private `announcement_whatsapp_url`, and private
accepted NRP/name list with Google Sheets TSV paste). Media library with WebP derivatives,
AVIF magic-byte detection, ZIP-based `.pkt` preservation, registrant uploads (read-only),
mandatory alt text, "used in N places", pagination, and delete protection. Theme editor
with draft/published tokens and a publish block when contrast fails WCAG AA. Registrar
dashboard with active-filter-scoped XLSX/CSV exports, Contact inbox (`MailOutbox` gated
to Super Admin), Audit log with CSV export (`formula_safe` neutralization across all CSV
exports), API keys with OpenAPI docs, admin-defined Collections, and an in-app
**Maintainer guide** covering every routine job.

### Content quality gates

Enforced at publish time, surfaced in a **Needs review** queue: lorem ipsum, 555-xxxx
phone numbers, empty or `#` links, malformed emails and mailto links, images missing alt
text, one social URL reused across members, social URLs that do not match their platform
domain (`orcid` and `website` supported alongside academic profiles), phone numbers outside
the +62 format (`wa` token matching ignores link keys), and statistics or funding claims
that are not marked verified (skipping empty/null `funding` and `verified_date` values and
non-metric `count` props on `news_feed` / `collection_list` blocks). `cta_band` plain-text
ampersands are preserved without HTML-entity escaping, and EN/ID typo hints remain active.

### Local content advisor (no external AI)

Two deterministic, offline decisions — no credentials, no network, no third-party SDK:
draft substance/placeholder/claim review (`lib/advisor.py: review_draft`) merged into the
publish issue list, and contact-inbox category + urgency + spam scoring (`triage_message`).
Both keep the `ai_ok` contract and fail soft (empty input → `ai_ok: false`); these decisions
run locally without an external service. The rulebook constants live in
`backend/lib/advisor.py`.

### Temporarily hidden desks

Door check-in and certificate issuing are hidden from the Registrar UI while the CMS is being
tidied. Restore them without touching code by setting `VITE_FEATURE_DOOR_CHECKIN=true` and
`VITE_FEATURE_CERTIFICATES=true` in the frontend build environment (or flip the defaults in
`frontend/src/lib/utils/features.ts`). Backend routes stay live and tested, so no registration or
certificate data is lost while the desks are hidden.

#### Sunset note

The original temporary-desk plan named 2026-12-31 as a sunset date. The current flags do
not implement automatic removal on that date. VITE_* values are build-time only: they
are read when the bundle is created and cannot be changed at runtime.

### Admin list hygiene

- API keys: active/revoked badge and status filter; revoked keys can be deleted permanently
  with `DELETE /admin/api-keys/{id}/purge` (an active key returns 409 — revoke it first).
- Activity log: `GET /admin/audit?period=hour|day|week|month|year`, also honoured by the
  CSV export at `GET /admin/audit/export?period=...`.
- Audit export additionally accepts `offset` and sets `X-Audit-Truncated: true` when the
  response was cut short (page through with larger `offset` values).

### Registration engine

Capacity, open/close dates, poster, optional fee, and a form builder (text, email,
phone/WhatsApp, NIM/NRP, department, select, checkbox, file upload, required flags,
conditional fields). Unique per email **and** per NIM per event; a waitlist engages when
full and promotes automatically when a place frees up. Honeypot, rate limiting and
optional Cloudflare Turnstile. QR check-in, bulk email, CSV export, PDF certificates with
a public `/verify/{code}` page.

### Security & privacy

bcrypt passwords, httpOnly cookie sessions, login rate limiting, optional TOTP for Super
Admin, HTML sanitisation on every stored rich-text/custom-HTML block, security headers,
and role + division authorization enforced server-side on protected CMS routes.

Registration code records consent against an archived policy revision, supports
configurable retention and per-registrant deletion/anonymisation, and provides a retention
sweep. Public APIs do not expose participant lists. Audit entries include the acting staff
account's email, so the audit log also contains personal data. These technical controls do
not establish compliance with Indonesia's UU PDP; policy approval, actual operating
practice and legal review remain separate.

---

## Authentication

Two ways in, both ending in the same httpOnly cookie session:

1. **Email + password** — bcrypt, rate limited, optional TOTP with single-use recovery codes.
2. **Google sign-in** (Direct Google OIDC with PKCE, when configured) — restricted to `GOOGLE_ALLOWED_DOMAINS`
    (`its.ac.id`, `student.its.ac.id`) plus any address in `GOOGLE_ALLOWED_EMAILS`.
    **Invite-only**: the address must already exist as a user, otherwise sign-in is
    refused with a clear message. It remains disabled until `GOOGLE_CLIENT_ID`,
    `GOOGLE_CLIENT_SECRET`, and `APP_URL` are configured. No self-signup.

Password recovery uses a generic request response and a single-use link that expires
after 30 minutes; sending the link requires configured outbound email. Successful reset
revokes existing sessions. Users can also change their password after proving the
current password, and administrators can rotate or revoke pending invitations.

Roles: **Super Admin**, **Editor**, **Contributor** (drafts require approval; cannot
delete Collection items or modify Lab Photos slots), **Registrar**, **Viewer**. Canonical
division scoping narrows writes — `media` edits News (`posts`), `academics` edits Practicum
(`practicum`), `event` edits Activities (`activities`) and Events (`events`), and `research`
edits Equipment (`equipment`). Lab Photos edits require `pages:edit`; Registrar management
actions require `super_admin` or `registrar`; notification outbox routes require `super_admin`.

---

## Public API

Scoped API keys in an `X-API-Key` header. Read keys serve published content; write keys
also publish News and Members for automation scripts. Keys carry `expires_at`, and a write
scope implies read scope (write keys can also read published content).

```bash
curl -H "X-API-Key: tnl_…" https://labtnl.site/api/v1/news
curl -H "X-API-Key: tnl_…" -H 'Content-Type: application/json' \
     -d '{"items":[{"title":"…","body":"…","status":"published"}]}' \
     https://labtnl.site/api/v1/news/import
```

Versioned API contract: `GET /api/v1-docs/openapi`. Full generated OpenAPI schema:
`GET /api/openapi.json` (also `/openapi.json`). Interactive FastAPI docs: `/docs`.

### Current API contract notes

- **Self-service TOTP:** `POST /admin/users/{id}/totp-setup` returns the provisioning payload
  and `POST /admin/users/{id}/totp-confirm` activates it with the one-time code. The
  last-active-Super-Admin guard still applies.
- **Upload signing:** Set a dedicated `UPLOAD_SIGNING_SECRET` in `backend/.env` when
  uploads are enabled. If it is absent, signing falls back to `SESSION_SECRET` and then
  `JWT_SECRET`; URL generation fails closed if none is configured. Keep the signing key
  stable across deployments so existing signed links remain verifiable until expiry.
- **Public settings:** `/api/public/settings` returns only an explicit allowlist of
  contact/theme fields, never the whole Settings document.
- **Outbox:** notification outbox endpoints are restricted to Super Admin.
- **Certificates:** a certificate is issued only when the registration is `attended`;
  public verification of already-issued codes is unchanged.
- **Audit export:** `offset` plus `X-Audit-Truncated` as described in *Admin list hygiene*.
### Security & Privacy API notes (retained):
- **API keys:** `expires_at` and write-implies-read as described above.
- **Event selection announcement check:** `POST /api/public/events/{slug}/announcement/check` verifies an NRP server-side under IP rate limiting (`announcement_check`). Accepted names/NRPs (`announcement_accepted_list`) and `announcement_whatsapp_url` are kept in `EVENT_PRIVATE_PROJECTION` / `PRIVATE_FIELDS` and never appear in `GET /api/public/events`.
- **CSV formula safety & scoped registrar exports:** All CSV exports (registrar, CMS content, and audit log) apply `formula_safe()` neutralization against formula injection, and registrar CSV/XLSX exports honor the active `event_id`/`status` filters with event-title filenames and pruned redundant columns.
- **Registration deadline cleanup:** Updating `registration_deadline` on an event clears any legacy `reg_close_date` field so deadline computation stays canonical.

---

## Backup and restore

The production database and media backup timers, retention, freshness metrics, off-site
pull, and safe local restore drill are documented in
[`docs/ops/BACKUP-AND-CI-RUNBOOK.md`](docs/ops/BACKUP-AND-CI-RUNBOOK.md). Timer files in
the repository do not prove the timers are enabled on a guest. Do not use a production
database or Compose data volume as a restore target for routine verification.

On Windows, after a verified workstation copy is available, the isolated drill is:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\ops\restore-drill.ps1 `
  -DatabaseArchive backups\offsite\latest-db.archive.gz `
  -MediaArchive backups\offsite\latest-media.tar.gz
```

It requires Docker Engine. Mongo runs in a network-isolated disposable container; media
is extracted under a unique temporary directory. The drill never uses `--drop`, a
production connection string, or a persistent volume.

`scripts/ops/backup.sh` remains for the original single-container layout
(`/app/backend/.env`, `mongodump` on the PATH); it does not run inside the Compose backend
container.

---

## Tests

Verified baseline on `main` (`1f55c0a`):

```bash
(cd backend && python -m pip install --require-hashes -r requirements-dev.txt)
python -m ruff check backend
(cd backend && python -m mypy models lib/rate_limit.py --follow-imports=silent --ignore-missing-imports)
(cd backend && python -m pytest -q)       # 52 test files: 734 passed, 1 skipped
python -m pytest scripts/audit -q         # 11 audit helper suites: 190 passed

(cd frontend && npm ci)
(cd frontend && npm run lint)             # oxlint: 0 warnings, 0 errors across 236 files
(cd frontend && npm run typecheck)        # tsc -b --noEmit
(cd frontend && npm test)                 # Vitest: 79 files, 1,094 passed
(cd frontend && npm run build)            # Vite 8 production build
npm --prefix frontend audit --audit-level=high
```

---

## Production Deployment & Architecture (Proxmox LXC Cluster)

In production at `https://labtnl.site`, the application runs across an isolated Proxmox LXC cluster networked over Tailscale:
- **CT 102 (`labtnl-web` / `100.102.105.77`)**: Public entry via Cloudflare Tunnel (`cloudflared`). Cloudflare terminates public HTTPS; the tunnel forwards origin HTTP to Nginx on CT 102. Nginx applies security headers, restores the client IP from `CF-Connecting-IP`, and reverse proxies to CT 103.
- **CT 103 (`labtnl-app` / `100.65.129.8`)**: FastAPI backend uvicorn on port 8001 (configured with `--proxy-headers --forwarded-allow-ips "100.102.105.77,127.0.0.1"`), Nginx serving frontend dist on port 3000 with `@seo_shell` server-rendering, and loopback-only Redis for shared rate limits. Redis uses AOF with `appendfsync everysec`.
- **CT 116 (`labtnl-db` / `100.111.32.102`)**: MongoDB database service. The [3 December operational closeout](docs/ops/OPERATIONAL-CLOSEOUT-2026-12-03.md) records a successful scheduled dump using a dedicated read-only account, checksum-verified transfer and an isolated restore of 25 collections / 1,190 documents. Those results apply to that archive and validation run, not present backup freshness, point-in-time recovery or a full disaster-recovery rehearsal. Recheck the [backup runbook](docs/ops/BACKUP-AND-CI-RUNBOOK.md) and the relevant dated release report for later evidence.
- **CT 117 (`labtnl-monitor` / `100.114.215.48`)**: Prometheus & Grafana (Grafana API on port 3000), with Alertmanager, blackbox exporter, and Redis-aware backend health probes. The ops runbook records the monitoring stack active and 12/12 targets healthy at the 28 November 2026 verification; recheck the live targets before relying on them.

### Registration file uploads

The public `/api/registrations/{event_id}` request is proxied by CT 102 directly to
FastAPI on CT 103. CT 102 buffers multipart request bodies under
`/var/lib/nginx/body` before proxying them. Its Nginx worker runs as `www-data`; the
checked-in [`tnl-nginx-body-tmpfiles.conf`](scripts/deploy/tnl-nginx-body-tmpfiles.conf)
keeps that directory at `www-data:www-data`, mode `0700`. `deploy.ps1` installs and
applies this systemd-tmpfiles rule, and `health-check.ps1` verifies the rule and
write access. The edge request limit is 50 MiB; the registration backend allows at
most 5 MiB per file and 20 MiB across attachments.

The 2 December 2026 production upload failure and its verification are recorded in
the [registration upload incident note](docs/ops/registration-upload-incident-2026-12-02.md).
Historical migration and audit documents retain their dated findings; use this
section and that note for the current upload path and remediation status.

The monitoring deployment hook is plan-only unless explicitly invoked with `-Execute`;
optional Nginx exporter setup on CT 102 additionally requires `-InstallNginxExporter`.
Alertmanager has no external receiver by default. No recipient or credential is stored
in this repository. The operator selected [Telegram Channel alerting](docs/ops/TELEGRAM-ALERTING.md)
for the team on 4 December 2026; [HTTPS webhook](docs/ops/WEBHOOK-ALERTING.md) remains
an alternative. CT 117 activated `operator_telegram` with `send_resolved: true`
at 12:37 UTC on 4 December. Native validation, runtime checksums and service health
passed. The operator confirmed receipt of both FIRING and RESOLVED test messages
in the intended channel; no synthetic alert remains active.
See the [activation evidence](docs/ops/TELEGRAM-ALERTING-2026-12-04.md).

To deploy updates from the project root (the script is a **dry run by default**; add
`-Execute` only when you intend to change the servers — it backs up the database first,
snapshots source, Python venv, config, and frontend for rollback, and aborts when any health check fails):
```powershell
powershell -ExecutionPolicy Bypass -File scripts\deploy\deploy.ps1            # dry run
powershell -ExecutionPolicy Bypass -File scripts\deploy\deploy.ps1 -Execute   # real deploy
# health-check exits 0 on all-pass, 1 on any failure (safe for CI / deploy gate)
powershell -ExecutionPolicy Bypass -File scripts\deploy\health-check.ps1
```

Redis must already be installed and running on CT 103; deployment checks it before
changing the app. The default `REDIS_URL` is `redis://127.0.0.1:6379/0`. The CI Compose
gate starts MongoDB, Redis, backend, and frontend with disposable project-scoped
volumes, then removes those volumes. A separate Mongo 7 service runs the real
multi-process workflow harness against a generated test database.
The backend briefly stops while source and dependencies are replaced. Failed releases
restore the saved venv and source, preserve `.env`, media, and downloaded files, then
verify the restored services. Snapshot paths are printed by the deployment script.

Offline support stores only a bilingual fallback document and the public manifest.
Known public information routes display that fallback when navigation fails; API,
admin/auth, uploads/media, dynamic, and query-bearing routes remain network-only.
Submissions are never queued or replayed, and worker updates wait for old tabs to close.

---

## Seed content

Seed records are repository fixtures and may differ from live CMS content. They include
the lab name and B-301, the About text, Head of Laboratory **Dr. Ir. Achmad Affandi, DEA.**
with his quote, lecturers/researchers and assistant portrait fixtures, hero highlights,
focus areas, assistant activities, partners (ZTE, Huawei, ITS), contact information, and
**Cisco Packet Tracer training** as a sample registration event. Confirm current names,
dates, capacity and registration state in the CMS/API before presenting them as live facts.

Despite its opening comment and the function name `seed_unverified_drafts()`, the current
`backend/seed.py` inserts several R&D cluster, testbed and community project fixtures with
`status="published"` and `verified=True`. Those flags do not independently establish that
the laboratory verified the claims. Review the fixtures before running the seed against
any shared database. This documentation clarification does not change the seed behavior.

Recorded fixture provenance (not a fresh verification of each external source):

| Content | Source |
| --- | --- |
| Lab description, Head's quote, hero tiles, partners | official page `riset.its.ac.id/lab-tnl` |
| Head, lecturers/researchers, assistants + portraits | lab member page `riset.its.ac.id/lab-tnl/member` |
| Institutional e-mail addresses | department directory `its.ac.id/telektro` |
| Publication fixtures (ISITIA, Sewagati, RESTI, IEEE ICCE, Zenodo) | Current fixture metadata is in `backend/seed.py`; review evidence is recorded in [the operational safeguards release](docs/ops/OPERATIONAL-RELEASE-2026-12-03.md) |

Member portrait fixtures are downloaded into the local media library at seed time, with
a placeholder fallback if retrieval fails. Seeded social and publication fields are
fixtures; confirm their current official status before publishing them. Publication links
use each record's DOI/URL fields rather than a fixed count of confirmed links.

Pages with no photograph of B-301 yet use **illustrative networking photography**, captioned
in both languages as *"not a photo of Room B-301"* so no visitor mistakes it for the real
room. Replace it from **Media** in the CMS once the lab supplies its own photos. The
seeded news articles are fixtures too; consult `seed_posts()` and the relevant sources
before using their names, dates or claims as current public content.
