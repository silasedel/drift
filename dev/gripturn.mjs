// [hd] grip cornering on the keys, no drift inputs: does a tight turn stay a grip turn?
// Every car, full key held (the game's keyRamp), assist from --assist (default 0 = the game default).
//   hold : throttle holds the entry speed                              -> radius, lateral g, peak |beta|
//   lift : held 1.5 s, then the throttle snapped shut for 1.5 s        -> peak |beta| after the lift
//   brake: held 1.5 s, then full brake (a key) for 1.2 s               -> peak |beta|, degrees turned while braking
//   trail: full brake + full key from a straight for 1.2 s            -> degrees turned, peak |beta|
//   floor: full throttle the whole way                                 -> peak |beta|
//   node dev/gripturn.mjs run [--assist=0] [--analog] [--only=hold] [--set=keyPeak:1.1] [--cars=a,b] [--speeds=40,60,80,100,120]
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const assist = +F('assist', 0), ANALOG = ARG.includes('--analog'),   // --analog: the same full input from a stick / phone tilt
  SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));   // --set=keyPeak:1,absLat:0.4 (try a number)
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(','), speeds = F('speeds', '40,60,80,100,120').split(',').map(Number);
export function scen(id, kmh, mode, as = assist) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v, vt = kmh / 3.6; Object.assign(v.S, SET); v.setSpec(v.S); v.reset(0, 0, 0, vt);
  sim.run(0.3, () => ({ steer: 0, throttle: 0.3, brake: 0, handbrake: 0 }));
  let ks = 0, t = 0, R = 0, g = 0, n = 0, bA = 0, bB = 0, h1 = null, h2 = null, beta = 0;
  const T1 = mode === 'trail' ? 0 : 1.5, T2 = T1 + (mode === 'lift' ? 1.5 : 1.2), end = mode === 'hold' || mode === 'floor' ? 4 : T2 + 0.6;
  sim.run(end, () => {
    ks = keyRamp(ks, -1, H); t += H;
    let thr = Math.max(0, Math.min(1, (vt - v.speed) * 0.5 + 0.25)), brk = 0;
    if (mode === 'floor') thr = 1;
    if ((mode === 'lift' || mode === 'brake' || mode === 'trail') && t >= T1) thr = 0;
    if ((mode === 'brake' || mode === 'trail') && t >= T1 && t < T2) brk = 1;
    return { steer: ks, digital: !ANALOG, throttle: thr, brake: brk, handbrake: 0 };
  }, () => {
    const b = v.speed > 8 ? Math.abs(Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3))) * 57.3 : 0;   // REAR-axle slip angle (deg): the slide itself, not the low-speed geometry of beta
    if (v.speed > 8) beta = Math.max(beta, Math.abs(v.beta) * 57.3);
    if (t < T1) bA = Math.max(bA, b); else bB = Math.max(bB, b);
    if (h1 === null && t >= T1) h1 = v.h; if (h2 === null && t >= T2) h2 = v.h;
    if (mode === 'hold' && t > end - 1.5) { R += v.speed / Math.max(Math.abs(v.r), 1e-3); g += v.speed * Math.abs(v.r) / 9.81; n++; }
  });
  return { R: R / (n || 1), g: g / (n || 1), b: Math.max(bA, mode === 'hold' || mode === 'floor' ? 0 : 0), bAfter: bB, bMax: Math.max(bA, bB), beta, turned: h1 !== null && h2 !== null ? Math.abs(h2 - h1) * 57.3 : 0, end: v.speed * 3.6 };
}
if (!process.env.GT_LIB) {
  const cell = (s, w = 15) => String(s).padStart(w);
  const head = (t, w = 15) => { console.log('\n' + t); console.log('car     ' + speeds.map((s) => cell(s + 'km/h', w)).join('')); };
  head(`HOLD (assist ${assist}): radius m / lateral g / peak rear slip / peak beta deg`, 19);
  for (const id of cars) console.log(id.padEnd(8) + speeds.map((k) => { const r = scen(id, k, 'hold'); return cell(`${r.R.toFixed(0)}m ${r.g.toFixed(2)}g ${r.bMax.toFixed(1)}/${r.beta.toFixed(1)}`, 19); }).join(''));
  if (F('only', '') === 'hold') process.exit(0);
  head('FLOOR: peak rear slip / peak beta deg (end km/h)');
  for (const id of cars) console.log(id.padEnd(8) + speeds.map((k) => { const r = scen(id, k, 'floor'); return cell(`${r.bMax.toFixed(1)}/${r.beta.toFixed(1)} (${Math.round(r.end)})`); }).join(''));
  head('LIFT mid-corner: rear slip before -> peak after');
  for (const id of cars) console.log(id.padEnd(8) + speeds.map((k) => { const r = scen(id, k, 'lift'); return cell(`${r.bMax === r.bAfter ? '' : ''}${scen(id, k, 'hold').bMax.toFixed(1)}->${r.bAfter.toFixed(1)}`); }).join(''));
  head('BRAKE mid-corner (1.2 s): peak rear slip/beta, deg turned while braking');
  for (const id of cars) console.log(id.padEnd(8) + speeds.map((k) => { const r = scen(id, k, 'brake'); return cell(`${r.bAfter.toFixed(1)}/${r.beta.toFixed(1)} ${r.turned.toFixed(0)}°`); }).join(''));
  head('TRAIL (brake + key from straight, 1.2 s): deg turned, peak rear slip/beta');
  for (const id of cars) console.log(id.padEnd(8) + speeds.map((k) => { const r = scen(id, k, 'trail'); return cell(`${r.turned.toFixed(0)}° ${r.bAfter.toFixed(1)}/${r.beta.toFixed(1)}`); }).join(''));
}
