// Sound level meter maths: A / C frequency weighting (IEC 61672 curves as digital filters), Fast / Slow time weighting, Leq, Max, Min, Peak.
// Pure functions, no browser APIs (same rule as the rest of src/core).
//
// Levels are dB relative to full scale (RMS) plus an `offset` that turns them into dB SPL. A phone microphone is not calibrated: the
// default offset is only a typical value, and the drummer sets the real one against a reference meter or a 94 dB calibrator.

const F1 = 20.598997, F2 = 107.65265, F3 = 737.86223, F4 = 12194.217;     // the corner frequencies of the A and C curves (Hz)

// One second-order section of the analog curve, (b2 s^2 + b1 s + b0) / (s^2 + a1 s + a0), as a digital biquad (bilinear transform).
function biquad(b2, b1, b0, a1, a0, fs) {
  const c = 2 * fs, c2 = c * c;
  const B0 = b2 * c2 + b1 * c + b0, B1 = -2 * b2 * c2 + 2 * b0, B2 = b2 * c2 - b1 * c + b0;
  const A0 = c2 + a1 * c + a0, A1 = -2 * c2 + 2 * a0, A2 = c2 - a1 * c + a0;
  return { b: [B0 / A0, B1 / A0, B2 / A0], a: [A1 / A0, A2 / A0], z1: 0, z2: 0 };
}
// The bilinear transform bends the top of the curve down (4 dB too low at 16 kHz at 44.1 kHz). A small extra biquad, fitted once to the exact curve,
// puts that right (within 0.5 dB up to 18 kHz) for the two usual sample rates; other rates keep the plain filter.
const HF_FIX = { 44100: [1.494, 0.5276, 2.0562, 0.6285, Math.PI], 48000: [1.4406, 0.4778, 1.83, 0.4573, Math.PI] };   // gain, zero radius, zero angle, pole radius, pole angle
function hfFix(fs) {
  const p = HF_FIX[Math.round(fs)]; if (!p) return [];
  const [g, r0, t0, r1, t1] = p;
  return [{ b: [g, -2 * g * r0 * Math.cos(t0), g * r0 * r0], a: [-2 * r1 * Math.cos(t1), r1 * r1], z1: 0, z2: 0 }];
}
// Each corner is pre-warped (tan) so it lands where the curve puts it, which keeps the top of the range close at 44.1 and 48 kHz.
const warp = (f, fs) => 2 * Math.PI * (fs / Math.PI) * Math.tan(Math.PI * f / fs);

function sections(type, fs) {
  const w1 = warp(F1, fs), w2 = warp(F2, fs), w3 = warp(F3, fs), w4 = warp(F4, fs);
  if (type === 'A') return [biquad(1, 0, 0, 2 * w1, w1 * w1, fs), biquad(0, 1, 0, w2 + w3, w2 * w3, fs), biquad(0, 1, 0, 2 * w4, w4 * w4, fs), ...hfFix(fs)];
  if (type === 'C') return [biquad(1, 0, 0, 2 * w1, w1 * w1, fs), biquad(0, 0, 1, 2 * w4, w4 * w4, fs), ...hfFix(fs)];
  return [];
}
function mag(secs, f, fs) {                                     // |H| of the cascade at f Hz
  const w = 2 * Math.PI * f / fs, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  let m = 1;
  for (const q of secs) {
    const nr = q.b[0] + q.b[1] * c1 + q.b[2] * c2, ni = -(q.b[1] * s1 + q.b[2] * s2);
    const dr = 1 + q.a[0] * c1 + q.a[1] * c2, di = -(q.a[0] * s1 + q.a[1] * s2);
    m *= Math.hypot(nr, ni) / Math.hypot(dr, di);
  }
  return m;
}

// A weighting filter: createWeighting('A' | 'C' | 'Z', sampleRate) -> { process(x: Float32Array) -> Float64Array } with 0 dB at 1 kHz. 'Z' = flat.
export function createWeighting(type, fs) {
  const secs = sections(type, fs), gain = secs.length ? 1 / mag(secs, 1000, fs) : 1;
  return {
    process(x) {
      const y = new Float64Array(x.length);
      for (let i = 0; i < x.length; i++) {
        let v = x[i];
        for (const q of secs) { const o = q.b[0] * v + q.z1; q.z1 = q.b[1] * v - q.a[0] * o + q.z2; q.z2 = q.b[2] * v - q.a[1] * o; v = o; }
        y[i] = v * gain;
      }
      return y;
    },
    reset() { for (const q of secs) q.z1 = q.z2 = 0; },
    gainAt: (f) => (secs.length ? mag(secs, f, fs) * gain : 1),
  };
}

