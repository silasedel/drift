// [clouds] Volumetric clouds for the photoreal pipeline (photoreal.js): a ray-marched cloud layer over the sky photo, and an
// optional low layer of valley fog / cloud sea that lies among the scenery (Karst Peaks), both from one pair of 3D noise
// textures in the manner of Horizon Zero Dawn's Nubis (Schneider 2015/2017, Hillaire 2016):
//   noise    128^3 Perlin-Worley + Worley fBm (the shape) and 32^3 Worley fBm (the erosion detail), made on the GPU once
//   shape    weather (coverage that varies over the sky) x height profile (flat bases, rounded tops, or a flat deck) x
//            the shape noise, then eroded by the detail noise (wispy at the base, billowing at the top); drifting on the wind
//   light    Beer-Lambert extinction along the view ray and toward the sun (6 cone-spaced taps), the powder effect, a dual-lobe
//            Henyey-Greenstein phase (a strong forward lobe: the silver lining toward the sun), three octaves of multiple
//            scattering (Wrenninge), sky ambient from the map's own sky photo (zenith on the tops, horizon + ground on the bases),
//            the baked terrain shadow on the low layer; the result fogged with the map's own air (atmos.js atFog)
//   cost     marched at 1/2 .. 1/3 of the internal resolution with a per-frame jitter, accumulated over frames in a reprojected
//            history (clamped to the current neighbourhood), then upsampled to full resolution guided by depth
//   low tier no march per frame: the same clouds baked once into a panorama (over a few frames) and laid over the sky pixels
// Composited after the TAA resolve, before exposure, motion blur and bloom (photoreal.js render). Off unless the map's look has
// `clouds` (looks_clouds.js). Nothing here touches the lighting of the map: the clouds are not in the environment map.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { ATMOS_GLSL } from '../run/atmos.js';

const VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const mk = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

// per tier: march resolution divisor, max primary steps, light taps, history blend (share of the new frame); low: baked panorama
export const CLOUD_TIERS = {
  low: { bake: 1 },
  medium: { div: 3, steps: 32, light: 4, lowSteps: 14, lowLight: 1, blend: 0.1 },
  mhigh: { div: 3, steps: 40, light: 5, lowSteps: 18, lowLight: 2, blend: 0.1 },
  high: { div: 3, steps: 48, light: 5, lowSteps: 28, lowLight: 3, blend: 0.12 },
  ultra: { div: 2, steps: 64, light: 6, lowSteps: 36, lowLight: 3, blend: 0.14 },
};

// ---- the noise volumes (tileable): shape RGBA = Perlin-Worley, Worley fBm at 4 / 8 / 16 cells; detail RGB = Worley fBm at 2 / 4 / 8
const NOISE_FS = /* glsl */`
  varying vec2 vUv; uniform float uZ, uSize; uniform int uKind;
  vec3 h33(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453123); }
  float worley(vec3 p, float P){ vec3 id = floor(p), f = fract(p); float d = 1e9;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z); vec3 r = o + h33(mod(id + o, P)) - f; d = min(d, dot(r, r)); }
    return sqrt(d); }
  float wfbm(vec3 u, float f){ return clamp((1.0 - worley(u * f, f)) * 0.625 + (1.0 - worley(u * f * 2.0, f * 2.0)) * 0.25 + (1.0 - worley(u * f * 4.0, f * 4.0)) * 0.125, 0.0, 1.0); }
  vec3 gr(vec3 c){ return normalize(h33(c) * 2.0 - 1.0 + 1e-4); }
  float perlin(vec3 p, float P){ vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = dot(gr(mod(i, P)), f), b = dot(gr(mod(i + vec3(1, 0, 0), P)), f - vec3(1, 0, 0)), c = dot(gr(mod(i + vec3(0, 1, 0), P)), f - vec3(0, 1, 0)), d = dot(gr(mod(i + vec3(1, 1, 0), P)), f - vec3(1, 1, 0));
    float e = dot(gr(mod(i + vec3(0, 0, 1), P)), f - vec3(0, 0, 1)), g = dot(gr(mod(i + vec3(1, 0, 1), P)), f - vec3(1, 0, 1)), h = dot(gr(mod(i + vec3(0, 1, 1), P)), f - vec3(0, 1, 1)), k = dot(gr(mod(i + vec3(1, 1, 1), P)), f - vec3(1, 1, 1));
    return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y), mix(mix(e, g, u.x), mix(h, k, u.x), u.y), u.z); }
  float pfbm(vec3 u, float f){ float s = 0.0, a = 1.0, t = 0.0; for (int i = 0; i < 5; i++) { s += a * perlin(u * f, f); t += a; f *= 2.0; a *= 0.5; } return s / t; }
  void main(){
    vec3 u = vec3(gl_FragCoord.xy / uSize, (uZ + 0.5) / uSize);
    if (uKind == 0) {
      float w = wfbm(u, 4.0), p = clamp(pfbm(u, 4.0) * 0.9 + 0.5, 0.0, 1.0);
      p = abs(p * 2.0 - 1.0); p = 1.0 - p;   // billowy Perlin
      float pw = clamp(w + p * (1.0 - w) - (1.0 - p) * 0.25, 0.0, 1.0);   // Perlin dilated by Worley
      gl_FragColor = vec4(pw, w, wfbm(u, 8.0), wfbm(u, 16.0));
    } else gl_FragColor = vec4(wfbm(u, 2.0), wfbm(u, 4.0), wfbm(u, 8.0), 1.0);
  }`;

