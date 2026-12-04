// HARBOR YARD: a container terminal on a hazy marine morning. [td]
// The edge of the road is the container stacks themselves: the road's barrier is an invisible wall at the paved edge
// (maps.js barrierShow: []) and row 0 of every block stands with its long side on that line. Containers are the library's
// real 20 ft boxes (container_20: Industrial Props Pack red / blue; container_q: the shipping-containers pack in red, green,
// white and blue), each with its own paint, rust, stencils and door gear baked into a 12-triangle box with a livery atlas.
// They are instanced in 140 m chunks, the livery picked per instance in the shader (aCv shifts the atlas), so ~12,000 boxes
// cost one draw call per chunk and livery set. No paint tints: only a per-box brightness (sun fade, grime).
// Sections (track tags in maps.js):
//   'dock'    the quay: water on the left, the deck 1.3 m above it (WATER_DROP). Where the ground beyond the left wall falls
//             into the basin, a concrete apron runs from the wall to the quay edge, a line of precast barriers stands on the
//             wall (the edge never reaches the road), the cope carries cast-iron bollards, rubber fenders and ladders hang
//             down the streaked quay face. Three ship-to-shore gantry cranes straddle the road, booms out over the moored
//             ship; across the basin a second terminal (stacks, mobile harbour cranes, a feeder ship) stands in the haze.
//   'canyon'  THE CANYON: an S between container walls five and six high, rubber-tyred gantry cranes (RTGs) spanning the
//             road, one with a box in the air.
//   'stack'   THE STACK: concentric rings of containers stepping up to a pyramid inside the hairpin.
// High masts with sodium floods feed the shared lamp list (night only); six real point lights follow the camera mast to mast.
import * as THREE from 'three';
import { hash, closureProps } from './dress_kit.js';
import { chainCompile } from '../run/atmos.js';
import { WATER_DROP } from '../run/water.js';

const SODIUM = 0xffa040, RED = 0xff2a18, COOL = 0xcfe2ff, WHITE_LED = 0xe8eeff;
// [assets] six real liveries on two meshes: 0 / 1 = container_20 (Industrial Props Pack red / blue), 2..5 = container_q (the
// shipping-containers pack: red, green, white, blue). A block leans to one livery (one owner's boxes), the rest mix in.
const LIV = [0.2, 0.2, 0.15, 0.17, 0.1, 0.18];
const boxOf = (h, blk) => {
  const lean = Math.floor(hash(blk * 0.73 + 5) * 6);
  if (h < 0.42) return lean;
  let u = (h - 0.42) / 0.58; for (let k = 0; k < 6; k++) { if (u < LIV[k]) return k; u -= LIV[k]; } return 5;
};
const Lc = 6.05, Wc = 2.44, Hc = 2.578;                                                    // container_20.glb (a real 20 ft box)

// points every `pitch` metres along a polyline of [x, z, s, heading] samples → chords [A, B] of length `len` (A at each
// pitch mark). A chord that crosses a fold (the offset line running backwards on the inside of a tight bend) is dropped.
function walk(pts, pitch, len) {
  const cum = [0], ok = [true];
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(cum[k - 1] + seg); ok.push(seg > 0.02 && ((b[0] - a[0]) * Math.sin(a[3]) + (b[1] - a[1]) * Math.cos(a[3])) / seg > 0.5);
  }
  let j = 1; const at = (d) => { while (j < cum.length - 1 && cum[j] < d) j++; const f = (d - cum[j - 1]) / Math.max(1e-6, cum[j] - cum[j - 1]), a = pts[j - 1], b = pts[j]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, j]; };
  const out = [], L = cum[cum.length - 1];
  for (let d = 0; d + len < L; d += pitch) {
    const A = at(d), j0 = j, B = at(d + len); let good = true;
    for (let k = j0; k <= B[3]; k++) if (!ok[k]) { good = false; break; }
    if (good) out.push([A, B]);
    j = j0;
  }
  return out;
}
// [s0, s1] spanning every section that carries `tag` (sections of one name are consecutive)
const zone = (tr, tag) => { const g = (tr.tags || []).filter((x) => x.tag === tag); return g.length ? { s0: Math.min(...g.map((x) => x.s0)), s1: Math.max(...g.map((x) => x.s1)) } : null; };
const inZ = (z, s, pad = 0) => !!z && s > z.s0 - pad && s < z.s1 + pad;

