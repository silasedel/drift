// [karstv3] Huangshan / Zhangjiajie cliff pines: what grows on the pillars in the reference is not round broadleaf crowns
// but pines whose foliage lies in flat layered pads on near-horizontal branches, the trunk bent and leaning out over the
// drop, the pads reaching furthest on the open side. Procedural (no suitable model in the library): a bent tapered trunk,
// 4-7 branches, a lumpy flattened pad at each branch end and a broad flat one on top; four variants, instanced, shown
// within a range round the camera (re-sorted every half second, like the cling plants). Pads use the forest canopy shader.
import * as THREE from 'three';
import { rng } from './karst_pillars.js';
import { fbm2 } from './karst_terrain.js';

const UPV = new THREE.Vector3(0, 1, 0);
function tube(a, b, r0, r1, seg = 6) {   // a tapered cylinder from point a to point b
  const d = new THREE.Vector3().subVectors(b, a), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, true);
  g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPV, d.normalize())); g.translate(a.x, a.y, a.z); return g;
}
function merge(list, withColor) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g)); let n = 0; for (const g of geos) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = withColor ? new Float32Array(n * 3) : null; let o = 0;
  for (const g of geos) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); if (C) C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeBoundingSphere(); return g;
}
// one pine (local: root at the origin, up +y, it leans and reaches toward +x); returns { pads, wood } geometries
export function pineGeo(seed, lod = 0) {
  const r = rng(seed), H = 6 + r() * 3, lean = 0.25 + r() * 0.35, pts = [new THREE.Vector3(0, 0, 0)], wood = [], pads = [];
  let p = pts[0].clone(), dir = new THREE.Vector3(Math.sin(lean * 0.6), Math.cos(lean * 0.6), 0);
  for (let i = 0; i < 5; i++) {   // the trunk: five bent segments, curving out then up again (the classic cliff pine S)
    const bend = i < 2 ? 0.18 : -0.12; dir.applyAxisAngle(new THREE.Vector3(0, 0, 1), -bend + (r() - 0.5) * 0.15).applyAxisAngle(UPV, (r() - 0.5) * 0.5).normalize();
    const q = p.clone().addScaledVector(dir, H / 5); if (!lod) wood.push(tube(p, q, 0.34 * (1 - i * 0.16), 0.34 * (1 - (i + 1) * 0.16), 7)); pts.push(q); p = q;
  }
  const pad = (c, rx, ry, rz, shade) => {   // a needle clump: a low lumpy dome (35 triangles; 15 in the far version)
    const g = lod ? new THREE.SphereGeometry(1, 5, 2) : new THREE.SphereGeometry(1, 7, 3), a = g.attributes.position, col = [];
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 0.62 + 0.76 * fbm2(x * 2.6 + c.x * 0.9 + seed, z * 2.6 + y * 1.3 + c.z * 0.9, 2);
      const yy = y < 0 ? y * 0.45 : y;   // flat underside, a domed lumpy top
      a.setXYZ(i, c.x + x * rx * k, c.y + yy * ry * k, c.z + z * rz * k); const s = shade * (0.55 + 0.45 * (y * 0.5 + 0.5)); col.push(s, s, s);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); pads.push(g);
  };
  // branches from the upper trunk, near horizontal, most toward the open side (+x), each ending in a pad
  const nb = 4 + Math.floor(r() * 4);
  for (let b = 0; b < nb; b++) {
    const t = 2 + Math.floor(r() * 3.99), base = pts[Math.min(5, t)], az = (r() < 0.7 ? (r() - 0.5) * 1.6 : Math.PI + (r() - 0.5) * 2.0), L = 1.0 + r() * 1.6 * (Math.cos(az) > 0 ? 1.2 : 0.7);
    const end = base.clone().add(new THREE.Vector3(Math.cos(az) * L, 0.2 + r() * 0.6, Math.sin(az) * L));
    if (!lod) wood.push(tube(base, end, 0.1, 0.045, 5));
    // a branch's foliage: two or three clumps along its end, the outer one the biggest (layered, not one plate)
    const nc = lod ? 1 : 2 + (r() < 0.5 ? 1 : 0);
    for (let c = 0; c < nc; c++) { const f = 0.55 + c * 0.35 + r() * 0.15, o = base.clone().lerp(end, Math.min(1.15, f)).add(new THREE.Vector3((r() - 0.5) * 0.5, 0.2 + r() * 0.2, (r() - 0.5) * 0.5));
      const sz = (lod ? 1.25 : 0.75 + 0.3 * c) * (0.8 + r() * 0.5); pad(o, sz * (1.0 + r() * 0.4), 0.36 + r() * 0.16, sz, 0.5 + r() * 0.4); }
  }
  const top = pts[5]; pad(top.clone().add(new THREE.Vector3(0.2, 0.3, 0)), 1.4 + r() * 0.6, 0.5 + r() * 0.15, 1.2 + r() * 0.5, 0.8);   // the flat crown
  if (!lod) pad(top.clone().add(new THREE.Vector3(-0.6 + r() * 0.4, -0.5, 0.7 * (r() - 0.5))), 1.0 + r() * 0.4, 0.42, 0.9 + r() * 0.3, 0.65);
  if (lod) wood.push(tube(pts[0], pts[5], 0.3, 0.12, 5));
  return { pads: merge(pads, true), wood: merge(wood, false) };
}

