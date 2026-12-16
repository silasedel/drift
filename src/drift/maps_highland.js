// [highland] HIGHLAND PASS: a MEDIUM open road over a Scottish mountain pass, after the Bealach na Ba (Applecross) and the
// Glen Coe roads. The map's definition lives here; maps.js registers it (MAPS.highland = highlandMap(kit)) so it is widened
// (ROAD_WIDEN) and ordered with the others. Its scenery is dress_highland.js.
//
// The land is one mountainside (biome.side, as Sakura Pass): the moor and the summit cairn up top, a headwall falling to a
// sea loch. The road descends 128 m to the shore (4.4 km). Driving reasons (each changes how the car must be driven):
//   THE BEALACH      the summit grid on the saddle, mist on the tops
//   CAIRN CREST      a blind crest over the moor that unloads the car right before a fast right (the light car runs wide)
//   ALLT BRIDGE      an old stone humpback bridge crossed at an angle in a bend: it unloads the car mid-drift
//   THE BRINK        a second blind crest over the lip of the headwall, straight into the first hairpin
//   THE LADDER       four hairpins stacked down the headwall, each leg in view above / below the next; drifted one into the
//                    next they pay a rising chain (LADDER x2..x4); lose the drift on a leg and the chain runs out
//   CORRIE ESSES     a right-left flick under the face
//   DROVERS BRIDGE   the second humpback, steeper, again in a bend (DROVERS BRIDGE / ALLT BRIDGE: drifted over the crown)
//   KIRK CREST       a last blind crest into a long right
//   LOCH SHORE       a 1.4 km run of fast sweepers along the loch, the water just past a low wall
//   CASTLE POINT     a long left round the ruined castle on its islet, the run to the line
import { BRIDGES as HB, HIGHLAND_NATURE, TREE_ABOVE } from './highland_kit.js';

// a raised crown (m) across a tagged range: sin^2 over its length, added to the road's height after the track is laid. The
// track's own grade smoothing (a 24 m window) would flatten a crest or a hump bridge into a gentle roll; this is the real shape.
const crown = (u) => { const k = Math.sin(Math.PI * Math.min(1, Math.max(0, u))); return k * k; };
export function sculptHighland(tr) {
  const ds = tr.ds; tr.humps = [];
  for (const g of tr.tags || []) {
    const H = g.tag === 'hump' ? g.seg.hump : g.tag === 'crest' ? g.seg.crest : 0; if (!H) continue;
    const i0 = Math.max(0, Math.floor(g.s0 / ds)), i1 = Math.min(tr.n - 1, Math.ceil(g.s1 / ds));
    for (let i = i0; i <= i1; i++) tr.py[i] += H * crown((i * ds - g.s0) / (g.s1 - g.s0));
    tr.humps.push({ tag: g.tag, s0: g.s0, s1: g.s1, h: H, name: g.seg.name || g.tag });
  }
  let lo = 1e9; for (let i = 0; i < tr.n; i++) lo = Math.min(lo, tr.py[i]); if (tr.bounds) { tr.bounds.minY = lo; let hi = -1e9; for (let i = 0; i < tr.n; i++) hi = Math.max(hi, tr.py[i]); tr.bounds.maxY = hi; }
  // the loch: its level a few metres under the lowest stretch of the shore road
  let shore = 1e9; for (const g of tr.tags || []) if (g.tag === 'loch') for (let i = Math.floor(g.s0 / ds); i <= Math.min(tr.n - 1, Math.ceil(g.s1 / ds)); i++) shore = Math.min(shore, tr.py[i]);
  tr.lochY = shore < 1e8 ? shore - LOCH_FREEBOARD : lo - 6;
  HIGHLAND_NATURE.treeTop = tr.lochY + TREE_ABOVE;   // the trees stay down in the glen
  return tr.humps;
}
export const LOCH_FREEBOARD = 2.6;   // metres from the lowest shore road down to the water

