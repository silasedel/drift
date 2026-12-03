import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
for (const id of ['kite', 'missile']) for (const kmh of [80, 120]) {
  const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v; v.reset(0, 0, 0, kmh / 3.6);
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.75) break; }
  sim.run(0.5, () => ({ steer: 0, throttle: 0.4, brake: 0, handbrake: 0 }));
  let ks = 0, t = 0; const at = {}, h0 = v.h;
  sim.run(2, () => { ks = keyRamp(ks, 1, H); t += H; return { steer: ks, digital: true, throttle: 0.5, brake: 0, handbrake: 0 }; }, () => { for (const T of [0.1, 0.25, 0.5, 1, 2]) if (!at[T] && t >= T) at[T] = `${(Math.abs(v.r) * 57.3).toFixed(0)}°/s δ${(Math.abs(v.delta ?? v.steer ?? 0) * 57.3).toFixed(1)}°`; });
  console.log(id, kmh, JSON.stringify(at), 'turned', (Math.abs(v.h - h0) * 57.3).toFixed(0));
}
