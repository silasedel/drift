// Standalone preview for src/run/kit/flora.js.  Every call renders ONE frame synchronously.
//   flora.show(name, { seed, time, view:'front'|'back'|'top'|'jet'|'low', tint, dist, fov, env, sunAz, sunEl, wind })
//   flora.forest(names, count, view, { seed, time, env, lod, autumn, sunAz, sunEl, area })
//   flora.stats(name)
import * as THREE from 'three';
import { floraSpecies, floraUniforms, floraInfo, FLORA_LIST, FLORA_VARIANTS } from '../src/run/kit/flora.js';
import { RNG, Simplex } from '../src/core/noise.js';

const canvas = document.getElementById('c');
const hud = document.getElementById('hud');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 9000);
const sun = new THREE.DirectionalLight(0xffe0b0, 3.4);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xb8d0ff, 0x5a5238, 1.0);
scene.add(hemi);

const ENVS = {
  meadow: { sky: 0xbfd6ea, fog: [300, 5200], g0: 0x3e6b2c, g1: 0x6f8f3c, g2: 0x8a8a4a, sun: 0xffe0b0, sunI: 3.4, hemiS: 0xb8d0ff, hemiG: 0x5a5238, hemiI: 1.0 },
  autumn: { sky: 0xf0cfa8, fog: [300, 4800], g0: 0x6a6a30, g1: 0x9a8a3c, g2: 0x8a6a3a, sun: 0xffc890, sunI: 3.6, hemiS: 0xc8c8f0, hemiG: 0x6a5030, hemiI: 0.9 },
  desert: { sky: 0xe6d2b4, fog: [400, 6000], g0: 0xb98a58, g1: 0xd2a46c, g2: 0xa87648, sun: 0xffe2b8, sunI: 3.8, hemiS: 0xc8d8f8, hemiG: 0x9a6a40, hemiI: 1.0 },
  snow:   { sky: 0xcfdcec, fog: [300, 4500], g0: 0xdfe8f2, g1: 0xf2f6fb, g2: 0xc4d2e4, sun: 0xffe6c8, sunI: 3.2, hemiS: 0xb0c8ff, hemiG: 0x8a94a8, hemiI: 1.1 },
  cave:   { sky: 0x05070c, fog: [60, 900], g0: 0x15181e, g1: 0x1e222a, g2: 0x101216, sun: 0x8090c0, sunI: 0.35, hemiS: 0x202840, hemiG: 0x08080c, hemiI: 0.6 },
};

const noise = new Simplex(77);
let terrainAmp = 1;
const heightAt = (x, z) => terrainAmp * (Math.abs(x) * 0.22 * Math.min(1, Math.abs(x) / 60) + noise.fbm2(x * 0.004, z * 0.004, 4) * 14 + noise.noise2(x * 0.02, z * 0.02) * 1.2);

let ground = null;
const dyn = new THREE.Group();
scene.add(dyn);

function setEnv(name, amp) {
  const E = ENVS[name] || ENVS.meadow;
  terrainAmp = amp;
  scene.background = new THREE.Color(E.sky);
  scene.fog = new THREE.Fog(E.sky, E.fog[0], E.fog[1]);
  sun.color.setHex(E.sun); sun.intensity = E.sunI;
  hemi.color.setHex(E.hemiS); hemi.groundColor.setHex(E.hemiG); hemi.intensity = E.hemiI;
  if (ground) { scene.remove(ground); ground.geometry.dispose(); ground.material.dispose(); }
  const g = new THREE.PlaneGeometry(4000, 4000, 220, 220);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  const c0 = new THREE.Color(E.g0), c1 = new THREE.Color(E.g1), c2 = new THREE.Color(E.g2), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, heightAt(x, z));
    const n = noise.fbm2(x * 0.012 + 40, z * 0.012, 3) * 0.5 + 0.5, m = noise.noise2(x * 0.05, z * 0.05 + 9) * 0.5 + 0.5;
    t.copy(c0).lerp(c1, n).lerp(c2, m * 0.35);
    c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);
}

