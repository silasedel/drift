// [karst] what grows on the pillars' faces: shrubs, ferns, gnarled broadleaf trees and pines rooted in the partings and the
// clefts all the way up, leaning out over the drop. Anchors are found on each column shape once (in its own frame) and
// placed with every instance of it near the road; the plants are instanced with a tilt (lean out from the face) and shown
// within a distance of the camera, re-sorted every half second.
import * as THREE from 'three';
import { natR, rng, CROWN_KINDS } from './karst_pillars.js';

const TAU = Math.PI * 2;
// the plants: [prop, share, scale lo, hi, tilt lo, hi (rad), sink (m into the rock)]
export const CLING = [
  ['bush', 0.5, 1.4, 3.0, 0.08, 0.3, 0.45],   // [kveg] upright-ish, rooted deeper (they stood out of the faces at up to 34 deg)
  ['ks_fern', 0.2, 1.8, 3.2, 0.12, 0.45, 0.3],   // [kveg] (tilted out to 69 deg they read as moss stuck out into the air)   // Poly Haven fern_02 clump from the Southline library (Fern 1), 768 px cards
  ['oak', 0.12, 0.3, 0.6, 0.3, 0.9, 0.6],
  ['pine_c', 0.1, 0.35, 0.65, 0.35, 1.0, 0.6],
  ['banyan', 0.08, 0.2, 0.38, 0.25, 0.8, 0.8],   // [karstv6] a fig rooted in the rock (it was the library's European oak)
];
const pickKind = (u) => { let a = 0; for (let k = 0; k < CLING.length; k++) { a += CLING[k][1]; if (u <= a) return k; } return 0; };

// anchors on a column (genome G, radius R, base y0, top yT) in its own frame: [x, y, z, outward bearing, kind, scale, tilt]
export function clingAnchors(G, R, y0, yT, seed, { n = 30, skip = null } = {}) {
  const r = rng(seed), out = [], beds = G.beds.filter(([by, dep]) => dep > 0.25 && y0 + by > y0 + 20 && y0 + by < yT - 8);
  for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
    let y, th, cleft = false;
    const upper = beds.filter((b) => y0 + b[0] > y0 + (yT - y0) * 0.6);
    if (upper.length && r() < 0.45) { const b = upper[Math.floor(r() * upper.length)]; y = y0 + b[0] + b[2] + 0.2; th = r() * TAU; }   // half of them in the upper third: the forest spills down from the crown
    else if (beds.length && r() < 0.75) { const b = beds[Math.floor(r() * beds.length)]; y = y0 + b[0] + b[2] + 0.2; th = r() * TAU; }
    else { cleft = true; y = y0 + 20 + r() * (yT - y0 - 28); th = G.fis.length && r() < 0.6 ? G.fis[Math.floor(r() * G.fis.length)][0] + (r() - 0.5) * 0.05 : r() * TAU; }   // in a cleft
    let kind = pickKind(r()); if (cleft && kind < 2) kind = 2 + Math.floor(r() * 3);   // [kveg] a cleft with no ledge under it roots a tree, not a fern clump or a shrub
    const C = CLING[kind], rr = natR(G, R, th, y, y0, yT) - C[6];
    const x = Math.cos(th) * rr, z = Math.sin(th) * rr;
    if (skip && skip(x, y, z)) continue;
    out.push([x, y, z, th, kind, C[2] + r() * (C[3] - C[2]), C[4] + r() * (C[5] - C[4])]); k++;
  }
  return out;
}

// world list per kind -> tilted instanced meshes, distance-culled round the camera
export async function clingPlants(level, A, items, { far = 430 } = {}) {
  const byKind = CLING.map(() => []);
  for (const it of items) byKind[it[4]].push(it);   // it: [x, y, z, bearing, kind, scale, tilt] in world space
  const M = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  const sets = []; let placed = 0;
  for (let k = 0; k < CLING.length; k++) {
    const list = byKind[k]; if (!list.length) continue;
    const parts = await A.loadPropMeshes(CLING[k][0]).catch(() => []); if (!parts.length) continue;
    const MS = new Float32Array(list.length * 16), P = new Float32Array(list.length * 3);
    list.forEach((it, i) => {
      const dx = Math.cos(it[3]), dz = Math.sin(it[3]), yaw = Math.atan2(dx, dz);
      q1.setFromAxisAngle(UP, yaw); q2.setFromAxisAngle(X, it[6]); q1.multiply(q2);
      M.compose(V.set(it[0], it[1], it[2]), q1, S.setScalar(it[5])); M.toArray(MS, i * 16); P.set([it[0], it[1], it[2]], i * 3);
    });
    const tone = CLING[k][0] === 'bush' ? new THREE.Color(0.36, 0.42, 0.3) : null;   // [karstv2] deeper still (it read lime on the arch's faces)   // [karst4] the shrub's leaves are a saturated lime (110, 154, 27): toned to the forest's deep green
    const meshes = parts.map((p) => { const im = new THREE.InstancedMesh(p.geometry, tone ? Object.assign(p.material.clone(), { color: tone }) : p.material, list.length); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.name = 'karst:cling-' + CLING[k][0]; level.root.add(im); return im; });
    sets.push({ list, MS, P, meshes, far2: (k >= 2 ? far : far * 0.7) ** 2 });
    placed += list.length;
  }
  const idx = new Int32Array(Math.max(1, items.length)), last = new THREE.Vector3(1e9, 0, 0); let acc = 1;
  // [kperf] a view wedge as scatter.js's: past 45 m only the plants within +-75 deg of the view (it is ~+-46): the ones behind
  // the camera went through the vertex shader in full (the fern clumps are 6k triangles each: 0.7 M in a frame on the
  // first pillars). Re-picked as soon as the camera turns 20 deg (a look back, a camera cut), as well as on the old clock.
  const fw = { x: 0, z: 1, yaw: 1e9, on: false, t: 0 }, cosW = 0.26, near2 = 45 * 45, _d = new THREE.Vector3();
  const sort = (cam) => {
    for (const st of sets) {
      let n = 0; for (let i = 0; i < st.list.length; i++) { const dx = st.P[i * 3] - cam.x, dz = st.P[i * 3 + 2] - cam.z, d2 = dx * dx + dz * dz; if (d2 < st.far2 && (!fw.on || d2 < near2 || dx * fw.x + dz * fw.z >= cosW * Math.sqrt(d2))) idx[n++] = i; }
      for (const im of st.meshes) { const a = im.instanceMatrix.array; for (let j = 0; j < n; j++) a.set(st.MS.subarray(idx[j] * 16, idx[j] * 16 + 16), j * 16); im.count = n; im.instanceMatrix.needsUpdate = true; }
    }
    last.copy(cam);
  };
  level.updaters.push((dt, t, cam) => {
    if (!cam) return; acc += dt || 0.016;
    cam.getWorldDirection(_d); const yaw = Math.atan2(_d.x, _d.z); let dy = Math.abs(yaw - fw.yaw); if (dy > Math.PI) dy = 2 * Math.PI - dy;
    const now = performance.now(), turned = dy > 0.35 && (now - fw.t > 120 || dy > 0.8);
    if (!turned && acc < 0.5 && last.distanceToSquared(cam.position) < 400) return;
    const l = Math.hypot(_d.x, _d.z); fw.on = l > 0.82;   // (not while looking more than ~35 deg up or down: the frustum's corners then reach round past the wedge) if (fw.on) { fw.x = _d.x / l; fw.z = _d.z / l; } fw.yaw = yaw; fw.t = now;
    acc = 0; sort(cam.position);
  });
  if (items.length) sort(new THREE.Vector3(items[0][0], 0, items[0][2]));
  return placed;
}

