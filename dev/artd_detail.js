// [artd] close views of single features (sheep, falls, footbridge, borgo): node dev/artd_multi.mjs with script dev/artd_detail.js
// opts: { tag }. Saves dev/shots/artd_<map>_<tag>_<name>.jpg
const W = (await import('/dev/wave.js')).W; await W.ready(); W.play();
const g = W.g, R = g.renderer, L = g.level, tr = L.track, road = L.road, T = L.terrain;
try { R.applyQuality('high'); R.q.pixelRatio = 1; R.resize(); L.setupShadows && L.setupShadows(R.q); } catch (e) {}
let o = {}; try { o = JSON.parse(localStorage.getItem('artd') || '{}'); } catch (e) {}
const tag = o.tag || 'd', id = g.mapId, out = [];
const lookW = async (name, a, b, fov = 50) => {
  const q = tr.project(a[0], a[2], -1, {}); L.focusS = q.s; W.at(q.s - road.sStart, 0, 0);
  g.camera.position.set(a[0], a[1], a[2]); g.camera.up.set(0, 1, 0); g.camera.lookAt(b[0], b[1], b[2]); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(q.s, true); if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera);
  out.push(await W.shot(`artd_${id}_${tag}_${name}`));
};
if (id === 'highland') {
  const sh = L._hlSheep || [];
  for (let k = 0; k < Math.min(2, sh.length); k++) { const [x, y, z] = sh[k], a = 0.8 + k; await lookW('sheep' + k, [x + Math.cos(a) * 7, y + 1.6, z + Math.sin(a) * 7], [x, y + 0.6, z], 45); }
  const F = L._hlFalls || [];
  if (F.length) { const m = F[Math.floor(F.length * 0.45)], e = F[F.length - 1], dx = e[0] - m[0], dz = e[2] - m[2], d = Math.hypot(dx, dz) || 1;
    await lookW('falls', [e[0] + dx / d * 90, Math.max(T.height(e[0] + dx / d * 90, e[2] + dz / d * 90), m[1] - 40) + 12, e[2] + dz / d * 90], [m[0], m[1], m[2]], 50);
    { let k = 1, best = -1; for (let i = 1; i < F.length - 1; i++) { const st = (F[i - 1][1] - F[i + 1][1]) / (Math.hypot(F[i + 1][0] - F[i - 1][0], F[i + 1][2] - F[i - 1][2]) || 1); if (st > best) { best = st; k = i; } }
      const a = F[k], q = tr.project(a[0], a[2], -1, {}), p = road.pose(q.s, 0, {}), dx = a[0] - p.x, dz = a[2] - p.z, d = Math.hypot(dx, dz) || 1, c = [p.x + dx / d * Math.max(0, d - 70), 0, p.z + dz / d * Math.max(0, d - 70)];
      c[1] = Math.max(T.height(c[0], c[2]), tr.y(q.s)) + 3; out.push(JSON.stringify({ k, n: F.length, steep: +best.toFixed(2), d: Math.round(d) }));
      await lookW('falls_close', c, [a[0], a[1], a[2]], 45); await lookW('falls_fromroad', [p.x, tr.y(q.s) + 1.6, p.z], [a[0], a[1], a[2]], 55); }
    const qe = tr.project(e[0], e[2], -1, {}); for (const [n, ds] of [['falls_road', -50], ['falls_road2', 30]]) { const p = road.pose(qe.s + ds, 0, {}); await lookW(n, [p.x, tr.y(qe.s + ds) + 1.6, p.z], [m[0], m[1], m[2]], 55); } }
}
if (id === 'outback') {
  const fb = L.natOutback && L.natOutback.footbridge;
  if (fb) { for (const [n, ds, up] of [['bridge_near', -40, 1.5], ['bridge_far', -110, 1.6], ['bridge_air', -60, 22]]) { const p = road.pose(fb + ds, 0, {}), b = road.pose(fb, 0, {}); await lookW(n, [p.x, tr.y(fb + ds) + up, p.z], [b.x, tr.y(fb) + 5, b.z], 55); } }
  // gums at the top: from the road toward the trees behind the wall
  const tops = (tr.tags || []).filter((t) => t.tag === 'top');
  if (tops.length) { const s = (tops[0].s0 + tops[0].s1) / 2, p = road.pose(s, 0, {}), q = road.pose(s + 25, (tr.val('rw', s) + 9), {}); await lookW('gums_top', [p.x, tr.y(s) + 1.4, p.z], [q.x, tr.y(s) + 4, q.z], 60); }
}
if (id === 'vine') {
  const bg = (tr.tags || []).filter((t) => t.tag === 'borgo');
  out.push(JSON.stringify({ steep: L._artdSteep || 0, far: L.vineStats && L.vineStats.farRows, slope: L.vineStats && L.vineStats.borgoSlope, olives: L.vineStats && L.vineStats.olives }));
  if (bg.length) { const s = (bg[0].s0 + bg[0].s1) / 2; await W.look(`artd_vine_${tag}_borgo`, s - road.sStart - 30, 0, 1.3, s - road.sStart + 10, (bg[0].seg.turn < 0 ? -1 : 1) * 60, 14, 60); out.push('borgo'); }
}
if (id === 'pg') {
  for (const [n, s, t, up, s2, t2, up2] of [['pad_low', 120, -20, 1.4, 400, -40, 0], ['pad_mid', 380, 60, 1.4, 620, -30, 0], ['pad_air', 200, -100, 40, 520, 0, 0]]) { await W.look(`artd_pg_${tag}_${n}`, s, t, up, s2, t2, up2, 60); out.push(n); }
}
return { id, out };
