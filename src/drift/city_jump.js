// [cjump] NIGHT CITY: the Broken Joint, a jump in the middle of the river viaduct.
// The expansion joint over a pier has failed: the end of the near span has been shoved up into a kicker (a parabolic heave of
// the deck, 1.2 m at the lip, 8.5 degrees), the slab over the joint has fallen out (a 14 m gap: the river street 11 m below),
// and the far span sits a little lower and sags away from the break before it comes back to the deck line. Off the lip the
// car flies the gap from ~70 km/h; at full speed it carries 80-150 m down the bridge. Too slow and it drops through and is
// put back on the approach, rolling (game.js airFrame, the same hole logic as Volcano Island's Fissure Jump).
//
//   sculptBridgeJump(track)       before the terrain bake (MAPS.city.track.post): reshapes the deck's height profile, records
//                                 track.holes (no tarmac, no deck in the gap) and track.jump
//   dressBridgeJump(level, o)     the torn deck faces (asphalt over the concrete slab and the box girder below), rebar, the
//                                 broken finger joint, the parapet stubs, cracks on the heave, chunks on the deck and the
//                                 fallen slab on the street below
//   bridgeJumpRail(s, tr)         true where the parapet is not drawn (across the gap); its collision stays (an invisible wall)
//
// The car flies with game.js's vertical model (MAPS.city.air). The deck's soffit, fascia and bents (city_district.js) and the
// parapet lamps (dress_city.js) follow the sculpted profile and break at the gap.
import * as THREE from 'three';

const RAMP = 20, LIPA = 0.22, GAP = 42, DROP = 2.0, LANDK = 0.1, LANDL = 24, EASE = 12, BACK = 140, DECK = 1.7;   // [isl5] the gap 3x (42 m, was 14): a steeper 12.4 deg kicker (was 8.5), the far span 2 m lower, a longer sagging landing
const H = LIPA * RAMP / 2;   // heave at the lip (1.2 m): y = H * x^2 over the ramp, slope LIPA at the lip
const HUMP = null;   // [cjump] the Hump (a smooth buckled-deck kicker: { at: 56, up: 14, down: 12, h: 0.9 }) is off: the straight's jump is the broken overpass

// height added to the deck at u metres from the foot of the heave (u < 0: before it); null in the gap
export function bridgeJumpProfile(u) {
  if (u <= 0) return 0;
  if (u <= RAMP) { const x = u / RAMP; return H * x * x; }
  if (u < RAMP + GAP) return null;
  let x = u - RAMP - GAP, y = H - DROP;                        // the far span's broken end, 0.45 m above the old deck line
  if (x <= LANDL) return y - LANDK * x;                        // sagging away from the break (the landing)
  y -= LANDK * LANDL; x -= LANDL;
  if (x <= EASE) { const k = x / EASE; return y - LANDK * EASE * (k - k * k / 2); }
  y -= LANDK * EASE / 2; x -= EASE;
  const k = Math.min(1, x / BACK); return y * (1 - k * k * (3 - 2 * k));   // back up to the deck line
}

