// Guess "Do" (the major-scale tonic) from the notes someone sang.
// A histogram of pitch classes (how long each was sung) is compared with the typical profile of a major and of a minor key
// (Krumhansl-Kessler). A minor melody gives its relative major as Do (A minor -> Do = C). The result is an estimate: a melody that
// only uses a few notes, or one that wanders between keys, stays uncertain, and the confidence says so.
const KK_MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function pearson(a, b) {
  let ma = 0, mb = 0; for (let i = 0; i < 12; i++) { ma += a[i]; mb += b[i]; } ma /= 12; mb /= 12;
  let s = 0, sa = 0, sb = 0; for (let i = 0; i < 12; i++) { const x = a[i] - ma, y = b[i] - mb; s += x * y; sa += x * x; sb += y * y; }
  return sa > 0 && sb > 0 ? s / Math.sqrt(sa * sb) : 0;
}

// Add one sung note (a fractional MIDI number) to the histogram, shared between the two nearest semitones.
export function addNote(hist, midi, weight) {
  const lo = Math.floor(midi), f = midi - lo;
  hist[((lo % 12) + 12) % 12] += weight * (1 - f);
  hist[(((lo + 1) % 12) + 12) % 12] += weight * f;
}

// hist: 12 pitch-class weights. Returns up to 3 Do candidates, best first: { doPc, mode ('major'|'minor' of the best match), tonic, score, confidence }.
export function estimateDo(hist) {
  let total = 0; for (const x of hist) total += x;
  if (total <= 0) return [];
  const byDo = new Map();
  for (let t = 0; t < 12; t++) {
    const maj = KK_MAJ.map((_, i) => KK_MAJ[(i - t + 12) % 12]), min = KK_MIN.map((_, i) => KK_MIN[(i - t + 12) % 12]);
    for (const [mode, prof, doPc] of [['major', maj, t], ['minor', min, (t + 3) % 12]]) {
      const score = pearson(hist, prof), cur = byDo.get(doPc);
      if (!cur || score > cur.score) byDo.set(doPc, { doPc, mode, tonic: t, score });
    }
  }
  const all = [...byDo.values()].sort((a, b) => b.score - a.score);
  const best = all[0].score;
  let z = 0; for (const c of all) z += Math.exp((c.score - best) * 14);   // softmax over the 12 possible Do's
  return all.slice(0, 3).map((c) => ({ ...c, confidence: Math.exp((c.score - best) * 14) / z }));
}
