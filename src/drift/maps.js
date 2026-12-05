// The five drift maps. Each re-uses one of the flight game's biomes (sky, light, terrain look, plants) at
// car scale: a paved road laid along the track, 1 m terrain cells, barriers, kerbs.
import { LEVELS } from '../run/levels.js';
import * as THREE from 'three';
import { sculptJump } from './island_jump.js';   // [isl4] Volcano Island's fissure jump
import { sculptSteps } from './sakura_extras.js';   // [gapB] Sakura Pass: the drops on and off the dam
import { sculptChasm } from './island_chasm.js';   // [isl5] and the chasm on the final straight
import { sculptBridgeJump, bridgeJumpRail } from './city_jump.js';   // [cjump] Night City's broken joint on the viaduct
import { defineKarst } from './maps_karst.js';   // [karst] Karst Peaks (Zhangjiajie pillars): its own module
import { vineMap } from './maps_vine.js';   // [vine] Vineyard Hills (its own module)
import { pgMap } from './maps_pg.js';   // [pg] Proving Ground (its own module)
import { makeOutback } from './maps_outback.js';   // [outback] Mount Koora Circuit
import { highlandMap } from './maps_highland.js';   // [highland] Highland Pass (its own module)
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
// [td] open roads do not stop at the start and the finish: `pre` is a bend of road behind the grid, `post` a run-off straight and
// a bend beyond the line. ends() gives the Road where the car starts, where the finish line is and where the barricades stand.
const lenOf = (list) => list.reduce((a, s) => a + s[0], 0);
const ends = (pre, post) => ({ startOffset: lenOf(pre) + 16, backRoom: 26, finishOffset: lenOf(post), runOff: post[0][0] - 6 });
const PRE = { valley: [S(50, { g: -1 }), A(150, -28), S(36)], heights: [S(50, { g: -3 }), A(120, 30), S(36)], redrock: [S(50, { w: 34, rim: 20, run: 150, g: -1 }), A(120, -30), S(36)] };
const POST = { valley: [S(130, { g: -0.5 }), A(140, 32), S(70)], heights: [S(130, { g: -2 }), A(120, -35), S(70)], redrock: [S(130, { g: 0 }), A(120, 35), S(70)] };
const terrain = { cell: 1, margin: 340, fieldR: 440, smoothFar: 1 };
const common = { micro: 0.35, floorBump: 1.1, spireH: [0, 0], shadowSoft: 1.4 };

