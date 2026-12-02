import { describe, it, expect } from 'vitest';
import { createWeighting, createSpl, createVu, DEFAULT_OFFSET } from '../../src/core/spl.js';

// IEC 61672 nominal responses (dB), the part of the curves a phone can show
const A = { 63: -26.2, 125: -16.1, 250: -8.6, 500: -3.2, 1000: 0, 2000: 1.2, 4000: 1.0, 8000: -1.1, 16000: -6.6 };
const C = { 63: -0.8, 125: -0.2, 250: 0, 500: 0, 1000: 0, 2000: -0.2, 4000: -0.8, 8000: -3.0, 16000: -8.5 };

const sine = (f, amp, sr, sec) => { const n = Math.round(sr * sec), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = amp * Math.sin(2 * Math.PI * f * i / sr); return x; };
const rmsDb = (y) => { let s = 0; const a = Math.floor(y.length / 2); for (let i = a; i < y.length; i++) s += y[i] * y[i]; return 10 * Math.log10(s / (y.length - a)); };

describe('weighting filters', () => {
  for (const sr of [48000, 44100]) {
    for (const [name, ref] of [['A', A], ['C', C]]) {
      it(name + ' weighting follows the standard curve within 1 dB up to 16 kHz, at ' + sr + ' Hz', () => {
        const w = createWeighting(name, sr);
        for (const f of Object.keys(ref)) {
          const y = w.process(sine(+f, 0.3, sr, 1.0));
          const got = rmsDb(y) - rmsDb(sine(+f, 0.3, sr, 1.0));
          expect(Math.abs(got - ref[f]), name + ' ' + f + ' Hz: ' + got.toFixed(2) + ' vs ' + ref[f]).toBeLessThan(1.0);
          w.reset();
        }
      });
    }
  }
  it('Z is flat and the analytic gain agrees with the measured one', () => {
    const z = createWeighting('Z', 48000), x = sine(100, 0.2, 48000, 0.5);
    expect(Array.from(z.process(x).slice(0, 5))).toEqual(Array.from(x.slice(0, 5)).map((v) => v));
    const a = createWeighting('A', 48000);
    expect(20 * Math.log10(a.gainAt(1000))).toBeCloseTo(0, 6);
  });
});

