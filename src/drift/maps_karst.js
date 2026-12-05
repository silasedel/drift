// [karst] KARST PEAKS: an EXTREME open road in a Zhangjiajie / Tianmen Mountain landscape (Hunan, China). A narrow paved
// road starts on the forested summit of a sandstone massif, runs a cliff ledge with the drop on the right, falls down the
// Tianmen Ladder (stacked switchbacks on the mountain face, each leg in view below the one above), then leaves the mountain:
// a stone arch bridge out to the first pillar, through the rock gate on its top, a bare viaduct with no rails to the second
// pillar, a gallery cut into that pillar that coils down round it one and a quarter times (passing under itself), a viaduct
// to a third pillar, a ledge round its outside, a long bridge back to the massif, the Ghost Wall ledge and a last ladder.
// The pillars, bridges and mist are built by karst_*.js / dress_karst.js; the mountain is the side terrain (terrain.js
// TG_SIDE) with its own surface (karst_terrain.js: the massif and the valley floor far below).
import { karstSurface } from './karst_terrain.js';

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

// edges: guardrail where the ground falls away, open where the map wants the drop bare (the ledges, the needle viaduct, the
// coil's outside); the structures draw their own parapets, curbs and rock walls (hide: the drawn face is the wall)
const karstRail = (side, s, fall, tr) => {
  if (!tr) return 'rail';
  const at = (tags, pad = 0) => tr.tags.some((g) => tags.includes(g.tag) && s > g.s0 - pad && s < g.s1 + pad);
  if (at(['arch', 'gate', 'viaduct', 'sky'], 1)) return 'hide';           // stone parapets, rock gate, steel railings: karst_bridges.js
  if (at(['needle'], 1)) return 'open';                                    // bare deck, a 10 cm lip, nothing else
  if (at(['spiral', 'wrap'], 1)) return 'hide';                            // the rock wall inside, a stone curb outside (karst_pillars.js sets the lines)
  if (at(['arch', 'gate', 'viaduct', 'sky', 'needle', 'spiral', 'wrap'], 40)) return 'rail';   // a guardrail on to each structure
  if (side > 0 && at(['ledge'])) return 'open';                            // the cliff ledges: nothing between the road and the drop
  if (fall < 2.2) return 'open';                                           // the hill side and level verges
  return 'rail';
};

