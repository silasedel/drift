// [outback] MOUNT KOORA CIRCUIT: an Australian mountain circuit (inspired by, not a copy of, a famous one in New South Wales).
// A real race track like Skyreach and Lone Star (closed lap, curbs, run-off, tire walls, catch fences, pits, grandstands), set
// on the side of a sandstone range above the outback plain: red earth, dry golden grass, gum trees, a late-afternoon sun.
// The driving reason is the hill: a flat pit straight on the plain, a long climb up the mountain, a narrow, walled section
// across the top (the barriers stand ~1.5 m off the tarmac there: road.railOffAt), blind downhill esses off the summit and
// a long fast descent back to the plain. [koora2] v2 (Dec 5): an F1-style lap of 31 corners, 5.5 km (v3: no straight over ~240 m but the pit straight), ~140 m from the pit straight to
// the top: the pit straight, an uphill hairpin, esses, a fast left-right, a double apex, a long sweep, the Notch, the walled top
// (crest, dip, off-camber right, the Falls esses), the Elbow, Conrod's flick, the Funnel, the Chase chicane and the long last corner.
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
        peaks: [[540, -1800, 135, 230], [1060, -1560, 70, 150], [60, -1790, 55, 170]] } },   // [koora2] the summit right above the v2 top section, two shoulders
    terrain: { cell: 1, margin: 600, fieldR: 620, smoothFar: 1, edgeSink: 0.6 },   // [bgv2] edgeSink: the plain past the bake is the far ranges' (far_scenery rect)
    shadowExtent: 75, riverSide: -1,
    road: { barrier: 'circuit', railOffset: OUTBACK_RUNOFF, railOffAt, shoulder: 'grass', centre: 'none', kerbs: true, startOffset: 60, kerbWidth: [1.6, 2.1], gridSlots: 20, cornerMaxR: 200, detail: 1,   // [outback] anti-tiled tarmac with racing-line rubber, patches, cracks (road.js)
      tex: { asphalt: 'asphalt', concrete: 'concrete' } },
    track: { stats: { km: 5.5, corners: 31 }, loop: true, ds: 2, smooth: 14, overlap: 160, start: { x: 0, z: 0, y: 40, heading: 90 },
      defaults: { w: 46, rw: 6.2, rim: 14, run: 110, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0, fly: 14 },
      segs: course([
        // [koora2] the v2 layout (the user: "almost an F1 track design ... way too many straightaways ... more turns"): one long
        // straight (the pit straight) into a heavy-braking uphill hairpin, a flowing esses complex, a fast left-right and a double
        // apex up the mountain, a tight walled top with a crest, a dip and an off-camber downhill right, blind esses down the face,
        // a plunging descent broken by a fast kink and a left-right, a tight chicane, and a long sweeping last corner
        S(600, { g: -0.4, fly: 62, fit: true }),                                  // pit straight (start / finish line 63 m in): the paddock bench
        A(28, -135, { g: 6, fly: 30, rw: 7 }),                                    // 1 THE GATE: heavy braking at the end of the longest straight, an uphill left hairpin (wide: two lines)
        S(80, { ...OPEN, g: 6 }), A(90, 38, { g: 6 }), S(50, { g: 6.5 }),         // 2 PADDOCK: a medium right sweeper out of the hairpin   [koora2] v3: corners, not straights, up the climb
        A(200, -18, { g: 6.5 }),                                                  // 3 a fast left kink
        A(62, 50, { g: 7 }), A(55, -55, { g: 7 }), A(55, 60, { g: 7.5 }), A(66, -45, { g: 8 }),   // 4-7 THE ESSES: right-left-right-left, flowing uphill
        S(80, { g: 8.5 }), A(85, 32, { g: 8.5 }), S(50, { g: 8.5 }), A(85, -32, { g: 8.5 }), S(70, { g: 8.5 }),   // 8-9 BRUMBY: a fast right-left flick
        A(110, -32, { g: 8 }), S(150, { g: 9 }), A(130, 32, { g: 9 }),          // 10-11 COOLAMON: a fast left-right over the shoulder
        S(80, { g: 8 }),
        A(55, 36, { g: 7 }), S(45, { g: 7 }), A(48, 34, { g: 7 }),               // 12 GRIFFON: a double-apex right
        S(160, { g: 9 }),
        A(160, 30, { g: 9 }), S(190, { g: 10 }),                                 // 13 a long uphill sweep, flat out
        A(24, -160, { ...TOP, rw: 5, g: 6 }),                                     // 14 THE NOTCH: the tight left hairpin cut into the hill, walls on both sides
        S(130, { tag: 'top', g: 9 }),                                             // up through the cutting
        A(48, 55, { tag: 'top', g: 7 }),                                          // 15 SKYLINE: right over the crest, nothing but sky beyond the wall
        S(110, { tag: 'top', g: -6 }), S(90, { tag: 'top', g: 8 }),              // THE DIP: down, compression, straight back up (an Eau Rouge in miniature)
        A(45, -60, { tag: 'top', g: 3 }), S(140, { tag: 'top', g: 1.5 }),       // 16 SANDSTONE: left at the brow
        A(120, -30, { tag: 'top', g: 0 }), S(80, { tag: 'top', g: -2 }),         // 17 GHOST GUM: fast left along the summit
        A(40, 70, { tag: 'top', g: -9, bank: -0.06 }),                            // 18 REDGUM: right, downhill and off-camber (the road falls away to the outside)
        A(42, -66, { tag: 'top', g: -11, bank: 0 }), A(38, 70, { tag: 'top', g: -12 }), A(42, -60, { tag: 'top', g: -11 }),   // 19-21 THE FALLS: blind esses down the face
        S(110, { tag: 'top', g: -9 }), A(26, -70, { ...TOP, rw: 5, g: -5 }),     // 22 KOORA ELBOW: tight left at the foot of the walls
        // [koora2] v3: the descent as corners (the coordinator: no straight over ~300 m but the pit straight)
        S(220, { ...OPEN, g: -12 }), A(120, -28, { g: -12 }),                    // 23 CONROD: a fast downhill left kink
        S(240, { g: -11 }), A(55, 62, { g: -10 }),                               // 24 FORREST'S: hard braking downhill into a medium right
        S(160, { g: -9 }), A(80, -60, { g: -8 }), A(110, 26, { g: -7 }),        // 25-26 THE FUNNEL: a flowing left-right
        S(60, { g: -6 }), A(110, -30, { g: -6 }), S(80, { g: -5 }), A(110, 30, { g: -5 }),   // 27-28 a fast left-right flick
        S(150, { g: -5, fit: true }),
        A(17, 72, { g: -3 }), A(17, -72, { g: -2.5 }),                           // 29-30 THE CHASE: a tight right-left chicane at the bottom, the hardest stop after the pit straight
        S(200, { g: -2 }), A(70, -35, { g: -1 }), S(120, { g: -0.5 }),           // 31 a quick left
        A(150, -69, { g: 0, fly: 30 }),                                           // 32 PLAINS: the long sweeping last corner onto the pit straight
        S(100, { g: -0.4, fly: 62 }),                                             // pit straight, first part
      ]) },
    // [koora2] per lap, v3 layout (5.5 km, 31 corners). `node dev/driftrig.mjs targets --map=circuit,outback --car=ae86,s14,m4,r35`
    // suggests 7500 / 12000 / 19000 here and 4000 / 6500 / 10500 for Skyreach, whose hand-set targets are 2500 / 5000 / 10500: the
    // same ratios give about these (many more corners to slide than the old layout's 2000 / 4000 / 8500)
    targets: { bronze: 4700, silver: 9200, gold: 18000 },
    // [koora2] reference lap times (s), mid-power car (~400 hp): gold = driven well, silver = quick, bronze = steady. dev/td_drive.mjs's
    // tidy centre-line driver (no drifting, capped at 198 km/h) does two laps from a standing start in 348.7 s (M4), 347.8 s (R35),
    // 386.5 s (AE86): ~174 s a lap (it did 152 s on the old layout, whose targets were 140 / 155 / 175; the same margins give these)
    lapRef: { gold: 161, silver: 177, bronze: 200 },
  };
}
