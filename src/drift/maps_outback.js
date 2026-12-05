// [outback] MOUNT KOORA CIRCUIT: an Australian mountain circuit (inspired by, not a copy of, a famous one in New South Wales).
// A real race track like Skyreach and Lone Star (closed lap, curbs, run-off, tire walls, catch fences, pits, grandstands), set
// on the side of a sandstone range above the outback plain: red earth, dry golden grass, gum trees, a late-afternoon sun.
// The driving reason is the hill: a flat pit straight on the plain, a long climb up the mountain, a narrow, walled section
// across the top (the barriers stand ~1.5 m off the tarmac there: road.railOffAt), blind downhill esses off the summit and
// a long fast descent back to the plain. Anticlockwise, ~5.8 km, ~140 m from the pit straight to the top.
// The terrain is a mountainside (biome.side, terrain.js TG_SIDE): the ground rises toward the summit beyond the top section
// and falls to the plain beyond the pit straight. The track's `fly` channel is the flat bench beside the road in metres
// (side.benchFly): wide on the pit straight (paddock, grandstand), a few metres on the top (cut banks right behind the walls).
// Scenery: dress_outback.js (and the shared circuit furniture in dress_circuit.js). Look: looks.js, ground.js.

// course notation, as in maps.js: S(length, opts) straight, A(radius, degrees, opts) arc (+ = right), g = grade in percent
const S = (len, o) => [len, 0, o];
const A = (R, deg, o) => [Math.max(8, Math.round(R * Math.abs(deg) * Math.PI / 180)), deg, o];
const course = (list) => { let g = 0; return list.map(([len, turn, o = {}]) => { const { g: gg, ...rest } = o; if (gg !== undefined) g = gg; return { len, turn, dy: len * g / 100, ...rest }; }); };

// the walled section across the top: barrier offset (m beyond the paved edge) inside it, the normal run-off elsewhere,
// eased over RAMP metres at both ends (the track tag 'top' marks it)
export const OUTBACK_RUNOFF = 6, OUTBACK_WALL = 1.5;
const RAMP = 36;
export const outbackTop = (s, tr) => {
  let k = 0; const w = tr.wrap ? tr.wrap(s) : s, L = tr.lapLength || 0;
  for (const g of tr.tags || []) {
    if (g.tag !== 'top') continue;
    for (const d of L ? [0, -L, L] : [0]) {
      const x = w + d, f = Math.min(1, Math.max(0, Math.min(x - g.s0 + RAMP, g.s1 + RAMP - x) / RAMP));
      if (f > k) k = f;
    }
  }
  return k * k * (3 - 2 * k);
};
const railOffAt = (s, tr) => OUTBACK_RUNOFF + (OUTBACK_WALL - OUTBACK_RUNOFF) * outbackTop(s, tr);

const TOP = { tag: 'top', rw: 4.6, fly: 3.2 };          // narrow-ish tarmac (x1.35 in maps.js = 12.4 m), a short bench, then the cut bank
// `rough` (side.benchFly maps): the height of a sandstone escarpment up the bank on the right (terrain.js TG_BENCHFLY)
const OPEN = { rw: 6.2, fly: 14 };

