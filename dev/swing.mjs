// [hd] does the tail over-swing with no drift inputs? Every car on the keys (the game's keyRamp), assist from --assist
// (default 0), throttle holding the entry speed, no handbrake / clutch / lift.
//   exit  : full key for 1.5 s, then let go. Peak rear-axle slip after the release, and how far the yaw rate swings
//           past zero the other way (deg/s): the fishtail when the car straightens.
//   slalom: key left 0.6 s, right 0.6 s, left 0.6 s, right 0.6 s, then straight. Peak rear slip, the yaw-rate overshoot
//           (highest yaw rate in a leg against the steady rate of the same key held, %), and the rear slip 1 s after.
//   node dev/swing.mjs run [--assist=0] [--cars=a,b] [--speeds=60,90,120]
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const assist = +F('assist', 0), SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(','), speeds = F('speeds', '60,90,120').split(',').map(Number);
const rearSlip = (v) => (v.speed > 8 ? Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3)) * 57.3 : 0);
export function swing(id, kmh, mode) {
  const sim = new Sim(id, null, { scoring: false, assist }), v = sim.v, vt = kmh / 3.6; Object.assign(v.S, SET); v.setSpec(v.S); v.reset(0, 0, 0, vt);
  sim.run(0.3, () => ({ steer: 0, throttle: 0.3, brake: 0, handbrake: 0 }));
  const plan = mode === 'hold' ? [[-1, 3]] : mode === 'exit' ? [[-1, 1.5], [0, 2.5]] : [[-1, 0.6], [1, 0.6], [-1, 0.6], [1, 0.6], [0, 2]];
  let ks = 0, t = 0, seg = 0, segT = 0, peak = 0, rMin = 0, rMax = 0, after = 0, back = 0, over = 0;
  const legs = [];
  let cur = { r: 0, rEnd: 0 };
  sim.run(plan.reduce((a, p) => a + p[1], 0), () => {
    t += H; segT += H; if (segT > plan[seg][1] && seg < plan.length - 1) { legs.push(cur); cur = { r: 0, rEnd: 0 }; seg++; segT = 0; }
    const key = plan[seg][0]; ks = keyRamp(ks, key, H);
    return { steer: ks, digital: true, throttle: Math.max(0, Math.min(1, (vt - v.speed) * 0.5 + 0.25)), brake: 0, handbrake: 0 };
  }, () => {
    const a = Math.abs(rearSlip(v)); peak = Math.max(peak, a);
    const key = plan[seg][0], rd = v.r * 57.3;
    if (key) { const along = -key * rd; cur.r = Math.max(cur.r, along); cur.rEnd = along; }   // key -1 = left = +r
    if (!key) { if (mode === 'exit') back = Math.max(back, -rd); after = segT > 1 ? Math.max(after, a) : after; }
  });
  legs.push(cur);
  // overshoot: peak yaw rate in a leg against the rate it was settling to at the leg's end (only legs long enough to settle)
  if (mode === 'hold') return { rSS: legs[0].rEnd };
  // overshoot: the highest yaw rate in any leg against the steady yaw rate of the same key held (3 s) at this speed
  const rSS = swing(id, kmh, 'hold').rSS;
  for (const l of legs) over = Math.max(over, (l.r / Math.max(rSS, 1) - 1) * 100);
  return { peak, back, after, over };
}
if (!process.env.SW_LIB) {
  const cell = (s) => String(s).padStart(22);
  for (const mode of ['exit', 'slalom']) {
    console.log(`\n${mode.toUpperCase()} (assist ${assist}): ` + (mode === 'exit' ? 'peak rear slip deg / yaw swing past zero deg/s after release' : 'peak rear slip deg / yaw overshoot % / rear slip 1 s after'));
    console.log('car     ' + speeds.map((s) => cell(s + 'km/h')).join(''));
    for (const id of cars) console.log(id.padEnd(8) + speeds.map((k) => { const r = swing(id, k, mode); return cell(mode === 'exit' ? `${r.peak.toFixed(1)} / ${r.back.toFixed(0)}` : `${r.peak.toFixed(1)} / ${r.over.toFixed(0)}% / ${r.after.toFixed(1)}`); }).join(''));
  }
}
