// [karst] KARST PEAKS: an EXTREME open road in a Zhangjiajie / Tianmen Mountain landscape (Hunan, China). A narrow paved
// road starts on the forested summit of a sandstone massif, runs a cliff ledge with the drop on the right, falls down the
// Tianmen Ladder (stacked switchbacks on the mountain face, each leg in view below the one above), then leaves the mountain:
// a stone arch bridge out to the first pillar, through the rock gate on its top, a bare viaduct with no rails to the second
// pillar, a gallery cut into that pillar that coils down round it one and a quarter times (passing under itself), a viaduct
// to a third pillar, a ledge round its outside, a long bridge back to the massif, the Ghost Wall ledge and a last ladder.
// The pillars, bridges and mist are built by karst_*.js / dress_karst.js; the mountain is the side terrain (terrain.js
// TG_SIDE) with its own surface (karst_terrain.js: the massif and the valley floor far below).
import { karstSurface, karstVerge } from './karst_terrain.js';

const S = (len, o) => [len, 0, o];
const A = (R, deg, o) => [Math.max(8, Math.round(R * Math.abs(deg) * Math.PI / 180)), deg, o];
const course = (list) => { let g = 0; return list.map(([len, turn, o = {}]) => { const { g: gg, ...rest } = o; if (gg !== undefined) g = gg; return { len, turn, dy: len * g / 100, ...rest }; }); };
const lenOf = (list) => list.reduce((a, s) => a + s[0], 0);
const ends = (pre, post) => ({ startOffset: lenOf(pre) + 16, backRoom: 26, finishOffset: lenOf(post), runOff: post[0][0] - 6 });

// the structures: a run of road off the mountain (no ground under it: gap, and sheer drops either side for the terrain)
export const KARST_SKY = ['arch', 'gate', 'needle', 'spiral', 'viaduct', 'wrap', 'sky'];
export const KARST_FLOOR = 150;   // the valley floor (m): the mist lies on it
const air = (tag, o = {}) => ({ tag, gap: 1, dropL: 260, dropR: 260, cliffW: 6, ...o });
const ground = (o = {}) => ({ gap: 0, dropL: 0, dropR: 0, cliffW: 14, ...o });
const PRE = [S(50, { g: -2 }), A(150, 20), S(36)], POST = [S(130, { g: -1 }), A(120, -30), S(70)];

// [karstv3] edges, by the rule a real Chinese mountain road follows (no hand-placed runs): a barrier wherever the edge falls
// away (2.5 m or more within 3 m of the line), and on the outside of a bend tighter than 150 m where it falls 1.2 m (where a
// slide goes); never on the hillside of a cutting or a level verge. Every barrier is drawn by the map (dress: karst_bridges.js
// edgeParapets: a stone balustrade on the old scenic ledges and ladders, a concrete post-and-rail railing elsewhere; the road's
// own W-beam is never shown, barrierShow below); railTidy lengthens stubs and fills short gaps. The structures (bridges, the
// gate, the needles, the coils) draw their own railings / parapets and set their own wall lines ('hide').
// [karstv7] the Hanging Gallery: 46 m of the first cliff ledge cut into the rock like the Guoliang tunnel road, the cliff on
// the left (inside), a rock wall with window openings onto the drop on the right (karst_overhang.js karstGallery). Absolute
// track s (the course starts track.lead + lenOf(PRE) + 16 m in). Its outer wall is the edge: the road's collision line stands on it, no
// railing drawn.
const GAL0 = 40 + lenOf(PRE) + 16;   // (track.lead 40 m, then the course's own start offset)
export const KARST_GALLERY = { s0: GAL0 + 1690, s1: GAL0 + 1736, side: -1 };
const karstRail = (side, s, fall, tr) => {
  if (!tr) return 'rail';
  if (side > 0 && s > KARST_GALLERY.s0 - 1 && s < KARST_GALLERY.s1 + 1) return 'hide';   // [karstv7] the gallery's window wall
  const at = (tags, pad = 0) => tr.tags.some((g) => tags.includes(g.tag) && s > g.s0 - pad && s < g.s1 + pad);
  if (at(['spiral', 'wrap'], 1)) return 'open';   // [karstv9] the coils and the ledge round the third pillar: their own lines only (the rock face inside, the curb outside: karst_bridges.js); a 'hide' rail stood in front of the rock (the user hit an invisible wall there)
  if (at(['arch', 'gate', 'viaduct', 'sky', 'needle'], 1)) return 'hide';
  let dh = tr.heading(s + 8) - tr.heading(Math.max(0, s - 8)); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  const R = 16 / Math.max(Math.abs(dh), 1e-4), outside = (dh > 0) === (side > 0);   // (the heading rises in a left turn: the outside is the right)
  if (at(['arch', 'gate', 'viaduct', 'sky', 'needle', 'spiral', 'wrap'], 30)) return 'rail';   // onto every structure
  if (side > 0 && tr.tags.some((g) => g.tag === 'ledge' && s > g.s0 - 50 && s < g.s1)) return 'rail';   // [karstv6] and 50 m before it (the rail began where the fall did: a car sliding at it slipped past the end into the gorge)
  if (side > 0 && at(['ledge'])) return 'rail';   // the cliff ledges' drop side (their shelf can be 5-6 m wide before the face: the 3 m fall test missed it)
  if (fall > 2.5) return 'rail';
  if (fall > 1.2 && outside && R < 150) return 'rail';
  return 'open';
};
export const KARST_STRUCT = ['arch', 'gate', 'viaduct', 'sky', 'needle', 'spiral', 'wrap'];

