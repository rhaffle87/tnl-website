# Pengelompokan perubahan lokal - 2 Desember 2026

Baseline Git: `9e0f6656dffd13bef7c8dca9d9bf7ca227e77000`. Snapshot awal: **77 berkas** (51 tracked berubah, 26 baru).
Cadangan byte asli dan patch per kelompok: `E:/Temp/kilo/tnl-local-followup-20261202/`.
Tidak ada reset, stash, penghapusan pekerjaan, staging massal, commit atau deployment pada tindak lanjut ini.

Pengelompokan disimpan sebagai manifest/patch sehingga pekerjaan tetap berada di checkout semula.
Patch hanya memuat diff tracked; berkas baru ikut disalin ke snapshot terpisah.
Ini persiapan batch review/commit, bukan klaim bahwa semua batch sudah siap dirilis.

## Batch dan urutan yang disarankan

| Batch | Berkas awal | Pemeriksaan / ketergantungan sebelum rilis |
|---|---:|---|
| Frontend UX dan aksesibilitas | 8 | Axe, keyboard, formulir panjang dan EN/ID; perubahan teks privasi memerlukan bukti operasional serta review pemilik kebijakan. |
| Tooling frontend dan dependency | 5 | Lockfile, lint/typecheck/build dan unit suite; audit dependency nol pada kandidat lokal, bukan build produksi yang sudah terpasang. |
| Boundary keamanan backend dan build context | 22 | 422 tes backend isolated; Docker build nyata belum diverifikasi. Sertakan compatibility sanitizer bersama review consumer/import. |
| Workflow CI | 1 | Push filter dan YAML diperiksa lokal; bergantung pada scripts/audit yang masih baru. Required checks/branch rules belum diubah. |
| Backup, deployment dan proxy | 19 | 116 helper lintas operasi/migrasi, parser PowerShell, prasyarat protected config dan restore drill. Jangan adopsi ke server dalam sesi lokal ini. |
| Migrasi media | 4 | Termasuk dalam 116 helper; --apply/--archive-originals tidak dijalankan. Persyaratan backup, protected config dan review referensi tetap berlaku. |
| Dokumentasi dan alat audit | 18 | Pisahkan klaim historis, rilis frontend 414baff, perbaikan lokal dan hal yang belum dibuktikan. |

Backend cleanup import/unused local pada batch keamanan bersifat nonfungsional; jangan memisahkan consumer import dari compatibility helper secara sembarang.
Dua komentar sanitizer pada frontend tergolong dependency lintas batch backend, meskipun berada pada direktori frontend.

## Perubahan baru pada tindak lanjut ini

- `frontend/src/components/site/RegistrationDialog.tsx`: pindahkan fokus judul setelah showModal dan pulihkan opener saat cleanup/unmount React.
- `frontend/src/components/site/RegistrationForm.tsx`: fokus error ke kolom invalid pertama; fallback ke ringkasan error.
- `frontend/src/__tests__/auth/RegistrationDialogA11y.test.tsx`: assertion fokus kolom dan ringkasan, sambil mempertahankan perubahan sebelumnya.
- `frontend/e2e/frontend-ux-followup.spec.ts`: regresi formulir panjang, error 422, reflow 320/768/1024, Escape dan focus return.
- Dokumen pengelompokan, triage dan verifikasi ini.

## Ledger snapshot awal per berkas

Hash berikut mengidentifikasi keadaan sebelum tambahan perbaikan fokus. Snapshot asli tidak ditimpa.

