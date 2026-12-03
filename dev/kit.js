// Obstacle kit preview. Drive from the console:
//   kit.list()                              → builder names
//   kit.show('rockArch', { seed: 3 }, 'far') → build + frame + render ONE frame (no rAF loop)
//   kit.view('near' | 'far' | 'under' | 'side' | 'top' | 'fly' | 'back' | { pos:[x,y,z], target:[x,y,z], fov })
//   kit.mode('tex' | 'clay' | 'wire')        → textured / vertex-colour only / wireframe overlay
//   kit.stats()                              → triangle counts per part
// URL: kit.html?name=viaduct&view=far&opts={"ruin":0.5}
import * as THREE from 'three';
import { initTexgen } from '../src/core/texgen.js';
import { triplanarMaterial } from '../src/core/materials.js';
import * as rocks from '../src/run/kit/rocks.js';
import * as structures from '../src/run/kit/structures.js';

const NON_BUILDERS = new Set(['hash3', 'smin', 'smax', 'blocky', 'polygonize', 'meshToGeometry', 'Soup', 'mergeGeos', 'makeParts', 'makeRock', 'demoRings']);
const builders = {};
for (const mod of [rocks, structures]) for (const k of Object.keys(mod)) if (typeof mod[k] === 'function' && !NON_BUILDERS.has(k) && /^[a-z]/.test(k)) builders[k] = mod[k];

const canvas = document.getElementById('c'), info = document.getElementById('info');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
initTexgen(renderer);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb6cf);
const camera = new THREE.PerspectiveCamera(50, 1, 1, 20000);
const hemi = new THREE.HemisphereLight(0xbfd3ee, 0x74624f, 1.1);
const sun = new THREE.DirectionalLight(0xffdcb0, 3.4);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(hemi, sun, sun.target);
const head = new THREE.PointLight(0xfff0dd, 0, 0, 1.2); scene.add(head);

const groundMat = new THREE.MeshStandardMaterial({ color: 0x8b8378, roughness: 1 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), groundMat);
ground.receiveShadow = true; scene.add(ground);
// 14 m wingspan jet stand-in (14 x 4 x 16)
const jet = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 16), new THREE.MeshStandardMaterial({ color: 0xff5a1e, emissive: 0x5a1800, roughness: 0.5 }));
jet.castShadow = true; scene.add(jet);

const TINTS = { sandstone: 0xd29a6c, granite: 0x9a9da3, ice: 0xc4e6ff };
const mats = {};
function material(mat, style) {
  const key = mat + ':' + (mat === 'rock' ? style : '');
  if (mats[key]) return mats[key];
  let m;
  if (mat === 'rock') m = triplanarMaterial('rock', { color: TINTS[style] ?? TINTS.sandstone, roughness: 0.95 });
  else if (mat === 'stone') m = triplanarMaterial('stone', { color: 0xd8d0bd, roughness: 0.92 });
  else if (mat === 'metal') m = triplanarMaterial('metal', { color: 0x8f9aa6, roughness: 0.5, metalness: 0.65 });
  else if (mat === 'ice') m = new THREE.MeshPhysicalMaterial({ color: 0xc8e8ff, vertexColors: true, roughness: 0.22, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: 0x143a5c, emissiveIntensity: 0.35 });
  else if (mat === 'wood') m = new THREE.MeshStandardMaterial({ color: 0x6f5238, vertexColors: true, roughness: 0.9 });
  else if (mat === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  else m = new THREE.MeshBasicMaterial({ color: 0x050608 });
  return (mats[key] = m);
}
const clayMat = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, vertexColors: true, roughness: 0.95 });
const wireMat = new THREE.MeshBasicMaterial({ color: 0x101010, wireframe: true, transparent: true, opacity: 0.35 });

