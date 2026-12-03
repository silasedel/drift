// DRIFT WORLD — the air of each map: rain on the lot, snow on the heights, pollen in the valley's sun shafts, blowing
// sand in the desert, ice glitter around the station. Subtle on purpose.
//
//   const air = new Weather(scene);                 // drawn in the main scene: thousands of tiny quads cost next to nothing
//                                                   // there, and the soft-particle stage can stay switched off while only the air moves
//   air.setMap('rain' | 'snow' | 'motes' | 'sand' | 'glitter' | null, { count, lamps, sunColor, ambient, wind });
//   air.update(dt, t, camera);
//
// Entirely on the GPU: every particle has a fixed random seed, its world position is that seed advected by wind / fall
// speed and wrapped into a box around the camera, so the cost is one instanced draw with no CPU work and no upload.
// Lit by the sun through the baked terrain shadow (motes only show in the shafts), by the sky, and by up to 8 map lamps
// (rain shows as streaks in the floodlights and nearly vanishes in the dark between them, like the real thing).
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../../run/atmos.js';
import { FX_SOFT_GLSL } from './stage.js';

const LAMPS = 8;
const VERT = /* glsl */`
attribute vec4 aSeed;                 // xyz position seed 0..1, w random
uniform vec3 uBox, uVel, uCam; uniform vec4 uShape;   // size m, streak s, wobble m, speed jitter
uniform float uTime; uniform vec2 uPx;
uniform vec4 uLampPos[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}]; uniform int uLampN;
uniform vec3 uSunCol, uAmbCol, uTint; uniform vec4 uLook;   // sun weight, ambient weight, forward-scatter weight, twinkle
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA;
${ATMOS_GLSL}
void main(){
  float r = aSeed.w;
  vec3 vel = uVel * (1.0 + (r - 0.5) * uShape.w);
  vec3 wob = vec3(sin(uTime * (0.7 + r) + r * 40.0), sin(uTime * (0.5 + r * 0.7) + r * 91.0) * 0.5, cos(uTime * (0.6 + r * 0.9) + r * 57.0)) * uShape.z;
  vec3 wp = aSeed.xyz * uBox + vel * uTime + wob;
  wp = uCam + (fract((wp - uCam) / uBox + 0.5) - 0.5) * uBox;         // wrap around the camera
  vec3 a = (viewMatrix * vec4(wp, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(wp - vel * uShape.y, 1.0)).xyz;         // streak = where it was a moment ago
  float z = max(-a.z, 0.05);
  float w = max(uShape.x * (0.6 + 0.8 * r), uPx.x * z);
  vec3 ax = b - a; float l = length(ax.xy); vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
  vec2 q = position.xy;
  vec3 p = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vUv = uv * 2.0 - 1.0; vZ = -p.z;
  // light
  vec3 vd = normalize(wp - cameraPosition);
  float fs = pow(max(dot(vd, uAtSunDir), 0.0), 6.0);
  vec3 L = uSunCol * atSunVis(wp) * (uLook.x + uLook.z * fs) + uAmbCol * uLook.y;
  for (int i = 0; i < ${LAMPS}; i++) {
    if (i >= uLampN) break;
    vec3 dl = uLampPos[i].xyz - wp; float d2 = dot(dl, dl), f = clamp(1.0 - d2 * uLampPos[i].w, 0.0, 1.0);
    // drops scatter forward: brightest when the lamp is behind them from where we stand
    float ph = 0.35 + 0.65 * pow(max(dot(vd, normalize(dl)), 0.0), 3.0);
    L += uLampCol[i] * (f * f / (4.0 + d2)) * ph;
  }
  float tw = 1.0 - uLook.w + uLook.w * pow(0.5 + 0.5 * sin(uTime * (3.0 + 5.0 * r) + r * 200.0), 6.0) * 3.0;
  vCol = uTint * L * tw;
  // fade at the edge of the box and right at the lens; thin streaks keep their energy when clamped to the pixel floor
  vec3 e = abs((wp - uCam) / uBox) * 2.0;
  vA = (1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)))) * smoothstep(0.3, 1.5, z) * min(1.0, uShape.x * (0.6 + 0.8 * r) / (uPx.x * z));
}`;
const FRAG = /* glsl */`
uniform float uAlpha, uCover;
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA;
${FX_SOFT_GLSL}
void main(){
  float core = exp(-vUv.y * vUv.y * 3.5) * (1.0 - smoothstep(0.55, 1.0, abs(vUv.x)));
  float a = core * vA * uAlpha * fxSoft(vZ, 0.05);
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol * a, min(a * uCover, 0.95));                  // rain adds light and hides next to nothing; snow and sand cover
}`;

