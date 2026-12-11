# Repository metadata and release policy

## Repository identity

Repository: `rhaffle87/tnl-website`; product: TNL Studio, the bilingual public
website and CMS for Telecommunication Network Laboratory, ITS.
Production homepage: <https://labtnl.site>.

`.github/repository-metadata.json` records the intended description, homepage,
topics and managed labels. GitHub does not apply that file automatically.
Maintainers apply changes through authenticated GitHub tooling and read the
result back. Preserve unrelated existing topics/labels and never change
visibility, access permissions or branch protection as a metadata side effect.

## Labels

- Existing `bug`, `enhancement`, `documentation`, `accessibility` and dependency
  labels retain their meaning.
- `area:*` describes the affected surface. Multiple areas may apply.
- `priority:p1`, `priority:p2`, `priority:p3` describe triage urgency, not an
  unverified security severity or a commitment to a deadline.
- `status:needs-operator` marks a missing operator-owned credential, recipient
  or policy decision. Never put the credential itself in an issue.
- `type:release` identifies release verification and evidence work.

`.github/release.yml` categorizes future generated notes using these labels.
Historical release notes are curated against deployment evidence instead of
treating every commit as a completed production change.

## Tags, releases and changelog

Use CalVer `vYYYY.MM.DD` for the first documented application milestone of a
deployment day. If another application release is needed that day, append `.1`,
`.2`, and so on. This policy does not change the frontend package's internal
version or claim Semantic Versioning compatibility guarantees.

Tags point to full, verified **application commits**. Documentation-only commits
and runtime-only credential/configuration changes are recorded separately.
Create annotated tags, push them explicitly, verify the remote commit, and
publish a GitHub Release with `--verify-tag`. Never move an existing release tag.

The initial historical tags are:

| Tag | Original deployment milestone | Application commit |
|---|---|---|
| `v2026.12.01` | CMS controls and automatic event announcements | `7e395d0c9dffeaef9202c8770cb82a01aa23e246` |
| `v2026.12.02` | Automatic event portals and responsive CMS/public layouts | `414baffafb080abf83839a9ae50c8a3cfb2cb483` |
| `v2026.12.03` | Verified hardening and responsive event hero | `aacd54f9adc87f3d80fb240bf2b6c2ce433ea31c` |

These release records are backfilled on 3 December; do not backdate GitHub's
publication timestamps. State original deployment dates and historical test
limitations explicitly. Earlier November commits remain in Git history without
invented deployment attestations.

Every release note should state what changed, the exact application SHA, relevant
verification and skips/failures, deployment scope, operational follow-ups and a
link to the evidence. Do not attach database archives, configuration snapshots,
raw participant data, private logs or credentials to a public release.

Keep [CHANGELOG.md](../../CHANGELOG.md) current. The Unreleased section includes
work after the installed application SHA, with runtime-only and not-yet-enabled
changes clearly identified. On 5 December 2026 the repository owner requested
direct-to-main integration without further pull requests. `main` retains strict
required CI checks (`enforce_admins: true`, 10 required contexts), and protection against
force pushes and deletion. Because `main` rejects direct unverified pushes (`GH006`),
consolidated updates may be staged on a short-lived integration PR targeting `main` and
merged with `--merge --delete-branch` once all required checks pass; on 10 December 2026
PR `#36` (`1f55c0a`) consolidated all local `main` commits together with Dependabot PRs
`#29`–`#35`, leaving `main` as the sole local and remote branch with zero open PRs and
stale worktrees removed. Store recovery archives outside the repository rather than
creating backup branches.
