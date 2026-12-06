// [isl-tube] Shots and numbers for the glass tube. In the page (?map=island&dev&mute), via dev/run_page.mjs:
//   const S = await import('/dev/isl_tube_shots.js'); return await S.run({ prefix: 'tube_', set: 'all' })
// Frames go through the dev server's /__shot (dev/shots/<name>.jpg). Nothing here plays audio.
import { ready, g } from './isl_tube.js';
export async function save(name, w = 1600) {
  const G = g(); G.renderer.render(0.016, G.time);
  const src = G.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const r = await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return r.ok ? name : 'fail';
}
function frame(p, q, fov = 55, focusS = null, t = null) {
  const G = g(), cam = G.camera; if (focusS != null) G.level.focusS = focusS;
  if (t != null) G.time = t;
  cam.position.set(p[0], p[1], p[2]); cam.up.set(0, 1, 0); cam.lookAt(q[0], q[1], q[2]); cam.fov = fov; cam.far = Math.max(cam.far, 30000); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  for (let k = 0; k < 40; k++) G.level.update(0.05, G.time, cam, cam.position.clone());
  G.level.scatter && G.level.scatter.update(focusS ?? G.veh.hintS, true);
  if (G.reflect && G.reflect.update) G.reflect.update(0.016, cam);
  for (let i = 0; i < 8; i++) G.renderer.render(0.016, G.time);
}
// a point s (absolute track s), t (right), up (over the road)
export function P(s, t = 0, up = 0) { const G = g(), r = G.level.road, tr = G.level.track, p = r.pose(s, t, {}); return [p.x, tr.y(s) + up, p.z]; }
export async function shot(name, s, t, up, s2, t2, up2, fov = 55) { frame(P(s, t, up), P(s2, t2, up2), fov, s); return save(name); }
// the car parked at s (absolute), the chase camera behind it after n steps rolling at spd
export async function chase(name, s, t = 0, spd = 12, n = 90) {
  const G = g(), r = G.level.road, v = G.veh, p = r.pose(s, t, {}); if (G.run) { G.run.fall = null; G.run.sink = null; G.run.offT = 0; } G.fade = 0; v.reset(p.x, p.z, p.h, spd); v.hintS = p.s; G.cam.init = false; if (G._air) G._air.live = false;
  const orig = G.input.update; G.input.update = function () { const st = this.state; st.steer = 0; st.throttle = 0.35; st.brake = 0; st.handbrake = 0; st.clutch = false; st.digital = false; st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st; };
  try { for (let i = 0; i < n; i++) G.step(1 / 60); } finally { G.input.update = orig; }
  for (let i = 0; i < 8; i++) G.renderer.render(0.016, G.time);
  return save(name);
}
export async function perf() {
  const G = g(), R = G.renderer, info = R.gl.info; const drs = R.drs && R.drs.on; if (R.drs) R.drs.on = false;
  for (let i = 0; i < 20; i++) R.render(1 / 60, G.time);
  info.autoReset = false; info.reset(); R.render(1 / 60, G.time); const o = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
  const gs = []; for (let k = 0; k < 7; k++) { for (let i = 0; i < 12; i++) R.render(1 / 60, G.time); await new Promise((r) => setTimeout(r, 40)); gs.push(+(R.pipe && R.pipe.gpuMs || 0).toFixed(2)); }
  // wall time of a synchronised render (the GPU timer is not available headless): render + a 1-pixel read back
  const gl = R.gl.getContext(), px = new Uint8Array(4), ts = [];
  for (let k = 0; k < 14; k++) { const t0 = performance.now(); R.render(1 / 60, G.time); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push(performance.now() - t0); }
  ts.sort((a, b) => a - b); o.syncMs = +ts[7].toFixed(2);
  // the heaviest meshes in the view (triangles of visible meshes x instances, main pass only)
  const cam = G.camera, fr = new (await import('three')).Frustum(), M4 = new (await import('three')).Matrix4(); fr.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const by = {}; G.scene.traverseVisible((m) => { if (!m.isMesh || !m.geometry) return; const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); const k = (m.name || m.parent && m.parent.name || '?').split(':').slice(0, 2).join(':'); by[k] = (by[k] || 0) + n; });
  o.top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => k + ' ' + Math.round(n / 1000) + 'k');
  if (R.drs) R.drs.on = drs; gs.sort((a, b) => a - b); o.gpuMs = gs[3]; o.q = R.qualityName; return o;
}
export async function run({ prefix = 'tube_', set = 'all', perfOn = true } = {}) {
  await ready(); const G = g(), tr = G.level.track, Z = tr.tube, out = { tube: Z, stats: G.level.islandStats && G.level.islandStats.tube, shots: [], perf: {} };
  if (!Z) return { err: 'no tube' };
  const gm = (Z.g0 + Z.g1) / 2, want = (k) => set === 'all' || set.includes(k);
  const P2 = (s, t, up) => P(s, t, up);
  const views = {
    entrance: [Z.s0 - 30, 0, 2.2, Z.pA + 10, 0, 1.0, 60],
    portal: [Z.pA - 28, -2.5, 1.6, Z.pA + 20, 0, 2.5, 62],
    box: [Z.pA + 20, 1.5, 1.5, Z.g0 + 10, 0, 1.6, 60],
    glassIn: [Z.g0 - 12, 0, 1.6, Z.g0 + 40, 0, 2.2, 62],
    inside: [Z.g0 + 40, -2, 1.5, Z.g0 + 70, 1, 2.6, 68],
    curve: [gm - 30, 2.5, 1.6, gm + 10, -1, 2.4, 66],
    look_up: [gm, 0, 1.4, gm + 8, -4, 5.5, 72],
    side: [gm + 20, 3.5, 1.5, gm + 24, -9, 1.0, 70],
    exit: [Z.g1 - 40, 0, 1.6, Z.pB + 20, 0, 2.5, 60],
    out_portal: [Z.pB + 10, 0, 1.8, Z.s1 + 40, 0, 1.2, 60],
  };
  for (const [k, v] of Object.entries(views)) { if (!want(k)) continue; out.shots.push(await shot(prefix + k, ...v)); if (perfOn && ['inside', 'curve', 'box'].includes(k)) out.perf[k] = await perf(); }
  if (want('high')) { const c = P2(gm, 0, 0); frame([c[0] - 160, 140, c[2] - 200], [c[0], -5, c[2]], 50, gm); out.shots.push(await save(prefix + 'high')); if (perfOn) out.perf.high = await perf(); }
  if (want('chase')) { out.shots.push(await chase(prefix + 'chase_glass', Z.g0 + 30, 0, 14)); if (perfOn) out.perf.chase = await perf(); out.shots.push(await chase(prefix + 'chase_cut', Z.s0 + 10, 0, 12)); }
  if (perfOn && want('away')) { frame(P2(Z.s0 - 400, 0, 2), P2(Z.s0 - 370, 0, 1.5), 60, Z.s0 - 400); out.perf.away = await perf(); }
  out.uw = G.level.tubeUW && G.level.tubeUW();
  return out;
}
