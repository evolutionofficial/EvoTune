// Note naming and frequency maths. Letters only (C, Cis, D ...), no solfege.
export const NAMES = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'Ais', 'B'];

export function freqToMidi(f, a4 = 440) { return 69 + 12 * Math.log2(f / a4); }
export function midiToFreq(m, a4 = 440) { return a4 * Math.pow(2, (m - 69) / 12); }

// Nearest note for a frequency: { name, octave, midi, cents (-50..50), freq }
export function nearestNote(f, a4 = 440) {
  const m = freqToMidi(f, a4);
  const r = Math.round(m);
  return { name: NAMES[((r % 12) + 12) % 12], octave: Math.floor(r / 12) - 1, midi: r, cents: (m - r) * 100, freq: midiToFreq(r, a4) };
}

export function noteLabel(n) { return n.name + n.octave; }
