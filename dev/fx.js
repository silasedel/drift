// FX preview: tyre smoke, exhaust, skid marks. Nothing runs by itself (the page may be in a hidden tab):
//   await fx.sim(6, 'donut')            → steps everything at a fixed 1/60 s (2 physics sub-steps) WITHOUT rendering
//   await fx.shot('chase', 'donut_chase') → renders ONE frame and saves dev/shots/<name>.jpg
//   fx.stats()                          → live particles, ms per smoke update over the last sim, last render ms
//   fx.play('donut')                    → real-time loop for when the page is actually on screen (fx.stop())
// scenarios: donut | sweep | burnout | night | idle (cold-start exhaust) | pop (afterfire on the limiter) | allfour (pool stress)
// views: chase | side | far | top | ground | tail | backlit | frontlit | { pos:[x,y,z], target:[x,y,z], fov }
import * as THREE from 'three';
import { TireSmoke } from '../src/drift/fx/smoke.js';
import { ExhaustFX } from '../src/drift/fx/exhaust.js';
import { SkidMarks } from '../src/drift/fx/skid.js';

const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, W / H, 0.1, 3000);

// --- sky dome (gradient + sun glow), low sun
const sunDir = new THREE.Vector3();
const skyU = { uSun: { value: sunDir }, uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 uSun, uZenith, uHorizon, uSunCol; varying vec3 vD;
    #include <common>
    void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
      vec3 c = mix(uHorizon, uZenith, pow(h, 0.45));
      float s = max(dot(d, uSun), 0.0);
      c += uSunCol * (pow(s, 6.0) * 0.25 + pow(s, 90.0) * 1.2 + smoothstep(0.9993, 0.9997, s) * 30.0);
      c = mix(c, uHorizon * 0.8, smoothstep(0.0, -0.08, d.y));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky);

const hemi = new THREE.HemisphereLight(0xbcd4f2, 0x3a3836, 1.0);
const sun = new THREE.DirectionalLight(0xffe2bd, 3.4);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 300 });
scene.add(hemi, sun, sun.target);
scene.fog = new THREE.FogExp2(0xb9c6d6, 0.0016);

// --- asphalt
function asphaltTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  let s = 12345; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const low = new Float32Array(33 * 33).map(() => rnd());
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = x / S * 32, fy = y / S * 32, xi = fx | 0, yi = fy | 0, tx = fx - xi, ty = fy - yi;
    const a = low[yi * 33 + xi], b = low[yi * 33 + (xi + 1) % 32], cc = low[((yi + 1) % 32) * 33 + xi], dd = low[((yi + 1) % 32) * 33 + (xi + 1) % 32];
    const blot = (a + (b - a) * tx) * (1 - ty) + (cc + (dd - cc) * tx) * ty;
    const sp = rnd(); const stone = sp > 0.93 ? 34 : sp < 0.08 ? -18 : (sp - 0.5) * 16;
    const v = 62 + (blot - 0.5) * 16 + stone;
    const o = (y * S + x) * 4; d[o] = v; d[o + 1] = v; d[o + 2] = v + 2; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(200, 200); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.92, metalness: 0 }));
