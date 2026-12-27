// [isl5] Volcano Island: the islands round the near horizon (3-7 km out) as image impostors instead of modelled shapes.
// Cut-outs of the user's generated islands (source-models/incoming/islands_gpt -> public/drift/art/near_islands.webp,
// tools/env/scripts/build_near_islands.py): a jungle-clad peak with a beach, and black basalt islets in surf. Each island
// is one card or a cluster of two or three (mirrored, scaled, a few hundred metres apart in depth), so the long ones read as
// a ridge of peaks with parallax between them as the car moves round the lap. The cards stand upright with their
// waterline row just under the sea, face the middle of the island (the lap is ~3 km across: at 3-7 km a card turns at
// most ~25 degrees off the line of sight), keep their coverage at every mip (no thinning silhouettes) and take the
// map's fog for the aerial perspective, plus a cool haze toward the horizon colour with distance.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chainCompile } from '../run/atmos.js';

// uv rects in near_islands.webp (u, v from the top, w, h as fractions; pixel width, height)
const ATLAS = {
  jungle: [0.00098, 0.00135, 0.95117, 0.36806, 1948, 544],
  pair: [0.00098, 0.37483, 0.95703, 0.30785, 1960, 455],
  big: [0.00098, 0.68809, 0.56299, 0.30785, 1153, 455],
  small: [0.56787, 0.68809, 0.39160, 0.18403, 802, 272],
};
// bearing from the island's centre (rad), distance (m), and the cards: [piece, height (m), along-offset (m), extra depth (m), mirror]
const PLACE = [
  [0.35, 4600, [['jungle', 470, 0, 0, false], ['small', 70, 900, -260, true]]],
  [1.55, 6200, [['jungle', 330, -650, 120, true], ['jungle', 260, 520, 0, false], ['big', 95, 1350, -200, false]]],
  [2.6, 4300, [['pair', 105, 0, 0, false]]],
  [3.6, 5800, [['jungle', 620, 0, 0, true], ['jungle', 300, -1250, 260, false]]],
  [4.7, 5600, [['jungle', 230, -380, 0, false], ['jungle', 190, 420, 160, true]]],
  [5.6, 7000, [['jungle', 420, 0, 0, false], ['jungle', 300, 1150, 220, true], ['pair', 120, -1300, -150, true]]],
  [2.15, 2900, [['small', 52, 0, 0, false]]],
  [5.05, 3300, [['big', 80, 0, 0, true]]],
];

export function nearIslandCards(level, seaY) {
  const V = level.terrain && level.terrain.volcano, cx = V ? V.x : 0, cz = V ? V.z : 0, T = level.terrain;
  const tex = new THREE.TextureLoader().load('./drift/art/near_islands.webp');
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, fog: true, color: new THREE.Color(0.93, 0.95, 0.97) });
  const U = { uHaze: { value: new THREE.Color(0.62, 0.74, 0.86) }, uC: { value: new THREE.Vector2(cx, cz) } };
  chainCompile(mat, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vNW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vNW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vNW; uniform vec3 uHaze; uniform vec2 uC;\n' + sh.fragmentShader
      .replace('#include <alphatest_fragment>', `
        { vec2 ts = vec2(textureSize(map, 0)); vec2 dx = dFdx(vMapUv) * ts, dy = dFdy(vMapUv) * ts;
          float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))); diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 0.35 * lod)); }
        #include <alphatest_fragment>`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float d = length(vNW.xz - cameraPosition.xz); float k = smoothstep(2500.0, 9000.0, d) * 0.45;   // aerial perspective: the far ones paler and bluer
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.86, k), uHaze, k); }`);
  }, 'isl5-near-cards');
  const geos = []; let n = 0;
  for (const [az, d, cards] of PLACE) {
    const bx = cx + Math.cos(az) * d, bz = cz + Math.sin(az) * d;
    if (T && bx > T.ox && bx < T.ox + T.sx && bz > T.oz && bz < T.oz + T.sz && T.height(bx, bz) > seaY - 4) continue;   // never on the main island's own ground
    const fx = (cx - bx) / d, fz = (cz - bz) / d, tx = -fz, tz = fx;   // toward the centre, and along the horizon
    for (const [piece, h, along, depth, mirror] of cards) {
      const [u, v, w, hh, pw, ph] = ATLAS[piece], width = h * pw / ph;
      const g = new THREE.PlaneGeometry(width, h); g.translate(0, h / 2 - h * 3 / ph, 0);   // the waterline row a few pixels under the sea
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { let a = uv.getX(i); if (mirror) a = 1 - a; uv.setXY(i, u + a * w, 1 - (v + hh) + uv.getY(i) * hh); }
      const x = bx + tx * along - fx * depth, z = bz + tz * along - fz * depth;
      g.rotateY(Math.atan2(cx - x, cz - z)); g.translate(x, seaY, z); geos.push(g); n++;
    }
  }
  if (geos.length) {   // one mesh for all the cards (was a draw call each)
    const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.renderOrder = -1; m.name = 'isl5:near-cards'; level.root.add(m); for (const g of geos) g.dispose();
  }
  level.farPlane = Math.max(level.farPlane || 0, 14000);
  return n;
}
