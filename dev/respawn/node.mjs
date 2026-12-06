// [respawn] Node rig (no browser): the respawn placement (src/drift/respawn.js, what game.js respawnToTrack and resetCar use)
// checked densely over every map's real Track and Road (built as dev/trackcheck.js builds them, without terrain or dressing).
// For a last on-course point every `--every` meters (default 4) along the whole course it checks the respawn point: 10 m
// back (more only past a hole, less only at the very start of an open course), on the center line, facing along the road,
// all four wheels on the road surface (grade, bank, camber: the car's plane through them), at the height of the level the
// course distance is on (the 3D nearest point of the whole course agrees, so a stacked section never puts it on the leg
// above or below), and on a circuit the lap fold across the start/finish line (no lap gained or lost). Also trackLastOn:
// a jump onto another leg is taken only after a second there.
//   node dev/respawn/node.mjs [id,id...] [--every=4] [-v]
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { Track } from '../../src/run/track.js';
import { MAPS, MAP_ORDER } from '../../src/drift/maps.js';
import { Road } from '../../src/drift/road.js';
import { Vehicle } from '../../src/drift/vehicle.js';
import { buildSpec } from '../../src/drift/cars.js';
import { RESPAWN_BACK, respawnS, placeOnRoad, trackLastOn } from '../../src/drift/respawn.js';

