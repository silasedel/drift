// [hd] DRIFT WORLD handling rig (Node). Steps the real Vehicle / Scoring / Road code headless at the game's 1/240 s
// and measures it. No rendering, no DOM.
//
//   node dev/driftrig.mjs bench                 per-car numbers: 0-100, top speed, skidpad g, braking, drift window ...
//   node dev/driftrig.mjs init                  can each car start a slide at 60/90/120 km/h (handbrake / clutch kick / flick)
//   node dev/driftrig.mjs hold                  hold an angle round a constant radius, transition, recover
//   node dev/driftrig.mjs maps [car] [skill]    drive every map with the drift bot: finish, score, hits, spins
//   node dev/driftrig.mjs exploit               scoring exploits: donuts on the limiter, wall grinding, zig-zag on a straight
//   node dev/driftrig.mjs human                 same bot through keyboard / tilt / gamepad input models
//   ... add --base to run against the snapshot in dev/hd_base (the code before this pass), --assist=0.65, --car=ae86
//
// The bot and the input-device models live in dev/driftbot.js (shared with the browser: see its header).
import * as THREE from 'three';
import { MAPS, MAP_ORDER } from '../src/drift/maps.js';
import { Track } from '../src/run/track.js';
import { Road } from '../src/drift/road.js';
import { readFileSync } from 'node:fs';
import { DriftBot, NaiveKeys, Device, figure8, SKILLS } from './driftbot.js';

const ARG = process.argv.slice(2), FLAG = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const BASE = !!FLAG('base', false), SRC = BASE ? (FLAG('base') === '2' ? './hd_base2/drift/' : './hd_base/drift/') : '../src/drift/';   // --base = before wave 2, --base=2 = end of wave 2
const VM = await import(SRC + 'vehicle.js'), { Vehicle } = VM;
const CARS = await import(SRC + 'cars.js');
const { Scoring } = await import(SRC + 'scoring.js');
const INPUT = BASE ? (FLAG('base') === '2' ? await import('./hd_base2/drift/input.js') : null) : await import('../src/drift/input.js').catch(() => null);
const manifest = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url)));
const CAR_IDS = manifest.cars.map((c) => c.id);
// [career] --mods=s13:turboL+tSemi+angle2,ae86:intake (or env DW_MODS=..., for rigs that hide their argv) runs those cars with career parts fitted (career.js PARTS ids)
const CAREER = await import('../src/drift/career.js'), { CAR_REAL } = await import('../src/drift/carspecs.js');
const MODS = Object.fromEntries(String(process.env.DW_MODS || FLAG('mods', '') || '').split(',').filter((x) => x.includes(':')).map((x) => { const [id, l] = x.split(':'); return [id, l.split('+').filter((p) => CAREER.PART[p])]; }));
export const modsOf = (id) => MODS[id] || null;
// [career] DW_TUNE=s13:boost=1.2;camberF=-6,ae86:pressR=3  the TUNING page's settings (career.js TUNES keys)
const TUNEV = Object.fromEntries(String(process.env.DW_TUNE || '').split(',').filter((x) => x.includes(':')).map((x) => { const [id, l] = x.split(':'); return [id, Object.fromEntries(l.split(';').map((kv) => { const [k, v] = kv.split('='); return [k, +v]; }))]; }));
export const specOf = (id, parts = MODS[id]) => {
  const car = manifest.cars.find((c) => c.id === id); if (!parts || !parts.length) return CARS.buildSpec(car);
  const inst = Object.fromEntries(parts.map((p) => [CAREER.PART[p].slot, p]));
  return CARS.buildSpec(car, CAREER.modSpec(car, inst, CARS.buildSpec(car), CAREER.carInfo(car, CAR_REAL[id]), TUNEV[id] || null));
};

export const H = 1 / 240, DEG = Math.PI / 180, KMH = 3.6;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const _S = {}, _c8 = new Float32Array(8), _T = [], _TO = [];
const roads = {};
export function roadOf(mapId) {
  if (roads[mapId]) return roads[mapId];
  const def = MAPS[mapId], track = new Track(def.track), level = { track, terrain: null, root: new THREE.Group() };
  const road = new Road(level, { ...def.road, tex: {} });
  return (roads[mapId] = { def, track, road });
}

// Headless copy of game.js simulate(): surface sampling per wheel, slope normal, vehicle step, barrier contacts, scoring.
export class Sim {
  constructor(carId, mapId = null, o = {}) {
    this.S = typeof carId === 'string' ? specOf(carId) : carId; this.v = new Vehicle(this.S); this.sc = new Scoring();
    this.opt = { auto: o.auto ?? true, assist: o.assist ?? 0.65 };
    this.map = mapId ? roadOf(mapId) : null; this.road = this.map && this.map.road; this.track = this.map && this.map.track;
    this.grip = o.grip ?? 1; this.t = 0; this.hits = 0; this.maxImpact = 0; this.scoring = o.scoring ?? true; this.wy = [0, 0, 0, 0];
    if (this.road) { const p = this.road.startPose({}); this.v.reset(p.x, p.z, p.h, 0); this.v.hintS = p.s; }
  }
  place(s, t = 0, speed = 0) { const r = this.road, p = r.pose(r.sStart + s, t, {}); this.v.reset(p.x, p.z, p.h, speed); this.v.hintS = p.s; return this; }
  step(inp) {
    const v = this.v, road = this.road, wp = v.wp;
    let onRoad = 4, wallDist = 9;
    if (road) {
      const sh = Math.sin(v.h), ch = Math.cos(v.h), wy = this.wy;
      road.surface(v.x, v.z, v.hintS, _S); v.hintS = _S.s; v.s = _S.s; v.t = _S.t; onRoad = 0;
      for (let i = 0; i < 4; i++) {
        const px = v.x + wp[i][0] * sh - wp[i][1] * ch, pz = v.z + wp[i][0] * ch + wp[i][1] * sh;
        road.surface(px, pz, v.hintS, _S); wy[i] = _S.y; v.wheelGrip[i] = _S.grip * this.grip; v.surf[i] = _S.kind; if (_S.onRoad) onRoad++;
      }
      const sF = ((wy[0] + wy[1]) - (wy[2] + wy[3])) / 2 / v.S.wheelbase, sR = ((wy[1] + wy[3]) - (wy[0] + wy[2])) / 2 / v.S.track;
      const nx = -(sF * sh + sR * -ch), nz = -(sF * ch + sR * sh), nl = 1 / Math.hypot(nx, 1, nz);
      v.normal = v.normal || [0, 1, 0]; v.normal[0] = nx * nl; v.normal[1] = nl; v.normal[2] = nz * nl;
    } else { for (let i = 0; i < 4; i++) v.wheelGrip[i] = this.grip; }
    v.lastImpact = 0; if (v.clearContacts) v.clearContacts();   // [tap] the step's contact record (as game.js)
    if (VM.edgeRisk && road && this.opt.assist > 0) VM.edgeRisk(v, road, this.track, this.opt); else this.opt.edgeRisk = 0;   // (as game.js)
    v.step(H, inp, null, this.opt);
    if (road) {
      v.cornersIn(_c8); const rcK = v.ol.rc; let nT = 0;   // [hitbox] the rounded outline (as game.js)
      road.segments(Math.round(v.hintS / road.ds), (ax, az, bx, bz, nx2, nz2) => {
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
        for (let k = 0; k < 4; k++) {
          const px = _c8[k * 2] - nx2 * rcK[k], pz = _c8[k * 2 + 1] - nz2 * rcK[k], d = (px - ax) * nx2 + (pz - az) * nz2;
          if (d > 1.6 || d < -1.8) continue;
          const al = ((px - ax) * ex + (pz - az) * ez) / l2; if (al < -0.06 || al > 1.06) continue;
          if (k >= 2 && d < wallDist) wallDist = d;
          if (d < 0) nT = v.touch(_T, nT, k, d, px, pz, nx2, nz2);
        }
      });
      if (nT) v.resolveTouches(_T, nT, 0.18, 0.32, _TO);   // [hitbox] one contact per face (as game.js)
    }
    if (v.lastImpact > 0.6) { if (!this._inHit) this.hits++; this._inHit = 0.3; } else if (this._inHit) this._inHit = Math.max(0, this._inHit - H);
    if (v.lastImpact > this.maxImpact) this.maxImpact = v.lastImpact;
    if (this.scoring) this.sc.update(H, v, { onRoad, impact: v.lastImpact, wallDist, contact: v.cl, active: true });   // [tap] contact: the per-part contact record (older code reads impact / wallDist)
    this.onRoad = onRoad; this.wallDist = wallDist; this.t += H;
  }
  // run fn(sim) → input for secs; returns when fn returns null or stop(sim) is true
  run(secs, fn, each) { const n = Math.round(secs / H); for (let i = 0; i < n; i++) { const inp = fn(this, i * H); if (!inp) break; this.step(inp); if (each && each(this, i * H) === false) break; } return this; }
}
const IN = (o) => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false, ...o });
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
function table(rows) {
  if (!rows.length) return;
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))], w = keys.map((k) => Math.max(k.length, ...rows.map((r) => String(r[k] ?? '').length)));
  console.log(keys.map((k, i) => k.padEnd(w[i])).join('  ')); console.log(w.map((n) => '-'.repeat(n)).join('  '));
  for (const r of rows) console.log(keys.map((k, i) => String(r[k] ?? '').padEnd(w[i])).join('  '));
}

