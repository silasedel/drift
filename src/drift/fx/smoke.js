// FULL LOCK — tyre smoke.
//
//   const smoke = new TireSmoke(scene, { max: 5000, quality: 'high' });
//   smoke.setEnvironment({ sunDir, sunColor, ambient, wind, groundY: (x, z) => y, night });
//   smoke.emit(pos, vel, amount, { tint, dt });   // per slipping wheel, each physics step (dt defaults to smoke.stepDt = 1/120)
//   smoke.setLight(i, pos, color, range);         // up to 4 lamps that light nearby smoke (range 0 = off)
//   smoke.update(dt, camera); smoke.clear();
//
// Extras beyond the contract: constructor { quality: 'low'|'medium'|'high', stepDt, renderer, fillBudget }, emit(..., { dt }),
// setEnvironment({ ground }), prewarm(renderer), dispose(), `params` (tunables), stats `live / drawn / overdraw / stolen`.
//
// Simulation (CPU, struct-of-arrays pool with a free-slot stack, no per-frame allocation). A puff
//   · inherits part of the emitter velocity and loses it to strong quadratic drag toward the local air velocity,
//     which is wind + two octaves of a divergence-free, time-varying vortex field (plumes roll, they do not slide),
//   · random-walks on top of that (Ornstein–Uhlenbeck turbulent diffusion), so a steady emitter never draws streaklines,
//   · is stirred across the car's wake within a car length (fresh plume is fatter the faster the car goes),
//   · rises on decaying buoyancy (a standing burnout piles up heat and towers), grows ~sqrt(t) to 3–6 m,
//   · rests on the ground (never below groundY) and thins as it expands, living 4–9 s unless the pool is over-asked.
// A deep-opacity pass marches the puffs from the sun outward through three hashed grids perpendicular to the sun and
// stores the sun transmittance at the top and the bottom of every puff (with a multiple-scattering falloff). That is
// what makes the lit flank white, the far flank blue-grey and the top of the plume catch the light. The same pass
// feeds a soft shadow of the plume on the road.
//
// Rendering: one instanced draw of view-aligned quads sorted back to front (counting sort on view depth). Each quad
// shows one of 8 pre-baked volumetric puffs (GPU ray-march of a billowy density field → soft alpha, view-space
// normal, cavity occlusion). The puff is thresholded by a tiling 3D billow noise that is anchored to where the smoke
// was BORN and advected with it, so neighbouring puffs share the same billows and wisps and no disc outline survives;
// the same noise sampled one step toward the sun shades the crevices. Lit per pixel: wrapped sun × plume
// transmittance, sky / road ambient by normal, forward-scatter rim toward the sun, up to 4 lamps. Soft against the
// ground by height above groundY, soft against the camera by depth. Premultiplied alpha, depthWrite off.
// When the estimated overdraw exceeds params.fillBudget, puffs that are huge on screen are stochastically dropped.
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../../run/atmos.js';
import { FX_SOFT_GLSL, streamBuffer, streamUpload } from './stage.js';

const TAU = Math.PI * 2;
const LUT_N = 2048, LUT_M = LUT_N - 1, LUT_S = LUT_N / TAU, LUT_Q = LUT_N >> 2;
const SIN = new Float32Array(LUT_N);
for (let i = 0; i < LUT_N; i++) SIN[i] = Math.sin((i + 0.5) / LUT_S);

const ATLAS_COLS = 4, ATLAS_ROWS = 2, ATLAS_CELL = 256;
const QUAD = 1.6;                        // quad edge / visible puff diameter (the puff keeps clear of the quad border)
const STRIDE = 20;                       // floats per instance
const SORT_BUCKETS = 2048, SUN_BUCKETS = 512;
const CAR_LAMPS = 6, SCENE_LAMPS = 8;      // setLight slots (near lamps, per pixel) / setSceneLamps (far lamps, per vertex)
const SHADE_INV = [1 / 0.5, 1 / 1.1, 1 / 2.0], SHADE_MASK = [65535, 32767, 16383];   // sun-shadow grids: cell sizes (m), hash sizes

// ---------------------------------------------------------------------------------------------- shared textures
let volTexture = null;
/**
 * Tiling 3D noise (RG8, 48³), built once on the CPU (~40 ms):
 *   R = billows (inverted Worley fbm broken up by value noise) — the cauliflower lumps of the plume
 *   G = finer billows for edge detail.
 */
function getVolumeNoise() {
  if (volTexture) return volTexture;
  const S = 48, data = new Uint8Array(S * S * S * 2);
  const rng = (salt) => { let s = (salt * 2654435761) >>> 0; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return (s >>> 8) / 16777216; }; };
  // --- tiling value noise
  const lat = (P, salt) => { const r = rng(salt), g = new Float32Array(P * P * P); for (let i = 0; i < g.length; i++) g[i] = r(); return g; };
  const vsample = (g, P, x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let fx = x - xi, fy = y - yi, fz = z - zi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const x0 = xi % P, x1 = (x0 + 1) % P, y0 = yi % P, y1 = (y0 + 1) % P, z0 = zi % P, z1 = (z0 + 1) % P;
    const at = (a, b, c) => g[(c * P + b) * P + a];
    const a = at(x0, y0, z0) + (at(x1, y0, z0) - at(x0, y0, z0)) * fx, b = at(x0, y1, z0) + (at(x1, y1, z0) - at(x0, y1, z0)) * fx;
    const c = at(x0, y0, z1) + (at(x1, y0, z1) - at(x0, y0, z1)) * fx, d = at(x0, y1, z1) + (at(x1, y1, z1) - at(x0, y1, z1)) * fx;
    const e = a + (b - a) * fy, f = c + (d - c) * fy;
    return e + (f - e) * fz;
  };
  // --- tiling Worley: one feature point per cell, C cells per tile → inverted F1 (1 at a feature point)
  const worley = (C, salt) => {
    const r = rng(salt), pts = new Float32Array(C * C * C * 3); for (let i = 0; i < pts.length; i++) pts[i] = r();
    const out = new Float32Array(S * S * S), k = C / S;
    let o = 0;
    for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const px = (x + 0.5) * k, py = (y + 0.5) * k, pz = (z + 0.5) * k, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
      let best = 9;
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const ix = cx + dx, iy = cy + dy, iz = cz + dz;
        const q = ((((iz + C) % C) * C + (iy + C) % C) * C + (ix + C) % C) * 3;
        const ex = ix + pts[q] - px, ey = iy + pts[q + 1] - py, ez = iz + pts[q + 2] - pz, d = ex * ex + ey * ey + ez * ez;
        if (d < best) best = d;
      }
      out[o++] = Math.max(0, 1 - Math.sqrt(best));
    }
    return out;
  };
  const w3 = worley(3, 1), w6 = worley(6, 2), w12 = worley(12, 3), w24 = worley(24, 4);
  const l4 = lat(4, 21), l8 = lat(8, 22);
  let o = 0, i = 0;
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    const vn = vsample(l4, 4, x / S * 4, y / S * 4, z / S * 4) * 0.65 + vsample(l8, 8, x / S * 8, y / S * 8, z / S * 8) * 0.35;
    let r = w3[i] * 0.50 + w6[i] * 0.32 + w12[i] * 0.18;
    r = r * 0.78 + vn * 0.30;
    let g = w6[i] * 0.42 + w12[i] * 0.36 + w24[i] * 0.22;
    r = (r - 0.46) * 2.3 + 0.5; g = (g - 0.36) * 2.3 + 0.5;
    data[o++] = Math.max(0, Math.min(255, Math.round(r * 255)));
    data[o++] = Math.max(0, Math.min(255, Math.round(g * 255)));
  }
  const t = new THREE.Data3DTexture(data, S, S, S);
  t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1; t.needsUpdate = true;
  return (volTexture = t);
}

