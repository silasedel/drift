// [vine] VINEYARD HILLS: an EASY open road through Tuscan wine country at golden hour. The map's definition lives here,
// maps.js registers it (MAPS.vine = vineMap(kit)) so it is widened (ROAD_WIDEN) and ordered with the others.
// Its scenery is dress_vine.js (vine rows, cypresses, olives, the borgo, the farms, the bridge, the aqueduct).
//
// Driving reasons (EASY: wide, flat or a steady grade, no sharp corner, nothing under 110 m radius):
//   VIGNA ALTA      three long sweepers that roll over gentle crests between the vine rows: the car goes light over each top
//   PONTE VECCHIO   a straight stone bridge over the river ravine (parapets are the walls), then the olive-grove esses
//   VIALE DEI CIPRESSI  a 420 m cypress avenue on a steady climb that ends in one big constant 120 deg sweeper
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
  const borgo = { w: 13, rim: 21, run: 40, mamp: 0, rough: 0.2, dropR: 9, cliffW: 26 };
  const open = { w: 16, rim: 26, run: 150, mamp: 0.35, rough: 0.4, dropR: 0, cliffW: 4 };
  return {
    id: 'vine', name: 'VINEYARD HILLS', sub: 'Tuscan wine country', difficulty: 'EASY', song: null, like: 'valley', audioLike: 'valley', backdrop: 'vine',   // [art] the user's strip (backdrop.js)
    env: { ...MAPS.valley.env, skyPhoto: 'cota', sunDir: sun(-62, 17) },
    biome: { ...MAPS.valley.biome, ...common, warp: 0.1, wallRough: 2.2, terraceH: 0, mtnAmp: 150, rimFar: 70, riverDepth: 0, tree: { thresh: 2, slopeMax: 0, line: 0 } },
    terrain: { ...terrain, margin: 460 }, shadowExtent: 75,
    road: { closureProps: false, barrier: 'guardrail', railOffset: 2.4, railMode: () => 'hide', shoulder: 'grass', centre: 'dash', lineColor: 0xe6e2d6, kerbs: false, cornerMaxR: 130,
      ...ends(PRE, POST), tex: { asphalt: 'asphalt', rail: 'metal_rail', concrete: 'concrete' } },
    track: { stats: { km: 3.4, corners: 14 }, ds: 2, smooth: 16, lead: 40, tail: 60, start: { x: 0, z: 0, y: 60, heading: 10 },
      defaults: { w: 16, rw: 7, rim: 26, run: 150, river: 0, mamp: 0.35, rough: 0.4, meander: 0, terrace: 0 },
      // EASY, 3.4 km, 14 corners: every one long and constant-radius (110-220 m), 19 m of tarmac, grades within +-3 %.
      segs: course([...PRE,
        S(70, { g: 1, rw: 8.4 }), S(110, { rw: 7 }),                                  // staging apron and grid between the first vine rows
        A(210, -32, { g: 3 }), S(40, { g: -3 }),                                      // 1 VIGNA ALTA I: long left up to the first crest
        A(180, 38, { g: -3 }), S(60, { g: 2.5 }),                                     // 2 VIGNA ALTA II: right over the top, down through the rows
        A(200, -30, { g: 3 }), S(50, { g: -3 }),                                      // 3 VIGNA ALTA III: left over the last crest
        S(80, { g: -2.6 }), A(160, 26, { g: -2 }), S(70, { g: -0.8 }),                // the run down to the river
        // PONTE VECCHIO over the river: the ravine's banks step down under the approach spans (sloped, not sheer), 12 m at the river
        S(11, { g: 0, tag: 'bridge', gap: 1, dropL: 3, dropR: 3, cliffW: 10 }), S(11, { tag: 'bridge', dropL: 7, dropR: 7 }),
        S(B.len, { tag: 'bridge', dropL: B.drop, dropR: B.drop }),
        S(11, { tag: 'bridge', dropL: 7, dropR: 7 }), S(11, { tag: 'bridge', dropL: 3, dropR: 3 }),
        S(60, { g: 1.2, gap: 0, dropL: 0, dropR: 0, cliffW: 4 }),
        A(140, 45, { g: 1.5 }), S(60), A(150, -50, { g: 1 }),                         // 4-5 OLIVETO: right-left esses through the olive groves
        A(240, -18, { g: 2.2 }), S(420, { tag: 'cypress' }),                          // VIALE DEI CIPRESSI: the avenue climbs steadily
        A(115, 120, { g: 0.6 }),                                                      // 6 the big constant sweeper at the avenue's end
        S(90, { g: 1.2 }), S(60, { tag: 'arch' }), A(170, -35),                       // 7 ACQUEDOTTO: under the arch, then an easy left
        S(60, { g: 1, ...borgo }),
        A(125, -170, { g: 0.5, tag: 'borgo' }),                                                     // 8 IL BORGO: 170 deg round the village walls
        S(60, { g: -1, ...open }),
        S(110, { g: -2.6 }), A(180, 30, { g: -2.4 }), S(50, { g: 2 }),               // 9 DISCESA: down off the hill, a dip and a crest
        A(200, -28, { g: -2 }), S(140, { g: -1 }),                                    // 10 the last sweeper onto the line
        ...POST]) },
    targets: { bronze: 2500, silver: 6500, gold: 16000 },   // [vine] dev/driftrig.mjs targets (6 cars x 3 drivers): suggests 2500 / 4000 / 6500, but its bots barely slide on 115-240 m sweepers (valley's run in the same pass suggests 8500 / 13500 / 21500 against its 3500 / 8000 / 20000), so silver and gold are set for a human holding slides
  };
}
