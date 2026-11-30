# Riset Desain Admin CMS untuk TNL Studio

**Tanggal:** 2026-11-30

**Cakupan:** Riset UX dan desain antarmuka admin CMS. Bukan audit usability, evaluasi pengguna, atau proposal migrasi platform.

**Metode:** Dokumentasi resmi Payload, Sanity, Directus, Strapi, Carbon Design System, dan W3C; pemeriksaan terbatas pada komponen admin dan kontrak editorial backend TNL.

**Basis kode:** Working tree lokal pada 2026-11-30, dengan HEAD `e7ca3ad` dan perubahan lain yang belum di-commit. Temuan kode tidak menyatakan bahwa revision ini sudah berjalan di produksi.

## Ringkasan

Pola yang paling berguna bagi TNL bukan menambah dashboard berisi kartu statistik, melainkan membuat pekerjaan editorial lebih mudah dipindai: daftar konten yang konsisten, status publikasi yang tidak ambigu, kontrol pencarian dan filter yang terarah, serta editor panjang yang membantu tanpa menggantikan konten dengan dekorasi. TNL sudah memiliki dasar yang cukup lengkap: navigasi berbasis peran, daftar dengan tab status dan aksi massal, editor dua kolom, draf lokal, pemulihan revisi, preview, dan pemilih media. Rekomendasi di bawah berfokus pada kejelasan dan konsistensi di atas fondasi itu.

Dokumentasi produk menjelaskan kapabilitas platform masing-masing, bukan bukti bahwa desain tertentu telah diuji dengan editor TNL. Tidak ada klaim hasil uji pengguna dalam laporan ini.

## Kondisi TNL yang Terlihat di Kode

