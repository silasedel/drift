// [career] lap-time estimate for the circuits' bronze / silver / gold targets: the td_drive.mjs tidy center-line driver
// (brakes for what is coming, no drifting) at a corner-speed plan, one flying lap.
//   node dev/laptime.mjs --map=circuit,cota --car=s13,a90 [--alat=8.2,10.5] [--mods=s13:tires_semi,engine_stage2]
import { Sim } from './driftrig.mjs';
const ARG = process.argv.slice(2), FLAG = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const maps = FLAG('map', 'circuit,cota').split(','), cars = FLAG('car', 's13').split(','), alats = FLAG('alat', '8.2,10.5').split(',').map(Number);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const IN = (o) => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false, ...o });
function speedPlan(tr, aLat, aBrake = 7, vTop = 95) {
  const n = tr.n, v = new Float32Array(n);
  for (let i = 0; i < n; i++) { const k = Math.abs((tr.head[Math.min(n - 1, i + 1)] - tr.head[Math.max(0, i - 1)]) / (2 * tr.ds)); v[i] = Math.min(vTop, Math.sqrt(aLat / Math.max(k, 1e-4))); }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * aBrake * tr.ds));
  return v;
}
for (const id of maps) for (const aLat of alats) {
  const probe = new Sim(cars[0], id, { scoring: false }), tr = probe.track, plan = speedPlan(tr, aLat);
  for (const car of cars) {
    const sim = new Sim(car, id, { scoring: false, assist: 0.65 }), v = sim.v, road = sim.road;
    let laps = 0, t0 = null, lapT = null;
    sim.run(road.lapLength * 2.2 / 10, () => {
      const s = v.hintS, look = 7 + v.speed * 0.42, e = wrapA(Math.atan2(tr.x(s + look) - v.x, tr.z(s + look) - v.z) - v.h);
      const vt = plan[clamp(Math.round((s + 4) / tr.ds), 0, tr.n - 1)];
      return IN({ steer: clamp(-e * 2.6, -1, 1), throttle: v.speed < vt - 0.5 ? (Math.abs(v.beta) > 0.25 ? 0.4 : 1) : v.speed < vt + 0.5 ? 0.3 : 0, brake: v.speed > vt + 1 ? clamp((v.speed - vt) * 0.35, 0.2, 1) : 0 });
    }, () => {
      const w = road.wrapS(v.hintS); if (w < v.hintS) { laps++; if (laps === 1) t0 = sim.t; else if (laps === 2) { lapT = sim.t - t0; return false; } } v.hintS = w;
    });
    console.log(`${id.padEnd(8)} aLat ${aLat}  ${car.padEnd(9)} flying lap ${lapT ? lapT.toFixed(1) + ' s' : 'DNF'}  hits ${sim.hits}`);
  }
}
