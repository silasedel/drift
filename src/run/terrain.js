// GPU-baked valley terrain.
//   1. path field   : the track is rasterised as a wide ribbon → per texel (lateral t, distance s, floor y)
//   2. height       : eroded mountains with the valley carved along the path (R32F) → read back for collisions
//   3. shadow       : "shadow altitude" map marched toward the sun → exact terrain shadows on everything
//   4. normal + AO  : RGBA8 (normal.xz, ao, macro noise)
//   5. masks        : RGBA8 (valley coord, forest density, wetness, curvature) → read back for scatter
// Rendered as a camera-centred clipmap displaced in the vertex shader.
import * as THREE from 'three';
import { getTexture } from '../core/texgen.js';
import { noiseTexture } from '../world/sky.js';
import { ATMOS, atmosInject } from './atmos.js';
import { ENV4_OFF } from '../drift/env4.js';   // [env4]

export const BIOME_DEFAULTS = {
  wallK: 2.2, wallRough: 15, micro: 1.5, floorBump: 5, riverDepth: 5,
  terraceH: 38, terraceLedge: 0.5,
  mtnFreq: 1 / 2600, mtnAmp: 620, mtnSeed: [0, 0],
  spireCell: 180, spireH: [70, 190], spireR: [12, 26],
  tree: { thresh: 0.42, slopeMax: 0.4, line: 340 },
  layers: { rock: 'cliff', ground: 'ground', cover: 'snow' },
  pal: { rock1: 0x8a8378, rock2: 0x6f6a62, rock3: 0xa39a8a, grnd1: 0x556b34, grnd2: 0x7a8442, cover: 0xf4f7ff, scree: 0x7b7466, wet: 0x3a3a34, forest: 0x1f3320 },
  rockLo: 0.3, rockHi: 0.5, coverAlt: 1e6, coverSoft: 80, coverSlope: 0.5, coverGloss: 0.5,
  strataScale: 0.035, strataAmt: 0.4, forestAmt: 0.6,
  tex: [0.022, 0.085, 0.045, 1.0],
};

const NOISE = /* glsl */`
  float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  vec3 noised(vec2 x){
    vec2 p = floor(x), f = fract(x);
    vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0), du = 30.0*f*f*(f*(f-2.0)+1.0);
    float a = hash12(p), b = hash12(p+vec2(1,0)), c = hash12(p+vec2(0,1)), d = hash12(p+vec2(1,1));
    return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));
  }
  const mat2 M2 = mat2(0.8,-0.6,0.6,0.8);
  float fbm(vec2 p, int oct){ float a = 0.0, b = 0.5, t = 0.0; for(int i=0;i<8;i++){ if(i>=oct) break; a += b*noised(p).x; t += b; b *= 0.5; p = M2*p*2.03; } return a/t; }
  float eroded(vec2 p){ float a = 0.0, b = 1.0; vec2 d = vec2(0.0); for(int i=0;i<11;i++){ vec3 n = noised(p); d += n.yz; a += b*n.x/(1.0+dot(d,d)); b *= 0.5; p = M2*p*2.0; } return a; }
  float ridged(vec2 p){ float a = 0.0, b = 0.5, t = 0.0; for(int i=0;i<5;i++){ float n = 1.0-abs(noised(p).x*2.0-1.0); a += b*n*n; t += b; b *= 0.5; p = M2*p*2.1; } return a/t; }
`;

// City / station blocks: a world-aligned grid of lots, each a stepped tower. Shared by the bake and the
// terrain fragment shader so facades can be shaded per building without any extra maps.
const CITY_GLSL = /* glsl */`
  uniform vec4 uCity;    // block size (m), street gap (m), min height, max height
  uniform vec4 uCity2;   // density, style (1 neon city, 2 station), origin x, origin z
  vec4 cityLot(vec2 wp, out float r3, out vec2 centre){
    float B = uCity.x; vec2 g = (wp - uCity2.zw) / B; vec2 id = floor(g); vec2 f = (g - id) * B;
    float r0 = hash12(id + 3.1);
    vec2 ls = vec2(B); vec2 lf = f; vec2 lid = id; vec2 lo = id * B;
    if (r0 < 0.38) { float k = floor(f.x / (B*0.5)); ls.x = B*0.5; lf.x = f.x - k*B*0.5; lid = id*2.0 + vec2(k, 0.37); lo.x += k*B*0.5; }
    else if (r0 < 0.72) { float k = floor(f.y / (B*0.5)); ls.y = B*0.5; lf.y = f.y - k*B*0.5; lid = id*2.0 + vec2(0.61, k); lo.y += k*B*0.5; }
    centre = uCity2.zw + lo + ls*0.5;
    float inset = min(min(lf.x, ls.x - lf.x), min(lf.y, ls.y - lf.y));
    r3 = hash12(lid + 41.3);
    return vec4(inset, min(ls.x, ls.y), hash12(lid + 7.7), hash12(lid + 19.3));
  }
  float cityHeightRel(vec4 L, float r3, float far01){
    if (r3 > uCity2.x) return 0.0;
    float tall = mix(uCity.z, uCity.w, pow(L.z, 2.4)) * mix(0.45, 1.0, far01);
    float g = uCity.y * 0.5;
    float h = step(g, L.x) * tall;
    h += step(g + L.y*0.16, L.x) * tall * 0.3 * step(0.4, L.w);
    h += step(L.y*0.36, L.x) * tall * 0.22 * step(0.72, L.w);
    return h;
  }
`;

const VALLEY = /* glsl */`
  uniform sampler2D tField; uniform sampler2D tParam;
  uniform vec2 uOrigin; uniform float uFieldCell; uniform float uFieldR; uniform float uBaseY;
  uniform vec2 uParam;   // ds between param texels, texel count
  uniform float uWarp; uniform float uLoop; uniform vec2 uEnds;
  // noise coordinate that runs along the course: wrapped onto a circle on a closed lap, so there is no scar where it closes
  vec2 alongP(float s, float k, float ox, float oy){
    if (uLoop > 0.0) { float a = s / uLoop * 6.2831853, r = uLoop * k / 6.2831853; return vec2(cos(a) * r + ox, sin(a) * r + oy); }
    return vec2(s * k + ox, oy);
  }
  struct Valley { float d; float t; float s; float x; float floorY; float w; float rim; float run; float rv; float dRiver; float ch; float far; vec4 P1; vec4 P2; vec4 P3; };
  vec4 fieldAt(vec2 wp){
    vec2 fp = (wp - uOrigin) / uFieldCell - 0.5;
    vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tField, 0) - 1;
    vec4 a = texelFetch(tField, clamp(i0, ivec2(0), mx), 0), b = texelFetch(tField, clamp(i0+ivec2(1,0), ivec2(0), mx), 0);
    vec4 c = texelFetch(tField, clamp(i0+ivec2(0,1), ivec2(0), mx), 0), d = texelFetch(tField, clamp(i0+ivec2(1,1), ivec2(0), mx), 0);
    vec4 r = mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
    vec4 n = a; if (abs(b.r) < abs(n.r)) n = b; if (abs(c.r) < abs(n.r)) n = c; if (abs(d.r) < abs(n.r)) n = d;
    float ds = max(max(abs(a.g-n.g), abs(b.g-n.g)), max(abs(c.g-n.g), abs(d.g-n.g)));
    if (ds > 300.0) return n;
    return r;
  }
  void params(float s, out vec4 P0, out vec4 P1, out vec4 P2){
    float f = clamp(s / uParam.x, 0.0, uParam.y - 1.001); int i = int(f); float fr = f - float(i);
    P0 = mix(texelFetch(tParam, ivec2(i,0), 0), texelFetch(tParam, ivec2(i+1,0), 0), fr);
    P1 = mix(texelFetch(tParam, ivec2(i,1), 0), texelFetch(tParam, ivec2(i+1,1), 0), fr);
    P2 = mix(texelFetch(tParam, ivec2(i,2), 0), texelFetch(tParam, ivec2(i+1,2), 0), fr);
  }
  vec4 param3(float s){ float f = clamp(s / uParam.x, 0.0, uParam.y - 1.001); int i = int(f); return mix(texelFetch(tParam, ivec2(i,3), 0), texelFetch(tParam, ivec2(i+1,3), 0), f - float(i)); }   // [td] dropL, dropR, cliffW, gap
  Valley valley(vec2 wp){
    Valley v; vec4 f = fieldAt(wp); vec4 P0, P1, P2; params(f.g, P0, P1, P2);
    v.t = f.r; v.s = f.g; v.d = abs(f.r);
    if (uEnds.y > 0.5) P2.z *= 1.0 - smoothstep(6.0, 50.0, max(-f.g, f.g - uEnds.x));      // no road bed past the ends of the course
    v.P1 = P1; v.P2 = P2; v.P3 = param3(f.g);
    v.far = smoothstep(uFieldR*0.6, uFieldR*0.97, v.d);
    v.floorY = mix(f.b, uBaseY, v.far);
    v.w = P0.x; v.rim = P0.y; v.run = P0.z; v.rv = P0.w;
    float wa = fbm(wp*0.0033 + 11.3, 4) - 0.5;
    float wb = fbm(wp*0.016 + 3.7, 3) - 0.5;
    float dd = v.d + (wa*(v.w*0.45 + 30.0) + wb*16.0) * uWarp;
    float side = sign(f.r) * 37.0;
    float sw = v.s + wa*260.0;                                   // slightly sheared so flutes are not perfectly radial
    float butt = (ridged(alongP(sw, 0.0042, side, 1.7)) - 0.5) * v.run * 0.34 + (fbm(alongP(sw, 0.017, side, 5.0), 3) - 0.5) * v.run * 0.16;
    float trib = smoothstep(0.80, 0.94, fbm(alongP(v.s, 0.0016, side*0.7, 9.3), 2) * 1.25);
    dd += butt * P2.x * smoothstep(v.w*0.5, v.w + v.run*0.3, v.d) - trib * uWarp * v.run * 0.55 * smoothstep(v.w*0.8, v.w*1.2, v.d);
    v.x = max(dd - v.w, 0.0) / v.run;
    v.dRiver = abs(f.r - P1.w + wb*v.rv*0.9*uWarp);
    v.ch = v.rv > 0.5 ? 1.0 - smoothstep(v.rv*0.55, v.rv*1.3, v.dRiver) : 0.0;
    return v;
  }
`;

// [isl] optional stratovolcano (biome.volcano, compiled in only with TG_VOLC): a concave cone whose foot follows the road
// all round (uVolR: radius of the foot per bearing), radial erosion gullies that branch on the way down, a crater with a
// breached rim, and a few parasitic cinder cones on the lower flanks.
const VOLC_FN = /* glsl */`
#ifdef TG_SINK
  uniform vec4 uSink, uSink2;   // [isl4] the baked field's bounds (x0, z0, x1, z1); the sea floor it sinks to, the width of the fall (m)
#endif
#ifdef TG_VOLC
  uniform vec4 uVolc;    // centre x, z, summit height above the foot (m), -
  uniform vec4 uVolc2;   // crater radius (share of the foot radius), crater depth (m), gully depth (m), profile exponent
  uniform float uVolR[64];
  float volcR(float a){ float f = (a / 6.2831853 + 0.5) * 64.0; float fl = floor(f); int i = int(fl); int i0 = i - (i / 64) * 64, i1 = (i + 1) - ((i + 1) / 64) * 64; return mix(uVolR[i0], uVolR[i1], f - fl); }
  #ifdef TG_VOLC_DEM
  uniform sampler2D tVolDem; uniform vec4 uVolD;   // [isl] real volcano heights (0..1); foot radius as a share of the model's half-width, rotation (rad)
  float demAt(vec2 q){
    ivec2 sz = textureSize(tVolDem, 0); vec2 fp = (q * 0.5 + 0.5) * vec2(sz) - 0.5; vec2 fl = floor(fp), f = fp - fl; ivec2 i0 = ivec2(fl), mx = sz - 1;
    float a = texelFetch(tVolDem, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tVolDem, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).r;
    float c = texelFetch(tVolDem, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).r, d = texelFetch(tVolDem, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).r;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
  #endif
  #ifdef TG_VOLC_E
  uniform sampler2D tVolE; uniform vec4 uVolE;   // [isl2] smooth road-height surface (Terrain._roadSurface): origin x, z, cell (m), -
  float volE(vec2 wp){
    vec2 fp = (wp - uVolE.xy) / uVolE.z; ivec2 sz = textureSize(tVolE, 0); fp = clamp(fp, vec2(0.0), vec2(sz) - 1.001);
    vec2 fl = floor(fp), f = fp - fl; ivec2 i0 = ivec2(fl); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(texelFetch(tVolE, i0, 0).r, texelFetch(tVolE, i0 + ivec2(1, 0), 0).r, f.x), mix(texelFetch(tVolE, i0 + ivec2(0, 1), 0).r, texelFetch(tVolE, i0 + ivec2(1, 1), 0).r, f.x), f.y);
  }
  #endif
  float smin1(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  float volcano(vec2 wp){
    vec2 d = wp - uVolc.xy; float r = length(d), a = atan(d.y, d.x); vec2 dir = d / max(r, 0.001);
    float R = volcR(a) * (1.0 + (fbm(dir * 2.6 + 7.0, 3) - 0.5) * 0.14);
    float u = r / R; if (u >= 1.0) return 0.0;
    float H = uVolc.z, p = uVolc2.w;
    #ifdef TG_VOLC_DEM
    float cs = cos(uVolD.y), sn = sin(uVolD.y); vec2 q = mat2(cs, sn, -sn, cs) * (dir * u) * uVolD.x;
    float h = H * demAt(q) * (1.0 - smoothstep(0.5, 1.0, u)) * (1.0 - smoothstep(0.86, 1.0, u));   // the real mountain, tapered into the foot so it meets the coast plain
    #else
    float h = H * pow(1.0 - u, p);
    #endif
    // gullies: V-shaped, deepest on the mid flanks; the finer set only starts lower down, where the slope gathers more water
    float wa = (fbm(dir * 3.3 + r * 0.0021, 3) - 0.5) * 5.5 + (fbm(wp * 0.0042 + 3.0, 3) - 0.5) * 3.0;
    float g1 = abs(sin(a * 19.0 + wa)), g2 = abs(sin(a * 47.0 + wa * 1.6 + 2.0)), g3 = abs(sin(a * 103.0 + wa * 2.3 + 5.0));
    float amp = 0.55 + 0.9 * fbm(dir * 6.0 + 21.0, 2);
    float env = smoothstep(uVolc2.x * 1.1, 0.3, u) * (1.0 - smoothstep(0.62, 0.97, u));
    float gul = (1.0 - g1) * 0.55 + (1.0 - g2) * 0.3 * smoothstep(0.25, 0.5, u) + (1.0 - g3) * 0.15 * smoothstep(0.4, 0.65, u);
    h -= uVolc2.z * amp * env * (gul - 0.35) * (0.4 + 0.6 * pow(1.0 - u, 0.6));
    // crater: a bowl under an uneven rim, breached on one side
    #ifndef TG_VOLC_DEM
    float uc = uVolc2.x * (1.0 + (fbm(dir * 2.2 + 3.0, 2) - 0.5) * 0.35);
    float rimH = H * pow(1.0 - uc, p);
    float bowl = rimH - uVolc2.y * (1.0 - pow(min(u / uc, 1.6), 2.2));
    h = smin1(h, bowl, 9.0);
    h -= uVolc2.y * 0.45 * smoothstep(0.55, 0.98, dot(dir, normalize(vec2(0.62, -0.78)))) * (1.0 - smoothstep(uc * 0.8, uc * 2.4, u));
    #endif
    // parasitic cinder cones
    for (int k = 0; k < 4; k++) {
      float ka = float(k) * 1.71 - 2.2, ku = 0.5 + 0.22 * fract(float(k) * 0.618 + 0.3);
      vec2 c = uVolc.xy + vec2(cos(ka), sin(ka)) * volcR(ka) * ku;
      float cr = 46.0 + 22.0 * fract(float(k) * 0.37), dc = length(wp - c) / cr;
      if (dc < 1.0) { float ch = (18.0 + 14.0 * fract(float(k) * 0.71)) * pow(1.0 - dc, 1.4) - 7.0 * (1.0 - smoothstep(0.0, 0.3, dc)); h += max(ch, 0.0); }
    }
    // blocky lava lumps, strongest low down where the flows ended
    h += (fbm(wp * 0.021 + 9.0, 4) - 0.5) * 7.0 * smoothstep(0.15, 0.6, u) * (1.0 - smoothstep(0.85, 1.0, u));
    return max(h, 0.0);
  }
#endif
`;
// [sak] optional mountainside (biome.side, compiled in only with TG_SIDE): the ground is a smooth slope surface solved on the
// CPU (Terrain._sideSurface: rises on the uphill side of every leg, falls away on the other, valleys and a coastal plain below)
// and the road is benched into it: a flat shoulder, a cut bank up to the slope, a fill bank or a rock face down to it. Track
// channels: dropL / dropR force a sheer face of at least that many metres on that side, bore (0..1) is a tunnel: vertical
// trench walls the width of the shell (the tunnel lining and the cap over it are drawn by the map's dressing).
const SIDE_FN = /* glsl */`
#ifdef TG_SIDE
  uniform sampler2D tSide; uniform vec4 uSideMap;   // origin x, z, cell (m), -
  uniform vec4 uSide2;   // cut bank slope (rise per m), fill bank slope, shoulder (m beyond the paved edge), slope detail (m)
  #ifdef TG_CRUMBLE
  uniform vec4 uSide3;   // [cc2] crumbling sea bluff: how far slumps bite into the brow (m), their spacing (m), talus apron (m), -
  #endif
  #ifdef TG_KVARY
  uniform sampler2D tKVary; uniform vec4 uKVary;   // [karstv6] the verge plan per station: rows 0 / 1 the t < 0 / t > 0 side: extra bench (m), cut slope x, fill slope x, foot wander (m); rows 2 / 3: rise (m), reach (m); ds, n
  vec4 kVary(float s, float t, int r0){ float f = clamp(s / uKVary.x, 0.0, uKVary.y - 1.001); int i = int(f), r = r0 + (t < 0.0 ? 0 : 1); return mix(texelFetch(tKVary, ivec2(i, r), 0), texelFetch(tKVary, ivec2(i + 1, r), 0), f - float(i)); }
  #endif
  float sideM(vec2 wp){
    vec2 fp = (wp - uSideMap.xy) / uSideMap.z; ivec2 sz = textureSize(tSide, 0); fp = clamp(fp, vec2(0.0), vec2(sz) - 1.001);
    vec2 fl = floor(fp), f = fp - fl; ivec2 i0 = ivec2(fl);
    float a = texelFetch(tSide, i0, 0).r, b = texelFetch(tSide, i0 + ivec2(1, 0), 0).r, c = texelFetch(tSide, i0 + ivec2(0, 1), 0).r, d = texelFetch(tSide, i0 + ivec2(1, 1), 0).r;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float heightSide(vec2 wp, Valley v){
    float M = sideM(wp);
    float open = smoothstep(v.P2.z + 6.0, v.P2.z + 60.0, v.d);
    // spurs and gullies running down the slope, lumps, and a fine break-up nearer the road
    float face = clamp(v.P1.x, 0.0, 1.0);   // [gapB] 'face' segments (the spires channel: side maps have none): stacked switchbacks on one even slope
    M += ((ridged(wp * 0.0042 + 3.0) - 0.45) * uSide2.w * open + (fbm(wp * 0.013 + 7.0, 4) - 0.5) * uSide2.w * 0.55 * open) * (1.0 - 0.85 * face) + (fbm(wp * 0.06 + 2.0, 3) - 0.5) * 1.6 * smoothstep(v.P2.z + 3.0, v.P2.z + 14.0, v.d);
    #ifdef TG_KVARY
    { vec4 kr = kVary(v.s, v.t, 2) * (1.0 - v.far); float kf = 1.0 - smoothstep(kr.y, kr.y * 2.0 + 1.0, v.d), kn = 0.75 + 0.5 * fbm(wp * 0.045 + 31.0, 3);   // [karstv6] the plan's rise: a wall that stands up, a bluff over an overhang; or a deeper fall
      if (kr.x > 0.0) M = max(M, v.floorY + kr.x * kf * kn); else if (kr.x < 0.0) M = min(M, v.floorY + kr.x * kf * kn); }
    #endif
    #ifdef TG_BENCHFLY
    float bench = v.P2.y;                                                      // [outback] side.benchFly: the bench width per position (the track's fly channel)
    #else
    float bench = uSide2.z;
    #endif
    #ifdef TG_KVARY
    vec4 kv = mix(vec4(0.0, 1.0, 1.0, 0.0), kVary(v.s, v.t, 0), 1.0 - v.far);
    bench += kv.x + kv.w * (fbm(wp * 0.11 + 23.0, 2) - 0.5) * 2.0;   // a wall's foot wanders in and out a little
    #endif
    float bore = v.P2.w, e0 = v.P2.z + mix(bench, 6.0, bore), x = max(v.d - e0, 0.0);   // the trench stands well clear of the tunnel shell (coarse clipmap rings must not poke through the lining)
    float dr = v.t < 0.0 ? v.P3.x : v.P3.y, cliff = smoothstep(0.5, 6.0, dr) * (1.0 - v.far);
    float kUp = mix(uSide2.x * (0.85 + 0.5 * fbm(wp * 0.02 + 5.0, 2)), 60.0, bore), kDn = mix(mix(uSide2.y, 4.5, cliff), 60.0, bore);
    #ifdef TG_KVARY
    kUp *= kv.y; kDn = mix(mix(uSide2.y * kv.z, 4.5, cliff), 60.0, bore);
    #endif
    kUp = mix(kUp, 0.52, face); kDn = mix(kDn, 0.52, face);   // [gapB] a face: the ramps off each leg meet the next leg's halfway, no benches and walls
    #ifdef TG_KVARY
    float fa = mix(2.0, 0.3, clamp(kVary(v.s, v.t, 2).z, 0.0, 1.0));   // [karstv9] the plan's rows 2 / 3 .z: a hard foot (an overhang's back wall: its roof needs the rock right behind it)
    float upL = (sqrt(x * x + fa * fa) - fa) * kUp;   // [karstv6] a rounded foot (over ~3 m): the steep walls' toe was a saw-tooth of cell triangles
    if (kv.y < 1.0) upL = min((sqrt(x * x + fa * fa) - fa) * kUp / max(kv.y, 0.05), 1.5 + x * kUp);   // a gentle slope starts behind a 1.5 m cut bank (no ramp for a sliding car to climb)
    float h = v.floorY + clamp(M - v.floorY, -x * kDn, upL);
    #else
    float h = v.floorY + clamp(M - v.floorY, -x * kDn, x * kUp);
    #endif
    #ifdef TG_BENCHFLY
    // [outback] an escarpment on the right of the road where the track's rough channel carries its height (m): a sandstone
    // cliff band a little way up the cut bank, its foot and lip wandering, ledges in the face
    if (v.P2.x > 0.1 && v.t > 0.0) {
      float c0 = 7.0 + 9.0 * fbm(wp * 0.012 + 3.0, 2), wv = 3.0 + 4.0 * fbm(wp * 0.04 + 1.0, 2);
      float kc = smoothstep(c0, c0 + wv, x), led = smoothstep(c0 + wv * 0.45, c0 + wv * 0.55, x) * 0.12;
      h += v.P2.x * (0.7 + 0.6 * fbm(wp * 0.008 + 7.0, 3)) * (kc * 0.88 + led) * (1.0 - v.far);
    }
    #endif
    float hNat = h;                                                            // [gapB] the ground before the cliff caps it (see below)
    if (cliff > 0.0) {                                                         // a sheer face of at least dr metres, then the slope below
      float cw = max(v.P3.z, 4.0), d2 = x + (fbm(wp * 0.05 + 61.0, 3) - 0.5) * 2.4;
      #ifdef TG_CRUMBLE
      // [cc2] a sea bluff never has a clean edge: slump scars bite back into the brow, rills notch it, and the top metre or
      // two is soft terrace sand rounded over the rock (a convex lip, then the sheer bedded face)
      float slump = pow(1.0 - abs(noised(wp / uSide3.y + 31.0).x * 2.0 - 1.0), 3.0), rill = pow(1.0 - abs(fbm(wp * 0.21 + 5.0, 2) * 2.0 - 1.0), 6.0);
      d2 += slump * uSide3.x + rill * 0.9 + (fbm(wp * 0.33 + 17.0, 2) - 0.5) * 0.8;
      // [gapE] uSide3.w: metres beyond the paved edge that stay solid ground (the guardrail's posts stand in it): the brow
      // and its slumps begin past it, easing in over 2.5 m
      if (uSide3.w > 0.0) d2 = min(d2, 0.3 + 40.0 * smoothstep(uSide3.w, uSide3.w + 2.5, v.d - v.P2.z));
      #endif
      float k = smoothstep(0.3, 0.3 + dr / 4.5, d2) * (1.0 - smoothstep(cw + dr * 1.5, cw + dr * 3.0, x));
      float crag = (ridged(wp * 0.07 + 7.0) - 0.5) * min(dr * 0.1, 3.0) * k * (1.0 - k) * 4.0;
      #ifdef TG_CRUMBLE
      k = mix(k, sqrt(k), 0.35 * smoothstep(0.0, 0.25, k) * (1.0 - smoothstep(0.25, 0.6, k)));          // rounded soft lip over the rock
      crag += (fbm(wp * 0.16 + 3.0, 3) - 0.5) * 2.2 * k * (1.0 - k) * 4.0;                                // blocky bedded face
      float apron = uSide3.z * smoothstep(0.85, 1.0, k) * (0.6 + 0.8 * fbm(wp * 0.09 + 2.0, 2));            // fallen blocks and sand at the foot
      h = min(h, v.floorY - dr * k * cliff + crag + apron * cliff);
      #else
      h = min(h, v.floorY - dr * k * cliff + crag);
      #endif
    }
    // [gapB] the cliff's cap (nothing above the road on the drop side) ends some way out instead of holding the ground at road
    // level wherever this leg is the nearest: past the foot of the face plus 30-110 m the natural slope comes back, with a
    // wandering edge. It used to stop only where another leg became the nearest one, so the hill rose there as one vertical
    // wall along a straight line (Coastal Cliffs: two sheer slabs either side of a flat by the bridge, "a perfect cut").
    if (cliff > 0.0) { float far0 = max(v.P3.z, 4.0) + dr * 3.0 + 30.0 + (fbm(wp * 0.012 + 44.0, 3) - 0.5) * 40.0; h = mix(h, max(h, hNat), smoothstep(far0, far0 + 80.0, x)); }
    if (v.P3.w > 0.01) { float gd = max(v.P3.x, v.P3.y) + (fbm(wp * 0.03 + 9.0, 3) - 0.5) * 8.0; h = mix(h, min(h, v.floorY - gd), v.P3.w * (1.0 - smoothstep(TG_GORGE0, TG_GORGE1, v.d)) * (1.0 - v.far)); }   // a gorge under a bridge
    if (uEnds.y > 0.5) h = mix(h, M, smoothstep(60.0, 300.0, max(-v.s, v.s - uEnds.x)));   // no bench along the path field's run-out past the ends
    h += (fbm(wp * 0.11 + 40.0, 3) - 0.5) * uWall.z * smoothstep(0.0, 4.0, x);
    if (v.P2.z > 0.1) h -= 0.3 * (1.0 - smoothstep(v.P2.z + 0.2, v.P2.z + 1.6, v.d));
    return h;
  }
#endif
`;
const HEIGHT_FN = CITY_GLSL + VOLC_FN + /* glsl */`
  uniform vec4 uWall;    // k, roughness, micro, floor bump
  uniform vec4 uDropSoft; // [vine2] opt-in (biome.dropSoft, x = 1 on): far edge of the dropped ground past the cliff foot (m), width of the roll back to the natural hills (m), drop depth over which the flattening fades in (m)
  uniform vec4 uTerr;    // terrace height, ledge fraction, river depth, rim far
  uniform vec4 uMtn;     // freq, amp, seed x, seed y
  uniform vec4 uSpire;   // cell, hmin, hmax, rmin
  uniform float uSpireR; // rmax
  uniform vec2 uMtnRamp; // valley coordinate where the mountains start to rise, and where they are at full height
  ${SIDE_FN}
  float heightOf(vec2 wp, Valley v){
    #ifdef TG_SIDE
    return heightSide(wp, v);
    #endif
    #ifdef TG_VOLC_E
    float fRoad = v.floorY;                                                    // [isl2] the road's own height: sea cliffs drop from it
    v.floorY = mix(v.floorY, volE(wp), smoothstep(v.P2.z + 2.5, v.P2.z + 12.0, v.d) * (1.0 - smoothstep(140.0, 260.0, v.d)));   // [isl2] legs at different heights: the ground between them is one smooth surface, not a step on the halfway line
    #endif
    float xc = clamp(v.x, 0.0, 1.0);
    float xt = xc*xc/(xc+0.05);                          // soft toe where wall meets floor
    float prof = 1.0 - pow(1.0 - min(xt, 1.0), uWall.x);
    float n1 = fbm(wp*0.0017 + 5.1, 3);
    float rim = mix(v.rim*(0.72+0.56*n1), uTerr.w, smoothstep(1.4, 4.0, v.x));
    float rel = prof * rim;
    // mountains beyond the rim
    float m = eroded(wp*uMtn.x + uMtn.zw);
    float mf = smoothstep(uMtnRamp.x, uMtnRamp.y, v.x);
    rel += uMtn.y * v.P1.z * m * mf;
    // wall roughness (buttresses, gullies)
    float rg = ridged(wp*0.0065 + 2.0);
    rel += (rg - 0.45) * uWall.y * 2.2 * v.P2.x * smoothstep(0.03, 0.4, v.x);
    rel += (fbm(wp*0.03, 4) - 0.5) * uWall.y * v.P2.x * smoothstep(0.0, 0.25, v.x);
    // stepped strata
    float terr = v.P1.y * smoothstep(0.02, 0.14, xc);
    if (terr > 0.001) {
      float T = uTerr.x * (0.7 + 0.6*fbm(wp*0.004 + 9.0, 2));
      float k = rel / T; float fk = fract(k);
      float st = (floor(k) + smoothstep(uTerr.y, 1.0 - uTerr.y*0.25, fk)) * T;
      rel = mix(rel, st, terr);
    }
    float h = v.floorY + rel;
    // valley floor: meadows + river channel
    float bank = smoothstep(0.0, 1.0, v.dRiver / (v.rv*2.5 + 1.0));
    float offRoad = v.P2.z > 0.1 ? smoothstep(v.P2.z + 1.0, v.P2.z + 7.0, v.d) : 1.0;
    h += (fbm(wp*0.011 + 17.0, 4) - 0.5) * uWall.w * bank * (1.0 - xc) * offRoad;
    if (v.P2.z > 0.1) h -= 0.3 * (1.0 - smoothstep(v.P2.z + 0.2, v.P2.z + 1.6, v.d));
    h -= v.ch * uTerr.z * (1.0 - smoothstep(0.0, 0.2, v.x));
    // rock towers standing on the valley floor
    if (v.P1.x > 0.01 && v.far < 0.5) {
      vec2 g = wp / uSpire.x; vec2 id = floor(g);
      for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
        vec2 c = id + vec2(float(i), float(j)); vec2 r2 = hash22(c + 3.3);
        if (hash12(c + 71.7) > v.P1.x) continue;
        vec2 p = (c + 0.2 + r2*0.6) * uSpire.x;
        float rad = mix(uSpire.w, uSpireR, hash12(c + 9.1));
        float hgt = mix(uSpire.y, uSpire.z, hash12(c + 23.5));
        float dist = length(wp - p) + (fbm(wp*0.05, 2) - 0.5) * rad * 0.7;
        float q = 1.0 - smoothstep(rad*0.45, rad*1.9, dist);     // flared base
        float shaft = 1.0 - smoothstep(rad*0.55, rad*0.95, dist);
        float cap = 1.0 - smoothstep(rad*0.75, rad*1.15, dist);
        float sp = q*q*hgt*0.22 + shaft*hgt*0.6 + cap*hgt*0.18*step(0.5, hash12(c + 51.0)) + shaft*hgt*0.18;
        float inside = 1.0 - smoothstep(v.w*0.75, v.w*1.05, v.d);
        float clearRiver = smoothstep(v.rv*1.2, v.rv*2.2 + 6.0, v.dRiver);
        h = max(h, v.floorY + sp*inside*clearRiver);
      }
    }
    h += (fbm(wp*0.11 + 40.0, 3) - 0.5) * uWall.z * smoothstep(0.0, 0.1, v.x + (1.0 - bank)*0.0) * offRoad;
    if (uCity.x > 0.0) {
      float r3; vec2 c; vec4 Lt = cityLot(wp, r3, c);
      vec4 fc = fieldAt(c); vec4 Q0, Q1, Q2; params(fc.g, Q0, Q1, Q2);
      float dc = abs(fc.r);
      if (dc > Q0.x * 0.6 + Lt.y * 0.5 && abs(fc.r - Q1.w) > Q0.w * 1.3 + Lt.y * 0.6) {
        float base = mix(fc.b, uBaseY, smoothstep(uFieldR*0.6, uFieldR*0.97, dc));
        float ch = cityHeightRel(Lt, r3, smoothstep(Q0.x, Q0.x + Q0.z, dc));
        if (ch > 0.0) h = max(h, base + 2.0 + ch);
      }
    }
    #ifdef TG_VOLC
    h += volcano(wp) * smoothstep(v.P2.z + 7.0, v.P2.z + 42.0, v.d);          // [isl] the island's stratovolcano, kept off every leg of the road
    #endif
    float dr = v.t < 0.0 ? v.P3.x : v.P3.y;                                    // [td] one-sided drop: flat to the shoulder, then a steep face down
    if (dr > 0.01) {
      float e0 = v.P2.z + 4.5, cw = max(v.P3.z, 4.0);
      float d2 = v.d + (fbm(wp*0.021 + 61.0, 3) - 0.5) * cw * 0.5;             // the cliff edge wanders, never inside the shoulder
      float k = max(smoothstep(e0 + cw*0.25, e0 + cw*1.25, d2), v.P3.w * smoothstep(0.0, 2.0, dr));
      float crag = (ridged(wp*0.045 + 7.0) - 0.5) * min(dr*0.12, 5.0) * k * (1.0 - k) * 4.0;
      #ifdef TG_VOLC_E
      h = mix(h, min(h, fRoad), k) - dr*k + crag - min(max(v.d - e0 - cw*1.25, 0.0) * 0.08, 6.0) * k;
      #else
      float hN0 = h;
      h = mix(h, min(h, v.floorY), k) - dr*k + crag - min(max(v.d - e0 - cw*1.25, 0.0) * 0.08, 6.0) * k;
      if (uDropSoft.x > 0.5) {
        // [vine2] soft drop (opt-in): the flattening follows the drop's depth instead of switching on at any drop at all (a
        // drop that ramped out still flattened everything to the road's height, and where it ended the hill came back as one
        // vertical face), and past the dropped strip the natural hills roll back in over a wide, wandering shoulder instead
        // of holding the ground flat out to wherever another leg became the nearest one
        float far0 = e0 + cw * 1.25 + uDropSoft.y + (fbm(wp * 0.011 + 23.0, 3) - 0.5) * uDropSoft.y * 0.8;
        float keep = smoothstep(0.0, uDropSoft.w, dr) * (1.0 - smoothstep(far0, far0 + uDropSoft.z, v.d));
        h = mix(hN0, h, keep);
      }
      #endif
    }
    #ifdef TG_SINK
    // [isl4] an island: whatever the field holds at its edge goes down under the sea before it gets there (the clipmap
    // repeats the edge out to the horizon: land at the edge became endless flats awash at sea level, fighting the water)
    { vec2 e2 = min(wp - uSink.xy, uSink.zw - wp); float de = min(e2.x, e2.y) + (fbm(wp * 0.006 + 13.0, 3) - 0.5) * uSink2.y * 0.6;
      h = mix(uSink2.x, h, smoothstep(uSink2.y * 0.15, uSink2.y, de)); }
    #endif
    return h;
  }
`;