export function highlandMap({ S, A, course, ends, terrain, common, sun, LEVELS, MAPS }) {
  const PRE = [S(50, { g: -1 }), A(140, 25), S(36)];
  const POST = [S(130, { g: 0 }), A(140, -30), S(70)];
  const hump = (o) => ({ tag: 'hump', gap: 1, dropL: HB.gully, dropR: HB.gully, cliffW: 8, ...o });
  const off = { gap: 0, dropL: 0, dropR: 0, cliffW: 18 };
  const M = {
    id: 'highland', name: 'HIGHLAND PASS', sub: 'Scottish mountain pass', difficulty: 'MEDIUM', song: null, like: 'sakura', audioLike: 'heights', backdrop: 'highland',   // [art] the user's strip (backdrop.js)
    respawnOff: { far: 18, time: 1.4 },   // off the road into the loch or far over the moor: fade and back on the course
    env: { ...MAPS.valley.env, skyPhoto: 'highland' },
    biome: { ...MAPS.valley.biome, ...common, micro: 1.4, floorBump: 1.6, warp: 0.08,   // [highland2] hummocky micro-relief wallRough: 6, terraceH: 0, mtnAmp: 0, rimFar: 150, riverDepth: 0,
      // the mountainside (terrain.js TG_SIDE): the slope rises north (up) to a broad ridge 260 m over the road, falls south;
      // the loch's basin is cut along the shore road (lochBasin, through side.basin), peaty lochans lie in the hollows of the glen
      side: { up: [0, -1], rise: 0.9, fall: 0.6, crest: 430, floor: 0, cut: 0.75, fill: 0.7, shoulder: 2.4, detail: 34, spur: 16, edge: 0, basin: lochBasin, gorge: [12, 26] },   // [highland2] gorge: the bridges' burn gullies reach 12-26 m out (a 90 m pit read as a crater)
      water: { shallow: 0x2c3328, deep: 0x070b0c, foam: 0xb9bbb4, flow: 0.25, bed: 0x1d1a14, reflSat: 0.8, reflTint: [0.8, 0.88, 0.98] },   // [artd] the overcast in the loch pulled to steel grey (it read lavender)
      sea: { level: 0, reach: 9000, glitter: { amp: 0.26, spark: 0.18, rough: 0.52 } } },   // [artd] calmer, softer chop (it read as crumpled foil)   // level: set from the shore road (sculptHighland)
    terrain: { ...terrain, margin: 560, extendEnds: false, edgeSink: 0.6 },   // [bgv2] the ground past the bake falls away under the far shores / the loch shadowExtent: 70,   // [highland2] no straight run-out bench past the ends (it striped the far flats)
    road: { deckMargins: [[814, 820, -1], [2316, 2330, -1], [814, 820, 1], [862, 872, 1], [2316, 2330, 1]],   // [float] dev/margin_scan.js
      pudDepth: 0.175, /* [pud4] half as deep again */ closureProps: false, barrier: 'guardrail', railOffset: 1.1, shoulder: 'grass', centre: 'dash', lineColor: 0xe9e9e4, kerbs: false, cornerMaxR: 160,
      ...ends(PRE, POST), tex: { asphalt: 'asphalt_worn', rail: 'metal_rail', concrete: 'concrete' }, detail: 2, dust: [0.3, 0.29, 0.27],   // [env2] anti-tiled asphalt + macro wear (cracks, wheel paths, resurfaced runs, edge dust in the local soil's colour, no altitude ash): the plain tile read as smooth CG plastic / its cracks repeated in rows
      railMode: highlandRail, railPaint: 0xd9dcde, fallOff: true, railTidy: { minRun: 30, fillGap: 24, end: 6 } },
    track: { stats: { km: 4.4, corners: 24 }, ds: 2, smooth: 12, lead: 40, tail: 60, start: { x: 0, z: 0, y: 300, heading: 65 },
      defaults: { w: 10, rw: 4.4, rim: 60, run: 140, river: 0, mamp: 0.6, rough: 0.6, terrace: 0, cliffW: 18 },
      // MEDIUM, 4.4 km, 24 corners, 128 m of descent at up to 10 %. Three blind crests and two humpback bridges in bends; the
      // headwall ladder (R24 hairpins, 110 m legs at 10 %, the legs 48 m apart); the loch shore's 140-240 m sweepers.
      segs: course([...PRE,
        S(60, { g: -1.5, rw: 5.2, tag: 'summit' }), S(80, { rw: 4.4 }),                         // the bealach: summit lay-by and grid
        A(110, -40, { g: -3 }),                                                                 // 1 Bealach Bend: a fast left off the saddle
        S(70, { g: 4.5 }), S(60, { g: -5, tag: 'crest', crest: 0.7, name: 'CAIRN CREST' }),        // CAIRN CREST: a rise over the moor, blind
        A(60, 75, { g: -5 }), S(50, { g: -3 }),                                                 // 2 Cairn Corner: right the moment the car lands
        A(70, -60, { g: -2 }), S(40, { g: -2 }),                                                // 3 Moss Hag: left
        A(90, 30, { g: -1 }), A(90, 22, hump({ g: 0, hump: HB.allt.h, name: 'ALLT BRIDGE' })), A(90, 22, { ...off, g: -2 }),   // 4 ALLT BRIDGE: a right over the burn, the hump at its middle
        S(60, { g: -4 }), A(70, -74, { g: -3 }),                                                // 5 left onto the lip of the headwall
        S(46, { g: 4 }), S(50, { g: -8, tag: 'crest', crest: 0.45, name: 'THE BRINK' }),         // THE BRINK: over the lip, blind,
        S(20, { g: -8 }),
        A(24, 178, { g: -6, tag: 'ladder', spires: 1 }), S(110, { g: -10 }),                    // 6 THE LADDER I (right)
        A(24, -178, { g: -6, tag: 'ladder' }), S(110, { g: -10 }),                              // 7 II (left)
        A(24, 178, { g: -6, tag: 'ladder' }), S(110, { g: -10 }),                               // 8 III (right)
        A(24, -178, { g: -6, tag: 'ladder' }), S(90, { g: -8, spires: 0 }),                     // 9 IV (left), out under the face
        A(110, 30, { g: -9 }), S(80, { g: -9 }), A(120, -30, { g: -7 }),                        // the Scree Run: a fast kink down the screes
        A(60, 55, { g: -5 }), A(50, -70, { g: -4 }), S(50, { g: -4 }),                          // 10-11 Corrie Esses
        A(80, 26, { g: -2 }), A(80, 20, hump({ g: 0, hump: HB.drovers.h, name: 'DROVERS BRIDGE' })), A(80, 20, { ...off, g: -3 }),   // 12 DROVERS BRIDGE: the steeper hump, in a right
        S(70, { g: -5 }), S(50, { g: 5 }), S(56, { g: -7, tag: 'crest', crest: 0.5, name: 'KIRK CREST' }),   // KIRK CREST
        A(42, 92, { g: -5 }), S(80, { g: -7 }),                                                 // 13 Kirk Bend: a long right off the crest
        A(90, -60, { g: -5 }), S(40, { g: -3 }),                                                // 14 left toward the water
        A(100, -84, { g: -1.5 }),                                                               // 15 Shore Turn: left onto the shore road
        A(160, -26, { g: 0, tag: 'loch' }), S(70, { tag: 'loch' }),                             // 16-24 THE LOCH SHORE: the water on the right
        A(140, 44, { tag: 'loch' }), S(50, { tag: 'loch' }),
        A(130, -46, { tag: 'loch', g: 0.5 }), S(90, { tag: 'loch', g: -0.5 }),
        A(150, 38, { tag: 'loch', g: 0 }), A(140, -34, { tag: 'loch' }), S(60, { tag: 'loch' }),
        A(120, 48, { tag: 'loch' }), S(50, { tag: 'loch' }),
        A(150, -40, { tag: 'loch' }), S(80, { tag: 'loch' }),
        A(140, 34, { tag: 'loch' }), S(60, { tag: 'loch' }),
        A(105, -82, { tag: 'loch' }),                                                           // 25 CASTLE POINT: a long left round the islet
        S(110, { tag: 'loch' }), A(150, 30, { tag: 'loch' }),
        S(100, { g: 0, tag: 'loch' }),
        ...POST.map(([l, t, o]) => [l, t, { ...(o || {}), tag: 'loch' }])]) },
    targets: { bronze: 5500, silver: 12000, gold: 28000 },   // [highland] dev/driftrig.mjs targets (6 cars x 3 drivers, Dec 5) suggests 6500 / 10500 / 17000 here against 6000 / 9500 / 15000 for Glacier Pass; scaled by Glacier Pass's shipped / suggested ratio (0.75 / 1.05 / 1.6), between that and its per-km rate. The rig has no LADDER / bridge bonuses: check against human runs
  };
  M.track.post = (tr) => { sculptHighland(tr); if (M.biome.sea) M.biome = { ...M.biome, sea: { ...M.biome.sea, level: tr.lochY }, side: { ...M.biome.side, floor: tr.lochY - 2.5 } }; };   // [highland2] the strath below the slope lies under the loch's level: the far flats are water (their banded bench showed as stripes)
  return M;
}

