// [fun] FUN-class rig (Node): what the garage bars and the test programme measure (cars.js measure / ratings), plus a
// rollover check (rollover.js on flat ground: a held tight turn gripping vs a handbrake slide) and the walking-pace turning
// circle. node dev/funrig.mjs [ids...]   (default: the 8 FUN cars and s13 r35 f1 tesla for scale)
import { readFileSync } from 'node:fs';
import { buildSpec, ratings } from '../src/drift/cars.js';
import { Vehicle } from '../src/drift/vehicle.js';
import { makeRoll, postStep } from '../src/drift/rollover.js';
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const ARG = process.argv.slice(2), ids = ARG.length ? ARG : ['keitruck', 'golfcart', 'gokart', 'quad', 'slingshot', 'cybertruck', 'rv', 'ct680', 's13', 'r35', 'f1', 'tesla'];
const H = 1 / 240, IN = () => ({ steer: 0, digital: true, throttle: 0, brake: 0, handbrake: 0, clutch: false });
// a held full-lock key at a steady speed (gas holds the speed); hb: a handbrake pull first (a slide). Returns rolled?
function rollTest(S, kmh, hb, secs = 4) {
  const v = new Vehicle(S); v.reset(0, 0, 0, kmh / 3.6); const R = makeRoll(); let maxPhi = 0;
  for (let i = 0; i < secs / H; i++) {
    const t = i * H, inp = IN(); inp.steer = t > 0.2 ? -1 : 0; inp.handbrake = hb && t > 0.2 && t < 0.6 ? 1 : 0; inp.throttle = hb ? 0.7 : Math.min(1, Math.max(0, (kmh / 3.6 - v.speed) * 0.4 + 0.25));
    if (!R.tumble) v.step(H, inp, null, { auto: true, assist: hb ? 0.65 : 0 });
    postStep(R, v, () => 0, H); maxPhi = Math.max(maxPhi, Math.abs(R.phi)); if (R.tumble) return { rolled: true, phi: 90, t: +t.toFixed(2) };
  }
  return { rolled: false, phi: +(maxPhi * 57.3).toFixed(1) };
}
function circle(S) {   // curb-to-curb at 7 km/h, full lock
  const v = new Vehicle(S); v.reset(0, 0, 0, 7 / 3.6); let xs = [], zs = [];
  for (let i = 0; i < 14 / H; i++) { const inp = IN(); inp.digital = false; inp.steer = 1; inp.throttle = Math.max(0, (7 / 3.6 - v.speed) * 0.6 + 0.08); v.step(H, inp, null, { auto: true, assist: 0 }); if (i * H > 5) { xs.push(v.x); zs.push(v.z); } }
  return (Math.max(...xs) - Math.min(...xs) + Math.max(...zs) - Math.min(...zs)) / 2 + S.width;
}
for (const id of ids) {
  const c = man.find((x) => x.id === id); if (!c) { console.log('no', id); continue; }
  const S = buildSpec(c), r = ratings(S), M = r.measured;
  const st = r.stats, f = (x) => (x == null ? '-' : x.toFixed(1));
  console.log(`${id.padEnd(10)} bars spd ${f(st.speed)} acc ${f(st.accel)} ctl ${f(st.control)} drf ${f(st.drift)} brk ${f(st.braking)} | 0-100 ${M.t100 >= 98 ? '--' : M.t100.toFixed(1)} top ${M.top.toFixed(0)} brake ${M.brake.toFixed(1)}m ${M.brakeG.toFixed(2)}g skid ${M.g.toFixed(2)} | spec 0-100 ${c.spec.zeroTo100 ?? '-'} top ${c.spec.topKmh}`);
  if (ARG.includes('--roll') || !ARG.length) {
    const kmh = Math.min(50, M.top * 0.7), a = rollTest(S, kmh, false), b = rollTest(S, kmh, true);
    console.log(`           roll @${kmh.toFixed(0)} km/h: grip turn ${a.rolled ? 'ROLLED t=' + a.t : 'stays, max ' + a.phi + ' deg'} | handbrake slide ${b.rolled ? 'ROLLED t=' + b.t : 'stays, max ' + b.phi + ' deg'} | ssf ${(S.track / 2 / S.cgH).toFixed(2)} tireMu ${S.tireMu ?? 1} | circle ${circle(S).toFixed(1)} m`);
  }
}
