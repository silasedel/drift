// [tc] turning circle and speed-limited cornering radius, every car, flat ground, assist from --assist (default 0).
//   walk:   full lock held at ~7 km/h (throttle holds the speed) -> curb-to-curb turning circle (m): the outer front
//           wheel's path around the instantaneous center of rotation, x2, plus a tire width. Real cars: 9.4-13 m.
//   30/60/100 km/h: full input held (key = the game's keyRamp, pad = stick at full) with the throttle holding the speed;
//           steady radius at the CG (m) and lateral g over the last 1.5 s of 4 s.
//   node dev/turncircle.mjs run [--cars=a,b] [--dev=key|pad|both] [--speeds=30,60,100] [--set=key:val] [--json=out.json] [--walk-only]
import { Sim, H, specOf } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
import { CAR_REAL } from '../src/drift/carspecs.js';
import { readFileSync, writeFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const SET = Object.fromEntries(String(F('set', '')).split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = String(F('cars', man.map((c) => c.id).join(','))).split(','), as = +F('assist', 0);
const devs = F('dev', 'both') === 'both' ? ['key', 'pad'] : [F('dev', 'key')], speeds = String(F('speeds', '30,60,100')).split(',').map(Number);
const DEG = 180 / Math.PI;

function mk(id) { const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v; if (Object.keys(SET).length) { Object.assign(v.S, SET); v.setSpec(v.S); } return sim; }
// curb-to-curb diameter from the instantaneous center of rotation (body frame: x forward, y right; ICR = (vl/r, -u/r))
function circle(v) {
  const r = v.r; if (Math.abs(r) < 1e-3) return Infinity;
  const ix = v.vlat / r, iy = -v.u / r, tw = (v.S.tireW ?? 0.23);
  const hw = v.S.track / 2, oy = iy < 0 ? hw : -hw;   // the outer front wheel is on the far side of the ICR
  return 2 * (Math.hypot(v.lf - ix, oy - iy) + tw / 2);
}
export function walk(id, dev = 'key', kmh = 7) {
  const sim = mk(id), v = sim.v, vt = kmh / 3.6; v.reset(0, 0, 0, vt);
  let ks = 0, d = 0, st = 0, n = 0;
  sim.run(8, () => { ks = dev === 'key' ? keyRamp(ks, 1, H) : 1; return { steer: ks, digital: dev === 'key', throttle: Math.max(0, Math.min(1, (vt - v.speed) * 1.5 + 0.08)), brake: v.speed > vt + 1 ? 0.3 : 0, handbrake: 0 }; },
    (s, t) => { if (t > 5) { d += circle(v); st += Math.abs(v.steer); n++; } });
  return { D: d / n, lock: st / n * DEG, kmh: v.speed * 3.6 };
}
export function corner(id, kmh, dev = 'key') {
  const sim = mk(id), v = sim.v, vt = kmh / 3.6; v.reset(0, 0, 0, vt);
  let ks = 0, R = 0, g = 0, st = 0, n = 0, bmax = 0;
  sim.run(4, (s, t) => { ks = dev === 'key' ? keyRamp(ks, 1, H) : Math.min(1, t / 0.25); return { steer: ks, digital: dev === 'key', throttle: Math.max(0, Math.min(1, (vt - v.speed) * 1.0 + 0.3)), brake: 0, handbrake: 0 }; },
    (s, t) => { bmax = Math.max(bmax, Math.abs(v.beta)); if (t > 2.5 && Math.abs(v.r) > 0.01) { R += v.speed / Math.abs(v.r); g += v.speed * Math.abs(v.r) / 9.81; st += Math.abs(v.steer); n++; } });
  return { R: R / n, g: g / n, lock: st / n * DEG, end: v.speed * 3.6, spin: bmax > 0.5 };
}
if (!process.env.TC_LIB) {
  const out = {};
  console.log(`assist ${as}${Object.keys(SET).length ? ' set ' + JSON.stringify(SET) : ''}   walk: curb-to-curb circle m (wheel deg) | at speed: radius m / g / wheel deg`);
  console.log('car       WB   lockS  ' + devs.map((dv) => `${dv}: walk`.padStart(14) + speeds.map((s) => `${s}`.padStart(19)).join('')).join('  '));
  for (const id of cars) {
    const S = specOf(id), RL = CAR_REAL[id] || {}; out[id] = { wb: S.wheelbase, lock: S.steerLock * DEG, real: RL.lock, kit: RL.kit };
    let row = `${id.padEnd(9)}${S.wheelbase.toFixed(2)} ${(S.steerLock * DEG).toFixed(1).padStart(5)}  `;
    for (const dv of devs) {
      const w = walk(id, dv); out[id][dv] = { walk: w.D, walkLock: w.lock };
      row += `${w.D.toFixed(1)}m(${w.lock.toFixed(0)})`.padStart(14);
      if (!F('walk-only', false)) for (const k of speeds) { const c = corner(id, k, dv); out[id][dv][k] = c; row += `${c.R.toFixed(1)}m ${c.g.toFixed(2)}g ${c.lock.toFixed(0)}°${c.spin ? 'S' : ''}${Math.abs(c.end - k) > 5 ? '@' + Math.round(c.end) : ''}`.padStart(19); }
      row += '  ';
    }
    console.log(row);
  }
  if (F('json', false)) writeFileSync(F('json'), JSON.stringify(out, null, 1));
}
