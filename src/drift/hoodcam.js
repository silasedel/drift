// [cam] The hood view, seen from just behind the windshield: a little in front of the driver's eyes, on the driver's side of
// the mirror, a hand's width behind the glass. The top of the hood shows through the glass, the A-pillars and the roof's
// front edge frame the view at its edges, the dashboard stays below the frame.
//
// Measured once per car from the model itself (cached on model.userData.hoodCam; again once the driver is posed), in the
// body's frame (x right, y up from the ground, -z forward; the frame of the manifest's driver points):
//   eye      the posed driver's head (driver.js driverInfo) or, before he is posed, the manifest's hip + a seated eye height;
//            raised toward the headliner (a ray up), within a few cm of his eyes: more road, less dashboard
//   glass    a ray forward finds the windshield (glass only: a wheel or a display in front of the eyes does not count); the
//            camera stands GAP behind it, pulled back if a fan of rays across the view meets something opaque closer than
//            CLEAR (pillar, mirror, roof)
//   lens     aimed between where the dashboard begins (rays down that meet the cabin before the glass) and where the roof's
//            edge begins (rays up), the vertical field of view just past both (56..76 deg); a camera that would see mostly
//            headliner comes down a little
//   open     no roof and no windshield, or the formula car (center seat, no roof): over the helmet, a little ahead of it;
//            a cabin too tight to see out of (less than 44 deg between the roof rail and the dash): on the scuttle, outside
// insideGlass(model, on) thins the car's cabin glass while the camera sits behind it: its tint and outside reflection are
// meant to be seen from outside the car.
import * as THREE from 'three';
import { driverInfo } from './driver.js';

const GAP = 0.12, CLEAR = 0.11, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();

// The car's triangles around the cabin, in the body frame (positions only; the driver's own figure is skipped, he sits
// behind the camera): a flat list [ax, ay, az, bx, ..., cz, glass] per triangle, for a few dozen rays once per car.
function cabinTris(model, lo, hi) {
  const B = model.body || model.root; model.root.updateWorldMatrix(true, true); _inv.copy(B.matrixWorld).invert();
  const out = [];
  model.root.traverse((o) => {
    if (!o.isMesh || !o.visible || o.isSkinnedMesh || o.isInstancedMesh || o.name === 'CarShadowCaster' || !o.geometry || !o.geometry.attributes.position) return;
    for (let p = o; p; p = p.parent) if (p.name === 'driver') return;
    const mats = Array.isArray(o.material) ? o.material : [o.material], glass = /glass|lens/.test(o.userData.role || '') || mats.some((m) => m && m.transparent && m.opacity < 0.9) ? 1 : 0;
    const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; _m.multiplyMatrices(_inv, o.matrixWorld);
    o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(_m);
    if (bb.max.x < lo.x || bb.min.x > hi.x || bb.max.y < lo.y || bb.min.y > hi.y || bb.max.z < lo.z || bb.min.z > hi.z) return;
    for (let i = 0; i + 2 < n; i += 3) {
      const ia = I ? I.getX(i) : i, ib = I ? I.getX(i + 1) : i + 1, ic = I ? I.getX(i + 2) : i + 2;
      _a.fromBufferAttribute(P, ia).applyMatrix4(_m); _b.fromBufferAttribute(P, ib).applyMatrix4(_m); _c.fromBufferAttribute(P, ic).applyMatrix4(_m);
      if (Math.max(_a.x, _b.x, _c.x) < lo.x || Math.min(_a.x, _b.x, _c.x) > hi.x || Math.max(_a.y, _b.y, _c.y) < lo.y || Math.min(_a.y, _b.y, _c.y) > hi.y || Math.max(_a.z, _b.z, _c.z) < lo.z || Math.min(_a.z, _b.z, _c.z) > hi.z) continue;
      out.push(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z, _c.x, _c.y, _c.z, glass);
    }
  });
  return out;
}
// nearest hit along a body-frame ray (Moller-Trumbore, both faces), in meters. glass: false = opaque triangles only, true =
// any, 'only' = glass only. (hitGlass: whether that nearest hit was glass)
let hitGlass = false;
function cast(T, p, d, far, glass) {
  let best = far; hitGlass = false;
  for (let i = 0; i < T.length; i += 10) {
    if (glass === false ? T[i + 9] : glass === 'only' ? !T[i + 9] : false) continue;
    const e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2], e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2];
    const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det, tx = p.x - T[i], ty = p.y - T[i + 1], tz = p.z - T[i + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * inv; if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 1e-4 && t < best) { best = t; hitGlass = !!T[i + 9]; }
  }
  return best < far ? best : Infinity;
}

