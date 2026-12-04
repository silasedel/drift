// FULL LOCK — exhaust gas, afterfire flames, sparks.
//
//   const ex = new ExhaustFX(scene);
//   ex.attach(carRoot, tipsLocal /* Vector3[] car-local, flames point along car +Z */);
//   ex.update(dt, { rpm01, throttle, load, speed, limiter, cold }, camera);
//   ex.pop(intensity);            // afterfire: flame burst + sparks + light flash + soot
//   scene.add(ex.light);          // THREE.PointLight, intensity driven by pops (positioned every update)
//
// Gas: a small pool of soft puffs born at the tips with the tip's own velocity plus the exit velocity, then dragged
// hard toward still air, so they hang as a haze at idle and shear into a streak at speed. One puff per exhaust
// pulse (pulse rate follows rpm), darker and richer for ~¼ s after a throttle stab, white and long-lived with `cold`.
// Afterfire: a pop is a short burst of burning gas, simulated as hot particles that leave the pipe at exit speed,
// are dragged to the dead air behind the bumper, lift as they burn out and cool from white-yellow through orange to
// red (blue at the root when the engine profile says so). The flame is whatever those particles add up to, so it
// has a real shape from every angle, bends with the car's motion and never shows as a glow sprite. The point
// light follows the flame's luminosity and centroid (ground, bumper and smoke are lit by what is actually burning).
// setEngine({ cylinders, turbo, engine }) picks burst length, exit speed, color and crackle per engine.
import * as THREE from 'three';
import { FX_SOFT_GLSL, streamBuffer, streamUpload } from './stage.js';

const TAU = Math.PI * 2;
const GAS_MAX = 320, GAS_STRIDE = 12;      // x y z size | rot alpha seed age01 | r g b flash
const HOT_STRIDE = 12;                     // ax ay az width | bx by bz kind | intensity seed life01 0
const SPARK_MAX = 64, FIRE_MAX = 120, BURSTS = 8;

