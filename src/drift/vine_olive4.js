// [env4] Vineyard's olive trees from a real model: Valery.Li's "African Olive" (Sketchfab, CC BY 4.0), reduced by
// tools/vine/bl_olive_env4.py to what an instanced grove can carry:
//   - the gnarled bole and limbs, decimated (near ~3.4k triangles, far ~0.5k), on the model's own bark
//   - the crown as a billboard cloud: 160 cards near / 36 far, each showing exactly the leaves it stands for (its own tile of
//     vine_olive4_leaf.png, rendered from the model: grey-green tops, silver undersides, the deeper leaves of a clump darker),
//     with that tile's leaf normals; the cards lean out from the crown, their normals bent toward the crown's sphere (soft
//     volume), and the cards deep inside the crown darker (vertex colours), so the canopy has dark gaps and a lit shell.
// The procedural olives (vine_geo.js oliveGeo3) read as white cotton blobs from the road (a near-white leaf sheet, lightened
// undersides, no dark interior). Returns lodInstances variants (three: as modelled, mirrored, broader and lower) or null.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { leafMaterial } from './vine_geo.js';

/** opts: { root (asset base url), loadTex(file, srgb), sunDir, sunColor } */
export async function oliveVariants({ root, loadTex, sunDir, sunColor }) {
  try {
    const [def, gltf, leaf, leafN, bark, barkN] = await Promise.all([
      fetch(root + 'drift/props/vine_olive4.json').then((r) => r.json()),
      new GLTFLoader().loadAsync(root + 'drift/props/vine_olive4.glb'),
      loadTex('vine_olive4_leaf.webp', true), loadTex('vine_olive4_leaf_nrm.jpg', false),
      loadTex('vine_olive4_bark_col.jpg', true), loadTex('vine_olive4_bark_nrm.jpg', false)]);
    if (!leaf) return null;
    const G = def.grid, crown = new THREE.Vector3(...def.crown);
    const trunks = {}; gltf.scene.traverse((o) => { if (o.isMesh) trunks[o.name] = o.geometry; });
    if (!trunks.trunk_near || !trunks.trunk_far) return null;
    for (const g of Object.values(trunks)) { const uv = g.attributes.uv; if (uv) for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }   // glTF top-left UVs -> the flipY textures
    // ---- the cards
    const cardsGeo = (list) => {
      const P = [], N = [], U = [], C = [], I = [], c = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
      const cen = list.map((k) => new THREE.Vector3(k[0], k[1], k[2]));
      const top = Math.max(...cen.map((p) => p.y)), bot = Math.min(...cen.map((p) => p.y));
      list.forEach((k, i) => {
        c.set(k[0], k[1], k[2]); u.set(k[3], k[4], k[5]); v.set(k[6], k[7], k[8]); n.crossVectors(u, v).normalize(); const s = k[9] / 2, t = k[10];
        // how deep inside the crown: this card's distance from the centre over the outermost card's in about its direction
        const d = q.subVectors(c, crown), dl = d.length() || 1; let rmax = dl;
        for (const p of cen) { r.subVectors(p, crown); const rl = r.length(); if (rl > rmax && r.dot(d) / (rl * dl) > 0.8) rmax = rl; }
        const depth = dl / rmax, hgt = (c.y - bot) / Math.max(0.1, top - bot);
        const ao = (0.5 + 0.5 * THREE.MathUtils.smoothstep(depth, 0.35, 1.0)) * (0.82 + 0.18 * hgt);
        const tx = t % G, ty = Math.floor(t / G), e = 0.5 / (G * 146), u0 = tx / G + e, u1 = (tx + 1) / G - e, v0 = ty / G + e, v1 = (ty + 1) / G - e;
        const base = P.length / 3;
        for (const [a, b, uu, vv] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) {
          const x = c.x + u.x * s * a + v.x * s * b, y = c.y + u.y * s * a + v.y * s * b, z = c.z + u.z * s * a + v.z * s * b;
          r.set(x, y, z).sub(crown).normalize(); r.lerp(n, 0.45).normalize();   // soft crown volume: the corner's normal half way to the sphere's
          P.push(x, y, z); N.push(r.x, r.y, r.z); U.push(uu, vv); C.push(ao, ao, ao);
        }
        I.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
      g.computeBoundingSphere(); return g;
    };
    const cardsNear = cardsGeo(def.near), cardsFar = cardsGeo(def.far);
    // ---- materials: the atlas carries the real colours (no tint, no lightened backs); alpha kept up in the small mips so a
    // distant crown keeps its body instead of thinning to a few specks
    const leafM = (far) => {
      const m = leafMaterial(leaf, leafN, { color: 0xffffff, sunDir, sunColor, transl: 0.32, alphaTest: 0.42, rough: 0.78, under: 1 });
      m.color.setRGB(1.1, 1.17, 1.14);   // the atlas renders a touch dark and green beside the photo grass: lifted toward the grove's silver-grey
      const ob = m.onBeforeCompile, key = m.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) {
        ob.call(this, sh, r);
        sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `#ifdef USE_MAP
          { vec2 tx = vMapUv * ${(G * 146).toFixed(1)}; float mip = 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx))));
            diffuseColor.a *= 1.0 + 0.32 * clamp(mip, 0.0, 4.0); }
          #endif
          #include <alphatest_fragment>`);
      };
      m.customProgramCacheKey = function () { return key.call(this) + '-olive4'; };
      m.name = far ? 'vine:olive4-far' : 'vine:olive4'; return m;
    };
    const barkM = new THREE.MeshStandardMaterial({ map: bark, normalMap: barkN, color: 0xcfc8bc, roughness: 0.93, metalness: 0 }); barkM.name = 'vine:olive4-bark';
    const leafNear = leafM(false), leafFar = leafM(true);
    // ---- three variants: as modelled, mirrored (winding flipped back), broader and lower
    const xf = (g, m, flip) => { const h = g.clone(); h.applyMatrix4(m); if (flip && h.index) { const a = h.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } } h.computeBoundingSphere(); return h; };
    const mats = [new THREE.Matrix4(), new THREE.Matrix4().makeScale(-1, 1, 1), new THREE.Matrix4().makeScale(1.12, 0.88, 1.12)];
    return mats.map((m, k) => ({
      near: [{ geometry: xf(trunks.trunk_near, m, k === 1), material: barkM }, { geometry: xf(cardsNear, m, k === 1), material: leafNear }],
      far: [{ geometry: xf(trunks.trunk_far, m, k === 1), material: barkM }, { geometry: xf(cardsFar, m, k === 1), material: leafFar }],
    }));
  } catch (e) { console.warn('[env4] olive model', e); return null; }
}
