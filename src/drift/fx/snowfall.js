// DRIFT WORLD — falling snow [atmo]. Replaces the old 'snow' air preset (weather.js) and Sakura's point snow.
//
//   const snow = new Snowfall(scene);
//   snow.setMap('blizzard' | 'light' | null, { sunColor, ambient, cover: [{ a: Vector3, b: Vector3, r, roof }], tier });
//   snow.update(dt, t, camera, { head: { pos, dir } });     // every frame
//
// Two instanced layers of camera-facing flakes in boxes that follow the camera (pushed ahead of it, where the eye looks):
//   near  big aggregate flakes, 0.6-3 cm, that tumble (rotate and turn edge-on), sway on a helix as they fall and
//         fall a little faster the bigger they are; up close they go soft like out-of-focus flakes in front of a lens
//   far   fine powder, 1.5-5 mm, out to ~45 m: below a pixel they keep their energy (fainter, not bigger), so the distance
//         turns into a fine shimmering veil instead of a field of dots, and the haze takes over beyond it
// Every flake is a fixed seed advected on the GPU (no CPU work, no upload): position = seed + integrated wind offset
// (gusts are integrated, so flakes never jump) + its own fall + sway + a slowly moving eddy field, wrapped into the box.
// Positions are in the world, so parallax and the car driving through the fall are exact; each flake is also drawn as a
// streak from where it was one shutter time ago relative to the moving camera (driving fast, they stream past).
// Light: the sun through the baked terrain shadow with a forward-scattering phase (the fall glows toward the sun),
// glints from plate crystals as they tumble through the mirror angle, sky light, the car's headlight cones and fog.
// Nothing falls inside a cover volume (tunnels): segments with a half width and a roof height.
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../../run/atmos.js';

