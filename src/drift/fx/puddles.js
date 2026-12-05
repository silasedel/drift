// DRIFT WORLD — standing water: the puddles a wet map's road shader draws (the lot) and what the tires do to them.
//
//   const P = new Puddles(game, stage);      // DriftFX makes one (stage = the soft-particle FX stage, or null)
//   P.setMap(road);                          // on when the road draws standing water (road uniform uWet > 0.05)
//   P.update(dt, live);                      // once per frame, after the car moved
//
//   puddleAt(road, uWet, x, z, hint, out)    the same standing-water mask the road shader draws (road.js, `wetM`), on
//                                            the CPU: out.mask 0..1 (water on the surface), out.depth 0..1 (how far into
//                                            the patch, i.e. how deep), out.water = mask x depth share (what a tire meets)
//   spray   GPU particles, stateless: each one is written once at birth (position, velocity, drag, kind) and the vertex
//           shader flies it in closed form (gravity + air drag + wind). One instanced draw on the FX stage (soft against
//           the scene depth), lit by the sun, the map's nearest lamps, the car's head and tail lamps (forward scatter:
//           a drop between you and a lamp flares). Kinds:
//             DROP   1-6 mm drops, a streak one shutter long, that fall back and end where they land (and ring the water)
//             SHEET  torn fragments of the water sheet thrown out of the contact patch, translucent, short-lived
//             MIST   the fine spray at speed: soft puffs that hang, grow and drift in the wake
//           Per wheel: a sheet fanned sideways and back out of the contact patch (both sides, mostly outboard), a rooster
//           tail of drops off the back of the tire at speed (tread water, more with wheelspin), a lateral wall thrown in the
//           slide direction when the tire is sliding sideways through the water, mist above ~50 km/h. Amount follows the
//           depth of the water under the tire, the wheel's speed and its slip; a budget caps it (quality tier, LOW smoke).
//   field   one half-float texture around the car (R water height, G last height, B wetness of the tire tracks), stepped
//           every frame on the GPU: the wheels push a bow wave through the puddle, falling drops and rain ring it, the
//           ripples spread and die out (wave equation); the tracks a wet tire lays on dry tarmac dry out over ~10 s.
//           The road shader reads it (road.js `tWetField`): ripples bend the puddle's mirror, the tracks are darker and
//           glossier than the damp road round them and break up as they dry.
//   grip    a tire in standing water loses 10-25% of its friction (depth, speed: aquaplaning starts), a little while it is
//           still wet after: written to veh.wetGrip[i], a pure scale on that wheel's friction in vehicle.js.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { FX_SOFT_GLSL, streamBuffer, streamUpload } from './stage.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fract = (x) => x - Math.floor(x);

// ---------------------------------------------------------------------------------------------- the puddle mask (CPU)
// road.js: rhash / rnoise / pud / pudLo / wetM, term for term (keep the two in step)
function rhash(x, y) {
  const a = fract(x * 0.1031), b = fract(y * 0.1031);
  const d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33);
  return fract((a + d + b + d) * (a + d));
}
function rnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = rhash(ix, iy), b = rhash(ix + 1, iy), c = rhash(ix, iy + 1), d = rhash(ix + 1, iy + 1);
  const ab = a + (b - a) * fx, cd = c + (d - c) * fx;
  return ab + (cd - ab) * fy;
}
const _S = {};
/** Standing water at (x, z) on `road` whose shader wetness is uWet (0 = none). */
export function puddleAt(road, uWet, x, z, hint, out = {}) {
  out.mask = 0; out.depth = 0; out.water = 0;
  if (!(uWet > 0.01) || !road) return out;
  road.surface(x, z, hint, _S);
  out.y = _S.y; out.s = _S.s;
  if (_S.kind !== 'road' || _S.hole) return out;
  let rs = _S.s; const rt = _S.t;
  if (road.loop && road.lapLength) { const kq = Math.max(1, Math.round(road.lapLength / 12)) * 12 / road.lapLength, s0 = (road.ia || 0) * road.ds; rs = s0 + (rs - s0) * kq; }
  const big = rnoise(rt * 0.11, rs * 0.11), fine = rnoise(rt * 3.0, rs * 0.7);
  const pud = big * 0.75 + rnoise(rt * 0.035, rs * 0.035) * 0.6 + (rnoise(rt * 0.9, rs * 0.9) - 0.5) * 0.08;
  const lo = 0.93 - 0.24 * uWet, q = pud + (fine - 0.5) * 0.05;
  out.mask = smooth(lo, lo + 0.1, q);
  out.depth = clamp((q - lo) / 0.24, 0, 1);
  out.water = out.mask * (0.3 + 0.7 * out.depth);
  return out;
}

// ---------------------------------------------------------------------------------------------- the water field (GPU)
const IMP = 16;
const FIELD_VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FIELD_FS = /* glsl */`
  precision highp float;
  uniform sampler2D tPrev; uniform vec2 uShift; uniform float uTexel, uK, uKeep, uDecay;
  uniform vec4 uWin;                       // centre x, centre z, size (m)
  uniform vec4 uImp[${IMP}]; uniform int uImpN;   // x, z, radius, push (- = down)
  uniform vec4 uSegA[4]; uniform vec4 uSegB[4];   // (ax, az, bx, bz), (half width, wet at a, wet at b, on)
  varying vec2 vUv;
  vec4 rd(vec2 uv) { uv += uShift; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0); return texture2D(tPrev, uv); }
  void main() {
    vec4 c = rd(vUv);
    float h = c.r, hp = c.g;
    float lap = rd(vUv + vec2(uTexel, 0.0)).r + rd(vUv - vec2(uTexel, 0.0)).r + rd(vUv + vec2(0.0, uTexel)).r + rd(vUv - vec2(0.0, uTexel)).r - 4.0 * h;
    float hn = (h + (h - hp) * uKeep + uK * lap) * 0.996;
    vec2 wp = uWin.xy + (vUv - 0.5) * uWin.z;
    for (int i = 0; i < ${IMP}; i++) { if (i >= uImpN) break; vec4 I = uImp[i]; vec2 d = wp - I.xy; hn += I.w * exp(-dot(d, d) / (I.z * I.z)); }
    float wet = c.b * uDecay;
    for (int i = 0; i < 4; i++) {
      vec4 A = uSegA[i], B = uSegB[i]; if (B.w < 0.5) continue;
      vec2 pa = wp - A.xy, ba = A.zw - A.xy; float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
      float d = length(pa - ba * t);
      wet = max(wet, mix(B.y, B.z, t) * (1.0 - smoothstep(B.x * 0.6, B.x + 0.02, d)));
    }
    gl_FragColor = vec4(clamp(hn, -1.0, 1.0), h, wet, 1.0);
  }`;

