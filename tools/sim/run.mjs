import { sing, runApp, score } from './singing.mjs';
const mk = (lo, hi, n, ms) => { let m = lo + 3, a = []; for (let i = 0; i < n; i++) { m = Math.max(lo, Math.min(hi, m + [-5, -3, -2, -1, 1, 2, 3, 5][(i * 7 + 3) % 8])); a.push({ midi: m, ms }); } return a; };
const cases = [['male E2-E4 slow 600ms', mk(40, 64, 16, 600)], ['male medium 350ms', mk(45, 64, 24, 350)], ['female medium 350ms', mk(55, 76, 24, 350)], ['fast 200ms', mk(50, 72, 30, 200)], ['250ms wide vibrato 50c', mk(50, 72, 30, 250), {sing:{vib:50}}], ['350ms breathy+noisy', mk(52, 74, 24, 350), {sing:{breath:0.9,noise:0.008,level:0.012}}], ['low male E2-E3', mk(40, 52, 14, 500)]];
const opts = JSON.parse(process.argv[2] || '{}');
for (const [name, notes, o2] of cases) { const { sig, marks } = sing(notes, Object.assign({}, opts.sing, o2 && o2.sing)); console.log(name.padEnd(26), JSON.stringify(score(runApp(sig, opts.app), marks))); }
