# EvoBeat – Arsitektur ("Evo shell")

EvoBeat memakai **seluruh UI/UX EvoLyric**, sama seperti EvoBeat: Beranda/library, setlist & antrian, kategori, teman, akun + sync cloud, backup, preferensi, bahasa EN/ID, tur, dan halaman legal. Yang diganti hanya dua bagian, yaitu **song mode** dan **editor**:

- **Song mode (layar Play):** strip chip section EvoLyric tetap ada. Di bawahnya bukan lirik yang bergulir, melainkan panggung drummer: judul section, lampu ketukan, partitur drum, kotak birama (dengan kotak bayangan), mode Notes, dan metronom (pre-count, klik 1/4 atau 1/8). Gelembung Speed diganti gelembung BPM dan tombol play.
- **Editor:** header, artis, kategori, nada, dan baris tempo (BPM, Tap, Find) sama dengan EvoLyric. Di bawahnya ada dua mode, dan mode terakhir diingat di perangkat (`evobeat.edmode`):
  - **Notes:** tabel satu baris per section: nama, jumlah bar (angka dengan − / +, tidak bisa salah ketik), catatan bebas (`section.note`, tampil di tampilan Notes layar Play), dan partitur mini bar 1 bila section sudah punya groove (ketuk untuk membuka mode Partitur). Section tanpa pola tidak punya partitur, jadi song mode menampilkan kotaknya saja.
  - **Pattern:** chip pola, kotak bar tepat di atas grid not, opsi per kotak (fill, nama, warna, kedip, isyarat), pembagian ketukan 1/8 / triplet / 1/16, dan salin bar (sebelumnya / ke berikutnya / ke semua bar).
  - **Partitur:** 8 bar sekaligus dalam not balok (2 per baris di HP, 4 di layar lebar); ketuk garis atau spasi di bar mana pun untuk menaruh atau menghapus not (tinggi = alat, kiri-kanan = slot ketukan), ‹ › pindah 8 bar, Zoom 1 bar untuk menulis presisi. Gambar satu bar memakai `EB.drawBar` yang sama dengan partitur song mode.
  Lirik tidak bisa diedit di EvoBeat; pemilik lirik adalah EvoLyric.

Tujuannya satu cara pakai untuk semua produk Evo: siapa pun yang bisa memakai satu aplikasi langsung bisa memakai yang lain.

## Struktur

```
src/
  index.html            markup semua layar (dari EvoLyric lewat EvoBeat); CSS disuntik saat build
  styles/
    01–13-*.css         CSS EvoLyric, dipecah per area
    50-beat.css         panggung drummer, panel tempo, editor drum, kamus
  app/
    01–17-*.js          kode EvoLyric, dipecah per fitur (dibiarkan sedekat mungkin dengan aslinya)
    50-beat-engine.js   mesin beat: model section, alat drum, kamus istilah, metronom (window.EB)
    51-beat-views.js    render: kotak birama, partitur SVG, Notes, lampu ketukan
    52-beat-play.js     song mode: render/resetTop/setPlay/placeQ versi EvoBeat, panel tempo, song.beat
    53-beat-editor.js   editor drum + sambungan ke openEdit/Simpan/openSong EvoLyric, kamus drummer
    54-beat-misc.js     terjemahan, tur, pemindahan lagu EvoBeat versi awal
    55-beat-import.js   impor Guitar Pro (alphaTab): track drum → section/bar/not, repeat dibuka, section otomatis
    56-beat-tabtext.js  tempel tab drum teks (HH|x-x-|, SD, BD…) → section/bar/not
tools/build.mjs         src → www
www/                    situs statis yang di-deploy (hasil build ikut di-commit)
worker/index.js         Cloudflare Worker: aset + /api/tempo (cari tempo, sama dengan EvoLyric)
tests/e2e/              tes end-to-end EvoLyric (Playwright) + beat.test.js
```

### Build

