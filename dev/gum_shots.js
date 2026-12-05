// [gum] Look-dev stills of Mount Koora's gum trees, run through dev/run_page.mjs (muted headless; take /tmp/dw_headless.lock first):
//   node dev/run_page.mjs outback dev/gum_shots.js 5307      window.__gumTag (set by a wrapper) prefixes the names (before / after)
// Saves dev/shots/gum_<tag>_*.jpg: a close-up of the nearest trunk solid to a few course points (camera 9-14 m off, looking up
// into the crown), trackside chase views, the top section, a wide look over the woodland. Returns the forest stats.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; W.play();
const tag = window.__gumTag || 'x';
const save = async (name, w = 1280) => { g.renderer.render(0.016, g.time); const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const r = await fetch('/__shot?name=gum_' + tag + '_' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return r.ok ? name : 'fail'; };
const T = g.level.terrain, r = g.level.road, tr = g.level.track;
const settle = (s) => { g.level.focusS = s; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(s, true); if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera); for (let i = 0; i < 10; i++) g.renderer.render(0.016, g.time); };
const camAt = (x, y, z, tx, ty, tz, fov, s) => { g.camera.position.set(x, y, z); g.camera.up.set(0, 1, 0); g.camera.lookAt(tx, ty, tz); g.camera.fov = fov; settle(s); };
const look = async (name, s, t, up, s2, t2, up2, fov = 55) => { const a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {}); camAt(a.x, tr.y(r.sStart + s) + up, a.z, b.x, tr.y(r.sStart + s2) + up2, b.z, fov, r.sStart + s); return save(name); };
const trunks = (g.level.solids || []).filter((o) => o.r > 0.12 && o.r < 0.9 && !o.rigid && !o.breakaway && o.x !== undefined);
const nearTrunk = (x, z, minD = 9) => { let best = null, bd = 1e9; for (const o of trunks) { const d = Math.hypot(o.x - x, o.z - z); if (d > minD && d < bd) { bd = d; best = o; } } return best; };
const out = { forest: g.level.natForest, outback: g.level.natOutback && { ...g.level.natOutback, circuit: undefined, far: undefined }, trunks: trunks.length, shots: [] };
const only = (window.__gumShots || '').split(',').filter(Boolean), want = (n) => !only.length || only.includes(n);
// close-ups: from the road edge to the nearest trunk solid, camera at 1.7 m looking at the crown base
for (const [n, s0] of [['close_a', 700], ['close_b', 1500], ['close_c', 3300]]) {
  if (!want(n)) continue;
  const p = r.pose(r.sStart + s0, 0, {}), o = nearTrunk(p.x, p.z, 6); if (!o) continue;
  const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), k = Math.max(0, (d - 11) / d), cx = p.x + dx * k, cz = p.z + dz * k, gy = T.height(o.x, o.z);
  camAt(cx, T.height(cx, cz) + 1.7, cz, o.x, gy + 6.5, o.z, 60, p.s); out.shots.push(await save(n));
}
const list = [['chase_climb', 900, 0], ['chase_top', 2300, 0], ['chase_desc', 3600, 0]];
for (const [n, s, t] of list) { if (!want(n)) continue; W.at(s, t, 18); W.drive(0.6, () => ({ throttle: 0.3 })); for (let i = 0; i < 4; i++) g.renderer.render(0.016, g.time); out.shots.push(await save(n)); }
out.koalas = g.level.natKoalas;
for (const [i, k] of (g.level.natKoalas || []).entries()) {   // a camera on the koala's facing side, 6 m off, at eye height over the ground
  const n = 'koala_' + i; if (!want(n) && !(only.includes('koalas'))) continue;
  const d = k.name === 'ground' ? 4 : 6.5, cx = k.x + Math.sin(k.yaw) * d, cz = k.z + Math.cos(k.yaw) * d, gy = T.height(cx, cz) + 1.6;
  camAt(cx, Math.max(gy, k.y - 2), cz, k.x, k.y + 0.4, k.z, k.name === 'ground' ? 40 : 28, tr.project(k.x, k.z, -1, {}).s); out.shots.push(await save(n));
}
if (want('wood')) out.shots.push(await look('wood', 700, -14, 2.5, 760, -40, 6, 60));
if (want('top')) out.shots.push(await look('top', 2380, 0, 4, 2460, 0, 3, 60));
if (want('wide')) out.shots.push(await look('wide', 200, 40, 14, 1700, 0, 70, 55));
if (want('slope')) out.shots.push(await look('slope', 1720, 0, 2, 1840, -30, 12, 60));
return out;