export function sculptBridgeJump(tr) {
  const J = (tr.tags || []).find((g) => g.seg && g.seg.jump); if (!J) return null;
  const ds = tr.ds, n = tr.n;
  // the gap in the middle of the straight, nudged so no pier bent (every 30 m, city_district.js) stands under it
  let sT = Math.round(((J.s0 + J.s1) / 2 - GAP / 2) / ds) * ds;
  for (let k = 0; k < 12; k++) { const b0 = Math.ceil((sT - 3) / 30) * 30; if (b0 > sT + GAP + 3) break; sT += ds; }
  const iT = Math.round(sT / ds), iR = iT - Math.round(RAMP / ds), iL = iT + Math.round(GAP / ds);
  const iE = Math.min(n - 1, iR + Math.ceil((RAMP + GAP + LANDL + EASE + BACK) / ds));
  const base = Float32Array.from(tr.py);
  for (let i = iR; i <= iE; i++) {
    const u = (i - iR) * ds; let d = bridgeJumpProfile(u);
    if (d === null) { const a = bridgeJumpProfile(RAMP), b = bridgeJumpProfile(RAMP + GAP), f = (u - RAMP) / GAP; d = a + (b - a) * f; }   // (the line across the gap: lookups only)
    tr.py[i] = base[i] + d;
  }
  // where a car that fell through is put back (game.js: 14 m before sR, rolling at 13 m/s): ~110 m before the heave, still on
  // the straight, so the next try can build the speed again
  const sR = Math.max(J.s0 + 20, iR * ds - 170);   // [isl5] further back (was 96 m): the wider gap needs ~105 km/h at the lip
  tr.holes = [{ s0: iT * ds, s1: iL * ds, i0: iT, i1: iL, sR, back: iR * ds - 40 }];
  // [cjump] THE HUMP, earlier on the straight: the deck buckled up over a failed bearing, a smooth kicker with a sharp crest
  // (0.9 m, 7.4 deg on the way up) and a fall back to the deck line. No gap: at any speed it is safe; from ~45 km/h the car
  // leaves the crest (the ground falls away faster than gravity: crest curvature 0.08 /m), at 150-200 km/h it flies 40-90 m,
  // landing on the flat deck well before the Broken Joint's run-up.
  const iH = HUMP ? Math.round((J.s0 + HUMP.at) / ds) : iR, nU = HUMP ? Math.round(HUMP.up / ds) : 0, nD = HUMP ? Math.round(HUMP.down / ds) : 0;
  if (HUMP && iH + nU + nD < iR - 40) {
    const m0 = 2 * HUMP.h / HUMP.up * HUMP.down;
    for (let k = 0; k <= nU + nD; k++) {
      let d; if (k <= nU) { const x = k / nU; d = HUMP.h * x * x; } else { const t = (k - nU) / nD; d = (2 * t ** 3 - 3 * t * t + 1) * HUMP.h + (t ** 3 - 2 * t * t + t) * m0; }
      tr.py[iH + k] = base[iH + k] + d;
    }
    tr.hump = { s0: iH * ds, sC: (iH + nU) * ds, s1: (iH + nU + nD) * ds, h: HUMP.h };
  }
  const b = tr.bounds; if (b) for (let i = Math.min(iR, iH); i <= iE; i++) { b.minY = Math.min(b.minY, tr.py[i]); b.maxY = Math.max(b.maxY, tr.py[i]); }
  tr.jump = { sR: iR * ds, sT: iT * ds, sL: iL * ds, lipY: tr.py[iT], landY: tr.py[iL], angle: LIPA, gap: GAP, landLen: LANDL + EASE };   // [isl5] landLen: the landing slope (game.js landingScore)
  return tr.jump;
}

// the parapet is not drawn across the gap (its collision line stays: an invisible wall a car in the air cannot fly through)
export function bridgeJumpRail(s, tr) { const h = tr.holes && tr.holes[0]; return !!h && tr.jump && s > h.s0 && s < h.s1; }

