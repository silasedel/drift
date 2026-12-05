// PROVING GROUND: everything painted on and standing round the training pad. [pg]
// Paint is worn (the road's paint_line_mask as an alpha map along every line), the skidpads' discs are glossy as if
// wetted (looks only: the grip is the pad's), rubber lies in rings round the circles and in arcs through the slaloms.
// The handling loop's corners have tire-stack walls (rigid bodies: propphys.js), the exercise names are painted on the
// tarmac in front of each one. Control tower, garages, flags, light masts and a tree line stand beyond the tire wall.
import * as THREE from 'three';
import { frame, hash, boxesMesh, instProp, scatterTrees } from './dress_kit.js';
import { addTireStack } from './propphys.js';
import { PG } from './maps_pg.js';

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
    ['GYMKHANA', G.s0 - 9, (G.t0 + G.t1) / 2], ['DRIFT LINE', D.s + D.r * Math.cos(D.a0 * D2R) - 16, D.t + D.r * Math.sin(D.a0 * D2R)], ['HANDLING LOOP', PG.loop[0][0] - 14, PG.loop[0][1] + 20]];
  if (typeof document !== 'undefined') for (const [txt, s, t] of texts) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#e8e6de'; g.font = '900 120px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 512, 86);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const p = P(s, t), len = 3.2 * txt.length / 1.9 + 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, len * 160 / 1024), new THREE.MeshStandardMaterial({ map: tx, transparent: true, opacity: 0.78, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.set(-Math.PI / 2, 0, -p.h + Math.PI / 2); m.position.set(p.x, y0 + 0.014, p.z); m.renderOrder = 1; m.receiveShadow = true; m.name = 'pg:text'; level.root.add(m);
  }
  // ---- general wear: old skid pairs and donut marks over the open tarmac
  for (let k = 0; k < 40; k++) { const s = 90 + hash(k * 3.1) * 700, t = (hash(k * 5.7) - 0.5) * 220, a = hash(k * 1.3) * 360, r = 6 + hash(k * 2.9) * 20, l = 40 + hash(k * 4.4) * 120; ribbon(rubber, arc(s, t, r, a, a + l, 1.5), 0.3, 0.016); ribbon(rubber, arc(s, t, r + 1.5, a, a + l - 4, 1.5), 0.3, 0.016); }
  // ---- repairs: patches of newer, darker asphalt (sealed cracks run along their edges)
  for (let k = 0; k < 70; k++) { const s = 70 + hash(k * 9.1) * 760, t = (hash(k * 2.3) - 0.5) * 230, ls = 3 + hash(k * 1.7) * 14, lt = 2 + hash(k * 3.9) * 6; fill(black, s, t, s + ls, t + lt, 0.004); }
  // ---- build the decals
  const mask = await A.loadTexSet('paint_line').catch(() => null), am = mask && mask.alphaMap ? mask.alphaMap.clone() : null; if (am) { am.wrapS = am.wrapT = THREE.RepeatWrapping; am.needsUpdate = true; }
  const build = (M, mat, name) => { if (!M.idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(M.uv, 2)); g.setIndex(M.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; m.name = name; level.root.add(m); };
  const paint = (hex, op) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, transparent: true, opacity: op, alphaMap: am, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  build(white, paint(0xe4e2da, 0.85), 'pg:white'); build(yellow, paint(0xd8a828, 0.82), 'pg:yellow'); build(red, paint(0xb02a22, 0.82), 'pg:red'); build(blue, paint(0x2a64b8, 0.85), 'pg:blue');
  build(rubber, new THREE.MeshBasicMaterial({ color: 0x060606, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }), 'pg:rubber');
  build(gloss, new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'pg:wet');
  build(black, new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.75, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'pg:patches');
  stats.decals = (white.idx.length + yellow.idx.length + red.idx.length + blue.idx.length + rubber.idx.length + gloss.idx.length) / 3;

  // ---- the facility beyond the tire wall (right side, t > 0): control tower, garages, flags, light masts, trees
  const edge = PG.half + (level.def.road.railOffset ?? 22), boxes = [];
  const box = (s, t, up, ls, lt, h, hex, yaw = 0) => { const p = P(s, t); boxes.push([p.x, y0 + up + h / 2, p.z, lt, h, ls, p.h + yaw, hex]); };
  { const s = 120, t = edge + 16;   // control tower: concrete core, glazed cab, roof, antenna
    box(s, t, 0, 8, 8, 12, 0xc8c6c0); box(s, t, 12, 10.5, 10.5, 0.5, 0x8c8a86); box(s, t, 12.5, 9.6, 9.6, 3.4, 0x26323a); box(s, t, 15.9, 11, 11, 0.6, 0x8c8a86); box(s, t, 16.5, 0.2, 0.2, 6, 0xb03020);
    box(s + 14, t + 2, 0, 18, 12, 4.2, 0xd8d6d0); box(s + 14, t - 4.2, 0, 18, 0.2, 2.2, 0x2a3640);   // the office block and its window band
    for (let k = 0; k < 6; k++) { const gs = 160 + k * 15; box(gs, edge + 14, 0, 14, 12, 6, 0xbfc2c4); box(gs, edge + 7.9, 0.2, 11, 0.3, 4.6, k % 2 ? 0x5a6670 : 0x44505a); }   // garages, roller doors toward the pad
  }
  boxesMesh(level, boxes, { name: 'pg:buildings' });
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
  const masts = []; for (let s = 70; s < 830; s += 95) for (const e of [-1, 1]) { const p = P(s, e * (edge + 5)); masts.push([p.x, y0, p.z, p.h + (e > 0 ? Math.PI : 0), 1]); }
  stats.masts = await instProp(level, A, 'light_mast', masts, { cast: true });
  // a chain-link fence further out, then a tree line round the facility
  const fence = []; for (let s = 40; s < 850; s += 3.2) for (const e of [-1, 1]) { const p = P(s, e * (edge + 30)); fence.push([p.x, y0, p.z, p.h + Math.PI / 2, 1]); }
  stats.fence = await instProp(level, A, 'fence_chainlink', fence, { chunk: 200, far: 900 });
  stats.trees = await scatterTrees(level, A, [['oak_big', 0.7, 1.1], ['oak', 0.8, 1.2], ['pine_b', 0.5, 0.8]], { step: 22, chance: 0.75, tMin: 60, tMax: 220, far: 1200 });
}
