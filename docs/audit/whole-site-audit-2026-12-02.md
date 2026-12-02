# Audit menyeluruh website TNL — 2 Desember 2026

> **Tindak lanjut lokal setelah rilis frontend:** Rilis `414baff` dan catatan
> [deployment frontend](../design/FRONTEND-DESIGN-RELEASE-2026-12-02.md) terjadi setelah
> snapshot audit ini. Pengelompokan perubahan, status temuan terbaru berbasis bukti,
> serta batas verifikasi lokal ada pada [triage tindak lanjut](2026-12-02/local-followup-triage.md).
> Hasil historis di bawah dipertahankan; status lokal tidak disamakan dengan deployment.

## Status dan batas kesimpulan

Audit ini menemukan masalah yang perlu ditindaklanjuti; **website belum dinyatakan
sepenuhnya aman, patuh hukum, atau siap dirilis tanpa syarat**. Perbaikan kode pada
working tree bersifat lokal. Audit tidak mengubah konten CMS, registrasi, kredensial,
konfigurasi GitHub, service, atau konfigurasi Nginx produksi.

> **Perubahan setelah snapshot audit:** Pada 2 Desember, Nginx edge kemudian
> mengalami penolakan izin saat menampung upload multipart. Masalah itu diperbaiki
> setelah audit selesai; bukti dan status terbaru ada di
> [catatan insiden upload pendaftaran](../ops/registration-upload-incident-2026-12-02.md).

Baseline repository: `a781105` pada `feat/cms-editor-studio-polish-20261130`.
Rilis aplikasi produksi yang menjadi baseline: `fa9bdb1d0cca83632f5b96e834556ce170d5143c`.
Default branch GitHub saat diperiksa: `main` pada
`b9c62dde0c1d3952c20f7a8317872508f5bd6abb`.

Prioritas terbesar adalah backup database terjadwal yang gagal otorisasi dan sudah
kedaluwarsa. Keberhasilan health endpoint aplikasi tidak membuktikan kesehatan backup.
Tindak lanjut render telah memperoleh full frontend pass **949/949 tes pada 67 file**;
hasil gagal sebelumnya dipertahankan pada bagian 9, dan perbaikannya pada bagian 10.
Hardening backup/restore awal lulus 49 tes helper; tindak lanjut jalur container dan
migrasi kini lulus **74 tes helper** serta validasi sintaks baca-saja di server.
Perbaikan source belum dipasang dan backup produksi belum dibuktikan pulih. Tindak lanjut
rewrite terarah pada bagian 13 memiliki 60 tes migrasi final lulus; 116 helper lulus
pada run penuh sebelum penyesuaian wrapper async native.

## 1. Cakupan per file dan metode

Seluruh **630 file tracked** pada baseline masuk inventaris byte, SHA-256, ukuran,
klasifikasi, pemeriksaan parser yang sesuai, serta deteksi duplikasi berdasarkan hash.
Inventaris tersedia pada [ledger per file](2026-12-02/inventory.csv). Label
`automated-inventory-only` sengaja dipertahankan: inventaris bukan klaim review manual
setiap baris atau bukti bahwa seluruh pernyataan dalam sebuah dokumen benar.

| Kategori inventaris | File | Cakupan sebenarnya |
|---|---:|---|
| Dokumentasi, termasuk panduan skill vendored | 240 | Hash/encoding; fact-check terarah pada klaim operasional dan privasi yang relevan. Panduan vendored tidak disertifikasi ulang seluruh isinya. |
| Aplikasi, termasuk aset di folder aplikasi | 179 | Compiler/linter dan penelusuran kontrol kritis; tidak seluruh file mendapat review manual baris demi baris. |
| Tes | 116 | Inventaris, suite backend/frontend dan sampel browser; cakupan tes bukan bukti semua kemungkinan perilaku. |
| Operasional dan GitHub | 45 | Workflow, deployment, proxy, backup, monitoring dan script berisiko ditinjau terarah. Script migrasi tidak dijalankan. |
| Aset/config lain | 43 | Hash, ukuran, relevansi terhadap build dan kebijakan penyajian. |
| Lock dependency | 7 | Pemeriksaan versi, audit advisory pada dependency produksi, dan kompatibilitas build. |

File baru pada pekerjaan ini—tool audit, tes regresi, helper backup, `.dockerignore`,
`SECURITY.md`, dan laporan ini—ditinjau sebagai perubahan tambahan, bukan disisipkan
ke angka baseline 630. JSONC TypeScript diverifikasi melalui compiler; parser JSON
biasa tidak digunakan untuk menyimpulkan config tersebut rusak. Tidak ditemukan
parse error Python/JSON pada inventaris akhir. `docs/cms-admin-design-research.md`
masih memiliki encoding legacy; tidak dikonversi massal agar riwayat tidak rusak.

Lapisan pemeriksaan:

1. SAST Bandit, Ruff, TypeScript, lint frontend, pencarian sink HTML/URL, file/path,
   shell invocation, authorization, cache, query tak berbatas, dan lifecycle data.
2. Gitleaks terhadap history lokal; scanner melaporkan 185 commit diperiksa.
3. Audit advisory npm dan 49 paket Python pada production lock.
4. Tes regresi terisolasi MongoDB/Redis; tidak memakai database produksi untuk tes tulis.
5. GET/HEAD produksi, probe sesi anonim, inventaris indeks MongoDB read-only,
   metadata backup/service, serta konfigurasi runtime yang hanya dikeluarkan sebagai boolean.
6. Browser nyata pada sebelas rute × dua profil, kemudian regresi kandidat empat profil.
7. Metadata publikasi dibandingkan dengan sumber primer Crossref, tanpa mengubah CMS.

## 2. Temuan berdasarkan prioritas

### P1-01 — Backup database terjadwal gagal dan terlalu lama

**Bukti produksi:** timer aktif, tetapi service terakhir memiliki `Result=exit-code`
dan `ExecMainStatus=1`. Arsip yang dituju `latest.archive.gz` masih bertanggal
28 November 2026, berukuran 116.759 byte. Pada pemeriksaan berikutnya usianya sekitar
96 jam. Klasifikasi journal mengonfirmasi kegagalan otorisasi MongoDB. Prometheus
menampilkan `MongodbBackupStale` berstatus **firing**, aktif sejak
`2026-11-29T08:46:59.000821588Z`.

`scripts/deploy/health-check.ps1` sebelumnya memakai `ls -lh` pada symlink, sehingga
ukuran 53 byte adalah panjang tautan, bukan ukuran arsip. Keberadaan tautan lama
menyebabkan PASS palsu meskipun job gagal.

**Diperbaiki lokal:** helper `backup-health.ps1` memvalidasi target symlink dengan
`stat -L`, ukuran nonzero, timestamp/freshness, serta hasil service. Tes mencakup
arsip lama, kosong, hilang, timestamp masa depan, dan service gagal. Pemeriksaan
live memakai helper baru sekarang menghasilkan FAIL yang benar untuk backup DB.

**Belum selesai di produksi:** perbaiki kredensial/hak akses job mongodump melalui
konfigurasi rahasia server, jalankan satu backup baru, verifikasi arsip dan restore
terisolasi, lalu pastikan alert pulih. Jangan menaruh URI/password dalam Git atau
menyalinnya ke laporan. Jangan menghapus backup lama ketika memperbaiki job.

Backup media terjadwal berhasil: target 69.302.278 byte dan service terakhir sukses.
Keberadaan backup manual rilis tidak menggantikan pemulihan jadwal backup otomatis.

### P1-02 — Perlindungan branch dan bukti CI rilis belum memadai

**Bukti GitHub:** repository publik; `main` memiliki `protected=false`; endpoint
branch protection menyatakan branch tidak dilindungi, dan daftar ruleset kosong.
Commit `a781105` tidak memiliki check run. CI sukses terbaru yang diperiksa menguji
commit default branch di atas, bukan otomatis commit fitur yang terpasang.

