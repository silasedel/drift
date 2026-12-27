// Roadside dressing from the real prop library (public/drift/props): trees, boulders, fences, poles,
// billboards and the practice lot's furniture. Everything streams through the level's Scatter, so a
// prop costs one instanced draw per material however many copies there are.
import * as THREE from 'three';
import { RNG } from '../core/noise.js';
import { pick, bakeImpostors, crossGeo, quadCards, cableGeo, makeClearance, bleedTexture, makeInside, coverageMips } from './dress_util.js';
import { Simplex } from '../core/noise.js';
import { crownOf } from '../run/scatter.js';
import { dressLot } from './dress_lot.js';
import { dressRing } from './dress_ring.js';
import { dressCircuit } from './dress_circuit.js';
import { dressOutback, outbackAvoid, gumNature } from './dress_outback.js';   // [outback] [gum]
import { dressHarbor } from './dress_harbor.js';
import { dressAirfield } from './dress_airfield.js';
import { dressCity } from './dress_city.js';
import { dressIsland, islandAvoid } from './dress_island.js';
import { dressCoast } from './dress_coast.js';
import { dressRedrock } from './dress_redrock.js';   // [rr2]
import { dressSakura } from './dress_sakura.js';
import { dressKarst } from './dress_karst.js';   // [karst]
import { dressVine, VINE_NATURE } from './dress_vine.js';   // [vine]
import { dressPG } from './dress_pg.js';   // [pg]
import { dressHighland, HIGHLAND_NATURE } from './dress_highland.js';   // [highland]
import { cliffOutcrops } from './polish_rocks.js';   // [polishN]
import { scatterTrees, closureProps } from './dress_kit.js';
import { CONE, looseCone, propCollider } from './hitbox.js';   // [hitbox]
import { buildJapaneseClosures } from './closure_jp.js';   // [gapB]
const JAPAN_MAPS = ['sakura'];   // [gapB] the maps set in Japan
import { dressSigns, SIGN_STYLE } from './dress_signs.js';   // [sign]
import { buildGrassField } from './grassfield.js';   // [env3]
import { ENV3_OFF } from './env3.js';   // [env3]
import { ENV4_OFF } from './env4.js';   // [env4]

const _c = new THREE.Color();
const BLED = new Map();
const COVER_MIPS = { on: false };   // [polishN] set per map in dressRoadside: on for every nature map unless NATURE[id].coverMips === false
const COVER_SOLID = 0.06;           // [polishN] the shader's alpha gain per mip level once the texture carries coverage mips (was 0.25-0.32)
// [polishN] pop-in (user's playtests on Coastal Cliffs and Highland Pass: "plants spawning in last second in front of you, coming out
// of the ground"): the small planting ran out at 55-110 m (grass) and 150-230 m (shrubs), growing out of the ground over the last
// quarter of that, right where the car was looking. Every map now draws it out to at least these reaches (m, [base, + x scatter
// quality]), with the growth spread tuft by tuft over the outer half, where a tuft or a shrub is a few pixels tall.
const POP = { grass: [130, 40], bush: [280, 60], fern: 130, scrub: 340, sap: 240 };

// [nat] ---------------------------------------------------------------------------------------------------------
// Per-biome planting. Species are grouped into stands (a low-frequency noise decides which stand owns a spot) so the
// forest reads as patches of one kind with a few strays, the way real slopes do.
const LEAF = /leaf|leav|branch|bushy|fern|foliage/i;
// scanned leaf textures that read too pale in game light get pulled toward a deeper colour
const LEAF_TINT = { /* [tree2] the built trees carry their real leaf albedo: only a step deeper for the reds */ oak_big_red: [0.74, 0.62, 0.6], oak_autumn: [0.78, 0.66, 0.6], oak_big_autumn: [0.86, 0.8, 0.74], oak_big_gold: [0.86, 0.82, 0.74], birch_autumn: [1.08, 0.9, 0.6] };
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
    grass: { tint: [1.15, 0.98, 0.8], dry: [1.3, 1.08, 0.86], vary: 0.18, verge: 0.35, field: 0.1, band: 22, dryKinds: 9, kinds: [['seed', 5], ['tall', 1]], below: 322, above: 0.3 },
    rocks: 0.4, logs: 0.25,
  },
  redrock: {
    // [rr2] southern Utah: Utah junipers (the user's juniper, dusty olive) scattered over the benches and the gentle lower
    // slopes, denser in loose patches where the stand noise is low, never on the sandstone risers (minNy / steepNy: level
    // ground only). No saguaros: they are Sonoran (Arizona) and do not grow in Utah. Pinyons, sagebrush, yucca, prickly pear
    // and cholla come from the scrub pass below and dress_redrock.js. Real meshes near, lit impostors far.
    stands: [
      [-0.2, [['juniper', 3]]],
      [9, [['juniper', 1]]],
    ],
    standJitter: 0.3, spacing: { juniper: 3.4 },
    forest: { base: 0.05, mask: 0.05, near: 0.06, farT: 460, minNy: 0.9, steepNy: 0.88 }, heavyAt: 4500, lodK: 1.0,
    leafTint: { juniper: [0.5, 0.56, 0.4] },
    bush: null,
    grass: { tint: [0.98, 0.86, 0.7], dry: [1.08, 0.94, 0.76], vary: 0.18, verge: 0.3, field: 0.1, band: 30, kinds: [['seed', 4], ['tuft', 0.8]] },   // [rr] sparse sun-bleached bunchgrass
    rocks: 0, logs: 0,
  },
};
NATURE.vine = VINE_NATURE;   // [vine] Vineyard Hills: grass, a few bushes, oak woods only in the wood parcels
// the circuit is a mown venue: forest and scrub start well outside the debris fence, long grass only beyond the tire walls
NATURE.circuit = { ...NATURE.valley, forest: { base: 0.45, mask: 0.4, near: 0, farT: 420, minNy: 0.6, steepNy: 0.5 }, keepOut: 46, bushClear: 42, saplings: null, noInfield: true, lodK: 0.6, leafTint: { oak_big_red: [0.6, 0.5, 0.48], oak_autumn: [0.62, 0.52, 0.44], oak_big_autumn: [0.66, 0.6, 0.5], oak_big_gold: [0.68, 0.64, 0.52], birch_autumn: [0.8, 0.68, 0.46], pine_a: [0.8, 0.9, 0.7], pine_b: [0.76, 0.86, 0.66], pine_c: [0.8, 0.9, 0.7], oak: [0.8, 0.86, 0.7], oak_big: [0.8, 0.86, 0.7] },   // clear of the grandstands, boards and camera towers behind the fence
  bush: { ...NATURE.valley.bush, rate: 0.6, fern: 0 }, grass: { ...NATURE.valley.grass, verge: 0, field: 0.45, band: 30, minClear: 8.4 }, rocks: 0, logs: 0 };
// [td] Lone Star: dry grassland with scattered trees (sparse forest mask, no undergrowth), straw-coloured long grass
NATURE.cota = { ...NATURE.circuit, forest: { ...NATURE.circuit.forest, base: 0.035, mask: 0.3, near: 0 }, stands: [[9, [['oak_big', 2.2], ['oak', 1.5]]]], leafTint: { oak_big: [1.0, 1.0, 0.85], oak: [1.05, 1.0, 0.85] },   // [isl] live oaks as real meshes near and impostors far (was instanced props with no fade)
  bush: { ...NATURE.circuit.bush, rate: 0.25 }, grass: { ...NATURE.circuit.grass, tint: [1.3, 1.08, 0.55], dry: [1.35, 1.12, 0.6] } };
// [td] Airfield: dry grass all round the pad, nothing on it (the pad is 108 m either side of the centre line), almost no trees
NATURE.airfield = { ...NATURE.cota, stands: NATURE.circuit.stands, leafTint: null, forest: { ...NATURE.circuit.forest, base: 0.04, mask: 0.85 }, keepOut: 178, bushClear: 172, noInfield: false, bush: { ...NATURE.circuit.bush, rate: 0.2 }, grass: { ...NATURE.circuit.grass, tint: [1.3, 1.08, 0.55], dry: [1.35, 1.12, 0.6], field: 0.6, band: 60, minClear: 112 } };
// [outback] Mount Koora: dry open woodland of gum trees on the mountain, golden grass, red earth
NATURE.outback = { ...NATURE.cota, noInfield: false, keepOut: 13, bushClear: 9, avoid: outbackAvoid,
  // three gum forms (procedural, bl_gum_trees.py): ghost gums and mallee on the upper slopes, broad red gums low down and in the hollows
  stands: [[-0.25, [['gum_b', 2.5], ['gum_a', 1]]], [0.3, [['gum_a', 3], ['gum_c', 1.6], ['gum_b', 1]]], [9, [['gum_c', 2.6], ['gum_a', 1.4]]]],
  standJitter: 0.35, spacing: { gum_a: 3.2, gum_b: 4.6, gum_c: 2.6, gum_dead: 3.5 }, heavyAt: 4500, leafTint: { gum_a: [0.84, 0.88, 0.76], gum_b: [0.78, 0.82, 0.7], gum_c: [0.86, 0.88, 0.76] },   // dusty olive-grey, the crowns darker inside
  forest: { base: 0.05, mask: 0.8, near: 0.03, farT: 620, minNy: 0.62, steepNy: 0.48, patch: 3.2,   // dense clumps (crowns overlapping) and open clearings
    clump: { f: 0.0055, cut: -0.08, dense: 0.2, add: 3, r: [3.5, 8], boost: 2.5, minCr: 38 } },   // [tells] and the far woodland grouped the same way (see the forest pass)
  // young saplings to a few huge old gums (most mid-aged), a lean on every trunk, one dead stag in ~14
  treeScale: (r, name) => { const u = r.next(); return u < 0.22 ? 0.38 + r.next() * 0.22 : u < 0.9 ? 0.62 + r.next() * 0.5 : 1.2 + r.next() * 0.45; },
  lean: 0.09, stag: { name: 'gum_dead', rate: 0.07 },
  bush: { ...NATURE.circuit.bush, rate: 0.35, tints: [[0.7, 0.72, 0.64], [0.8, 0.77, 0.64], [0.64, 0.68, 0.6], [0.86, 0.8, 0.64]], dry: 0.6, fern: 0 },   // saltbush grey-green and dry scrub
  grass: { ...NATURE.circuit.grass, tint: [1.16, 1.06, 0.78], dry: [1.24, 1.12, 0.84], field: 0.5, band: 34 } };   // pale straw / khaki
