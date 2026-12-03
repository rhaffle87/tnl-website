# Main branch integration - 3 December 2026

Subsequent deployment: application `9e57a7f` was installed at 14:45 WIB on
3 December, after this integration completed. See the separate
[production release record](MAIN-RELEASE-2026-12-03.md). The integration details
below retain their original scope.

The requested integration consolidates all branch tips present at the initial
remote inventory into `main`, then makes local `main` the development baseline.
GitHub [PR #17](https://github.com/rhaffle87/tnl-website/pull/17) records the final
checks and merge outcome. No branch protection bypass, force-push, tag movement
or production application deployment is part of this operation.

## Inventory and history

At the start, remote main was `b9c62dde0c1d3952c20f7a8317872508f5bd6abb`;
the CMS/event branch was `36157d1ecea91b06fa0d6338d93ce2cfaeb0c7ee`.
The following five remote dependency branches were already ancestors of main:

| Branch | Tip |
|---|---|
| `chore/dependabot-majors-20261201` | `ba1e9f34d2dac4eb733b27a8d1df8fa17c93f766` |
| `dependabot/npm_and_yarn/frontend/compatible-updates-e68bbe4d32` | `38ee1d897e6c7fa790c4da0ea6eb8d861f9d3c60` |
| `dependabot/npm_and_yarn/frontend/types/node-26.6.10` | `3540a8eff9700e09874d9e994f7efe73237b43d6` |
| `dependabot/pip/backend/bcrypt-5.0.0` | `ad48017fab2e1276bcdad6aa4eb689f59b766690` |
| `dependabot/pip/backend/compatible-updates-541096adab` | `f960e4fd802de451471252648783121aca6a3f9a` |

Only `feat/cms-editor-studio-polish-20261130` carried work not yet in main.
Re-merging already included branches would add no missing work. Merge history
is retained so ancestry checks can prove that each captured branch tip is
included, rather than relying only on similar file contents after a squash.

## Conflict decisions

- `.github/workflows/ci.yml`: retain Node 26 from main, the paired Vitest 5/V8
  coverage job, and the feature branch's `--maxWorkers=1` serialization. Keep
  all ten required checks and the Telegram native-configuration check.
- `backend/tests/test_auth_rbac_security.py`: retain imports and regression tests
  for legacy bcrypt hashes and the 72-byte UTF-8 limit, plus all newer security
  tests. Neither suite is dropped to resolve the conflict.
- `frontend/package-lock.json`: regenerate from the automatically merged package
  manifest, retaining the feature's Workbox/glob/minimatch overrides and main's
  reviewed major upgrades. Resolve package versions through npm, not hand-edited
  lockfile conflict fragments.

The backend requirements and Node 26 frontend Docker builder merge from main.
Application features and public/CMS designs remain those of the verified release
branch. New dependency combinations require fresh integrated CI; earlier green
feature-only checks are not presented as proof of this combined candidate.

## Verification and completion gates

Local candidate verification passed: clean npm installation with zero reported
vulnerabilities, lint, typecheck, production build, 94 focused CMS/event/form
tests and 11 authentication regressions. Local frontend checks used Node
22.23.2; the integrated CI/builder uses Node 26. Backend CI installs the pinned
requirements for Python 3.11 and 3.12, including bcrypt 5, rather than treating
the workstation's installed Python packages as that compatibility proof.

1. Validate the resolved tree, lock/manifest agreement and absence of conflict
   markers. Run clean dependency installation, lint, typecheck and production build.
2. Push the integration commit and require the protected PR's current-head checks,
   including both Python versions, browser checks, dependency/security guards,
   monitoring configuration, Docker builds and disposable integration environments.
3. Use a normal merge after checks succeed, preserving both histories. Read back
   GitHub's merged state and merge commit; do not infer success from an attempted call.
4. Fetch origin, fast-forward local main, then verify every captured remote tip,
   local branch tip and existing detached worktree revision is an ancestor of main.
   Keep a clean working tree. Existing branch refs/worktrees are not deleted.

Raw inventory, dependency validation and CI evidence are retained outside Git in
the integration evidence directory. The PR links the exact candidate workflow runs.

## Development workflow

Begin new development from local `main` after a fast-forward update from
`origin/main`. Keep this as the common source baseline instead of continuing the
old CMS release line. Main remains protected with current-head CI and PR rules;
publishing future changes must still satisfy those rules. This preference does
not authorize weakening repository protections or rewriting release tags.

The installed production application remains separately identified by its
deployment record. Telegram delivery still requires private bot/chat setup as
documented in [Telegram alerting](TELEGRAM-ALERTING.md).
