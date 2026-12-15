// [trick] Named-trick rig (scoring.js tricks()): random 4-phase input schedules on the flat with the real Vehicle and
// Scoring, tallied by which trick (if any) each run earned, with the physical numbers that went with it (rotation relative
// to the travel direction, time backwards, slowest speed, exit speed). Every award is re-checked against those numbers.
//   node dev/tricks_rig.mjs none --car=rtr --runs=600   ('none': driftrig.mjs's own command slot)
import { Sim, H } from './driftrig.mjs';
const DEG = Math.PI / 180, IN = (o) => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false, ...o });
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; }, car = arg('car', 'rtr'), N = +arg('runs', 600);
let seed = 11; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const tally = {}, bad = [];
for (let it = 0; it < N; it++) {
  const kmh = 40 + rnd() * 100, gear = 2 + Math.floor(rnd() * 3), P = Array.from({ length: 4 }, () => ({ d: 0.15 + rnd() * 1.2, st: rnd() * 2 - 1, th: rnd(), hb: rnd() < 0.3 ? 1 : 0, cl: rnd() < 0.15 }));
  if (rnd() < 0.5) P[0].st = rnd() < 0.5 ? 1 : -1;
  const sim = new Sim(car, null, { assist: 0.65 }), v = sim.v, sc = sim.sc; v.reset(0, 0, 0, kmh / 3.6); v.gear = gear;
  let hu = 0, hp = 0, cu = 0, cp = null, back = 0, maxRel = 0, minSp = 99; const evs = [];
  const tEnd = P.reduce((a, p) => a + p.d, 0);
  sim.run(tEnd + 2, (s, tt) => { let a = 0; for (const p of P) { a += p.d; if (tt < a) return IN({ steer: p.st, throttle: p.th, handbrake: p.hb, clutch: p.cl }); } return IN({ steer: -Math.sign(v.beta) * 0.25, throttle: 0.45 }); }, () => {
    hu += Math.atan2(Math.sin(v.h - hp), Math.cos(v.h - hp)); hp = v.h;
    if (v.speed > 3) { const c = Math.atan2(v.vx, v.vz); if (cp !== null) cu += Math.atan2(Math.sin(c - cp), Math.cos(c - cp)); cp = c; }
    maxRel = Math.max(maxRel, Math.abs(hu - cu)); if (Math.abs(v.beta) > 150 * DEG && v.speed > 6) back += H; minSp = Math.min(minSp, v.speed);
    while (sc.events.length) evs.push(sc.events.shift().text);
  });
  const tricks = evs.filter((e) => /SPIN \+|REVERSE|FEINT|MANJI|DIRT/.test(e)), key = tricks.map((e) => e.replace(/ \+.*/, '')).join(' & ') || (evs.some((e) => /SPIN ·/.test(e)) ? '(spin lost)' : '-');
  const T = tally[key] || (tally[key] = { n: 0, ex: null }); T.n++;
  const info = { kmh: Math.round(kmh), rel: Math.round(maxRel / DEG), back: +back.toFixed(2), min: Math.round(minSp * 3.6), end: Math.round(v.speed * 3.6), evs: evs.join(' | ') };
  if (!T.ex) T.ex = info;
  if (/360/.test(key) && info.rel < 300) bad.push(['360 with rel', info]);
  if (/720/.test(key) && info.rel < 650) bad.push(['720 with rel', info]);
  if (/REVERSE/.test(key) && info.back < 0.5) bad.push(['reverse with back', info]);
}
for (const [k, T] of Object.entries(tally).sort((a, b) => b[1].n - a[1].n)) console.log(String(T.n).padStart(5), k.padEnd(40), JSON.stringify(T.ex));
console.log('inconsistent', bad.length, bad.slice(0, 5).map((b) => JSON.stringify(b)).join('\n'));
