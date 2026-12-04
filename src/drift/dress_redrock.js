// RED ROCK as southern Utah canyon country. [rr2]
// On top of dress.js (Utah junipers and pinyons, sagebrush, talus and the sandstone blocks): prickly pear, cholla and banana
// yucca on the level ground; Joshua trees only on the open flats of the first miles (the Beaver Dam Slope / St George corner,
// the one part of Utah where they grow); hoodoo gardens and slickrock domes on the benches; sandstone fins further out; and
// the buttes and mesas on the horizon. Geometry from desert_flora.js, rock textured with the Navajo sandstone photo set.
import * as THREE from 'three';
import { frame, hash } from './dress_kit.js';
import { joshuaGeo, opuntiaGeo, chollaGeo, yuccaGeo, plantMaterial, rockFormGeo, sandstoneMaterial, farButtes, placeInst } from './desert_flora.js';

const _n = new THREE.Vector3();
export async function dressRedrock(level, A) {
  if (typeof document === 'undefined') return;
  const { tr, P, E, other } = frame(level), T = level.terrain, road = level.road;
  if (!T) return;
  const gy = (x, z) => T.height(x, z), flat = (x, z, e = 2) => { T.normal(x, z, _n, e); return _n.y; };
  const s0 = Math.max(10, road.sStart - 120), s1 = Math.min(tr.length - 10, road.sFinish + 200), L = road.sFinish - road.sStart;
  const stats = {};
  // ---- cacti and yucca on level ground beside the road, thickest where run-off gathers (same idea as the scrub in dress.js)
  const G = { pear: [opuntiaGeo(1), opuntiaGeo(2), opuntiaGeo(3)], cholla: [chollaGeo(1), chollaGeo(2)], yucca: [yuccaGeo(1), yuccaGeo(2), yuccaGeo(3)], josh: [joshuaGeo(1), joshuaGeo(2), joshuaGeo(3)] };
  const R = new Map(); for (const k in G) G[k].forEach((g) => R.set(g, []));
  const push = (g, row) => R.get(g).push(row);
  for (let s = s0, n = 0; s < s1; s += 3.1, n++) for (const side of [-1, 1]) {
    const u = hash(n * 3.7 + side), t = side * (E(s) + 2.5 + Math.pow(u, 1.3) * 70), p = P(s, t);
    if (other(p.x, p.z, t, 3)) continue;
    const pick = hash(n * 5.1 + side * 1.3), keep = hash(n * 7.9 + side * 2.1);
    const kind = pick < 0.5 ? 'pear' : pick < 0.82 ? 'yucca' : 'cholla';
    if (keep > (kind === 'pear' ? 0.2 : kind === 'yucca' ? 0.16 : 0.12)) continue;
    if (flat(p.x, p.z) < 0.86) continue;
    const list = G[kind], g = list[n % list.length], sc = (kind === 'cholla' ? 0.9 : 0.75) + hash(n * 11 + side) * 0.6;
    push(g, [p.x, gy(p.x, p.z) - 0.04, p.z, hash(n * 13 + side) * 6.283, sc]);
  }
  // ---- Joshua trees: only the open flats of the first ~20 % (Beaver Dam Slope country), loose and well spaced
  for (let s = s0, n = 0; s < road.sStart + L * 0.2; s += 9, n++) for (const side of [-1, 1]) {
    if (hash(n * 2.3 + side * 0.7) > 0.3) continue;
    const t = side * (E(s) + 7 + hash(n * 4.1 + side) * 140), p = P(s, t);
    if (other(p.x, p.z, t, 6) || flat(p.x, p.z, 3) < 0.94) continue;
    push(G.josh[n % 3], [p.x, gy(p.x, p.z) - 0.15, p.z, hash(n * 9 + side) * 6.283, 0.85 + hash(n * 6 + side) * 0.55]);
  }
  const pm = plantMaterial({ rough: 0.8 }), cm = plantMaterial({ spines: 0.9, rough: 0.7 }), ym = plantMaterial({ rough: 0.75, side: THREE.DoubleSide }), jm = plantMaterial({ rough: 0.85, side: THREE.DoubleSide });
  for (const [k, list] of Object.entries(G)) list.forEach((g) => {
    const rows = R.get(g); if (!rows.length) return; stats[k] = (stats[k] || 0) + rows.length;
    const m = k === 'pear' ? pm : k === 'cholla' ? cm : k === 'yucca' ? ym : jm;
    // per ~300 m chunk so each can be culled
    const cells = new Map(); for (const r of rows) { const key = Math.floor(r[0] / 300) + ',' + Math.floor(r[2] / 300); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(r); }
    for (const c of cells.values()) { const im = placeInst(level, g, m, c, { name: 'rr:' + k, cast: k === 'josh' || k === 'cholla' }); im.computeBoundingSphere(); im.frustumCulled = true; }
  });
  // ---- rock forms: hoodoo gardens, slickrock domes, fins (Navajo sandstone, triplanar)
  const set = A && A.loadTexSet ? await A.loadTexSet('navajo_cliff').catch(() => null) : null;
  if (set && !set.missing) {
    const hoodM = sandstoneMaterial(set, { tile: 5, bleach: 0.3, varnish: 0.35, base: 0.6 }), domeM = sandstoneMaterial(set, { tile: 9, bleach: 0.7, varnish: 0.25 }), finM = sandstoneMaterial(set, { tile: 8, bleach: 0.4, varnish: 0.9 });
    const H = [rockFormGeo('hoodoo', 1), rockFormGeo('hoodoo', 2, 1.2), rockFormGeo('hoodoo', 3, 0.8), rockFormGeo('hoodoo', 4, 1.5)], D = [rockFormGeo('dome', 1), rockFormGeo('dome', 2, 1.3)], F = [rockFormGeo('fin', 1), rockFormGeo('fin', 2, 1.2)];
    const HR = H.map(() => []), DR = D.map(() => []), FR = F.map(() => []), taken = [];
    const free = (x, z, r) => taken.every(([a, b, c]) => Math.hypot(x - a, z - b) > r + c);
    const level4 = (x, z, r) => { const hs = [[r, 0], [-r, 0], [0, r], [0, -r], [0, 0]].map(([dx, dz]) => gy(x + dx, z + dz)); return { lo: Math.min(...hs), span: Math.max(...hs) - Math.min(...hs) }; };
    // hoodoo gardens: 8-14 columns huddled on a bench, a handful of gardens along the route
    for (let k = 0; k < 9; k++) {
      const s = road.sStart + L * (0.06 + k * 0.105 + (hash(k * 3.3) - 0.5) * 0.04), side = hash(k * 1.9) < 0.5 ? -1 : 1, t = side * (E(s) + 30 + hash(k * 7.1) * 120), c = P(s, t);
      if (other(c.x, c.z, t, 25)) continue;
      for (let j = 0, nj = 8 + Math.floor(hash(k * 5.5) * 7); j < nj; j++) {
        const a = hash(k * 11 + j) * 6.283, d = 4 + hash(k * 13 + j * 3) * 22, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, sc = 0.7 + hash(k * 17 + j) * 0.7;
        const l = level4(x, z, 2.5 * sc); if (l.span > 1.6 * sc || !free(x, z, 3 * sc)) continue;
        const pr = tr.project(x, z, -1, {}); if (pr.d < E(pr.s) + 8) continue;
        taken.push([x, z, 3 * sc]); HR[(k + j) % H.length].push([x, l.lo - 0.3 * sc, z, hash(k * 19 + j) * 6.283, sc]);
      }
    }
    // slickrock domes: alone or in pairs, back from the road on level ground
    for (let k = 0; k < 40; k++) {
      const s = road.sStart + L * hash(k * 2.71 + 0.3), side = hash(k * 4.3) < 0.5 ? -1 : 1, t = side * (E(s) + 70 + hash(k * 6.1) * 260), p = P(s, t), sc = 0.8 + hash(k * 8.7) * 0.8, rr = 16 * sc;
      if (other(p.x, p.z, t, rr + 15) || !free(p.x, p.z, rr)) continue;
      const l = level4(p.x, p.z, rr * 0.6); if (l.span > 11) continue;
      taken.push([p.x, p.z, rr]); DR[k % D.length].push([p.x, l.lo - 2.5 * sc, p.z, hash(k * 9.9) * 6.283, sc]);
    }
    // fins: further out, standing in parallel sets along the joint direction
    for (let k = 0; k < 24; k++) {
      const s = road.sStart + L * hash(k * 5.13 + 0.7), side = hash(k * 3.9) < 0.5 ? -1 : 1, t = side * (E(s) + 140 + hash(k * 2.2) * 300), p = P(s, t), sc = 0.8 + hash(k * 7.3) * 0.7;
      for (let j = 0; j < 3; j++) {
        const x = p.x + j * 11 * sc * 0.5, z = p.z + j * 11 * sc * 0.866, rr = 26 * sc;
        if (other(x, z, t, rr) || !free(x, z, rr * 0.6)) continue;
        const l = level4(x, z, rr * 0.35); if (l.span > 12) continue;
        taken.push([x, z, rr * 0.6]); FR[(k + j) % F.length].push([x, l.lo - 1.5, z, 1.047 + (hash(k * 3 + j) - 0.5) * 0.2, sc]);
      }
    }
    H.forEach((g, i) => placeInst(level, g, hoodM, HR[i], { name: 'rr:hoodoo' }));
    D.forEach((g, i) => placeInst(level, g, domeM, DR[i], { name: 'rr:dome' }));
    F.forEach((g, i) => placeInst(level, g, finM, FR[i], { name: 'rr:fin' }));
    stats.hoodoos = HR.reduce((m, r) => m + r.length, 0); stats.domes = DR.reduce((m, r) => m + r.length, 0); stats.fins = FR.reduce((m, r) => m + r.length, 0);
  }
  // ---- the skyline: buttes and mesas beyond the baked terrain, all round, nearest ~2.5 km out
  {
    let cx = 0, cz = 0, ys = []; for (let s = road.sStart; s < road.sFinish; s += 50) { cx += tr.x(s); cz += tr.z(s); ys.push(tr.y(s)); }
    const n = ys.length; cx /= n; cz /= n; ys.sort((p, q) => p - q);
    const base = ys[0] - 70, list = [];   // below the lowest road: the skirts sink into the haze, never sheet over the map
    const clear = (x, z, r) => Math.max(T.ox - x, x - (T.ox + T.sx), T.oz - z, z - (T.oz + T.sz)) > r + 250;   // the whole butte, skirt included, beyond the baked ground
    for (let k = 0; k < 22; k++) {
      const a = k / 22 * Math.PI * 2 + (hash(k * 3.1) - 0.5) * 0.25, d = 2600 + hash(k * 5.7) * 4200, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
      const mesa = hash(k * 7.7) < 0.4, R = mesa ? 300 + hash(k) * 350 : 90 + hash(k * 2.2) * 170, Ht = mesa ? 120 + hash(k * 4.4) * 140 : 150 + hash(k * 6.6) * 170;
      if (!clear(x, z, R * 1.9 * (mesa ? 1.6 : 1.0))) continue;
      list.push([x, z, R, Ht, mesa ? 1.6 + hash(k * 9) * 1.2 : 1 + hash(k * 8) * 0.8, k * 13.7]);
    }
    farButtes(level, list, base); stats.buttes = list.length;
  }
  level.redrockStats = stats;
}
