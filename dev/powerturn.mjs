import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
const cars = (process.argv[2] || 'skoll,tempesta,veloce,sturm,rival,missile,brawler,kaiju').split(',');
for (const id of cars) { const row = [id.padEnd(8)]; for (const kmh of [50, 90, 130]) for (const thr of [1, 0.6]) {
  const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v; v.reset(0, 0, 0, kmh / 3.6);
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.7) break; }
  sim.run(0.3, () => ({ steer: 0, throttle: 0.3, brake: 0, handbrake: 0 }));
  let ks = 0, bmax = 0, t = 0;
  sim.run(3, () => { ks = keyRamp(ks, 1, H); t += H; return { steer: ks, digital: true, throttle: t > 0.3 ? thr : 0.3, brake: 0, handbrake: 0 }; }, () => { bmax = Math.max(bmax, Math.abs(v.beta) * 57.3); });
  row.push(`${kmh}/${thr}:${bmax > 60 ? 'SPIN' : Math.round(bmax) + '°'}`.padEnd(13)); }
  console.log(row.join(' ')); }