// ------------------------------------------------------------------------------------------------ straight-line + grip
export function straight(id) {
  const sim = new Sim(id, null, { scoring: false }), v = sim.v, o = { shifts: 0, hunt: 0 };
  let lastGear = 1, lastShiftT = -9, lastDir = 0, d100 = 0, maxSlipT = 0;
  v.events.shift = (d) => { o.shifts++; if (sim.t - lastShiftT < 1.2 && d !== lastDir) o.hunt++; lastShiftT = sim.t; lastDir = d; };
  sim.run(60, () => IN({ throttle: 1 }), () => {
    const k = v.speed * KMH;
    if (!o.t60 && k >= 60) o.t60 = sim.t; if (!o.t100 && k >= 100) { o.t100 = sim.t; d100 = Math.hypot(v.x, v.z); } if (!o.t200 && k >= 200) o.t200 = sim.t;
    if (!o.qm && Math.hypot(v.x, v.z) >= 402.3) o.qm = sim.t;
    if (v.slip[2] > 1.2 && k > 3) maxSlipT += H;
    lastGear = v.gear;
  });
  o.top = v.speed * KMH; o.spinT = maxSlipT; o.yawDrift = Math.abs(v.h) / DEG;
  // braking 100 → 0
  const b = new Sim(id, null, { scoring: false }); b.v.reset(0, 0, 0, 100 / KMH); b.v.gear = 3;
  b.run(10, () => (Math.hypot(b.v.vx, b.v.vz) > 0.3 ? IN({ brake: 1 }) : null)); o.brake100 = Math.hypot(b.v.x, b.v.z); o.brakeYaw = Math.abs(b.v.h) / DEG;
  // reverse: from rest hold brake for 4 s
  const rv = new Sim(id, null, { scoring: false }); rv.run(4, () => IN({ brake: 1 })); o.revKmh = -rv.v.u * KMH;
  // then throttle: does it go forward again
  rv.run(4, () => IN({ throttle: 1 })); o.revFwd = rv.v.u * KMH;
  // low-speed jitter: park, tap steering, measure rms yaw rate at rest
  const j = new Sim(id, null, { scoring: false }); let js = 0, jn = 0; j.run(3, (s, t) => IN({ steer: t < 1 ? 1 : 0, throttle: t < 0.3 ? 0.3 : 0 }), () => { if (j.t > 2) { js += j.v.r * j.v.r + j.v.speed * j.v.speed; jn++; } }); o.jitter = Math.sqrt(js / jn);
  return o;
}
// steady-state skidpad: follow a circle of radius R with a steering controller while speed ramps slowly; report peak lateral g held on line
export function skidpad(id, R = 45, assist = 0) {
  const sim = new Sim(id, null, { scoring: false, assist }), v = sim.v; v.reset(R, 0, Math.PI, 8);   // circle centred on the origin, on the car's left
  let best = 0, target = 8, lostT = 0, vAt = 0, under = 0;
  sim.run(70, () => {
    target += H * 0.45;
    const rad = Math.hypot(v.x, v.z), err = rad - R;                           // + = outside the circle
    const wantH = Math.atan2(v.z, -v.x), he = Math.atan2(Math.sin(wantH - v.h), Math.cos(wantH - v.h));
    const delta = Math.atan(v.S.wheelbase / R) + he * 1.6 + err * 0.12;        // + = left
    const lock = v.S.steerLock * (1 + (v.S.steerHigh - 1) * clamp((v.speed - 12) / 45, 0, 1));
    return IN({ steer: clamp(-delta / lock, -1, 1), throttle: clamp((target - v.speed) * 0.5 + 0.12 + v.speed * 0.006, 0, 1) });
  }, () => {
    const rad = Math.hypot(v.x, v.z), g = v.speed * v.speed / R / 9.81;
    if (Math.abs(rad - R) < 1.2 && Math.abs(v.beta) < 9 * DEG) { if (g > best) { best = g; vAt = v.speed; } lostT = 0; } else { lostT += H; if (rad - R > 1.2 && Math.abs(v.beta) < 9 * DEG) under += H; }
    if (lostT > 1.5) return false;
  });
  return { g: best, kmh: vAt * KMH, balance: under > 0.7 ? 'push' : 'loose' };
}

// ------------------------------------------------------------------------------------------------ initiation
// From a straight run at `kmh`: try a technique with a fixed, human-plausible input script, then hold full throttle and neutral steering
// (the assist, if any, does the catching). Reports peak angle, time to 20 degrees, whether it spun, and the angle 2.5 s later.
export const TECH = {
  handbrake: (t) => IN({ steer: t < 0.75 ? -1 : 0, handbrake: t > 0.12 && t < 0.6 ? 1 : 0, throttle: t < 0.1 || t > 0.5 ? 1 : 0.4 }),
  hbTap: (t) => IN({ steer: t < 0.55 ? -1 : 0, handbrake: t > 0.12 && t < 0.37 ? 1 : 0, throttle: 1 }),
  hbHeld: (t) => IN({ steer: t < 0.75 ? -1 : 0, handbrake: t > 0.12 && t < 0.6 ? 1 : 0, throttle: 1 }),       // phone: thumb never leaves the gas
  clutch: (t) => IN({ steer: t < 0.8 ? -1 : 0, clutch: t > 0.15 && t < 0.42, throttle: 1 }),
  flick: (t) => IN({ steer: t < 0.35 ? 1 : t < 1.0 ? -1 : 0, throttle: t > 0.3 && t < 0.55 ? 0 : 1 }),        // feint: away, then in, with a lift
  power: (t) => IN({ steer: t < 1.1 ? -1 : 0, throttle: 1 }),
  lift: (t) => IN({ steer: t < 1.2 ? -1 : 0, throttle: t > 0.2 && t < 0.7 ? 0 : 1 }),
};
export function initiate(id, kmh, tech, assist = 0.65, after = 'throttle') {
  const sim = new Sim(id, null, { scoring: false, assist }), v = sim.v; v.reset(0, 0, 0, kmh / KMH);
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / KMH / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.8) break; }
  const o = { peak: 0, t20: null, spun: false, end: 0, endKmh: 0 }; let settle = 0;
  sim.run(1.0, () => IN({ throttle: 0.5 }));
  const t0 = sim.t;
  sim.run(5, (s) => { const t = sim.t - t0; const i = TECH[tech](t); if (t > 1.3 && after === 'feather') i.throttle = Math.abs(v.beta) > 0.6 ? 0.35 : Math.abs(v.beta) > 0.35 ? 0.7 : 1; return i; }, () => {
    const t = sim.t - t0, b = Math.abs(v.beta) / DEG;
    if (b > o.peak) o.peak = b; if (o.t20 == null && b >= 20) o.t20 = t;
    if (b > 120 || v.u < -1) o.spun = true;
    if (t > 2.4 && t < 2.6) settle = b;
  });
  o.at25 = settle; o.end = Math.abs(v.beta) / DEG; o.endKmh = v.speed * KMH;
  return o;
}

