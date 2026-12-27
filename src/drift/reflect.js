// Real-time reflections for the drift game.
//
//  1. Car probe: a cube camera that follows the car (the car itself hidden while it renders), a few faces per
//     frame, prefiltered (PMREM) and bound as envMap on every car material, so paint, glass and chrome mirror
//     the road, cliffs, trees, barriers and lamps instead of only the sky dome.
//  2. Wet road: a planar reflection of the scene about the road plane under the car at reduced resolution with
//     a mip chain; road.js samples it (rippled by the asphalt normal map, stretched and blurred by roughness,
//     strongest in the puddles). Only when the map's road is wet (env.wetReflect or road.opts.wet).
//
// Usage (game.js):  this.reflect = new Reflections(renderer, level);
//                   reflect.setLevel(level, def) after a map loads, reflect.setCar(model) after a car loads,
//                   reflect.update(dt, camera) every frame right before renderer.render().
// Quality comes from renderer.q.photo: { probe: faces per frame (0 = off), probeSize, planar: scale (0 = off) }.
import * as THREE from 'three';
import { COAT, TRACK_COAT_GAIN } from './carpaint.js';   // [carlook]
import { chainCompile } from '../run/atmos.js';
import { poolStandIns, poolCheck, POOL } from './dress_kit.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const _p = new THREE.Vector3(), _view = new THREE.Vector3(), _target = new THREE.Vector3(), _look = new THREE.Vector3();
const _rot = new THREE.Matrix4(), _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4();
// [nan] brightest radiance a probe texel keeps (the sun disc is written at the half-float limit, 65504: one such texel lit
// the clear coat as a pinpoint that sparkled from frame to frame)
const PROBE_MAX = 8000;
// [nan] each probe face is drawn into a 2D scratch target first and copied into the cube through this pass: NaN / Inf become 0,
// the rest is clamped, so the box-filtered mip chain the paint reads is always finite.
// [refl] uA: the new face is blended over the one it replaces (1 = replaced outright: a new map, a jump); with its capture point
// blended the same way (uRpFace) a redrawn face eases in instead of stepping
const PROBE_COPY_FS = /* glsl */`
  varying vec2 vUv; uniform sampler2D tSrc; uniform float uA;
  void main(){ vec4 c = texture2D(tSrc, vUv); bool bad = any(isnan(c.rgb)) || any(isinf(c.rgb)) || !(c.r + c.g + c.b < 1.0e30);
    gl_FragColor = vec4(bad ? vec3(0.0) : clamp(c.rgb, vec3(0.0), vec3(${PROBE_MAX.toFixed(1)})), uA); }`;
const PROBE_COPY_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// [nan] Zero-length or non-finite vertex normals (house_coast's foundation, the lighthouse: a few per model) normalize to NaN in
// every lit shader: a NaN pixel in the main view sticks in the TAA history, one in a probe face poisons the car's reflections.
// Each geometry is checked once; a bad normal takes the mean of its triangles' face normals (or straight up).
const _fixedGeo = new WeakSet(), _ta = new THREE.Vector3(), _tb = new THREE.Vector3(), _tc = new THREE.Vector3();
export function repairNormals(root) {
  let fixed = 0;
  if (!root) return 0;
  root.traverse((o) => {
    const G = (o.isMesh || o.isPoints) && o.geometry; if (!G || _fixedGeo.has(G)) return; _fixedGeo.add(G);
    const N = G.attributes.normal, P = G.attributes.position; if (!N || !P || N.itemSize !== 3) return;
    const bad = [];
    for (let i = 0, n = N.count; i < n; i++) { const x = N.getX(i), y = N.getY(i), z = N.getZ(i), l = x * x + y * y + z * z; if (!(l > 1e-10 && l < 1e10)) bad.push(i); }
    if (!bad.length) return;
    const acc = new Map(); for (const i of bad) acc.set(i, new THREE.Vector3());
    const I = G.index, tris = (I ? I.count : P.count) / 3;
    for (let t = 0; t < tris; t++) {
      const a = I ? I.getX(t * 3) : t * 3, b = I ? I.getX(t * 3 + 1) : t * 3 + 1, c = I ? I.getX(t * 3 + 2) : t * 3 + 2;
      if (!acc.has(a) && !acc.has(b) && !acc.has(c)) continue;
      _ta.fromBufferAttribute(P, a); _tb.fromBufferAttribute(P, b).sub(_ta); _tc.fromBufferAttribute(P, c).sub(_ta); _tb.cross(_tc);
      if (!(_tb.lengthSq() > 0) || !Number.isFinite(_tb.x + _tb.y + _tb.z)) continue;
      for (const v of [a, b, c]) { const s = acc.get(v); if (s) s.add(_tb); }
    }
    for (const [i, v] of acc) { if (!(v.lengthSq() > 0)) v.set(0, 1, 0); v.normalize(); N.setXYZ(i, v.x, v.y, v.z); }
    N.needsUpdate = true; fixed += bad.length;
  });
  return fixed;
}
// Parallax-corrected probe lookup. The probe is a picture of the world from one point; a reflection ray leaves the paint or
// the glass somewhere else on the car, and the probe faces are not all from this frame (a few per frame, round robin). Each
// ray is followed to a proxy of the surroundings: a box (the garage's own walls, floor and roof; on a map a 40 m box round
// the car with the road plane under it as its floor), and the probe is read toward that hit point FROM WHERE THE FACE THAT
// HOLDS IT WAS DRAWN (uRpFace, per face). So the centre line, kerbs, walls and the garage's lights stay put in the doors and
// windows while the car moves, and a face that is a few frames old is shown where it belongs instead of jumping when it is
// redrawn (uRpProbe: probe xyz now, ground y; uRpBox0 / uRpBox1: the box; uRpOn: 1 while the live probe is bound).
// [nan] a hit that lands on the capture point itself never normalizes a zero vector, and whatever the probe holds is read back
// finite and bounded (one NaN texel in a face spreads through its whole mip chain: the car turned black with a green TAA fringe)
const PARALLAX_CHUNK = /* glsl */`
  uniform vec4 uRpProbe; uniform float uRpOn; uniform vec3 uRpFace[6]; uniform vec3 uRpBox0; uniform vec3 uRpBox1;
  vec3 rpParallax(vec3 r){
    if (uRpOn < 0.5) return r;
    vec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec3 rs = mix(vec3(1.0e-5), r, step(vec3(1.0e-5), abs(r)));
    vec3 tf = max((uRpBox1 - wp) / rs, (uRpBox0 - wp) / rs);
    float t = clamp(min(min(tf.x, tf.y), tf.z), 0.0, 4000.0);
    vec3 h = wp + r * t, d0 = h - uRpProbe.xyz, a = abs(d0);
    int f = (a.x >= a.y && a.x >= a.z) ? (d0.x >= 0.0 ? 0 : 1) : (a.y >= a.z ? (d0.y >= 0.0 ? 2 : 3) : (d0.z >= 0.0 ? 4 : 5));
    vec3 d = h - uRpFace[f]; float d2 = dot(d, d);
    return d2 > 1.0e-6 && d2 < 1.0e12 ? d * inversesqrt(d2) : r;
  }
  vec3 rpSafe(vec3 c){ return (any(isnan(c)) || any(isinf(c)) || !(c.r + c.g + c.b < 1.0e30)) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(${PROBE_MAX.toFixed(1)})); }
  // [carlook] uRpLod: a probe drawn larger than the tier's (the garage's) keeps the tier's mip count, so no shader recompiles;
  // the extra levels are a LOD offset that fades in with roughness: a clear coat reads the sharp top mip, a rough part the
  // same angular blur as before
  uniform float uRpLod;
  #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
  float rpMip(const in float r){ return roughnessToMip(r) + uRpLod * smoothstep(0.0, 0.3, r); }
  #endif
` + THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/roughnessToMip\( roughness \)/g, 'rpMip( roughness )').replace('worldNormal, ENVMAP_MAX_LOD )', 'worldNormal, ENVMAP_MAX_LOD + uRpLod )').replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );\n\t\t\treflectVec = rpParallax( reflectVec );')
  .replace(/(vec4 envMapColor = textureLod\([^;]*\);)/g, '$1 envMapColor.rgb = rpSafe( envMapColor.rgb );');