// ---------------------------------------------------------------------------------------------------------------- dressing
// o: { concrete: THREE texture set (map / normalMap / armMap) or null, rail: railOffset, ground: (x, z) -> street height }
export function dressBridgeJump(level, o = {}) {
  const tr = level.track, road = level.road, Jp = tr.jump, hole = tr.holes && tr.holes[0]; if (!Jp || !road || !hole) return null;
  const grp = new THREE.Group(); grp.name = 'cjump:broken-joint';
  const ds = tr.ds, q = {}, rOff = o.rail ?? 0.3, rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const T = o.concrete || null, ground = o.ground || ((x, z) => (level.terrain ? level.terrain.height(x, z) : tr.py[hole.i0] - 11));
  const M = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Z = new THREE.Vector3(0, 0, 1), C = new THREE.Color();
  const concMat = (hex, extra = {}) => { const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 1, metalness: 0, ...extra }); if (T) { m.map = T.map; m.normalMap = T.normalMap; m.roughnessMap = T.armMap; } return m; };
  // --- the torn faces: one strip of vertices per layer boundary across the full deck width (out to the fascia), torn ragged
  const F = { p: [], c: [], uv: [], i: [] };
  const vtx = (x, y, z, r, g, b, u, v) => { F.p.push(x, y, z); F.c.push(r, g, b); F.uv.push(u, v); return F.p.length / 3 - 1; };
  const quad = (a0, a1, b0, b1, dir) => { if (dir > 0) F.i.push(a0, b0, a1, a1, b0, b1); else F.i.push(a0, a1, b0, a1, b1, b0); };
  const bars = [], plates = [], fingers = [], stubs = [];
  const edge = (i, dir, seed) => {
    const e = road.rw[i] + rOff + 0.7, N = 52, h = tr.head[i], fx = Math.sin(h) * dir, fz = Math.cos(h) * dir, y0 = tr.py[i] + road.lift[i];
    const slope = (tr.py[i - dir] - tr.py[i - 2 * dir]) / ds;   // the deck's grade just behind the edge (into the gap: + up)
    // layer boundaries down the face: road surface, under the asphalt (8 cm), under the deck slab (30 cm), the girder's soffit
    const layers = [[0, 0.075, 0.075, 0.08], [-0.08, 0.075, 0.072, 0.07], [-0.3, 0.42, 0.41, 0.39], [-DECK, 0.36, 0.35, 0.33]];
    const rows = layers.map(() => []), lid = [];
    for (let k = 0; k <= N; k++) {
      const t = -e + 2 * e * k / N, tooth = (rnd(seed + k * 2.9) - 0.5) * (rnd(seed + k * 4.3) < 0.35 ? 0.3 : 0.1);
      const bite = 0.12 + Math.sin(k * 0.37 + seed) * 0.08 + Math.sin(k * 1.31 + seed * 2.1) * 0.04 + tooth;   // the torn line: lobes and teeth, 0-0.35 m past the sample
      road.pt(i, t, 0, q); const sh = 0.82 + 0.3 * rnd(seed + k * 7.7);
      layers.forEach((L, j) => {
        // the slab breaks further out than the girder below it, which crumbled back; the bottom edge is ragged too
        const out = j < 2 ? bite - j * 0.02 : j === 2 ? bite - 0.05 + (rnd(seed + k * 5.3) - 0.5) * 0.3 : bite - 0.35 - rnd(seed + k * 6.1) * 0.5;
        const yy = y0 + L[0] + slope * out + (j === 3 ? (rnd(seed + k * 8.1) - 0.3) * 0.35 : j === 2 ? (rnd(seed + k * 3.7) - 0.5) * 0.08 : 0.004);
        rows[j].push(vtx(q.x + fx * out, yy, q.z + fz * out, L[1] * sh, L[2] * sh, L[3] * sh, t / 2.5, yy / 2.5));
      });
      lid.push(vtx(q.x, y0 + 0.004, q.z, 0.075, 0.075, 0.08, t / 2.5, 0));
    }
    for (let k = 0; k < N; k++) { for (let j = 0; j < 3; j++) quad(rows[j][k], rows[j][k + 1], rows[j + 1][k], rows[j + 1][k + 1], dir); quad(lid[k], lid[k + 1], rows[0][k], rows[0][k + 1], -dir); }
    // the bottom of the girder: close it back to the soffit line under the sample (no view up into the deck)
    const soff = []; for (let k = 0; k <= N; k++) { const t = -e + 2 * e * k / N; road.pt(i, t, 0, q); soff.push(vtx(q.x - fx * 0.02, y0 - DECK, q.z - fz * 0.02, 0.3, 0.29, 0.28, t / 2.5, 0)); }
    for (let k = 0; k < N; k++) quad(rows[3][k], rows[3][k + 1], soff[k], soff[k + 1], dir);
    // the side faces at the fascia: the torn end of the deck seen from the side
    for (const sd of [0, N]) { const a = rows[0][sd], bb = rows[3][sd]; road.pt(i, sd ? e : -e, 0, q); const c0 = vtx(q.x, y0 + 0.06, q.z, 0.36, 0.35, 0.33, 0, 0), c1 = vtx(q.x, y0 - DECK, q.z, 0.3, 0.29, 0.28, 0, 1); F.i.push(c0, a, bb, c0, bb, c1, c0, bb, a, c0, c1, bb); }
    // rebar: the top and bottom mats of the deck slab and the girder's longitudinal bars, snapped at the break and bent
    for (let k = 0; k < 120; k++) {
      const layer = k < 52 ? 0 : k < 96 ? 1 : 2, t = -e + 0.25 + (2 * e - 0.5) * rnd(seed + k * 9.7); road.pt(i, t, 0, q);
      const yb = y0 + (layer === 0 ? -0.12 : layer === 1 ? -0.25 : -0.5 - rnd(seed + k * 1.9) * 1.0), base = layer < 2 ? 0.12 : -0.3;
      const len = (layer === 2 ? 0.2 : 0.3) + rnd(seed + k * 2.3) * (layer === 2 ? 0.5 : 1.2), droop = 0.1 + rnd(seed + k * 4.1) * (layer === 2 ? 0.2 : 0.7);
      bars.push([q.x + fx * base, yb + slope * base, q.z + fz * base, fx, fz, len, droop, (rnd(seed + k * 6.1) - 0.5) * 0.7]);
    }
    // slabs of the deck still hanging off the edge on their rebar, tipped down into the gap
    for (let k = 0; k < 6; k++) {
      if (rnd(seed + k * 5.9) < 0.3) continue; const t = -e + 1 + (2 * e - 2) * (k + rnd(seed + k * 4.7) * 0.6) / 6, w = 0.8 + rnd(seed + k * 3.3) * 1.2, L = 0.7 + rnd(seed + k * 8.1) * 0.8; road.pt(i, t, 0, q);
      const pitch = 0.5 + rnd(seed + k * 6.7) * 0.7, reach = 0.25 + rnd(seed + k) * 0.25;
      plates.push([q.x + fx * (reach + Math.cos(pitch) * L / 2), y0 - 0.2 - Math.sin(pitch) * L / 2, q.z + fz * (reach + Math.cos(pitch) * L / 2), w, 0.3, L, h + (dir > 0 ? 0 : Math.PI), pitch, (rnd(seed + k * 7.3) - 0.5) * 0.4]);
    }
    // the expansion joint's steel: on the heaved side the armored angle torn up off the slab edge, on the far side the finger
    // plate bent down into the gap (a row of steel teeth)
    // (in runs: whole lengths of the plate are gone, the rest bent as one piece with a little scatter tooth to tooth)
    for (let t = -road.rw[i] + 0.2, run = 0, bend = 0; t < road.rw[i] - 0.1; t += 0.16) {
      if (run <= 0) { run = 0.6 + rnd(seed + t * 5.7) * 2.4; bend = rnd(seed + t * 3.1) < 0.35 ? null : rnd(seed + t * 1.9); } run -= 0.16;
      if (bend === null) continue; road.pt(i, t, 0, q);
      const curl = dir > 0 ? -(0.04 + 0.22 * bend + 0.04 * rnd(seed + t * 7.3)) : 0.5 + 0.7 * bend + 0.1 * rnd(seed + t * 1.7);   // pitch: lifted (-) on the heave, hanging (+) on the far side
      fingers.push([q.x - fx * 0.05, y0 - 0.025 + slope * 0.02, q.z - fz * 0.05, 0.06, 0.018, 0.2 + rnd(seed + t * 2.2) * 0.06, h + (dir > 0 ? 0 : Math.PI), curl]);
    }
    // the parapets: a stub of the barrier at each break, its end broken off (a cap in its own profile, then rebar out of it)
    for (const sd of [-1, 1]) { const tb = sd * (road.rw[i] + rOff); road.pt(i, tb, 0, q); stubs.push({ x: q.x, y: y0, z: q.z, ox: q.ox * sd, oz: q.oz * sd, fx, fz }); for (let k = 0; k < 6; k++) { const a = 0.12 + rnd(seed + k * 3.9 + sd) * 0.4, up = 0.15 + rnd(seed + k * 1.3 + sd) * 0.6; bars.push([q.x + q.ox * sd * a - fx * 0.04, y0 + up, q.z + q.oz * sd * a - fz * 0.04, fx, fz, 0.15 + rnd(seed + k + sd) * 0.35, 0.05 + rnd(seed + k * 2.2) * 0.2, (rnd(seed + k * 4.4) - 0.5) * 0.8]); } }
  };
  edge(hole.i0, 1, 11); edge(hole.i1, -1, 37);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(F.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(F.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(F.uv, 2)); g.setIndex(F.i); g.computeVertexNormals();
  const mFace = concMat(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
  const mf = new THREE.Mesh(g, mFace); mf.receiveShadow = true; mf.name = 'cjump:deck-faces'; grp.add(mf);
  // the parapet stubs' broken ends: a cap in the barrier's own profile (road.js 'concrete'), a few centimetres short of the
  // swept barrier's end so the two never share a plane
  {
    const P = [[0, 0], [0.0, 0.08], [0.16, 0.3], [0.2, 0.86], [0.44, 0.86], [0.48, 0.3], [0.64, 0.08], [0.64, 0]], pos = [], idx = [], col = [];
    for (const st of stubs) {
      const b0 = pos.length / 3;
      P.forEach(([o, h], k) => { const jag = k > 1 && k < 6 ? (rnd(st.x + k * 3.3) - 0.5) * 0.12 : 0; pos.push(st.x + st.ox * o - st.fx * (0.02 + jag), st.y + h - (k === 3 || k === 4 ? rnd(st.z + k) * 0.08 : 0), st.z + st.oz * o - st.fz * (0.02 + jag)); col.push(0.44, 0.43, 0.41); });
      for (let k = 1; k < P.length - 1; k++) idx.push(b0, b0 + k, b0 + k + 1);
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); cg.setIndex(idx); cg.computeVertexNormals();
    const cm = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); cm.name = 'cjump:parapet-ends'; grp.add(cm);
  }
  // rebar as bent bars: out of the face, drooping
  const rodG = new THREE.CylinderGeometry(0.011, 0.011, 1, 5, 1, true); rodG.translate(0, 0.5, 0); rodG.rotateX(Math.PI / 2);
  const segs = []; for (const b of bars) { let x = b[0], y = b[1], z = b[2]; const st = 4; for (let k = 0; k < st; k++) { const f = (k + 1) / st, dx = (b[3] + (-b[4]) * b[7]) * b[5] / st, dz = (b[4] + b[3] * b[7]) * b[5] / st, dy = -b[6] * (f * f - (k / st) ** 2); segs.push([x, y, z, x + dx, y + dy, z + dz]); x += dx; y += dy; z += dz; } }
  const rod = new THREE.InstancedMesh(rodG, new THREE.MeshStandardMaterial({ color: 0x5a3422, roughness: 0.65, metalness: 0.55 }), segs.length);
  segs.forEach((s, k) => { A.set(s[0], s[1], s[2]); B.set(s[3], s[4], s[5]); const d = B.clone().sub(A), L = d.length(); Q.setFromUnitVectors(Z, d.normalize()); M.compose(A, Q, S.set(1, 1, L)); rod.setMatrixAt(k, M); });
  rod.name = 'cjump:rebar'; grp.add(rod);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  // the finger joint's steel teeth (rust-brown, worn bright on top)
  const fi = new THREE.InstancedMesh(cube, new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.55, metalness: 0.7 }), fingers.length);
  fingers.forEach((p, k) => { E.set(p[7], p[6], 0); Q.setFromEuler(E); B.set(0, 0, p[5] / 2).applyQuaternion(Q); M.compose(A.set(p[0] + B.x, p[1] + B.y, p[2] + B.z), Q, S.set(p[3], p[4], p[5])); fi.setMatrixAt(k, M); });
  fi.name = 'cjump:finger-joint'; grp.add(fi);
  // the hanging slabs: asphalt on top, the concrete slab under it
  const pi = new THREE.InstancedMesh(cube, concMat(0xffffff), Math.max(1, plates.length * 2)); pi.count = plates.length * 2;
  plates.forEach((p, k) => {
    E.set(p[7], p[6], p[8]); Q.setFromEuler(E);
    B.set(0, p[4] * 0.37, 0).applyQuaternion(Q); M.compose(A.set(p[0] + B.x, p[1] + B.y, p[2] + B.z), Q, S.set(p[3], p[4] * 0.26, p[5])); pi.setMatrixAt(k * 2, M); pi.setColorAt(k * 2, C.setRGB(0.09, 0.09, 0.095));
    B.set(0, -p[4] * 0.13, 0).applyQuaternion(Q); M.compose(A.set(p[0] + B.x, p[1] + B.y, p[2] + B.z), Q, S.set(p[3] * 0.96, p[4] * 0.74, p[5] * 0.95)); pi.setMatrixAt(k * 2 + 1, M); pi.setColorAt(k * 2 + 1, C.setRGB(0.5, 0.49, 0.47));
  });
  pi.name = 'cjump:hanging-slabs'; pi.receiveShadow = true; grp.add(pi);
  // the slab that fell out: broken pieces of deck on the street under the gap (asphalt up on most, one on its side), chunks
  // and dust round them; and loose chunks on the deck by the parapets either side of the break (off the wheel paths)
  const iM = (hole.i0 + hole.i1) >> 1, rwM = road.rw[iM] + rOff + 0.7, deb = [];
  for (let k = 0; k < 7; k++) {
    const al = (rnd(k * 3.1) - 0.5) * GAP * 0.9, t = (rnd(k * 5.3) - 0.5) * 2 * rwM * 0.9, j = Math.min(hole.i1, Math.max(hole.i0, iM + Math.round(al / ds))); road.pt(j, t, 0, q);
    const big = k < 4, w = big ? 3 + rnd(k * 2.7) * 3 : 1 + rnd(k) * 1.4, L = big ? 2.5 + rnd(k * 4.1) * 3 : 0.8 + rnd(k * 1.3) * 1.2, th = big ? 0.38 : 0.3 + rnd(k * 6.6) * 0.4;
    const pitch = (rnd(k * 7.7) - 0.5) * (big ? 0.5 : 1.2), roll = k === 2 ? 1.3 : (rnd(k * 8.8) - 0.5) * 0.4, gy = ground(q.x, q.z);
    deb.push([q.x, gy + th * 0.3 + Math.abs(Math.sin(pitch)) * L * 0.3 + Math.abs(Math.sin(roll)) * w * 0.3, q.z, w, th, L, tr.head[j] + (rnd(k * 9.1) - 0.5) * 0.7, pitch, roll, k]);
  }
  for (let k = 0; k < 46; k++) {
    const al = (rnd(k * 13.1) - 0.5) * (GAP + 8), t = (rnd(k * 15.3) - 0.5) * 2 * (rwM + 3), j = Math.min(road.n - 1, Math.max(0, iM + Math.round(al / ds))); road.pt(j, t, 0, q);
    const sc = 0.2 + Math.pow(rnd(k * 17.7), 2) * 0.9; deb.push([q.x, ground(q.x, q.z) + sc * 0.2, q.z, sc * (1 + rnd(k)), sc * 0.5, sc * (0.7 + rnd(k * 3.3)), rnd(k * 6.1) * 6.28, (rnd(k * 4.4) - 0.5) * 0.8, (rnd(k * 5.5) - 0.5) * 0.8, 9]);
  }
  for (const [i, dir] of [[hole.i0, -1], [hole.i1, 1]]) for (let k = 0; k < 16; k++) {
    const sd = k % 2 ? 1 : -1, t = sd * (road.rw[i] - 0.35 - rnd(k * 3.7 + i) * 0.5), j = Math.max(0, Math.min(road.n - 1, i + dir * (1 + Math.floor(rnd(k * 5.1 + i) * 5)))); road.pt(j, t, 0, q);
    const sc = 0.07 + Math.pow(rnd(k * 9.3 + i), 2) * 0.22; deb.push([q.x, q.y + sc * 0.12, q.z, sc * (1.1 + rnd(k) * 0.6), sc * 0.4, sc * (0.8 + rnd(k * 3.1) * 0.5), rnd(k * 6.1) * 6.28, (rnd(k * 4.4) - 0.5) * 0.3, 0, 9]);
  }
  const di = new THREE.InstancedMesh(cube, concMat(0xffffff), deb.length * 2);
  let nd = 0; for (const d of deb) {
    E.set(d[7], d[6], d[8]); Q.setFromEuler(E);
    if (d[9] < 9) {   // a piece of deck: asphalt course on top of the slab
      B.set(0, d[4] * 0.4, 0).applyQuaternion(Q); M.compose(A.set(d[0] + B.x, d[1] + B.y, d[2] + B.z), Q, S.set(d[3], d[4] * 0.2, d[5])); di.setMatrixAt(nd, M); di.setColorAt(nd++, C.setRGB(0.085, 0.085, 0.09));
      B.set(0, -d[4] * 0.1, 0).applyQuaternion(Q); M.compose(A.set(d[0] + B.x, d[1] + B.y, d[2] + B.z), Q, S.set(d[3] * 0.97, d[4] * 0.8, d[5] * 0.97)); di.setMatrixAt(nd, M); di.setColorAt(nd++, C.setRGB(0.47, 0.46, 0.44));
    } else { M.compose(A.set(d[0], d[1], d[2]), Q, S.set(d[3], d[4], d[5])); di.setMatrixAt(nd, M); di.setColorAt(nd++, C.setRGB(0.4 + rnd(d[0]) * 0.1, 0.39 + rnd(d[0]) * 0.1, 0.37 + rnd(d[0]) * 0.1)); }
  }
  di.count = nd; di.receiveShadow = true; di.name = 'cjump:debris'; grp.add(di);
  // cracks on the heave: thin dark lines, mostly across the deck, two running along it (the slab bent up and split)
  const cr = { p: [], i: [] }, iR = Math.round(Jp.sR / ds), iT = hole.i0;
  const crack = (pts, w) => { for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w, o0 = cr.p.length / 3; cr.p.push(a[0] - nx, a[1], a[2] - nz, a[0] + nx, a[1], a[2] + nz, b[0] - nx, b[1], b[2] - nz, b[0] + nx, b[1], b[2] + nz); cr.i.push(o0, o0 + 2, o0 + 1, o0 + 1, o0 + 2, o0 + 3); } };
  for (let c = 0; c < 8; c++) {
    const i = iR + 2 + Math.floor(rnd(c * 4.4) * (iT - iR - 2)), rw = road.rw[i], pts = [];
    for (let k = 0; k <= 12; k++) { const t = -rw + 2 * rw * k / 12, j = i + Math.round((rnd(c * 17 + k) - 0.5) * 0.9); road.pt(Math.min(iT - 1, Math.max(iR, j)), t, 0, q); const ss = (rnd(c * 31 + k * 1.3) - 0.5) * 0.5, h = tr.head[i]; pts.push([q.x + Math.sin(h) * ss, q.y + 0.012, q.z + Math.cos(h) * ss]); }
    crack(rnd(c * 2.9) < 0.35 ? pts.slice(0, 7 + Math.floor(rnd(c) * 5)) : pts, 0.012 + rnd(c * 1.1) * 0.018);
  }
  for (const t0 of [-0.4, 0.25]) { const pts = []; for (let i = iR + 3; i <= iT; i++) { road.pt(i, road.rw[i] * t0 + (rnd(i * 1.3 + t0) - 0.5) * 0.4, 0, q); pts.push([q.x, q.y + 0.012, q.z]); } crack(pts, 0.014); }
  // and across the far span's broken end, where it dropped
  for (let c = 0; c < 4; c++) { const i = hole.i1 + 1 + Math.floor(rnd(c * 7.4) * 6), rw = road.rw[i], pts = []; for (let k = 0; k <= 10; k++) { road.pt(i, -rw + 2 * rw * k / 10, 0, q); const ss = (rnd(c * 41 + k * 1.7) - 0.5) * 0.4, h = tr.head[i]; pts.push([q.x + Math.sin(h) * ss, q.y + 0.012, q.z + Math.cos(h) * ss]); } crack(pts, 0.012); }
  // the Hump: the slab split across the crest and along the wheel paths where it buckled
  if (tr.hump) { const i0 = Math.round(tr.hump.s0 / ds), iC = Math.round(tr.hump.sC / ds), i1 = Math.round(tr.hump.s1 / ds);
    for (let c = 0; c < 6; c++) { const i = iC - 3 + Math.floor(rnd(c * 5.5 + 3) * 7), rw = road.rw[i], pts = []; for (let k = 0; k <= 12; k++) { road.pt(Math.min(i1, Math.max(i0, i + Math.round((rnd(c * 23 + k) - 0.5) * 0.9))), -rw + 2 * rw * k / 12, 0, q); const ss = (rnd(c * 37 + k * 1.3) - 0.5) * 0.5, h = tr.head[i]; pts.push([q.x + Math.sin(h) * ss, q.y + 0.012, q.z + Math.cos(h) * ss]); } crack(rnd(c * 3.7) < 0.4 ? pts.slice(2 + Math.floor(rnd(c) * 3), 10) : pts, 0.012 + rnd(c * 1.9) * 0.02); }
    for (const t0 of [-0.45, 0.3]) { const pts = []; for (let i = i0 + 2; i <= i1 - 2; i++) { road.pt(i, road.rw[i] * t0 + (rnd(i * 2.3 + t0) - 0.5) * 0.35, 0, q); pts.push([q.x, q.y + 0.012, q.z]); } crack(pts, 0.013); } }
  const cgeo = new THREE.BufferGeometry(); cgeo.setAttribute('position', new THREE.Float32BufferAttribute(cr.p, 3)); cgeo.setIndex(cr.i); cgeo.computeVertexNormals();
  const cmesh = new THREE.Mesh(cgeo, new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); cmesh.name = 'cjump:cracks'; cmesh.receiveShadow = true; grp.add(cmesh);
  level.root.add(grp);
  return { lipS: Math.round(Jp.sT - road.sLine), gap: GAP, lipY: +Jp.lipY.toFixed(2), landY: +Jp.landY.toFixed(2), rebar: segs.length / 4, fingers: fingers.length, debris: nd, hump: tr.hump ? Math.round(tr.hump.sC - road.sLine) : null };
}
