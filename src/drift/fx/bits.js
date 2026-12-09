// DRIFT WORLD — loose bits: everything small and ballistic that a sliding car throws up.
//
//   const bits = new Bits(scene, { max: 800 });  bits.setStage(stage);
//   bits.setEnvironment({ sunDir, sunColor, ambient, groundY });
//   bits.spawn(kind, pos, vel, { n, spread, color, size, life, up });      // a handful of similar pieces
//   bits.add(kind, x, y, z, vx, vy, vz, size, life, r, g, b, bounce, temp); // one piece, fully specified (sparks)
//   bits.setGlow(i, pos, radius, color, intensity);                         // light pooled on the road (i = 0..3)
//   bits.update(dt);
//
// kinds  CHIP  matte pieces lit by the scene (rubber marbles, gravel, dirt clods, snow clumps, paint flecks, cone plastic)
//        SPARK incandescent metal: every grain has its own size, speed, life, starting heat and bounciness; it flies
//              under gravity and air drag (fine grains slow down sooner), loses energy on every bounce off the road,
//              rolls out and lies glowing; it cools from white-yellow through orange to dull red and flickers; drawn as
//              a streak one frame of motion long. A big grain can shed a couple of fine ones where it lands.
//        DROP  water drops: short bright streaks that catch the light (spray on the wet lot)
// One instanced draw, a struct-of-arrays ring, no per-frame allocation. Pieces are a centimetre or two across, so they
// are kept at least ~1.3 px wide on screen and dimmed by the same ratio.
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../../run/atmos.js';
import { FX_SOFT_GLSL, streamBuffer, streamUpload } from './stage.js';

export const CHIP = 0, SPARK = 1, DROP = 2;
const GLOW = 3, GLOWS = 4;
const STRIDE = 12;   // ax ay az size | bx by bz kind | r g b fade