**Diperbaiki lokal:** CI push tidak lagi dibatasi ke `main/develop`, sehingga push
commit pada feature branch juga mendapat pemeriksaan. Exclusion secret guard
dipersempit dari semua nama yang mengandung `test` menjadi path/ekstensi tes yang
spesifik; file produksi dengan nama kebetulan serupa tidak otomatis dikecualikan.

**Tindak lanjut administrator:** aktifkan branch protection/ruleset dengan review dan
required checks yang sesuai; verifikasi check pada SHA rilis yang sebenarnya. Perubahan
workflow lokal belum mengaktifkan aturan server GitHub.

### P1-03 — Build context Docker dapat membawa rahasia lokal

Backend menggunakan `COPY . .` tanpa `.dockerignore`; frontend belum mengecualikan
file `.env`. Gitignore tidak melindungi Docker build context. Ini merupakan risiko
secrets masuk image ketika build dilakukan dari checkout dengan runtime secrets.
Tidak ada bukti dari audit ini bahwa image berisi rahasia pernah dipublikasikan.

**Diperbaiki lokal:** `.dockerignore` backend mengecualikan env, signing files,
private media/uploads, virtualenv, cache dan log. Frontend juga mengecualikan env,
key dan artefak tes. `.env.example` tetap tersedia. Gitignore diperluas untuk signing
files, private keys, log dan file temporer.

Docker daemon lokal tidak tersedia. Karena itu pengujian image/context/container
tetap perlu dijalankan pada Docker/CI; source check bukan pengganti build nyata.
Produksi yang diperiksa menggunakan service systemd, bukan image ini.

### P2-01 — Origin mutasi sesi belum diperiksa aplikasi

Sebelumnya cookie sesi dan SameSite merupakan kontrol utama, tanpa validasi Origin
untuk mutasi. Same-site sibling origin tetap perlu dipertimbangkan. Regresi isolated
membuktikan logout dari origin tak dipercaya sebelumnya dapat menghapus sesi ketika
cookie disertakan; tidak ada percobaan logout pada akun produksi.

**Diperbaiki lokal:** sebelum parsing body/routing, mutasi yang membawa cookie sesi
dan endpoint auth memeriksa Origin terhadap origin request atau allowlist CORS eksplisit.
Fetch Metadata `cross-site` tanpa Origin ditolak. Origin `null`, malformed atau wildcard
tidak menjadi origin tepercaya. Non-browser client tanpa kedua header tetap didukung;
ini bukan klaim penerapan token CSRF universal. CORS tetap allowlist, bukan wildcard
dengan credentials. Klien browser same-origin dan allowlist eksplisit diuji tetap bekerja.

### P2-02 — Respons privat bergantung pada proxy untuk no-store

Direct ASGI/container response auth/admin sebelumnya tidak selalu memiliki no-store.
Edge produksi sudah menerapkan no-store pada sampel API yang diuji.

**Diperbaiki lokal:** middleware menambahkan `private, no-store, max-age=0` dan
`X-Robots-Tag: noindex, nofollow` pada respons `/api/admin/` dan `/api/auth/`, termasuk
error origin. Tes memeriksa endpoint autentikasi, users dan settings secara langsung.

### P2-03 — Rate limit registrasi terlambat menahan biaya parsing

`submit_registration()` sebelumnya melakukan parsing multipart dan verifikasi captcha
sebelum menghitung attempt. File dapat diparsing/spool sebelum attempt ditolak.

**Diperbaiki lokal:** batas `registration_try` dijalankan sebelum parsing multipart
dan request captcha. Batas submit sukses yang terpisah tetap dipertahankan. Regresi
memastikan parser tidak dipanggil ketika limiter sudah mengembalikan 429.

### P2-04 — Batas media belum melakukan canonical symlink resolution

Guard media memakai `abspath`. Isolated fixture membuktikan symlink di dalam media root
dapat menunjuk file di luar root dan sebelumnya disajikan 200. Eksploitasi memerlukan
kemampuan membuat symlink di filesystem; uploader biasa tidak dibuktikan memiliki
kemampuan tersebut. Jangan menyebutnya remote compromise yang sudah terbukti.

**Diperbaiki lokal:** `realpath` digunakan untuk root dan target sebelum common-path
check. Exception handling dipersempit; penolakan akses tidak ditelan catch-all.
Kasus symlink keluar root diuji dengan file sentinel lokal.

### P2-05 — Kegagalan delete S3 ditelan sebagai sukses

Adapter `delete_object()` sebelumnya menelan seluruh exception S3, sehingga caller
dapat menghapus metadata CMS meskipun object belum terhapus. Ini menghilangkan referensi
yang diperlukan untuk retry dan berisiko menghasilkan klaim penghapusan palsu.

**Diperbaiki lokal:** kegagalan diteruskan; caller tidak melanjutkan penghapusan metadata
sebagai sukses. Regresi fake storage membuktikan error tidak ditelan. Tidak ada delete
object pada storage produksi. Penghapusan multi-derivative belum menjadi transaksi
atomik; metadata tetap diperlukan untuk retry apabila ada kegagalan parsial.

### P2-06 — Advisory tool build npm

Scan awal melaporkan empat node dependency moderate pada rantai Workbox/glob/minimatch,
tanpa high/critical. Versi perantara glob 13.0.7 masih memiliki advisory lain, sehingga
tidak dianggap selesai hanya karena satu advisory awal teratasi.

**Diperbaiki lokal:** override yang terarah pada `workbox-build → glob 15.0.0 →
minimatch 11.0.10`, dengan lockfile diperbarui. Audit akhir npm melaporkan nol advisory.
Node 22 yang dipakai proyek sesuai engine dependency. Build serta tes PWA tetap
diperlukan untuk memastikan kompatibilitas override, bukan hanya melihat audit zero.
Jangan menjalankan downgrade/major rewrite `npm audit fix --force` tanpa review.

Production Python lock: 49 paket diperiksa dan tidak memiliki advisory yang dikenal.
Resolver audit awal di Windows gagal karena dependency platform `colorama` tidak
tercantum pada lock Linux. Audit final memakai `--no-deps --disable-pip` terhadap
seluruh pin yang ada; ini bukan bukti resolver lintas platform lengkap berhasil.

### P2-07 — Kebijakan cache artwork tidak sesuai nama file

Semua `/assets/` sebelumnya mendapat immutable satu tahun, termasuk artwork
`/assets/events/portal-network.svg` yang namanya tetap saat isinya diganti.

**Diperbaiki lokal:** immutable diterapkan ke nama aset hasil build ber-hash; aset
public dengan nama stabil mendapat cache satu jam dan revalidation. Dua template
frontend diperbarui. Dua belas tes memeriksa contoh hashed JS/font, poster/artwork,
API privat dan index HTML. Syntax tiga kandidat Nginx lolos pada binary server
menggunakan config memory-backed; tidak ada file config dipasang atau service direload.

### P2-08 — Aksesibilitas tabel kebijakan privasi di mobile

Audit live 22 kombinasi menemukan `scrollable-region-focusable` pada dua tabel
halaman privasi dalam profil mobile ID/dark. Profil lain tidak membuktikan kepatuhan
semua kondisi hanya karena hasil otomatisnya bersih.

**Diperbaiki lokal:** region tabel memiliki nama yang jelas dan `tabIndex=0`.
Tes browser EN/ID pada desktop/mobile dan light/dark memastikan fokus keyboard,
visibilitas tabel, dan hasil Axe A/AA. Konten tabel tidak diubah untuk menghindari tes.

### P2-09 — Konfigurasi akun dan layanan operasional

Query read-only menemukan satu staf aktif dan nol staf aktif dengan TOTP. Boolean
konfigurasi proses service mengonfirmasi `COOKIE_SECURE=true`, workflow worker aktif,
SMTP tidak dikonfigurasi dan Turnstile tidak dikonfigurasi.

2FA dan CAPTCHA adalah fitur yang tersedia, bukan kontrol yang otomatis aktif. SMTP
yang belum dikonfigurasi berarti pengiriman email/recovery perlu dibuktikan sebelum
diandalkan; antrian durable tidak membuktikan email terkirim. Enrollment TOTP harus
dilakukan pemilik akun dengan recovery code yang disimpan aman. Tidak ada kredensial
yang dibaca ke output atau dirotasi pada audit ini.