const BAKE_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`;
// pass A: ray-march the puff's density field → (front depth, alpha, optical depth)
const BAKE_A = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec2 uGrid;
vec3 hash33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float worley(vec3 p){
  vec3 ip = floor(p), fp = fract(p); float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + hash33(ip + g) - fp; d = min(d, dot(r, r));
  }
  return sqrt(d);
}
float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5*(b-a)/k, 0.0, 1.0); return mix(b, a, h) - k*h*(1.0-h); }
vec3 bc[5]; float br[5];
float density(vec3 p, vec3 off){
  vec3 q = p + 0.26 * (vec3(vnoise(p*2.1 + off), vnoise(p*2.1 + off + 31.7), vnoise(p*2.1 + off + 57.3)) - 0.5);
  float sd = 1e3;
  for (int i = 0; i < 5; i++) sd = smin(sd, length(q - bc[i]) - br[i], 0.16);
  float w1 = 1.0 - worley(q * 3.4 + off);
  float w2 = 1.0 - worley(q * 7.3 + off * 1.7);
  float n3 = vnoise(q * 16.0 + off);
  float b = -sd + 0.20 * (w1 - 0.58) + 0.08 * (w2 - 0.5) + 0.03 * (n3 - 0.5);
  float rim = 1.0 - smoothstep(0.55, 0.96, length(p.xy));
  return smoothstep(0.0, 0.14, b) * rim * (1.0 - smoothstep(0.7, 0.98, abs(p.z)));
}
void main(){
  vec2 g = vUv * uGrid; vec2 cell = floor(g); vec2 uv = fract(g);
  float v = cell.x + cell.y * uGrid.x;
  vec3 off = vec3(v * 7.13 + 1.7, v * 3.71 + 9.2, v * 11.9 + 4.4);
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec3 h = hash33(vec3(v * 3.1 + fi * 1.7, fi * 5.3 + v * 0.7, 9.1 + fi));
    bc[i] = (h - 0.5) * vec3(0.56, 0.52, 0.45);
    br[i] = 0.13 + 0.17 * hash13(vec3(v * 13.0, fi * 7.0, 2.0));
  }
  bc[0] *= 0.4; br[0] = 0.26;
  vec2 p2 = uv * 2.0 - 1.0;
  float T = 1.0, zs = 0.0, as = 0.0, tau = 0.0;
  const int STEPS = 40; float ds = 1.96 / float(STEPS);
  if (length(p2) < 0.98) for (int i = 0; i < STEPS; i++) {
    float z = 0.98 - (float(i) + 0.5) * ds;
    float rho = density(vec3(p2, z), off);
    if (rho > 0.001) { float a = 1.0 - exp(-rho * 6.5 * ds); zs += T * a * z; as += T * a; T *= 1.0 - a; tau += rho * ds; }
    if (T < 0.01) break;
  }
  float alpha = 1.0 - T;
  gl_FragColor = vec4(as > 1e-4 ? zs / as : -1.0, alpha, tau, 1.0);
}`;
// pass B: normal from the front-depth field, cavity term, final packing (RG normal.xy, B occlusion, A alpha)
const BAKE_B = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tA; uniform vec2 uGrid; uniform vec2 uTexel;
float H(vec2 uv, vec2 lo, vec2 hi){ vec4 s = texture2D(tA, clamp(uv, lo, hi)); return mix(-0.55, s.r, smoothstep(0.0, 0.35, s.g)); }
void main(){
  vec2 cell = floor(vUv * uGrid), lo = cell / uGrid + uTexel, hi = (cell + 1.0) / uGrid - uTexel;
  vec4 c = texture2D(tA, vUv);
  vec3 n = vec3(0.0); float cav = 0.0; float h0 = H(vUv, lo, hi);
  for (int k = 0; k < 3; k++) {
    float r = k == 0 ? 1.5 : (k == 1 ? 4.0 : 9.0); vec2 e = uTexel * r;
    float hx1 = H(vUv + vec2(e.x, 0.0), lo, hi), hx0 = H(vUv - vec2(e.x, 0.0), lo, hi);
    float hy1 = H(vUv + vec2(0.0, e.y), lo, hi), hy0 = H(vUv - vec2(0.0, e.y), lo, hi);
    float w = k == 0 ? 0.30 : (k == 1 ? 0.40 : 0.30);
    // one cell spans 2 units of puff space over ATLAS_CELL texels
    float sc = 1.0 / (2.0 * r * uTexel.x * uGrid.x * 2.0);
    n += w * normalize(vec3(-(hx1 - hx0) * sc, -(hy1 - hy0) * sc, 1.0));
    cav += w * ((hx1 + hx0 + hy1 + hy0) * 0.25 - h0);
  }
  vec2 p2 = fract(vUv * uGrid) * 2.0 - 1.0; float r2 = min(dot(p2, p2) * 1.6, 0.98);
  vec3 ns = normalize(vec3(p2 * 1.26, sqrt(1.0 - r2)));
  n = normalize(mix(normalize(n), ns, 0.18));
  float ao = clamp(1.0 - cav * 5.5, 0.0, 1.0);
  ao *= mix(1.0, 0.82 + 0.18 * exp(-c.b * 1.5), 0.5);
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, ao, c.g);
}`;

const atlasCache = new WeakMap();
/** Bakes the 4×2 puff atlas for this renderer (once; shared by every TireSmoke). Safe to call inside a render. */
function bakeAtlas(renderer) {
  let rt = atlasCache.get(renderer);
  if (rt) return rt.texture;
  const W = ATLAS_COLS * ATLAS_CELL, Hh = ATLAS_ROWS * ATLAS_CELL;
  const rtA = new THREE.WebGLRenderTarget(W, Hh, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  rt = new THREE.WebGLRenderTarget(W, Hh, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  rt.texture.colorSpace = THREE.NoColorSpace;
  const grid = new THREE.Vector2(ATLAS_COLS, ATLAS_ROWS);
  const matA = new THREE.ShaderMaterial({ vertexShader: BAKE_VERT, fragmentShader: BAKE_A, uniforms: { uGrid: { value: grid } }, depthTest: false, depthWrite: false, toneMapped: false });
  const matB = new THREE.ShaderMaterial({ vertexShader: BAKE_VERT, fragmentShader: BAKE_B, uniforms: { tA: { value: rtA.texture }, uGrid: { value: grid }, uTexel: { value: new THREE.Vector2(1 / W, 1 / Hh) } }, depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), matA); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const prevRT = renderer.getRenderTarget(), prevXR = renderer.xr.enabled, prevSh = renderer.shadowMap.autoUpdate, prevAuto = renderer.autoClear;
  renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
  renderer.setRenderTarget(rtA); renderer.render(sc, cam);
  quad.material = matB;
  renderer.setRenderTarget(rt); renderer.render(sc, cam);
  renderer.setRenderTarget(prevRT);
  renderer.xr.enabled = prevXR; renderer.shadowMap.autoUpdate = prevSh; renderer.autoClear = prevAuto;
  rtA.dispose(); matA.dispose(); matB.dispose(); quad.geometry.dispose();
  atlasCache.set(renderer, rt);
  return rt.texture;
}

// ---------------------------------------------------------------------------------------------- draw shaders
const VERT = /* glsl */`
attribute vec4 aPos;   // xyz, size
attribute vec4 aMisc;  // rotation, alpha, seed, age01
attribute vec4 aCol;   // tint rgb, softness
attribute vec4 aExt;   // groundY, displacement since birth xyz
attribute vec4 aSh;    // sun transmittance at the upper / lower part of the puff
uniform vec3 uShadeAxis;
varying vec3 vShade;   // hi, lo, position along the shade axis (-0.5..0.5 of the puff)
uniform vec3 uSunDir;
varying vec2 vUv;
varying vec4 vPar;     // alpha, age01, variant, softness (puff is huge on screen)
varying vec4 vRot;     // cos, sin, flip, ground softness
varying vec3 vTint;
varying vec3 vView;
varying vec3 vSunV;
varying vec3 vUpV;
varying vec3 vWorld;
varying vec3 vNoiseP;
varying float vH;
varying vec2 vSoft;    // view depth, half thickness of the puff (soft test against the scene depth)
varying vec3 vSLamp;   // light from the map's lamps (floodlights)
varying vec4 vFog;     // atmosphere fog color, amount (per vertex: both vary slowly)
varying float vTV;     // baked terrain shadow at this corner
${ATMOS_GLSL}
uniform vec4 uSLampPos[${SCENE_LAMPS}];   // xyz, 1 / range²
uniform vec3 uSLampCol[${SCENE_LAMPS}];
uniform int uSLampN;
void main(){
  float sz = aPos.w * ${QUAD.toFixed(2)};
  float c = cos(aMisc.x), s = sin(aMisc.x);
  vec2 q = position.xy;
  vec2 rq = vec2(c*q.x - s*q.y, s*q.x + c*q.y) * sz;
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  float depth = -mv.z;
  mv.xy += rq;
  gl_Position = projectionMatrix * mv;
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = aPos.xyz + camR * rq.x + camU * rq.y;
  float seed = aMisc.z;
  float var8 = seed * 8.0;
  float flip = fract(var8) > 0.5 ? -1.0 : 1.0;
  vUv = uv; if (flip < 0.0) vUv.x = 1.0 - vUv.x;
  // fade out as the camera enters the puff (no popping through the near plane)
  float nearFade = clamp((depth - 0.12 * sz - 0.15) / (0.55 * sz + 0.25), 0.0, 1.0);
  vPar = vec4(aMisc.y * nearFade, aMisc.w, floor(var8), aCol.a);
  vShade = vec3(aSh.x, aSh.y, dot(camR * rq.x + camU * rq.y, uShadeAxis) / max(aPos.w, 1e-3));
  vRot = vec4(c, s, flip, 0.06 + 0.25 * aPos.w);
  vTint = aCol.rgb;
  vView = mv.xyz;
  vSunV = (viewMatrix * vec4(uSunDir, 0.0)).xyz;
  vUpV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vWorld = wp;
  vNoiseP = wp - aExt.yzw + vec3(seed * 0.9, seed * 2.3, seed * 1.7);
  vH = wp.y - aExt.x;
  vSoft = vec2(depth, 0.32 * aPos.w + 0.05);
  vec3 sl = vec3(0.0);
  for (int i = 0; i < ${SCENE_LAMPS}; i++) {
    if (i >= uSLampN) break;
    vec3 dl = uSLampPos[i].xyz - wp; float d2 = dot(dl, dl), f = clamp(1.0 - d2 * uSLampPos[i].w, 0.0, 1.0);
    sl += uSLampCol[i] * (f * f / (1.0 + d2));
  }
  vSLamp = sl;
  vFog = atFog(wp, cameraPosition);
  vTV = atSunVis(wp);
}`;

const FRAG = /* glsl */`
precision highp sampler3D;
uniform sampler2D uAtlas;
uniform sampler3D uVol;
uniform vec3 uSunCol, uAmbCol, uGroundCol, uAlbedo; uniform float uGain;
uniform vec4 uLampPos[${CAR_LAMPS}];   // xyz, range
uniform vec3 uLampCol[${CAR_LAMPS}];
uniform float uTime, uLampOn, uWrap, uScatter, uErode, uNoiseScale, uShadeMin, uSunMin, uYoung, uBillow, uSunStep;
uniform vec3 uSunDirW;
varying vec2 vUv;
varying vec4 vPar;
varying vec4 vRot;
varying vec3 vTint;
varying vec3 vView;
varying vec3 vSunV;
varying vec3 vUpV;
varying vec3 vWorld;
varying vec3 vNoiseP;
varying vec3 vShade;
varying float vH;
varying vec2 vSoft;
varying vec3 vSLamp;
varying vec4 vFog;
varying float vTV;
#include <common>
${FX_SOFT_GLSL}
void main(){
  // the puff never reaches the corners of its quad: a third of the fragments leave before any texture is read
  vec2 pc = vUv * 2.0 - 1.0; if (dot(pc, pc) > 0.86) discard;
  float age = vPar.y;
  // plume-coherent 3D noise, anchored to the birth position, slowly churning
  vec3 np = vNoiseP * uNoiseScale + vec3(0.0, -uTime * 0.030, uTime * 0.018);
  vec2 vol = texture(uVol, np).rg;
  vec2 warp = (vol - 0.5) * (0.07 + 0.09 * age);
  vec2 cuv = clamp(vUv + warp, 0.004, 0.996);
  float variant = floor(vPar.z + 0.5);                      // interpolation may hand back 3.99999 for 4.0
  vec2 cell = vec2(mod(variant, ${ATLAS_COLS}.0), floor((variant + 0.5) / ${ATLAS_COLS}.0));
  vec4 t = texture2D(uAtlas, (cell + cuv) / vec2(${ATLAS_COLS}.0, ${ATLAS_ROWS}.0));
  // erosion: young smoke is dense with firm billows, old smoke breaks into wisps
  // the sprite itself stays soft (so no single quad can be picked out); the crisp billow edges come from the
  // shared noise used as a threshold on it
  float er = uErode * (0.55 + 0.45 * smoothstep(0.0, 0.7, age));
  float bil = vol.r * 0.66 + vol.g * 0.34;
  float d = clamp((t.a * (1.0 + 0.5 * er) - er * (1.0 - bil)) / (mix(uYoung, 0.75, smoothstep(0.0, 0.5, age)) * (1.0 + 2.5 * vPar.w)), 0.0, 1.0);
  #ifdef FX_STAGE
    float gf = fxSoft(vSoft.x, vSoft.y);                    // true soft particle: fades into whatever it meets
  #else
    float gf = smoothstep(0.0, vRot.w, vH);
  #endif
  float a = min(d * vPar.x * gf, 0.96);                     // never above 1: a negative transmittance turns bright things behind it inside out
  if (a < 0.0015) discard;

  // the same field a step toward the sun: more smoke that way = this spot sits in a crevice
  #ifdef SMOKE_LOW
    float occ = 0.0;
  #else
    vec2 volS = texture(uVol, np + uSunDirW * uSunStep).rg;
    float occ = (volS.r * 0.66 + volS.g * 0.34) - bil;
  #endif
  vec3 n; n.xy = t.rg * 2.0 - 1.0; n.x *= vRot.z;
  n.xy = vec2(vRot.x * n.x - vRot.y * n.y, vRot.y * n.x + vRot.x * n.y);
  n.z = sqrt(max(0.04, 1.0 - dot(n.xy, n.xy)));
  n = normalize(n);

  float shade = mix(vShade.y, vShade.x, smoothstep(-0.42, 0.42, vShade.z)), ao = t.b;
  vec3 sunV = normalize(vSunV);
  float ndl = dot(n, sunV);
  float wrap = clamp((ndl + uWrap) / (1.0 + uWrap), 0.0, 1.0);
  // multiple scattering keeps shadowed smoke from going black
  float tv = vTV;                                            // baked terrain shadow: smoke in a canyon's shade is only sky-lit
  float sunVis = (uShadeMin + (1.0 - uShadeMin) * shade) * tv;
  float billow = clamp(1.0 - occ * uBillow, 0.25, 1.6);
  vec3 light = uSunCol * mix(uSunMin, 1.0, wrap) * sunVis * mix(1.0, ao, 0.6) * billow;
  float up = dot(n, normalize(vUpV)) * 0.5 + 0.5;
  vec3 amb = mix(uGroundCol, uAmbCol, smoothstep(0.1, 0.9, up)) * (0.68 + 0.32 * shade) * mix(0.6, 1.0, ao);
  light += amb;
  // forward scattering: thin smoke between the camera and the sun glows
  float cosT = max(dot(normalize(vView), sunV), 0.0);
  float c2 = cosT * cosT;
  float thin = 1.0 - d;
  float c8 = c2 * c2 * c2 * c2;
  light += uSunCol * uScatter * (c8 * c8 * 1.6 + c8 * 0.5 + c2 * 0.08) * (0.35 + 0.65 * thin) * shade * tv;
  light += vSLamp * mix(0.8, 1.0, ao) * (0.75 + 0.5 * up);
  if (uLampOn > 0.5) {
    for (int i = 0; i < ${CAR_LAMPS}; i++) {
      float r = uLampPos[i].w;
      if (r > 0.0) {
        vec3 dl = uLampPos[i].xyz - vWorld; float d2 = dot(dl, dl);
        float f = clamp(1.0 - d2 / (r * r), 0.0, 1.0);
        light += uLampCol[i] * (f * f / (0.35 + d2)) * mix(0.75, 1.0, ao);
      }
    }
  }
  // thin smoke scatters a touch blue, dense smoke is neutral-warm
  vec3 alb = uAlbedo * mix(vec3(0.92, 0.95, 1.0), vec3(1.0, 0.985, 0.96), smoothstep(0.0, 0.7, d)) * vTint;
  vec3 col = alb * light * uGain;
  col = mix(col, vFog.rgb, vFog.a);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;

// smoke that is too close to resolve as puffs (the camera is inside it) becomes one soft veil over the frame
const VEIL_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`;
const VEIL_FRAG = /* glsl */`
uniform vec3 uSunCol, uAmbCol, uAlbedo, uVeilLamp; uniform float uGain, uShadeMin, uSunMin, uTime;
uniform vec4 uVeil;      // opacity, mean sun transmittance
varying vec2 vUv;
#include <common>
${ATMOS_GLSL}
${FX_SOFT_GLSL}
float vh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(vh(i), vh(i + vec2(1,0)), f.x), mix(vh(i + vec2(0,1)), vh(i + vec2(1,1)), f.x), f.y); }
void main(){
  float n = vn(vUv * vec2(2.6, 1.8) + vec2(uTime * 0.11, -uTime * 0.07)) * 0.65 + vn(vUv * vec2(6.1, 4.3) - vec2(uTime * 0.17, uTime * 0.05)) * 0.35;
  float a = uVeil.x * (0.7 + 0.6 * n);
  #ifdef FX_STAGE
    a *= smoothstep(0.2, 1.8, fxSceneZ());                   // not over things right at the lens
  #endif
  if (a < 0.002) discard;
  vec3 light = uSunCol * mix(uSunMin, 1.0, 0.6) * (uShadeMin + (1.0 - uShadeMin) * uVeil.y) * atSunVis(cameraPosition) + uAmbCol * 0.85 + uVeilLamp;
  gl_FragColor = vec4(uAlbedo * light * uGain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;

// the plume's shadow on the road: one soft multiply blob per puff that the sun still reaches
const SH_VERT = /* glsl */`
attribute vec4 aP;     // shadow centre on the ground xyz, radius
attribute float aS;    // strength
uniform vec3 uAxis;    // sun azimuth (x, z), stretch along it
varying vec2 vQ; varying float vS; varying vec3 vSW; varying float vSZ;
#ifdef USE_FOG
  varying float vFogDepth;
#endif
void main(){
  vec2 q = position.xy * 2.0; vQ = q; vS = aS; vSW = aP.xyz;
  vec2 a = uAxis.xy, b = vec2(-a.y, a.x);
  vec2 off = a * (q.x * aP.w * uAxis.z) + b * (q.y * aP.w);
  vec4 mv = viewMatrix * vec4(aP.x + off.x, aP.y, aP.z + off.y, 1.0);
  gl_Position = projectionMatrix * mv;
  vSZ = -mv.z;
  #ifdef USE_FOG
    vFogDepth = -mv.z;
  #endif
}`;
const SH_FRAG = /* glsl */`
varying vec2 vQ; varying float vS; varying vec3 vSW; varying float vSZ;
${ATMOS_GLSL}
${FX_SOFT_GLSL}
#ifdef USE_FOG
  varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif
void main(){
  float g = max(0.0, 1.0 - dot(vQ, vQ)); g *= g;
  float a = vS * g * atSunVis(vSW + vec3(0.0, 0.3, 0.0));   // no sun shadow where the terrain already shades the road
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  #ifdef FX_STAGE
    // on the stage the blobs are black "over" layers that only land where the scene really is the ground under them
    // (hundreds of multiply layers straight into the scene's packed 11/11/10-bit target drift toward green)
    a *= 1.0 - smoothstep(0.12, 0.4 + 0.02 * vSZ, abs(fxSceneZ() - vSZ));
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
  #else
    gl_FragColor = vec4(vec3(1.0 - a), 1.0);
  #endif
}`;

// ---------------------------------------------------------------------------------------------- TireSmoke
export class TireSmoke {
  /**
   * @param {THREE.Scene} scene
   * @param {{ max?: number, quality?: 'low'|'medium'|'high', stepDt?: number, renderer?: THREE.WebGLRenderer, fillBudget?: number }} opts
   */
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.quality = opts.quality === 'low' || opts.quality === 'medium' ? opts.quality : 'high';
    // medium: the full lit, depth-sorted shader of high on a 65 % pool with slightly larger puffs, sun shading every other frame
    const low = this.quality === 'low', mid = this.quality === 'medium';
    const reqMax = Math.max(64, opts.max ?? 5000);
    const N = this.max = low ? Math.max(64, Math.round(reqMax * 0.4)) : mid ? Math.max(64, Math.round(reqMax * 0.65)) : reqMax;
    /** physics step assumed by emit() when no dt is passed */
    this.stepDt = opts.stepDt ?? 1 / 120;
    /** Tunables. Safe to change at any time. */
    this.params = {
      minPerMeter: 3.2,         // fewest puffs laid per meter of emitter travel (thin smoke stays a ribbon, not dots)
      rate: N * 0.04,           // particles / s per emitter at amount 1 (two wheels at full life ≈ 85 % of the pool)
      lifeMin: 3.5, lifeMax: 6.5,   // s
      sizeStart: low ? 0.5 : mid ? 0.42 : 0.36, sizeEndMin: low ? 3.0 : mid ? 2.55 : 2.2, sizeEndMax: low ? 5.2 : mid ? 4.6 : 4.2,   // m
      opacity: low ? 0.27 : mid ? 0.24 : 0.22,   // per-puff opacity at birth (wave 3: well under half of before; the plume is a haze you see the road through)
      maxAlpha: 0.6,            // no single puff is ever more opaque than this
      thinning: 0.95,           // opacity ∝ (wake size / size)^thinning as a puff expands
      inherit: 0.5,             // fraction of emitter velocity the smoke starts with
      spread: 0.9,              // m/s random ejection speed (+ a share of emitter speed)
      dragLin: 1.4, dragQuad: 0.85,
      buoyancy: 0.75, heatTau: 1.1, heatFloor: 0.03,   // [lead] tire smoke is heavy and cools fast: it rolls out low along the road and only lifts a little
      turbulence: 0.5,          // m/s ambient eddies
      wakeTurbulence: 1.0,      // scale of the extra churn fresh smoke gets from the car's wake
      wakeSize: 1.9,            // m the wake can add to a fresh puff (reached at ~40 m/s)
      wake: 1.0,                // strength / length of the car's wake flow (needs setBody each frame; 0 = no wake, body still blocks)
      shadow: 1.7,              // plume self-shadow strength (per unit of opacity: thinner smoke keeps its lit / shaded form)
      groundShadow: 0.85,       // darkness of the plume's shadow on the road (0 = off)
      brightness: 1.0,          // overall gain on the lit smoke (exposure trim)
      veil: 0.06,               // most the near-camera veil may hide
      cameraClear: 11.0,         // m: smoke nearer the lens than this thins out (to 15 %), so a chase camera keeps the car in view (0 = no veil: smoke around the lens just fades)
      erosion: 0.58,            // how far the shared noise eats into each puff (wispier ↔ fuller)
      scatter: 3.0,             // forward-scatter rim when looking toward the sun
      fillBudget: opts.fillBudget ?? (low ? 9 : mid ? 14 : 20),   // max overdraw (screens) before near, huge puffs are thinned
    };
    this.env = {
      sunDir: new THREE.Vector3(0.4, 0.6, 0.3).normalize(), sunColor: new THREE.Color(3, 2.8, 2.5), ambient: new THREE.Color(0.7, 0.85, 1.1),
      ground: null, wind: new THREE.Vector3(0.6, 0, 0.2), groundY: null, night: 0, ambientGain: 1.2,
    };
    this.time = 0; this.frame = 0; this.live = 0; this.drawn = 0; this.overdraw = 0; this.stolen = 0;
    this._rs = 0x2545f491; this._head = 0; this._carry = 0; this._emitted = 0; this._rateEMA = 0; this._lifeScale = 1; this._keep = 1;
    let s = 0x1234567;
    this._rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

    const f = () => new Float32Array(N);
    this.px = f(); this.py = f(); this.pz = f(); this.vx = f(); this.vy = f(); this.vz = f();
    this.dx = f(); this.dy = f(); this.dz = f();           // displacement since birth (noise anchor)
    this.age = f(); this.life = f(); this.s0 = f(); this.s1 = f(); this.size = f(); this.alpha = f(); this.a0 = f();
    this.rot = f(); this.rotV = f(); this.heat = f(); this.turb = f(); this.seed = f(); this.gy = f(); this.shadeHi = f(); this.shadeLo = f();
    this.tr = f(); this.tg = f(); this.tb = f();
    this.jx = f(); this.jy = f(); this.jz = f();           // stochastic (turbulent diffusion) velocity
    this.shT = f();                                         // sun transmittance in front of the puff (for its ground shadow)
    this.sw = f(); this.fin = f();                          // wake size (reached within a car length), fade-in time
    this._depth = f(); this._cov = f(); this._near = f();
    this._idx = new Uint32Array(N); this._order = new Uint32Array(N);
    this._free = new Uint32Array(N); this._freeN = N;      // stack of dead slots
    for (let i = 0; i < N; i++) this._free[i] = N - 1 - i;
    this._counts = new Uint32Array(Math.max(SORT_BUCKETS, SUN_BUCKETS) + 1);
    this._hash = SHADE_MASK.map((m) => new Float32Array(m + 1)); this._axis = new THREE.Vector3(0, 1, 0);

    // geometry
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = this.geometry = new THREE.InstancedBufferGeometry();
    geo.setIndex(base.index); geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
    this._buf = new Float32Array(N * STRIDE);
    const ib = this._ib = streamBuffer(new THREE.InstancedInterleavedBuffer(this._buf, STRIDE, 1));
    geo.setAttribute('aPos', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    geo.setAttribute('aMisc', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    geo.setAttribute('aCol', new THREE.InterleavedBufferAttribute(ib, 4, 8));
    geo.setAttribute('aExt', new THREE.InterleavedBufferAttribute(ib, 4, 12));
    geo.setAttribute('aSh', new THREE.InterleavedBufferAttribute(ib, 4, 16));
    geo.instanceCount = 0;

    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uAtlas: { value: null }, uVol: { value: null },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uAmbCol: { value: new THREE.Color() }, uGroundCol: { value: new THREE.Color() },
      uAlbedo: { value: new THREE.Color(0.8, 0.8, 0.8) },
      uLampPos: { value: Array.from({ length: CAR_LAMPS }, () => new THREE.Vector4()) },
      uLampCol: { value: Array.from({ length: CAR_LAMPS }, () => new THREE.Color(0, 0, 0)) },
      uSLampPos: { value: Array.from({ length: SCENE_LAMPS }, () => new THREE.Vector4()) },
      uSLampCol: { value: Array.from({ length: SCENE_LAMPS }, () => new THREE.Color(0, 0, 0)) }, uSLampN: { value: 0 },
      uTime: { value: 0 }, uLampOn: { value: 0 }, uWrap: { value: 0.55 }, uScatter: { value: 3.0 }, uErode: { value: 0.50 }, uNoiseScale: { value: 0.125 }, uShadeMin: { value: 0.07 }, uSunMin: { value: 0.30 }, uYoung: { value: 0.55 }, uGain: { value: 1.0 }, uBillow: { value: 5.0 }, uSunStep: { value: 0.06 }, uSunDirW: { value: new THREE.Vector3(0, 1, 0) }, uShadeAxis: { value: null },
    }]);
    this.uniforms.uVol.value = getVolumeNoise();
    this.uniforms.uShadeAxis.value = this._axis;
    Object.assign(this.uniforms, ATMOS.uniforms);            // shared fog + baked terrain shadow (src/run/atmos.js)
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, defines: low ? { SMOKE_LOW: 1 } : {},
      transparent: true, depthWrite: false, depthTest: true, fog: false, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const U0 = this.uniforms;
    this.veilUniforms = { uSunCol: U0.uSunCol, uAmbCol: U0.uAmbCol, uAlbedo: U0.uAlbedo, uGain: U0.uGain, uShadeMin: U0.uShadeMin, uSunMin: U0.uSunMin, uTime: U0.uTime,
      uVeil: { value: new THREE.Vector4(0, 1, 0, 0) }, uVeilLamp: { value: new THREE.Color(0, 0, 0) }, ...ATMOS.uniforms };
    this.veilMaterial = new THREE.ShaderMaterial({
      vertexShader: VEIL_VERT, fragmentShader: VEIL_FRAG, uniforms: this.veilUniforms, transparent: true, depthWrite: false, depthTest: false, fog: false, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.veilMesh = new THREE.Mesh(base, this.veilMaterial);
    this.veilMesh.name = 'TireSmokeVeil'; this.veilMesh.userData.fxMainOnly = true; this.veilMesh.frustumCulled = false; this.veilMesh.renderOrder = 21; this.veilMesh.matrixAutoUpdate = false; this.veilMesh.visible = false;
    this._veil = 0; this._veilShade = 1; this.stage = null; this._sLamps = [];
    /** global modifiers for emit() calls that pass no options (the tire-temperature model drives these) */
    this.emitGain = 1; this.emitTint = null;
    const mesh = this.mesh = new THREE.Mesh(geo, this.material);
    mesh.name = 'TireSmoke'; mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.onBeforeRender = (renderer) => { if (!this.uniforms.uAtlas.value) this.uniforms.uAtlas.value = bakeAtlas(renderer); };
    if (opts.renderer) this.prewarm(opts.renderer);
    scene.add(mesh, this.veilMesh);

    // ground shadow
    const sgeo = this.shadowGeometry = new THREE.InstancedBufferGeometry();
    sgeo.setIndex(base.index); sgeo.setAttribute('position', base.attributes.position);
    this._sbuf = new Float32Array(N * 5);
    const sib = this._sib = streamBuffer(new THREE.InstancedInterleavedBuffer(this._sbuf, 5, 1));
    sgeo.setAttribute('aP', new THREE.InterleavedBufferAttribute(sib, 4, 0));
    sgeo.setAttribute('aS', new THREE.InterleavedBufferAttribute(sib, 1, 4));
    sgeo.instanceCount = 0;
    this.shadowUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uAxis: { value: new THREE.Vector3(1, 0, 1) } }]);
    Object.assign(this.shadowUniforms, ATMOS.uniforms);
    this.shadowMaterial = new THREE.ShaderMaterial({
      vertexShader: SH_VERT, fragmentShader: SH_FRAG, uniforms: this.shadowUniforms, fog: true, toneMapped: false,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    const sm = this.shadowMesh = new THREE.Mesh(sgeo, this.shadowMaterial);
    sm.name = 'TireSmokeShadow'; sm.frustumCulled = false; sm.renderOrder = -6; sm.matrixAutoUpdate = false;
    scene.add(sm);
    this._applyEnv();
  }

  /** Optional: bake the puff atlas now (e.g. behind the loading screen) instead of on the first rendered frame. */
  prewarm(renderer) { this.uniforms.uAtlas.value = bakeAtlas(renderer); }

  /**
   * sunDir points TOWARD the sun. sunColor / ambient are the scene's DirectionalLight / sky HemisphereLight colours
   * multiplied by their intensities (the 1/π of three's Lambert is applied here, so smoke matches lit surfaces).
   * wind: Vector3 m/s. groundY(x, z) → y (sampled once per puff every 8 frames). night 0..1 caps sun/ambient at
   * moonlight levels and switches the road shadow off; lamps set with setLight() are never dimmed.
   * Extra: `ground` (colour bounced onto undersides; defaults to a dark asphalt estimate).
   */
  setEnvironment(e = {}) {
    const env = this.env;
    if (e.sunDir) env.sunDir.copy(e.sunDir).normalize();
    if (e.sunColor) env.sunColor.copy(e.sunColor);
    if (e.ambient) env.ambient.copy(e.ambient);
    if (e.ground !== undefined) env.ground = e.ground ? (env.ground || new THREE.Color()).copy(e.ground) : null;
    if (e.wind) env.wind.copy(e.wind);
    if (e.groundY !== undefined) env.groundY = typeof e.groundY === 'function' ? e.groundY : null;
    if (e.night !== undefined) env.night = Math.min(1, Math.max(0, e.night));
    this._applyEnv();
  }

  _applyEnv() {
    const env = this.env, u = this.uniforms, k = 1 / Math.PI, n = env.night;
    const sun = u.uSunCol.value, amb = u.uAmbCol.value, gnd = u.uGroundCol.value;
    u.uSunDir.value.copy(env.sunDir); u.uSunDirW.value.copy(env.sunDir);
    sun.copy(env.sunColor).multiplyScalar(k); amb.copy(env.ambient).multiplyScalar(k);
    // night: whatever was passed is capped at moonlight levels. Daylight colours get dimmed, colours that are
    // already night-time ones pass through untouched (so `night` can simply mirror the map's flag).
    let l = 0.2126 * sun.r + 0.7152 * sun.g + 0.0722 * sun.b;
    const sunK = 1 - n * (1 - Math.min(1, 0.10 / (l + 1e-6)));
    sun.multiplyScalar(sunK); l *= sunK;
    // camera white balance: under a warm low sun the smoke should still read white, not tan
    let d = 0.45; sun.r += (l - sun.r) * d; sun.g += (l - sun.g) * d; sun.b += (l - sun.b) * d;
    l = 0.2126 * amb.r + 0.7152 * amb.g + 0.0722 * amb.b;
    const ambK = 1 - n * (1 - Math.min(1, 0.035 / (l + 1e-6)));
    amb.multiplyScalar(ambK); l *= ambK;
    // the scene's surfaces also get image-based light on top of the hemisphere: fill in for it, nearly neutral
    d = 0.35; amb.r += (l - amb.r) * d; amb.g += (l - amb.g) * d; amb.b += (l - amb.b) * d; amb.multiplyScalar(env.ambientGain ?? 1.2);
    if (env.ground) gnd.copy(env.ground).multiplyScalar(k * ambK);
    else {
      // light bounced off dark asphalt: ~12 % of what reaches the ground
      const up = Math.max(0.05, env.sunDir.y) * sunK * k * 0.12, a = ambK * k * 0.12;
      gnd.setRGB(env.sunColor.r * up + env.ambient.r * a, env.sunColor.g * up + env.ambient.g * a, env.sunColor.b * up + env.ambient.b * a);
    }
  }

  /** Lamp i (0..5) at world `pos`; `color` is colour × intensity (≈ candela-ish, try 2–8); range 0 switches it off. */
  setLight(i, pos, color, range = 0) {
    if (i < 0 || i >= CAR_LAMPS) return;
    const p = this.uniforms.uLampPos.value[i], c = this.uniforms.uLampCol.value[i];
    if (pos) p.set(pos.x, pos.y, pos.z, range > 0 ? range : 0); else p.w = 0;
    if (color) c.copy(color);
    const L = this.uniforms.uLampPos.value; let on = 0;
    for (let k = 0; k < CAR_LAMPS; k++) if (L[k].w > 0) on = 1;
    this.uniforms.uLampOn.value = on;
  }

  /**
   * The map's own lamps (floodlights, street lamps): up to 8 × { position: Vector3, color: Color, intensity (cd, as a
   * three PointLight), distance (m, 0 = unbounded) }. Evaluated per vertex, so meant for lamps metres away.
   */
  setSceneLamps(list) {
    const U = this.uniforms, n = Math.min(SCENE_LAMPS, list ? list.length : 0);
    this._sLamps = list ? list.slice(0, n) : [];
    for (let i = 0; i < n; i++) {
      const l = list[i], r = l.distance > 0 ? l.distance : 400, k = (l.intensity ?? 1) * 0.7 / Math.PI;
      U.uSLampPos.value[i].set(l.position.x, l.position.y, l.position.z, 1 / (r * r));
      U.uSLampCol.value[i].copy(l.color).multiplyScalar(k);
    }
    U.uSLampN.value = n;
  }

  /**
   * The car, as an obstacle and as a mover of air. Call every frame (or with null to remove it):
   * { x, y, z (ground point under the middle of the body), h (heading: forward = (sin h, cos h)), vx, vz (m/s),
   *   length, width, height (roof above ground), clearance, c0 (body centre ahead of the origin, m) }
   * Smoke cannot enter the body box (it is squeezed out through the nearest face and dragged along while it
   * touches), the air ahead and beside the car is displaced around it, and a wake behind it carries smoke along
   * and rolls it up; all of it scales with the car's speed, so at a standstill only the blocking remains.
   */
  setBody(b) {
    if (!b) { if (this.body) this.body.on = false; return; }
    const B = this.body || (this.body = { on: true, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, length: 4.5, width: 1.8, height: 1.35, clearance: 0.22, c0: 0 });
    B.on = true; B.x = b.x; B.y = b.y; B.z = b.z; B.h = b.h; B.vx = b.vx; B.vz = b.vz;
    if (b.length) B.length = b.length; if (b.width) B.width = b.width; if (b.height) B.height = b.height; if (b.clearance !== undefined) B.clearance = b.clearance; if (b.c0 !== undefined) B.c0 = b.c0;
  }

  /** [smoke2] the other cars on the map (lobby players with contact on): [{ x, y, z, h, vx, vz, length, width, height, clearance, c0 }] or null */
  setOthers(list) { this.others = list && list.length ? list : null; }

  /** Draw on an FxStage (reduced resolution, soft against the scene depth) instead of in the main scene. */
  setStage(stage) {
    if (this.stage === stage) return;
    (this.mesh.parent || this.scene).remove(this.mesh, this.veilMesh);
    this.stage = stage || null;
    if (stage) {
      stage.add(this.mesh, this.veilMesh); stage.adopt(this.material); stage.adopt(this.veilMaterial);
      // the road shadow too: drawn first, as black premultiplied layers
      this.scene.remove(this.shadowMesh); stage.add(this.shadowMesh); stage.adopt(this.shadowMaterial); this.shadowMesh.renderOrder = 1;
      const m = this.shadowMaterial; m.polygonOffset = false; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    }
    else { this.scene.add(this.mesh, this.veilMesh); for (const m of [this.material, this.veilMaterial]) { delete m.defines.FX_STAGE; m.needsUpdate = true; } this.material.depthTest = true; }
  }

  /**
   * Emit from one slipping tyre for one physics step.
   * @param pos world contact point  @param vel world velocity of that contact point (smoke inherits params.inherit of it;
   * subtract the tyre-surface velocity if you want wheelspin to throw smoke backwards)  @param amount 0..1
   * @param opts { tint?: THREE.Color, dt?: seconds this call covers (default this.stepDt), opacity?, size?, life?: multipliers }
   */
  emit(pos, vel, amount, opts) {
    if (!(amount > 0.01)) return;
    if (amount > 1) amount = 1;
    const P = this.params, rnd = this._rnd, N = this.max;
    const dt = (opts && opts.dt) || this.stepDt;
    const tint = (opts && opts.tint) || this.emitTint;
    const vx = vel ? vel.x : 0, vy = vel ? vel.y : 0, vz = vel ? vel.z : 0;
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
    // a light emitter that moves fast would leave a dotted line of puffs: keep at least minPerMeter of them along the
    // path and make each one proportionally thinner instead
    let want = Math.pow(amount, 0.75) * P.rate * dt, thinK = 1;
    const floorN = speed * dt * P.minPerMeter;
    if (want < floorN) { thinK = want / floorN; want = floorN; }
    let n = want + this._carry;
    const count = n | 0; this._carry = n - count;
    if (count === 0) return;
    const env = this.env, gfn = env.groundY;
    const g = gfn ? gfn(pos.x, pos.z) : 0;
    const oSize = (opts && opts.size) || 1;
    const lifeK = this._lifeScale * (0.6 + 0.4 * amount) * ((opts && opts.life) || 1);
    const aBase = P.opacity * (0.5 + 0.5 * amount) * (1 + 0.8 * Math.min(1, speed / 40)) * ((opts && opts.opacity) || 1) * this.emitGain * thinK;
    const still = 1 / (1 + speed * 0.22);                // 1 at a standstill → 0 at speed
    const eject = P.spread * (1 + 1.3 * still) + 0.07 * speed;
    const wake = P.wakeTurbulence * Math.min(5, 0.9 + 0.8 * still * amount + 0.09 * speed);
    const hot = 1 + 1.7 * still;                          // a standing burnout piles up heat: the plume towers
    const fadeIn = 0.14 / (1 + speed * 0.12);
    for (let j = 0; j < count; j++) {
      let i;
      if (this._freeN > 0) { i = this._free[--this._freeN]; this.live++; }
      else { i = this._head; this._head = (i + 1) % N; this.stolen++; }      // pool exhausted: recycle a live puff (rare, see _lifeScale)
      const u = rnd();                                   // where inside the step this puff was born
      const back = u * dt;
      const th = rnd() * TAU, rr = Math.sqrt(rnd());
      const ex = Math.cos(th) * rr, ez = Math.sin(th) * rr;
      const ivx = vx * P.inherit + ex * eject, ivz = vz * P.inherit + ez * eject;
      const ivy = vy * P.inherit + 0.6 + rnd() * 1.9 + 0.03 * speed;
      const s0 = P.sizeStart * (0.7 + 0.9 * rnd() * rnd()) * oSize;
      const x = pos.x - vx * back + ex * 0.10 + ivx * back, z = pos.z - vz * back + ez * 0.10 + ivz * back;
      this.px[i] = x; this.pz[i] = z; this.py[i] = Math.max(pos.y, g) + s0 * 0.30 + rnd() * 0.06 + ivy * back;
      this.vx[i] = ivx; this.vy[i] = ivy; this.vz[i] = ivz;
      this.dx[i] = 0; this.dy[i] = 0; this.dz[i] = 0;
      this.age[i] = back;
      const lr = rnd();
      this.life[i] = (P.lifeMin + (P.lifeMax - P.lifeMin) * lr * Math.sqrt(lr)) * lifeK;
      this.s0[i] = s0; this.size[i] = s0;
      // the car's wake stirs the smoke across its own cross-section almost at once: faster car, fatter fresh plume
      const sw = s0 + Math.min(P.wakeSize, speed * 0.045) * (0.75 + 0.5 * rnd());
      this.sw[i] = sw; this.fin[i] = fadeIn;
      this.s1[i] = Math.max(sw * 1.8, (P.sizeEndMin + (P.sizeEndMax - P.sizeEndMin) * rnd()) * (0.75 + 0.25 * amount) * oSize);
      this.a0[i] = Math.min(P.maxAlpha, aBase * (0.8 + 0.4 * rnd())); this.alpha[i] = 0;
      this.rot[i] = rnd() * TAU; this.rotV[i] = (rnd() - 0.5) * 2.4;
      this.heat[i] = hot * (0.9 + 0.2 * rnd()); this.turb[i] = wake * (0.9 + 0.2 * rnd());
      this.jx[i] = 0; this.jy[i] = 0; this.jz[i] = 0;
      this.seed[i] = rnd(); this.gy[i] = g; this.shadeHi[i] = -1; this.shadeLo[i] = -1;
      if (tint) { this.tr[i] = tint.r; this.tg[i] = tint.g; this.tb[i] = tint.b; } else { this.tr[i] = this.tg[i] = this.tb[i] = 1; }
    }
    this._emitted += count;
  }

  clear() {
    this.life.fill(0); this.alpha.fill(0); this.live = 0; this.drawn = 0; this._carry = 0; this._emitted = 0; this._rateEMA = 0; this._lifeScale = 1; this._head = 0;
    this._freeN = this.max; for (let i = 0; i < this.max; i++) this._free[i] = this.max - 1 - i;
    this.geometry.instanceCount = 0; this.shadowGeometry.instanceCount = 0; this._veil = 0; this.veilMesh.visible = false;
  }

  /** Step the simulation (dt may be 0 to only re-sort for a new camera) and refresh the draw buffer. */
  update(dt, camera) {
    if (dt > 0) {
      if (dt > 0.05) dt = 0.05;
      this._simulate(dt);
      // keep the pool from wrapping onto live smoke: shorten new lifetimes when more is asked than the pool holds
      const P0 = this.params, rate = this._emitted / dt; this._emitted = 0;
      // rises at once, falls slowly
      if (rate > this._rateEMA) this._rateEMA = rate; else this._rateEMA += (rate - this._rateEMA) * Math.min(1, dt * 1.5);
      const meanLife = P0.lifeMin + (P0.lifeMax - P0.lifeMin) * 0.4;
      const want = this._rateEMA * meanLife;
      this._lifeScale = want > this.max * 0.88 ? Math.max(0.3, this.max * 0.88 / want) : 1;
      if (this.quality === 'high' || (this.frame & 1) === 0) { this._sunShade(); this._groundShadow(); }
      this.frame++;
      this.uniforms.uTime.value = this.time;
    }
    const U = this.uniforms, P = this.params;
    U.uGain.value = P.brightness; U.uErode.value = P.erosion; U.uScatter.value = P.scatter;
    if (camera) this._fill(camera);
  }

  _simulate(dt) {
    const N = this.max, P = this.params, env = this.env;
    const px = this.px, py = this.py, pz = this.pz, vx = this.vx, vy = this.vy, vz = this.vz, dx = this.dx, dy = this.dy, dz = this.dz;
    const age = this.age, life = this.life, s0 = this.s0, s1 = this.s1, size = this.size, alpha = this.alpha, a0 = this.a0, swA = this.sw, fin = this.fin;
    const rot = this.rot, rotV = this.rotV, heat = this.heat, turb = this.turb, gy = this.gy, jx = this.jx, jy = this.jy, jz = this.jz;
    const t = (this.time += dt);
    // Ornstein–Uhlenbeck diffusion velocity: correlation time 0.45 s
    const jK = Math.exp(-dt / 0.45), jS = Math.sqrt(1 - jK * jK) * 1.732 / 2147483648;
    let rs = this._rs | 0;
    const wx = env.wind.x, wy = env.wind.y, wz = env.wind.z;
    const gfn = env.groundY, stagger = this.frame & 7;
    const K1 = TAU / 7.5, K2 = TAU / 2.6;
    const ox = wx * t, oz = wz * t;
    const p1 = t * 0.33, p2 = t * 0.27, p3 = t * 0.21, q1 = t * 0.9, q2 = t * 0.7, q3 = t * 1.1;
    const amb = P.turbulence, dLin = P.dragLin * dt, dQuad = P.dragQuad * dt, buoy = P.buoyancy * dt;
    const heatK = Math.exp(-dt / P.heatTau), heatFloor = P.heatFloor, turbK = Math.exp(-dt / 0.8), rotK = Math.exp(-dt / 2.2);
    const thin = P.thinning;
    const free = this._free; let freeN = this._freeN;
    // the car as an obstacle and a source of flow (setBody)
    // [smoke2] every car is an obstacle and a mover of air: this one (setBody) and the others on the map (setOthers)
    const QS = this._QS || (this._QS = []); let nB = 0;
    const prepB = (B) => {
      let bX = 0, bY = 0, bZ = 0, bSh = 0, bCh = 1, bVx = 0, bVz = 0, bU = 0, bDx = 0, bDz = 0, bR = 1, bR3 = 1, bW = 1, bLen = 5, bHL = 2, bHW = 0.9, bClr = 0.2, bTop = 1.3, bC0 = 0, bRange2 = 0, bWake = 0, bIA = 1, bIB = 1, bIC = 1, bMidY = 0.7;
      {
        bX = B.x; bY = B.y; bZ = B.z; bSh = Math.sin(B.h); bCh = Math.cos(B.h); bVx = B.vx; bVz = B.vz; bU = Math.hypot(bVx, bVz);
        bHL = B.length * 0.5; bHW = B.width * 0.5; bClr = B.clearance; bTop = B.height; bC0 = B.c0 || 0;
        bIA = 1 / (bHL * 0.96); bIB = 1 / (bHW * 0.98); bIC = 1 / (0.56 * (bTop - bClr)); bMidY = bClr + 0.5 * (bTop - bClr);
        if (bU > 0.5) {
          bDx = -bVx / bU; bDz = -bVz / bU;                       // downstream
          // what the air sees: the car's side when it is sliding, its nose when it is not
          const cb = Math.abs(bDx * bSh + bDz * bCh), across = bHW * 2 * cb + bHL * 2 * Math.sqrt(Math.max(0, 1 - cb * cb));
          bR = 0.55 * Math.sqrt(across * (bTop - bClr * 0.5)); bR3 = bR * bR * bR; bW = 0.55 * across + 0.25;
          bLen = (B.length * 1.1 + 0.22 * bU) * P.wake; bWake = Math.min(0.85, 0.5 + 0.012 * bU) * Math.min(1, P.wake);
        }
        const rg = 4 + bHL + bLen * 3; bRange2 = rg * rg;
      }
      const Q = QS[nB] || (QS[nB] = {}); nB++; Object.assign(Q, { bX, bY, bZ, bSh, bCh, bVx, bVz, bU, bDx, bDz, bR, bR3, bW, bLen, bHL, bHW, bClr, bTop, bC0, bRange2, bWake, bIA, bIB, bIC, bMidY });
    };
    if (this.body && this.body.on) prepB(this.body);
    if (this.others) for (const o of this.others) if (o && o.on !== false) prepB(o);
    let live = 0;
    for (let i = 0; i < N; i++) {
      const L = life[i];
      if (L <= 0) continue;
      const a = age[i] + dt;
      if (a >= L) { life[i] = 0; alpha[i] = 0; free[freeN++] = i; continue; }
      age[i] = a; live++;
      let x = px[i], y = py[i], z = pz[i];
      if (gfn && ((i & 7) === stagger)) gy[i] = gfn(x, z);
      const g = gy[i];
      // --- air velocity here: wind + two octaves of an ABC (divergence-free) vortex field riding on the wind
      const e = turb[i];
      const A1 = amb + 0.30 * e, A2 = 0.35 * amb + 0.55 * e;
      const X1 = (x - ox) * K1 + p1, Y1 = y * K1 + p2, Z1 = (z - oz) * K1 + p3;
      const sx1 = SIN[(X1 * LUT_S) & LUT_M], cx1 = SIN[(X1 * LUT_S + LUT_Q) & LUT_M];
      const sy1 = SIN[(Y1 * LUT_S) & LUT_M], cy1 = SIN[(Y1 * LUT_S + LUT_Q) & LUT_M];
      const sz1 = SIN[(Z1 * LUT_S) & LUT_M], cz1 = SIN[(Z1 * LUT_S + LUT_Q) & LUT_M];
      const X2 = (y + 0.6 * x - 0.6 * ox) * K2 - q1, Y2 = (z - oz - 0.5 * y) * K2 + q2, Z2 = (x - ox + 0.4 * z - 0.4 * oz) * K2 + q3;
      const sx2 = SIN[(X2 * LUT_S) & LUT_M], cx2 = SIN[(X2 * LUT_S + LUT_Q) & LUT_M];
      const sy2 = SIN[(Y2 * LUT_S) & LUT_M], cy2 = SIN[(Y2 * LUT_S + LUT_Q) & LUT_M];
      const sz2 = SIN[(Z2 * LUT_S) & LUT_M], cz2 = SIN[(Z2 * LUT_S + LUT_Q) & LUT_M];
      let ux = wx + A1 * (sz1 + 0.6 * cy1) + A2 * (0.8 * sy2 + 0.7 * cx2);
      let uy = A1 * (0.8 * sx1 + cz1) * 0.7 + A2 * (sz2 + 0.6 * cy2);
      let uz = wz + A1 * (0.6 * sy1 + 0.8 * cx1) + A2 * (0.7 * sx2 + cz2);
      const h = y - g;
      uy = wy + uy * (h < 1.2 ? 0.2 + h * 0.667 : 1);          // no flow through the ground
      // --- the car: air is pushed aside by the body, dragged along in its wake, and cannot pass through it
      let pushX = 0, pushY = 0, pushZ = 0, grab = 0, eWake = 0;
      let gVx = 0, gVz = 0;
      for (let bi = 0; bi < nB; bi++) {
        const { bX, bY, bZ, bSh, bCh, bVx, bVz, bU, bDx, bDz, bR, bR3, bW, bLen, bHL, bHW, bClr, bTop, bC0, bRange2, bWake, bIA, bIB, bIC, bMidY } = QS[bi];
        const ox = x - bX, oz = z - bZ, r2h = ox * ox + oz * oz;
        if (r2h < bRange2) {
          const oy = y - bY;
          if (bU > 0.5) {
            // potential flow around a moving body (doublet): ahead it shoves air forward and out, alongside the air
            // slips backward, right behind it follows the car
            const cy = oy - 0.55, rr = Math.sqrt(r2h + cy * cy), rc = rr < bR ? bR : rr, k = bR3 / (2 * rc * rc * rc), ir = 1 / (rr + 1e-4);
            const ur = (bVx * ox + bVz * oz) * ir;
            ux += k * (3 * ur * ox * ir - bVx); uy += k * 3 * ur * cy * ir * (h < 1 ? h : 1); uz += k * (3 * ur * oz * ir - bVz);
            // wake: a tongue of air behind the car travels with it, widening and dying off downstream; a pair of
            // trailing vortices rolls smoke in along the ground, up the middle and out over the top
            const sdn = ox * bDx + oz * bDz;
            if (sdn > -0.5) {
              const lat = oz * bDx - ox * bDz, w = bW + 0.24 * sdn, hgt = 1.25 + 0.13 * sdn, q = lat / w, gl = Math.exp(-q * q);
              const f = bWake * Math.exp(-(sdn > 0 ? sdn : 0) / bLen) * gl * (oy < hgt ? 1 : Math.exp(-(oy - hgt) * 1.6)) * (sdn < 0 ? 1 + sdn * 2 : 1);
              if (f > 0.004) {
                ux += bVx * f; uz += bVz * f;
                const ph = oy < hgt ? oy / hgt : 1, sw = bU * f * 0.42, lv = -q * Math.cos(ph * 3.14159) * sw;
                ux += -bDz * lv; uz += bDx * lv; uy += (1 - 2 * q * q) * Math.sin(ph * 3.14159) * sw * 0.55;
                const ew = 0.16 * bU * f; if (ew > eWake) eWake = ew;
              }
            }
          }
          // the body: a rounded volume in the car's frame that small, fresh puffs are eased out of (sideways or up,
          // never down, never snapped). Big, old puffs are left alone: the scene's depth already hides whatever is
          // inside the bodywork, and a hard keep-out box showed as a car-shaped hole with a rim on the ground when
          // the car sat in, or crept through, its own cloud.
          const szB = size[i], kS = szB < 0.5 ? 1 : szB > 1.3 ? 0 : (1.3 - szB) * 1.25;
          if (kS > 0 && oy > bClr) {
            const lf = ox * bSh + oz * bCh - bC0, lr = oz * bSh - ox * bCh;
            const ef = lf * bIA, er = lr * bIB, ey = (oy - bMidY) * bIC, e2 = ef * ef + er * er + ey * ey;
            if (e2 < 1) {
              let gf = ef * bIA, gr = er * bIB, gy = ey * bIC; if (gy < 0) gy = 0;
              const gl = Math.sqrt(gf * gf + gr * gr + gy * gy);
              if (gl > 1e-4) {
                const pen = (1 - Math.sqrt(e2)) * bHW, mv = (pen < 2.5 * dt ? pen : 2.5 * dt) * kS / gl;
                pushX += (gf * bSh - gr * bCh) * mv; pushY += gy * mv; pushZ += (gf * bCh + gr * bSh) * mv; if (kS > grab) { grab = kS; gVx = bVx; gVz = bVz; }
              }
            }
          }
        }
      }
      // --- drag toward the air (implicit, quadratic + linear)
      let rx = vx[i] - ux, ry = vy[i] - uy, rz = vz[i] - uz;
      const sp = Math.sqrt(rx * rx + ry * ry + rz * rz);
      const f = 1 / (1 + dLin + dQuad * sp);
      const ht = heat[i];
      const nvx0 = ux + rx * f, nvy0 = uy + ry * f + buoy * ht, nvz0 = uz + rz * f;
      let nvx = nvx0, nvy = nvy0, nvz = nvz0;
      if (grab > 0) { const gk = (dt * 4 > 1 ? 1 : dt * 4) * grab; nvx += (gVx - nvx) * gk; nvz += (gVz - nvz) * gk; x += pushX; y += pushY; z += pushZ; }
      vx[i] = nvx; vy[i] = nvy; vz[i] = nvz;
      heat[i] = heatFloor + (ht - heatFloor) * heatK;
      turb[i] = (e > eWake ? e : eWake) * turbK;
      // turbulent diffusion: every puff also random-walks a little, or a steady emitter would draw streaklines
      const jA = (0.45 * amb + 0.42 * e) * jS;
      rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; const j1 = jx[i] * jK + rs * jA;
      rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; const j2 = jy[i] * jK + rs * jA * 0.7;
      rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; const j3 = jz[i] * jK + rs * jA;
      jx[i] = j1; jy[i] = j2; jz[i] = j3;
      x += (nvx + j1) * dt; y += (nvy + j2) * dt; z += (nvz + j3) * dt;
      // --- growth and thinning
      const k = a / L;
      const q = a * 11, sw = swA[i];
      const sz = s0[i] + (sw - s0[i]) * (1 - 1 / (1 + q + 0.5 * q * q)) + (s1[i] - sw) * Math.sqrt(k) * (0.7 + 0.3 * k);
      size[i] = sz;
      // --- ground: puffs sit on it and spread, never sink through
      const floor = g + sz * 0.30;
      if (y < floor) { y += (floor - y) * Math.min(1, dt * 12); if (y < g + sz * 0.18) y = g + sz * 0.18; if (vy[i] < 0) vy[i] *= 0.5; }
      if (!(x === x && y === y && z === z)) { life[i] = 0; alpha[i] = 0; free[freeN++] = i; live--; continue; }   // never keep a NaN alive
      px[i] = x; py[i] = y; pz[i] = z;
      dx[i] += (nvx - wx) * dt; dy[i] += nvy * dt; dz[i] += (nvz - wz) * dt;
      rot[i] += rotV[i] * dt; rotV[i] *= rotK;
      let al = sz > sw ? a0[i] * Math.pow(sw / sz, thin) : a0[i];
      const fi = fin[i];
      if (a < fi) { const q = a / fi; al *= q * q * (3 - 2 * q); }
      if (k > 0.55) { const q = (1 - k) / 0.45; al *= q * q * (3 - 2 * q); }
      alpha[i] = al;
    }
    this.live = live; this._rs = rs; this._freeN = freeN;
  }

  /** Sun transmittance per particle: march the particles from the sun outward through a hashed opacity grid. */
  _sunShade() {
    const N = this.max, L = this.env.sunDir, strength = this.params.shadow;
    const px = this.px, py = this.py, pz = this.pz, life = this.life, size = this.size, alpha = this.alpha;
    const idx = this._idx, order = this._order, depth = this._depth, counts = this._counts;
    // basis perpendicular to the sun
    let ax = 0, ay = 1, az = 0; if (Math.abs(L.y) > 0.9) { ax = 1; ay = 0; }
    let ux = ay * L.z - az * L.y, uy = az * L.x - ax * L.z, uz = ax * L.y - ay * L.x;
    const ul = 1 / Math.hypot(ux, uy, uz); ux *= ul; uy *= ul; uz *= ul;
    const wx = L.y * uz - L.z * uy, wy = L.z * ux - L.x * uz, wz = L.x * uy - L.y * ux;
    let n = 0, dmin = Infinity, dmax = -Infinity;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      const d = px[i] * L.x + py[i] * L.y + pz[i] * L.z;
      depth[n] = d; idx[n++] = i; if (d < dmin) dmin = d; if (d > dmax) dmax = d;
    }
    if (n === 0) return;
    const B = SUN_BUCKETS, sc = (B - 1) / Math.max(1e-3, dmax - dmin);
    counts.fill(0, 0, B + 1);
    for (let j = 0; j < n; j++) counts[(((dmax - depth[j]) * sc) | 0) + 1]++;
    for (let b = 0; b < B; b++) counts[b + 1] += counts[b];
    for (let j = 0; j < n; j++) order[counts[((dmax - depth[j]) * sc) | 0]++] = idx[j];
    const H = this._hash, inv = SHADE_INV, mask = SHADE_MASK;
    H[0].fill(0); H[1].fill(0); H[2].fill(0);
    const H0 = H[0], H1 = H[1], H2 = H[2];
    const shadeHi = this.shadeHi, shadeLo = this.shadeLo, shT = this.shT;
    const blend = this.quality === 'high' ? 0.3 : 0.5;
    this._axis.set(wx, wy, wz);
    for (let j = 0; j < n; j++) {
      const i = order[j];
      const x = px[i], y = py[i], z = pz[i], sz = size[i];
      const u = x * ux + y * uy + z * uz, v = x * wx + y * wy + z * wz;
      // optical depth toward the sun at the upper and the lower part of the puff (so a puff on top of the plume
      // is lit on top and shaded underneath, and the lit skin of the plume is resolved finer than one puff)
      const off = sz * 0.36;
      let tauHi = 0, tauLo = 0;
      for (let l = 0; l < 3; l++) {
        const T = l === 0 ? H0 : l === 1 ? H1 : H2, m = mask[l], k = inv[l];
        const a = u * k, ia = Math.floor(a), fa = a - ia;
        const ha = Math.imul(ia, 73856093), ha1 = Math.imul(ia + 1, 73856093);
        let b = (v + off) * k, ib = Math.floor(b), fb = b - ib, hb = Math.imul(ib, 19349663), hb1 = Math.imul(ib + 1, 19349663);
        tauHi += (T[(ha ^ hb) & m] * (1 - fa) + T[(ha1 ^ hb) & m] * fa) * (1 - fb) + (T[(ha ^ hb1) & m] * (1 - fa) + T[(ha1 ^ hb1) & m] * fa) * fb;
        b = (v - off) * k; ib = Math.floor(b); fb = b - ib; hb = Math.imul(ib, 19349663); hb1 = Math.imul(ib + 1, 19349663);
        tauLo += (T[(ha ^ hb) & m] * (1 - fa) + T[(ha1 ^ hb) & m] * fa) * (1 - fb) + (T[(ha ^ hb1) & m] * (1 - fa) + T[(ha1 ^ hb1) & m] * fa) * fb;
      }
      // multiple scattering: white smoke lets light in far deeper than exp(-tau) (three octaves, one exp)
      let t = Math.exp(-tauHi * strength * 0.125), t2 = t * t, t4 = t2 * t2;
      const hi = 0.13 * t + 0.29 * t2 * t + 0.58 * t4 * t4;
      t = Math.exp(-tauLo * strength * 0.125); t2 = t * t; t4 = t2 * t2;
      const lo = 0.13 * t + 0.29 * t2 * t + 0.58 * t4 * t4;
      shT[i] = Math.exp(-0.5 * (tauHi + tauLo));
      if (shadeHi[i] < 0) { shadeHi[i] = hi; shadeLo[i] = lo; }
      else { shadeHi[i] += (hi - shadeHi[i]) * blend; shadeLo[i] += (lo - shadeLo[i]) * blend; }
      // deposit this puff's optical mass (opacity × projected area) for everything behind it, into the grid whose
      // cells are about half its size
      const l = sz < 1.2 ? 0 : sz < 2.8 ? 1 : 2, T = l === 0 ? H0 : l === 1 ? H1 : H2, m = mask[l], k = inv[l];
      const mm = alpha[i] * sz * sz * 0.55 * k * k;
      const a = u * k, ia = Math.floor(a), fa = a - ia, b = v * k, ib = Math.floor(b), fb = b - ib;
      const ha = Math.imul(ia, 73856093), ha1 = Math.imul(ia + 1, 73856093), hb = Math.imul(ib, 19349663), hb1 = Math.imul(ib + 1, 19349663);
      T[(ha ^ hb) & m] += mm * (1 - fa) * (1 - fb); T[(ha1 ^ hb) & m] += mm * fa * (1 - fb);
      T[(ha ^ hb1) & m] += mm * (1 - fa) * fb; T[(ha1 ^ hb1) & m] += mm * fa * fb;
    }
  }

  /** One multiply blob on the road per puff, weighted so that stacked puffs converge on "sky light only", not black. */
  _groundShadow() {
    const env = this.env, L = env.sunDir, P = this.params, geo = this.shadowGeometry;
    const k = P.groundShadow * (1 - env.night) * Math.min(1, Math.max(0, (L.y - 0.04) * 8));
    if (!(k > 0.01) || this.live === 0) { geo.instanceCount = 0; this.shadowMesh.visible = false; return; }
    this.shadowMesh.visible = true;
    const N = this.max, px = this.px, py = this.py, pz = this.pz, life = this.life, size = this.size, alpha = this.alpha, gy = this.gy, shT = this.shT, shadeHi = this.shadeHi;
    // what is left on the road once the sun is blocked: the sky's share of the light
    const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const sunE = lum(env.sunColor) * Math.max(0.05, L.y), skyE = lum(env.ambient);
    const fl = Math.min(0.9, Math.max(0.08, skyE / (skyE + sunE + 1e-6)));
    const ly = Math.max(0.12, L.y), hl = Math.hypot(L.x, L.z) || 1;
    this.shadowUniforms.uAxis.value.set(L.x / hl, L.z / hl, Math.min(5, 1 / ly));
    const sx = L.x / ly, sz = L.z / ly;
    const buf = this._sbuf;
    let o = 0, n = 0;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0 || shadeHi[i] < 0) continue;
      const T = shT[i], w = (1 - fl) * T / (fl + (1 - fl) * T);
      const s = alpha[i] * 0.55 * w * k;
      if (s < 0.004) continue;
      const g = gy[i], h = py[i] - g;
      buf[o] = px[i] - sx * h; buf[o + 1] = g + 0.02; buf[o + 2] = pz[i] - sz * h; buf[o + 3] = size[i] * 0.78; buf[o + 4] = s;
      o += 5; n++;
    }
    geo.instanceCount = n;
    streamUpload(this._sib, o);
  }

  /** Cull, depth-sort (back to front) and write the instance buffer. */
  _fill(camera) {
    camera.updateWorldMatrix(true, false);
    const N = this.max, me = camera.matrixWorld.elements;
    const cx = me[12], cy = me[13], cz = me[14], fx = -me[8], fy = -me[9], fz = -me[10];
    const px = this.px, py = this.py, pz = this.pz, life = this.life, size = this.size, alpha = this.alpha;
    const idx = this._idx, order = this._order, depth = this._depth, cov = this._cov, counts = this._counts;
    const pe = camera.projectionMatrix.elements;
    // fraction of the screen a 1 m quad covers at 1 m: (pe[5]/2) high × (pe[0]/2) wide
    const covK = camera.isPerspectiveCamera ? pe[0] * pe[5] * 0.25 : 0;
    const rx = me[0], ry = me[1], rz = me[2], ux = me[4], uy = me[5], uz = me[6];
    const fracK = camera.isPerspectiveCamera ? pe[5] * 0.5 : 0;         // quad height / screen height at 1 m
    const near = this._near, shadeHi0 = this.shadeHi, shadeLo0 = this.shadeLo;
    let n = 0, dmin = Infinity, dmax = -Infinity, cost = 0, big = 0, vTau = 0, vSh = 0;
    for (let i = 0; i < N; i++) {                           // slot order is the (stable) draw order when not sorting
      if (life[i] <= 0 || alpha[i] < 0.004) continue;       // too faint to be worth its fill
      const sz = size[i] * QUAD;
      const ox = px[i] - cx, oy = py[i] - cy, oz = pz[i] - cz;
      const d = ox * fx + oy * fy + oz * fz;
      // a puff taller than the frame cannot be told from fog: fade it out and add what it would hide to the veil
      const frac = d > 0.05 ? sz * fracK / d : 99;
      let wN = frac < 1.7 ? 1 : frac > 3.4 ? 0 : 1 - (frac - 1.7) / 1.7;
      wN = wN * wN * (3 - 2 * wN);
      const nf = (d - 0.12 * sz - 0.15) / (0.55 * sz + 0.25);             // the vertex shader's near fade
      const vis = wN * (nf < 0 ? 0 : nf > 1 ? 1 : nf);
      if (vis < 0.995 && d > -0.35 * sz) {
        const lat = Math.hypot(ox * rx + oy * ry + oz * rz, ox * ux + oy * uy + oz * uz) / (0.5 * sz);
        const wv = (1 - vis) * (lat < 0.5 ? 1 : lat > 1.3 ? 0 : (1.3 - lat) * 1.25) * (d < 0 ? 1 + d / (0.35 * sz) : 1);
        if (wv > 0) { const m = alpha[i] * 0.3 * wv; vTau += m; const sh = shadeHi0[i]; vSh += m * (sh < 0 ? 1 : 0.5 * (sh + shadeLo0[i])); }
      }
      if (vis < 0.004) continue;
      const c = Math.min(1, covK * sz * sz * 0.6 / (d * d));
      depth[n] = d; cov[n] = c; near[n] = wN; idx[n++] = i; cost += c; if (c > 0.02) big += c;
      if (d < dmin) dmin = d; if (d > dmax) dmax = d;
    }
    // veil (smoothed: it must never flicker)
    const P = this.params, vT = P.veil > 0 ? Math.min(P.veil, 1 - Math.exp(-vTau)) : 0;
    this._veil += (vT - this._veil) * 0.2; if (vTau > 1e-4) this._veilShade += (vSh / vTau - this._veilShade) * 0.2;
    this.veilMesh.visible = this._veil > 0.004;
    this.veilUniforms.uVeil.value.set(this._veil, this._veilShade, 0, 0);
    if (this.veilMesh.visible) this._veilLamps(cx, cy, cz);
    // the stage draws at reduced resolution: the same budget buys 1 / scale² as many covered pixels
    if (this.stage) { const k = this.stage.scale * this.stage.scale; cost *= k; big *= k; }
    this.overdraw = cost;
    const budget = P.fillBudget;
    // over budget: only the puffs that are huge on screen pay for it (they are the fill cost, and the least detailed)
    const keepT = cost > budget && big > 0 ? Math.min(1, Math.max(0.06, (budget - (cost - big)) / big)) : 1;
    this._keep += (keepT - this._keep) * 0.15;
    const keep = this._keep, clearK = P.cameraClear > 0.9 ? 1 / (P.cameraClear - 0.8) : 0;
    let src = idx;
    if (this.quality !== 'low' && n > 1) {
      const B = SORT_BUCKETS, sc = (B - 1) / Math.max(1e-3, dmax - dmin);
      counts.fill(0, 0, B + 1);
      for (let j = 0; j < n; j++) counts[(((dmax - depth[j]) * sc) | 0) + 1]++;
      for (let b = 0; b < B; b++) counts[b + 1] += counts[b];
      for (let j = 0; j < n; j++) order[counts[((dmax - depth[j]) * sc) | 0]++] = j;
      src = order;
    }
    const buf = this._buf, rot = this.rot, seed = this.seed, age = this.age, shadeHi = this.shadeHi, shadeLo = this.shadeLo, gy = this.gy;
    const tr = this.tr, tg = this.tg, tb = this.tb, dx = this.dx, dy = this.dy, dz = this.dz;
    const sorted = src === order;
    let o = 0, drawn = 0;
    for (let j = 0; j < n; j++) {
      const jj = sorted ? order[j] : j, i = idx[jj];
      let al = alpha[i] * near[jj];
      if (clearK > 0) { const cd = (depth[jj] - 0.8) * clearK; if (cd < 1) al *= cd < 0 ? 0.15 : 0.15 + 0.85 * cd * cd * (3 - 2 * cd); }
      const cs = (cov[jj] - 0.02) * 5, soft = cs < 0 ? 0 : cs > 1 ? 1 : cs;     // 0..1: how huge this puff is on screen
      if (keep < 0.995) {
        // too much fill: drop a stable random share of the puffs that are huge on screen. The survivors are only
        // slightly thickened, so smoke right around the camera thins out instead of turning into opaque blobs.
        if (soft > 0) {
          const ki = 1 - (1 - keep) * soft;
          const sd = (seed[i] * 61.803) % 1;
          const w = (ki - sd) / 0.14 + 0.5;
          if (w <= 0) continue;
          al *= Math.min(1 / ki, 1.6) * (w > 1 ? 1 : w);
        }
      }
      buf[o] = px[i]; buf[o + 1] = py[i]; buf[o + 2] = pz[i]; buf[o + 3] = size[i];
      buf[o + 4] = rot[i]; buf[o + 5] = al; buf[o + 6] = seed[i]; buf[o + 7] = age[i] / life[i];
      buf[o + 8] = tr[i]; buf[o + 9] = tg[i]; buf[o + 10] = tb[i]; buf[o + 11] = soft;
      const sh = shadeHi[i]; buf[o + 16] = sh < 0 ? 1 : sh; buf[o + 17] = sh < 0 ? 1 : shadeLo[i]; buf[o + 18] = 0; buf[o + 19] = 0;
      buf[o + 12] = gy[i]; buf[o + 13] = dx[i]; buf[o + 14] = dy[i]; buf[o + 15] = dz[i];
      o += STRIDE; drawn++;
    }
    this.drawn = drawn;
    this.geometry.instanceCount = drawn;
    streamUpload(this._ib, o);
  }

  // lamp light reaching the camera, for the veil
  _veilLamps(cx, cy, cz) {
    const U = this.uniforms, out = this.veilUniforms.uVeilLamp.value; let r = 0, g = 0, b = 0;
    if (U.uLampOn.value > 0.5) for (let i = 0; i < CAR_LAMPS; i++) {
      const p = U.uLampPos.value[i]; if (p.w <= 0) continue;
      const d2 = (p.x - cx) ** 2 + (p.y - cy) ** 2 + (p.z - cz) ** 2, f = Math.max(0, 1 - d2 / (p.w * p.w)), k = f * f / (0.35 + d2), c = U.uLampCol.value[i];
      r += c.r * k; g += c.g * k; b += c.b * k;
    }
    for (let i = 0; i < U.uSLampN.value; i++) {
      const p = U.uSLampPos.value[i], d2 = (p.x - cx) ** 2 + (p.y - cy) ** 2 + (p.z - cz) ** 2, f = Math.max(0, 1 - d2 * p.w), k = f * f / (1 + d2), c = U.uSLampCol.value[i];
      r += c.r * k; g += c.g * k; b += c.b * k;
    }
    out.setRGB(r, g, b);
  }

  dispose() {
    (this.mesh.parent || this.scene).remove(this.mesh, this.veilMesh); (this.shadowMesh.parent || this.scene).remove(this.shadowMesh);
    this.geometry.dispose(); this.material.dispose(); this.veilMaterial.dispose(); this.shadowGeometry.dispose(); this.shadowMaterial.dispose();
  }
}
