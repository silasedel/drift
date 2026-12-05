// [karst] checks the road-carrying pillars' meshes (karst_pillars.js cutPillar) for rock inside the road's clearance:
//   node dev/karst_cutcheck.mjs   -> per pillar: vertices within the paved width and 0.2-4.5 m over the deck (should be 0)
import { Track } from '../src/run/track.js';
import { MAPS } from '../src/drift/maps.js';
import { cutPillar } from '../src/drift/karst_pillars.js';
const def = MAPS.karst, tr = new Track(def.track);
const merge = (l) => { const o = []; for (const g of [...l].sort((a, b) => a.s0 - b.s0)) { const p = o[o.length - 1]; if (p && g.s0 <= p.s1 + 1) p.s1 = Math.max(p.s1, g.s1); else o.push({ ...g }); } return o; };
const tagsOf = (n) => merge(tr.tags.filter((g) => g.tag === n));
const level = { track: tr, road: {} };
for (const [name, o] of [['spiral', { ext: 60, ceil: 6.2, seed: 11 }], ['wrap', { ext: 70, ceil: 0, P: 60, seed: 23, J: 96 }]]) for (const R of tagsOf(name)) {
  const _ = 0, yTop = tr.y(R.s0) + (name === 'spiral' ? 26 : 34);
  const P = cutPillar(level, { s0: R.s0, s1: R.s1, yTop, yBase: 120, ...o });
  const pos = P.geo.attributes.position; let bad = 0; const ex = [];
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), q = tr.project(x, z, -1, {});
    if (q.s < R.s0 - 40 || q.s > R.s1 + 40) continue;
    const yr = tr.y(q.s), rw = tr.val('rw', q.s);
    if (q.d < rw - 0.05 && y > yr + 0.2 && y < yr + 4.5) { bad++; if (ex.length < 6) ex.push([Math.round(q.s - R.s0), +q.d.toFixed(1), +(y - yr).toFixed(1)]); }
  }
  // triangles: points on a 4 x 4 barycentric grid of every triangle near the road
  const idx = P.geo.index.array; let badT = 0; const exT = [];
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k], b = idx[k + 1], c = idx[k + 2]; let hit = false;
    for (let u = 0; u <= 4 && !hit; u++) for (let v = 0; v <= 4 - u && !hit; v++) {
      const w = 4 - u - v, f = (i, d) => (pos.array[a * 3 + d] * u + pos.array[b * 3 + d] * v + pos.array[c * 3 + d] * w) / 4;
      const x = f(0, 0), y = f(0, 1), z = f(0, 2), q = tr.project(x, z, -1, {});
      if (q.s < R.s0 - 40 || q.s > R.s1 + 40) continue;
      const yr = tr.y(q.s), rw = tr.val('rw', q.s); if (q.d < rw - 0.15 && y > yr + 0.3 && y < yr + 4.5) { hit = true; if (exT.length < 4) exT.push([Math.round(q.s - R.s0), a, b, c, Math.round(a / 0 || 0)]); }
    }
    if (hit) badT++;
  }
  console.log(name, 'verts', pos.count, 'in the clearance', bad, JSON.stringify(ex), 'triangles through it', badT, JSON.stringify(exT.map((e) => e.slice(0, 4))));
}
