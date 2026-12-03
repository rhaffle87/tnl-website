# Riset desain frontend TNL — 2 Desember 2026

## Keputusan yang direkomendasikan

**Website publik: editorial institusi riset dengan presentasi seperti pameran. CMS: ruang kerja editorial yang tenang, presisi, dan ringkas.** Keduanya memakai identitas TNL yang sama, tetapi kepadatan, skala, dan intensitas motion berbeda.

Grandeur dibangun lewat komposisi, fotografi autentik, tipografi, dan ruang. Elegansi dibangun lewat pembatasan elemen. Minimalisme berarti setiap bagian punya fungsi, bukan menghilangkan label, informasi praktis, status, atau affordance. Motion membantu orientasi dan feedback; bukan bergerak terus agar terlihat modern.

Ini rekomendasi hasil sintesis, bukan klaim bahwa semua website modern wajib memakai satu gaya. Referensi diperiksa pada **2 Desember 2026**; tanggal pemeriksaan tidak berarti seluruh desain referensi baru diluncurkan pada 2026.

## 1. Cakupan, delegasi, dan batas bukti

Riset dikerjakan dengan tiga subagent:

1. Website publik: institusi riset, museum/pameran, editorial dan portfolio.
2. CMS: informasi, daftar, editor, publikasi, media dan preview.
3. Motion, responsivitas, aksesibilitas dan performa.

Hasil dibandingkan dengan source frontend dan GSM TNL. Tidak ada SSH, konfigurasi server, migrasi, perubahan database/CMS, commit, deployment, atau perubahan source aplikasi dalam tahap riset ini. Perubahan file pada tahap ini hanya laporan riset ini; working tree pekerjaan sebelumnya dipertahankan.

**Metode bukti:** halaman web resmi yang diekstrak, dokumentasi primer, dan pembacaan source lokal. Browser visual tidak tersedia. Karena itu laporan ini tidak mengklaim sudah memeriksa screenshot terkini, transisi frame-by-frame, responsivitas rendered, akun produk berbayar, atau performa situs referensi. Angka ukuran, motion dan budget yang disebut sebagai usulan masih perlu dibuktikan melalui prototype dan pengukuran.

ETH AI Center hanya mengembalikan shell/footer pada ekstraksi dan Nobel Prize tidak berhasil diakses oleh peneliti. Keduanya tidak digunakan sebagai dasar penilaian visual. Tidak ada peringkat “website terbaik 2026” atau klaim penghargaan yang digunakan sebagai pengganti evaluasi kebutuhan TNL.

## 2. Referensi website publik

