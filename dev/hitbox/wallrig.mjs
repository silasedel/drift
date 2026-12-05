// [hitbox] Wall impacts in Node (no browser): the real Vehicle thrown at a straight barrier, with game.js's barrier contact
// (the per-barrier [restitution, friction] of WALL_BOUNCE, the outline's corners against the rail line). Prints, per car,
// barrier kind, angle and speed: the speed kept along the wall, the rebound off it, the yaw it put in, how far the DRAWN
// body (the car's measured plan outline, carplan.js) went into the DRAWN barrier face (the rail line + its face offset), and
// the speed kept 0.5 s after the first touch and the direction of travel then (0 = along the wall). Usage:
//   node dev/hitbox/wallrig.mjs [--cars=s13,chaser,missile] [--kinds=concrete,guardrail,tires] [--src=<dir with drift/*.js>]
// --src points the rig at another copy of src/drift (an older commit unpacked somewhere) for before/after numbers.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ARG = process.argv.slice(2), FLAG = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const SRC = FLAG('src', path.resolve('src')) + '/drift/';
const { Vehicle } = await import(SRC + 'vehicle.js'), CARS = await import(SRC + 'cars.js');
let PLAN = {}; try { PLAN = (await import(path.resolve('src/drift/carplan.js'))).CAR_PLAN; } catch (e) { /* none yet */ }
const manifest = JSON.parse(readFileSync('public/drift/cars/manifest.json', 'utf8'));
const cars = FLAG('cars', 's13,chaser,missile,ae86').split(','), kinds = FLAG('kinds', 'concrete,guardrail,tires').split(',');
const WALL_BOUNCE = { circuit: [0.12, 0.45], concrete: [0.1, 0.45], guardrail: [0.16, 0.3], tire: [0.3, 0.5], tires: [0.3, 0.5], metal: [0.2, 0.26] };
// where the drawn face stands behind the collision line, before the [hitbox] change (0.16 concrete / circuit) and after (~0)
const FACE_OLD = { concrete: 0.16, circuit: 0.16, guardrail: 0.0, tires: 0.0 }, newRails = !!(await import(SRC + 'road.js')).Road.toString().includes('[hitbox]');
const T = [], TO = [], H = 1 / 240, IN = { steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
const rows = [];
for (const id of cars) {
  const S = CARS.buildSpec(manifest.cars.find((c) => c.id === id)), P = PLAN[id];
  for (const kind of kinds) for (const deg of [5, 15, 30, 60, 90]) for (const kmh of [50, 100, 150]) {
    const v = new Vehicle(S), a = deg * Math.PI / 180, sp = kmh / 3.6;
    // the wall is the line z = 0, the road is z > 0, the car heads along +x turned toward the wall (heading: forward = (sin h, cos h))
    const h = Math.PI / 2 + a; v.reset(-sp * 0.25 * Math.cos(a), 2.6 + 0.25 * sp * Math.sin(a), h, sp);
    const face = newRails ? 0 : (FACE_OLD[kind] || 0), wb = WALL_BOUNCE[kind] || WALL_BOUNCE.guardrail, c8 = new Float32Array(8);
    let hit = false, tHit = 0, vAlong0 = 0, rebound = 0, yawPk = 0, minD = 9, t = 0, keep = null, sp0 = 0;
    for (let k = 0; k < 240 * 2.5; k++) {
      v.lastImpact = 0; v.step(H, IN, null, { auto: true, assist: 0 }); t += H;
      const rc = v.ol ? v.ol.rc : [0, 0, 0, 0]; if (v.cornersIn) v.cornersIn(c8); else v.corners(c8);
      let nT = 0;
      for (let q = 0; q < 4; q++) { const px = c8[q * 2], pz = c8[q * 2 + 1] - rc[q], d = pz; if (d < 0 && d > -1.8) { if (v.touch) nT = v.touch(T, nT, q, d, px, pz, 0, 1); else v.contact(px, pz, 0, 1, -d, wb[0], wb[1]); if (!hit) { hit = true; tHit = t; vAlong0 = v.vx; sp0 = v.speed; } } }
      if (nT) v.resolveTouches(T, nT, wb[0], wb[1], TO);   // (as game.js: one contact per face)
      // the drawn body (measured rounded outline) against the drawn face (z = -face)
      if (P) { const sh = Math.sin(v.h), ch = Math.cos(v.h), c0 = (v.lf - v.lr) / 2; for (const [f, r, rr] of [[c0 + P.F - P.rF, -(P.W / 2 - P.rF), P.rF], [c0 + P.F - P.rF, P.W / 2 - P.rF, P.rF], [c0 - P.R + P.rR, P.W / 2 - P.rR, P.rR], [c0 - P.R + P.rR, -(P.W / 2 - P.rR), P.rR]]) { const z = v.z + f * ch + r * sh - rr; minD = Math.min(minD, z + face); } }
      if (hit && t - tHit < 0.6) { rebound = Math.max(rebound, v.vz); yawPk = Math.max(yawPk, Math.abs(v.r)); }
      if (hit && keep === null && t - tHit >= 0.5) keep = { sp: v.speed / Math.max(1e-3, sp0), along: v.vx / Math.max(1e-3, sp0), ang: Math.abs(Math.atan2(v.vz, v.vx)) * 180 / Math.PI };
    }
    rows.push({ car: id, kind, deg, kmh, keep05: keep ? +keep.sp.toFixed(2) : '-', along05: keep ? +keep.along.toFixed(2) : '-', travelDeg: keep ? Math.round(keep.ang) : '-', rebound: +rebound.toFixed(1), yawPk: +yawPk.toFixed(2), gapCm: Math.round(minD * 100) });
  }
}
const keys = Object.keys(rows[0]), w = keys.map((k) => Math.max(k.length, ...rows.map((r) => String(r[k]).length)));
console.log(keys.map((k, i) => k.padEnd(w[i])).join(' '));
for (const r of rows) console.log(keys.map((k, i) => String(r[k]).padEnd(w[i])).join(' '));
const by = {}; for (const r of rows) { const k = r.car + ' ' + r.kind; (by[k] || (by[k] = [])).push(r.gapCm); }
console.log('\nclosest approach of the drawn body to the drawn barrier face, cm (+ stopped short: a gap; - inside the face): mean, min, max'); for (const [k, a] of Object.entries(by)) console.log('  ' + k.padEnd(22), (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), Math.min(...a), Math.max(...a));
