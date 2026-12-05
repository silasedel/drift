// [real] Acceptance rig for the real-grip drift physics (no slide damper, no angle-holding assist). Flat ground, Node only.
// Drivers think in road-wheel angles and turn the wheel until the road wheels point there (closed loop on Vehicle.steer, as
// hands do: the game's input mapping lives inside Vehicle.step, there is no separate steerTarget any more), on a stick (analog, hands ~6/s) or on the keys (the game's keyRamp, a skilled tapper: press, release, at most ~12 Hz).
// Angles are the REAR axle's slip angle (deg), + = a left-hand drift (the car slides to its right).
//   skid   : steady skidpad g on a 40 m circle (raw), vs the car's real figure
//   into   : a held 35 deg drift, then the wheel turned fully into the turn with the gas: the angle should grow and spin
//   hold   : a skilled driver holds 35 deg for 6 s with a modest countersteer and the throttle (angle range over the last 5 s)
//   exit   : full countersteer with a lift until under 10 deg, then the wheel straight: s to under 8 deg, opposite peak
//   lift   : the gas lifted, the wheels left to follow the slide (loose hands): does it fade to straight (s), opposite peak
//   switch : a feint: countersteer flick with a lift, then into the other way with the gas: other-way drift held 1 s?
//   entry  : 70 km/h, turn in + a 0.3 s handbrake + gas: peak angle rate (deg/s) and angle at 0.4 / 0.8 s
//   hbtap  : the same entry, then the skilled hold for 3 s: lowest km/h, km/h at the end, still drifting?
//   slalom : 120 km/h, keys left/right 0.6 s x4: peak rear slip, spun?
//   node dev/realrig.mjs all|<tests> [--cars=a,b] [--assist=0|0.65] [--dev=pad|keys|both] [--set=k:v,...]
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { Sim, H, skidpad } = await import('./driftrig.mjs'); process.argv = _argv;
import { keyRamp } from '../src/drift/input.js';
// real steady-state skidpad (g) on the stock tire, from period road tests (the table cars.js carried in d149a28; rig only)
const SKID = { ae86: 0.8, s13: 0.83, laurel: 0.8, e30: 0.86, fc3s: 0.84, altezza: 0.86, gr86: 0.98, brz: 1.0, s14: 0.85, s14rb: 0.88, missile: 0.9,
  s2000: 0.94, z33: 0.9, spindle: 0.9, kaiju: 0.9, r32: 0.88, r33: 0.9, ronin: 0.93, a90: 0.99, brawler: 1.02, rtr: 0.95, rival: 1.25,
  c6: 1.02, r35: 0.99, sturm: 1.15, veloce: 0.96, tempesta: 1.1, skoll: 1.2, tesla: 0.98 };
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cars = F('cars', 'ae86,missile,kaiju,brawler,ronin,tesla').split(','), AS = +F('assist', 0);
const devs = F('dev', 'both') === 'both' ? ['pad', 'keys'] : [F('dev', 'pad')];
const tests = ARG.filter((x) => !x.startsWith('--'));
const MUL = Object.fromEntries(F('mul', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const mk = (id) => { const sim = new Sim(id, null, { scoring: false, assist: AS }), v = sim.v; Object.assign(v.S, SET); for (const k in MUL) v.S[k] *= MUL[k]; v.setSpec(v.S); return sim; };
export const rearA = (v) => (v.speed > 3 ? Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3)) : 0);
const frontPath = (v) => Math.atan2(v.vlat - v.r * v.lf, Math.max(Math.abs(v.u), 1));       // + = front axle moving right

