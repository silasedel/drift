// [perf] Level-of-detail helpers shared by the prop kit (src/drift/dress_kit.js) and the scatter (src/run/scatter.js).
import * as THREE from 'three';

/** [perf2] A far version of a card plant: keeps `keep` of its cards (connected pieces), each grown about its own center so the
 *  plant keeps its bulk. For alpha-cut shrubs, where vertex clustering would tear the cards apart. */
export function thinCards(geo, keep = 0.3, grow = 1.6) {
  const P = geo.attributes.position, n = P.count, I = geo.index ? geo.index.array : Uint32Array.from({ length: n }, (_, i) => i), par = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let t = 0; t < I.length; t += 3) { const a = find(I[t]); par[find(I[t + 1])] = a; par[find(I[t + 2])] = a; }
  const cards = new Map(); for (let i = 0; i < n; i++) { const r = find(i); (cards.get(r) || cards.set(r, []).get(r)).push(i); }
  if (cards.size < 8) return geo;
  const g = geo.clone(), Q = g.attributes.position, on = new Uint8Array(n); let k = 0, acc = 0;
  for (const v of cards.values()) { k++; acc += keep; if (acc < 1) continue; acc -= 1; let x = 0, y = 0, z = 0; for (const i of v) { x += P.getX(i) / v.length; y += P.getY(i) / v.length; z += P.getZ(i) / v.length; }
    for (const i of v) { on[i] = 1; Q.setXYZ(i, x + (P.getX(i) - x) * grow, Math.max(0, y + (P.getY(i) - y) * grow), z + (P.getZ(i) - z) * grow); } }
  const J = []; for (let t = 0; t < I.length; t += 3) if (on[I[t]]) J.push(I[t], I[t + 1], I[t + 2]);
  g.setIndex(J); g.computeBoundingSphere(); return g;
}
export const triCount = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
/** [perf] A cheap far version of a mesh by vertex clustering: vertices snap to a grid sized so about `target` triangles remain, each
 *  cell keeps the average position and normal (uv of its first vertex), triangles that collapse are dropped. Good enough for rocks and
 *  scans seen from 100 m+; texture seams smear a little, which does not show at that distance. */
export function clusterLod(geo, target) {
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, I = geo.index ? geo.index.array : null, nt = I ? I.length / 3 : P.count / 3;
  if (nt <= target) return geo;
  let area = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < nt; t++) { const i0 = I ? I[t * 3] : t * 3, i1 = I ? I[t * 3 + 1] : t * 3 + 1, i2 = I ? I[t * 3 + 2] : t * 3 + 2; a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1).sub(a); c.fromBufferAttribute(P, i2).sub(a); area += b.cross(c).length() / 2; }
  let cell = Math.sqrt(area / Math.max(1, target / 2));   // a cell ~ one vertex, ~two triangles per vertex on a surface
  for (let pass = 0; pass < 4; pass++) {
    const map = new Map(), remap = new Int32Array(P.count), pos = [], nrm = [], uv = [], cnt = [];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), key = Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
      let k = map.get(key);
      if (k === undefined) { k = cnt.length; map.set(key, k); cnt.push(0); pos.push(0, 0, 0); nrm.push(0, 0, 0); uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); }
      cnt[k]++; pos[k * 3] += x; pos[k * 3 + 1] += y; pos[k * 3 + 2] += z; if (N) { nrm[k * 3] += N.getX(i); nrm[k * 3 + 1] += N.getY(i); nrm[k * 3 + 2] += N.getZ(i); }
      remap[i] = k;
    }
    const idx = [];
    for (let t = 0; t < nt; t++) { const i0 = remap[I ? I[t * 3] : t * 3], i1 = remap[I ? I[t * 3 + 1] : t * 3 + 1], i2 = remap[I ? I[t * 3 + 2] : t * 3 + 2]; if (i0 !== i1 && i1 !== i2 && i0 !== i2) idx.push(i0, i1, i2); }
    if (idx.length / 3 > target * 1.6 && pass < 3) { cell *= 1.35; continue; }
    for (let k = 0; k < cnt.length; k++) { for (let j = 0; j < 3; j++) pos[k * 3 + j] /= cnt[k]; const l = Math.hypot(nrm[k * 3], nrm[k * 3 + 1], nrm[k * 3 + 2]) || 1; for (let j = 0; j < 3; j++) nrm[k * 3 + j] /= l; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); else g.computeVertexNormals();
    if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeBoundingSphere(); g.userData.lodOf = geo.uuid; return g;
  }
  return geo;
}
