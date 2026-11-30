// McLeod Pitch Method (MPM) with parabolic interpolation. Pure function, no browser APIs,
// so the same code can run in an AudioWorklet, a test, or a later native port.
// detectPitch(buf, sampleRate, {minHz, maxHz, threshold}) -> { freq, clarity } | null
export function detectPitch(buf, sr, opts = {}) {
  const minHz = opts.minHz || 50, maxHz = opts.maxHz || 1200, k = opts.threshold || 0.9;
  const n = buf.length;
  const minLag = Math.max(2, Math.floor(sr / maxHz));
  const maxLag = Math.min(n - 2, Math.ceil(sr / minHz));
  if (maxLag <= minLag + 2) return null;
  // Normalised square difference function (NSDF)
  const nsdf = new Float32Array(maxLag + 2);
  for (let tau = 0; tau <= maxLag + 1 && tau < n; tau++) {
    let acf = 0, m = 0;
    for (let i = 0; i < n - tau; i++) { acf += buf[i] * buf[i + tau]; m += buf[i] * buf[i] + buf[i + tau] * buf[i + tau]; }
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
  }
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
  return { freq: sr / lag, clarity: Math.min(1, b - 0.25 * d * shift * shift) };
}

// Root-mean-square level, for the volume gate.
export function rms(buf) { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); }