| Referensi primer | Yang terverifikasi dari halaman/struktur | Yang diambil untuk TNL | Yang tidak disalin |
|---|---|---|---|
| [MIT Media Lab](https://www.media.mit.edu/) dan [Events](https://www.media.mit.edu/events/) | Cerita riset dengan judul, gambar, konteks kelompok/tanggal; event mempunyai informasi jadwal. | Bukti kegiatan dan hasil nyata; metadata yang membantu memilih event. | Kepadatan feed dan skala navigasi institusi besar. |
| [EPFL Research](https://www.epfl.ch/research/) | Jalur Explore, Engage dan Community membedakan kebutuhan pengunjung. | Arsitektur berdasarkan kebutuhan riset, belajar, fasilitas dan kolaborasi. | Mega-menu besar untuk satu laboratorium. |
| [Fondation Cartier](https://www.fondationcartier.com/en) | Programme, agenda, archives serta informasi event/praktis dipisahkan. | Portal event sebagai satu cerita editorial dengan informasi hadir yang mudah ditemukan. | Panjang exhibition story bila materi event TNL sedikit. |
| [Science Museum](https://www.sciencemuseum.org.uk/) | Visit, See and do, Objects and stories; booking dan informasi praktis. | Jawab apa, kapan, lokasi, peserta, biaya dan cara ikut sebelum cerita panjang. | Banyak utilitas dan kategori museum berskala besar. |
| [Pentagram](https://www.pentagram.com/) | Work menjadi materi utama, navigasi utama ringkas dan arsip terkurasi. | Riset/proyek dipresentasikan sebagai karya dengan masalah, pendekatan dan hasil. | Pola portfolio yang menyembunyikan informasi operasional laboratorium. |
| [CERN](https://home.cern/) | Sains, infrastruktur, berita dan capaian terkait proposisi institusi. | Perlihatkan apa yang dilakukan perangkat serta tim, bukan hanya nama organisasi. | Carousel dan kedalaman menu sebagai kewajiban. |
| [DLR](https://www.dlr.de/en) | Research, projects, infrastructure, news dan multimedia dibedakan. | Taxonomy ilmiah yang mudah dikenali pengunjung. | Jumlah lapisan navigasi institusi nasional. |

[Identitas MIT Media Lab oleh Pentagram](https://www.pentagram.com/work/mit-media-lab/story) menunjukkan prinsip satu grid yang dapat membentuk keluarga identitas kelompok riset. Ini referensi sistem yang telah lama ada, bukan tren baru 2026, dan bukan usulan mengganti logo resmi TNL.

Referensi tambahan: [Apple MacBook Pro](https://www.apple.com/macbook-pro/) untuk pemisahan cerita produk/benefit; [Vitsœ — Good design](https://www.vitsoe.com/gb/about/good-design) untuk prinsip restraint dan kejujuran desain. Keduanya tidak dijadikan bukti timing animasi yang sudah diukur.

## 3. Referensi CMS dan aplikasi kerja

| Referensi primer | Pola terdokumentasi | Penerapan yang direkomendasikan |
|---|---|---|
| [Sanity Presentation Tool](https://www.sanity.io/docs/visual-editing/configuring-the-presentation-tool) | Preview frontend dan hubungan dokumen dengan halaman. | Preview event berasal dari renderer portal yang sama, dengan data draft yang aman. |
| [Payload Live Preview](https://payloadcms.com/docs/live-preview/overview) | Frontend ditampilkan dalam admin dan merespons perubahan dokumen sebelum publish. | Preview kontekstual desktop; pergantian editor/preview pada ruang sempit. |
| [Payload Drafts](https://payloadcms.com/docs/versions/drafts) | Draft, published, serta versi draft lebih baru dibedakan. | Satu bahasa status publikasi yang konsisten tanpa menyamakan dirty form dengan live. |
| [Directus Layouts](https://directus.com/docs/guides/content/layouts) | Table, cards dan calendar dipakai sesuai bentuk data. | Events default daftar/tabel; Media default galeri. Kalender bukan default tanpa kebutuhan. |
| [Linear Custom Views](https://linear.app/docs/custom-views) | Tampilan berbasis filter dapat disimpan/dibagikan. | Kandidat saved views: Draft saya, Perlu ditinjau, Event mendatang. |
| [Linear Display Options](https://linear.app/docs/display-options) | Layout/kolom berbeda dari filtering; preferensi personal berbeda dari workspace. | Satu kontrol Tampilan untuk density/kolom, terpisah dari filter status. |
| [Contentful Entry Sidebar](https://www.contentful.com/help/content-and-entries/entry-editor-sidebar-overview/) | Actions, status, locales dan versi dikelompokkan dalam sidebar editor. | Inspector ringkas dan overflow untuk aksi sekunder, termasuk duplikasi. |
| [Carbon Data Table](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) | Konvensi toolbar, pencarian, selection dan density didokumentasikan. | Tabel stabil dengan toolbar yang menanggapi selection, bukan tumpukan tombol di setiap baris. |

Referensi ini tidak berarti TNL perlu mengganti CMS, memasang framework vendor, atau menambah dependency. Dokumentasi produk diperiksa; interaksi akun produk dan mobile rendered belum diuji.

## 4. Fondasi TNL yang sudah ada

Temuan berikut berasal dari source, bukan asumsi tampilan live:

- `EventDetailPage.tsx` sudah memanggil satu `EventPortal` berdasarkan data event.
- `EventPortal.tsx` memakai `hero_image`, `hero_position`, `portal_accent`, status registrasi, program, kontak, section opsional dan formulir inline. Cover/poster/gallery yang sama sudah dideduplikasi dalam daftar media tertentu.
- `event-portal.css` sudah memiliki hero image, overlay vertikal, fluid title, responsive grids, focus styling dan animasi yang opt-in terhadap motion preference.
- `index.css` mengimpor Geist, Lora dan JetBrains Mono. Banyak font yang tercantum dalam package.json tidak otomatis berarti semuanya diunduh oleh pengunjung; jaringan aktual perlu diukur terpisah.
- `ContentManager.tsx`/`ContentTableRow.tsx` sudah memiliki filtering, infinite query, bulk actions kontekstual, edit/overflow, tautan portal, dan duplikasi event menjadi draft.
- `ContentEditor.tsx` sudah menjaga dirty form, local recovery, draft/live, retry dan histori. Desain baru harus mempertahankan perilaku tersebut.

**Gap paling bernilai:** preview event pada `ContentEditor.tsx` sekitar baris 1203 masih menampilkan judul, cover dan deskripsi sederhana. Preview belum menunjukkan komposisi portal lengkap, hero, program, status registrasi dan form. Mengecilkan kotak itu ke 390 px juga belum membuktikan portal mobile sebenarnya sudah benar.

Sumber lain yang perlu ditinjau pada fase prototype: animasi infinite pada `signal-editorial.css` dan `signal-chrome.css`. Reduced-motion override ada; keberadaan kontrol pause/global motion pada DOM belum diverifikasi. Ini target review, bukan vonis pelanggaran WCAG.

GSM lokal menjadi basis identitas. Pernyataan kepatuhan dalam dokumen GSM diperlakukan sebagai target yang perlu dibuktikan, bukan sertifikat compliance untuk implementasi.

## 5. Bahasa visual yang direkomendasikan

### Palet dan material

Pertahankan forest, obsidian, warm sand dan ivory yang sudah didokumentasikan dalam GSM. Forest/obsidian menjadi anchor; ivory memberi ruang baca panjang; sand menjadi aksen terpilih. Hindari menjadikan semua halaman gelap atau memberi warna emas pada semua tombol dan garis. Kontras akhir diuji terhadap computed colors dan gambar CMS, bukan disimpulkan dari nama token.

Gunakan sedikit tingkatan surface, divider tipis dan shadow hanya ketika menjelaskan elevasi. Border radius mengikuti peran komponen; bukan seluruh elemen menjadi pill. Motif jaringan dapat menjadi aksen identitas, tidak perlu hadir di setiap kartu, heading dan footer.

### Tipografi dan ruang

Pertahankan satu sans utama untuk body/UI dan satu display serif terpilih untuk momen editorial. Mono dipakai hemat untuk metadata teknis yang terbantu olehnya. Tidak perlu font baru sebelum mencoba art direction dengan font yang sudah ada.

Usulan awal, bukan standar normatif: display desktop sekitar 64–112 px, mobile sekitar 40–56 px; body publik sekitar 17–19 px; body/admin sekitar 14–16 px dengan label/form tetap terbaca. Skala harus memakai nilai relatif dan lolos zoom; judul EN/ID panjang tidak dipotong agar cocok pada ukuran tersebut. Ukuran final mengikuti prototype konten nyata, bukan dipaksakan pada semua judul.

Ritme: satu elemen dominan per section, bagian yang tenang di antara momen besar, dan batas lebar baca. Grid konsisten membangun rasa khusus tanpa custom CSS per event. Narasi biasa tidak perlu kartu berlapis; kartu dipakai untuk entitas yang memang dapat dibuka atau dibandingkan.

## 6. Rancangan halaman publik

| Halaman | Susunan yang disarankan | Batas/nonredundansi |
|---|---|---|
| Beranda | Satu hero/proposisi → selected research/project → bidang riset → featured event aktif → selected publications → people/community → kolaborasi. | Kurasi konten sesuai ketersediaan. Jangan memaksakan seluruh section atau mengulang event yang sama sebagai berita, highlight dan feed lain. |
| Riset/proyek | Bidang sederhana → karya terpilih → arsip yang bisa dicari. Detail: masalah → pendekatan → hasil → tim → publikasi/data/kontak. | Tampilkan bukti yang tersedia; jangan membuat statistik, ranking atau capaian dekoratif. |
| Fasilitas | Gambar nyata → kegunaan/kemampuan → kegiatan terkait → cara akses/kontak. | Jangan menjadi kumpulan logo/vendor tanpa konteks. |
| People | Nama, peran dan bidang utama; detail pada profil. | Informasi pribadi mengikuti izin publikasi; kartu tidak menjadi CV penuh. |
| Kegiatan/event | Event aktif/upcoming dibedakan dari arsip; jadwal dan status membantu keputusan. | Jadwal event berbeda dari status pendaftaran. Jangan memberi warna/badge yang membuat keduanya tertukar. |
| Publikasi | Judul, penulis, tahun, venue/DOI dan filter yang berguna. | Prioritaskan scan/cari/salin referensi; animasi dan cover generik bukan materi utama. |
| Artikel | Judul, ringkasan bila berguna, tanggal/penulis, lebar baca, media berkredit, related content terkurasi. | Hindari kartu rekomendasi yang hanya mengulang event/berita identik. |
| Kontak/legal | Jalur kontak yang relevan, lokasi dan informasi praktis. | Halaman utilitas tidak memerlukan hero sinematik atau motion besar. |

## 7. Portal setiap event

Satu template CMS tetap dipertahankan. Kekhasan per event berasal dari artwork, crop, aksen yang disetujui dan isi, bukan komponen hardcoded baru.

Urutan yang direkomendasikan:

1. Hero: kategori singkat, judul HTML, satu kalimat orientasi dan satu CTA utama sesuai state.
2. Ringkasan fakta: tanggal/jam/zona waktu bila tersedia, lokasi/format, biaya dan peserta/kuota bila relevan.
3. Tentang/pengalaman: tujuan dan apa yang didapat peserta; poster sebagai media pendamping.
4. Program/timeline: tampil hanya ketika ada materi.
5. Formulir: label, validasi dan state sukses/waitlist/closed yang jelas.
6. Kontak serta dokumentasi/FAQ yang benar-benar diperlukan.

### Hero grandeur yang terkontrol

- Satu foto/ilustrasi landscape yang kuat sebagai bidang utama; teks tetap HTML, tidak dibakar ke gambar.
- Overlay vertikal statis membuka area foto dan memperkuat area teks/tepi bawah. Transparansi serta crop diputuskan berdasarkan foto nyata dan uji kontras; bukan satu angka opacity universal.
- Desktop memakai komposisi lapang dan focal point yang jelas. Mobile mendapat art direction/crop sendiri bila diperlukan, bukan otomatis memotong tengah poster.
- Pisahkan peran hero landscape, poster portrait, thumbnail dan dokumentasi. Poster penuh teks tidak menjadi default background hero.
- Background video/3D/WebGL bukan default. Bila kelak dibutuhkan, harus punya alasan isi, poster fallback, kontrol dan budget performa.

Focal point mobile khusus, safe-text overlay dan preset komposisi merupakan **usulan**. Source saat ini mempunyai `hero_position`; jangan menganggap seluruh kontrol baru sudah tersedia. Penambahan field/API harus direncanakan terpisah, bukan bagian pekerjaan server saat riset ini.

CTA dapat diulang di akhir halaman panjang jika membantu perjalanan pengguna. Aturan yang tepat adalah satu primary action per zona keputusan, bukan melarang semua pengulangan. Tanggal/lokasi tidak perlu dijelaskan ulang di setiap section.

## 8. CMS: hierarki dan alur kerja

### Daftar konten

Desktop: judul, jadwal, status publikasi, status pendaftaran, waktu pembaruan dan aksi. Gunakan thumbnail hanya untuk identifikasi. Satu toolbar berisi pencarian, filter, Tampilan dan Buat baru. Bulk toolbar muncul ketika ada selection; aksi row utama Edit, sisanya overflow.

Mobile: baris kompak dengan judul/status/jadwal dan menu. Data tabular yang benar-benar memerlukan dua dimensi boleh mempunyai scrolling lokal yang dapat digunakan keyboard; halaman keseluruhan tidak boleh melebar. Jangan membuat tiap row menjadi kartu sangat tinggi atau menghapus kolom penting tanpa cara mengaksesnya.

Saved views adalah usulan berdasarkan pekerjaan: Draft saya, Perlu ditinjau, Event mendatang. Ini bukan klaim fitur tersebut sudah tersedia. Calendar event hanya ditambahkan bila membantu penjadwalan nyata.

### Editor event

Kelompokkan berdasarkan tugas: **Informasi, Portal & media, Pendaftaran, Publikasi**. Di desktop dapat berupa section dengan navigasi bagian; mode tablet/mobile dapat menyederhanakan panel. Jangan menjadikan tab/wizard alasan menyembunyikan error, melepas field yang belum tersimpan, atau menghilangkan konteks.

Satu bar menjelaskan publikasi dan penyimpanan dengan hierarki:

- Draft: belum tayang.
- Tayang: versi live tersedia.
- Tayang + perubahan draft: live tetap tersedia, draft lebih baru belum dipublikasikan.
- Belum disimpan, browser recovery dan save error adalah konteks penyimpanan, bukan status publikasi tambahan.

Primary action mengikuti state dan izin. Dirty form mengutamakan Simpan draft/perubahan; draft tersimpan yang siap publish dapat mengutamakan Publikasikan. Preview tetap secondary. Detail recovery/error muncul saat relevan. Ini perlu state design, bukan mengganti label tombol tanpa menjaga permission dan kontrak existing.

Tautan live/URL copy ditempatkan pada satu lokasi utama. Preview draft berbeda dari Lihat live. Duplikasi tetap membuat draft baru tanpa peserta, riwayat registrasi atau invite WhatsApp privat.

### Preview yang dapat dipercaya

Gunakan renderer portal publik yang sama dengan adapter data draft/fixture dan konteks preview yang aman. Desktop boleh split view saat diminta; mobile berganti mode editor/preview. Form preview tidak boleh mengirim registrasi nyata. Draft tidak dibuka melalui URL publik tanpa akses yang sah. Bila memakai iframe/postMessage, origin/source/message schema harus dibatasi.

Checklist pra-publikasi pendek: judul, jadwal/WIB, hero/crop, pendaftaran/form, bahasa dan URL. Tampilkan masalah nyata; hindari skor persentase yang mendorong pengisian section tidak relevan.

### Media dan form builder

Media: cari aset existing, bedakan peran aset, tampilkan rasio/crop, focal point, alt text/kredit dan preview desktop/mobile. Form builder: daftar pertanyaan ringkas, pengaturan item terpilih dan preview. Reorder mempunyai tombol pindah sebagai alternatif drag. Required/error/consent tetap terlihat dan tidak bergantung pada warna atau hover.

## 9. Motion grammar

[Carbon Motion](https://www.carbondesignsystem.com/building-blocks/foundations/motion/overview) membedakan productive dan expressive motion. Interpretasi TNL: productive dominan pada CMS; expressive hanya pada momen publik terpilih. Angka di tabel ini adalah **budget desain usulan**, bukan angka wajib standar.

| Konteks | Usulan awal | Batas |
|---|---|---|
| Hover/focus link/tombol | 120–180 ms; warna/underline; 1–2 px hanya bila membantu. | Nama/aksi tidak hanya muncul saat hover. |
| Dropdown/disclosure CMS | 160–220 ms; opacity/translate kecil. | Fokus/keyboard tidak menunggu animasi selesai. |
| Drawer/modal | 200–280 ms. | Tanpa stagger setiap field. |
| Hero publik | 500–650 ms; 8–16 px; total stagger sekitar 200–250 ms. | Judul/CTA segera berguna; tidak disembunyikan sampai loading/animasi selesai. |
| Section reveal | 300–420 ms; sekali; 8–12 px. | Bukan setiap paragraf; fallback tetap terlihat. |
| Save/error/success CMS | 150–220 ms bila membantu. | State tetap terbaca; tidak ada confetti/bounce rutin. |
| Dekorasi idle | Default statis. | Kurangi pulse/orbit/sheen bersamaan; nilai kebutuhan pause sebelum mempertahankan loop. |

Utamakan transform/opacity dan hindari layout/paint berulang pada area besar, sesuai [web.dev animations guide](https://web.dev/articles/animations-guide). Preferensi [reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) tidak boleh menghilangkan isi, feedback atau fokus. Motion nonesensial adalah progressive enhancement.

[WCAG SC 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) mempunyai kondisi khusus untuk auto-moving content lebih dari lima detik, ditampilkan paralel dengan isi lain, dan pengecualian aktivitas esensial. Nilai penerapannya pada loop nyata; reduced-motion bukan pengganti otomatis kontrol pause/stop/hide. Jangan menyimpulkan semua gerakan dekoratif otomatis melanggar atau otomatis dikecualikan.

## 10. Responsive dan aksesibilitas

| Ruang/kondisi | Publik | CMS |
|---|---|---|
| Mobile | Hero dengan crop yang benar; satu kolom; facts reflow; satu primary CTA; form berlabel. | Satu kolom; status/simpan terjangkau; inspector dalam panel sesuai kebutuhan; preview mode terpisah. |
| Tablet | Grid mengikuti ruang konten, bukan memperkecil desktop. | Hindari memaksakan editor + inspector + preview sekaligus. |
| Desktop lebar | Komposisi editorial dan batas lebar baca. | Editor + inspector sekitar 300–320 px sebagai proposal; split preview opsional. |
| Keyboard/zoom | Anchor/focus tidak tertutup sticky surfaces. | Save, menu, reorder, error summary dan tabel tetap dapat dioperasikan. |

Matriks uji proyek yang diusulkan: 320, 390, 768, 1024 dan 1440 CSS px; landscape pendek; zoom 200%/400%; EN/ID; judul panjang; reduced motion; keyboard; error/empty/loading dan koneksi lambat.

Dasar primer:

- [Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html): 320 CSS px untuk konten non-pengecualian; tata letak dua dimensi tertentu mempunyai pengecualian.
- [Target Size Minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html): AA memakai 24×24 CSS px dengan ketentuan/pengecualian. Target TNL 44–48 px adalah pilihan ergonomi proyek yang lebih kuat, bukan angka minimum AA.
- [Contrast Minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html): teks biasa 4.5:1; large text 3:1 sesuai definisinya. Tombol tidak otomatis membuat seluruh teksnya memenuhi kategori large text.
- [Focus Not Obscured Minimum](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html): jangan biarkan sticky UI menutupi komponen fokus sepenuhnya. Target proyek lebih kuat: kontrol dan indikator fokus seluruhnya terlihat.

Jangan memperbaiki overflow dengan menyembunyikan isi di tepi body. Jangan mengunci tinggi heading/form atau memotong judul agar estetika cocok. Tidak ada klaim WCAG compliance hanya dari laporan riset, CSS source, Axe atau screenshot.

## 11. Performa, konten, dan aset

[Core Web Vitals](https://web.dev/articles/defining-core-web-vitals-thresholds): kategori good pada persentil ke-75 memakai LCP ≤2.5 detik, INP ≤200 ms dan CLS ≤0.1. Ini sasaran pengalaman lapangan, bukan angka hasil pengukuran TNL pada riset ini.

Usulan budget awal yang perlu dibaseline: hero mobile sekitar ≤250 KB dan desktop ≤500 KB setelah art direction; jangan mengorbankan kualitas materi penting untuk angka arbitrer. Hero penting tidak lazy-load; prioritas tinggi dipakai selektif, merujuk [optimasi LCP](https://web.dev/articles/optimize-lcp). Gambar di bawah fold dapat lazy-load; reservasi ruang dan font strategy diuji agar tidak menggeser isi.

Paket aset minimum:

- Satu hero lab yang kuat dan 6–8 foto kegiatan/perangkat yang konsisten arah warna serta hak pakainya.
- Portrait tim yang cukup konsisten; tidak membuat portrait sintetis yang menyamar sebagai dokumentasi nyata.
- Hero landscape dan poster portrait event dengan safe-text area yang jelas.
- Diagram riset yang menjelaskan isi, bukan pseudo-scientific decoration.
- Alt text/kredit sesuai peran; gambar dekoratif dibedakan dari informasi.

Pisahkan pengukuran lab, field/RUM dan usability. Satu skor Lighthouse tidak membuktikan field CWV atau kepatuhan aksesibilitas. Jangan memasang smooth-scroll/animation library baru sebelum memeriksa kebutuhan dan library yang sudah ada.

## 12. Aturan nonredundansi

1. Satu section menyelesaikan satu kebutuhan. Gabungkan section yang mengatakan hal sama.
2. Satu sumber data untuk event, portal, kartu dan CMS preview; jangan copy konten per route.
3. Satu primary action per zona keputusan. Secondary/destructive actions tetap dapat ditemukan.
4. Metadata hanya diulang bila konteks keputusan berubah atau halaman panjang membutuhkannya.
5. Satu bahasa status dengan detail kontekstual; jangan menghapus state yang melindungi data demi tampilan bersih.
6. Kartu, badge, icon dan divider harus punya fungsi; tidak semuanya hadir sekaligus.
7. FAQ, statistik, testimoni dan dokumentasi hanya tampil bila materinya sah dan berguna.
8. Konten yang sedikit mendapat layout ringkas yang baik, bukan section kosong agar terasa panjang.

## 13. Urutan desain berikutnya

| Prioritas | Deliverable desain | Hasil yang diperiksa |
|---|---|---|
| P0 | Peta konten/IA dan daftar komponen; audit duplikasi; inventaris aset. | Setiap section/field/CTA punya tujuan dan sumber data. |
| P0 | Konsep homepage + portal event dengan konten TNL/PKM nyata yang telah disetujui. | Identitas, hero, informasi praktis dan alur registrasi jelas. |
| P0 | Event list + event editor/preview, termasuk status matrix. | Buat → edit → preview → simpan → publish → temukan URL live dapat dipahami. |
| P1 | Empat layar tersebut dalam desktop/mobile, dilanjutkan tablet dan state lengkap. | Bukan sekadar frame desktop yang diperkecil. |
| P1 | Media/crop dan form builder; komponen tabel, inspector, error/recovery. | Tim pengurus bisa mengelola portal tanpa per-event code. |
| P2 | Prototype motion terpilih, reduced-motion, contrast/focus dan performance budget. | Efek yang tidak membantu tugas dibuang. |
| P2 | Pilot lokal pada homepage/portal dan CMS Events sebelum perluasan halaman lain. | Uji tugas, visual regression dan ukuran performa; implementasi direncanakan terpisah. |

Layar minimum untuk eksplorasi visual: beranda desktop/mobile; portal TNL PKM desktop/mobile; CMS Events list desktop/mobile; CMS event editor + preview desktop/mobile. Jangan mengasumsikan desain ini sudah diimplementasikan atau disetujui hanya karena brief tersedia.

## 14. Definition of done untuk fase desain

- Konten EN/ID nyata, judul panjang, missing hero, event closed/waitlist dan form error termasuk dalam prototype.
- Editor baru dapat membuat/menduplikasi event, memahami draft/live, melihat portal dan memulihkan save error tanpa kehilangan input.
- File/layer/token konsisten dengan GSM; logo resmi tidak diganti; warna/komposisi per-event memakai preset yang terkendali.
- Tidak ada keputusan visual yang menuntut konten palsu, animasi wajib, hover-only UI atau publikasi draft yang bocor.
- Screenshot/rendered mobile, keyboard, zoom, reduced-motion serta pengukuran performa dilaksanakan pada implementasi/pilot; belum dinyatakan lulus oleh riset ini.

## 15. Metode dan panduan lokal

Panduan `modern-web-guidance` dibaca dan dipakai untuk menyusun kriteria riset responsivitas; pencarian `responsive page layout`, lalu pembacaan penuh `responsive-design` dan `form-factor-adaptation`. Subagent motion membaca `motion` dan `scroll-entry-exit-effects`; subagent CMS memakai `baseline-ui` untuk evaluasi hierarki dan interaksi.

Kriteria yang dibawa ke brief antara lain komponen yang menyesuaikan container, safe-area/focus clearance, fluid type yang tetap membesar saat zoom, dan isi statis yang tetap dapat diakses. Tidak ada implementasi CSS/JS dari panduan tersebut pada tahap ini. Primary web references di atas digunakan untuk memeriksa batas standar; angka desain usulan tidak dipresentasikan sebagai batas normatif.

Tidak ada browser visual/screenshot board yang dibuat-buat. Daftar referensi dalam laporan adalah bahan penelusuran dan sumber pola, bukan izin menyalin aset atau bukti seluruh tampilan situs referensi telah diuji.
