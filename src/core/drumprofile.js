// Drum profile maths: from the size of a drum and the sound the drummer wants, to a target note and lug readings.
// Pure functions, no browser APIs (same rule as the rest of src/core).
//
// Where the numbers come from (published drum tuning charts, rounded):
//   TABLE  = the centre pitch (the "fundamental" of the head) for Low / Medium / High tuning, per drum size.
//   LUG    = how much higher a reading taken at a lug (about an inch from the rim) is than that centre pitch: [top, bottom].
// What is NOT from a published table (my own reading of the qualitative genre advice, so a starting point only):
//   TONES  = where each style sits between Low (-1), Medium (0) and High (+1) for each kind of drum.
//   KICK   = only the 22" row exists; other kick sizes scale with 1/diameter.
// Size is the one thing that moves the pitch in a way that can be calculated (for the same sound, pitch ~ 1/diameter).
// Head thickness, shell depth and wood change the character and how much tension is needed, not the pitch a style asks for,
// so they are kept for the drummer's own notes and for the tips, and the calibration anchor (below) absorbs the rest.

// [diameter in inches, low Hz, medium Hz, high Hz]
export const TABLE = {
  snare: [[13, 190, 210, 235], [14, 175, 200, 225]],
  rack: [[8, 145, 165, 190], [10, 120, 140, 165], [12, 95, 115, 140], [13, 85, 105, 125]],
  floor: [[14, 80, 95, 115], [16, 65, 80, 100], [18, 55, 70, 85]],
  kick: [[22, 50, 60, 70]],
};
export const LUG = { snare: [1.45, 1.855], rack: [1.6, 1.85], floor: [1.6, 1.75], kick: [1.35, 1.45] };

// What the profile screen offers for each drum: allowed sizes and the size a new kit starts with.
export const SIZES = {
  snare: { min: 12, max: 15, def: 14 },
  tom1: { min: 8, max: 14, def: 10 },
  tom2: { min: 8, max: 14, def: 12 },
  floor: { min: 13, max: 18, def: 16 },
  kick: { min: 16, max: 26, def: 22 },
};
export const HEADS = [['thin', 'Single ply'], ['std', 'Standard'], ['thick', 'Double ply']];

// pos: -1 = Low, 0 = Medium, +1 = High, anything between is a blend.
export const TONES = [
  { id: 'rock', name: 'Rock', pos: { snare: 0.5, rack: -1, floor: -1, kick: -1 }, text: 'Low toms and kick, a snare that cracks.' },
  { id: 'pop', name: 'Pop', pos: { snare: 0, rack: 0, floor: 0, kick: 0 }, text: 'Everything in the middle, easy to mix.' },
  { id: 'funk', name: 'Funk', pos: { snare: 0.75, rack: 0.5, floor: 0.5, kick: 0 }, text: 'Tight, higher toms and a snappy snare.' },
  { id: 'jazz', name: 'Jazz', pos: { snare: -0.5, rack: 1, floor: 1, kick: 1 }, text: 'High, open toms and kick, a soft snare.' },
  { id: 'metal', name: 'Metal', pos: { snare: 1, rack: -1, floor: -1, kick: -1 }, text: 'Very low toms and kick, a tight, high snare.' },
];

export const classOf = (id) => (id === 'tom1' || id === 'tom2' ? 'rack' : id);

// Low / Medium / High centre pitch for a drum of this class and diameter: between two known sizes it follows the straight line
// in log-log (so 11" lands between 10" and 12"), outside the known sizes it scales with 1/diameter from the nearest one.
export function nominal(cls, d) {
  const rows = TABLE[cls];
  let a = rows[0], b = rows[rows.length - 1];
  if (d <= a[0] || rows.length === 1) return [1, 2, 3].map((i) => a[i] * a[0] / d);
  if (d >= b[0]) return [1, 2, 3].map((i) => b[i] * b[0] / d);
  for (let k = 0; k < rows.length - 1; k++) if (d >= rows[k][0] && d <= rows[k + 1][0]) { a = rows[k]; b = rows[k + 1]; break; }
  const t = Math.log(d / a[0]) / Math.log(b[0] / a[0]);
  return [1, 2, 3].map((i) => Math.exp(Math.log(a[i]) + t * (Math.log(b[i]) - Math.log(a[i]))));
}

// pos in [-1, 1] -> centre pitch (Hz). anchor = the drummer's own measured "Medium" for this drum (Hz), or null/0 for the table's.
export function pitchAt(cls, d, pos, anchor) {
  const [lo, mid, hi] = nominal(cls, d);
  const p = Math.max(-1, Math.min(1, pos));
  const f = p < 0 ? Math.exp(Math.log(mid) + -p * (Math.log(lo) - Math.log(mid))) : Math.exp(Math.log(mid) + p * (Math.log(hi) - Math.log(mid)));
  return anchor > 0 ? f * anchor / mid : f;
}

export const toneOf = (id) => TONES.find((t) => t.id === id) || TONES[1];

// drumId: 'snare' | 'tom1' | 'tom2' | 'floor' | 'kick'. d: diameter in inches. toneId: one of TONES. anchor: see pitchAt.
// -> { fund, top, bottom }: the centre pitch to tune the drum to, and the reading to expect at a lug of the top / bottom head (Hz).
export function recommend(drumId, d, toneId, anchor) {
  const cls = classOf(drumId), pos = toneOf(toneId).pos[cls];
  const fund = pitchAt(cls, d, pos, anchor), r = LUG[cls];
  return { fund, top: fund * r[0], bottom: fund * r[1], pos };
}

// The anchor for a drum from a hit the drummer calls "Medium": the measured pitch, sanity-limited to a sensible range for the size.
export function anchorFrom(cls, d, measured) {
  const mid = nominal(cls, d)[1];
  return measured > mid * 0.5 && measured < mid * 2 ? measured : 0;
}
