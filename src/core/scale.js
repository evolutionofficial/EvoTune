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

// ---- Which Do's are possible? Plain scale logic first, the statistics only to rank what is left. ----
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export const scalePcs = (doPc) => MAJOR.map((x) => (doPc + x) % 12);

// rounded: seconds each pitch class was sung (nearest semitone), hist: the same but shared between neighbouring semitones.
// A note counts as "sung" once it was held a little (a passing note or a glitch does not decide the key).
// Returns { sung: [pc], fits: [{doPc, confidence}], excluded: [{doPc, out: [pc]}], hints: [{pc, doPc}], approx }
//   fits      Do's whose major scale contains every sung note, most likely first (a minor melody fits its relative major)
//   excluded  every other Do, with the sung notes that are NOT in its scale (that is the reason it is ruled out)
//   hints     notes you have not sung yet that would single out one Do ("sing F# and it can only be G")
//   approx    true when no scale contains every note: the closest ones are listed instead
export function analyzeDo(rounded, hist) {
  let total = 0; for (const x of rounded) total += x;
  const thr = Math.max(0.4, 0.06 * total);
  const sung = []; for (let i = 0; i < 12; i++) if (rounded[i] >= thr) sung.push(i);
  if (sung.length < 2) return { sung, fits: [], excluded: [], hints: [], approx: false };
  const rank = new Map(); for (const c of rankDo(hist || rounded)) rank.set(c.doPc, c.score);
  const rows = [];
  for (let d = 0; d < 12; d++) {
    const sc = new Set(scalePcs(d)), out = sung.filter((p) => !sc.has(p)).sort((a, b) => rounded[b] - rounded[a]);
    let outW = 0; for (const p of out) outW += rounded[p];
    let allOut = 0; for (let p = 0; p < 12; p++) if (!sc.has(p)) allOut += rounded[p];          // every sung note outside the scale, even the faint ones
    rows.push({ doPc: d, out, outW, frac: total > 0 ? allOut / total : 0, score: rank.get(d) ?? 0 });
  }
  // A scale fits when no real note is outside it. A few stray notes (a mis-heard pitch, a note slid through) must not rule the true Do out:
  // a Do that has only a small share of the singing outside its scale still counts, and is ranked lower by that share.
  const STRAY = 0.05;
  for (const r of rows) r.rank = r.score - 3 * r.frac;
  const minFrac = Math.min(...rows.map((r) => r.frac));
  let fit = rows.filter((r) => r.out.length === 0 || r.frac <= minFrac + STRAY), approx = false;
  if (!fit.some((r) => r.out.length === 0)) { approx = true; const m = Math.min(...rows.map((r) => r.outW)); fit = rows.filter((r) => r.outW <= m + 1e-9); fit = fit.concat(rows.filter((r) => !fit.includes(r)).sort((a, b) => a.outW - b.outW).slice(0, Math.max(0, 3 - fit.length))); }
  fit.sort((a, b) => b.rank - a.rank);
  const best = fit[0].rank; let z = 0; for (const r of fit) z += Math.exp((r.rank - best) * 14);
  const fits = fit.map((r) => ({ doPc: r.doPc, confidence: Math.exp((r.rank - best) * 14) / z, out: r.out }));
  const excluded = rows.filter((r) => !fit.includes(r)).sort((a, b) => a.outW - b.outW).map((r) => ({ doPc: r.doPc, out: r.out }));
  const hints = [];
  if (fits.length > 1 && fits.length <= 6) for (let p = 0; p < 12; p++) {
    if (sung.includes(p)) continue;
    const has = fits.filter((f) => scalePcs(f.doPc).includes(p));
    if (has.length === 1) hints.push({ pc: p, doPc: has[0].doPc });
  }
  return { sung, fits, excluded, hints, approx };
}

function rankDo(hist) {
  const byDo = new Map();
  for (let t = 0; t < 12; t++) {
    const maj = KK_MAJ.map((_, i) => KK_MAJ[(i - t + 12) % 12]), min = KK_MIN.map((_, i) => KK_MIN[(i - t + 12) % 12]);
    for (const [mode, prof, doPc] of [['major', maj, t], ['minor', min, (t + 3) % 12]]) {
      const score = pearson(hist, prof), cur = byDo.get(doPc);
      if (!cur || score > cur.score) byDo.set(doPc, { doPc, mode, tonic: t, score });
    }
  }
  return [...byDo.values()].sort((a, b) => b.score - a.score);
}