const ARG = process.argv.slice(2), ids = (ARG.find((a) => !a.startsWith('-')) || MAP_ORDER.join(',')).split(','), V = ARG.includes('-v');
const EVERY = +((ARG.find((a) => a.startsWith('--every=')) || '--every=4').slice(8));
const manifest = JSON.parse(readFileSync('public/drift/cars/manifest.json', 'utf8'));
const spec = buildSpec(manifest.cars.find((c) => c.id === 's13') || manifest.cars[0]);
const rows = []; let allBad = 0;
for (const id of ids) {
  const def = MAPS[id], tr = new Track(def.track); if (def.track.post) def.track.post(tr);   // as level.js: a map's own reshaping (jumps, holes, steps)
  const road = new Road({ track: tr, terrain: null, root: new THREE.Group(), def }, { ...def.road, tex: {} });
  const v = new Vehicle(spec), L = road.loop ? road.lapLength : 0, ds = road.ds, Q = {};
  const sa = road.loop ? road.sLine : road.sStart, sb = road.loop ? road.sLine + L : road.sFinish;
  const lo = road.loop ? -1e9 : road.sStart - (road.opts.backRoom ?? 0) + 4;
  const yC = (S) => { const i = Math.floor(S / ds), f = S / ds - i; return tr.py[i] + (tr.py[i + 1] - tr.py[i]) * f + road.lift[i] + (road.lift[i + 1] - road.lift[i]) * f; };
  const fold = (s, ref) => (L ? s + L * Math.round((ref - s) / L) : s);
  // places where another part of the course passes within 16 m in plan, 4 m or more above or below
  const stackedAt = (S) => { const i = Math.round(S / ds); for (let j = road.iMin ?? 0; j < (road.iMax ?? road.n - 1); j += 2) { const arc = Math.abs(j - i) * ds; if ((L ? Math.min(arc % L, L - (arc % L)) : arc) < 60) continue; if (Math.hypot(tr.px[i] - tr.px[j], tr.pz[i] - tr.pz[j]) < 16 && Math.abs(tr.py[i] - tr.py[j]) > 4) return true; } return false; };
  const out = { id, n: 0, bad: 0, stacked: 0, holes: 0, clamp: 0, maxBank: 0, maxGrade: 0, worstWheel: 0, worstT: 0, worstHead: 0, lap: '-', jump: '-', ex: [] };
  const fail = (m) => { out.bad++; if (out.ex.length < 8) out.ex.push(m); };
  for (let s = sa + 0.7; s < sb; s += EVERY) {
    for (const c of L ? [0, 3] : [0]) {   // on a circuit: also three laps in (the same place, U a lap count further on)
      const R = { lastOnU: s + L * c, cross: c }; const S = respawnS(road, R, v), back = R.lastOnU - (S + L * c);
      placeOnRoad(road, v, S); out.n++;
      let hole = false; if (road.holes) for (let x = S + 0.5; x <= S + back; x += 0.5) if (road.inHole(x, 0)) { hole = true; break; }
      const clamp = S <= lo + 0.01; if (hole) out.holes++; if (clamp) out.clamp++;
      const at = Math.round(s - sa);
      if (Math.abs(back - RESPAWN_BACK) > 1e-6 && !(hole && back > RESPAWN_BACK) && !(clamp && back < RESPAWN_BACK)) fail(`${at}: back ${back.toFixed(2)}`);
      if (back < -1e-6) fail(`${at}: ahead ${back.toFixed(2)}`);
      const p = road.project(v.x, v.z, S, Q); out.worstT = Math.max(out.worstT, Math.abs(p.t)); if (Math.abs(p.t) > 0.05) fail(`${at}: t ${p.t.toFixed(2)}`);
      const he = Math.abs(Math.atan2(Math.sin(v.h - tr.heading(S)), Math.cos(v.h - tr.heading(S)))) * 180 / Math.PI; out.worstHead = Math.max(out.worstHead, he); if (he > 0.5) fail(`${at}: heading ${he.toFixed(2)}`);
      if (v.speed !== 0 || v.vx !== 0 || v.vz !== 0) fail(`${at}: moving`);
      // the car's plane (v.y at the middle, slopeF along, slopeR across) against the surface under each wheel
      const sh = Math.sin(v.h), ch = Math.cos(v.h); let ww = 0;
      for (let i = 0; i < 4; i++) { const [f, r] = v.wp[i], wy = road.surface(v.x + f * sh - r * ch, v.z + f * ch + r * sh, S, Q); const pl = v.y + f * v.slopeF + r * v.slopeR; ww = Math.max(ww, Math.abs(pl - wy.y)); if (!wy.onRoad || wy.hole) fail(`${at}: wheel ${i} off the road`); }
      out.worstWheel = Math.max(out.worstWheel, ww); if (ww > 0.05) fail(`${at}: wheel gap ${ww.toFixed(3)}`);
      out.maxBank = Math.max(out.maxBank, Math.abs(Math.atan(v.slopeR)) * 180 / Math.PI); out.maxGrade = Math.max(out.maxGrade, Math.abs(v.slopeF) * 100);
      if (Math.abs(v.y - yC(S)) > 0.3) fail(`${at}: level ${(v.y - yC(S)).toFixed(2)}`);
      const nr = road.nearest(v.x, v.y, v.z, 0, {}); if (nr.d > 0.01) fail(`${at}: 3D nearest ${nr.d.toFixed(2)} m off the surface`);
      if (c === 0 && stackedAt(S)) { out.stacked++; const j = nr.i, yN = tr.py[j] + road.lift[j]; if (Math.abs(yN - yC(S)) > 1.5 || Math.abs(fold(nr.s, S) - S) > 2 * road.rw[j] + 10) fail(`${at}: stacked: nearest leg s ${Math.round(nr.s - sa)}, ${(yN - yC(S)).toFixed(1)} m (the other level)`); }   // (on a wide road the nearest is the first segment the car is on, a few meters off)
      // a circuit: U is continuous through the physics' fold (road.wrapS) of the respawn point
      if (L) { const w = road.wrapS(S), c2 = w === S ? c : c + (w < S ? 1 : -1); if (Math.abs(w + L * c2 - (S + L * c)) > 1e-6) fail(`${at}: fold`); }
    }
  }
  // the start/finish line on a circuit: last on course just past it, the respawn 10 m back folds into the lap before and the
  // line counts once more on the way back across it (the physics: cross += 1 at sLine + L + 8, -= 1 below sLine - 8)
  if (L) {
    const R = { lastOnU: road.sLine + 0.5 + L, cross: 1 }, S = respawnS(road, R, v); let s = S, cross = 1, ok = true;
    if (road.wrapS(s) !== s) { cross += road.wrapS(s) < s ? 1 : -1; s = road.wrapS(s); }
    if (cross !== 0) ok = false;
    for (let k = 0; k < 40 / 0.5; k++) { s += 0.5; const w = road.wrapS(s); if (w !== s) { cross += w < s ? 1 : -1; s = w; } }   // 40 m on
    if (cross !== 1) ok = false;
    out.lap = ok ? 'ok' : 'FAIL'; if (!ok) fail('lap fold');
  }
  // trackLastOn: a sudden jump onto another part of the course is held back for a second
  { const R = { cross: 0 }, s0 = (sa + sb) / 2; placeOnRoad(road, v, s0); trackLastOn(road, R, v, null, 1 / 60); const u0 = R.lastOnU;
    placeOnRoad(road, v, s0 + 120); trackLastOn(road, R, v, null, 1 / 60); const held = R.lastOnU === u0; let k = 0; while (R.lastOnU === u0 && k < 120) { trackLastOn(road, R, v, null, 1 / 60); k++; }
    out.jump = held && k > 55 && k < 65 && Math.abs(R.lastOnU - (s0 + 120)) < 1e-6 ? 'ok' : 'FAIL'; if (out.jump !== 'ok') fail(`jump held ${held} k ${k}`); }
  allBad += out.bad; rows.push(out);
  if (V || out.bad) console.log(id, out.ex.join(' | '));
}
console.log('| map | checks | stacked | holes | start clamp | max bank deg | max grade % | worst wheel gap m | lap fold | jump hold | bad |\n|---|---|---|---|---|---|---|---|---|---|---|');
for (const o of rows) console.log(`| ${o.id} | ${o.n} | ${o.stacked} | ${o.holes} | ${o.clamp} | ${o.maxBank.toFixed(1)} | ${o.maxGrade.toFixed(1)} | ${o.worstWheel.toFixed(3)} | ${o.lap} | ${o.jump} | ${o.bad} |`);
console.log(allBad ? `FAIL ${allBad}` : 'ALL OK');
process.exitCode = allBad ? 1 : 0;
