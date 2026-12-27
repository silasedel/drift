// [vol2] Volumetric fog and light, a pass of its own (it used to be 3-16 noisy steps inside the half-res AO pass, additive only).
//
// March (VOL_FS, at 1/2 or 1/3 of the internal size): from the camera to the surface (at most look.shaftFar m) through
//   - the map's own fog, as atmos.js draws it: height fog, uniform fog, the low mist layer. Only the sun light scattered in
//     it is added here (its body color and extinction are already in the materials);
//   - two extra layers that exist only here, hugging the real ground (the terrain's height field): `air`, a thin haze some
//     tens of meters deep that makes shafts readable, and `ground`, a shallow fog of drifting banks. These both scatter
//     (sun + sky) and absorb, so far things sink into them: that is the transmittance in the output's alpha.
// Lit by the sun through the near and far shadow maps and the baked terrain shadow, and at night by the nearest lamps' cones. Density from one tiling 3D noise fetch per
// step (two scales), so banks and wisps are on for every tier.
// Resolve (VOL_RES_FS): each frame marches with a new jitter; the result is accumulated over ~14 frames, reprojected at
// the distance the light comes from and clipped to what this frame's neighborhood allows (no ghosts behind the car).
// The TAA resolve lays it over the scene: color x a + rgb, upsampled along depth edges.
import * as THREE from 'three';

