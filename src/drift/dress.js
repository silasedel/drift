// Roadside dressing from the real prop library (public/drift/props): trees, boulders, fences, poles,
// billboards and the practice lot's furniture. Everything streams through the level's Scatter, so a
// prop costs one instanced draw per material however many copies there are.
import * as THREE from 'three';
import { RNG } from '../core/noise.js';
import { pick, bakeImpostors, crossGeo, quadCards, cableGeo, makeClearance, bleedTexture, makeInside } from './dress_util.js';
import { Simplex } from '../core/noise.js';
import { crownOf } from '../run/scatter.js';
import { dressLot } from './dress_lot.js';
import { dressRing } from './dress_ring.js';
import { dressCircuit } from './dress_circuit.js';
import { dressHarbor } from './dress_harbor.js';
import { dressAirfield } from './dress_airfield.js';
import { dressCity } from './dress_city.js';
import { dressIsland, islandAvoid } from './dress_island.js';
import { dressCoast } from './dress_coast.js';
import { dressSakura } from './dress_sakura.js';
import { scatterTrees, closureProps } from './dress_kit.js';

const _c = new THREE.Color();
const BLED = new Map();

// [nat] ---------------------------------------------------------------------------------------------------------
// Per-biome planting. Species are grouped into stands (a low-frequency noise decides which stand owns a spot) so the
// forest reads as patches of one kind with a few strays, the way real slopes do.
const LEAF = /leaf|leav|branch|bushy|fern|foliage/i;
// scanned leaf textures that read too pale in game light get pulled toward a deeper colour
const LEAF_TINT = { oak: [0.82, 0.92, 0.7], oak_big: [0.55, 0.76, 0.38], oak_big_gold: [1.0, 0.86, 0.5], oak_big_autumn: [1.0, 0.72, 0.45], oak_big_red: [0.95, 0.6, 0.5], oak_autumn: [1.0, 0.8, 0.62], birch_autumn: [1.08, 0.9, 0.6] };
const NATURE = {
  valley: {
    stands: [   // [noise threshold, species]: first stand whose threshold exceeds the noise value wins
      [-0.18, [['pine_a', 3], ['pine_b', 3], ['pine_c', 2], ['birch_autumn', 0.6]]],
      [0.22, [['oak_big_gold', 3], ['oak_big_autumn', 3], ['birch_autumn', 3], ['oak_autumn', 2], ['pine_c', 1.2], ['oak_big_red', 1], ['oak', 1]]],
      [9, [['oak_big_autumn', 2.5], ['oak_big_red', 1.6], ['oak_big_gold', 2], ['oak_big', 1.2], ['oak', 1.4], ['pine_b', 1.2], ['birch_autumn', 2]]],
    ],
    forest: { base: 0.62, mask: 0.38, near: 0.5, farT: 560, minNy: 0.6, steepNy: 0.5 },
    saplings: [['birch_autumn', 3], ['pine_c', 2], ['oak_autumn', 0.6]],
    bush: { rate: 1, tints: [[0.72, 0.8, 0.42], [1.0, 0.66, 0.3], [0.95, 0.5, 0.26], [0.6, 0.72, 0.4], [1.05, 0.86, 0.42]], dry: 0.25, fern: 0.5 },
    grass: { tint: [0.74, 0.9, 0.5], dry: [1.08, 0.98, 0.58], vary: 0.2, verge: 2.2, field: 0.55, band: 34, kinds: [['tuft', 5], ['tall', 2.4], ['weed', 1.4], ['seed', 2]] },
    rocks: 0.34, logs: 0.5,
  },
  heights: {
    stands: [[9, [['pine_a', 4], ['pine_b', 3], ['pine_c', 3]]]],
    forest: { base: 0.12, mask: 0.7, near: 0.26, farT: 520, minNy: 0.6, steepNy: 0.5 },
    snow: 0.82, lodK: 0.5,                                         // dense light pines: a shorter mesh range keeps the budget
    saplings: [['pine_c', 1]],
    bush: { rate: 0.5, tints: [[0.42, 0.33, 0.27], [0.5, 0.4, 0.3], [0.36, 0.3, 0.26]], dry: 0, fern: 0, snow: 0.55 },
    grass: { tint: [1.08, 0.96, 0.66], dry: [1.15, 1.02, 0.74], vary: 0.18, verge: 0.9, field: 0.16, band: 22, kinds: [['seed', 3], ['tuft', 2], ['tall', 1]], below: 322, above: 0.3 },
    rocks: 0.4, logs: 0.25,
  },
  redrock: {
    // [imp] the user's saguaros (seven HD scans, 2.4-8 m, young spears to many-armed giants) standing alone on the desert
    // floor and the gentle lower slopes, never on the sandstone risers (minNy / steepNy: level ground only); Utah junipers
    // (the user's juniper, dark olive) in loose patches where the stand noise is low. Real meshes near, lit impostors far.
    stands: [
      [-0.2, [['juniper', 3], ['sag_f', 0.5], ['sag_g', 0.4], ['sag_c', 0.3]]],
      [9, [['sag_a', 0.8], ['sag_b', 1.1], ['sag_c', 1.3], ['sag_d', 1.1], ['sag_e', 1.4], ['sag_f', 1.2], ['sag_g', 0.9], ['juniper', 0.35]]],
    ],
    standJitter: 0.3, spacing: { juniper: 3.2, sag_a: 4.5, sag_b: 4.5, sag_c: 3.5, sag_d: 4, sag_e: 3.5, sag_f: 2.5, sag_g: 2.5 },
    forest: { base: 0.05, mask: 0.04, near: 0.06, farT: 460, minNy: 0.9, steepNy: 0.88 }, heavyAt: 4000, lodK: 1.0,
    leafTint: { juniper: [0.5, 0.56, 0.4] },
    bush: null,
    grass: { tint: [0.98, 0.86, 0.7], dry: [1.08, 0.94, 0.76], vary: 0.18, verge: 0.3, field: 0.1, band: 30, kinds: [['seed', 4], ['tuft', 0.8]] },   // [rr] sparse sun-bleached bunchgrass
    rocks: 0, logs: 0,
  },
};
// the circuit is a mown venue: forest and scrub start well outside the debris fence, long grass only beyond the tire walls
NATURE.circuit = { ...NATURE.valley, forest: { base: 0.45, mask: 0.4, near: 0, farT: 420, minNy: 0.6, steepNy: 0.5 }, keepOut: 46, bushClear: 42, saplings: null, noInfield: true, lodK: 0.6,   // clear of the grandstands, boards and camera towers behind the fence
  bush: { ...NATURE.valley.bush, rate: 0.6, fern: 0 }, grass: { ...NATURE.valley.grass, verge: 0, field: 0.45, band: 30, minClear: 8.4 }, rocks: 0, logs: 0 };
// [td] Lone Star: dry grassland with scattered trees (sparse forest mask, no undergrowth), straw-coloured long grass
NATURE.cota = { ...NATURE.circuit, forest: { ...NATURE.circuit.forest, base: 0.035, mask: 0.3, near: 0 }, stands: [[9, [['oak_big', 2.2], ['oak', 1.5]]]], leafTint: { oak_big: [0.5, 0.6, 0.36], oak: [0.55, 0.62, 0.38] },   // [isl] live oaks as real meshes near and impostors far (was instanced props with no fade)
  bush: { ...NATURE.circuit.bush, rate: 0.25 }, grass: { ...NATURE.circuit.grass, tint: [1.3, 1.08, 0.55], dry: [1.35, 1.12, 0.6] } };