// items: [x, y, z, _, scale, tone, quaternion] (crownTreeItems' lists). Draws within far m of the camera.
export function karstPines(level, items, mPads, { far = 800, nVar = 4 } = {}) {
  if (!items.length) return 0;
  const V = []; for (let v = 0; v < nVar; v++) V.push(pineGeo(9100 + v * 37)), V[v].far = pineGeo(9100 + v * 37, 1);   // (the far version: the same seed, one clump a branch, the trunk one tube)
  const mWood = new THREE.MeshStandardMaterial({ color: 0x3b2f25, roughness: 0.92, metalness: 0 }); mWood.name = 'karst:pine-wood';
  const sets = V.map((g) => ({ list: [], meshes: null, g }));
  items.forEach((it, i) => sets[i % nVar].list.push(it));
  const M = new THREE.Matrix4(), S = new THREE.Vector3(), P = new THREE.Vector3();
  for (const st of sets) {
    const n = st.list.length; st.MS = new Float32Array(n * 16); st.P = new Float32Array(n * 3); st.C = new Float32Array(n * 3);
    st.list.forEach((it, i) => { M.compose(P.set(it[0], it[1], it[2]), it[6], S.setScalar(it[4])); M.toArray(st.MS, i * 16); st.P.set([it[0], it[1], it[2]], i * 3); const t = it[5]; st.C.set(t ? [t.r, t.g, t.b] : [1, 1, 1], i * 3); });
    st.meshes = [new THREE.InstancedMesh(st.g.pads, mPads, Math.max(1, n)), new THREE.InstancedMesh(st.g.wood, mWood, Math.max(1, n)), new THREE.InstancedMesh(st.g.far.pads, mPads, Math.max(1, n)), new THREE.InstancedMesh(st.g.far.wood, mWood, Math.max(1, n))];
    st.meshes.forEach((im, k) => { im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.name = k % 2 ? 'karst:pine-wood' : 'karst:pine-pads'; im.userData.noProbe = true; level.root.add(im); });
  }
  const far2 = far * far, near2 = (far * 0.3) ** 2, idx = new Int32Array(items.length + 1), last = new THREE.Vector3(1e9, 0, 0), COL = new THREE.Color(); let acc = 1;
  const sort = (cam) => {
    for (const st of sets) {
      for (let lv = 0; lv < 2; lv++) {   // near (within 30 % of the range): the full tree; beyond: the far version
        let n = 0; for (let i = 0; i < st.list.length; i++) { const dx = st.P[i * 3] - cam.x, dz = st.P[i * 3 + 2] - cam.z, d2 = dx * dx + dz * dz; if (lv ? d2 >= near2 && d2 < far2 : d2 < near2) idx[n++] = i; }
        const pm = st.meshes[lv * 2], wm = st.meshes[lv * 2 + 1];
        for (let j = 0; j < n; j++) { const i = idx[j]; pm.instanceMatrix.array.set(st.MS.subarray(i * 16, i * 16 + 16), j * 16); wm.instanceMatrix.array.set(st.MS.subarray(i * 16, i * 16 + 16), j * 16); pm.setColorAt(j, COL.setRGB(st.C[i * 3], st.C[i * 3 + 1], st.C[i * 3 + 2])); }
        pm.count = wm.count = n; pm.instanceMatrix.needsUpdate = wm.instanceMatrix.needsUpdate = true; if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
      }
    }
    last.copy(cam);
  };
  level.updaters.push((dt, t, cam) => { if (!cam) return; acc += dt || 0.016; if (acc < 0.5 && last.distanceToSquared(cam.position) < 400) return; acc = 0; sort(cam.position); });
  sort(new THREE.Vector3(items[0][0], 0, items[0][2]));
  return items.length;
}