ground.receiveShadow = true; scene.add(ground);
// a few painted lines for scale (3 m dashes)
{
  const m = new THREE.MeshStandardMaterial({ color: 0xd8d6cc, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const geo = new THREE.PlaneGeometry(0.15, 3).rotateX(-Math.PI / 2);
  const lines = new THREE.InstancedMesh(geo, m, 120); const mt = new THREE.Matrix4(); let n = 0;
  for (let k = -1; k <= 1; k++) for (let i = 0; i < 40; i++) { mt.makeTranslation(k * 12 + 6, 0.003, -240 + i * 9); lines.setMatrixAt(n++, mt); }
  lines.receiveShadow = true; scene.add(lines);
}

// --- car stand-in: 4.5 × 1.8 × 1.3 box (forward −Z), wheels, lamps
const car = new THREE.Group();
const bodyMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.35, metalness: 0.6 });
const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 4.5), bodyMat); body.position.y = 0.25 + 0.525; body.castShadow = true; car.add(body);
const WHEELS = [[-0.78, 0.33, -1.3], [0.78, 0.33, -1.3], [-0.78, 0.33, 1.3], [0.78, 0.33, 1.3]];
const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.25, 24).rotateZ(Math.PI / 2), wheelMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.9 });
for (const w of WHEELS) { const m = new THREE.Mesh(wheelGeo, wheelMat); m.position.set(...w); m.castShadow = true; car.add(m); }
const TAILS = [new THREE.Vector3(-0.68, 0.82, 2.26), new THREE.Vector3(0.68, 0.82, 2.26)];
const HEADS = [new THREE.Vector3(-0.65, 0.68, -2.26), new THREE.Vector3(0.65, 0.68, -2.26)];
const TIPS = [new THREE.Vector3(-0.42, 0.30, 2.28), new THREE.Vector3(0.42, 0.30, 2.28)];
const tailMat = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1408, emissiveIntensity: 0.4 });
for (const t of TAILS) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.03), tailMat); m.position.copy(t); car.add(m); }
const pipeMat = new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 1, roughness: 0.3 });
for (const t of TIPS) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 12).rotateX(Math.PI / 2), pipeMat); m.position.copy(t).add(new THREE.Vector3(0, 0, -0.05)); car.add(m); }
const tailLights = TAILS.map(() => { const l = new THREE.PointLight(0xff2010, 0, 9, 2); scene.add(l); return l; });
const headLight = new THREE.SpotLight(0xfff1dc, 0, 60, 0.5, 0.6, 1.5); scene.add(headLight, headLight.target);
scene.add(car);

// --- FX under test
const quality = params.get('q') === 'low' ? 'low' : 'high';
let smoke = new TireSmoke(scene, { max: 5000, quality });
const ex = new ExhaustFX(scene); ex.attach(car, TIPS); scene.add(ex.light);
const skids = new SkidMarks(scene, { max: 6000 });
const wind = new THREE.Vector3(0.9, 0, 0.35);

function setTimeOfDay(night) {
  if (night) {
    sunDir.set(-0.35, 0.5, 0.45).normalize();
    sun.color.set(0x9db4e0); sun.intensity = 0.16; hemi.color.set(0x263550); hemi.groundColor.set(0x0a0a0c); hemi.intensity = 0.35;
    skyU.uZenith.value.set(0x02040a); skyU.uHorizon.value.set(0x0a1220); skyU.uSunCol.value.set(0x05070a);
    scene.fog.color.set(0x070b12); renderer.toneMappingExposure = 1.0;
  } else {
    sunDir.set(-0.62, 0.30, 0.52).normalize();      // ~17° elevation
    sun.color.set(0xffe8cc); sun.intensity = 3.6; hemi.color.set(0xbcd4f2); hemi.groundColor.set(0x3a3836); hemi.intensity = 1.0;
    skyU.uZenith.value.set(0x3d6fb8); skyU.uHorizon.value.set(0xc9d6e2); skyU.uSunCol.value.set(0xffdcae);
    scene.fog.color.set(0xb9c6d6); renderer.toneMappingExposure = 1.0;
  }
  const env = {
    sunDir, sunColor: sun.color.clone().multiplyScalar(sun.intensity), ambient: hemi.color.clone().multiplyScalar(hemi.intensity),
    wind, groundY: () => 0, night: night ? 1 : 0,
  };
  smoke.setEnvironment(env); ex.setEnvironment(env);
  tailMat.emissiveIntensity = night ? 6 : 0.4;
  for (const l of tailLights) l.intensity = night ? 2.5 : 0;
  headLight.intensity = night ? 500 : 0;
  state.night = !!night;
}

