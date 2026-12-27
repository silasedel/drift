// Photoreal image pipeline (opt-in: new Renderer(canvas, quality, { photoreal: true })).
//
//   scene      -> HDR target + depth texture, projection jittered per frame when TAA is on (MSAA when it is not)
//   depth      -> half-res ambient occlusion + volumetric haze (sun shafts through the baked terrain shadow map,
//                 airlight halos around lamps), depth-aware blur
//   [dof]      -> gather depth of field focused on the car (menus, garage, photo mode), before the temporal resolve
//   taa        -> history reprojected from depth + camera motion (the car by its own rigid motion), variance clip in
//                 YCoCg, Catmull-Rom history; a burst of jittered sub-frames refills the history after a camera cut
//   [motion]   -> [mblur] motion blur with a real shutter: full-res velocity (world from depth reprojection, the car by its own rigid
//                 motion, wheels along their spin arc), tile / neighbour max, depth-aware reconstruction gather (McGuire 2012)
//   exposure   -> 32x18 log-luminance -> 1x1 adapted luminance (also sun / lamp visibility for the lens flare)
//   bloom      -> soft-knee, clamped prefilter + 13-tap down / tent up chain
//   composite  -> exposure, bloom, lens flare, vignette, tone map (AgX / ACES / Neutral), grade, sRGB
//   final      -> sharpen (TAA) or FXAA, film grain, dither -> screen (also the upscale when resolution scaling is active)
//
// Everything works from the main render's depth buffer: nothing re-renders the scene with override materials
// (the terrain is displaced in its vertex shader and foliage is instanced alpha-tested geometry).
//
// For other modules (stable): pipe.uDepth ({ value: scene depth texture }), pipe.uProj ({ value: vec4(tan(fovX/2),
// tan(fovY/2), near, far) }), pipe.w / pipe.h (size of that depth texture = internal render size, changes with
// resolution scaling), pipe.fxPass (soft-particle stage, see src/drift/fx/stage.js).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { CloudLayer } from './clouds.js';   // [clouds]
import { ENV4_OFF } from '../drift/env4.js';   // [env4]
import { VC } from '../run/viewcull.js';   // [viewcull]
import { VOL_FS, VOL_RES_FS, volNoise } from './volumetrics.js';   // [vol2]

const VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const mk = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

export const MAX_LAMPS = 8;
const VOL0 = { air: 0, ground: 0 };   // [vol2] a look without its own layers: only the shafts through the map's fog
const FX_NONE = new THREE.DataTexture(new Uint8Array(4), 1, 1); FX_NONE.needsUpdate = true;   // [fx] empty particle layer
export const TONE = { aces: 0, agx: 1, neutral: 2, filmic: 3, cine: 4 };   // [cine] AgX + look (uLook)

// [nan] NaN / Inf guard for the HDR passes. One bad pixel (a zero normal, an overflowing highlight) used to stick in the TAA
// history (mix(NaN, x, w) stays NaN, the variance clip cannot pull it back) and showed as a black patch with a green fringe.
// HDR_MAX is far above anything the tone curve tells apart, so a clamp there changes nothing visible.
const SAN_GLSL = /* glsl */`
  #define HDR_MAX 30000.0
  bool badC(vec3 c){ return any(isnan(c)) || any(isinf(c)) || !(abs(c.r) + abs(c.g) + abs(c.b) < 1.0e30); }
  vec3 san(vec3 c){ return badC(c) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(HDR_MAX)); }
`;
const DEPTH_GLSL = /* glsl */`
  uniform sampler2D tDepth; uniform vec4 uProj;              // tan(fovX/2), tan(fovY/2), near, far
  float rawD(vec2 uv){ return texture2D(tDepth, uv).x; }
  float linD(float d){ return uProj.z * uProj.w / (uProj.w - d * (uProj.w - uProj.z)); }
  vec3 vPos(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z); }
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  // 4x4 ordered pattern: its period is exactly what the 5-tap blur removes
  float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
`;

// ---- half-res: ambient occlusion (a) + in-scattered light (rgb)
const AOHAZE_FS = (atmosGlsl) => /* glsl */`
  varying vec2 vUv;
  ${DEPTH_GLSL}
  uniform vec2 uTexel; uniform mat4 uCamWorld; uniform vec3 uCamPos;
  uniform vec4 uAo;                                           // radius m, intensity, max distance m, frame index (0 = fixed pattern)
  uniform mat4 uAoCarInv; uniform vec3 uAoCarBox;              // [aa] the car's box (photoreal setCar)
  uniform sampler2D tCarMask; uniform float uMaskOn;            // [mb] its silhouette
  uniform vec3 uHazeCol; uniform vec4 uHaze;                  // sun shaft strength, isotropic phase, far m, halo strength
  uniform vec4 uHalo;                                         // halo falloff 1/m, beam shaping 0..1 (downward floodlight cone), shaft range m (fine steps), sky haze cut 0..1 ([ring5] look.hazeSky)
  uniform vec4 uLamp[${MAX_LAMPS}]; uniform vec3 uLampCol[${MAX_LAMPS}];
  ${atmosGlsl || 'uniform vec3 uAtSunDir; uniform vec4 uAtFog; uniform vec4 uAtFog2; float atSunVis(vec3 p){ return 1.0; }'}
  uniform vec4 uRay;                                          // [cine] screen-space sun rays: sun uv, strength (0 = off), metres of air for full effect
  uniform float uAoSun;                                       // [render] share of the light that is direct sun where the sun reaches (AO_SUN)
  uniform vec4 uCs;                                           // [render] contact shadows: ray length m, thickness m, max distance m, strength
  uniform vec4 uHzN;                                          // [atmo] drifting density in the shaft march: amount (0 = even), 1/scale m, wind offset x, z (m)
  #ifdef HZ_NOISE
    // value noise in 3D (two octaves) for the volumetric fog: the shafts go through drifting banks and wisps, not an even veil
    float hzH(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float hzV(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hzH(i), hzH(i + vec3(1, 0, 0)), f.x), mix(hzH(i + vec3(0, 1, 0)), hzH(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(hzH(i + vec3(0, 0, 1)), hzH(i + vec3(1, 0, 1)), f.x), mix(hzH(i + vec3(0, 1, 1)), hzH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float hzDen(vec3 p){ vec3 q = (p - vec3(uHzN.z, 0.0, uHzN.w)) * uHzN.y * vec3(1.0, 1.8, 1.0); float n = hzV(q) * 0.65 + hzV(q * 2.7 + 7.3) * 0.35;
      return mix(1.0, smoothstep(0.25, 0.75, n) * 2.0, uHzN.x); }
  #else
    float hzDen(vec3 p){ return 1.0; }
  #endif
  // [atmo] the low mist layer of atmos.js (valley mist, sea fog) takes part in the in-scatter: shafts through the mist
  float hzSig(vec3 p){ float sg = uAtFog.x * exp(-max(p.y - uAtFog.z, -40.0) * uAtFog.y) + uAtFog2.x;
    #ifdef HZ_MIST
      sg += uAtMist.x * exp(-max(p.y - uAtMist.z, -40.0) * uAtMist.y);
    #endif
    return sg; }
  #ifdef SHAFTS
    // god rays through trees, barriers and props: the march also looks into the sun's shadow maps (the sharp one around
    // the car, then the wide one), not only into the baked terrain shadow
    uniform sampler2DShadow tSunSh; uniform mat4 uSunShMat; uniform float uSunShOn;
    uniform sampler2DShadow tAtFar; uniform mat4 uAtFarMat; uniform vec4 uAtFar;
    float shaftVis(vec3 p){
      if (uSunShOn > 0.5) { vec3 q = (uSunShMat * vec4(p, 1.0)).xyz; if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 && q.z < 1.0) return texture(tSunSh, vec3(q.xy, q.z - 0.0004)); }
      if (uAtFar.x > 0.5) { vec3 q = (uAtFarMat * vec4(p, 1.0)).xyz; if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 && q.z < 1.0) return texture(tAtFar, vec3(q.xy, q.z - uAtFar.w)); }
      return 1.0;
    }
  #else
    float shaftVis(vec3 p){ return 1.0; }
  #endif
  void main(){
    // reconstruct positions only at depth-texel centres: a half-texel slip is centimetres of error on grazing ground
    vec2 uv0 = (floor(vUv / uTexel) + 0.5) * uTexel;
    float d = rawD(uv0), z = linD(d); bool sky = d >= 0.999999;
    float ao = 1.0;
    #if AO_N > 0
    if (!sky && z < uAo.z) {
      vec3 P = vPos(uv0, z);
      vec2 ex = vec2(uTexel.x, 0.0), ey = vec2(0.0, uTexel.y);
      float zr = linD(rawD(uv0 + ex)), zl = linD(rawD(uv0 - ex)), zu = linD(rawD(uv0 + ey)), zd = linD(rawD(uv0 - ey));
      vec3 dx = abs(zr - z) < abs(z - zl) ? vPos(uv0 + ex, zr) - P : P - vPos(uv0 - ex, zl);
      vec3 dy = abs(zu - z) < abs(z - zd) ? vPos(uv0 + ey, zu) - P : P - vPos(uv0 - ey, zd);
      vec3 N = normalize(cross(dx, dy));
      vec2 rUV = min(uAo.x * 0.5 / (z * uProj.xy), vec2(0.1 * uProj.y / uProj.x, 0.1));
      float phi = fract(ign(gl_FragCoord.xy + vec2(uAo.w * 5.588238, uAo.w * 3.141593)) + uAo.w * 0.618034) * 6.2831853, R2 = uAo.x * uAo.x, sum = 0.0;   // [aa] the noise moves each frame: TAA averages it out instead of a fixed diagonal lattice
      #ifndef AO_GT
      for (int i = 0; i < AO_N; i++) {
        float a = (float(i) + 0.5) / float(AO_N), ang = a * 43.9822971 + phi;       // 7 turns
        vec2 suv = (floor((uv0 + vec2(cos(ang), sin(ang)) * a * rUV) / uTexel) + 0.5) * uTexel;
        vec3 v = vPos(suv, linD(rawD(suv))) - P; float vv = dot(v, v), vn = dot(v, N);
        float f = max(R2 - vv, 0.0);
        // angular bias: facet creases of the terrain grid, the road sweep and the gentle curve of a car panel (whose normal is
        // rebuilt from a stepped depth buffer) must not self-occlude: at 0.09 the doors showed a cross-hatch of the sample pattern
        sum += f * f * f * max((vn - 0.17 * sqrt(vv) - 0.004 - 0.001 * z) / (vv + 0.008), 0.0);
      }
      ao = max(0.0, 1.0 - sum * 5.0 / (R2 * R2 * R2 * float(AO_N)) * uAo.y);
      #else
      // [pr2] high / ultra: ground-truth AO (Jimenez et al. 2016): in 2 screen slices per pixel (turned every frame, TAA integrates)
      // the highest horizon each side within the radius, and the cosine-weighted visible arc between them against the
      // normal projected into the slice. Unlike the point-sampling estimate above it does not saturate in wide concave
      // shapes (the ground under the car, a kerb's foot, a wall's base) and does not darken flat ground at all.
      { vec3 V = normalize(-P); float vis = 0.0; const int GS = AO_N / 4 + 1;
        float jt = fract(ign(gl_FragCoord.xy * 1.37 + uAo.w * 7.13));
        for (int sl = 0; sl < 2; sl++) {
          float ang = phi * 0.5 + float(sl) * 1.5707963; vec2 dir = vec2(cos(ang), sin(ang));
          vec3 d3 = vec3(dir, 0.0), ortho = d3 - dot(d3, V) * V, axis = normalize(cross(d3, V));
          vec3 pn = N - axis * dot(N, axis); float pl = max(length(pn), 1e-4);
          float cn = clamp(dot(pn, V) / pl, -1.0, 1.0), n = sign(dot(ortho, pn)) * acos(cn);
          float h0 = -1.0, h1 = -1.0;
          for (int j = 0; j < GS; j++) {
            float t = (float(j) + jt) / float(GS); t = t * t * 0.95 + 0.05;
            vec2 o = dir * rUV * t;
            vec2 ua = (floor((uv0 + o) / uTexel) + 0.5) * uTexel, ub = (floor((uv0 - o) / uTexel) + 0.5) * uTexel;
            vec3 sa = vPos(ua, linD(rawD(ua))) - P, sb = vPos(ub, linD(rawD(ub))) - P;
            float la = dot(sa, sa), lb = dot(sb, sb);
            float fa = clamp(1.0 - la / R2, 0.0, 1.0), fb = clamp(1.0 - lb / R2, 0.0, 1.0);
            h0 = max(h0, mix(-1.0, dot(sa, V) * inversesqrt(la + 1e-6), fa * fa));
            h1 = max(h1, mix(-1.0, dot(sb, V) * inversesqrt(lb + 1e-6), fb * fb));
          }
          float a0 = n + max(-acos(clamp(h1, -1.0, 1.0)) - n, -1.5707963), a1 = n + min(acos(clamp(h0, -1.0, 1.0)) - n, 1.5707963);
          vis += pl * 0.25 * ((-cos(2.0 * a0 - n) + cn + 2.0 * a0 * sin(n)) + (-cos(2.0 * a1 - n) + cn + 2.0 * a1 * sin(n)));
        }
        vis = clamp(vis * 0.5, 0.0, 1.0);
        ao = pow(vis, 0.75 * uAo.y);   // aoPower ~1.6: a touch deeper than the bare integral (no indirect bounce is added back)
      }
      #endif
      ao = mix(ao, 1.0, smoothstep(uAo.z * 0.55, uAo.z, z));
      // [aa] on the car's own panels the depth-rebuilt normal of a smooth curve is stair-stepped: the sample pattern showed as a
      // cross-hatch on the doors. The car keeps a light touch of it (sills, arches); the ground round it keeps all of it.
      { vec3 lp = (uAoCarInv * (uCamWorld * vec4(P, 1.0))).xyz;
        if (abs(lp.x) < uAoCarBox.x && abs(lp.z) < uAoCarBox.y && lp.y > 0.05 && lp.y < uAoCarBox.z) ao = mix(ao, mix(1.0, ao, 0.3), uMaskOn > 0.5 ? max(texture2D(tCarMask, uv0).r, step(0.45, lp.y)) : 1.0); }
      #if defined( AO_SUN ) && defined( SHAFTS )
      // [render] occlusion takes away sky light, not sunlight: where the sun reaches this surface (facing it, outside the sun's
      // shadow maps and the baked terrain shadow) most of its light is direct, so the occlusion is mostly lifted (uAoSun =
      // the sun's share). Crevices and contact shading stay deep in the shade; sunlit walls, verges and kerbs lose the
      // dirty grey rim that screen-space AO paints into full sun.
      { vec3 Pw = (uCamWorld * vec4(P, 1.0)).xyz, Nw = normalize(mat3(uCamWorld) * N);
        float lit = clamp(dot(Nw, uAtSunDir) * 4.0, 0.0, 1.0); if (lit > 0.0) lit *= shaftVis(Pw + Nw * 0.08) * atSunVis(Pw);
        float occ = 0.0;
        #if CS_N > 0
        // [render] contact shadows: a short march toward the sun through the depth buffer (uCs.x metres, denser near the
        // surface). Whatever stands in front of the ray by less than uCs.y metres casts: tire and sill lines under the car,
        // rail posts, kerb lips, grass clumps and rocks get the crisp contact edge the shadow map (7-15 cm texels) cannot
        // draw. Only where the sun reaches (it removes sunlight, so it scales with the sun's share), off the car's own panels.
        { vec3 lp = (uAoCarInv * vec4(Pw, 1.0)).xyz; bool onCar = abs(lp.x) < uAoCarBox.x && abs(lp.z) < uAoCarBox.y && lp.y > 0.05 && lp.y < uAoCarBox.z && (uMaskOn < 0.5 || texture2D(tCarMask, uv0).r > 0.5 || lp.y > 0.45);
          if (lit > 0.01 && z < uCs.z && !onCar) {
            vec3 Lv = normalize(transpose(mat3(uCamWorld)) * uAtSunDir), Q0 = P + N * (0.015 + 0.0015 * z);
            float jc = fract(ign(gl_FragCoord.xy + vec2(uAo.w * 3.71, uAo.w * 1.93)) + uAo.w * 0.618034);
            for (int i = 0; i < CS_N; i++) {
              float t = (float(i) + jc) / float(CS_N); vec3 Q = Q0 + Lv * (t * t * uCs.x);
              if (-Q.z < uProj.z) break;
              vec2 quv = Q.xy / (-Q.z * uProj.xy) * 0.5 + 0.5;
              if (quv.x < 0.0 || quv.y < 0.0 || quv.x > 1.0 || quv.y > 1.0) break;
              float zs = linD(rawD(quv)), dz = -Q.z - zs;
              if (dz > 0.012 + 0.004 * zs && dz < uCs.y) { occ = 1.0; break; }
            }
            occ *= (1.0 - smoothstep(uCs.z * 0.6, uCs.z, z)) * uCs.w;
          } }
        #endif
        ao = mix(ao, 1.0 - occ, uAoSun * lit); }   // ambient x ao + sun x (1 - contact), normalised to the unoccluded light
      #endif
    }
    #endif
    vec3 haze = vec3(0.0);
    #if HZ_N > 0 || defined(HALOS) || RAY_N > 0
      vec3 rv = normalize(vPos(vUv, 1.0)); vec3 rd = normalize(mat3(uCamWorld) * rv);
      float dist = sky ? uHaze.z * (1.0 - uHalo.w) : min(z / max(-rv.z, 1e-3), uHaze.z);   // [ring5] uHalo.w: less air in front of the sky (space seen through a station's glass stays black)
      float jit = fract(ign(gl_FragCoord.xy) + uAo.w * 0.754878);   // [aa] gradient noise, not a 4x4 Bayer grid: TAA resolves it without a layered pattern
    #endif
    #if HZ_N > 0
    if (uHaze.x > 0.0) {
      float T = 1.0, S = 0.0;
      // [cine] the steps go where shafts can be seen: the first uHalo.z metres (trees, ridges, containers, buildings near the
      // road); the rest of the ray is two coarse samples lit through the baked terrain shadow only
      #ifdef SHAFTS
        float dn = min(dist, uHalo.z);
      #else
        float dn = dist;
      #endif
      for (int i = 0; i < HZ_N; i++) {
        float a0 = float(i) / float(HZ_N), a1 = float(i + 1) / float(HZ_N);
        float ta = dn * a0 * a0, tb = dn * a1 * a1;           // denser steps near the camera
        vec3 p = uCamPos + rd * mix(ta, tb, jit);
        float sig = hzSig(p) * hzDen(p);
        float att = exp(-sig * (tb - ta));
        S += T * (1.0 - att) * atSunVis(p) * shaftVis(p);
        T *= att;
      }
      if (dist > dn) for (int i = 0; i < 2; i++) {
        float ta = mix(dn, dist, float(i) * 0.5), tb = mix(dn, dist, float(i + 1) * 0.5);
        vec3 p = uCamPos + rd * mix(ta, tb, 0.5);
        float sig = hzSig(p);
        float att = exp(-sig * (tb - ta));
        S += T * (1.0 - att) * atSunVis(p);
        T *= att;
      }
      float cs = max(dot(rd, uAtSunDir), 0.0);
      haze += uHazeCol * S * uHaze.x * (uHaze.y + (1.0 - uHaze.y) * pow(cs, uAtFog2.y));
    }
    #endif
    #if RAY_N > 0
    // [cine] crepuscular rays in screen space: march toward the sun on screen counting open sky in the depth buffer. Ridges, trees,
    // containers and buildings break the light into streaks over everything behind and around them; distance-weighted
    // (near objects have little air in front of them), faded away from the sun. The volumetric march above stays the
    // physically based part; this is what makes the shafts read at the size the eye notices them.
    if (uRay.z > 0.0) {
      vec2 dl = (uRay.xy - vUv) / float(RAY_N), sp = vUv + dl * (jit - 0.5);
      float open = 0.0, wsum = 0.0;
      for (int i = 0; i < RAY_N; i++) {
        sp += dl; float w = 1.0 - float(i) / float(RAY_N) * 0.5;
        vec2 q = clamp(sp, vec2(0.002), vec2(0.998));
        open += step(0.999999, rawD(q)) * w; wsum += w;
      }
      float fall = exp(-length((vUv - uRay.xy) * vec2(uProj.x / uProj.y, 1.0)) * 2.8);
      float air = sky ? 1.0 : 1.0 - exp(-dist / uRay.w);
      float o = open / wsum; o *= o;                          // clean lines to the sun carry the light; half-blocked ones fall off fast (streaks, not a veil)
      haze += uHazeCol * o * fall * air * uRay.z;
    }
    #endif
    #ifdef HALOS
    // airlight around point lamps: closed-form in-scatter of an inverse-square source along the view ray
    for (int k = 0; k < ${MAX_LAMPS}; k++) {
      if (uLamp[k].w <= 0.0) continue;
      vec3 q = uLamp[k].xyz - uCamPos; float b = dot(q, rd);
      float h = sqrt(max(dot(q, q) - b * b, uLamp[k].w * uLamp[k].w));
      // damp air also absorbs: the glow dies off with the miss distance, leaving a halo instead of a veil
      float beam = uHalo.y > 0.0 ? mix(1.0, smoothstep(-0.25, 0.75, normalize(uCamPos + rd * clamp(b, 0.0, dist) - uLamp[k].xyz + vec3(0.0, -0.001, 0.0)).y * -1.0), uHalo.y) : 1.0;   // floodlights throw their light down: a cone, not a ball
      // [gapE] the ray's end is softened by a few metres: where a hillside or cliff passes through a lamp's glow, the hard cut
      // at the surface depth traced the terrain's contours through the halo as banded layers
      float dS = dist + 1.5 + 0.5 * h;
      haze += uLampCol[k] * ((atan((dS - b) / h) - atan(-b / h)) / h) * exp(-h * uHalo.x) * uHaze.w * beam;
    }
    #endif
    gl_FragColor = vec4(haze, ao);
  }
`;