Object.assign(NATURE.outback, gumNature(NATURE.outback));   // [gum] the eucalypts (gum2_*, near / mid / impostor) in place of the gum_a-c cards: dress_outback.js
// [isl] Coastal Cliffs: open dry grassland on the cliff top, wind-shaped live oaks in groves, coyote brush, lichen-grey boulders.
// [cc] Big Sur / PCH: the hillside above the road is coastal sage scrub (grey-green and olive bushes in drifts over golden
// grass), Mexican fan palms in loose groves (dress_coast.js adds the roadside ones and those round the houses), a few dark live oaks
// in the gullies; rock shows through on the steep cut (the terrain's slope mask)
NATURE.coast = {
  railClear: 0.75, bushClear: 2.7,   // [gapE] Volcano Island's rule: no grass or scrub through the guardrail, bush crowns behind it
  // [cc2] Big Sur / Malibu bluffs: dark Monterey pines in groves on the upper slopes, coast live oaks down the gullies (no palms
  // on the wild hillside: those stay round the houses, dress_coast.js), Monterey cypress, ice plant and coyote brush on the
  // headlands come from dress_coast.js; coastal sage scrub (grey-green sage, dark coyote brush, rusty buckwheat) over golden grass
  stands: [
    [-0.3, [['pine_b', 1.3], ['pine_a', 0.9], ['oak_big', 0.5]]],
    [0.28, [['oak_big', 1.6], ['oak', 1.0]]],
    [9, [['oak_big', 1.2], ['oak', 1.0], ['pine_b', 0.45]]],
  ],
  standJitter: 0.2, spacing: { pine_a: 3.4, pine_b: 4.4, oak_big: 6, oak: 5 },
  forest: { base: 0.012, mask: 0.08, near: 0.1, farT: 440, minNy: 0.72, steepNy: 0.62 }, lodK: 0.9,
  leafTint: { oak_big: [0.8, 0.84, 0.76], oak: [0.84, 0.86, 0.78], pine_a: [0.92, 0.94, 0.8], pine_b: [0.88, 0.92, 0.78] },
  bush: { rate: 2.6, tints: [[0.55, 0.62, 0.44], [0.28, 0.4, 0.2], [0.62, 0.66, 0.48], [0.32, 0.44, 0.22], [0.66, 0.52, 0.34], [0.5, 0.58, 0.4]], dry: 0.1, fern: 0, far: [40, 150, 0.55] },   // [env3] far: scrub drifts on up the hillside 40-150 m off the road (the slope read bare)
  grass: { tint: [0.98, 0.9, 0.56], dry: [1.08, 0.92, 0.58], vary: 0.22, verge: 1.6, field: 0.55, band: 40, kinds: [['seed', 4], ['tuft', 3.5], ['tall', 0.35], ['weed', 0.8]] },   // [env2] straw toned down (x1.3 read as glowing yellow cards against the sun) and fewer of the 2 m tall strips (lone flat blades standing out of the hillside)
  rocks: 0.16, rockSet: ['boulder_a', 'basalt_a', 'boulder_b'], rockRgb: [1.5, 1.38, 1.18], logs: 0,   // [cc] sandstone-pale, fewer; [edge2] not the mossy beach-boulder scan up the hillside (an open half shell: it read as a broken bush)
};
// [isl] Sakura Pass: cedar-dark pine forest up the slopes, cherry trees in bloom in stands along the road, mossy boulders.
NATURE.sakura = {
  snow: 0.08,   // [gapB] a light dusting on the boughs' upper edges (and their impostors): a late-season morning, not a snow map
  // [sak] pure stands (cedar-dark pines, cherry groves, mixed broadleaf), crisp edges between them, and no tree of one kind
  // inside the crown of another (spacing); nothing over or beside the tunnels (avoid)
  stands: [
    [-0.16, [['pine_a', 3], ['pine_b', 3], ['pine_c', 2]]],
    [0.3, [['cherry_a', 1.3], ['cherry_b', 1.3], ['cherry_big', 0.4]]],   // [assets] the three cherries of CherryBlossoms.blend (was the low-poly sakura_tree)
    [9, [['oak_big', 1.0], ['pine_a', 1.6], ['pine_b', 1]]],
  ],
  standJitter: 0.06, spacing: { cherry_a: 4.0, cherry_b: 3.8, cherry_big: 6.2, pine_a: 3.2, pine_b: 4.2, pine_c: 2.8, oak_big: 5 },
  avoid: (level, x, z) => { const tr = level.track, q = tr.project(x, z, -1, _pq); return (tr.tags || []).some((g) => (g.tag === 'tunnel' && q.s > g.s0 - 16 && q.s < g.s1 + 16 && q.d < 30) || (g.tag === 'stair' && q.s > g.s0 - 12 && q.s < g.s1 + 12 && q.d < 80) || (g.tag === 'loop' && q.s > g.s0 - 6 && q.s < g.s1 + 6 && q.d < 14)); },   // [gapB] the Staircase face stays bare
  forest: { base: 0.42, mask: 0.4, near: 0.5, farT: 560, minNy: 0.6, steepNy: 0.5 }, lodK: 0.7, heavyAt: 1e9, treeBudget: 900000,   // [atmo] the cherries (9-19k tris) keep their real mesh out to the full range: they showed flat impostors from 30 m
  leafTint: { oak_big: [0.66, 0.78, 0.52], pine_a: [0.72, 0.92, 0.6], pine_b: [0.68, 0.88, 0.56], pine_c: [0.74, 0.94, 0.62] },
  saplings: [['pine_c', 2], ['sakura_tree', 1]],   // [assets] small low-poly cherries stay as saplings (cheap)
  bush: { rate: 0.9, tints: [[0.6, 0.74, 0.4], [0.5, 0.66, 0.34], [0.72, 0.78, 0.44]], dry: 0.1, fern: 0.8, snow: 0.12 },
  grass: { tint: [0.74, 0.9, 0.5], dry: [1.02, 0.96, 0.6], vary: 0.2, verge: 2.0, field: 0.5, band: 30, kinds: [['tuft', 5], ['tall', 2.4], ['weed', 1.4], ['seed', 1.6]] },
  rocks: 0.34, rockSet: ['boulder_a', 'boulder_b', 'boulder_a'], logs: 0.4,   // [edge2] the mossy beach-boulder scan is an open half shell: half sunk in the slopes it showed as broken dark-green bush pieces
};
// [isl] Volcano Island: palm groves and broadleaf rainforest on the lower flanks (real meshes near, baked impostors far, as on
// the valley), tropical scrub and ferns, lush turf, half-buried basalt boulders. The forest stops at the ash line (biome.tree.line).
// [karst] Karst Peaks: subtropical evergreen forest on the massif (Masson pines, broadleaf evergreens, dense shrubs and
// ferns), wet green turf; nothing on the structures (the pillars carry their own planting: dress_karst.js)
NATURE.karst = { ...NATURE.sakura, snow: 0, keepOut: 7.5, rockFit: true, rockClear: 1.5, probeLod: true,   // [kperf] probeLod: the banyans (17k triangles) clustered in the car's probe faces   // [karstv6] rockClear (opt-in): boulders 1.5 m further off the edge (the varied verges brought a few within reach of it)
    // [karstv4] trunks as far off the road as before the barriers moved in (railOffset 1.0 -> 0.55); [karstv5] 7.5 m: no trunk in reach (the audit found 42 there)
  // [karstv4] no conifers from the library (Florida slash pines: they read as Western spruce by the road); broad evergreen
  // crowns, dark (camphor / evergreen oak); the cliff pines are the map's own (dress_karst.js, the user's pine atlas)
  // [karstv5] the oaks read European: evergreen live oaks (the library's Southline Oak Tree 1: dense dark crowns on twisting
  // limbs, the nearest match for camphor / evergreen oak), a few broad oak_big; the cliff pines and the ferns do the rest
  // [karstv6] still "not the right type" (the user): no oaks at all. The 3D broadleaf by the road is the Chinese banyan (Ficus
  // microcarpa: the big evergreen of the South China karst villages); camphors and Chinese firs from the user's atlas stand
  // beyond (dress_karst.js), the cliff pines on the rock, bamboo in the gullies and on the terraces
  stands: [[9, [['banyan', 1]]]],
  spacing: { banyan: 8 }, forest: { base: 0.4, mask: 0.35, near: 0.4, farT: 600, minNy: 0.5, steepNy: 0.42 },
  leafTint: { banyan: [0.34, 0.52, 0.3] },
  saplings: null, bush: { rate: 3.0, tints: [[0.36, 0.58, 0.22], [0.3, 0.5, 0.2], [0.44, 0.64, 0.26]], dry: 0, fern: 3.2, snow: 0 },
  grass: { tint: [0.66, 0.9, 0.46], dry: [0.86, 0.94, 0.56], vary: 0.18, verge: 2.0, field: 0.6, band: 30, kinds: [['tuft', 5], ['tall', 2.6], ['weed', 1.6], ['seed', 1]], minNy: 0.8, sinkSlope: 0.9 },   // [karstv4] no grass on faces steeper than ~37 deg, sunk on slopes (floating tufts on the cuttings)
  rocks: 0.3, rockSet: ['boulder_a', 'boulder_b', 'boulder_a'], logs: 0.2,
  avoid: (level, x, z) => { const tr = level.track, q = tr.project(x, z, -1, _pq); return (tr.tags || []).some((g) => ['arch', 'gate', 'needle', 'spiral', 'viaduct', 'wrap', 'sky'].includes(g.tag) && q.s > g.s0 - 30 && q.s < g.s1 + 30 && q.d < 140); } };
