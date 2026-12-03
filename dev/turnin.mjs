// [hd] does the car turn when asked? Every car on the keys (game keyRamp), from a straight at each speed: full key held
// for 2.5 s with the throttle holding speed (hold), floored (floor) or shut (lift). Reported per cell: lateral g reached at
// 0.3 s / 0.6 s / steady (last 1 s), and the front tires' mean normalized slip at steady state (1.0 = their peak: well
// under = the steering is holding them back, well over = they are scrubbing). And a reversal: key one way 1 s, then the
// other: lateral g 0.4 s after the change.
//   node dev/turnin.mjs run [--cars=a,b] [--speeds=40,70,100,140] [--mode=hold|floor|lift] [--analog] [--assist=0] [--set=key:val]
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const ANALOG = ARG.includes('--analog'), AS = +F('assist', 0), mode = F('mode', 'hold'), SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(','), speeds = F('speeds', '40,70,100,140').split(',').map(Number);
export function turnin(id, kmh, md = mode, rev = false) {
  const sim = new Sim(id, null, { scoring: false, assist: AS }), v = sim.v, vt = kmh / 3.6; Object.assign(v.S, SET); v.setSpec(v.S); v.reset(0, 0, 0, vt);
  sim.run(0.3, () => ({ steer: 0, throttle: 0.3, brake: 0, handbrake: 0 }));
  let ks = 0, t = 0, g3 = 0, g6 = 0, gs = 0, n = 0, fs = 0, gRev = 0;
  const T = rev ? 1.4 : 2.5;
  sim.run(T, () => { t += H; const key = rev && t > 1 ? 1 : -1; ks = keyRamp(ks, key, H); const thr = md === 'floor' ? 1 : md === 'lift' ? 0 : Math.max(0, Math.min(1, (vt - v.speed) * 0.5 + 0.25)); return { steer: ks, digital: !ANALOG, throttle: thr, brake: 0, handbrake: 0 }; }, () => {
    const g = Math.abs(v.ayF) / 9.81;   // the car's real sideways acceleration (not speed x yaw rate, which overshoots in a transient)
    if (!g3 && t >= 0.3) g3 = g; if (!g6 && t >= 0.6) g6 = g;
    if (!rev && t > T - 1) { gs += g; fs += (v.slip[0] + v.slip[1]) / 2; n++; }
    if (rev && !gRev && t >= 1.4 - H) gRev = v.ayF / 9.81;   // right turn after the change: ay > 0 (to the right)
  });
  return { g3, g6, gs: gs / (n || 1), fs: fs / (n || 1), gRev };
}
if (!process.env.TI_LIB) {
  const cell = (s) => String(s).padStart(26);
  console.log(`TURN-IN (${mode}${ANALOG ? ', analog' : ', keys'}): lateral g at 0.3 s / 0.6 s / steady, front slip vs peak; reversal: g 0.4 s after`);
  console.log('car     ' + speeds.map((s) => cell(s + 'km/h')).join('') + '   reversal@' + speeds[1] + '/' + speeds[2]);
  for (const id of cars) console.log(id.padEnd(8) + speeds.map((k) => { const r = turnin(id, k); return cell(`${r.g3.toFixed(2)}/${r.g6.toFixed(2)}/${r.gs.toFixed(2)}g f${r.fs.toFixed(2)}`); }).join('') + '   ' + [speeds[1], speeds[2]].map((k) => turnin(id, k, mode, true).gRev.toFixed(2)).join('/'));
}
