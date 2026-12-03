// Structures kit preview (built set-pieces). Drive from the console — every call renders ONE frame
// synchronously (no rAF loop, no audio):
//   kit.list()                                        → builder names
//   kit.show('viaduct', { ruin: 0.5, seed: 3 }, 'far') → build + frame + render
//   kit.view('far' | 'near' | 'through' | 'side' | 'back' | 'top' | 'under' | { pos, target, fov })
//   kit.mode('tex' | 'clay' | 'wire')                 → textured / vertex colour only / wire overlay
//   kit.env('day' | 'night' | 'space')                → lighting preset
//   kit.stats()                                       → tris per part, build ms
//   kit.bench(n)                                      → average build ms + tris for every builder
// URL: structs.html?name=viaduct&view=far&opts={"ruin":0.5}
import * as THREE from 'three';
import { initTexgen } from '../src/core/texgen.js';
import { triplanarMaterial } from '../src/core/materials.js';
import * as structures from '../src/run/kit/structures.js';

const builders = {};
for (const k of Object.keys(structures)) if (typeof structures[k] === 'function' && /^[a-z]/.test(k)) builders[k] = structures[k];

const canvas = document.getElementById('c'), info = document.getElementById('info');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
initTexgen(renderer);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 1, 20000);
const hemi = new THREE.HemisphereLight(0xbfd3ee, 0x74624f, 1.0);
const sun = new THREE.DirectionalLight(0xffd2a0, 3.6);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004;
scene.add(hemi, sun, sun.target);

const groundMat = new THREE.MeshStandardMaterial({ color: 0x857c70, roughness: 1 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000).rotateX(-Math.PI / 2), groundMat);
ground.receiveShadow = true; scene.add(ground);
// 14 m wingspan jet stand-in (14 x 4 x 16)
const jet = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 16), new THREE.MeshStandardMaterial({ color: 0xff5a1e, emissive: 0x7a2200, roughness: 0.5 }));
jet.castShadow = true; scene.add(jet);

