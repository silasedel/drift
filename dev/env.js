// Environment asset preview (textures + props). Renders ONE frame per call (no rAF loop), so it works in a hidden tab.
//   await env.tex('asphalt')                  20 x 20 m plane tiled at real scale, low sun, 4.5 m car-sized box
//   await env.tex('rock', { wall: true })     same, plus a 20 x 6 m vertical wall (cliff / tunnel / container textures)
//   await env.prop('cone')                    one prop next to the car box (camera frames it)
//   await env.sheet(page = 0, perPage = 24)   all props laid out on a grid (sorted by footprint)
//   env.view('low' | 'top' | 'graze' | 'close' | { pos:[x,y,z], target:[x,y,z], fov })
//   env.sun(elevationDeg, azimuthDeg)   env.wire(true)   env.exposure(v)
//   env.night(true, { lampAt: [x, y, z], power })   dark scene + one spot light (e.g. at a lamp prop's manifest lights.positions[0])
//   await env.prop('cone', { instanced: true })     exercises loadPropMeshes → InstancedMesh; { groundTex: 'grass' } swaps the floor
//   await env.shot('name')                    render + save dev/shots/name.jpg (through the dev server)
//   await env.quad('name', ['low','graze','top','close'])   four views in one 2 x 2 montage file
//   await env.props4('name', [four prop names])  2 x 2 montage of four props
//   env.list()                                { tex: [...], props: [...] }
// URL: env.html?tex=asphalt  |  env.html?prop=cone  |  env.html?sheet=0
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { loadTexSet, texMaterial, loadProp, loadPropMeshes, listProps, loadSky, loadGrassCards, TEX_SETS, GRASS_CARDS } from '../src/drift/assets.js';

const W = 1280, H = 720, EXPOSURE = 0.32;
const canvas = document.getElementById('c'), info = document.getElementById('info');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false); canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = EXPOSURE;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, W / H, 0.05, 4000);
const sun = new THREE.DirectionalLight(0xffffff, 3.0);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// physical sky → background + PMREM environment (image-based light for every material)
const sky = new Sky(); sky.scale.setScalar(3000);
const su = sky.material.uniforms; su.turbidity.value = 4; su.rayleigh.value = 1.6; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.8;
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null, isNight = false;
const sunDir = new THREE.Vector3();
function setSun(elev = 16, azim = 105) {
  const phi = THREE.MathUtils.degToRad(90 - elev), theta = THREE.MathUtils.degToRad(azim);
  sunDir.setFromSphericalCoords(1, phi, theta);
  su.sunPosition.value.copy(sunDir);
  const skyScene = new THREE.Scene(); skyScene.add(sky);
  if (envRT) envRT.dispose();
  envRT = pmrem.fromScene(skyScene, 0, 1, 5000);
  scene.add(sky);
  scene.environment = envRT.texture; scene.environmentIntensity = isNight ? 0.03 : 1.0;
  const warm = THREE.MathUtils.clamp(elev / 30, 0, 1);
  sun.color.setRGB(1.0, 0.72 + 0.26 * warm, 0.50 + 0.46 * warm);
  sun.intensity = isNight ? 0.02 : 9.0;
  sky.visible = !isNight; scene.background = isNight ? new THREE.Color(0x020308) : null;
  fitShadow(18);
}
function fitShadow(r, c = new THREE.Vector3()) {
  sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, r * 4);
  const s = sun.shadow.camera; s.left = -r; s.right = r; s.top = r; s.bottom = -r; s.near = 0.5; s.far = r * 9; s.updateProjectionMatrix();
  sun.shadow.normalBias = 0.02 + r * 0.004; sun.shadow.bias = -0.0002 - r * 0.00002;
}

// stage
const stage = new THREE.Group(); scene.add(stage);
const carBox = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.3, 4.5).translate(0, 0.65, 0), new THREE.MeshStandardMaterial({ color: 0xd8401c, roughness: 0.45, metalness: 0.0 }));
carBox.castShadow = carBox.receiveShadow = true; scene.add(carBox);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x55595c, roughness: 0.95 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), groundMat);
ground.receiveShadow = true; ground.position.y = -0.002; scene.add(ground);
const lamp = new THREE.SpotLight(0xffe2b0, 0, 60, 1.0, 0.6, 1.6); lamp.castShadow = false; scene.add(lamp, lamp.target);

