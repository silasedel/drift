// [lava2] Volcano Island's chasm: going over the broken edge. Once the car's centre of mass is past the drawn edge
// (road.inHole with the hole's own edge(s, side), island_chasm.js) nothing under it holds it up any more and it tips
// over the lip as a rigid body pivoting on it, instead of dropping flat:
//  - PIVOT: the body turns about the edge line (axis = the edge's tangent) under the torque of its own weight,
//    alpha = g (r cos(th) + h sin(th)) / (k^2 + r^2 + h^2), with r how far the centre of mass is past the edge along the
//    body's underside, h its height over the lip and k the body's radius of gyration about that axis (a box of the car's
//    footprint across the edge and ~1.3 m tall). Meanwhile the car carries on over the edge at the speed it came with
//    (scraping on the lip, and sliding down the tilting underside under gravity): the slower it goes over, the longer it
//    pivots and the steeper it goes in; a fast car is off the lip before it has turned much and flies in flatter. Nose
//    first it pitches, sideways it rolls, at an angle both (the axis is the edge, whatever the car's heading).
//  - FREE: once the trailing corner of the body is past the lip (r > reach) it falls ballistic, still turning at the
//    rate it left with; the far wall stops it if it gets there.
//  - MELT: the lowest point of the tilted body meets the lava: a splash and a flash, and it sinks slowly, its turning
//    damped by the melt; watchOffTrack's sink fades and puts the car back before the split (R.sink, R.sinkS).
// A car whose centre comes back onto the lane while it is still level (it was only just over, moving out) drives on.
// Called from game.js: startTip (airStep), stepTip (the physics step), syncTip (syncCar).
import * as THREE from 'three';

const G = 9.81, MU = 0.2;   // the underside scraping on the lip (the wheels still on the lane roll)
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _ax = new THREE.Vector3();
const _p = {}, _p2 = {}, _S = {};
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// the edge frame at (s, t): unit vector into the hole (nx, nz, horizontal), the centre's distance past the edge (r0 > 0: over the hole)
function edgeFrame(road, H, s, t) {
  const sd = t < 0 ? -1 : 1, w = road.track.wrap(s);
  const dh = (H.half(w + 1) - H.half(w - 1)) / 2;   // the smooth lens's slope (the jagged edge's direction is the lens's)
  road.pose(s - 0.5, t, _p); road.pose(s + 0.5, t, _p2);
  let ex = _p2.x - _p.x, ez = _p2.z - _p.z; const el = Math.hypot(ex, ez) || 1; ex /= el; ez /= el;
  const hd = road.track.heading(s), tx = -Math.cos(hd), tz = Math.sin(hd);   // +t
  let ox = -dh * ex + sd * tx, oz = -dh * ez + sd * tz; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;   // outward: toward the lane
  const ed = H.edge ? H.edge(w, sd) : H.half(w);
  return { nx: -ox, nz: -oz, r0: (ed - sd * t) / Math.sqrt(1 + dh * dh) };
}

// how far the body reaches back across the edge (from its centre, along -n) and its extent across it
function footprint(v, nx, nz) {
  const O = v.ol, sh = Math.sin(v.h), ch = Math.cos(v.h); let lo = 1e9, hi = -1e9;
  for (const a of [O.front, O.rear]) for (const b of [-O.hw, O.hw]) { const d = (a * sh - b * ch) * nx + (a * ch + b * sh) * nz; lo = Math.min(lo, d); hi = Math.max(hi, d); }
  return { reach: -lo, ext: hi - lo };
}

