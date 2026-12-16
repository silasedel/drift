// [vine] VINEYARD HILLS: an EASY open road through Tuscan wine country at golden hour. The map's definition lives here,
// maps.js registers it (MAPS.vine = vineMap(kit)) so it is widened (ROAD_WIDEN) and ordered with the others.
// Its scenery is dress_vine.js (vine rows, cypresses, olives, the borgo, the farms, the bridge, the aqueduct).
//
// Driving reasons (EASY: wide, flat or a steady grade, no sharp corner, nothing under 110 m radius):
//   VIGNA ALTA      three linked sweepers (40-48 deg) that roll over gentle crests between the vine rows: light over each top
//   PONTE VECCHIO   a right-left S down to a straight stone bridge over the river ravine (parapets are the walls), then the olive-grove esses
//   VIALE DEI CIPRESSI  a cypress avenue that snakes up the hill (three 270-280 m sweepers), into one big constant 120 deg sweeper
//   [vine2] no straight longer than ~120 m anywhere (dev/straights.mjs): the old 420 m avenue, the 180 m grid run, the run
//   down to the river and the run off the borgo hill are S-bends now
//   ACQUEDOTTO      under an old aqueduct arch
//   IL BORGO        a 170 deg constant sweeper round the outside of the hilltop village walls, the valley dropping away outside
//   DISCESA         the run down to the line over one last crest
// Every edge is a low dry-stone wall (the road's barrier line, drawn by dress_vine.js exactly where it collides).

export const VINE_BRIDGE = { len: 44, drop: 12, bank: 22 };   // [vine] the deep span, the ravine's depth there, and each stepped bank
// [vine] the look (looks.js merges it over NEUTRAL): late golden afternoon in Chianti. A low warm sun (17 deg) rakes across
// the rows so every vine throws a long shadow, warm haze lies in the valleys and glows toward the sun, the far ridges fade
// into a soft blue-gold veil; the shade stays cool-neutral (blue skylight, warm bounce off the dry grass)
export const VINE_LOOK = {
  skyPhoto: 'cota', sunIntensity: 7.4, sunColor: 0xffc890, ambient: 0.9, hemiSky: 0x9fb2cc, hemiGround: 0x8a7650, envIntensity: 0.46,
  envTint: [0.93, 0.98, 1.05], envSat: 0.55, sunRays: 1.7, rayAir: 180, panoDrift: 0.0002,
  fogColor: 0xc2b9a8, fogSun: 0xffc690, fogDensity: 0.00013, fogFalloff: 0.008, fogUniform: 0.00004, fogSunAmt: 1.25, fogSunPow: 6, fogMax: 0.78, haze: 1.7, hazeIso: 0.12,
  // [vine2] far fog takes the sky photo's own horizon colour in each direction (one blurred strip, shared with the sky's horizon
  // haze), so the far hills fade into the sky they stand against instead of a flat grey-white; the in-scatter (haze) and the
  // sun-side glow were cut (2.8 -> 1.7, 2.1 -> 1.25): they laid a pale veil over everything past ~150 m
  fogFromSky: 0.8, fogStrip: true,
  mist: 0.0022, mistFall: 0.03, mistBase: -16, mistColor: 0xd8c4a4, hazeNoise: 0.5, hazeNoiseScale: 30, hazeWind: [0.8, 0.3],
  skyCloudLit: 0xffe2bc, skyCloudDark: 0x8e8a9a, cloudOver: 0.25, cloudOverScale: 1.1, cloudOverSpeed: 0.003, skyAureole: 0.45, skyAureoleW: 8,
  bloom: [0.16, 0.7, 0.98], bloomClamp: 14, exposure: 0.86, ae: 0.35, aeRef: 0.12, aeMin: 0.6, aeMax: 1.6, flare: 0.7, flareStreak: 0.3,
  roadTone: 0.8, roadWear: 0.55, roadGloss: 0.25, aoPower: 1.8, farShadowExtent: 420,
  saturation: 1.04, vibrance: 0.14, contrast: 1.12, shadowTint: [-0.003, 0.001, 0.006], highTint: [0.022, 0.01, -0.012],
};   // the span over the ravine (gap) and the ravine's depth under the deck

