import * as THREE from 'three';
import { getTexture } from './texgen.js';

// Triplanar, normal-mapped materials driven by GPU-generated textures.
// Vertex colours (authored per zone) tint the surface; the textures add albedo + normal detail.
//   kind 'terrain' : steep → rock, flat → ground (or snow/sand variant)
//   kind 'stone'   : masonry blocks on everything (ruins, arches, viaducts, spires)
//   kind 'metal'   : panelled metal (station, ships, hardware)
//   kind 'rock'    : rock everywhere (islands, boulders, cliffs)

export const MAT_QUALITY = { normals: true, samples: 'full' };

const chunks = {
  vertPars: /* glsl */`
    varying vec3 vTPos; varying vec3 vTNrm;
  `,
  vertMain: /* glsl */`
    vec4 tWorld = modelMatrix * vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      tWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      vTNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
    #else
      vTNrm = normalize(mat3(modelMatrix) * objectNormal);
    #endif
    vTPos = tWorld.xyz;
  `,
  fragPars: /* glsl */`
    varying vec3 vTPos; varying vec3 vTNrm;
    uniform sampler2D tA0; uniform sampler2D tN0; uniform sampler2D tA1; uniform sampler2D tN1;
    uniform float uScale0, uScale1, uSlopeLo, uSlopeHi, uNStr, uMacro, uDetailAmt;
    vec3 triW(vec3 n){ vec3 b = pow(abs(n), vec3(6.0)); return b / (b.x+b.y+b.z+1e-5); }
    vec4 triA(sampler2D t, vec3 p, vec3 w){
      return texture2D(t, p.zy)*w.x + texture2D(t, p.xz)*w.y + texture2D(t, p.xy)*w.z;
    }
    vec3 triN(sampler2D t, vec3 p, vec3 n, vec3 w, float str){
      vec3 tx = texture2D(t, p.zy).xyz*2.0-1.0; vec3 ty = texture2D(t, p.xz).xyz*2.0-1.0; vec3 tz = texture2D(t, p.xy).xyz*2.0-1.0;
      tx.xy *= str; ty.xy *= str; tz.xy *= str;
      tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x);
      ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y);
      tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
      return normalize(tx.zyx*w.x + ty.xzy*w.y + tz.xyz*w.z);
    }
  `,
  fragColor: /* glsl */`
    vec3 tN = normalize(vTNrm);
    vec3 tW = triW(tN);
    float tSlope = 1.0 - clamp(tN.y, 0.0, 1.0);
    float tMix = smoothstep(uSlopeLo, uSlopeHi, tSlope);
    vec3 p0 = vTPos * uScale0, p1 = vTPos * uScale1;
    vec4 a0 = triA(tA0, p0, tW);
    vec4 a1 = triA(tA1, p1, tW);
    // macro variation breaks visible tiling
    float macro = texture2D(tA0, vTPos.xz * uScale0 * 0.071).r * 0.6 + texture2D(tA1, vTPos.zx * uScale1 * 0.043).r * 0.4;
    vec3 detail = mix(a1.rgb, a0.rgb, tMix);
    detail *= mix(1.0, 0.7 + macro * 0.6, uMacro);
    diffuseColor.rgb *= mix(vec3(1.0), detail * 1.35, uDetailAmt);
    float tCavity = mix(a1.a, a0.a, tMix);
  `,
  fragNormal: /* glsl */`
    #ifdef TRI_NORMALS
    {
      vec3 wn0 = triN(tN0, p0, tN, tW, uNStr);
      vec3 wn1 = triN(tN1, p1, tN, tW, uNStr * 0.8);
      vec3 wn = normalize(mix(wn1, wn0, tMix));
      normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
    }
    #endif
  `,
  fragRough: /* glsl */`
    roughnessFactor = clamp(roughnessFactor * (0.85 + (1.0 - tCavity) * 0.3), 0.04, 1.0);
  `,
};

const KINDS = {
  terrain: { t0: 'rock', t1: 'ground', s0: 0.012, s1: 0.06, lo: 0.28, hi: 0.5, nstr: 1.0 },
  snowfield: { t0: 'rock', t1: 'snow', s0: 0.012, s1: 0.03, lo: 0.32, hi: 0.55, nstr: 1.0 },
  desert: { t0: 'rock', t1: 'sand', s0: 0.01, s1: 0.035, lo: 0.25, hi: 0.45, nstr: 1.1 },
  rock: { t0: 'rock', t1: 'rock', s0: 0.02, s1: 0.06, lo: 0.3, hi: 0.6, nstr: 1.1 },
  stone: { t0: 'masonry', t1: 'rock', s0: 0.028, s1: 0.03, lo: 0.0, hi: 0.0001, nstr: 0.9 },
  metal: { t0: 'metal', t1: 'metal', s0: 0.05, s1: 0.05, lo: 0.0, hi: 1.0, nstr: 0.6 },
  concrete: { t0: 'ground', t1: 'ground', s0: 0.08, s1: 0.08, lo: 0.0, hi: 1.0, nstr: 0.5 },
};

// Adds triplanar detail to any MeshStandardMaterial (chains an existing onBeforeCompile).
export function applyTriplanar(m, kind = 'terrain', overrides = {}) {
  const K = { ...(KINDS[kind] || KINDS.terrain), ...overrides };
  const T0 = getTexture(K.t0), T1 = getTexture(K.t1);
  const normals = MAT_QUALITY.normals && !m.flatShading;
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    Object.assign(sh.uniforms, {
      tA0: { value: T0.map }, tN0: { value: T0.normal }, tA1: { value: T1.map }, tN1: { value: T1.normal },
      uScale0: { value: K.s0 }, uScale1: { value: K.s1 }, uSlopeLo: { value: K.lo }, uSlopeHi: { value: K.hi },
      uNStr: { value: K.nstr }, uMacro: { value: K.macro ?? 1 }, uDetailAmt: { value: K.detail ?? 1 },
    });
    if (normals) sh.defines = { ...(sh.defines || {}), TRI_NORMALS: '' };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + chunks.vertPars)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n' + chunks.vertMain);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + chunks.fragPars)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + chunks.fragColor)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + chunks.fragNormal)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + chunks.fragRough);
  };
  const key = 'tri-' + kind + (normals ? 'n' : '') + JSON.stringify(overrides);
  m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + key;
  m.userData.triplanar = kind;
  m.needsUpdate = true;
  return m;
}

export function triplanarMaterial(kind = 'terrain', opts = {}, overrides = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, ...opts });
  return applyTriplanar(m, kind, overrides);
}
