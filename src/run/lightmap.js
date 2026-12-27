// [gi] Baked global illumination (Blender Cycles, tools/bake/bake_map.sh <mapId>).
// Per map, public/drift/bake/<map>/ holds:
//   terrain_sky / terrain_bounce : world-XZ maps over the ground round the road. sky = how much of the game's own sky /
//                                  hemisphere light reaches the ground (sky seen, plus sky light bounced in), normalised so
//                                  open ground of the same slope reads 1; bounce = sunlight bounced off the scene (per unit sun)
//   road_gi                      : the same on the tarmac (sky on top, bounce below), in the road's own (s, t) frame unrolled into an
//                                  atlas strip, so the road in a tunnel, under a bridge or under itself (karst coils) has its own values
//   terrain_h / terrain_psky     : ground height and the sky without the instanced props, for the props (rails, posts, rocks)
//   statics.webp                 : per-vertex (bounce rgb, sky) of the static meshes near the road (attribute aGI)
//   probes.bin                   : L2 irradiance SH (sky ratio, bounce) along the road, for dynamic objects (level.probeAt)
// Applied as indirect diffuse x sky ratio + albedo x bounce x sun. Texture units are tight (the terrain and some rock
// materials already use all 16), so the bake adds at most one sampler anywhere: the ground's sky goes into the terrain's own
// AO channel (terrain nRT.b, one pass at load; the terrain's bounce is left out), the road reads one atlas in its vertex
// shader, statics carry a per-vertex attribute and the instanced props a per-instance one (computed here on the CPU).
// The real-time sun, its shadows and every other light are untouched. Off with ?nogi; no bake for a map = nothing changes.
import * as THREE from 'three';
import { chainCompile } from './atmos.js';
import { LEVEL_QUALITY } from './level.js';   // [gi2] the level's tier (statics per tier)

const U = {
  tGIR: { value: null }, uGIR: { value: new THREE.Vector4() }, uGIR2: { value: new THREE.Vector4() }, uGIR3: { value: new THREE.Vector4() },
  uGISun: { value: new THREE.Color(0, 0, 0) }, uGIK: { value: 1 }, uGIRm: { value: new THREE.Vector2(0.22, 0.55) },   // uGIK: undoes the scene-wide ambient dimming round the car (low tier, see carAmbient)
};
export const GI_UNIFORMS = U;
const uGIV = { value: new THREE.Vector4(0, 1, 0, 0) };   // static meshes and props: bounce max (statics), on

// ---- what the bake sees: shared by the exporter (dev/gi_export.js) and the per-vertex lookup below, so both walk
//      the same meshes in the same order
const GI_SKIP = /grass|grasscard|flora|scatter|backdrop|sky|cloud|water|sea|glow|halo|beam|smoke|dust|decal|blend|patch|shadowcard|mark|skid|puddle|rain|snow_fx|lamp_?head|lens|probe/i;
export function giMaterialOk(m) {
  if (!m || m.visible === false) return false;
  if (!(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial)) return false;
  if (m.transparent && !(m.alphaTest > 0) && (m.opacity < 0.9 || m.depthWrite === false)) return false;
  if (m.transmission > 0.2 || m.colorWrite === false) return false;
  return true;
}
export function giSkip(o) {
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  if (!giMaterialOk(m)) return true;
  return GI_SKIP.test((o.name || '') + ' ' + (o.parent ? o.parent.name || '' : '') + ' ' + (m.name || ''));
}
function shown(o) { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; }
/** The map's static (not instanced) meshes in the bake, in a fixed order: everything lit and opaque under level.root except the
 *  ground, the road surface and what giSkip leaves out. */
