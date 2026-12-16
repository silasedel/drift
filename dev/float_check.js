// [float] Does the ground the car rides on match the ground that is drawn? (dev/render_bench.mjs --script, body of an async
// function, MAP = map id.) Every 12 m along the course, both sides, at distances past the road's edge the car can reach (no
// barrier or solid wall in between): physics height (road.surface) less the highest drawn surface under a car there (the baked
// terrain or a solid mesh). Reports points where a wheel would hang more than 12 cm over it or sink more than 12 cm into it.
const g = window.__game, L = g.level, road = L.road, tr = L.track, T = L.terrain, THREE = await import('/node_modules/three/build/three.module.js').catch(() => null) || window.THREE;
const ds = [0.3, 0.8, 1.3, 1.7, 2.1, 2.5, 3.2, 4.5, 6.5, 9, 13, 18, 26], S = {}, P = {};
// solid drawn meshes near the course (not the car, glass, foliage, cards, water, sky)
const ms = []; L.root.updateMatrixWorld(true);
const bad = /grass|fern|leaf|tree|card|impostor|palm|bush|flower|water|sea|cloud|mist|fog|smoke|glow|beam|sky|far|shadow|petal|bird|wire|cable|skid|caster|decal|puddle/i;
L.root.traverseVisible((o) => {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o === (T && T.mesh) || !o.geometry.attributes.position) return;
  let n = ''; for (let x = o; x && x !== L.root; x = x.parent) n += (x.name || '') + '<'; const m = Array.isArray(o.material) ? o.material[0] : o.material;
  if (bad.test(n) || (m && (m.transparent || m.alphaTest > 0 || bad.test(m.name || '')))) return;
  if (T && T.mesh && T.mesh.children.includes(o)) return;
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
  ms.push([o, b, n]);
});
// triangles binned in 4 m cells: a vertical ray by hand, no raycaster over million-triangle meshes
const C = 4, grid = new Map(), pts = [], half = [];
const s0 = road.sStart, s1 = road.sFinish;
for (let s = s0 + 5; s < s1 - 5; s += 12) for (const sd of [-1, 1]) {
  const i = Math.round(s / road.ds), rw = road.rw[i], segs = []; road.segments(i, (ax, az, bx, bz, nx, nz, curb) => { if (!curb) segs.push([ax, az, bx, bz]); }, 24);
  const p0 = road.pt(i, sd * rw * 0.9, 0, {});
  for (const d of ds) {
    const p = road.pt(i, sd * (rw + d), 0, {}), x = p.x, z = p.z; let cut = false;
    for (const [ax, az, bx, bz] of segs) { const r = (x - p0.x) * (bz - az) - (z - p0.z) * (bx - ax); if (Math.abs(r) < 1e-9) continue; const t = ((ax - p0.x) * (bz - az) - (az - p0.z) * (bx - ax)) / r, u = ((ax - p0.x) * (z - p0.z) - (az - p0.z) * (x - p0.x)) / r; if (t > 0 && t < 1 && u >= 0 && u <= 1) { cut = true; break; } }
    if (cut) break;
    road.surface(x, z, s, S); if (S.hole) continue; pts.push({ s, sd, d, x, z, y: S.y, road: road.pt(i, 0, 0, {}).y, kind: S.kind, on: S.onRoad, top: T ? T.height(x, z) : -1e9, name: 'terrain' });
  }
}
for (const p of pts) { const k = Math.floor(p.x / C) + ',' + Math.floor(p.z / C); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
for (const [o, bb, n] of ms) {
  const pos = o.geometry.attributes.position, ix = o.geometry.index, N = ix ? ix.count : pos.count, M = o.matrixWorld;
  for (let k = 0; k + 2 < N; k += 3) {
    a.fromBufferAttribute(pos, ix ? ix.getX(k) : k).applyMatrix4(M); b.fromBufferAttribute(pos, ix ? ix.getX(k + 1) : k + 1).applyMatrix4(M); c.fromBufferAttribute(pos, ix ? ix.getX(k + 2) : k + 2).applyMatrix4(M);
    const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z); if ((x1 - x0) * (z1 - z0) > 40000) continue;
    const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(det) < 1e-7) continue;
    for (let gx = Math.floor(x0 / C); gx <= Math.floor(x1 / C); gx++) for (let gz = Math.floor(z0 / C); gz <= Math.floor(z1 / C); gz++) { const q = grid.get(gx + ',' + gz); if (!q) continue;
      for (const p of q) { const u = ((b.z - c.z) * (p.x - c.x) + (c.x - b.x) * (p.z - c.z)) / det, v = ((c.z - a.z) * (p.x - c.x) + (a.x - c.x) * (p.z - c.z)) / det; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        const y = u * a.y + v * b.y + (1 - u - v) * c.y; if (y > p.top && y < p.y + 0.25) { p.top = y; p.name = n.slice(0, 60); } } }
  }
}
const fl = pts.filter((p) => p.y - p.top > 0.12), sink = pts.filter((p) => p.top - p.y > 0.12), by = {}, f2 = (q) => +q.toFixed(2);
for (const p of fl) { const k = p.d; const B = by[k] || (by[k] = [0, 0]); B[0]++; B[1] = Math.max(B[1], f2(p.y - p.top)); }
const runs = []; for (const p of fl.slice().sort((q, w) => (w.y - w.top) - (q.y - q.top))) { if (runs.length >= 14) break; if (runs.some((r) => Math.abs(r.s - p.s) < 60 && r.sd === p.sd)) continue; runs.push({ s: Math.round(p.s - s0), sd: p.sd, d: p.d, gap: f2(p.y - p.top), under: p.name, kind: p.kind }); }
return { fallOff: !!road.opts.fallOff, pts: pts.length, floating: fl.length, sunk: sink.length, meshes: ms.length, byDist: by, worst: runs, sinkWorst: sink.sort((q, w) => (w.top - w.y) - (q.top - q.y)).slice(0, 4).map((p) => ({ s: Math.round(p.s - s0), sd: p.sd, d: p.d, by: f2(p.top - p.y), name: p.name })) };
