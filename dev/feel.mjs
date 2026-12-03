// [feel] The driving-feel numbers the user asked about, per car, flat ground, keyboard path unless noted.
//   node dev/feel.mjs run [--cars=a,b] [--assist=0] [--set=key:val,...] [--only=power,drift,recover,scrub]
//
// power   : key held into a turn, then the gas floored (2nd gear) from 30 km/h for 3 s. While the car passes 40-70 km/h:
//           turn kept = the curvature the car actually follows / the curvature a held key gives at a steady speed (100% =
//           the throttle costs no turning; low = plows), front slip vs peak, front axle's share of the weight.
// drift   : handbrake entry from 65 km/h, then a driver holding ~35 deg with countersteer (wheels down the slide, 0.1 s
//           late) and throttle modulation on the angle (analog pedal, or --keys: pulse-width on a key). Seconds in the
//           15-55 deg window out of 8 s (the sustained-drift window), mean angle, spins.
// recover : thrown to 60 deg still rotating, the driver countersteers (opposite key, released at 15 deg), gas held:
//           caught = back under 45 deg within 1.5 s (a save into a drift counts) without spinning (> 100 deg) and
//           without swinging back past 45 deg the other way. Three cases: 70 km/h at once / 70 and 100 km/h whipping
//           round at 1.3 rad/s with a 0.25 s late reaction.
// flick   : a transition: left drift at ~35 deg, then the key flicked the other way: does it swing into a right drift
//           (peak angle the other way and whether it holds 15+ deg for 0.5 s) without spinning.
// scrub   : in a 40 deg slide at 70 km/h, gas off, key into the turn: speed lost in 1 s (km/h) and how far the travel
//           direction turned (deg) = how much the car follows the steering instead of sliding on.
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
import * as INPUT from '../src/drift/input.js';
import { DriftBot, Device } from './driftbot.js';
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', 'kaiju,brawler,missile,spindle,ronin,rival,sturm,veloce,tempesta,skoll').split(','), AS = +F('assist', 0), ONLY = F('only', 'power,drift,recover,flick,scrub').split(','), KEYS = ARG.includes('--keys');
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mk = (id, as = AS) => { const sim = new Sim(id, null, { scoring: false, assist: as }); Object.assign(sim.v.S, SET); sim.v.setSpec(sim.v.S); const run = sim.run.bind(sim); sim.run = (secs, fn, each) => run(secs, (s, t) => { const o = fn(s, t); return o && { steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, digital: false, ...o }; }, each); return sim; };
const gearFor = (v, kmh, top = 0.8) => { for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * top) break; } };
const f0 = (x) => String(Math.round(x)), f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);

