# Kebijakan Privasi

**EvoBeat** · Dikelola oleh Evolution Digital Studio
Tanggal berlaku: 12 November 2026 · Versi 1.0
Website: https://evobeat.evolution-official-id.workers.dev · Email: evolution.studio.id@gmail.com

## 1. Pendahuluan

Selamat datang di EvoBeat.

EvoBeat adalah aplikasi pencatatan digital (digital notepad) yang memungkinkan pengguna membuat, menyimpan, mengatur, menampilkan, dan berbagi catatan, termasuk lirik lagu, melalui berbagai perangkat.

EvoBeat dikembangkan dan dikelola oleh Evolution Digital Studio yang beroperasi dari Indonesia.

Kami menghargai privasi pengguna dan berkomitmen menjaga informasi pribadi serta konten yang disimpan melalui aplikasi ini. Kebijakan ini menjelaskan informasi apa yang kami proses, untuk apa, di mana disimpan, dan apa hak pengguna atas datanya.

## 2. Informasi yang Kami Proses

### A. Informasi akun

Jika pengguna masuk dengan Google, kami menerima dari layanan autentikasi Google:

- Alamat email Google.
- Nama tampilan.
- Foto profil.
- Identitas akun yang diperlukan untuk autentikasi.

EvoBeat tidak pernah menerima atau menyimpan kata sandi Google.

### B. Informasi profil

Pengguna yang masuk dapat memiliki profil yang berisi:

- Username.
- Nama tampilan dan foto profil dari akun Google.
- Bio yang ditulis sendiri, maksimal 300 karakter.

Username, nama tampilan, foto profil, dan bio dapat dilihat oleh teman pengguna, serta oleh pengguna lain yang mencari username tersebut secara persis. Tidak ada daftar pengguna yang bisa dijelajahi.

Alamat email tidak pernah ditampilkan kepada pengguna lain.

### C. Library dan catatan

Informasi yang disimpan pengguna dapat mencakup:

- Judul catatan.
- Nama artis atau informasi pendukung.
- Isi catatan (misalnya lirik).
- Kategori.
- Label section, anotasi, warna, dan pengaturan catatan (misalnya kecepatan dan ukuran teks).

Catatan merupakan milik pengguna. Evolution Digital Studio tidak mengklaim kepemilikan atas konten yang dimasukkan pengguna.

### D. Pertemanan dan berbagi

Saat menggunakan fitur Friends, sistem memproses:

- Username dan informasi profil.
- Permintaan pertemanan dan status pertemanan.
- Catatan atau kategori yang dikirim dan diterima (judul, artis, isi, nada dasar, dan warna). Anotasi tidak ikut dikirim.

### E. Keamanan dan moderasi

Untuk mencegah penyalahgunaan, sistem memproses:

- Daftar pengguna yang diblokir oleh pengguna.
- Laporan yang dikirim pengguna: username pelapor dan terlapor, alasan, keterangan yang ditulis pelapor, serta cuplikan isi kiriman yang dilaporkan sebagai bukti.
- Catatan waktu aktivitas (permintaan pertemanan, pengiriman, dan laporan) untuk menerapkan batas harian.
- Status pembekuan (suspend) akun, beserta jangka waktu dan alasannya.

### F. Permintaan bantuan

Jika pengguna menghubungi kami melalui tombol Hubungi dukungan, email yang dikirim otomatis menyertakan versi aplikasi, jenis perangkat dan browser, serta username (bila ada). Pengguna dapat melihat dan mengubah isi email sebelum mengirimnya.

## 3. Penggunaan sebagai Tamu dan dengan Login Google

EvoBeat dapat digunakan **tanpa login** sebagai tamu. Sebagai tamu, pengguna dapat membuat, menyimpan, mengatur, dan menampilkan catatan, mencari lirik melalui LRCLIB, serta membuat backup. Semua data tamu **hanya tersimpan di perangkat tersebut**.

Login Google diperlukan untuk:

- Menyimpan Library ke akun dan menyinkronkannya ke cloud melalui Supabase.
- Mengakses Library yang sama dari perangkat lain.
- Menggunakan fitur Friends (berteman, mengirim, dan menerima catatan).

Saat tamu login untuk pertama kalinya di sebuah perangkat, catatan tamu di perangkat itu digabungkan ke akunnya satu kali.

## 4. Penyimpanan Data

### A. Penyimpanan lokal

Data berikut disimpan di perangkat pengguna agar aplikasi dapat dipakai secara offline: Library, kategori, daftar lagu terbaru, antrean, preferensi tampilan dan bahasa, serta sesi login (bagi pengguna yang masuk).

