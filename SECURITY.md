# Reporting security issues

Report suspected vulnerabilities privately through GitHub's **Report a vulnerability**
option when available, or contact the laboratory through the address published on the
website's Contact page. Do not put credentials, participant data, private invitation
links, or a working exploit against production in a public issue.

Include the affected commit or URL, a minimal reproduction against a local fixture,
the observed impact, and suggested remediation if known. Maintainers should reproduce
issues in isolation and remove personal data from logs and screenshots before sharing.

## Maintainer verification

- Keep production inspection read-only. Use isolated MongoDB/Redis fixtures for writes.
- Check the exact release SHA; a passing default-branch workflow is not proof of a
  different deployed feature commit.
- Audit both dependency locks and container build contexts. Never bake `.env`, signing
  files, private uploads, or local virtual environments into an image.
- Require a fresh verified database backup and rollback snapshot before a release.
  A running timer or an existing `latest` symlink does not prove a successful backup.
- Do not publish a clean security or legal-compliance claim based only on scanner results.

The dated audit in `docs/audit/whole-site-audit-2026-12-02.md` records findings, fixes,
validation, and the operational work that still needs an administrator.
