// [trample] page script for dev/water_run.mjs-style runners (dev/trample_run.mjs): drive the car along the verge, off the
// tarmac, through the grass, and grab the same frames with the interaction on and off (TRAMPLE.uTrOn / uTrWin): the
// chase cam mid-pass, a low view beside the car, and the trail it leaves (from behind, a few seconds later).
// Options (globalThis.__tr): tries (s fractions), kmh, q (quality), secs.
const O = { tries: [0.12, 0.22, 0.35, 0.48, 0.6, 0.72, 0.85], kmh: 30, q: 'medium', secs: 3.2, ...(globalThis.__tr || {}) };
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer; R.applyQuality(O.q); if (R.drs) R.drs.on = false;
const { TRAMPLE } = await import('/src/drift/fx/trample.js');
const road = g.level.road, tr = g.level.track, out = {};
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.9); };
const cam = g.camera, saveCam = () => ({ p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov });
const restoreCam = (c) => { cam.position.copy(c.p); cam.quaternion.copy(c.q); cam.fov = c.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
const lookAt = (x, y, z, tx, ty, tz, fov = 50) => { cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
const ab = (key) => {   // the frame with the interaction, then without it
  R.render(1 / 60, g.time); out[key] = grab();
  const on = TRAMPLE.uTrOn.value, w = TRAMPLE.uTrWin.value.w; TRAMPLE.uTrOn.value = 0; TRAMPLE.uTrWin.value.w = 0;
  R.render(1 / 60, g.time); out[key + '_OFF'] = grab(); TRAMPLE.uTrOn.value = on; TRAMPLE.uTrWin.value.w = w;
};
const S0 = road.sStart, V = O.kmh / 3.6;
// ---- where the plants are: every scatter instance of a plant key (grass / shrub / fern / sage ...) and Highland's moor
const pts = [], _m = new (g.level.scene.matrixWorld.constructor)();
if (g.level.scatter && g.level.scatter.keys) for (const k of g.level.scatter.keys.values()) {
  if (!/grass|shrub|fern|bush|sage|plant|heath|weed|flora/i.test(k.id)) continue;
  for (const ch of k.chunks) { const L = ch.list || ch.data; if (!L) continue; for (let i = 0; i < L.length; i += 19) pts.push(L[i + 12], L[i + 14]); }
}
g.level.scene.traverse((o) => { if (o.isInstancedMesh && /moor|heather|bracken|grass|fern|shrub/i.test(o.name || '')) for (let i = 0; i < o.count; i += 1) { o.getMatrixAt(i, _m); pts.push(_m.elements[12], _m.elements[14]); } });
// candidate lines: from a plant 1.5-6 m off the tarmac, 14 m along the road: the most plants within 1.2 m of the line
const S = {}; let best = null;
for (let j = 0; j < pts.length; j += 2 * Math.max(1, Math.floor(pts.length / 2 / 1500))) {
  road.nearest(pts[j], g.level.terrain && g.level.terrain.height ? g.level.terrain.height(pts[j], pts[j + 1]) : 0, pts[j + 1], 0, S); const rw = (tr.val ? tr.val('rw', S.s) : 5) || 5, ad = Math.abs(S.t) - rw;   // the whole course (an unhinted project() is garbage)
  if (!(ad > 1.5 && ad < 6) || S.s < S0 + 30) continue;
  let c = 0; const a = road.pose(S.s, S.t, {}), b = road.pose(S.s + 14, S.t, {}), ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez;
  for (let i = 0; i < pts.length; i += 2) { const px = pts[i] - a.x, pz = pts[i + 1] - a.z, u = (px * ex + pz * ez) / l2; if (u < 0 || u > 1) continue; const dx = px - ex * u, dz = pz - ez * u; if (dx * dx + dz * dz < 1.44) c++; }
  if (!best || c > best.c) best = { s: S.s, t: S.t, c };
}
out.plants = pts.length / 2; out.best = best && { s: Math.round(best.s - S0), t: +best.t.toFixed(1), plants: best.c };
console.log('[trample]', g.mapId, 'plants', pts.length / 2, JSON.stringify(out.best));
if (best) {
  const s0 = best.s - 10, tC = best.t, side = Math.sign(tC) || 1;
  const p0 = road.pose(s0, tC, {}); g.veh.reset(p0.x, p0.z, p0.h, V); g.veh.hintS = s0; g.cam.init = false;
  const orig = g.input.update; let shot = false;
  g.input.update = function () { const v = g.veh, q = road.pose(v.hintS + 6 + v.speed * 0.4, tC, {}), want = Math.atan2(q.x - v.x, q.z - v.z), e = Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h)), st = this.state;
    st.steer = Math.max(-1, Math.min(1, -e * 2.2)); st.throttle = v.speed < V ? 0.7 : 0.1; st.brake = 0; st.handbrake = 0; st.clutch = false; st.digital = false; st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st; };
  for (let i = 0; i < O.secs * 60; i++) {
    g.step(1 / 60);
    if (!shot && g.veh.hintS > best.s + 2) {
      shot = true; ab('chase');
      const v = g.veh, c = saveCam(), sh = Math.sin(v.h), ch = Math.cos(v.h), rx = -ch * side, rz = sh * side, TH = (x, z) => (g.level.terrain && g.level.terrain.height ? g.level.terrain.height(x, z) : v.y);   // from the outer side, ahead of the car, at the ground's own height
      const cx = v.x + rx * 3.0 + sh * 3.2, cz = v.z + rz * 3.0 + ch * 3.2;
      lookAt(cx, TH(cx, cz) + 0.9, cz, v.x - sh * 0.3, TH(v.x, v.z) + 0.35, v.z - ch * 0.3, 55); ab('side'); restoreCam(c);
      out.surf = (v.surf || []).join(',');
    }
  }
  g.input.update = orig;
  g.veh.reset(g.veh.x, g.veh.z, g.veh.h, 0); for (let i = 0; i < 20; i++) g.step(1 / 60);
  const c = saveCam(), a = road.pose(best.s - 6, tC + side * 1.2, {}), b = road.pose(best.s + 8, tC, {}), TH = (x, z) => (g.level.terrain && g.level.terrain.height ? g.level.terrain.height(x, z) : 0);
  lookAt(a.x, TH(a.x, a.z) + 1.7, a.z, b.x, TH(b.x, b.z), b.z, 55); ab('trail'); restoreCam(c);
}
out.trWin = TRAMPLE.uTrWin.value.toArray().map((x) => +x.toFixed(1));
return out;
