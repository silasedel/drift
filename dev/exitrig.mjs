// [exit] Leaving a drift (the user's "exit snap / pendulum" and "drift lock"). Flat ground, the car put into a 35 deg
// left-hand drift at 70 km/h and held there by an analog driver for 1.5 s; then the ACTION, on the keys (keyRamp) or a
// stick, for 3 s. Reported per car: the angle the other way at its peak (deg; a pendulum / an unwanted switch) and the
// seconds until under 8 deg (exit time). Angles are the REAR axle's slip angle.
//   release : steering let go (0), gas 0.4                      -> wanted: settles straight, other way < 10 deg
//   gentle  : steering gently into the turn (0.3), gas 0.4       -> wanted: settles / tightens, other way < 10 deg
//   out     : full countersteer (steer out of the turn), gas lifted -> wanted: under 8 deg within ~1 s, other way < 10
//   switch  : countersteer flick 0.35 s with a lift, then the key the other way with the gas -> wanted: a drift the other
//             way (15+ deg held 0.5 s)
// Plus entry: from 70 km/h, the turn key + a 0.3 s handbrake with gas 0.8: peak rate the angle grows (deg/s) and the
// angle at 1 s (a snap = a huge rate).
//   into / light (--model): full steer into the turn / a light countersteer (0.15), gas 0.7: the angle should grow, a spin is allowed
//   node dev/exitrig.mjs [--assist=0] [--cars=a,b] [--set=k:v]
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const cars = F('cars', 'ae86,missile,kaiju,ronin,brawler,sturm').split(','), AS = +F('assist', 0), DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mk = (id) => { const sim = new Sim(id, null, { scoring: false, assist: AS }), v = sim.v; Object.assign(v.S, SET); v.setSpec(v.S); return sim; };
export function exitTest(id, act, dev) {
  const sim = mk(id), v = sim.v, sp = 70 / 3.6, b = 35 / DEG;
  v.reset(0, 0, b, sp); v.vx = 0; v.vz = sp; v.r = sp / 30;
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (sp / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.75) break; }
  v.wRear = sp * Math.cos(b) * 1.25 / v.S.wheelR; v.beta = b;
  let ks = 0, opp = 0, tOut = null, oppT = 0, oppHeld = false, spun = false, pk = 0;
  sim.run(4.5, (s, t) => {
    const sb = Math.sign(v.beta) || 1, ab = Math.abs(v.beta);
    if (t < 1.5) { const cas = Math.atan2(v.vlat - v.r * v.lf, Math.abs(v.u) + 1.5), d = -cas + sb * v.S.slipPeakA - sb * 1.2 * (ab - b) - 0.1 * v.betaDot;
      ks = clamp(-d / v.S.steerLock, -1, 1); return { steer: ks, digital: false, throttle: clamp(0.7 + (b - ab), 0.3, 1), brake: 0, handbrake: 0, clutch: false }; }
    const ta = t - 1.5; let want = 0, thr = 0.4;                         // the drift is to the right of the nose (beta > 0): countersteer = steer right (+)
    if (act === 'gentle') want = -0.3; if (act === 'out') { want = 1; thr = 0; } if (act === 'into') { want = -1; thr = 0.7; } if (act === 'light') { want = 0.15; thr = 0.7; }
    if (act === 'switch') { if (ta < 0.35) { want = 1; thr = 0; } else { want = 1; thr = 1; } }
    if (dev === 'keys') { ks = keyRamp(ks, Math.sign(want), H); if (act === 'gentle') ks = keyRamp(ks, (ta % 0.3) < 0.1 ? -1 : 0, H); }
    else ks += clamp(want - ks, -6 * H, 6 * H);
    return { steer: ks, digital: dev === 'keys', throttle: thr, brake: 0, handbrake: 0, clutch: false };
  }, (s, t) => {
    if (process.env.TRACE && Math.round(t / H) % 36 === 0 && t > 1.3) console.log(t.toFixed(2), 'b', (v.beta * DEG).toFixed(0), 'r', (v.r * DEG).toFixed(0), 'st', (v.steer * DEG).toFixed(0), 'trav', (Math.atan2(v.vlat - v.r * v.lf, Math.abs(v.u)) * DEG).toFixed(0), 'kmh', (v.speed * 3.6).toFixed(0), 'F', v.slip[0].toFixed(1), 'R', v.slip[2].toFixed(1), 'g', v.gear);
    if (t < 1.5) return; const bb = Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3)) * DEG;   // the REAR axle's slip angle (a tight grip turn has body slip from geometry alone) if (Math.abs(bb) > 100 || v.u < -1) spun = true;
    if (tOut == null && Math.abs(bb) < 8) tOut = t - 1.5; pk = Math.max(pk, bb);
    if (-bb > opp) opp = -bb; oppT = -bb > 15 ? oppT + H : 0; if (oppT > 0.5) oppHeld = true;
  });
  return { opp, tOut, oppHeld, spun, pk };
}
export function entry(id, dev) {
  const sim = mk(id), v = sim.v; v.reset(0, 0, 0, 70 / 3.6); let ks = 0, rate = 0, b1 = 0;
  sim.run(1.5, (s, t) => { ks = dev === 'keys' ? keyRamp(ks, -1, H) : ks + clamp(-0.8 - ks, -6 * H, 6 * H); return { steer: ks, digital: dev === 'keys', throttle: 0.8, brake: 0, handbrake: t > 0.1 && t < 0.4 ? 1 : 0, clutch: false }; },
    (s, t) => { rate = Math.max(rate, Math.abs(v.betaDot) * DEG); if (t <= 1 + H / 2) b1 = Math.abs(v.beta) * DEG; });
  return { rate, b1 };
}
if (!process.env.EXIT_LIB || ARG[0] === 'lib') {
  console.log(`assist ${AS}${Object.keys(SET).length ? ' set ' + JSON.stringify(SET) : ''}: other-way peak deg / exit s (under 8 deg) per action; switch: other-way peak, held?; entry: peak deg/s, deg at 1 s`);
  const T = { pend: 0, n: 0, out: 0, sw: 0, ns: 0 };
  for (const dev of ['keys', 'pad']) for (const id of cars) {
    const row = [`${dev.padEnd(4)} ${id.padEnd(8)}`];
    for (const act of ['release', 'gentle', 'out']) { const o = exitTest(id, act, dev); row.push(`${act} ${Math.round(o.opp)}/${o.tOut == null ? '-' : o.tOut.toFixed(1)}${o.spun ? 'S' : ''}`.padEnd(16)); T.n++; if (o.opp > 10 || o.spun) T.pend++; if (act === 'out' && o.tOut != null && o.tOut < 1.2 && o.opp < 10) T.out++; }
    const w = exitTest(id, 'switch', dev); row.push(`switch ${Math.round(w.opp)}${w.oppHeld ? ' held' : ''}${w.spun ? 'S' : ''}`.padEnd(16)); T.ns++; if (w.oppHeld && !w.spun) T.sw++;
    const e = entry(id, dev); row.push(`entry ${Math.round(e.rate)}/s ${Math.round(e.b1)}deg`);
    console.log(row.join(' '));
  }
  if (ARG.includes('--model')) for (const dev of ['keys', 'pad']) for (const id of cars) { const r = ['into', 'light'].map((a) => { const o = exitTest(id, a, dev); return `${a} peak ${Math.round(o.pk)}${o.spun ? ' SPUN' : ''}`.padEnd(18); }); console.log(`${dev} ${id.padEnd(8)} ${r.join(' ')}`); }
  console.log(`pendulum (other way > 10 deg or spin): ${T.pend}/${T.n} | steer-out exits < 1.2 s: ${T.out}/${T.ns} | switches held: ${T.sw}/${T.ns}`);
}
