---
name: tnl-release-verification
description: Runbook for release verification, Windows WinNAT Playwright port handling, Dependabot multi-lockfile sync, security waiver checks, and UI/motion regression guardrails in rhaffle87/tnl-website. Use before merging dependency PRs, running full local Playwright suites on Windows, editing strict motion/portal CSS, or adding pip-audit/npm audit waivers.
---

# TNL Release Verification & Guardrails

## 1. Windows WinNAT Excluded Ports (Playwright)
- Local Windows hosts often reserve TCP `5141–5340` via Hyper-V/WinNAT, causing `EACCES` on default Playwright ports `5199–5295`.
- Check first in PowerShell: `netsh interface ipv4 show excludedportrange protocol=tcp`.
- Do **not** alter committed Playwright port defaults just to satisfy one Windows host. Run port-agnostic suites via temporary scratch wrapper configs using `15199–15295`, and audit hardcoded `52xx` routes with `scripts/audit/browser-audit.cjs` at `:15200`.

## 2. Protected `main` & Dependabot Multi-Lockfile Sync
- `main` requires all 10/10 status checks (`GH006`). Never force-push `main`.
- When Dependabot updates `backend/requirements*.in/.txt`, verify whether `backend/requirements-dev-py312.lock` (SHA-256 hashed lockfile) was also updated. Dependabot frequently skips it and leaves `maintainerCanModify: false`.
- To unblock: consolidate compatible updates (including Dockerfile digest bumps and regenerated `requirements-dev-py312.lock`) into a single PR, verify all CI jobs pass, merge with `--merge --delete-branch`, close superseded PRs with a comment referencing the merge SHA, and prune remote/local side branches so only `main` remains.
- Verify direct-on-`main` commits safely via a temporary `ci-verify-<sha>` tag if needed, and delete the tag after `origin/main` is updated.

## 3. Frontend UI & Motion Regression Guardrails
- Under `<LazyMotion strict>`, always import and render `m.*` components rather than `motion.*`.
- When wrapping media elements inside interactive controls (e.g., `<button>` lightbox triggers), avoid fragile direct-child CSS selectors (`> img`); use descendant selectors (e.g., `.portal-poster img`) and re-run `test:a11y`.
- Check `200%` zoom (`32px` root font) reflow at `320px` and `1440px` when editing headings, tab bars, or long breadcrumbs.
- When running `cms-page-editor.spec.ts` or `admin-studio.spec.ts`, remember two documented pre-existing baseline issues: `cms-page-editor.spec.ts:41` hardcodes English `"Advanced: Raw JSON"` in the `id` locale, and `admin-studio.spec.ts:161-162` has an intermittent lazy-route drawer race (`App.tsx:44`, `AdminLayout.tsx:133-137`).

## 4. Security Audit & Waiver Discipline
- Frontend: run `npm audit --audit-level=high`; resolve transitive advisories with `npm audit fix --package-lock-only` before escalating.
- Backend: before adding any `--ignore-vuln` flag to `pip-audit` in `.github/workflows/ci.yml`, confirm on live PyPI that no patched version is published yet and grep the repository to verify the vulnerable API is unused. Document the reason and removal condition inline next to the waiver.
- Always distinguish known doc false positives (e.g., `ML-KEM-768` strings in `.agents/skills/modern-web-guidance/` under `gitleaks`, or `https://` literals in `mailer.py` under `bandit`) from real findings before editing code.
