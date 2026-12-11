# Frontend lint configuration — oxlint

`frontend/.oxlintrc.json` configures `oxlint` (`1.96.0`) with `plugins: ["react", "typescript"]`
and explicit error rules:
- `react/no-danger-with-children`
- `no-debugger`
- `no-duplicate-imports`
- `no-unreachable`
- `no-unsafe-finally`

No global or per-file `react/only-export-components` overrides are currently needed in
`frontend/.oxlintrc.json`. Running `npm run lint` (`oxlint`) must remain at **0 warnings and 0 errors**
(verified at `236 files` on `1f55c0a`). Do not widen lint suppressions to hide React hook
or export violations; prefer moving pure helpers into `.ts` modules when appropriate.

Historical reference of non-component helper exports previously documented across `.tsx` files:

| File | Allowed export names |
| --- | --- |
| `src/components/admin/editor/RichTextField.tsx` | `countWords`, `escapeHtml`, `htmlToPlainText`, `isSafeHref`, `normalizeHtml` |
| `src/components/admin/repeaters/KeyValueMapEditor.tsx` | `MEMBER_SOCIAL_PRESETS` |
| `src/components/site/Blocks.tsx` | `useMembersForBlocks` |
| `src/components/site/Chrome.tsx` | `isRegistrationTarget` |
| `src/components/site/Primitives.tsx` | `formatDate` |
| `src/components/site/SmoothScrollProvider.tsx` | `useSmoothScroll` |
| `src/components/site/SpotlightCard.tsx` | `cancelSpotlightFrame`, `handleSpotlightPointerEnter`, `handleSpotlightPointerMove` |
| `src/components/ui/badge.tsx` | `badgeVariants` |
| `src/components/ui/button.tsx` | `buttonVariants` |
| `src/components/ui/tabs.tsx` | `tabsListVariants` |
| `src/pages/admin/AdminLayout.tsx` | `NAV_GROUPS` |
| `src/pages/admin/screens/RegistrarPage.tsx` | `publishedEventQuota` |
| `src/pages/admin/AdminUI.tsx` | `adminError`, `issuesFromError` |
| `src/pages/admin/ContentManager.tsx` | `RESOURCE_SPECS`, `emptyDraft`, `toForm`, `toPayload` |

Semua adalah fungsi/metadata deterministik tanpa state komponen, sehingga aman untuk HMR.
Aturan tetap aktif untuk export baru di luar daftar per-file ini.
