// Chord and key detection from a mix of notes (microphone, so noisy and polyphonic).
// 1. chordfe.js: one FFT -> peak chroma, tuning offset (a detuned guitar still reads right) and NNLS note activations (the harmonics of
//    each note are explained away, so the 3rd harmonic of a major third is not mistaken for a major 7th)
// 2. chordnet.js: a small neural network (trained on synthetic noisy performances) scores every chord (12 roots x 7 qualities)
// 3. createChordAnalyzer: a forward filter over time (chords last a while: evidence from several readings adds up, a change is allowed)
//    gives a probability for every chord; the best one, with its probability as the confidence, is the answer
// Chord set: major, minor, dim, aug, dominant 7, major 7, minor 7 (nothing beyond a 7th).
import { fft } from './fft.js';
import { mags, peakChroma, tuningOffset, nnls } from './chordfe.js';
import { NET } from './chordnet.js';

export const QUALITIES = [
  { id: '', name: 'major', iv: [0, 4, 7] },
  { id: 'm', name: 'minor', iv: [0, 3, 7] },
  { id: 'dim', name: 'diminished', iv: [0, 3, 6] },
  { id: 'aug', name: 'augmented', iv: [0, 4, 8] },
  { id: '7', name: 'dominant 7', iv: [0, 4, 7, 10] },
  { id: 'maj7', name: 'major 7', iv: [0, 4, 7, 11] },
  { id: 'm7', name: 'minor 7', iv: [0, 3, 7, 10] },
];

// Raw pitch-class energies of one buffer (length a power of two, ideally 8192 at 44-48 kHz) + its loudness.
export function spectrumChroma(buf, sr, a4 = 440) {
  const n = buf.length, re = new Float64Array(n), im = new Float64Array(n);
  let e = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)); re[i] = buf[i] * w; e += buf[i] * buf[i]; }
  fft(re, im, false);
  const half = n >> 1, mag = new Float64Array(half);
  for (let k = 0; k < half; k++) mag[k] = Math.hypot(re[k], im[k]);
  const lo = Math.max(2, Math.floor(65 * n / sr)), hi = Math.min(half - 2, Math.ceil(2100 * n / sr));
  let mx = 0; for (let k = lo; k <= hi; k++) if (mag[k] > mx) mx = mag[k];
  const chroma = new Float64Array(12);
  if (mx <= 0) return { chroma, rms: 0 };
  for (let k = lo; k <= hi; k++) {
    if (!(mag[k] > mag[k - 1] && mag[k] >= mag[k + 1]) || mag[k] < 0.03 * mx) continue;      // spectral peaks only
    const a = Math.log(mag[k - 1] + 1e-12), b = Math.log(mag[k] + 1e-12), c = Math.log(mag[k + 1] + 1e-12), d = a - 2 * b + c;
    const kk = k + (d !== 0 ? 0.5 * (a - c) / d : 0), f = kk * sr / n;                      // interpolated peak frequency
    const m = 69 + 12 * Math.log2(f / a4), r = Math.round(m), off = Math.abs(m - r);
    const w = Math.max(0, 1 - 2.5 * off) * Math.pow(mag[k] / mx, 0.6) * (f > 1500 ? 1500 / f : 1);   // off-pitch peaks (noise, inharmonic partials) count less
    chroma[((r % 12) + 12) % 12] += w;
  }
  return { chroma, rms: Math.sqrt(e / n) };
}

const KK_MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function pearson(a, b) {
  const ma = a.reduce((x, y) => x + y, 0) / 12, mb = b.reduce((x, y) => x + y, 0) / 12;
  let s = 0, sa = 0, sb = 0; for (let i = 0; i < 12; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; }
  return sa > 0 && sb > 0 ? s / Math.sqrt(sa * sb) : 0;
}


