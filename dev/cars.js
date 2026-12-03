// Car preview (no rAF loop: every call renders ONE frame synchronously once the car is loaded).
//   await cars.load('id')                                   → loads (cached) a manifest car
//   cars.show('id', 'rear34', { paint, steer, spin, lights: { head, brake, reverse }, env: 'studio'|'outdoor'|'night', markers, exposure })
//   await cars.snap('id', 'front34', opts, 'shotname')      → load + show + save dev/shots/shotname.jpg
//   await cars.loadUrl('key', '/drift/cars/_review/key/car.glb', entry?)   → any prepared GLB (candidates)
//   cars.list()  cars.info('id')  cars.views
// URL: cars.html?id=apex&view=rear34&paint=%23c8102e
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { listCars, loadCar, loadCarFromUrl, setCarsBase } from '../src/drift/carmodel.js';

setCarsBase('/drift/cars/');
const canvas = document.getElementById('c'), info = document.getElementById('info');
const W = 1280, H = 720;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, W / H, 0.05, 500);
const pmrem = new THREE.PMREMGenerator(renderer);

// ---- environments ---------------------------------------------------------------------------------------------
function skyScene({ zenith, horizon, ground, sunDir, sunColor, sunSize = 0.9994, sunGlow = 6 }) {
  const s = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { zenith: { value: new THREE.Color(zenith) }, horizon: { value: new THREE.Color(horizon) }, ground: { value: new THREE.Color(ground) },
      sunDir: { value: sunDir.clone().normalize() }, sunColor: { value: new THREE.Color(sunColor) }, sunSize: { value: sunSize }, sunGlow: { value: sunGlow } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 zenith, horizon, ground, sunDir, sunColor; uniform float sunSize, sunGlow;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 sky = mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.45));
        vec3 col = h > 0.0 ? sky : mix(horizon * 0.55, ground, clamp(-h * 6.0, 0.0, 1.0));
        float c = dot(d, sunDir);
        col += sunColor * (smoothstep(sunSize, sunSize + 0.0003, c) * 60.0 + pow(max(c, 0.0), 220.0) * sunGlow + pow(max(c, 0.0), 12.0) * 0.35);
        // a few soft cloud bands for reflections to catch
        float band = smoothstep(0.55, 1.0, sin(d.x * 5.0 + sin(d.z * 3.0) * 1.7) * sin(d.z * 4.0 + d.x * 2.0)) * smoothstep(0.02, 0.35, h) * (1.0 - smoothstep(0.5, 0.9, h));
        col = mix(col, vec3(1.0, 0.98, 0.95) * 1.25, band * 0.55);
        gl_FragColor = vec4(col, 1.0); }`,
  });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat));
  return s;
}
const ENVS = {};
function env(name) {
  if (ENVS[name]) return ENVS[name];
  let e;
  if (name === 'studio') {
    const rt = pmrem.fromScene(new RoomEnvironment(), 0.03);
    e = { tex: rt.texture, bg: new THREE.Color(0x15181c), envI: 1.0, sun: { dir: new THREE.Vector3(-3, 7, -4), color: 0xffffff, i: 1.2 }, hemi: 0.0, ground: 0x3a3c40, exposure: 0.8 };
  } else if (name === 'night') {
    const s = skyScene({ zenith: 0x02040a, horizon: 0x0a1020, ground: 0x030303, sunDir: new THREE.Vector3(-0.4, 0.5, 0.3), sunColor: 0x223355, sunGlow: 0.5 });
    const rt = pmrem.fromScene(s, 0.02);
    e = { tex: rt.texture, bg: new THREE.Color(0x020308), envI: 1.0, sun: { dir: new THREE.Vector3(-4, 6, 3), color: 0x8fa8ff, i: 0.25 }, hemi: 0.0, ground: 0x141414, exposure: 1.1 };
  } else {
    const sunDir = new THREE.Vector3(-0.5, 0.6, -0.35);
    const s = skyScene({ zenith: 0x3f78c4, horizon: 0xd6e2ee, ground: 0x77736c, sunDir, sunColor: 0xfff0d8 });
    const rt = pmrem.fromScene(s, 0.0);
    e = { tex: rt.texture, bgScene: s, bg: null, envI: 1.0, sun: { dir: sunDir.clone().multiplyScalar(12), color: 0xfff1dc, i: 2.6 }, hemi: 0.0, ground: 0x8a8a8c, exposure: 0.62 };
  }
  return (ENVS[name] = e);
}

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.012;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 40 }); sun.shadow.radius = 4;
scene.add(sun, sun.target);

// ground: asphalt-like, receives the sun shadow; plus a soft contact (ambient occlusion) blob under the car
function noiseTex(size, fn) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const d = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { const v = fn(i % size, (i / size) | 0); d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(160, 160); t.anisotropy = 8; return t;
}
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x4b4b4d, roughness: 0.82, metalness: 0,
  map: noiseTex(256, () => 150 + rnd() * 90), roughnessMap: noiseTex(256, () => 190 + rnd() * 65) });
groundMat.map.colorSpace = THREE.SRGBColorSpace;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), groundMat); ground.receiveShadow = true; scene.add(ground);
function contactTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 512); g.filter = 'blur(26px)'; g.fillStyle = '#000';
  g.beginPath(); g.roundRect(52, 60, 152, 392, 46); g.fill(); g.filter = 'none';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ map: contactTex(), transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, toneMapped: false }));
contact.position.y = 0.004; contact.renderOrder = -1; scene.add(contact);

// ---- cars -----------------------------------------------------------------------------------------------------
const loaded = new Map();    // key -> CarModel
let current = null, manifest = [];
const markers = new THREE.Group(); scene.add(markers);
const mk = (color) => new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color, depthTest: false, toneMapped: false }));

async function load(id, opts) {
  if (loaded.has(id)) return loaded.get(id);
  if (!manifest.length) manifest = await listCars().catch(() => []);
  const car = await loadCar(id, opts);
  loaded.set(id, car); return car;
}
async function loadUrl(key, url, entry = {}) {
  if (loaded.has(key)) { loaded.get(key).dispose(); loaded.delete(key); }
  const car = await loadCarFromUrl(url, { id: key, ...entry });
  loaded.set(key, car); return car;
}
function bounds(car) { const b = new THREE.Box3().setFromObject(car.root); return b; }

const VIEWS = {
  front34: { dir: [-0.62, 0.2, -0.72], dist: 1.0, fov: 30 },
  rear34: { dir: [0.62, 0.2, 0.72], dist: 1.0, fov: 30 },
  front34r: { dir: [0.62, 0.2, -0.72], dist: 1.0, fov: 30 },
  rear34l: { dir: [-0.62, 0.2, 0.72], dist: 1.0, fov: 30 },
  side: { dir: [-1, 0.06, 0], dist: 0.95, fov: 28 },
  sideR: { dir: [1, 0.06, 0], dist: 0.95, fov: 28 },
  front: { dir: [0, 0.1, -1], dist: 0.8, fov: 28 },
  rear: { dir: [0, 0.1, 1], dist: 0.8, fov: 28 },
  top: { pos: [0, 10.5, 0.01], target: [0, 0, 0], fov: 30 },
  under: { dir: [0.2, -1, 0.3], dist: 1.0, fov: 28 },
  chase: { pos: [0, 1.75, 5.2], target: [0, 0.85, -1.0], fov: 55 },        // like the game camera: 5 m behind
  chaseLow: { pos: [1.6, 0.9, 4.6], target: [0, 0.6, 0], fov: 45 },
  wheelF: { pos: [-2.1, 0.55, -2.3], target: [-0.8, 0.33, -1.3], fov: 24 },
  wheelR: { pos: [-2.2, 0.55, 2.2], target: [-0.8, 0.35, 1.3], fov: 24 },
  cabin: { pos: [-2.4, 1.35, -0.6], target: [0, 0.95, 0.1], fov: 30 },
  tail: { pos: [0.9, 0.75, 3.6], target: [0.2, 0.7, 2.0], fov: 32 },
  nose: { pos: [-0.9, 0.7, -3.7], target: [-0.2, 0.6, -2.0], fov: 32 },
};
function setView(car, view) {
  const v = typeof view === 'string' ? (VIEWS[view] || VIEWS.front34) : view;
  const b = bounds(car), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
  camera.fov = v.fov || 30;
  if (v.pos) { camera.position.fromArray(v.pos); camera.lookAt(new THREE.Vector3().fromArray(v.target || [0, 0.6, 0])); }
  else {
    const d = new THREE.Vector3().fromArray(v.dir).normalize();
    const r = 0.5 * Math.hypot(size.x, size.y, size.z);
    const dist = (r / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * (v.dist || 1.0) * 0.62;
    const tgt = new THREE.Vector3(c.x, c.y * 0.9, c.z);
    camera.position.copy(tgt).addScaledVector(d, dist); camera.position.y = Math.max(camera.position.y, v.dir[1] < 0 ? -50 : 0.25); camera.lookAt(tgt);
  }
  camera.updateProjectionMatrix();
}

function show(id, view = 'front34', o = {}) {
  const car = loaded.get(id);
  if (!car) return load(id).then(() => show(id, view, o));
  for (const c of loaded.values()) if (c.root.parent) scene.remove(c.root);
  scene.add(car.root); current = car;
  const e = env(o.env || 'outdoor');
  scene.environment = e.tex; scene.environmentIntensity = e.envI;
  scene.background = e.bg || e.tex; scene.backgroundBlurriness = e.bg ? 0 : 0.0; if (!e.bg && e.bgScene) scene.background = e.tex;
  sun.color.set(e.sun.color); sun.intensity = e.sun.i; sun.position.copy(e.sun.dir).setLength(14); sun.target.position.set(0, 0, 0);
  groundMat.color.set(e.ground);
  renderer.toneMappingExposure = o.exposure ?? e.exposure;
  if (o.paint) car.setPaint(o.paint, o.finish);
  const L = o.lights === true ? { head: 1, brake: 0, reverse: 0 } : (o.lights || { head: 0, brake: 0, reverse: 0 });
  car.setLights({ head: L.head || 0, brake: L.brake || 0, reverse: L.reverse || 0 });
  const steer = o.steer || 0, spin = o.spin || 0, heave = o.heave || 0;
  car.steer.forEach((s) => { if (s) s.rotation.y = steer; });
  car.wheels.forEach((w) => { w.rotation.x = spin; });
  car.hubs.forEach((h) => { if (h.userData.rest) h.position.y = h.userData.rest.y + heave; });
  car.body.rotation.set(o.pitch || 0, 0, o.roll || 0);
  car.root.rotation.y = o.yaw || 0;
  const b = bounds(car), size = b.getSize(new THREE.Vector3());
  contact.scale.set(size.x * 1.35, 1, size.z * 1.22); contact.position.set((b.min.x + b.max.x) / 2, 0.004, (b.min.z + b.max.z) / 2);
  contact.visible = o.contact !== false; ground.visible = o.ground !== false;
  markers.clear();
  if (o.markers) {
    car.root.updateMatrixWorld(true);
    const add = (pts, color) => pts.forEach((p) => { const m = mk(color); m.position.copy(p).applyMatrix4(car.root.matrixWorld); m.renderOrder = 10; markers.add(m); });
    add(car.exhausts, 0x00ff66); add(car.headlights, 0x00c8ff); add(car.taillights, 0xff00ff);
    add((car.entry.wheels || []).map((p) => new THREE.Vector3(...p)), 0xffff00);
    add([new THREE.Vector3(0, 0, 0)], 0xffffff);
  }
  setView(car, view);
  renderer.render(scene, camera);
  let tris = 0, meshes = 0; car.root.traverse((m) => { if (m.isMesh) { meshes++; tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } });
  info.textContent = `${id}  view=${typeof view === 'string' ? view : 'custom'}  env=${o.env || 'outdoor'}  paint=${car.paint}\n${Math.round(tris)} tris · ${meshes} meshes · calls ${renderer.info.render.calls}\nsize ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`;
  return { id, tris: Math.round(tris), meshes, calls: renderer.info.render.calls, size: size.toArray().map((v) => +v.toFixed(3)) };
}
async function shot(name) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  c.getContext('2d').drawImage(renderer.domElement, 0, 0, W, H);
  const r = await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
  return r.ok;
}
async function snap(id, view, o, name) {
  if (!loaded.has(id)) await load(id);
  const r = show(id, view, o);
  // same task as the render: grab the pixels before anything else touches the canvas
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(renderer.domElement, 0, 0, W, H);
  await fetch('/__shot?name=' + (name || `${id}_${view}`), { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
  return r;
}
function info_(id) {
  const car = loaded.get(id); if (!car) return null;
  const mats = {}; car.root.traverse((m) => { if (m.isMesh) for (const mm of Array.isArray(m.material) ? m.material : [m.material]) mats[mm.name] = (mats[mm.name] || 0) + 1; });
  const nodes = []; car.root.traverse((n) => { if (!n.isMesh || /^(wheel|caliper)_/.test(n.name)) if (/^(body|hub_|steer_|wheel_|caliper_)/.test(n.name)) nodes.push(n.name + '<' + (n.parent?.name || '')); });
  return { mats, nodes, wheels: car.hubs.map((h) => h.position.toArray().map((v) => +v.toFixed(4))) };
}
// orthographic elevation with a 0.1 m grid (labels every 0.5 m): read exhaust / lamp coordinates off the picture.
//   await cars.ortho('id', 'rear'|'front'|'side', { x0, x1, y0, y1 }, 'shot')      x = car X (rear/front) or Z (side), y = height
const gridG = new THREE.Group(); scene.add(gridG);
async function ortho(id, face = 'rear', box = {}, name) {
  if (!loaded.has(id)) await load(id);
  const car = loaded.get(id); show(id, 'rear', { env: 'studio', contact: false });
  const x0 = box.x0 ?? -1.2, x1 = box.x1 ?? 1.2, y0 = box.y0 ?? 0, y1 = box.y1 ?? (x1 - x0) * H / W + y0;
  const cam = new THREE.OrthographicCamera(x0, x1, y1, y0, 0.01, 30);
  gridG.clear();
  const b = bounds(car); const pts = [], pts5 = [];
  const plane = face === 'rear' ? b.max.z + 0.02 : face === 'front' ? b.min.z - 0.02 : b.min.x - 0.02;
  const P = (u, v) => face === 'side' ? [plane, v, u] : [face === 'rear' ? u : -u, v, plane];
  for (let u = Math.ceil(x0 * 10) / 10; u <= x1 + 1e-6; u += 0.1) (Math.abs(Math.round(u * 10)) % 5 === 0 ? pts5 : pts).push(...P(u, y0), ...P(u, y1));
  for (let v = Math.ceil(y0 * 10) / 10; v <= y1 + 1e-6; v += 0.1) (Math.abs(Math.round(v * 10)) % 5 === 0 ? pts5 : pts).push(...P(x0, v), ...P(x1, v));
  const mkl = (p, c, o) => new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, toneMapped: false }));
  gridG.add(mkl(pts, 0x00ffff, 0.35), mkl(pts5, 0xffff00, 0.9));
  if (face === 'rear') { cam.position.set(0, 0, b.max.z + 5); cam.lookAt(0, 0, 0); cam.rotation.set(0, 0, 0); }
  else if (face === 'front') { cam.position.set(0, 0, b.min.z - 5); cam.rotation.set(0, Math.PI, 0); }
  else { cam.position.set(b.min.x - 5, 0, 0); cam.rotation.set(0, -Math.PI / 2, 0); }
  cam.updateMatrixWorld(); ground.visible = false; contact.visible = false; markers.clear();
  if (box.markers) { const add = (pts_, color) => pts_.forEach((p) => { const m = mk(color); m.scale.setScalar(0.4); m.position.copy(p); m.renderOrder = 10; markers.add(m); }); add(car.exhausts, 0x00ff66); add(car.headlights, 0x00c8ff); add(car.taillights, 0xff00ff); }
  renderer.render(scene, cam); gridG.clear(); ground.visible = true;
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(renderer.domElement, 0, 0, W, H);
  await fetch('/__shot?name=' + (name || `${id}_ortho_${face}`), { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) });
  return { x0, x1, y0, y1 };
}
// first surfaces hit by a ray along -Z (from behind) or +Z (from the front) at car-space (x, y): depth of an exhaust tip, a lamp...
function probe(id, x, y, from = 'rear') {
  const car = loaded.get(id); car.root.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(new THREE.Vector3(x, y, from === 'rear' ? 6 : -6), new THREE.Vector3(0, 0, from === 'rear' ? -1 : 1));
  return rc.intersectObject(car.root, true).slice(0, 6).map((h) => [+h.point.z.toFixed(3), h.object.material.name]);
}
window.cars = { show, load, loadUrl, snap, shot, ortho, probe, api: { loadCar, listCars, loadCarFromUrl }, info: info_, list: async () => (manifest = await listCars()), views: Object.keys(VIEWS), renderer, scene, camera, loaded, THREE };

const q = new URLSearchParams(location.search);
(async () => {
  try {
    manifest = await listCars().catch(() => []);
    const id = q.get('id') || manifest[0]?.id;
    if (id) { await load(id); show(id, q.get('view') || 'front34', { paint: q.get('paint') || undefined, env: q.get('env') || undefined }); }
    else info.textContent = 'no manifest yet: use cars.loadUrl(key, url)';
  } catch (e) { info.textContent = 'error: ' + e.message; console.error(e); }
  window.cars.ready = true;
})();