const group = new THREE.Group(); scene.add(group);
const state = { name: null, parts: null, box: new THREE.Box3(), mode: 'tex', view: 'far', ms: 0, style: 'sandstone', groundY: 0 };
// pieces whose y=0 is not the ground: where to put the preview ground plane
const GROUND = {
  colossusRing: (b, o) => -(o.radius ?? 60) * 1.6, relayGate: (b, o) => -(o.radius ?? 26) * 2.2, rockBridge: () => -110, overhang: () => -70,
  stalactites: (b, o) => -(o.maxLength ?? 24) * 2.2, chainSpan: (b, o) => -(o.sag ?? 40) - 90,
};

function resize() {
  const w = window.innerWidth || 1280, h = window.innerHeight || 720;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
function render() {
  resize();
  renderer.render(scene, camera);
  const s = stats();
  info.textContent = `${state.name}  ${JSON.stringify(state.opts)}  view=${typeof state.view === 'string' ? state.view : 'custom'} mode=${state.mode}\n` +
    `build ${state.ms.toFixed(0)} ms · ${s.total} tris · ` + s.parts.map((p) => `${p.mat}${p.solid ? '' : '(deco)'}:${p.tris}`).join('  ') +
    `\nsize ${state.size.map((v) => v.toFixed(0)).join(' × ')} m  y[${state.box.min.y.toFixed(0)}, ${state.box.max.y.toFixed(0)}]`;
}
function stats() {
  const parts = (state.parts || []).map((p) => ({ mat: p.mat, solid: p.solid !== false, tris: (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3, verts: p.geometry.attributes.position.count }));
  return { name: state.name, ms: Math.round(state.ms), total: parts.reduce((a, p) => a + p.tris, 0), parts, info: state.parts?.info };
}
function applyMode() {
  for (const m of [...group.children]) if (m.userData.wire) group.remove(m);
  for (const m of [...group.children]) {
    const p = m.userData.part;
    m.material = state.mode === 'tex' ? material(p.mat, state.style) : (p.mat === 'glow' || p.mat === 'dark') ? material(p.mat) : clayMat;
    if (state.mode === 'wire') { const w = new THREE.Mesh(m.geometry, wireMat); w.userData.wire = true; group.add(w); }
  }
}
function view(v = state.view) {
  state.view = v;
  const b = state.box, c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
  const gy = state.groundY;
  // frame the part that is above the preview ground
  const lo = Math.max(b.min.y, gy), cy = (lo + b.max.y) / 2, hh = (b.max.y - lo) / 2;
  const r = Math.max(sz.x * 0.5, hh, sz.z * 0.35), zn = c.z - sz.z * 0.5, zf = c.z + sz.z * 0.5;
  camera.fov = 50;
  let pos, tgt = new THREE.Vector3(c.x, cy, c.z);
  if (typeof v === 'object') { pos = new THREE.Vector3(...v.pos); tgt = new THREE.Vector3(...v.target); camera.fov = v.fov ?? 50; }
  else if (v === 'far') pos = new THREE.Vector3(c.x + r * 0.55, lo + hh * 0.9, zn - r * 2.2);
  else if (v === 'back') pos = new THREE.Vector3(c.x - r * 0.6, lo + hh * 1.1, zf + r * 2.2);
  else if (v === 'near') { pos = new THREE.Vector3(c.x - r * 0.42, lo + hh * 0.55, c.z - Math.max(sz.z * 0.5, 0) - r * 0.55); tgt.set(c.x + r * 0.2, lo + hh * 1.05, c.z); camera.fov = 62; }
  else if (v === 'under') { pos = new THREE.Vector3(c.x - r * 0.12, lo + Math.max(6, hh * 0.12), c.z - sz.z * 0.5 - r * 0.5); tgt.set(c.x + r * 0.1, lo + hh * 1.5, c.z + sz.z * 0.2); camera.fov = 75; }
  else if (v === 'side') pos = new THREE.Vector3(c.x - sz.x * 0.5 - r * 2.0, lo + hh * 0.9, c.z - r * 0.8);
  else if (v === 'sideR') pos = new THREE.Vector3(c.x + sz.x * 0.5 + r * 2.0, lo + hh * 0.7, c.z - r * 1.0);
  else if (v === 'top') pos = new THREE.Vector3(c.x + r * 0.3, b.max.y + r * 2.0, c.z - r * 0.9);
  else if (v === 'fly') { pos = new THREE.Vector3(jet.position.x, jet.position.y + 6, jet.position.z - 40); tgt.set(jet.position.x, jet.position.y + 2, c.z + 200); camera.fov = 70; }
  else pos = new THREE.Vector3(c.x, cy, c.z - r * 2.5);
  // keep the key light on the faces the camera sees
  const R = state.R, flip = (v === 'back' || (typeof v === 'object' && v.sun === 'back')) ? -1 : 1, sxs = (v === 'sideR' || (typeof v === 'object' && v.sun === 'right')) ? -1 : 1;
  sun.position.set(c.x - R * 0.75 * sxs, Math.max(b.max.y, c.y) + R * 0.62, c.z - R * 0.8 * flip);
  camera.position.copy(pos); camera.lookAt(tgt);
  head.position.copy(pos); head.intensity = (typeof v === 'object' && v.head) ? v.head : 0; camera.near = Math.max(0.5, r * 0.004); camera.far = r * 40 + 4000; camera.updateProjectionMatrix();
  render();
  return stats();
}
function show(name, opts = {}, v = 'far') {
  if (typeof opts === 'string') opts = opts ? JSON.parse(opts) : {};
  const fn = builders[name];
  if (!fn) throw new Error('no builder ' + name + ' — have: ' + Object.keys(builders).join(', '));
  for (const m of [...group.children]) { group.remove(m); if (!m.userData.wire) m.geometry.dispose(); }
  const t0 = performance.now();
  const parts = fn(opts);
  state.ms = performance.now() - t0;
  Object.assign(state, { name, opts, parts, style: opts.style ?? (name === 'rockPillar' ? 'sandstone' : 'sandstone') });
  if (parts.info?.style) state.style = parts.info.style;
  state.box.makeEmpty();
  for (const p of parts) {
    const m = new THREE.Mesh(p.geometry, material(p.mat, state.style));
    m.userData.part = p; m.castShadow = p.mat !== 'glow'; m.receiveShadow = p.mat !== 'glow';
    group.add(m);
    p.geometry.computeBoundingBox(); state.box.union(p.geometry.boundingBox);
  }
  const b = state.box, sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  state.size = [sz.x, sz.y, sz.z];
  state.groundY = opts.groundY ?? (GROUND[name] ? GROUND[name](b, opts) : 0);
  ground.position.y = state.groundY; ground.visible = opts.ground !== false;
  // jet stand-in: on the flight line, in front of the piece
  const jy = parts.info?.jetY ?? (GROUND[name] ? (name === 'colossusRing' || name === 'relayGate' ? 0 : state.groundY + 40) : Math.min(30, b.max.y * 0.3));
  jet.position.set(parts.info?.jetX ?? 0, jy, b.min.z - 10);
  const R = state.R = Math.max(sz.x, sz.y, sz.z) * 0.75 + 30;
  sun.target.position.copy(c); sun.target.updateMatrixWorld();
  const sc = sun.shadow.camera; sc.left = -R * 1.5; sc.right = R * 1.5; sc.top = R * 1.5; sc.bottom = -R * 1.5; sc.near = 1; sc.far = R * 6; sc.updateProjectionMatrix();
  sun.shadow.normalBias = R / 400;
  applyMode();
  return view(v);
}
function mode(m) { state.mode = m; applyMode(); render(); return m; }

window.kit = { show, view, mode, stats, list: () => Object.keys(builders), THREE, scene, camera, renderer, state, builders };
window.addEventListener('resize', () => state.name && render());
const q = new URLSearchParams(location.search);
try { show(q.get('name') || 'rockArch', q.get('opts') || '{}', q.get('view') || 'far'); } catch (e) { info.textContent = String(e.stack || e); console.error(e); }
