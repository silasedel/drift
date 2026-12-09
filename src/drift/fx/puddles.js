// DRIFT WORLD — standing water: the puddles a road shader draws (the wet lot, Harbor Yard's quay, Highland, Karst) and
// what the tires do to them. [water] rebuilt: every map that draws puddles splashes, crisp full-resolution water instead
// of soft low-resolution puffs, slicker in the water, per-tire wetness after it (grip, wet tracks, wet skid streaks,
// tread spray), a splash sound.
//
//   const P = new Puddles(game, stage);      // DriftFX makes one (stage = the soft-particle FX stage, or null)
//   P.setMap(road, env);                     // on whenever the road draws standing water (road uniform uWet > 0.01, the
//                                            // same test as the shader's `step(0.01, uWet)`); env.damp: the whole road wet
//   P.update(dt, live);                      // once per frame, after the car moved
//
//   puddleAt(road, uWet, x, z, hint, out)    the same standing-water mask the road shader draws (road.js, `wetM`), on
//                                            the CPU: out.mask 0..1 (water on the surface), out.depth 0..1 (how far into
//                                            the patch, i.e. how deep), out.water = mask x depth share (what a tire meets)
//   spray   GPU particles, stateless: each one is written once at birth (position, velocity, drag, kind) and the vertex
//           shader flies it in closed form (gravity + air drag + wind). Two pools:
//             drops  DROP (1-5 mm beads, a streak one shutter long) and SHEET (torn fragments of the water sheet, thin and
//                    translucent) in the MAIN scene at full resolution, depth tested against the scene. (On the FX stage,
//                    a third of the screen's resolution on medium, millimetre drops came out as soft blobs: the "big,
//                    low-resolution clouds" and the white "confetti" the user saw.)
//             mist   MIST, the fine spray at speed only: small faint puffs on the FX stage (soft against the scene), gone
//                    in about half a second; never a cloud.
//           Lit by the sun, the map's nearest lamps and the car's head and tail lamps (forward scatter).
//           Per wheel in the water, all from the depth under the tire, its speed and its slip: the crown splash (sheet and
//           drops fanned out of both sides of the contact patch, mostly outboard), the rooster tail (tread water off the
//           back of the tire at speed, higher with wheelspin), the wall a sliding tire bulldozes sideways, mist at speed.
//           After the water a wet tire still flings drops off its tread for a second or two at speed.
//   field   one half-float texture around the car (R water height, G last height, B wetness of the tire tracks), stepped
//           every frame on the GPU: each tire drags a bow wave through the puddle (a moving source: a continuous wake, not
//           a row of dents), falling drops ring it, the ripples spread and die out (wave equation); the tracks a wet tire
//           lays on dry tarmac evaporate over ~10-20 s. The road shader reads it (road.js `tWetField`): ripples bend the
//           puddle's mirror, the tracks are darker and glossier than the tarmac and break up as they dry, high stones first.
//   tires   per tire: `wet` (the tire is wet: rises in the water, dries in ~3-8 s of driving, faster sliding and hot) and
//           `film` (water held in the tread: gone within ~10-15 m of rolling; it lays the wet prints). A car that clips a
//           puddle with one side has only that side wet.
//   grip    veh.wetGrip[i], a pure scale on that wheel's friction in vehicle.js: in standing water 0.65-0.74 of dry at low
//           speed, partial hydroplaning from ~42 km/h up to full at the NASA speed (94 km/h at 32 psi) on deep water (see
//           waterGrip, floor 0.22); while the tire is still wet after, up to 10% less, blending back to dry as it dries.
//   skids   game.skids.wet = the tires' wetness: a wet tire's skid mark is a thin, smooth, light trace (little rubber);
//           the dark glossy streak beside it is the field's, and it evaporates.
//   sound   game.audio.setWater(level, speed, entry): the splash / hiss layer in audio.js.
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
  out.depth = clamp((q - lo) / 0.24, 0, 1) * ((road.opts && road.opts.pudDepth) ?? 1);   // [pud2] per map: road.pudDepth scales how deep its puddles are
  out.water = out.mask * (0.3 + 0.7 * out.depth);
  return out;
}

// ---------------------------------------------------------------------------------------------- the water field (GPU)
// [water] sources are capsules (from where the tire was last frame to where it is), so a moving tire draws a continuous bow
// wave and wake instead of a row of round dents one frame apart
const IMP = 16, SEG = 8;
const FIELD_VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FIELD_FS = /* glsl */`
  precision highp float;
  uniform sampler2D tPrev; uniform vec2 uShift; uniform float uTexel, uK, uKeep, uDecay;
  uniform vec4 uWin;                              // centre x, centre z, size (m)
  uniform vec4 uImpA[${IMP}]; uniform vec4 uImpB[${IMP}]; uniform int uImpN;   // (ax, az, bx, bz), (radius, push (- = down))
  uniform vec4 uSegA[${SEG}]; uniform vec4 uSegB[${SEG}];   // (ax, az, bx, bz), (half width, wet at a, wet at b, on)
  varying vec2 vUv;
  vec4 rd(vec2 uv) { uv += uShift; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0); return texture2D(tPrev, uv); }
  float segD(vec2 p, vec2 a, vec2 b, out float t) { vec2 pa = p - a, ba = b - a; t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0); return length(pa - ba * t); }
  void main() {
    vec4 c = rd(vUv);
    float h = c.r, hp = c.g;
    // [water3] isotropic 9-point Laplacian (axes 4/6, diagonals 1/6): the 5-point one spreads rings as diamonds and leaves a
    // grid-aligned crosshatch in the wake; this one keeps them round
    float lap = (4.0 * (rd(vUv + vec2(uTexel, 0.0)).r + rd(vUv - vec2(uTexel, 0.0)).r + rd(vUv + vec2(0.0, uTexel)).r + rd(vUv - vec2(0.0, uTexel)).r)
      + rd(vUv + vec2(uTexel, uTexel)).r + rd(vUv - vec2(uTexel, uTexel)).r + rd(vUv + vec2(uTexel, -uTexel)).r + rd(vUv - vec2(uTexel, -uTexel)).r - 20.0 * h) / 6.0;
    float hn = (h + (h - hp) * uKeep + uK * lap) * 0.975;   // [water] the level itself relaxes too (~0.7 s): no standing depressions
    vec2 wp = uWin.xy + (vUv - 0.5) * uWin.z;
    float t;
    // [water] zero-mean sources: the water a tire pushes down comes up round it (the bow wave's rim). With a trough alone the
    // field filled with broad depressions whose slopes mirrored the bright sky as white bands along the tracks.
    for (int i = 0; i < ${IMP}; i++) { if (i >= uImpN) break; vec4 A = uImpA[i], B = uImpB[i]; float d = segD(wp, A.xy, A.zw, t), q = d * d / (B.x * B.x); hn += B.y * (exp(-q) - 0.25 * exp(-q * 0.25)); }
    float wet = c.b * uDecay;
    for (int i = 0; i < ${SEG}; i++) {
      vec4 A = uSegA[i], B = uSegB[i]; if (B.w < 0.5) continue;
      float d = segD(wp, A.xy, A.zw, t);
      wet = max(wet, mix(B.y, B.z, t) * (1.0 - smoothstep(B.x * 0.65, B.x + 0.015, d)));
    }
    gl_FragColor = vec4(clamp(hn, -1.0, 1.0), h, wet, 1.0);
  }`;

