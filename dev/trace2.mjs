import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
const id = process.argv[2], kmh = +process.argv[3];
const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v; v.reset(0, 0, 0, kmh / 3.6);
for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.7) break; }
sim.run(0.3, () => ({ steer: 0, throttle: 0.3, brake: 0, handbrake: 0 }));
let ks = 0, t = 0, nx = 0; const out = [];
sim.run(3, () => { ks = keyRamp(ks, 1, H); t += H; return { steer: ks, digital: true, throttle: t > 0.3 ? 1 : 0.3, brake: 0, handbrake: 0 }; }, () => { if (t >= nx) { nx += 0.2; out.push(`${t.toFixed(1)} β${(v.beta * 57.3).toFixed(0)} g${v.gear} tc${(v.tcCut ?? 1).toFixed(2)} wR${(v.wRear * v.S.wheelR - v.u).toFixed(1)} v${(v.speed * 3.6).toFixed(0)} shift${(v.shiftT||0).toFixed(2)}`); } });
console.log(out.join('\n'));
