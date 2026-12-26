# TNL Website (`rhaffle87/tnl-website`) — AGENTS.md

## 1. Architecture & Separation of Concerns
- `frontend/` — Vite + TypeScript + React SPA (`npm` scripts, Vitest unit tests, Playwright geometry/a11y/PWA specs).
- `backend/` — Python API services (`requirements.txt`, pytest suite).
- `figma-plugin/`, `assets-raw/`, `docs/` — Design bridge, raw assets, and architecture notes.
- Detailed Graphify navigation SOP lives in `.agents/skills/tnl-graphify-workflow/SKILL.md` (load on demand).
- Release verification, WinNAT port workarounds, Dependabot lock sync, and UI guardrails live in `.agents/skills/tnl-release-verification/SKILL.md` (load on demand).

## 2. Verification Commands
- Frontend typecheck & build: `cd frontend; npm run typecheck; npm run build`
- Frontend lint & unit tests: `cd frontend; npm run lint; npm run test`
- Visual / geometry / a11y checks: `cd frontend; npm run test:geometry; npm run test:a11y`
- Visual Hill-Climbing Ratchet (`gemini-decision-2`): `python "C:\Users\Rafli Alif\.gemini\tools\gemini-decision-ratchet.py" visual <screenshot_or_dir>`
- Backend checks: `pytest` (when `backend/` changes).

## 3. Model & Skill Routing
| Task | Model / Harness | Effort | Skill / Tool |
| --- | --- | --- | --- |
| Codebase trace & impact analysis | Orchestrator (Neon + Hydrogen) | Default | `tnl-graphify-workflow` + Graphify MCP |
| Architecture & `/plan` | Gemini 4 Neon (`agy`) | High | `/plan`, `/grill-me` |
| Feature coding & fixes | Gemini 4 Neon (`agy`) | Medium | `react-best-practices`, `typescript-pro` |
| UI/UX polish & motion craft | Claude Opus (via T3 Code) | High | `emil-design-eng`, `improve-animations`, `fixing-accessibility` |
| Multi-domain audit (5+ areas) | `/swarm` (Orchestrator) | Parallel | Isolated `workspace: "share"` workers |
| Visual screenshot QA scoring | `gemini-decision-2` | 0 out tok | `gemini-decision-ratchet.py` |

## 4. Non-Negotiable Rules
1. **Direct on `main`:** All development stays on `main` (per owner directive as of 6 Dec 2026). Commit and push directly to `origin/main` after checks pass; do not create feature/fix/archival branches or PRs unless explicitly asked.
2. **Never force-push `main`:** Enforced deterministically by `.agents/hooks.json`. Store recovery archives outside the repo.
3. **Graphify before broad scans:** Use `tnl-graphify-workflow` (`rhaffle87/tnl-website`) before broad file scans, and always verify uncommitted local files before editing.
4. **No unverified UI ships:** Run `npm run typecheck`, `npm run build`, and visual/a11y verification before pushing UI changes.
5. **No hardcoded secrets:** Enforced deterministically by `.agents/hooks.json`.