// [td] Airfield: dry grass all round the pad, nothing on it (the pad is 108 m either side of the centre line), almost no trees
NATURE.airfield = { ...NATURE.cota, stands: NATURE.circuit.stands, leafTint: null, forest: { ...NATURE.circuit.forest, base: 0.04, mask: 0.85 }, keepOut: 178, bushClear: 172, noInfield: false, bush: { ...NATURE.circuit.bush, rate: 0.2 }, grass: { ...NATURE.circuit.grass, tint: [1.3, 1.08, 0.55], dry: [1.35, 1.12, 0.6], field: 0.6, band: 60, minClear: 112 } };
// [isl] Coastal Cliffs: open dry grassland on the cliff top, wind-shaped live oaks in groves, coyote brush, lichen-grey boulders.
// [cc] Big Sur / PCH: the hillside above the road is coastal sage scrub (grey-green and olive bushes in drifts over golden
// grass), Mexican fan palms in loose groves (dress_coast.js adds the roadside ones and those round the houses), a few dark live oaks
// in the gullies; rock shows through on the steep cut (the terrain's slope mask)
NATURE.coast = {
  stands: [
    [-0.32, [['palm_mex_tall', 1.4], ['palm_mex', 0.8], ['oak_big', 1.0]]],   // [assets] HD Mexican fan palms (were palm_fan)
    [0.28, [['oak_big', 1.6], ['oak', 1.0]]],
    [9, [['oak_big', 1.2], ['oak', 1.0], ['palm_mex_tall', 0.4], ['palm_mex', 0.2]]],
  ],
  standJitter: 0.2, spacing: { palm_mex_tall: 2.2, palm_mex: 2.2, oak_big: 6, oak: 5 },
  forest: { base: 0.012, mask: 0.08, near: 0.1, farT: 440, minNy: 0.72, steepNy: 0.62 }, lodK: 0.9,
  leafTint: { oak_big: [0.36, 0.46, 0.27], oak: [0.42, 0.5, 0.3], palm_mex_tall: [0.78, 0.8, 0.58], palm_mex: [0.78, 0.8, 0.58] },
  bush: { rate: 2.6, tints: [[0.5, 0.62, 0.34], [0.42, 0.54, 0.3], [0.6, 0.68, 0.4], [0.38, 0.48, 0.28], [0.7, 0.68, 0.42]], dry: 0.08, fern: 0 },
  grass: { tint: [1.1, 1.0, 0.6], dry: [1.3, 1.1, 0.64], vary: 0.22, verge: 1.6, field: 0.55, band: 40, kinds: [['seed', 4], ['tuft', 3.5], ['tall', 0.9], ['weed', 0.8]] },
  rocks: 0.16, rockSet: ['boulder_moss', 'basalt_a', 'boulder_moss'], rockRgb: [1.5, 1.38, 1.18], logs: 0,   // [cc] sandstone-pale, fewer
};
// [isl] Sakura Pass: cedar-dark pine forest up the slopes, cherry trees in bloom in stands along the road, mossy boulders.
NATURE.sakura = {
  // [sak] pure stands (cedar-dark pines, cherry groves, mixed broadleaf), crisp edges between them, and no tree of one kind
  // inside the crown of another (spacing); nothing over or beside the tunnels (avoid)
  stands: [
    [-0.16, [['pine_a', 3], ['pine_b', 3], ['pine_c', 2]]],
    [0.3, [['cherry_a', 1.3], ['cherry_b', 1.3], ['cherry_big', 0.4]]],   // [assets] the three cherries of CherryBlossoms.blend (was the low-poly sakura_tree)
    [9, [['oak_big', 1.0], ['pine_a', 1.6], ['pine_b', 1]]],
  ],
  standJitter: 0.06, spacing: { cherry_a: 4.0, cherry_b: 3.8, cherry_big: 6.2, pine_a: 3.2, pine_b: 4.2, pine_c: 2.8, oak_big: 5 },
  avoid: (level, x, z) => { const tr = level.track, q = tr.project(x, z, -1, _pq); return (tr.tags || []).some((g) => g.tag === 'tunnel' && q.s > g.s0 - 16 && q.s < g.s1 + 16 && q.d < 30); },
  forest: { base: 0.42, mask: 0.4, near: 0.5, farT: 560, minNy: 0.6, steepNy: 0.5 }, lodK: 0.7, heavyAt: 1e9, treeBudget: 900000,   // [atmo] the cherries (9-19k tris) keep their real mesh out to the full range: they showed flat impostors from 30 m
  leafTint: { oak_big: [0.48, 0.66, 0.34] },
  saplings: [['pine_c', 2], ['sakura_tree', 1]],   // [assets] small low-poly cherries stay as saplings (cheap)
  bush: { rate: 0.9, tints: [[0.6, 0.74, 0.4], [0.5, 0.66, 0.34], [0.72, 0.78, 0.44]], dry: 0.1, fern: 0.8 },
  grass: { tint: [0.74, 0.9, 0.5], dry: [1.02, 0.96, 0.6], vary: 0.2, verge: 2.0, field: 0.5, band: 30, kinds: [['tuft', 5], ['tall', 2.4], ['weed', 1.4], ['seed', 1.6]] },
  rocks: 0.34, rockSet: ['boulder_moss', 'boulder_a', 'boulder_b'], logs: 0.4,
};
// [isl] Volcano Island: palm groves and broadleaf rainforest on the lower flanks (real meshes near, baked impostors far, as on
// the valley), tropical scrub and ferns, lush turf, half-buried basalt boulders. The forest stops at the ash line (biome.tree.line).
NATURE.island = {
  stands: [
    [-0.12, [['palm_coconut', 3], ['palm_green', 2.2]]],
    [0.3, [['palm_green', 2.5], ['oak_big', 1.6], ['palm_coconut', 1.6], ['oak', 0.8]]],
    [9, [['oak_big', 2.6], ['oak', 1.4], ['palm_green', 1.4], ['palm_coconut', 0.8]]],
  ],
  forest: { base: 0.09, mask: 0.3, near: 0.26, farT: 640, minNy: 0.66, steepNy: 0.55 }, lodK: 0.85, treeTop: 150, heavyAt: 3600, treeBudget: 1000000,   // [assets] the coconut palms (3.4k tris) keep the full mesh range: they were handed to their impostors at ~47 m, right beside the road (the pop-in)   // [assets] natural Hawaiian density (was base 0.3, mask 0.5, near 0.4): open grass and lava between loose groves, clear sightlines, and a smaller triangle load so the full-detail range stays wide (no near pop)
  leafTint: { oak_big: [0.42, 0.66, 0.3], oak: [0.5, 0.72, 0.36] },
  bush: { rate: 1.1, tints: [[0.5, 0.74, 0.34], [0.42, 0.66, 0.3], [0.6, 0.8, 0.4], [0.36, 0.58, 0.28]], dry: 0.05, fern: 1 },
  grass: { tint: [0.62, 0.92, 0.42], dry: [0.86, 0.94, 0.5], vary: 0.18, verge: 2.0, field: 0.6, band: 36, below: 160, above: 0.05, kinds: [['tuft', 5], ['tall', 3], ['weed', 1.4], ['seed', 1.2]] },
  rocks: 0.42, rockSet: ['lavarock', 'basalt_a', 'lavarock'], logs: 0,
  avoid: islandAvoid,   // [isl2] bare cinder round the climb, nothing on the jetty or on the open cliff-top edge (dress_island.js)
};
const xBand = (L) => Math.max(10, Math.min(36, L * 0.3));   // [fx] metres over which a tree mesh dissolves into its impostor (was 6: a visible pop at speed)
const FXDEF = {
  leaf: (lod, snow) => ({ wind: [0.2, 12, 0.03], transl: 0.8, snow: snow || 0, fade: [-2, -1, lod - xBand(lod), lod] }),   // [fx] long hand-over to the impostor
  bark: (lod, snow) => ({ wind: [0.2, 12, 0], snow: (snow || 0) * 0.5, fade: [-2, -1, lod - xBand(lod), lod] }),
};

// Prop parts for instancing. Materials are cloned per level load: the foliage effects (snow amount, LOD fade distances) are
// compiled into the material and differ per map and quality, while the prop cache in assets.js lives for the whole session.
// [cine] the library chevron (sg_chevron) and its mirror image for left-hand bends: null if the model is missing
async function chevronVariants(A, cache) {
  const parts = await source(A, 'sg_chevron', cache); if (!parts.length) return null;
  if (!cache.has('sg_chevron_m')) cache.set('sg_chevron_m', Promise.resolve(parts.map((p) => {
    const g = p.lods[0].geometry.clone(); g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
    if (g.index) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.index.needsUpdate = true; }
    else for (const key of Object.keys(g.attributes)) { const a = g.attributes[key], n = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < n; c++) { const t = a.array[(i + 1) * n + c]; a.array[(i + 1) * n + c] = a.array[(i + 2) * n + c]; a.array[(i + 2) * n + c] = t; } a.needsUpdate = true; }
    return { lods: [{ geometry: g }], material: p.material };
  })));
  return { right: 'sg_chevron', left: 'sg_chevron_m' };   // which way the model points is checked in-game: swap here if it reads backwards
}
async function source(A, name, cache) {
  if (!cache.has(name)) cache.set(name, A.loadPropMeshes(name).then((parts) => parts.map((p) => {
    const m = p.material.clone(); m.userData = {}; m.name = p.material.name;
    // [nat] leaf cards: fill the colour under the alpha edge (no pale fringe), once per texture per session
    if (m.map && (m.alphaTest > 0 || m.transparent)) { if (!BLED.has(m.map)) BLED.set(m.map, bleedTexture(m.map)); m.map = BLED.get(m.map); }
    // [isl] modelled (opaque) fronds, e.g. the palms: both faces, and no glossy glints that crawl from pixel to pixel at distance
    if (LEAF.test(m.name || '') && !(m.alphaTest > 0) && !m.transparent) { m.side = THREE.DoubleSide; m.roughness = Math.max(m.roughness ?? 1, 0.75); if (m.roughnessMap) m.roughnessMap = null; }
    return { lods: [{ geometry: p.geometry }], material: m };
  })).catch(() => []));
  return cache.get(name);
}

// advert faces: the user's banner art when present, otherwise drawn ones
const BANNERS = [
  ['DRIFT WORLD', 'TYRES · SMOKE · STYLE', '#0b0d12', '#ff3d2e'], ['KAIDO', 'PERFORMANCE PARTS', '#f2efe8', '#101216'], ['SKYREACH', 'MOUNTAIN SPRING WATER', '#12324a', '#e8f4ff'],
  ['REDLINE', 'RACING FUEL 102', '#c8102e', '#ffffff'], ['HARLAN', 'BUILT TO BURN RUBBER', '#16181c', '#ffb400'], ['VALDR', '1600 HP. NO APOLOGIES.', '#e9e6df', '#b0121c'],
];
function drawnBanner(i) {
  const [big, small, bg, fg] = BANNERS[i % BANNERS.length], c = document.createElement('canvas'); c.width = 1024; c.height = 424;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 424);
  g.fillStyle = fg; g.globalAlpha = 0.12; for (let k = -2; k < 12; k++) { g.beginPath(); g.moveTo(k * 110, 424); g.lineTo(k * 110 + 60, 424); g.lineTo(k * 110 + 260, 0); g.lineTo(k * 110 + 200, 0); g.fill(); }
  g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 900 190px "Arial Black", Impact, sans-serif'; let w = g.measureText(big).width; if (w > 900) g.font = `italic 900 ${Math.floor(190 * 900 / w)}px "Arial Black", Impact, sans-serif`;
  g.fillText(big, 512, 180); g.fillRect(140, 290, 744, 6);
  g.font = '700 46px Arial, sans-serif'; g.fillText(small, 512, 350);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function bannerTex(i) {
  const t = drawnBanner(i);
  new THREE.TextureLoader().load((import.meta.env && import.meta.env.DEV ? '/' : './') + 'drift/art/banner_' + (i % 6 + 1) + '.jpg', (img) => { t.image = img.image; t.needsUpdate = true; }, undefined, () => {});
  return t;
}