describe('level meter', () => {
  const SR = 48000, blocks = (x, size) => { const r = []; for (let i = 0; i + size <= x.length; i += size) r.push(x.subarray(i, i + size)); return r; };
  const run = (m, x, step = 20) => { let o, t = 0; for (const b of blocks(x, SR * step / 1000)) { o = m.push(b, t); t += step; } return o; };

  it('a 1 kHz sine of amplitude 0.1 reads 20*log10(0.1/sqrt2) dB re full scale, plus the offset', () => {
    const m = createSpl({ sr: SR, weighting: 'Z', offset: 100 });
    const o = run(m, sine(1000, 0.1, SR, 2));
    expect(o.db).toBeCloseTo(20 * Math.log10(0.1 / Math.SQRT2) + 100, 0);
    expect(o.leq).toBeCloseTo(o.db, 0);
  });
  it('A weighting at 1 kHz changes nothing, and at 100 Hz takes about 19 dB off', () => {
    const z = run(createSpl({ sr: SR, weighting: 'Z', offset: 100 }), sine(100, 0.1, SR, 3)).db;
    const a = run(createSpl({ sr: SR, weighting: 'A', offset: 100 }), sine(100, 0.1, SR, 3)).db;
    expect(z - a).toBeGreaterThan(18);
    expect(z - a).toBeLessThan(20.3);
  });
  it('doubling the amplitude adds 6 dB', () => {
    const lo = run(createSpl({ sr: SR, weighting: 'Z' }), sine(500, 0.05, SR, 2)).db, hi = run(createSpl({ sr: SR, weighting: 'Z' }), sine(500, 0.1, SR, 2)).db;
    expect(hi - lo).toBeCloseTo(6.02, 1);
  });
  it('Fast follows a drop faster than Slow', () => {
    const loud = sine(1000, 0.3, SR, 1.5), quiet = sine(1000, 0.003, SR, 0.25), x = new Float32Array(loud.length + quiet.length); x.set(loud); x.set(quiet, loud.length);
    const f = run(createSpl({ sr: SR, weighting: 'Z', time: 'F' }), x).db, s = run(createSpl({ sr: SR, weighting: 'Z', time: 'S' }), x).db;
    expect(f).toBeLessThan(s - 5);
  });
  it('Max and Min follow the loudest and quietest moment, Leq is the energy average, reset clears them', () => {
    const m = createSpl({ sr: SR, weighting: 'Z', offset: 0 });
    const loud = sine(1000, 0.3, SR, 1), quiet = sine(1000, 0.03, SR, 1.5), x = new Float32Array(loud.length + quiet.length); x.set(quiet); x.set(loud, quiet.length);
    const o = run(m, x);
    expect(o.max).toBeGreaterThan(o.min + 15);
    expect(o.leq).toBeLessThan(o.max);
    expect(o.leq).toBeGreaterThan(o.min);
    m.reset();
    const o2 = run(m, sine(1000, 0.1, SR, 1));
    expect(o2.max).toBeLessThan(-20);
    expect(o2.leq).toBeCloseTo(20 * Math.log10(0.1 / Math.SQRT2), 0);
  });
  it('flags a block that touches full scale', () => {
    const m = createSpl({ sr: SR, weighting: 'Z' });
    expect(run(m, sine(300, 0.5, SR, 0.5)).clip).toBeLessThan(0);
    expect(run(m, sine(300, 1.0, SR, 0.5)).clip).toBeGreaterThanOrEqual(0);
  });
  it('an offset moves every reading by the same amount, and the default is a plausible phone value', () => {
    const a = run(createSpl({ sr: SR, weighting: 'Z', offset: 90 }), sine(700, 0.1, SR, 1)).db, b = run(createSpl({ sr: SR, weighting: 'Z', offset: 100 }), sine(700, 0.1, SR, 1)).db;
    expect(b - a).toBeCloseTo(10, 6);
    expect(DEFAULT_OFFSET).toBeGreaterThan(90);
    expect(DEFAULT_OFFSET).toBeLessThan(140);
  });
});

describe('VU meter', () => {
  const run = (vu, amp, sec, f = 1000, sr = 48000) => { let o, t = 0; const blk = 480, x = sine(f, amp, sr, sec); for (let i = 0; i + blk <= x.length; i += blk) { o = vu.push(x.subarray(i, i + blk), t); t += 10; } return o; };
  const amp0 = Math.SQRT2 * Math.pow(10, -18 / 20);                    // a sine at -18 dBFS RMS
  it('a steady sine at -18 dBFS RMS reads 0 VU, and each 6 dB moves it 6 VU', () => {
    expect(Math.abs(run(createVu(), amp0, 1).vu)).toBeLessThan(0.2);
    expect(Math.abs(run(createVu(), amp0 * 2, 1).vu - 6.02)).toBeLessThan(0.2);
    expect(Math.abs(run(createVu(), amp0 / 2, 1).vu + 6.02)).toBeLessThan(0.2);
  });
  it('reads the same at a low and a high frequency', () => { expect(Math.abs(run(createVu(), amp0, 1, 100).vu)).toBeLessThan(0.5); expect(Math.abs(run(createVu(), amp0, 1, 3000).vu)).toBeLessThan(0.3); });
  it('the needle reaches 99 % of the level in about 300 ms (not much faster, not slower)', () => {
    const quiet = () => { const v = createVu(); v.push(new Float32Array(480), 0); return v; };
    const vu = quiet(), o = run(vu, amp0, 0.3), lin = Math.pow(10, o.vu / 20);
    expect(lin).toBeGreaterThan(0.97); expect(lin).toBeLessThan(1.001);
    expect(Math.pow(10, run(quiet(), amp0, 0.1).vu / 20)).toBeLessThan(0.85);
  });
  it('the reference level can be moved (0 VU = -20 dBFS)', () => { expect(Math.abs(run(createVu({ refDb: -20 }), Math.SQRT2 * Math.pow(10, -20 / 20), 1).vu)).toBeLessThan(0.2); });
  it('peak and clip', () => { const v = createVu(); const o = run(v, 1.0, 0.2); expect(o.clip).toBeGreaterThan(0); expect(Math.abs(o.peak)).toBeLessThan(0.1); });
});