const HALO_LAYER = 3;                                          // glow sprites only the reflection cameras see (the main view gets its halos in post)
// [perf] What the reflection cameras skip. The car probe and the wet-road mirror used to draw the whole scene again
// (on Night City at high: 607 draw calls for the probe's two faces against 416 for the main view). Map content is sorted
// once into layers when a level is set (classify): small alpha-cut foliage (grass, flower and fern cards) is seen by the
// main view and the shadow maps only; props under ~4 m (barriers, cones, posts, parked cars) by everything but the car
// probe below high (128 px there).
// The car's shadow comes from one merged depth-only copy of its body (CASTER, shadow maps only) instead of ~50 parts per map.
// Pieces with a far version (dress_kit instProp, scatter auto-LOD) put their near copies on NOPROBE and a far-version copy of
// the same instances on PROBE_ONLY: the probe sees cheap rocks.
const FOLIAGE_LAYER = 5, SMALL_LAYER = 6, CASTER_LAYER = 7, PROBE_ONLY_LAYER = 8, NOPROBE_LAYER = 9;
const MAIN_MASK = (1 << 0) | (1 << FOLIAGE_LAYER) | (1 << SMALL_LAYER) | (1 << NOPROBE_LAYER), SHADOW_MASK = MAIN_MASK | (1 << CASTER_LAYER);
const FOLIAGE_RE = /grass|leaf|leaves|foliage|fern|flower|bush|petal|weed|shrub|scrub|clover|hibiscus|reed/i;
const HALO_VS = /* glsl */`
  #ifndef USE_INSTANCING_COLOR
  attribute vec3 instanceColor;
  #endif
  varying vec2 vUv; varying vec3 vCol;   // three declares instanceColor itself when the mesh has instance colours
  uniform float uSize;   // [cityv2] the square's size, m (40 = the old sprite scale)
  varying float vAbove;  // [halofade] metres above the ground under the lamp (kept in the instance matrix's unused scale)
  void main(){
    vUv = uv; vCol = instanceColor;
    vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
    c.xy += position.xy * uSize;                                 // camera-facing square, 40 m by default (the old sprite scale)
    vAbove = dot(viewMatrix[1].xyz, c.xyz - viewMatrix[3].xyz) - instanceMatrix[0].x;
    gl_Position = projectionMatrix * c;
  }`;
const HALO_FS = /* glsl */`
  uniform sampler2D map; varying vec2 vUv; varying vec3 vCol; varying float vAbove;
  void main(){ vec3 t = texture2D(map, vUv).rgb * smoothstep(0.0, 7.0, vAbove);   // [halofade] gone where the square meets the ground: the depth test drew that cut as a line across the tarmac
    gl_FragColor = vec4(t * vCol, 1.0); }`;
// [lights] Far glow: every lamp fixture shows as a small soft glare at any distance (one instanced additive quad per map, main
// view and mirror only). Close in, the post halo pass and the real lights take over: it fades in from uFade.x to uFade.y metres.
// Its size never drops under ~2.5 px, so a lamp far down the road stays a steady point TAA can hold instead of a flickering dot.
const GLOW_VS = /* glsl */`
  #ifndef USE_INSTANCING_COLOR
  attribute vec3 instanceColor;
  #endif
  uniform vec4 uFade; uniform float uPx;                          // fade in near, full, fade out start, end (m); radians per pixel
  varying vec2 vUv; varying vec3 vCol;
  void main(){
    vUv = position.xy * 2.0;
    vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
    float d = length(c.xyz), r = max(0.45, d * uPx * 4.0);
    c.xyz += normalize(-c.xyz) * min(1.2, d * 0.3);                // pulled toward the eye: not cut by its own housing
    c.xy += position.xy * 2.0 * r;
    vCol = instanceColor * smoothstep(uFade.x, uFade.y, d) * (1.0 - smoothstep(uFade.z, uFade.w, d));
    gl_Position = projectionMatrix * c;
  }`;
const GLOW_FS = /* glsl */`
  varying vec2 vUv; varying vec3 vCol;
  void main(){ float r2 = dot(vUv, vUv); if (r2 >= 1.0) discard; float v = exp(-r2 * 9.0) + 0.12 * exp(-r2 * 2.5) * (1.0 - r2); gl_FragColor = vec4(vCol * v, 1.0); }`;
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