// [tg] pass 2c of the bake (see Terrain.bake)
const SHAPE_FS = /* glsl */`
  uniform sampler2D tH, tHB; uniform float uOutCell; uniform vec4 uShA, uShB, uShC;
  #ifdef TG_LEDGE
  uniform vec4 uShD;   // [rr] tread share on gentle ground, tread share on steep walls, joint spacing (m), how far the riser jogs at a joint
  #endif
  #ifdef TG_RIBS
  uniform vec4 uShE;   // [gp] buttress relief (m, horizontal), buttress spacing (m), crag size (m), crag relief (m, horizontal)
  #endif
  // uShA: band height (m), grade of the wooded benches, share of a band's width that is bench, how much of the wall is banded at least (0..1)
  // uShB: metres the bands wander, dip of the beds, flute depth (m), flute spacing (m)
  // uShC: gully depth (m), grade where shaping starts, grade where it is complete, surface roughness (m)
  float hT(ivec2 p){ return texelFetch(tH, clamp(p, ivec2(0), textureSize(tH, 0) - 1), 0).r; }
  float hB(ivec2 p){ return texelFetch(tHB, clamp(p, ivec2(0), textureSize(tHB, 0) - 1), 0).r; }
  float smin(float a, float b, float e){ float h = max(e - abs(a - b), 0.0) / e; return min(a, b) - h * h * e * 0.25; }
  float smax(float a, float b, float e){ float h = max(e - abs(a - b), 0.0) / e; return max(a, b) + h * h * e * 0.25; }
  void main(){
    ivec2 p = ivec2(gl_FragCoord.xy); vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp);
    float h0 = hT(p);
    float w = v.P2.z > 0.1 ? smoothstep(v.P2.z + 8.0, v.P2.z + 19.0, v.d) : 1.0;
    if (v.rv > 0.5) w *= smoothstep(v.rv * 1.3 + 2.0, v.rv * 1.3 + 12.0, v.dRiver);
    if (w < 0.002) { gl_FragColor = vec4(h0, 0.0, 0.0, 1.0); return; }
    // everything below is built on a 5 m low-pass of the surface and from features several cells wide, so no edge can
    // follow the facets of the path field or alias on the height grid
    int g3 = int(max(1.0, floor(3.0 / uOutCell + 0.5)));
    float hb = hB(p);
    vec2 gr = vec2(hB(p + ivec2(g3, 0)) - hB(p - ivec2(g3, 0)), hB(p + ivec2(0, g3)) - hB(p - ivec2(0, g3))) / (2.0 * float(g3) * uOutCell);
    float g0 = length(gr);
    float steep = smoothstep(uShC.y, uShC.z, g0) * w;
    if (steep < 0.002) { gl_FragColor = vec4(h0, 0.0, 0.0, 1.0); return; }
    // bands of cliff over wooded talus slopes. They wander and dip (never level contour lines), fade in and out along
    // the wall, and give way to a rubble cone wherever a gully comes down.
    float wl = (fbm(wp * 0.0045 + 3.1, 3) - 0.5) * 2.0;
    float off = wl * uShB.x + dot(wp, vec2(0.7, 0.5)) * uShB.y;
    float rg = 1.0 - abs(noised(wp * 0.017 + 17.0).x * 2.0 - 1.0); float chute = rg * rg * rg;
    float banded = max(uShA.w, smoothstep(0.4, 0.64, fbm(wp * 0.0052 + 61.0, 3))) * (1.0 - smoothstep(0.3, 0.8, chute));
    banded *= mix(1.0 - smoothstep(1.1, 2.1, v.x), 1.0, uShA.w);        // the high faces behind the valley rim stay plain slopes (stacked bands read as stripes from afar)
    float T = uShA.x * (0.75 + 0.5 * fbm(wp * 0.0031 + 27.0, 2));
    #ifdef TG_LEDGE
    // [rr] canyon-country ledges (Red Rock): every bed is a near-level tread of talus and pavement ending in a short sheer
    // riser. On gentle ground the treads are broad and the risers steep (the stair-stepped benches of the Colorado Plateau),
    // on steep walls the faces take most of the height. The riser line jogs in and out along two sets of vertical joints.
    float k = (hb - uBaseY + off) / T + 64.0; float id = floor(k), f = k - id;
    vec2 jw = wp + vec2(fbm(wp * 0.02 + 8.0, 2), fbm(wp * 0.02 + 19.0, 2)) * 7.0;
    vec2 ja = vec2(dot(jw, vec2(0.866, 0.5)), dot(jw, vec2(-0.5, 0.866))) / uShD.z;           // joint sets ~N60E and N30W
    vec2 jc = floor(ja), jf = fract(ja); vec2 js = smoothstep(0.0, 0.12, jf) * (1.0 - smoothstep(0.88, 1.0, jf));
    float jog = mix(hash12(jc + id * 1.7) - 0.5, hash12(jc + vec2(0.5) + id * 1.7) - 0.5, 0.35) * js.x * js.y;
    float u = clamp(mix(uShD.x, uShD.y, smoothstep(0.25, 1.4, g0)) + (hash12(vec2(id, 7.3)) - 0.5) * 0.1 + jog * uShD.w, 0.3, 0.95);
    float q = mix(1.0, min(uShA.y / max(g0, 0.05), 1.0), banded);
    q = mix(q, 1.0, step(hash12(vec2(id, 4.1)), 0.3) * 0.8);          // about a third of the beds are slope-formers (shale): no ledge
    float S = (1.0 - u * q) / (1.0 - u), e = 0.035;
    float o = smax(f * q, u * q + (f - u) * S, e);
    o = smin(o, 1.0 - (1.0 - f) * q, e);
    o = smin(o, f * S, e) + e * 0.25;
    o += 0.09 * pow(smoothstep(u - 0.3, u + 0.01, f), 2.0) * (1.0 - smoothstep(u, 1.0, f)) * banded;   // talus wedge banked against the foot
    o -= 0.04 * (1.0 - js.x * js.y) * smoothstep(u, u + 0.05, f);                                     // joints notch the faces
    float h = (id + o - 64.0) * T - off + uBaseY;
    float face = smoothstep(u - 0.03, u + 0.03, f) * banded + (1.0 - banded) * 0.6;
    #else
    float k = (hb - uBaseY + off) / T + 64.0; float id = floor(k), f = k - id;
    float u = clamp(uShA.z + (hash12(vec2(id, 7.3)) - 0.5) * 0.3 + (fbm(wp * 0.013 + 5.0, 2) - 0.5) * 0.3, 0.3, 0.85);
    float q = mix(1.0, min(uShA.y / max(g0, 0.05), 1.0), banded);
    float S = (1.0 - u * q) / (1.0 - u), e = 0.14;
    float o = smax(f * q, u * q + (f - u) * S, e);            // rounded foot of the face
    o = smin(o, 1.0 - (1.0 - f) * q, e);                      // rounded brow, approaching the next bench
    o = smin(o, f * S, e) + e * 0.25;                         // ... and just past it
    float h = (id + o - 64.0) * T - off + uBaseY;
    float face = smoothstep(u - 0.1, u + 0.1, f) * banded + (1.0 - banded) * 0.6;
    #endif
    // flutes and buttresses on the faces, the gullies themselves, and broad lumps: all smooth and wider than 4 cells
    h += (fbm(wp / uShB.w + 4.0, 3) - 0.5) * 2.0 * uShB.z * face;
    h += (0.18 - chute) * uShC.x + (fbm(wp * 0.011 + 41.0, 3) - 0.5) * uShC.x * 1.4;
    h += (fbm(wp * 0.15 + 3.0, 2) - 0.5) * 2.0 * uShC.w * mix(0.35, 1.0, face);
    #ifdef TG_RIBS
    {
      // [gp] Glacier Pass: big walls are never planar. Buttresses and couloirs (domain-warped ridged noise, ~46 m apart)
      // with crags on them; offsets are horizontal metres (scaled by the grade), so a 70 deg wall
      // gets as much relief as a 40 deg one and its brow wanders. Fixed world axes (a frame turning with the local slope
      // swirled into marbling on the domes); calmer on the far walls, where the grid is coarse.
      float gk = clamp(g0, 0.6, 3.5) * (1.0 - 0.6 * smoothstep(260.0, 560.0, v.d));
      vec2 rp = (wp + vec2(fbm(wp * 0.006 + 2.0, 2), fbm(wp * 0.006 + 9.0, 2)) * 40.0) / uShE.y;
      float rb = 1.0 - abs(fbm(rp + 11.0, 3) * 2.0 - 1.0);
      h += (rb * rb - 0.4) * 2.0 * uShE.x * gk;
      h += (fbm(wp / uShE.z + 7.0, 3) - 0.5) * 2.0 * uShE.w * gk * (0.5 + rb);
    }
    #endif
    gl_FragColor = vec4(mix(h0, h, steep), 0.0, 0.0, 1.0);
  }
`;

// [tg] packs the layer photos into two texture arrays: (albedo rgb, roughness) sRGB and (normal xy, AO, height | metalness)
const SRGB_LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
function packLayers(layers, S, metalInH, aniso) {
  const L = layers.length, n4 = S * S * 4, A = new Uint8Array(n4 * L), Nn = new Uint8Array(n4 * L), mean = [], meanCol = [];
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const grab = (img) => { cx.setTransform(1, 0, 0, -1, 0, S); cx.drawImage(img, 0, 0, S, S); return cx.getImageData(0, 0, S, S).data; };   // row 0 = image bottom (v = 0)
  layers.forEach((ly, l) => {
    const c = grab(ly.col), a = grab(ly.arm), n = grab(ly.nrm), h = ly.h ? grab(ly.h) : null, o = l * n4; let sum = 0, sr = 0, sg = 0, sb = 0;
    for (let i = 0; i < n4; i += 4) {
      A[o + i] = c[i]; A[o + i + 1] = c[i + 1]; A[o + i + 2] = c[i + 2]; A[o + i + 3] = a[i + 1];
      Nn[o + i] = n[i]; Nn[o + i + 1] = n[i + 1]; Nn[o + i + 2] = a[i]; Nn[o + i + 3] = metalInH ? a[i + 2] : (h ? h[i] : a[i]);
      sr += SRGB_LIN[c[i]]; sg += SRGB_LIN[c[i + 1]]; sb += SRGB_LIN[c[i + 2]];
    }
    sum = sr * 0.2126 + sg * 0.7152 + sb * 0.0722;
    mean.push(sum / (S * S)); meanCol.push([sr / (S * S), sg / (S * S), sb / (S * S)]);
  });
  const mk = (data, srgb) => {
    const t = new THREE.DataArrayTexture(data, S, S, L);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
  };
  return { col: mk(A, true), nrm: mk(Nn, false), mean, meanCol };
}

const HSAMPLE = /* glsl */`
  uniform sampler2D tH; uniform float uCell;
  float hAt(vec2 wp){
    vec2 fp = (wp - uOrigin) / uCell - 0.5;
    vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tH, 0) - 1;
    float a = texelFetch(tH, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tH, clamp(i0+ivec2(1,0), ivec2(0), mx), 0).r;
    float c = texelFetch(tH, clamp(i0+ivec2(0,1), ivec2(0), mx), 0).r, d = texelFetch(tH, clamp(i0+ivec2(1,1), ivec2(0), mx), 0).r;
    return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
  }
`;

const FSQ_VS = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';

function floatRT(w, h, { type = THREE.FloatType, format = THREE.RGBAFormat, depth = false, linear = false, mips = false } = {}) {
  const f = linear ? THREE.LinearFilter : THREE.NearestFilter;
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type, format, depthBuffer: depth, magFilter: f, minFilter: mips ? THREE.LinearMipmapLinearFilter : f,
    generateMipmaps: mips, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
  });
  rt.texture.colorSpace = THREE.NoColorSpace;
  return rt;
}

