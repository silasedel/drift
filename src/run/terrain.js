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
  uniform float uWarp;
  struct Valley { float d; float t; float s; float x; float floorY; float w; float rim; float run; float rv; float dRiver; float ch; float far; vec4 P1; vec4 P2; };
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
  Valley valley(vec2 wp){
    Valley v; vec4 f = fieldAt(wp); vec4 P0, P1, P2; params(f.g, P0, P1, P2);
    v.t = f.r; v.s = f.g; v.d = abs(f.r); v.P1 = P1; v.P2 = P2;
    v.far = smoothstep(uFieldR*0.6, uFieldR*0.97, v.d);
    v.floorY = mix(f.b, uBaseY, v.far);
    v.w = P0.x; v.rim = P0.y; v.run = P0.z; v.rv = P0.w;
    float wa = fbm(wp*0.0033 + 11.3, 4) - 0.5;
    float wb = fbm(wp*0.016 + 3.7, 3) - 0.5;
    float dd = v.d + (wa*(v.w*0.45 + 30.0) + wb*16.0) * uWarp;
    float side = sign(f.r) * 37.0;
    float sw = v.s + wa*260.0;                                   // slightly sheared so flutes are not perfectly radial
    float butt = (ridged(vec2(sw*0.0042 + side, 1.7)) - 0.5) * v.run * 0.34 + (fbm(vec2(sw*0.017 + side, 5.0), 3) - 0.5) * v.run * 0.16;
    float trib = smoothstep(0.80, 0.94, fbm(vec2(v.s*0.0016 + side*0.7, 9.3), 2) * 1.25);
    dd += butt * P2.x * smoothstep(v.w*0.5, v.w + v.run*0.3, v.d) - trib * uWarp * v.run * 0.55 * smoothstep(v.w*0.8, v.w*1.2, v.d);
    v.x = max(dd - v.w, 0.0) / v.run;
    v.dRiver = abs(f.r - P1.w + wb*v.rv*0.9*uWarp);
    v.ch = v.rv > 0.5 ? 1.0 - smoothstep(v.rv*0.55, v.rv*1.3, v.dRiver) : 0.0;
    return v;
  }
`;

const HEIGHT_FN = CITY_GLSL + /* glsl */`
  uniform vec4 uWall;    // k, roughness, micro, floor bump
  uniform vec4 uTerr;    // terrace height, ledge fraction, river depth, rim far
  uniform vec4 uMtn;     // freq, amp, seed x, seed y
  uniform vec4 uSpire;   // cell, hmin, hmax, rmin
  uniform float uSpireR; // rmax
  float heightOf(vec2 wp, Valley v){
    float xc = clamp(v.x, 0.0, 1.0);
    float xt = xc*xc/(xc+0.05);                          // soft toe where wall meets floor
    float prof = 1.0 - pow(1.0 - min(xt, 1.0), uWall.x);
    float n1 = fbm(wp*0.0017 + 5.1, 3);
    float rim = mix(v.rim*(0.72+0.56*n1), uTerr.w, smoothstep(1.4, 4.0, v.x));
    float rel = prof * rim;
    // mountains beyond the rim
    float m = eroded(wp*uMtn.x + uMtn.zw);
    float mf = smoothstep(0.08, 1.6, v.x);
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
    return h;
  }
