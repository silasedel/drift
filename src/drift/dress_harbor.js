// HARBOR YARD: a container port at first light, in sea fog. [td]
// The edge of the road is the container stacks themselves: the road's barrier is an invisible wall at the paved edge
// (maps.js barrierShow: []) and row 0 of every block stands with its long side on that line. Containers are the library's
// real 20 ft boxes of Industrial Props Pack 1 (Container_01: red, rust-streaked; Container_02: blue), each with its own paint,
// rust, stencils, corrugation and door gear baked onto one 12-triangle box with a two-variant atlas (container_20.glb). They are
// instanced in 140 m chunks, the variant picked per instance in the shader (aCv shifts the atlas v), so ~12,000 boxes in both
// liveries still cost one draw call per chunk. No paint tints: only a subtle per-box brightness (sun-fade / grime).
// Water-filled barriers close off the quay; ship-to-shore cranes straddle the quay apron; a ship lies alongside. Turn 3
// (track tag 'stack') is THE STACK: concentric rings of containers stepping up to a pyramid inside the half-circle.
// High masts with sodium floods feed the shared lamp list (halo pass); six real point lights follow the camera mast to mast.
import * as THREE from 'three';
import { hash, closureProps } from './dress_kit.js';
import { chainCompile } from '../run/atmos.js';

const SODIUM = 0xffa040, RED = 0xff2a18, COOL = 0xcfe2ff, WHITE_LED = 0xe8eeff;
// which of the two real boxes: owners' boxes cluster, so each block leans red or blue and single boxes still mix in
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