// depth-aware separable blur for the half-res AO / haze buffer
const BLUR_FS = /* glsl */`
  varying vec2 vUv; ${DEPTH_GLSL}
  uniform sampler2D tSrc; uniform vec2 uDir;
  void main(){
    float zc = linD(rawD(vUv)), tol = 1.0 / (0.09 * zc + 0.06);
    vec4 acc = texture2D(tSrc, vUv) * 0.30; float ws = 0.30;
    for (int i = 1; i <= 2; i++) {
      float g = i == 1 ? 0.23 : 0.12;
      for (int s = -1; s <= 1; s += 2) {
        vec2 uv = vUv + uDir * float(i * s);
        float w = g * max(0.0, 1.0 - abs(linD(rawD(uv)) - zc) * tol);
        acc += texture2D(tSrc, uv) * w; ws += w;
      }
    }
    gl_FragColor = acc / ws;
  }
`;

// ---- bloom
const BLOOM_DOWN_FS = /* glsl */`
  varying vec2 vUv; varying float vExp; uniform sampler2D tSrc; uniform vec2 uTexel; uniform vec4 uBloom;   // threshold, knee, clamp, -
  #ifdef PREFILTER
    vec3 pre(vec3 c){
      c *= vExp;
      if (!(c.r < 1e6 && c.g < 1e6 && c.b < 1e6 && c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0);   // NaN / Inf guard
      float br = max(c.r, max(c.g, c.b));
      c *= min(1.0, uBloom.z / max(br, 1e-4));                                         // clamp peaks (sun glints) keeping hue
      br = min(br, uBloom.z);
      float soft = clamp(br - uBloom.x + uBloom.y, 0.0, 2.0 * uBloom.y); soft = soft * soft / (4.0 * uBloom.y + 1e-4);
      return c * max(soft, br - uBloom.x) / max(br, 1e-4);
    }
    float kw(vec3 c){ return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
    uniform sampler2D tFx;                                                             // [fx] particle layer (premultiplied) blooms with the scene
    vec3 fxOver(vec2 uv){ vec4 f = texture2D(tFx, uv); return texture2D(tSrc, uv).rgb * (1.0 - f.a) + f.rgb; }   // [fx]
    #define S(o) pre(fxOver(vUv + (o) * uTexel))
  #else
    #define S(o) texture2D(tSrc, vUv + (o) * uTexel).rgb
  #endif
  void main(){
    #ifdef PREFILTER
      // 5 bilinear taps, Karis-weighted: a single hot pixel cannot light up the whole chain (no firefly flicker)
      vec3 e = S(vec2(0, 0)), j = S(vec2(-1.5, 1.5)), k = S(vec2(1.5, 1.5)), l = S(vec2(-1.5, -1.5)), m = S(vec2(1.5, -1.5));
      float we = kw(e) * 0.4, wj = kw(j) * 0.15, wk = kw(k) * 0.15, wl = kw(l) * 0.15, wm = kw(m) * 0.15;
      gl_FragColor = vec4((e * we + j * wj + k * wk + l * wl + m * wm) / (we + wj + wk + wl + wm), 1.0);
    #else
      vec3 a = S(vec2(-2, 2)), b = S(vec2(0, 2)), c = S(vec2(2, 2)), d = S(vec2(-2, 0)), e = S(vec2(0, 0)), f = S(vec2(2, 0));
      vec3 g = S(vec2(-2, -2)), h = S(vec2(0, -2)), i = S(vec2(2, -2)), j = S(vec2(-1, 1)), k = S(vec2(1, 1)), l = S(vec2(-1, -1)), m = S(vec2(1, -1));
      gl_FragColor = vec4(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
    #endif
  }
`;
const BLOOM_UP_FS = /* glsl */`
  varying vec2 vUv; uniform sampler2D tSrc, tCur; uniform vec2 uTexel; uniform float uScatter;
  void main(){
    vec2 t = uTexel;
    vec3 up = texture2D(tSrc, vUv).rgb * 4.0;
    up += (texture2D(tSrc, vUv + vec2(t.x, 0.0)).rgb + texture2D(tSrc, vUv - vec2(t.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, t.y)).rgb + texture2D(tSrc, vUv - vec2(0.0, t.y)).rgb) * 2.0;
    up += texture2D(tSrc, vUv + t).rgb + texture2D(tSrc, vUv - t).rgb + texture2D(tSrc, vUv + vec2(t.x, -t.y)).rgb + texture2D(tSrc, vUv + vec2(-t.x, t.y)).rgb;
    gl_FragColor = vec4(mix(texture2D(tCur, vUv).rgb, up * 0.0625, uScatter), 1.0);
  }
`;

// ---- auto exposure: the adapted luminance lives in a 1x1 texture, read once per pass in the vertex shader
const AE_PARS = /* glsl */`uniform sampler2D tAE; uniform vec4 uAe; uniform float uExposure; varying float vExp; varying vec4 vAE;`;   // uAe: reference luminance, strength, min, max
const VS_AE = /* glsl */`varying vec2 vUv; ${AE_PARS}
  void main(){ vUv = uv; vAE = texture2D(tAE, vec2(0.5));
    vExp = uExposure * clamp(pow(uAe.x / max(vAE.r, 1e-4), uAe.y), uAe.z, uAe.w);
    gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const mkAE = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS_AE, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

const LUM_FS = /* glsl */`
  varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uStep;
  void main(){
    float s = 0.0;
    for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
      float l = dot(texture2D(tSrc, vUv + (vec2(float(x), float(y)) - 1.5) * uStep).rgb, vec3(0.2126, 0.7152, 0.0722));
      if (!(l < 1.0e5)) l = 1.0;                                 // NaN / Inf must never reach the adaptation
      s += log2(max(l, 1.0e-4));
    }
    gl_FragColor = vec4(s / 16.0);
  }
`;
const ADAPT_FS = /* glsl */`
  varying vec2 vUv; ${DEPTH_GLSL}
  uniform sampler2D tLum, tPrev; uniform vec4 uAd;             // dt, speed toward brighter scene, toward darker scene, reset
  uniform vec4 uSunL; uniform vec4 uLampL[2]; uniform float uAspect;   // sun uv + radius + on; lamp uv + view depth + on
  void main(){
    float s = 0.0, ws = 0.0;
    for (int y = 0; y < 18; y++) for (int x = 0; x < 32; x++) {
      vec2 uv = (vec2(float(x), float(y)) + 0.5) / vec2(32.0, 18.0);
      float w = 1.0 - 0.65 * smoothstep(0.12, 0.62, length(uv - vec2(0.5, 0.42)));   // centre-weighted, a little below the middle (the road)
      s += texture2D(tLum, uv).r * w; ws += w;
    }
    float target = exp2(s / ws);
    vec4 prev = texture2D(tPrev, vec2(0.5));
    float k = 1.0 - exp(-uAd.x * (target > prev.r ? uAd.y : uAd.z));
    bool fresh = uAd.w > 0.5 || !(prev.r > 0.0) || !(prev.r < 1.0e5);
    float lum = fresh ? target : mix(prev.r, target, k);
    // how much of the sun disc / lamp is unobstructed (drives the lens flare)
    float sv = 1.0;
    if (uSunL.w > 0.5 && uSunL.x > 0.0 && uSunL.x < 1.0 && uSunL.y > 0.0 && uSunL.y < 1.0) {
      sv = 0.0;
      for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; sv += step(0.999999, rawD(uSunL.xy + vec2(cos(a) / uAspect, sin(a)) * uSunL.z * (0.35 + 0.65 * fract(float(i) * 0.618)))); }
      sv /= 8.0;
    }
    vec2 lv = vec2(0.0);
    for (int i = 0; i < 2; i++) if (uLampL[i].w > 0.5) { float v = step(uLampL[i].z - 2.0, linD(rawD(uLampL[i].xy))); if (i == 0) lv.x = v; else lv.y = v; }
    vec3 vis = vec3(sv, lv);
    gl_FragColor = vec4(lum, fresh ? vis : mix(prev.gba, vis, 0.25));
  }
`;

// ---- half-res geometry buffer: screen velocity of the static world (rg, in uv), car mask (b), linear depth (a)
const CAR_PARS = /* glsl */`
  uniform mat4 uCamWorld, uPrevVP, uCarInv, uCarToPrev; uniform vec3 uCarBox; uniform vec2 uJitter;
  uniform sampler2D tCarMask; uniform float uMaskOn;
  bool inCar(vec3 wp){ vec3 lp = (uCarInv * vec4(wp, 1.0)).xyz; return abs(lp.x) < uCarBox.x && abs(lp.z) < uCarBox.y && lp.y > 0.05 && lp.y < uCarBox.z; }
  // [mb] the car per pixel: its own silhouette (the merged shadow caster drawn into tCarMask against the scene depth), plus the
  // upper part of its box (glass and cabin are not in the caster; no road reaches 0.45 m above the car's floor). The box alone
  // took in the road round the car: a sharp rectangle in the blur and history dragged with the car.
  float carAt(vec2 uv, vec3 wp){
    vec3 lp = (uCarInv * vec4(wp, 1.0)).xyz;
    bool box = abs(lp.x) < uCarBox.x && abs(lp.z) < uCarBox.y && lp.y > 0.05 && lp.y < uCarBox.z;
    if (!box) return 0.0;
    if (uMaskOn < 0.5) return 1.0;
    return max(texture2D(tCarMask, uv).r, step(0.45, lp.y));
  }
`;
// ---- temporal anti-aliasing resolve (also applies AO / haze to the current frame so their noise is integrated)
const TAA_FS = /* glsl */`
  varying vec2 vUv; ${DEPTH_GLSL} ${CAR_PARS} ${SAN_GLSL}
  uniform sampler2D tCur, tHist, tAH; uniform vec2 uTexel;
  #ifdef USE_VOL
    uniform sampler2D tVol; uniform vec2 uVolSize;               // [vol2] in-scattered light (rgb) and what is left of the scene's own (a)
  #endif
  uniform vec4 uTaa;                                           // accumulate weight (burst after a cut, 0 = normal), blend, AO strength, exposure
  vec3 tm(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
  vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1.0e-4); }
  vec3 toY(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
  vec3 fromY(vec3 y){ return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
  // Catmull-Rom history in 5 bilinear taps: reprojection does not soften the image frame after frame
  vec3 history(vec2 uv){
    vec2 sp = uv / uTexel, tc = floor(sp - 0.5) + 0.5, f = sp - tc;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2, t0 = (tc - 1.0) * uTexel, t3 = (tc + 2.0) * uTexel, t12 = (tc + w2 / w12) * uTexel;
    float a = w12.x * w0.y, b = w0.x * w12.y, c = w12.x * w12.y, d = w3.x * w12.y, e = w12.x * w3.y;
    vec3 r = texture2D(tHist, vec2(t12.x, t0.y)).rgb * a + texture2D(tHist, vec2(t0.x, t12.y)).rgb * b + texture2D(tHist, t12).rgb * c
           + texture2D(tHist, vec2(t3.x, t12.y)).rgb * d + texture2D(tHist, vec2(t12.x, t3.y)).rgb * e;
    return san(r / (a + b + c + d + e));                     // [nan] the history is read back finite, whatever it holds
  }
  #ifdef AH_UP
    // [render] joint bilateral upsample of the half-res AO / haze: of the four half-res texels around this pixel, those whose
    // own depth (the full-res depth texel they were computed at) is far from this pixel's depth lose their weight. A plain
    // bilinear fetch blended the foreground's occlusion and the background's in-scatter across every silhouette: a light
    // haze rim round trees, poles and the car against hazy distance, a dark AO rim round them on the road behind.
    uniform vec2 uAhSize;
    vec4 ahTap(vec2 t, vec2 f, vec2 o, float z0, inout float ws){
      vec2 tuv = (t + o + 0.5) / uAhSize;
      float zi = linD(rawD((floor(tuv / uTexel) + 0.5) * uTexel)), r = abs(zi - z0) / (0.02 * z0 + 0.05);
      float w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) * (1.0 / (1.0 + 8.0 * r * r) + 1.0e-4);
      ws += w; return texture2D(tAH, tuv) * w;
    }
    vec4 ahAt(vec2 uv, bool even){
      if (even) return texture2D(tAH, uv);
      vec2 hp = uv * uAhSize - 0.5, t = floor(hp), f = hp - t; float z0 = linD(rawD(uv)), ws = 0.0;
      vec4 a = ahTap(t, f, vec2(0.0, 0.0), z0, ws) + ahTap(t, f, vec2(1.0, 0.0), z0, ws) + ahTap(t, f, vec2(0.0, 1.0), z0, ws) + ahTap(t, f, vec2(1.0, 1.0), z0, ws);
      return a / max(ws, 1.0e-6);
    }
  #else
    vec4 ahAt(vec2 uv, bool even){ return texture2D(tAH, uv); }
  #endif
  #ifdef USE_VOL
    vec4 volTap(vec2 t, vec2 f, vec2 o, float z0, inout float ws){   // [vol2] the same depth-aware upsample, wider tolerance (light has no hard detail)
      vec2 tuv = (t + o + 0.5) / uVolSize;
      float zi = linD(rawD((floor(tuv / uTexel) + 0.5) * uTexel)), r = abs(zi - z0) / (0.05 * z0 + 0.1);
      float w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) * (1.0 / (1.0 + 8.0 * r * r) + 1.0e-4);
      ws += w; return texture2D(tVol, tuv) * w;
    }
    vec4 volAt(vec2 uv, bool even){
      if (even) return texture2D(tVol, uv);
      vec2 hp = uv * uVolSize - 0.5, t = floor(hp), f = hp - t; float z0 = linD(rawD(uv)), ws = 0.0;
      vec4 a = volTap(t, f, vec2(0.0, 0.0), z0, ws) + volTap(t, f, vec2(1.0, 0.0), z0, ws) + volTap(t, f, vec2(0.0, 1.0), z0, ws) + volTap(t, f, vec2(1.0, 1.0), z0, ws);
      return a / max(ws, 1.0e-6);
    }
  #endif
  void main(){
    vec3 cr = texture2D(tCur, vUv).rgb; bool bad0 = badC(cr);
    vec3 c0 = san(cr);
    // [taafast] no depth edge within 2.5 px (most of the picture): the depth-aware upsamples below would weigh their four texels
    // like a plain filtered read does, so that one read is used instead (18 reads and their weights per pixel become 6)
    bool even = false;
    #if defined(AH_UP) || defined(USE_VOL)
      { float z0 = linD(rawD(vUv)); vec2 e = uTexel * 2.5;
        vec4 zn = vec4(linD(rawD(vUv + vec2(-e.x, -e.y))), linD(rawD(vUv + vec2(e.x, -e.y))), linD(rawD(vUv + vec2(-e.x, e.y))), linD(rawD(vUv + e))); zn = abs(zn - z0);
        even = max(max(zn.x, zn.y), max(zn.z, zn.w)) < 0.25 * (0.02 * z0 + 0.05); }
    #endif
    #ifdef USE_AH
      vec4 ah = ahAt(vUv, even); ah.rgb = san(ah.rgb); ah.a = ah.a >= 0.0 && ah.a <= 1.0 ? ah.a : 1.0;   // [nan] (NaN fails both tests)
      float aom = mix(1.0, ah.a, uTaa.z * (1.0 - 0.45 * smoothstep(0.35, 1.6, dot(c0, vec3(0.2126, 0.7152, 0.0722)) * uTaa.w)));
    #else
      vec4 ah = vec4(0.0, 0.0, 0.0, 1.0); float aom = 1.0;
    #endif
    #ifdef USE_VOL
      vec4 vol = volAt(vUv, even); ah.rgb += san(vol.rgb); aom *= vol.a >= 0.0 && vol.a <= 1.0 ? vol.a : 1.0;   // [vol2]
    #endif
    #define CUR(o) tm(san(texture2D(tCur, vUv + (o) * uTexel).rgb) * aom + ah.rgb)
    vec3 c = tm(c0 * aom + ah.rgb);
    if (uTaa.x > 0.0) { gl_FragColor = vec4(san(itm(mix(tm(san(texture2D(tHist, vUv).rgb)), c, uTaa.x))), 1.0); return; }
    // neighbourhood statistics of the current frame
    vec3 y0 = toY(c), m1 = y0, m2 = y0 * y0, y;
    y = toY(CUR(vec2(-1.0, 0.0))); m1 += y; m2 += y * y;  y = toY(CUR(vec2(1.0, 0.0))); m1 += y; m2 += y * y;
    y = toY(CUR(vec2(0.0, -1.0))); m1 += y; m2 += y * y;  y = toY(CUR(vec2(0.0, 1.0))); m1 += y; m2 += y * y;
    y = toY(CUR(vec2(-1.0, -1.0))); m1 += y; m2 += y * y; y = toY(CUR(vec2(1.0, -1.0))); m1 += y; m2 += y * y;
    y = toY(CUR(vec2(-1.0, 1.0))); m1 += y; m2 += y * y;  y = toY(CUR(vec2(1.0, 1.0))); m1 += y; m2 += y * y;
    if (bad0) { y0 = (m1 - y0) / 8.0; m1 = m1 - toY(c) + y0; m2 = m2 - toY(c) * toY(c) + y0 * y0; c = fromY(y0); }   // [nan] a bad pixel takes its neighbours' mean
    m1 /= 9.0; vec3 sig = sqrt(max(m2 / 9.0 - m1 * m1, vec3(0.0)));
    // the nearest depth around the pixel decides the motion: silhouettes follow the object in front
    vec2 uvd = vUv; float d = rawD(vUv), dd;
    dd = rawD(vUv + vec2(-uTexel.x, -uTexel.y)); if (dd < d) { d = dd; uvd = vUv + vec2(-uTexel.x, -uTexel.y); }
    dd = rawD(vUv + vec2(uTexel.x, -uTexel.y));  if (dd < d) { d = dd; uvd = vUv + vec2(uTexel.x, -uTexel.y); }
    dd = rawD(vUv + vec2(-uTexel.x, uTexel.y));  if (dd < d) { d = dd; uvd = vUv + vec2(-uTexel.x, uTexel.y); }
    dd = rawD(vUv + vec2(uTexel.x, uTexel.y));   if (dd < d) { d = dd; uvd = vUv + uTexel; }
    vec3 wp = (uCamWorld * vec4(vPos(uvd + uJitter, linD(d)), 1.0)).xyz;
    bool car = carAt(uvd, wp) > 0.5;
    vec4 pc = uPrevVP * (car ? uCarToPrev * vec4(wp, 1.0) : vec4(wp, 1.0));     // the car is reprojected by its own rigid motion
    vec2 mv = (uvd + uJitter) - (pc.xy / pc.w * 0.5 + 0.5), huv = vUv - mv;
    if (!(pc.w > 1.0e-6) || !(huv.x >= 0.0 && huv.y >= 0.0 && huv.x <= 1.0 && huv.y <= 1.0)) { gl_FragColor = vec4(san(itm(c)), 1.0); return; }   // [nan] NaN motion fails these too
    vec3 h = toY(tm(history(huv)));
    // variance clip: history that left the local colour distribution is pulled back (disocclusion, lighting change, smoke)
    // [aa] a wider box where the image is still (sub-pixel crawl, thin highlights and foliage edges settle instead of
    // flickering between two clip results), the tight one where it moves (no ghost trails)
    float still = 1.0 - clamp(length(mv / uTexel) / 6.0, 0.0, 1.0);
    vec3 ext = sig * (1.2 + 0.45 * still) + 1.0e-4, dv = (h - m1) / ext; float ma = max(abs(dv.x), max(abs(dv.y), abs(dv.z)));
    if (ma > 1.0) h = m1 + (h - m1) / ma;
    float w = uTaa.y * (1.0 + 0.45 * clamp(length(mv / uTexel) / 24.0, 0.0, 1.0)) + 0.08 * clamp(ma - 1.0, 0.0, 1.0);   // [aa] keep more history in motion: less shimmer at speed
    gl_FragColor = vec4(san(itm(max(fromY(mix(h, y0, min(w, 0.5))), vec3(0.0)))), 1.0);   // [nan] nothing bad is ever written back
  }
