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
| Data produksi pada About memperlihatkan grid 12 track dengan sebelas gutter berbasis rem; lebar dokumen mencapai 1296 px pada viewport 1024 px/200%. | Pakai dua track konten dengan rasio 7:5 dan satu gutter, serta minimum inline nol pada kolom dan isi daftar. |
| Tanggal dan CTA kartu berita produksi terpotong pada teks 200%, terutama ketika kartu berada dalam kolom sempit. | Metadata dan CTA dapat membungkus; container query menumpuk media/isi berdasarkan lebar kartu dan mempertahankan ukuran teks. |
| Tiga tautan sosial anggota melampaui kolom kartu pada 320 px/200%; DOI panjang juga mendorong dokumen melebar. | Baris sosial membungkus sambil mempertahankan target 44 px. Label DOI memakai span yang dapat menyusut dan membungkus; ikon tetap utuh. |
| Pada reduced motion, marquee mitra berhenti dengan sebagian mitra tetap di luar area yang dipotong. | Mode reduced motion menampilkan daftar mitra asli yang membungkus, tanpa mask/animasi; salinan animasi disembunyikan dari tampilan dan accessibility tree. |
| Screenshot live pada 320 px/200% memperlihatkan badge pengumuman terpotong dan tombol tutup keluar dari area kartu. Modal panjang juga belum dibatasi tinggi viewport. | Panel pengumuman diberi scrolling vertikal dan batas tinggi viewport; badge, judul, body, dan CTA membungkus; tombol tutup tetap 44 px. Fokus keyboard mengungkap kontrol di dalam panel. |

Teks, urutan DOM, alamat email, field formulir, dan alur pengiriman tidak diganti. Dua assertion lama disesuaikan dengan baseline yang sudah ada: selector hero kontak dan huruf kapital literal `SURABAYA` pada footer.

## Cakupan verifikasi

- Build produksi berhasil; pemeriksaan whitespace `git diff --check` berhasil.
- Gate unit halaman/konten/chrome: 307 tes dalam 28 file lulus. Assertion lama `Surabaya` sebelumnya gagal terhadap literal baseline `SURABAYA`, lalu diperbaiki dan diuji ulang.
- Setelah perbaikan awal, 46 tes fokus dalam 7 file lulus ulang. Setelah temuan data produksi diperbaiki, gate fokus akhir mencakup 70 tes dalam 9 file dan lulus dengan exit 0. Lint akhir selesai dengan exit 0: 0 error dan 41 warning baseline.
- Suite editorial publik: 34 lulus, 14 skip yang disengaja menurut viewport. Mencakup 18 rute/state, dua bahasa, pemeriksaan aksesibilitas, formulir kontak mobile, pencarian publikasi, dan anchor registrasi.
- Suite reflow akhir lulus 12/12, dengan nol temuan overflow/clipping pada seluruh 432 sampel: 18 rute/state × 2 bahasa × 2 ukuran teks × 6 viewport. Fixture akhir berisi About dengan dua tile/peralatan, tiga kartu berita bertanggal, tiga mitra tertaut, tiga kontrol sosial per anggota, DOI panjang/abstrak terbuka, proyek/testbed, praktikum, kegiatan, dan event. Seluruh blok ditunggu hingga kontennya terpasang sebelum pengukuran.
- Viewport: 320, 390, 768, 1024, 1280, dan 1440 px; tema terang/gelap; teks root 100% dan 200%. Range glyph, kotak kontrol, clipping ancestor, CTA footer, dan overflow dokumen diperiksa. Data kosong tidak dianggap sebagai cakupan kartu berisi.
- Scroll horizontal lokal pada tabel dan truncation yang memang disengaja dibedakan dari overflow dokumen. Teks tersembunyi/disclosure tertutup tidak dianggap sebagai teks terlihat.
- Screenshot normal dan teks besar ditinjau. Pengujian ini adalah emulasi viewport Chromium dengan reduced motion, bukan pengujian perangkat fisik/Safari.
- Gate tambahan pengumuman lulus 24/24 dan 48 pengukuran: kartu/modal × EN/ID × 100/200% pada 320, 390, 667×375, 768, 1024, dan 1440 px. Seluruh 144 kontrol memenuhi target 44 px, batas panel/viewport, dan pemeriksaan hit target. Sebanyak 44 pengukuran memakai scroll vertikal; tidak ditemukan clipping, overflow horizontal, atau error geometri. Tab/Escape, keterlihatan CTA saat fokus, dan persistensi dismiss diperiksa.
- Build pengumuman dan 51 tes unit terkait lulus; satu assertion utility-class lama diganti dengan marker panel semantik karena aturan ukuran/scroll sekarang berada pada CSS terlokalisasi. Lint tetap 0 error dan 41 warning baseline.

