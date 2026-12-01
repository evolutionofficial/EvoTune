// Chord and key detection from a mix of notes (microphone, so noisy and polyphonic).
// 1. spectrumChroma: FFT -> spectral peaks -> 12 pitch-class energies (a "chromagram")
// 2. templates: every chord is a pitch-class profile that includes the harmonics of its notes, compared by cosine similarity
// 3. createChordAnalyzer: smooths over time, picks the chord with hysteresis, suggests 7ths separately, and tracks the key
// Chord set: major, minor, dim, aug, dominant 7, major 7, minor 7 (nothing beyond a 7th).
import { fft } from './fft.js';

export const QUALITIES = [
  { id: '', name: 'major', iv: [0, 4, 7] },
  { id: 'm', name: 'minor', iv: [0, 3, 7] },
  { id: 'dim', name: 'diminished', iv: [0, 3, 6] },
  { id: 'aug', name: 'augmented', iv: [0, 4, 8] },
  { id: '7', name: 'dominant 7', iv: [0, 4, 7, 10] },
  { id: 'maj7', name: 'major 7', iv: [0, 4, 7, 11] },
  { id: 'm7', name: 'minor 7', iv: [0, 3, 7, 10] },
];
// A 7th chord contains its triad, so it only wins when the 7th note is really there (see SEVENTH_BONUS / the presence check).
const SEVENTH = { '7': 10, 'maj7': 11, 'm7': 10 };

const HARM = [1, 0.5, 0.33, 0.25, 0.2, 0.17];            // how strongly the first six harmonics of a note show up
const HARM_PC = [0, 0, 7, 0, 4, 7];                       // pitch class each of them lands on (semitones above the note)
function profile(root, iv) {
  const v = new Float64Array(12);
  iv.forEach((s, i) => { const w = i === 0 ? 1.15 : 1; HARM.forEach((a, h) => { v[(root + s + HARM_PC[h]) % 12] += w * a; }); });
  let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n); for (let i = 0; i < 12; i++) v[i] /= n;
  return v;
}
const TEMPLATES = [];
for (const q of QUALITIES) for (let r = 0; r < 12; r++) TEMPLATES.push({ root: r, q: q.id, p: profile(r, q.iv) });
const cos = (a, b) => { let s = 0, na = 0; for (let i = 0; i < 12; i++) { s += a[i] * b[i]; na += a[i] * a[i]; } return na > 0 ? s / Math.sqrt(na) : 0; };   // b is unit length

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
    const w = Math.max(0, 1 - 1.4 * off) * Math.pow(mag[k] / mx, 0.6) * (f > 1500 ? 1500 / f : 1);   // off-pitch peaks (noise, inharmonic partials) count less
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

export function createChordAnalyzer(opts = {}) {
  let a4 = opts.a4 || 440, sm = new Float64Array(12), have = false;
  let cur = null, pending = null, pendN = 0, curScore = 0;
  let keyAcc = new Float64Array(12), keyW = 0, quiet = 0;
  const MIN_RMS = opts.minRms || 0.003;

  function push(buf, sr) {
    const { chroma, rms } = spectrumChroma(buf, sr, a4);
    let n = 0; for (const x of chroma) n += x * x; n = Math.sqrt(n);
    if (rms < MIN_RMS || n === 0) { quiet++; return state(); }
    quiet = 0;
    const u = chroma.map((x) => x / n);
    if (!have) { sm = Float64Array.from(u); have = true; } else for (let i = 0; i < 12; i++) sm[i] = 0.68 * sm[i] + 0.32 * u[i];
    for (let i = 0; i < 12; i++) keyAcc[i] = keyAcc[i] * 0.9985 + u[i];
    keyW = keyW * 0.9985 + 1;
    return state();
  }

  // cosine similarity; a 7th chord must actually show its 7th note, a triad is mildly penalised when a 7th is clearly sounding
  function score(t) {
    let sc = cos(sm, t.p);
    const sev = SEVENTH[t.q];
    const tones = Math.max(sm[t.root], sm[(t.root + 7) % 12], sm[(t.root + (t.q === 'm7' ? 3 : 4)) % 12]) || 1e-9;
    if (sev !== undefined) { const r = sm[(t.root + sev) % 12] / tones; sc -= r < 0.45 ? 0.1 * (1 - r / 0.45) : 0; }
    else if (t.q === '' || t.q === 'm') { const r = Math.max(sm[(t.root + 10) % 12], sm[(t.root + 11) % 12]) / tones; sc -= r > 0.5 ? 0.06 * Math.min(1, (r - 0.5) / 0.3) : 0; }
    return sc;
  }

  function state() {
    if (!have) return { chord: null, confidence: 0, candidates: [], suggestion: null, keys: [], silent: true };
    const scored = TEMPLATES.map((t) => ({ root: t.root, q: t.q, score: score(t) })).sort((a, b) => b.score - a.score);
    const best = scored[0];
    // hysteresis: a different chord must beat the current one for 2 updates in a row
    const curNow = cur ? scored.find((s) => s.root === cur.root && s.q === cur.q) : null;
    if (!cur) { cur = { root: best.root, q: best.q }; curScore = best.score; pending = null; }
    else if (best.root === cur.root && best.q === cur.q) { pending = null; curScore = best.score; }
    else if (best.score - curNow.score > 0.04) {
      if (pending && pending.root === best.root && pending.q === best.q) pendN++; else { pending = { root: best.root, q: best.q }; pendN = 1; }
      if (pendN >= (best.root === cur.root ? 4 : 2)) { cur = { root: best.root, q: best.q }; curScore = best.score; pending = null; }
    } else { pending = null; curScore = curNow.score; }
    const curS = scored.find((s) => s.root === cur.root && s.q === cur.q);
    const second = scored.find((s) => !(s.root === cur.root && s.q === cur.q) && !(s.root === cur.root && (SEVENTH[s.q] !== undefined || SEVENTH[cur.q] !== undefined)));
    const conf = Math.max(0, Math.min(1, (curS.score - 0.55) / 0.4)) * Math.max(0.2, Math.min(1, 0.6 + (curS.score - second.score) * 6));
    const suggestion = null;
    return { chord: cur, confidence: conf, candidates: scored.slice(0, 3), suggestion, keys: keys(), silent: quiet > 6 };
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
    resetChord() { cur = null; pending = null; sm = new Float64Array(12); have = false; },
    resetKey() { keyAcc = new Float64Array(12); keyW = 0; },
    get state() { return state(); },
  };
}