// barriers: guardrails where the ground falls away (the headwall, the drops off the moor), the bridges' parapets and the low
// dry-stone walls (drawn by dress_highland.js along the barrier line, hidden walls here), and open verges elsewhere (the moor
// is grazed: no fence beside the road where the ground is level with it)
export function highlandRail(side, s, fall, tr) {
  if (!tr) return fall < 2.2 ? 'open' : 'rail';
  const T = tr.tags;
  if (T.some((g) => g.tag === 'hump' && s > g.s0 - HB.wing && s < g.s1 + HB.wing)) return 'hide';              // the parapets and their splayed wings
  if (T.some((g) => g.tag === 'loch' && s > g.s0 - 4 && s < g.s1 + 4) && side > 0) return 'hide';                // the low wall on the loch side
  if (wallAt(tr, side, s)) return 'hide';                                                                        // field dykes along the road
  if (fall >= 2.2) return 'rail';
  if (s > (tr._hlL0 ??= Math.min(...T.filter((g) => g.tag === 'ladder').map((g) => g.s0))) - 40 && s < (tr._hlL1 ??= Math.max(...T.filter((g) => g.tag === 'ladder').map((g) => g.s1))) + 40) return 'rail';   // the headwall ladder: rails both sides, hairpins and legs
  return 'open';
}
// the dry-stone dykes: around each bridge, on the moor by the summit, and along the lower glen (both sides) -- runs measured from
// the tags so they move with the course
export function wallAt(tr, side, s) {
  const T = tr.tags || [];
  for (const g of T) {
    if (g.tag === 'hump' && s > g.s0 - 110 && s < g.s1 + 120) return true;                        // the walled fields round the bridges
    if (g.tag === 'summit' && s > g.s0 + 20 && s < g.s1 + 160 && side < 0) return true;            // a dyke along the summit moor
  }
  return false;
}

