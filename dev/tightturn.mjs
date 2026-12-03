// [tt] how tight a held key turns, every car, flat ground, assist from --assist (default 0), throttle holding the speed.
// Steady state over the last 1.5 s of 3.5 s: radius (m), lateral g, front slip / its peak (F), rear slip / its peak (R).
// R well under F = the nose sets the limit (stable); R near or past 1 = the tail is going.
//   node dev/tightturn.mjs run [--assist=0] [--cars=a,b] [--set=key:val,...] [--speeds=30,45,60,80,100]
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(','), as = +F('assist', 0), speeds = F('speeds', '30,45,60,80,100').split(',').map(Number);
export function turn(id, kmh) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v; Object.assign(v.S, SET); v.setSpec(v.S);
  v.reset(0, 0, 0, kmh / 3.6);
  let ks = 0, rs = 0, g = 0, fS = 0, rS = 0, n = 0, bmax = 0;
  const S = v.S, pkR = S.slipPeakA * (S.rearPeakK ?? 0.72);
  sim.run(3.5, (s, t) => { ks = keyRamp(ks, 1, H); return { steer: ks, digital: true, throttle: Math.max(0, Math.min(1, (kmh / 3.6 - v.speed) * 2 + 0.3)), brake: 0, handbrake: 0 }; }, (s, t) => {
    const b = Math.abs(Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3))); if (b > bmax) bmax = b;
    if (t > 2 && Math.abs(v.r) > 0.01) { rs += v.speed / Math.abs(v.r); g += Math.abs(v.ayF) / 9.81; fS += (v.slip[0] + v.slip[1]) / 2; rS += Math.atan2(Math.abs(v.vlat + v.r * v.lr), Math.abs(v.u)) / pkR; n++; }
  });
  return { R: rs / n, g: g / n, F: fS / n, Rr: rS / n, spin: bmax > 0.5, kmh: v.speed * 3.6 };
}
if (!process.env.TT_LIB) {
  console.log(`held key, assist ${as}${Object.keys(SET).length ? ', set ' + JSON.stringify(SET) : ''}: radius m / lateral g / front slip vs peak / rear slip vs peak`);
  console.log('car     ' + speeds.map((s) => `${s} km/h`.padStart(29)).join(''));
  for (const id of cars) { let row = id.padEnd(8); for (const k of speeds) { const r = turn(id, k); row += `${r.R.toFixed(1)}m ${r.g.toFixed(2)}g F${r.F.toFixed(2)} R${r.Rr.toFixed(2)}${r.spin ? 'S' : ''}${Math.abs(r.kmh - k) > 4 ? '@' + Math.round(r.kmh) : ''}`.padStart(29); } console.log(row); }
}
