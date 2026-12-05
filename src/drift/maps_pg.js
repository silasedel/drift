// [pg] PROVING GROUND: the first PRACTICE map. A professional driver-training facility on one big paved pad: three
// skidpads (R15 / R25 / R40, painted, the centres glossy as if wetted), a figure-eight, two cone slaloms (18 m and
// 12 m), a gymkhana box with cone gates, a drift-line exercise (painted line, clipping points, outer zones) and a short
// handling loop with tire-stack walls. Free: no clock, no points, no money. Scenery and paint: dress_pg.js.
// Coordinates are (s, t): s metres along the pad's centre line (absolute track s), t metres right of it.

export const PG = {
  half: 121.5,                                   // paved half-width after ROAD_WIDEN (90 x 1.35)
  skid: [{ s: 236, t: -70, r: 40 }, { s: 228, t: 34, r: 25 }, { s: 180, t: 92, r: 15 }],
  eight: { s: 352, t: 78, r: 18 },               // two circles, centres at s -+ r
  slalom: [{ s0: 318, t: -98, step: 18, n: 13 }, { s0: 330, t: -52, step: 12, n: 11 }],
  gym: { s0: 432, s1: 512, t0: 14, t1: 92 },
  drift: { s: 640, t: -26, r: 52, a0: 200, a1: 330 },   // arc centre, radius, start / end bearing (deg, 0 = +s, 90 = +t)
  loop: [[700, -100], [800, -104], [818, -60], [790, -24], [812, 18], [800, 60], [742, 84], [712, 44], [732, 4], [700, -30]],   // the handling loop's centre line, closed
  loopW: 11,
};

const D2R = Math.PI / 180;
/** Knock-about cones as [s, t]: the slaloms, the gymkhana gates, the skidpad and figure-eight centre markers, the drift clipping points. */
export const PG_CONES = (() => {
  const L = [];
  for (const sl of PG.slalom) for (let k = 0; k < sl.n; k++) L.push([sl.s0 + k * sl.step, sl.t]);
  for (const sk of PG.skid) { L.push([sk.s, sk.t]); for (let k = 0; k < 8; k++) { const a = k * 45 * D2R; L.push([sk.s + (sk.r + 3.5) * Math.cos(a), sk.t + (sk.r + 3.5) * Math.sin(a)]); } }   // a pylon at the centre, eight on the outside of the painted circle
  for (const e of [-1, 1]) L.push([PG.eight.s + e * PG.eight.r, PG.eight.t]);
  const G = PG.gym;   // gates 5 m wide, a 360 pylon in the middle, a stop box at the end
  for (const [s, t, a] of [[G.s0 + 12, G.t0 + 18, 0], [G.s0 + 30, G.t0 + 52, 0], [G.s0 + 52, G.t0 + 26, 90], [G.s0 + 66, G.t0 + 58, 0]]) { const c = Math.cos(a * D2R), sn = Math.sin(a * D2R); L.push([s - sn * 2.5, t - c * 2.5], [s + sn * 2.5, t + c * 2.5]); }
  L.push([G.s0 + 40, G.t0 + 36]);
  for (const [ds, dt] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) L.push([G.s1 - 8 + ds, G.t1 - 12 + dt]);
  const D = PG.drift;   // clipping points: a cone on each inner marker
  for (const f of [0.2, 0.55, 0.88]) { const a = (D.a0 + (D.a1 - D.a0) * f) * D2R; L.push([D.s + (D.r - 7) * Math.cos(a), D.t + (D.r - 7) * Math.sin(a)]); }
  return L;
})();

export function pgMap({ segs, terrain, MAPS, CIRCUIT_BIOME }) {
  return {
    id: 'pg', name: 'PROVING GROUND', sub: 'Driver training center', difficulty: 'PRACTICE', song: 'quarter', free: true, like: 'cota', audioLike: 'valley', backdrop: 'none',
    env: { ...MAPS.valley.env }, biome: { ...MAPS.valley.biome, ...CIRCUIT_BIOME },
    terrain, shadowExtent: 80,
    // 243 m of tarmac, 22 m of grass run-off each side, then a strapped tire wall (the barrier line)
    road: { style: 'pad', barrier: 'tires', railOffset: 22, shoulder: 'grass', surface: 'road', centre: 'none', kerbs: false, startOffset: 60, finishOffset: -60, tex: { asphalt: 'asphalt', concrete: 'concrete' } },
    track: { stats: { km: 0.86, corners: 0 }, ds: 2, smooth: 10, lead: 30, tail: 30, start: { x: 0, z: 0, y: 30, heading: 0 }, defaults: { w: 120, rw: 90, rim: 6, run: 240, river: 0, mamp: 0, rough: 0, meander: 0, terrace: 0 }, segs: segs([[860, 0]]) },
    targets: { bronze: 5000, silver: 11000, gold: 25000 }, timeLimit: 0,   // practice: no clock, no points (the targets are never used)
  };
}

// the look: a clear, bright early afternoon on open farmland (the circuit's summer sky photo), crisp shadows on the pad
export const PG_LOOK = {
  skyPhoto: 'circuit', sunIntensity: 6.8, sunColor: 0xfff0dc, ambient: 0.8, hemiSky: 0xa8c0e4, hemiGround: 0x6e6a58, envIntensity: 0.44, envTint: [0.94, 0.99, 1.05], envSat: 0.7,
  fogColor: 0xc0d2e6, fogSun: 0xfff0d8, fogDensity: 0.00009, fogFalloff: 0.01, fogUniform: 0.00002, fogSunAmt: 0.9, fogSunPow: 8, fogMax: 0.7, haze: 1.2, hazeIso: 0.12,
  mist: 0.0006, mistFall: 0.04, mistBase: -4, mistColor: 0xd8dde2, hazeNoise: 0.3, hazeNoiseScale: 30, sunRays: 0.6, skyAureole: 0.3, skyAureoleW: 7,
  bloom: [0.1, 0.62, 1.1], exposure: 0.8, ae: 0.3, aeRef: 0.14, aeMin: 0.6, aeMax: 1.6, flare: 0.5, roadTone: 0.78, roadWear: 0.6, roadGloss: 0.3,
  saturation: 1.02, vibrance: 0.1, contrast: 1.12, shadowTint: [-0.003, 0.001, 0.006], highTint: [0.01, 0.005, -0.006],
};
