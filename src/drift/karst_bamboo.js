// [karstv5] bamboo groves (moso-like): the user's Sketchfab "free bamboo set" clumps (exported by
// tools/env/scripts/bl_karst_bamboo.py; their .blend pointed at textures on its author's disk, so the materials are rebuilt
// from the set's own files, public/drift/tex/karst_bamboo_*), bulked out with the user's ChatGPT bamboo atlas
// (karst_bamboo_atlas.png: four culms with node rings, six dark leaf sprays). On their own the set's clumps read as two or
// three thin lime culms; a grove here is
//  - 3-6 of the set's clumps, thickened (x/z scaled 1.7: culms 8-15 cm), 8-20 m tall, leaning a few degrees, leaves toned to
//    a damp deep moso green
//  - 12-26 extra culms from the atlas (node-ringed cylinders, 4-8 cm radius, 8-20 m, leaning)
//  - 36-64 atlas leaf sprays massed in the upper third
// Instanced per part, shown within `far` m of the camera (re-sorted every half second).
import * as THREE from 'three';
import { rng } from './karst_pillars.js';

const root = () => ((import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'));
const TL = new THREE.TextureLoader();
const tex = (n, srgb = true) => { const t = TL.load(root() + 'drift/tex/' + n); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const A = 843;   // atlas pixels (the user's original)
const CULMS = [[25, 5, 78, 835], [100, 5, 155, 835], [175, 5, 218, 835], [240, 5, 290, 835]];
const SPRAYS = [[315, 5, 560, 300], [565, 5, 835, 300], [300, 280, 570, 540], [575, 275, 830, 550], [305, 520, 560, 835], [560, 530, 835, 830]];

// a set of instances drawn within `far` m of the camera: { geo, mat, mats: Float32Array(16n), pos: Float32Array(3n) }
function distanceSets(level, sets, far, name) {
  const far2 = far * far, last = new THREE.Vector3(1e9, 0, 0); let acc = 1;
  for (const st of sets) { const n = st.pos.length / 3; st.im = new THREE.InstancedMesh(st.geo, st.mat, Math.max(1, n)); st.im.count = 0; st.im.frustumCulled = false; st.im.castShadow = false; st.im.receiveShadow = true; st.im.name = name; st.im.userData.noProbe = true; level.root.add(st.im); }
  const sort = (cam) => {
    for (const st of sets) { const a = st.im.instanceMatrix.array, n = st.pos.length / 3; let k = 0; for (let i = 0; i < n; i++) { const dx = st.pos[i * 3] - cam.x, dz = st.pos[i * 3 + 2] - cam.z; if (dx * dx + dz * dz < far2) { a.set(st.mats.subarray(i * 16, i * 16 + 16), k * 16); k++; } } st.im.count = k; st.im.instanceMatrix.needsUpdate = true; }
    last.copy(cam);
  };
  level.updaters.push((dt, t, cam) => { if (!cam) return; acc += dt || 0.016; if (acc < 0.5 && last.distanceToSquared(cam.position) < 400) return; acc = 0; sort(cam.position); });
  return sort;
}

// groves: [{ x, y, z }] (y: the ground)
export async function karstBamboo(level, groves, { far = 520, seed = 7171 } = {}) {
  if (!groves.length) return 0;
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const load = (n) => new Promise((res) => new GLTFLoader().load(root() + 'drift/props/' + n + '.glb', (g) => res(g.scene), undefined, () => res(null)));
  const culm = new THREE.MeshStandardMaterial({ map: tex('karst_bamboo_culm.jpg'), normalMap: tex('karst_bamboo_culm_nrm.jpg', false), color: 0x8e9874, roughness: 0.5 }); culm.name = 'karst:bamboo-culm';
  const branch = new THREE.MeshStandardMaterial({ map: tex('karst_bamboo_branch.jpg'), color: 0x7a8466, roughness: 0.7 }); branch.name = 'karst:bamboo-branch';
  const leaf = new THREE.MeshStandardMaterial({ map: tex('karst_bamboo_leaf.png'), alphaTest: 0.45, side: THREE.DoubleSide, color: 0x56704a, roughness: 0.95, metalness: 0, envMapIntensity: 0.25 }); leaf.name = 'karst:bamboo-leaf';   // the set's lime toned to moso green
  const atlas = tex('karst_bamboo_atlas.png');
  const aCulm = new THREE.MeshStandardMaterial({ map: atlas, color: 0xb8bea8, roughness: 0.45 }); aCulm.name = 'karst:bamboo-aculm';
  const aLeaf = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xb4c0a8, roughness: 0.95, metalness: 0, envMapIntensity: 0.25 }); aLeaf.name = 'karst:bamboo-spray';
  const pick = (name) => /alpha/i.test(name) ? leaf : /branch/i.test(name) ? branch : culm;
  // the set's clumps (unit height, base at 0, centred)
  const clumpVars = [];
  for (const n of ['karst_bamboo_008', 'karst_bamboo_010', 'karst_bamboo_013', 'karst_bamboo_016']) {
    const sc = await load(n); if (!sc) continue; sc.updateMatrixWorld(true); const parts = [];
    sc.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); const mats = Array.isArray(o.material) ? o.material : [o.material]; parts.push({ g, mat: mats.length > 1 ? mats.map((m) => pick(m.name || '')) : pick(mats[0].name || '') }); } });
    if (!parts.length) continue;
    const bb = new THREE.Box3(); for (const p of parts) { p.g.computeBoundingBox(); bb.union(p.g.boundingBox); }
    const k = 1 / Math.max(1e-3, bb.max.y - bb.min.y), cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    for (const p of parts) { p.g.translate(-cx, -bb.min.y, -cz); p.g.scale(k, k, k); p.g.computeBoundingSphere(); }
    clumpVars.push(parts);
  }
  // atlas culms: a 6-sided unit cylinder (radius 1, height 1, base at 0), u round it over the strip, v the strip up it
  const culmGeos = CULMS.map(([x0, y0, x1, y1]) => {
    const g = new THREE.CylinderGeometry(1, 0.8, 1, 6, 1, true).translate(0, 0.5, 0), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + (x1 - x0) * uv.getX(i)) / A, 1 - (y1 - (y1 - y0) * uv.getY(i)) / A);
    return g;
  });
  for (const t of [atlas]) t.wrapT = THREE.RepeatWrapping;
  // atlas sprays: a quad pivoted at its stem (bottom middle), 1 m tall
  const sprayGeos = SPRAYS.map(([x0, y0, x1, y1]) => {
    const w = (x1 - x0) / (y1 - y0), g = new THREE.PlaneGeometry(w, 1).translate(0, 0.5, 0), uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) { uv.setXY(i, (x0 + (x1 - x0) * uv.getX(i)) / A, 1 - (y1 - (y1 - y0) * uv.getY(i)) / A); n.setXYZ(i, 0, 1, 0); }
    return g;
  });
  const R = rng(seed), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const clumpL = clumpVars.map(() => []), culmL = culmGeos.map(() => []), sprayL = sprayGeos.map(() => []);
  const push = (L, x, y, z, rx, ry, rz, sx, sy, sz) => { E.set(rx, ry, rz, 'YXZ'); M.compose(V.set(x, y, z), Q.setFromEuler(E), S.set(sx, sy, sz)); L.push([M.toArray(new Array(16)), x, y, z]); };
  for (const gv of groves) {
    const top = 8 + R() * 12;   // the grove's tallest
    for (let k = 0, nk = 3 + Math.floor(R() * 4); k < nk; k++) {
      const a = R() * 6.283, d = k ? 0.8 + R() * 2.4 : 0, h = top * (0.6 + R() * 0.4), th = 1.5 + R() * 0.5;
      if (clumpVars.length) push(clumpL[Math.floor(R() * clumpVars.length)], gv.x + Math.cos(a) * d, gv.y - 0.3, gv.z + Math.sin(a) * d, (R() - 0.5) * 0.1, R() * 6.283, (R() - 0.5) * 0.1, h * 0.11 * th, h, h * 0.11 * th);
    }
    for (let k = 0, nk = 12 + Math.floor(R() * 15); k < nk; k++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * 3.4, h = top * (0.55 + R() * 0.45), r = 0.04 + R() * 0.035;
      push(culmL[Math.floor(R() * culmL.length)], gv.x + Math.cos(a) * d, gv.y - 0.2, gv.z + Math.sin(a) * d, (R() - 0.5) * 0.12, R() * 6.283, (R() - 0.5) * 0.12, r, h, r);
    }
    for (let k = 0, nk = 36 + Math.floor(R() * 29); k < nk; k++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * 3.8, y = gv.y + top * (0.62 + R() * 0.38), s = 1.6 + R() * 1.6;
      push(sprayL[Math.floor(R() * sprayL.length)], gv.x + Math.cos(a) * d, y - s * 0.6, gv.z + Math.sin(a) * d, (R() - 0.5) * 0.6, R() * 6.283, (R() - 0.5) * 0.5, s, s, s);
    }
  }
  const sets = [];
  const mk = (L, geo, mat) => { if (!L.length) return; const mats = new Float32Array(L.length * 16), pos = new Float32Array(L.length * 3); L.forEach(([m, x, y, z], i) => { mats.set(m, i * 16); pos.set([x, y, z], i * 3); }); sets.push({ geo, mat, mats, pos }); };
  clumpVars.forEach((parts, v) => { for (const p of parts) mk(clumpL[v], p.g, p.mat); });
  culmGeos.forEach((g, v) => mk(culmL[v], g, aCulm));
  sprayGeos.forEach((g, v) => mk(sprayL[v], g, aLeaf));
  const sort = distanceSets(level, sets, far, 'karst:bamboo');
  sort(new THREE.Vector3(groves[0].x, 0, groves[0].z));
  return groves.length;
}
