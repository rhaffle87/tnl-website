# Triage berbasis bukti - tindak lanjut lokal 2 Desember 2026

> Current follow-up, 3 December 2026: CDN purge and backup-account separation are complete; Telegram awaits private bot/chat configuration. See the [operational closeout](../../ops/OPERATIONAL-CLOSEOUT-2026-12-03.md).

> Historical follow-up: the [operational closeout](../../ops/OPERATIONAL-CLOSEOUT-2026-12-03.md) records completion of the legacy CDN purge and backup-account separation on 3 December 2026. Later application work is recorded in the [protected-main release](../../ops/MAIN-RELEASE-2026-12-03.md), [operational safeguards release](../../ops/OPERATIONAL-RELEASE-2026-12-03.md), and [changelog](../../../CHANGELOG.md). Findings and pending statuses below describe the 2 December audit, not the current installed application or a new live probe.

## Batas dan status

Tindak lanjut ini tidak mengakses SSH, mengubah produksi, mengirim registrasi produksi,
atau mengubah pengaturan GitHub. Bukti operasional berasal dari snapshot audit dan rilis
terdahulu yang ditautkan; status tersebut tidak dipresentasikan sebagai probe live baru.
Tidak ada temuan P0 baru yang berhasil dibuktikan dalam lingkup lokal ini. Hal itu bukan
jaminan tidak adanya kerentanan lain atau sertifikasi keamanan/kepatuhan hukum.

Rilis frontend `414baff` sudah terpasang dan terverifikasi pada 21:34 WIB. Perubahan
backend, dependency override, legal fallback, dialog registrasi dan proxy/backup pada
working tree **belum ikut rilis tersebut**. Memoisasi baris CMS dan lazy confirmation
sudah termasuk rilis; klaim lama bahwa semua optimasi render masih lokal perlu dibaca
bersama catatan rilis terbaru.

## Urutan tindak lanjut

