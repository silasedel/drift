import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// [perf] Frustum culling for the map's instanced sets. Most dressing builds its InstancedMeshes with frustumCulled = false
// (older three.js tested an InstancedMesh with its geometry's own bounds, which culled whole sets by mistake), so every set
// was drawn in every pass: the main view, each car-probe face, the wet-road mirror, the curve mirrors and all three shadow
// maps, wherever its instances stood. three r187 bounds an InstancedMesh by all its instances (computeBoundingSphere), so a
// set that lies outside a camera's frustum is skipped there; a set spread over the whole map still draws as before.
// Kept safe: when a set's instances move (prop physics knocking a cone, a chunked set re-sorted round the camera) its
// instanceMatrix version or count changes and its sphere is recomputed before the next render's culling (scene.onBeforeRender
// runs before three culls the main view and its shadow maps). Left alone: the scatter (refilled round the camera every few
// frames), sets drawn displaced round the camera in their vertex shader, anything with userData.noCull, and THE RING, whose
// bend shader draws the world on a cylinder (ringbend.js culls in its own way).
// Measured (same page, alternating rounds, medium 1280x720, dev/perf_cull.js): Sakura draw calls 587 -> 439, triangles
// 4.0 -> 2.6 M, GPU -22 %; Volcano Island triangles 3.3 -> 2.1 M, GPU -10 %.
const _I = new THREE.Matrix4(), _p = new THREE.Vector3();

// [perf] Occluders for the pipeline's depth prepass (photoreal.js occPrepass): a map names its big opaque dressing with
// def.occluders (a name RegExp; Night City: its blocks, library buildings, streets, viaducts). Kept: visible meshes with an
// opaque, depth-writing, non-alpha-tested built-in material whose instance-scaled radius is over 6 m. Cleared for other maps.
export function setOccluders(level) {
  const pipe = level.renderer && level.renderer.pipe; if (!pipe) return 0;
  pipe.occluders = null;
  const re = level.def && level.def.occluders; if (!re || !level.root || /[?&]noocc\b/.test(typeof location !== 'undefined' ? location.search : '')) return 0;
  const occ = []; level.root.updateMatrixWorld(true);
  level.root.traverse((o) => {
    if (!o.isMesh || !o.visible || !re.test(o.name || '') || Array.isArray(o.material)) return;
    const m = o.material; if (m.transparent || m.alphaTest > 0 || m.depthWrite === false || m.isShaderMaterial || !m.depthTest) return;
    if (m.onBeforeCompile && /transformed\s*[-+*]?=|transformed\.[xyz]+\s*[-+*]?=|gl_Position/.test(String(m.onBeforeCompile))) return;   // moved in its vertex shader: the depth-only copy would not match
    const geo = o.geometry; if (!geo.boundingSphere) geo.computeBoundingSphere();
    let sc = 1; if (o.isInstancedMesh) { const a = o.instanceMatrix.array; let m2 = 0; for (let i = 0; i < o.count; i++) { const k = i * 16; m2 = Math.max(m2, a[k] * a[k] + a[k + 1] * a[k + 1] + a[k + 2] * a[k + 2]); } sc = Math.sqrt(m2) || 1; }
    if (geo.boundingSphere.radius * sc * o.matrixWorld.getMaxScaleOnAxis() >= 6) occ.push(o);
  });
  pipe.occluders = occ.length ? occ : null; level.occluders = occ.length;
  return occ.length;
}

