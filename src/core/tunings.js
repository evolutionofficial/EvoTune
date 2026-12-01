// Guitar and bass tunings as MIDI note numbers, lowest string first (E2 = 40, E1 = 28, B0 = 23).
export const PRESETS = {
  guitar: [
    { id: 'std', name: 'Standard', strings: [40, 45, 50, 55, 59, 64] },
    { id: 'eb', name: 'Eb (half step down)', strings: [39, 44, 49, 54, 58, 63] },
    { id: 'dstd', name: 'D standard', strings: [38, 43, 48, 53, 57, 62] },
    { id: 'dropd', name: 'Drop D', strings: [38, 45, 50, 55, 59, 64] },
    { id: 'dropc', name: 'Drop C', strings: [36, 43, 48, 53, 57, 62] },
    { id: 'dropb', name: 'Drop B', strings: [35, 42, 47, 52, 56, 61] },
    { id: 'dropa', name: 'Drop A', strings: [33, 40, 45, 50, 54, 59] },
    { id: 'g7', name: '7-string', strings: [35, 40, 45, 50, 55, 59, 64] },
    { id: 'g7dropa', name: '7-string Drop A', strings: [33, 40, 45, 50, 55, 59, 64] },
  ],
  bass: [
    { id: 'b4', name: '4-string', strings: [28, 33, 38, 43] },
    { id: 'b4dropd', name: '4-string Drop D', strings: [26, 33, 38, 43] },
    { id: 'b5', name: '5-string', strings: [23, 28, 33, 38, 43] },
    { id: 'b5dropa', name: '5-string Drop A', strings: [21, 28, 33, 38, 43] },
    { id: 'b6', name: '6-string', strings: [23, 28, 33, 38, 43, 48] },
  ],
};

// Strings of a preset with the user's per-string semitone changes applied (offsets: array, same length).
export function applyOffsets(strings, offsets) { return strings.map((m, i) => m + ((offsets && offsets[i]) || 0)); }

// Which string is the played pitch closest to? midi is fractional. -> { idx, cents } (cents relative to that string)
export function nearestString(midi, strings) {
  let idx = 0, best = Infinity;
  strings.forEach((s, i) => { const d = Math.abs(midi - s); if (d < best) { best = d; idx = i; } });
  return { idx, cents: (midi - strings[idx]) * 100 };
}

// Lowest string decides how long the analysis window must be. Below ~49 Hz (G1) a 4096 window holds under 4 periods, too few
// to separate the fundamental from the 2nd partial when measuring it precisely, so bass tunings use 8192.
export function windowFor(strings) { return strings.some((m) => m < 31) ? 8192 : 4096; }
