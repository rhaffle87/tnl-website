# Project workflow

- The owner requires all development directly on `main` as of 6 December 2026.
- Keep the primary workspace on `main`. Commit and push changes directly to
  `origin/main` after the relevant checks pass.
- Do not create feature, fix, release, verification, or archival branches, or open
  pull requests, unless the owner explicitly changes this instruction.
- Preserve concurrent edits and existing branch protection. Never force-push
  `main`. Store recovery archives outside the repository instead of creating
  backup branches.

# Graphify workflow

Work on repository `rhaffle87/tnl-website` (repository_id: `rhaffle87/tnl-website`) using Graphify before scanning local files broadly.

Workflow:
1. Context & Entry Points: Call `recall` for prior decisions/notes on the topic, and `graphify_rank_files` (or `query_graph`) to narrow down the relevant files. Skip `list_workspaces` and `list_repositories` since the repo is already `rhaffle87/tnl-website`.
2. Symbol & Dependency Mapping: Use `graphify_find` -> `graphify_node` to locate and read target symbols, `graphify_callers` / `graphify_trace` for call paths, and `graphify_file_neighbors` / `graphify_imports_exports` for module boundaries.
3. Pre-Edit Risk Check: Before modifying any symbol or file, run `graphify_impact` (`include_risk=true`) and `graphify_tests_for` to catch downstream callers and linked tests.
4. Verification Rules:
   - Check `resolved` on `graphify_node` results; if `resolved: semantic`, state that the exact symbol wasn't found and verify the substituted symbol before trusting it.
   - Graphify reflects the indexed commit, not uncommitted local edits—read the actual local files before writing changes.
   - Only call `remember` if explicitly asked to save a decision or memory.

Quick task-specific add-ons:
- **Feature / bug trace:** Trace the end-to-end flow for `<feature/route/error>` in `rhaffle87/tnl-website` using `query_graph`, `graphify_find`, and `graphify_trace`, then verify the exact local files before proposing a fix.
- **Safe refactor:** Run `graphify_impact` (`include_risk=true`), `graphify_callers`, and `graphify_tests_for` on `<symbol or file>` in `rhaffle87/tnl-website`, summarize blast radius, then wait for confirmation before editing.
- **Onboarding / architecture slice:** Use `graphify_rank_files` and `graphify_imports_exports` on `<subsystem>` in `rhaffle87/tnl-website` to map key entry points, data flow, and shared dependencies with file paths.