export function cullInstanced(level) {
  const scene = level.scene, def = level.def || {};
  try { setOccluders(level); } catch (e) { if (level.renderer && level.renderer.pipe) level.renderer.pipe.occluders = null; }
  if (!scene) return 0;
  // one Level (and scene) serves every map: the check below is installed once and always walks the current map's list
  const S = scene.userData.instCull || (scene.userData.instCull = { list: [] });
  S.list = [];
  if (!level.root || def.id === 'ring') return 0;
  const skipUnder = new Set([level.scatter && level.scatter.group].filter(Boolean));
  const camRel = (m) => { const f = m && m.onBeforeCompile; return !!(f && /cameraPosition|uCam/.test(String(f))); };
  const list = [];
  level.root.traverse((o) => {
    if (!o.isInstancedMesh || o.frustumCulled !== false || o.userData.noCull) return;
    for (let p = o.parent; p; p = p.parent) if (skipUnder.has(p)) return;
    if ((Array.isArray(o.material) ? o.material : [o.material]).some(camRel)) return;
    o.frustumCulled = true; o.boundingSphere = null;
    list.push({ m: o, v: o.instanceMatrix.version, n: o.count });
  });
  S.list = list;
  if (!(scene.onBeforeRender && scene.onBeforeRender.instCull)) {
    const prev = scene.onBeforeRender;
    const check = function (...a) {
      for (const e of S.list) { const m = e.m, v = m.instanceMatrix.version; if (v !== e.v || m.count !== e.n) { e.v = v; e.n = m.count; m.boundingSphere = null; } }
      return prev.apply(this, a);
    };
    check.instCull = true; scene.onBeforeRender = check;
  }
  level.instCulled = list.length;
  return list.length;
}

// [perf] Static mesh merging: plain meshes directly under `root` that share material, name, shadow / layer / render flags
// and vertex layout are merged into one mesh per cellX x cellZ m cell (geometry baked to its world placement under root).
// For dressing built as many small chunk meshes (THE RING's floor, service roads, hull and rail strips: one mesh per
// ~190 m chunk and per part). Skipped: transparent materials (their back-to-front sort is per object), meshes with
// children, groups, morph targets or skinning, and anything with userData.noMerge. Returns { before, after }.
export function mergeStatic(root, { cellX = 400, cellZ = 1e9, skip = null } = {}) {
  const groups = new Map(); let before = 0;
  for (const o of root.children) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry || o.children.length || Array.isArray(o.material)) continue;
    const m = o.material, g = o.geometry;
    if (!m || m.transparent || o.morphTargetInfluences || g.groups.length || o.userData.noMerge || (skip && skip.test(o.name || ''))) continue;
    o.updateMatrix(); if (!g.boundingSphere) g.computeBoundingSphere();
    const c = _p.copy(g.boundingSphere.center).applyMatrix4(o.matrix);
    const sig = Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize + (g.attributes[k].normalized ? 'n' : '')).join(',') + (g.index ? '|i' : '|n');
    const key = [m.uuid, o.name, o.castShadow, o.receiveShadow, o.renderOrder, o.layers.mask, o.frustumCulled, o.visible, JSON.stringify(o.userData), sig, Math.floor(c.x / cellX), Math.floor(c.z / cellZ)].join('|');
    let G = groups.get(key); if (!G) groups.set(key, (G = [])); G.push(o); before++;
  }
  let after = 0;
  for (const list of groups.values()) {
    if (list.length < 2) { after++; continue; }
    const geos = list.map((o) => { const g = o.geometry.clone(); if (!o.matrix.equals(_I)) g.applyMatrix4(o.matrix); return g; });
    const merged = mergeGeometries(geos, false); for (const g of geos) g.dispose();
    if (!merged) { after += list.length; continue; }
    merged.computeBoundingSphere(); merged.computeBoundingBox();
    const o0 = list[0], mesh = new THREE.Mesh(merged, o0.material);
    mesh.name = o0.name; mesh.castShadow = o0.castShadow; mesh.receiveShadow = o0.receiveShadow; mesh.renderOrder = o0.renderOrder; mesh.layers.mask = o0.layers.mask;
    mesh.frustumCulled = o0.frustumCulled; mesh.visible = o0.visible; mesh.userData = { ...o0.userData, merged: list.length };
    root.add(mesh); for (const o of list) { root.remove(o); o.geometry.dispose(); }
    after++;
  }
  return { before, after };
}
