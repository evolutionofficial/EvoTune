/* EvoTune vocal engine, for putting the vocal tuner into other Evo apps (EvoLyric first).
   Generated bundle: tools/build-embed.mjs joins src/core (fft, notes, pitch, vocal), src/lib/evomic.js and this file into
   dist/evotune-vocal.js. Edit the sources, not the bundle. The bundle only has the engine (microphone, pitch, one calm note):
   the app draws its own screen from what `onUpdate` reports.

   const T = EvoTuneVocal.create({ a4: 440, spell: 'sharp', onUpdate: u => {...}, onMic: (state, why) => {...} });
   T.start();   // asks for the microphone (call it from a tap) and starts listening
   T.stop();    // lets go of the microphone completely: nothing listens, nothing is kept running
   u = { state: 'listening'|'unsure'|'tracking'|'held', name, octave, midi, cents (-50..50), conf (0..100), ok, level }
   T.process(samples, sampleRate, nowMs) -> the same object, without a microphone (used by tests) */
const EvoTuneVocal = (() => {
  const MODE = { minHz: 65, maxHz: 1100, clarity: 0.5 };   /* the newest 2048 samples only (about 43 ms): quick enough for fast singing */
  const WIN = 2048, HOLD = 5000;                           /* after the sound stops the last note stays on screen (dimmed) this long */
  const rms = (b) => { let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i]; return Math.sqrt(s / b.length); };
  const create = (opts = {}) => {
    const o = Object.assign({ a4: 440, spell: 'sharp', onUpdate: null, onMic: null }, opts);
    const VT = __m_vocal.createVocalTracker({ autoLock: false });
    const mic = EvoMic.create({ wakeLock: true, fftSize: 4096, onState: (s, why) => { if (o.onMic) o.onMic(s, why); } });
    let floor = 0.0015, last = null, lastAt = 0, raf = 0, run = false;
    const sp = () => ({ mode: o.spell === 'flat' ? 'flat' : 'sharp' });
    const shape = (st, held, level) => {
      const n = __m_notes.nearestNote(__m_notes.midiToFreq(st.midi, o.a4), o.a4, sp());
      return { state: held ? 'held' : st.status === 'unsure' ? 'unsure' : 'tracking', name: n.name, octave: n.octave, midi: n.midi,
        cents: Math.max(-50, Math.min(50, st.cents)), conf: st.confidence, ok: !held && st.status === 'tracking' && Math.abs(st.cents) <= 5, level };
    };
    function process(buf, sr, now) {
      const tail = buf.length > WIN ? buf.subarray(buf.length - WIN) : buf;
      const lv = rms(tail), gate = Math.max(0.0008, Math.min(floor * 1.3, 0.002));
      let r = null;
      if (lv > gate) { r = __m_pitch.detectPitch(tail, sr, MODE); if (r && r.clarity < MODE.clarity) r = null; }
      if (!r) floor += (lv - floor) * (lv < floor ? 0.2 : 0.01);      /* the room level is learned from frames with no pitch only */
      const st = VT.update(now, r ? __m_notes.freqToMidi(r.freq, o.a4) : null, r ? r.clarity : 0);
      if (st.midi != null) { last = shape(st, false, lv); lastAt = now; return last; }
      if (last && now - lastAt < HOLD) return Object.assign({}, last, { state: 'held', ok: false, level: lv });
      last = null;
      return { state: 'listening', name: '', octave: '', midi: null, cents: 0, conf: 0, ok: false, level: lv };
    }
    const tick = () => {
      if (!run) return;
      raf = requestAnimationFrame(tick);
      const b = mic.read(); if (!b) return;
      const u = process(b, mic.sampleRate, performance.now());
      if (o.onUpdate) o.onUpdate(u);
    };
    return {
      process,
      start() { if (run) return mic.start(); run = true; last = null; VT.release(); const p = mic.start(); raf = requestAnimationFrame(tick); return p; },
      stop() { run = false; cancelAnimationFrame(raf); mic.stop(); last = null; VT.release(); },
      set a4(v) { o.a4 = v; }, get a4() { return o.a4; },
      set spell(v) { o.spell = v; }, get spell() { return o.spell; },
      get micState() { return mic.state; },
      get running() { return run; },
    };
  };
  return { create };
})();
