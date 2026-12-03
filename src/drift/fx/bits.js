// DRIFT WORLD — loose bits: everything small and ballistic that a sliding car throws up.
//
//   const bits = new Bits(scene, { max: 700 });  bits.setStage(stage);
//   bits.setEnvironment({ sunDir, sunColor, ambient, groundY });
//   bits.spawn(kind, pos, vel, { n, spread, speed, color, size, life, up });
//   bits.update(dt);
//
// kinds  CHIP  matte pieces lit by the scene (rubber marbles, gravel, dirt clods, snow clumps, paint flecks, cone plastic)
//        SPARK incandescent grains: velocity-stretched, cool from white-yellow to red, bounce once or twice
//        DROP  water drops: short bright streaks that catch the light (spray on the wet lot)
// One instanced draw, a struct-of-arrays ring, no per-frame allocation. Gravity, light drag, bounce + friction on
// groundY. Pieces are a centimetre or two across, so they are kept at least ~1.3 px wide on screen.
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../../run/atmos.js';
import { FX_SOFT_GLSL } from './stage.js';

export const CHIP = 0, SPARK = 1, DROP = 2;
const STRIDE = 12;   // ax ay az size | bx by bz kind | r g b fade

const VERT = /* glsl */`
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
uniform vec2 uPx;                    // 1.3 px in NDC-per-view-unit terms: (2 * px / height) / proj[1][1]
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ; varying vec3 vW;
void main(){
  vec3 a = (viewMatrix * vec4(aA.xyz, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(aB.xyz, 1.0)).xyz;
  float z = max(-a.z, 0.05);
  float w = max(aA.w, uPx.x * z);                         // never thinner than ~1.3 px
  vec3 ax = b - a; float l = length(ax.xy);
  vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
  vec2 q = position.xy;                                   // -0.5..0.5
  vec3 p = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vUv = uv * 2.0 - 1.0; vC = aC; vKind = aB.w; vZ = -p.z; vW = aA.xyz;
  // a piece narrower than the minimum width is dimmed by the same ratio (energy stays right)
  vC.a *= min(1.0, aA.w / (uPx.x * z));
}`;
const FRAG = /* glsl */`
uniform vec3 uSunCol, uAmbCol; uniform float uGain;
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ; varying vec3 vW;
#include <common>
${ATMOS_GLSL}
${FX_SOFT_GLSL}
void main(){
  float vis = step(0.5, fxSoft(vZ, 0.04));
  float r2 = dot(vUv, vUv);
  if (vis < 0.5 || r2 > 1.0) discard;
  vec3 col; float a;
  if (vKind < 0.5) {
    // matte chip: a lump, lit from above
    float nz = sqrt(1.0 - r2);
    float lit = 0.45 + 0.55 * clamp(vUv.y * 0.6 + nz * 0.7, 0.0, 1.0);
    col = vC.rgb * (uSunCol * lit * atSunVis(vW) + uAmbCol * (0.6 + 0.4 * vUv.y));
    a = vC.a * smoothstep(1.0, 0.7, r2);
  } else if (vKind < 1.5) {
    float core = exp(-vUv.y * vUv.y * 5.0) * (1.0 - smoothstep(0.6, 1.0, abs(vUv.x)));
    col = vC.rgb * core * uGain * vC.a; a = 0.0;          // additive
  } else {
    float core = exp(-vUv.y * vUv.y * 4.0) * (1.0 - smoothstep(0.5, 1.0, abs(vUv.x)));
    // a drop is a tiny lens: it shows the brightest thing around (sun or lamps), faintly the sky
    col = (uSunCol * atSunVis(vW) * 0.55 + uAmbCol * 0.9 + vC.rgb) * core;
    a = vC.a * core * 0.55; col *= a;
    gl_FragColor = vec4(col, a); return;
  }
  gl_FragColor = vec4(col * (vKind < 0.5 ? a : 1.0), a);
}`;

export class Bits {
  constructor(scene, opts = {}) {
    this.scene = scene; this.stage = null;
    const N = this.max = opts.max ?? 700;
    const f = () => new Float32Array(N);
    this.x = f(); this.y = f(); this.z = f(); this.vx = f(); this.vy = f(); this.vz = f(); this.age = f(); this.life = f(); this.size = f();
    this.r = f(); this.g = f(); this.b = f(); this.kind = new Uint8Array(N); this.rest = new Uint8Array(N);
    this._head = 0; this.live = 0;
    this.groundY = null; this.gravity = 9.81;
    let s = 0x51ed270b;
    this._rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = this.geometry = new THREE.InstancedBufferGeometry();
    geo.setIndex(quad.index); geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
    this._buf = new Float32Array(N * STRIDE);
    const ib = this._ib = new THREE.InstancedInterleavedBuffer(this._buf, STRIDE, 1); ib.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    geo.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    geo.setAttribute('aC', new THREE.InterleavedBufferAttribute(ib, 4, 8));
    geo.instanceCount = 0;
    this.uniforms = { uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmbCol: { value: new THREE.Color(0.3, 0.3, 0.3) }, uGain: { value: 9 }, uPx: { value: new THREE.Vector2(0.002, 0) }, ...ATMOS.uniforms };
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const m = this.mesh = new THREE.Mesh(geo, this.material);
    m.name = 'FxBits'; m.frustumCulled = false; m.renderOrder = 28; m.matrixAutoUpdate = false;
    m.onBeforeRender = (renderer, sc, camera) => {
      const h = renderer.getRenderTarget() ? renderer.getRenderTarget().height : renderer.domElement.height;
      this.uniforms.uPx.value.x = (2 * 1.3 / h) / camera.projectionMatrix.elements[5];
    };
    scene.add(m);
  }
  setStage(stage) { if (!stage || this.stage === stage) return; this.stage = stage; this.scene.remove(this.mesh); stage.add(this.mesh); stage.adopt(this.material); }
  setEnvironment(e = {}) {
    const k = 1 / Math.PI;
    if (e.sunColor) this.uniforms.uSunCol.value.copy(e.sunColor).multiplyScalar(k);
    if (e.ambient) this.uniforms.uAmbCol.value.copy(e.ambient).multiplyScalar(k);
    if (e.groundY !== undefined) this.groundY = e.groundY;
  }

