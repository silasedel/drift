// DRIFT WORLD — wind-blown desert dust (Red Rock): fine orange dust carried low over the ground in soft wisps, thickening
// into faint haze streaks when a gust comes through. Replaces the old 'sand' air (weather.js), whose thousands of small
// streak quads read as flat flakes flying across the screen.
//
//   const dust = new Dust(); stage.add(dust.mesh); stage.adopt(dust.material);   // drawn on the FX stage: soft against the
//   dust.setMap(on, { sunColor, ambient, wind, tint, count });                    // scene depth, so no card ever cuts into the
//   dust.update(dt, t, baseY);                                                    // ground or the car
//
// Entirely on the GPU like weather.js: each wisp has fixed random seeds; its position is that seed advected by the wind and
// wrapped into a box around the camera, re-seeded every life cycle while it is invisible. Every wisp is a large camera-facing
// quad, turned by its own angle (stretched along the wind in gusts), whose alpha is a mottled noise inside a radial falloff
// that reaches zero well inside the quad: no edge of a card can show. It fades in and out over its life, near the lens,
// at the box edges and against the scene depth.
// [gapE] The user read the wisps as strong, odd dirt smudges. Now large, thin sheets of fine dust (7-18 m, a few percent
// opaque, low-contrast mottling with no streak threshold) that live 14-30 s, grow slowly, rise a little, fade in over the
// first 40 % of their life and dissipate over the last 60 %; lit by the sun with strong forward scattering and fading
// softly into the ground and anything in front of them (a 4 m soft-depth band).
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../../run/atmos.js';
import { FX_SOFT_GLSL } from './stage.js';

const VERT = /* glsl */`
attribute vec4 aSeed;                 // xyz position seed 0..1, w random
attribute vec4 aSeed2;                // size, life, phase, turn
uniform vec3 uCam, uBox, uWind; uniform float uTime, uGust, uBase, uLift;
uniform vec3 uSunCol, uAmbCol, uTint;
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA; varying vec2 vSeed;
${ATMOS_GLSL}
void main(){
  float life = mix(14.0, 30.0, aSeed2.y), ph = uTime / life + aSeed2.z, age = fract(ph), cyc = floor(ph);
  vec3 sd = fract(aSeed.xyz + cyc * vec3(0.61803, 0.41421, 0.73205));          // a new spot every life cycle (unseen at the wrap)
  vec3 wp = vec3(sd.x * uBox.x, 0.0, sd.z * uBox.z) + uWind * uTime;
  wp.xz = uCam.xz + (fract((wp.xz - uCam.xz) / uBox.xz + 0.5) - 0.5) * uBox.xz;   // wrapped around the camera
  wp.y = uBase - 1.0 + uBox.y * sd.y * sd.y + age * uLift;                      // most of it hugs the ground, rising a little as it goes
  float size = mix(7.0, 18.0, aSeed2.x) * (0.8 + 0.45 * age);
  // gust fronts sweep along the wind: where one passes, the wisps thicken and stretch into streaks
  vec2 wd = normalize(uWind.xz + 1e-4);
  float front = 0.5 + 0.5 * sin(dot(wp.xz, wd) * 0.045 - uTime * 0.9 + aSeed.w * 1.3);
  float gust = uGust * smoothstep(0.35, 0.95, front);
  vec3 a = (viewMatrix * vec4(wp, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(wp + vec3(wd.x, 0.0, wd.y), 1.0)).xyz;
  vec2 ax = b.xy - a.xy; float l = length(ax); ax = l > 1e-4 ? ax / l : vec2(1.0, 0.0);
  // long axis: along the wind as seen on screen, flattened toward the horizon (wisps lie along the ground), with its own
  // slow turn of a few degrees either way; gusts pull it out into a thin streak
  vec2 hz = normalize(vec2(ax.x, ax.y * 0.35) + 1e-4); hz *= sign(hz.x + 1e-4);
  float ang = (aSeed2.w - 0.5) * 0.5 + sin(uTime * 0.15 + aSeed2.w * 20.0) * 0.08;
  vec2 dir = vec2(hz.x * cos(ang) - hz.y * sin(ang), hz.x * sin(ang) + hz.y * cos(ang));
  float stretch = 1.6 + 0.8 * gust;
  vec2 q = position.xy;                                                          // -0.5 .. 0.5
  vec3 p = a + vec3(dir * q.x * size * stretch + vec2(-dir.y, dir.x) * q.y * size / sqrt(stretch), 0.0);
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vUv = position.xy * 2.0; vZ = -a.z; vSeed = aSeed.xy * 17.0 + aSeed2.zw * 5.0;
  // light: sun through the baked terrain shadow, strong forward scatter toward the sun, sky fill
  vec3 vd = normalize(wp - cameraPosition);
  float cosT = dot(vd, uAtSunDir), g = 0.55, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5);
  vCol = uTint * (uSunCol * atSunVis(wp) * (0.3 + 0.32 * hg) + uAmbCol * 0.7);
  vec3 e = abs((wp - uCam) / vec3(uBox.x, 60.0, uBox.z)) * 2.0;
  float env = smoothstep(0.0, 0.4, age) * (1.0 - smoothstep(0.4, 1.0, age));
  vA = env * (1.0 - smoothstep(0.6, 1.0, max(e.x, e.z))) * smoothstep(3.0, 12.0, vZ) * (0.6 + 0.8 * gust);
}`;
const FRAG = /* glsl */`
uniform float uAlpha, uTime;
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA; varying vec2 vSeed;
${FX_SOFT_GLSL}
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  float r2 = dot(vUv, vUv); if (r2 >= 1.0) discard;
  float fall = (1.0 - r2); fall *= fall * fall;                                  // zero well before the quad's edge
  vec2 p = vUv * vec2(1.1, 1.8) + vSeed + vec2(uTime * 0.05, 0.0);              // slow billows, a little longer along the wind
  float n = vn(p) * 0.55 + vn(p * 2.3 + 3.1) * 0.3 + vn(p * 5.1 + 7.7) * 0.15;
  float a = fall * (0.4 + 0.6 * smoothstep(0.2, 0.8, n)) * vA * uAlpha * fxSoft(vZ, 4.0);   // soft, no hard threshold
  if (a < 0.0008) discard;
  gl_FragColor = vec4(vCol * a, a);
}`;

