---
name: tnl-graphify-workflow
description: Graphify-first code navigation, impact check, and safe refactor runbook for rhaffle87/tnl-website. Use before scanning local files broadly or editing shared symbols in tnl-website.
---

# Graphify Workflow (`rhaffle87/tnl-website`)

Work on repository `rhaffle87/tnl-website` (`repository_id: rhaffle87/tnl-website`) using Graphify before scanning local files broadly.

## Core Steps
1. **Context & Entry Points:** Call `recall` for prior decisions/notes on the topic, and `graphify_rank_files` (or `query_graph`) to narrow down relevant files. Skip `list_workspaces` and `list_repositories` since the repo is already `rhaffle87/tnl-website`.
2. **Symbol & Dependency Mapping:** Use `graphify_find` -> `graphify_node` to locate and read target symbols, `graphify_callers` / `graphify_trace` for call paths, and `graphify_file_neighbors` / `graphify_imports_exports` for module boundaries.
3. **Pre-Edit Risk Check:** Before modifying any symbol or file, run `graphify_impact` (`include_risk=true`) and `graphify_tests_for` to catch downstream callers and linked tests.
4. **Verification Rules:**
   - Check `resolved` on `graphify_node` results; if `resolved: semantic`, state that the exact symbol wasn't found and verify the substituted symbol before trusting it.
   - Graphify reflects the indexed commit, not uncommitted local edits — always read the actual local files before writing changes.
   - Only call `remember` if explicitly asked to save a decision or memory.

## Task Add-ons
- **Feature / bug trace:** Trace end-to-end flow with `query_graph`, `graphify_find`, and `graphify_trace`, then verify local files before proposing a fix.
- **Safe refactor:** Run `graphify_impact` (`include_risk=true`), `graphify_callers`, and `graphify_tests_for`, summarize blast radius, then wait for confirmation before editing.
- **Onboarding / architecture slice:** Use `graphify_rank_files` and `graphify_imports_exports` on `<subsystem>` to map entry points, data flow, and shared dependencies with file paths.