let noise3 = null;
/** 48^3 tiling noise: R = billowy fBm (banks), G = finer wisps. ~220 KB, built once. */
export function volNoise() {
  if (noise3) return noise3;
  const S = 48, data = new Uint8Array(S * S * S * 2); let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const lat = (n) => { const a = new Float32Array(n * n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const oct = [3, 6, 12, 24].map((n) => [n, lat(n)]);
  // one axis of the smooth interpolation, precomputed
  const ax = oct.map(([n]) => Array.from({ length: S }, (_, i) => { const x = i / S * n, k = Math.floor(x), f = x - k; return [k % n, (k + 1) % n, f * f * (3 - 2 * f)]; }));
  const v = [0, 0, 0, 0]; let o = 0;
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    for (let q = 0; q < 4; q++) {
      const [n, a] = oct[q], X = ax[q][x], Y = ax[q][y], Z = ax[q][z], g = (i, j, k) => a[(k * n + j) * n + i];
      const m = (k) => { const p = g(X[0], Y[0], k), r = g(X[0], Y[1], k); return (p + (g(X[1], Y[0], k) - p) * X[2]) * (1 - Y[2]) + (r + (g(X[1], Y[1], k) - r) * X[2]) * Y[2]; };
      v[q] = m(Z[0]) * (1 - Z[2]) + m(Z[1]) * Z[2];
    }
    const a = v[0] * 0.5 + v[1] * 0.3 + v[2] * 0.2, b = v[1] * 0.3 + v[2] * 0.4 + v[3] * 0.3;
    data[o++] = Math.max(0, Math.min(255, ((a - 0.5) * 2.1 + 0.5) * 255)); data[o++] = Math.max(0, Math.min(255, ((b - 0.5) * 2.1 + 0.5) * 255));
  }
  const t = new THREE.Data3DTexture(data, S, S, S); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.unpackAlignment = 1;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true;
  return (noise3 = t);
}

export const VOL_FS = (DEPTH, atmosGlsl) => /* glsl */`
  varying vec2 vUv; precision highp sampler3D;
  ${DEPTH}
  uniform vec2 uTexel; uniform mat4 uCamWorld; uniform vec3 uCamPos; uniform vec4 uAo;
  uniform vec3 uHazeCol; uniform vec4 uHaze, uHalo, uHzN;       // as in the AO pass (photoreal.js)
  ${atmosGlsl}
  uniform sampler2DShadow tSunSh; uniform mat4 uSunShMat; uniform float uSunShOn;
  #ifdef VOL_FAR
    uniform sampler2DShadow tAtFar; uniform mat4 uAtFarMat; uniform vec4 uAtFar;
  #endif
  uniform sampler3D tVolN; uniform sampler2D tVolH; uniform vec4 uVolH;   // height field: origin xz, 1 / cell, on
  uniform vec4 uVolA;                                           // air density (1/m), its depth (m), ground fog density, its depth (m)
  uniform vec4 uVolB;                                           // ambient gain, wide-lobe share, ground level without a height field, ground patchiness
  uniform vec3 uVolAmb;
  uniform vec4 uLamp[8]; uniform vec3 uLampCol[8]; uniform vec4 uLampDir[8]; uniform vec4 uVolL;   // [vollamp] lamp gain (0 = off), falloff (1/m), share of the ground fog lit, reach (m)
  float volShadow(vec3 p){
    if (uSunShOn > 0.5) { vec3 q = (uSunShMat * vec4(p, 1.0)).xyz; if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 && q.z < 1.0) return texture(tSunSh, vec3(q.xy, q.z - 0.0004)); }
    #ifdef VOL_FAR
      if (uAtFar.x > 0.5) { vec3 q = (uAtFarMat * vec4(p, 1.0)).xyz; if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 && q.z < 1.0) return texture(tAtFar, vec3(q.xy, q.z - uAtFar.w)); }
    #endif
    return 1.0;
  }
  float volGround(vec2 w){ if (uVolH.w < 0.5) return uVolB.z; ivec2 mx = textureSize(tVolH, 0) - 1; return texelFetch(tVolH, clamp(ivec2((w - uVolH.xy) * uVolH.z), ivec2(0), mx), 0).r; }
  float volBase(vec3 p){ float sg = uAtFog.x * exp(-max(p.y - uAtFog.z, -40.0) * uAtFog.y) + uAtFog2.x;
    #ifdef HZ_MIST
      sg += uAtMist.x * exp(-max(p.y - uAtMist.z, -40.0) * uAtMist.y);
    #endif
    return sg; }
  void main(){
    vec2 uv0 = (floor(vUv / uTexel) + 0.5) * uTexel; float d = rawD(uv0), z = linD(d); bool sky = d >= 0.999999;
    vec3 rv = normalize(vPos(uv0, 1.0)), rd = normalize(mat3(uCamWorld) * rv);
    float dist = sky ? uHaze.z * (1.0 - uHalo.w) : min(z / max(-rv.z, 1e-3), uHaze.z);
    float jit = fract(ign(gl_FragCoord.xy) + uAo.w * 0.61803399), dn = min(dist, uHalo.z);
    float T = 1.0, S = 0.0, Tx = 1.0, A = 0.0;
    for (int i = 0; i < VOL_N; i++) {
      float a0 = float(i) / float(VOL_N), a1 = float(i + 1) / float(VOL_N);
      float ta = dn * a0 * a0, tb = dn * a1 * a1, t = mix(ta, tb, jit), dt = tb - ta;   // denser steps near the camera
      vec3 p = uCamPos + rd * t;
      vec3 q = (p - vec3(uHzN.z, 0.0, uHzN.w)) * uHzN.y * 0.22 * vec3(1.0, 1.7, 1.0);
      float n1 = texture(tVolN, q).r, n2 = texture(tVolN, q * 3.1 + 0.37).g, n = n1 * 0.68 + n2 * 0.32;
      float sb = volBase(p) * mix(1.0, smoothstep(0.2, 0.8, n) * 2.0, uHzN.x);
      float h = p.y - volGround(p.xz), hc = max(h, 0.0);
      float bank = smoothstep(0.3 + 0.25 * uVolB.w, 0.85, n - hc * 0.03);
      float sx = (uVolA.x * exp(-hc / uVolA.y) * (0.45 + 1.1 * n) + uVolA.z * exp(-hc / uVolA.w) * mix(1.0, bank * 2.2, uVolB.w))
               * smoothstep(-6.0, -2.0, h) * (1.0 - smoothstep(0.55, 1.0, t / uHalo.z));   // none inside a tunnel (under the terrain); gone at the march's end
      float sg = sb + sx, att = exp(-sg * dt), ax = exp(-sx * dt);
      if (sg * dt * T > 1.0e-5) S += T * (1.0 - att) * atSunVis(p) * volShadow(p);
      A += Tx * (1.0 - ax); T *= att; Tx *= ax;
    }
    if (dist > dn) for (int i = 0; i < 2; i++) {                 // the rest of the ray: two coarse steps through the terrain's own shadow
      float ta = mix(dn, dist, float(i) * 0.5), tb = mix(dn, dist, float(i + 1) * 0.5);
      vec3 p = uCamPos + rd * mix(ta, tb, 0.5); float att = exp(-volBase(p) * (tb - ta));
      S += T * (1.0 - att) * atSunVis(p); T *= att;
    }
    float c = dot(rd, uAtSunDir), cs = max(c, 0.0), wide = pow(0.5 + 0.5 * c, 5.0);
    float ph = uHaze.y + (1.0 - uHaze.y) * mix(pow(cs, uAtFog2.y), wide, uVolB.y);
    // [vollamp] light cones of the nearest lamps in the same drifting air: samples spaced evenly in angle round each lamp, so
    // they gather where its light is (an inverse-square source is missed by the march's own steps, meters apart)
    vec3 Lm = vec3(0.0);
    if (uVolL.x > 0.0) for (int k = 0; k < 8; k++) {
      if (uLamp[k].w <= 0.0) continue;
      vec3 o = uCamPos - uLamp[k].xyz; float b = -dot(o, rd), h = sqrt(max(dot(o, o) - b * b, uLamp[k].w * uLamp[k].w));
      if (h > uVolL.w) continue;
      float a0 = atan(max(-b, -uVolL.w) / h), a1 = atan(min(dist - b, uVolL.w) / h); if (a1 <= a0) continue;
      for (int j = 0; j < 2; j++) {
        float th = mix(a0, a1, (float(j) + fract(jit + float(k) * 0.37)) * 0.5), s = h * tan(th), r = length(vec2(h, s));
        vec3 p = uCamPos + rd * (b + s), l = (p - uLamp[k].xyz) / r;
        float cone = uLampDir[k].w < -0.5 ? 1.0 : smoothstep(uLampDir[k].w, mix(uLampDir[k].w, 1.0, 0.6), dot(l, uLampDir[k].xyz));
        vec3 q = (p - vec3(uHzN.z, 0.0, uHzN.w)) * uHzN.y * 0.22 * vec3(1.0, 1.7, 1.0);
        float n = texture(tVolN, q * 1.7).r * 0.6 + texture(tVolN, q * 5.3 + 0.37).g * 0.4;
        float den = 0.25 + 1.5 * n * n + uVolL.z * exp(-max(p.y - volGround(p.xz), 0.0) / uVolA.w) * smoothstep(0.4, 0.8, n);
        Lm += uLampCol[k] * (cone * den * exp(-r * uVolL.y) * (1.0 - smoothstep(0.7, 1.0, r / (uVolL.w * 1.42))) * (a1 - a0) / h * 0.5);
      }
    }
    gl_FragColor = vec4(uHazeCol * S * uHaze.x * ph + uVolAmb * A + Lm * uVolL.x, Tx);
  }
`;

export const VOL_RES_FS = (DEPTH) => /* glsl */`
  varying vec2 vUv; ${DEPTH}
  uniform sampler2D tRaw, tHist; uniform vec2 uTexel, uVTexel; uniform mat4 uCamWorld, uPrevVP; uniform vec4 uVolR;   // blend, reprojection share, its cap m, -
  float zAt(vec2 uv){ return linD(rawD((floor(uv / uTexel) + 0.5) * uTexel)); }
  void main(){
    float z0 = zAt(vUv), tol = 1.0 / (0.12 * z0 + 0.15), ws = 0.0; vec4 m1 = vec4(0.0), m2 = vec4(0.0), c = vec4(0.0); float n = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 uv = vUv + vec2(float(x), float(y)) * uVTexel; vec4 s = texture2D(tRaw, uv);
      if (!(s.a >= 0.0 && s.a <= 1.0 && s.r < 1.0e4 && s.g < 1.0e4 && s.b < 1.0e4 && s.r >= 0.0)) s = vec4(0.0, 0.0, 0.0, 1.0);
      float dz = abs(zAt(uv) - z0) * tol, w = 1.0 / (1.0 + 6.0 * dz * dz) * (x == 0 && y == 0 ? 1.0 : 0.6);
      c += s * w; ws += w; m1 += s * w; m2 += s * s * w;
    }
    c /= ws; m1 /= ws; vec4 sg = sqrt(max(m2 / ws - m1 * m1, vec4(0.0)));
    float zr = min(z0 * uVolR.y, uVolR.z);                       // where along the ray its light comes from, on average
    vec4 pc = uPrevVP * (uCamWorld * vec4(vPos(vUv, zr), 1.0)); vec2 huv = pc.xy / pc.w * 0.5 + 0.5;
    if (uVolR.x >= 1.0 || !(pc.w > 1.0e-5) || !(huv.x >= 0.0 && huv.y >= 0.0 && huv.x <= 1.0 && huv.y <= 1.0)) { gl_FragColor = c; return; }
    vec4 h = texture2D(tHist, huv), e = sg * 1.6 + 0.004 * m1 + 1.0e-4;
    h = clamp(h, m1 - e, m1 + e);
    gl_FragColor = mix(h, c, uVolR.x);
  }
`;
