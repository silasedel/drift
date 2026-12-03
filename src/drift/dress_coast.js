// COASTAL CLIFFS: a shore road at sunset. [td]
// Sea on the left (the engine's water channel), dry golden ground, dark wind-bent oaks on the land side, rocks on the shore,
// a concrete bridge with parapets and piers on the tagged straight, a white lighthouse on the far point.
import * as THREE from 'three';
import { frame, hash, boxesMesh, instProp, glowMesh, lampHead } from './dress_kit.js';

export async function dressCoast(level, A) {
  const { tr, P, E, other, ground, tag } = frame(level), road = level.road, a = road.sStart - 140, b = road.sFinish + 230, sea = -1;
  const oaks = [], tufts = [], rocks = [], boxes = [], glows = [];
  for (let s = Math.max(4, a), n = 0; s < Math.min(tr.length - 4, b); s += 8, n++) {
    for (let k = 0; k < 3; k++) {
      const t = -sea * (E(s) + 3 + Math.pow(hash(n * 5.3 + k), 1.4) * 70), p = P(s + hash(n + k * 9) * 8, t); if (other(p.x, p.z, t)) continue;
      const y = ground(p.x, p.z, p.y) - 0.15, r = hash(n * 11 + k * 3);
      if (r < 0.16) oaks.push([p.x, y - 0.2, p.z, 1.2 + r * 3, 0.7 + hash(n * 2 + k) * 0.6, null, s]);       // all lean the same way: the wind
      else if (r < 0.75) tufts.push([p.x, y, p.z, r * 60, 0.8 + hash(n * 6 + k) * 1.0, 0xd8b060, s]);
      else if (r > 0.94) rocks.push([p.x, y - 0.3, p.z, r * 60, 0.6 + hash(n * 9 + k) * 1.4, 0x8a7f72, s]);
    }
    if (hash(n * 3.7) < 0.5) { const t = sea * (E(s) + 1.5 + hash(n * 1.3) * 5), p = P(s, t); if (!other(p.x, p.z, t)) (hash(n) < 0.6 ? rocks : tufts).push([p.x, ground(p.x, p.z, p.y) - 0.35, p.z, hash(n * 4) * 6.28, 0.7 + hash(n * 8) * 1.6, hash(n) < 0.6 ? 0x7a7068 : 0xd8b060, s]); }
  }
  for (const g of tag('bridge')) for (let s = g.s0; s <= g.s1; s += 4) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.45)); boxes.push([p.x, p.y + 0.55, p.z, 0.4, 1.1, 4.1, p.h, 0xb8b0a2]);
    if (Math.round((s - g.s0) / 4) % 6 === 0) { boxes.push([p.x, p.y + 1.0, p.z, 0.9, 2.0, 0.9, p.h, 0xa8a092]); }
  }
  // lighthouse on the far point, across the water from three quarters of the way along
  { const s = a + (b - a) * 0.72, p = P(s, sea * (E(s) + 135)), gy = ground(p.x, p.z, p.y), y = Math.max(gy, p.y - 4);   // on a rock islet when the ground there is sea bed
    if (y > gy + 1) { boxes.push([p.x + 1, (y + gy) / 2, p.z, 9, y - gy + 0.6, 8, 0.4, 0x5a5048]); for (let k = 0; k < 9; k++) { const an = k * 0.7, rr = 7 + hash(k * 3.1) * 9; rocks.push([p.x + 2 + Math.cos(an) * rr, gy + (y - gy) * (0.3 + hash(k * 1.7) * 0.45), p.z + Math.sin(an) * rr, k * 1.3, 13 + hash(k * 2.3) * 9, 0x6a6058, s]); } }
    boxes.push([p.x, y + 11, p.z, 5.2, 22, 5.2, 0.4, 0xe8e4da], [p.x, y + 17, p.z, 5.4, 3, 5.4, 0.4, 0xa03a2c], [p.x, y + 22.6, p.z, 6.8, 0.5, 6.8, 0.4, 0x3a3a3c], [p.x, y + 24.4, p.z, 3.2, 3, 3.2, 0.4, 0x2a3034], [p.x, y + 26.4, p.z, 4.2, 0.8, 4.2, 0.4, 0xa03a2c], [p.x + 7, y + 2.2, p.z, 9, 4.4, 6, 0.4, 0xe0dcd0]);
    glows.push([p.x, y + 24.4, p.z, 1.6, 0xfff0c0, 8]); lampHead(level, p.x, y + 24.4, p.z, 0xfff0c0, 30, 1.2, 'lamp'); }
  for (let s = Math.max(4, a), n = 0; s < Math.min(tr.length - 4, b); s += 12, n++) for (let k = 0; k < 3; k++) { // far land band: oak groves and dry scrub out to the hills
    const t = -sea * (E(s) + 55 + hash(n * 7.1 + k * 2.3) * 190), p = P(s + hash(n * 3 + k) * 12, t); if (other(p.x, p.z, t)) continue;
    const y = ground(p.x, p.z, p.y) - 0.2, grove = Math.sin(p.x * 0.021) * Math.cos(p.z * 0.017) > 0.15;
    if (grove && hash(n * 13 + k) < 0.8) oaks.push([p.x, y, p.z, 1.2 + hash(n + k) * 3, 0.9 + hash(n * 2.2 + k) * 0.9, null, s]); else tufts.push([p.x, y, p.z, hash(n * 5 + k) * 6.28, 1.4 + hash(n * 6 + k) * 1.8, 0xd8b060, s]);
  }
  // sea stacks standing in the water, and a broken rock face along the land side of the road (the nearest this terrain gets to cliffs)
  for (let s = Math.max(4, a), n = 0; s < Math.min(tr.length - 4, b); s += 46, n++) {
    if (hash(n * 2.7) < 0.6) { const t = sea * (E(s) + 26 + hash(n * 4.1) * 70), p = P(s, t); if (!other(p.x, p.z, t)) rocks.push([p.x, ground(p.x, p.z, p.y) - 1.5, p.z, hash(n) * 6.28, 6 + hash(n * 6.3) * 12, 0x6a6058, s]); }
    for (let k = 0; k < 3; k++) { const t = -sea * (E(s) + 14 + hash(n * 3 + k) * 14), p = P(s + k * 15, t); if (tag('bridge').some((g) => s > g.s0 - 20 && s < g.s1 + 20) || other(p.x, p.z, t)) continue; rocks.push([p.x, ground(p.x, p.z, p.y) - 1.5, p.z, hash(n + k) * 6.28, 4 + hash(n * 5 + k) * 6, 0x8a7a66, s]); }
  }
  // bridge: piers down into the water and stepped arch ribs between them, both sides
  for (const g of tag('bridge')) for (let s = g.s0 + 12; s < g.s1 - 6; s += 24) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.6)), gy = Math.min(p.y - 8, ground(p.x, p.z, p.y) - 1.5); boxes.push([p.x, (p.y + gy) / 2, p.z, 2.6, p.y - gy, 3.4, p.h, 0xa39b8c]);
    if (sd > 0) { const c = P(s, 0); boxes.push([c.x, p.y - 0.95, c.z, (E(s) + 1.2) * 2, 1.1, 24.2, p.h, 0xaaa294], [c.x, p.y - 2.4, c.z, (E(s) + 0.6) * 2, 1.8, 2.6, p.h, 0x9c9486]); }   // deck slab and cross beam: the road is a ribbon with nothing under it here
    for (let k = 1; k <= 5; k++) for (const dir of [-1, 1]) { const q = P(s + dir * k * 2, sd * (E(s) + 0.6)); boxes.push([q.x, p.y - 0.9 - (5 - k) * 0.55, q.z, 1.6, 0.9 + (5 - k) * 1.1, 2.05, p.h, 0xb0a898]); }
  }
  const dry = (r) => r[1] > tr.y(r[6]) - 4; { const o2 = oaks.filter(dry), t2 = tufts.filter(dry); oaks.length = 0; oaks.push(...o2); tufts.length = 0; tufts.push(...t2); }   // nothing planted down in the canyon or on the sea bed
  boxesMesh(level, boxes, { name: 'coast:concrete', roughness: 0.85 }); glowMesh(level, glows);
  // [isl] trees, scrub and grass come from the nature planting (dress.js NATURE.coast: impostors, wind, grass cards); here only the
  // shore: scanned boulders on the land side, basalt shelves and stacks in the surf
  const inSea = (r) => r[1] < tr.y(r[6]) - 12, big = rocks.filter((r) => r[4] > 3.2 && !inSea(r)), small = rocks.filter((r) => r[4] <= 3.2 || inSea(r));
  const n1 = 0, n2 = 0;
  const n3 = await instProp(level, A, 'boulder_moss', small.map((r) => [r[0], r[1], r[2], r[3], r[4] * 0.55, null, r[6]]), { chunk: 260, far: 460 })
    + await instProp(level, A, 'basalt_shore', big.map((r) => [r[0], r[1] - 1.2, r[2], r[3], Math.min(0.5, r[4] * 0.03), null, r[6]]), { chunk: 300, far: 900 });
  level.coastStats = { oaks: n1, tufts: n2, rocks: n3, boxes: boxes.length };
}
