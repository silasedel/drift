// HARBOR YARD: a container port before dawn. [td]
// Everything is procedural and instanced: one mesh of corrugated containers (per-instance color), one mesh of plain
// boxes for all the steelwork (cranes, light masts, ship, bollards), one of unlit lamp faces. Sodium floods feed the
// shared lamp list (level.lampHeads: the halo pass and the wet-road mirror pick the nearest ones); six real point
// lights follow the camera from mast to mast so the road is actually lit without paying for a light per mast.
import * as THREE from 'three';

const SODIUM = 0xffa040, RED = 0xff2a18, COOL = 0xcfe2ff;
const PALETTE = [0x7d2a22, 0x26496b, 0x2f5a44, 0xa5562a, 0x6a6d70, 0x2c5f66, 0x8a3b2a, 0x1f3c5a];
const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// corrugation: vertical ribs as a normal map, plus a grime map (rain streaks, a darker foot, rust freckles)
function containerMaps() {
  const W = 256, H = 256, cn = document.createElement('canvas'); cn.width = W; cn.height = 8; const gn = cn.getContext('2d'), img = gn.createImageData(W, 8);
  for (let x = 0; x < W; x++) { const u = (x % 32) / 32, sl = u < 0.25 ? -1 : u < 0.5 ? 0 : u < 0.75 ? 1 : 0; for (let y = 0; y < 8; y++) { const o = (y * W + x) * 4; img.data[o] = 128 + sl * 90; img.data[o + 1] = 128; img.data[o + 2] = 230; img.data[o + 3] = 255; } }
  gn.putImageData(img, 0, 0);
  const nrm = new THREE.CanvasTexture(cn); nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.repeat.set(6, 1);
  const cm = document.createElement('canvas'); cm.width = W; cm.height = H; const g = cm.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.7, '#d8d4cc'); gr.addColorStop(1, '#8a8278'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 90; k++) { const x = hash(k) * W, len = 30 + hash(k + 50) * 170; g.fillStyle = `rgba(40,30,22,${0.05 + hash(k + 9) * 0.12})`; g.fillRect(x, 0, 1 + hash(k + 3) * 3, len); }
  for (let k = 0; k < 260; k++) { g.fillStyle = `rgba(96,44,18,${0.12 + hash(k + 700) * 0.3})`; g.fillRect(hash(k + 400) * W, hash(k + 500) * H, 1 + hash(k + 600) * 5, 1 + hash(k + 650) * 3); }
  const map = new THREE.CanvasTexture(cm); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(2, 1);
  return { nrm, map };
}