// ------------------------------------------------------------------------------------------------ bot on the flat: hold / transition / recover
function flatEnv(R, dir = 1, assist = undefined) {       // endless circle of radius R centred on the origin; dir +1 = left-hander
  return { half: () => 9, free: true, R, dir, assist, curv: () => dir / R,
    project(v) { return { s: 0, t: (Math.hypot(v.x, v.z) - R) * dir }; },
    headingAt(v) { return dir > 0 ? Math.atan2(v.z, -v.x) : Math.atan2(-v.z, v.x); } };
}
export function holdTest(id, R, target, skill = 'expert', assist = 0.65, secs = 14, device = 'ideal', botOpt = {}) {
  const sim = new Sim(id, null, { assist }), v = sim.v, env = flatEnv(R, 1, assist);
  const v0 = Math.min(38, Math.sqrt(0.78 * 9.81 * R) * 1.18);
  v.reset(R, 0, Math.PI, v0); v.gear = 2;                                 // at (R,0) heading -z: the centre is on the car's left
  const bot = new DriftBot({ skill, angle: target, ...botOpt }), dev = new Device(device, INPUT);
  const o = { n: 0, sum: 0, sq: 0, spun: 0, inWin: 0, lost: 0, kmh: 0, off: 0 };
  sim.run(secs, () => dev.filter(bot.input(v, env, H), v, H), () => {
    if (sim.t < 3) return; const b = v.beta / DEG; o.n++; o.sum += b; o.sq += b * b; o.kmh += v.speed * KMH; o.off += Math.abs(Math.hypot(v.x, v.z) - R);
    if (Math.abs(b) > 110 || v.u < -1) o.spun++; if (b > target - 10 && b < target + 12) o.inWin++; if (Math.abs(b) < 10) o.lost++;
  });
  const mean = o.sum / o.n;
  return { mean, sd: Math.sqrt(Math.max(0, o.sq / o.n - mean * mean)), inWin: o.inWin / o.n, lost: o.lost / o.n, spun: o.spun > 0, kmh: o.kmh / o.n, off: o.off / o.n, score: sim.sc.score + sim.sc.chain };
}

// ------------------------------------------------------------------------------------------------ maps
export function lapMap(mapId, carId, skill = 'decent', o = {}) {
  const sim = new Sim(carId, mapId, { assist: o.assist ?? 0.65 }), v = sim.v, road = sim.road, tr = sim.track, def = sim.map.def;
  const env = def.free ? figure8(road, tr) : { half: (s) => tr.val('rw', s), curv: (s) => tr.curvature(s), heading: (s) => tr.heading(s), x: (s) => tr.x(s), z: (s) => tr.z(s), sEnd: road.sFinish, rail: road.railOff }; env.assist = sim.opt.assist;
  const naive = SKILLS[skill] && SKILLS[skill].naive, bot = naive ? new NaiveKeys({ ...SKILLS[skill], seed: o.seed ?? 1, ...(o.bot || {}) }) : new DriftBot({ skill, seed: o.seed ?? 1, ...(o.bot || {}) }), dev = new Device(naive ? 'ideal' : (o.device || 'ideal'), INPUT, o.seed ?? 1);
  const kr = INPUT && INPUT.keyRamp;
  const limit = def.timeLimit || 400, log = { spins: 0, offs: 0, stuck: 0, resets: 0, driftT: 0, angSum: 0, kmhSum: 0, where: [] };
  let spinning = false, offT = 0, stuckT = 0, lastS = v.hintS, finished = false, wasOff = false;
  sim.run(limit, () => (naive ? bot.input(v, env, H, kr) : dev.filter(bot.input(v, env, H), v, H)), () => {
    const b = Math.abs(v.beta) / DEG;
    if (sim.sc.drifting) { log.driftT += H; log.angSum += b * H; log.kmhSum += v.speed * KMH * H; }
    if ((b > 115 && v.speed > 6) || v.u < -2) { if (!spinning) { log.spins++; log.where.push('spin@' + Math.round(v.hintS - road.sStart)); } spinning = true; } else if (b < 40 && v.u > 3) spinning = false;
    if (sim.onRoad === 0) { offT += H; if (offT > 0.5 && !wasOff) { wasOff = true; log.offs++; log.where.push('off@' + Math.round(v.hintS - road.sStart)); } } else { offT = 0; wasOff = false; }
    // stuck: no progress for 6 s → the R key
    if (!def.free) { if (v.hintS > lastS + 1.5) { lastS = v.hintS; stuckT = 0; } else stuckT += H; if (stuckT > 6) { stuckT = 0; log.resets++; log.where.push('reset@' + Math.round(v.hintS - road.sStart)); const s = clamp(v.hintS - 8, road.sStart, road.sFinish), p = road.pose(s, 0, {}); v.reset(p.x, p.z, p.h, 0); v.hintS = s; sim.sc.lose('RESET'); bot.reset(); lastS = s; } }
    if (!def.free && v.hintS >= road.sFinish) { finished = true; return false; }
  });
  sim.sc.finish();
  return { map: mapId, car: carId, skill, finished: def.free ? true : finished, time: r1(sim.t), score: sim.sc.score, hits: sim.sc.stats.hits, taps: sim.sc.stats.wallTaps, links: sim.sc.stats.links, drifts: sim.sc.stats.drifts, best: Math.round(sim.sc.stats.longestChain), spins: log.spins, offs: log.offs, resets: log.resets, driftPct: Math.round(100 * log.driftT / sim.t), avgAng: Math.round(log.angSum / (log.driftT || 1)), avgKmh: Math.round(log.kmhSum / (log.driftT || 1)), where: log.where.slice(0, 6).join(' ') };
}