// steady curvature of a held key at speed kmh (1/m)
function steadyK(id, kmh) {
  const sim = mk(id), v = sim.v; v.reset(0, 0, 0, kmh / 3.6); let ks = 0, k = 0, n = 0;
  sim.run(3, () => { ks = keyRamp(ks, 1, H); return { steer: ks, digital: true, throttle: clamp((kmh / 3.6 - v.speed) * 2 + 0.3, 0, 1) }; }, (s, t) => { if (t > 2 && v.speed > 3) { k += Math.abs(v.r) / v.speed; n++; } });
  return k / n;
}
export function power(id, kmh0 = 45) {
  // key held at a steady kmh0, then the gas floored for 3 s in the gear the box picked (no power-over counted: only while
  // the body slip stays under 8 deg). Curvature kept vs a held key at a steady speed, over 45-80 km/h.
  const sp = [45, 55, 65, 80], ref = Object.fromEntries(sp.map((k) => [k, steadyK(id, k)]));
  const kRef = (k) => { for (let i = 0; i < sp.length - 1; i++) if (k <= sp[i + 1]) return ref[sp[i]] + (ref[sp[i + 1]] - ref[sp[i]]) * clamp((k - sp[i]) / (sp[i + 1] - sp[i]), 0, 1); return ref[80]; };
  const sim = mk(id), v = sim.v; v.reset(0, 0, 0, kmh0 / 3.6); let ks = 0;
  sim.run(2, () => { ks = keyRamp(ks, 1, H); return { steer: ks, digital: true, throttle: clamp((kmh0 / 3.6 - v.speed) * 2 + 0.3, 0, 1) }; });
  let kept = 0, n = 0, fs = 0, fw = 0, bmax = 0, ax = 0;
  sim.run(3, () => ({ steer: 1, digital: true, throttle: 1 }), () => {
    const kmh = v.speed * 3.6, b = Math.abs(v.beta) * DEG; bmax = Math.max(bmax, b); if (kmh < 45 || kmh > 80 || b > 8) return;
    kept += (Math.abs(v.r) / v.speed) / kRef(kmh); fs += (v.slip[0] + v.slip[1]) / 2; fw += (v.Fz[0] + v.Fz[1]) / (v.Fz[0] + v.Fz[1] + v.Fz[2] + v.Fz[3]); ax += v.axF / 9.81; n++;
  });
  return n ? { kept: kept / n, fs: fs / n, fw: fw / n, bmax, ax: ax / n } : { kept: 0, fs: 0, fw: 0, bmax, ax: 0 };
}
// drift-holding driver
function holder(v, st, want) {
  const sb = Math.sign(v.beta) || 1, ab = Math.abs(v.beta), S = v.S;
  const caster = Math.atan2(v.vlat - v.r * v.lf, Math.abs(v.u) + 1.5);
  const delta = -caster + sb * S.slipPeakA * 0.8 - sb * (+process.env.KP || 1.5) * (ab - want) - (+process.env.KD || 0.15) * v.betaDot;    // + = left
  st.q.push(clamp(-delta / S.steerLock, -1, 1)); const steer = st.q.length > 24 ? st.q.shift() : st.q[0];
  // throttle: more when the angle is short of the target or falling, less when past it or growing
  let thr = clamp(0.85 + (want - ab) * 1.2 - sb * v.betaDot * 0.15, 0.35, 1);
  if (KEYS) { st.pw = ((st.pw || 0) + H) % 0.16; thr = st.pw / 0.16 < thr ? 1 : 0; }
  return { steer, thr };
}
export function drift(id, kmh = 65) {
  const sim = mk(id), v = sim.v; v.reset(0, 0, 0, kmh / 3.6); gearFor(v, kmh, 0.75);
  const st = { q: [] }, want = 35 / DEG; let ks = 0, inT = 0, sum = 0, n = 0, spun = false;
  sim.run(8.4, () => { const t = sim.t; if (t < 0.5) { ks = keyRamp(ks, -1, H); return { steer: ks, digital: true, throttle: 0.8, handbrake: t > 0.1 && t < 0.42 ? 1 : 0 }; }
    const h = holder(v, st, want); return { steer: h.steer, digital: false, throttle: h.thr }; }, () => {
    if (process.env.TRACE && Math.round(sim.t / H) % 48 === 0) console.log(sim.t.toFixed(1), 'b', (v.beta * DEG).toFixed(0), 'r', (v.r * DEG).toFixed(0), 'kmh', (v.speed * 3.6).toFixed(0), 'st', (v.steer * DEG).toFixed(0), 'thr', v.throttle.toFixed(2), 'g', v.gear, 'sx', (v.wRear * v.S.wheelR - v.u).toFixed(1), 'slipR', v.slip[2].toFixed(1), v.slip[3].toFixed(1));
    if (sim.t < 0.4) return; const b = Math.abs(v.beta) * DEG; if (b > 15 && b < 55) inT += H; sum += b; n++; if (b > 100 || v.u < -1) spun = true;
  });
  return { inT, mean: sum / n, spun, kmh: v.speed * 3.6 };
}