`;


// [tg] pass 2c of the bake (see Terrain.bake)
const SHAPE_FS = /* glsl */`
  uniform sampler2D tH; uniform float uOutCell; uniform vec4 uShA, uShB, uShC;
  float hT(ivec2 p){ return texelFetch(tH, clamp(p, ivec2(0), textureSize(tH, 0) - 1), 0).r; }
  void main(){
    ivec2 p = ivec2(gl_FragCoord.xy); vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp);
    float h0 = hT(p);
    float w = v.P2.z > 0.1 ? smoothstep(v.P2.z + 8.0, v.P2.z + 17.0, v.d) : 1.0;
    if (v.rv > 0.5) w *= smoothstep(v.rv * 1.3 + 2.0, v.rv * 1.3 + 12.0, v.dRiver);
    if (w < 0.002) { gl_FragColor = vec4(h0, 0.0, 0.0, 1.0); return; }
    float acc = 0.0, tot = 0.0;
    for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { float g = exp(-float(i*i + j*j) / 6.0); acc += hT(p + ivec2(i, j) * 2) * g; tot += g; }
    float hb = acc / tot;
    vec2 gr = vec2(hT(p + ivec2(5, 0)) - hT(p - ivec2(5, 0)), hT(p + ivec2(0, 5)) - hT(p - ivec2(0, 5))) / (10.0 * uOutCell);
    float steep = smoothstep(uShC.y, uShC.z, length(gr)) * w;
    if (steep < 0.002) { gl_FragColor = vec4(h0, 0.0, 0.0, 1.0); return; }
    // beds wander slowly and dip a little, so benches are never ruler-straight contour lines
    float wl = (fbm(wp * 0.0045 + 3.1, 3) - 0.5) * 2.0;
    float off = wl * uShB.x + dot(wp, vec2(0.7, 0.5)) * uShB.y;
    float k = (hb + off) / uShA.x; float id = floor(k), f = k - id;
    float a = 0.36 + 0.34 * hash12(vec2(id, 7.3));
    float riser = smoothstep(a - 0.05, a + 0.2, f);
    float y1 = (id + mix(f, smoothstep(a, 1.0, f), uShA.z)) * uShA.x;
    float off2 = (fbm(wp * 0.021 + 9.0, 2) - 0.5) * uShA.y * 1.6;
    float k2 = (y1 + off2) / uShA.y; float id2 = floor(k2), f2 = k2 - id2;
    float a2 = 0.25 + 0.45 * hash12(vec2(id2, 3.1));
    float y2 = (id2 + mix(f2, smoothstep(a2, 1.0, f2), uShA.w * mix(0.45, 1.0, riser))) * uShA.y - off2;
    float h = y2 - off;
    // joint blocks: columns of rock that stand proud of or behind their neighbours, split by cracks
    vec2 q = wp / uShB.w + (vec2(fbm(wp * 0.03 + 4.0, 2), fbm(wp * 0.03 + 8.5, 2)) - 0.5) * 1.4;
    vec2 ip = floor(q), fp = q - ip; float d1 = 8.0, d2 = 8.0; vec2 cid = ip;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = vec2(float(i), float(j)); vec2 r = c + hash22(ip + c) - fp; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; cid = ip + c; } else if (d < d2) d2 = d; }
    float edge = sqrt(d2) - sqrt(d1);
    float blk = (hash12(cid + 5.5) - 0.5) * 2.0;
    h += (blk - (1.0 - smoothstep(0.0, 0.16, edge)) * 0.7) * uShB.z * mix(0.22, 1.0, riser);
    // erosion chutes and buttresses that cut across the bands
    float rg = 1.0 - abs(noised(wp * 0.021 + 17.0).x * 2.0 - 1.0);
    h += (-(rg * rg * rg) + 0.18) * uShC.x + (fbm(wp * 0.011 + 41.0, 3) - 0.5) * uShC.x * 1.4;
    h += (fbm(wp * 0.33 + 3.0, 2) - 0.5) * 0.9 * mix(0.3, 1.0, riser);
    gl_FragColor = vec4(mix(h0, h, steep), 0.0, 0.0, 1.0);
  }
