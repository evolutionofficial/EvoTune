# EvoTune architecture

```
src/core/*.js      pure ES modules (fft, notes, pitch, vocal, tunings, source, smooth, chord, scale); tested in tests/core
src/app/01-core.js helpers, preferences, theme, views (show), settings-style builders, document page
src/app/02-auth.js Google sign-in (Supabase, shared Evo account) or guest
src/app/03-settings.js  Settings, Account, About, Privacy/Terms, Support
src/app/5x-tune-*.js    the tuner: audio, strings, chromatic/chord/vocal modes, chord chart
src/lib/evomic.js  the shared microphone (see docs/EVOMIC.md); the build puts it in front of the app code
src/app/99-init.js initAuth()
src/styles/*.css   inlined into www/index.html at build
src/index.html     markup; CSS marker /*@APP_CSS@*/
tools/build.mjs    src → www/index.html + www/app.js (core modules wrapped, exposed as ET) and stamps the cache version in www/sw.js
tools/legal-build.cjs  docs/legal/*.md → www/legal.js, privacy.html, terms.html
worker/index.js    only fixes the /index.html, /privacy.html, /terms.html redirects (see the comment there)
```

Views are `<section class="v">`; `show(id)` switches them. The tuner (`#tune`) is the home screen; its ☰ button opens Settings.
Accounts use the same Supabase project as the other Evo apps (`www/config.js`). The tuner works without any account.
Everything the tuner hears is analysed on the device; no audio is stored or sent.