export function vineMap({ S, A, course, ends, terrain, common, sun, LEVELS, MAPS }) {
  const PRE = [S(50, { g: 0.5 }), A(170, 24), S(36)];
  const POST = [S(130, { g: -0.5 }), A(160, -30), S(70)];
  const B = VINE_BRIDGE;
  // the village hill: the ground inside the sweeper rises 20 m within 40 m of the road shelf (a hilltop), outside it falls away
  const borgo = { w: 13, rim: 20, run: 64, mamp: 0, rough: 0.2, dropR: 9, cliffW: 26 };   // [vine2] run 40 -> 64, rim 21 -> 20: the hill inside the sweeper rose ~52 % and its face read as a bare pale cut from the exit; now ~31 %, a grassed slope (this map's track params only)
  const open = { w: 16, rim: 26, run: 120, mamp: 0.35, rough: 1.0, dropR: 0, cliffW: 4 };
  return {
    id: 'vine', name: 'VINEYARD HILLS', sub: 'Tuscan wine country', difficulty: 'EASY', song: null, like: 'valley', audioLike: 'valley', backdrop: 'vine',   // [art] the user's strip (backdrop.js)
    env: { ...MAPS.valley.env, skyPhoto: 'cota', sunDir: sun(-62, 17) },
    biome: { ...MAPS.valley.biome, ...common, warp: 0.55, wallRough: 2.2, terraceH: 0, mtnAmp: 70, rimFar: 34, dropSoft: [1, 45, 110, 4],   // [vine2] soft drops (terrain.js): no flattened strip ending in a sheer face
      riverDepth: 0, tree: { thresh: 2, slopeMax: 0, line: 0 } },
    terrain: { ...terrain, margin: 560, fieldR: 760 },   // [vine2] fieldR 440 -> 760 (as Coastal Cliffs): where the valley field ended, ~440 m out all round, the far ground jumped up in a 45-69 deg ring wall 75-90 m high
    shadowExtent: 75,
    road: { deckMargins: [[1168, 1276, -1], [1168, 1276, 1]],   // [float] dev/margin_scan.js
      closureProps: false, barrier: 'guardrail', railOffset: 2.4, railMode: () => 'hide', shoulder: 'grass', centre: 'dash', lineColor: 0xe6e2d6, kerbs: false, cornerMaxR: 130,
      ...ends(PRE, POST), tex: { asphalt: 'asphalt', rail: 'metal_rail', concrete: 'concrete' },
      detail: 2, dust: [0.44, 0.37, 0.27] },   // [env2] anti-tiled asphalt + macro wear on the country road (the plain tile read as smooth CG plastic), pale clay dust at the edges, no altitude ash
    track: { stats: { km: 3.3, corners: 17 }, ds: 2, smooth: 16, lead: 40, tail: 60, start: { x: 0, z: 0, y: 60, heading: 10 },
      defaults: { w: 16, rw: 7, rim: 26, run: 120, river: 0, mamp: 0.35, rough: 1.0, meander: 0, terrace: 0 },
      // EASY, 3.4 km, 14 corners: every one long and constant-radius (110-220 m), 19 m of tarmac, grades within +-3 %.
      segs: course([...PRE,
        // [vine2] "There's so many freaking straightaways ... throw a turn in it": every straight longer than ~50 m became a
        // pair or a triple of opposite sweepers of the same length and zero net turn (the course keeps its shape), so the
        // road always flows from one slide into the next. The bridge deck stays straight (an old stone bridge is), 88 m.
        S(60, { g: 1, rw: 8.4 }),                                                     // grid between the first vine rows
        A(300, 10, { rw: 7 }), A(300, -10),                                           // a lazy S off the grid
        A(210, -40, { g: 3 }), S(30, { g: -3 }),                                      // 1 VIGNA ALTA I: long left up to the first crest
        A(180, 48, { g: -3 }), S(30, { g: 2.5 }),                                     // 2 VIGNA ALTA II: right over the top, down through the rows
        A(200, -38, { g: 3 }), S(25, { g: -3 }),                                      // 3 VIGNA ALTA III: left over the last crest
        A(220, 20, { g: -2.6 }), A(200, -20, { g: -2.4 }), A(160, 26, { g: -2 }),     // the run down to the river: a right-left S, then the right
        A(200, -11, { g: -0.8 }), A(200, 11, { g: -0.3, dropL: 1.2, dropR: 1.2, cliffW: 22 }),   // [vine2] the ravine's banks start out here: a long grassy fall, not a 12 m cut                            // a last flick lines the car up with the bridge
        // PONTE VECCHIO over the river: the ravine's banks step down under the approach spans (sloped, not sheer), 12 m at the river
        S(11, { g: 0, tag: 'bridge', gap: 1, dropL: 3, dropR: 3, cliffW: 10 }), S(11, { tag: 'bridge', dropL: 7, dropR: 7 }),
        S(B.len, { tag: 'bridge', dropL: B.drop, dropR: B.drop }),
        S(11, { tag: 'bridge', dropL: 7, dropR: 7 }), S(11, { tag: 'bridge', dropL: 3, dropR: 3 }),
        S(18, { g: 1.2, gap: 0, dropL: 1.2, dropR: 1.2, cliffW: 22 }),
        A(165, 45, { g: 1.5, dropL: 0, dropR: 0, cliffW: 4 }), S(30), A(170, -50, { g: 1 }),   // (4-5 OLIVETO, below: the drop ends here)
        // 4-5 OLIVETO (above): right-left esses through the olive groves
        A(240, -18, { g: 2.2 }),
        A(280, 24, { tag: 'cypress' }), A(270, -48, { tag: 'cypress' }), A(280, 24, { tag: 'cypress' }),   // VIALE DEI CIPRESSI: the avenue snakes up the hill
        A(115, 120, { g: 0.6 }),                                                      // 6 the big constant sweeper at the avenue's end
        A(240, 11, { g: 1.2 }), A(240, -11),                                          // a kink through the fields
        S(46, { tag: 'arch' }), A(170, -35),                                          // 7 ACQUEDOTTO: under the arch, then an easy left
        S(36, { g: 1, ...borgo }),
        A(125, -170, { g: 0.5, tag: 'borgo' }),                                       // 8 IL BORGO: 170 deg round the village walls
        // [vine2] the borgo's outside drop (dropR 9) and the hills beyond the valley wall (mamp) ramp out / in over ~200 m: stepping them in one sample left a
        // sheer seam wherever the drop ended; with dropSoft (biome, terrain.js) the drop's flattening fades with its depth and the
        // natural hills roll back in past the dropped strip, so it simply ramps out (the token 0.7 m drop kept to the end is gone) (the bare pale cut
        // seen from the borgo exit, s ~2845, slope 70-80 deg)
        S(30, { g: -1, ...open, mamp: 0.04, dropR: 5.5, cliffW: 26 }),
        A(230, 14, { g: -2.6, mamp: 0.12, dropR: 2.5, cliffW: 18 }), A(230, -14, { g: -2.6, mamp: 0.22, dropR: 0, cliffW: 4 }),     // 9 DISCESA: an S down off the hill,
        A(180, 30, { g: -2.4, mamp: 0.3 }), S(35, { g: 2, mamp: 0.35 }),                                     //   a dip and a crest
        A(200, -28, { g: -2 }), A(280, 13, { g: -1 }), A(280, -13, { g: -1 }),        // 10 the last sweeper, and an S onto the line
        ...POST]) },
    targets: { bronze: 3000, silver: 7500, gold: 18000 },   // [vine2] after the layout rework (no straights): dev/driftrig.mjs targets (6 cars x 3 drivers) suggests 3000 / 5000 / 8000 (was 2500 / 4000 / 6500 before the rework: more corners, more slide), but its bots barely hold slides on 115-280 m sweepers (Skyreach Valley in the same pass: 8000 / 13000 / 21000 against its 3500 / 8000 / 20000), so silver and gold stay set for a human holding slides, raised in step
  };
}