`;

// [tg] packs the layer photos into two texture arrays: (albedo rgb, roughness) sRGB and (normal xy, AO, height | metalness)
const SRGB_LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
function packLayers(layers, S, metalInH, aniso) {
  const L = layers.length, n4 = S * S * 4, A = new Uint8Array(n4 * L), Nn = new Uint8Array(n4 * L), mean = [];
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const grab = (img) => { cx.setTransform(1, 0, 0, -1, 0, S); cx.drawImage(img, 0, 0, S, S); return cx.getImageData(0, 0, S, S).data; };   // row 0 = image bottom (v = 0)
  layers.forEach((ly, l) => {
    const c = grab(ly.col), a = grab(ly.arm), n = grab(ly.nrm), h = ly.h ? grab(ly.h) : null, o = l * n4; let sum = 0;
    for (let i = 0; i < n4; i += 4) {
      A[o + i] = c[i]; A[o + i + 1] = c[i + 1]; A[o + i + 2] = c[i + 2]; A[o + i + 3] = a[i + 1];
      Nn[o + i] = n[i]; Nn[o + i + 1] = n[i + 1]; Nn[o + i + 2] = a[i]; Nn[o + i + 3] = metalInH ? a[i + 2] : (h ? h[i] : a[i]);
      sum += SRGB_LIN[c[i]] * 0.2126 + SRGB_LIN[c[i + 1]] * 0.7152 + SRGB_LIN[c[i + 2]] * 0.0722;
    }
    mean.push(sum / (S * S));
  });
  const mk = (data, srgb) => {
    const t = new THREE.DataArrayTexture(data, S, S, L);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
  };
  return { col: mk(A, true), nrm: mk(Nn, false), mean };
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
  const pos = [], idx = [];
  const add = (x, y, z) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  for (let L = 0; L < levels; L++) {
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
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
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
    const maxDim = Math.min(gl.capabilities.maxTextureSize, 8192);
    let cell = Math.max(opts.cell || 4, Math.sqrt(W * D / maxTexels), W / maxDim, D / maxDim);
    cell = Math.ceil(cell * 4) / 4;
    this.cell = cell;
    this.nx = Math.ceil(W / cell / 4) * 4; this.nz = Math.ceil(D / cell / 2) * 2;
    this.ox = b.minX - margin; this.oz = b.minZ - margin;
    this.sx = this.nx * cell; this.sz = this.nz * cell;
    this.baseY = (b.minY + b.maxY) / 2;
    this.fieldR = opts.fieldR || 1700; this.smoothFar = !!opts.smoothFar;
    this.clipN = opts.clipN || 128; this.clipLevels = opts.clipLevels || 6;
    // [tg] shader tier for the layered photo ground: 0 low, 1 medium, 2 high / ultra (follows the level quality's clip size)
    this.tier = opts.tier ?? (this.clipN <= 80 ? 0 : this.clipN <= 104 ? 1 : 2);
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
      tri.material = new THREE.ShaderMaterial({ vertexShader: FSQ_VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
      gl.setRenderTarget(rt); gl.render(scene, cam); tri.material.dispose();
    };

    // --- 1. path field (half resolution)
    const fw = nx / 2, fh = nz / 2, fieldCell = cell * 2, R = this.fieldR;
    const fieldRT = floatRT(fw, fh, { depth: true });
    {
      const cols = [-1, -0.59, -0.31, -0.153, -0.076, -0.035, -0.015, 0, 0.015, 0.035, 0.076, 0.153, 0.31, 0.59, 1].map((k) => k * R);
      const step = Math.max(1, Math.round(Math.min(16, R / 100) / tr.ds)), rows = Math.floor((tr.n - 1) / step) + 1, C = cols.length;
      const pos = new Float32Array(rows * C * 3), dat = new Float32Array(rows * C * 3), ind = [];
      for (let r = 0; r < rows; r++) {
        const i = Math.min(tr.n - 1, r * step), h = tr.head[i], rx = -Math.cos(h), rz = Math.sin(h);
        for (let c = 0; c < C; c++) {
          const o = (r * C + c) * 3, t = cols[c];
          pos[o] = tr.px[i] + rx * t; pos[o + 1] = tr.pz[i] + rz * t; pos[o + 2] = Math.abs(t);
          dat[o] = t; dat[o + 1] = i * tr.ds; dat[o + 2] = tr.py[i];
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
    const pData = new Float32Array(pN * 3 * 4);
    for (let i = 0; i < pN; i++) {
      const s = i * pDs, v = (k) => tr.val(k, s);
      pData.set([v('w'), v('rim'), v('run'), v('river')], i * 4);
      pData.set([v('spires'), v('terrace'), v('mamp'), tr.val('riverT', s)], (pN + i) * 4);
      pData.set([v('rough'), v('fly'), v('rw'), 0], (2 * pN + i) * 4);
    }
    const pTex = new THREE.DataTexture(pData, pN, 3, THREE.RGBAFormat, THREE.FloatType); pTex.needsUpdate = true;

    const U = {
      tField: { value: fieldRT.texture }, tParam: { value: pTex }, uOrigin: { value: new THREE.Vector2(ox, oz) },
      uFieldCell: { value: fieldCell }, uFieldR: { value: R }, uBaseY: { value: this.baseY }, uParam: { value: new THREE.Vector2(pDs, pN) },
      uCell: { value: cell }, uOutCell: { value: cell }, uWarp: { value: B.warp ?? 1 },
      uWall: { value: new THREE.Vector4(B.wallK, B.wallRough, B.micro, B.floorBump) },
      uTerr: { value: new THREE.Vector4(B.terraceH, B.terraceLedge, B.riverDepth, B.rimFar ?? 280) },
      uMtn: { value: new THREE.Vector4(B.mtnFreq, B.mtnAmp, B.mtnSeed[0], B.mtnSeed[1]) },
      uSpire: { value: new THREE.Vector4(B.spireCell, B.spireH[0], B.spireH[1], B.spireR[0]) }, uSpireR: { value: B.spireR[1] },
      tH: { value: null },
      uCity: { value: new THREE.Vector4(B.city ? B.city.block * cell : 0, B.city ? B.city.gap * cell : 0, B.city ? B.city.h[0] : 0, B.city ? B.city.h[1] : 0) },
      uCity2: { value: new THREE.Vector4(B.city ? B.city.density : 0, B.city ? B.city.style : 0, ox, oz) },
    };

    // --- 2. height (R32F)
    let hRT = floatRT(nx, nz, { format: THREE.RedFormat });
    pass(hRT, NOISE + VALLEY + HEIGHT_FN + /* glsl */`
      uniform float uOutCell;
      void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp); gl_FragColor = vec4(heightOf(wp, v), 0.0, 0.0, 1.0); }`, U);
    U.tH.value = hRT.texture;
    // --- 2b. (road maps) smooth the ground away from the road: at car scale the path field's facets show up as
    //         saw-teeth along every steep edge; the photo textures carry the fine detail instead
    if (this.smoothFar) {
      const h2 = floatRT(nx, nz, { format: THREE.RedFormat });
      pass(h2, NOISE + VALLEY + /* glsl */`uniform sampler2D tH; uniform float uOutCell;
        void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp); ivec2 p = ivec2(gl_FragCoord.xy); ivec2 mx = textureSize(tH, 0) - 1;
          float h0 = texelFetch(tH, p, 0).r; float w = smoothstep(v.P2.z + 7.0, v.P2.z + 26.0, v.d);
          if (w < 0.002) { gl_FragColor = vec4(h0, 0.0, 0.0, 1.0); return; }
          float acc = 0.0, tot = 0.0;
          for (int j = -5; j <= 5; j++) for (int i = -5; i <= 5; i++) { float g = exp(-float(i*i + j*j) / 13.0); acc += texelFetch(tH, clamp(p + ivec2(i, j) * 2, ivec2(0), mx), 0).r * g; tot += g; }
          gl_FragColor = vec4(mix(h0, acc / tot, w), 0.0, 0.0, 1.0); }`, U);
      hRT.dispose(); hRT = h2; U.tH.value = hRT.texture;
    }

    // --- 2c. [tg] car-scale rock: cliff bands with benches, ledges, joint blocks and erosion chutes, built in world space on a
    //         low-passed copy of the surface so nothing follows the facets of the path field. The road zone is left alone.
    if (B.shape) {
      const S = B.shape, h3 = floatRT(nx, nz, { format: THREE.RedFormat });
      pass(h3, NOISE + VALLEY + SHAPE_FS, { ...U,
        uShA: { value: new THREE.Vector4(S.T1, S.T2, S.sharp, S.sharp2) }, uShB: { value: new THREE.Vector4(S.warp, S.tilt, S.frac, S.fracCell) },
        uShC: { value: new THREE.Vector4(S.gully, S.steepLo, S.steepHi, S.talus ?? 0.5) } });
      hRT.dispose(); hRT = h3; U.tH.value = hRT.texture;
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

    // --- 5. masks (half res RGBA8)
    const mRT = floatRT(nx / 2, nz / 2, { type: THREE.UnsignedByteType, linear: true });
    pass(mRT, NOISE + VALLEY + HSAMPLE + CITY_GLSL + /* glsl */`uniform float uOutCell; uniform vec3 uTree;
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
        gl_FragColor = vec4(clamp(v.x*0.5, 0.0, 1.0), forest, wet, clamp(0.5 + curv*0.05, 0.0, 1.0)); }`,
      { ...U, uOutCell: { value: cell * 2 }, uTree: { value: new THREE.Vector3(B.tree.thresh, B.tree.slopeMax, B.tree.line) } });
    this.maskW = nx / 2; this.maskH = nz / 2;
    this.masks = new Uint8Array(this.maskW * this.maskH * 4);
    gl.readRenderTargetPixels(mRT, 0, 0, this.maskW, this.maskH, this.masks);

    // --- 6. [tg] ground mask for the layered photo ground (RGBA8, mips): metres to the road edge / 24, fine convexity,
    //         river bank, patch noise
    let gRT = null;
    if (B.ground) {
      gRT = floatRT(nx, nz, { type: THREE.UnsignedByteType, linear: true, mips: true });
      gRT.texture.anisotropy = 4;
      pass(gRT, NOISE + VALLEY + HSAMPLE + /* glsl */`
        void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uCell; Valley v = valley(wp); float h = hAt(wp); float e = uCell * 1.5;
          float curv = (hAt(wp - vec2(e,0.0)) + hAt(wp + vec2(e,0.0)) + hAt(wp - vec2(0.0,e)) + hAt(wp + vec2(0.0,e))) * 0.25 - h;
          float road = v.P2.z > 0.1 ? clamp((v.d - v.P2.z) / 24.0, 0.0, 1.0) : 1.0;
          float river = v.rv > 0.5 ? 1.0 - smoothstep(v.rv * 0.9, v.rv * 1.5 + 7.0, v.dRiver) : 0.0;
          float pn = fbm(wp * 0.034 + 13.0, 4) * 0.62 + fbm(wp * 0.15 + 2.0, 3) * 0.38;
          gl_FragColor = vec4(road, clamp(0.5 - curv * 0.35, 0.0, 1.0), river, clamp((pn - 0.5) * 1.9 + 0.5, 0.0, 1.0)); }`, U);
    }

    gl.setRenderTarget(prevRT); gl.toneMapping = prevTM; gl.autoClear = prevAuto; gl.setClearColor(prevClear, prevAlpha);
    fieldRT.dispose(); pTex.dispose();
    this.hRT = hRT; this.sRT = sRT; this.nRT = nRT; this.mRT = mRT; this.gRT = gRT;

    // global shadow uniforms
    const A = ATMOS.uniforms;
    A.tAtShadow.value = sRT.texture; A.uAtMap.value.set(ox, oz, 1 / this.sx, 1 / this.sz);
    A.uAtShadow.value.set(1, this.baseY, this.biome.shadowSoft ?? 5, 0);
    this.buildMesh();
    return this;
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
      const arr = this.layerArr = packLayers(G.layers, tier === 0 ? 512 : 1024, !!G.metalInH, tier === 0 ? 2 : tier === 1 ? 4 : 8);
      const v3 = (a) => ({ value: new THREE.Vector3(a[0], a[1], a[2]) });
      Object.assign(U, {
        tLA: { value: arr.col }, tLN: { value: arr.nrm }, tGM: { value: this.gRT.texture },
        uLS: { value: pad6(G.tile, (t) => 1 / t) }, uLT: { value: pad6(G.tint, (t) => new THREE.Vector3(t[0], t[1], t[2])) }, uLM: { value: pad6(arr.mean, (m) => Math.max(m, 0.01)) },
        uGA: { value: new THREE.Vector4(G.rockLo, G.rockHi, G.scree ?? 1, G.alt ?? 1) },
        uGB: { value: new THREE.Vector4(G.shoulder ? G.shoulder[0] : 2, G.shoulder ? G.shoulder[1] : 1.5, G.coverAlt ?? 1e6, G.coverSoft ?? 30) },
        uGC: { value: new THREE.Vector4(G.coverSlope ?? 0.4, G.strata ?? 0, G.strataScale ?? 0.05, G.streak ?? 0) },
        uGD: { value: new THREE.Vector4(G.sparkle ?? 1, G.wet ?? 0, G.litter ?? 1, G.normal ?? 1.2) },
        uVarA: v3(G.varA || [1, 1, 1]), uVarB: v3(G.varB || [1, 1, 1]), uStrA: v3(G.strA || [1, 1, 1]), uStrB: v3(G.strB || [1, 1, 1]),
      });
    }
    const mat = this.material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.35 });
    mat.onBeforeCompile = (sh) => {
      atmosInject(sh);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', /* glsl */`#include <common>
          uniform sampler2D tTH; uniform vec4 uMapV;
          float terrH(vec2 w){ vec2 fp = (w - uMapV.xy) * uMapV.z - 0.5; vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tTH, 0) - 1;
            float a = texelFetch(tTH, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tTH, clamp(i0+ivec2(1,0), ivec2(0), mx), 0).r;
            float c = texelFetch(tTH, clamp(i0+ivec2(0,1), ivec2(0), mx), 0).r, d = texelFetch(tTH, clamp(i0+ivec2(1,1), ivec2(0), mx), 0).r;
            return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }`)
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, terrH(position.xz + modelMatrix[3].xz) - position.y, position.z);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + (pbr ? `#define TG_KIND ${B.ground.kind | 0}\n#define TG_Q ${this.tier}\n` + TERRAIN_PBR_PARS : (real ? '#define TERRAIN_REAL\n' : '') + TERRAIN_FRAG_PARS + (city ? TERRAIN_CITY_PARS : '')))
        .replace('#include <map_fragment>', pbr ? TERRAIN_PBR_COLOR : TERRAIN_FRAG_COLOR + (city ? TERRAIN_CITY_COLOR : 'vec3 cityEm = vec3(0.0); float tMetal = 0.0;'))
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tMetal;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cityEm;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * tNf);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= tAO; reflectedLight.indirectSpecular *= tAO * tAO; reflectedLight.directDiffuse *= mix(1.0, tAO, 0.4);');
    };
    mat.customProgramCacheKey = () => 'terrain-v5' + (city ? '-city' : '') + (real ? '-real' : '') + (pbr ? `-pbr${B.ground.kind}q${this.tier}` : '');
    const geo = buildClipGeometry(this.cell, this.clipN, this.clipLevels);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = false;
    this.mesh.matrixAutoUpdate = true;
    this.snap = this.cell * (1 << (this.clipLevels - 1));
  }
  update(camera, t = 0) {
    this.uniforms.uTime.value = t;
    const s = this.snap;
    this.mesh.position.set(Math.round(camera.position.x / s) * s, 0, Math.round(camera.position.z / s) * s);
  }
  dispose() {
    for (const rt of [this.hRT, this.sRT, this.nRT, this.mRT, this.gRT]) rt && rt.dispose();
    if (this.layerArr) { this.layerArr.col.dispose(); this.layerArr.nrm.dispose(); this.layerArr = null; }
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
  uniform vec4 uMap; uniform float uLS[6]; uniform vec3 uLT[6]; uniform float uLM[6];
  uniform vec4 uGA, uGB, uGC, uGD; uniform vec3 uVarA, uVarB, uStrA, uStrB; uniform float uTime;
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
  }
  // one side (or top) projection of the rock layer: mid scale + a 4.8x larger copy that carries the big crags
  void tgSide(vec2 p, vec2 dpx, vec2 dpy, float nearW, out vec4 A, out vec4 N){
    float s = uLS[0], s2 = s * 0.21;
    vec3 uf = vec3(p * s2 + 0.19, 0.0);
    vec4 Af = textureGrad(tLA, uf, dpx * s2, dpy * s2);
    #if TG_Q >= 1
    vec4 Nf = textureGrad(tLN, uf, dpx * s2, dpy * s2); Nf.xy = (Nf.xy - 0.5) * 1.5 + 0.5;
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
  }
