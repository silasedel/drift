// [roster] the driver in every car: a real human model (MPFB2 / MakeHuman, CC0, from the Southline library) seated and posed
// per car from the manifest's `driver` points (hip on the seat, hands on the wheel rim at ten and two), then baked to a static
// mesh (no skinning cost). carfx.js builds a quick stand-in first; dressDriver(group, d, id) swaps it for the human when the
// model has loaded (once per session; the baked pose is cached per car).
//   public/drift/driver/driver.glb (Mixamo-rigged human, Draco), skin.jpg (body skin atlas), atlas.webp (clothes / hair / eyes),
//   draco/ (three's Draco decoder)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL ? import.meta.env.BASE_URL : './') + 'drift/driver/';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let srcP = null;
const baked = new Map();        // car id -> { geos: [{ geo, mat }] }
// the outfit: charcoal tee, dark navy trousers, near-black hair (palette slots of the atlas material)
const PAL = { 3: 0x23262b, 4: 0x1b2230, 2: 0x1b1410 };

function loadSrc() {
  if (srcP) return srcP;
  const tl = new THREE.TextureLoader();
  const tex = (f, srgb = true) => new Promise((res, rej) => tl.load(BASE + f, (t) => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, rej));
  const gl = new GLTFLoader(); gl.setDRACOLoader(new DRACOLoader().setDecoderPath(BASE + 'draco/'));   // the library human is Draco-compressed
  srcP = Promise.all([gl.loadAsync(BASE + 'driver.glb'), tex('skin.jpg'), tex('atlas.webp')]).then(([g, skin, atlas]) => {
    const skinM = new THREE.MeshStandardMaterial({ name: 'driver:skin', map: skin, roughness: 0.58, metalness: 0 });
    const clothM = new THREE.MeshStandardMaterial({ name: 'driver:atlas', map: atlas, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
    const pal = []; for (let i = 0; i < 12; i++) pal.push(new THREE.Color(PAL[i] ?? 0xffffff));
    clothM.onBeforeCompile = (sh) => {
      sh.uniforms.uPal = { value: pal };
      sh.vertexShader = '#if !defined(USE_COLOR) && !defined(USE_COLOR_ALPHA)\nattribute vec4 color;\n#endif\nvarying vec4 vG;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = vec4(color);');
      sh.fragmentShader = 'uniform vec3 uPal[12]; varying vec4 vG;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float gSlot = floor(vG.r * 16.0 + 0.5);
        if (gSlot > 2.5) diffuseColor.rgb = uPal[int(min(gSlot, 11.0))] * (0.97 - 0.18 * vG.g);
        else if (gSlot > 1.5) diffuseColor.rgb = uPal[2] * (0.55 + dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * 2.2);`);
    };
    clothM.customProgramCacheKey = () => 'dw-driver-atlas';
    return { scene: g.scene, skinM, clothM };
  });
  srcP.catch(() => { srcP = null; });
  return srcP;
}

// turn `bone` so the direction to its child `child` points along `dir` (world space), keeping the rest of the chain attached
function aim(bone, child, dir) {
  bone.updateWorldMatrix(true, true);
  const a = bone.getWorldPosition(V()), b = child.getWorldPosition(V()), d0 = b.sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(d0, dir.clone().normalize());
  const wq = bone.getWorldQuaternion(new THREE.Quaternion()), pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
  bone.updateWorldMatrix(false, true);
}
// two-bone arm: upper arm and forearm reach `target`, the elbow bent down and out (`pole`)
function reach(upper, fore, hand, target, pole) {
  upper.updateWorldMatrix(true, true);
  const S = upper.getWorldPosition(V()), E = fore.getWorldPosition(V()), Wr = hand.getWorldPosition(V());
  const a = S.distanceTo(E), b = E.distanceTo(Wr), T = target.clone(), d = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, S.distanceTo(T)));
  const st = T.clone().sub(S).normalize(); T.copy(S).addScaledVector(st, d);
  const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
  const up = pole.clone().sub(st.clone().multiplyScalar(pole.dot(st))).normalize();
  const elbow = S.clone().addScaledVector(st, x).addScaledVector(up, h);
  aim(upper, fore, elbow.clone().sub(S)); aim(fore, hand, T.clone().sub(elbow));
}

function pose(src, d) {
  const root = skClone(src.scene);      // skinned meshes rebound to the cloned bones
  const bones = {}; root.traverse((o) => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o; });
  const sk = []; root.traverse((o) => { if (o.isSkinnedMesh) sk.push(o); });
  const B = (n) => bones[n];
  root.rotation.y = Math.PI;            // the model faces +Z, the car faces -Z
  root.updateMatrixWorld(true);
  // proportions: scale so the shoulders sit ~0.58 m above the hip point on a reclined seat (most models are 1.7-1.8 m)
  const hipP = V().fromArray(d.hip), wheelP = V().fromArray(d.wheel), lean = 0.3;
  const fwd = V(0, 0, -1), upV = V(0, 1, 0);
  // torso reclined, head upright, looking ahead
  aim(B('Spine'), B('Spine1'), V(0, Math.cos(lean), Math.sin(lean)));
  aim(B('Spine1'), B('Spine2'), V(0, Math.cos(lean * 0.9), Math.sin(lean * 0.9)));
  aim(B('Spine2'), B('Neck'), V(0, Math.cos(lean * 0.7), Math.sin(lean * 0.7)));
  aim(B('Neck'), B('Head'), V(0, 1, 0.05));
  // thighs forward and a little up toward the pedals, shins down to the floor
  for (const s of ['Left', 'Right']) {
    aim(B(s + 'UpLeg'), B(s + 'Leg'), V(0, 0.18, -1));
    aim(B(s + 'Leg'), B(s + 'Foot'), V(0, -0.75, -0.66));
  }
  // place: the hip bone on the hip point (the seat's H-point)
  root.updateMatrixWorld(true);
  const hp = B('Hips').getWorldPosition(V()); root.position.add(hipP.clone().sub(hp)); root.updateMatrixWorld(true);
  // hands on the rim: wheel radius ~0.18, ten and two, gripping slightly in front of the rim plane
  const sideX = Math.sign(hipP.x || 1);
  for (const [s, k] of [['Left', -1], ['Right', 1]]) {
    const t = V(wheelP.x + k * 0.165, wheelP.y + 0.07, wheelP.z + 0.035);
    reach(B(s + 'Arm'), B(s + 'ForeArm'), B(s + 'Hand'), t, V(k * 0.6, -1, 0.4));
    aim(B(s + 'Hand'), B(s + 'HandMiddle1'), t.clone().sub(B(s + 'Hand').getWorldPosition(V())).setY(0).add(V(0, -0.02, -0.05)));
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const j of [1, 2]) { const fb = B(s + 'Hand' + f + j); if (fb) fb.rotation.x += 0.9; }
  }
  void sideX; void fwd; void upV;
  root.updateMatrixWorld(true);
  // bake the posed LOD0 (skin + clothes) into static meshes in the car's body frame
  const out = [];
  for (const m of sk) {
    if (!/LOD0/.test(m.name) && !/LOD0/.test(m.parent && m.parent.name)) continue;
    m.skeleton.update();
    const g = m.geometry, pos = g.attributes.position, n = pos.count, P = new Float32Array(n * 3), v = V();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.BufferAttribute(P, 3));
    for (const k of ['uv', 'color']) if (g.attributes[k]) ng.setAttribute(k, g.attributes[k]);
    ng.setIndex(g.index); for (const gr of g.groups) ng.addGroup(gr.start, gr.count, gr.materialIndex);
    ng.computeVertexNormals();
    const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mm) => (/skin/i.test(mm.name) ? src.skinM : src.clothM));
    out.push({ geo: ng, mat: mats.length > 1 ? mats : mats[0] });
  }
  return out;
}

/** swap the stand-in in `group` for the posed human (async; no-op if the model fails to load) */
export function dressDriver(group, d, id) {
  if (!d || !d.hip || !d.wheel) return;
  loadSrc().then((src) => {
    if (!group.parent && group.userData.gone) return;
    let parts = baked.get(id);
    if (!parts) { parts = pose(src, d); baked.set(id, parts); }
    for (const c of [...group.children]) { if (c.isMesh && c.userData.standIn) { group.remove(c); c.geometry.dispose(); } }
    for (const p of parts) { const m = new THREE.Mesh(p.geo, p.mat); m.name = 'driver_human'; m.castShadow = false; m.receiveShadow = true; m.raycast = () => {}; m.userData.noShadow = true; group.add(m); }
  }).catch((e) => console.warn('[driver] stand-in kept', e));
}