// ------------------------------------------------------------------------------------------------ CLI
const cmd = ARG.find((a) => !a.startsWith('--')) || 'bench';
const only = FLAG('car', null), cars = only ? String(only).split(',') : CAR_IDS, assist = +FLAG('assist', 0.65);
if (cmd === 'bench') {
  const rows = [];
  for (const id of cars) {
    const S = specOf(id), a = straight(id), sp = skidpad(id), R = CARS.ratings(S);
    rows.push({ car: id, hp: Math.round(S.powerKW * 1.341), kg: S.mass, 't0-60': a.t60 ? r2(a.t60) : '-', 't0-100': a.t100 ? r2(a.t100) : '-', spec100: S.zeroTo100, 't0-200': a.t200 ? r1(a.t200) : '-', qm: a.qm ? r1(a.qm) : '-', top: Math.round(a.top), specTop: Math.round(S.topSpeed * KMH), spinT: r1(a.spinT), shifts: a.shifts, hunt: a.hunt, brake100m: r1(a.brake100), skidG: r2(sp.g), bal: sp.balance, rev: r1(a.revKmh), revFwd: r1(a.revFwd), jitter: a.jitter.toFixed(3), ...R.stats });
  }
  table(rows);
}
if (cmd === 'init') {
  const rows = [];
  for (const id of cars) for (const tech of Object.keys(TECH)) {
    const row = { car: id, tech };
    for (const k of [60, 90, 120]) { const o = initiate(id, k, tech, assist, FLAG('feather', false) ? 'feather' : 'throttle'); row['pk' + k] = Math.round(o.peak) + (o.spun ? '!' : ''); row['t20_' + k] = o.t20 == null ? '-' : r2(o.t20); row['a2.5_' + k] = Math.round(o.at25); row['end' + k] = Math.round(o.end) + '@' + Math.round(o.endKmh); }
    rows.push(row);
  }
  console.log('assist', assist, ' (pk = peak angle deg, ! = spun; t20 = s to 20 deg; a2.5 = angle 2.5 s in; end = angle@km/h after 5 s of full throttle, hands off)'); table(rows);
}
if (cmd === 'hold') {
  const rows = [], skill = FLAG('skill', 'expert'), device = FLAG('device', 'ideal');
  for (const id of cars) for (const [R, tg] of [[25, 35], [45, 30], [45, 45], [80, 40]]) {
    const o = holdTest(id, R, tg, skill, assist, 14, device);
    rows.push({ car: id, R, target: tg, mean: r1(o.mean), sd: r1(o.sd), inWin: Math.round(o.inWin * 100) + '%', lost: Math.round(o.lost * 100) + '%', spun: o.spun ? 'SPUN' : '', kmh: Math.round(o.kmh), offLine: r1(o.off), pts: Math.round(o.score) });
  }
  console.log('assist', assist, 'skill', skill, 'device', device); table(rows);
}
if (cmd === 'maps') {
  const rows = [], skills = FLAG('skill', null) ? String(FLAG('skill')).split(',') : Object.keys(SKILLS), maps = FLAG('map', null) ? String(FLAG('map')).split(',') : MAP_ORDER, device = FLAG('device', 'ideal'), seeds = +FLAG('seeds', 1);
  for (const mp of maps) for (const id of cars) for (const sk of skills) for (let sd = 1; sd <= seeds; sd++) { const r = lapMap(mp, id, sk, { assist: FLAG('assist', null) != null ? assist : SKILLS[sk].assist, device, seed: sd, bot: { ...(FLAG('pace', null) ? { pace: +FLAG('pace') } : {}), ...(FLAG('noslide', false) ? { slide: false } : {}), ...(FLAG('angle', null) ? { angle: +FLAG('angle') } : {}) } }); r.T = JSON.stringify(MAPS[mp].targets ? Object.values(MAPS[mp].targets) : ''); rows.push(r); }
  table(rows);
}
export { CARS, CAR_IDS, Vehicle, Scoring, INPUT, IN, table, r1, r2, MAPS, MAP_ORDER };
// trace: node dev/driftrig.mjs trace --map=valley --car=ae86 --skill=decent --from=0 --secs=20 [--hz=5]   (or --R=45 for the flat circle)
if (cmd === 'trace') {
  const id = cars[0], skill = FLAG('skill', 'decent'), mapId = FLAG('map', null), hz = +FLAG('hz', 5), secs = +FLAG('secs', 20), device = FLAG('device', 'ideal');
  const as = FLAG('assist', null) != null ? assist : SKILLS[skill].assist;
  let sim, env; const nv = SKILLS[skill] && SKILLS[skill].naive, kr = INPUT && INPUT.keyRamp; const bot = nv ? new NaiveKeys({ ...SKILLS[skill], ...(FLAG('pace', null) ? { pace: +FLAG('pace') } : {}), ...(FLAG('noslide', false) ? { slide: false } : {}) }) : new DriftBot({ skill, target: +FLAG('target', 0) || undefined, ...(FLAG('tech', null) ? { tech: FLAG('tech') } : {}), ...(FLAG('angle', null) ? { angle: +FLAG('angle') } : {}) }), dev = new Device(device, INPUT);
  if (mapId) { sim = new Sim(id, mapId, { assist: as }); const tr = sim.track, road = sim.road; env = sim.map.def.free ? figure8(road, tr) : { half: (s) => tr.val('rw', s), curv: (s) => tr.curvature(s), heading: (s) => tr.heading(s), x: (s) => tr.x(s), z: (s) => tr.z(s) }; env.assist = as; if (+FLAG('from', 0)) sim.place(+FLAG('from', 0), 0, +FLAG('v0', 15)); }
  else { const R = +FLAG('R', 45); sim = new Sim(id, null, { assist: as }); env = flatEnv(R, 1, as); sim.v.reset(R, 0, Math.PI, Math.min(38, Math.sqrt(0.78 * 9.81 * R) * 1.18)); sim.v.gear = 2; }
  const v = sim.v, rows = []; let n = 0;
  sim.run(secs, () => (nv ? bot.input(v, env, H, kr) : dev.filter(bot.input(v, env, H), v, H)), () => { if (nv) dev.o.steer = bot.out.steer; if (n++ % Math.round(240 / hz) === 0) rows.push({ t: r1(sim.t), s: Math.round(v.hintS - (sim.road ? sim.road.sStart : 0)), lat: r1(env.project ? env.project(v, bot).t : v.t), kmh: Math.round(v.speed * KMH), beta: Math.round(v.beta / DEG), r: r2(v.r), steer: r2(v.steer), in: r2(dev.o.steer), thr: r2(v.throttle), brk: r2(v.brake), hb: v.handbrake > 0.5 ? 'H' : '', g: v.gear, rpm: Math.round(v.rpm / 100), lim: v.limiter ? 'L' : '', slipR: r1(v.slip[2]), mode: bot.mode + (bot.dir > 0 ? ' L' : bot.dir < 0 ? ' R' : ''), k: r1(1 / (env.curv(env.project ? 0 : v.hintS + 2) || 1e-9)), drift: sim.sc.drifting ? '*' : '', chain: Math.round(sim.sc.chain), x: sim.sc.mult, score: sim.sc.score, hit: v.lastImpact > 0.3 ? r1(v.lastImpact) : '', ...(FLAG('dbg', false) && bot.dbg ? { tgt: Math.round(bot.dbg.tgt), wC: r2(bot.dbg.wC), rDes: r2(bot.dbg.rDes), sDes: r1(bot.dbg.sDes), sNow: r1(bot.dbg.slipNow), aim: r2(bot.dbg.aim), vTar: Math.round(bot.dbg.vTar * 3.6), FzR: Math.round((v.Fz[2] + v.Fz[3]) / v.S.mass / 9.81 * 100), ax: r1(v.axF), ay: r1(v.ayF) } : {}) }); });
  if (FLAG('dbg', false)) for (const r of rows) { delete r.s; delete r.k; delete r.drift; delete r.chain; delete r.x; delete r.score; delete r.hit; delete r.brk; delete r.lim; }
  table(rows);
}

// sweep bot gains over real maps: node dev/driftrig.mjs sweep
if (cmd === 'sweep') {
  const grid = JSON.parse(FLAG('grid', '{"kA":[0.7,1.2],"kDd":[0.04,0.12],"kS2":[5,12],"over":[8,16],"pace":[0.8,0.92]}'));
  const keys = Object.keys(grid), res = [], maps = String(FLAG('map', 'valley,heights,ring')).split(','), sk = FLAG('skill', 'decent');
  const rec = (i, cur) => { if (i === keys.length) { let score = 0, bad = 0, time = 0, fin = 0, n = 0; for (const id of (only ? cars : ['ae86', 'rtr', 'sturm'])) for (const mp of maps) { const o = lapMap(mp, id, sk, { bot: cur }); score += o.score; bad += o.hits + o.spins * 2 + o.resets * 3; time += o.time; fin += o.finished ? 1 : 0; n++; } res.push({ ...cur, score: Math.round(score / n), bad: r1(bad / n), time: Math.round(time / n), fin: fin + '/' + n }); return; } for (const x of grid[keys[i]]) rec(i + 1, { ...cur, [keys[i]]: x }); };
  rec(0, {}); res.sort((a, b) => a.bad - b.bad); table(res.slice(0, 12));
}

