// [hd] DRIFT WORLD handling rig (Node). Steps the real Vehicle / Scoring / Road code headless at the game's 1/240 s
// and measures it. No rendering, no DOM.
//
//   node dev/driftrig.mjs bench                 per-car numbers: 0-100, top speed, skidpad g, braking, drift window ...
//   node dev/driftrig.mjs init                  can each car start a slide at 60/90/120 km/h (handbrake / clutch kick / flick)
//   node dev/driftrig.mjs hold                  hold an angle round a constant radius, transition, recover
//   node dev/driftrig.mjs maps [car] [skill]    drive every map with the drift bot: finish, score, hits, spins
//   node dev/driftrig.mjs exploit               scoring exploits: donuts on the limiter, wall grinding, zig-zag on a straight
//   node dev/driftrig.mjs human                 same bot through keyboard / tilt / gamepad input models
//   ... add --base to run against the snapshot in dev/hd_base (the code before this pass), --assist=0.65, --car=kite
//
// The bot and the input-device models live in dev/driftbot.js (shared with the browser: see its header).
import * as THREE from 'three';
import { MAPS, MAP_ORDER } from '../src/drift/maps.js';
import { Track } from '../src/run/track.js';
import { Road } from '../src/drift/road.js';
import { readFileSync } from 'node:fs';
import { DriftBot, Device, figure8, SKILLS } from './driftbot.js';

const ARG = process.argv.slice(2), FLAG = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const BASE = !!FLAG('base', false), SRC = BASE ? './hd_base/drift/' : '../src/drift/';
const { Vehicle } = await import(SRC + 'vehicle.js');
const CARS = await import(SRC + 'cars.js');
const { Scoring } = await import(SRC + 'scoring.js');
const INPUT = BASE ? null : await import('../src/drift/input.js').catch(() => null);
const manifest = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url)));
const CAR_IDS = manifest.cars.map((c) => c.id);
export const specOf = (id) => CARS.buildSpec(manifest.cars.find((c) => c.id === id));

