// [feel] Acceptance rig for "planted grip + drift that answers the countersteer" with plain raw inputs (no closed-loop
// steering in the tests themselves). Node only, flat ground. Angles: REAR axle slip (deg), + = left-hand drift.
//   grip  : 60 km/h, 50% steer (keys: held), full throttle 3 s          -> peak rear slip, spun?
//   shift : 25 km/h in 1st, 40% steer, full throttle through the 1-2 upshift -> peak rear slip after the shift
//   brake : 70 km/h, 60% steer, part throttle, then 30% brake 1 s      -> peak rear slip
//   into  : 35 deg drift, then the turn-in direction held + throttle   -> angle at 1/2/3 s, spin time
//   hold  : 35 deg drift, then ~30% countersteer + throttle ~0.75 kept near 65 km/h       -> angle range 1..6 s
//   exit  : 35 deg drift, then 85% countersteer + throttle 0.4          -> s to under 10 deg
//   free  : 35 deg drift, then nothing                                   -> s to under 8 deg, opposite peak
//   node dev/feelrig.mjs [tests] [--cars=..] [--assist=0,0.65] [--dev=pad,keys] [--cnt=0.3] [--set=k:v]
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { Sim, H } = await import('./driftrig.mjs'); process.argv = _argv;
import { keyRamp } from '../src/drift/input.js';
import { TUNE } from '../src/drift/cars.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cars = F('cars', 'ae86,missile,kaiju,brawler,tesla,ronin').split(','), ASS = F('assist', '0,0.65').split(',').map(Number);
const devs = F('dev', 'pad,keys').split(','), CNT = +F('cnt', 0.3), EXI = +F('exit', 0.85), THR = +F('thr', 1), K0 = +F('k0', 0.35), RD = +F('rd', 0.25);   // rd: the driver's reaction time before centering the wheel
let tests = ARG.filter((x) => !x.startsWith('--')); if (!tests.length) tests = ['grip', 'power', 'shift', 'brake', 'into', 'hold', 'exit', 'free'];
const fullA = (v) => Math.atan2(v.vlat, v.u) * DEG, rearA = (v) => (v.speed > 3 ? Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3)) : 0);
const TUN = Object.fromEntries(F('tune', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));   // --tune=k:v: into the car's TUNE before the spec is built
const mk = (id, as) => { if (Object.keys(TUN).length) TUNE[id] = { ...(TUNE[id] || {}), ...TUN }; const s = new Sim(id, null, { scoring: false, assist: as }); Object.assign(s.v.S, SET); s.v.setSpec && s.v.setSpec(s.v.S); return s; };
const IN = (o) => ({ steer: 0, digital: false, throttle: 0, brake: 0, handbrake: 0, clutch: false, ...o });
// input device: analog value straight through; keys = a held key (sign of the wanted input) through the game's keyRamp,
// or for partial input a skilled tapper (pulse-width ~ fraction at 6 Hz)
function dev(kind) {
  let ks = 0, ph = 0;
  return (want, dt) => {
    if (kind === 'pad') return { steer: want, digital: false };
    const a = Math.abs(want); let key = 0;
    if (a > 0.9) key = Math.sign(want); else if (a > 0.02) { ph = (ph + dt * 6) % 1; key = ph < a ? Math.sign(want) : 0; }
    ks = keyRamp(ks, key, dt); return { steer: ks, digital: true };
  };
}
const gearFor = (v, sp) => { for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (sp / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.75) break; } };
function grip(id, as, d) {
  const s = mk(id, as), v = s.v, D = dev(d); v.reset(0, 0, 0, 60 / 3.6); gearFor(v, 60 / 3.6); let pk = 0, spun = false;
  s.run(4, (_, t) => IN({ ...D(t < 0.05 ? 0 : -0.5, H), throttle: t < 1 ? 0.3 : 1 }), () => { const a = Math.abs(rearA(v)) * DEG; pk = Math.max(pk, a); if (a > 60) spun = true; });
  return `${pk.toFixed(1)}${spun ? ' SPUN' : ''}`;
}
function shift(id, as, d) {
  const s = mk(id, as), v = s.v, D = dev(d); v.reset(0, 0, 0, 25 / 3.6); v.gear = 1; let pk = 0, spun = false, shT = null;
  s.run(4, (_, t) => IN({ ...D(-0.4, H), throttle: t < 0.6 ? 0.3 : 1 }), (_, t) => { if (v.gear >= 2 && shT === null) shT = t; if (shT !== null && t < shT + 1.5) { const a = Math.abs(rearA(v)) * DEG; pk = Math.max(pk, a); if (a > 60) spun = true; } });
  return shT === null ? 'noshift' : `${pk.toFixed(1)}${spun ? ' SPUN' : ''}`;
}
function power(id, as, d) {
  const s = mk(id, as), v = s.v, D = dev(d); const pk0 = +(process.env.PK || 35) / 3.6; v.reset(0, 0, 0, pk0); gearFor(v, pk0); let pk = 0, spun = false;
  s.run(4, (_, t) => IN({ ...D(t < 0.05 ? 0 : -(+(process.env.PS || 0.7)), H), throttle: t < 1 ? 0.3 : 1 }), (_, t) => { const a = Math.abs(rearA(v)) * DEG; pk = Math.max(pk, a); if (a > 60) spun = true; if (process.env.TRACE && Math.round(t / H) % 48 === 0) console.log(t.toFixed(1), 'a', (rearA(v) * DEG).toFixed(1), 'kmh', (v.speed * 3.6).toFixed(0), 'st', (v.steer * DEG).toFixed(1), 'g', v.gear, 'rpm', Math.round(v.rpm), 'wr', (v.wRear * v.S.wheelR * 3.6).toFixed(0)); });
  return `${pk.toFixed(1)}${spun ? ' SPUN' : ''}`;
}
function brake(id, as, d) {
  const s = mk(id, as), v = s.v, D = dev(d); v.reset(0, 0, 0, 70 / 3.6); gearFor(v, 70 / 3.6); let pk = 0, spun = false;
  s.run(3, (_, t) => IN({ ...D(-0.6, H), throttle: t < 1.5 ? 0.35 : 0, brake: t >= 1.5 && t < 2.5 ? 0.3 : 0 }), (_, t) => { if (t > 1.5) { const a = Math.abs(rearA(v)) * DEG; pk = Math.max(pk, a); if (a > 60) spun = true; } });
  return `${pk.toFixed(1)}${spun ? ' SPUN' : ''}`;
}
// drift set-up: 35 deg at 65 km/h, held 1.5 s with an analog angle controller, then act(t) -> {steer, throttle}
function drift(id, as, d, act, secs, each) {
  const s = mk(id, as), v = s.v, D = dev(d), sp = +(process.env.KMH || 50) / 3.6, b = +(process.env.ANG || 30) / DEG;
  v.reset(0, 0, b, sp); v.vx = 0; v.vz = sp; v.r = sp / 25; gearFor(v, sp); v.wRear = sp * 1.3 / v.S.wheelR;
  s.run(1.5 + secs, (_, t) => {
    if (t < 1.5) { const e = rearA(v) - b; lastSet = clamp(K0 + e * 2.5 + v.betaDot * 0.3, -1, 1); return IN({ steer: lastSet, throttle: clamp(0.8 - e * 2 + (sp - v.speed) * 0.15, 0.2, 1) }); }
    const o = act(t - 1.5, v); if (o.throttle < 0) o.throttle = clamp(-o.throttle + (sp - v.speed) * 0.12, 0.2, 1); return IN({ ...D(o.steer, H), throttle: o.throttle, brake: o.brake || 0 });
  }, (_, t) => { if (process.env.TRACE && Math.round(t / H) % 60 === 0) console.log(t.toFixed(1), 'a', (rearA(v) * DEG).toFixed(1), 'kmh', (v.speed * 3.6).toFixed(0), 'st', (v.steer * DEG).toFixed(1), 'g', v.gear, 'rpm', Math.round(v.rpm), 'r', v.r.toFixed(2), 'thr', v.throttle.toFixed(2), 'wr', (v.wRear * v.S.wheelR * 3.6).toFixed(0)); return t >= 1.5 && each ? each(t - 1.5, Math.abs(fullA(v)) > 70 || (v.speed < 4 && Math.abs(v.r) > 1.2) ? 99 : rearA(v) * DEG, v) : undefined; });
}
function into(id, as, d) {
  const at = [null, null, null]; let spunT = null;
  drift(id, as, d, () => ({ steer: -1, throttle: THR }), 5, (t, a) => { for (let k = 0; k < 3; k++) if (at[k] === null && t >= k + 1) at[k] = a; if (spunT === null && a > 80) spunT = t; });
  return `${at.map((x) => (x ?? 0).toFixed(0)).join('/')} spin@${spunT === null ? '-' : spunT.toFixed(1)}`;
}
function hold(id, as, d, c = CNT) {
  const at = []; let spun = false;
  drift(id, as, d, () => ({ steer: c, throttle: THR }), 6, (t, a) => { if (a > 80) spun = true; const k = Math.floor(t + 1e-9); if (k >= 1 && at[k - 1] === undefined) at[k - 1] = spun ? 'S' : a.toFixed(0); });
  return at.join('/');
}
function exit(id, as, d) {
  let outT = null, spunT = null;
  drift(id, as, d, () => ({ steer: EXI, throttle: THR }), 4, (t, a) => { if (outT === null && a < 10) outT = t; if (spunT === null && a > 80) spunT = t; });
  return outT === null ? (spunT !== null ? 'SPUN' : 'held') : outT.toFixed(2) + 's';
}
function free(id, as, d) {
  let outT = null, opp = 0, spunT = null;
  drift(id, as, d, () => ({ steer: 0, throttle: 0 }), 4, (t, a) => { if (outT === null && Math.abs(a) < 8) outT = t; opp = Math.min(opp, a); if (spunT === null && a > 80) spunT = t; });
  return `${outT === null ? '-' : outT.toFixed(1) + 's'} opp${opp.toFixed(0)}${spunT !== null ? ' SPUN' : ''}`;
}