`node tools/build.mjs`:
- `src/styles/*.css` digabung berurutan dan disuntik ke `<style>` di `www/index.html`.
- `src/app/*.js` digabung berurutan menjadi **satu** skrip `www/app.js`, jadi perilakunya identik dengan EvoLyric yang satu file.
- `www/sw.js` diberi nama cache baru setiap build, supaya HP mengambil versi baru.

### Aturan "ganti yang perlu diganti"

- File `01–17` adalah EvoLyric. Perubahan khas EvoBeat ada di file `50+`, supaya pembaruan EvoLyric mudah dibawa ke sini.
- Fungsi yang dideklarasikan ulang di file `50+` dengan nama yang sama **menggantikan** fungsi EvoLyric (`render`, `resetTop`, `setPlay`, `placeQ`, `tmLoad`, `tmApply`). Fungsi yang dibungkus: `openEdit`, `openSong`, `refresh`.
- `const`/`let` tidak boleh dideklarasikan ulang; helper baru memakai awalan `bt`.
- Elemen EvoBeat memakai id berawalan `bt-` (`EB.$('boxes')` = `#bt-boxes`), jadi tidak bentrok dengan id EvoLyric seperti `#play` atau `#tabs`.

## Data lagu

Lagu yang sama dengan EvoLyric dan EvoBeat, ditambah satu field:

```js
song.beat = { v: 1, sections: [
  { name, col, bars, fills: [nomor bar], pat: 'rock', bpm, sig: 4|3,
    over: { [bar]: { idAlat: '........', _d: [2,2,2,3] } },   // bar yang ditulis sendiri; _d = pembagian tiap ketukan (2 = 1/8, 3 = triplet, 4 = 1/16), tanpa _d = semua 1/8
    box:  { [bar]: { name, col, blink, cue } },  // kotak: nama, warna, kedip, isyarat
    note }                                       // teks mode Notes (opsional)
]}
```

- Lagu yang belum punya `beat` mendapat section dari label lirik (`[Intro]`, `[Chorus]`…, urut seperti dinyanyikan; tag suara seperti Harmony dilewati), masing-masing 8 bar dengan tempo lagu (`song.bpm`).
- Perubahan di layar Play (BPM, birama, pola) langsung disimpan ke lagu. Perubahan di editor baru disimpan saat Simpan.
- `song.beat` ikut sync ke cloud lewat `app_data`, sama seperti field lain. EvoLyric dan EvoBeat menyimpannya apa adanya.
- Alat drum, template buatan sendiri, dan pilihan tampilan disimpan per perangkat (`evobeat.kit`, `evobeat.tpl`, `evobeat.view`).
- Lagu dari EvoBeat versi awal (`evobeat.songs`) dipindah sekali ke library saat Beranda pertama kali tampil.

## Akun & cloud

`www/config.js` memakai project Supabase yang sama dengan EvoLyric (tabel `songs`, `app_data` JSONB). Satu akun Evo = satu library di semua aplikasi. Login Google memerlukan alamat EvoBeat terdaftar sebagai Redirect URL di Supabase Auth (lihat SETUP-AUTH di repo EvoLyric).

## Cari tempo

`GET /api/tempo?title=&artist=` (Worker, sama dengan EvoLyric) mencari BPM lagu lewat FreqBlog, hanya untuk pengguna yang login. Kuncinya ada di secret Cloudflare `FREQBLOG_KEY`; tanpa secret itu tombol Find menjawab "belum diatur", sedangkan Tap dan ketik BPM tetap jalan.

## Tes

- `npm run build` lalu `npm test`: semua tes end-to-end EvoLyric terhadap `www/` hasil build, ditambah `tests/e2e/beat.test.js`. Tes EvoLyric yang memeriksa layar lirik yang bergulir dilewati (daftar dan alasannya ada di `tests/e2e/run.js`).
- Jalankan dengan Chrome yang terpasang: `PW_EXE=/usr/bin/google-chrome npm test`.
