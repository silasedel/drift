// SAKURA PASS: a long mountain descent at sunset. [td]
// Cherry trees beside the road and pines up the slopes (instanced library props), a vermilion torii over one switchback,
// stone lanterns, two concrete gallery tunnels with warm lamps, a bridge with parapets, petals drifting across the road.
import * as THREE from 'three';
import { frame, hash, boxesMesh, instProp, glowMesh, lampHead, lampPool, particles, mist } from './dress_kit.js';

export async function dressSakura(level, A) {
  const { tr, P, E, other, ground, tag } = frame(level), road = level.road, a = Math.max(4, road.sStart - 140), b = Math.min(tr.length - 4, road.sFinish + 230);
  const inTag = (name, s, pad = 0) => tag(name).some((g) => s > g.s0 - pad && s < g.s1 + pad);
  const groves = [], pines = [], lanterns = [], boxes = [], glows = [], gates = [], earth = [], spots = [];
  for (let s = a, n = 0; s < b; s += 13, n++) for (const side of [-1, 1]) {
    if (inTag('tunnel', s, 14) || inTag('bridge', s, 6) || hash(n * 3.1 + side) < 0.3) continue;
    const k = tr.curvature(s); if ((k > 0 ? -1 : 1) === side && Math.abs(k) > 1 / 60) continue;
    const t = side * (E(s) + 3 + hash(n * 9 + side) * 9), p = P(s, t); if (other(p.x, p.z, t, 5)) continue;
    if (ground(p.x, p.z, p.y) < p.y - 2.5) continue;                                                            // not on a cliff face
    groves.push([p.x, ground(p.x, p.z, p.y) - 0.25, p.z, hash(n * 4 + side) * 6.28, 0.8 + hash(n * 7 + side) * 0.6, null, s]);
  }
  for (let s = a, n = 0; s < b; s += 7, n++) for (let k = 0; k < 2; k++) {
    const side = hash(n * 2.3 + k) < 0.5 ? -1 : 1, t = side * (E(s) + 16 + Math.pow(hash(n * 5.3 + k), 1.3) * 80), p = P(s, t); if (inTag('tunnel', s, 6) || other(p.x, p.z, t, 4)) continue;
    const q = P(s, t + 3); if (Math.abs(ground(q.x, q.z, q.y) - ground(p.x, p.z, p.y)) > 3.5) continue;         // nor a pine on one
    pines.push([p.x, ground(p.x, p.z, p.y) - 0.4, p.z, hash(n + k) * 6.28, 0.7 + hash(n * 4 + k) * 0.7, null, s]);
  }
  for (const g of tag('torii')) { const s = (g.s0 + g.s1) / 2, p = P(s, 0); gates.push([p.x, p.y - 0.1, p.z, p.h - Math.PI / 2, (E(s) * 2 + 2.6) / 7.0, null, s]);
    for (let q = g.s0 + 10; q < g.s1 - 5; q += 22) for (const sd of [-1, 1]) { const l = P(q, sd * (E(q) + 1.3)); lanterns.push([l.x, ground(l.x, l.z, l.y), l.z, l.h, 1.4, null, q]); glows.push([l.x, l.y + 2.0, l.z, 0.22, 0xffb060, 5]); lampHead(level, l.x, l.y + 2.0, l.z, 0xffb060, 4, 0.3, 'lamp'); } }
  for (const g of tag('tunnel')) for (let s = g.s0; s < g.s1; s += 4) {
    const p = P(s, 0), e = E(s) + 0.9;
    boxes.push([p.x, p.y + 6.8, p.z, e * 2 + 1.8, 1.0, 4.3, p.h, 0x6a665e]);
    for (const sd of [-1, 1]) { const q = P(s, sd * (e + 0.35)); boxes.push([q.x, p.y + 3.2, q.z, 0.9, 6.6, 4.3, p.h, 0x77736a]); }
    // the hill over the tunnel: stepped earth and rock outside the lining, so from outside it is a bore into a spur, not a shed
    const u = Math.min(1, (s - g.s0) / 14, (g.s1 - s) / 14);
    for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) { const q = P(s, sd * (e + 2.4 + k * 3.4)); earth.push([q.x, p.y + (8.8 - k * 2.1) * (0.55 + 0.45 * u) / 2 + 0.2, q.z, 3.6, (8.8 - k * 2.1) * (0.55 + 0.45 * u), 4.4, p.h, k % 2 ? 0x4a5236 : 0x5a5446, 0.85 + hash(s + k) * 0.3]); }
    earth.push([p.x, p.y + 8.3 + 1.4 * u, p.z, e * 2 + 3, 2.2 + 2.8 * u, 4.4, p.h, 0x4a5236, 0.9 + hash(s) * 0.2]);
    if (Math.round((s - g.s0) / 4) % 8 === 4) spots.push(new THREE.Vector3(p.x, p.y + 5.6, p.z));
    if (Math.round((s - g.s0) / 4) % 5 === 0) for (const sd of [-1, 1]) { const q = P(s, sd * (e - 1.2)); glows.push([q.x, p.y + 6.0, q.z, 0.4, 0xffa040, 5]); lampHead(level, q.x, p.y + 5.9, q.z, 0xffa040, 3, 0.35, 'lamp'); }
    if (s === g.s0 || s + 4 >= g.s1) boxes.push([p.x, p.y + 9, p.z, e * 2 + 5, 3.6, 1.4, p.h, 0x7d786e]);
  }
  for (const g of tag('bridge')) for (let s = g.s0; s <= g.s1; s += 4) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.45)); boxes.push([p.x, p.y + 0.55, p.z, 0.4, 1.1, 4.1, p.h, 0xa03a2c]);          // vermilion rail
    if (Math.round((s - g.s0) / 4) % 5 === 0) boxes.push([p.x, p.y + 1.1, p.z, 0.7, 2.2, 0.7, p.h, 0x8a2a20]);
    if (Math.round((s - g.s0) / 4) % 5 === 2) { const gy = Math.min(p.y - 8, ground(p.x, p.z, p.y) - 1.5); boxes.push([p.x, (p.y + gy) / 2 - 0.6, p.z, 2.2, p.y - gy, 2.8, p.h, 0x8a857a]); if (sd > 0) { const c = P(s, 0); boxes.push([c.x, p.y - 1.05, c.z, (E(s) + 1.2) * 2, 1.1, 20.2, p.h, 0x8a857a], [c.x, p.y - 2.4, c.z, (E(s) + 0.6) * 2, 1.6, 2.4, p.h, 0x7d786e]); } }   // piers down into the gorge, deck slab and cross beam
  }
  mist(level, { color: 0xd9c0a4, alpha: 0.24 });                                                                 // mist below the cliffs and in the gorge
  boxesMesh(level, boxes, { name: 'sakura:concrete', roughness: 0.9 }); boxesMesh(level, earth, { name: 'sakura:earth', roughness: 1 }); glowMesh(level, glows);
  lampPool(level, spots, 0xffa040, 900, 4, 40, 200, 320);                                                      // real light inside the tunnels
  const n1 = await instProp(level, A, 'sakura_tree', groves, { chunk: 150, far: 330, matte: true }), n2 = await instProp(level, A, 'pine_a', pines, { chunk: 200, far: 520 });
  const n3 = await instProp(level, A, 'torii', gates, { solid: true }), n4 = await instProp(level, A, 'stone_lantern', lanterns, { solid: true });
  for (const g of gates) { const half = g[4] * 3.6; for (const sd of [-1, 1]) level.solids.push({ x: g[0] - Math.cos(g[3] + Math.PI / 2) * sd * half, z: g[2] + Math.sin(g[3] + Math.PI / 2) * sd * half, r: 0.6 }); }
  particles(level, { points: true, count: 1400, box: [56, 18, 56], vel: [1.6, -0.9, 0.7], len: 0.01, color: 0xffb8cc, alpha: 0.9 });   // petals
  level.sakuraStats = { groves: n1, pines: n2, torii: n3, lanterns: n4, boxes: boxes.length };
}