NATURE.island = {
  stands: [
    [-0.12, [['palm_coconut', 3], ['palm_green', 2.2]]],
    [0.3, [['palm_green', 2.5], ['oak_big', 1.6], ['palm_coconut', 1.6], ['oak', 0.8]]],
    [9, [['oak_big', 2.6], ['oak', 1.4], ['palm_green', 1.4], ['palm_coconut', 0.8]]],
  ],
  forest: { base: 0.09, mask: 0.3, near: 0.26, farT: 640, minNy: 0.66, steepNy: 0.55 }, lodK: 0.85, treeTop: 150, heavyAt: 3600, treeBudget: 1000000,   // [assets] the coconut palms (3.4k tris) keep the full mesh range: they were handed to their impostors at ~47 m, right beside the road (the pop-in)   // [assets] natural Hawaiian density (was base 0.3, mask 0.5, near 0.4): open grass and lava between loose groves, clear sightlines, and a smaller triangle load so the full-detail range stays wide (no near pop)
  leafTint: { oak_big: [0.85, 1.05, 0.8], oak: [0.9, 1.08, 0.85] },
  bush: { rate: 1.1, tints: [[0.5, 0.74, 0.34], [0.42, 0.66, 0.3], [0.6, 0.8, 0.4], [0.36, 0.58, 0.28]], dry: 0.05, fern: 1 },
  grass: { tint: [0.62, 0.92, 0.42], dry: [0.86, 0.94, 0.5], vary: 0.18, verge: 2.0, field: 0.6, band: 36, below: 160, above: 0.05, kinds: [['tuft', 5], ['tall', 3], ['weed', 1.4], ['seed', 1.2]] },
  rocks: 0.42, rockSet: ['lavarock', 'lava_aa2', 'lavarock'], logs: 0,   // [isl4] the HD aa scan for the low-res Poly Haven boulder
  railClear: 0.75, bushClear: 2.7,   // [isl4] no grass through the guardrail, bushes' crowns behind it
  avoid: islandAvoid,   // [isl2] bare cinder round the climb, nothing on the jetty or on the open cliff-top edge (dress_island.js)
  popFade: true,   // [gapB] the palms and the rainforest hand over to their impostors tree by tree, not through a dithered dissolve (the dotted look)
};
NATURE.highland = HIGHLAND_NATURE;   // [highland] the moor's planting (dress_highland.js)
// [polishN] photoreal pass (set after the circuits copied the valley's entry): a real forest's age spread (saplings to a few
// veterans, most mid-aged; every tree was 0.62-1.14 before, which read as one planted crop), trunks a little off vertical,
// and stands in clumps with clearings between them (Mount Koora's options, dress.js forest pass)
const AGES = (young, old) => (r) => { const u = r.next(); return u < young ? 0.4 + r.next() * 0.24 : u < 1 - old ? 0.64 + r.next() * 0.5 : 1.16 + r.next() * 0.38; };
NATURE.valley = { ...NATURE.valley, treeScale: AGES(0.18, 0.1), lean: 0.035, forest: { ...NATURE.valley.forest, patch: 1.6, steepNy: 0.58, wallNy: 0.8, wallKeep: 0.04 } };   // the walls bare rock (over 18 m steeper than ~37 deg: 1 tree in 25 keeps its ledge); from the road their impostors read as confetti on the rock
NATURE.valley.stands = NATURE.valley.stands.map(([th, l], i) => [th, i === 2 ? [...l, ['pn_liveoak_b', 0.7], ['pn_liveoak_c', 0.7]] : l]);   // pass 2: a few evergreen oaks (the library's Oak Tree 1) among the autumn broadleaves
// The circuits: the woods round the venue with the same age spread and clumping; Lone Star's live oaks broad and old
NATURE.circuit = { ...NATURE.circuit, treeScale: AGES(0.15, 0.12), lean: 0.03, forest: { ...NATURE.circuit.forest, patch: 1.5 } };
NATURE.cota = { ...NATURE.cota, treeScale: AGES(0.1, 0.25), lean: 0.04, forest: { ...NATURE.cota.forest, patch: 1.3 } };
// Glacier Pass: the spruce stands were one even-aged crop of near-identical pines; now young growth at the stand edges, a few
// tall veterans, open snowfields between clumps, and more boulders breaking through the snow by the road
NATURE.heights = { ...NATURE.heights, treeScale: AGES(0.26, 0.12), lean: 0.015, forest: { ...NATURE.heights.forest, patch: 1.8 }, rocks: 0.55 };
// Coastal Cliffs: the scrub was one round card shrub, tinted (from the road and the air it read as green dots); now coastal
// sage scrub of the wild-rooibos scans (fine-leaved grey-green clumps, the closest form in the library) with the card shrub
// as coyote brush among them, and the grove trees with an age spread
NATURE.coast = { ...NATURE.coast, treeScale: AGES(0.2, 0.12), lean: 0.05, forest: { ...NATURE.coast.forest, base: 0.026, mask: 0.14, patch: 2.2 },   // [polishN] the hillside: groves in clumps with open slopes between (was a thin even scatter)
  bush: { ...NATURE.coast.bush, kinds: [['rr_sage_lo', 2.4], ['rr_sage', 0.5], ['bush', 1.8]], clump: 1.6 } };   // [polishN] fewer of the 2.7k-triangle full scan now they reach 320 m
// [env4] B.bushK: the card shrub ('bush') has a saturated lime texture (mean sRGB 108 / 151 / 27, the rooibos sage scans 94 / 88 / 70):
// on a map with bushK its (linear) tint is corrected toward the scans' neutral sage first, so a 'sage' tint is sage on either kind
const bushRgb = (B, kind, rgb) => (B.bushK && kind === 'bush' && rgb ? rgb.map((v, i) => v * B.bushK[i]) : rgb);
// [env4] the far scrub band (B.far) in the colours of California coastal sage scrub, not one saturated green: muted sage, grey-green
// and olive over most of the slope, dry straw and brown where it has burnt off (drifts on a ~35 m noise), dark chaparral
// (coyote brush, toyon, scrub oak) in its own clumps (a ~22 m noise); multiplies the shrub textures, as B.tints
if (!ENV4_OFF) NATURE.coast.bush.bushK = [0.9, 0.56, 2.2];   // linear: the lime toward olive-sage (blue lift capped: the texture has almost none, more turns its highlights violet)
if (!ENV4_OFF) NATURE.coast.bush.farTints = {
  sage: [[0.92, 1.02, 1.05], [1.0, 1.05, 1.0], [0.85, 0.95, 0.9], [0.95, 0.98, 0.82], [0.8, 0.9, 0.78]],
  dry: [[1.3, 1.12, 0.8], [1.2, 1.02, 0.72], [1.05, 0.85, 0.62], [1.25, 1.15, 0.9]],
  dark: [[0.42, 0.5, 0.4], [0.5, 0.56, 0.44], [0.38, 0.44, 0.36]] };
// pass 2: coast live oaks from the user's library (Southline "Oak Tree 1", the three trees of the row as pn_liveoak_a/b/c, 6.2k
// triangles each: dense, broad, low-crowned) in the gullies and the oak groves, where the gnarled oak scan stood alone
NATURE.coast.stands = [
  [-0.3, [['pine_b', 1.3], ['pine_a', 0.9], ['pn_liveoak_b', 0.5]]],
  [0.28, [['pn_liveoak_a', 1.0], ['pn_liveoak_b', 0.9], ['pn_liveoak_c', 0.9], ['oak_big', 0.7], ['oak', 0.6]]],
  [9, [['pn_liveoak_c', 0.9], ['pn_liveoak_a', 0.6], ['oak_big', 0.8], ['oak', 0.8], ['pine_b', 0.45]]],
];
NATURE.coast.spacing = { ...NATURE.coast.spacing, pn_liveoak_a: 6.5, pn_liveoak_b: 5.8, pn_liveoak_c: 6.2 };
const LIVEOAK_OUT = { pn_liveoak_a: 20, pn_liveoak_b: 18, pn_liveoak_c: 16 };   // their low limbs reach 6-9.5 m out from the trunk: kept clear of the run-off and the hitbox corridor
NATURE.coast.keepOutBy = LIVEOAK_OUT; NATURE.valley.keepOutBy = LIVEOAK_OUT; NATURE.karst.keepOutBy = { banyan: 15 };   // [karstv5] [karstv6] the banyan's crown reaches 6 m out
// their lowest leaves hang 1.2-2.6 m below the trunk foot within a few metres of it: on ground steeper than ~15 deg (over 8 m)
// the uphill side of the canopy is buried, so they stand only on gentle ground
const LIVEOAK_FLAT = { pn_liveoak_a: 0.966, pn_liveoak_b: 0.966, pn_liveoak_c: 0.966 };
NATURE.coast.flatBy = LIVEOAK_FLAT; NATURE.valley.flatBy = LIVEOAK_FLAT; NATURE.karst.flatBy = { banyan: 0.9 };   // [karstv5] (on the steep ground oak_big and the cliff pines stand instead)
NATURE.coast.leafTint = { ...NATURE.coast.leafTint, pn_liveoak_a: [0.62, 0.68, 0.5], pn_liveoak_b: [0.6, 0.66, 0.48], pn_liveoak_c: [0.64, 0.68, 0.5] };
// Red Rock: Utah junipers at their real size and form (2-4 m tall and as broad, squat (treeSy), dusty grey-green; they were
// 1.4-2.6 m dark-green cones and read as dots), a little denser and in loose clumps; the pinyons broader and squatter (they
// were thin cones, a third of a pine: Christmas trees), fewer and greyer; the scrub (sagebrush, ephedra, blackbrush) a step
// thicker by the road
NATURE.redrock = { ...NATURE.redrock, treeScale: (r) => { const u = r.next(); return u < 0.15 ? 0.6 + r.next() * 0.3 : u < 0.8 ? 0.95 + r.next() * 0.55 : 1.5 + r.next() * 0.45; }, lean: 0.06,
  forest: { ...NATURE.redrock.forest, base: 0.08, near: 0.1, patch: 1.4 }, leafTint: { juniper: [0.62, 0.64, 0.5] }, treeSy: [0.6, 0.24],
  scrubBase: 0.26, pinyon: { rate: 0.1, sc: [0.32, 0.2], sy: [0.46, 0.2], rgb: [0.56, 0.6, 0.48] } };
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
    if (COVER_MIPS.on && m.map && m.alphaTest > 0) m.map = coverageMips(m.map, m.alphaTest);   // [polishN] NATURE[id].coverMips: alpha-coverage mips (no thin, dotted plants at distance)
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

