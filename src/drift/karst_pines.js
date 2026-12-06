// [karstv3] Huangshan / Zhangjiajie cliff pines: what grows on the pillars in the reference is not round broadleaf crowns
// but pines whose foliage lies in flat layered pads on near-horizontal branches, the trunk bent and leaning out over the
// drop, the pads reaching furthest on the open side. Procedural (no suitable model in the library): a bent tapered trunk,
// 4-7 branches, a lumpy flattened pad at each branch end and a broad flat one on top; four variants, instanced, shown
// within a range round the camera (re-sorted every half second, like the cling plants). Pads use the forest canopy shader.
import * as THREE from 'three';
import { rng } from './karst_pillars.js';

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
// [karstv3] the user's pine atlas (ChatGPT, karst_pine_atlas.png, cleaned and upscaled to 2048 by build step in the report):
// eight side-view sprays of a Huangshan pine branch. Per spray: its rectangle and the point where it joins the trunk (atlas
// pixels of the 843 px original, y down).
const SPRAYS = [
  [8, 8, 490, 212, 18, 200], [520, 12, 836, 206, 822, 190], [6, 210, 462, 392, 16, 380], [388, 206, 832, 420, 515, 410],
  [8, 402, 340, 616, 40, 605], [316, 430, 836, 618, 812, 612], [6, 616, 526, 838, 82, 830], [500, 590, 832, 838, 612, 832],
];
// one spray as a card: base at the origin, the spray reaching along +x, up +y; m metres per atlas pixel
function sprayCard(k, m, P, UV, N, I) {
  const [x0, y0, x1, y1, bx, by] = SPRAYS[k], dir = bx > (x0 + x1) / 2 ? -1 : 1, o = P.length / 3;
  for (const [px, py] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) { P.push((px - bx) * m * dir, (by - py) * m, 0); UV.push(px / 843, 1 - py / 843); N.push(0, 1, 0); }
  I.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
// one pine (local: root at the origin, up +y, it leans and reaches toward +x); returns { pads, wood } geometries
export function pineGeo(seed, lod = 0) {
  const r = rng(seed), H = 5 + r() * 3.5, lean = 0.2 + r() * 0.4, pts = [new THREE.Vector3(0, 0, 0)], wood = [];
  let p = pts[0].clone(); const dir = new THREE.Vector3(Math.sin(lean * 0.6), Math.cos(lean * 0.6), 0);
  for (let i = 0; i < 5; i++) {   // the trunk: five bent segments, curving out then up again (the cliff pine's S)
    const bend = i < 2 ? 0.18 : -0.12; dir.applyAxisAngle(new THREE.Vector3(0, 0, 1), -bend + (r() - 0.5) * 0.15).applyAxisAngle(UPV, (r() - 0.5) * 0.5).normalize();
    const q = p.clone().addScaledVector(dir, H / 5); if (!lod) wood.push(tube(p, q, 0.3 * (1 - i * 0.16), 0.3 * (1 - (i + 1) * 0.16), 7)); pts.push(q); p = q;
  }
  if (lod) wood.push(tube(pts[0], pts[5], 0.26, 0.1, 5));
  // the crown: branch sprays (atlas cards) round the upper trunk, most on the open side, layered at several heights; two
  // laid back at ~55 deg over the top (from above they read as the flat layered pads); fewer in the far version
  const P = [], UV = [], N = [], I = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
  const nc = lod ? 3 : 6 + Math.floor(r() * 3);
  const put = (k, at, az, tilt, sc, back = 0) => {
    const p0 = P.length; sprayCard(k, 0.0105 * sc, P, UV, N, I);
    E.set(back, az, tilt, 'YXZ'); M.compose(at, Q.setFromEuler(E), S.set(1, 1, 1));
    for (let i = p0; i < P.length; i += 3) { V.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(M); P[i] = V.x; P[i + 1] = V.y; P[i + 2] = V.z; }
  };
  for (let c = 0; c < nc; c++) {
    const t = 0.45 + 0.55 * (c / Math.max(1, nc - 1)) + (r() - 0.5) * 0.1, seg = Math.min(4, Math.floor(t * 5)), at = pts[seg].clone().lerp(pts[seg + 1], t * 5 - seg);
    const az = (r() < 0.65 ? (r() - 0.5) * 1.6 : Math.PI + (r() - 0.5) * 1.8) + 0;   // (azimuth 0: toward +x, the lean side)
    put(Math.floor(r() * 8), at.add(new THREE.Vector3(0, -0.4, 0)), -az, (r() - 0.5) * 0.25, (0.55 + r() * 0.45) * (c === nc - 1 ? 1.1 : 1));
  }
  if (!lod) for (const sg of [-1, 1]) put([0, 2, 6][Math.floor(r() * 3)], pts[5].clone().add(new THREE.Vector3(0, -0.5, 0)), (r() - 0.5) * 0.6 + (sg > 0 ? 0 : Math.PI), 0, 0.75 + r() * 0.2, sg * 0.95);   // laid back ~55 deg over the top
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeBoundingSphere();
  return { pads: g, wood: merge(wood, false), pts };   // [kveg2] pts: the trunk polyline (colliders where it crosses the road corridor)
}
let _atlas = null;
export function pineMaterial() {
  if (!_atlas) { const root = (import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'); _atlas = new THREE.TextureLoader().load(root + 'drift/tex/karst_pine_atlas.png'); _atlas.colorSpace = THREE.SRGBColorSpace; _atlas.anisotropy = 8; }
  const m = new THREE.MeshStandardMaterial({ map: _atlas, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.82, metalness: 0, color: 0xd8dcd0, envMapIntensity: 0.6 }); m.name = 'karst:pine-cards';   // (normals point up: the sprays lit like a canopy from both sides)
  return m;
}

// items: [x, y, z, _, scale, tone, quaternion] (crownTreeItems' lists). Draws within far m of the camera.
export function karstPines(level, items, mPads0, { far = 800, nVar = 6 } = {}) {
  const mPads = pineMaterial();   // [karstv3] the atlas cards (mPads0, the canopy shader, was for the procedural pads)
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
