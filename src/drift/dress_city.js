// NIGHT CITY: downtown after midnight, in rain. [td]
// Street walls are instanced boxes with a lit-window texture; the library's towers stand behind them; fan-palm rows on the
// boulevard; sodium street lamps feed the halo and wet-mirror system with a fading light pool; one tunnel with orange lamps.
import * as THREE from 'three';
import { frame, hash, boxesMesh, instProp, glowMesh, lampHead, lampPool, particles, litBoxes, steam } from './dress_kit.js';

const SODIUM = 0xffa040, LED = 0xcfe0ff, MAGENTA = 0xff3fa0;
function windowTex() {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), e = document.createElement('canvas'); e.width = W; e.height = H; const ge = e.getContext('2d');
  g.fillStyle = '#2a2c30'; g.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 12; x++) {
    const px = x * 21 + 5, py = y * 16 + 4, k = hash(x * 13.1 + y * 7.7);
    g.fillStyle = '#0c0f14'; g.fillRect(px, py, 15, 10);
    if (k > 0.62) { ge.fillStyle = k > 0.9 ? '#cfe2ff' : k > 0.8 ? '#ffd9a0' : '#ffb868'; ge.globalAlpha = 0.5 + hash(k * 91) * 0.5; ge.fillRect(px, py, 15, 10); ge.globalAlpha = 1; }
  }
  const map = new THREE.CanvasTexture(c), em = new THREE.CanvasTexture(e); map.colorSpace = em.colorSpace = THREE.SRGBColorSpace; for (const t of [map, em]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); } return { map, em };
}

