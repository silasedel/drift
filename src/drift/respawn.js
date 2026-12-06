// [respawn] Where the car goes back on the course after leaving it (game.js respawnToTrack / resetCar), every map alike:
// RESPAWN_BACK (10 m) before the last point the car was legitimately on the course, on the center line, facing along the
// road, the wheels on its surface, stopped. Pure functions of the Road and the run state (no DOM, no three.js scene), so the
// Node rig (dev/respawn/node.mjs) checks the same code over every map.
//
// The last on-course point is kept as a lap-unrolled distance U = s + lapLength x R.cross (the laps the physics has folded
// past the start/finish line), so it stays right across the line and across THE RING's one-period shift there.
import { clamp } from '../core/noise.js';

export const RESPAWN_BACK = 10;   // meters before the last point on the course

// One frame: record the last on-course point (R.lastOnU). On the course = the car's middle over tarmac or a curb (not a hole),
// within 1 m of that surface's height at the car's own s (the physics' local lookup round v.hintS: on a stacked section the
// level the car is on, never the one above or below it), not falling, sinking, high in the air or counting off. A jump of
// more than 30 m in U (a fall onto another leg, a cut across a hairpin) is taken only after a second on the road there.
// air: the vertical model's state (game._air) or null. Q: a scratch object.
export function trackLastOn(road, R, v, air, dt, Q = {}) {
  road.surface(v.x, v.z, v.hintS, Q);
  const high = !!(air && air.live && air.on && air.y > Q.y + 0.5);   // (against the road under the middle: wheels already over an edge drop groundY)
  if (!Q.onRoad || Q.hole || Math.abs((v.y ?? Q.y) - Q.y) > 1.0 || R.fall || R.sink != null || R.offT > 0 || high || !Number.isFinite(v.x + v.z + v.hintS)) { R.onJump = null; return false; }
  const U = v.hintS + (road.loop ? road.lapLength * (R.cross || 0) : 0);
  if (R.lastOnU == null || Math.abs(U - R.lastOnU) < 30) { R.lastOnU = U; R.onJump = null; return true; }
  const J = R.onJump; if (!J || Math.abs(U - J.u) > 60) { R.onJump = { u: U, t: 0 }; return false; }
  J.t += dt; J.u = U; if (J.t > 1) { R.lastOnU = U; R.onJump = null; return true; }
  return false;
}

// The course distance to respawn at, in the frame of the lap the car is in now. Any part of the course works the same:
// corners, bridges, tunnels, grades, banking; on a stacked section the course distance itself picks the level (never a
// nearest-point search in plan). A break in the road there (a hole, the chasm between two lanes) or a solid standing on the
// road (`solids`: level.solids, e.g. the obstacles on a practice lot) moves it back until the car's footprint is clear.
// Never ahead of where the car left the road, so no lap, score or time is gained; back over the start/finish line the
// physics folds it into the lap before (R.cross - 1) and the line counts again when the car next crosses it. `s` (where a
// caller saw the car go off) is used only when no on-course point is known; without either, the nearest point of the
// whole course (3D), folded into the car's lap.
export function respawnS(road, R, v, s, solids = null) {
  const L = road.loop ? road.lapLength : 0, ds = road.ds;
  let base;
  if (R && R.lastOnU != null) base = R.lastOnU - L * (R.cross || 0);
  else if (s != null) base = s;
  else { const nr = road.nearest(v.x, v.y ?? 0, v.z, 0, {}); base = L ? nr.s + L * Math.round((v.hintS - nr.s) / L) : nr.s; }
  let S = base - RESPAWN_BACK;
  const gap = (x) => road.holes && (road.inHole(x - 3, 0) || road.inHole(x, 0) || road.inHole(x + 4, 0));   // the whole car clear of it, nose and tail
  for (let k = 0; k < 400 && (gap(S) || solidAt(solids, road, S)); k++) S -= ds;
  const lo = Math.min(base, L ? 2 * ds : road.sStart - (road.opts.backRoom ?? 0) + 4), hi = L ? (road.n - 3) * ds : road.sFinish + 2;   // never ahead of `base`
  return clamp(S, lo, Math.max(lo, hi));
}

// Is a standing solid (level.solids: a box hx x hz turned by yaw, or a circle r; y0..y1 when it has a height range) in the
// footprint of a car on the center line at S (5.2 x 2.4 m, sampled)?
export function solidAt(solids, road, S) {
  if (!solids || !solids.length) return false;
  const p = road.pose(S, 0, {}), sh = Math.sin(p.h), ch = Math.cos(p.h), tr = road.track, y = tr.y(S) + (road.lift[Math.max(0, Math.min(road.n - 1, Math.round(S / road.ds)))] || 0);
  for (const o of solids) {
    if (o.down || Math.abs(o.x - p.x) > 30 || Math.abs(o.z - p.z) > 30) continue;
    if (o.y1 !== undefined && (y > o.y1 || y + 1.4 < o.y0)) continue;
    const co = Math.cos(o.yaw || 0), so = Math.sin(o.yaw || 0);
    for (let a = -2.6; a <= 2.61; a += 1.3) for (let c = -1.2; c <= 1.21; c += 0.6) {
      const dx = p.x + a * sh - c * ch - o.x, dz = p.z + a * ch + c * sh - o.z;
      if (o.r !== undefined ? dx * dx + dz * dz < o.r * o.r : Math.abs(dx * co - dz * so) < o.hx && Math.abs(dx * so + dz * co) < o.hz) return true;
    }
  }
  return false;
}

// The car on the center line at S: facing along the road, the four wheels on its surface (grade, bank and camber from their
// heights, the way the physics step reads them), stopped. Returns S.
export function placeOnRoad(road, v, S) {
  const p = road.pose(S, 0, {}), Q = {}, w = v.wp, y = [0, 0, 0, 0];
  v.reset(p.x, p.z, p.h, 0); v.hintS = S; v.s = S; v.t = 0;
  const sh = Math.sin(p.h), ch = Math.cos(p.h);
  for (let i = 0; i < 4; i++) y[i] = road.surface(p.x + w[i][0] * sh - w[i][1] * ch, p.z + w[i][0] * ch + w[i][1] * sh, S, Q).y;
  const sF = ((y[0] + y[1]) - (y[2] + y[3])) / 2 / v.S.wheelbase, sR = ((y[1] + y[3]) - (y[0] + y[2])) / 2 / v.S.track;
  const nx = -(sF * sh + sR * -ch), nz = -(sF * ch + sR * sh), nl = 1 / Math.hypot(nx, 1, nz);
  v.slopeF = sF; v.slopeR = sR; v.groundY = (y[0] + y[1] + y[2] + y[3]) / 4; v.y = v.groundY; v.normal = [nx * nl, nl, nz * nl];
  return S;
}
