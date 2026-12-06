// [karstv5] Karst Peaks' last touches from the user's assets:
//  - karstBambooBridge: the user's "Old dry bamboo bridge" (Bamboo_Bridge.fbx -> props/karst_bamboo_bridge.glb, 35k tris,
//    textures 1024 rebuilt here: public/drift/tex/karst_bbridge_*) slung between two pillars in the background, its ends
//    sunk into their faces. Seen from the road, never on it.
//  - karstAtlasForest: the user's ChatGPT atlas of the subtropical Chinese mountain forest (karst_trees_atlas.png: two
//    camphors, two Chinese firs, four fern / undergrowth clumps) as crossed cards: the mid and far forest on the slopes off
//    the road (the near trees stay 3D), fern clumps along the cuttings. Instanced, shown within range of the camera.
import * as THREE from 'three';
import { rng } from './karst_pillars.js';

const root = () => ((import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'));
const TL = new THREE.TextureLoader();
const tex = (n, srgb = true) => { const t = TL.load(root() + 'drift/tex/' + n); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export async function karstBambooBridge(level, a, b, y, { sink = 1.5 } = {}) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const sc = await new Promise((res) => new GLTFLoader().load(root() + 'drift/props/karst_bamboo_bridge.glb', (g) => res(g.scene), undefined, () => res(null)));
  if (!sc) return null;
  const mat = (k) => { const m = new THREE.MeshStandardMaterial({ map: tex(`karst_bbridge_${k}_col.jpg`), normalMap: tex(`karst_bbridge_${k}_nrm.jpg`, false), roughnessMap: tex(`karst_bbridge_${k}_rgh.jpg`, false), roughness: 1, color: 0xd8d0c0 }); m.name = 'karst:bbridge-' + k; return m; };
  const M = { bamboo: mat('bamboo'), big: mat('big'), rope: mat('rope') };
  sc.traverse((o) => { if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; const nm = ms.map((m) => (/rope/i.test(m.name) ? M.rope : /big/i.test(m.name) ? M.big : M.bamboo)); o.material = nm.length > 1 ? nm : nm[0]; o.castShadow = false; o.receiveShadow = true; o.userData.noProbe = true; });
  const bb = new THREE.Box3().setFromObject(sc), sz = bb.getSize(new THREE.Vector3()), long = sz.x >= sz.z ? 'x' : 'z';
  const span = Math.hypot(b.x - a.x, b.z - a.z) + sink * 2, k = span / (long === 'x' ? sz.x : sz.z);
  const g = new THREE.Group(); g.name = 'karst:bamboo-bridge';
  sc.position.set(-(bb.min.x + sz.x / 2), -bb.min.y, -(bb.min.z + sz.z / 2)); g.add(sc);   // its underside at the group origin
  g.scale.setScalar(k); g.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2);
  g.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x) + (long === 'x' ? 0 : Math.PI / 2);
  level.root.add(g);
  return { span: +span.toFixed(1), k: +k.toFixed(2) };
}

const A = 843;
const TREES = [[10, 5, 430, 392, 220], [440, 5, 836, 392, 632], [8, 318, 236, 838, 122, [392, 8, 188]], [236, 348, 412, 838, 322, [392, 262, 412]]];   // [x0, y0, x1, y1, trunk x, top band?]: camphor, camphor, fir, fir
const FERNS = [[414, 408, 618, 592], [624, 372, 832, 602, null, [394, 662, 832]], [418, 606, 618, 818], [632, 606, 836, 822]];
// [x0, y0, x1, y1, tx, [yb, bx0, bx1]]: the rect, its pivot x, and (optional) a narrower x range above atlas row yb. The firs'
// and one fern clump's rects reach up beside a camphor's trunk; drawn whole, that bit of trunk hung over the tree as a dark
// "flag" in the sky.
// crossed cards (two quads at right angles), pivot at the bottom centre (the trunk), 1 m tall; normals up (lit like a canopy)
function crossCard([x0, y0, x1, y1, tx, band], sink = 0.04) {
  const H = y1 - y0, px = tx != null ? tx : (x0 + x1) / 2, P = [], UV = [], N = [], I = [];
  const parts = band ? [[band[1], y0, band[2], band[0]], [x0, band[0], x1, y1]] : [[x0, y0, x1, y1]];
  for (const rot of [0, Math.PI / 2]) {
    const c = Math.cos(rot), s = Math.sin(rot);
    for (const [ax0, ay0, ax1, ay1] of parts) {
      const o = P.length / 3;
      for (const [ax, ay] of [[ax0, ay1], [ax1, ay1], [ax1, ay0], [ax0, ay0]]) { const lx = (ax - px) / H; P.push(lx * c, (y1 - ay) / H - sink, lx * s); UV.push(ax / A, 1 - ay / A); N.push(0, 1, 0); }
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
// items: { trees: [[x, y, z, kind 0-3, height, yaw]], ferns: [[x, y, z, kind 0-3, size, yaw]] }
export function karstAtlasForest(level, items, { farTrees = 600, farFerns = 240 } = {}) {
  const atlas = tex('karst_trees_atlas.png');
  // (no sky sheen: with their normals up, a card seen edge-on from below caught the environment at a grazing angle and went white)
  const mT = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.2, color: 0x98a090 }); mT.name = 'karst:tree-cards';
  const mF = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.2, color: 0xb0b8a4 }); mF.name = 'karst:fern-cards';
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const sets = [];
  const build = (list, defs, mat, far, wk) => defs.forEach((d, k) => {
    const L = list.filter((it) => it[3] === k); if (!L.length) return;
    const g = crossCard(d, k < 4 && wk ? 0.04 : 0.12), mats = new Float32Array(L.length * 16), pos = new Float32Array(L.length * 3);
    L.forEach(([x, y, z, , h, yaw], i) => { M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.setScalar(h)); M.toArray(mats, i * 16); pos.set([x, y, z], i * 3); });
    const im = new THREE.InstancedMesh(g, mat, L.length); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.name = mat.name; im.userData.noProbe = true; level.root.add(im);
    sets.push({ im, mats, pos, far2: far * far });
  });
  build(items.trees, TREES, mT, farTrees, true); build(items.ferns, FERNS, mF, farFerns, false);
  const last = new THREE.Vector3(1e9, 0, 0); let acc = 1;
  const sort = (cam) => { for (const st of sets) { const a = st.im.instanceMatrix.array, n = st.pos.length / 3; let k = 0; for (let i = 0; i < n; i++) { const dx = st.pos[i * 3] - cam.x, dz = st.pos[i * 3 + 2] - cam.z; if (dx * dx + dz * dz < st.far2) { a.set(st.mats.subarray(i * 16, i * 16 + 16), k * 16); k++; } } st.im.count = k; st.im.instanceMatrix.needsUpdate = true; } last.copy(cam); };
  level.updaters.push((dt, t, cam) => { if (!cam) return; acc += dt || 0.016; if (acc < 0.5 && last.distanceToSquared(cam.position) < 400) return; acc = 0; sort(cam.position); });
  const f = items.trees[0] || items.ferns[0]; if (f) sort(new THREE.Vector3(f[0], 0, f[2]));
  return { trees: items.trees.length, ferns: items.ferns.length };
}
export { rng };