const ENVS = {
  day: { bg: 0x9fb6cf, hemi: [0xbfd3ee, 0x74624f, 1.0], sun: [0xffd2a0, 3.6], ground: 0x857c70, stone: 0xd8cfbc, metal: 0x8a939e, exposure: 1.0 },
  night: { bg: 0x0a0d18, hemi: [0x3a4a7a, 0x1a1420, 0.9], sun: [0x8fa8ff, 0.9], ground: 0x14161c, stone: 0xb9b4ac, metal: 0x7d848e, exposure: 1.1 },
  space: { bg: 0x04050a, hemi: [0x5a6a8a, 0x2a2420, 0.55], sun: [0xfff4e6, 3.4], ground: 0x2a2d33, stone: 0xc8c8c8, metal: 0x8a9098, exposure: 1.0 },
};
const ENV_OF = { skyBridge: 'night', holoSign: 'night', stationArch: 'space', pipeRun: 'space' };
const mats = {};
function material(mat) {
  const E = ENVS[state.env], key = mat + ':' + state.env;
  if (mats[key]) return mats[key];
  let m;
  if (mat === 'stone') m = triplanarMaterial('stone', { color: E.stone, roughness: 0.92 });
  else if (mat === 'metal') m = triplanarMaterial('metal', { color: E.metal, roughness: 0.5, metalness: 0.65 });
  else if (mat === 'rock') m = triplanarMaterial('rock', { color: 0xb39a80, roughness: 0.95 });
  else if (mat === 'wood') m = new THREE.MeshStandardMaterial({ color: 0x6f5238, vertexColors: true, roughness: 0.9 });
  else if (mat === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  else m = new THREE.MeshStandardMaterial({ color: 0x08090b, vertexColors: true, roughness: 1 });
  return (mats[key] = m);
}
const clayMat = new THREE.MeshStandardMaterial({ color: 0xd0d0d0, vertexColors: true, roughness: 0.95 });
const wireMat = new THREE.MeshBasicMaterial({ color: 0x101010, wireframe: true, transparent: true, opacity: 0.35 });

const group = new THREE.Group(); scene.add(group);
const state = { name: null, parts: null, box: new THREE.Box3(), mode: 'tex', view: 'far', ms: 0, env: 'day', groundY: 0, R: 100 };

function resize() {
  const w = window.innerWidth || 1280, h = window.innerHeight || 720;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
function stats() {
  const parts = (state.parts || []).map((p) => ({ mat: p.mat, solid: p.solid !== false, tris: (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3, verts: p.geometry.attributes.position.count }));
  return { name: state.name, ms: +state.ms.toFixed(1), total: parts.reduce((a, p) => a + p.tris, 0), parts, info: state.parts?.info };
}
function render() {
  resize();
  renderer.render(scene, camera);
  const s = stats();
  info.textContent = `${state.name}  ${JSON.stringify(state.opts)}  view=${typeof state.view === 'string' ? state.view : 'custom'} mode=${state.mode} env=${state.env}\n` +
    `build ${state.ms.toFixed(1)} ms · ${s.total} tris · ` + s.parts.map((p) => `${p.mat}${p.solid ? '' : '(deco)'}:${p.tris}`).join('  ') +
    `\nsize ${state.size.map((v) => v.toFixed(0)).join(' × ')} m  y[${state.box.min.y.toFixed(0)}, ${state.box.max.y.toFixed(0)}]  ground ${state.groundY.toFixed(0)}`;
}
// image-based fill light from a simple gradient sky (the game uses a PMREM of its sky at ~0.5)
const pmrem = new THREE.PMREMGenerator(renderer), envCache = {};
function envMap(name) {
  if (envCache[name]) return envCache[name];
  const E = ENVS[name], s = new THREE.Scene(), top = new THREE.Color(E.hemi[0]), bot = new THREE.Color(E.hemi[1]), hor = new THREE.Color(E.bg).lerp(new THREE.Color(0xffffff), name === 'day' ? 0.35 : 0.05);
  const g = new THREE.SphereGeometry(50, 24, 16), col = [], p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 50, c = y > 0 ? hor.clone().lerp(top, Math.min(1, y * 1.6)) : hor.clone().lerp(bot, Math.min(1, -y * 3)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  if (name !== 'night') { const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(E.sun[0]).multiplyScalar(6) })); sunDisc.position.set(-28, 22, -30); s.add(sunDisc); }
  return (envCache[name] = pmrem.fromScene(s, 0.02).texture);
}
function applyEnv() {
  const E = ENVS[state.env];
  scene.environment = envMap(state.env); scene.environmentIntensity = state.env === 'day' ? 0.55 : 0.5;
  scene.background = new THREE.Color(E.bg);
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2];
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1];
  groundMat.color.set(E.ground); renderer.toneMappingExposure = E.exposure;
}
function applyMode() {
  for (const m of [...group.children]) if (m.userData.wire) group.remove(m);
  for (const m of [...group.children]) {
    const p = m.userData.part;
    m.material = state.mode === 'tex' ? material(p.mat) : (p.mat === 'glow' || p.mat === 'dark') ? material(p.mat) : clayMat;
    if (state.mode === 'wire') { const w = new THREE.Mesh(m.geometry, wireMat); w.userData.wire = true; group.add(w); }
  }
}
function view(v = state.view) {
  state.view = v;
  const b = state.box, c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
  const gy = state.groundY, lo = Math.max(b.min.y, gy), cy = (lo + b.max.y) / 2, hh = (b.max.y - lo) / 2;
  const r = Math.max(sz.x * 0.5, hh, sz.z * 0.35), zn = b.min.z, zf = b.max.z;
  const fl = state.fly;
  camera.fov = 50;
  let pos, tgt = new THREE.Vector3(c.x, cy, c.z), sunFlip = 1, sunSide = 1;
  if (typeof v === 'object') { pos = new THREE.Vector3(...v.pos); tgt = new THREE.Vector3(...v.target); camera.fov = v.fov ?? 50; if (v.sun === 'back') sunFlip = -1; if (v.sun === 'right') sunSide = -1; }
  else if (v === 'far') pos = new THREE.Vector3(c.x + r * 0.6, lo + hh * 0.95, zn - r * 2.3);
  else if (v === 'back') { pos = new THREE.Vector3(c.x - r * 0.6, lo + hh * 1.1, zf + r * 2.2); sunFlip = -1; }
  else if (v === 'near') { pos = new THREE.Vector3(c.x - r * 0.42, lo + hh * 0.55, zn - r * 0.55); tgt.set(c.x + r * 0.2, lo + hh * 1.05, c.z); camera.fov = 62; }
  else if (v === 'under') { pos = new THREE.Vector3(fl[0] - r * 0.1, fl[1] - 4, zn - r * 0.3); tgt.set(fl[0] + r * 0.12, fl[1] + hh * 1.3, c.z + sz.z * 0.2); camera.fov = 75; }
  else if (v === 'through') { pos = new THREE.Vector3(fl[0], fl[1] + 5, zn - Math.max(60, r * 1.1)); tgt.set(fl[0], fl[1] + 3, zf + 200); camera.fov = 70; }
  else if (v === 'side') pos = new THREE.Vector3(b.min.x - r * 1.9, lo + hh * 0.9, c.z - r * 0.9);
  else if (v === 'top') pos = new THREE.Vector3(c.x + r * 0.3, b.max.y + r * 1.9, c.z - r * 0.9);
  else pos = new THREE.Vector3(c.x, cy, zn - r * 2.5);
  const R = state.R;
  sun.position.set(c.x - R * 0.8 * sunSide, Math.max(b.max.y, c.y) + R * 0.55, c.z - R * 0.85 * sunFlip);
  camera.position.copy(pos); camera.lookAt(tgt);
  camera.near = Math.max(0.5, r * 0.004); camera.far = r * 40 + 4000; camera.updateProjectionMatrix();
  render();
  return stats();
}
function show(name, opts = {}, v = 'far') {
  if (typeof opts === 'string') opts = opts ? JSON.parse(opts) : {};
  const fn = builders[name];
  if (!fn) throw new Error('no builder ' + name + ' — have: ' + Object.keys(builders).join(', '));
  for (const m of [...group.children]) { group.remove(m); if (!m.userData.wire) m.geometry.dispose(); }
  const { env: envOpt, groundY: gOpt, ...bopts } = opts;
  const t0 = performance.now();
  const parts = fn(bopts);
  state.ms = performance.now() - t0;
  Object.assign(state, { name, opts, parts, env: envOpt ?? ENV_OF[name] ?? 'day' });
  applyEnv();
  state.box.makeEmpty();
  for (const p of parts) {
    const m = new THREE.Mesh(p.geometry, material(p.mat));
    m.userData.part = p; m.castShadow = p.mat !== 'glow'; m.receiveShadow = p.mat !== 'glow';
    group.add(m);
    p.geometry.computeBoundingBox(); state.box.union(p.geometry.boundingBox);
  }
  const b = state.box, sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  state.size = [sz.x, sz.y, sz.z];
  const inf = parts.info || {};
  state.groundY = gOpt ?? inf.groundY ?? 0;
  ground.position.y = state.groundY; ground.visible = opts.ground !== false;
  state.fly = inf.fly ?? [0, Math.min(40, b.max.y * 0.3)];
  jet.position.set(state.fly[0], state.fly[1], b.min.z - 12);
  const R = state.R = Math.max(sz.x, b.max.y - state.groundY, sz.z) * 0.75 + 30;
  sun.target.position.copy(c); sun.target.updateMatrixWorld();
  const sc = sun.shadow.camera; sc.left = -R * 1.5; sc.right = R * 1.5; sc.top = R * 1.5; sc.bottom = -R * 1.5; sc.near = 1; sc.far = R * 6; sc.updateProjectionMatrix();
  sun.shadow.normalBias = R / 500;
  applyMode();
  return view(v);
}
function mode(m) { state.mode = m; applyMode(); render(); return m; }
function env(e) { state.env = e; applyEnv(); applyMode(); render(); return e; }
function bench(n = 5) {
  const out = {};
  for (const k of Object.keys(builders)) {
    let ms = 0, tris = 0;
    for (let i = 0; i < n; i++) { const t0 = performance.now(); const parts = builders[k]({ seed: 11 + i * 7 }); ms += performance.now() - t0; tris = 0; for (const p of parts) { tris += (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3; p.geometry.dispose(); } }
    out[k] = { ms: +(ms / n).toFixed(1), tris };
  }
  return out;
}

// Flies rays along ±Z through every info.openings entry of the current piece and reports hits on
// solid parts (must be 0), plus NaN / normal sanity for all parts.
function verify() {
  const rc = new THREE.Raycaster(), b = state.box, out = { openings: [], bad: 0 };
  const solids = group.children.filter((m) => !m.userData.wire && m.userData.part.solid !== false);
  for (const m of group.children) { if (m.userData.wire) continue; const g = m.geometry; for (const n of ['position', 'normal', 'color']) { const a = g.attributes[n].array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { out.bad++; break; } } const nn = g.attributes.normal.array; let z = 0; for (let i = 0; i < nn.length; i += 3) if (Math.abs(Math.hypot(nn[i], nn[i + 1], nn[i + 2]) - 1) > 0.02) z++; if (z) out.badNormals = (out.badNormals || 0) + z; }
  for (const o of state.parts.info?.openings || []) {
    let hits = 0, rays = 0;
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const u = i / 6, v = j / 6; if (o.shape === 'ellipse' && u * u + v * v > 0.97) continue;
      const x = o.x + u * o.rx * 0.99, y = o.y + v * o.ry * 0.99;
      for (const d of [1, -1]) { rc.set(new THREE.Vector3(x, y, d > 0 ? b.min.z - 50 : b.max.z + 50), new THREE.Vector3(0, 0, d)); rays++; if (rc.intersectObjects(solids, false).length) hits++; }
    }
    out.openings.push({ x: +o.x.toFixed(1), y: +o.y.toFixed(1), rx: +o.rx.toFixed(1), ry: +o.ry.toFixed(1), rays, hits });
  }
  return out;
}
window.kit = { show, view, mode, env, stats, bench, verify, list: () => Object.keys(builders), THREE, scene, camera, renderer, state, builders };
window.addEventListener('resize', () => state.name && render());
const q = new URLSearchParams(location.search);
try { const first = q.get('name') || Object.keys(builders)[0]; if (first) show(first, q.get('opts') || '{}', q.get('view') || 'far'); else info.textContent = 'no builders exported yet'; } catch (e) { info.textContent = String(e.stack || e); console.error(e); }
