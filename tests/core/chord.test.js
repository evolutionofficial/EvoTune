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
  it('G7 is read as G with a 7 suggestion', () => { const s = listen([43, 47, 50, 53, 55, 59]); expect(name(s.chord)).toBe('G'); expect(s.suggestion && s.suggestion.q).toBe('7'); });
  it('Dsus4 and Gsus2 share the same notes: either is shown, and the other is a candidate', () => { const s = listen([50, 57, 62, 67]); const top = s.candidates.slice(0, 2).map(name); expect(top).toContain('Dsus4'); expect(top).toContain('Gsus2'); });
  it('silence gives no chord', () => { const a = createChordAnalyzer(); const s = a.push(new Float32Array(N), SR); expect(s.chord).toBeNull(); });
  it('a chord change needs two updates (no flicker) and then switches', () => {
    const a = createChordAnalyzer(); for (let i = 0; i < 10; i++) a.push(chord([48, 52, 55, 60, 64]), SR);
    let names = []; for (let i = 0; i < 14; i++) names.push(name(a.push(chord([45, 52, 57, 60, 64]), SR).chord));
    expect(names[0]).toBe('C'); expect(names[names.length - 1]).toBe('Am');
  });
});

describe('key detection', () => {
  const prog = (chords, rounds) => { const a = createChordAnalyzer(); let s; for (let r = 0; r < rounds; r++) for (const c of chords) for (let i = 0; i < 6; i++) s = a.push(chord(c), SR); return s; };
  const kn = (k) => NAMES[k.tonic] + ' ' + k.mode;
  it('C Am F G -> C major is the top candidate', () => { const s = prog([[48, 52, 55, 60, 64], [45, 52, 57, 60, 64], [41, 53, 57, 60, 65], [43, 47, 50, 55, 59]], 4); expect(kn(s.keys[0]), s.keys.map(kn).join(', ')).toBe('C major'); });
  it('Am F C G -> A minor or C major are the top two', () => { const s = prog([[45, 52, 57, 60, 64], [41, 53, 57, 60, 65], [48, 52, 55, 60, 64], [43, 47, 50, 55, 59]], 4); expect(s.keys.slice(0, 2).map(kn).sort()).toEqual(['A minor', 'C major']); });
  it('E A B (E major) -> E major', () => { const s = prog([[40, 47, 52, 56, 59, 64], [45, 52, 57, 61, 64], [47, 54, 59, 63, 66]], 5); expect(kn(s.keys[0]), s.keys.map(kn).join(', ')).toBe('E major'); });
});
