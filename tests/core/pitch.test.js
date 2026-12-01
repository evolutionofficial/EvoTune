import { describe, it, expect } from 'vitest';
import { detectPitch } from '../../src/core/pitch.js';
import { nearestNote, noteName } from '../../src/core/notes.js';

const SR = 48000;
const tone = (f, n = 4096, harm = [1, 0.5, 0.3]) => {
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = harm.reduce((s, a, h) => s + a * Math.sin(2 * Math.PI * f * (h + 1) * i / SR), 0) * 0.3;
  return b;
};

describe('detectPitch', () => {
  for (const [name, f, lo, hi, n] of [['E1 bass', 41.2, 30, 400, 8192], ['E2 guitar', 82.41, 60, 800, 4096], ['A4', 440, 60, 1200, 4096], ['C6', 1046.5, 60, 1400, 4096]]) {
    it(`${name} within 2 cents`, () => {
      const r = detectPitch(tone(f, n), SR, { minHz: lo, maxHz: hi });
      expect(r).not.toBeNull();
      expect(Math.abs(1200 * Math.log2(r.freq / f))).toBeLessThan(2);
    });
  }
  it('finds the fundamental when the 2nd harmonic is stronger', () => {
    const r = detectPitch(tone(110, 4096, [0.4, 1, 0.3]), SR, { minHz: 60, maxHz: 800 });
    expect(Math.abs(1200 * Math.log2(r.freq / 110))).toBeLessThan(5);
  });
  it('returns null or low clarity for silence/noise', () => {
    const z = new Float32Array(4096);
    expect(detectPitch(z, SR)).toBeNull();
  });
  it('names notes', () => {
    expect(nearestNote(440).name).toBe('A');
    expect(nearestNote(277.18).name).toBe('C#');
  });
  it('spells accidentals as the user prefers', () => {
    expect(nearestNote(277.18, 440, { mode: 'flat' }).name).toBe('Db');
    const custom = { mode: 'custom', custom: { 1: '#', 3: 'b', 6: '#', 8: '#', 10: 'b' } };
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((p) => noteName(p, custom)).join(' '))
      .toBe('C C# D Eb E F F# G G# A Bb B');
    expect(noteName(10, { mode: 'flat' })).toBe('Bb');
    expect(noteName(10)).toBe('A#');
  });
});

import { PRESETS, applyOffsets, nearestString, windowFor } from '../../src/core/tunings.js';
import { midiToFreq } from '../../src/core/notes.js';

// Plucked-string-like: weak fundamental on low strings (2nd/3rd harmonic stronger), slow decay
// B = stiffness: partial h sits at f*h*sqrt(1+B*h*h), i.e. a little sharp, like a real string (B ~ 0.0003 for a guitar)
const pluck = (f, n, B = 0.0003) => { const b = new Float32Array(n); for (let i = 0; i < n; i++) { const d = Math.exp(-i / SR * 2); let s = 0; for (let h = 1; h <= 6; h++) s += (h === 1 ? 0.4 : 1 / h) * Math.sin(2 * Math.PI * f * h * Math.sqrt(1 + B * h * h) * i / SR); b[i] = 0.3 * d * s; } return b; };

describe('string tunings', () => {
  for (const mode of ['guitar', 'bass']) {
    for (const p of PRESETS[mode]) {
      it(`${mode} ${p.name}: every string (stiff, like a real one) within 3 cents and mapped to itself`, () => {
        const win = windowFor(p.strings);
        for (const m of p.strings) {
          const f = midiToFreq(m);
          const r = detectPitch(pluck(f, win), SR, { minHz: mode === 'bass' ? 28 : 45, maxHz: mode === 'bass' ? 400 : 700, refine: true });
          expect(r, `string ${m}`).not.toBeNull();
          expect(Math.abs(1200 * Math.log2(r.freq / f)), `string ${m}`).toBeLessThan(3);
          const ns = nearestString(69 + 12 * Math.log2(r.freq / 440), p.strings);
          expect(p.strings[ns.idx]).toBe(m);
        }
      });
    }
  }
  it('offsets make a custom tuning and cents are relative to the nearest string', () => {
    const s = applyOffsets(PRESETS.guitar[0].strings, [-2, 0, 0, 0, 0, 0]);
    expect(s[0]).toBe(38);
    const r = nearestString(45.3, s); expect(r.idx).toBe(1); expect(Math.round(r.cents)).toBe(30);
  });
});

describe('inharmonic strings', () => {
  it('without refining, a stiff E2 reads about 10 cents sharp (the problem)', () => {
    const r = detectPitch(pluck(82.407, 4096), SR, { minHz: 45, maxHz: 700 });
    expect(1200 * Math.log2(r.freq / 82.407)).toBeGreaterThan(3);
  });
  it('with refining, E2 is within 2 cents', () => {
    const r = detectPitch(pluck(82.407, 4096), SR, { minHz: 45, maxHz: 700, refine: true });
    expect(Math.abs(1200 * Math.log2(r.freq / 82.407))).toBeLessThan(2);
  });
});
