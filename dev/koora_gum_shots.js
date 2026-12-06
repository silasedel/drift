// [koora-gum] Mount Koora gum woodland look-dev and cost: chase views on the climb, the top, the esses, the descent and the plain,
// a high view, close-ups of the nearest trees, and per view the draw calls and triangles of one full frame plus the share of the
// trees (every scatter key of a gum, an impostor or the woodland floor hidden for a second frame). Run through dev/run_page.mjs
// under the headless lock, muted:   node dev/bg_locked.mjs node dev/run_page.mjs outback dev/koora_gum_shots.js <port>
// window.__kgTag names the set (dev/shots/kgum_<tag>_*.jpg); window.__kgShots limits it (comma list of names).
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; W.play();
const tag = window.__kgTag || 'x', only = (window.__kgShots || '').split(',').filter(Boolean), want = (n) => !only.length || only.includes(n);
const R = g.renderer, gl = R.gl, L = g.level, T = L.terrain, r = L.road, tr = L.track, sc = L.trees || L.scatter;
// full resolution, no dynamic resolution (a slow headless GPU drops the render scale to a fraction: alpha-tested leaves turn to blocks)
if (R.drs) R.drs.on = false; if (R.pipe) { R.pipe.autoTimer = false; if (R.pipe.setScale) R.pipe.setScale(1); }
const save = async (name, w = 1280) => { R.render(0.016, g.time); const src = gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const q = await fetch('/__shot?name=kgum_' + tag + '_' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return q.ok ? name : 'fail'; };
const TREE = /gum|imp:|ggum|litter|bark/i;
const cost = () => {   // one frame in full, then the same frame without the tree keys
  const keys = sc && sc.keys ? [...sc.keys.values()].filter((k) => TREE.test(k.id)) : [];
  const frame = () => { gl.info.autoReset = false; gl.info.reset(); R.render(0.016, g.time); const o = { calls: gl.info.render.calls, tris: gl.info.render.triangles }; gl.info.autoReset = true; return o; };
  const all = frame(); const vis = [];
  for (const k of keys) for (const m of [k.mesh0, k.mesh1, k.meshP]) if (m) { vis.push([m, m.visible]); m.visible = false; }
  const bare = frame(); for (const [m, v] of vis) m.visible = v;
  return { calls: all.calls, tris: all.tris, treeCalls: all.calls - bare.calls, treeTris: all.tris - bare.tris };
};
const settle = (s) => { L.focusS = s; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); for (let i = 0; i < 2; i++) { g.time += 0.5; L.update(0.016, g.time, g.camera, g.camera.position.clone()); } sc && sc.update(s, true, g.camera); if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera); for (let i = 0; i < 8; i++) R.render(0.016, g.time); };
const camAt = (x, y, z, tx, ty, tz, fov, s) => { g.camera.position.set(x, y, z); g.camera.up.set(0, 1, 0); g.camera.lookAt(tx, ty, tz); g.camera.fov = fov; settle(s); };
const look = async (name, s, t, up, s2, t2, up2, fov = 55) => { const a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {}); camAt(a.x, tr.y(r.sStart + s) + up, a.z, b.x, tr.y(r.sStart + s2) + up2, b.z, fov, r.sStart + s); const c = cost(); out.shots.push({ name: await save(name), ...c }); };
const out = { res: { pr: R.q && R.q.pixelRatio, scale: R.pipe && R.pipe.scale, w: gl.domElement.width, h: gl.domElement.height }, lap: Math.round(tr.lapLength), tier: R.qualityName, forest: L.natForest, gum: L.natGum || null, tags: (tr.tags || []).map((q) => [q.tag, Math.round(q.s0 - r.sStart), Math.round(q.s1 - r.sStart)]), shots: [] };
// chase views (the game's own chase camera, the car rolling): the climb, the top, the esses, the descent, the plain
const CH = window.__kgChase || [['climb1', 760], ['climb2', 1320], ['top1', 2420], ['top2', 2900], ['esses', 3250], ['desc', 3800], ['plain1', 4600], ['plain2', 5150]];
for (const [n, s] of CH) {
  if (!want(n) && !only.includes('chase')) continue;
  W.at(s, 0, 20); W.drive(0.7, () => ({ throttle: 0.3 })); sc && sc.update(L.focusS || g.veh.hintS, true, g.camera); for (let i = 0; i < 6; i++) R.render(0.016, g.time);
  const c = cost(); out.shots.push({ name: await save(n), s, ...c });
}
// high view over the mountain, and a lower one over the woodland
if (want('high')) await look('high', 900, -500, 420, 2500, 0, 0, 60);
if (want('wood')) await look('wood', 1500, -40, 18, 1700, -120, 0, 60);
// close-ups: from 9-12 m off the nearest trunk to a few course points (where the solids say a tree stands), looking at its crown base
const trunks = (L.solids || []).filter((o) => o.r > 0.1 && o.r < 1.2 && !o.rigid && !o.breakaway && !o.pole && o.x !== undefined);
const nearTrunk = (x, z, minD) => { let best = null, bd = 1e9; for (const o of trunks) { const d = Math.hypot(o.x - x, o.z - z); if (d > minD && d < bd) { bd = d; best = o; } } return best; };
for (const [n, s0] of window.__kgClose || [['close_a', 700], ['close_b', 1500], ['close_c', 3300], ['close_d', 4700]]) {
  if (!want(n) && !only.includes('close')) continue;
  const p = r.pose(r.sStart + s0, 0, {}), o = nearTrunk(p.x, p.z, 6); if (!o) continue;
  const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), k = Math.max(0, (d - 11) / d), cx = p.x + dx * k, cz = p.z + dz * k, gy = T.height(o.x, o.z);
  camAt(cx, T.height(cx, cz) + 1.7, cz, o.x, gy + 5, o.z, 60, p.s); const c = cost(); out.shots.push({ name: await save(n), d: Math.round(Math.hypot(o.x - cx, o.z - cz)), ...c });
}
// the trunk base at a few metres: does it sit in the ground, what lies round it
for (const [n, s0] of window.__kgBase || [['base_a', 1100], ['base_b', 4300]]) {
  if (!want(n) && !only.includes('base')) continue;
  const p = r.pose(r.sStart + s0, 0, {}), o = nearTrunk(p.x, p.z, 6); if (!o) continue;
  const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), k = Math.max(0, (d - 5) / d), cx = p.x + dx * k, cz = p.z + dz * k, gy = T.height(o.x, o.z);
  camAt(cx, T.height(cx, cz) + 1.5, cz, o.x, gy + 0.6, o.z, 55, p.s); out.shots.push({ name: await save(n) });
}
// the woodland floor: what was planted, and each floor key's live instances
const no = L.natOutback || {}; out.floor = { leafMips: no.leafMips, litter: no.litter, barkPiles: no.barkPiles, limbs: no.limbs, keys: sc && sc.keys ? [...sc.keys.values()].filter((k) => /ggum_(litter|barkpile|limb)/.test(k.id)).map((k) => [k.id, k.mesh0 ? k.mesh0.count : -1, k.mesh0 ? k.mesh0.instanceMatrix.count : -1]) : null };
if (want('floor')) {   // looking down at the foot of the nearest gum to a course point, 7 m off and 5 m up
  const p = r.pose(r.sStart + 1100, 0, {}), o = nearTrunk(p.x, p.z, 6);
  if (o) { const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), k = Math.max(0, (d - 7) / d), cx = p.x + dx * k, cz = p.z + dz * k; camAt(cx, T.height(cx, cz) + 5, cz, o.x, T.height(o.x, o.z), o.z, 55, p.s); out.shots.push({ name: await save('floor') }); }
}
return out;
