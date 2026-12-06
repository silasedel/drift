// PROVING GROUND: everything painted on and standing round the training pad. [pg]
// Paint is worn (the road's paint_line_mask as an alpha map along every line), the skidpads' discs are glossy as if
// wetted (looks only: the grip is the pad's), rubber lies in rings round the circles and in arcs through the slaloms.
// The handling loop's corners have tire-stack walls (rigid bodies: propphys.js), the exercise names are painted on the
// tarmac in front of each one. Control tower, garages, flags, light masts and a tree line stand beyond the tire wall.
import * as THREE from 'three';
import { frame, hash, boxesMesh, instProp } from './dress_kit.js';
import { addTireStack } from './propphys.js';
import { PG, LANE_SECTIONS, zigPath, zigCones } from './maps_pg.js';
import { roadWear } from './road_decals.js';
import { edgeGround, serviceRoad, treeClumps, padTone } from './pg_edge.js';   // [pg3]
import { Kit, placeKit, kitMaterials, signTex, floodMast, raceControl, gantry, garages, canopy, marshalHut, lightbar } from './pg_kit.js';   // [pg2]

const D2R = Math.PI / 180, TAU = Math.PI * 2;
// [pg2] every decal on the pad draws BEFORE the tire marks (fx/skid.js, renderOrder -5): the marks multiply over paint, the sealed
// skidpad discs and the wear like rubber over a painted surface. At renderOrder 1 the near-opaque sealed discs were drawn over
// the marks, so donuts on the skidpads left nothing visible.
const DECAL_ORDER = -9;