function clearStage() {
  for (const o of [...stage.children]) { stage.remove(o); o.traverse?.((m) => { if (m.isMesh && m.userData.own) { m.geometry.dispose(); } }); }
}
const VIEWS = {
  low: { pos: [7.5, 1.35, 9.5], target: [0, 0.5, 0], fov: 42 },      // driver-ish eye height
  graze: { pos: [3.2, 0.55, 12], target: [0, 0.2, -2], fov: 40 },    // grazing: tiling / repetition banding
  top: { pos: [0, 30, 0.01], target: [0, 0, 0], fov: 40 },           // seams
  close: { pos: [1.6, 0.9, 3.6], target: [0, 0, 1.8], fov: 40 },     // texel detail
  wall: { pos: [5, 1.5, 9], target: [-1, 2.2, -9], fov: 50 },
};
function view(v = 'low') {
  const p = typeof v === 'string' ? VIEWS[v] : v;
  camera.position.set(...p.pos); camera.fov = p.fov || 45; camera.near = p.near || 0.05; camera.updateProjectionMatrix(); camera.lookAt(...p.target); camera.updateMatrixWorld();
  return render();
}
function render() {
  renderer.render(scene, camera);
  const r = renderer.info.render; return `${r.calls} calls, ${r.triangles} tris`;
}
async function shot(name = 'env', w = W, h = H) {
  render();
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(renderer.domElement, 0, 0, w, h);
  const res = await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
  return 'dev/shots/' + name + '.jpg ' + res.status;
}

// 2 x 2 montage of views in one file (cheap to review): await env.quad('shotname', ['low','graze','top','close'])
async function quad(name, views = ['low', 'graze', 'top', 'close'], fn) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  for (let i = 0; i < views.length; i++) {
    if (fn) await fn(views[i], i); else view(views[i]);
    render(); g.drawImage(renderer.domElement, (i % 2) * W / 2, Math.floor(i / 2) * H / 2, W / 2, H / 2);
  }
  const res = await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
  return 'dev/shots/' + name + '.jpg ' + res.status;
}
async function tex(name, { wall = false, size = 20, viewName, tile } = {}) {
  clearStage(); ground.visible = true; carBox.visible = true; carBox.position.set(0, 0, 0); carBox.rotation.y = 0.5;
  const t = tile || (TEX_SETS[name] && TEX_SETS[name].tile) || 4;
  const mat = await texMaterial(name, { repeat: size / t, aniso: 16 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat); plane.receiveShadow = true; plane.userData.own = true; stage.add(plane);
  if (wall) {
    const wm = await texMaterial(name, { repeat: [size / t, 6 / t], aniso: 16 });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(size, 6), wm); w.position.set(0, 3, -size / 2); w.castShadow = w.receiveShadow = true; w.userData.own = true; stage.add(w);
  }
  fitShadow(16);
  const s = await loadTexSet(name);
  info.textContent = `tex ${name}  tile ${t} m  ${s.missing ? 'MISSING' : s.map.image.width + 'px'}`;
  view(viewName || (wall ? 'wall' : 'low'));
  return info.textContent;
}