export function startTip(game, H, A) {
  const v = game.veh, road = game.level.road, R = game.run; if (!R || R.tip) return;
  const F = edgeFrame(road, H, v.hintS, v.t || 0), h = v.S.cgH ?? 0.5;
  road.surface(v.x - F.nx * (F.r0 + 0.08), v.z - F.nz * (F.r0 + 0.08), v.hintS, _S);   // the lane just behind the lip
  const ly = _S.hole ? (v.groundY ?? v.y ?? 0) : _S.y;
  const vn = v.vx * F.nx + v.vz * F.nz, air = !!(A && A.on && A.y > ly + 0.05);
  R.tip = { H, nx: F.nx, nz: F.nz, px: v.x - F.nx * F.r0, pz: v.z - F.nz * F.r0, py: ly, r: Math.max(0, F.r0), vn, vtx: v.vx - vn * F.nx, vtz: v.vz - vn * F.nz,
    th: 0, w: 0, h, free: air, melt: -1, t: 0, lost: false,
    c: new THREE.Vector3(v.x, (air ? A.y : ly) + h, v.z), vel: new THREE.Vector3(v.vx, air ? A.vy : 0, v.vz), q: new THREE.Quaternion(), top: road.track.y(v.hintS) - (H.lavaDepth || 5) };
  if (game._air) game._air.live = false;
  const sp = Math.hypot(v.vx, v.vz);
  game.audio && game.audio.play && game.audio.play('scrape', { intensity: clamp(0.2 + sp * 0.03, 0.2, 0.6), pos: { x: v.x, y: ly, z: v.z } });
  game.shake = Math.max(game.shake || 0, 0.15);
}

function lose(game, T) { const R = game.run; if (T.lost) return; T.lost = true; if (game.scoring && !R.free) game.scoring.lose(T.H.lose || 'LAVA'); }

// one physics step (dt = the fixed step)
export function stepTip(game, dt) {
  const v = game.veh, R = game.run, T = R.tip, road = game.level.road, h = T.h; T.t += dt;
  v.throttle = 0; v.brake = 0; v.rpm = v.S.idle;
  const { nx, nz } = T, fp = footprint(v, nx, nz), k2 = (fp.ext * fp.ext + 1.3 * 1.3) / 12 * 0.9;
  if (T.melt < 0 && !T.free) {   // PIVOT on the lip
    const c = Math.cos(T.th), s = Math.sin(T.th);
    T.w += G * (T.r * c + h * s) / (k2 + T.r * T.r + h * h) * dt;
    const slide = G * s - MU * G * c * Math.sign(T.vn || 1);   // gravity down the tilted underside, the lip's friction against it
    T.vn = Math.abs(T.vn) < 0.05 && G * s < MU * G * c ? 0 : T.vn + slide * dt;
    T.r += T.vn * dt; T.th += T.w * dt;
    const kt = Math.exp(-0.4 * dt); T.vtx *= kt; T.vtz *= kt; T.px += T.vtx * dt; T.pz += T.vtz * dt;
    v.h += v.r * dt; v.r *= Math.exp(-1.5 * dt);
    if (T.th <= 0 && T.r < 0) {   // only just over and moving back out, still level: back on its wheels on the lane
      T.th = 0; v.x = T.px + nx * T.r; v.z = T.pz + nz * T.r; v.vx = T.vtx + T.vn * nx; v.vz = T.vtz + T.vn * nz; v.y = T.py; R.tip = null; return;
    }
    if (T.th < 0) { T.th = 0; T.w = Math.max(0, T.w); }
    const c2 = Math.cos(T.th), s2 = Math.sin(T.th), ox = T.r * c2 + h * s2, oy = h * c2 - T.r * s2;
    const cx = T.px + nx * ox, cy = T.py + oy, cz = T.pz + nz * ox;
    T.vel.set((cx - T.c.x) / dt, (cy - T.c.y) / dt, (cz - T.c.z) / dt); T.c.set(cx, cy, cz);
    if (T.r > fp.reach || T.th > 1.4) { T.free = true; lose(game, T); game.audio && game.audio.play && game.audio.play('scrape', { intensity: 0.35, pos: { x: cx, y: T.py, z: cz } }); }   // the trailing corner leaves the lip
  } else if (T.melt < 0) {   // FREE fall
    T.vel.y -= G * dt; T.c.addScaledVector(T.vel, dt); T.th += T.w * dt; T.w *= Math.exp(-0.05 * dt); v.h += v.r * dt;
    road.project(T.c.x, T.c.z, v.hintS, _S);
    if (!road.inHole(_S.s, _S.t) && T.c.y < T.py) {   // the far wall: it stops the body, which drops on down it
      const vh = Math.hypot(T.vel.x, T.vel.z); T.c.x -= T.vel.x * dt; T.c.z -= T.vel.z * dt; T.vel.x *= -0.1; T.vel.z *= -0.1; v.r *= 0.3;
      if (vh > 2) { game.shake = Math.max(game.shake || 0, clamp(vh / 20, 0.3, 0.8)); game.audio && game.audio.play && game.audio.play('crash', { intensity: clamp(vh / 25, 0.3, 0.9), pos: { x: T.c.x, y: T.c.y, z: T.c.z } }); }
    }
    const low = T.c.y - (0.5 * fp.ext * Math.abs(Math.sin(T.th)) + 0.55 * Math.abs(Math.cos(T.th)));   // the lowest point of the tilted body
    if (low <= T.top) {   // into the MELT
      T.melt = 0; lose(game, T);
      game.level._chasmFx && game.level._chasmFx.splash(T.c.x, T.top, T.c.z);
      game.audio && game.audio.play && game.audio.play('crash', { intensity: clamp(0.4 + -T.vel.y / 15, 0.4, 0.9), pos: { x: T.c.x, y: T.top, z: T.c.z } });
      game.shake = Math.max(game.shake || 0, 0.45);
      R.sink = 0; R.sinkS = T.H.back; R.sinkY = T.top; R.offT = 0;
      T.vel.multiplyScalar(0.3);
    }
  } else {   // sinking in the MELT: viscous, slow
    T.melt += dt; const k = Math.exp(-3 * dt); T.vel.x *= k; T.vel.z *= k; T.vel.y += (-0.45 - T.vel.y) * (1 - Math.exp(-4 * dt));
    T.c.addScaledVector(T.vel, dt); T.w *= Math.exp(-4 * dt); T.th += T.w * dt; v.r *= k; v.h += v.r * dt;
  }
  T.th = Math.min(T.th, 2.0);
  // attitude: the heading's yaw, then the tip about the edge (axis = up x n: turning +th takes the body's top toward n)
  _e.set(0, v.h + Math.PI, 0, 'YXZ'); _q.setFromEuler(_e); _qa.setFromAxisAngle(_ax.set(nz, 0, -nx), T.th); T.q.copy(_qa).multiply(_q);
  const c = Math.cos(T.th), s = Math.sin(T.th);
  v.x = T.c.x; v.z = T.c.z; v.y = T.c.y - h * c; v.vx = T.vel.x; v.vz = T.vel.z; v.speed = Math.hypot(T.vel.x, T.vel.z);
  v.slopeF = 0; v.slopeR = 0; T.rx = T.c.x - nx * h * s; T.rz = T.c.z - nz * h * s;   // the body's origin: under its centre of mass, along its own up
}

