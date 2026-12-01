import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

execFileSync('node', ['tools/build-embed.mjs']);
const ctx = { window: {}, performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, clearTimeout, clearInterval, setTimeout, setInterval };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync('dist/evotune-vocal.js', 'utf8'), ctx);
const { EvoTuneVocal } = ctx.window;
const SR = 48000;
const sine = (hz, n = 4096, amp = 0.3) => Float32Array.from({ length: n }, (_, i) => amp * (Math.sin(2 * Math.PI * hz * i / SR) + 0.3 * Math.sin(4 * Math.PI * hz * i / SR)));
const run = (T, hz, ms = 600, amp) => { let u; for (let t = 0; t <= ms; t += 20) u = T.process(sine(hz, 4096, amp), SR, t); return u; };

describe('embedded vocal engine', () => {
  it('exposes a global and no microphone is needed to test it', () => { expect(typeof EvoTuneVocal.create).toBe('function'); });
  it('names a sung A3 (220 Hz) and is in tune', () => {
    const u = run(EvoTuneVocal.create(), 220);
    expect(u.name + u.octave).toBe('A3'); expect(Math.abs(u.cents)).toBeLessThan(5); expect(u.state).toBe('tracking'); expect(u.ok).toBe(true);
  });
  it('shows how many cents sharp', () => {
    const u = run(EvoTuneVocal.create(), 220 * Math.pow(2, 30 / 1200));
    expect(u.name + u.octave).toBe('A3'); expect(u.cents).toBeGreaterThan(24); expect(u.cents).toBeLessThan(36); expect(u.ok).toBe(false);
  });
  it('follows A4 and the sharps/flats choice', () => {
    const T = EvoTuneVocal.create({ a4: 432, spell: 'flat' });
    expect(run(T, 432 * Math.pow(2, 1 / 12)).name).toBe('Bb');
    const S = EvoTuneVocal.create({ spell: 'sharp' });
    expect(run(S, 466.16).name).toBe('A#');
  });
  it('silence is listening; after a note it holds the last one (dimmed), then clears', () => {
    const T = EvoTuneVocal.create(); run(T, 220, 600);
    const quiet = new Float32Array(4096);
    let u = T.process(quiet, SR, 1000); expect(u.state).toBe('held'); expect(u.name).toBe('A');
    u = T.process(quiet, SR, 6000); expect(u.state).toBe('listening'); expect(u.name).toBe('');
  });
  it('noise alone gives no note', () => {
    const T = EvoTuneVocal.create(); let u; let s = 1;
    for (let t = 0; t < 800; t += 20) u = T.process(Float32Array.from({ length: 4096 }, () => { s = (s * 16807) % 2147483647; return (s / 2147483647 - 0.5) * 0.2; }), SR, t);
    expect(u.name).toBe('');
  });
  it('stop() does not throw before start()', () => { expect(() => EvoTuneVocal.create().stop()).not.toThrow(); });
});
