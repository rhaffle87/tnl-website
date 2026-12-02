# Verifikasi tindak lanjut lokal - 2 Desember 2026

## Hasil dan lingkup

Poin 1-4 diselesaikan lokal: preview lama dihentikan, perubahan tertunda dicadangkan
serta dikelompokkan, aksesibilitas/alur frontend diperiksa, dan temuan audit diurutkan
berdasarkan bukti. Tidak ada SSH, deployment, registrasi produksi, perubahan konten,
perubahan akun, atau pengaturan GitHub pada tindak lanjut ini.

Produksi tetap pada rilis frontend `414baff`. Perbaikan fokus dan seluruh batch audit
tertunda belum di-commit atau di-deploy. HEAD lokal tetap `9e0f665` dan index Git kosong.

## 1. Preview dan proses lokal

- Fixture server lama port 5206, PID 20404, dihentikan setelah command line diverifikasi.
- Fixture server kandidat port 5225, PID 20456, dihentikan dengan pemeriksaan yang sama.
- Browser QA memakai server fixture sementara port 5230 dengan teardown otomatis.
- Pemeriksaan akhir: tidak ada listener pada 5206, 5225, atau 5230.
- Runtime alat Codex tidak dihentikan sebagai bagian cleanup preview.

## 2. Pengelompokan dan preservasi pekerjaan

Snapshot awal berisi 77 berkas: 51 tracked berubah dan 26 berkas baru. Tujuh kelompok
mencakup UX frontend, tooling/dependency, keamanan backend/build context, CI, operasi,
migrasi media, serta dokumentasi/tool audit. [Ledger per berkas dan ketergantungan batch](local-followup-change-groups.md)
menyertakan hash snapshot awal. Cadangan byte asli dan patch tracked per kelompok ada
pada `E:/Temp/kilo/tnl-local-followup-20261202/`.

Tidak ada reset/stash/reorganisasi massal atau penghapusan pekerjaan. Semua berkas
snapshot tetap identik kecuali dua berkas dialog/test yang diperbaiki dan dua dokumen
audit yang mendapat tautan/catatan tindak lanjut. RegistrationForm dan tes browser baru
merupakan tambahan yang dicatat terpisah. Tidak ada staging massal atau commit batch.

## 3. Bug yang direproduksi dan diperbaiki

### Error form tidak mengarahkan fokus

Tes browser mobile-dark EN membuktikan kolom Full name sudah aria-invalid=true tetapi
fokus tetap di tombol kirim setelah respons 422. RegistrationForm sekarang mengarahkan
fokus ke kontrol invalid pertama setelah error dirender, atau ke ringkasan error bila
respons tidak dapat dipetakan ke sebuah kontrol. Ringkasan dapat difokuskan secara
programatis, tanpa menambahkannya ke urutan Tab biasa. Berlaku untuk form inline dan dialog.

### Fokus tidak kembali setelah dialog ditutup

Delapan skenario lintas EN/ID dan tema/perangkat mereproduksi opener yang tidak fokus
setelah Escape. Memindahkan fokus awal judul setelah showModal saja diuji tetapi belum
menyelesaikan kasus unmount React. Perbaikan akhir menyimpan opener sebelum showModal
lalu memulihkannya saat cleanup jika elemen masih terhubung. Focus containment tetap
menggunakan dialog native; tidak ditambah custom focus trap. Tes lifecycle khusus
memastikan fokus awal dan pemulihan opener saat React melepas komponen.

Percobaan perbaikan urutan fokus yang belum cukup dihentikan setelah kegagalan yang
sama terkonfirmasi; log/trace disimpan. Hasil negatif tidak diganti menjadi pass.

## 4. Hasil verifikasi

