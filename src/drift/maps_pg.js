// [pg] PROVING GROUND: the first PRACTICE map. A professional driver-training facility on one big paved pad: three
// skidpads (R15 / R25 / R40, painted, the centres glossy as if wetted), a figure-eight, two cone slaloms (18 m and
// 12 m), a gymkhana box with cone gates, a drift-line exercise (painted line, clipping points, outer zones) and a short
// handling loop with tire-stack walls. Free: no clock, no points, no money. Scenery and paint: dress_pg.js.
// Coordinates are (s, t): s metres along the pad's centre line (absolute track s), t metres right of it.

export const PG = {
  half: 121.5,                                   // paved half-width after ROAD_WIDEN (90 x 1.35)
  skid: [{ s: 236, t: -70, r: 40 }],            // [pg2] the R40 skidpad stays for doughnuts; the R25 and R15 pads became the drift slaloms (zig)
  eight: { s: 352, t: 78, r: 18 },               // two circles, centres at s -+ r
  slalom: [{ s0: 318, t: -98, step: 18, n: 13 }, { s0: 330, t: -52, step: 12, n: 11 }],
  gym: { s0: 432, s1: 512, t0: 14, t1: 92 },
  drift: { s: 640, t: -26, r: 52, a0: 200, a1: 330 },   // arc centre, radius, start / end bearing (deg, 0 = +s, 90 = +t)
  loop: [[700, -100], [800, -104], [818, -60], [790, -24], [812, 18], [800, 60], [742, 84], [712, 44], [732, 4], [700, -30]],   // the handling loop's centre line, closed
  loopW: 11,
  paddock: { s0: 40, s1: 205, t0: 74 },          // [pg] the venue on the pad's right-hand side by the start: no drill east of t0 here
  // [pg2] drift slaloms (the user: "a simple slalom / zigzag drift course" with "a cone every so often along a painted rough
  // outline"): a start box, an entry gate, a painted guide line swinging through alternate apexes (a clipping cone inside each),
  // the corridor's outline dashed with cones along its outside, an exit gate and a finish box. Points are [s, t].
  zig: [
    { name: 'DRIFT SLALOM', label: 189, pts: [[194, 34], [218, 22], [256, 46], [294, 22], [316, 34]], hw: 5.5 },   // apex radii 12-13 m
    { name: 'DRIFT ZIGZAG', label: 519, pts: [[524, 52], [548, 36], [588, 64], [628, 36], [668, 64], [689, 56]], hw: 6 },   // 11-15 m
  ],
  brake: { s0: 290, s1: 560, t0: -33, t1: -19, wet: [430, 530] },   // [pg] braking lane, the wetted-look zone with sprinkler bars
  lane: { s0: 276, t: 0 },                       // [pg] ISO-style lane change: entry, offset lane 3.6 m right, exit
};

const D2R = Math.PI / 180;
/** [pg2] a drift slalom's guide line: a Catmull-Rom spline through its points, resampled every `step` metres. Each sample is
 *  { s, t, d (metres along), ds, dt (unit direction), ns, nt (that direction turned toward +t), k (curvature, + = turning toward +t) }. */
export function zigPath(z, step = 1) {
  const P = z.pts, n = P.length, raw = [];
  const at = (i) => P[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const p0 = i ? at(i - 1) : [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]], p1 = at(i), p2 = at(i + 1), p3 = i + 2 < n ? at(i + 2) : [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]];
    for (let k = 0; k < 40; k++) { const u = k / 40, u2 = u * u, u3 = u2 * u; raw.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u3))); }
  }
  raw.push(P[n - 1]);
  const out = []; let d = 0, next = 0;
  for (let i = 1; i < raw.length; i++) { const a = raw[i - 1], b = raw[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (next <= d + L) { const f = (next - d) / (L || 1); out.push({ s: a[0] + (b[0] - a[0]) * f, t: a[1] + (b[1] - a[1]) * f, d: next }); next += step; } d += L; }
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], ds = b.s - a.s, dt = b.t - a.t, L = Math.hypot(ds, dt) || 1;
    out[i].ds = ds / L; out[i].dt = dt / L; out[i].ns = -dt / L; out[i].nt = ds / L;   // (ns, nt): the direction turned 90 deg toward +t
  }
  for (let i = 0; i < out.length; i++) { const a = out[Math.max(0, i - 3)], b = out[Math.min(out.length - 1, i + 3)]; let h = Math.atan2(b.dt, b.ds) - Math.atan2(a.dt, a.ds); while (h > Math.PI) h -= 2 * Math.PI; while (h < -Math.PI) h += 2 * Math.PI; out[i].k = h / ((b.d - a.d) || 1); }
  return out;
}
/** [pg2] where a slalom's cones stand: [[s, t, role]] (role: gate | apex | edge) */
export function zigCones(z) {
  const L = [], path = zigPath(z, 1), end = path[path.length - 1].d, hw = z.hw;
  const pt = (d) => path[Math.max(0, Math.min(path.length - 1, Math.round(d)))];
  for (const d of [9, end - 9]) { const p = pt(d); for (const e of [-1, 1]) L.push([p.s + p.ns * e * (hw + 0.6), p.t + p.nt * e * (hw + 0.6), 'gate']); }   // entry and exit gates
  for (let i = 1; i < z.pts.length - 1; i++) {   // apexes: the sample nearest each point; a clipping cone inside, cones round the outside
    let best = 0, bd = 1e9; for (let j = 0; j < path.length; j++) { const q = path[j], dd = Math.hypot(q.s - z.pts[i][0], q.t - z.pts[i][1]); if (dd < bd) { bd = dd; best = j; } }
    const a = path[best], side = Math.sign(a.k) || 1;   // the inside is toward +normal when turning toward +t
    L.push([a.s + a.ns * side * (hw - 2.2), a.t + a.nt * side * (hw - 2.2), 'apex']);
    for (const o of [-12, 0, 12]) { const q = pt(best + o); if (q.d < 12 || q.d > end - 12) continue; L.push([q.s - q.ns * side * (hw + 0.6), q.t - q.nt * side * (hw + 0.6), 'edge']); }
  }
  return L;
}
/** [pg] the lane change's three lanes: [s0, s1, centre t, width] */
export const LANE_SECTIONS = [[PG.lane.s0, PG.lane.s0 + 15, PG.lane.t, 2.9], [PG.lane.s0 + 28.5, PG.lane.s0 + 39.5, PG.lane.t + 3.6, 3.2], [PG.lane.s0 + 52, PG.lane.s0 + 64, PG.lane.t, 3.3]];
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
  for (const z of PG.zig) for (const [s, t] of zigCones(z)) L.push([s, t]);   // [pg2] the drift slaloms
  for (const [ls0, ls1, lt, w] of LANE_SECTIONS) for (let s = ls0; s <= ls1 + 0.01; s += 3) { L.push([s, lt - w / 2], [s, lt + w / 2]); }   // [pg] lane change
  const B = PG.brake; for (const s of [B.s0, B.s0 + 40, B.wet[0], B.wet[1]]) L.push([s, B.t0 - 0.6], [s, B.t1 + 0.6]);   // [pg] braking lane gates
  return L;
})();

