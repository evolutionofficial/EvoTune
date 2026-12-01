// Source classifier: is the sound a plucked string (guitar/bass) or something else (a voice)?
// It watches one note at a time, from its energy onset, and decides once, ~230 ms in, from three cues:
//   - decay: a plucked string fades from the first moment; a held voice does not   (the main cue)
//   - attack: a pluck reaches full level within ~70 ms
//   - pitch stability: a string holds its pitch within a few cents; a voice wobbles
// 'string' needs the decay, a fast attack, and either a steady pitch or a very fast decay. Sustained sounds with no decay (voice, organ, synth) come out as 'voice'.
// update(tMs, level, midi|null) -> null, or once per note { kind: 'string'|'voice', midi, attackMs, slopeDbPerS, wobbleCents }
// Telling guitar from bass is the caller's job (by pitch: below ~58 Hz can only be bass).
const DECIDE_MS = 230;      // look at the note for this long before deciding
const QUIET_MS = 150;       // this much quiet ends a note
const DECAY_DB_S = -4;      // fading faster than this counts as decaying
const FAST_ATTACK_MS = 70;
const STABLE_CENTS = 4;
const SURE_DECAY_DB_S = -12;   // fading this fast is a pluck whatever the pitch does

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const db = (x) => 20 * Math.log10(Math.max(x, 1e-6));

export function createSourceClassifier() {
  let ring = [], ev = null, floor = 0.002, quietStart = null;

  function update(t, level, midi) {
    ring.push({ t, l: level }); while (ring.length && t - ring[0].t > 300) ring.shift();
    const gate = Math.max(0.003, floor * 3), loud = level >= gate;
    if (!loud) { floor += (level - floor) * 0.02; if (quietStart == null) quietStart = t; } else quietStart = null;
    if (ev && !loud && t - quietStart > QUIET_MS) ev = null;                       // the note is over

    // a re-pluck: the level jumps well above what it was 30..130 ms ago
    const old = ring.filter((r) => t - r.t > 30 && t - r.t <= 130).map((r) => r.l);
    const oldMean = old.length ? old.reduce((a, b) => a + b, 0) / old.length : 0;
    const rePluck = ev && loud && oldMean > 0 && level > 2.5 * oldMean && t - ev.t0 > 120;
    if (loud && (!ev || rePluck)) {
      ev = { t0: t, fr: ring.filter((r) => r.t < t && t - r.t <= 60).map((r) => ({ t: r.t - t, db: db(r.l), m: null })), decided: false };
    }
    if (!ev) return null;
    ev.fr.push({ t: t - ev.t0, db: db(level), m: midi });
    if (ev.decided || t - ev.t0 < DECIDE_MS) return null;

    const fr = ev.fr.filter((f) => f.t <= DECIDE_MS), voiced = fr.filter((f) => f.m != null);
    if (voiced.length < 5) return null;                                              // not pitched (yet)
    const peak = Math.max(...fr.map((f) => f.db));
    const start = fr.find((f) => f.db >= peak - 15), top = fr.find((f) => f.db >= peak - 3);
    const attackMs = Math.max(0, top.t - start.t);
    // decay: least-squares slope of the level (dB) from the peak to the decision time
    const seg = fr.filter((f) => f.t >= top.t);
    let slope = 0;
    if (seg.length >= 4) {
      const mt = seg.reduce((a, f) => a + f.t, 0) / seg.length, md = seg.reduce((a, f) => a + f.db, 0) / seg.length;
      const num = seg.reduce((a, f) => a + (f.t - mt) * (f.db - md), 0), den = seg.reduce((a, f) => a + (f.t - mt) ** 2, 0);
      slope = den ? (num / den) * 1000 : 0;
    }
    const steady = voiced.filter((f) => f.t >= 90).map((f) => f.m * 100);
    let wobble = 0;
    if (steady.length >= 3) { const mean = steady.reduce((a, b) => a + b, 0) / steady.length; wobble = Math.sqrt(steady.reduce((a, b) => a + (b - mean) ** 2, 0) / steady.length); }
    ev.decided = true;
    const string = slope <= DECAY_DB_S && attackMs <= FAST_ATTACK_MS && (wobble < STABLE_CENTS || slope <= SURE_DECAY_DB_S);
    return { kind: string ? 'string' : 'voice', midi: median(voiced.map((f) => f.m)), attackMs, slopeDbPerS: slope, wobbleCents: wobble };
  }

  return { update, reset() { ring = []; ev = null; quietStart = null; } };
}
