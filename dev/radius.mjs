import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
const cars = (process.argv[2] || 'missile,spindle,kaiju,brawler,sturm,skoll').split(',');
for (const id of cars) { const row = [id.padEnd(8)];
  for (const kmh of [15, 30, 50, 70]) {
    const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v; v.reset(0, 0, 0, kmh / 3.6); v.gear = kmh < 25 ? 1 : 2;
    let ks = 0, t = 0, rs = 0, n = 0;
    sim.run(3, () => { ks = keyRamp(ks, 1, H); t += H; return { steer: ks, digital: true, throttle: Math.max(0, Math.min(1, (kmh / 3.6 - v.speed) * 0.5 + 0.15)), brake: 0, handbrake: 0 }; }, () => { if (t > 1.5 && Math.abs(v.r) > 0.01) { rs += v.speed / Math.abs(v.r); n++; } });
    row.push(`${kmh}km/h R=${(rs / n).toFixed(1)}m δ${(Math.abs(v.steer) * 57.3).toFixed(0)}° β${Math.round(Math.abs(v.beta) * 57.3)}`);
  }
  console.log(row.join('  ')); }
