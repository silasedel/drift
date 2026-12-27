import * as THREE from 'three';
import { SetCull, VC } from '../run/viewcull.js';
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
  try { level.splitSets = splitInstanced(level); level.windowed = windowDraws(level); } catch (e) { console.warn('[split] skipped', e); }   // [split]
  const scene = level.scene, def = level.def || {};
  try { setOccluders(level); } catch (e) { if (level.renderer && level.renderer.pipe) level.renderer.pipe.occluders = null; }
  if (!scene) return 0;
  // one Level (and scene) serves every map: the check below is installed once and always walks the current map's list
  const S = scene.userData.instCull || (scene.userData.instCull = { list: [] });
  S.list = []; S.level = level; S.cull = null;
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
      if (S.level) syncSplit(S.level, a[2]);
      if (S.cull && a[2] === VC.cam && S.cull.f !== VC.frame) { S.cull.f = VC.frame; S.cull.update(VC.cam); const L = S.level; S.cull.shadows([L.sun && L.sun.castShadow ? L.sun : null, L.farSun, L.lampSpot]); }
      for (const e of S.list) { const m = e.m, v = m.instanceMatrix.version; if (v !== e.v || m.count !== e.n) { e.v = v; e.n = m.count; m.boundingSphere = null; } }
      return prev.apply(this, a);
    };
    check.instCull = true; scene.onBeforeRender = check;
  }
  // [viewcull] the split sets' own instances, in view first
  if (VC.on) {
    const SC = S.cull = new SetCull(); for (const e of level._split || []) for (const p of e.parts) SC.add(p.m, p.idx);
    for (const v of level.viewSets || []) SC.add(v.ms, null, v.move);
    for (const k of level.scatter && level.scatter.keys ? level.scatter.keys.values() : []) for (const m of [k.mesh0, k.mesh1]) if (m) SC.add(m, null, 12);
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

// [split] Map-wide geometry only drawn where a camera looks. Frustum culling works per mesh, so a set or a mesh that spans the
// whole map was vertex-shaded in full in every pass (main view, probe faces, mirror, headlight shadow maps): Night City's fire
// escapes (320k triangles), roof plant, light cones and lamp arms, and every map's road surface (up to 360k).
//  - splitInstanced: a static InstancedMesh with many triangles over a wide area becomes one mesh per cell of the map, same
//    geometry and material (per-instance attributes sliced). The source leaves the scene but stays the master copy: a change
//    of its matrices, colors or visibility is copied over before the next render.
//  - windowDraws: a long indexed mesh built along the road draws only the index range from the first to the last block inside
//    the camera's frustum (blocks of consecutive triangles with their own bounding spheres).
const moved = (m) => /transformed\s*[-+*]?=|transformed\.[xyz]+\s*[-+*]?=|gl_Position|cameraPosition|uCam/.test(String((m && m.onBeforeCompile) || ''));
const mats = (o) => (Array.isArray(o.material) ? o.material : [o.material]);
const triCount = (g) => (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3;
const off = () => /[?&]nosplit\b/.test(typeof location !== 'undefined' ? location.search : '');

export function splitInstanced(level, { cell = 600, minTris = 24000, minRadius = 100 } = {}) {
  const def = level.def || {}, S = level._split = []; if (!level.root || def.id === 'ring' || off()) return 0;
  const skip = new Set([level.scatter && level.scatter.group].filter(Boolean)), take = [], refill = new Map();
  level.root.updateMatrixWorld(true);
  level.root.traverse((o) => {
    if (!o.isInstancedMesh || o.userData.noCull || o.userData.chunked || o.userData.railPosts || o.userData.noSplit || o.children.length || o.instanceMatrix.count < 4 || o.morphTexture) return;
    if (o.instanceMatrix.usage !== THREE.StaticDrawUsage || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    for (let p = o.parent; p; p = p.parent) if (skip.has(p)) return;
    if (o.count < o.instanceMatrix.count) {   // [viewcull] a set its map refills round the camera: never split (its slots change hands), its instances sorted by view in place
      if (triCount(o.geometry) * o.instanceMatrix.count >= minTris && !/bamboo-(stump|shaken)/.test(o.name || '')) { const l = refill.get(o.instanceMatrix) || refill.set(o.instanceMatrix, []).get(o.instanceMatrix); l.push(o); }
      if (!o.userData.split) return;
    }
    if (o.count < 4) return;
    if (o.userData.split) { o.computeBoundingSphere(); take.push(o); return; }
    if (triCount(o.geometry) * o.count < minTris || mats(o).some((m) => !m || m.isShaderMaterial || /cameraPosition|uCam/.test(String(m.onBeforeCompile || '')))) return;
    if (mats(o).some((m) => m.transparent && m.depthWrite)) return;                            // sorted among themselves: left whole
    o.computeBoundingSphere(); if (!(o.boundingSphere.radius >= minRadius)) return;
    take.push(o);
  });
  for (const l of refill.values()) if (!l.some((o) => take.includes(o)) && l.every((o) => o.instanceColor === l[0].instanceColor)) (level.viewSets || (level.viewSets = [])).push({ ms: l, move: 12 });
  for (const src of take) {
    const A = src.instanceMatrix.array, n = src.count, cells = new Map(), O = src.userData.split || {}, cs = O.cell || cell;
    for (let i = 0; i < n; i++) { const k = Math.floor(A[i * 16 + 12] / cs) + ',' + Math.floor(A[i * 16 + 14] / cs); (cells.get(k) || cells.set(k, []).get(k)).push(i); }
    // cells holding little are joined with the next (a draw call costs more than a few hundred triangles)
    const per = triCount(src.geometry), lists = []; let acc = null;
    for (const l of [...cells.entries()].sort((a, b) => { const [ax, az] = a[0].split(',').map(Number), [bx, bz] = b[0].split(',').map(Number); return ax >> 1 === bx >> 1 ? az - bz || ax - bx : ax - bx; }).map((e) => e[1])) {
      if (acc && acc.length * per < (O.min ?? 5000)) acc.push(...l); else lists.push(acc = l.slice());
    }
    if (lists.length < 2 && !(VC.on && per * n >= 40000)) continue;   // [viewcull] a heavy set in one piece still gets its instances sorted by view
    const inst = Object.entries(src.geometry.attributes).filter(([, a]) => a.isInstancedBufferAttribute), parts = [];
    for (const idx of lists) {
      let g = src.geometry;
      if (inst.length) {
        g = new THREE.BufferGeometry(); g.index = src.geometry.index; g.boundingBox = src.geometry.boundingBox; g.boundingSphere = src.geometry.boundingSphere; for (const gr of src.geometry.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
        for (const k in src.geometry.attributes) { const a = src.geometry.attributes[k]; if (!a.isInstancedBufferAttribute) { g.setAttribute(k, a); continue; } const w = a.itemSize, b = new a.array.constructor(idx.length * w); idx.forEach((i, j) => { for (let q = 0; q < w; q++) b[j * w + q] = a.array[i * w + q]; }); g.setAttribute(k, new THREE.InstancedBufferAttribute(b, w, a.normalized, a.meshPerAttribute)); }
      }
      const m = new THREE.InstancedMesh(g, src.material, idx.length); if (src.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(idx.length * 3), 3);
      m.name = src.name; m.castShadow = src.castShadow; m.receiveShadow = src.receiveShadow; m.renderOrder = src.renderOrder; m.layers.mask = src.layers.mask; m.frustumCulled = true; m.visible = src.visible;
      m.customDepthMaterial = src.customDepthMaterial; m.customDistanceMaterial = src.customDistanceMaterial; m.matrixAutoUpdate = src.matrixAutoUpdate; m.position.copy(src.position); m.quaternion.copy(src.quaternion); m.scale.copy(src.scale); m.matrix.copy(src.matrix);
      m.userData = { ...src.userData, split: true }; parts.push({ m, idx });
    }
    const e = { src, parts, v: -1, c: -1, vis: src.visible, n, far: O.far || 0 }; copySet(e); src.parent.add(...parts.map((p) => p.m)); src.removeFromParent(); S.push(e);
  }
  return S.length;
}
function copySet(e) {
  const A = e.src.instanceMatrix.array, C = e.src.instanceColor && e.src.instanceColor.array; e.v = e.src.instanceMatrix.version; e.c = e.src.instanceColor ? e.src.instanceColor.version : -1; e.n = e.src.count;
  for (const { m, idx } of e.parts) {
    const B = m.instanceMatrix.array; idx.forEach((i, j) => { if (i < e.n) for (let q = 0; q < 16; q++) B[j * 16 + q] = A[i * 16 + q]; else B.fill(0, j * 16, j * 16 + 16); });
    if (C) { const D = m.instanceColor.array; idx.forEach((i, j) => { D[j * 3] = C[i * 3]; D[j * 3 + 1] = C[i * 3 + 1]; D[j * 3 + 2] = C[i * 3 + 2]; }); m.instanceColor.needsUpdate = true; }
    m.instanceMatrix.needsUpdate = true; m.boundingSphere = null; m.boundingBox = null;
  }
}
/** Before each frame: copy over whatever changed on a split set's source. */
export function syncSplit(level, cam) {
  for (const e of level._split || []) {
    if (e.src.visible !== e.vis) { e.vis = e.src.visible; for (const p of e.parts) p.m.visible = e.vis; }
    if (e.src.instanceMatrix.version !== e.v || (e.src.instanceColor && e.src.instanceColor.version !== e.c) || e.src.count !== e.n) copySet(e);
    if (e.far && e.vis && cam) { _S.center.setFromMatrixPosition(cam.matrixWorld); for (const p of e.parts) { const m = p.m; if (!m.boundingSphere) m.computeBoundingSphere(); m.visible = m.boundingSphere.center.distanceTo(_S.center) < e.far + m.boundingSphere.radius; } }   // userData.split.far: nothing of it shows further off
  }
}

const _F = new THREE.Frustum(), _PM = new THREE.Matrix4(), _S = new THREE.Sphere();
export function windowDraws(level, { minTris = 12000, block = 384 } = {}) {
  const def = level.def || {}; if (!level.root || def.id === 'ring' || off()) return 0;
  let n = 0; level.root.updateMatrixWorld(true); const seen = new Set();
  level.root.traverse((o) => {
    const g = o.geometry; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !g || !g.index || g.groups.length || seen.has(g) || g.drawRange.start || g.drawRange.count !== Infinity || o.userData.noCull) return;
    if (!o.frustumCulled && !o.userData.window || o.parent && /^terrain/.test(o.name) || g.boundingSphere && g.boundingSphere.radius > 1e5) return;   // its bounds are not its shape (the ground's heights live in its vertex shader: windowed by its flat grid it had holes by the road)
    const T = g.index.count / 3; if (T < minTris || g.attributes.position.usage !== THREE.StaticDrawUsage || g.isInstancedBufferGeometry || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || o.morphTargetInfluences) return;
    if (mats(o).some((m) => !m || m.isShaderMaterial || moved(m) && !o.userData.window)) return;
    const I = g.index.array, P = g.attributes.position, N = Math.ceil(T / block), B = new Float32Array(N * 4), b = [0, 0, 0, 0, 0, 0]; let sum = 0;
    for (let k = 0; k < N; k++) {
      b[0] = b[1] = b[2] = 1e9; b[3] = b[4] = b[5] = -1e9;
      for (let i = k * block * 3, e = Math.min(I.length, i + block * 3); i < e; i++) { const v = I[i], x = P.getX(v), y = P.getY(v), z = P.getZ(v); if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; }
      B[k * 4] = (b[0] + b[3]) / 2; B[k * 4 + 1] = (b[1] + b[4]) / 2; B[k * 4 + 2] = (b[2] + b[5]) / 2; B[k * 4 + 3] = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2 + 0.5; sum += B[k * 4 + 3];
    }
    if (!g.boundingSphere) g.computeBoundingSphere(); if (!(sum / N < g.boundingSphere.radius * 0.3)) return;   // not built in order along anything: no window to find
    seen.add(g); n++; (level.windowedList || (level.windowedList = [])).push([o.name, (mats(o)[0] || {}).name, T]);
    const set = (cam) => {
      _F.setFromProjectionMatrix(_PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(o.matrixWorld), cam.coordinateSystem, cam.reversedDepth);
      let a = -1, z = -1; for (let k = 0; k < N; k++) { _S.center.set(B[k * 4], B[k * 4 + 1], B[k * 4 + 2]); _S.radius = B[k * 4 + 3]; if (_F.intersectsSphere(_S)) { if (a < 0) a = k; z = k; } }
      if (a < 0) g.setDrawRange(0, 0); else g.setDrawRange(a * block * 3, (z - a + 1) * block * 3);
    }, all = () => g.setDrawRange(0, Infinity);
    o.onBeforeRender = (r, sc, cam) => set(cam); o.onAfterRender = all;
    o.onBeforeShadow = (r, ob, cam, shCam) => set(shCam); o.onAfterShadow = all;
  });
  return n;
}

// [railbatch] The barrier is swept in 120 m pieces (road.js) so a dent refines one piece only: 40-60 draws a frame of the same
// material on the rail maps, twice with their shadows. Drawn here five neighbors at a time from one merged mesh; the pieces stay
// in the scene hidden (impacts.js and scrapes.js work on them), and the first dent in a batch puts its own pieces back.
export function batchRails(level, { per = 5 } = {}) {
  const grp = level.road && level.road.group; if (!grp || /[?&]norailbatch\b/.test(typeof location !== 'undefined' ? location.search : '')) return 0;
  const sets = new Map(); let n = 0;
  for (const m of grp.children) {
    if (!m.isMesh || m.isInstancedMesh || !m.userData.rail || !m.visible || m.children.length || !m.geometry.index) continue;
    const R = m.userData.rail, k = m.material.uuid + '|' + R.kind + R.P + '|' + Object.keys(m.geometry.attributes).sort().join() + '|' + m.castShadow + m.receiveShadow + '|' + (R.side ?? '');
    (sets.get(k) || sets.set(k, []).get(k)).push(m);
  }
  const near = (a, b) => { const A = a.geometry.boundingSphere, B = b.geometry.boundingSphere; return A.center.distanceTo(B.center) < (A.radius + B.radius) * 1.6; };
  for (const list of sets.values()) for (let i = 0; i < list.length;) {
    for (const m of list) if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    let e = i + 1; while (e < list.length && e - i < per && near(list[e - 1], list[e])) e++;
    const ms = list.slice(i, e); i = e; if (ms.length < 2) continue;
    const g = mergeGeometries(ms.map((m) => m.geometry)); if (!g) continue;
    const b = new THREE.Mesh(g, ms[0].material); b.name = 'road:rails'; b.castShadow = ms[0].castShadow; b.receiveShadow = ms[0].receiveShadow; b.userData.railBatch = true; grp.add(b); n++;
    const undo = () => { if (!b.parent) return; b.parent.remove(b); g.dispose(); for (const m of ms) { m.visible = true; delete m.userData.unbatch; } };
    for (const m of ms) { m.visible = false; m.userData.unbatch = undo; }
  }
  return n;
}