// sustained drift, two drivers. keys: assist MEDIUM, handbrake entry at 65 km/h, key released at 0.9 s, the gas key pulsed
// on the angle (held below 38 deg, ~50% duty above, off past 50). bot: the rig's expert drift bot on a 45 m circle
// (assist from --assist, analog), 14 s. Seconds in the 15-55 deg window; spins.
export function driftKeys(id, as = 0.65) {
  const sim = mk(id, as), v = sim.v; v.reset(0, 0, 0, 65 / 3.6); gearFor(v, 65, 0.75);
  let ks = 0, inT = 0, spun = false, pw = 0;
  sim.run(8.4, () => { const t = sim.t, b = Math.abs(v.beta) * DEG; ks = keyRamp(ks, t < 0.9 ? -1 : as > 0 ? 0 : b > 12 ? Math.sign(v.beta) : 0, H); pw = (pw + H) % 0.16;
    const thr = t < 0.9 ? 1 : b < 38 ? 1 : b < 50 ? (pw < 0.08 ? 1 : 0) : 0;
    return { steer: ks, digital: true, throttle: thr, handbrake: t > 0.1 && t < 0.42 ? 1 : 0 }; }, () => { if (sim.t < 0.4) return; const b = Math.abs(v.beta) * DEG; if (b > 15 && b < 55) inT += H; if (b > 100 || v.u < -1) spun = true; });
  return { inT, spun };
}
export function driftBot(id, secs = 14) {
  const R = 45, sim = mk(id), v = sim.v, env = { half: () => 9, free: true, R, dir: 1, assist: AS, curv: () => 1 / R, project(w) { return { s: 0, t: Math.hypot(w.x, w.z) - R }; }, headingAt(w) { return Math.atan2(w.z, -w.x); } };
  v.reset(R, 0, Math.PI, Math.min(38, Math.sqrt(0.78 * 9.81 * R) * 1.18)); v.gear = 2;
  const bot = new DriftBot({ skill: 'expert', angle: 35 }), dev = new Device('ideal');
  let inT = 0, spins = 0, sp = false;
  sim.run(secs, () => dev.filter(bot.input(v, env, H), v, H), () => { const b = Math.abs(v.beta) * DEG; if (b > 15 && b < 55) inT += H; const s2 = b > 110 || v.u < -1; if (s2 && !sp) spins++; sp = s2 ? true : b < 45 ? false : sp; });
  return { inT, spins };
}

// steering response on the keys: a held key from straight at kmh: wheel angle (deg) and yaw rate at 0.1 / 0.3 / 0.5 s,
// time to 90% of the steady yaw rate, the radius after 2.5 s; and a 0.06 s tap: peak wheel angle and heading change.
export function resp(id, kmh) {
  const run = (hold) => { const sim = mk(id), v = sim.v; v.reset(0, 0, 0, kmh / 3.6); let ks = 0; const o = { w: [], r: [] };
    sim.run(2.5, (s, t) => { ks = keyRamp(ks, t < hold ? 1 : 0, H); return { steer: ks, digital: true, throttle: clamp((kmh / 3.6 - v.speed) * 2 + 0.3, 0, 1) }; }, (s, t) => {
      for (const q of [0.1, 0.3, 0.5]) if (Math.abs(t - q) < H / 2) { o.w.push(Math.abs(v.steer) * DEG); o.r.push(Math.abs(v.r) * DEG); }
      o.trace = o.trace || []; o.trace.push(Math.abs(v.r)); o.wMax = Math.max(o.wMax || 0, Math.abs(v.steer) * DEG); });
    o.R = v.speed / Math.abs(v.r); o.h = Math.abs(v.h) * DEG; return o; };
  const a = run(9), rs = a.trace[a.trace.length - 1]; let t90 = null; a.trace.forEach((r, i) => { if (t90 == null && r > 0.9 * rs) t90 = i * H; });
  const tap = run(0.06);
  return { w: a.w, r: a.r, t90, R: a.R, tapW: tap.wMax, tapH: tap.h };
}