  /**
   * @param kind CHIP | SPARK | DROP   @param pos, vel world (vel = velocity the pieces start from)
   * @param o { n = 1, spread = 1 (m/s random), up = 1 (m/s upward bias), color: THREE.Color, size (m), life (s), jitter (m) }
   */
  spawn(kind, pos, vel, o = {}) {
    const rnd = this._rnd, N = this.max, n = o.n ?? 1, sp = o.spread ?? 1, up = o.up ?? 1, c = o.color, sz = o.size ?? 0.015, life = o.life ?? 0.8, jit = o.jitter ?? 0.05;
    for (let k = 0; k < n; k++) {
      const i = this._head; this._head = (i + 1) % N;
      const th = rnd() * 6.2831853, cz = rnd() * 2 - 1, sr = Math.sqrt(1 - cz * cz), m = sp * (0.35 + 0.65 * rnd());
      this.x[i] = pos.x + (rnd() - 0.5) * jit; this.y[i] = pos.y + rnd() * jit * 0.5; this.z[i] = pos.z + (rnd() - 0.5) * jit;
      this.vx[i] = (vel ? vel.x : 0) + Math.cos(th) * sr * m; this.vy[i] = (vel ? vel.y : 0) + Math.abs(cz) * m * 0.7 + up * (0.4 + 0.6 * rnd()); this.vz[i] = (vel ? vel.z : 0) + Math.sin(th) * sr * m;
      this.age[i] = 0; this.life[i] = life * (0.6 + 0.8 * rnd()); this.size[i] = sz * (0.6 + 0.8 * rnd());
      const v = 0.8 + 0.4 * rnd();
      this.r[i] = (c ? c.r : 1) * v; this.g[i] = (c ? c.g : 1) * v; this.b[i] = (c ? c.b : 1) * v;
      this.kind[i] = kind; this.rest[i] = 0;
    }
  }
  clear() { this.life.fill(0); this.live = 0; this.geometry.instanceCount = 0; }

  update(dt) {
    const N = this.max, x = this.x, y = this.y, z = this.z, vx = this.vx, vy = this.vy, vz = this.vz, age = this.age, life = this.life, kind = this.kind, rest = this.rest;
    const g = this.gravity * dt, gf = this.groundY, buf = this._buf, size = this.size;
    let o = 0, n = 0;
    for (let i = 0; i < N; i++) {
      const L = life[i]; if (L <= 0) continue;
      const a = age[i] + dt; if (a >= L) { life[i] = 0; continue; }
      age[i] = a;
      const kd = kind[i];
      if (!rest[i] && dt > 0) {
        const dr = 1 / (1 + (kd === DROP ? 1.6 : kd === SPARK ? 0.9 : 0.35) * dt);
        vx[i] *= dr; vz[i] *= dr; vy[i] = vy[i] * dr - g;
        x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt;
        const gy = (gf ? gf(x[i], z[i]) : 0) + size[i] * 0.4;
        if (y[i] < gy) {
          y[i] = gy;
          if (kd === DROP) { life[i] = 0; continue; }                                  // drops end where they land
          const vv = -vy[i];
          if (vv < 0.7 && vx[i] * vx[i] + vz[i] * vz[i] < 0.5) { rest[i] = 1; vx[i] = vy[i] = vz[i] = 0; }
          else { vy[i] = vv * (kd === SPARK ? 0.38 : 0.28); vx[i] *= 0.62; vz[i] *= 0.62; }
        }
      }
      const k = a / L, sz = size[i];
      let fade, tx, ty, tz;
      if (kd === SPARK) { fade = (1 - k) * (1 - k); const tl = 0.018; tx = vx[i] * tl; ty = vy[i] * tl; tz = vz[i] * tl; }
      else if (kd === DROP) { fade = 1 - k * k; const tl = 0.02; tx = vx[i] * tl; ty = vy[i] * tl; tz = vz[i] * tl; }
      else { fade = k > 0.8 ? (1 - k) * 5 : 1; tx = ty = tz = 0; }
      buf[o] = x[i]; buf[o + 1] = y[i]; buf[o + 2] = z[i]; buf[o + 3] = sz;
      buf[o + 4] = x[i] - tx; buf[o + 5] = y[i] - ty; buf[o + 6] = z[i] - tz; buf[o + 7] = kd;
      if (kd === SPARK) {                                                             // cooling: white-yellow → orange → dull red
        const h = 1 - k; buf[o + 8] = this.r[i]; buf[o + 9] = this.g[i] * (0.25 + 0.75 * h); buf[o + 10] = this.b[i] * h * h * 0.6;
      } else { buf[o + 8] = this.r[i]; buf[o + 9] = this.g[i]; buf[o + 10] = this.b[i]; }
      buf[o + 11] = fade;
      o += STRIDE; n++;
    }
    this.live = n; this.geometry.instanceCount = n;
    if (n > 0) { this._ib.clearUpdateRanges(); this._ib.addUpdateRange(0, o); this._ib.needsUpdate = true; }
  }
  dispose() { (this.mesh.parent || this.scene).remove(this.mesh); this.geometry.dispose(); this.material.dispose(); }
}
