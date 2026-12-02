// Front-end of the chord detector: one windowed FFT -> (1) peak chroma, (2) global tuning offset, (3) NNLS note activations.
// All four chroma vectors are 12 numbers (C..B): 'all' notes and 'bass' (below about 260 Hz / MIDI 55).
import { fft } from './fft.js';
const M0 = 33, BPS = 3, NB = (100 - M0) * BPS + 1, N0 = 36, N1 = 91, NN = N1 - N0 + 1;   // log-frequency grid (3 bins per semitone) and the notes the dictionary can explain
let DICT = null;
function buildDict({ alpha = 0.72, H = 10, sigma = 0.75 } = {}) {
  const D = []; for (let n = 0; n < NN; n++) { const col = new Float64Array(NB); for (let h = 1; h <= H; h++) { const p = (N0 + n + 12 * Math.log2(h) - M0) * BPS; if (p > NB - 1) break; const a = Math.pow(alpha, h - 1); for (let j = Math.max(0, Math.floor(p - 3 * sigma - 1)); j <= Math.min(NB - 1, Math.ceil(p + 3 * sigma + 1)); j++) col[j] += a * Math.exp(-0.5 * ((j - p) / sigma) ** 2); } D.push(col); }
  const G = []; for (let a = 0; a < NN; a++) { const r = new Float64Array(NN); for (let b = 0; b < NN; b++) { let s = 0; for (let j = 0; j < NB; j++) s += D[a][j] * D[b][j]; r[b] = s; } G.push(r); }
  return { D, G };
}