// ---- photo-scanned grass: a few crossed cards per instance, cut from the atlas in public/drift/tex/grass_cards.png
function cardGeo(cards, rng, { n = 3, spread = 0.3, scale = 1 } = {}) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const c = cards[Math.floor(rng.next() * cards.length)], h = c.height * scale * (0.8 + rng.next() * 0.4), w = h * c.aspect;
    const a = (i / n) * Math.PI + rng.next() * 0.6, ox = (rng.next() - 0.5) * spread, oz = (rng.next() - 0.5) * spread;
    const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, lx = (rng.next() - 0.5) * 0.25 * h, lz = (rng.next() - 0.5) * 0.25 * h;
    // lit like the ground it grows from (up normals on both faces), a touch darker at the root
    list.push({ a: [ox - dx, -0.03, oz - dz], b: [ox + dx, -0.03, oz + dz], c: [ox + dx + lx, h, oz + dz + lz], d: [ox - dx + lx, h, oz - dz + lz], uv: c.uv, nb: [0, 0.8, 0], nt: [0, 1, 0] });
  }
  return quadCards(list);
}
// Three layers: a thick verge right behind the barrier, meadow tufts thinning out over `band` metres in noise-shaped
// patches, and rings of tall grass around boulders. Colour runs from the map's green to its straw tone per patch.
async function buildGrass(level, A, rng, N, noise, rockSpots) {
  const G = N.grass; if (!G || !A.loadGrassCards) return;
  const tex = await A.loadGrassCards(); if (!tex) return;
  const C = A.GRASS_CARDS, strips = [C.strip_a, C.strip_b, C.strip_c], clumps = [C.clump_a, C.clump_b, C.clump_c, C.clump_d, C.clump_e], weeds = [C.weed_a, C.weed_b, C.weed_c, C.weed_d];
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.38, side: THREE.FrontSide, roughness: 0.9, metalness: 0 }); mat.name = 'grasscards';
  const V = 3, geo = { tuft: [], tall: [], weed: [], seed: [] };
  for (let v = 0; v < V; v++) {
    geo.tuft.push(cardGeo(strips, rng, { n: 3, spread: 0.5, scale: 1.25 }));
    geo.tall.push(cardGeo(strips, rng, { n: 4, spread: 0.7, scale: 2.2 }));
    geo.weed.push(cardGeo(weeds, rng, { n: 3, spread: 0.5, scale: 1.3 }));
    geo.seed.push(cardGeo(clumps, rng, { n: 3, spread: 0.35, scale: 1.3 }));
  }
  const { track: tr, terrain, def, scatter, road } = level, q = Math.min(1.3, level.q.scatter), D = 55 + 55 * q;
  const sA = tr.loop ? tr.s0 : 0, sB = tr.loop ? tr.s1 : tr.length;   // a closed lap is planted once: the copies at the join would double everything
  const fx = { wind: [0.055, 0.45, 0.012], transl: 0.8, solid: 0.25, fade: [-2, -1, D * 0.6, D], shrink: true }, opts = { range: D + 400, back: D + 400, dist: [0, D + 2], maxInst: 6000, cast: false, fx }, clearance = level.natClearanceK || level.natClearance || (() => Infinity), railOff = def.road.railOffset ?? 1.2;
  const col = new THREE.Color(), nrm = new THREE.Vector3(), rw0 = (s) => tr.val('rw', s);
  const one = (s, x, z, kind, scale, dryness) => {
    const cK = clearance(x, z, 18); if (cK < (G.minClear ?? 0.4)) return;   // never on the tarmac or the curbs of any leg of the course
    if (N.avoid && N.avoid(level, x, z)) return;   // [sak]
    if (cK < railOff + 0.5) { if (kind === 'tall' || kind === 'seed') kind = 'tuft'; scale = Math.min(scale, 0.8); }   // mown short between the road edge and the barrier
    const y = terrain.height(x, z); terrain.normal(x, z, nrm, 1.5); if (nrm.y < 0.7) return;
    if (G.below && y > G.below + (rng.next() - 0.5) * 16 && rng.next() > (G.above || 0)) return;
    const v = Math.floor(rng.next() * V), b = 1 - G.vary + rng.next() * G.vary * 2, d = Math.min(1, Math.max(0, dryness));
    col.setRGB((G.tint[0] + (G.dry[0] - G.tint[0]) * d) * b, (G.tint[1] + (G.dry[1] - G.tint[1]) * d) * b * (0.95 + rng.next() * 0.1), (G.tint[2] + (G.dry[2] - G.tint[2]) * d) * b);
    scatter.addRock('grass:' + kind + v, { lods: [{ geometry: geo[kind][v] }], material: mat }, s, x, y, z, rng.next() * 6.283, scale, col, nrm.clone(), 1, opts);
  };
  for (let s = sA; s < sB; s += 1.0) {
    const rw = tr.val('rw', s), h = tr.heading(s), rv = tr.val('river', s), rT = tr.val('riverT', s), ch = Math.cos(h), sh = Math.sin(h);
    for (const side of [-1, 1]) {
      const nV = G.verge * q * 2.0, nF = G.field * q * G.band * 0.5;
      const n = Math.floor(nV + rng.next()) + Math.floor(nF + rng.next());
      for (let k = 0; k < n; k++) {
        const verge = k < Math.floor(nV + 0.5), u = rng.next();
        const off = verge ? 0.7 + u * u * 5.5 : 5 + Math.pow(u, 1.5) * G.band;
        const t = side * (rw + off), ss = s + (rng.next() - 0.5) * 1.4;
        if (rv > 0.5 && Math.abs(t - rT) < rv + 0.8) continue;
        const x = tr.x(ss) - ch * t, z = tr.z(ss) + sh * t, pn = noise(x * 0.045, z * 0.045), pn2 = noise(x * 0.011 + 40, z * 0.011);
        if (!verge && pn < -0.25 + off / G.band * 0.5) continue;   // meadow grows in patches, thinner far from the road
        const kind = verge ? pick(G.kinds, rng.next()) : (pn > 0.35 ? (rng.next() < 0.6 ? 'tall' : 'seed') : pick(G.kinds, rng.next()));
        one(ss, x, z, kind, (verge ? 0.75 : 0.9) + rng.next() * 0.75, 0.5 + pn2 * 0.9 + (rng.next() - 0.5) * 0.3);
      }
    }
  }
  for (let s = sA; s < sB; s += 1.2) {                         // reeds and tall grass along the river bank
    const rv = tr.val('river', s); if (rv <= 0.5) continue;
    const rT = tr.val('riverT', s), h = tr.heading(s);
    for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
      if (rng.next() > 0.6 * q) continue;
      const t = rT + side * (rv + 0.5 + rng.next() * rng.next() * 6), x = tr.x(s) - Math.cos(h) * t, z = tr.z(s) + Math.sin(h) * t;
      if (level.waterY && terrain.height(x, z) < level.waterY(x, z, s) + 0.05) continue;
      if (Math.abs(t) < rw0(s) + 0.6) continue;
      one(s, x, z, rng.next() < 0.75 ? 'tall' : 'seed', 1.2 + rng.next() * 1.1, 0.15 + rng.next() * 0.35);
    }
  }
  for (const r of rockSpots) for (let k = 0, n = 4 + Math.floor(r.r * 5); k < n; k++) {   // grass grows up against half-buried rocks
    const a = rng.next() * 6.283, d = r.r * (0.85 + rng.next() * 0.5);
    one(r.s, r.x + Math.cos(a) * d, r.z + Math.sin(a) * d, rng.next() < 0.6 ? 'tall' : 'seed', 0.8 + rng.next() * 0.7, 0.4 + rng.next() * 0.4);
  }
}

// ---- optional photo cut-outs (public/drift/art/plant_<name>.png, transparent): crossed billboards, real height in metres
const CUTOUTS = {
  valley: [['bush_green', 1.7, 5], ['bush_autumn', 1.9, 2], ['fern', 0.7, 4], ['wildflowers', 0.6, 2]],
  heights: [['bush_snow', 1.4, 4], ['pine_snow', 9, 3], ['dry_bush', 1.1, 2]],
  redrock: [['sagebrush', 1.0, 6], ['cactus', 4.2, 1.2], ['dry_bush', 1.2, 3], ['yucca', 1.5, 1.5]],
};
function loadCutout(name) {
  return new Promise((res) => new THREE.TextureLoader().load((import.meta.env && import.meta.env.DEV ? '/' : './') + 'drift/art/plant_' + name + '.png', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, () => res(null)));
}
async function buildCutouts(level, rng) {
  const list = CUTOUTS[level.def.id]; if (!list) return;
  const { track: tr, terrain, def, scatter } = level, railOff = def.road.railOffset ?? 1.2, ready = [];
  const sA = tr.loop ? tr.s0 : 0, sB = tr.loop ? tr.s1 : tr.length;
  for (const [name, height, weight] of list) {
    const tex = await loadCutout(name); if (!tex) continue;
    const asp = tex.image.width / tex.image.height, w = height * asp, g = new THREE.BufferGeometry(), pos = [], uv = [], nor = [], idx = [];
    for (let i = 0; i < 2; i++) { const a = i * Math.PI / 2, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, b = pos.length / 3; pos.push(-dx, -0.03 * height, -dz, dx, -0.03 * height, dz, dx, height, dz, -dx, height, -dz); uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let k = 0; k < 4; k++) nor.push(0, 1, 0); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 }); mat.name = 'cutout:' + name;
    ready.push([{ lods: [{ geometry: g }], material: mat, name, tall: height > 3 }, weight]);
  }
  if (!ready.length) return;
  const nrm = new THREE.Vector3(), col = new THREE.Color();
  for (let s = sA; s < sB; s += 3.2) for (const side of [-1, 1]) {
    if (rng.next() > 0.55 * Math.min(1.2, level.q.scatter)) continue;
    const src = pick(ready, rng.next()), u = rng.next(), t = side * (tr.val('rw', s) + railOff + (src.tall ? 5 : 1.4) + u * u * 30);
    if (tr.val('river', s) > 0.5 && Math.abs(t - tr.val('riverT', s)) < tr.val('river', s) + 1.5) continue;
    const h = tr.heading(s), x = tr.x(s) - Math.cos(h) * t, z = tr.z(s) + Math.sin(h) * t;
    terrain.normal(x, z, nrm, 2); if (nrm.y < 0.72 || (level.natClearance && level.natClearance(x, z, 24) < railOff + (src.tall ? 3.5 : 0.5))) continue;
    scatter.addRock('cut:' + src.name, src, s, x, terrain.height(x, z), z, rng.next() * 6.283, 0.75 + rng.next() * 0.6, col.setScalar(0.85 + rng.next() * 0.25), null, 0, { range: src.tall ? 600 : 320, cast: src.tall });
  }
}