`;

// ---- lens: depth of field (menus / photo mode) or motion blur (driving)
const DOF_FS = /* glsl */`
  varying vec2 vUv; ${DEPTH_GLSL}
  uniform sampler2D tSrc; uniform vec4 uDof; uniform float uAspect, uPxH, uDofN;     // focus m, CoC scale, max CoC (uv height), pattern seed; taps used (<= DOF_N)
  uniform vec2 uDofBand;                                       // [garage] 1/near, 1/far of the in-focus depth band (both 1/focus: a plane)
  float cocOf(float z){ float iz = 1.0 / z; return min(max(max(iz - uDofBand.x, uDofBand.y - iz), 0.0) * uDof.y, uDof.z); }
  void main(){
    float z0 = linD(rawD(vUv)), c0 = cocOf(z0);
    vec3 s0 = texture2D(tSrc, vUv).rgb, acc = s0; float ws = 1.0;
    if (c0 * uPxH > 0.7) {
      float rot = fract(bayer4(gl_FragCoord.xy) + uDof.w) * 6.2831853;
      for (int i = 0; i < DOF_N; i++) {
        if (float(i) >= uDofN) break;
        float fi = float(i) + 0.5, r = sqrt(fi / uDofN), a = fi * 2.3999632 + rot;
        vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * r * c0;
        float zt = linD(rawD(uv)), ct = cocOf(zt);
        // something nearer and sharper than this pixel (the car in front of a blurred hillside) must not smear into it
        float w = zt > z0 - 0.08 ? 1.0 : smoothstep(r * c0 * 0.55, r * c0, ct);
        vec3 s = texture2D(tSrc, uv).rgb;
        w *= 1.0 + 0.5 * min(dot(s, vec3(0.2126, 0.7152, 0.0722)), 6.0);        // highlights open into discs
        acc += s * w; ws += w;
      }
    }
    gl_FragColor = vec4(acc / ws, 1.0);
  }
`;
// ---- [mblur] motion blur: a reconstruction filter (McGuire et al. 2012, "A Reconstruction Filter for Plausible Motion Blur",
// with the sampling of Jimenez 2014 / Guertin et al. 2014). The old blur smeared each pixel along its own velocity only,
// scaled up to ~6x the real motion (speed gain x near boost x frame-edge weight), with as few as one tap every 20 px and a
// car mask built from the vertex-clustered shadow caster (centimetres off the drawn body): the car's own edges and wheels
// were treated as road and dragged into long, stepped "strands". Now:
//   velocity  full res: the motion during the exposure (look.mbShutter seconds, a real shutter: [cam] 1/100 s), per pixel from
//             depth; the car (its exact silhouette) by its own rigid motion, so it is as sharp as it really is relative to
//             the chase camera
//   tiles     the longest motion in each K x K tile (K = the max blur radius), then over its 3 x 3 neighbours
//   gather    [cam] two layers: the pixel's own streak (a box exposure, anisotropically filtered taps that join end to end),
//             then nearer, faster surfaces whose streaks reach over it (depth-aware, never over the car); see RECON_FS
//   wheels    rims and tyres blurred along their real arc (rotated about the axle in 3D and re-projected), not along a line

// half the exposure's screen motion (px, centre to the streak's end, clamped to the max radius), linear depth (m),
// class: 0 world, 1 car body, 2..5 wheel 0..3
const VEL_FS = /* glsl */`
  varying vec2 vUv; ${DEPTH_GLSL} ${CAR_PARS}
  uniform mat4 uPrevVPw;                                        // previous view-projection for the world (look.mbRot < 1: the camera's turning part-stabilised)
  uniform vec4 uWh[4], uWa[4];                                  // wheel centre + radius, axle (+ exposure angle)
  uniform vec4 uMbV;                                            // exposure / frame time, max radius px, size px
  uniform vec4 uShk;                                            // crash shake: shift (uv), roll (rad)
  void main(){
    float d = rawD(vUv), z = linD(d); vec2 uvu = vUv + uJitter;
    vec3 wp = (uCamWorld * vec4(vPos(uvu, z), 1.0)).xyz;
    float cls = 0.0; vec4 pc;
    if (d < 0.999999 && carAt(vUv, wp) > 0.5) {
      cls = 1.0;
      vec4 mk = texture2D(tCarMask, vUv); bool spins = uMaskOn < 0.5 || (mk.g > 0.5 && mk.b < 0.5);   // [cam] a caliper or knuckle inside the wheel stays with the body
      for (int k = 0; k < 4; k++) {
        if (!spins || uWh[k].w <= 0.0) continue;
        float hw = length(uWa[k].xyz); vec3 a = uWa[k].xyz / hw, dd = wp - uWh[k].xyz; float al = dot(dd, a);
        if (abs(al) < hw + 0.15 && length(dd - a * al) < uWh[k].w) { cls = 2.0 + float(k); break; }   // (the mask says it spins: a little slack across the width)
      }
      // (a "still" surface lying on the wheel's outer face itself is the rim seen at a silhouette the mask missed: it turns)
      for (int k = 0; k < 4; k++) {
        if (spins || cls > 1.5 || uWh[k].w <= 0.0) continue;
        float hw = length(uWa[k].xyz); vec3 a = uWa[k].xyz / hw, dd = wp - uWh[k].xyz; float al = dot(dd, a), so = sign(dot(uCamWorld[3].xyz - uWh[k].xyz, a));
        if (abs(al) < hw && length(dd - a * al) < uWh[k].w * 0.98 && al * so > hw - 0.03) cls = 2.0 + float(k);
      }
      pc = uPrevVP * (uCarToPrev * vec4(wp, 1.0));                // the car (and its wheels' hubs) by its own rigid motion
    } else pc = uPrevVPw * vec4(wp, 1.0);
    // [cam] 6..9: anything still that is seen through wheel k's face (its view ray crosses the wheel's outer plane inside the
    // rim before reaching it): the caliper, disc, hub, the barrel, the ground through the openings. The turning wheel sweeps
    // over it, so it goes with the wheel (veiled by the spin) instead of keeping its own sharp or streaking pieces.
    if (cls < 1.5 && d < 0.999999 && !(cls > 0.5 && uMaskOn > 0.5 && texture2D(tCarMask, vUv).g > 0.5 && texture2D(tCarMask, vUv).b < 0.5)) {
      vec3 co = uCamWorld[3].xyz;
      for (int k = 0; k < 4; k++) {
        if (uWh[k].w <= 0.0) continue;
        float hw = length(uWa[k].xyz); vec3 a = uWa[k].xyz / hw; float den = dot(wp - co, a); if (abs(den) < 1.0e-4) continue;
        vec3 face = uWh[k].xyz + a * hw * sign(dot(co - uWh[k].xyz, a));   // the wheel's face toward the camera
        float t = dot(face - co, a) / den; vec3 hp = co + (wp - co) * t;
        if (t > 0.0 && t < 1.0 && length(hp - face) < uWh[k].w * 0.97) { cls = 6.0 + float(k); break; }
      }
    }
    vec2 v = pc.w > 1.0e-6 ? uvu - (pc.xy / pc.w * 0.5 + 0.5) : vec2(0.0);
    v += uShk.xy + uShk.z * vec2(-(vUv.y - 0.5), vUv.x - 0.5);
    v *= uMbV.zw * (0.5 * uMbV.x);
    float l = length(v); if (!(l < 1.0e5)) { v = vec2(0.0); l = 0.0; }   // [nan]
    if (l > uMbV.y) v *= uMbV.y / l;
    gl_FragColor = vec4(v, z, cls);
  }
`;
// the longest motion in each tile: K texels along x (pass 1, TILE_X), then along y (pass 2)
const TILE_FS = /* glsl */`
  uniform sampler2D tSrc; uniform vec3 uTile;                   // K, source size along the pass
  void main(){
    ivec2 o = ivec2(gl_FragCoord.xy); int K = int(uTile.x), n = int(uTile.y);
    vec2 best = vec2(0.0); float bl = -1.0, mn = 1.0e9;
    for (int i = 0; i < 128; i++) {
      if (i >= K) break;
      #ifdef TILE_X
        ivec2 p = ivec2(o.x * K + i, o.y); if (p.x >= n) break;
      #else
        ivec2 p = ivec2(o.x, o.y * K + i); if (p.y >= n) break;
      #endif
      vec4 t = texelFetch(tSrc, p, 0); float l = dot(t.xy, t.xy); if (l > bl) { bl = l; best = t.xy; }
      #ifdef TILE_X
        mn = min(mn, l);
      #else
        mn = min(mn, t.z);
      #endif
    }
    gl_FragColor = vec4(best, mn, 1.0);                         // longest motion, shortest (squared length)
  }
`;
const NEIGH_FS = /* glsl */`
  uniform sampler2D tSrc;
  void main(){
    ivec2 o = ivec2(gl_FragCoord.xy), n = textureSize(tSrc, 0) - 1; vec2 best = vec2(0.0); float bl = -1.0, mn = 1.0e9;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec4 t = texelFetch(tSrc, clamp(o + ivec2(x, y), ivec2(0), n), 0); vec2 v = t.xy; mn = min(mn, t.z);
      // a diagonal tile only counts when its motion points toward this one (its streak can reach it)
      if (x != 0 && y != 0 && dot(v, -vec2(float(x), float(y))) < 0.7071 * length(v) * 1.4142) continue;
      float l = dot(v, v); if (l > bl) { bl = l; best = v; }
    }
    gl_FragColor = vec4(best, sqrt(mn), 1.0);                   // longest motion around, shortest motion anywhere in the 3 x 3 tiles
  }