export const H = 1 / 240, DEG = Math.PI / 180, KMH = 3.6;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const _S = {}, _c8 = new Float32Array(8);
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
    v.lastImpact = 0;
    v.step(H, inp, null, this.opt);
    if (road) {
      v.corners(_c8);
      road.segments(Math.round(v.hintS / road.ds), (ax, az, bx, bz, nx2, nz2) => {
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
        for (let k = 0; k < 4; k++) {
          const px = _c8[k * 2], pz = _c8[k * 2 + 1], d = (px - ax) * nx2 + (pz - az) * nz2;
          if (d > 1.6 || d < -1.8) continue;
          const al = ((px - ax) * ex + (pz - az) * ez) / l2; if (al < -0.06 || al > 1.06) continue;
          if (k >= 2 && d < wallDist) wallDist = d;
          if (d < 0) v.contact(px, pz, nx2, nz2, -d);
        }
      });
    }
    if (v.lastImpact > 0.6) { if (!this._inHit) this.hits++; this._inHit = 0.3; } else if (this._inHit) this._inHit = Math.max(0, this._inHit - H);
    if (v.lastImpact > this.maxImpact) this.maxImpact = v.lastImpact;
    if (this.scoring) this.sc.update(H, v, { onRoad, impact: v.lastImpact, wallDist, active: true });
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
function flatEnv(R, dir = 1) {       // endless circle of radius R centred on the origin; dir +1 = left-hander
  return { half: () => 9, free: true, R, dir, curv: () => dir / R,
    project(v) { return { s: 0, t: (Math.hypot(v.x, v.z) - R) * dir }; },
    headingAt(v) { return dir > 0 ? Math.atan2(v.z, -v.x) : Math.atan2(-v.z, v.x); } };
}
export function holdTest(id, R, target, skill = 'expert', assist = 0.65, secs = 14, device = 'ideal', botOpt = {}) {
  const sim = new Sim(id, null, { assist }), v = sim.v, env = flatEnv(R, 1);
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
  const env = def.free ? figure8(road, tr) : { half: (s) => tr.val('rw', s), curv: (s) => tr.curvature(s), heading: (s) => tr.heading(s), x: (s) => tr.x(s), z: (s) => tr.z(s), sEnd: road.sFinish, rail: road.railOff };
  const bot = new DriftBot({ skill, seed: o.seed ?? 1, ...(o.bot || {}) }), dev = new Device(o.device || 'ideal', INPUT, o.seed ?? 1);
  const limit = def.timeLimit || 400, log = { spins: 0, offs: 0, stuck: 0, resets: 0, driftT: 0, angSum: 0, kmhSum: 0, where: [] };
  let spinning = false, offT = 0, stuckT = 0, lastS = v.hintS, finished = false, wasOff = false;
  sim.run(limit, () => dev.filter(bot.input(v, env, H), v, H), () => {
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
    rows.push({ car: id, hp: Math.round(S.powerKW * 1.341), kg: S.mass, 't0-60': r2(a.t60), 't0-100': r2(a.t100), spec100: S.zeroTo100, 't0-200': a.t200 ? r1(a.t200) : '-', qm: a.qm ? r1(a.qm) : '-', top: Math.round(a.top), specTop: Math.round(S.topSpeed * KMH), spinT: r1(a.spinT), shifts: a.shifts, hunt: a.hunt, brake100m: r1(a.brake100), skidG: r2(sp.g), bal: sp.balance, rev: r1(a.revKmh), revFwd: r1(a.revFwd), jitter: a.jitter.toFixed(3), ...R.stats });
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
  for (const mp of maps) for (const id of cars) for (const sk of skills) for (let sd = 1; sd <= seeds; sd++) { const r = lapMap(mp, id, sk, { assist: FLAG('assist', null) != null ? assist : SKILLS[sk].assist, device, seed: sd }); r.T = JSON.stringify(MAPS[mp].targets ? Object.values(MAPS[mp].targets) : ''); rows.push(r); }
  table(rows);
}
export { CARS, CAR_IDS, Vehicle, Scoring, INPUT, IN, table, r1, r2, MAPS, MAP_ORDER };
// trace: node dev/driftrig.mjs trace --map=valley --car=kite --skill=decent --from=0 --secs=20 [--hz=5]   (or --R=45 for the flat circle)
if (cmd === 'trace') {
  const id = cars[0], skill = FLAG('skill', 'decent'), mapId = FLAG('map', null), hz = +FLAG('hz', 5), secs = +FLAG('secs', 20), device = FLAG('device', 'ideal');
  const as = FLAG('assist', null) != null ? assist : SKILLS[skill].assist;
  let sim, env; const bot = new DriftBot({ skill, target: +FLAG('target', 0) || undefined, ...(FLAG('tech', null) ? { tech: FLAG('tech') } : {}), ...(FLAG('angle', null) ? { angle: +FLAG('angle') } : {}) }), dev = new Device(device, INPUT);
  if (mapId) { sim = new Sim(id, mapId, { assist: as }); const tr = sim.track, road = sim.road; env = sim.map.def.free ? figure8(road, tr) : { half: (s) => tr.val('rw', s), curv: (s) => tr.curvature(s), heading: (s) => tr.heading(s), x: (s) => tr.x(s), z: (s) => tr.z(s) }; if (+FLAG('from', 0)) sim.place(+FLAG('from', 0), 0, +FLAG('v0', 15)); }
  else { const R = +FLAG('R', 45); sim = new Sim(id, null, { assist: as }); env = flatEnv(R, 1); sim.v.reset(R, 0, Math.PI, Math.min(38, Math.sqrt(0.78 * 9.81 * R) * 1.18)); sim.v.gear = 2; }
  const v = sim.v, rows = []; let n = 0;
  sim.run(secs, () => dev.filter(bot.input(v, env, H), v, H), () => { if (n++ % Math.round(240 / hz) === 0) rows.push({ t: r1(sim.t), s: Math.round(v.hintS - (sim.road ? sim.road.sStart : 0)), lat: r1(env.project ? env.project(v, bot).t : v.t), kmh: Math.round(v.speed * KMH), beta: Math.round(v.beta / DEG), r: r2(v.r), steer: r2(v.steer), in: r2(dev.o.steer), thr: r2(v.throttle), brk: r2(v.brake), hb: v.handbrake > 0.5 ? 'H' : '', g: v.gear, rpm: Math.round(v.rpm / 100), lim: v.limiter ? 'L' : '', slipR: r1(v.slip[2]), mode: bot.mode + (bot.dir > 0 ? ' L' : bot.dir < 0 ? ' R' : ''), k: r1(1 / (env.curv(env.project ? 0 : v.hintS + 2) || 1e-9)), drift: sim.sc.drifting ? '*' : '', chain: Math.round(sim.sc.chain), x: sim.sc.mult, score: sim.sc.score, hit: v.lastImpact > 0.3 ? r1(v.lastImpact) : '', ...(FLAG('dbg', false) && bot.dbg ? { tgt: Math.round(bot.dbg.tgt), wC: r2(bot.dbg.wC), rDes: r2(bot.dbg.rDes), sDes: r1(bot.dbg.sDes), sNow: r1(bot.dbg.slipNow), aim: r2(bot.dbg.aim), vTar: Math.round(bot.dbg.vTar * 3.6), FzR: Math.round((v.Fz[2] + v.Fz[3]) / v.S.mass / 9.81 * 100), ax: r1(v.axF), ay: r1(v.ayF) } : {}) }); });
  if (FLAG('dbg', false)) for (const r of rows) { delete r.s; delete r.k; delete r.drift; delete r.chain; delete r.x; delete r.score; delete r.hit; delete r.brk; delete r.lim; }
  table(rows);
}

// sweep bot gains: node dev/driftrig.mjs sweep
if (cmd === 'sweep') {
  const grid = { kB: [1.5], kD: [0.4], kS: [2], kL: [4, 10, 20], kLd: [0, 0.15], kI: [0.2], kV: [0, 1.5, 3], s0: [0.6, 0.8], pred: [0.12] };
  const keys = Object.keys(grid), res = [];
  const rec = (i, cur) => { if (i === keys.length) { let score = 0, spun = 0, lost = 0, win = 0, n = 0, off = 0; for (const id of ['kite', 'brawler', 'sturm']) for (const [R, tg] of [[30, 35], [50, 45], [80, 35]]) for (const as of [0.3, 0.65]) { const o = holdTest(id, R, tg, 'expert', as, 12, 'ideal', cur); win += o.inWin; lost += o.lost; off += o.off; spun += o.spun ? 1 : 0; n++; } res.push({ ...cur, win: Math.round(100 * win / n), lost: Math.round(100 * lost / n), spun, off: r1(off / n) }); return; } for (const x of grid[keys[i]]) rec(i + 1, { ...cur, [keys[i]]: x }); };
  rec(0, {}); res.sort((a, b) => (b.win - b.spun * 8 - b.off * 4) - (a.win - a.spun * 8 - a.off * 4)); table(res.slice(0, 14));
}