function clearDyn() {
  for (const o of [...dyn.children]) { dyn.remove(o); if (o.isInstancedMesh) o.dispose(); }
}
function setSun(center, az, el, extent) {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  const d = new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
  sun.target.position.copy(center);
  sun.position.copy(center).addScaledVector(d, extent * 3);
  const s = sun.shadow.camera;
  s.left = -extent; s.right = extent; s.top = extent; s.bottom = -extent; s.near = 1; s.far = extent * 6;
  s.updateProjectionMatrix();
  sun.shadow.normalBias = extent > 150 ? 0.25 : 0.05;
  sun.shadow.bias = extent > 150 ? -0.0008 : -0.0003;
  sun.shadow.needsUpdate = true;
  return d;
}
function render(label) {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  hud.textContent = label;
  return label;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _col = new THREE.Color();
function addInstances(sp, lod, items) {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(sp.lods[lod].geometry, sp.material, items.length);
  items.forEach((it, i) => {
    _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, it.yaw);
    _m.compose(_p.set(it.x, it.y, it.z), _q, _s.setScalar(it.s));
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, it.c);
  });
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  dyn.add(mesh);
  return mesh;
}
const tintOf = (sp, rng, mode) => {
  const list = (mode === 'autumn' && sp.autumnTints) ? sp.autumnTints : sp.tints;
  const c = new THREE.Color(rng ? rng.pick(list) : list[0]);
  if (rng) c.multiplyScalar(rng.range(0.82, 1.12));
  return c;
};

function show(name, o = {}) {
  const env = o.env || ({ cactus: 'desert', joshua: 'desert', scrub: 'desert', drygrass: 'desert', palm: 'desert', snowpine: 'snow', crystal: 'cave', glowshroom: 'cave' }[name] || 'meadow');
  setEnv(env, 0.04);
  clearDyn();
  floraUniforms.uTime.value = o.time ?? 0;
  if (o.wind != null) floraUniforms.uWind.value.z = o.wind;
  const nv = FLORA_VARIANTS[name];
  const sps = []; let maxR = 0, maxH = 0;
  for (let v = 0; v < nv; v++) { const sp = floraSpecies(name, { seed: o.seed ?? 1, variant: v }); sps.push(sp); maxR = Math.max(maxR, sp.radius); maxH = Math.max(maxH, sp.height); }
  const gap = maxR * 2.25 + 0.4;
  let x = 0;
  const info = [];
  sps.forEach((sp, v) => {
    const tint = o.tint != null ? (Array.isArray(o.tint) ? new THREE.Color(o.tint[v % o.tint.length]) : new THREE.Color(o.tint)) : new THREE.Color((o.autumn && sp.autumnTints ? sp.autumnTints : sp.tints)[v % 4]);
    sp.lods.forEach((l, li) => {
      addInstances(sp, li, [{ x, y: heightAt(x, 0), z: 0, yaw: o.yaw ?? 0.6, s: 1, c: tint }]);
      x += gap;
    });
    x += gap * 0.25;
    info.push(`v${v} ${sp.lods.map((l) => l.tris).join('/')}t h${sp.height.toFixed(1)} r${sp.radius.toFixed(1)}`);
  });
  const lastX = x - gap * 1.25;
  // 14 m scale box (jet-sized); 1 m cube for ground cover
  const boxW = maxH < 4 ? 1 : 14;
  const box = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxW * 0.25, boxW * 0.6), new THREE.MeshStandardMaterial({ color: 0xd8d8e0, roughness: 0.6 }));
  const bx = -maxR - 1 - boxW / 2;
  box.position.set(bx, boxW * 0.125 + heightAt(bx, 0) + 0.02, 0);
  box.castShadow = true; box.receiveShadow = true;
  dyn.add(box);
  let left = bx - boxW / 2, right = lastX + maxR;
  if (o.zoomTo != null) { left = o.zoomTo * gap + Math.floor(o.zoomTo / sps[0].lods.length) * gap * 0.25 - maxR * 1.15; right = left + maxR * 2.3 + (o.zoomN ? (o.zoomN - 1) * gap : 0); }
  const cx = (left + right) / 2, total = right - left;
  const center = new THREE.Vector3(cx, maxH * 0.47, 0);
  const view = o.view || 'front';
  camera.fov = o.fov ?? 36;
  const th = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), asp = window.innerWidth / window.innerHeight;
  const fitD = Math.max(total * 0.5 / th / asp, maxH * 0.6 / th) * 1.1;
  let D = fitD;
  if (o.dist) { D = o.dist; camera.fov = o.fov ?? 60; }
  const sunAz = o.sunAz ?? (view === 'back' ? -70 : 55), sunEl = o.sunEl ?? 20;
  if (view === 'front') camera.position.set(cx + D * 0.1, center.y + D * 0.14, D);
  else if (view === 'back') camera.position.set(cx - D * 0.1, center.y + D * 0.06, D);
  else if (view === 'low') camera.position.set(cx, Math.max(1.5, maxH * 0.1), D);
  else if (view === 'top') camera.position.set(cx, D * 1.0 + maxH, 0.01);
  else if (view === 'jet') camera.position.set(cx, center.y + D * 0.6, D * 0.8);
  camera.lookAt(center);
  setSun(center, sunAz, sunEl, Math.max(20, total * 0.6));
  return render(`${name} [${view}] sun ${sunAz}/${sunEl}  ${info.join('  |  ')}`);
}

