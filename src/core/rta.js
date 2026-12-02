// Real-time analyser maths: a magnitude spectrum -> levels in 1/3-octave bands, the strongest peak, and the display smoothing.
// Pure functions, no browser APIs (same rule as the rest of src/core).
//
// Levels are in dB relative to a full-scale sine (a sine at full scale reads about 0 dB). The phone microphone is not calibrated and
// rolls off at the bottom, so the numbers are good for comparing (before / after, which band sticks out) and not for absolute level.

// Band layouts. 31 = the ISO 1/3-octave centres, 20 Hz to 20 kHz (the full audio range). Any other count (48, 60 ...) spaces that many centres evenly on a log
// scale over the same range, so every layout covers the same span and a band's edges are the geometric midpoints to its neighbours.
export const ISO = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];
export const LAYOUTS = [31, 48, 60];
export function layout(n) {
  let centers;
  if (n === ISO.length) centers = ISO.slice();
  else { const r = Math.pow(20000 / 20, 1 / (n - 1)); centers = Array.from({ length: n }, (_, i) => 20 * Math.pow(r, i)); }
  const lo = [], hi = [];
  for (let i = 0; i < n; i++) {
    const down = i ? Math.sqrt(centers[i] * centers[i - 1]) : centers[0] / Math.sqrt(centers[1] / centers[0]);
    const up = i < n - 1 ? Math.sqrt(centers[i] * centers[i + 1]) : centers[i] * Math.sqrt(centers[i] / centers[i - 1]);
    lo.push(down); hi.push(up);
  }
  return { n, centers, lo, hi };
}

// mag: magnitudes (bins 0..N/2) of a Hann-windowed block of `win` samples, zero-padded to an FFT of N points (N >= win; padding only
// smooths the picture between bins). sr: sample rate. lay: a layout().
// -> Float64Array(n) of dB. Energy of the bins in each band (so a wide band does not look louder), scaled so a steady sine of
// amplitude A reads 20*log10(A). A band narrower than one bin takes the bin nearest its centre.
export function bandLevels(mag, sr, N, lay, win = N) {
  const out = new Float64Array(lay.n), hz = sr / N, last = mag.length - 1, scale = win / 4, pad = N / win;
  for (let i = 0; i < lay.n; i++) {
    let k0 = Math.ceil(lay.lo[i] / hz), k1 = Math.floor(lay.hi[i] / hz), e = 0;
    if (k1 < k0) k0 = k1 = Math.max(1, Math.min(last, Math.round(lay.centers[i] / hz)));
    k0 = Math.max(1, k0); k1 = Math.min(last, k1);
    for (let k = k0; k <= k1; k++) e += mag[k] * mag[k];
    out[i] = 20 * Math.log10(Math.sqrt(e / 1.5 / pad) / scale + 1e-9);
  }
  return out;
}

// The strongest peak between lo and hi Hz, placed with a parabola through the log magnitudes (a fraction of a bin).
// -> { freq, db } or null when there is nothing but silence there.
export function peak(mag, sr, N, lo = 40, hi = 16000, win = N) {
  const hz = sr / N, last = mag.length - 2;
  const k0 = Math.max(2, Math.floor(lo / hz)), k1 = Math.min(last, Math.ceil(hi / hz));
  let bk = -1, bm = 0;
  for (let k = k0; k <= k1; k++) if (mag[k] > bm && mag[k] >= mag[k - 1] && mag[k] >= mag[k + 1]) { bm = mag[k]; bk = k; }
  if (bk < 0) return null;
  const a = Math.log(mag[bk - 1] + 1e-30), b = Math.log(mag[bk] + 1e-30), c = Math.log(mag[bk + 1] + 1e-30), d = a - 2 * b + c;
  const delta = d < 0 ? Math.max(-1, Math.min(1, 0.5 * (a - c) / d)) : 0;
  return { freq: (bk + delta) * hz, db: 20 * Math.log10(bm / (win / 4) + 1e-9) };
}

// Fine log-frequency rows for the curve and the spectrogram: `rows` rows spaced evenly on a log axis from lo to hi Hz. Each row reads the strongest
// bin inside it (a sine reads 20*log10(A), same scale as bandLevels); rows narrower than one bin are interpolated between the two bins around them.
export function logRows(mag, sr, N, rows, win = N, lo = 20, hi = 20000) {
  const out = new Float64Array(rows), hz = sr / N, last = mag.length - 1, scale = win / 4, ratio = Math.pow(hi / lo, 1 / rows);
  for (let r = 0; r < rows; r++) {
    const f0 = lo * Math.pow(ratio, r), f1 = f0 * ratio, b0 = f0 / hz, b1 = f1 / hz;
    let m = 0;
    if (Math.floor(b1) <= Math.ceil(b0)) {                                    // narrower than a bin: interpolate at the middle
      const c = Math.min(last - 1, Math.max(0, Math.sqrt(b0 * b1))), k = Math.floor(c), fr = c - k;
      m = mag[k] * (1 - fr) + mag[k + 1] * fr;
    } else {
      const k0 = Math.max(1, Math.ceil(b0)), k1 = Math.min(last, Math.floor(b1));
      for (let k = k0; k <= k1; k++) if (mag[k] > m) m = mag[k];
    }
    out[r] = 20 * Math.log10(m / scale + 1e-9);
  }
  return out;
}

// How lively the display is. fallDb / peakFall: dB per second the bars and the peak marks fall; holdMs: how long a peak mark waits; up / dn: easing
// (milliseconds) of the drawn picture towards the new reading when it rises / falls. Slow is calm and easy to read, Fast follows every hit.
export const SPEEDS = {
  slow: { fallDb: 9, peakFall: 5, holdMs: 2500, up: 70, dn: 320 },
  med: { fallDb: 24, peakFall: 12, holdMs: 1500, up: 22, dn: 70 },
  fast: { fallDb: 80, peakFall: 30, holdMs: 800, up: 7, dn: 26 },
};

// Smoothing for the bars and the peak-hold marks. push(db, nowMs) -> { bars, peaks } (dB per band).
//   bars  rise at once and fall at fallDb dB per second, so a short sound is still readable
//   peaks stay where the bar was highest for holdMs, then fall at peakFall dB per second
//   freeze(true) keeps the last picture until freeze(false); reset() clears the held peaks
export function createRta(opts = {}) {
  const o = Object.assign({ n: 48, fallDb: 24, holdMs: 1500, peakFall: 12, floorDb: -100 }, opts), NB = o.n;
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
    set(p) { Object.assign(o, p); },
    freeze(f) { frozen = !!f; if (!frozen) last = null; },
    get frozen() { return frozen; },
    reset() { peaks.set(bars); t.fill(0); },
  };
}