export async function dressPG(level, A) {
  const { tr, P } = frame(level), road = level.road, y0 = tr.y(tr.s0 + 100), stats = level.pgStats = {};
  const W = (s, t, up = 0) => { const p = P(s, t); return [p.x, y0 + up, p.z]; };
  // ---- decal meshes (flat ribbons a few millimetres over the tarmac), one per paint
  const sealed = [], mk = () => ({ pos: [], uv: [], idx: [] }), laneL = mk(), laneD = mk(), white = mk(), yellow = mk(), red = mk(), blue = mk(), rubber = mk(), gloss = mk(), black = mk();
  const quadST = (M, a, b, c, d, uv, up) => { const o = M.pos.length / 3; for (const q of [a, b, c, d]) M.pos.push(...W(q[0], q[1], up)); M.uv.push(...uv); M.idx.push(o, o + 2, o + 1, o, o + 3, o + 2); };
  // a ribbon along a polyline of [s, t] points, width w, u along in metres / 2 (the wear mask's tile)
  const ribbon = (M, pts, w, up = 0.012, closed = false) => {
    let u = 0; const n = pts.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = pts[i], b = pts[(i + 1) % n], ds = b[0] - a[0], dt = b[1] - a[1], L = Math.hypot(ds, dt) || 1, ns = -dt / L * w / 2, nt = ds / L * w / 2;
      quadST(M, [a[0] - ns, a[1] - nt], [b[0] - ns, b[1] - nt], [b[0] + ns, b[1] + nt], [a[0] + ns, a[1] + nt], [u / 2, 0, (u + L) / 2, 0, (u + L) / 2, 1, u / 2, 1], up); u += L;
    }
  };
  const arc = (cs, ct, r, a0, a1, step = 3) => { const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * D2R * r / step)), out = []; for (let k = 0; k <= n; k++) { const a = (a0 + (a1 - a0) * k / n) * D2R; out.push([cs + r * Math.cos(a), ct + r * Math.sin(a)]); } return out; };
  const dashed = (M, pts, w, on = 3, off = 3) => { let acc = 0, cur = [pts[0]]; for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); acc += L; cur.push(pts[i]); if (acc > on) { ribbon(M, cur, w); cur = [pts[i]]; acc = -off; } else if (acc < 0) cur = [pts[i]]; } };
  const rect = (M, s0, t0, s1, t1, w) => ribbon(M, [[s0, t0], [s1, t0], [s1, t1], [s0, t1]], w, 0.012, true);
  const fill = (M, s0, t0, s1, t1, up = 0.011) => quadST(M, [s0, t0], [s1, t0], [s1, t1], [s0, t1], [s0 / 2, t0 / 2, s1 / 2, t0 / 2, s1 / 2, t1 / 2, s0 / 2, t1 / 2], up);
  const disc = (M, cs, ct, r, up) => { const n = 48; for (let k = 0; k < n; k++) { const a0 = k / n * TAU, a1 = (k + 1) / n * TAU, o = M.pos.length / 3; M.pos.push(...W(cs, ct, up), ...W(cs + r * Math.cos(a0), ct + r * Math.sin(a0), up), ...W(cs + r * Math.cos(a1), ct + r * Math.sin(a1), up)); M.uv.push(0.5, 0.5, 0.5 + 0.5 * Math.cos(a0), 0.5 + 0.5 * Math.sin(a0), 0.5 + 0.5 * Math.cos(a1), 0.5 + 0.5 * Math.sin(a1)); M.idx.push(o, o + 2, o + 1); } };
  const rubberRing = (cs, ct, r, k0) => { for (let k = 0; k < 9; k++) { const rr = r + (hash(k0 + k) - 0.5) * 3.2, a0 = hash(k0 + k * 3) * 360, len = 120 + hash(k0 + k * 7) * 300; ribbon(rubber, arc(cs, ct, rr, a0, a0 + len, 2), 0.28 + hash(k * 1.3 + k0) * 0.3, 0.016); ribbon(rubber, arc(cs, ct, rr + 1.55, a0 + 4, a0 + len - 6, 2), 0.28, 0.016); } };

  // ---- skidpads: the painted circle, an inner and outer guide ring (dashed), the wetted disc, rubber rings
  PG.skid.forEach((sk, i) => {
    ribbon(white, arc(sk.s, sk.t, sk.r, 0, 360, 2), 0.45);
    dashed(yellow, arc(sk.s, sk.t, sk.r - 4, 0, 360, 2), 0.18, 2, 3); dashed(yellow, arc(sk.s, sk.t, sk.r + 4, 0, 360, 2), 0.18, 2, 3);
    sealed.push([sk.s, sk.t, sk.r + 7]);
    rubberRing(sk.s, sk.t, sk.r, i * 31);
  });
  // ---- figure-eight: two tangent circles, a painted crossing box
  for (const e of [-1, 1]) { ribbon(white, arc(PG.eight.s + e * PG.eight.r, PG.eight.t, PG.eight.r, 0, 360, 2), 0.45); rubberRing(PG.eight.s + e * PG.eight.r, PG.eight.t, PG.eight.r, 77 + e * 9); }
  rect(yellow, PG.eight.s - 3, PG.eight.t - 3, PG.eight.s + 3, PG.eight.t + 3, 0.2);
  // ---- slaloms: lane edges, a start box, rubber S-lines through the cones
  for (const sl of PG.slalom) {
    const s1 = sl.s0 + (sl.n - 1) * sl.step;
    ribbon(white, [[sl.s0 - 30, sl.t - 9], [s1 + 20, sl.t - 9]], 0.2); ribbon(white, [[sl.s0 - 30, sl.t + 9], [s1 + 20, sl.t + 9]], 0.2);
    rect(white, sl.s0 - 30, sl.t - 9, sl.s0 - 22, sl.t + 9, 0.3);
    for (let k = 0; k < 3; k++) { const pts = []; for (let s = sl.s0 - 10; s <= s1 + 10; s += 1.5) pts.push([s, sl.t + Math.sin((s - sl.s0) / sl.step * Math.PI + k * 0.3) * (sl.step * 0.17 + k * 0.4)]); ribbon(rubber, pts, 0.3, 0.016); }
  }
  // ---- [pg2] the drift slaloms: start box, guide line (blue dashes, the drift line's style), the corridor's rough outline
  // (hand-painted white dashes that wander a little), a clipping box under each apex cone, red hatching on the outside of
  // each apex, a finish box with a chequered band, and the rubber of the cars that ran it
  const zigTexts = [];
  for (const [zi, z] of PG.zig.entries()) {
    const path = zigPath(z, 1), end = path[path.length - 1].d, hw = z.hw, at = (d) => path[Math.max(0, Math.min(path.length - 1, Math.round(d)))];
    const offPts = (d0, d1, o, wob = 0) => { const out = []; for (let d = d0; d <= d1; d++) { const q = at(d), w = wob ? (hash(d * 0.37 + zi * 9 + o) - 0.5) * wob : 0; out.push([q.s + q.ns * (o + w), q.t + q.nt * (o + w)]); } return out; };
    const quadD = (M, d, o0, o1, l0, l1, up = 0.012) => { const q = at(d), c = (a, b) => [q.s + q.ds * a + q.ns * b, q.t + q.dt * a + q.nt * b]; quadST(M, c(l0, o0), c(l1, o0), c(l1, o1), c(l0, o1), [0, 0, 1, 0, 1, 1, 0, 1], up); };
    dashed(blue, offPts(10, end - 10, 0), 0.35, 4, 2);
    for (const e of [-1, 1]) dashed(white, offPts(8, end - 8, e * hw, 0.35), 0.22, 2.6, 1.8);
    for (const [d0, d1] of [[0, 7], [end - 7, end]]) { const a = offPts(d0, d1, -hw), b = offPts(d0, d1, hw); ribbon(white, a, 0.3); ribbon(white, b, 0.3); ribbon(white, [a[0], b[0]], 0.4); ribbon(white, [a[a.length - 1], b[b.length - 1]], 0.4); }   // start and finish boxes
    for (let k = 0; k < Math.round(2 * hw / 0.75); k++) for (const r of [0, 1]) quadD((k + r) % 2 ? black : white, end - 7, -hw + k * 0.75, -hw + (k + 1) * 0.75, r * 0.75 - 1.5, r * 0.75 - 0.75, 0.013);   // chequered band on the finish line
    for (const [s, t, role] of zigCones(z)) if (role === 'apex') fill(white, s - 1.4, t - 1.4, s + 1.4, t + 1.4, 0.013);   // clipping boxes
    for (let i = 1; i < z.pts.length - 1; i++) {   // the outside of each apex: a red hatched zone
      let best = 0, bd = 1e9; path.forEach((q, j) => { const dd = Math.hypot(q.s - z.pts[i][0], q.t - z.pts[i][1]); if (dd < bd) { bd = dd; best = j; } });
      const side = -(Math.sign(path[best].k) || 1), inner = offPts(best - 9, best + 9, side * (hw + 0.9)), outer = offPts(best - 9, best + 9, side * (hw + 3.6));
      ribbon(red, inner, 0.25); ribbon(red, outer, 0.25); ribbon(red, [inner[0], outer[0]], 0.25); ribbon(red, [inner[inner.length - 1], outer[outer.length - 1]], 0.25);
      for (let k = 1; k < inner.length - 2; k += 2) ribbon(red, [inner[k], outer[Math.min(outer.length - 1, k + 2)]], 0.2);
    }
    for (let k = 0; k < 5; k++) { const sw = (hash(k + zi * 7) - 0.5) * 1.6, lane = (k % 2 ? 1 : -1) * 0.78, pts = []; for (let d = 4; d <= end - 4; d += 1.5) { const q = at(d), o = lane + sw - Math.sign(q.k) * Math.min(2.2, Math.abs(q.k) * 22); pts.push([q.s + q.ns * o, q.t + q.nt * o]); } ribbon(rubber, pts, 0.28 + hash(k * 3.1) * 0.12, 0.016); }   // rubber: the rears swing wide through each apex
    const p0 = at(3.5), p1 = at(end - 3.5); zigTexts.push([z.name, z.label, z.pts[0][1]], ['START', p0.s, p0.t, 0.72, Math.atan2(p0.dt, p0.ds)], ['FINISH', p1.s, p1.t, 0.66, Math.atan2(p1.dt, p1.ds)]);
  }
  // ---- gymkhana box: its outline, a stop box, gate marks (the cones are PG_CONES)
  const G = PG.gym; rect(white, G.s0, G.t0, G.s1, G.t1, 0.3); rect(red, G.s1 - 14, G.t1 - 18, G.s1 - 2, G.t1 - 6, 0.25);
  ribbon(white, arc(G.s0 + 40, G.t0 + 36, 7, 0, 360, 2), 0.15);
  // ---- drift line: the line (blue dashes), inner clipping points (white boxes), outer zones (red hatching), entry line
  const D = PG.drift;
  dashed(blue, arc(D.s, D.t, D.r, D.a0 - 10, D.a1 + 8, 2), 0.35, 4, 2);
  for (const f of [0.2, 0.55, 0.88]) { const a = D.a0 + (D.a1 - D.a0) * f, c = Math.cos(a * D2R), sn = Math.sin(a * D2R), q = [D.s + (D.r - 7) * c, D.t + (D.r - 7) * sn]; fill(white, q[0] - 1.6, q[1] - 1.6, q[0] + 1.6, q[1] + 1.6, 0.013); }
  for (const [f0, f1] of [[0.32, 0.46], [0.66, 0.8]]) {
    const outer = arc(D.s, D.t, D.r + 8, D.a0 + (D.a1 - D.a0) * f0, D.a0 + (D.a1 - D.a0) * f1, 2), inner = arc(D.s, D.t, D.r + 4, D.a0 + (D.a1 - D.a0) * f0, D.a0 + (D.a1 - D.a0) * f1, 2);
    ribbon(red, outer, 0.3); ribbon(red, inner, 0.3); ribbon(red, [inner[0], outer[0]], 0.3); ribbon(red, [inner[inner.length - 1], outer[outer.length - 1]], 0.3);
    for (let k = 1; k < inner.length - 1; k += 2) ribbon(red, [inner[k], outer[Math.min(outer.length - 1, k + 1)]], 0.22);   // hatching
  }
  { const a = D.a0 - 14, c = Math.cos(a * D2R), sn = Math.sin(a * D2R); ribbon(white, [[D.s + (D.r - 10) * c, D.t + (D.r - 10) * sn], [D.s + (D.r + 10) * c, D.t + (D.r + 10) * sn]], 0.5); }
  for (let k = 0; k < 4; k++) ribbon(rubber, arc(D.s, D.t, D.r + (hash(k) - 0.5) * 4, D.a0 - 5, D.a1 + 5, 2), 0.32, 0.016);
  // ---- handling loop: a smooth closed lane, edge lines, red-and-white curbs at the apexes, tire walls outside the corners
  const curve = new THREE.CatmullRomCurve3(PG.loop.map(([s, t]) => new THREE.Vector3(s, 0, t)), true, 'centripetal'), N = 360, cl = curve.getSpacedPoints(N).map((v) => [v.x, v.z]);
  const off = (k, d) => { const a = cl[(k + N - 1) % N], b = cl[(k + 1) % N], ds = b[0] - a[0], dt = b[1] - a[1], L = Math.hypot(ds, dt) || 1; return [cl[k][0] - dt / L * d, cl[k][1] + ds / L * d]; };
  const half = PG.loopW / 2, left = [], right = []; for (let k = 0; k < N; k++) { left.push(off(k, -half)); right.push(off(k, half)); }
  ribbon(white, left, 0.25, 0.012, true); ribbon(white, right, 0.25, 0.012, true);
  const curv = (k) => { const a = cl[(k + N - 3) % N], b = cl[k], c = cl[(k + 3) % N]; const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]), h2 = Math.atan2(c[1] - b[1], c[0] - b[0]); let d = h2 - h1; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1); };
  const tyre = (await A.loadPropMeshes('tyre').catch(() => []))[0]; let stacks = 0;
  for (let k = 0; k < N; k++) {
    const kv = curv(k); if (Math.abs(kv) < 0.018) continue;
    const sd = kv > 0 ? 1 : -1;   // turning toward +t: the inside is +t
    if (k % 2 === 0) { const a = off(k, sd * (half - 0.6)), b = off((k + 2) % N, sd * (half - 0.6)); ribbon((k >> 1) % 2 ? red : white, [a, b], 1.1, 0.014); }   // curb paint on the inside
    if (tyre && k % 1 === 0) {   // a wall of stacks round the outside, 5 high (52 kg each, strapped: propphys.js) [pg2]
      const p0 = off(k, -sd * (half + 3.2)), p1 = off((k + 1) % N, -sd * (half + 3.2));
      for (const f of [0, 0.5]) { const w = P(p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f); addTireStack(level, { x: w.x, y: y0, z: w.z, yaw: hash(k + f) * TAU, n: 5, H: 0.21, part: { geometry: tyre.geometry, material: tyre.material } }); stacks++; }
    }
  }
  // a start box and arrows on the loop's first straight
  { const k = 4, a = off(k, -half), b = off(k, half); ribbon(white, [a, b], 0.6); }
  stats.loopStacks = stacks;
  // ---- painted names in front of each exercise (they read the right way from the start)
  const texts = [['SKIDPAD  R40', PG.skid[0].s - PG.skid[0].r - 10, PG.skid[0].t],
    ['FIGURE  8', PG.eight.s - 2 * PG.eight.r - 9, PG.eight.t], ['SLALOM  18 M', PG.slalom[0].s0 - 40, PG.slalom[0].t], ['SLALOM  12 M', PG.slalom[1].s0 - 40, PG.slalom[1].t],
    ['GYMKHANA', G.s0 - 9, (G.t0 + G.t1) / 2], ['DRIFT LINE', D.s + D.r * Math.cos(D.a0 * D2R) - 16, D.t + D.r * Math.sin(D.a0 * D2R)], ['HANDLING LOOP', PG.loop[0][0] - 14, PG.loop[0][1] + 20],
    ...zigTexts, ['LANE CHANGE', PG.lane.s0 - 14, PG.lane.t + 1.8], ['BRAKE', PG.brake.wet[0] - 80, (PG.brake.t0 + PG.brake.t1) / 2]];
  // road-marking lettering: drawn tall (stretched 2.6x along the direction of travel, so it reads from a low driver's eye),
  // worn by traffic: speckled, streaked and chipped where the wheels run
  if (typeof document !== 'undefined') for (const [txt, s, t, sc = 1, rot = 0] of texts) {   // [pg2] sc: size, rot: turned (radians) to a slalom's direction
    const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const g = c.getContext('2d');
    g.save(); g.scale(1, 2.6); g.fillStyle = '#f2f0e8'; g.font = '900 130px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 512, 77); g.restore();
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 2600; k++) { const x = hash(k * 1.3 + s) * 1024, y = hash(k * 2.7 + t) * 400, r = 0.6 + hash(k * 5.1) * 2.8; g.globalAlpha = 0.35 + 0.6 * hash(k * 7.7); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    for (let k = 0; k < 40; k++) { const x = (hash(k * 3.3 + s) < 0.5 ? 300 : 700) + (hash(k * 9.1) - 0.5) * 160; g.globalAlpha = 0.25 + 0.3 * hash(k); g.fillRect(x, 0, 2 + hash(k * 4.4) * 10, 400); }   // wheel-track wear
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 16; const p = P(s, t), len = (2.6 * txt.length / 1.9 + 3) * sc;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, len * 400 / 1024), new THREE.MeshStandardMaterial({ map: tx, transparent: true, opacity: 0.92, depthWrite: false, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.set(-Math.PI / 2, 0, -p.h + Math.PI + rot); m.position.set(p.x, y0 + 0.014, p.z); m.renderOrder = DECAL_ORDER; m.receiveShadow = true; m.name = "pg:text"; level.root.add(m);
  }
  // pit lane lines
  ribbon(white, [[128, 91.6], [204, 91.6]], 0.2); ribbon(yellow, [[204, 91.6], [222, 72]], 0.3); ribbon(yellow, [[110, 72], [128, 91.6]], 0.3);
  // paving lanes: the pad was laid in 6 m strips along its length, each a slightly different batch (lighter, darker, warmer)
  for (let k = -20; k < 20; k++) fill(hash(k * 3.7) < 0.5 ? laneL : laneD, 30, k * 6, 888, k * 6 + 6, 0.003);
  // ---- [pg] new drills: the constant-radius circle, the lane change, the braking lane with its wetted zone
  for (const [ls0, ls1, lt, w] of LANE_SECTIONS) { ribbon(white, [[ls0, lt - w / 2 - 0.3], [ls1, lt - w / 2 - 0.3]], 0.15); ribbon(white, [[ls0, lt + w / 2 + 0.3], [ls1, lt + w / 2 + 0.3]], 0.15); }
  ribbon(white, [[PG.lane.s0 - 2, PG.lane.t - 2.5], [PG.lane.s0 - 2, PG.lane.t + 2.5]], 0.5);
  { const pts = []; for (let s = PG.lane.s0 - 10; s <= PG.lane.s0 + 70; s += 1) { const u = s - PG.lane.s0, off = u < 15 ? 0 : u < 28.5 ? 3.6 * (0.5 - 0.5 * Math.cos((u - 15) / 13.5 * Math.PI)) : u < 39.5 ? 3.6 : u < 52 ? 3.6 * (0.5 + 0.5 * Math.cos((u - 39.5) / 12.5 * Math.PI)) : 0; pts.push([s, PG.lane.t + off]); } for (const o of [-0.78, 0.78]) ribbon(rubber, pts.map(([s, t]) => [s, t + o]), 0.26, 0.016); }
  const B = PG.brake;
  ribbon(white, [[B.s0, B.t0], [B.s1, B.t0]], 0.25); ribbon(white, [[B.s0, B.t1], [B.s1, B.t1]], 0.25);
  for (let s = B.wet[0] - 60; s <= B.wet[0]; s += 20) ribbon(yellow, [[s, B.t0 + 0.6], [s, B.t1 - 0.6]], 0.35);   // distance bars before the braking point
  fill(gloss, B.wet[0], B.t0, B.wet[1], B.t1, 0.006); rect(red, B.wet[0], B.t0 + 0.4, B.wet[0] + 1.2, B.t1 - 0.4, 0.3);
  for (let k = 0; k < 8; k++) { const s = B.wet[0] + 8 + k * 9; for (const o of [-0.78, 0.78]) ribbon(rubber, [[s, (B.t0 + B.t1) / 2 + o], [s + 14 + hash(k) * 10, (B.t0 + B.t1) / 2 + o + (hash(k * 3) - 0.5) * 0.6]], 0.3, 0.016); }   // locked-wheel streaks
  // ---- [artd] the open pad between the drills is where people practise freely: years of drift arcs, doughnut knots and launch
  // streaks laid over each other (tapered pairs of tracks 1.55 m apart, older ones fainter by being thinner), so the big pad
  // reads as a used surface and not one flat grey
  { const taper = (pts, w) => { const n = pts.length; for (let k = 0; k < n - 1; k++) { const f = Math.min(1, (k + 0.5) / 4, (n - 1.5 - k) / 4); if (f > 0.05) ribbon(rubber, [pts[k], pts[k + 1]], w * f, 0.016); } };
    const free = (s, t) => !(s > 30 && s < 215 && t > 70) && Math.abs(t) < 112 && s > 50 && s < 860;
    let nSk = 0;
    for (let k = 0; nSk < 70 && k < 400; k++) {
      const cs = 60 + hash(k * 2.31 + 0.7) * 790, ct = (hash(k * 5.17 + 0.3) - 0.5) * 210, r = 9 + Math.pow(hash(k * 7.3), 1.6) * 38, a0 = hash(k * 1.9) * 360, len = (50 + hash(k * 4.1) * 160) * (hash(k * 8.8) < 0.5 ? 1 : -1), w = 0.18 + hash(k * 3.3) * 0.17;
      const inner = arc(cs, ct, r, a0, a0 + len, 1.5); if (!inner.every(([s, t]) => free(s, t))) continue;
      const tight = hash(k * 6.1) < 0.6;   // the rears on a wider line than the fronts (a slide), or one pair only
      taper(inner, w); taper(arc(cs, ct, r + 1.55, a0 + 3, a0 + len - 3, 1.5), w * 0.95);
      if (tight) { taper(arc(cs, ct, r + 0.4, a0 + 8, a0 + len * 0.8, 1.5), w * 0.6); taper(arc(cs, ct, r + 1.95, a0 + 10, a0 + len * 0.8, 1.5), w * 0.6); }
      nSk++;
    }
    for (let k = 0; k < 9; k++) {   // doughnut knots: a few overlapping small circles in one spot
      const cs = 90 + hash(k * 9.7 + 1) * 700, ct = (hash(k * 4.4 + 2) - 0.5) * 200; if (!free(cs, ct) || !free(cs + 8, ct + 8) || !free(cs - 8, ct - 8)) continue;
      for (let j = 0; j < 4; j++) { const r = 2.6 + hash(k * 3 + j) * 2.2, ox = (hash(k + j * 1.7) - 0.5) * 2.5, oy = (hash(k * 2 + j) - 0.5) * 2.5; ribbon(rubber, arc(cs + ox, ct + oy, r, 0, 330 + hash(j + k) * 60, 0.8), 0.28, 0.016); ribbon(rubber, arc(cs + ox, ct + oy, r + 1.5, 10, 300 + hash(j * 3 + k) * 60, 0.8), 0.26, 0.016); }
      nSk++;
    }
    for (let k = 0; k < 6; k++) { const t0 = (k - 2.5) * 5.5 + (hash(k) - 0.5) * 1.5, L = 8 + hash(k * 3.3) * 16; for (const o of [-0.78, 0.78]) { ribbon(rubber, [[62, t0 + o], [62 + L, t0 + o + (hash(k * 7) - 0.5) * 0.6]], 0.26, 0.016); ribbon(rubber, [[62, t0 + o], [62 + L * 0.45, t0 + o + (hash(k * 7) - 0.5) * 0.27]], 0.28, 0.017); } }   // launch streaks off the line, darkest where they start
    stats.skids = nSk; }
  // ---- the pad's wear: irregular repair patches cut in newer asphalt, sealed paving-lane joints every 6 m, tar snakes
  try { stats.wear = await roadWear(level, A, { s0: 40, s1: 880, edge: false, patches: 9, patchScale: 2.2, snakes: 70, snakeLen: [10, 40], tMax: 116, patchSet: 'asphalt_worn', patchColor: 0xa29f9b, seed: 9 }); } catch (e) { console.warn('[pg] wear failed', e); }   // [artd] patches a shade lighter (they read as a grid of dark slabs)   // [pg2] 9 patches closer to the pad's own tone (26 dark slabs read as a grid)
  // ---- build the decals
  const mask = await A.loadTexSet('paint_line').catch(() => null), am = mask && mask.alphaMap ? mask.alphaMap.clone() : null; if (am) { am.wrapS = am.wrapT = THREE.RepeatWrapping; am.needsUpdate = true; }
  const build = (M, mat, name) => { if (!M.idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(M.uv, 2)); g.setIndex(M.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = DECAL_ORDER; m.name = name; level.root.add(m); };
  const paint = (hex, op) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.62, transparent: true, opacity: op, alphaMap: am, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  build(black, paint(0x16171a, 0.92), 'pg:black'); build(white, paint(0xf4f2ea, 0.96), 'pg:white'); build(yellow, paint(0xf0b820, 0.94), 'pg:yellow'); build(red, paint(0xc42a20, 0.94), 'pg:red'); build(blue, paint(0x2a6ad0, 0.95), 'pg:blue');
  // [artd] rubber laid in streaks along the track (the tread's ribs, uneven pressure), soft at its sides, not a flat black band
  const rubA = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d'), im = g.createImageData(256, 32);
    for (let j = 0; j < 32; j++) { const v = j / 31, side = Math.min(1, Math.sin(v * Math.PI) * 1.6), rib = 0.55 + 0.45 * hash(j * 3.7 + 1); for (let i = 0; i < 256; i++) { const along = 0.6 + 0.4 * Math.sin(i * 0.05 + j * 0.3) * Math.sin(i * 0.013 + 1.3) + (hash(i * 0.71 + j * 13.1) - 0.5) * 0.35, a = Math.max(0, Math.min(1, side * rib * along)), o = (j * 256 + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = a * 255; im.data[o + 3] = 255; } }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.25, 1); return t; })();
  build(rubber, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.5, alphaMap: rubA, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }), 'pg:rubber');
  build(gloss, new THREE.MeshStandardMaterial({ color: 0x0a0b0c, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'pg:wet');
  build(laneL, new THREE.MeshBasicMaterial({ color: 0xfff4e0, transparent: true, opacity: 0.032, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'pg:lanesL');
  build(laneD, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.035, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'pg:lanesD');
  // sealed low-grip skidpad surfaces: polished dark asphalt (the pad's own texture, darker and glossy) with a feathered edge
  if (sealed.length && typeof document !== 'undefined') {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 90, 128, 128, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(0.75, '#ddd'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 900; k++) { const a = hash(k) * 6.283, r = 100 + hash(k * 3.1) * 28; g.fillStyle = 'rgba(0,0,0,' + (0.25 + 0.5 * hash(k * 7)) + ')'; g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1 + hash(k * 5) * 4, 0, 6.283); g.fill(); }
    const fe = new THREE.CanvasTexture(c); fe.channel = 1;
    const aset = await A.loadTexSet('asphalt').catch(() => null); if (aset) for (const t of [aset.map, aset.normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    const pos = [], uv = [], uv1 = [], idx = [];
    for (const [cs, ct, rr] of sealed) { const n = 64, base = pos.length / 3, c0 = W(cs, ct, 0.005); pos.push(...c0); uv.push(c0[0] / 4, c0[2] / 4); uv1.push(0.5, 0.5);
      for (let k = 0; k <= n; k++) { const a = k / n * TAU, p = W(cs + rr * Math.cos(a), ct + rr * Math.sin(a), 0.005); pos.push(...p); uv.push(p[0] / 4, p[2] / 4); uv1.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)); if (k) idx.push(base, base + k + 1, base + k); } }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g2.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2)); g2.setIndex(idx); g2.computeVertexNormals();
    const m = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ map: aset && aset.map, normalMap: aset && aset.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), color: 0x58585a, roughness: 0.3, metalness: 0, envMapIntensity: 0.6, alphaMap: fe, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));   // [pg2] polished, not a blue pond: rougher, less sky in it
    m.receiveShadow = true; m.renderOrder = DECAL_ORDER; m.name = 'pg:sealed'; level.root.add(m); stats.sealed = sealed.length;
  }
  // [pg3] the pad's large-scale variation (pg_edge.js padTone): slab sections in slightly different batches, sealed seams, soft
  // mottling, and old rubber polished into the drill areas (rubberAt: 0..1 near the skidpad and figure-eight rings, the slalom
  // lanes, the drift arc and the drift slaloms' lines)
  { const zigS = PG.zig.map((z) => zigPath(z, 2)), D = PG.drift;
    const ring = (s, t, cs, ct, r, w) => Math.max(0, 1 - Math.abs(Math.hypot(s - cs, t - ct) - r) / w);
    const rubberAt = (s, t) => {
      let v = 0; for (const sk of PG.skid) v = Math.max(v, ring(s, t, sk.s, sk.t, sk.r, 9));
      for (const e of [-1, 1]) v = Math.max(v, ring(s, t, PG.eight.s + e * PG.eight.r, PG.eight.t, PG.eight.r, 6) * 0.8);
      for (const sl of PG.slalom) if (s > sl.s0 - 15 && s < sl.s0 + (sl.n - 1) * sl.step + 15) v = Math.max(v, Math.max(0, 1 - Math.abs(t - sl.t) / 6) * 0.7);
      { const a = Math.atan2(t - D.t, s - D.s) / D2R, aa = a < 0 ? a + 360 : a; if (aa > D.a0 - 10 && aa < D.a1 + 10) v = Math.max(v, ring(s, t, D.s, D.t, D.r, 8) * 0.8); }
      for (const path of zigS) for (const q of path) { const d = Math.hypot(s - q.s, t - q.t); if (d < 7) v = Math.max(v, 1 - d / 7); }
      return v;
    };
    const seamMat = new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.55, alphaMap: am, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
    const pt = padTone(level, { W, s0: 30, s1: 888, half: PG.half - 0.3, rubberAt, seamMat, order: DECAL_ORDER }); stats.padSections = pt.sections; stats.padToneTris = pt.tris; }
  stats.decals = (white.idx.length + yellow.idx.length + red.idx.length + blue.idx.length + rubber.idx.length + gloss.idx.length) / 3;

  // ================================================================ [pg] the venue: on the pad's right-hand side by the start, framing the view
  // (PG.paddock: no drill there). Every building, column, pole and staged prop that stands on the tarmac is a solid where it is drawn.
  const edge = PG.half + (level.def.road.railOffset ?? 22), boxes = [], G0 = (s, t) => (level.terrain ? level.terrain.height(P(s, t).x, P(s, t).z) : y0), solids = level.solids;
  const box = (s, t, up, ls, lt, h, hex, yaw = 0) => { const p = P(s, t); boxes.push([p.x, y0 + up + h / 2, p.z, lt, h, ls, p.h + yaw, hex]); };
  const solidBox = (s, t, ls, lt, yaw = 0) => { const p = P(s, t); solids.push({ x: p.x, z: p.z, hx: lt / 2, hz: ls / 2, yaw: p.h + yaw }); };
  const pole = (s, t, r = 0.25) => { const p = P(s, t); solids.push({ x: p.x, z: p.z, r, rigid: true }); };
  // [pg2] the set pieces are pg_kit.js objects built like the real thing (masts, race control, timing gantry, pit garages and
  // canopy, marshal posts); the buildings that stay simple take its textured materials (board-marked concrete, cladding)
  const KM = await kitMaterials(A), face = (t) => (t > 0 ? Math.PI / 2 : -Math.PI / 2);   // yaw offset that turns a kit's +z toward the pad
  const at = (s, t, yawOff = face(t), up = 0) => { const p = P(s, t); return [p.x, y0 + up, p.z, p.h + yawOff]; };
  const signMesh = (tex, w, h, s, t, up, yawOff, emissive = 0.12) => { if (!tex) return; const p = P(s, t), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: emissive })); m.position.set(p.x, y0 + up, p.z); m.rotation.y = p.h + yawOff; m.name = 'pg:sign'; level.root.add(m); };
  // a point in a kit's own frame (x across, z toward the pad) placed at (s0, t0) facing the pad: back to (s, t)
  const kitST = (s0, t0, x, z) => (t0 > 0 ? [s0 - x, t0 - z] : [s0 + x, t0 + z]);
  // the driving centre: a glazed ground floor with a mullion grid, a white upper floor cantilevered toward the pad with a ribbon
  // window, a thin roof with the centre's name on its fascia, an entrance canopy
  { const s = 80, t = 112, k = new Kit();
    k.box(KM.concDark, 0, 0.12, 0, 47, 0.24, 14); k.box(KM.glass, 0, 2.2, 0, 46, 4.2, 13);
    for (let x = -23; x <= 23.01; x += 1.53) { k.box(KM.trim, x, 2.2, 6.53, 0.09, 4.2, 0.12); } for (let z = -6.5; z <= 6.51; z += 1.63) for (const e of [-1, 1]) k.box(KM.trim, e * 23.03, 2.2, z, 0.12, 4.2, 0.09);
    k.box(KM.trim, 0, 2.75, 6.55, 46, 0.08, 0.14); k.box(KM.dark, 0, 2.6, -0.5, 45, 2.6, 11);   // (the dark interior above bumper height: the glass is the wall)
    k.box(KM.whiteFlat, -2, 6.2, 1.5, 52, 4.0, 18); k.box(KM.glass, -2, 6.15, 10.55, 50, 1.9, 0.1); for (let x = -27; x <= 23.01; x += 1.25) k.box(KM.trim, x, 6.15, 10.62, 0.07, 1.9, 0.08);
    k.box(KM.trim, -2, 5.15, 10.62, 50.2, 0.08, 0.14); k.box(KM.trim, -2, 7.15, 10.62, 50.2, 0.08, 0.14);
    k.box(KM.whiteFlat, -2, 8.375, 2, 56, 0.35, 22); k.box(KM.steel, -2, 8.4, 13.02, 56, 0.6, 0.06);
    for (const x of [-25, -8, 8, 25]) { k.box(KM.steel, -x, 4.1, 10.5, 0.35, 8.2, 0.35); pole(s + x, t - 10.5, 0.25); }
    k.box(KM.whiteFlat, -6, 4.3, 8.8, 6, 0.2, 4.2); for (const e of [-1, 1]) k.box(KM.steel, -6 + e * 2.8, 2.1, 10.7, 0.12, 4.2, 0.12);   // entrance canopy
    stats.centreTris = placeKit(level, k, 'pg:centre', [at(s, t)]);
    signMesh(signTex('DRIVER  TRAINING  CENTER', { w: 2048, h: 120, bg: '#24282d', stripe: '#c42a20', size: 0.78 }), 34, 0.56, ...kitST(s, t, -2, 13.06), 8.4, face(t));
    solidBox(s, t, 46, 13);
  }
  // race control: the glass-fronted tower by the pit entry
  { const s = 118, t = 98; stats.towerTris = placeKit(level, raceControl(KM), 'pg:raceControl', [at(s, t)]);
    signMesh(signTex('RACE  CONTROL', { w: 1024, h: 110, bg: '#24282d', size: 0.86 }), 9.2, 0.5, ...kitST(s, t, 0, 7.08), 16.7, face(t), 0.25);
    signMesh(signTex('PROVING GROUND', { w: 1024, h: 512, bg: '#06080a', fg: '#e8f0ff', stripe: '#c42a20', size: 0.82 }), 4.3, 2.2, ...kitST(s, t, 0, 3.13), 6.6, face(t), 0.5);
    solidBox(s, t, 6.4, 6.4); { const [ss, tt] = kitST(s, t, 4.2, 0.55); solidBox(ss, tt, 1.5, 6.3); }
  }
  // the pit lane: steel canopy on I-beams over the lane, eight garages with roller shutters and box numbers, a concrete pit wall
  // with a debris fence and plain coloured banners (no logos)
  { const s0 = 130, s1 = 200, sm = (s0 + s1) / 2;
    stats.pitTris = placeKit(level, canopy(KM, s1 - s0, 13, 5.2, 11.5), 'pg:canopy', [at(sm, 92.3, -Math.PI / 2)]);
    for (let s = s0; s <= s1; s += 11.5) pole(s, 92.3, 0.22);
    placeKit(level, garages(KM, 8, 8.75, 15, 6), 'pg:garages', [at(sm, 111.5)]);
    for (let k = 0; k < 8; k++) { const gs = s0 + 4.4 + k * 8.75; signMesh(signTex(String(k + 1), { w: 128, h: 128, bg: '#24282d', size: 1 }), 0.9, 0.9, gs, 111.5 - 7.6, 5.4, face(111.5), 0.1); }
    solidBox(sm, 111.5, s1 - s0, 15);   // one box for the block (per-bay boxes made a car pushed inside the block snag between bays)
    const wall = new Kit(), L = s1 - s0 + 2;
    wall.box(KM.conc, 0, 0.55, 0, L, 1.1, 0.4); for (let x = -L / 2; x < L / 2; x += 2) wall.box((Math.round(x / 2) % 2) ? KM.red : KM.whiteFlat, x + 1, 1.12, 0, 2, 0.04, 0.42);   // painted top edge
    for (let x = -L / 2; x <= L / 2 + 0.01; x += 3) { wall.box(KM.galv, x, 2.2, -0.1, 0.07, 2.2, 0.07); } wall.box(KM.galv, 0, 3.28, -0.1, L, 0.05, 0.05); wall.panel(KM.fence, 0, 2.2, -0.1, L, 2.1, 0, 0, [L / 0.2, 2.1 / 0.2]); wall.panel(KM.fence, 0, 2.2, -0.1, L, 2.1, Math.PI, 0, [L / 0.2, 2.1 / 0.2]);
    placeKit(level, wall, 'pg:pitwall', [at(sm + 1, 88)]);
    signMesh(signTex('PIT  LANE', { w: 1024, h: 160, bg: '#f0efe9', fg: '#1b1e22', stripe: '#c42a20', size: 0.9 }), 4.2, 0.66, sm + 1 - L / 2 + 3.5, 88 - 0.21, 0.62, face(88), 0.05);
    signMesh(signTex('60', { w: 256, h: 256, bg: '#ffffff', fg: '#111111', size: 1.2 }), 0.62, 0.62, sm + 1 - L / 2 + 7, 88 - 0.21, 0.62, face(88), 0.05);
    solidBox(sm + 0.5, 88, 72, 0.4);
  }
  // the start / timing gantry over the start straight: lattice towers, a box truss, the board both ways, timing display, start lights
  { const gs = 118, span = 74, H = 7.4;
    stats.gantryTris = placeKit(level, gantry(KM, span, H), 'pg:gantry', [at(gs, 0, Math.PI)]);
    for (const e of [-1, 1]) solidBox(gs, e * span / 2, 2.2, 2.2);
    const tx = signTex('PROVING  GROUND', { w: 2048, h: 200, bg: '#15181c', stripe: '#c42a20', size: 1.3 });
    for (const e of [-1, 1]) { const p = P(gs - e * 0.17, 0); if (tx) { const m = new THREE.Mesh(new THREE.PlaneGeometry(25.6, 2.4), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.45, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.18 })); m.position.set(p.x, y0 + H - 1.25, p.z); m.rotation.y = p.h + (e > 0 ? Math.PI : 0); level.root.add(m); } }
    const clock = signTex('00:58.412', { w: 512, h: 128, bg: '#050505', fg: '#ffb020', font: '700 110px "Courier New", monospace', size: 0.9 });
    signMesh(clock, 4.9, 1.05, gs - 0.19, 17.5, H - 0.75, Math.PI, 0.9);   // (the gantry's own x is +t, its front faces the cars coming from the start)
  }
  // the grandstand on the pad's left by the start: eight concrete tiers with blue seats under a cantilever roof, stairs, a back wall
  { const s0 = 55, s1 = 165, tb = -104, sm = (s0 + s1) / 2, k = new Kit(), L = s1 - s0;
    for (let i = 0; i < 8; i++) { const z = -i * 1.1, up = i * 0.55; k.box(KM.conc, 0, (up + 0.55) / 2, z, L, up + 0.55, 1.1); for (let x = -L / 2 + 0.6; x < L / 2 - 0.4; x += 0.55) k.box(i % 3 ? KM.blue : KM.steel, x + 0.25, up + 0.55 + 0.2, z + 0.25, 0.46, 0.4, 0.42); }
    k.box(KM.conc, 0, 3.75, -9.5, L, 7.5, 0.4); k.box(KM.trim, 0, 7.6, -5, L + 2, 0.3, 11); k.box(KM.white, 0, 7.4, 0.55, L + 2, 0.5, 0.08);
    for (let x = -L / 2; x <= L / 2 + 0.01; x += 20) { k.box(KM.steel, x, 3.75, -9.2, 0.4, 7.5, 0.4); k.beam(KM.steel, [x, 7.2, -9.2], [x, 7.2, 0.5], 0.25, 0.5); }
    for (const x of [-18, 18]) { k.box(KM.concDark, x, 2.2, -4.4, 1.4, 0.3, 9.8, 0, 0.464); for (const e of [-1, 1]) k.beam(KM.galv, [x + e * 0.7, 1.0, 0.2], [x + e * 0.7, 5.4, -8.6], 0.05, 0.05, 6); }
    k.box(KM.whiteFlat, 0, 0.5, 0.6, L, 1.0, 0.25);
    placeKit(level, k, 'pg:grandstand', [at(sm, tb)]);
    solidBox(sm, tb - 4.6, s1 - s0, 10.6);
  }
  // fuel station beyond the wall (plain, no branding)
  { const s = 285, t = edge + 9; box(s, t, 4.6, 14, 9, 0.6, 0xeeeeee); box(s, t - 4.6, 4.3, 14, 0.12, 0.3, 0xc42a20); for (const [ds, dt] of [[-6, -3.5], [6, -3.5], [-6, 3.5], [6, 3.5]]) box(s + ds, t + dt, 0, 0.35, 0.35, 4.6, 0xd0d0d0);
    for (const ds of [-2.5, 2.5]) { box(s + ds, t, 0, 0.9, 0.6, 1.7, 0xf2f2f0); box(s + ds, t - 0.31, 1.0, 0.6, 0.03, 0.4, 0x101214); box(s + ds, t, 0, 1.8, 1.2, 0.15, 0xa0a0a0); } }
  boxesMesh(level, boxes, { name: 'pg:buildings' });
  // staged: the support fleet in the pit lane (two cargo vans, the marshal pickup with its light bar), the safety car, an
  // ambulance by race control and the recovery pickup by the handling loop; cones stacked by the tower, tire piles, water barriers
  const car = (s, t, yaw, hx = 1.2, hz = 3.0, y = y0) => { const p = P(s, t); solids.push({ x: p.x, z: p.z, hx, hz, yaw: p.h + yaw }); return [p.x, y, p.z, p.h + yaw, 1]; };
  stats.vehicles = (await instProp(level, A, 'car_van', [car(143, 98, Math.PI / 2), car(183, 98, Math.PI / 2)], {})) + (await instProp(level, A, 'car_suv', [car(213, 85, 0)], {}))
    + (await instProp(level, A, 'pg_pickup', [car(163, 98, Math.PI / 2, 1.05, 2.92), car(846, -96, Math.PI / 2, 1.05, 2.92)], {})) + (await instProp(level, A, 'pg_ambulance', [car(122.5, 90, 0, 1.2, 3.15)], {}));
  { const bars = [], bar = lightbar(KM); for (const [s, t, yaw, up] of [[213, 85, 0, 1.9], [163, 98, Math.PI / 2, 1.99], [846, -96, Math.PI / 2, 1.99]]) { const p = P(s, t); bars.push([p.x, y0 + up, p.z, p.h + yaw]); }
    placeKit(level, bar, 'pg:lightbars', bars, { instanced: true }); }
  const coneStore = []; for (let k = 0; k < 6; k++) { const s = 108.5 + k * 0.7, t = 84 + (k % 2) * 0.6; pole(s, t, 0.3); for (let j = 0; j < 7; j++) { const p = P(s, t); coneStore.push([p.x, y0 + j * 0.11, p.z, 0, 1]); } }
  stats.coneStore = await instProp(level, A, 'cone', coneStore, {});
  const piles = []; for (let k = 0; k < 14; k++) { const s = 206 + (k % 7) * 0.72, t = 80 + Math.floor(k / 7) * 0.72; pole(s, t, 0.36); const p = P(s, t); piles.push([p.x, y0, p.z, hash(k) * 6.28, 1]); }
  stats.tirePiles = await instProp(level, A, 'tyre_stack_tall', piles, {});
  const wb = []; for (let k = 0; k < 10; k++) { const s = 44 + k * 2.15, p = P(s, 80); solidBox(s, 80, 2.12, 0.52, Math.PI / 2); wb.push([p.x, y0, p.z, p.h + Math.PI / 2, 1]); }
  await instProp(level, A, 'barrier_water_red', wb.filter((_, i) => i % 2 === 0), {}); await instProp(level, A, 'barrier_water_white', wb.filter((_, i) => i % 2 === 1), {});
  // floodlight masts: all of them beyond the tire wall, every 95 m both sides, the venue lit from behind its buildings. [pg3] No
  // mast on the apron or in the run-off, where a car could reach one at speed without a barrier in front of it
  const masts = [];
  for (let s = 70; s < 900; s += 95) for (const e of [-1, 1]) { const p = P(s, e * (edge + 5)); masts.push([p.x, G0(s, e * (edge + 5)), p.z, p.h + face(e)]); }
  stats.mastTris = placeKit(level, floodMast(KM), 'pg:masts', masts, { instanced: true }); stats.masts = masts.length;
  // marshal posts on the run-off by the drills, each a solid
  { const huts = []; for (const [s, e] of [[300, -1], [470, 1], [620, -1], [770, 1]]) { const t = e * (PG.half + 8); huts.push([...at(s, t).slice(0, 1), G0(s, t), ...at(s, t).slice(2)]); solidBox(s, t, 3.0, 2.8); }
    stats.huts = placeKit(level, marshalHut(KM), 'pg:marshal', huts, { instanced: true }); }
  // the braking lane's sprinkler bars: grey pipes along both edges of the wet zone, a nozzle every 2 m
  { const pipes = []; for (const t of [B.t0 - 0.5, B.t1 + 0.5]) { const pa = P((B.wet[0] + B.wet[1]) / 2, t); pipes.push([pa.x, y0 + 0.06, pa.z, 0.12, 0.12, B.wet[1] - B.wet[0], pa.h, 0x6a6e72]); for (let s = B.wet[0]; s <= B.wet[1]; s += 2) { const q = P(s, t); pipes.push([q.x, y0 + 0.16, q.z, 0.06, 0.12, 0.06, q.h, 0x2a2c2e]); } } boxesMesh(level, pipes, { name: 'pg:sprinklers', cast: false }); }
  // flags in front of the driving centre (poles are walls), animated
  const flags = new THREE.Group(); flags.name = 'pg:flags'; level.root.add(flags); const flagMeshes = [];
  const flagCols = [0xd02a20, 0xf0f0ec, 0x1f4aa0, 0xf0c020, 0x228844, 0xf0f0ec, 0xd02a20];
  for (let k = 0; k < 7; k++) {
    const p = P(62 + k * 6, 95), pl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 9, 8), new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 0.8, roughness: 0.3 })); pole(62 + k * 6, 95, 0.2);
    pl.position.set(p.x, y0 + 4.5, p.z); pl.castShadow = true; flags.add(pl);
    const g = new THREE.PlaneGeometry(2.4, 1.5, 12, 4); g.translate(1.2, 0, 0);
    const f = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: flagCols[k], roughness: 0.75, side: THREE.DoubleSide })); f.position.set(p.x, y0 + 8.1, p.z); f.rotation.y = 0.6; f.castShadow = true; flags.add(f); flagMeshes.push(f);
    f.userData.base = Float32Array.from(g.attributes.position.array);
  }
  level.updaters.push((dt, t) => { for (const [i, f] of flagMeshes.entries()) { const P2 = f.geometry.attributes.position, Bb = f.userData.base; for (let v = 0; v < P2.count; v++) { const x = Bb[v * 3]; P2.setZ(v, Math.sin(x * 2.4 - t * 6 - i) * 0.12 * x + Math.sin(x * 5.1 - t * 9) * 0.03 * x); } P2.needsUpdate = true; } });
  // a chain-link fence further out, then a tree line round the facility
  const fence = []; for (let s = 22; s < 898; s += 3.2) for (const e of [-1, 1]) { const p = P(s, e * (edge + 30)); fence.push([p.x, G0(s, e * (edge + 30)) - 0.05, p.z, p.h + Math.PI / 2, 1]); }
  stats.fence = await instProp(level, A, 'fence_chainlink', fence, { chunk: 200, far: 900 });
  // [pg3] the edge beyond the tire wall (pg_edge.js): mown verge and rough grass with a low berm in one draped surface, the
  // perimeter service road, tree lines in clumps
  { const eo = { P, G0, edge }, eg = await edgeGround(level, A, eo); stats.edgeTris = eg.tris; stats.roadTris = await serviceRoad(level, A, eo);
    const tc = await treeClumps(level, A, { ...eo, hAt: eg.hAt }); stats.trees = tc.trees; stats.clumps = tc.clumps; }
  try { stats.farHills = await farHills(level, A, y0); } catch (e) { console.warn('[pg] far hills failed', e); }
}

