// [env3] Near-camera grass field: real 3D blades, densely planted round the camera on every map with a photo ground.
//
// The card grass (dress.js buildGrass: crossed photo strips and clumps placed along the road) reads as flat cards up close
// and leaves the turf between them bare. This field fills the ground itself: a few thousand clumps of tapered, curved
// blades on a world-fixed lattice that travels with the camera, in three rings (dense near, coarser further out) drawn
// as one instanced mesh each. Everything per clump is decided in the vertex shader from the baked terrain textures:
//   - height from the height field (terrain.hRT), the slope and the baked ground layers' rules (terrain.js TERRAIN_PBR):
//     no blades on rock, scree, the gravel shoulder, the river bank, bare-earth patches, the beach or the snow;
//   - colour from the terrain's own turf photo (texture array layer 2, a low mip at the clump) times the same macro tint
//     the ground gets, so the blades and the ground under them are one colour and the field dissolves into the terrain
//     texture with distance (thinned clump by clump, never a ring of growing grass);
//   - height and dryness in patches (noise), mown verges / run-off on the circuits, wind, the car pushing through
//     (the same trample uniforms as the card grass).
// Quality: off on low; denser and further on the richer tiers (TIER below, read from the renderer's tier name).
// Cost: one draw per ring (3), no shadow casting, no texture fetch in the fragment shader; clumps outside the view or the
// ring are dropped at the start of the vertex shader.
import * as THREE from 'three';
import { atmosInject } from '../run/atmos.js';
import { TRAMPLE } from './fx/trample.js';
import { NAT } from '../run/scatter.js';
import { ENV3_OFF } from './env3.js';

