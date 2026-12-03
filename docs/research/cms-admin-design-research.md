# Riset Desain Admin CMS untuk TNL Studio

**Tanggal:** 2026-11-30

**Cakupan:** Riset UX dan desain antarmuka admin CMS. Bukan audit usability, evaluasi pengguna, atau proposal migrasi platform.

**Metode:** Dokumentasi resmi Payload, Sanity, Directus, Strapi, Carbon Design System, dan W3C; pemeriksaan terbatas pada komponen admin dan kontrak editorial backend TNL.

**Basis kode:** Working tree lokal pada 2026-11-30, dengan HEAD `cac12a3` saat pemeriksaan lanjutan; pekerjaan paralel kemudian membawa HEAD ke `42c422e`. Perubahan editor putaran ini masih di working tree. Observasi daftar direkonsiliasi setelah implementasi P1; bagian status editor diperbarui pada putaran berikutnya. Temuan lokal ini tidak menyatakan bahwa perubahan sudah berjalan di produksi.

## Ringkasan

Pola yang paling berguna bagi TNL bukan menambah dashboard berisi kartu statistik, melainkan membuat pekerjaan editorial lebih mudah dipindai: daftar konten yang konsisten, status publikasi yang tidak ambigu, kontrol pencarian dan filter yang terarah, serta editor panjang yang membantu tanpa menggantikan konten dengan dekorasi. TNL sudah memiliki dasar yang cukup lengkap: navigasi berbasis peran, daftar dengan tab status dan aksi massal, editor dua kolom, draf lokal, pemulihan revisi, preview, dan pemilih media. Rekomendasi di bawah berfokus pada kejelasan dan konsistensi di atas fondasi itu.

Dokumentasi produk menjelaskan kapabilitas platform masing-masing, bukan bukti bahwa desain tertentu telah diuji dengan editor TNL. Tidak ada klaim hasil uji pengguna dalam laporan ini.

## Kondisi TNL yang Terlihat di Kode

