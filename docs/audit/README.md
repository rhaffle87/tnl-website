# Audit records

- [10 December 2026 — CMS & full-stack audit regression suites](../../backend/tests/test_cms_audit_fixes.py)
  and [frontend CMS regressions](../../frontend/src/__tests__/admin/CmsAuditFixes.test.tsx)
  verify quality-gate accuracy, RBAC (`lab-photos` `pages:edit`, 4-division canonical scoping,
  strict registrar & outbox separation), media sniffing/preservation, privacy anonymity/cache
  invalidation, and CSV `formula_safe` hardening.
- [6 December 2026 — completed production follow-up & data closeout](../../memory/OPERATIONS-2026-12-06.md)
  records the Tailscale rollout verification, database restore drill, and guarded metadata backfill.
- [5 December 2026 — public responsive layout audit](2026-12-05/public-responsive-layout.md)
  records multi-viewport responsive checks and geometry verification.
- [4 December 2026 — CMS block consistency audit](CMS-BLOCK-CONSISTENCY-2026-12-04.md)
  records alignment of the 26 supported block types between editor and public renderer.
- [2 December 2026 - local follow-up](2026-12-02/local-followup-verification.md)
  records preview cleanup, grouped pending changes, keyboard/form regressions and evidence-based triage.

- [2 December 2026 — whole website, repository and production](whole-site-audit-2026-12-02.md)
  records confirmed findings, local fixes, test evidence and open operational work.
  The [per-file inventory](2026-12-02/inventory.csv) distinguishes automated coverage
  from manual review; the [evidence snapshot](2026-12-02/evidence.json) omits secrets/PII.
- [2 December 2026 — registration upload incident](../ops/registration-upload-incident-2026-12-02.md)
  records a production Nginx permission failure, the persistent tmpfiles remediation,
  and post-fix validation performed after the whole-site audit snapshot.
- [November 2026 — CMS follow-up](cms-followup-audit-2026-11-25.md).
- [19 November 2026 — historical readiness report](production-readiness-audit.md).
  Historical pass/score statements do not certify the current environment.

Keep dated evidence rather than rewriting old outcomes to match a newer release.
Never commit raw environment dumps, private participant data, signing keys or invite URLs.
