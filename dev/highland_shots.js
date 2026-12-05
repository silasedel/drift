// [highland] page-side look-dev helpers for Highland Pass (used by dev/highland_run.mjs scripts):
//   const H = await import('/dev/highland_shots.js'); await H.ready(); out.a = await H.chase(430); out.b = await H.look(...)
export let W;
export async function ready() { W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; g.applySettings && g.applySettings(); W.play(); return g.state; }
export function grab(w = window.innerWidth || 1280) {
  const g = window.__game, src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.88);
}
// chase camera: park at s metres from the start (t right of the centre line), roll at spd m/s for n frames, grab
export async function chase(s, spd = 20, n = 60, t = 0.5) {
  const g = window.__game; W.at(s, t, spd); W.drive(n / 60, () => ({ throttle: 0.35 }));
  for (let i = 0; i < 4; i++) g.renderer.render(0.016, g.time);
  return grab();
}
// free camera from (s, t, up) toward (s2, t2, up2): metres along / right of the course / above the road
export async function look(s, t, up, s2, t2, up2, fov = 55) {
  const g = window.__game, r = g.level.road, tr = g.level.track, a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {});
  g.level.focusS = r.sStart + s; g.camera.position.set(a.x, tr.y(r.sStart + s) + up, a.z); g.camera.up.set(0, 1, 0);
  g.camera.lookAt(b.x, tr.y(r.sStart + s2) + up2, b.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(r.sStart + s, true);
  if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera);
  for (let i = 0; i < 8; i++) g.renderer.render(0.016, g.time);
  return grab();
}
export async function perf() {
  const g = window.__game, R = g.renderer, info = R.gl.info; const drs = R.drs && R.drs.on; if (R.drs) R.drs.on = false;
  for (let i = 0; i < 30; i++) R.render(1 / 60, g.time);
  info.autoReset = false; info.reset(); R.render(1 / 60, g.time); const o = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
  const gs = []; for (let k = 0; k < 5; k++) { for (let i = 0; i < 20; i++) R.render(1 / 60, g.time); await new Promise((r) => setTimeout(r, 60)); gs.push(+((R.pipe && R.pipe.gpuMs) || 0).toFixed(2)); }
  if (R.drs) R.drs.on = drs; gs.sort((a, b) => a - b); o.gpuMs = gs[2]; o.q = R.qualityName; return o;
}
