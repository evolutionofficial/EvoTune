import { describe, it, expect } from 'vitest';
import { createSourceClassifier } from '../../src/core/source.js';
import { detectPitch, rms } from '../../src/core/pitch.js';
import { freqToMidi, midiToFreq } from '../../src/core/notes.js';
import { sing } from '../../tools/sim/singing.mjs';

const SR = 48000;
// Feed a signal through the same chain as the app: short (512) level + pitch every 16 ms. Returns the decisions.
function decisions(sig) {
  const sc = createSourceClassifier(), out = [];
  for (let i = 4096; i < sig.length; i += 768) {
    const w = sig.subarray(i - 4096, i), r = detectPitch(w, SR, { minHz: 28, maxHz: 1500 });
    const d = sc.update(i / 48, rms(sig.subarray(i - 512, i)), r && r.clarity > 0.6 ? freqToMidi(r.freq) : null);
    if (d) out.push(d);
  }
  return out;
}
// plucked string: instant attack, exponential decay (rate in 1/s), a few harmonics
function pluck(midi, ms, { rate = 3, level = 0.2 } = {}) {
  const f = midiToFreq(midi), n = Math.floor(SR * (ms + 400) / 1000), b = new Float32Array(n);
  const t0 = Math.floor(SR * 0.2);
  for (let i = t0; i < n; i++) { const t = (i - t0) / SR; let s = 0; for (let h = 1; h <= 6; h++) s += (h === 1 ? 0.5 : 1 / h) * Math.sin(2 * Math.PI * f * h * i / SR); b[i] = level * Math.exp(-rate * t) * Math.min(1, t / 0.004) * s; }
  return b;
}

describe('source classifier', { timeout: 120000 }, () => {
  for (const [name, midi, rate] of [['guitar A2', 45, 3], ['guitar E4', 64, 4], ['bass E1', 28, 1.2], ['bass A1 slow decay', 33, 0.8]]) {
    it(`${name} is a string`, () => {
      const d = decisions(pluck(midi, 1500, { rate }));
      expect(d.length).toBe(1); expect(d[0].kind, JSON.stringify(d[0])).toBe('string');
    });
  }
  for (const [name, lo, hi] of [['male voice', 45, 62], ['female voice', 57, 76]]) {
    it(`${name} sung notes are a voice`, () => {
      const notes = []; let m = lo + 4; for (let i = 0; i < 8; i++) { m = Math.max(lo, Math.min(hi, m + [3, -2, 4, -5, 2, 1, -3, 5][i])); notes.push({ midi: m, ms: 700 }); }
      // separate phrases with a pause between them, as a singer breathes
      const parts = [0, 3, 6].map((k) => sing(notes.slice(k, k + 3), { level: 0.04 }).sig), gap = new Float32Array(Math.floor(SR * 0.5));
      const sig = new Float32Array(parts.reduce((a, p) => a + p.length + gap.length, 0)); let o = 0; for (const p of parts) { sig.set(p, o); o += p.length + gap.length; }
      const d = decisions(sig);
      expect(d.length).toBe(3);
      expect(d.filter((x) => x.kind === 'voice').length, JSON.stringify(d.map((x) => x.kind))).toBe(d.length);
    });
  }
  it('a quiet room is not an event', () => { expect(decisions(new Float32Array(SR * 2).map(() => 0.001 * (Math.random() * 2 - 1))).length).toBe(0); });
});
