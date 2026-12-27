// Shared building blocks for the procedural map sets (city, island, coast, sakura). [td]
// Everything goes into instanced meshes; lights are a small pool that fades from lamp to lamp with the camera.
import * as THREE from 'three';
import { Puffs } from '../run/puffs.js';
import { clusterLod, thinCards, triCount } from '../core/lod.js';
import { chainCompile } from '../run/atmos.js';
import { bleedTexture, coverageMips } from './dress_util.js';   // [polishN]

export const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), COL = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

/** Road frame helpers: P(s, t) world point (t = metres right of the centre line), E(s) centre line to barrier, other() = nearer to another leg. */
export function frame(level) {
  const tr = level.track, def = level.def, pr = {};
  const P = (s, t) => { const h = tr.heading(s); return { x: tr.x(s) - Math.cos(h) * t, z: tr.z(s) + Math.sin(h) * t, h, y: tr.y(s) }; };
  const E = (s) => tr.val('rw', s) + (def.road.railOffset ?? 1);
  const other = (x, z, t, slack = 2.5) => tr.project(x, z, -1, pr).d < Math.abs(t) - slack;
  const ground = (x, z, y) => (level.terrain ? level.terrain.height(x, z) : y);
  const tag = (name) => (tr.tags || []).filter((g) => g.tag === name);
  return { tr, P, E, other, ground, tag };
}
/** boxes: [x, y, z, sx, sy, sz, yaw, hex, k?] with (x, y, z) the centre. One instanced mesh. */
export function boxesMesh(level, boxes, opts = {}) {
  if (!boxes.length) return null;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), opts.material || new THREE.MeshStandardMaterial({ roughness: opts.roughness ?? 0.8, metalness: opts.metalness ?? 0.1 }), boxes.length);
  boxes.forEach((b, i) => { M.compose(V.set(b[0], b[1], b[2]), Q.setFromAxisAngle(UP, b[6] || 0), SC.set(b[3], b[4], b[5])); im.setMatrixAt(i, M); im.setColorAt(i, COL.set(b[7] ?? 0xffffff).multiplyScalar(b[8] ?? 1)); });
  im.castShadow = opts.cast !== false; im.receiveShadow = true; im.frustumCulled = false; im.name = opts.name || 'kit:boxes'; level.root.add(im); return im;
}
/** A library prop instanced many times. list: [x, y, z, yaw, scale, hex?, s?]. With opts.chunk the instances hide beyond opts.far metres
 *  from the camera. Returns the number placed.
 *  [perf] With opts.chunk the set is re-sorted around the camera every ~0.25 s (or 6 m of camera travel) into two instanced meshes per
 *  part: full detail within opts.lodDist and a far version beyond it, up to opts.far. Instead of whole 300 m chunks switching
 *  (every rock of the chunk at full detail, one draw call per chunk and part): the nearest rocks on Volcano Island were 321 x 6k
 *  triangles in every pass. The far version is opts.lod (a prop of its own, e.g. 'palm_mex_lod', no shadow as before) or, for
 *  props over ~800 triangles, a clustered copy at ~12 % made here (it still casts: it is cheap), unless opts.autoLod === false. */
