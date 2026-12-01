// McLeod Pitch Method (MPM) with parabolic interpolation. Pure function, no browser APIs,
// so the same code can run in an AudioWorklet, a test, or a later native port.
// detectPitch(buf, sampleRate, {minHz, maxHz, threshold}) -> { freq, clarity } | null
export function detectPitch(buf, sr, opts = {}) {
  const minHz = opts.minHz || 50, maxHz = opts.maxHz || 1200, k = opts.threshold || 0.9;
  const n = buf.length;
  const minLag = Math.max(2, Math.floor(sr / maxHz));
  const maxLag = Math.min(n - 2, Math.ceil(sr / minHz));
  if (maxLag <= minLag + 2) return null;
  // Normalised square difference function (NSDF). The autocorrelation comes from an FFT (O(n log n)); the direct sum is
  // O(n * lag) and took 10-30 ms per frame, which froze the phone's touch handling.
  const nsdf = nsdfFFT(buf, maxLag + 1);
  // Collect the peak of each positive lobe after the first zero crossing
  const peaks = [];
  let tau = 1;
  while (tau < maxLag && nsdf[tau] > 0) tau++;           // skip initial lobe
  while (tau < maxLag) {
    while (tau < maxLag && nsdf[tau] <= 0) tau++;
    let best = -1;
    while (tau < maxLag && nsdf[tau] > 0) { if (best < 0 || nsdf[tau] > nsdf[best]) best = tau; tau++; }
    if (best >= minLag && best > 0 && best < nsdf.length - 1) peaks.push(best);
  }
  if (!peaks.length) return null;
  const top = Math.max(...peaks.map((p) => nsdf[p]));
  const pick = peaks.find((p) => nsdf[p] >= k * top);       // first peak that is nearly as strong as the best
  const a = nsdf[pick - 1], b = nsdf[pick], c = nsdf[pick + 1];
  const d = a - 2 * b + c;
  const shift = d !== 0 ? (0.5 * (a - c)) / d : 0;          // parabolic interpolation, sub-sample accuracy
  const lag = pick + shift;
  const out = { freq: sr / lag, clarity: Math.min(1, b - 0.25 * d * shift * shift) };
  if (opts.refine) out.freq = refineFundamental(buf, sr, out.freq);
  return out;
}

// Real strings are slightly inharmonic (stiffness makes the upper partials sharp), and any period-based method such as the
// one above reads them a few cents sharp (E2 about +10 cents). A tuner should report the pitch of the fundamental partial itself,
// so this measures the spectrum around the rough estimate: it takes the lowest strong partial among the first four, finds its
// peak with a Hann-windowed Goertzel scan, and divides by the partial number (the leftover stiffness error is under ~2 cents).
const hannCache = new Map();
function hann(n) { let w = hannCache.get(n); if (!w) { w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)); hannCache.set(n, w); } return w; }
function power(x, sr, f) {
  const c = 2 * Math.cos(2 * Math.PI * f / sr); let s1 = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) { const s = x[i] + c * s1 - s2; s2 = s1; s1 = s; }
  return s1 * s1 + s2 * s2 - c * s1 * s2;
}
export function refineFundamental(buf, sr, f) {
  const n = buf.length, w = hann(n), x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = buf[i] * w[i];
  const P = [1, 2, 3, 4].map((h) => (h * f < sr / 2.2 ? power(x, sr, h * f) : 0)), mx = Math.max(...P);
  if (!(mx > 0)) return f;
  const h = P.findIndex((p) => p >= 0.1 * mx) + 1, fc = h * f;
  const at = (cents) => fc * Math.pow(2, cents / 1200);
  const scan = (center, span, step) => {                        // returns the interpolated peak position in cents
    const pts = []; for (let c = -span; c <= span + 1e-9; c += step) pts.push([center + c, power(x, sr, at(center + c))]);
    let k = 0; for (let i = 1; i < pts.length; i++) if (pts[i][1] > pts[k][1]) k = i;
    if (k === 0 || k === pts.length - 1) return pts[k][0];
    const a = Math.log(pts[k - 1][1] + 1e-30), b = Math.log(pts[k][1] + 1e-30), cc = Math.log(pts[k + 1][1] + 1e-30), d = a - 2 * b + cc;
    return pts[k][0] + (d !== 0 ? 0.5 * (a - cc) / d : 0) * step;
  };
  const coarse = scan(0, 40, 4), fine = scan(coarse, 6, 1);
  if (Math.abs(fine) > 45) return f;                           // the spectrum disagrees wildly: keep the first estimate
  return at(fine) / h;
}

// NSDF[tau] = 2 * r(tau) / m(tau), r = autocorrelation, m(tau) = sum of x[i]^2 + x[i+tau]^2 over the overlap
function nsdfFFT(x, lags) {
  const n = x.length; let N = 1; while (N < 2 * n) N <<= 1;
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < n; i++) re[i] = x[i];
  fft(re, im, false);
  for (let i = 0; i < N; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; }
  fft(re, im, true);
  const C = new Float64Array(n + 1);                          // C[k] = sum of x[i]^2 for i < k
  for (let i = 0; i < n; i++) C[i + 1] = C[i] + x[i] * x[i];
  const out = new Float32Array(lags + 1), T = C[n];
  for (let tau = 0; tau <= lags && tau < n; tau++) { const m = C[n - tau] + (T - C[tau]); out[tau] = m > 0 ? (2 * re[tau] / N) / m : 0; }
  return out;
}
const fftTables = new Map();
function fft(re, im, inverse) {
  const N = re.length; let t = fftTables.get(N);
  if (!t) {
    const rev = new Uint32Array(N), bits = Math.log2(N), cos = new Float64Array(N / 2), sin = new Float64Array(N / 2);
    for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
    for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / N); sin[i] = Math.sin(2 * Math.PI * i / N); }
    t = { rev, cos, sin }; fftTables.set(N, t);
  }
  const { rev, cos, sin } = t, sg = inverse ? 1 : -1;
  for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let a = re[i]; re[i] = re[j]; re[j] = a; a = im[i]; im[i] = im[j]; im[j] = a; } }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, step = N / size;
    for (let start = 0; start < N; start += size) {
      for (let k = 0, w = 0; k < half; k++, w += step) {
        const wr = cos[w], wi = sg * sin[w], a = start + k, b = a + half;
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
}

// Root-mean-square level, for the volume gate.
export function rms(buf) { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); }
