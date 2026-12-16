// [float] Where is there nothing drawn between the asphalt and the barrier? (dev/render_bench.mjs --script.) Every 2 m, both
// sides, from the road's edge to the barrier line: the car's ground (road.surface) less the highest solid surface drawn there
// (terrain, meshes, instances). Spans with more than 0.3 m of air under a wheel come back as [s0, s1, side] for the map's
// road.deckMargins (road.js buildDeckMargins draws a concrete deck edge there and makes it the car's ground).
const W = (await import('/dev/wave.js')).W, g = window.__game, L = g.level, road = L.road, tr = L.track, T = L.terrain, THREE = await import('/node_modules/three/build/three.module.js');
const C = 3, grid = new Map(), pts = [], S = {}, ds = road.ds, q = {};
const ia = road.loop ? road.ia : Math.round(road.sStart / ds), ib = road.loop ? road.ib : Math.round(road.sFinish / ds);
for (let i = ia; i <= ib; i += Math.max(1, Math.round(2 / ds))) for (const sd of [-1, 1]) {
  const R = road.rails[sd < 0 ? 0 : 1]; if (!R) continue; road.pt(i, 0, 0, q); if (road.inHole && road.inHole(i * ds, 0)) continue;
  const reach = Math.hypot(R[i * 2] - q.x, R[i * 2 + 1] - q.z) - road.rw[i] - 0.08;
  for (let d = 0.3; d <= Math.min(reach, 3); d += 0.3) { const p = road.pt(i, sd * (road.rw[i] + d), 0, {}); road.surface(p.x, p.z, i * ds, S); if (S.hole) continue; pts.push({ i, sd, d, x: p.x, z: p.z, y: S.y, top: T ? T.height(p.x, p.z) : -1e9 }); }
}
for (const p of pts) { const k = Math.floor(p.x / C) + ',' + Math.floor(p.z / C); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
const bad = /grass|fern|leaf|leaves|tree|card|impostor|palm|bush|flower|water|sea$|cloud|mist|fog|smoke|glow|beam|sky|shadow|petal|bird|wire|cable|skid|caster|decal|puddle|reservoir|river|lava|halo|road_patch/i;
const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), sph = new THREE.Sphere(), IM = new THREE.Matrix4(), M = new THREE.Matrix4();
const hit = (geo, M) => { const pos = geo.attributes.position, ix = geo.index, N = ix ? ix.count : pos.count;
  for (let k = 0; k + 2 < N; k += 3) { a.fromBufferAttribute(pos, ix ? ix.getX(k) : k).applyMatrix4(M); b.fromBufferAttribute(pos, ix ? ix.getX(k + 1) : k + 1).applyMatrix4(M); c.fromBufferAttribute(pos, ix ? ix.getX(k + 2) : k + 2).applyMatrix4(M);
    const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z); if ((x1 - x0) * (z1 - z0) > 40000) continue;
    const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(det) < 1e-7) continue;
    for (let gx = Math.floor(x0 / C); gx <= Math.floor(x1 / C); gx++) for (let gz = Math.floor(z0 / C); gz <= Math.floor(z1 / C); gz++) { const Q = grid.get(gx + ',' + gz); if (!Q) continue;
      for (const p of Q) { const u = ((b.z - c.z) * (p.x - c.x) + (c.x - b.x) * (p.z - c.z)) / det, v = ((c.z - a.z) * (p.x - c.x) + (a.x - c.x) * (p.z - c.z)) / det; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        const y = u * a.y + v * b.y + (1 - u - v) * c.y; if (y > p.top && y < p.y + 0.35) p.top = y; } } } };
const near = (s) => { const R = Math.ceil(s.radius / C); if (R > 40) return true; const gx = Math.floor(s.center.x / C), gz = Math.floor(s.center.z / C); for (let x = gx - R; x <= gx + R; x++) for (let z = gz - R; z <= gz + R; z++) if (grid.has(x + ',' + z)) return true; return false; };
// the chunked sets only hold what is near the camera: walk the course and read them every 60 m
const doMesh = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material; let n = ''; for (let x = o; x && x !== L.root; x = x.parent) n += (x.name || '') + '<';
  if (bad.test(n) || (m && (m.transparent || m.alphaTest > 0 || bad.test(m.name || ''))) || o === (T && T.mesh)) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  if (!o.isInstancedMesh) { sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (near(sph)) hit(o.geometry, o.matrixWorld); return; }
  const key = o.geometry.uuid; for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, IM); M.multiplyMatrices(o.matrixWorld, IM); const id = key + M.elements[12].toFixed(1) + ',' + M.elements[14].toFixed(1) + ',' + M.elements[13].toFixed(1); if (seen.has(id)) continue; seen.add(id); sph.copy(o.geometry.boundingSphere).applyMatrix4(M); if (sph.radius > 0.2 && sph.radius < 60 && near(sph)) hit(o.geometry, M); } };
const seen = new Set(), all = []; L.root.updateMatrixWorld(true); L.root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && o.geometry && o.geometry.attributes.position && !(T && T.mesh && T.mesh.children.includes(o))) all.push(o); });
for (const o of all) if (o.visible || o.isInstancedMesh) doMesh(o);
const inst = all.filter((o) => o.isInstancedMesh); for (let s = 0; s < road.sFinish - road.sStart; s += 60) { W.at(s, 0, 0); W.step(1); for (const o of inst) if (o.visible && o.count) doMesh(o); }
const spans = [], fl = {}; for (const p of pts) if (p.y - p.top > 0.3) { const k = p.sd + ':' + p.i; fl[k] = Math.max(fl[k] || 0, p.y - p.top); }
for (const sd of [-1, 1]) { const I = Object.keys(fl).filter((k) => k.startsWith(sd + ':')).map((k) => +k.split(':')[1]).sort((x, y) => x - y); let r = null;
  for (const i of I) { if (r && i * ds - r[1] <= 8) { r[1] = i * ds; r[3] = Math.max(r[3], fl[sd + ':' + i]); r[4]++; } else { if (r) spans.push(r); r = [i * ds, i * ds, sd, fl[sd + ':' + i], 1]; } } if (r) spans.push(r); }
return { pts: pts.length, start: road.sStart, spans: spans.map((r) => [Math.round(r[0]), Math.round(r[1]), r[2], +r[3].toFixed(2), r[4]]) };
