// DRIFT WORLD — [trample] the car in the grass. Grass, small plants and shrubs bend away from the car's body and wheels as it
// passes (they no longer stand through the bodywork), and where a wheel ran off the road it leaves a trampled trail: the
// tufts lie flattened, a little darker, and stand back up over ~10-30 s. A shrub the car brushes shakes for a moment.
//
//   import { TRAMPLE, trampleInject, Trample } from './fx/trample.js';
//   trampleInject(shader, { tint: 'vColor' | 'vTint' | null })   // in a vegetation material's onBeforeCompile (vertex stage),
//                                                                // after its own '#include <begin_vertex>' edits (wind etc.)
//   const T = new Trample(renderer); T.update(dt, game)          // DriftFX: once per frame
//
// Cheap: one 256 px half-float trail texture over 64 m round the car (25 cm texels), stepped once a frame (decay + four
// wheel capsules), and in the vegetation vertex shader one texture read and an oriented-box test per vertex.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** Uniforms shared by every vegetation material that takes the interaction. */
export const TRAMPLE = {
  uTrOn: { value: 0 },
  uTrCar: { value: new THREE.Vector4(0, 0, 0, 1) },        // x, z, sin h, cos h (forward = (sin h, cos h))
  uTrSize: { value: new THREE.Vector4(2.3, 0.95, 0.55, 0) }, // half length, half width, margin, speed (m/s)
  uTrMap: { value: null }, uTrWin: { value: new THREE.Vector4(0, 0, 1, 0) },   // trail texture; window centre x z, size, on
  uTrTime: { value: 0 },
};

// world-space displacement of a plant vertex (trW) whose base is trO; height above the base trH
const TR_GLSL = /* glsl */`
  #ifdef USE_INSTANCING
    mat4 trM = modelMatrix * instanceMatrix;
  #else
    mat4 trM = modelMatrix;
  #endif
  vec3 trO = trM[3].xyz, trW = (trM * vec4(transformed, 1.0)).xyz;
  float trH = max(trW.y - trO.y, 0.0), trT = 0.0;
  if (uTrOn > 0.5) {
    vec2 trL = vec2(0.0); float trDrop = 0.0;
    // the car body: anything within its outline (plus a margin) leans out of the way and is pressed down under it;
    // ahead of the bumper the stems fold forward, beside the doors outward
    vec2 dd = trW.xz - uTrCar.xy, fw = uTrCar.zw, rt = vec2(-fw.y, fw.x);
    float lx = dot(dd, rt), lz = dot(dd, fw), ex = abs(lx) - uTrSize.y, ez = abs(lz) - uTrSize.x, o = max(ex, ez);
    float k = 1.0 - smoothstep(-0.15, uTrSize.z, o);
    if (k > 0.0) {
      vec2 dir = ex > ez ? rt * sign(lx) : fw * sign(lz);
      float bend = trH * (0.55 + 0.45 * min(trH / 0.6, 1.0));                       // a stem bends from the root: the tip goes furthest
      float ph0 = fract(sin(dot(floor(trO.xz * 5.0), vec2(39.3, 11.7))) * 43758.5453) * 6.2832;
      trL += dir * bend * 1.15 * k + dir * sin(uTrTime * 11.0 + ph0) * 0.1 * trH * k * min(uTrSize.w / 8.0, 1.0);   // brushed at speed: it thrashes
      trDrop += trH * 0.88 * k;
    }
    // the trail: flattened where the wheels ran (R, slow to recover), shaking just after a hit (G, a second)
    vec2 tuv = (trO.xz - uTrWin.xy) / uTrWin.z + 0.5;
    if (uTrWin.w > 0.5 && tuv.x > 0.0 && tuv.y > 0.0 && tuv.x < 1.0 && tuv.y < 1.0) {
      vec2 tv = texture2D(uTrMap, tuv).rg; float ef = min(min(tuv.x, tuv.y), min(1.0 - tuv.x, 1.0 - tuv.y));
      tv *= smoothstep(0.0, 0.1, ef);
      float ph = fract(sin(dot(floor(trO.xz * 7.0), vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
      vec2 ld = vec2(cos(ph), sin(ph));
      trT = tv.r;
      trL += ld * trH * 1.0 * tv.r + ld * sin(uTrTime * 13.0 + ph) * 0.14 * trH * tv.g;
      trDrop += trH * 0.8 * tv.r;
    }
    trDrop = min(trDrop, trH * 0.9);
    transformed += inverse(mat3(trM)) * vec3(trL.x, -trDrop, trL.y);
  }
`;

/** Patch a vegetation shader (onBeforeCompile `sh`). tint: the varying holding the plant's color to darken when trampled. */
export function trampleInject(sh, opts = {}) {
  if (sh.vertexShader.includes('uTrOn')) return;
  Object.assign(sh.uniforms, TRAMPLE);
  const tint = opts.tint === undefined ? 'vColor' : opts.tint;
  let dark = '';
  if (tint === 'vColor') dark = `
  #if defined( USE_COLOR_ALPHA )
    vColor.rgb *= 1.0 - 0.3 * trT;
  #elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
    vColor *= 1.0 - 0.3 * trT;
  #endif`;
  else if (tint) dark = `\n  ${tint} *= 1.0 - 0.3 * trT;`;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTrOn, uTrTime; uniform vec4 uTrCar, uTrSize, uTrWin; uniform sampler2D uTrMap;')
    .replace('#include <project_vertex>', `{\n${TR_GLSL}${dark}\n}\n#include <project_vertex>`);   // (a preprocessor line must stand alone)
}