// [polishN] opts.dither [d0, d1] for instProp: the instances dissolve out between d0 and d1 metres from the camera (a screen-door
// pattern that moves every frame, so TAA averages it into a fade) instead of vanishing at opts.far: no pop at the end of the range
const _ditherCache = new Map(), _bled = new Map();
const bleedOnce = (t) => { if (!_bled.has(t)) _bled.set(t, bleedTexture(t)); return _bled.get(t); };
function ditherFar(mat, [d0, d1]) {
  const key = mat.uuid + '|' + d0 + '|' + d1; if (_ditherCache.has(key)) return _ditherCache.get(key);
  const m = mat.clone(); m.userData = { ...mat.userData };
  chainCompile(m, (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vPnD;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  { vec4 pw = modelMatrix * vec4(transformed, 1.0);\n    #ifdef USE_INSTANCING\n    pw = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n    #endif\n    vPnD = distance(cameraPosition.xz, pw.xz); }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPnD;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float pnF = 1.0 - smoothstep(${(+d0).toFixed(1)}, ${(+d1).toFixed(1)}, vPnD);
        if (pnF < 0.996 && pnF < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }`);
  }, 'pn-dither-' + d0 + '-' + d1);
  _ditherCache.set(key, m); return m;
}
export async function instProp(level, A, name, list, opts = {}) {
  if (!A || !list.length) return 0;
  const parts = await A.loadPropMeshes(name).catch(() => []); if (!parts.length) return 0;
  // [assets] opts.lod: a far version of the prop (e.g. 'palm_mex_lod'); further than opts.lodDist (default 260 m) it shows instead
  let lodParts = opts.lod ? await A.loadPropMeshes(opts.lod).catch(() => []) : [], autoLod = false;
  const tris = parts.reduce((n, p) => n + triCount(p.geometry), 0);
  if (!lodParts.length && opts.chunk && opts.autoLod !== false && tris > 800) {
    lodParts = parts.map((p) => ({ geometry: clusterLod(p.geometry, Math.max(300, triCount(p.geometry) * 0.12)), material: p.material })); autoLod = true;
  }
  // [perf2] opts.thin [share, grow]: card shrubs further than lodDist show fewer, larger cards (Coastal Cliffs' sage scrub: 2,500 in view, 0.6 M triangles twice a frame)
  if (!lodParts.length && opts.chunk && opts.thin) { lodParts = parts.map((p) => ({ geometry: thinCards(p.geometry, opts.thin[0], opts.thin[1]), material: p.material })); autoLod = true; }
  const material = (part) => {
    let mat = opts.tintAll ? Object.assign(part.material.clone(), { color: new THREE.Color(opts.tintAll) }) : part.material;
    if (opts.glow) mat = Object.assign(mat.clone(), { emissive: new THREE.Color(opts.glowColor ?? 0xffd9a8), emissiveMap: mat.map || null, emissiveIntensity: opts.glow });   // night buildings: the facade's own pattern glows, brightest where it is palest
    if (opts.matte) mat = Object.assign(mat.clone(), { metalness: 0, roughness: 0.8 });
    if (opts.solid) mat = Object.assign(mat.clone(), { alphaTest: 0, opacity: 1, transparent: false });   // some FBX exports carry a junk alpha that would cut the whole mesh away
    // [polishN] opts.cover: alpha-tested foliage gets its colour bled under the cut-out edge and alpha-coverage mips (no pale
    // fringes, no plant thinning to dots with distance), and 8x anisotropic filtering
    if (opts.cover && mat.map && mat.alphaTest > 0) { const t = coverageMips(bleedOnce(mat.map), mat.alphaTest); if (t !== mat.map) mat = Object.assign(mat.clone(), { map: t }); }
    if (opts.dither) mat = ditherFar(mat, opts.dither);
    return mat;
  };
  // [karst4] c[6]: an optional full orientation (THREE.Quaternion: a tree leaning out). [qa] Only a quaternion counts: other
  // dressings put their own data there (scatterTrees: the course position s), which made NaN matrices (props not drawn, NaN solids)
  const ori = (c) => (c[6] && c[6].isQuaternion ? Q.copy(c[6]) : Q.setFromAxisAngle(UP, c[3] || 0));
  const place = (im, c, i) => { M.compose(V.set(c[0], c[1], c[2]), ori(c), SC.setScalar(c[4] || 1)); im.setMatrixAt(i, M); if (c[5] != null) im.setColorAt(i, COL.set(c[5])); };
  if (!opts.chunk) {
    const grp = new THREE.Group();
    for (const part of parts) { const im = new THREE.InstancedMesh(part.geometry, material(part), list.length); list.forEach((c, i) => place(im, c, i)); im.castShadow = opts.cast !== false; im.receiveShadow = true; im.frustumCulled = false; grp.add(im); }
    grp.name = 'kit:' + name; level.root.add(grp); return list.length;
  }
  // every instance's matrix (and colour) once; the meshes take the ones in their distance band
  const n = list.length, MS = new Float32Array(n * 16), CS = list.some((c) => c[5] != null) ? new Float32Array(n * 3) : null, P3 = new Float32Array(n * 3);
  let rad = 1; for (const p of parts) { if (!p.geometry.boundingSphere) p.geometry.computeBoundingSphere(); rad = Math.max(rad, p.geometry.boundingSphere.radius); }
  list.forEach((c, i) => { M.compose(V.set(c[0], c[1], c[2]), ori(c), SC.setScalar(c[4] || 1)); M.toArray(MS, i * 16); P3[i * 3] = c[0]; P3[i * 3 + 1] = c[1]; P3[i * 3 + 2] = c[2]; if (CS) COL.set(c[5] ?? 0xffffff).toArray(CS, i * 3); });
  const maxSc = list.reduce((m, c) => Math.max(m, c[4] || 1), 1) * rad;
  const grp = new THREE.Group(); grp.name = 'kit:' + name; level.root.add(grp);
  const band = (list, far) => list.map((part) => {
    const im = new THREE.InstancedMesh(part.geometry, material(part), n); im.count = 0;
    if (CS && (!opts.paintOnly || opts.paintOnly.test(part.material.name || ''))) { im.setColorAt(0, COL.set(0xffffff)); }   // [city2] opts.paintOnly: only these materials take the instance colour (car paint, not glass / tyres)
    im.castShadow = opts.cast !== false && (!far || autoLod); im.receiveShadow = true; im.frustumCulled = true;
    im.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); grp.add(im); return im;
  });
  const nearM = band(parts, false), farM = lodParts.length ? band(lodParts, true) : [];
  // the car's reflection probe sees the near ones through the far version too (reflect.js layers: probeOnly / noProbe)
  const probeM = lodParts.length ? band(lodParts, true) : [];
  for (const im of probeM) { im.castShadow = false; im.userData.probeOnly = true; } if (probeM.length) for (const im of nearM) im.userData.noProbe = true;
  const far2 = (opts.far || 400) ** 2, lod2 = lodParts.length ? ((opts.lodDist || (autoLod ? 130 : 260)) * ((level.q && level.q.lodK) || 1) * (level.q && level.q.lodK && tris > 8000 ? 0.72 : 1)) ** 2 : Infinity;   // [viewcull] and the 14,000-triangle rock scans sooner still (~40 m)
    // [gapE] level.q.lodK: laptop tiers switch to the far version sooner
  const fill = (meshes, idx, k, bb) => {
    for (const im of meshes) {
      const A1 = im.instanceMatrix.array, C1 = CS && im.instanceColor ? im.instanceColor.array : null;
      for (let j = 0; j < k; j++) { const i = idx[j]; A1.set(MS.subarray(i * 16, i * 16 + 16), j * 16); if (C1) { C1[j * 3] = CS[i * 3]; C1[j * 3 + 1] = CS[i * 3 + 1]; C1[j * 3 + 2] = CS[i * 3 + 2]; } }
      im.count = k; im.visible = k > 0; im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, k * 16); im.instanceMatrix.needsUpdate = true;
      if (C1) { im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, k * 3); im.instanceColor.needsUpdate = true; }
      im.boundingSphere.center.set((bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2); im.boundingSphere.radius = Math.hypot(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) / 2 + maxSc;
    }
  };
  const iN = new Int32Array(n), iF = new Int32Array(n), bN = new Float32Array(6), bF = new Float32Array(6), last = new THREE.Vector3(1e9, 0, 0);
  let acc = 1;
  const sort = (cam) => {
    let kN = 0, kF = 0; bN.set([1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); bF.set(bN);
    const cx = cam.position.x, cz = cam.position.z;
    for (let i = 0; i < n; i++) {
      const x = P3[i * 3], y = P3[i * 3 + 1], z = P3[i * 3 + 2], d2 = (x - cx) ** 2 + (z - cz) ** 2; if (d2 > far2) continue;
      const b = d2 < lod2 ? bN : bF; if (d2 < lod2) iN[kN++] = i; else iF[kF++] = i;
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z;
    }
    fill(nearM, iN, kN, bN); fill(farM, iF, kF, bF); fill(probeM, iN, kN, bN); last.copy(cam.position);
  };
  level.updaters.push((dt, t, cam) => { if (!cam) return; acc += dt || 0.016; if (acc < 0.25 && last.distanceToSquared(cam.position) < 36) return; acc = 0; sort(cam); });
  for (const im of [...nearM, ...farM, ...probeM]) im.userData.chunked = true;   // [coll] impacts.js bends posts through MS, not these
  for (const im of [...nearM, ...farM]) (level.viewSets || (level.viewSets = [])).push({ ms: [im], move: 12 });   // [viewcull]
  (level.instSets || (level.instSets = [])).push({ name, n, MS, dirty: () => { acc = 1; last.set(1e9, 0, 0); } });
  sort({ position: new THREE.Vector3(list[0][0], list[0][1], list[0][2]) });
  return list.length;
}
/** Scattered trees beyond the venue: every `step` metres, either side, between tMin and tMax past the barrier. kinds: [[prop, scale lo, scale hi, tint?]]. */
export async function scatterTrees(level, A, kinds, o = {}) {
  const { tr, P, E, other, ground } = frame(level), a = tr.loop ? tr.s0 : 4, b = tr.loop ? tr.s1 : tr.length - 4, lists = kinds.map(() => []);
  for (let s = a, n = 0; s < b; s += o.step || 30, n++) for (const side of [-1, 1]) {
    if (hash(n * 3.3 + side) > (o.chance ?? 0.4)) continue;
    const t = side * (E(s) + (o.tMin ?? 40) + hash(n * 7.1 + side) * ((o.tMax ?? 150) - (o.tMin ?? 40))), p = P(s, t); if (other(p.x, p.z, t, (o.tMin ?? 40) - 4)) continue;
    const k = Math.floor(hash(n * 1.9 + side) * kinds.length); lists[k].push([p.x, ground(p.x, p.z, p.y) - 0.3, p.z, hash(n + side) * 6.28, kinds[k][1] + hash(n * 5 + side) * (kinds[k][2] - kinds[k][1]), null, s]);
  }
  let n = 0; for (let k = 0; k < kinds.length; k++) n += await instProp(level, A, kinds[k][0], lists[k], { chunk: 300, far: o.far || 700, tintAll: kinds[k][3] });
  return n;
}
/** Self-lit boxes (signs, shop windows, lava). boxes: [x, y, z, sx, sy, sz, yaw, hex, gain] */
export function litBoxes(level, boxes, name = 'kit:lit') {
  if (!boxes.length) return null;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), boxes.length);
  boxes.forEach((b, i) => { M.compose(V.set(b[0], b[1], b[2]), Q.setFromAxisAngle(UP, b[6] || 0), SC.set(b[3], b[4], b[5])); im.setMatrixAt(i, M); im.setColorAt(i, COL.set(b[7]).multiplyScalar(b[8] ?? 1.5)); });
  im.frustumCulled = false; im.name = name; level.root.add(im); return im;
}
/** Rising puffs of steam or smoke at points [x, y, z, size, height]: a few camera-facing sprites each, drifting up and fading. */
export function steam(level, points, o = {}) {
  if (!points.length || typeof document === 'undefined') return;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c), puffs = [], per = o.per || 4, col = new THREE.Color(o.color ?? 0xffffff);
  for (const p of points) for (let k = 0; k < per; k++) puffs.push({ p, k: k / per + hash(p[0] + k) });
  const S = new Puffs(level, tex, puffs.length, { fog: o.fog ?? true, name: 'kit:steam' });   // [puffs] one draw for all of them
  level.updaters.push((dt, t, cam) => {
    for (let i = 0; i < puffs.length; i++) { const { p, k } = puffs[i], u = ((t || 0) * (o.speed || 0.25) + k) % 1, r = p[3] * (0.5 + u * 1.6); S.set(i, p[0] + u * p[4] * (o.drift ?? 0.25), p[1] + u * p[4], p[2] + Math.sin(k * 9) * p[3] * 0.3, r, r, (o.alpha ?? 0.35) * Math.sin(Math.min(1, u * 4) * Math.PI / 2) * (1 - u), col.r, col.g, col.b); }
    S.commit(cam);
  });
}
/** Unlit lamp faces. glows: [x, y, z, radius, hex, gain?] */
/** Mist lying in the low ground beside the road wherever the track's dropL / dropR channel is on: soft sheets part-way down the drop. [td] */
export function mist(level, o = {}) {
  const { tr, P, E } = frame(level), pos = [], al = [], ind = [], reach = o.reach ?? 170;
  for (const side of [-1, 1]) for (const lay of (o.layers || [0.82, 0.58])) {
    let run = 0;
    for (let s = 4; s < tr.length - 4; s += 8) {
      const d = tr.val(side < 0 ? 'dropL' : 'dropR', s); if (d < 4) { run = 0; continue; }
      const t0 = tr.val('gap', s) > 0.5 ? 0 : E(s) + 3, cw = tr.val('cliffW', s), k = Math.min(1, Math.max(0, (d - 4) / 18)), y = tr.y(s) - Math.max(d, tr.val(side < 0 ? 'dropL' : 'dropR', s - 36), tr.val(side < 0 ? 'dropL' : 'dropR', s + 36)) * lay, base = pos.length / 3;
      for (const [t, av] of [[t0, t0 ? 0 : k], [t0 + cw * 0.8, k], [reach * 0.55, k], [reach + 70, 0]]) { const p = P(s, side * t); pos.push(p.x, y, p.z); al.push(av); }
      if (run++) for (let c = 0; c < 3; c++) { const q = base - 4 + c; ind.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); }
    }
  }
  if (!ind.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(al, 1)); g.setIndex(ind);
  const U = { uC: { value: new THREE.Color(o.color ?? 0xffffff) }, uO: { value: o.alpha ?? 0.4 }, uT: { value: 0 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float aA; varying float vA; varying vec2 vW; void main(){ vA = aA; vW = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform float uO, uT; varying float vA; varying vec2 vW; void main(){ float n = 0.7 + 0.3 * sin(vW.x * 0.045 + uT * 0.2) * sin(vW.y * 0.038 - uT * 0.15); gl_FragColor = vec4(uC, smoothstep(0.0, 1.0, vA) * uO * n); }' }));
  m.frustumCulled = false; m.renderOrder = 3; m.name = 'kit:mist'; level.root.add(m); level.updaters.push((dt, t) => { U.uT.value = t || 0; }); return m;
}
export function glowMesh(level, glows) {
  if (!glows.length) return null;
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 5), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), glows.length);
  glows.forEach((g, i) => { M.compose(V.set(g[0], g[1], g[2]), Q.identity(), SC.set(g[3], g[3] * 0.5, g[3])); im.setMatrixAt(i, M); im.setColorAt(i, COL.set(g[4]).multiplyScalar(g[5] ?? 6)); });
  im.frustumCulled = false; im.name = 'kit:lamps'; level.root.add(im); return im;
}
/** Registers a lamp with the halo / wet-mirror system. */
export function lampHead(level, x, y, z, hex, k, radius = 0.5, kind = 'flood') { level.lampHeads.push({ position: new THREE.Vector3(x, y, z), color: new THREE.Color(hex).multiplyScalar(k), radius, kind, dir: new THREE.Vector3(0, -1, 0) }); }
// [lights] Street / tunnel fixtures that are far too many for real lights. Two parts:
//  - every fixture lights the static world all the time through an analytic stand-in (`poolStandIns`, patched into the map's
//    lit materials when reflect.setLevel runs): the diffuse of a physical point light (inverse power 1.8, smooth cut at `reach`,
//    the material's own albedo and normal) from each fixture whose reach covers the fragment, looked up in a grid texture.
//    Nothing about a lamp's light on the road, the walls, the facades or the rails depends on where the camera is: a lamp
//    looks the same lit-on from 300 m as from under it.
//  - a few real PointLights (the nearest `n`) light what moves: the car and the particles. The static materials ignore them
//    (they carry POOL_DECAY, the stand-in already has their light), so their hand-off is invisible on the world. Each light's
//    intensity still follows how far inside the nearest n its fixture is (zero at the (n+1)-th), so the car never sees a pop.
// `near` / `far` are kept for the callers.
const POOL_DECAY = 1.7734375;                                     // exact in float32: the shader recognises pooled lights by it
const POOL_MAXP = 6;                                              // fixtures per grid cell (nearest first)
export const POOL = { on: { value: 0 }, tPool: { value: null }, grid: { value: new THREE.Vector4() }, gz: { value: 1 }, patched: [] };   // one texture: a material may already use 15 samplers
export function lampPool(level, spots, hex, full, n = 6, reach = 120, near = 110, far = 180) {   // [gapB] near / far: the distance fade of the real lights
  if (!spots.length) return;
  const reg = level.lampPools || (level.lampPools = []); reg.push({ spots, color: new THREE.Color(hex).multiplyScalar(full), reach });
  const pool = []; for (let k = 0; k < Math.min(n, spots.length); k++) { const L = new THREE.PointLight(hex, 0, reach, POOL_DECAY); L.position.copy(spots[k]); L.userData = { at: null, k: 0 }; level.root.add(L); level.lamps.push(L); pool.push(L); }
  const N = pool.length, best = [], bd = [], weight = new Map();
  level.updaters.push((dt, t, cam) => {
    if (!cam) return; const cp = cam.position; dt = Math.min(dt || 0.016, 0.1);
    best.length = 0; bd.length = 0;                                 // the N + 1 nearest fixtures (insertion into a short list)
    for (const m of spots) {
      const d = m.distanceToSquared(cp); if (best.length > N && d >= bd[N]) continue;
      let i = best.length; best.push(m); bd.push(d); while (i > 0 && bd[i - 1] > d) { best[i] = best[i - 1]; bd[i] = bd[i - 1]; i--; } best[i] = m; bd[i] = d;
      if (best.length > N + 1) { best.length = N + 1; bd.length = N + 1; }
    }
    const cut = best.length > N ? Math.sqrt(bd[N]) : Infinity; weight.clear();
    for (let i = 0; i < Math.min(N, best.length); i++) {
      let w = 1; if (cut !== Infinity) { const r = Math.min(1, Math.max(0, (cut - Math.sqrt(bd[i])) / (0.5 * cut + 4))); w = r * r * (3 - 2 * r); }   // [gapB] a wider hand-over band (was 0.25 cut + 2)
      const dd = Math.sqrt(bd[i]), fd = Math.min(1, Math.max(0, (far - dd) / Math.max(1, far - near))); w *= fd * fd * (3 - 2 * fd);   // [gapB] and a distance fade (near..far m): a light comes up gradually as the car nears it, never in a step
      weight.set(best[i], w);
    }
    const taken = new Set(); for (const L of pool) if (L.userData.at && weight.has(L.userData.at)) taken.add(L.userData.at);
    for (const L of pool) {
      const u = L.userData;
      if (!u.at || !weight.has(u.at)) { u.at = null; if (u.k < 0.02) { const want = best.find((m, i) => i < N && !taken.has(m)); if (want) { u.at = want; taken.add(want); L.position.copy(want); } } }
      const w = u.at ? weight.get(u.at) : 0; u.k += (w - u.k) * Math.min(1, dt * 5);   // a short low-pass: smooth, never late enough to blink ([gapB] 5/s, was 10/s)
      L.intensity = full * u.k;
    }
  });
}
// The grid of the stand-in: cells of the largest reach over the fixtures' extent; each cell lists (in a float texture row) the
// POOL_MAXP nearest fixtures whose reach touches it; its last row holds two texels per fixture (position + reach, colour x intensity).
function buildPoolGrid(level) {
  const all = []; for (const P of level.lampPools || []) for (const p of P.spots) all.push({ p, c: P.color, r: P.reach });
  if (!all.length) return false;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, cell = 0;
  for (const a of all) { x0 = Math.min(x0, a.p.x - a.r); z0 = Math.min(z0, a.p.z - a.r); x1 = Math.max(x1, a.p.x + a.r); z1 = Math.max(z1, a.p.z + a.r); cell = Math.max(cell, a.r); }
  cell = Math.max(cell * 0.5, (x1 - x0) * POOL_MAXP / 2040, (z1 - z0) / 1500);   // the texture stays within 2048 px (renderer caps uploads there)
  const gx = Math.max(1, Math.ceil((x1 - x0) / cell)), gz = Math.max(1, Math.ceil((z1 - z0) / cell));
  const sp = new Float32Array(all.length * 2 * 4);
  all.forEach((a, i) => { sp.set([a.p.x, a.p.y, a.p.z, a.r], i * 8); sp.set([a.c.r, a.c.g, a.c.b, 1], i * 8 + 4); });
  const cl = new Float32Array(gx * POOL_MAXP * gz * 4).fill(-1);
  for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) {
    const cx0 = x0 + i * cell, cz0 = z0 + j * cell, cx = cx0 + cell / 2, cz = cz0 + cell / 2, near = [];
    all.forEach((a, k) => { const dx = Math.max(cx0 - a.p.x, 0, a.p.x - cx0 - cell), dz = Math.max(cz0 - a.p.z, 0, a.p.z - cz0 - cell); if (dx * dx + dz * dz < a.r * a.r) near.push([k, (a.p.x - cx) ** 2 + (a.p.z - cz) ** 2]); });
    near.sort((u, v) => u[1] - v[1]); for (let k = 0; k < Math.min(POOL_MAXP, near.length); k++) cl[((j * gx * POOL_MAXP) + i * POOL_MAXP + k) * 4] = near[k][0];
  }
  if (POOL.tPool.value) POOL.tPool.value.dispose();
  const TW = 2048, SR = Math.ceil(all.length * 2 / TW), T = new Float32Array(TW * (gz + SR) * 4).fill(-1);   // rows 0..gz-1: cells, then the fixtures, TW texels a row
  for (let j = 0; j < gz; j++) T.set(cl.subarray(j * gx * POOL_MAXP * 4, (j + 1) * gx * POOL_MAXP * 4), j * TW * 4);
  T.set(sp, gz * TW * 4);
  const t = new THREE.DataTexture(T, TW, gz + SR, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; POOL.tPool.value = t;
  POOL.grid.value.set(x0, z0, cell, gx); POOL.gz.value = gz;
  return true;
}
const POOL_GLSL = /* glsl */`
  uniform float uPoolOn, uPoolGz; uniform sampler2D tPool; uniform vec4 uPoolGrid;`;
const POOL_ADD = /* glsl */`
  if (uPoolOn > 0.5) {                                          // [lights] every fixture's diffuse, wherever the camera is
    vec3 pw = cameraPosition - vViewPosition * mat3(viewMatrix);
    ivec2 pc = ivec2(floor((pw.xz - uPoolGrid.xy) / uPoolGrid.z));
    if (pc.x >= 0 && pc.y >= 0 && pc.x < int(uPoolGrid.w) && pc.y < int(uPoolGz)) {
      for (int k = 0; k < ${POOL_MAXP}; k++) {
        float id = texelFetch(tPool, ivec2(pc.x * ${POOL_MAXP} + k, pc.y), 0).r; if (id < 0.0) break;
        int si = int(id) * 2, sr = int(uPoolGz) + si / 2048, sx = si - (si / 2048) * 2048;
        vec4 sp = texelFetch(tPool, ivec2(sx, sr), 0), sc = texelFetch(tPool, ivec2(sx + 1, sr), 0);
        vec3 lv = (viewMatrix * vec4(sp.xyz, 1.0)).xyz - geometryPosition; float d = length(lv), x = d / sp.w, win = clamp(1.0 - x * x * x * x, 0.0, 1.0);
        vec3 ld = lv / max(d, 1e-3); float irr = win * win / max(pow(d, 1.8), 0.01) * max(dot(geometryNormal, ld), 0.0);
        reflectedLight.directDiffuse += sc.rgb * irr * BRDF_Lambert(material.diffuseColor);
        // [polishU] and its specular: pooled fixtures had none (the real light is zeroed above), so damp tarmac, puddles, glass
        // and paint never caught the street lamps. Only on smoother surfaces (rough ones skip it: no visible change, no cost).
        if (material.roughness < 0.8) reflectedLight.directSpecular += sc.rgb * irr * BRDF_GGX(ld, geometryViewDir, geometryNormal, material) * smoothstep(0.8, 0.6, material.roughness);
      }
    }
  }`;
const _poolDone = new WeakSet();
// [preload2] Texture units a program will use, counted from three's program parameters (what onBeforeCompile receives)
// before anything is compiled: the material's maps (one sampler each, also when two slots share a texture), the env map,
// transmission, shadow maps, spot-light maps, rect-area LUTs, morph / skin textures, and every texture uniform a patch has
// added (or will fill: a t* uniform still null), and three's dfgLUT for standard / physical materials. The lamp-pool
// stand-in adds one more; a material that would then pass the
// GPU's limit (MAX_TEXTURE_IMAGE_UNITS, 16 on most) is compiled without it. Karst's rock (7 own textures + shadows + probe)
// sat at 16 and failed to VALIDATE when the pool made it 17 (poolCheck below only dropped the stand-in after the failure).
const MAP_FLAGS = ['map', 'matcap', 'envMap', 'lightMap', 'aoMap', 'bumpMap', 'normalMap', 'displacementMap', 'emissiveMap', 'metalnessMap', 'roughnessMap',
  'anisotropyMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'dispersionMap', 'iridescenceMap', 'iridescenceThicknessMap',
  'sheenColorMap', 'sheenRoughnessMap', 'specularMap', 'specularColorMap', 'specularIntensityMap', 'transmissionMap', 'thicknessMap', 'gradientMap', 'alphaMap'];
const STD_TEX = new Set([...MAP_FLAGS, 'dfgLUT', 'envMap', 'transmissionSamplerMap', 'morphTargetsTexture', 'boneTexture', 'batchingTexture', 'batchingIdTexture', 'batchingColorTexture', 'ltc_1', 'ltc_2', 'pointShadowMap', 'directionalShadowMap', 'spotShadowMap', 'spotLightMap']);
export function samplerEstimate(sh, names) {
  let n = 0; const add = (k, c = 1) => { n += c; if (names && c) names.push(k + (c > 1 ? 'x' + c : '')); };
  for (const k of MAP_FLAGS) if (sh[k]) add(k);
  if (sh.transmission) add('transmission');
  if (sh.uniforms && 'dfgLUT' in sh.uniforms && (sh.shaderID === 'standard' || sh.shaderID === 'physical')) add('dfgLUT');   // three's split-sum LUT for every standard / physical material (filled at draw time)                                                        // transmissionSamplerMap
  if (sh.shadowMapEnabled) add('shadows', (sh.numDirLightShadows | 0) + (sh.numSpotLightShadows | 0) + (sh.numPointLightShadows | 0));
  add('spotMaps', sh.numSpotLightMaps | 0);
  if ((sh.numRectAreaLights | 0) > 0) add('ltc', 2);                                      // ltc_1, ltc_2
  if (sh.morphTargets || sh.morphNormals || sh.morphColors) add('morph');
  if (sh.skinning) add('skin');
  if (sh.batching) add('batch', 2 + (sh.batchingColor ? 1 : 0));
  for (const k in sh.uniforms || {}) {                                             // what the patches added
    if (STD_TEX.has(k)) continue;
    const v = sh.uniforms[k] && sh.uniforms[k].value;
    if (v && v.isTexture) add(k);
    else if (Array.isArray(v) && v.length && v[0] && v[0].isTexture) add(k, v.length);
    else if (v == null && /^t[A-Z]/.test(k)) add(k);
  }
  return n;
}
/** After a material has been compiled with the stand-in: if its program now needs more texture units than the GPU has (a few
 *  heavily patched materials sit at the limit already), drop the stand-in for it. Returns how many were dropped. */
const SAMPLERS = new Set([0x8B5E, 0x8B5F, 0x8B60, 0x8B62, 0x8DC1, 0x8DC4, 0x8DC5, 0x8DCA, 0x8DCB, 0x8DCC, 0x8DCF, 0x8DD2, 0x8DD3, 0x8DD4, 0x8DD7]);
export function poolCheck(renderer) {
  const max = renderer.capabilities.maxTextures || 16, P = POOL.patched; let n = 0;
  for (let i = P.length - 1; i >= 0; i--) {
    const m = P[i], pr = renderer.properties.get(m), prog = pr && pr.currentProgram; if (!prog || m.userData.poolSkip) { if (m.userData.poolSkip) P.splice(i, 1); continue; }
    let k = 0; const walk = (seq) => { for (const u of seq) { if (u.seq) walk(u.seq); else if (SAMPLERS.has(u.type)) k += u.size || 1; } }; walk(prog.getUniforms().seq);
    if (k > max) { m.userData.poolSkip = true; m.needsUpdate = true; n++; }
    P.splice(i, 1);
  }
  return n;
}
/** Patch the lit materials under `root` with the fixtures' stand-in (reflect.setLevel calls it; a no-op on maps without a pool). */
export function poolStandIns(level, root) {
  const on = !!(level && level.lampPools && level.lampPools.length) && (level._poolGrid || (level._poolGrid = buildPoolGrid(level)));
  POOL.on.value = on ? 1 : 0;
  if (!on || !root) return 0;
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || !m.isMeshStandardMaterial || _poolDone.has(m)) continue; _poolDone.add(m); n++;
      POOL.patched.push(m);
      chainCompile(m, function (sh, r) {
        if (this.userData.poolSkip) return;                     // see poolCheck: would run out of texture units
        // [preload2] checked before the compile: the stand-in's one sampler must still fit (decided from the program
        // parameters alone, so the same cache key always gets the same program)
        { const max = (r && r.capabilities && r.capabilities.maxTextures) || 16, nm = [], est = samplerEstimate(sh, nm), skip = est + 1 > max;
          sh.fragmentShader += `\n// poolEst ${est}${skip ? ' skip' : ''} ${nm.join(' ')}\n`;   // dev/preload_trace.mjs --audit reads it back from the compiled program
          if (skip) return; }
        let fs = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin);   // (atmos.js usually expanded it already)
        const GP = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
        if (!fs.includes(GP) || !fs.includes('#include <lights_fragment_end>')) return;
        Object.assign(sh.uniforms, { uPoolOn: POOL.on, uPoolGz: POOL.gz, tPool: POOL.tPool, uPoolGrid: POOL.grid });
        sh.fragmentShader = fs.replace('#include <common>', '#include <common>\n' + POOL_GLSL)
          .replace(GP, `${GP}\n\t\tif ( uPoolOn > 0.5 && abs( pointLight.decay - ${POOL_DECAY} ) < 1e-5 ) { directLight.color = vec3( 0.0 ); directLight.visible = false; }`)
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + POOL_ADD);
      }, 'poolLit');
      const key = m.customProgramCacheKey; m.customProgramCacheKey = function () { return key.call(this) + (this.userData.poolSkip ? '|poolSkip' : ''); };
    }
  });
  return n;
}
/** Falling streaks or drifting flecks in a box that follows the camera: rain (fall 22 m/s, long streaks) or petals (slow, short). */
export function particles(level, o = {}) {
  const n = o.count || 1400, box = o.box || [44, 22, 44], pos = new Float32Array(n * 6), seed = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = hash(i * 1.3) * box[0], y = hash(i * 2.7 + 5) * box[1], z = hash(i * 3.9 + 9) * box[2]; pos.set([x, y, z, x, y, z], i * 6); seed[i * 2] = 0; seed[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(seed, 1));
  const U = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) }, uVel: { value: new THREE.Vector3(...(o.vel || [1.5, -22, 0.5])) }, uLen: { value: o.len ?? 0.03 }, uCol: { value: new THREE.Color(o.color ?? 0xaab4c8) }, uA: { value: o.alpha ?? 0.35 } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'attribute float aEnd; uniform float uT, uLen; uniform vec3 uCam, uBox, uVel; void main(){ vec3 p = position + uVel * (uT + aEnd * uLen) + vec3(sin(uT * 0.7 + position.y) * 0.4, 0.0, cos(uT * 0.5 + position.x) * 0.4) * step(uLen, 0.011); p = mod(p - uCam, uBox) - uBox * 0.5 + uCam; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); gl_PointSize = 3.0; }',
    fragmentShader: 'uniform vec3 uCol; uniform float uA; void main(){ gl_FragColor = vec4(uCol, uA); }' });
  const mesh = o.points ? new THREE.Points(g, m) : new THREE.LineSegments(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'kit:particles'; level.root.add(mesh);
  level.updaters.push((dt, t, cam) => { U.uT.value = t || 0; if (cam) U.uCam.value.copy(cam.position); });
  return mesh;
}
/** [harbor/city] The road's two closures (road.caps) dressed with real models: a row of striped Jersey barriers (Fence 1)
 *  with a Type III ROAD CLOSED barricade at each end and cones in front. Returns placement lists for instancing. */