// [pg] the country round the venue out to ~5 km: rolling farmland hills that continue the baked terrain from its edge (no
// painted strip, no seam), a patchwork of stubble, pasture and plough, hedgerow tree lines along the field edges and a few
// farmsteads. The scene's aerial haze does the rest.
async function farHills(level, A, y0) {
  const T = level.terrain; if (!T) return 0;
  const x0 = T.ox, z0 = T.oz, x1 = T.ox + T.sx, z1 = T.oz + T.sz, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = 5200, cell = 115, n = Math.ceil(2 * R / cell);
  const vn = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, h = (i, j) => hash(i * 157.3 + j * 311.7), sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz); return (h(xi, zi) * (1 - sx) + h(xi + 1, zi) * sx) * (1 - sz) + (h(xi, zi + 1) * (1 - sx) + h(xi + 1, zi + 1) * sx) * sz; };
  const fbm = (x, z) => vn(x, z) * 0.55 + vn(x * 2.1 + 7, z * 2.1) * 0.3 + vn(x * 4.3 + 3, z * 4.3 + 9) * 0.15;
  const outside = (x, z) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  const hAt = (x, z) => { const d = outside(x, z); if (d <= 0) return null; const ex = Math.min(x1 - 2, Math.max(x0 + 2, x)), ez = Math.min(z1 - 2, Math.max(z0 + 2, z)), e = T.height(ex, ez), k = Math.min(1, d / 1400); return e + (fbm(x / 900, z / 900) * 150 - 25) * k * k * (3 - 2 * k) + (fbm(x / 260, z / 260) - 0.5) * 18 * Math.min(1, d / 300); };
  const pos = new Float32Array((n + 1) * (n + 1) * 3), col = new Float32Array((n + 1) * (n + 1) * 3), idx = [], C = new THREE.Color();
  const fields = [0xb8a468, 0xa89a5c, 0x7c8848, 0x8a7a52, 0x6e7a42, 0xc4b07a, 0x96884e];
  const GRASS = new THREE.Color(0x6f7c40);   // [bgv2] ~ the pad's mown grass under this light
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = cx - R + i * cell, z = cz - R + j * cell, h = hAt(x, z), o = (j * (n + 1) + i) * 3;
    pos[o] = x; pos[o + 1] = h === null ? T.height(Math.min(x1 - 1, Math.max(x0 + 1, x)), Math.min(z1 - 1, Math.max(z0 + 1, z))) - 30 : h; pos[o + 2] = z;
    C.set(fields[Math.floor(hash(Math.floor(x / 330) * 13.1 + Math.floor(z / 260) * 7.7) * fields.length)]).multiplyScalar(0.82 + 0.28 * vn(x / 120, z / 120));
    { const od = outside(x, z), k = Math.min(1, Math.max(0, (od - 40) / 520)); C.lerp(GRASS.clone().multiplyScalar(0.9 + 0.2 * vn(x / 90, z / 90)), 1 - k * k * (3 - 2 * k)); }   // [bgv2] the ground's own grass for the first ~500 m out, then the fields (a straight edge of colour ran along the bake's border)
    col[o] = C.r; col[o + 1] = C.g; col[o + 2] = C.b;
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; const cxm = cx - R + (i + 0.5) * cell, czm = cz - R + (j + 0.5) * cell; if (outside(cxm, czm) < -cell) continue; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const gs = await A.loadTexSet('grass_dry').catch(() => null); const uv = new Float32Array((n + 1) * (n + 1) * 2); for (let k = 0; k < uv.length / 2; k++) { uv[k * 2] = pos[k * 3] / 40; uv[k * 2 + 1] = pos[k * 3 + 2] / 40; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (gs) for (const t of [gs.map]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: gs && gs.map, roughness: 1, metalness: 0 })); m.receiveShadow = true; m.name = 'pg:farhills'; m.frustumCulled = false; level.root.add(m);
  // hedgerows: lines of round tree crowns along field edges, and farmsteads (white walls, terracotta roofs) with a few trees
  const tg = new THREE.IcosahedronGeometry(1, 0); tg.translate(0, 1, 0); const tm = new THREE.MeshStandardMaterial({ color: 0x3c4a2c, roughness: 0.95 }), trees = [], farms = [];
  for (let k = 0; k < 420; k++) {
    const a = hash(k * 1.7) * 6.283, d = 300 + hash(k * 2.9) * 3200, sx = cx + Math.cos(a) * (Math.abs(x1 - x0) / 2 + d), sz = cz + Math.sin(a) * (Math.abs(z1 - z0) / 2 + d), dir = hash(k * 4.1) < 0.5 ? 0 : Math.PI / 2, len = 8 + Math.floor(hash(k * 5.3) * 18);
    for (let j = 0; j < len; j++) { const x = sx + Math.cos(dir) * j * 14, z = sz + Math.sin(dir) * j * 14, h = hAt(x, z); if (h === null || hash(k * 9 + j) < 0.15) continue; trees.push([x, h - 0.5, z, 4 + hash(j + k) * 3, 4.5 + hash(j * 3 + k) * 3]); }
    if (k % 18 === 0) { const h = hAt(sx + 40, sz + 40); if (h !== null) farms.push([sx + 40, h, sz + 40, hash(k) * 3]); }
  }
  const im = new THREE.InstancedMesh(tg, tm, trees.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V3 = new THREE.Vector3();
  trees.forEach((t, i) => { M4.compose(V3.set(t[0], t[1], t[2]), Q.identity(), S.set(t[3], t[4], t[3])); im.setMatrixAt(i, M4); }); im.name = 'pg:hedgerows'; level.root.add(im);
  const fb = []; for (const [x, y, z, yaw] of farms) { fb.push([x, y + 3, z, 14, 6, 9, yaw, 0xe8e2d4], [x, y + 6.6, z, 14.6, 1.2, 9.6, yaw, 0xa8523a], [x + 16 * Math.cos(yaw), y + 2.5, z - 16 * Math.sin(yaw), 10, 5, 18, yaw, 0xd8d0c0]); }
  if (fb.length) boxesMesh(level, fb, { name: 'pg:farmsteads', cast: false });
  return trees.length;
}
