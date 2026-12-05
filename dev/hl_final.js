// [hlpolish] page script for dev/highland_run.mjs: the close looks for the Highland polish (walls, posts, castle from the shore,
// the croft and its line, sun shafts toward the sun, the loch's far shore), each from a camera near the road.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, L = g.level, out = {}; R.applyQuality(new URLSearchParams(location.search).get('q') || 'mhigh'); if (R.drs) R.drs.on = false;
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); };
const r = L.road, tr = L.track, T = L.terrain, len = r.sFinish - r.sStart;
const look = (px, py, pz, tx, ty, tz, fov = 55) => { g.camera.position.set(px, py, pz); g.camera.up.set(0, 1, 0); g.camera.lookAt(tx, ty, tz); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(tr.project(px, pz, -1, {}).s, true); for (let i = 0; i < 8; i++) R.render(0.016, g.time); };
// a wall up close: the first dyke mesh, from the road beside it
const dyk = []; L.root.traverse((o) => { if (o.name === 'highland:dykes') dyk.push(o); });
for (const [k, o] of [[0, dyk[1]], [1, dyk[Math.floor(dyk.length / 2)]]]) { if (!o) continue; o.geometry.computeBoundingSphere(); const c = o.geometry.boundingSphere.center, q = tr.project(c.x, c.z, -1, {}), p = r.pose(q.s - 12, 0, {}); look(p.x, T.height(p.x, p.z) + 1.4, p.z, c.x, c.y + 0.3, c.z, 50); out['wall' + k] = grab(); }
// the castle from the nearest road point, and from further along the shore
const cas = L.root.getObjectByName('highland:donan'); if (cas) { cas.geometry.computeBoundingSphere(); const c = cas.geometry.boundingSphere.clone().applyMatrix4(cas.matrixWorld).center, q = tr.project(c.x, c.z, -1, {});
  for (const [k, ds] of [['castle0', 0], ['castle1', -120], ['castle2', 140]]) { const p = r.pose(q.s + ds, 0, {}); look(p.x, tr.y(q.s + ds) + 1.6, p.z, c.x, tr.lochY + 6, c.z, 40); out[k] = grab(); } }
// the croft and its pole line
if (L._hlCroft) { const c = L._hlCroft, p = r.pose(c.s - 60, 0, {}); look(p.x, tr.y(c.s - 60) + 1.6, p.z, c.x, T.height(c.x, c.z) + 3, c.z, 50); out.croft = grab(); }
// toward the sun from the loch shore and from the pass
for (const [k, f, up, lift] of [['sun_loch', 0.75, 2, 140], ['sun_pass', 0.3, 2, 80], ['sun_top', 0.08, 2, 60]]) { const sd = L.env.sunDir, s = r.sStart + len * f, A = r.pose(s, 0, {}); look(A.x, tr.y(s) + up, A.z, A.x + sd.x * 1000, tr.y(s) + up + lift, A.z + sd.z * 1000, 62); out[k] = grab(); }
// edge posts on the high moor and the old road
const posts = (L.softPosts || []).slice(0, 400); const pick = [posts[3], posts[Math.floor(posts.length / 2)]].filter(Boolean);
pick.forEach((q, k) => { const pr = tr.project(q.x, q.z, -1, {}), p = r.pose(pr.s - 10, 0, {}); look(p.x, tr.y(pr.s - 10) + 1.3, p.z, q.x, q.y + 0.6, q.z, 45); out['post' + k] = grab(); });
out.counts = { posts: (L.softPosts || []).length, dykes: dyk.length };
return out;