export function pgMap({ segs, terrain, MAPS, CIRCUIT_BIOME }) {
  return {
    id: 'pg', name: 'PROVING GROUND', sub: 'Driver training center', difficulty: 'PRACTICE', song: 'quarter', free: true, like: 'cota', audioLike: 'valley', backdrop: 'pg',   // [art] the user's strip behind the 3D farm hills; [pg] real farmland hills instead (dress_pg.js farHills)
    env: { ...MAPS.valley.env }, biome: { ...MAPS.valley.biome, ...CIRCUIT_BIOME, mtnAmp: 90, rimFar: 40, wallRough: 2.5, warp: 0.04 },   // [pg] low farmland hills on the horizon (the berms are dress_pg.js)
    terrain, shadowExtent: 80,
    // 243 m of tarmac, 22 m of grass run-off each side, then a strapped tire wall (the barrier line)
    road: { style: 'pad', barrier: 'tires', railOffset: 22, shoulder: 'grass', surface: 'road', centre: 'none', kerbs: false, startOffset: 60, finishOffset: -60, patchOpacity: 0.05, tex: { asphalt: 'asphalt', concrete: 'concrete' } },   // [pg2] the road's repair-patch film at 0.05: at 0.11 it read as rows of dark dashes across the open pad
    track: { stats: { km: 0.86, corners: 0 }, ds: 2, smooth: 10, lead: 30, tail: 30, start: { x: 0, z: 0, y: 30, heading: 0 }, defaults: { w: 125, rw: 90, rim: 6, run: 240, river: 0, mamp: 0.5, rough: 0, meander: 0, terrace: 0 }, segs: segs([[860, 0]]) },
    targets: { bronze: 5000, silver: 11000, gold: 25000 }, timeLimit: 0,   // practice: no clock, no points (the targets are never used)
  };
}

// the look: a clear, bright early afternoon on open farmland (the circuit's summer sky photo), crisp shadows on the pad
export const PG_LOOK = {
  skyPhoto: 'circuit', sunIntensity: 6.8, sunColor: 0xfff0dc, ambient: 0.8, hemiSky: 0xa8c0e4, hemiGround: 0x6e6a58, envIntensity: 0.44, envTint: [0.94, 0.99, 1.05], envSat: 0.7,
  fogColor: 0xc0d2e6, fogSun: 0xfff0d8, fogDensity: 0.00009, fogFalloff: 0.01, fogUniform: 0.00002, fogSunAmt: 0.9, fogSunPow: 8, fogMax: 0.7, haze: 1.2, hazeIso: 0.12,
  mist: 0.0006, mistFall: 0.04, mistBase: -4, mistColor: 0xd8dde2, hazeNoise: 0.3, hazeNoiseScale: 30, sunRays: 0.6, skyAureole: 0.3, skyAureoleW: 7,
  bloom: [0.1, 0.62, 1.1], exposure: 0.8, ae: 0.3, aeRef: 0.14, aeMin: 0.6, aeMax: 1.6, flare: 0.5, roadTone: 0.66, roadWear: 0.35, roadGloss: 0.28,
  saturation: 1.02, vibrance: 0.1, contrast: 1.12, shadowTint: [-0.003, 0.001, 0.006], highTint: [0.01, 0.005, -0.006],
};