`;
const RECON_FS = /* glsl */`
  varying vec2 vUv; ${DEPTH_GLSL} ${SAN_GLSL}
  uniform sampler2D tSrc, tVel, tNeigh; uniform vec2 uPx;        // 1 / size
  uniform sampler2D tCarMask; uniform float uMaskOn;            // [cam] the car mask (r car, g spinning, b still): soft wheel weights
  uniform vec4 uRc;                                             // taps per side at most, frame seed, tile-lookup jitter (px), px per tap
  uniform mat4 uVP, uCamWorld; uniform vec2 uJitter;            // this frame's (unjittered) view-projection, camera to world
  uniform vec4 uWh[4], uWa[4];
  // [cam] one tap = the color averaged over foot px of the streak around uv: anisotropic filtering of tSrc (photoreal
  // anisoSrc: up to 16 probes along the motion, 1 px across it), so taps several px apart still join into one continuous
  // exposure instead of a string of separate copies (the "stringy" look). Without the extension it is a plain bilinear tap.
  // (MB_PERP 2: the probes 2 px apart along the streak, half the cost; MAX_LEVEL 0 keeps them on the full-res image, and a
  // bilinear probe spans 2 px, so they still join)
  vec3 tap(vec2 uv, vec2 d, float foot){ return textureGrad(tSrc, uv, d * max(foot, 1.0) * uPx, vec2(-d.y, d.x) * (MB_PERP * uPx)).rgb; }
  void main(){
    vec3 c0 = texture2D(tSrc, vUv).rgb; vec4 g0 = texture2D(tVel, vUv);
    float rnd = fract(ign(gl_FragCoord.xy) + uRc.y);
    #if WHEEL_N > 0
    // [cam] a wheel: the point under this pixel turned through the arc it sweeps during the exposure (angular velocity x shutter,
    // uWa.w), back-projected. Samples every ~2.5 px of arc, jittered per pixel and frame, each integrating its stretch of the
    // arc's image (tap()): spokes, the gaps between them, tread and sidewall lettering all smear into one smooth disc, crisp at
    // walking pace. What each sample shows is weighed softly from the car mask (filtered: no hard class edges, no stair steps):
    //   spinning model  this wheel's turning surface there counts in full; anything seen through the wheel's face (caliper,
    //                   disc, barrel, the ground through a gap) counts by its own color; the fender or the body does not
    //   still model     a caliper or hub keeps its own image, veiled by the spinning surfaces that pass in front of it
    // and the pixel takes the two by how much of it is a spinning surface (also from the filtered mask).
    if (g0.a > 1.5) {
      bool still = g0.a > 5.5; int k = int(still ? g0.a - 5.5 : g0.a - 1.5); float wc = 2.0 + float(k); vec4 wh = uWh[k], wa = uWa[k];
      if (abs(wa.w) > 0.02) {
        vec3 wp = (uCamWorld * vec4(vPos(vUv + uJitter, g0.z), 1.0)).xyz, a = normalize(wa.xyz), dd = wp - wh.xyz; float al = dot(dd, a);
        vec3 rd = dd - a * al, ctr = wh.xyz + a * al, rx = cross(a, rd);
        vec4 e0 = uVP * vec4(ctr + rd * cos(0.5 * wa.w) - rx * sin(0.5 * wa.w), 1.0), e1 = uVP * vec4(ctr + rd * cos(0.5 * wa.w) + rx * sin(0.5 * wa.w), 1.0);
        float arcPx = e0.w > 0.0 && e1.w > 0.0 ? length((e1.xy / e1.w - e0.xy / e0.w) * 0.5 / uPx) * (abs(wa.w) * 0.5 / max(sin(abs(wa.w) * 0.5), 1.0e-3)) : 0.0;
        if (arcPx > 0.75) {
          vec4 mk0 = texture2D(tCarMask, vUv); float sw0 = uMaskOn > 0.5 ? clamp(mk0.g - mk0.b, 0.0, 1.0) : (still ? 0.0 : 1.0);
          float n = clamp(ceil(arcPx / 2.5), 3.0, float(WHEEL_N)), dph = wa.w / n, jit = fract(rnd + 0.5 * ign(gl_FragCoord.yx));
          // per sample: the wheel's turning surface there (its color S, its share cov of the exposure), what lies behind the
          // wheel's face (B, nearest samples weigh most: the best guess of what this pixel shows between spokes), and for a
          // still pixel only the turning surface that passes in front of it (SF, covF)
          vec3 S = vec3(0.0), SF = vec3(0.0); vec4 B = vec4(0.0); float cov = 0.0, covF = 0.0, nS = 0.0;
          for (int i = 0; i < WHEEL_N; i++) {
            if (float(i) >= n) break;
            float ph = (float(i) + jit) * dph - 0.5 * wa.w;
            vec4 p0 = uVP * vec4(ctr + rd * cos(ph - 0.5 * dph) + rx * sin(ph - 0.5 * dph), 1.0), p1 = uVP * vec4(ctr + rd * cos(ph + 0.5 * dph) + rx * sin(ph + 0.5 * dph), 1.0);
            vec4 cp = uVP * vec4(ctr + rd * cos(ph) + rx * sin(ph), 1.0); if (cp.w <= 0.0 || p0.w <= 0.0 || p1.w <= 0.0) continue;
            vec2 uv = cp.xy / cp.w * 0.5 + 0.5, sd = (p1.xy / p1.w - p0.xy / p0.w) * 0.5 / uPx; float fl = length(sd);
            vec4 sv = texture2D(tVel, uv), m = texture2D(tCarMask, uv);
            float sw = (uMaskOn > 0.5 ? clamp(m.g - m.b, 0.0, 1.0) : 1.0) * step(abs(sv.a - wc), 0.5);   // this wheel turning there
            // seen through the face, and only from just around this pixel on screen: it stands in for what is behind this very
            // pixel between the spokes. (Taken from anywhere along the arc it carried the caliper round the wheel: the S13's red
            // caliper, still on its knuckle, smeared into an arc behind the blurred spokes.)
            vec2 dpx = (uv - vUv) / uPx; float bh = (1.0 - sw) * step(5.5, sv.a) * exp(-dot(dpx, dpx) / 36.0);
            vec3 col = fl > 0.5 ? tap(uv, sd / fl, fl) : texture2D(tSrc, uv).rgb;
            S += col * sw; cov += sw; B += vec4(col, 1.0) * bh; nS += 1.0;
            float f = sw * smoothstep(g0.z - 0.001, g0.z - 0.006, sv.z); SF += col * f; covF += f;
          }
          nS = max(nS, 1.0); vec3 Sa = cov > 1.0e-3 ? S / cov : c0, Ba = B.w > 1.0e-4 ? mix(Sa, B.rgb / B.w, clamp(B.w / 0.4, 0.0, 1.0)) : Sa;   // (nothing seen through the face nearby: the turning surface's own average)
          vec3 spinC = mix(Ba, Sa, clamp(cov / nS, 0.0, 1.0)), stillC = mix(c0, covF > 1.0e-3 ? SF / covF : c0, clamp(covF / nS, 0.0, 1.0));
          gl_FragColor = vec4(san(mix(stillC, spinC, sw0)), 1.0); return;
        }
        gl_FragColor = vec4(c0, 1.0); return;
      }
    }
    #endif
    vec3 nb = texture2D(tNeigh, vUv + (vec2(rnd, fract(rnd * 7.31)) - 0.5) * uRc.z * uPx).xyz; vec2 vn = nb.xy; float ln = length(vn);   // jittered: no tile-shaped seams
    if (ln < 0.5) { gl_FragColor = vec4(c0, 1.0); return; }
    vec2 vc = g0.xy; float lc = length(vc);
    // [cam] Two layers, the same in every part of the frame (no seam where one path hands over to another):
    //  1. the pixel's own streak: a box exposure along its own motion over [-lc, lc]. Each tap integrates its stretch of the
    //     streak (tap()), so n taps cover it end to end: smooth, no dots, no noise. A nearer surface that does not move with it
    //     (the car, a post) or the frame's edge is skipped for the mirror tap, so a streak runs up to a silhouette and nothing of
    //     the car is pulled into it.
    //  2. nearer, faster surfaces whose streaks reach over this pixel (a post or the near road passing in front): their color,
    //     laid over layer 1 by the share of the exposure they cover. Never over the car: the world behind or under it is hidden
    //     there for the whole exposure (the old gather smeared the near road up over the sills and tires).
    // The old gather had two paths: tiles whose motion was all alike were streaked along the tiles' LONGEST motion (not their
    // own), every other pixel spread its taps over that longest motion and kept only about lc / ln of its own blur. Which path a
    // pixel took depended on its 3 x 3 tiles, so the blur came and went in tile-shaped patches; worst next to anything much
    // faster, which with the camera low is the near road at the bottom of the frame: curbs, walls, verges and hills beside it
    // came out nearly sharp against a smeared road ("the blur drops out where the camera goes low").
    float zc = g0.z, sz = 1.0 / (0.05 + 0.02 * zc);
    bool mixed = nb.z < 0.5 * ln;                                   // silhouettes and steep changes of motion around
    vec3 B = c0;
    if (lc >= 0.5) {
      float n = clamp(ceil(lc / uRc.w), 1.0, uRc.x), f = lc / n, fp = mixed ? 0.6 * f : f; vec2 d = vc / lc; vec3 a = vec3(0.0); float aw = 0.0;
      for (int i = 0; i < MB_P; i++) {
        if (float(i) >= n) break;
        float off = (float(i) + 0.5) * f; vec2 o = d * off * uPx, uv1 = vUv + o, uv2 = vUv - o;
        float h1 = 0.0, h2 = 0.0;
        if (mixed) {
          vec4 s1 = texture2D(tVel, uv1), s2 = texture2D(tVel, uv2);
          h1 = clamp(-0.5 - sz * (s1.z - zc), 0.0, 1.0) * (1.0 - clamp(length(s1.xy) - max(off - 1.0, 0.0), 0.0, 1.0));
          h2 = clamp(-0.5 - sz * (s2.z - zc), 0.0, 1.0) * (1.0 - clamp(length(s2.xy) - max(off - 1.0, 0.0), 0.0, 1.0));
          h1 = step(0.5, h1); h2 = step(0.5, h2);
        }
        if (any(greaterThan(abs(uv1 - 0.5), vec2(0.5)))) h1 = 1.0;
        if (any(greaterThan(abs(uv2 - 0.5), vec2(0.5)))) h2 = 1.0;
        if (h1 * h2 > 0.5) continue;
        vec3 c1 = h1 > 0.5 ? vec3(0.0) : tap(uv1, d, fp), c2 = h2 > 0.5 ? vec3(0.0) : tap(uv2, d, fp);
        a += (h1 > 0.5 ? c2 : c1) + (h2 > 0.5 ? c1 : c2); aw += 2.0;
      }
      B = aw > 0.5 ? a / aw : c0;
    }
    float onCar = step(0.5, g0.a);
    // (nothing nearer can streak over the car, and nothing around moves much faster than a pixel near the fastest)
    if (!mixed || onCar > 0.5 || lc > 0.9 * ln) { gl_FragColor = vec4(san(B), 1.0); return; }
    float np = clamp(ceil(ln / uRc.w), 2.0, uRc.x), f = ln / np; vec2 dn = vn / ln;
    vec3 F = vec3(0.0); float fa = 0.0;
    for (int i = 0; i < MB_P; i++) {
      if (float(i) >= np) break;
      float off = (float(i) + rnd) * f; vec2 o = dn * off * uPx, uv1 = vUv + o, uv2 = vUv - o;
      vec4 s1 = texture2D(tVel, uv1), s2 = texture2D(tVel, uv2);
      // nearer than this pixel by more than the depth tolerance, and its own streak reaches back here
      float w1 = clamp(-0.5 - sz * (s1.z - zc), 0.0, 1.0) * clamp(length(s1.xy) - max(off - 1.0, 0.0), 0.0, 1.0);
      float w2 = clamp(-0.5 - sz * (s2.z - zc), 0.0, 1.0) * clamp(length(s2.xy) - max(off - 1.0, 0.0), 0.0, 1.0);
      if (any(greaterThan(abs(uv1 - 0.5), vec2(0.5)))) w1 = 0.0;
      if (any(greaterThan(abs(uv2 - 0.5), vec2(0.5)))) w2 = 0.0;
      if (w1 > 0.0) F += tap(uv1, dn, 0.5 * f) * w1;
      if (w2 > 0.0) F += tap(uv2, dn, 0.5 * f) * w2;
      fa += w1 + w2;
    }
    vec3 o = fa > 1.0e-3 ? mix(B, F / fa, min(1.0, fa / (2.0 * np))) : B;
    gl_FragColor = vec4(san(o), 1.0);
  }