| Berkas | Kelompok | Status | SHA256 snapshot awal |
|---|---|---|---|
| `.env.example` | backend-security-containment | modified | `d0e5bd92f4b61c5c312c1b4b3166f56491942f77479f827d21d1e05d5c23e52a` |
| `.github/workflows/ci.yml` | ci-workflow | modified | `f39a26b08e2d14a49c72bc3abcef1275aaa5806c845d85e807829cee36f4f4d3` |
| `.gitignore` | backend-security-containment | modified | `d266a2248cc6da94313c5d44e4893d563476cf53d25aeab73ad47269d54e7629` |
| `README.md` | audit-documentation-tooling | modified | `61ec7b350af8f3cd84edd63d0623dddc1e25a366cde0041c7dab7dc873bb626d` |
| `SECURITY.md` | backend-security-containment | untracked | `ec5cda91ae504681fd32b2318f1a1c028ac3efff7616a9c14b664458f8311311` |
| `backend/.dockerignore` | backend-security-containment | untracked | `768f9ac932e7a6b1f320ee3aee335a672d568f634aff0389af1f3f9f240170bd` |
| `backend/lib/advisor.py` | backend-security-containment | modified | `6a2054216578ac91f6b193bf62fa3aa3fd8663d654de963a46e73b87d00dd8c0` |
| `backend/lib/quality.py` | backend-security-containment | modified | `d98971c8a0f14a4f07f2d380011943d8ce9f02727d0a0b0fa35765204c6a7a40` |
| `backend/lib/sanitize.py` | backend-security-containment | modified | `1c319a136c15051e2a1e6a58f832ef834212a4c133af6cd6b05bc900424b6443` |
| `backend/lib/storage.py` | backend-security-containment | modified | `e677f23060ddafc2534260a6dda135fc387ce626a69c906fd90f3178e00919b8` |
| `backend/routers/media.py` | backend-security-containment | modified | `cd5595e7fad20b6992856d36fc1828e9b2ebcce9da334539112d10437fe0aa81` |
| `backend/routers/public.py` | backend-security-containment | modified | `baa0135674f0ad451c71ff3ad42584f157eda8c20596fa12103c7f6cdc2faafe` |
| `backend/routers/registrar.py` | backend-security-containment | modified | `95d4ff0f60faa68ffad4d081ac1b2b3263c8c1bc437671ac540e6677530a25a6` |
| `backend/ruff.toml` | backend-security-containment | modified | `058e9a96773ed2e31d86f8e5e77d5627c1964526c73c101ecd6cfe3b117a9397` |
| `backend/server.py` | backend-security-containment | modified | `18c9c73b4718485c60f4b9bc0bd1eb78d7a3c777e0845313255b215e8dcd3ff7` |
| `backend/tests/test_auth_rbac_security.py` | backend-security-containment | modified | `a6981b40748378f0cb56f2af7903604a01eba595673985f095b82a53b2e719f8` |
| `backend/tests/test_figma_sync.py` | backend-security-containment | modified | `8a201ffd30cf750d33df5f836a99af698147911ed35978ee2f155417ade87126` |
| `backend/tests/test_health_db_indexes.py` | backend-security-containment | modified | `55f8eaf9055fa5426ce3e6e386b77b457d368601a0f7bdaa26cbcfbff0aa0401` |
| `backend/tests/test_registration_upload_deletion.py` | backend-security-containment | modified | `6462c3b6d9d65730f10366717d5fef3c8a37af22adf399c7c265184a6e1e51bc` |
| `backend/tests/test_request_boundaries.py` | backend-security-containment | untracked | `b1dbe7506d3ad69d66427b9abdb5ae537c7258ba713d8dc6f99b06a0b8c71a10` |
| `backend/tests/test_security_hardening.py` | backend-security-containment | modified | `059ff1de140c37956ad52189649779c572635f9f90919be4ee0dc6941995e15f` |
| `backend/tests/test_storage_failure_boundaries.py` | backend-security-containment | untracked | `e8b61e45cc0c050c3a05cc7515691ddfbc5909c65e179f8b01b330810555a593` |
| `backend/tests/test_workflow_integrity.py` | backend-security-containment | modified | `26d9d1b15f9207f45b53cadd69aa63a8981affb14f0d770c8e5f49778e5cc7b5` |
| `docs/adr/005-deployment.md` | audit-documentation-tooling | modified | `5c9cd475543dff5e8e8d76d202ba25d67c60baf0ba87bc4b8594a8d61dac5a6b` |
| `docs/adr/README.md` | audit-documentation-tooling | modified | `d7138459d08adecc5412927a4e254d1508a0b85ada4d944df1a9920722584f60` |
| `docs/audit/2026-12-02/evidence.json` | audit-documentation-tooling | untracked | `289ca90664f07fa56a36ed6343ccb26ae2e491620df67f26978a2ec9f9ee79bb` |
| `docs/audit/2026-12-02/inventory.csv` | audit-documentation-tooling | untracked | `b61519ec7d02bb301928d4da0749043639379fc0da5502a9a8dd4e750f5cc0f6` |
| `docs/audit/README.md` | audit-documentation-tooling | untracked | `74d219b3dd40f4cdaa2adfabd534ca5cee9051a7ded5379bfcd2a61748b1b98b` |
| `docs/audit/whole-site-audit-2026-12-02.md` | audit-documentation-tooling | untracked | `cf01354c2c96a089e45d5cba55d949eeaf704e793c0adbbecde4bea7744d4fbc` |
| `docs/migration/current-state-audit.md` | audit-documentation-tooling | modified | `cb22d981b357b2eb386fc1013b8186064fdef722e34a1d45b6cae87f5f46d15a` |
| `docs/migration/migration-plan.md` | audit-documentation-tooling | modified | `24721fa94c964a9ed97848248f5f09db9ccf3ba18f3cc4ab41942dcc370e0b64` |
| `docs/migration/migration-report.md` | audit-documentation-tooling | modified | `29f710f58d2f94e5dbb8746702fc7b0ac15326a54a4de7c2fd974179d9529822` |
| `docs/migration/target-architecture.md` | audit-documentation-tooling | modified | `24bcca2036c60e529f1606f17fe358bbd443fff90dead1a71f3cf1ac5c5a8563` |
| `docs/ops/BACKUP-AND-CI-RUNBOOK.md` | audit-documentation-tooling | modified | `0b9f95c6a7328ad2ee078edc99e503c9034185f063f2de039c71adfbdd110fe2` |
| `docs/ops/registration-upload-incident-2026-12-02.md` | audit-documentation-tooling | untracked | `6255537d438ba00c83b1fba3b0d2cb48aab0d9fa85e2e04a0fa79d8a6e9afafd` |
| `frontend/.dockerignore` | backend-security-containment | modified | `5cc8121a211e7cbc4c85343900f9abdb221e2d1bcccbd82b57928935ba270667` |
| `frontend/e2e/accessibility.spec.ts` | frontend-ux-accessibility | modified | `3bad58a3a158140bf59ef772b3400eb770861c9748a92e6a052219983233db1c` |
| `frontend/package-lock.json` | frontend-tooling-dependencies | modified | `48b4851fc18f785c102c312659e1a13adf07ee18437bd357f2639a64c4d37525` |
| `frontend/package.json` | frontend-tooling-dependencies | modified | `15f9276ef9bd5feafd642914a630d002aae74cb6cef4cd53f0386d1b1583a2db` |
| `frontend/src/__tests__/auth/RegistrationDialogA11y.test.tsx` | frontend-ux-accessibility | modified | `5e2b6c4bf523acbca11e49541c7286006fe4229f9835eefb1e8e7e6d555fca0d` |
| `frontend/src/__tests__/pages/LegalPages.test.tsx` | frontend-ux-accessibility | modified | `11042cfbde4ee799931d008e1846b2513da9aa5edcc42b4acd7ebafdd614433a` |
| `frontend/src/components/admin/editor/RichTextField.tsx` | frontend-ux-accessibility | modified | `3feee0a2a0d5175116fe6bacb78035bf6eafa937567523cfca1a5a8100574064` |
| `frontend/src/components/site/Blocks.tsx` | frontend-ux-accessibility | modified | `0fe7dea629311ad21b3452db064b66632723023313307eb6fe3fcd5a334c71b4` |
| `frontend/src/components/site/RegistrationDialog.tsx` | frontend-ux-accessibility | modified | `dfe85db9ae2520d4b73a646ee98e63f10e130e9f2b7d4182686ccefc6a2f0069` |
| `frontend/src/components/site/registration-dialog.css` | frontend-ux-accessibility | untracked | `93bbf67c1e5b00cc47ed6650174d3d4f1162dbaddc3c35dcec98cd6186e28662` |
| `frontend/src/lib/adapters/lucide-react.tsx` | frontend-tooling-dependencies | modified | `b5eb54a41f8a1ee2d6ed1dcf5ae746130c50de3de3ee1fcc8dac5bf529c997c0` |
| `frontend/src/pages/LegalPages.tsx` | frontend-ux-accessibility | modified | `25ca59afa537dcedecee11a0f99d3582f744b31f9939802574b0166f74b1b132` |
| `frontend/vite.config.ts` | frontend-tooling-dependencies | modified | `d80ad9e81ce9d7c3e95c89a55d0c207b93885957bca335cd7a97f967ea54a1f2` |
| `frontend/vitest.config.ts` | frontend-tooling-dependencies | modified | `a6120c1ef0a13828174c06e84ff376c003da2f05d948dbf383ed5b48f4196123` |
| `scripts/audit/README.md` | audit-documentation-tooling | untracked | `db942eca2d28bd83a6925a1370ceeefaf0bfe436b139b16c9d52e8aae1f03a99` |
| `scripts/audit/browser-audit.cjs` | audit-documentation-tooling | untracked | `e07c5f076133b5088601d4b5e186461e3f8992b1892f74dd9f5dc6a61a38d24a` |
| `scripts/audit/inventory.py` | audit-documentation-tooling | untracked | `ca53be9615a82df92882b587f94189af93f300acab3f756bede572ca4fc98e28` |
| `scripts/audit/live_probe.py` | audit-documentation-tooling | untracked | `290d0d6e6d7b96e2cf4e5e6677e5291cd7145d9a6d65f62a83ba73256b41f0af` |
| `scripts/audit/publication_facts.py` | audit-documentation-tooling | untracked | `21bf819c2acf37bad99b340224dc116bde7ca19519662c371f06056ff53327f3` |
| `scripts/audit/test_backup_health.py` | operations-backup-proxy | untracked | `27e11c964905c7a807a2ed1d001175fa0e6387f630c5e6b04ad1223f0c93a8f6` |
| `scripts/audit/test_database_backup_job.py` | operations-backup-proxy | untracked | `426cc6b8bfcbeb4700c32dc5b35e7d716880a8722a91d5e0da2a947e7da46051` |
| `scripts/audit/test_legacy_backup_job.py` | operations-backup-proxy | untracked | `dbda2494bbe320c8f43a962bedb1ace3a69d629372eb1147d970a2614b3aa079` |
| `scripts/audit/test_manual_backup_wrapper.py` | operations-backup-proxy | untracked | `38924171dea7032785210d601b6dcb39083dc3cf0dc2b706858bc77a84b951b9` |
| `scripts/audit/test_media_migration_publication.py` | media-migration | untracked | `9d6697004c2cdaa7440291c1efe9f23c860783de36aa9369f8c5c0c66b349134` |
| `scripts/audit/test_media_migration_rewrite.py` | media-migration | untracked | `5eaf703dc42940daceb59f70a753d741f7df552541e7a5036fae1531bbaec0d1` |
| `scripts/audit/test_media_migration_temp.py` | media-migration | untracked | `7d9ba12466a16cd560453a670d65dcb583f58248391695a67b48d081ec02cd1f` |
| `scripts/audit/test_proxy_cache_policy.py` | operations-backup-proxy | untracked | `60710cf39a28dbe92db0dd69e42c5be49a13f64d49d9c7b4a172a9479f179b9c` |
| `scripts/audit/test_restore_drill_metadata.py` | operations-backup-proxy | untracked | `7915040d68eecfc0c76f02dbbee4c2ec3959597b9e67d9b181ec36c3cd31286e` |
| `scripts/deploy/backup-db.ps1` | operations-backup-proxy | modified | `972517edb9a4471461c964ee2fd451297ce0f7724d8ac34d49246191cf2d0ca3` |
| `scripts/deploy/backup-health.ps1` | operations-backup-proxy | untracked | `25cb05f7d11843eb0c49de911dacf7c4d1f2e992178cdf263ba6479d11af9bc1` |
| `scripts/deploy/deploy.ps1` | operations-backup-proxy | modified | `ed82d2d64012fb28ff5cd863e3413a72148ecf10f28f79940d6f4c7804210638` |
| `scripts/deploy/health-check.ps1` | operations-backup-proxy | modified | `1a7b1b32410914425e85765c69d9e183adeed13709ca18da810daf4dbc8f91e0` |
| `scripts/deploy/nginx-ct102.conf` | operations-backup-proxy | modified | `0523528189254e66536efd506707f49b2cd8829561606457740d1c342d8889ff` |
| `scripts/deploy/nginx-ct103.conf` | operations-backup-proxy | modified | `3379fe47b7affc3f7272507146d423f87f5b5b6ddd4cbe19bac00094af5b2c3f` |
| `scripts/deploy/tnl-frontend-nginx.conf` | operations-backup-proxy | modified | `5dee325b4e3d272d79807d911e42f5d6cd330cd3737aa09e02064e65e08ea851` |
| `scripts/deploy/tnl-nginx-body-tmpfiles.conf` | operations-backup-proxy | untracked | `cdbc9163325126de3bf2fc2994b1a481682f71c49ea1e561dd4d5ab0743c6c93` |
| `scripts/monitoring/alert_rules.yml` | operations-backup-proxy | modified | `5640dabc78d289b8297fdde421afabafceccdfc79b563dd84ad27f26c7af3221` |
| `scripts/ops/backup.sh` | operations-backup-proxy | modified | `255a7074dbd2f6895596c7d1443f9559f0fc969d1237d30b02612ac059a68893` |
| `scripts/ops/migrate-media-to-webp.py` | media-migration | modified | `feae767967f38084bca21d8923558a174e8f75ce8799437839822e70fd97a1ad` |
| `scripts/ops/restore-drill.ps1` | operations-backup-proxy | modified | `9189a081b6a3f69b2bd2eba6aa3b48ba46c75e1dee87adc928dbba496ad99b23` |
| `scripts/ops/tnl-backup-db.service` | operations-backup-proxy | modified | `687043cd927f81f1333a9120773b7704241e53d1e1756ea3aa1449c1c8eaabba` |
| `scripts/ops/tnl-backup-db.sh` | operations-backup-proxy | modified | `f15a1e75388178aafb0ac5cdf03c4e234888860472d3d7a2355c11e757a2eba7` |