- `frontend/src/pages/admin/AdminLayout.tsx` sudah mengelompokkan navigasi, menyaring menu berdasarkan peran, menyediakan pencarian menu dan drawer mobile, serta memakai tema terang/gelap.
- `frontend/src/pages/admin/ContentManager.tsx` sudah punya tab Semua/Terbit/Draf/Perlu ditinjau, pencarian, pemilihan baris, aksi massal, badge status, thumbnail, aksi per baris, dan tombol muat berikutnya. Tabel saat ini menampilkan judul, status, serta aksi; tidak terlihat kontrol pengurutan kolom.
- Daftar sekarang meminta pencarian dan seluruh filter status ke server, memakai halaman 50 baris dan cache infinite terpisah per resource/pencarian/status. Hanya tab aktif menampilkan total server untuk query tersebut. Bila total tidak tersedia, UI menyebut jumlah item dimuat tanpa menganggapnya jumlah keseluruhan; total terakhir yang diketahui dipertahankan bila halaman berikutnya tidak mengirimkannya. Bukti: [implementasi daftar](../../frontend/src/pages/admin/ContentManager.tsx) dan [endpoint daftar](../../backend/routers/content.py#L233).
- `frontend/src/pages/admin/ContentEditor.tsx` sudah berupa editor dua kolom dengan inspector publikasi/media, grup field, tab English/Bahasa Indonesia, bilah aksi sticky, pembedaan simpan/perbarui draf dan terbitkan, serta peringatan perubahan belum disimpan. Autosave yang terlihat menyimpan ke `localStorage` setelah jeda, bukan autosave server. Kode juga memanggil endpoint daftar dan pemulihan revisi.
- Backend memisahkan konten live dari draf server: `admin_document()` mengirim `live_status` dan `has_draft`, sedangkan `editorial_document()` mempertahankan nilai live ketika kandidat disimpan sebagai draf. Daftar dan editor kini mengutamakan `live_status` untuk badge publikasi; daftar menambahkan badge draf tersimpan pada item live dengan `has_draft`. Nilai form belum tersimpan tidak mengubah badge versi publik. Bukti: [proyeksi dan penyimpanan editorial](../../backend/lib/publishing.py#L143), [editor](../../frontend/src/pages/admin/ContentEditor.tsx), dan [daftar](../../frontend/src/pages/admin/ContentManager.tsx).
- Endpoint daftar menerima `q`, `status`, `limit`, dan `offset`, termasuk filter draf/terbit/perlu ditinjau; urutan masih ditentukan backend. Filter draf juga mencakup item live yang mempunyai draf, sehingga kelompok Draf dan Terbit dapat beririsan. UI kini mengirim semua filter status dasar. Sorting yang dipilih pengguna dan filter kategori/tanggal masih memerlukan perluasan kontrak. Bukti: [kontrak query](../../backend/routers/content.py#L233).
- Preview editor tersedia untuk beberapa tipe konten, memakai nilai form saat ini dan pilihan perangkat/bahasa. Implementasi itu tidak dengan sendirinya membuktikan parity dengan semua template halaman publik.
- Pemilih media sudah menyediakan pencarian, filter folder/jenis file, grid, pilihan aset, unggah, inspector desktop dengan metadata/dimensi dan edit alt text. Di layar sempit, panel detail menampilkan nama, alt text, dan ukuran file, tetapi tidak menyediakan edit alt yang sama. Periksa alur perbaikan alt aset pustaka di mobile. Bukti: [inspector desktop](../../frontend/src/components/admin/media/MediaPickerModal.tsx#L595), [detail mobile](../../frontend/src/components/admin/media/MediaPickerModal.tsx#L865), dan [validasi sebelum memasukkan aset](../../frontend/src/components/admin/media/MediaPickerModal.tsx#L202).

Observasi awal berasal dari source code. P1 daftar selanjutnya diverifikasi dengan tes unit dan browser fixture otomatis. Ini tidak setara dengan pengujian pengguna atau bukti persistence pada backend produksi.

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

Rencana pengujian pengguna masih mencakup simpan draf tanpa mengubah live, perpindahan EN/ID, perbaikan alt media mobile, pemulihan revisi, dan pencocokan preview dengan halaman publik. Daftar lebih dari 50 item, filter/total, error/retry, pemilihan baris, dan status publikasi telah dicakup oleh tes otomatis dengan API fixture. Regresi unit juga memeriksa perpindahan EN/ID dan pemulihan revisi. Pengujian pengguna nyata, pembaca layar, persistence backend nyata, alur alt mobile, serta parity preview belum dilakukan. Jangan menyamakan hasil otomatis dengan peningkatan usability yang terukur.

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

Batas bagian riset ini: enam halaman dapat dibaca tanpa hambatan akses; penulisan bagian perbandingan tidak mencakup implementasi, pengujian runtime, atau deploy. Penerapan lokal setelah riset dicatat terpisah di bawah.

## Penerapan Lokal: Status Editor

Keputusan desain mempertahankan struktur editor, token tema, kontrak API, dan pemisahan simpan/terbit. Status disusun sebagai informasi singkat di bawah bilah aksi, agar keterangan lengkap dapat dibaca di mobile tanpa mempertinggi bilah sticky untuk setiap pesan baru.

- Badge publikasi mengikuti respons server; item baru disebut belum disimpan sampai benar-benar dibuat. Label aksi pembuatan atau penyimpanan menyebut penerbitan bila nilai form akan menerbitkan item.
- Status form membedakan isi yang sudah diakui server dari perubahan belum tersimpan. Simpan draf tidak menyatakan bahwa versi publik telah berubah. Publikasi dan pembatalan terbit baru dikonfirmasi sesudah operasi terkait berhasil.
- Salinan browser tetap menggunakan jeda lima detik tanpa request autosave server. Indikator hanya tampil bila snapshot salinan cocok dengan form saat ini; edit berikutnya membuat indikator itu tidak berlaku. Pemulihan salinan menulis ulang isi terpilih ke storage sebelum menandainya tersimpan, termasuk ketika salinan lama sudah digantikan edit baru. Kegagalan penyimpanan browser tidak ditampilkan sebagai keberhasilan, dan keterangannya tersedia di mobile.
- Respons simpan tidak menimpa field yang diedit selama request berjalan. Snapshot tersimpan mengikuti isi yang diakui server; field lebih baru tetap dirty dan tidak boleh dianggap siap diterbitkan.
- Kegagalan server atau validasi ditampilkan persisten bersama langkah coba lagi. Bilah sticky menyediakan akses langsung ke detail error yang mungkin berada di luar layar; tombol menggulir panel ke area terlihat tanpa memindahkan fokus secara paksa. Percobaan ulang mempertahankan jenis operasi; jika ketikan baru membuat form dirty, editor harus menyimpannya dahulu sebelum mengulang penerbitan versi tersimpan.
- Hasil simpan menggunakan region `role="status"` yang tetap mounted, `aria-atomic="true"`, serta `aria-busy` selama request. Salinan browser rutin merupakan teks pasif; tidak ada pengumuman timer berulang atau pemindahan fokus pada respons simpan. Dasar: [W3C Status Messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) dan [teknik ARIA22](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22), dibaca ulang 2026-11-30.

### Verifikasi Lokal

- Regresi terarah: 62/62 tes pada empat file lulus, termasuk 16 tes status editor. Dua tes tambahan sempat gagal untuk mereproduksi klaim pemulihan yang tidak cocok dengan storage sebelum perbaikan diterapkan. Pemeriksaan terisolasi daftar dan editor sesudah review juga lulus 45/45.
- Browser Chromium: 20/20 skenario daftar/editor lulus pada EN/ID, desktop/mobile, serta light/dark. Skenario editor memeriksa local-only recovery, indikator stale, error/retry, ketikan selama save, serta publish/unpublish. Axe pada area yang diubah tidak melaporkan pelanggaran; ini bukan audit aksesibilitas seluruh CMS.
- Overflow horizontal terukur 0 px pada lebar 390 dan 1024 CSS px, termasuk saat error tampil. Posisi panel error diperiksa berada di bawah bilah sticky. Screenshot desktop dan mobile diperiksa ulang oleh reviewer terpisah; dua temuan review dinyatakan tertutup.
- Suite frontend final lulus 726/726 tes dalam 59 file melalui `npm test -- --maxWorkers=2`. Build produksi, TypeScript, lint, dan whitespace juga lulus. Putaran sebelumnya tanpa batas worker yang bersamaan dengan browser mencapai timeout 5000 ms pada satu tes pagination; tes itu kemudian lulus saat diisolasi dan pada suite final tanpa mengubah assertion atau menaikkan timeout.
- `npm audit --audit-level=high` selesai dengan exit 0 dan melaporkan empat temuan moderate transitif pada rantai `glob`/`minimatch`/Workbox/PWA. Dependensi tidak diubah dalam pekerjaan desain ini.

Tes browser memakai API fixture, bukan persistence backend produksi. Pengujian pengguna dan pembaca layar nyata belum dilakukan. Pada tahap implementasi lokal ini, perubahan editor belum di-commit atau di-deploy; hasil rilis berikutnya dicatat di bawah.

## Penutupan Lokal: Dashboard dan Kontrol Warna (2026-11-30)

Dashboard mempertahankan metrik dan tujuan navigasi, dengan maksimal tiga kontrol pada bilah aksi: Buat, Aksi cepat, dan Koleksi. Menu Buat mengelompokkan pembuatan konten; Aksi cepat menampung tindakan sekunder. Keduanya tetap disaring menurut peran. Pengelompokan ini mengurangi kepadatan bilah tanpa menambah struktur halaman baru. Tautan situs publik tetap tersedia pada header global.

Warna pendukung menggunakan swatch berukuran seragam dan input nilai berbentuk kapsul. Pola kotak transparansi pada swatch membantu membedakan warna ber-alpha dari warna solid; nilai teks tetap dapat dibaca dan diedit. Perubahan RGB melalui pemilih warna mempertahankan alpha pada RGBA dan hex transparan. Pembungkusan label/nilai mengatasi overflow mobile tanpa menyembunyikan kontrol.

Verifikasi penutupan:

- Suite browser lengkap lulus 62 skenario dan melewati dua skenario navigasi khusus mobile pada profil desktop. Termasuk 16/16 skenario Dashboard/tema serta 20/20 skenario daftar/editor, pada EN/ID dan kombinasi desktop/mobile serta terang/gelap.
- Skenario Dashboard memeriksa jumlah kontrol, tujuan tautan, perpindahan fokus dengan panah, Escape, Tab, klik luar, serta batas popup. Skenario tema memeriksa swatch, kapsul nilai, alpha, dan payload simpan/publish. Overflow horizontal terukur 0 px pada lebar 390 dan 1024 CSS px.
- Sembilan screenshot Dashboard, menu terbuka, dan warna pendukung diperiksa langsung, mencakup kedua tema serta desktop/mobile. Tidak ditemukan kontrol terpotong atau menu keluar layar pada gambar tersebut. Axe pada area yang diuji tidak melaporkan pelanggaran; ini bukan sertifikasi aksesibilitas seluruh CMS.
- Review source terpisah tidak menemukan regresi material baru dalam diff Dashboard, kontrol warna, string terkait, dan tesnya. Review ini tidak mencakup audit otorisasi backend menyeluruh.
- Regresi unit pada source saat penutupan lulus 53/53 tes dalam empat file: Dashboard dan warna 19/19, status editor dan integrasi CMS 34/34. Percobaan ulang seluruh suite unit dihentikan sebelum laporan akhir tersedia, sehingga tidak dihitung sebagai hasil lulus baru. Angka 726/726 di bagian sebelumnya tetap merupakan hasil putaran sebelumnya. Konfigurasi runner proyek tidak diubah.
- Build produksi yang mencakup TypeScript, lint, dan pemeriksaan whitespace lulus pada source saat penutupan.

Seluruh skenario browser menggunakan API fixture. Hasil tersebut memverifikasi perilaku frontend dan payload, bukan persistence backend produksi atau pengujian pengguna nyata. Pada penutupan lokal di atas, perubahan Dashboard, tema, dan status editor masih di working tree dan belum di-commit atau di-deploy.

## Verifikasi Pra-Rilis (2026-11-30)

Verifikasi rilis menggunakan source yang sama dengan build produksi dan dua perbaikan sinkronisasi tes. Hasil suite awal dan pengujian ulang dicatat terpisah:

- Suite unit lengkap: 61 file, 744 tes lulus dan satu timeout pada tes pagination tiga halaman berisi 125 baris. Tes tersebut menunggu ID baris yang belum ada, sehingga query gagal berulang kali membentuk diagnostik DOM besar. Penantian dipindahkan ke region jumlah yang sudah terpasang, lalu keberadaan baris tetap diperiksa. Seluruh 29 tes dalam file tersebut lulus pada pengujian ulang tanpa mengubah timeout. Sebanyak 716 tes di file lain sudah lulus pada suite lengkap. Ini merupakan cakupan 745 tes melalui suite dan pengujian ulang, bukan klaim satu eksekusi bersih 745/745 setelah perbaikan.
- Suite browser lengkap: 61 lulus, dua dilewati sesuai profil, dan satu gagal pada Tab menu Dashboard mobile gelap berbahasa Indonesia. Tes kini memastikan item pertama sudah menerima fokus setelah ArrowDown sebelum menekan Tab. Delapan skenario Dashboard lulus pada pengujian ulang EN/ID di keempat profil; 54 skenario lain sudah lulus pada suite lengkap. Tidak ada assertion perilaku yang dihapus atau timeout yang dinaikkan.
- Port 5200 sedang dipakai proses lain. Verifikasi browser rilis memakai port 5202 melalui konfigurasi sementara di luar repo; konfigurasi port proyek tidak diubah.
- Build produksi, TypeScript, lint, serta pemeriksaan whitespace lulus. Sesudah build, perubahan tambahan terbatas pada sinkronisasi dua tes dan catatan ini; source aplikasi tidak berubah.
- Audit dependensi tidak melaporkan temuan high/critical, dengan empat temuan moderate transitif pada rantai build PWA yang sudah ada. Tidak dilakukan perubahan dependensi paksa atau perubahan lockfile.
- Health check pra-rilis lulus pada CT 102, CT 103, CT 116, dan CT 117. Backend produksi telah dikonfirmasi menyediakan `live_status`, `has_draft`, dan `save_as_draft`. Rilis memakai jalur frontend saja tanpa migrasi atau penggantian source backend.
- Fingerprint SHA256 disiapkan untuk 20 file penting, meliputi HTML, service worker, manifest, entry/CSS, dependency chunks awal, serta chunk Dashboard, editor, daftar konten, dan tema. Kesamaan dengan hasil deploy harus dikonfirmasi setelah pengiriman.

## Hasil Deploy Produksi (2026-11-30)

- Commit aplikasi: `fd303158f28fcb7e6d43eaa94763fb3403a1432f` pada branch `feat/cms-editor-studio-polish-20261130`. Deploy dijalankan dari worktree terpisah `E:\Temp\kilo\tnl-cms-release-20261130`, menggunakan salinan artifact terverifikasi.
- Perintah deploy: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\deploy\deploy.ps1 -Execute -SkipFrontendBuild -SkipBackendDeploy`. Build tidak diulang saat pengiriman agar artifact yang diuji tetap dipakai. Source backend dan environment produksi tidak diubah; konfigurasi Nginx melewati validasi sebelum reload.
- Deploy selesai sekitar 15:06 UTC. Health check sesudah deploy dan pemeriksaan ulang sekitar 15:12 UTC lulus pada keempat node. Endpoint health melalui domain publik melaporkan status `ok`, database `connected`, serta rate limiter `connected`.
- SHA256 ke-20 file penting yang diunduh dari domain publik cocok dengan artifact lokal. Hash HTML terpasang pada CT 103 juga cocok: `0887e398337635f85330510b3e19cd2d03d6aa8597d5d02bebf421b6190f8795`. Entry: `index-CQeoOMU9.js`; CSS: `index-C2kzEC8m.css`.
- Smoke test browser produksi lulus 2/2 untuk desktop dan mobile, memeriksa profil anggota, penutupan dialog, filter, serta perilaku tema. Pemeriksaan ini memakai situs dan API publik nyata; tidak melakukan mutasi konten CMS produksi.
- Backup database pra-deploy berukuran 796,91 KB tersimpan di `backups/db/tnl-backup-20261130-220607.archive`. Salinan di workspace dan worktree deploy cocok secara SHA256: `3d83c2aaf529fe8080ca288fde57f8cf543432efab471c406742218a7356f160`.
- Snapshot rollback: CT 103 `/opt/tnl/.deploy-rollback/20261130-220604` dan CT 102 `/etc/nginx/.deploy-rollback/20261130-220604`. Worktree rilis dipertahankan untuk penelusuran artifact.

Batas verifikasi tetap berlaku: alur tulis CMS diuji dengan API fixture, bukan dengan mengubah konten produksi. Pengujian pengguna dan pembaca layar nyata belum dilakukan. Bukti pengujian ulang untuk dua perbaikan sinkronisasi tes dicatat pada bagian pra-rilis; tidak diklaim sebagai satu rerun suite lengkap yang bersih.

## Audit Konsistensi CMS (2026-12-01)

Rilis berikutnya menyatukan kontrol yang sudah ada, tanpa mengubah backend, dependensi, kontrak payload, maupun kebijakan izin. Header mengikuti pola judul kiri dan maksimal tiga aksi utama; tindakan sekunder memakai menu bersama. Target interaksi GSM adalah 44 x 44 CSS px, dengan fokus keyboard, status pending, pemisah tindakan destruktif, dan konfirmasi yang dapat dicoba ulang. Angka tersebut merupakan standar produk, bukan klaim bahwa WCAG AA selalu mewajibkan 44 px.

Empat area utama:

- Dashboard: Create, Quick Actions, dan Collections memakai header serta menu bersama, dengan jarak KPI yang dipertahankan.
- Tema: field warna inti dan pendukung memakai pola swatch/kapsul nilai seragam; border mempunyai checkerboard dan opacity 0-100%. Alpha, input parsial, dan teks invalid tidak diganti diam-diam. Header memuat Reset, Save draft outline, dan Publish primary.
- Registrations: tiga kontrol header, ekspor Excel/CSV di menu Export, maintenance di More, status Live/Pause terpisah, KPI selebar kontainer, serta QR dan satu overflow per baris/kartu. Tindakan mutasi tetap mengikuti feature/role gates yang ada.
- Komponen bersama: menu, switch/select, konfirmasi, media picker/crop, dan repeater memakai target serta pola keyboard yang konsisten. String baru terdaftar dalam kamus EN/ID.

### Tabel Hasil Audit CMS

| Halaman/komponen | Temuan dan penanganan |
| --- | --- |
| Dashboard dan panduan pengelola | Shortcut dikonsolidasikan tanpa menghilangkan tujuan; panduan dan metrik yang sudah sesuai dipertahankan. |
| Colours & theme | Kontrol warna reusable, opacity border, reset terkonfirmasi, write lock, dan perlindungan edit saat respons save/publish lama selesai. |
| Registrations | Header, KPI, ekspor, Live/Pause, menu desktop/mobile, konfirmasi reject/withdraw/anonymize/delete/retention; URL dan payload tetap. |
| Daftar konten | Edit dan overflow, bulk delete terkonfirmasi, ekspor CSV native untuk seluruh resource, serta target tab/checkbox/thumbnail 44 px; pagination/cache/rollback tetap. |
| Editor konten | Preview, Save primary, dan More; Cancel/status publish berada di menu, sedangkan status save/error/retry dan browser recovery tetap terlihat. |
| Page builder dan revisions | Preview anchor native, block Settings dan overflow, restore revision terkonfirmasi; URL preview dan payload block dipertahankan. |
| Collections | Publish/unpublish/delete dikonsolidasikan dengan konfirmasi dan error retry; kebijakan izin existing tidak diubah. |
| Reusable blocks | Pola contextual dan konfirmasi yang sudah sesuai dipertahankan; mewarisi perbaikan kontrol bersama. |
| Users | Role tetap inline; division/invitation/account actions dalam overflow. Dialog memilih Cancel terlebih dahulu. |
| API keys | Revoke/purge berada di overflow terkonfirmasi; status memakai select bersama. |
| Media library | Copy link dan Delete dalam overflow, dengan konfirmasi delete. |
| Lab photos/consent | Clear photo dipindahkan ke overflow terkonfirmasi; izin dan endpoint tetap. |
| Inbox | Ukuran kontrol diseragamkan; Archive yang reversibel tidak diberi konfirmasi tambahan. |
| Settings | Retention menggunakan number input; pengeditan nilai dan media mewarisi kontrol bersama. |
| Account, security, privacy jobs, activity log | Bagian yang sudah sesuai dipertahankan; tidak direkonstruksi hanya untuk menambah perubahan. |
| Sidebar, topbar, login, invite, recovery, outbox, divisions | Target navigasi, toggle password/tema, disclosure, dan pilihan divisi diperbesar; label baru dilokalkan. |
| Inline/gallery media dan picker | Replace/upload tetap terlihat, aksi tambahan di overflow; gallery removal dikonfirmasi, metadata dan urutan terjaga. |
| Crop dialog | Memakai Dialog bersama dengan judul/instruksi, containment/restoration fokus, dan nested Escape; kalkulasi canvas tetap. |
| Repeaters, form fields, JSON, tags | Header keyboard-safe, dua reorder controls dan overflow, remove terkonfirmasi, boolean switch, serta struktur list/tag yang valid. |

Audit pra-rilis menemukan dan menutup tiga regresi konkret:

1. Ekspor CSV sempat hilang dari resource non-Publications ketika aksi dikonsolidasikan. Anchor ekspor dikembalikan dan dua tes memeriksa URL serta ketiadaan atribut `download` tambahan.
2. Konfirmasi menyimpan callback dari render lama sehingga penyelesaian upload di kartu lain dapat tertimpa ketika penghapusan dikonfirmasi. Menu kini mencari aksi terkini berdasarkan ID dan memblokir konfirmasi jika aksi hilang, disabled, busy, atau menu disabled. Tes memeriksa URL upload terbaru tetap tersimpan.
3. Input RGB opaque yang baru dapat diedit ditolak validator kontras backend yang menerima hex. Request preview/save/publish menormalisasi RGB/RGBA opaque menjadi hex, sambil mempertahankan string border dan authored alpha. Tes juga memastikan respons lama tidak menimpa edit RGB baru. Fungsi kontras backend yang sebenarnya dijalankan secara terisolasi dan palet hasil normalisasi lulus sembilan pemeriksaan.

Verifikasi pada source aplikasi final:

- Satu eksekusi suite frontend lengkap lulus **859/859 tes**, tanpa skipped/pending/failure: `npm.cmd test -- --maxWorkers=2 --reporter=default --reporter=json --outputFile=test-results/cms-ui-release-vitest.json`. Ini hasil satu putaran bersih, bukan penjumlahan pengujian terarah.
- Satu eksekusi browser lengkap lulus **70 skenario**, dua skenario navigasi mobile dilewati pada profil desktop, tanpa failure maupun flaky. Keempat profil desktop/mobile dan terang/gelap mencakup EN/ID, keyboard, axe, ekspor/filter, QR, konfirmasi, draft/publish, recovery, error/retry, serta geometri target kontrol. Konfigurasi sementara memakai port 5203 tanpa mengubah konfigurasi proyek atau menghentikan proses lain.
- `npm.cmd run lint`, `npm.cmd run typecheck`, build produksi, dan pemeriksaan whitespace lulus. Backend, deployment scripts, `package.json`, dan lockfile tidak berubah.
- Delapan screenshot fixture diperiksa langsung: Dashboard/menu, warna pendukung, Registrations/menu, daftar konten mobile, dan kondisi error editor; meliputi EN/ID, terang/gelap, dan desktop/mobile. Pemeriksaan ini bukan review visual setiap halaman CMS.
- Audit dependensi tidak menemukan high/critical; empat moderate transitif existing pada rantai build PWA tetap dicatat tanpa upgrade paksa.

Batas audit: suite mutasi CMS memakai fixture, bukan mutasi data produksi. Kebijakan izin/route existing, format tanggal/copy lama, serta beberapa perbaikan upload/secret-copy yang tidak diperkenalkan diff ini tidak diperluas menjadi proyek baru. Warna inti translucent tetap tunduk pada penolakan validator backend; nilai mentah dan alpha tidak diratakan diam-diam. Bukti deployment dicatat terpisah setelah selesai.

## Hasil Deploy Produksi (2026-12-01)

- Commit aplikasi terpasang: `f864a29184550c0980df6fbe36e8accdb6586778` (`feat(admin): Unify CMS actions and accessible controls`). Working tree bersih ketika artifact dicatat dan deploy dimulai. Build yang diuji dikirim tanpa rebuild dari commit/source lain.
- Deploy melalui SSH/Tailscale ke CT 103 `100.65.129.8` memakai `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\deploy\deploy.ps1 -Execute -SkipFrontendBuild -SkipBackendDeploy`. Konfigurasi Nginx divalidasi dan di-reload pada CT 103 serta edge CT 102; source backend, venv, database schema, dan environment produksi tidak diganti.
- Deploy dan pemeriksaan lingkungan berhasil; health terkonfirmasi pada `2026-12-01T05:26:50Z`. Keempat node lulus health check. Domain publik melaporkan `status=ok`, `database=connected`, dan `rate_limiter=connected`.
- Semua **50/50 file artifact penting** yang diunduh dari domain publik cocok SHA256 dengan artifact lokal: HTML, manifest, service worker, seluruh JavaScript dan CSS terpilih. Tidak ada mismatch. Hash `index.html` pada CT 103: `33665fb90c96553e9426cd5f6131451d41e416075f335c9f46b279c1259c3812`.
- Smoke browser produksi situs publik lulus **2/2** pada desktop dan mobile, memeriksa profil anggota, filter, modal, dan pergantian tema. Pemeriksaan login CMS pada kedua profil juga lulus: redirect pengguna anonim, toggle password, target kontrol minimal 44 px, overflow 0 px, dan tanpa page error JavaScript. Dua screenshot login produksi diperiksa. Tidak ada mutasi konten CMS produksi dalam verifikasi ini.
- Backup database pra-deploy: `backups/db/tnl-backup-20261201-122603.archive`, ukuran 952,18 KB; SHA256 `f3a2b96961a6d8439acc2dfc67e5e41680a7c64ce17b67d33dda1cd656106113`.
- Snapshot rollback tersedia pada CT 103 `/opt/tnl/.deploy-rollback/20261201-122602` dan CT 102 `/etc/nginx/.deploy-rollback/20261201-122602`. Skrip juga memverifikasi checksum environment tetap identik dengan snapshot pra-deploy.

Hasil produksi ini melengkapi, bukan menggantikan, 859 tes unit dan 70 skenario browser fixture pada kandidat rilis. Audit tidak diklaim sebagai sertifikasi aksesibilitas atau pengujian semua alur tulis terhadap database produksi.

## Perapian Density CMS (2026-12-01)

Perbaikan lanjutan mengurangi padding dan kontrol kontekstual yang memakan ruang. Canvas memakai 16 px di mobile/tablet dan 24 px mulai breakpoint desktop 1024 px; kartu dan jarak antarseksi utama memakai 16 px. Ukuran tombol/input workspace dipisahkan dari CTA situs publik melalui CSS khusus admin. Target interaksi 44 px tetap dipertahankan.

Menu per baris/kartu memakai ikon overflow dengan nama aksesibel kontekstual lengkap pada daftar konten, Collections, Users, API Keys, Media Library, Lab photos, dan repeater. Menu header tetap berlabel. Tabel konten mempunyai region scroll horizontal yang dapat difokuskan dengan keyboard, sehingga aksi tidak bertumpuk pada layar kecil. Header menggunakan flex-wrap berdasarkan ruang yang tersedia. Offset sticky editor dan Page Builder mengikuti padding canvas baru pada semua breakpoint.

Pengujian browser menemukan dua detail yang kemudian diperbaiki: border wrapper mengurangi area picker warna menjadi 42 px, dan judul panjang membuat toolbar editor mencapai 491 px pada viewport 320 px. Border dipindahkan ke swatch visual sehingga picker serta swatch berukuran 44 px. Judul toolbar dibatasi dua baris, dengan nilai lengkap tetap tersedia di field editor; tombol kembali pada mobile memakai ikon dan nama aksesibel lengkap.

Pengukuran kandidat lokal dengan API fixture:

| Elemen | Sebelum | Sesudah |
| --- | --- | --- |
| Padding canvas desktop | 32 px | 24 px |
| Padding kartu | 24 px | 16 px |
| Baris konten tanpa metadata | 68,5 px | 52,5 px |
| Lebar overflow baris konten | 291 px | 44 px |
| Tinggi header Dashboard pada viewport 1200 px | sekitar 117 px | 57,19 px |
| Toolbar editor dengan judul panjang pada viewport 320 px | 491 px | 215 px |

Diagnostic kandidat juga mengukur toolbar editor 159 px pada viewport 768 px. Overflow dokumen dan main canvas terukur 0 px pada ketujuh pengukuran Dashboard, tema, daftar konten, dan editor. Hasil geometri tersimpan di `E:\Temp\kilo\tnl-cms-density-compact-diagnostic.json`; screenshot memakai prefix `cms-density-compact-` pada direktori yang sama.

Verifikasi browser pada artifact density final:

- Satu eksekusi lengkap lulus **78 skenario**, dengan dua skenario navigasi mobile dilewati pada profil desktop, tanpa failure maupun flaky. Run ini mencakup delapan skenario Page Builder baru serta bounds density, keyboard, axe, dan perilaku existing pada keempat profil desktop/mobile terang/gelap dan EN/ID. Konfigurasi sementara memakai port 5204, output `frontend/test-results/cms-density`, dan laporan `E:\Temp\kilo\tnl-cms-density-results.json`.
- RED proof awal terhadap artifact lama gagal pada padding canvas 32 px versus batas 24 px. Pada kandidat awal, assertion juga menemukan picker 42 px dan baris mobile 104,5 px akibat aksi bertumpuk. Setelah perbaikan, assertion yang sama lulus; batas ukuran maupun pemeriksaan perilaku tidak dihapus.
- Bounds baru memeriksa canvas 16/24 px sesuai breakpoint 1024 px, kartu 16 px, baris tanpa metadata maksimal 60 px, overflow maksimal 48 px, dan picker/swatch tepat 44 px. Toolbar diuji pada lebar 320, 768, 1024, dan 1200 px; judul panjang diuji pada 320, 768, dan 1200 px.
- Sembilan screenshot kandidat akhir diperiksa langsung, mencakup panel warna, Page Builder, error editor, daftar konten mobile, Dashboard gelap, serta judul editor panjang pada 320/768 px. Ini bukan review visual setiap halaman CMS.
- Build produksi termasuk TypeScript serta lint lulus. Peringatan Vite mengenai native config loader dan inlineDynamicImports yang sudah ada tetap terlihat; tidak diatasi melalui perubahan konfigurasi di luar scope.
- Satu suite frontend penuh pada source final lulus **860/860 tes**, tanpa failure atau pending/skip, melalui `npm.cmd test -- --maxWorkers=1 --reporter=dot --reporter=json --outputFile=test-results/cms-density-vitest.json`. Angka ini berasal dari satu laporan lengkap, bukan penjumlahan focused runs. Lima belas timeout pada run kelompok terdahulu tidak muncul kembali pada run penuh ini; tidak ada timeout dinaikkan atau assertion dihapus.
- Review integrasi akhir secara read-only tidak menemukan regresi material pada diff produksi. Pemeriksaan akhir `git diff --check` juga lulus; Git hanya memberi pemberitahuan normalisasi CRLF.

Pengujian mutasi tetap memakai API fixture. Saat verifikasi density selesai, patch belum di-commit atau di-deploy; bukti produksi pada bagian sebelumnya adalah rilis `f864a29`. Bukti rilis lanjutan dicatat terpisah di bawah.

## Polish Menyeluruh CMS (2026-12-01)

Polish lanjutan mempertahankan ukuran dan perilaku density di atas, kemudian merapikan hierarki teks, garis pembatas, serta alignment. Heading halaman memakai ukuran 24 px dan semibold; heading seksi, helper text, angka metrik, dan timestamp memakai treatment yang konsisten. Background field dan secondary controls mengikuti token kartu, dengan border lebih tenang melalui selector yang terbatas pada workspace admin.

Sidebar mereservasi border kiri pada item aktif maupun tidak aktif agar ikon tidak bergeser saat navigasi. Shell memakai tinggi viewport dinamis, judul topbar dapat truncate, dan shadow tambahan pada topbar dihapus. Kartu metrik Dashboard sejajar, angka menggunakan tabular numerals, serta activity/system rows dapat membungkus pada ruang sempit. Tabel konten mempertahankan scroll keyboard dan aksi tanpa wrap, dengan heading serta kolom aksi dirapikan.

Inbox membungkus subject dan URL panjang tanpa overflow, dengan status badge dan body text konsisten. Kolom jumlah Calls pada API Keys rata kanan; status Registrations desktop mengikuti treatment pill mobile. Form password mengelompokkan label dengan input masing-masing dan mempertahankan jarak 4 px. Payload, handler, role gates, pending guards, konfirmasi, ekspor, serta alur draft/publish tidak diubah.

Bukti pemeriksaan sebelum gate rilis:

- Focused suite shell, Dashboard, dan komponen CMS lulus **43/43** pada `frontend/test-results/cms-polish-vitest.json`.
- Diagnostic geometri kandidat pada tujuh pengukuran mempertahankan overflow luar/main 0 px, canvas 16/24 px, kartu 16 px, kontrol 44 px, baris konten 52,5 px, dan toolbar editor 215 px pada lebar 320 px. Posisi ikon sidebar dan keseragaman tinggi kartu juga diperiksa.
- Diagnostic API Keys dan Account lulus **8/8 pemeriksaan** pada lebar 1440/390 px dan tema terang/gelap, termasuk alignment angka, nilai Calls yang utuh, serta jarak label-input 4 px. Fixture menolak request selain GET; tidak ada perubahan backend produksi.
- Delapan screenshot core/operasional diperiksa langsung. Cakupan ini bukan review visual setiap halaman CMS.
- Review source akhir tidak menemukan regresi aplikasi material. Review menemukan scope dan urutan selector navigasi mobile pada tes baru yang perlu diperbaiki: tes menargetkan drawer yang sedang digunakan dan membukanya kembali sebelum memeriksa link aktif. Assertion alignment dan aksesibilitas tetap dipertahankan.

Gate rilis polish:

- Satu suite frontend penuh pada source kandidat lulus **860/860**, tanpa failure atau pending, melalui `npm.cmd test -- --maxWorkers=1 --reporter=dot --reporter=json --outputFile=test-results/cms-polish-release-vitest.json`. Tiga kegagalan pada focused run sebelumnya tidak muncul pada run penuh ini; timeout dan assertion unit tidak diubah.
- Run browser polish awal mencatat **82 passed, 4 failed, 2 skipped**. Keempat kegagalan berada pada tes Dashboard mobile yang memakai selector navigasi ganda. Setelah scope dan urutan drawer diperbaiki, tes Dashboard diulang pada keempat profil dan kedua bahasa: **8/8 passed**, tanpa failure, skip, atau flaky. Ini adalah focused rerun, bukan klaim satu full run 88 tes baru. Laporan awal dan retest disimpan terpisah pada `E:\Temp\kilo\tnl-cms-polish-results.json` dan `E:\Temp\kilo\tnl-cms-polish-release-browser-results.json`.
- Lint, build produksi termasuk TypeScript, serta pemeriksaan patch staged lulus. Artifact hasil build ini dipertahankan untuk deployment tanpa rebuild. Warning Vite native config loader existing tetap dicatat; konfigurasi tidak diubah untuk menyembunyikannya.
- Preflight Tailscale memastikan keempat node sehat; API app/edge melaporkan database dan rate limiter terhubung. Pemeriksaan log backend sepuluh menit terakhir tidak menemukan error. Preflight tidak menggantikan pemeriksaan pascadeploy.

## Hasil Deploy Density dan Polish (2026-12-01)

- Commit aplikasi terpasang: `5cf567afed908a0e90e8bc034c6603190c11b6f6` (`fix(admin): Align and polish compact CMS layouts`). Working tree bersih sebelum artifact dicatat dan deployment dimulai.
- Build teruji dikirim ke CT 103 tanpa rebuild dan tanpa deployment source backend. Konfigurasi Nginx CT 103/CT 102 divalidasi sebelum reload. Venv, schema, dan environment produksi tidak diganti; checksum environment tetap identik dengan snapshot pra-deploy.
- Deployment memakai `E:\Temp\kilo\tnl-cms-polish-deploy.ps1 -ExpectedCommit 5cf567afed908a0e90e8bc034c6603190c11b6f6 -Execute`. Wrapper memeriksa commit dan working tree, lalu menjalankan skrip deployment repository dengan `-SkipFrontendBuild -SkipBackendDeploy`. Hanya dua perintah pruning snapshot lama yang dikecualikan; seluruh snapshot rollback existing dipertahankan. Skrip repository tidak diedit.
- Backup database pra-deploy berhasil: `backups/db/tnl-backup-20261201-205928.archive`, sekitar 952,8 KB, SHA256 `7554f10ec4b3d94055bbe1012509f99cad68e586faafc1abcf1bf51aa41c4222`.
- Snapshot rollback rilis ini tersedia pada CT 103 `/opt/tnl/.deploy-rollback/20261201-205927` dan CT 102 `/etc/nginx/.deploy-rollback/20261201-205927`.
- Keempat node lulus health check pascadeploy. API publik terkonfirmasi pada `2026-12-01T14:00:18Z` dengan `status=ok`, `database=connected`, dan `rate_limiter=connected`. Pemeriksaan log backend lima menit terakhir tidak menemukan error.
- Semua **50/50 file artifact penting** dari `https://labtnl.site/` cocok SHA256 dengan manifest kandidat `E:\Temp\kilo\tnl-cms-polish-5cf567a.manifest.json`, tanpa mismatch. SHA256 `index.html` CT 103: `edead49909f2582c94873ca60921ddac6a0d37f44e3e614dce1a61433750eac8`.
- Smoke browser produksi situs publik lulus **2/2** pada desktop/mobile, memeriksa profil anggota, filter, modal, focus restoration, dan tema. Pemeriksaan login CMS lulus pada dua profil: redirect pengguna anonim, toggle password, target kontrol minimal 44 px, overflow 0 px, serta tanpa page error JavaScript. Kedua screenshot login produksi diperiksa langsung.

Verifikasi produksi ini tidak melakukan mutasi konten CMS dan tidak menggantikan pengujian izin atau seluruh alur tulis terhadap database live. Commit aplikasi dibuat lokal; tidak ada operasi Git push pada rilis ini.

## Popup Event Otomatis (2026-12-01)

Popup secara default mengikuti event published yang paling baru dibuat, dengan fallback tanggal acara bila timestamp pembuatan tidak valid. Pemilihan satu lintasan tidak mengubah array cache API, tidak memprioritaskan Open House, dan tidak menganggap edit pada event lama sebagai event baru. Timestamp CMS tanpa zona waktu diperlakukan sebagai UTC. Judul, deskripsi, dan tautan memakai event yang sama serta mengikuti locale EN/ID; CTA mengikuti status pendaftaran. Saat data event belum tersedia atau tidak ada event published, mode otomatis tidak menampilkan teks pengumuman lama.

Status dismissed dibedakan per versi pengaturan dan ID event. Event baru dapat muncul lagi tanpa kenaikan versi pengumuman; refresh data saat halaman terbuka memperbarui popup dan status shell. CMS menyediakan mode `latest_event` dan `manual`, mempertahankan teks manual ketika pengguna berganti mode. Model backend memvalidasi kedua mode dan memakai `latest_event` bila field source belum ada pada dokumen lama.

Bukti verifikasi kandidat:

- Focused frontend lulus **44/44** dalam satu run pada `frontend/test-results/latest-event-popup-vitest.json`, mencakup pemilihan event, locale, URL, status pendaftaran, dismissal, pergantian data, callback shell, serta mode manual.
- Focused backend `tests/test_announcement_cta.py` lulus **17/17** melalui fixture database terisolasi, termasuk persistensi kedua mode pada endpoint admin/public dan penolakan URL berbahaya. Ruff, mypy model, dan Bandit scoped juga lulus pada cakupan masing-masing; suite backend penuh dan Mongo live tidak dijalankan.
- Browser lulus **8/8**, tanpa failure/skip/flaky, pada desktop/mobile, terang/gelap, serta EN/ID. Cakupannya meliputi popup modal/card, konten dan CTA event terbaru, per-event dismissal, event baru tanpa bump versi, geometri viewport, serta axe A/AA. Laporan: `E:\Temp\kilo\tnl-latest-event-popup-results.json`; dua screenshot kandidat diperiksa langsung.
- Lint, TypeScript/build produksi, dan `git diff --check` lulus. Run penuh 860 tes pada rilis polish sebelumnya bukan klaim full suite baru untuk perubahan popup ini.
- Preflight deployment memastikan empat node sehat, log backend sepuluh menit terakhir tanpa error, serta source model produksi cocok dengan baseline repository setelah normalisasi CRLF/LF. Konfigurasi service backend juga identik SHA256 dengan repository.

Verifikasi akhir sebelum rilis:

- Review menemukan CTA daftar tunggu masih dianggap tertutup ketika kuota penuh. Empat regresi EN/ID pada mode otomatis/manual mereproduksi masalah sebelum perbaikan. Popup kini memakai hasil `getRegistrationState` bersama: daftar tunggu terbuka memakai `Join Waitlist` / `Daftar Tunggu`, sedangkan penutupan eksplisit atau daftar tunggu nonaktif tetap netral. Label manual eksplisit tetap diprioritaskan.
- Uji build lokal dengan metadata produksi yang dibaca saja menemukan bahwa mengikuti CTA belum menutup popup. Link native sekarang memanggil dismissal existing sebelum navigasi, dengan kunci manual/per-event yang sesuai. Dua regresi unit dan assertion browser memeriksa penutupan serta persistensinya.
- Satu run focused final lulus **72/72** pada lima file frontend, termasuk popup, locale, CMS settings, registration dialog, dan event detail. Laporan: `frontend/test-results/latest-event-popup-release-vitest.json`. Focused backend diulang dan lulus **17/17**. Ini bukan klaim full suite baru.
- Browser kandidat final lulus **8/8**, tanpa failure/skip/flaky, termasuk CTA waitlist EN/ID, pergantian event, navigasi, dan dismissal. Screenshot waitlist desktop-light EN dan mobile-dark ID diperiksa langsung.
- Build lokal memakai metadata publik produksi aktual lulus pada **empat profil** desktop/mobile, terang/gelap, EN/ID. Event terpilih saat pemeriksaan adalah `TNL PKM PROJECT 2027` (`220e74de-15f7-45f6-ad1b-8859bfc90a29`) dengan tujuan `/activity/events/item`; setiap profil memeriksa konten detail, viewport fit, dismissal, dan nol page error JavaScript. Tidak ada mutasi data produksi; ini verifikasi kandidat lokal, bukan bukti deployment.
- Review source ulang menutup temuan P2 dan tidak menemukan regresi material pada patch CTA. Lint serta TypeScript/build produksi final lulus. Warning Vite native loader dan deprecation `inlineDynamicImports` existing tidak disembunyikan.

### Hasil Deploy Popup Event (2026-12-01)

- Aplikasi terpasang dari commit **`7e395d0c9dffeaef9202c8770cb82a01aa23e246`** (`fix(announcement): Preserve waitlist CTA and dismiss on navigation`), termasuk fitur otomatis pada commit `6747eb3`. Build teruji dipakai tanpa rebuild saat deployment. Commit ini belum dipush ke Git remote.
- Deployment nyata selesai melalui wrapper scoped: frontend serta backend `models/core.py` saja. Default `latest_event` dan mode `manual` berhasil diimpor/divalidasi memakai venv produksi; dependency dan migrasi schema tidak dijalankan. Hash environment sebelum/sesudah cocok, dan hash service backend tetap sama dengan baseline.
- Backup database baru selesai sebelum perubahan: `backups/db/tnl-backup-20261201-225834.archive` (**947,91 KB**), SHA256 `44a9beb2ad69f6f3760992a249258b8808c8140b45a3b3791d521e9330c8cc46`.
- Snapshot rollback baru: CT 103 `/opt/tnl/.deploy-rollback/20261201-225815` dan CT 102 `/etc/nginx/.deploy-rollback/20261201-225815`. Snapshot rilis sebelumnya tetap ada; wrapper tidak memangkas snapshot lama.
- Verifikasi HTTP publik pada `https://labtnl.site/` mencocokkan **50/50 file kritis** (HTML, JS, CSS, webmanifest), tanpa mismatch, terhadap `E:\Temp\kilo\tnl-event-popup-7e395d0.manifest.json`. Hash `index.html` terpasang: `0c398c3ed98a62695b74fa8c5c0128d2a4351511d20cffe2cfb54e37ed6a3d65`. Model backend terpasang cocok dengan kandidat: `2fe55aee8ee6f9502ef64ee5599dabd633999e490e394080b569adb43a607b86`.
- Browser produksi lulus pada **empat profil** desktop-light EN, desktop-dark ID, mobile-light ID, dan mobile-dark EN. Popup memilih `TNL PKM PROJECT 2027`, navigasi ke `/activity/events/item` memuat judul detail yang benar, dismissal tersimpan dan popup tertutup, viewport fit, serta nol page error JavaScript. Ini menggunakan data publik aktual tanpa fixture API atau mutasi data CMS. Screenshot produksi desktop-light EN dan mobile-light ID diperiksa langsung.
- Smoke login CMS produksi lulus **2/2** profil desktop/mobile: redirect halaman terproteksi, toggle password/theme, target kontrol 44 px, overflow horizontal 0 px, dan nol page error JavaScript. Tidak ada autentikasi atau perubahan konten live.
- Health audit pascadeploy **2026-12-01 22:59:21 WIB** menyatakan empat node sehat. Pemeriksaan app **2026-12-01T16:00:24Z** mengonfirmasi backend/Nginx/Redis aktif, API `ok`, database/rate limiter connected, dan tidak ada log error backend lima menit terakhir. Nginx edge valid dan health proxy juga sehat.
- Batas verifikasi: focused suites dan alur browser di atas; bukan full suite baru, audit semua halaman, atau verifikasi screen-reader native. Mode waitlist diverifikasi pada kandidat/fixture, karena event produksi yang aktif saat pemeriksaan berstatus upcoming. Tidak ada pendaftaran produksi dikirim.
- Modern Web Guidance `accessibility`: label waitlist menggunakan nama tindakan EN/ID yang sama dengan UI event; link native dan nama aksesibel diuji melalui role/link text, mengikuti aturan "Avoid inconsistent link text".
