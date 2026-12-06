// [karstv6] Karst Peaks' overhangs (the user: "even an overhang"): where the verge plan (karst_terrain.js karstVerge) puts an
// 'over' zone, the road runs under a roof of quartzite, the way the Guoliang and Tianmen roads are cut under the rock. A
// heightmap cannot lean out, so the terrain only opens a 3 m alcove at road level there (its back wall steep); this
// module lays the roof over it: a swept rock shell from inside the wall, along an arched underside 4.6-6.5 m up, out to a lip
// over the shoulder (never lower than 5.2 m over the road, and no further in than 0.3 m short of the lane's edge), then
// back up the outer face into the cliff. The cross-section is measured from the baked ground at every metre (the alcove's
// back wall wherever it actually stands), shrinks into the wall at both ends, and is broken up in blocks, lumps and a
// wandering lip. The car meets the terrain's wall under the roof; nothing it can reach is mesh-only.
import * as THREE from 'three';
import { fbm2 } from './karst_terrain.js';

const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// zones: the plan's { side, s0, s1, kind: 'over' }; K: the plan (rows, ds); T: the terrain (height); returns { mesh, keep(x, z) }
export function karstOverhangs(level, K, mat) {
  const tr = level.track, T = level.terrain, zones = K.zones.filter((z) => z.kind === 'over');
  if (!zones.length) return null;   // (built below; zones without a wall to hang from are skipped)
  const P = [], C = [], I = [], segs = []; let built = 0, skipped = 0, ncol = 0;
  const rwAt = (s) => tr.val('rw', s);
  const benchAt = (side, s) => { const row = K.rows[side > 0 ? 1 : 0], f = Math.min(K.n - 1.001, Math.max(0, s / K.ds)), i = Math.floor(f), u = f - i; return row[i * 4] * (1 - u) + row[(i + 1) * 4] * u; };
  for (const zn of zones) {
    const sd = zn.side, sA = zn.s0 - 10, sB = zn.s1 + 10, rows = [], zsegs = [], zcol = []; let miss = 0, tot = 0;
    for (let s = sA; s <= sB; s += 1) {
      const x0 = tr.x(s), z0 = tr.z(s), y0 = tr.y(s), h = tr.heading(s), lx = -Math.cos(h) * sd, lz = Math.sin(h) * sd, rw = rwAt(s);
      // the alcove's back wall: where the ground first stands 1 m over the road, searched outward from the shoulder
      let xb = rw + 1.8 + benchAt(sd, s);
      let found = false; for (let u = rw + 1.0; u < rw + 12; u += 0.1) { if (T.height(x0 + lx * u, z0 + lz * u) - y0 > 1.0) { xb = u; found = true; break; } }
      // and the rock must stand well over the roof behind it (else the shell would hang in the air)
      if (found && T.height(x0 + lx * (xb + 4), z0 + lz * (xb + 4)) - y0 < 14) found = false;
      tot++; if (!found) miss++;
      const f = found ? ss(0.6, 2.7, benchAt(sd, s)) : 0;   // 0 at the ends (no alcove): the shell shrinks into the wall
      const n1 = fbm2(s * 0.07 + sd * 13, 3.1, 3), n2 = fbm2(s * 0.11 - 7, 9.4 + sd, 3), n3 = fbm2(s * 0.035 + 21, -4 + sd, 2);
      const lipFull = rw + 0.3 + (0.4 - n1 * 0.8) * 0.9, lip = xb + 0.2 - f * (xb + 0.2 - Math.max(rw + 0.3, Math.min(lipFull, xb - 0.6)));
      const hL = 5.2 + n2 * 1.2 + n3 * 0.6;   // the lip's height over the road: 5.2-7 m
      const mid = (xb + lip) / 2;
      // [u, y, ao]: the section, in from the rock behind the wall, under the roof to the lip, up the outer face, back in
      // ([karstv6] the alcove's back wall too, from under the road's level: the terrain's steep toe on the 1 m grid was a row of
      // dark spikes; colliders stand along its face below)
      const sec = [[xb + 4.2, -0.8, 0.5], [xb - 0.85, -0.8, 0.35], [xb - 0.7, 1.4, 0.38], [xb - 0.45, 3.2, 0.4], [xb + 0.2, 4.5, 0.4], [mid + 0.3, hL + 0.8 + n3 * 0.5, 0.45], [lip + 0.5, hL + 0.35, 0.55], [lip, hL, 0.7],
        [lip - 0.25, hL + 0.7, 0.85], [lip + 0.1, hL + 1.9, 0.95], [lip + 0.8, hL + 4.4, 1], [mid + 1.0, hL + 7.6, 1], [xb + 1.4, hL + 10.8, 0.9], [xb + 4.2, hL + 11, 0.6]];
      // twice as many points (midpoints), each tagged: 0 hidden in the rock, 1 the underside, 2 the lip, 3 the outer face
      const kindOf = [0, 4, 4, 4, 1, 1, 1, 2, 2, 3, 3, 3, 3, 0], dense = [];
      for (let k = 0; k < sec.length; k++) { dense.push([...sec[k], kindOf[k]]); if (k < sec.length - 1) { const a = sec[k], b = sec[k + 1]; dense.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, kindOf[k] && kindOf[k + 1] ? Math.max(kindOf[k], kindOf[k + 1]) : 0]); } }
      // shrink toward a point inside the rock at the ends
      const cx = xb + 3.2, cy = hL + 4, lean = (fbm2(s * 0.045 + 3, sd * 7, 3) - 0.5) * 1.6;   // the outer face leans in and out along the road
      const ring = dense.map(([u, y, ao, kd], k) => {
        const g = 0.25 + 0.75 * f; let uu = cx + (u - cx) * g, yy = cy + (y - cy) * g;
        if (kd) {   // lumps and blocks on the exposed faces: quartzite breaks in blocks a few metres across
          const b = fbm2(s * 0.23 + k * 0.85, k * 0.45 + sd * 5, 3) - 0.5, bl = Math.round(fbm2(s * 0.08 + k * 0.5, k * 1.05, 2) * 3) / 3 - 0.5;
          const amp = kd === 3 ? 1.0 : kd === 2 ? 0.45 : kd === 4 ? 0.18 : 0.5;
          uu += ((b * 0.8 + bl * 0.8) * amp + (kd === 3 ? lean * Math.min(1, (y - hL) / 6) : 0)) * f + (kd === 4 ? Math.abs(b) * 0.25 : 0);   // (the back wall only ever further back: its colliders hold its line)
          yy += (fbm2(s * 0.19 - k * 0.5, k * 0.65 + 2, 2) - 0.5) * (kd === 3 ? 1.0 : 0.4) * f;
        }
        if (kd === 2 || kd === 1) yy = Math.max(yy, kd === 2 ? 5.2 : 4.6);   // headroom: the lip never under 5.2 m, the roof over the alcove 4.6 m
        return [x0 + lx * uu, y0 + yy, z0 + lz * uu, ao * (0.85 + 0.3 * fbm2(s * 0.3 + k, k, 2))];
      });
      rows.push(ring);
      if (f > 0.05) zsegs.push([x0, z0, y0, lx, lz, xb, lip]);
      if (f > 0.3) { const g = 0.25 + 0.75 * f, uc = (xb + 3.2) + (xb - 0.85 - (xb + 3.2)) * g + 1.0; zcol.push({ x: x0 + lx * uc, z: z0 + lz * uc, r: 1.0, rigid: true }); }   // the back wall's face: a row of 1 m circles every metre
    }
    if (miss > tot * 0.15) { skipped++; continue; }   // no wall to hang it from over too much of the zone: none
    segs.push(...zsegs); built++; level.solids.push(...zcol); ncol += zcol.length;
    const nr = rows[0].length, mid0 = rows[Math.floor(rows.length / 2)], mid1 = rows[Math.floor(rows.length / 2) + 1];
    // winding: the roof's underside (section points 4 -> 5) must face down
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
  return { mesh: m, tris: I.length / 3, zones: built, skipped, colliders: ncol, keep };
}
