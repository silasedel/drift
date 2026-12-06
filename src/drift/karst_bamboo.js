// [karstv4] bamboo groves (moso-like clumps) in the damp gullies, round the pavilion and along the lower road: the user's
// Sketchfab "free bamboo set" clumps (3-6k triangles each, exported by tools/env/scripts/bl_karst_bamboo.py). The .blend
// pointed at textures on its author's disk, so the materials are rebuilt here from the set's own texture files
// (public/drift/tex/karst_bamboo_*: culm colour + normal, branch, leaf spray with alpha), the leaves toned from the
// set's bright spring green to the damp deep green of the forest. Instanced per clump variant, shown within `far` metres.
import * as THREE from 'three';

const root = () => ((import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'));
const TL = new THREE.TextureLoader();
const tex = (n, srgb = true) => { const t = TL.load(root() + 'drift/tex/' + n); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

export async function karstBamboo(level, items, { far = 520 } = {}) {
  if (!items.length) return 0;
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const load = (n) => new Promise((res) => new GLTFLoader().load(root() + 'drift/props/' + n + '.glb', (g) => res(g.scene), undefined, () => res(null)));
  const culm = new THREE.MeshStandardMaterial({ map: tex('karst_bamboo_culm.jpg'), normalMap: tex('karst_bamboo_culm_nrm.jpg', false), color: 0xb8bc98, roughness: 0.55 }); culm.name = 'karst:bamboo-culm';
  const branch = new THREE.MeshStandardMaterial({ map: tex('karst_bamboo_branch.jpg'), color: 0xa8ac88, roughness: 0.7 }); branch.name = 'karst:bamboo-branch';
  const leaf = new THREE.MeshStandardMaterial({ map: tex('karst_bamboo_leaf.png'), alphaTest: 0.45, side: THREE.DoubleSide, color: 0x7c9a66, roughness: 0.6 }); leaf.name = 'karst:bamboo-leaf';
  const pick = (name) => /alpha/i.test(name) ? leaf : /branch/i.test(name) ? branch : culm;
  const vars = [];
  for (const n of ['karst_bamboo_008', 'karst_bamboo_010', 'karst_bamboo_013', 'karst_bamboo_016']) {
    const sc = await load(n); if (!sc) continue;
    sc.updateMatrixWorld(true); const parts = [];
    sc.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); const mats = Array.isArray(o.material) ? o.material : [o.material]; parts.push({ g, mats: mats.map((m) => pick(m.name || '')) }); } });
    if (!parts.length) continue;
    const bb = new THREE.Box3(); for (const p of parts) { p.g.computeBoundingBox(); bb.union(p.g.boundingBox); }
    const k = 1 / Math.max(1e-3, bb.max.y - bb.min.y), cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;   // unit height, base at 0, centred
    for (const p of parts) { p.g.translate(-cx, -bb.min.y, -cz); p.g.scale(k, k, k); p.g.computeBoundingSphere(); }
    vars.push(parts);
  }
  if (!vars.length) return 0;
  const sets = vars.map((parts) => ({ parts, list: [] })); items.forEach((it, i) => sets[i % sets.length].list.push(it));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  for (const st of sets) {
    const n = st.list.length; st.MS = new Float32Array(n * 16); st.P = new Float32Array(n * 3);
    st.list.forEach(([x, y, z, h, yaw], i) => { M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.set(h * (0.85 + 0.3 * ((i * 0.618) % 1)), h, h * (0.85 + 0.3 * ((i * 0.382) % 1)))); M.toArray(st.MS, i * 16); st.P.set([x, y, z], i * 3); });
    st.meshes = st.parts.map((p) => { const im = new THREE.InstancedMesh(p.g, p.mats.length > 1 ? p.mats : p.mats[0], Math.max(1, n)); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.name = 'karst:bamboo'; im.userData.noProbe = true; level.root.add(im); return im; });
  }
  const far2 = far * far, idx = new Int32Array(items.length + 1), last = new THREE.Vector3(1e9, 0, 0); let acc = 1;
  const sort = (cam) => {
    for (const st of sets) {
      let n = 0; for (let i = 0; i < st.list.length; i++) { const dx = st.P[i * 3] - cam.x, dz = st.P[i * 3 + 2] - cam.z; if (dx * dx + dz * dz < far2) idx[n++] = i; }
      for (const im of st.meshes) { const a = im.instanceMatrix.array; for (let j = 0; j < n; j++) a.set(st.MS.subarray(idx[j] * 16, idx[j] * 16 + 16), j * 16); im.count = n; im.instanceMatrix.needsUpdate = true; }
    }
    last.copy(cam);
  };
  level.updaters.push((dt, t, cam) => { if (!cam) return; acc += dt || 0.016; if (acc < 0.5 && last.distanceToSquared(cam.position) < 400) return; acc = 0; sort(cam.position); });
  sort(new THREE.Vector3(items[0][0], 0, items[0][2]));
  return items.length;
}
