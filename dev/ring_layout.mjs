// [ring2] THE RING layout numbers: lap length, closure, how far across the floor it wanders, where each section sits, the
// closest approach of two legs and how often each slice of the circumference is crossed (bulkheads must be crossed once).
//   node dev/ring_layout.mjs
import { Track } from '../src/run/track.js';
import { RING_MAP, RING } from '../src/drift/maps_ring.js';
{ const o = new Track({ ...RING_MAP.track, loop: false, lead: 0, tail: 0, smooth: 9 }); let turn = 0; for (const g of RING_MAP.track.segs) turn += g.turn || 0; console.log('natural: length', (o.s1 - o.s0).toFixed(0), 'dx', (o.px[o.n - 1] - o.px[0]).toFixed(0), 'dz', (o.pz[o.n - 1] - o.pz[0]).toFixed(0), 'turn', turn); }
if (process.argv.includes('-v')) {   // each segment's start (x, z) on the open, unfitted course
  const o = new Track({ ...RING_MAP.track, loop: false, lead: 0, tail: 0 }); let s = o.s0, line = '';
  RING_MAP.track.segs.forEach((g, i) => { const k = Math.round(s / o.ds); line += `${i}:${g.turn ? 'A' + g.turn : 'S' + g.len}@${o.px[k].toFixed(0)},${o.pz[k].toFixed(0)}${g.tag ? '[' + g.tag + ']' : ''}  `; s += g.len; });
  console.log(line);
}
const tr = new Track(RING_MAP.track);
const a = Math.round(tr.s0 / tr.ds), N = tr.lapN;
let zmin = 1e9, zmax = -1e9, ymax = -1e9;
for (let k = a; k <= a + N; k++) { zmin = Math.min(zmin, tr.pz[k]); zmax = Math.max(zmax, tr.pz[k]); ymax = Math.max(ymax, tr.py[k]); }
console.log('lap', tr.lapLength.toFixed(0), 'P', RING.P.toFixed(0), 'close', tr.closeError.toFixed(2), 'fit', tr.fitLengths.map((x) => x.toFixed(0)), 'z', zmin.toFixed(0), zmax.toFixed(0), 'ymax', ymax.toFixed(1));
console.log('end', (tr.px[a + N] - tr.px[a]).toFixed(1), (tr.pz[a + N] - tr.pz[a]).toFixed(1));
for (const g of tr.tags) { const k = Math.round(g.s0 / tr.ds), k1 = Math.round(g.s1 / tr.ds); console.log(g.tag.padEnd(8), 's', (g.s0 - tr.s0).toFixed(0), 'x', tr.px[k].toFixed(0), '..', tr.px[k1].toFixed(0), 'z', tr.pz[k].toFixed(0), 'h', (tr.head[k] * 180 / Math.PI).toFixed(0)); }
let best = 1e9, bi = 0, bj = 0;
for (let i = a; i < a + N; i += 3) for (let j = i + 60; j < a + N; j += 3) { const arc = Math.min(j - i, N - (j - i)) * tr.ds; if (arc < 130) continue; const d = Math.hypot(tr.px[i] - tr.px[j], tr.pz[i] - tr.pz[j]); if (d < best) { best = d; bi = i; bj = j; } }
console.log('min self', best.toFixed(1), 'at s', ((bi - a) * tr.ds).toFixed(0), ((bj - a) * tr.ds).toFixed(0));
{ // centres of the hairpins and the omega (arcs of 150 deg or more): where the spoke feet stand. Spokes are P / 6 apart.
  let sA = tr.s0; const out = [];
  for (const g of RING_MAP.track.segs) { const n = Math.max(1, Math.round(g.len / tr.ds)) * tr.ds; if (Math.abs(g.turn || 0) >= 150) { const sm = sA + n / 2, R = n / (Math.abs(g.turn) * Math.PI / 180), p = tr.point(sm, Math.sign(g.turn) * R); out.push(`${g.turn}@R${R.toFixed(0)} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`); } sA += n; }
  console.log('hairpin centres', out.join('  '), ' spoke spacing', (RING.P / 6).toFixed(1));
}
const P = RING.P; let s = '';
for (let xb = 0; xb < P; xb += 25) { let c = 0; for (let k = a; k < a + N; k++) { const x0 = tr.px[k], x1 = tr.px[k + 1]; if ((x0 - xb) * (x1 - xb) < 0) c++; } s += c; }
console.log(s);