`;

// ---- composite: exposure, bloom, lens flare, vignette, tone map, grade, sRGB (AO / haze here only when TAA is off)
const COMPOSITE_FS = /* glsl */`
  #include <tonemapping_pars_fragment>
  varying vec2 vUv; varying float vExp; varying vec4 vAE;
  uniform sampler2D tScene, tAH, tBloom;
  #define LUT_N 48.0
  #ifdef GRADE_LUT
  uniform highp sampler3D tGrade;
  #endif
  uniform float uSlice;
  uniform sampler2D tFx;                                      // [fx] soft particles (src/drift/fx/stage.js), premultiplied, laid over the lit scene
  uniform float uTime, uVignette, uAberration, uGrain, uFlash, uDamage, uRadial, uFade, uAspect;
  uniform vec3 uFlashColor;
  uniform float uBloomStr, uAoStr, uContrast, uSaturation, uLift; uniform int uTone;
  uniform vec4 uBloomPre;                                     // [pr2] the bloom prefilter's threshold, knee, clamp: what a pixel gives away to its glow
  uniform vec3 uShadowTint, uHighTint, uWhite; uniform float uTintFlat;   // [shade] uTintFlat: 1 = the shadow tint added flat (a lift: the night maps' blue air)
  uniform vec2 uSunPos; uniform float uSunVis; uniform vec3 uRayColor; uniform vec4 uFlare;   // flare: sun strength, streak, ghosts, lamp strength
  uniform vec4 uLampF[2]; uniform vec3 uLampFC[2];             // lamp uv (xy), on (w); colour
  uniform int uDebug;                                         // dev: 1 AO, 2 haze, 3 bloom, 4 exposure meter
  uniform vec4 uLook;                                         // [cine] AgX look power, look saturation, vibrance, shadow toe
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  ${SAN_GLSL}
  vec3 sceneAt(vec2 uv){
    vec3 c = san(texture2D(tScene, uv).rgb);                  // [nan] the first post pass without TAA (low tier)
    #ifdef USE_AH
      vec4 ah = texture2D(tAH, uv);
      // occlusion mostly removes ambient: keep it gentle on directly lit, bright pixels
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)) * vExp;
      c = c * mix(1.0, ah.a, uAoStr * (1.0 - 0.45 * smoothstep(0.35, 1.6, l))) + ah.rgb;
    #endif
    vec4 fxc = texture2D(tFx, uv); c = c * (1.0 - fxc.a) + fxc.rgb;   // [fx] after AO / haze: neither belongs on smoke
    return c;
  }
  // lateral colour: red / blue shifted along the radius (scene buffer only, the low-frequency AO / haze stay put)
  vec3 fringe(vec3 col, vec2 uv, vec2 off){
    // additive, not a ratio: over a saturated lamp (blue ~ 0) a ratio blew up and turned thin smoke green
    vec3 c0 = texture2D(tScene, uv).rgb; float keep = 1.0 - texture2D(tFx, uv).a;   // [fx] the shift belongs to the scene, not to the particle layer over it
    col.r += (texture2D(tScene, uv + off).r - c0.r) * keep;
    col.b += (texture2D(tScene, uv - off).b - c0.b) * keep;
    return max(col, vec3(0.0));
  }
  // Lens glare: light scattered and reflected inside the lens. Veil and core glow around the source, a faint horizontal
  // streak, and three weak ghosts mirrored through the frame centre. Visibility comes from the depth buffer (vAE.gba).
  vec3 flare(vec2 uv){
    vec3 f = vec3(0.0);
    float sv = uSunVis * vAE.g * uFlare.x;
    if (sv > 0.002) {
      vec2 d = (uv - uSunPos) * vec2(uAspect, 1.0); float r2 = dot(d, d);
      f += uRayColor * sv * (0.05 / (1.0 + r2 * 40.0) + 0.45 * exp(-r2 * 700.0));
      f += uRayColor * vec3(0.7, 0.85, 1.15) * sv * uFlare.y * 0.22 * exp(-abs(d.y) * 110.0) / (1.0 + d.x * d.x * 24.0);
      vec2 ax = vec2(0.5) - uSunPos;
      for (int i = 0; i < 3; i++) {
        float k = i == 0 ? 0.45 : i == 1 ? 1.25 : 1.85, rad = i == 0 ? 0.03 : i == 1 ? 0.075 : 0.045;
        vec3 tint = i == 0 ? vec3(0.5, 1.0, 0.6) : i == 1 ? vec3(1.0, 0.7, 0.4) : vec3(0.5, 0.6, 1.0);
        float gd = length((uv - (vec2(0.5) + ax * k)) * vec2(uAspect, 1.0));
        f += uRayColor * tint * sv * uFlare.z * 0.02 * smoothstep(rad, rad * 0.75, gd) * (0.6 + 0.4 * smoothstep(0.0, rad, gd));
      }
    }
    for (int i = 0; i < 2; i++) {
      float lv = uLampF[i].w * (i == 0 ? vAE.b : vAE.a) * uFlare.w;
      if (lv > 0.002) {
        vec2 d = (uv - uLampF[i].xy) * vec2(uAspect, 1.0);
        f += uLampFC[i] * lv * (0.3 * exp(-dot(d, d) * 2600.0) + 0.1 * exp(-abs(d.y) * 260.0) / (1.0 + d.x * d.x * 90.0));
      }
    }
    return f;
  }
  // [cine] AgX with a look (Wrensch's minimal AgX, linear sRGB in / out): the base curve is flat and grey on its own; the look's
  // power deepens the midtones and its saturation brings back the colour the base curve drains (uLook.x power, uLook.y saturation)
  vec3 agxCurve(vec3 x){ vec3 x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
  vec3 agxCine(vec3 v){
    const mat3 M = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
    const mat3 MI = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
    v = clamp(log2(max(M * v, vec3(1e-10))), -12.47393, 4.026069);
    v = clamp(agxCurve((v + 12.47393) / 16.500999), 0.0, 1.0);
    // [shade] the look's power deepens the midtones but fades out toward black (from full at ~0.025 of scene white, 2.8 stops
    // under mid grey, to none at black): as a plain power it stretched every stop under mid grey by the same factor, and with the grade's contrast
    // and toe below the last 3-4 stops of shade (asphalt, foliage, rock out of the sun at a physical 3-5 : 1 key : fill) fell
    // to codes 0-3. Mid grey and everything above it are unchanged.
    v = pow(v, 1.0 + (uLook.x - 1.0) * smoothstep(0.0, 0.2, v)); float lp = dot(v, vec3(0.2126, 0.7152, 0.0722));
    v = max(lp + uLook.y * (v - lp), vec3(0.0));
    return pow(max(MI * v, vec3(0.0)), vec3(2.2));
  }
  // Hable / Uncharted 2 curve (kept as a reference operator)
  vec3 hable(vec3 x){ const float A = 0.22, B = 0.30, C = 0.10, D = 0.20, E = 0.01, F = 0.30; return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F; }
  // [gradelut] the table's axes: log2 of the exposed scene light, finer toward black
  const float LUT_K = 0.004, LUT_MAX = 64.0;
  vec3 lutUv(vec3 c){ return (log2(min(c, vec3(LUT_MAX)) + LUT_K) - log2(LUT_K)) / (log2(LUT_MAX + LUT_K) - log2(LUT_K)) * (LUT_N - 1.0) / LUT_N + 0.5 / LUT_N; }
  vec3 lutColor(vec3 t){ return max(exp2(t * (log2(LUT_MAX + LUT_K) - log2(LUT_K)) + log2(LUT_K)) - LUT_K, vec3(0.0)); }
  vec3 encode(vec3 col){ col = clamp(col, 0.0, 1.0); return mix(pow(col, vec3(0.41666)) * 1.055 - 0.055, col * 12.92, vec3(lessThanEqual(col, vec3(0.0031308)))); }
  vec3 overlay(vec3 col, float r){
    col = mix(col, vec3(1.0, 0.12, 0.08), uDamage * smoothstep(0.35, 0.95, r) * 0.75);
    col = mix(col, uFlashColor * 1.4, uFlash);
    col *= 1.0 - uFade;
    return col; }
  vec3 grade(vec3 col){
    if (uTone == 0) col = ACESFilmicToneMapping(col);
    else if (uTone == 1) col = AgXToneMapping(col);
    else if (uTone == 2) col = NeutralToneMapping(col);
    else if (uTone == 4) col = agxCine(col);
    else col = clamp(hable(col * 2.2) / hable(vec3(11.2)), 0.0, 1.0);
    // restrained grade, display-referred
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, uSaturation);
    // [cine] vibrance: dull colours gain, already saturated ones (tail lights, neon, autumn leaves) stay put
    { float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b)); col = max(mix(vec3(l), col, 1.0 + uLook.z * (1.0 - (mx - mn) / max(mx, 1e-4))), vec3(0.0)); }
    // [cine] soft toe: the deepest shadows sink a little (rich, not milky); uLift below keeps them off pure black
    col = col * col / (col + uLook.w) * (1.0 + uLook.w);
    // [shade] the contrast pivots on mid grey as before above it, and eases off through the shade (none at black, full from
    // 0.06 display-linear up): the pivoted power pushed the darks down by another 25-40 % on top of the look's power, so a
    // shaded surface lost its texture instead of reading as a darker version of itself
    { vec3 cp = max(col, vec3(0.0)); col = 0.18 * pow(cp / 0.18, 1.0 + (uContrast - 1.0) * smoothstep(0.0, 0.06, cp)); }
    // [shade] the cool shadow grade tints the shade in proportion to its light (full from display-linear 0.04 up), not as a
    // lift: added flat it turned the darkest shade navy (Sakura's shaded asphalt was rgb 2 / 9 / 44: red emptied by the
    // tint's -0.008, blue lifted by its +0.012), and its subtractive part takes at most a quarter of a channel. The night
    // maps keep it flat (env.shadowTintFlat): there the lift is the blue night air over the blacks
    col = max(col + uShadowTint * ((1.0 - smoothstep(0.0, 0.35, l)) * clamp(max(l * 25.0, uTintFlat), 0.0, 1.0)), col * 0.75) + uHighTint * smoothstep(0.4, 1.0, l);
    col = col * (1.0 - uLift) + uLift;
    col = pow(max(col, vec3(0.0)), vec3(0.95));   // [dark2] every map: the darks opened up a touch (0.05 -> 0.058, mid grey +3%, white stays white)
    return col; }
  #ifdef GRADE_BAKE
  void main(){ gl_FragColor = vec4(encode(grade(lutColor(vec3((gl_FragCoord.xy - 0.5) / (LUT_N - 1.0), uSlice)))), 1.0); }
  #else
  void main(){
    vec2 uv = vUv, c = uv - 0.5;
    float r = length(c * vec2(uAspect, 1.0));
    // (uRadial, the old 8-tap zoom blur, is accepted but ignored here: it stepped visibly; speed now blurs per pixel in the motion pass)
    vec3 col = sceneAt(uv);
    if (uAberration > 0.0005) col = fringe(col, uv, c * uAberration * r);
    col = min(max(col, vec3(0.0)), vec3(6.0e4));
    if (uDebug == 1) col = vec3(texture2D(tAH, uv).a) / vExp * 0.8;
    if (uDebug == 2) col = texture2D(tAH, uv).rgb;
    col *= vExp * uWhite;
    #ifdef USE_BLOOM
      // [pr2] energy-conserving: each pixel loses the share of its light that the glow spreads around (the prefilter's own
      // response to it), so a highlight's glow is its light redistributed, not light added on top
      if (uDebug == 3) col = texture2D(tBloom, uv).rgb;
      else if (uDebug == 0) { vec3 c = col; float br = max(c.r, max(c.g, c.b)); c *= min(1.0, uBloomPre.z / max(br, 1e-4)); br = min(br, uBloomPre.z);
        float soft = clamp(br - uBloomPre.x + uBloomPre.y, 0.0, 2.0 * uBloomPre.y); soft = soft * soft / (4.0 * uBloomPre.y + 1e-4);
        col = max(col - c * max(soft, br - uBloomPre.x) / max(br, 1e-4) * uBloomStr, vec3(0.0)) + texture2D(tBloom, uv).rgb * uBloomStr; }
    #endif
    if (uDebug == 0) col += flare(uv);
    // natural lens falloff (in scene light, before the film curve)
    float vg = r * uVignette; col *= 1.0 / (1.0 + 0.55 * vg * vg * vg * vg + 0.22 * vg * vg);
    // [gradelut] tone curve + grade depend on the color alone: read from a baked 3D table where there is one (one filtered read
    // instead of ~15 pow / log per pixel); the screen overlays (damage, flash, fade) are mixed in display-linear light as before
    #ifdef GRADE_LUT
      col = texture(tGrade, lutUv(col)).rgb;
      if (uDamage > 0.0 || uFlash > 0.0 || uFade > 0.0) {
        col = mix(pow((col + 0.055) / 1.055, vec3(2.4)), col / 12.92, vec3(lessThanEqual(col, vec3(0.04045))));
        col = encode(overlay(col, r)); }
    #else
      col = encode(overlay(grade(col), r));
    #endif
    #ifdef FINAL
      float g = hash(uv * 1000.0 + fract(uTime * 7.13)) - 0.5;
      col += g * uGrain * (1.0 - 0.6 * col) + (hash(uv * 811.0 + 0.37) - 0.5) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    #else${ENV4_OFF ? '' : `
      // [env4] the composite is stored in an 8-bit target before FXAA / the sharpen pass: the dither there came after the
      // rounding, so a smooth sky (the harbor's misty HDRI round the sun) kept its 1-code rings. Triangular noise of +-1 code,
      // moving every frame, before the rounding: the rings become an invisible grain
      { vec2 fq = gl_FragCoord.xy + fract(uTime * 7.13) * vec2(47.0, 17.0);
        float d1 = fract(52.9829189 * fract(dot(fq, vec2(0.06711056, 0.00583715)))), d2 = fract(52.9829189 * fract(dot(fq + vec2(19.19, 7.77), vec2(0.06711056, 0.00583715))));
        col = clamp(col + (d1 + d2 - 1.0) / 255.0, 0.0, 1.0); }`}
      gl_FragColor = vec4(col, dot(col, vec3(0.3, 0.59, 0.11)));          // luma for FXAA
    #endif
  }
  #endif
`;

const GRAIN_GLSL = /* glsl */`uniform float uTime, uGrain; float ghash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec3 grain(vec3 col, vec2 uv){ float g = ghash(uv * 1000.0 + fract(uTime * 7.13)) - 0.5; return col + g * uGrain * (1.0 - 0.6 * col) + (ghash(uv * 811.0 + 0.37) - 0.5) / 255.0; }`;
const FXAA_FS = FXAAShader.fragmentShader
  .replace('uniform vec2 resolution;', 'uniform vec2 resolution; ' + GRAIN_GLSL)
  .replace('float _SubpixelBlending = 1.0;', 'float _SubpixelBlending = SUBPIX;')
  .replace('return dot( Sample( tex2D, uv ).rgb, vec3( 0.3, 0.59, 0.11 ) );', 'return Sample( tex2D, uv ).a;')
  .replace('gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );', 'gl_FragColor = vec4(grain(ApplyFXAA( tDiffuse, resolution.xy, vUv ).rgb, vUv), 1.0);');
// final pass with TAA: light sharpening limited to the local range (no ringing), grain; also the upscale under resolution scaling
const SHARP_FS = /* glsl */`
  varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 resolution; uniform float uSharp; ${GRAIN_GLSL}
  void main(){
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, resolution.y)).rgb, s = texture2D(tDiffuse, vUv - vec2(0.0, resolution.y)).rgb;
    vec3 e = texture2D(tDiffuse, vUv + vec2(resolution.x, 0.0)).rgb, w = texture2D(tDiffuse, vUv - vec2(resolution.x, 0.0)).rgb;
    vec3 mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w)));
    c = clamp(c + (c * 4.0 - n - s - e - w) * uSharp, mn, mx);
    gl_FragColor = vec4(grain(c, vUv), 1.0);
  }
`;
// [render] final pass straight to the screen's own pixels (photo.upscale): the canvas is the display's size (devicePixelRatio,
// up to 2) while the frame is rendered at the tier's pixel ratio; before, the browser stretched a 1.1x / 1.25x canvas to a
// 2x Retina screen with a plain bilinear filter. Here the resolved frame is resampled with a Catmull-Rom (bicubic) filter,
// clamped to its four nearest source texels (no ringing or halos), and sharpened against their mean by the same amount as
// the sharpen pass. 9 taps per screen pixel.
const UPSCALE_FS = /* glsl */`
  varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 resolution; uniform float uSharp; ${GRAIN_GLSL}
  void main(){
    vec2 src = 1.0 / resolution, sp = vUv * src, tc = floor(sp - 0.5) + 0.5, f = sp - tc;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2, t0 = (tc - 1.0) * resolution, t3 = (tc + 2.0) * resolution, t12 = (tc + w2 / w12) * resolution;
    float a = w12.x * w0.y, b = w0.x * w12.y, c = w12.x * w12.y, d = w3.x * w12.y, e = w12.x * w3.y;
    vec3 cr = (texture2D(tDiffuse, vec2(t12.x, t0.y)).rgb * a + texture2D(tDiffuse, vec2(t0.x, t12.y)).rgb * b + texture2D(tDiffuse, t12).rgb * c
             + texture2D(tDiffuse, vec2(t3.x, t12.y)).rgb * d + texture2D(tDiffuse, vec2(t12.x, t3.y)).rgb * e) / (a + b + c + d + e);
    ivec2 i0 = ivec2(tc - 0.5); ivec2 mx = textureSize(tDiffuse, 0) - 1;
    vec3 p00 = texelFetch(tDiffuse, clamp(i0, ivec2(0), mx), 0).rgb, p10 = texelFetch(tDiffuse, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).rgb;
    vec3 p01 = texelFetch(tDiffuse, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).rgb, p11 = texelFetch(tDiffuse, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).rgb;
    vec3 lo = min(min(p00, p10), min(p01, p11)), hi = max(max(p00, p10), max(p01, p11));
    vec3 col = clamp(cr, lo, hi);
    col = clamp(col + (col - (p00 + p10 + p01 + p11) * 0.25) * uSharp * 2.0, lo, hi);
    gl_FragColor = vec4(grain(col, vUv), 1.0);
  }
`;
// [perf] ?gpuload=K: dev-only artificial GPU load (see PhotoPipeline.gpuLoad)
const GPULOAD = typeof location !== 'undefined' ? +(new URLSearchParams(location.search).get('gpuload') || 0) : 0;
// fixed workload for dev/rp_bench.js: 48 dependent texture reads per pixel of a 1024x1024 target (see calibrate())
const CALIB_FS = /* glsl */`
  varying vec2 vUv; uniform sampler2D tSrc;
  void main(){ vec3 a = vec3(0.0); vec2 uv = vUv; for (int i = 0; i < 48; i++) { vec3 s = texture2D(tSrc, uv).rgb; a += s; uv = fract(uv + s.rg * 0.37 + 0.011); } gl_FragColor = vec4(a / 48.0, 1.0); }
`;

const HALTON = [[0.5, 0.3333], [0.25, 0.6667], [0.75, 0.1111], [0.125, 0.4444], [0.625, 0.7778], [0.375, 0.2222], [0.875, 0.5556], [0.0625, 0.8889]];
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v4 = new THREE.Vector4(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v1b = new THREE.Vector3(), _v1c = new THREE.Vector3(), _v1d = new THREE.Vector3(), _box = new THREE.Box3(), _sz = new THREE.Vector3(), _box2 = new THREE.Box3(), _m2 = new THREE.Matrix4();

// [mblur] an object is drawn when it and every parent up to a scene are visible
const shown = (o) => { for (; o; o = o.parent) { if (o.visible === false) return false; if (o.isScene) return true; } return false; };
// [mblur] the car's opaque parts merged per rigid node (body, hubs, knuckles, wheels), positions only, in the node's space:
// [[node, geometry], ...], cached on the model. Glass and other blended parts write no depth and are left out (the box's
// upper part covers the cabin); skinned / instanced / morphed meshes (the driver) too.
// [cam] rebuilt whenever the mod parts change (carmods.js dressCar hands the model a new ud._modParts list each time): a part
// bought mid-session (tips, diffuser, lip, skirts, wheels) was missing from the cached mask, counted as road and streaked with
// it; a removed one left a sharp hole in the blur. Each entry also says whether its node spins (model.wheels).
// [perf2] the mask's vertices snapped to a 7 mm grid (under a pixel at the chase camera) and welded, collapsed triangles dropped:
// the whole car (~220k triangles) was drawn into the mask every frame for its outline
function weldMask(pos, idx, cell) {
  const n = pos.length / 3, remap = new Uint32Array(n), out = new Float32Array(n * 3); let size = 1; while (size < n * 2) size <<= 1;
  const tab = new Int32Array(size).fill(-1), key = new Int32Array(n * 3); let m = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.round(pos[i * 3] / cell), b = Math.round(pos[i * 3 + 1] / cell), c = Math.round(pos[i * 3 + 2] / cell);
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (size - 1), k;
    while ((k = tab[h]) >= 0 && (key[k * 3] !== a || key[k * 3 + 1] !== b || key[k * 3 + 2] !== c)) h = (h + 1) & (size - 1);
    if (k < 0) { k = tab[h] = m++; key[k * 3] = a; key[k * 3 + 1] = b; key[k * 3 + 2] = c; out[k * 3] = a * cell; out[k * 3 + 1] = b * cell; out[k * 3 + 2] = c * cell; } remap[i] = k;
  }
  const I = m > 65535 ? new Uint32Array(idx.length) : new Uint16Array(idx.length); let t = 0;
  for (let i = 0; i < idx.length; i += 3) { const a = remap[idx[i]], b = remap[idx[i + 1]], c = remap[idx[i + 2]]; if (a !== b && b !== c && a !== c) { I[t++] = a; I[t++] = b; I[t++] = c; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out.slice(0, m * 3), 3)); g.setIndex(new THREE.BufferAttribute(I.slice(0, t), 1)); return g;
}
function carMaskParts(model) {
  const ud = model.userData || (model.userData = {}); if (ud._mbMask && ud._mbMaskRev === ud._modParts) return ud._mbMask;
  if (ud._mbMask) for (const [, g] of ud._mbMask) g.dispose();
  ud._mbMaskRev = ud._modParts;
  const body = model.body || model.root, rigid = new Set([body, ...(model.hubs || []), ...(model.steer || []), ...(model.wheels || [])]), groups = new Map(), wheels = new Set(model.wheels || []);
  model.root.updateWorldMatrix(true, true);
  model.root.traverse((o) => {
    if (!o.isMesh || !o.visible || o.isSkinnedMesh || o.isInstancedMesh || o.morphTargetInfluences || !o.geometry || !o.geometry.attributes.position || !(o.layers.mask & 1) || o.name === 'CarShadowCaster') return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some((m) => m && m.visible !== false && m.colorWrite !== false && !(m.transparent && !m.depthWrite))) return;
    let p = o; while (p && !rigid.has(p)) p = p.parent; if (!p) return;
    // [cam] spinning = hung under a wheel node, whatever the part: a model that hangs its caliper there (the C6) turns it with
    // the wheel on screen, so it must blur as a spinning part (marked still, it showed sharp, jagged red pieces at a new angle
    // every frame). Calipers under the hub or knuckle, and the shop's fitted ones, are still.
    if (!groups.has(p)) groups.set(p, { node: p, spin: wheels.has(p), parts: [] });
    groups.get(p).parts.push(o);
  });
  const out = [], m = new THREE.Matrix4(), inv = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const { node, spin, parts } of groups.values()) {
    inv.copy(node.matrixWorld).invert();
    let nv = 0, ni = 0; for (const o of parts) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let pv = 0, pi = 0;
    for (const o of parts) {
      const g = o.geometry, P = g.attributes.position, base = pv; m.multiplyMatrices(inv, o.matrixWorld);
      if (P.isInterleavedBufferAttribute || P.normalized) { for (let i = 0; i < P.count; i++, pv++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos[pv * 3] = v.x; pos[pv * 3 + 1] = v.y; pos[pv * 3 + 2] = v.z; } }
      else { const A = P.array, e = m.elements; for (let i = 0; i < P.count; i++, pv++) { const x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2];   // (rigid: no projective term)
        pos[pv * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[pv * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[pv * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; } }
      if (g.index) { const I = g.index.array; for (let i = 0; i < g.index.count; i++) idx[pi++] = base + I[i]; } else for (let i = 0; i < P.count; i++) idx[pi++] = base + i;
    }
    out.push([node, weldMask(pos, idx, 0.007), spin]);
  }
  return (ud._mbMask = out);
}

export class PhotoPipeline {
  constructor(renderer) {
    this.r = renderer; this.gl = renderer.gl;
    this.quad = new FullScreenQuad(null);
    this.frame = 0; this.lamps = []; this.atmos = null;
    this.scale = 1; this.cw = 1; this.ch = 1;                    // resolution scale (dynamic resolution) and canvas size
    this.look = { exposure: 1, tone: TONE.agx, ao: 1, aoPower: 1.6, aoRadius: 1.1, aoDist: 70, haze: 1, hazeIso: 0.12, hazeFar: 2600, shaftFar: 320, rays: 0, rayAir: 120, halo: 0, haloFall: 0.06, haloBeam: 0,
      bloom: [0.1, 0.6, 1.0], bloomClamp: 12, bloomKnee: 0.5,
      hazeNoise: 0, hazeNoiseScale: 22, hazeWind: null,
      ae: 0, aeRef: 0.2, aeMin: 0.6, aeMax: 2.2, aeUp: 2.2, aeDown: 1.0,        // auto exposure: strength 0..1, reference luminance, multiplier limits, speeds (1/s)
      flare: 0.6, flareStreak: 0.6, flareGhosts: 1.0, flareLamps: 0.5, shutter: 1 / 90, sharpen: 0.06 };
    // what the camera is doing (set from reflect.js every frame): menus and photo mode get depth of field instead of motion blur
    this.view = { menu: false, showroom: false, photo: null };   // photo: { aperture (m), focus (m) | null } or null
    this.car = { cur: new THREE.Matrix4(), prev: new THREE.Matrix4(), inv: new THREE.Matrix4(), toPrev: new THREE.Matrix4(), box: new THREE.Vector3(), pos: new THREE.Vector3(), on: false, fresh: true };
    this.prevVP = new THREE.Matrix4(); this.prevPos = new THREE.Vector3(); this.prevDir = new THREE.Vector3(); this.prevFov = 0; this.havePrev = false;
    this.histValid = false; this.jit = 0; this.dofA = 0; this.gpuMs = 0; this.autoTimer = false; this._fq = [];
    const tex = { value: null };
    // uniforms the game drives (same names as the legacy FinalShader / GradeShader)
    this.fx = {
      tScene: { value: null }, tAH: { value: null }, tBloom: { value: null }, tAE: { value: null },
      uTime: { value: 0 }, uVignette: { value: 0.9 }, uAberration: { value: 0 }, uGrain: { value: 0.022 }, uFlash: { value: 0 },
      uFlashColor: { value: new THREE.Color(0.6, 0.95, 1.0) }, uDamage: { value: 0 }, uRadial: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 },
      uSunPos: { value: new THREE.Vector2(0.5, 0.5) }, uSunVis: { value: 0 }, uRayColor: { value: new THREE.Color(1, 0.85, 0.6) }, uRayStr: { value: 0 }, uRayThr: { value: 3 },
      uExposure: { value: 1 }, uAe: { value: new THREE.Vector4(0.2, 0, 1, 1) }, uBloomStr: { value: 0.1 }, uBloomPre: { value: new THREE.Vector4(1, 0.5, 12, 0) }, uAoStr: { value: 1 }, uTone: { value: TONE.agx }, uWhite: { value: new THREE.Color(1, 1, 1) },
      uFlare: { value: new THREE.Vector4(0.6, 0.6, 1, 0.5) }, uLampF: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uLampFC: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
      uDebug: { value: 0 }, uLook: { value: new THREE.Vector4(1, 1, 0, 0) }, uContrast: { value: 1 }, uSaturation: { value: 1 }, uLift: { value: 0 }, uShadowTint: { value: new THREE.Color(0, 0, 0) }, uHighTint: { value: new THREE.Color(0, 0, 0) }, uTintFlat: { value: 0 },
    };
    this.grade = this.fx;
    const proj = { value: new THREE.Vector4(1, 1, 0.1, 1000) };
    this.uDepth = tex; this.uProj = proj;
    const camWorld = { value: new THREE.Matrix4() }, prevVP = { value: this.prevVP }, jitter = { value: new THREE.Vector2() }, texel = { value: new THREE.Vector2() };
    const carU = { uCamWorld: camWorld, uPrevVP: prevVP, uCarInv: { value: this.car.inv }, uCarToPrev: { value: this.car.toPrev }, uCarBox: { value: this.car.box }, uJitter: jitter, tCarMask: { value: null }, uMaskOn: { value: 0 } };
    this.carMaskU = carU;
    this.uJitter = jitter; this.uTexel = texel;
    this.ahU = {
      tDepth: tex, uProj: proj, uTexel: texel, uCamWorld: camWorld, uCamPos: { value: new THREE.Vector3() },
      uHalo: { value: new THREE.Vector4(0.06, 0, 0, 0) }, uAo: { value: new THREE.Vector4(1.1, 1, 70, 0) }, uHazeCol: { value: new THREE.Color(1, 0.8, 0.6) }, uHaze: { value: new THREE.Vector4(1, 0.12, 2600, 0) },
      uLamp: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) }, uLampCol: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Color(0, 0, 0)) },
      uAtSunDir: { value: new THREE.Vector3(0, 1, 0) }, uAtFog: { value: new THREE.Vector4() }, uAtFog2: { value: new THREE.Vector4() },
      tSunSh: { value: null }, uSunShMat: { value: new THREE.Matrix4() }, uSunShOn: { value: 0 },
      uRay: { value: new THREE.Vector4(0.5, 0.5, 0, 80) },
      uHzN: { value: new THREE.Vector4(0, 0.05, 0, 0) }, uAoSun: { value: 0.7 }, uCs: { value: new THREE.Vector4(0.6, 0.35, 40, 1) },
      uAoCarInv: { value: this.car.inv }, uAoCarBox: { value: this.car.box }, tCarMask: carU.tCarMask, uMaskOn: carU.uMaskOn,
    };
    this.hzWind = [0, 0];
    // [vol2] volumetrics.js: the march shares the AO pass's camera, fog, shadow and sun uniforms
    this.volU = { ...this.ahU, tVolN: { value: null }, tVolH: { value: FX_NONE }, uVolH: { value: new THREE.Vector4(0, 0, 1, 0) }, uVolA: { value: new THREE.Vector4(0, 25, 0, 2.5) }, uVolB: { value: new THREE.Vector4(0.6, 0.25, 0, 1) }, uVolAmb: { value: new THREE.Color(0, 0, 0) },
      uVolL: { value: new THREE.Vector4(0, 0.03, 1, 45) }, uLampDir: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, -1, 0, -1)) } };   // [vollamp]
    this.volRU = { tDepth: tex, uProj: proj, uTexel: texel, uCamWorld: camWorld, uPrevVP: prevVP, tRaw: { value: null }, tHist: { value: null }, uVTexel: { value: new THREE.Vector2() }, uVolR: { value: new THREE.Vector4(1, 0.5, 60, 0) } };
    this.mVolRes = mk(VOL_RES_FS(DEPTH_GLSL), this.volRU); this.mVol = null; this.volOn = false; this.volValid = false;
    this.sun = null;                                            // the level's shadow-casting sun light (setSun)
    this.blurU = { tDepth: tex, uProj: proj, tSrc: { value: null }, uDir: { value: new THREE.Vector2() } };
    this.mBlur = mk(BLUR_FS, this.blurU);
    const ae = { tAE: this.fx.tAE, uAe: this.fx.uAe, uExposure: this.fx.uExposure };
    this.downU = { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uBloom: { value: new THREE.Vector4(1, 0.5, 12, 1) }, ...ae };
    this.mPre = mkAE(BLOOM_DOWN_FS, this.downU, { PREFILTER: 1 });
    this.mDown = mkAE(BLOOM_DOWN_FS, this.downU);
    this.upU = { tSrc: { value: null }, tCur: { value: null }, uTexel: { value: new THREE.Vector2() }, uScatter: { value: 0.6 } };
    this.mUp = mk(BLOOM_UP_FS, this.upU);
    this.fx.tGrade = { value: null }; this.fx.uSlice = { value: 0 };
    this.mComp = mkAE(COMPOSITE_FS, this.fx); this.mCompLut = mkAE(COMPOSITE_FS, this.fx, { GRADE_LUT: 1 }); this.mBake = mkAE(COMPOSITE_FS, this.fx, { GRADE_BAKE: 1 });   // [gradelut]
    this.prevVPmb = new THREE.Matrix4(); this.prevQ = new THREE.Quaternion(); this.prevProj = new THREE.Matrix4();
    // [mblur] motion blur: velocity (full res), tile max (x then y), neighbour max, reconstruction gather (see VEL_FS ... RECON_FS)
    const wh = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, wa = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) };
    this.wheelSpin = [0, 0, 0, 0];
    this.velU = { tDepth: tex, uProj: proj, uTexel: texel, ...carU, uPrevVPw: { value: this.prevVPmb }, uWh: wh, uWa: wa, uMbV: { value: new THREE.Vector4() }, uShk: { value: new THREE.Vector4() } };
    this.carSpeed = 0; this.shake = 0;
    this.mVel = mk(VEL_FS, this.velU);
    this.tileU = { tSrc: { value: null }, uTile: { value: new THREE.Vector3() } };
    this.mTileX = mk(TILE_FS, this.tileU, { TILE_X: 1 }); this.mTileY = mk(TILE_FS, this.tileU);
    this.neighU = { tSrc: { value: null } }; this.mNeigh = mk(NEIGH_FS, this.neighU);
    this.recU = { tDepth: tex, uProj: proj, tSrc: { value: null }, tVel: { value: null }, tNeigh: { value: null }, tCarMask: carU.tCarMask, uMaskOn: carU.uMaskOn, uPx: { value: new THREE.Vector2() }, uRc: { value: new THREE.Vector4() },
      uVP: { value: new THREE.Matrix4() }, uCamWorld: camWorld, uJitter: jitter, uWh: wh, uWa: wa };
    this.mRec = mk(RECON_FS, this.recU, { MB_P: 4, WHEEL_N: 8 });
    this.taaU = { tDepth: tex, uProj: proj, uTexel: texel, tCur: { value: null }, tHist: { value: null }, tAH: this.fx.tAH, uTaa: { value: new THREE.Vector4(0, 0.1, 1, 1) }, uAhSize: { value: new THREE.Vector2(1, 1) }, tVol: { value: null }, uVolSize: { value: new THREE.Vector2(1, 1) }, ...carU };
    this.mTaa = mk(TAA_FS, this.taaU);
    this.dofU = { tDepth: tex, uProj: proj, tSrc: { value: null }, uDof: { value: new THREE.Vector4(8, 0, 0.02, 0) }, uAspect: this.fx.uAspect, uPxH: { value: 1080 }, uDofN: { value: 16 }, uDofBand: { value: new THREE.Vector2(1 / 8, 1 / 8) } };
    this.mDof = mk(DOF_FS, this.dofU, { DOF_N: 24 });
    this.lumU = { tSrc: { value: null }, uStep: { value: new THREE.Vector2(1 / 128, 1 / 72) } };
    this.mLum = mk(LUM_FS, this.lumU);
    this.adU = { tDepth: tex, uProj: proj, tLum: { value: null }, tPrev: { value: null }, uAd: { value: new THREE.Vector4(0.016, 2.2, 1.0, 1) }, uSunL: { value: new THREE.Vector4(0.5, 0.5, 0.012, 0) },
      uLampL: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uAspect: this.fx.uAspect };
    this.mAdapt = mk(ADAPT_FS, this.adU);
    this.fxaaU = { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2() }, uTime: this.fx.uTime, uGrain: this.fx.uGrain, uSharp: { value: 0.22 } };
    this.mFxaa = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FXAA_FS, uniforms: this.fxaaU, defines: { SUBPIX: '0.6' }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    this.mSharp = mk(SHARP_FS, this.fxaaU);
    this.mUpscale = mk(UPSCALE_FS, this.fxaaU);   // [render]
    this.mAH = null; this.targets = null; this.cfg = null;
    this.timing = null;                                         // see profile()
    this.fx.tFx = this.downU.tFx = { value: FX_NONE }; this.fxPass = null;
    this.clouds = new CloudLayer(this);   // [clouds] volumetric clouds (clouds.js), laid in after the TAA resolve   // [fx] fxPass.render(gl, cam, pipe) → premultiplied full-res texture | null
    // exposure state survives resizes
    const one = (o = {}) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...o });
    this.aeT = [one(), one()]; this.aeI = 0; this.aeFresh = true;
    this.lumT = new THREE.WebGLRenderTarget(32, 18, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
    this.fx.tAE.value = this.aeT[0].texture;
  }

  // level.js hands over the shared fog / baked-shadow uniforms and their GLSL so the haze matches the material fog
  setAtmosphere(atmos, glsl) { this.atmos = atmos; this.atmosGlsl = glsl; this.cfg = null; }
  setGround(t) { this.ground = t || null; }   // [vol2] the level's terrain (its height field: the fog lies on the real ground)
  setLamps(list) { this.lamps = list || []; }
  setSun(light) { this.sun = light || null; }
  setBloom(strength, radius, threshold) { const b = this.look.bloom; b[0] = strength; if (radius !== undefined) b[1] = radius; if (threshold !== undefined) b[2] = threshold; }
  // [mb] the car's silhouette for TAA / motion blur / AO, drawn into T.mask each frame.
  // [mblur] From the car itself (model: carmodel.js { root, body, hubs, steer, wheels }): every opaque part, merged per rigid
  // node (body, each hub, knuckle and wheel: a handful of draws), positions only and NOT vertex-clustered. The shadow caster it
  // used before is clustered to ~3.5 cm and leaves out single-part nodes: its outline missed the drawn body by several pixels,
  // and those edge pixels were blurred as road (the strands off the car). Built once per car (cached on the model).
  // A plain list of meshes (the old call) still works.
  // [cam] r: the car; g: the car's nearest surface here spins (wheel, tire, a disc hung on the wheel, a fitted rim); b: it does
  // not (body, caliper, knuckle). The mask pass has its own depth buffer, so of a spoke and the caliper 3 cm behind it the
  // spoke wins exactly (depth tolerances alone could not tell them apart: spokes flickered between turning and still).
  setCarMask(src) {
    const S = this.maskScene || (this.maskScene = new THREE.Scene());
    const mm = (spin) => new THREE.ShaderMaterial({ uniforms: { tDepth: this.uDepth, uProj: this.uProj, uRes: { value: new THREE.Vector2(1, 1) } }, depthTest: true, depthWrite: true, side: THREE.DoubleSide, blending: THREE.NoBlending,
      vertexShader: 'varying float vZ; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying float vZ; uniform vec2 uRes; ${DEPTH_GLSL} void main(){ float z = linD(rawD(gl_FragCoord.xy / uRes)); if (vZ > z + 0.06 + 0.004 * vZ) discard;
        gl_FragColor = ${spin ? 'vec4(1.0, 1.0, 0.0, 1.0)' : 'vec4(1.0, 0.0, 1.0, 1.0)'}; }` });
    if (!this.maskMat) { this.maskMat = mm(false); this.maskMatSpin = mm(true); this.maskMatSpin.uniforms.uRes = this.maskMat.uniforms.uRes; }
    S.clear(); this.maskMeshes = []; this.maskSrc = src && src.root ? src : null;
    const list = Array.isArray(src) ? src.map((m) => [m, m.geometry, false]) : src && src.root ? carMaskParts(src) : [];
    this.maskRev = this.maskSrc && this.maskSrc.userData ? this.maskSrc.userData._modParts : undefined;
    for (const [m, geo, spin] of list) { const p = new THREE.Mesh(geo, spin ? this.maskMatSpin : this.maskMat); p.matrixAutoUpdate = false; p.matrixWorldAutoUpdate = false; p.frustumCulled = false; S.add(p); this.maskMeshes.push([m, p]); }
  }
  drawCarMask(cam) {
    const T = this.targets, U = this.carMaskU, gl = this.gl; if (!T || !T.mask) { U.uMaskOn.value = 0; return; }
    if (this.maskSrc && this.maskSrc.userData && this.maskSrc.userData._modParts !== this.maskRev) this.setCarMask(this.maskSrc);   // [cam] parts fitted / taken off since
    const M = this.maskMeshes || [], on = this.car.on && M.length > 0; U.uMaskOn.value = on ? 1 : 0; U.tCarMask.value = T.mask.texture; if (!on) return;
    let any = false; for (const [m, p] of M) { p.visible = shown(m); if (p.visible) { p.matrixWorld.copy(m.matrixWorld); any = true; } }
    if (!any) { U.uMaskOn.value = 0; return; }
    const auto = gl.autoClear, cc = gl.getClearAlpha(), lm = cam.layers.mask; this.maskMat.uniforms.uRes.value.set(T.w, T.h);
    gl.getClearColor(this._mcc || (this._mcc = new THREE.Color())); gl.setClearColor(0x000000, 0); gl.autoClear = true; cam.layers.enableAll();
    gl.setRenderTarget(T.mask); gl.render(this.maskScene, cam);
    cam.layers.mask = lm; gl.setClearColor(this._mcc, cc); gl.autoClear = auto; gl.setRenderTarget(T.scene);
  }
  // the car's rigid transform (reflect.js, every frame before render): TAA and motion blur treat pixels inside its box as moving with it
  setCar(matrixWorld, dims) {
    const C = this.car;
    if (!matrixWorld || !matrixWorld.elements.every(Number.isFinite) || Math.abs(matrixWorld.determinant()) < 1e-9) { C.on = false; C.fresh = true; C.box.set(0, 0, 0); return; }   // [nan] a broken or collapsed car transform has no motion to give
    C.cur.copy(matrixWorld); C.pos.setFromMatrixPosition(matrixWorld);
    if (!C.on || C.fresh) { C.prev.copy(matrixWorld); C.fresh = false; }
    C.on = true;
    const d = dims || {}; C.box.set((d.width || 1.9) / 2 + 0.22, Math.max((d.length || 4.6) / 2, Math.abs(d.front || 0), Math.abs(d.rear || 0)) + 0.3, (d.height || 1.35) + 0.4);   // [cam] the longer overhang either way (the bodies are not centered on the origin), room above for a tall wing
  }
  setView(v) { Object.assign(this.view, v); }
  // [mb] the car's wheels for the rim blur: model.wheels (Object3D, spinning about their carrier's x axis), spin rad/s per wheel, frame dt
  // [mblur] the spin is kept in rad/s; render() turns it into the arc swept during the exposure
  setWheels(wheels, spin, dt) {
    const H = this.velU.uWh.value, A = this.velU.uWa.value;
    for (let i = 0; i < 4; i++) {
      const w = wheels && wheels[i];
      if (!w || !w.parent || !spin || !(dt > 0)) { H[i].w = 0; continue; }
      // [cam] measured in the wheel's own frame (spin axis = x): radius, the middle of its width and its half width. A deep dish
      // or a node origin at the hub face put the spoke face more than the old fixed 0.2 m from the node: those spokes never
      // counted as wheel and stayed sharp in tile-shaped patches. Again when a fitted rim changes the wheel's children.
      const U = w.userData; if (!U.mbR || U.mbN !== w.children.length) {
        w.updateWorldMatrix(true, true); _m.copy(w.matrixWorld).invert(); _box.makeEmpty();
        w.traverse((o) => { if (o.isMesh && o.visible && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _box.union(_box2.copy(o.geometry.boundingBox).applyMatrix4(_m2.multiplyMatrices(_m, o.matrixWorld))); } });
        if (_box.isEmpty()) _box.setFromCenterAndSize(_v1c.set(0, 0, 0), _sz.set(0.25, 0.6, 0.6));
        _box.getSize(_sz); U.mbR = Math.max(0.2, Math.max(_sz.y, _sz.z) / 2) * 1.02; U.mbX = (_box.min.x + _box.max.x) / 2; U.mbHW = Math.max(0.1, _sz.x / 2) + 0.03; U.mbN = w.children.length;
      }
      w.localToWorld(_v1b.set(U.mbX, 0, 0)); H[i].set(_v1b.x, _v1b.y, _v1b.z, U.mbR);
      _v1b.setFromMatrixColumn(w.parent.matrixWorld, 0).normalize().multiplyScalar(U.mbHW);   // (its length: the half width)
      this.wheelSpin[i] = Number.isFinite(spin[i]) ? spin[i] : 0;
      A[i].set(_v1b.x, _v1b.y, _v1b.z, 0);
    }
  }
  // dev: the exposure meter { lum (adapted scene luminance), sun, lampA, lampB (visibility 0..1), exposure (resulting multiplier) }
  readMeter() {
    const b = new Uint16Array(4), L = this.look; this.gl.readRenderTargetPixels(this.aeT[this.aeI], 0, 0, 1, 1, b);
    const f = Array.from(b, (v) => THREE.DataUtils.fromHalfFloat(v));
    return { lum: +f[0].toFixed(4), sun: +f[1].toFixed(2), lampA: +f[2].toFixed(2), lampB: +f[3].toFixed(2), exposure: +(L.exposure * Math.min(L.aeMax, Math.max(L.aeMin, Math.pow(L.aeRef / Math.max(f[0], 1e-4), L.ae)))).toFixed(3) };
  }
  resetHistory() { this.histValid = false; this.aeFresh = true; this.car.fresh = true; }
  // resolution scale 0.5..1 of the canvas size (dynamic resolution): the final pass upsamples
  // Dynamic resolution must not hitch: the previous target set is kept as a spare (a governor mostly toggles between two
  // neighbouring scales, so nothing is reallocated) and the TAA history is resampled into the new size instead of restarting.
  setScale(s) {
    s = Math.min(1, Math.max(0.5, Math.round(s * 20) / 20)); if (s === this.scale) return;
    this.scale = s;
    const w = Math.max(1, Math.round(this.cw * s)), h = Math.max(1, Math.round(this.ch * s)), old = this.targets;
    this.w = w; this.h = h;
    if (old && this.taaOn && this.histValid) this.carry = old.hist[this.hi];
    const sp = this.spare; this.spare = old; this.targets = null;
    if (sp && sp.w === w && sp.h === h) { this.targets = sp; this.bindSet(); }
    else if (sp) { if (this.carry && sp.hist.includes(this.carry)) this.carry = null; this.freeSet(sp); }
    this.softReset = true;
  }

  configure() {
    const q = this.r.q, P = q.photo || {};
    const taa = !!P.taa, msaa = taa ? 0 : P.msaa | 0;
    const key = [msaa, P.ao | 0, P.haze | 0, P.rays | 0, !!P.fxaa, taa, P.mb | 0, P.dof | 0, !!q.bloom, P.bloomMips | 0, !!this.atmos, P.packed !== false, !!P.ahUp, !!P.aoSun, P.contact | 0, !!P.gtao, P.vol | 0, P.volDiv | 0].join();
    if (this.cfg === key) return false;
    this.cfg = key; this.P = P; this.taaOn = taa; this.msaa = msaa;
    const A = this.atmos;
    if (A) for (const k of ['uAtSunDir', 'uAtSunCol', 'uAtFogCol', 'uAtFog', 'uAtFog2', 'uAtMist', 'uAtMistCol', 'tAtSky', 'uAtSky', 'tAtShadow', 'uAtMap', 'uAtShadow']) if (A.uniforms[k]) this.ahU[k] = A.uniforms[k];
    if (this.mAH) this.mAH.dispose();
    this.useAH = (P.ao | 0) > 0 || (P.haze | 0) > 0;
    const volOn = this.volOn = !!A && taa && (P.vol | 0) > 0;   // [vol2]
    if (this.mVol) { this.mVol.dispose(); this.mVol = null; }
    if (volOn) {
      const VU = this.volU, vd = { VOL_N: P.vol | 0 }; for (const k in this.ahU) VU[k] = this.ahU[k];
      if (A.uniforms.uAtMist) vd.HZ_MIST = 1;
      if (A.uniforms.tAtFar) { vd.VOL_FAR = 1; for (const k of ['tAtFar', 'uAtFarMat', 'uAtFar']) VU[k] = A.uniforms[k]; }
      VU.tVolN.value = volNoise(); this.mVol = mk(VOL_FS(DEPTH_GLSL, this.atmosGlsl), VU, vd);
    }
    const def = { AO_N: P.ao | 0, HZ_N: A && !volOn ? P.haze | 0 : 0, RAY_N: A && (P.haze | 0) > 0 ? P.rays | 0 : 0 }; if (A && (P.haze | 0) > 0) def.HALOS = 1;
    if (A && (P.haze | 0) > 0 && A.uniforms.uAtMist) def.HZ_MIST = 1;
    if (A && (P.haze | 0) >= 8) def.HZ_NOISE = 1;                 // [atmo] drifting fog density: high / ultra only
    if (A && (P.haze | 0) >= 3 && A.uniforms.tAtFar) { def.SHAFTS = 1; for (const k of ['tAtFar', 'uAtFarMat', 'uAtFar']) this.ahU[k] = A.uniforms[k]; }
    if (def.AO_N > 0 && P.gtao) def.AO_GT = 1;   // [pr2]
    if (def.SHAFTS && def.AO_N > 0 && P.aoSun) { def.AO_SUN = 1; def.CS_N = P.contact | 0; }   // [render] AO spares sunlit surfaces, contact shadows (both need the shadow samplers of the shaft march)
    else def.CS_N = 0;
    this.mAH = mk(AOHAZE_FS(A ? this.atmosGlsl : null), this.ahU, def);
    const d = {}; if (this.useAH && !taa) d.USE_AH = 1; if (q.bloom) d.USE_BLOOM = 1; if (!P.fxaa && !taa) d.FINAL = 1;
    this.mComp.defines = d; this.mComp.needsUpdate = true; this.mCompLut.defines = { ...d, GRADE_LUT: 1 }; this.mCompLut.needsUpdate = true;
    this.mTaa.defines = { ...(this.useAH ? (P.ahUp ? { USE_AH: 1, AH_UP: 1 } : { USE_AH: 1 }) : {}), ...(volOn ? { USE_VOL: 1 } : {}) }; this.mTaa.needsUpdate = true;   // [render] AH_UP: depth-aware upsample of AO / haze
    this.mDof.defines = { DOF_N: Math.max(8, P.dof | 0) }; this.mDof.needsUpdate = true;
    this.mRec.defines = { MB_P: Math.max(2, Math.ceil((P.mb | 0) / 2)), WHEEL_N: (P.mb | 0) >= 20 ? 32 : (P.mb | 0) >= 16 ? 24 : (P.mb | 0) >= 12 ? 16 : 10, MB_PERP: (P.mb | 0) >= 20 ? '1.0' : '2.0' }; this.mRec.needsUpdate = true;   // [mblur] P.mb = taps (pairs x 2)   // [cam] MB_PERP: probe spacing along the streak (px), 1 on the top tiers
    this.mFxaa.defines.SUBPIX = msaa ? '0.35' : '0.75'; this.mFxaa.needsUpdate = true;
    this.disposeTargets();
    return true;
  }
  freeSet(T) {
    for (const t of [T.scene, T.ah, T.ah2, T.vol, ...(T.volH || []), T.ldr, T.vel, T.tileX, T.tile, T.neigh, T.lens, T.mask, ...(T.hist || []), ...T.down, ...T.up]) t && t.dispose();
    T.scene && T.scene.depthTexture && T.scene.depthTexture.dispose();
  }
  disposeTargets() {
    if (this.targets) this.freeSet(this.targets);
    if (this.spare) { this.freeSet(this.spare); this.spare = null; }
    this.targets = null; this.histValid = false; this.carry = null;
  }
  // canvas size in device pixels; the internal size follows the resolution scale
  setSize(cw, ch) { if (cw === this.cw && ch === this.ch && this.targets) return; this.cw = cw; this.ch = ch; this.w = Math.max(1, Math.round(cw * this.scale)); this.h = Math.max(1, Math.round(ch * this.scale)); this.disposeTargets(); }
  build() {
    const { w, h, P } = this, q = this.r.q;
    const hdr = (ww, hh, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, ww), Math.max(1, hh), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...o });
    const depth = new THREE.DepthTexture(w, h); depth.minFilter = depth.magFilter = THREE.NearestFilter;
    const T = this.targets = { down: [], up: [], hist: [] };
    // the scene buffer is the largest thing in the frame: packed 11/11/10-bit floats halve its memory traffic
    const packed = P.packed !== false ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : {};
    T.scene = hdr(w, h, { depthBuffer: true, depthTexture: depth, samples: this.msaa, ...packed });
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    if (this.useAH) { T.ah = hdr(hw, hh); T.ah2 = hdr(hw, hh); }
    if (this.volOn) { const d = P.volDiv || 2, vw = Math.ceil(w / d), vh = Math.ceil(h / d); T.vol = hdr(vw, vh); T.volH = [hdr(vw, vh), hdr(vw, vh)]; }   // [vol2]
    if (this.taaOn) T.hist = [hdr(w, h), hdr(w, h)];
    if ((P.mb | 0) > 0) {                                       // [mblur] velocity (full res, never filtered) + tile max / neighbour max at K px tiles
      const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, K = T.mbK = Math.max(8, Math.min(128, Math.round(h * (this.look.mbRadius ?? 0.04)))), tw = Math.ceil(w / K), th = Math.ceil(h / K);
      T.vel = hdr(w, h, near); T.tileX = hdr(tw, h, near); T.tile = hdr(tw, th, near); T.neigh = hdr(tw, th, near);
    }
    if (this.taaOn || (P.mb | 0) > 0 || this.useAH) T.mask = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false, generateMipmaps: false });   // [mb] car silhouette
    if ((P.mb | 0) > 0 || (P.dof | 0) > 0) T.lens = hdr(w, h);
    if (q.bloom) {
      const n = Math.max(2, Math.min(P.bloomMips || 6, Math.floor(Math.log2(Math.min(hw, hh))) - 1));
      for (let i = 0, bw = hw, bh = hh; i < n; i++, bw = Math.ceil(bw / 2), bh = Math.ceil(bh / 2)) { T.down.push(hdr(bw, bh)); if (i < n - 1) T.up.push(hdr(bw, bh)); }
    }
    if (P.fxaa || this.taaOn) T.ldr = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
    T.w = w; T.h = h;
    this.bindSet();
  }
  // point the shared uniforms at the current target set
  bindSet() {
    const T = this.targets, w = T.w, h = T.h;
    this.uDepth.value = T.scene.depthTexture;
    this.uTexel.value.set(1 / w, 1 / h);
    this.fxaaU.resolution.value.set(1 / w, 1 / h);
    this.dofU.uPxH.value = h;
    if (T.ah) this.taaU.uAhSize.value.set(T.ah.width, T.ah.height);   // [render]
    this.histValid = false; this.hi = 0; this.volValid = false; this.vi = 0;
    if (T.vol) { this.taaU.uVolSize.value.set(T.vol.width, T.vol.height); this.volRU.uVTexel.value.set(1 / T.vol.width, 1 / T.vol.height); }
    if (this.carry && T.hist.length) {                           // bring the image along: no visible restart
      if (!this.mCopy) this.mCopy = mk('varying vec2 vUv; uniform sampler2D tSrc; void main(){ gl_FragColor = texture2D(tSrc, vUv); }', { tSrc: { value: null } });
      const prev = this.gl.getRenderTarget(); this.mCopy.uniforms.tSrc.value = this.carry.texture; this.pass(this.mCopy, T.hist[0]); this.gl.setRenderTarget(prev);
      this.histValid = true;
    }
    this.carry = null;
  }
  // [vol2] march the fog, then fold it into its own history (volumetrics.js)
  volumetrics(cut, A, L) {
    const T = this.targets, U = this.volU, v = L.vol || VOL0, G = this.ground, H = G && G.hRT && !G.disposed ? G : null;
    U.tVolH.value = H ? H.hRT.texture : FX_NONE; U.uVolH.value.set(H ? H.ox : 0, H ? H.oz : 0, H ? 1 / H.cell : 1, H ? 1 : 0);
    U.uVolA.value.set(v.air ?? 0, v.airH ?? 25, v.ground ?? 0, v.groundH ?? 2.5); U.uVolB.value.set(0, v.wide ?? 0.25, v.y ?? 0, v.patchy ?? 1);
    const c = v.color ? U.uVolAmb.value.set(v.color) : U.uVolAmb.value.copy(A.uniforms.uAtFogCol.value); c.multiplyScalar(v.amb ?? 0.6);
    U.uVolL.value.set((v.lamps ?? 0) * (L.halo || 0), v.lampFall ?? 0.02, v.lampFog ?? 1, v.lampReach ?? 45);   // [vollamp] the lamps' cones in the drifting air
    this.pass(this.mVol, T.vol);
    const R = this.volRU, a = T.volH[this.vi], b = T.volH[1 - this.vi];
    R.tRaw.value = T.vol.texture; R.tHist.value = a.texture; R.uVolR.value.x = cut || !this.volValid ? 1 : this.P.volBlend ?? 0.08;
    this.pass(this.mVolRes, b); this.vi = 1 - this.vi; this.volValid = true; this.taaU.tVol.value = b.texture;
  }
  // [gradelut] which composite to draw: the one that reads the baked tone / grade table, once the grade has stood still for a
  // frame (48 slices of 48 x 48, drawn once per look); while it changes, and in the dev views, the one that computes it per pixel
  compMat() {
    const f = this.fx, h = f.uShadowTint.value, i = f.uHighTint.value, l = f.uLook.value;
    if (f.uDebug.value || this.noGradeLut) return this.mComp;
    const v = [f.uTone.value, f.uSaturation.value, f.uContrast.value, f.uLift.value, f.uTintFlat.value, h.r, h.g, h.b, i.r, i.g, i.b, l.x, l.y, l.z, l.w], k = this.gradeV || (this.gradeV = []);
    let same = k.length === v.length; for (let n = 0; n < v.length; n++) if (k[n] !== v[n]) { same = false; k[n] = v[n]; }
    if (!same) { this.gradeOk = false; return this.mComp; }
    if (!this.gradeOk) {
      const gl = this.gl, N = 48, rt = this.gradeRT || (this.gradeRT = new THREE.WebGL3DRenderTarget(N, N, N, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }));
      f.tGrade.value = null; this.quad.material = this.mBake;
      for (let z = 0; z < N; z++) { f.uSlice.value = z / (N - 1); gl.setRenderTarget(rt, z); this.quad.render(gl); }
      f.tGrade.value = rt.texture; this.gradeOk = true;
    }
    return this.mCompLut;
  }
  pass(mat, target) { const gl = this.gl; this.quad.material = mat; gl.setRenderTarget(target); this.quad.render(gl); }
  // [cam] the blur's source sampled with anisotropic filtering (RECON_FS tap()): a mip-filtered sampler with only level 0
  // (TEXTURE_MAX_LEVEL 0, so the render target stays complete without a mip chain) and the GPU's widest anisotropy. Set once
  // per target; false when the extension is missing (the taps are then plain bilinear, closer together).
  anisoSrc(rt) {
    const S = this._aniso || (this._aniso = new WeakSet()), r = this.gl, ctx = r.getContext(), max = r.capabilities.getMaxAnisotropy(), mb = this.P.mb | 0;
    const an = Math.min(max, mb >= 20 ? 16 : mb > 6 ? 8 : 4);   // probes per tap at most, by tier
    if (max < 4) return false; if (S.has(rt) && rt.texture.anisotropy === an) return true;
    const t = rt.texture; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = an; t.generateMipmaps = false;
    const p = r.properties.get(t); if (!p.__webglTexture) return false;
    r.state.bindTexture(ctx.TEXTURE_2D, p.__webglTexture);
    ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAX_LEVEL, 0); ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR_MIPMAP_LINEAR);
    const ext = ctx.getExtension('EXT_texture_filter_anisotropic'); if (ext) ctx.texParameterf(ctx.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, t.anisotropy);
    p.__currentAnisotropy = t.anisotropy; S.add(rt); return true;
  }
  // dev profiling: pipe.profile(true) starts GPU timer queries per stage, await pipe.profile(false) returns average ms per stage
  mark(name) {
    const T = this.timing; if (!T) return;
    const ctx = this.gl.getContext();
    if (T.open) ctx.endQuery(T.ext.TIME_ELAPSED_EXT);
    T.open = false;
    if (name === null) return;
    const q = ctx.createQuery(); ctx.beginQuery(T.ext.TIME_ELAPSED_EXT, q); T.open = true; T.queries.push([name, q]);
  }
  profile(on) {
    const ctx = this.gl.getContext();
    if (on) { const ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'); this.timing = ext ? { ext, queries: [], open: false, frames: 0 } : null; return !!ext; }
    const T = this.timing; this.timing = null; if (!T) return Promise.resolve(null);
    ctx.flush();
    return new Promise((resolve) => {
      const sum = {}; let tries = 0;
      const poll = () => {
        for (let i = T.queries.length - 1; i >= 0; i--) { const [name, q] = T.queries[i]; if (ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE)) { sum[name] = (sum[name] || 0) + ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6; ctx.deleteQuery(q); T.queries.splice(i, 1); } }
        if (T.queries.length && tries++ < 60) setTimeout(poll, 30); else { for (const k in sum) sum[k] = +(sum[k] / Math.max(1, T.frames)).toFixed(2); resolve(sum); }
      };
      poll();
    });
  }
  // [perf] Occluder depth prepass: a map can hand the pipeline its big opaque occluders (pipe.occluders, e.g. Night City's
  // blocks and library buildings: plain vertex transforms, no alpha test). Their depth is drawn first (colour off, a small
  // polygon offset so their own shaded pass still passes LessEqual), so every fragment hidden behind a building fails the
  // early depth test in the main pass instead of being shaded and then painted over (three sorts opaque draws by material
  // before depth, so far buildings, street props and the ground under them were shaded first). The image is unchanged.
  occPrepass(scene, cam) {
    const gl = this.gl, O = this.occ || (this.occ = { mat: new THREE.MeshDepthMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }), layer: 29 });
    for (const o of this.occluders) o.layers.enable(O.layer);
    // [split] the lights take part too: a pass of this scene that sees fewer lights changes three's light state, and every material of the main view is then re-validated
    if (!O.lights || O.scene !== scene || (O.age = (O.age || 0) + 1) > 90) { O.age = 0; O.scene = scene; O.lights = []; scene.traverse((o) => { if (o.isLight) O.lights.push(o); }); }
    for (const l of O.lights) if (l.layers.mask & 1) l.layers.enable(O.layer);
    const mask = cam.layers.mask, ov = scene.overrideMaterial, bg = scene.background, sh = gl.shadowMap.autoUpdate, after = scene.onAfterRender;
    gl.clear(true, true, false);
    cam.layers.set(O.layer); scene.overrideMaterial = O.mat; scene.background = null; gl.shadowMap.autoUpdate = false; scene.onAfterRender = () => {};
    gl.autoClear = false;
    try { gl.render(scene, cam); } finally { cam.layers.mask = mask; scene.overrideMaterial = ov; scene.background = bg; gl.shadowMap.autoUpdate = sh; scene.onAfterRender = after; }
  }
  // whole-frame GPU time for dynamic resolution (one async timer query per frame; off while profile() runs)
  frameTimer(begin) {
    if (!this.autoTimer || this.timing) return;
    const ctx = this.gl.getContext(), ext = this._ext === undefined ? (this._ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2')) : this._ext;
    if (!ext) return;
    if (begin) {
      if (this._q) return;
      for (let i = this._fq.length - 1; i >= 0; i--) {
        const q = this._fq[i];
        if (ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE)) { const ms = ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6; if (!ctx.getParameter(ext.GPU_DISJOINT_EXT)) this.gpuMs = this.gpuMs ? this.gpuMs * 0.9 + ms * 0.1 : ms; ctx.deleteQuery(q); this._fq.splice(i, 1); }
      }
      if (this._fq.length < 6) { this._q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, this._q); } else this._q = null;
    } else if (this._q) { ctx.endQuery(ext.TIME_ELAPSED_EXT); this._fq.push(this._q); this._q = null; }
  }
  // known-cost pass (48 dependent texture reads per pixel, 1024x1024): its GPU time says how fast this GPU is running right now
  // (a hidden or shared window reads several times slower than a visible one). Returns ms (median of `reps`), or null without timer queries.
  calibSet() {
    if (!this._cal) {
      const n = 64, data = new Uint8Array(n * n * 4); let s = 12345; for (let i = 0; i < data.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; data[i] = s >> 16 & 255; }
      const tex = new THREE.DataTexture(data, n, n); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
      this._cal = { rt: new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false }), mat: mk(CALIB_FS, { tSrc: { value: tex } }) };
    }
    return this._cal;
  }
  // [perf] dev GPU load (?gpuload=K, or window.__gpuload live): K passes of the calibration workload over a target the size of the
  // internal render, inside the frame's timer, so it scales with the render scale like real pixel work does. A fast GPU then
  // behaves like a slow one and dynamic resolution / the tier step-down (renderer.autoScale, game onSlow) can be watched react.
  gpuLoad() {
    const k = +(typeof window !== 'undefined' && window.__gpuload !== undefined ? window.__gpuload : GPULOAD) || 0; if (k <= 0) return;
    const C = this.calibSet(), w = this.w | 0, h = this.h | 0;
    if (!C.load) C.load = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); else if (C.load.width !== w || C.load.height !== h) C.load.setSize(w, h);
    for (let i = 0; i < k; i++) this.pass(C.mat, C.load);
  }
  async calibrate(reps = 6) {
    const gl = this.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext || this.timing) return null;
    this.calibSet();
    const was = this.autoTimer; this.autoTimer = false; const prev = gl.getRenderTarget(), qs = [];
    this.pass(this._cal.mat, this._cal.rt);
    for (let i = 0; i < reps; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); this.pass(this._cal.mat, this._cal.rt); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
    gl.setRenderTarget(prev); ctx.flush();
    const out = [];
    for (let tries = 0; tries < 60 && qs.length; tries++) {
      await new Promise((r) => setTimeout(r, 25));
      for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); }
    }
    this.autoTimer = was; out.sort((a, b) => a - b);
    return out.length ? +out[out.length >> 1].toFixed(3) : null;
  }

  render(dt, t) {
    const r = this.r, gl = this.gl, cam = r.worldCamera, scene = r.worldScene;
    if (!cam || !scene) return;
    this.configure();
    if (!this.targets) this.build();
    const T = this.targets, L = this.look, q = r.q, fx = this.fx, P = this.P, taa = this.taaOn, A = this.atmos, C = this.car;
    this.frame++;
    if (!this._q) this.frameTimer(true);                        // (reflect.js opens the frame earlier so its passes are counted)
    if (this.timing) { this.timing.frames++; this.mark('scene'); }
    if (A) A.uniforms.uAtFog2.value.w = (P.haze | 0) > 0 && L.haze > 0 ? 1 : 0;   // sun in-scatter comes (shadowed) from the haze pass in this view
    // ---- camera: has it been cut? (teleport, reset, new shot) Then the history is refilled with a burst of jittered sub-frames.
    cam.updateMatrixWorld(); VC.cam = cam; VC.frame++;   // [viewcull] the main view
    const pos = _v1.setFromMatrixPosition(cam.matrixWorld), dir = cam.getWorldDirection(_v2);
    let cut = !this.havePrev || (taa && !this.histValid);
    if (this.havePrev) {
      // a cut is a jump the previous motion does not explain (respawn, camera mode, new shot), a sharp turn of the view or a zoom change
      const lastStep = this.prevStep || (this.prevStep = new THREE.Vector3()), miss = _v4.set(pos.x - this.prevPos.x - lastStep.x, pos.y - this.prevPos.y - lastStep.y, pos.z - this.prevPos.z - lastStep.z, 0);
      if (Math.hypot(miss.x, miss.y, miss.z) > 0.9 + 1.5 * lastStep.length() || dir.dot(this.prevDir) < 0.92 || Math.abs(cam.fov - this.prevFov) > 8) cut = true;
      lastStep.set(pos.x - this.prevPos.x, pos.y - this.prevPos.y, pos.z - this.prevPos.z); if (cut) lastStep.set(0, 0, 0);
    }
    if (cut) { this.aeFresh = true; if (!this.havePrev) this.prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); }
    const ty = Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5) / (cam.zoom || 1);
    this.uProj.value.set(ty * cam.aspect, ty, cam.near, cam.far);
    this.ahU.uCamWorld.value.copy(cam.matrixWorld); this.ahU.uCamPos.value.copy(pos);
    if (C.on) { C.inv.copy(C.cur).invert(); C.toPrev.multiplyMatrices(C.prev, C.inv); } else { C.inv.identity(); C.toPrev.identity(); }
    if (C.on && dt > 0) { const sp = _v1c.setFromMatrixPosition(C.cur).distanceTo(_v1b.setFromMatrixPosition(C.prev)) / dt; this.carSpeed += ((sp < 120 ? sp : this.carSpeed) - this.carSpeed) * Math.min(1, dt * 8); }
    // ---- lens mode: depth of field for menus / photo mode (focused on the car), motion blur while driving
    const V = this.view, wantDof = (P.dof | 0) > 0 && T.lens && (V.photo || V.menu) && C.on;
    this.dofA += ((wantDof ? (V.photo ? V.photo.aperture ?? 0.09 : V.showroom ? 0.018 : 0.03) : 0) - this.dofA) * (cut ? 1 : Math.min(1, dt * 4));
    const dof = this.dofA > 0.002 && T.lens;
    if (dof) {
      const focus = (V.photo && V.photo.focus) || Math.max(1.5, pos.distanceTo(_v4.set(C.pos.x, C.pos.y + 0.6, C.pos.z, 0)));
      this.dofU.uDof.value.set(focus, this.dofA / (2 * ty), 0.028, taa ? (this.frame % 16) / 16 : 0);
      // [garage] the showroom keeps the whole car in focus (a 2.8 m band either side of its middle covers nose to tail of the
      // longest car); only the room behind and the floor in front soften. Menus and photo mode keep a focus plane.
      { const band = V.showroom && !V.photo ? 2.8 : 0; this.dofU.uDofBand.value.set(1 / Math.max(0.3, focus - band), 1 / (focus + band)); }
      // [lead] garage: the full-resolution showroom only needs a soft background; 16 taps at most (photo mode keeps the tier's count)
      this.dofU.uDofN.value = Math.max(8, Math.min(P.dof | 0, V.photo ? 64 : 16));
    }
    // ---- scene (+ TAA resolve); `sub` > 1 only on the frame after a cut
    const prevAuto = gl.autoClear, prevShadow = gl.shadowMap.autoUpdate, pe = cam.projectionMatrix.elements, e8 = pe[8], e9 = pe[9];
    const sub = taa && cut && !this.softReset ? Math.max(1, P.taaBurst ?? 1) : 1; this.softReset = false;   // resolution changes restart quietly
    let resolved = T.scene;
    for (let k = 0; k < sub; k++) {
      if (taa) { this.jit = (this.jit + 1) % HALTON.length; const j = HALTON[this.jit]; pe[8] = e8 + (j[0] - 0.5) * 2 / this.w; pe[9] = e9 + (j[1] - 0.5) * 2 / this.h; this.uJitter.value.set((j[0] - 0.5) / this.w, (j[1] - 0.5) / this.h); }
      else this.uJitter.value.set(0, 0);
      if (k > 0) gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(T.scene); gl.autoClear = true;
      if (this.occluders && this.occluders.length) { this.occPrepass(scene, cam); gl.autoClear = false; }   // [perf] depth of the big occluders first
      // [lightcull] the prepass has just walked the whole scene's matrices and nothing moved since: not a second time
      { const mw = scene.matrixWorldAutoUpdate; if (this.occluders && this.occluders.length) scene.matrixWorldAutoUpdate = false;
        try { gl.render(scene, cam); } finally { scene.matrixWorldAutoUpdate = mw; } }
      this.drawCarMask(cam);                                    // [mb] with this sub-frame's jitter, against its depth
      if (r.overlayEnabled) { gl.autoClear = false; gl.clearDepth(); gl.render(r.overlayScene, r.overlayCamera); }
      gl.autoClear = false; pe[8] = e8; pe[9] = e9;
      if (k === sub - 1) {
        if (this.fxPass) { this.mark('fx'); fx.tFx.value = this.fxPass.render(gl, cam, this) || FX_NONE; } else fx.tFx.value = FX_NONE;   // [fx] soft particles at reduced resolution against the resolved scene depth
      }
      this.mark('aoHaze');
      // ---- AO + haze (once per frame)
      if (this.useAH && k === 0) {
        const U = this.ahU;
        U.uAo.value.set(L.aoRadius, L.aoPower, L.aoDist, taa && !cut ? this.frame % 64 : 0); U.uAoSun.value = L.aoSun ?? 0.7;   // [render]   // TAA integrates a moving sample pattern; without it the pattern stays fixed
        const hazeOn = !!A && (P.haze | 0) > 0;
        if (hazeOn) U.uHazeCol.value.copy(A.uniforms.uAtSunCol.value).multiplyScalar(A.uniforms.uAtFog2.value.z);
        U.uHaze.value.set(hazeOn ? L.haze : 0, L.hazeIso, L.hazeFar, hazeOn ? L.halo * (this.volOn && L.vol && L.vol.lamps ? 0.4 : 1) : 0);   // [vollamp] the even glow gives way to the marched cones
        U.uHalo.value.x = L.haloFall; U.uHalo.value.y = L.haloBeam; U.uHalo.value.z = L.shaftFar; U.uHalo.value.w = 1 - Math.min(1, Math.max(0, L.hazeSky ?? 1));   // [ring5]
        { const w = L.hazeWind || [1.4, 0.5], k = Math.min(dt || 0, 0.1); this.hzWind[0] += w[0] * k; this.hzWind[1] += w[1] * k;   // [atmo] banks drift with the wind (integrated: no jumps)
          U.uHzN.value.set(L.hazeNoise || 0, 1 / Math.max(L.hazeNoiseScale || 22, 1), this.hzWind[0], this.hzWind[1]); }
        // [cine] sun on screen for the screen-space rays: full strength with the sun in frame, fading out as it leaves
        { const R = U.uRay.value; R.z = 0;
          if (hazeOn && L.rays > 0 && (P.rays | 0) > 0) {
            const sd = A.uniforms.uAtSunDir.value; _v4.set(pos.x + sd.x * 5000, pos.y + sd.y * 5000, pos.z + sd.z * 5000, 1).applyMatrix4(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
            if (_v4.w > 0 && sd.y > -0.02) {
              const u = _v4.x / _v4.w * 0.5 + 0.5, v = _v4.y / _v4.w * 0.5 + 0.5, off = Math.max(0, Math.abs(u - 0.5) - 0.5, Math.abs(v - 0.5) - 0.5);
              R.set(u, v, L.rays * Math.max(0, 1 - off / 0.6) * Math.min(1, (sd.y + 0.02) / 0.06), L.rayAir);
            }
          } }
        this.pickLamps(pos, hazeOn);
        { const S = this.sun && this.sun.castShadow && this.sun.shadow.map ? this.sun.shadow : null; U.tSunSh.value = S ? S.map.depthTexture : null; U.uSunShOn.value = S ? 1 : 0; if (S) U.uSunShMat.value.copy(S.matrix); }
        if (this.volOn) this.volumetrics(cut, A, L);   // [vol2]
        this.pass(this.mAH, T.ah);
        const B = this.blurU;
        B.tSrc.value = T.ah.texture; B.uDir.value.set(1 / T.ah.width, 0); this.pass(this.mBlur, T.ah2);
        B.tSrc.value = T.ah2.texture; B.uDir.value.set(0, 1 / T.ah.height); this.pass(this.mBlur, T.ah);
        fx.tAH.value = T.ah.texture; fx.uAoStr.value = L.ao;
      }
      let cur = T.scene;
      if (dof) { this.mark('lens'); this.dofU.tSrc.value = T.scene.texture; this.pass(this.mDof, T.lens); cur = T.lens; }
      if (taa) {
        this.mark('taa');
        const U = this.taaU, a = T.hist[this.hi], b = T.hist[1 - this.hi];
        U.tCur.value = cur.texture; U.tHist.value = a.texture;
        U.uTaa.value.set(cut ? 1 / (k + 1) : 0, P.taaBlend ?? 0.1, L.ao, L.exposure);
        this.pass(this.mTaa, b); this.hi = 1 - this.hi; resolved = b;
      } else resolved = cur;
    }
    gl.shadowMap.autoUpdate = prevShadow;
    this.histValid = taa;
    if (this.clouds.active()) { this.mark('clouds'); resolved = this.clouds.render(resolved, cam, dt) || resolved; }   // [clouds] before exposure, motion blur and bloom
    // ---- exposure metering (and what the sun / the two nearest lamps look like through the depth buffer, for the flare)
    this.mark('expose');
    this.lumU.tSrc.value = resolved.texture; this.pass(this.mLum, this.lumT);
    {
      const U = this.adU, a = this.aeT[this.aeI], b = this.aeT[1 - this.aeI];
      U.tLum.value = this.lumT.texture; U.tPrev.value = a.texture;
      U.uAd.value.set(dt || 0.016, L.aeUp, L.aeDown, this.aeFresh ? 1 : 0);
      U.uSunL.value.set(fx.uSunPos.value.x, fx.uSunPos.value.y, 0.012, L.flare > 0 ? 1 : 0);
      this.flareLamps(cam, pos);
      this.pass(this.mAdapt, b); this.aeI = 1 - this.aeI; fx.tAE.value = b.texture; this.aeFresh = false;
      fx.uExposure.value = L.exposure; fx.uAe.value.set(L.aeRef, L.ae, L.aeMin, L.aeMax);
      fx.uFlare.value.set(L.flare, L.flareStreak, L.flareGhosts, L.flareLamps);
    }
    // ---- [mblur] motion blur (driving): a real shutter. Velocity per pixel from depth (the car by its own rigid motion, so it
    // is only as blurred as it moves against the chase camera), tile / neighbour max, then the reconstruction gather.
    // Exposure: look.mbShutter seconds ([cam] default 1/100 s) x the Settings strength (P.mbScale: low 1/200 s, high 1/50 s).
    let src = resolved;
    const expo = (L.mbShutter ?? 1 / 100) * (P.mbScale ?? 1) * ((L.shutter ?? 1) > 0 ? 1 : 0), frac = Math.min(2.5, expo / Math.max(dt || 0.016, 1e-3));
    const mbOn = this.carSpeed * 3.6 > (L.mbMinKmh ?? 15) || (this.shake || 0) > 0.01;   // below ~15 km/h nothing moves far enough to blur: skip the passes
    if (T.vel && mbOn && !dof && !cut && !V.menu && !V.showroom && !V.photo && frac > 0.01 && this.havePrev) {
      this.mark('lens');
      // previous view of the world: the true one (look.mbRot 1, default). Below 1 the camera's own turning is part-stabilised
      // for the world only; the car always uses the true previous view, so the stabilisation can never smear it.
      { const k = L.mbRot ?? 1; if (k >= 0.999) this.prevVPmb.copy(this.prevVP); else { cam.matrixWorld.decompose(_v1c, _q2, _v1d); _q.copy(this.prevQ).slerp(_q2, 1 - k); _m.compose(this.prevPos, _q, _v1d.set(1, 1, 1)); _m.invert(); this.prevVPmb.multiplyMatrices(this.prevProj, _m); } }
      const K = T.mbK, VU = this.velU;
      VU.uMbV.value.set(frac, K, this.w, this.h);
      // [mb2] crash shake smears the whole view, car included (shaken vision): a random shift + roll each frame, by how hard the hit was (pipe.shake 0..1)
      { const k = Math.min(1, this.shake || 0), a = Math.random() * 6.2832, f = 1 / Math.max(frac, 0.25); VU.uShk.value.set(Math.cos(a) * k * 0.028 * f, Math.sin(a) * k * 0.028 * f, (Math.random() - 0.5) * k * 0.08 * f, 0); }
      // wheels: the arc each one turns through during the exposure (a real camera turns spokes into a disc from ~40 km/h at 1/60 s)
      { const A = VU.uWa.value; for (let i = 0; i < 4; i++) A[i].w = Math.max(-1.3, Math.min(1.3, this.wheelSpin[i] * expo)); }
      this.pass(this.mVel, T.vel);
      const TU = this.tileU; TU.uTile.value.set(K, this.w, 0); TU.tSrc.value = T.vel.texture; this.pass(this.mTileX, T.tileX);
      TU.uTile.value.set(K, this.h, 0); TU.tSrc.value = T.tileX.texture; this.pass(this.mTileY, T.tile);
      this.neighU.tSrc.value = T.tile.texture; this.pass(this.mNeigh, T.neigh);
      const U = this.recU; U.tSrc.value = resolved.texture; U.tVel.value = T.vel.texture; U.tNeigh.value = T.neigh.texture; U.uPx.value.set(1 / this.w, 1 / this.h);
      const an = this.anisoSrc(resolved);   // [cam] taps integrate along the streak: one every ~7 px suffices (else ~2.5 px)
      U.uRc.value.set(Math.max(2, Math.ceil((P.mb | 0) / 2)), (this.frame % 16) * 0.618034, K * 0.5, an ? 7 : 2.5);   // the sample jitter moves every frame: fine grain, never a fixed pattern
      U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      this.pass(this.mRec, T.lens); src = T.lens;
    }
    this.mark('bloom');
    // ---- bloom
    if (q.bloom && T.down.length) {
      const D = this.downU, n = T.down.length;
      D.uBloom.value.set(L.bloom[2], L.bloomKnee, L.bloomClamp, 0);
      D.tSrc.value = src.texture; D.uTexel.value.set(1 / this.w, 1 / this.h); this.pass(this.mPre, T.down[0]);
      for (let i = 1; i < n; i++) { D.tSrc.value = T.down[i - 1].texture; D.uTexel.value.set(1 / T.down[i - 1].width, 1 / T.down[i - 1].height); this.pass(this.mDown, T.down[i]); }
      const U = this.upU; U.uScatter.value = L.bloom[1];
      let s = T.down[n - 1];
      for (let i = n - 2; i >= 0; i--) { U.tSrc.value = s.texture; U.tCur.value = T.down[i].texture; U.uTexel.value.set(1 / s.width, 1 / s.height); this.pass(this.mUp, T.up[i]); s = T.up[i]; }
      fx.tBloom.value = s.texture; fx.uBloomStr.value = L.bloom[0]; fx.uBloomPre.value.set(L.bloom[2], L.bloomKnee, L.bloomClamp, 0);   // [pr2]
    }
    this.mark('composite');
    // ---- composite, then sharpen (TAA) or FXAA to the screen
    fx.tScene.value = src.texture; fx.uTime.value = t; fx.uTone.value = L.tone;
    if (T.ldr) {
      this.pass(this.compMat(), T.ldr); this.mark('final');
      this.fxaaU.tDiffuse.value = T.ldr.texture; this.fxaaU.uSharp.value = (V.showroom && !V.photo ? Math.max(L.sharpen, 0.16) : L.sharpen) * (1 + (1 - this.scale) * 1.2);   // [aa] grows smoothly with the upscale (was a 1.5x jump below scale 1: every resolution step showed)
      const up = taa && r.upscaled;   // [render] the canvas has the screen's pixels: resample to them (viewport = the whole canvas)
      if (up) gl.setViewport(0, 0, r.outW / r.gl.getPixelRatio(), r.outH / r.gl.getPixelRatio());
      this.pass(up ? this.mUpscale : taa ? this.mSharp : this.mFxaa, null);
      if (up) gl.setViewport(0, 0, r.width, r.height);
    } else this.pass(this.compMat(), null);
    if (GPULOAD || (typeof window !== 'undefined' && window.__gpuload)) { this.mark('gpuload'); this.gpuLoad(); gl.setRenderTarget(null); }   // [perf] dev only
    this.mark(null);
    gl.autoClear = prevAuto;
    // ---- remember this frame for the next reprojection
    this.prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.prevPos.copy(pos); this.prevDir.copy(dir); this.prevFov = cam.fov; this.havePrev = true;
    cam.matrixWorld.decompose(_v1, this.prevQ, _v2); this.prevProj.copy(cam.projectionMatrix);
    if (C.on) C.prev.copy(C.cur);
    this.frameTimer(false);
  }

  // the two lamps that matter most on screen: their uv + view depth for the visibility test and the flare
  flareLamps(cam, pos) {
    const L = this.adU.uLampL.value, F = this.fx.uLampF.value, FC = this.fx.uLampFC.value, list = this.lamps;
    let n = 0;
    if (this.look.flareLamps > 0 && list.length) {
      const vp = _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), best = [];
      for (const l of list) {
        _v4.set(l.position.x, l.position.y, l.position.z, 1).applyMatrix4(vp); if (_v4.w <= 0.5) continue;
        const u = _v4.x / _v4.w * 0.5 + 0.5, v = _v4.y / _v4.w * 0.5 + 0.5; if (u < -0.05 || u > 1.05 || v < -0.05 || v > 1.05) continue;
        best.push({ l, u, v, w: _v4.w });
      }
      best.sort((a, b) => a.w - b.w);
      // [lights] the third nearest marks the edge: a lamp about to swap out of the two has already faded (no pop as they change)
      const cut = best.length > 2 ? best[2].w : Infinity;
      for (; n < 2 && n < best.length; n++) {
        const b = best[n], r = cut === Infinity ? 1 : Math.min(1, Math.max(0, (cut - b.w) / (0.3 * cut + 2))), k = Math.min(1, 60 / b.w) * r * r * (3 - 2 * r);   // nearer lamps glare more
        L[n].set(b.u, b.v, b.w, 1); F[n].set(b.u, b.v, 0, k); FC[n].copy(b.l.color);
      }
    }
    for (; n < 2; n++) { L[n].set(0, 0, 0, 0); F[n].set(0, 0, 0, 0); }
  }

  // nearest lamps to the camera feed the halo integral
  // [lights] with more lamps than slots, each halo is weighted by how far inside the nearest MAX_LAMPS it is: the one about to
  // leave the set (and the one entering it) sits at the edge at zero, so the set can change every frame without a halo popping
  // on or off. Lamps beyond the set are drawn by the far glow sprites (reflect.js).
  pickLamps(camPos, halosOn = true) {
    const U = this.ahU, list = this.lamps, n = list.length;
    if (n > MAX_LAMPS) { for (const l of list) l._d = l.position.distanceToSquared(camPos); list.sort((a, b) => a._d - b._d); }
    const cut = n > MAX_LAMPS ? Math.sqrt(list[MAX_LAMPS]._d) : Infinity;
    for (const l of this._hwSet || []) l._hw = 0;               // [lights] l._hw: this lamp's halo weight here (reflect.js draws 1 - it as a sprite halo)
    const hw = this._hwSet || (this._hwSet = []); hw.length = 0;
    for (let i = 0; i < MAX_LAMPS; i++) {
      const l = list[i];
      if (l) {
        let w = 1; if (cut !== Infinity) { const r = Math.min(1, Math.max(0, (cut - Math.sqrt(l._d)) / (0.3 * cut + 2))); w = r * r * (3 - 2 * r); }
        l._hw = halosOn && (this.look.halo || 0) > 0 ? w : 0; hw.push(l);
        U.uLamp.value[i].set(l.position.x, l.position.y, l.position.z, l.radius || 0.35); U.uLampCol.value[i].copy(l.color).multiplyScalar(w);
        const D = this.volU.uLampDir.value[i], d = l.dir; D.set(d ? d.x : 0, d ? d.y : -1, d ? d.z : 0, l.kind === 'neon' ? -1 : l.kind === 'flood' && d && d.y > -0.99 ? 0.6 : 0.3);   // [vollamp] aim and cone
      }
      else U.uLamp.value[i].set(0, 0, 0, 0);
    }
  }
}
