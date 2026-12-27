// Streams instanced vegetation and rocks along the track. Placement is precomputed per 128 m chunk
// from the baked terrain (height, slope, forest/wet masks); each frame-window copies the chunks around
// the player into a handful of InstancedMeshes (near chunks → LOD0, far chunks → LOD1).
//
// [nat] Foliage effects, opt-in per material through key(..., { fx }) / addRock(..., { fx }):
//   fx.wind  [amp m, refHeight m, flutter m]  vertex sway growing with height (grass, leaves, whole trees)
//   fx.transl  0..1                           back-lit leaves / grass toward the sun (terrain-shadowed)
//   fx.snow  0..1                             snow on up-facing surfaces (world normal)
//   fx.trample true                           [trample] bends away from the car's body, flattened where its wheels ran (fx/trample.js)
//   fx.solid 0..1 (default 0.32)               alpha gain per mip level on cut-out cards: keeps coverage with distance
//   fx.shrink true                             with fx.fade: instances shrink into the ground over the band instead of dithering
//   fx.fade  [in0, in1, out0, out1] metres    per-instance camera-distance cross-fade: a mesh key fading out and an
//                                             impostor key fading in over the same distances make a pop-free LOD; instances
//                                             outside the band are clipped in the vertex shader (no fill cost)
// Keys also take `back` (metres kept behind the player, default 240) and `dist` [min, max] metres: a real camera-distance
// filter per instance, refreshed every few metres of travel. Chunks are indexed along the track, so on hairpins the other
// leg of the road is "far" by index but close by eye: dist-keys take a wide index window and keep only what is truly near
// (or, for impostors, truly far).
import * as THREE from 'three';
import { RNG, clamp } from '../core/noise.js';
import { floraSpecies, floraUniforms, FLORA_VARIANTS } from './kit/flora.js';
import { atmosInject, chainCompile } from './atmos.js';
import { clusterLod, triCount } from '../core/lod.js';
import { trampleInject } from '../drift/fx/trample.js';   // [trample] grass and shrubs bend away from the car and lie trampled where the wheels ran

const CHUNK = 128;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _nF = new THREE.Vector3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

// [atmo] crown shading shared by the tree leaf shader (natInject) and the impostor bake (dress_util.bakeImpostors).
// c = crown centre (object space) and radius; p = object-space position. natBlossom: cherry blossom texels (pink, bright)
// take a pale pink with their own light and dark detail, per cluster from near white through pale pink to a deeper pink;
// anything else (pine needles, oak leaves) is left as it is.
export const CROWN_GLSL = `
vec3 natCrownN(vec3 p, vec4 c) { return normalize(p - c.xyz + vec3(0.0, 0.3 * c.w, 0.0)); }
float natCrownAO(vec3 p, vec4 c) { vec3 d = p - c.xyz; return mix(0.58, 1.0, smoothstep(0.15, 0.95, length(d) / c.w)) * mix(0.76, 1.0, smoothstep(-0.7, 0.35, d.y / c.w)); }
float natCrownVar(vec3 p, vec4 c) { return fract(sin(dot(floor(p * 1.3 + c.w), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 natBlossom(vec3 col, float v) {
  float pk = smoothstep(0.0, 0.06, col.r - col.g) * smoothstep(0.25, 0.5, col.r), L = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 tgt = v < 0.3 ? mix(vec3(0.92, 0.82, 0.84), vec3(0.9, 0.64, 0.7), v / 0.3) : v < 0.8 ? mix(vec3(0.9, 0.64, 0.7), vec3(0.88, 0.56, 0.64), (v - 0.3) / 0.5) : mix(vec3(0.88, 0.56, 0.64), vec3(0.82, 0.4, 0.54), (v - 0.8) / 0.2);
  return mix(col * (0.88 + 0.24 * v), tgt * clamp(L / 0.42, 0.3, 1.35), pk);
}
// graded blossom (pink, blue over green: not bark, not needles), for the lighting below
float natPink(vec3 c) { float r = max(c.r, 1e-3); return smoothstep(0.08, 0.2, (c.r - c.g) / r) * smoothstep(-0.02, 0.03, (c.b - c.g) / r); }
`;
// [gp] snow on conifer boughs, shared by the leaf shader (natInject) and the impostor bake (dress_util.bakeImpostors).
// The pine boughs are near-vertical alpha cards, so their geometric normal says nothing about which needles face the sky:
// natSnowCap looks straight up from the texel through the card's own texture (the world-up direction carried into uv
// space with screen derivatives) and returns how open the sky is just above it: 1 on the top edge of every bough, all
// the way down the tree, 0 under and inside. natSnowEx = exposure in the crown (outer branch tips and the top more, near
// the trunk and the lower crown less). natSnowMask adds horizontal faces and clumps (35 cm and 14 cm value noise).
export const SNOW_GLSL = `
float natH3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float natVN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(natH3(i), natH3(i + vec3(1, 0, 0)), f.x), mix(natH3(i + vec3(0, 1, 0)), natH3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(natH3(i + vec3(0, 0, 1)), natH3(i + vec3(1, 0, 1)), f.x), mix(natH3(i + vec3(0, 1, 1)), natH3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float natSnowCap(sampler2D m, vec2 uv, vec3 P, float cut) {
  vec3 q0 = dFdx(P), q1 = dFdy(P); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  float a00 = dot(q0, q0), a01 = dot(q0, q1), a11 = dot(q1, q1), det = a00 * a11 - a01 * a01;
  if (abs(det) < 1e-14) return 0.0;
  float c0 = (a11 * q0.y - a01 * q1.y) / det, c1 = (a00 * q1.y - a01 * q0.y) / det;   // world up projected on the card = c0 q0 + c1 q1
  float rise = c0 * q0.y + c1 * q1.y; if (rise < 0.15) return 0.0;                   // card lying flat: the normal decides
  vec2 d = (c0 * s0 + c1 * s1) / rise;                                                // uv per metre straight up the card
  float e1 = 1.0 - smoothstep(cut * 0.6, cut, textureGrad(m, uv + d * 0.045, s0, s1).a);
  float e2 = 1.0 - smoothstep(cut * 0.6, cut, textureGrad(m, uv + d * 0.11, s0, s1).a);
  float e3 = 1.0 - smoothstep(cut * 0.6, cut, textureGrad(m, uv + d * 0.24, s0, s1).a);
  return max(e1, max(0.8 * e2, 0.45 * e3));
}
float natSnowEx(vec3 p, vec4 c) {
  if (c.w <= 0.0) return 0.75;
  float f = clamp((c.y + 1.25 * c.w - p.y) / (2.5 * c.w), 0.0, 1.0), r = length(p.xz - c.xz) / (max(0.14, f) * 0.5 * c.w);
  return clamp(smoothstep(0.25, 0.95, r) + 0.35 * (1.0 - f), 0.0, 1.0);
}
float natSnowMask(float cap, float ny, float ex, vec3 w) {
  float cl = natVN(w * 2.8) * 0.65 + natVN(w * 7.1 + 3.7) * 0.35;
  float top = max(cap, smoothstep(0.3, 0.75, ny));
  return clamp(top * smoothstep(0.28, 0.62, cl + 0.22 * ex) * mix(0.5, 1.0, ex) + 0.1 * ex * smoothstep(0.45, 0.8, cl), 0.0, 1.0);
}
// snow colour: sunlit-white on the outside, the lower and inner crown a cooler, darker blue-white
vec3 natSnowCol(float ex, float ao) { return mix(vec3(0.66, 0.75, 0.9), vec3(0.93, 0.95, 0.98), clamp(ex * 0.75 + 0.25, 0.0, 1.0)) * mix(0.78, 1.0, ao); }
`;
// [atmo] light inside a blossom crown: what reaches the shaded petals has bounced between pink petals (the cool sky fill
// turns cool pink, not lavender), and the petals' white scatter takes a little of the orange out of the low sun
const BLOSSOM_LIGHT = `
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.1, 0.93, 0.92), natPkF);
    reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(0.97, 1.0, 1.08), natPkF);`;
