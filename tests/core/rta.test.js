import { describe, it, expect } from 'vitest';
import { fft } from '../../src/core/fft.js';
import { CENTERS, NB, edges, bandLevels, peak, createRta } from '../../src/core/rta.js';

const SR = 48000, N = 16384;
function spectrum(freqs, amp = 0.5) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let v = 0; for (const f of freqs) v += amp * Math.sin(2 * Math.PI * f * i / SR);
    re[i] = v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)));
  }
  fft(re, im, false);
  const mag = new Float64Array(N / 2 + 1); for (let k = 0; k <= N / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
  return mag;
}
const argmax = (a) => a.reduce((b, v, i) => (v > a[b] ? i : b), 0);

describe('bands', () => {
  it('28 bands from 31.5 Hz to 16 kHz, each edge touching the next', () => {
    expect(NB).toBe(28);
    for (let i = 0; i < NB - 1; i++) expect(Math.abs(edges(i)[1] / edges(i + 1)[0] - 1)).toBeLessThan(0.03);
  });
  it('a 1 kHz sine lands in the 1 kHz band and reads close to its own level (0.5 = -6 dB)', () => {
    const L = bandLevels(spectrum([1000]), SR, N);
    expect(CENTERS[argmax(L)]).toBe(1000);
    expect(L[argmax(L)]).toBeGreaterThan(-8);
    expect(L[argmax(L)]).toBeLessThan(-4);
  });
  it('every band finds its own sine, from 40 Hz to 12.5 kHz', () => {
    for (const f of [40, 63, 125, 250, 500, 2000, 4000, 8000, 12500]) {
      expect(CENTERS[argmax(bandLevels(spectrum([f]), SR, N))]).toBe(f);
    }
  });
  it('silence reads very low', () => {
    expect(Math.max(...bandLevels(new Float64Array(N / 2 + 1), SR, N))).toBeLessThan(-100);
  });
});

describe('peak', () => {
  it('finds the frequency of the strongest sine to a fraction of a Hz', () => {
    const p = peak(spectrum([1234.5, 300], 0.4), SR, N);
    expect(Math.abs(p.freq - 1234.5)).toBeLessThan(1);
    const q = peak(spectrum([1234.5, 300], 0.4).map((v, k) => v), SR, N, 100, 600);
    expect(Math.abs(q.freq - 300)).toBeLessThan(1);
  });
  it('returns null for silence', () => {
    expect(peak(new Float64Array(N / 2 + 1), SR, N)).toBeNull();
  });
});

describe('createRta', () => {
  const flat = (v) => new Float64Array(NB).fill(v);
  it('bars rise at once and fall slowly', () => {
    const r = createRta({ fallDb: 20 });
    r.push(flat(-20), 0);
    let o = r.push(flat(-100), 500);
    expect(o.bars[0]).toBeCloseTo(-30, 6);
  });
  it('peaks hold, then fall', () => {
    const r = createRta({ holdMs: 1000, peakFall: 10, fallDb: 1000 });
    r.push(flat(-10), 0);
    let o = r.push(flat(-90), 500);
    expect(o.peaks[0]).toBeCloseTo(-10, 6);
    o = r.push(flat(-90), 2000);
    expect(o.peaks[0]).toBeLessThan(-10);
  });
  it('freeze keeps the picture and reset drops the peaks to the bars', () => {
    const r = createRta({ fallDb: 1000 });
    r.push(flat(-10), 0);
    r.freeze(true);
    expect(r.push(flat(-90), 100).bars[0]).toBeCloseTo(-10, 6);
    r.freeze(false);
    r.push(flat(-90), 200);
    r.push(flat(-90), 400);
    r.reset();
    expect(r.push(flat(-90), 500).peaks[0]).toBeCloseTo(-90, 6);
  });
});