function forest(names, count = 4000, view = 'jet', o = {}) {
  if (typeof names === 'string') names = [names];
  setEnv(o.env || 'meadow', 1);
  clearDyn();
  floraUniforms.uTime.value = o.time ?? 0;
  const rng = new RNG(o.seed ?? 5);
  const area = o.area ?? 600, half = area / 2;
  // camera first (lod selection depends on it)
  camera.fov = o.fov ?? 60;
  const c = new THREE.Vector3(0, heightAt(0, 0), 0);
  if (view === 'jet') { camera.position.set(8, heightAt(8, half * 0.92) + 60, half * 0.92); camera.lookAt(0, heightAt(0, 0) + 5, half * 0.92 - 330); }
  else if (view === 'low') { camera.position.set(4, heightAt(4, half * 0.6) + 28, half * 0.6); camera.lookAt(0, heightAt(0, 0) + 14, half * 0.6 - 200); }
  else if (view === 'side') { camera.position.set(-half * 0.2, heightAt(-half * 0.2, half * 1.15) + 22, half * 1.15); camera.lookAt(half * 0.25, heightAt(half * 0.3, 0) + 6, 0); }
  else if (view === 'top') { camera.position.set(0, 420, 0.01); camera.lookAt(0, 0, 0); }
  else if (view === 'far') { camera.fov = o.fov ?? 40; camera.position.set(250, 260, 1500); camera.lookAt(0, 20, 0); }
  camera.updateMatrixWorld();
  const buckets = new Map();
  const weights = o.weights || names.map(() => 1);
  const wsum = weights.reduce((a, b) => a + b, 0);
  let placed = 0, n0 = 0, n1 = 0, tris = 0, guard = 0;
  while (placed < count && guard++ < count * 30) {
    const x = rng.range(-half, half), z = rng.range(-half, half);
    const dens = noise.fbm2(x * 0.006 + 11, z * 0.006 - 4, 3) * 0.5 + 0.5;
    if (rng.next() > (o.uniform ? 1 : THREE.MathUtils.smoothstep(dens, 0.3, 0.62) * 0.95 + 0.05)) continue;
    let r = rng.next() * wsum, ni = 0;
    while (r > weights[ni]) { r -= weights[ni]; ni++; }
    const name = names[ni];
    const v = rng.int(0, FLORA_VARIANTS[name] - 1);
    const sp = floraSpecies(name, { seed: 1, variant: v });
    const y = heightAt(x, z);
    const d = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
    if (d > sp.cullDist) { placed++; continue; }
    const lod = o.lod != null ? Math.min(o.lod, sp.lods.length - 1) : (d < sp.lods[0].maxDist ? 0 : sp.lods.length - 1);
    const key = `${name}|${v}|${lod}`;
    if (!buckets.has(key)) buckets.set(key, { sp, lod, items: [] });
    buckets.get(key).items.push({ x, y, z, yaw: rng.range(0, Math.PI * 2), s: rng.range(0.7, 1.4), c: tintOf(sp, rng, o.autumn ? 'autumn' : '') });
    if (lod === 0) n0++; else n1++;
    tris += sp.lods[lod].tris;
    placed++;
  }
  for (const B of buckets.values()) addInstances(B.sp, B.lod, B.items);
  setSun(c, o.sunAz ?? 60, o.sunEl ?? 20, view === 'far' || view === 'top' ? half * 1.25 : half * 1.1);
  return render(`forest ${names.join('+')} x${count} [${view}] lod0 ${n0} lod1 ${n1} tris ${(tris / 1000).toFixed(0)}k draws ${buckets.size}`);
}