Prometheus dapat mendeteksi stale backup. Status pengiriman Alertmanager tidak berhasil
diperiksa melalui endpoint yang dicoba; source default memakai `no_delivery_configured`.
Jangan menyimpulkan notifikasi sudah sampai ke operator hanya karena alert firing.

### P2-10 — Performa rendering dan batas pengukuran

Pada sampel live, total transfer same-origin per navigasi berada sekitar 499.035–1.726.878
byte. `/activity` merupakan sampel terberat. Entry JS utama baseline lokal sekitar
464.737 byte mentah / 132.290 byte gzip; editor terpisah sekitar 132.605 byte gzip dan
tidak otomatis termasuk initial public route hanya karena ada di dist.

LCP diagnostik pada 22 sampel berada 1.056–6.008 ms. Observer juga merekam layout shift
yang perlu ditelusuri; trace tambahan pada Activity mengidentifikasi perpindahan area
equipment ketika data/layout berubah. Field `cls` pada raw run awal adalah jumlah
entry layout-shift, **bukan** perhitungan maximum session window CLS resmi. Tool baru
menamakannya `layoutShiftSum` agar tidak menyesatkan.

Sampel bukan Lighthouse terisolasi, throttled mobile, CrUX atau data pengguna nyata.
Harness menggunakan Playwright routing untuk memblokir mutasi; menurut dokumentasi
Playwright, routing menonaktifkan HTTP cache. Angka transfer tersebut tidak boleh
dipakai sebagai ukuran warm-cache kunjungan normal.
Pekerjaan lanjutan: profil cold/warm load terisolasi; ukur image dimensions dan loading
states, reservasi layout berdasarkan bukti, serta review request waterfall/font/data.
Jangan menerapkan min-height acak, menghapus konten atau mematikan animasi hanya agar
angka audit turun.

**Perbaikan terukur pada tooling:** adapter brand icon mengimpor barrel yang mengevaluasi
ribuan modul pada runtime unbundled. Diubah ke 13 public per-icon exports paket, tanpa
mengubah API icon komponen. Lima file regresi yang sebelumnya gagal/import lambat
kemudian lulus 109 tes dalam 68,51 detik. Ini bukti perbaikan jalur import/dev/test,
bukan klaim latensi produksi turun dengan persentase yang sama.

Run berikutnya dengan dependency stabil menyisakan satu timeout pada tes list 125 baris
(946/947 lulus). Review menemukan setiap menu baris menginisialisasi context/effect
dialog konfirmasi tertutup. Kandidat lokal sekarang melakukan lazy initialisation
ketika konfirmasi pertama diminta, kemudian tetap memasangnya untuk menjaga focus
return. Batas waktu tes dan assertion tetap dipertahankan; hasil verifikasi sesudah
optimasi ini dicatat pada bagian final di bawah.

Profil dua worker masih menimbulkan timeout pada dua skenario list DOM-heavy ketika
build/suite lain memakai CPU bersamaan; seluruh 100 assertion lainnya pada run tiga
file tersebut lulus. Ini dicatat sebagai sensitivitas resource, bukan hasil full pass.
Profil serial satu worker diuji tanpa instalasi dependency atau build bersamaan.
Timeout 5 detik dan seluruh assertion tetap berlaku. Profil parallel belum dinyatakan stabil.
Run serial pada tahap audit awal tetap menghasilkan satu timeout, dan tes yang sama juga gagal ketika
dijalankan sendiri. Karena itu masalah tidak boleh diatribusikan hanya pada pekerjaan
paralel. Optimasi dialog belum menyelesaikan seluruh biaya render list; profiling dan
perbaikan paginasi/rendering masih terbuka pada tahap tersebut. Hasil tindak lanjut
komponen baris dan suite berikutnya dicatat terpisah pada bagian 10.
Pembatas satu worker tidak dipertahankan sebagai default karena tidak menyelesaikan
kegagalan dan memperpanjang suite menjadi sekitar 17,6 menit. Hasil run serial tetap
disimpan sebagai bukti; konfigurasi worker default sebelumnya dipertahankan.

### P3 — Hardening dan debt yang tetap terbuka

- CSP live memiliki `script-src 'unsafe-inline'`. Header ada, tetapi tidak tepat disebut
  strict nonce/hash-based CSP. Perubahan memerlukan inventaris inline bootstrap/JSON-LD
  dan pengujian kompatibilitas, bukan menghapus izin secara membabi buta.
- Docker backend berjalan sebagai root pada recipe saat ini; produksi systemd nyata
  sudah memakai user `tnl`, `NoNewPrivileges=yes`, `PrivateTmp=yes`, `ProtectSystem=strict`.
  Profil container non-root memerlukan pengujian permission volume dan seed terpisah.
- Session token masih disimpan sebagai bearer value di MongoDB. Pertimbangkan digest
  storage dan migrasi sesi terencana; jangan merotasi seluruh sesi hanya karena audit.
- Beberapa jalur ledger/audit membaca daftar tak berbatas atau melakukan pekerjaan linear
  terhadap volume data. Batas operasional/skala perlu diuji dengan dataset representatif;
  tidak ada load test berat di produksi.
- Source lint React masih memberikan warning yang perlu direview per perilaku. Tidak
  ditutup dengan suppression global atau rewrite effect/focus tanpa pengujian.
- Duplikasi beberapa logo/backend brand asset, `__init__.py` kosong dan re-export helper
  tes disengaja; tidak dihapus hanya karena hash sama.

## 3. Fact-check privasi, konten dan dokumentasi

Pencatatan consent timestamp dan versi sudah ada, tetapi versi hardcoded `2026.1`
belum terikat ke hash/snapshot immutable dari teks kebijakan yang benar-benar disajikan.
Konten legal juga dapat berasal dari CMS. Karena itu field versi saja tidak cukup
membuktikan teks yang disetujui setelah kebijakan diedit. Ini adalah gap teknis
governance **P2**: rancang versioning dan arsip kebijakan sebelum rilis perubahan
kebijakan substantif; jangan membuat persetujuan historis atau mengganti versi lama
secara retroaktif. Koreksi copy pada working tree ini masih perlu melewati review rilis.

| Pernyataan | Bukti/koreksi |
|---|---|
| Backup terenkripsi dan pasti dihapus setelah 14 hari | Tidak dibuktikan. Script menghasilkan gzip/tar, dan minimum tiga arsip dapat melebihi 14 hari. Copy lokal dikoreksi menjadi compressed, access-restricted dan menjelaskan batas rotasi. |
| Password hash terenkripsi | Istilah tidak tepat; implementasi memakai bcrypt. Copy lokal dikoreksi. |
| Semua public data bebas PII | Tidak tepat: profil publik dan verifikasi sertifikat dapat menampilkan nama. Copy dikoreksi ke minimisasi field dan endpoint aktual. |
| CSP ketat / TLS 1.3 wajib | Header CSP ada tetapi unsafe-inline masih aktif; handshake TLS 1.3 berhasil, namun itu tidak membuktikan minimum TLS yang dipaksa. Copy dikoreksi ke HTTPS dan header yang terbukti. |
| Publish event perlu rebuild frontend | README lama keliru untuk aplikasi ini. API dibaca runtime; portal event otomatis tidak memerlukan rebuild kode. README diperbaiki. |
| Static dist tanpa API menampilkan data CMS | Dist tidak menyimpan snapshot database. Tanpa API, region data dapat menunjukkan error/retry; README diperbaiki. |
| Semua konten/struktur dapat diubah CMS | Konten dan opsi yang didukung dapat diubah; template dan fallback legal tetap source code. README diperjelas. |
| Signing dapat memakai file secret persisted secara otomatis | Implementasi saat ini memerlukan environment secret dan fail closed bila tidak tersedia. Komentar root `.env.example` dikoreksi; tidak ada file fallback yang diasumsikan. |
| Institusi, lokasi fisik database, perjanjian DPA/GDPR, komitmen kerahasiaan, dasar hukum dan SLA | Tidak semuanya dapat dibuktikan dari code/SSH. Pemilik proses perlu menyediakan bukti organisasi dan review hukum. Tidak ditandai compliant hanya karena teksnya ada. |