function buildClipGeometry(cell, N, levels) {
  const pos = [], idx = [], starts = [];
  const add = (x, y, z) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  for (let L = 0; L < levels; L++) {
    starts.push(idx.length);
    const c = cell * (1 << L), h2 = N / 2, W = 2 * N + 1;
    const map = new Int32Array(W * W).fill(-1);
    const vert = (i, j) => { const k = (j + N) * W + (i + N); if (map[k] < 0) map[k] = add(i * c, 0, j * c); return map[k]; };
    const inHole = (i, j) => L > 0 && i >= -h2 && i < h2 && j >= -h2 && j < h2;
    const drop = c * 3 + 4;
    const skirt = (i0, j0, i1, j1) => {
      const a = vert(i0, j0), b = vert(i1, j1);
      const a2 = add(i0 * c, drop, j0 * c), b2 = add(i1 * c, drop, j1 * c);
      idx.push(a, a2, b, b, a2, b2);
    };
    for (let j = -N; j < N; j++) for (let i = -N; i < N; i++) {
      if (inHole(i, j)) continue;
      const a = vert(i, j), b = vert(i, j + 1), cc = vert(i + 1, j), d = vert(i + 1, j + 1);
      idx.push(a, b, cc, cc, b, d);
      if (i === -N) skirt(i, j, i, j + 1);
      if (i === N - 1) skirt(i + 1, j, i + 1, j + 1);
      if (j === -N) skirt(i, j, i + 1, j);
      if (j === N - 1) skirt(i, j + 1, i + 1, j + 1);
      if (L > 0) {
        if (inHole(i + 1, j)) skirt(i + 1, j, i + 1, j + 1);
        if (inHole(i - 1, j)) skirt(i, j, i, j + 1);
        if (inHole(i, j + 1)) skirt(i, j + 1, i + 1, j + 1);
        if (inHole(i, j - 1)) skirt(i, j, i + 1, j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const nrm = new Float32Array(pos.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); g.userData.levels = [...starts, idx.length];   // [split]
  return g;
}

// [split] The ground clipmap reaches all round the camera, so two thirds of its triangles (up to 360k, each vertex reading the
// height texture) were behind it in every pass. sectorDraws moves the outer rings into a mesh of their own whose index is
// sorted into SEC directions from the center, and draws only the arc a camera's frustum touches (the index is written twice
// in a row, so an arc across the seam is one range). The innermost ring, which the camera stands in, stays whole.
// range(cx, cz, half) gives the lowest and highest ground within half meters of a point.
const SEC = 48, DIRS = 16;
function sectorDraws(mesh, range) {
  const g0 = mesh.geometry, st = g0.userData.levels; if (!st || st.length < 3) return null;
  const I0 = g0.index.array, n0 = st[1], I = I0.subarray(n0), P = g0.attributes.position.array, T = I.length / 3, NL = st.length - 2, sec = new Uint8Array(T), cnt = new Uint32Array(SEC + 1);
  for (let t = 0; t < T; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const k = Math.min(SEC - 1, Math.floor((Math.atan2(P[a + 2] + P[b + 2] + P[c + 2], P[a] + P[b] + P[c]) / (Math.PI * 2) + 0.5) * SEC)); sec[t] = k; cnt[k + 1]++;
  }
  for (let k = 0; k < SEC; k++) cnt[k + 1] += cnt[k];
  const at = cnt.slice(), J = new Uint32Array(I.length * 2), dx = [], dz = [];
  for (let d = 0; d < DIRS; d++) { dx.push(Math.cos(d / DIRS * Math.PI * 2)); dz.push(Math.sin(d / DIRS * Math.PI * 2)); }
  // per ring and sector: the farthest vertices in 16 directions (its triangles lie inside their hull)
  const best = new Float32Array(NL * SEC * DIRS).fill(-Infinity), H = new Float32Array(NL * SEC * DIRS * 2), half = new Float32Array(NL), drop = new Float32Array(NL), used = new Uint8Array(NL * SEC);
  for (let t = 0, L = 0; t < T; t++) {
    while (n0 + t * 3 >= st[L + 2]) L++;
    const k = sec[t], o = at[k]++ * 3, w = (L * SEC + k) * DIRS; used[L * SEC + k] = 1;
    for (let q = 0; q < 3; q++) {
      const v = I[t * 3 + q], x = P[v * 3], z = P[v * 3 + 2]; J[o + q] = v; half[L] = Math.max(half[L], Math.abs(x), Math.abs(z)); drop[L] = Math.max(drop[L], P[v * 3 + 1]);
      for (let d = 0; d < DIRS; d++) { const s = x * dx[d] + z * dz[d]; if (s > best[w + d]) { best[w + d] = s; H[(w + d) * 2] = x; H[(w + d) * 2 + 1] = z; } }
    }
  }
  J.copyWithin(I.length, 0, I.length);
  const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.boundingSphere = g0.boundingSphere; g.setIndex(new THREE.BufferAttribute(J, 1));
  g0.setIndex(new THREE.BufferAttribute(I0.slice(0, n0), 1));
  const full = I.length, outer = new THREE.Mesh(g, mesh.material); g.setDrawRange(0, full);
  outer.name = (mesh.name || 'terrain') + ':outer'; outer.frustumCulled = false; outer.receiveShadow = mesh.receiveShadow; outer.castShadow = false; outer.renderOrder = mesh.renderOrder; outer.layers.mask = mesh.layers.mask; outer.userData = { ...mesh.userData };
  const F = new THREE.Frustum(), M = new THREE.Matrix4(), on = new Uint8Array(SEC), lo = new Float32Array(NL), hi = new Float32Array(NL); let rx = NaN, rz = NaN;
  const sees = (w, L, ox, oz) => {
    for (let p = 0; p < 6; p++) { const N = F.planes[p].normal, c = F.planes[p].constant + N.y * (N.y > 0 ? hi[L] : lo[L]) + N.x * ox + N.z * oz; let ins = false; for (let d = w; d < w + DIRS; d++) if (N.x * H[d * 2] + N.z * H[d * 2 + 1] + c > -1) { ins = true; break; } if (!ins) return false; }
    return true;
  };
  outer.onBeforeRender = (r, sc, cam) => {
    const e = outer.matrixWorld.elements, ox = e[12], oz = e[14];
    if (ox !== rx || oz !== rz) { rx = ox; rz = oz; for (let L = 0; L < NL; L++) { const R = range(ox, oz, half[L]); lo[L] = R[0] - drop[L] - 2; hi[L] = R[1] + 2; } }
    F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
    let any = 0; for (let k = 0; k < SEC; k++) { on[k] = 0; for (let L = NL - 1; L >= 0; L--) if (used[L * SEC + k] && sees((L * SEC + k) * DIRS, L, ox, oz)) { on[k] = 1; any++; break; } }
    if (!any || any === SEC) { g.setDrawRange(0, any ? full : 0); return; }
    let run = 0, len = 0, end = 0; for (let k = 0; k < SEC * 2; k++) { if (on[k % SEC]) run = 0; else if (++run > len && run <= SEC) { len = run; end = k + 1; } }   // the longest run of hidden sectors is left out
    const a = end % SEC, b = a + SEC - len; g.setDrawRange(cnt[a] * 3, (b <= SEC ? cnt[b] - cnt[a] : cnt[SEC] - cnt[a] + cnt[b - SEC]) * 3);
  };
  outer.onAfterRender = () => g.setDrawRange(0, full);
  mesh.add(outer); return outer;
}

export class Terrain {
  constructor(gl, track, biome, opts = {}) {
    this.gl = gl; this.track = track;
    this.biome = { ...BIOME_DEFAULTS, ...biome, pal: { ...BIOME_DEFAULTS.pal, ...(biome.pal || {}) }, tree: { ...BIOME_DEFAULTS.tree, ...(biome.tree || {}) }, layers: { ...BIOME_DEFAULTS.layers, ...(biome.layers || {}) } };
    this.sunDir = (opts.sunDir || new THREE.Vector3(0.4, 0.35, 0.5)).clone().normalize();
    const maxTexels = opts.maxTexels || 8e6;
    const margin = opts.margin || 1500;
    const b = track.bounds;
    const W = b.maxX - b.minX + margin * 2, D = b.maxZ - b.minZ + margin * 2;
    const maxDim = Math.min(gl.capabilities.maxTextureSizeHW || gl.capabilities.maxTextureSize, 8192);   // [stab] the hardware limit (renderer.js caps image uploads at 2048)
    let cell = Math.max(opts.cell || 4, Math.sqrt(W * D / maxTexels), W / maxDim, D / maxDim);
    cell = Math.ceil(cell * 4) / 4;
    this.cell = cell;
    this.nx = Math.ceil(W / cell / 4) * 4; this.nz = Math.ceil(D / cell / 2) * 2;
    this.ox = b.minX - margin; this.oz = b.minZ - margin;
    this.sx = this.nx * cell; this.sz = this.nz * cell;
    this.baseY = biome.baseY ?? (b.minY + b.maxY) / 2;   // [city2] a map can pin the far ground level (Night City: under its streets)
    this.fieldR = opts.fieldR || 1700; this.smoothFar = !!opts.smoothFar;
    this.edgeSink = opts.edgeSink || 0;   // [bgv2]
    this.margin = margin; this.extendEnds = opts.extendEnds ?? !!biome.ground;      // [tg] see the path field in bake()
    this.clipN = opts.clipN || 128; this.clipLevels = opts.clipLevels || 6;
    // [tg] shader tier for the layered photo ground: 0 low, 1 medium, 2 high / ultra (follows the level quality's clip size)
    this.tier = opts.tier ?? (this.clipN <= 80 ? 0 : this.clipN <= 104 ? 1 : 2);
    // tighter clipmap on the car-scale maps: at eye level most 1 m cells beyond ~90 m are thinner than a pixel and only cost fill
    if (biome.ground && !opts.keepClip) this.clipN = this.clipN >= 160 ? 128 : this.tier === 2 ? 96 : this.tier === 1 ? 80 : 64;
  }

  // ---------------------------------------------------------------- bake
  bake() {
    const gl = this.gl, tr = this.track, B = this.biome;
    const { nx, nz, cell, ox, oz } = this;
    const prevRT = gl.getRenderTarget(), prevTM = gl.toneMapping, prevAuto = gl.autoClear;
    const prevClear = gl.getClearColor(new THREE.Color()), prevAlpha = gl.getClearAlpha();
    gl.toneMapping = THREE.NoToneMapping; gl.autoClear = true;
    const scene = new THREE.Scene(), cam = new THREE.Camera();
    const tri = new THREE.Mesh(new THREE.BufferGeometry());
    tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.frustumCulled = false; scene.add(tri);
    const pass = (rt, fs, uniforms, defines) => {
      tri.material = new THREE.ShaderMaterial({ vertexShader: FSQ_VS, fragmentShader: fs, uniforms, defines: defines || {}, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
      gl.setRenderTarget(rt); gl.render(scene, cam); tri.material.dispose();
    };

    // --- 1. path field (half resolution)
    const fw = nx / 2, fh = nz / 2, fieldCell = cell * 2, R = this.fieldR;
    const fieldRT = floatRT(fw, fh, { depth: true });
    {
      const cols = [-1, -0.59, -0.31, -0.153, -0.076, -0.035, -0.015, 0, 0.015, 0.035, 0.076, 0.153, 0.31, 0.59, 1].map((k) => k * R);
      const step = Math.max(1, Math.round(Math.min(16, R / 100) / tr.ds)), C = cols.length;
      // stations along the path: the track samples, plus [tg] either a straight continuation past both ends (open courses:
      // the valley runs on to the edge of the map instead of stopping in a wall) or the closing span of a lap
      // A closed circuit (track.loop: the sample arrays hold the lap plus an overlap at both ends) contributes exactly one
      // lap, so the field has a single seam, and everything that varies along the course is periodic over the lap.
      const stn = [], last = tr.n - 1, lap = !!(tr.loop && tr.lapLength > 0);
      const iA = lap ? Math.round(tr.s0 / tr.ds) : 0, iB = lap ? Math.min(last, Math.round(tr.s1 / tr.ds)) : last;
      const PY = tr.pyT || tr.py;   // [isl-tube] track.pyT: the height the ground is built round (a road that dives under it keeps the ground at grade)
      for (let i = iA; i < iB; i += step) stn.push([tr.px[i], tr.pz[i], PY[i], tr.head[i], i * tr.ds, 0]);
      stn.push([tr.px[iB], tr.pz[iB], PY[iB], tr.head[iB], iB * tr.ds, 0]);
      const gap = Math.hypot(tr.px[iA] - tr.px[iB], tr.pz[iA] - tr.pz[iB]);
      this.loop = lap ? tr.lapLength : (tr.closed || gap < Math.max(6, tr.ds * 3)) ? last * tr.ds + gap : 0;
      this.ends = null;
      if (this.loop) { if (gap > 0.01) stn.push([tr.px[iA], tr.pz[iA], PY[iA], tr.head[iA], iB * tr.ds + gap, 0]); }
      else if (this.extendEnds) {
        const ext = this.margin * 2.2, dS = step * tr.ds, k = Math.min(last, Math.max(1, Math.round(30 / tr.ds)));
        const g0 = Math.max(-0.05, Math.min(0.05, (tr.py[k] - tr.py[0]) / (k * tr.ds))), g1 = Math.max(-0.05, Math.min(0.05, (tr.py[last] - tr.py[last - k]) / (k * tr.ds)));
        const pre = [], post = [];
        for (let d = dS; d <= ext; d += dS) {
          const h0 = tr.head[0], h1 = tr.head[last], pen = Math.min(d * 0.8, 220);     // the real course wins wherever the continuation would cut across it
          pre.unshift([tr.px[0] - Math.sin(h0) * d, tr.pz[0] - Math.cos(h0) * d, tr.py[0] - g0 * d, h0, -d, pen]);
          post.push([tr.px[last] + Math.sin(h1) * d, tr.pz[last] + Math.cos(h1) * d, tr.py[last] + g1 * d, h1, last * tr.ds + d, pen]);
        }
        stn.unshift(...pre); stn.push(...post);
        this.ends = { ext, g0, g1 };
      }
      const rows = stn.length;
      const pos = new Float32Array(rows * C * 3), dat = new Float32Array(rows * C * 3), ind = [];
      for (let r = 0; r < rows; r++) {
        const S = stn[r], rx = -Math.cos(S[3]), rz = Math.sin(S[3]);
        for (let c = 0; c < C; c++) {
          const o = (r * C + c) * 3, t = cols[c];
          pos[o] = S[0] + rx * t; pos[o + 1] = S[1] + rz * t; pos[o + 2] = Math.min(Math.abs(t) + S[5], R);
          dat[o] = t; dat[o + 1] = S[4]; dat[o + 2] = S[2];
        }
        if (r < rows - 1) for (let c = 0; c < C - 1; c++) { const a = r * C + c, b2 = a + 1, d = a + C, e = d + 1; ind.push(a, d, b2, b2, d, e); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aData', new THREE.BufferAttribute(dat, 3)); g.setIndex(ind);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: new THREE.Vector4(ox, oz, 1 / this.sx, 1 / this.sz) }, uR: { value: R } },
        vertexShader: 'attribute vec3 aData; varying vec3 vData; uniform vec4 uMap; uniform float uR; void main(){ vData = aData; vec2 uv = (position.xy - uMap.xy) * uMap.zw; gl_Position = vec4(uv*2.0-1.0, position.z/uR*1.8-0.95, 1.0); }',
        fragmentShader: 'varying vec3 vData; void main(){ gl_FragColor = vec4(vData, 1.0); }',
        side: THREE.DoubleSide, blending: THREE.NoBlending, depthTest: true, depthWrite: true,
      });
      const bg = new THREE.Mesh(tri.geometry, new THREE.ShaderMaterial({
        uniforms: { uFar: { value: new THREE.Vector3(R * 1.5, 0, this.baseY) } },
        vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.999, 1.0); }', fragmentShader: 'uniform vec3 uFar; void main(){ gl_FragColor = vec4(uFar, 1.0); }',
        blending: THREE.NoBlending,
      }));
      bg.frustumCulled = false;
      const ribbon = new THREE.Mesh(g, mat); ribbon.frustumCulled = false;
      const s2 = new THREE.Scene(); s2.add(bg); s2.add(ribbon);
      gl.setRenderTarget(fieldRT); gl.setClearColor(0x000000, 1); gl.clear(); gl.render(s2, cam);
      g.dispose(); mat.dispose(); bg.material.dispose();
    }

    // --- per-sample parameter texture
    const pN = Math.min(tr.n, 4096), pDs = tr.length / (pN - 1);
    const pData = new Float32Array(pN * 4 * 4);
    for (let i = 0; i < pN; i++) {
      const s = i * pDs, v = (k) => tr.val(k, s);
      pData.set([v('w'), v('rim'), v('run'), v('river')], i * 4);
      pData.set([v('spires'), v('terrace'), v('mamp'), tr.val('riverT', s)], (pN + i) * 4);
      const rwT = tr.rwT ? (() => { const [k, f] = tr._idx(s); return tr.rwT[k] + (tr.rwT[k + 1] - tr.rwT[k]) * f; })() : v('rw');   // [isl-tube] track.rwT: no road band in the ground over a tunnel
      pData.set([v('rough'), v('fly'), rwT, v('bore')], (2 * pN + i) * 4);   // [sak] bore: tunnel trench (TG_SIDE only)
      pData.set([v('dropL'), v('dropR'), v('cliffW'), v('gap')], (3 * pN + i) * 4);   // [td]
    }
    const pTex = new THREE.DataTexture(pData, pN, 4, THREE.RGBAFormat, THREE.FloatType); pTex.needsUpdate = true;

    const U = {
      tField: { value: fieldRT.texture }, tParam: { value: pTex }, uOrigin: { value: new THREE.Vector2(ox, oz) },
      uFieldCell: { value: fieldCell }, uFieldR: { value: R }, uBaseY: { value: this.baseY }, uParam: { value: new THREE.Vector2(pDs, pN) },
      uCell: { value: cell }, uOutCell: { value: cell }, uWarp: { value: B.warp ?? 1 },
      uLoop: { value: this.loop || 0 }, uEnds: { value: new THREE.Vector2(tr.length, this.ends ? 1 : 0) },
      uWall: { value: new THREE.Vector4(B.wallK, B.wallRough, B.micro, B.floorBump) },
      uDropSoft: { value: new THREE.Vector4(...(B.dropSoft || [0, 0, 0, 0])) },   // [vine2] off on every map that does not set it
      uTerr: { value: new THREE.Vector4(B.terraceH, B.terraceLedge, B.riverDepth, B.rimFar ?? 280) },
      uMtn: { value: new THREE.Vector4(B.mtnFreq, B.mtnAmp, B.mtnSeed[0], B.mtnSeed[1]) },
      uSpire: { value: new THREE.Vector4(B.spireCell, B.spireH[0], B.spireH[1], B.spireR[0]) }, uSpireR: { value: B.spireR[1] },
      uMtnRamp: { value: new THREE.Vector2(...(B.mtnRamp || [0.08, 1.6])) },
      tH: { value: null },
      uCity: { value: new THREE.Vector4(B.city ? B.city.block * cell : 0, B.city ? B.city.gap * cell : 0, B.city ? B.city.h[0] : 0, B.city ? B.city.h[1] : 0) },
      uCity2: { value: new THREE.Vector4(B.city ? B.city.density : 0, B.city ? B.city.style : 0, ox, oz) },
    };

    // --- [isl] volcano: centred on the lap, its foot kept `clear` metres inside the nearest road on every bearing
    let hDef = null;
    this.volcano = null;
    if (B.volcano && tr.loop) {
      const V = B.volcano, N = 64, iA = Math.round(tr.s0 / tr.ds), iB = Math.round(tr.s1 / tr.ds);
      let cx = 0, cz = 0, n = 0; for (let i = iA; i < iB; i += 2) { cx += tr.px[i]; cz += tr.pz[i]; n++; } cx /= n; cz /= n;
      cx += (V.shift || [0, 0])[0]; cz += (V.shift || [0, 0])[1];
      const Rm = new Float32Array(N).fill(1e9);
      for (let i = iA; i < iB; i++) { const dx = tr.px[i] - cx, dz = tr.pz[i] - cz, b = Math.min(N - 1, Math.floor((Math.atan2(dz, dx) / (Math.PI * 2) + 0.5) * N)); Rm[b] = Math.min(Rm[b], Math.hypot(dx, dz)); }
      const mn = Float32Array.from(Rm, (_, i) => Math.min(Rm[(i + N - 1) % N], Rm[i], Rm[(i + 1) % N]));
      const R = Float32Array.from(mn, (_, i) => { let a = 0, w = 0; for (let k = -3; k <= 3; k++) { const g = Math.exp(-k * k / 4); a += Math.min(mn[(i + k + N) % N], 2000) * g; w += g; } return Math.max(60, Math.min(a / w, mn[i]) - (V.clear ?? 30)); });
      U.uVolc = { value: new THREE.Vector4(cx, cz, V.h, 0) };
      U.uVolc2 = { value: new THREE.Vector4(V.crater ?? 0.09, V.craterDepth ?? 40, V.gully ?? 14, V.profile ?? 1.7) };
      U.uVolR = { value: Array.from(R) };
      hDef = { TG_VOLC: 1 };
      if (V.smoothRoad) { const E = this._roadSurface(tr, iA, iB, ox, oz, nx * cell, nz * cell); const et = new THREE.DataTexture(E.data, E.w, E.h, THREE.RedFormat, THREE.FloatType); et.needsUpdate = true;
        U.tVolE = { value: et }; U.uVolE = { value: new THREE.Vector4(ox, oz, E.cell, 0) }; hDef.TG_VOLC_E = 1; this._volETex = et; U.uKeepCliff = { value: 1 }; }   // [isl2]
      this.volcano = { x: cx, z: cz, R };
      if (B.sea && B.sinkEdge) { hDef.TG_SINK = 1; U.uSink = { value: new THREE.Vector4(ox, oz, ox + nx * cell, oz + nz * cell) }; U.uSink2 = { value: new THREE.Vector4(B.sinkEdge.floor ?? -30, B.sinkEdge.w ?? 180, 0, 0) }; }   // [isl4]
      { let ym = 0, k = 0; for (let i = iA; i < iB; i++) { ym += tr.py[i]; k++; } ym /= k; let qx = 0, qz = 0, qn = 0; const hi = [];   // [isl2] the climb: the stretch of lap well above the coast road
        for (let i = iA; i < iB; i += 2) if (tr.py[i] > ym + 7) { qx += tr.px[i]; qz += tr.pz[i]; qn++; hi.push(i); }
        if (qn) { qx /= qn; qz /= qn; let r = 0; for (const i of hi) r = Math.max(r, Math.hypot(tr.px[i] - qx, tr.pz[i] - qz)); this.volcano.climb = { x: qx, z: qz, r: r + 40, y: ym + 5 }; } }
      { const cg = (tr.tags || []).filter((g) => g.tag === 'canyon');   // [isl3] the lava flow round the canyon road cut: a capsule over its first and last sample
        if (cg.length) { const i0 = Math.round(Math.min(...cg.map((g) => g.s0)) / tr.ds), i1 = Math.round(Math.max(...cg.map((g) => g.s1)) / tr.ds), a = [tr.px[i0], tr.pz[i0]], b = [tr.px[i1], tr.pz[i1]];
          const ux = b[0] - a[0], uz = b[1] - a[1], L2 = ux * ux + uz * uz || 1; let r = 0;
          for (let i = i0; i <= i1; i++) { const f = Math.max(0, Math.min(1, ((tr.px[i] - a[0]) * ux + (tr.pz[i] - a[1]) * uz) / L2)); r = Math.max(r, Math.hypot(tr.px[i] - a[0] - ux * f, tr.pz[i] - a[1] - uz * f)); }
          this.volcano.lava = { a, b, r: r + 75 }; } }
      const D = V.demData;
      if (D && D.h && D.n) {
        const f = new Float32Array(D.n * D.n); for (let i = 0; i < f.length; i++) f[i] = D.h[i] / 65535;
        const dt = new THREE.DataTexture(f, D.n, D.n, THREE.RedFormat, THREE.FloatType); dt.needsUpdate = true;
        U.tVolDem = { value: dt }; U.uVolD = { value: new THREE.Vector4((V.footM ?? 4300) / D.radius, (V.turn ?? 0) * Math.PI / 180, 0, 0) };
        hDef.TG_VOLC_DEM = 1; this._demTex = dt;
        // the model's own crater (its pixel offset from the summit, V.craterPx) in world space, for the plume
        if (V.craterPx) { const qx = V.craterPx[0] / (D.n / 2), qz = V.craterPx[1] / (D.n / 2), k = U.uVolD.value.x, a0 = U.uVolD.value.y, c0 = Math.cos(a0), s0 = Math.sin(a0);
          const ux = (c0 * qx + s0 * qz) / k, uz = (c0 * qz - s0 * qx) / k, br = Math.atan2(uz, ux), bi = (br / (Math.PI * 2) + 0.5) * N, i0 = Math.floor(bi) % N, Rb = R[i0] + (R[(i0 + 1) % N] - R[i0]) * (bi - Math.floor(bi));
          this.volcano.crater = { x: cx + ux * Rb, z: cz + uz * Rb }; }
      }
    }
    // --- [sak] mountainside: the slope surface the road is benched into (see SIDE_FN)
    if (B.side) {
      const S = B.side.surface ? B.side.surface(this, B.side) : this._sideSurface(B.side);   // [karst] a map's own surface
      const st = new THREE.DataTexture(S.data, S.w, S.h, THREE.RedFormat, THREE.FloatType); st.needsUpdate = true;
      U.tSide = { value: st }; U.uSideMap = { value: new THREE.Vector4(S.ox, S.oz, S.cell, 0) };
      U.uSide2 = { value: new THREE.Vector4(B.side.cut ?? 1.1, B.side.fill ?? 0.9, B.side.shoulder ?? 2.2, B.side.detail ?? 14) };
      hDef = { ...(hDef || {}), TG_SIDE: 1, TG_GORGE0: (B.side.gorge ? B.side.gorge[0] : 30).toFixed(1), TG_GORGE1: (B.side.gorge ? B.side.gorge[1] : 90).toFixed(1) }; this._sideTex = st; this.side = S;   // [highland] side.gorge: how far from the road a bridge's gorge reaches (Highland Pass: a narrow burn gully, not a 90 m pit)
      if (B.side.benchFly) hDef.TG_BENCHFLY = 1;   // [outback]
      if (B.side.vary) {   // [karstv6] a map's verge plan (karst_terrain.js karstVerge): bench, cut and fill slopes per side and station
        const K = B.side.vary(this, B.side, S), kt = new THREE.DataTexture(K.data, K.tw, K.data.length / (K.tw * 4), THREE.RGBAFormat, THREE.FloatType); kt.needsUpdate = true;
        U.tKVary = { value: kt }; U.uKVary = { value: new THREE.Vector4(K.tds, K.tw, 0, 0) }; hDef.TG_KVARY = 1; this.kVerge = K; this._kvTex = kt; }
      if (B.side.crumble) { U.uSide3 = { value: new THREE.Vector4(...B.side.crumble) }; hDef.TG_CRUMBLE = 1; }   // [cc2] coastal bluff brow
    }
    // --- 2. height (R32F)
    let hRT = floatRT(nx, nz, { format: THREE.RedFormat });
    pass(hRT, NOISE + VALLEY + HEIGHT_FN + /* glsl */`
      uniform float uOutCell;
      void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp); gl_FragColor = vec4(heightOf(wp, v), 0.0, 0.0, 1.0); }`, U, hDef);
    U.tH.value = hRT.texture;
    // --- 2b. (road maps) smooth the ground away from the road: at car scale the path field's facets show up as
    //         saw-teeth along every steep edge; the photo textures carry the fine detail instead
    if (this.smoothFar) {
      const h2 = floatRT(nx, nz, { format: THREE.RedFormat });
      pass(h2, NOISE + VALLEY + /* glsl */`uniform sampler2D tH; uniform float uOutCell; uniform float uKeepCliff;
        void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp); ivec2 p = ivec2(gl_FragCoord.xy); ivec2 mx = textureSize(tH, 0) - 1;
          float h0 = texelFetch(tH, p, 0).r; float w = smoothstep(v.P2.z + 7.0, v.P2.z + 26.0, v.d);
          w *= 1.0 - uKeepCliff * 0.85 * smoothstep(18.0, 36.0, v.t < 0.0 ? v.P3.x : v.P3.y) * (1.0 - smoothstep(60.0, 110.0, v.d));   // [isl2] the high sea cliffs keep their face
          if (w < 0.002) { gl_FragColor = vec4(h0, 0.0, 0.0, 1.0); return; }
          float acc = 0.0, tot = 0.0;
          for (int j = -5; j <= 5; j++) for (int i = -5; i <= 5; i++) { float g = exp(-float(i*i + j*j) / 13.0); acc += texelFetch(tH, clamp(p + ivec2(i, j) * 2, ivec2(0), mx), 0).r * g; tot += g; }
          gl_FragColor = vec4(mix(h0, acc / tot, w), 0.0, 0.0, 1.0); }`, U);
      hRT.dispose(); hRT = h2; U.tH.value = hRT.texture;
    }

    // --- 2c. [tg] car-scale rock: cliff bands with benches, ledges, joint blocks and erosion chutes, built in world space on a
    //         low-passed copy of the surface so nothing follows the facets of the path field. The road zone is left alone.
    if (B.shape) {
      const S = B.shape, st = Math.max(1, Math.round(1.6 / cell));
      const hbA = floatRT(nx, nz, { format: THREE.RedFormat }), hbB = floatRT(nx, nz, { format: THREE.RedFormat });
      const BLUR = /* glsl */`uniform sampler2D tH; uniform ivec2 uDir;
        void main(){ ivec2 p = ivec2(gl_FragCoord.xy); ivec2 mx = textureSize(tH, 0) - 1; float acc = 0.0, tot = 0.0;
          for (int i = -5; i <= 5; i++) { float g = exp(-float(i * i) / 12.0); acc += texelFetch(tH, clamp(p + uDir * i, ivec2(0), mx), 0).r * g; tot += g; }
          gl_FragColor = vec4(acc / tot, 0.0, 0.0, 1.0); }`;
      pass(hbA, BLUR, { tH: U.tH, uDir: { value: new THREE.Vector2(st, 0) } });
      pass(hbB, BLUR, { tH: { value: hbA.texture }, uDir: { value: new THREE.Vector2(0, st) } });
      const h3 = floatRT(nx, nz, { format: THREE.RedFormat });
      pass(h3, NOISE + VALLEY + SHAPE_FS, { ...U, tHB: { value: hbB.texture },
        uShA: { value: new THREE.Vector4(S.band, S.benchGrade, S.benchShare, S.banded) }, uShB: { value: new THREE.Vector4(S.warp, S.tilt, S.flute, S.fluteGap) },
        uShC: { value: new THREE.Vector4(S.gully, S.steepLo, S.steepHi, S.rough) },
        uShD: { value: new THREE.Vector4(...(S.ledge || [0, 0, 1, 0])) }, uShE: { value: new THREE.Vector4(...(S.ribs || [0, 1, 1, 0])) } },
        S.ledge || S.ribs ? { ...(S.ledge ? { TG_LEDGE: 1 } : {}), ...(S.ribs ? { TG_RIBS: 1 } : {}) } : undefined);   // [rr] ledge mode: Red Rock only; [gp] ribs: Glacier Pass
      // a last 3x3 binomial over what was reshaped: nothing sharper than two cells is left for the mesh to alias on
      pass(hbA, /* glsl */`uniform sampler2D tH, tA, tB;
        void main(){ ivec2 p = ivec2(gl_FragCoord.xy); ivec2 mx = textureSize(tA, 0) - 1; float acc = 0.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) acc += texelFetch(tA, clamp(p + ivec2(i, j), ivec2(0), mx), 0).r * float((2 - abs(i)) * (2 - abs(j)));
          float a = texelFetch(tA, p, 0).r; float changed = clamp(abs(a - texelFetch(tB, p, 0).r) * 2.0, 0.0, 1.0);
          gl_FragColor = vec4(mix(a, acc / 16.0, changed * 0.8), 0.0, 0.0, 1.0); }`, { tA: { value: h3.texture }, tB: U.tH });
      hRT.dispose(); h3.dispose(); hbB.dispose(); hRT = hbA; U.tH.value = hRT.texture;
    }

    // --- 2c'. [isl5] biome.roadCap { slope, shoulder, reach }: the ground never stands above the road. Every leg of the course
    //         caps the ground round it: 0.3 m under the tarmac across the road, rising 0.2 m per metre over the shoulder and
    //         `slope` m per metre beyond it (a cut face). Where a leg passes over another (a spiral's overpass) the lower one
    //         cuts its way through under the deck, and no hillside pokes up through a road or z-fights with it anywhere.
    if (B.roadCap) {
      const C = B.roadCap, slope = C.slope ?? 4, sh = C.shoulder ?? 1.6, reach = C.reach ?? 40, cap = new Float32Array(nx * nz).fill(1e9);
      const rwA = tr.ch.rw, bkA = tr.ch.bank, step = cell * 0.5, PY = tr.pyT || tr.py;   // [isl-tube] (a tunnel under the ground caps nothing)
      for (let i = 0; i < tr.n - 1; i++) {
        const rw = rwA[i]; if (!(rw > 0)) continue;
        const sub = Math.max(1, Math.ceil(tr.ds / step)), bk = Math.abs(Math.tan(bkA ? bkA[i] : 0));
        for (let u = 0; u < sub; u++) {
          const f = u / sub, x0 = tr.px[i] + (tr.px[i + 1] - tr.px[i]) * f, z0 = tr.pz[i] + (tr.pz[i + 1] - tr.pz[i]) * f, y0 = PY[i] + (PY[i + 1] - PY[i]) * f, h = tr.head[i];
          const nxv = Math.cos(h), nzv = -Math.sin(h), T = rw + sh + reach;
          for (let t = -T; t <= T; t += step) {
            const a = Math.abs(t), y = y0 - 0.3 - a * bk + (a <= rw ? 0 : a <= rw + sh ? (a - rw) * 0.2 : sh * 0.2 + (a - rw - sh) * slope);
            const gi = Math.round((x0 + nxv * t - ox) / cell - 0.5), gj = Math.round((z0 + nzv * t - oz) / cell - 0.5);
            if (gi < 0 || gj < 0 || gi >= nx || gj >= nz) continue;
            const k = gj * nx + gi; if (y < cap[k]) cap[k] = y;
          }
        }
      }
      for (const H of tr.holes || []) if (H.t0 != null && H.depth) for (let i = H.i0 - 1; i <= H.i1 + 1; i++) for (let u = 0; u < 4; u++) {   // [isl5] a pit between the lanes (the chasm): the ground falls away under it
        const f = u / 4, x0 = tr.px[i] + (tr.px[i + 1] - tr.px[i]) * f, z0 = tr.pz[i] + (tr.pz[i + 1] - tr.pz[i]) * f, h = tr.head[i], nxv = Math.cos(h), nzv = -Math.sin(h);
        const hw = H.half ? H.half((i + f) * tr.ds) : 0, ta = H.half ? (hw > 0 ? -hw - 1.5 : 1e9) : H.t0 - 0.6, tb = H.half ? hw + 1.5 : H.t1 + 0.6;   // [lava2] the lens's own width (+1.5 m under the broken edge), not its widest across the whole length: the ends dug a 6.5 m trench along the outside of the road
        for (let t = ta; t <= tb; t += step) { const gi = Math.round((x0 + nxv * t - ox) / cell - 0.5), gj = Math.round((z0 + nzv * t - oz) / cell - 0.5); if (gi < 0 || gj < 0 || gi >= nx || gj >= nz) continue; const k = gj * nx + gi, y = tr.py[i] - H.depth; if (y < cap[k]) cap[k] = y; }
      }
      const ct = new THREE.DataTexture(cap, nx, nz, THREE.RedFormat, THREE.FloatType); ct.needsUpdate = true;
      const hc = floatRT(nx, nz, { format: THREE.RedFormat });
      pass(hc, 'uniform sampler2D tH, tC; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); gl_FragColor = vec4(min(texelFetch(tH, p, 0).r, texelFetch(tC, p, 0).r), 0.0, 0.0, 1.0); }', { tH: U.tH, tC: { value: ct } });
      hRT.dispose(); hRT = hc; U.tH.value = hRT.texture; ct.dispose();
      this.roadCapped = true;
    }
    // --- 2c''. [isl-tube] biome.terrainEdit(terrain, { tr, ox, oz, cell, nx, nz }) -> { i0, j0, w, h, data: Float32Array(w * h * 4) } or
    //          null: a map's own ground work over a block of cells (i0, j0 its first cell), per cell (floor, cap, target, weight):
    //          h = mix(clamp(h, floor, cap), target, weight) (Volcano Island: the tunnel's open cuts, the trough the glass tube lies in)
    if (B.terrainEdit) {
      const E = B.terrainEdit(this, { tr, ox, oz, cell, nx, nz });
      if (E && E.w > 0 && E.h > 0) {
        const et = new THREE.DataTexture(E.data, E.w, E.h, THREE.RGBAFormat, THREE.FloatType); et.needsUpdate = true;
        const he = floatRT(nx, nz, { format: THREE.RedFormat });
        pass(he, `uniform sampler2D tH, tE; uniform ivec2 uE0;
          void main(){ ivec2 p = ivec2(gl_FragCoord.xy); float h = texelFetch(tH, p, 0).r; ivec2 q = p - uE0, sz = textureSize(tE, 0);
            if (q.x >= 0 && q.y >= 0 && q.x < sz.x && q.y < sz.y) { vec4 e = texelFetch(tE, q, 0); h = mix(clamp(h, e.x, e.y), e.z, e.w); }
            gl_FragColor = vec4(h, 0.0, 0.0, 1.0); }`, { tH: U.tH, tE: { value: et }, uE0: { value: new THREE.Vector2(E.i0, E.j0) } });
        hRT.dispose(); hRT = he; U.tH.value = hRT.texture; et.dispose();
      }
    }
    // --- 2d. [tg] mip chain of the heights: far clipmap rings read an area average instead of point samples, so ledges
    //         soften with distance rather than turning into zig-zags (needs filterable float textures; skipped without)
    this.hMips = 0;
    if (B.ground && gl.extensions.has('OES_texture_float_linear')) {
      const hm = new THREE.WebGLRenderTarget(nx, nz, { type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestMipmapNearestFilter, generateMipmaps: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
      hm.texture.colorSpace = THREE.NoColorSpace;
      pass(hm, 'uniform sampler2D tH; void main(){ gl_FragColor = vec4(texelFetch(tH, ivec2(gl_FragCoord.xy), 0).r, 0.0, 0.0, 1.0); }', { tH: U.tH });
      hRT.dispose(); hRT = hm; U.tH = { value: hRT.texture }; this.hMips = Math.min(this.clipLevels - 1, Math.floor(Math.log2(Math.min(nx, nz))) - 2);
    }

    // --- readback (4 heights packed per RGBA32F texel)
    {
      const w4 = nx / 4, rowsPer = 256;
      const strip = floatRT(w4, rowsPer);
      const buf = new Float32Array(w4 * rowsPer * 4);
      this.heights = new Float32Array(nx * nz);
      const uRow = { value: 0 };
      for (let r0 = 0; r0 < nz; r0 += rowsPer) {
        uRow.value = r0;
        pass(strip, /* glsl */`uniform sampler2D tH; uniform int uRow;
          void main(){ ivec2 p = ivec2(int(gl_FragCoord.x)*4, int(gl_FragCoord.y) + uRow); ivec2 mx = textureSize(tH,0)-1;
            gl_FragColor = vec4(texelFetch(tH, min(p, mx), 0).r, texelFetch(tH, min(p+ivec2(1,0), mx), 0).r, texelFetch(tH, min(p+ivec2(2,0), mx), 0).r, texelFetch(tH, min(p+ivec2(3,0), mx), 0).r); }`,
          { tH: U.tH, uRow });
        const rows = Math.min(rowsPer, nz - r0);
        gl.readRenderTargetPixels(strip, 0, 0, w4, rows, buf);
        this.heights.set(buf.subarray(0, rows * nx), r0 * nx);
      }
      strip.dispose();
    }
    if (this.volcano) { let top = -1e9, rim = 0; const Vo = this.volcano, r0 = Math.min(...Vo.R) * 0.3; for (let z = -r0; z <= r0; z += 3) for (let x = -r0; x <= r0; x += 3) { const y = this.height(Vo.x + x, Vo.z + z); if (y > top) { top = y; rim = Math.hypot(x, z); } } Vo.top = top; Vo.rimR = rim; Vo.floor = this.height(Vo.x, Vo.z); }   // [isl] summit (crater rim) for the plume and the dressing

    // --- 3. shadow altitude (half res, R16F, linear)
    const L = this.sunDir, lxz = Math.hypot(L.x, L.z);
    const sRT = floatRT(nx / 2, nz / 2, { type: THREE.HalfFloatType, format: THREE.RedFormat, linear: true });
    pass(sRT, /* glsl */`uniform vec2 uOrigin; ${HSAMPLE} uniform float uOutCell; uniform vec2 uDir; uniform float uTan; uniform float uBaseY;
      void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; float S = -1e5; float tt = uCell*1.5;
        for (int i=0;i<150;i++){ float hh = hAt(wp + uDir*tt); S = max(S, hh - tt*uTan); tt += uCell*(1.0 + float(i)*0.05); }
        gl_FragColor = vec4(S - uBaseY, 0.0, 0.0, 1.0); }`,
      { ...U, uOutCell: { value: cell * 2 }, uDir: { value: new THREE.Vector2(L.x / lxz, L.z / lxz) }, uTan: { value: L.y / lxz } });

    // --- 4. normal + AO + macro noise (RGBA8, mips)
    const nRT = floatRT(nx, nz, { type: THREE.UnsignedByteType, linear: true, mips: true });
    nRT.texture.anisotropy = 4;
    pass(nRT, NOISE + /* glsl */`uniform vec2 uOrigin; ${HSAMPLE}
      void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uCell; float h = hAt(wp);
        float hl = hAt(wp - vec2(uCell,0.0)), hr = hAt(wp + vec2(uCell,0.0)), hd = hAt(wp - vec2(0.0,uCell)), hu = hAt(wp + vec2(0.0,uCell));
        vec3 n = normalize(vec3(hl - hr, 2.0*uCell, hd - hu));
        float occ = 0.0;
        for (int k=0;k<8;k++){ float a = float(k)*0.7853982 + 0.3; vec2 dir = vec2(cos(a), sin(a)); float mx = 0.0;
          for (int j=0;j<5;j++){ float r = uCell*(1.5 + float(j*j)*2.6); mx = max(mx, (hAt(wp + dir*r) - h) / r); }
          occ += mx / sqrt(1.0 + mx*mx); }
        float ao = clamp(1.0 - occ/8.0*1.25, 0.0, 1.0);
        gl_FragColor = vec4(n.xz*0.5+0.5, ao, fbm(wp*0.0013 + 1.7, 4)); }`, U);

    // --- 4b. [tg] cliffness: how much of the surrounding ~8 m is steep face. Keeps trees and turf off the narrow ledges
    //          inside a cliff band while wide benches stay green.
    let cRT = null;
    if (B.ground) {
      const slRT = floatRT(nx / 2, nz / 2, { type: THREE.UnsignedByteType, linear: true });
      pass(slRT, /* glsl */`uniform vec2 uOrigin; ${HSAMPLE} uniform float uOutCell;
        void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; float e = max(uCell, 1.5);
          vec2 g = vec2(hAt(wp + vec2(e,0.0)) - hAt(wp - vec2(e,0.0)), hAt(wp + vec2(0.0,e)) - hAt(wp - vec2(0.0,e))) / (2.0 * e);
          gl_FragColor = vec4(smoothstep(0.75, 1.5, length(g)), 0.0, 0.0, 1.0); }`, { ...U, uOutCell: { value: cell * 2 } });
      cRT = floatRT(nx / 2, nz / 2, { type: THREE.UnsignedByteType, linear: true });
      pass(cRT, /* glsl */`uniform sampler2D tS; uniform float uStep;
        void main(){ ivec2 p = ivec2(gl_FragCoord.xy); ivec2 mx = textureSize(tS, 0) - 1; float acc = 0.0, tot = 0.0;
          for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { float g = exp(-float(i*i + j*j) / 5.0); acc += texelFetch(tS, clamp(p + ivec2(vec2(float(i), float(j)) * uStep), ivec2(0), mx), 0).r * g; tot += g; }
          gl_FragColor = vec4(acc / tot, 0.0, 0.0, 1.0); }`, { tS: { value: slRT.texture }, uStep: { value: Math.max(1, 1.6 / cell) } });
      slRT.dispose();
    }
    U.tCliff = { value: cRT ? cRT.texture : null };

    // --- 5. masks (half res RGBA8)
    const mRT = floatRT(nx / 2, nz / 2, { type: THREE.UnsignedByteType, linear: true });
    pass(mRT, NOISE + VALLEY + HSAMPLE + CITY_GLSL + (cRT ? '#define TG_CLIFF\nuniform sampler2D tCliff;\n' : '') + /* glsl */`uniform float uOutCell; uniform vec3 uTree;
      void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp); float h = hAt(wp); float e = uCell*1.5;
        float hl = hAt(wp - vec2(e,0.0)), hr = hAt(wp + vec2(e,0.0)), hd = hAt(wp - vec2(0.0,e)), hu = hAt(wp + vec2(0.0,e));
        vec3 n = normalize(vec3(hl - hr, 2.0*e, hd - hu)); float slope = 1.0 - n.y; float yRel = h - v.floorY;
        float patches = smoothstep(uTree.x, uTree.x + 0.2, fbm(wp*0.0052 + 31.0, 4));
        float forest = patches * (1.0 - smoothstep(uTree.y, uTree.y + 0.1, slope)) * (1.0 - smoothstep(uTree.z - 50.0, uTree.z + 50.0, yRel + (fbm(wp*0.004, 3) - 0.5)*160.0));
        float wet = 0.0;
        if (v.rv > 0.5) { forest *= smoothstep(v.rv*1.25, v.rv*1.25 + 12.0, v.dRiver); wet = 1.0 - smoothstep(v.rv*0.9, v.rv*2.2 + 8.0, v.dRiver); }
        if (v.P2.z > 0.1) { forest *= smoothstep(v.P2.z + 4.0, v.P2.z + 11.0, v.d); wet = max(wet, 1.0 - smoothstep(v.P2.z + 0.8, v.P2.z + 4.5, v.d)); }
        float e2 = uCell*3.0;
        float curv = (hAt(wp - vec2(e2,0.0)) + hAt(wp + vec2(e2,0.0)) + hAt(wp - vec2(0.0,e2)) + hAt(wp + vec2(0.0,e2)))*0.25 - h;
        if (uCity.x > 0.0) forest = step(v.floorY + 14.0, h);
        #ifdef TG_CLIFF
        forest *= 1.0 - smoothstep(0.3, 0.55, texture2D(tCliff, gl_FragCoord.xy / vec2(textureSize(tCliff, 0))).r);
        #endif
        gl_FragColor = vec4(clamp(v.x*0.5, 0.0, 1.0), forest, wet, clamp(0.5 + curv*0.05, 0.0, 1.0)); }`,
      { ...U, uOutCell: { value: cell * 2 }, uTree: { value: new THREE.Vector3(B.tree.thresh, B.tree.slopeMax, B.tree.line) } });
    this.maskW = nx / 2; this.maskH = nz / 2;
    this.masks = new Uint8Array(this.maskW * this.maskH * 4);
    gl.readRenderTargetPixels(mRT, 0, 0, this.maskW, this.maskH, this.masks);

    // --- 6. [tg] ground mask for the layered photo ground (RGBA8, mips): metres to the road edge / 24, cliffness,
    //         river bank, patch noise
    let gRT = null;
    if (B.ground) {
      gRT = floatRT(nx, nz, { type: THREE.UnsignedByteType, linear: true, mips: true });
      gRT.texture.anisotropy = 4;
      pass(gRT, NOISE + VALLEY + /* glsl */`uniform sampler2D tCliff; uniform float uCell;
        void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uCell; Valley v = valley(wp);
          float cliff = texture2D(tCliff, gl_FragCoord.xy / vec2(textureSize(tCliff, 0) * 2)).r;
          float road = v.P2.z > 0.1 ? clamp((v.d - v.P2.z) / 24.0, 0.0, 1.0) : 1.0;
          float river = v.rv > 0.5 ? 1.0 - smoothstep(v.rv * 0.9, v.rv * 1.5 + 7.0, v.dRiver) : 0.0;
          float pn = fbm(wp * 0.034 + 13.0, 4) * 0.62 + fbm(wp * 0.15 + 2.0, 3) * 0.38;
          gl_FragColor = vec4(road, cliff, river, clamp((pn - 0.5) * 1.9 + 0.5, 0.0, 1.0)); }`, U);
      cRT.dispose();
    }

    gl.setRenderTarget(prevRT); gl.toneMapping = prevTM; gl.autoClear = prevAuto; gl.setClearColor(prevClear, prevAlpha);
    fieldRT.dispose(); pTex.dispose(); if (this._sideTex) { this._sideTex.dispose(); this._sideTex = null; } if (this._kvTex) { this._kvTex.dispose(); this._kvTex = null; }   // [sak] [karstv6]
    this.hRT = hRT; this.sRT = sRT; this.nRT = nRT; this.mRT = mRT; this.gRT = gRT;

    // global shadow uniforms
    const A = ATMOS.uniforms;
    A.tAtShadow.value = sRT.texture; A.uAtMap.value.set(ox, oz, 1 / this.sx, 1 / this.sz);
    A.uAtShadow.value.set(1, this.baseY, this.biome.shadowSoft ?? 5, 0);
    this.buildMesh();
    return this;
  }

  // ---------------------------------------------------------------- [sak] mountainside slope surface (biome.side)
  // Every cell takes the height of its nearest station on the course and adds the regional slope across it: up toward
  // side.up (saturating at side.crest metres above the road, a ridge line rather than a wall), down the other way (to the
  // valley floor side.floor). That is exact beside each leg but steps where the nearest leg changes, so the field is blurred
  // away from the road and kept as it is near it. Tunnels (track tag 'tunnel') get a spur over them, ramped in before
  // the portals so the road enters a cut and then the hillside.
  // [isl2] A smooth surface through the road heights of a closed lap (inverse-distance weights ~1/d^4 over stations every
  // 6 m, fading out by 420 m into a base at the lap's median height; used out to ~200 m from the road): where legs at different heights lie side by side (the
  // switchbacks of a climb) the ground between them is a slope instead of a step on the halfway line. 8 m grid.
  _roadSurface(tr, iA, iB, ox, oz, W, H) {
    const cell = 8, w = Math.ceil(W / cell) + 1, h = Math.ceil(H / cell) + 1, st = [];
    const PY = tr.pyT || tr.py, ys = []; for (let i = iA; i < iB; i += 3) { st.push(tr.px[i], tr.pz[i], PY[i]); ys.push(PY[i]); }   // [isl-tube]
    const ns = st.length / 3, ym = ys.sort((p, q) => p - q)[ys.length >> 1];   // base: the coast road (the median height)
    const B = 100, bins = new Map(), key = (bx, bz) => bx * 65536 + bz;
    for (let k = 0; k < ns; k++) { const kk = key(Math.floor(st[k * 3] / B), Math.floor(st[k * 3 + 1] / B)); if (!bins.has(kk)) bins.set(kk, []); bins.get(kk).push(k); }
    const data = new Float32Array(w * h), R = 420, w0 = 1 / (380 * 380) ** 2, C = 225;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = ox + i * cell, z = oz + j * cell, bx = Math.floor(x / B), bz = Math.floor(z / B);
      let sw = w0, sy = w0 * ym;
      for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
        const L = bins.get(key(bx + dx, bz + dz)); if (!L) continue;
        for (const k of L) { const ex = st[k * 3] - x, ez = st[k * 3 + 1] - z, d2 = ex * ex + ez * ez; if (d2 > R * R) continue;
          const d = Math.sqrt(d2), f = d < 260 ? 1 : 1 - (d - 260) / (R - 260), wt = f * f / ((d2 + C) * (d2 + C)); sw += wt; sy += wt * st[k * 3 + 2]; }
      }
      data[j * w + i] = sy / sw;
    }
    return { data, w, h, cell };
  }
  _sideSurface(o) {
    const tr = this.track, cell = o.cell || 8, w = Math.ceil(this.sx / cell) + 1, h = Math.ceil(this.sz / cell) + 1, ox = this.ox, oz = this.oz;
    const ul = Math.hypot(o.up[0], o.up[1]) || 1, ux = o.up[0] / ul, uz = o.up[1] / ul, rise = o.rise ?? 0.45, fall = o.fall ?? 0.6, crest = o.crest ?? 160, floor = o.floor ?? (tr.bounds.minY - 200);
    const stx = [], stz = [], sty = [], sts = []; for (let i = 0; i < tr.n; i += 2) { stx.push(tr.px[i]); stz.push(tr.pz[i]); sty.push(tr.py[i]); sts.push(i * tr.ds); }
    // the straight continuation past both ends (the path field does the same), so the slope carries on off the map
    const last = tr.n - 1; if (!tr.loop) for (let d = 8; d < 1600; d += 8) for (const [i, sg] of [[0, -1], [last, 1]]) { const hd = tr.head[i]; stx.push(tr.px[i] + Math.sin(hd) * d * sg); stz.push(tr.pz[i] + Math.cos(hd) * d * sg); sty.push(tr.py[i]); sts.push(i * tr.ds + d * sg); }   // [outback] a closed lap has no ends to carry on from
    const N = stx.length, B = 48, bw = Math.ceil(this.sx / B) + 1, bh = Math.ceil(this.sz / B) + 1, bins = Array.from({ length: bw * bh }, () => []);
    for (let k = 0; k < N; k++) { const bi = Math.floor((stx[k] - ox) / B), bj = Math.floor((stz[k] - oz) / B); if (bi >= 0 && bj >= 0 && bi < bw && bj < bh) bins[bj * bw + bi].push(k); }
    const near = (x, z) => {                                     // nearest station: rings of bins until the ring is further than the best
      const ci = Math.floor((x - ox) / B), cj = Math.floor((z - oz) / B); let best = 1e18, bk = -1;
      for (let r = 0; r < Math.max(bw, bh); r++) {
        if (bk >= 0 && (r - 1) * B > Math.sqrt(best)) break;
        for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= bw || j >= bh) continue;
          for (const k of bins[j * bw + i]) { const dx = x - stx[k], dz = z - stz[k], d = dx * dx + dz * dz; if (d < best) { best = d; bk = k; } }
        }
      }
      if (bk < 0) for (let k = 0; k < N; k++) { const dx = x - stx[k], dz = z - stz[k], d = dx * dx + dz * dz; if (d < best) { best = d; bk = k; } }
      return bk;
    };
    const M0 = new Float32Array(w * h), D = new Float32Array(w * h), SN = new Float32Array(w * h), soft = (a, b, k) => -Math.log(Math.exp(-a / k) + Math.exp(-b / k)) * k;
    // [outback] side.flanks { rate, reach }: a massif, not an endless range. Along the slope's contour (across `up`) the ground
    // falls away at `rate` beyond the outermost leg of the course at that height of the slope (the course's extent across the
    // slope, per band of `reach` m along it), so the climb and the descent run along the mountain's shoulders with drops beside them
    let FL = null;
    if (o.flanks) {
      const vx = -uz, vz = ux, nb = 64, ext = []; let u0 = 1e9, u1 = -1e9;
      for (let k = 0; k < N; k++) { const u = stx[k] * ux + stz[k] * uz; if (u < u0) u0 = u; if (u > u1) u1 = u; }
      for (let b = 0; b < nb; b++) ext.push([1e9, -1e9]);
      const bu = (u) => Math.max(0, Math.min(nb - 1, Math.floor((u - u0) / (u1 - u0 + 1e-3) * nb)));
      for (let k = 0; k < N; k++) { const u = stx[k] * ux + stz[k] * uz, v = stx[k] * vx + stz[k] * vz, r = o.flanks.reach ?? 120;
        for (let b = bu(u - r); b <= bu(u + r); b++) { if (v < ext[b][0]) ext[b][0] = v; if (v > ext[b][1]) ext[b][1] = v; } }
      FL = (x, z) => { const u = x * ux + z * uz, v = x * vx + z * vz, e = ext[bu(u)]; if (e[0] > e[1]) return 0; return Math.max(0, e[0] - v, v - e[1]) * (o.flanks.rate ?? 0.4) * Math.min(1, Math.max(0, (u - u0 + 60) / 160)); };
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = ox + i * cell, z = oz + j * cell, k = near(x, z), dx = x - stx[k], dz = z - stz[k], u = dx * ux + dz * uz, c = j * w + i;
      let y = sty[k] + (u > 0 ? crest * Math.tanh(u * rise / crest) : u * fall);
      if (FL) y -= FL(x, z);
      y = -soft(-y, -floor, 25);                                   // smooth maximum with the valley floor
      M0[c] = y; D[c] = Math.hypot(dx, dz); SN[c] = sts[k];
    }
    // blur (separable, two passes) and keep the exact field beside the road
    const blur = (src, r) => { const g = []; let t = 0; for (let q = -r; q <= r; q++) { const v = Math.exp(-q * q / (r * r * 0.5)); g.push(v); t += v; } const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let a = 0; for (let q = -r; q <= r; q++) a += src[j * w + Math.min(w - 1, Math.max(0, i + q))] * g[q + r]; tmp[j * w + i] = a / t; }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let a = 0; for (let q = -r; q <= r; q++) a += tmp[Math.min(h - 1, Math.max(0, j + q)) * w + i] * g[q + r]; out[j * w + i] = a / t; }
      return out; };
    // three scales: exact beside the road, lightly smoothed past the cut banks, broad landforms far out (no facets or creases)
    const r = Math.max(2, Math.round((o.blur ?? 36) / cell)), MB = blur(M0, r), MB2 = blur(MB, r * 3), MB3 = blur(MB2, r * 7), M = new Float32Array(w * h);
    const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    for (let c = 0; c < w * h; c++) { const d = D[c]; let y = M0[c] + (MB[c] - M0[c]) * ss(10, 28, d); y += (MB2[c] - y) * ss(36, 130, d); y += (MB3[c] - y) * ss(150, 420, d); M[c] = y; }
    // [outback] side.peaks [[x, z, h, r], ...]: summits on the skyline (a rounded cone with a rocky crown, added on the smooth surface)
    if (o.peaks) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = ox + i * cell, z = oz + j * cell; let add = 0;
      for (const [px, pz, ph, pr] of o.peaks) { const d = Math.hypot(x - px, z - pz) / pr; if (d < 2.5) add += ph * Math.exp(-d * d * 1.6) * (1 + 0.18 * Math.sin(Math.atan2(z - pz, x - px) * 5 + d * 3)); }
      if (add > 0) M[j * w + i] += add * Math.min(1, Math.max(0, (D[j * w + i] - 30) / 90)); }
    // the baked area ends under the sea (the clipmap clamps at its edge): the far side of every ridge falls away to the water
    if (o.edge) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = j * w + i, k = ss(o.edge, 24, Math.min(i, j, w - 1 - i, h - 1 - j) * cell); if (k > 0) M[c] += ((o.edgeY ?? floor - 40) - M[c]) * k; }   // [outback] edgeY: the level the map's edge settles to (a plain to the horizon)
    if (typeof o.basin === 'function') o.basin(M, { w, h, ox, oz, cell, tr });   // [highland] a map's own reshaping of the slope surface (Highland Pass: the loch basin)
    // spurs over the tunnels
    const tun = (tr.tags || []).filter((g) => g.tag === 'tunnel'), runs = [];
    for (const g of tun) { const p = runs[runs.length - 1]; if (p && g.s0 <= p.s1 + 1) p.s1 = g.s1; else runs.push({ s0: g.s0, s1: g.s1 }); }
    if (runs.length) {
      const HB = o.spur ?? 15, ramp = 34, bump = new Float32Array(w * h);
      for (let c = 0; c < w * h; c++) for (const R of runs) {
        const s = SN[c], a = Math.min(1, Math.max(0, (s - (R.s0 - ramp)) / ramp)), b = Math.min(1, Math.max(0, ((R.s1 + ramp) - s) / ramp)), along = Math.min(a, b);
        if (along <= 0) continue;
        const across = 1 - Math.min(1, Math.max(0, (D[c] - 30) / 70)), y = tr.y(s) + HB * along * along * (3 - 2 * along) * (across * across * (3 - 2 * across));
        if (y > bump[c]) bump[c] = y;
      }
      const BB = blur(bump, 2); for (let c = 0; c < w * h; c++) if (BB[c] > M[c]) M[c] = BB[c];
    }
    return { data: M, w, h, ox, oz, cell };
  }

  // ---------------------------------------------------------------- CPU queries
  height(x, z) {
    const { nx, nz, cell, heights } = this;
    let fx = (x - this.ox) / cell - 0.5, fz = (z - this.oz) / cell - 0.5;
    fx = fx < 0 ? 0 : fx > nx - 1.001 ? nx - 1.001 : fx; fz = fz < 0 ? 0 : fz > nz - 1.001 ? nz - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * nx + i;
    const a = heights[k], b = heights[k + 1], c = heights[k + nx], d = heights[k + nx + 1];
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  normal(x, z, out, e = 0) {
    e = e || this.cell;
    const hl = this.height(x - e, z), hr = this.height(x + e, z), hd = this.height(x, z - e), hu = this.height(x, z + e);
    return out.set(hl - hr, 2 * e, hd - hu).normalize();
  }
  // mask channel c: 0 valley coord*0.5, 1 forest, 2 wet, 3 curvature — returns 0..1
  mask(x, z, c) {
    const mc = this.cell * 2;
    let i = ((x - this.ox) / mc) | 0, j = ((z - this.oz) / mc) | 0;
    i = i < 0 ? 0 : i >= this.maskW ? this.maskW - 1 : i; j = j < 0 ? 0 : j >= this.maskH ? this.maskH - 1 : j;
    return this.masks[(j * this.maskW + i) * 4 + c] / 255;
  }
  // march from p along dir; returns distance to terrain or -1
  raycast(p, dir, maxDist = 2000, step = 6) {
    let px = p.x, py = p.y, pz = p.z, prev = py - this.height(px, pz);
    for (let d = step; d <= maxDist; d += step) {
      px += dir.x * step; py += dir.y * step; pz += dir.z * step;
      const c = py - this.height(px, pz);
      if (c < 0) return d - step * (c / (c - prev));
      prev = c; if (d > 200) step *= 1.06;
    }
    return -1;
  }

  // ---------------------------------------------------------------- render mesh
  buildMesh() {
    const B = this.biome, P = B.pal;
    const tex = (n) => (B.layerTex && B.layerTex[n]) || getTexture(n);
    const pbr = !!(B.ground && this.gRT && typeof document !== 'undefined');     // [tg] layered photo ground
    const real = !!B.layerTex && !pbr;
    const rock = real ? tex('rock') : tex(B.layers.rock), grnd = real ? tex('ground') : tex(B.layers.ground), cov = real ? tex('cover') : tex(B.layers.cover);
    const col = (c) => ({ value: new THREE.Color(c) });
    const U = this.uniforms = {
      tTH: { value: this.hRT.texture }, uMapV: { value: new THREE.Vector4(this.ox, this.oz, 1 / this.cell, 0) },
      uClip: { value: new THREE.Vector2(this.clipN * this.cell, this.hMips || 0) },
      uEdge: { value: new THREE.Vector4(this.ox, this.oz, this.ox + this.sx, this.oz + this.sz) }, uEdgeK: { value: this.edgeSink || 0 },   // [bgv2] opts.edgeSink
      tTN: { value: this.nRT.texture }, tTM: { value: this.mRT.texture }, tNoise: { value: noiseTexture() },
      tRockA: { value: rock.map }, tRockN: { value: rock.normal }, tGrndA: { value: grnd.map }, tGrndN: { value: grnd.normal },
      tCovA: { value: cov.map }, tCovN: { value: cov.normal },
      uMap: { value: new THREE.Vector4(this.ox, this.oz, 1 / this.sx, 1 / this.sz) },
      uRock1: col(P.rock1), uRock2: col(P.rock2), uRock3: col(P.rock3), uGrnd1: col(P.grnd1), uGrnd2: col(P.grnd2),
      uCover: col(P.cover), uScree: col(P.scree), uWetC: col(P.wet), uForestC: col(P.forest),
      uLayer: { value: new THREE.Vector4(B.rockLo, B.rockHi, B.coverAlt, B.coverSoft) },
      uLayer2: { value: new THREE.Vector4(B.coverSlope, B.strataScale, B.strataAmt, B.forestAmt) },
      uTex: { value: new THREE.Vector4(...B.tex) }, uCoverGloss: { value: B.coverGloss },
      uTreeFar: { value: new THREE.Vector2(700, 1500) },
      uCity: { value: new THREE.Vector4(B.city ? B.city.block * this.cell : 0, B.city ? B.city.gap * this.cell : 0, B.city ? B.city.h[0] : 0, B.city ? B.city.h[1] : 0) },
      uCity2: { value: new THREE.Vector4(B.city ? B.city.density : 0, B.city ? B.city.style : 0, this.ox, this.oz) },
      uTime: { value: 0 },
    };
    const city = !!B.city;
    if (pbr) {
      const G = B.ground, tier = this.tier, pad6 = (a, f) => Array.from({ length: 6 }, (_, i) => f(a[Math.min(i, a.length - 1)]));
      const arr = this.layerArr = packLayers(G.layers, tier === 0 ? 512 : 1024, !!G.metalInH, tier === 0 ? 2 : 16);   // [texres] medium / mhigh too (was 8): the ground's grazing-angle blur a few meters ahead   // [atmo] sharper ground at grazing angles (16x on high / ultra)
      const v3 = (a) => ({ value: new THREE.Vector3(a[0], a[1], a[2]) });
      Object.assign(U, {
        tLA: { value: arr.col }, tLN: { value: arr.nrm }, tGM: { value: this.gRT.texture },
        uLS: { value: pad6(G.tile, (t) => 1 / t) }, uLT: { value: pad6(G.tint, (t) => new THREE.Vector3(t[0], t[1], t[2])) }, uLM: { value: pad6(arr.mean, (m) => Math.max(m, 0.01)) },
        uLC: { value: pad6(arr.meanCol, (m) => new THREE.Vector3(m[0], m[1], m[2])) },
        uGA: { value: new THREE.Vector4(G.rockLo, G.rockHi, G.scree ?? 1, G.alt ?? 1) },
        uGB: { value: new THREE.Vector4(G.shoulder ? G.shoulder[0] : 2, G.shoulder ? G.shoulder[1] : 1.5, G.coverAlt ?? 1e6, G.coverSoft ?? 30) },
        uGC: { value: new THREE.Vector4(G.coverSlope ?? 0.4, G.strata ?? 0, G.strataScale ?? 0.05, G.streak ?? 0) },
        uGD: { value: new THREE.Vector4(G.sparkle ?? 1, G.wet ?? 0, G.litter ?? 1, G.normal ?? 1.2) },
        uVarA: v3(G.varA || [1, 1, 1]), uVarB: v3(G.varB || [1, 1, 1]), uStrA: v3(G.strA || [1, 1, 1]), uStrB: v3(G.strB || [1, 1, 1]),
      });
      if (G.coast) U.uGJ = { value: new THREE.Vector4(B.sea ? B.sea.level : 0, G.coast.beach ?? 2.5, G.coast.terrace ?? 1, G.coast.dip ?? 0.05) };   // [cc2] sea level, beach height, terrace cap, bed dip
      if (G.dust) U.uGDu = { value: new THREE.Vector4(G.dust.amount ?? 0.6, G.dust.alt ?? 0, G.dust.soft ?? 40, G.dust.sparkle ?? 1) };   // [atmo] a dusting of fresh snow (TG_DUST)
      if (G.beach) Object.assign(U, { uGE: { value: new THREE.Vector4(B.sea ? B.sea.level : 0, G.beach.h ?? 3, G.beach.ash ? G.beach.ash[0] : 1e6, G.beach.ash ? G.beach.ash[1] : 30) },
        uGF: { value: new THREE.Vector4(G.beach.black ?? 0, G.beach.wet ?? 0.9, this.volcano ? this.volcano.x : 0, this.volcano ? this.volcano.z : 0) },   // [isl]
        uGG: { value: this.volcano && this.volcano.climb ? new THREE.Vector4(this.volcano.climb.x, this.volcano.climb.z, this.volcano.climb.r, this.volcano.climb.y) : new THREE.Vector4(0, 0, 1, 1e6) },   // [isl2]
        uGH: { value: this.volcano && this.volcano.lava ? new THREE.Vector4(...this.volcano.lava.a, ...this.volcano.lava.b) : new THREE.Vector4(0, 0, 0, 0) },   // [isl3] the lava flow the canyon is cut through: a capsule a..b
        uGI: { value: new THREE.Vector4(this.volcano && this.volcano.lava ? this.volcano.lava.r : -1, 0, 0, 0) } });
    }
    const mat = this.material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.35 });
    mat.onBeforeCompile = (sh) => {
      atmosInject(sh);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', /* glsl */`#include <common>
          uniform sampler2D tTH; uniform vec4 uMapV; uniform vec2 uClip; uniform vec4 uEdge; uniform float uEdgeK;
          float terrH0(vec2 w);
          // [bgv2] opts.edgeSink (m per m): past the baked ground the clipmap read the edge row's heights out to the horizon (a
          // striped plain); with edgeSink it falls away under the far ranges / the sea instead
          float terrH(vec2 w){ vec2 o = max(uEdge.xy - w, w - uEdge.zw); float od = max(max(o.x, o.y), 0.0); return terrH0(w) - uEdgeK * od * (1.0 + od * 0.01); }
          float terrH0(vec2 w){
            // [tg] ring L of the clipmap reads mip L of the heights (uClip.y = 0: always the full-resolution level)
            int lv = int(min(uClip.y, ceil(log2(max(max(abs(position.x), abs(position.z)) / uClip.x, 1.0)))));
            ivec2 sz = textureSize(tTH, lv); vec2 fp = (w - uMapV.xy) * uMapV.z * vec2(sz) / vec2(textureSize(tTH, 0)) - 0.5;
            vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = sz - 1;
            float a = texelFetch(tTH, clamp(i0, ivec2(0), mx), lv).r, b = texelFetch(tTH, clamp(i0+ivec2(1,0), ivec2(0), mx), lv).r;
            float c = texelFetch(tTH, clamp(i0+ivec2(0,1), ivec2(0), mx), lv).r, d = texelFetch(tTH, clamp(i0+ivec2(1,1), ivec2(0), mx), lv).r;
            return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }`)
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, terrH(position.xz + modelMatrix[3].xz) - position.y, position.z);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + (pbr ? `#define TG_KIND ${B.ground.kind | 0}\n#define TG_Q ${this.tier}\n` + (B.ground.beach ? '#define TG_BEACH\n' : '') + (B.ground.dust ? '#define TG_DUST\n' : '') + (B.ground.coast ? '#define TG_COAST\n' : '') + (B.ground.scree3 ? '#define TG_SCREE3\n' : '') + (B.ground.feather ? '#define TG_FEATHER\n' : '') + (B.ground.mow ? '#define TG_MOW ' + (B.ground.mow === true ? 0.2 : +B.ground.mow).toFixed(3) + '\n' : '') + (B.ground.rockVar ? '#define TG_ROCKVAR\n' : '') + (B.ground.rockSkip ? '#define TG_ROCKSKIP\n' : '') + TERRAIN_PBR_PARS : (real ? '#define TERRAIN_REAL\n' : '') + TERRAIN_FRAG_PARS + (city ? TERRAIN_CITY_PARS : '')))
        .replace('#include <map_fragment>', pbr ? TERRAIN_PBR_COLOR : TERRAIN_FRAG_COLOR + (city ? TERRAIN_CITY_COLOR : 'vec3 cityEm = vec3(0.0); float tMetal = 0.0;'))
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tMetal;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cityEm;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * tNf);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= tAO; reflectedLight.indirectSpecular *= tAO * tAO; reflectedLight.directDiffuse *= mix(1.0, tAO, 0.4);');
    };
    mat.customProgramCacheKey = () => 'terrain-v5' + (city ? '-city' : '') + (real ? '-real' : '') + (pbr ? `-pbr${B.ground.kind}q${this.tier}` + (B.ground.beach ? '-beach' : '') + (B.ground.coast ? '-coast' : '') + (B.ground.scree3 ? '-s3' : '') + (B.ground.feather ? '-fe' : '') + (B.ground.mow ? '-mow' + B.ground.mow : '') + (B.ground.dust ? '-dust' : '') + (B.ground.rockVar ? '-rv' : '') + (B.ground.rockSkip ? '-rs' : '') : '');   // [kperf] -rs
    const geo = buildClipGeometry(this.cell, this.clipN, this.clipLevels);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = false;
    if (pbr || city) this.mesh.renderOrder = 1;            // [tg] after the other opaque meshes: ground hidden behind road, cars and trees is never shaded
    // [perf] the city ground too (Night City): the clipmap under the streets, lots and blocks was drawn first and shaded, then
    // overdrawn; drawn last it fails the depth test there. Same-page A/B at medium 1280x720: GPU 12.08 -> 11.29 ms, stills identical
    this.mesh.matrixAutoUpdate = true;
    // [perf2] the car's reflection probe (a 192-256 px face) sees the ground as a clipmap of half the density over the same area
    // (reflect.js layers: the full one is noProbe): 250k -> 65k triangles in every probe face
    if (this.clipN % 4 === 0) { const p = this.probeMesh = new THREE.Mesh(buildClipGeometry(this.cell * 2, this.clipN / 2, this.clipLevels), mat); p.frustumCulled = false; p.receiveShadow = true; p.castShadow = false; p.renderOrder = this.mesh.renderOrder; p.name = 'terrain:probe'; p.userData.probeOnly = true; p.layers.set(8); this.mesh.userData.noProbe = true; this.mesh.add(p); }
    this.snap = this.cell * (1 << (this.clipLevels - 1));
    if (!/[?&]nosplit\b/.test(typeof location !== 'undefined' ? location.search : '')) {   // [split]
      // lowest / highest ground in blocks of 32 x 32 texels
      const nx = this.nx, nz = this.nz, C = 32, bx = Math.ceil(nx / C), bz = Math.ceil(nz / C), lo = new Float32Array(bx * bz).fill(Infinity), hi = new Float32Array(bx * bz).fill(-Infinity), H = this.heights;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const h = H[j * nx + i], b = (j / C | 0) * bx + (i / C | 0); if (h < lo[b]) lo[b] = h; if (h > hi[b]) hi[b] = h; }
      const px = this.sx / bx * (bx * C / nx), pz = this.sz / bz * (bz * C / nz), cl = (v, n) => Math.max(0, Math.min(n - 1, v));
      const range = (x, z, r) => {
        let a = Infinity, b = -Infinity; const i0 = cl(Math.floor((x - r - this.ox) / px) - 1, bx), i1 = cl(Math.floor((x + r - this.ox) / px) + 1, bx), j0 = cl(Math.floor((z - r - this.oz) / pz) - 1, bz), j1 = cl(Math.floor((z + r - this.oz) / pz) + 1, bz);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * bx + i; if (lo[q] < a) a = lo[q]; if (hi[q] > b) b = hi[q]; }
        const k = this.uniforms.uEdgeK.value, od = Math.max(this.ox - x + r, x + r - this.ox - this.sx, this.oz - z + r, z + r - this.oz - this.sz, 0);
        return [a - k * od * (1 + od * 0.01), b];
      };
      this.outer = [this.mesh, this.probeMesh].filter(Boolean).map((m) => sectorDraws(m, range)).filter(Boolean);
    }
  }
  update(camera, t = 0) {
    this.uniforms.uTime.value = t;
    const s = this.snap;
    this.mesh.position.set(Math.round(camera.position.x / s) * s, 0, Math.round(camera.position.z / s) * s);
  }
  dispose() {
    for (const rt of [this.hRT, this.sRT, this.nRT, this.mRT, this.gRT]) rt && rt.dispose();
    if (this.layerArr) { this.layerArr.col.dispose(); this.layerArr.nrm.dispose(); this.layerArr = null; }
    for (const m of this.outer || []) m.geometry.dispose();   // [split]
    if (this.probeMesh) this.probeMesh.geometry.dispose();
    if (this.mesh) { this.mesh.geometry.dispose(); this.material.dispose(); }
    ATMOS.uniforms.uAtShadow.value.x = 0;
    this.heights = null; this.masks = null;
  }
}