| Pemeriksaan | Hasil | Batas kesimpulan |
|---|---:|---|
| Full frontend unit run awal | 952/952 lulus, 68 file | Dimulai sebelum patch fokus. Bukan klaim full suite baru pada source akhir. |
| Regresi setelah patch fokus error | 65/65 lulus | Empat suite: dialog, portal detail, preview dan legal. |
| Unit dialog setelah patch lifecycle akhir | 17/17 lulus | Termasuk regresi opener baru serta assertion fokus kolom/ringkasan. Tidak menjalankan ulang seluruh 953 tes setelah penambahan ini. |
| Backend isolated | 422/422 lulus | mongomock/fakeredis; bukan database produksi. |
| Helper operasi/migrasi | 116/116 lulus | Fixtures/mocks, bukan eksekusi migrasi/restore/deploy nyata. |
| Lint akhir | Lulus | Warning React yang sudah ada tetap dicatat. |
| Typecheck akhir | Lulus | Source akhir dialog dan form. |
| Build akhir | Lulus | Build lokal; tidak dikirim ke server. |
| Browser matriks awal | 66 lulus, 8 gagal, 2 skip | Delapan kegagalan adalah fokus opener; semua identitas tes dibandingkan saat recheck. |
| Browser setelah perbaikan akhir | 8/8 lulus | Satu konfirmasi mobile-dark EN, kemudian tujuh kombinasi lainnya; source/build sama. |
| Browser gabungan unik | 74 lulus, 2 skip terencana | Tidak ada kegagalan tersisa. Skip adalah navigasi mobile pada dua profil desktop. |
| npm audit kandidat lokal | Total 0 advisory | Override lokal belum terdapat pada artefak produksi yang dirilis sebelumnya. |
| Parser Python/JSON/TOML/YAML snapshot | 35 berkas lulus | Tidak mengklaim parser JSON biasa memvalidasi JSONC/TypeScript. |
| Parser PowerShell | 5 skrip, nol parse error | Tidak menjalankan aksi server skrip tersebut. |
| Git diff check | Lulus | Tidak menyatakan working tree bersih; pekerjaan tertunda tetap ada. |

Browser memeriksa halaman publik, tabel privasi, login/error, dialog anggota, navigasi
mobile, portal/status pendaftaran, popup serta editor CMS dengan kegagalan simpan,
retry, draft, publish dan input yang berubah saat penyimpanan tertunda. Seluruh operasi
CMS/registrasi pada browser diarahkan ke fixture lokal. Tidak ada data peserta nyata.

Form panjang diuji dengan 12 textarea tambahan, viewport 320/768/1024 serta ukuran
profil, scroll internal, tombol tutup tetap terlihat, fokus input error di viewport,
Escape dan focus return. Axe mencakup kontras/semantik yang dapat dideteksinya.
Screenshot CMS mobile, error form mobile/desktop, serta ring fokus ditinjau visual.
Portal menguji reduced motion dan animasi finite melalui tes yang sudah tersedia.

## 5. Triage dan hal yang masih terbuka

[Daftar prioritas](local-followup-triage.md) membedakan bukti historis, perbaikan lokal,
rilis frontend yang sudah terpasang dan tindakan administrator yang belum dilakukan.
Prioritas awal tetap pemulihan backup terjadwal/restore drill, perlindungan branch/CI,
serta verifikasi build context. Backup manual rilis tidak menutup temuan jadwal backup.

Ditemukan satu debt lokalisasi tambahan: label/help WhatsApp sistem pada editor masih
hardcoded Indonesia saat UI EN (ContentManager.tsx:178). Dicatat P3; bukan indikasi
undangan privat terekspos. Tidak merombak schema atau copy seluruh CMS untuk menutup
satu temuan saat memperbaiki fokus.

Batas audit: Chromium desktop/emulasi mobile, bukan uji perangkat fisik lintas browser.
Keyboard diperiksa dengan aksi browser; belum ada sesi pengguna disabilitas atau uji
NVDA/JAWS/VoiceOver terkalibrasi. Nol violation Axe pada sampel tidak menyertifikasi
seluruh website atau membuktikan kepatuhan hukum. Docker build, pemulihan backup,
SMTP, CAPTCHA, TOTP dan pengiriman alert produksi tidak diuji ulang pada sesi lokal ini.

## Bukti

- [Ringkasan mesin dan hash source akhir](local-followup-evidence.json).
- [Manifest dan batch review](local-followup-change-groups.md).
- Log lengkap, JSON unit/Playwright, JUnit, patch dan screenshot disimpan pada
  `E:/Temp/kilo/tnl-local-followup-20261202/`.
- `browser-red.log` mempertahankan reproduksi awal fokus error.
- `browser-results.json` mempertahankan matriks dengan delapan kegagalan focus return.
- `browser-confirm-results.json` dan `browser-remaining-results.json` membuktikan
  delapan identitas gagal yang sama lulus setelah perbaikan akhir.

## Modern Web Guidance

- **accessibility**: Fokus awal dipindah setelah showModal dan opener dipulihkan pada
  cleanup React; containment tetap native ("Manage focus correctly to and from updated content").
- **forms**: Error server mengarahkan fokus ke kontrol invalid atau ringkasan, bukan
  membiarkan pengguna mencari dari akhir formulir ("move focus to the first invalid field (or an error summary)").
