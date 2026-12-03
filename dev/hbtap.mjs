// [hb] The handbrake tap with the gas held. 70 km/h, the turn key held, handbrake 0.3 s (t 0.1-0.4) with the throttle at THR
// throughout; after the tap the driver either holds the countersteer key while the slide is past 12 deg ("hold") or lets go
// of the keys ("let go"). Over 5 s: peak slip angle, minimum and final speed (km/h), the speed lost while sliding, how long
// the clutch stayed open after the lever went down. Wanted: a 25-35 deg slide, 60+ km/h through it, never stopping.
//   node dev/hbtap.mjs run [--cars=a,b] [--assist=0] [--set=k:v]
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const cars = F('cars', 'ae86,missile,kaiju,ronin,brawler,sturm,veloce,skoll').split(','), AS = +F('assist', 0), DEG = 180 / Math.PI;
export function tap(id, thr, mode, as = AS) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v; Object.assign(v.S, SET); v.setSpec(v.S);
  v.reset(0, 0, 0, 70 / 3.6); for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (70 / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.75) break; }
  let ks = 0, pk = 0, vmin = 99, open = 0;
  sim.run(5, (s, t) => { const b = v.beta; const key = t < 0.6 ? -1 : mode === 'hold' && Math.abs(b) > 12 / DEG ? Math.sign(b) : 0; ks = keyRamp(ks, key, H);
    return { steer: ks, digital: true, throttle: thr, brake: 0, handbrake: t > 0.1 && t < 0.4 ? 1 : 0, clutch: false }; }, (s, t) => {
    pk = Math.max(pk, Math.abs(v.beta) * DEG); vmin = Math.min(vmin, v.speed * 3.6); if (t > 0.4 && v.clutch < 1) open = Math.max(open, t - 0.4); });
  return { pk, vmin, vend: v.speed * 3.6, open };
}
if (ARG[0] === 'run') {
  console.log(`assist ${AS}: handbrake 0.3 s at 70 km/h, key into the turn. peak deg / min km/h / km/h at 5 s (clutch open after release s)`);
  console.log('car       gas 0.8 hold            gas 0.8 let go          gas 0 hold              gas 0 let go');
  for (const id of cars) { const row = [id.padEnd(8)]; for (const [thr, m] of [[0.8, 'hold'], [0.8, 'go'], [0, 'hold'], [0, 'go']]) { const o = tap(id, thr, m); row.push(`${Math.round(o.pk)} / ${Math.round(o.vmin)} / ${Math.round(o.vend)} (${o.open.toFixed(2)})`.padEnd(24)); } console.log(row.join('')); }
}