function frameBox(box, dir = [0.9, 0.42, 1.0], fov = 38) {
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.y, s.z, 1.5) * 0.5 + 0.2 * s.length();
  const d = r / Math.sin(THREE.MathUtils.degToRad(fov) / 2) * 0.62;
  const v = new THREE.Vector3(...dir).normalize();
  camera.position.copy(c).addScaledVector(v, d); camera.position.y = Math.max(camera.position.y, 0.4);
  camera.fov = fov; camera.near = Math.max(0.05, d / 400); camera.far = 6000; camera.updateProjectionMatrix(); camera.lookAt(c); camera.updateMatrixWorld();
  fitShadow(Math.max(8, r * 1.4), c);
}
async function prop(name, { dir, yaw = 0, groundTex = 'asphalt', instanced = false, box = true } = {}) {
  clearStage();
  const p = await loadProp(name); if (!p) return 'unknown prop ' + name;
  const gm = groundTex ? await texMaterial(groundTex, { repeat: 60 / ((TEX_SETS[groundTex] || {}).tile || 4), aniso: 16 }) : groundMat;
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), gm); pl.receiveShadow = true; pl.userData.own = true; stage.add(pl); ground.visible = true;
  let o;
  if (instanced) {   // exercise loadPropMeshes → InstancedMesh (3 copies)
    o = new THREE.Group();
    for (const { geometry, material } of await loadPropMeshes(name)) {
      const im = new THREE.InstancedMesh(geometry, material, 3); im.castShadow = im.receiveShadow = true;
      for (let i = 0; i < 3; i++) im.setMatrixAt(i, new THREE.Matrix4().makeRotationY(i * 0.7).setPosition((i - 1) * (p.size.x + 0.6), 0, 0));
      o.add(im);
    }
  } else { o = p.scene.clone(); o.rotation.y = yaw; }
  stage.add(o);
  const b = new THREE.Box3().setFromObject(o);
  // the car box sits behind-left of the prop (away from the camera) so it gives scale without hiding small props
  const sz0 = b.getSize(new THREE.Vector3()), big = Math.max(sz0.x, sz0.y, sz0.z);
  carBox.visible = box; carBox.rotation.y = 0; carBox.position.set(b.min.x - 1.5, 0, b.min.z - 0.5);
  const all = b.clone(); if (box && big > 2.2) all.expandByObject(carBox);
  else { const c0 = b.getCenter(new THREE.Vector3()); all.expandByPoint(c0.clone().add(new THREE.Vector3(-1.1, 0, -0.8))); all.expandByPoint(c0.clone().add(new THREE.Vector3(0.8, 0, 0.8))); }
  frameBox(all, dir);
  const sz = b.getSize(new THREE.Vector3());
  info.textContent = `prop ${name}  manifest ${p.size.toArray().map((v) => v.toFixed(2)).join(' x ')} m  measured ${sz.x.toFixed(2)} x ${sz.y.toFixed(2)} x ${sz.z.toFixed(2)}  min.y ${b.min.y.toFixed(3)}  centre ${((b.min.x + b.max.x) / 2).toFixed(3)},${((b.min.z + b.max.z) / 2).toFixed(3)}  ${p.tris} tris${p.missing ? '  MISSING FILE' : ''}`;
  render(); return info.textContent;
}
async function sheet(page = 0, perPage = 24, { filter, groundTex = 'concrete' } = {}) {
  clearStage(); carBox.visible = true;
  let list = listProps().filter((p) => !filter || new RegExp(filter).test(p.name) || (p.tags || []).some((t) => new RegExp(filter).test(t)));
  list = [...list].sort((a, b) => Math.max(a.size[0], a.size[2]) - Math.max(b.size[0], b.size[2])).slice(page * perPage, (page + 1) * perPage);
  const loaded = await Promise.all(list.map((p) => loadProp(p.name)));
  let x = 0, z = 0, rowDepth = 0; const rowW = Math.max(18, Math.sqrt(list.reduce((s, p) => s + (p.size[0] + 1.2) * (p.size[2] + 1.2), 0)) * 1.5);
  const all = new THREE.Box3(); const placed = [];
  list.forEach((p, i) => {
    const o = loaded[i].scene.clone(); const w = p.size[0], d = p.size[2];
    if (x > 0 && x + w > rowW) { x = 0; z += rowDepth + 1.5; rowDepth = 0; }
    o.position.set(x + w / 2, 0, z + d / 2); stage.add(o); placed.push(p.name);
    x += w + 1.2; rowDepth = Math.max(rowDepth, d);
  });
  all.setFromObject(stage);
  carBox.rotation.y = 0; carBox.position.set(all.min.x - 2, 0, all.min.z + 2.25); all.expandByObject(carBox);
  const ext = all.getSize(new THREE.Vector3()), c = all.getCenter(new THREE.Vector3());
  const gm = await texMaterial(groundTex, { repeat: 400 / ((TEX_SETS[groundTex] || {}).tile || 4), aniso: 16 });
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), gm); pl.position.set(c.x, 0, c.z); pl.receiveShadow = true; pl.userData.own = true; stage.add(pl);
  frameBox(all, [0.25, 0.75, 1.0], 36);
  info.textContent = `sheet ${page}: ${placed.join(', ')}`;
  render(); return info.textContent;
}
function night(on = true, { lampAt = [0, 9, 4], power = 900 } = {}) {
  isNight = on; setSun();
  lamp.intensity = on ? power : 0; lamp.position.set(...lampAt); lamp.target.position.set(lampAt[0], 0, lampAt[2] - 3);
  renderer.toneMappingExposure = on ? 1.0 : EXPOSURE;
  return render();
}
function wire(on = true) { scene.traverse((o) => { if (o.isMesh && o !== ground) for (const m of [].concat(o.material)) m.wireframe = on; }); return render(); }

// four props in one montage file: await env.props4('shot', ['cone','barrel','crate','pallet'])
async function props4(name, list, opts = {}) { return quad(name, list, (n) => prop(n, opts)); }
window.env = { props4,
  THREE, scene, camera, renderer, stage, tex, prop, sheet, view, render, shot, quad, night, wire, frameBox,
  sun: (e, a) => { setSun(e, a); return render(); },
  exposure: (v) => { renderer.toneMappingExposure = v; return render(); },
  list: () => ({ tex: Object.keys(TEX_SETS), props: listProps().map((p) => p.name) }),
  assets: { loadTexSet, texMaterial, loadProp, loadPropMeshes, listProps, loadSky, loadGrassCards, GRASS_CARDS },
  ready: false,
};
setSun(); view('low');
const q = new URLSearchParams(location.search);
(async () => {
  try {
    if (q.get('tex')) await tex(q.get('tex'), { wall: q.has('wall') });
    else if (q.get('prop')) await prop(q.get('prop'));
    else if (q.has('sheet')) await sheet(+q.get('sheet') || 0);
    else info.textContent = 'env ready: env.tex(name) / env.prop(name) / env.sheet()';
  } catch (e) { info.textContent = 'ERROR ' + e.message; console.error(e); }
  window.env.ready = true;
})();