`;

const TERRAIN_PBR_COLOR = /* glsl */`
  vec2 tuv = (vAtW.xz - uMap.xy) * uMap.zw;
  vec4 tn = texture2D(tTN, tuv); vec4 tm = texture2D(tTM, tuv); vec4 gm = texture2D(tGM, tuv);
  vec3 tNw; tNw.xz = tn.rg * 2.0 - 1.0; tNw.y = sqrt(max(1.0 - dot(tNw.xz, tNw.xz), 0.0004));
  float tAO = tn.b; float macro = tn.a; float tMetal = 0.0; vec3 cityEm = vec3(0.0);
  float camD = length(vAtW - cameraPosition);
  vec3 dPx = dFdx(vAtW), dPy = dFdy(vAtW);
  float nzA = texture2D(tNoise, vAtW.xz * 0.0031).r, nzB = texture2D(tNoise, vAtW.xz * 0.023).g, nzC = texture2D(tNoise, vAtW.xz * 0.17).r;
  float slope = 1.0 - tNw.y;
  float roadD = gm.r * 24.0, riverW = gm.b, patchN = gm.a;
  #if TG_Q == 0
  float nearG = 1.0 - smoothstep(14.0, 40.0, camD), nearR = 1.0 - smoothstep(60.0, 200.0, camD);
  #else
  float nearG = 1.0 - smoothstep(22.0, 70.0, camD), nearR = 1.0 - smoothstep(110.0, 380.0, camD);
  #endif
  vec4 cA, cN; vec3 col, dN; vec2 nT; float rgh, aoD, hAcc, bl, bx;
  #define TG_BLEND(w, h) (bx = (w) + ((h) - hAcc) * 2.2 * (w) * (1.0 - (w)), smoothstep(0.33, 0.67, bx))
  #define TG_OVER(L, w) if ((w) > 0.004) { tgTop(L, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN); bl = TG_BLEND(w, cN.w); col = mix(col, cA.rgb * uLT[int(L)], bl); rgh = mix(rgh, cA.a, bl); nT = mix(nT, cN.xy * 2.0 - 1.0, bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl); }
