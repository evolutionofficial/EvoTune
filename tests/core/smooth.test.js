import { describe, it, expect } from 'vitest';
import { createPitchSmoother } from '../../src/core/smooth.js';

let seed = 3; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const std = (a) => { const m = a.reduce((x, y) => x + y) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };

describe('pitch smoother', () => {
  it('settles a jittery reading (+-10 cents) to under 2 cents of wobble', () => {
    const s = createPitchSmoother(); const out = [];
    for (let i = 0; i < 120; i++) out.push(s.update(28 + 0.1 * rnd()) * 100);
    expect(std(out.slice(40))).toBeLessThan(2);
    expect(Math.abs(out[119] - 2800)).toBeLessThan(3);
  });
  it('locks a new note within 3 readings', () => {
    const s = createPitchSmoother(); for (let i = 0; i < 30; i++) s.update(40);
    const out = []; for (let i = 0; i < 6; i++) out.push(s.update(45));
    expect(Math.abs(out[3] - 45)).toBeLessThan(0.05);
  });
  it('one stray reading (octave glitch) does not move the note', () => {
    const s = createPitchSmoother(); for (let i = 0; i < 30; i++) s.update(40);
    const v = s.update(52); expect(Math.abs(v - 40)).toBeLessThan(0.05);
  });
  it('follows a peg turn: 30 cents over one second', () => {
    const s = createPitchSmoother(); let v; for (let i = 0; i < 60; i++) v = s.update(40 + 0.3 * (i / 59));
    expect(Math.abs(v - 40.3)).toBeLessThan(0.11);   // design: lags at most ~10 cents behind a moving peg
  });
});
