// The five drift maps. Each re-uses one of the flight game's biomes (sky, light, terrain look, plants) at
// car scale: a paved road laid along the track, 1 m terrain cells, barriers, kerbs.
import { LEVELS } from '../run/levels.js';
import * as THREE from 'three';
const sun = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };

// [length m, turn deg (+ right), options]
const segs = (list, base = {}) => list.map(([len, turn = 0, o = {}]) => ({ len, turn, ...base, ...o }));
// [td] course notation: S(length, opts) is a straight, A(radius, degrees, opts) an arc (+ = right). opts carries track
// channels (rw = paved half-width, bank = camber in radians with + = right side lower, w/rim/run = terrain) and
// g = grade in percent (- = downhill); like the channels, g holds until the next segment that sets it.
// Check any change with `node dev/trackcheck.js -v --png` (legs >= 45 m apart, barrier folds, crests, camber).
const S = (len, o) => [len, 0, o];
const A = (R, deg, o) => [Math.max(8, Math.round(R * Math.abs(deg) * Math.PI / 180)), deg, o];
const course = (list) => { let g = 0; return list.map(([len, turn, o = {}]) => { const { g: gg, ...rest } = o; if (gg !== undefined) g = gg; return { len, turn, dy: len * g / 100, ...rest }; }); };
const terrain = { cell: 1, margin: 340, fieldR: 440, smoothFar: 1 };
const common = { micro: 0.35, floorBump: 1.1, spireH: [0, 0], shadowSoft: 1.4 };