class WetField {
  constructor(renderer, res, size) {
    this.r = renderer; this.res = res; this.size = size; this.texel = size / res;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
    this.rt = [new THREE.WebGLRenderTarget(res, res, o), new THREE.WebGLRenderTarget(res, res, o)]; this.cur = 0;
    for (const t of this.rt) t.texture.name = 'WetField';
    this.uniforms = {
      tPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uTexel: { value: 1 / res }, uK: { value: 0.03 }, uKeep: { value: 0.99 }, uDecay: { value: 1 },
      uWin: { value: new THREE.Vector4(0, 0, size, 0) }, uImpN: { value: 0 },
      uImp: { value: Array.from({ length: IMP }, () => new THREE.Vector4()) },
      uSegA: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uSegB: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
    };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: FIELD_VS, fragmentShader: FIELD_FS, uniforms: this.uniforms, depthTest: false, depthWrite: false, toneMapped: false }));
    this.cx = 0; this.cz = 0; this.nImp = 0; this.nSeg = 0; this._fresh = true;
  }
  get texture() { return this.rt[this.cur].texture; }
  /** Centre the window on (x, z) (snapped to whole texels, so recentring never blurs what is there). */
  follow(x, z) {
    const T = this.texel, lim = this.size * 0.16;
    if (!this._fresh && Math.abs(x - this.cx) < lim && Math.abs(z - this.cz) < lim) { this.uniforms.uShift.value.set(0, 0); return; }
    const nx = Math.round(x / T) * T, nz = Math.round(z / T) * T;
    this.uniforms.uShift.value.set(this._fresh ? 9 : (nx - this.cx) / this.size, this._fresh ? 9 : (nz - this.cz) / this.size);   // fresh: read nothing (all zero)
    this.cx = nx; this.cz = nz; this._fresh = false;
  }
  impulse(x, z, radius, push) {
    if (this.nImp >= IMP) return; const r = Math.max(radius, this.texel * 0.8);
    if (Math.abs(x - this.cx) > this.size * 0.5 || Math.abs(z - this.cz) > this.size * 0.5) return;
    this.uniforms.uImp.value[this.nImp++].set(x, z, r, push);
  }
  track(ax, az, bx, bz, halfW, wa, wb) { if (this.nSeg >= 4) return; const k = this.nSeg++; this.uniforms.uSegA.value[k].set(ax, az, bx, bz); this.uniforms.uSegB.value[k].set(Math.max(halfW, this.texel * 0.75), wa, wb, 1); }
  step(dt) {
    const U = this.uniforms, h = Math.min(Math.max(dt, 1 / 240), 1 / 30), c = 0.75;          // ripple speed in a centimetre of water (m/s)
    U.uK.value = Math.min(0.45, (c * h / this.texel) ** 2); U.uKeep.value = Math.exp(-h * 2.4);   // a ring is gone in ~1.5 s
    U.uDecay.value = Math.exp(-h / 4.2);                                                         // tracks: e-fold ~4 s, gone by ~12 s
    U.uWin.value.set(this.cx, this.cz, this.size, 0); U.uImpN.value = this.nImp;
    for (let k = this.nSeg; k < 4; k++) U.uSegB.value[k].w = 0;
    U.tPrev.value = this.rt[this.cur].texture;
    const r = this.r, prev = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    this.cur ^= 1; r.setRenderTarget(this.rt[this.cur]); this.quad.render(r); r.setRenderTarget(prev); r.autoClear = ac;
    this.nImp = 0; this.nSeg = 0; U.uShift.value.set(0, 0);
  }
  reset() { this._fresh = true; }
  dispose() { for (const t of this.rt) t.dispose(); this.quad.material.dispose(); this.quad.dispose(); }
}

