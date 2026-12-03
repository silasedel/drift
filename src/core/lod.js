// [perf] Level-of-detail helpers shared by the prop kit (src/drift/dress_kit.js) and the scatter (src/run/scatter.js).
import * as THREE from 'three';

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
