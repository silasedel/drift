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
    id: 'lot', name: 'THE LOT', sub: 'Open practice pad under the neon skyline', difficulty: 'PRACTICE', song: 'quarter', free: true,
    env: { ...LEVELS.quarter.env, sunIntensity: 1.5, ambient: 1.25, weather: 'none', fogDensity: 0.00016, bloom: [0.42, 0.6, 0.9] },
    biome: { ...LEVELS.quarter.biome, ...common, city: null, warp: 0, micro: 0, floorBump: 0, mtnAmp: 0, tree: { thresh: 2, slopeMax: 0, line: 0 } },
    terrain, shadowExtent: 80, night: 1,
    road: { style: 'lot', barrier: 'concrete', railOffset: 1.2, shoulder: 'concrete', surface: 'road', wet: 0.55, centre: 'none', kerbs: false, startOffset: 150, finishOffset: -80, tex: { asphalt: 'asphalt', concrete: 'concrete' } },
    track: { ds: 2, smooth: 10, lead: 30, tail: 30, start: { x: 0, z: 0, y: 20, heading: 0 }, defaults: { w: 150, rw: 88, rim: 1, run: 200, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0 }, segs: segs([[420, 0]]) },
    targets: { bronze: 3000, silver: 10000, gold: 25000 }, timeLimit: 120,   // [hd] calibrated: node dev/driftrig.mjs targets
  },
  // ---------------------------------------------------------------- easy: sunset river valley
  valley: {
    id: 'valley', name: 'SKYREACH VALLEY', sub: 'Wide, flowing sweepers along the river', difficulty: 'EASY', song: 'hub',
    env: { ...LEVELS.gorge.env, weather: 'none', sunDir: sun(-8, 31), sunIntensity: 4.4, ambient: 2.9, hemiSky: 0xcdd3e4, hemiGround: 0x9c8e7c, envIntensity: 0.34, sunColor: 0xffcf9e, rays: 0.3, sunGlow: 0.4, bloom: [0.14, 0.5, 1.05], contrast: 1.06 },
    biome: { ...LEVELS.gorge.biome, ...common, warp: 0.14, wallRough: 9, terraceH: 16, mtnAmp: 420, rimFar: 120, tree: { thresh: 0.3, slopeMax: 0.5, line: 220 } },
    terrain, shadowExtent: 75, riverSide: 1,
    road: { barrier: 'guardrail', railOffset: 2.5, shoulder: 'grass', centre: 'dash', ...ends(PRE.valley, POST.valley), tex: { asphalt: 'asphalt', rail: 'metal_rail', concrete: 'concrete' } },
    track: { stats: { km: 3.32, corners: 18 }, ds: 2, smooth: 16, lead: 40, tail: 60, start: { x: 0, z: 0, y: 130, heading: 0 }, riverSide: 1, defaults: { w: 13, rw: 6.5, rim: 70, run: 110, river: 10, mamp: 0.5, rough: 0.8, meander: 0.05, terrace: 0.3 },
      // [td] EASY, 3.3 km, 18 corners. Every corner is long, constant-radius and readable from its entry; nothing under 60 m
      // radius, 13-15 m of road, 2.5 m of grass before the rail. Gently downhill all the way (46 m).
      segs: course([...PRE.valley,
        S(70, { g: -1.2, rw: 8.5 }), S(120, { rw: 6.5 }),                              // staging apron, grid and a long run to build speed
        A(100, 60), S(50),                                                            // 1 Gatepost: gentle right, the first place to throw it in
        A(90, -75), A(85, 70),                                                        // 2-3 First Light: left into right, one transition, no straight between
        S(110, { g: -2 }),
        A(110, -35), A(74, 215, { bank: 0.04, rw: 7.5, g: -1 }), A(110, -35, { bank: 0, rw: 6.5 }),   // 4-6 THE OXBOW: set up left, then a 215 deg cambered carousel round the river bend
        S(60, { g: -2 }),
        A(80, -48), A(80, 48), A(80, -48), A(80, 48),                                 // 7-10 Four Sisters: even esses, the rhythm section
        S(160, { g: -2.4 }),                                                          // the fastest point on the map
        A(60, -100, { rw: 7.5, g: -1 }), S(40, { rw: 6.5 }),                          // 11 Mill Bend: the one real braking zone, widened at the apex
        A(130, 45, { g: -1.5 }), A(100, -115),                                        // 12-13 Long Shadow: kink right that sets up a long left
        S(140),
        A(110, 55, { g: -1 }), A(110, -55),                                           // 14-15 Heron Reach: two lazy sweepers, flat out with the tail out
        S(90, { g: -2 }),
        A(85, 75, { g: -1 }), S(50), A(85, 70),                                       // 16-17 Stone Bridge: double-apex right, hold one slide across the gap
        S(120, { g: -2 }),
        A(90, -130, { bank: -0.035, rw: 7.5, g: -1 }), A(140, -45, { bank: 0, rw: 6.5 }),   // 18 THE MEADOW: 175 deg cambered left that opens all the way to the line
        S(170, { g: -0.8 }),
        ...POST.valley]) },
    targets: { bronze: 6500, silver: 13000, gold: 25000 },   // [hd]
  },
  // ---------------------------------------------------------------- medium: alpine pass
  heights: {
    id: 'heights', name: 'THE HEIGHTS', sub: 'Alpine descent with real hairpins', difficulty: 'MEDIUM', song: 'heights',
    env: { ...LEVELS.heights.env, weather: 'none', sunDir: sun(40, 46), ambient: 2.2 },
    biome: { ...LEVELS.heights.biome, ...common, warp: 0.12, wallRough: 10, terraceH: 18, mtnAmp: 620, rimFar: 160, coverAlt: 250, coverSoft: 30, tree: { thresh: 0.34, slopeMax: 0.5, line: 160 }, flora: { ...LEVELS.heights.biome.flora, snowAbove: 250 } },
    terrain, shadowExtent: 70,
    road: { barrier: 'guardrail', railOffset: 1.1, shoulder: 'snow', centre: 'double', lineColor: 0xe8c860, ...ends(PRE.heights, POST.heights), tex: { asphalt: 'asphalt_worn', rail: 'metal_rail', concrete: 'concrete' } },
    track: { stats: { km: 2.91, corners: 18 }, ds: 2, smooth: 12, lead: 40, tail: 60, start: { x: 0, z: 0, y: 480, heading: 20 }, defaults: { w: 11, rw: 5.2, rim: 64, run: 140, river: 0, mamp: 0.7, rough: 0.6, terrace: 0 },
      // [td] MEDIUM, 2.9 km, 18 corners, 187 m of descent at up to 10 %. Fast esses off the summit, a ladder of three hairpins
      // (25 m radius, widened to 14 m, flatter than the legs between them), a cambered balcony sweeper; then the lower half:
      // fast esses, two tighter hairpins back to back and a long cambered right along the lake.
      segs: course([...PRE.heights,
        S(60, { g: -6, rw: 7 }), S(90, { rw: 5.2 }),                                  // summit apron and grid
        A(65, 60, { g: -8 }), A(58, -82), A(70, 56, { g: -3 }),                       // 1-3 Summit Esses: right-left-right, easing over a crest
        S(100, { g: -10 }),                                                           // The Drop: the road falls away into the braking zone
        A(25, 174, { g: -6, rw: 7.2 }), S(45, { g: -10, rw: 5.2 }), A(220, -10), S(32),   // 4 Ladder I (right)
        A(25, -176, { g: -6, rw: 7.2 }), S(112, { g: -10, rw: 5.2 }),                 // 5 Ladder II (left)
        A(25, 172, { g: -6, rw: 7.2 }), S(100, { g: -8, rw: 5.2 }),                   // 6 Ladder III (right)
        A(85, -100, { g: -6, bank: -0.035, rw: 5.8 }), S(40, { bank: 0, rw: 5.2 }),   // 7 THE BALCONY: long cambered left along the drop
        A(45, 85), A(45, -85),                                                        // 8-9 Cornice: tight right-left flick
        S(110, { g: -10 }),                                                           // steepest straight on the map
        A(28, -160, { g: -6, rw: 7.2 }), A(90, 40, { g: -6, rw: 5.2 }),               // 10-11 Halfway House: opening hairpin, then right
        S(120, { g: -7 }),
        A(70, 55), A(65, -75), A(70, 60),                                             // 12-14 Glacier Esses: fast, downhill, each one linked to the next
        S(90, { g: -9 }),
        A(23, 170, { g: -5, rw: 7 }), S(80, { g: -9, rw: 5.2 }), A(23, -170, { g: -5, rw: 7 }),   // 15-16 The Twins: two tighter hairpins 80 m apart
        S(100, { g: -8, rw: 5.2 }),
        A(110, 150, { bank: 0.03, g: -3, rw: 6 }),                                    // 17 FROZEN LAKE: 150 deg cambered right, the longest slide on the mountain
        S(60, { bank: 0, rw: 5.2 }), A(60, -70, { g: -4 }),                           // 18 Last Gasp: left onto the run to the line
        S(160, { g: -2 }),
        ...POST.heights]) },
    targets: { bronze: 8500, silver: 17000, gold: 28000 },   // [hd]
  },
  // ---------------------------------------------------------------- hard: red desert canyon
  redrock: {
    id: 'redrock', name: 'RED ROCK', sub: 'Desert switchbacks and slot canyons lined with concrete', difficulty: 'HARD', song: 'wastes',
    env: { ...LEVELS.wastes.env, weather: 'none', sunDir: sun(-60, 58), ambient: 2.4 },
    biome: { ...LEVELS.wastes.biome, ...common, warp: 0.1, wallRough: 7, terraceH: 9, mtnAmp: 180, rimFar: 110, tree: { thresh: 0.5, slopeMax: 0.3, line: 30 } },
    terrain, shadowExtent: 65,
    road: { barrier: 'concrete', railOffset: 0.7, shoulder: 'sand', centre: 'double', lineColor: 0xe8c860, ...ends(PRE.redrock, POST.redrock), tex: { asphalt: 'asphalt_worn', concrete: 'concrete' } },
    track: { stats: { km: 3.68, corners: 29 }, ds: 2, smooth: 10, lead: 40, tail: 60, start: { x: 0, z: 0, y: 150, heading: -40 }, defaults: { w: 15, rw: 4.7, rim: 50, run: 92, river: 0, mamp: 1, rough: 0.45, terrace: 0.12 },
      // [td] HARD, 3.7 km, 29 corners. Rolling ground (+8 .. -7 %), 9.4 m of road, concrete at the edge. Corners tighten (2, 27),
      // hide behind crests (3, 23-25) or sit between slot-canyon walls (4-7, 12-13, 26); the banked Mesa Bowl and the Wash
      // are the two places to breathe.
      segs: (() => { const open = { w: 34, rim: 20, run: 150 }, mid = { w: 15, rim: 50, run: 92 }, slot = { w: 7.5, rim: 96, run: 44 }; return course([...PRE.redrock,
        S(60, { ...open, g: -1.5, rw: 6.5 }), S(80, { rw: 4.7 }),                     // staging apron and grid on open desert
        A(50, 75), A(57, -40), A(34, -70, { g: 2 }),                                  // 1-2 Sidewinder: fast right, then a left that tightens
        S(60, { g: 6, ...mid }), A(45, 60, { g: 1 }), S(40, { g: -7 }),               // 3 Overlook: climb to a right-hander on the crest, then the drop
        A(32, -70, { ...slot, g: -4 }), A(30, 90), A(30, -90), A(32, 70),             // 4-7 THE NARROWS: four flicks between rock walls
        S(110, { ...mid, g: -1 }),
        A(20, -150, { ...open, rw: 6, g: 0 }),                                        // 8 Dry Wash: tight hairpin at the low point
        S(60, { g: 5, rw: 4.7 }), A(150, -20), S(40),                                 // climb onto the mesa
        A(30, -30, { g: 0 }), A(42, 25), A(42, 190, { bank: 0.07, rw: 6.5 }), A(42, 25, { bank: 0, rw: 4.7 }), A(30, -30),   // 9 MESA BOWL: banked 240 deg horseshoe
        S(30, { g: -5 }), A(40, -60), A(40, 60),                                      // 10-11 Rattler: downhill flick
        S(90, { g: -3, ...mid }),
        A(22, -150, { ...slot, rw: 5.2 }), A(28, 100, { rw: 4.7 }),                   // 12-13 Keyhole: hairpin inside the second slot, straight into a right
        S(50, { ...mid, g: 2 }), A(26, 90, { g: -6 }), S(25), A(26, -90), S(70, { g: 3 }),   // 14-15 Staircase: two square corners stepping down a ledge
        A(60, -40, { ...open, g: -2 }), S(110), A(100, 50, { g: -1 }), A(95, -70), A(100, 55), S(110),   // 16-19 THE WASH: flat-out sweepers down the dry river bed
        A(23, -170, { g: 4, rw: 6 }), S(100, { g: 8, rw: 4.7 }), A(23, 170, { g: 4, rw: 6 }), S(100, { g: 8, rw: 4.7 }), A(23, -170, { g: 4, rw: 6 }), S(70, { g: 6, rw: 4.7 }),   // 20-22 Switchback Climb: three uphill hairpins at 8 %
        A(110, 30, { ...mid, g: 3 }), S(50, { g: -4 }), A(110, -35, { g: 2 }), S(50, { g: -5 }), A(70, 50, { g: 0 }), S(60, { g: -3 }),   // 23-25 Rimrock: kinks over three blind crests
        A(30, -30, { ...slot }), A(38, 170, { rw: 5.4, g: -1 }), A(30, -20, { rw: 4.7 }),   // 26 CATHEDRAL: 170 deg carousel inside the third slot canyon
        S(90, { ...mid, g: -5 }),
        A(42, -50), A(22, -60, { rw: 5.6 }), S(70, { rw: 4.7, g: -2 }),               // 27 Devil's Elbow: downhill left that halves its radius
        A(57, 50, { g: 0 }), A(30, 80), A(60, -50, { ...open, g: -1 }),               // 28-29 Last Light: tightening right, then out left onto the flat
        S(150),
        ...POST.redrock]); })() },
    targets: { bronze: 6000, silver: 12000, gold: 20000 },   // [hd]
  },
  // ---------------------------------------------------------------- extreme: orbital station trench
  ring: {
    id: 'ring', name: 'THE RING', sub: 'Hairpins across a station hull: steel on both sides, no runoff', difficulty: 'EXTREME', song: 'ring',
    env: { ...LEVELS.ring.env, weather: 'none', sunDir: sun(52, 34), sunColor: 0xfff4e6, sunIntensity: 5.2, ambient: 0.9, hemiSky: 0x8c9cc8, hemiGround: 0x3c4250, fogDensity: 0.00004, fogUniform: 0, rays: 0.15, bloom: [0.3, 0.5, 1.0] },
    biome: { ...LEVELS.ring.biome, ...common, city: null, warp: 0, micro: 0, floorBump: 0, terraceH: 6, wallK: 2, mtnAmp: 0, tree: { thresh: 2, slopeMax: 0, line: 0 } },
    terrain, shadowExtent: 60, hull: 1,
    road: { barrier: 'metal', railOffset: 0.55, shoulder: 'metal', surface: 'road', centre: 'dash', lineColor: 0x9fe8ff, kerbs: true, startOffset: 20, kerbColors: [0xc98a1e, 0x23262b], tex: { asphalt: 'deck', metal: 'metal_rail' } },
    track: { stats: { km: 3.80, corners: 32 }, loop: true, ds: 2, smooth: 9, overlap: 160, start: { x: 0, z: 0, y: 80, heading: 90 }, defaults: { w: 70, rw: 4.4, rim: 2, run: 120, river: 0, mamp: 0, rough: 0, terrace: 0, meander: 0 },
      // [td] EXTREME, a closed 3.8 km lap, 32 corners, 14 of them hairpins, 8.8 m between steel walls. An L-shaped loop: out along
      // the lower deck, up the Elbow to the upper deck (4 m higher), round the Bowl, back down the Arc. Tight hairpins are
      // V-shaped (150-160 deg) so their legs open to 45 m. The two straights marked fit are sized by the engine to close the lap.
      segs: course([
        S(190),                                                                       // pit straight (start/finish line 23 m in)
        A(22, -80), S(86), A(16, 160), S(86), A(16, -160), S(86), A(16, 160), S(86), A(16, -160), S(86), A(16, 160), S(86), A(22, -80),   // 1-7 THE COMB: five V hairpins, 86 m between them
        S(60),
        A(60, -90, { g: 3 }),                                                         // 8 Elbow: climbing left onto the upper deck
        S(40), S(10, { g: 0 }), A(22, 50), A(22, -100), A(22, 50), S(50),             // 9-11 Switchgear: right-left-right chicane
        A(20, -75), S(70), A(14, 150), S(70), A(20, -75),                             // 12-14 Airlock: a spike off the line with the tightest corner on any map at its tip
        S(70, { fit: true }),
        A(44, 25), A(44, 130, { bank: 0.08, rw: 5.2 }), A(44, 25, { bank: 0, rw: 4.4 }),   // 15 THE BOWL: banked 180 deg right, fast, wall on the outside
        S(50), A(22, -50), A(22, 100), A(22, -50), S(60),                             // 16-18 Relay: left-right-left chicane
        A(20, -75), S(70), A(15, 150), S(70), A(20, -75),                             // 19-21 Spire: the second spike
        S(40),
        A(148, 90, { g: -1.75 }),                                                     // 22 The Arc: flat-out 90 deg sweeper back down to the lower deck
        S(210, { g: 0 }),                                                             // back straight: the fastest point of the lap, into the hardest braking
        A(30, -100), A(30, 200), A(30, -200), A(30, 200), A(30, -200), A(30, 200), A(30, -100),   // 23-29 THE COIL: five linked 200 deg carousels, no straight between them
        S(60), A(30, 55), S(14), A(30, -55), S(40),                                   // 30-31 Downshaft: offset esses
        A(28, -30), A(34, 30), A(34, 180, { bank: 0.06, rw: 5 }), A(34, 30, { bank: 0, rw: 4.4 }), A(28, -30),   // 32 REACTOR: banked 240 deg keyhole round the core
        S(200, { fit: true }),                                                        // pit straight, first part
      ]) },
    targets: { bronze: 7500, silver: 15000, gold: 25000 },   // [hd] per lap
  },
};
// ---------------------------------------------------------------- [td] closed circuit: a purpose-built drift / race track
// It borrows the valley's sky and ground until it has its own set (looks.js, ground.js LAYERS, dress.js and backdrop.js key on the id).
MAPS.circuit = {
  id: 'circuit', name: 'SKYREACH CIRCUIT', sub: 'Purpose-built drift circuit: curbs, grass, tire walls and no finish line', difficulty: 'MEDIUM', song: 'hub', loop: true, like: 'valley', audioLike: 'valley',
  env: { ...MAPS.valley.env }, biome: { ...MAPS.valley.biome, warp: 0, floorBump: 0.5 },
  terrain, shadowExtent: 75,
  road: { barrier: 'tires', railOffset: 6, shoulder: 'grass', centre: 'none', kerbs: true, startOffset: 60, tex: { asphalt: 'asphalt', concrete: 'concrete' } },
  track: { stats: { km: 2.51, corners: 12 }, loop: true, ds: 2, smooth: 14, overlap: 160, start: { x: 0, z: 0, y: 60, heading: 90 }, defaults: { w: 26, rw: 6, rim: 8, run: 160, river: 0, mamp: 0.5, rough: 0, meander: 0, terrace: 0 },
    // A closed 2.5 km lap, clockwise, 12 corners, 12-15 m of road, kerbs on every apex and exit, 6 m of grass, then tires.
    // Flat valley floor with a few metres of fall into the infield. The two straights marked fit are sized by the engine.
    segs: course([
      S(180, { rw: 7.5, g: 0 }),                                                      // pit straight (start/finish line 63 m in)
      A(100, 90, { rw: 6.5, g: -2 }), S(120, { rw: 6 }), A(40, 90, { g: 0 }),         // 1-2 Grandstand: fast downhill right you enter sideways, then a slow right
      S(50), A(80, -35), A(80, 35), S(40),                                            // 3-4 the Kink: left-right at speed
      A(30, -150, { g: 1.5 }), S(90), A(28, 150, { g: 0 }),                           // 5-6 Infield: two hairpins facing each other
      S(240, { g: -1 }), A(25, -40, { g: 0 }), A(25, 80), A(25, -40), S(260),         // 7 back straight with the Bus Stop chicane in the middle
      A(75, 180, { bank: 0.07, rw: 7, g: 1.2 }),                                      // 8 THE CAROUSEL: banked 180 deg right, 14 m wide, one long slide
      S(60, { bank: 0, rw: 6, g: 0 }), A(35, -60), A(35, 120), A(35, -60), S(30),     // 9-10 Stadium: left-right-left under the banks
      A(40, -90), S(200, { fit: true, g: 1.5 }), A(50, 90, { rw: 7.5, g: 0 }),        // 11-12 left, the climb up the hill straight, then the last right
      S(240, { fit: true }),                                                          // pit straight, first part
    ]) },
  targets: { bronze: 2000, silver: 4500, gold: 9000 },   // [hd] per lap
};
export const MAP_ORDER = ['lot', 'valley', 'heights', 'redrock', 'ring', 'circuit'];
