import { describe, it, expect } from 'vitest';
import { createVocalTracker } from '../../src/core/vocal.js';

// feed frames every 16 ms; fn(t) -> midi (float) or null
function run(tr, fn, ms, t0 = 0) { let r; for (let t = t0; t < t0 + ms; t += 16) { const m = fn(t - t0); r = tr.update(t, m, m == null ? 0 : 0.95); } return r; }
const steady = (m) => () => m;
const vib = (m, cents = 40, hz = 5.5) => (t) => m + (cents / 100) * Math.sin(2 * Math.PI * hz * t / 1000);

describe('vocal tracker', () => {
  it('silence stays listening', () => { expect(run(createVocalTracker(), () => null, 1000).status).toBe('listening'); });
  it('steady note is found and auto-locks', () => {
    const tr = createVocalTracker(); const r = run(tr, steady(60.1), 1200);
    expect(r.status).toBe('locked'); expect(r.midi).toBe(60); expect(r.confidence).toBeGreaterThan(80);
  });
  it('is not locked before it is stable', () => {
    const tr = createVocalTracker(); const r = run(tr, steady(60), 300);
    expect(r.status).not.toBe('locked');
  });
  it('vibrato (+-40 cents) does not change the note', () => {
    const tr = createVocalTracker({ autoLock: false }); const seen = new Set();
    let r; for (let t = 0; t < 2000; t += 16) { r = tr.update(t, vib(64)(t), 0.95); if (r.midi != null) seen.add(r.midi); }
    expect([...seen]).toEqual([64]); expect(r.status).toBe('tracking');
  });
  it('a slide between notes is unsure and does not lock', () => {
    const tr = createVocalTracker();
    run(tr, steady(60), 150);
    const r = run(tr, (t) => 60 + 3 * (t / 500), 500, 150);        // 3 semitones in 0.5 s
    expect(r.status).not.toBe('locked');
  });
  it('switches to a new note only after it holds', () => {
    const tr = createVocalTracker({ autoLock: false });
    run(tr, steady(60), 600);
    const mid = run(tr, steady(62), 80, 600);        // brief
    expect(mid.midi).toBe(60);
    const r = run(tr, steady(62), 700, 680);
    expect(r.midi).toBe(62);
  });
  it('a single octave glitch is ignored', () => {
    const tr = createVocalTracker({ autoLock: false });
    run(tr, steady(60), 600);
    const r = run(tr, (t) => (t >= 160 && t < 192 ? 72 : 60), 500, 600);
    expect(r.midi).toBe(60);
  });
  it('release clears the lock and finds the next note', () => {
    const tr = createVocalTracker(); run(tr, steady(60), 1200); expect(tr.locked).toBe(true);
    tr.release(); const r = run(tr, steady(67), 1200, 1300);
    expect(r.midi).toBe(67);
  });
  it('manual lock holds the current note', () => {
    const tr = createVocalTracker({ autoLock: false }); run(tr, steady(65), 600); tr.lock();
    expect(run(tr, steady(70), 500, 700).midi).toBe(65);
  });
});
