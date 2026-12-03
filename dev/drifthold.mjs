// [hold] Can a drift be held and steered with modest inputs? Flat ground, the car put straight into a 30 deg drift at
// 70 km/h (rotating at the rate of a ~30 m arc, rears spinning a little), then a driver asks for 30 deg for 2 s, 45 deg,
// 20 deg, 35 deg (2 s each, 8 s in all). Drivers:
//   pad  : analog steering (phone tilt / stick, through the tilt filter), throttle analog
//   keys : countersteer key on/off (+ the turn key to add angle), gas key pulsed (keyboard)
// The driver aims the front wheels down the slide and trims angle mostly with the throttle, with modest gains and a 0.12 s
// reaction (no superhuman control). Reported per car: seconds held (15-60 deg, no spin), mean |angle error| vs the asked
// angle once settled (deg), how far the 45 / 20 deg asks were reached, spin / straightened.
//   node dev/drifthold.mjs run [--cars=a,b] [--assist=0] [--set=k:v] [--driver=pad|keys|both]
import { Sim, H } from './driftrig.mjs';
import * as INPUT from '../src/drift/input.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const cars = F('cars', 'ae86,missile,kaiju,ronin,brawler').split(','), AS = +F('assist', 0), DRV = F('driver', 'both');
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const want = (t) => (t < 2 ? 30 : t < 4 ? 45 : t < 6 ? 20 : 35) / DEG;

export function hold(id, driver = 'pad', as = AS, kmh = 70, b0 = 30) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v; Object.assign(v.S, SET); v.setSpec(v.S);
  const sp = kmh / 3.6, R = 30, b = b0 / DEG;
  // travelling +z, nose turned left of the travel by b (a left-hand drift: the slide is to the right of the nose)
  v.reset(0, 0, b, sp); v.vx = 0; v.vz = sp; v.r = sp / R;
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (sp / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.75) break; }
  v.wRear = sp * Math.cos(b) * 1.25 / v.S.wheelR; v.beta = b; v.u = sp * Math.cos(b);
  const q = [], tf = {}, lag = Math.round((process.env.LAG ? +process.env.LAG : 0.12) / H); let thrS = 0.8, ks = 0, pw = 0, held = 0, err = 0, ne = 0, pk45 = 0, lo20 = 99, spun = false, straight = false, alive = true, thrI = 0.7;
  sim.run(8, (s, t) => {
    const ab = Math.abs(v.beta), sb = Math.sign(v.beta) || 1, w = want(t);
    // countersteer: front wheels down the slide (the front axle's path), a little inside it, trimmed on the angle error
    const caster = Math.atan2(v.vlat - v.r * v.lf, Math.abs(v.u) + 1.5);
    let delta = -caster + sb * v.S.slipPeakA * (+process.env.LEAD || 1.0) - sb * (+process.env.KP || 1.2) * (ab - w) - (+process.env.KD || 0.1) * v.betaDot;     // + = left
    // throttle: integral + proportional on the angle (more gas = more angle), modest
    // a foot, not a servo: the pedal moves at most ~2 per second toward where the driver wants it
    thrI = clamp(thrI + (w - ab) * 1.0 * H, +(process.env.TMIN || 0.3), 1);
    const thrW = clamp(thrI + (w - ab) * (+process.env.KT || 0.8) - sb * v.betaDot * 0.08, 0, 1); thrS = thrS + clamp(thrW - thrS, -2 * H, 2 * H);
    let thr = thrS;
    let o;
    if (driver === 'pad') { const raw = clamp(-delta / v.S.steerLock, -1, 1); q.push([raw, thr]); const [st, th] = q.length > lag ? q.shift() : q[0];
      o = { steer: process.env.NOFILT ? st : INPUT.tiltCurve(INPUT.tiltFilter(tf, st, H)), digital: false, throttle: th }; }
    else { // keys: countersteer key while the slide is past the asked angle - 8 deg or growing, turn key if far short, else none
      const key = ab > w - 0.14 || sb * v.betaDot > 0.5 ? sb : ab < w - 0.3 ? -sb : 0; pw = (pw + H) % 0.16;
      q.push([key, thr > 0.85 ? 1 : thr < 0.12 ? 0 : (pw / 0.16 < thr ? 1 : 0)]); const [k, th] = q.length > lag ? q.shift() : q[0];
      ks = INPUT.keyRamp(ks, k, H); o = { steer: ks, digital: true, throttle: th }; }
    return { brake: 0, handbrake: 0, clutch: false, ...o };
  }, (s, t) => {
    if (process.env.TRACE && Math.round(t / H) % 24 === 0) console.log(t.toFixed(2), 'b', (v.beta * DEG).toFixed(1), 'r', (v.r * DEG).toFixed(0), 'kmh', (v.speed * 3.6).toFixed(0), 'st', (v.steer * DEG).toFixed(1), 'thr', v.throttle.toFixed(2), 'g', v.gear, 'sx', (v.wRear * v.S.wheelR - v.u).toFixed(1), 'F', v.slip[0].toFixed(1), 'R', v.slip[2].toFixed(1), v.slip[3].toFixed(1));
    const a = Math.abs(v.beta) * DEG; if (Math.abs(v.beta) > 100 / DEG || v.u < -1) spun = true; if (a < 8 && t > 0.5) straight = true;
    if (alive && !spun && !straight && a > 15 && a < 60) held += H; else alive = false;
    if (alive && t > 0.6 && (t % 2) > 0.8) { err += Math.abs(a - want(t) * DEG); ne++; }
    if (alive && t > 2 && t < 4) pk45 = Math.max(pk45, a); if (alive && t > 4 && t < 6) lo20 = Math.min(lo20, a);
  });
  return { held, err: ne ? err / ne : 0, pk45, lo20: lo20 > 90 ? 0 : lo20, spun, straight };
}
if (ARG[0] === 'run') {
  console.log(`assist ${AS}${Object.keys(SET).length ? ', set ' + JSON.stringify(SET) : ''}: held s of 8 | mean angle error deg | reached on the 45 ask / 20 ask | end`);
  const T = {};
  for (const drv of (DRV === 'both' ? ['pad', 'keys'] : [DRV])) for (const id of cars) {
    const o = hold(id, drv); const t = T[drv] || (T[drv] = { h: 0, e: 0, n: 0, five: 0, sp: 0 }); t.h += o.held; t.e += o.err; t.n++; t.five += o.held >= 5 ? 1 : 0; t.sp += o.spun ? 1 : 0;
    console.log(`${drv.padEnd(5)} ${id.padEnd(8)} ${o.held.toFixed(1).padStart(4)} s | err ${o.err.toFixed(1).padStart(4)} | 45 ask: ${Math.round(o.pk45)} / 20 ask: ${Math.round(o.lo20)} | ${o.spun ? 'SPUN' : o.straight ? 'straightened' : o.held >= 7.99 ? 'held' : 'left window'}`);
  }
  for (const [d, t] of Object.entries(T)) console.log(`${d}: mean held ${(t.h / t.n).toFixed(1)} s, held 5 s+ on ${t.five}/${t.n}, spins ${t.sp}, mean error ${(t.e / t.n).toFixed(1)} deg`);
}
