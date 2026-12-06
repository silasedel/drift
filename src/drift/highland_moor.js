// [bgv2] Highland Pass moor cover from the user's atlas (public/drift/tex/hl_moor_atlas.png, cleaned by
// tools/env/scripts/hl_heather_atlas.py): purple heather clumps on the moor, rust / golden bracken drifts on the lower
// slopes and in the glen, pale moor-grass tufts everywhere. Crossed cards (3 for heather and grass, 2 for bracken), one
// instanced draw, the plant chosen per card by a uv rect; a slow wind sway from the root up, top-lit normals so a clump
// shades like a mound and never as a flat sheet; each card shrinks away at its own distance between 60 and 170 m, so the cover thins out with distance (no band, no far shimmer).
import * as THREE from 'three';
import { chainCompile } from '../run/atmos.js';
import { trampleInject } from './fx/trample.js';   // [trample]
import { hash } from './dress_kit.js';

// [u0, v0, u1, v1] in the atlas (v up), with a little room for the wisps
const RECTS = {
  heather: [[0.018, 0.71, 0.458, 0.968], [0.385, 0.52, 0.905, 0.742], [0.024, 0.006, 0.552, 0.25]],
  bracken: [[0.452, 0.71, 0.994, 0.996], [0.01, 0.255, 0.552, 0.527], [0.551, 0.013, 0.994, 0.257]],
  grass: [[0.022, 0.497, 0.36, 0.708], [0.565, 0.262, 0.985, 0.532]],
};
function cardGeo(n) {
  const pos = [], uv = [], nrm = [], idx = [];
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = pos.length / 3;
    pos.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let i = 0; i < 4; i++) nrm.push(0, 1, 0);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
  return g;
}

export async function buildMoor(level, lochY, o = {}) {
  const tr = level.track, road = level.road, T = level.terrain, n3 = new THREE.Vector3();
  const root = (import.meta.env && import.meta.env.DEV) ? '/' : './';
  const tex = await new THREE.TextureLoader().loadAsync(root + 'drift/tex/hl_moor_atlas.png').catch(() => null); if (!tex) return null;
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const list = { heather: [], bracken: [], grass: [] };
  let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dens = (level.q && level.q.scatter !== undefined ? level.q.scatter : 1) * 0.75;   // the tier's planting density (medium 0.49, mhigh / high 0.75)
  const step = o.step ?? 1.4, reach = o.reach ?? 80;   // (GPU: ~2.4-4 ms at mhigh with 1.1 m / 95 m and 1-4 per side, measured A/B on a shared GPU: thinned)
  for (let s = road.sStart - 40; s < road.sFinish + 40; s += step) {
    const rw = tr.val('rw', Math.max(0, s));
    for (const side of [-1, 1]) {
      const kk = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < kk; k++) {
        if (rnd() > dens) continue;
        const t = side * (rw + 3 + Math.pow(rnd(), 1.7) * reach), c = road.pose(s, t, {}), x = c.x + (rnd() - 0.5) * 3, z = c.z + (rnd() - 0.5) * 3;
        const y = T.height(x, z); if (!Number.isFinite(y) || y < lochY + 0.7) continue;
        const pr = tr.project(x, z, -1, {}); if (pr.d < tr.val('rw', pr.s) + 2.6) continue;
        if (o.avoid && o.avoid(level, x, z)) continue;   // [hlpolish3] clear of walls, bridges, buildings
        T.normal(x, z, n3, 1.5); if (n3.y < 0.7) continue;
        const above = y - lochY, r = rnd(), patch = hash(Math.floor(x / 23) * 3.1 + Math.floor(z / 23) * 7.7);   // drifts, not salt and pepper
        const pBr = above < 120 ? 0.25 + 0.5 * (patch < 0.45 ? 1 : 0) : 0.05, pHe = above > 25 ? 0.25 + 0.55 * (patch > 0.4 ? 1 : 0) : 0.15;
        const kind = r < pBr * 0.6 ? 'bracken' : r < pBr * 0.6 + pHe * 0.6 ? 'heather' : 'grass';
        const w = kind === 'heather' ? 0.7 + rnd() * 0.6 : kind === 'bracken' ? 0.9 + rnd() * 0.7 : 0.45 + rnd() * 0.4;
        list[kind].push([x, y - 0.06, z, rnd() * 6.283, w, Math.floor(rnd() * RECTS[kind].length), rnd()]);
      }
    }
  }
  const out = {};
  for (const [kind, L] of Object.entries(list)) {
    if (!L.length) continue;
    const g = cardGeo(kind === 'bracken' ? 2 : 3), rect = new Float32Array(L.length * 4), tint = new Float32Array(L.length * 3);
    L.forEach((p, i) => { rect.set(RECTS[kind][p[5]], i * 4); const v = 0.82 + 0.3 * p[6]; tint.set(kind === 'grass' ? [v, v * 0.98, v * 0.92] : [v, v, v], i * 3); });
    g.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.92, metalness: 0, envMapIntensity: 0.6 }); m.name = 'highland:moor-' + kind;
    chainCompile(m, (sh) => {
      sh.uniforms.uMT = MT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRect; attribute vec3 aTint; varying vec3 vTint; uniform float uMT;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = mix(aRect.xy, aRect.zw, uv);\n#endif\n vTint = aTint;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec4 io = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float dc = distance(io.xyz, cameraPosition);
            float h = uv.y * uv.y, ph = io.x * 0.37 + io.z * 0.21;
            transformed.x += (sin(uMT * 1.3 + ph) * 0.05 + sin(uMT * 3.1 + ph * 2.0) * 0.015) * h;
            transformed.z += sin(uMT * 1.1 + ph * 1.7) * 0.035 * h;
            float sd = fract(sin(dot(floor(io.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453), de = mix(60.0, 170.0, sd * sd);   // [hlpolish] each clump its own end distance: thinned with distance, no band
            transformed *= 1.0 - smoothstep(de - 8.0, de, dc); }`);
      trampleInject(sh, { tint: 'vTint' });   // [trample] heather, bracken and grass bend away from the car and lie flattened in its wheel tracks
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vTint;');
    }, 'hl-moor-tr');
    const im = new THREE.InstancedMesh(g, m, L.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
    L.forEach((p, i) => { const r = RECTS[kind][p[5]], asp = ((r[2] - r[0]) / (r[3] - r[1])); Q.setFromAxisAngle(V.set(0, 1, 0), p[3]); M.compose(V.set(p[0], p[1], p[2]), Q, S.set(p[4], p[4] / asp, p[4])); im.setMatrixAt(i, M); });
    im.name = 'highland:moor-' + kind; im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; level.root.add(im);
    out[kind] = L.length;
  }
  level.updaters.push((dt, t) => { MT.value = t || 0; });
  return out;
}
const MT = { value: 0 };