export async function dressHarbor(level) {
  const { track: tr, road, def, terrain } = level, ds = tr.ds, solids = level.solids;
  const E = (s) => tr.val('rw', s) + (def.road.railOffset ?? 6.5);                     // centre line to the barrier
  const P = (s, t) => { const h = tr.heading(s); return { x: tr.x(s) - Math.cos(h) * t, z: tr.z(s) + Math.sin(h) * t, h, y: tr.y(s) }; };
  const _pr = {}, other = (x, z, t) => tr.project(x, z, -1, _pr).d < Math.abs(t) - 2.5;    // true when another leg of the road is nearer than our own
  const boxes = [], conts = [], glows = [], masts = [];
  const box = (x, y, z, sx, sy, sz, yaw, hex, k = 1) => boxes.push([x, y, z, sx, sy, sz, yaw, hex, k]);
  const lbox = (o, dt, up, ds2, sx, sy, sz, hex, k = 1) => box(o.x - Math.cos(o.h) * dt + Math.sin(o.h) * ds2, o.y + up, o.z + Math.sin(o.h) * dt + Math.cos(o.h) * ds2, sx, sy, sz, o.h, hex, k);   // in a road frame: dt across (+ right), ds2 along
  const lamp = (x, y, z, hex, k, radius = 0.5, kind = 'flood') => { level.lampHeads.push({ position: new THREE.Vector3(x, y, z), color: new THREE.Color(hex).multiplyScalar(k), radius, kind, dir: new THREE.Vector3(0, -1, 0) }); glows.push([x, y, z, radius * 1.6, hex]); };

  // ---- where things are: the quay is the longest straight, the crane circle the biggest corner, the reefer row the S after it
  const iA = Math.round(road.sStart / ds), iB = Math.round(road.sFinish / ds);
  let qa = iA, qb = iA, run = 0, a0 = iA;
  for (let i = iA; i <= iB; i++) { if (Math.abs(tr.curvature(i * ds)) < 1 / 600) { if (!run) a0 = i; run++; if (run > qb - qa) { qa = a0; qb = i; } } else run = 0; }
  const sQ0 = qa * ds + 30, sQ1 = qb * ds - 30, big = road.corners.reduce((m, c) => (c.angle > m.angle ? c : m), road.corners[0]);
  const waterSide = big.dir === 'R' ? -1 : 1;                                         // the road turns away from the water at the end of the quay
  const reefer = road.corners.filter((c) => c.sApex > big.sApex).slice(0, 2), sR0 = reefer.length ? reefer[0].i0 * ds - 40 : 0, sR1 = reefer.length > 1 ? reefer[1].i1 * ds + 40 : 0;

  // ---- container stacks along both sides of every lane (solid at ground level)
  const L = 12.19, Hc = 2.59, Wc = 2.44, pitch = 12.9;
  for (let s = road.sStart - 150; s < road.sFinish + 250; s += pitch) for (const side of [-1, 1]) {
    if (s < 4 || s > tr.length - 4) continue;
    const k = tr.curvature(s), inside = (k > 0 ? -1 : 1) === side && Math.abs(k) > 1 / 140;
    if (inside) continue;                                                             // the inside of a corner is left as open apron
    if (side === waterSide && s > sQ0 - 60 && s < sQ1 + 60) continue;                  // the quay edge belongs to the cranes and the ship
    const blk = Math.floor(s / (pitch * 4)) * 2 + (side > 0 ? 1 : 0);
    if (hash(blk * 7.3) < 0.1) continue;                                              // a gap: an aisle into the yard
    const cold = s > sR0 && s < sR1, rows = 1 + (hash(blk * 3.1) < 0.6 ? 1 : 0), tiers = 2 + Math.floor(hash(blk * 1.7) * 3.99);
    for (let r = 0; r < rows; r++) {
      const t = side * (E(s) + 1.5 + Wc / 2 + r * (Wc + 0.25)), p = P(s, t); if (other(p.x, p.z, t)) continue;
      const n = Math.max(1, tiers - (r ? Math.floor(hash(blk + r * 5 + Math.floor(s)) * 2) : 0) - (hash(Math.floor(s) * 0.77 + side) < 0.25 ? 1 : 0));
      for (let j = 0; j < n; j++) { const q = Math.floor(s * 3.7) + j * 13 + r * 29 + (side > 0 ? 500 : 0); conts.push([p.x + (hash(q) - 0.5) * 0.12, p.y + Hc / 2 + j * Hc, p.z + (hash(q + 1) - 0.5) * 0.12, p.h - Math.PI / 2, cold ? 0xc9cdd0 : PALETTE[Math.floor(hash(q + 2) * PALETTE.length)], 0.7 + hash(q + 3) * 0.4]); }
      if (r === 0) solids.push({ x: p.x, z: p.z, hx: L / 2, hz: Wc / 2 + (rows - 1) * (Wc + 0.25) / 2, yaw: p.h - Math.PI / 2 });
      if (cold && r === 0) lbox(P(s, side * (E(s) + 1.5 - 0.2)), 0, 1.2, -L / 2 + 0.5, 0.25, 1.9, 0.9, 0x2a2c30);   // the refrigeration unit on the end
    }
  }

  // ---- light masts: sodium floods every 64 m, alternating sides, behind the barrier
  for (let s = road.sStart - 90, m = 0; s < road.sFinish + 200; s += 64, m++) {
    const side = m % 2 ? 1 : -1, onQuay = s > sQ0 - 40 && s < sQ1 + 40; if (onQuay && side === waterSide) continue;
    const t = side * (E(s) + 0.7), p = P(s, t); if (other(p.x, p.z, t)) continue;
    const H = 21;
    box(p.x, p.y + H / 2, p.z, 0.36, H, 0.36, p.h, 0x3a3d40); box(p.x, p.y + 0.5, p.z, 1.1, 1.0, 1.1, p.h, 0x77756f);
    const hx = p.x + Math.cos(p.h) * side * 3.2, hz = p.z - Math.sin(p.h) * side * 3.2;   // the arm reaches over the lane
    lbox(p, -side * 1.6, H, 0, 3.4, 0.18, 0.18, 0x3a3d40); box(hx, p.y + H - 0.15, hz, 1.5, 0.3, 0.8, p.h, 0x25272a);
    lamp(hx, p.y + H - 0.4, hz, SODIUM, 26, 0.6); masts.push(new THREE.Vector3(hx, p.y + H - 0.6, hz));
    solids.push({ x: p.x, z: p.z, r: 0.6 });
  }

  // ---- ship-to-shore gantry cranes along the quay: legs astride the apron, boom out over the ship, floods under the girder
  const crane = (s, hue) => {
    const o = P(s, 0), w = waterSide, e = E(s), tL = w * (e + 4), tS = w * (e + 27), H = 44, body = hue, dark = 0x2b2e33;
    for (const t of [tL, tS]) for (const a of [-9, 9]) { lbox(o, t, H / 2, a, 1.3, H, 1.3, body); lbox(o, t, 0.6, a, 2.6, 1.2, 3.4, dark); }
    for (const t of [tL, tS]) { lbox(o, t, 12, 0, 1.0, 1.2, 18, body); lbox(o, t, H, 0, 1.2, 1.6, 19.3, body); }
    for (const a of [-9, 9]) { lbox(o, (tL + tS) / 2, 12, a, Math.abs(tS - tL), 1.0, 1.0, body); lbox(o, (tL + tS) / 2, H, a, Math.abs(tS - tL), 1.4, 1.2, body); }
    const b0 = w * (e - 12), b1 = w * (e + 27 + 46);                                    // back reach over the lane, boom over the water
    for (const a of [-3.2, 3.2]) lbox(o, (b0 + b1) / 2, H + 2.2, a, Math.abs(b1 - b0), 2.2, 1.1, body);
    lbox(o, w * (e + 10), H + 6, 0, 9, 6, 8, 0x55585c, 0.9);                            // machinery house
    lbox(o, w * (e + 27), H + 15, 0, 1.2, 28, 1.2, body); lbox(o, w * (e + 4), H + 9, 0, 1.0, 16, 1.0, body);   // A-frame posts
    lbox(o, w * (e + 27 + 23), H + 16, 0, 47, 0.3, 0.3, dark); lbox(o, w * (e + 15.5), H + 23, 0, 24, 0.3, 0.3, dark);   // stays (drawn level: they are lost in the fog)
    lbox(o, w * (e + 27 + 18), H - 0.4, 0, 5, 2.4, 4.6, dark); lbox(o, w * (e + 27 + 18), H - 16, 0, 0.12, 30, 0.12, dark); lbox(o, w * (e + 27 + 18), H - 31.6, 0, 2.6, 0.5, 12.4, 0xb89a2a);   // trolley, falls, spreader
    for (const [t, a] of [[b0 + w * 3, 0], [w * (e + 15), -3.2], [w * (e + 15), 3.2], [w * (e + 27 + 18), 0]]) { const q = P(s + a, t); lamp(q.x, o.y + H + 0.9, q.z, SODIUM, 30, 0.7); if (Math.abs(t - (b0 + w * 3)) < 0.01) masts.push(new THREE.Vector3(q.x, o.y + 22, q.z)); }
    for (const [t, up] of [[w * (e + 27), H + 29.4], [b1, H + 3.8], [b0, H + 3.8]]) { const q = P(s, t); lamp(q.x, o.y + up, q.z, RED, 9, 0.35, 'lamp'); }
    for (const t of [tL, tS]) for (const a of [-9, 9]) { const q = P(s + a, t); solids.push({ x: q.x, z: q.z, r: 1.6 }); }
  };
  const nCr = Math.max(2, Math.floor((sQ1 - sQ0) / 95));
  for (let k = 0; k < nCr; k++) crane(sQ0 + 40 + k * ((sQ1 - sQ0 - 80) / Math.max(1, nCr - 1)), [0x33566f, 0x8a3a26, 0x33566f, 0x6b6f3a, 0x8a3a26][k % 5]);

  // ---- the moored ship: hull, deck cargo, accommodation block with a few lit windows
  {
    const sM = (sQ0 + sQ1) / 2, o = P(sM, 0), w = waterSide, t = w * (E(sM) + 27 + 23), LEN = Math.min(300, sQ1 - sQ0 + 40);
    lbox(o, t, 6.5, 0, 34, 15, LEN, 0x14202b); lbox(o, t, 0.4, 0, 34.3, 2.6, LEN + 0.3, 0x5a2018); lbox(o, t, 14.2, 0, 34.6, 0.5, LEN + 0.6, 0x9a9c9a, 0.8);
    lbox(o, t, 26, -LEN / 2 + 26, 30, 24, 16, 0xc8c9c4, 0.75); lbox(o, t, 40.5, -LEN / 2 + 26, 36, 3.2, 12, 0xc8c9c4, 0.75); lbox(o, t, 46, -LEN / 2 + 36, 6, 10, 7, 0x8a3a26);
    for (let a = -LEN / 2 + 44; a < LEN / 2 - 16; a += pitch) for (let c = -5; c <= 5; c++) {
      const n = 2 + Math.floor(hash(a * 0.31 + c * 1.7) * 3.6), q = P(sM + a, t + c * (Wc + 0.2));
      for (let j = 0; j < n; j++) { const id = Math.floor(a * 5 + c * 17 + j * 91); conts.push([q.x, o.y + 14.5 + Hc / 2 + j * Hc, q.z, q.h - Math.PI / 2, PALETTE[Math.floor(hash(id) * PALETTE.length)], 0.6 + hash(id + 1) * 0.35]); }
    }
    for (let k = 0; k < 9; k++) { const q = P(sM - LEN / 2 + 20 + (k % 3) * 5, t - w * 15.2); glows.push([q.x, o.y + 22 + Math.floor(k / 3) * 5.5, q.z, 0.7, COOL]); }
    for (const a of [-LEN / 2 + 26, LEN / 2 - 6]) { const q = P(sM + a, t); lamp(q.x, o.y + (a < 0 ? 44 : 17), q.z, COOL, 10, 0.45, 'lamp'); }
    // quay edge: fender beam, bollards, hazard paint; then black water out to the fog
    const tq = w * (E(sM) + 31);
    for (let a = -LEN / 2 - 40; a <= LEN / 2 + 40; a += 4) { const q = P(sM + a, tq); box(q.x, o.y + 0.25, q.z, 0.6, 0.5, 4, q.h, Math.round(a / 4) % 2 ? 0xb89a2a : 0x1c1c1e); if (Math.round(a / 4) % 5 === 0) box(q.x - Math.cos(q.h) * w * -1.4, o.y + 0.45, q.z + Math.sin(q.h) * w * -1.4, 0.7, 0.9, 0.7, q.h, 0x1c1c1e); }
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(900, LEN + 700), new THREE.MeshStandardMaterial({ color: 0x06090b, roughness: 0.12, metalness: 0.0, envMapIntensity: 0.6 }));
    const c = P(sM, tq + w * 451); wm.rotation.set(-Math.PI / 2, 0, -o.h); wm.position.set(c.x, o.y + 0.06, c.z); wm.name = 'harbor:water'; level.root.add(wm);
  }

  // ---- the crane circle: a pedestal crane in the middle of the roundabout, four floods on its mast
  {
    const inS = big.dir === 'R' ? 1 : -1, c = P(big.sApex, inS * big.radius), y = c.y;
    box(c.x, y + 1.6, c.z, 16, 3.2, 16, 0.4, 0x77756f); box(c.x, y + 4.2, c.z, 9, 2.0, 9, 0.4, 0x5d5c58);
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) box(c.x + dx, y + 30, c.z + dz, 0.5, 52, 0.5, 0, 0xb8862a);
    for (let u = 8; u < 56; u += 4) { box(c.x, y + u, c.z - 2, 4.4, 0.3, 0.3, 0, 0xb8862a); box(c.x, y + u, c.z + 2, 4.4, 0.3, 0.3, 0, 0xb8862a); box(c.x - 2, y + u, c.z, 0.3, 0.3, 4.4, 0, 0xb8862a); box(c.x + 2, y + u, c.z, 0.3, 0.3, 4.4, 0, 0xb8862a); }
    box(c.x + 14, y + 57.5, c.z, 64, 1.8, 1.8, 0, 0xb8862a); box(c.x - 13, y + 56.4, c.z, 6, 4, 4, 0, 0x4a4c50); box(c.x, y + 62, c.z, 1.2, 8, 1.2, 0, 0xb8862a);
    for (const [dx, dz] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) { lamp(c.x + dx, y + 26, c.z + dz, SODIUM, 34, 0.8); box(c.x + dx * 0.6, y + 26.4, c.z + dz * 0.6, Math.abs(dx) * 0.9, 0.25, 0.25, dx * dz > 0 ? -Math.PI / 4 : Math.PI / 4, 0xb8862a); }
    masts.push(new THREE.Vector3(c.x, y + 24, c.z)); lamp(c.x, y + 66.4, c.z, RED, 9, 0.35, 'lamp'); lamp(c.x + 45.5, y + 58.8, c.z, RED, 9, 0.35, 'lamp');
    solids.push({ x: c.x, z: c.z, hx: 8, hz: 8, yaw: 0.4 });
  }

  // ---- build the three instanced meshes
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  {
    const { nrm, map } = containerMaps();
    const mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.62, metalness: 0.25, envMapIntensity: 0.7 });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(L, Hc, Wc), mat, conts.length);
    conts.forEach((c, i) => { M.compose(v.set(c[0], c[1], c[2]), q.setFromAxisAngle(up, c[3]), sc.set(1, 1, 1)); im.setMatrixAt(i, M); im.setColorAt(i, col.set(c[4]).multiplyScalar(c[5])); });
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'harbor:containers'; level.root.add(im);
  }
  {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.35, envMapIntensity: 0.6 }), boxes.length);
    boxes.forEach((b, i) => { M.compose(v.set(b[0], b[1], b[2]), q.setFromAxisAngle(up, b[6]), sc.set(b[3], b[4], b[5])); im.setMatrixAt(i, M); im.setColorAt(i, col.set(b[7]).multiplyScalar(b[8])); });
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'harbor:steel'; level.root.add(im);
  }
  {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), glows.length);
    glows.forEach((g, i) => { M.compose(v.set(g[0], g[1], g[2]), q.identity(), sc.set(g[3], g[3] * 0.5, g[3])); im.setMatrixAt(i, M); im.setColorAt(i, col.set(g[4]).multiplyScalar(g[4] === RED ? 3 : 6)); });
    im.frustumCulled = false; im.name = 'harbor:lamps'; level.root.add(im);
  }

  // ---- six real lights walk from mast to mast with the camera
  const pool = []; for (let k = 0; k < 6; k++) { const Lt = new THREE.PointLight(SODIUM, 3800, 140, 1.8); Lt.position.copy(masts[k % masts.length]); level.root.add(Lt); level.lamps.push(Lt); pool.push(Lt); }
  let acc = 1; const order = masts.map((m) => m);
  level.updaters.push((dt, t, cam) => {
    if (!cam || (acc += dt) < 0.25) return; acc = 0;
    for (const m of order) m._d = m.distanceToSquared(cam.position); order.sort((a, b) => a._d - b._d);
    for (let k = 0; k < pool.length && k < order.length; k++) pool[k].position.copy(order[k]);
  });
  level.harborStats = { containers: conts.length, boxes: boxes.length, lamps: level.lampHeads.length, masts: masts.length, solids: solids.length };
}
