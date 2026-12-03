// [isl3] Volcano Island: nothing may stand above the road. In the page (?map=island&dev&mute):
//   const C = await import('/dev/island_check.js'); const r = await C.check(); r.summary
// Walks the lap every ds metres across the paved width plus a margin (centre line, edges, the shoulder) and reports
//   terrain: points where the terrain height is above the road surface (terrain.height, the baked ground the mesh is drawn from)
//   props:   vertices of every prop dressIsland placed (level.islandProps) that sit inside the road corridor between the road
//            surface and 2.5 m above it (a rock poking through the tarmac, a slab over the edge, a palm trunk on the line)
//   meshes:  the same for every other static mesh in the scene that is not the road itself (the jetty, kit boxes); foliage
//            (alpha cards, leaves) hanging over the edge is not counted
// Each list is grouped into runs of road ({ s0, s1, side, worst, what }). Nothing here plays audio.
import * as THREE from 'three';

const g = () => window.__game;
function runs(hits, gap = 6) {
  hits.sort((a, b) => a.s - b.s); const out = [];
  for (const h of hits) { const r = out[out.length - 1]; if (r && h.s - r.s1 <= gap && r.what === h.what) { r.s1 = h.s; if (h.dy > r.worst) { r.worst = h.dy; r.t = h.t; } r.n++; } else out.push({ s0: h.s, s1: h.s, t: h.t, worst: h.dy, what: h.what, n: 1 }); }
  for (const r of out) { r.s0 = Math.round(r.s0); r.s1 = Math.round(r.s1); r.t = +r.t.toFixed(1); r.worst = +r.worst.toFixed(2); }
  return out;
}
export async function check({ margin = 0.6, step = 0.5, tol = 0.02, props = true, meshes = true } = {}) {
  const G = g(), L = G.level, road = L.road, tr = L.track, T = L.terrain, ds = tr.ds;
  const i0 = road.loop ? road.ia : Math.round(road.sStart / ds), i1 = road.loop ? road.ib : Math.round(road.sFinish / ds);
  const rel = (s) => { const d = s - road.sLine, Lp = road.lapLength || 1e9; return road.loop ? ((d % Lp) + Lp) % Lp : d; };
  const sf = {}, tHits = [];
  // ---- terrain against the road, across the paved width and the margin beyond it
  for (let i = i0; i < i1; i++) {
    const s = i * ds, rw = road.rw[i];
    for (let t = -rw - margin; t <= rw + margin + 1e-6; t += step) {
      const p = road.pose(s, t, {}), y = road.surface(p.x, p.z, s, sf).y, h = T.height(p.x, p.z);
      if (Math.abs(t) > rw && !sf.onRoad) { const yr = tr.py[i] + road.lift[i] - t * Math.tan(road.bank[i]); if (h > yr + tol) tHits.push({ s: rel(s), t, dy: h - yr, what: 'terrain (shoulder)' }); continue; }
      if (h > y + tol) tHits.push({ s: rel(s), t, dy: h - y, what: 'terrain' });
    }
  }
  // ---- vertices of placed props and static meshes inside the corridor
  const pHits = [], A = await import('/src/drift/assets.js'), q = {}, v = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const near = (x, z, r) => { tr.project(x, z, -1, q); return q.d < r; };
  const test = (x, y, z, what) => {
    tr.project(x, z, -1, q); const s = q.s, sr = road.surface(x, z, s, sf);
    const i = Math.max(0, Math.min(road.n - 2, Math.floor(s / ds))), rw = road.rw[i];
    if (Math.abs(sf.t) > rw + margin) return;
    if (y > sr.y + tol && y < sr.y + 2.5) pHits.push({ s: rel(s), t: sf.t, dy: y - sr.y, what });
  };
  if (props) for (const { name, list } of L.islandProps || []) {
    const parts = await A.loadPropMeshes(name).catch(() => []); if (!parts.length) continue;
    let rad = 0; for (const p of parts) { p.geometry.computeBoundingSphere(); rad = Math.max(rad, p.geometry.boundingSphere.center.length() + p.geometry.boundingSphere.radius); }
    for (const c of list) {
      const sc = c[4] || 1; if (!near(c[0], c[2], rad * sc + 9)) continue;
      M.compose(S3.set(c[0], c[1], c[2]), Q.setFromAxisAngle(UP, c[3] || 0), v.set(sc, sc, sc));
      for (const p of parts) { const a = p.geometry.attributes.position; for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k).applyMatrix4(M); test(v.x, v.y, v.z, name); } }
    }
  }
  if (meshes) {
    const skip = new Set(); road.group.traverse((o) => skip.add(o));
    L.root.updateMatrixWorld(true);
    L.root.traverse((o) => {
      if (!o.isMesh || skip.has(o) || o.isSprite || !o.geometry || !o.geometry.attributes.position) return;
      if (/^kit:/.test(o.parent && o.parent.name || '') && o.isInstancedMesh && o.parent.name !== 'kit:boxes') return;   // chunked props: covered by islandProps
      if (o.geometry.attributes.position.count > 200000 || o.material && (o.material.transparent || o.material.alphaTest > 0 || /leaf|grass|card|frond|foliage/i.test(o.material.name || ''))) return;   // foliage may hang over the edge
      if (o.name === 'terrain' || /terrain|water|sea|sky/i.test(o.name)) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius > 1500) return;   // the terrain clipmap (heights come from the shader: covered by the terrain test) and the sea
      const a = o.geometry.attributes.position, n = o.isInstancedMesh ? o.count : 1, IM = new THREE.Matrix4();
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      for (let j = 0; j < n; j++) {
        M.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(j, IM); M.multiply(IM); }
        v.copy(o.geometry.boundingSphere.center).applyMatrix4(M); if (!near(v.x, v.z, o.geometry.boundingSphere.radius * M.getMaxScaleOnAxis() + 9)) continue;
        for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k).applyMatrix4(M); test(v.x, v.y, v.z, 'mesh:' + (o.name || o.parent && o.parent.name || '?')); }
      }
    });
  }
  const terrain = runs(tHits), propRuns = runs(pHits);
  return { summary: { lap: road.lapLength, terrainRuns: terrain.length, terrainWorst: Math.max(0, ...terrain.map((r) => r.worst)), propRuns: propRuns.length, propWorst: Math.max(0, ...propRuns.map((r) => r.worst)) }, terrain, props: propRuns };
}
