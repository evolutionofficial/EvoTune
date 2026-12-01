// Pitch smoother for instruments: turns jittery readings into a calm value so the needle can settle.
// Works in MIDI (log-frequency) units. A new note locks fast (3 readings that agree); after that the value follows
// slowly with a little extra speed when the pitch really moves, so turning a peg still tracks.
// update(midi) -> smoothed midi.   reset() forgets the note.
export function createPitchSmoother(opts = {}) {
  const slow = opts.slow || 0.05, fast = opts.fast || 0.35, jump = opts.jump || 0.6, win = opts.window || 5;
  let buf = [], state = null, cand = [];
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  return {
    update(m) {
      buf.push(m); if (buf.length > win) buf.shift();
      const med = median(buf);
      if (state == null || Math.abs(m - state) > jump) {          // a new note (or the very first reading)
        cand.push(m); if (cand.length > 3) cand.shift();
        if (cand.length === 3 && Math.max(...cand) - Math.min(...cand) < 0.35) { state = median(cand); buf = cand.slice(); cand = []; }
        return state == null ? med : state;
      }
      cand = [];
      const d = med - state, a = Math.abs(d) > 0.1 ? fast : slow;    // beyond 10 cents the pitch is really moving
      state += a * d;
      return state;
    },
    reset() { buf = []; state = null; cand = []; },
    get value() { return state; },
  };
}