export class Dust {
  constructor(opts = {}) {
    const N = this.max = opts.max ?? 140;
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = this.geometry = new THREE.InstancedBufferGeometry();
    geo.setIndex(quad.index); geo.setAttribute('position', quad.attributes.position);
    const s1 = new Float32Array(N * 4), s2 = new Float32Array(N * 4); let s = 0x2c1b3c6d;
    const rnd = () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return (s >>> 8) / 16777216; };
    for (let i = 0; i < N * 4; i++) { s1[i] = rnd(); s2[i] = rnd(); }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s1, 4)); geo.setAttribute('aSeed2', new THREE.InstancedBufferAttribute(s2, 4));
    geo.instanceCount = 0;
    this.uniforms = {
      uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(150, 5, 150) }, uWind: { value: new THREE.Vector3(4, 0, 2) },
      uTime: { value: 0 }, uGust: { value: 0 }, uBase: { value: 0 }, uLift: { value: 1.6 }, uAlpha: { value: 0.2 },
      uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmbCol: { value: new THREE.Color(0.3, 0.3, 0.3) }, uTint: { value: new THREE.Color(0.95, 0.6, 0.36) },
      ...ATMOS.uniforms,
    };
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const m = this.mesh = new THREE.Mesh(geo, this.material);
    m.name = 'FxDust'; m.userData.fxMainOnly = true; m.frustumCulled = false; m.renderOrder = 25; m.matrixAutoUpdate = false; m.visible = false;
    m.onBeforeRender = (renderer, sc, camera) => { this.uniforms.uCam.value.setFromMatrixPosition(camera.matrixWorld); };
    this.on = false; this.count = 0; this.density = 1;
  }
  /** on: bool. o: { sunColor, ambient (× intensity), wind: Vector3 (m/s), tint: [r, g, b], count, alpha } */
  setMap(on, o = {}) {
    this.on = !!on; const U = this.uniforms, k = 1 / Math.PI;
    if (o.sunColor) U.uSunCol.value.copy(o.sunColor).multiplyScalar(k);
    if (o.ambient) U.uAmbCol.value.copy(o.ambient).multiplyScalar(k);
    if (o.wind) { const w = o.wind, l = Math.hypot(w.x, w.z) || 1, sp = o.speed ?? 4.5; U.uWind.value.set(w.x / l * sp, 0, w.z / l * sp); }
    if (o.tint) U.uTint.value.fromArray(o.tint);
    if (o.alpha !== undefined) U.uAlpha.value = o.alpha;
    this.count = o.count ?? 100; this._apply();
  }
  /** Share of the map's wisp count to draw (tier). */
  setDensity(k) { this.density = Math.max(0, k); this._apply(); }
  _apply() { const n = this.on ? Math.min(this.max, Math.round(this.count * this.density)) : 0; this.geometry.instanceCount = n; this.mesh.visible = n > 0; }
  /** baseY: ground height under the car (the layer the wisps keep to). */
  update(dt, t, baseY) {
    if (!this.mesh.visible) return;
    const U = this.uniforms; U.uTime.value = t;
    if (Number.isFinite(baseY)) U.uBase.value += (baseY - U.uBase.value) * (Math.abs(baseY - U.uBase.value) > 25 ? 1 : Math.min(1, dt * 1.5));
    // gusts: a slow, irregular swell every 10-25 s
    const g = 0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.53 + 1.3), x = Math.max(0, (g - 0.45) / 0.55);
    U.uGust.value = x * x * (3 - 2 * x);
  }
  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
