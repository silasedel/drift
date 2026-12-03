// Ground look per map.
//   GROUND      : the layered photo ground (src/run/terrain.js, TERRAIN_PBR): six texture layers per map with fixed roles
//                 0 rock (triplanar, steep faces)   1 scree (cliff feet, river bars)   2 base ground
//                 3 patches (bare earth / cracked clay / ...)   4 road shoulder   5 cover (snow / leaf litter / drift sand)
//                 plus the knobs that drive where each one appears and the car-scale rock shaping of the bake.
//   LAYERS, REAL_PAL, REAL_BIOME : the older three-layer photo mode, kept as the fallback when a layer set fails to load.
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
//   T1/T2 bench heights (m), sharp: 0 soft slope .. 1 vertical risers, warp: metres the beds wander, tilt: bed dip,
//   frac/fracCell: joint blocks (m), gully: erosion chutes (m), talus: metres of rubble apron under faces.
export const GROUND = {
  valley: {
    kind: 0,
    sets: ['rock', 'scree', 'grass', 'verge', 'gravel_pale', 'forest_floor'],
    tile: [7.5, 3.2, 2.6, 3.4, 2.2, 3.0],
    tint: [[1.02, 0.98, 0.93], [0.96, 0.93, 0.88], [0.92, 0.96, 0.70], [1.0, 0.97, 0.92], [0.92, 0.9, 0.86], [0.95, 0.9, 0.8]],
    varA: [1.08, 1.02, 0.78], varB: [0.86, 1.0, 0.8],             // meadow drifts between sun-dried and lush
    rockLo: 0.2, rockHi: 0.34, scree: 1, alt: 1, shoulder: [1.9, 1.6], coverAlt: 1e6, coverSoft: 30, coverSlope: 0.5,
    strata: 0.0, strataScale: 0.05, streak: 0.5, strA: [1, 1, 1], strB: [0.78, 0.76, 0.74], normal: 1.25, wet: 0.5,
    shape: { T1: 27, T2: 5.5, sharp: 0.86, sharp2: 0.6, warp: 26, tilt: 0.05, frac: 3.2, fracCell: 8, gully: 6, steepLo: 0.5, steepHi: 1.0, talus: 0.5 },
  },
  heights: {
    kind: 1,
    sets: ['rock', 'scree', 'grass_dry', 'verge', 'snow_dirty', 'snow'],
    tile: [7.5, 3.2, 2.8, 3.4, 3.2, 4.5],
    tint: [[0.62, 0.64, 0.68], [0.72, 0.73, 0.76], [0.9, 0.86, 0.72], [0.85, 0.82, 0.8], [0.98, 0.99, 1.0], [1.0, 1.0, 1.0]],
    varA: [1, 1, 1], varB: [0.9, 0.92, 0.9],
    rockLo: 0.24, rockHi: 0.38, scree: 0.8, alt: 0.6, shoulder: [3.4, 2.6], coverAlt: 236, coverSoft: 26, coverSlope: 0.36,
    strata: 0.0, strataScale: 0.05, streak: 0.35, strA: [1, 1, 1], strB: [0.8, 0.8, 0.82], normal: 1.2, wet: 0.2,
    shape: { T1: 24, T2: 4.5, sharp: 0.9, sharp2: 0.7, warp: 22, tilt: 0.12, frac: 4.0, fracCell: 7, gully: 7, steepLo: 0.5, steepHi: 1.0, talus: 0.4 },
  },
  redrock: {
    kind: 2,
    sets: ['rock_red', 'scree_red', 'sand', 'earth_cracked', 'gravel', 'sand_ripple'],
    tile: [8, 3.2, 3.2, 3.8, 2.2, 4.2],
    tint: [[1.0, 0.86, 0.76], [0.98, 0.9, 0.84], [1.0, 0.8, 0.6], [1.0, 0.92, 0.84], [0.95, 0.78, 0.64], [1.02, 0.8, 0.58]],
    varA: [1.04, 1.0, 0.96], varB: [0.92, 0.95, 1.0],
    rockLo: 0.2, rockHi: 0.34, scree: 1, alt: 1, shoulder: [1.5, 1.3], coverAlt: 1e6, coverSoft: 30, coverSlope: 0.3,
    strata: 0.55, strataScale: 0.16, streak: 0.7, strA: [1.12, 0.95, 0.84], strB: [0.74, 0.6, 0.56], normal: 1.25, wet: 0,
    shape: { T1: 15, T2: 2.8, sharp: 0.93, sharp2: 0.8, warp: 5, tilt: 0.015, frac: 1.4, fracCell: 13, gully: 4.5, steepLo: 0.45, steepHi: 0.95, talus: 0.6 },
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
    tile: [4, 4, 4, 4, 4, 4],
    tint: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    varA: [1, 1, 1], varB: [1, 1, 1], rockLo: 0.3, rockHi: 0.45, normal: 1.0, wet: 0,
  },
};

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
  def.biome = { ...def.biome, ...(G.biome || {}), ground: { ...G, layers }, shape: G.shape || null };
  return true;
}