class WetField {
  constructor(renderer, res, size) {
    this.r = renderer; this.res = res; this.size = size; this.texel = size / res;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
    this.rt = [new THREE.WebGLRenderTarget(res, res, o), new THREE.WebGLRenderTarget(res, res, o)]; this.cur = 0;
    for (const t of this.rt) t.texture.name = 'WetField';
    const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
    this.uniforms = {
      tPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uTexel: { value: 1 / res }, uK: { value: 0.03 }, uKeep: { value: 0.99 }, uDecay: { value: 1 },
      uWin: { value: new THREE.Vector4(0, 0, size, 0) }, uImpN: { value: 0 }, uImpA: { value: V4(IMP) }, uImpB: { value: V4(IMP) },
      uSegA: { value: V4(SEG) }, uSegB: { value: V4(SEG) },
    };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: FIELD_VS, fragmentShader: FIELD_FS, uniforms: this.uniforms, depthTest: false, depthWrite: false, toneMapped: false }));
    this.cx = 0; this.cz = 0; this.nImp = 0; this.nSeg = 0; this._fresh = true;
  }
  get texture() { return this.rt[this.cur].texture; }
  /** Centre the window on (x, z) (snapped to whole texels, so recentring never blurs what is there). */
  follow(x, z) {
    const T = this.texel, lim = this.size * 0.1;
    if (!this._fresh && Math.abs(x - this.cx) < lim && Math.abs(z - this.cz) < lim) { this.uniforms.uShift.value.set(0, 0); return; }
    const nx = Math.round(x / T) * T, nz = Math.round(z / T) * T;
    this.uniforms.uShift.value.set(this._fresh ? 9 : (nx - this.cx) / this.size, this._fresh ? 9 : (nz - this.cz) / this.size);   // fresh: read nothing (all zero)
    this.cx = nx; this.cz = nz; this._fresh = false;
  }
  /** A source swept from (ax, az) to (bx, bz) (a point when they are the same): radius (m), push (- = down). */
  impulse(ax, az, bx, bz, radius, push) {
    if (this.nImp >= IMP) return; const r = Math.max(radius, this.texel * 1.8), H = this.size * 0.5;   // [water3] at least ~2 texels: a smaller source rings the grid itself
    if (Math.abs(bx - this.cx) > H || Math.abs(bz - this.cz) > H) return;
    const k = this.nImp++; this.uniforms.uImpA.value[k].set(ax, az, bx, bz); this.uniforms.uImpB.value[k].set(r, push, 0, 0);
  }
  track(ax, az, bx, bz, halfW, wa, wb) { if (this.nSeg >= SEG) return; const k = this.nSeg++; this.uniforms.uSegA.value[k].set(ax, az, bx, bz); this.uniforms.uSegB.value[k].set(Math.max(halfW, this.texel * 0.75), wa, wb, 1); }
  step(dt) {
    const U = this.uniforms, h = Math.min(Math.max(dt, 1 / 240), 1 / 30), c = 0.75;          // ripple speed in a centimetre of water (m/s)
    U.uK.value = Math.min(0.45, (c * h / this.texel) ** 2); U.uKeep.value = Math.exp(-h * 2.4);   // a ring is gone in ~1.5 s
    U.uDecay.value = Math.exp(-h / 5.5);                                                         // [water] tracks: e-fold 5.5 s, the last of them gone by ~15-20 s
    U.uWin.value.set(this.cx, this.cz, this.size, 0); U.uImpN.value = this.nImp;
    for (let k = this.nSeg; k < SEG; k++) U.uSegB.value[k].w = 0;
    U.tPrev.value = this.rt[this.cur].texture;
    const r = this.r, prev = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    this.cur ^= 1; r.setRenderTarget(this.rt[this.cur]); this.quad.render(r); r.setRenderTarget(prev); r.autoClear = ac;
    this.nImp = 0; this.nSeg = 0; U.uShift.value.set(0, 0);
  }
  reset() { this._fresh = true; }
  dispose() { for (const t of this.rt) t.dispose(); this.quad.material.dispose(); this.quad.dispose(); }
}

