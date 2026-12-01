# EvoTune

Tuner untuk musisi, dari Evolution Digital Studio. PWA yang mendengarkan lewat mikrofon: nada (kromatik, gitar/bass/ukulele, vokal), chord (mayor, minor, dim, aug, 7, maj7, m7), kunci lagu, dan chart keluarga chord untuk penyanyi ("Do = ?").

- **Inti (`src/core`)**: FFT, pitch, vokal, tuning, chord, kunci, tangga nada. ES module murni, dites dengan Vitest (`npm test`).
- **Aplikasi (`src/app`)**: shell kecil (login Google atau tamu, Settings, About, Account) dan layar tuner (`5x-tune-*.js`).
- Suara chord chart: `www/sounds/` (FluidR3 dan GeneralUser GS, lihat `LICENSES.txt`).

## Jalankan

```bash
npm install
npm run build        # src → www (index.html, app.js, cache version di sw.js)
npm test             # tes inti
node tools/legal-build.cjs   # setelah mengubah docs/legal/*.md
npx wrangler dev     # http://localhost:8787
```

## Deploy (Cloudflare Workers)

Hasil build (`www/`) ikut di-commit; deploy otomatis dari branch `main` (Worker `evotune`).

Struktur dan aturan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Drum mode

Pick Snare, Tom 1, Tom 2, Floor or Kick, hit the drum, and EvoTune reads the note the head rings at (src/core/drum.js: hit tracker + lowest strong spectral peak inside each drum's range) and compares it with the drummer's own target note. Targets are set by tapping the piano, stepping up/down, or "Use last hit", and are saved per drum and head inside named kits on the device. The Lugs view measures lug by lug and shows how even the head is.