// --- scenarios: pose(t) → { x, z, yaw, amount: [fl, fr, rl, rr], spin, ex: {...} }
const state = { scenario: 'donut', t: 0, night: false, simMs: 0, simSteps: 0, emitMs: 0, renderMs: 0, pose: null, total: 0 };
const yawOf = (fx, fz) => Math.atan2(-fx, -fz);
const SCEN = {
  donut(t) {
    const R = 8, v = 14, th = t * v / R, beta = 0.72;
    const tx = -Math.sin(th), tz = Math.cos(th), cx = -Math.cos(th), cz = -Math.sin(th);
    const fx = Math.cos(beta) * tx + Math.sin(beta) * cx, fz = Math.cos(beta) * tz + Math.sin(beta) * cz;
    return { x: R * Math.cos(th), z: R * Math.sin(th), yaw: yawOf(fx, fz), amount: [0, 0, 1, 1], spin: 6, ex: { rpm01: 0.9, throttle: 1, load: 1, limiter: true, cold: 0 } };
  },
  sweep(t, T) {
    const v = 40, tt = Math.max(1.2, T - 1.3);
    const x = 7 * Math.sin(0.42 * t), vx = 7 * 0.42 * Math.cos(0.42 * t), vz = -Math.sqrt(v * v - vx * vx);
    const beta = 0.55 * -Math.tanh((t - tt) * 3.2);
    const hx = vx / v, hz = vz / v;
    const fx = hx * Math.cos(beta) - hz * Math.sin(beta), fz = hx * Math.sin(beta) + hz * Math.cos(beta);
    const trans = Math.exp(-((t - tt) * (t - tt)) * 8);
    return { x, z: 90 + vz * t, yaw: yawOf(fx, fz), amount: [0.25 * trans, 0.25 * trans, 1 - 0.35 * trans, 1 - 0.35 * trans], spin: 8, ex: { rpm01: 0.8, throttle: 1 - trans, load: 0.9, limiter: trans > 0.5, cold: 0 } };
  },
  burnout(t) { return { x: 0, z: 0, yaw: 0.5, amount: [0, 0, 1, 1], spin: 9, ex: { rpm01: 0.97, throttle: 1, load: 1, limiter: true, cold: 0 } }; },
  night(t) { return SCEN.donut(t); },
  allfour(t) { const p = SCEN.donut(t); p.amount = [1, 1, 1, 1]; return p; },     // pool stress: twice the smoke the pool is sized for
  idle(t) { return { x: 0, z: 0, yaw: 0.5, amount: [0, 0, 0, 0], spin: 0, ex: { rpm01: 0.12, throttle: (t % 2) > 1.7 ? 1 : 0, load: 0.1, limiter: false, cold: 0.8 } }; },
  pop(t) { return { x: 0, z: 0, yaw: 0.5, amount: [0, 0, 0, 0], spin: 0, ex: { rpm01: 0.95, throttle: 0, load: 0.2, limiter: true, cold: 0 } }; },
};

const _wp = new THREE.Vector3(), _wv = new THREE.Vector3(), _prev = WHEELS.map(() => new THREE.Vector3()), _up = new THREE.Vector3(0, 1, 0), _fwd = new THREE.Vector3();
let _hasPrev = false;
function placeCar(p) { car.position.set(p.x, 0, p.z); car.rotation.set(0, p.yaw, 0); car.updateMatrixWorld(true); }
function step(dt, T) {
  const SUB = 2, h = dt / SUB, fn = SCEN[state.scenario];
  let p = null;
  for (let s = 0; s < SUB; s++) {
    state.t += h;
    p = fn(state.t, T);
    placeCar(p);
    _fwd.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    const t0 = performance.now();
    for (let w = 0; w < 4; w++) {
      _wp.set(WHEELS[w][0], 0, WHEELS[w][2]).applyMatrix4(car.matrixWorld);
      if (_hasPrev) _wv.copy(_wp).sub(_prev[w]).multiplyScalar(1 / h); else _wv.set(0, 0, 0);
      _prev[w].copy(_wp);
      const a = p.amount[w];
      if (a > 0.02) {
        _wv.addScaledVector(_fwd, -p.spin);                 // wheelspin throws smoke backwards
        smoke.emit(_wp, _wv, a, { dt: h });
        skids.mark(w, _wp, _up, 0.25, Math.min(1, a * 1.1), p.yaw);
      } else skids.lift(w);
    }
    state.emitMs += performance.now() - t0;
    _hasPrev = true;
  }
  const speed = state.scenario === 'donut' || state.scenario === 'night' || state.scenario === 'allfour' ? 14 : state.scenario === 'sweep' ? 40 : 0;
  ex.update(dt, { ...p.ex, speed }, camera);
  if (state.night) {
    for (let i = 0; i < 2; i++) {
      _wp.copy(TAILS[i]).applyMatrix4(car.matrixWorld); _wp.addScaledVector(_fwd, -0.25);
      tailLights[i].position.copy(_wp);
      smoke.setLight(i, _wp, new THREE.Color(1.0, 0.06, 0.03).multiplyScalar(3.2), 7);
    }
    _wp.set(0, 0.7, -2.3).applyMatrix4(car.matrixWorld); headLight.position.copy(_wp);
    headLight.target.position.copy(_wp).addScaledVector(_fwd, 10).setY(0.2);
    for (let i = 0; i < 2; i++) { _wp.copy(HEADS[i]).applyMatrix4(car.matrixWorld).addScaledVector(_fwd, 2.5); smoke.setLight(2 + i, _wp, new THREE.Color(1.0, 0.93, 0.8).multiplyScalar(3.5), 14); }
  } else for (let i = 0; i < 4; i++) smoke.setLight(i, null, null, 0);
  const t1 = performance.now();
  smoke.update(dt, camera);
  state.simMs += performance.now() - t1; state.simSteps++;
  state.pose = p;
}

