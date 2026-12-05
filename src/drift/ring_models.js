// [ring2] THE RING's real modelled assets from the user's Southline library (copied into public/drift/props/ring/). The GLBs
// carry KTX2 (Basis) textures, so they load through a GLTFLoader with a KTX2Loader (transcoder in public/drift/basis/):
// GPU-compressed textures, a fraction of the memory of JPEG/PNG. Each model is flattened to one geometry per material,
// re-centred so its footprint sits on the origin with its base at y = 0, and drawn as InstancedMeshes bucketed by 400 m
// of circumference (the bent frustum test in ringbend.js culls the buckets).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ROOT = (import.meta.env && import.meta.env.DEV) ? '/' : './';
let LOADER = null; const CACHE = new Map();
function loader(gl) {
  if (!LOADER) { const k = new KTX2Loader().setTranscoderPath(ROOT + 'drift/basis/').detectSupport(gl); LOADER = new GLTFLoader().setKTX2Loader(k); }
  return LOADER;
}

/** → { parts: [{ geometry, material }], size: Vector3 } or null */
export function ringModel(gl, name) {
  if (!CACHE.has(name)) CACHE.set(name, new Promise((res) => {
    loader(gl).load(ROOT + 'drift/props/ring/' + name + '.glb', (gltf) => {
      const sc = gltf.scene; sc.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(sc), c = box.getCenter(new THREE.Vector3()), shift = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z);
      const byMat = new Map(), m4 = new THREE.Matrix4();
      sc.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((mat, i) => {
          let g = o.geometry;
          if (mats.length > 1) { const grp = g.groups[i]; if (!grp) return; g = g.clone(); g.setIndex(Array.from(g.index.array.slice(grp.start, grp.start + grp.count))); g.clearGroups(); } else g = g.clone();
          g.applyMatrix4(m4.multiplyMatrices(shift, o.matrixWorld));
          for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
          if (!g.attributes.normal) g.computeVertexNormals();
          if (!byMat.has(mat)) byMat.set(mat, []); byMat.get(mat).push(g.index ? g : g);
        });
      });
      const parts = [];
      for (const [material, geos] of byMat) {
        const keys = Object.keys(geos[0].attributes).filter((k) => geos.every((g) => g.attributes[k]));
        for (const g of geos) for (const k of Object.keys(g.attributes)) if (!keys.includes(k)) g.deleteAttribute(k);
        const list = geos.every((g) => g.index) || geos.every((g) => !g.index) ? geos : geos.map((g) => (g.index ? g.toNonIndexed() : g));
        const geometry = list.length > 1 ? (mergeGeometries(list, false) || list[0]) : list[0];
        geometry.computeBoundingSphere();
        // [ring2] (v4) the library's KTX2 files carry one mip level only; with the glTF's mipmap min filter the texture is
        // incomplete to WebGL and samples black (the black destroyer, the blank facades): sample level 0 linearly instead
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'specularIntensityMap', 'specularColorMap']) {
          const t = material[k]; if (!t) continue;
          if (t.isCompressedTexture && !(t.mipmaps && t.mipmaps.length > 1)) { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; }
          t.anisotropy = 8;
        }
        parts.push({ geometry, material });
      }
      res({ parts, size: box.getSize(new THREE.Vector3()) });
    }, undefined, (e) => { console.warn('[ring2] model ' + name + ' failed', e && e.message); res(null); });
  }));
  return CACHE.get(name);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** list: [[x, y, z, yaw, scale]] → instanced, bucketed along x. o: { cast, bucket (m), glow (emissive from the colour map), tint, mat (fn(material clone)) } */
export async function ringInstances(level, root, name, list, o = {}) {
  if (!list.length) return 0;
  const M = await ringModel(level.renderer.gl, name); if (!M) return 0;
  const B = o.bucket || 400, buckets = new Map();
  for (const c of list) { const k = Math.floor(c[0] / B); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(c); }
  const mats = M.parts.map((p) => {
    let m = p.material;
    if (o.glow) { m = m.clone(); m.emissive = new THREE.Color(o.glowColor ?? 0xffd2a0); m.emissiveMap = m.map || null; m.emissiveIntensity = o.glow; }
    if (o.tint) { m = m === p.material ? m.clone() : m; m.color = new THREE.Color(o.tint); }
    if (o.mat) { m = m === p.material ? m.clone() : m; o.mat(m); }   // [ring5] a per-model material fix-up (e.g. the destroyers' dark, specular-less paint)
    return m;
  });
  for (const items of buckets.values()) M.parts.forEach((p, pi) => {
    const im = new THREE.InstancedMesh(p.geometry, mats[pi], items.length);
    items.forEach((c, i) => { const s = c[4] || 1; _m.compose(_p.set(c[0], c[1], c[2]), _q.setFromAxisAngle(UP, c[3] || 0), Array.isArray(s) ? _s.set(...s) : _s.setScalar(s)); im.setMatrixAt(i, _m); });
    im.castShadow = o.cast !== false; im.receiveShadow = true; im.computeBoundingSphere(); im.name = 'ring:' + name; root.add(im);
  });
  return list.length;
}
export const modelSize = async (gl, name) => { const M = await ringModel(gl, name); return M ? M.size : null; };