const COVER = 24;
const VERT = /* glsl */`
attribute vec4 aSeed; attribute vec4 aSeed2;          // xyz position 0..1, w random | size, phase, tumble, glint
uniform vec3 uBox, uCenter, uOff, uWind, uCamVel;
uniform vec4 uSize;                                   // size min, max (m), fall min, max (m/s)
uniform vec4 uSway;                                   // helix radius (m), turns/s, tumble rate (rad/s), eddy strength (m)
uniform vec4 uFade;                                   // fade in from (m), full at, fade out from, gone at
uniform vec4 uLook;                                   // sun diffuse, ambient, forward scatter, glint
uniform vec3 uSunCol, uAmbCol, uHeadCol; uniform vec4 uHead, uHeadDir;
uniform vec4 uCovA[${COVER}]; uniform vec4 uCovB[${COVER}]; uniform int uCovN;
uniform float uTime, uShutter, uPx, uSoftNear;
varying vec2 vUv; varying vec3 vCol; varying float vA; varying float vK;
${ATMOS_GLSL}
float covered(vec3 p){
  for (int i = 0; i < ${COVER}; i++) {
    if (i >= uCovN) break;
    vec3 a = uCovA[i].xyz, b = uCovB[i].xyz; vec2 ab = b.xz - a.xz;
    float h = clamp(dot(p.xz - a.xz, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
    vec3 c = mix(a, b, h);
    if (length(p.xz - c.xz) < uCovA[i].w && p.y < c.y + uCovB[i].w && p.y > c.y - 3.0) return 1.0;
  }
  return 0.0;
}
void main(){
  float r = aSeed.w, sr = aSeed2.x, ph = aSeed2.y * 6.2831853;
  float size = mix(uSize.x, uSize.y, sr * sr);                            // many small, few big
  float fall = mix(uSize.z, uSize.w, sqrt(sr)) * (0.85 + 0.3 * r);        // aggregates fall a little faster
  float drift = mix(1.12, 0.92, sr);                                        // fine flakes ride the air more
  float om = uSway.y * (0.6 + 0.8 * r) * 6.2831853, rad = uSway.x * (0.3 + 0.9 * sr);
  vec3 p = aSeed.xyz * uBox + uOff * drift - vec3(0.0, fall * uTime, 0.0);
  p += vec3(cos(uTime * om + ph), 0.0, sin(uTime * om + ph)) * rad;       // the flake slides down a helix
  p = uCenter + (fract((p - uCenter) / uBox + 0.5) - 0.5) * uBox;
  vec3 q = p * 0.19 + uTime * vec3(0.23, 0.11, 0.17);
  vec3 eddy = vec3(sin(q.y + 1.7 * sin(q.z)), 0.35 * sin(q.x * 1.3 + q.z), cos(q.x + 1.3 * sin(q.y)));
  p += eddy * uSway.w;
  // velocity relative to the camera: the streak of one shutter time
  vec3 vel = uWind * drift - vec3(0.0, fall, 0.0) + vec3(-sin(uTime * om + ph), 0.0, cos(uTime * om + ph)) * rad * om;
  vec3 rel = vel - uCamVel;
  vec3 a = (viewMatrix * vec4(p, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(p - rel * uShutter, 1.0)).xyz;
  float z = -a.z;
  vec3 e = abs((p - uCenter) / uBox) * 2.0;
  float A = smoothstep(uFade.x, uFade.y, z) * (1.0 - smoothstep(uFade.z, uFade.w, z)) * (1.0 - smoothstep(0.8, 1.0, max(e.x, max(e.y, e.z))));
  A *= 1.0 - covered(p);
  if (A < 0.002 || z < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
  // footprint: true size, never under ~1.2 px (then fainter instead); very near flakes open up soft (out of focus)
  float px = uPx * z, w = max(size, px);
  float soft = (1.0 - smoothstep(uSoftNear * 0.35, uSoftNear, z)) * 2.0;
  w *= 1.0 + soft; A *= min(1.0, size / px) / ((1.0 + soft) * (1.0 + soft));   // below a pixel: fainter (a perceptual 1st power, not the area: the fall must still read)
  vec2 s2 = b.xy / max(-b.z, 0.05) * z - a.xy;                             // streak, projected to this flake's depth
  float sl = length(s2);
  float k = smoothstep(0.25 * w, 1.5 * w, sl);
  float ang = ph + uTime * uSway.z * (r - 0.5) * 2.0;
  vec2 dir = normalize(mix(vec2(cos(ang), sin(ang)), sl > 1e-5 ? s2 / sl : vec2(1.0, 0.0), k) + 1e-5);
  float squash = mix(mix(0.3, 1.0, abs(cos(uTime * uSway.z * 0.7 * (0.5 + r) + ph * 2.0))), 1.0, k * 0.8 + 1.0 - smoothstep(0.006, 0.016, size));   // aggregates turn edge-on as they tumble
  vec2 pq = position.xy;                                                    // -0.5..0.5
  float len = w + sl * k;
  vec2 off = dir * (pq.x * len) + vec2(-dir.y, dir.x) * (pq.y * w * squash) + dir * (sl * k * 0.5);
  vec3 v = a + vec3(off, 0.0);
  gl_Position = projectionMatrix * vec4(v, 1.0);
  vUv = pq * 2.0; vK = sl * k / len;
  A *= w / len;                                                             // a streak spreads the same light over its length
  // ---- light
  vec3 vd = normalize(p - cameraPosition);
  float cs = dot(vd, uAtSunDir), g = 0.6;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cs, 1.5) * 0.0796;   // Henyey-Greenstein: the fall glows toward the sun
  float sv = atSunVis(p);
  vec3 L = uSunCol * sv * (uLook.x + uLook.z * hg) + uAmbCol * uLook.y;
  vec3 n = normalize(vec3(sin(uTime * uSway.z * (0.6 + r) + ph), cos(uTime * uSway.z * 0.8 * (0.4 + aSeed2.z) + ph * 1.3), sin(uTime * uSway.z * 1.1 + aSeed2.w * 6.28)));
  float gl = pow(abs(dot(n, normalize(uAtSunDir - vd))), 600.0) * step(0.55, aSeed2.w);   // plate crystals flash as they tumble through the mirror angle
  L += uSunCol * sv * gl * uLook.w;
  if (uHead.w > 0.0) {
    vec3 dl = p - uHead.xyz; float dd = length(dl), c = dot(dl / max(dd, 1e-3), uHeadDir.xyz);
    float cone = smoothstep(uHeadDir.w, uHeadDir.w + 0.12, c) * step(0.3, dd);
    L += uHeadCol * cone * uHead.w / (1.0 + dd * dd * 0.15) * (0.4 + 0.6 * pow(max(dot(vd, -normalize(dl)), 0.0), 2.0) + 0.5 * hg);
  }
  vec4 f = atFog(p, cameraPosition);
  vCol = mix(L, f.rgb, f.a * 0.85);
  vA = A;
}`;
const FRAG = /* glsl */`
uniform float uAlpha;
varying vec2 vUv; varying vec3 vCol; varying float vA; varying float vK;
void main(){
  float dx = max(abs(vUv.x) - vK, 0.0) / max(1.0 - vK, 1e-3);
  float d2 = dx * dx + vUv.y * vUv.y;
  float a = exp(-d2 * 2.2) * (1.0 - smoothstep(0.75, 1.0, d2)) * vA * uAlpha;
  if (a < 0.002) discard;
  gl_FragColor = vec4(vCol * a, a * 0.9);
}`;

