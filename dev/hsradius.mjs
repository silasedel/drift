// [hd] keyboard cornering at speed: every car, full key held (the game's keyRamp), throttle holding the entry speed
// ("hold") or lifted ("lift"). Steady state over the last 1.5 s: radius, lateral g, peak body slip; SPIN if slip > 30 deg.
//   node dev/hsradius.mjs run [--assist=0] [--cars=a,b] [--mode=hold|lift|both]
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const assist = +F('assist', 0), modes = F('mode', 'hold') === 'both' ? ['hold', 'lift'] : F('mode', 'hold') === 'all' ? ['hold', 'lift', 'floor', 'brake'] : [F('mode', 'hold')];
const all = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars.map((c) => c.id);
const cars = F('cars', all.join(',')).split(','), speeds = [40, 60, 80, 100, 130, 160];
export function corner(id, kmh, mode = 'hold', as = assist, secs = 4) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v, vt = kmh / 3.6; v.reset(0, 0, 0, vt);
  sim.run(0.3, () => ({ steer: 0, throttle: 0.3, brake: 0, handbrake: 0 }));
  let ks = 0, t = 0, R = 0, g = 0, n = 0, bmax = 0, turned = 0, h0 = v.h, spin = false;
  sim.run(secs, () => { ks = keyRamp(ks, -1, H); t += H; const thr = mode === 'lift' || mode === 'brake' ? 0 : mode === 'floor' ? 1 : Math.max(0, Math.min(1, (vt - v.speed) * 0.5 + 0.25)); return { steer: ks, digital: true, throttle: thr, brake: mode === 'brake' && t < 1.2 ? 1 : 0, handbrake: 0 }; },
    () => { const b = Math.abs(v.beta) * 57.3; bmax = Math.max(bmax, b); if (b > 30) spin = true;
      if (t > secs - 1.5) { R += v.speed / Math.max(Math.abs(v.r), 1e-3); g += v.speed * Math.abs(v.r) / 9.81; n++; } });
  turned = Math.abs(v.h - h0) * 57.3;
  return { R: R / n, g: g / n, bmax, spin, end: v.speed * 3.6, steer: Math.abs(v.steer) * 57.3 };
}
if (!process.env.HSR_LIB) {
  for (const mode of modes) {
    console.log(`\nmode=${mode} assist=${assist}   cells: radius m / lateral g / peak slip deg (end km/h)`);
    console.log('car     ' + speeds.map((s) => String(s).padStart(22)).join(''));
    for (const id of cars) {
      let row = id.padEnd(8);
      for (const kmh of speeds) { const r = corner(id, kmh, mode); row += `${r.R.toFixed(0).padStart(5)}m ${r.g.toFixed(2)}g ${r.bmax.toFixed(0).padStart(2)}°${r.spin ? 'S' : ' '}(${Math.round(r.end)})`.padStart(22); }
      console.log(row);
    }
  }
}
