// Real-time analyser maths: a magnitude spectrum -> levels in 1/3-octave bands, the strongest peak, and the display smoothing.
// Pure functions, no browser APIs (same rule as the rest of src/core).
//
// Levels are in dB relative to a full-scale sine (a sine at full scale reads about 0 dB). The phone microphone is not calibrated and
// rolls off at the bottom, so the numbers are good for comparing (before / after, which band sticks out) and not for absolute level.

// ISO 1/3-octave centre frequencies, 31.5 Hz to 16 kHz.
export const CENTERS = [31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000];
export const NB = CENTERS.length;
const R = Math.pow(2, 1 / 6);                                   // half a third-octave, as a ratio
export const edges = (i) => [CENTERS[i] / R, CENTERS[i] * R];

// mag: magnitudes of a Hann-windowed block (bins 0..N/2) from a block of N samples; sr: sample rate.
// -> Float64Array(NB) of dB. Energy of the bins in each band (so a band with more bins does not look louder), scaled so that a
// steady sine of amplitude A reads 20*log10(A). A band narrower than one bin takes the nearest bin.
export function bandLevels(mag, sr, N) {
  const out = new Float64Array(NB), hz = sr / N, last = mag.length - 1, scale = N / 4;
  for (let i = 0; i < NB; i++) {
    const [lo, hi] = edges(i);
    let k0 = Math.ceil(lo / hz), k1 = Math.floor(hi / hz), e = 0;
    if (k1 < k0) { k0 = k1 = Math.max(1, Math.min(last, Math.round(CENTERS[i] / hz))); }
    k0 = Math.max(1, k0); k1 = Math.min(last, k1);
    for (let k = k0; k <= k1; k++) e += mag[k] * mag[k];
    out[i] = 20 * Math.log10(Math.sqrt(e / 1.5) / scale + 1e-9);
  }
  return out;
}

// The strongest peak between lo and hi Hz, placed with a parabola through the log magnitudes (a fraction of a bin).
// -> { freq, db } or null when there is nothing but silence there.
export function peak(mag, sr, N, lo = 40, hi = 16000) {
  const hz = sr / N, last = mag.length - 2;
  const k0 = Math.max(2, Math.floor(lo / hz)), k1 = Math.min(last, Math.ceil(hi / hz));
  let bk = -1, bm = 0;
  for (let k = k0; k <= k1; k++) if (mag[k] > bm && mag[k] >= mag[k - 1] && mag[k] >= mag[k + 1]) { bm = mag[k]; bk = k; }
  if (bk < 0) return null;
  const a = Math.log(mag[bk - 1] + 1e-30), b = Math.log(mag[bk] + 1e-30), c = Math.log(mag[bk + 1] + 1e-30), d = a - 2 * b + c;
  const delta = d < 0 ? Math.max(-1, Math.min(1, 0.5 * (a - c) / d)) : 0;
  return { freq: (bk + delta) * hz, db: 20 * Math.log10(bm / (N / 4) + 1e-9) };
}

// Smoothing for the bars and the peak-hold marks. push(db, nowMs) -> { bars, peaks } (dB per band).
//   bars  rise at once and fall at fallDb dB per second, so a short sound is still readable
//   peaks stay where the bar was highest for holdMs, then fall at peakFall dB per second
//   freeze(true) keeps the last picture until freeze(false); reset() clears the held peaks
export function createRta(opts = {}) {
  const o = Object.assign({ fallDb: 24, holdMs: 1500, peakFall: 12, floorDb: -100 }, opts);
  const bars = new Float64Array(NB).fill(o.floorDb), peaks = new Float64Array(NB).fill(o.floorDb), t = new Float64Array(NB);
  let last = null, frozen = false;
  return {
    push(db, now) {
      if (frozen) return { bars, peaks };
      const dt = last == null ? 0 : Math.max(0, (now - last) / 1000); last = now;
      for (let i = 0; i < NB; i++) {
        const v = Math.max(o.floorDb, db[i]);
        bars[i] = v >= bars[i] ? v : Math.max(v, bars[i] - o.fallDb * dt);
        if (bars[i] >= peaks[i]) { peaks[i] = bars[i]; t[i] = now; }
        else if (now - t[i] > o.holdMs) peaks[i] = Math.max(bars[i], peaks[i] - o.peakFall * dt);
      }
      return { bars, peaks };
    },
    freeze(f) { frozen = !!f; if (!frozen) last = null; },
    get frozen() { return frozen; },
    reset() { peaks.set(bars); t.fill(0); },
  };
}
