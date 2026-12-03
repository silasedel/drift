// [cnt] The user's countersteer test. Flat ground, the car in a 35 deg left-hand drift at 70 km/h (rotating like a ~30 m
// arc, rears spinning), then a CONSTANT countersteer input (steer right, 0.4 .. 1.0) and a constant moderate throttle for
// 2.5 s, assist from --assist. Device: keys (the key held, through keyRamp; on/off only, so 1.0), pad (stick/mouse: the value
// as is), tilt (the phone filter). Reported per input: slip angle at 1 and 2.5 s (deg, + = still drifting left), the yaw
// rate (deg/s, + = still turning left), how much the travel direction turned in 2.5 s (deg, + = left), front slip vs peak
// (F; ~1 = the fronts pulling at their limit), front wheel angle relative to the front axle's path (deg, + = inside the path
// = pulling the nose into the turn, - = outside = pulling it back out). Wanted: more countersteer -> less angle, the drift
// held at moderate countersteer, nothing spinning or snapping straight.
//   node dev/countersteer.mjs run [--cars=a,b] [--assist=0] [--thr=0.6] [--set=k:v]
import { Sim, H } from './driftrig.mjs';
import * as INPUT from '../src/drift/input.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const cars = F('cars', 'ae86,missile,kaiju,ronin,brawler').split(','), AS = +F('assist', 0), THR = +F('thr', 0.6);
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function cnt(id, dev, s, thr = THR, as = AS, kmh = 70, b0 = 35) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v; Object.assign(v.S, SET); v.setSpec(v.S);
  const sp = kmh / 3.6, b = b0 / DEG; v.reset(0, 0, b, sp); v.vx = 0; v.vz = sp; v.r = sp / 30;
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (sp / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.75) break; }
  v.wRear = sp * Math.cos(b) * 1.25 / v.S.wheelR; v.beta = b; v.steer = -b * 0.8;
  let ks = 0.3, tf = {}, b1 = null, fs = 0, rel = 0, n = 0, spun = false; const h0 = Math.atan2(v.vx, v.vz);
  sim.run(2.5, (s2, t) => { let st;
    if (dev === 'keys') { ks = INPUT.keyRamp(ks, 1, H); st = ks; } else if (dev === 'tilt') st = INPUT.tiltCurve(INPUT.tiltFilter(tf, s, H)); else st = s;
    return { steer: st, digital: dev === 'keys', throttle: thr, brake: 0, handbrake: 0, clutch: false }; }, (s2, t) => {
    if (b1 == null && t >= 1) b1 = v.beta * DEG; if (Math.abs(v.beta) * DEG > 100 || v.u < -1) spun = true;
    if (t > 0.5) { fs += (v.slip[0] + v.slip[1]) / 2; const trav = Math.atan2(v.vlat - v.r * v.lf, Math.abs(v.u)); rel += (v.steer + trav) * DEG; n++; }   // steer + = left; trav + = axle moving right: (steer + trav) > 0 = wheels inside the path
  });
  let dh = Math.atan2(v.vx, v.vz) - h0; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  return { b1, b2: v.beta * DEG, r: v.r * DEG, turned: -dh * DEG, fs: fs / n, rel: rel / n, spun };
}
if (ARG[0] === 'run') {
  console.log(`assist ${AS}, throttle ${THR}${Object.keys(SET).length ? ', set ' + JSON.stringify(SET) : ''}. Per countersteer: angle @1s/@2.5s | yaw deg/s | travel turned deg | F vs peak | wheels vs axle path deg`);
  for (const id of cars) for (const dev of ['pad', 'tilt', 'keys']) {
    const row = [`${id.padEnd(8)} ${dev.padEnd(4)}`];
    for (const s of (dev === 'keys' ? [1] : [0.4, 0.6, 0.8, 1.0])) { const o = cnt(id, dev, s); row.push(`${s}: ${Math.round(o.b1)}/${Math.round(o.b2)}${o.spun ? 'S' : ''} r${Math.round(o.r)} t${Math.round(o.turned)} F${o.fs.toFixed(1)} w${Math.round(o.rel)}`.padEnd(34)); }
    console.log(row.join(''));
  }
}
