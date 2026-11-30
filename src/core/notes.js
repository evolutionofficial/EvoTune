// Note naming and frequency maths. Letters only (C, C#, Db ...), no solfege. Sharp/flat spelling is a user preference.
export const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const BLACK = [1, 3, 6, 8, 10];     // pitch classes that need an accidental

// Spelling preference: { mode: 'sharp' | 'flat' | 'custom', custom: { 1: '#'|'b', 3: ..., 6, 8, 10 } }
// 'custom' lets each black key be spelled its own way, e.g. C - C# - D - Eb - E - F - F# - G - G# - A - Bb - B
export function noteName(pc, sp) {
  const m = sp && sp.mode;
  if (m === 'flat') return FLAT[pc];
  if (m === 'custom') return (sp.custom && sp.custom[pc] === 'b') ? FLAT[pc] : SHARP[pc];
  return SHARP[pc];
}

export function freqToMidi(f, a4 = 440) { return 69 + 12 * Math.log2(f / a4); }
export function midiToFreq(m, a4 = 440) { return a4 * Math.pow(2, (m - 69) / 12); }

// Nearest note for a frequency: { name, octave, midi, cents (-50..50), freq }
export function nearestNote(f, a4 = 440, sp) {
  const m = freqToMidi(f, a4);
  const r = Math.round(m);
  return { name: noteName(((r % 12) + 12) % 12, sp), octave: Math.floor(r / 12) - 1, midi: r, cents: (m - r) * 100, freq: midiToFreq(r, a4) };
}

export function noteLabel(n) { return n.name + n.octave; }
