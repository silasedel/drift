// PROVING GROUND: everything painted on and standing round the training pad. [pg]
// Paint is worn (the road's paint_line_mask as an alpha map along every line), the skidpads' discs are glossy as if
// wetted (looks only: the grip is the pad's), rubber lies in rings round the circles and in arcs through the slaloms.
// The handling loop's corners have tire-stack walls (rigid bodies: propphys.js), the exercise names are painted on the
// tarmac in front of each one. Control tower, garages, flags, light masts and a tree line stand beyond the tire wall.
import * as THREE from 'three';
import { frame, hash, boxesMesh, instProp, scatterTrees } from './dress_kit.js';
import { addTireStack } from './propphys.js';
import { PG, LANE_SECTIONS } from './maps_pg.js';
import { roadWear } from './road_decals.js';

const D2R = Math.PI / 180, TAU = Math.PI * 2;

export async function dressPG(level, A) {
  const { tr, P } = frame(level), road = level.road, y0 = tr.y(tr.s0 + 100), stats = level.pgStats = {};
  const W = (s, t, up = 0) => { const p = P(s, t); return [p.x, y0 + up, p.z]; };
  // ---- decal meshes (flat ribbons a few millimetres over the tarmac), one per paint
  const mk = () => ({ pos: [], uv: [], idx: [] }), white = mk(), yellow = mk(), red = mk(), blue = mk(), rubber = mk(), gloss = mk(), black = mk();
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
    disc(gloss, sk.s, sk.t, sk.r + 6, 0.006);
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
    if (tyre && k % 1 === 0) {   // a wall of stacks round the outside, 3 high
      const p0 = off(k, -sd * (half + 3.2)), p1 = off((k + 1) % N, -sd * (half + 3.2));
      for (const f of [0, 0.5]) { const w = P(p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f); addTireStack(level, { x: w.x, y: y0, z: w.z, yaw: hash(k + f) * TAU, n: 3, H: 0.21, part: { geometry: tyre.geometry, material: tyre.material } }); stacks++; }
    }
  }
  // a start box and arrows on the loop's first straight
  { const k = 4, a = off(k, -half), b = off(k, half); ribbon(white, [a, b], 0.6); }
  stats.loopStacks = stacks;
  // ---- painted names in front of each exercise (they read the right way from the start)
  const texts = [['SKIDPAD  R40', PG.skid[0].s - PG.skid[0].r - 10, PG.skid[0].t], ['SKIDPAD  R25', PG.skid[1].s - PG.skid[1].r - 10, PG.skid[1].t], ['R15', PG.skid[2].s - PG.skid[2].r - 8, PG.skid[2].t],
    ['FIGURE  8', PG.eight.s - 2 * PG.eight.r - 9, PG.eight.t], ['SLALOM  18 M', PG.slalom[0].s0 - 40, PG.slalom[0].t], ['SLALOM  12 M', PG.slalom[1].s0 - 40, PG.slalom[1].t],
    ['GYMKHANA', G.s0 - 9, (G.t0 + G.t1) / 2], ['DRIFT LINE', D.s + D.r * Math.cos(D.a0 * D2R) - 16, D.t + D.r * Math.sin(D.a0 * D2R)], ['HANDLING LOOP', PG.loop[0][0] - 14, PG.loop[0][1] + 20],
    ['CIRCLE  R30', PG.circle.s - PG.circle.r - 10, PG.circle.t], ['LANE CHANGE', PG.lane.s0 - 14, PG.lane.t + 1.8], ['BRAKE', PG.brake.wet[0] - 80, (PG.brake.t0 + PG.brake.t1) / 2]];
  // road-marking lettering: drawn tall (stretched 2.6x along the direction of travel, so it reads from a low driver's eye),
  // worn by traffic: speckled, streaked and chipped where the wheels run
  if (typeof document !== 'undefined') for (const [txt, s, t] of texts) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const g = c.getContext('2d');
    g.save(); g.scale(1, 2.6); g.fillStyle = '#f2f0e8'; g.font = '900 130px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 512, 77); g.restore();
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 2600; k++) { const x = hash(k * 1.3 + s) * 1024, y = hash(k * 2.7 + t) * 400, r = 0.6 + hash(k * 5.1) * 2.8; g.globalAlpha = 0.35 + 0.6 * hash(k * 7.7); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    for (let k = 0; k < 40; k++) { const x = (hash(k * 3.3 + s) < 0.5 ? 300 : 700) + (hash(k * 9.1) - 0.5) * 160; g.globalAlpha = 0.25 + 0.3 * hash(k); g.fillRect(x, 0, 2 + hash(k * 4.4) * 10, 400); }   // wheel-track wear
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 16; const p = P(s, t), len = 2.6 * txt.length / 1.9 + 3;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, len * 400 / 1024), new THREE.MeshStandardMaterial({ map: tx, transparent: true, opacity: 0.92, depthWrite: false, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.set(-Math.PI / 2, 0, -p.h + Math.PI); m.position.set(p.x, y0 + 0.014, p.z); m.renderOrder = 1; m.receiveShadow = true; m.name = "pg:text"; level.root.add(m);
  }
  // ---- general wear: old skid pairs and donut marks over the open tarmac
  for (let k = 0; k < 40; k++) { const s = 90 + hash(k * 3.1) * 700, t = (hash(k * 5.7) - 0.5) * 220, a = hash(k * 1.3) * 360, r = 6 + hash(k * 2.9) * 20, l = 40 + hash(k * 4.4) * 120; ribbon(rubber, arc(s, t, r, a, a + l, 1.5), 0.3, 0.016); ribbon(rubber, arc(s, t, r + 1.5, a, a + l - 4, 1.5), 0.3, 0.016); }
  // ---- [pg] new drills: the constant-radius circle, the lane change, the braking lane with its wetted zone
  const C = PG.circle; ribbon(white, arc(C.s, C.t, C.r, 0, 360, 2), 0.45); dashed(yellow, arc(C.s, C.t, C.r - 3, 0, 360, 2), 0.18, 2, 3); rubberRing(C.s, C.t, C.r - 1.2, 211);
  for (const [ls0, ls1, lt, w] of LANE_SECTIONS) { ribbon(white, [[ls0, lt - w / 2 - 0.3], [ls1, lt - w / 2 - 0.3]], 0.15); ribbon(white, [[ls0, lt + w / 2 + 0.3], [ls1, lt + w / 2 + 0.3]], 0.15); }
  ribbon(white, [[PG.lane.s0 - 2, PG.lane.t - 2.5], [PG.lane.s0 - 2, PG.lane.t + 2.5]], 0.5);
  { const pts = []; for (let s = PG.lane.s0 - 10; s <= PG.lane.s0 + 70; s += 1) { const u = s - PG.lane.s0, off = u < 15 ? 0 : u < 28.5 ? 3.6 * (0.5 - 0.5 * Math.cos((u - 15) / 13.5 * Math.PI)) : u < 39.5 ? 3.6 : u < 52 ? 3.6 * (0.5 + 0.5 * Math.cos((u - 39.5) / 12.5 * Math.PI)) : 0; pts.push([s, PG.lane.t + off]); } for (const o of [-0.78, 0.78]) ribbon(rubber, pts.map(([s, t]) => [s, t + o]), 0.26, 0.016); }
  const B = PG.brake;
  ribbon(white, [[B.s0, B.t0], [B.s1, B.t0]], 0.25); ribbon(white, [[B.s0, B.t1], [B.s1, B.t1]], 0.25);
  for (let s = B.wet[0] - 60; s <= B.wet[0]; s += 20) ribbon(yellow, [[s, B.t0 + 0.6], [s, B.t1 - 0.6]], 0.35);   // distance bars before the braking point
  fill(gloss, B.wet[0], B.t0, B.wet[1], B.t1, 0.006); rect(red, B.wet[0], B.t0 + 0.4, B.wet[0] + 1.2, B.t1 - 0.4, 0.3);
  for (let k = 0; k < 8; k++) { const s = B.wet[0] + 8 + k * 9; for (const o of [-0.78, 0.78]) ribbon(rubber, [[s, (B.t0 + B.t1) / 2 + o], [s + 14 + hash(k) * 10, (B.t0 + B.t1) / 2 + o + (hash(k * 3) - 0.5) * 0.6]], 0.3, 0.016); }   // locked-wheel streaks
  // ---- the pad's wear: irregular repair patches cut in newer asphalt, sealed paving-lane joints every 6 m, tar snakes
  try { stats.wear = await roadWear(level, A, { s0: 40, s1: 880, edge: false, patches: 150, snakes: 520, tMax: 116, joints: Array.from({ length: 39 }, (_, k) => -114 + k * 6), patchSet: 'asphalt_worn', patchColor: 0x6e6c6a, seed: 9 }); } catch (e) { console.warn('[pg] wear failed', e); }
  // ---- build the decals
  const mask = await A.loadTexSet('paint_line').catch(() => null), am = mask && mask.alphaMap ? mask.alphaMap.clone() : null; if (am) { am.wrapS = am.wrapT = THREE.RepeatWrapping; am.needsUpdate = true; }
  const build = (M, mat, name) => { if (!M.idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(M.uv, 2)); g.setIndex(M.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; m.name = name; level.root.add(m); };
  const paint = (hex, op) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.62, transparent: true, opacity: op, alphaMap: am, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  build(white, paint(0xf4f2ea, 0.96), 'pg:white'); build(yellow, paint(0xf0b820, 0.94), 'pg:yellow'); build(red, paint(0xc42a20, 0.94), 'pg:red'); build(blue, paint(0x2a6ad0, 0.95), 'pg:blue');
  build(rubber, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.36, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }), 'pg:rubber');
  build(gloss, new THREE.MeshStandardMaterial({ color: 0x0a0b0c, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'pg:wet');
  stats.decals = (white.idx.length + yellow.idx.length + red.idx.length + blue.idx.length + rubber.idx.length + gloss.idx.length) / 3;

  // ================================================================ the venue beyond the tire wall
  const edge = PG.half + (level.def.road.railOffset ?? 22), boxes = [], G0 = (s, t) => (level.terrain ? level.terrain.height(P(s, t).x, P(s, t).z) : y0);
  const box = (s, t, up, ls, lt, h, hex, yaw = 0) => { const p = P(s, t); boxes.push([p.x, y0 + up + h / 2, p.z, lt, h, ls, p.h + yaw, hex]); };
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c2630, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.4 }), glassBoxes = [];
  const gbox = (s, t, up, ls, lt, h) => { const p = P(s, t); glassBoxes.push([p.x, y0 + up + h / 2, p.z, lt, h, ls, p.h, 0xffffff]); };
  // the driving centre: glazed ground floor, a white cantilevered upper floor with a ribbon window, a thin steel roof that overhangs
  { const s = 100, t = edge + 15;
    gbox(s, t, 0, 46, 13, 4.2); for (let k = 0; k <= 12; k++) box(s - 23 + k * 46 / 12, t - 6.55, 0, 0.18, 0.18, 4.2, 0x9aa0a6);
    box(s + 2, t - 1.5, 4.2, 52, 18, 4.0, 0xeceae6); gbox(s + 2, t - 10.55, 5.2, 50, 0.1, 1.9); box(s + 2, t - 2, 8.2, 56, 22, 0.35, 0x8a9096);
    for (const ds of [-25, -8, 8, 25]) box(s + ds, t - 10.5, 0, 0.35, 0.35, 8.2, 0x8a9096);   // the canopy columns at the cantilever's edge
    // the timing tower: slim concrete shaft, glazed cab, a dark display panel facing the pad
    const ts = 150; box(ts, edge + 9, 0, 4, 4, 15, 0xd4d2cc); gbox(ts, edge + 9, 15, 5.4, 5.4, 3.0); box(ts, edge + 9, 18, 6, 6, 0.4, 0x8a9096); box(ts, edge + 6.85, 9, 3.6, 0.15, 4.8, 0x101214);
  }
  // covered pit lane: a long steel roof on columns, team garages behind it, the pit wall with plain coloured banners (no logos)
  { const s0 = 170, s1 = 262, t0 = edge + 3, t1 = edge + 15;
    box((s0 + s1) / 2, (t0 + t1) / 2, 5.2, s1 - s0, t1 - t0 + 1, 0.35, 0x9aa2aa); for (let s = s0; s <= s1; s += 11.5) box(s, t0 + 0.3, 0, 0.3, 0.3, 5.2, 0x7a8288);
    for (let k = 0; k < 8; k++) { const gs = s0 + 6 + k * 11.5; box(gs, t1 + 6, 0, 11.2, 12, 6, 0xd6d8da); box(gs, t1 - 0.05, 0.2, 9, 0.3, 4.4, k % 2 ? 0x5c6872 : 0x46525c); }
    for (let k = 0; k < 15; k++) { const s = s0 + 3 + k * 6; box(s, edge + 1.2, 0, 5.6, 0.25, 1.1, 0xb8bcc0); box(s, edge + 1.05, 0.15, 5.4, 0.06, 0.8, [0x1f4aa0, 0xd02a20, 0xf0f0ec, 0x222428][k % 4]); }
  }
  // fuel station: canopy on four columns, two pumps (plain, no branding)
  { const s = 285, t = edge + 9; box(s, t, 4.6, 14, 9, 0.6, 0xeeeeee); box(s, t - 4.6, 4.3, 14, 0.12, 0.3, 0xc42a20); for (const [ds, dt] of [[-6, -3.5], [6, -3.5], [-6, 3.5], [6, 3.5]]) box(s + ds, t + dt, 0, 0.35, 0.35, 4.6, 0xd0d0d0);
    for (const ds of [-2.5, 2.5]) { box(s + ds, t, 0, 0.9, 0.6, 1.7, 0xf2f2f0); box(s + ds, t - 0.31, 1.0, 0.6, 0.03, 0.4, 0x101214); box(s + ds, t, 0, 1.8, 1.2, 0.15, 0xa0a0a0); } }
  // grandstand across the pad: eight tiers of seats under a cantilever roof, stairs, a back wall
  { const s0 = 190, s1 = 290, tb = -(edge + 6);
    for (let k = 0; k < 8; k++) { const t = tb - k * 1.1, up = k * 0.55; box((s0 + s1) / 2, t, 0, s1 - s0, 1.1, up + 0.55, 0xb8b8b4); box((s0 + s1) / 2, t + 0.25, up + 0.55, s1 - s0 - 0.4, 0.45, 0.42, k % 3 ? 0x2a5aa8 : 0x1f4a8a); }
    box((s0 + s1) / 2, tb - 9.5, 0, s1 - s0, 0.4, 7.5, 0xc8c8c4); box((s0 + s1) / 2, tb - 5, 7.5, s1 - s0 + 2, 11, 0.3, 0x9aa2aa);
    for (let s = s0; s <= s1; s += 20) box(s, tb - 9.2, 0, 0.4, 0.4, 7.5, 0x7a8288);
    for (const s of [s0 + 33, s0 + 66]) box(s, tb - 4.4, 0, 1.4, 8.8, 0.3, 0x9a9a96); }
  boxesMesh(level, boxes, { name: 'pg:buildings' });
  if (glassBoxes.length) boxesMesh(level, glassBoxes, { name: 'pg:glass', material: glass });
  // parked support and safety vehicles, cone storage, tire piles, water barriers by the pits
  const tint = (name, list) => instProp(level, A, name, list, {});
  const car = (s, t, yaw) => { const p = P(s, t); return [p.x, y0, p.z, p.h + yaw, 1]; };
  stats.vehicles = (await tint('car_van', [car(176, edge + 9, 0.1), car(199, edge + 9, -0.05), car(222, edge + 9, 0.08)])) + (await tint('car_suv', [car(245, edge + 9, 0), car(258, edge + 6, Math.PI / 2)])) + (await tint('car_sedan', [car(128, edge + 30, Math.PI / 2), car(134, edge + 30, Math.PI / 2), car(140, edge + 30, Math.PI / 2)]));
  { const lb = []; for (const [s, t, yw] of [[245, edge + 9, 0], [258, edge + 6, Math.PI / 2]]) { const p = P(s, t); lb.push([p.x, y0 + 1.98, p.z, 1.3, 0.12, 0.3, p.h + yw + Math.PI / 2, 0xf0a020]); } boxesMesh(level, lb, { name: 'pg:lightbars' }); }
  const coneStore = []; for (let k = 0; k < 6; k++) for (let j = 0; j < 7; j++) { const p = P(266 + k * 0.6, edge + 4 + (k % 2) * 0.5); coneStore.push([p.x, y0 + j * 0.11, p.z, 0, 1]); }
  stats.coneStore = await instProp(level, A, 'cone', coneStore, {});
  const piles = []; for (let k = 0; k < 14; k++) { const p = P(300 + (k % 7) * 0.72, edge + 4 + Math.floor(k / 7) * 0.72); piles.push([p.x, y0, p.z, hash(k) * 6.28, 1]); }
  stats.tirePiles = await instProp(level, A, 'tyre_stack_tall', piles, {});
  const wb = []; for (let k = 0; k < 10; k++) { const p = P(310 + k * 2.15, edge + 2); wb.push([p.x, y0, p.z, p.h + Math.PI / 2, 1]); }
  await instProp(level, A, 'barrier_water_red', wb.filter((_, i) => i % 2 === 0), {}); await instProp(level, A, 'barrier_water_white', wb.filter((_, i) => i % 2 === 1), {});
  // the braking lane's sprinkler bars: grey pipes along both edges of the wet zone, a nozzle every 2 m
  { const pipes = []; for (const t of [B.t0 - 0.5, B.t1 + 0.5]) { const pa = P((B.wet[0] + B.wet[1]) / 2, t); pipes.push([pa.x, y0 + 0.06, pa.z, 0.12, 0.12, B.wet[1] - B.wet[0], pa.h, 0x6a6e72]); for (let s = B.wet[0]; s <= B.wet[1]; s += 2) { const q = P(s, t); pipes.push([q.x, y0 + 0.16, q.z, 0.06, 0.12, 0.06, q.h, 0x2a2c2e]); } } boxesMesh(level, pipes, { name: 'pg:sprinklers', cast: false }); }

  // flags on poles along the tower apron, animated
  const flags = new THREE.Group(); flags.name = 'pg:flags'; level.root.add(flags); const flagMeshes = [];
  const flagCols = [0xd02a20, 0xf0f0ec, 0x1f4aa0, 0xf0c020, 0x228844];
  for (let k = 0; k < 5; k++) {
    const p = P(96 + k * 6, edge + 4), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 9, 8), new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 0.8, roughness: 0.3 }));
    pole.position.set(p.x, y0 + 4.5, p.z); pole.castShadow = true; flags.add(pole);
    const g = new THREE.PlaneGeometry(2.4, 1.5, 12, 4); g.translate(1.2, 0, 0);
    const f = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: flagCols[k], roughness: 0.75, side: THREE.DoubleSide })); f.position.set(p.x, y0 + 8.1, p.z); f.rotation.y = 0.6; f.castShadow = true; flags.add(f); flagMeshes.push(f);
    f.userData.base = Float32Array.from(g.attributes.position.array);
  }
  level.updaters.push((dt, t) => { for (const [i, f] of flagMeshes.entries()) { const P2 = f.geometry.attributes.position, B = f.userData.base; for (let v = 0; v < P2.count; v++) { const x = B[v * 3]; P2.setZ(v, Math.sin(x * 2.4 - t * 6 - i) * 0.12 * x + Math.sin(x * 5.1 - t * 9) * 0.03 * x); } P2.needsUpdate = true; } });
  // light masts round the pad, outside the tire wall
  const masts = []; for (let s = 70; s < 830; s += 95) for (const e of [-1, 1]) { if (e > 0 && s > 60 && s < 320) continue; if (e < 0 && s > 180 && s < 300) continue; const p = P(s, e * (edge + 5)); masts.push([p.x, y0, p.z, p.h + (e > 0 ? Math.PI : 0), 1]); }
  stats.masts = await instProp(level, A, 'light_mast', masts, { cast: true });
  // a chain-link fence further out, then a tree line round the facility
  const fence = []; for (let s = 40; s < 850; s += 3.2) for (const e of [-1, 1]) { const p = P(s, e * (edge + 30)); fence.push([p.x, G0(s, e * (edge + 30)) - 0.05, p.z, p.h + Math.PI / 2, 1]); }
  stats.fence = await instProp(level, A, 'fence_chainlink', fence, { chunk: 200, far: 900 });
  // landscaped berms beyond the fence both sides: grassed earth mounds (3.4 m), trees along their crests
  { const gs = await A.loadTexSet('grass').catch(() => null); if (gs) for (const t of [gs.map, gs.normalMap]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const prof = [[0, 0], [3, 1.4], [6, 3.0], [9, 3.4], [12, 3.0], [15, 1.4], [18, -0.2]], pos = [], uv = [], idx = []; let n = 0;
    for (const e of [-1, 1]) { const base = n; let rows = 0;
      for (let s = 20; s <= 880; s += 4, rows++) for (const [o, hgt] of prof) { const t = e * (edge + 36 + o), p = P(s, t); pos.push(p.x, G0(s, t) + hgt - 0.15, p.z); uv.push(t / 3, s / 3); n++; }
      const C = prof.length; for (let r = 0; r < rows - 1; r++) for (let c = 0; c < C - 1; c++) { const a0 = base + r * C + c, b0 = a0 + C; if (e > 0) idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); else idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: gs && gs.map, normalMap: gs && gs.normalMap, color: 0xc8d4a8, roughness: 0.95, side: THREE.DoubleSide })); m.receiveShadow = true; m.castShadow = true; m.name = 'pg:berms'; level.root.add(m);
    const crest = []; for (let s = 30; s < 870; s += 9) for (const e of [-1, 1]) { if (hash(s * 0.7 + e) < 0.35) continue; const t = e * (edge + 45 + (hash(s + e) - 0.5) * 4), p = P(s, t); crest.push([p.x, G0(s, t) + 3.1, p.z, hash(s) * 6.28, 0.6 + hash(s * 3 + e) * 0.4]); }
    stats.bermTrees = await instProp(level, A, 'oak_big', crest.filter((_, i) => i % 3 !== 2), { chunk: 250, far: 1500 }) + await instProp(level, A, 'pine_b', crest.filter((_, i) => i % 3 === 2), { chunk: 250, far: 1500 }); }
  stats.trees = await scatterTrees(level, A, [['oak_big', 0.7, 1.1], ['oak', 0.8, 1.2], ['pine_b', 0.5, 0.8]], { step: 22, chance: 0.75, tMin: 75, tMax: 260, far: 1500 });
}