Metadata 21 publikasi diperiksa terhadap Crossref. Hasil awal: sembilan metadata-match,
satu candidate title mismatch yang perlu review, tujuh record tanpa DOI, tiga respons
Crossref 404, dan satu 429. Record yang tidak terverifikasi **tidak otomatis berarti
palsu**; resolver/publisher dan variasi metadata perlu diperiksa. Ledger publikasi pada
folder bukti menyimpan DOI, status sumber dan similarity, tanpa mengubah CMS atau seed.
Kesamaan DOI/judul/tahun juga tidak membuktikan affiliation, citation count, lisensi,
atau kesimpulan penelitian.

Review lanjutan menyelesaikan candidate title mismatch: judul CMS hanya memendekkan
nama lokasi pada akhir judul sumber, dengan DOI/tahun yang sama. Tiga DOI yang mendapat
404 dari Crossref juga mendapat 404 dari resolver doi.org pada pemeriksaan terpisah;
tautannya perlu dikoreksi dari bukti penerbit, tanpa menebak DOI pengganti. Retry terpisah
setelah jeda pada satu respons 429 berhasil dengan metadata-match. Hasil akhirnya:
10 metadata-match, satu judul singkatan yang didukung sumber, tujuh tanpa DOI, dan tiga
tautan DOI yang masih tidak ditemukan. Tujuh record tanpa DOI tetap belum terverifikasi.

Klaim dalam panduan skill pihak ketiga, seluruh isi artikel, hak penggunaan semua foto,
bukti consent anggota, dan semua fakta institusional belum disertifikasi satu per satu.
Permintaan “setiap file” dipenuhi sebagai ledger cakupan yang transparan, bukan label
fakta-terverifikasi pada dokumen yang belum memiliki sumber primer.

## 4. Kontrol yang berhasil dibuktikan pada sampel

- GET anonim admin users/settings/registrations dan auth/me mengembalikan 401.
- Sampel settings/events/members/stats tidak memuat secret/internal keys yang diuji.
  Ini bukan pembuktian rekursif semua endpoint dan semua record sepanjang waktu.
- Private upload sentinel yang tidak ada mengembalikan 404; tidak ada enumerasi file
  peserta nyata atau pembukaan signed private invitation.
- CORS tidak mengizinkan origin tak dipercaya pada probe GET.
- HTTPS certificate validation berhasil; handshake TLS 1.3, sertifikat berakhir
  16 Februari 2027 15:35:59 GMT saat diamati.
- HSTS, CSP, nosniff, frame policy dan referrer policy hadir pada sampel respons.
- Indeks users, sessions TTL, event slug/status, registration uniqueness, audit sequence
  dan privacy jobs benar-benar ditemukan di database, bukan diasumsikan dari source.
- Seluruh 22 halaman/profil live yang disampel memiliki nol JS page error, nol horizontal
  document overflow, nol gambar rusak dan nol img tanpa atribut alt pada kondisi audit.
- Secret scanning dan push protection GitHub aktif. Dependabot alerts dan security updates
  terdeteksi nonaktif; konfigurasi jadwal Dependabot saja tidak mengaktifkan keduanya.

Path `/.env` dan `/.git/config` merespons shell HTML 200, bukan isi secret/config. Ini
soft-404/hygiene issue pada sampel, bukan bukti kebocoran kredensial. Kandidat proxy
lokal kini menolak hidden path dengan 404, sambil mengecualikan `.well-known`.

### Peta penelusuran kontrol kritis

Tabel ini menunjukkan area yang ditelusuri, bukan klaim seluruh baris setiap file
ditinjau manual. Ledger CSV tetap mencakup file lain secara eksplisit.

| File/area | Hal yang diperiksa dan keputusan |
|---|---|
| `backend/server.py` | Batas request browser, CORS, header, health, route registration dan lifespan. Origin/private cache diperbaiki. |
| `backend/lib/auth.py` | Session TTL/auth version, bcrypt, RBAC, proxy IP dan TOTP/recovery replay protection; raw session-at-rest dicatat sebagai debt. |
| `backend/routers/auth.py` | Login, invitation/recovery, last-super-admin dan reauthentication; produksi tidak dipakai untuk percobaan login/tulis. |
| `backend/routers/google_auth.py` | State/nonce/JWKS, domain/allowlist dan langkah 2FA; tidak ada OAuth flow produksi yang dijalankan. |
| `backend/lib/rate_limit.py` | Redis atomic Lua, trusted peer IP, failure behavior; limiter tidak diganti fallback in-process yang menghilangkan koordinasi antarworker. |
| `backend/lib/cache.py` | Namespace/version invalidation dan anonymous boundary; tidak mengubah endpoint privat menjadi cached-public. |
| `backend/lib/db.py` | Source indeks dibandingkan nama indeks produksi yang benar-benar ditemukan. Tidak menjalankan ensure_indexes di produksi. |
| `backend/lib/publishing.py` | HTML parser allowlist, URL policy, public projection dan snapshot draft/live. |
| `backend/lib/sanitize.py` | Divergent implementation dihapus; compatibility import memakai sanitizer canonical. |
| `backend/routers/content.py` | CRUD permission/division, duplicate-as-draft, public/private fields dan live/draft boundary melalui tes; tidak melakukan publikasi produksi. |
| `backend/routers/public.py` | Public projection, dates/state, consent, registration admission/upload, captcha dan limiter ordering. |
| `backend/lib/registration_forms.py` | Required/conditional fields, ukuran/type file, key normalisation dan duplicate field handling lewat suite terisolasi. Bukan malware scanner untuk dokumen. |
| `backend/lib/registration_workflow.py` | Capacity/waitlist/ledger dan durable notification; concurrency/integrity coverage terisolasi tetap dipertahankan. |
| `backend/lib/privacy.py` | Pending erasure, private upload serving/deletion, retention dan outbox/message cleanup; tidak menjalankan retention sweep produksi. |
| `backend/lib/mailer.py` | Durable/encrypted payload dan redacted outbox versus delivery nyata; queue tidak ditafsirkan sebagai SMTP success. |
| `backend/lib/storage.py` | Magic-byte adapter dan penanganan kegagalan S3; error delete tidak lagi ditelan. |
| `backend/routers/media.py` | Private uploads, file gate, traversal dan symlink canonicalisation. |
| `backend/routers/registrar.py` | Permission, export/privacy workflow dan penggunaan helper private upload canonical; tidak mengekspor data peserta produksi. |
| `backend/routers/apiv1.py` | Key hashing/scope/expiry, bounded reads dan redaksi public fields; key produksi tidak digunakan untuk scan. |
| `backend/routers/figma.py` | Session-versus-plugin credential, action permission dan draft boundary; tidak membuat/merotasi token. |
| `backend/routers/pubimport.py` | Request timeout, fixed Crossref origin, batas jumlah impor dan draft default; tidak menjalankan import produksi. |
| `backend/routers/seo.py` | Escaped metadata dan canonical surface melalui source/tes serta respons root SEO live; bukan audit seluruh konten/crawl mesin pencari. |
| `frontend/src/lib/api/` | Relative same-origin API, cookie session dan response errors; tidak memindahkan token auth ke localStorage. |
| `frontend/src/pwa/sw.ts` | Positive navigation allowlist, offline shell; API/auth/admin/uploads tetap network-only dan tidak direplay. |
| `frontend/src/components/site/Blocks.tsx`, `NewsPage.tsx` | Sink rich HTML ditelusuri ke sanitizer server; tidak menganggap dangerouslySetInnerHTML aman hanya karena berasal dari CMS. |
| `frontend/src/pages/LegalPages.tsx` | Klaim teknis, endpoint, disclosure dan fokus tabel; bukti organisasi/legal tetap ditandai belum terverifikasi. |
| `frontend/src/components/admin/AdminActions.tsx` | Destructive confirmation, pending/retry, focus return dan biaya initialisation per row. |
| `frontend/src/lib/adapters/lucide-react.tsx` | Barrel import diganti public per-icon exports, API komponen dipertahankan. |
| `frontend/vite.config.ts`, `vitest.config.ts` | Dev host/CORS, alias, build split, profile test dan source/config native compatibility. |
| `scripts/deploy/` | Backup health, rollback/media preservation, headers dan cache; kandidat konfigurasi diuji syntax tanpa diaktifkan. |
| `scripts/ops/`, `scripts/monitoring/` | Jadwal backup, credential dependency, freshness alert dan no-delivery default; script migrasi/restore tidak dijalankan. |
| `.github/workflows/`, `.github/dependabot.yml` | Trigger SHA, pinned actions/read-only permissions, audit guard dan pembatasan bukti default-branch CI. |