export function closureProps(level) {
  const out = { jersey_striped: [], st_barricade: [], cone_plain: [] };
  for (const c of level.road.caps || []) {
    const w = Math.hypot(c.bx - c.ax, c.bz - c.az), yaw = Math.atan2(c.bx - c.ax, c.bz - c.az), n = Math.max(2, Math.floor((w - 3) / 2.02));
    for (let k = 0; k < n; k++) { const f = 0.5 + ((k - (n - 1) / 2) * 2.02) / w; out.jersey_striped.push([c.ax + (c.bx - c.ax) * f - c.nx * 0.35, c.y, c.az + (c.bz - c.az) * f - c.nz * 0.35, yaw + Math.PI / 2, 1]); }   // [hitbox] face on the closure line (0.69 m deep: 0.5 left a 15 cm gap in front of it)
    for (const f of [0.04, 0.96]) out.st_barricade.push([c.ax + (c.bx - c.ax) * f + c.nx * 0.6, c.y, c.az + (c.bz - c.az) * f + c.nz * 0.6, yaw + Math.PI / 2, 1]);
    for (let k = 1; k < 6; k++) { const f = k / 6; out.cone_plain.push([c.ax + (c.bx - c.ax) * f + c.nx * 2.2, c.y, c.az + (c.bz - c.az) * f + c.nz * 2.2, k * 1.7, 1]); }
  }
  return out;
}