// ---- photo-scanned grass: a few crossed cards per instance, cut from the atlas in public/drift/tex/grass_cards.webp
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
  const C = A.GRASS_CARDS, weeds = [C.weed_a, C.weed_b, C.weed_c];
  const mat = new THREE.MeshStandardMaterial({ map: COVER_MIPS.on ? coverageMips(tex, 0.38) : tex, alphaTest: 0.38, side: THREE.FrontSide, roughness: 0.9, metalness: 0 }); mat.name = 'grasscards';   // [polishN] coverage mips
  // [grass2] the species by how dry the spot is: green meadow, turf and rye where it is damp, bunch grass, tussock and oat where
  // it is dry. Real sizes (the old strips were drawn at 1.25-2.2x: blades 3 cm wide). Each kind's color is evened out toward one
  // mean, so the map's tint means the same on every species and the cards sit in the color of the ground under them
  const V = 3, KINDS = { tuft: [[C.strip_a, C.strip_b, C.strip_a], 4, 0.6, 1.0], tuftD: [[C.strip_a, C.clump_d, C.clump_b], 4, 0.6, 0.95], tall: [[C.strip_c, C.strip_a, C.strip_c], 4, 0.7, 1.05], weed: [weeds, 3, 0.4, 0.9], seed: [[C.clump_a, C.strip_a], 4, 0.45, 1.0], seedD: [[C.clump_c, C.clump_d, C.clump_b], 4, 0.45, 0.95] }, geo = {}, gain = {}, GT = [0.098, 0.104, 0.042];
  for (const k in KINDS) { geo[k] = []; const cs = KINDS[k][0]; gain[k] = GT.map((g, i) => Math.pow(g / (cs.reduce((a, c) => a + c.mean[i], 0) / cs.length), k.endsWith('D') || k === 'tall' ? 0.7 : 0.9)); }
  for (let v = 0; v < V; v++) {
    for (const k in KINDS) geo[k].push(cardGeo(KINDS[k][0], rng, { n: KINDS[k][1], spread: KINDS[k][2], scale: KINDS[k][3] }));
  }
  const { track: tr, terrain, def, scatter, road } = level, q = Math.min(1.3, level.q.scatter), D = Math.max(G.far ? G.far * (0.75 + 0.25 * q) : 55 + 55 * q, POP.grass[0] + POP.grass[1] * q);   // [hlpolish] G.far: a map's own reach (m)   [polishN] never nearer than POP.grass: no grass growing out of the ground in front of the car
  const sA = tr.loop ? tr.s0 : 0, sB = tr.loop ? tr.s1 : tr.length;   // a closed lap is planted once: the copies at the join would double everything
  const fx = { trample: true, wind: [0.055, 0.45, 0.012], transl: 0.8, solid: COVER_MIPS.on ? COVER_SOLID : 0.25, fade: [-2, -1, D * 0.45, D], shrink: true, thin: true }, opts = { range: D + 400, back: D + 400, dist: [0, D + 2], maxInst: 14000,   /* [polishN] every map thins its grass tuft by tuft over a long band (was a ring of growing cards at 0.6 D on most maps), more instances for the longer reach */ cast: false, fx }, clearance = level.natClearanceK || level.natClearance || (() => Infinity), railOff = def.road.railOffset ?? 1.2;   // [hlpolish] G.thin: thinned with distance (scatter fx.thin)
  const col = new THREE.Color(), nrm = new THREE.Vector3(), rw0 = (s) => tr.val('rw', s);
  const one = (s, x, z, kind, scale, dryness) => {
    const cK = clearance(x, z, 18); if (cK < (G.minClear ?? 0.4)) return;   // never on the tarmac or the curbs of any leg of the course
    if (N.avoid && N.avoid(level, x, z)) return;   // [sak]
    if (cK < railOff + 0.5) { if (kind === 'tall' || kind === 'seed') kind = 'tuft'; scale = Math.min(scale, 0.8); }   // mown short between the road edge and the barrier
    if (N.railClear && road && road.rails && road.rails[0] && cK > railOff - N.railClear && cK < railOff + N.railClear + (kind === 'tall' ? 0.6 : 0)) return;   // [isl4] nothing growing through the guardrail
    let y = terrain.height(x, z); terrain.normal(x, z, nrm, 1.5); if (nrm.y < (G.minNy ?? 0.7)) return;
    y -= (1 - nrm.y) * (G.sinkSlope ?? 0.6) * scale;   // [karstv4] on a slope the card's downhill edge stood off the ground: sunk by the slope (map opt-in)
    if (G.below && y > G.below + (rng.next() - 0.5) * 16 && rng.next() > (G.above || 0)) return;
    const v = Math.floor(rng.next() * V), b = 1 - G.vary + rng.next() * G.vary * 2, d = Math.min(1, Math.max(0, dryness));
    if ((kind === 'tuft' || kind === 'seed') && rng.next() < Math.max(d, G.dryKinds > 1 ? 1 : 0) * (G.dryKinds ?? 0.75)) kind += 'D';
    const gn = gain[kind];
    col.setRGB((G.tint[0] + (G.dry[0] - G.tint[0]) * d) * b * gn[0], (G.tint[1] + (G.dry[1] - G.tint[1]) * d) * b * (0.95 + rng.next() * 0.1) * gn[1], (G.tint[2] + (G.dry[2] - G.tint[2]) * d) * b * gn[2]);
    scatter.addRock('grass:' + kind + v, { lods: [{ geometry: geo[kind][v] }], material: mat }, s, x, y, z, rng.next() * 6.283, scale, col, nrm.clone(), 1, opts);
  };
  for (let s = sA; s < sB; s += 1.0) {
    const rw = tr.val('rw', s), h = tr.heading(s), rv = tr.val('river', s), rT = tr.val('riverT', s), ch = Math.cos(h), sh = Math.sin(h);
    for (const side of [-1, 1]) {
      const nV = G.verge * q * 2.6, nF = G.field * q * G.band * 0.5;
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
  COVER_MIPS.on = !!NATURE[id] && NATURE[id].coverMips !== false;   // [polishN] alpha-coverage mips on every nature map's foliage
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
    const tc = opts.leafRgb || (N && N.leafTint && N.leafTint[name]) || LEAF_TINT[name], tv = opts.tint ?? 1, rgb = opts.rgb;   // [isl] N.leafTint: a map's own foliage colour   [koora-gum] opts.leafRgb: one tree's own
    parts.forEach((src, i) => {
      const leaf = LEAF.test(src.material.name || ''), fx = typeof opts.fx === 'function' ? opts.fx(leaf) : (opts.fx || null);
      scatter.addRock('prop:' + name + ':' + i + (opts.tag || ''), src, s, x, y, z, yaw, scale, tc && leaf ? _c.setRGB(tc[0] * tv, tc[1] * tv, tc[2] * tv) : rgb ? _c.setRGB(rgb[0] * tv, rgb[1] * tv, rgb[2] * tv) : white(tv), null, 0,
        { range: opts.range ?? range, back: opts.back, cast: opts.cast ?? true, sy: opts.sy ?? 1, fx, dist: opts.dist, rot: opts.rot, maxInst: opts.maxInst });
    });
    return true;
  };
  const at = (s, t) => { const h = tr.heading(s); return { x: tr.x(s) - Math.cos(h) * t, z: tr.z(s) + Math.sin(h) * t, h }; };
  const solids = level.solids;
  // [coll] a plant on a convex lip (the ground falls away on both sides of it within r: a cliff edge, a ridge crest, the rim
  // of a cut) would hang over the drop: it is not planted (Sakura's bushes sat on the mountain's rim). Plain slopes keep theirs.
  let perchedN = 0;
  const perched = (x, z, y, r) => {   // convex lip: across some line through the spot, both sides fall away (a slope alone does not count)
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4, c = Math.cos(a) * r, d = Math.sin(a) * r, h1 = terrain.height(x + c, z + d), h2 = terrain.height(x - c, z - d);
      if (y - (h1 + h2) / 2 > Math.max(0.3, r * 0.35) && Math.min(h1, h2) < y - Math.max(0.45, r * 0.6)) { level.perchedCulled = ++perchedN; return true; } }
    return false;
  };

  // ================================================================ [nat] planting for the nature maps
  const N = NATURE[id], simplex = new Simplex(id.length * 17 + 3), noise = (x, z) => simplex.noise2(x, z);
  if (level.scatter) level.scatter.probeLod = !(N && N.probeLod === false);   // [perf2] every map   // [kperf] NATURE[id].probeLod: the reflection probe sees the heavy trees as clustered copies (scatter.js)
  const q = level.q.scatter, lod = Math.round(Math.max(70, Math.min(240, 60 + 110 * q)) * ((N && N.lodK) || 1) * (level.q.lodK || 1)),   /* [gapE] level.q.lodK: laptop tiers */ rockSpots = [];
  const inside = makeInside(tr);                                     // closed circuits keep their infield open
  const lodH = Math.round(Math.max(50, lod * 0.5));                  // heavy scans (the broadleaf oaks, 1.9-2.9k triangles) hand over to their impostor earlier
  const heavy = (name) => { const i = A.propInfo && A.propInfo(name); return !!i && i.tris > ((N && N.heavyAt) || 1800); };   // [assets] N.heavyAt: maps whose main trees should keep the full mesh range
  const popFx = (fx) => (N && N.popFade !== false ? { ...fx, pop: true } : fx);   // [gapB] whole-tree hand-over to the impostor, no dither (NATURE[id].popFade)
  const leafFx = (L, snow) => (N && N.leafTransl != null ? { ...FXDEF.leaf(L, snow), transl: N.leafTransl, ...(N.leafSolid != null ? { solid: N.leafSolid } : {}) } : { ...FXDEF.leaf(L, snow), ...(COVER_MIPS.on ? { solid: COVER_SOLID } : {}) });   // [polishN] coverage mips: no per-pixel alpha gain on top   // [koora2] N.leafTransl: a map's own leaf translucency   [koora-gum] N.leafSolid: the per-mip alpha gain (fx.solid)
  const treeFxFor = (L) => (leaf) => popFx(leaf ? leafFx(L, N && N.snow) : FXDEF.bark(L, N && N.snow));
  const treeFx = treeFxFor(lod), treeFxH = treeFxFor(lodH);
  const wide = { range: 1e7, back: 1e7, maxInst: 900 };             // tree meshes: picked by true camera distance from the whole map
  if (N && N.stands) {
    // ---- forest: real meshes within `lod` metres of the camera, baked impostors of the same trees beyond and on the far slopes
    const names = [...new Set([...N.stands.flatMap(([, l]) => l.map(([n]) => n)), ...(N.stag ? [N.stag.name] : [])])], entries = [];   // [outback] + the dead stag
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
    const recs = [], spGrid = new Map(); let budgetRecs = null;   // [tells] budgetRecs: the forest before F.clump regrouped it (the mesh range stays what it was)
    const standOf = (x, z) => { const v = noise(x * 0.0045 + 9, z * 0.0045) + (rng.next() - 0.5) * (N.standJitter ?? 0.3); for (const [th, list] of N.stands) if (v < th) return list; return N.stands[N.stands.length - 1][1]; };
    const tree = async (ss, tt, far, pk = 1, minCr = 0) => {   // [tells] pk / minCr: the far clumps' extra trees (F.clump)
      const a = Math.abs(tt), rt = railT(ss);
      if (a < rt + 3.5 || inRiver(ss, tt)) return;
      const p = at(ss, tt), f = terrain.mask(p.x, p.z, 1), cl = noise(p.x * 0.012 + 31, p.z * 0.012);
      let prob = (F.base + F.mask * f) * Math.pow(Math.min(1, Math.max(0, (cl + 0.5) / 0.6)), F.patch ?? 1);   // [outback] F.patch > 1: clumps and clearings
      if (a < rt + 24) prob = Math.max(prob, F.near);               // a loose line of trees close to the road
      if (rng.next() > prob * dens * pk) return;
      const cr = clearance(p.x, p.z, 40); if (cr < (N.keepOut ?? railOff + 3.3) || cr < minCr || (N.noInfield && inside(p.x, p.z))) return;   // off every leg of the road, trunk well behind the barrier
      terrain.normal(p.x, p.z, _n, 5);
      if (_n.y < (far ? F.steepNy : F.minNy) || (far && _n.y < F.minNy && rng.next() > (_n.y - F.steepNy) / (F.minNy - F.steepNy) * 0.8 + 0.1)) return;   // cliffs stay bare; steep slopes carry a few clinging trees
      if (far || F.wallNy) { terrain.normal(p.x, p.z, _n, 18); if (_n.y < (F.wallNy ?? 0.62) && rng.next() > (F.wallKeep ?? 0.22)) return; }   // [polishN] F.wallNy / wallKeep: how steep a wall (over 18 m) still carries the odd tree, near and far   // a ledge on a rock wall carries the odd tree, not a hedge
      const y = terrain.height(p.x, p.z);
      if (perched(p.x, p.z, y, 1.1)) return;                          // [coll] no trunk on a cliff lip
      if (N.treeTop && y > N.treeTop + noise(p.x * 0.006, p.z * 0.006) * 45) return;   // [isl] the forest stops below the bare ash slopes
      if (level.waterY && y < level.waterY(p.x, p.z, ss) + 0.4) return;
      let name = pick(standOf(p.x, p.z), rng.next()), sc = N.treeScale ? N.treeScale(rng, name) : 0.62 + rng.next() * 0.52, tv = 0.82 + rng.next() * 0.3, yaw = rng.next() * 6.283, sy = N.treeSy ? N.treeSy[0] + rng.next() * N.treeSy[1] : 0.92 + rng.next() * 0.18;   // [polishN] N.treeSy: a squatter form (Utah junipers)   // [outback] N.treeScale: a map's own age spread
      if (N.stag && rng.next() < N.stag.rate) { name = N.stag.name; sc *= 0.9; }   // [outback] dead stags among the living
      if (far && N.farSwap && cr >= N.farSwap.minCr && N.farSwap.hash(p.x, p.z, 7) < N.farSwap.rate) name = N.farSwap.names[Math.floor(N.farSwap.hash(p.x, p.z, 8) * N.farSwap.names.length)];   // [koora-gum] N.farSwap: far woodland out of reach of every road as other (billboard) species; no random draw
      const rot = N.lean ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw)), (rng.next() - 0.5) * 2 * N.lean) : null;   // [outback] trunks lean
      if (N.keepOutBy && cr < (N.keepOutBy[name] ?? 0) * Math.max(1, sc)) return;
      if (N.flatBy && N.flatBy[name]) { terrain.normal(p.x, p.z, _n, 8); if (_n.y < N.flatBy[name]) return; }   // [polishN] N.flatBy: species whose canopy hangs below the trunk foot only on gentle ground (no leaves buried uphill)   // [polishN] N.keepOutBy: species whose low limbs spread wide stand further back (no limb over the run-off; after every draw of the random sequence, so the rest of the forest stays as it was)
      if (N.avoid && N.avoid(level, p.x, p.z)) return;                                                      // [sak]
      if (N.spacing) {                                                                                        // [sak] crowns of different kinds never interpenetrate
        const r = (N.spacing[name] || 3.5) * sc, gx = Math.floor(p.x / 10), gz = Math.floor(p.z / 10);
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of spGrid.get((gx + i) + ',' + (gz + j)) || []) { const d = Math.hypot(o.x - p.x, o.z - p.z), need = (o.r + r) * (o.name === name ? 0.55 : 1.0); if (d < need) return; }
        const key = gx + ',' + gz; if (!spGrid.has(key)) spGrid.set(key, []); spGrid.get(key).push({ x: p.x, z: p.z, r, name });
      }
      recs.push({ name, ss, tt, x: p.x, y, z: p.z, yaw, sc, tv, sy, rot, far, cr, lv: N.leafVar ? N.leafVar(p.x, p.z, name) : null });   // [koora-gum] lv: N.leafVar, a foliage colour per tree
      if (cr < railOff + 14) solids.push({ x: p.x, z: p.z, r: ((N.trunkR && N.trunkR[name]) || 0.35) * sc, fit: true });   // [gum] N.trunkR: the model's trunk radius at bumper height   // [hitbox] 14 (was 8): past an open edge the car reaches the trees further out
    };
    const gF = 7.5 / Math.sqrt(Math.min(1.3, Math.max(0.4, q)));     // fine enough to find the ledges on the walls
    for (let s = sA; s < sB; s += 8) for (let t = -nearT; t <= nearT; t += 8) await tree(s + (rng.next() - 0.5) * 8, t + (rng.next() - 0.5) * 8, false);
    for (let s = sA; s < sB; s += gF) {
      const T = Math.min(tr.val('w', s) + tr.val('run', s) * 1.3 + 260, F.farT);   // up the walls and along the rim: the skyline
      for (let t = nearT + gF * 0.5; t <= T; t += gF) for (const side of [-1, 1]) await tree(s + (rng.next() - 0.5) * gF, side * (t + (rng.next() - 0.5) * gF), true);
    }
    if (F.clump && !(typeof location !== 'undefined' && /[?&]noclump\b/.test(location.search))) {   // ?noclump: the old even spread (A/B)
      // [tells] the far woodland in clumps with clearings between (it read as evenly spaced from the climb): far-pass trees at
      // least C.minCr m off every road are thinned out where a two-octave noise is low, and the ones where it is high get a few
      // more around them. The extra trees draw from their own random sequence, so everything planted after this (bushes,
      // boulders and their colliders) is unchanged, and so are the trees near the road and their trunk colliders.
      const C = F.clump, cf = (x, z) => noise(x * C.f + 113, z * C.f - 57) * 0.62 + noise(x * C.f * 2.7 - 9, z * C.f * 2.7 + 41) * 0.38;
      const free = (r) => r.far && r.cr >= C.minCr, keep = recs.filter((r) => !free(r) || cf(r.x, r.z) > C.cut), seeds = keep.filter((r) => free(r) && cf(r.x, r.z) > C.dense);
      const n0 = recs.length; budgetRecs = recs.slice(); recs.length = 0; recs.push(...keep);
      const own = rng.r; rng.r = new RNG(7919).r;
      try { for (const r of seeds) for (let k = 0; k < C.add; k++) { const a = rng.next() * 6.283, d = C.r[0] + rng.next() * (C.r[1] - C.r[0]); await tree(r.ss + Math.cos(a) * d, r.tt + Math.sin(a) * d, true, C.boost, C.minCr); } } finally { rng.r = own; }
      level.natClump = { before: n0, thinned: n0 - keep.length, added: recs.length - keep.length, after: recs.length };
    }
      // Triangle budget: the mesh range shrinks until the densest spot on the course fits (tracks get redesigned, forests differ).
    const triOf = (n) => { const i = A.propInfo && A.propInfo(n); return i ? i.tris : 1500; };
    const B = ((N && N.treeBudget) || 430000) * Math.min(1.3, Math.max(0.35, q)); let worst = 0;   // [assets] N.treeBudget per map
    const midOf = (n) => (N.midLod && A.propInfo && A.propInfo(n + N.midLod) ? n + N.midLod : null), nearL = N.nearMesh || 45;   // [gum] N.midLod: a reduced mesh between the full one (within N.nearMesh m) and the impostor
    for (let s = sA; s < sB; s += 60) { const fx = tr.x(s), fz = tr.z(s); let sum = 0; for (const r of (budgetRecs || recs)) { const L = heavy(r.name) ? lodH : lod, dx = r.x - fx, dz = r.z - fz, d2 = dx * dx + dz * dz; if (d2 < L * L) sum += midOf(r.name) && d2 > nearL * nearL ? triOf(midOf(r.name)) : triOf(r.name); } if (sum > worst) worst = sum; }
    const kB = worst > B ? Math.max(0.42, Math.sqrt(B / worst)) : 1, lodT = Math.round(lod * kB), lodHT = Math.round(Math.max(40, lodH * kB));
    const fxT = treeFxFor(lodT), fxTH = treeFxFor(lodHT);
    level.natForest = { trees: recs.length, worstTris: Math.round(worst), meshRange: lodT, meshRangeHeavy: lodHT };
    level.natTrees = recs;   // [gum] the planted forest ({ name, ss, x, y, z, yaw, sc, sy, rot, cr }): dress_outback.js puts koalas in it
    // every tree exists twice: the real mesh inside the mesh range of the camera, its baked impostor beyond (handed over in the shader)
    const fxNear = (Ln) => (leaf) => popFx({ ...(leaf ? leafFx : FXDEF.bark)(Ln, N && N.snow), fade: [-2, -1, Ln - 0.01, Ln] });   // [gum] full mesh out at Ln...
    const fxMid = (Ln, L) => (leaf) => popFx({ ...(leaf ? leafFx : FXDEF.bark)(L, N && N.snow), fade: [Ln - 0.01, Ln, L - xBand(L), L] });   // ...the mid LOD in at the same point: each tree swaps whole (no dither: the two look alike)
    // [koora2] N.farLod / N.farMesh: a third mesh (trunk, limbs, the foliage masses; ~300-1500 tris) from the mesh range out to
    // farMesh m (x the tier's lodK), the impostor only beyond: the user saw trees "rendering in last second ... very 2D" (on
    // medium the mesh range is ~55 m, the crossed-card impostor stood in from there)
    const farOf = (n) => (N.farLod && A.propInfo && A.propInfo(n + N.farLod) ? n + N.farLod : null), farR = N.farMesh ? Math.round(N.farMesh * (level.q.lodK || 1)) : 0;
    const fxMidF = (Ln, L) => (leaf) => popFx({ ...(leaf ? leafFx : FXDEF.bark)(L, N && N.snow), fade: [Ln - 0.01, Ln, L - 0.01, L] });
    const fxFar = (L, F) => (leaf) => popFx({ ...(leaf ? leafFx : FXDEF.bark)(F, N && N.snow), fade: [L - 0.01, L, F - xBand(F), F] });
    level.natForest.farRange = farR;
    const impHue = (lv, v) => { const m = (lv[0] + lv[1] + lv[2]) / 3; return _c.setRGB((1 + (lv[0] / m - 1) * 0.6) * v, (1 + (lv[1] / m - 1) * 0.6) * v, (1 + (lv[2] / m - 1) * 0.6) * v); };   // [koora-gum] the tree's hue on its impostor
    const plant = async (r) => {   // [gum] one tree: its meshes and its impostor (also level.natPlant, for a map's own extra trees)
      const hv = heavy(r.name), L = hv ? lodHT : lodT, sink = (r.name.startsWith('pine') ? 1.0 : 0.25) * r.sc;   // the scanned pines flare out at the root: bury the flare
      const mid = midOf(r.name), Ln = Math.min(nearL, L - 20), o = { y: r.y, sink, tint: r.tv, sy: r.sy, ...wide, clear: r.clear ?? railOff + 3.3, rot: r.rot, leafRgb: r.lv };   // [koora-gum] leafRgb
      let ok;
      const far = farOf(r.name), F = far && farR > L + 40 ? farR : 0;   // [koora2]
      if (mid && Ln > 20) { ok = await put(r.name, r.ss, r.x, r.z, r.yaw, r.sc, { ...o, dist: [0, Ln + 2], fx: fxNear(Ln) }); await put(mid, r.ss, r.x, r.z, r.yaw, r.sc, { ...o, dist: [Ln - 4, F ? L + 2 : L + 26], fx: F ? fxMidF(Ln, L) : fxMid(Ln, L) }); }
      else ok = await put(r.name, r.ss, r.x, r.z, r.yaw, r.sc, { ...o, dist: [0, L + 26], fx: hv ? fxTH : fxT });
      if (F) await put(far, r.ss, r.x, r.z, r.yaw, r.sc, { ...o, maxInst: 8000, cast: false, dist: [L - 4, F + 26], fx: fxFar(L, F) });   // (no shadow: the far sun shadow map does not reach most of them)   // [koora2] the far mesh to F, swapped in whole at L
      if (imp && impGeo[r.name]) scatter.addRock('imp:' + r.name, { ...impGeo[r.name], material: hv ? impH : impM }, r.ss, r.x, r.y - sink, r.z, r.yaw, r.sc, (r.lv ? impHue(r.lv, r.tv * IMPK) : white(r.tv * IMPK * (r.name.startsWith('pine') ? IMPK_PINE : r.name.startsWith('cherry') ? IMPK_BLOSSOM : 1))), null, 0,
        { range: 1e7, back: 1e7, cast: false, sy: r.sy, fx: popFx(fxImp(F || L)), dist: [(F || L) - 62, treeRange + 10], rot: r.rot });   // [koora2] beyond the far mesh when there is one
      return ok;
    };
    for (const r of recs) await plant(r);
    level.natPlant = (r) => plant({ tv: 1, sy: 1, rot: null, y: terrain.height(r.x, r.z), ...r });   // [gum] dress_<map>.js: { name, ss, x, z, yaw, sc, [y, tv, sy, rot, clear] }
  }
  if (N && (N.bush || N.saplings)) {
    // ---- undergrowth between the grass and the trees: bushes in clumps, ferns near the road, saplings
    const B = N.bush, D = Math.max(Math.min(lod + 60, 230), POP.bush[0] + POP.bush[1] * q), o = { range: D + 400, back: D + 400, dist: [0, D + 2], maxInst: 7000 };   // [polishN] POP.bush: shrubs reach far enough that they never rise out of the ground in view of the car
    const fxB = { trample: true, wind: [0.05, 1.0, 0.012], transl: 0.5, snow: (B && B.snow) || 0, fade: [-2, -1, D * 0.6, D], shrink: true, ...(COVER_MIPS.on ? { solid: COVER_SOLID } : {}) };
    const fxFern = { trample: true, wind: [0.03, 0.3, 0.008], transl: 0.6, fade: [-2, -1, POP.fern * 0.7, POP.fern], shrink: true, ...(COVER_MIPS.on ? { solid: COVER_SOLID } : {}) };   // [polishN] ferns out to POP.fern (was 55-75 m)
    for (let s = sA; s < sB; s += 2.2) for (const side of [-1, 1]) {
      const u = rng.next(), off = (N.bushClear ?? 1.6) + Math.pow(u, 1.5) * 46, ss = s + (rng.next() - 0.5) * 2.2, tt = side * (railT(ss) + off);
      if (inRiver(ss, tt)) continue;   // [isl4] bushClear: the crowns kept off the rail
      const p = at(ss, tt), cl = noise(p.x * 0.03 + 77, p.z * 0.03), f = terrain.mask(p.x, p.z, 1);
      if (N.noInfield && inside(p.x, p.z)) continue;
      if (N.avoid && N.avoid(level, p.x, p.z)) continue;   // [sak]
      if (rng.next() > (0.2 + 0.5 * Math.max(0, cl) + 0.3 * f) * q * (B ? B.rate : 0.5) * (B && B.clump ? (B.clump + 1) * Math.pow(Math.min(1, Math.max(0, (cl + 0.35) / 0.9)), B.clump) : 1)) continue;   // [polishN] B.clump: shrubs in drifts and clumps with open grass between (same mean density)
      terrain.normal(p.x, p.z, _n, 2.5); if (_n.y < 0.68) continue; if (N.treeTop && terrain.height(p.x, p.z) > N.treeTop + 25) continue;
      const r = rng.next(), tv = 0.82 + rng.next() * 0.32;
      if (B && r < 0.6) {
        const sc = 0.5 + rng.next() * rng.next() * 1.5; if (perched(p.x, p.z, terrain.height(p.x, p.z), 0.95 * sc)) continue;   // [coll]
        const kind = B.kinds ? pick(B.kinds, rng.next()) : B.dry && rng.next() < B.dry ? 'bush_dry' : 'bush';   // (the same draws, in the same order)
        await put(kind, ss, p.x, p.z,   // [polishN] B.kinds: a map's own shrub species
          rng.next() * 6.283, sc, { sink: 0.14 * sc, rgb: bushRgb(B, kind, B.tints[Math.floor(rng.next() * B.tints.length)]), tint: tv, sy: 0.8 + rng.next() * 0.4, ...o, fx: fxB, clear: N.bushClear });
      } else if (B && B.fern && r < 0.6 + 0.22 * B.fern && off < 24 && q >= 0.9) {
        await put(rng.next() < 0.5 ? 'fern' : 'fern_b', ss, p.x, p.z, rng.next() * 6.283, 1.3 + rng.next() * 1.1, { sink: 0.02, tint: tv, rgb: [0.8, 0.9, 0.6], range: 480, back: 480, dist: [0, POP.fern + 2], maxInst: 1600, cast: false, fx: fxFern });
      } else if (N.saplings) {
        const name = pick(N.saplings, rng.next()), sc = 0.15 + rng.next() * 0.22; if (perched(p.x, p.z, terrain.height(p.x, p.z), 0.7)) continue;   // [coll]
        await put(name, ss, p.x, p.z, rng.next() * 6.283, sc, { sink: (name.startsWith('pine') ? 1.0 : 0.2) * sc, tint: tv, sy: 0.85 + rng.next() * 0.3, tag: 'sap', range: 600, back: 600, maxInst: 1500, dist: [0, POP.sap + 2], fx: treeFxFor(POP.sap) });   // [polishN] saplings out to POP.sap (was the tree mesh range, <= 170 m, with no impostor behind it)
      }
    }
    // [env3] B.far: scrub carried on up the open hillside past the roadside band (46 m), in drifts with grass between, from its
    // own random sequence (everything planted after this, the boulders and their colliders included, is unchanged); no colliders
    if (!ENV3_OFF && B && B.far) {
      const r2 = new RNG(id.length * 977 + 31), [f0, f1, fr] = B.far;
      for (let s = sA; s < sB; s += 3.2) for (const side of [-1, 1]) {
        const off = f0 + r2.next() * (f1 - f0), ss = s + (r2.next() - 0.5) * 3.2, tt = side * (railT(ss) + off), u = r2.next(), sc0 = r2.next(), yw = r2.next() * 6.283, tk = r2.next(), sy = r2.next(), tvr = r2.next();
        if (inRiver(ss, tt)) continue;
        const p = at(ss, tt), cl = noise(p.x * 0.018 + 41, p.z * 0.018 - 9);
        if (N.avoid && N.avoid(level, p.x, p.z)) continue;
        if (u > fr * q * Math.max(0, cl + 0.15) * 1.6) continue;                       // drifts along the contour, open grass between
        terrain.normal(p.x, p.z, _n, 2.5); if (_n.y < 0.7) continue; if (N.treeTop && terrain.height(p.x, p.z) > N.treeTop + 25) continue;
        const sc = 0.6 + sc0 * sc0 * 1.4;
        let rgb = B.tints[Math.floor(tk * 997) % B.tints.length], kind = B.kinds ? pick(B.kinds, tk) : B.dry && tk < B.dry ? 'bush_dry' : 'bush';
        if (B.farTints) {   // [env4] the tint by place (no draw from r2: the planting is unchanged), patches of dry and of dark chaparral
          const FT = B.farTints, dk = noise(p.x * 0.045 + 13, p.z * 0.045 - 7), dr = noise(p.x * 0.028 - 5, p.z * 0.028 + 21) + (tvr - 0.5) * 0.3;
          const set = dk > 0.32 ? FT.dark : dr > 0.22 ? FT.dry : FT.sage; rgb = set[Math.floor(tk * 997) % set.length];
          if (set === FT.dark && kind !== 'bush' && tk > 0.55) kind = 'bush';   // the chaparral clumps denser (the dense card shrub, darkened)
        }
        rgb = bushRgb(B, kind, rgb);
        await put(kind, ss, p.x, p.z, yw, sc,
          { sink: 0.14 * sc, rgb, tint: 0.82 + tvr * 0.32, sy: 0.8 + sy * 0.4, ...o, fx: fxB, clear: N.bushClear });
      }
    }
  }
  // ---- boulders, half buried, each with a couple of chips beside it (grass is planted around them in buildGrass)
  if (N && N.rocks) {
    const names = N.rockSet || ['boulder_a', 'boulder_b', 'boulder_c'], fxR = N.snow ? { snow: Math.min(0.75, N.snow * 1.5) } : null;   // [gapB] as much as the trees carry (Sakura's light dusting)
    for (let s = s0 - 30; s < s1 + 60; s += 6) {
      if (rng.next() > N.rocks) continue;
      const side = rng.next() < 0.5 ? -1 : 1, tt = side * (railT(s) + 2.2 + rng.next() * rng.next() * 30);
      if (inRiver(s, tt)) continue;
      const p = at(s, tt), sc = 0.5 + rng.next() * rng.next() * 1.9, tv = 0.85 + rng.next() * 0.25;
      const nm = names[Math.floor(rng.next() * 3)], yw = rng.next() * 6.283;
      if (!(await put(nm, s, p.x, p.z, yw, sc, { sink: 0.36 * sc, tint: tv, rgb: N.rockRgb, range: 420, fx: fxR, clear: railOff + 0.4 + 1.2 * sc + (N.rockClear || 0) }))) continue;
      rockSpots.push({ s, x: p.x, z: p.z, r: 1.15 * sc });
      { // [hitbox] a boulder near the road is solid where it stands proud of the ground (it was drawn only: a car off an open edge
        // drove through it): a circle the size of its narrower half-width, if it stands taller than a bumper after sinking
        const sz = (A.propInfo && A.propInfo(names[0]) && A.propInfo(names[0]).size) || [2.2, 1.5, 2.6], up = (sz[1] - 0.36) * sc;
        if (up > 0.3 && clearance(p.x, p.z, 40) < railOff + 14) {
          solids.push({ x: p.x, z: p.z, r: 0.42 * Math.min(sz[0], sz[2]) * sc, rigid: true, fit: true });
          if (N.rockFit) {   // [karstv5] (map opt-in) a long boulder gets a circle toward each end too: the middle one left its ends drawn only
            const fz = (A.propInfo && A.propInfo(nm) && A.propInfo(nm).size) || sz, L = Math.max(fz[0], fz[2]) * sc, Wd = Math.min(fz[0], fz[2]) * sc, rr = 0.42 * Wd, off = Math.max(0, L / 2 - rr) * 0.85;
            const ax = fz[2] >= fz[0] ? Math.sin(yw) : Math.cos(yw), az = fz[2] >= fz[0] ? Math.cos(yw) : -Math.sin(yw);
            if (off > 0.2) for (const k of [-1, 1]) solids.push({ x: p.x + ax * off * k, z: p.z + az * off * k, r: rr, rigid: true, fit: true });
          }
        }
      }
      for (let k = 0, n = Math.floor(rng.next() * 3.2); k < n; k++) { const a = rng.next() * 6.283, d = sc * (1.3 + rng.next() * 1.4), c = sc * (0.14 + rng.next() * 0.22); const qx = p.x + Math.cos(a) * d, qz = p.z + Math.sin(a) * d; if (await put(names[Math.floor(rng.next() * 3)], s, qx, qz, rng.next() * 6.283, c, { sink: 0.3 * c, tint: tv, rgb: N.rockRgb, range: 420, fx: fxR, cast: false })) {
        // [karstv5] the satellite stones round a boulder are solid too where they stand above a bumper near the road (they were drawn only)
        const sz = (A.propInfo && A.propInfo(names[0]) && A.propInfo(names[0]).size) || [2.2, 1.5, 2.6], up = (sz[1] - 0.3) * c;
        if (up > 0.3 && clearance(qx, qz, 40) < railOff + 14) solids.push({ x: qx, z: qz, r: 0.42 * Math.min(sz[0], sz[2]) * c, rigid: true, fit: true }); } }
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
    const D = POP.scrub, o = { range: D + 400, back: D + 400, dist: [0, D + 2], maxInst: 6000 }, fxS = { trample: true, wind: [0.03, 1.0, 0.01], transl: 0.2, fade: [-2, -1, D * 0.6, D], shrink: true, ...(COVER_MIPS.on ? { solid: COVER_SOLID } : {}) }, fxC = { fade: [-2, -1, D * 0.75, D], shrink: true };
    const oS = { ...o, dist: [0, 262], maxInst: 5000 }, fxSS = { ...fxS, fade: [-2, -1, 170, 260] };   // [polishN] out to 260 m (was 150: they rose out of the ground ahead)   // [imp] the sagebrush clumps (1.1k tris) only out to 150 m
    const plants = [['sage', 5], ['ephedra', 3], ['ephedra_lo', 2.4], ['black', 2.2], ['dead', 1.6], ['yucca', 0.5]];   // [rr2] Utah agave only now and then; the cacti (prickly pear, cholla) and banana yucca are dress_redrock.js (no saguaro look-alikes)
    for (let s = sA; s < sB; s += 2.0) for (const side of [-1, 1]) for (let rep2 = 0; rep2 < 2; rep2++) {
      const u = rng.next(), kind = pick(plants, rng.next());
      const ss = s + (rng.next() - 0.5) * 2, tt = side * (railT(ss) + 1.2 + Math.pow(u, 1.4) * 64), p = at(ss, tt);
      const cl = noise(p.x * 0.022 + 5, p.z * 0.022);                // scrub thickens where run-off gathers, thins on the bare pavement
      if (rng.next() > ((N.scrubBase ?? 0.16) + 0.6 * Math.max(0, cl + 0.2)) * Math.min(1.25, q)) continue;   // [polishN] N.scrubBase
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
      const PY = N.pinyon || { rate: 0.17, sc: [0.24, 0.16], sy: [0.55, 0.25], rgb: [0.62, 0.66, 0.5] };   // [polishN] N.pinyon: the map's own pinyon form
      if (rng.next() > PY.rate * Math.min(1.2, q)) continue;   // [imp] fewer: the junipers are real now (NATURE.redrock.stands), these are the pinyons among them; [rr2] a few more (pinyon-juniper woodland)
      const tt = side * (railT(s) + 6 + Math.pow(rng.next(), 0.8) * 150), p = at(s, tt);
      terrain.normal(p.x, p.z, _n, 3); if (_n.y < 0.93) continue;
      for (let k = 0, n = rng.next() < 0.3 ? 2 : 1; k < n; k++) {
        const a = rng.next() * 6.283, d = k * (2.5 + rng.next() * 3), sc = PY.sc[0] + rng.next() * PY.sc[1];
        await put('pine_c', s, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, rng.next() * 6.283, sc, { sink: 0.15, rgb: PY.rgb, tint: 0.8 + rng.next() * 0.25, sy: PY.sy[0] + rng.next() * PY.sy[1], range: 700, back: 700, clear: railOff + 3, fx: treeFx });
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
  try { buildGrassField(level); } catch (e) { console.warn('[env3] grass field skipped', e); }   // [env3] dense 3D blades round the camera (grassfield.js)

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
  // [rr] the two sandstone arch scans (longbow / arsenic, [new2]) were removed: open-backed shells that read as slabs floating
  // in front of the risers. Their props stay registered in assets.js / manifest.json, unused.

  // ---------------------------------------------------------------- lines of things along the road
  const along = async (name, { from = s0 - 20, to = s1 + 40, step, t, yaw = 0, keep = () => true, solid = 0, sink = 0, scale = 1, rangeM = 520, rec = null, clearM = 0.8, plan = null, rigid = false }) => {
    const list = [];
    for (let s = from; s < to; s += step) {
      if (!keep(s)) continue;
      const tt = typeof t === 'function' ? t(s) : t; if (inRiver(s, tt)) continue;
      const p = at(s, tt);
      const yw = p.h + (typeof yaw === 'function' ? yaw(s) : yaw);
      if (!(await put(name, s, p.x, p.z, yw, scale, { sink, range: rangeM, clear: railOff + clearM, dry: true }))) continue;
      list.push({ s, x: p.x, y: terrain.height(p.x, p.z) - sink, z: p.z, yaw: yw, sy: 1 });
    }
    if (plan) await plan(list);   // [gapE] e.g. taller poles where the line crosses the road
    for (const o of list) {
      await put(name, o.s, o.x, o.z, o.yaw, scale, { sink, range: rangeM, clear: railOff + clearM, sy: o.sy });
      if (rec) rec.push(o);
      if (solid) solids.push({ x: o.x, z: o.z, r: solid, pole: (!rigid && /^lamp/.test(name)) || undefined, rigid: rigid || undefined });   // [coll] light poles on slip bases: knocked down, not a wall; [gapB] rigid: set in concrete
    }
  };
  // [gapE] Power lines: where a span between two poles passes over the road (the inside of a bend, a hairpin, the leg below)
  // its lowest wire must clear the tarmac by 6 m at the sag point, as a real crossing span does; both poles of such a span are
  // taller ones (up to 1.9x, about 13 m). A span that would need more than that is not strung (the line goes under the road).
  const poleArms = async () => {
    const parts = await source(A, 'utility_pole', SRC), ys = [];
    for (const p of parts) { const P = p.lods[0].geometry.attributes.position; for (let i = 0; i < P.count; i++) if (Math.abs(P.getZ(i)) > 0.72) ys.push(P.getY(i)); }
    ys.sort((a, b) => a - b);
    const arms = []; for (let i = 0; i < ys.length; i++) if (i === ys.length - 1 || ys[i + 1] - ys[i] > 0.3) arms.push(ys[i]);   // top of each cross-arm cluster
    return arms;
  };
  const CABLE_SAG = 1.1, CROSS_CLEAR = 6.2, POLE_SY_MAX = 1.9;
  const span = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) <= 110;
  const planPoles = async (list) => {
    const arms = await poleArms(); if (!arms.length || !road || !road.nearest) return;
    const lo = arms.slice(-2)[0], N = {};
    for (let i = 0; i + 1 < list.length; i++) {
      const a = list[i], b = list[i + 1]; if (!span(a, b)) continue;
      const len = Math.hypot(a.x - b.x, a.z - b.z), drop = CABLE_SAG * (len / 60) ** 2, n = Math.max(8, Math.ceil(len));
      let need = 1;
      for (let k = 1; k < n; k++) {
        const u = k / n, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, base = a.y + (b.y - a.y) * u, sag = drop * 4 * u * (1 - u);
        road.nearest(x, base + lo - sag, z, 0.6, N); if (N.beyond > 0) continue;   // not over the tarmac (or within 0.6 m of its edge)
        const yR = base + lo - sag - N.dy; need = Math.max(need, (yR + CROSS_CLEAR + sag - base) / lo);
      }
      if (need <= 1) continue;
      if (need > POLE_SY_MAX) { a.cut = b; continue; }
      a.sy = Math.max(a.sy, need); b.sy = Math.max(b.sy, need);
    }
    level.poleLift = list.filter((o) => o.sy > 1).length;
  };
  const straight = (s) => Math.abs(tr.curvature(s)) < 0.004, poles = [];
  // [poles] Utility poles only where a real road has them, and only in runs, never the whole way: a rural line along part of
  // the valley road; on the Big Sur coast short service runs to the hillside houses (dress_coast.js puts them at these same
  // fractions of the course). Everywhere else none: circuits, the airfield, the alpine pass, Red Rock's canyon, the island,
  // the harbor and the lot; downtown Night City is undergrounded; Sakura's poles and wires stand in its villages (sakura_town.js).
  // Within a run the spacing wanders (38-64 m, real spans) and each pole stands a little in or out; the gap between two runs is
  // far longer than any span, so no wire is ever strung across it. along() walks a 4 m grid and keeps only the planned poles.
  const POLE_RUNS = { valley: [[0.07, 0.31], [0.56, 0.71]], coast: [[0.215, 0.335], [0.495, 0.545], [0.635, 0.685], [0.835, 0.885]] };
  const ph = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const poleRun = (key) => {
    const G = 4, rs = road.sStart ?? sA, rL = (road.sFinish ?? sB) - rs, want = new Set();
    for (const [f0, f1] of POLE_RUNS[key] || []) { let k = 0; for (let s = rs + rL * f0; s < rs + rL * f1; s += 38 + ph(s * 0.013 + k++) * 26) want.add(Math.round(s / G)); }
    const inRun = (s) => (POLE_RUNS[key] || []).some(([f0, f1]) => s > rs + rL * f0 - 20 && s < rs + rL * f1 + 20);
    return { from: G * Math.floor((s0 - 20) / G), step: G, keep: (s) => want.has(Math.round(s / G)), wob: (s) => (ph(Math.round(s / G) * 0.71) - 0.5) * 1.4, inRun };
  };
  const vPoles = poleRun('valley'), cPoles = poleRun('coast');
  if (id === 'valley') {
    // timber fence on the hill side of the straights; wooden lamp poles on the river side only where the power line runs
    // ([poles]: they read as a second pole line, so not the whole road)
    await along('fence_timber', { clearM: 2.2, step: 5, t: (s) => -(railT(s) + 5.5), yaw: Math.PI / 2, keep: (s) => straight(s) && Math.sin(s * 0.011) > -0.2, sink: 0.05 });
    await along('lamp_wood', { step: 64, t: (s) => railT(s) + 2.4, yaw: Math.PI / 2, solid: 0.22, keep: vPoles.inRun });
    await along('utility_pole', { from: vPoles.from, step: vPoles.step, keep: vPoles.keep, t: (s) => -(railT(s) + 3.4 + vPoles.wob(s)), yaw: Math.PI / 2, solid: 0.22, rec: poles, rangeM: 700, plan: planPoles });
  }
  if (id === 'heights') await along('lamp_arm', { step: 46, t: (s) => (Math.floor(s / 46) % 2 ? 1 : -1) * (railT(s) + 1.6), yaw: (s) => (Math.floor(s / 46) % 2 ? 1 : -1) * Math.PI / 2, keep: (s) => !straight(s), solid: 0.16 });
  // [isl] the library's real street furniture on the newer maps: on the coast, timber power poles with their lines on the
  // land side near the houses ([poles] runs above); arm lamps on the mountain bends
  if (id === 'coast') await along('utility_pole', { from: cPoles.from, step: cPoles.step, t: (s) => railT(s) + 3.6 + cPoles.wob(s), yaw: Math.PI / 2, solid: 0.22, rec: poles, rangeM: 700, plan: planPoles, keep: (s) => cPoles.keep(s) && !(tr.tags || []).some((g) => g.tag === 'bridge' && s > g.s0 - 12 && s < g.s1 + 12) });
  if (id === 'sakura') await along('lamp_arm', { step: 52, t: (s) => (Math.floor(s / 52) % 2 ? 1 : -1) * (railT(s) + 1.6), yaw: (s) => (Math.floor(s / 52) % 2 ? 1 : -1) * Math.PI / 2, keep: (s) => !straight(s) && !(tr.tags || []).some((g) => (g.tag === 'tunnel' || g.tag === 'bridge' || g.tag === 'loop' || g.tag === 'dam' || g.tag === 'arch') && s > g.s0 - 10 && s < g.s1 + 10), solid: 0.2, rigid: true, rangeM: 900 });   // [gapB] Sakura's lamps: steel poles in concrete footings (a collider, not a slip base), drawn out to 900 m
  level.utilityPoles = poles.map((o) => Math.round(o.s - (road.sStart ?? sA)));   // [poles] where they stand (m from the start), for audits
  // [nat] power lines strung between the poles (attachment points read from the pole mesh: the ends of its cross-arms)
  if (poles.length > 1) {
    const arms = await poleArms();
    const pts = (o) => arms.slice(-2).flatMap((y) => [-0.84, 0.84].map((zl) => new THREE.Vector3(o.x + Math.sin(o.yaw) * zl, o.y + y * (o.sy || 1) + 0.02, o.z + Math.cos(o.yaw) * zl)));   // [gapE] sy: a taller crossing pole
    const spans = [];
    for (let i = 0; i + 1 < poles.length; i++) { const a = poles[i], b = poles[i + 1]; if (!span(a, b) || a.cut === b) continue; const A2 = pts(a), B2 = pts(b); A2.forEach((v, k) => spans.push([v, B2[k]])); }
    if (spans.length && arms.length) {
      const m = new THREE.Mesh(cableGeo(spans, { sag: CABLE_SAG }), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6, metalness: 0.2 })); m.name = 'nat:cables'; m.castShadow = false; m.receiveShadow = false;
      level.root.add(m);
    }
  }

  // ---------------------------------------------------------------- road furniture: marker posts, chevrons and warning signs
  // [coll] Free-standing posts only where a real road has them: the alpine pass keeps its snow poles (for the ploughs, every
  // 30 m, never on a bridge or in a tunnel). Everywhere else the barrier carries its own reflectors, so no row of white
  // posts stands in front of it (they lined the Sakura bridge and every straight before).
  if (id === 'heights') {
    const post = 'snow_pole', gap = 30;
    for (let s = s0 - 10; s < s1 + 30; s += gap) for (const side of [-1, 1]) {
      const tt = side * (tr.val('rw', s) + 0.55); if (inRiver(s, tt)) continue;
      if ((tr.tags || []).some((g) => (g.tag === 'bridge' || g.tag === 'tunnel') && s > g.s0 - 6 && s < g.s1 + 6)) continue;
      if (N && N.avoid && N.avoid(level, at(s, tt).x, at(s, tt).z)) continue;   // [sak] none inside the tunnels
      const p = at(s, tt), yaw = p.h + Math.PI + (side > 0 ? -0.25 : 0.25), y = road.surface(p.x, p.z, s).y; if (await put(post, s, p.x, p.z, yaw, 1, { y, clear: 0.3, dry: true })) (level.softPosts || (level.softPosts = [])).push({ x: p.x, z: p.z, y, yaw, name: post, t: 0 });   // [hd] flexible delineators: soft contact in world.js updateCones, not rigid solids   // [nat] reflector toward the approaching driver
    }
  }
  // [sign] curve warnings, plaques and chevron / Leitwinkel boards drawn to each map's own national standard (dress_signs.js)
  if (SIGN_STYLE[id]) { try { await dressSigns(level, { clearance }); } catch (e) { console.warn('[drift] road signs failed', e); } }

  // [cine] the two road closures stand the library's real barriers (striped Jersey row, Type III ROAD CLOSED barricades, cones)
  // instead of the generated red and white blocks (maps set road.closureProps: false)
  // [gapB] maps in Japan close their road ends the Japanese way (closure_jp.js: striped A-frame barricades with flashing
  // lamps, red cones and cone bars, the 通行止 board, an LED arrow board) instead of the US Type III ROAD CLOSED set
  if (def.road.closureProps === false && JAPAN_MAPS.includes(id)) level.closureJP = buildJapaneseClosures(level);
  else if (def.road.closureProps === false && ['valley', 'heights', 'redrock', 'coast', 'sakura'].includes(id)) {
    for (const [k, l] of Object.entries(closureProps(level))) {
      const parts = await A.loadPropMeshes(k).catch(() => []);   // [hitbox] cones loose, barricades breakaway, the Jersey row solid (hitbox.js)
      for (const c of l) {
        if (CONE.test(k) && looseCone(level, parts, c[0], c[1], c[2], c[3], c[4])) continue;
        const sc = road.caps.reduce((b, cp) => (Math.hypot(cp.ax - c[0], cp.az - c[2]) < Math.hypot(b.ax - c[0], b.az - c[2]) ? cp : b), road.caps[0]);
        await put(k, sc.i * tr.ds, c[0], c[2], c[3], c[4], { y: c[1], clear: -1e4, range: 600 });
        propCollider(level, k, parts, c[0], c[1], c[2], c[3], c[4]);
      }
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
  if (id === 'redrock') { try { await dressRedrock(level, A); } catch (e) { console.warn('[rr2] Utah dressing failed', e); } }
  if (id === 'sakura') await dressSakura(level, A);   // [td]
  if (id === 'karst') { try { await dressKarst(level, A); } catch (e) { console.error('[karst] scenery failed', e); } }   // [karst]
  if (id === 'pg') { try { await dressPG(level, A); } catch (e) { console.warn('[pg] dressing failed', e); } }   // [pg]
  if (id === 'vine') { try { await dressVine(level, A); } catch (e) { console.warn('[vine] dressing failed', e); } }   // [vine]
  if (id === 'highland') { try { await dressHighland(level, A); } catch (e) { console.warn('[highland] dressing failed', e); } }   // [highland]
  if (id === 'circuit' || id === 'cota') await dressCircuit(level, A, put, at, rng, { clearance, railOff });   // [nat]
  if (id === 'outback') await dressOutback(level, A, put, at, rng, { clearance, railOff });   // [outback]
  if (POLISH_ROCKS[id]) { const r = new RNG(id.length * 977 + 13); for (const o of [].concat(POLISH_ROCKS[id])) { try { await cliffOutcrops(level, A, put, clearance, r, o); } catch (e) { console.warn('[polishN] cliff rocks failed', e); } } }   // [polishN]
}
// [polishN] rock relief on the steep faces (polish_rocks.js): the scanned cliff stack sunk into the walls along the contour,
// fallen blocks below. Skyreach Valley: grey granite stacks on the canyon walls (where the trees are gone now). Red Rock:
// the same stack graded to red sandstone over the escarpments and slot-canyon walls, talus fans of sandstone blocks.
// [polishN] the scan is a grey-buff granite: graded to the walls' Navajo sandstone (sampled from the shots: lit wall ~212/123/80,
// shade deep red), more red and less green / blue than the first try, which read grey-brown against the walls in shade
const RR_SAND = [1.42, 0.76, 0.48], RR_TALUS = [1.38, 0.76, 0.5];
const POLISH_ROCKS = {
  valley: { name: 'pn_outcrop', rgb: [0.76, 0.79, 0.84], tint: [0.8, 0.25], sc: [0.6, 0.8], sy: [0.8, 0.7], sink: 1.5, max: 70, step: 18, rate: 0.6, reach: [16, 170], ny: [0.3, 0.8], gap: 24,
    fan: { names: ['boulder_a', 'boulder_b', 'boulder_c'], per: 4, sc: [0.6, 1.0], reach: 22 },
    shrubs: { name: 'bush', per: 6, sc: [0.35, 0.5], tints: [[0.42, 0.46, 0.3], [0.55, 0.4, 0.26], [0.36, 0.42, 0.28], [0.6, 0.48, 0.3]] } },   // dark, dusty: they must not read as confetti again
  // Glacier Pass: cool grey gneiss stacks on the bare faces above and below the road (the snow stays on the gentle ground)
  heights: { name: 'pn_outcrop', rgb: [0.72, 0.75, 0.8], tint: [0.85, 0.25], sc: [0.6, 0.8], sy: [0.8, 0.7], sink: 1.5, max: 60, step: 18, rate: 0.55, reach: [16, 170], ny: [0.3, 0.75], gap: 24,
    fan: { names: ['boulder_a', 'boulder_b', 'boulder_c'], per: 3, sc: [0.6, 1.0], reach: 20 } },
  redrock: [
    { name: 'pn_outcrop', rgb: RR_SAND, tint: [1.04, 0.22], sc: [0.9, 1.0], sy: [0.9, 0.9], sink: 1.4, max: 70, step: 16, rate: 0.7, reach: [16, 150], ny: [0.22, 0.8], gap: 24 },
    // the sheer walls: flakes and buttresses standing at their feet (tall: sy), talus fans of blocks spilling toward the road
    { name: 'pn_outcrop', foot: true, rgb: RR_SAND, tint: [1.04, 0.22], sc: [0.8, 0.9], sy: [1.3, 1.4], sink: 0.25, max: 90, step: 22, rate: 0.75, reach: [16, 90], gap: 26,
      fan: { names: ['koora_boulder', 'koora_slab', 'koora_boulder'], per: 7, rgb: RR_TALUS, sc: [0.5, 1.1], reach: 22 } },
  ],
};
const _n = new THREE.Vector3(), _pq = {};