#if TG_KIND <= 2
  // ---- where each layer belongs
  float brk = (nzB - 0.5) * 0.14 + (nzC - 0.5) * 0.07;
  float wRock = smoothstep(uGA.x, uGA.y, slope + brk);
  float foot = (1.0 - tAO) * 0.32 + max(tm.a - 0.5, 0.0) * 0.6;            // hemmed in and concave: where rubble collects
  float wScree = smoothstep(uGA.x * 0.4, uGA.x * 0.85, slope + brk + foot) * uGA.z;
  float flatW = 1.0 - smoothstep(0.2, 0.36, slope);
  float wShould = (1.0 - smoothstep(uGB.x, uGB.x + uGB.y, roadD + (nzC - 0.5) * 1.0 + (patchN - 0.5) * 1.6)) * flatW;
  float wAlt, wCover;
  vec3 baseTint = uLT[2] * mix(uVarA, uVarB, smoothstep(0.3, 0.7, macro * 0.5 + nzA * 0.5));
  #if TG_KIND == 0
    wScree = max(wScree, riverW * smoothstep(0.3, 0.55, patchN * 0.6 + riverW * 0.5) * uGA.z);          // gravel bars along the river
    float worn = (1.0 - smoothstep(uGB.x + 0.5, uGB.x + 5.0, roadD)) * 0.45;                             // thin, trodden grass behind the shoulder
    wAlt = clamp(smoothstep(0.56, 0.72, patchN + tm.g * 0.16 + slope * 0.7) + worn, 0.0, 1.0) * uGA.w;
    wCover = smoothstep(0.3, 0.75, tm.g + (patchN - 0.5) * 0.5) * uGD.z;                                 // leaf litter under the trees
  #elif TG_KIND == 1
    wAlt = smoothstep(0.6, 0.74, patchN) * uGA.w;
    float snowLine = smoothstep(uGB.z - uGB.w, uGB.z + uGB.w, vAtW.y + (macro - 0.5) * 60.0 + (nzA - 0.5) * 30.0);
    wCover = snowLine * (1.0 - smoothstep(uGC.x - 0.1, uGC.x + 0.08, slope + brk * 1.2 - max(tm.a - 0.5, 0.0) * 0.5));
  #else
    wAlt = smoothstep(0.6, 0.72, patchN) * (1.0 - smoothstep(0.03, 0.1, slope)) * uGA.w;                 // clay pans on the flats
    wCover = smoothstep(0.5, 0.68, nzB * 0.55 + macro * 0.45 + max(tm.a - 0.5, 0.0) * 1.2) * (1.0 - smoothstep(0.1, 0.24, slope));   // drift sand
  #endif
  // ---- flat-projected layers
  tgTop(2.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN);
  col = cA.rgb * baseTint; rgh = cA.a; nT = cN.xy * 2.0 - 1.0; aoD = cN.z; hAcc = cN.w;
  TG_OVER(3.0, wAlt)
  TG_OVER(1.0, wScree)
  dN = vec3(nT.x, 0.0, nT.y);
  // ---- rock
  if (wRock > 0.004) {
    vec3 tw = abs(tNw); tw *= tw; tw *= tw; tw *= step(vec3(0.03), tw / (tw.x + tw.y + tw.z)); tw /= (tw.x + tw.y + tw.z);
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
    rc *= mix(1.0, mix(0.6, 1.1, smoothstep(0.36, 0.62, st)), uGC.w * smoothstep(0.35, 0.6, slope));
    rc *= mix(0.7, 1.0, rN.z) * (0.9 + 0.2 * nzB);                              // grime in the cracks, broad tone drift
    bl = TG_BLEND(wRock, rN.w); col = mix(col, rc, bl); rgh = mix(rgh, rA.a, bl); dN = mix(dN, rD * 1.15, bl); aoD = mix(aoD, rN.z, bl); hAcc = mix(hAcc, rN.w, bl);
  }
  // ---- cover, then the road shoulder on top
  float covAmt = 0.0; vec2 nc;
  if (wCover > 0.004) {
    tgTop(5.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN);
    #if TG_KIND == 1
    bx = wCover + (0.5 - hAcc) * 2.0 * wCover * (1.0 - wCover); bl = smoothstep(0.3, 0.7, bx);          // snow fills the low spots first
    #else
    bl = TG_BLEND(wCover, cN.w);
    #endif
    nc = cN.xy * 2.0 - 1.0; covAmt = bl;
    col = mix(col, cA.rgb * uLT[5], bl); rgh = mix(rgh, cA.a, bl); dN = mix(dN, vec3(nc.x, 0.0, nc.y), bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl);
  }
  if (wShould > 0.004) {
    tgTop(4.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN);
    bl = TG_BLEND(wShould, cN.w); nc = cN.xy * 2.0 - 1.0;
    col = mix(col, cA.rgb * uLT[4], bl); rgh = mix(rgh, cA.a, bl); dN = mix(dN, vec3(nc.x, 0.0, nc.y), bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl);
    #if TG_KIND == 1
    covAmt = max(covAmt, bl);
    #endif
  }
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
  col = cA.rgb * uLT[0]; rgh = cA.a; nT = cN.xy * 2.0 - 1.0; aoD = cN.z; hAcc = cN.w;
  float wCr = smoothstep(0.52, 0.66, patchN * 0.55 + nzB * 0.45);
  if (wCr > 0.004) {
    uvp = vec3(vAtW.xz * uLS[1] + 0.31, 1.0); cA = texture(tLA, uvp); cN = texture(tLN, uvp);
    bl = TG_BLEND(wCr, 1.0 - cN.w); col = mix(col, cA.rgb * uLT[1], bl); rgh = mix(rgh, cA.a, bl); nT = mix(nT, cN.xy * 2.0 - 1.0, bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl);
  }
  col *= (0.84 + 0.32 * nzA) * (1.0 - 0.34 * smoothstep(0.55, 0.8, nzC * 0.55 + nzB * 0.45));
  float streakP = texture2D(tNoise, vec2(vAtW.x * 0.31, vAtW.z * 0.011)).g;                            // run-off toward the drains
  col *= 1.0 - 0.18 * smoothstep(0.55, 0.75, streakP);
  float pud = smoothstep(0.5, 0.64, patchN * 0.5 + macro * 0.25 + nzB * 0.25) * uGD.y;
  float pudIn = pud * (1.0 - smoothstep(0.35, 0.75, hAcc));
  col *= mix(1.0, 0.62, pud); rgh = mix(rgh, mix(0.34, 0.07, pudIn), pud); nT *= 1.0 - pudIn * 0.85;
  dN = vec3(nT.x, 0.0, nT.y);