Log dan screenshot lengkap disimpan di worktree kandidat `frontend/test-results/` dan log operator `E:/Temp/tnl-responsive-*.log`. Hasil akhir gate reflow dan produksi dicatat dalam bukti rilis setelah selesai; tidak diklaim sebagai CI remote.

Laporan reflow akhir dimulai pada `2026-12-05T03:11:29.381Z`, selesai dalam 205,075 detik, dengan 12 attachment geometry terbaca dan tanpa report error. Wrapper PowerShell memberi exit 1 karena warning warna native (`NO_COLOR`/`FORCE_COLOR`); laporan runner tetap selesai dan seluruh 12 result berstatus passed. Tidak dilakukan rerun untuk warning wrapper tersebut. Diagnostic jsdom pada gate unit juga tidak menggagalkan tes; native npm exit 0.

## Pengamanan rilis frontend

Helper rilis yang ditinjau membangun ulang commit bersih yang tepat, membuat manifest checksum, dan menolak rilis jika shell live sudah berubah dari baseline audit. Transfer berlangsung melalui SSH/SCP pada Tailscale ke VM aplikasi. Helper membuat snapshot frontend baru dan memverifikasi hash/mode sebelum pemasangan, mempertahankan aset lama yang memakai nama hash, lalu menerbitkan aset sebelum shell.

mtime shell dinaikkan pada pemasangan maupun rollback agar cache template SEO membaca shell baru. Hash file backend/environment/konfigurasi dan PID layanan dibandingkan secara privat sebelum/sesudah. Backend, database, Nginx, dan konfigurasi layanan tidak diubah oleh helper. Kegagalan pemasangan/verifikasi memicu rollback frontend yang diverifikasi. Backup database baru sudah diunduh dan checksum transfernya diverifikasi; isinya tidak dimasukkan ke Git.

Suite produksi terpisah memerlukan opt-in `TNL_PUBLIC_LIVE_SMOKE=1`, memakai data publik yang sebenarnya, dan memblokir metode browser selain GET/HEAD/OPTIONS. Formulir tidak diisi atau dikirim.

Gate live pada artefak `63847c8` lulus 12/12 dan 360 sampel konten utama/footer, dengan nol error JavaScript. Review screenshot menemukan bahwa overlay pengumuman belum termasuk selector geometri pada gate tersebut. Selector kemudian diperluas untuk mengukur teks/kontrol popup, menolak scroll horizontal panel, memeriksa batas viewport, dan menunggu pengumuman aktif pada Home/Contact. Hasil gate awal tersebut tidak dipakai sebagai bukti bahwa popup sudah benar.

Scope live tambahan `TNL_PUBLIC_LIVE_SCOPE=announcement` hanya memeriksa Home dan Contact pada enam profil, dua bahasa, serta teks 100/200%. Scope ini mensyaratkan pengumuman produksi aktif dan mengukur overlay beserta konten halaman/footer. Gate konten 360 sampel yang telah selesai tidak diulang untuk perubahan popup yang terlokalisasi.

Pemeriksaan produksi menemukan alias lama `/open-house` mengarah ke event `open-house-tnl` yang API publiknya mengembalikan 404. Suite memverifikasi tampilan unavailable hanya setelah status API tersebut dikonfirmasi; halaman publik lain tetap wajib memiliki satu H1. Data CMS/event tidak dibuat atau diganti. Elipsis eksplisit pada merek header dengan atribut title dibedakan dari clipping isi dan kontrol.