// ---- real entries: 60 km/h straight, turn in fully with a handbrake tap and the gas (entry 'hard': 0.5 s of lock, 0.4 s
// handbrake; 'mild': 0.3 s / 0.2 s), then act(t, v, st) -> { steer, throttle, brake } from the end of the entry
const ENT = { hard: [0.5, 0.4], mild: [0.3, 0.2] };
function entry(id, as, d, kind, act, secs, each) {
  const s = mk(id, as), v = s.v, D = dev(d), sp = 60 / 3.6, [tl, th] = ENT[kind]; v.reset(0, 0, 0, sp); gearFor(v, sp);
  const st = { prevA: 0 };
  s.run(tl + secs, (_, t) => {
    if (t < tl) return IN({ ...D(-1, H), throttle: 1, handbrake: t < th ? 1 : 0 });
    const o = act(t - tl, v, st); return IN({ ...D(o.steer, H), throttle: o.throttle ?? 1, brake: o.brake ?? 0 });
  }, (_, t) => { const a = Math.abs(fullA(v)) > 70 || (v.speed < 4 && Math.abs(v.r) > 1.2) ? 99 : rearA(v) * DEG; if (process.env.TRACE && Math.round(t / H) % 24 === 0) console.log(t.toFixed(2), 'a', a.toFixed(1), 'kmh', (v.speed * 3.6).toFixed(0), 'st', (v.steer * DEG).toFixed(1), 'r', v.r.toFixed(2), 'g', v.gear, 'wr', (v.wRear * v.S.wheelR * 3.6).toFixed(0), 'rpm', Math.round(v.rpm), 'cl', v.clutch.toFixed(2)); return t >= tl && each ? each(t - tl, a, v) : undefined; });
}
// skilled analog driver holding `tgt` deg: countersteer around a nominal 0.2, PD on the rear angle
const pdHold = (v, tgt, k0 = 0.2) => { const a = rearA(v), e = a - tgt / DEG; return { steer: clamp(k0 + e * 3 + v.betaDot * 0.4, -1, 1), throttle: clamp(0.85 - e * 2, 0.3, 1) }; };
// early: entry, then hands off the wheel (0) with the gas: angle at 0.3 / 0.6 / 1.0 / 1.5 s (should keep growing)
function early(id, as, d, kind = 'hard') {
  const at = [], T0 = [0, 0.3, 0.6, 1.0, 1.5];
  entry(id, as, d, kind, () => ({ steer: 0, throttle: 1 }), 1.6, (t, a) => { for (let k = 0; k < T0.length; k++) if (at[k] === undefined && t >= T0[k]) at[k] = a > 90 ? 'S' : a.toFixed(0); });
  return at.join('/');
}
const earlyM = (id, as, d) => early(id, as, d, 'mild');
// regrip: a 30 deg drift (drift() set-up), then countersteer 0.7 with the gas at 0.4 until under 8 deg, then the wheel back
// to center: time to under 8 deg and the peak angle the other way over the next 2.5 s (deg)
function regrip(id, as, d) {
  let ph = 0, tOut = null, opp = 0;
  drift(id, as, d, (t, v) => {
    if (ph === 0 && rearA(v) * DEG < 8) { ph = 1; tOut = t; }
    return ph === 0 || t < tOut + RD ? { steer: +(process.env.RG || 0.7), throttle: 0.4 } : { steer: 0, throttle: 0.4 };
  }, 4, (t, a) => { if (ph === 1 && t < tOut + 2.5) opp = Math.min(opp, a); });
  return tOut === null ? 'noexit' : `${tOut.toFixed(2)}s opp${opp.toFixed(1)}`;
}
// the set-up driver's last input (the wheel the drift was held with)
let lastSet = 0;
function driftF(id, as, d, act, secs, each) { return drift(id, as, d, act, secs, each); }
// brakeD: the drift, then the wheel frozen at the set-up's input and a lift (throttle 0) or a lift + 40% brake for 1 s:
// angle change over 0.5 s (deg). Real: the brake throws the weight forward and the rears let go, so it rotates more than a lift.
function brakeD(id, as, d) {
  const res = [];
  for (const br of [0, 0.4]) {
    let a0 = null, a1 = null;
    drift(id, as, d, () => ({ steer: lastSet, throttle: 0, brake: br }), 1.1, (t, a) => { if (a0 === null) a0 = a; if (t >= 0.5 && a1 === null) a1 = a; });
    res.push(a1 === 99 ? 'S' : (a1 - a0).toFixed(0));
  }
  return `lift${res[0]} brk${res[1]}`;
}
// carve: the drift, then the wheel frozen at the set-up's input (base) or 0.3 more into the turn, gas held: course rate
// (deg/s, the velocity's direction) and angle change over 1 s
function carve(id, as, d) {
  const res = [];
  for (const dv of [0, -0.3]) {
    let c0 = null, c1 = null, a0 = null, a1 = null;
    drift(id, as, d, () => ({ steer: lastSet + dv, throttle: 1 }), 1.1, (t, a, v) => { const c = Math.atan2(v.vx, v.vz) * DEG; if (c0 === null) { c0 = c; a0 = a; } if (t >= 1 && c1 === null) { c1 = c; a1 = a; } });
    res.push(`${Math.abs(((c1 - c0 + 540) % 360) - 180).toFixed(0)}/${a1 === 99 ? 'S' : (a1 - a0).toFixed(0)}`);
  }
  return `${res[0]} ${res[1]}`;
}
// kick: a fresh entry - 30 deg at 50 km/h with the tail still swinging out (yaw rate 2x the path's = mild, 3x = overdone), no
// set-up hold; hands off (0) with the gas: angle at 0.3 / 0.6 / 1.0 s (should keep growing, more for the harder kick);
// then with a quick 25% countersteer: angle at 1 / 2 s (should be saved)
function kick(id, as, d) {
  const out = [];
  for (const k of [2, 3]) for (const c of [0, 0.25]) {
    const s = mk(id, as), v = s.v, D = dev(d), sp = 50 / 3.6, b = 30 / DEG; v.reset(0, 0, b, sp); v.vx = 0; v.vz = sp; v.r = sp / 25 * k; gearFor(v, sp); v.wRear = sp * 1.3 / v.S.wheelR;
    const at = [], T0 = c ? [1, 2] : [0.3, 0.6, 1.0]; let spun = false;
    s.run(2.1, (_, t) => IN({ ...D(c, H), throttle: 1 }), (_, t) => { const a = Math.abs(fullA(v)) > 70 || (v.speed < 4 && Math.abs(v.r) > 1.2) ? 99 : rearA(v) * DEG; if (a > 80) spun = true; for (let i = 0; i < T0.length; i++) if (at[i] === undefined && t >= T0[i]) at[i] = spun ? 'S' : a.toFixed(0); });
    out.push(at.join('/'));
  }
  return `m${out[0]}|${out[1]} h${out[2]}|${out[3]}`;
}
// wiggle: the drift, ended with full countersteer + a lift; under 8 deg the driver makes small alternating corrections
// (+-15% at 1.2 Hz) for 3 s with the gas at 0.4: peak rear angle either way (deg) in the last 2 s, and the peak in the first 1 s
function wiggle(id, as, d) {
  let ph = 0, tOut = 0, pkE = 0, pkL = 0;
  drift(id, as, d, (t, v) => {
    if (ph === 0 && rearA(v) * DEG < 8) { ph = 1; tOut = t; }
    if (ph === 0) return { steer: 1, throttle: 0.4 };
    return { steer: 0.15 * Math.sin((t - tOut) * 2 * Math.PI * 1.2), throttle: 0.4 };
  }, 4.5, (t, a) => { if (ph === 1) { if (t < tOut + 1) pkE = Math.max(pkE, Math.abs(a)); else if (t < tOut + 3) pkL = Math.max(pkL, Math.abs(a)); } });
  return `${pkE.toFixed(1)}/${pkL.toFixed(1)}`;
}
// slalom: 120 km/h (and 80), left/right flicks of 0.6 s x4 (keys: held keys; stick: full): peak rear slip (deg), SPUN?
function slalom(id, as, d) {
  const out = [];
  for (const kmh of [80, 120]) {
    const s = mk(id, as), v = s.v, D = dev(d), sp = kmh / 3.6; v.reset(0, 0, 0, sp); gearFor(v, sp); let pk = 0, spun = false;
    s.run(4, (_, t) => IN({ ...D(t < 2.4 ? (Math.floor(t / 0.6) % 2 ? 1 : -1) : 0, H), throttle: 0.5 }), () => { const a = Math.abs(rearA(v)) * DEG; pk = Math.max(pk, a); if (Math.abs(fullA(v)) > 60) spun = true; });
    out.push(pk.toFixed(1) + (spun ? 'S' : ''));
  }
  return out.join('/');
}
// hills: constant grade (+ = uphill) along +z, the surface normal tilted to match and groundY following the slope.
//   coast: 80 km/h, neutral throttle 0 for 5 s -> km/h at the end; accel: full throttle from 20 km/h for 6 s -> km/h
//   crest: 70 km/h, 50% steer, over a crest of radius 70 m (v^2/R ~0.55 g) / a dip -> peak rear slip
function onGrade(v, gr) { const a = Math.atan(gr); v.normal = [0, Math.cos(a), -Math.sin(a)]; }
function hills(id, as, d) {
  const out = [];
  for (const gr of [-0.08, 0, 0.08]) {
    for (const mode of ['coast', 'accel']) {
      const s = mk(id, as), v = s.v, sp = (mode === 'coast' ? 80 : 20) / 3.6; v.reset(0, 0, 0, sp); gearFor(v, sp); onGrade(v, gr);
      s.run(mode === 'coast' ? 5 : 6, () => { v.groundY = v.z * gr; return IN({ throttle: mode === 'coast' ? 0 : 1 }); });
      out.push(Math.round(v.speed * 3.6));
    }
  }
  return `dn ${out[0]}/${out[1]} flat ${out[2]}/${out[3]} up ${out[4]}/${out[5]}`;
}
function crest(id, as, d) {
  const out = [];
  for (const R of [0, 70, -70]) {
    const s = mk(id, as), v = s.v, D = dev(d), sp = 70 / 3.6; v.reset(0, 0, 0, sp); gearFor(v, sp); let pk = 0, t0 = 0, minL = 9;
    s.run(4, (_, t) => { const x = t * sp - 1.5 * sp; v.groundY = R ? -x * x / (2 * R) : 0; return IN({ ...D(t < 0.05 ? 0 : -0.5, H), throttle: 0.5 }); }, (_, t) => { if (t > 1 && t < 2) { pk = Math.max(pk, Math.abs(rearA(v)) * DEG); minL = Math.min(minL, v.gLoad ?? 1); } });
    out.push(`${pk.toFixed(1)}@${minL.toFixed(2)}`);
  }
  return out.join(' ');
}
// hsturn: steady turn at 150/200/250 km/h, full input (stick 1 / held key), the gas holding the speed: lateral g and
// radius (m) after 2.5 s, peak rear slip (deg)
function hsturn(id, as, d) {
  const out = [];
  for (const kmh of [150, 200, 250]) {
    const s = mk(id, as), v = s.v, D = dev(d), sp = kmh / 3.6; v.reset(0, 0, 0, sp); gearFor(v, sp); let ay = 0, n = 0, pk = 0, spun = false;
    s.run(3, (_, t) => IN({ ...D(t < 0.05 ? 0 : -(+(process.env.HS || 1)), H), throttle: process.env.FT ? 1 : clamp(0.5 + (sp - v.speed) * 0.5, 0, 1), brake: !process.env.FT && v.speed > sp + 2 ? 0.2 : 0 }), (_, t) => { const a = Math.abs(rearA(v)) * DEG; pk = Math.max(pk, a); if (Math.abs(fullA(v)) > 60) spun = true; if (t > 2.5) { ay += Math.abs(v.ayF); n++; } });
    const g = ay / n / 9.81; out.push(`${g.toFixed(2)}g/${Math.round(v.speed * v.speed / (ay / n))}m/${pk.toFixed(0)}${spun ? 'S' : ''}`);
  }
  return out.join(' ');
}
const T = { hsturn, hills, crest, slalom, kick, wiggle, early, earlyM, regrip, brakeD, carve, grip, power, shift, brake, into, hold, exit, free };
for (const as of ASS) for (const d of devs) {
  console.log(`--- assist ${as} ${d}`);
  console.log(['car'.padEnd(8), ...tests.map((t) => t.padEnd(t === 'into' ? 16 : 11))].join(' '));
  for (const id of cars) console.log([id.padEnd(8), ...tests.map((t) => String(T[t](id, as, d)).padEnd(t === 'into' ? 16 : 11))].join(' '));
}