const STAY = 0.9, GAMMA = 0.4;                        // per reading (about 90 ms): chance a chord goes on, and how much one reading is trusted
const l2 = (v, p) => { const o = new Float64Array(12); let n = 0; for (let i = 0; i < 12; i++) { o[i] = Math.pow(Math.max(0, v[i]), p); n += o[i] * o[i]; } n = Math.sqrt(n) || 1; for (let i = 0; i < 12; i++) o[i] /= n; return o; };
// the network: scores of all 84 chords (root * 7 + quality index) for one set of four chroma vectors
function netScores(feats) {
  const { H, D, W, c, V, b } = NET, S = new Float64Array(84), f = new Float64Array(D), a = new Float64Array(H);
  for (let r = 0; r < 12; r++) {
    for (let j = 0; j < feats.length; j++) for (let i = 0; i < 12; i++) f[j * 12 + i] = feats[j][(i + r) % 12];
    for (let h = 0; h < H; h++) { let z = c[h]; const o = h * D; for (let i = 0; i < D; i++) z += W[o + i] * f[i]; a[h] = Math.tanh(z); }
    for (let q = 0; q < 7; q++) { let s = b[q]; const v = V[q]; for (let h = 0; h < H; h++) s += v[h] * a[h]; S[r * 7 + q] = s; }
  }
  return S;
}
const softmax = (s) => { let m = -1e9; for (const x of s) if (x > m) m = x; let z = 0; const o = new Float64Array(s.length); for (let i = 0; i < s.length; i++) { o[i] = Math.exp(s[i] - m); z += o[i]; } for (let i = 0; i < s.length; i++) o[i] /= z; return o; };

export function createChordAnalyzer(opts = {}) {
  let a4 = opts.a4 || 440, post = new Float64Array(84).fill(1 / 84), have = false, cur = -1, quiet = 0;
  let keyAcc = new Float64Array(12), keyW = 0;
  const MIN_RMS = opts.minRms || 0.0004;                 // very low: noise is rejected by the model, so a quiet speaker across the room still counts

  function push(buf, sr) {
    const n = buf.length, { mag, rms } = mags(buf);
    if (rms < MIN_RMS) { quiet++; return state(); }
    const tu = tuningOffset(mag, n, sr, a4), a4e = a4 * Math.pow(2, tu.off / 12);
    const pk = peakChroma(mag, n, sr, a4e), nn = nnls(mag, n, sr, a4e);
    let tot = 0; for (let i = 0; i < 12; i++) tot += pk.all[i] + nn.all[i]; if (!(tot > 0)) { quiet++; return state(); }
    quiet = 0;
    const p = softmax(netScores([pk.all, pk.bass, nn.all, nn.bass].map((v) => l2(v, NET.p))));
    let sum = 0; for (let k = 0; k < 84; k++) sum += post[k];
    const np = new Float64Array(84); let z = 0;
    for (let k = 0; k < 84; k++) { np[k] = (STAY * post[k] + (1 - STAY) * sum / 84) * Math.pow(p[k], GAMMA); z += np[k]; }
    for (let k = 0; k < 84; k++) post[k] = np[k] / z;
    have = true;
    const u = l2(nn.all, 1);                                 // the key is judged from the long-term pitch-class mix
    for (let i = 0; i < 12; i++) keyAcc[i] = keyAcc[i] * 0.9985 + u[i];
    keyW = keyW * 0.9985 + 1;
    return state();
  }

  function state() {
    if (!have) return { chord: null, confidence: 0, candidates: [], suggestion: null, keys: [], silent: true };
    let best = 0; for (let k = 1; k < 84; k++) if (post[k] > post[best]) best = k;
    if (cur < 0 || post[cur] < 0.8 * post[best]) cur = best;      // a close call keeps the chord on screen (no flicker)
    const order = Array.from(post.keys()).sort((a, b) => post[b] - post[a]).slice(0, 3);
    const mk = (k) => ({ root: (k / 7) | 0, q: QUALITIES[k % 7].id, score: post[k] });
    return { chord: { root: (cur / 7) | 0, q: QUALITIES[cur % 7].id }, confidence: post[cur], candidates: order.map(mk), suggestion: null, keys: keys(), silent: quiet > 6 };
  }

  function keys() {
    if (keyW < 20) return [];                                     // about 2 seconds of sound first
    const v = Array.from(keyAcc), out = [];
    for (let t = 0; t < 12; t++) {
      const maj = KK_MAJ.map((_, i) => KK_MAJ[(i - t + 12) % 12]), min = KK_MIN.map((_, i) => KK_MIN[(i - t + 12) % 12]);
      out.push({ tonic: t, mode: 'major', score: pearson(v, maj) }, { tonic: t, mode: 'minor', score: pearson(v, min) });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 3);
  }

  return {
    push,
    setA4(x) { a4 = x; },
    resetChord() { post = new Float64Array(84).fill(1 / 84); have = false; cur = -1; },
    resetKey() { keyAcc = new Float64Array(12); keyW = 0; },
    get state() { return state(); },
  };
}