### B. Penyimpanan cloud

Bagi pengguna yang login, Library, profil, dan data yang diperlukan disimpan serta disinkronkan melalui Supabase. Project Supabase EvoBeat berada di region **Tokyo, Jepang**. Di tingkat database, setiap akun hanya dapat mengakses datanya sendiri.

Sinkronisasi membutuhkan koneksi internet. Data lokal yang belum tersinkron dapat hilang apabila data browser atau aplikasi dihapus, perangkat rusak, atau penyimpanan lokal dibersihkan. Data tamu tidak tersinkron sama sekali.

## 5. Backup, Restore, dan Ekspor

EvoBeat menyediakan:

- **Backup**: satu file berformat **.evolyric** yang berisi seluruh catatan dan kategori.
- **Restore**: memulihkan file .evolyric tanpa menimpa catatan yang sudah ada.
- **Ekspor .txt**: seluruh catatan dalam satu file teks.

File yang telah diekspor berada sepenuhnya di bawah kendali pengguna. Pengguna bertanggung jawab menjaga keamanan dan lokasi penyimpanan file tersebut.

## 6. Privasi Catatan dan Fitur Friends

Catatan pengguna bersifat pribadi. Pengguna lain tidak dapat melihatnya kecuali pengguna sendiri mengirimkannya. EvoBeat tidak menyediakan ruang publik atau feed publik.

Sebagai pengelola layanan, Evolution Digital Studio secara teknis memiliki akses ke database. Kami tidak membuka konten pengguna kecuali diperlukan untuk dukungan yang diminta pengguna, keamanan layanan, atau menindaklanjuti laporan penyalahgunaan.

Fitur Friends bekerja sebagai berikut:

1. Pengguna mengirim permintaan pertemanan.
2. Penerima harus menyetujuinya.
3. Setelah terhubung, pengguna dapat mengirim catatan atau kategori kepada teman tertentu.

Pengiriman adalah penyalinan, bukan pemindahan. Catatan asli tetap di Library pengirim, dan penerima memutuskan sendiri apakah menyimpan salinannya. Kiriman yang belum disimpan penerima akan terhapus jika pertemanan diakhiri, salah satu pihak memblokir, atau salah satu akun dihapus. Salinan yang sudah disimpan penerima tetap menjadi bagian dari Library penerima.

Pengguna dapat **memblokir** pengguna lain. Pihak yang diblokir tidak lagi dapat menemukan, mengirim permintaan, atau mengirim catatan kepada pengguna tersebut, dan tidak diberi tahu. Pengguna juga dapat **melaporkan** pengguna atau kiriman yang melanggar ketentuan.

## 7. Tujuan Penggunaan Informasi

Informasi yang diproses digunakan untuk:

- Menyediakan dan mengoperasikan layanan EvoBeat.
- Mengelola autentikasi dan akun pengguna.
- Menyimpan serta menyinkronkan Library.
- Menyediakan fitur Friends dan berbagi catatan.
- Menyediakan backup, restore, dan ekspor.
- Mencegah penyalahgunaan: batas harian, pemblokiran, laporan, dan pembekuan akun.
- Menjaga keamanan dan kestabilan aplikasi.
- Menangani pertanyaan serta permintaan bantuan.
- Memenuhi kewajiban hukum yang berlaku.

## 8. Layanan Pihak Ketiga

EvoBeat menggunakan layanan eksternal berikut:

- **Google**: autentikasi akun (Google Sign-In), pemuatan font (Google Fonts), dan halaman Google Search yang dibuka bila lirik tidak ditemukan di LRCLIB atau bila pengguna memilihnya.
- **Supabase**: database, autentikasi, profil, Library, fitur Friends, keamanan, dan sinkronisasi cloud.
- **Cloudflare**: hosting dan infrastruktur web EvoBeat.
- **LRCLIB**: pencarian lirik. Teks pencarian dikirim langsung dari perangkat pengguna ke LRCLIB.

Setiap penyedia memiliki kebijakan privasi dan ketentuan penggunaannya sendiri, dan dapat mencatat informasi teknis seperti alamat IP dan waktu akses sesuai kebijakan mereka.

## 9. Iklan dan Monetisasi

Pada peluncuran versi 1.0, EvoBeat disediakan secara gratis dan tidak menampilkan iklan.

Evolution Digital Studio tidak menjual data pribadi pengguna kepada pihak mana pun.

Jika di kemudian hari EvoBeat menambahkan iklan, analitik, atau model monetisasi yang berdampak pada pemrosesan data, kebijakan ini akan diperbarui dan pengguna akan diberi tahu.

## 10. Analitik dan Informasi Teknis