function reset(scenario) {
  state.scenario = SCEN[scenario] ? scenario : 'donut';
  state.t = 0; state.simMs = 0; state.simSteps = 0; state.emitMs = 0; _hasPrev = false;
  smoke.clear(); ex.clear(); skids.clear();
  for (let w = 0; w < 4; w++) skids.lift(w);
  setTimeOfDay(state.scenario === 'night');
}

function setView(view) {
  const p = state.pose || { x: 0, z: 0, yaw: 0 };
  const P = new THREE.Vector3(p.x, 0, p.z), b = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)), r = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
  const sh = new THREE.Vector3(sunDir.x, 0, sunDir.z).normalize();
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(); let fov = 55;
  if (typeof view === 'object' && view) { pos.fromArray(view.pos); tgt.fromArray(view.target); fov = view.fov ?? 55; }
  else if (view === 'side') { pos.copy(P).addScaledVector(r, 12).addScaledVector(b, 3).setY(1.6); tgt.copy(P).addScaledVector(b, 3.5).setY(1.1); fov = 50; }
  else if (view === 'far') { pos.copy(P).addScaledVector(b, 24).addScaledVector(r, 20).setY(7); tgt.copy(P).addScaledVector(b, 5).setY(1.5); fov = 45; }
  else if (view === 'top') { pos.copy(P).addScaledVector(b, 6).setY(48); tgt.copy(P).addScaledVector(b, 6); tgt.z += 0.01; fov = 50; }
  else if (view === 'ground') { pos.copy(P).addScaledVector(b, 10).addScaledVector(r, 5).setY(0.5); tgt.copy(P).addScaledVector(b, 1).setY(1.0); fov = 50; }
  else if (view === 'tail') { pos.copy(P).addScaledVector(b, 4.4).addScaledVector(r, 1.5).setY(0.75); tgt.copy(P).addScaledVector(b, 2.4).setY(0.35); fov = 40; }
  else if (view === 'backlit') { pos.copy(P).addScaledVector(sh, -24).setY(2.2); tgt.copy(P).setY(1.8); fov = 50; }
  else if (view === 'frontlit') { pos.copy(P).addScaledVector(sh, 24).setY(2.2); tgt.copy(P).setY(1.8); fov = 50; }
  else { pos.copy(P).addScaledVector(b, 6).setY(2); tgt.copy(P).setY(0.9); fov = 60; }       // chase
  camera.position.copy(pos); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(tgt); camera.updateMatrixWorld(true);
  sun.position.copy(P).addScaledVector(sunDir, 120); sun.target.position.copy(P); sun.target.updateMatrixWorld();
  sky.position.copy(camera.position);
}

