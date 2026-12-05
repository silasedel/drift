// [vine] look-dev helper for Vineyard Hills and the Proving Ground: chase stills and free-camera views, perf counters.
// Run through dev/run_page4.mjs: the script body imports this and calls shots([...]).
export let W;
export async function ready() { W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; g.applySettings && g.applySettings(); W.play(); return g.state; }
export async function save(name) {
  const g = window.__game; for (let i = 0; i < 4; i++) g.renderer.render(0.016, g.time);
  const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return name;
}
// chase camera: park at s metres (t right of centre), roll at spd m/s for n frames, save
export async function chase(name, s, spd = 20, n = 60, t = 0) {
  const g = window.__game; W.at(s, t, spd); W.drive(n / 60, () => ({ throttle: 0.35 }));
  await save(name); return { name, s: Math.round(g.veh.hintS - g.level.road.sStart) };
}
// free camera from (s, t, up) toward (s2, t2, up2)
export async function look(name, s, t, up, s2, t2, up2, fov = 55) {
  const g = window.__game, r = g.level.road, tr = g.level.track, a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {});
  g.level.focusS = r.sStart + s; g.camera.position.set(a.x, tr.y(r.sStart + s) + up, a.z); g.camera.up.set(0, 1, 0);
  g.camera.lookAt(b.x, tr.y(r.sStart + s2) + up2, b.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  for (const u of g.level.updaters || []) { try { u(0.3, g.time, g.camera); } catch (e) { /* */ } }
  g.level.update && g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(r.sStart + s, true);
  for (let i = 0; i < 8; i++) g.renderer.render(0.016, g.time);
  await save(name); return name;
}
export async function perf() {
  const g = window.__game, R = g.renderer, info = R.gl.info; const drs = R.drs && R.drs.on; if (R.drs) R.drs.on = false;
  for (let i = 0; i < 30; i++) R.render(1 / 60, g.time);
  info.autoReset = false; info.reset(); R.render(1 / 60, g.time); const o = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
  const gs = []; for (let k = 0; k < 5; k++) { for (let i = 0; i < 20; i++) R.render(1 / 60, g.time); await new Promise((r) => setTimeout(r, 60)); gs.push(+(R.pipe && R.pipe.gpuMs || 0).toFixed(2)); }
  if (R.drs) R.drs.on = drs; gs.sort((a, b) => a - b); o.gpuMs = gs[2]; o.q = R.qualityName; return o;
}
// wall-clock ms per rendered frame with a GPU sync (readPixels), median of 5 batches of 10: CPU + GPU, noisy on a shared machine
export async function frameMs() {
  const g = window.__game, R = g.renderer, gl = R.gl.getContext(), px = new Uint8Array(4), drs = R.drs && R.drs.on; if (R.drs) R.drs.on = false;
  for (let i = 0; i < 10; i++) R.render(1 / 60, g.time);
  const ms = [];
  for (let k = 0; k < 5; k++) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now(); for (let i = 0; i < 10; i++) R.render(1 / 60, g.time); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push((performance.now() - t0) / 10); await new Promise((r) => setTimeout(r, 30)); }
  if (R.drs) R.drs.on = drs; ms.sort((a, b) => a - b); const info = R.gl.info; return { ms: +ms[2].toFixed(2), calls: info.render.calls, tris: info.render.triangles, q: R.qualityName };
}
// restart the current map at a tier (medium / mhigh / high), as a fresh load
export async function atTier(q) {
  const g = window.__game, id = g.mapId; g.settings.quality = q; g.renderer.applyQuality(q);
  await g.start(id); for (let i = 0; i < 600 && ['loading', 'menu', 'boot', 'title'].includes(g.state); i++) await new Promise((r) => setTimeout(r, 250));
  await ready(); return g.renderer.qualityName;
}
