import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
const id = process.argv[2] || 'kite', kmh = +(process.argv[3] || 120);
const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v; v.reset(0, 0, 0, kmh / 3.6);
for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.75) break; }
sim.run(0.5, () => ({ steer: 0, throttle: 0.4, brake: 0, handbrake: 0 }));
let ks = 0, t = 0, next = 0; const out = [];
sim.run(3, () => { ks = keyRamp(ks, 1, H); t += H; return { steer: ks, digital: true, throttle: 0.5, brake: 0, handbrake: 0 }; }, () => { if (t >= next) { next += 0.15; out.push(`${t.toFixed(2)} r${(v.r * 57.3).toFixed(0)} β${(v.beta * 57.3).toFixed(1)} δ${((v.steer ?? 0) * 57.3).toFixed(1)} v${(v.speed * 3.6).toFixed(0)} g${v.gear}`); } });
console.log(out.join('\n'));