EvoBeat tidak menggunakan layanan analitik, pelacak iklan, atau layanan pelaporan error pihak ketiga.

Penyedia infrastruktur (Cloudflare dan Supabase) dapat mencatat informasi teknis seperti alamat IP, waktu akses, dan jenis permintaan untuk keperluan operasional dan keamanan, sesuai kebijakan mereka.

Bagian ini akan diperbarui apabila kami menerapkan analitik atau pelaporan error.

## 11. Penyimpanan dan Penghapusan Data

Data akun dan Library disimpan selama akun masih aktif.

Pengguna dapat **menghapus akunnya sendiri** melalui **Pengaturan Akun → Hapus akun**. Sebelum dihapus, aplikasi menampilkan peringatan dan pengguna harus mengetik kata konfirmasi. Penghapusan dapat juga diminta melalui evolution.studio.id@gmail.com.

Saat akun dihapus, yang dihapus secara permanen dan seketika adalah:

- Akun login.
- Seluruh catatan dan kategori di cloud.
- Profil, username, dan bio.
- Daftar teman, permintaan pertemanan, kiriman yang belum diterima, daftar blokir, catatan aktivitas, dan status pembekuan.
- Salinan Library di perangkat tempat penghapusan dilakukan.

Laporan yang pernah dibuat oleh atau tentang akun tersebut tetap disimpan untuk keperluan moderasi, tetapi username dan cuplikan konten akun yang dihapus dihilangkan dari laporan tersebut.

Tidak ada masa pemulihan: akun dan data yang telah dihapus tidak dapat dikembalikan oleh pengguna maupun oleh Evolution Digital Studio. Salinan cadangan sistem milik penyedia infrastruktur (jika ada) terhapus sesuai siklus penyimpanan penyedia.

Yang tidak ikut terhapus:

- Salinan catatan yang sebelumnya telah dikirim dan disimpan oleh penerima.
- File backup atau ekspor yang disimpan sendiri oleh pengguna.
- Data di perangkat lain yang belum membuka aplikasi sejak penghapusan; data ini tetap ada sampai pengguna keluar atau membersihkan data aplikasi di perangkat tersebut.

Data tamu hanya ada di perangkat dan dapat dihapus dengan membersihkan data aplikasi atau browser.

## 12. Keamanan Informasi

Kami menerapkan langkah keamanan yang sesuai dengan kemampuan dan infrastruktur layanan, antara lain:

- Login melalui Google; EvoBeat tidak menyimpan kata sandi.
- Koneksi terenkripsi (HTTPS).
- Pembatasan akses di tingkat database sehingga setiap akun hanya dapat mengakses datanya sendiri.
- Alamat email tidak pernah ditampilkan kepada pengguna lain.
- Batas harian, pemblokiran, laporan, dan pembekuan akun untuk mencegah penyalahgunaan.

Meskipun demikian, tidak ada sistem penyimpanan atau transmisi data melalui internet yang dapat dijamin sepenuhnya bebas risiko. Pengguna bertanggung jawab menjaga keamanan akun Google dan perangkat masing-masing.

## 13. Privasi Anak

EvoBeat dapat digunakan oleh berbagai kelompok usia. Login dengan Google mengikuti ketentuan usia minimum akun Google di negara pengguna. Anak di bawah usia tersebut sebaiknya menggunakan EvoBeat dengan persetujuan dan pengawasan orang tua atau wali, dengan memperhatikan peraturan perlindungan data anak yang berlaku.

## 14. Hak Pengguna

Pengguna dapat:

- Mengakses, mengubah, dan menghapus catatan miliknya.
- Mengubah username dan bio.
- Membuat backup, memulihkan, dan mengekspor data.
- Mengakhiri pertemanan, memblokir, dan membuka blokir pengguna lain.
- Melaporkan penyalahgunaan.
- Menghapus akun beserta datanya secara mandiri.
- Menghubungi pengelola untuk pertanyaan atau permintaan terkait privasi.

## 15. Perubahan Kebijakan Privasi

Evolution Digital Studio dapat memperbarui Kebijakan Privasi ini apabila terdapat perubahan fitur, teknologi, layanan pihak ketiga, atau ketentuan hukum. Pengguna akan diberi tahu melalui aplikasi atau sarana komunikasi yang sesuai, dan tanggal berlaku serta versi dokumen akan diperbarui.

## 16. Kontak

Untuk pertanyaan, bantuan, keluhan, atau permintaan terkait privasi dan data pribadi:

Evolution Digital Studio
Website: https://evobeat.evolution-official-id.workers.dev
Email: evolution.studio.id@gmail.com
Negara: Indonesia