export function makeOutback(MAPS) {
  return {
    id: 'outback', name: 'MOUNT KOORA CIRCUIT', sub: 'Australian mountain circuit', difficulty: 'CIRCUIT', song: 'hub', loop: true, like: 'circuit', audioLike: 'circuit', backdrop: 'outback',   // [art] the user's strip (backdrop.js)
    env: { ...MAPS.valley.env },
    biome: { ...MAPS.valley.biome, warp: 0, floorBump: 0, wallRough: 2, mtnAmp: 0, rimFar: 0, terraceH: 0,
      // [outback] the mountainside: up the slope is -z (the top section lies on that side of the pit straight; the loop's infield); the summit ridge saturates
      // ~95 m above the top, the face below the top falls away (fall), the plain below the pit straight is a soft floor 6 m under it (floor), flat to the horizon (edgeY)
      side: { up: [0, -1], rise: 0.5, fall: 0.45, crest: 150, floor: 34, cut: 0.62, fill: 0.55, shoulder: 9, detail: 9, spur: 0, edge: 320, edgeY: 34, benchFly: true, blur: 40,
        flanks: { rate: 0.42, reach: 130 },   // [outback] a massif: drops beside the climb and the descent
        peaks: [[110, -2010, 135, 230], [440, -1890, 70, 150], [-330, -2010, 55, 170]] } },   // the summit right above the top section, two shoulders
    terrain: { cell: 1, margin: 600, fieldR: 620, smoothFar: 1, edgeSink: 0.6 },   // [bgv2] edgeSink: the plain past the bake is the far ranges' (far_scenery rect)
    shadowExtent: 75, riverSide: -1,
    road: { barrier: 'circuit', railOffset: OUTBACK_RUNOFF, railOffAt, shoulder: 'grass', centre: 'none', kerbs: true, startOffset: 60, kerbWidth: [1.6, 2.1], gridSlots: 20, cornerMaxR: 200, detail: 1,   // [outback] anti-tiled tarmac with racing-line rubber, patches, cracks (road.js)
      tex: { asphalt: 'asphalt', concrete: 'concrete' } },
    track: { stats: { km: 5.65, corners: 16 }, loop: true, ds: 2, smooth: 14, overlap: 160, start: { x: 0, z: 0, y: 40, heading: 90 },
      defaults: { w: 46, rw: 6.2, rim: 14, run: 110, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0, fly: 14 },
      segs: course([
        S(330, { g: -0.6, fly: 62 }),                                             // pit straight (start / finish line 63 m in): the paddock bench
        A(34, -92, { g: 0, fly: 30 }),                                            // 1 THE GATE: a heavy stop, left onto the mountain
        S(460, { g: 4, fly: 14 }), A(900, 8, { g: 5.5 }), S(640, { g: 6.5 }),       // the climb: a kinked kilometre up the slope, flat out
        A(42, 94, { g: 6 }),                                                      // 2 GRIFFON BEND: uphill right, the crest beyond it blind
        S(160, { g: 11 }),                                                        // the ramp: 11 %
        A(21, -146, { ...TOP, g: 9 }),                                            // 3 THE NOTCH: a steep, tight left hairpin cut into the hill, walls on both sides
        S(170, { tag: 'top', g: 11 }),                                                        // up through the cutting, 12 %
        A(55, 52, { tag: 'top', g: 8, rough: 14 }), S(80, { tag: 'top', g: 6 }),                                     // 4 REDGUM: off-camber right over a rise
        A(44, -72, { tag: 'top', g: 3 }),                                                     // 5 SANDSTONE: a left between the walls
        S(420, { tag: 'top', g: 2 }),                                                         // along the top
        A(95, -40, { tag: 'top', g: 1.5 }), S(220, { tag: 'top', g: 0.6 }),                                 // 6 GHOST GUM: fast left over the summit
        A(65, 30, { tag: 'top', g: 0, rough: 0 }),                                                      // 7 SKYLINE: the crest, nothing but sky beyond the wall
        A(46, -62, { tag: 'top', g: -9 }), A(40, 76, { tag: 'top', g: -12 }), A(38, -66, { tag: 'top', g: -11 }),     // 8-10 THE FALLS: blind esses down the face
        A(31, 70, { tag: 'top', g: -13 }),                                                    // 11 THE DROP: right at the steepest point
        S(90, { tag: 'top', g: -8 }), A(22, -122, { ...TOP, rw: 4.9, g: -3 }),                 // 12 KOORA ELBOW: tight left at the foot of the walls
        S(560, { ...OPEN, g: -9 }), A(1300, -6, { g: -6.5 }), S(480, { g: -5, fit: true }),   // the long descent: flat out, a hump and a kink halfway
        A(140, 30, { g: -1 }), A(70, -52, { g: 0 }), A(95, 26),                    // 13-15 THE CHASE: a flat-out right, a braking left, a right
        S(300), A(29, -97, { fly: 30 }),                                           // 16 PLAINS CORNER: the last stop, left onto the pit straight
        S(230, { fit: true, fly: 62 }),                                            // pit straight, first part
      ]) },
    // [outback] per lap. `node dev/driftrig.mjs targets --map=circuit,outback --car=ae86,s14,m4,r35` suggests 3500 / 5500 / 9000 here and
    // 4500 / 7000 / 11000 for Skyreach, whose hand-set targets are 2500 / 5000 / 10500: the same ratios give these (fewer, faster corners
    // and long straights score less per metre than Skyreach)
    targets: { bronze: 2000, silver: 4000, gold: 8500 },
    // [outback] reference lap times (s) for the lap-paid circuits, for a mid-power car (~400 hp): gold = driven well, silver = quick,
    // bronze = steady. dev/td_drive.mjs's tidy centre-line driver (no drifting, capped at 198 km/h) laps in 152 s (M4, R35) and 178 s (AE86).
    lapRef: { gold: 140, silver: 155, bronze: 175 },
  };
}