export const MAPS = {
  // ---------------------------------------------------------------- practice: neon city lot (night)
  lot: {
    id: 'lot', name: 'THE LOT', sub: 'Open practice pad under the neon skyline', difficulty: 'PRACTICE', song: 'quarter', free: true,
    env: { ...LEVELS.quarter.env, sunIntensity: 1.5, ambient: 1.25, weather: 'none', fogDensity: 0.00016, bloom: [0.42, 0.6, 0.9] },
    biome: { ...LEVELS.quarter.biome, ...common, city: null, warp: 0, micro: 0, floorBump: 0, mtnAmp: 0, tree: { thresh: 2, slopeMax: 0, line: 0 } },
    terrain, shadowExtent: 80, night: 1,
    road: { style: 'lot', barrier: 'concrete', railOffset: 1.2, shoulder: 'concrete', surface: 'road', wet: 0.55, centre: 'none', kerbs: false, startOffset: 150, tex: { asphalt: 'asphalt', concrete: 'concrete' } },
    track: { ds: 2, smooth: 10, lead: 30, tail: 30, start: { x: 0, z: 0, y: 20, heading: 0 }, defaults: { w: 150, rw: 88, rim: 1, run: 200, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0 }, segs: segs([[420, 0]]) },
    targets: { bronze: 6000, silver: 12000, gold: 20000 }, timeLimit: 120,
  },
  // ---------------------------------------------------------------- easy: sunset river valley
  valley: {
    id: 'valley', name: 'SKYREACH VALLEY', sub: 'Wide, flowing sweepers along the river', difficulty: 'EASY', song: 'hub',
    env: { ...LEVELS.gorge.env, weather: 'none', sunDir: sun(-8, 31), sunIntensity: 4.4, ambient: 2.9, hemiSky: 0xcdd3e4, hemiGround: 0x9c8e7c, envIntensity: 0.34, sunColor: 0xffcf9e, rays: 0.3, sunGlow: 0.4, bloom: [0.14, 0.5, 1.05], contrast: 1.06 },
    biome: { ...LEVELS.gorge.biome, ...common, warp: 0.14, wallRough: 9, terraceH: 16, mtnAmp: 420, rimFar: 120, tree: { thresh: 0.3, slopeMax: 0.5, line: 220 } },
    terrain, shadowExtent: 75, riverSide: 1,
    road: { barrier: 'guardrail', railOffset: 1.5, shoulder: 'grass', centre: 'dash', tex: { asphalt: 'asphalt', rail: 'metal_rail', concrete: 'concrete' } },
    track: { ds: 2, smooth: 16, lead: 40, tail: 90, start: { x: 0, z: 0, y: 120, heading: 0 }, riverSide: 1, defaults: { w: 13, rw: 6.5, rim: 70, run: 110, river: 10, mamp: 0.5, rough: 0.8, meander: 0.05, terrace: 0.3 },
      // [td] EASY. Every corner is long, constant-radius and readable from its entry; nothing under 60 m radius, 13-15 m of road.
      segs: course([
        S(190, { g: -1.2 }),                                                          // grid and a long run to build speed
        A(100, 60), S(50),                                                            // 1 Gatepost: gentle right, the first place to throw it in
        A(90, -75), A(85, 70),                                                        // 2-3 First Light: left into right, one transition, no straight between
        S(110, { g: -2 }),
        A(110, -35), A(74, 215, { bank: 0.04, rw: 7.5, g: -1 }), A(110, -35, { bank: 0, rw: 6.5 }),   // 4 THE OXBOW: set up left, then a 215 deg cambered carousel around the river bend
        S(60, { g: -2 }),
        A(80, -48), A(80, 48), A(80, -48), A(80, 48),                                 // 5-8 Four Sisters: even esses, the rhythm section
        S(160, { g: -2.4 }),                                                          // the fastest point on the map
        A(60, -100, { rw: 7.5, g: -1 }), S(40, { rw: 6.5 }),                          // 9 Mill Bend: the one real braking zone, widened at the apex
        A(130, 45, { g: -1.5 }), A(100, -115),                                        // 10-11 Long Shadow: kink right that sets up the last long left
        S(170, { g: -0.8 }),
      ]) },
    targets: { bronze: 12000, silver: 23000, gold: 40000 },
  },
  // ---------------------------------------------------------------- medium: alpine pass
  heights: {
    id: 'heights', name: 'THE HEIGHTS', sub: 'Alpine descent with real hairpins', difficulty: 'MEDIUM', song: 'heights',
    env: { ...LEVELS.heights.env, weather: 'none', sunDir: sun(40, 46), ambient: 2.2 },
    biome: { ...LEVELS.heights.biome, ...common, warp: 0.12, wallRough: 10, terraceH: 18, mtnAmp: 620, rimFar: 160, coverAlt: 318, coverSoft: 30, tree: { thresh: 0.34, slopeMax: 0.5, line: 160 }, flora: { ...LEVELS.heights.biome.flora, snowAbove: 318 } },
    terrain, shadowExtent: 70,
    road: { barrier: 'guardrail', railOffset: 1.1, shoulder: 'snow', centre: 'double', lineColor: 0xe8c860, tex: { asphalt: 'asphalt_worn', rail: 'metal_rail', concrete: 'concrete' } },
    track: { ds: 2, smooth: 12, lead: 40, tail: 90, start: { x: 0, z: 0, y: 400, heading: 20 }, defaults: { w: 11, rw: 5.2, rim: 64, run: 140, river: 0, mamp: 0.7, rough: 0.6, terrace: 0 },
      // [td] MEDIUM. A real pass: ~125 m of descent at up to 10 %, fast esses off the summit, a ladder of three hairpins
      // (25 m radius, widened to 14 m, flatter than the legs between them), then a cambered balcony sweeper and a last hairpin.
      segs: course([
        S(150, { g: -6 }),                                                            // summit straight
        A(65, 60, { g: -8 }), A(58, -82), A(70, 56, { g: -3 }),                       // 1-3 Summit Esses: right-left-right, easing over a crest
        S(100, { g: -10 }),                                                           // The Drop: the road falls away into the braking zone
        A(25, 174, { g: -6, rw: 7.2 }), S(45, { g: -10, rw: 5.2 }), A(220, -10), S(32),   // 4 Ladder I (right)
        A(25, -176, { g: -6, rw: 7.2 }), S(112, { g: -10, rw: 5.2 }),                 // 5 Ladder II (left)
        A(25, 172, { g: -6, rw: 7.2 }), S(100, { g: -8, rw: 5.2 }),                   // 6 Ladder III (right)
        A(85, -100, { g: -6, bank: -0.035, rw: 5.8 }), S(40, { bank: 0, rw: 5.2 }),   // 7 THE BALCONY: long cambered left along the drop
        A(45, 85), A(45, -85),                                                        // 8-9 Cornice: tight right-left flick
        S(110, { g: -10 }),                                                           // steepest straight on the map
        A(28, -160, { g: -6, rw: 7.2 }), A(90, 40, { g: -6, rw: 5.2 }),               // 10-11 Last Gasp: opening hairpin, then right onto the run-out
        S(150, { g: -3 }),
      ]) },
    targets: { bronze: 10000, silver: 19000, gold: 32000 },
  },
  // ---------------------------------------------------------------- hard: red desert canyon
  redrock: {
    id: 'redrock', name: 'RED ROCK', sub: 'Desert switchbacks and slot canyons lined with concrete', difficulty: 'HARD', song: 'wastes',
    env: { ...LEVELS.wastes.env, weather: 'none', sunDir: sun(-60, 58), ambient: 2.4 },
    biome: { ...LEVELS.wastes.biome, ...common, warp: 0.1, wallRough: 7, terraceH: 9, mtnAmp: 180, rimFar: 110, tree: { thresh: 0.5, slopeMax: 0.3, line: 30 } },
    terrain, shadowExtent: 65,
    road: { barrier: 'concrete', railOffset: 0.7, shoulder: 'sand', centre: 'double', lineColor: 0xe8c860, tex: { asphalt: 'asphalt_worn', concrete: 'concrete' } },
    track: { ds: 2, smooth: 10, lead: 40, tail: 90, start: { x: 0, z: 0, y: 150, heading: -40 }, defaults: { w: 15, rw: 4.7, rim: 50, run: 92, river: 0, mamp: 1, rough: 0.45, terrace: 0.12 },
      // [td] HARD. Rolling ground (+6 .. -7 %), 9.4 m of road, concrete at the edge. Corners tighten (2, 16), hide behind a
      // crest (3) or sit between slot-canyon walls (4-7, 12-13); the banked Mesa Bowl is the one place to breathe.
      segs: (() => { const open = { w: 34, rim: 20, run: 150 }, mid = { w: 15, rim: 50, run: 92 }, slot = { w: 7.5, rim: 96, run: 44 }; return course([
        S(140, { ...open, g: -1.5 }),                                                 // open desert
        A(50, 75), A(57, -40), A(34, -70, { g: 2 }),                                  // 1-2 Sidewinder: fast right, then a left that tightens
        S(60, { g: 6, ...mid }), A(45, 60, { g: 1 }), S(40, { g: -7 }),               // 3 Overlook: climb to a right-hander on the crest, then the drop
        A(32, -70, { ...slot, g: -4 }), A(30, 90), A(30, -90), A(32, 70),             // 4-7 THE NARROWS: four flicks between rock walls
        S(110, { ...mid, g: -1 }),
        A(20, -150, { ...open, rw: 6, g: 0 }),                                        // 8 Dry Wash: tight hairpin at the low point
        S(60, { g: 5, rw: 4.7 }), A(150, -20), S(40),                                 // climb onto the mesa
        A(30, -30, { g: 0 }), A(42, 240, { bank: 0.07, rw: 6.5 }), A(30, -30, { bank: 0, rw: 4.7 }),   // 9 MESA BOWL: banked 240 deg horseshoe
        S(30, { g: -5 }), A(40, -60), A(40, 60),                                      // 10-11 Rattler: downhill flick
        S(90, { g: -3, ...mid }),
        A(22, -150, { ...slot, rw: 5.2 }), A(28, 100, { rw: 4.7 }),                   // 12-13 Keyhole: hairpin inside the second slot, straight into a right
        S(50, { ...mid, g: 2 }), A(26, 90, { g: -6 }), S(25), A(26, -90), S(70, { g: 3 }),   // 14-15 Staircase: two square corners stepping down a ledge
        A(57, 50, { g: 0 }), A(30, 80), A(60, -50, { ...open, g: -1 }),               // 16-17 Last Light: tightening right, then out left onto the flat
        S(130),
      ]); })() },
    targets: { bronze: 11000, silver: 21000, gold: 35000 },
  },
  // ---------------------------------------------------------------- extreme: orbital station trench
  ring: {
    id: 'ring', name: 'THE RING', sub: 'Hairpins across a station hull: steel on both sides, no runoff', difficulty: 'EXTREME', song: 'ring',
    env: { ...LEVELS.ring.env, weather: 'none', sunDir: sun(52, 34), sunColor: 0xfff4e6, sunIntensity: 5.2, ambient: 0.9, hemiSky: 0x8c9cc8, hemiGround: 0x3c4250, fogDensity: 0.00004, fogUniform: 0, rays: 0.15, bloom: [0.3, 0.5, 1.0] },
    biome: { ...LEVELS.ring.biome, ...common, city: null, warp: 0, micro: 0, floorBump: 0, terraceH: 6, wallK: 2, mtnAmp: 0, tree: { thresh: 2, slopeMax: 0, line: 0 } },
    terrain, shadowExtent: 60, hull: 1,
    road: { barrier: 'metal', railOffset: 0.55, shoulder: 'metal', surface: 'road', centre: 'dash', lineColor: 0x9fe8ff, kerbs: true, tex: { asphalt: 'deck', metal: 'metal_rail' } },
    track: { ds: 2, smooth: 9, lead: 40, tail: 90, start: { x: 0, z: 0, y: 80, heading: -15 }, defaults: { w: 70, rw: 4.4, rim: 2, run: 120, river: 0, mamp: 0, rough: 0, terrace: 0, meander: 0 },
      // [td] EXTREME. 8.8 m between steel walls, eight hairpins. Tight hairpins are V-shaped (150-160 deg) so their legs
      // open to 45 m; the two long corners (Bowl, Reactor) are banked decks raised off the hull; the Spine is a ramp.
      segs: course([
        S(120),                                                                       // launch straight
        A(38, 30), A(38, 135, { bank: 0.08, rw: 5.2 }), A(38, 20, { bank: 0, rw: 4.4 }), S(25),   // 1 THE BOWL: banked 185 deg right, fast, wall on the outside
        A(16, -160), S(80), A(16, 160), S(80), A(16, -160), S(80), A(16, 160),        // 2-5 The Comb: four V hairpins, 80 m between them
        S(50), A(22, 50), A(22, -100), A(22, 50), S(40),                              // 6-8 Switchgear: right-left-right chicane
        A(28, 30), A(34, -30), A(34, -180, { bank: -0.06, rw: 5 }), A(34, -30, { bank: 0, rw: 4.4 }), A(28, 50),   // 9-10 REACTOR: 240 deg keyhole around the core
        S(40), A(90, -30, { g: 3.5 }), A(90, 30), S(60), S(30, { g: 0 }),             // The Spine: flat-out kinked ramp up to the upper deck
        A(14, 150), S(70), A(16, -150),                                               // 11-12 Airlock: the tightest corner on any map, then its mirror
        S(60, { g: -3.75 }), A(30, 80), A(30, -80),                                   // 13-14 Downshaft: esses down the ramp
        S(130, { g: 0 }),
      ]) },
    targets: { bronze: 10000, silver: 19000, gold: 32000 },
  },
};
export const MAP_ORDER = ['lot', 'valley', 'heights', 'redrock', 'ring'];
