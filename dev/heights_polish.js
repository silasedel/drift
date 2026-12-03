// Glacier Pass polish helper [gp]: free-camera stills of steep faces, trees, billboards and the road drift.
//   const H = await import('/dev/heights_polish.js'); await H.init();
//   H.faces()                    -> steep terrain patches seen from the road [{ s, x, z, y, ny, d }]
//   H.boards()                   -> billboards [{ x, y, z, ry, s }]
//   await H.cam(name, [x,y,z], [tx,ty,tz], fov)  -> dev/shots/<name>.jpg
//   await H.chase(name, f)       -> chase camera at fraction f of the course
//   await H.set(tag)             -> the fixed comparison set heights_polish_<tag>_<i>.jpg
import { ready, shot } from '/dev/cine_shots.js';
import * as THREE from 'three';
let W = null;
export async function init(tier = 'high') {
  W = await ready(); const g = window.__game, R = g.renderer;
  if (R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); }
  R.drs.on = false; R.pipe.setScale(1); W.play(); return g.state;
}
const _n = new THREE.Vector3();
export function faces(step = 14, maxD = 520, ny = 0.42) {
  const g = window.__game, L = g.level, tr = L.track, T = L.terrain, r = L.road, out = [];
  for (let s = r.sStart; s < r.sFinish; s += 40) {
    const h = tr.heading(s);
    for (let t = -maxD; t <= maxD; t += step) {
      const x = tr.x(s) - Math.cos(h) * t, z = tr.z(s) + Math.sin(h) * t;
      T.normal(x, z, _n, 6); if (_n.y > ny) continue;
      out.push({ s: Math.round(s - r.sStart), t, x: Math.round(x), z: Math.round(z), y: Math.round(T.height(x, z)), ny: +_n.y.toFixed(2) });
    }
  }
  return out;
}
export function boards() {
  const g = window.__game, out = [];
  g.level.root.traverse((o) => { if (o.userData && o.userData.billboard) out.push({ x: o.position.x, y: o.position.y, z: o.position.z, ry: o.rotation.y, s: o.userData.s }); });
  return out;
}
export async function cam(name, p, t, fov = 55) {
  const g = window.__game, L = g.level, r = L.road;
  if (!t) { let bs0 = r.sStart, bd0 = 1e18; for (let s = r.sStart; s < r.sFinish; s += 2) { const d = (L.track.x(s) - p[0]) ** 2 + (L.track.z(s) - p[2]) ** 2; if (d < bd0) { bd0 = d; bs0 = s; } } t = [L.track.x(bs0 + 40), L.track.y(bs0 + 40) + 0.3, L.track.z(bs0 + 40)]; }
  // the nearest course point keeps the streaming windows (scatter chunks, terrain) round the camera
  let bs = r.sStart, bd = 1e18; for (let s = r.sStart; s < r.sFinish; s += 4) { const dx = L.track.x(s) - p[0], dz = L.track.z(s) - p[2], d = dx * dx + dz * dz; if (d < bd) { bd = d; bs = s; } }
  const pp = r.pose(Math.max(r.sStart, bs - 30), 3, {}); g.veh.reset(pp.x, pp.z, pp.h, 0);   // the car parked out of the frame g.veh.hintS = pp.s; W.step(2);
  L.focusS = bs; g.camera.position.set(...p); g.camera.up.set(0, 1, 0); g.camera.lookAt(...t); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  for (let i = 0; i < 6; i++) { L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(bs, true); if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera); g.renderer.render(0.016, g.time); }
  return shot(name);
}
export async function chase(name, f, t = 0) { const g = window.__game, len = g.level.road.sFinish - g.level.road.sStart; W.at(len * f, t); W.step(40); return shot(name); }
// road-relative camera: at course metre s, t right, up m; looking at course metre s2, t2, up2
export async function look(name, s, t, up, s2, t2, up2, fov = 55) {
  const g = window.__game, r = g.level.road, tr = g.level.track, a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {});
  return cam(name, [a.x, tr.y(r.sStart + s) + up, a.z], [b.x, tr.y(r.sStart + s2) + up2, b.z], fov);
}
// the fixed comparison set (same frames before and after)
const roadCam = (name, sF, tgt, up = 2.2, fov = 60, t = 0) => { const g = window.__game, r = g.level.road, tr = g.level.track, s = r.sStart + sF, p = r.pose(s, t, {}); return cam(name, [p.x, tr.y(s) + up, p.z], tgt, fov); };
// a billboard seen by the approaching driver: from `back` metres before the course point nearest to it
const boardCam = (name, i, back = 70, up = 1.4) => {
  const g = window.__game, L = g.level, r = L.road, tr = L.track, b = boards()[i] || legacyBoards()[i]; if (!b) return 'none';
  let bs = r.sStart, bd = 1e18; for (let s = r.sStart; s < r.sFinish; s += 2) { const d = (tr.x(s) - b.x) ** 2 + (tr.z(s) - b.z) ** 2; if (d < bd) { bd = d; bs = s; } }
  const s = bs - back, p = r.pose(s, 0, {}); return cam(name, [p.x, tr.y(s) + up, p.z], [b.x, b.y + 5, b.z], 50);
};
export function legacyBoards() { const out = []; window.__game.level.root.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'Face') { const v = new THREE.Vector3(); o.getWorldPosition(v); if (!out.some((q) => Math.hypot(q.x - v.x, q.z - v.z) < 5)) out.push({ x: v.x, y: v.y - 5, z: v.z }); } }); return out; }
export const SET = [
  ['chase18', (n) => chase(n, 0.18)],
  ['chase40', (n) => chase(n, 0.40)],
  ['chase62', (n) => chase(n, 0.62)],
  ['chase91', (n) => chase(n, 0.91)],
  ['treesnear', (n) => roadCam(n, 700, [-165.8, 432, 434.8], 1.6, 60)],
  ['treesnear2', (n) => roadCam(n, 2300, [-598.1, 314, 603.3], 1.6, 60)],
  ['treesfar', (n) => roadCam(n, 300, [-60, 470, 600], 2.2, 40)],
  ['face1880', (n) => roadCam(n, 1880, [-388, 418, 508])],
  ['face1200', (n) => roadCam(n, 1200, [-380, 432, 369])],
  ['face1960', (n) => roadCam(n, 1960, [-345, 439, 678])],
  ['face1440', (n) => roadCam(n, 1440, [-526, 523, -37])],
  ['face0', (n) => roadCam(n, 0, [-150, 595, 167])],
  ['board0', (n) => boardCam(n, 0)],
  ['board1', (n) => boardCam(n, 1)],
  ['board2', (n) => boardCam(n, 2)],
  ['drift', (n) => roadCam(n, 2560, null, 1.3, 55)],
];
export async function set(tag, only = null) {
  const out = [];
  for (const [k, fn] of SET) { if (only && !only.includes(k)) continue; out.push(await fn(`heights_polish_${tag}_${k}`)); }
  return out;
}