// per kind: near / far layer { box, count, size [min, max] m, fall [min, max] m/s, sway [radius, turns/s, tumble, eddy], fade [in0, in1, out0, out1] }
//   wind: base m/s, gust share, gust period s; look: sun, ambient, forward, glint
const KINDS = {
  // Glacier Pass: a real snowfall in a cold wind; big wet aggregates near, a dense fine fall to the haze
  blizzard: {
    near: { box: [14, 10, 17], count: 12000, size: [0.01, 0.05], fall: [0.75, 1.4], sway: [0.22, 0.45, 2.2, 0.35], fade: [0.2, 0.7, 8, 10.5] },
    far:  { box: [46, 24, 52], count: 30000, size: [0.006, 0.016], fall: [0.8, 1.35], sway: [0.16, 0.5, 1.5, 0.5], fade: [7, 10, 22, 28] },
    wind: [3.4, 0, 1.4], gust: 0.55, gustT: 9, look: [0.7, 1.0, 1.6, 24], alpha: 0.9, softNear: 1.6,
  },
  // Glacier Pass after the squall: a few big flakes still drifting in a breeze off the ridges, sunlit. [gapC] ~30 % smaller
  // flakes and ~1.7x as many on both layers (the user's call: the same fall, finer and fuller); motion and fades unchanged
  flurry: {
    near: { box: [14, 10, 17], count: 9500, size: [0.0028, 0.012], fall: [0.6, 1.1], sway: [0.24, 0.42, 2.0, 0.3], fade: [0.2, 0.7, 8, 10.5] },   // [coll] finer and denser:
    far:  { box: [46, 24, 52], count: 22000, size: [0.0021, 0.0056], fall: [0.7, 1.15], sway: [0.16, 0.5, 1.5, 0.4], fade: [7, 10, 22, 28] },     // half the size, ~2x the flakes (less fill)
    wind: [2.2, 0, 0.9], gust: 0.5, gustT: 10, look: [0.45, 1.1, 0.9, 18], alpha: 0.75, softNear: 1.5,
  },
  // Sakura Pass: light snow in still air at sunset; soft flakes drifting down, a thin distant fall. [gapC] ~30 % smaller, ~1.7x as many
  light: {
    near: { box: [14, 10, 17], count: 15000, size: [0.0035, 0.014], fall: [0.5, 0.95], sway: [0.28, 0.35, 1.6, 0.25], fade: [0.2, 0.7, 8, 10.5] },    // [coll] finer and denser
    far:  { box: [44, 22, 50], count: 30000, size: [0.0021, 0.0056], fall: [0.6, 1.0], sway: [0.18, 0.45, 1.2, 0.35], fade: [7, 10, 20, 26] },
    wind: [1.1, 0, 0.45], gust: 0.4, gustT: 12, look: [0.5, 1.4, 1.4, 18], alpha: 0.85, softNear: 1.4,
  },
};
// share of each layer per renderer tier (low and medium stay at or below what the old snow cost there)
const TIERS = { low: [0.3, 0], medium: [0.5, 0.3], high: [1, 1], ultra: [1, 1] };

