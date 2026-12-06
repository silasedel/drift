// [karstv6] Karst Peaks' overhangs (the user: "even an overhang"): where the verge plan (karst_terrain.js karstVerge) puts an
// 'over' zone, the road runs under a roof of quartzite, the way the Guoliang and Tianmen roads are cut under the rock. A
// heightmap cannot lean out, so the terrain only opens a 3 m alcove at road level there (its back wall steep); this
// module lays the roof over it: a swept rock shell from under the road's level up the alcove's back wall, along a dark
// undercut, out to a lip and back up the outer face into the cliff. [karstv7] Made dramatic: the lip juts out over the
// inside lane to about the centre line, 5.4-6.8 m up, the undercut domed to ~8 m, 5 m of headroom anywhere a car can be;
// ferns hang from the lip. The cross-section is measured from the baked ground at every metre (the alcove's back wall
// wherever it actually stands), shrinks into the wall at both ends, and is broken up in blocks, lumps and a wandering lip.
// The car meets the back wall's colliders under the roof; nothing it can reach is mesh-only.
import * as THREE from 'three';
import { fbm2 } from './karst_terrain.js';

const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// zones: the plan's { side, s0, s1, kind: 'over' }; K: the plan (rows, ds); T: the terrain (height); returns { mesh, keep(x, z) }
export function karstOverhangs(level, K, mat) {
  const tr = level.track, T = level.terrain, zones = K.zones.filter((z) => z.kind === 'over');
  if (!zones.length) return null;   // (built below; zones without a wall to hang from are skipped)
  const P = [], C = [], I = [], segs = [], plants = []; let built = 0, skipped = 0, ncol = 0;
  const rwAt = (s) => tr.val('rw', s);
  const benchAt = (side, s) => { const row = K.rows[side > 0 ? 1 : 0], f = Math.min(K.n - 1.001, Math.max(0, s / K.ds)), i = Math.floor(f), u = f - i; return row[i * 4] * (1 - u) + row[(i + 1) * 4] * u; };
  for (const zn of zones) {
    const sd = zn.side, sA = zn.s0 - 10, sB = zn.s1 + 10, rows = [], zsegs = [], zcol = [], zplants = []; let miss = 0, tot = 0;
    for (let s = sA; s <= sB; s += 1) {
      const x0 = tr.x(s), z0 = tr.z(s), y0 = tr.y(s), h = tr.heading(s), lx = -Math.cos(h) * sd, lz = Math.sin(h) * sd, rw = rwAt(s);
      // the alcove's back wall: where the ground first stands 1 m over the road, searched outward from the shoulder
      let xb = rw + 1.8 + benchAt(sd, s);
      let found = false; for (let u = rw + 1.0; u < rw + 12; u += 0.1) { if (T.height(x0 + lx * u, z0 + lz * u) - y0 > 1.0) { xb = u; found = true; break; } }
      // and the rock must stand well over the roof behind it (else the shell would hang in the air)
      if (found && T.height(x0 + lx * (xb + 4), z0 + lz * (xb + 4)) - y0 < 14) found = false;
      const Hp = Math.min(36, T.height(x0 + lx * (xb + 6), z0 + lz * (xb + 6)) - y0);   // the bluff's height behind (its top)
      if (Hp < 18) found = false;
      tot++; if (!found) miss++;
      const f = found ? ss(0.6, 2.7, benchAt(sd, s)) : 0;   // 0 at the ends (no alcove): the shell shrinks into the wall
      const n1 = fbm2(s * 0.07 + sd * 13, 3.1, 3), n2 = fbm2(s * 0.11 - 7, 9.4 + sd, 3), n3 = fbm2(s * 0.035 + 21, -4 + sd, 2);
      // [karstv7] the roof juts out over the inside lane to about the centre line (it reached only the shoulder), the lip 5.4-6.8 m
      // up, a dark undercut domed up to ~8 m between the lip and the back wall, a 2.5 m thick brow over the lip
      const lipFull = -0.5 + (0.5 - n1) * 1.4, lip = xb + 0.2 - f * (xb + 0.2 - Math.min(lipFull, xb - 0.6));
      const hL = 5.4 + n2 * 1.0 + n3 * 0.4;   // the lip's height over the road
      const mid = (xb + lip) / 2;
      // [u, y, ao]: the section, in from the rock behind the wall, under the roof to the lip, up the outer face, back in
      // ([karstv6] the alcove's back wall too, from under the road's level: the terrain's steep toe on the 1 m grid was a row of
      // dark spikes; colliders stand along its face below)
      const sec = [[xb + 4.2, -0.8, 0.5], [xb - 0.85, -0.8, 0.3], [xb - 0.7, 1.4, 0.3], [xb - 0.45, 3.4, 0.28], [xb + 0.1, 5.3, 0.22], [xb - 1.2, 6.8 + n3, 0.2], [mid, hL + 1.8 + n3 * 0.8, 0.2], [lip + 1.1, hL + 0.7, 0.3], [lip, hL, 0.55],
        [lip - 0.35, hL + 1.0, 0.75], [lip - 0.1, hL + 2.6, 0.9], [lip + 0.3, hL + 6, 1], [lip + 0.9, hL + 6 + (Hp - hL - 6) * 0.5, 1], [lip + 1.6, Hp - 0.5, 0.95], [xb + 6, Hp - 1.2, 0.6]];
      // ([karstv9] over the lip the face stands up as the cliff itself, to the height of the bluff behind (Hp): the roof was a
      // rounded loaf lying on the slope, plain from the side and from above; now its top is the bluff's top, carried out to the lip)
      // twice as many points (midpoints), each tagged: 0 hidden in the rock, 4 the back wall, 1 the underside, 2 the lip, 3 the outer face
      const kindOf = [0, 4, 4, 4, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0], dense = [];
      for (let k = 0; k < sec.length; k++) { dense.push([...sec[k], kindOf[k]]); if (k < sec.length - 1) { const a = sec[k], b = sec[k + 1]; dense.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, kindOf[k] && kindOf[k + 1] ? Math.max(kindOf[k], kindOf[k + 1]) : 0]); } }
      // shrink toward a point inside the rock at the ends
      const cx = xb + 3, cy = (hL + Hp) / 2, lean = (fbm2(s * 0.045 + 3, sd * 7, 3) - 0.5) * 1.6;   // the outer face leans in and out along the road
      const ring = dense.map(([u, y, ao, kd], k) => {
        const g = Math.pow(f, 0.8); let uu = xb + 6 + (u - xb - 6) * g, yy = y;   // ([karstv9] at both ends drawn back flat into the bluff (to a line inside it): one closed rock, nothing to see into from the side, no rounded loaf ends)
        if (kd) {   // lumps and blocks on the exposed faces: quartzite breaks in blocks a few metres across
          const b = fbm2(s * 0.23 + k * 0.85, k * 0.45 + sd * 5, 3) - 0.5, bl = Math.round(fbm2(s * 0.08 + k * 0.5, k * 1.05, 2) * 3) / 3 - 0.5;
          const amp = kd === 3 ? 1.0 : kd === 2 ? 0.5 : kd === 4 ? 0.18 : 0.7;
          uu += ((b * 0.8 + bl * 0.8) * amp + (kd === 3 ? lean * Math.min(1, (y - hL) / 6) : 0)) * f + (kd === 4 ? Math.abs(b) * 0.25 : 0);   // (the back wall only ever further back: its colliders hold its line)
          yy += (fbm2(s * 0.19 - k * 0.5, k * 0.65 + 2, 2) - 0.5) * (kd === 3 ? 1.0 : kd === 1 ? 0.9 : 0.4) * f;
        }
        if (kd === 2 || kd === 1) yy = Math.max(yy, kd === 2 ? 5.3 : 5.0);   // headroom: 5 m under the roof anywhere a car can be, the lip 5.3 m
        return [x0 + lx * uu, y0 + yy, z0 + lz * uu, ao * (0.85 + 0.3 * fbm2(s * 0.3 + k, k, 2))];
      });
      // ferns hanging from the lip (out over the lane), a shrub or a fern on the brow above it
      if (f > 0.7 && fbm2(s * 0.9, sd * 3 + 1, 2) > 0.42) { const p = ring[16], bo = Math.atan2(-lz, -lx), r1 = fbm2(s * 1.7, 5, 2);
        zplants.push([p[0], p[1] + 0.15, p[2], bo, 1, 1.3 + r1 * 1.4, 2.35 + r1 * 0.5]);
        if (r1 > 0.55) { const q = ring[20]; zplants.push([q[0], q[1] - 0.2, q[2], bo, r1 > 0.7 ? 0 : 1, 1.0 + r1, 0.5 + r1 * 0.4]); } }
      rows.push(ring);
      if (f > 0.05) zsegs.push([x0, z0, y0, lx, lz, xb, lip]);
      if (f > 0.3) { const g = 0.25 + 0.75 * f, uc = (xb + 3.2) + (xb - 0.85 - (xb + 3.2)) * g + 1.0; zcol.push({ x: x0 + lx * uc, z: z0 + lz * uc, r: 1.0, rigid: true }); }   // the back wall's face: a row of 1 m circles every metre
    }
    if (miss > tot * 0.15) { skipped++; continue; }   // no wall to hang it from over too much of the zone: none
    segs.push(...zsegs); built++; level.solids.push(...zcol); ncol += zcol.length; plants.push(...zplants);
    const nr = rows[0].length, mid0 = rows[Math.floor(rows.length / 2)], mid1 = rows[Math.floor(rows.length / 2) + 1];
    // winding: the roof's underside by the lip (section points 7 -> 8) must face down
    const a0 = mid0[14], b0 = mid0[16], c0 = mid1[14], ny = (b0[2] - a0[2]) * (c0[0] - a0[0]) - (b0[0] - a0[0]) * (c0[2] - a0[2]), flip = ny > 0;
    for (let r = 0; r < rows.length; r++) {
      const base = P.length / 3;
      for (const [x, y, z, ao] of rows[r]) { P.push(x, y, z); C.push(ao, ao, ao); }
      if (r < rows.length - 1) for (let k = 0; k < nr; k++) {
        const a = base + k, b = base + (k + 1) % nr, c = a + nr, d = b + nr;
        if (!flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  g.computeVertexNormals(); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat); m.name = 'karst:overhang'; m.castShadow = true; m.receiveShadow = true;
  level.root.add(m);
  // keep(x, z): true where scenery must not stand (it would poke through the roof): over the alcove and the roof
  const keep = (x, z) => {
    for (const [x0, z0, , lx, lz, xb, lip] of segs) { const dx = x - x0, dz = z - z0; if (dx * dx + dz * dz > 400) continue; const u = dx * lx + dz * lz, v = Math.abs(dx * lz - dz * lx); if (v < 1.2 && u > lip - 1 && u < xb + 6) return true; }
    return false; };
  return { mesh: m, tris: I.length / 3, zones: built, skipped, colliders: ncol, keep, plants };
}

// [karstv7] the Hanging Gallery (maps_karst.js KARST_GALLERY): like the Guoliang tunnel road, the road runs 46 m through the
// cliff in a rough-hewn gallery: the cliff side its inner wall, a vaulted ceiling 6 m up (never under 5.2 m), and on the
// drop side a rock wall 1.7 m thick with window openings 4.4 m wide, sill 1.15 m, lintel 4.9 m, onto the valley. Pieces:
// the shell (inner wall, vault, the rock over the lintels and up into the cliff), the sill wall under the windows, the
// pillars between them; the portals are the shell's cut ends. Collision: a row of 1 m circles along the inner wall; the
// window wall is the road's own edge line ('hide' in karstRail: an invisible wall at rw + 0.55, the sill's face at rw + 0.62).
// G: { s0, s1, side } (side: the cliff side, -1 left); returns { mesh, keep(x, z), colliders, windows }
export function karstGallery(level, G, mat, matIn = mat) {
  const tr = level.track, sg = G.side, rwAt = (s) => tr.val('rw', s);
  const geoOut = { P: [], C: [], I: [] }, geoIn = { P: [], C: [], I: [] };
  // place a section point (w across: + toward the cliff, y up) at s
  const at = (s, w, y) => { const h = tr.heading(s), t = sg * w; return [tr.x(s) - Math.cos(h) * t, tr.y(s) + y, tr.z(s) + Math.sin(h) * t]; };
  // sweep a closed section fn(s) -> [[w, y, ao], ...] from sA to sB (step), into geo, capped at the ends where asked
  const sweep = (geo, sA, sB, fn, step = 0.5, caps = [true, true]) => {
    const rings = []; for (let s = sA; s <= sB + 1e-6; s += step) rings.push({ s, sec: fn(s) });
    const nr = rings[0].sec.length, base0 = geo.P.length / 3;
    for (const { s, sec } of rings) for (const [w, y, ao] of sec) { geo.P.push(...at(s, w, y)); geo.C.push(ao, ao, ao); }
    let area = 0; const r0 = rings[0].sec; for (let k = 0; k < nr; k++) { const a = r0[k], b = r0[(k + 1) % nr]; area += a[0] * b[1] - b[0] * a[1]; }
    const flip = (area > 0) === (sg < 0);   // [karstv9] (was inverted: the audit found the shell's signed volume negative, every face turned inward: from outside the user saw its far side, "hollow")
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < nr; k++) {
      const a = base0 + r * nr + k, b = base0 + r * nr + (k + 1) % nr, c = a + nr, d = b + nr;
      if (flip) geo.I.push(a, b, c, b, d, c); else geo.I.push(a, c, b, b, c, d);
    }
    for (const [r, dir, on] of [[0, -1, caps[0]], [rings.length - 1, 1, caps[1]]]) { if (!on) continue;
      const sec = rings[r].sec, tri = THREE.ShapeUtils.triangulateShape(sec.map(([w, y]) => new THREE.Vector2(w, y)), []), b = base0 + r * nr;
      for (const [i, j, k] of tri) { if ((dir > 0) !== flip) geo.I.push(b + i, b + j, b + k); else geo.I.push(b + i, b + k, b + j); } }
  };
  const nz = (s, k, a) => (fbm2(s * 0.37 + k * 1.3, k * 0.71 + 3, 3) - 0.5) * 2 * a;   // rough-hewn
  const nb = (s, k, a) => (fbm2(s * 0.13 + k * 2.1, k * 0.53 - 4, 3) - 0.5) * 2 * a;   // broad lumps
  const S0 = G.s0, S1 = G.s1;
  // the pillars between the windows: a 5 m portal pier at each end, windows 4.4 m, piers 3.4-4.2 m
  const piers = [], wins = []; { let s = S0; piers.push([s - 0.5, s + 5]); s += 5;
    while (s + 4.4 + 5 < S1) { wins.push([s, s + 4.4]); s += 4.4; const p = 3.4 + fbm2(s * 0.3, 7, 2) * 0.8; if (s + p + 5 > S1) break; piers.push([s, s + p]); s += p; }
    piers.push([s, S1 + 0.5]); }
  // each window hewn as a low arch: its head 3.9 m at the jambs, 4.7-5.0 m at the crown; the sill dips a little in the middle
  const arch = (s) => { for (const [a, b] of wins) if (s > a - 0.3 && s < b + 0.3) { const u = Math.min(1, Math.max(0, (s - a) / (b - a))); return 3.9 + (0.8 + fbm2(a, 3, 2) * 0.3) * Math.pow(Math.sin(Math.PI * u), 0.6); } return 4.9; };
  const sill = (s) => { for (const [a, b] of wins) if (s > a && s < b) { const u = (s - a) / (b - a); return 1.15 - 0.12 * Math.sin(Math.PI * u); } return 1.15; };
  // the inside (dark, its own material): the inner wall, the vault, the lintels' undersides, into the rock over them
  sweep(geoIn, S0, S1, (s) => { const rw = rwAt(s);
    return [[rw + 9, -0.6, 0.4], [rw + 1.25 + Math.abs(nz(s, 1, 0.2)), -0.6, 0.3], [rw + 1.25 + Math.abs(nz(s, 2, 0.5)) + Math.abs(nb(s, 2, 0.4)), 2.6, 0.22], [rw + 0.9 + Math.abs(nz(s, 3, 0.6)), 4.8, 0.18],
      [rw * 0.35 + nb(s, 4, 0.6), Math.max(5.6, 6.2 + nz(s, 4, 0.6) + nb(s, 4, 0.4)), 0.16], [-rw * 0.3 + nb(s, 5, 0.6), Math.max(5.6, 6.2 + nz(s, 5, 0.6) + nb(s, 5, 0.4)), 0.18], [-(rw + 0.62) - Math.abs(nz(s, 6, 0.15)), Math.max(5.2, 5.5 + nz(s, 6, 0.3)), 0.3],
      [-(rw + 0.62) - Math.abs(nz(s, 7, 0.1)), arch(s), 0.4], [-(rw + 1.5), arch(s) + 0.05, 0.5], [-(rw + 1.5), 7.2, 0.5], [rw + 9, 7.2, 0.4]]; }, 0.5);
  // the outside ([karstv8] it read as a slab stuck on the cliff: a flat face with a straight top and square ends): one cliff
  // from the lintels to ~40 m, leaning back and buckled in broad buttresses and gullies, its top running on into the bluff
  // behind (the terrain stands 44 m up 8 m in and passes out through it along a ragged line, so there is no top edge)
  // ([karstv9] seen from the valley the face read as one flat brown slab: buttresses and gullies twice as deep, sharpened into
  // ribs (quartzite splits along vertical joints), and each height band of the face set out or back on its own)
  const bt = (s) => { const r = 1 - Math.abs(fbm2(s * 0.09 + 3, 70, 3) * 2 - 1); return (r * r - 0.35) * 6 + nb(s, 70, 1) * 1.6 + nz(s, 71, 0.8); };
  const band = (s, k) => (fbm2(s * 0.05 + k * 3.7, 200 + k, 2) - 0.5) * 3.2;
  const face = (s) => { const rw = rwAt(s), b = bt(s);
    return [[-(rw + 1.5), arch(s) + 0.05, 0.75], [-(rw + 2.3) + nz(s, 8, 0.3), arch(s) + nz(s, 8, 0.15), 0.95], [-(rw + 2.8) + nz(s, 9, 0.5) + b * 0.5, 7 + Math.abs(nb(s, 9, 2.2)) + nz(s, 9, 0.6), 1],   // (the lintels' faces: no damp, mossy band along them)
      [-(rw + 2.7) + nb(s, 10, 1.0) + b + band(s, 1), 13 + nz(s, 10, 0.8), 0.95], [-(rw + 2.2) + nb(s, 11, 1.2) + b + band(s, 2), 19 + nz(s, 11, 1.0), 1], [-(rw + 1.2) + nb(s, 12, 1.3) + b + band(s, 3), 25 + nz(s, 12, 1.2), 1],
      [nb(s, 13, 1.4) + b + band(s, 4), 31 + nz(s, 13, 1.4), 1], [rw + 2.5 + nb(s, 14, 1.4) + b * 0.6, 36 + nz(s, 14, 1.4), 0.95], [rw + 8, 40, 0.8], [rw + 12, 38, 0.6], [rw + 12, 7.2, 0.4], [-(rw + 1.5), 7.2, 0.5]]; };
  sweep(geoOut, S0, S1, (s) => face(s), 0.5, [false, false]);
  // the brows: the cliff face runs on past each portal for 24 m and folds back into the bluff there (which stands 30 m on past
  // the portals), its foot first, each point at its own ragged pace; the face itself has no end caps (the brows carry it on)
  for (const [a, b, d] of [[S0 - 24, S0, -1], [S1, S1 + 24, 1]]) sweep(geoOut, a, b, (s) => { const k = d < 0 ? (S0 - s) / 24 : (s - S1) / 24, sec = face(s).slice(2, 9), n = sec.length;
    const cw = rwAt(s) + 10, cy = 32; return sec.map(([w, y, ao], i) => { const kk = Math.max(0, Math.min(1, k * (1.6 - 1.0 * i / (n - 1)) + nz(s, 80 + i, 0.25) * k)), gi = 1 - 0.9 * kk;   // (ragged: each point folds back at its own pace)
      return [cw + (w - cw) * gi + (nz(s, 40 + i, 0.6) + nb(s, 90 + i, 1.4)) * Math.min(1, k * 4), Math.max(6.2 + Math.abs(nz(s, 60 + i, 1.0)), cy + (y - cy) * gi + (nz(s, 50 + i, 0.7) + nb(s, 95 + i, 1.2)) * Math.min(1, k * 4)), ao]; }).concat((() => {   // [karstv10] the underside across the road: fractured, in steps and fins (it was one plane, "a tabletop")
      const yb = 6.4 + 34 * Math.pow(k, 0.7), p0 = sec[0], out = [[cw + 2, yb, 0.5]];
      for (let j = 4; j >= 1; j--) { const f = j / 5, w = p0[0] + (cw + 2 - p0[0]) * f, yl = p0[1] + (yb - p0[1]) * f;
        const st = (fbm2(s * 0.3 + j * 1.9, 300 + j, 3) - 0.5) * 2.2;   // (lumpy, broken: no thin fins, they stood up as slivers)
        out.push([w + nz(s, 320 + j, 0.4), Math.max(6.2, yl + 0.8 + st), 0.3]); }
      return out; })()); }, 0.5, d < 0 ? [true, false] : [false, true]);   // (its underside climbs steeply away from the road: no flat roof out past the portal)
  // what grows on it: figs, shrubs and ferns on the face's ledges, ferns hanging from the window sills (clingPlants items)
  const plants = [], out = (s) => { const h = tr.heading(s); return Math.atan2(-sg * Math.sin(h), sg * Math.cos(h)); };   // the bearing out over the valley
  for (let s = S0 - 10; s <= S1 + 10; s += 1.6) { const u = fbm2(s * 0.9, 17, 2), v = fbm2(s * 0.7, 29, 2); if (u < 0.45) continue;
    const sec = face(Math.min(S1, Math.max(S0, s))), j = 2 + Math.floor(v * 5), A = sec[j], B = sec[j + 1], f = fbm2(s * 1.3, 41, 2), w = A[0] + (B[0] - A[0]) * f, y = A[1] + (B[1] - A[1]) * f;
    if (s < S0 || s > S1) { if (y < 12) continue; }   // (past the portals only high up: the brows fold back there)
    const p = at(s, w - 0.15, y - 0.2), kind = u > 0.75 ? 4 : u > 0.6 ? 0 : 1;
    plants.push([p[0], p[1], p[2], out(s), kind, kind === 4 ? 0.22 + v * 0.16 : kind === 0 ? 1.1 + v * 1.2 : 1.4 + v * 1.4, kind === 1 ? 1.2 + f * 0.8 : 0.35 + f * 0.4]); }
  for (const [a, b] of wins) for (let s = a + 0.4; s < b - 0.4; s += 1.1) { if (fbm2(s * 2.1, 9, 2) < 0.4) continue; const p = at(s, -(rwAt(s) + 2.2), sill(s) - 0.05); plants.push([p[0], p[1], p[2], out(s), 1, 0.9 + fbm2(s, 3, 2) * 0.8, 1.9 + fbm2(s, 5, 2) * 0.5]); }
  // the sill wall under the windows (and down into the cliff)
  sweep(geoOut, S0, S1, (s) => { const rw = rwAt(s);
    return [[-(rw + 0.62), -0.4, 0.5], [-(rw + 0.62) - Math.abs(nz(s, 20, 0.08)), sill(s) + nz(s, 21, 0.06), 0.6], [-(rw + 2.3) + nz(s, 22, 0.25), sill(s) - 0.1 + nz(s, 22, 0.12), 0.75], [-(rw + 2.8) + nz(s, 23, 0.3), -2, 0.9], [-(rw + 3.4) + nz(s, 24, 0.5), -8, 0.8], [-(rw + 0.9), -8, 0.5]]; }, 0.5);
  for (const [a, b] of piers) sweep(geoOut, a, b, (s) => { const rw = rwAt(s), e = Math.min(s - a, b - s), j = e < 0.6 ? (0.6 - e) * 0.5 : 0;   // the jambs rounded off
    return [[-(rw + 0.62) - Math.abs(nz(s, 30, 0.1)), 0.9, 0.55], [-(rw + 1.5) + nz(s, 32, 0.2), 0.9, 0.6], [-(rw + 2.45) + nz(s, 33, 0.3) + j, 0.9, 0.7], [-(rw + 2.6) + nz(s, 34, 0.35) + j, 3.0, 0.75],
      [-(rw + 2.45) + nz(s, 35, 0.3) + j, 5.0, 0.7], [-(rw + 1.5) + nz(s, 36, 0.2), 5.0, 0.6], [-(rw + 0.62) - Math.abs(nz(s, 31, 0.12)) - j * 0.3, 5.0, 0.5], [-(rw + 0.62) - Math.abs(nz(s, 37, 0.15)) - j * 0.6, 3.0, 0.5]]; }, 0.25);
  const mk = (geo, mt, name) => { const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(geo.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(geo.C, 3)); g.setIndex(geo.I);
    g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mt); m.name = name; m.castShadow = true; m.receiveShadow = true; level.root.add(m); return geo.I.length / 3; };
  const tris = mk(geoOut, mat, 'karst:gallery') + mk(geoIn, matIn, 'karst:gallery-in');
  // collision along the inner wall (its face at rw + 1.25: the circles' road-side edge on it)
  let ncol = 0; for (let s = S0 - 1; s <= S1 + 1; s += 1) { const p = at(s, rwAt(s) + 2.25, 0); level.solids.push({ x: p[0], z: p[2], r: 1.0, rigid: true }); ncol++; }
  const x0 = tr.x((S0 + S1) / 2), z0 = tr.z((S0 + S1) / 2), R2 = ((S1 - S0) / 2 + 24) ** 2, pr = { x: 0, z: 0 };
  const keep = (x, z) => { if ((x - x0) ** 2 + (z - z0) ** 2 > R2) return false; const q = tr.project ? tr.project(x, z, -1, pr) : null; if (!q) return true; return q.s > S0 - 14 && q.s < S1 + 14 && sg * q.t > -(rwAt(q.s) + 5) && sg * q.t < rwAt(q.s) + 14; };
  return { tris, colliders: ncol, windows: wins.length, keep, plants };
}