// ------------------------------------------------------------------------------------------------ gearbox behavior
// Each scenario is a scripted pedal trace a keyboard player would produce. Reported: shifts, hunts (a shift reversed within 1.2 s),
// seconds within 3% of the redline with the throttle down ("lim"), seconds lugging below 28% revs in a gear above first at full
// throttle ("bog"), and a scenario result.
export function gearScenario(id, name, as = 0.65) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v, o = { shifts: 0, hunt: 0, lim: 0, bog: 0, maxLim: 0 };
  let lastT = -9, lastD = 0, run = 0;
  v.events.shift = (d) => { o.shifts++; if (sim.t - lastT < 1.2 && d !== lastD) o.hunt++; lastT = sim.t; lastD = d; };
  const each = () => { const x = v.rpm / v.S.redline; if (x > 0.97 && v.throttle > 0.5) { o.lim += H; run += H; if (run > o.maxLim) o.maxLim = run; } else run = 0; if (x < 0.28 && v.throttle > 0.8 && v.gear > 1 && v.speed > 3) o.bog += H; };
  const go = (secs, fn) => sim.run(secs, (s, t) => IN(fn(t)), each);
  if (name === 'launch') { go(12, () => ({ throttle: 1 })); o.res = Math.round(v.speed * KMH) + ' km/h g' + v.gear; }
  if (name === 'launchSteer') { go(8, (t) => ({ throttle: 1, steer: Math.sin(t * 5) * 0.2 })); o.res = Math.round(v.speed * KMH) + ' km/h g' + v.gear; }
  if (name === 'liftOn') { go(5, () => ({ throttle: 1 })); go(2, () => ({})); go(4, () => ({ throttle: 1 })); o.res = Math.round(v.speed * KMH) + ' km/h g' + v.gear; }
  if (name === 'taps') { v.reset(0, 0, 0, 60 / KMH); go(8, (t) => ({ throttle: (t * 3) % 1 < 0.5 ? 1 : 0 })); o.res = Math.round(v.speed * KMH) + ' km/h g' + v.gear; }
  if (name === 'cruise') { v.reset(0, 0, 0, 70 / KMH); go(12, () => ({ throttle: 0.3 })); o.res = Math.round(v.speed * KMH) + ' km/h g' + v.gear; }
  if (name === 'brake') { v.reset(0, 0, 0, 150 / KMH); go(1, () => ({ throttle: 1 })); go(4.2, () => ({ brake: 1 })); const g0 = v.gear, s0 = v.speed; go(2.5, () => ({ brake: 1 })); const rv = -v.u * KMH; go(3, () => ({ throttle: 1 })); o.res = 'stop g' + g0 + (s0 > 1 ? '(moving)' : '') + ' rev ' + Math.round(rv) + ' then fwd ' + Math.round(v.u * KMH) + ' g' + v.gear; }
  if (name === 'spin') { v.reset(0, 0, 0, 90 / KMH); go(1.6, (t) => ({ steer: -1, handbrake: t > 0.1 ? 1 : 0 })); const b = Math.round(Math.abs(Math.atan2(Math.sin(v.h), Math.cos(v.h))) / DEG); go(1.2, () => ({})); const g1 = v.gear; go(4, () => ({ throttle: 1 })); o.res = 'yawed ' + b + ' g' + g1 + ' → ' + Math.round(v.speed * KMH) + ' km/h g' + v.gear; }
  if (name === 'hbSlide') { v.reset(0, 0, 0, 100 / KMH); go(0.5, () => ({ throttle: 1 })); const g0 = v.gear; go(0.5, () => ({ throttle: 1, steer: -1, handbrake: 1 })); const g1 = v.gear; go(6, () => ({ throttle: 1, steer: -0.3 })); o.res = 'g' + g0 + ' hb g' + g1 + ' → g' + v.gear + ' ' + Math.round(v.speed * KMH) + ' km/h ' + Math.round(v.beta / DEG) + 'deg'; }
  if (name === 'drift') {
    const R = 45, env = flatEnv(R, 1, as), bot = new DriftBot({ skill: 'decent' }); v.reset(R, 0, Math.PI, 22);
    sim.run(16, () => bot.input(v, env, H), each); o.res = Math.round(v.speed * KMH) + ' km/h g' + v.gear + ' ' + Math.round(v.beta / DEG) + 'deg';
  }
  if (name === 'manual') { sim.opt.auto = false; go(10, () => ({ throttle: 1 })); o.res = Math.round(v.speed * KMH) + ' km/h g' + v.gear + ' (no shift input)'; }
  // QA's cases (dev/qa/qa.js): limiter time is counted from the `limiter` flag, as they do
  if (name === 'lockLaunch' || name === 'qaSlide' || name === 'weave') {
    let lim = 0, spell = 0, worst = 0, n = 0, yaw = 0; const secs = name === 'lockLaunch' ? 10 : 7;
    if (name !== 'lockLaunch') v.reset(0, 0, 0, 24);
    sim.run(secs, (s, t) => { const i = Math.round(t * 60); return IN(name === 'lockLaunch' ? { throttle: 1, steer: -1, digital: true } : name === 'weave' ? { throttle: 1, steer: Math.sin(t * 2.2) > 0 ? 1 : -1, digital: true } : { throttle: 1, steer: i > 20 && i < 70 ? -1 : (v.beta > 0.1 ? 0.5 : v.beta < -0.1 ? -0.5 : 0), handbrake: i > 30 && i < 55 ? 1 : 0 }); }, () => { n++; yaw += Math.abs(v.r) * H; if (v.limiter && sim.t > 0.33) { lim++; spell++; if (spell > worst) worst = spell; } else spell = 0; });
    o.lim = lim * H; o.maxLim = worst * H; o.res = Math.round(100 * lim / n) + '% lim, ' + r1(yaw / 6.283) + ' turns, ' + Math.round(v.speed * KMH) + ' km/h g' + v.gear + ' ' + Math.round(v.beta / DEG) + 'deg ' + (worst * H <= 0.6 && lim / n <= 0.12 ? 'PASS' : 'FAIL');
  }
  if (name === 'donut') { go(8, () => ({ throttle: 1, steer: -1 })); o.res = Math.round(v.speed * KMH) + ' km/h g' + v.gear + ' ' + Math.round(v.beta / DEG) + 'deg r=' + r1(v.r); }
  return { car: id, test: name, shifts: o.shifts, hunt: o.hunt, lim: r1(o.lim), maxLim: r1(o.maxLim), bog: r1(o.bog), res: o.res };
}
if (cmd === 'gearbox') { const rows = []; for (const id of cars) for (const n of (FLAG('qa', false) ? ['launch', 'lockLaunch', 'qaSlide', 'weave'] : ['launch', 'launchSteer', 'liftOn', 'taps', 'cruise', 'brake', 'spin', 'hbSlide', 'drift', 'donut', 'manual', 'lockLaunch', 'qaSlide', 'weave'])) rows.push(gearScenario(id, n, assist)); table(rows); }

// ------------------------------------------------------------------------------------------------ character on the keys
// What a keyboard player gets from simple, repeatable moves at 60 / 90 / 120 km/h (assist as given, keys = digital steering):
//  move for the first second, then the steer key stays HELD with the throttle floored until 4 s, then the key is released.
// Reported per speed: peak angle in the first 1.6 s, angle@km/h at 4 s (is the slide being held?), '!' if it ever went past 80 deg,
// and the seconds from releasing the key until the car is straight (< 8 deg).
export const MOVES = {
  steady: (t) => ({ throttle: 0.45, keep: true }),                                            // just turn in on part throttle: should grip
  power: (t) => ({ throttle: 1 }),                                                // turn in and floor it
  lift: (t) => ({ throttle: t > 0.25 && t < 0.8 ? 0 : 1 }),                       // turn in, lift, back on it
  brake: (t) => ({ throttle: t < 0.6 ? 0 : 1, brake: t < 0.6 ? 0.8 : 0 }),        // brake into the corner (weight on the nose), then power
  handbrake: (t) => ({ throttle: 1, handbrake: t > 0.15 && t < 0.5 ? 1 : 0 }),    // Space for a third of a second, gas held
  clutch: (t) => ({ throttle: 1, clutch: t > 0.2 && t < 0.45 }),                  // Shift (clutch kick), gas held
  flick: (t) => ({ throttle: t > 0.25 && t < 0.5 ? 0.2 : 1, flick: t < 0.3 }),    // feint away first
};
export function keysMove(id, kmh, move, as = 0.65) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v; v.reset(0, 0, 0, kmh / KMH);
  const ks = { steer: 0 }, o = { peak: 0, over: false, rec: null, at4: 0, kmh4: 0 }; let t0;
  sim.run(0.8, () => IN({ throttle: 0.5 })); t0 = sim.t;
  sim.run(8, () => { const t = sim.t - t0, m = MOVES[move](t), key = t > 4 ? 0 : (m.flick ? 1 : -1); INPUT ? (ks.steer = INPUT.keyRamp(ks.steer, key, H)) : (ks.steer += clamp(key - ks.steer, -(key === 0 ? 5.5 : 3.6) * H, (key === 0 ? 5.5 : 3.6) * H)); if (t > 1 && !m.keep) { m.throttle = 1; m.brake = 0; m.handbrake = 0; m.clutch = false; } return IN({ ...m, steer: ks.steer, digital: true }); }, () => {
    const t = sim.t - t0, b = Math.abs(v.beta) / DEG;
    if (t < 1.6 && b > o.peak) o.peak = b; if (b > 80 || v.u < -1) o.over = true;
    if (t > 3.95 && t < 4) { o.at4 = b; o.kmh4 = v.speed * KMH; }
    if (t > 4 && o.rec == null && b < 8) o.rec = t - 4;
  });
  return o;
}
if (cmd === 'char') {
  const rows = [];
  for (const id of cars) for (const mv of Object.keys(MOVES)) { const row = { car: id, move: mv }; for (const k of [60, 90, 120]) { const o = keysMove(id, k, mv, assist); row['pk' + k] = Math.round(o.peak) + (o.over ? '!' : ''); row['hold' + k] = Math.round(o.at4) + '@' + Math.round(o.kmh4); row['rec' + k] = o.rec == null ? '-' : r1(o.rec); } rows.push(row); }
  console.log('assist', assist); table(rows);
}

