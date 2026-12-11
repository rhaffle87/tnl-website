# ADR-007: Page Blocks and MongoDB Content Documents

## Status

Accepted. Records the existing CMS model as of 2026-11-27.

## Context

Editors maintain public pages and structured laboratory content through the
React CMS. Pages need ordered blocks, publication state and revision history.

## Decision

Store a page as a MongoDB document represented by `PageDoc`: slug, localized
title, ordered blocks, publication state and revisions. A block has an ID, type,
props dictionary and hidden flag. The frontend block renderer maps supported
types to components. Site administration routes manage page and block changes.

Keep structured resources such as posts, members, equipment and events in their
own collections and models. Generic block props permit editor flexibility;
they are not a complete typed schema for every renderer property. Permission,
sanitization and publication checks remain server responsibilities.

## Consequences

Editor and renderer contracts must evolve together. A new block type requires
matching editing, rendering, validation and localization behavior. Revision
history supports content recovery but is not a substitute for database/media
backups or audit evidence. Flexible documents still need migration and
compatibility decisions when stored shapes change.

## Follow-up: 4 December 2026

The block library, backend and public dispatcher now share 26 supported types.
Reserved Contact, Activity and Publications routes and their Studio previews use
the authored block order. Dynamic catalogues are explicit `activity_tabs` and
`publication_list` markers and can also be placed on custom pages. Hiding or
removing a marker suppresses its content; first visible catalogue/form markers
are singletons to avoid duplicate region IDs and form state.

Validate text, record-array, nested text-list, numeric and boolean properties
before saving. Apply the same URL checks to localized properties, and require
meaningful image alternatives or an explicit decorative flag before publication.
Public projection omits malformed legacy blocks while preserving valid siblings.

Unsaved editor changes are protected by confirmation and bounded per-user/page
session recovery; recovery is distinct from a saved server draft. See the
[audit and regression evidence](../audit/CMS-BLOCK-CONSISTENCY-2026-12-04.md).

## Follow-up: 10 December 2026

Structured CMS content expanded with post-registration Event Selection Announcement fields (`announcement_enabled`, bilingual selection copy, `announcement_next_steps`, private `announcement_accepted_list` and `announcement_whatsapp_url`), `extended_registration_deadline` (clearing legacy `reg_close_date` when set), manual custom categories on `equipment`, configurable partner category labels, legacy gallery-field pruning on asset removal, refined quality-gate exemptions (`orcid`/`website` in `MemberSocial`, optional `funding` in `MemberProject`, non-metric `count` on `news_feed`/`collection_list`), plain-text `&` preservation on `cta_band`, and `formula_safe` CSV export neutralization.

## Evidence

- [Page and block storage models](../../backend/models/content.py)
- [Page and block request models](../../backend/models/core.py)
- [Page administration routes](../../backend/routers/siteadmin.py)
- [Structured content routes](../../backend/routers/content.py)
- [Public block renderer](../../frontend/src/components/site/Blocks.tsx)
