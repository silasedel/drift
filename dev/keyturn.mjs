// keyboard cornering check: hold a steer key at a speed, throttle holding speed, assist 0
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
const cars = (process.argv[2] || 'kite,missile,ronin,sturm,skoll').split(',');
const rows = [];
for (const id of cars) for (const kmh of [50, 80, 110]) {
  const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v; v.reset(0, 0, 0, kmh / 3.6);
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.75) break; }
  sim.run(0.5, () => ({ steer: 0, throttle: 0.4, brake: 0, handbrake: 0 }));
  let ks = 0, h0 = v.h, b03 = 0, bmax = 0, gs = 0, n = 0, t = 0;
  sim.run(3, () => { ks = keyRamp(ks, 1, H); t += H; return { steer: ks, digital: true, throttle: Math.max(0, Math.min(1, (kmh / 3.6 - v.speed) * 0.4 + 0.3)), brake: 0, handbrake: 0 }; }, () => {
    const b = Math.abs(v.beta) * 57.3; if (t < 0.35) b03 = Math.max(b03, b); bmax = Math.max(bmax, b);
    if (t > 1) { gs += Math.abs(v.speed * v.r) / 9.81; n++; }
  });
  const turned = Math.abs(v.h - h0) * 57.3;
  rows.push(`${id.padEnd(8)} ${String(kmh).padStart(3)}  latG ${(gs / n).toFixed(2)}  turned ${turned.toFixed(0).padStart(4)}°  slipMax ${bmax.toFixed(0).padStart(3)}°  slip@0.35s ${b03.toFixed(0).padStart(2)}°  end ${Math.round(v.speed * 3.6)} km/h${bmax > 45 ? '  SPIN' : ''}`);
}
console.log(rows.join('\n'));