export function mags(buf) { const n = buf.length, re = new Float64Array(n), im = new Float64Array(n); let e = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)); re[i] = buf[i] * w; e += buf[i] * buf[i]; } fft(re, im, false); const half = n >> 1, mag = new Float64Array(half); for (let k = 0; k < half; k++) mag[k] = Math.hypot(re[k], im[k]); return { mag, rms: Math.sqrt(e / n) }; }
// peak chroma with a local-contrast test (noise humps are not peaks) ; returns {all, bass}
export function peakChroma(mag, n, sr, a4 = 440, o = {}) {
  const half = mag.length, lo = Math.max(2, Math.floor(65 * n / sr)), hi = Math.min(half - 2, Math.ceil(2100 * n / sr));
  const R = o.R || 24, contrast = o.contrast ?? 2.5, pw = o.pw ?? 0.6;
  const pre = new Float64Array(half + 1); for (let k = 0; k < half; k++) pre[k + 1] = pre[k] + mag[k];
  let mx = 0; for (let k = lo; k <= hi; k++) if (mag[k] > mx) mx = mag[k];
  const all = new Float64Array(12), bass = new Float64Array(12); if (mx <= 0) return { all, bass };
  for (let k = lo; k <= hi; k++) {
    if (!(mag[k] > mag[k - 1] && mag[k] >= mag[k + 1]) || mag[k] < 0.02 * mx) continue;
    const a = Math.max(0, k - R), b = Math.min(half, k + R + 1), mu = (pre[b] - pre[a]) / (b - a);
    if (mag[k] < contrast * mu) continue;
    const la = Math.log(mag[k - 1] + 1e-12), lb = Math.log(mag[k] + 1e-12), lc = Math.log(mag[k + 1] + 1e-12), d = la - 2 * lb + lc;
    const kk = k + (d !== 0 ? 0.5 * (la - lc) / d : 0), f = kk * sr / n, m = 69 + 12 * Math.log2(f / a4), r = Math.round(m), off = Math.abs(m - r);
    const w = Math.max(0, 1 - 2.5 * off) * Math.pow(mag[k] / mx, pw) * (f > 1500 ? 1500 / f : 1), pc = ((r % 12) + 12) % 12;
    all[pc] += w; if (f < 260) bass[pc] += w;
  }
  return { all, bass };
}
// global tuning (cents/100 = semitones, -0.5..0.5): circular mean of how far the spectral peaks sit from the nearest semitone
export function tuningOffset(mag, n, sr, a4 = 440) {
  const half = mag.length, lo = Math.max(2, Math.floor(65 * n / sr)), hi = Math.min(half - 2, Math.ceil(1500 * n / sr)), R = 24;
  const pre = new Float64Array(half + 1); for (let k = 0; k < half; k++) pre[k + 1] = pre[k] + mag[k];
  let mx = 0; for (let k = lo; k <= hi; k++) if (mag[k] > mx) mx = mag[k]; let sx = 0, sy = 0, sw = 0; if (mx <= 0) return { off: 0, strength: 0 };
  for (let k = lo; k <= hi; k++) {
    if (!(mag[k] > mag[k - 1] && mag[k] >= mag[k + 1]) || mag[k] < 0.05 * mx) continue; const a = Math.max(0, k - R), b = Math.min(half, k + R + 1), mu = (pre[b] - pre[a]) / (b - a); if (mag[k] < 3 * mu) continue;
    const la = Math.log(mag[k - 1] + 1e-12), lb = Math.log(mag[k] + 1e-12), lc = Math.log(mag[k + 1] + 1e-12), d = la - 2 * lb + lc, kk = k + (d !== 0 ? 0.5 * (la - lc) / d : 0), m = 69 + 12 * Math.log2(kk * sr / n / a4), ang = 2 * Math.PI * (m - Math.round(m)), w = mag[k] / mx;
    sx += w * Math.cos(ang); sy += w * Math.sin(ang); sw += w;
  }
  if (sw <= 0) return { off: 0, strength: 0 }; return { off: Math.atan2(sy, sx) / (2 * Math.PI), strength: Math.hypot(sx, sy) / sw };
}
export function nnls(mag, n, sr, a4 = 440, o = {}) {
  if (!DICT) DICT = buildDict();
  const { D, G } = DICT, half = mag.length, g = new Float64Array(NB);
  for (let j = 0; j < NB; j++) { const m = M0 + j / BPS, f = a4 * Math.pow(2, (m - 69) / 12), lo = f * Math.pow(2, -1 / 72) * n / sr, hi = f * Math.pow(2, 1 / 72) * n / sr; if (hi >= half - 2) break; let v; if (hi - lo < 1) { const k = f * n / sr, k0 = Math.floor(k), t = k - k0; v = mag[k0] * (1 - t) + mag[k0 + 1] * t; } else { v = 0; for (let k = Math.ceil(lo); k <= Math.floor(hi); k++) if (mag[k] > v) v = mag[k]; } g[j] = v; }
  const W = o.whiten || 18, wk = o.wk ?? 1, y = new Float64Array(NB), pre = new Float64Array(NB + 1); for (let j = 0; j < NB; j++) pre[j + 1] = pre[j] + g[j];
  let ymax = 0; for (let j = 0; j < NB; j++) { const a = Math.max(0, j - W), b = Math.min(NB, j + W + 1), mu = (pre[b] - pre[a]) / (b - a); y[j] = Math.max(0, g[j] - wk * mu); if (y[j] > ymax) ymax = y[j]; }
  const all = new Float64Array(12), bass = new Float64Array(12); if (ymax <= 0) return { all, bass, act: null };
  for (let j = 0; j < NB; j++) y[j] /= ymax;
  const dty = new Float64Array(NN); for (let q = 0; q < NN; q++) { let s = 0; const c = D[q]; for (let j = 0; j < NB; j++) s += c[j] * y[j]; dty[q] = s; }
  const x = new Float64Array(NN); for (let q = 0; q < NN; q++) x[q] = 0.05 + dty[q] * 0.02;
  for (let it = 0; it < (o.iters || 40); it++) for (let q = 0; q < NN; q++) { let s = 0; const gr = G[q]; for (let b = 0; b < NN; b++) s += gr[b] * x[b]; x[q] *= dty[q] / (s + 1e-9); }
  for (let q = 0; q < NN; q++) { all[(N0 + q) % 12] += x[q]; if (N0 + q <= 55) bass[(N0 + q) % 12] += x[q]; }
  return { all, bass, act: x };
}