function renderOnce() {
  for (let i = 0; i < 40; i++) smoke.update(0, camera);        // re-sort for this camera, let the fill-rate LOD settle
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const t0 = performance.now();
  renderer.render(scene, camera);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);  // forces the GPU to finish → wall time ≈ frame cost
  state.renderMs = performance.now() - t0;
}

const fx = window.fx = {
  THREE, scene, camera, renderer, car, ex, skids, state, wind,
  get smoke() { return smoke; },
  /** Step `seconds` of `scenario` from a clean start, no rendering. opts.keep continues the current run instead. */
  sim(seconds, scenario = 'donut', opts = {}) {
    if (!opts.keep) { reset(scenario); state.total = 0; }
    state.total += seconds;
    setView('far');
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) step(1 / 60, state.total);
    return fx.stats();
  },
  async shot(view = 'chase', name) {
    setView(view);
    renderOnce();
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').drawImage(renderer.domElement, 0, 0, W, H);
    const file = name || `fx_${state.scenario}_${typeof view === 'string' ? view : 'custom'}`;
    const res = await fetch('/__shot?name=' + file, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) });
    return { file: `dev/shots/${file}.jpg`, ok: res.ok, renderMs: +state.renderMs.toFixed(2), drawn: smoke.drawn, overdraw: +smoke.overdraw.toFixed(1) };
  },
  /** 2×2 contact sheet of four views in one file (800×450 each). */
  async sheet(views = ['chase', 'side', 'far', 'frontlit'], name) {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 900;
    const g = c.getContext('2d'); const info = [];
    views.forEach((v, i) => {
      setView(v); renderOnce();
      g.drawImage(renderer.domElement, (i % 2) * 800, (i >> 1) * 450, 800, 450);
      info.push(`${typeof v === 'string' ? v : 'custom'}:${state.renderMs.toFixed(1)}ms/${smoke.drawn}`);
    });
    const file = name || `fx_${state.scenario}_sheet`;
    const res = await fetch('/__shot?name=' + file, { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
    return { file: `dev/shots/${file}.jpg`, ok: res.ok, info };
  },
  stats() {
    return {
      scenario: state.scenario, t: +state.t.toFixed(2), live: smoke.live, drawn: smoke.drawn, max: smoke.max, quality: smoke.quality,
      stolen: smoke.stolen, shadows: smoke.shadowGeometry.instanceCount,
      msPerUpdate: state.simSteps ? +(state.simMs / state.simSteps).toFixed(3) : 0,
      msEmitPerFrame: state.simSteps ? +(state.emitMs / state.simSteps).toFixed(3) : 0,
      overdraw: +smoke.overdraw.toFixed(1), lastRenderMs: +state.renderMs.toFixed(2),
    };
  },
  /** Time `n` smoke updates in isolation on the current particle set (includes sort + buffer fill). */
  bench(n = 200) {
    const t0 = performance.now();
    for (let i = 0; i < n; i++) smoke.update(1e-6, camera);
    return +((performance.now() - t0) / n).toFixed(3);
  },
  setQuality(q) { const env = smoke.env; smoke.dispose(); smoke = new TireSmoke(scene, { max: 5000, quality: q }); smoke.setEnvironment(env); return smoke.quality; },
  pop(i = 1) { ex.pop(i); },
  setView, renderOnce,
  _raf: 0,
  play(scenario = 'donut', view = 'chase') {
    fx.stop(); reset(scenario); state.total = 1e9;
    let last = performance.now();
    const loop = (now) => {
      fx._raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      step(dt, state.scenario === 'sweep' ? 6 : 1e9);
      if (state.scenario === 'sweep' && state.t > 7) reset('sweep');
      setView(view); renderOnce();
    };
    fx._raf = requestAnimationFrame(loop);
  },
  stop() { cancelAnimationFrame(fx._raf); },
};
setTimeOfDay(false);
state.pose = SCEN.donut(0); placeCar(state.pose); setView('far');
if (params.get('play')) fx.play(params.get('play'), params.get('view') || 'chase');