Hal yang tidak diuji sebagai bagian dari akses read-only ini termasuk fault injection
produksi, recovery sungguhan, WAF enforcement di bawah serangan, DDoS/load capacity,
seluruh sesi authenticated role pada live CMS, dan redaksi semua access log untuk token
di URL. Pemeriksaan tersebut memerlukan environment/prosedur yang sesuai, bukan
klaim aman berdasarkan absennya error pada GET anonim.

## 5. Validasi dan hasil negatif yang dipertahankan

| Pemeriksaan | Hasil yang sudah tersedia |
|---|---|
| Backend baseline | 411 passed sebelum hardening |
| Reproduksi boundary baru sebelum fix | 7 failed, 2 passed; setelah fix boundary/helper lulus |
| Reproduksi storage sebelum fix | 2 failed; sentinel symlink keluar root sebelumnya 200 |
| Backend + helper backup setelah fix | 429 passed, termasuk 7 tes PowerShell; tidak dijumlahkan lagi dengan baseline |
| Kebijakan cache dua proxy | 12 passed terpisah |
| Frontend targeted legal/editor/content | 23 passed |
| Recovery lima file frontend setelah import per-icon | 109 passed |
| Full frontend serial sebelum tindak lanjut | 946 passed, 1 timeout dari 947; tes gagal juga mereproduksi timeout secara terisolasi |
| Full frontend setelah isolasi render | 949 passed pada 67 file, 0 failed/pending; dua worker, batas waktu tetap |
| Browser kandidat | 32 passed pada empat profil, termasuk privacy keyboard, portal dan public Axe |
| Browser admin setelah lazy dialog | 24 passed, 0 failed/skipped/flaky, empat profil dan dua bahasa |
| Browser CMS setelah isolasi render baris | 16 passed, 0 failed/skipped/flaky; paginasi/draft/filter dan duplikasi sampai halaman publik |
| Helper setelah hardening backup/restore | 49 passed; mencakup 25 helper tahap sebelumnya, bukan 49 tes tambahan |
| Helper setelah jalur backup legacy/migrasi | 74 passed, 0 failed/skip; mencakup 49 helper sebelumnya |
| PWA setelah override Workbox/glob | 3 passed |
| npm audit akhir | 0 advisory |
| Python production pins | 49 paket, 0 known advisory pada mode audit pin yang dijelaskan |
| Bandit sebelum tindak lanjut staging | 0 high, 3 medium, 53 low; warning ditriase, bukan dianggap 56 exploit |
| Ruff | Lulus; unused import/variable dibersihkan dengan regresi |
| TypeScript dan build | Lulus pada kandidat terakhir; lint exit 0 dengan 40 warning |
| Nginx kandidat | 3/3 syntax test sukses, memory-backed config, tanpa reload |
| Docker | Belum tervalidasi karena daemon lokal tidak tersedia |

Full frontend run pertama menghasilkan 923 passed / 926 collected, tiga gagal serta
tiga collection/import error. Dependency sempat diperbarui bersamaan ketika run itu
masih aktif; karena itu hasilnya tidak dipakai sebagai verifikasi final. Tidak ada
timeout yang diperbesar atau assertion yang dibuang. Setelah dependency dibekukan,
jalur import ikon diperbaiki dan file terdampak diuji ulang. Full run final dicatat
secara terpisah setelah selesai; hasil targeted tidak diklaim sebagai full pass.

Full backend run sempat menemukan test import lama setelah cleanup dan satu fixture
event baru yang tidak memiliki slug unik. Keduanya diperbaiki; fixture baru sekarang
dibersihkan dalam `finally`. Angka 429 adalah rerun sukses sesudah perbaikan tersebut.

## 6. Cleanup dan organisasi yang dilakukan

- Tool audit terkumpul di `scripts/audit/`, dengan README dan output tersanitasi yang
  dipisahkan dari raw log lokal.
- Evaluator backup pure dipisahkan dari orchestration SSH supaya dapat diuji tanpa
  menyentuh backup nyata.
- Regresi helper audit dimasukkan ke workflow CI agar pemeriksaan ini tidak hanya
  tersedia sebagai perintah manual.
- Sanitizer HTML duplikat stdlib diganti compatibility import ke sanitizer parser-based
  `lib.publishing`; komentar editor/rendering diperbaiki agar menunjuk implementasi nyata.
- Sebelas unused import dan satu unused assignment dibersihkan. Tes private-upload key
  mengimpor helper canonical, bukan alias tidak terpakai dari router.
- Ruff kini juga menegakkan F401/F841 agar unused import/local tidak kembali lolos CI.
- Vite development server default loopback, CORS dev nonaktif dan host allowlist eksplisit.
  Cara intentional tunnel didokumentasikan; build produksi tetap static bundle.
- `__dirname` di config Vite/Vitest diganti `import.meta.dirname`; warning deprecated
  `inlineDynamicImports` upstream tetap dicatat, tidak disembunyikan.
- Tidak ada penghapusan massal asset, backup, source module, shared style atau dokumen
  historis hanya berdasarkan nama, ukuran, atau hit scanner.

## 7. Urutan tindak lanjut

1. Pulihkan backup database terjadwal dan buktikan restore pada database disposable.
2. Konfirmasikan kanal alert benar-benar mengirim; konfigurasikan SMTP dan buktikan
   invitation/recovery/delivery tanpa memakai data peserta untuk uji coba.
3. Pemilik akun melakukan enrollment 2FA; simpan recovery code melalui prosedur aman.
4. Terapkan GitHub ruleset/required checks serta aktifkan Dependabot alerts/security updates.
5. Selesaikan verifikasi kandidat, build container pada runner yang sesuai, lalu rilis
   hardening dengan backup/snapshot baru dan checksum; jangan menganggap edit lokal sudah live.
6. Review governance privacy, versi kebijakan/consent, DPA, lokasi penyimpanan, retensi
   backup dan dokumentasi SLA bersama pengendali data.
7. Profil performa terisolasi, nonce/hash CSP, secure temp script ops dan scalability
   dataset menjadi pekerjaan terukur berikutnya.

### Runbook pemulihan backup untuk administrator

Ini adalah rencana perbaikan, **tidak dieksekusi pada produksi dalam audit**:

1. Identifikasi service/timer dan perintah mongodump aktual; periksa auth source,
   database target dan hak akun backup. Timer aktif tidak berarti job berhasil.
2. Simpan konfigurasi sensitif pada file YAML server dengan owner dan permission
   terbatas, lalu gunakan opsi `mongodump --config=<file>` yang didokumentasikan
   MongoDB. Jangan memasukkan password/URI ke Git, argumen command line atau log audit.
3. Gunakan nama arsip baru dan permission aman; pertahankan semua snapshot/arsip lama.
   Periksa exit code, ukuran dan integritas kompresi tanpa mencetak isi arsip.
4. Restore ke database disposable yang terisolasi, bukan `--drop` pada produksi.
   Verifikasi koleksi, jumlah record dan indeks sesuai snapshot; gzip sehat saja
   tidak membuktikan data bisa dipulihkan atau konsistensi seluruh koleksi.
5. Perbaiki job terjadwal dengan mekanisme rahasia yang sama, pastikan service sukses,
   timestamp terbaru terscrape Prometheus dan alert pulih. Buktikan kanal notifikasi
   menerima alert/resolved sebelum menganggap monitoring operasional lengkap.

## 8. Acuan primer