const GAS_VERT = /* glsl */`
attribute vec4 aPos; attribute vec4 aMisc; attribute vec4 aCol;
uniform vec3 uFlashPos; uniform vec3 uFlashCol;
varying vec2 vUv; varying vec4 vMisc; varying vec3 vCol; varying vec2 vSoft;
#ifdef USE_FOG
  varying float vFogDepth;
#endif
void main(){
  float c = cos(aMisc.x), s = sin(aMisc.x);
  vec2 q = position.xy; vec2 rq = vec2(c*q.x - s*q.y, s*q.x + c*q.y) * aPos.w;
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  float depth = -mv.z;
  mv.xy += rq;
  gl_Position = projectionMatrix * mv;
  vUv = uv * 2.0 - 1.0;
  float nearFade = clamp((depth - 0.1) / (0.4 + aPos.w), 0.0, 1.0);
  vMisc = vec4(aMisc.y * nearFade, aMisc.z, aMisc.w, 0.0);
  vSoft = vec2(depth, 0.03 + 0.3 * aPos.w);
  vec3 d = aPos.xyz - uFlashPos;
  vCol = aCol.rgb + uFlashCol * (aCol.a / (0.08 + dot(d, d) * 4.0));
  #ifdef USE_FOG
    vFogDepth = depth;
  #endif
}`;
const GAS_FRAG = /* glsl */`
uniform float uTime;
varying vec2 vUv; varying vec4 vMisc; varying vec3 vCol; varying vec2 vSoft;
${FX_SOFT_GLSL}
#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif
#include <common>
float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
void main(){
  float r = length(vUv);
  vec2 q = vUv * 1.7 + vec2(vMisc.y * 37.0, vMisc.y * 91.0);
  float n = n2(q + uTime * 0.5) * 0.6 + n2(q * 2.3 - uTime * 0.7) * 0.4;
  float d = (1.0 - smoothstep(0.1, 0.95, r + (n - 0.5) * (0.7 + 0.5 * vMisc.z))) * (1.0 - smoothstep(0.7, 0.98, r));
  float a = min(d * d * vMisc.x * fxSoft(vSoft.x, vSoft.y), 0.95);
  if (a < 0.002) discard;
  // a little shading so puffs are not flat: brighter top, darker core underside
  vec3 col = vCol * (0.86 + 0.22 * vUv.y + 0.12 * (n - 0.5));
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogF = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    col = mix(col, fogColor, fogF);
  #endif
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;

const HOT_VERT = /* glsl */`
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ;
void main(){
  // every hot thing is a streak from A to B, padded by its width and turned to the camera: a round blob when seen
  // end-on or when it is not moving, a tongue when it is
  vec3 a = (viewMatrix * vec4(aA.xyz, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(aB.xyz, 1.0)).xyz;
  vec2 q = position.xy;                         // -0.5..0.5
  vec3 ax = b - a; float l = length(ax.xy); vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
  float w = aA.w;
  vec3 p = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vUv = uv; vC = aC; vKind = aB.w; vZ = -p.z;
}`;
const HOT_FRAG = /* glsl */`
uniform float uTime; uniform float uGain;
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ;
${FX_SOFT_GLSL}
#include <common>
float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
vec3 flameRamp(float t){
  // t: 0 cool edge → 1 core
  vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.50, 0.08), smoothstep(0.0, 0.45, t));
  c = mix(c, vec3(1.0, 0.86, 0.45), smoothstep(0.4, 0.8, t));
  return mix(c, vec3(1.0, 0.97, 0.88), smoothstep(0.78, 1.0, t));
}
void main(){
  float I = vC.x, seed = vC.y, k = vC.z;
  vec3 col; float a;
  if (vKind < 0.5) {
    // --- a parcel of burning gas. vC = (heat 1 → 0, seed, blue share, brightness)
    vec2 p = vUv * 2.0 - 1.0; float r2 = dot(p, p), T = vC.x;
    float n = n2(p * 2.3 + seed * 31.0 + vec2(uTime * 13.0, -uTime * 9.0));
    float body = exp(-r2 * (2.0 + 2.2 * (1.0 - T))) * (1.0 - smoothstep(0.55, 1.0, sqrt(r2) + (n - 0.5) * 0.7));
    vec3 c = flameRamp(clamp(T * (0.5 + 0.7 * body), 0.0, 1.0));
    c = mix(c, vec3(0.20, 0.42, 1.0) * 1.25, vC.z * smoothstep(0.5, 1.0, T) * (1.0 - 0.55 * body));
    col = c * body * vC.w * uGain;
  } else {
    // --- spark streak
    float y = vUv.y * 2.0 - 1.0;
    float s = (1.0 - smoothstep(0.0, 1.0, abs(y))) * smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
    col = mix(vec3(1.0, 0.75, 0.35), vec3(1.0, 0.25, 0.04), smoothstep(0.2, 1.0, k)) * s * I * (1.0 - k * k) * uGain * 1.2;
  }
  col *= fxSoft(vZ, 0.06);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------------------------------------- [aero] the body as air sees it
// A hood stack (the Hoonicorn's) blows its gas straight at the windshield. The gas must ride up the glass, over the roof
// and off the tail into the wake, never through the cabin. Proxy: the car's own mesh, binned once per car into a
// top-down grid of the highest and lowest point in each cell (body frame, 1 cell of dilation so nothing grazes through).
// keepOut: a puff inside a column is put back on the nearer face (the upper half of the column: on top; the lower half:
// under it) and loses the part of its velocity relative to the car that points into the surface, so it slides along
// the windshield and roof. flowAround: the air it is dragged toward: still air (plus wind) far away; behind the car the
// wake, which travels with the car and rolls up into two counter-rotating trailing vortices off the tail.
const _air = { on: false, x: 0, y: 0, z: 0 }, _bv = new THREE.Vector3(), _bm = new THREE.Matrix4();
function buildBodyProxy(root) {
  root.updateWorldMatrix(true, true);
  _bm.copy(root.matrixWorld).invert();
  const pts = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || o.isInstancedMesh || (o.material && o.material.transparent && !/glass/i.test(o.material.name || o.userData.role || ''))) return;
    const pa = o.geometry.attributes.position, n = pa.count, step = Math.max(1, Math.floor(n / 6000)), mm = new THREE.Matrix4().multiplyMatrices(_bm, o.matrixWorld);
    for (let k = 0; k < n; k += step) { _bv.fromBufferAttribute(pa, k).applyMatrix4(mm); pts.push(_bv.x, _bv.y, _bv.z); if (_bv.x < x0) x0 = _bv.x; if (_bv.x > x1) x1 = _bv.x; if (_bv.z < z0) z0 = _bv.z; if (_bv.z > z1) z1 = _bv.z; }
  });
  if (pts.length < 30 || x1 - x0 < 0.5 || z1 - z0 < 1) return null;
  const NX = 12, NZ = 36, top = new Float32Array(NX * NZ).fill(-1e9), bot = new Float32Array(NX * NZ).fill(1e9);
  const sx = NX / (x1 - x0), sz = NZ / (z1 - z0);
  for (let k = 0; k < pts.length; k += 3) {
    const ix = Math.min(NX - 1, ((pts[k] - x0) * sx) | 0), iz = Math.min(NZ - 1, ((pts[k + 2] - z0) * sz) | 0), c = iz * NX + ix;
    if (pts[k + 1] > top[c]) top[c] = pts[k + 1]; if (pts[k + 1] < bot[c]) bot[c] = pts[k + 1];
  }
  const T = new Float32Array(NX * NZ).fill(-1e9), B = new Float32Array(NX * NZ).fill(1e9);
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const jx = ix + dx, jz = iz + dz; if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ) continue; const c = jz * NX + jx, o = iz * NX + ix;
    if (top[c] > T[o]) T[o] = top[c]; if (bot[c] < B[o]) B[o] = bot[c];
  }
  let H = 0; for (let c = 0; c < T.length; c++) if (T[c] > H) H = T[c];
  return { NX, NZ, x0, x1, z0, z1, sx, sz, T, B, H, cx: (x0 + x1) / 2, w: x1 - x0, len: z1 - z0 };
}
// world -> body frame with the inverse matrix elements (no allocation)
function toLocal(inv, x, y, z, out) { out.x = inv[0] * x + inv[4] * y + inv[8] * z + inv[12]; out.y = inv[1] * x + inv[5] * y + inv[9] * z + inv[13]; out.z = inv[2] * x + inv[6] * y + inv[10] * z + inv[14]; return out; }
const _lp = { x: 0, y: 0, z: 0 };
function keepOut(BP, G, i, me, inv, cvx, cvy, cvz) {
  const p = toLocal(inv, G.x[i], G.y[i], G.z[i], _lp);
  if (p.x <= BP.x0 || p.x >= BP.x1 || p.z <= BP.z0 || p.z >= BP.z1) return;
  const ix = Math.min(BP.NX - 1, ((p.x - BP.x0) * BP.sx) | 0), iz = Math.min(BP.NZ - 1, ((p.z - BP.z0) * BP.sz) | 0), c = iz * BP.NX + ix;
  const top = BP.T[c], bot = BP.B[c]; if (!(top > -1e8) || p.y >= top + 0.06 || p.y <= bot - 0.04) return;
  const up = p.y > (top + bot) * 0.5, ny0 = up ? top + 0.06 : bot - 0.04;
  // surface normal (body frame) from the height grid; underneath it is simply down
  let nx = 0, ny = up ? 1 : -1, nz = 0;
  if (up) { const g = (jx, jz) => { jx = Math.max(0, Math.min(BP.NX - 1, jx)); jz = Math.max(0, Math.min(BP.NZ - 1, jz)); const t = BP.T[jz * BP.NX + jx]; return t > -1e8 ? t : top; };
    nx = -(g(ix + 1, iz) - g(ix - 1, iz)) * BP.sx * 0.5; nz = -(g(ix, iz + 1) - g(ix, iz - 1)) * BP.sz * 0.5; const l = Math.hypot(nx, 1, nz); nx /= l; ny = 1 / l; nz /= l; }
  // back to world: the new height, the normal in world axes
  const dy = ny0 - p.y; G.x[i] += me[4] * dy; G.y[i] += me[5] * dy; G.z[i] += me[6] * dy;
  const wnx = me[0] * nx + me[4] * ny + me[8] * nz, wny = me[1] * nx + me[5] * ny + me[9] * nz, wnz = me[2] * nx + me[6] * ny + me[10] * nz, wl = Math.hypot(wnx, wny, wnz) || 1;
  // velocity relative to the car: drop what points into the surface (it slides along the glass and the roof)
  const rx = G.vx[i] - cvx, ry = G.vy[i] - cvy, rz = G.vz[i] - cvz, d = (rx * wnx + ry * wny + rz * wnz) / wl;
  if (d < 0) { G.vx[i] -= d * wnx / wl; G.vy[i] -= d * wny / wl; G.vz[i] -= d * wnz / wl; }
}
function flowAround(BP, G, i, me, inv, cvx, cvy, cvz, cSpd, time, out) {
  if (cSpd < 1.5) return;                                    // at a crawl the gas just rises and drifts in the wind
  const p = toLocal(inv, G.x[i], G.y[i], G.z[i], _lp), L = BP.len, W = BP.w;
  const behind = p.z - BP.z1, ax = Math.abs(p.x - BP.cx);
  if (behind < -0.3 || behind > L * 2.5 || ax > W * 1.1 || p.y > BP.H * 1.8) return;
  // the wake: air dragged along with the car, strongest right behind the tail, dying away over ~2 car lengths
  const k = 0.62 * Math.exp(-Math.max(0, behind) / (0.9 * L)) * (1 - Math.min(1, Math.max(0, (ax - W * 0.45) / (W * 0.65)))) * (1 - Math.min(1, Math.max(0, (p.y - BP.H) / (BP.H * 0.8))));
  if (k <= 0.01) return;
  // two trailing vortices off the tail corners: they roll the gas down in the middle and up and out at the sides
  const side = p.x > BP.cx ? 1 : -1, vxC = BP.cx + side * W * 0.32, vyC = BP.H * 0.55, ox = p.x - vxC, oy = p.y - vyC, r2 = ox * ox + oy * oy + 0.15;
  const sw = 0.35 * cSpd * k / r2 * side, lx = -oy * sw, ly = ox * sw;          // tangential (body frame x / y)
  const tu = Math.sin(time * 2.3 + G.seed[i] * 31) * 0.25 * cSpd * k;          // turbulence: the wake is never steady
  out.on = true;
  out.x = out.x * (1 - k) + cvx * k + me[0] * lx + me[4] * ly + me[8] * tu * 0.3;   // (out holds the wind on entry)
  out.y = out.y * (1 - k) + cvy * k + me[1] * lx + me[5] * ly + tu * 0.4;
  out.z = out.z * (1 - k) + cvz * k + me[2] * lx + me[6] * ly + me[10] * tu * 0.3;
}