export const DEFAULT_OFFSET = 120;                              // dB SPL of a full-scale signal on a typical phone: a guess until calibrated
const db = (ms) => 10 * Math.log10(Math.max(ms, 1e-14));

// push(samples, nowMs) -> { db, leq, max, min, peak, clip }: the newest block of samples, as often as you like.
//   db   = the time-weighted level now (Fast 125 ms or Slow 1 s), leq = average since the last reset, max / min = of db since the reset
//   peak = the highest sample since the reset, clip = a sample came within 1 % of full scale (the microphone is overloaded: the real level is higher)
export function createSpl(opts = {}) {
  const o = Object.assign({ sr: 48000, weighting: 'A', time: 'F', offset: DEFAULT_OFFSET }, opts);
  let filt = createWeighting(o.weighting, o.sr), ms = 0, first = true, tLast = 0, sum = 0, cnt = 0, mx = -Infinity, mn = Infinity, pk = 0, clipAt = -1e9, warm = 0;
  const state = () => ({ db: db(ms) + o.offset, leq: cnt ? db(sum / cnt) + o.offset : -Infinity, max: mx + o.offset, min: mn + o.offset, peak: db(pk * pk) + o.offset, clip: clipAt });
  return {
    push(x, now) {
      if (!x.length) return state();
      const dt = first ? 0 : (now - tLast) / 1000;
      if (first || dt > 0.5) { first = false; warm = 0; }          // the first block, or a long gap (the tab was asleep): start the smoothing again
      tLast = now;
      const y = filt.process(x);
      let s = 0, p = 0;
      for (let i = 0; i < y.length; i++) s += y[i] * y[i];
      for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; }
      const m = s / y.length, tau = o.time === 'S' ? 1 : 0.125;
      ms = warm === 0 ? m : ms + (m - ms) * (1 - Math.exp(-Math.max(dt, 0.001) / tau));
      warm += dt;
      sum += s; cnt += y.length; if (p > pk) pk = p;
      if (p >= 0.99) clipAt = now;
      if (warm > 0.4) { const d = db(ms); if (d > mx) mx = d; if (d < mn) mn = d; }
      return state();
    },
    set(k, v) {
      if (k === 'weighting' && v !== o.weighting) { o.weighting = v; filt = createWeighting(v, o.sr); first = true }
      else if (k === 'time') o.time = v;
      else if (k === 'offset') o.offset = v;
    },
    get offset() { return o.offset; },
    reset() { sum = 0; cnt = 0; mx = -Infinity; mn = Infinity; pk = 0; warm = 0; clipAt = -1e9; },
  };
}

// VU meter: the classic average-responding level meter. The signal is rectified and averaged with the VU ballistics (the needle reaches 99 % of a
// steady level in 300 ms; this model has no overshoot). 0 VU is a steady sine whose RMS is refDb dBFS (-18 is the usual studio alignment).
// It reads the signal as it is (no weighting), in dBFS terms, so it is independent of the SPL calibration.
// push(samples, nowMs) -> { vu, peak, clip }: vu = needle position in VU, peak = highest sample since the last reset in dBFS, clip = last time a sample came within 1 % of full scale.
export function createVu(opts = {}) {
  const o = Object.assign({ refDb: -18 }, opts), TAU = 0.065, FORM = 1.1107;       // 1 - exp(-0.3 / 0.065) = 99 %; a sine's RMS is 1.1107 x its rectified average
  let avg = 0, first = true, tLast = 0, pk = 0, clipAt = -1e9;
  const state = () => ({ vu: 20 * Math.log10(Math.max(avg * FORM, 1e-7)) - o.refDb, peak: 20 * Math.log10(Math.max(pk, 1e-7)), clip: clipAt });
  return {
    push(x, now) {
      if (!x.length) return state();
      let a = 0, p = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); a += v; if (v > p) p = v; }
      a /= x.length;
      const dt = first ? 0 : Math.min(0.5, Math.max(0.001, (now - tLast) / 1000)); first = false; tLast = now;
      avg = dt === 0 ? a : avg + (a - avg) * (1 - Math.exp(-dt / TAU));
      if (p > pk) pk = p; if (p >= 0.99) clipAt = now;
      return state();
    },
    set(k, v) { if (k === 'refDb') o.refDb = v; },
    reset() { pk = 0; clipAt = -1e9; },
  };
}
