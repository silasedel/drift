// [ring2] THE RING's course ([ringv3] trimmed for R 1000: straights shortened, every corner and feature kept; the hairpins re-spaced onto spokes one sixth of the ring apart) on the unrolled floor (x along the circumference, +z toward the open rim; + turns are right,
// toward the rim). S(length) is a straight, A(radius, degrees) an arc. The lap turns through 0 deg in total and closes one
// circumference further along x; the two straights marked fit are sized by the engine (src/run/track.js, def.period).
// Check with: node dev/ring_layout.mjs -v  and  node dev/trackcheck.js ring -v --png
const S = (len, o) => [len, 0, o];
const A = (R, deg, o) => [Math.max(8, Math.round(R * Math.abs(deg) * Math.PI / 180)), deg, o];
const course = (list) => { let g = 0; return list.map(([len, turn, o = {}]) => { const { g: gg, ...rest } = o; if (gg !== undefined) g = gg; return { len, turn, dy: len * g / 100, ...rest }; }); };

export const RING_SEGS = course([
  S(140, { tag: 'pit' }),                                                         // pit straight (start / finish)
  A(320, 16), A(320, -16), S(100),                                                // 1 Undock: flat-out kink off the grid
  A(90, 55, { tag: 'dock' }), S(110), A(90, -55),                                 // 2-3 Cradle: right, left out to the docking bays
  S(80),
  A(46, -80), S(36), A(50, 80),                                                   // 4-5 Crane Row: left, right under the gantry cranes
  S(60), A(70, 60), S(70), A(80, -60),                                            // 6-7 Berth Seven: right round the ship's nose, left along its flank
  S(100),
  A(42, -70), A(60, 120), S(30), A(110, -50),                                     // 8-10 The Gantry: tight left, long right up onto the rim road
  S(100, { tag: 'glass' }), A(300, -22), A(300, 22), S(100), A(260, 24), A(260, -24), S(90), A(320, -18), A(320, 18), S(70),   // 11-14 THE GLASS MILE: flat out along the open rim
  A(26, -178, { rw: 5.4, tag: "spoke1" }), S(300, { rw: 5 }), A(26, 178, { rw: 5.4 }), S(80, { rw: 5 }),   // 15-16 SPOKE ONE: switchback hairpins round the first spoke's feet
  A(120, -45), S(100), A(120, 45), S(80),                                         // 17 Frame Drop: fast left-right down the floor
  S(150, { tag: 'bulkA' }),                                                       // BULKHEAD A: the tunnel through the frame
  A(60, -50, { tag: 'habitat' }), A(55, 100), A(60, -50),                         // 18-20 Main Street: S-bend between the towers
  S(120), A(34, -88), S(70), A(34, 88),                                           // 21-22 The Square: two square corners round the plaza
  S(100), A(80, 55), S(60), A(75, -55),                                            // 23-24 Arcade
  S(70), A(38, 90), S(30), A(40, -90),                                            // 25-26 Tower Row: across the block and on
  S(40),
  A(200, -5, { tag: 'deck' }), S(160, { g: 5 }), A(160, 35, { g: 0 }),            // 27 the ramp onto the mezzanine
  S(90), A(110, -65), S(40), A(110, 35), S(52), S(40, { g: -2.5 }),                 // 28-29 SKYWAY: the fast sweepers on the deck
  S(140, { g: -5 }), S(110, { g: 0 }),                                          // down off the deck
  S(40), A(42, -115, { tag: 'spoke2' }), A(34, 230, { rw: 5.6 }), A(42, -115, { rw: 5 }),   // 30-32 THE OMEGA: in left, 230 deg right round the second spoke's foot, out left
  S(60), A(90, -30), A(90, 30), S(30),
  S(150, { tag: 'bulkB' }),                                                       // BULKHEAD B
  A(65, -50, { tag: 'reactor' }), A(45, 100), A(60, -50),                         // 33-35 Coolant: left, long right, left between the tanks
  S(120), A(120, -30), A(120, 30), S(130),                                        // 36 Radiator Run
  A(30, -70), S(20), A(30, 70),                                                   // 37-38 The Valve: chicane off the fast run
  S(204), A(28, -178, { rw: 5.4 }), S(170, { rw: 5 }), A(28, 178, { rw: 5.4 }), S(160, { rw: 5 }),   // 39-40 TURBINE HALL: switchback round the turbine housings
  A(140, 40), S(100, { fit: true }), A(140, -40),                                             // 41 Homecoming
  S(140, { tag: 'pit2', fit: true }),
]);