// [polishU] Vertex clustering for the car's shadow caster: positions snapped to a `cell` grid share one vertex, triangles that
// collapse are dropped. The merged caster was ~157k triangles (the visual mesh) and drawn into every shadow map every frame
// (The Lot: 405k caster triangles a frame); at a shadow-map texel of ~4 cm the clustered silhouette is the same.
function clusterCaster(pos, idx, cell) {
  const n = pos.length / 3, remap = new Int32Array(n), cells = new Map(), out = [];
  for (let i = 0; i < n; i++) {
    const qx = Math.round(pos[i * 3] / cell), qy = Math.round(pos[i * 3 + 1] / cell), qz = Math.round(pos[i * 3 + 2] / cell);
    const key = ((qx + 1024) * 2048 + (qy + 1024)) * 2048 + (qz + 1024);
    let k = cells.get(key); if (k === undefined) { k = out.length / 3; cells.set(key, k); out.push(qx * cell, qy * cell, qz * cell); } remap[i] = k;
  }
  const I = []; for (let t = 0; t < idx.length; t += 3) { const a = remap[idx[t]], b = remap[idx[t + 1]], c = remap[idx[t + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  geo.setIndex(out.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1)); geo.computeBoundingSphere();
  geo.userData.clustered = [idx.length / 3, I.length / 3];
  return geo;
}
export class Reflections {
  constructor(renderer, level) {
    this.renderer = renderer; this.gl = renderer.gl; this.level = level; this.scene = level.scene;
    this.model = null; this.mats = []; this.face = 0; this.frame = 0; this.gain = 1;
    this.probe = null; this.planar = null; this.road = null; this.wet = false;
    this.planarCam = new THREE.PerspectiveCamera();
    this.texMat = new THREE.Matrix4();
    this.stats = { probeFaces: 0, planar: 0 };
    this.uProbe = { value: new THREE.Vector4() }; this.uProbeOn = { value: 0 }; this.uLod = { value: 0 };   // [carlook] uRpLod
    // [refl] where each probe face was drawn from, and the proxy box the reflection rays are followed to (PARALLAX_CHUNK)
    this.uFace = { value: Array.from({ length: 6 }, () => new THREE.Vector3()) };
    this.uBox0 = { value: new THREE.Vector3(-1e4, -1e4, -1e4) }; this.uBox1 = { value: new THREE.Vector3(1e4, 1e4, 1e4) };
    this.faceAge = new Float32Array(6);                          // frames since each face was drawn (dev: refresh check)
    this.probeMs = 0;                                            // CPU ms of the last probe pass (dev)
    this.n = new THREE.Vector3(0, 1, 0);                         // road plane normal under the car
    this.halos = []; this.planarCam.layers.enable(HALO_LAYER);
    this.classified = 0;
    renderer.benchView = () => this.benchView();                 // [perf] for Renderer.benchmarkTier
  }
  // [perf] the tier benchmark's view: the chase camera behind the grid, with this frame's reflection passes (probe faces,
  // mirror) drawn before every benchmark frame as they are while driving. Returns { pre, restore } or null.
  benchView() {
    const cam = this.renderer.worldCamera, road = this.road, tr = this.level && this.level.track;
    if (!cam || !road || !tr || !road.startPose) return null;
    const p0 = cam.position.clone(), q0 = cam.quaternion.clone(), st = road.startPose({}), s0 = Math.max(0, st.s - 7), s1 = st.s + 25;
    const focus = new THREE.Vector3(st.x, tr.y(st.s), st.z);
    cam.position.set(tr.x(s0), tr.y(s0) + 2.4, tr.z(s0)); cam.lookAt(tr.x(s1), tr.y(s1) + 1, tr.z(s1)); cam.updateMatrixWorld();
    try { this.level.update(1 / 60, 0, cam, focus); } catch (e) { /* the view still renders */ }
    return {
      pre: () => { this.stillN = 0; this.lastProbe = null; this.update(1 / 60, cam, { menu: false, showroom: false, photo: null }); },
      restore: () => { cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld(); if (this.renderer.pipe) this.renderer.pipe.resetHistory(); },
    };
  }
  // [perf] sort the map's meshes into the reflection layers (see FOLIAGE_LAYER). Only meshes still on the default layer are
  // touched, the car and anything already on a layer of its own are left alone, so it can run again for late arrivals.
  classify() {
    const root = (this.level && this.level.root) || null; if (!root) return 0;
    let n = 0; root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.layers.mask !== 1 || o.isSkinnedMesh || !o.geometry) return;   // (nature chunks are frustumCulled = false: still sorted by size)
      if (o.userData.probeOnly || o.userData.noProbe) { o.layers.set(o.userData.probeOnly ? PROBE_ONLY_LAYER : NOPROBE_LAYER); n++; return; }
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingSphere) return;
      let sc = o.matrixWorld.getMaxScaleOnAxis();
      if (o.isInstancedMesh) {                                    // largest instance scale (unwritten slots read as 1)
        const a = o.instanceMatrix.array; let m2 = 0;
        for (let i = 0, N = Math.min(o.instanceMatrix.count, 20000); i < N; i++) { const k = i * 16; m2 = Math.max(m2, a[k] * a[k] + a[k + 1] * a[k + 1] + a[k + 2] * a[k + 2], a[k + 4] * a[k + 4] + a[k + 5] * a[k + 5] + a[k + 6] * a[k + 6]); }
        sc *= m2 > 0 ? Math.sqrt(m2) : 1;
      }
      const r = g.boundingSphere.radius * sc; if (!(r > 0) || r > 6) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const foliage = mats.some((m) => m && ((m.alphaTest > 0 && FOLIAGE_RE.test((m.name || '') + ' ' + (o.name || '') + ' ' + ((o.parent && o.parent.name) || ''))) || m.name === 'grasscards'));
      if (!foliage && r > 4) return;
      o.layers.set(foliage ? FOLIAGE_LAYER : SMALL_LAYER); n++;
    });
    this.classified += n; return n;
  }
  // [perf] the car's shadow from merged copies of its rigid parts (positions only): one for the body, one per wheel, steering
  // knuckle and hub (they turn, steer and travel on their own), drawn only into the shadow maps (CASTER_LAYER). The ~50
  // separate parts of a car were drawn into every shadow map every frame.
  buildCaster(model) {
    const body = model.body || model.root, ud = model.userData || (model.userData = {});
    for (const old of ud._casters || []) { old.removeFromParent(); old.geometry.dispose(); } ud._casters = [];
    model.root.updateWorldMatrix(true, true);
    const rigid = new Set([body, ...(model.hubs || []), ...(model.steer || []), ...(model.wheels || [])]), groups = new Map();
    model.root.traverse((o) => {
      if (!o.isMesh || !o.castShadow || o.isSkinnedMesh || o.isInstancedMesh || o.morphTargetInfluences || !o.geometry || !o.geometry.attributes.position || o.layers.mask !== 1) return;
      let p = o.parent; while (p && !rigid.has(p)) p = p.parent; if (!p) return;
      (groups.get(p) || groups.set(p, []).get(p)).push(o);
    });
    const m = new THREE.Matrix4(), inv = new THREE.Matrix4(), v = new THREE.Vector3();
    for (const [node, parts] of groups) {
      if (parts.length < 2) continue;
      // [driver] typed arrays and the matrix inline: this merge ran 15-35 ms per car in one task (a garage pick hitched on it)
      inv.copy(node.matrixWorld).invert();
      let nv = 0, ni = 0; for (const o of parts) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let pv = 0, pi = 0;
      for (const o of parts) {
        const g = o.geometry, P = g.attributes.position, base = pv; m.multiplyMatrices(inv, o.matrixWorld); const e = m.elements;
        if (P.isInterleavedBufferAttribute || P.normalized) { for (let i = 0; i < P.count; i++, pv++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos[pv * 3] = v.x; pos[pv * 3 + 1] = v.y; pos[pv * 3 + 2] = v.z; } }
        else { const A = P.array; for (let i = 0; i < P.count; i++, pv++) { const x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2], w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
          pos[pv * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; pos[pv * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; pos[pv * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w; } }
        if (g.index) { const I = g.index.array; for (let i = 0; i < g.index.count; i++) idx[pi++] = base + I[i]; } else for (let i = 0; i < P.count; i++) idx[pi++] = base + i;
      }
      const geo = clusterCaster(pos, idx, node === body ? 0.035 : 0.02);   // [polishU] vertex-clustered (a shadow-map texel is ~4 cm)
      const mesh = new THREE.Mesh(geo, Reflections.casterMat || (Reflections.casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.BackSide })));   // [shadow] the far side of the body goes into the map: the lit panels never shadow themselves (the cross-hatched acne on doors grazing the sun)
      mesh.name = 'CarShadowCaster'; mesh.castShadow = true; mesh.receiveShadow = false; mesh.layers.set(CASTER_LAYER); mesh.raycast = () => {};
      for (const o of parts) o.castShadow = false;
      node.add(mesh); ud._casters.push(mesh);
    }
  }


  // ---------------------------------------------------------------- wiring
  setLevel(level, def) {
    this.level = level; this.scene = level.scene;
    const env = level.env || {}, road = this.road = level.road || null;
    this.gain = env.probeGain ?? 1;
    this.wet = !!road && (env.wetReflect ?? ((road.opts && road.opts.wet) || 0) > 0);
    if (road && road.uniforms) {
      if (env.roadWet !== undefined) road.uniforms.uWet.value = env.roadWet;        // visual wetness only (grip is set by the map)
      if (road.uniforms.uPlanarOn) road.uniforms.uPlanarOn.value = 0;
      if (road.uniforms.uGloss) road.uniforms.uGloss.value = env.roadGloss ?? 0;
    }
    this.applyGain();
    this.buildHalos(env);
    this.normalsFixed = repairNormals(this.scene);                // [nan] before anything is lit with them
    poolStandIns(level, level.root);                               // [lights] every street / tunnel fixture lights the world, near or far (dress_kit.js)
    this.classified = 0; this.classify(); this.reclass = [120, 360]; this.frame0 = undefined;   // and again for meshes that arrive a little later
    this.dirty = true;
  }
  // Lamp glow for the mirror and the probe: the post halo pass only exists in the main view, so reflections of the masts
  // looked like bare bulbs. One additive sprite per fixture with the same falloff, on a layer the main camera does not see.
  buildHalos(env) {
    for (const h of this.halos) { h.removeFromParent(); h.material.dispose(); h.geometry && h.geometry.dispose(); } this.halos = [];
    const lamps = (this.renderer.pipe && this.renderer.pipe.lamps) || [], k = (env.halo ?? 0) * (env.haloMirror ?? 1);
    this.buildFarGlow(lamps, env); this.mainHalo = null;
    if (!lamps.length || (env.halo ?? 0) <= 0 || typeof document === 'undefined') return;
    if (!Reflections.haloTex) {
      const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S), R = 20, fall = env.haloFall ?? 0.07;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const r = Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) / (S / 2) * R, v = r >= R ? 0 : Math.min(1, 1.2 / (0.6 + r) * Math.exp(-r * fall) * (1 - r / R));
        const o = (y * S + x) * 4, b = Math.round(255 * Math.pow(v, 1 / 2.2)); img.data[o] = img.data[o + 1] = img.data[o + 2] = b; img.data[o + 3] = 255;
      }
      g.putImageData(img, 0, 0); Reflections.haloTex = new THREE.CanvasTexture(c); Reflections.haloTex.colorSpace = THREE.SRGBColorSpace;
    }
    // [perf] one instanced camera-facing quad for all of them (was a Sprite per lamp: one draw call each, per probe face and mirror)
    const geo = new THREE.PlaneGeometry(1, 1), mat = new THREE.ShaderMaterial({ vertexShader: HALO_VS, fragmentShader: HALO_FS, uniforms: { map: { value: Reflections.haloTex }, uSize: { value: 40 } },
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const im = new THREE.InstancedMesh(geo, mat, lamps.length), M = new THREE.Matrix4(), c = new THREE.Color(), T = this.level.terrain;
    const at = (l) => { const p = l.position; let g = p.y - 9; try { const h = T ? T.height(p.x, p.z) : 0; if (Number.isFinite(h) && h < p.y) g = Math.max(h, p.y - 24); } catch (e) { /* no ground there */ } M.makeTranslation(p.x, p.y, p.z); M.elements[0] = g; };
    lamps.forEach((l, i) => { at(l); im.setMatrixAt(i, M); im.setColorAt(i, c.copy(l.color).multiplyScalar(2.2 * k)); });
    im.computeBoundingSphere(); if (im.boundingSphere) im.boundingSphere.radius += 30;
    im.layers.set(HALO_LAYER); im.raycast = () => {}; im.name = 'ReflectHalos';
    if (k > 0) { this.level.root.add(im); this.halos.push(im); }
    // [lights] the main view's halo for every lamp the post halo pass does not cover: the same sprite as the reflections', weighted
    // 1 - the lamp's halo weight in the pass (pipe.pickLamps sets l._hw), so a lamp's halo looks the same whichever draws it
    // [cityv2] env.haloSprite [size m, gain]: a map can make these tighter. Night City: dozens of 40 m additive squares down a
    // straight stacked into an orange fog wall (dev/cityv2_haze2.js bisect); a clear night shows small glows round the heads
    { const hs = env.haloSprite || [40, 1], kh = (env.halo ?? 0) * hs[1], mm = mat.clone(); mm.uniforms = { map: { value: Reflections.haloTex }, uSize: { value: hs[0] } };
      const mh = new THREE.InstancedMesh(geo, mm, lamps.length), base = [];
      lamps.forEach((l, i) => { at(l); mh.setMatrixAt(i, M); base.push(c.copy(l.color).multiplyScalar(2.2 * kh).clone()); mh.setColorAt(i, base[i]); });
      mh.computeBoundingSphere(); if (mh.boundingSphere) mh.boundingSphere.radius += 30;
      mh.layers.set(FOLIAGE_LAYER); mh.raycast = () => {}; mh.name = 'MainHaloSprites'; mh.castShadow = mh.receiveShadow = false; mh.renderOrder = 5;   // (FOLIAGE_LAYER: main view only; never cast)
      this.level.root.add(mh); this.halos.push(mh); this.mainHalo = { mesh: mh, lamps: lamps.slice(), base, w: new Float32Array(lamps.length).fill(-1) }; }
  }
  // [lights] per frame: sprite halo = 1 - the post pass's weight for that lamp
  updateMainHalo() {
    const H = this.mainHalo; if (!H) return; let ch = false; const C = H.mesh.instanceColor;
    H.lamps.forEach((l, i) => { const w = 1 - (l._hw || 0); if (Math.abs(H.w[i] - w) > 0.002) { H.w[i] = w; C.setXYZ(i, H.base[i].r * w, H.base[i].g * w, H.base[i].b * w); ch = true; } });
    if (ch) C.needsUpdate = true;
  }
  // [lights] see GLOW_VS. env.farGlow scales it (0 = off), env.farGlowNear the distance it is fully in (m)
  buildFarGlow(lamps, env) {
    const g = env.farGlow ?? 1; if (!lamps.length || g <= 0) return;
    const near = env.farGlowNear ?? 18;
    const mat = new THREE.ShaderMaterial({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, uniforms: { uFade: { value: new THREE.Vector4(near * 0.35, near, 2600, 3400) }, uPx: { value: 0.001 } },
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, lamps.length), M = new THREE.Matrix4(), c = new THREE.Color();
    lamps.forEach((l, i) => { M.makeTranslation(l.position.x, l.position.y, l.position.z); im.setMatrixAt(i, M); im.setColorAt(i, c.copy(l.color).multiplyScalar(2.5 * g)); });
    im.computeBoundingSphere(); if (im.boundingSphere) im.boundingSphere.radius += 40;
    im.layers.set(NOPROBE_LAYER); im.raycast = () => {}; im.name = 'FarLampGlow'; im.renderOrder = 4; im.castShadow = im.receiveShadow = false;
    im.onBeforeRender = (r, sc, camera) => { const rt = r.getRenderTarget(), h = rt ? rt.height : r.domElement.height; mat.uniforms.uPx.value = 2 * Math.tan(THREE.MathUtils.degToRad((camera.fov || 60) / 2)) / Math.max(1, h); };
    this.level.root.add(im); this.halos.push(im);
  }
  setCar(model) {
    this.release();
    this.model = model || null;
    if (!model) return;
    repairNormals(model.root);                                   // [nan]
    const seen = new Set();
    model.root.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || !m.isMeshStandardMaterial || seen.has(m)) continue;
        seen.add(m); if (m.userData._env0 === undefined) m.userData._env0 = m.envMapIntensity;
        if (!m.userData._rpParallax) {                           // once per material (shared ones outlive the car instance)
          m.userData._rpParallax = true;
          const uP = this.uProbe, uOn = this.uProbeOn, uF = this.uFace, uB0 = this.uBox0, uB1 = this.uBox1, uL = this.uLod;
          chainCompile(m, (sh) => { sh.uniforms.uRpProbe = uP; sh.uniforms.uRpOn = uOn; sh.uniforms.uRpFace = uF; sh.uniforms.uRpBox0 = uB0; sh.uniforms.uRpBox1 = uB1; sh.uniforms.uRpLod = uL; sh.fragmentShader = sh.fragmentShader.replace('#include <envmap_physical_pars_fragment>', PARALLAX_CHUNK); }, 'rp-parallax');
        }
        this.mats.push(m);
      }
    });
    // alpha-to-coverage on the car's cut-out materials (MSAA tiers only); the level does the same for its own in polish()
    const P = (this.renderer.q && this.renderer.q.photo) || {}, a2c = !!(P.msaa && !P.taa);
    for (const m of seen) if (m.alphaTest > 0 && !m.transparent && m.alphaToCoverage !== a2c) { m.alphaToCoverage = a2c; m.needsUpdate = true; }
    this.addContact(model);
    // [driver] once per car instance: a second setCar (the garage hands the probe back and forth while it compiles the next car) keeps it
    if (!(model.userData && model.userData._casters && model.userData._casters.length)) { try { this.buildCaster(model); } catch (e) { /* keep the per-part shadows */ } }
    if (this.renderer.pipe && this.renderer.pipe.setCarMask) this.renderer.pipe.setCarMask(model);   // [mb] the car's silhouette for TAA / blur / AO ([mblur] its exact, unclustered parts: photoreal.js carMaskParts)
    // a swap does not touch the probe: the car is hidden in it anyway, so nothing has to be re-rendered or re-filtered
  }
  // Ambient contact shadow: the sky cannot reach the tarmac under a car, and screen-space AO cannot see under it
  // from a chase camera. A soft multiply decal in the tire contact plane grounds the car in sun and in shade.
  addContact(model) {
    if (typeof document === 'undefined') return;
    const d = model.dims || { length: 4.5, width: 1.8 }, pad = 0.55, L = d.length + pad * 2, W = d.width + pad * 2;
    if (this.contact) { this.contact.scale.set(W, 1, L); model.root.add(this.contact); return; }   // one decal, re-used for every car
    if (!Reflections.contactTex) {
      const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        // rounded box distance in decal space (unit square): dark core under the floor pan, soft falloff outside the sills
        const u = Math.abs((x + 0.5) / S * 2 - 1), v = Math.abs((y + 0.5) / S * 2 - 1);
        const qx = Math.max(u - 0.52, 0), qy = Math.max(v - 0.6, 0), dist = Math.hypot(qx, qy) + Math.min(Math.max(u - 0.52, v - 0.6), 0);
        const k = 1 - Math.min(Math.max((dist + 0.1) / 0.42, 0), 1), a = k * k * (3 - 2 * k) * 0.8;
        const o = (y * S + x) * 4, val = Math.round(255 * (1 - a)); img.data[o] = img.data[o + 1] = img.data[o + 2] = val; img.data[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      Reflections.contactTex = new THREE.CanvasTexture(c); Reflections.contactTex.colorSpace = THREE.NoColorSpace;
    }
    const mat = new THREE.MeshBasicMaterial({ map: Reflections.contactTex, transparent: true, depthWrite: false, fog: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendEquation: THREE.AddEquation, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const m = this.contact = new THREE.Mesh(geo, mat); m.name = 'CarContactShadow'; m.scale.set(W, 1, L); m.position.set(0, 0.02, 0); m.renderOrder = 1; m.castShadow = false; m.receiveShadow = false;
    model.root.add(m);
  }
  // the outgoing car's materials keep their probe binding: shared ones come back with the next car of that model and must not relink
  release() { if (this.contact) this.contact.removeFromParent(); this.mats = []; }
  applyGain() { for (const m of this.mats) if (m.envMap) m.envMapIntensity = (m.userData._env0 ?? 1) * this.gain; }
  bind(tex) {
    for (const m of this.mats) {
      if (m.envMap === tex) continue;
      const had = !!m.envMap; m.envMap = tex; m.envMapIntensity = tex ? (m.userData._env0 ?? 1) * this.gain : (m.userData._env0 ?? 1);
      if (had !== !!tex) m.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- targets
  // [carlook] lodRef: the material programs see the mip count of a cube of this size (the tier's), whatever the real size
  ensureProbe(size, lodRef = size) {
    if (this.probe && this.probe.size === size && this.probe.lodRef === lodRef) return this.probe;
    this.disposeProbe();
    // Roughness comes from the GPU mip chain of the cube itself (one glGenerateMipmap per frame). three's own PMREM
    // filter costs 3-6 ms per update here, far too much for a probe that refreshes every frame. The materials see the
    // cube through a proxy texture flagged as prefiltered, so three samples mip = f(roughness) and never reprocesses it.
    const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    const cam = new THREE.CubeCamera(0.3, 6500, rt); cam.layers.enable(HALO_LAYER);
    cam.coordinateSystem = this.gl.coordinateSystem; cam.updateCoordinateSystem();
    const env = new THREE.CubeTexture();
    env.name = 'CarProbe'; env.isRenderTargetTexture = true; env.isPMREMTexture = true; env.mapping = THREE.CubeReflectionMapping;
    env.type = THREE.HalfFloatType; env.colorSpace = rt.texture.colorSpace; env.generateMipmaps = false;
    for (let w = lodRef; w >= 1; w >>= 1) env.mipmaps.push({ width: w, height: w });
    // [nan] the face is drawn here first (same size, its own depth), then copied into the cube through PROBE_COPY_FS
    const scratch = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const copy = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: PROBE_COPY_VS, fragmentShader: PROBE_COPY_FS, uniforms: { tSrc: { value: scratch.texture }, uA: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    this.probe = { size, lodRef, rt, cam, env, scratch, copy, filled: false };
    return this.probe;
  }
  disposeProbe() { const P = this.probe; if (!P) return; this.bind(null); this.gl.properties.remove(P.env); P.rt.dispose(); P.scratch.dispose(); P.copy.material.dispose(); P.copy.dispose(); this.probe = null; }
  ensurePlanar(w, h) {
    if (this.planar && this.planar.width === w && this.planar.height === h) return this.planar;
    if (this.planar) this.planar.dispose();
    this.planar = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false });
    return this.planar;
  }

  // ---------------------------------------------------------------- per frame
  // view: { menu, showroom, photo } from the game (menus get depth of field, driving gets motion blur)
  update(dt, camera, view) {
    const r = this.renderer, P = (r.photoreal && r.q.photo) || {}, gl = this.gl, road = this.road, sunL = this.level.sun;
    this.frame++;
    // [perf] layers: the main view and the shadow maps see everything (the shadow maps also the car's merged caster, the main
    // view not); the reflections skip foliage cards, and small props too below high
    if (this.reclass && this.reclass.length && this.frame >= this.reclass[0] + (this.frame0 ?? (this.frame0 = this.frame))) { this.reclass.shift(); this.classify(); this.normalsFixed += repairNormals(this.scene); poolStandIns(this.level, this.level.root); }
    if (camera) camera.layers.mask = MAIN_MASK | (camera.layers.mask & ~SHADOW_MASK & ~(1 << HALO_LAYER) & ~(1 << PROBE_ONLY_LAYER));
    const reflMask = (1 << 0) | (1 << HALO_LAYER) | (P.reflectSmall === false ? 0 : 1 << SMALL_LAYER);
    this.planarCam.layers.mask = reflMask | (1 << SMALL_LAYER) | (1 << NOPROBE_LAYER);    // the mirror keeps the barriers and posts that line the road at every tier
    for (const L of [sunL, this.level.farSun, this.level.lampSpot]) if (L && L.shadow) L.shadow.camera.layers.mask = SHADOW_MASK;
    // menus / garage: nothing that casts moves, so the sun shadow map is drawn once and kept
    if (sunL && sunL.shadow) { const freeze = !!(view && view.menu) && (this.stillN || 0) > 8 && !!sunL.shadow.map; if (sunL.shadow.autoUpdate === freeze) { sunL.shadow.autoUpdate = !freeze; sunL.shadow.needsUpdate = true; } }
    if (r.pipe) r.pipe.frameTimer(true);                         // GPU frame time (dynamic resolution) includes the reflection passes
    this.updateMainHalo();                                       // [lights] (uses last frame's halo weights: one frame behind, smooth anyway)
    if (POOL.patched.length && this.frame % 15 === 0) poolCheck(this.gl);   // [lights] a material the stand-in pushed past the texture units goes without it
    if (view && view.menu) { if (!this._menuFix) { this._menuFix = true; this.normalsFixed = (this.normalsFixed || 0) + repairNormals(this.scene); } } else this._menuFix = false;   // [nan] the garage's own models, once per visit
    if (r.pipe) {                                                // the post pipeline needs the car's rigid motion (TAA, motion blur) and where to focus
      if (this.model) { this.model.root.updateMatrixWorld(true); r.pipe.setCar(this.model.root.matrixWorld, this.model.dims); } else r.pipe.setCar(null);
      if (view) r.pipe.setView(view);
    }
    // the first frame of a level belongs to the main view: it renders the shadow maps the reflection passes reuse
    // (materials first drawn without them leave their shadow samplers unbound: every later draw is rejected)
    const sun = this.level.sun;
    if (gl.shadowMap.enabled && sun && sun.castShadow && !(sun.shadow && sun.shadow.map)) return;
    const prevRT = gl.getRenderTarget(), prevFace = gl.getActiveCubeFace(), prevMip = gl.getActiveMipmapLevel(), prevAuto = gl.autoClear, prevShadow = gl.shadowMap.autoUpdate;
    gl.autoClear = true; gl.shadowMap.autoUpdate = false;                     // reuse the main view's shadow map
    const fog2 = r.pipe && r.pipe.atmos ? r.pipe.atmos.uniforms.uAtFog2.value : null;
    if (fog2) fog2.w = 0;                                                      // reflections have no haze pass: the materials add the sun in-scatter themselves
    const planarOn = this.wet && (P.planar || 0) > 0 && road && road.uniforms && road.uniforms.uPlanarOn;
    if (road && road.uniforms && road.uniforms.uPlanarOn) road.uniforms.uPlanarOn.value = 0;   // the probe must not sample a mirror made for another camera
    // ---- car probe
    if ((P.probe | 0) > 0 && this.model && this.mats.length) {
      const tierSize = P.probeSize || 256, wantSize = Math.max(tierSize, (this.level.env && this.level.env.probeSize) || 0);   // [carlook] the garage asks for a sharper probe
      this.uLod.value = Math.log2(wantSize / tierSize);
      const pr = this.ensureProbe(wantSize, tierSize), root = this.model.root; pr.cam.layers.mask = reflMask | (1 << PROBE_ONLY_LAYER);
      const t0 = performance.now(), pos = _p.copy(root.position); pos.y += 0.95;
      const jump = pr.cam.position.distanceToSquared(pos) > 25;            // a reset / teleport: the old faces are of somewhere else
      pr.cam.position.copy(pos); pr.cam.updateMatrixWorld(true);
      this.uProbe.value.set(pos.x, pos.y, pos.z, root.position.y); this.uProbeOn.value = 1;
      // the proxy box: the level's own room if it has one (garage), else a box round the car, floored by the road under it
      const envL = this.level.env || {}, room = envL.probeRoom;
      COAT.gain.value = envL.coatGain ?? (room ? 1 : TRACK_COAT_GAIN);   // [carlook] clear-coat reflection strength: garage 1, maps stronger
      if (room) { this.uBox0.value.fromArray(room[0]); this.uBox1.value.fromArray(room[1]); }
      else { const R = envL.probeRadius ?? 40; this.uBox0.value.set(pos.x - R, root.position.y, pos.z - R); this.uBox1.value.set(pos.x + R, pos.y + 60, pos.z + R); }
      const hidden = [];
      // [split] the lights inside the body (headlights) stay: a probe pass with fewer lights than the main view made three
      // re-validate every material of the map twice a frame (Night City: 370 a frame), and the paint now mirrors their beam
      if (!this._lamps || this._lampsOf !== root || this.frame - this._lampsAt > 90) { this._lampsOf = root; this._lampsAt = this.frame; this._lamps = new Set(); root.traverse((o) => { if (o.isLight) for (let p = o; p && p !== root; p = p.parent) this._lamps.add(p); }); }
      const hide = (o) => { for (const c of o.children) { if (c.isLight || !c.visible) continue; if (!this._lamps.has(c)) { c.visible = false; hidden.push(c); } else if (c.isMesh) { this._lampMask = this._lampMask || new Map(); this._lampMask.set(c, c.layers.mask); c.layers.mask = 0; hide(c); } else hide(c); } };
      hide(root);
      this.level._xsHold = true;                                               // the level's extra shadow maps must not be drawn while the car is hidden
      // a parked car in an unchanged spot needs no new faces once every face has caught up (garage, menus, the countdown)
      const still = this.lastProbe && this.lastProbe.distanceToSquared(root.position) < 4e-4;
      this.stillN = still ? (this.stillN || 0) + 1 : 0; (this.lastProbe || (this.lastProbe = new THREE.Vector3())).copy(root.position);
      // [refl] faces per frame: the tier's probe count, at least one EVERY frame while the car moves (probeEvery is no longer a
      // skip: a face every other frame left each face 12 frames old, the reflections stepped at 5 Hz); medium / low draw theirs at
      // a smaller size instead (probeEvery 2 = half the edge, a quarter of the fill). A redrawn face is blended over the old one
      // (uA) and its capture point moves the same way, so the reflections glide; a stopped car keeps refreshing until every face
      // has converged, then stops.
      const fresh = this.dirty || !pr.filled || jump, per = Math.max(1, P.probe | 0), cycle = Math.ceil(6 / per);
      const every = Math.max(1, P.probeEvery | 0 || 1);   // [gapE] laptop tiers (medium / mhigh: 2): a face every other frame while moving
      const n = fresh ? 6 : this.stillN > cycle * 4 + 2 ? 0 : every > 1 && this.frame % every !== 0 ? 0 : Math.min(6, per);
      const alpha = fresh ? 1 : still ? 0.6 : 0.55;
      // [atmo] the sky seen in the paint is graded toward neutral (env.probeSat, default 0.7; probeTint rgb): a saturated
      // sunset photo otherwise turns every car purple / orange; the car keeps its own paint colour
      const skyG = this.level.sky && this.level.sky.uniforms.uGrade, pt = envL.probeTint || [1, 1, 1];
      if (skyG && n) skyG.value.set(pt[0], pt[1], pt[2], envL.probeSat ?? 0.7);
      for (let k = 0; k < 6; k++) this.faceAge[k]++;
      pr.copy.material.uniforms.uA.value = alpha;
      // [probe] which face: after a cut all six in order; while driving the face the camera sees most of in the paint, by age x
      // weight. From a chase camera the car shows its rear, sides and roof, which mirror what is behind, beside and above it;
      // what lies straight ahead only shows in the grazing rim of the silhouette. Faces looking back toward the camera weigh 1,
      // the sideways / up / down ones 0.8, the one looking ahead 0.4: the faces that show refresh ~25 % more often (and a
      // stopped car still converges every face, the ages keep growing). P.probePrio: false = the old round robin.
      const toCam = camera && P.probePrio !== false ? _view.copy(camera.position).sub(pos) : null; if (toCam) toCam.normalize();
      const pick = (i) => {
        if (fresh || !toCam) return this.face;
        let best = 0, bs = -1;
        for (let k = 0; k < 6; k++) { const a = k >> 1, sg = k & 1 ? -1 : 1, d = sg * (a === 0 ? toCam.x : a === 1 ? toCam.y : toCam.z), w = d > 0.35 ? 1 : d < -0.35 ? 0.4 : 0.8, sc = (this.faceAge[k] + 1) * w; if (sc > bs) { bs = sc; best = k; } }
        return best;
      };
      for (let i = 0; i < n; i++) {
        this.face = pick(i);
        pr.rt.texture.mipmapsAutoUpdate = i === n - 1;                           // one mip rebuild per frame, after the last face
        gl.setRenderTarget(pr.scratch);                                          // [nan] drawn flat, then copied in finite and clamped
        gl.render(this.scene, pr.cam.children[this.face]);
        { const st = this.renderer.pipe && this.renderer.pipe.fxPass; if (st && st.renderInto) { try { st.renderInto(gl, pr.cam.children[this.face], undefined, pr.rt.width, pr.rt.height); } catch (e) { /* optional */ } } }   // [fx] tire smoke and flames in the paint's reflections (no-op while the stage is empty)
        gl.setRenderTarget(pr.rt, this.face); pr.copy.render(gl);
        if (alpha >= 1) this.uFace.value[this.face].copy(pos); else this.uFace.value[this.face].lerp(pos, alpha);
        this.faceAge[this.face] = 0;
        this.face = (this.face + 1) % 6;
      }
      if (skyG) skyG.value.set(1, 1, 1, 1);
      for (const c of hidden) c.visible = true;
      if (this._lampMask) { for (const [c, m] of this._lampMask) c.layers.mask = m; this._lampMask.clear(); }
      this.level._xsHold = false;
      this.stats.probeFaces = n; this.probeMs = performance.now() - t0;
      if (n) gl.properties.get(pr.env).__webglTexture = gl.properties.get(pr.rt.texture).__webglTexture;
      pr.filled = true;
      this.bind(pr.env);
    } else { this.uProbeOn.value = 0; if (this.probe) this.disposeProbe(); this.bind(null); this.stillN = 0; }
    // ---- planar road mirror
    if (planarOn && camera) {
      const w = Math.max(64, Math.round(r.pipe.w * P.planar)), h = Math.max(64, Math.round(r.pipe.h * P.planar));
      const rt = this.ensurePlanar(w, h);
      // the mirror plane is the road under the car, tilted with it on banked or sloping road
      if (this.model) { _p.copy(this.model.root.position); this.n.set(0, 1, 0).applyQuaternion(this.model.root.quaternion); if (this.n.y < 0.5) this.n.set(0, 1, 0); }
      else { _p.copy(camera.position); _p.y -= 1.5; this.n.set(0, 1, 0); }
      this.planeP = this.planeP || new THREE.Vector3(); this.planeP.copy(_p);
      // [perf] planarEvery (medium): the mirror is redrawn every N frames; in between the last image is shown through the
      // projection it was drawn with (one frame old, under ripples and blur)
      const every = Math.max(1, P.planarEvery | 0 || 1), reuse = every > 1 && this.planarKept === rt && (this.frame + 1) % every !== 0 && !this.dirty;   // (odd frames: the probe takes the even ones)
      if (reuse) { road.uniforms.tPlanar.value = rt.texture; road.uniforms.uPlanarOn.value = 1; this.stats.planar = 0; }
      else if (_view.subVectors(camera.position, _p).dot(this.n) > 0.02) {
        this.mirror(camera); this.planarKept = rt;
        const mesh = road.surfaceMesh, vis = mesh.visible; mesh.visible = false;         // it samples the target being drawn
        gl.setRenderTarget(rt); gl.render(this.scene, this.planarCam);
        mesh.visible = vis;
        this.mirrorParticles(rt);
        road.uniforms.tPlanar.value = rt.texture; road.uniforms.uPlanarMat.value.copy(this.texMat); road.uniforms.uPlanarOn.value = 1;
        this.stats.planar = 1;
      }
    } else { this.stats.planar = 0; this.planarKept = null; if (this.planar && !planarOn) { this.planar.dispose(); this.planar = null; } }
    this.dirty = false;
    gl.setRenderTarget(prevRT, prevFace, prevMip); gl.autoClear = prevAuto; gl.shadowMap.autoUpdate = prevShadow;
  }

  // Soft particles (tire smoke, spray, flames) live in the effects stage, not in the scene: draw them over the mirror image too.
  // Their soft depth test belongs to the main view, so here it is pointed at a far depth (no fade, no occlusion: the mirror
  // is blurred and rippled anyway).
  mirrorParticles(rt) {
    const st = this.renderer.pipe && this.renderer.pipe.fxPass, gl = this.gl;
    if (!st || !st.scene || !st.uniforms || st.enabled === false || (st.active && !st.active())) return;
    try {
      if (!Reflections.farDepth) { const t = new THREE.DataTexture(new Float32Array([1e6, 1e6, 1e6, 1e6]), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; Reflections.farDepth = t; }
      const U = st.uniforms, d0 = U.tFxDepth.value, rx = U.uFxRes.value.x, ry = U.uFxRes.value.y, auto = gl.autoClear;
      U.tFxDepth.value = Reflections.farDepth; U.uFxRes.value.set(rt.width, rt.height);
      gl.autoClear = false; gl.setRenderTarget(rt); gl.render(st.scene, this.planarCam); gl.autoClear = auto;
      U.tFxDepth.value = d0; U.uFxRes.value.set(rx, ry);
    } catch (e) { /* optional */ }
  }

  // mirror `camera` about the plane (this.planeP, this.n) (as three's Reflector: reflected pose + oblique near plane)
  mirror(camera) {
    const cam = this.planarCam, _n = this.n;
    _p.copy(this.planeP);
    camera.updateMatrixWorld();
    const camPos = _look.setFromMatrixPosition(camera.matrixWorld).clone();
    _view.subVectors(_p, camPos).reflect(_n).negate().add(_p);
    _rot.extractRotation(camera.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(camPos);
    _target.subVectors(_p, _look).reflect(_n).negate().add(_p);
    cam.position.copy(_view); cam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n); cam.lookAt(_target);
    cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.texMat.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // oblique near plane = the road plane, so nothing below the surface leaks into the mirror
    _plane.setFromNormalAndCoplanarPoint(_n, _p).applyMatrix4(cam.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const pm = cam.projectionMatrix, e = pm.elements;
    _q.x = (Math.sign(_clip.x) + e[8]) / e[0]; _q.y = (Math.sign(_clip.y) + e[9]) / e[5]; _q.z = -1; _q.w = (1 + e[10]) / e[14];
    _clip.multiplyScalar(2 / _clip.dot(_q));
    e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z + 1 - 0.003; e[14] = _clip.w;
    cam.projectionMatrixInverse.copy(pm).invert();
  }

  dispose() { if (this.contact) { this.contact.removeFromParent(); this.contact.geometry.dispose(); this.contact.material.dispose(); this.contact = null; }
    for (const h of this.halos) { h.removeFromParent(); h.material.dispose(); h.geometry && h.geometry.dispose(); } this.halos = []; this.release(); this.disposeProbe(); if (this.planar) { this.planar.dispose(); this.planar = null; } }
}