const PRESETS = {
  // box m, velocity m/s (+ wind), size m, streak s, wobble m, speed jitter, tint, look (sun, ambient, forward, twinkle), alpha, count
  rain:    { box: [44, 26, 44], vel: [1.6, -9.5, 0.8], shape: [0.008, 0.03, 0.0, 0.5], tint: [0.9, 0.95, 1.0], look: [0.1, 0.04, 0.5, 0], alpha: 0.13, cover: 0.03, count: 5200 },
  snow:    { box: [36, 20, 36], vel: [1.1, -1.0, 0.5], shape: [0.022, 0.0, 0.5, 0.6], tint: [1.0, 1.0, 1.0], look: [0.8, 0.9, 1.2, 0.0], alpha: 0.85, cover: 0.85, count: 2600 },
  motes:   { box: [26, 12, 26], vel: [0.25, 0.04, 0.12], shape: [0.008, 0.0, 0.35, 0.8], tint: [1.0, 0.95, 0.8], look: [1.6, 0.15, 5.0, 0.35], alpha: 0.9, cover: 0.15, count: 900 },
  sand:    { box: [40, 6, 40], vel: [6.5, -0.15, 2.5], shape: [0.007, 0.02, 0.12, 0.7], tint: [0.62, 0.46, 0.32], look: [0.8, 0.7, 0.6, 0], alpha: 0.2, cover: 0.7, count: 1800 },
  glitter: { box: [60, 30, 60], vel: [0.12, 0.02, -0.08], shape: [0.012, 0.0, 0.1, 0.9], tint: [0.9, 0.95, 1.0], look: [0.9, 0.05, 4.0, 0.85], alpha: 0.9, cover: 0.1, count: 700 },
};

export class Weather {
  constructor(scene, opts = {}) {
    this.scene = scene; this.stage = null; this.kind = null;
    const N = this.max = opts.max ?? 5200;
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = this.geometry = new THREE.InstancedBufferGeometry();
    geo.setIndex(quad.index); geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
    const seed = new Float32Array(N * 4); let s = 0x7f4a7c15;
    for (let i = 0; i < seed.length; i++) { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; seed[i] = (s >>> 8) / 16777216; }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    geo.instanceCount = 0;
    this.uniforms = {
      uBox: { value: new THREE.Vector3(40, 20, 40) }, uVel: { value: new THREE.Vector3(0, -1, 0) }, uCam: { value: new THREE.Vector3() }, uShape: { value: new THREE.Vector4(0.01, 0, 0, 0) },
      uTime: { value: 0 }, uPx: { value: new THREE.Vector2(0.002, 0) }, uAlpha: { value: 1 }, uCover: { value: 0.5 },
      uLampPos: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uLampCol: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)) }, uLampN: { value: 0 },
      uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmbCol: { value: new THREE.Color(0.3, 0.3, 0.3) }, uTint: { value: new THREE.Color(1, 1, 1) }, uLook: { value: new THREE.Vector4(1, 1, 0, 0) },
      ...ATMOS.uniforms,
    };
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const m = this.mesh = new THREE.Mesh(geo, this.material);
    m.name = 'FxWeather'; m.userData.fxMainOnly = true; m.frustumCulled = false; m.renderOrder = 26; m.matrixAutoUpdate = false; m.visible = false;
    m.onBeforeRender = (renderer, sc, camera) => {
      const rt = renderer.getRenderTarget(), h = rt ? rt.height : renderer.domElement.height;
      this.uniforms.uPx.value.x = (2 * 1.2 / h) / camera.projectionMatrix.elements[5];
      this.uniforms.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    };
    scene.add(m);
  }
  /** Optional: draw on the FX stage instead (soft against the scene, but the stage then runs every frame). Not used by the game. */
  setStage(stage) { if (!stage || this.stage === stage) return; this.stage = stage; this.scene.remove(this.mesh); stage.add(this.mesh); stage.adopt(this.material); }

  /** kind: a preset name or null (off). o: { density 0..1.5, lamps [{position,color,intensity,distance}], sunColor, ambient (× intensity), wind: Vector3 } */
  setMap(kind, o = {}) {
    const P = PRESETS[kind]; this.kind = P ? kind : null;
    if (!P) { this.mesh.visible = false; this.geometry.instanceCount = 0; return; }
    const U = this.uniforms, k = 1 / Math.PI;
    U.uBox.value.fromArray(P.box); U.uVel.value.fromArray(P.vel); if (o.wind) { U.uVel.value.x += o.wind.x; U.uVel.value.z += o.wind.z; }
    U.uShape.value.fromArray(P.shape); U.uTint.value.fromArray(P.tint); U.uLook.value.fromArray(P.look); U.uAlpha.value = P.alpha; U.uCover.value = P.cover;
    if (o.sunColor) U.uSunCol.value.copy(o.sunColor).multiplyScalar(k);
    if (o.ambient) U.uAmbCol.value.copy(o.ambient).multiplyScalar(k);
    const lamps = o.lamps || [], n = Math.min(LAMPS, lamps.length);
    for (let i = 0; i < n; i++) { const l = lamps[i], r = l.distance > 0 ? l.distance : 400; U.uLampPos.value[i].set(l.position.x, l.position.y, l.position.z, 1 / (r * r)); U.uLampCol.value[i].copy(l.color).multiplyScalar((l.intensity ?? 1) * k); }
    U.uLampN.value = n;
    this.geometry.instanceCount = Math.min(this.max, Math.round(P.count * (o.density ?? 1)));
    this.mesh.visible = this.geometry.instanceCount > 0;
  }
  /** Share of the preset's particle count to draw (0 = off). */
  setDensity(k) { const P = PRESETS[this.kind]; if (!P) return; this.geometry.instanceCount = Math.min(this.max, Math.round(P.count * Math.max(0, k))); this.mesh.visible = this.geometry.instanceCount > 0; }
  update(dt, t) { this.uniforms.uTime.value = t; }
  dispose() { (this.mesh.parent || this.scene).remove(this.mesh); this.geometry.dispose(); this.material.dispose(); }
}