// contact sheet: every species (variant v, lod) in rows on one ground
function sheet(o = {}) {
  setEnv(o.env || 'meadow', 0.04);
  clearDyn();
  floraUniforms.uTime.value = o.time ?? 0;
  const names = o.names || FLORA_LIST;
  const big = names.filter((n) => floraSpecies(n).height >= 4), small = names.filter((n) => floraSpecies(n).height < 4);
  let maxX = 0;
  const row = (list, z, pad) => {
    let x = 0;
    for (const n of list) {
      const sp = floraSpecies(n, { seed: o.seed ?? 1, variant: o.variant ?? 0 });
      const lod = Math.min(o.lod ?? 0, sp.lods.length - 1);
      x += sp.radius + pad;
      addInstances(sp, lod, [{ x, y: heightAt(x, z), z, yaw: 0.6, s: 1, c: new THREE.Color((o.autumn && sp.autumnTints ? sp.autumnTints : sp.tints)[0]) }]);
      x += sp.radius + pad;
    }
    maxX = Math.max(maxX, x);
  };
  row(big, 0, 1.2);
  row(small, 26, 2.2);
  const center = new THREE.Vector3(maxX / 2, 9, 6);
  camera.fov = 36;
  const D = (maxX * 0.5) / Math.tan(THREE.MathUtils.degToRad(18)) / (window.innerWidth / window.innerHeight) * 1.05;
  camera.position.set(center.x + D * 0.08, center.y + D * (o.view === 'jet' ? 0.5 : 0.16), D * (o.view === 'jet' ? 0.85 : 1));
  camera.lookAt(center);
  setSun(center, o.sunAz ?? 55, o.sunEl ?? 20, maxX * 0.6);
  return render(`sheet: ${big.join(' ')} / ${small.join(' ')}`);
}

function stats(name) {
  const names = name ? [name] : FLORA_LIST;
  const out = {};
  for (const n of names) {
    out[n] = [];
    for (let v = 0; v < FLORA_VARIANTS[n]; v++) {
      const sp = floraSpecies(n, { seed: 1, variant: v });
      out[n].push({ variant: v, tris: sp.lods.map((l) => l.tris), height: +sp.height.toFixed(2), radius: +sp.radius.toFixed(2), trunkRadius: +sp.trunkRadius.toFixed(2) });
    }
  }
  return out;
}

window.flora = { show, forest, stats, sheet, list: FLORA_LIST, info: floraInfo, uniforms: floraUniforms, renderer, scene, camera, sun, THREE,
  programs: () => renderer.info.programs.map((p) => p.cacheKey.slice(0, 60)),
};
window.addEventListener('error', (e) => { hud.textContent = 'ERROR: ' + e.message; });
try { show(new URLSearchParams(location.search).get('s') || 'pine'); } catch (e) { hud.textContent = 'ERROR: ' + e.message; console.error(e); }