const TERRAIN_FRAG_PARS = /* glsl */`
  uniform sampler2D tTN, tTM, tNoise, tRockA, tRockN, tGrndA, tGrndN, tCovA, tCovN;
  uniform vec4 uMap; uniform vec3 uRock1, uRock2, uRock3, uGrnd1, uGrnd2, uCover, uScree, uWetC, uForestC;
  uniform vec4 uLayer, uLayer2, uTex; uniform float uCoverGloss; uniform vec2 uTreeFar;
`;

const TERRAIN_FRAG_COLOR = /* glsl */`
  vec2 tuv = (vAtW.xz - uMap.xy) * uMap.zw;
  vec4 tn = texture2D(tTN, tuv);
  vec4 tm = texture2D(tTM, tuv);
  vec3 tNw; tNw.xz = tn.rg * 2.0 - 1.0; tNw.y = sqrt(max(1.0 - dot(tNw.xz, tNw.xz), 0.0004));
  float tAO = tn.b; float macro = tn.a;
  float camD = length(vAtW - cameraPosition);
  float nearF = 1.0 - smoothstep(160.0, 1100.0, camD);
  vec2 nzv = texture2D(tNoise, vAtW.xz * 0.0031).rg;
  float nz = nzv.r, nz2 = texture2D(tNoise, vAtW.xz * 0.023).g;
  float slope = 1.0 - tNw.y;
  float rockW = smoothstep(uLayer.x, uLayer.y, slope + (nz - 0.5) * 0.2 + (nz2 - 0.5) * 0.1);
  // ---- rock: two side projections
  vec3 an = abs(tNw); float wx = an.x / (an.x + an.z + 1e-4); wx = smoothstep(0.2, 0.8, wx);
  vec2 uvx = vAtW.zy * uTex.x, uvz = vAtW.xy * uTex.x;
  vec4 rA = texture2D(tRockA, uvx) * wx + texture2D(tRockA, uvz) * (1.0 - wx);
  vec3 rAf = texture2D(tRockA, uvx * 0.23).rgb * wx + texture2D(tRockA, uvz * 0.23).rgb * (1.0 - wx);
  #ifdef TERRAIN_REAL
  // photo rock: fine detail modulated by the same photo at a much larger scale, so it neither tiles nor goes flat with distance
  vec3 rT = mix(rAf, rA.rgb * (0.55 + 2.2 * rAf), 0.45 + 0.45 * nearF) * 1.9;
  #else
  vec3 rT = mix(vec3(1.0), rAf * 1.35, 0.8) * mix(vec3(1.0), rA.rgb * 1.35, nearF);
  #endif
  float sy = vAtW.y * uLayer2.y + (nz - 0.5) * 0.55 + (macro - 0.5) * 1.6;
  float band = texture2D(tNoise, vec2(sy * 0.61, 0.37)).r;
  float band2 = texture2D(tNoise, vec2(sy * 0.173, 0.71)).g;
  vec3 rockC = mix(uRock1, uRock2, smoothstep(0.38, 0.62, band));
  rockC = mix(rockC, uRock3, smoothstep(0.5, 0.72, band2) * 0.8);
  rockC = mix(mix(uRock1, uRock2, smoothstep(0.3, 0.7, macro)), rockC, uLayer2.z);
  float sLine = texture2D(tNoise, vec2(sy * 3.1, 0.13)).r;
  float sLine2 = texture2D(tNoise, vec2(sy * 9.7, 0.57)).g;
  rockC *= mix(1.0, 0.62 + 0.62 * sLine, uLayer2.z) * mix(1.0, 0.8 + 0.4 * sLine2, uLayer2.z * nearF);
  #ifndef TERRAIN_REAL
  float streak = texture2D(tNoise, vec2(dot(vAtW.xz, vec2(0.71, 0.69)) * 0.021, vAtW.y * 0.0017)).g;
  rockC *= mix(1.0, 0.7 + 0.5 * streak, smoothstep(0.45, 0.8, slope));
  #endif
  rockC *= 0.84 + 0.32 * nz2;
  // ---- ground
  vec2 uvg = vAtW.xz * uTex.y;
  vec3 gA = texture2D(tGrndA, uvg).rgb; vec3 gAf = texture2D(tGrndA, uvg * 0.097).rgb;
  #ifdef TERRAIN_REAL
  vec3 gT = mix(gAf, gA * (0.5 + 4.6 * gAf), 0.45 + 0.45 * nearF) * 2.4;
  #else
  vec3 gT = gAf * 1.45 * mix(vec3(1.0), gA * 1.5, nearF * 0.85);
  #endif
  vec3 grndC = mix(uGrnd1, uGrnd2, smoothstep(0.3, 0.7, macro * 0.55 + nz * 0.45));
  float screeW = smoothstep(uLayer.x * 0.45, uLayer.x * 0.95, slope + (nz2 - 0.5) * 0.12) * (0.55 + 0.45 * smoothstep(0.5, 0.42, tm.a));
  grndC = mix(grndC, uScree, screeW);
  float forestW = tm.g * uLayer2.w;
  grndC = mix(grndC, uForestC, forestW * (0.55 + 0.45 * smoothstep(uTreeFar.x, uTreeFar.y, camD)));
  grndC = mix(grndC, uWetC, tm.b * 0.75);
  vec3 tCol = mix(grndC * gT, rockC * rT, rockW);
  // ---- cover (snow / drift sand)
  float cov = smoothstep(uLayer.z - uLayer.w, uLayer.z + uLayer.w, vAtW.y + (macro - 0.5) * 300.0 + (nz - 0.5) * 110.0 - (tm.a - 0.5) * 120.0)
            * (1.0 - smoothstep(uLayer2.x - 0.13, uLayer2.x + 0.1, slope + (nz2 - 0.5) * 0.14));
  vec2 uvc = vAtW.xz * uTex.z;
  vec3 cA = texture2D(tCovA, uvc).rgb;
  tCol = mix(tCol, uCover * (0.72 + 0.4 * cA), cov);
  diffuseColor.rgb = tCol;
  // ---- detail normal
  vec3 nrx = texture2D(tRockN, uvx).xyz * 2.0 - 1.0; vec3 nrz = texture2D(tRockN, uvz).xyz * 2.0 - 1.0;
  vec3 dR = vec3(0.0, nrx.y, nrx.x) * wx + vec3(nrz.x, nrz.y, 0.0) * (1.0 - wx);
  #ifdef TERRAIN_REAL
  vec3 fx2 = texture2D(tRockN, uvx * 0.23).xyz * 2.0 - 1.0; vec3 fz2 = texture2D(tRockN, uvz * 0.23).xyz * 2.0 - 1.0;
  dR = dR * 0.8 + (vec3(0.0, fx2.y, fx2.x) * wx + vec3(fz2.x, fz2.y, 0.0) * (1.0 - wx)) * 1.1;   // big crags from the far-scale sample
  #endif
  vec3 ng = texture2D(tGrndN, uvg).xyz * 2.0 - 1.0;
  vec3 nc = texture2D(tCovN, uvc).xyz * 2.0 - 1.0;
  vec3 dN = mix(vec3(ng.x, 0.0, ng.y) * 0.7, dR * 1.25, rockW);
  dN = mix(dN, vec3(nc.x, 0.0, nc.y) * 0.45, cov);
  vec3 tNf = normalize(tNw + dN * uTex.w * mix(0.25, 1.0, nearF));
  float tRough = mix(mix(0.96, 0.88, rockW), mix(0.9, 0.5, uCoverGloss), cov);
  tRough = mix(tRough, 0.45, tm.b * 0.6 * (1.0 - cov));
  tAO = mix(tAO, 1.0, cov * 0.25);
`;