// ---------------------------------------------------------------------------------------------- the trail field (GPU)
const VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FS = /* glsl */`
  precision highp float;
  uniform sampler2D tPrev; uniform vec2 uShift; uniform vec4 uWin; uniform vec2 uDecay;
  uniform vec4 uSegA[4]; uniform vec4 uSegB[4];   // (ax, az, bx, bz), (half width, amount, -, on)
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv + uShift; vec4 c = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? vec4(0.0) : texture2D(tPrev, uv);
    vec2 v = c.rg * uDecay;
    vec2 wp = uWin.xy + (vUv - 0.5) * uWin.z;
    for (int i = 0; i < 4; i++) {
      vec4 A = uSegA[i], B = uSegB[i]; if (B.w < 0.5) continue;
      vec2 pa = wp - A.xy, ba = A.zw - A.xy; float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
      float s = (1.0 - smoothstep(B.x * 0.5, B.x + 0.12, length(pa - ba * t))) * B.y;
      v = max(v, vec2(s, s));
    }
    gl_FragColor = vec4(v, 0.0, 1.0);
  }`;

export class Trample {
  constructor(renderer, { res = 256, size = 64 } = {}) {
    this.r = renderer; this.res = res; this.size = size; this.texel = size / res;
    let ok = false;
    try { ok = !!(renderer && renderer.capabilities && renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))); } catch (e) { ok = false; }
    this.ok = ok; this.cx = 0; this.cz = 0; this._fresh = true; this.nSeg = 0;
    this.px = new Float32Array(4); this.pz = new Float32Array(4); this.has = false;
    if (!ok) return;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
    this.rt = [new THREE.WebGLRenderTarget(res, res, o), new THREE.WebGLRenderTarget(res, res, o)]; this.cur = 0;
    const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
    this.u = { tPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uWin: { value: new THREE.Vector4(0, 0, size, 0) }, uDecay: { value: new THREE.Vector2(1, 1) }, uSegA: { value: V4(4) }, uSegB: { value: V4(4) } };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u, depthTest: false, depthWrite: false, toneMapped: false }));
  }
  reset() { this._fresh = true; this.has = false; TRAMPLE.uTrWin.value.w = 0; }
  /** game: veh (x, z, h, vx, vz, surf[]), _wx/_wz wheel contact points, model dims */
  update(dt, g, on = true) {
    const v = g && g.veh, U = TRAMPLE;
    if (!v || !on) { U.uTrOn.value = 0; return; }
    U.uTrOn.value = 1; U.uTrTime.value += dt;
    const sh = Math.sin(v.h), ch = Math.cos(v.h), d = (g.model && g.model.dims) || {};
    U.uTrCar.value.set(v.x, v.z, sh, ch);
    U.uTrSize.value.set((v.S.length || d.length || 4.4) * 0.5, (v.S.width || d.width || 1.75) * 0.5, 0.6, Math.hypot(v.vx, v.vz));
    if (!this.ok || !g._wx || !(dt > 0)) return;
    // the window trails the car (the trail is behind it), recentred on whole texels
    const sv = Math.hypot(v.vx, v.vz), off = sv > 2 ? this.size * 0.2 / sv : 0, x = v.x - v.vx * off, z = v.z - v.vz * off, T = this.texel, lim = this.size * 0.1;
    const S = this.u.uShift.value;
    if (this._fresh || Math.abs(x - this.cx) > lim || Math.abs(z - this.cz) > lim) {
      const nx = Math.round(x / T) * T, nz = Math.round(z / T) * T;
      S.set(this._fresh ? 9 : (nx - this.cx) / this.size, this._fresh ? 9 : (nz - this.cz) / this.size); this.cx = nx; this.cz = nz; this._fresh = false;
    } else S.set(0, 0);
    // a wheel off the tarmac (grass, dirt, sand, snow) flattens what it rolls over
    const tw = (d.wheelWidth || 0.24);
    this.nSeg = 0;
    for (let i = 0; i < 4; i++) {
      const px = g._wx[i], pz = g._wz[i], k = v.surf && v.surf[i];
      const off2 = k && k !== 'road' && k !== 'kerb' && k !== 'concrete' && k !== 'metal';
      if (this.has && off2 && Math.hypot(px - this.px[i], pz - this.pz[i]) < 3) {
        const n = this.nSeg++; this.u.uSegA.value[n].set(this.px[i], this.pz[i], px, pz); this.u.uSegB.value[n].set(tw * 0.5 + 0.15, 1, 0, 1);   // the stems fall sideways: a crushed band a little wider than the tread
      }
      this.px[i] = px; this.pz[i] = pz;
    }
    this.has = true;
    for (let k = this.nSeg; k < 4; k++) this.u.uSegB.value[k].w = 0;
    this.u.uDecay.value.set(Math.exp(-dt / 10), Math.exp(-dt / 0.45));   // flattened: stands back up over ~10-25 s; the shake: half a second
    this.u.uWin.value.set(this.cx, this.cz, this.size, 1);
    this.u.tPrev.value = this.rt[this.cur].texture;
    const r = this.r, prev = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    this.cur ^= 1; r.setRenderTarget(this.rt[this.cur]); this.quad.render(r); r.setRenderTarget(prev); r.autoClear = ac;
    U.uTrMap.value = this.rt[this.cur].texture; U.uTrWin.value.set(this.cx, this.cz, this.size, 1);
  }
  dispose() { TRAMPLE.uTrOn.value = 0; TRAMPLE.uTrWin.value.w = 0; if (this.rt) { for (const t of this.rt) t.dispose(); this.quad.material.dispose(); this.quad.dispose(); } }
}
