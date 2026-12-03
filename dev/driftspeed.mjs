// [hd] does the gas still drive the car in a drift? Every car on the flat 45 m circle with the rig's expert drift bot
// (dev/driftbot.js) steering, its handbrake/clutch used for entries, but the throttle forced flat (GAS) or shut (LIFT)
// after the first 1.5 s. Measured only while the car is really sideways (25-45 deg body slip): the mean rate of change of
// speed (km/h per second), the share of time spent in that window, and the share of engine torque that the traction
// control / drift limiter took away there.
//   node dev/driftspeed.mjs run [--assist=0] [--cars=a,b] [--R=45] [--angle=35] [--set=key:val]
import { Sim, H } from './driftrig.mjs';
import { DriftBot, Device } from './driftbot.js';
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const assist = +F('assist', 0), tgt = +F('angle', 35), R = +F('R', 45), SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(',');
const env = { half: () => 9, free: true, R, dir: 1, assist, curv: () => 1 / R, project(v) { return { s: 0, t: Math.hypot(v.x, v.z) - R }; }, headingAt(v) { return Math.atan2(v.z, -v.x); } };
export function held(id, thr, secs = 14) {
  const sim = new Sim(id, null, { scoring: false, assist }), v = sim.v; Object.assign(v.S, SET); v.setSpec(v.S);
  v.reset(R, 0, Math.PI, Math.min(38, Math.sqrt(0.78 * 9.81 * R) * 1.18)); v.gear = 2;
  const bot = new DriftBot({ skill: 'expert', angle: tgt }), dev = new Device('ideal');
  let acc = 0, n = 0, all = 0, cut = 0, kmh = 0, last = v.speed;
  sim.run(secs, () => { const o = dev.filter(bot.input(v, env, H), v, H); if (sim.t >= 1.5) o.throttle = thr; return o; }, () => {
    const dv = (v.speed - last) / H; last = v.speed; if (sim.t < 2) return; all++;
    const b = Math.abs(v.beta) * 57.3; if (b < 25 || b > 45 || v.speed < 5) return;
    acc += dv * 3.6; n++; cut += 1 - (v.tcCut ?? 1) * v.powerCut; kmh += v.speed * 3.6;
  });
  return { acc: acc / (n || 1), share: n / all, cut: cut / (n || 1), kmh: kmh / (n || 1) };
}
if (!process.env.DS_LIB) {
  console.log(`assist ${assist}, ${R} m circle, expert drift bot steering, gas forced. While 25-45 deg sideways: speed change km/h per s  (time share sideways, mean km/h, power cut)`);
  for (const id of cars) {
    const f = (r) => `${(r.acc >= 0 ? '+' : '') + r.acc.toFixed(1)} km/h/s (${Math.round(r.share * 100)}%, ${r.kmh.toFixed(0)} km/h, cut ${Math.round(r.cut * 100)}%)`;
    console.log(`${id.padEnd(8)} GAS ${f(held(id, 1)).padEnd(40)} LIFT ${f(held(id, 0))}`);
  }
}