const TERRAIN_CITY_PARS = /* glsl */`
  uniform float uTime;
  float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
` + CITY_GLSL;

const TERRAIN_CITY_COLOR = /* glsl */`
  vec3 cityEm = vec3(0.0); float tMetal = 0.0;
  {
    float facade = smoothstep(0.42, 0.58, slope);
    vec2 hn = tNw.xz / max(length(tNw.xz), 1e-3);
    float r3c; vec2 cc;
    vec4 Lc = cityLot(vAtW.xz - hn * uCity.y * 0.9 * facade, r3c, cc);
    float roof = (1.0 - facade) * smoothstep(0.35, 0.65, tm.g);
    float bld = max(facade, roof);
    float seed = Lc.w, seed2 = Lc.z;
    float along = an.x > an.z ? vAtW.z : vAtW.x;
    float aa = 1.0 - smoothstep(450.0, 1700.0, camD);
    vec3 alb; float rgh; vec3 em = vec3(0.0);
    if (uCity2.y < 1.5) {
      // ---- neon megacity: glass towers, lit windows, light bands and signs
      vec2 wuv = vec2(along / 3.4, vAtW.y / 4.0); vec2 wid = floor(wuv), wf = fract(wuv);
      float win = step(0.16, wf.x) * step(wf.x, 0.84) * step(0.25, wf.y) * step(wf.y, 0.8);
      float lit = step(0.6, hash12(wid * vec2(1.0, 1.7) + seed * 91.0)) * step(0.22, hash12(vec2(wid.y, seed * 7.0)));
      vec3 wc = mix(vec3(1.0, 0.74, 0.4), vec3(0.5, 0.78, 1.0), step(0.55, hash12(vec2(seed * 31.0, floor(wid.y / 6.0)))));
      float wl = mix(0.17, win * lit, aa);
      vec3 neon = seed < 0.25 ? vec3(1.0, 0.1, 0.55) : seed < 0.5 ? vec3(0.08, 0.9, 1.0) : seed < 0.75 ? vec3(1.0, 0.5, 0.08) : vec3(0.55, 0.28, 1.0);
      vec3 neon2 = seed2 < 0.5 ? vec3(0.08, 0.9, 1.0) : vec3(1.0, 0.1, 0.55);
      float band = step(0.95, fract(vAtW.y / (28.0 + seed2 * 46.0) + seed)) * step(0.3, seed2);
      float edge = (1.0 - smoothstep(0.0, 1.6, Lc.x + 0.6)) * step(0.62, seed) * 0.0;
      vec2 sg = vec2(floor(along / 18.0), floor(vAtW.y / 26.0)); vec2 sf = vec2(fract(along / 18.0), fract(vAtW.y / 26.0));
      float sgn = step(0.94, hash12(sg + seed * 17.0)) * step(0.08, sf.x) * step(sf.x, 0.92) * step(0.1, sf.y) * step(sf.y, 0.9);
      float glyph = step(0.45, hash12(floor(vec2(along, vAtW.y) / 1.6) + sg * 3.0));
      float flick = 0.8 + 0.2 * sin(uTime * (3.0 + seed * 9.0) + sg.x * 5.0);
      em = wc * wl * 0.75 * (1.0 - sgn) + neon * band * 1.5 + neon2 * sgn * mix(0.4, 0.25 + 0.75 * glyph, aa) * 1.0 * flick + neon * edge;
      alb = mix(vec3(0.03, 0.035, 0.05), vec3(0.09, 0.09, 0.1), seed2) * (0.75 + 0.5 * nz2);
      rgh = mix(0.18, 0.45, seed2);
      tMetal = 0.5 * facade;
      // roofs: dark with a rim light and the odd warning beacon
      float beacon = step(0.985, hash12(floor(vAtW.xz / 6.0) + seed)) * (0.5 + 0.5 * sin(uTime * 3.0 + seed * 40.0));
      vec3 roofEm = vec3(1.0, 0.12, 0.08) * beacon * 2.0 + neon * (1.0 - smoothstep(0.0, 2.5, Lc.x - uCity.y * 0.5)) * 0.45 * step(0.5, seed2);
      em = em * facade + roofEm * roof;
      alb = mix(alb, vec3(0.045, 0.047, 0.055) * (0.7 + 0.6 * nz2), roof);
      rgh = mix(rgh, 0.8, roof);
    } else {
      // ---- orbital station: panelled hull with sparse running lights
      vec2 puv = vec2(along / 9.0, vAtW.y / 7.0); vec2 pid = floor(puv), pf = fract(puv);
      float seam = (1.0 - step(0.03, pf.x) * step(pf.x, 0.97) * step(0.04, pf.y) * step(pf.y, 0.96));
      float tone = 0.75 + 0.5 * hash12(pid + seed * 13.0);
      alb = tCol * tone * (1.0 - seam * 0.5);
      vec2 luv = vec2(along / 4.0, vAtW.y / 5.0); vec2 lid2 = floor(luv), lf2 = fract(luv);
      float lamp = step(0.955, hash12(lid2 + seed * 57.0)) * step(0.3, lf2.x) * step(lf2.x, 0.7) * step(0.4, lf2.y) * step(lf2.y, 0.6);
      vec3 lc = hash12(lid2.yx + seed) < 0.75 ? vec3(0.55, 0.9, 1.0) : vec3(1.0, 0.3, 0.15);
      float strip = step(0.985, fract(vAtW.y / (46.0 + seed2 * 30.0) + seed)) * step(0.55, seed2);
      em = (lc * mix(0.06, lamp, aa) * 2.6 + vec3(0.3, 0.85, 1.0) * strip * 1.3) * facade;
      float rl = step(0.99, hash12(floor(vAtW.xz / 5.0) + seed)) * (0.5 + 0.5 * sin(uTime * 2.0 + seed * 30.0));
      em += vec3(0.4, 0.9, 1.0) * rl * 1.2 * roof;
      rgh = 0.42 + 0.3 * hash12(pid + 3.0);
      tMetal = 0.45;
    }
    tCol = mix(tCol, alb, bld); diffuseColor.rgb = tCol;
    tRough = mix(tRough, rgh, bld);
    tNf = normalize(mix(tNf, tNw, bld * 0.85));
    tMetal *= bld;
    cityEm = em * bld;
    // street level: lane lights in the gaps between lots, a faint grid on the open floor
    if (uCity2.y < 1.5) {
      float r3g; vec2 cg; vec4 Lg = cityLot(vAtW.xz, r3g, cg);
      float street = (1.0 - bld) * (1.0 - step(uCity.y * 0.5, Lg.x)) * step(0.02, tm.r);
      float dash = step(0.5, fract((vAtW.x + vAtW.z) / 9.0));
      vec2 gg = abs(fract(vAtW.xz / 28.0) - 0.5);
      float grid = (1.0 - smoothstep(0.0, 0.012, min(gg.x, gg.y))) * (1.0 - bld) * (1.0 - smoothstep(300.0, 900.0, camD));
      cityEm += vec3(1.0, 0.6, 0.25) * street * dash * 0.35 + vec3(0.1, 0.7, 1.0) * grid * 0.22 * (1.0 - tm.b);
      tRough = mix(tRough, 0.35, (1.0 - bld) * 0.8);
    }
  }
`;

