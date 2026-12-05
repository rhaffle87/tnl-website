# Audit dan perbaikan responsive halaman publik TNL

Tanggal: 5 Desember 2026 (WIB).

## Ruang lingkup dan pelaksanaan

Audit, perbaikan, verifikasi, commit, dan rilis frontend langsung diminta oleh operator; tidak dibuat pull request. Pekerjaan dibagi ke tiga subagent: audit komponen publik, regresi pembesaran teks, dan pemeriksaan rilis/deployment. Browser MCP tidak memiliki sesi browser aktif, sehingga pemeriksaan browser memakai suite Playwright proyek yang sudah tersedia.

Kandidat dibekukan dari commit `18ab7bf0fa7ede9aff56acc8e670dfa47345522e` di worktree terpisah agar perubahan CMS/admin yang berjalan bersamaan tidak masuk artefak rilis ini. Sebelum perbaikan, seluruh 96 file distribusi frontend baseline cocok dengan file live. SHA-256 shell baseline: `de6c8974fc23d3dabda261813d9996a389b67acc9f9400f6a82a2824d415a487`.

## Temuan dan perbaikan

| Temuan terukur | Perbaikan pada sumber layout |
| --- | --- |
| Kata panjang pada H1 dan teks legal dapat keluar kolom atau terpotong pada 320 px/200% teks. | Izinkan pembungkusan kata pada `main` publik, dengan ukuran minimum inline nol. Tidak ditambahkan pemotongan overflow pada body. |
| Judul bagian dan tombol status anggota mempertahankan ukuran minimum intrinsik. | Batasi minimum kolom/heading dan izinkan baris kontrol membungkus. |
| Email kepala laboratorium, label jabatan, dan badge peneliti keluar dari kolom pada 320/390/768 px dengan teks 200%. | Kolom dapat menyusut; email dapat dibungkus; ikon mempertahankan ukuran; badge dibatasi terhadap lebar kolom. |
| Judul fasilitas/publikasi beranda berukuran intrinsik lebih lebar daripada kolom 320 px pada teks 200%. | Batasi maksimum judul ke `min(100%,18ch)` dan minimum inline nol, tanpa mengubah skala tipografi. |
| Ikon CTA footer menyusut hingga hampir nol pada layar kecil dan teks besar. | Pertahankan ukuran ikon, izinkan CTA membungkus, dan atur ruang label dalam kolom mobile. |
| Label status infrastruktur legal dan tombol hasil verifikasi keluar dari baris pada pembesaran teks. | Izinkan baris flex membungkus dengan gap yang tetap. |
| Legend formulir registrasi dan label topik kontak dapat keluar dari kotaknya pada 320 px/200%. | Bungkus baris legend dan izinkan label topik menyusut/membungkus. |

Teks, urutan DOM, alamat email, field formulir, dan alur pengiriman tidak diganti. Dua assertion lama disesuaikan dengan baseline yang sudah ada: selector hero kontak dan huruf kapital literal `SURABAYA` pada footer.

## Cakupan verifikasi

- Build produksi berhasil; pemeriksaan whitespace `git diff --check` berhasil.
- Gate unit halaman/konten/chrome: 307 tes dalam 28 file lulus. Assertion lama `Surabaya` sebelumnya gagal terhadap literal baseline `SURABAYA`, lalu diperbaiki dan diuji ulang.
- Setelah perbaikan komponen berisi, seluruh 46 tes fokus beranda, anggota, dan kontak dalam 7 file lulus ulang. Lint selesai dengan exit 0; warning React/admin baseline tetap dilaporkan oleh alat.
- Suite editorial publik: 34 lulus, 14 skip yang disengaja menurut viewport. Mencakup 18 rute/state, dua bahasa, pemeriksaan aksesibilitas, formulir kontak mobile, pencarian publikasi, dan anchor registrasi.
- Suite reflow baru lulus 12/12, dengan nol temuan overflow/clipping pada seluruh 432 sampel: 18 rute/state × 2 bahasa × 2 ukuran teks × 6 viewport. Data berisi mencakup anggota, publikasi dengan abstrak terbuka, proyek/testbed, peralatan, praktikum, kegiatan, berita, dan event.
- Viewport: 320, 390, 768, 1024, 1280, dan 1440 px; tema terang/gelap; teks root 100% dan 200%. Range glyph, kotak kontrol, clipping ancestor, CTA footer, dan overflow dokumen diperiksa. Data kosong tidak dianggap sebagai cakupan kartu berisi.
- Scroll horizontal lokal pada tabel dan truncation yang memang disengaja dibedakan dari overflow dokumen. Teks tersembunyi/disclosure tertutup tidak dianggap sebagai teks terlihat.
- Screenshot normal dan teks besar ditinjau. Pengujian ini adalah emulasi viewport Chromium dengan reduced motion, bukan pengujian perangkat fisik/Safari.

Log dan screenshot lengkap disimpan di worktree kandidat `frontend/test-results/` dan log operator `E:/Temp/tnl-responsive-*.log`. Hasil akhir gate reflow dan produksi dicatat dalam bukti rilis setelah selesai; tidak diklaim sebagai CI remote.

## Pengamanan rilis frontend

Helper rilis yang ditinjau membangun ulang commit bersih yang tepat, membuat manifest checksum, dan menolak rilis jika shell live sudah berubah dari baseline audit. Transfer berlangsung melalui SSH/SCP pada Tailscale ke VM aplikasi. Helper membuat snapshot frontend baru dan memverifikasi hash/mode sebelum pemasangan, mempertahankan aset lama yang memakai nama hash, lalu menerbitkan aset sebelum shell.

mtime shell dinaikkan pada pemasangan maupun rollback agar cache template SEO membaca shell baru. Hash file backend/environment/konfigurasi dan PID layanan dibandingkan secara privat sebelum/sesudah. Backend, database, Nginx, dan konfigurasi layanan tidak diubah oleh helper. Kegagalan pemasangan/verifikasi memicu rollback frontend yang diverifikasi. Backup database baru sudah diunduh dan checksum transfernya diverifikasi; isinya tidak dimasukkan ke Git.

Suite produksi terpisah memerlukan opt-in `TNL_PUBLIC_LIVE_SMOKE=1`, memakai data publik yang sebenarnya, dan memblokir metode browser selain GET/HEAD/OPTIONS. Formulir tidak diisi atau dikirim.

### Modern Web Guidance

- **`css-layout`**: Saya mengizinkan baris kontrol membungkus mengikuti aturan “Use `flex-wrap: wrap` whenever overflow is a possibility”, sehingga ukuran teks yang membesar tidak mendorong kontrol ke luar kolom.
- **`form-factor-adaptation`**: Saya memperbaiki ukuran minimum intrinsik kolom, mengikuti peringatan “Flex and grid items don't shrink below their content by default.” Kata panjang dapat membungkus sambil mempertahankan ukuran kontrol/ikon.
