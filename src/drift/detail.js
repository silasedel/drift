// [texres2] Detail for surfaces whose own texture is spread too thin where the car passes close (dev/preload_trace.mjs
// --texaudit: texels per meter of every textured mesh within 40 m of the road). Their maps are unique-UV atlases or one
// canvas over a whole dam face, so they cannot simply tile: a tiling scan of the right material (one of the texture sets)
// is sampled in world space (three planes blended by the surface normal) and modulates the albedo around its own mean, so
// the surface keeps its color and large-scale look and gains fine grain at 340-512 px/m. One extra texture sampler; a
// material that would pass the GPU's texture-unit limit with it is left as it is (dress_kit.js samplerEstimate).
//   applyMapDetail(level, mapId, assets)   game.loadMap, before reflect.setLevel (so the lamp-pool patch counts the sampler)
import * as THREE from 'three';
import { chainCompile } from '../run/atmos.js';
import { samplerEstimate } from './dress_kit.js';

// per map: material name -> texture set, its tile (m) and how strongly it modulates the albedo
// (texels per meter at the road as measured, before -> the detail scan's: tile 2.5 m of a 2048 px scan = 820 px/m, 1024 px = 410)
export const DETAIL_RULES = {
  city: [{ mat: /^Material\.001$/, set: 'concrete', tile: 3, k: 0.3 }],                       // the downtown blocks bld_b18 / b23 / v3_citadel: 12 px/m
  sakura: [{ mat: /^gapB:dam-(up)?face$/, set: 'concrete', tile: 2.5, k: 0.3 },                 // the dam's faces: one canvas over the whole face, 23-26 px/m
    { mat: /^res2:bed$/, set: 'dirt', tile: 1.5, k: 0.3 }],                                     // the reservoir bed: 26 px/m
  lot: [{ mat: /^Sidewalk Ncl1 2$/, set: 'concrete', tile: 2.5, k: 0.3 },                        // the hangars' concrete aprons (hangar_barrel, warehouse_quonset): 35 px/m
    { mat: /^Main Ncl1 2$/, set: 'rust', tile: 2, k: 0.22 }],                                     // and their corrugated shells: 29 px/m
  island: [{ mat: /^material0$/, set: 'basalt', tile: 4, k: 0.35 }],                              // the lava flows (lavaflow, lavaflow_lod): 46 px/m
};

const means = new Map();
function meanLin(tex) {   // the texture's mean luminance, linear (what the shader divides by, so the modulation averages to 1)
  const img = tex && tex.image; if (!img || typeof document === 'undefined') return 0.25;
  if (means.has(img)) return means.get(img);
  let m = 0.25;
  try { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data, lin = (v) => Math.pow(v / 255, 2.2); let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
    m = Math.max(0.02, s / (d.length / 4)); } catch (e) { /* the default */ }
  means.set(img, m); return m;
}

function patch(mat, tex, rule) {
  if (mat.userData._dt) return false; mat.userData._dt = true;
  const U = mat.userData._dtU = { tDtA: { value: tex }, uDt: { value: new THREE.Vector3(1 / rule.tile, meanLin(tex), rule.k) } };   // (_dtU: dev/detail_shots.mjs turns it off for the before shot)
  chainCompile(mat, function (sh, r) {
    const max = (r && r.capabilities && r.capabilities.maxTextures) || 16;
    if (samplerEstimate(sh) + 1 > max) return;                              // no room for one more texture: as it was
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDtW, vDtN;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
      { vec4 dw = vec4(transformed, 1.0); vec3 dn = objectNormal;
      #ifdef USE_INSTANCING
        dw = instanceMatrix * dw; dn = mat3(instanceMatrix) * dn;
      #endif
        vDtW = (modelMatrix * dw).xyz; vDtN = normalize(mat3(modelMatrix) * dn); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDtW, vDtN; uniform sampler2D tDtA; uniform vec3 uDt;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 bw = pow(abs(vDtN), vec3(4.0)); bw /= bw.x + bw.y + bw.z + 1e-4; vec3 q = vDtW * uDt.x; const vec3 Y = vec3(0.2126, 0.7152, 0.0722);
        float l = dot(texture2D(tDtA, q.zy).rgb, Y) * bw.x + dot(texture2D(tDtA, q.xz).rgb, Y) * bw.y + dot(texture2D(tDtA, q.xy).rgb, Y) * bw.z;
        diffuseColor.rgb *= mix(1.0, clamp(l / uDt.y, 0.5, 1.5), uDt.z); }`);
  }, 'detail');
  return true;
}

/** fit the detail rules of `mapId` to the level's meshes; returns the number of materials patched */
export async function applyMapDetail(level, mapId, A) {
  const rules = DETAIL_RULES[mapId]; if (!rules || !rules.length || !level || !level.root || !A || !A.loadTexSet) return 0;
  const sets = new Map(); let n = 0;
  for (const rule of rules) if (!sets.has(rule.set)) { try { const s = await A.loadTexSet(rule.set); sets.set(rule.set, s && !s.missing ? s.map : null); } catch (e) { sets.set(rule.set, null); } }
  level.root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || !m.isMeshStandardMaterial) continue;
      const rule = rules.find((r) => r.mat.test(m.name || '') && (!r.obj || r.obj.test(o.name || ''))); if (!rule) continue;
      const tex = sets.get(rule.set); if (tex && patch(m, tex, rule)) n++;
    }
  });
  return n;
}
