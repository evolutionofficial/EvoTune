import { describe, it, expect } from 'vitest';
import { createChordAnalyzer, spectrumChroma } from '../../src/core/chord.js';
import { midiToFreq } from '../../src/core/notes.js';

const SR = 48000, N = 8192;
let seed = 11; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
// a chord as a set of MIDI notes, each with harmonics 1/h and a little stiffness; optional noise
function chord(notes, { B = 0.0003, noise = 0.002, level = 0.12 } = {}) {
  const b = new Float32Array(N);
  for (const m of notes) { const f = midiToFreq(m); for (let h = 1; h <= 8; h++) { const fh = f * h * Math.sqrt(1 + B * h * h); if (fh > 8000) break; const a = level / notes.length / h; const ph = Math.random() * 6.28; for (let i = 0; i < N; i++) b[i] += a * Math.sin(2 * Math.PI * fh * i / SR + ph); } }
  for (let i = 0; i < N; i++) b[i] += noise * rnd();
  return b;
}
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const name = (c) => NAMES[c.root] + c.q;
function listen(notes, opts, pushes = 12) { const a = createChordAnalyzer(); let s; for (let i = 0; i < pushes; i++) s = a.push(chord(notes, opts), SR); return s; }

describe('chord detection', () => {
  const cases = [
    ['C major (piano voicing)', [48, 52, 55, 60, 64], 'C'], ['A minor', [45, 52, 57, 60, 64], 'Am'], ['F major', [41, 53, 57, 60, 65], 'F'],
    ['G major', [43, 47, 50, 55, 59, 67], 'G'], ['D minor', [50, 57, 62, 65], 'Dm'], ['E major (open guitar)', [40, 47, 52, 56, 59, 64], 'E'],
    ['B diminished', [47, 53, 59, 62], 'Bdim'], ['A major', [45, 52, 57, 61, 64], 'A'], ['C# minor', [49, 56, 61, 64, 68], 'C#m'],
  ];
  for (const [label, notes, expected] of cases) it(`${label} -> ${expected}`, () => { const s = listen(notes); expect(name(s.chord), JSON.stringify(s.candidates.map((c) => name(c) + c.score.toFixed(2)))).toBe(expected); });
  it('still right with more noise and a quiet signal', () => { const s = listen([45, 52, 57, 60, 64], { noise: 0.01, level: 0.04 }); expect(name(s.chord)).toBe('Am'); });
  const sevens = [
    ['G7', [43, 47, 50, 53, 55, 59], 'G7'], ['Cmaj7', [48, 52, 55, 59, 64], 'Cmaj7'], ['Am7', [45, 52, 55, 60, 64], 'Am7'], ['D7', [50, 54, 57, 60, 62], 'D7'],
    ['Fmaj7', [41, 52, 57, 60, 65], 'Fmaj7'], ['E7', [40, 47, 50, 56, 59, 64], 'E7'], ['Bm7', [47, 54, 57, 62, 66], 'Bm7'],
  ];
  for (const [label, notes, expected] of sevens) it(`${label} -> ${expected}`, () => { const s = listen(notes); expect(name(s.chord), JSON.stringify(s.candidates.map((c) => name(c) + c.score.toFixed(2)))).toBe(expected); });
  it('an augmented chord is symmetric: C, E and G# aug are the same notes, any of them is right', () => { expect(['Caug', 'Eaug', 'G#aug']).toContain(name(listen([48, 52, 56, 60, 64]).chord)); });
  it('plain triads are not turned into 7ths (C, Am, G, D, E, Dm, F)', () => { for (const [n, e] of [[[48, 52, 55, 60, 64], 'C'], [[45, 52, 57, 60, 64], 'Am'], [[43, 47, 50, 55, 59, 67], 'G'], [[50, 57, 62, 66], 'D'], [[40, 47, 52, 56, 59, 64], 'E'], [[50, 57, 62, 65], 'Dm'], [[41, 53, 57, 60, 65], 'F']]) expect(name(listen(n).chord)).toBe(e); });
  it('sevenths still right with noise', () => { for (let k = 0; k < 4; k++) { expect(name(listen([43, 47, 50, 53, 55, 59], { noise: 0.008, level: 0.05 }).chord)).toBe('G7'); expect(name(listen([45, 52, 55, 60, 64], { noise: 0.008, level: 0.05 }).chord)).toBe('Am7'); } });
  it('confidence is high for a clear chord', () => { expect(listen([48, 52, 55, 60, 64]).confidence).toBeGreaterThan(0.85); expect(listen([48, 52, 55, 59, 64]).confidence).toBeGreaterThan(0.7); });
  it('silence gives no chord', () => { const a = createChordAnalyzer(); const s = a.push(new Float32Array(N), SR); expect(s.chord).toBeNull(); });
  it('a chord change needs two updates (no flicker) and then switches', () => {
    const a = createChordAnalyzer(); for (let i = 0; i < 10; i++) a.push(chord([48, 52, 55, 60, 64]), SR);
    let names = []; for (let i = 0; i < 14; i++) names.push(name(a.push(chord([45, 52, 57, 60, 64]), SR).chord));
    expect(names[0]).toBe('C'); expect(names[names.length - 1]).toBe('Am');
  });
});