export function giStaticMeshes(level) {
  const out = [], T = level.terrain && level.terrain.mesh;
  level.root.updateMatrixWorld(true);
  level.root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o === T || /:outer$/.test(o.name || '')) return;
    const G = o.geometry; if (!G || !G.attributes.position || G.attributes.position.isInterleavedBufferAttribute || G.attributes.aRoad) return;
    if (!shown(o) || giSkip(o)) return;
    out.push(o);
  });
  return out;
}
// world-space centre of a mesh's vertices (the match key with the bake)
export function giCentre(o) {
  const P = o.geometry.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(); const n = P.count, st = Math.max(1, Math.floor(n / 64));
  let k = 0; for (let i = 0; i < n; i += st) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); c.add(v); k++; }
  return c.divideScalar(Math.max(1, k));
}

// uGIRm: what the eye makes of the sky ratio. The game has no exposure adaptation, so the physical ratio (a gallery tunnel
// reads 0.05-0.1 of open sky) would crush to black; giR keeps a floor and lifts the dark end (0 -> 0.22, 0.06 -> 0.39, 0.3 -> 0.62, 0.5 -> 0.75, 1 -> 1).
const GLSL_COMMON = /* glsl */`
#ifndef GI_COMMON
#define GI_COMMON
  uniform vec3 uGISun; uniform float uGIK; uniform vec2 uGIRm; uniform vec4 uGIV;
  float giR(float s) { return mix(uGIRm.x, 1.0, pow(max(s, 0.0), uGIRm.y)); }
#endif
`;
// The maps are read in the VERTEX shaders (the ground's clipmap is ~1 m near the camera, the road has a row every 1-2 m), so the
// lit fragment shaders, already near their 16 texture units, take no sampler; the values arrive interpolated.
// road atlas: uGIR = (ia * ds, 1 / (ds kq), texels per row, usable strip length) | uGIR2 = (w, h, pad, K) | uGIR3 = (strip height, sky max, bounce max, on)
const GLSL_ROAD_V = /* glsl */`
  uniform sampler2D tGIR; uniform vec4 uGIR, uGIR2, uGIR3; varying vec4 vGIs; varying vec3 vGIb;
  void giRoadV(vec3 rd) {
    float a = max((rd.y - uGIR.x) * uGIR.y * uGIR.z, 0.0);
    float st = floor(a / uGIR.w);
    float x = uGIR2.z + (a - st * uGIR.w), tau = clamp(rd.x / max(rd.z, 0.01), -1.0, 1.0);
    float y = st * uGIR3.x + uGIR2.z + uGIR2.w * (tau + 1.0) * 0.5;
    vec2 uv = vec2(x, y) / vec2(uGIR2.x, 2.0 * uGIR2.y);   // the atlas: sky on top, bounce below
    float s = textureLod(tGIR, uv, 0.0).r; s = s * s * uGIR3.y;
    vec3 b = textureLod(tGIR, uv + vec2(0.0, 0.5), 0.0).rgb;
    vGIs = vec4(mix(1.0, s, uGIR3.w), 0.0, 0.0, uGIR3.w); vGIb = b * b * uGIR3.z * uGIR3.w;
  }
`;
const GLSL_FRAG = 'varying vec4 vGIs; varying vec3 vGIb;\n';

function tex(url) {
  return new Promise((res) => new THREE.TextureLoader().load(url, (t) => {
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; res(t);
  }, undefined, () => res(null)));
}