export const MAPS = {
  // ---------------------------------------------------------------- practice: neon city lot (night)
  lot: {
    id: 'lot', name: 'THE LOT', sub: 'Neon city lot', difficulty: 'PRACTICE', song: 'quarter', free: true,
    env: { ...LEVELS.quarter.env, sunIntensity: 1.5, ambient: 1.25, weather: 'none', fogDensity: 0.00016, bloom: [0.42, 0.6, 0.9] },
    biome: { ...LEVELS.quarter.biome, ...common, city: null, warp: 0, micro: 0, floorBump: 0, mtnAmp: 0, tree: { thresh: 2, slopeMax: 0, line: 0 } },
    terrain, shadowExtent: 80, night: 1,
    road: { style: 'lot', barrier: 'concrete', railOffset: 1.2, shoulder: 'concrete', surface: 'road', wet: 0.55, centre: 'none', kerbs: false, startOffset: 150, finishOffset: -80, tex: { asphalt: 'asphalt', concrete: 'concrete' } },
    track: { ds: 2, smooth: 10, lead: 30, tail: 30, start: { x: 0, z: 0, y: 20, heading: 0 }, defaults: { w: 150, rw: 88, rim: 1, run: 200, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0 }, segs: segs([[420, 0]]) },
    targets: { bronze: 5000, silver: 11000, gold: 25000 }, timeLimit: 0,   // [lead] practice: no clock, no points, it never ends (pause → quit)
      // [hd] calibrated (wave 3): node dev/driftrig.mjs targets
  },
  // ---------------------------------------------------------------- easy: sunset river valley
  valley: {
    id: 'valley', name: 'SKYREACH VALLEY', sub: 'Riverside sweepers', difficulty: 'EASY', song: 'hub',
    env: { ...LEVELS.gorge.env, weather: 'none', sunDir: sun(-8, 31), sunIntensity: 4.4, ambient: 2.9, hemiSky: 0xcdd3e4, hemiGround: 0x9c8e7c, envIntensity: 0.34, sunColor: 0xffcf9e, rays: 0.3, sunGlow: 0.4, bloom: [0.14, 0.5, 1.05], contrast: 1.06 },
    biome: { ...LEVELS.gorge.biome, ...common, warp: 0.14, wallRough: 9, terraceH: 16, mtnAmp: 420, rimFar: 120, tree: { thresh: 0.3, slopeMax: 0.5, line: 220 } },
    terrain, shadowExtent: 75, riverSide: 1,
    road: { closureProps: false, barrier: 'guardrail', railOffset: 2.5, shoulder: 'grass', centre: 'dash', kerbs: false, ...ends(PRE.valley, POST.valley), tex: { asphalt: 'asphalt', rail: 'metal_rail', concrete: 'concrete' } },
    track: { stats: { km: 3.29, corners: 17 }, ds: 2, smooth: 16, lead: 40, tail: 60, start: { x: 0, z: 0, y: 130, heading: 0 }, riverSide: 1, defaults: { w: 13, rw: 6.5, rim: 70, run: 110, river: 10, mamp: 0.5, rough: 0.8, meander: 0.05, terrace: 0.3 },
      // [td] EASY, 3.3 km, 18 corners. Every corner is long, constant-radius and readable from its entry; nothing under 60 m
      // radius, 13-15 m of road, 2.5 m of grass before the rail. Gently downhill all the way (46 m).
      segs: course([...PRE.valley,
        S(70, { g: -1.2, rw: 8.5 }), S(120, { rw: 6.5 }),                              // staging apron, grid and a long run to build speed
        A(100, 60), S(50),                                                            // 1 Gatepost: gentle right, the first place to throw it in
        A(90, -75), A(85, 70),                                                        // 2-3 First Light: left into right, one transition, no straight between
        S(110, { g: -2 }),
        A(120, -30), A(74, 215, { bank: 0.04, rw: 7.5, g: -1 }), A(95, -40, { bank: 0, rw: 6.5 }),   // 4-6 THE OXBOW: set up left, then a 215 deg cambered carousel round the river bend
        S(60, { g: -2 }),
        A(95, -42), A(75, 55), A(85, -58), A(65, 45),                                 // 7-10 Four Sisters: even esses, the rhythm section
        S(160, { g: -2.4 }),                                                          // the fastest point on the map
        A(60, -100, { rw: 7.5, g: -1 }), S(40, { rw: 6.5 }),                          // 11 Mill Bend: the one real braking zone, widened at the apex
        A(130, 45, { g: -1.5 }), A(100, -115),                                        // 12-13 Long Shadow: kink right that sets up a long left
        S(140),
        A(125, 48, { g: -1 }), A(95, -48),                                           // 14-15 Heron Reach: two lazy sweepers, flat out with the tail out
        S(90, { g: -2 }),
        A(90, 80, { g: -1 }), S(45), A(70, 65),                                       // 16-17 Stone Bridge: double-apex right, hold one slide across the gap
        S(120, { g: -2 }),
        A(90, -130, { bank: -0.035, rw: 7.5, g: -1 }), A(140, -45, { bank: 0, rw: 6.5 }),   // 18 THE MEADOW: 175 deg cambered left that opens all the way to the line
        S(170, { g: -0.8 }),
        ...POST.valley]) },
    targets: { bronze: 3500, silver: 8000, gold: 20000 },   // [hd]
  },
  // ---------------------------------------------------------------- medium: alpine pass
  heights: {
    id: 'heights', name: 'GLACIER PASS', sub: 'Alpine hairpins', difficulty: 'MEDIUM', song: 'heights',
    env: { ...LEVELS.heights.env, weather: 'none', sunDir: sun(40, 46), ambient: 2.2 },
    biome: { ...LEVELS.heights.biome, ...common, warp: 0.12, wallRough: 10, terraceH: 18, mtnAmp: 620, rimFar: 160, coverAlt: 250, coverSoft: 30, tree: { thresh: 0.34, slopeMax: 0.5, line: 160 }, flora: { ...LEVELS.heights.biome.flora, snowAbove: 250 } },
    terrain, shadowExtent: 70,
    road: { closureProps: false, barrier: 'guardrail', railOffset: 1.1, shoulder: 'snow', centre: 'double', lineColor: 0xe8c860, kerbs: false, ...ends(PRE.heights, POST.heights), tex: { asphalt: 'asphalt_worn', rail: 'metal_rail', concrete: 'concrete' } },
    track: { stats: { km: 2.93, corners: 18 }, ds: 2, smooth: 12, lead: 40, tail: 60, start: { x: 0, z: 0, y: 480, heading: 20 }, defaults: { w: 11, rw: 5.2, rim: 64, run: 140, river: 0, mamp: 0.7, rough: 0.6, terrace: 0 },
      // [td] MEDIUM, 2.9 km, 18 corners, 187 m of descent at up to 10 %. Fast esses off the summit, a ladder of three hairpins
      // (25 m radius, widened to 14 m, flatter than the legs between them), a cambered balcony sweeper; then the lower half:
      // fast esses, two tighter hairpins back to back and a long cambered right along the lake.
      segs: course([...PRE.heights,
        S(60, { g: -6, rw: 7 }), S(90, { rw: 5.2 }),                                  // summit apron and grid
        A(65, 60, { g: -8 }), A(58, -82), A(70, 56, { g: -3 }),                       // 1-3 Summit Esses: right-left-right, easing over a crest
        S(100, { g: -10 }),                                                           // The Drop: the road falls away into the braking zone
        A(27, 174, { g: -6, rw: 7.5 }), S(45, { g: -10, rw: 5.2 }), A(220, -10), S(32),   // 4 Ladder I (right)
        A(24, -176, { g: -6, rw: 7 }), S(112, { g: -10, rw: 5.2 }),                 // 5 Ladder II (left)
        A(26, 172, { g: -6, rw: 7.2 }), S(100, { g: -8, rw: 5.2 }),                   // 6 Ladder III (right)
        A(85, -100, { g: -6, bank: -0.035, rw: 5.8 }), S(40, { bank: 0, rw: 5.2 }),   // 7 THE BALCONY: long cambered left along the drop
        A(50, 80), A(38, -80),                                                        // 8-9 Cornice: tight right-left flick
        S(110, { g: -10 }),                                                           // steepest straight on the map
        A(28, -160, { g: -6, rw: 7.2 }), A(90, 40, { g: -6, rw: 5.2 }),               // 10-11 Halfway House: opening hairpin, then right
        S(120, { g: -7 }),
        A(80, 50), A(60, -78), A(72, 68),                                             // 12-14 Glacier Esses: fast, downhill, each one linked to the next
        S(90, { g: -9 }),
        A(24, 168, { g: -5, rw: 7 }), S(80, { g: -9, rw: 5.2 }), A(27, -168, { g: -5, rw: 7.4 }),   // 15-16 The Twins: two tighter hairpins 80 m apart
        S(100, { g: -8, rw: 5.2 }),
        A(110, 150, { bank: 0.03, g: -3, rw: 6 }),                                    // 17 FROZEN LAKE: 150 deg cambered right, the longest slide on the mountain
        S(60, { bank: 0, rw: 5.2 }), A(60, -70, { g: -4 }),                           // 18 Last Gasp: left onto the run to the line
        S(160, { g: -2 }),
        ...POST.heights]) },
    targets: { bronze: 4500, silver: 10000, gold: 24000 },   // [hd]
  },
  // ---------------------------------------------------------------- hard: red desert canyon
  redrock: {
    id: 'redrock', name: 'RED ROCK', sub: 'Utah sandstone desert', difficulty: 'HARD', song: 'wastes',
    env: { ...LEVELS.wastes.env, weather: 'none', sunDir: sun(-60, 58), ambient: 2.4 },
    biome: { ...LEVELS.wastes.biome, ...common, warp: 0.1, wallRough: 7, terraceH: 34, terraceLedge: 0.72, mtnAmp: 180, rimFar: 110, tree: { thresh: 0.5, slopeMax: 0.3, line: 30 } },   // [rr] terraceH / Ledge: mesa steps (flat treads, ~35 m escarpments)
    terrain, shadowExtent: 65,
    road: { closureProps: false, barrier: 'concrete', railOffset: 0.7, shoulder: 'sand', centre: 'double', lineColor: 0xe8c860, kerbs: false, ...ends(PRE.redrock, POST.redrock), tex: { asphalt: 'asphalt_worn', concrete: 'concrete' } },
    track: { stats: { km: 3.67, corners: 29 }, ds: 2, smooth: 10, lead: 40, tail: 60, start: { x: 0, z: 0, y: 150, heading: -40 }, defaults: { w: 15, rw: 4.7, rim: 50, run: 92, river: 0, mamp: 1, rough: 0.45, terrace: 0.85 },
      // [td] HARD, 3.7 km, 29 corners. Rolling ground (+8 .. -7 %), 9.4 m of road, concrete at the edge. Corners tighten (2, 27),
      // hide behind crests (3, 23-25) or sit between slot-canyon walls (4-7, 12-13, 26); the banked Mesa Bowl and the Wash
      // are the two places to breathe.
      segs: (() => { const open = { w: 34, rim: 20, run: 150, terrace: 0.85 }, mid = { w: 15, rim: 50, run: 92, terrace: 0.85 }, slot = { w: 7.5, rim: 96, run: 44, terrace: 0.35 }; return course([...PRE.redrock,
        S(60, { ...open, g: -1.5, rw: 6.5 }), S(80, { rw: 4.7 }),                     // staging apron and grid on open desert
        A(50, 75), A(57, -40), A(34, -70, { g: 2 }),                                  // 1-2 Sidewinder: fast right, then a left that tightens
        S(60, { g: 6, ...mid }), A(45, 60, { g: 1 }), S(40, { g: -7 }),               // 3 Overlook: climb to a right-hander on the crest, then the drop
        A(34, -65, { ...slot, g: -4 }), A(28, 95), A(31, -85), A(36, 55),             // 4-7 THE NARROWS: four flicks between rock walls
        S(110, { ...mid, g: -1 }),
        A(20, -150, { ...open, rw: 6, g: 0 }),                                        // 8 Dry Wash: tight hairpin at the low point
        S(60, { g: 5, rw: 4.7 }), A(150, -20), S(40),                                 // climb onto the mesa
        A(30, -30, { g: 0 }), A(42, 25), A(42, 190, { bank: 0.07, rw: 6.5 }), A(42, 25, { bank: 0, rw: 4.7 }), A(30, -30),   // 9 MESA BOWL: banked 240 deg horseshoe
        S(30, { g: -5 }), A(44, -55), A(34, 55),                                      // 10-11 Rattler: downhill flick
        S(90, { g: -3, ...mid }),
        A(22, -150, { ...slot, rw: 5.2 }), A(28, 100, { rw: 4.7 }),                   // 12-13 Keyhole: hairpin inside the second slot, straight into a right
        S(50, { ...mid, g: 2 }), A(28, 85, { g: -6 }), S(25), A(24, -85), S(70, { g: 3 }),   // 14-15 Staircase: two square corners stepping down a ledge
        A(60, -40, { ...open, g: -2 }), S(110), A(100, 50, { g: -1 }), A(95, -70), A(100, 55), S(110),   // 16-19 THE WASH: flat-out sweepers down the dry river bed
        A(24, -168, { g: 4, rw: 6 }), S(105, { g: 8, rw: 4.7 }), A(23, 170, { g: 4, rw: 5.8 }), S(92, { g: 8, rw: 4.7 }), A(26, -172, { g: 4, rw: 6.2 }), S(70, { g: 6, rw: 4.7 }),   // 20-22 Switchback Climb: three uphill hairpins at 8 %
        A(110, 30, { ...mid, g: 3 }), S(50, { g: -4 }), A(110, -35, { g: 2 }), S(50, { g: -5 }), A(70, 50, { g: 0 }), S(60, { g: -3 }),   // 23-25 Rimrock: kinks over three blind crests
        A(30, -30, { ...slot }), A(38, 170, { rw: 5.4, g: -1 }), A(30, -20, { rw: 4.7 }),   // 26 CATHEDRAL: 170 deg carousel inside the third slot canyon
        S(90, { ...mid, g: -5 }),
        A(42, -50), A(22, -60, { rw: 5.6 }), S(70, { rw: 4.7, g: -2 }),               // 27 Devil's Elbow: downhill left that halves its radius
        A(57, 50, { g: 0 }), A(30, 80), A(60, -50, { ...open, g: -1 }),               // 28-29 Last Light: tightening right, then out left onto the flat
        S(150),
        ...POST.redrock]); })() },
    targets: { bronze: 5000, silver: 10000, gold: 19000 },   // [hd]
  },
  // ---------------------------------------------------------------- extreme: orbital station trench
  ring: {
    laps: 2,   // [lead] a race: two laps, then the results show the total time and score
    id: 'ring', name: 'THE RING', sub: 'Orbital drift deck', difficulty: 'EXTREME', song: 'ring',
    env: { ...LEVELS.ring.env, weather: 'none', sunDir: sun(52, 34), sunColor: 0xfff4e6, sunIntensity: 5.2, ambient: 0.9, hemiSky: 0x8c9cc8, hemiGround: 0x3c4250, fogDensity: 0.00004, fogUniform: 0, rays: 0.15, bloom: [0.3, 0.5, 1.0] },
    biome: { ...LEVELS.ring.biome, ...common, city: null, warp: 0, micro: 0, floorBump: 0, terraceH: 6, wallK: 2, mtnAmp: 0, tree: { thresh: 2, slopeMax: 0, line: 0 } },
    terrain, shadowExtent: 60, hull: 1,
    road: { barrier: 'metal', railOffset: 0.55, shoulder: 'metal', surface: 'road', centre: 'dash', lineColor: 0x9fe8ff, kerbs: true, startOffset: 20, kerbColors: [0xc98a1e, 0x23262b], tex: { asphalt: 'deck', metal: 'metal_rail' } },
    track: { stats: { km: 3.61, corners: 22 }, loop: true, ds: 2, smooth: 9, overlap: 160, start: { x: 0, z: 0, y: 80, heading: 90 }, defaults: { w: 70, rw: 5.6, rim: 2, run: 120, river: 0, mamp: 0, rough: 0, terrace: 0, meander: 0 },
      // [td] EXTREME, a closed 3.6 km lap, 22 corners and no two alike, 8.8 m between steel walls. Radii run from 15 m to 110 m;
      // one tight hairpin (Airlock) and one long banked keyhole (Reactor); the upper deck (5-9) is 6.7 m above the hull, reached by
      // a ramp that crests into a corner and left by downhill esses. The two straights marked fit are sized by the engine.
      segs: course([
        S(190),                                                                       // pit straight (start/finish line 23 m in)
        A(120, 55), A(70, 40), A(34, 65),                                             // 1 ANVIL: flat-out entry that keeps tightening, 120 -> 34 m
        S(120), A(32, -55), A(34, 60), S(70),                                         // 2-3 Switchgear: left-right flick
        A(110, -130, { bank: -0.05, rw: 6.4 }),                                         // 4 THE LONG LEFT: 130 deg banked sweeper, the fastest corner on the hull
        S(210, { bank: 0, rw: 5.6, g: 3.2 }),                                         // the ramp to the upper deck
        A(80, 40, { g: 0 }), S(140),                                                  // 5 Crest: right-hander over the top of the ramp
        A(24, 160, { rw: 7 }), S(110, { rw: 5.6 }),                                                           // 6 Airlock: the one tight hairpin, hard on the brakes
        A(50, -70), S(40), A(42, -75),                                                // 7-8 Twin Docks: double-apex left
        S(40, { g: -3.2 }), A(70, 45), A(60, -60), A(75, 40),                         // 9-11 Downshaft: esses falling back to the hull
        S(280, { g: 0 }),                                                             // back straight
        A(30, -30), A(36, 30), A(40, 180, { bank: 0.06, rw: 6.6 }), A(36, 30, { bank: 0, rw: 5.6 }), A(30, -30),   // 12-13 REACTOR: banked 240 deg keyhole round the core
        A(60, -25),
        S(230),                                                                       // the Spine, first part
        A(70, -50), A(55, 100, { rw: 6.4 }), A(80, -50, { rw: 5.6 }),                   // 14-16 Bulkhead: fast left, long right, fast left around an obstruction
        S(150, { fit: true }),                                                        // the Spine, second part: the fastest point of the lap
        A(36, -45), A(36, 90), A(36, -45),                                            // 17-19 Bus Stop: chicane from top speed
        S(120),
        A(60, -60), A(45, 90),                                                        // 20-21 Sternpost: opening left into a tighter right
        S(60), A(48, 60, { bank: 0.05 }),                                             // 22 Homecoming: banked right onto the pit straight
        S(150, { bank: 0, fit: true }),                                               // pit straight, first part
      ]) },
    targets: { bronze: 4000, silver: 8000, gold: 17000 },   // [hd] per lap
  },
};
// ---------------------------------------------------------------- [td] closed circuit: a purpose-built drift / race track
// It borrows the valley's sky and ground until it has its own set (looks.js, ground.js LAYERS, dress.js and backdrop.js key on the id).
// Lone Star sits on open, gently rolling ground: a low rise (rim) a long way out (run), almost no mountain beyond it.
// Skyreach uses the same shelf but in foothills (its own rim, run and biome below).
const CIRCUIT_GROUND = { w: 46, rw: 6.5, rim: 14, run: 110, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0 };
const CIRCUIT_BIOME = { warp: 0, floorBump: 0, wallRough: 1.5, mtnAmp: 0, rimFar: 0, terraceH: 0 };   // the rise falls back to nothing before the baked terrain ends, so its edge never shows as a cliff
MAPS.circuit = {
  id: 'circuit', name: 'SKYREACH CIRCUIT', sub: 'Mountain GP circuit', difficulty: 'CIRCUIT', song: 'hub', loop: true, like: 'valley', audioLike: 'valley', backdrop: 'circuit',
  env: { ...MAPS.valley.env }, biome: { ...MAPS.valley.biome, warp: 0.05, floorBump: 0, wallRough: 3, mtnAmp: 0, rimFar: 0, terraceH: 0 },   // forested foothills: soft slopes, no cliffs or terraces
  terrain, shadowExtent: 75,
  // [td] concrete blocks with tire walls on the outside of the corners, wide flat race curbs, a 20-slot grid
  road: { barrier: 'circuit', railOffset: 6, shoulder: 'grass', centre: 'none', kerbs: true, startOffset: 60, kerbWidth: [1.6, 2.1], gridSlots: 20, cornerMaxR: 200, tex: { asphalt: 'asphalt', concrete: 'concrete' } },
  track: { stats: { km: 3.35, corners: 15 }, loop: true, ds: 2, smooth: 14, overlap: 160, start: { x: 0, z: 0, y: 90, heading: 90 }, defaults: { ...CIRCUIT_GROUND, rim: 42, run: 90 },
    // The mountain circuit, the easier of the two: a closed 3.35 km lap in the foothills, clockwise, 15 corners, flowing, with
    // grades up to 4 % and crests in the esses, on the back straight and in the Brickyard. The two straights marked fit are sized by the engine.
    segs: course([
      S(400, { g: 0 }),                                                               // main straight (start/finish line 63 m in)
      A(40, 100, { g: -3 }), A(65, -50),                                              // 1-2 Gatehouse and Lookout: heavy stop into a right that opens left
      S(150),
      A(170, 60, { bank: 0.03, g: -4 }),                                            // 3 Long Meadow: fast cambered sweeper
      S(90, { bank: 0 }),
      A(90, -55, { g: 3 }), A(85, 70), A(80, -60, { g: -2 }), A(95, 45),                                   // 4-7 the Ribbons: four linked esses
      S(110, { g: 0 }),
      A(60, 85),                                                                      // 8 Southgate: right onto the back straight
      S(380, { g: 2.5 }), A(300, 14, { g: 0 }), S(380, { g: -2.5 }),                                         // back straight with a flat-out kink
      A(26, 141, { g: 0 }),                                                           // 9 Mill Hairpin: the heaviest stop of the lap
      S(120, { g: 4 }),
      A(55, -100), A(70, 40, { g: 1 }), A(50, -45, { g: -1.5 }),                                 // 10-12 Brickyard: medium-speed left, right, left
      S(90), A(85, 42), A(75, -42),                                                   // 13-14 Orchard: right-left flick
      S(120, { fit: true, g: 1 }),
      A(65, 115, { g: 0 }),                                                           // 15 Clubhouse: long right onto the main straight
      S(430, { fit: true }),                                                          // main straight, first part
    ]) },
  targets: { bronze: 2500, silver: 5000, gold: 10500 },   // [hd] per lap
};
// ---------------------------------------------------------------- [td] the harder circuit: hill-country Grand Prix track
// A simplified take on a well-known Texas layout, run anticlockwise: a steep climb to a blind hairpin, downhill esses,
// a long back straight, a stadium section and a triple-apex right. Borrows the circuit's look, ground and dressing.
MAPS.cota = {
  id: 'cota', name: 'LONE STAR CIRCUIT', sub: 'Texas GP circuit', difficulty: 'CIRCUIT', song: 'hub', loop: true, like: 'circuit', audioLike: 'valley', backdrop: 'cota',
  env: { ...MAPS.valley.env }, biome: { ...MAPS.valley.biome, ...CIRCUIT_BIOME },
  terrain, shadowExtent: 75,
  road: { barrier: 'circuit', railOffset: 6, shoulder: 'grass', centre: 'none', kerbs: true, startOffset: 60, kerbWidth: [1.6, 2.1], gridSlots: 20, cornerMaxR: 200, tower: 1, tex: { asphalt: 'asphalt', concrete: 'concrete' } },
  track: { stats: { km: 3.80, corners: 17 }, loop: true, ds: 2, smooth: 14, overlap: 160, start: { x: 0, z: 0, y: 60, heading: 90 }, defaults: { ...CIRCUIT_GROUND },
    segs: course([
      S(170, { g: 1 }), S(250, { g: 5.5 }),                                           // main straight, then the hill: 14 m of climb to the first corner
      A(30, -135, { g: 0 }),                                                   // 1 Summit: tight, wide left hairpin on the crest
      S(150, { g: -4.5 }),
      A(120, 50, { g: -3 }),                                                          // 2 Plunge: fast downhill right
      A(90, -55), A(85, 60), A(75, -60), A(70, 55, { g: -1 }),                        // 3-6 the Rattlesnake: esses that tighten as they go
      A(60, -45), A(55, 55), A(50, -40, { g: 0 }),                                    // 7-9 Sidewinder: three shorter flicks
      S(200), A(150, -30),                                                            // 10 Mesquite: flat-out left kink
      S(350), A(27, -130),                                                            // 11 Far Turn: hairpin onto the back straight
      S(900, { fit: true, g: -0.3 }),                                                 // back straight
      A(28, -95, { g: 0 }),                                                           // 12 Stockyard: heavy stop, tight left
      S(200), A(45, 85), A(40, 70), S(40), A(28, -150),                               // 13-14 the Stadium: long right, then a left hairpin under the stands
      S(40), A(85, 60), A(70, 60), A(90, 60),                                         // 15 the Carousel: one right with three apexes
      S(150), A(70, -85),                                                             // 16 Live Oak: fast left
      S(150), A(40, -90, { g: 0.5 }),                                                 // 17 Paddock: left onto the main straight
      S(400, { fit: true }),                                                          // main straight, first part
    ]) },
  targets: { bronze: 2500, silver: 5000, gold: 10500 },
};
MAPS.outback = makeOutback(MAPS);   // [outback] the third circuit: Australian mountain circuit (maps_outback.js)
// ---------------------------------------------------------------- [td] easy 2: container terminal on a hazy marine morning
// The lanes run between real container stacks: the stacks ARE the edge of the road (an invisible wall at the paved edge,
// barrierShow: [] draws no concrete anywhere). Along the quay ('dock': dropL sinks the ground beyond the left shoulder into
// the basin, river fills it to WATER_DROP below the deck) the same wall stands behind a line of precast barriers, so the car
// stays on the quay; waterFall still sends a car that ends up over the water in with a splash. Look in looks.js, dressing
// in dress_harbor.js.
const HARBOR_PRE = [S(50), A(150, 25), S(36)], HARBOR_POST = [S(130), A(140, -30), S(70)];
const harborRail = () => 'hide';
MAPS.harbor = {
  id: 'harbor', name: 'HARBOR YARD', sub: 'Foggy container port', difficulty: 'EASY', song: 'quarter', like: 'lot', audioLike: 'lot', backdrop: 'harbor', night: 0,
  env: { ...MAPS.lot.env }, biome: { ...MAPS.lot.biome, riverDepth: 0, water: { shallow: 0x1d3a42, deep: 0x061218, foam: 0x8fa0a4, flow: 0.25, bed: 0x1a2226 } },   // dark harbor water below the quay
  terrain, shadowExtent: 80, riverSide: -1, waterFall: { below: 1.0 },   // [assets] water 1.3 m below the road (WATER_DROP): splash 1.0 m down
  // the whole width between the stacks is paved (no shoulder to drop onto: the old 6.5 m concrete apron counted as off-road
  // and buzzed the camera every time a slide ran wide); 'metal' = the containers' bounce
  road: { barrier: 'metal', barrierShow: [], railMode: harborRail, fallOff: true, closureProps: false, railOffset: 0.35, shoulder: 'road', surface: 'road', wet: 0, centre: 'dash', lineColor: 0xe0b420, kerbs: false, cornerMaxR: 90, gridSlots: 4, ...ends(HARBOR_PRE, HARBOR_POST), tex: { asphalt: 'asphalt_worn', concrete: 'concrete' } },
  track: { stats: { km: 2.45, corners: 13 }, ds: 2, smooth: 14, lead: 40, tail: 60, start: { x: 0, z: 0, y: 6, heading: 0 }, riverSide: -1, defaults: { w: 70, rw: 11.5, rim: 1, run: 200, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0 },
    // EASY, flat, 2.45 km, 13 corners, no two alike. A clockwise run round the terminal: out of the gate through a fast
    // kink and a firmer left, right onto the quay (water on the left 1.3 m below the deck, behind a line of precast
    // barriers; the ship and three gantry cranes over the lane, then THE OPEN QUAY: no containers either side, a pontoon
    // and a trawler off the edge, ships at anchor), the Bollard Chicane off the quay, THE CANYON (an S between container
    // walls three and four high, RTG cranes spanning it), a double-apex right, THE BOX TUNNEL
    // (a covered run under a steel deck stacked with containers, kinked in the dark), a tightening left and THE STACK,
    // a right hairpin round the container pyramid, onto the run to the line.
    segs: course([...HARBOR_PRE,
      S(70, { rw: 12 }), S(110, { rw: 9.5 }),                                         // gate apron and grid
      A(125, 38), S(45), A(62, -64),                                                  // 1-2 Gatehouse: a flat-out right kink, then a firmer left
      S(90),
      A(40, 98, { rw: 10.5, w: 16, river: 260 }),                                     // 3 Quay Turn: right onto the quay
      S(130, { rw: 9.5, dropL: 9, cliffW: 4, tag: 'dock' }),                          // the quay: water on the left, the ship alongside
      A(330, 22, { tag: 'dock' }), S(110, { tag: 'dock' }),                           // a fast curving wharf under the gantry cranes
      S(30, { dropL: 0 }),
      A(34, 54, { rw: 10.5, w: 70, river: 0, tag: 'chicane' }), S(10, { tag: 'chicane' }), A(52, -70, { tag: 'chicane' }),   // 4-5 Bollard Chicane: a tight right flicked into a longer left
      S(55, { rw: 9.5 }),
      A(75, 62),                                                                      // 6 Lashing Bridge: open right into the yard
      S(40, { rw: 8, tag: 'canyon' }),
      A(60, -46, { tag: 'canyon' }), S(24, { tag: 'canyon' }), A(38, 112, { rw: 8.5, tag: 'canyon' }), S(20, { rw: 8, tag: 'canyon' }), A(72, -50, { tag: 'canyon' }),   // 7-9 THE CANYON: left, a long tight right, a fast left, between container walls
      S(50, { tag: 'canyon' }),
      S(40, { rw: 9.5 }),
      A(85, 42), S(28), A(44, 58),                                                    // 10 Reefer Corner: a double-apex right
      S(40),
      S(36, { rw: 8.5, tag: 'tunnel' }), A(170, -16, { tag: 'tunnel' }), S(36, { tag: 'tunnel' }),   // THE BOX TUNNEL: under a steel deck stacked with containers, a kink in the dark
      S(60, { rw: 9.5 }),
      A(95, -38), A(42, -54),                                                         // 11 Lashing Yard: a left that tightens
      S(80),
      A(27, 172, { rw: 11.5, tag: 'stack' }),                                         // 12 THE STACK: right hairpin round the container pyramid
      S(60, { rw: 9.5 }), A(110, 55), S(150),                                         // 13 Gate Kink and the run to the line
      ...HARBOR_POST]) },
  targets: { bronze: 2900, silver: 7000, gold: 17000 },   // [td] scaled with the route (2.09 -> 2.45 km): not yet calibrated with dev/driftrig.mjs targets
};
// ---------------------------------------------------------------- [td] hard 2: downtown after midnight, a street takeover
// Dry, clear night. The route runs through real streets: curbs and sidewalks are the edge (an invisible wall at the curb,
// barrierShow keeps a concrete parapet only on the on-ramp and the viaduct), side streets are closed with barricades,
// water-filled barriers, cones and parked cars. Buildings are the library's office blocks and storefronts (dress_city.js).
const CITY_PRE = [S(50), A(120, -30), S(36)], CITY_POST = [S(130), A(120, 30), S(70)];
MAPS.city = {
  id: 'city', name: 'NIGHT CITY', sub: 'Downtown at night', difficulty: 'HARD', song: 'quarter', like: 'lot', audioLike: 'lot', backdrop: 'city', night: 1,
  air: true,   // [cjump] the vertical model (game.js airStep): the Broken Joint jump on the viaduct
  env: { ...MAPS.lot.env }, biome: { ...MAPS.lot.biome, baseY: 19 },   // [city2] far ground level (the drops below take it ~7.6 m lower, under the city's own streets and lots; was the mid road height)
  terrain, shadowExtent: 70,
  road: { barrier: 'concrete', barrierShow: ['ramp', 'viaduct'], hiddenAs: 'curb', closureProps: false, railOffset: 0.3, shoulder: 'road', surface: 'road', wet: 0, centre: 'double', lanes: 2, edgeLine: false, lineColor: 0xd8b048, kerbs: false, cornerMaxR: 90, patchOpacity: 0.16, ...ends(CITY_PRE, CITY_POST), tex: { asphalt: 'asphalt_worn', concrete: 'concrete' },
    detail: 1,   // [city] worn asphalt + anti-tiled macro wear (cracks, wheel paths, patches), as the other maps: the plain asphalt read flat and plain under the sodium lights
    gantryLights: true,   // [isl5] floodlights on the START gantry (road.js)
    railMode: (side, s, fall, tr) => (tr && bridgeJumpRail(s, tr) ? 'hide' : 'rail'),   // [cjump] no parapet drawn across the gap (its collision stays)
    edgeY: (s, d, yRoad, tr) => (d < 1.0 && tr.tags.some((g) => (g.tag === 'ramp' || g.tag === 'viaduct') && s > g.s0 - 2 && s < g.s1 + 2) ? yRoad : null) },   // [cjump] on the ramp and the viaduct the deck runs flat to the parapet (city_district.js deck-edge strips), not down the road mesh's skirt
  track: { post: sculptBridgeJump, stats: { km: 2.61, corners: 14 }, ds: 2, smooth: 10, lead: 40, tail: 60, start: { x: 0, z: 0, y: 12, heading: 90 }, defaults: { w: 60, rw: 6, rim: 0, run: 200, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0, dropL: 1.6, dropR: 1.6, cliffW: 4 },
    // [city2] the terrain is pushed under the city: beyond the sidewalks it falls away (dropL / dropR), and on the elevated parts by
    // more than the road's height above the streets (the ramp on retained fill, the viaduct and the embankment curve as bridges: gap),
    // so dress_city's flat streets, sidewalks, lots, parks and building pads are the ground everywhere (no terrain shows in town)
    // HARD, 2.6 km. Square downtown corners, an on-ramp loop that climbs 8 m to the viaduct, the Broken Joint jump in the middle of the viaduct
    // (a broken overpass span), a curving tunnel, a palm boulevard with a tight chicane, a 160 deg hairpin and a decreasing-radius left.
    segs: course([...CITY_PRE,
      S(150, { rw: 7 }),                                                              // grid on Main Street
      A(28, 90, { rw: 6 }), S(140), A(28, -90), S(120), A(28, 90), S(160), A(30, -90),   // 1-4 The Grid: right, left, right, left through four intersections
      S(100),
      A(40, -30, { g: 4, tag: 'ramp', dropL: 11, dropR: 11 }), A(48, 240, { tag: 'ramp' }), A(40, -30, { tag: 'ramp' }),   // 5-7 On-Ramp: a climbing 240 deg loop
      S(520, { g: 0, tag: 'viaduct', gap: 1, jump: true }),                           // the river viaduct; [cjump] THE BROKEN JOINT in the middle of it: a heaved kicker, a 14 m gap, a sagged landing (city_jump.js)
      A(60, -80, { g: -2, tag: 'viaduct' }),                                          // 8 Embankment: fast left off the bridge [city2] (on the bridge too: parapets, lamps, deck)
      S(120, { tag: 'tunnel', gap: 0 }), A(90, 60, { tag: 'tunnel' }), S(80, { tag: 'tunnel', g: -1.5 }),   // 9 the tunnel, curving right under orange lamps
      A(28, -90, { g: 0, dropL: 1.6, dropR: 1.6 }),                                   // 10 Portal: square left out of the tunnel
      S(95, { tag: 'palms' }), A(20, -50), S(6), A(17, 70), S(105, { tag: 'palms' }),   // Palm Boulevard; [cjump] THE DOGLEG: a tight left-right chicane halfway down (was a 20 deg kink)
      A(16, 160, { rw: 6.6 }), A(30, -70, { rw: 6 }),                                // 11 [cjump] THE U-TURN: a 160 deg right hairpin that spits you out into a left (was a plain R35 right)
      S(70), A(48, -40), A(16, -50),                                                  // 12 [cjump] a left that tightens from R48 to R16 (decreasing radius; was a plain R28 square left)
      S(150),
      ...CITY_POST]) },
  targets: { bronze: 4000, silver: 8500, gold: 17000 },   // [td] red rock's targets scaled by length: not calibrated
};
// ---------------------------------------------------------------- [td] extreme 2: a lap of a volcanic island
// The sea is the open sea sheet on the outside (left) of the clockwise lap; the coast road runs along a 9.5 m lava cliff. The
// stratovolcano in the middle is baked into the terrain (biome.volcano). [isl2] Two excursions off the coast: the Jetty, a
// concrete-and-timber pier that runs out over the sea and turns back on its deck (no rails: fall off and you are in the water,
// waterFall), and the Fumarole Climb, a branch that climbs the volcano's flank round a sea inlet, runs along the top of its
// 40 m lava cliff with nothing on the sea side (respawnOff), then drops back to the coast (dress_island.js, terrain.js).
// [isl2] the open edges: both sides of the pier deck ('bridge' tag) and the sea side of the cliff-top run ('rim'); rails elsewhere
const islandRail = (side, s, fall, tr) => {
  if (!tr) return 'rail'; const w = tr.wrap(s);
  if (tr.tags.some((g) => (g.tag === 'bridge' || g.tag === 'bridge2' || g.tag === 'chasm') && w > g.s0 - 4 && w < g.s1 + 4)) return 'open';   // [isl5] chasm: no rails either side of the split   // [isl4] bridge2: the Old Trestle
  if (side < 0 && tr.tags.some((g) => g.tag === 'ledge' && w > g.s0 + 3 && w < g.s1 - 3)) return 'open';   // [isl4] the narrow ledges: nothing between the road and the drop to the sea
  // [isl4] the cliff-top run keeps its guardrail all the way (it was open there: a rail that stopped and started again on the way up)
  const cy = tr._cyn || (tr._cyn = ((c) => (c.length ? [Math.min(...c.map((g) => g.s0)), Math.max(...c.map((g) => g.s1))] : [1, 0]))(tr.tags.filter((g) => g.tag === 'canyon')));
  if (w > cy[0] + 14 && w < cy[1] - 8) return 'hide';   // [isl3] the canyon: the cut lava faces are the edge (an invisible wall at the foot of the rubble)
  return 'rail';
};
const islandInTag = (tag, pad = 0) => (s, tr) => { const w = tr.wrap(s), T = Array.isArray(tag) ? tag : [tag]; return tr.tags.some((g) => T.includes(g.tag) && w > g.s0 - pad && w < g.s1 + pad); };   // [isl4] one tag or a list
MAPS.island = {
  laps: 2,   // [ui] a closed loop that is not a circuit: two laps, then the results (like the Ring)
  id: 'island', name: 'VOLCANO ISLAND', sub: 'Lava fields, sea cliffs', difficulty: 'EXTREME', song: 'hub', loop: true, like: 'valley', audioLike: 'valley', backdrop: 'none',   // [isl] no painted strip: the real sea runs to the horizon
  air: true,   // [isl4] the vertical model (game.js airStep): the fissure jump, the hop over the edge lip
  respawnOff: { far: 16, time: 1.4 },   // [isl2] off the cliff-top run: fade and back on the course (game.js watchOffTrack)
  waterFall: { below: 3.2, where: islandInTag(['bridge', 'bridge2', 'ledge', 'chasm'], 30) },   // [isl4] off the trestle and the ledges too   // [isl2] off the jetty deck (3.4 m above the sea): splash, sink, back where you fell
  env: { ...MAPS.valley.env }, biome: { ...MAPS.valley.biome, warp: 0.03, wallRough: 2, terraceH: 0, mtnAmp: 80, rimFar: 9, riverDepth: 5, sea: { level: 0.9, glitter: { amp: 0.6, spark: 0.3, rough: 0.3 } }, sinkEdge: { floor: -30, w: 200 }, water: { shallow: 0x22bdb2, deep: 0x0b5288, foam: 0xf4f8f8, flow: 0.4, bed: 0x6a6052, surf: 0.85, reflSat: 0.9, reflTint: [0.78, 0.92, 1.06] },
    volcano: { h: 470, clear: 34, crater: 0.085, craterDepth: 48, gully: 14, profile: 1.8, dem: 'volcano_dem.bin', footM: 4300, turn: 200, craterPx: [8, 60], smoothRoad: 1, shift: [-10, -115] }, tree: { thresh: 0.28, slopeMax: 0.62, line: 150 }, roadCap: { slope: 4, shoulder: 1.6, reach: 40 } },   // [isl5] roadCap: no ground above any leg of the road (terrain.js)   // [isl] the stratovolcano is part of the baked terrain (src/run/terrain.js); [isl2] smoothRoad: the ground between legs at different heights is one smooth surface
  terrain: { ...terrain, fieldR: 800 }, shadowExtent: 75, riverSide: -1,   // a wide path field: the drop to the sea carries on to the edge of the map
  road: { barrier: 'guardrail', railOffset: 1.0, shoulder: 'sand', centre: 'double', lineColor: 0xe8c860, kerbs: false, startOffset: 60, cornerMaxR: 230, tex: { asphalt: 'asphalt_worn', rail: 'metal_rail', concrete: 'concrete' },
    detail: 1,   // [gapB] anti-tiled asphalt with macro wear: resurfaced runs, wheel paths, cracks, dust and ash on the climb (road.js)
    railMode: islandRail, railTidy: { minRun: 30, fillGap: 14, end: 6, drop: true }, fallOff: true,   // [isl5] railTidy.drop: no rail stubs (runs under 30 m go), short gaps closed
    lip: { h: 0.1, w: 0.42, at: 0.1 } },   // [isl4] lip: a 10 cm rounded concrete lip along the paved edges (road.js buildLip, game.js edgeLip)
  track: { post: (tr) => { sculptJump(tr); sculptChasm(tr); }, stats: { km: 4.9, corners: 30 }, loop: true, ds: 2, smooth: 11, overlap: 160, start: { x: 0, z: 0, y: 9, heading: 90 }, riverSide: -1, defaults: { w: 16, rw: 4.6, rim: 22, run: 6000, river: 0, mamp: 0.15, rough: 0.2, meander: 0, terrace: 0, dropL: 9.5, cliffW: 14 },
    // EXTREME: a closed lap, clockwise, 12.4 m of road between guardrails (15.5 m through the hairpins). The two straights marked
    // fit are sized by the engine.
    segs: course([
      S(200),                                                                         // harbor straight (start/finish line 63 m in)
      A(170, 30), S(24), A(36, 60),                                                   // 1-2 Windward: a fast right that tightens into a hard one
      S(70),
      A(90, -26), A(36, 92), S(14), A(40, -66),                                      // 3-5 Lava Field: fast left kink, hard right, left flick
      S(80, { g: -3.5 }),                                                             // dropping toward the jetty
      A(40, -90, { g: -3 }),                                                          // 6 Jetty: left off the coast road onto the pier
      S(24, { g: 0, tag: 'bridge', gap: 1, dropL: 12, dropR: 12, cliffW: 14 }), S(76, { tag: 'bridge' }),   // the pier, 4 m over the sea
      A(36, 180, { tag: 'bridge' }),                                                  // 7 PIER HEAD: a 180 on the deck, no rails
      S(100, { tag: 'bridge' }),
      A(40, -90, { g: 3, gap: 0, dropR: 0, dropL: 9.5 }),                             // 8 Quay: left back onto the coast road
      S(70, { g: 4, rw: 3.5, tag: 'ledge', dropL: 11, cliffW: 5 }),                                              // [isl4] THE QUAY LEDGE: 7 m of road on the cliff edge, no rail
      A(150, 45, { g: 0, cliffW: 36, dropL: 7, rw: 4.6 }),                                           // 9 Black Sand: sweeper onto the beach
      S(20), A(70, -40, { tag: 'bridge2', gap: 1, dropL: 12, dropR: 12, cliffW: 14, rw: 3.0 }), A(60, 80, { tag: 'bridge2' }), A(70, -40, { tag: 'bridge2' }),   // [isl4] round 3: 6 m between the curbs   // [isl4] THE OLD TRESTLE: off the beach, an S out across the bay on timber, no rails (island_trestle.js)
      S(20, { gap: 0, dropR: 0, cliffW: 14, dropL: 9.5, rw: 4.6 }),
      A(110, 45),                                                                     // 10 Reef: right along the south shore
      S(40),
      // --- the Fumarole Climb: up the flank round a sea inlet (on the left), along its cliff top, back down
      A(38, 90, { g: 7.6, dropL: 14 }), S(20, { dropL: 0 }), A(33, 90),            // 11-12 Ascent: two rights up the flank
      S(33), A(22, 270), S(67), A(25, -90),                                           // 13 [isl5] THE SPIRAL: a 270 deg right loop that climbs over its own approach on a concrete overpass, then a left out of it
      S(220),                                                                         //   (one crossing, 11 m of headroom; nothing else within ~25 m of another leg: island_overpass.js, terrain roadCap)
      S(60, { g: 1, dropL: 50, cliffW: 12, tag: 'rim' }), A(220, -14, { g: 0, tag: 'rim' }), S(90, { g: -1, tag: 'rim' }),   // the cliff top: nothing between the road and a 50 m drop to the inlet
      A(60, -76, { g: -6, bank: 0.035, dropL: 46 }),                                  // 14 Crater Drop: off-camber descending left over the inlet
      S(30, { g: -10, bank: 0, dropL: 36 }), A(14, 172, { g: -7, rw: 4.0, tag: 'ledge', dropL: 30, cliffW: 6 }), S(40, { g: -10, rw: 3.6, tag: 'ledge' }), A(14, -172, { g: -7, rw: 4.0, tag: 'ledge' }), S(26, { g: -10, rw: 4.6, dropL: 36, cliffW: 14 }),   // [isl4] THE CLIFF HAIRPINS: two R14 hairpins on 7-8 m of road over the inlet, no rail on the drop
      A(18, 90, { g: -8, dropL: 26, cliffW: 16, rw: 5.6 }),                          // 15 Lava Foot: [isl4] a hard right at the foot of the 10 % descent, back on the coast (was R40)
      S(100, { g: -4, dropL: 18, rw: 3.6, tag: 'ledge', cliffW: 5 }), S(60, { g: -4, dropL: 13, cliffW: 5, tag: 'ledge' }),   // [isl5] -4 % (was -10): the lap keeps 15 m for the Corkscrew
      S(10, { g: 0, dropL: 9.5, rw: 4.6, cliffW: 14 }),   // [isl4] THE LAVA LEDGE: narrow, no rail, an 18 m drop to the sea   // [isl4] rw back to 4.6 after the wider hairpin
      A(150, 34, { g: 4 }), A(48, 56, { g: 0 }),                                      // 16-17 Leeward: fast right that closes into a hard one (climbing)
      S(150, { fit: true }),
      A(34, -90, { dropL: 0, g: -5.4 }), S(20), A(44, -270),                          // 18-19 [isl5] THE CORKSCREW: a left, then a 270 deg left loop that drops 15 m and passes under its own entry (overpass)
      // --- [isl3] the LAVA CANYON: off the hairpins, up onto a young aa flow and through the road cut blasted into it; walls of
      // black lava two to three storeys high, a linked chain of esses with no room to straighten the car, out onto the north shore
      S(60, { g: 2.5 }),
      A(110, 50, { g: 1.5, tag: 'canyon', w: 6.0, rim: 6.5, run: 3, mamp: 0, dropL: 0 }),     // 20 Cut Entry: a fast right as the walls rise
      A(50, -64, { g: -1, tag: 'canyon', w: 6.2 }), S(14, { tag: 'canyon', w: 5.8 }),   // 21-24 the Canyon esses: left,
      A(42, 84, { tag: 'canyon', w: 7.0 }), S(10, { tag: 'canyon', w: 5.8 }),            //   right,
      A(46, -78, { g: -2, tag: 'canyon', w: 6.6 }), S(18, { tag: 'canyon', w: 5.8 }),    //   left,
      A(22, 52, { tag: 'canyon', w: 6.4, rw: 4.8 }),                                   //   [isl4] a tight right (R22, round 3: was R30) onto
      S(170, { tag: 'canyon', w: 6.8, rw: 4.4, g: 0, jump: true }),   // [isl4] round 3: 8.8 m of road, an 80 m run-up                   //   THE FISSURE: [isl4] an 80 m run-up, a 14 deg kicker, the heaved slab, a 36 m crack with lava in it (~95 km/h to clear), the landing (island_jump.js)
      A(76, -24, { g: -1.5, tag: 'canyon', w: 6.4, rw: 4.6 }), A(20, -36, { tag: 'canyon', w: 6.8, rw: 5.4 }), S(12, { tag: 'canyon', w: 5.8, rw: 4.6 }), A(52, 60, { tag: 'canyon', w: 6.2 }),   //   [isl4] Fissure Exit: a left that tightens hard (was one R56), then right again
      A(130, -22, { g: -2.5, tag: 'canyon', w: 6.0, rim: 6 }), S(60, { tag: 'canyon' }),       // 25 Flow Front: a flat-out flick as the cut opens
      A(90, 26, { g: -1, w: 16, rim: 22, run: 6000, mamp: 0.15, dropL: 9.5 }), A(20, 58, { rw: 5.6 }),   // 26 Black Rock Bay: [isl4] a right off the flow that closes up hard onto the north shore; [gapB] tighter (R20, was R24) and 16 deg further round
      S(36, { g: 0, rw: 4.6 }), A(170, -16),   // [gapB] so the run home starts pointing in and kinks back left: an S you have to correct out of
      S(60), A(50, -45, { tag: 'bridge2', gap: 1, dropL: 12, dropR: 12, cliffW: 14, rw: 3.0 }), S(24, { tag: 'bridge2' }), A(15, 135, { tag: 'bridge2' }), S(16, { tag: 'bridge2' }), A(50, -90, { tag: 'bridge2' }),   // 27 [isl5] THE NEEDLE: a second skinny timber trestle out over the bay, a tight right on the deck to drift round, a timber curb and the sea
      S(20, { gap: 0, dropR: 0, dropL: 9.5, cliffW: 14, rw: 4.6 }),
      S(30), S(96, { tag: 'chasm', rw: 6.6 }), S(10, { rw: 4.6 }), A(320, -8, { bank: 0.025 }), A(320, 8, { bank: 0 }),   // [isl5] round 5: wider, the lanes shoved outward; then a last gentle, banked S before the line   // 28 [isl5] THE CHASM: the road torn open down the middle over a pool of lava, two 4-5 m lanes either side, no rails (island_chasm.js)
      S(200, { fit: true }),
    ]) },
  targets: { bronze: 5000, silver: 10500, gold: 22000 },   // [isl2] per lap: the old lap's targets x1.3, the ratio of `driftrig.mjs targets` new/old (rig suggests 2000/3000/6000 vs 1500/2500/4500 before; 14/20 rig runs finish, 18/20 before)
};
// ---------------------------------------------------------------- [td] medium 2: a shore road at sunset
const COAST_PRE = [S(50), A(140, 28), S(36)], COAST_POST = [S(130), A(140, -30), S(70)];
// [gapE] Vista points: on the straights tagged 'vista' a paved turnout opens on the sea side (left), up to 4.8 m deep, with
// 16 m tapers at each end; the guardrail stops where it opens and a low stone wall runs round its outer edge (dress_coast.js
// builds it, its collision and the pad the car drives on). coastVista(s, tr) -> metres from the paved edge to the turnout's
// wall at s (0 outside one).
export const COAST_VISTA = { depth: 4.8, taper: 16, half: 34, rail: 1.25 };
export const coastVista = (s, tr) => {
  if (!tr || !tr.tags) return 0;
  for (const g of tr.tags) {
    if (g.tag !== 'vista') continue;
    const V = COAST_VISTA, c = (g.s0 + g.s1) / 2, half = Math.min(V.half, (g.s1 - g.s0) / 2 - 4), u = Math.abs(s - c);
    if (u >= half) continue;
    const k = Math.min(1, (half - u) / V.taper), e = k * k * (3 - 2 * k);
    return V.rail + (V.depth - V.rail) * e;
  }
  return 0;
};
// the guardrail: open across a vista (its wall takes over), and [gapE] none on the land side of the long straights where the
// verge is level ground or rises into the hillside (no drop to guard: PCH has a dirt verge and the bank there, no rail)
const coastStraight = (s, tr) => { for (let d = -50; d <= 50; d += 10) if (Math.abs(tr.curvature(s + d)) > 1 / 700) return false; return true; };
const coastRail = (side, s, fall, tr) => {
  if (!tr) return 'rail';
  if (side < 0 && coastVista(s, tr) > COAST_VISTA.rail + 0.05) return 'open';
  if (side > 0 && fall < 0.6 && coastStraight(s, tr) && !tr.tags.some((g) => g.tag === 'bridge' && s > g.s0 - 40 && s < g.s1 + 40)) return 'open';
  return 'rail';
};
MAPS.coast = {
  id: 'coast', name: 'COASTAL CLIFFS', sub: 'Sunset coast road', difficulty: 'MEDIUM', song: 'hub', like: 'cota', audioLike: 'valley', backdrop: 'none',   // [isl] no painted strip in front of the real sea
 
  env: { ...MAPS.valley.env }, biome: { ...MAPS.valley.biome, warp: 0.03, wallRough: 2, terraceH: 0, mtnAmp: 80, rimFar: 20, riverDepth: 5, sea: { level: -20.6, glitter: { amp: 1, spark: 1, rough: 0.16 } }, water: { shallow: 0x4a8fa0, deep: 0x123a58, foam: 0xfff0dc, flow: 0.4, bed: 0x3a3630, surf: 1 },
    // [cc] a road benched into the coastal hills (terrain.js TG_SIDE): the slope climbs inland (north-west, right of the road) to
    // ridges ~150 m up, and on the sea side drops past the 31 m cliff to the sea bed, so the Pacific is open to the horizon
    side: { up: [-0.83, -0.55], rise: 0.38, fall: 1.3, crest: 160, floor: -70, cut: 0.62, fill: 0.9, shoulder: 3.0, detail: 12, spur: 0, edge: 700, crumble: [2.2, 38, 2.5, 2.6] } },   // [cc2] crumble: slumps bite 2.2 m into the brow every ~38 m, a 2.5 m apron of fallen rock at the foot; [gapE] never within 2.6 m of the paved edge (the guardrail posts stand there)
  terrain: { ...terrain, fieldR: 800, margin: 520 }, shadowExtent: 75, riverSide: -1,   // a wide path field: the drop to the sea carries on to the edge of the map
  road: { closureProps: false, barrier: 'guardrail', railOffset: 1.1, shoulder: 'grass', centre: 'double', lineColor: 0xe8c860, kerbs: false, cornerMaxR: 130,   // [cc] no circuit kerbs on a highway
    railMode: coastRail, railTidy: { minRun: 36, fillGap: 22, end: 7 },   // [gapE] gaps at the vistas and along the cut bank; free ends turn down into the ground
    ...ends(COAST_PRE, COAST_POST), tex: { asphalt: 'asphalt_worn', rail: 'metal_rail', concrete: 'concrete' } },
  track: { stats: { km: 3.02, corners: 17 }, ds: 2, smooth: 13, lead: 40, tail: 60, start: { x: 0, z: 0, y: 9, heading: 0 }, riverSide: -1, defaults: { w: 16, rw: 5.2, rim: 46, run: 240, river: 0, mamp: 0.25, rough: 0.3, meander: 0, terrace: 0, dropL: 31, cliffW: 24 },   // [isl] grassy hills roll up on the land side
    // MEDIUM, 3.0 km, on a cliff top 30 m above the sea (dropL), the bridge over a flooded canyon (gap), 14 m of road. Medium-radius
    // corners that link in pairs, then [cc2] the run down to the beach: Devil's Slide (a tightening left over a 46 m drop), the
    // crest kink at Hurricane Point, the Bixby Switchback (two hairpins down the bluff, ~22 m lower) and Cove Bend to the line.
    segs: course([...COAST_PRE,
      S(60, { rw: 6.5 }), S(120, { rw: 5.2 }),                                        // lay-by and grid
      A(110, 45), A(90, -60),                                                         // 1-2 Tide Line: easy right into left
      S(120), A(70, 80),                                                              // 3 Cypress Point: long right round the headland
      S(100), A(60, -95), A(80, 50),                                                  // 4-5 Sea Lion Cove: tight left that opens right
      S(20, { tag: 'bridge' }), S(120, { tag: 'bridge', gap: 1, dropR: 31 }), S(20, { tag: 'bridge', gap: 0, dropR: 0 }),   // the bridge: abutments, then the span over the canyon
      A(55, -70), S(90), A(45, 100), A(60, -60),                                      // 6-8 Whale Rock: left, tight right, left
      S(28), S(84, { tag: 'vista', dropL: 0 }), S(28), A(95, 70), A(75, -85),         // 9-10 Golden Hour: fast right, long left ([gapE] a vista point on the straight before it: the bluff below it a steep slope, not a sheer face, so the turnout stands on ground)
      S(110), A(50, 90), S(80), A(65, -75), A(120, 40, { tag: 'lighthouse' }),        // 11-13 Lighthouse Bend: right, left, and out
      S(8, { g: 1.5 }), S(82, { g: 1.5, tag: 'vista', dropL: 0 }),                    // [gapE] Lighthouse vista: a turnout looking back at the light
      A(115, -28, { dropL: 46, cliffW: 16, bank: -0.025 }), A(72, -26), A(40, -34, { rw: 5.8 }),   // 14 DEVIL'S SLIDE: a left that keeps tightening, hung on a 46 m cliff, cambered toward the sea
      S(55, { g: 6, bank: 0, rw: 5.2, dropL: 31, cliffW: 24 }),                       // up the rise
      A(170, 26, { g: -6 }),                                                          // 15 Hurricane Point: flat-out right kink over a blind crest
      S(70, { g: -8, dropL: 0 }),
      A(24, -172, { g: -5, rw: 6.2 }), S(85, { g: -9, rw: 5.2 }), A(26, 170, { g: -5, rw: 6.2 }),   // 16-17 BIXBY SWITCHBACK: hairpin left, hairpin right, down the bluff toward the beach
      S(60, { g: -3, rw: 5.2, dropL: 7, cliffW: 12 }),
      A(75, 58, { g: -1 }),                                                           // 18 Cove Bend: a long right along the beach
      S(150, { g: 0 }),
      ...COAST_POST]) },
  signKeepOut: (s, side, tr) => side < 0 && (coastVista(s - 12, tr) > 0 || coastVista(s, tr) > 0 || coastVista(s + 12, tr) > 0),   // [gapE] no sign posts on a vista pad (dress_signs.js)
  targets: { bronze: 5300, silver: 12000, gold: 28000 },   // [td] the heights' targets scaled by length: not calibrated ([cc2] x1.33 for the 3.0 km route)
};
// ---------------------------------------------------------------- [td] extreme 3: the long Japanese mountain descent
const SAKURA_PRE = [S(50, { g: -3 }), A(120, 30), S(36)], SAKURA_POST = [S(130, { g: -2 }), A(120, -35), S(70)];
// [sak] a touge cut into the side of a mountain: the slope rises to the north-east (biome.side.up), the road is benched into
// it, and on the other side the ground falls away to forested ridges, a valley and the sea far below. dropL / dropR force a
// sheer rock face where the outside of a bend hangs over the drop. Guardrails (white, Japanese style) only where the ground
// falls away and only on some of it; open edges elsewhere (SAKURA_OPEN, track metres). Off the edge = respawn.
// [gapB] (track metres, after the longer route: the old ranges moved by what was inserted before them, plus the Panorama
// Sweep's outside edge over the valley)
const SAKURA_OPEN = [[1843, 2158, -1], [2766, 2959, 1], [3194, 3286, 1], [3514, 3611, -1], [1533, 1563, 1], [6685, 6780, 1], [5671, 5781, 1]];   // [gapB] the riverside range moved with the Staircase and the dam
const sakuraRail = (side, s, fall, tr) => {
  if (tr && tr.tags.some((g) => g.tag === 'tunnel' && s > g.s0 - 2 && s < g.s1 + 2)) return 'hide';   // tunnel: the lining is the wall
  if (tr && tr.tags.some((g) => (g.tag === 'arch' && s > g.s0 - 1 && s < g.s1 + 1) || (g.tag === 'bridge' && s > g.s0 - 15 && s < g.s1 + 15))) return 'hide';   // bridge: its own parapet, carried 16 m onto each approach [coll]; [rail2] the Akabashi's red railing starts at its deck: the white rail runs up to it (a 15 m gap at each end before)
  if (tr && tr.tags.some((g) => (g.tag === 'bridge' || g.tag === 'arch') && s > g.s0 - 48 && s < g.s1 + 48)) return 'rail';                            // [coll] and a guardrail on from there: no open gap at either end
  if (tr && tr.tags.some((g) => (g.tag === 'dam' || g.tag === 'damdrop' || g.tag === 'damview') && s > g.s0 - 1 && s < g.s1 + 1)) return 'open';                                 // [gapB] the dam's crest: nothing at its edges
  // [gapB] the rockfall shed: the hill side is its back wall (drawn by dress_sakura.js), a barrier. (The gutter's stone wall
  // only faces the cut where the bank is high, so the gutter keeps the open verge like the rest.)
  if (tr && fall < 2.2 && tr.tags.some((g) => g.tag === 'shed' && s > g.s0 - 1 && s < g.s1 + 1)) return 'hide';
  if (tr && tr.tags.some((g) => g.tag === 'shed' && s > g.s0 - 20 && s < g.s1 + 20)) return 'rail';                              // the valley side of the shed: a rail inside its columns
  if (tr && tr.tags.some((g) => g.tag === 'stair' && s > g.s0 - 2 && s < g.s1 + 2)) return 'open';                              // [gapB] the Staircase face: open edges, the view down
  if (tr && side < 0 && tr.tags.some((g) => g.tag === 'riverside' && s > g.s0 + 2 && s < g.s1 + 2)) return 'open';                // [gapB] the riverside's open edge (was a fixed range)
  if (SAKURA_OPEN.some(([a, b, sd]) => sd === side && s > a && s < b)) return 'open';
  // [rail2] from the start to the Akabashi: a guardrail wherever the verge falls away more than 1.2 m (the ground hovers ~1.8 m
  // down here, so it was alternating open edges with stubs of low concrete curb that read as a guardrail lying on the ground)
  if (tr && fall >= 1.2 && s < (tr.archS0 ??= Math.min(1e9, ...tr.tags.filter((g) => g.tag === 'arch').map((g) => g.s0))) - 1) return 'rail';
  if (fall < 2.2) return 'open';                                    // the hill side and level verges: a ditch or the cut bank, no rail
  return 'rail';
};
MAPS.sakura = {
  id: 'sakura', name: 'SAKURA PASS', sub: 'Cherry-blossom touge', difficulty: 'EXTREME', song: 'heights', like: 'valley', audioLike: 'heights', backdrop: 'none',   // [isl] no painted strip: its foreground trees stood in front of the real slopes
  respawnOff: { far: 16, time: 1.4 },   // [sak] off the edge or far off the road: fade and back on the course (game.js watchOffTrack)
  waterFall: { below: 3.0, where: (s, tr) => tr.tags.some((g) => (g.tag === 'dam' || g.tag === 'damdrop') && s > g.s0 - 2 && s < g.s1 + 2) },   // [gapB] off the dam's crest: into the reservoir or the river (waterfall.js; level.waterY: sakura_extras.js)
  env: { ...MAPS.valley.env }, biome: { ...MAPS.valley.biome, warp: 0.1, wallRough: 8, terraceH: 14, mtnAmp: 0, rimFar: 150,
    side: { up: [0.3, -1], rise: 0.5, fall: 0.85, crest: 170, floor: 115, cut: 1.15, fill: 0.95, shoulder: 2.2, detail: 16, spur: 16, edge: 420 },   // [sak] terrain.js TG_SIDE
    sea: { level: 112, reach: 9000, glitter: { amp: 0.9, spark: 0.35, rough: 0.34 } } },   // [sak] swell and a broad sun path instead of a mirror line (the 'pillar' under the sun)
  terrain: { ...terrain, margin: 560 }, shadowExtent: 70,
  road: { closureProps: false, barrier: 'guardrail', railOffset: 1.1, shoulder: 'grass', centre: 'double', lineColor: 0xe8e8e2, kerbs: false, ...ends(SAKURA_PRE, SAKURA_POST), tex: { asphalt: 'asphalt', rail: 'metal_rail', concrete: 'concrete' },   // [gapB] smooth, fresh, fast mountain tarmac (was the cracked asphalt_worn)
    railMode: sakuraRail, railPaint: 0xe9e9e4, fallOff: true, railTidy: { minRun: 32, fillGap: 26, end: 6 } },   // [sak] no rail stubs; free ends flare and turn down (road.js)
  track: { post: sculptSteps, stats: { km: 9.5, corners: 60 }, ds: 2, smooth: 12, lead: 40, tail: 60, start: { x: 0, z: 0, y: 630, heading: 20 }, defaults: { w: 9, rw: 3.4, rim: 64, run: 140, river: 0, mamp: 0.7, rough: 0.6, terrace: 0, cliffW: 18 },   // [gapB] narrow like a real touge (was w 11, rw 5.0)
    // EXTREME: the longest map (7.4 km, narrow like a real pass). A descent at up to 12 %: summit esses, [gapB] a climb over the Kannon spur along a
    // stone-walled gutter, the crest and the Kamikaze Drop (12 %, a compression halfway), a ladder of three hairpins, the
    // balcony, [gapB] the Ridge Esses (climbing), a gallery tunnel, more hairpins, the Twins, [gapB] the Stacked Ladder (four hairpins
    // stacked down the hillside, seen from the one above), the rockfall shed and the Devil's Ladder (six R16-17 hairpins), the torii straight, the Lake Bend, a second curving tunnel
    // that opens toward the sun, [gapB] the Panorama Sweep (a long downhill left-right over the valley), the Iroha Ladder, a last ladder, [gapB]
    // the narrow old bridge over the side gorge, the valley esses, the main bridge.
    segs: course([...SAKURA_PRE,
      S(60, { g: -6, rw: 4.8 }), S(90, { rw: 3.4 }),                                  // summit lay-by and grid
      A(65, 60, { g: -8 }), A(58, -82), A(70, 56, { g: -3 }),                         // 1-3 Summit Esses
      S(100, { g: -10 }),
      // [gapB] the Kannon spur: the road climbs over a shoulder of the mountain along a stone-walled gutter, crests, then
      // drops at 12 % with a compression halfway (the grade eases for 40 m and steepens again)
      A(120, -30, { g: 2 }), S(110, { g: 8, tag: 'gutter' }), A(140, 25, { g: 7, tag: 'gutter' }), S(60, { g: 2 }), S(50, { g: -3 }),   // 1a-1b Kannon Climb, a rounded crest
      // [gapB] the Kamikaze Drop, broken by the Akabashi (赤橋): a left onto a red steel deck-arch bridge over a side gorge, a
      // right off it, then the drop on at 12 % (sakura_extras.js: the arch, its spandrel columns, the vermilion railings)
      S(50, { g: -8 }), A(90, -28, { g: -10 }),
      S(14, { g: -6, rw: 3.0, tag: 'arch' }), S(100, { g: -6, tag: 'arch', gap: 1, dropL: 45, dropR: 45 }), S(14, { g: -6, tag: 'arch', gap: 0, dropL: 0, dropR: 0 }),
      A(90, 33, { g: -11, rw: 3.4 }), S(60, { g: -12 }),
      A(27, 174, { g: -6, dropL: 30 }), S(45, { g: -10, dropL: 0 }), A(220, -10), S(32),                   // 4 First Ladder I
      A(24, -176, { g: -6 }), S(112, { g: -10, tag: 'torii' }),                       // 5 First Ladder II, then the torii straight
      A(26, 172, { g: -6, dropL: 26 }), S(100, { g: -8, dropL: 0 }),                                     // 6 First Ladder III
      A(85, -75, { g: -6, bank: -0.035, dropL: 30 }), A(85, -25, { dropL: 45 }), S(40, { bank: 0 }),                 // 7 Balcony: long cambered left, the valley open on the left
      A(50, 80), A(38, -80, { dropL: 0 }),                                                         // 8-9 Cornice flick
      A(55, 70, { g: 5, rw: 3.1 }), S(30), A(50, -95, { g: 6, dropL: 25 }), S(40, { dropL: 0 }), A(60, 85, { g: 5 }), S(70, { g: 2, rw: 3.4 }), A(45, -60, { g: -4 }),   // [gapB] the Ridge Esses: up through linked bends along the ridge, narrow
      S(110, { g: -10, tag: 'tunnel', bore: 1 }),                                              // the first tunnel, steep
      A(28, -160, { g: -6, bore: 0 }), A(90, 40, { dropR: 30 }),                                              // 10-11 Halfway hairpin, then right along the edge
      S(120, { g: -7 }),
      A(80, 50, { dropR: 0 }), A(60, -78), A(72, 68),                                               // 12-14 Petal Esses
      S(90, { g: -9 }),
      A(24, 168, { g: -5, dropL: 24 }), S(80, { g: -9, dropL: 0 }), A(27, -168, { g: -5 }),                // 15-16 The Twins
      S(100, { g: -8 }),
      // [gapB] the Stacked Ladder: four tight hairpins stacked down the hillside, 60 m apart, each one looking down on the next
      A(25, 170, { g: -6, dropL: 26, rw: 3.1, tag: 'gpin' }), S(60, { g: -9, dropL: 0 }), A(24, -172, { g: -6, tag: 'gpin' }), S(60, { g: -9 }),   // [gapB] gpin: a U-gutter on the inside (sakura_extras.js)
      A(25, 170, { g: -6, dropL: 24, tag: 'gpin' }), S(60, { g: -9, dropL: 0 }), A(24, -168, { g: -6, tag: 'gpin' }),
      S(90, { g: -6, tag: 'shed', dropL: 30, rw: 3.4 }), S(20, { g: -6, dropL: 0 }),
      // [gapB] the Devil's Ladder, varied: a wide fast hairpin, a short tight one, a right that keeps tightening (R60, 35, 18),
      // a double-apex left (two R22 bites with a short straight between), an off-camber hairpin, then a long sweeping left out
      A(30, 150, { g: -6, rw: 2.9, dropL: 22 }), S(70, { g: -10, dropL: 0 }),                                   // a: wide and fast
      A(13, -150, { g: -7 }), S(40, { g: -9 }),                                                                 // b: short and tight
      A(60, 40, { g: -6 }), A(35, 50, { g: -6 }), A(18, 50, { g: -6, dropL: 20 }), S(45, { g: -10, dropL: 0 }),   // c: decreasing radius
      A(22, -80, { g: -6 }), S(18, { g: -7 }), A(22, -80, { g: -6 }), S(55, { g: -9 }),                          // d: double apex
      A(20, 140, { g: -6, bank: -0.03 }), S(40, { g: -8, bank: 0 }),                                             // e: off-camber hairpin
      A(40, -120, { g: -6 }), S(40, { g: -8, rw: 3.4 }),                                                         // f: a long sweeping left
      A(110, 150, { bank: 0.03, g: -3, dropL: 40 }),                                           // 17 Lake Bend: 150 deg cambered right over the drop
      S(60, { bank: 0 }), A(60, -70, { g: -4, dropL: 0 }),                                      // 18 left
      S(140, { tag: 'tunnel', g: -5, bore: 1 }), A(120, -60, { tag: 'tunnel' }), S(60, { g: -6, bore: 0 }),   // 19 the second tunnel, curving left and out into the sunset
      A(160, -55, { g: -7, dropR: 40 }), S(40, { g: -7, dropR: 0 }), A(160, 55, { g: -7, dropL: 40 }), S(20, { g: -6, dropL: 0 }),
      A(22, 172, { g: -6, rw: 3.0, dropR: 22 }), S(55, { g: -9, dropR: 0 }), A(21, -174, { g: -6 }), S(55, { g: -9 }), A(22, 172, { g: -6, dropR: 20 }), S(55, { g: -9, dropR: 0 }), A(21, -170, { g: -6, rw: 3.4 }),   // [gapB] the Iroha Ladder (いろは坂): four more hairpins under the sweep   // [gapB] the Panorama Sweep: a long downhill left then right, the valley and the sea below
      A(26, 170, { g: -5, dropL: 28 }), S(95, { g: -9, dropL: 0 }), A(26, -172, { g: -5 }), S(95, { g: -9 }), A(26, 170, { g: -5, dropL: 22 }),   // 20-22 Last Ladder
      S(110, { g: -7, dropL: 0 }),
      // [gapB] the Staircase: a steep 12 % drop, then five tight switchbacks (R18, a full 180 each, cambered into the turn)
      // stacked straight down one bare, steep face (Colorado style: ~20 deg, no trees, open edges), 30 m legs at 13.9 %, so from
      // each hairpin the ones below are in view under the car (the stack steps down toward the valley, a long right out of it); a combo for consecutive drifted ones (sakura_extras.js);
      // spires: 1 = a 'face' to the side terrain (run/terrain.js): even ramps between the legs instead of benches and cut walls
      S(120, { g: -12 }), A(90, -76, { g: -8 }), S(40, { g: -12 }),
      A(18, -180, { g: -12, rw: 3.0, bank: -0.08, spires: 1, tag: 'stair' }), S(30, { g: -13.9, bank: 0, tag: 'stair' }), A(18, 180, { g: -12, bank: 0.08, tag: 'stair' }), S(30, { g: -13.9, bank: 0, tag: 'stair' }),
      A(18, -180, { g: -12, bank: -0.08, tag: 'stair' }), S(30, { g: -13.9, bank: 0, tag: 'stair' }), A(18, 180, { g: -12, bank: 0.08, tag: 'stair' }), S(30, { g: -13.9, bank: 0, tag: 'stair' }),
      A(18, -180, { g: -12, bank: -0.08, tag: 'stair' }), S(14, { g: -6, bank: 0, rw: 3.4, spires: 0 }), A(55, 128, { g: -3 }), S(40, { g: -3 }), A(60, 128, { g: -2 }), S(20, { g: -2 }),
      // [gapB] the dam: the road ends in a rounded viewpoint pull-off; off its open end a metre's drop onto the curved crest of an
      // arch dam, 4.5 m of concrete with nothing at its edges (the sheer face on one side, the reservoir on the other: off it is
      // into the water), and another metre down off its far end onto the road on (sakura_extras.js: sculptSteps, the dam)
      // [damfix] the pull-off is a round cul-de-sac bulb (sakura_extras.js sculptSteps shapes its width), the crest 4.5 m (was 4.0)
      S(30, { g: -1, rw: 3.4 }), S(44, { g: 0, rw: 3.4, tag: 'damview' }), S(6, { g: 0, rw: 1.62, tag: 'damdrop' }),   // the viewpoint pull-off, then a metre down onto the crest
      A(160, -50, { g: 0, tag: 'dam', rw: 1.62, gap: 1, dropL: 34, dropR: 34 }), S(16, { tag: 'dam', rw: 1.62, gap: 0, dropL: 0, dropR: 0 }), S(6, { rw: 1.62, tag: 'damdrop' }), S(14, { rw: 2.4 }), A(100, 64, { rw: 3.4 }),   // the curved arch-dam crest, a metre down off its far end
      S(14, { g: -3, tag: 'bridge', rw: 2.7 }), S(60, { g: -3, tag: 'bridge', gap: 1, dropL: 40, dropR: 40, rw: 2.7 }), S(14, { g: -3, tag: 'bridge', gap: 0, dropL: 0, dropR: 0, rw: 2.7 }), S(30, { g: -4, rw: 3.4 }),   // [gapB] the narrow old bridge over the side gorge (one and a half lanes)
      A(90, -60, { g: -1 }), A(80, 60),                                               // 23-24 Valley Esses
      S(20, { g: -2, tag: 'bridge' }), S(100, { g: -2, tag: 'bridge', gap: 1, dropL: 36, dropR: 36 }), S(20, { g: -2, tag: 'bridge', gap: 0, dropL: 0, dropR: 0 }),                                             // the gorge bridge
      // [gapB] the Loop Bridge (after Kawazu-Nanadaru): a concrete viaduct winding down two full turns stacked over each other,
      // R36 at 6 %, guardrails, the deck above or below in view the whole way round; LOOP BRIDGE for a clean pass (sakura_extras.js)
      // [wall2] the loop at 5 % (was 6 %) and the run to the line level (was -0.5 to -1 %): the last 500 m lay up to 6 m under the
      // sea's level, the road cut was a channel of sea water; now it stays ~2-3 m over it, a sea wall where the water is beside it
      S(30, { g: -2, rw: 3.0, tag: 'loop', gap: 1, dropL: 30, dropR: 30 }), A(36, -360, { g: -5, tag: 'loop' }), S(24, { g: -5, tag: 'loop' }), A(36, -360, { g: -5, tag: 'loop' }),
      S(30, { g: -2, tag: 'loop', gap: 0, dropL: 0, dropR: 0, rw: 3.4 }), A(70, 40, { g: 0 }), S(30, { g: 0 }), A(70, -40, { g: 0 }),
      A(100, -90, { g: 0, tag: 'riverside' }),                                     // 25 Riverside: long left to the line
      S(180, { g: 0, dropL: 38, tag: 'riverside' }),
      ...SAKURA_POST]) },
  targets: { bronze: 12300, silver: 27500, gold: 64000 },   // [td] the heights' targets scaled by length: not calibrated; [gapB] x1.73 with the longer route, x1.12 for 9.49 km (the loop bridge, the switchback tiers)
};
// ---------------------------------------------------------------- [td] practice 2: abandoned airfield at golden hour
// One straight 'track' whose paved half-width is the whole pad (see dress_airfield.js for what is painted and parked on it).
MAPS.airfield = {
  id: 'airfield', name: 'AIRFIELD', sub: 'Runway and hangars', difficulty: 'PRACTICE', song: 'hub', free: true, like: 'cota', audioLike: 'valley', backdrop: 'none',   // [isl] the real tree line and hangars on the horizon instead of a painted strip
  env: { ...MAPS.valley.env }, biome: { ...MAPS.valley.biome, ...CIRCUIT_BIOME },
  terrain, shadowExtent: 80,
  road: { style: 'pad', barrier: 'guardrail', railOffset: 55, shoulder: 'grass', surface: 'road', centre: 'none', kerbs: false, startOffset: 200, finishOffset: -80, tex: { asphalt: 'concrete', rail: 'metal_rail', concrete: 'concrete' } },
  track: { stats: { km: 1.7, corners: 0 }, ds: 2, smooth: 10, lead: 30, tail: 30, start: { x: 0, z: 0, y: 40, heading: 0 }, defaults: { w: 150, rw: 80, rim: 5, run: 260, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0 }, segs: segs([[1700, 0]]) },
  targets: { bronze: 5000, silver: 11000, gold: 25000 }, timeLimit: 0,
};
MAPS.vine = vineMap({ S, A, course, ends, terrain, common, sun, LEVELS, MAPS });   // [vine]
MAPS.pg = pgMap({ segs, terrain, MAPS, CIRCUIT_BIOME });   // [pg]
MAPS.highland = highlandMap({ S, A, course, ends, terrain, common, sun, LEVELS, MAPS });   // [highland]
MAPS.karst = defineKarst(MAPS);   // [karst]
export const MAP_ORDER = ['pg', 'lot', 'airfield', 'circuit', 'cota', 'outback', 'harbor', 'valley', 'vine', 'heights', 'coast', 'highland', 'redrock', 'city', 'ring', 'island', 'sakura', 'karst'];   // menu order: practice, then the circuits, then the levels easy → extreme, Sakura Pass last; NEXT MAP follows it