// [highland] the loch's basin, cut into the mountainside's slope surface (terrain.js _sideSurface, side.basin): on the loch side
// of the shore road (right) the ground falls from the road's fill bank to the water's edge and on under it, out to the edge
// of the map; past either end of the shore road the basin closes over ~150 m. M: the surface's heights (w x h, cell metres).
export function lochBasin(M, { w, h, ox, oz, cell, tr }) {
  const L = tr.lochY; if (L == null) return;
  const st = [];
  for (const g of tr.tags || []) if (g.tag === 'loch') for (let s = g.s0; s <= g.s1; s += 8) { const hd = tr.heading(s); st.push([tr.x(s), tr.z(s), Math.sin(hd), Math.cos(hd), tr.val('rw', s), s]); }
  if (!st.length) return;
  const sMin = Math.min(...st.map((q) => q[5])), sMax = Math.max(...st.map((q) => q[5]));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = ox + i * cell, z = oz + j * cell; let best = 1e18, b = null;
    for (const q of st) { const dx = x - q[0], dz = z - q[1], d = dx * dx + dz * dz; if (d < best) { best = d; b = q; } }
    const dx = x - b[0], dz = z - b[1], lat = dx * -b[3] + dz * b[2], along = dx * b[2] + dz * b[3];   // lat > 0: right of the road (the loch)
    if (lat <= 0) continue;
    let k = 1; if (b[5] <= sMin + 1 && along < 0) k = Math.max(0, 1 + along / 150); if (b[5] >= sMax - 1 && along > 0) k = Math.max(0, 1 - along / 150);
    if (k <= 0) continue;
    const off = lat - b[4] - 4.5, bed = L - Math.min(14, 1.2 + Math.max(0, off) * 0.3);    // the shore 4.5 m past the road edge, then down under the water
    const c = j * w + i; if (bed < M[c]) M[c] += (bed - M[c]) * k;
  }
  fillHollows(M, w, h);
  // [highland3] the bowl beside Kirk Bend: the slope surface's own gully noise (terrain.js, side.detail) cut a 5.7 m hollow
  // 22-120 m off the road that read as a crater from the hill (the hollow is in the baked ground, not in M, so the fill above
  // cannot see it). A soft rise added to M there lifts its floor to within ~1 m of the road; near the road the bench keeps the
  // verge at road height. World position of the hollow's floor for this course layout (re-measure with a bowl probe if the
  // course changes): [x, z, metres, radius]
  // [highland3] and the round amphitheatre above the Shore Turn (its rim, the gully noise again, closed in a ring round a
  // shelf 17 m over the road, read as a crater from the Ladder): a broad knoll in its middle, pushed 25 m back from the road,
  // so the road skirts a hill there; the bench keeps the verge at road height.
  const lifts = HOLLOW_LIFTS.map((L) => L.slice());
  for (const K of KNOLLS) { const q = tr.project(K[0], K[1], -1, {}), rx = tr.x(q.s), rz = tr.z(q.s), dx = K[0] - rx, dz = K[1] - rz, dl = Math.hypot(dx, dz) || 1; lifts.push([K[0] + dx / dl * K[4], K[1] + dz / dl * K[4], K[2], K[3]]); }
  for (const [bx, bz, bh, br] of lifts) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = ox + i * cell - bx, dz = oz + j * cell - bz, d2 = dx * dx + dz * dz; if (d2 > 9 * br * br) continue;
    M[j * w + i] += bh * Math.exp(-d2 / (2 * br * br));
  }
}
const HOLLOW_LIFTS = [[1096, 1468, 5.5, 38]];
const KNOLLS = [];   // [x, z, metres, radius, metres pushed back from the road] (none: the shelf above the Shore Turn was not the bowl)
// [highland2] closed hollows in the slope surface (where the steep mountainside of one leg meets the next, a bowl formed that
// read as an impact crater from the hill) are filled most of the way to their spill level: a soft glen floor with a dip
// in it (the bog pools find the flat), not a pit. Priority flood from the map's edge (Barnes et al.), then 85 % of the fill.
function fillHollows(M, w, h) {
  const N = w * h, F = new Float32Array(M), done = new Uint8Array(N), hp = [], push = (c) => { hp.push(c); let i = hp.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (F[hp[p]] <= F[hp[i]]) break; [hp[p], hp[i]] = [hp[i], hp[p]]; i = p; } };
  const pop = () => { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < hp.length && F[hp[l]] < F[hp[m]]) m = l; if (r < hp.length && F[hp[r]] < F[hp[m]]) m = r; if (m === i) break; [hp[m], hp[i]] = [hp[i], hp[m]]; i = m; } } return top; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (i === 0 || j === 0 || i === w - 1 || j === h - 1) { const c = j * w + i; done[c] = 1; push(c); }
  while (hp.length) {
    const c = pop(), i = c % w, j = (c / w) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= w || b >= h) continue; const n = b * w + a; if (done[n]) continue; done[n] = 1; if (F[n] < F[c]) F[n] = F[c] + 1e-3; push(n); }
  }
  for (let c = 0; c < N; c++) if (F[c] > M[c]) M[c] += (F[c] - M[c]) * 0.85;
}
