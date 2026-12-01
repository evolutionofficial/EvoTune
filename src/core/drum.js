import { fft } from './fft.js';
// Drum tuning maths. Pure functions, no browser APIs (same rule as the rest of src/core).
//
// A drum is not a string: the hit starts with a noisy stick click, the head then rings for 100-400 ms at its lowest
// mode (the "note" a drummer tunes to), and the pitch is only readable in that window. So the tuner works in two parts:
//   createHitTracker  - notices a hit (a sudden rise in level), waits for the click to pass, then hands over the ringing part
//   analyzeHit        - finds the head's note in that part: the lowest strong spectral peak inside the drum's own range
// Each drum has its own search range, so the sub-rumble of a kick, the stick click and the overtones of a snare are ignored.

// Search range (Hz) and a typical starting note per drum. piano = the keys shown for choosing a target (MIDI numbers, C to C).
// wait = how long after the hit to listen (ms): low drums need a longer slice to tell the note from the modes above it. lugs = typical lug count. The drummer's own targets are saved by the app; `def` is only where a new kit starts.
export const DRUMS = [
  { id: 'snare', name: 'Snare', lo: 100, hi: 540, def: 55.78, wait: 150, lugs: 10, piano: [48, 72] },
  { id: 'tom1', name: 'Tom 1', lo: 85, hi: 340, def: 50.37, wait: 170, lugs: 6, piano: [48, 72] },
  { id: 'tom2', name: 'Tom 2', lo: 70, hi: 270, def: 45.77, wait: 190, lugs: 8, piano: [36, 60] },
  { id: 'floor', name: 'Floor', lo: 45, hi: 215, def: 36.93, wait: 230, lugs: 8, piano: [36, 60] },
  { id: 'kick', name: 'Kick', lo: 32, hi: 135, def: 35.35, wait: 260, lugs: 8, piano: [24, 48] },
];