export async function dressHarbor(level, A) {
  const { track: tr, road, def } = level, ds = tr.ds, n = tr.n, terr = level.terrain;
  const E = (s) => tr.val('rw', s) + road.railOff;                                        // centre line to the (invisible) wall
  const P = (s, t) => { const h = tr.heading(s); return { x: tr.x(s) - Math.cos(h) * t, z: tr.z(s) + Math.sin(h) * t, h, y: tr.y(s) }; };
  const boxes = [], conts = [], glows = [], masts = [], jerseys = [], bollards = [], clutter = { pallet_stack: [], crate_stack: [], barrel: [] };
  const box = (x, y, z, sx, sy, sz, yaw, hex, k = 1, pitch = 0) => boxes.push([x, y, z, sx, sy, sz, yaw, hex, k, pitch]);
  const lbox = (o, dt, up, al, sx, sy, sz, hex, k = 1, pitch = 0) => box(o.x - Math.cos(o.h) * dt + Math.sin(o.h) * al, o.y + up, o.z + Math.sin(o.h) * dt + Math.cos(o.h) * al, sx, sy, sz, o.h, hex, k, pitch);   // road frame: dt across (+ right), al along
  // a member from world point a to world point b (lattice, braces, stays, ropes): its local z runs along it
  const strut = (ax, ay, az, bx, by, bz, w, hex, k = 1) => { const dx = bx - ax, dy = by - ay, dz = bz - az, hz = Math.hypot(dx, dz); box((ax + bx) / 2, (ay + by) / 2 - w / 2, (az + bz) / 2, w, w, Math.hypot(hz, dy), Math.atan2(dx, dz), hex, k, -Math.atan2(dy, hz)); };
  const at3 = (o, dt, up, al) => [o.x - Math.cos(o.h) * dt + Math.sin(o.h) * al, o.y + up, o.z + Math.sin(o.h) * dt + Math.cos(o.h) * al];
  const lstrut = (o, a, b, w, hex) => { const p = at3(o, ...a), q = at3(o, ...b); strut(p[0], p[1], p[2], q[0], q[1], q[2], w, hex); };
  const night = !!def.night;
  const lamp = (x, y, z, hex, k, radius = 0.5, kind = 'flood', glow = true) => { if (!night) return; level.lampHeads.push({ position: new THREE.Vector3(x, y, z), color: new THREE.Color(hex).multiplyScalar(k), radius, kind, dir: new THREE.Vector3(0, -1, 0) }); if (glow) glows.push([x, y, z, radius, hex]); };
  // distance from (x, z) to the nearest point of ANY leg of the road, and the wall offset there
  const _pr = {}; const clearOf = (x, z, need) => { tr.project(x, z, -1, _pr); return _pr.d - E(_pr.s) >= need; };
  const wY = (s) => tr.y(s) - WATER_DROP;

  // ---- where things are
  const wS = (def.riverSide ?? -1) < 0 ? -1 : 1, waterSide = wS < 0 ? 0 : 1;           // the basin side (-1 = left), its rail index
  const dock = zone(tr, 'dock'), canyon = zone(tr, 'canyon'), stack = zone(tr, 'stack'), tunnel = zone(tr, 'tunnel');
  const big = road.corners.reduce((m, c) => (c.angle > m.angle ? c : m), road.corners[0]);
  const stackSide = big.dir === 'R' ? 1 : 0, inStack = (s, pad = 0) => inZ(stack, s, pad);

  // ---- the quay edge. Along the dock (and round its ends, where the basin reaches the road) march out from the water-side
  // wall and find the first point under water that stays under for 4 m: the face of the quay wall. A running max over 10 m
  // keeps the face straight and keeps the ground beyond it under water; 0 = no water within 60 m there.
  const qE = new Float32Array(n);
  if (terr && dock) {
    const raw = new Float32Array(n);
    for (let i = Math.max(2, road.iMin); i <= Math.min(n - 3, road.iMax); i++) {
      const s = i * ds; if (!inZ(dock, s, 120)) continue;
      const e = E(s), wy = wY(s);
      for (let t = e + 1; t < e + 60; t += 0.5) {
        const p = P(s, wS * t), p2 = P(s, wS * (t + 4));
        if (terr.height(p.x, p.z) < wy - 0.3 && terr.height(p2.x, p2.z) < wy - 0.3) { raw[i] = t + 0.3; break; }
      }
    }
    for (let i = 0; i < n; i++) { if (!raw[i]) continue; let m = 0, c = 0; for (let k = -5; k <= 5; k++) { const v = raw[Math.min(n - 1, Math.max(0, i + k))]; if (v) { m = Math.max(m, v); c++; } } if (c >= 6) qE[i] = m; }
  }
  const qAt = (s) => { const i = Math.round(s / ds); return i >= 0 && i < n ? qE[i] : 0; };
  let iQ0 = -1, iQ1 = -1; for (let i = 0; i < n; i++) if (qE[i]) { if (iQ0 < 0) iQ0 = i; iQ1 = i; }
  const hasQuay = iQ0 >= 0 && iQ1 - iQ0 > 20;
  const onQuay = (s, pad = 0) => hasQuay && s > iQ0 * ds - pad && s < iQ1 * ds + pad;
  // the quay's straight middle: where the edge is close to the wall (the berth); the ship, cranes and bollards use it
  let bA = 1e9, bB = -1e9; for (let i = iQ0; hasQuay && i <= iQ1; i++) if (qE[i] && qE[i] - E(i * ds) < 9.5 && inZ(dock, i * ds)) { bA = Math.min(bA, i * ds); bB = Math.max(bB, i * ds); }
  const sM = (bA + bB) / 2, sShip = Math.min(sM, bA + 100);   // the ship lies along the first half of the berth: past it the view opens across the basin

  // ---- gantry cranes over the canyon (RTGs) and ship-to-shore cranes on the quay: where they stand
  const rtgAt = [];
  if (canyon) { const L = canyon.s1 - canyon.s0; for (const f of [0.12, 0.5, 0.86]) rtgAt.push(canyon.s0 + L * f); }
  const stsAt = [];
  if (hasQuay && bB - bA > 120) for (const f of [-1, 0, 1]) stsAt.push(sShip + f * 50);
  const nearRtg = (s, d) => rtgAt.some((r) => Math.abs(r - s) < d), nearSts = (s, d) => stsAt.some((r) => Math.abs(r - s) < d);

  // ---- container rows along both walls. Each row follows its own offset of the wall line (so rows never interpenetrate on
  // the inside of a corner) and is cut into bays of one container plus a small gap; rows behind the first leave aisles.
  const R0 = 0.12 + Wc / 2, ROW = Wc + 0.34;
  const mastAt = [];                                                                     // s of the high masts (their aisle is kept clear)
  for (let s = road.iMin * ds + 30, m = 0; s < road.iMax * ds - 10; s += 84, m++) mastAt.push([s, m % 2]);
  const nearMast = (s, sd, d) => mastAt.some(([ms, msd]) => msd === sd && Math.abs(ms - s) < d);
  // [assets] the harbourside breakfast cafe (the user's model) at the gate, on the land side: its lot is kept clear of containers
  const cafe = A && A.propInfo && A.propInfo('bld_cafe') ? { s: road.iMin * ds + 46, sd: 1 - waterSide } : null;
  const inCafe = (s, sd) => !!cafe && sd === cafe.sd && Math.abs(s - cafe.s) < 24;
  for (let sd = 0; sd < 2; sd++) {
    const side = sd ? 1 : -1;
    for (let r = 0; r < 14; r++) {
      const off = R0 + r * ROW, pts = [];
      for (let i = 2; i < n - 2; i++) {
        const h = tr.head[i], t = side * (road.rw[i] + road.railOff + off);
        pts.push([tr.px[i] - Math.cos(h) * t, tr.pz[i] + Math.sin(h) * t, i * ds, h]);
      }
      const pitch = Lc + (r === 0 ? 0.14 : 0.3), bays = walk(pts, pitch, Lc);
      let bay = 0;
      for (const [A0, B0] of bays) {
        bay++;
        const cx = (A0[0] + B0[0]) / 2, cz = (A0[1] + B0[1]) / 2, s = (A0[2] + B0[2]) / 2, yaw = Math.atan2(B0[0] - A0[0], B0[1] - A0[1]);
        const isStack = sd === stackSide && inStack(s, 10), isCanyon = inZ(canyon, s, 6), isTunnel = inZ(tunnel, s, 4);
        if (r >= (isStack ? 14 : isCanyon ? 7 : 5)) continue;
        if (sd === waterSide && (inZ(dock, s, 10) || onQuay(s, 14))) continue;               // the quay apron and the basin
        if (inCafe(s, sd)) continue;
        if (r <= 1 && nearRtg(s, 7)) continue;                                               // the RTGs' legs and wheels stand in the first row
        if (r <= 1 && sd !== waterSide && nearSts(s, 13)) continue;                          // the STS cranes' landside legs
        if (r > 0 && !isStack && (bay % (isCanyon ? 13 : 8) === 0 || nearMast(s, sd, 5))) continue;   // aisles between blocks, and round the masts
        if (!clearOf(cx, cz, Wc / 2 + 0.02)) continue;                                       // never into another leg's road
        const y0 = tr.py[Math.min(n - 1, Math.round(s / ds))] - 0.02;
        if (terr && terr.height(cx, cz) < y0 - 0.6) continue;                                // never standing over the basin
        const blk = Math.floor(bay / 5) * 31 + sd * 7 + r * 13 + Math.floor(s / 400) * 101;
        let tiers;
        if (isStack) tiers = Math.min(6, 2 + Math.floor(r * 0.45 + hash(bay * 3.1 + r) * 0.9));   // the pyramid
        else if (isTunnel) tiers = r === 0 ? 2 : [4, 5, 5, 4][Math.floor(hash(blk * 1.9 + r) * 4)];   // under the tunnel deck: two high, taller behind
        else if (isCanyon) tiers = [5, 5, 6, 6, 6, 4][Math.floor(hash(blk * 1.71 + r) * 6)] - (hash(bay * 7.7 + sd + r) < 0.08 ? 2 : 0);   // the canyon: walls five and six high, the odd notch
        else if (r === 0) tiers = [1, 2, 2, 3, 3, 3, 4][Math.floor(hash(blk * 1.31) * 7)] - (hash(bay * 7.7 + sd) < 0.12 ? 1 : 0);
        else tiers = [2, 3, 3, 4, 4, 5][Math.floor(hash(blk * 2.17 + r) * 6)] - (hash(bay * 5.3 + r * 9) < 0.15 ? 1 : 0);
        if (tiers < 1) tiers = 1;
        for (let j = 0; j < tiers; j++) {
          const q = bay * 17 + j * 7 + r * 131 + sd * 977, jx = (hash(q) - 0.5) * 0.06, jz = (hash(q + 1) - 0.5) * 0.08;
          conts.push([cx + jx, y0 + j * Hc + hash(q + 9) * 0.012, cz + jz, yaw + (hash(q + 5) < 0.5 ? Math.PI : 0) + (hash(q + 6) - 0.5) * 0.004, boxOf(hash(q + 2), blk), 0.82 + hash(q + 3) * 0.22, s]);
        }
        if (r === 1 && !isStack && !isCanyon && hash(bay * 9.1 + sd) < 0.09) {               // pallets and drums in the aisle mouths
          const kind = ['pallet_stack', 'crate_stack', 'barrel'][Math.floor(hash(bay + sd * 3) * 3)];
          for (let u = 0; u < 3; u++) clutter[kind].push([cx + Math.sin(yaw) * (Lc / 2 + 1.2 + u * 1.5), y0, cz + Math.cos(yaw) * (Lc / 2 + 1.2 + u * 1.5), yaw + hash(bay + u) * 0.5, 1, null, s]);
        }
      }
    }
  }

  // ---- yard lighting: the library's cobra-head street lights (Street Lamp Pack 1, lamp_arm), scaled up to yard poles, in an
  // aisle behind the first row with the arm reaching out over the wall toward the lane (not on the quay, not under the RTGs)
  const poles = [];
  for (const [s, sd] of mastAt) {
    const side = sd ? 1 : -1; if ((sd === waterSide && (inZ(dock, s, 20) || onQuay(s, 20))) || nearRtg(s, 14) || nearSts(s, 16) || inZ(tunnel, s, 12)) continue;
    const t = side * (E(s) + R0 + ROW * 0.55), p = P(s, t); if (!clearOf(p.x, p.z, 3)) continue;
    poles.push([p.x, p.y - 0.02, p.z, Math.atan2(side * Math.cos(p.h), -side * Math.sin(p.h)), 1.75, null, s]);
    if (night) { const hx = p.x + Math.cos(p.h) * side * 5.2, hz = p.z - Math.sin(p.h) * side * 5.2; lamp(hx, p.y + 12.8, hz, SODIUM, 18, 0.5, 'flood'); masts.push(new THREE.Vector3(hx, p.y + 12.5, hz)); }
  }

  // ---- THE CANYON's rubber-tyred gantry cranes: two leg frames on tyres just behind the walls, two box girders across the
  // road 19.5 m up, the trolley with its cab, hoist ropes, the spreader and (on one) a box lifted over the lane
  const RTG_PAINT = [0xd6a21c, 0xd8d8d2, 0xd6a21c];
  rtgAt.forEach((s, k) => {
    const o = P(s, 0), tA = E(s) + 1.5, H = 19.5, paint = RTG_PAINT[k % RTG_PAINT.length], grey = 0x55585c;
    for (const sd of [-1, 1]) {
      const t = sd * tA;
      for (const a of [-3.6, 3.6]) { lbox(o, t, H / 2 + 1.2, a, 0.95, H - 2.4, 0.95, paint); lbox(o, t, 0.55, a, 0.75, 1.1, 1.5, 0x18191a); lbox(o, t, 0.55, a, 0.5, 0.42, 1.52, 0x3a3c3e); }   // legs, tyre pairs, hubs
      lbox(o, t, 1.55, 0, 1.25, 1.1, 9.8, paint); lbox(o, t, H - 0.2, 0, 1.3, 1.5, 9.8, paint);   // sill beam and top beam
      lstrut(o, [t, 2.2, -3.4], [t, H - 1.2, 3.4], 0.4, paint); lstrut(o, [t, 2.2, 3.4], [t, H - 1.2, -3.4], 0.4, paint);   // X bracing
      for (const a of [-4.4, 4.4]) lbox(o, t, 1.3, a, 0.3, 0.5, 0.25, 0xd8b020);                // bumpers
    }
    for (const a of [-3.6, 3.6]) { lbox(o, 0, H + 0.55, a, tA * 2 + 1.6, 1.6, 1.15, paint); lbox(o, 0, H + 1.45, a, tA * 2 + 1.6, 0.18, 0.5, grey); }   // girders, trolley rails
    lbox(o, tA - 0.4, H + 2.6, 0, 2.6, 2.6, 5.2, 0xd8d8d2, 0.92); lbox(o, tA - 0.4, H + 4.1, 0, 2.8, 0.25, 5.4, grey);   // diesel genset house
    const tT = (hash(s * 0.37) - 0.5) * tA * 0.9;
    lbox(o, tT, H + 2.3, 0, 3.6, 1.4, 8.2, 0xd8d8d2, 0.9);                                     // trolley
    lbox(o, tT + 1.9, H - 1.2, -2.6, 2.0, 2.3, 2.1, 0x3b4248, 1); lbox(o, tT + 1.9, H - 0.2, -2.6, 2.1, 0.12, 2.2, paint);   // operator's cab
    const lift = k === 1, hy = lift ? 8.6 + hash(s) * 2 : H - 4.5;
    for (const a of [-2.4, 2.4]) for (const c of [-0.9, 0.9]) lstrut(o, [tT + c, H + 1.4, a], [tT + c, hy + Hc + 0.5, a], 0.05, 0x2a2a2a);   // hoist ropes
    lbox(o, tT, hy + Hc + 0.25, 0, 2.5, 0.42, 6.2, 0xc49a22);                                   // spreader
    if (lift) { const p = P(s, tT); conts.push([p.x, p.y + hy, p.z, o.h, boxOf(hash(s * 3.3), k), 0.92, s]); }
    for (const sd of [-1, 1]) { const q = P(s, sd * tA); lamp(q.x, o.y + H + 1.4, q.z, SODIUM, 16, 0.5, 'flood'); masts.push(new THREE.Vector3(q.x, o.y + H, q.z)); }
    { const q = P(s, tA - 0.4); glows.push([q.x, o.y + H + 4.4, q.z, 0.22, 0xffa020, 0.8]); }   // amber beacon
  });

  // ---- THE BOX TUNNEL: a steel deck over the lane on H columns just behind the walls, cross girders every 6.5 m, containers
  // stacked one and two high on top; strip lights under the deck, hazard-striped header beams at both mouths
  const strips = [];
  if (tunnel) {
    const PITCH = 6.5, Hd = 6.4;
    for (let s = tunnel.s0 - 4; s <= tunnel.s1 + 4; s += PITCH) {
      const o = P(s, 0), e = E(s), o2 = P(s + PITCH, 0), L = Math.hypot(o2.x - o.x, o2.z - o.z) + 0.05, yaw = Math.atan2(o2.x - o.x, o2.z - o.z), half = e + 0.8;
      const mid = { x: (o.x + o2.x) / 2, z: (o.z + o2.z) / 2, y: o.y, h: yaw };
      for (const sd of [-1, 1]) { lbox(o, sd * (e + 0.45), Hd / 2, 0, 0.45, Hd, 0.5, 0x4a5056); lbox(o, sd * (e + 0.45), Hd / 2, 0, 0.12, Hd, 0.32, 0x3e4348); lbox(mid, sd * (e + 0.45), Hd, 0, 0.5, 0.9, L, 0x4a5056); }   // columns (H section) and edge beams
      lbox(o, 0, Hd, 0, half * 2 + 0.6, 0.9, 0.45, 0x4a5056);                                     // cross girder
      lbox(mid, 0, Hd + 0.6, 0, half * 2 + 0.4, 0.3, L, 0x55595e, 0.85);                         // deck plate
      for (const sd of [-1, 1]) lbox(mid, sd * half * 0.55, Hd - 0.5, 0, 0.12, 0.08, L * 0.8, 0xffffff, 1);   // light fitting housings
      for (const sd of [-1, 1]) { const p = P(s + PITCH / 2, sd * half * 0.55); strips.push([p.x, o.y + Hd - 0.56, p.z, yaw, L * 0.7]); }
      const nC = Math.floor((half * 2) / (Wc + 0.12));
      for (let c = 0; c < nC; c++) {
        const t = -half + 0.2 + (c + 0.5) * (Wc + 0.12), id = Math.floor(s * 7 + c * 31), tiers = hash(id) < 0.55 ? 1 : 2;
        if (hash(id * 3.1) < 0.08) continue;
        const p = P(s + PITCH / 2, t);
        for (let j = 0; j < tiers; j++) conts.push([p.x, o.y + Hd + 0.75 + j * Hc, p.z, yaw + (hash(id + j) < 0.5 ? Math.PI : 0), boxOf(hash(id + j * 5), Math.floor(s / 30)), 0.84 + hash(id + 2) * 0.18, s]);
      }
    }
    for (const s of [tunnel.s0 - 4, tunnel.s1 + 4 + PITCH * 0]) {   // header beams at the mouths, painted in hazard stripes
      const o = P(s, 0), half = E(s) + 0.8;
      for (let k = 0, w = 0.9; -half + k * w < half; k++) lbox(o, -half + (k + 0.5) * w, Hd - 0.25, s === tunnel.s0 - 4 ? -0.3 : 0.3, w, 0.5, 0.12, k % 2 ? 0x161616 : 0xd8b020, 0.95);
    }
  }
  // ---- the quay: apron, cope, face, fenders, ladders, bollards, barriers, crane rails (dressing geometry built below)
  const qPts = [];                                                                       // [s, x, z, h, y, tEdge] per sample where the basin meets the quay
  if (hasQuay) for (let i = iQ0; i <= iQ1; i++) if (qE[i]) qPts.push(i);
  // barriers on the wall line: one continuous line of grey precast blocks (the library's Jersey barrier) wherever the basin
  // is beside the road, 12 m past each end; with the invisible wall behind them nothing drives off the quay
  if (hasQuay) {
    const pts = []; for (let i = Math.max(2, iQ0 - 6); i <= Math.min(n - 3, iQ1 + 6); i++) { const h = tr.head[i], t = wS * (road.rw[i] + road.railOff + 0.28); pts.push([tr.px[i] - Math.cos(h) * t, tr.pz[i] + Math.sin(h) * t, i * ds, h]); }
    for (const [a, b] of walk(pts, 1.84, 1.81)) jerseys.push([(a[0] + b[0]) / 2, tr.py[Math.round(b[2] / ds)] - 0.01, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2, 1, null, b[2]]);
  }
  // cast-iron bollards on the cope every 16 m along the berth (never on the road: they stand 0.7 m in from the edge), fenders
  // every 14 m down the face, a ladder every 48 m in a recess
  const ladderAt = [];
  if (hasQuay) {
    for (let s = bA + 6; s < bB; s += 16) { const t = qAt(s); if (!t) continue; const q = P(s, wS * (t - 0.75)); bollards.push([q.x, q.y - 0.01, q.z, q.h + hash(s) * 0.4, 1, null, s]); }
    for (let s = iQ0 * ds + 10; s < iQ1 * ds - 4; s += 48) ladderAt.push(s);
    for (let s = iQ0 * ds + 3; s < iQ1 * ds - 2; s += 14) {
      const t = qAt(s); if (!t || ladderAt.some((l) => Math.abs(l - s) < 2.5)) continue; const o = P(s, 0), wy = wY(s) - o.y;
      lbox(o, wS * (t + 0.45), wy + 0.9, 0, 0.9, 2.6, 1.6, 0x141416);                          // cell fender: the rubber cone's body
      lbox(o, wS * (t + 0.95), wy + 1.0, 0, 0.18, 2.2, 2.2, 0x1e2124, 0.9);                     // its steel front panel
      lbox(o, wS * (t + 1.06), wy + 1.0, 0, 0.04, 2.0, 2.0, 0x2a2622, 0.8);                     // UHMW facing, scuffed
      lstrut(o, [wS * (t + 0.1), -0.25, -0.6], [wS * (t + 0.9), wy + 2.0, -0.6], 0.05, 0x3a3630); lstrut(o, [wS * (t + 0.1), -0.25, 0.6], [wS * (t + 0.9), wy + 2.0, 0.6], 0.05, 0x3a3630);   // chains
    }
    for (const s of ladderAt) {
      const t = qAt(s); if (!t) continue; const o = P(s, 0), wy = wY(s) - o.y, h = -wy + 2.2;
      for (const a of [-0.24, 0.24]) lbox(o, wS * (t + 0.08), -h / 2 + 0.9, a, 0.07, h + 1.8, 0.07, 0xb08a1c, 0.8);   // stiles, up past the cope as grab handles
      for (let y = 0.6; y > -h; y -= 0.3) lbox(o, wS * (t + 0.08), y, 0, 0.05, 0.05, 0.48, 0xb08a1c, 0.8);
    }
  }

  // ---- ship-to-shore cranes straddling the road: waterside legs on the apron 2 m from the edge, landside legs just behind
  // the far wall (gauge ~27 m), the portal beam 15 m over the lane, the boom from the backreach out over the ship
  const stsMk = (s, body) => {
    const o = P(s, 0), e = E(s), q = qAt(s) || e + 7, tW = wS * (q - 2.0), tL = -wS * (e + 1.8), H = 44, sill = 15.5, dark = 0x2b2e33, wht = 0xd8d8d2;
    const span = Math.abs(tW - tL), mid = (tW + tL) / 2;
    for (const t of [tW, tL]) {
      for (const a of [-9, 9]) {
        lbox(o, t, H / 2 + 1.0, a, 1.7, H - 2.0, 1.7, body);                                   // leg
        lbox(o, t, 1.1, a, 2.4, 1.5, 6.0, body); for (const w of [-2.2, -0.75, 0.75, 2.2]) lbox(o, t, 0.4, a + w, 1.0, 0.8, 1.0, dark);   // equaliser beam and wheel bogies
        lbox(o, t, 1.6, a + Math.sign(a) * 3.3, 0.5, 0.6, 0.4, 0xd8b020);                      // buffer
      }
      lbox(o, t, sill, 0, 1.4, 1.8, 19.8, body); lbox(o, t, H, 0, 1.6, 2.2, 20.4, body);          // portal sill and top beam along the rail
      lstrut(o, [t, sill + 1, -8.2], [t, H - 1, 8.2], 0.55, body); lstrut(o, [t, sill + 1, 8.2], [t, H - 1, -8.2], 0.55, body);   // X bracing
      for (const a of [-1, 1]) lbox(o, t, 0.12, a * 13, 0.12, 0.14, 26, 0x3c3c3e);              // the crane rail
    }
    for (const a of [-9, 9]) { lbox(o, mid, sill, a, span, 2.0, 1.6, body); lbox(o, mid, H, a, span, 2.2, 1.8, body); lstrut(o, [tL, sill + 1, a], [mid, H - 1.2, a], 0.5, body); lstrut(o, [tW, sill + 1, a], [mid, H - 1.2, a], 0.5, body); }   // portal beams across the lane, knee braces
    const b0 = -wS * (e + 22), b1 = wS * (q + 50), bl = Math.abs(b1 - b0), bm = (b0 + b1) / 2;
    for (const a of [-2.8, 2.8]) { lbox(o, bm, H + 2.4, a, bl, 0.9, 0.9, body); lbox(o, bm, H + 6.6, a, bl, 0.7, 0.7, body); }   // boom and girder chords
    for (let u = -bl / 2 + 2; u < bl / 2 - 1; u += 5) for (const a of [-2.8, 2.8]) { const t0 = bm + wS * u, t1 = bm + wS * (u + 5); lbox(o, t0, H + 4.5, a, 0.35, 4.0, 0.35, body); lstrut(o, [t0, H + 2.8, a], [t1, H + 6.3, a], 0.3, body); }   // lattice
    for (let u = -bl / 2 + 2; u < bl / 2; u += 10) lbox(o, bm + wS * u, H + 6.6, 0, 0.4, 0.4, 5.6, body);   // cross ties
    lbox(o, -wS * (e + 12), H + 9.5, 0, 12, 5.6, 9.5, wht, 0.86); lbox(o, -wS * (e + 12), H + 12.4, 0, 12.4, 0.3, 9.9, dark);   // machinery house
    const ax = wS * (q - 2.0), apex = H + 30;
    lstrut(o, [ax, H + 7, -2.6], [ax - wS * 3, apex, 0], 0.9, body); lstrut(o, [ax, H + 7, 2.6], [ax - wS * 3, apex, 0], 0.9, body);   // A-frame
    lstrut(o, [ax - wS * 14, H + 7, 0], [ax - wS * 3, apex, 0], 0.7, body);
    lstrut(o, [ax - wS * 3, apex, 0], [b1, H + 7, 0], 0.14, dark); lstrut(o, [ax - wS * 3, apex - 1, 0], [wS * (q + 24), H + 7, 0], 0.14, dark);   // forestays
    lstrut(o, [ax - wS * 3, apex, 0], [b0, H + 7, 0], 0.14, dark);                              // backstay
    const tT = wS * (q + 14 + hash(s) * 18);
    lbox(o, tT, H + 3.2, 0, 5.4, 2.4, 6.2, dark); lbox(o, tT - wS * 1.2, H - 0.6, -2.4, 2.6, 2.6, 2.8, wht, 0.9);   // trolley and the cab under it
    const hy = 18 + hash(s + 2) * 14;
    for (const a of [-2.6, 2.6]) for (const c of [-1, 1]) lstrut(o, [tT + c, H + 2.0, a], [tT + c, hy + 0.5, a], 0.06, 0x2a2a2a);   // hoist ropes
    lbox(o, tT, hy + 0.3, 0, 2.6, 0.55, 12.4, 0xc49a22);                                       // 40 ft spreader
    for (const t of [-wS * (e + 1), tT]) { const p = P(s, t); lamp(p.x, o.y + H + 0.6, p.z, SODIUM, 30, 0.7, 'flood'); }
    masts.push(new THREE.Vector3(P(s, mid).x, o.y + H - 2, P(s, mid).z));
    for (const [t, up] of [[ax - wS * 3, apex + 0.6], [b1, H + 7], [b0, H + 7]]) { const p = P(s, t); lamp(p.x, o.y + up, p.z, RED, 6, 0.3, 'lamp'); }
  };
  const STS_PAINT = [0xd4d6d2, 0x2f5f8a, 0xd4d6d2];
  stsAt.forEach((s, k) => stsMk(s, STS_PAINT[k % STS_PAINT.length]));

  // [imp] the moored ship (ship_container: 180 m feeder, 29 m beam, hull 21.8 m keel to rail, origin at the keel, bow +Z)
  // alongside the berth, 10 m draft, its holds filled with container stacks in 40 ft bays, mooring lines up from the bollards
  const shipInfo = A && A.propInfo && A.propInfo('ship_container'), ships = [];
  if (shipInfo && hasQuay && bB - bA > 150) {
    const o = P(sShip, 0), beam = 29.3, DRAFT = 10, RAIL = 21.8, tC = wS * (qAt(sShip) + 2.4 + beam / 2);
    const ax = Math.sin(o.h), az = Math.cos(o.h), rx = -Math.cos(o.h), rz = Math.sin(o.h);   // along the road / to its right
    const at = (a, c) => ({ x: o.x + rx * tC + ax * a + rx * c, z: o.z + rz * tC + az * a + rz * c });
    const c0 = at(0, 0), keel = wY(sShip) - DRAFT, deck = keel + RAIL;
    ships.push({ name: 'ship_container', lod: 'ship_container_lod', x: c0.x, y: keel, z: c0.z, yaw: o.h + (wS > 0 ? Math.PI : 0), s: sShip });
    const bow = wS > 0 ? -1 : 1;
    for (let a = -50; a <= 46; a += 12.9) for (let c = -4; c <= 4; c++) {
      const top = 2 + Math.floor(hash(a * 0.37 + c * 1.9) * 4.6) + (Math.abs(c) > 3 ? -1 : 0);
      if (hash(a * 1.3 + c * 0.7) < 0.06) continue;
      for (let j = 0; j < top; j++) for (const d of [-3.1, 3.1]) {
        const p = at(bow * (a + d), c * (Wc + 0.12)), id = Math.floor(a * 5 + c * 17 + j * 91 + (d > 0 ? 7 : 0));
        conts.push([p.x, deck - 2 * Hc + 0.2 + j * Hc, p.z, o.h, boxOf(hash(id), Math.floor(a / 13) + c * 7), 0.86 + hash(id + 1) * 0.14, sShip + a]);
      }
    }
    for (const [a, c, up, hex, k, r] of [[-56, 0, RAIL + 18, WHITE_LED, 8, 0.4], [54, 0, RAIL + 9, WHITE_LED, 7, 0.35], [-56, -11, RAIL + 2, SODIUM, 10, 0.4], [-56, 11, RAIL + 2, SODIUM, 10, 0.4],
      [54, -10, RAIL + 2, SODIUM, 9, 0.4], [54, 10, RAIL + 2, SODIUM, 9, 0.4], [-60, 0, RAIL + 30, WHITE_LED, 5, 0.3], [-62, -14.2, RAIL + 14, RED, 4, 0.25], [-62, 14.2, RAIL + 14, 0x30ff60, 4, 0.25]]) {
      const p = at(bow * a, wS * c); lamp(p.x, keel + up, p.z, hex, k, r, hex === WHITE_LED || hex === SODIUM ? 'flood' : 'lamp');
    }
    masts.push(new THREE.Vector3(at(bow * -50, 0).x, deck + 6, at(bow * -50, 0).z), new THREE.Vector3(at(bow * 50, 0).x, deck + 6, at(bow * 50, 0).z));
    // mooring lines: head, breast and stern lines from the nearest bollard up to the rail on the quay side
    const side = -wS * (beam / 2 - 0.8);
    for (const a of [-84, -66, -24, 22, 64, 82]) {
      const want = sShip + a, bl = bollards.reduce((m, b) => (Math.abs(b[6] - want) < Math.abs(m[6] - want) ? b : m), bollards[0]); if (!bl) break;
      const d = at(a + (a < 0 ? -10 : 10) * (Math.abs(a) > 50 ? 1 : 0), side);
      strut(bl[0], bl[1] + 0.5, bl[2], d.x, deck, d.z, 0.07, 0x8a8270, 0.8);
    }
  }

  // ---- across the basin: the other terminal in the haze. A finger pier 70 m wide ~330 m out, its stacks, three mobile
  // harbour cranes on its edge facing us (crane_mhc) and a feeder (ship_coaster) alongside it
  const cranes = [], farConts = [];
  if (hasQuay && level.waterY) {
    const D0 = 330, D1 = 400, pierS0 = Math.max(dock ? dock.s0 : 0, iQ0 * ds), pierS1 = Math.min(dock ? dock.s1 : 1e9, iQ1 * ds), qq = (s) => qAt(Math.min(Math.max(s, iQ0 * ds), iQ1 * ds)) || E(s) + 7;
    const pierAt = (s, d) => P(s, wS * (qq(s) + d));
    for (let s = pierS0 - 10; s < pierS1 + 10; s += 12) {
      const a = pierAt(s, (D0 + D1) / 2), b = pierAt(s + 12, (D0 + D1) / 2), L = Math.hypot(b.x - a.x, b.z - a.z) + 0.6, yaw = Math.atan2(b.x - a.x, b.z - a.z), y = a.y;
      box((a.x + b.x) / 2, y - 4.2, (a.z + b.z) / 2, D1 - D0, 8.6, L, yaw, 0x8a8984, 0.9);                  // the pier deck down into the water
      const w0 = pierAt(s, D0 - 0.2), w1 = pierAt(s + 12, D0 - 0.2);
      box((w0.x + w1.x) / 2, y - WATER_DROP + 0.1, (w0.z + w1.z) / 2, 0.3, 0.7, L, yaw, 0x2c3a2a, 0.8);                  // weed at the waterline
    }
    for (let s = pierS0; s < pierS1; s += 6.6) for (let r = 0; r < 12; r++) {
      if (r === 5 || r === 6) continue;                                                                   // the pier's own lane
      const p = pierAt(s, D0 + 14 + r * ROW), p2 = pierAt(s + 1, D0 + 14 + r * ROW), id = Math.floor(s * 3 + r * 17), tiers = 1 + Math.floor(hash(id) * 4.4);
      if (hash(id * 1.7) < 0.1) continue;
      for (let j = 0; j < tiers; j++) farConts.push([p.x, p.y - 0.02 + j * Hc, p.z, Math.atan2(p2.x - p.x, p2.z - p.z), boxOf(hash(id + j * 13), Math.floor(s / 40) + r), 0.8 + hash(id + j) * 0.2, s]);
    }
    if (A && A.propInfo && A.propInfo('crane_mhc')) for (const f of [0.22, 0.48, 0.74]) {
      const s = pierS0 + (pierS1 - pierS0) * f, o = pierAt(s, D0 + 7);
      const yaw = Math.atan2(wS * Math.cos(o.h), -wS * Math.sin(o.h)) + (hash(f * 9) - 0.5) * 0.6;   // boom toward our quay
      cranes.push([o.x, o.y - 0.02, o.z, yaw, 1, null, s]);
      const fx = Math.sin(yaw), fz = Math.cos(yaw); lamp(o.x, o.y + 48.6, o.z, RED, 6, 0.3, 'lamp'); lamp(o.x + fx * 52, o.y + 47.5, o.z + fz * 52, RED, 6, 0.3, 'lamp');
    }
    if (A.propInfo && A.propInfo('ship_coaster')) {
      const s = (pierS0 + pierS1) / 2 + 40, p = pierAt(s, D0 - 10), wy2 = level.waterY(p.x, p.z, s);
      if (wy2 > -1e8) { ships.push({ name: 'ship_coaster', x: p.x, y: wy2 - 5.2, z: p.z, yaw: p.h + (wS > 0 ? 0 : Math.PI), s }); lamp(p.x, wy2 + 20, p.z, WHITE_LED, 4, 0.3, 'lamp'); }
    }
  }

  // [imp] steel safety bollards (bollard_steel): round every yard light pole, along the cafe's frontage, and a terminal entry
  // for the cafe lot: two red-and-white boom barriers on their housings, a bollard at each housing
  const bolls = [];
  if (A && A.propInfo && A.propInfo('bollard_steel')) {
    const bl = bolls, booms = [];
    for (const c of poles) for (let k = 0; k < 3; k++) { const a = c[3] + Math.PI + (k - 1) * 0.9; bl.push([c[0] + Math.sin(a) * 1.1, c[1], c[2] + Math.cos(a) * 1.1, 0, 1, null, c[6]]); }
    if (cafe) {
      const side = cafe.sd ? 1 : -1;
      for (let a = -21; a <= 21; a += 2.6) { if (Math.abs(a) < 5.4) continue; const p = P(cafe.s + a, side * (E(cafe.s + a) + 0.55)); bl.push([p.x, p.y - 0.02, p.z, 0, 1, null, cafe.s + a]); }
      for (const dir of [-1, 1]) {
        const h = P(cafe.s + dir * 4.6, side * (E(cafe.s) + 1.1)), b = P(cafe.s + dir * 4.6, side * (E(cafe.s) + 2.1));
        bl.push([b.x, b.y - 0.02, b.z, 0, 1, null, cafe.s]); booms.push({ x: h.x, y: h.y, z: h.z, h: h.h, dir });
      }
    }
    for (const b of booms) {   // housing (yellow box), the 4.2 m arm in red and white bands on its pivot, a fork rest at the far end
      const ax = Math.sin(b.h) * -b.dir, az = Math.cos(b.h) * -b.dir;
      box(b.x, b.y + 0.55, b.z, 0.4, 1.1, 0.4, b.h, 0xd8b020, 0.9);
      for (let k = 0; k < 7; k++) { const u = 0.35 + k * 0.6; box(b.x + ax * u, b.y + 0.95, b.z + az * u, 0.07, 0.09, 0.6, b.h, k % 2 ? 0xe8e8e2 : 0xc0221a, 1); }
      box(b.x + ax * 4.35, b.y + 0.45, b.z + az * 4.35, 0.08, 0.9, 0.08, b.h, 0x9a9a96, 0.9);
    }
  }
  // ---- THE STACK: a tall mast on top of the pyramid, floods all round
  if (stack && night) {
    const inS = stackSide ? 1 : -1, c = P(big.sApex, inS * big.radius), y = c.y + 6 * Hc, H = 26;
    box(c.x, y + H / 2, c.z, 0.5, H, 0.5, 0, 0x6e7276);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const fx = c.x + Math.sin(a) * 1.4, fz = c.z + Math.cos(a) * 1.4; box(fx, y + H - 0.3, fz, 0.7, 0.5, 0.42, a, 0x2a2c2f, 1, 0.5); glows.push([fx, y + H - 0.58, fz, 0.26, SODIUM]); }
    lamp(c.x, y + H + 1, c.z, RED, 5, 0.2, 'lamp');
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { lamp(c.x + Math.sin(a) * 2, y + H - 0.6, c.z + Math.cos(a) * 2, SODIUM, 22, 0.6, 'flood', false); }
    masts.push(new THREE.Vector3(c.x, y + H - 1, c.z));
  }

  // ---- build: containers (chunked, culled), steelwork, quay surfaces, lamp faces, barriers, clutter
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(), e3 = new THREE.Euler();
  const chunks = [];
  {
    let parts = A ? await A.loadPropMeshes('container_20').catch(() => []) : [];
    if (!parts.length) parts = [{ geometry: new THREE.BoxGeometry(Wc, Hc, Lc).translate(0, Hc / 2, 0), material: new THREE.MeshStandardMaterial({ color: 0xbcbcbc, roughness: 0.6, metalness: 0.2 }) }];
    const partsQ = A ? await A.loadPropMeshes('container_q').catch(() => []) : [];
    // the variant: aCv moves every map lookup to that box's part of the atlas (container_20: +0.5 on v per livery;
    // container_q: a 2 x 2 atlas, aCv = 0..3 -> +0.5 on u for odd, +0.5 on v for 2 and 3)
    const UVS = ['Map', 'NormalMap', 'RoughnessMap', 'MetalnessMap', 'AoMap', 'EmissiveMap'], KEYS = ['MAP', 'NORMALMAP', 'ROUGHNESSMAP', 'METALNESSMAP', 'AOMAP', 'EMISSIVEMAP'];
    const variantMat = (m, quad) => chainCompile(Object.assign(m.clone(), { envMapIntensity: 0.55 }), (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCv;').replace('#include <uv_vertex>', '#include <uv_vertex>\n' +
        KEYS.map((k, i) => `#ifdef USE_${k}\n v${UVS[i]}Uv${quad ? ' += vec2(mod(aCv, 2.0), floor(aCv * 0.5 + 0.01)) * 0.5' : '.y += aCv * 0.5'};\n#endif`).join('\n'));
    }, quad ? 'container4q' : 'container2v');
    const sets = [{ parts, mats: parts.map((p) => variantMat(p.material, false)), pick: (c) => c[4] < 2 || !partsQ.length, cv: (c) => (c[4] < 2 ? c[4] : c[4] === 5 ? 1 : 0) }];
    if (partsQ.length) sets.push({ parts: partsQ, mats: partsQ.map((p) => variantMat(p.material, true)), pick: (c) => c[4] >= 2, cv: (c) => c[4] - 2 });
    const CH = 140;
    for (const [list0, far] of [[conts, false], [farConts, true]]) {
      const groups = new Map();
      for (const c of list0) { const key = Math.floor(c[0] / CH) + ',' + Math.floor(c[2] / CH); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(c); }
      for (const [, all] of groups) {
        let cx = 0, cz = 0; for (const c of all) { cx += c[0]; cz += c[2]; } cx /= all.length; cz /= all.length;
        const grp = new THREE.Group(); grp.name = far ? 'harbor:farContainers' : 'harbor:containers';
        for (const set of sets) {
          const list = all.filter(set.pick); if (!list.length) continue;
          set.parts.forEach((part, pi) => {
            const geo = part.geometry.clone(); geo.setAttribute('aCv', new THREE.InstancedBufferAttribute(Float32Array.from(list, set.cv), 1));
            const im = new THREE.InstancedMesh(geo, set.mats[pi], list.length);
            list.forEach((c, i) => { M.compose(v.set(c[0], c[1], c[2]), q.setFromAxisAngle(up, c[3]), sc.set(1, 1, 1)); im.setMatrixAt(i, M); im.setColorAt(i, col.setScalar(c[5])); });   // brightness only: no hue
            im.castShadow = !far; im.receiveShadow = true; im.computeBoundingSphere(); im.frustumCulled = true; grp.add(im);
          });
        }
        level.root.add(grp); chunks.push({ grp, x: cx, z: cz, r: far ? 900 : 460 });
      }
    }
  }
  {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.3, envMapIntensity: 0.5 }), Math.max(1, boxes.length));
    boxes.forEach((b, i) => { M.compose(v.set(b[0], b[1], b[2]), q.setFromEuler(e3.set(b[9] || 0, b[6], 0, 'YXZ')), sc.set(b[3], b[4], b[5])); im.setMatrixAt(i, M); im.setColorAt(i, col.set(b[7]).multiplyScalar(b[8])); });
    im.count = boxes.length; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'harbor:steel'; level.root.add(im);
  }
  // the quay surfaces as real meshes: the apron slab (concrete, darker and oil-stained toward the edge, the yellow safety line
  // and the crane rail let into it), the cope (a raised kerb with a yellow nosing) and the face down into the water (streaked
  // concrete, the tidal band dark with weed, black below)
  if (qPts.length > 4) {
    const tx = async (name) => (A && A.loadTexSet ? await A.loadTexSet(name).catch(() => null) : null);
    const [TC, TW] = await Promise.all([tx('concrete'), tx('concrete_streak')]);
    const mat = (T, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.rough ?? 1, metalness: 0, envMapIntensity: 0.55, vertexColors: true, side: o.side ?? THREE.FrontSide }); if (T) { m.map = T.map; m.normalMap = T.normalMap; m.roughnessMap = T.armMap; } return m; };
    const strip = (rows, T, opt) => {   // rows: per sample [[x, y, z, u, v, r, g, b] ...] (same count per sample): a quad strip between them
      const pos = [], uv = [], cl = [], idx = [], K = rows[0].length;
      rows.forEach((row, j) => { for (const p of row) { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); cl.push(p[5], p[6], p[7]); } if (j) for (let k = 0; k < K - 1; k++) { const a = (j - 1) * K + k, b = a + 1, c = a + K, d = c + 1; idx.push(a, c, b, b, c, d); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
      g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat(T, opt)); m.receiveShadow = true; m.castShadow = !!(opt && opt.cast); m.name = 'harbor:quay'; level.root.add(m); return m;
    };
    const flip = wS > 0;   // winding: keep the strips facing up / out over the water
    const apron = [], face = [], cope = [], line = [], rail = [];
    let run = 0, prev = null;
    for (const i of qPts) {
      const s = i * ds, e = E(s), t = qE[i], o = P(s, 0), y = o.y, wy = wY(s);
      if (prev) run += Math.hypot(o.x - prev.x, o.z - prev.z); prev = o;
      const pt = (tt, yy, u, vv, c) => { const p = P(s, wS * tt); return [p.x, yy, p.z, u, vv, c[0], c[1], c[2]]; };
      const g = (k) => [k, k, k * 0.985];
      const oil = 0.86 + hash(Math.floor(s / 9)) * 0.1;
      const ap = [pt(e - 0.1, y + 0.025, -(e - 0.1) / 4, run / 4, g(0.95)), pt(e + 2.5, y + 0.03, -(e + 2.5) / 4, run / 4, g(0.9 * oil)), pt(t - 1.4, y + 0.03, -(t - 1.4) / 4, run / 4, g(0.8 * oil)), pt(t - 0.3, y + 0.03, -(t - 0.3) / 4, run / 4, g(0.74))];
      apron.push(flip ? ap.reverse() : ap);
      const ln = [pt(t - 1.25, y + 0.036, 0, run, [0.62, 0.48, 0.08]), pt(t - 1.1, y + 0.036, 1, run, [0.62, 0.48, 0.08])]; line.push(flip ? ln.reverse() : ln);   // yellow safety line
      const rl = [pt(t - 2.1, y + 0.036, 0, run, [0.16, 0.16, 0.17]), pt(t - 1.9, y + 0.036, 1, run, [0.2, 0.2, 0.21])]; rail.push(flip ? rl.reverse() : rl);         // crane rail
      const cp = [pt(t - 0.3, y + 0.03, 0, run / 3, g(0.7)), pt(t - 0.3, y + 0.24, 0.06, run / 3, g(0.78)), pt(t - 0.02, y + 0.26, 0.12, run / 3, [0.78, 0.6, 0.1]), pt(t + 0.02, y + 0.2, 0.15, run / 3, [0.7, 0.54, 0.09])];
      cope.push(flip ? cp.reverse() : cp);
      const fc = [pt(t + 0.02, y + 0.2, run / 4, 0, g(0.7)), pt(t + 0.02, wy + 1.0, run / 4, (y - wy - 0.8) / 4, g(0.62)), pt(t + 0.02, wy + 0.35, run / 4, (y - wy - 0.35) / 4, [0.27, 0.3, 0.22]), pt(t + 0.02, wy - 0.6, run / 4, (y - wy + 0.6) / 4, [0.14, 0.17, 0.13]), pt(t + 0.02, wy - 9, run / 4, (y - wy + 9) / 4, [0.05, 0.06, 0.06])];
      face.push(flip ? fc.reverse() : fc);
    }
    strip(apron, TC); strip(line, null, { rough: 0.7 }); strip(rail, null, { rough: 0.4 }); strip(cope, TC, { cast: true }); strip(face, TW, { side: THREE.DoubleSide });
    // the basin's ends: a face from the wall out to the edge where the quay turns away from the water
    for (const i of [qPts[0], qPts[qPts.length - 1]]) {
      const s = i * ds, e = E(s), t = qE[i], o = P(s, 0), dir = i === qPts[0] ? -1 : 1;
      lbox(o, wS * (e + t) / 2, -(o.y - wY(s)) / 2 - 2.5, dir * 0.3, t - e, o.y - wY(s) + 5.2, 0.6, 0x7c7a74, 0.85);
    }
  }
  if (night && glows.length) {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshBasicMaterial({ toneMapped: false, fog: true }), glows.length);
    glows.forEach((g, i) => { M.compose(v.set(g[0], g[1], g[2]), q.identity(), sc.set(g[3], g[3] * 0.45, g[3])); im.setMatrixAt(i, M); im.setColorAt(i, col.set(g[4]).multiplyScalar((g[5] ?? 1) * (g[4] === RED ? 3 : 7))); });
    im.frustumCulled = false; im.name = 'harbor:lamps'; level.root.add(im);
  }
  if (strips.length) {   // [tunnel] the strip lights: unlit faces bright enough to read in the shade under the deck, fogged like the rest
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.03, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true, fog: true }), strips.length);
    strips.forEach((g, i) => { M.compose(v.set(g[0], g[1], g[2]), q.setFromAxisAngle(up, g[3]), sc.set(1, 1, g[4])); im.setMatrixAt(i, M); im.setColorAt(i, col.set(0xeef2ff).multiplyScalar(night ? 6 : 2.2)); });
    im.frustumCulled = false; im.name = 'harbor:tunnelLights'; level.root.add(im);
  }
  const inst = async (name, list, o = {}) => {
    if (!A || !list.length) return 0; const parts = await A.loadPropMeshes(name).catch(() => []); if (!parts.length) return 0;
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, list.length);
      list.forEach((c, i) => { M.compose(v.set(c[0], c[1], c[2]), q.setFromAxisAngle(up, c[3]), sc.setScalar(c[4] || 1)); im.setMatrixAt(i, M); });
      im.castShadow = o.cast !== false; im.receiveShadow = true; im.computeBoundingSphere(); im.frustumCulled = true; im.name = 'harbor:' + name; level.root.add(im);
    }
    return list.length;
  };
  await inst('jersey_barrier', jerseys);                                                  // precast concrete barriers along the quay
  await inst('st_dockbollard', bollards); await inst('lamp_arm', poles); await inst('crane_mhc', cranes, { cast: false });
  // [imp] the ships: one mesh set each (a THREE.LOD swaps the 60k-tri moored ship for its 20k-tri version past 420 m)
  for (const sh of ships) {
    const near = await A.loadPropMeshes(sh.name).catch(() => []); if (!near.length) continue;
    const far = sh.lod ? await A.loadPropMeshes(sh.lod).catch(() => []) : [];
    const grp = (parts) => { const g = new THREE.Group(); for (const p of parts) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = true; m.receiveShadow = true; g.add(m); } return g; };
    const obj = far.length ? new THREE.LOD() : grp(near);
    if (far.length) { obj.addLevel(grp(near), 0); obj.addLevel(grp(far), 420); }
    obj.position.set(sh.x, sh.y, sh.z); obj.rotation.y = sh.yaw; obj.name = 'harbor:' + sh.name; level.root.add(obj);
  }
  if (bolls.length) { await inst('bollard_steel', bolls); level.harborBollards = bolls.length; }
  if (cafe) { const side = cafe.sd ? 1 : -1, o = P(cafe.s, side * (E(cafe.s) + 0.4 + 14.5)), fx = Math.cos(o.h) * side, fz = -Math.sin(o.h) * side; await inst('bld_cafe', [[o.x, o.y - 0.02, o.z, Math.atan2(fx, fz) + Math.PI / 2, 1, null, cafe.s]]); }   // front (model -X) toward the road
  for (const k of Object.keys(clutter)) await inst(k, clutter[k]);
  for (const [k, l] of Object.entries(closureProps(level))) await inst(k, l);   // the two ends of the course

  // ---- six real lights follow the camera from mast to mast. A light never jumps while lit: it fades out over 0.7 s, moves,
  // and fades back in. Every lamp's halo strength follows its distance, so lamps join and leave the halo pass at zero.
  const pool = []; if (night && masts.length) for (let k = 0; k < 6; k++) { const Lt = new THREE.PointLight(SODIUM, 0, 150, 1.8); Lt.position.copy(masts[k % masts.length]); Lt.userData = { at: masts[k % masts.length], to: null, k: 0 }; level.root.add(Lt); level.lamps.push(Lt); pool.push(Lt); }
  const FULL = 2600, heads = level.lampHeads.map((h) => ({ h, base: h.color.clone() }));
  let acc = 1;
  level.updaters.push((dt, t, cam) => {
    if (!cam) return; const cp = cam.position; dt = Math.min(dt || 0.016, 0.1);
    if ((acc += dt) > 0.3) {
      acc = 0;
      for (const m of masts) m._d = m.distanceToSquared(cp);
      const near = masts.slice().sort((a2, b2) => a2._d - b2._d).slice(0, pool.length), used = new Set(pool.map((Lt) => Lt.userData.to || Lt.userData.at));
      for (const Lt of pool) { const u = Lt.userData; if (u.to || near.includes(u.at)) continue; const want = near.find((m) => !used.has(m)); if (want) { u.to = want; used.add(want); } }
      for (const c of chunks) c.grp.visible = (c.x - cp.x) ** 2 + (c.z - cp.z) ** 2 < c.r * c.r;
    }
    if (!pool.length) return;
    for (const Lt of pool) { const u = Lt.userData; if (u.to) { u.k -= dt / 0.7; if (u.k <= 0) { u.k = 0; u.at = u.to; u.to = null; Lt.position.copy(u.at); } } else if (u.k < 1) u.k = Math.min(1, u.k + dt / 0.7); Lt.intensity = FULL * u.k * u.k * (3 - 2 * u.k); }
    for (const e of heads) { const d = e.h.position.distanceTo(cp), f = 1 - Math.min(1, Math.max(0, (d - 120) / 80)); e.h.color.copy(e.base).multiplyScalar(f * f * (3 - 2 * f)); }
  });
  // ---- [assets] navigation buoys (the user's lateral buoy model) out in the basin: they heave, pitch and roll on the swell
  // (one InstancedMesh, posed every frame: a handful of instances) and their lanterns flash (Fl R 4 s), day and night
  let nB = 0;
  if (A && A.propInfo && A.propInfo('nav_buoy') && level.waterY && hasQuay) {
    const spots = [];
    for (let s = iQ0 * ds - 20, k = 0; s < iQ1 * ds + 30; s += 70, k++) { const t = wS * ((qAt(Math.min(Math.max(s, iQ0 * ds), iQ1 * ds)) || 20) + 90 + hash(k * 2.3) * 150); spots.push([s, t]); }
    const B = spots.map(([s0, t], k) => { const p = P(s0, t); return { x: p.x, z: p.z, y: level.waterY(p.x, p.z, s0), ph: hash(k * 5.1) * 6.28, yaw: hash(k * 7.7) * 6.28, k }; }).filter((b) => b.y > -1e8 && (!terr || terr.height(b.x, b.z) < b.y - 2));
    const parts = await A.loadPropMeshes('nav_buoy').catch(() => []);
    if (parts.length && B.length) {
      const ims = parts.map((part) => { const im = new THREE.InstancedMesh(part.geometry, part.material, B.length); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'harbor:buoy'; level.root.add(im); return im; });
      const lantern = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 6), new THREE.MeshBasicMaterial({ color: 0xff2010, toneMapped: false, fog: true }), B.length);
      lantern.frustumCulled = false; lantern.name = 'harbor:buoyLights'; level.root.add(lantern);
      const eu = new THREE.Euler(), off = new THREE.Vector3(), cB = new THREE.Color();
      const pose = (t) => {
        B.forEach((b, i) => {
          const w = t * 0.9 + b.ph, heave = Math.sin(w) * 0.16 + Math.sin(w * 1.7 + 1.3) * 0.06;
          eu.set(Math.sin(w + 0.9) * 0.07, b.yaw + Math.sin(t * 0.05 + b.ph) * 0.3, Math.sin(w * 0.8 + 2.1) * 0.06, 'YXZ'); q.setFromEuler(eu);
          M.compose(v.set(b.x, b.y - 1.1 + heave, b.z), q, sc.set(1, 1, 1)); for (const im of ims) im.setMatrixAt(i, M);
          off.set(0, 4.42, 0).applyQuaternion(q); const on = ((t + b.k * 0.37) % 4) < 0.5;   // flashing red, every 4 s
          M.compose(v.set(b.x + off.x, b.y - 1.1 + heave + off.y, b.z + off.z), q, sc.setScalar(on ? 1 : 0.4)); lantern.setMatrixAt(i, M); lantern.setColorAt(i, cB.set(0xff2010).multiplyScalar(on ? (night ? 14 : 5) : 0.15));
        });
        for (const im of ims) im.instanceMatrix.needsUpdate = true; lantern.instanceMatrix.needsUpdate = true; if (lantern.instanceColor) lantern.instanceColor.needsUpdate = true;
      };
      pose(0); level.updaters.push((dt, t) => pose(t || 0)); nB = B.length;
    }
  }
  level.harborStats = { tunnel: strips.length, buoys: nB, rtg: rtgAt.length, sts: stsAt.length, farCranes: cranes.length, containers: conts.length, farContainers: farConts.length, chunks: chunks.length, boxes: boxes.length, jerseys: jerseys.length, bollards: bollards.length, quay: qPts.length, berth: [Math.round(bA), Math.round(bB)], lamps: level.lampHeads.length, masts: masts.length };
}
