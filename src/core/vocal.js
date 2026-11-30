// Vocal tracker: turns a stream of noisy pitch readings into one calm note.
// Ignores vibrato and slides (it judges the centre of the last ~350 ms, not each frame), switches note only
// after a clear, persistent move, and locks the first stable note until released.
// update(tMs, midi|null, clarity) -> { status, midi, cents, confidence }
//   status: 'listening' | 'unsure' | 'tracking' | 'locked'    confidence: 0..100
const WIN = 350;            // ms of history
const SWITCH_ST = 0.62;     // semitones beyond the current note's centre before a new note is considered
const SWITCH_MS = 150;      // ...and it must hold for this long
const FIRST_MS = 120;       // first note must hold this long
const LOCK_MS = 400;        // auto-lock after the note was stable this long...
const LOCK_CONF = 70;       // ...with at least this confidence

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

export function createVocalTracker(opts = {}) {
  const autoLock = opts.autoLock !== false;
  let win = [], cur = null, since = 0, cand = null, candSince = 0, stableSince = 0, locked = null, last = null;

  const reset = () => { win = []; cur = null; cand = null; locked = null; last = null; };

  function update(t, midi, clarity) {
    win.push({ t, m: midi, c: clarity || 0 });
    while (win.length && t - win[0].t > WIN) win.shift();
    if (locked) return (last = { status: 'locked', midi: locked.midi, cents: locked.cents, confidence: locked.confidence });

    const v = win.filter((f) => f.m != null);
    const ratio = win.length ? v.length / win.length : 0;
    if (v.length < 4 || ratio < 0.4) {
      if (!v.length) { stableSince = 0; return (last = { status: cur != null ? 'unsure' : 'listening', midi: cur, cents: last ? last.cents : 0, confidence: 0 }); }
      return (last = { status: 'unsure', midi: cur, cents: last ? last.cents : 0, confidence: Math.round(20 * ratio) });
    }
    const ms = v.map((f) => f.m), center = median(ms);
    const h = v.length >> 1, d = Math.abs(median(ms.slice(0, h)) - median(ms.slice(h)));   // drift: slide vs vibrato
    const sorted = [...ms].sort((a, b) => a - b), spread = sorted[Math.floor(sorted.length * 0.9)] - sorted[Math.floor(sorted.length * 0.1)];
    const cm = v.reduce((s, f) => s + f.c, 0) / v.length;
    let conf = cm * (1 - Math.min(1, d / 0.7)) * Math.min(1, ratio / 0.8) * (1 - Math.min(0.5, Math.max(0, spread - 1.2) / 2));
    conf = Math.max(0, Math.min(1, conf));
    const stable = d < 0.35 && ratio >= 0.6;

    // choose the note, with hysteresis
    const near = Math.round(center);
    if (cur == null) {
      if (stable && conf >= 0.5) {
        if (cand !== near) { cand = near; candSince = t; }
        if (t - candSince >= FIRST_MS) { cur = near; since = t; stableSince = t; }
      } else cand = null;
    } else if (near !== cur && Math.abs(center - cur) > SWITCH_ST) {
      if (stable) {
        if (cand !== near) { cand = near; candSince = t; }
        if (t - candSince >= SWITCH_MS) { cur = near; since = t; stableSince = t; cand = null; }
      } else { cand = null; stableSince = 0; }
    } else { cand = null; if (stable && !stableSince) stableSince = t; if (!stable) stableSince = 0; }

    const pct = Math.round(conf * 100);
    if (cur == null) return (last = { status: 'unsure', midi: null, cents: 0, confidence: pct });
    const cents = (center - cur) * 100;
    const status = stable && conf >= 0.5 ? 'tracking' : 'unsure';
    if (autoLock && status === 'tracking' && stableSince && t - stableSince >= LOCK_MS && pct >= LOCK_CONF) {
      locked = { midi: cur, cents, confidence: pct };
      return (last = { status: 'locked', ...locked });
    }
    return (last = { status, midi: cur, cents, confidence: pct });
  }

  return {
    update,
    release: reset,
    lock() { if (cur != null && last) { locked = { midi: cur, cents: last.cents, confidence: last.confidence }; last = { status: 'locked', ...locked }; } },
    get locked() { return !!locked },
    get state() { return last },
  };
}