function layer(max, seed) {
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position);
  const a = new Float32Array(max * 4), b = new Float32Array(max * 4); let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return (s >>> 8) / 16777216; };
  for (let i = 0; i < max * 4; i++) { a[i] = rnd(); b[i] = rnd(); }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aSeed2', new THREE.InstancedBufferAttribute(b, 4));
  g.instanceCount = 0;
  return g;
}

export class Snowfall {
  constructor(scene, opts = {}) {
    this.scene = scene; this.kind = null; this.K = null;
    this.off = new THREE.Vector3(); this.wind = new THREE.Vector3(); this.camVel = new THREE.Vector3(); this._camPrev = new THREE.Vector3(); this._camHave = false;
    this.cover = []; this.tier = 'high'; this.inside = 0;
    this.layers = ['near', 'far'].map((name, li) => {
      const max = li === 0 ? 15000 : 30000, geo = layer(max, li ? 0x51ed270b : 0x2c1b3c6d);
      const U = {
        uBox: { value: new THREE.Vector3(30, 16, 30) }, uCenter: { value: new THREE.Vector3() }, uOff: this.uOff || (this.uOff = { value: this.off }), uWind: this.uWind || (this.uWind = { value: this.wind }), uCamVel: this.uCamVel || (this.uCamVel = { value: this.camVel }),
        uSize: { value: new THREE.Vector4() }, uSway: { value: new THREE.Vector4() }, uFade: { value: new THREE.Vector4() }, uLook: { value: new THREE.Vector4() },
        uSunCol: this.uSunCol || (this.uSunCol = { value: new THREE.Color(1, 1, 1) }), uAmbCol: this.uAmbCol || (this.uAmbCol = { value: new THREE.Color(0.3, 0.3, 0.3) }),
        uHeadCol: this.uHeadCol || (this.uHeadCol = { value: new THREE.Color(1, 0.95, 0.85) }), uHead: this.uHead || (this.uHead = { value: new THREE.Vector4() }), uHeadDir: this.uHeadDir || (this.uHeadDir = { value: new THREE.Vector4(0, 0, 1, 0.9) }),
        uCovA: this.uCovA || (this.uCovA = { value: Array.from({ length: COVER }, () => new THREE.Vector4()) }), uCovB: this.uCovB || (this.uCovB = { value: Array.from({ length: COVER }, () => new THREE.Vector4()) }), uCovN: this.uCovN || (this.uCovN = { value: 0 }),
        uTime: this.uTime || (this.uTime = { value: 0 }), uShutter: this.uShutter || (this.uShutter = { value: 1 / 90 }), uPx: { value: 0.002 }, uSoftNear: { value: 1.5 }, uAlpha: { value: 1 },
        ...ATMOS.uniforms,
      };
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, premultipliedAlpha: true,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      });
      const m = new THREE.Mesh(geo, mat);
      m.name = 'FxSnow_' + name; m.userData.fxMainOnly = true; m.frustumCulled = false; m.renderOrder = 26 - li; m.matrixAutoUpdate = false; m.visible = false;
      m.onBeforeRender = (renderer, sc, camera) => {
        const rt = renderer.getRenderTarget(), h = rt ? rt.height : renderer.domElement.height;
        U.uPx.value = (2 * 1.2 / Math.max(h, 1)) / camera.projectionMatrix.elements[5];
      };
      scene.add(m);
      return { name, mesh: m, geo, U, max };
    });
  }

  /** kind: 'blizzard' | 'light' | null. o: { sunColor, ambient (Color, × intensity), cover: [{ a, b (Vector3 on the road), r (half width m), roof (m) }] } */
  setMap(kind, o = {}) {
    const K = this.K = KINDS[kind] || null; this.kind = K ? kind : null;
    for (const l of this.layers) l.mesh.visible = false;
    if (!K) return;
    const k = 1 / Math.PI;
    if (o.sunColor) this.uSunCol.value.copy(o.sunColor).multiplyScalar(k);
    if (o.ambient) this.uAmbCol.value.copy(o.ambient).multiplyScalar(k);
    this.cover = o.cover || [];
    for (const l of this.layers) {
      const P = K[l.name], U = l.U;
      U.uBox.value.fromArray(P.box); U.uSize.value.set(P.size[0], P.size[1], P.fall[0], P.fall[1]); U.uSway.value.fromArray(P.sway); U.uFade.value.fromArray(P.fade);
      U.uLook.value.fromArray(K.look); U.uAlpha.value = K.alpha; U.uSoftNear.value = K.softNear;
    }
    this.off.set(0, 0, 0); this._camHave = false; this.inside = 0;
    this.setTier(this.tier);
  }
  setTier(name) {
    this.tier = name; const T = TIERS[name] || TIERS.high, K = this.K;
    for (let i = 0; i < 2; i++) { const l = this.layers[i], n = K ? Math.min(l.max, Math.round(K[l.name].count * T[i])) : 0; l.geo.instanceCount = n; l.mesh.visible = n > 0; }
  }
  /** head: { pos: Vector3, dir: Vector3, on 0..1 } the car's headlight beams (one cone between both lamps) */
  update(dt, t, camera, head) {
    const K = this.K; if (!K || !camera) return;
    dt = Math.min(dt || 0, 0.1);
    this.uTime.value = t || 0;
    // gusting wind, integrated: two incommensurate swells and a slow veer
    const gT = K.gustT, gs = 1 + K.gust * (0.6 * Math.sin(t * 6.283 / gT) + 0.4 * Math.sin(t * 6.283 / (gT * 0.43) + 1.7)), veer = 0.25 * Math.sin(t * 6.283 / (gT * 2.7));
    const wx = K.wind[0] * gs, wz = K.wind[2] * gs, c = Math.cos(veer), s = Math.sin(veer);
    this.wind.set(wx * c - wz * s, 0, wx * s + wz * c);
    this.off.addScaledVector(this.wind, dt);
    camera.updateMatrixWorld();
    const cp = _p.setFromMatrixPosition(camera.matrixWorld);
    if (this._camHave && dt > 0) { _v.subVectors(cp, this._camPrev).divideScalar(dt); if (_v.lengthSq() > 90 * 90) this.camVel.set(0, 0, 0); else this.camVel.lerp(_v, Math.min(1, dt * 12)); }   // a cut (respawn, new shot) is not motion
    this._camPrev.copy(cp); this._camHave = true;
    const fw = camera.getWorldDirection(_f); fw.y = 0; if (fw.lengthSq() > 1e-6) fw.normalize();
    for (const l of this.layers) { const B = l.U.uBox.value; l.U.uCenter.value.copy(cp).addScaledVector(fw, B.z * 0.32); l.U.uCenter.value.y += B.y * 0.12; }
    // cover volumes near the camera
    let n = 0;
    if (this.cover.length) {
      const list = this.cover.map((cv) => { const d = Math.min(cv.a.distanceToSquared(cp), cv.b.distanceToSquared(cp)); return [d, cv]; }).filter((x) => x[0] < 160 * 160).sort((x, y) => x[0] - y[0]);
      for (; n < Math.min(COVER, list.length); n++) { const cv = list[n][1]; this.uCovA.value[n].set(cv.a.x, cv.a.y, cv.a.z, cv.r); this.uCovB.value[n].set(cv.b.x, cv.b.y, cv.b.z, cv.roof); }
    }
    this.uCovN.value = n;
    if (head && head.pos) { this.uHead.value.set(head.pos.x, head.pos.y, head.pos.z, head.on ?? 1); this.uHeadDir.value.set(head.dir.x, head.dir.y, head.dir.z, 0.88); } else this.uHead.value.w = 0;
  }
  dispose() { for (const l of this.layers) { l.mesh.removeFromParent(); l.geo.dispose(); l.mesh.material.dispose(); } }
}
const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _f = new THREE.Vector3();