export class ExhaustFX {
  /** @param {THREE.Scene} scene  @param {{ lightPower?: number }} opts */
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.car = null; this.tips = [];
    /** Tunables. */
    this.params = {
      gas: 1.0,            // overall gas opacity
      flame: 1.0,          // flame brightness
      flameLength: 1.0,    // flame size multiplier
      sparks: 1.0,         // spark count multiplier
      lightPower: opts.lightPower ?? 12,    // PointLight peak intensity (cd) for pop(1)
      limiterRate: 9.5,    // pops / s on the limiter
    };
    this.env = { sunColor: new THREE.Color(3, 2.8, 2.5), ambient: new THREE.Color(0.7, 0.85, 1.1), wind: new THREE.Vector3(), night: 0 };
    this._lit = new THREE.Color(1, 1, 1);
    /** Afterfire flash. Add it to the scene (or any parent); it is positioned at the tips on every update. */
    this.light = new THREE.PointLight(0xff9a3c, 0, 10, 2);
    this.light.name = 'ExhaustFlash';
    this.time = 0;
    let s = 0x9e3779b9;
    this._rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

    // --- gas pool
    const G = GAS_MAX, f = () => new Float32Array(G);
    this.g = { x: f(), y: f(), z: f(), vx: f(), vy: f(), vz: f(), age: f(), life: f(), s0: f(), s1: f(), a: f(), r: f(), g: f(), b: f(), rot: f(), rv: f(), seed: f(), lift: f() };
    this._gHead = 0;
    const quad = new THREE.PlaneGeometry(1, 1);
    const mk = (buf, stride, names) => {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setIndex(quad.index); geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
      const ib = streamBuffer(new THREE.InstancedInterleavedBuffer(buf, stride, 1));
      names.forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
      geo.instanceCount = 0;
      return { geo, ib };
    };
    this._gBuf = new Float32Array(G * GAS_STRIDE);
    const gg = mk(this._gBuf, GAS_STRIDE, ['aPos', 'aMisc', 'aCol']);
    this._gGeo = gg.geo; this._gIb = gg.ib;
    this.gasUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uFlashPos: { value: new THREE.Vector3() }, uFlashCol: { value: new THREE.Color(0, 0, 0) } }]);
    this.gasMaterial = new THREE.ShaderMaterial({
      vertexShader: GAS_VERT, fragmentShader: GAS_FRAG, uniforms: this.gasUniforms, fog: true,
      transparent: true, depthWrite: false, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.gasMesh = new THREE.Mesh(gg.geo, this.gasMaterial);
    this.gasMesh.name = 'ExhaustGas'; this.gasMesh.frustumCulled = false; this.gasMesh.renderOrder = 21; this.gasMesh.matrixAutoUpdate = false;

    // --- flames + sparks (additive)
    const H = FIRE_MAX + SPARK_MAX;
    this._hBuf = new Float32Array(H * HOT_STRIDE);
    const hh = mk(this._hBuf, HOT_STRIDE, ['aA', 'aB', 'aC']);
    this._hGeo = hh.geo; this._hIb = hh.ib;
    this.hotUniforms = { uTime: { value: 0 }, uGain: { value: 5.0 } };
    this.hotMaterial = new THREE.ShaderMaterial({
      vertexShader: HOT_VERT, fragmentShader: HOT_FRAG, uniforms: this.hotUniforms,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.hotMesh = new THREE.Mesh(hh.geo, this.hotMaterial);
    this.hotMesh.name = 'ExhaustFlames'; this.hotMesh.frustumCulled = false; this.hotMesh.renderOrder = 22; this.hotMesh.matrixAutoUpdate = false;
    scene.add(this.gasMesh, this.hotMesh);

    const ff = () => new Float32Array(FIRE_MAX);
    this.fire = { x: ff(), y: ff(), z: ff(), vx: ff(), vy: ff(), vz: ff(), age: ff(), life: ff(), size: ff(), seed: ff(), blue: ff(), gain: ff() };
    this._fHead = 0;
    this._bursts = []; for (let i = 0; i < BURSTS; i++) this._bursts.push({ tip: 0, t: 0, dur: 0, acc: 0, I: 0 });
    this._lum = 0; this._lumPos = new THREE.Vector3(); this._lumBlue = 0;
    this.setEngine({});
    const sf = () => new Float32Array(SPARK_MAX);
    this.sp = { x: sf(), y: sf(), z: sf(), vx: sf(), vy: sf(), vz: sf(), age: sf(), life: sf(), I: sf() };
    this._spHead = 0;
    this._soot = [];                                         // pending soot puffs { t, tip, I }
    for (let i = 0; i < 8; i++) this._soot.push({ t: -1, tip: 0, I: 0 });

    this._tipW = []; this._tipPrev = []; this._tipVel = []; this._hasPrev = false;
    this._dir = new THREE.Vector3(0, 0, 1); this._up = new THREE.Vector3(0, 1, 0); this._inv = new THREE.Matrix4(); this._body = null;
    this._groundY = 0; this._phase = 0; this._pulse = 0; this._rich = 0; this._prevThr = 0; this._flash = 0; this._limT = 0; this._popTip = 0;
    this._v = new THREE.Vector3();
  }

  /** carRoot: the car's root Object3D (forward −Z). tipsLocal: Vector3[] in car space. */
  attach(carRoot, tipsLocal) {
    this.car = carRoot;
    this.tips = (tipsLocal || []).map((t) => t.clone());
    this._tipW = this.tips.map(() => new THREE.Vector3()); this._tipPrev = this.tips.map(() => new THREE.Vector3()); this._tipVel = this.tips.map(() => new THREE.Vector3());
    this._hasPrev = false;
    this._body = carRoot ? buildBodyProxy(carRoot) : null;   // [aero] the gas flows round the car, never through it
  }

  /** Optional (not in the base contract): match the gas to the scene light. Same meaning as TireSmoke.setEnvironment. */
  setEnvironment(e = {}) {
    if (e.sunColor) this.env.sunColor.copy(e.sunColor);
    if (e.ambient) this.env.ambient.copy(e.ambient);
    if (e.wind) this.env.wind.copy(e.wind);
    if (e.night !== undefined) this.env.night = Math.min(1, Math.max(0, e.night));
  }

  /** Afterfire. intensity 0..1 (bigger = longer flame, more sparks, brighter flash). Optional tip index, default all tips. */
  pop(intensity = 1, tip = -1) {
    if (!this.car || this.tips.length === 0) return;
    const I = Math.min(1.3, Math.max(0.15, intensity)), rnd = this._rnd, P = this.params;
    const n = this.tips.length;
    for (let k = 0; k < n; k++) {
      if (tip >= 0 && k !== tip) continue;
      const Ik = I * (0.8 + 0.4 * rnd()), E = this.engine;
      let bu = null; for (const q of this._bursts) if (q.dur <= 0) { bu = q; break; }
      if (bu) { bu.tip = k; bu.t = 0; bu.dur = (E.dur[0] + (E.dur[1] - E.dur[0]) * Math.min(1, Ik) * rnd()) * P.flameLength; bu.acc = 1; bu.I = Ik; }
      // some engines crackle: a second, weaker report a few hundredths later
      if (E.crackle > rnd()) for (const q of this._bursts) if (q.dur <= 0 && q !== bu) { q.tip = k; q.t = -(0.03 + 0.05 * rnd()); q.dur = E.dur[0] * (0.6 + 0.5 * rnd()); q.acc = 1; q.I = Ik * (0.4 + 0.3 * rnd()); break; }
      // sparks
      const ns = Math.round((1 + 5 * Ik * rnd()) * P.sparks * E.sparks), sp = this.sp, d = this._dir, tw = this._tipW[k], tv = this._tipVel[k];
      for (let j = 0; j < ns; j++) {
        const i = this._spHead; this._spHead = (i + 1) % SPARK_MAX;
        const sp0 = 4 + 9 * rnd() * Ik;
        sp.x[i] = tw.x; sp.y[i] = tw.y; sp.z[i] = tw.z;
        sp.vx[i] = tv.x + d.x * sp0 + (rnd() - 0.5) * 3.2; sp.vy[i] = tv.y + d.y * sp0 + (rnd() - 0.35) * 2.6; sp.vz[i] = tv.z + d.z * sp0 + (rnd() - 0.5) * 3.2;
        sp.age[i] = 0; sp.life[i] = 0.18 + 0.5 * rnd(); sp.I[i] = 0.5 + 0.8 * rnd();
      }
      for (const so of this._soot) if (so.t < 0) { so.t = 0.045 + 0.03 * rnd(); so.tip = k; so.I = Ik; break; }
    }
  }

  /** Draw on an FxStage (soft against the scene depth, composited after the tire smoke) instead of in the main scene. */
  setStage(stage) {
    if (this.stage === stage || !stage) return;
    this.stage = stage;
    this.scene.remove(this.gasMesh, this.hotMesh); stage.add(this.gasMesh, this.hotMesh);
    this.gasMesh.renderOrder = 22; this.hotMesh.renderOrder = 30;
    stage.adopt(this.gasMaterial); stage.adopt(this.hotMaterial);
  }
  /** 0..1 strength of the current afterfire flash (for lighting smoke) and where it is. */
  get flash() { return this._lum; }
  get flashPos() { return this._lumPos; }

  /**
   * Flame character per engine. spec: { cylinders, turbo, engine: 'i4'|'i6'|'v6'|'v8'|'rotary'|'v10'|'v12'|'flat6' }
   *   turbo        short, hard, blue-rooted bangs that crackle (anti-lag style)
   *   big NA (8+)  longer, lazier orange-yellow licks
   *   rotary       long blue-orange flames, lots of them
   *   small NA     quick yellow-orange pops
   */
  setEngine(spec = {}) {
    const cyl = spec.cylinders || 4, rot = spec.engine === 'rotary';
    this.engine = rot ? { dur: [0.09, 0.16], speed: 17, life: 0.10, blue: 0.45, size: 0.07, sparks: 1.0, crackle: 0.35 }
      : spec.turbo ? { dur: [0.03, 0.06], speed: 23, life: 0.06, blue: 0.6, size: 0.05, sparks: 1.4, crackle: 0.6 }
        : cyl >= 8 ? { dur: [0.07, 0.13], speed: 12, life: 0.10, blue: 0.12, size: 0.075, sparks: 0.6, crackle: 0.15 }
          : { dur: [0.045, 0.085], speed: 15, life: 0.075, blue: 0.25, size: 0.055, sparks: 0.9, crackle: 0.25 };
  }

  clear() {
    this.g.life.fill(0); this.sp.life.fill(0); this.fire.life.fill(0);
    for (const q of this._bursts) q.dur = 0;
    for (const s of this._soot) s.t = -1;
    this._lum = 0; this.light.intensity = 0; this._gGeo.instanceCount = 0; this._hGeo.instanceCount = 0; this._hasPrev = false;
  }

  dispose() {
    this.scene.remove(this.gasMesh, this.hotMesh);
    if (this.light.parent) this.light.parent.remove(this.light);
    this._gGeo.dispose(); this._hGeo.dispose(); this.gasMaterial.dispose(); this.hotMaterial.dispose();
  }

  _gas(k, speedOut, size0, size1, life, alpha, r, g, b, lift, jitter) {
    const G = this.g, rnd = this._rnd, i = this._gHead; this._gHead = (i + 1) % GAS_MAX;
    const tw = this._tipW[k], tv = this._tipVel[k], d = this._dir;
    G.x[i] = tw.x + d.x * 0.03; G.y[i] = tw.y + d.y * 0.03; G.z[i] = tw.z + d.z * 0.03;
    G.vx[i] = tv.x + d.x * speedOut + (rnd() - 0.5) * jitter; G.vy[i] = tv.y + d.y * speedOut + (rnd() - 0.5) * jitter; G.vz[i] = tv.z + d.z * speedOut + (rnd() - 0.5) * jitter;
    G.age[i] = 0; G.life[i] = life; G.s0[i] = size0; G.s1[i] = size1; G.a[i] = alpha; G.r[i] = r; G.g[i] = g; G.b[i] = b;
    G.rot[i] = rnd() * TAU; G.rv[i] = (rnd() - 0.5) * 3; G.seed[i] = rnd(); G.lift[i] = lift;
  }

  /**
   * @param dt seconds
   * @param s { rpm01 0..1, throttle 0..1, load 0..1, speed m/s, limiter bool, cold 0..1 }
   * @param camera only needed to keep the signature of the contract; billboarding happens on the GPU
   */
  update(dt, s = {}, camera) {
    const car = this.car;
    if (!car || this.tips.length === 0) return;
    const rnd = this._rnd, P = this.params, env = this.env, nT = this.tips.length;
    const rpm = Math.min(1, Math.max(0, s.rpm01 ?? 0)), thr = Math.min(1, Math.max(0, s.throttle ?? 0)), load = Math.min(1, Math.max(0, s.load ?? thr));
    const speed = Math.abs(s.speed ?? 0), cold = Math.min(1, Math.max(0, s.cold ?? 0));
    if (dt > 0.05) dt = 0.05;
    this.time += dt;
    // --- tips in world space, their velocity, the exit direction
    car.updateWorldMatrix(true, false);
    const m = car.matrixWorld, me = m.elements;
    this._dir.set(me[8], me[9], me[10]).normalize();
    this._groundY = me[13];
    for (let k = 0; k < nT; k++) {
      const w = this._tipW[k], p = this._tipPrev[k], v = this._tipVel[k];
      w.copy(this.tips[k]).applyMatrix4(m);
      if (this._hasPrev && dt > 0) v.copy(w).sub(p).multiplyScalar(1 / dt); else v.set(0, 0, 0);
      if (v.lengthSq() > 150 * 150) v.set(0, 0, 0);          // teleport / respawn
      p.copy(w);
    }
    this._hasPrev = true;
    if (dt <= 0) { this._write(); return; }

    // --- scene light on the gas (unlit particles tinted by what would light them)
    const ik = 1 / Math.PI, n = env.night;
    this._lit.setRGB((env.sunColor.r * 0.45 + env.ambient.r) * ik, (env.sunColor.g * 0.45 + env.ambient.g) * ik, (env.sunColor.b * 0.45 + env.ambient.b) * ik);
    // night caps the scene light at moonlight levels (same rule as TireSmoke): already-dark colours pass through
    const lum = 0.2126 * this._lit.r + 0.7152 * this._lit.g + 0.0722 * this._lit.b;
    this._lit.multiplyScalar(1 - n * (1 - Math.min(1, 0.07 / (lum + 1e-6))));
    const lr = this._lit.r, lg = this._lit.g, lb = this._lit.b;

    // --- gas emission: one puff per exhaust pulse and tip
    const dThr = (thr - this._prevThr) / dt; this._prevThr = thr;
    if (dThr > 3.5 && thr > 0.45) this._rich = Math.min(1, this._rich + 0.6 + 0.4 * rpm);
    this._rich *= Math.exp(-dt / 0.22);
    const rich = this._rich;
    const pulseHz = 9 + 46 * rpm;
    this._phase += pulseHz * dt;
    let pulses = Math.floor(this._phase); this._phase -= pulses; if (pulses > 3) pulses = 3;
    // visible at a standstill, sheared thin at speed
    const shear = 1 / (1 + speed * 0.05);
    const outV = 1.6 + 13 * rpm * (0.3 + 0.7 * load);
    for (let q = 0; q < pulses; q++) {
      this._pulse++;
      for (let t = 0; t < nT; t++) {
        // idle lope: every other pulse is a touch stronger, so the haze visibly puffs
        const beat = (this._pulse + t) & 1 ? 1.0 : 0.72;
        if (rich > 0.08) {
          const a = (0.16 + 0.30 * rich) * P.gas * beat;
          const c = 0.16 - 0.10 * rich;
          this._gas(t, outV * 1.2, 0.07, 0.55 + 0.5 * rich + speed * 0.012, 0.55 + 0.5 * rnd(), a, c * lr, c * lg, c * 1.05 * lb, 0.5, 0.8);
        } else {
          const a = (0.045 + 0.05 * load + 0.03 * (1 - rpm)) * P.gas * beat * (0.4 + 0.6 * shear);
          this._gas(t, outV, 0.06, 0.34 + 0.25 * rnd() + speed * 0.012, 0.42 + 0.4 * rnd() * shear, a, 0.50 * lr, 0.54 * lg, 0.62 * lb, 0.9, 0.5);
        }
        if (cold > 0.02 && ((this._pulse + t) % 2 === 0 || rpm < 0.4)) {
          const a = (0.10 + 0.20 * cold) * P.gas * beat;
          this._gas(t, outV * 1.3 + 1.2, 0.08, 0.6 + 0.6 * cold + speed * 0.015, (1.0 + 1.4 * rnd()) * (0.5 + 0.5 * cold), a * 1.3, 0.92 * lr, 0.93 * lg, 0.95 * lb, 1.3, 0.6);
        }
      }
    }
    // --- limiter: rhythmic afterfire by itself
    if (s.limiter) {
      this._limT -= dt;
      if (this._limT <= 0) {
        this._limT += 1 / P.limiterRate * (0.8 + 0.4 * rnd()); if (this._limT < 0) this._limT = 0.05;
        // alternate strong / weak, wander between the tips
        const strong = (this._popTip++ & 1) === 0;
        this.pop(strong ? 0.75 + 0.35 * rnd() : 0.35 + 0.3 * rnd(), nT > 1 && !strong ? (this._popTip >> 1) % nT : -1);
      }
    } else this._limT = 0;
    // --- soot after each pop
    for (const so of this._soot) {
      if (so.t < 0) continue;
      so.t -= dt;
      if (so.t <= 0) {
        so.t = -1;
        const cnt = 2 + (so.I > 0.7 ? 1 : 0);
        for (let j = 0; j < cnt; j++) this._gas(so.tip, 2.5 + 5 * rnd(), 0.09, 0.45 + 0.35 * so.I, 0.5 + 0.4 * rnd(), (0.22 + 0.2 * so.I) * P.gas, 0.035 * lr, 0.033 * lg, 0.032 * lb, 0.4, 1.4);
      }
    }

    // --- simulate gas
    const G = this.g, gY = this._groundY, BP = this._body;
    let wx = env.wind.x, wy = env.wind.y, wz = env.wind.z;
    // [aero] the car's own velocity (mean of the tips) and its frame, for the flow round the body and the wake behind it
    let cvx = 0, cvy = 0, cvz = 0; for (let k = 0; k < nT; k++) { cvx += this._tipVel[k].x / nT; cvy += this._tipVel[k].y / nT; cvz += this._tipVel[k].z / nT; }
    const cSpd = Math.hypot(cvx, cvz), inv = BP ? this._inv.copy(m).invert().elements : null;
    for (let i = 0; i < GAS_MAX; i++) {
      if (G.life[i] <= 0) continue;
      const a = G.age[i] + dt;
      if (a >= G.life[i]) { G.life[i] = 0; continue; }
      G.age[i] = a;
      wx = env.wind.x; wy = env.wind.y; wz = env.wind.z;
      _air.on = false; _air.x = wx; _air.y = wy; _air.z = wz;
      if (BP) flowAround(BP, G, i, me, inv, cvx, cvy, cvz, cSpd, this.time, _air);
      if (BP && _air.on) { wx = _air.x; wy = _air.y; wz = _air.z; }
      const rx = G.vx[i] - wx, ry = G.vy[i] - wy, rz = G.vz[i] - wz;
      const spd = Math.sqrt(rx * rx + ry * ry + rz * rz);
      const f = 1 / (1 + (2.8 + 0.5 * spd) * dt);
      // a slow wobble so a standing stream curls instead of running out in a straight line
      const ph = this.time * 3.7 + G.seed[i] * 40, wob = 1.1 * dt * Math.min(1, a * 4);
      G.vx[i] = wx + rx * f + Math.sin(ph) * wob; G.vy[i] = wy + ry * f + (G.lift[i] * (1 - a / G.life[i]) + Math.sin(ph * 1.3 + 2) * 0.5 * Math.min(1, a * 4)) * dt; G.vz[i] = wz + rz * f + Math.cos(ph * 0.83) * wob;
      G.x[i] += G.vx[i] * dt; G.y[i] += G.vy[i] * dt; G.z[i] += G.vz[i] * dt;
      if (BP) keepOut(BP, G, i, me, inv, cvx, cvy, cvz);                     // [aero] slide along the body, never into it
      if (G.y[i] < gY + 0.04) { G.y[i] = gY + 0.04; if (G.vy[i] < 0) G.vy[i] = 0; }
      G.rot[i] += G.rv[i] * dt;
    }
    // --- sparks: ballistic, a bounce or two on the road
    const sp = this.sp;
    for (let i = 0; i < SPARK_MAX; i++) {
      if (sp.life[i] <= 0) continue;
      const a = sp.age[i] + dt;
      if (a >= sp.life[i]) { sp.life[i] = 0; continue; }
      sp.age[i] = a;
      const dr = 1 / (1 + 1.2 * dt);
      sp.vx[i] *= dr; sp.vz[i] *= dr; sp.vy[i] = sp.vy[i] * dr - 9.81 * dt;
      sp.x[i] += sp.vx[i] * dt; sp.y[i] += sp.vy[i] * dt; sp.z[i] += sp.vz[i] * dt;
      if (sp.y[i] < gY + 0.01) { sp.y[i] = gY + 0.01; sp.vy[i] = Math.abs(sp.vy[i]) * 0.35; sp.vx[i] *= 0.7; sp.vz[i] *= 0.7; }
    }
    // --- afterfire: bursts feed burning parcels into the dead air behind the bumper
    const FR = this.fire, E = this.engine, d = this._dir;
    for (const bu of this._bursts) {
      if (bu.dur <= 0) continue;
      bu.t += dt; if (bu.t < 0) continue;
      const tw = this._tipW[bu.tip], tv = this._tipVel[bu.tip], spd = E.speed * (0.55 + 0.45 * bu.I);
      bu.acc += dt * (150 + 110 * bu.I);
      let n = bu.acc | 0; bu.acc -= n; if (n > 10) n = 10;
      for (let j = 0; j < n; j++) {
        const i = this._fHead; this._fHead = (i + 1) % FIRE_MAX;
        const back = rnd() * dt, s0 = spd * (0.7 + 0.5 * rnd());
        FR.vx[i] = tv.x + d.x * s0 + (rnd() - 0.5) * 2.4; FR.vy[i] = tv.y + d.y * s0 + (rnd() - 0.5) * 2.0; FR.vz[i] = tv.z + d.z * s0 + (rnd() - 0.5) * 2.4;
        FR.x[i] = tw.x + d.x * (0.02 + s0 * back); FR.y[i] = tw.y + d.y * s0 * back; FR.z[i] = tw.z + d.z * (0.02 + s0 * back);
        FR.age[i] = back; FR.life[i] = E.life * (0.7 + 0.6 * rnd()) * (0.75 + 0.35 * bu.I);
        FR.size[i] = E.size * (0.75 + 0.5 * rnd()) * (0.8 + 0.35 * bu.I) * P.flameLength; FR.seed[i] = rnd(); FR.blue[i] = E.blue * (0.6 + 0.8 * rnd()); FR.gain[i] = 0.65 + 0.5 * bu.I;
      }
      if (bu.t >= bu.dur) bu.dur = 0;
    }
    // the air right behind the car travels with it: flames are dragged to that, not to the still air far away
    let ax = 0, ay = 0, az = 0; for (let k2 = 0; k2 < nT; k2++) { ax += this._tipVel[k2].x; ay += this._tipVel[k2].y; az += this._tipVel[k2].z; }
    ax *= 0.8 / nT; ay *= 0.8 / nT; az *= 0.8 / nT;
    let fLum = 0, fX = 0, fY = 0, fZ = 0, fBlue = 0;
    const fdr = 1 / (1 + 24 * dt);
    for (let i = 0; i < FIRE_MAX; i++) {
      const Lf = FR.life[i]; if (Lf <= 0) continue;
      const a = FR.age[i] + dt; if (a >= Lf) { FR.life[i] = 0; continue; }
      FR.age[i] = a;
      FR.vx[i] = ax + (FR.vx[i] - ax) * fdr; FR.vy[i] = ay + (FR.vy[i] - ay) * fdr + 9.0 * dt * (a / Lf); FR.vz[i] = az + (FR.vz[i] - az) * fdr;
      FR.x[i] += FR.vx[i] * dt; FR.y[i] += FR.vy[i] * dt; FR.z[i] += FR.vz[i] * dt;
      const h = 1 - a / Lf, w = h * h * FR.gain[i] * FR.size[i] * FR.size[i];
      fLum += w; fX += FR.x[i] * w; fY += FR.y[i] * w; fZ += FR.z[i] * w; fBlue += FR.blue[i] * w;
    }
    // --- light: follows what is burning (0 when nothing is)
    const ref = nT * 7 * E.size * E.size * 0.3;                        // a full pop on every tip ≈ 1
    const lumN = fLum > 0 ? Math.min(1.6, fLum / ref) : 0;
    this._lum = Math.max(lumN, this._lum * Math.exp(-dt / 0.018)); if (this._lum < 0.004) this._lum = 0;
    const L = this.light, v = this._v;
    if (fLum > 0) { this._lumPos.set(fX / fLum, fY / fLum + 0.03, fZ / fLum); this._lumBlue = fBlue / fLum; }
    L.intensity = this._lum * P.lightPower * P.flame;
    L.color.setRGB(1.0, 0.56 + 0.1 * this._lumBlue, 0.2 + 0.5 * this._lumBlue);
    v.copy(this._lumPos);
    this.gasUniforms.uFlashPos.value.copy(v);
    this.gasUniforms.uFlashCol.value.setRGB(1.0, 0.5, 0.16).multiplyScalar(this._lum * 0.9 * P.flame);
    if (L.parent) { L.parent.updateWorldMatrix(true, false); L.parent.worldToLocal(v); }
    L.position.copy(v);
    this.gasUniforms.uTime.value = this.time; this.hotUniforms.uTime.value = this.time; this.hotUniforms.uGain.value = 1.5 * P.flame;
    this._write();
  }

  _write() {
    // gas
    const G = this.g, gb = this._gBuf;
    let o = 0, n = 0;
    // ring order: oldest first
    for (let q = 0; q < GAS_MAX; q++) {
      let i = this._gHead + q; if (i >= GAS_MAX) i -= GAS_MAX;
      const L = G.life[i]; if (L <= 0) continue;
      const k = G.age[i] / L, grow = Math.sqrt(k) * (0.6 + 0.4 * k);
      const sz = G.s0[i] + (G.s1[i] - G.s0[i]) * grow;
      let al = G.a[i] * (1 - k * k) * (1 - k) * Math.min(1, G.age[i] / 0.03) * Math.min(1, 0.3 + G.s0[i] * 3.0 / sz);
      gb[o] = G.x[i]; gb[o + 1] = G.y[i]; gb[o + 2] = G.z[i]; gb[o + 3] = sz;
      gb[o + 4] = G.rot[i]; gb[o + 5] = al; gb[o + 6] = G.seed[i]; gb[o + 7] = k;
      gb[o + 8] = G.r[i]; gb[o + 9] = G.g[i]; gb[o + 10] = G.b[i]; gb[o + 11] = 0.5;
      o += GAS_STRIDE; n++;
    }
    this._gGeo.instanceCount = n; streamUpload(this._gIb, o);
    // flames + sparks
    const hb = this._hBuf, d = this._dir;
    o = 0; n = 0;
    const FR = this.fire;
    for (let i = 0; i < FIRE_MAX; i++) {
      const Lf = FR.life[i]; if (Lf <= 0) continue;
      const k = FR.age[i] / Lf, sz = FR.size[i] * (0.7 + 1.5 * k), tl = 0.011;       // grows as it burns out; streak ≈ ⅔ frame of motion
      // streak relative to the car, or a flame on a moving car would smear along the road
      const rvx = FR.vx[i] - this._tipVel[0].x, rvy = FR.vy[i] - this._tipVel[0].y, rvz = FR.vz[i] - this._tipVel[0].z;
      hb[o] = FR.x[i]; hb[o + 1] = FR.y[i]; hb[o + 2] = FR.z[i]; hb[o + 3] = sz;
      hb[o + 4] = FR.x[i] - rvx * tl; hb[o + 5] = FR.y[i] - rvy * tl; hb[o + 6] = FR.z[i] - rvz * tl; hb[o + 7] = 0;
      hb[o + 8] = 1 - k; hb[o + 9] = FR.seed[i]; hb[o + 10] = FR.blue[i]; hb[o + 11] = FR.gain[i] * (1 - k * k);
      o += HOT_STRIDE; n++;
    }
    const sp = this.sp;
    for (let i = 0; i < SPARK_MAX; i++) {
      if (sp.life[i] <= 0) continue;
      const tl = 0.014;                                        // streak = distance flown in ~1.5 frames
      hb[o] = sp.x[i]; hb[o + 1] = sp.y[i]; hb[o + 2] = sp.z[i]; hb[o + 3] = 0.009;
      hb[o + 4] = sp.x[i] - sp.vx[i] * tl; hb[o + 5] = sp.y[i] - sp.vy[i] * tl; hb[o + 6] = sp.z[i] - sp.vz[i] * tl; hb[o + 7] = 2;
      hb[o + 8] = sp.I[i]; hb[o + 9] = 0; hb[o + 10] = sp.age[i] / sp.life[i]; hb[o + 11] = 0;
      o += HOT_STRIDE; n++;
    }
    this._hGeo.instanceCount = n; streamUpload(this._hIb, o);
  }
}