// the ground: the baked sky ratio replaces the terrain's own height-grid AO (nRT.b, which its shader already multiplies the
// indirect light by), as what the eye makes of it (giR); the original is kept for setOn(false). No sampler is added.
const FSQ_VS = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';
function terrainAO(level, ts, T, man) {
  const ter = level.terrain, rt = ter && ter.nRT, gl = ter && ter.gl;
  if (!rt || !gl || !ter.sx || !ter.sz) return null;
  const W = rt.width, H = rt.height;
  const keep = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  keep.texture.colorSpace = THREE.NoColorSpace;
  const key = ter.material && ter.material.customProgramCacheKey ? String(ter.material.customProgramCacheKey()) : '';
  const pbr = key.includes('-pbr');   // the PBR ground reads 0.25 + 0.75 b (terrain.js TERRAIN_PBR_COLOR), the plain one b
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const tri = new THREE.Mesh(new THREE.BufferGeometry()); tri.frustumCulled = false; scene.add(tri);
  tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const run = (dst, fs, uniforms) => {
    const m = new THREE.ShaderMaterial({ vertexShader: FSQ_VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    tri.material = m;
    const prevRT = gl.getRenderTarget(), prevAuto = gl.autoClear, prevXR = gl.xr.enabled; gl.autoClear = false; gl.xr.enabled = false;
    gl.setRenderTarget(dst); gl.render(scene, cam); gl.setRenderTarget(prevRT); gl.autoClear = prevAuto; gl.xr.enabled = prevXR;
    m.dispose();
  };
  run(keep, 'uniform sampler2D tS; void main(){ gl_FragColor = texelFetch(tS, ivec2(gl_FragCoord.xy), 0); }', { tS: { value: rt.texture } });
  const uni = {
    tS: { value: keep.texture }, tG: { value: ts }, uRm: U.uGIRm,
    uMap: { value: new THREE.Vector4(ter.ox, ter.oz, ter.sx / W, ter.sz / H) },
    uG: { value: new THREE.Vector4(T.x0, T.z0, 1 / (T.w * T.texel), 1 / (T.h * T.texel)) },
    uK: { value: new THREE.Vector4(man.skyMax, 8 / Math.max(T.w, T.h), pbr ? 1 : 0, 1) },
  };
  const fs = /* glsl */`uniform sampler2D tS, tG; uniform vec2 uRm; uniform vec4 uMap, uG, uK;
    void main(){ vec4 o = texelFetch(tS, ivec2(gl_FragCoord.xy), 0);
      vec2 wp = uMap.xy + gl_FragCoord.xy * uMap.zw, uv = (wp - uG.xy) * uG.zw;
      vec2 e = min(uv, 1.0 - uv); float w = uK.w * smoothstep(0.0, uK.y, min(e.x, e.y));
      float s = texture2D(tG, uv).r; s = s * s * uK.x;
      float g = mix(uRm.x, 1.0, pow(max(s, 0.0), uRm.y));
      float b = uK.z > 0.5 ? (g - 0.25) / 0.75 : g;
      o.b = mix(o.b, clamp(b, 0.0, 1.0), w);
      gl_FragColor = o; }`;
  const set = (on) => { uni.uK.value.w = on ? 1 : 0; run(rt, fs, uni); };   // rendering into nRT rebuilds its mips
  set(true);
  ts.dispose();
  return { set, dispose() { keep.dispose(); } };
}

function hookRoad(mat) {
  chainCompile(mat, (sh) => {
    if (!sh.vertexShader.includes('vRoad = aRoad;') || sh.fragmentShader.includes('vGIs')) return;
    Object.assign(sh.uniforms, U); sh.uniforms.uGIV = uGIV;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL_ROAD_V)
      .replace('vRoad = aRoad;', 'vRoad = aRoad; giRoadV(aRoad);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_COMMON + GLSL_FRAG)
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
      { float giS = giR(vGIs.x);
        reflectedLight.indirectDiffuse *= giS * uGIK;
        reflectedLight.indirectSpecular *= mix(clamp(giS * giS * 1.2, 0.0, 1.0), 1.0, uPlanarOn * 0.6);
        reflectedLight.indirectDiffuse += material.diffuseColor * vGIb * uGISun; }`);
  }, 'gi-r2');
}

// static meshes: aGI per vertex = (bounce rgb, sky) as sqrt-encoded bytes. A mesh without the attribute reads WebGL's default
// (0, 0, 0, 1): no bounce, sky ratio 1, i.e. unchanged, so a material shared with unbaked meshes is safe.
function hookStatic(mat) {
  if (mat.userData.giV) return; mat.userData.giV = true;
  chainCompile(mat, (sh) => {
    if (sh.vertexShader.includes('aGI;') || !sh.fragmentShader.includes('#include <aomap_fragment>') || sh.fragmentShader.includes('vLit')) return;
    sh.uniforms.uGIV = uGIV; sh.uniforms.uGISun = U.uGISun; sh.uniforms.uGIK = U.uGIK; sh.uniforms.uGIRm = U.uGIRm;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aGI; varying vec4 vGI;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGI = aGI;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGI;' + GLSL_COMMON)
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
      { float gs = mix(1.0, giR(vGI.w * vGI.w), uGIV.y);
        reflectedLight.indirectDiffuse *= gs * uGIK; reflectedLight.indirectSpecular *= mix(1.0, clamp(gs * gs * 1.2, 0.0, 1.0), uGIV.y);
        reflectedLight.indirectDiffuse += material.diffuseColor * vGI.xyz * vGI.xyz * uGIV.x * uGIV.y * uGISun; }`);
  }, 'gi-v1');
}
// instanced props (rails, posts, rocks, lamps): no bake of their own, so each instance takes the ground's values where it
// stands (the sky without the props themselves, and the bounce), only when it stands on the ground (within 2.5-5 m of the
// baked ground height: a rail on a bridge over a shaded valley stays as it was). Worked out here per instance into an
// instanced attribute aGIp = (bounce rgb, sky), so the shader takes no sampler; an instanced mesh without it reads WebGL's
// default (0, 0, 0, 1) = unchanged. Vegetation keeps its own lighting.
const GI_VEG = /impostor|leaf|leaves|needle|foliage|canopy|frond|crown|tree|pine|bamboo|beech|palm|bush|shrub|hedge|fern|flower|vine|ivy|moss/i;
function hookProp(mat) {
  if (mat.userData.giP) return; mat.userData.giP = true;
  chainCompile(mat, (sh) => {
    if (sh.vertexShader.includes('aGIp') || !sh.fragmentShader.includes('#include <aomap_fragment>') || !sh.vertexShader.includes('#include <begin_vertex>')) return;
    sh.uniforms.uGIV = uGIV; sh.uniforms.uGISun = U.uGISun; sh.uniforms.uGIK = U.uGIK; sh.uniforms.uGIRm = U.uGIRm;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#ifdef USE_INSTANCING\nattribute vec4 aGIp;\n#endif\nvarying vec4 vGIp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvGIp = aGIp;\n#else\nvGIp = vec4(0.0, 0.0, 0.0, 1.0);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGIp;' + GLSL_COMMON)
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
      { float gs = mix(1.0, giR(vGIp.w), uGIV.y);
        reflectedLight.indirectDiffuse *= gs * uGIK; reflectedLight.indirectSpecular *= mix(1.0, clamp(gs * gs * 1.2, 0.0, 1.0), uGIV.y);
        reflectedLight.indirectDiffuse += material.diffuseColor * vGIp.xyz * uGIV.y * uGISun; }`);
  }, 'gi-p2');
}
// bilinear read of an 8-bit image (sqrt-encoded unless raw) at uv, channel c
function px(img, u, v, c) {
  const x = Math.max(0, Math.min(img.w - 1.001, u * img.w - 0.5)), y = Math.max(0, Math.min(img.h - 1.001, v * img.h - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, D = img.d, W = img.w;
  const at = (xx, yy) => D[(yy * W + xx) * 4 + c];
  return ((at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy) / 255;
}
function propValues(mesh, G, out) {
  const { T, skyMax, sky, bou, hgt } = G, n = Math.min(mesh.instanceMatrix.count, mesh.count), M = new THREE.Matrix4(), p = new THREE.Vector3();
  const edge = 8 / Math.max(T.w, T.h), sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    mesh.getMatrixAt(i, M); p.set(0, 0, 0).applyMatrix4(M).applyMatrix4(mesh.matrixWorld);
    const u = (p.x - T.x0) / (T.w * T.texel), v = (p.z - T.z0) / (T.h * T.texel);
    let w = sm(0, edge, Math.min(u, 1 - u, v, 1 - v)), s = 1, br = 0, bg = 0, bb = 0;
    if (w > 0) {
      if (hgt) { const g = T.h0 + (T.h1 - T.h0) * px(hgt, u, v, 0); w *= 1 - sm(2.5, 5, Math.abs(p.y - g)); }
      if (w > 0) {
        const q = px(sky, u, v, 0); s = 1 + (q * q * skyMax - 1) * w;
        if (bou) { const k = T.bounceMax * w, r = px(bou, u, v, 0), gg = px(bou, u, v, 1), b2 = px(bou, u, v, 2); br = r * r * k; bg = gg * gg * k; bb = b2 * b2 * k; }
      }
    }
    out[i * 4] = br; out[i * 4 + 1] = bg; out[i * 4 + 2] = bb; out[i * 4 + 3] = s;
  }
}
function applyProps(level, G) {
  let n = 0; const seen = new Set(), geos = new Set(), list = [], pre = (level.def && level.def.id ? level.def.id : '~') + ':';
  level.root.updateMatrixWorld(true);
  level.root.traverse((o) => {
    if (!o.isInstancedMesh || o.isSkinnedMesh || o.userData.shadowTwin) return;
    const mats = (Array.isArray(o.material) ? o.material : [o.material]).filter((m) => m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && giMaterialOk(m));
    if (!mats.length) return;
    const nm = ((o.name || '') + ' ' + (o.parent ? o.parent.name || '' : '') + ' ' + mats.map((m) => m.name || '').join(' ')).split(pre).join(' ');   // 'vine:walls' is the Vine map, not a vine
    if (GI_SKIP.test(nm) || GI_VEG.test(nm)) return;
    if (geos.has(o.geometry)) {   // a geometry shared with another instanced mesh: its own view of the same buffers
      const g0 = o.geometry, g = new THREE.BufferGeometry(); g.setIndex(g0.index);
      for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]);
      for (const gr of g0.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
      g.boundingBox = g0.boundingBox; g.boundingSphere = g0.boundingSphere; g.morphAttributes = g0.morphAttributes; o.geometry = g;
    }
    geos.add(o.geometry);
    const a = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.count * 4), 4);
    for (let i = 3; i < a.array.length; i += 4) a.array[i] = 1;   // (instances not placed yet: unchanged light)
    propValues(o, G, a.array); o.geometry.setAttribute('aGIp', a);
    const E = o.userData.giE = { o, a, ver: o.instanceMatrix.version, n: o.count }; list.push(E);
    for (const m of mats) if (!seen.has(m)) { seen.add(m); hookProp(m); }
    n++;
  });
  // instances moved later (rare for props): their values follow, a few meshes a frame
  let k = 0;
  if (list.length) level.updaters.push(() => {
    for (let c = 0; c < 4 && c < list.length; c++) {
      const e = list[k = (k + 1) % list.length];
      if ((e.o.instanceMatrix.version !== e.ver || e.o.count > e.n) && e.o.instanceMatrix.count * 4 === e.a.array.length) { e.ver = e.o.instanceMatrix.version; e.n = e.o.count; propValues(e.o, G, e.a.array); e.a.needsUpdate = true; }
    }
  });
  return n;
}
async function imgData(url) {
  try {
    const r = await fetch(url); if (!r.ok) return null;
    const bm = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bm.width, bm.height) : Object.assign(document.createElement('canvas'), { width: bm.width, height: bm.height });
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0);
    const d = x.getImageData(0, 0, bm.width, bm.height).data; bm.close && bm.close();
    return { w: c.width, h: c.height, d };
  } catch (e) { return null; }
}
async function decodeBytes(url, n) {
  try {
    const r = await fetch(url); if (!r.ok) return null;
    const bmp = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; j++) { out[i++] = d[j * 4]; if (i < n) out[i++] = d[j * 4 + 1]; if (i < n) out[i++] = d[j * 4 + 2]; }
    return out;
  } catch (e) { return null; }
}
function applyStatic(level, man, bytes) {
  // matched by vertex count and centre (the scene's mesh list differs a little between quality tiers)
  // [gi2] entries carry t, the quality tiers whose level holds that mesh (pack.py carries the bake over to the other tiers'
  // versions): a mismatch is only counted against this level's own tier
  const S = man.statics, byN = new Map(), unm = [], hit = new Set(); let ok = 0;
  const tk = Object.keys(LEVEL_QUALITY).find((k) => LEVEL_QUALITY[k] === level.q) || 'high', anyT = S.meshes.some((e) => e.t && e.t.includes(tk));
  for (const e of S.meshes) { if (!byN.has(e.n)) byN.set(e.n, []); byN.get(e.n).push(e); }
  for (const o of giStaticMeshes(level)) {
    const L = byN.get(o.geometry.attributes.position.count); if (!L) continue;
    // [gi2] an entry another mesh already took ranks after any free one: two meshes stacked on the same spot (sakura's
    // twin plinths) each get their own entry instead of both taking the first and leaving the other a false mismatch
    const c = giCentre(o); let best = null, bd = Infinity;
    for (const e of L) { const d0 = Math.abs(c.x - e.c[0]) + Math.abs(c.y - e.c[1]) + Math.abs(c.z - e.c[2]); if (d0 >= 0.3) continue; const d = d0 + (hit.has(e) ? 1 : 0); if (d < bd) { bd = d; best = e; } }
    if (!best) { if (unm.length < 400) unm.push(o.name + ':' + o.geometry.attributes.position.count); continue; }
    hit.add(best);
    o.geometry.setAttribute('aGI', new THREE.BufferAttribute(bytes.subarray(best.o * 4, (best.o + best.n) * 4), 4, true));
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) hookStatic(m);
    ok++;
  }
  const miss = S.meshes.filter((e) => !hit.has(e) && (!e.t || (anyT ? e.t.includes(tk) : e.i !== -1))).length;
  if (unm.length && /[?&]dev\b/.test(location.search)) console.warn('[gi] unbaked scene meshes: ' + unm.length + ' ' + unm.slice(0, 40).join(' '));
  uGIV.value.set(S.bounceMax, 1, 0, 0);
  return { ok, miss };
}

// L2 SH probes along the road: positions on the centre line every `step` m at height `up`
function probeSet(man, buf, level) {
  const P = man.probes; if (!P || !buf) return null;
  const f16 = new Uint16Array(buf), n = P.n, data = new Float32Array(f16.length);
  const h2f = (h) => { const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 5.960464477539063e-8 : e === 31 ? (m ? NaN : s * Infinity) : s * Math.pow(2, e - 15) * (1 + m / 1024); };
  for (let i = 0; i < f16.length; i++) data[i] = h2f(f16[i]);
  return { n, step: P.step, s0: P.s0, up: P.up, data };
}

/** level.probeAt(x, y, z, out?): { sky: Float32Array(27), bounce: Float32Array(27), w } L2 irradiance SH (rgb interleaved per
 *  coefficient, three's SphericalHarmonics3 order) of the sky ratio and the sun bounce nearest the road at that point (w = 0 when
 *  no bake or the point is far from the road). Interpolated along the road between the two nearest probes. */
function makeProbeAt(level, ps) {
  const out0 = { sky: new Float32Array(27), bounce: new Float32Array(27), w: 0 };
  return (x, y, z, out = out0) => {
    out.w = 0; out.sky.fill(0); out.bounce.fill(0);
    if (!ps) return out;
    const road = level.road, tr = level.track; if (!road || !tr) return out;
    const s = road.hint !== undefined ? road.hint : (level.focusS ?? null);
    let best = -1, bd = 1e18;
    const lo = s != null ? Math.max(0, Math.floor((s - ps.s0) / ps.step) - 40) : 0, hi = s != null ? Math.min(ps.n - 1, lo + 80) : ps.n - 1;
    for (let i = lo; i <= hi; i++) { const ss = ps.s0 + i * ps.step, dx = tr.x(ss) - x, dz = tr.z(ss) - z, dy = tr.y(ss) + ps.up - y, d = dx * dx + dz * dz + dy * dy * 4; if (d < bd) { bd = d; best = i; } }
    if (best < 0) return out;
    // between best and its better neighbour
    const nb = best + 1 < ps.n ? best + 1 : best - 1, sb = ps.s0 + nb * ps.step, dn = (tr.x(sb) - x) ** 2 + (tr.z(sb) - z) ** 2;
    const k = Math.sqrt(bd) / Math.max(1e-3, Math.sqrt(bd) + Math.sqrt(dn));
    const A = ps.data, o1 = best * 54, o2 = nb * 54;
    for (let c = 0; c < 27; c++) { out.sky[c] = A[o1 + c] * (1 - k) + A[o2 + c] * k; out.bounce[c] = A[o1 + 27 + c] * (1 - k) + A[o2 + 27 + c] * k; }
    out.w = Math.max(0, Math.min(1, (30 - Math.sqrt(bd)) / 15));
    return out;
  };
}


// [gi] Low tier only (no live reflection probe on the car, renderer q.photo.probe 0): the car's ambient comes from the sky's
// environment map wherever it is, so in a tunnel or under a bridge it glowed. There the probe at the car (level.focusS) scales
// the scene's sky light (scene.environmentIntensity, the hemisphere light); the baked ground, road and structures undo that
// scaling in their shaders (uGIK), so only the unbaked things (the car, props) follow it. Whoever else sets those two values
// each frame (Sakura's tunnels) keeps doing so: a value changed by someone else becomes the new base.
function carAmbient(level, ps) {
  const rho = level.gi.man.terrain ? level.gi.man.terrain.rho : 0.15, st = { k: 1, envSet: null, hemiSet: null, env0: null, hemi0: null };
  return () => {
    const R = level.renderer, scn = level.scene, hemi = level.hemi, dyn = !!(R && R.q && R.q.photo && R.q.photo.probe > 0);
    let want = 1;
    if (!dyn && ps && level.gi && level.gi.on && level.focusS != null) {   // [gi] level.gi is null while a reload re-applies the bake
      const f = (level.focusS - ps.s0) / ps.step, i = Math.max(0, Math.min(ps.n - 2, Math.floor(f))), u = Math.max(0, Math.min(1, f - i));
      const c0 = ps.data[i * 54 + 1] * (1 - u) + ps.data[(i + 1) * 54 + 1] * u;   // L0, green
      want = Math.max(0.08, Math.min(1, c0 * 0.282095 / (0.5 + 0.5 * rho)));
    }
    st.k += (want - st.k) * 0.08;
    if (Math.abs(st.k - 1) < 0.002 && want === 1) st.k = 1;
    if (scn.environmentIntensity !== st.envSet) st.env0 = scn.environmentIntensity;
    if (hemi && hemi.intensity !== st.hemiSet) st.hemi0 = hemi.intensity;
    scn.environmentIntensity = st.envSet = st.env0 * st.k;
    if (hemi) hemi.intensity = st.hemiSet = st.hemi0 * st.k;
    U.uGIK.value = 1 / st.k;
  };
}

export async function applyBakedGI(level) {
  if (level.gi && level.gi.ao) level.gi.ao.dispose();
  level.gi = null; level.probeAt = null; U.uGIK.value = 1; uGIV.value.set(0, 1, 0, 0);
  U.uGIRm.value.fromArray((level.env && level.env.giRm) || [0.22, 0.55]);   // [gi2] a map's own floor on the dark end (env.giRm, e.g. Karst Peaks' gallery)
  if (U.tGIR.value) U.tGIR.value.dispose(); U.tGIR.value = null;   // the last map's atlas
  const q = typeof location !== 'undefined' ? location.search : '';
  if (/[?&]nogi\b/.test(q) || !level.def) return null;
  const parts = (q.match(/[?&]giparts=([a-z]*)/) || [])[1] ?? 'trsp';   // dev: which parts (terrain, road, statics, props) for bisecting
  const root = (import.meta.env && import.meta.env.DEV ? '/' : './') + 'drift/bake/' + level.def.id + '/';
  let man = null;
  try { const r = await fetch(root + 'gi.json', { cache: 'no-cache' }); if (r.ok) man = await r.json(); } catch (e) { man = null; }
  if (!man || !man.files || !(man.files.road || []).includes('road_gi.webp') && man.road) return null;   // an older pack: re-pack (tools/bake/pack.py)
  const T = man.terrain, R = man.road, hasT = !!(T && level.terrain), F = man.files.terrain || [];
  const wantP = hasT && T.h1 != null && parts.includes('p');
  const [ts, gsky, gbou, ghgt, rgi, pb, sb] = await Promise.all([
    hasT && parts.includes('t') && level.terrain.nRT ? tex(root + 'terrain_sky.webp') : null,
    wantP ? imgData(root + (F.includes('terrain_psky.webp') ? 'terrain_psky.webp' : 'terrain_sky.webp')) : null,
    wantP ? imgData(root + 'terrain_bounce.webp') : null,
    wantP ? imgData(root + 'terrain_h.webp') : null,
    R && level.road && parts.includes('r') ? tex(root + 'road_gi.webp') : null,
    man.probes ? fetch(root + 'probes.bin').then((r) => (r.ok ? r.arrayBuffer() : null), () => null) : null,
    man.statics && parts.includes('s') ? decodeBytes(root + 'statics.webp', man.statics.verts * 4) : null,
  ]);
  // the bake's sun: bounce only holds while the sun has not moved (re-bake when a map's sun changes)
  const sd = new THREE.Vector3().fromArray(man.sunDir).normalize(), sunOk = sd.dot(level.env.sunDir) > 0.985;
  if (!sunOk) console.warn('[gi] ' + level.def.id + ': the sun moved since the bake; bounce light off until it is re-baked');
  const gain = (level.env.giBounce ?? 1) * (sunOk ? 1 : 0);
  let ao = null;
  if (ts) { ts.minFilter = THREE.LinearFilter; ts.magFilter = THREE.LinearFilter; ts.generateMipmaps = false; ao = terrainAO(level, ts, T, man); }
  if (gsky && ghgt) applyProps(level, { T, skyMax: man.skyMax, sky: gsky, bou: gbou, hgt: ghgt });
  if (rgi && R) {
    rgi.minFilter = THREE.LinearFilter; rgi.magFilter = THREE.LinearFilter; rgi.generateMipmaps = false;
    U.tGIR.value = rgi;
    U.uGIR.value.set(R.ia * R.ds, 1 / (R.ds * R.kq), R.tpr, R.u);
    U.uGIR2.value.set(R.w, R.h, R.pad, R.k);
    U.uGIR3.value.set(R.sh, man.skyMax, R.bounceMax, 1);
    let surf = null; level.road.group.traverse((o) => { if (!surf && o.isMesh && o.geometry.attributes.aRoad) surf = o; });
    if (surf) hookRoad(surf.material);
  }
  const st = sb ? applyStatic(level, man, sb) : null;
  if (st && st.miss) console.warn('[gi] ' + level.def.id + ': ' + st.miss + ' baked meshes no longer match the scene (re-bake)');
  const ps = probeSet(man, pb, level);
  // setOn(false): the shaders fall back to exactly the unbaked lighting (A/B in the same frame: tools/bake/gi_shots.mjs)
  level.gi = { man, gain, probes: ps, statics: st, ao, on: true, setOn(v) { v = !!v; if (v !== this.on && ao) ao.set(v); this.on = v; U.uGIR3.value.w = v ? 1 : 0; uGIV.value.y = v ? 1 : 0; } };
  level.probeAt = makeProbeAt(level, ps);
  const sun = level.sun;
  level.updaters.push(() => { U.uGISun.value.copy(sun.color).multiplyScalar(sun.intensity * gain); });
  if (ps) level.updaters.push(carAmbient(level, ps));
  U.uGISun.value.copy(sun.color).multiplyScalar(sun.intensity * gain);
  return level.gi;
}