- `frontend/src/pages/admin/AdminLayout.tsx` sudah mengelompokkan navigasi, menyaring menu berdasarkan peran, menyediakan pencarian menu dan drawer mobile, serta memakai tema terang/gelap.
- `frontend/src/pages/admin/ContentManager.tsx` sudah punya tab Semua/Terbit/Draf/Perlu ditinjau, pencarian, pemilihan baris, aksi massal, badge status, thumbnail, aksi per baris, dan tombol muat berikutnya. Tabel saat ini menampilkan judul, status, serta aksi; tidak terlihat kontrol pengurutan kolom.
- Tab Semua/Terbit/Draf menghitung baris yang sudah dimuat; tab Perlu ditinjau menggunakan `total` server ketika aktif. Pemuatan berikutnya meminta 50 baris. API sudah mengembalikan total untuk query aktif, bukan agregat semua status sekaligus. Bedakan cakupan angka ini, termasuk saat pencarian aktif. Bukti: [query dan hitungan daftar](../../frontend/src/pages/admin/ContentManager.tsx#L497), [tab](../../frontend/src/pages/admin/ContentManager.tsx#L665), dan [endpoint daftar](../../backend/routers/content.py#L233).
- `frontend/src/pages/admin/ContentEditor.tsx` sudah berupa editor dua kolom dengan inspector publikasi/media, grup field, tab English/Bahasa Indonesia, bilah aksi sticky, pembedaan simpan/perbarui draf dan terbitkan, serta peringatan perubahan belum disimpan. Autosave yang terlihat menyimpan ke `localStorage` setelah jeda, bukan autosave server. Kode juga memanggil endpoint daftar dan pemulihan revisi.
- Backend sudah memisahkan konten live dari draf server: `admin_document()` mengirim `live_status` dan `has_draft`, sedangkan `editorial_document()` mempertahankan nilai live ketika kandidat disimpan sebagai draf. Badge daftar masih memakai `status`/`published` dari working document. Perjelas informasi live dan draf dengan data yang sudah ada, tanpa menganggap badge itu menunjukkan seluruh keadaan editorial. Bukti: [proyeksi dan penyimpanan editorial](../../backend/lib/publishing.py#L143), [save-as-draft editor](../../frontend/src/pages/admin/ContentEditor.tsx#L691), dan [pemilihan status daftar](../../frontend/src/pages/admin/ContentManager.tsx#L531).
- Endpoint daftar menerima `q`, `status`, `limit`, dan `offset`, termasuk filter draf/terbit/perlu ditinjau; urutan masih ditentukan backend. Filter draf juga mencakup item live yang mempunyai draf, sehingga kelompok Draf dan Terbit dapat beririsan. UI baru mengirim filter status untuk Perlu ditinjau. Sorting yang dipilih pengguna dan filter kategori/tanggal memerlukan perluasan kontrak; pencarian dan filter status dasar sudah tersedia. Bukti: [kontrak query](../../backend/routers/content.py#L233).
- Preview editor tersedia untuk beberapa tipe konten, memakai nilai form saat ini dan pilihan perangkat/bahasa. Implementasi itu tidak dengan sendirinya membuktikan parity dengan semua template halaman publik.
- Pemilih media sudah menyediakan pencarian, filter folder/jenis file, grid, pilihan aset, unggah, inspector desktop dengan metadata/dimensi dan edit alt text. Di layar sempit, panel detail menampilkan nama, alt text, dan ukuran file, tetapi tidak menyediakan edit alt yang sama. Periksa alur perbaikan alt aset pustaka di mobile. Bukti: [inspector desktop](../../frontend/src/components/admin/media/MediaPickerModal.tsx#L595), [detail mobile](../../frontend/src/components/admin/media/MediaPickerModal.tsx#L865), dan [validasi sebelum memasukkan aset](../../frontend/src/components/admin/media/MediaPickerModal.tsx#L202).

Observasi ini hanya membaca source code. Perilaku runtime dan kemudahan penggunaan belum diuji.

## Pola Produk dan Pedoman Resmi

| Sumber | Pola yang didokumentasikan | Arti praktis untuk TNL |
|---|---|---|
| [Payload Admin Panel](https://payloadcms.com/docs/admin/overview) | Admin dapat dikustomisasi; dokumentasi mencakup izin berbasis peran, internasionalisasi, pilihan tema, preview, dan versi. | Pertahankan navigasi/editor yang spesifik pada tugas TNL; jangan menganggap semua fitur konfigurasi Payload perlu ditiru. |
| [Payload Live Preview](https://payloadcms.com/docs/live-preview/overview) | Aplikasi publik dapat dirender di iframe admin; breakpoint perangkat dapat dipilih; pembaruan real-time memerlukan komunikasi preview dengan frontend. | Preview halaman yang akurat dapat bernilai, tetapi memerlukan integrasi frontend dan jalur aman untuk melihat draf; modal preview sekarang sudah ada dan sebaiknya tidak digandakan. |
| [Sanity Structure Builder](https://www.sanity.io/docs/studio/structure-builder-introduction) | Dokumen dapat dikelompokkan menjadi panel yang dapat diciutkan; daftar dokumen mengikuti perubahan; jalur/navigasi dapat tercermin di URL dan riwayat browser. | Hirarki dan lokasi konten sebaiknya mudah dipahami serta bisa dibagikan bila routing TNL mendukungnya. Tidak perlu menyalin panel bertingkat secara literal. |
| [Sanity Presentation Tool](https://www.sanity.io/docs/visual-editing/presentation-tool) | Preview frontend dalam iframe dapat menghubungkan lokasi halaman dengan dokumen dan mendukung click-to-edit; integrasi memerlukan frontend, draft mode, CORS, serta origin tepercaya. | Jadikan preview penuh sebagai opsi teknis setelah kebutuhan dan keamanan integrasinya jelas, bukan sekadar elemen visual. |
| [Directus Collection Page dan Bookmarks](https://directus.com/docs/raw/guides/content/explore.md#bookmarks), [Layouts](https://directus.com/docs/raw/guides/content/layouts.md) | Koleksi mendukung filter, pencarian, layout dan aksi batch; bookmark dapat menyimpan tampilan, kolom, urutan, dan filter. | “Tampilan tersimpan” cocok sebagai kemungkinan lanjutan, tetapi persistence, cakupan pribadi/tim, dan API harus dirancang dahulu. |
| [Directus Content Versioning](https://directus.com/docs/raw/guides/content/content-versioning.md) | Draf dapat dipisahkan dari versi terbit, dibandingkan sebelum publikasi, dan dipreview berdasarkan versi; hak akses ke koleksi sistem versi/revisi harus dikonfigurasi. | Status draf dan terbit perlu dibedakan secara visual dan tetap didukung izin server. Jangan menyimpulkan hak akses hanya dari menu yang terlihat. |
| [Strapi Content Manager](https://docs.strapi.io/cms/features/content-manager) dan [Draft & Publish](https://docs.strapi.io/cms/features/draft-and-publish) | Daftar mendukung pencarian, filter status, pengaturan kolom, sorting dan aksi batch; editor membedakan draf, terbit, dan perubahan yang belum diterbitkan. | Kolom status “dimodifikasi” bisa lebih informatif daripada label draf/terbit saja bila model API TNL memang mengembalikan keadaan tersebut. |
| [Strapi Content History](https://docs.strapi.io/cms/features/content-history) | Riwayat dapat dibandingkan/dipulihkan; fitur ini memerlukan paket Growth atau Enterprise dan retensi berbeda menurut paket. | Contoh vendor bukan bukti bahwa fitur gratis atau tersedia di proyek mana pun. TNL sudah mempunyai integrasi revisi sendiri; pertahankan perilakunya. |
| [Carbon Data Table](https://carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) dan [aksesibilitas tabel](https://carbondesignsystem.com/building-blocks/core/components/data-table/accessibility) | Tabel mendukung pencarian/filter di toolbar, sorting, pilihan batch, pagination, keadaan loading, serta navigasi keyboard dan indikator sorting yang dapat dikenali. | Gunakan pola tabel karena daftar TNL memang tabel konten; pastikan setiap aksi memiliki target, fokus, dan label yang jelas. |
| [Carbon Forms](https://carbondesignsystem.com/building-blocks/core/patterns/forms/forms/) | Form panjang sebaiknya mengelompokkan field secara logis, memakai label nyata dan helper text untuk instruksi penting, validasi yang menjelaskan perbaikan, serta pengungkapan progresif bila relevan. | Pertahankan pengelompokan field TNL; jangan memindahkan instruksi wajib ke tooltip atau mengubah semua form menjadi wizard/accordion. |

## Arah Desain yang Disarankan

### 1. Daftar konten sebagai meja kerja editorial

Pertahankan header dan tabel yang sudah ada. Susun hirarki layar menjadi: judul tipe konten dan satu deskripsi singkat; aksi primer “Tambah”; tab status; toolbar pencarian/filter; lalu tabel yang lebar dan mudah dipindai. Bila filter kategori/tanggal benar-benar tersedia pada endpoint, tampilkan filter tersebut sebagai kontrol eksplisit, chip filter aktif, dan aksi hapus filter. Hindari menambah panel ringkasan dekoratif di atas tabel.

Pertimbangkan kolom: judul dan metadata ringkas, status editorial, perubahan terakhir, lalu aksi. Menampilkan field yang sudah dikirim API merupakan perubahan UI; sorting lintas seluruh hasil memerlukan parameter server, bukan mengurutkan halaman yang sudah dimuat saja. Konfigurasi kolom pribadi/tim memerlukan keputusan persistensi terpisah. Pada mobile, prioritaskan judul/status dan aksi yang mudah disentuh.

Ketika baris dipilih, tampilkan bilah aksi massal yang jelas, jumlah pilihan, dan cara membatalkan pilihan. Gunakan `live_status` bersama `has_draft` untuk membedakan “Belum terbit”, “Terbit”, dan “Terbit, draf tersimpan”. `has_draft` menunjukkan keberadaan draf, bukan bukti perbedaan semantik atau riwayat “belum pernah terbit”. Jangan samakan status publikasi dengan persetujuan editorial.

### 2. Editor sebagai ruang kerja panjang, bukan formulir generik

Pertahankan dua kolom pada layar lebar dan satu kolom pada layar sempit. Kolom utama berisi isi, field bilingual, rich text, dan repeater; inspector berisi status publikasi, media utama, klasifikasi, dan field internal. Pertahankan token warna kertas/hutan dan border halus yang sudah dipakai. Inspector sticky sudah ada; fokuskan penyempurnaan pada prioritas field, label, error inline, serta keterbacaan status.

Ini pilihan kontekstual untuk mempertahankan struktur TNL. [Carbon Forms](https://carbondesignsystem.com/building-blocks/core/patterns/forms/forms/#buttons) justru menyarankan aksi di bawah dedicated-page form dan tidak menganjurkan tombol yang dipatok di atas. Nilai posisi aksi lewat pengujian form panjang dan fokus keyboard sebelum memindahkannya; jangan menyebut satu susunan sebagai aturan universal.

Untuk English/Bahasa Indonesia, tetap simpan kedua nilai saat editor berpindah tab. Pertimbangkan indikator kelengkapan per pasangan field, bukan hanya penanda bahwa ada isi pada bahasa lain secara keseluruhan. Ini usulan penguatan informasi, bukan klaim bahwa kontrol bilingual sekarang hilang. Instruksi yang menentukan format/kelayakan publikasi tetap terlihat dekat field terkait.

Bedakan dengan konsisten tiga keadaan: belum disimpan, draf lokal pulih, dan draf server yang siap/menunggu diterbitkan. Label autosave lokal TNL saat ini sudah menyebut bahwa penyimpanan lokal; jangan menggantinya dengan teks “tersimpan” yang dapat ditafsirkan sebagai sinkronisasi server. Gunakan tombol aksi yang menyebut dampaknya (“Simpan draf”, “Terbitkan”, “Batalkan terbit”) dan konfirmasi untuk aksi yang mengubah konten live.

### 3. Preview dan media sebagai alur pendukung

Pertahankan preview perangkat/bahasa yang sudah tersedia dan jelaskan bahwa preview editor saat ini merupakan render konten yang dipilih, bukan jaminan seluruh tampilan frontend. Bila nantinya halaman publik harus terlihat persis di editor, riset integrasi preview draft terlebih dahulu: Payload dan Sanity mensyaratkan koordinasi iframe/frontend, sementara Sanity juga mendokumentasikan CORS, draft mode, dan origin tepercaya. Ini perlu dukungan backend/frontend dan threat review, bukan sekadar perubahan styling.

Pertahankan pemilih media dan metadata yang sudah tersedia. Prioritaskan jalur mobile untuk memperbaiki alt text aset pustaka, karena konfirmasi pemilihan menolak gambar tanpa alt sementara edit alt hanya ada pada inspector desktop. [Directus Manage Files](https://directus.com/docs/raw/guides/files/manage.md) menjadi pembanding konteks preview/metadata; tidak perlu mengganti pustaka.

## Prioritas dan Ketergantungan

1. **P1: Selaraskan badge, filter, dan hitungan daftar.** Pakai keadaan live/draf yang sudah dikirim server; nyatakan apakah angka menghitung baris dimuat atau seluruh hasil query. Jangan menganggap total antarstatus selalu dapat dijumlahkan.
2. **P1: Perjelas status penyimpanan dan publikasi.** Bedakan belum disimpan, tersimpan lokal, draf server tersimpan, serta versi live. Pertahankan pemisahan simpan draf dan terbitkan yang sudah ada.
3. **P1: Perkuat informasi bilingual dan error field.** Tunjukkan kelengkapan pasangan EN/ID tanpa menghapus isi ketika bahasa berpindah atau melonggarkan validasi publikasi.
4. **P2: Uji kesesuaian preview.** Jelaskan batas preview konten sekarang; preview rute publik yang autentik memerlukan integrasi frontend dan akses draf yang aman.
5. **P2: Sempurnakan toolbar dan produktivitas tabel.** Filter status dasar sudah didukung API. Sorting pilihan pengguna dan filter lanjutan memerlukan perluasan server; kolom dari field existing tidak otomatis memerlukannya.
6. **P2: Samakan kemampuan penting pemilih media di mobile.** Pastikan editor dapat memperbaiki alt aset pustaka dan menyelesaikan pemilihan tanpa beralih perangkat. Validasi runtime sebelum menentukan perbaikan.

Tampilan tersimpan menjadi fase terpisah setelah alur dasar tervalidasi; cakupan pribadi/tim, URL yang bisa dibagikan, dan penyimpanan browser adalah keputusan produk yang berbeda.

Untuk seluruh perubahan, pertahankan kontrol akses per role dan field, label keyboard/screen reader, fokus yang terlihat, empty/loading/error state, serta token tema terang/gelap. Batas role di frontend bukan pengganti otorisasi backend.

## Batas Aksesibilitas dan Rencana Validasi

- Bilah sticky tidak boleh sepenuhnya menutupi kontrol yang mendapat fokus keyboard: [WCAG 2.2 SC 2.4.11, AA](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html).
- Target pointer minimum AA adalah 24 x 24 CSS px atau memenuhi pengecualian yang ditentukan, termasuk aturan jarak; 44 x 44 adalah ambang Enhanced, bukan syarat AA umum: [SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum).
- Reorder dengan drag perlu alternatif klik/tap tanpa drag, selain dukungan keyboard: [SC 2.5.7, AA](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).
- Pesan hasil simpan, pencarian, atau error yang muncul tanpa perpindahan fokus perlu dapat dikenali teknologi bantu; hindari pengumuman autosave berlebihan: [SC 4.1.3, AA](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).

Skenario berikut adalah rencana, **belum dijalankan**: simpan draf News yang sudah terbit tanpa mengubah versi live; pindah EN/ID tanpa kehilangan isi; perbaiki alt aset pustaka lalu pilih di mobile; pulihkan revisi dan tangani validasi; cocokkan preview dengan versi/bahasa yang akan diterbitkan. Untuk daftar, gunakan lebih dari 50 item agar cakupan tab, total, dan muat berikutnya dapat diuji. Catat keberhasilan tugas, waktu, kesalahan, dan pemulihan, pada mobile/desktop, light/dark, serta keyboard/screen reader. Jangan mengklaim peningkatan terukur sebelum ada hasil.

## Batas Bukti

Sumber vendor menggambarkan fitur produk mereka; beberapa bergantung pada versi, konfigurasi, izin, frontend terkait, atau paket berbayar. Secara khusus, riwayat Strapi berbayar menurut dokumentasi; integrasi versi Directus membutuhkan izin untuk koleksi sistem; preview iframe memerlukan dukungan frontend dan konfigurasi origin. Rute Directus lama yang dicoba pada `docs.directus.io/user-guide/...` mengembalikan 404, sehingga tidak dipakai; rujukan Directus dalam laporan ini memakai indeks dan rute dokumentasi resmi Directus saat ini (`directus.com/docs/raw/...`). Tidak ada data analytics, observasi sesi editor, atau usability testing yang dikumpulkan.

## Sumber Resmi

Diakses 2026-11-30. Klaim vendor di atas ditautkan langsung pada dokumentasi milik vendor; pedoman tabel/form berasal dari Carbon Design System IBM.

- Payload: [Admin Panel](https://payloadcms.com/docs/admin/overview), [Live Preview](https://payloadcms.com/docs/live-preview/overview).
- Sanity: [Structure Builder introduction](https://www.sanity.io/docs/studio/structure-builder-introduction), [Presentation Tool](https://www.sanity.io/docs/visual-editing/presentation-tool).
- Directus: [Collection Page dan Bookmarks](https://directus.com/docs/raw/guides/content/explore.md), [Layouts](https://directus.com/docs/raw/guides/content/layouts.md), [Content Versioning](https://directus.com/docs/raw/guides/content/content-versioning.md), [Manage Files](https://directus.com/docs/raw/guides/files/manage.md).
- Strapi: [Content Manager](https://docs.strapi.io/cms/features/content-manager), [Draft & Publish](https://docs.strapi.io/cms/features/draft-and-publish), [Content History](https://docs.strapi.io/cms/features/content-history).
- IBM Carbon: [Data Table guidelines](https://carbondesignsystem.com/building-blocks/core/components/data-table/guidelines), [Data Table accessibility](https://carbondesignsystem.com/building-blocks/core/components/data-table/accessibility), [Forms pattern](https://carbondesignsystem.com/building-blocks/core/patterns/forms/forms/).
- W3C WAI: [Focus Not Obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html), [Target Size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum), [Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [Status Messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).

## Lanjutan: Kejelasan Status Editor (2026-11-30)

Tambahan ini membandingkan enam halaman dokumentasi resmi yang dibaca pada 2026-11-30. Konteks TNL hanya berasal dari laporan di atas; tidak dilakukan inspeksi kode baru. Perilaku vendor merupakan bukti pembanding, bukan bukti bahwa TNL mendukung alur atau jaminan penyimpanan yang sama.

| Bukti primer | Perilaku yang didokumentasikan |
|---|---|
| Payload: [B1 Versions](https://payloadcms.com/docs/versions/overview), [B2 Drafts](https://payloadcms.com/docs/versions/drafts), [B3 Autosave](https://payloadcms.com/docs/versions/autosave) | Versions bersifat opt-in dan menyimpan riwayat dalam koleksi database terpisah. Dengan Drafts, UI membedakan Draft, Published, dan Changed: sudah terbit dengan draf lebih baru. Autosave memerlukan Versions dan Drafts; perubahan disimpan sebagai draf server tanpa memperbarui publikasi, disertai indikator waktu simpan terakhir. Payload memperbarui satu versi autosave berulang kali, bukan membuat revisi baru untuk setiap autosave. |
| Sanity: [B4 Drafts and versions](https://www.sanity.io/docs/content-lake/drafts) | Dengan drafts aktif, mengedit dokumen terbit membuat satu dokumen `drafts.*` pada dataset; edit berikut memperbarui draf itu. Publish menyalin isinya ke dokumen tanpa prefiks. Dokumen published tetap utuh sampai publikasi berikutnya. `_updatedAt` juga berubah karena penulisan lain, sehingga tidak selalu menunjukkan waktu publikasi. |
| Strapi: [B5 Draft & Publish](https://docs.strapi.io/cms/features/draft-and-publish) | Fitur diaktifkan per tipe konten. Dokumentasi mendefinisikan Draft sebagai belum pernah terbit, Published sebagai tanpa perubahan draf tersimpan yang menunggu, dan Modified sebagai perubahan draf yang sudah disimpan tetapi belum diterbitkan. Tab Draft dapat diedit, Published hanya baca. Save menyimpan draf; sesudah Publish, isi kedua tab seharusnya sama. |
| Carbon: [B6 Notification guidelines](https://carbondesignsystem.com/building-blocks/core/components/notification/guidelines) | Success mengonfirmasi tindakan selesai; error perlu menjelaskan langkah pemulihan. Inline tidak hilang otomatis. Toast persisten secara baku, tetapi dapat dikonfigurasi menghilang otomatis. Notifikasi perlu singkat dan digunakan hemat karena mengganggu pekerjaan. |

Rekomendasi berikut adalah inferensi desain untuk TNL, bukan laporan fitur yang sudah diterapkan:

1. **[Usulan; bukti B1-B5] Pisahkan kondisi form dan publikasi.** Form dapat belum disimpan walaupun dokumen masih live atau mempunyai draf server sebelumnya. Label "Terbit" tidak menjawab apakah ketikan terakhir tersimpan. Tampilkan kondisi yang dapat bersamaan, misalnya "Versi live tetap aktif; perubahan editor belum tersimpan ke server", hanya ketika keadaan tersebut diketahui.
2. **[Usulan; bukti B1/B3/B4 dan observasi laporan sebelumnya] Namai pemulihan browser secara eksplisit.** Untuk `localStorage`, gunakan "Salinan pemulihan hanya di browser ini". Ini bukan autosave server seperti Payload. Setelah pemulihan, gunakan "Salinan dipulihkan ke form; belum disimpan ke server". Keberhasilan menulis salinan browser tidak boleh mengubah indikator draf server atau menjanjikan pemulihan lintas perangkat.
3. **[Usulan; bukti B2-B5] Kaitkan status tersimpan dengan isi yang diakui server.** Tampilkan "Draf tersimpan di server" setelah respons keberhasilan untuk isi tersebut; pengetikan berikutnya kembali menandai perubahan belum tersimpan. Pisahkan waktu pemulihan browser, simpan server, dan publikasi. Jangan menamai waktu perubahan generik sebagai "Terakhir terbit"; B4 menjelaskan mengapa keduanya berbeda.
4. **[Usulan; bukti B3/B5/B6] Nyatakan dampak aksi dan hasilnya.** Bedakan "Simpan draf" dan "Terbitkan". Pesan seperti "Draf tersimpan; versi live belum diperbarui" atau "Publikasi berhasil" harus mengikuti keberhasilan operasi terkait. Saat penyimpanan gagal, tampilkan pesan inline dekat aksi beserta "Coba lagi". Status rutin dapat berupa teks tetap agar setiap penyimpanan tidak memicu toast.

Batas: enam halaman dapat dibaca tanpa hambatan akses. Tidak ada usability testing, pengujian runtime editor, implementasi, atau deploy dalam pekerjaan lanjutan ini. Rekonsiliasi observasi lama dan implementasi P1 sebelumnya ditangani terpisah.
