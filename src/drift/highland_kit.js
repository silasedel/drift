// [highland] Highland Pass: numbers shared by the map's definition (maps_highland.js, read in Node by the track checker) and its
// dressing (dress_highland.js). No three.js here.
//   gully   metres the ground drops under a humpback bridge (the burn's gully: track channel `gap` + dropL / dropR)
//   wing    metres the parapets run on past each end of the hump, splayed out into the dykes
//   h       the hump: metres the crown of each bridge stands over the line of the road (maps_highland.js sculptHighland)
export const BRIDGES = { gully: 4.5, wing: 10, allt: { h: 0.9 }, drovers: { h: 1.1 } };
// the low dry-stone wall along the loch, and the field dykes: height over the road edge (m), thickness at the base and top (m)
export const DYKE = { h: 1.05, base: 0.62, top: 0.36, loch: 0.85 };
// the bridge parapet: height over the deck (m), thickness (m)
export const PARAPET = { h: 0.95, w: 0.42 };
// the moor's planting for dress.js (NATURE.highland): a few Scots pines in loose stands and birch in the glen (the trees stop
// TREE_ABOVE metres over the loch: treeTop is set from the loch's level when the track is laid), heather in clumps everywhere
// (the bushes, tinted ling-purple and brown), tawny tussock grass, lichen-grey boulders strewn over the moor
export const TREE_ABOVE = 45;
export const HIGHLAND_NATURE = {
  stands: [
    [-0.2, [['pine_a', 3], ['pine_b', 2.4], ['pine_c', 2]]],
    [9, [['birch_autumn', 2.2], ['pine_c', 1.2], ['pine_a', 0.8]]],
  ],
  standJitter: 0.25, spacing: { pine_a: 3.8, pine_b: 4.4, pine_c: 3.2, birch_autumn: 3.0 },
  forest: { base: 0.0, mask: 0.035, near: 0.012, farT: 460, minNy: 0.8, steepNy: 0.75 }, lodK: 0.9, treeTop: 1e9,
  leafTint: { pine_a: [0.34, 0.42, 0.32], pine_b: [0.32, 0.4, 0.3], pine_c: [0.36, 0.43, 0.32], birch_autumn: [1.0, 0.78, 0.48] },
  saplings: null,
  bush: { rate: 2.4, tints: [[0.44, 0.28, 0.32], [0.36, 0.25, 0.24], [0.52, 0.34, 0.42], [0.34, 0.28, 0.2], [0.46, 0.3, 0.4], [0.3, 0.24, 0.2]], dry: 0.3, fern: 0 },
  bushClear: 1.8, railClear: 0.75,
  grass: { tint: [0.92, 0.8, 0.58], dry: [1.02, 0.86, 0.6], vary: 0.24, verge: 2.0, field: 0.7, band: 44, kinds: [['tuft', 7], ['tall', 1.2], ['seed', 0.5], ['weed', 0.3]] },
  rocks: 0.55, rockSet: ['boulder_a', 'boulder_moss', 'boulder_b'], rockRgb: [0.92, 0.95, 0.98], logs: 0,
};