// ------------------------------------------------------------------------------------------------ scoring exploits
// Each row is a way to farm points without really drifting; `honest` rows are real drifting for the same length of time.
export function exploit(name, id = 'rtr', secs = 60, as = 0.65) {
  let sim, fn;
  const K = (o) => IN({ digital: true, ...o });
  if (name === 'donut') { sim = new Sim(id, null, { assist: as }); fn = (t) => K({ steer: -1, throttle: 1, handbrake: t > 0.5 && t < 0.9 ? 1 : 0 }); }
  if (name === 'donutClutch') { sim = new Sim(id, null, { assist: as }); fn = (t) => K({ steer: -1, throttle: 1, clutch: (t % 4) > 3.7 }); }
  if (name === 'limiterSit') { sim = new Sim(id, null, { assist: as }); fn = () => K({ throttle: 1, handbrake: 1 }); }
  if (name === 'zigzag') { sim = new Sim(id, null, { assist: as }); sim.v.reset(0, 0, 0, 25); fn = (t) => { const ph = t % 2.2, d = Math.floor(t / 2.2) % 2 ? 1 : -1; return K({ steer: ph < 1.0 ? d : ph < 1.6 ? -d : 0, throttle: 1, handbrake: ph > 0.1 && ph < 0.4 ? 1 : 0 }); }; }
  if (name === 'gripLap') { sim = new Sim(id, null, { assist: as }); const R = 45; sim.v.reset(R, 0, Math.PI, 19); fn = () => { const v = sim.v, rad = Math.hypot(v.x, v.z), wantH = Math.atan2(v.z, -v.x), he = Math.atan2(Math.sin(wantH - v.h), Math.cos(wantH - v.h)); return IN({ steer: clamp(-(Math.atan(v.S.wheelbase / R) + he * 1.6 + (rad - R) * 0.12) / 0.3, -1, 1), throttle: v.speed < 21.5 ? 0.8 : 0.2 }); }; }
  if (name === 'wallGrind' || name === 'wallLean') {
    sim = new Sim(id, 'ring', { assist: as }); sim.place(20, 0, 20);
    // hug the right-hand wall: steer into it; 'lean' adds handbrake stabs to hold some angle against the steel
    fn = (t) => { const v = sim.v, near = sim.road.rw[Math.round(v.hintS / sim.road.ds)] - v.t; return K({ steer: near > 1.6 ? 0.6 : name === 'wallLean' ? ((t % 1.4) < 0.5 ? 1 : -0.3) : 0.25, throttle: v.speed < 24 ? 1 : 0.3, handbrake: name === 'wallLean' && (t % 1.4) > 0.1 && (t % 1.4) < 0.35 ? 1 : 0 }); };
  }
  if (name === 'honestCircle') { sim = new Sim(id, null, { assist: as }); const R = 45, env = flatEnv(R, 1, as), bot = new DriftBot({ skill: 'decent' }); sim.v.reset(R, 0, Math.PI, 21); fn = () => bot.input(sim.v, env, H); }
  if (name === 'honestKeysCircle') { sim = new Sim(id, null, { assist: as }); const R = 45, env = flatEnv(R, 1, as), bot = new DriftBot({ skill: 'decent' }), dev = new Device('keys', INPUT); sim.v.reset(R, 0, Math.PI, 21); fn = () => dev.filter(bot.input(sim.v, env, H), sim.v, H); }
  let driftT = 0, maxMult = 1; const pops = {};
  sim.run(secs, (s, t) => fn(t), () => { if (sim.sc.drifting) driftT += H; if (sim.sc.mult > maxMult) maxMult = sim.sc.mult; for (const e of sim.sc.events) { const k = e.text.replace(/[+\d,. x]+/g, ' ').trim().split(' ').slice(0, 2).join(' '); pops[k] = (pops[k] || 0) + 1; } sim.sc.events.length = 0; });
  const live = Math.round(sim.sc.chain); sim.sc.finish();
  return { test: name, car: id, secs, score: sim.sc.score, perMin: Math.round(sim.sc.score / secs * 60), driftPct: Math.round(100 * driftT / secs), maxMult, links: sim.sc.stats.links, taps: sim.sc.stats.wallTaps, crashes: sim.sc.stats.hits, endKmh: Math.round(sim.v.speed * KMH), popups: Object.entries(pops).map(([k, n]) => k + '×' + n).join(', ').slice(0, 90) };
}
if (cmd === 'exploit') { const rows = []; for (const id of (only ? cars : ['rtr'])) for (const n of ['honestCircle', 'honestKeysCircle', 'donut', 'donutClutch', 'limiterSit', 'zigzag', 'gripLap', 'wallGrind', 'wallLean']) rows.push(exploit(n, id, 60, assist)); table(rows); }

// garage ratings as the game computes them (cars.js measure() + ratings())
if (cmd === 'ratings') {
  const rows = [], t0 = performance.now();
  for (const id of cars) { const S = specOf(id), R = CARS.ratings(S), M = R.measured || {}; rows.push({ car: id, hp: R.real.hp, kg: R.real.kg, '0-100': R.real.zeroTo100, spec: S.zeroTo100, '0-200': R.real.zeroTo200, top: R.real.topKmh, specTop: Math.round(S.topSpeed * KMH), brake: R.real.brake100m, g: R.real.skidpadG, hbPk: Math.round(M.hbPeak), hold: Math.round(M.hold) + '@' + Math.round(M.holdKmh), rec: r1(M.rec), snap: Math.round(M.snap), pwrPk: Math.round(M.powerPeak), rawSwing: Math.round(M.rawSwing), '|': '|', SPEED: R.stats.speed, ACCEL: R.stats.accel, CONTROL: R.stats.control, DRIFT: R.stats.drift, BRAKING: R.stats.braking }); }
  table(rows); console.log('measured in', Math.round(performance.now() - t0), 'ms for', cars.length, 'cars');
}