export function defineKarst(MAPS) {
  const base = MAPS.sakura;
  return {
    id: 'karst', name: 'KARST PEAKS', sub: 'Misty pillar mountain road', difficulty: 'EXTREME', song: null, like: 'sakura', audioLike: 'heights', backdrop: 'karst',   // [art] the user's strip (backdrop.js)
    respawnOff: { far: 16, time: 1.4 },
    env: { ...base.env },
    biome: { ...base.biome, warp: 0.08, wallRough: 8, terraceH: 12, mtnAmp: 0, rimFar: 150, sea: null,
      side: { up: [-0.8, 0.6], rise: 0.62, fall: 1.15, crest: 240, floor: KARST_FLOOR, cut: 1.9, fill: 1.25, shoulder: 1.8, detail: 18, spur: 16, edge: 360, surface: karstSurface, vary: karstVerge, gallery: KARST_GALLERY, sky: KARST_SKY } },
    terrain: { cell: 1, margin: 520, fieldR: 440, smoothFar: 1 }, shadowExtent: 70,
    road: { deckMargins: [[3836, 4094, -1], [4510, 4610, -1], [4912, 4942, -1], [6284, 6594, -1], [6904, 6946, -1], [8450, 8500, -1], [2166, 2174, 1], [2242, 2242, 1], [2610, 2612, 1], [2736, 2748, 1], [2900, 2982, 1], [4912, 4942, 1], [5376, 5386, 1], [5430, 5430, 1], [6904, 6950, 1], [7948, 7948, 1], [8450, 8500, 1], [9318, 9318, 1]],   // [float] dev/margin_scan.js
      closureProps: false, barrier: 'guardrail', railOffset: 0.55, barrierShow: ['karst-drawn-by-dress'], shoulder: 'grass', centre: 'none', lineColor: 0xd8d4c4, kerbs: false, ...ends(PRE, POST),
      tex: { asphalt: 'asphalt_worn', rail: 'metal_rail', concrete: 'concrete' }, detail: 1,
      railMode: karstRail, drains: false, fallOff: true, railTidy: { minRun: 30, fillGap: 24, end: 6 } },
    track: { stats: { km: 9.48, corners: 58 }, ds: 2, smooth: 12, lead: 40, tail: 60, start: { x: 0, z: 0, y: 640, heading: -110 },
      defaults: { w: 9, rw: 2.8, rim: 64, run: 140, river: 0, mamp: 0.7, rough: 0.6, terrace: 0, cliffW: 14 },
      segs: course([...PRE,
        S(60, { g: -3, rw: 3.9 }), S(80, { rw: 2.8 }),                                                    // summit lay-by and grid
        // SUMMIT FOREST: esses through the trees on the top of the massif
        A(80, 50, { g: -4 }), A(70, -75, { g: -5 }), S(90, { g: -7 }), A(90, 55, { g: -4 }), A(60, -85), S(70, { g: -6 }), A(110, -35), A(80, 40, { g: -7 }),
        S(80, { g: -6 }), A(120, -40, { g: -3 }), A(70, 90, { g: -6 }), S(60, { g: -8 }), A(100, -35, { g: -4 }), A(90, 35), S(60, { g: -7 }), A(90, -45, { g: -3 }), S(70, { g: -6 }), A(70, 75), A(85, -30, { g: -5 }), S(50),
        // the CLOUD BALCONY: a ledge cut into the cliff, the drop to the right (nothing on the edge), the mist below
        A(200, 12, { g: -5, tag: 'ledge', dropR: 90, cliffW: 6 }), S(100, { tag: 'ledge' }), A(90, -30, { tag: 'ledge' }), A(80, 45, { tag: 'ledge' }), A(100, -27, { tag: 'ledge', g: -7 }), S(60, { tag: 'ledge' }),
        S(30, { dropR: 0, g: -8 }),
        // the TIANMEN LADDER: ten switchbacks stacked down the face (face: even ramps between the legs), each leg in view below
        ...[1, -1, 1, -1, 1, -1, 1, -1, 1, -1].flatMap((d, k) => [A(19, 180 * d, { g: -8, spires: 1, tag: 'ladder', dropR: k % 2 ? 0 : 16 }), S(32, { g: -13, dropR: 0, tag: 'ladder' })]),
        S(30, { g: -6, spires: 0 }),
        // the GHOST LEDGE: a shelf along the foot of the face, open to the drop
        A(140, 15, { tag: 'ledge', dropR: 120, cliffW: 5, g: -3 }), S(110, { tag: 'ledge' }), A(120, -15, { tag: 'ledge' }), S(30, ground({ g: -1 })),
        // the IMMORTAL BRIDGE: a stone arch out to the first pillar, the GATE on its top (a cleft between two rock fins)
        A(60, 90), S(16, { g: -1 }),
        A(300, 25, air('arch', { g: -1.5, rw: 2.75 })), S(50, air('gate', { rw: 2.8 })),   // [karstv3] the arch on a 300 m curve (drift across it)
        // the NEEDLE: a bare viaduct, no rails, to the second pillar
        A(200, -17, air('needle', { rw: 2.65, g: -1 })), A(140, 26, air('needle')), A(140, -26, air('needle')), S(30, air('needle')),
        // the DRAGON COIL: a gallery cut into the second pillar, coiling down 450 deg round it (it passes under its own entry)
        A(34, -450, air('spiral', { g: -7, rw: 2.8 })),
        // the CLOUD VIADUCT to the third pillar, then the HANGING LEDGE round its outside
        S(40, air('viaduct', { g: -2 })), A(80, 150, air('viaduct')), A(260, 35, air('viaduct')),
        A(33, -190, air('wrap', { g: -4 })),
        // the SKY BRIDGE back to the mountain
        S(30, air('sky', { g: -1 })), A(200, 30, air('sky')), A(300, -18, air('sky')), A(160, 22, air('sky')),
        S(30, ground({ g: -2 })), A(50, 75), S(50, { g: -5 }),
        // the GHOST WALL: linked bends along the cliff, the drop to the right, then a last ladder of four
        A(90, -40, { tag: 'ledge', dropR: 70, cliffW: 6 }), A(70, 60, { tag: 'ledge' }), S(60, { tag: 'ledge', g: -6 }), A(55, -70, { tag: 'ledge' }), A(80, 50, { tag: 'ledge' }), S(70, { tag: 'ledge', g: -7 }), A(60, -45, { tag: 'ledge', g: -4 }), A(70, 45, { tag: 'ledge' }), S(60, { dropR: 0, g: -6 }),
        S(80, { g: -7 }), A(70, -40, { g: -4 }), A(60, 40, { g: -6 }), S(40, { g: -4 }),
        // the TWIN NEEDLES: a second bare deck out over the valley to a lone pillar, the SERPENT COIL round it (one and a half
        // turns down a gallery, under itself), and a railed viaduct back to the wall
        A(60, 80, { g: -2 }), S(20, ground({ g: -1 })),
        A(330, -26, air('needle', { g: -1, rw: 2.65 })), A(220, 18, air('needle')), A(220, -18, air('needle')), A(140, 25, air('needle')),
        A(34, -540, air('spiral', { g: -6.5, rw: 2.8 })),
        S(40, air('viaduct', { g: -1.5 })), A(260, 14, air('viaduct')), A(260, -14, air('viaduct')), A(250, 30, air('viaduct')),
        S(20, ground({ g: -2 })), A(55, 90, { g: -4 }), S(170, { g: -6 }),
        ...[1, -1, 1, -1].flatMap((d) => [A(20, 176 * d, { g: -7, spires: 1, tag: 'ladder' }), S(40, { g: -12, tag: 'ladder' })]),
        S(30, { g: -5, spires: 0 }), A(90, -40, { g: -3 }), A(110, 40, { g: -2 }),
        // [karstv3] the GORGE ROAD (new, ~1.45 km): a ledge round the head of a gorge, a curved bridge across it, a ladder of four
        // switchbacks down its far wall and two fast bends out
        S(40, { g: -3 }),
        A(160, 30, { tag: 'ledge', dropR: 110, cliffW: 6, g: -4 }), S(90, { tag: 'ledge' }), A(110, -35, { tag: 'ledge' }), A(90, 40, { tag: 'ledge', g: -5 }), S(60, { tag: 'ledge' }),
        S(20, ground({ g: -2 })),
        A(240, -32, air('viaduct', { g: -2 })), A(240, 28, air('viaduct')), S(20, air('viaduct')),
        S(20, ground({ g: -2 })), A(80, 60, { g: -4 }), S(70, { g: -6 }),
        ...[1, -1, 1, -1].flatMap((d) => [A(20, 172 * d, { g: -7, spires: 1, tag: 'ladder' }), S(36, { g: -11, tag: 'ladder' })]),
        S(30, { g: -5, spires: 0 }), A(120, -35, { g: -3 }), A(100, 45, { g: -3 }), S(50, { g: -2 }),
        S(60, { g: -3 }), A(70, -55, { tag: 'ledge', dropR: 50, cliffW: 6, g: -4 }), A(60, 70, { tag: 'ledge' }), A(80, -30, { tag: 'ledge', g: -2 }), S(40, { dropR: 0 }),
        S(160, { g: -1 }),
        ...POST]) },
    targets: { bronze: 13000, silver: 26000, gold: 59000 },   // [karstv3] the old targets scaled by the length (7.98 -> 9.48 km; uncalibrated: the drift rig was not rerun)
      // [karst] node dev/driftrig.mjs targets --map=karst --car=ae86,s13,s14,gr86 suggests 11000 / 17500 / 28000 (6 of 16 bot runs finish); silver and gold set over it like Sakura's (whose rig numbers are 13500 / 21500 / 34500)
  };
}