// the crown sphere of a tree's leaf geometry (object space centre, radius), null for anything narrower than 1.5 m
export function crownOf(g) {
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), r = Math.max(sz.x, sz.z) * 0.5;
  return r > 1.5 ? new THREE.Vector4(c.x, c.y, c.z, Math.max(r, sz.y * 0.4)) : null;
}
// [nat] shared foliage uniforms (time for wind); per-material fade bands live in material.userData.natFade
export const NAT = { uNatTime: { value: 0 } };
const f1 = (v) => Number(v).toFixed(4);
function natInject(sh, fx, mat) {
  if (sh.vertexShader.includes('uNatTime')) return;
  sh.uniforms.uNatTime = NAT.uNatTime;
  const fade = !!fx.fade, wind = fx.wind;
  if (fade) sh.uniforms.uNatFade = { value: mat.userData.natFade };
  let vs = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uNatTime;' + (fade ? '\nuniform vec4 uNatFade; varying float vNatFade;' : ''));
  let body = `#include <begin_vertex>
  #ifdef USE_INSTANCING
    vec3 natO = instanceMatrix[3].xyz;
  #else
    vec3 natO = modelMatrix[3].xyz;
  #endif\n`;
  if (wind) body += `  { float natH = max(transformed.y, 0.0) / ${f1(wind[1])}; float natPh = natO.x * 0.21 + natO.z * 0.17;
    float natG = sin(uNatTime * 1.15 + natPh) * 0.55 + sin(uNatTime * 2.7 + natPh * 1.9) * 0.3 + 0.35;
    float natF = sin(uNatTime * 5.3 + dot(transformed, vec3(1.7, 2.3, 1.1)) + natPh) * ${f1(wind[2] || 0)};
    transformed.xz += vec2(0.82, 0.48) * (natG * ${f1(wind[0])} * min(natH * natH, 2.5)) + vec2(natF, natF * 0.7) * min(natH, 1.0); }\n`;
  // [hlpolish] fx.thin (with fx.shrink): density LOD instead of a band. Each instance has its own end distance, spread over
  // [out0, out1] (by a hash of its position), and shrinks away over the last ~7 m before it: the planting thins out with
  // distance tuft by tuft, so no ring of growing cards travels ahead of the car
  if (fade && fx.thin) body += `  { float natD = distance(cameraPosition.xz, natO.xz), natSd = fract(sin(dot(floor(natO.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
    float natE = mix(uNatFade.z, uNatFade.w, natSd * natSd); vNatFade = smoothstep(uNatFade.x, uNatFade.y, natD) * (1.0 - smoothstep(natE - 7.0, natE, natD)); transformed *= vNatFade; }\n`;
  else if (fade) body += `  { float natD = distance(cameraPosition.xz, natO.xz); vNatFade = smoothstep(uNatFade.x, uNatFade.y, natD) * (1.0 - smoothstep(uNatFade.z, uNatFade.w, natD));${fx.shrink ? ' transformed *= vNatFade;' : ''} }\n`;
  // [gapB] fx.pop: no stipple at all. Each instance switches whole at its own point inside the band (a per-instance threshold
  // from its position), so a mesh / impostor hand-over is spread over the band tree by tree instead of dissolving every
  // tree into a screen-door pattern (which reads as dots wherever TAA cannot hide it: in motion, on the tiers without TAA)
  if (fade && fx.pop && !fx.shrink) body += `  { float natSeed = 0.02 + 0.96 * fract(sin(dot(floor(natO.xz * 4.0), vec2(12.9898, 78.233))) * 43758.5453); vNatFade = step(natSeed, vNatFade); }\n`;
  vs = vs.replace('#include <begin_vertex>', body);
  // [atmo] tree crowns (leaf materials of trees, see Scatter.key): the leaf normals lean toward a spherized crown normal so
  // the crown has a lit side and a shaded side instead of every card shading alone (done per pixel, after the double-sided
  // flip: a card seen from its back no longer turns the crown normal inward); the inside and the underside of the crown
  // darken (ambient occlusion); clusters vary in colour (blossom from white to deeper pink). The impostor bake
  // (dress_util.bakeImpostors) runs the same CROWN_GLSL, so the far trees carry exactly this shading.
  const canopy = !!mat.userData.natCrown && !fx.nmap;
  if (canopy) {
    sh.uniforms.uNatCrown = { value: mat.userData.natCrown };
    vs = vs.replace('#include <common>', '#include <common>\nuniform vec4 uNatCrown; varying float vNatAO; varying float vNatVar; varying vec3 vNatSN;\n' + CROWN_GLSL)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  { vNatAO = natCrownAO(position, uNatCrown); vNatVar = natCrownVar(position, uNatCrown);
    vec3 natSN = natCrownN(position, uNatCrown);
    #ifdef USE_INSTANCING
      natSN = mat3(instanceMatrix) * natSN;
    #endif
    vNatSN = normalize(normalMatrix * natSN); }`);
  }
  // [atmo] impostors (fx.nmap): the bake holds the crown's normals (card space) next to its colour; the card's own axis
  // (attribute natU, see crossGeo) turns them into world normals, mirrored through the card for the side facing away
  if (fx.nmap) {
    sh.uniforms.uNatNrm = { value: mat.userData.natNrm };
    vs = vs.replace('#include <common>', '#include <common>\nattribute vec3 natU; varying vec3 vNatU;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
    vNatU = mat3(modelMatrix) * (mat3(instanceMatrix) * natU);
  #else
    vNatU = mat3(modelMatrix) * natU;
  #endif`);
  }
  if (fade) vs = vs.replace('#include <project_vertex>', '#include <project_vertex>\n  if (vNatFade < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
  sh.vertexShader = vs;
  let fs = sh.fragmentShader;
  // cut-out cards: alpha averaged down the mip chain falls under the cut-off and the plant thins to dots with distance;
  // scaling alpha with the mip level keeps the coverage (and the silhouette solid) at every distance
  const solid = `
      #if defined( USE_MAP ) && defined( USE_ALPHATEST )
      { vec2 natTS = vec2(textureSize(map, 0)); vec2 natDx = dFdx(vMapUv) * natTS, natDy = dFdy(vMapUv) * natTS;
        float natLod = max(0.0, 0.5 * log2(max(dot(natDx, natDx), dot(natDy, natDy))));
        diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + ${f1(fx.solid ?? 0.32)} * natLod)); }
      #endif`;
  const xfade = fade && !fx.shrink;                                  // shrink: instances scale to nothing instead (no stipple at all)
  if (xfade) fs = fs.replace('#include <common>', '#include <common>\nvarying float vNatFade; uniform float uNatTime;');
  fs = fs.replace('#include <alphatest_fragment>', solid + (xfade ? `
      #ifdef ALPHA_TO_COVERAGE
        #include <alphatest_fragment>
        diffuseColor.a *= vNatFade;
      #else
        if (vNatFade < 0.996 && vNatFade < fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * mod(floor(uNatTime * 60.0), 64.0), vec2(0.06711056, 0.00583715))))) discard;   // pattern moves every frame: temporal AA averages it into a real blend
        #include <alphatest_fragment>
      #endif` : '\n      #include <alphatest_fragment>'));
  if (canopy) fs = fs.replace('#include <common>', '#include <common>\nvarying float vNatAO; varying float vNatVar; varying vec3 vNatSN;\n' + CROWN_GLSL)
    .replace('#include <alphahash_fragment>', `#include <alphahash_fragment>
    diffuseColor.rgb = natBlossom(diffuseColor.rgb, vNatVar) * vNatAO; float natPkF = natPink(diffuseColor.rgb);`)   // (not at alphatest_fragment: with the cross-fade that include first appears in the unused alpha-to-coverage branch)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + BLOSSOM_LIGHT)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n    normal = normalize(mix(normal, normalize(vNatSN), 0.62));');
  if (fx.nmap) fs = fs.replace('#include <common>', '#include <common>\nuniform sampler2D uNatNrm; varying vec3 vNatU;\n' + CROWN_GLSL)
    .replace('#include <alphahash_fragment>', '#include <alphahash_fragment>\n    float natPkF = natPink(diffuseColor.rgb);')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + BLOSSOM_LIGHT)
    // a card turning edge-on (a squeezed sliver of the whole tree) fades out; the crossed card takes over
    .replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.a *= smoothstep(0.12, 0.42, abs(dot(normalize(cameraPosition - vAtW), normalize(cross(vNatU, vec3(0.0, 1.0, 0.0))))));`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { vec3 natB = texture2D(uNatNrm, vMapUv).xyz * 2.0 - 1.0, natU = normalize(vNatU), natF = normalize(cross(natU, vec3(0.0, 1.0, 0.0)));
      if (dot(cameraPosition - vAtW, natF) < 0.0) natF = -natF;
      normal = normalize((viewMatrix * vec4(natB.x * natU + natB.y * vec3(0.0, 1.0, 0.0) + natB.z * natF, 0.0)).xyz); }`)
    // the crown shadows itself: leaves on the side away from the sun lie in its shadow on the mesh (shadow map), so the
    // sun (direct and shining through) reaches the impostor's far side only at the rim
    .replace('atVis *= atFarVis(vAtW);', 'atVis *= atFarVis(vAtW);\natVis *= mix(0.2, 1.0, smoothstep(-0.3, 0.35, dot(inverseTransformDirection(normal, viewMatrix), uAtSunDir)));');
  if (fx.snow) {
    // [gp] snow on every bough's upper edge down the whole tree (SNOW_GLSL), not only where the crown normal points up;
    // the per-card normal is taken before the crown bend (natN0), the snow itself turns the normal toward the sky
    if (canopy) {
      sh.uniforms.uNatCrownS = { value: mat.userData.natCrown };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNatPO;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vNatPO = position;');
    }
    fs = fs.replace('#include <common>', '#include <common>\n' + SNOW_GLSL + (canopy ? 'varying vec3 vNatPO; uniform vec4 uNatCrownS;\n' : ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n    vec3 natN0 = normal;')
      .replace('#include <lights_physical_fragment>', `{ float natNy = inverseTransformDirection(natN0, viewMatrix).y;
      #if defined( USE_MAP ) && defined( USE_ALPHATEST )
        float natCap = natSnowCap(map, vMapUv, vAtW, 0.42);
      #else
        float natCap = 0.0;
      #endif
      float natEx = ${canopy ? 'natSnowEx(vNatPO, uNatCrownS)' : '0.75'}, natAO = ${canopy ? 'vNatAO' : '1.0'};
      float natSn = natSnowMask(natCap, natNy, natEx, vAtW) * ${f1(fx.snow)};
      diffuseColor.rgb = mix(diffuseColor.rgb * 0.82, natSnowCol(natEx, natAO), natSn);
      normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.55 * natSn)); }
    #include <lights_physical_fragment>`);
  }
  if (fx.transl) fs = fs.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
    { vec3 natV = normalize(vAtW - cameraPosition);
      float natBack = pow(max(dot(natV, uAtSunDir), 0.0), 3.0);
      float natThru = max(dot(-inverseTransformDirection(normal, viewMatrix), uAtSunDir), 0.0);
      reflectedLight.directDiffuse += material.diffuseColor * directionalLights[0].color * (atVis * ${f1(fx.transl)} * RECIPROCAL_PI * (0.45 * natThru + 0.75 * natBack)); }
    #endif`);
  sh.fragmentShader = fs;
}

function pick(list, r) { let t = 0; for (const [, w] of list) t += w; let x = r * t; for (const [n, w] of list) { x -= w; if (x <= 0) return n; } return list[0][0]; }

export class Scatter {
  constructor(level, Q) {
    this.level = level; this.Q = Q;
    const tr = level.track;
    this.nChunks = Math.ceil(tr.length / CHUNK);
    this.keys = new Map();          // key → { lods:[{geometry}], material, chunks:[{mat,col,n}], cast, range, mesh0, mesh1 }
    this.group = new THREE.Group();
    this.treeGrid = new Map(); this.cell = 32;
    this.lastChunk = -999;
    level.root.add(this.group);
  }

  // registers an instancing key. geo: {lods:[{geometry}], material}
  key(id, src, { range, lodDist = 380, cast = true, back = 240, fx = null, dist = null, maxInst = 0 } = {}) {
    let k = this.keys.get(id);
    if (!k) {
      const mat = src.material;
      if (!mat.userData.atmosChained) {
        const isFlora = (mat.name || '').startsWith('flora:');
        if (fx && fx.fade) mat.userData.natFade = new THREE.Vector4(...fx.fade);
        // [atmo] a tree's leaf material (translucent, not a card impostor, crown wider than 1.5 m) gets crown shading
        if (fx && fx.transl && !fx.nmap && src.lods && src.lods[0] && src.lods[0].geometry) { const cr = crownOf(src.lods[0].geometry); if (cr) mat.userData.natCrown = cr; }
        chainCompile(mat, (sh) => { atmosInject(sh); if (isFlora) sh.fragmentShader = sh.fragmentShader.replace('float atVis = atSunVis(vAtW);', 'float atVis = atSunVis(vAtW); floraShade *= atVis;'); if (fx) natInject(sh, fx, mat); if (fx && fx.trample) trampleInject(sh); }, (isFlora ? 'atmosF' : 'atmos') + (fx ? '|nat2' + JSON.stringify([fx.wind || 0, fx.transl || 0, fx.snow || 0, !!fx.fade, fx.solid ?? 0.32, !!fx.shrink, !!fx.pop, !!fx.nmap, !!mat.userData.natCrown, !!fx.thin, !!fx.trample]) : ''));
        mat.userData.atmosChained = true;
      }
      // [perf] a heavy single-LOD piece placed by chunk (the roadside boulder scans: 6k triangles each on Volcano Island) gets a
      // clustered far copy at ~12 %: full detail only from 60 m behind to 150 m ahead of the car
      let lods = src.lods, autoLod = false;
      if (!dist && lods && lods.length === 1 && lods[0].geometry && triCount(lods[0].geometry) > 2500) { lods = [lods[0], { geometry: clusterLod(lods[0].geometry, Math.max(300, triCount(lods[0].geometry) * 0.12)) }]; lodDist = Math.min(lodDist, this.level.q && this.level.q.lodK ? 70 : 150); autoLod = true; }
      // [perf2] a distance-picked rock scan (Mount Koora's 7k-triangle boulders) is full detail within 80 m, a clustered ~22 % copy beyond
      const rockFar = dist && lods && lods.length === 1 && lods[0].geometry && triCount(lods[0].geometry) > 2000 && /rock|boulder|stone/i.test(mat.name || '') && !(mat.alphaTest > 0) ? Math.min(dist[1], 80) : 0;
      if (rockFar) lods = [lods[0], { geometry: clusterLod(lods[0].geometry, triCount(lods[0].geometry) * 0.22) }];
      // [kperf] scatter.probeLod (a map's opt-in: NATURE[id].probeLod): a heavy distance-picked piece (Karst's banyans, 17k
      // triangles a crown) is seen by the car's reflection probe as a clustered copy at ~12 %, as the chunked ones above are
      const probeGeo = dist && this.probeLod !== false && lods && (lods.length === 1 || rockFar) && lods[0].geometry && triCount(lods[0].geometry) > 2500 ? clusterLod(lods[0].geometry, Math.max(300, triCount(lods[0].geometry) * 0.12)) : null;
      k = { id, lods, material: mat, chunks: Array.from({ length: this.nChunks }, () => ({ list: [], n: 0 })), cast, range, lodDist, back, dist, maxInst, autoLod, probeGeo, rockFar };
      this.keys.set(id, k);
    }
    return k;
  }
  add(k, chunk, x, y, z, yaw, scale, color, normal = null, align = 0, sy = 1, rot = null) {
    _q.setFromAxisAngle(UP, yaw);
    if (rot) _q.multiply(rot);                                       // [nat] extra local rotation (fallen logs, leaning trunks)
    if (normal && align > 0) { _q2.setFromUnitVectors(UP, _n.copy(UP).lerp(normal, align).normalize()); _q.premultiply(_q2); }
    _m.compose(_p.set(x, y, z), _q, _s.set(scale, scale * sy, scale));
    const L = k.chunks[chunk].list;
    for (let i = 0; i < 16; i++) L.push(_m.elements[i]);
    L.push(color.r, color.g, color.b);
    k.chunks[chunk].n++;
  }

  // ---- vegetation
  buildFlora(F) {
    const { track: tr, terrain } = this.level, Q = this.Q;
    const dens = (F.density ?? 1) * Q.scatter;
    const rng = new RNG(977);
    const tints = (F.tints || [0xffffff]).map((c) => new THREE.Color(c));
    const species = new Map();
    const sp = (name) => {
      if (!species.has(name)) {
        const nv = FLORA_VARIANTS[name] || 1, vs = [];
        for (let v = 0; v < Math.min(nv, 3); v++) vs.push(floraSpecies(name, { seed: 11 + v * 7, variant: v }));
        species.set(name, vs);
      }
      return species.get(name);
    };
    const tintFor = (r1, r2, amount = 1) => {
      const a = tints[Math.floor(r1 * tints.length) % tints.length];
      const v = 0.82 + r2 * 0.36;
      return _c.setRGB(1, 1, 1).lerp(a, amount).multiplyScalar(v);
    };
    const place = (name, chunk, x, z, r, { range, cast = true, smin = 0.75, smax = 1.35, tint = 1, lodDist = 380, collide = false, sink = 0.25 }) => {
      const vs = sp(name), vi = Math.floor(r.next() * vs.length), S = vs[vi];
      const y = terrain.height(x, z);
      terrain.normal(x, z, _n, 6);
      const slope = Math.max(1 - _n.y, 1 - terrain.normal(x, z, _nF, 1.5).y);   // [karstv3] and the local slope (a 6 m normal averaged a cut bank's face with the verge: grass stood out from the face, half in the air)
      if (S.slope && (slope < S.slope[0] || slope > S.slope[1])) return false;
      const k = this.key(name + ':' + vi, S, { range, cast, lodDist });
      const sc = smin + (smax - smin) * r.next();
      const col = S.tintable ? tintFor(r.next(), r.next(), 1) : _c.setScalar(0.86 + r.next() * 0.26);
      this.add(k, chunk, x, y - sink * sc, z, r.next() * Math.PI * 2, sc, col, _n.clone(), S.align ?? 0, 0.9 + r.next() * 0.25);
      if (collide && S.collide && S.collide !== 'none') {
        const ck = Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell);
        let arr = this.treeGrid.get(ck); if (!arr) this.treeGrid.set(ck, arr = []);
        arr.push({ x, z, y, h: S.height * sc, r: S.radius * sc, tr: (S.trunkRadius || 0.4) * sc, solid: S.collide === 'solid' });
      }
      return true;
    };
    const treeRange = Q.treeDist, underRange = Math.min(560, Q.treeDist * 0.4), grassRange = Math.min(400, Q.treeDist * 0.28);
    for (let c = 0; c < this.nChunks; c++) {
      const r = new RNG(c * 7919 + 13);
      const s0 = c * CHUNK, sm = s0 + CHUNK / 2;
      const w = tr.val('w', sm), run = tr.val('run', sm), rv = tr.val('river', sm), rT = tr.val('riverT', sm);
      const T = Math.min(w + run * 1.2, 640);
      const fwdCol = (spacing, T2, fn) => {
        for (let ds = spacing * 0.5; ds < CHUNK; ds += spacing) for (let t = -T2; t <= T2; t += spacing) {
          const s = s0 + ds + (r.next() - 0.5) * spacing, tt = t + (r.next() - 0.5) * spacing;
          const h = tr.heading(s), x = tr.x(s) - Math.cos(h) * tt, z = tr.z(s) + Math.sin(h) * tt;
          fn(x, z, tt);
        }
      };
      // trees
      if (F.trees && F.trees.length) fwdCol(12.5, T, (x, z, t) => {
        const f = terrain.mask(x, z, 1);
        const lone = terrain.mask(x, z, 0) < 0.04 ? 0.035 : 0.012;
        if (r.next() > Math.max(f * 0.92, lone) * dens) return;
        const list = F.snowTrees && terrain.height(x, z) > F.snowAbove + (r.next() - 0.5) * 120 ? F.snowTrees : F.trees;
        place(pick(list, r.next()), c, x, z, r, { range: treeRange, tint: F.tintAmt ?? 1, collide: Math.abs(t) < w + 70, smin: 0.8, smax: 1.45 });
      });
      // understory
      if (F.under && F.under.length) fwdCol(8, Math.min(w + 90, T), (x, z) => {
        const f = terrain.mask(x, z, 1), wet = terrain.mask(x, z, 2);
        if (wet > 0.75 || r.next() > (0.16 + f * 0.5) * dens) return;
        place(pick(F.under, r.next()), c, x, z, r, { range: underRange, cast: false, tint: F.underTint ?? 0.6, lodDist: 260, smin: 0.7, smax: 1.3, sink: 0.1 });
      });
      // grass tufts on the valley floor
      if (F.grass) fwdCol(5.2, Math.min(w + 25, 190), (x, z) => {
        const wet = terrain.mask(x, z, 2);
        if (wet > 0.85 || r.next() > 0.62 * Math.min(1.3, dens)) return;
        place(F.grass, c, x, z, r, { range: grassRange, cast: false, tint: F.grassTint ?? 0.5, lodDist: 1e9, smin: F.grassScale ? F.grassScale[0] : 1.5, smax: F.grassScale ? F.grassScale[1] : 3.2, sink: 0.05 });
      });
      // reeds / shore plants along the river
      if (F.shore && rv > 0.5) for (let ds = 2; ds < CHUNK; ds += 4) for (const side of [-1, 1]) {
        if (r.next() > (F.shoreRate ?? 0.55) * dens) continue;
        const s = s0 + ds, tt = tr.val('riverT', s) + side * tr.val('river', s) * (0.92 + r.next() * 0.3) + (r.next() - 0.5) * 3;
        const h = tr.heading(s), x = tr.x(s) - Math.cos(h) * tt, z = tr.z(s) + Math.sin(h) * tt;
        place(F.shore, c, x, z, r, { range: underRange, cast: false, tint: 0.3, lodDist: 1e9, smin: 0.9, smax: 1.6, sink: 0.1 });
      }
    }
  }

  // ---- generic instanced pieces (boulders, outcrops): src = { lods:[{geometry}], material }
  addRock(id, src, chunkOfS, x, y, z, yaw, scale, color, normal, align, opts = {}) {
    const k = this.key(id, src, { range: opts.range || this.Q.treeDist, cast: opts.cast ?? true, lodDist: opts.lodDist || 1e9, back: opts.back ?? 240, fx: opts.fx || null, dist: opts.dist || null, maxInst: opts.maxInst || 0 });
    this.add(k, clamp(Math.floor(chunkOfS / CHUNK), 0, this.nChunks - 1), x, y, z, yaw, scale, color, normal, align, opts.sy || 1, opts.rot || null);
  }

  // [gp] drops instances standing in a keep-out area (the sight lines to a billboard): every key whose id matches `re`,
  // before finalize. out(x, z) -> true for a position to remove. Returns how many went.
  cull(re, out) {
    let n = 0;
    for (const k of this.keys.values()) {
      if (!re.test(k.id)) continue;
      for (const ch of k.chunks) {
        const L = ch.list; if (!L || !ch.n) continue;
        const keep = [];
        for (let i = 0; i < L.length; i += 19) { if (out(L[i + 12], L[i + 14])) { n++; continue; } for (let j = 0; j < 19; j++) keep.push(L[i + j]); }
        ch.list = keep; ch.n = keep.length / 19;
      }
    }
    for (const [key, arr] of this.treeGrid) this.treeGrid.set(key, arr.filter((t) => !out(t.x, t.z)));
    return n;
  }

  finalize() {
    for (const k of this.keys.values()) {
      for (const ch of k.chunks) { ch.data = new Float32Array(ch.list); ch.list = null; }
      const span = Math.min(this.nChunks, Math.ceil((k.range + (k.back ?? 240) + 20) / CHUNK) + 1);
      if (k.dist) this.hasDist = true;
      let cap = 0;
      for (let c = 0; c < this.nChunks; c++) { let sum = 0; for (let j = c; j < Math.min(this.nChunks, c + span); j++) sum += k.chunks[j].n; if (sum > cap) cap = sum; }
      if (this.level.track.loop) { let all = 0; for (const ch of k.chunks) all += ch.n; cap = Math.min(all, cap * 2); }   // the wrapped window adds the other side of the join
      if (cap === 0) continue;
      if (k.dist && k.maxInst) cap = Math.min(cap, k.maxInst);      // dist-keys only ever show what is inside their disc
      const mk = (geo, cast) => {
        const m = new THREE.InstancedMesh(geo, k.material, cap);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        m.count = 0; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true;
        this.group.add(m); return m;
      };
      const two = k.lods.length > 1 && (k.lodDist < 1e8 || k.rockFar);
      k.mesh0 = mk(k.lods[0].geometry, k.cast);
      k.mesh1 = two ? mk(k.lods[k.lods.length - 1].geometry, !!(k.autoLod || k.rockFar) && k.cast) : null;   // [perf] the clustered far rocks still cast (cheap)
      if (two && k.autoLod) { k.meshP = mk(k.lods[1].geometry, false); k.meshP.userData.probeOnly = true; k.mesh0.userData.noProbe = true; }
      if (k.probeGeo && !k.meshP) { k.meshP = mk(k.probeGeo, false); k.meshP.userData.probeOnly = true; k.mesh0.userData.noProbe = true; }   // [kperf]   // [perf] the car probe sees the near ones as the far copy (reflect.js)
    }
    this.level.updaters.push((dt, t, cam) => { floraUniforms.uTime.value = t; NAT.uNatTime.value = t; this.update(this.level.focusS || 0, false, cam); });
    this.level.trees = this;
    this.update(this.level.track.s0, true);
  }

  // [perf] view wedge: the distance-picked keys (nature trees, bushes, impostors) only take instances within 45 m of the camera,
  // inside the view +-75 deg (the view is ~+-46), or whose shadow (70 m away from the sun) reaches into it. Trees behind the
  // camera were drawn in full in every pass: on Volcano Island half of the 2.2 M tree triangles per pass. Re-picked when the
  // camera has turned 20 deg (at most every 0.12 s unless it turned 45: a camera cut).
  update(s, force, cam) {
    const c = Math.floor(s / CHUNK), chunkChanged = c !== this.lastChunk || !!force;
    let moved = force || Math.abs(s - (this.lastS ?? -1e9)) > 8;
    const W = this.wedge || (this.wedge = { on: false, x: 0, z: 0, fx: 0, fz: 1, yaw: 1e9, t: 0, sx: 0, sz: 0 }), now = performance.now();
    if (cam && this.hasDist && this.viewCull !== false) {
      cam.getWorldDirection(_p); const yaw = Math.atan2(_p.x, _p.z); let dy = Math.abs(yaw - W.yaw); if (dy > Math.PI) dy = 2 * Math.PI - dy;
      const turned = dy > 0.35 && (now - W.t > 120 || dy > 0.8), shifted = (cam.position.x - W.x) ** 2 + (cam.position.z - W.z) ** 2 > 64;
      if (turned || shifted || moved || !W.on) {
        const l = Math.hypot(_p.x, _p.z) || 1; W.on = true; W.x = cam.position.x; W.z = cam.position.z; W.fx = _p.x / l; W.fz = _p.z / l; W.yaw = yaw; W.t = now; moved = true;
        const sd = this.level.env && this.level.env.sunDir, sl = sd ? Math.hypot(sd.x, sd.z) : 0; W.sx = sl > 1e-3 ? -sd.x / sl * 70 : 0; W.sz = sl > 1e-3 ? -sd.z / sl * 70 : 0;
      }
    } else W.on = false;
    if (!chunkChanged && !(moved && this.hasDist)) return;
    this.lastChunk = c; if (moved) this.lastS = s;
    const tr = this.level.track, fx = tr.x(s), fz = tr.z(s), cosW = 0.26, near2 = 45 * 45;
    for (const k of this.keys.values()) {
      if (!k.mesh0) continue;
      if (!k.dist && !chunkChanged) continue;
      const c0 = Math.max(0, Math.floor((s - (k.back ?? 240)) / CHUNK)), c1 = Math.min(this.nChunks - 1, Math.floor((s + k.range) / CHUNK));
      const rf2 = k.rockFar ? k.rockFar * k.rockFar : 0;
      const nearC = k.mesh1 && !rf2 ? Math.floor((s + k.lodDist) / CHUNK) : 1e9, nearB = k.autoLod ? Math.floor((s - 60) / CHUNK) : -1e9;
      const d0 = k.dist ? k.dist[0] * k.dist[0] : 0, d1 = k.dist ? k.dist[1] * k.dist[1] : 0, cap = k.mesh0.instanceMatrix.count;
      let n0 = 0, n1 = 0;
      const put = (mesh, at, ch, r0 = d0, r1 = d1) => {
        const M = mesh.instanceMatrix.array, C = mesh.instanceColor.array, D = ch.data;
        let w = at;
        for (let i = 0; i < ch.n; i++) {
          const o = i * 19;
          if (w >= cap) break;
          if (k.dist) {
            const dx = D[o + 12] - fx, dz = D[o + 14] - fz, dd = dx * dx + dz * dz; if (dd < r0 || dd > r1) continue;
            if (W.on) { const vx = D[o + 12] - W.x, vz = D[o + 14] - W.z, v2 = vx * vx + vz * vz;
              if (v2 > near2 && vx * W.fx + vz * W.fz < cosW * Math.sqrt(v2)) { const tx = vx + W.sx, tz = vz + W.sz; if (tx * W.fx + tz * W.fz < cosW * Math.hypot(tx, tz)) continue; } }
          }
          for (let j = 0; j < 16; j++) M[w * 16 + j] = D[o + j];
          C[w * 3] = D[o + 16]; C[w * 3 + 1] = D[o + 17]; C[w * 3 + 2] = D[o + 18]; w++;
        }
        return w - at;
      };
      // [polishN] nearest chunks first (the one the car is in, then ahead and behind alternately, ahead first): when a key hits
      // its instance cap, what drops out is the farthest planting, not the chunks ahead in track order (plants that then popped
      // in as the car got there)
      const cc = Math.min(c1, Math.max(c0, c));
      for (let r2 = 0; r2 <= c1 - c0; r2++) for (const j of r2 ? [cc + r2, cc - r2] : [cc]) {
        if (j < c0 || j > c1) continue;
        const ch = k.chunks[j]; if (!ch.n) continue;
        if (rf2) { n0 += put(k.mesh0, n0, ch, d0, rf2); n1 += put(k.mesh1, n1, ch, rf2, d1); }
        else if (j <= nearC && j >= nearB) n0 += put(k.mesh0, n0, ch); else n1 += put(k.mesh1, n1, ch);
      }
      if (tr.loop && (!k.mesh1 || rf2)) for (const s2 of [s - tr.lapLength, s + tr.lapLength]) {   // [nat] closed lap: what lies just across the join is close by eye, a lap away by index
        const a0 = Math.max(0, Math.floor((s2 - (k.back ?? 240)) / CHUNK)), a1 = Math.min(this.nChunks - 1, Math.floor((s2 + k.range) / CHUNK));
        for (let j = a0; j <= a1; j++) { if (j >= c0 && j <= c1) continue; const ch = k.chunks[j]; if (ch.n && rf2) { n0 += put(k.mesh0, n0, ch, d0, rf2); n1 += put(k.mesh1, n1, ch, rf2, d1); } else if (ch.n) n0 += put(k.mesh0, n0, ch); }
      }
      k.mesh0.count = n0; k.mesh0.instanceMatrix.needsUpdate = true; k.mesh0.instanceColor.needsUpdate = true;
      if (k.meshP) { const P = k.meshP; P.instanceMatrix.array.set(k.mesh0.instanceMatrix.array.subarray(0, n0 * 16)); P.instanceColor.array.set(k.mesh0.instanceColor.array.subarray(0, n0 * 3)); P.count = n0; P.instanceMatrix.needsUpdate = true; P.instanceColor.needsUpdate = true; }
      if (k.mesh1) { k.mesh1.count = n1; k.mesh1.instanceMatrix.needsUpdate = true; k.mesh1.instanceColor.needsUpdate = true; }
    }
  }

  // [nat] what is in the streaming window right now: { instances, tris, draws, top: [[id, instances, tris] ...] }
  stats() {
    let inst = 0, tris = 0, draws = 0; const rows = [];
    for (const k of this.keys.values()) for (const m of [k.mesh0, k.mesh1]) {
      if (!m || !m.count) continue;
      const g = m.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * m.count;
      inst += m.count; tris += t; draws++; rows.push([k.id, m.count, Math.round(t)]);
    }
    rows.sort((a, b) => b[2] - a[2]);
    return { instances: inst, tris: Math.round(tris), draws, top: rows.slice(0, 12) };
  }

  // tree collision: returns null | { solid, nx, nz }
  hit(p, pad) {
    const cx = Math.floor(p.x / this.cell), cz = Math.floor(p.z / this.cell);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const arr = this.treeGrid.get((cx + i) + ',' + (cz + j)); if (!arr) continue;
      for (const t of arr) {
        const dy = p.y - t.y; if (dy < 0 || dy > t.h + 1) continue;
        const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz);
        if (t.solid && d < t.tr + pad * 0.5 && dy < t.h * 0.9) return { solid: true, nx: dx / (d || 1), nz: dz / (d || 1) };
        if (dy > t.h * 0.28 && d < t.r * 0.8 + pad * 0.25) return { solid: false, nx: dx / (d || 1), nz: dz / (d || 1) };
      }
    }
    return null;
  }
}