// ---------------------------------------------------------------- [karst4] the crown's trees and what hangs under the brow
const QU = new THREE.Quaternion(), QY = new THREE.Quaternion(), VU = new THREE.Vector3(), VP = new THREE.Vector3(), YUP = new THREE.Vector3(0, 1, 0);
const TREE_TONE = { cliff_pine: [0.85, 1.1, 0.3], cliff_pine2: [0.75, 1.0, 0.5], oak_big: [0.78, 0.95, 0], banyan: [0.78, 0.95, 0] };   // [karstv3] the cliff pines' pads (canopy shader) a little lighter and bluer   // [lo, hi, cool]: cool shifts a yellow spring green toward the deep blue-green of a damp forest
// spots (crownSpots, local frame, y from the top) -> per-kind instProp lists [x, y, z, 0, scale, null, orientation]
// mat: the column's placement (its instance matrix, or a translation to its top); rot: its rotation only (the lean's frame);
// k: tree scale; m: how many of the spots (they are in random order: the first m spread over the whole crown)
export function crownTreeItems(spots, mat, rot, lists, rnd, { k = 1, m = spots.length, yTop = 0, drop = 0.4, ymap = null } = {}) {   // ymap: local y -> local y (the field's low crowns, crownY)
  for (let i = 0; i < Math.min(m, spots.length); i++) {
    const [x, y, z, kind, sc, ux, uy, uz] = spots[i];
    VP.set(x, ymap ? ymap(yTop + y) : yTop + y, z).applyMatrix4(mat); VU.set(ux, uy, uz).applyQuaternion(rot).normalize();
    QU.setFromUnitVectors(YUP, VU).multiply(QY.setFromAxisAngle(YUP, rnd() * Math.PI * 2));
    const w = VP.clone().addScaledVector(VU, -drop);   // the root a little into the soil, along the trunk
    // a deep, varied green per tree (the city broadleafs' leaves are a light spring green: toned down to the damp forest)
    const [lo, hi, cool] = TREE_TONE[CROWN_KINDS[kind][0]] || [0.88, 1.02, 0], t = lo + rnd() * (hi - lo), tone = new THREE.Color(t * (0.9 + rnd() * 0.12 - cool * 0.16), t, t * (0.82 + rnd() * 0.12 + cool * 0.4));
    (lists[kind] || (lists[kind] = [])).push([w.x, w.y, w.z, 0, sc * k, tone, QU.clone()]);
  }
}
export function interleave(spots, seed) {   // top spots and spill spots mixed (a prefix of the list covers crown and rim alike)
  const r = rng(seed), a = [...spots]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
}
// shrubs and ferns hanging down the top of the wall (under the brow, down depth metres), local frame, y from the top:
// [x, y, z, outward bearing, cling kind, scale, tilt]
export function crownClingAnchors(surf, brow, seed, { n = 24, depth = 18 } = {}) {
  const r = rng(seed), out = [];
  for (let k = 0; k < n; k++) {
    const th = r() * TAU, d = brow * 0.5 + Math.pow(r(), 0.85) * (depth + brow * 0.5), u = r(), kind = u < 0.15 ? 0 : u < 0.75 ? 1 : 2, C = CLING[kind];   // ferns, small oaks, a few shrubs (the shrub's lime green stood out in a band)
    const rr = surf(th, d) - C[6];
    out.push([Math.cos(th) * rr, -d, Math.sin(th) * rr, th, kind, (C[2] + r() * (C[3] - C[2])) * (kind === 2 ? 0.9 : 1.15), kind === 1 ? 0.25 + r() * 0.35 : C[4] + r() * (C[5] - C[4]) + 0.25]);   // [kveg] the ferns at the brow lean out a little (they hung out flat: "randomly sticking out")
  }
  return out;
}
export { CROWN_KINDS };