| Prioritas | Masalah dan dampak | Bukti, status dan langkah berikutnya |
|---|---|---|
| P1 | Backup otomatis gagal / arsip usang dapat menghambat pemulihan data. | Audit awal P1-01 mencatat kegagalan otorisasi dan alert stale. Backup manual rilis 1.036.599 byte sudah terverifikasi transfernya, tetapi bukan bukti jadwal pulih atau restore berhasil. Protected config khusus backup tidak tersedia saat rilis terakhir. Perbaikan server dan restore terisolasi ditunda sampai sesi operasi berikutnya. |
| P1 | Perlindungan branch dan bukti CI pada SHA rilis tidak memadai. | Snapshot GitHub audit P1-02 dan rilis 414baff tanpa workflow run. YAML lokal kini menerima push feature branch; belum dipush sebagai bagian perubahan audit. Review required checks/ruleset oleh administrator; jangan menyebut tes lokal sebagai CI server. |
| P1 | Build context Docker berpotensi menyertakan rahasia lokal. | Recipe COPY dan .dockerignore ditinjau. Exclusion lokal telah disiapkan; tidak ada bukti image dengan rahasia pernah dipublikasikan. Docker build nyata belum diverifikasi. Produksi saat rilis memakai systemd. |
| P2 | Browser-origin mutation dan cache respons privat. | Boundary baru pada backend/server.py dan regresi isolated ada; suite backend 422/422 lulus. Belum deploy, jangan menyatakan perbaikannya sudah melindungi produksi. |
| P2 | Biaya parsing multipart sebelum rate limit. | Regression memastikan parser tidak dipanggil setelah limit 429. Perubahan posisi limit lokal di routers/public.py belum deploy. |
| P2 | Media symlink keluar root dan kegagalan penghapusan S3 yang ditelan. | Tes sentinel lokal dan fake S3 termasuk suite 422/422. Symlink membutuhkan kemampuan filesystem; tidak dibuktikan dapat dibuat uploader biasa. Kegagalan S3 diteruskan untuk mempertahankan metadata retry; tidak ada uji hapus storage produksi. |
| P2 | Pengguna keyboard sulit menemukan kolom yang ditolak server pada formulir panjang. | Tes browser mobile-dark EN mereproduksi aria-invalid=true tetapi kolom tidak fokus. Regresi juga membuktikan fokus tidak kembali ke opener saat Escape. React autoFocus dapat berjalan sebelum showModal, dan React dapat melepas dialog sebelum cleanup close memulihkan fokus. Judul kini difokuskan setelah showModal; cleanup juga memulihkan opener yang masih terhubung ke DOM. Perubahan urutan fokus saja telah diuji dan belum cukup; perbaikan lifecycle ditambahkan setelah hasil negatif itu. Kedua perbaikan masih lokal; hasil ulang ada pada laporan verifikasi. |
| P2 | Copy legal fallback dan bukti consent belum sejalan. | Koreksi compressed vs encrypted, bcrypt dan minimisasi field masih lokal. Kebijakan/retensi aktual harus ditinjau pemilik proses. Versi consent hardcoded tidak membuktikan arsip immutable dari teks yang disetujui; jangan merekayasa consent historis. |
| P2 | Advisory build dependency. | Kandidat lokal dengan override workbox/glob/minimatch mendapat npm audit total 0 pada tindak lanjut ini. Rilis produksi memakai lockfile baseline; jangan memindahkan hasil nol ini ke rilis tersebut. Nol advisory bukan jaminan bebas kerentanan. |
| P2 | Cache immutable pada aset publik dengan nama stabil. | Kandidat template proxy dan helper tests tersedia; konfigurasi baru belum dipasang. Jangan reload Nginx sebagai bagian pemeriksaan frontend lokal. |
| P2 | Kesiapan 2FA, email/CAPTCHA dan pengiriman alert. | Hanya snapshot audit terdahulu: tidak ada enrollment TOTP staf, SMTP/Turnstile belum dikonfigurasi, pengiriman Alertmanager belum dibuktikan. Perlu konfirmasi ulang oleh operator; tidak mengubah akun atau rahasia sekarang. |
| P3 | Satu label/help sistem pada editor CMS masih berbahasa Indonesia saat UI EN. | Screenshot fixture CMS EN dan `frontend/src/pages/admin/ContentManager.tsx:178` mengonfirmasi label WhatsApp hardcoded. Ini debt lokalisasi, bukan kebocoran tautan privat; tidak merombak seluruh schema dalam perbaikan fokus. |
| P3 | CSP unsafe-inline, root container recipe, digest session storage dan skala query. | Temuan hardening audit terdahulu tetap backlog; masing-masing memerlukan review kompatibilitas atau dataset representatif. Tidak ada load test berat atau rotasi sesi produksi. |
| P3 | Metrik performa belum merupakan data pengguna nyata. | Ukuran entry JS dan gzip adalah diagnostik artefak. Sampel lama layoutShiftSum bukan CLS session-window; browser routing menonaktifkan cache. Jangan mengklaim kenaikan Core Web Vitals dari perubahan import atau angka test runtime. |

## Hal yang tidak boleh disamakan

- Health aplikasi sehat tidak berarti backup otomatis sehat.
- Cadangan manual dengan checksum cocok tidak berarti restore drill lulus.
- Tes fixture CMS bukan bukti perubahan konten sungguhan di produksi.
- Nol violation Axe pada sampel bukan sertifikasi aksesibilitas seluruh website.
- Parser YAML/PowerShell lulus bukan bukti konfigurasi sudah diterapkan atau workflow remote lulus.
- Metadata publikasi yang belum terverifikasi tidak otomatis palsu; tiga DOI yang gagal
  resolver pada audit sebelumnya perlu bukti penerbit. Tidak menebak DOI pengganti.

## Acuan bukti internal

- [Audit awal dan batas cakupannya](../whole-site-audit-2026-12-02.md).
- [Rilis frontend 414baff](../../design/FRONTEND-DESIGN-RELEASE-2026-12-02.md).
- [Insiden upload dan remediasi yang terjadi sebelum rilis](../../ops/registration-upload-incident-2026-12-02.md).
- [Pengelompokan dan ledger snapshot lokal](local-followup-change-groups.md).
- [Verifikasi tindak lanjut](local-followup-verification.md).