export async function dressRoadside(level, A, progress) {
  const { track: tr, terrain, def, road, scatter } = level, id = def.id;
  const rng = new RNG(id.length * 131 + 7), SRC = new Map();
  const range = Math.min(level.q.treeDist, 760), s0 = tr.s0, s1 = tr.s1;
  const white = (v = 1) => _c.setScalar(v);
  const railT = (s) => tr.val('rw', s) + (def.road.railOffset ?? 1.2);
  const inRiver = (s, t) => tr.val('river', s) > 0.5 && Math.abs(t - tr.val('riverT', s)) < tr.val('river', s) + 2.5;
  // opts: y, sink, tint (brightness), rgb, range, back, cast, sy, and [nat] fx (object or (isLeaf) => object), dist [min, max], rot, tag
  const railOff = def.road.railOffset ?? 1.2, guard = !!NATURE[id], sA = tr.loop ? tr.s0 : 0, sB = tr.loop ? tr.s1 : tr.length;
  const clearance = guard ? makeClearance(tr) : () => Infinity;      // [nat] distance beyond the road edge, against EVERY leg of the course
  level.natClearance = clearance;
  const kerbAt = road && road.kerbW ? (s) => { const i = Math.min(road.kerbW[0].length - 1, Math.max(0, Math.round(s / tr.ds))); return Math.max(road.kerbW[0][i], road.kerbW[1][i]); } : null;
  level.natClearanceK = guard && kerbAt ? makeClearance(tr, 4, 20, kerbAt) : clearance;   // same, measured from the outer edge of the curbs
  // On the nature maps every prop must sit beyond the barrier of every leg (opts.clear = metres beyond the road edge, default
  // just behind the rail): returns false (nothing placed) otherwise.
  const put = async (name, s, x, z, yaw, scale, opts = {}) => {
    if (guard && clearance(x, z, (opts.clear ?? railOff + 0.3) + 16) < (opts.clear ?? railOff + 0.3)) return false;
    const parts = await source(A, name, SRC); if (!parts.length) return false;
    if (opts.dry) return true;                                     // [lead] placement checked only; the caller draws it (bendable posts)
    const y = (opts.y ?? terrain.height(x, z)) - (opts.sink ?? 0);
    const tc = (N && N.leafTint && N.leafTint[name]) || LEAF_TINT[name], tv = opts.tint ?? 1, rgb = opts.rgb;   // [isl] N.leafTint: a map's own foliage colour
    parts.forEach((src, i) => {
      const leaf = LEAF.test(src.material.name || ''), fx = typeof opts.fx === 'function' ? opts.fx(leaf) : (opts.fx || null);
      scatter.addRock('prop:' + name + ':' + i + (opts.tag || ''), src, s, x, y, z, yaw, scale, tc && leaf ? _c.setRGB(tc[0] * tv, tc[1] * tv, tc[2] * tv) : rgb ? _c.setRGB(rgb[0] * tv, rgb[1] * tv, rgb[2] * tv) : white(tv), null, 0,
        { range: opts.range ?? range, back: opts.back, cast: opts.cast ?? true, sy: opts.sy ?? 1, fx, dist: opts.dist, rot: opts.rot, maxInst: opts.maxInst });
    });
    return true;
  };
  const at = (s, t) => { const h = tr.heading(s); return { x: tr.x(s) - Math.cos(h) * t, z: tr.z(s) + Math.sin(h) * t, h }; };
  const solids = level.solids;

  // ================================================================ [nat] planting for the nature maps
  const N = NATURE[id], simplex = new Simplex(id.length * 17 + 3), noise = (x, z) => simplex.noise2(x, z);
  const q = level.q.scatter, lod = Math.round(Math.max(70, Math.min(240, 60 + 110 * q)) * ((N && N.lodK) || 1)), rockSpots = [];
  const inside = makeInside(tr);                                     // closed circuits keep their infield open
  const lodH = Math.round(Math.max(50, lod * 0.5));                  // heavy scans (the broadleaf oaks, 1.9-2.9k triangles) hand over to their impostor earlier
  const heavy = (name) => { const i = A.propInfo && A.propInfo(name); return !!i && i.tris > ((N && N.heavyAt) || 1800); };   // [assets] N.heavyAt: maps whose main trees should keep the full mesh range
  const treeFxFor = (L) => (leaf) => (leaf ? FXDEF.leaf(L, N && N.snow) : FXDEF.bark(L, N && N.snow));
  const treeFx = treeFxFor(lod), treeFxH = treeFxFor(lodH);
  const wide = { range: 1e7, back: 1e7, maxInst: 900 };             // tree meshes: picked by true camera distance from the whole map
  if (N && N.stands) {
    // ---- forest: real meshes within `lod` metres of the camera, baked impostors of the same trees beyond and on the far slopes
    const names = [...new Set(N.stands.flatMap(([, l]) => l.map(([n]) => n)))], entries = [];
    for (const n of names) {
      const parts = await source(A, n, SRC); if (!parts.length) continue;
      const lt = (N.leafTint && N.leafTint[n]) || LEAF_TINT[n];   // [isl]
      entries.push({ name: n, parts: parts.map((p) => ({ geometry: p.lods[0].geometry, material: p.material })), tints: parts.map((p) => (LEAF.test(p.material.name || '') && lt ? new THREE.Color(...lt) : null)),
        leaf: parts.map((p) => LEAF.test(p.material.name || '')), crown: parts.filter((p) => LEAF.test(p.material.name || '')).map((p) => crownOf(p.lods[0].geometry)).find(Boolean) || null });   // [atmo] the leaf shader's crown shading, baked
    }
    let imp = null;
    try { imp = bakeImpostors(level.renderer.gl, entries, { snow: N.snow || 0 }); } catch (e) { console.warn('[nat] impostor bake failed', e); }
    const impMat = () => { const m = new THREE.MeshStandardMaterial({ map: imp.texture, alphaTest: 0.42, side: THREE.FrontSide, roughness: 0.95, metalness: 0 }); m.name = 'impostor'; m.userData.natNrm = imp.normal; return m; };
    const impM = imp && impMat(), impH = imp && impMat(), impGeo = {};
    if (imp) for (const n of Object.keys(imp.cells)) impGeo[n] = { lods: [{ geometry: crossGeo(imp.cells[n]) }] };
    const F = N.forest, treeRange = level.q.treeDist, nearT = 105, dens = Math.min(1.25, 0.55 + 0.45 * q), IMPK = 1.0, IMPK_PINE = 1.0, IMPK_BLOSSOM = 0.9;   // [atmo] lit per pixel from the baked normal atlas now (was 1.25 / x1.15 to make up for the flat card normals); the blossom cards read a little lighter than the open crowns they stand for
    const fxImp = (L) => ({ wind: [0.2, 12, 0], transl: 0.8, nmap: true, solid: 0.06, fade: [L - xBand(L) - 9, L - xBand(L) - 4, treeRange * 0.86, treeRange] });   // the impostor is already solid behind the mesh while the mesh dissolves (L-10..L)
    const recs = [], spGrid = new Map();
    const standOf = (x, z) => { const v = noise(x * 0.0045 + 9, z * 0.0045) + (rng.next() - 0.5) * (N.standJitter ?? 0.3); for (const [th, list] of N.stands) if (v < th) return list; return N.stands[N.stands.length - 1][1]; };
    const tree = async (ss, tt, far) => {
      const a = Math.abs(tt), rt = railT(ss);
      if (a < rt + 3.5 || inRiver(ss, tt)) return;
      const p = at(ss, tt), f = terrain.mask(p.x, p.z, 1), cl = noise(p.x * 0.012 + 31, p.z * 0.012);
      let prob = (F.base + F.mask * f) * Math.min(1, Math.max(0, (cl + 0.5) / 0.6));
      if (a < rt + 24) prob = Math.max(prob, F.near);               // a loose line of trees close to the road
      if (rng.next() > prob * dens) return;
      const cr = clearance(p.x, p.z, 40); if (cr < (N.keepOut ?? railOff + 3.3) || (N.noInfield && inside(p.x, p.z))) return;   // off every leg of the road, trunk well behind the barrier
      terrain.normal(p.x, p.z, _n, 5);
      if (_n.y < (far ? F.steepNy : F.minNy) || (far && _n.y < F.minNy && rng.next() > (_n.y - F.steepNy) / (F.minNy - F.steepNy) * 0.8 + 0.1)) return;   // cliffs stay bare; steep slopes carry a few clinging trees
      if (far) { terrain.normal(p.x, p.z, _n, 18); if (_n.y < 0.62 && rng.next() > 0.22) return; }   // a ledge on a rock wall carries the odd tree, not a hedge
      const y = terrain.height(p.x, p.z);
      if (N.treeTop && y > N.treeTop + noise(p.x * 0.006, p.z * 0.006) * 45) return;   // [isl] the forest stops below the bare ash slopes
      if (level.waterY && y < level.waterY(p.x, p.z, ss) + 0.4) return;
      const name = pick(standOf(p.x, p.z), rng.next()), sc = 0.62 + rng.next() * 0.52, tv = 0.82 + rng.next() * 0.3, yaw = rng.next() * 6.283, sy = 0.92 + rng.next() * 0.18;
      if (N.avoid && N.avoid(level, p.x, p.z)) return;                                                      // [sak]
      if (N.spacing) {                                                                                        // [sak] crowns of different kinds never interpenetrate
        const r = (N.spacing[name] || 3.5) * sc, gx = Math.floor(p.x / 10), gz = Math.floor(p.z / 10);
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of spGrid.get((gx + i) + ',' + (gz + j)) || []) { const d = Math.hypot(o.x - p.x, o.z - p.z), need = (o.r + r) * (o.name === name ? 0.55 : 1.0); if (d < need) return; }
        const key = gx + ',' + gz; if (!spGrid.has(key)) spGrid.set(key, []); spGrid.get(key).push({ x: p.x, z: p.z, r, name });
      }
      recs.push({ name, ss, x: p.x, y, z: p.z, yaw, sc, tv, sy });
      if (cr < railOff + 8) solids.push({ x: p.x, z: p.z, r: 0.35 * sc });
    };
    const gF = 7.5 / Math.sqrt(Math.min(1.3, Math.max(0.4, q)));     // fine enough to find the ledges on the walls
    for (let s = sA; s < sB; s += 8) for (let t = -nearT; t <= nearT; t += 8) await tree(s + (rng.next() - 0.5) * 8, t + (rng.next() - 0.5) * 8, false);
    for (let s = sA; s < sB; s += gF) {
      const T = Math.min(tr.val('w', s) + tr.val('run', s) * 1.3 + 260, F.farT);   // up the walls and along the rim: the skyline
      for (let t = nearT + gF * 0.5; t <= T; t += gF) for (const side of [-1, 1]) await tree(s + (rng.next() - 0.5) * gF, side * (t + (rng.next() - 0.5) * gF), true);
    }
      // Triangle budget: the mesh range shrinks until the densest spot on the course fits (tracks get redesigned, forests differ).
    const triOf = (n) => { const i = A.propInfo && A.propInfo(n); return i ? i.tris : 1500; };
    const B = ((N && N.treeBudget) || 430000) * Math.min(1.3, Math.max(0.35, q)); let worst = 0;   // [assets] N.treeBudget per map
    for (let s = sA; s < sB; s += 60) { const fx = tr.x(s), fz = tr.z(s); let sum = 0; for (const r of recs) { const L = heavy(r.name) ? lodH : lod, dx = r.x - fx, dz = r.z - fz; if (dx * dx + dz * dz < L * L) sum += triOf(r.name); } if (sum > worst) worst = sum; }
    const kB = worst > B ? Math.max(0.42, Math.sqrt(B / worst)) : 1, lodT = Math.round(lod * kB), lodHT = Math.round(Math.max(40, lodH * kB));
    const fxT = treeFxFor(lodT), fxTH = treeFxFor(lodHT);
    level.natForest = { trees: recs.length, worstTris: Math.round(worst), meshRange: lodT, meshRangeHeavy: lodHT };
    // every tree exists twice: the real mesh inside the mesh range of the camera, its baked impostor beyond (handed over in the shader)
    for (const r of recs) {
      const hv = heavy(r.name), L = hv ? lodHT : lodT, sink = (r.name.startsWith('pine') ? 1.0 : 0.25) * r.sc;   // the scanned pines flare out at the root: bury the flare
      await put(r.name, r.ss, r.x, r.z, r.yaw, r.sc, { y: r.y, sink, tint: r.tv, sy: r.sy, ...wide, dist: [0, L + 26], fx: hv ? fxTH : fxT, clear: railOff + 3.3 });
      if (imp && impGeo[r.name]) scatter.addRock('imp:' + r.name, { ...impGeo[r.name], material: hv ? impH : impM }, r.ss, r.x, r.y - sink, r.z, r.yaw, r.sc, white(r.tv * IMPK * (r.name.startsWith('pine') ? IMPK_PINE : r.name.startsWith('cherry') ? IMPK_BLOSSOM : 1)), null, 0,
        { range: 1e7, back: 1e7, cast: false, sy: r.sy, fx: fxImp(L), dist: [L - 62, treeRange + 10] });
    }
  }
  if (N && (N.bush || N.saplings)) {
    // ---- undergrowth between the grass and the trees: bushes in clumps, ferns near the road, saplings
    const B = N.bush, D = Math.min(lod + 60, 230), o = { range: D + 400, back: D + 400, dist: [0, D + 2], maxInst: 3000 };
    const fxB = { wind: [0.05, 1.0, 0.012], transl: 0.5, snow: (B && B.snow) || 0, fade: [-2, -1, D * 0.75, D], shrink: true };
    const fxFern = { wind: [0.03, 0.3, 0.008], transl: 0.6, fade: [-2, -1, 55, 75], shrink: true };
    for (let s = sA; s < sB; s += 2.2) for (const side of [-1, 1]) {
      const u = rng.next(), off = 1.6 + Math.pow(u, 1.5) * 46, ss = s + (rng.next() - 0.5) * 2.2, tt = side * (railT(ss) + off);
      if (inRiver(ss, tt)) continue;
      const p = at(ss, tt), cl = noise(p.x * 0.03 + 77, p.z * 0.03), f = terrain.mask(p.x, p.z, 1);
      if (N.noInfield && inside(p.x, p.z)) continue;
      if (N.avoid && N.avoid(level, p.x, p.z)) continue;   // [sak]
      if (rng.next() > (0.2 + 0.5 * Math.max(0, cl) + 0.3 * f) * q * (B ? B.rate : 0.5)) continue;
      terrain.normal(p.x, p.z, _n, 2.5); if (_n.y < 0.68) continue; if (N.treeTop && terrain.height(p.x, p.z) > N.treeTop + 25) continue;
      const r = rng.next(), tv = 0.82 + rng.next() * 0.32;
      if (B && r < 0.6) {
        const sc = 0.5 + rng.next() * rng.next() * 1.5;
        await put(B.dry && rng.next() < B.dry ? 'bush_dry' : 'bush', ss, p.x, p.z, rng.next() * 6.283, sc, { sink: 0.14 * sc, rgb: B.tints[Math.floor(rng.next() * B.tints.length)], tint: tv, sy: 0.8 + rng.next() * 0.4, ...o, fx: fxB, clear: N.bushClear });
      } else if (B && B.fern && r < 0.6 + 0.22 * B.fern && off < 24 && q >= 0.9) {
        await put(rng.next() < 0.5 ? 'fern' : 'fern_b', ss, p.x, p.z, rng.next() * 6.283, 1.3 + rng.next() * 1.1, { sink: 0.02, tint: tv, rgb: [0.8, 0.9, 0.6], range: 480, back: 480, dist: [0, 77], maxInst: 600, cast: false, fx: fxFern });
      } else if (N.saplings) {
        const name = pick(N.saplings, rng.next()), sc = 0.15 + rng.next() * 0.22;
        await put(name, ss, p.x, p.z, rng.next() * 6.283, sc, { sink: (name.startsWith('pine') ? 1.0 : 0.2) * sc, tint: tv, sy: 0.85 + rng.next() * 0.3, tag: 'sap', range: 600, back: 600, maxInst: 600, dist: [0, Math.min(lod, 170)], fx: treeFx });
      }
    }
  }
  // ---- boulders, half buried, each with a couple of chips beside it (grass is planted around them in buildGrass)
  if (N && N.rocks) {
    const names = N.rockSet || ['boulder_a', 'boulder_b', 'boulder_c'], fxR = N.snow ? { snow: 0.75 } : null;
    for (let s = s0 - 30; s < s1 + 60; s += 6) {
      if (rng.next() > N.rocks) continue;
      const side = rng.next() < 0.5 ? -1 : 1, tt = side * (railT(s) + 2.2 + rng.next() * rng.next() * 30);
      if (inRiver(s, tt)) continue;
      const p = at(s, tt), sc = 0.5 + rng.next() * rng.next() * 1.9, tv = 0.85 + rng.next() * 0.25;
      if (!(await put(names[Math.floor(rng.next() * 3)], s, p.x, p.z, rng.next() * 6.283, sc, { sink: 0.36 * sc, tint: tv, rgb: N.rockRgb, range: 420, fx: fxR, clear: railOff + 0.4 + 1.2 * sc }))) continue;
      rockSpots.push({ s, x: p.x, z: p.z, r: 1.15 * sc });
      for (let k = 0, n = Math.floor(rng.next() * 3.2); k < n; k++) { const a = rng.next() * 6.283, d = sc * (1.3 + rng.next() * 1.4), c = sc * (0.14 + rng.next() * 0.22); await put(names[Math.floor(rng.next() * 3)], s, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, rng.next() * 6.283, c, { sink: 0.3 * c, tint: tv, rgb: N.rockRgb, range: 420, fx: fxR, cast: false }); }
    }
  }
  // ---- dead wood: fallen trunks under the trees
  if (N && N.logs) {
    const parts = await source(A, 'pine_c', SRC), trunk = parts.find((p) => !LEAF.test(p.material.name || ''));
    if (trunk) {
      const logSrc = { lods: trunk.lods, material: trunk.material.clone() }, lay = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.04);
      logSrc.material.name = 'log';
      for (let s = s0; s < s1; s += 12) {
        if (rng.next() > N.logs * Math.min(1.2, q)) continue;
        const side = rng.next() < 0.5 ? -1 : 1, tt = side * (railT(s) + 5 + rng.next() * 34); if (inRiver(s, tt)) continue;
        const p = at(s, tt); terrain.normal(p.x, p.z, _n, 4); if (_n.y < 0.82 || clearance(p.x, p.z, 30) < railOff + 3.5) continue;
        const sc = 0.45 + rng.next() * 0.4;
        scatter.addRock('log', logSrc, s, p.x, terrain.height(p.x, p.z) + 0.12 * sc, p.z, rng.next() * 6.283, sc, white(0.7 + rng.next() * 0.25), null, 0, { range: 600, back: 600, maxInst: 200, dist: [0, lod], rot: lay, fx: { snow: (N.snow || 0) * 0.8, fade: [-2, -1, lod - 34, lod], shrink: true } });
      }
    }
  }
  // ---- [rr] canyon-country scrub: big sagebrush and blackbrush (Poly Haven rooibos scan, silver / dark tints) spaced out
  // over the pavement, dead brush, yucca rosettes, and low pinyon / juniper on the level treads. [imp] The sagebrush and dead
  // brush are now the user's dried-sagebrush clumps (rr_sagebrush), with the odd young cactus near the road; the saguaros and
  // junipers themselves are planted as trees (NATURE.redrock.stands: meshes near, impostors far).
  if (id === 'redrock') {
    const D = 250, o = { range: D + 400, back: D + 400, dist: [0, D + 2], maxInst: 3000 }, fxS = { wind: [0.03, 1.0, 0.01], transl: 0.2, fade: [-2, -1, D * 0.75, D], shrink: true }, fxC = { fade: [-2, -1, D * 0.75, D], shrink: true };
    const oS = { ...o, dist: [0, 150], maxInst: 2500 }, fxSS = { ...fxS, fade: [-2, -1, 115, 150] };   // [imp] the sagebrush clumps (1.1k tris) only out to 150 m
    const plants = [['sage', 5], ['ephedra', 3], ['ephedra_lo', 2.4], ['black', 2.2], ['dead', 1.6], ['yucca', 1.1], ['cyoung', 0.22], ['corgan', 0.12]];   // [imp] + young cacti
    for (let s = sA; s < sB; s += 2.0) for (const side of [-1, 1]) for (let rep2 = 0; rep2 < 2; rep2++) {
      const u = rng.next(), kind = pick(plants, rng.next());
      const ss = s + (rng.next() - 0.5) * 2, tt = side * (railT(ss) + 1.2 + Math.pow(u, 1.4) * 64), p = at(ss, tt);
      const cl = noise(p.x * 0.022 + 5, p.z * 0.022);                // scrub thickens where run-off gathers, thins on the bare pavement
      if (rng.next() > (0.16 + 0.6 * Math.max(0, cl + 0.2)) * Math.min(1.25, q)) continue;
      terrain.normal(p.x, p.z, _n, 2); if (_n.y < 0.8) continue;
      const tv = 0.85 + rng.next() * 0.25, yaw = rng.next() * 6.283;
      if (kind === 'sage') { const sc = 0.7 + rng.next() * 0.7; if (rng.next() < 0.35) { await put('bush_dry', ss, p.x, p.z, yaw, 0.4 + rng.next() * 0.55, { sink: 0.06, rgb: [0.68, 0.74, 0.62], tint: tv, sy: 0.65 + rng.next() * 0.3, ...o, fx: fxS }); continue; }   // a share stays the cheap card bush (seen to D)
        await put('rr_sagebrush', ss, p.x, p.z, yaw, sc, { sink: 0.04 * sc, rgb: [0.78, 0.86, 0.74], tint: tv, sy: 0.75 + rng.next() * 0.35, ...oS, cast: sc > 1.1, fx: fxSS }); }   // [imp] the user's sagebrush, pulled toward its silver-green
      else if (kind === 'ephedra') { const sc = 0.7 + rng.next() * 0.5; await put('rr_sage', ss, p.x, p.z, yaw, sc, { sink: 0.06 * sc, rgb: [0.95, 1.0, 0.88], tint: tv, sy: 0.7 + rng.next() * 0.3, ...o, cast: false, fx: fxS }); }
      else if (kind === 'ephedra_lo') { const sc = 0.55 + rng.next() * 0.45; await put('rr_sage_lo', ss, p.x, p.z, yaw, sc, { sink: 0.04 * sc, rgb: [0.9, 0.94, 0.82], tint: tv, sy: 0.7 + rng.next() * 0.3, ...o, cast: false, fx: fxS }); }
      else if (kind === 'black') { const sc = 0.35 + rng.next() * 0.35; await put('bush_dry', ss, p.x, p.z, yaw, sc, { sink: 0.06 * sc, rgb: [0.46, 0.43, 0.37], tint: tv, sy: 0.6 + rng.next() * 0.3, ...o, fx: fxS }); }
      else if (kind === 'dead') { const sc = 0.55 + rng.next() * 0.5; await put('rr_sagebrush', ss, p.x, p.z, yaw, sc, { sink: 0.02, rgb: [1.05, 0.95, 0.86], tint: tv, sy: 0.7 + rng.next() * 0.3, ...oS, cast: false, fx: fxSS }); }   // [imp] dried sagebrush as it comes
      else if (kind === 'cyoung' || kind === 'corgan') { if (Math.abs(tt) < railT(ss) + 4) continue; const sc = 0.6 + rng.next() * 0.6; await put(kind === 'cyoung' ? 'cactus_young' : 'cactus_organ', ss, p.x, p.z, yaw, sc, { sink: (kind === 'corgan' ? 0.18 : 0.05) * sc, tint: tv, ...o, fx: fxC, clear: railOff + 3 }); }   // [imp] young cacti, a step back from the barrier
      else await put('agave', ss, p.x, p.z, yaw, 0.45 + rng.next() * 0.5, { sink: 0.02, rgb: [0.82, 0.92, 0.7], tint: tv, ...o, fx: fxC });
    }
    // pinyon / juniper: small dark conifers (pine_c at a third of its size) alone or in twos on the flat treads
    for (let s = sA; s < sB; s += 9) for (const side of [-1, 1]) {
      if (rng.next() > 0.12 * Math.min(1.2, q)) continue;   // [imp] fewer: the junipers are real now (NATURE.redrock.stands), these are the pinyons among them
      const tt = side * (railT(s) + 6 + Math.pow(rng.next(), 0.8) * 150), p = at(s, tt);
      terrain.normal(p.x, p.z, _n, 3); if (_n.y < 0.93) continue;
      for (let k = 0, n = rng.next() < 0.3 ? 2 : 1; k < n; k++) {
        const a = rng.next() * 6.283, d = k * (2.5 + rng.next() * 3), sc = 0.24 + rng.next() * 0.16;
        await put('pine_c', s, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, rng.next() * 6.283, sc, { sink: 0.15, rgb: [0.62, 0.66, 0.5], tint: 0.8 + rng.next() * 0.25, sy: 0.55 + rng.next() * 0.25, range: 700, back: 700, clear: railOff + 3, fx: treeFx });
      }
    }
    // talus: blocks fallen from each riser lie in a fan at its foot (found by walking out from the road until the ground steepens)
    const tal = ['redrock_a', 'boulder_a', 'boulder_b', 'boulder_c'];
    for (let s = sA; s < sB; s += 11) for (const side of [-1, 1]) {
      let prevY = null;
      for (let t = railT(s) + 5; t < railT(s) + 120; t += 3) {
        const p = at(s, t * side); terrain.normal(p.x, p.z, _n, 1.5);
        if (_n.y > 0.8) { prevY = p; continue; }
        if (!prevY || rng.next() > 0.7) break;
        for (let k = 0, n = 1 + Math.floor(rng.next() * 3); k < n; k++) {
          const a = rng.next() * 6.283, d = rng.next() * 7, x = prevY.x + Math.cos(a) * d, z = prevY.z + Math.sin(a) * d, big = rng.next() < 0.25;
          terrain.normal(x, z, _n, 1.5); if (_n.y < 0.75) continue;
          const nm = big ? 'redrock_a' : tal[1 + Math.floor(rng.next() * 3)], sc = big ? 0.14 + rng.next() * 0.22 : 0.25 + rng.next() * rng.next() * 0.9;
          await put(nm, s, x, z, rng.next() * 6.283, sc, { sink: 0.3 * sc, rgb: big ? null : [1.3, 0.82, 0.62], tint: 0.8 + rng.next() * 0.3, range: 520, back: 520, cast: big, clear: railOff + 1 + 3 * sc, tag: 'talus', ...(big ? {} : { dist: [0, 230], maxInst: 600, fx: { fade: [-2, -1, 190, 230], shrink: true } }) });
        }
        break;
      }
    }
    const chips = ['boulder_a', 'boulder_b', 'boulder_c'];
    for (let s = s0 - 40; s < s1 + 60; s += 2.4) {
      if (rng.next() > 0.55) continue;
      const side = rng.next() < 0.5 ? -1 : 1, p = at(s, side * (railT(s) + 1.3 + rng.next() * rng.next() * 16)), sc = 0.06 + rng.next() * rng.next() * 0.34;
      await put(chips[Math.floor(rng.next() * 3)], s, p.x, p.z, rng.next() * 6.283, sc, { sink: 0.3 * sc, rgb: [1.3, 0.82, 0.62], tint: 0.8 + rng.next() * 0.3, range: 520, back: 520, dist: [0, 110], maxInst: 400, cast: false, tag: 'scree', fx: { fade: [-2, -1, 85, 110], shrink: true } });
    }
  }
  progress && progress(0.78, 'Dressing the roadside');
  if (N) await buildGrass(level, A, rng, N, noise, rockSpots);
  await buildCutouts(level, rng);

  if (id === 'redrock') {
    for (let s = s0 - 60; s < s1 + 80; s += 6) {
      const side = rng.next() < 0.5 ? -1 : 1, r = rng.next();
      if (r < 0.34) {                                                // fallen blocks at the foot of the walls
        const p = at(s, side * (railT(s) + 2.6 + rng.next() * 5)), sc = 0.22 + rng.next() * 0.3;
        terrain.normal(p.x, p.z, _n, 3); if (_n.y < 0.8) continue;
        await put('redrock_a', s, p.x, p.z, rng.next() * 6.283, sc, { sink: 0.35 * sc, tint: 0.9 + rng.next() * 0.2, range: 520, clear: railOff + 0.4 + 4.2 * sc });
      } else if (r < 0.42) {                                         // spires and buttes standing off the road
        const p = at(s, side * (railT(s) + 16 + rng.next() * 60)), sc = 0.8 + rng.next() * 1.5;
        terrain.normal(p.x, p.z, _n, 6); if (_n.y < 0.85) continue;
        const r4 = 5 * sc, hs = [[r4, 0], [-r4, 0], [0, r4], [0, -r4]].map(([dx, dz]) => terrain.height(p.x + dx, p.z + dz));   // [rr] only on a level tread, never hung on a riser
        if (Math.max(...hs) - Math.min(...hs) > 1.6 * sc) continue;
        await put(rng.next() < 0.55 ? 'redrock_b' : 'redrock_c', s, p.x, p.z, rng.next() * 6.283, sc, { sink: 1.2 * sc, tint: 0.92 + rng.next() * 0.16, clear: railOff + 2 + 9 * sc });
      }
    }
  }
  if (id === 'redrock' && A.propInfo && A.propInfo('arch_longbow')) await redrockArches(level, A, at, clearance, railOff);   // [new2] [rr]

  // ---------------------------------------------------------------- lines of things along the road
  const along = async (name, { from = s0 - 20, to = s1 + 40, step, t, yaw = 0, keep = () => true, solid = 0, sink = 0, scale = 1, rangeM = 520, rec = null, clearM = 0.8 }) => {
    for (let s = from; s < to; s += step) {
      if (!keep(s)) continue;
      const tt = typeof t === 'function' ? t(s) : t; if (inRiver(s, tt)) continue;
      const p = at(s, tt);
      const yw = p.h + (typeof yaw === 'function' ? yaw(s) : yaw);
      if (!(await put(name, s, p.x, p.z, yw, scale, { sink, range: rangeM, clear: railOff + clearM }))) continue;
      if (rec) rec.push({ x: p.x, y: terrain.height(p.x, p.z) - sink, z: p.z, yaw: yw });
      if (solid) solids.push({ x: p.x, z: p.z, r: solid });
    }
  };
  const straight = (s) => Math.abs(tr.curvature(s)) < 0.004, poles = [];
  if (id === 'valley') {
    // timber fence on the hill side of the straights, wooden lamp poles on the river side
    await along('fence_timber', { clearM: 2.2, step: 5, t: (s) => -(railT(s) + 5.5), yaw: Math.PI / 2, keep: (s) => straight(s) && Math.sin(s * 0.011) > -0.2, sink: 0.05 });
    await along('lamp_wood', { step: 64, t: (s) => railT(s) + 2.4, yaw: Math.PI / 2, solid: 0.22 });
    await along('utility_pole', { from: s0 - 20, step: 52, t: (s) => -(railT(s) + 3.4), yaw: Math.PI / 2, solid: 0.22, rec: poles, rangeM: 700 });
  }
  if (id === 'heights') await along('lamp_arm', { step: 46, t: (s) => (Math.floor(s / 46) % 2 ? 1 : -1) * (railT(s) + 1.6), yaw: (s) => (Math.floor(s / 46) % 2 ? 1 : -1) * Math.PI / 2, keep: (s) => !straight(s), solid: 0.16 });
  if (id === 'redrock') await along('utility_pole', { step: 58, t: (s) => railT(s) + 3.4, yaw: Math.PI / 2, solid: 0.22, rec: poles, rangeM: 700 });
  // [isl] the library's real street furniture on the newer maps: timber power poles with their lines on the land side,
  // arm lamps on the mountain bends
  if (id === 'coast' || id === 'island') await along('utility_pole', { step: 56, t: (s) => railT(s) + 3.6, yaw: Math.PI / 2, solid: 0.22, rec: poles, rangeM: 700, keep: (s) => !(tr.tags || []).some((g) => g.tag === 'bridge' && s > g.s0 - 12 && s < g.s1 + 12) });
  if (id === 'sakura') await along('lamp_arm', { step: 52, t: (s) => (Math.floor(s / 52) % 2 ? 1 : -1) * (railT(s) + 1.6), yaw: (s) => (Math.floor(s / 52) % 2 ? 1 : -1) * Math.PI / 2, keep: (s) => !straight(s) && !(tr.tags || []).some((g) => (g.tag === 'tunnel' || g.tag === 'bridge') && s > g.s0 - 10 && s < g.s1 + 10), solid: 0.16 });
  // [nat] power lines strung between the poles (attachment points read from the pole mesh: the ends of its cross-arms)
  if (poles.length > 1) {
    const parts = await source(A, 'utility_pole', SRC), ys = [];
    for (const p of parts) { const P = p.lods[0].geometry.attributes.position; for (let i = 0; i < P.count; i++) if (Math.abs(P.getZ(i)) > 0.72) ys.push(P.getY(i)); }
    ys.sort((a, b) => a - b);
    const arms = []; for (let i = 0; i < ys.length; i++) if (i === ys.length - 1 || ys[i + 1] - ys[i] > 0.3) arms.push(ys[i]);   // top of each cross-arm cluster
    const pts = (o) => arms.slice(-2).flatMap((y) => [-0.84, 0.84].map((zl) => new THREE.Vector3(o.x + Math.sin(o.yaw) * zl, o.y + y + 0.02, o.z + Math.cos(o.yaw) * zl)));
    const spans = [];
    for (let i = 0; i + 1 < poles.length; i++) { const a = poles[i], b = poles[i + 1]; if (Math.hypot(a.x - b.x, a.z - b.z) > 110) continue; const A2 = pts(a), B2 = pts(b); A2.forEach((v, k) => spans.push([v, B2[k]])); }
    if (spans.length && arms.length) {
      const m = new THREE.Mesh(cableGeo(spans, { sag: 1.1 }), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6, metalness: 0.2 })); m.name = 'nat:cables'; m.castShadow = false; m.receiveShadow = false;
      level.root.add(m);
    }
  }

  // ---------------------------------------------------------------- road furniture: marker posts, chevrons and warning signs
  if (id === 'valley' || id === 'heights' || id === 'redrock' || id === 'island' || id === 'coast' || id === 'sakura') {   // [isl] real posts, chevrons and warning signs on the newer road maps too
    const usSigns = id !== 'sakura';   // [sak] Japan: no US chevrons, curve diamonds or SLOW signs (dress_sakura.js stands curve mirrors instead)
    const post = id === 'heights' ? 'snow_pole' : 'reflector_post', gap = id === 'heights' ? 18 : 24;
    for (let s = s0 - 10; s < s1 + 30; s += gap) for (const side of [-1, 1]) {
      const tt = side * (tr.val('rw', s) + 0.55); if (inRiver(s, tt)) continue;
      if (N && N.avoid && N.avoid(level, at(s, tt).x, at(s, tt).z)) continue;   // [sak] none inside the tunnels
      const p = at(s, tt), yaw = p.h + Math.PI + (side > 0 ? -0.25 : 0.25), y = road.surface(p.x, p.z, s).y; if (await put(post, s, p.x, p.z, yaw, 1, { y, clear: 0.3, dry: true })) (level.softPosts || (level.softPosts = [])).push({ x: p.x, z: p.z, y, yaw, name: post, t: 0 });   // [hd] flexible delineators: soft contact in world.js updateCones, not rigid solids   // [nat] reflector toward the approaching driver
    }
    // [cine] chevrons are the library's own (Sign Set 6 W1-8 on its post), one per sign along the outside of the bend instead of the
    // generated three-chevron boards; the left-hand version is the same model mirrored (geometry flipped, winding restored)
    const chevL = usSigns ? await chevronVariants(A, SRC) : null;
    for (const c of usSigns ? road.corners : []) {
      if (c.angle < 0.75) continue;
      const out = c.dir === 'L' ? 1 : -1, n = c.angle > 1.6 ? 8 : 5, sign = chevL ? (c.dir === 'L' ? chevL.left : chevL.right) : (c.dir === 'L' ? 'chevron_board_left' : 'chevron_board_right');
      const sA = c.i0 * tr.ds, sB = c.i1 * tr.ds, span = Math.max(8, (sB - sA) * 0.75), mid = c.sApex;
      for (let k = 0; k < n; k++) {
        const s = mid + (k / (n - 1) - 0.42) * span, p = at(s, out * (railT(s) + 0.9)), ah = tr.heading(Math.max(0, s - 22));
        if (await put(sign, s, p.x, p.z, ah + Math.PI, 1, { range: 420 })) solids.push({ x: p.x, z: p.z, r: 0.08 });
      }
      const sW = sA - 55; if (sW > s0 + 20) { const p = at(sW, railT(sW) + 1.1); if (await put(c.angle > 1.9 ? 'sg_slow' : c.dir === 'L' ? 'sign_curve_left' : 'sign_curve_right', sW, p.x, p.z, p.h + Math.PI, 1, { range: 320 })) solids.push({ x: p.x, z: p.z, r: 0.1 }); }   // [cine] SLOW: the library sign
    }
  }

  // [cine] the two road closures stand the library's real barriers (striped Jersey row, Type III ROAD CLOSED barricades, cones)
  // instead of the generated red and white blocks (maps set road.closureProps: false)
  if (def.road.closureProps === false && ['valley', 'heights', 'redrock', 'coast', 'sakura'].includes(id)) {
    for (const [k, l] of Object.entries(closureProps(level))) for (const c of l) {
      const sc = road.caps.reduce((b, cp) => (Math.hypot(cp.ax - c[0], cp.az - c[2]) < Math.hypot(b.ax - c[0], b.az - c[2]) ? cp : b), road.caps[0]);
      await put(k, sc.i * tr.ds, c[0], c[2], c[3], c[4], { y: c[1], clear: -1e4, range: 600 });
    }
  }

  // ---------------------------------------------------------------- billboards on the outside of the big corners
  // [gp] each board faces the driver coming up to the corner (from 60 m before the apex) and has a clear view: trees,
  // impostors, tall cut-outs and bushes inside its footprint (9 m round it) or in a 7 m corridor along the sight lines
  // from the road 30-110 m before the apex are taken out after planting; a touch of self-light keeps it readable in shade.
  if (id === 'valley' || id === 'redrock' || id === 'heights') {
    const big = road.corners.filter((c) => c.angle > 0.9).sort((a, b) => b.angle - a.angle).slice(0, id === 'valley' ? 4 : 3);
    const keep = [], segD = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * u, pz - az - dz * u); };
    let bi = 0;
    for (const c of big) {
      const s = c.sApex, side = c.dir === 'L' ? 1 : -1; let p = null;
      for (const off of [13, 17, 22]) {
        const q = at(s, side * (railT(s) + off)); terrain.normal(q.x, q.z, _n, 6);
        if (_n.y < 0.8 || inRiver(s, side * (railT(s) + off)) || clearance(q.x, q.z, 40) < railOff + 8) continue;
        p = q; break;
      }
      if (!p) continue;
      const B = await A.loadProp('billboard'); if (!B) break;
      const m = B.scene.clone(true), tex = bannerTex(bi++);
      m.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'Face') { o.material = o.material.clone(); o.material.map = tex; o.material.color.set(0xffffff); o.material.roughness = 0.55; o.material.metalness = 0; o.material.emissiveMap = tex; o.material.emissive = new THREE.Color(0xffffff); o.material.emissiveIntensity = 0.16; o.material.needsUpdate = true; } });
      const sv = Math.max(0, s - 60), vx = tr.x(sv), vz = tr.z(sv);
      m.position.set(p.x, terrain.height(p.x, p.z) - 0.3, p.z); m.rotation.y = Math.atan2(vx - p.x, vz - p.z);   // face (+Z) toward the approaching driver
      m.userData.billboard = true; m.userData.s = s;
      level.root.add(m);
      const views = [30, 50, 70, 90, 110].map((d) => { const sd = Math.max(0, s - d); return [tr.x(sd), tr.z(sd)]; });
      keep.push({ x: p.x, z: p.z, views });
    }
    if (keep.length) {
      const out = (x, z) => keep.some((k) => Math.hypot(x - k.x, z - k.z) < 9 || k.views.some(([ax, az]) => segD(x, z, ax, az, k.x, k.z) < 7));
      const n = scatter.cull(/^(prop:(pine|oak|birch|cherry|palm|bush|fern|sakura|juniper|pinyon)|imp:|cut:|log|spruce|snowpine|deadtree|pine)/, out);
      for (let i = solids.length - 1; i >= 0; i--) { const o = solids[i]; if (out(o.x, o.z) && clearance(o.x, o.z, 40) >= railOff + 3.2) solids.splice(i, 1); }
      for (const k of keep) solids.push({ x: k.x, z: k.z, r: 0.6 });
      level.boardsClear = n;
    }
  }

  // ---------------------------------------------------------------- the practice lot: a yard to slide around
  if (id === 'lot') await dressLot(level, A, put, at, rng);
  if (id === 'ring') await dressRing(level, A, put, at, rng);
  if (id === 'harbor') await dressHarbor(level, A);   // [td]
  if (id === 'airfield') await dressAirfield(level, A);   // [td]
  if (id === 'city') await dressCity(level, A);   // [td]
  if (id === 'island') await dressIsland(level, A);   // [td]
  if (id === 'coast') await dressCoast(level, A);   // [td]
  if (id === 'sakura') await dressSakura(level, A);   // [td]
  if (id === 'circuit' || id === 'cota') await dressCircuit(level, A, put, at, rng, { clearance, railOff });   // [nat]
}
const _n = new THREE.Vector3(), _pq = {};

