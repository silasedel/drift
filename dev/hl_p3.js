// [hlpolish3] page script for dev/highland_run.mjs: far shore and strip (from the shore road and toward the sun), the dykes and
// the two bridges up close (plants through them?), the start and finish gantries, and a probe of the gantry legs' colliders.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, L = g.level, out = {}; R.applyQuality(new URLSearchParams(location.search).get('q') || 'mhigh'); if (R.drs) R.drs.on = false;
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); };
const r = L.road, tr = L.track, T = L.terrain, len = r.sFinish - r.sStart;
const look = (px, py, pz, tx, ty, tz, fov = 55) => { g.camera.position.set(px, py, pz); g.camera.up.set(0, 1, 0); g.camera.lookAt(tx, ty, tz); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(tr.project(px, pz, -1, {}).s, true); for (let i = 0; i < 8; i++) R.render(0.016, g.time); };
const cas = L.root.getObjectByName('highland:donan'); if (cas) { cas.geometry.computeBoundingSphere(); const c = cas.geometry.boundingSphere.clone().applyMatrix4(cas.matrixWorld).center, q = tr.project(c.x, c.z, -1, {});
  for (const [k, ds] of [['castle0', 0], ['castle1', -120]]) { const p = r.pose(q.s + ds, 0, {}); look(p.x, tr.y(q.s + ds) + 1.6, p.z, c.x, tr.lochY + 6, c.z, 40); out[k] = grab(); } }
{ const sd = L.env.sunDir, s = r.sStart + len * 0.7, A = r.pose(s, 0, {}); look(A.x, tr.y(s) + 2, A.z, A.x + sd.x * 1000, tr.y(s) + 42, A.z + sd.z * 1000, 62); out.sun_loch_low = grab(); }
{ const s = r.sStart + len * 0.05, A = r.pose(s, 0, {}), B = r.pose(s + 40, 400, {}); look(A.x, tr.y(s) + 2, A.z, B.x, tr.y(s) - 20, B.z, 55); out.start_view = grab(); }
const dyk = []; L.root.traverse((o) => { if (o.name === 'highland:dykes') dyk.push(o); });
for (const [k, o] of [[0, dyk[1]], [1, dyk[Math.floor(dyk.length / 2)]], [2, dyk[dyk.length - 3]]]) { if (!o) continue; o.geometry.computeBoundingSphere(); const c = o.geometry.boundingSphere.center, q = tr.project(c.x, c.z, -1, {}), p = r.pose(q.s - 10, q.t > 0 ? -1 : 1, {}); look(p.x, T.height(p.x, p.z) + 1.3, p.z, c.x, c.y + 0.4, c.z, 50); out['wall' + k] = grab(); }
for (const [k, g0] of (tr.tags || []).filter((q) => q.tag === 'hump').entries()) { const sm = (g0.s0 + g0.s1) / 2, p = r.pose(sm - 30, 0, {}), q = r.pose(sm, 0, {}); look(p.x, tr.y(sm - 30) + 1.5, p.z, q.x, tr.y(sm) + 0.8, q.z, 55); out['bridge' + k] = grab(); }
for (const [k, s] of [['finish', r.sFinish], ['start', r.sLine + 8]]) { const p = r.pose(s - 25, 0, {}), q = r.pose(s, 0, {}); look(p.x, tr.y(s - 25) + 1.6, p.z, q.x, tr.y(s) + 2.5, q.z, 60); out['gantry_' + k] = grab(); }
out.legs = (L.solids || []).filter((q) => q.gantry).map((q) => [q.gantry, +q.x.toFixed(1), +q.z.toFixed(1), q.hx]);
return out;
