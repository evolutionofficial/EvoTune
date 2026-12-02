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

Tap a drum on the kit picture (Snare, Tom 1, Tom 2, Floor or Kick; drawings in www/img), hit the drum, and EvoTune reads the note the head rings at (src/core/drum.js: hit tracker + lowest strong spectral peak inside each drum's range) and compares it with the drummer's own target note. The head lights up with the note. Targets are set with + and −, or "Use last hit", and are saved per drum inside named kits on the device. The Lugs view measures lug by lug and shows how even the head is.

## Android APK

`android/` is a Capacitor wrapper that bundles `www/` (the app works offline). The workflow `.github/workflows/android-apk.yml` builds a signed APK on every push to `main` that touches the app (or by hand: Actions → Android APK → Run workflow). Download it from the **android-latest** release or the run's artifact `EvoTune-apk`.

- Same signing key on every build (so an update installs over the old app): add the repo secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Without them each build gets a throw-away key.
- Local: `npm run build && npx cap sync android && cd android && ./gradlew assembleRelease` (needs JDK 21 and the Android SDK).
- Google sign-in does not work inside an Android WebView (Google blocks it); use Guest mode in the APK.