// ---------------------------------------------------------------------------------------------- spray (GPU particles)
export const DROP = 0, SHEET = 1, MIST = 2, SPRAY = 3;
const STRIDE = 12;   // x y z birth | vx vy vz life | size kind drag groundY
const LAMPS = 4, SPOTS = 4;
// kinds: DROP  a drop a few mm across: a short, round, slightly blurred bead (one fraction of a shutter long)
//        SHEET a torn fragment of the water sheet, translucent
//        MIST  the finest spray: big faint puffs that hang in the wake
//        SPRAY the body of the spray: soft, semi-opaque white puffs, fewer and larger than drops, that together read as a
//              volume (the rooster tail, the fan off the tire, the wall a sliding tire throws)
const SP_VERT = /* glsl */`
  attribute vec4 a0; attribute vec4 a1; attribute vec4 a2;
  uniform float uTime, uShutter, uGain; uniform vec2 uPx; uniform vec3 uWind;
  uniform vec3 uSunDir, uSunCol, uAmb;
  uniform vec4 uLampPos[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}]; uniform int uLampN;
  uniform vec4 uSpotPos[${SPOTS}]; uniform vec4 uSpotDir[${SPOTS}]; uniform vec3 uSpotCol[${SPOTS}];
  varying vec2 vUv; varying vec4 vCol; varying float vZ; varying float vKind; varying float vSoft;
  // Henyey-Greenstein, x4pi (1 = isotropic): water scatters light strongly forward
  float ph(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5); }
  float hsh(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    float age = uTime - a0.w, life = a1.w, kind = a2.y;
    vUv = uv * 2.0 - 1.0; vKind = kind; vZ = 1.0; vSoft = 0.1;
    if (age < 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    float seed = hsh(dot(a0.xyz, vec3(12.9898, 78.233, 37.719)) + a0.w * 91.31);
    float spray = step(2.5, kind), mist = step(1.5, kind) * (1.0 - spray), soft = mist + spray, sheet = step(0.5, kind) * (1.0 - soft);
    float k = a2.z, gm = mix(mix(1.0, 0.035, mist), 0.3, spray);
    vec3 vt = uWind * mix(0.3, 1.0, soft) + vec3(0.0, -9.81 * gm, 0.0) / k;           // terminal velocity
    float e = exp(-k * age);
    vec3 p = a0.xyz + vt * age + (a1.xyz - vt) * (1.0 - e) / k;
    vec3 vel = vt + (a1.xyz - vt) * e;
    float size = a2.x * (1.0 + age * (sheet * 1.0 + mist * 1.6 + spray * 0.9));   // [spray] puffs grow less: they read as clouds
    if (soft > 0.5) p.y = max(p.y, a2.w + size * 0.3);
    else if (p.y < a2.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }   // landed
    vec3 a = (viewMatrix * vec4(p, 1.0)).xyz;
    float z = max(-a.z, 0.05);
    float w = max(size * (kind < 0.5 ? 2.2 : 1.0), uPx.x * z);                     // a drop's quad holds its soft rim
    // [perf] soft puffs are fill: none right against the lens, faded in from 2 m, and never more than ~1/10 of the view tall
    if (soft > 0.5 && z < 0.8) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    if (soft > 0.5) w = min(w, 0.07 * z);
    vec2 q = position.xy;                                                              // -0.5..0.5
    vec3 pos;
    if (soft > 0.5) {
      // round, a little drawn out along the motion while the puff is fast (spray), turned at random
      vec3 b = (viewMatrix * vec4(p - vel * 0.05 * spray, 1.0)).xyz; vec2 m = b.xy - a.xy; float l = length(m);
      float ang = seed * 6.2831; vec2 dir = l > 1e-4 ? m / l : vec2(cos(ang), sin(ang));
      vec2 qq = vec2(q.x * (1.0 + min(l / max(w, 1e-3), 1.5)), q.y) * w * 2.0;
      pos = a + vec3(dir * qq.x + vec2(-dir.y, dir.x) * qq.y, 0.0) - vec3(m * 0.5, 0.0);
    } else {
      vec3 b = (viewMatrix * vec4(p - vel * uShutter * (sheet > 0.5 ? 1.6 : 0.45), 1.0)).xyz;   // a short blur, not a spark's streak
      vec3 ax = b - a; float l = length(ax.xy); vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
      pos = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
    }
    gl_Position = projectionMatrix * vec4(pos, 1.0);
    vZ = -pos.z; vSoft = 0.04 + 0.06 * sheet + 0.66 * mist + 0.35 * spray;
    // light: sky / ground fill, the sun, the nearest lamps, the head lamps; all through the water's phase function.
    // A drop is a lens: it shows the bright sky and surroundings refracted, so it reads clear-white even in shade.
    vec3 V = normalize(cameraPosition - p);
    float g = mix(0.72, 0.6, soft), iso = mix(0.35, 0.5, soft);
    vec3 L = uAmb * (1.6 + 0.4 * soft);
    L += uSunCol * (iso + (1.0 - iso) * ph(dot(-uSunDir, V), g));
    for (int i = 0; i < ${LAMPS}; i++) {
      if (i >= uLampN) break;
      vec3 dl = uLampPos[i].xyz - p; float d2 = dot(dl, dl), f = clamp(1.0 - d2 * uLampPos[i].w, 0.0, 1.0);
      L += uLampCol[i] * (f * f / (1.0 + d2)) * (iso + (1.0 - iso) * ph(dot(-dl * inversesqrt(d2 + 1e-4), V), g));
    }
    vec3 Lt = vec3(0.0);
    for (int i = 0; i < ${SPOTS}; i++) {
      if (uSpotPos[i].w <= 0.0) continue;
      vec3 dl = p - uSpotPos[i].xyz; float d2 = dot(dl, dl), d = sqrt(d2 + 1e-4);
      float cone = smoothstep(uSpotDir[i].w, mix(uSpotDir[i].w, 1.0, 0.45), dot(dl / d, uSpotDir[i].xyz));
      float f = clamp(1.0 - d2 / (uSpotPos[i].w * uSpotPos[i].w), 0.0, 1.0);
      vec3 c = uSpotCol[i] * cone * (f * f / (0.3 + d2)) * (iso + (1.0 - iso) * ph(dot(dl / d, V), g));
      if (i < 2) L += c; else Lt += c;
    }
    // the tail lamps only tint: a red rim at most a fifth as bright as everything else lighting the water
    float lum = dot(L, vec3(0.3, 0.5, 0.2)), lt = dot(Lt, vec3(0.3, 0.5, 0.2));
    L += Lt * min(1.0, 0.2 * lum / max(lt, 1e-4));
    vec3 alb = mix(vec3(0.95, 0.97, 1.0), vec3(0.88, 0.91, 0.95), mist);
    // alpha: a drop is nearly opaque (a lens), sheet fragments thin, mist faint, spray semi-opaque; fade in fast, out at the end
    float a0v = (0.85 * (1.0 - sheet - soft) + 0.24 * sheet + 0.045 * mist + 0.26 * spray) * (0.65 + 0.7 * seed);
    float fade = smoothstep(0.0, 0.02 + 0.16 * mist + 0.05 * spray, age) * (soft > 0.5 ? pow(1.0 - age / life, mix(1.4, 1.1, spray)) : 1.0 - smoothstep(0.6, 1.0, age / life));
    if (soft < 0.5) a0v *= min(1.0, w / (uPx.x * z) * (kind < 0.5 ? 0.6 : 1.0));         // thinner than a pixel and a bit: dimmed, not widened
    float glint = kind < 0.5 ? 1.0 + 2.0 * pow(hsh(seed * 71.3 + floor(uTime * 20.0 + seed * 7.0)), 10.0) : 1.0;   // a drop catches the light as it tumbles
    if (soft > 0.5) a0v *= smoothstep(0.8, 2.2, z);
    vCol = vec4(L * alb * glint * uGain, a0v * fade);
  }`;