describe('7th voicing that is easy to read as its triad (right root, minor third)', () => {
  it('Em7 voiced E B D G B E is Em or Em7', () => { const s = listen([40, 47, 50, 55, 59, 64]); expect(['Em', 'Em7']).toContain(name(s.chord)); });
});

describe('priority: 1st and 3rd decide, a 7th only if it clearly sounds', () => {
  const mix = (a, b, k) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] + k * b[i]; return o; };
  const run = (buf) => { const a = createChordAnalyzer(); let s; for (let i = 0; i < 10; i++) s = a.push(buf, SR); return s; };
  it('root + 3rd alone are enough: C+E is C, A+C is Am', () => { expect(name(listen([48, 52]).chord)).toBe('C'); expect(name(listen([45, 48, 57, 60]).chord)).toBe('Am'); });
  it('a faint 7th is rounded to the triad (C with a very quiet Bb stays C)', () => { expect(name(run(mix(chord([48, 52, 55, 60, 64]), chord([58], { noise: 0 }), 0.04)).chord)).toBe('C'); });
  it('a clear 7th is kept (C with a loud Bb is C7)', () => { expect(name(run(mix(chord([48, 52, 55, 60, 64]), chord([58], { noise: 0 }), 0.9)).chord)).toBe('C7'); });
  it('the 5th decides dim: lowered 5th = Bdim, normal 5th = Bm', () => { expect(name(listen([47, 53, 59, 62]).chord)).toBe('Bdim'); expect(name(listen([47, 54, 59, 62]).chord)).toBe('Bm'); });
  it('a quiet, far-away source still gets the chord', () => { expect(name(listen([45, 52, 57, 60, 64], { level: 0.004, noise: 0.0004 }, 14).chord)).toBe('Am'); });
});

describe('key detection', () => {
  const prog = (chords, rounds) => { const a = createChordAnalyzer(); let s; for (let r = 0; r < rounds; r++) for (const c of chords) for (let i = 0; i < 6; i++) s = a.push(chord(c), SR); return s; };
  const kn = (k) => NAMES[k.tonic] + ' ' + k.mode;
  it('C Am F G -> C major is the top candidate', () => { const s = prog([[48, 52, 55, 60, 64], [45, 52, 57, 60, 64], [41, 53, 57, 60, 65], [43, 47, 50, 55, 59]], 4); expect(kn(s.keys[0]), s.keys.map(kn).join(', ')).toBe('C major'); });
  it('Am F C G -> A minor or C major are the top two', () => { const s = prog([[45, 52, 57, 60, 64], [41, 53, 57, 60, 65], [48, 52, 55, 60, 64], [43, 47, 50, 55, 59]], 4); expect(s.keys.slice(0, 2).map(kn).sort()).toEqual(['A minor', 'C major']); });
  it('E A B (E major) -> E major', () => { const s = prog([[40, 47, 52, 56, 59, 64], [45, 52, 57, 61, 64], [47, 54, 59, 63, 66]], 5); expect(kn(s.keys[0]), s.keys.map(kn).join(', ')).toBe('E major'); });
});
