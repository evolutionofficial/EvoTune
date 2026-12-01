import { describe, it, expect } from 'vitest';
import { DRUMS, analyzeHit, createHitTracker } from '../../src/core/drum.js';

const SR = 48000;
const cents = (a, b) => 1200 * Math.log2(a / b);
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };

// One drum hit: stick click (short noise burst) + the head's modes. The first mode is the note; the others are not harmonic
// (about 1.59x, 2.14x ...) and can be louder, like on a real drum. tau = decay time constant in seconds.
function hit(f, { sec = 0.6, amp = 0.5, tau = 0.12, modes = [[1, 1], [1.59, 0.8], [2.14, 0.5]], click = 0.8, noise = 0 } = {}) {
  const n = Math.round(sec * SR), b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR; let s = 0;
    for (const [r, a] of modes) s += a * Math.exp(-t / (tau / (0.6 + 0.4 * r))) * Math.sin(2 * Math.PI * f * r * t);
    s += click * Math.exp(-t / 0.004) * rnd() * 2;
    b[i] = amp * (s / 2) + noise * rnd();
  }
  return b;
}
function place(total, parts) { const T = new Float32Array(Math.round(total * SR)); for (const [at, w] of parts) for (let i = 0; i < w.length; i++) { const j = Math.round(at * SR) + i; if (j < T.length) T[j] += w[i]; } return T; }
// Feed a timeline to a tracker the way the app does: a frame every ~16.7 ms, buf = the newest 16384 samples (zeros before the start).
function run(T, opts) {
  const tr = createHitTracker(opts), out = [], N = 16384;
  for (let t = 0; t < T.length / SR - 0.001; t += 1 / 60) {
    const s = Math.round(t * SR), buf = new Float32Array(N);
    const from = Math.max(0, s - N); buf.set(T.subarray(from, s), N - (s - from));
    const e = tr.push(buf, SR, t * 1000); if (e) out.push({ t, ...e });
  }
  return out;
}

describe('analyzeHit', () => {
  for (const [id, f] of [['snare', 220], ['snare', 311], ['tom1', 196], ['tom2', 155], ['floor', 110], ['floor', 98], ['kick', 49], ['kick', 62]]) {
    it(`${id} at ${f} Hz within 6 cents (overtones louder than the note)`, () => {
      const d = DRUMS.find((x) => x.id === id), w = hit(f);
      const r = analyzeHit(w.subarray(Math.round(0.02 * SR), Math.round(0.16 * SR)), SR, d);
      expect(r).not.toBeNull();
      expect(Math.abs(cents(r.freq, f))).toBeLessThan(6);
    });
  }
  it('works when the note is the strongest mode too', () => {
    const w = hit(180, { modes: [[1, 1], [1.59, 0.3], [2.14, 0.2]] });
    const r = analyzeHit(w.subarray(900, 900 + 6500), SR, DRUMS[1]);
    expect(Math.abs(cents(r.freq, 180))).toBeLessThan(5);
  });
  it('ignores a loud overtone above when the note is at least 35 % as strong', () => {
    const w = hit(200, { modes: [[1, 0.4], [1.59, 1], [2.14, 0.6]] });
    const r = analyzeHit(w.subarray(900, 900 + 6500), SR, DRUMS[0]);
    expect(Math.abs(cents(r.freq, 200))).toBeLessThan(6);
  });
  it('stays within the drum range: the kick ignores 50/60 Hz-free rumble above and the snare ignores a low thump', () => {
    const w = hit(260, { modes: [[1, 1]] }), th = hit(70, { modes: [[1, 2]], amp: 0.5 });
    const mix = new Float32Array(6500); for (let i = 0; i < mix.length; i++) mix[i] = w[900 + i] + 0.3 * th[900 + i];
    expect(Math.abs(cents(analyzeHit(mix, SR, DRUMS[0]).freq, 260))).toBeLessThan(8);
  });
  it('is not fooled by DC offset or a quiet noisy room', () => {
    const w = hit(150, { noise: 0.004 }), x = w.slice(900, 900 + 6500).map((v) => v + 0.1);
    expect(Math.abs(cents(analyzeHit(x, SR, DRUMS[2]).freq, 150))).toBeLessThan(8);
  });
  it('returns null for noise and for too short a window', () => {
    const z = new Float32Array(6500).map(() => rnd() * 0.2);
    expect(analyzeHit(z, SR, DRUMS[0])).toBeNull();
    expect(analyzeHit(new Float32Array(500), SR, DRUMS[0])).toBeNull();
  });
  it('lists the strongest peaks it saw', () => {
    const w = hit(220), r = analyzeHit(w.subarray(900, 900 + 6500), SR, DRUMS[0]);
    expect(r.peaks.length).toBeGreaterThanOrEqual(2);
    expect(r.peaks.some((p) => Math.abs(cents(p.freq, 220)) < 10)).toBe(true);
  });
  it('works at 44.1 kHz too', () => {
    const sr = 44100, n = 6000, x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = Math.exp(-i / sr / 0.1) * (Math.sin(2 * Math.PI * 173 * i / sr) + 0.9 * Math.sin(2 * Math.PI * 275 * i / sr));
    expect(Math.abs(cents(analyzeHit(x, sr, DRUMS[1]).freq, 173))).toBeLessThan(5);
  });
});