export async function dressHarbor(level, A) {
  const { track: tr, road, def } = level, ds = tr.ds, n = tr.n;
  const E = (s) => tr.val('rw', s) + road.railOff;                                        // centre line to the (invisible) wall
  const P = (s, t) => { const h = tr.heading(s); return { x: tr.x(s) - Math.cos(h) * t, z: tr.z(s) + Math.sin(h) * t, h, y: tr.y(s) }; };
  const boxes = [], conts = [], glows = [], masts = [], waterB = [], bollards = [], clutter = { pallet_stack: [], crate_stack: [], barrel: [] };
  const box = (x, y, z, sx, sy, sz, yaw, hex, k = 1, pitch = 0) => boxes.push([x, y, z, sx, sy, sz, yaw, hex, k, pitch]);
  const lbox = (o, dt, up, al, sx, sy, sz, hex, k = 1, pitch = 0) => box(o.x - Math.cos(o.h) * dt + Math.sin(o.h) * al, o.y + up, o.z + Math.sin(o.h) * dt + Math.cos(o.h) * al, sx, sy, sz, o.h, hex, k, pitch);   // road frame: dt across (+ right), al along
  const night = !!def.night;
  const lamp = (x, y, z, hex, k, radius = 0.5, kind = 'flood', glow = true) => { if (!night) return; level.lampHeads.push({ position: new THREE.Vector3(x, y, z), color: new THREE.Color(hex).multiplyScalar(k), radius, kind, dir: new THREE.Vector3(0, -1, 0) }); if (glow) glows.push([x, y, z, radius, hex]); };
  // distance from (x, z) to the nearest point of ANY leg of the road, and the wall offset there
  const _pr = {}; const clearOf = (x, z, need) => { tr.project(x, z, -1, _pr); return _pr.d - E(_pr.s) >= need; };

  // ---- where things are
  const waterSide = (def.riverSide ?? -1) < 0 ? 0 : 1;                                   // rail index (0 = left) on the water
  let sQa = 1e9, sQb = -1e9; for (let i = 0; i < n; i++) if (tr.ch.river[i] > 40) { sQa = Math.min(sQa, i * ds); sQb = Math.max(sQb, i * ds); }
  const quayZone = (s) => s > sQa - 46 && s < sQb + 46;
  const edgeG = (tr.tags || []).find((g) => g.tag === 'quayedge'), openEdge = (s, pad = 0) => !!edgeG && s > edgeG.s0 - pad && s < edgeG.s1 + pad;   // [assets] nothing between road and water
  const stack = (tr.tags || []).find((g) => g.tag === 'stack'), big = road.corners.reduce((m, c) => (c.angle > m.angle ? c : m), road.corners[0]);
  const stackSide = big.dir === 'R' ? 1 : 0, inStack = (s, pad = 0) => stack && s > stack.s0 - pad && s < stack.s1 + pad;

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
      // walk the row line in bays: exact points every `pitch` metres along it, one container per chord
      const pitch = Lc + (r === 0 ? 0.14 : 0.3), bays = walk(pts, pitch, Lc);
      let bay = 0;
      for (const [A0, B0] of bays) {
        bay++;
        const cx = (A0[0] + B0[0]) / 2, cz = (A0[1] + B0[1]) / 2, s = (A0[2] + B0[2]) / 2, yaw = Math.atan2(B0[0] - A0[0], B0[1] - A0[1]), a = A0;
        const isStack = sd === stackSide && inStack(s, 10);
        if (r >= (isStack ? 14 : 5)) continue;
        if (sd === waterSide && quayZone(s)) continue;                                       // the quay apron belongs to the cranes
        if (inCafe(s, sd)) continue;
        if (r > 0 && !isStack && (bay % 8 === 0 || nearMast(s, sd, 5))) continue;            // aisles between blocks, and round the masts
        if (!clearOf(cx, cz, Wc / 2 + 0.02)) continue;                                       // never into another leg's road
        const blk = Math.floor(bay / 5) * 31 + sd * 7 + r * 13 + Math.floor(s / 400) * 101;
        let tiers;
        if (isStack) tiers = Math.min(6, 2 + Math.floor(r * 0.45 + hash(bay * 3.1 + r) * 0.9));   // the pyramid
        else if (r === 0) tiers = [1, 2, 2, 3, 3, 3, 4][Math.floor(hash(blk * 1.31) * 7)] - (hash(bay * 7.7 + sd) < 0.12 ? 1 : 0);
        else tiers = [2, 3, 3, 4, 4, 5][Math.floor(hash(blk * 2.17 + r) * 6)] - (hash(bay * 5.3 + r * 9) < 0.15 ? 1 : 0);
        if (tiers < 1) tiers = 1;
        const y0 = tr.py[Math.min(n - 1, Math.round(s / ds))] - 0.02;
        for (let j = 0; j < tiers; j++) {
          const q = bay * 17 + j * 7 + r * 131 + sd * 977, jx = (hash(q) - 0.5) * 0.06, jz = (hash(q + 1) - 0.5) * 0.08;
          conts.push([cx + jx, y0 + j * Hc + hash(q + 9) * 0.012, cz + jz, yaw + (hash(q + 5) < 0.5 ? Math.PI : 0) + (hash(q + 6) - 0.5) * 0.004, boxOf(hash(q + 2), blk), 0.9 + hash(q + 3) * 0.14, s]);
        }
        if (r === 1 && !isStack && hash(bay * 9.1 + sd) < 0.09) {                            // pallets and drums in the aisle mouths
          const kind = ['pallet_stack', 'crate_stack', 'barrel'][Math.floor(hash(bay + sd * 3) * 3)], ax = cx, az = cz;
          for (let u = 0; u < 3; u++) clutter[kind].push([ax + Math.sin(yaw) * (Lc / 2 + 1.2 + u * 1.5), y0, az + Math.cos(yaw) * (Lc / 2 + 1.2 + u * 1.5), yaw + hash(bay + u) * 0.5, 1, null, s]);
        }
      }
    }
  }

  // ---- yard lighting: the library's cobra-head street lights (Street Lamp Pack 1, lamp_arm), scaled up to yard poles, in an
  // aisle behind the first row with the arm reaching out over the wall toward the lane
  const poles = [];
  for (const [s, sd] of mastAt) {
    const side = sd ? 1 : -1; if (sd === waterSide && quayZone(s)) continue;
    const t = side * (E(s) + R0 + ROW * 0.55), p = P(s, t); if (!clearOf(p.x, p.z, 3)) continue;
    poles.push([p.x, p.y - 0.02, p.z, Math.atan2(side * Math.cos(p.h), -side * Math.sin(p.h)), 1.75, null, s]);
    if (night) { const hx = p.x + Math.cos(p.h) * side * 5.2, hz = p.z - Math.sin(p.h) * side * 5.2; lamp(hx, p.y + 12.8, hz, SODIUM, 18, 0.5, 'flood'); masts.push(new THREE.Vector3(hx, p.y + 12.5, hz)); }
  }

  // ---- the quay: water-filled barriers on the wall line, the apron, the quay edge, cranes and the ship
  const qa = Math.max(road.iMin * ds, sQa - 46), qb = Math.min(road.iMax * ds, sQb + 46), wS = waterSide ? 1 : -1;
  {
    // barriers: one continuous line of red and white water-filled blocks, set 0.3 m behind the wall line
    const pts = []; for (let i = Math.floor(qa / ds); i <= Math.ceil(qb / ds); i++) { const h = tr.head[i], t = wS * (road.rw[i] + road.railOff + 0.28); pts.push([tr.px[i] - Math.cos(h) * t, tr.pz[i] + Math.sin(h) * t, i * ds]); }
    let cnt = 0;
    for (const [a, b] of walk(pts.map((p) => [p[0], p[1], p[2], tr.heading(p[2])]), 2.04, 2.0)) if (!openEdge(b[2], 14)) waterB.push([(a[0] + b[0]) / 2, tr.py[Math.round(b[2] / ds)] - 0.01, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2, 1, cnt++ % 2, b[2]]);
  }
  const sM = (sQa + sQb) / 2, Wq = (s) => tr.val('w', s);
  // quay edge: a concrete cope beam with yellow-black paint, rubber fenders down the face, iron bollards every 16 m
  for (let s = sQa - 20; s <= sQb + 20; s += 4) {
    const o = P(s, 0), y = o.y;
    if (openEdge(s, 4)) {   // [assets] the open edge: a narrow concrete cope flush with the road (the road's own yellow edge line), fenders down the face, no bollards
      const tc = wS * (E(s) + 0.42);
      lbox(o, tc, -3.0, 0, 0.84, 6.0, 4.02, 0x86827a, 0.85);                                // cope and quay wall face (top 1 cm below the road)
      if (Math.round(s / 4) % 3 === 0) lbox(o, wS * (E(s) + 0.98), -0.9, 0, 0.3, 1.5, 1.2, 0x111113, 1);   // rubber fender
      lbox(o, wS * (E(s) + 0.86), -1.32, 0, 0.06, 0.5, 4.02, 0x2c3a2a, 0.8);                  // weed and slime at the waterline
      continue;
    }
    const tq = wS * (Wq(s) - 0.9);
    lbox(o, tq, -4.0, 0, 1.8, 8.2, 4.05, 0x7c7a74, 0.85);                                  // quay wall down into the water
    lbox(o, tq - wS * 0.55, 0.12, 0, 0.7, 0.26, 4.0, Math.round(s / 4) % 2 ? 0xc7a21e : 0x1c1c1e);
    if (Math.round(s / 4) % 3 === 0) lbox(o, tq + wS * 0.98, -1.4, 0, 0.45, 2.4, 1.5, 0x111113, 1);   // fender
    if (Math.round(s / 4) % 4 === 0) { const q = P(s, tq - wS * 0.25); bollards.push([q.x, y - 0.01, q.z, q.h + hash(s) * 0.4, 1, null, s]); }   // the library's cast-iron dock bollard
  }
  // ship-to-shore cranes: landside leg row behind the barriers, waterside row near the edge; boom out over the ship
  const crane = (s, body) => {
    const o = P(s, 0), e = E(s), tL = wS * (e + 5), tS = wS * (Wq(s) - 3.2), H = 46, dark = 0x2b2e33, wht = 0xd6d6d0, span = Math.abs(tS - tL), mid = (tL + tS) / 2;
    for (const t of [tL, tS]) for (const a of [-9, 9]) { lbox(o, t, H / 2, a, 1.4, H, 1.4, body); lbox(o, t, 0.7, a, 2.8, 1.4, 3.6, dark); lbox(o, t, 0.25, a, 1.0, 0.5, 4.4, 0x555658); }
    for (const t of [tL, tS]) { lbox(o, t, 13, 0, 1.0, 1.3, 18.6, body); lbox(o, t, H, 0, 1.3, 1.8, 19.6, body); for (const u of [13, 29]) lbox(o, t, (u + (u === 13 ? 29 : H)) / 2, 0, 0.5, Math.hypot(16, 18) * (u === 13 ? 1 : 1.06), 0.5, body, 1, (u === 13 ? 1 : -1) * Math.atan2(18, 16)); }
    for (const a of [-9, 9]) { lbox(o, mid, 13, a, span, 1.1, 1.0, body); lbox(o, mid, H, a, span, 1.5, 1.3, body); lbox(o, mid, 29, a, span, 0.7, 0.7, body); }
    const b0 = wS * (e - 14), b1 = wS * (Wq(s) + 52), bl = Math.abs(b1 - b0), bm = (b0 + b1) / 2;
    for (const a of [-2.6, 2.6]) { lbox(o, bm, H + 2.4, a, bl, 0.7, 0.7, body); lbox(o, bm, H + 5.4, a, bl, 0.55, 0.55, body); }   // boom: bottom and top chords
    for (let u = -bl / 2 + 3; u < bl / 2; u += 6) for (const a of [-2.6, 2.6]) { lbox(o, bm + wS * u, H + 3.9, a, 0.3, 3.0, 0.3, body); lbox(o, bm + wS * (u + 3), H + 3.9, a, 0.22, 4.2, 0.22, body, 1, 0); }
    lbox(o, wS * (e + 9), H + 7.5, 0, 10, 6.5, 8.5, wht, 0.85);                             // machinery house
    lbox(o, wS * (e + 12), H - 3, 0, 3.2, 3.0, 3.4, wht, 0.9);                              // driver's cab (lit)
    lbox(o, tS, H + 17, 0, 1.3, 32, 1.3, body); lbox(o, tL, H + 10, 0, 1.1, 18, 1.1, body);   // A-frame
    lbox(o, wS * (Wq(s) + 24), H + 18, 0, 55, 0.25, 0.25, dark, 1, 0); lbox(o, wS * (e + 10), H + 25, 0, 28, 0.25, 0.25, dark);   // forestays and backstays (level: lost in the fog)
    const tT = wS * (Wq(s) + 20); lbox(o, tT, H + 1.2, 0, 5.4, 2.4, 5.0, dark); lbox(o, tT, H - 15, 0, 0.12, 30, 0.12, dark); lbox(o, tT, H - 30.6, 0, 2.6, 0.55, 12.4, 0xc49a22);   // trolley, falls, spreader
    for (const t of [wS * (e + 1), tT]) { const q = P(s, t); lamp(q.x, o.y + H + 0.6, q.z, SODIUM, 30, 0.7, 'flood'); }
    masts.push(new THREE.Vector3(P(s, wS * (e + 3)).x, o.y + H - 2, P(s, wS * (e + 3)).z));
    for (const [t, up] of [[tS, H + 33.6], [b1, H + 6], [b0, H + 6]]) { const q = P(s, t); lamp(q.x, o.y + up, q.z, RED, 6, 0.3, 'lamp'); }
    { const q = P(s, wS * (e + 12)); glows.push([q.x, o.y + H - 2.6, q.z, 0.9, COOL, 0.6]); }
  };
  // [assets] the cranes are the user's mobile harbour crane model (crane_mhc: 49 m tower and lattice boom, wheeled portal base),
  // standing on the apron between the barriers and the quay edge, booms slewed out over the ship at slightly different angles.
  // The procedural ship-to-shore boxes stay only as a fallback when the model is missing.
  const cranes = [], useMhc = !!(A && A.propInfo && A.propInfo('crane_mhc')), cEnd = edgeG ? edgeG.s0 - 26 : sQb - 30;
  const CR = [0x2f5f8a, 0xa83224, 0x2f5f8a, 0xd0cfc8, 0xa83224], nCr = Math.max(2, Math.round((cEnd - sQa - 30) / 70));
  for (let k = 0; k < nCr; k++) {
    const s = sQa + 30 + k * ((cEnd - sQa - 30) / Math.max(1, nCr - 1));
    if (!useMhc) { crane(s, CR[k % CR.length]); continue; }
    const e = E(s), t = wS * (e + Math.max(9.5, (Wq(s) - e) * 0.5)), o = P(s, t), yaw = Math.atan2(-wS * Math.cos(o.h), wS * Math.sin(o.h)) + (hash(k * 3.7) - 0.5) * 0.55;
    cranes.push([o.x, o.y - 0.02, o.z, yaw, 1, null, s]);
    // aviation and work lights: red on the tower top and the boom head, white floods under the boom (night only: lamp() no-ops by day)
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    lamp(o.x, o.y + 48.6, o.z, RED, 6, 0.3, 'lamp'); lamp(o.x + fx * 52, o.y + 47.5, o.z + fz * 52, RED, 6, 0.3, 'lamp');
    lamp(o.x + fx * 30, o.y + 36, o.z + fz * 30, SODIUM, 26, 0.6, 'flood'); masts.push(new THREE.Vector3(o.x + fx * 6, o.y + 30, o.z + fz * 6));
  }
  // [imp] the moored ship is the user's container ship model (ship_container, 180 m feeder, 29 m beam, hull 21.8 m keel to
  // rail, origin at the keel, bow +Z): rigid along the quay at the middle of the berth, 10 m draft, its open holds filled with
  // container_q / container_20 stacks in 40 ft bays (two tiers inside the hold, 1-4 above the rail), deck floods and
  // accommodation lights, mooring lines from the bollards. A 95 m general-cargo coaster (ship_coaster) rides at anchor out in
  // the channel. The box-built ship below stays as the fallback when the model is missing.
  const shipInfo = A && A.propInfo && A.propInfo('ship_container'), ships = [];
  if (shipInfo) {
    const o = P(sM, 0), beam = 29.3, DRAFT = 10, RAIL = 21.8, tC = wS * (Wq(sM) + 2.6 + beam / 2);
    const ax = Math.sin(o.h), az = Math.cos(o.h), rx = -Math.cos(o.h), rz = Math.sin(o.h);   // along the road / to its right
    const at = (a, c) => ({ x: o.x + rx * tC + ax * a + rx * c, z: o.z + rz * tC + az * a + rz * c });
    const c0 = at(0, 0), wy = level.waterY ? level.waterY(c0.x, c0.z, sM) : o.y - 1.3, keel = (wy > -1e8 ? wy : o.y - 1.3) - DRAFT, deck = keel + RAIL;
    ships.push({ name: 'ship_container', lod: 'ship_container_lod', x: c0.x, y: keel, z: c0.z, yaw: o.h + (wS > 0 ? Math.PI : 0), s: sM });   // bow toward the open edge end
    const bow = wS > 0 ? -1 : 1;                                                                // model +Z in road-along terms
    // holds: between the aft house (model z -59 and aft) and the forecastle house (z +55): 40 ft bays of two 20 ft boxes
    for (let a = -50; a <= 46; a += 12.9) for (let c = -4; c <= 4; c++) {
      const top = 2 + Math.floor(hash(a * 0.37 + c * 1.9) * 4.6) + (Math.abs(c) > 3 ? -1 : 0);    // two tiers in the hold + 0-4 on deck
      if (hash(a * 1.3 + c * 0.7) < 0.06) continue;                                                // the odd empty slot
      for (let j = 0; j < top; j++) for (const d of [-3.1, 3.1]) {
        const p = at(bow * (a + d), c * (Wc + 0.12)), id = Math.floor(a * 5 + c * 17 + j * 91 + (d > 0 ? 7 : 0));
        conts.push([p.x, deck - 2 * Hc + 0.2 + j * Hc, p.z, o.h, boxOf(hash(id), Math.floor(a / 13) + c * 7), 0.86 + hash(id + 1) * 0.14, sM + a]);
      }
    }
    // lights (night only, like every lamp here): deck floods on the house fronts, white mast-head and red / green sidelights
    for (const [a, c, up, hex, k, r] of [[-56, 0, RAIL + 18, WHITE_LED, 8, 0.4], [54, 0, RAIL + 9, WHITE_LED, 7, 0.35], [-56, -11, RAIL + 2, SODIUM, 10, 0.4], [-56, 11, RAIL + 2, SODIUM, 10, 0.4],
      [54, -10, RAIL + 2, SODIUM, 9, 0.4], [54, 10, RAIL + 2, SODIUM, 9, 0.4], [-60, 0, RAIL + 30, WHITE_LED, 5, 0.3], [-62, -14.2, RAIL + 14, RED, 4, 0.25], [-62, 14.2, RAIL + 14, 0x30ff60, 4, 0.25]]) {
      const p = at(bow * a, wS * c); lamp(p.x, keel + up, p.z, hex, k, r, hex === WHITE_LED || hex === SODIUM ? 'flood' : 'lamp');
    }
    if (night) for (let f = 0; f < 4; f++) for (let k = -4; k <= 4; k++) if (hash(f * 13 + k) < 0.45) { const p = at(bow * -51.5, k * 2.6); glows.push([p.x, keel + RAIL + 4 + f * 2.9, p.z, 0.26, hash(k + f) < 0.6 ? 0xffd9a0 : COOL, 0.5]); }   // lit cabins on the aft house front
    masts.push(new THREE.Vector3(at(bow * -50, 0).x, deck + 6, at(bow * -50, 0).z), new THREE.Vector3(at(bow * 50, 0).x, deck + 5, at(bow * 50, 0).z));
    // mooring lines: head, breast and stern lines from the quay bollards up to the rail on the quay side
    const side = -wS * (beam / 2 - 0.8);
    for (const a of [-80, -62, -20, 24, 62, 80]) {
      const s = sM + a; if (openEdge(s, 12)) continue;
      const b = P(s, wS * (Wq(s) - 0.9 - 0.2)), d = at(a + (a < 0 ? -10 : 10) * (Math.abs(a) > 50 ? 1 : 0), side), dx = d.x - b.x, dz = d.z - b.z, hz = Math.hypot(dx, dz), dy = deck - (b.y ?? o.y) - 0.6;
      box((b.x + d.x) / 2, o.y + 0.6 + dy / 2, (b.z + d.z) / 2, 0.07, 0.07, Math.hypot(hz, dy), Math.atan2(dx, dz), 0x8a8270, 0.8, -Math.atan2(dy, hz));
    }
    // the coaster at anchor out in the channel, swung a little to the tide
    if (A.propInfo('ship_coaster') && level.waterY) {
      const sA2 = Math.min(sQb - 40, sM + 120), q = P(sA2, wS * (Wq(sA2) + 128)), wy2 = level.waterY(q.x, q.z, sA2);
      if (wy2 > -1e8) ships.push({ name: 'ship_coaster', x: q.x, y: wy2 - 5.2, z: q.z, yaw: q.h + 0.55 + (wS > 0 ? 0 : Math.PI), s: sA2 });
      if (wy2 > -1e8) { lamp(q.x, wy2 + 20, q.z, WHITE_LED, 4, 0.3, 'lamp'); }   // anchor light
    }
  }
  // the moored ship (fallback): dark hull with a red boot-top, white accommodation aft, deck cargo of real containers in 40 ft bays
  if (!shipInfo) {
    const LEN = Math.min(280, sQb - sQa + 30), o = P(sM, 0), beam = 36, tC = wS * (Wq(sM) + 3 + beam / 2), y = o.y;
    lbox(o, tC, 4.5, 0, beam, 17, LEN, 0x161d26); lbox(o, tC, -2.2, 0, beam + 0.3, 3.4, LEN + 0.3, 0x5a1f18); lbox(o, tC, 13.3, 0, beam + 0.4, 0.5, LEN + 0.6, 0x8e908e, 0.8);
    lbox(o, tC, 9, LEN / 2 + 8, beam * 0.55, 13, 18, 0x161d26); lbox(o, tC, 9, -LEN / 2 - 6, beam * 0.7, 12, 14, 0x161d26);   // bow and stern
    lbox(o, tC, 27, -LEN / 2 + 22, beam - 4, 26, 15, 0xd8d8d2, 0.75); lbox(o, tC, 41.5, -LEN / 2 + 22, beam + 4, 2.6, 11, 0xd8d8d2, 0.75); lbox(o, tC, 46, -LEN / 2 + 31, 6, 9, 7, 0xa83224);
    for (let f = 0; f < 5; f++) for (let k = -5; k <= 5; k++) if (hash(f * 13 + k) < 0.4) { const q = P(sM - LEN / 2 + 15.2, tC + wS * k * 3.0); glows.push([q.x, y + 17 + f * 2.8, q.z, 0.28, hash(k + f) < 0.6 ? 0xffd9a0 : COOL, 0.5]); }
    for (let a = -LEN / 2 + 40; a < LEN / 2 - 8; a += 12.9) for (let c = -6; c <= 6; c++) {
      const nT = 2 + Math.floor(hash(a * 0.31 + c * 1.7) * 4.5), q0 = P(sM + a - 3.1, tC + wS * c * (Wc + 0.12)), q1 = P(sM + a + 3.1, tC + wS * c * (Wc + 0.12));
      for (let j = 0; j < nT; j++) for (const q of [q0, q1]) { const id = Math.floor(a * 5 + c * 17 + j * 91 + (q === q1 ? 7 : 0)); conts.push([q.x, y + 13.55 + j * Hc, q.z, q.h, boxOf(hash(id), Math.floor(a / 13) + c * 7), 0.88 + hash(id + 1) * 0.14, sM + a]); }
    }
    for (const a of [-LEN / 2 + 22, LEN / 2 - 6]) { const q = P(sM + a, tC); lamp(q.x, y + (a < 0 ? 48 : 16), q.z, WHITE_LED, 6, 0.35, 'lamp'); }
    // hull detail on the quay side: weld seams, the white draft line, and mooring lines from the bollards up to the deck
    const tF = tC - wS * (beam / 2 + 0.06);
    for (const [up, hh, hex, k] of [[12.2, 0.12, 0x0c1016, 1], [8.0, 0.08, 0x0c1016, 1], [3.2, 0.08, 0x0c1016, 1], [0.35, 0.16, 0xd8d8d0, 0.6]]) lbox(o, tF, up, 0, 0.05, hh, LEN - 2, hex, k);
    for (let a = -LEN / 2 + 12; a < LEN / 2; a += 12) lbox(o, tF, 6.5, a, 0.05, 11, 0.06, 0x0c1016);
    for (const a of [-LEN / 2 + 10, -LEN / 2 + 26, LEN / 2 - 10, LEN / 2 - 30, -20, 24]) {
      if (openEdge(sM + a, 12)) continue;   // [assets] no bollards on the open edge
      const b = P(sM + a, wS * (Wq(sM + a) - 0.9 - 0.2)), d = P(sM + a + (a < 0 ? -9 : 9), tF), dx = d.x - b.x, dz = d.z - b.z, hz = Math.hypot(dx, dz), dy = 12.6;
      box((b.x + d.x) / 2, y + 0.6 + dy / 2, (b.z + d.z) / 2, 0.07, 0.07, Math.hypot(hz, dy), Math.atan2(dx, dz), 0x8a8270, 0.8, -Math.atan2(dy, hz));
    }
  }

  // [imp] steel safety bollards (bollard_steel): round every yard light pole and crane base, along the cafe's frontage, and
  // a terminal entry for the cafe lot: two red-and-white boom barriers on their housings, a bollard at each housing
  const bolls = [];
  if (A && A.propInfo && A.propInfo('bollard_steel')) {
    const bl = bolls, booms = [];
    for (const c of poles) for (let k = 0; k < 3; k++) { const a = c[3] + Math.PI + (k - 1) * 0.9; bl.push([c[0] + Math.sin(a) * 1.1, c[1], c[2] + Math.cos(a) * 1.1, 0, 1, null, c[6]]); }
    for (const c of cranes) for (let k = 0; k < 4; k++) { const a = c[3] + Math.PI / 4 + k * Math.PI / 2; bl.push([c[0] + Math.sin(a) * 9.6, c[1], c[2] + Math.cos(a) * 9.6, 0, 1, null, c[6]]); }
    if (cafe) {
      const side = cafe.sd ? 1 : -1;
      for (let a = -21; a <= 21; a += 2.6) { if (Math.abs(a) < 5.4) continue; const p = P(cafe.s + a, side * (E(cafe.s + a) + 0.55)); bl.push([p.x, p.y - 0.02, p.z, 0, 1, null, cafe.s + a]); }
      for (const dir of [-1, 1]) {   // the lot entry: housings 0.9 m in from each side of the 9 m gap, booms down across it
        const h = P(cafe.s + dir * 4.6, side * (E(cafe.s) + 1.1)), b = P(cafe.s + dir * 4.6, side * (E(cafe.s) + 2.1));
        bl.push([b.x, b.y - 0.02, b.z, 0, 1, null, cafe.s]); booms.push({ x: h.x, y: h.y, z: h.z, h: h.h, dir });
      }
    }
    if (booms.length) {   // housing (yellow box), the 4.2 m arm in red and white bands on its pivot, a fork rest at the far end
      for (const b of booms) {
        const ax = Math.sin(b.h) * -b.dir, az = Math.cos(b.h) * -b.dir;
        box(b.x, b.y + 0.55, b.z, 0.4, 1.1, 0.4, b.h, 0xd8b020, 0.9);
        for (let k = 0; k < 7; k++) { const u = 0.35 + k * 0.6; box(b.x + ax * u, b.y + 0.95, b.z + az * u, 0.07, 0.09, 0.6, b.h, k % 2 ? 0xe8e8e2 : 0xc0221a, 1); }
        box(b.x + ax * 4.35, b.y + 0.45, b.z + az * 4.35, 0.08, 0.9, 0.08, b.h, 0x9a9a96, 0.9);
      }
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

  // ---- build: containers (chunked, culled), steelwork, lamp faces, water barriers, clutter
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
    const groups = new Map(), CH = 140;
    for (const c of conts) { const key = Math.floor(c[0] / CH) + ',' + Math.floor(c[2] / CH); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(c); }
    for (const [, all] of groups) {
      let cx = 0, cz = 0; for (const c of all) { cx += c[0]; cz += c[2]; } cx /= all.length; cz /= all.length;
      const grp = new THREE.Group(); grp.name = 'harbor:containers';
      for (const set of sets) {
        const list = all.filter(set.pick); if (!list.length) continue;
        set.parts.forEach((part, pi) => {
          const geo = part.geometry.clone(); geo.setAttribute('aCv', new THREE.InstancedBufferAttribute(Float32Array.from(list, set.cv), 1));
          const im = new THREE.InstancedMesh(geo, set.mats[pi], list.length);
          list.forEach((c, i) => { M.compose(v.set(c[0], c[1], c[2]), q.setFromAxisAngle(up, c[3]), sc.set(1, 1, 1)); im.setMatrixAt(i, M); im.setColorAt(i, col.setScalar(c[5])); });   // brightness only: no hue
          im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); im.frustumCulled = true; grp.add(im);
        });
      }
      level.root.add(grp); chunks.push({ grp, x: cx, z: cz });
    }
  }
  {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.3, envMapIntensity: 0.5 }), boxes.length);
    boxes.forEach((b, i) => { M.compose(v.set(b[0], b[1], b[2]), q.setFromEuler(e3.set(b[9] || 0, b[6], 0, 'YXZ')), sc.set(b[3], b[4], b[5])); im.setMatrixAt(i, M); im.setColorAt(i, col.set(b[7]).multiplyScalar(b[8])); });
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'harbor:steel'; level.root.add(im);
  }
  if (night && glows.length) {
    // lamp faces: fogged like everything else (a lamp 300 m off in sea fog is a smudge, not a dot)
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshBasicMaterial({ toneMapped: false, fog: true }), glows.length);
    glows.forEach((g, i) => { M.compose(v.set(g[0], g[1], g[2]), q.identity(), sc.set(g[3], g[3] * 0.45, g[3])); im.setMatrixAt(i, M); im.setColorAt(i, col.set(g[4]).multiplyScalar((g[5] ?? 1) * (g[4] === RED ? 3 : 7))); });
    im.frustumCulled = false; im.name = 'harbor:lamps'; level.root.add(im);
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
  await inst('jersey_striped', waterB);                                                   // red-and-white striped barriers along the quay (Fence 1)
  await inst('st_dockbollard', bollards); await inst('lamp_arm', poles); await inst('crane_mhc', cranes);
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
  // [assets] an old timber fishing pier (the user's wharf model) off the quay at the near end of the berth, deck just below the cope
  if (A && A.propInfo && A.propInfo('wharf') && level.waterY) {
    const s = sQa + 26, t = wS * (Wq(s) + 11.5), o = P(s, t), wy = level.waterY(o.x, o.z, s);
    if (wy > -1e8) await inst('wharf', [[o.x, o.y - 3.35, o.z, o.h + 0.02, 1, null, s]]);
  }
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
      for (const c of chunks) c.grp.visible = (c.x - cp.x) ** 2 + (c.z - cp.z) ** 2 < 460 * 460;
    }
    if (!pool.length) return;
    for (const Lt of pool) { const u = Lt.userData; if (u.to) { u.k -= dt / 0.7; if (u.k <= 0) { u.k = 0; u.at = u.to; u.to = null; Lt.position.copy(u.at); } } else if (u.k < 1) u.k = Math.min(1, u.k + dt / 0.7); Lt.intensity = FULL * u.k * u.k * (3 - 2 * u.k); }
    for (const e of heads) { const d = e.h.position.distanceTo(cp), f = 1 - Math.min(1, Math.max(0, (d - 120) / 80)); e.h.color.copy(e.base).multiplyScalar(f * f * (3 - 2 * f)); }
  });
  // ---- [assets] navigation buoys (the user's lateral buoy model) out in the channel and off the open quay edge: they heave,
  // pitch and roll on the swell (one InstancedMesh, matrices updated a few times a second near the camera is not enough for a
  // smooth bob, so every frame: 10-odd instances) and their lanterns flash (Fl R 4 s), day and night
  let nB = 0;
  if (A && A.propInfo && A.propInfo('nav_buoy') && level.waterY) {
    const spots = [];
    for (let s = sQa - 30, k = 0; s < sQb + 40; s += 62, k++) { const t = wS * (Wq(s) + 70 + hash(k * 2.3) * 40); spots.push([s, t]); }
    if (edgeG) for (const f of [0.3, 0.75]) spots.push([edgeG.s0 + (edgeG.s1 - edgeG.s0) * f, wS * (E(edgeG.s0) + 22 + f * 14)]);
    const B = spots.map(([s0, t], k) => { const p = P(s0, t); return { x: p.x, z: p.z, y: level.waterY(p.x, p.z, s0), ph: hash(k * 5.1) * 6.28, yaw: hash(k * 7.7) * 6.28, k }; }).filter((b) => b.y > -1e8);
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
  level.harborStats = { buoys: nB, cranes: cranes.length, containers: conts.length, chunks: chunks.length, boxes: boxes.length, lamps: level.lampHeads.length, masts: masts.length, waterBarriers: waterB.length };
}
