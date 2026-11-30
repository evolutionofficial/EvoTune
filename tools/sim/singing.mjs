// Synthetic singing, to tune the vocal tracker without a singer in the room.
// Vowel-like spectrum (formants make the fundamental weak on low notes), jitter, shimmer, breath noise,
// onsets, glides between notes and vibrato.
import { detectPitch, rms } from '../../src/core/pitch.js';
import { createVocalTracker } from '../../src/core/vocal.js';
import { freqToMidi, midiToFreq } from '../../src/core/notes.js';

export const SR = 48000;
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const FORMANTS = [[700, 110, 1], [1150, 130, 0.7], [2600, 200, 0.3]];
const amp = (f) => FORMANTS.reduce((s, [c, w, g]) => s + g * Math.exp(-(((f - c) / w) ** 2)), 0.08);

// notes: [{midi, ms}] -> Float32Array signal; returns { sig, marks:[{start,end,midi}] }
export function sing(notes, { vib = 25, level = 0.03, noise = 0.003, breath = 0.2, glide = 50 } = {}) {
  let total = notes.reduce((s, n) => s + n.ms, 0) + 400;
  const N = Math.floor(SR * total / 1000), sig = new Float32Array(N), marks = [];
  let t0 = 200, ph = 0, prev = notes[0].midi;
  for (const nt of notes) {
    const a = Math.floor(SR * t0 / 1000), b = Math.floor(SR * (t0 + nt.ms) / 1000);
    marks.push({ start: t0, end: t0 + nt.ms, midi: nt.midi });
    for (let i = a; i < b && i < N; i++) {
      const t = (i - a) / SR * 1000;
      let m = nt.midi; if (t < glide) m = prev + (nt.midi - prev) * (t / glide);
      m += (vib / 100) * Math.sin(2 * Math.PI * 5.5 * (i / SR)) * Math.min(1, t / 150) + 0.04 * (rnd() - 0.5);
      const f = midiToFreq(m); ph += 2 * Math.PI * f / SR;
      let s = 0; for (let h = 1; h * f < 5000; h++) s += Math.sin(h * ph) * amp(h * f) / h ** 0.5;
      const env = Math.min(1, t / 30) * Math.min(1, (t0 + nt.ms - 1000 * i / SR) / 25) ;
      sig[i] = level * env * s * (1 + 0.05 * (rnd() - 0.5)) + breath * level * 0.3 * (rnd() * 2 - 1);
    }
    prev = nt.midi; t0 += nt.ms;
  }
  for (let i = 0; i < N; i++) sig[i] += noise * (rnd() * 2 - 1);
  return { sig, marks };
}

// Run detector+tracker like the app does (60 fps, window = last `win` samples)
export function runApp(sig, { win = 4096, clarityMin = 0.6, gate = 0.0012, minHz = 70, maxHz = 1100, tracker } = {}) {
  const out = []; const tr = tracker || createVocalTracker({ autoLock: false });
  for (let t = 0; t * 48 + win < sig.length; t += 16) {
    const end = Math.floor(t * 48) + win, b = sig.subarray(end - win, end);
    let r = null; if (rms(b) > gate) { r = detectPitch(b, SR, { minHz, maxHz }); if (r && r.clarity < clarityMin) r = null; }
    const st = tr.update(t + win / 48, r ? freqToMidi(r.freq) : null, r ? r.clarity : 0);
    out.push({ t: t + win / 48, st, raw: r ? freqToMidi(r.freq) : null });
  }
  return out;
}

export function score(out, marks) {
  let ok = 0, seen = 0, rawOk = 0, rawN = 0, lat = [], wrong = 0, frames = 0;
  for (const m of marks) {
    const a = m.start + (m.end - m.start) * 0.6, fr = out.filter((o) => o.t >= a && o.t < m.end);
    if (!fr.length) continue; seen++;
    const good = fr.filter((o) => o.st.midi === m.midi).length / fr.length;
    if (good >= 0.7) ok++;
    const lateFr = fr.filter((o) => o.t >= m.start + (m.end - m.start) * 0.75); for (const o of lateFr) { frames++; if (o.st.midi != null && o.st.midi !== m.midi) wrong++; }
    for (const o of fr) { if (o.raw != null) { rawN++; if (Math.abs(o.raw - m.midi) < 0.5) rawOk++; } }
    const first = out.find((o) => o.t >= m.start && o.st.midi === m.midi && o.st.status !== 'listening'); if (first) lat.push(first.t - m.start);
  }
  lat.sort((a, b) => a - b);
  return { notes: seen, trackerOk: ok, wrongFramesPct: frames ? +(100 * wrong / frames).toFixed(1) : 0, medLatencyMs: lat[lat.length >> 1] };
}