// hands: wheel angle wanted (rad, + left) -> input
export class Hands {
  constructor(dev) { this.dev = dev; this.c = 0; this.ks = 0; this.key = 0; this.keyT = 0; }
  input(v, delta, dt) {
    // closed loop on the road wheels: wheels left of where the hands want them (v.steer > delta) -> more right input (+)
    const e = clamp((v.steer - delta) / Math.max(v.S.rackLock ?? v.S.steerLock, 0.3), -1, 1);
    this.w = clamp((this.w ?? 0) + e * 9 * dt, -1, 1); const want = clamp(this.w + e * 0.6, -1, 1);
    if (this.dev !== 'keys') { this.c += clamp(want - this.c, -6 * dt, 6 * dt); return { steer: this.c, digital: false }; }
    this.keyT -= dt;
    if (this.keyT <= 0) {
      const e = want - this.ks, k0 = this.key;
      if (Math.abs(e) < 0.04) this.key = Math.abs(want) > 0.9 ? Math.sign(want) : 0;
      else if (Math.sign(e) === Math.sign(this.ks) || this.ks === 0) this.key = Math.sign(e);         // more lock the same way
      else this.key = Math.abs(want) < Math.abs(this.ks) && Math.sign(want) === Math.sign(this.ks) ? 0 : Math.sign(e);   // less: let go
      if (this.key !== k0) this.keyT = 0.08;
    }
    this.ks = keyRamp(this.ks, this.key, dt);
    return { steer: this.ks, digital: true };
  }
}
// the skilled drift hold: wheels a little inside the front axle's path (a modest countersteer), trimmed on the angle;
// the throttle sets the angle through rear wheelspin
export function holdCtl(v, tgt, dir, st = {}) {
  const ab = rearA(v) * dir, bd = v.betaDot * dir, e = tgt - ab;                        // + = want more angle
  const inside = v.S.slipPeakA * 0.5 + clamp(e * 0.6 - bd * 0.12, -0.25, 0.25);
  const delta = -frontPath(v) + dir * inside;
  const thr = clamp(0.55 + e * 2.2 - bd * 0.35 + (st.kmh ? (st.kmh / 3.6 - v.speed) * 0.04 : 0), 0.05, 1);
  return { delta, thr };
}
function setDrift(sim, kmh, deg) {
  const v = sim.v, sp = kmh / 3.6, b = deg / DEG;
  v.reset(0, 0, b, sp); v.vx = 0; v.vz = sp; v.r = sp / 25;
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (sp / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.7) break; }
  v.wRear = sp * Math.cos(b) * 1.3 / v.S.wheelR; v.beta = b; v.engineFree = v.wRear * v.S.gears[v.gear - 1] * v.S.final * 60 / (2 * Math.PI);
}
const IN = (o) => ({ steer: 0, digital: false, throttle: 0, brake: 0, handbrake: 0, clutch: false, ...o });
// run: a 35 deg drift at 65 km/h held 1.5 s, then act(t, hands) -> input for `secs`; each(t) sees every step
function scenario(id, dev, act, secs = 4, each) {
  const sim = mk(id), v = sim.v, hd = new Hands(dev); setDrift(sim, 65, 35);
  sim.run(1.5 + secs, (s, t) => {
    if (t < 1.5) { const c = holdCtl(v, 35 / DEG, 1); return IN({ ...hd.input(v, c.delta, H), throttle: c.thr }); }
    return act(t - 1.5, hd, v);
  }, (s, t) => { if (process.env.TRACE && Math.round(t / H) % 30 === 0) console.log(t.toFixed(2), 'a', (rearA(v) * DEG).toFixed(1), 'kmh', (v.speed * 3.6).toFixed(0), 'st', (v.steer * DEG).toFixed(1), 'path', (frontPath(v) * DEG).toFixed(1), 'in', hd.ks.toFixed(2), hd.c.toFixed(2), 'thr', v.throttle.toFixed(2), 'g', v.gear, 'rpm', Math.round(v.rpm), 'wr', (v.wRear * v.S.wheelR * 3.6).toFixed(0)); if (t >= 1.5 && each) return each(t - 1.5, v); });
  return sim;
}
// [model] the user's drift model, with plain inputs (no closed-loop steering): from 70 km/h turn in hard to the left with
// a 0.3 s handbrake tap, then from `cAt` s the countersteer held fully (a held key / a full stick), the gas at `thr`
// (or a driver's angle feedback when thr < 0); at `relAt` s phase 2: 'rel' = let go of the steering, 'lift' = keep the
// countersteer and lift, 'into' = steer fully back into the turn. Without countersteer ('turnin') the turn-in is held.
function seq(id, dev, o = {}) {
  const sim = mk(id), v = sim.v; v.reset(0, 0, 0, 70 / 3.6); let ks = 0, mn = 99, mx = -99, spunT = null, tOut = null, opp = 0, pk = 0, kmh = 0;
  const cAt = o.cAt ?? 0.45; let relAt = 99;   // phase 2 starts at the first moment after o.relAt with the drift at 28-48 deg
  sim.run(o.secs ?? 6, (s, t) => {
    const cs = dev === 'keys' ? 1 : AS > 0 ? 0.8 : 0.5;   // countersteer: a held key; on a stick a modest one (full stick is an over-correction)
    let want = t < cAt || o.turnin ? -1 : cs, thr = o.thr ?? 0.8;
    if (o.relAt != null && relAt === 99 && t >= o.relAt) { const a0 = rearA(v) * DEG; if (a0 > 28 && a0 < 48) relAt = t; }
    if (thr < 0) { const e = 35 / DEG - rearA(v); thr = clamp((o.t0 ?? 0.6) + e * (o.kp ?? 4) - v.betaDot * (o.kd ?? 0.8), 0, 1); }
    if (t >= relAt) { if (o.p2 === 'rel') want = 0; if (o.p2 === 'lift') thr = 0; if (o.p2 === 'into') want = -1; }
    ks = dev === 'keys' ? keyRamp(ks, want, H) : ks + clamp(want - ks, -6 * H, 6 * H);
    return IN({ steer: ks, digital: dev === 'keys', throttle: thr, handbrake: t > 0.05 && t < 0.35 ? 1 : 0 });
  }, (s, t) => {
    const a = rearA(v) * DEG; if (spunT == null && (a > 95 || v.u < 0)) spunT = t; kmh = v.speed * 3.6;
    if (process.env.TRACE && Math.round(t / H) % 24 === 0) console.log(t.toFixed(2), 'a', a.toFixed(1), 'kmh', kmh.toFixed(0), 'st', (v.steer * DEG).toFixed(1), 'path', (frontPath(v) * DEG).toFixed(1), 'in', ks.toFixed(2), 'r', (v.r * DEG).toFixed(0), 'thr', v.throttle.toFixed(2), 'wr', (v.wRear * v.S.wheelR * 3.6).toFixed(0), 'g', v.gear);
    if (t > 1.5 && t < relAt) { mn = Math.min(mn, a); mx = Math.max(mx, a); }
    if (t >= relAt) { pk = Math.max(pk, a); opp = Math.max(opp, -a); if (tOut == null && a < 8) tOut = t - relAt; }
  });
  return { mn, mx, spunT: spunT != null && relAt < 99 ? spunT - relAt : spunT, tOut, opp, pk, kmh, relAt };
}
const sp = (o) => (o.spunT != null ? ` SPIN@${o.spunT.toFixed(1)}s` : '');
export const R = {
  // turn in hard, no countersteer: should rotate on round and spin
  turnin(id, dev) { const o = seq(id, dev, { turnin: true, secs: 4 }); return `max ${Math.round(Math.max(o.mx, o.pk))}${sp(o) || ' no spin'}`; },
  // turn in, then countersteer held + gas: the drift should be SUSTAINED (angle range 1.5-6 s, km/h at 6 s)
  cnt(id, dev) { const o = seq(id, dev, { thr: 0.8 }); return `${Math.round(o.mn)}-${Math.round(o.mx)} ${Math.round(o.kmh)}kmh${sp(o)}`; },
  cntT(id, dev) { const o = seq(id, dev, { thr: -1, t0: +(process.env.T0 || 0.8), kp: +(process.env.KP || 4), kd: +(process.env.KD || 4) }); return `${Math.round(o.mn)}-${Math.round(o.mx)} ${Math.round(o.kmh)}kmh${sp(o)}`; },
  // held drift, then the countersteer let go (gas kept): tightens and spins
  rel(id, dev) { const o = seq(id, dev, { thr: 0.8, relAt: 2, p2: 'rel' }); return `pk ${Math.round(o.pk)}${sp(o) || ' no spin'}`; },
  // held drift, then the steering back into the turn (gas kept): steeper, spins
  in2(id, dev) { const o = seq(id, dev, { thr: 0.8, relAt: 2, p2: 'into' }); return `pk ${Math.round(o.pk)}${sp(o) || ' no spin'}`; },
  // held drift, countersteer kept, gas lifted: the rears regrip and it exits (s to under 8 deg, overshoot the other way)
  clift(id, dev) { const o = seq(id, dev, { thr: 0.8, relAt: 2, p2: 'lift' }); return `${o.tOut == null ? '-' : o.tOut.toFixed(2)}s opp ${Math.round(o.opp)}${sp(o)}`; },
  // countersteer held on a light steady gas: the speed dies and the drift ends by itself
  fade(id, dev) { const o = seq(id, dev, { thr: 0.35, secs: 8, relAt: 1.5 }); return `${o.tOut == null ? '-' : (o.tOut + 1.5).toFixed(1)}s opp ${Math.round(o.opp)} ${Math.round(o.kmh)}kmh${sp(o)}`; },
  skid(id) {
    const sim = mk(id), v = sim.v, Rr = 40, hd = new Hands('pad'); v.reset(Rr, 0, Math.PI, 8); let best = 0, target = 8, lost = 0, under = 0;
    sim.run(60, () => { target += H * 0.4; const rad = Math.hypot(v.x, v.z), wantH = Math.atan2(v.z, -v.x), he = Math.atan2(Math.sin(wantH - v.h), Math.cos(wantH - v.h));
      return IN({ ...hd.input(v, Math.atan(v.S.wheelbase / Rr) + he * 1.6 + (rad - Rr) * 0.12, H), throttle: clamp((target - v.speed) * 0.5 + 0.12 + v.speed * 0.006, 0, 1) }); },
    () => { const rad = Math.hypot(v.x, v.z), g = v.speed * v.speed / Rr / 9.81; if (Math.abs(rad - Rr) < 1.2 && Math.abs(v.beta) < 9 / DEG) { best = Math.max(best, g); lost = 0; } else { lost += H; if (rad > Rr + 1.2) under += H; } if (lost > 1.5) return false; });
    return `${best.toFixed(2)}g (real ${SKID[id]}) ${under > 0.7 ? 'push' : 'loose'}`;
  },
  into(id, dev) {
    let pk = 0, spunT = null, a05 = 0;
    scenario(id, dev, (t, hd, v) => IN({ ...hd.input(v, v.S.steerLock, H), throttle: 0.8 }), 4, (t, v) => { const a = rearA(v) * DEG; pk = Math.max(pk, a); if (t <= 0.5) a05 = a; if (spunT == null && (a > 95 || v.u < 0)) spunT = t; });
    return `pk ${Math.round(pk)} @0.5s ${Math.round(a05)} ${spunT != null ? 'SPIN ' + spunT.toFixed(1) + 's' : 'no spin'}`;
  },
  hold(id, dev) {
    let mn = 99, mx = -99, sum = 0, n = 0, spun = false, kmh = 0;
    scenario(id, dev, (t, hd, v) => { const c = holdCtl(v, 35 / DEG, 1); return IN({ ...hd.input(v, c.delta, H), throttle: c.thr }); }, 6, (t, v) => {
      const a = rearA(v) * DEG; if (a > 95 || v.u < 0) spun = true; if (t > 1) { mn = Math.min(mn, a); mx = Math.max(mx, a); sum += a; n++; } kmh = v.speed * 3.6; });
    return `${Math.round(mn)}-${Math.round(mx)} avg ${Math.round(sum / n)} ${Math.round(kmh)}kmh${spun ? ' SPUN' : ''}`;
  },
  // the plain keyboard technique: the countersteer key held down, the angle kept with the throttle alone
  khold(id) {
    let mn = 99, mx = -99, sum = 0, n = 0, spun = false, kmh = 0, ks = 0;
    scenario(id, 'keys', (t, hd, v) => { ks = keyRamp(ks, 1, H); const ab = rearA(v), e = 35 / DEG - ab; return IN({ steer: ks, digital: true, throttle: clamp(0.6 + e * 3 - v.betaDot * 0.4, 0, 1) }); }, 6, (t, v) => {
      const a = rearA(v) * DEG; if (a > 95 || v.u < 0) spun = true; if (t > 1) { mn = Math.min(mn, a); mx = Math.max(mx, a); sum += a; n++; } kmh = v.speed * 3.6; });
    return `${Math.round(mn)}-${Math.round(mx)} avg ${Math.round(sum / n)} ${Math.round(kmh)}kmh${spun ? ' SPUN' : ''}`;
  },
  exit(id, dev) {
    let tOut = null, opp = 0, phase = 0, spun = false;
    scenario(id, dev, (t, hd, v) => {
      const a = rearA(v); if (phase === 0 && a < 10 / DEG) phase = 1;
      const delta = phase === 0 ? -frontPath(v) - v.S.slipPeakA : 0;
      return IN({ ...hd.input(v, delta, H), throttle: phase ? 0.3 : 0 });
    }, 4, (t, v) => { const a = rearA(v) * DEG; if (tOut == null && a < 8) tOut = t; opp = Math.max(opp, -a); if (Math.abs(a) > 95) spun = true; });
    return `${tOut == null ? '-' : tOut.toFixed(2)}s opp ${Math.round(opp)}${spun ? ' SPUN' : ''}`;
  },
  lift(id, dev) {
    let tOut = null, opp = 0, fix = null, spun = false;
    scenario(id, dev, (t, hd, v) => IN({ ...hd.input(v, -frontPath(v), H), throttle: 0 }), 4,
      (t, v) => { const a = rearA(v) * DEG; if (tOut == null && a < 8) tOut = t; opp = Math.max(opp, -a); if (Math.abs(a) > 95) spun = true; });
    return `${tOut == null ? '-' : tOut.toFixed(2)}s opp ${Math.round(opp)}${spun ? ' SPUN' : ''}`;
  },
  switch(id, dev) {
    let held = 0, best = 0, spun = false, ph = 0;
    scenario(id, dev, (t, hd, v) => {
      const a = rearA(v);
      if (ph === 0 && (a < 0.05 || t > 0.6)) ph = 1;                          // flick: hard countersteer + lift until the tail swings back
      if (ph === 0) return IN({ ...hd.input(v, -frontPath(v) - v.S.slipPeakA * 1.2, H), throttle: 0 });
      const c = holdCtl(v, 35 / DEG, -1); return IN({ ...hd.input(v, c.delta, H), throttle: c.thr });
    }, 4, (t, v) => { const a = -rearA(v) * DEG; best = Math.max(best, a); held = a > 15 ? held + H : held; if (Math.abs(a) > 95) spun = true; });
    return `other-way pk ${Math.round(best)} held ${held.toFixed(1)}s${spun ? ' SPUN' : ''}${held > 1 && !spun ? ' OK' : ''}`;
  },
  entry(id, dev) {
    const sim = mk(id), v = sim.v, hd = new Hands(dev); v.reset(0, 0, 0, 70 / 3.6); let rate = 0, a4 = 0, a8 = 0, pk = 0;
    sim.run(1.5, (s, t) => { const c = t < 0.5 ? { ...hd.input(v, v.S.steerLock, H) } : hd.input(v, holdCtl(v, 35 / DEG, 1).delta, H); return IN({ ...c, throttle: 0.8, handbrake: t > 0.05 && t < 0.35 ? 1 : 0 }); },
      (s, t) => { rate = Math.max(rate, v.betaDot * DEG); const a = rearA(v) * DEG; pk = Math.max(pk, a); if (t <= 0.4) a4 = a; if (t <= 0.8) a8 = a; });
    return `${Math.round(rate)}deg/s a0.4 ${Math.round(a4)} a0.8 ${Math.round(a8)} pk ${Math.round(pk)}`;
  },
  hbtap(id, dev) {
    const sim = mk(id), v = sim.v, hd = new Hands(dev); v.reset(0, 0, 0, 70 / 3.6); let mn = 99, end = 0, a = 0, spun = false;
    sim.run(4, (s, t) => { const c = t < 0.4 ? { ...hd.input(v, v.S.steerLock, H), throttle: 1 } : (() => { const q = holdCtl(v, 35 / DEG, 1); return { ...hd.input(v, q.delta, H), throttle: Math.max(q.thr, 0.4) }; })(); return IN({ ...c, handbrake: t > 0.05 && t < 0.35 ? 1 : 0 }); },
      (s, t) => { if (t > 0.5) mn = Math.min(mn, v.speed * 3.6); end = v.speed * 3.6; a = rearA(v) * DEG; if (Math.abs(a) > 95 || v.u < 0) spun = true; });
    return `min ${Math.round(mn)} end ${Math.round(end)}kmh angle ${Math.round(a)}${spun ? ' SPUN' : ''}`;
  },
  slalom(id) {
    const sim = mk(id), v = sim.v, vt = 120 / 3.6; v.reset(0, 0, 0, vt); let ks = 0, t = 0, pk = 0;
    sim.run(5.4, (s, tt) => { const key = tt < 0.3 ? 0 : tt < 2.7 ? (Math.floor((tt - 0.3) / 0.6) % 2 ? 1 : -1) : 0; ks = keyRamp(ks, key, H); return IN({ steer: ks, digital: true, throttle: clamp((vt - v.speed) * 0.5 + 0.25, 0, 1) }); },
      () => { pk = Math.max(pk, Math.abs(rearA(v)) * DEG); });
    return `pk rear slip ${pk.toFixed(1)}${pk > 30 ? ' SPUN' : ''}`;
  },
};
// (imported by dev/rate.mjs: the tests only, no run)
if (process.argv[1] && process.argv[1].endsWith('realrig.mjs')) {
  const list = tests[0] === 'model' ? ['turnin', 'cnt', 'cntT', 'rel', 'in2', 'clift', 'fade'] : tests.length && tests[0] !== 'all' ? tests : ['skid', 'into', 'hold', 'exit', 'lift', 'switch', 'entry', 'hbtap', 'slalom'];
  console.log(`assist ${AS}${Object.keys(SET).length ? ' set ' + JSON.stringify(SET) : ''}`);
  for (const tn of list) {
    for (const dev of tn === 'skid' || tn === 'slalom' || tn === 'khold' ? ['-'] : devs) {
      const row = [];
      for (const id of cars) row.push(`${id}: ${await R[tn](id, dev)}`.padEnd(40));
      console.log(`${tn.padEnd(6)} ${dev.padEnd(4)} ${row.join(' ')}`);
    }
  }
}