// ------------------------------------------------------------------------------------------------ keyboard steering response
// Hold the right-arrow key from t = 0 at a steady speed, light throttle. How quickly does the car answer and does the answer last?
//   g@.25 / g@.5 = lateral g a quarter and half a second after the key goes down; gHold = mean lateral g from 1 to 2.5 s (key still held);
//   turn = degrees the car's COURSE has turned after 2.5 s; wheel = front-wheel angle as % of full lock at its peak → at 2.5 s;
//   slipF = front slip angle against its peak at 2.5 s (1 = the tires' best; far above = scrubbing); beta = body angle at 2.5 s; tap = course change from a 0.1 s tap.
export function keyResponse(id, kmh, as = 0.65) {
  const mk = () => { const sim = new Sim(id, null, { scoring: false, assist: as }); sim.v.reset(0, 0, 0, kmh / KMH); return sim; };
  const ramp = (ks, key) => (INPUT ? INPUT.keyRamp(ks, key, H) : ks + clamp(key - ks, -(key === 0 ? 5.5 : 3.6) * H, (key === 0 ? 5.5 : 3.6) * H));
  let sim = mk(), v = sim.v, ks = 0, o = { pk: 0 }, gs = 0, gn = 0; const c0 = 0;
  sim.run(2.5, () => { ks = ramp(ks, 1); return IN({ steer: ks, digital: true, throttle: v.speed < kmh / KMH ? 0.5 : 0.15 }); }, () => {
    const g = Math.abs(v.ayF) / 9.81, t = sim.t, w = Math.abs(v.steer) / v.S.steerLock * 100; if (w > o.pk) o.pk = w;
    if (!o.g25 && t >= 0.25) o.g25 = g; if (!o.g5 && t >= 0.5) o.g5 = g; if (t > 1) { gs += g; gn++; } });
  const vF = v.vlat - v.r * v.lf, slipF = Math.abs(Math.atan2(vF, Math.abs(v.u) + 0.01) + v.steer) / v.S.slipPeakA;
  o.gHold = gs / gn; o.turn = Math.abs(Math.atan2(Math.sin(Math.atan2(v.vx, v.vz) - c0), Math.cos(Math.atan2(v.vx, v.vz) - c0))) / DEG; o.end = Math.abs(v.steer) / v.S.steerLock * 100; o.slipF = slipF; o.beta = Math.abs(v.beta) / DEG; o.kmh = v.speed * KMH;
  sim = mk(); v = sim.v; ks = 0; sim.run(1.2, (s, t) => { ks = ramp(ks, t < 0.1 ? 1 : 0); return IN({ steer: ks, digital: true, throttle: 0.2 }); }); o.tap = Math.abs(Math.atan2(v.vx, v.vz)) / DEG;
  return o;
}
if (cmd === 'keys') { const rows = []; for (const id of cars) for (const k of [40, 90, 150]) { const o = keyResponse(id, k, assist); rows.push({ car: id, kmh: k, 'g@.25': r2(o.g25), 'g@.5': r2(o.g5), gHold: r2(o.gHold), turn: Math.round(o.turn), wheel: Math.round(o.pk) + '% → ' + Math.round(o.end) + '%', slipF: r1(o.slipF), beta: Math.round(o.beta), endKmh: Math.round(o.kmh), tap: r1(o.tap) }); } console.log('assist', assist); table(rows); }

// ------------------------------------------------------------------------------------------------ medal targets
// node dev/driftrig.mjs targets [--map=...] : drives every map with three kinds of driver across a spread of cars and prints the
// score distribution plus suggested bronze / silver / gold. Re-run after any track or scoring change and copy the numbers into
// src/drift/maps.js `targets`. Loop maps are driven for one lap from the grid, so their numbers are per-lap.
//   bronze = a first-evening keyboard player (NaiveKeys) on a typical run   → median of the naive runs
//   silver = a decent run by someone who can hold a slide                     → upper quartile of naive + decent + expert runs
//   gold   = the best the rig's drivers manage, and then some                 → 1.15 × the best run
if (cmd === 'targets') {
  const maps = FLAG('map', null) ? String(FLAG('map')).split(',') : MAP_ORDER, set = only ? cars : ['ae86', 's14', 'gt500', 'r35', 'sturm', 'tempesta'], rows = [];
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; }, round = (x) => Math.max(500, Math.round(x / 500) * 500);
  for (const mp of maps) {
    const by = { naive: [], decent: [], expert: [] }; let time = 0, n = 0, crashes = 0, fin = 0;
    for (const id of set) for (const sk of ['naive', 'decent', 'expert']) for (const seed of sk === 'naive' ? [1, 2] : [1]) { const r = lapMap(mp, id, sk, { assist: SKILLS[sk].assist, seed }); by[sk].push(r.score); time += r.time; crashes += r.hits; fin += r.finished ? 1 : 0; n++; }
    const all = [...by.naive, ...by.decent, ...by.expert], best = Math.max(...all);
    let b = round(q(by.naive, 0.5)), s = round(q(all, 0.75)), g = round(best * 1.15); s = Math.max(s, round(b * 1.6)); g = Math.max(g, round(s * 1.6));
    const road = roadOf(mp).road;
    rows.push({ map: mp, km: r1((road.loop ? road.lapLength : road.sFinish - road.sStart) / 1000), loop: road.loop ? 'lap' : '', avgTime: Math.round(time / n), finished: fin + '/' + n, crashesPerRun: r1(crashes / n), naive: Math.round(q(by.naive, 0.25)) + '/' + Math.round(q(by.naive, 0.5)) + '/' + Math.round(q(by.naive, 0.9)), decent: Math.round(q(by.decent, 0.5)) + '/' + Math.max(...by.decent), expert: Math.round(q(by.expert, 0.5)) + '/' + Math.max(...by.expert), now: Object.values(MAPS[mp].targets).filter((x) => typeof x === 'number').join('/'), suggest: `{ bronze: ${b}, silver: ${s}, gold: ${g} }` });
  }
  table(rows);
}

// ------------------------------------------------------------------------------------------------ wall impacts
// Aim the car at a barrier on a straight (ring, steel both sides) at an angle and a speed, hands and feet off. Does it stick, pinball, or glance?
//   out: speed and angle to the wall 1.5 s later, separate hits, seconds in contact, lateral bounces (wall-to-wall), spun?
export function wallTest(id, deg, kmh, input = {}) {
  const sim = new Sim(id, 'ring', { scoring: false }), v = sim.v, road = sim.road, tr = sim.track;
  let s0 = 0; for (let s = road.sStart + 10; s < road.sFinish - 120; s += 4) { let ok = true; for (let d = 0; d < 110; d += 6) if (Math.abs(tr.curvature(s + d)) > 1 / 900) { ok = false; break; } if (ok) { s0 = s; break; } }
  const p = road.pose(s0 + 8, 0, {}); v.reset(p.x, p.z, p.h - deg * DEG, kmh / KMH); v.hintS = p.s;       // nose swung to the right by `deg`
  let hits = 0, inHit = 0, contact = 0, maxI = 0, sides = 0, lastSide = 0, spun = false, first = null;
  sim.run(3, () => IN(input), () => { if (v.lastImpact > 0.3) { contact += H; if (inHit <= 0) { hits++; const sd = Math.sign(v.t); if (lastSide && sd !== lastSide) sides++; lastSide = sd; if (first == null) first = sim.t; } inHit = 0.15; if (v.lastImpact > maxI) maxI = v.lastImpact; } else inHit -= H; if (Math.abs(v.beta) > 100 * DEG || v.u < -1) spun = true; if (first != null && sim.t > first + 1.5) return false; });
  const rel = Math.atan2(Math.sin(v.h - tr.heading(v.hintS)), Math.cos(v.h - tr.heading(v.hintS))) / DEG;
  return { car: id, angle: deg, kmh, after: Math.round(v.speed * KMH), kept: Math.round(100 * v.speed * KMH / kmh) + '%', headingToRoad: Math.round(rel), hits, contactS: r2(contact), maxImpact: r1(maxI), wallToWall: sides, spun: spun ? 'SPUN' : '' };
}
if (cmd === 'walls') { const rows = []; for (const id of (only ? cars : ['ae86', 'skoll'])) for (const [a, k] of [[5, 80], [5, 160], [15, 80], [15, 140], [30, 60], [30, 110], [60, 60], [90, 50], [90, 100]]) rows.push(wallTest(id, a, k)); table(rows); }

// ------------------------------------------------------------------------------------------------ steering authority (wave 3)
// node dev/driftrig.mjs steer [--device=keys|tilt] : from a steady speed, full steering held for 3 s on a light throttle.
//   gMax = peak lateral g; rMin = tightest radius the car's path reaches (m); t90 = seconds to turn the course 90 degrees;
//   kmh3 = speed left after 3 s; beta = body angle at the end ('!' = it spun).
// node dev/driftrig.mjs hairpin : fastest entry speed (km/h) at which a driver who just HOLDS THE KEY (off the gas, no brake, no handbrake)
//   gets round a 180 degree hairpin of centre-line radius R on a road 8.8 m wide (the ring's) without touching either wall. '+gas' = throttle held.
function dev3(device) { const ks = { steer: 0 }, tf = {}; let lag = 0, held = 0, acc = 0; const rnd = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  return (want, dt) => { if (device === 'keys') { ks.steer = INPUT ? INPUT.keyRamp(ks.steer, want, dt) : ks.steer + clamp(want - ks.steer, -3.6 * dt, 3.6 * dt); return { steer: ks.steer, digital: true }; }
    // tilt: the phone is turned 20 degrees for "full" (a comfortable wrist turn); what that means is up to the game
    const fullDeg = +FLAG('deg', 20), deg = want * fullDeg; lag += (deg - lag) * Math.min(1, dt / 0.06); acc += dt; if (acc >= 1 / 30) { acc = 0; held = lag + (rnd() - 0.5) * 1.6; }
    const lim = INPUT && INPUT.TILT_FULL_DEG ? INPUT.TILT_FULL_DEG : 34; let x = clamp(held / lim, -1, 1); if (INPUT && INPUT.tiltFilter) x = INPUT.tiltCurve(INPUT.tiltFilter(tf, x, dt)); return { steer: x, digital: false }; }; }
