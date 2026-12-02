import { describe, it, expect } from 'vitest';
import { BANK_LEVEL, CEILING, KNEE, bankGain, softCurve } from '../../src/core/loud.js';
describe('loud output', () => {
  it('every sound bank has a level multiplier', () => {
    for (const f of ['gtr_acoustic', 'gtr_electric', 'bass', 'piano', 'pad', 'strings', 'brass', 'synth']) expect(BANK_LEVEL[f]).toBeGreaterThan(1);
  });
  it('bankGain multiplies the bank gain and falls back to it for an unknown file', () => {
    expect(bankGain('piano', { gain: 0.272 })).toBeCloseTo(0.272 * BANK_LEVEL.piano, 6);
    expect(bankGain('other', { gain: 0.5 })).toBe(0.5);
  });
  it('the soft ceiling never passes CEILING, is odd-symmetric and untouched below the knee', () => {
    const c = softCurve(2049);
    expect(Math.max(...c)).toBeLessThanOrEqual(CEILING + 1e-6);
    expect(c[0]).toBeCloseTo(-c[2048], 6);
    const i = 1024 + 100, x = (i / 2048) * 2 - 1;
    expect(c[i] / x).toBeCloseTo(1, 6);
    expect(KNEE).toBeLessThan(CEILING);
  });
});
