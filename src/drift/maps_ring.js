// [ring2] THE RING: one lap round the inside of a spinning ring station (see ringbend.js for how it is drawn).
// The course is laid out on the unrolled floor: x along the circumference (one lap = one period, RING.P), z across the floor
// (+z is the open rim, where the station looks out at the planet and the sun; -z the closed outer wall). The floor is y = RING.Y0.
import * as THREE from 'three';
import { LEVELS } from '../run/levels.js';
import { RING_SEGS } from './ring_course.js';
import { ringVoid, VOID_DROP } from './ring_void.js';

export const RING = { R: 520, Y0: 60, ZOPEN: 262, ZWALL: -262 };   // [ring2] (void round) R 1000 -> 520: a 3.3 km circumference, the lap twisted into ~5.5 km; radius, floor height, the glass rim and the closed wall (z)
RING.P = 2 * Math.PI * RING.R;
const sun = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };

export const RING_MAP = {
  laps: 1,   // [ring2] one lap = once round the station, finishing where it started
  id: 'ring', name: 'THE RING', sub: 'Once round the station, across the Breach', difficulty: 'HARD', song: 'ring', bend: RING,
  camLook: 0.9, camFov: 4,   // the chase view looks a little higher: the ring rising ahead and closing overhead is the view
  env: { ...LEVELS.ring.env, weather: 'none', sunDir: sun(150, 38), sunColor: 0xfff2e0, sunIntensity: 5.2, ambient: 1.1, hemiSky: 0x9aa8c8, hemiGround: 0x4a5060,
    fogColor: 0x8e9ab4, fogSun: 0xd8d0c0, fogDensity: 0.0, fogFalloff: 0.00001, fogUniform: 0.00042, fogSunAmt: 0.25, fogSunPow: 6, fogMax: 0.82, rays: 0, bloom: [0.3, 0.55, 1.0] },
  biome: { ...LEVELS.ring.biome, micro: 0, floorBump: 0, spireH: [0, 0], shadowSoft: 1.4, city: null, warp: 0, terraceH: 0, wallK: 1, mtnAmp: 0, rimFar: 0, tree: { thresh: 2, slopeMax: 0, line: 0 } },
  terrain: { cell: 2, margin: 160, fieldR: 300, smoothFar: 1 }, shadowExtent: 60, hull: 1,
  road: { barrier: 'metal', railOffset: 0.6, shoulder: 'metal', surface: 'road', centre: 'dash', lineColor: 0x9fe8ff, kerbs: true, startOffset: 40, kerbColors: [0xc98a1e, 0x23262b], closureProps: false, tex: { asphalt: 'asphalt', metal: 'metal_rail' },
    // [ring2] (void round) no barrier along the Breach's catwalk nor on the sky hairpin's outside (ring_void.js); past an open edge the ground is what lies below
    railMode: (side, s, fall, tr) => { const V = tr && ringVoid(tr, RING, RING_SEGS); return V && (V.inVoid(s) || V.skyOpen(side, s)) ? 'open' : 'rail'; }, fallOff: true },
  respawnOff: { time: 1.2 },   // [ring2] off an open edge: 2.5 m under the road is gone (the screen fades while it falls away)
  track: { stats: { km: 5.2, corners: 55 }, loop: true, period: RING.P, ds: 2, smooth: 9, overlap: 200, start: { x: 0, z: 0, y: RING.Y0, heading: 90 },
    defaults: { w: 40, rw: 5, rim: 0, run: 60, river: 0, mamp: 0, rough: 0, terrace: 0, meander: 0 }, segs: RING_SEGS },
  // [ring5] the station's floor is flat (y0) right round, and the raised deck stands on piers: the baked ground is levelled to
  // the floor before the road is laid, so the trench walls, the shoulders and their blend strips sit on the floor everywhere
  // (by the grid the bake had left a berm up to the wall line, which the walls were drawn standing on; the wheels' ground there
  // is already the deck: road.deckEdge in dressRing)
  preRoad(level) {
    const T = level.terrain, H = T && T.heights; if (!H) return; for (let k = 0; k < H.length; k++) H[k] = RING.Y0 - 0.14; level.ringFlat = H.length;
    // [ring2] (void round) the Breach: the ground under the hole is far below the hull (space); the bite out of the catwalk
    const V = level.track && ringVoid(level.track, RING, RING_SEGS);
    if (V && V.bay) { let n = 0; for (let j = 0; j < T.nz; j++) for (let i = 0; i < T.nx; i++) { const x = T.ox + (i + 0.5) * T.cell, z = T.oz + (j + 0.5) * T.cell; if (V.inBay(x, z, -1)) { H[j * T.nx + i] = RING.Y0 - VOID_DROP; n++; } } level.ringVoidCells = n; }
    if (V && V.gap) { const tr = level.track; tr.holes = [{ ...V.gap, i0: Math.round(V.gap.s0 / tr.ds), i1: Math.round(V.gap.s1 / tr.ds) }]; }
  },
  targets: { bronze: 4000, silver: 6500, gold: 11500 },   // [ring2] (void round) node dev/driftrig.mjs targets --map=ring on the 5.19 km technical lap: suggested 4000 / 6500 / 11500 (its bots finished 6 of 24 runs: a hard map)
};
