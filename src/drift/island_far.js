// [gapB] Volcano Island: small islands far out on the horizon (9-13 km), beyond the modelled ones (dress_island.js
// distantIslands, 3-7 km). Image billboards cut from the user's generated island panorama (public/drift/art/backdrop_island.png
// -> far_islands.png: six islands with a clean alpha edge, the blue sky fringe bled out, a solid waterline row). Each card
// stands upright with its foot on the sea, turned to face the middle of the island (the playable area is ~3 km across,
// so at 10 km a card never turns more than ~9 degrees off the line of sight), a hard alpha test with mip-scaled coverage
// (no stipple or dither) and the map's own atmosphere (atmos.js fog) for the aerial perspective.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chainCompile } from '../run/atmos.js';

// uv rects in far_islands.png (x, y, w, h as fractions) and the pixel size of each
const ATLAS = [[0.00177, 0.01047, 0.99645, 0.35602, 1124, 68], [0.00177, 0.38743, 0.08422, 0.10995, 95, 21], [0.00177, 0.51832, 0.01507, 0.05759, 17, 11],
  [0.00177, 0.59686, 0.06117, 0.10995, 69, 21], [0.00177, 0.72775, 0.16755, 0.1466, 189, 28], [0.00177, 0.89529, 0.06472, 0.09424, 73, 18]];
// bearing (rad, from the island's centre), distance (m), height of the card (m), atlas index, mirror
// [gapB] the user's second pair of images (source-models/incoming/islands_gpt -> far_islands2.png): a single jungle island
// with a beach, and two rocky islets in surf; nearer and smaller than the panorama cut-outs
const ATLAS2 = [[0.00221, 0.00429, 0.99558, 0.53863, 900, 251], [0.00221, 0.5515, 0.99558, 0.44421, 900, 207]];
const PLACE2 = [[1.1, 8200, 240, 0, false], [3.2, 10500, 230, 0, true], [3.0, 4600, 55, 1, false], [4.3, 5000, 62, 1, true], [0.85, 6000, 48, 1, true]];
const PLACE = [
  [0.95, 12500, 380, 0, false], [2.05, 10200, 190, 4, false], [2.95, 9600, 150, 1, true], [3.15, 11800, 90, 2, false],
  [4.15, 10800, 170, 3, false], [5.25, 9400, 140, 5, true], [5.95, 11200, 210, 4, true], [0.2, 10600, 120, 3, true],
];

export function farIslandCards(level, seaY) {
  const V = level.terrain && level.terrain.volcano, cx = V ? V.x : 0, cz = V ? V.z : 0;
  const grp = new THREE.Group(); grp.name = 'gapB:far-island-cards';
  for (const [file, atlas, place] of [['./drift/art/far_islands.png', ATLAS, PLACE], ['./drift/art/far_islands2.png', ATLAS2, PLACE2]]) {
    const tex = new THREE.TextureLoader().load(file);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, fog: true, color: new THREE.Color(0.9, 0.92, 0.95) });
    // coverage held at every mip level (the alpha would thin out toward the far mips and the silhouette break into dots)
    chainCompile(mat, (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
        { vec2 ts = vec2(textureSize(map, 0)); vec2 dx = dFdx(vMapUv) * ts, dy = dFdy(vMapUv) * ts;
          float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))); diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 0.35 * lod)); }
        #include <alphatest_fragment>`);
    }, 'gapB-far-cards');
    const geos = [];
    for (const [az, d, h, k, mirror] of place) {
      const [u, v, w, hh, pw, ph] = atlas[k], width = h * pw / ph, x = cx + Math.cos(az) * d, z = cz + Math.sin(az) * d;
      const g = new THREE.PlaneGeometry(width, h); g.translate(0, h / 2 - h * 1.5 / ph, 0);   // the waterline row sits just under the sea surface
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { let a = uv.getX(i); if (mirror) a = 1 - a; uv.setXY(i, u + a * w, 1 - (v + hh) + uv.getY(i) * hh); }
      g.rotateY(Math.atan2(cx - x, cz - z)); g.translate(x, seaY, z); geos.push(g);   // face the island
    }
    const m = new THREE.Mesh(mergeGeometries(geos), mat); for (const g of geos) g.dispose();   // one mesh per picture (was a draw call per card)
    m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.renderOrder = -1; m.name = 'gapB:far-cards'; grp.add(m);
  }
  level.root.add(grp); level.farPlane = Math.max(level.farPlane || 0, 14000);
  return PLACE.length + PLACE2.length;
}
