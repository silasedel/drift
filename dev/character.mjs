// [char] How each car drifts, measured the same way for all of them (flat ground, assist OFF, keyboard):
//   start : 70 km/h, turn key + a 0.3 s handbrake pull with the gas at 0.8, then hands off the keys with the steering
//           assist on MEDIUM holding the slide and the gas pulsed on the angle (the same hands for every car). Seconds to 20 deg (- = never),
//           seconds held in 15-50 deg over 6 s, spun.
//   kick  : the same without the handbrake: a clutch kick (clutch held 0.3 s with the gas, then dropped) on the turn key.
//   power : turn key held at 45 km/h, then the gas floored: peak body slip in 3 s (snap oversteer / power-over), spun.
//   lift  : key held at the grip limit at 80 km/h with the gas holding speed, then a full lift: peak rear slip (deg).
// "ease" (0-10) = handbrake-start window + clutch-kick window (0-6 s each) - spins x1.5, clamped: high = easy and controllable.
//   node dev/character.mjs run [--cars=a,b] [--set=k:v]
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { Sim, H } = await import('./driftrig.mjs'); process.argv = _argv;
import { keyRamp } from '../src/drift/input.js';
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(','), DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mk = (id, as = 0) => { const sim = new Sim(id, null, { scoring: false, assist: as }); Object.assign(sim.v.S, SET); sim.v.setSpec(sim.v.S); return sim; };
const gearFor = (v, kmh, top = 0.75) => { for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * top) break; } };
export function start(id, tech = 'hb') {
  // the hold after the entry is the game's own drift helper (assist MEDIUM, no steering input): the same hands for every car,
  // so what differs is the car (can it be started, can its power keep it sideways, does it spin)
  const sim = mk(id, 0.65), v = sim.v; v.reset(0, 0, 0, 70 / 3.6); gearFor(v, 70);
  let ks = 0, pw = 0, t20 = null, inT = 0, spun = false;
  sim.run(6, (s, t) => { const b = Math.abs(v.beta) * DEG, bR = Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3)) * DEG; pw = (pw + H) % 0.16;
    const entering = t < 0.6, key = entering ? -1 : 0; ks = keyRamp(ks, key, H);
    const thr = entering ? 0.8 : b < 35 ? 1 : b < 48 ? (pw < 0.08 ? 1 : 0) : 0;
    return { steer: ks, digital: true, throttle: thr, brake: 0, handbrake: tech === 'hb' && t > 0.1 && t < 0.4 ? 1 : 0, clutch: tech === 'kick' && t > 0.1 && t < 0.4 }; }, (s, t) => {
    const b = Math.abs(v.beta) * DEG; if (t20 == null && b >= 20) t20 = t; if (b > 15 && b < 50) inT += H; if (b > 100 || v.u < -1) spun = true; });
  return { t20, inT, spun };
}
export function power(id) {
  const sim = mk(id), v = sim.v; v.reset(0, 0, 0, 45 / 3.6); gearFor(v, 45, 0.7); let ks = 0, pk = 0, spun = false;
  sim.run(1.5, () => { ks = keyRamp(ks, -1, H); return { steer: ks, digital: true, throttle: clamp((45 / 3.6 - v.speed) * 2 + 0.3, 0, 1), brake: 0, handbrake: 0 }; });
  sim.run(3, () => ({ steer: -1, digital: true, throttle: 1, brake: 0, handbrake: 0 }), () => { const b = Math.abs(v.beta) * DEG; pk = Math.max(pk, b); if (b > 100 || v.u < -1) spun = true; });
  return { pk, spun };
}
export function lift(id) {
  const sim = mk(id), v = sim.v; v.reset(0, 0, 0, 80 / 3.6); let ks = 0, pk = 0;
  sim.run(2.5, () => { ks = keyRamp(ks, -1, H); return { steer: ks, digital: true, throttle: clamp((80 / 3.6 - v.speed) * 2 + 0.3, 0, 1), brake: 0, handbrake: 0 }; });
  sim.run(2, () => ({ steer: -1, digital: true, throttle: 0, brake: 0, handbrake: 0 }), () => { pk = Math.max(pk, Math.abs(Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3))) * DEG); });
  return { pk };
}
if (ARG[0] === 'run') {
  console.log('car        start: to20 / held / spin | kick: to20 / held | power-over peak | lift-off rear slip | ease');
  const rows = [];
  for (const id of cars) {
    const s = start(id, 'hb'), k = start(id, 'kick'), p = power(id), l = lift(id);
    const ease = clamp(s.inT + k.inT * 0.5 - (s.spun ? 1.5 : 0) - (k.spun ? 1.5 : 0) - (p.spun ? 1.5 : 0), 0, 10);
    rows.push([ease, id]);
    console.log(`${id.padEnd(10)} ${s.t20 == null ? '  - ' : s.t20.toFixed(2)} / ${s.inT.toFixed(1)} ${s.spun ? 'S' : ' '} | ${k.t20 == null ? '  - ' : k.t20.toFixed(2)} / ${k.inT.toFixed(1)} ${k.spun ? 'S' : ' '}| ${Math.round(p.pk).toString().padStart(3)}${p.spun ? 'S' : ' '} | ${l.pk.toFixed(1).padStart(5)} | ${ease.toFixed(1)}`);
  }
  rows.sort((a, b) => b[0] - a[0]); console.log('easiest -> hardest: ' + rows.map(([e, id]) => `${id} ${e.toFixed(1)}`).join(', '));
}