const COMMON = /* glsl */`
  uniform sampler2D tDepth; uniform vec4 uProj; uniform mat4 uCamWorld; uniform vec3 uCamPos;
  float rawD(vec2 uv){ return texture2D(tDepth, uv).x; }
  float linD(float d){ return uProj.z * uProj.w / (uProj.w - d * (uProj.w - uProj.z)); }
  vec3 viewRay(vec2 uv){ return vec3((uv * 2.0 - 1.0) * uProj.xy, -1.0); }
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

// ---- the march (writes in-scattered light rgb, transmittance a)
const MARCH_FS = (atmos) => /* glsl */`
  varying vec2 vUv;
  ${COMMON}
  ${atmos}
  uniform highp sampler3D tShape, tDetail;
  uniform vec3 uSunDir, uSunL, uAmbTop, uAmbHor, uAmbBot;
  uniform vec4 uA0, uA1, uA2, uB0, uB1, uB2;   // layer: base, top, coverage, density | 1/shape m, 1/detail m, erosion, profile (0 deck .. 1 cumulus) | 1/weather m, coverage variance, extinction 1/m, ambient
  uniform vec4 uA3, uB3;                       // layer: fog strength on it, near clear (m), shadow from the terrain (0/1), wisps (bottom erosion)
  uniform vec4 uWind;                          // shape offset xz (m), detail offset xz (m)
  uniform vec4 uMarch;                         // max steps, light taps, max distance (m), frame
  uniform vec4 uLook;                          // forward g, back g, multiple scattering, powder
  uniform float uR;                            // planet radius (m)
  uniform vec3 uBakePos; uniform vec2 uFogCap; uniform float uBdR; uniform sampler2D tBd;   // the far scenery's coverage (occluders)
  uniform vec3 uLowM;   // the low layer's max steps, light taps, reach (m: past it the map's own air and bands carry the depth)
  uniform vec4 uCovFar;   // coverage added far off (sky, low), from / to (m, horizontal from the camera): valleys full of cloud into the distance   // the air laid over a layer is that of at most this many metres (sky, low)
  float remap(float x, float a, float b, float c, float d){ return c + (x - a) / (b - a) * (d - c); }
  float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }   // x 4 pi: isotropic = 1
  // altitude of a point (planet curvature from the camera's foot), and the ray's segment inside a shell between two altitudes
  float altAt(vec3 p, vec3 ro){ vec2 h = p.xz - ro.xz; return p.y + dot(h, h) / (2.0 * uR); }
  vec2 sph(float alt, float rdy, float h){ float b = (uR + alt) * rdy, c = (alt - h) * (2.0 * uR + alt + h), d = b * b - c;
    if (d < 0.0) return vec2(-1.0); d = sqrt(d); float q = -b - (b >= 0.0 ? d : -d); float t0 = q, t1 = c / q; return vec2(min(t0, t1), max(t0, t1)); }
  vec2 shell(float alt, float rdy, float h0, float h1){
    vec2 o = sph(alt, rdy, h1), i = sph(alt, rdy, h0);
    if (alt < h0) return vec2(i.y, o.y);
    if (alt < h1) return vec2(0.0, i.x > 0.0 ? min(o.y, i.x) : o.y);
    if (o.x < 0.0) return vec2(1.0, 0.0);
    return vec2(o.x, i.x > 0.0 ? min(o.y, i.x) : o.y);
  }
  // coverage at a point: the weather pattern drifting over the sky (two fetches; the light taps reuse their sample's)
  float weather(vec3 p, vec4 L0, vec4 L2, float cb){
    vec2 wq = (p.xz + uWind.xy * 0.35) * L2.x;
    float wn = texture(tShape, vec3(wq, 0.23)).g * 0.62 + texture(tShape, vec3(wq * 2.9 + 0.37, 0.61)).r * 0.38;
    wn = smoothstep(0.28, 0.72, wn);   // the full range: clear holes and thick banks, not an even grey
    return clamp(L0.z + cb + (wn - 0.5) * L2.y, 0.0, 1.0);
  }
  float den(vec3 p, float hf, float cov, vec4 L0, vec4 L1, vec4 L3, bool full){
    if (cov <= 0.0 || hf <= 0.0 || hf >= 1.0) return 0.0;
    float pr = L1.w;
    float hp = smoothstep(0.0, mix(0.22, 0.07, pr), hf) * (1.0 - smoothstep(mix(0.55, 0.15, pr), 1.0, hf));
    hp *= mix(1.0, mix(0.75, 1.0, smoothstep(0.0, 0.6, hf)), pr);   // cumulus: denser cores higher up, lighter bases
    vec4 s = texture(tShape, (p + vec3(uWind.x, 0.0, uWind.y)) * L1.x);
    float fb = s.g * 0.625 + s.b * 0.25 + s.a * 0.125;
    float b = remap(s.r, fb - 1.0, 1.0, 0.0, 1.0);
    b = clamp(remap(b * hp, 1.0 - cov, 1.0, 0.0, 1.0), 0.0, 1.0) * cov;
    if (b <= 0.0) return 0.0;
    if (full) {
      vec3 dq = (p + vec3(uWind.z, -hf * 40.0, uWind.w)) * L1.y;
      vec3 d = texture(tDetail, dq + (s.gba - 0.5) * 0.15).rgb;
      float df = d.r * 0.625 + d.g * 0.25 + d.b * 0.125;
      float m = mix(df, 1.0 - df, clamp(hf * L3.w, 0.0, 1.0));   // wispy (Worley) at the base, billowing (inverted) above
      b = clamp(remap(b, m * L1.z, 1.0, 0.0, 1.0), 0.0, 1.0);
    }
    return b * L0.w;
  }
  // march one layer; its light and transmittance are fogged at their mean distance, then laid behind what is in front.
  // Cost per step in cloud: weather 2 + shape 1 + detail 1 + one shape fetch per light tap + one up toward the sky
  void layer(vec3 ro, vec3 rd, float tScene, vec4 L0, vec4 L1, vec4 L2, vec4 L3, float steps, float lightN, float reach, float jit, float cosT, float cap, float cf, inout vec3 scat, inout float T){
    vec2 sg = shell(ro.y, rd.y, L0.x, L0.y);
    float t0 = max(sg.x, 0.0), t1 = min(min(sg.y, tScene), reach);
    if (t1 <= t0) return;
    float thick = L0.y - L0.x, len = t1 - t0;
    float n = clamp(ceil(len / (thick * 0.02 + 2.0)), 6.0, steps);
    float dt = len / n, t = t0 + dt * jit, ext = L2.z;
    float ph0 = mix(hg(cosT, uLook.x), hg(cosT, uLook.y), 0.3), ph1 = mix(hg(cosT, uLook.x * 0.5), hg(cosT, uLook.y * 0.5), 0.3), ph2 = mix(hg(cosT, uLook.x * 0.25), hg(cosT, uLook.y * 0.25), 0.3);
    float ls = max(thick * 0.035, 3.0), pwr = 0.6 + 0.4 * smoothstep(-0.2, 0.9, cosT);
    vec3 sl = vec3(0.0); float tl = 1.0, wsum = 0.0, wt = 0.0;
    int N = int(n), LN = int(lightN);
    for (int i = 0; i < 160; i++) {
      if (i >= N || tl < 0.02) break;
      vec3 p = ro + rd * t;
      float hf = (altAt(p, ro) - L0.x) / thick;
      float dn = 0.0, cov = 0.0;
      if (hf > 0.0 && hf < 1.0) {
        cov = weather(p, L0, L2, cf * smoothstep(uCovFar.z, uCovFar.w, length(p.xz - ro.xz)));
        dn = den(p, hf, cov, L0, L1, L3, true) * smoothstep(L3.y * 0.25, L3.y, t);
      }
      if (dn > 0.002) {
        // optical depth toward the sun: cone-spaced taps, each step twice the last
        float od = 0.0, dl = 0.0, sz = ls;
        for (int k = 0; k < 6; k++) {
          if (k >= LN) break;
          vec3 q = p + uSunDir * (dl + sz * 0.5); float qh = (altAt(q, ro) - L0.x) / thick;
          if (qh > 1.0) break;
          od += den(q, qh, cov, L0, L1, L3, false) * sz;
          dl += sz; sz *= 2.0;
        }
        od *= ext;
        float sun = (ph0 * exp(-od) + uLook.z * (0.5 * ph1 * exp(-od * 0.4) + 0.25 * ph2 * exp(-od * 0.16)));
        sun *= mix(1.0 - exp(-dn * uLook.w), 1.0, pwr);   // powder: dark sun-facing rims seen from the side / away
        #ifndef PANO
        if (L3.z > 0.5) sun *= mix(0.25, 1.0, atSunVis(p));   // the low layer lies in the mountains' shadow
        #endif
        // sky light: from above through the cloud over the point (one tap half way up), from the horizon and the ground below
        float up1 = (1.0 - hf) * thick;
        float odU = den(p + vec3(0.0, up1 * 0.5, 0.0), hf + (1.0 - hf) * 0.5, cov, L0, L1, L3, false) * up1 * ext;
        vec3 amb = (uAmbTop * mix(1.0, exp(-odU * 0.35), 0.7) * (0.6 + 0.4 * hf) + mix(uAmbBot, uAmbHor, 0.35 + 0.4 * hf) * mix(0.6, 0.3, hf)) * L2.w;
        amb *= mix(1.0, 0.85, clamp(dn * 0.7, 0.0, 1.0));
        vec3 Lr = uSunL * sun + amb;
        float a = 1.0 - exp(-dn * ext * dt);
        sl += tl * Lr * a; wsum += tl * a; wt += tl * a * t; tl *= 1.0 - a;
      }
      t += dt;
    }
    if (wsum <= 0.0) return;
    float tm = wt / wsum;
    #ifndef PANO
    vec4 f = atFog(ro + rd * min(tm, cap), ro);
    float fa = f.a * L3.x;
    sl = mix(sl, f.rgb * (1.0 - tl), fa);
    #endif
    float fade = 1.0 - smoothstep(reach * 0.55, reach, tm);   // the far layer thins into the horizon haze of the photo
    sl *= fade; tl = mix(1.0, tl, fade);
    scat += T * sl; T *= tl;
  }
  void main(){
    #ifdef PANO
      float az = (vUv.x - 0.5) * 6.2831853, el = mix(-0.08, 1.5707963, vUv.y);
      vec3 rd = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)), ro = uBakePos; float tScene = 1e9;
    #else
      float d = rawD(vUv); vec3 vr = viewRay(vUv);
      vec3 rd = normalize(mat3(uCamWorld) * vr), ro = uCamPos;
      float tScene = d >= 0.999999 ? 1e9 : linD(d) * length(vr);
    #endif
    #ifdef PANO
      float jit = 0.5;
    #else
      float jit = fract(ign(gl_FragCoord.xy + uMarch.w * vec2(5.588238, 3.141593)) + uMarch.w * 0.618034);
    #endif
    float cosT = dot(rd, uSunDir);
    vec3 scat = vec3(0.0); float T = 1.0;
    // the low layer lies in front of the painted far scenery's foot too (it stands in the cloud sea, 5.2 km out)
    #ifdef PANO
      float bd = 0.0;
    #else
      float bd = uBdR > 0.0 ? texture2D(tBd, vUv).a : 0.0;   // the far scenery stands in front of every sky cloud: they show only through its haze
    #endif
    if (uB0.w > 0.0) layer(ro, rd, tScene, uB0, uB1, uB2, uB3, uLowM.x, uLowM.y, uLowM.z, jit, cosT, uFogCap.y, uCovFar.y, scat, T);
    vec3 s0 = scat; float T0 = T;
    if (uA0.w > 0.0 && T > 0.02 && bd < 0.995) layer(ro, rd, tScene, uA0, uA1, uA2, uA3, uMarch.x, uMarch.y, uMarch.z, jit, cosT, uFogCap.x, uCovFar.x, scat, T);
    scat = mix(scat, s0, bd); T = mix(T, T0, bd);
    gl_FragColor = vec4(max(scat, vec3(0.0)), clamp(T, 0.0, 1.0));
  }`;

// ---- temporal accumulation at the march resolution
const TEMP_FS = /* glsl */`
  varying vec2 vUv;
  ${COMMON}
  uniform sampler2D tCur, tHist; uniform mat4 uPrevVP; uniform vec4 uT;   // blend, reset, texel x, y
  uniform vec2 uRep;                                                   // sky layer base altitude, low layer mid altitude
  void main(){
    vec4 c = texture2D(tCur, vUv);
    if (uT.y > 0.5) { gl_FragColor = c; return; }
    vec4 mn = c, mx = c;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue; vec4 s = texture2D(tCur, vUv + vec2(x, y) * uT.zw); mn = min(mn, s); mx = max(mx, s); }
    float d = rawD(vUv); vec3 vr = viewRay(vUv), rd = normalize(mat3(uCamWorld) * vr);
    float tr;
    if (d < 0.999999) tr = linD(d) * length(vr);
    else { float h = (rd.y > 0.0 ? uRep.x : uRep.y) - uCamPos.y; tr = clamp(h / (abs(rd.y) > 0.03 ? rd.y : sign(h) * 0.03 + 1e-6), 400.0, 30000.0); if (h * rd.y < 0.0) tr = 3000.0; }
    vec4 pc = uPrevVP * vec4(uCamPos + rd * tr, 1.0);
    vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
    if (pc.w <= 0.0 || puv.x < 0.0 || puv.y < 0.0 || puv.x > 1.0 || puv.y > 1.0) { gl_FragColor = c; return; }
    vec4 h = clamp(texture2D(tHist, puv), mn, mx);
    gl_FragColor = mix(h, c, uT.x);
  }`;

// ---- full-resolution composite: the cloud buffer upsampled with depth as the guide (or the baked panorama on the sky)
const APPLY_FS = /* glsl */`
  varying vec2 vUv;
  ${COMMON}
  uniform sampler2D tScene, tCloud; uniform vec2 uLow; uniform float uPano;
  void main(){
    vec4 c = texture2D(tScene, vUv);
    float d0 = rawD(vUv);
    vec4 cl;
    if (uPano > 0.5) {
      if (d0 < 0.999999) { gl_FragColor = c; return; }
      vec3 rd = normalize(mat3(uCamWorld) * viewRay(vUv));
      float el = asin(clamp(rd.y, -1.0, 1.0)), az = atan(rd.x, -rd.z);
      vec2 puv = vec2(fract(az / 6.2831853 + 0.5), (el + 0.08) / (1.5707963 + 0.08));
      if (puv.y < 0.0) { gl_FragColor = c; return; }
      cl = texture2D(tCloud, vec2(puv.x, min(puv.y, 0.999)));
    } else {
      float z = linD(d0);
      vec2 lp = vUv * uLow - 0.5, i = floor(lp), f = lp - i;
      vec4 acc = vec4(0.0); float ws = 0.0;
      for (int k = 0; k < 4; k++) {
        vec2 o = vec2(float(k - (k / 2) * 2), float(k / 2));
        vec2 uk = (i + o + 0.5) / uLow;
        float zk = linD(rawD(uk));
        float wb = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y);
        float w = (wb + 1e-3) / (1e-3 + abs(zk - z) / max(z, 1e-3) * 40.0 + 0.02);
        acc += texture2D(tCloud, uk) * w; ws += w;
      }
      cl = acc / ws;
    }
    gl_FragColor = vec4(c.rgb * cl.a + cl.rgb, c.a);
  }`;

const _m = new THREE.Matrix4(), _c = new THREE.Color(), _cc = new THREE.Color();

export class CloudLayer {
  constructor(pipe) {
    this.pipe = pipe; this.gl = pipe.gl; this.enabled = !(typeof location !== 'undefined' && /[?&]noclouds\b/.test(location.search)); this.cfg = null; this.sky = null;   // dev: ?noclouds
    this.quad = new FullScreenQuad(null);
    this.U = {
      tDepth: pipe.uDepth, uProj: pipe.uProj, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
      tShape: { value: null }, tDetail: { value: null },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunL: { value: new THREE.Vector3(1, 1, 1) },
      uAmbTop: { value: new THREE.Vector3(0.3, 0.4, 0.6) }, uAmbHor: { value: new THREE.Vector3(0.5, 0.55, 0.6) }, uAmbBot: { value: new THREE.Vector3(0.25, 0.25, 0.25) },
      uA0: { value: new THREE.Vector4() }, uA1: { value: new THREE.Vector4() }, uA2: { value: new THREE.Vector4() }, uA3: { value: new THREE.Vector4() },
      uB0: { value: new THREE.Vector4() }, uB1: { value: new THREE.Vector4() }, uB2: { value: new THREE.Vector4() }, uB3: { value: new THREE.Vector4() },
      uWind: { value: new THREE.Vector4() }, uMarch: { value: new THREE.Vector4(64, 6, 40000, 0) }, uLook: { value: new THREE.Vector4(0.8, -0.3, 0.6, 6) },
      uR: { value: 6.36e6 }, uBakePos: { value: new THREE.Vector3() }, uFogCap: { value: new THREE.Vector2(5000, 1e5) }, uCovFar: { value: new THREE.Vector4(0, 0, 1e5, 2e5) }, uBdR: { value: 0 }, tBd: { value: null }, uLowM: { value: new THREE.Vector3(32, 2, 6000) },
    };
    this.tU = { tDepth: pipe.uDepth, uProj: pipe.uProj, uCamWorld: this.U.uCamWorld, uCamPos: this.U.uCamPos, tCur: { value: null }, tHist: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uT: { value: new THREE.Vector4() }, uRep: { value: new THREE.Vector2(2000, 300) } };
    this.aU = { tDepth: pipe.uDepth, uProj: pipe.uProj, uCamWorld: this.U.uCamWorld, uCamPos: this.U.uCamPos, tScene: { value: null }, tCloud: { value: null }, uLow: { value: new THREE.Vector2(1, 1) }, uPano: { value: 0 } };
    this.mTemp = mk(TEMP_FS, this.tU); this.mApply = mk(APPLY_FS, this.aU);
    this.mMarch = null; this.mBake = null; this.T = null; this.hi = 0; this.frame = 0;
    this.wind = [0, 0, 0, 0]; this.prevVP = new THREE.Matrix4(); this.havePrev = false; this.prevPos = new THREE.Vector3(); this.prevDir = new THREE.Vector3();
    this._occ = []; this._occScene = null;
    this.lowOn = false; this.bands = null; this.ground = 0; this.skyKey = null; this.bakeStrip = -1; this.bakeKey = '';
  }
  // the map's look: env.clouds (see looks_clouds.js), or none
  set(env) {
    const c = env && env.clouds; this.cfg = c || null; this.env = env || {};
    const A = this.pipe.atmos && this.pipe.atmos.uniforms;
    // the Karst cloud bands of atmos.js: kept (and restored) where the volumetric low layer is not drawn
    const B = (env && env.bands) || []; this.bands = A && A.uAtBand ? [(B[0] || [0])[0], (B[1] || [0])[0]] : null;
    this.tier = null; this.havePrev = false; this.bakeKey = ''; this.skyKey = null;
  }
  active() { return !!(this.cfg && this.enabled && this.pipe.atmos); }
  info() { const c = this.cfg; return c ? { tier: this.tier, size: this.T ? [this.T.w, this.T.h] : null, lowOn: this.lowOn, ground: +this.ground.toFixed(1), sky: c.sky ? [c.sky.base, c.sky.top, c.sky.coverage] : null, low: c.low ? [c.low.base, c.low.top] : null, amb: this.U.uAmbTop.value.toArray().map((v) => +v.toFixed(3)), sunL: this.U.uSunL.value.toArray().map((v) => +v.toFixed(3)) } : null; }

  noise() {
    if (this.tShape) return;
    const gl = this.gl, mat = mk(NOISE_FS, { uZ: { value: 0 }, uSize: { value: 128 }, uKind: { value: 0 } });
    const make = (S, kind) => {
      const rt = new THREE.WebGL3DRenderTarget(S, S, S, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
      const tx = rt.texture; tx.wrapS = tx.wrapT = tx.wrapR = THREE.RepeatWrapping; tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.generateMipmaps = false;
      mat.uniforms.uSize.value = S; mat.uniforms.uKind.value = kind; this.quad.material = mat;
      const prev = gl.getRenderTarget();
      for (let z = 0; z < S; z++) { mat.uniforms.uZ.value = z; gl.setRenderTarget(rt, z); this.quad.render(gl); }
      gl.setRenderTarget(prev);
      return rt;
    };
    this.tShape = make(128, 0); this.tDetail = make(32, 1); mat.dispose();
    this.U.tShape.value = this.tShape.texture; this.U.tDetail.value = this.tDetail.texture;
  }

  // per-map parameters into the uniforms (layer vectors, light, ambient from the sky photo)
  configure(tierName) {
    const c = this.cfg, Q = CLOUD_TIERS[tierName] || CLOUD_TIERS.high, U = this.U;
    this.tier = tierName; this.Q = Q;
    this.ground = this.pipe.atmos.uniforms.uAtFog.value.z;   // the course's lowest point (level.setEnvironment)
    const lay = (L, v0, v1, v2, v3, rel) => {
      if (!L) { v0.set(0, 1, 0, 0); return; }
      const g = rel ? this.ground : 0;
      v0.set(L.base + g, L.top + g, L.coverage ?? 0.5, L.density ?? 1);
      v1.set(1 / (L.shape ?? 3000), 1 / (L.detail ?? 400), L.erosion ?? 0.35, L.profile ?? 1);
      v2.set(1 / (L.weather ?? 16000), L.covVar ?? 0.6, L.ext ?? 0.035, L.amb ?? 1);
      v3.set(L.fog ?? (L === c.sky ? 0.35 : 1), L.near ?? 0, L.shadow ? 1 : 0, L.wisp ?? 4);
    };
    lay(c.sky, U.uA0.value, U.uA1.value, U.uA2.value, U.uA3.value, c.sky && c.sky.rel !== false);
    this.lowOn = !!(c.low && !Q.bake);
    lay(this.lowOn ? c.low : null, U.uB0.value, U.uB1.value, U.uB2.value, U.uB3.value, c.low && c.low.rel);
    U.uLook.value.set(c.silver ?? 0.8, c.back ?? -0.25, c.ms ?? 0.85, c.powder ?? 6);
    const sm = c.stepsMul ?? 1, lm = c.lightMax ?? 6;   // a thin or dimly lit layer can take fewer steps / sun taps (Karst's overcast)
    U.uMarch.value.set(Math.max(8, Math.round((Q.steps || 96) * sm)), Math.min(lm, Q.light || 6), c.far ?? 42000, 0); U.uLowM.value.set(Math.max(8, Math.round((Q.lowSteps || 32) * sm)), Math.min(lm, Q.lowLight || 2), (c.low && c.low.reach) || 6000); U.uFogCap.value.set(c.fogCap ?? 3000, 1e5);
    { const f = c.covFar || [0, 0, 1e5, 2e5]; U.uCovFar.value.set(f[0], f[1], f[2], f[3]); }
    this.tU.uRep.value.set(U.uA0.value.x, this.lowOn ? (U.uB0.value.x + U.uB0.value.y) / 2 : U.uA0.value.x);
    // the Karst bands give way to the low layer (and come back on the tiers that do not march it)
    const A = this.pipe.atmos.uniforms;
    { const k = this.lowOn ? (c.bandKeep ?? 0) : 1; if (this.bands && A.uAtBand) { A.uAtBand.value.x = this.bands[0] * k; A.uAtBand2.value.x = this.bands[1] * k; } }   // c.bandKeep: share of the analytic bands kept under the low layer (their layered fade on the far pillars)
    this.mMarch && this.mMarch.dispose(); this.mMarch = null;
    this.havePrev = false; this.bakeKey = '';
  }
  // light: the sun as the level lights the ground (white Lambert = I / pi), ambient from the sky photo's own rows
  light() {
    const U = this.U, A = this.pipe.atmos.uniforms, c = this.cfg, s = this.pipe.sun;
    U.uSunDir.value.copy(A.uAtSunDir.value).normalize();
    const I = s ? s.intensity : 3; _c.copy(s ? s.color : _c.set(1, 1, 1));
    const k = I / Math.PI * (c.sun ?? 1); U.uSunL.value.set(_c.r * k, _c.g * k, _c.b * k);
    const su = this.sky && this.sky.uniforms, tex = su && su.uPanoMix.value > 0.5 ? su.uPano.value : null;
    const key = tex ? tex.uuid + ':' + su.uPanoGrade.value.x + ':' + su.uPanoLift.value : 'none';
    if (key === this.skyKey) return;
    this.skyKey = key;
    const amb = c.ambient || null;
    if (tex && tex.image && !amb) {
      try {
        const W = 64, H = 32, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true });
        x.drawImage(tex.image, 0, 0, W, H); const px = x.getImageData(0, 0, W, H).data, gain = 1.6 * (su.uPanoGrade.value.x || 1), lift = su.uPanoLift.value || 0;
        const band = (e0, e1) => { const o = [0, 0, 0]; let n = 0; for (let y = 0; y < H; y++) { const el = (0.5 - (y + 0.5) / H) * Math.PI - lift; if (el < e0 || el > e1) continue; for (let i = 0; i < W; i++) { const j = (y * W + i) * 4; for (let q = 0; q < 3; q++) o[q] += Math.pow(px[j + q] / 255, 2.2); n++; } } return o.map((v) => n ? v / n * gain : 0.3); };
        const top = band(0.5, 1.4), hor = band(0.0, 0.16), bot = band(-0.3, -0.02);
        // the horizon and the ground light the bases half desaturated (a desert's red haze would stain them brown)
        const grey = (c, k) => { const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; return c.map((v) => v + (l - v) * k); };
        const hz = grey(hor, 0.5), bt = grey(bot.map((v, i) => v * 0.55 + hor[i] * 0.25), 0.5);
        U.uAmbTop.value.set(...top); U.uAmbHor.value.set(...hz); U.uAmbBot.value.set(...bt);
      } catch (e) { /* tainted or not decoded yet: the defaults stay */ this.skyKey = null; }
    } else if (amb) { U.uAmbTop.value.set(...amb[0]); U.uAmbHor.value.set(...amb[1]); U.uAmbBot.value.set(...amb[2]); }
    const ag = c.ambGain ?? 1; if (ag !== 1) for (const v of [U.uAmbTop.value, U.uAmbHor.value, U.uAmbBot.value]) v.multiplyScalar(ag);
    this.bakeKey = '';
  }
  targets() {
    const P = this.pipe, Q = this.Q;
    if (Q.bake) {
      if (!this.pano) this.pano = new THREE.WebGLRenderTarget(1024, 352, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
      if (this.pano.texture.wrapS !== THREE.RepeatWrapping) { this.pano.texture.wrapS = THREE.RepeatWrapping; this.pano.texture.needsUpdate = true; }
    }
    const fw = P.w, fh = P.h, div = (this.cfg.div && this.cfg.div[this.tier]) || Q.div || 2, w = Math.max(8, Math.ceil(fw / div)), h = Math.max(8, Math.ceil(fh / div));
    if (this.T && this.T.w === w && this.T.h === h && this.T.fw === fw && this.T.fh === fh) return this.T;
    this.freeT();
    const hdr = (ww, hh, lin = true) => new THREE.WebGLRenderTarget(ww, hh, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: lin ? THREE.LinearFilter : THREE.NearestFilter, magFilter: lin ? THREE.LinearFilter : THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
    this.T = { w, h, fw, fh, cur: Q.bake ? null : hdr(w, h, false), hist: Q.bake ? [] : [hdr(w, h), hdr(w, h)], out: hdr(fw, fh, false), mask: Q.bake ? null : new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }) };
    this.havePrev = false;
    return this.T;
  }
  freeT() { const T = this.T; if (!T) return; for (const t of [T.cur, T.out, T.mask, ...T.hist]) t && t.dispose(); this.T = null; this.U.tBd.value = null; }
  march(bake) {
    const key = bake ? 'mBake' : 'mMarch';
    if (!this[key]) {
      const def = {}; if (bake) def.PANO = 1;
      const atmos = this.pipe.atmosGlsl || ATMOS_GLSL;
      this[key] = mk(MARCH_FS(atmos), { ...this.pipe.atmos.uniforms, ...this.U }, def);
    }
    return this[key];
  }
  pass(mat, target, tag) { const P = this.prof; if (P) this.profMark(tag || 'pass'); this.quad.material = mat; this.gl.setRenderTarget(target); this.quad.render(this.gl); if (P) this.profMark(null); }
  // dev: cl.prof = { } turns on GPU timer queries per pass; await cl.profRead() -> { march, temp, apply, occ } ms (averaged)
  profMark(tag) {
    const ctx = this.gl.getContext(), P = this.prof, ext = P.ext || (P.ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2')); if (!ext) return;
    if (P.open) { ctx.endQuery(ext.TIME_ELAPSED_EXT); P.open = false; }
    if (tag) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); P.open = true; (P.q || (P.q = [])).push([tag, q]); }
  }
  async profRead() {
    const ctx = this.gl.getContext(), P = this.prof; if (!P || !P.q) return null; const out = {}, n = {};
    for (let k = 0; k < 300 && P.q.some(([, q]) => !ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE)); k++) await new Promise((r) => setTimeout(r, 10));
    for (const [t, q] of P.q) { if (ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE)) { out[t] = (out[t] || 0) + ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6; n[t] = (n[t] || 0) + 1; } ctx.deleteQuery(q); }
    P.q = []; for (const t in out) out[t] = +(out[t] / n[t]).toFixed(3); return out;
  }

  // after the TAA resolve: returns the target with the clouds laid in (or null: nothing to do)
  render(src, cam, dt) {
    if (!this.active()) return null;
    const P = this.pipe, gl = this.gl, tierName = P.r.qualityName in CLOUD_TIERS ? P.r.qualityName : 'high';
    this.noise();
    if (this.tier !== tierName) this.configure(tierName);
    this.light();
    const c = this.cfg, U = this.U, T = this.targets(), Q = this.Q;
    if (!Q.bake) this.occluders(cam, T);
    // wind (integrated; wrapped at the noise period so the offsets keep their precision)
    { const w = c.wind || [6, 2], k = Math.min(dt || 0, 0.1), per = (c.sky && c.sky.shape) || 3000, dper = (c.sky && c.sky.detail) || 400, W = this.wind;
      W[0] = (W[0] + w[0] * k) % (per * 64); W[1] = (W[1] + w[1] * k) % (per * 64); W[2] = (W[2] + w[0] * k * 1.7) % (dper * 64); W[3] = (W[3] + w[1] * k * 1.7) % (dper * 64);
      U.uWind.value.set(W[0], W[1], W[2], W[3]); }
    cam.updateMatrixWorld();
    U.uCamWorld.value.copy(cam.matrixWorld); U.uCamPos.value.setFromMatrixPosition(cam.matrixWorld);
    this.frame++; U.uMarch.value.w = this.frame % 64;
    const prevRT = gl.getRenderTarget();
    if (Q.bake) {
      // low tier: the clouds once, from the start of the course, into a panorama (a strip per frame)
      const S = this.pano, sd = U.uSunDir.value, key = [sd.x.toFixed(3), sd.y.toFixed(3), this.skyKey, this.ground].join();
      if (this.bakeKey !== key) { this.bakeKey = key; this.bakeStrip = 0; U.uBakePos.value.copy(U.uCamPos.value); }
      if (this.bakeStrip >= 0 && this.bakeStrip < 4) {
        const m = this.march(true), sw = S.width / 4; S.scissorTest = true; S.scissor.set(this.bakeStrip * sw, 0, sw, S.height); S.viewport.set(0, 0, S.width, S.height);
        U.uMarch.value.w = 0; this.pass(m, S); S.scissorTest = false; this.bakeStrip++;
      }
      this.aU.tCloud.value = S.texture; this.aU.uPano.value = this.bakeStrip >= 4 ? 1 : 0;
      if (this.bakeStrip < 4) { gl.setRenderTarget(prevRT); return null; }
    } else {
      // camera cut? (teleport, new shot, sharp turn): the history starts over
      const pos = U.uCamPos.value, dir = _m.extractRotation(cam.matrixWorld).elements, fx = -dir[8], fy = -dir[9], fz = -dir[10];
      let cut = !this.havePrev || pos.distanceTo(this.prevPos) > 40 || fx * this.prevDir.x + fy * this.prevDir.y + fz * this.prevDir.z < 0.9;
      this.pass(this.march(false), T.cur, 'march');
      const a = T.hist[this.hi], b = T.hist[1 - this.hi];
      this.tU.tCur.value = T.cur.texture; this.tU.tHist.value = a.texture; this.tU.uPrevVP.value.copy(this.prevVP);
      this.tU.uT.value.set(Q.blend || 0.12, cut ? 1 : 0, 1 / T.w, 1 / T.h);
      this.pass(this.mTemp, b, 'temp'); this.hi = 1 - this.hi;
      this.aU.tCloud.value = b.texture; this.aU.uLow.value.set(T.w, T.h); this.aU.uPano.value = 0;
      this.prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.prevPos.copy(pos); this.prevDir.set(fx, fy, fz); this.havePrev = true;
    }
    this.aU.tScene.value = src.texture;
    this.pass(this.mApply, T.out, 'apply');
    gl.setRenderTarget(prevRT);
    return T.out;
  }
  // the painted far scenery (backdrop.js strips, 5.2 km out, drawn without depth) as a coverage mask at the march's size:
  // where it is solid the sky clouds stand behind it (the low cloud still lies in front of its foot); its soft, hazy upper
  // rows do not stop them (writing its depth cut the deck off along the strip's top edge)
  occluders(cam, T) {
    const P = this.pipe, scene = P.r.worldScene; if (!scene) return;
    if (this._occScene !== scene || (!this._occ.length && (this.frame % 90) === 0)) { this._occScene = scene; this._occ = []; scene.traverse((o) => { if (o.isMesh && o.name === 'Backdrop') this._occ.push(o); }); }
    this.U.uBdR.value = this._occ.length && T.mask ? 5200 : 0;   // backdrop.js R
    if (!this.U.uBdR.value) return;
    const gl = this.gl, ac = gl.autoClear, cc = gl.getClearColor(_cc), ca = gl.getClearAlpha();
    gl.autoClear = false; gl.setRenderTarget(T.mask); gl.setClearColor(0x000000, 0); gl.clear(true, false, false);
    for (const m of this._occ) {
      if (!m.visible || !m.parent) continue;
      const mat = m.material, dt = mat.depthTest; mat.depthTest = false;
      try { gl.render(m, cam); } finally { mat.depthTest = dt; }
    }
    gl.setClearColor(cc, ca); gl.autoClear = ac;
    this.U.tBd.value = T.mask.texture;
  }
  dispose() { this.freeT(); this.pano && this.pano.dispose(); this.tShape && this.tShape.dispose(); this.tDetail && this.tDetail.dispose(); this.mMarch && this.mMarch.dispose(); this.mBake && this.mBake.dispose(); }
}