export function defineKarst(MAPS) {
  const base = MAPS.sakura;
  return {
    id: 'karst', name: 'KARST PEAKS', sub: 'Misty pillar mountain road', difficulty: 'EXTREME', song: null, like: 'sakura', audioLike: 'heights', backdrop: 'karst',   // [art] the user's strip (backdrop.js)
    respawnOff: { far: 16, time: 1.4 },
    env: { ...base.env },
    biome: { ...base.biome, warp: 0.08, wallRough: 8, terraceH: 12, mtnAmp: 0, rimFar: 150, sea: null,
      side: { up: [-0.8, 0.6], rise: 0.62, fall: 1.15, crest: 240, floor: KARST_FLOOR, cut: 1.9, fill: 1.25, shoulder: 1.8, detail: 18, spur: 16, edge: 360, surface: karstSurface, sky: KARST_SKY } },
    terrain: { cell: 1, margin: 520, fieldR: 440, smoothFar: 1 }, shadowExtent: 70,
    road: { closureProps: false, barrier: 'guardrail', railOffset: 1.0, shoulder: 'grass', centre: 'none', lineColor: 0xd8d4c4, kerbs: false, ...ends(PRE, POST),
      tex: { asphalt: 'asphalt_worn', rail: 'metal_rail', concrete: 'concrete' }, detail: 1,
      railMode: karstRail, drains: false, fallOff: true, railTidy: { minRun: 30, fillGap: 24, end: 6 } },
    track: { stats: { km: 7.98, corners: 47 }, ds: 2, smooth: 12, lead: 40, tail: 60, start: { x: 0, z: 0, y: 640, heading: -110 },
      defaults: { w: 9, rw: 2.3, rim: 64, run: 140, river: 0, mamp: 0.7, rough: 0.6, terrace: 0, cliffW: 14 },
      segs: course([...PRE,
        S(60, { g: -3, rw: 3.4 }), S(80, { rw: 2.3 }),                                                    // summit lay-by and grid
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
        S(130, air('arch', { g: -1.5, rw: 2.25 })), S(50, air('gate', { rw: 2.3 })),
        // the NEEDLE: a bare viaduct, no rails, to the second pillar
        S(60, air('needle', { rw: 2.15, g: -1 })), A(160, 20, air('needle')), A(160, -20, air('needle')), S(30, air('needle')),
        // the DRAGON COIL: a gallery cut into the second pillar, coiling down 450 deg round it (it passes under its own entry)
        A(34, -450, air('spiral', { g: -7, rw: 2.3 })),
        // the CLOUD VIADUCT to the third pillar, then the HANGING LEDGE round its outside
        S(40, air('viaduct', { g: -2 })), A(80, 150, air('viaduct')), S(160, air('viaduct')),
        A(33, -190, air('wrap', { g: -4 })),
        // the SKY BRIDGE back to the mountain
        S(30, air('sky', { g: -1 })), A(200, 30, air('sky')), A(300, -18, air('sky')), S(60, air('sky')),
        S(30, ground({ g: -2 })), A(50, 75), S(50, { g: -5 }),
        // the GHOST WALL: linked bends along the cliff, the drop to the right, then a last ladder of four
        A(90, -40, { tag: 'ledge', dropR: 70, cliffW: 6 }), A(70, 60, { tag: 'ledge' }), S(60, { tag: 'ledge', g: -6 }), A(55, -70, { tag: 'ledge' }), A(80, 50, { tag: 'ledge' }), S(70, { tag: 'ledge', g: -7 }), A(60, -45, { tag: 'ledge', g: -4 }), A(70, 45, { tag: 'ledge' }), S(60, { dropR: 0, g: -6 }),
        S(80, { g: -7 }), A(70, -40, { g: -4 }), A(60, 40, { g: -6 }), S(40, { g: -4 }),
        // the TWIN NEEDLES: a second bare deck out over the valley to a lone pillar, the SERPENT COIL round it (one and a half
        // turns down a gallery, under itself), and a railed viaduct back to the wall
        A(60, 80, { g: -2 }), S(20, ground({ g: -1 })),
        S(150, air('needle', { g: -1, rw: 2.15 })), A(220, 18, air('needle')), A(220, -18, air('needle')), S(60, air('needle')),
        A(34, -540, air('spiral', { g: -6.5, rw: 2.3 })),
        S(40, air('viaduct', { g: -1.5 })), A(260, 14, air('viaduct')), A(260, -14, air('viaduct')), S(130, air('viaduct')),
        S(20, ground({ g: -2 })), A(55, 90, { g: -4 }), S(170, { g: -6 }),
        ...[1, -1, 1, -1].flatMap((d) => [A(20, 176 * d, { g: -7, spires: 1, tag: 'ladder' }), S(40, { g: -12, tag: 'ladder' })]),
        S(30, { g: -5, spires: 0 }), A(90, -40, { g: -3 }), A(110, 40, { g: -2 }),
        S(60, { g: -3 }), A(70, -55, { tag: 'ledge', dropR: 50, cliffW: 6, g: -4 }), A(60, 70, { tag: 'ledge' }), A(80, -30, { tag: 'ledge', g: -2 }), S(40, { dropR: 0 }),
        S(160, { g: -1 }),
        ...POST]) },
    targets: { bronze: 11000, silver: 22000, gold: 50000 },   // [karst] node dev/driftrig.mjs targets --map=karst --car=ae86,s13,s14,gr86 suggests 11000 / 17500 / 28000 (6 of 16 bot runs finish); silver and gold set over it like Sakura's (whose rig numbers are 13500 / 21500 / 34500)
  };
}
