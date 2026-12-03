import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
const over = +(process.argv[2] || 1.05);
for (const id of ['missile', 'ronin', 'sturm']) for (const kmh of [60, 110, 150]) for (const lift of [0, 1]) {
  const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v; v.S.keyOver = over; v.reset(0, 0, 0, kmh / 3.6);
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.75) break; }
  sim.run(0.4, () => ({ steer: 0, throttle: 0.4, brake: 0, handbrake: 0 }));
  let ks = 0, h0 = v.h, bmax = 0, x0 = v.x, z0 = v.z, t = 0, t90 = null;
  sim.run(4, () => { ks = keyRamp(ks, 1, H); t += H; return { steer: ks, digital: true, throttle: lift ? 0 : 0.55, brake: 0, handbrake: 0 }; }, () => { bmax = Math.max(bmax, Math.abs(v.beta) * 57.3); if (t90 == null && Math.abs(v.h - h0) > Math.PI / 2) t90 = t; });
  console.log(`${id.padEnd(8)}${String(kmh).padStart(4)} ${lift ? 'lift ' : 'power'} 90° in ${t90 ? t90.toFixed(2) + 's' : ' >4s '}  turned ${(Math.abs(v.h - h0) * 57.3).toFixed(0).padStart(4)}°  slipMax ${bmax.toFixed(0).padStart(3)}°  end ${Math.round(v.speed * 3.6)}`);
}
