# EvoBeat

Chart drummer untuk panggung, dari Evolution. Satu keluarga dengan [EvoLyric](https://evolyric.com) dan EvoChords: tampilan dan cara pakainya sama, lagunya juga sama (satu akun, satu library).

- Semua yang ada di EvoLyric: library & kategori, setlist & antrian, teman, akun & sync cloud, backup, bahasa Indonesia/English
- **Song mode:** chip section, judul section besar, lampu ketukan, partitur drum, kotak birama dengan kotak bayangan (isyarat berikutnya), mode Notes, metronom dengan hitungan awal, klik 1/4 atau 1/8
- **Editor:** sidebar section, jumlah bar, BPM dan birama per section, fill in, nama/warna/kedip kotak, isyarat dari kamus drummer, grid note (biasa, silang, slash, open, ghost, aksen), template sendiri, alat drum sendiri
- Section otomatis dari label lirik EvoLyric; lirik tidak diedit di EvoBeat
- **Impor Guitar Pro** (.gp, .gpx, .gp5, .gp4, .gp3): track drum menjadi section, bar, dan not (repeat dibuka, 2/4, 1/16, triplet). **Tempel tab drum** teks (HH|x-x-x-x-|, SD, BD, …). Filenya dipilih sendiri oleh drummer; EvoBeat tidak mengambil apa pun dari situs tab

Pustaka pihak ketiga: [alphaTab](https://github.com/CoderLine/alphaTab) (MPL-2.0) di `www/vendor/alphatab/`, dimuat hanya saat impor Guitar Pro.

## Jalankan

```bash
npm install
npm run build        # src → www
npx wrangler dev     # aplikasi + /api/tempo di http://localhost:8787
npm test             # tes end-to-end (PW_EXE=/path/ke/chrome bila perlu)
```

## Deploy (Cloudflare Workers)

Hasil build (`www/`) ikut di-commit; deploy otomatis dari branch `main` dengan `npx wrangler deploy`. Untuk tombol Find (cari tempo), pasang secret `FREQBLOG_KEY` di worker `evobeat`.

Arsitektur dan aturan "Evo shell": [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