// [lead] wider roads everywhere but the open lot: every paved half-width (rw) and the shelf cut for it (w) × ROAD_WIDEN.
// Done once here so per-corner widening keeps its proportions; shared option objects are scaled only once.
export const ROAD_WIDEN = 1.35;
{
  const seen = new WeakSet();
  const widen = (o) => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); if (typeof o.rw === 'number') o.rw = +(o.rw * ROAD_WIDEN).toFixed(2); if (typeof o.w === 'number') o.w = +(o.w * ROAD_WIDEN).toFixed(2); };
  for (const id of MAP_ORDER) {
    if (id === 'lot' || !MAPS[id] || !MAPS[id].track) continue;
    const tr = MAPS[id].track; widen(tr.defaults);
    for (const sg of tr.segs || []) widen(Array.isArray(sg) ? sg[2] : sg && (sg.o || sg));
    // tight corners (radius under 45 m, 60 degrees or more) get another 25% on top, then the road returns to its width
    let cur = tr.defaults.rw, curW = tr.defaults.w; const segs = tr.segs || [];
    for (let k = 0; k < segs.length; k++) {
      const sg = segs[k]; if (!sg || typeof sg !== 'object' || Array.isArray(sg)) continue;
      if (typeof sg.rw === 'number' && !sg._wide) cur = sg.rw;
      if (typeof sg.w === 'number') curW = sg.w;
      const deg = Math.abs(sg.turn || 0), R = deg > 0 ? sg.len / (deg * Math.PI / 180) : 1e9;
      if (deg >= 60 && R < 45) {
        const base = cur; sg.rw = +(Math.max(sg.rw || 0, base) * 1.25).toFixed(2); sg._wide = true;
        if (curW < sg.rw + 2) { sg.w = +(sg.rw + 2).toFixed(2); const nw = curW; const nx2 = segs[k + 1]; if (nx2 && typeof nx2 === 'object' && typeof nx2.w !== 'number') nx2.w = nw; }   // keep cut walls clear of the wider road
        const nx = segs[k + 1]; if (nx && typeof nx === 'object' && typeof nx.rw !== 'number') nx.rw = base;
      }
    }
  }
}