// the drawn car follows the body
export function syncTip(game) {
  const T = game.run && game.run.tip, M = game.model; if (!T || !M) return;
  M.root.quaternion.copy(T.q); M.root.position.set(T.rx ?? T.c.x, T.c.y - T.h * Math.cos(T.th), T.rz ?? T.c.z);
  if (M.body) M.body.rotation.set(0, 0, 0);
}

// [lava2] the camera while it goes in: it lets go of the car's height (the chase camera followed it down under the lane)
// and eases to a point up on the lane behind the lip, on its own side of the car, looking down at the body as it tips and falls
const _cv = new THREE.Vector3();
export function tipCamera(game, dt) {
  const T = game.run && game.run.tip, cam = game.camera; if (!T) return false;
  if (!T.cam) { let dx = cam.position.x - T.c.x, dz = cam.position.z - T.c.z; const l = Math.hypot(dx, dz) || 1; T.cam = { dx: dx / l, dz: dz / l, p: cam.position.clone() }; }
  const C = T.cam, nx = T.nx, nz = T.nz, back = C.dx * -nx + C.dz * -nz;   // the camera's side: pushed back over the lane (never out over the hole)
  const dx = C.dx + Math.max(0, 0.6 - back) * -nx, dz = C.dz + Math.max(0, 0.6 - back) * -nz, l = Math.hypot(dx, dz) || 1;
  const ex = T.px + dx / l * 5.5, ez = T.pz + dz / l * 5.5;
  _cv.set(ex, T.py + 5.2, ez); C.p.lerp(_cv, 1 - Math.exp(-dt * 2.5));
  cam.position.copy(C.p); cam.up.set(0, 1, 0); cam.lookAt(T.c.x, Math.max(T.c.y, T.top + 0.5), T.c.z); cam.updateMatrixWorld();
  return true;
}