describe('createHitTracker', () => {
  it('reports one hit per strike, about 160 ms later, with the ringing part', () => {
    const T = place(3, [[0.5, hit(220)], [1.6, hit(220)]]), ev = run(T);
    expect(ev.length).toBe(2);
    expect(ev[0].t).toBeGreaterThan(0.6); expect(ev[0].t).toBeLessThan(0.75);
    expect(ev[1].t).toBeGreaterThan(1.7); expect(ev[1].t).toBeLessThan(1.85);
    for (const e of ev) { const r = analyzeHit(e.x, SR, DRUMS[0]); expect(r).not.toBeNull(); expect(Math.abs(cents(r.freq, 220))).toBeLessThan(6); }
  });
  it('catches a soft finger tap', () => {
    const ev = run(place(2, [[0.4, hit(180, { amp: 0.06 })]]));
    expect(ev.length).toBe(1);
    expect(Math.abs(cents(analyzeHit(ev[0].x, SR, DRUMS[1]).freq, 180))).toBeLessThan(8);
  });
  it('counts two hits 400 ms apart as two (a fast roll is not merged)', () => {
    expect(run(place(3, [[0.4, hit(200, { sec: 0.4 })], [0.8, hit(200, { sec: 0.4 })]])).length).toBe(2);
  });
  it('does not trigger on room noise, steady hum or a slowly rising level', () => {
    const T = new Float32Array(3 * SR);
    for (let i = 0; i < T.length; i++) T[i] = 0.002 * rnd() + 0.004 * Math.sin(2 * Math.PI * 60 * i / SR) + 0.02 * (i / T.length) * Math.sin(2 * Math.PI * 100 * i / SR);
    expect(run(T).length).toBe(0);
  });
  it('does not fire again on the tail of a ringing drum', () => {
    expect(run(place(3, [[0.3, hit(130, { sec: 2.5, tau: 0.8 })]])).length).toBe(1);
  });
  it('a longer wait gives the kick a slice long enough for its low note', () => {
    const k = DRUMS.find((d) => d.id === 'kick'), ev = run(place(2, [[0.4, hit(46, { sec: 1, tau: 0.2 })]]), { waitMs: k.wait });
    expect(ev.length).toBe(1);
    expect(Math.abs(cents(analyzeHit(ev[0].x, SR, k).freq, 46))).toBeLessThan(8);
  });
  it('can be reset', () => {
    const tr = createHitTracker(); tr.reset(); expect(tr.push(new Float32Array(16384), SR, 0)).toBeNull();
  });
});