// [new2] [rr] Two real sandstone arch scans as landmarks off the road (the user's longbow-arch and arsenic-arch). The scans
// are shells (a face and its own slickrock, open behind), so each is set at the foot of a riser, backed into it: the search
// walks out from the road (both sides, every 20 m) to where the canyon floor meets a wall, keeps spots that no other leg of
// the course comes near (60 m), whose front half is level enough (Ar.rough), and that the driver sees: the ground between the road 90 m before
// and the arch stays under the line from the eye to the arch's middle. The arch faces that driver; its base is sunk into
// the floor; plants / boulders / impostors inside its footprint are culled; colour pulled toward the canyon's sandstone.
// Near / far via THREE.LOD.
const ARCHES = [
  // name, footprint half-extents (m, model x / z), distance band from the road edge, LOD switch, tint, sink, aim height
  { name: 'arch_longbow', hx: 50, hz: 30, d: [60, 260], far: 240, tint: [0.96, 0.66, 0.5], sink: 4, dy: 16, rough: 32, fade: 10, fadeTop: false },
  { name: 'arch_arsenic', hx: 12, hz: 4, d: [45, 160], far: 170, tint: [0.92, 0.6, 0.46], sink: 1.5, dy: 12, rough: 12, lean: true, fade: 8, cast: false },   // flush on the riser: its edge would draw a shadow line
];
async function redrockArches(level, A, at, clearance, railOff) {
  const { track: tr, terrain, scatter } = level, sA = tr.s0 + 80, sB = tr.s1 - 80, used = [], placed = [], nrm = new THREE.Vector3();
  const groundAt = (x, z, yaw, hx, hz) => { const hs = []; const c = Math.cos(yaw), sn = Math.sin(yaw);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 0; j++) { const ox = hx * i / 2, oz = hz * j / 2; hs.push(terrain.height(x + ox * c + oz * sn, z - ox * sn + oz * c)); }
    hs.sort((a, b) => a - b); return { lo: hs[0], p20: hs[Math.floor(hs.length * 0.2)], hi: hs[hs.length - 1] }; };
  for (const Ar of ARCHES) {
    let best = null;
    for (let s = sA; s < sB; s += 20) for (const side of [-1, 1]) {
      const e = tr.val('rw', s) + railOff;
      let foot = null;                                                                          // the riser foot: first steep ground out from the road
      for (let d = 10; d < Ar.d[1] + Ar.hz; d += 4) { const q = at(s, side * (e + d)); terrain.normal(q.x, q.z, nrm, 3); if (nrm.y < 0.7) { foot = d; break; } }
      if (foot === null || foot - Ar.hz * 0.5 < Ar.d[0]) continue;
      const d = foot - Ar.hz * 0.5, p = at(s, side * (e + d)), x = p.x, z = p.z;              // the face stands just in front of the wall
      if (used.some((u) => Math.hypot(u.x - x, u.z - z) < 500)) continue;
      const cl = clearance(x, z, 120); if (cl < Math.min(60, Ar.d[0] + 10)) continue;
      const vs = Math.max(sA, s - 90), vx = tr.x(vs), vz = tr.z(vs), yaw = Math.atan2(vx - x, vz - z);
      const g = groundAt(x, z, yaw, Ar.hx, Ar.hz), y = g.p20 - Ar.sink;
      if (g.hi - g.lo > Ar.rough) continue;
      const ey = tr.y(vs) + 1.4, ty = y + Ar.dy; let block = 0;
      for (let f = 0.12; f < 0.85; f += 0.04) { const gx = vx + (x - vx) * f, gz = vz + (z - vz) * f; if (terrain.height(gx, gz) > ey + (ty - ey) * f - 1) block++; }
      if (block > 0) continue;
      const score = -(g.hi - g.lo) + 0.1 * Math.min(cl, 100) - 0.02 * Math.abs(d - (Ar.d[0] + Ar.d[1]) / 2);
      let lean = 0; if (Ar.lean) { const q = at(s, side * (e + foot + 6)); terrain.normal(q.x, q.z, nrm, 4); lean = Math.max(0, Math.PI / 2 - Math.acos(Math.min(1, nrm.y))) * 0.85; }   // lie back along the riser
      if (!best || score > best.score) best = { score, s, x, z, y, yaw, side, d, lean };
    }
    if (!best) continue;
    const near = await A.loadProp(Ar.name).catch(() => null); if (!near) continue;
    const far = await A.loadProp(Ar.name + '_lod').catch(() => null), L = new THREE.LOD();
    const tintIt = (o) => { o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.setRGB(...Ar.tint); m.material.roughness = 0.95; m.material.metalness = 0; m.castShadow = Ar.cast !== false; m.receiveShadow = true; if (Ar.fade) edgeFade(m, Ar.fade, Ar.fadeTop !== false); } }); return o; };
    L.addLevel(tintIt(near.scene.clone(true)), 0); if (far) L.addLevel(tintIt(far.scene.clone(true)), Ar.far);
    L.position.set(best.x, best.y, best.z); L.rotation.order = 'YXZ'; L.rotation.set(-best.lean, best.yaw, 0); L.name = 'rr:' + Ar.name; level.root.add(L);
    used.push(best); placed.push({ name: Ar.name, s: Math.round(best.s), side: best.side, d: best.d, y: +best.y.toFixed(1) });
    const c = Math.cos(best.yaw), sn = Math.sin(best.yaw);
    scatter.cull(/^(prop:|imp:|cut:|log)/, (px, pz) => { const dx = px - best.x, dz = pz - best.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c; return Math.abs(lx) < Ar.hx + 3 && Math.abs(lz) < Ar.hz + 3; });
  }
  level.rrArches = placed;
}

// [new2] [rr] A scan cut square at its sides (and top: arsenic-arch) frays out over the last `w` metres: a dithered discard by the
// distance to the mesh's own side / top bounds, so the cut edge breaks up against the riser behind it instead of reading as a panel.
function edgeFade(mesh, w, top = true) {
  const g = mesh.geometry; g.computeBoundingBox(); const b = g.boundingBox, M = mesh.material;
  M.onBeforeCompile = (sh) => {
    sh.uniforms.uBox = { value: new THREE.Vector4(b.min.x, b.max.x, top ? b.max.y : 1e6, w) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocP;\nuniform vec4 uBox;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float e = min(min(vLocP.x - uBox.x, uBox.y - vLocP.x), uBox.z - vLocP.y) / uBox.w;
        float n = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) * 0.6 + fract(sin(dot(floor(vLocP.xy * 1.7), vec2(39.3, 11.1))) * 9631.7) * 0.4;
        if (e < n) discard; }`);
  };
  M.customProgramCacheKey = () => 'rrEdgeFade' + (top ? 1 : 0);
}
