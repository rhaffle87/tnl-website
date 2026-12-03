# Audit records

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