// technique entry on the keys (assist from --assist): from kmh on a straight, turn-in key + brake (or lift) for tb s, then
// the gas; the driver then holds whatever slide comes with the countersteer key (held while the rear axle is past 12 deg)
// and the gas pulsed on the angle. tech: 'brake' | 'lift' | 'hb' (a 0.3 s handbrake pull for comparison).
// Peak angle, seconds in 15-55 deg over 6 s, spin.
export function tech(id, kmh, tech = 'brake') {
  const sim = mk(id), v = sim.v; v.reset(0, 0, 0, kmh / 3.6); gearFor(v, kmh, 0.8);
  sim.run(0.5, () => ({ throttle: 0.6 }));
  let ks = 0, pk = 0, inT = 0, spun = false, pw = 0; const t0 = sim.t;
  sim.run(6, () => { const t = sim.t - t0, b = Math.abs(v.beta) * DEG, bR = Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3)) * DEG; pw = (pw + H) % 0.16;
    const entering = t < 0.45, key = entering || b < 20 ? -1 : Math.sign(v.beta);
    ks = keyRamp(ks, key, H);
    if (entering) return { steer: ks, digital: true, brake: tech === 'brake' ? 1 : 0, throttle: 0, handbrake: tech === 'hb' && t > 0.1 && t < 0.4 ? 1 : 0 };
    return { steer: ks, digital: true, throttle: b < 38 ? 1 : b < 50 ? (pw < 0.08 ? 1 : 0) : 0 }; }, () => {
    const b = Math.abs(v.beta) * DEG; if (b > pk) pk = b; if (b > 15 && b < 55) inT += H; if (b > 100 || v.u < -1) spun = true; });
  return { pk, inT, spun };
}
export function recover(id, deg = 60, kmh = 70, thr = 0.5, r0 = 0.8, react = 0) {
  const sim = mk(id), v = sim.v; v.reset(0, 0, deg / DEG, kmh / 3.6); v.vx = 0; v.vz = kmh / 3.6; v.r = r0; gearFor(v, kmh, 0.7);
  // nose swung left of travel (+h), car rotating left: the slide is to the RIGHT of the nose (beta > 0). Countersteer = steer right (+1)
  let ks = 0, rec = null, under = null, back = 0, spun = false, done = false;
  sim.run(3.5, () => { const b = v.beta * DEG; if (!done && sim.t > 0.02 && b < 15) done = true; ks = keyRamp(ks, done || sim.t < react ? 0 : 1, H); return { steer: ks, digital: true, throttle: thr }; }, () => {
    const b = v.beta * DEG; if (process.env.TRACE && Math.round(sim.t / H) % 36 === 0) console.log(sim.t.toFixed(2), 'b', b.toFixed(0), 'r', (v.r * DEG).toFixed(0), 'kmh', (v.speed * 3.6).toFixed(0), 'st', (v.steer * DEG).toFixed(0), 'g', v.gear, 'sx', (v.wRear * v.S.wheelR - v.u).toFixed(1), 'F', v.slip[0].toFixed(1), v.slip[1].toFixed(1), 'R', v.slip[2].toFixed(1), v.slip[3].toFixed(1)); if (rec == null && Math.abs(b) < 12) rec = sim.t; if (under == null && Math.abs(b) < 45) under = sim.t; if (-b > back) back = -b; if (b > 100 || v.u < -1) spun = true;
  });
  return { caught: under != null && under < 1.5 && !spun && back < 45, rec: under, back, spun };
}
export function flick(id, as = AS) {
  // keys: handbrake into a left drift, held on the countersteer key and pulsed gas (as driftKeys at OFF) until 3 s; then the
  // transition: lift for 0.3 s with the countersteer key held, gas back on, and keep that key (it is now the turn-in key for
  // the new drift); once the car has swung through, hold the new drift the same way. Peak angle on the new side, whether it
  // holds 15+ deg for 0.5 s, spins.
  const sim = mk(id, as), v = sim.v; v.reset(0, 0, 0, 65 / 3.6); gearFor(v, 65, 0.75);
  let ks = 0, pk = 0, hold = 0, held = false, spun = false, pw = 0, side0 = 0, swung = false;
  sim.run(6.5, () => { const t = sim.t, b = Math.abs(v.beta) * DEG; pw = (pw + H) % 0.16;
    if (t < 0.9) { ks = keyRamp(ks, -1, H); return { steer: ks, digital: true, throttle: 1, handbrake: t > 0.1 && t < 0.42 ? 1 : 0 }; }
    if (t < 3) { side0 = Math.sign(v.beta); ks = keyRamp(ks, b > 12 ? Math.sign(v.beta) : 0, H); return { steer: ks, digital: true, throttle: b < 38 ? 1 : b < 50 ? (pw < 0.08 ? 1 : 0) : 0 }; }
    if (!swung && Math.sign(v.beta) === -side0 && b > 8) swung = true;
    const key = swung ? (b > 12 ? Math.sign(v.beta) : -side0 * 0 + side0) : side0;
    ks = keyRamp(ks, key, H); return { steer: ks, digital: true, throttle: t < 3.3 ? 0 : (!swung ? 1 : b < 38 ? 1 : b < 50 ? (pw < 0.08 ? 1 : 0) : 0) };
  }, () => {
    if (sim.t < 3) return; const b = -side0 * v.beta * DEG;
    if (b > pk) pk = b; hold = b > 15 ? hold + H : 0; if (hold > 0.5) held = true; if (Math.abs(v.beta) * DEG > 100 || v.u < -1) spun = true;
  });
  return { pk, held, spun };
}
export function scrub(id) {
  const sim = mk(id), v = sim.v; v.reset(0, 0, 0, 72 / 3.6); gearFor(v, 72, 0.75); const st = { q: [] }; let ks = 0, ok = false;
  sim.run(6, () => { const t = sim.t; if (t < 0.5) { ks = keyRamp(ks, -1, H); return { steer: ks, digital: true, throttle: 0.8, handbrake: t > 0.1 && t < 0.42 ? 1 : 0 }; } const h = holder(v, st, 40 / DEG); return { steer: h.steer, throttle: h.thr }; },
    () => { const b = Math.abs(v.beta) * DEG; if (sim.t > 1 && b > 35 && b < 45) { ok = true; return false; } });
  if (!ok) return null;
  const s0 = v.speed, h0 = Math.atan2(v.vx, v.vz); ks = -1;
  sim.run(1, () => { ks = keyRamp(ks, -1, H); return { steer: ks, digital: true, throttle: 0 }; });
  let dh = Math.atan2(v.vx, v.vz) - h0; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  return { lost: (s0 - v.speed) * 3.6, turned: Math.abs(dh) * DEG, b: Math.abs(v.beta) * DEG };
}