// ---------------------------------------------------------------------------------------------- spray (GPU particles)
export const DROP = 0, SHEET = 1, MIST = 2;
const STRIDE = 12;   // x y z birth | vx vy vz life | size kind drag groundY
const LAMPS = 4, SPOTS = 4;
// kinds: DROP  a drop a few mm across: a short, round, slightly blurred bead (one fraction of a shutter long)
//        SHEET a torn fragment of the water sheet: a thin translucent streak along its flight
//        MIST  the finest spray at speed: small faint puffs that hang a moment in the wake (FX stage only)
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
    float mist = step(1.5, kind), sheet = step(0.5, kind) * (1.0 - mist);
    float k = a2.z, gm = mix(1.0, 0.035, mist);
    vec3 vt = uWind * mix(0.3, 1.0, mist) + vec3(0.0, -9.81 * gm, 0.0) / k;           // terminal velocity
    float e = exp(-k * age);
    vec3 p = a0.xyz + vt * age + (a1.xyz - vt) * (1.0 - e) / k;
    vec3 vel = vt + (a1.xyz - vt) * e;
    float size = a2.x * (1.0 + age * (sheet * 0.8 + mist * 1.6));
    if (mist > 0.5) p.y = max(p.y, a2.w + size * 0.3);
    else if (p.y < a2.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }   // landed: gone (no specks lying on the road)
    vec3 a = (viewMatrix * vec4(p, 1.0)).xyz;
    float z = max(-a.z, 0.05);
    float w = max(size * (kind < 0.5 ? 2.2 : 1.0), uPx.x * z);                     // a drop's quad holds its soft rim
    // [perf] mist is fill: none right against the lens, and never more than ~1/14 of the view tall
    if (mist > 0.5 && z < 0.8) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    if (mist > 0.5) w = min(w, 0.05 * z);
    vec2 q = position.xy;                                                              // -0.5..0.5
    vec3 pos;
    if (mist > 0.5) {
      float ang = seed * 6.2831; vec2 dir = vec2(cos(ang), sin(ang));
      vec2 qq = q * w * 2.0;
      pos = a + vec3(dir * qq.x + vec2(-dir.y, dir.x) * qq.y, 0.0);
    } else {
      float vl = length(vel); vec3 vd = vel / max(vl, 1e-4);
      // one shutter of motion: a drop reads as a short bright streak, as in a photo; a sheet fragment is always drawn out
      // along its flight at least 3x its width ([water2]: slow ones were round flat flakes, the 'confetti')
      vec3 b = (viewMatrix * vec4(p - vd * (sheet > 0.5 ? max(vl * uShutter * 1.4, size * 3.0) : vl * uShutter * 0.9), 1.0)).xyz;
      vec3 ax = b - a; float l = length(ax.xy); vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
      pos = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
    }
    gl_Position = projectionMatrix * vec4(pos, 1.0);
    vZ = -pos.z; vSoft = 0.04 + 0.06 * sheet + 0.5 * mist;
    // light: sky / ground fill, the sun, the nearest lamps, the head lamps; all through the water's phase function.
    // A drop is a lens: it shows the bright sky and surroundings refracted, so it reads clear-white even in shade.
    vec3 V = normalize(cameraPosition - p);
    float g = mix(0.72, 0.6, mist), iso = mix(0.35, 0.5, mist);
    vec3 L = uAmb * (1.4 + 0.4 * mist + 0.6 * sheet);   // [water2] a water sheet shows the bright sky through and off it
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
    // [water3] a torn sheet is a little mirror at a random tilt: now and then one flashes the sun (a specular glint, the
    // way splashes sparkle in dashcam footage), and at a grazing angle it reflects the bright sky (Fresnel)
    if (sheet > 0.5) {
      vec3 sn = normalize(vec3(hsh(seed * 13.1) - 0.5, hsh(seed * 7.7) * 0.8 + 0.2, hsh(seed * 3.3) - 0.5));
      float sp = pow(max(dot(sn, normalize(uSunDir + V)), 0.0), 90.0), fr = pow(1.0 - abs(dot(sn, V)), 4.0);
      L += uSunCol * sp * 14.0 + uAmb * fr * 2.5;
    }
    // the tail lamps only tint: a red rim at most a fifth as bright as everything else lighting the water
    float lum = dot(L, vec3(0.3, 0.5, 0.2)), lt = dot(Lt, vec3(0.3, 0.5, 0.2));
    L += Lt * min(1.0, 0.1 * lum / max(lt, 1e-4));
    vec3 alb = mix(vec3(0.92, 0.95, 1.0), vec3(0.86, 0.89, 0.93), mist);
    // alpha: a drop is nearly opaque (a lens), sheet fragments thin, mist faint; fade in fast, out at the end
    float a0v = (0.85 * (1.0 - sheet - mist) + 0.26 * sheet + 0.05 * mist) * (0.5 + 1.0 * seed);   // [water2] many thin overlapping fragments make the sheet, none reads alone
    float fade = smoothstep(0.0, 0.02 + 0.12 * mist, age) * (mist > 0.5 ? pow(1.0 - age / life, 1.3) : 1.0 - smoothstep(0.65, 1.0, age / life));
    if (mist < 0.5) a0v *= min(1.0, w / (uPx.x * z) * (kind < 0.5 ? 0.7 : 1.0));         // thinner than a pixel and a bit: dimmed, not widened
    float glint = kind < 0.5 ? 1.0 + 2.5 * pow(hsh(seed * 71.3 + floor(uTime * 20.0 + seed * 7.0)), 10.0) : 1.0;   // a drop catches the light as it tumbles
    if (mist > 0.5) a0v *= smoothstep(0.8, 2.2, z);
    vCol = vec4(L * alb * glint * uGain, a0v * fade);
  }`;
const SP_FRAG = /* glsl */`
  varying vec2 vUv; varying vec4 vCol; varying float vZ; varying float vKind; varying float vSoft;
  ${FX_SOFT_GLSL}
  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 > 1.0 || vCol.a <= 0.0) discard;
    float sh;
    // [pud3] round water: a drop is a crisp little lens (a clear edge, brighter rim, a hot spot up and to the side), a sheet
    // fragment a rounded blob that tapers along its motion, not a thin line (crossed lines read as cross-hatching)
    if (vKind < 0.5) { float r = sqrt(r2); sh = (1.0 - smoothstep(0.62, 0.9, r)) * (0.7 + 0.45 * smoothstep(0.3, 0.8, r)) + 0.8 * exp(-dot(vUv - vec2(-0.25, 0.3), vUv - vec2(-0.25, 0.3)) * 40.0); }
    else if (vKind < 1.5) { float ax = abs(vUv.x); sh = exp(-vUv.y * vUv.y * 2.4 / max(0.15, 1.0 - ax * ax)) * (1.0 - smoothstep(0.45, 1.0, ax)); }
    else sh = exp(-r2 * 3.0) * (1.0 - r2);
    float a = vCol.a * sh * fxSoft(vZ, vSoft);
    if (a < 0.002) discard;
    gl_FragColor = vec4(vCol.rgb * a, a);
  }`;

class Spray {
  /** stage: draw on the soft FX stage (mist), or null: the main scene at full resolution (drops, sheet) */
  constructor(scene, stage, max, name) {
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
    m.name = name || 'FxPuddleSpray'; m.frustumCulled = false; m.renderOrder = 27; m.matrixAutoUpdate = false;
    m.onBeforeRender = (renderer, sc, camera) => {
      const h = renderer.getRenderTarget() ? renderer.getRenderTarget().height : renderer.domElement.height;
      this.uniforms.uPx.value.x = (2 * 1.15 / h) / camera.projectionMatrix.elements[5];
    };
    if (stage) { stage.add(m); stage.adopt(this.material); } else { m.userData.fxMainOnly = true; scene.add(m); }   // main view only (not in the probe / mirror)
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
    // the live span is the ring from tail to head; drop the dead ones off the old end (a longer-lived one can keep a few
    // dead ones in the span a little longer: the vertex shader culls them)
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
// per renderer tier: drop pool, mist pool, new particles per frame at most, emission scale, field resolution and size (m)
// [water] the field is finer (5.5 cm texels on medium, was 10 cm): tire-wide tracks and the bow wave are no longer blobs
const TIER = {
  low: { max: 3500, mist: 300, cap: 180, q: 0.55, res: 512, size: 48 },
  medium: { max: 9000, mist: 500, cap: 440, q: 0.85, res: 1024, size: 64 },
  high: { max: 11000, mist: 700, cap: 540, q: 0.95, res: 1024, size: 64 },
  ultra: { max: 13000, mist: 900, cap: 660, q: 1.0, res: 1024, size: 72 },
};
const _P = {}, _P2 = {}, _v = new THREE.Vector3();
// grip in standing water (scale on the tire's dry friction): see the header. Exported for the rigs and the log.
export function waterGrip(depth, speed) {
  // [water3] from the physics (the user: "make it more or less whatever it is in real life"):
  //  - water depth: the puddle's depth share 0..1 is 1.5-9 mm of standing water (a deep puddle on a quay or a car park)
  //  - wet asphalt under a film of water: friction 0.55-0.75 of dry; here 0.74 for a thin film down to 0.65 at 9 mm
  //  - full dynamic hydroplaning (NASA, Horne): V = 10.35 x sqrt(tire pressure in psi) mph; 32 psi -> 58.5 mph = 94 km/h,
  //    in water deeper than the tread can drain. Partial loss starts well below it: here from ~0.45 V (42 km/h), growing
  //    to full at V, and more of it the deeper the water is than the grooves (2.5-8 mm)
  //  - floor 0.22: even a fully planing tire keeps some contact (tread edges, the puddle's own unevenness)
  const h = 1.5 + 7.5 * clamp(depth, 0, 1);
  const wet0 = 0.765 - 0.0115 * (h - 1.5);   // [pud3] the user: back toward the old slick feel (between the two: 0.765-0.68)
  //   // [pud2] the user: puddles a little less slippery (was 0.74 - 0.012: 0.74-0.65 of dry, now 0.80-0.72)
  const Vp = 10.35 * Math.sqrt(32) * 0.44704;
  const film = smooth(2.5, 8, h);
  const x = clamp((speed - 0.45 * Vp) / (0.55 * Vp), 0, 1);
  const lift = Math.pow(x, 1.6) * (0.35 + 0.65 * film);
  return Math.max(0.25, wet0 * (1 - 0.77 * lift));   // [pud3] planing 0.72 -> 0.77, floor 0.28 -> 0.25
  //   // [pud2] planing a touch milder (0.8 -> 0.72, floor 0.22 -> 0.28)
}
/** grip of a tire that is still wet (wet 1 = just out of the water) on the road after it */
export const wetTireGrip = (wet) => 1 - 0.085 * Math.pow(clamp(wet, 0, 1), 1.5);

export class Puddles {
  constructor(game, stage) {
    this.game = game; this.stage = stage; this.on = false; this.time = 0;
    const r = game.renderer, gl = r && r.gl, sq = game.smoke && game.smoke.quality;
    // the LOW / MEDIUM smoke setting (and phones) caps everything below the graphics tier; the tier itself is read every frame
    this.limit = sq === 'low' || game.isTouch ? TIER.low : sq === 'medium' ? TIER.medium : TIER.ultra;
    const T = this._tier();
    this.spray = new Spray(game.scene, null, this.limit.max, 'FxPuddleDrops');                    // [water] full resolution
    this.mist = new Spray(game.scene, stage, this.limit.mist, 'FxPuddleMist');
    let fieldOk = false;
    try { fieldOk = !!(gl && gl.capabilities && gl.capabilities.isWebGL2 && (gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float'))); } catch (e) { fieldOk = false; }
    this.field = fieldOk ? new WetField(gl, T.res, T.size) : null;
    // per wheel: last contact point, wetness of the tire, water in its tread, water under it, time out of the water, grip
    this.px = new Float32Array(4); this.pz = new Float32Array(4); this.has = false;
    this.wet = new Float32Array(4); this.film = new Float32Array(4); this.filmPrev = new Float32Array(4); this.water = new Float32Array(4);
    this.outT = new Float32Array(4).fill(99); this.grip = new Float32Array(4).fill(1); this.depth = new Float32Array(4);
    this.acc = new Float32Array(4 * 8);
    this.budget = 0; this.level = 0; this.entry = 0;
    this.stats = { spray: 0, mist: 0, water: [0, 0, 0, 0], grip: [1, 1, 1, 1], wet: [0, 0, 0, 0], film: [0, 0, 0, 0] };
    let s = 0x2c1b3c6d;
    this.rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this._lampT = 0; this.lamps = []; this._ld = new Float32Array(LAMPS); this._li = new Int32Array(LAMPS);
  }

  /** env: sunDir, sunColor (x intensity), ambient (color x intensity), wind, lamps [{ position, color, intensity, distance }], rain, damp */
  setMap(road, env = {}) {
    const U = road && road.uniforms, uw = U && U.uWet ? U.uWet.value : 0;
    // [water] on wherever the road shader draws standing water (its own test: step(0.01, uWet)). It was uWet > 0.05, and
    // Harbor Yard's quay puddles are drawn at 0.045 (looks.js, kept under 0.05 so the dry quay throws no whole-road spray):
    // its puddles never splashed, slowed or wet a tire.
    this.road = road; this.on = !!road && uw > 0.01; this.has = false;
    this.spray.clear(); this.mist.clear(); this.wet.fill(0); this.film.fill(0); this.water.fill(0); this.grip.fill(1); this.acc.fill(0); this.outT.fill(99);
    this._resetGrip();
    if (this.field) this.field.reset();
    if (U && U.uWetField) U.uWetField.value.set(0, 0, 1, 0);
    if (U && U.uPudRain) U.uPudRain.value = 0;
    const g = this.game; if (g.skids) g.skids.wet = this.on ? this.wet : null;
    if (g.audio && g.audio.setWater) g.audio.setWater(0, 0, 0);
    if (!this.on) return;
    const k = 1 / Math.PI;
    for (const S of [this.spray.uniforms, this.mist.uniforms]) {
      if (env.sunDir) S.uSunDir.value.copy(env.sunDir).normalize();
      if (env.sunColor) S.uSunCol.value.copy(env.sunColor).multiplyScalar(k);
      if (env.ambient) S.uAmb.value.copy(env.ambient).multiplyScalar(k);
      if (env.wind) S.uWind.value.copy(env.wind);
    }
    this.lamps = env.lamps || [];
    this.rain = !!env.rain;
    this.damp = clamp(env.damp || 0, 0, 1);      // the whole road wet (the lot, Highland, Karst): a light fling off every tire at speed
    if (U && U.uPudRain) U.uPudRain.value = this.rain ? 1 : 0;
  }

  _tier() {
    const r = this.game.renderer, name = (r && r.qualityName) || 'high', T = TIER[name] || TIER.high, L = this.limit;
    if (this._tn === name && this.T) return this.T;
    this._tn = name; return (this.T = { cap: Math.min(T.cap, L.cap), q: Math.min(T.q, L.q), res: Math.min(T.res, L.res), size: Math.min(T.size, L.size) });
  }

  _resetGrip() { const v = this.game.veh; if (v && v.wetGrip) v.wetGrip.fill(1); }

  // the nearest few map lamps light the spray (re-picked a few times a second, no allocation), the car's own lamps always
  _lights(v, dt) {
    const g = this.game;
    if ((this._lampT -= dt) <= 0) {
      this._lampT = 0.25;
      const L = this.lamps, D = this._ld, I = this._li; let n = 0;
      for (let j = 0; j < L.length; j++) {
        const p = L[j].position, d = (p.x - v.x) ** 2 + (p.z - v.z) ** 2;
        if (n < LAMPS) { D[n] = d; I[n] = j; n++; continue; }
        let w = 0; for (let k = 1; k < LAMPS; k++) if (D[k] > D[w]) w = k;
        if (d < D[w]) { D[w] = d; I[w] = j; }
      }
      for (const S of [this.spray.uniforms, this.mist.uniforms]) {
        for (let i = 0; i < n; i++) { const l = L[I[i]], r = l.distance > 0 ? l.distance : 400; S.uLampPos.value[i].set(l.position.x, l.position.y, l.position.z, 1 / (r * r)); S.uLampCol.value[i].copy(l.color).multiplyScalar((l.intensity ?? 1) * 0.7 / Math.PI); }
        S.uLampN.value = n;
      }
    }
    const S = this.spray.uniforms, M = this.mist.uniforms;
    const m = g.model, root = m && m.root, on = m && m.lights ? m.lights : { head: 1, brake: 0 };
    const sh = Math.sin(v.h), ch = Math.cos(v.h);
    for (let i = 0; i < SPOTS; i++) S.uSpotPos.value[i].w = 0;
    if (root) {
      const night = this.game.fxw && this.game.fxw.night;
      if (m.headlights && (on.head ?? 1) > 0) for (let i = 0; i < 2 && i < m.headlights.length; i++) {
        _v.copy(m.headlights[i]); root.localToWorld(_v);
        S.uSpotPos.value[i].set(_v.x, _v.y, _v.z, 45); S.uSpotDir.value[i].set(sh * 0.995, -0.1, ch * 0.995, 0.86);
        S.uSpotCol.value[i].setRGB(1.0, 0.95, 0.86).multiplyScalar((night ? 900 : 300) * (m.lampDamage ? m.lampDamage.head[i] ?? 1 : 1));
      }
      if (m.taillights) for (let i = 0; i < 2 && i < m.taillights.length; i++) {
        _v.copy(m.taillights[i]); root.localToWorld(_v);
        S.uSpotPos.value[2 + i].set(_v.x, _v.y, _v.z, 6); S.uSpotDir.value[2 + i].set(-sh, -0.25, -ch, 0.2);
        S.uSpotCol.value[2 + i].setRGB(1, 0.06, 0.03).multiplyScalar((night ? 0.9 : 0) + (v.brake || 0) * (night ? 4 : 0.3));   // [water2] by day nothing (the drops behind the car went pink)   // a glow, not a lamp: the spray must stay water-colored
      }
    }
    for (let i = 0; i < SPOTS; i++) { M.uSpotPos.value[i].copy(S.uSpotPos.value[i]); M.uSpotDir.value[i].copy(S.uSpotDir.value[i]); M.uSpotCol.value[i].copy(S.uSpotCol.value[i]); }
  }

  // how many to emit this frame from accumulator j of wheel i at `rate` per second, within the frame's budget
  _take(i, j, rate, dt) {
    const A = this.acc, o = i * 8 + j; let n = ((A[o] += rate * dt) | 0); A[o] -= n;
    if (n > this.budget) n = this.budget; this.budget -= n; return n;
  }

  update(dt, live) {
    if (!this.on) return;
    const g = this.game, v = g.veh, road = this.road, U = road.uniforms, uw = U.uWet.value;
    if (!v || !g._wx) return;
    this.time += dt;
    const t = this.time, rnd = this.rnd, sp = this.spray, mi = this.mist, F = this.field, T = this._tier();
    const pipe = g.renderer && g.renderer.pipe, shutter = Math.min(1 / 40, Math.max(1 / 240, (pipe && pipe.look && pipe.look.shutter) || 1 / 90));
    sp.uniforms.uShutter.value = shutter; mi.uniforms.uShutter.value = shutter;
    if (!v.wetGrip) v.wetGrip = [1, 1, 1, 1];
    // [water] the field's window trails the car by a fifth of its size along the way it is going: the wet tracks are behind
    // the car, so they last ~40 m back (was ~28 m) at the same resolution, and fade out over the window's last ~8 m
    if (F) { const sv = Math.hypot(v.vx, v.vz), off = sv > 2 ? F.size * 0.2 / sv : 0; F.follow(v.x - v.vx * off, v.z - v.vz * off); }
    if (dt > 0) this._lights(v, dt);
    const R = v.S.wheelR || 0.32, tw = (g.model && g.model.dims && g.model.dims.wheelWidth) || 0.24;
    const heat = (g.fxw && g.fxw.temp) || 0;
    this.budget = live ? T.cap : 0;
    let level = 0, entry = 0;
    for (let i = 0; i < 4; i++) {
      const px = g._wx[i], pz = g._wz[i], py = g._wy ? g._wy[i] : v.y;
      // the contact patch's own velocity over the ground (a teleport or reset: the car's)
      let wvx = v.vx, wvz = v.vz;
      if (this.has && dt > 0) { const dx = px - this.px[i], dz = pz - this.pz[i]; if (dx * dx + dz * dz < 9) { wvx = dx / dt; wvz = dz / dt; } }
      const moved = this.has ? Math.hypot(px - this.px[i], pz - this.pz[i]) : 0, jump = moved > 3;
      puddleAt(road, uw, px, pz, v.hintS, _P);
      const W = _P.water, wsp = Math.hypot(wvx, wvz), depth = _P.depth;
      // this wheel's frame: forward along its own plane (fronts steered), right, and the side away from the car
      const hw = v.h + (i < 2 ? v.steer || 0 : 0), fx = Math.sin(hw), fz = Math.cos(hw), rx = -Math.cos(hw), rz = Math.sin(hw);
      const out = i % 2 ? 1 : -1;                                                       // FL FR RL RR: left wheels throw to the left
      const vlong = wvx * fx + wvz * fz, vlat = wvx * rx + wvz * rz;
      const surf = i >= 2 ? (v.wRear || 0) * R : (v.wFront ? (v.wFront[i] || 0) * R : vlong);   // tread speed
      const spin = surf - vlong, slipV = (v.slipV && v.slipV[i]) || Math.abs(vlat);

      // ---- the tire: wet in the water, drying after it (time: 3-8 s of driving; faster sliding and hot), water in the tread
      if (jump) { this.wet[i] = 0; this.film[i] = 0; this.outT[i] = 99; }
      else if (W > 0.02) {
        if (this.outT[i] > 0.4 && W > 0.1) entry = Math.max(entry, W * clamp(wsp / 12, 0, 1.5));   // into the water: the slap
        this.wet[i] = Math.max(this.wet[i], Math.min(1, 0.5 + 1.6 * W)); this.film[i] = Math.max(this.film[i], Math.min(1, 0.45 + 1.4 * W)); this.outT[i] = 0;
      } else {
        const roll = clamp(wsp / 12, 0, 1), slipK = clamp((slipV - 1) / 4, 0, 1), hot = i >= 2 ? heat : heat * 0.4;
        this.wet[i] = Math.max(0, this.wet[i] - (0.06 + 0.14 * roll) * (1 + 0.9 * slipK + 0.6 * hot) * dt);   // cruising ~5 s, a slow roll ~9 s, a hot slide ~2 s
        this.film[i] *= Math.exp(-moved / (6 * (1 + 0.6 * slipK)) - dt * 0.15);      // the tread's water: most of it gone in ~12-15 m
        this.outT[i] += dt;
      }
      // ---- grip: the water under the tread, then a damp tire after
      const inW = smooth(0.02, 0.3, W);
      const want = wetTireGrip(this.wet[i]) * (1 - inW) + waterGrip(depth, wsp) * inW;
      this.grip[i] += (want - this.grip[i]) * (want < this.grip[i] ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 12));
      if (Math.abs(want - this.grip[i]) < 2e-4) this.grip[i] = want;   // a dry tire is exactly dry again (1, not 0.99998)
      v.wetGrip[i] = this.grip[i]; this.depth[i] = depth;
      level += W * clamp(wsp / 20, 0, 1.4) * 0.25 + this.film[i] * clamp((wsp - 8) / 25, 0, 1) * 0.04;

      // ---- the wet track it lays after the water (prints rolling, a wide smear sliding)
      if (F && this.has && !jump && moved > 0.01 && W < 0.3 && this.film[i] > 0.03) {
        const slideW = clamp(Math.abs(vlat) / Math.max(wsp, 1), 0, 1) * 0.14;
        F.track(this.px[i], this.pz[i], px, pz, tw * 0.46 + slideW, Math.min(1, this.filmPrev[i] * 0.95), Math.min(1, this.film[i] * 0.95));
      }
      this.water[i] = W;
      if (!live || jump) continue;
      // ---- a wet tire at speed flings the water out of its tread for a second or two (and a damp road a little all the time)
      const fling = (this.wet[i] > 0.3 ? Math.exp(-this.outT[i] / 0.7) * smooth(0.3, 0.8, this.wet[i]) : 0) * (W > 0.02 ? 0 : 1) + smooth(0.45, 0.85, this.damp) * 0.1;   // [water2] a merely damp road (Highland, Karst) flings nothing; the soaked lot a little
      if (fling > 0.01 && wsp > 6) {
        const n = this._take(i, 7, 220 * fling * T.q * clamp((wsp - 6) / 18, 0, 1.3), dt);
        for (let j = 0; j < n; j++) {
          const a = 0.3 + 0.9 * rnd(), lift = 0.6 + 0.12 * surf * (0.3 + 0.7 * rnd()), carry = 0.6 + 0.3 * rnd();   // off the top-rear of the tread, up and back
          sp.add(t - rnd() * dt, DROP, px - fx * R * Math.sin(a), py + R * (1 - Math.cos(a)) * 0.8, pz - fz * R * Math.sin(a),
            wvx * carry - fx * Math.max(0, spin) * 0.3 + rx * out * 0.5 * rnd(), lift, wvz * carry - fz * Math.max(0, spin) * 0.3 + rz * out * 0.5 * rnd(),
            0.0012 + 0.0022 * rnd(), 0.35 + 0.35 * rnd(), 0.5 + 0.5 * rnd(), py);
        }
      }
      if (W < 0.02) continue;

      // ---- the water: the bow wave dragged through the puddle, and the drops that fall back
      if (F && wsp > 0.4 && this.has) F.impulse(this.px[i] + fx * 0.12, this.pz[i] + fz * 0.12, px + fx * 0.12, pz + fz * 0.12, 0.2 + 0.003 * wsp, -W * Math.min(1, wsp / 6) * 0.045);
      if (wsp < 1.0 && Math.abs(spin) < 2) continue;
      const k = W * T.q, slide = Math.abs(vlat), sideDir = Math.sign(vlat) || out;
      // [water] the user: "little splashes and sprinkles", no "big, low-resolution, unrealistic clouds". Everything below is
      // drops and torn sheet at full resolution; the only soft part is a faint mist above ~45 km/h.
      // the crown splash: sheet and drops fanned out of both sides of the contact patch (mostly outboard: the inboard half
      // goes under the car), low and fast; at 30 km/h about knee high, at 100 km/h above the roof line
      // [water2] "a big, bright sheet out sideways": dense, larger sheet fragments (3-9 cm, bigger with speed) that overlap
      // into a fan for the ~0.2 s the sheet holds together, and the drops it breaks into, which fly on
      let n = this._take(i, 0, 1900 * k * clamp(wsp / 12, 0.1, 1.8), dt);
      const shK = 0.6 + 0.03 * wsp;
      for (let j = 0; j < n; j++) {
        const s = rnd() < 0.75 ? out : -out, lat = s * (0.6 + 0.2 * wsp) * (0.45 + 0.8 * rnd()), up = (0.9 + 0.15 * wsp) * (0.25 + 1.0 * rnd()), carry = 0.3 + 0.45 * rnd();
        const fwd = (rnd() - 0.65) * 0.25, x = px + rx * s * tw * 0.5 + fx * fwd, z = pz + rz * s * tw * 0.5 + fz * fwd;
        const kind = rnd() < 0.55 ? SHEET : DROP;
        sp.add(t - rnd() * dt, kind, x, py + 0.02, z, wvx * carry + rx * lat + (rnd() - 0.5) * 0.5, up, wvz * carry + rz * lat + (rnd() - 0.5) * 0.5,
          kind === SHEET ? (0.025 + 0.04 * rnd()) * shK : 0.002 + 0.0045 * rnd() * rnd(), kind === SHEET ? 0.12 + 0.16 * rnd() : 0.45 + 0.45 * rnd(), kind === SHEET ? 1.4 + 1.0 * rnd() : 0.5 + 0.6 * rnd(), py);
      }
      // the rooster tail: water carried round by the tread leaves the back of the tire, up and behind (rears mostly, more
      // with wheelspin)
      n = this._take(i, 1, (i >= 2 ? 1 : 0.45) * 900 * k * clamp((wsp - 4) / 20, 0, 1.4) + 500 * k * clamp((spin - 1.5) / 8, 0, 1.3), dt);
      for (let j = 0; j < n; j++) {
        const lift = (0.08 + 0.13 * rnd()) * Math.max(surf, wsp) + 0.4, back = Math.max(0, spin) * (0.2 + 0.4 * rnd()), carry = 0.55 + 0.35 * rnd();
        const x = px - fx * R * (0.25 + 0.3 * rnd()) + rx * (rnd() - 0.5) * tw, z = pz - fz * R * (0.25 + 0.3 * rnd()) + rz * (rnd() - 0.5) * tw;
        const spr = 0.45 + 0.05 * wsp, kind = rnd() < 0.65 ? DROP : SHEET;
        sp.add(t - rnd() * dt, kind, x, py + R * (0.1 + 0.35 * rnd()), z, wvx * carry - fx * back + (rnd() - 0.5) * spr + rx * out * 0.4 * rnd(), lift, wvz * carry - fz * back + (rnd() - 0.5) * spr + rz * out * 0.4 * rnd(),
          kind === SHEET ? (0.02 + 0.035 * rnd()) * shK : 0.0015 + 0.0035 * rnd(), kind === SHEET ? 0.14 + 0.16 * rnd() : 0.6 + 0.6 * rnd(), kind === SHEET ? 2.0 + rnd() : 0.35 + 0.5 * rnd(), py);
      }
      // sliding through: the tire bulldozes a wall of water out in the slide direction (a drift through a puddle)
      n = this._take(i, 2, 1400 * k * clamp((slide - 1.2) / 6, 0, 1.6), dt);
      for (let j = 0; j < n; j++) {
        const push = slide * (0.8 + 0.6 * rnd()), up = (0.8 + 0.15 * slide) * (0.35 + 0.9 * rnd()), carry = 0.35 + 0.4 * rnd();
        const x = px + rx * sideDir * tw * 0.55 + fx * (rnd() - 0.5) * 0.3, z = pz + rz * sideDir * tw * 0.55 + fz * (rnd() - 0.5) * 0.3;
        const kind = rnd() < 0.45 ? SHEET : DROP;
        sp.add(t - rnd() * dt, kind, x, py + 0.03, z, rx * sideDir * push + fx * vlong * carry + (rnd() - 0.5) * 1.0, up, rz * sideDir * push + fz * vlong * carry + (rnd() - 0.5) * 1.0,
          kind === SHEET ? (0.025 + 0.04 * rnd()) * shK : 0.0015 + 0.0035 * rnd(), kind === SHEET ? 0.14 + 0.16 * rnd() : 0.5 + 0.55 * rnd(), kind === SHEET ? 1.8 + 1.2 * rnd() : 0.45 + 0.5 * rnd(), py);
      }
      // mist: only at speed, a little; short-lived and small (it must never read as a cloud)
      n = this._take(i, 3, 26 * k * clamp((wsp - 12.5) / 15, 0, 1.4) + 14 * k * clamp((slide - 5) / 8, 0, 1), dt);
      for (let j = 0; j < n; j++) {
        const x = px - fx * R * 0.6 + rx * out * 0.2 * rnd(), z = pz - fz * R * 0.6 + rz * out * 0.2 * rnd();
        mi.add(t - rnd() * dt, MIST, x, py + 0.12 + 0.25 * rnd(), z, wvx * (0.45 + 0.3 * rnd()) + rx * out * (0.5 + rnd()) + rx * sideDir * slide * 0.3, 0.3 + 0.6 * rnd(), wvz * (0.45 + 0.3 * rnd()) + rz * out * (0.5 + rnd()) + rz * sideDir * slide * 0.3,
          0.08 + 0.1 * rnd(), 0.35 + 0.35 * rnd(), 3.2 + 1.5 * rnd(), py);
      }
      // where some of the drops come down again: rings on the water (only where there is water)
      if (F) for (let j = 0; j < 2; j++) {
        if (rnd() > Math.min(1, k * 2)) continue;
        const ft = 0.15 + 0.5 * rnd(), lat = out * (0.7 + 0.2 * wsp) * 0.5 * rnd();
        const x = px + wvx * ft * 0.5 + rx * lat * ft, z = pz + wvz * ft * 0.5 + rz * lat * ft;
        if (puddleAt(road, uw, x, z, v.hintS, _P2).mask > 0.3) F.impulse(x, z, x, z, 0.05 + 0.05 * rnd(), -0.015 - 0.025 * rnd());
      }
    }
    this.filmPrev.set(this.film);
    for (let i = 0; i < 4; i++) { this.px[i] = g._wx[i]; this.pz[i] = g._wz[i]; }
    this.has = true;
    if (F && dt > 0) {
      F.step(dt);
      if (U.tWetField) { U.tWetField.value = F.texture; U.uWetField.value.set(F.cx, F.cz, F.size, 1); U.uWetFieldP.value.set(1 / F.res, 3.0, 1.0, t); }   // ripple gain 3: at 12 (and 7) the wake's slopes tilted the mirror to the white sky in bands
    } else if (U.uWetFieldP) U.uWetFieldP.value.w = t;
    // the sound of it (audio.js): a level from the water under the tires and the speed, a slap on the way in
    this.level = live ? clamp(level, 0, 1) : 0; this.entry = live ? clamp(entry, 0, 1) : 0;
    if (g.audio && g.audio.setWater) g.audio.setWater(this.level, v.speed, this.entry);
    sp.update(t); mi.update(t);
    const st = this.stats; st.spray = sp.live; st.mist = mi.live;
    for (let i = 0; i < 4; i++) { st.water[i] = Math.round(this.water[i] * 100) / 100; st.grip[i] = Math.round(this.grip[i] * 1000) / 1000; st.wet[i] = Math.round(this.wet[i] * 100) / 100; st.film[i] = Math.round(this.film[i] * 100) / 100; }
  }

  dispose() {
    this._resetGrip();
    const U = this.road && this.road.uniforms; if (U && U.uWetField) U.uWetField.value.w = 0;
    if (this.game.skids && this.game.skids.wet === this.wet) this.game.skids.wet = null;
    this.spray.dispose(); this.mist.dispose(); this.field && this.field.dispose();
  }
}