// per map: h blade height (m), hv height variation in patches (0..1), dens density (0..1+), w blade width (m), tint
// (multiplies the turf photo's colour), dry (colour the dry patches turn to, x luminance), dryAmt share of dry patches,
// mow [distance from the road edge (m) within which it is mown (the ground mask reads up to 24 m), mown height (m)], minRoad (m beyond the road edge),
// wind sway (m), sea (no blades below sea level + this), n blades-per-clump factor in the two near rings
export const GRASS = {
  valley:   { h: 0.34, hv: 0.55, dens: 0.95, w: 0.016, tint: [1.12, 1.12, 0.92], dry: [1.5, 1.22, 0.62], dryAmt: 0.45, wind: 0.07 },
  circuit:  { n: 1.5, h: 0.075, hv: 0.25, dens: 1.15, w: 0.018, tint: [1.0, 1.08, 0.9], dry: [1.3, 1.25, 0.75], dryAmt: 0.15, wind: 0.015, mow: [60, 0.075], minRoad: 0.25 },
  pg:       { n: 1.5, h: 0.075, hv: 0.25, dens: 1.1, w: 0.018, tint: [1.0, 1.06, 0.9], dry: [1.3, 1.25, 0.75], dryAmt: 0.2, wind: 0.015, mow: [45, 0.08], minRoad: 0.25 },
  cota:     { n: 1.5, h: 0.08, hv: 0.3, dens: 1.05, w: 0.018, tint: [1.12, 1.04, 0.78], dry: [1.45, 1.25, 0.72], dryAmt: 0.5, wind: 0.02, mow: [55, 0.08], minRoad: 0.25 },
  airfield: { h: 0.28, hv: 0.5, dens: 0.9, w: 0.015, tint: [1.15, 1.05, 0.78], dry: [1.5, 1.28, 0.7], dryAmt: 0.6, wind: 0.06, mow: [14, 0.09], minRoad: 0.4 },
  coast:    { h: 0.46, hv: 0.6, dens: 1.0, w: 0.015, tint: [1.18, 1.06, 0.74], dry: [1.55, 1.3, 0.72], dryAmt: 0.65, wind: 0.1, minRoad: 0.35, sea: 3 },
  vine:     { h: 0.3, hv: 0.55, dens: 0.9, w: 0.015, tint: [1.12, 1.06, 0.8], dry: [1.5, 1.28, 0.7], dryAmt: 0.55, wind: 0.06, minRoad: 0.3 },
  outback:  { h: 0.4, hv: 0.6, dens: 0.75, w: 0.015, tint: [1.15, 1.06, 0.8], dry: [1.5, 1.3, 0.78], dryAmt: 0.7, wind: 0.08, minRoad: 0.5 },
  highland: { h: 0.26, hv: 0.5, dens: 0.95, w: 0.014, tint: [1.0, 0.96, 0.84], dry: [1.18, 1.05, 0.78], dryAmt: 0.5, wind: 0.08, minRoad: 0.4 },
  island:   { h: 0.38, hv: 0.55, dens: 1.0, w: 0.017, tint: [1.02, 1.12, 0.86], dry: [1.35, 1.25, 0.68], dryAmt: 0.2, wind: 0.08, minRoad: 0.4, sea: 3.5 },
  sakura:   { h: 0.3, hv: 0.5, dens: 0.95, w: 0.015, tint: [1.04, 1.1, 0.88], dry: [1.4, 1.22, 0.68], dryAmt: 0.25, wind: 0.06, minRoad: 0.4 },
  karst:    { h: 0.36, hv: 0.55, dens: 1.0, w: 0.016, tint: [1.0, 1.1, 0.86], dry: [1.3, 1.22, 0.7], dryAmt: 0.15, wind: 0.07, minRoad: 0.4 },
  heights:  { h: 0.2, hv: 0.45, dens: 0.6, w: 0.014, tint: [1.08, 1.0, 0.82], dry: [1.4, 1.2, 0.8], dryAmt: 0.7, wind: 0.05, minRoad: 0.6 },
  redrock:  { h: 0.32, hv: 0.7, dens: 0.16, w: 0.014, tint: [1.15, 1.05, 0.82], dry: [1.5, 1.3, 0.85], dryAmt: 0.8, wind: 0.05, minRoad: 0.8 },
};
// rings per tier: [spacing m, inner radius, outer radius, blades per clump, segments per blade]; fade: [start, end] of the
// clump-by-clump thinning in the last ring (m)
const TIER = {
  medium: { rings: [[0.30, 0, 9, 7, 3], [0.5, 9, 20, 6, 2], [0.86, 20, 32, 5, 1]], fade: [22, 32] },
  mhigh:  { rings: [[0.28, 0, 10, 7, 3], [0.46, 10, 23, 7, 2], [0.8, 23, 40, 6, 1]], fade: [27, 40] },
  high:   { rings: [[0.25, 0, 11, 8, 3], [0.42, 11, 26, 7, 2], [0.72, 26, 46, 6, 1]], fade: [31, 46] },
  ultra:  { rings: [[0.22, 0, 12, 8, 4], [0.38, 12, 28, 8, 2], [0.64, 28, 54, 7, 1]], fade: [36, 54] },
};
const SECT = 8, _fw = new THREE.Vector3();   // [split]
const BAND = 1.6;   // half width of the dithered hand-over between two rings (m)

