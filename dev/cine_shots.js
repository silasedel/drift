// Look-dev helper (cinematic pass): chase-camera stills at fixed points of a map, all four tiers compile-checked.
//   const C = await import('/dev/cine_shots.js'); await C.shots('before', [0.15, 0.45, 0.75], 'high');
//   await C.tiers()  -> { low: 'ok' | error, ... } after compiling every tier on the loaded map
// Saves dev/shots/cine_<tag>_<map>_<i>.jpg through the dev server's /__shot hook. Audio is muted.
export async function ready() {
  const W = (await import('/dev/wave.js')).W; await W.ready();
  const g = window.__game; g.muted = true; g.applySettings && g.applySettings();
  return W;
}
export async function shot(name, w = 1280) {
  const g = window.__game; g.renderer.render(0.016, g.time);
  const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const r = await fetch(location.origin + '/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) });
  return r.ok ? name : 'fail';
}
export async function shots(tag, points = [0.15, 0.45, 0.75], tier = 'high') {
  const W = await ready(), g = window.__game, R = g.renderer;
  if (tier && R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); }
  W.play();
  const road = g.level.road, len = road.sFinish - road.sStart, out = [];
  for (let i = 0; i < points.length; i++) { W.at(len * points[i]); W.step(40); out.push(await shot(`cine_${tag}_${g.mapId}_${i}`)); }
  return out;
}
export async function tiers(names = ['low', 'medium', 'high', 'ultra']) {
  const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), res = {}, t0 = R.qualityName;
  const errs = [], ce = console.error; console.error = (...a) => { errs.push(String(a[0]).slice(0, 300)); ce.apply(console, a); };
  for (const n of names) {
    ctx.getError();
    try { R.applyQuality(n); g.level.setupShadows(R.q); for (let i = 0; i < 3; i++) g.step(1 / 60); const e = ctx.getError(); res[n] = (e ? 'glError ' + e : 'ok') + (errs.length ? ' console: ' + errs.splice(0).join(' | ') : ''); } catch (er) { res[n] = String(er); }
  }
  console.error = ce;
  R.applyQuality(t0); g.level.setupShadows(R.q);
  return res;
}
// per-stage GPU ms (pipe.profile) at one point of the course, for each tier: { tier: { scene, aoHaze, taa, bloom, composite, final, ... } }
export async function stages(names = ['low', 'medium', 'high', 'ultra'], at = 0.45, frames = 20) {
  const W = await ready(), g = window.__game, R = g.renderer, pipe = R.pipe, t0 = R.qualityName, res = {}, drs = R.drs.on;
  R.drs.on = false; pipe.setScale(1);
  for (const n of names) {
    R.applyQuality(n); g.level.setupShadows(R.q);
    const road = g.level.road; W.at((road.sFinish - road.sStart) * at); W.step(10);
    pipe.profile(true); for (let i = 0; i < frames; i++) g.step(1 / 60);
    const p = await pipe.profile(false); let tot = 0; for (const k in p) tot += p[k]; res[n] = { ...p, total: +tot.toFixed(2) };
  }
  R.applyQuality(t0); g.level.setupShadows(R.q); R.drs.on = drs;
  return res;
}
// live look tweak (no reload): merges `over` into the level's env and re-applies it; then shots at the given points
export async function tweak(over, tag = 'try', points = [0.15, 0.45, 0.75]) {
  const W = await ready(), g = window.__game, L = g.level;
  L.setEnvironment({ ...L.env, ...over }); L.buildEnvironmentMap && L.buildEnvironmentMap();
  const road = L.road, len = road.sFinish - road.sStart, out = [];
  for (let i = 0; i < points.length; i++) { W.at(len * points[i]); W.step(40); out.push(await shot(`cine_${tag}_${g.mapId}_${i}`)); }
  return out;
}
// free camera at s metres along the course, 1.6 m up, looking toward the sun (pitch: extra degrees up/down), for shafts / glow checks
export async function sunShot(name, s, pitch = -6, yaw = 0, fov = 60) {
  const W = await ready(), g = window.__game, L = g.level, r = L.road, p = r.pose(r.sStart + s, 0, {}), d = L.env.sunDir;
  W.at(s); const y = L.track.y(r.sStart + s) + 1.6;
  const az = Math.atan2(d.x, d.z) + yaw * Math.PI / 180, el = pitch * Math.PI / 180;
  g.camera.position.set(p.x, y, p.z); g.camera.up.set(0, 1, 0);
  g.camera.lookAt(p.x + Math.sin(az) * Math.cos(el) * 100, y + Math.sin(el) * 100, p.z + Math.cos(az) * Math.cos(el) * 100);
  g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(r.sStart + s, true); g.reflect && g.reflect.update && g.reflect.update(0.016, g.camera);
  for (let i = 0; i < 8; i++) g.renderer.render(0.016, g.time);
  return shot(name);
}
// per-stage GPU ms with the free camera looking into the sun (sun rays active) at s = len * at
export async function sunStages(names = ['medium', 'high', 'ultra'], at = 0.65, frames = 20) {
  const g = window.__game, R = g.renderer, pipe = R.pipe, t0 = R.qualityName, res = {}, drs = R.drs.on, len = g.level.road.sFinish - g.level.road.sStart;
  R.drs.on = false; pipe.setScale(1);
  for (const n of names) {
    R.applyQuality(n); g.level.setupShadows(R.q); await sunShot('cine_sunstage', len * at, 6);
    pipe.profile(true); for (let i = 0; i < frames; i++) R.render(1 / 60, g.time);
    const p = await pipe.profile(false); res[n] = { aoHaze: p.aoHaze, total: +Object.values(p).reduce((a, b) => a + b, 0).toFixed(2) };
  }
  R.applyQuality(t0); g.level.setupShadows(R.q); R.drs.on = drs;
  return res;
}
// W.look with this server's /__shot (wave.js posts to port 5173)
export async function look(name, s, t, up, s2, t2, up2, fov = 55) {
  const W = await ready(), g = window.__game, r = g.level.road, tr = g.level.track, a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {});
  W.at(Math.max(0, s)); g.level.focusS = r.sStart + s; g.camera.position.set(a.x, tr.y(r.sStart + s) + up, a.z); g.camera.up.set(0, 1, 0); g.camera.lookAt(b.x, tr.y(r.sStart + s2) + up2, b.z);
  g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); g.level.update(0.016, g.time, g.camera, g.camera.position.clone());
  g.level.scatter && g.level.scatter.update(r.sStart + s, true); g.reflect && g.reflect.update && g.reflect.update(0.016, g.camera);
  for (let i = 0; i < 8; i++) g.renderer.render(0.016, g.time);
  return shot(name);
}
// camera at world (x, y, z) looking at (x2, y2, z2)
export async function lookW(name, p, q, fov = 50, sNear = null) {
  const g = window.__game, r = g.level.road; if (sNear != null) { (await ready()).at(Math.max(0, sNear - r.sStart)); g.level.focusS = sNear; }
  g.camera.position.set(p[0], p[1], p[2]); g.camera.up.set(0, 1, 0); g.camera.lookAt(q[0], q[1], q[2]); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(sNear ?? r.sStart, true); g.reflect && g.reflect.update && g.reflect.update(0.016, g.camera);
  for (let i = 0; i < 8; i++) g.renderer.render(0.016, g.time);
  return shot(name);
}
// the two road closures and the first left / right chevron bends of the loaded map
export async function propShots(tag) {
  const g = window.__game, r = g.level.road, tr = g.level.track, out = [];
  for (const [k, c] of (r.caps || []).entries()) {
    const mx = (c.ax + c.bx) / 2, mz = (c.az + c.bz) / 2, s = c.i * tr.ds, s2 = s + (s < (r.sStart + r.sFinish) / 2 ? 26 : -26), p = r.pose(s2, 0, {});
    out.push(await lookW(`cine_${tag}_${g.mapId}_cap${k}`, [p.x, c.y + 1.7, p.z], [mx, c.y + 0.8, mz], 55, s2));
  }
  const cs = r.corners.filter((c) => c.angle > 0.75);
  for (const d of ['L', 'R']) {
    const c = cs.find((x) => x.dir === d); if (!c) continue;
    const s = c.sApex - 28, p = r.pose(s, 0, {}), q = r.pose(c.sApex, (d === 'L' ? 1 : -1) * 6, {});
    out.push(await lookW(`cine_${tag}_${g.mapId}_chev${d}`, [p.x, tr.y(s) + 1.6, p.z], [q.x, tr.y(c.sApex) + 1.4, q.z], 45, s));
  }
  return out;
}
