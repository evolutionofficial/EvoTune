import { describe, it, expect } from 'vitest';
import { fft } from '../../src/core/fft.js';
import { LAYOUTS, layout, bandLevels, peak, createRta, logRows, SPEEDS } from '../../src/core/rta.js';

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

const nearest = (lay, f) => lay.centers.reduce((b, c, i) => (Math.abs(Math.log(c / f)) < Math.abs(Math.log(lay.centers[b] / f)) ? i : b), 0);

describe('layouts', () => {
  it('31 is the ISO set and every layout covers 20 Hz to 20 kHz with edges that touch', () => {
    expect(layout(31).centers[17]).toBe(1000);
    for (const n of LAYOUTS) {
      const l = layout(n);
      expect(l.n).toBe(n);
      expect(l.centers[0]).toBeCloseTo(20, 6);
      expect(l.centers[n - 1]).toBeCloseTo(20000, 3);
      for (let i = 0; i < n - 1; i++) expect(l.hi[i]).toBeCloseTo(l.lo[i + 1], 6);
    }
  });
});

describe('bands', () => {
  for (const n of LAYOUTS) {
    const lay = layout(n);
    it(n + ' bands: a 1 kHz sine lands in the band that holds 1 kHz and reads close to its own level (0.5 = -6 dB)', () => {
      const L = bandLevels(spectrum([1000]), SR, N, lay);
      const k = argmax(L);
      expect(lay.lo[k]).toBeLessThanOrEqual(1000);
      expect(lay.hi[k]).toBeGreaterThan(1000);
      expect(L[k]).toBeGreaterThan(-9);
      expect(L[k]).toBeLessThan(-3);
    });
    it(n + ' bands: every test sine from 40 Hz to 12.5 kHz peaks in the band that holds it', () => {
      for (const f of [40, 63, 125, 250, 500, 2000, 4000, 8000, 12500]) {
        const k = argmax(bandLevels(spectrum([f]), SR, N, lay));
        expect(lay.lo[k] * 1.0001).toBeLessThanOrEqual(f * 1.06);
        expect(lay.hi[k] * 1.06).toBeGreaterThanOrEqual(f);
      }
    });
  }
  it('zero-padding the block (a 16384-sample window in a 32768 FFT) gives the same level', () => {
    const W = 16384, P = 32768, re = new Float64Array(P), im = new Float64Array(P);
    for (let i = 0; i < W; i++) re[i] = 0.5 * Math.sin(2 * Math.PI * 1000 * i / SR) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (W - 1)));
    fft(re, im, false);
    const mag = new Float64Array(P / 2 + 1); for (let k = 0; k <= P / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
    const lay = layout(48), L = bandLevels(mag, SR, P, lay, W), k = argmax(L);
    expect(L[k]).toBeGreaterThan(-9);
    expect(L[k]).toBeLessThan(-3);
    expect(Math.abs(peak(mag, SR, P, 20, 20000, W).freq - 1000)).toBeLessThan(0.5);
  });
  it('silence reads very low', () => {
    expect(Math.max(...bandLevels(new Float64Array(N / 2 + 1), SR, N, layout(48)))).toBeLessThan(-100);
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
  const flat = (v) => new Float64Array(48).fill(v);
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

describe('fine rows (curve and spectrogram)', () => {
  for (const f of [40, 440, 1000, 9000, 18000]) it(f + ' Hz sine lands in its row at the right level', () => {
    const rows = logRows(spectrum([f]), SR, N, 256, N), r = argmax(rows), center = 20 * Math.pow(1000, (r + 0.5) / 256);
    expect(Math.abs(Math.log2(center / f))).toBeLessThan(0.05);
    expect(Math.abs(rows[r] - 20 * Math.log10(0.5))).toBeLessThan(1.5);
  });
  it('silence reads very low in every row', () => { const rows = logRows(new Float64Array(N / 2 + 1), SR, N, 256, N); expect(Math.max(...rows)).toBeLessThan(-100); });
});

describe('speeds', () => {
  it('a slow display lets the bars fall more slowly than a fast one', () => {
    const fall = (sp) => { const r = createRta({ n: 1, ...SPEEDS[sp] }); r.push([-20], 0); return r.push([-100], 500).bars[0]; };
    expect(fall('slow')).toBeGreaterThan(fall('med')); expect(fall('med')).toBeGreaterThan(fall('fast'));
  });
  it('set() changes the speed of a running analyser', () => { const r = createRta({ n: 1 }); r.set(SPEEDS.slow); r.push([-20], 0); expect(r.push([-100], 1000).bars[0]).toBeGreaterThan(-35); });
});
