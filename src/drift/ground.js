// Ground look per map.
//   GROUND      : the layered photo ground (src/run/terrain.js, TERRAIN_PBR): six texture layers per map with fixed roles
//                 0 rock (triplanar, steep faces)   1 scree (cliff feet, river bars)   2 base ground
//                 3 patches (bare earth / cracked clay / ...)   4 road shoulder   5 cover (snow / leaf litter / drift sand)
//                 plus the knobs that drive where each one appears and the car-scale rock shaping of the bake.
//   LAYERS, REAL_PAL, REAL_BIOME : the older three-layer photo mode, kept as the fallback when a layer set fails to load.
import { ENV3_OFF } from './env3.js';   // [env3]
export const LAYERS = {
  lot: { rock: 'concrete', ground: 'concrete', cover: 'concrete' },
  valley: { rock: 'rock', ground: 'grass', cover: 'grass' },
  heights: { rock: 'rock', ground: 'grass_dry', cover: 'snow' },
  redrock: { rock: 'rock_red', ground: 'sand', cover: 'sand' },
  ring: { rock: 'concrete_wall', ground: 'concrete', cover: 'concrete' },
};
// neutral tints: with real photo textures the terrain palette only nudges the colour
export const REAL_PAL = {
  valley: { rock1: 0xc6c2ba, rock2: 0xb0aaa2, rock3: 0xcec6b6, grnd1: 0xb2bc94, grnd2: 0xbcb88e, cover: 0xb2bc94, scree: 0xa69a86, wet: 0x6c6458, forest: 0x70805a },
  heights: { rock1: 0xc4c6ca, rock2: 0xb0b2b8, rock3: 0xccc8c0, grnd1: 0xb8b49a, grnd2: 0xc0b896, cover: 0xeef1f6, scree: 0xa8a8a6, wet: 0x7c8084, forest: 0x6e7a62 },
  lot: { rock1: 0xa8a8aa, rock2: 0x9c9c9e, rock3: 0xb0b0b0, grnd1: 0xa4a4a6, grnd2: 0x9a9a9c, cover: 0xa4a4a6, scree: 0x9c9c9e, wet: 0x707074, forest: 0xa4a4a6 },
  ring: { rock1: 0xb8bcc6, rock2: 0xa8acb8, rock3: 0xc0c2c8, grnd1: 0xb4b8c2, grnd2: 0xa8acb6, cover: 0xb4b8c2, scree: 0xa6aab4, wet: 0x8a8e98, forest: 0xb4b8c2 },
  redrock: { rock1: 0xd0bcae, rock2: 0xc2aa9c, rock3: 0xdcc8b4, grnd1: 0xb49474, grnd2: 0xbc9c78, cover: 0xb89876, scree: 0xb08c70, wet: 0x9a8676, forest: 0xb8a890 },
};
// with photo textures the procedural strata / forest tint are switched off and rock takes over a little earlier
export const REAL_BIOME = { strataAmt: 0, forestAmt: 0.25, tex: [0.09, 0.24, 0.2, 1.5] };