export function steerTest(id, kmh, device = 'keys', as = 0.65) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v, d = dev3(device); v.reset(0, 0, 0, kmh / KMH);
  let gMax = 0, rMin = 1e9, t90 = null, prev = 0, turned = 0, spun = false;
  sim.run(3, () => IN({ ...d(1, H), throttle: 0.3 }), () => { const g = Math.hypot(v.axF, v.ayF) && Math.abs(v.ayF) / 9.81; if (g > gMax) gMax = g; const c = Math.atan2(v.vx, v.vz), dc = Math.atan2(Math.sin(c - prev), Math.cos(c - prev)); prev = c; turned += Math.abs(dc); const w = Math.abs(dc) / H; if (v.speed > 3 && w > 0.01) rMin = Math.min(rMin, v.speed / w); if (t90 == null && turned >= Math.PI / 2) t90 = sim.t; if (Math.abs(v.beta) > 100 * DEG || v.u < -1) spun = true; });
  return { gMax, rMin, t90, kmh3: v.speed * KMH, beta: Math.abs(v.beta) / DEG, spun, turned: turned / DEG };
}
// the bend as a path the bots can read: run-in along +z at x = -R, 180 degrees left about the origin, run-out along -z at x = R
function hairpinEnv(R, as) { const L0 = 60, arc = Math.PI * R;
  const at = (s) => { if (s < L0) return { x: -R, z: s - L0, h: 0, k: 0 }; if (s < L0 + arc) { const a = (s - L0) / R; return { x: -R * Math.cos(a), z: R * Math.sin(a), h: a, k: 1 / R }; } return { x: R, z: -(s - L0 - arc), h: Math.PI, k: 0 }; };
  return { R, L0, arc, assist: as, half: () => 4.4, curv: (s) => at(s).k, heading: (s) => at(s).h, x: (s) => at(s).x, z: (s) => at(s).z,
    project(v, bot) { let best = 1e9, bs = bot.sProg || 0; for (let d = -3; d <= 12; d += 0.5) { const p = at((bot.sProg || 0) + d), e = (p.x - v.x) ** 2 + (p.z - v.z) ** 2; if (e < best) { best = e; bs = (bot.sProg || 0) + d; } } bot.sProg = Math.max(0, bs); const p = at(bot.sProg); return { s: bot.sProg, t: (v.x - p.x) * -Math.cos(p.h) + (v.z - p.z) * Math.sin(p.h) }; } };
}
// mode: 'lift' = key steering only, easing to 80% of the entry speed in the bend; 'gas' = entry speed held on the throttle;
// 'space' = a 0.3 s handbrake tap on turn-in, then the gas held to the floor
export function hairpin(id, R, kmh, mode = 'lift', as = 0.65) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v, env = hairpinEnv(R, as), bot = new NaiveKeys({ slide: mode === 'space', pace: 9 }), kr = INPUT && INPUT.keyRamp;
  v.reset(-R, -45, 0, kmh / KMH); bot.sProg = 15; let ok = true, done = false, off = 0;
  sim.run(16, () => { const o = bot.input(v, env, H, kr), inBend = bot.sProg > env.L0 - 6; return IN({ steer: o.steer, digital: true, handbrake: o.handbrake, throttle: mode === 'space' ? (inBend ? 1 : 0.3) : mode === 'lift' ? (v.speed < kmh / KMH * (inBend ? 0.8 : 1) ? 0.6 : 0) : (v.speed < kmh / KMH ? 1 : 0.1), brake: 0 }); },
    () => { const t = env.project(v, bot).t; if (Math.abs(t) > 4.4 - 0.95) { ok = false; return false; } if (bot.sProg > env.L0 + env.arc + 14) { done = true; return false; } if (v.speed < 1.5 && sim.t > 3) return false; });
  return ok && done;
}
export function hairpinMax(id, R, mode, as) { let best = 0; for (let k = 30; k <= 150; k += 5) { if (hairpin(id, R, k, mode, as)) best = k; else if (k > best + 15 && best > 0) break; } return best; }
if (cmd === 'steer') { const rows = [], dv = FLAG('device', 'keys'); for (const id of (only ? cars : ['ae86', 'rtr', 'sturm'])) for (const k of [40, 80, 120]) { const o = steerTest(id, k, dv, assist); rows.push({ car: id, device: dv, kmh: k, gMax: r2(o.gMax), rMin: r1(o.rMin), t90: o.t90 == null ? '-' : r2(o.t90), turned3s: Math.round(o.turned), kmh3: Math.round(o.kmh3), beta: Math.round(o.beta) + (o.spun ? '!' : '') }); } console.log('assist', assist); table(rows); }
if (cmd === 'hairpin') { const rows = []; for (const id of (only ? cars : ['ae86', 'rtr', 'sturm', 'skoll'])) { const row = { car: id }; for (const R of [18, 25, 40]) for (const m of ['lift', 'gas', 'space']) row['R' + R + ' ' + m] = hairpinMax(id, R, m, assist); rows.push(row); } console.log('assist', assist, ' fastest entry (km/h) that gets round without touching a wall. Grip-limit speed for R18/25/40 at 1 g: 48 / 56 / 71 km/h'); table(rows); }

// ------------------------------------------------------------------------------------------------ catching a big slide on a narrow road
// node dev/driftrig.mjs recover : the car is thrown sideways (angle deg, speed km/h) on a straight 8.8 m wide (the ring's walls) with the
// first-evening keyboard driver at the wheel, gas held. Reported: did a corner of the car reach a wall, the widest it got from the centre line (m),
// seconds until it is straight again (< 8 deg), and how far it swung back the other way (deg).
export function recoverTest(id, deg, kmh, as = 0.65) {
  const sim = new Sim(id, null, { scoring: false, assist: as }), v = sim.v, kr = INPUT && INPUT.keyRamp, bot = new NaiveKeys({ slide: false, pace: 9 });
  const env = { assist: as, half: () => 4.4, curv: () => 0, heading: () => 0, x: () => 0, z: (s) => s, project(v2, b) { b.sProg = v2.z; return { s: v2.z, t: -v2.x }; } };
  v.reset(0, 0, deg * DEG, kmh / KMH); v.vx = 0; v.vz = kmh / KMH; v.r = 0.9; bot.sProg = 0;          // travelling +z, nose swung left and still rotating
  let wide = 0, hit = false, rec = null, back = 0; const c8 = new Float32Array(8);
  sim.run(6, () => { const o = bot.input(v, env, H, kr); return IN({ steer: o.steer, digital: true, throttle: 1 }); }, () => { v.corners(c8); for (let k = 0; k < 4; k++) { const d = Math.abs(c8[k * 2]); if (d > wide) wide = d; if (d > 4.4 + 0.55) hit = true; } const b = v.beta / DEG; if (rec == null && Math.abs(b) < 8 && sim.t > 0.3) rec = sim.t; if (b < -back) back = -b; if (Math.abs(b) > 110) { hit = true; } });
  return { car: id, angle: deg, kmh, wall: hit ? 'HIT' : 'clear', widest: r1(wide), straightIn: rec == null ? '-' : r1(rec), swingBack: Math.round(back) };
}
if (cmd === 'recover') { const rows = []; for (const id of (only ? cars : ['ae86', 'rtr', 'sturm', 'skoll'])) for (const [a, k] of [[25, 80], [40, 80], [40, 110], [55, 90]]) rows.push(recoverTest(id, a, k, assist)); table(rows); }
