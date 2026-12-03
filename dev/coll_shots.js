// Collision / roadside pass helper [coll]: free-camera stills and probes. Saves dev/shots/coll_<name>.jpg.
//   const C = await import('/dev/coll_shots.js'); await C.ready();
//   await C.cam('name', s, t, up, yawDeg, pitchDeg, fov)    // s m from the start, t m right of centre
//   await C.chase('name', s, t)                             // car parked at s, chase camera
//   C.near(re, s0, s1)                                      // props/solids near the road
import { ready as cineReady, shot } from '/dev/cine_shots.js';
import { cam as sakCam } from '/dev/sakura_polish.js';
export async function ready(tier = 'high') { const W = await cineReady(), g = window.__game, R = g.renderer; if (R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); } R.drs.on = false; R.pipe.setScale(1); W.play(); return g.mapId; }
export const cam = (name, s, t, up, yaw, pitch, fov, settle) => sakCam('coll_' + name, s, t, up, yaw, pitch, fov, settle);
export async function chase(name, s, t = 0, steps = 40) { const W = (await import('/dev/wave.js')).W; W.at(s, t); W.step(steps); return shot('coll_' + name); }
export const snap = (name) => shot('coll_' + name);
// meshes named like re (InstancedMesh: instance count), for audits
export function meshes(re = /./) { const out = {}; window.__game.level.root.traverse((o) => { const n = o.name || (o.parent && o.parent.name) || ''; if (!re.test(n)) return; out[n] = (out[n] || 0) + (o.isInstancedMesh ? o.count : 1); }); return out; }
// drive helper: straight at a point (s, t) from `back` m before it at speed m/s for secs
export async function ram(s, t, back = 20, speed = 15, secs = 2, cb) {
  const W = (await import('/dev/wave.js')).W, g = window.__game, r = g.level.road, a = r.pose(r.sStart + s - back, t, {}), b = r.pose(r.sStart + s, t, {});
  g.veh.reset(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), speed); g.veh.hintS = a.s; g.cam.init = false;
  const log = []; W.drive(secs, (i, v) => { if (i % 6 === 0) log.push([+(v.speed * 3.6).toFixed(0), +v.x.toFixed(1), +v.z.toFixed(1), +(v.y || 0).toFixed(2)]); if (cb) cb(i, v); return { throttle: 0.4 }; });
  return log;
}
// free camera from world point a toward world point b (THREE-like {x,y,z}), fov
export async function look(name, a, b, fov = 40, settle = 6) {
  const g = window.__game, L = g.level, C = g.camera, pr = L.track.project(a.x, a.z, -1, {});
  L.focusS = pr.s; C.position.set(a.x, a.y, a.z); C.up.set(0, 1, 0); C.lookAt(b.x, b.y, b.z); C.fov = fov; C.updateProjectionMatrix(); C.updateMatrixWorld(true);
  for (let i = 0; i < settle; i++) { L.update(0.016, g.time, C, C.position.clone()); L.scatter && L.scatter.update(pr.s, true); g.reflect && g.reflect.update && g.reflect.update(0.016, C); g.renderer.render(0.016, g.time); }
  return shot('coll_' + name);
}
// world position of each instance of a kit:<name> group (first part, near band or plain)
export function instances(name) { const g = window.__game, out = []; g.level.root.traverse((o) => { if (o.name === 'kit:' + name && !out.length) { const im = o.children[0]; if (!im) return; const m = new (im.matrixWorld.constructor)(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); out.push({ x: m.elements[12], y: m.elements[13], z: m.elements[14], yaw: Math.atan2(m.elements[8], m.elements[10]) }); } } }); return out; }
// drive into the k-th thin post solid (signs, boards) at `kmh` and photograph it after; returns the speed log (km/h every 0.1 s)
export async function postTest(tag, k = 0, kmh = 60, pick = (o) => o.r !== undefined && o.r <= 0.12) {
  const g = window.__game, L = g.level, r = L.road, tr = L.track, W = (await import('/dev/wave.js')).W; W.play();
  const list = L.solids.filter(pick).map((o) => ({ o, pr: tr.project(o.x, o.z, -1, {}) })).filter((q) => q.pr.s > r.sStart + 120 && q.pr.s < r.sFinish - 60).sort((a, b) => a.pr.s - b.pr.s);
  const q = list[Math.min(k, list.length - 1)]; if (!q) return 'none';
  const o = q.pr, sp = kmh / 3.6, a = r.pose(o.s - 25, o.t * 0.55, {}), v = g.veh;
  v.reset(a.x, a.z, Math.atan2(q.o.x - a.x, q.o.z - a.z), sp); v.hintS = a.s; g.cam.init = false;
  const log = []; W.drive(2.2, (i, vv) => { if (i % 6 === 0) log.push(Math.round(vv.speed * 3.6)); return { throttle: 0.25 }; });
  const y = tr.y(o.s), c = r.pose(o.s - 7, o.t * 0.3, {});
  await look(tag, { x: c.x, y: y + 1.6, z: c.z }, { x: q.o.x, y: y + 0.8, z: q.o.z }, 50);
  return { s: Math.round(o.s - r.sStart), t: +o.t.toFixed(1), log };
}
// slam into the barrier at s (side +1/-1) at kmh with a 25 degree angle; photograph the spot
export async function wallTest(tag, s, side = 1, kmh = 70, ang = 25) {
  const g = window.__game, L = g.level, r = L.road, tr = L.track, W = (await import('/dev/wave.js')).W; W.play();
  const S = r.sStart + s, h = tr.heading(S), a = r.pose(S - 14, 0, {}), v = g.veh, hd = h + side * -ang * Math.PI / 180;
  v.reset(a.x, a.z, hd, kmh / 3.6); v.hintS = a.s; g.cam.init = false;
  const log = []; W.drive(1.6, (i, vv) => { if (i % 6 === 0) log.push(Math.round(vv.speed * 3.6)); return { throttle: 0.2 }; });
  const i = Math.round(S / r.ds), e = r.rw[i] + r.railOff, p = r.pose(S, side * e, {}), c = r.pose(S - 6, side * (e - 3.2), {}), y = tr.y(S);
  v.reset(r.pose(S - 60, 0, {}).x, r.pose(S - 60, 0, {}).z, h, 0);
  await look(tag, { x: c.x, y: y + 1.2, z: c.z }, { x: p.x, y: y + 0.55, z: p.z }, 45);
  return log;
}
// drive off the road at s toward side at kmh, angle deg, throttle thr for secs: jitter = mean |second difference| of the drawn
// height (cm) and pitch / roll (mrad) per frame, plus how far the car got and the biggest single-frame pop
export async function offroad(s, side = 1, kmh = 40, ang = 35, secs = 3, thr = 0.6) {
  const g = window.__game, L = g.level, r = L.road, tr = L.track, W = (await import('/dev/wave.js')).W; W.play();
  const S = r.sStart + s, h = tr.heading(S), a = r.pose(S - 10, 0, {}), v = g.veh;
  v.reset(a.x, a.z, h + side * -ang * Math.PI / 180, kmh / 3.6); v.hintS = a.s; g.cam.init = false;
  const ys = [], ps = [], rs = []; let pop = 0, popA = 0;
  W.step(1); W.drive(secs, (i, vv) => { if (i < 12) return { throttle: thr }; const R = g.model.root; ys.push(R.position.y); const e = new (R.rotation.constructor)().setFromQuaternion(R.quaternion, 'YXZ'); ps.push(e.x); rs.push(e.z); return { throttle: thr }; });
  const j = (A, k) => { let s2 = 0; for (let i = 2; i < A.length; i++) { const d = Math.abs(A[i] - 2 * A[i - 1] + A[i - 2]); s2 += d; if (k === 'y') pop = Math.max(pop, Math.abs(A[i] - A[i - 1])); else popA = Math.max(popA, Math.abs(A[i] - A[i - 1])); } return +(s2 / (A.length - 2) * (k === 'y' ? 100 : 1000)).toFixed(2); };
  const pr = r.project(v.x, v.z, v.hintS, {});
  return { jy: j(ys, 'y'), jp: j(ps), jr: j(rs), popCm: +(pop * 100).toFixed(1), popDeg: +(popA * 57.3).toFixed(1), kmh: Math.round(v.speed * 3.6), t: +pr.t.toFixed(1), climb: +(ys[ys.length - 1] - ys[0]).toFixed(2) };
}
// open edges where the course meets water (road.railOpen), as [s, side]
export function waterEdges() { const g = window.__game, L = g.level, r = L.road, out = []; if (!r.railOpen) return out; for (let sd = 0; sd < 2; sd++) { let run = 0; for (let i = 0; i < r.n; i++) { if (r.railOpen[sd][i]) { if (++run === 10) out.push([Math.round(i * r.ds - 10 - r.sStart), sd ? 1 : -1]); } else run = 0; } } return out; }
// drive off the edge at s / side at kmh, angle deg: stills along the way (chase camera) at the given times (s); log of height
export async function fallTest(tag, s, side, kmh = 40, ang = 40, times = [0.5, 1.0, 1.6, 2.6, 3.4]) {
  const g = window.__game, L = g.level, r = L.road, tr = L.track, W = (await import('/dev/wave.js')).W; W.play();
  const S = r.sStart + s, h = tr.heading(S), a = r.pose(S - 6, side * 1.5, {}), v = g.veh;
  v.reset(a.x, a.z, h + side * -ang * Math.PI / 180, kmh / 3.6); v.hintS = a.s; g.cam.init = false; W.step(2);
  const log = [], shots = []; let t = 0, k = 0;
  for (const T of times) {
    W.drive(T - t, (i, vv) => ({ throttle: 0.4 })); t = T;
    log.push({ t: T, y: +(v.y || 0).toFixed(2), fall: !!(g.run && g.run.fall), tw: g.run && g.run.fall ? +g.run.fall.tw.toFixed(2) : null, fade: +(g.fade || 0).toFixed(2), veil: g._waterFx ? +g._waterFx.veil.material.uniforms.uA.value.toFixed(2) : null });
    shots.push(await shot('coll_' + tag + '_' + (k++)));
  }
  return log;
}