const VERT = /* glsl */`
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
uniform vec2 uPx;                    // 1.3 px in view units at 1 m
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ; varying vec3 vW;
void main(){
  vUv = uv * 2.0 - 1.0; vC = aC; vKind = aB.w; vW = aA.xyz;
  vec2 q = position.xy;                                   // -0.5..0.5
  if (aB.w > 2.5) {
    // light pooled on the road: a disc lying on the ground
    vec4 mv = viewMatrix * vec4(aA.xyz + vec3(q.x * 2.0 * aA.w, 0.03, q.y * 2.0 * aA.w), 1.0);   // [spark2] 3 cm up: drawn in the main scene, depth tested
    gl_Position = projectionMatrix * mv; vZ = -mv.z;
    return;
  }
  vec3 a = (viewMatrix * vec4(aA.xyz, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(aB.xyz, 1.0)).xyz;
  float z = max(-a.z, 0.05);
  float w = max(aA.w, uPx.x * z);                         // never thinner than ~1.3 px
  vec3 ax = b - a; float l = length(ax.xy);
  vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
  vec3 p = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vZ = -p.z;
  // a piece narrower than the minimum width is dimmed by the same ratio (energy stays right)
  float thin = min(1.0, aA.w / (uPx.x * z));
  vC.a *= aB.w > 0.5 && aB.w < 1.5 ? max(0.45, sqrt(thin)) : thin;   // a spark is a light source far brighter than the frame can hold: it stays a bright point at any distance
}`;
const FRAG = /* glsl */`
uniform vec3 uSunCol, uAmbCol; uniform float uGain;
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ; varying vec3 vW;
#include <common>
${ATMOS_GLSL}
${FX_SOFT_GLSL}
void main(){
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  if (vKind > 2.5) {
    float g = 1.0 - r2; g *= g * g;
    #ifdef FX_STAGE
      g *= 1.0 - smoothstep(0.15, 0.5 + 0.03 * vZ, abs(fxSceneZ() - vZ));   // only where the scene really is the road there
    #endif
    gl_FragColor = vec4(vC.rgb * vC.a * g, 0.0); return;
  }
  if (fxSoft(vZ, 0.04) < 0.2) discard;                      // hard against the scene; still there behind car glass
  vec3 col; float a;
  if (vKind < 0.5) {
    // matte chip: a lump, lit from above
    float nz = sqrt(1.0 - r2);
    float lit = 0.45 + 0.55 * clamp(vUv.y * 0.6 + nz * 0.7, 0.0, 1.0);
    col = vC.rgb * (uSunCol * lit * atSunVis(vW) + uAmbCol * (0.6 + 0.4 * vUv.y));
    a = vC.a * smoothstep(1.0, 0.7, r2);
  } else if (vKind < 1.5) {
    // hot head, cooler tail: the head of the streak is where the grain is now
    float core = exp(-vUv.y * vUv.y * 7.5) * (1.0 - smoothstep(0.7, 1.0, abs(vUv.x))) * (1.0 + 0.8 * exp(-vUv.y * vUv.y * 30.0));   // [spark2] a tighter white-hot core
    col = vC.rgb * core * (0.45 + 0.55 * smoothstep(1.0, -0.6, vUv.x)) * uGain * vC.a; a = 0.0;          // additive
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
    const N = this.max = opts.max ?? 800;
    const f = () => new Float32Array(N);
    this.x = f(); this.y = f(); this.z = f(); this.vx = f(); this.vy = f(); this.vz = f(); this.age = f(); this.life = f(); this.size = f();
    this.r = f(); this.g = f(); this.b = f(); this.bnc = f(); this.tmp = f();
    this.kind = new Uint8Array(N); this.rest = new Uint8Array(N); this.hops = new Uint8Array(N);
    this._head = 0; this.live = 0; this.frame = 0;
    this.groundY = null; this.gravity = 9.81;
    this.glow = []; for (let i = 0; i < GLOWS; i++) this.glow.push({ on: 0, x: 0, y: 0, z: 0, r: 1, cr: 0, cg: 0, cb: 0 });
    let s = 0x51ed270b;
    this._rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = this.geometry = new THREE.InstancedBufferGeometry();
    geo.setIndex(quad.index); geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
    this._buf = new Float32Array((N + GLOWS) * STRIDE);
    const ib = this._ib = streamBuffer(new THREE.InstancedInterleavedBuffer(this._buf, STRIDE, 1));
    geo.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    geo.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    geo.setAttribute('aC', new THREE.InterleavedBufferAttribute(ib, 4, 8));
    geo.instanceCount = 0;
    this.uniforms = { uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmbCol: { value: new THREE.Color(0.3, 0.3, 0.3) }, uGain: { value: 18 }, uPx: { value: new THREE.Vector2(0.002, 0) }, ...ATMOS.uniforms };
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

  /** One piece. bounce = share of the vertical speed kept per bounce; temp = starting heat 0..1 (sparks). */
  add(kind, x, y, z, vx, vy, vz, size, life, r, g, b, bounce, temp) {
    const i = this._head; this._head = (i + 1) % this.max;
    this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.age[i] = 0; this.life[i] = life; this.size[i] = size; this.r[i] = r; this.g[i] = g; this.b[i] = b;
    this.kind[i] = kind; this.rest[i] = 0; this.hops[i] = 0; this.bnc[i] = bounce ?? (kind === SPARK ? 0.38 : 0.28); this.tmp[i] = temp ?? 1;
    return i;
  }

  /**
   * A handful of similar pieces from one point.
   * @param kind CHIP | SPARK | DROP   @param pos, vel world (vel = velocity the pieces start from)
   * @param o { n = 1, spread = 1 (m/s random), up = 1 (m/s upward bias), color: THREE.Color, size (m), life (s), jitter (m) }
   */
  spawn(kind, pos, vel, o = {}) {
    const rnd = this._rnd, n = o.n ?? 1, sp = o.spread ?? 1, up = o.up ?? 1, c = o.color, sz = o.size ?? 0.015, life = o.life ?? 0.8, jit = o.jitter ?? 0.05;
    for (let k = 0; k < n; k++) {
      const th = rnd() * 6.2831853, cz = rnd() * 2 - 1, sr = Math.sqrt(1 - cz * cz), m = sp * (0.35 + 0.65 * rnd()), v = 0.8 + 0.4 * rnd();
      this.add(kind, pos.x + (rnd() - 0.5) * jit, pos.y + rnd() * jit * 0.5, pos.z + (rnd() - 0.5) * jit,
        (vel ? vel.x : 0) + Math.cos(th) * sr * m, (vel ? vel.y : 0) + Math.abs(cz) * m * 0.7 + up * (0.4 + 0.6 * rnd()), (vel ? vel.z : 0) + Math.sin(th) * sr * m,
        sz * (0.6 + 0.8 * rnd()), life * (0.6 + 0.8 * rnd()), (c ? c.r : 1) * v, (c ? c.g : 1) * v, (c ? c.b : 1) * v);
    }
  }

  /** Light pooled on the road under something hot (i = 0..3). intensity 0 switches it off; it is not persistent: set it every frame. */
  setGlow(i, pos, radius, color, intensity) {
    const G = this.glow[i]; if (!G) return;
    if (!(intensity > 0.003) || !pos) { G.on = 0; return; }
    G.on = 1; G.x = pos.x; G.y = pos.y; G.z = pos.z; G.r = radius; G.cr = color.r * intensity; G.cg = color.g * intensity; G.cb = color.b * intensity;
  }
  clear() { this.life.fill(0); this.live = 0; this.geometry.instanceCount = 0; for (const G of this.glow) G.on = 0; }

  update(dt) {
    const N = this.max, x = this.x, y = this.y, z = this.z, vx = this.vx, vy = this.vy, vz = this.vz, age = this.age, life = this.life, kind = this.kind, rest = this.rest;
    const g = this.gravity * dt, gf = this.groundY, buf = this._buf, size = this.size, bnc = this.bnc, tmp = this.tmp, hops = this.hops, rnd = this._rnd;
    const fr = ++this.frame;
    let o = 0, n = 0;
    for (const G of this.glow) {                             // drawn first: sparks go over their own light
      if (!G.on) continue;
      buf[o] = G.x; buf[o + 1] = G.y + 0.03; buf[o + 2] = G.z; buf[o + 3] = G.r; buf[o + 4] = 0; buf[o + 5] = 0; buf[o + 6] = 0; buf[o + 7] = GLOW;
      buf[o + 8] = G.cr; buf[o + 9] = G.cg; buf[o + 10] = G.cb; buf[o + 11] = 1; o += STRIDE; n++; G.on = 0;
    }
    let live = 0;
    for (let i = 0; i < N; i++) {
      const L = life[i]; if (L <= 0) continue;
      const a = age[i] + dt; if (a >= L) { life[i] = 0; continue; }
      age[i] = a;
      const kd = kind[i], sz = size[i];
      if (!rest[i] && dt > 0) {
        // air drag: a fine grain has far more surface for its mass than a big one
        const dk = kd === DROP ? 1.6 : kd === SPARK ? 0.35 + 0.0045 / sz : 0.35, dr = 1 / (1 + dk * dt);
        vx[i] *= dr; vz[i] *= dr; vy[i] = vy[i] * dr - g;
        x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt;
        const gy = (gf ? gf(x[i], z[i]) : 0) + sz * 0.4;
        if (y[i] < gy) {
          y[i] = gy;
          if (kd === DROP) { life[i] = 0; continue; }                                  // drops end where they land
          const vv = -vy[i], h2 = vx[i] * vx[i] + vz[i] * vz[i];
          if (vv < 0.7 && h2 < 0.5) { rest[i] = 1; vx[i] = vy[i] = vz[i] = 0; }
          else {
            // every landing costs energy: some of the fall comes back, the slide along the road is scrubbed
            const e = bnc[i] * (0.75 + 0.5 * rnd());
            vy[i] = vv * e; const fk = 0.5 + 0.3 * rnd(); vx[i] *= fk; vz[i] *= fk;
            if (kd === SPARK) {
              tmp[i] *= 0.9;                                                           // the cold road takes heat
              // a heavy grain breaks up a little where it lands
              if (sz > 0.009 && hops[i] < 2 && vv > 2.2 && rnd() < 0.55) {
                const m = 1 + (rnd() * 2 | 0);
                for (let q = 0; q < m; q++) this.add(SPARK, x[i], gy, z[i], vx[i] * (0.5 + rnd()) + (rnd() - 0.5) * 2.5, vv * (0.25 + 0.5 * rnd()), vz[i] * (0.5 + rnd()) + (rnd() - 0.5) * 2.5,
                  0.0025 + 0.003 * rnd(), 0.12 + 0.3 * rnd(), this.r[i], this.g[i], this.b[i], 0.3, tmp[i] * 0.85);
              }
            }
            if (hops[i] < 255) hops[i]++;
          }
        }
      }
      const k = a / L;
      let fade, tx, ty, tz, cr = this.r[i], cg = this.g[i], cb = this.b[i];
      if (kd === SPARK) {
        // heat: falls off over the grain's life, a touch faster at first; flicker as it tumbles
        const T = tmp[i] * (1 - k) * (1 - 0.35 * k);
        let hr, hg, hb;
        if (T > 0.75) { const u = (T - 0.75) * 4; hr = 1; hg = 0.86 + 0.12 * u; hb = 0.5 + 0.38 * u; }
        else if (T > 0.45) { const u = (T - 0.45) / 0.3; hr = 1; hg = 0.5 + 0.36 * u; hb = 0.1 + 0.4 * u; }
        else if (T > 0.2) { const u = (T - 0.2) / 0.25; hr = 0.85 + 0.15 * u; hg = 0.18 + 0.32 * u; hb = 0.02 + 0.08 * u; }
        else { const u = T / 0.2; hr = 0.3 + 0.55 * u; hg = 0.03 + 0.15 * u; hb = 0.02 * u; }
        const fl = 0.72 + 0.56 * (((Math.imul(i, 2654435761) + Math.imul(fr, 40503)) >>> 24) / 255);
        fade = (0.05 + 1.15 * T * T) * fl * (k > 0.9 ? (1 - k) * 10 : 1);
        cr *= hr; cg *= hg; cb *= hb;
        const tl = 0.03; tx = vx[i] * tl; ty = vy[i] * tl; tz = vz[i] * tl;          // one frame of motion
      } else if (kd === DROP) { fade = 1 - k * k; const tl = 0.02; tx = vx[i] * tl; ty = vy[i] * tl; tz = vz[i] * tl; }
      else { fade = k > 0.8 ? (1 - k) * 5 : 1; tx = ty = tz = 0; }
      buf[o] = x[i]; buf[o + 1] = y[i]; buf[o + 2] = z[i]; buf[o + 3] = sz;
      buf[o + 4] = x[i] - tx; buf[o + 5] = y[i] - ty; buf[o + 6] = z[i] - tz; buf[o + 7] = kd;
      buf[o + 8] = cr; buf[o + 9] = cg; buf[o + 10] = cb; buf[o + 11] = fade;
      o += STRIDE; n++; live++;
    }
    this.live = live; this.geometry.instanceCount = n;
    streamUpload(this._ib, o);
  }
  dispose() { (this.mesh.parent || this.scene).remove(this.mesh); this.geometry.dispose(); this.material.dispose(); }
}