#else
  // ---- station hull: 4 m sheets of ceramic-coated plates; 16 m sections each from their own batch, split by structural joints
  vec3 uvp = vec3(vAtW.xz * uLS[0], 0.0);
  cA = texture(tLA, uvp); cN = texture(tLN, uvp);
  vec2 sec = vAtW.xz / 16.0; vec2 sid = floor(sec), sf = sec - sid;
  float sTone = tgHash(sid + 2.3), sKind = tgHash(sid + 9.1);
  col = cA.rgb * uLT[0] * (0.9 + 0.2 * sTone) * (0.93 + 0.14 * nzA);
  col = mix(col, col * vec3(0.8, 0.83, 0.9), step(0.82, sKind));                                        // the odd darker replacement section
  rgh = cA.a; nT = cN.xy * 2.0 - 1.0; aoD = cN.z; tMetal = cN.w; hAcc = 0.5;
  float jd = min(min(sf.x, 1.0 - sf.x), min(sf.y, 1.0 - sf.y)) * 16.0, jw = fwidth(jd) + 0.004;
  float trench = 1.0 - smoothstep(0.04 - jw, 0.04 + jw, jd), lip = (1.0 - smoothstep(0.04, 0.11, jd)) * (1.0 - trench);
  col = mix(col, vec3(0.012, 0.013, 0.016), trench); col = mix(col, vec3(0.34, 0.35, 0.37), lip * 0.8); tMetal = max(tMetal * (1.0 - trench), lip * 0.9); rgh = mix(rgh, 0.42, lip);
  aoD *= 1.0 - trench * 0.85;
  // dust, micrometeorite peppering and long scorch marks from thruster wash
  float scorch = texture2D(tNoise, vec2(vAtW.x * 0.013 + 0.2, vAtW.z * 0.21)).r;
  col *= 1.0 - 0.22 * smoothstep(0.58, 0.8, scorch) - 0.12 * smoothstep(0.6, 0.85, nzC);
  rgh = clamp(rgh + (nzC - 0.5) * 0.22 + (nzB - 0.5) * 0.12, 0.12, 1.0);
  dN = vec3(nT.x, 0.0, nT.y);
#endif
  diffuseColor.rgb = min(col, vec3(0.93));
  vec3 tNf = normalize(tNw + dN * uGD.w);
  float tRough = clamp(rgh, 0.06, 1.0);
  tAO *= mix(1.0, aoD, 0.85);
`;