// ---------------------------------------------------------------------------------------------------------------
// [tg] Layered photo ground (TERRAIN_PBR). Six layers in two texture arrays (see packLayers and src/drift/ground.js):
//   0 rock (three-way projection, two scales)  1 scree  2 base  3 patches  4 road shoulder  5 cover
// Every layer has albedo, normal, roughness, AO and height; transitions are height-blended so stones, tufts and
// ledges poke through instead of cross-fading. TG_KIND: 0 meadow valley, 1 snow, 2 desert, 3 concrete apron, 4 hull.
// TG_Q: 0 low (near copy only where close, no far normals), 1 medium, 2 high.
const TERRAIN_PBR_PARS = /* glsl */`
  uniform sampler2D tTN, tTM, tGM, tNoise; uniform highp sampler2DArray tLA, tLN;
  uniform vec4 uMap; uniform float uLS[6]; uniform vec3 uLT[6]; uniform float uLM[6]; uniform vec3 uLC[6];
  float tgFar;                                    // 0 near .. ~0.8 far: photos settle toward their mean colour so no repeat shows from the air
  uniform vec4 uGA, uGB, uGC, uGD; uniform vec3 uVarA, uVarB, uStrA, uStrB; uniform float uTime;
  #ifdef TG_COAST
  uniform vec4 uGJ;        // [cc2] sea level, beach height, terrace cap, bed dip
  #endif
  #ifdef TG_DUST
  uniform vec4 uGDu;       // [atmo] snow dusting: amount, altitude where it starts, its softness (m), sparkle
  #endif
  #ifdef TG_BEACH
  uniform vec4 uGE, uGF, uGG, uGH, uGI;   // [isl3] uGH, uGI: the lava flow (capsule ends, radius); [isl2] uGG: the climb's centre x, z, radius, height where the cinder starts; sea level, beach height, bare-ash altitude, its softness | black-sand share, wet-sand band (m), -, -
  #endif
  const mat2 TGR = mat2(0.8, -0.6, 0.6, 0.8);
  float tgLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  float tgHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  // flat-projected layer: the photo at its real size up close, a 4.3x larger rotated copy beyond; up close the large
  // copy still modulates brightness, so no repeat is visible at any distance
  void tgTop(float L, vec2 p, vec2 dpx, vec2 dpy, float nearW, out vec4 A, out vec4 N){
    int li = int(L + 0.5); float s = uLS[li], s2 = s * 0.23;
    vec2 uf = TGR * p * s2 + 0.37, fx = TGR * dpx * s2, fy = TGR * dpy * s2;
    vec4 Af = textureGrad(tLA, vec3(uf, L), fx, fy);
    #if TG_Q >= 1
    vec4 Nf = textureGrad(tLN, vec3(uf, L), fx, fy); Nf.xy = (Nf.xy - 0.5) * TGR * 1.3 + 0.5;
    #else
    vec4 Nf = vec4(0.5, 0.5, 1.0, 0.5);
    #endif
    if (nearW > 0.004) {
      vec3 uv = vec3(p * s, L);
      vec4 An = textureGrad(tLA, uv, dpx * s, dpy * s), Nn = textureGrad(tLN, uv, dpx * s, dpy * s);
      An.rgb *= mix(1.0, tgLum(Af.rgb) / uLM[li], 0.5);
      A = mix(Af, An, nearW); N = mix(Nf, Nn, nearW);
    } else { A = Af; N = Nf; }
    A.rgb = mix(A.rgb, uLC[li], tgFar);
  }
  // one side (or top) projection of the rock layer: mid scale + a 4.8x larger copy that carries the big crags
  void tgSide(vec2 p, vec2 dpx, vec2 dpy, float nearW, out vec4 A, out vec4 N){
    float s = uLS[0], s2 = s * 0.21;
    vec3 uf = vec3(p * s2 + 0.19, 0.0);
    vec4 Af = textureGrad(tLA, uf, dpx * s2, dpy * s2);
    #if TG_Q >= 1
    vec4 Nf = textureGrad(tLN, uf, dpx * s2, dpy * s2); Nf.xy = (Nf.xy - 0.5) * 1.25 + 0.5;
    #else
    vec4 Nf = vec4(0.5, 0.5, 1.0, 0.5);
    #endif
    if (nearW > 0.004) {
      vec3 uv = vec3(p * s, 0.0);
      vec4 An = textureGrad(tLA, uv, dpx * s, dpy * s), Nn = textureGrad(tLN, uv, dpx * s, dpy * s);
      An.rgb *= mix(1.0, tgLum(Af.rgb) / uLM[0], 0.7);
      Nn.xy += Nf.xy - 0.5; Nn.z *= mix(1.0, Nf.z, 0.7); Nn.w = Nn.w * 0.45 + Nf.w * 0.55;
      A = mix(Af, An, nearW); N = mix(Nf, Nn, nearW);
    } else { A = Af; N = Nf; }
    A.rgb = mix(A.rgb, uLC[0], tgFar * 0.35);
  }
`;

