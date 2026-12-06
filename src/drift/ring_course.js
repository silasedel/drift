// [ring2] THE RING's course on the unrolled floor (x along the circumference, +z toward the open rim; + turns are right,
// toward the rim). S(length) is a straight, A(radius, degrees) an arc. The lap turns through 0 deg in total and closes one
// circumference further along x; the two straights marked fit are sized by the engine (src/run/track.js, def.period).
// Check with: node dev/ring_layout.mjs -v  and  node dev/trackcheck.js ring -v --png
// [ring2] (void round) the user: "make the ring size simply shorter, but then add a ton more switchbacks and sharp turns like
// hairpins, because it's supposed to be hard ... way less straightaways ... make some parts skinnier ... cool parts where there's
// no rails ... a space to the void ... a hole in it, a gap to the void ... things that go higher up or turn out into the void."
// A technical lap: switchbacks across the floor (ZIG: out, hairpin, back), square-cornered stairs, esses, a climb to a
// high deck with a hairpin up there, the omega round the spoke, and THE BREACH: a rail-less catwalk across a hole in the
// hull (space below), a hairpin turning out over it and a bite out of the deck to keep off. Hairpins with long legs keep
// R >= 23 m (their legs 46 m apart or more: trackcheck); the tight ones (R 15-18) have short legs. Narrow parts rw 2.7-2.9,
// which maps.js widens x 1.35 (x 1.25 more in tight corners): 7.3-7.8 m of road (the rest is 13.5 m).
const S = (len, o) => [len, 0, o];
const A = (R, deg, o) => [Math.max(8, Math.round(R * Math.abs(deg) * Math.PI / 180)), deg, o];
// a switchback across the floor: a quarter turn out (sg +1 toward the rim, -1 toward the wall), L metres, a hairpin back,
// L metres, a quarter turn onto the ring again
const ZIG = (sg, L, r, o = {}, rw) => [A(r, 90 * sg, o), S(L, rw ? { rw } : undefined), A(r, -180 * sg), S(L), A(r, 90 * sg)];
const course = (list) => { let g = 0; return list.flatMap((x) => (Array.isArray(x[0]) ? x : [x])).map(([len, turn, o = {}]) => { const { g: gg, ...rest } = o; if (gg !== undefined) g = gg; return { len, turn, dy: len * g / 100, ...rest }; }); };

export const RING_SEGS = course([
  S(100, { tag: 'pit', rw: 5 }),                                                  // pit straight (start / finish)
  A(45, 40), A(45, -80), A(45, 40),                                               // 1-3 Undock: esses off the grid
  S(30), A(40, 35), A(40, -70), A(40, 70), A(40, -35),                             // 4-7 the Gantry esses
  S(15),
  ZIG(1, 70, 24, { tag: 'dock' }),                                                // 4-6 Cradle: out to the rim, hairpin, back
  S(25),
  A(30, -60), S(15), A(20, 110), S(20), A(40, -50),                               // 7-9 Berth: left, tightening right, left
  S(30), A(80, 40), A(32, -100), A(80, 60),                                      // tightening left after the berth
  S(30),
  A(26, 70), A(26, -70),                                                          // 10-11 the Valve chicane
  S(40, { tag: 'glass', rw: 2.8 }), A(60, -30), A(28, 75), A(60, -45), A(70, 30), A(70, -60), A(70, 30),   // 12-17 Glass esses, narrow along the window
  S(30, { rw: 5 }),
  ZIG(-1, 90, 25, { tag: 'spoke1' }),                                             // 15-17 SPOKE ONE switchback toward the wall
  S(30),
  S(80, { tag: 'bulkA' }),                                                        // BULKHEAD A
  A(20, -90, { tag: 'habitat', rw: 2.9 }), S(35), A(20, 90), S(30), A(20, 90), S(35), A(20, -90),   // 18-21 the Stairs: four square corners between the towers, narrow
  S(25, { rw: 5 }),
  ZIG(1, 60, 23),                                                                 // the Arcade switchback
  A(18, 100), S(15), A(18, -100),                                                 // 22-23 Tower Row flick
  A(25, -90, { tag: 'deck' }), S(20), S(110, { g: 8 }), S(20, { g: 0 }),          // the climb onto the high deck (+8.8 m), toward the wall
  A(25, 180, { rw: 5.2, tag: 'sky' }),                                            // 24 SKY HAIRPIN on the high deck (its outside open to the drop)
  S(20, { rw: 5 }), S(110, { g: -8 }), S(20, { g: 0 }),                           // down again
  A(25, -90),                                                                     // 25 onto the ring again
  A(50, 35), A(50, -70), A(50, 35),                                               // Skyway esses
  S(30),
  A(42, -115, { tag: 'spoke2' }), A(34, 230, { rw: 5.4 }), A(42, -115, { rw: 5 }),   // 26-28 THE OMEGA round the second spoke
  S(30),
  S(80, { tag: 'bulkB' }),                                                        // BULKHEAD B
  A(30, -70, { tag: 'reactor' }), S(10), A(30, 70),                               // 29-30 Coolant chicane
  A(60, 40), A(60, -80), A(60, 40),                                               // Radiator esses
  ZIG(-1, 60, 23),                                                  // the Pump-house switchback
  S(25),
  ZIG(1, 70, 24),                                                                 // 31-33 Turbine switchback
  S(30, { tag: 'void', rw: 2.8 }), A(26, -60), S(40, { rw: 2.7 }), A(24, 170, { rw: 3 }), S(50, { rw: 2.7 }), A(24, -110, { rw: 3 }),   // 34-36 THE BREACH: catwalk over the hole in the hull
  S(30, { tag: 'voidEnd', rw: 5 }),
  A(50, -45), A(50, 90), A(50, -45),                                              // Homecoming esses
  A(60, -35), S(100, { fit: true }), A(60, 35),                                   // Homecoming
  S(100, { tag: 'pit2', fit: true }),
]);