const SP_FRAG = /* glsl */`
  varying vec2 vUv; varying vec4 vCol; varying float vZ; varying float vKind; varying float vSoft;
  ${FX_SOFT_GLSL}
  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 > 1.0 || vCol.a <= 0.0) discard;
    float sh;
    if (vKind < 0.5) sh = exp(-(vUv.x * vUv.x * 2.2 + vUv.y * vUv.y) * 3.2) * (1.0 - r2);           // a soft round bead
    else if (vKind < 1.5) sh = exp(-vUv.y * vUv.y * 2.2) * (1.0 - smoothstep(0.15, 1.0, abs(vUv.x)));
    else if (vKind < 2.5) sh = exp(-r2 * 3.0) * (1.0 - r2);
    else { float n = fract(sin(dot(floor((vUv + 1.0) * 3.0), vec2(12.9898, 78.233))) * 43758.5453); sh = exp(-r2 * 2.4) * (1.0 - r2) * (0.8 + 0.2 * n); }   // spray: denser core, broken edge
    float a = vCol.a * sh * fxSoft(vZ, vSoft);
    if (a < 0.002) discard;
    gl_FragColor = vec4(vCol.rgb * a, a);
  }`;

class Spray {
  constructor(scene, stage, max) {
    this.scene = scene; this.stage = stage; this.max = max;
    this.data = new Float32Array(max * STRIDE); this.buf = new Float32Array(max * STRIDE);
    this.head = 0; this.tail = 0; this.count = 0; this.live = 0;
    const quad = new THREE.PlaneGeometry(1, 1), geo = this.geometry = new THREE.InstancedBufferGeometry();
    geo.setIndex(quad.index); geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
    const ib = this._ib = streamBuffer(new THREE.InstancedInterleavedBuffer(this.buf, STRIDE, 1));
    geo.setAttribute('a0', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    geo.setAttribute('a1', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    geo.setAttribute('a2', new THREE.InterleavedBufferAttribute(ib, 4, 8));
    geo.instanceCount = 0;
    const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4()), C3 = (n) => Array.from({ length: n }, () => new THREE.Color(0, 0, 0));
    this.uniforms = {
      uTime: { value: 0 }, uShutter: { value: 1 / 90 }, uGain: { value: 1 }, uPx: { value: new THREE.Vector2(0.002, 0) }, uWind: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.2, 0.2, 0.2) },
      uLampPos: { value: V4(LAMPS) }, uLampCol: { value: C3(LAMPS) }, uLampN: { value: 0 },
      uSpotPos: { value: V4(SPOTS) }, uSpotDir: { value: V4(SPOTS) }, uSpotCol: { value: C3(SPOTS) },
    };
    this.material = new THREE.ShaderMaterial({
      vertexShader: SP_VERT, fragmentShader: SP_FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const m = this.mesh = new THREE.Mesh(geo, this.material);
    m.name = 'FxPuddleSpray'; m.frustumCulled = false; m.renderOrder = 27; m.matrixAutoUpdate = false;
    m.onBeforeRender = (renderer, sc, camera) => {
      const h = renderer.getRenderTarget() ? renderer.getRenderTarget().height : renderer.domElement.height;
      this.uniforms.uPx.value.x = (2 * 1.3 / h) / camera.projectionMatrix.elements[5];
    };
    if (stage) { stage.add(m); stage.adopt(this.material); } else scene.add(m);
  }
  /** One particle, born now (time t). */
  add(t, kind, x, y, z, vx, vy, vz, size, life, drag, groundY) {
    const i = this.head, o = i * STRIDE, D = this.data;
    D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = t; D[o + 4] = vx; D[o + 5] = vy; D[o + 6] = vz; D[o + 7] = life;
    D[o + 8] = size; D[o + 9] = kind; D[o + 10] = drag; D[o + 11] = groundY;
    this.head = (i + 1) % this.max;
    if (this.count < this.max) this.count++; else this.tail = this.head;    // full: the oldest goes
  }
  update(t) {
    const D = this.data, N = this.max;
    // the live span is the ring from tail to head; drop the dead ones off the old end (a long-lived puff can keep a few
    // dead drops in the span a little longer: the vertex shader culls them)
    while (this.count > 0) { const o = this.tail * STRIDE; if (D[o + 3] + D[o + 7] > t) break; this.tail = (this.tail + 1) % N; this.count--; }
    const n = this.count; this.live = n; this.geometry.instanceCount = n;
    if (!n) return;
    const a = this.tail, b = a + n;
    if (b <= N) this.buf.set(D.subarray(a * STRIDE, b * STRIDE), 0);
    else { this.buf.set(D.subarray(a * STRIDE, N * STRIDE), 0); this.buf.set(D.subarray(0, (b - N) * STRIDE), (N - a) * STRIDE); }
    this.uniforms.uTime.value = t;
    streamUpload(this._ib, n * STRIDE);
  }
  clear() { this.head = this.tail = this.count = this.live = 0; this.geometry.instanceCount = 0; }
  dispose() { (this.mesh.parent || this.scene).remove(this.mesh); this.geometry.dispose(); this.material.dispose(); }
}

// ---------------------------------------------------------------------------------------------- the director
// per renderer tier: particle pool, new particles per frame at most, emission scale, field resolution and size (m)
const TIER = {
  low: { max: 3000, cap: 140, q: 0.4, res: 512, size: 64 },
  medium: { max: 6000, cap: 300, q: 0.65, res: 768, size: 80 },
  high: { max: 9000, cap: 460, q: 0.85, res: 1024, size: 96 },
  ultra: { max: 11000, cap: 560, q: 1.0, res: 1024, size: 96 },
};
const _P = {}, _P2 = {}, _v = new THREE.Vector3(), _c = new THREE.Color();

export class Puddles {
  constructor(game, stage) {
    this.game = game; this.stage = stage; this.on = false; this.time = 0;
    const r = game.renderer, gl = r && r.gl, sq = game.smoke && game.smoke.quality;
    // the LOW / MEDIUM smoke setting (and phones) caps everything below the graphics tier; the tier itself is read every frame
    this.limit = sq === 'low' || game.isTouch ? TIER.low : sq === 'medium' ? TIER.medium : TIER.ultra;
    const T = this._tier();
    this.spray = new Spray(game.scene, stage, this.limit.max);
    let fieldOk = false;
    try { fieldOk = !!(gl && gl.capabilities && gl.capabilities.isWebGL2 && (gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float'))); } catch (e) { fieldOk = false; }
    this.field = fieldOk ? new WetField(gl, T.res, T.size) : null;
    // per wheel: last contact point, wetness of the tread, water under it last frame, emission remainders
    this.px = new Float32Array(4); this.pz = new Float32Array(4); this.has = false;
    this.wet = new Float32Array(4); this.water = new Float32Array(4); this.grip = new Float32Array(4).fill(1);
    this.acc = new Float32Array(4 * 8);
    this.stats = { spray: 0, water: [0, 0, 0, 0], grip: [1, 1, 1, 1], wet: [0, 0, 0, 0] };
    let s = 0x2c1b3c6d;
    this.rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this._lampT = 0;
  }

  /** env: sunDir, sunColor (x intensity), ambient (color x intensity), wind, lamps [{ position, color, intensity, distance }] */
  setMap(road, env = {}) {
    const U = road && road.uniforms, uw = U && U.uWet ? U.uWet.value : 0;
    this.road = road; this.on = !!road && uw > 0.05; this.has = false;
    this.spray.clear(); this.wet.fill(0); this.water.fill(0); this.grip.fill(1); this.acc.fill(0);
    this._resetGrip();
    if (this.field) this.field.reset();
    if (U && U.uWetField) U.uWetField.value.set(0, 0, 1, 0);
    if (!this.on) return;
    const k = 1 / Math.PI, S = this.spray.uniforms;
    if (env.sunDir) S.uSunDir.value.copy(env.sunDir).normalize();
    if (env.sunColor) S.uSunCol.value.copy(env.sunColor).multiplyScalar(k);
    if (env.ambient) S.uAmb.value.copy(env.ambient).multiplyScalar(k);
    if (env.wind) S.uWind.value.copy(env.wind);
    this.lamps = env.lamps || [];
    this.rain = !!env.rain;
  }

  _tier() {
    const r = this.game.renderer, name = (r && r.qualityName) || 'high', T = TIER[name] || TIER.high, L = this.limit;
    if (this._tn === name && this.T) return this.T;
    this._tn = name; return (this.T = { cap: Math.min(T.cap, L.cap), q: Math.min(T.q, L.q), res: Math.min(T.res, L.res), size: Math.min(T.size, L.size) });
  }

  _resetGrip() { const v = this.game.veh; if (v && v.wetGrip) v.wetGrip.fill(1); }

  // the nearest few map lamps light the spray (re-picked a few times a second), the car's own lamps always
  _lights(v, dt) {
    const S = this.spray.uniforms, g = this.game;
    if ((this._lampT -= dt) <= 0) {
      this._lampT = 0.25;
      const L = this.lamps.map((l) => [(l.position.x - v.x) ** 2 + (l.position.z - v.z) ** 2, l]).sort((a, b) => a[0] - b[0]);
      const n = Math.min(LAMPS, L.length);
      for (let i = 0; i < n; i++) { const l = L[i][1], r = l.distance > 0 ? l.distance : 400; S.uLampPos.value[i].set(l.position.x, l.position.y, l.position.z, 1 / (r * r)); S.uLampCol.value[i].copy(l.color).multiplyScalar((l.intensity ?? 1) * 0.7 / Math.PI); }
      S.uLampN.value = n;
    }
    const m = g.model, root = m && m.root, on = m && m.lights ? m.lights : { head: 1, brake: 0 };
    const sh = Math.sin(v.h), ch = Math.cos(v.h);
    for (let i = 0; i < SPOTS; i++) S.uSpotPos.value[i].w = 0;
    if (!root) return;
    const night = this.game.fxw && this.game.fxw.night;
    if (m.headlights && (on.head ?? 1) > 0) for (let i = 0; i < 2 && i < m.headlights.length; i++) {
      _v.copy(m.headlights[i]); root.localToWorld(_v);
      S.uSpotPos.value[i].set(_v.x, _v.y, _v.z, 45); S.uSpotDir.value[i].set(sh * 0.995, -0.1, ch * 0.995, 0.86);
      S.uSpotCol.value[i].setRGB(1.0, 0.95, 0.86).multiplyScalar((night ? 900 : 300) * (m.lampDamage ? m.lampDamage.head[i] ?? 1 : 1));
    }
    if (m.taillights) for (let i = 0; i < 2 && i < m.taillights.length; i++) {
      _v.copy(m.taillights[i]); root.localToWorld(_v);
      S.uSpotPos.value[2 + i].set(_v.x, _v.y, _v.z, 6); S.uSpotDir.value[2 + i].set(-sh, -0.25, -ch, 0.2);
      S.uSpotCol.value[2 + i].setRGB(1, 0.06, 0.03).multiplyScalar((night ? 0.9 : 0.3) + (v.brake || 0) * (night ? 4 : 1.5));   // a glow, not a lamp: the spray must stay water-colored
    }
  }

  update(dt, live) {
    if (!this.on) return;
    const g = this.game, v = g.veh, road = this.road, U = road.uniforms, uw = U.uWet.value;
    if (!v || !g._wx) return;
    this.time += dt;
    const t = this.time, rnd = this.rnd, sp = this.spray, F = this.field, T = this._tier();
    const pipe = g.renderer && g.renderer.pipe; sp.uniforms.uShutter.value = Math.min(1 / 40, Math.max(1 / 240, (pipe && pipe.look && pipe.look.shutter) || 1 / 90));
    if (!v.wetGrip) v.wetGrip = [1, 1, 1, 1];
    if (F) F.follow(v.x, v.z);
    if (dt > 0) this._lights(v, dt);
    const R = v.S.wheelR || 0.32, tw = (g.model && g.model.dims && g.model.dims.wheelWidth) || 0.24;
    const speed = v.speed;
    let budget = live ? T.cap : 0, sprayBudget = live ? Math.ceil(T.cap * 0.35) : 0;
    for (let i = 0; i < 4; i++) {
      const px = g._wx[i], pz = g._wz[i], py = g._wy ? g._wy[i] : v.y;
      // the contact patch's own velocity over the ground (a teleport or reset: the car's)
      let wvx = v.vx, wvz = v.vz;
      if (this.has && dt > 0) { const dx = px - this.px[i], dz = pz - this.pz[i]; if (dx * dx + dz * dz < 9) { wvx = dx / dt; wvz = dz / dt; } }
      const moved = this.has ? Math.hypot(px - this.px[i], pz - this.pz[i]) : 0, jump = moved > 3;
      puddleAt(road, uw, px, pz, v.hintS, _P);
      const W = _P.water, wsp = Math.hypot(wvx, wvz);
      // this wheel's frame: forward along its own plane (fronts steered), right, and the side away from the car
      const hw = v.h + (i < 2 ? v.steer || 0 : 0), fx = Math.sin(hw), fz = Math.cos(hw), rx = -Math.cos(hw), rz = Math.sin(hw);
      const out = i % 2 ? 1 : -1;                                                       // FL FR RL RR: left wheels throw to the left
      const vlong = wvx * fx + wvz * fz, vlat = wvx * rx + wvz * rz;
      const surf = i >= 2 ? (v.wRear || 0) * R : (v.wFront ? (v.wFront[i] || 0) * R : vlong);   // tread speed
      const spin = surf - vlong;

      // ---- grip: water under the tread (and a film on it just after)
      if (W > 0.02) this.wet[i] = Math.max(this.wet[i], Math.min(1, 0.45 + W));
      else if (!jump) this.wet[i] *= Math.exp(-moved / 8) * Math.exp(-dt / 7);             // the tread throws its water off as it rolls
      else this.wet[i] = 0;
      const inW = smooth(0.02, 0.35, W);
      const loss = inW * (0.1 + 0.08 * _P.depth + 0.07 * clamp((wsp - 8) / 30, 0, 1)) + (1 - inW) * 0.06 * this.wet[i];   // 10-25% in the water, up to 6% just after
      const want = 1 - loss;
      this.grip[i] += (want - this.grip[i]) * (want < this.grip[i] ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 8));
      v.wetGrip[i] = this.grip[i];

      // ---- the wet track it lays after the water
      if (F && this.has && !jump && moved > 0.01 && this.wet[i] > 0.03) {
        const slideW = clamp(Math.abs(vlat) / Math.max(wsp, 1), 0, 1) * 0.12;            // sideways, the patch wipes a wider band
        const w0 = this.wetPrev ? this.wetPrev[i] : this.wet[i];
        F.track(this.px[i], this.pz[i], px, pz, tw * 0.5 + slideW, Math.min(1, w0 * 0.9), Math.min(1, this.wet[i] * 0.9));
      }
      this.water[i] = W;
      if (W < 0.02 || !live || jump) continue;

      // ---- the water: bow wave and the drops that fall back
      if (F && wsp > 0.5) F.impulse(px + fx * 0.15, pz + fz * 0.15, 0.32 + 0.004 * wsp, -W * Math.min(1, wsp / 7) * 0.085);   // the tire's bow wave
      if (wsp < 1.2 && Math.abs(spin) < 2) continue;
      const k = W * T.q, slide = Math.abs(vlat), sideDir = Math.sign(vlat) || out;
      const A = this.acc, o = i * 8;
      // emission rates (per second) for each part of the spray
      // [spray] the user: "big, low-resolution, unrealistic clouds" -> crisp water: more drops and torn sheet (the streaks
      // and fragments that read as water), the soft SPRAY puffs a third as many, half the size, shorter-lived, and growing less
      const rSheet = 1050 * k * clamp(wsp / 14, 0.12, 1.7);
      const rRoost = (i >= 2 ? 950 : 300) * k * clamp((wsp - 5) / 22, 0, 1.4) + 600 * k * clamp((spin - 2) / 10, 0, 1.2);
      const rSlide = 2400 * k * clamp((slide - 1.2) / 7, 0, 1.6);
      const rMist = 40 * k * clamp((wsp - 12) / 18, 0, 1.6) + 25 * k * clamp((slide - 4) / 8, 0, 1);
      const take = (j, rate) => { let n = ((A[o + j] += rate * dt) | 0); A[o + j] -= n; if (n > budget) n = budget; budget -= n; return n; };
      // ---- the body of the spray: fewer, larger soft puffs (SPRAY) that together read as a volume of white water. Their
      // own budget (a quarter of the frame's), so the drops never starve them.
      const sp3 = (j, rate) => { let n = ((A[o + j] += rate * dt) | 0); A[o + j] -= n; if (n > sprayBudget) n = sprayBudget; sprayBudget -= n; return n; };
      // the splash at the contact patch, any speed: a small white fan out of both sides of the tire (30 km/h: knee high)
      let n = sp3(4, 16 * k * clamp(wsp / 4, 0, 1) + 9 * k * clamp((wsp - 10) / 15, 0, 1));
      for (let j = 0; j < n; j++) {
        const s = rnd() < 0.75 ? out : -out, lat = s * (0.6 + 0.12 * wsp) * (0.5 + 0.7 * rnd()), up = (0.7 + 0.06 * wsp) * (0.6 + 0.8 * rnd()), carry = 0.35 + 0.35 * rnd();
        sp.add(t - rnd() * dt, SPRAY, px + rx * s * tw * 0.55 + fx * (rnd() - 0.6) * 0.3, py + 0.05, pz + rz * s * tw * 0.55 + fz * (rnd() - 0.6) * 0.3,
          wvx * carry + rx * lat, up, wvz * carry + rz * lat, 0.04 + 0.04 * rnd() + 0.0015 * wsp, 0.2 + 0.2 * rnd(), 3.0 + 1.5 * rnd(), py);
      }
      // the rooster tail: a fan of white spray off the back of each rear tire at speed (mostly), higher with wheelspin
      n = sp3(5, (i >= 2 ? 1 : 0.3) * (36 * k * clamp((wsp - 7) / 16, 0, 1.5) + 18 * k * clamp((spin - 2) / 8, 0, 1)));
      for (let j = 0; j < n; j++) {
        const lift = (1.4 + 0.11 * wsp) * (0.45 + 0.75 * rnd()) + Math.max(0, spin) * 0.08, carry = 0.5 + 0.35 * rnd(), back = Math.max(0, spin) * 0.25 * rnd();
        const lat = out * (0.2 + 0.9 * rnd()) * (0.6 + 0.03 * wsp);
        sp.add(t - rnd() * dt, SPRAY, px - fx * R * (0.5 + 0.4 * rnd()) + rx * out * tw * 0.3, py + R * (0.2 + 0.5 * rnd()), pz - fz * R * (0.5 + 0.4 * rnd()) + rz * out * tw * 0.3,
          wvx * carry - fx * back + rx * lat + (rnd() - 0.5) * 0.8, lift, wvz * carry - fz * back + rz * lat + (rnd() - 0.5) * 0.8,
          0.07 + 0.06 * rnd() + 0.0015 * wsp, 0.3 + 0.25 * rnd(), 2.0 + 1.2 * rnd(), py);
      }
      // sliding through: the tire bulldozes a wall of water out in the slide direction, chest high in a full drift
      n = sp3(6, 140 * k * clamp((slide - 1.5) / 5, 0, 1.6));
      for (let j = 0; j < n; j++) {
        const push = slide * (0.7 + 0.7 * rnd()), up = (1.6 + 0.3 * slide) * (0.45 + 0.8 * rnd()), carry = 0.35 + 0.4 * rnd();
        sp.add(t - rnd() * dt, SPRAY, px + rx * sideDir * tw * 0.6 + fx * (rnd() - 0.5) * 0.5, py + 0.08, pz + rz * sideDir * tw * 0.6 + fz * (rnd() - 0.5) * 0.5,
          rx * sideDir * push + fx * vlong * carry + (rnd() - 0.5) * 1.2, up, rz * sideDir * push + fz * vlong * carry + (rnd() - 0.5) * 1.2,
          0.08 + 0.08 * rnd(), 0.35 + 0.3 * rnd(), 1.4 + 0.8 * rnd(), py);
      }
      // sheet out of the contact patch: fanned sideways and back, mostly outboard (the inboard half goes under the car)
      n = take(0, rSheet);
      for (let j = 0; j < n; j++) {
        const s = rnd() < 0.72 ? out : -out, lat = s * (0.7 + 0.2 * wsp) * (0.45 + 0.8 * rnd()), up = (0.6 + 0.11 * wsp) * (0.3 + 0.95 * rnd()), carry = 0.3 + 0.45 * rnd();
        const fwd = (rnd() - 0.65) * 0.25;
        const x = px + rx * s * tw * 0.5 + fx * fwd, z = pz + rz * s * tw * 0.5 + fz * fwd;
        const kind = rnd() < 0.45 ? SHEET : DROP;
        sp.add(t - rnd() * dt, kind, x, py + 0.02, z, wvx * carry + rx * lat + (rnd() - 0.5) * 0.6, up, wvz * carry + rz * lat + (rnd() - 0.5) * 0.6,
          kind === SHEET ? 0.018 + 0.03 * rnd() : 0.0018 + 0.0035 * rnd(), kind === SHEET ? 0.2 + 0.25 * rnd() : 0.5 + 0.5 * rnd(), kind === SHEET ? 1.2 + 1.0 * rnd() : 0.5 + 0.6 * rnd(), py);
      }
      // rooster tail: water carried round by the tread leaves the back of the tire, up and behind
      n = take(1, rRoost);
      for (let j = 0; j < n; j++) {
        const lift = (0.12 + 0.2 * rnd()) * Math.max(surf, wsp) + 0.6, back = Math.max(0, spin) * (0.2 + 0.4 * rnd()), carry = 0.55 + 0.35 * rnd();
        const x = px - fx * R * (0.25 + 0.3 * rnd()) + rx * (rnd() - 0.5) * tw, z = pz - fz * R * (0.25 + 0.3 * rnd()) + rz * (rnd() - 0.5) * tw;
        const spr = 0.5 + 0.05 * wsp, kind = rnd() < 0.72 ? DROP : SHEET;
        sp.add(t - rnd() * dt, kind, x, py + R * (0.1 + 0.35 * rnd()), z, wvx * carry - fx * back + (rnd() - 0.5) * spr + rx * out * 0.4 * rnd(), lift, wvz * carry - fz * back + (rnd() - 0.5) * spr + rz * out * 0.4 * rnd(),
          kind === SHEET ? 0.018 + 0.025 * rnd() : 0.002 + 0.004 * rnd(), kind === SHEET ? 0.2 + 0.25 * rnd() : 0.7 + 0.6 * rnd(), kind === SHEET ? 2.0 + rnd() : 0.35 + 0.5 * rnd(), py);
      }
      // sliding through: the tire bulldozes a wall of water ahead of itself, in the slide direction
      n = take(2, rSlide);
      for (let j = 0; j < n; j++) {
        const push = slide * (0.85 + 0.55 * rnd()), up = (0.7 + 0.16 * slide) * (0.4 + 0.9 * rnd()), carry = 0.35 + 0.4 * rnd();
        const x = px + rx * sideDir * tw * 0.55 + fx * (rnd() - 0.5) * 0.3, z = pz + rz * sideDir * tw * 0.55 + fz * (rnd() - 0.5) * 0.3;
        const kind = rnd() < 0.55 ? SHEET : DROP;
        sp.add(t - rnd() * dt, kind, x, py + 0.03, z, rx * sideDir * push + fx * vlong * carry + (rnd() - 0.5) * 1.2, up, rz * sideDir * push + fz * vlong * carry + (rnd() - 0.5) * 1.2,
          kind === SHEET ? 0.028 + 0.04 * rnd() : 0.002 + 0.004 * rnd(), kind === SHEET ? 0.22 + 0.3 * rnd() : 0.55 + 0.6 * rnd(), kind === SHEET ? 1.8 + 1.4 * rnd() : 0.45 + 0.5 * rnd(), py);
      }
      // mist: the finest spray at speed hangs in the wake
      n = take(3, rMist);
      for (let j = 0; j < n; j++) {
        const x = px - fx * R * 0.6 + rx * out * 0.2 * rnd(), z = pz - fz * R * 0.6 + rz * out * 0.2 * rnd();
        sp.add(t - rnd() * dt, MIST, x, py + 0.15 + 0.3 * rnd(), z, wvx * (0.45 + 0.3 * rnd()) + rx * out * (0.6 + rnd()) + rx * sideDir * slide * 0.3, 0.4 + 0.8 * rnd(), wvz * (0.45 + 0.3 * rnd()) + rz * out * (0.6 + rnd()) + rz * sideDir * slide * 0.3,
          0.12 + 0.13 * rnd(), 0.6 + 0.6 * rnd(), 3.2 + 1.5 * rnd(), py);
      }
      // where some of the drops come down again: rings on the water (only where there is water)
      if (F) for (let j = 0; j < 2; j++) {
        if (rnd() > Math.min(1, k * 2)) continue;
        const ft = 0.15 + 0.5 * rnd(), lat = out * (0.7 + 0.2 * wsp) * 0.5 * rnd();
        const x = px + wvx * ft * 0.5 + rx * lat * ft, z = pz + wvz * ft * 0.5 + rz * lat * ft;
        if (puddleAt(road, uw, x, z, v.hintS, _P2).mask > 0.3) F.impulse(x, z, 0.06 + 0.06 * rnd(), -0.02 - 0.03 * rnd());
      }
    }
    // rain on the puddles round the car
    if (F && this.rain && live) for (let j = 0; j < 3; j++) {
      const a = rnd() * 6.283, d = 2 + 22 * Math.sqrt(rnd()), x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
      if (puddleAt(road, uw, x, z, v.hintS, _P2).mask > 0.4) F.impulse(x, z, 0.05, -0.012 - 0.012 * rnd());
    }
    this.wetPrev = this.wetPrev || new Float32Array(4); this.wetPrev.set(this.wet);
    for (let i = 0; i < 4; i++) { this.px[i] = g._wx[i]; this.pz[i] = g._wz[i]; }
    this.has = true;
    if (F && dt > 0) {
      F.step(dt);
      if (U.tWetField) { U.tWetField.value = F.texture; U.uWetField.value.set(F.cx, F.cz, F.size, 1); U.uWetFieldP.value.set(1 / F.res, 12.0, 1.0, 0); }
    }
    sp.update(t);
    const st = this.stats; st.spray = sp.live; for (let i = 0; i < 4; i++) { st.water[i] = +this.water[i].toFixed(2); st.grip[i] = +this.grip[i].toFixed(3); st.wet[i] = +this.wet[i].toFixed(2); }
  }

  dispose() {
    this._resetGrip();
    const U = this.road && this.road.uniforms; if (U && U.uWetField) U.uWetField.value.w = 0;
    this.spray.dispose(); this.field && this.field.dispose();
  }
}
