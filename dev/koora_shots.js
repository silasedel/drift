// [koora2] Mount Koora v2 look-dev: chase views round the lap and a few free cameras, through dev/run_page.mjs (muted headless,
// take /tmp/dw_headless.lock first). window.__kTag names the set (dev/shots/kv2_<tag>_*.jpg); window.__kShots limits it.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; W.play();
const tag = window.__kTag || 'x', only = (window.__kShots || '').split(',').filter(Boolean), want = (n) => !only.length || only.includes(n);
const save = async (name, w = 1280) => { g.renderer.render(0.016, g.time); const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const r = await fetch('/__shot?name=kv2_' + tag + '_' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return r.ok ? name : 'fail'; };
const r = g.level.road, tr = g.level.track;
const look = async (name, s, t, up, s2, t2, up2, fov = 55) => {
  const a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {}); g.level.focusS = r.sStart + s;
  g.camera.position.set(a.x, tr.y(r.sStart + s) + up, a.z); g.camera.up.set(0, 1, 0); g.camera.lookAt(b.x, tr.y(r.sStart + s2) + up2, b.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(r.sStart + s, true); if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera);
  for (let i = 0; i < 8; i++) g.renderer.render(0.016, g.time);
  return save(name);
};
const out = { lap: tr.lapLength, forest: g.level.natForest, q: g.renderer.qualityName, shots: [] };
for (const s of (window.__kChase || [80, 640, 820, 1000, 1300, 1700, 2050, 2400, 2700, 2950, 3300, 3550, 3740, 4030, 4250, 4450, 4750, 5200])) {
  const n = 'c' + s; if (!want(n) && !only.includes('chase')) continue;
  W.at(s, 0, 20); W.drive(0.7, () => ({ throttle: 0.3 })); for (let i = 0; i < 4; i++) g.renderer.render(0.016, g.time); out.shots.push(await save(n));
}
if (want('aerial')) out.shots.push(await look('aerial', 900, -500, 420, 2500, 0, 0, 60));
if (want('aerial2')) out.shots.push(await look('aerial2', 4200, 400, 300, 3000, 0, 60, 60));
if (want('t1')) out.shots.push(await look('t1', 700, 3, 3, 900, 0, 2, 55));
if (want('top')) out.shots.push(await look('top', 2900, 0, 3, 3050, 0, 3, 55));
if (want('falls')) out.shots.push(await look('falls', 3200, 0, 3, 3400, 0, -8, 55));
if (want('descent')) out.shots.push(await look('descent', 3800, 0, 3, 4100, 0, -15, 55));
const T = g.level.terrain, an = g.level.natAnimals || {}; out.animals = { roos: an.roos, koalas: an.koalas, mobs: an.mobs };
const camAt = async (name, x, y, z, tx, ty, tz, fov) => { g.camera.position.set(x, y, z); g.camera.lookAt(tx, ty, tz); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  const s = tr.project(tx, tz, -1, {}).s; g.level.focusS = s; for (let i = 0; i < 3; i++) { g.time += 1.3; g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); } g.level.scatter && g.level.scatter.update(s, true); for (let i = 0; i < 8; i++) g.renderer.render(0.016, g.time); return save(name); };
if (want('roos')) for (const [i, m] of (an.mobs || []).slice(0, 3).entries()) { const x = m[0] + 18, z = m[1] + 14; out.shots.push(await camAt('roo' + i, x, T.height(x, z) + 1.6, z, m[0], T.height(m[0], m[1]) + 0.6, m[1], 50)); }
if (want('rest')) for (const [i, k] of (an.rest || []).slice(0, 3).entries()) { const x = k[0] + 4.5, z = k[2] + 3; out.shots.push(await camAt('rest' + i, x, T.height(x, z) + 1.4, z, k[0], k[1] + 0.3, k[2], 45)); }
if (want('koalas')) for (const [i, k] of (an.koalaAt || []).slice(0, 4).entries()) { const x = k[0] + k[3] * 7, z = k[2] + k[4] * 7; out.shots.push(await camAt('koala' + i, x, T.height(x, z) + 1.7, z, k[0], k[1], k[2], 35)); }
return out;