// one clump: n blades, each a strip of `seg` segments tapering to a point; attributes carry the blade's own shape
function clumpGeometry(n, seg, R, rnd) {
  const pos = [], bl = [], b2 = [], idx = [];
  for (let b = 0; b < n; b++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * R;
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r, yaw = rnd() * Math.PI * 2;
    const hf = 0.55 + rnd() * 0.6, lean = 0.08 + rnd() * rnd() * 0.75, curl = rnd(), wf = 0.7 + rnd() * 0.6, hs = rnd();
    const base = pos.length / 3;
    for (let k = 0; k < seg; k++) {
      const t = k / seg;
      pos.push(-1, t, 0, 1, t, 0);
      for (let q = 0; q < 2; q++) { bl.push(ox, oz, yaw, hf); b2.push(lean, curl, wf, hs); }
    }
    pos.push(0, 1, 0); bl.push(ox, oz, yaw, hf); b2.push(lean, curl, wf, hs);
    for (let k = 0; k < seg - 1; k++) { const v = base + k * 2; idx.push(v, v + 1, v + 3, v, v + 3, v + 2); }
    const v = base + (seg - 1) * 2; idx.push(v, v + 1, v + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const nrm = new Float32Array(pos.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aBl', new THREE.Float32BufferAttribute(bl, 4));
  g.setAttribute('aB2', new THREE.Float32BufferAttribute(b2, 4));
  g.setIndex(idx);
  return g;
}

const VS_PARS = /* glsl */`
  attribute vec2 aOff; attribute vec4 aBl; attribute vec4 aB2;
  uniform sampler2D gfH, gfN, gfG, gfM, gfNoise; uniform highp sampler2DArray gfLA;
  uniform vec4 gfMapV, gfMap, gfRing, gfWin, gfA, gfB, gfD, gfP, gfP2, gfP3; uniform vec3 gfTint, gfDry, gfLT, gfVarA, gfVarB; uniform float gfLS, uNatTime;
  uniform float uTrOn, uTrTime; uniform vec4 uTrCar, uTrSize, uTrWin; uniform sampler2D uTrMap;
  varying vec3 vGfC; varying float vGfK;
  float gfHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float gfTerrH(vec2 w){ vec2 fp = (w - gfMapV.xy) * gfMapV.z - 0.5; vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(gfH, 0) - 1;
    float a = texelFetch(gfH, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(gfH, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).r;
    float c = texelFetch(gfH, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).r, d = texelFetch(gfH, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).r;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
  vec3 gfPos; vec3 gfNrm;
  void gfBlade() {
    gfPos = vec3(0.0, -1.0e5, 0.0); gfNrm = vec3(0.0, 1.0, 0.0); vGfK = 0.0; vGfC = vec3(0.0);
    vec2 id = gfRing.yz + aOff;
    float s1 = gfHash(id), s2 = gfHash(id + 17.31), s3 = gfHash(id + 41.73), s4 = gfHash(id + 73.19), s5 = gfHash(id + 91.67);
    vec2 P = (id + 0.5 + (vec2(s2, s3) - 0.5) * 0.92) * gfRing.x;
    float d = distance(P, cameraPosition.xz);
    // the ring's window (dithered hand-over to the next ring) and, in the last ring, the clump-by-clump thinning
    float win = smoothstep(gfWin.x - ${BAND.toFixed(2)}, gfWin.x + ${BAND.toFixed(2)}, d) * (1.0 - smoothstep(gfWin.y - ${BAND.toFixed(2)}, gfWin.y + ${BAND.toFixed(2)}, d));
    if (gfRing.w > 0.5) { float E = mix(gfWin.z, gfWin.w, s4 * s4); win *= 1.0 - smoothstep(E - 3.0, E, d); }
    if (s1 >= win) return;
    // cheap cull before any texture fetch: clumps behind the camera or well outside the horizontal field of view
    { vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); vec2 fh = fwd.xz; float fl0 = length(fh);
      vec2 dv = P - cameraPosition.xz; float dl = length(dv);
      if (fl0 > 0.2 && dl > 2.5 && dot(dv, fh) < dl * fl0 * gfP3.w) return; }
    float h = gfTerrH(P);
    vec4 cc = projectionMatrix * viewMatrix * vec4(P.x, h + 0.25, P.y, 1.0);
    float m = 1.2 + gfRing.x * 2.0;
    if (cc.w < -m || abs(cc.x) > cc.w * 1.08 + m || abs(cc.y) > cc.w * 1.08 + m) return;   // outside the view
    vec2 tuv = (P - gfMap.xy) * gfMap.zw;
    vec4 tn = textureLod(gfN, tuv, 0.0), gm = textureLod(gfG, tuv, 0.0), tm = textureLod(gfM, tuv, 0.0);
    vec2 tnS = textureLod(gfN, tuv, 1.6).rg * 2.0 - 1.0;
    vec3 N; N.xz = tn.rg * 2.0 - 1.0; N.y = sqrt(max(1.0 - dot(N.xz, N.xz), 0.0004));
    float slope = 1.0 - sqrt(max(1.0 - dot(tnS, tnS), 0.0004));
    float ao = 0.25 + 0.75 * tn.b, macro = tn.a, roadD = gm.r * 24.0, cliff = gm.g, river = gm.b, patchN = gm.a;
    float nzA = textureLod(gfNoise, P * 0.0031, 0.0).r, nzB = textureLod(gfNoise, P * 0.023, 0.0).g, nzP = textureLod(gfNoise, P * 0.061 + 0.37, 0.0).r;
    // where the terrain shows turf (terrain.js TERRAIN_PBR: rock, scree, shoulder, bare patches, litter)
    float wRock = smoothstep(gfA.x, gfA.y, slope + cliff * 0.16 + (nzB - 0.5) * 0.18);
    float foot = (1.0 - ao) * 0.32 + max(tm.a - 0.5, 0.0) * 0.6;
    float wScree = smoothstep(gfA.x * 0.68, gfA.x, slope + foot + (nzB - 0.5) * 0.14) * gfA.z;
    float flatW = 1.0 - smoothstep(0.2, 0.36, slope);
    float wShould = (1.0 - smoothstep(gfB.x, gfB.x + gfB.y, roadD + (patchN - 0.5) * 1.6)) * flatW;
    float wAlt = smoothstep(0.66, 0.86, patchN + tm.g * 0.12 + slope * 0.55) * gfA.w;
    float wCov = smoothstep(0.5, 0.85, tm.g * 0.75 + (patchN - 0.5) * 0.6) * gfD.z;
    float dens = (1.0 - wRock) * (1.0 - wScree) * (1.0 - wShould) * (1.0 - 0.85 * wAlt) * (1.0 - 0.6 * wCov) * (1.0 - smoothstep(0.2, 0.6, river)) * (1.0 - tm.b * 0.6);
    dens *= smoothstep(gfP2.z, gfP2.z + 0.35, roadD);                                   // never on the tarmac or the curbs
    if (gfP2.w > 0.5) dens *= 1.0 - smoothstep(gfB.z - gfB.w, gfB.z + gfB.w * 0.5, h + (macro - 0.5) * 60.0);   // below the snow line only
    dens *= smoothstep(gfP3.z, gfP3.z + 1.5, h);                                         // above the beach
    dens *= gfP.z * mix(0.55, 1.15, smoothstep(0.25, 0.75, nzP));                        // thicker and thinner patches
    if (s5 * 0.999 >= dens) return;
    // blade height: patches of longer and shorter grass, mown near the road where the map mows
    float H = gfP.x * mix(1.0 - gfP.y, 1.0 + gfP.y, smoothstep(0.2, 0.8, nzP * 0.7 + nzB * 0.3)) * (0.78 + 0.44 * s3) * aBl.w;
    if (gfP2.x > 0.0) { float mw = 1.0 - smoothstep(gfP2.x - 3.0, gfP2.x + 3.0, roadD + (nzB - 0.5) * 6.0); H = mix(H, gfP2.y * (0.75 + 0.5 * s3) * aBl.w, mw); }
    H *= mix(0.55, 1.0, smoothstep(gfP2.z, gfP2.z + 1.2, roadD));                       // shorter right at the edge (trodden, sprayed)
    H *= smoothstep(0.0, 0.25, dens);
    vGfK = 1.0;
    // the blade: across its face (yaw), bending over along its length (lean, curl), wind, the car
    float t = position.y, yaw = aBl.z + s4 * 6.2832;
    vec2 fa = vec2(cos(yaw), sin(yaw)), fl = vec2(-fa.y, fa.x);
    float wd = gfP.w * aB2.z * (1.0 + d * 0.05) * pow(1.0 - t, 0.75) * 0.5;               // half width: wider with distance (keeps its coverage)
    vec2 root = P + aBl.xy;
    float ph = dot(root, vec2(0.21, 0.17));
    float gust = sin(uNatTime * 1.15 + ph) * 0.55 + sin(uNatTime * 2.7 + ph * 1.9) * 0.3 + 0.35 + 0.4 * textureLod(gfNoise, root * 0.02 - vec2(uNatTime * 0.05, uNatTime * 0.03), 0.0).r;
    vec2 wv = vec2(0.82, 0.48) * gust * gfP3.y + vec2(sin(uNatTime * 4.3 + ph * 7.0 + aB2.w * 6.0), cos(uNatTime * 3.7 + ph * 5.0)) * gfP3.y * 0.18;
    float lean = aB2.x * (0.6 + 0.4 * aB2.y);
    vec2 bend = (fl * lean + wv / max(H, 0.05)) * H * t * t;
    float y = H * t * (1.0 - 0.35 * lean * t * t);
    vec3 w = vec3(root.x + fa.x * position.x * wd + bend.x, 0.0, root.y + fa.y * position.x * wd + bend.y);
    w.y = h + dot(-N.xz / N.y, root - P) + y - 0.02;                                      // on the slope of the ground under the clump
    if (uTrOn > 0.5 && t > 0.0) {                                                        // [trample] pushed aside by the car, flattened in its tracks
      vec2 dd = w.xz - uTrCar.xy, fw = uTrCar.zw, rt = vec2(-fw.y, fw.x);
      float lx = dot(dd, rt), lz = dot(dd, fw), ex = abs(lx) - uTrSize.y, ez = abs(lz) - uTrSize.x, o = max(ex, ez);
      float k = 1.0 - smoothstep(-0.15, uTrSize.z, o); vec2 off = vec2(0.0); float drop = 0.0;
      if (k > 0.0) { vec2 dir = ex > ez ? rt * sign(lx) : fw * sign(lz); off += dir * y * 1.1 * k; drop += y * 0.85 * k; }
      vec2 tuv2 = (root - uTrWin.xy) / uTrWin.z + 0.5;
      if (uTrWin.w > 0.5 && tuv2.x > 0.0 && tuv2.y > 0.0 && tuv2.x < 1.0 && tuv2.y < 1.0) { float tr = textureLod(uTrMap, tuv2, 0.0).r; off += fl * y * tr; drop += y * 0.8 * tr; }
      w.xz += off; w.y -= min(drop, y * 0.9);
    }
    gfPos = w;
    // normal: the blade's face turned to the camera, leaning on the ground's normal (a field is shaded like soft ground)
    vec3 nb = normalize(vec3(fl.x, 0.35 * t, fl.y)); if (dot(nb, cameraPosition - w) < 0.0) nb = -nb;
    gfNrm = normalize(mix(nb, N, 0.8));
    // colour: the turf photo under the clump (low mip, the ground's own tint and macro drift), drier in patches, darker at the root
    vec3 g = textureLod(gfLA, vec3(P * gfLS, 2.0), 5.0).rgb * gfLT * mix(gfVarA, gfVarB, smoothstep(0.3, 0.7, macro * 0.5 + nzA * 0.5));
    float L = dot(g, vec3(0.2126, 0.7152, 0.0722));
    g = mix(vec3(L), g, 1.12) * gfTint;
    float dry = smoothstep(0.42, 0.72, nzB * 0.55 + textureLod(gfNoise, P * 0.11 + 0.71, 0.0).g * 0.3 + s3 * 0.25) * gfP3.x;
    g = mix(g, vec3(L) * gfDry, dry * (0.6 + 0.4 * aB2.w));
    g *= (0.86 + 0.3 * aB2.w) * mix(0.66, 1.06, pow(t, 0.6)) * mix(0.8, 1.0, ao);
    g = mix(g, g * vec3(1.12, 1.06, 0.82), t * t * 0.5);                                 // paler, yellower tips
    vGfC = g;
  }
`;

function material(terrain, cfg, ring, last, fade) {
  const T = terrain.uniforms, G = terrain.biome.ground, arr = terrain.layerArr;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  m.userData.poolSkip = true;   // [env3] the street-lamp pool patch (dress_kit poolLit) would take it past 16 texture units with the 7 vertex samplers
  m.name = 'grassfield';
  const U = {
    gfH: { value: terrain.hRT.texture }, gfN: { value: terrain.nRT.texture }, gfG: { value: terrain.gRT.texture }, gfM: { value: terrain.mRT.texture },
    gfNoise: T.tNoise, gfLA: { value: arr.col },
    gfMapV: { value: new THREE.Vector4(terrain.ox, terrain.oz, 1 / terrain.cell, 0) }, gfMap: T.uMap,
    gfRing: { value: new THREE.Vector4(ring[0], 0, 0, last ? 1 : 0) },
    gfWin: { value: new THREE.Vector4(ring[1] > 0 ? ring[1] : -1e4, last ? 1e4 : ring[2], fade[0], fade[1]) },
    gfA: T.uGA, gfB: T.uGB, gfD: T.uGD,
    gfP: { value: new THREE.Vector4(cfg.h, cfg.hv, cfg.dens, cfg.w) },
    gfP2: { value: new THREE.Vector4(cfg.mow ? cfg.mow[0] : 0, cfg.mow ? cfg.mow[1] : 0, cfg.minRoad ?? 0.3, (G.kind | 0) === 1 ? 1 : 0) },
    gfP3: { value: new THREE.Vector4(cfg.dryAmt, cfg.wind, (terrain.biome.sea ? terrain.biome.sea.level : -1e6) + (cfg.sea ?? 0), 0) },
    gfTint: { value: new THREE.Vector3(...cfg.tint) }, gfDry: { value: new THREE.Vector3(...cfg.dry) },
    gfLT: { value: T.uLT.value[2].clone() }, gfLS: { value: T.uLS.value[2] }, gfVarA: T.uVarA, gfVarB: T.uVarB,
  };
  m.userData.gf = U;
  m.onBeforeCompile = (sh) => {
    atmosInject(sh);
    Object.assign(sh.uniforms, U, TRAMPLE); sh.uniforms.uNatTime = NAT.uNatTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VS_PARS)
      .replace('#include <beginnormal_vertex>', 'gfBlade();\nvec3 objectNormal = gfNrm;')
      .replace('#include <begin_vertex>', 'vec3 transformed = gfPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (vGfK < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGfC; varying float vGfK;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGfC;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection; nonPerturbedNormal = normal;')   // the vertex normal already faces the camera
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { vec3 gV = normalize(vAtW - cameraPosition); float gBack = pow(max(dot(gV, uAtSunDir), 0.0), 3.0);
          reflectedLight.directDiffuse += material.diffuseColor * directionalLights[0].color * (atVis * 0.55 * RECIPROCAL_PI * (0.3 + 0.7 * gBack)); }
        #endif`);
  };
  m.customProgramCacheKey = () => 'grassfield-v1';
  return m;
}

const TIER_OF = (name) => (name === 'mhigh' ? 'mhigh' : name === 'high' ? 'high' : name === 'ultra' ? 'ultra' : name === 'medium' ? 'medium' : null);

/** Plants the field on a map with a layered photo ground and an entry in GRASS. Returns { rings, clumps } or null. */
export function buildGrassField(level) {
  const id = level.def && level.def.id, cfg = GRASS[id], terrain = level.terrain;
  if (!cfg || !terrain || !terrain.gRT || !terrain.layerArr || !terrain.uniforms || !terrain.uniforms.uGA) return null;
  if (ENV3_OFF || (typeof location !== 'undefined' && /[?&]nograssfield\b/.test(location.search))) return null;   // A/B
  const r = level.renderer, tierName = TIER_OF(r && r.qualityName);
  if (!tierName) return null;
  const TQ = TIER[tierName];
  let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const group = new THREE.Group(); group.name = 'grassfield'; group.matrixAutoUpdate = false;
  const meshes = []; let clumps = 0;
  TQ.rings.forEach((ring, k) => {
    const [sp, rIn, rOut, n, seg] = ring, last = k === TQ.rings.length - 1;
    const g = clumpGeometry(Math.round(n * (k < 2 ? cfg.n || 1 : 1)), seg, sp * 0.95, rnd);   // cfg.n: more blades a clump on the short mown turf (near rings)
    const lo = Math.max(0, rIn - BAND - sp * 1.5), hi = rOut + BAND + sp * 1.5, M = Math.ceil(hi / sp) + 1, offs = [];
    for (let j = -M; j <= M; j++) for (let i = -M; i <= M; i++) { const dd = Math.hypot(i, j) * sp; if (dd >= lo && dd <= hi) offs.push(i, j); }
    // [split] the rings in 45 degree sectors: those behind the camera are not drawn at all (each clump used to be
    // rejected in the vertex shader, one vertex at a time: 0.6 M triangles a frame, two thirds of them out of view)
    const mat = material(terrain, cfg, ring, last, TQ.fade), secs = Array.from({ length: SECT + 1 }, () => []);
    for (let q = 0; q < offs.length; q += 2) secs[Math.hypot(offs[q], offs[q + 1]) * sp < 3.4 ? SECT : Math.min(SECT - 1, Math.floor((Math.atan2(offs[q + 1], offs[q]) / (Math.PI * 2) + 0.5) * SECT))].push(offs[q], offs[q + 1]);
    secs.forEach((list, si) => {   // (the last one: the clumps at the camera's feet, always drawn)
    if (!list.length) return;
    const G = new THREE.InstancedBufferGeometry(); for (const a in g.attributes) G.setAttribute(a, g.attributes[a]); G.setIndex(g.index);
    G.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(list), 2));
    G.instanceCount = list.length / 2; clumps += G.instanceCount;
    G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    const mesh = new THREE.Mesh(G, mat); if (si < SECT) mesh.userData.dir = ((si + 0.5) / SECT - 0.5) * Math.PI * 2;
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'grassfield:' + k;
    mesh.layers.set(5);   // [perf2] reflect.js FOLIAGE_LAYER: the main view only (its far-off bounds hid it from classify(): ~270k triangles in every car-probe face and wet-road mirror frame)
    group.add(mesh); meshes.push(mesh);
    });
  });
  level.root.add(group);
  level.updaters.push((dt, t, cam) => {
    if (!cam) return;
    const on = !!TIER_OF(r && r.qualityName); group.visible = on; if (!on) return;
    // the horizontal half angle that still sees ground: the diagonal of the view plus a margin (a pitched-down view sees wider)
    const vh = (cam.fov || 60) * Math.PI / 360, hh = Math.atan(Math.tan(vh) * (cam.aspect || 1.78)), half = Math.min(Math.PI, Math.hypot(hh, vh) + 0.35), cs = Math.cos(half);
    cam.getWorldDirection(_fw); const fl = Math.hypot(_fw.x, _fw.z), yaw = Math.atan2(_fw.z, _fw.x);
    for (const mesh of meshes) if (mesh.userData.dir !== undefined) { const d = Math.abs(((mesh.userData.dir - yaw) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI); mesh.visible = fl <= 0.2 || d < half + Math.PI / SECT + 0.12; }   // [split] (the shader keeps every clump when the camera looks straight down)
    for (const mesh of meshes) { const U = mesh.material.userData.gf, sp = U.gfRing.value.x; U.gfRing.value.y = Math.floor(cam.position.x / sp); U.gfRing.value.z = Math.floor(cam.position.z / sp); U.gfP3.value.w = cs; }
  });
  level.grassField = { rings: TQ.rings.length, clumps, tier: tierName };
  return level.grassField;
}
