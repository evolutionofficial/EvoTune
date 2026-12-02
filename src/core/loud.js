// Loud, clear output for the reference sounds (string notes and the chord chart), made for noisy rooms.
// The General MIDI samples are recorded at very different levels (guitar about -17 dBFS RMS, piano about -29), so every bank gets a
// multiplier that brings it to one level (RMS 0.2, about -14 dBFS before the limiter). The chain then compresses hard, adds make-up gain
// and ends in a soft ceiling, so the sound is as loud as it can be and never clips. Quiet rooms: use the phone's volume.
export const BANK_LEVEL = { gtr_acoustic: 1.5, gtr_electric: 1.48, bass: 1.57, piano: 5.6, pad: 3.3, strings: 3.4, brass: 3.1, synth: 3.3 };
export const ORGAN_LEVEL = 0.26; // the built-in organ synth: was 0.17
export const KNEE = 0.7;         // below this the signal passes untouched; above it bends smoothly towards CEILING
export const CEILING = 0.92;     // highest sample value that can leave the chain (-0.7 dBFS); leaves room for small overshoot
export function bankGain(file, bank) { return bank.gain * (BANK_LEVEL[file] || 1); }
export function softCurve(n = 2048, ceil = CEILING) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; const a = Math.abs(x), y = a <= KNEE ? a : KNEE + (ceil - KNEE) * Math.tanh((a - KNEE) / (ceil - KNEE)); c[i] = x < 0 ? -y : y; }
  return c;
}
// Returns the node every sound connects to. out -> compressor -> make-up gain -> soft ceiling -> speaker.
export function loudChain(ctx) {
  const out = ctx.createGain(), fin = ctx.createGain(), comp = ctx.createDynamicsCompressor(), mk = ctx.createGain(), sh = ctx.createWaveShaper();
  comp.threshold.value = -16; comp.knee.value = 4; comp.ratio.value = 20; comp.attack.value = 0.003; comp.release.value = 0.12;
  mk.gain.value = 2.2;
  fin.gain.value = 0.95; // catches the small overshoot the 2x oversampling can add
  sh.curve = softCurve(); sh.oversample = '2x';
  out.connect(comp); comp.connect(mk); mk.connect(sh); sh.connect(fin); fin.connect(ctx.destination);
  return out;
}