export async function dressCity(level, A) {
  const { tr, P, E, other, tag } = frame(level), road = level.road, a = road.sStart - 140, b = road.sFinish + 230;
  const inTag = (name, s, pad = 0) => tag(name).some((g) => s > g.s0 - pad && s < g.s1 + pad);
  const boxes = [], blocks = [], glows = [], spots = [], palms = [], lit = [], vents = [];
  const box = (x, y, z, sx, sy, sz, yaw, hex, k) => boxes.push([x, y, z, sx, sy, sz, yaw, hex, k]);
  // ---- street walls
  for (const side of [-1, 1]) for (let s = a, n = 0; s < b; n++) {
    const w = 18 + hash(n * 3.3 + side) * 18, gap = hash(n * 5.1 + side) < 0.18 ? 14 : 1.5, sm = s + w / 2; s += w + gap;
    if (sm < 4 || sm > tr.length - 4 || inTag('tunnel', sm, 14) || inTag('viaduct', sm, 6)) continue;
    const k = tr.curvature(sm); if ((k > 0 ? -1 : 1) === side && Math.abs(k) > 1 / 90) continue;      // the inside of a corner stays open: a plaza
    const depth = 16 + hash(n * 7.9) * 10, t = side * (E(sm) + 4.5 + depth / 2), p = P(sm, t); if (other(p.x, p.z, t, depth / 2 + 6)) continue;
    const h = 10 + Math.pow(hash(n * 1.7 + side * 9), 2.2) * 52;
    blocks.push([p.x, p.y + h / 2 - 0.2, p.z, w, h, depth, p.h + Math.PI / 2, [0x8a8f98, 0x9a8f84, 0x7f8790, 0xa39a90][n % 4], 0.8 + hash(n) * 0.3]);
    if (h > 26) blocks.push([p.x, p.y + h + (h * 0.3) / 2 - 0.2, p.z, w * 0.62, h * 0.3, depth * 0.62, p.h + Math.PI / 2, 0x7f8790, 0.85]);      // a setback top floor block
    // street level: a dark shopfront band standing proud of the wall, lit windows between piers, an awning, a recessed door, a sign
    const fx = Math.cos(p.h) * side, fz = -Math.sin(p.h) * side, face = depth / 2, F = (d, al, up) => [p.x + fx * d + Math.sin(p.h) * al, p.y + up, p.z + fz * d + Math.cos(p.h) * al];
    { const q = F(face + 0.25, 0, 2.1); box(q[0], q[1], q[2], 0.5, 4.2, w - 0.6, p.h, 0x1c1d20); }
    const bays = Math.max(2, Math.round(w / 5.5)), hue = [0xffc98a, 0xfff0d0, 0xa8d8ff, 0xffb0c8, 0xfff0d0][n % 5];
    for (let k = 0; k < bays; k++) {
      const al = (k + 0.5 - bays / 2) * (w - 1.2) / bays, door = k === (n % bays), on = hash(n * 9.7 + k) > 0.3;
      if (!door && on) { const q = F(face + 0.52, al, 1.9); lit.push([q[0], q[1], q[2], 0.06, 2.6, (w - 1.2) / bays - 0.9, p.h, hue, 0.3 + hash(k + n) * 0.3]); }
      if (door) { const q = F(face + 0.1, al, 1.3); box(q[0], q[1], q[2], 0.9, 2.6, 1.6, p.h, 0x0c0c0e); }
      if (!door && hash(n * 3.3 + k) < 0.45) { const q = F(face + 1.0, al, 3.5); box(q[0], q[1], q[2], 1.6, 0.14, (w - 1.2) / bays - 0.5, p.h, [0x7a1f22, 0x1f4a3a, 0x2a3a66, 0x8a6a22][(n + k) % 4]); }
    }
    if (hash(n * 4.9) < 0.7) { const q = F(face + 0.6, (hash(n) - 0.5) * (w - 8), 4.9), sc = [0xff3fa0, 0x40d0ff, 0xffb030, 0x60ff90, 0xff5030][n % 5]; lit.push([q[0], q[1], q[2], 0.1, 0.7, 3 + hash(n * 2) * 4, p.h, sc, 2.4]); }
    if (hash(n * 6.1) < 0.25 && h > 20) { const q = F(face + 0.5, 0, h * 0.55); lit.push([q[0], q[1], q[2], 0.12, h * 0.4, 1.1, p.h, hash(n) < 0.5 ? 0xff3fa0 : 0x40d0ff, 2.0]); }      // a tall blade sign
  }
  // ---- street lamps (sodium, every third one LED white), palms, tunnel
  for (let s = a + 20, m = 0; s < b; s += 42, m++) {
    if (inTag('tunnel', s, 4)) continue;
    const side = m % 2 ? 1 : -1, t = side * (E(s) + 1.2), p = P(s, t); if (other(p.x, p.z, t)) continue;
    const H = 9.5, hex = m % 3 === 2 ? LED : SODIUM, hx = p.x + Math.cos(p.h) * side * 2.6, hz = p.z - Math.sin(p.h) * side * 2.6;
    box(p.x, p.y + H / 2, p.z, 0.2, H, 0.2, p.h, 0x2e3033); box((p.x + hx) / 2, p.y + H, (p.z + hz) / 2, 2.8, 0.12, 0.12, p.h, 0x2e3033); box(hx, p.y + H - 0.1, hz, 0.9, 0.16, 0.4, p.h, 0x1c1d1f);
    glows.push([hx, p.y + H - 0.25, hz, 0.42, hex, 4]); lampHead(level, hx, p.y + H - 0.3, hz, hex, 5, 0.4);
    if (m % 4 === 1) vents.push([p.x - Math.cos(p.h) * side * (E(s) * 0.55), p.y + 0.2, p.z + Math.sin(p.h) * side * (E(s) * 0.55), 1.6, 5]);      // a steaming manhole in the lane spots.push(new THREE.Vector3(hx, p.y + H - 0.5, hz));
    level.solids.push({ x: p.x, z: p.z, r: 0.25 });
  }
  for (let s = a, m = 0; s < b; s += inTag('palms', s) ? 13 : 58, m++) for (const side of [-1, 1]) {
    if (inTag('tunnel', s, 10) || inTag('viaduct', s, 4)) continue;
    const t = side * (E(s) + 2.6), p = P(s + (hash(m + side) - 0.5) * 3, t); if (other(p.x, p.z, t)) continue;
    palms.push([p.x, p.y - 0.1, p.z, hash(m * 3 + side) * 6.28, 0.85 + hash(m * 5 + side) * 0.4, null, s]);
  }
  for (const g of tag('tunnel')) for (let s = g.s0; s < g.s1; s += 4) {
    const p = P(s, 0), e = E(s) + 0.9, yaw = p.h;
    box(p.x, p.y + 6.6, p.z, e * 2 + 1.6, 0.9, 4.2, yaw, 0x55585c);
    for (const sd of [-1, 1]) { const q = P(s, sd * (e + 0.3)); box(q.x, p.y + 3.1, q.z, 0.8, 6.4, 4.2, yaw, 0x6a6c6e); }
    if (Math.round((s - g.s0) / 4) % 4 === 0) for (const sd of [-1, 1]) { const q = P(s, sd * (e - 1.2)); glows.push([q.x, p.y + 5.9, q.z, 0.4, SODIUM, 3]); lampHead(level, q.x, p.y + 5.8, q.z, SODIUM, 3, 0.4, 'lamp'); if (sd > 0) spots.push(new THREE.Vector3(p.x, p.y + 5.4, p.z)); }
    if (s === g.s0 || s + 4 >= g.s1) box(p.x, p.y + 8.6, p.z, e * 2 + 4, 3.2, 1.2, yaw, 0x5f6266);   // portal headwall
  }
  // viaduct: lamp standards on the parapets and the arches below the deck (seen from the bends either side)
  for (const g of tag('viaduct')) for (let s = g.s0 + 15; s < g.s1; s += 30) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.5)); box(p.x, p.y + 2.6, p.z, 0.3, 5.2, 0.3, p.h, 0x8a8478); glows.push([p.x, p.y + 5.4, p.z, 0.45, SODIUM, 7]); lampHead(level, p.x, p.y + 5.4, p.z, SODIUM, 5, 0.4, 'lamp'); if (sd > 0 && Math.round(s / 30) % 2) spots.push(new THREE.Vector3(P(s, 0).x, p.y + 5, P(s, 0).z));
    box(p.x, p.y - 6, p.z, 2.2, 11, 3.2, p.h, 0x8a8478);
  }
  // traffic lights at the square corners: a pole and mast arm over the entry of each one
  for (const c of road.corners) { if (c.radius > 34) continue; const s = c.i0 * tr.ds - 8, side = c.dir === 'L' ? 1 : -1, p = P(s, side * (E(s) + 0.9)), ax = Math.cos(p.h) * side, az = -Math.sin(p.h) * side;
    box(p.x, p.y + 3.4, p.z, 0.22, 6.8, 0.22, p.h, 0x2a2c2e); box(p.x + ax * 3.2, p.y + 6.6, p.z + az * 3.2, 6.4, 0.16, 0.16, p.h, 0x2a2c2e);
    for (const d of [2.6, 5.6]) { box(p.x + ax * d, p.y + 5.9, p.z + az * d, 0.38, 1.15, 0.34, p.h, 0x101012); const red = (Math.round(s) + Math.round(d)) % 2; glows.push([p.x + ax * d - Math.sin(p.h) * 0.2, p.y + (red ? 6.25 : 5.55), p.z + az * d - Math.cos(p.h) * 0.2, 0.13, red ? 0xff2010 : 0x20ff60, 5]); }
    level.solids.push({ x: p.x, z: p.z, r: 0.25 }); }
  // ---- build
  litBoxes(level, lit, 'city:signs'); steam(level, vents, { per: 4, alpha: 0.3, speed: 0.22, color: 0xffd0a8 });
  const { map, em } = windowTex();
  boxesMesh(level, blocks, { name: 'city:blocks', material: new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.5, metalness: 0.2 }) });
  boxesMesh(level, boxes, { name: 'city:steel', roughness: 0.7, metalness: 0.3 }); glowMesh(level, glows);
  const nPalm = await instProp(level, A, 'palm_coconut', palms, { chunk: 200, far: 380 });
  // the library's towers behind the street wall
  const towers = ['tower_dark', 'tower_glass', 'tower_slim', 'tower_ribbed', 'tower_blue', 'tower_dark', 'tower_glass']; let nT = 0;
  for (let k = 0; k < towers.length; k++) {
    const s = a + (b - a) * (k + 0.5) / towers.length, side = k % 2 ? 1 : -1, t = side * (E(s) + 95 + hash(k) * 40), p = P(s, t); if (tr.project(p.x, p.z, -1, {}).d < 70) continue;
    nT += await instProp(level, A, towers[k], [[p.x, p.y - 0.5, p.z, hash(k * 9) * 6.28, 1, null, s]], { cast: false, glow: 0.55 });
    lit.length; glows.push([p.x, p.y + 60 + hash(k) * 50, p.z, 5, [0xcfe2ff, 0xffd9a0, 0x40d0ff][k % 3], 1.6]);      // a lit crown on each tower
    lampHead(level, p.x, p.y + 100, p.z, 0xff3020, 6, 0.4, 'lamp'); glows.push([p.x, p.y + 100, p.z, 0.8, 0xff3020, 3]);
  }
  lampPool(level, spots, SODIUM, 2600, 6, 46, 80, 140);
  particles(level, { count: 1600, vel: [2.5, -24, 1], len: 0.035, color: 0xb8c4d8, alpha: 0.3 });   // rain
  level.cityStats = { blocks: blocks.length, boxes: boxes.length, palms: nPalm, towers: nT, lamps: level.lampHeads.length };
}