if (ARG[0] === 'tech') {
  console.log(`assist ${AS}: technique entries on the keys, then the countersteer key + gas held: peak deg / s in 15-55 deg of 6 / spin`);
  console.log('car       ' + ['brake 60', 'brake 80', 'lift 80', 'hb 70'].map((x) => x.padEnd(16)).join(''));
  const T = { n: 0, inT: 0, sp: 0 };
  for (const id of cars) { const row = [id.padEnd(8)]; for (const [m, k] of [['brake', 60], ['brake', 80], ['lift', 80], ['hb', 70]]) { const o = tech(id, k, m); row.push(`${f0(o.pk)}° ${f1(o.inT)}s${o.spun ? ' S' : ''}`.padEnd(16)); if (m !== 'hb') { T.inT += o.inT; T.n++; T.sp += o.spun ? 1 : 0; } } console.log(row.join('')); }
  console.log(`brake/lift entries: mean ${f1(T.inT / T.n)} s held in 15-55 deg, spins ${T.sp}/${T.n}`);
}
if (ARG[0] === 'resp') {
  console.log('held key: wheel deg @0.1/0.3/0.5 s | yaw deg/s @0.1/0.3/0.5 s | t90 s | radius m (2.5 s) || 0.06 s tap: peak wheel deg, heading change deg');
  for (const id of cars) for (const k of (F('speeds', '60,120')).split(',').map(Number)) { const o = resp(id, k); console.log(`${id.padEnd(8)} ${String(k).padStart(3)} km/h  ${o.w.map(f1).join('/')} | ${o.r.map(f0).join('/')} | ${o.t90 == null ? '-' : f2(o.t90)} | ${f1(o.R)} m || tap ${f1(o.tapW)} deg, ${f1(o.tapH)} deg`); }
}
if (ARG[0] === 'run') {
  console.log(`assist ${AS}${KEYS ? ', keyboard throttle' : ''}${Object.keys(SET).length ? ', set ' + JSON.stringify(SET) : ''}`);
  console.log('car       power: kept% front-slip/pk front-wt% peak-beta | drift: in-window s / 8, mean deg, spin | recover 60 (gas 70 / late+whipping 70 / 100): caught (s) back | flick: peak, held | scrub: km/h lost, deg turned');
  const T = { kept: 0, inT: 0, caught: 0, flick: 0, n: 0, spins: 0, lost: 0, turned: 0, ns: 0 };
  for (const id of cars) {
    const row = [id.padEnd(8)];
    if (ONLY.includes('power')) { const p = power(id); row.push(`${f0(p.kept * 100)}% F${f2(p.fs)} fw${f0(p.fw * 100)}% ax${f2(p.ax)} ${f0(p.bmax)}°`.padEnd(30)); T.kept += p.kept; }
    if (ONLY.includes('drift')) { const d = driftKeys(id), d0 = driftKeys(id, 0), b = driftBot(id); row.push(`| keysMED ${f1(d.inT)}${d.spun ? 'S' : ''} keysOFF ${f1(d0.inT)}${d0.spun ? 'S' : ''} bot ${f1(b.inT)}/14${b.spins ? ' ' + b.spins + 'sp' : ''}`.padEnd(36)); T.inT += d.inT; T.in0 = (T.in0 || 0) + d0.inT; T.spins += d0.spun ? 1 : 0; T.inB = (T.inB || 0) + b.inT; T.spins += (d.spun ? 1 : 0) + b.spins; }
    if (ONLY.includes('recover')) { for (const [thr, kmh, r0, re] of [[1, 70, 0.8, 0], [1, 70, 1.3, 0.25], [1, 100, 1.3, 0.25]]) { const r = recover(id, 60, kmh, thr, r0, re); row.push(`| ${r.caught ? 'ok' : 'NO'} ${r.rec == null ? '-' : f1(r.rec)} ${f0(r.back)}°${r.spun ? 'S' : ''}`.padEnd(14)); T.caught += r.caught ? 1 : 0; } }
    if (ONLY.includes('flick')) { const fl = flick(id); row.push(`| ${f0(fl.pk)}° ${fl.held ? 'held' : '-'}${fl.spun ? ' SPIN' : ''}`.padEnd(16)); T.flick += fl.held && !fl.spun ? 1 : 0; }
    if (ONLY.includes('scrub')) { const s = scrub(id); row.push(s ? `| ${f0(s.lost)} km/h ${f0(s.turned)}°` : '| -'); if (s) { T.lost += s.lost; T.turned += s.turned; T.ns++; } }
    T.n++; console.log(row.join(' '));
  }
  console.log(`mean: power kept ${f0(T.kept / T.n * 100)}% | drift in window keys MEDIUM ${f1(T.inT / T.n)}/8 s, keys OFF ${f1((T.in0 || 0) / T.n)}/8 s, bot ${f1((T.inB || 0) / T.n)}/14 s, spins ${T.spins} | recovered ${T.caught}/${T.n * 3} | flick held ${T.flick}/${T.n} | scrub ${f0(T.lost / (T.ns || 1))} km/h, ${f0(T.turned / (T.ns || 1))}°`);
}
