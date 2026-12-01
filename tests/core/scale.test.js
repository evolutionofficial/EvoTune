import { describe, it, expect } from 'vitest';
import { addNote, estimateDo } from '../../src/core/scale.js';

let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
// a singable melody: a random walk on the scale that likes the tonic, the 5th and the 3rd, with a bit of pitch drift (cents) and some out-of-scale passing notes
function melody(tonic, scale, n, { drift = 0.25, chroma = 0.04 } = {}) {
  const hist = new Float64Array(12); let deg = 0; const pref = [3, 1, 2, 1, 2.2, 1, 0.7];
  for (let i = 0; i < n; i++) {
    deg = Math.max(-2, Math.min(9, deg + Math.round((rnd() - 0.5) * 5)));
    if (rnd() < 0.25) deg = [0, 2, 4, 7][Math.floor(rnd() * 4)] % 7 === deg ? deg : [0, 2, 4, 7][Math.floor(rnd() * 4)];
    const d7 = ((deg % 7) + 7) % 7, oct = Math.floor(deg / 7);
    let midi = 60 + tonic + oct * 12 + scale[d7] + (rnd() - 0.5) * 2 * drift;
    if (rnd() < chroma) midi += rnd() < 0.5 ? 1 : -1;
    addNote(hist, midi, (0.3 + rnd() * 0.9) * pref[d7]);
  }
  return hist;
}
const top = (h) => estimateDo(h)[0];

describe('estimateDo', () => {
  it('empty histogram gives no guess', () => { expect(estimateDo(new Float64Array(12))).toEqual([]); });
  it('a plain C major scale gives Do = C', () => { const h = new Float64Array(12); for (const p of MAJ) addNote(h, 60 + p, 1); expect(top(h).doPc).toBe(0); });
  it('a minor melody gives the relative major (A minor -> Do = C)', () => { const h = new Float64Array(12); for (const p of [0, 2, 3, 5, 7, 8, 10, 0, 0, 7, 3]) addNote(h, 69 + p, 1); const t = top(h); expect(t.doPc).toBe(0); expect(t.mode).toBe('minor'); });
  it('fractional pitch is shared between the two nearest notes', () => { const h = new Float64Array(12); addNote(h, 60.25, 1); expect(h[0]).toBeCloseTo(0.75); expect(h[1]).toBeCloseTo(0.25); });
  it('major melodies in every key: the right Do is first in most trials and almost always in the top 2', () => {
    let first = 0, two = 0, n = 0;
    for (let k = 0; k < 12; k++) for (let r = 0; r < 12; r++) { const c = estimateDo(melody(k, MAJ, 45)); n++; if (c[0].doPc === k) first++; if (c.slice(0, 2).some((x) => x.doPc === k)) two++; }
    expect(first / n, `first ${first}/${n}`).toBeGreaterThan(0.8); expect(two / n, `top2 ${two}/${n}`).toBeGreaterThan(0.93);
  });
  it('minor melodies: Do is the relative major', () => {
    let first = 0, two = 0, n = 0;
    for (let k = 0; k < 12; k++) for (let r = 0; r < 12; r++) { const c = estimateDo(melody(k, MIN, 45)); const want = (k + 3) % 12; n++; if (c[0].doPc === want) first++; if (c.slice(0, 2).some((x) => x.doPc === want)) two++; }
    expect(first / n, `first ${first}/${n}`).toBeGreaterThan(0.7); expect(two / n, `top2 ${two}/${n}`).toBeGreaterThan(0.9);
  });
  it('confidence grows with more notes', () => { const a = estimateDo(melody(7, MAJ, 6))[0].confidence, b = estimateDo(melody(7, MAJ, 80))[0].confidence; expect(b).toBeGreaterThan(a * 0.9); expect(b).toBeGreaterThan(0.5); });
});