// ---------------------------------------------------------------------------------------------------------------
// kind: 0 meadow valley, 1 snow, 2 desert, 3 concrete apron, 4 station hull.
// sets: the six layers; tile: metres per repeat up close (a 4.3x larger rotated copy takes over with distance);
// tint: linear multiplier per layer. Everything else is documented where terrain.js reads it (uGA..uGD).
// shape: car-scale rock shaping baked into the height field beyond the road zone (see Terrain.bake, pass 2c):
//   band: height of one cliff + talus band (m), benchGrade: slope of the wooded talus benches (rise/run; trees need < 1),
//   benchShare: share of a band's width that is bench, banded: minimum share of the walls that is banded (the rest is plain slope),
//   warp / tilt: how far the bands wander (m) and dip, flute / fluteGap: ribs on the faces (m), gully: chutes (m), rough: lumps (m).
export const GROUND = {
  valley: {
    kind: 0,
    sets: ['rock', 'scree', 'grass', 'verge', 'gravel_pale', 'forest_floor'],
    tile: [7.5, 3.2, 2.6, 3.4, 2.2, 3.0],
    tint: [[1.02, 0.98, 0.93], [0.96, 0.93, 0.88], [0.92, 0.96, 0.70], [0.86, 0.9, 0.84], [0.92, 0.9, 0.86], [1.3, 1.25, 1.0]],
    varA: [1.08, 1.02, 0.78], varB: [0.86, 1.0, 0.8],             // meadow drifts between sun-dried and lush
    rockLo: 0.36, rockHi: 0.5, scree: 1, alt: 1, shoulder: [1.9, 1.6], coverAlt: 1e6, coverSoft: 30, coverSlope: 0.5,
    strata: 0.0, strataScale: 0.05, streak: 0.5, strA: [1, 1, 1], strB: [0.78, 0.76, 0.74], normal: 1.05, wet: 0.5, litter: 0.6,
    water: { shallow: 0x35523f, deep: 0x0c1f1d, bed: 0x3a352b, foam: 0xd8d4c8, wall: 0x4a4640, flow: 1.1 },   // a mountain river at dusk: dark green depth, the colour comes from the sky
    mtnRamp: [0.5, 2.7],          // the high ground starts further back: a cliff by the road, wooded slopes above it
    shape: { band: 34, benchGrade: 0.5, benchShare: 0.62, banded: 0.12, warp: 56, tilt: 0.07, flute: 1.6, fluteGap: 14, gully: 8, steepLo: 0.5, steepHi: 1.0, rough: 0.35 },
  },
  heights: {
    kind: 1,
    sets: ['rock', 'scree', 'grass_dry', 'verge', 'snow_dirty', 'snow'],
    tile: [7.5, 3.2, 2.8, 3.4, 3.2, 4.5],
    // [gp] rock a step lighter (it read as flat dark slabs); terrain.js TG_KIND 1 adds hue / tone drift, dipping beds, seeps and
    // snow on the ledges; more run-off streaks and normal detail on the faces
    tint: [[0.74, 0.75, 0.78], [0.72, 0.73, 0.76], [0.9, 0.86, 0.72], [0.85, 0.82, 0.8], [0.84, 0.83, 0.82], [1.0, 1.0, 1.0]],
    varA: [1, 1, 1], varB: [0.9, 0.92, 0.9],
    rockLo: 0.34, rockHi: 0.48, scree: 0.8, alt: 0.6, shoulder: [3.4, 2.6], coverAlt: 236, coverSoft: 26, coverSlope: 0.36,
    strata: 0.0, strataScale: 0.05, streak: 0.55, strA: [1, 1, 1], strB: [0.8, 0.8, 0.82], normal: 1.25, wet: 0.2,
    mtnRamp: [0.45, 2.7],
    // [gp] ribs: buttresses and couloirs down the big walls (5 m relief, ~46 m apart) with crags (9 m, 1.6 m relief): no planar faces
    shape: { band: 30, benchGrade: 0.55, benchShare: 0.55, banded: 0.08, warp: 60, tilt: 0.14, flute: 3.0, fluteGap: 12, gully: 11, steepLo: 0.5, steepHi: 1.0, rough: 0.7,
      ribs: [5, 46, 9, 1.6] },
  },
  // [rr] Red Rock: Colorado Plateau canyon country. Layered Navajo / Wingate sandstone on the faces (Poly Haven cliff_side,
  // recoloured), red talus on the benches, desert pavement on the flats, cracked clay in the low pans, coarse grit on the
  // shoulders, red drift sand in the lee. The shaping pass turns every slope into level treads and sheer jointed risers
  // (shape.ledge, TG_LEDGE in terrain.js) instead of smooth bowls.
  redrock: {
    kind: 2,
    sets: ['navajo_cliff', 'scree_red', 'desert_pave', 'mud_cracked', 'desert_gravel', 'sand_ripple'],
    tile: [9, 3.4, 3.0, 3.6, 2.4, 4.6],
    tint: [[1.0, 0.98, 0.98], [0.86, 0.76, 0.72], [0.98, 0.9, 0.88], [1.0, 0.92, 0.9], [0.96, 0.94, 0.92], [1.06, 0.78, 0.58]],
    varA: [1.06, 0.99, 0.93], varB: [0.84, 0.77, 0.75],
    rockLo: 0.2, rockHi: 0.32, scree: 1, alt: 0.55, shoulder: [1.8, 1.5], coverAlt: 1e6, coverSoft: 30, coverSlope: 0.3,
    strata: 0.85, strataScale: 0.06, streak: 0.8, strA: [1.1, 0.97, 0.88], strB: [0.8, 0.62, 0.56], normal: 1.15, wet: 0,
    shape: { band: 15, benchGrade: 0.08, benchShare: 0.6, banded: 0.95, warp: 22, tilt: 0.02, flute: 0.9, fluteGap: 9, gully: 4, steepLo: 0.22, steepHi: 0.55, rough: 0.35,
      ledge: [0.7, 0.22, 12, 0.12] },
  },
  lot: {
    kind: 3,
    sets: ['concrete', 'concrete_cracked', 'concrete', 'concrete_cracked', 'concrete', 'concrete'], unique: 2,
    tile: [6, 5, 6, 5, 6, 6],
    tint: [[0.8, 0.8, 0.82], [0.72, 0.72, 0.74], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    varA: [1, 1, 1], varB: [1, 1, 1], rockLo: 0.3, rockHi: 0.45, normal: 1.0, wet: 0.6,
  },
  ring: {
    kind: 4, metalInH: true,
    sets: ['hull', 'hull', 'hull', 'hull', 'hull', 'hull'], unique: 1,
    tile: [8, 8, 8, 8, 8, 8],
    tint: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    varA: [1, 1, 1], varB: [1, 1, 1], rockLo: 0.3, rockHi: 0.45, normal: 1.0, wet: 0,
  },
};

// the purpose-built circuit: mown infield turf right up to the curbs, a narrow strip of marbles and gravel at the edge,
// bare earth only where it is worn, no leaf litter; the hills around it keep the valley's rock
GROUND.circuit = { ...GROUND.valley, tile: [7.5, 3.2, 2.2, 3.4, 2.2, 3.0],
  tint: [[1.02, 0.98, 0.93], [0.96, 0.93, 0.88], [0.8, 1.0, 0.62], [0.86, 0.9, 0.84], [0.92, 0.9, 0.86], [1.3, 1.25, 1.0]],
  varA: [1.04, 1.02, 0.9], varB: [0.94, 1.0, 0.92], alt: 0.45, shoulder: [0.9, 1.2], litter: 0, water: undefined };
LAYERS.circuit = LAYERS.valley; REAL_PAL.circuit = REAL_PAL.valley;
// [td] Lone Star: the same venue ground, sun-dried (straw-coloured turf, paler earth)
GROUND.cota = { ...GROUND.circuit, tint: [[1.06, 1.0, 0.9], [1.02, 0.96, 0.84], [1.12, 1.0, 0.52], [1.0, 0.94, 0.74], [0.98, 0.93, 0.84], [1.35, 1.22, 0.9]] };
LAYERS.cota = LAYERS.valley; REAL_PAL.cota = REAL_PAL.valley;
// [td] Harbor Yard stands on the lot's concrete. It must have a GROUND entry: without one the terrain falls back to three
// separate layer textures, and with the headlight cookies of a night map that is more than 16 samplers in one shader.
// [td] Airfield: the Lone Star's dried turf, a shade paler. Needs its own entry (see the harbor note about the sampler limit).
GROUND.airfield = { ...GROUND.cota, tint: [[1.06, 1.0, 0.9], [1.04, 0.98, 0.84], [1.2, 1.04, 0.56], [1.04, 0.96, 0.74], [1.0, 0.94, 0.84], [1.38, 1.24, 0.9]] }; LAYERS.airfield = LAYERS.valley; REAL_PAL.airfield = REAL_PAL.valley;
// [td] island: dark volcanic rock and scree, black-brown sand, deep green cover
// [isl] Volcano Island: vesicular basalt on the faces, scoria and ash above the vegetation line, lush tropical turf, red-brown
// volcanic earth, a sand shore (black in places) with a wet swash band at the waterline, jungle litter under the trees.
GROUND.island = { ...GROUND.valley,
  sets: ['basalt', 'cinder', 'grass', 'verge', 'sand', 'forest_floor'],
  tile: [7, 3.4, 2.6, 3.4, 3.6, 3.0],
  tint: [[1.25, 1.22, 1.2], [1.85, 1.72, 1.6], [0.74, 0.98, 0.56], [0.8, 0.66, 0.56], [1.04, 0.98, 0.9], [0.95, 0.95, 0.8]],
  varA: [1.0, 1.05, 0.84], varB: [0.84, 0.96, 0.78], rockLo: 0.5, rockHi: 0.66, scree: 1, alt: 0.35, litter: 0.7, wet: 0.4,
  beach: { h: 3.6, black: 0.6, wet: 1.0, ash: [175, 45] }, water: undefined, mtnRamp: undefined,
  // the volcano's flanks: stacked lava-flow ledges broken by chutes, rubble at their feet, all wandering and dipping
  shape: { band: 20, benchGrade: 0.75, benchShare: 0.3, banded: 0.0, warp: 46, tilt: 0.06, flute: 1.4, fluteGap: 9, gully: 7, steepLo: 0.5, steepHi: 0.95, rough: 0.55 } };
LAYERS.island = LAYERS.valley; REAL_PAL.island = REAL_PAL.valley;
// [td] coast: golden dry grass. [cc2] The bluffs are bedded sandstone and shale (the layered cliff photo, graded to buff and grey
// in terrain.js TG_COAST), a crumbly terrace cap under the brow, cobbles and pocket beaches of pale sand at the foot, a wet tide
// band; the sea cliffs and road cuts are shaped into thin dipping beds (ledges a few metres apart, gullies, slumps).
GROUND.coast = { ...GROUND.cota,
  sets: ['navajo_cliff', 'scree', 'grass', 'verge', 'sand', 'forest_floor'],
  tile: [7, 3.2, 2.2, 3.4, 3.2, 3.0],
  tint: [[1.0, 1.0, 1.0], [0.92, 0.88, 0.82], ...GROUND.cota.tint.slice(2, 4), [1.06, 1.02, 0.96], GROUND.cota.tint[5]],
  rockLo: 0.34, rockHi: 0.48, normal: 1.2,
  coast: { beach: 2.6, terrace: 1, dip: 0.06 },
  shape: { band: 7, benchGrade: 1.1, benchShare: 0.28, banded: 0.55, warp: 16, tilt: 0.06, flute: 0.9, fluteGap: 6, gully: 4.5, steepLo: 0.6, steepHi: 1.15, rough: 0.45 } };
LAYERS.coast = LAYERS.valley; REAL_PAL.coast = REAL_PAL.valley;
GROUND.sakura = { ...GROUND.valley, scree3: true, rockLo: 0.31, rockHi: 0.45,   // [cut2] the road cuts' faces: rock a little sooner, and the scree three-way projected (no smear)
  shoulder: [2.0, 2.6], dust: { amount: 0.34, alt: 300, soft: 60, sparkle: 1 },   // [gapB] a sparse late-season dusting (was 0.75), the gravel shoulder blending wider into the verge
  water: { shallow: 0x2e5a60, deep: 0x0c2634, bed: 0x3a3a34, foam: 0xdfe4e4, wall: 0x3a3c3a, flow: 0 } }; LAYERS.sakura = LAYERS.valley; REAL_PAL.sakura = REAL_PAL.valley;   // [td] sakura pass: the valley's green slopes
// [karst] Karst Peaks: the massif in the same pale quartz sandstone as the pillars (karst_cliff), stepped in vertical bands with
// wooded benches between (shape), lush wet green turf and leaf litter on the benches, no snow dust
GROUND.karst = { ...GROUND.valley, sets: ['karst_cliff', 'scree', 'grass', 'verge', 'gravel_pale', 'forest_floor'], scree3: true, rockLo: 0.27, rockHi: 0.5,   // [karstv2] a wider rock/scree blend (the cut banks' toe read as a saw-tooth of triangles)
  tint: [[0.7, 0.74, 0.68], [0.66, 0.7, 0.62], [0.6, 0.84, 0.46], [0.78, 0.84, 0.72], [0.86, 0.86, 0.84], [0.9, 1.0, 0.8]],
  varA: [0.9, 1.04, 0.72], varB: [0.76, 0.94, 0.7], shoulder: [1.6, 1.8], streak: 0.8, wet: 0.8, litter: 0.8, normal: 1.45, rockVar: true, rockSkip: true,   // [kperf] rockSkip: turf / scree not sampled under whole rock (terrain.js TG_ROCKSKIP, the same pixels)   // [karstv2] deeper relief, tone drift / beds / seeps on the faces (the scanned rock)
  // [karstv5] the faces were a flat terraced wall in horizontal bands (the user: 'generic flat unrealistic wall'): quartzite
  // breaks along vertical joints, so no forced banding, few benches, deep vertical flutes and gullies, strong buttresses and crags
  shape: { band: 24, benchGrade: 0.4, benchShare: 0.16, banded: 0.0, warp: 64, tilt: 0.03, flute: 5.0, fluteGap: 6.5, gully: 15, steepLo: 0.45, steepHi: 1.0, rough: 0.85, ribs: [9, 26, 6, 2.6] },
  water: { shallow: 0x2e5a50, deep: 0x0c2a26, bed: 0x3a3a34, foam: 0xdfe4e4, wall: 0x3a3c3a, flow: 0.4 } }; LAYERS.karst = LAYERS.valley; REAL_PAL.karst = REAL_PAL.valley;
// [city2] night city: what little terrain still shows near the road at street level (inside corners, under the closures) is
// plain cast concrete in the pads' tone, not the stained / cracked apron of the lot
GROUND.city = { ...GROUND.lot, sets: ['concrete', 'concrete', 'concrete', 'concrete', 'concrete', 'concrete'], unique: 1, tint: [[0.62, 0.61, 0.6], [0.62, 0.61, 0.6], [0.66, 0.65, 0.63], [0.66, 0.65, 0.63], [0.66, 0.65, 0.63], [0.66, 0.65, 0.63]], wet: 0 };
LAYERS.city = LAYERS.lot; REAL_PAL.city = REAL_PAL.lot;
// [vine] Vineyard Hills: sun-dried late-summer turf, worked vineyard earth for the litter layer
GROUND.vine = { ...GROUND.cota, sets: ['rock', 'scree', 'grass', 'verge', 'gravel_pale', 'vine_soil'], tint: [[0.8, 0.75, 0.64], [0.84, 0.78, 0.66], [1.06, 1.0, 0.6], [1.02, 0.95, 0.78], [0.98, 0.94, 0.86], [1.0, 0.95, 0.88]], varA: [1.12, 1.02, 0.72], varB: [0.9, 1.0, 0.8], rockLo: 0.56, rockHi: 0.72, shape: null };   // soft clay hills: no cliff bands. [vine2] rock / scree a shade darker and browner (the cut outside the borgo sweeper read as a pale bare slab)
LAYERS.vine = LAYERS.valley; REAL_PAL.vine = REAL_PAL.valley;
GROUND.pg = GROUND.circuit; LAYERS.pg = LAYERS.valley; REAL_PAL.pg = REAL_PAL.valley;   // [pg] mown turf round the proving ground
GROUND.harbor = GROUND.lot; LAYERS.harbor = LAYERS.lot; REAL_PAL.harbor = REAL_PAL.lot;

// [outback] Mount Koora: sun-cured golden grass over red laterite, bare red earth where it is worn or thin, red bulldust under
// the gums and in the hollows, ochre sandstone (the layered cliff scan) on the steep faces with red rubble at their feet, coarse
// grit on the shoulders. Kind 0 (meadow rules): rock on the slopes, earth patches by noise, dust as the litter under trees.
GROUND.outback = { ...GROUND.valley,
  // [outback] graded to the real ranges in late light (Flinders / Bathurst): pale straw and khaki grass, grey-brown leaf litter
  // under the gums, bare earth (warm, not red) where the grass thins, weathered grey-buff sandstone with ochre bands on the faces
  // and grey-brown rubble below them; red shows on the cuts and eroded banks (rock / scree on the steep ground) only
  sets: ['koora_cliff', 'koora_scree', 'gold_grass', 'verge', 'desert_gravel', 'forest_floor'],
  tile: [8, 3.4, 2.8, 3.4, 2.4, 3.0],
  // [koora2] richer (the user: "very light"): ochre-red cuts and rubble, deep golden cured grass, red-brown bare earth, darker litter
  tint: [[0.98, 0.82, 0.7], [1.0, 0.78, 0.64], [0.96, 0.88, 0.64], [1.02, 0.76, 0.58], [0.94, 0.82, 0.7], [0.74, 0.64, 0.54]],
  // large, soft macro drift (bleached straw / a darker, redder shade), patches of bare earth kept thin
  varA: [1.06, 1.02, 0.9], varB: [0.8, 0.72, 0.64], rockLo: 0.42, rockHi: 0.6, scree: 0.7, alt: 0.42, shoulder: [1.1, 1.3], litter: 0.75, normal: 1.35, wet: 0, water: undefined,
  shape: { band: 9, benchGrade: 0.5, benchShare: 0.5, banded: 0.35, warp: 30, tilt: 0.03, flute: 0.8, fluteGap: 8, gully: 4, steepLo: 0.45, steepHi: 0.9, rough: 0.35 } };
LAYERS.outback = LAYERS.redrock; REAL_PAL.outback = REAL_PAL.redrock;
// [highland] Highland Pass: tawny moor grass, heather on the slopes and in drifts, lichen-grey gneiss on the crags and cuts, grey
// scree below them, black peat in the wet hollows (the cover layer, where the tree mask is high: there are few trees, so it
// lies in the boggy patches), a pale gravel shoulder
GROUND.highland = { ...GROUND.valley,
  sets: ['hl_rock', 'scree', 'hl_grass', 'hl_heather', 'gravel_pale', 'hl_peat'],   // [hlpolish] shoulder: grey road gravel (the red-brown earth read as a dirt band along every edge)
  tile: [7, 3.2, 2.6, 2.8, 1.6, 3.0],
  tint: [[0.92, 0.94, 0.96], [0.8, 0.8, 0.82], [0.9, 0.86, 0.8], [1.06, 0.98, 1.06], [0.7, 0.7, 0.69], [0.9, 0.86, 0.82]],
  varA: [1.0, 0.96, 0.9], varB: [0.88, 0.88, 0.86], rockLo: 0.56, rockHi: 0.8, scree: 0.7, alt: 0.85, litter: 0.9, wet: 0.6, normal: 1.5, feather: true,   // [highland2] TG_FEATHER: feathered, slope-streaked patch edges
  shoulder: [0.6, 1.6], water: undefined, mtnRamp: undefined,   // [hlpolish] a narrow gravel strip feathering out into the grass
  shape: { band: 16, benchGrade: 0.7, benchShare: 0.42, banded: 0.08,   // [hlpolish2] banded 0.4 -> 0.08: the benches stepped every slope into terraces (stripes in the light)
    warp: 34, tilt: 0.1, flute: 2.2, fluteGap: 10, gully: 9, steepLo: 0.5, steepHi: 0.95, rough: 0.8,
    ribs: [4, 40, 8, 1.4] } };   // [highland2] crags: rock bands and buttresses, gullies and scree on the steep faces (was smooth)
LAYERS.highland = LAYERS.valley; REAL_PAL.highland = REAL_PAL.valley;

// [polishN] photoreal pass on the older nature maps. Set last, after every map above has spread from these entries, so it
// changes only the map named (Sakura, the circuits, the island ... keep what they copied).
// Skyreach Valley: jointed granite with moss and grass in its joints on the walls (Poly Haven aerial_rocks_02; was the pale,
// even grey cliff photo that read as a flat sheet in the sunset), angular grey talus below (gray_rocks), and the Highland
// pass's feathered, slope-streaked patch edges between meadow, bare earth and leaf litter
GROUND.valley = { ...GROUND.valley, sets: ['vl_cliff', 'vl_scree', 'grass', 'verge', 'gravel_pale', 'forest_floor'], tile: [8.5, 4.4, 2.6, 3.4, 2.2, 3.0],
  tint: [[0.96, 0.95, 0.9], [0.92, 0.9, 0.86], ...GROUND.valley.tint.slice(2)], feather: true, normal: 1.5, rockVar: true };
// [env3] the walls and cuts: a real vertical rock-face scan (Poly Haven rock_face_04: fractured, jointed; graded weathered grey)
// at its real scale instead of the aerial boulder-field photo (aerial_rocks_02 stood on edge read as smeared, stretched blobs);
// the scree projected three ways on the steep cuts (a top-down projection streaked it down the faces) and the run-off streaks
// (noise stretched 15x down the fall line) toned down to a hint
if (!ENV3_OFF) GROUND.valley = { ...GROUND.valley, sets: ['vl_cliff3', ...GROUND.valley.sets.slice(1)], tile: [5.0, ...GROUND.valley.tile.slice(1)],
  tint: [[0.94, 0.93, 0.9], ...GROUND.valley.tint.slice(1)], scree3: true, streak: 0.18 };   // [polishN] pass 2: deeper relief in the walls (1.25 -> 1.5), Glacier Pass's tone drift, beds and seeps on the faces
// Glacier Pass: the snow cover keeps its clean albedo but carries the relief of a real wind-packed snow scan (gp_snow: Poly Haven
// snow_02 normal / height; the generated set read as a flat white sheet in the low sun), a step more normal detail overall
GROUND.heights = { ...GROUND.heights, sets: ['rock', 'scree', 'grass_dry', 'verge', 'snow_dirty', 'gp_snow'], tile: [7.5, 3.2, 2.8, 3.4, 3.2, 3.6], normal: 1.4 };
// Coastal Cliffs: golden grass, bare earth and litter feather into each other along the fall line (hard noise-edged patches
// read as a painted sheet from the air)
GROUND.coast = { ...GROUND.coast, feather: true };
// The circuits: mowing stripes parallel to the track across the run-off grass (terrain.js TG_MOW), the hills beyond feathered
// and the hills beyond the fences stay grass (the rubble came through on every 15-20 degree slope as bald dirt patches); the
// turf a shade deeper and less saturated (it read as bright game-green), drifting more between lush and dry
GROUND.circuit = { ...GROUND.circuit, mow: true, feather: true, rockLo: 0.52, rockHi: 0.68,
  tint: [GROUND.circuit.tint[0], GROUND.circuit.tint[1], [0.72, 0.76, 0.54], ...GROUND.circuit.tint.slice(3)], varA: [1.06, 1.02, 0.84], varB: [0.86, 0.94, 0.86] };
GROUND.cota = { ...GROUND.cota, mow: 0.3, feather: true, rockLo: 0.52, rockHi: 0.68, varA: [1.08, 1.02, 0.86], varB: [0.86, 0.9, 0.82] };
// [env3] the mower's passes as strong as at a real venue under a high sun (+-10% read as flat, uniform turf)
if (!ENV3_OFF) { GROUND.circuit = { ...GROUND.circuit, mow: 0.42 }; GROUND.cota = { ...GROUND.cota, mow: 0.4 }; }
// Red Rock: the desert floor drifts further between pale buff and dark crusted ground (biological soil crust, varnish), a
// shade less saturated, so the flats stop reading as one orange sheet
GROUND.redrock = { ...GROUND.redrock, varA: [1.1, 1.04, 0.98], varB: [0.76, 0.69, 0.67], tint: [GROUND.redrock.tint[0], GROUND.redrock.tint[1], [0.95, 0.9, 0.9], ...GROUND.redrock.tint.slice(3)] };

const loadImg = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });

// Loads the layer images for a map and attaches them to def.biome.ground; Terrain packs them into two texture arrays.
// `loadSet` is assets.loadTexSet. Returns false (and leaves the map on the three-layer fallback) if anything is missing.
export async function prepareGround(def, loadSet) {
  const G = GROUND[def.id];
  if (!G || !loadSet || def.biome.city) return false;
  const names = G.sets.slice(0, G.unique || G.sets.length);
  const sets = await Promise.all(names.map((n) => loadSet(n)));
  if (sets.some((s) => !s || s.missing || !s.map.image)) return false;
  const hs = await Promise.all(sets.map((s) => loadImg(String(s.map.image.currentSrc || s.map.image.src).replace(/_col\.jpg(\?.*)?$/, '_h.jpg'))));
  const layers = sets.map((s, i) => ({ name: names[i], col: s.map.image, nrm: s.normalMap.image, arm: s.armMap.image, h: hs[i] }));
  const coverAlt = G.kind === 1 && def.biome.coverAlt < 1e5 ? Math.min(G.coverAlt, def.biome.coverAlt - 10) : G.coverAlt;      // never above the map's own snow line
  def.biome = { ...def.biome, ...(G.biome || {}), ground: { ...G, coverAlt, layers }, shape: G.shape || null, mtnRamp: G.mtnRamp || def.biome.mtnRamp };
  return true;
}