## Rilis produksi akhir dan bukti live

Artefak aplikasi dari commit `2cede855334a84a3742ddd3e3262949390e4f53d` berhasil dirilis pada 5 Desember 2026 sebagai `responsive-20261205-2cede85` ke `labtnl.site` melalui SSH/SCP lewat Tailscale. Manifest memverifikasi seluruh 97 file distribusi. Sebanyak 58 file backend/environment/konfigurasi tetap identik; PID backend dan Nginx tidak berubah. Aset lama dengan nama hash dipertahankan. Pemeriksaan health dan shell SEO dinamis lulus; verifikasi publik terpisah mengonfirmasi status API `ok` serta hash JS/CSS yang tepat.

- Shell SHA-256: `f4cd647c63343a18ede587fc0d832fde82478121a8c4143cdd9a734a006283ec`.
- JS `/assets/index-Cxan54Gi.js`: `04ad56b3a2e7e2fc365c4ded9d9b0398a8484135370b8657a468c1f875096345`.
- CSS `/assets/index-6tW6xL55.css`: `5921f3d6c5119217237b45100e01c463239b375364697704ed76c5f878b5ec1b`.
- Snapshot rollback: `/opt/tnl/.deploy-rollback/responsive-20261205-2cede85`.

Gate live pengumuman pada artefak akhir dimulai `2026-12-05T03:36:53.834Z`, selesai dalam 69,055 detik, dan lulus 12/12 tes dengan 48 sampel Home/Contact. Tidak ada temuan geometri, overflow dokumen, error JavaScript, atau attachment yang gagal dibaca. Bukti eksplisit overlay mencatat 976 range teks dan 144 kontrol; seluruh 48 sampel utama memiliki pengukuran teks serta kontrol pengumuman. Total halaman/overlay/footer pada gate ini mencakup 8.003 range teks dan 2.388 kontrol. Screenshot 320 px/200% ditinjau: badge membungkus, tombol tutup berada dalam panel, dan isi panjang dapat digulir vertikal.

Guard read-only memblokir 24 request bermetode nonbaca pada gate pengumuman dan 180 pada gate konten sebelumnya. Request tersebut tidak dikirim; formulir publik tidak disubmit. Gate 360 sampel konten tetap diatribusikan pada artefak `63847c8`, sedangkan gate 48 sampel pengumuman diatribusikan pada artefak akhir `2cede85`; angka tersebut bukan klaim pengulangan seluruh rute pada commit akhir.

Sumber perbaikan telah digabung ke `main` lokal melalui merge aplikasi `73410a0fee13b214db2bb068526b82f92e72a049`, sambil mempertahankan perubahan CMS/admin yang berjalan bersamaan. Build main dan 34 tes chrome/pengumuman dalam dua file lulus setelah merge. Dokumentasi rilis ini disimpan sebagai commit terpisah. Tidak dibuat PR atau push ke origin; artefak produksi tetap berasal dari kandidat yang dibekukan dan diverifikasi, bukan perubahan main lain yang tidak termasuk lingkup rilis.

Bukti angka disimpan dalam `public-responsive-layout.results.json`. Manifest, hasil deployment, verifikasi publik, laporan browser, log, dan screenshot lengkap tetap disimpan pada folder artefak operator di luar Git. Hasil merupakan verifikasi operator lokal dan live, bukan CI remote.

### Modern Web Guidance

- **`css-layout`**: Saya mengizinkan baris kontrol membungkus mengikuti aturan “Use `flex-wrap: wrap` whenever overflow is a possibility”, sehingga ukuran teks yang membesar tidak mendorong kontrol ke luar kolom.
- **`form-factor-adaptation`**: Saya memperbaiki ukuran minimum intrinsik kolom, mengikuti peringatan “Flex and grid items don't shrink below their content by default.” Kata panjang dapat membungkus sambil mempertahankan ukuran kontrol/ikon.
