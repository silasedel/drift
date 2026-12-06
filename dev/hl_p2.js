// [hlpolish2] page script for dev/highland_run.mjs: the far shore across the loch (from the shore road and toward the sun),
// the heather slope at 56 %, and the car at speed on the wet road (spray) at 14 / 56 / 62 / 86 %.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, L = g.level, out = {}; R.applyQuality(new URLSearchParams(location.search).get('q') || 'mhigh'); if (R.drs) R.drs.on = false;
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); };
const r = L.road, tr = L.track, T = L.terrain, len = r.sFinish - r.sStart;
const look = (px, py, pz, tx, ty, tz, fov = 55) => { g.camera.position.set(px, py, pz); g.camera.up.set(0, 1, 0); g.camera.lookAt(tx, ty, tz); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(tr.project(px, pz, -1, {}).s, true); for (let i = 0; i < 8; i++) R.render(0.016, g.time); };
const cas = L.root.getObjectByName('highland:donan'); if (cas) { cas.geometry.computeBoundingSphere(); const c = cas.geometry.boundingSphere.clone().applyMatrix4(cas.matrixWorld).center, q = tr.project(c.x, c.z, -1, {});
  for (const [k, ds] of [['castle0', 0], ['castle1', -120], ['castle2', 140]]) { const p = r.pose(q.s + ds, 0, {}); look(p.x, tr.y(q.s + ds) + 1.6, p.z, c.x, tr.lochY + 6, c.z, 40); out[k] = grab(); } }
for (const [k, f, lift] of [['sun_loch', 0.75, 140], ['sun_loch_low', 0.7, 40]]) { const sd = L.env.sunDir, s = r.sStart + len * f, A = r.pose(s, 0, {}); look(A.x, tr.y(s) + 2, A.z, A.x + sd.x * 1000, tr.y(s) + 2 + lift, A.z + sd.z * 1000, 62); out[k] = grab(); }
{ const s = r.sStart + len * 0.56, A = r.pose(s, 0, {}), B = r.pose(s + 25, -60, {}); look(A.x, tr.y(s) + 1.5, A.z, B.x, tr.y(s) + 14, B.z, 55); out.slope56 = grab(); }
for (const f of [0.14, 0.56, 0.62, 0.86]) { const s = len * f, p = r.pose(r.sStart + s, 0.8, {}); g.veh.reset(p.x, p.z, p.h, 24); g.veh.hintS = p.s; g.cam.init = false; for (let i = 0; i < 50; i++) g.step(1 / 60); for (let i = 0; i < 4; i++) R.render(1 / 60, g.time); out['drive' + Math.round(f * 100)] = grab(); }
return out;
