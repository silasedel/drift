// Look-dev helper for the Coastal Cliffs rework [cc]: chase stills at the mockup's spot (19 %) and elsewhere, perf counters.
//   const C = await import('/dev/coast_shots.js'); await C.ready(); await C.shot('cc_x', 430); await C.perf();
export let W;
export async function ready() { W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; g.applySettings(); W.play(); return g.state; }
export async function save(name) {
  const g = window.__game; g.renderer.render(0.016, g.time);
  const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return name;
}
// park at s metres (t right of centre), roll at spd m/s for n frames with light throttle, save
export async function shot(name, s = 430, spd = 20, n = 50, t = 0.5) {
  const g = window.__game; W.at(s, t, spd); W.drive(n / 60, () => ({ throttle: 0.35 }));
  await save(name); return { name, s: Math.round(g.veh.hintS - g.level.road.sStart) };
}
export async function perf() {
  const g = window.__game, R = g.renderer, info = R.gl.info; const drs = R.drs && R.drs.on; if (R.drs) R.drs.on = false;
  for (let i = 0; i < 30; i++) R.render(1 / 60, g.time);
  info.autoReset = false; info.reset(); R.render(1 / 60, g.time); const o = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
  const gs = []; for (let k = 0; k < 5; k++) { for (let i = 0; i < 20; i++) R.render(1 / 60, g.time); await new Promise((r) => setTimeout(r, 60)); gs.push(+R.pipe.gpuMs.toFixed(2)); }
  if (R.drs) R.drs.on = drs; gs.sort((a, b) => a - b); o.gpuMs = gs[2]; o.q = R.qualityName; return o;
}
// free camera from (s, t, up) toward (s2, t2, up2) (metres along / right of the course / above the road), saved on this server
export async function look(name, s, t, up, s2, t2, up2, fov = 55) {
  const g = window.__game, r = g.level.road, tr = g.level.track, a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {});
  g.level.focusS = r.sStart + s; g.camera.position.set(a.x, tr.y(r.sStart + s) + up, a.z); g.camera.up.set(0, 1, 0);
  g.camera.lookAt(b.x, tr.y(r.sStart + s2) + up2, b.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(r.sStart + s, true);
  if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera);
  for (let i = 0; i < 6; i++) g.renderer.render(0.016, g.time);
  return save(name);
}