// x: the ringing part of one hit (Float32Array), sr: sample rate, range: { lo, hi } in Hz.
// -> { freq, snr, rel, peaks: [{ freq, rel }] } or null when no clear pitch is in it.
// Rule: Hann window, zero-padded FFT, peaks that are the highest in their neighbourhood, then the LOWEST peak that is at least
// 35 % as strong as the strongest one. The lowest mode is the head's note; the louder modes above it (about 1.6x, 2.1x ...)
// are not harmonic and would read as a wrong note. The peak is placed with a parabola through the log magnitudes (a fraction of a bin).
export function analyzeHit(x, sr, range) {
  const n = x.length;
  if (n < 1500) return null;
  let N = 32768; while (N < n * 4) N <<= 1;
  const re = new Float64Array(N), im = new Float64Array(N);
  let mean = 0; for (let i = 0; i < n; i++) mean += x[i]; mean /= n;
  for (let i = 0; i < n; i++) re[i] = (x[i] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  fft(re, im, false);
  const binHz = sr / N, k0 = Math.max(4, Math.floor(range.lo / binHz)), k1 = Math.min(N / 2 - 4, Math.ceil(range.hi / binHz));
  if (k1 <= k0 + 8) return null;
  const kr = Math.min(N / 2 - 4, Math.ceil(range.hi * 2.5 / binHz));      // background level: the median over the range AND well above it (a narrow range is mostly peak)
  const mag = new Float64Array(kr + 3);
  for (let k = 0; k < mag.length; k++) mag[k] = Math.hypot(re[k], im[k]);
  const sorted = Float64Array.from(mag.subarray(k0, kr + 1)).sort(), med = sorted[sorted.length >> 1] || 1e-12;
  const hw = Math.max(3, Math.round(N / n * 1.2));            // a peak must be the highest within about half a main lobe
  const peaks = [];
  for (let k = k0; k <= k1; k++) {
    const m = mag[k];
    if (!(m > mag[k - 1] && m >= mag[k + 1])) continue;
    let top = true;
    for (let j = Math.max(1, k - hw); j <= Math.min(mag.length - 1, k + hw); j++) if (mag[j] > m) { top = false; break; }
    if (top) peaks.push({ k, m });
  }
  if (!peaks.length) return null;
  const mx = Math.max(...peaks.map((p) => p.m)), snr = mx / med;
  if (snr < 6) return null;                                   // nothing stands out from the background: not a drum note
  const pick = peaks.find((p) => p.m >= 0.35 * mx);
  const a = Math.log(mag[pick.k - 1] + 1e-30), b = Math.log(mag[pick.k] + 1e-30), c = Math.log(mag[pick.k + 1] + 1e-30), d = a - 2 * b + c;
  const delta = d < 0 ? Math.max(-1, Math.min(1, 0.5 * (a - c) / d)) : 0;
  const at = (k) => k * binHz;
  const list = peaks.slice().sort((p, q) => q.m - p.m).slice(0, 4).sort((p, q) => p.k - q.k).map((p) => ({ freq: at(p.k), rel: p.m / mx }));
  return { freq: at(pick.k + delta), snr, rel: pick.m / mx, peaks: list };
}

const rmsRange = (b, i, j) => { let s = 0; i = Math.max(0, i); for (let k = i; k < j; k++) s += b[k] * b[k]; return j > i ? Math.sqrt(s / (j - i)) : 0; };

// Watches the newest samples every frame (buf = the microphone's latest block, newest sample last).
// push(buf, sr, nowMs) -> null, or { level, x } once per hit, a little after it: x is the ringing part to give to analyzeHit.
// A hit = the level of the newest 256 samples is clearly above the room noise AND at least riseRatio times what it was ~21 ms before,
// so a steady hum, a loud room or a decaying tail never triggers it. After a hit it waits waitMs (the click passes, the head rings),
// then cuts the window from just after the attack to the newest sample. deadMs is a short pause after the answer.
export function createHitTracker(opts = {}) {
  const o = Object.assign({ waitMs: 160, skipMs: 18, deadMs: 80, minLevel: 0.006, floorMul: 5, riseRatio: 3 }, opts);
  let state = 'idle', floor = 0.001, tHit = 0, tDone = -1e9, peak = 0;
  return {
    reset() { state = 'idle'; tDone = -1e9; },
    get floor() { return floor; },
    push(buf, sr, now) {
      const n = buf.length, W = 256, cur = rmsRange(buf, n - W, n);
      if (state === 'idle') {
        floor += cur < floor ? (cur - floor) * 0.3 : (Math.min(cur, floor * 1.5 + 1e-4) - floor) * 0.01;
        if (now - tDone < o.deadMs) return null;
        const old = rmsRange(buf, n - W - 1024, n - 1024);
        if (cur > Math.max(o.minLevel, floor * o.floorMul) && cur > old * o.riseRatio) { state = 'wait'; tHit = now; peak = cur; }
        return null;
      }
      peak = Math.max(peak, cur);
      if (now - tHit < o.waitMs) return null;
      state = 'idle'; tDone = now;
      // find the attack: the first 64-sample block, around where the hit was noticed, that is at least a quarter as loud as the loudest one there
      const approx = n - Math.round((now - tHit) / 1000 * sr), from = Math.max(0, approx - 2000), to = Math.min(n - 64, approx + 1500);
      let mxE = 0; const env = [];
      for (let i = from; i <= to; i += 64) { const e = rmsRange(buf, i, i + 64); env.push(e); if (e > mxE) mxE = e; }
      let onset = from; for (let j = 0; j < env.length; j++) if (env[j] >= 0.25 * mxE) { onset = from + j * 64; break; }
      const start = onset + Math.round(o.skipMs / 1000 * sr);
      if (n - start < 3000) return null;
      return { level: peak, x: Float32Array.from(buf.subarray(start, n)) };
    },
  };
}