// the triangles a ray in the plane x = x0 can meet (every ray but the clearance fan runs straight ahead / up / down)
function column(T, x0) {
  const out = [];
  for (let i = 0; i < T.length; i += 10) if (Math.min(T[i], T[i + 3], T[i + 6]) <= x0 + 0.005 && Math.max(T[i], T[i + 3], T[i + 6]) >= x0 - 0.005) for (let k = 0; k < 10; k++) out.push(T[i + k]);
  return out;
}

const byCar = new Map();   // car id -> the last measurement (every instance of a car shares its model)
export function hoodEye(model) {
  const ud = model.userData || (model.userData = {}), e = model.entry || {}, id = model.id || e.id, info = driverInfo(id);
  if (ud.hoodCam && (ud.hoodCam.posed || !info)) return ud.hoodCam;   // (measured again once the driver is posed: his head is the eye)
  { const c = byCar.get(id); if (c && (c.posed || !info)) return (ud.hoodCam = c); }
  const r = measure(model, e, info); if (id) byCar.set(id, r); return (ud.hoodCam = r);
}
function measure(model, e, info) {
  const ud = {};
  const t0 = performance.now(), hip = (e.driver && e.driver.hip) || [-0.37, 0.36, 0.15];
  const est = [hip[0], hip[1] + 0.66, hip[2] + 0.12], ph = info && info.head ? info.head.c : null;   // (a posed head sunk far below a seated eye height is not used: Mark II, 930, AMG GT3)
  const head = ph && ph[1] > hip[1] + 0.55 ? ph : est;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), list = cabinTris(model, V(-1.2, hip[1] - 0.1, head[2] - 2.0), V(1.2, head[1] + 1.2, head[2] + 0.8));
  const x = hip[0] * 0.62;                                          // the driver's side of the mirror, a little inboard of his eyes
  const colA = column(list, x), colB = column(list, x * 0.4);
  const eye = head[1] + 0.02; let y = eye, z = head[2] - 0.08;     // eye level, the front of the face
  // as high as the headliner allows (a higher eye sees more of the road and less of the dash), within a few cm of the eyes
  const roof = cast(colA, V(x, eye - 0.25, z), V(0, 1, 0), 1.5, true);
  y = roof < Infinity ? Math.min(eye + 0.08, Math.max(eye - 0.12, eye - 0.25 + roof - 0.09)) : eye + 0.04;
  // the windshield itself (not the wheel or a display in front of the eyes); a low roof can leave the raised eye level with
  // the header rail above the glass: then a little lower
  const fwd = V(0, -Math.sin(0.06), -Math.cos(0.06)); let glass = Infinity;
  for (let k = 0; k < 7 && !(glass < 2.2); k++) { glass = cast(colA, V(x, y, z), fwd, 2.2, 'only'); if (!(glass < 2.2) && k < 6) y -= 0.03; }
  if (!(glass < 2.2)) y += 0.18;                                    // (none found: back to the first height)
  const open = roof === Infinity && (!(glass < 2.2) || Math.abs(hip[0]) < 0.1);   // no roof and no windshield, or the formula car (center seat)
  if (!open) z -= glass < 2.2 ? Math.max(0, glass - GAP) : 0.25;   // (a closed car whose windshield is not drawn as glass: a little ahead of the eyes)
  else {                                                            // open cockpit (the formula car): over the helmet, a little ahead of it (over the halo)
    const hc = info && info.helmet ? info.helmet.c : head, top = info && info.helmet ? info.helmet.top : head[1] + 0.15;
    return (ud.hoodCam = { p: V(hc[0] * 0.5, top + 0.1, hc[2] - 0.28), open: true, near: 0.1, fov: 68, posed: !!info, ms: +(performance.now() - t0).toFixed(1) });
  }
  // nothing opaque right in front of the lens: step back (and a touch down) until a fan of rays across the view clears CLEAR
  const close = [];   // (only triangles near the lens matter for this)
  for (let i = 0; i < list.length; i += 10) {
    const cx = (list[i] + list[i + 3] + list[i + 6]) / 3, cy = (list[i + 1] + list[i + 4] + list[i + 7]) / 3, cz = (list[i + 2] + list[i + 5] + list[i + 8]) / 3;
    const r = Math.max(Math.abs(list[i] - list[i + 3]), Math.abs(list[i + 1] - list[i + 4]), Math.abs(list[i + 2] - list[i + 5]), Math.abs(list[i] - list[i + 6]), Math.abs(list[i + 1] - list[i + 7]), Math.abs(list[i + 2] - list[i + 8]));
    if (Math.abs(cx - x) < 0.5 + r && Math.abs(cy - y) < 0.5 + r && Math.abs(cz - z) < 0.7 + r) for (let k = 0; k < 10; k++) close.push(list[i + k]);
  }
  for (let k = 0; k < 8; k++) {
    let near = Infinity;
    for (const ay of [-0.5, -0.25, 0, 0.25, 0.5]) for (const ax of [-0.9, -0.5, 0, 0.5, 0.9]) {
      const d = V(Math.sin(ax), Math.sin(ay), -Math.cos(ax) * Math.cos(ay)).normalize();
      near = Math.min(near, cast(close, V(x, y, z), d, CLEAR, false));
    }
    if (!(near < CLEAR)) break;
    z += 0.04; y -= 0.01;
  }
  // the lens: the frame's lower edge just past where the dashboard begins (the first ray down that meets the cabin before the
  // glass), so the hood shows through the windshield over a thin dark strip of cowl, not a wall of dashboard; its upper edge
  // just into the roof's front rail (the first ray up that meets anything opaque within a metre)
  const down = (a) => { const r = a * Math.PI / 180, d = V(0, -Math.sin(r), -Math.cos(r)); for (const [C, cx] of [[colA, x], [colB, x * 0.4]]) { const h = cast(C, V(cx, y, z), d, 1.6, true); if (h < 1.6 && !hitGlass) return true; } return false; };
  const up = (a) => { const r = a * Math.PI / 180, d = V(0, Math.sin(r), -Math.cos(r)); for (const [C, cx] of [[colA, x], [colB, x * 0.4]]) if (cast(C, V(cx, y, z), d, 1.0, false) < 1.0) return true; return false; };   // (the roof's edge past the glass counts too)
  const scan = () => { let dash = 48, top = 39; for (let a = 6; a <= 48; a += 3) if (down(a)) { dash = a; break; } for (let a = 0; a <= 39; a += 3) if (up(a)) { top = a; break; } return [dash, top]; };
  // the height with the widest clear view between the two (from here down to 20 cm lower; the higher one when level, and no
  // search when the first is clear enough): under a roof that slopes down to the windshield the raised eye can end up level
  // with the header
  const lens = (dash, top) => { const p = Math.max(-3, Math.min(3, (top + 4 - dash) / 2)); return [p, 2 * Math.min(dash + 1 + p, top + 5 - p)]; };
  let best = null; const y0 = y;
  for (let k = 0; k <= 5 && !(best && best.open >= 62); k++) { y = y0 - 0.04 * k; const [dash, top] = scan(), [p, open] = lens(dash, top); if (!best || open > best.open + 2) best = { y, dash, top, p, open }; }
  y = best.y; const { dash, top } = best, pitch = best.p, fov = Math.max(56, Math.min(76, best.open));   // aimed between the two (at most 3 deg up or down from the usual 2 deg below level), the lens just past both
  // a cabin too tight to see out of between the roof rail and the dash (race cars with a cage, the prototypes, a dark sun
  // band across the glass): the camera goes outside, on the scuttle just ahead of the windshield (the old hood view)
  if (best.open < 44) { const D = model.dims || e.dims || {}; return (ud.hoodCam = { p: V(0, (D.height || 1.3) * 0.94, -(D.wheelbase || 2.6) * 0.26), open: true, scuttle: true, near: 0.12, fov: 74, dash, top, posed: !!info, ms: +(performance.now() - t0).toFixed(1) }); }
  return (ud.hoodCam = { p: V(x, y, z), open, near: 0.08, fov, pitch: pitch * Math.PI / 180, dash, top, glassD: +glass.toFixed(3), posed: !!info, ms: +(performance.now() - t0).toFixed(1) });
}

// world position of a body-frame point for the car's current pose (model.root and body as syncCar left them)
export function bodyToWorld(model, p, out) {
  const R = model.root, B = model.body;
  out.copy(p); if (B && B !== R) { out.applyQuaternion(B.quaternion).add(B.position); }
  return out.applyQuaternion(R.quaternion).add(R.position);
}

// thin the cabin glass while the camera sits behind it (on) / put it back (off)
export function insideGlass(model, on) {
  const ud = model.userData || (model.userData = {}); if (!!ud.glassIn === !!on) return; ud.glassIn = !!on;
  model.root.traverse((o) => {
    if (!o.isMesh || o.userData.role !== 'glass') return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      if (on) { if (m.userData.hoodO == null) { m.userData.hoodO = m.opacity; m.userData.hoodE = m.envMapIntensity; } m.opacity = m.userData.hoodO * 0.18; m.envMapIntensity = (m.userData.hoodE ?? 1) * 0.12; }
      else if (m.userData.hoodO != null) { m.opacity = m.userData.hoodO; m.envMapIntensity = m.userData.hoodE; }
    }
  });
}