const TERRAIN_PBR_COLOR = /* glsl */`
  vec2 tuv = (vAtW.xz - uMap.xy) * uMap.zw;
  vec4 tn = texture2D(tTN, tuv); vec4 tm = texture2D(tTM, tuv); vec4 gm = texture2D(tGM, tuv);
  vec3 tNw; tNw.xz = tn.rg * 2.0 - 1.0; tNw.y = sqrt(max(1.0 - dot(tNw.xz, tNw.xz), 0.0004));
  float tAO = tn.b; float macro = tn.a; float tMetal = 0.0; vec3 cityEm = vec3(0.0);
  float camD = length(vAtW - cameraPosition);
  vec3 dPx = dFdx(vAtW), dPy = dFdy(vAtW);
  ${ENV4_OFF ? '' : 'vec3 e4T = vec3(1.0);   // [env4] a tint over the turf layers together (base, patches, scree), not the base layer alone: applied before the cover'}
  float nzA = texture2D(tNoise, vAtW.xz * 0.0031).r, nzB = texture2D(tNoise, vAtW.xz * 0.023).g, nzC = texture2D(tNoise, vAtW.xz * 0.17).r;
  // where layers go is decided on a wider footprint than the shading normal: borders follow the land, not the height grid
  vec2 tnS = texture2D(tTN, tuv, 1.6).rg * 2.0 - 1.0;
  float slope = 1.0 - sqrt(max(1.0 - dot(tnS, tnS), 0.0004));
  tAO = 0.25 + 0.75 * tAO;                                        // light bounced between the walls: canyon floors are never black
  float roadD = gm.r * 24.0, cliff = gm.g, riverW = gm.b, patchN = gm.a;
  #if TG_Q == 0
  float nearG = 1.0 - smoothstep(14.0, 40.0, camD), nearR = 1.0 - smoothstep(30.0, 110.0, camD);
  #else
  float nearG = 1.0 - smoothstep(22.0, 70.0, camD), nearR = 1.0 - smoothstep(45.0, 190.0, camD);
  #endif
  vec4 cA, cN; vec3 col, dN; vec2 nT; float rgh, aoD, hAcc, bl, bx;
  tgFar = smoothstep(110.0, 420.0, camD) * 0.8;
  #define TG_BLEND(WGT, HGT) (bx = (WGT) + ((HGT) - hAcc) * 2.2 * (WGT) * (1.0 - (WGT)), smoothstep(0.33, 0.67, bx))
  #define TG_OVER(LYR, WGT) if ((WGT) > 0.004) { tgTop(LYR, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN); bl = TG_BLEND(WGT, cN.w); col = mix(col, cA.rgb * uLT[int(LYR)], bl); rgh = mix(rgh, cA.a, bl); nT = mix(nT, cN.xy * 2.0 - 1.0, bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl); }
#if TG_KIND <= 2
  // ---- where each layer belongs
  float brk = (nzB - 0.5) * 0.14 + (nzC - 0.5) * 0.07;
  float wRock = smoothstep(uGA.x, uGA.y, slope + brk * 1.3 + cliff * 0.16);                          // faces; ledges inside a cliff band lean to rock too
  float foot = (1.0 - tAO) * 0.32 + max(tm.a - 0.5, 0.0) * 0.6;            // hemmed in and concave: where rubble collects
  float wScree = smoothstep(uGA.x * 0.68, uGA.x * 1.0, slope + brk + foot) * uGA.z;
  float flatW = 1.0 - smoothstep(0.2, 0.36, slope);
  float wShould = (1.0 - smoothstep(uGB.x, uGB.x + uGB.y, roadD + (nzC - 0.5) * 1.0 + (patchN - 0.5) * 1.6)) * flatW;
  float wAlt, wCover;
  vec3 baseTint = uLT[2] * mix(uVarA, uVarB, smoothstep(0.3, 0.7, macro * 0.5 + nzA * 0.5));
  #ifdef TG_MOW
  // [polishN] a mown venue: stripes of light and dark turf parallel to the track (the mower's passes, ~2.5 m wide) across the
  // run-off grass, fading out past ~20 m and before the shoulder; softened with distance so they never shimmer
  { float mw = (1.0 - smoothstep(16.0, 22.0, roadD)) * smoothstep(uGB.x + 0.6, uGB.x + 2.2, roadD) * flatW * (1.0 - tgFar);
    float st = smoothstep(0.3, 0.7, abs(fract(roadD / 5.0 + (nzC - 0.5) * 0.04) - 0.5) * 2.0);
    baseTint *= 1.0 + mw * (st - 0.5) * TG_MOW;${ENV4_OFF ? '' : `
    // [env4] the infield is not one even green: richer, darker turf in patches and where water lies (the hollows, the wet
    // mask), sun-scorched paler patches on the crowns and banks, and a dry, worn band along the track edges where cars run
    // wide (ragged, broken by noise); out to the whole infield (not only the mown 20 m)
    { float pa = texture2D(tNoise, vAtW.xz * 0.061 + vec2(0.41, 0.13)).g, pb = texture2D(tNoise, vAtW.xz * 0.0125 + vec2(0.77, 0.29)).r;
      float damp = smoothstep(0.38, 0.58, pb * 0.5 + pa * 0.3 + (nzC - 0.5) * 0.25 + max(tm.a - 0.5, 0.0) * 1.4 + tm.b * 0.6 + (1.0 - tAO) * 0.3);
      float scorch = smoothstep(0.33, 0.53, (1.0 - pb) * 0.45 + pa * 0.35 + (nzC - 0.5) * 0.35 + slope * 1.2 - max(tm.a - 0.5, 0.0));
      float edgeW = (1.0 - smoothstep(uGB.x + 0.6, uGB.x + 6.5, roadD + (nzC - 0.5) * 3.0 + (pa - 0.5) * 4.0)) * flatW;
      edgeW *= 0.35 + 0.65 * smoothstep(0.3, 0.6, pa + (nzC - 0.5) * 0.4);
      e4T *= mix(vec3(1.0), vec3(0.52, 0.66, 0.46), sqrt(damp));
      e4T *= mix(vec3(1.0), vec3(1.42, 1.27, 0.66), clamp(max(sqrt(scorch) * 0.85, edgeW * 0.85), 0.0, 1.0)); }`} }
  #endif
  #if TG_KIND == 0
    wScree = max(wScree, riverW * smoothstep(0.3, 0.55, patchN * 0.6 + riverW * 0.5) * uGA.z);          // gravel bars along the river
    float worn = (1.0 - smoothstep(uGB.x + 0.5, uGB.x + 5.0, roadD)) * 0.45;                             // thin, trodden grass behind the shoulder
    wAlt = clamp(smoothstep(0.64, 0.8, patchN + tm.g * 0.16 + slope * 0.7) + worn, 0.0, 1.0) * uGA.w;
    wCover = smoothstep(0.45, 0.8, tm.g * 0.75 + (patchN - 0.5) * 0.7 + (nzC - 0.5) * 0.3) * uGD.z;       // leaf litter in drifts under the trees
    #ifdef TG_FEATHER
    // [highland] patches that feather into each other: a wide, noisy transition (three noise scales) with streaks that run down
    // the fall line (bands constant along the slope's direction, varying across it), so heather and grass interfinger
    // [hlpolish2] the streaks are noise stretched down the fall line (irregular widths and lengths), not a sine across it: the
    // regular ~11 m period read as wavy parallel contour stripes / terracing on the heather slopes
    { vec2 fl = tnS / max(length(tnS), 1e-3); float across = dot(vAtW.xz, vec2(-fl.y, fl.x)), along = dot(vAtW.xz, fl);
      float streak = (texture2D(tNoise, vec2(across * 0.043, along * 0.0075) + vec2(0.37, 0.11)).r * 0.65 + texture2D(tNoise, vec2(across * 0.11, along * 0.02) + vec2(0.71, 0.53)).r * 0.35) * smoothstep(0.08, 0.35, slope);
      float f = patchN + tm.g * 0.12 + slope * 0.55 + (nzB - 0.5) * 0.5 + (nzC - 0.5) * 0.35 + (streak - 0.5) * 0.3;
      wAlt = clamp(smoothstep(0.5, 0.95, f) + worn, 0.0, 1.0) * uGA.w;
      wCover = smoothstep(0.4, 0.95, tm.g * 0.75 + (patchN - 0.5) * 0.6 + (nzB - 0.5) * 0.45 + (nzC - 0.5) * 0.3 - slope * 0.6) * uGD.z; }
    #endif
    #ifdef TG_BEACH
    float ySea = vAtW.y - uGE.x, bNz = (nzA - 0.5) * 1.8 + (nzB - 0.5) * 0.9 + (macro - 0.5) * 1.2;
    float wBeach = (1.0 - smoothstep(uGE.y * 0.6, uGE.y, ySea + bNz)) * (1.0 - smoothstep(0.28, 0.5, slope - max(0.0, 1.2 - ySea) * 0.25));   // [isl] sand from the waterline up the gentle shore
    float wAsh = smoothstep(uGE.z - uGE.w, uGE.z + uGE.w, vAtW.y + (macro - 0.5) * 70.0 + (nzA - 0.5) * 40.0 + (patchN - 0.5) * 18.0);   // [isl] bare cinder and ash above the vegetation line
    wAsh = max(wAsh, (1.0 - smoothstep(uGG.z * 0.65, uGG.z, length(vAtW.xz - uGG.xy) + (macro - 0.5) * 40.0)) * smoothstep(uGG.w, uGG.w + 9.0, vAtW.y + (nzA - 0.5) * 8.0 + (patchN - 0.5) * 6.0) * (1.0 - smoothstep(uGG.w + 45.0, uGG.w + 75.0, vAtW.y + (macro - 0.5) * 30.0)) * 0.96);   // [isl2] the climb: dark cinder and basalt round the road up the flank
    // [isl3] the climb and the ash: outcrops of the basalt breaking through the cinder in broad irregular patches (mixed
    // materials, never one texture over a whole hillside)
    float outc = smoothstep(0.58, 0.7, texture2D(tNoise, vAtW.xz * 0.0105 + vec2(0.17, 0.43)).r * 0.65 + nzB * 0.25 + (macro - 0.5) * 0.3 + slope * 0.35);
    wRock = max(wRock, outc * wAsh * 0.95);
    // [isl3] the canyon's lava flow: young aa, bare and black, rubble on every flat, the cut faces sheer
    vec2 lvU = uGH.zw - uGH.xy, lvP = vAtW.xz - uGH.xy; float lvD = length(lvP - lvU * clamp(dot(lvP, lvU) / max(dot(lvU, lvU), 1.0), 0.0, 1.0));
    float wLava = uGI.x > 0.0 ? (1.0 - smoothstep(uGI.x * 0.62, uGI.x, lvD + (macro - 0.5) * 50.0 + (nzA - 0.5) * 30.0 + (patchN - 0.5) * 14.0)) * (1.0 - wBeach) : 0.0;
    wRock = max(wRock, wLava * smoothstep(0.16, 0.4, slope + brk + (nzC - 0.5) * 0.12));
    wScree = max(wScree * mix(0.3, 1.0, wAsh), max(wAsh, wLava)); wAlt *= 1.0 - max(wAsh, wLava); wCover *= 1.0 - max(wAsh, wLava * 0.92);   // below the ash line steep jungle slopes stay green
    #endif
    #ifdef TG_COAST
    // [cc2] pocket beaches and cobble at the foot of the bluffs: sand from the tide line up the gentle ground, cobbles where it steepens
    float ySeaC = vAtW.y - uGJ.x, cNz = (nzA - 0.5) * 1.4 + (nzB - 0.5) * 0.8 + (macro - 0.5) * 1.0;
    float wBeachC = (1.0 - smoothstep(uGJ.y * 0.55, uGJ.y, ySeaC + cNz)) * (1.0 - smoothstep(0.3, 0.55, slope));
    wScree = max(wScree, (1.0 - smoothstep(uGJ.y * 0.8, uGJ.y * 1.8, ySeaC + cNz)) * smoothstep(0.2, 0.42, slope) * 0.9);
    wAlt *= 1.0 - wBeachC; wCover *= 1.0 - wBeachC;${ENV4_OFF ? '' : `
    // [env4] the golden hillside broken up (one tint over the whole slope read as a painted sheet): grey-green grass down the
    // swales, brown grazed / burnt-off drifts, bleached straw on the convex ground, and sandstone outcrops breaking through
    // on the moderate slopes above the road (the rock layer, triplanar: only where they show)
    { float hp = texture2D(tNoise, vAtW.xz * 0.0085 + vec2(0.61, 0.27)).g * 0.6 + nzB * 0.25 + (macro - 0.5) * 0.3;   // ~120 m drifts
      float hq = texture2D(tNoise, vAtW.xz * 0.031 + vec2(0.23, 0.83)).r;                                              // ~30 m break-up
      float up = (1.0 - wBeachC) * smoothstep(uGB.x + 3.0, uGB.x + 14.0, roadD);
      float swale = smoothstep(0.5, 0.66, tm.a + (hq - 0.5) * 0.3 + (1.0 - tAO) * 0.2);
      float burnt = smoothstep(0.46, 0.6, hp + (hq - 0.5) * 0.35), pale = smoothstep(0.58, 0.76, (1.0 - hp) * 0.7 + hq * 0.5 - (tm.a - 0.5));
      e4T *= mix(vec3(1.0), vec3(0.76, 0.83, 0.64), swale * 0.8 * up);
      e4T *= mix(vec3(1.0), vec3(0.8, 0.69, 0.55), burnt * 0.65 * up);
      e4T *= mix(vec3(1.0), vec3(1.1, 1.06, 0.97), pale * 0.6 * up);
      float oc = smoothstep(0.63, 0.71, texture2D(tNoise, vAtW.xz * 0.019 + vec2(0.53, 0.09)).r * 0.6 + hq * 0.2 + slope * 0.9 + (macro - 0.5) * 0.2);
      wRock = max(wRock, oc * up * smoothstep(0.08, 0.22, slope)); wAlt *= 1.0 - oc * up; }`}
    #endif
  #elif TG_KIND == 1
    wAlt = smoothstep(0.6, 0.74, patchN) * uGA.w;
    float snowLine = smoothstep(uGB.z - uGB.w, uGB.z + uGB.w, vAtW.y + (macro - 0.5) * 60.0 + (nzA - 0.5) * 30.0);
    float gpFarS = smoothstep(200.0, 750.0, camD);   // [gp] far off the snow edge on the stepped faces softens into patches instead of crisp contour rings (marbling)
    wCover = snowLine * (1.0 - smoothstep(uGC.x - 0.1 - 0.22 * gpFarS, uGC.x + 0.08 + 0.22 * gpFarS, slope + brk * 1.2 - max(tm.a - 0.5, 0.0) * 0.5
      + ((nzA - 0.5) * 0.3 + (nzB - 0.5) * 0.2) * smoothstep(120.0, 420.0, camD)));
  #else
    // [rr] canyon country: talus over every bench and slope (rubble shed by the risers), clay pans in the hollows of the
    // flats, red drift sand banked in the lee and in long tongues, desert pavement between
    wScree = max(wScree, smoothstep(0.035, 0.11, slope + brk * 0.6 + foot * 0.5) * uGA.z);
    wAlt = smoothstep(0.56, 0.7, patchN * 0.7 + max(tm.a - 0.5, 0.0) * 0.8 + (nzA - 0.5) * 0.4) * (1.0 - smoothstep(0.02, 0.07, slope)) * uGA.w;
    wCover = smoothstep(0.58, 0.74, nzB * 0.4 + nzA * 0.3 + macro * 0.3 + max(tm.a - 0.5, 0.0) * 1.2) * (1.0 - smoothstep(0.05, 0.14, slope));
    // slickrock: bare sandstone breaking through the floor in broad sheets, kept off the shoulder
    float slick = texture2D(tNoise, vAtW.xz * 0.0047 + vec2(0.13, 0.71)).g * 0.6 + nzB * 0.25 + (macro - 0.5) * 0.3 + (tm.a - 0.5) * -0.4;
    float wSlick = smoothstep(0.515, 0.54, slick) * smoothstep(uGB.x + 4.0, uGB.x + 12.0, roadD) * (1.0 - wCover);
    wRock = max(wRock, wSlick); wAlt *= 1.0 - wSlick;
  #endif
  // ---- flat-projected layers
  #ifdef TG_ROCKSKIP
  // [kperf] where the rock covers the ground whole (wRock >= 0.9: TG_BLEND is 1 whatever the heights, as |h - hAcc| <= 1),
  // the turf, alt and scree layers under it are overwritten: not sampled at all (the same pixel, ~10-20 fewer fetches on
  // Karst's walls). ground.rockSkip
  col = vec3(0.0); rgh = 1.0; nT = vec2(0.0); aoD = 1.0; hAcc = 0.5;
  if (wRock < 0.9) {
  #endif
  tgTop(2.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN);
  col = cA.rgb * baseTint; rgh = cA.a; nT = cN.xy * 2.0 - 1.0; aoD = cN.z; hAcc = cN.w;
  TG_OVER(3.0, wAlt)
  #ifdef TG_SCREE3
  // [cut2] scree projected three ways on the steep cut faces (a top-down projection smears it into streaks on a 45-50 degree
  // road cut): weights from the normal, as the rock's (ground.scree3)
  if (wScree > 0.004) {
    vec3 sw = abs(tNw); sw *= sw; sw *= sw; sw *= step(vec3(0.04), sw / (sw.x + sw.y + sw.z)); sw /= (sw.x + sw.y + sw.z);
    vec4 sA = vec4(0.0), sN = vec4(0.0);
    if (sw.y > 0.0) { tgTop(1.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN); sA += cA * sw.y; sN += cN * sw.y; }
    if (sw.x > 0.0) { tgTop(1.0, vAtW.zy + 7.1, dPx.zy, dPy.zy, nearG, cA, cN); sA += cA * sw.x; sN += cN * sw.x; }
    if (sw.z > 0.0) { tgTop(1.0, vAtW.xy + 3.3, dPx.xy, dPy.xy, nearG, cA, cN); sA += cA * sw.z; sN += cN * sw.z; }
    bl = TG_BLEND(wScree, sN.w); col = mix(col, sA.rgb * uLT[1], bl); rgh = mix(rgh, sA.a, bl); nT = mix(nT, (sN.xy * 2.0 - 1.0) * sw.y + (sN.xy * 2.0 - 1.0) * 0.5 * (1.0 - sw.y), bl); aoD = mix(aoD, sN.z, bl); hAcc = mix(hAcc, sN.w, bl);
  }
  #else
  TG_OVER(1.0, wScree)
  #endif
  #ifdef TG_ROCKSKIP
  }
  #endif
  dN = vec3(nT.x, 0.0, nT.y);
  // ---- rock
  if (wRock > 0.004) {
    vec3 tw = abs(tNw); tw *= tw; tw *= tw; tw *= tw; tw *= step(vec3(0.03), tw / (tw.x + tw.y + tw.z)); tw /= (tw.x + tw.y + tw.z);
    vec4 rA = vec4(0.0), rN = vec4(0.0); vec3 rD = vec3(0.0); vec2 n2;
    if (tw.x > 0.0) { tgSide(vAtW.zy, dPx.zy, dPy.zy, nearR, cA, cN); rA += cA * tw.x; rN += cN * tw.x; n2 = cN.xy * 2.0 - 1.0; rD += vec3(0.0, n2.y, n2.x) * tw.x; }
    if (tw.z > 0.0) { tgSide(vAtW.xy + 13.7, dPx.xy, dPy.xy, nearR, cA, cN); rA += cA * tw.z; rN += cN * tw.z; n2 = cN.xy * 2.0 - 1.0; rD += vec3(n2.x, n2.y, 0.0) * tw.z; }
    if (tw.y > 0.0) { tgSide(vAtW.xz + 31.3, dPx.xz, dPy.xz, nearR, cA, cN); rA += cA * tw.y; rN += cN * tw.y; n2 = cN.xy * 2.0 - 1.0; rD += vec3(n2.x, 0.0, n2.y) * tw.y; }
    vec3 rc = rA.rgb * uLT[0];
    // bedding colour (sandstone) and run-off streaks down the faces
    float sy = vAtW.y * uGC.z + (nzA - 0.5) * 0.6 + (macro - 0.5) * 1.2;
    float band = texture2D(tNoise, vec2(sy * 0.61, 0.37)).r, band2 = texture2D(tNoise, vec2(sy * 2.3, 0.71)).g;
    rc *= mix(vec3(1.0), mix(uStrB, uStrA, smoothstep(0.36, 0.64, band)) * (0.84 + 0.32 * band2), uGC.y);
    float stX = texture2D(tNoise, vec2(vAtW.z * 0.085, vAtW.y * 0.0055)).g, stZ = texture2D(tNoise, vec2(vAtW.x * 0.085, vAtW.y * 0.0055 + 0.5)).g;
    float st = (stX * tw.x + stZ * tw.z) / max(tw.x + tw.z, 1e-3);
    #if TG_KIND == 2
    {
      // [rr] sandstone: thick lithologic units by height (pale bleached caprock, Navajo orange, deep Kayenta red-brown) that
      // wander with the beds; thin cross-bedded laminae; desert varnish hanging in dark streaks from every brow; open
      // vertical joints. Replaces the generic strata / streak below.
      float uy = vAtW.y * 0.045 + (macro - 0.5) * 0.9 + (nzA - 0.5) * 0.5;
      float un = texture2D(tNoise, vec2(uy * 0.37, 0.61)).r;
      vec3 unitC = mix(vec3(0.78, 0.6, 0.56), vec3(1.0), smoothstep(0.3, 0.45, un));                     // red-brown siltstone below ...
      unitC = mix(unitC, vec3(1.28, 1.12, 1.0), smoothstep(0.66, 0.8, un));                              // ... bleached caprock above
      float hx = (vAtW.x * tw.z + vAtW.z * tw.x) / max(tw.x + tw.z, 1e-3);
      float xb = texture2D(tNoise, vec2(vAtW.y * 0.9 + hx * 0.22, hx * 0.013)).g;                       // cross-bed laminae dipping across the face
      float lam = texture2D(tNoise, vec2(vAtW.y * 0.31 + (nzB - 0.5) * 0.4, 0.17)).r;
      vec3 sc = rA.rgb * unitC * (0.92 + 0.16 * smoothstep(0.3, 0.7, lam)) * (0.95 + 0.1 * xb);
      float jt = texture2D(tNoise, vec2(hx * 0.043, vAtW.y * 0.0017)).r;                                 // joints: thin dark verticals
      float jl = 1.0 - smoothstep(0.006, 0.03, abs(jt - 0.5));
      float vs = texture2D(tNoise, vec2(hx * 0.29, vAtW.y * 0.006 + 0.3)).g * 0.6 + texture2D(tNoise, vec2(hx * 0.9, vAtW.y * 0.02)).r * 0.4;
      float vband = smoothstep(0.4, 0.56, texture2D(tNoise, vec2(hx * 0.013, 0.83)).r);                 // varnish curtains come and go along a wall
      float varn = smoothstep(0.49, 0.63, vs) * vband * smoothstep(0.28, 0.55, slope) * uGC.w;            // desert varnish streaks hanging down the faces
      sc = mix(sc, vec3(tgLum(sc)) * vec3(0.4, 0.3, 0.27), varn * 0.7);
      sc *= 1.0 - jl * 0.5 * smoothstep(0.3, 0.55, slope) * (1.0 - tgFar);
      rc = mix(rc, sc * uLT[0], uGC.y);
    }
    #else
    rc *= mix(1.0, mix(0.7, 1.08, smoothstep(0.36, 0.62, st)), uGC.w * smoothstep(0.35, 0.6, slope));
    #endif
    #if TG_KIND == 1 || defined(TG_ROCKVAR)   // [polishN] ground.rockVar: the alpine wall variation on another kind (Skyreach Valley)
    {
      // [gp] alpine faces: tone and hue drift at two big scales (warm gneiss / cool limestone, sun-bleached / lichen-dark
      // patches) so no stretch of wall repeats the photo; dipping beds of darker and paler rock; dark seep lines below brows
      float m1 = texture2D(tNoise, vAtW.xz * 0.0013 + 0.21).r, m2 = texture2D(tNoise, (vAtW.xz + vAtW.y * 0.8) * 0.0072 + 0.53).g;
      rc *= mix(vec3(1.08, 1.0, 0.9), vec3(0.86, 0.93, 1.04), smoothstep(0.32, 0.68, m1)) * (0.8 + 0.36 * smoothstep(0.22, 0.78, m2));
      float bedK = vAtW.y * 0.085 + dot(vAtW.xz, vec2(0.019, -0.012)) + (nzA - 0.5) * 1.4 + (macro - 0.5) * 1.8;
      float bed = texture2D(tNoise, vec2(bedK * 0.37, 0.29)).r, bedF = texture2D(tNoise, vec2(bedK * 1.9, 0.61)).g;
      rc *= mix(1.0, mix(0.86, 1.08, smoothstep(0.3, 0.7, bed)) * (0.94 + 0.12 * bedF), 1.0 - tgFar);   // beds only up close: far off they read as marbling
      float hx = (vAtW.x * tw.z + vAtW.z * tw.x) / max(tw.x + tw.z, 1e-3);
      float seep = smoothstep(0.55, 0.7, texture2D(tNoise, vec2(hx * 0.21, vAtW.y * 0.008 + 0.4)).r * 0.7 + texture2D(tNoise, vec2(hx * 0.8, vAtW.y * 0.03)).g * 0.3);
      rc *= 1.0 - 0.35 * seep * smoothstep(0.45, 0.7, slope) * (1.0 - tgFar);
    }
    #endif
    #if defined(TG_BEACH) && TG_KIND == 0
    {
      // [isl3] volcanic faces: stacked lava-flow units (dense dark cores, red-brown rubbly clinker between them) that wander
      // and pinch out along a face, tone drifting at two big scales, gullies streaking down the fall line, so no stretch
      // of the volcano's flanks repeats the photo
      float m1 = texture2D(tNoise, vAtW.xz * 0.0013 + 0.21).r, m2 = texture2D(tNoise, (vAtW.xz + vAtW.y * 0.8) * 0.0072 + 0.53).g;
      rc *= mix(vec3(1.06, 0.95, 0.88), vec3(0.8, 0.82, 0.86), smoothstep(0.32, 0.68, m1)) * (0.76 + 0.42 * smoothstep(0.2, 0.8, m2));
      float bedK = vAtW.y * 0.2 + dot(vAtW.xz, vec2(0.011, -0.007)) + (nzA - 0.5) * 1.6 + (macro - 0.5) * 2.4;
      float bed = texture2D(tNoise, vec2(bedK * 0.37, 0.29)).r, bedF = texture2D(tNoise, vec2(bedK * 2.1, 0.61)).g;
      float clink = smoothstep(0.56, 0.7, bed) * (1.0 - tgFar * 0.6);
      rc = mix(rc, rc * vec3(1.3, 0.86, 0.68) * (0.8 + 0.4 * bedF), clink * 0.65);
      rc *= mix(1.0, 0.9 + 0.2 * bedF, 1.0 - tgFar);
      float hx = (vAtW.x * tw.z + vAtW.z * tw.x) / max(tw.x + tw.z, 1e-3);
      float gul = smoothstep(0.58, 0.74, texture2D(tNoise, vec2(hx * 0.047, vAtW.y * 0.0042 + 0.2)).r * 0.75 + texture2D(tNoise, vec2(hx * 0.21, vAtW.y * 0.017)).g * 0.25);
      rc *= 1.0 - 0.38 * gul * smoothstep(0.3, 0.6, slope);
      rN.z *= 1.0 - 0.3 * clink;
    }
    #endif
    #if defined(TG_COAST) && TG_KIND == 0
    {
      // [cc2] California sea bluffs (Big Sur, Malibu): the photo is orange Navajo sandstone, graded here to buff sandstone and
      // grey Monterey shale in dipping beds; a crumbly orange-brown cap of marine-terrace sand and cobbles under the brow;
      // dark seep streaks and green algae where water runs down; tafoni hollows; wet rock, black barnacles and weed at the tide line
      float lum = tgLum(rc);
      float bedK = vAtW.y * 0.34 + dot(vAtW.xz, vec2(0.6, 0.35)) * uGJ.w + (nzA - 0.5) * 1.3 + (macro - 0.5) * 1.6;
      float bed = texture2D(tNoise, vec2(bedK * 0.37, 0.29)).r, bedF = texture2D(tNoise, vec2(bedK * 2.3, 0.61)).g;
      vec3 sandC = mix(vec3(lum), rc, 0.28) * vec3(1.12, 1.01, 0.86), shaleC = vec3(lum) * vec3(0.8, 0.78, 0.76);
      vec3 cc = mix(sandC, shaleC, smoothstep(0.5, 0.66, bed) * 0.85) * (0.86 + 0.28 * bedF);
      float m1 = texture2D(tNoise, vAtW.xz * 0.0016 + 0.41).r;
      cc *= mix(vec3(1.06, 1.0, 0.92), vec3(0.9, 0.92, 0.96), smoothstep(0.35, 0.65, m1));                   // warm sandstone headlands, greyer shale ones
      float hx = (vAtW.x * tw.z + vAtW.z * tw.x) / max(tw.x + tw.z, 1e-3);
      float cap = uGJ.z * (1.0 - smoothstep(5.0, 9.5, roadD + (nzB - 0.5) * 3.0)) * smoothstep(0.3, 0.55, slope);   // under the brow, beside the road
      vec3 terr = vec3(lum) * vec3(1.32, 0.98, 0.7) * (0.8 + 0.4 * texture2D(tNoise, vAtW.xz * 0.37 + vAtW.y * 0.21).g);
      cc = mix(cc, terr, cap * 0.85);
      float seep = smoothstep(0.6, 0.74, texture2D(tNoise, vec2(hx * 0.11, vAtW.y * 0.006 + 0.2)).r * 0.75 + texture2D(tNoise, vec2(hx * 0.5, vAtW.y * 0.02)).g * 0.25) * smoothstep(0.4, 0.7, slope);
      cc = mix(cc, cc * vec3(0.55, 0.6, 0.5), seep * 0.6);
      float taf = smoothstep(0.66, 0.8, texture2D(tNoise, vAtW.xz * 0.21 + vAtW.y * 0.17).r) * smoothstep(0.45, 0.7, slope) * (1.0 - tgFar);
      cc *= 1.0 - 0.3 * taf;
      float yS = vAtW.y - uGJ.x, sw = 0.25 * sin(uTime * 0.55 + dot(vAtW.xz, vec2(0.031, 0.022)) + nzA * 6.0) + (nzC - 0.5) * 0.6;
      float wetR = 1.0 - smoothstep(0.6, 4.5, yS - sw);
      cc *= mix(1.0, 0.5, wetR);
      cc = mix(cc, vec3(0.05, 0.048, 0.044) * (0.8 + 0.4 * nzC), (1.0 - smoothstep(0.1, 1.5, yS - sw * 0.5)) * 0.8);
      cc = mix(cc, vec3(0.07, 0.1, 0.045), (1.0 - smoothstep(-0.8, 0.2, yS)) * 0.6);
      rc = mix(rc, cc * uLT[0], 1.0); rA.a = mix(rA.a, 0.18, wetR * 0.85);
    }
    #endif
    rc *= mix(0.8, 1.0, rN.z) * (0.9 + 0.2 * nzB) * (0.8 + 0.4 * macro);         // grime in the cracks, tone drifting across a face and across the range                              // grime in the cracks, broad tone drift
    bl = TG_BLEND(wRock, rN.w); col = mix(col, rc, bl); rgh = mix(rgh, rA.a, bl); dN = mix(dN, rD, bl); aoD = mix(aoD, rN.z, bl); hAcc = mix(hAcc, rN.w, bl);
  }
  #if TG_KIND == 1
  if (wRock > 0.004) {
    // [gp] snow held on the faces: on every ledge and crack where the rock's own relief faces up, and in lines along the
    // beds; none on the sheerest walls, broken up by noise, only where it is cold enough to lie
    vec3 rnU = normalize(tNw + dN * 1.6);
    float bedS = texture2D(tNoise, vec2((vAtW.y * 0.085 + dot(vAtW.xz, vec2(0.019, -0.012)) + (nzA - 0.5) * 1.4 + (macro - 0.5) * 1.8) * 1.3, 0.83)).g;
    float hold = (1.0 - smoothstep(0.8, 0.96, slope)) * smoothstep(0.32, 0.6, nzB * 0.7 + nzC * 0.3 + 0.25 * macro);
    float ls = max(smoothstep(0.6, 0.85, rnU.y), smoothstep(0.66, 0.74, bedS) * smoothstep(0.45, 0.7, nzA + 0.3 * nzB) * 0.75 * (1.0 - smoothstep(50.0, 160.0, camD))) * hold * smoothstep(uGB.z - uGB.w * 3.0, uGB.z, vAtW.y + (macro - 0.5) * 60.0);
    wCover = max(wCover, ls * wRock * 0.92);
  }
  #endif
  #if defined(TG_BEACH) && TG_KIND == 0
  {
    // [isl] the bare upper volcano: ash streaked down the fall line (radial about the summit), rust-red oxidised patches
    vec2 vd = vAtW.xz - uGF.zw; float va = atan(vd.y, vd.x), vr = length(vd);
    float strk = texture2D(tNoise, vec2(va * 1.59, vr * 0.0017)).r * 0.6 + texture2D(tNoise, vec2(va * 4.77, vr * 0.0043 + 0.3)).g * 0.4;
    float rust = smoothstep(0.56, 0.76, texture2D(tNoise, vAtW.xz * 0.0019 + 0.61).g + (nzB - 0.5) * 0.15);
    vec3 ashC = col * mix(0.7, 1.28, smoothstep(0.32, 0.68, strk));
    ashC = mix(ashC, vec3(tgLum(ashC)) * vec3(1.42, 0.9, 0.68), rust * 0.55);
    // [isl3] macro variation at three scales: red-brown scoria, black cinder and grey ash drift across the slope in tongues
    // and fans (no stretch of the flank repeats), finer patches of each inside them
    float m1 = texture2D(tNoise, vAtW.xz * 0.0021 + vec2(0.71, 0.13)).g, m2 = texture2D(tNoise, vAtW.xz * 0.0093 + vec2(0.29, 0.57)).r, m3 = nzB;
    vec3 tint = mix(vec3(1.18, 0.86, 0.7), vec3(0.6, 0.6, 0.62), smoothstep(0.35, 0.65, m1));
    tint = mix(tint, vec3(1.12, 1.1, 1.06), smoothstep(0.55, 0.75, m2) * 0.7) * (0.86 + 0.28 * m3);
    ashC *= mix(vec3(1.0), tint, wAsh);
    // [isl3] rills and gullies cut down the fall line (radial about the summit) at three spacings, shaded as relief: the
    // flanks read as eroded ground at every distance instead of one smooth sheet
    float rA = va * 650.0 + (texture2D(tNoise, vec2(vr * 0.0021, va * 0.31)).g - 0.5) * 9.0, rT = vr * 0.0004;   // constant angle: straight radial rills, wandering a little
    float r1 = texture2D(tNoise, vec2(rA * 0.0105, rT)).r, r2 = texture2D(tNoise, vec2(rA * 0.043 + 0.3, rT * 2.6)).g, r3 = texture2D(tNoise, vec2(rA * 0.17 + 0.7, rT * 7.0)).r;
    float e = 0.6, r1b = texture2D(tNoise, vec2((rA + e) * 0.0105, rT)).r, r2b = texture2D(tNoise, vec2((rA + e) * 0.043 + 0.3, rT * 2.6)).g, r3b = texture2D(tNoise, vec2((rA + e) * 0.17 + 0.7, rT * 7.0)).r;
    float rill = r1 * 0.5 + r2 * 0.32 + r3 * 0.18, dRill = ((r1b - r1) * 0.5 + (r2b - r2) * 0.32 * (1.0 - tgFar) + (r3b - r3) * 0.18 * (1.0 - smoothstep(60.0, 200.0, camD))) / e;
    vec3 across = normalize(vec3(-vd.y, 0.0, vd.x) + 1e-4);
    float kR = wAsh * smoothstep(0.08, 0.3, slope) * (1.0 - wBeach);
    dN += across * dRill * 6.0 * kR;
    ashC *= mix(1.0, 0.9 + 0.2 * smoothstep(0.3, 0.7, rill), kR);
    col = mix(col, ashC, wAsh);
    // fine relief that the 1 m height grid cannot carry: pebbles and rills up close (a bump read off two octaves of noise)
    if (camD < 60.0) {
      vec2 q1 = vAtW.xz * 1.9, q2 = vAtW.xz * 6.1 + 3.3; float e1 = 0.02;
      float b0 = texture2D(tNoise, q1 * 0.05).r * 0.6 + texture2D(tNoise, q2 * 0.05).g * 0.4;
      float bx1 = texture2D(tNoise, (q1 + vec2(e1 * 20.0, 0.0)) * 0.05).r * 0.6 + texture2D(tNoise, (q2 + vec2(e1 * 20.0, 0.0)) * 0.05).g * 0.4;
      float bz1 = texture2D(tNoise, (q1 + vec2(0.0, e1 * 20.0)) * 0.05).r * 0.6 + texture2D(tNoise, (q2 + vec2(0.0, e1 * 20.0)) * 0.05).g * 0.4;
      float kB = max(wAsh, wLava) * (1.0 - smoothstep(25.0, 60.0, camD)) * 2.2;
      dN += vec3(b0 - bx1, 0.0, b0 - bz1) * kB; aoD *= 1.0 - 0.25 * kB * smoothstep(0.45, 0.7, b0);
    }
    // [isl3] the climb's cut banks are human work: the faces right above the road shotcreted grey, with weep holes in rows
    {
      float cutF = wAsh * (1.0 - smoothstep(4.5, 8.5, roadD + (nzC - 0.5) * 1.5)) * smoothstep(0.4, 0.6, slope) * (1.0 - wBeach);
      vec2 hz = vec2(vAtW.x * 0.7071 + vAtW.z * 0.7071, vAtW.y);
      vec2 wc = fract(hz / vec2(2.6, 1.9)) - 0.5; float weep = 1.0 - smoothstep(0.035, 0.06, length(wc * vec2(2.6, 1.9)) / 2.0);
      vec3 shot = vec3(0.47, 0.46, 0.44) * (0.88 + 0.16 * nzC + 0.1 * (texture2D(tNoise, vAtW.xz * 0.31).r - 0.5));
      shot *= 1.0 - 0.3 * smoothstep(0.55, 0.75, texture2D(tNoise, vec2(hz.x * 0.4, hz.y * 0.05)).g);   // dark run-off streaks down the spray
      col = mix(col, mix(shot, vec3(0.05), weep * 0.9), cutF); rgh = mix(rgh, 0.88, cutF); dN *= 1.0 - 0.65 * cutF;
    }
    // [isl3] the lava flow: black-brown aa, rust where it has weathered, a faint blue-violet sheen on the fresh glassy crust
    if (wLava > 0.004) {
      float ox = smoothstep(0.55, 0.78, texture2D(tNoise, vAtW.xz * 0.013 + 0.37).g + (nzC - 0.5) * 0.2);
      vec3 lc = vec3(tgLum(col)) * mix(vec3(0.92, 0.84, 0.78), vec3(1.2, 0.84, 0.64), ox * 0.6) * (0.85 + 0.35 * nzB);
      lc += vec3(0.012, 0.012, 0.02) * smoothstep(0.6, 0.9, nzC);
      col = mix(col, lc, wLava * 0.8); rgh = mix(rgh, 0.8, wLava * 0.5); dN *= 1.0 + 0.6 * wLava;
    }
    float moss = (1.0 - max(wAsh, wLava)) * smoothstep(uGG.z * 0.8, uGG.z * 1.3, length(vAtW.xz - uGG.xy)) * (1.0 - smoothstep(0.8, 1.15, slope)) * smoothstep(0.38, 0.62, nzA * 0.6 + macro * 0.4) * 0.65;   // below the ash line the lava faces are furred with moss and ferns
    col = mix(col, vec3(tgLum(col)) * vec3(0.62, 0.95, 0.42) * 1.15, moss);
  }
  #endif
  // ---- cover, then the road shoulder on top
  float covAmt = 0.0; vec2 nc;
  if (wCover > 0.004) {
    tgTop(5.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN);
    #if TG_KIND == 1
    bx = wCover + (0.5 - hAcc) * 2.0 * wCover * (1.0 - wCover); bl = smoothstep(0.3 - 0.22 * gpFarS, 0.7 + 0.22 * gpFarS, bx);          // snow fills the low spots first
    #else
    bl = TG_BLEND(wCover, cN.w);
    #endif
    nc = cN.xy * 2.0 - 1.0; covAmt = bl;
    col = mix(col, cA.rgb * uLT[5], bl); rgh = mix(rgh, cA.a, bl); dN = mix(dN, vec3(nc.x, 0.0, nc.y), bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl);
  }
  ${ENV4_OFF ? '' : '#if TG_KIND <= 2\n  col *= mix(e4T, vec3(1.0), smoothstep(0.2, 0.6, wRock));   // [env4] over the turf and any cover on it, not the rock faces (before the shoulder gravel)\n  #endif'}
  #if defined(TG_BEACH) && TG_KIND == 0
  wShould = max(wShould, wBeach);
  #endif
  #ifdef TG_COAST
  wShould = max(wShould, wBeachC);
  #endif
  if (wShould > 0.004) {
    tgTop(4.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN);
    bl = TG_BLEND(wShould, cN.w); nc = cN.xy * 2.0 - 1.0;
    #if defined(TG_BEACH) && TG_KIND == 0
    float blk = max(smoothstep(0.44, 0.6, texture2D(tNoise, vAtW.xz * 0.0009 + vec2(0.31, 0.77)).r + (nzA - 0.5) * 0.12) * uGF.x, max(wLava, wAsh));   // [isl] black volcanic sand along part of the shore; [isl3] crushed cinder on the shoulders of the climb and the canyon
    cA.rgb = mix(cA.rgb * uLT[4], vec3(tgLum(cA.rgb)) * vec3(0.3, 0.29, 0.28), blk); cA.rgb /= uLT[4];
    #endif
    col = mix(col, cA.rgb * uLT[4], bl); rgh = mix(rgh, cA.a, bl); dN = mix(dN, vec3(nc.x, 0.0, nc.y), bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl);
    #if TG_KIND == 1
    covAmt = max(covAmt, bl);
    #endif
  }
  #if defined(TG_BEACH) && TG_KIND == 0
  {
    float swash = 0.18 * sin(uTime * 0.55 + dot(vAtW.xz, vec2(0.031, 0.022)) + nzA * 6.0) + 0.1 * sin(uTime * 0.23 + vAtW.x * 0.013);   // [isl] the wet band breathes with the swash
    float wetS = 1.0 - smoothstep(uGF.y * 0.35, uGF.y, ySea - swash + (nzC - 0.5) * 0.25);
    col *= mix(1.0, 0.52, wetS); rgh = mix(rgh, 0.16, wetS * 0.9); dN *= 1.0 - wetS * 0.55; aoD = mix(aoD, 1.0, wetS * 0.3);
  }
  #endif
  #ifdef TG_COAST
  {
    float swC = 0.2 * sin(uTime * 0.55 + dot(vAtW.xz, vec2(0.031, 0.022)) + nzA * 6.0) + 0.1 * sin(uTime * 0.23 + vAtW.x * 0.013);   // [cc2] the wet band breathes with the swash
    float wetS = 1.0 - smoothstep(0.35, 1.4, ySeaC - swC + (nzC - 0.5) * 0.25);
    col *= mix(1.0, 0.55, wetS); rgh = mix(rgh, 0.14, wetS * 0.9); dN *= 1.0 - wetS * 0.5;
  }
  #endif
  #if defined(TG_DUST) && TG_KIND == 0
  {
    // [atmo] a dusting of fresh snow (Sakura Pass): it settles on the gentler, up-facing ground above a soft altitude line,
    // fills the hollows first while tufts, stones and the steep rock poke through dark, thins under the trees' litter, and
    // up close single crystals glint in the low sun
    float up = smoothstep(0.62, 0.92, tNw.y), alt = smoothstep(uGDu.y - uGDu.z, uGDu.y + uGDu.z, vAtW.y + (nzA - 0.5) * 50.0 + (macro - 0.5) * 40.0);
    float th = up * alt * uGDu.x * (1.0 - wRock * 0.8) * (1.0 - wCover * 0.5);
    th *= smoothstep(uGB.x + 1.5, uGB.x + 9.0, roadD + (nzC - 0.5) * 3.0);   // [gapB] none on the road's flat shoulder and verge (it read as white strips along the edges): it starts in the land beyond
    float dust = smoothstep(0.42, 0.78, th + (nzC - 0.5) * 0.45 + (nzB - 0.5) * 0.35 + (0.5 - hAcc) * 0.55) * smoothstep(0.05, 0.25, th);
    col = mix(col, vec3(0.82, 0.85, 0.9) * (0.92 + 0.12 * nzC), dust * 0.9); rgh = mix(rgh, 0.8, dust); dN *= 1.0 - dust * 0.65; aoD = mix(aoD, 1.0, dust * 0.45);
    #if TG_Q >= 1
    if (dust > 0.3 && camD < 32.0) {
      vec3 gp = floor(vAtW * 140.0); float gh = tgHash(gp.xz + gp.y * 7.31);
      if (gh > 0.988) {
        vec3 gn = normalize(tNw + (vec3(tgHash(gp.xz + 3.1), tgHash(gp.zx + 5.7), tgHash(gp.xz + 9.2)) - 0.5) * 1.7);
        float sp = pow(max(dot(gn, normalize(normalize(cameraPosition - vAtW) + uAtSunDir)), 0.0), 160.0);
        cityEm += vec3(1.0, 0.97, 0.92) * sp * 4.0 * uGDu.w * dust * (1.0 - smoothstep(14.0, 32.0, camD)) * atSunVis(vAtW + tNw * 0.3);
      }
    }
    #endif
  }
  #endif
  #if TG_KIND == 1
  // snow stays bright in the hollows, and up close single crystals catch the sun
  tAO = mix(tAO, 1.0, covAmt * 0.35); aoD = mix(aoD, 1.0, covAmt * 0.4);
  #if TG_Q >= 1
  if (covAmt > 0.3 && camD < 40.0) {
    vec3 gp = floor(vAtW * 150.0); float gh = tgHash(gp.xz + gp.y * 7.31);
    if (gh > 0.986) {
      vec3 gn = normalize(tNw + (vec3(tgHash(gp.xz + 3.1), tgHash(gp.zx + 5.7), tgHash(gp.xz + 9.2)) - 0.5) * 1.7);
      float sp = pow(max(dot(gn, normalize(normalize(cameraPosition - vAtW) + uAtSunDir)), 0.0), 180.0);
      cityEm += vec3(1.0, 0.98, 0.95) * sp * 5.0 * uGD.x * covAmt * (1.0 - smoothstep(18.0, 40.0, camD)) * atSunVis(vAtW + tNw * 0.3);
    }
  }
  #endif
  #else
  float wetK = riverW * uGD.y;                                                   // damp ground by the water
  col *= mix(1.0, 0.6, wetK); rgh = mix(rgh, 0.35, wetK * 0.7);
  #endif
#elif TG_KIND == 3
  // ---- cast concrete apron: sound and cracked slabs in broad patches, grime, damp hollows that mirror the lamps
  vec3 uvp = vec3(vAtW.xz * uLS[0], 0.0);
  cA = texture(tLA, uvp); cN = texture(tLN, uvp);
  if (slope > 0.45) { vec2 sp = abs(tNw.x) > abs(tNw.z) ? vAtW.zy : vAtW.xy, sx = abs(tNw.x) > abs(tNw.z) ? dPx.zy : dPx.xy, sy = abs(tNw.x) > abs(tNw.z) ? dPy.zy : dPy.xy;   // retaining faces
    cA = textureGrad(tLA, vec3(sp * uLS[0], 0.0), sx * uLS[0], sy * uLS[0]); cN = textureGrad(tLN, vec3(sp * uLS[0], 0.0), sx * uLS[0], sy * uLS[0]); cN.xy = vec2(0.5); }
  col = cA.rgb * uLT[0]; rgh = cA.a; nT = cN.xy * 2.0 - 1.0; aoD = cN.z; hAcc = cN.w;
  float wCr = smoothstep(0.52, 0.66, patchN * 0.55 + nzB * 0.45);
  if (wCr > 0.004) {
    uvp = vec3(vAtW.xz * uLS[1] + 0.31, 1.0); cA = texture(tLA, uvp); cN = texture(tLN, uvp);
    bl = TG_BLEND(wCr, 1.0 - cN.w); col = mix(col, cA.rgb * uLT[1], bl); rgh = mix(rgh, cA.a, bl); nT = mix(nT, cN.xy * 2.0 - 1.0, bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl);
  }
  col *= (0.84 + 0.32 * nzA) * (1.0 - 0.34 * smoothstep(0.55, 0.8, nzC * 0.55 + nzB * 0.45));
  float streakP = texture2D(tNoise, vec2(vAtW.x * 0.31, vAtW.z * 0.011)).g;                            // run-off toward the drains
  col *= 1.0 - 0.07 * smoothstep(0.55, 0.75, streakP);
  float pud = smoothstep(0.5, 0.64, patchN * 0.5 + macro * 0.25 + nzB * 0.25) * uGD.y;
  float pudIn = pud * (1.0 - smoothstep(0.35, 0.75, hAcc));
  col *= mix(1.0, 0.62, pud); rgh = mix(rgh, mix(0.34, 0.07, pudIn), pud); nT *= 1.0 - pudIn * 0.85;
  dN = vec3(nT.x, 0.0, nT.y);
#else
  // ---- station hull: sheets of ceramic-coated plates; 32 m sections each from their own batch, split by structural joints
  vec3 uvp = vec3(vAtW.xz * uLS[0], 0.0);
  cA = texture(tLA, uvp); cN = texture(tLN, uvp);
  if (slope > 0.45) { vec2 sp = abs(tNw.x) > abs(tNw.z) ? vAtW.zy : vAtW.xy, sx = abs(tNw.x) > abs(tNw.z) ? dPx.zy : dPx.xy, sy = abs(tNw.x) > abs(tNw.z) ? dPy.zy : dPy.xy;   // the faces of deck steps are plated walls
    cA = textureGrad(tLA, vec3(sp * uLS[0], 0.0), sx * uLS[0], sy * uLS[0]); cN = textureGrad(tLN, vec3(sp * uLS[0], 0.0), sx * uLS[0], sy * uLS[0]); cN.xy = vec2(0.5); }
  float farH = smoothstep(40.0, 160.0, camD);                                                           // far off the plates merge into sections
  vec2 sec = vAtW.xz / 32.0; vec2 sid = floor(sec), sf = sec - sid;
  float sTone = tgHash(sid + 2.3), sKind = tgHash(sid + 9.1);
  col = mix(cA.rgb, vec3(uLM[0]) * vec3(1.0, 1.02, 1.06), farH * 0.7) * uLT[0] * (0.88 + 0.24 * sTone) * (0.9 + 0.2 * nzA);
  col = mix(col, col * vec3(0.78, 0.81, 0.88), step(0.8, sKind));                                       // the odd darker replacement section
  rgh = cA.a; nT = cN.xy * 2.0 - 1.0; aoD = cN.z; tMetal = cN.w * 0.3; hAcc = 0.5;
  float jd = min(min(sf.x, 1.0 - sf.x), min(sf.y, 1.0 - sf.y)) * 32.0, jw = fwidth(jd) + 0.004;
  float trench = 1.0 - smoothstep(0.06 - jw, 0.06 + jw, jd), lip = (1.0 - smoothstep(0.06, 0.16, jd)) * (1.0 - trench);
  col = mix(col, vec3(0.012, 0.013, 0.016), trench * (1.0 - farH * 0.5)); col = mix(col, vec3(0.34, 0.35, 0.37), lip * 0.8); tMetal = max(tMetal * (1.0 - trench), lip * 0.9); rgh = mix(rgh, 0.42, lip);
  aoD *= 1.0 - trench * 0.85;
  // dust, micrometeorite peppering and long scorch marks from thruster wash
  float scorch = texture2D(tNoise, vec2(vAtW.x * 0.013 + 0.2, vAtW.z * 0.21)).r;
  col *= 1.0 - 0.2 * smoothstep(0.58, 0.8, scorch) - 0.1 * smoothstep(0.6, 0.85, nzC);
  rgh = clamp(rgh + (nzC - 0.5) * 0.22 + (nzB - 0.5) * 0.12, 0.12, 1.0);
  dN = vec3(nT.x, 0.0, nT.y);
#endif
  diffuseColor.rgb = min(col, vec3(0.93));
  vec3 tNf = normalize(tNw + dN * uGD.w);
  float tRough = clamp(rgh, 0.06, 1.0);
  tAO *= mix(1.0, aoD, 0.7);
`;