- [OWASP ASVS 5.0.0](https://asvs.owasp.org/) — acuan kontrol, bukan klaim sertifikasi ASVS.
- [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) — acuan aksesibilitas; Axe tidak mencakup seluruh kriteria/manual assistive-technology testing.
- [JDIH BPK: UU 27/2022](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022) — basis rujukan regulasi, bukan pendapat hukum final.
- [GitHub advisory glob cancellation](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4).
- [GitHub advisory glob ignore expansion](https://github.com/advisories/GHSA-qxr8-q827-836c).
- [GitHub advisory minimatch amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249).
- [GitHub advisory minimatch escape](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- [Crossref REST API](https://api.crossref.org/) — pemeriksaan metadata per DOI; URL spesifik tersedia pada ledger publikasi.
- [MongoDB mongodump reference](https://www.mongodb.com/docs/database-tools/mongodump/) — opsi config rahasia dan perilaku backup.
- [Playwright BrowserContext routing](https://playwright.dev/docs/api/class-browsercontext#browser-context-route) — efek routing terhadap HTTP cache.
- [OWASP CSP Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html) — perbedaan strict CSP dengan unsafe-inline.

## 9. Hasil sebelum tindak lanjut render dan staging

Suite frontend serial terakhir selesai dengan **946 passed, 1 failed dari 947 tes**,
65 file lulus dan satu file gagal, durasi 1.053,61 detik, exit code 1. Kegagalan ada
pada `AdminAuditUx.test.tsx`, skenario mempertahankan total server ketika halaman
berikutnya tidak mengirim total: timeout 5.000 ms. Eksekusi terisolasi mereproduksi
timeout yang sama; 30 tes lain tidak dipilih dalam eksekusi terisolasi tersebut.
Tidak ada hasil full frontend pass dan kandidat belum melewati seluruh gerbang rilis.

TypeScript, build bundle produksi dan lint terakhir selesai sukses. Lint masih
menghasilkan 40 warning; sukses exit code bukan berarti tidak ada warning. Build
masih melaporkan deprecation upstream yang disebut di atas. Backend/helper 429 tes,
12 tes kebijakan cache, 32 tes browser kandidat dan tiga tes PWA adalah hasil terpisah
dengan cakupan masing-masing, bukan satu angka coverage gabungan.

Regresi browser setelah perubahan lazy dialog selesai: **24 passed**, nol failure,
skip atau flaky, durasi 305,76 detik. Cakupan desktop/mobile, tema terang/gelap dan
EN/ID memeriksa menu dashboard, filter/draft/paginasi CMS, ekspor registrasi,
konfirmasi tindakan, Escape/cancel, initial focus serta focus return. Semua data
dan mutasi admin menggunakan fixture lokal; produksi tidak menjadi target tulis.
Hasil browser ini tidak menghapus kegagalan suite unit penuh yang dicatat di atas.

Pemeriksaan field endpoint anggota publik mencakup 39 record. Tidak ditemukan field
telepon privat bernilai, NIM bernilai tanpa `show_nim`, atau email pribadi bernilai
tanpa flag publikasi terkait. Hasil ini hanya memverifikasi respons dan flag saat
audit, bukan membuktikan legitimasi persetujuan setiap pemilik profil.

Inventaris akhir tetap mencakup 630 file tracked, tanpa parse error Python/JSON.
Lingkungan lokal menggunakan Python 3.13 dan Node 22, sedangkan backend produksi
menggunakan Python 3.12; suite lokal tidak menggantikan pengujian image/runtime
produksi yang sesuai. Docker daemon tidak tersedia sehingga build container belum
diuji.

Perubahan hardening dan cleanup tetap berada di working tree lokal. Tidak ada commit,
push, deployment, perubahan aturan GitHub atau perbaikan job backup produksi dalam
pekerjaan audit ini. Backup DB terjadwal, alert delivery, enrollment 2FA, konfigurasi
SMTP, kebijakan/consent dan temuan performa masih memerlukan tindak lanjut yang
tercantum pada laporan. Hasil ini tidak merupakan sertifikasi keamanan, WCAG,
ASVS maupun kepatuhan hukum.

## 10. Tindak lanjut render CMS dan staging migrasi — 2 Desember 2026

### Isolasi render baris konten

Profiling terisolasi sempat menyelesaikan tes total 125 item dalam 2,34 detik tanpa
perubahan logika. Ini menunjukkan variasi runtime; timeout sebelumnya tidak cukup
untuk menyimpulkan perhitungan total salah. Regresi baru kemudian membuktikan masalah
yang lebih spesifik: saat append halaman, menu baris pertama dirender dari satu
menjadi tiga kali; memilih satu baris juga merender menu baris lain dari satu menjadi
dua kali, meskipun data maupun status baris tersebut tidak berubah.

Rendering baris dipisahkan ke `ContentTableRow.tsx`, dibungkus `memo`, dengan callback
selection/publish/duplicate/delete yang stabil. Tidak ada comparator yang sengaja
mengabaikan callback: memoization memakai perbandingan props biasa, identitas data
yang dijaga structural sharing query, dan flag pending/selected per baris. Perubahan
judul, status, permission dan locale tetap diteruskan; DOM, tautan, payload, pending
guard dan optimistic rollback tetap menggunakan alur yang sama.

Kedua regresi baru gagal sebelum perubahan dan lulus sesudahnya. Dua file targeted
menyelesaikan **33 tes**, termasuk 31 regresi UX/admin yang sudah ada. TypeScript,
lint dan build bundle produksi sesudah ekstraksi juga lulus. Tidak ada penambahan
timeout, pengurangan dataset 125 item atau penghapusan assertion untuk meloloskan tes.

### Staging script migrasi

Tes dengan SSH/SCP tiruan mereproduksi dua lokasi staging yang tidak aman: file lokal
dibuat langsung pada temp root dengan nama timestamp yang dapat ditebak, sementara
remote memakai `/tmp/tnl_webp_rewrite.js` yang tetap. Script kini memakai
`TemporaryDirectory` lokal dan direktori privat remote yang dibuat `mktemp -d`.
Output path remote harus lolos allowlist sebelum dipakai; upload dan mongosh berada
dalam blok yang selalu membersihkan staging setelah selesai maupun gagal.

Guard perubahan ukuran hasil konversi menjadi `RuntimeError` eksplisit agar tidak
hilang ketika Python memakai mode optimisasi. Cleanup f-string tidak mengubah teks
program rewrite/count MongoDB yang dihasilkan; hash sebelum/sesudah dibandingkan.
Seluruh **25 tes helper audit lulus**, termasuk enam skenario staging/migrasi. Tidak
ada SSH/SCP, konversi media produksi, backup atau rewrite database nyata yang dijalankan
oleh tes tersebut.

Ruff backend/helper/script yang disentuh lulus. Scan Bandit lanjutan yang juga
memasukkan file tes helper menghasilkan nol high, lima medium dan 68 low. Dua medium
operasional yang tersisa adalah bind seed server dan URL downloader tetap; tiga
medium lain menunjuk literal path fixture pada tes staging yang mengganti SSH/SCP.
Temuan temp-file operasional lama sudah diperbaiki. Pengecualian B108 pada regex
allowlist dijelaskan pada baris kode: pattern tersebut memvalidasi output, bukan
membuka file bernama tetap. Angka scanner tidak disamakan dengan jumlah exploit.

### Full frontend setelah perbaikan

Suite penuh selesai dengan **949 passed dari 949 tes pada 67 file**, tanpa failure
atau pending, exit code 0, durasi 484,25 detik dengan dua worker. Dua tes tambahan
adalah regresi isolasi render; dataset dan batas waktu tes lama dipertahankan.
Hasil ini menggantikan status unit-suite yang gagal pada bagian 9, tetapi tidak
menghapus bukti kegagalan awal maupun menyelesaikan temuan backup produksi.

### Browser pada bundle terakhir dan status rilis

Regresi CMS setelah isolasi render selesai dengan **16 passed**, tanpa failure,
skip atau flaky, durasi 160,35 detik. Empat profil desktop/mobile terang/gelap dan
dua bahasa memeriksa filter, draft tersimpan, paginasi, serta duplikasi event menjadi
draft independen sampai publikasi dan halaman event sendiri. Server fixture memakai
bundle hasil build terakhir; seluruh respons dan mutasi CMS berasal dari fixture
lokal, bukan produksi.

Laporan dan evidence kini membedakan hasil gagal awal dari hasil perbaikan yang lulus.
`git diff --check` lulus dan inventaris hash diperbarui pada 630 file tracked. File
komponen baris serta tes regresi baru masuk perubahan tambahan yang diperiksa melalui
compiler/linter/test, bukan diklaim sudah menjadi bagian dari baseline tracked.
Lint tetap memiliki 40 warning. Tidak ada commit, push, deployment atau perubahan
remote dalam tindak lanjut ini. Pemulihan backup database produksi, pembuktian restore,
pengiriman alert, pengaturan GitHub dan governance privasi masih terbuka sebagaimana
dirinci pada bagian prioritas dan runbook.

## 11. Tindak lanjut backup, transfer dan restore wrapper — 2 Desember 2026

### Masalah yang direproduksi

- Script terjadwal belum memakai konfigurasi autentikasi MongoDB. Tiga regresi awal
  gagal: tidak ada `--config`, izin config tidak diperiksa, dan kegagalan dump tidak
  mengekspor status gagal. File parsial memakai pola nama arsip selesai.
- Wrapper backup manual memakai URI dari environment pada argumen proses dan menerima
  unduhan kosong maupun checksum berbeda sebagai sukses. Tiga tes awal mereproduksi
  perilaku tersebut dengan SSH/SCP tiruan; tidak ada kredensial nyata yang diakses.
- Restore wrapper pada Python 3.13/Windows PowerShell lebih dulu tertahan warning
  extraction filter. Setelah filter `data` dibuat eksplisit, metadata sah satu baris
  masih ditolak: `$summary[-1]` memilih karakter terakhir dari string, bukan satu
  baris. Regresi pada tahap itu menghasilkan satu gagal dan satu lulus.

### Perbaikan source lokal

`scripts/ops/tnl-backup-db.sh` dan wrapper ad-hoc
`scripts/deploy/backup-db.ps1` kini memakai file server `/etc/tnl/mongodump.yml`.
File harus regular, bukan symlink, dimiliki user service/root, dengan mode 0400/0600.
URI/password tidak dimasukkan ke argv dan file environment tidak dieksekusi sebagai
shell. Keluaran tool yang dapat mengandung URI disimpan dalam staging privat;
diagnostik kegagalan yang dikeluarkan berupa pesan tetap, bukan isi log tool.

Job terjadwal membuat staging privat, memakai `flock`, memeriksa output non-empty
dan gzip, lalu memublikasikan arsip serta pointer latest lewat rename pada filesystem
yang sama. Arsip gagal tidak masuk rotasi completed files. Retensi tetap 14 hari dengan
minimum tiga arsip; uji memakai file fixture lama dan tidak menghapus backup nyata.
Kegagalan attempt mengekspor `tnl_backup_success=0` sambil mempertahankan timestamp
backup sebelumnya. Rule baru `MongodbBackupFailed` memeriksa nol selama satu menit,
melengkapi rule stale/missing. Unit service menambah `UMask=0077` dan
`NoNewPrivileges=true`.

Wrapper ad-hoc memakai direktori remote privat yang path-nya divalidasi, SSH/SCP
noninteraktif dengan batas koneksi/keepalive, serta file lokal `.partial` unik.
File kosong atau checksum SHA-256 yang berbeda ditolak sebelum final `.archive`
dipublikasikan. Cleanup ada di `finally`; cleanup remote yang tidak tersedia
menghasilkan warning dan memerlukan tindak lanjut operator.

Restore wrapper sekarang mempertahankan output native sebagai array, memakai filter
tar `data`, dan memverifikasi batas direktori temporer sebelum recursive cleanup.
Uji Docker diganti fungsi lokal: tidak ada container nyata, MongoDB restore nyata,
akses database produksi atau ekstraksi arsip peserta dalam pengujian ini.

### Hasil dan batas verifikasi

Seluruh **49 tes helper lulus**, nol gagal/skip, dalam 40,09 detik. Ini mencakup 25
helper sebelumnya serta sembilan kasus job backup, sembilan kasus wrapper manual dan
enam kasus restore wrapper. Satu run agregat sebelumnya menghasilkan 46 lulus dan
tiga gagal karena assertion tes Docker salah ditempatkan pada jalur yang seharusnya
menolak start container. Assertion isolasi jaringan dipindahkan ke jalur sukses yang
sesuai, tetap dipertahankan, lalu seluruh suite dijalankan ulang hingga lulus.

Di Windows, Git Bash tidak memodelkan mode/group ownership NTFS seperti Linux dan
meniru symlink; metadata config tertentu serta flock memakai double terisolasi.
Cabang harness Linux memakai chmod/stat asli, tetapi suite Linux belum dijalankan
di sini. Native cross-process locking dan atomic symlink behavior belum dibuktikan
dengan integration test Linux.
Jangan menyamakan uji fixture ini dengan keberhasilan backup/restore produksi.

Validasi baca-saja baru di guest:

- CT 116: `bash --noprofile --norc -n` menerima kandidat script, exit 0. Tidak ada
  perintah backup di dalam script yang dieksekusi.
- CT 116: `mongodump --version` melaporkan **100.20.1**. Dokumentasi MongoDB menyebut
  `--config` tersedia sejak 100.3.0. Ini memverifikasi ketersediaan opsi, bukan akun
  dan authSource. Rujukan primer tetap tercantum pada bagian 8 dan runbook.
- CT 117: `promtool check rules` atas file anonim in-memory menerima **22 rules**,
  exit 0. Tidak ada file konfigurasi yang dipasang atau service yang di-reload.

Ruff dan `git diff --check` lulus. Source aplikasi backend/frontend tidak berubah
dalam tahap operasional ini; suite 949 frontend serta 16 browser dari bagian 10 tidak
dijalankan ulang tanpa alasan baru. Docker daemon tetap tidak tersedia untuk drill
nyata. Hash inventory diperbarui tanpa mengubah angka baseline 630 file tracked.

### Prasyarat sebelum adopsi atau rilis

Provision file rahasia yang benar melalui administrator/secret manager terlebih dulu;
contoh runbook hanya menunjukkan format, bukan akun/password yang bekerja. Fallback
`/root/.tnl-mongo-backup.env` di wrapper manual dihapus: pre-deploy backup sengaja
gagal tertutup jika konfigurasi baru belum tersedia. Tidak ada akun/role, rahasia,
snapshot, backup lama, konfigurasi atau service produksi yang diubah dalam audit.

Instalasi source, backup autentik baru, integritas, restore terisolasi dan bukti
pengiriman alert/resolved masih diperlukan sebelum menyatakan job pulih. Jalur backup
container lama `scripts/ops/backup.sh` serta autentikasi backup satu-kali pada script
migrasi tetap harus ditinjau sebelum dipakai; hardening dua jalur CT 116 ini bukan
klaim semua tooling historis sudah memiliki kontrak konfigurasi yang sama.


## 12. Jalur backup container dan batas migrasi media

Tindak lanjut pada 2 Desember meninjau dua jalur historis yang masih terbuka pada
bagian 11. Ini adalah perbaikan source lokal; tidak ada job backup, migrasi, restore,
perubahan config/service atau penghapusan arsip produksi yang dijalankan.

### Temuan dan perbaikan

- `scripts/ops/backup.sh` sebelumnya melakukan source `.env` aplikasi dan meneruskan
  URI MongoDB melalui argumen proses. Kini memakai config YAML terlindungi,
  memvalidasi owner/mode, menggunakan staging privat dan log dump privat, serta
  menolak database/retention yang tidak valid. Lock mencegah invokasi bersamaan.
  Database dan media divalidasi sebelum publikasi/rotasi; nama unik mencegah backup
  pada hari yang sama menimpa arsip sebelumnya. Retention menjaga minimal tiga
  arsip reguler per jenis. Media tar memakai path relatif. File database tetap
  gzip dengan suffix historis `.archive`. Kedua rename bukan snapshot multi-file
  atomik, dan direktori media yang hilang tetap menghasilkan peringatan/db-only.
- Backup satu-kali pada `migrate-media-to-webp.py` sebelumnya tidak membawa config
  autentikasi dan baru dilakukan **setelah** upload/arsip media. Reproduksi awal
  menghasilkan 4 gagal/6 lulus: backup terlambat, kegagalan backup masih menyisakan
  upload, serta helper validasi acknowledgment/timestamp yang belum ada.
  Kini backup `tnl` dengan config root-owned 0400/0600, nonempty/gzip validation,
  staging privat dan acknowledgment ketat dijalankan sebelum mutasi media. Arsip
  unik `.archive.gz` disimpan mode 0600. Dry-run dan `--skip-db` tidak mengambil
  backup atau menulis database.

### Bukti verifikasi

Suite helper terbaru: **74 lulus, 0 gagal, 0 skip**, 65,57 detik. Ini mencakup
49 tes sebelumnya, 13 kasus container baru dan 12 tambahan kasus migrasi. Kasus
mencakup dump gagal/kosong/rusak, tar gagal, config ditolak, tidak ada publikasi
parsial, retention minimal tiga, invokasi berulang, backup-before-upload, mode
non-DB, acknowledgment dan timestamp tidak sah. Payload Bash migrasi benar-benar
dieksekusi dalam fixture path-remapped dengan mongodump/flock/stat palsu dan
arsip kecil; tidak ada SSH/DB nyata dalam tes helper.

Run agregat antara menghasilkan 68 lulus/2 gagal karena path fixture yang
mengandung spasi dimasukkan ke literal shell yang tidak di-quote. Quoting diperbaiki,
regresi dipertahankan, dan suite penuh dijalankan ulang. Run sebelumnya juga
mengungkap konflik harness: monkeypatch subprocess untuk melarang SSH ikut menolak
proses fixture lokal. Harness kini menyimpan executor lokal hanya untuk driver
fixture tetap; panggilan subprocess migrasi tetap ditolak.

Validasi native baca-saja di CT 116: `bash --noprofile --norc -n` menerima script
container dan payload pre-migration, masing-masing exit 0. Pengiriman pertama
memakai Python text-mode Windows yang menerjemahkan LF menjadi CRLF dan ditolak
parser; bukti gagal disimpan, lalu validator mengirim byte LF tanpa translasi dan
keduanya lulus. Tidak ada perintah di dalam payload yang dieksekusi di guest.
Artifact mentah disimpan di luar repository. Ruff dan diff check dicatat pada
`evidence.json`; inventory tracked diperbarui, baseline tetap 630 file.

### Batas dan pekerjaan yang masih terbuka

Kontrak config baru adalah perubahan operasional: container tidak lagi membaca
`.env`, sehingga administrator harus memasang secret mount/config dengan benar.
Kredensial tidak diprovision dalam audit. Fixture menggunakan Git Bash/PowerShell;
owner/mode serta lock adalah double. Izin Linux, locking lintas proses, Docker
runtime dan restore nyata belum dibuktikan. Backup produksi belum dinyatakan pulih.

**Migrasi belum disetujui untuk produksi.** Backup boundary kini lebih ketat,
tetapi jalur baca/rewrite `mongosh` belum memakai kontrak autentikasi yang sama dan
rewrite URL masih bersifat global. Kasus `--limit`, konversi gagal parsial, serta
pemetaan URL hanya untuk file yang benar-benar berhasil diunggah harus dibatasi dan
diuji sebelum migrasi boleh digunakan. Ini temuan tersendiri, bukan klaim bahwa
hardening backup menyelesaikan seluruh keamanan migrasi.


## 13. Migrasi media: rewrite terarah dan publikasi terverifikasi

Temuan migrasi yang masih terbuka pada bagian 12 ditangani pada kandidat source ini.
Tidak ada migrasi, backup, restore, perubahan credential/role atau deploy produksi.

### Perubahan nyata pada kode

1. Rewrite global dihapus. Daftar URL dibentuk dari path yang lolos validasi dan
   WebP yang sudah berhasil dipublikasikan serta diverifikasi. Partial conversion
   dan `--limit` tidak mengubah URL milik file yang tidak diproses. Registrasi/API
   key, domain eksternal dan path di luar allowlist tidak disentuh.
2. Read/count/write MongoDB memakai file koneksi JSON terpisah yang terlindungi,
   tidak memindahkan URI ke argv. Config wajib regular non-symlink, root-owned,
   mode 0400/0600. Error memakai pesan tetap agar URI/password tidak ikut dicetak.
3. Leaf `$set` menggantikan full-document replacement. Filter menyertakan nilai
   URL sebelumnya, sehingga edit bersamaan ditolak. Cursor dan hasil write ditunggu
   eksplisit; typed BSON values dilewati, bukan diserialisasi ulang seluruh dokumen.
4. Source PNG serta WebP diperiksa SHA-256, bukan hanya ukuran. Transfer memakai
   staging privat, validasi realpath/non-symlink dan publikasi tanpa menimpa WebP
   lain. Tujuan identik boleh dipakai ulang; tujuan berbeda ditolak.
5. PNG asli **dipertahankan secara default**. `--skip-db` hanya staging WebP.
   Pengarsipan kini opt-in `--archive-originals`, memerlukan verifikasi DB terlebih
   dahulu, pemeriksaan ulang hash source dan penolakan destination yang sudah ada.
   Reference review di luar format/koleksi yang didukung tetap wajib sebelum opt-in.

### Reproduksi, runtime dan hasil tes

Tes awal untuk API rewrite scoped menghasilkan 16 gagal karena generator lama tidak
menerima allowlist. Perubahan diuji dengan database in-memory, termasuk pembatasan
URL, domain, query/fragment, Unicode, nested arrays, typed objects, conflict filter,
mode/owner/symlink config dan allowlist kosong. Tes Promise write tambahan sempat
menghasilkan satu gagal; operasi kini menunggu hasil sebelum memeriksa matchedCount.

Run helper penuh kandidat sebelum penyesuaian wrapper native: **116 passed**, nol
gagal/skip, 77,41 detik. Native mongosh kemudian menemukan hal yang tidak ditangkap
Node: file mode menolak top-level await. Generator dibungkus async function, tanpa
mengandalkan top-level await. Semua **60 tes migrasi yang terdampak** dijalankan
ulang pada source final: 25 rewrite lulus (3,41 detik) serta 35 pipeline/publication
lulus (21,28 detik). Ini bagian dari 116, bukan tambahan 60 tes. Sebanyak 56 helper
lain tidak berubah dan tidak dijalankan ulang setelah perubahan wrapper tersebut.

Validasi native CT 116 memakai mongosh **2.14.3** dan `--nodb --norc --quiet --file
/dev/stdin`. Fixture memberikan binding leksikal `Mongo` dan `fs` palsu; URI fixture
bukan URI server, tidak ada credential read nyata atau koneksi/update DB nyata.
Kandidat final memproses satu dokumen in-memory secara asinkron dan menghasilkan
`TOTAL_REWRITTEN=1`, exit 0, stderr kosong. Kegagalan native sebelum perbaikan tetap
disimpan dalam artifact di luar repo. Empat payload shell upload/publish/cleanup/
archive juga lolos `bash -n` di Linux tanpa mengeksekusi isi payload.

### Batas rilis

Kandidat ini bukan bukti migrasi produksi sukses. Config belum diprovision; auth dan
least-privilege account pada database nyata belum diuji. Tidak ada real transfer,
backup/restore baru atau deploy. Fixture Git Bash bukan bukti izin/hard-link atomicity
Linux. Perubahan lintas dokumen bukan transaksi; kegagalan setelah sebagian update
menyisakan update berhasil serta PNG asli. Normalisasi URL yang tidak didukung atau
referensi di luar allowlist harus diperiksa operator sebelum pengarsipan. Bukti gate
backup, restore terisolasi, notifikasi alert dan konfigurasi GitHub tetap terbuka.
