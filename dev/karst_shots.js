// [kperf] fixed-camera stills of Karst Peaks for before / after comparisons (render_bench --script, MAP karst): the same
// cameras on any build. Views: three on the road (chase height, looking ahead), one on each concrete-railed deck looking
// along its rail (the railing near and far), a high view over the massif, the cut walls close beside the road. The level's
// updaters run with the camera before each still (distance-picked parts follow it), then 16 frames for TAA and clouds.
// URL option shTier (default medium).
const g = window.__game, R = g.renderer, L = g.level, cam = g.camera, tr = L.track, road = L.road;
const tier = new URLSearchParams(location.search).get('shTier') || 'medium';
R.applyQuality(tier); R.resize(); L.setupShadows(R.q); R.drs.on = false; R.pipe.setScale(1);
const len = road.sFinish - road.sStart, S = (f) => road.sStart + len * f;
const fwd = (s) => { const h = tr.heading(s); return [Math.sin(h), Math.cos(h)]; };
const views = [];
for (const f of [0.12, 0.35, 0.66]) {   // the road ahead, chase height
  const s = S(f), p = road.pose(s, 0, {}), [fx, fz] = fwd(s), y = tr.y(s);
  views.push({ name: 'road' + Math.round(f * 100), pos: [p.x - fx * 7, y + 2.4, p.z - fz * 7], at: [p.x + fx * 30, y + 1, p.z + fz * 30] });
}
for (const tag of ['viaduct', 'sky', 'needle']) {   // along a railed deck: the rail from the camera out to ~200 m
  const T = (tr.tags || []).find((q) => q.tag === tag); if (!T) continue;
  const s = T.s0 + 20, p = road.pose(s, 0, {}), [fx, fz] = fwd(s), y = tr.y(s);
  views.push({ name: 'deck-' + tag, pos: [p.x - fx * 4, y + 1.6, p.z - fz * 4], at: [p.x + fx * 60, y + 0.6, p.z + fz * 60] });
}
{ const s = S(0.45), p = road.pose(s, 0, {}), [fx, fz] = fwd(s), y = tr.y(s);   // high over the road, out over the massif
  views.push({ name: 'high', pos: [p.x - fx * 40, y + 140, p.z - fz * 40], at: [p.x + fx * 500, y - 60, p.z + fz * 500] }); }
for (const nm of ['karst:rail-bars', 'karst:edge-crail']) {   // along a concrete railing from its first part (the same part on any build: chunk 0 starts with it)
  let im = null; L.root.traverse((o) => { if (!im && o.isInstancedMesh && o.name === nm) im = o; }); if (!im) continue;
  const M = new im.matrix.constructor(), p = new cam.position.constructor(), ax = new cam.position.constructor(); im.getMatrixAt(0, M); p.setFromMatrixPosition(M); ax.setFromMatrixColumn(M, 0).setY(0).normalize();
  const sx = ax.z, sz = -ax.x;   // across the rail
  views.push({ name: 'rail-' + nm.split(':')[1], pos: [p.x - ax.x * 3 + sx * 2.5, p.y + 1.6, p.z - ax.z * 3 + sz * 2.5], at: [p.x + ax.x * 80, p.y + 0.4, p.z + ax.z * 80] });
}
const Z = (L.terrain && L.terrain.kVerge && L.terrain.kVerge.zones) || [];
for (const kind of ['wall', 'terrace', 'gentle']) {   // the cut beside the road, from the far edge of the road
  const z = Z.find((q) => q.kind === kind && q.s1 - q.s0 > 40 && q.s0 > 400); if (!z) continue;
  const s = (z.s0 + z.s1) / 2, rw = 3, a = road.pose(s, -z.side * rw, {}), b = road.pose(s, z.side * (rw + 10), {}), y = tr.y(s), [fx, fz] = fwd(s);
  views.push({ name: 'cut-' + kind, pos: [a.x - fx * 6, y + 1.7, a.z - fz * 6], at: [b.x + fx * 6, y + 5, b.z + fz * 6] });
}
const images = {}, ctl = g.cam; const was = ctl && ctl.enabled;
for (const v of views) {
  cam.position.set(...v.pos); cam.lookAt(...v.at); cam.updateMatrixWorld();
  for (const u of L.updaters || []) try { u(0.3, g.time, cam); } catch (e) { /* a part's updater */ }
  for (let i = 0; i < 16; i++) { cam.position.set(...v.pos); cam.lookAt(...v.at); cam.updateMatrixWorld(); R.render(1 / 60, g.time); }
  const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  images[v.name] = c.toDataURL('image/jpeg', 0.92);
}
void was;
return { images, tier, views: views.map((v) => v.name) };
