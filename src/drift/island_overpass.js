// [isl5] VOLCANO ISLAND: the overpasses. Where a leg of the course passes over another (the Spiral on the climb, the
// Corkscrew before the canyon) the lower road cuts its way through under it (terrain roadCap), so the upper road is left
// standing on nothing: it gets a cast concrete deck. A box girder under the tarmac and the shoulders (wide enough to carry
// the guardrail posts), cast fascias, and a skirt from the deck edge down to the ground wherever the ground comes within a
// few metres of it (the abutments and wing walls); over the cut itself the span is open. Piers go in under a long span,
// never on the road below. overpassSpans() is also read by the planting (dress_island.js islandAvoid: nothing under a deck).
import * as THREE from 'three';

const FLOAT = 2.2;   // m of air under the road centre that makes it a deck

export function overpassSpans(level) {
  if (level._ovp) return level._ovp;
  const tr = level.track, road = level.road, T = level.terrain, out = [];
  if (!tr || !road || !T) return (level._ovp = out);
  const ds = tr.ds, ia = road.loop ? road.ia : 0, ib = road.loop ? road.ib : road.n - 1;
  const skip = (tr.tags || []).filter((g) => g.tag === 'bridge' || g.tag === 'bridge2' || g.tag === 'tube' || g.tag === 'tubeglass');   // [isl-tube] the glass tube is not an overpass
  const holes = road.holes || [];
  const fl = new Uint8Array(road.n), q = {};
  for (let i = ia; i <= ib; i++) {
    const s = i * ds, w = tr.wrap(s);
    if (skip.some((g) => w > g.s0 - 8 && w < g.s1 + 8) || holes.some((h) => w > h.s0 - 30 && w < h.s1 + 40)) continue;
    road.pt(i, 0, 0, q); const y = tr.py[i] + (road.lift ? road.lift[i] : 0);
    if (y - T.height(q.x, q.z) > FLOAT) fl[i] = 1;
  }
  for (let i = ia; i <= ib; i++) {
    if (!fl[i]) continue; let j = i; while (j + 1 <= ib && (fl[j + 1] || (j + 2 <= ib && fl[j + 2]) || (j + 3 <= ib && fl[j + 3]))) j++;
    if (j - i >= 2) out.push({ a: i, b: j, s0: i * ds, s1: j * ds });
    i = j;
  }
  return (level._ovp = out);
}
// metres to the nearest deck centre line (Infinity when there is none within 40 m), for the planting
export function underDeck(level, x, z) {
  const sp = overpassSpans(level), tr = level.track; let best = Infinity;
  for (const S of sp) for (let i = S.a - 6; i <= S.b + 6; i += 1) { const d = Math.hypot(tr.px[i] - x, tr.pz[i] - z); if (d < best) best = d; }
  return best;
}

export async function buildOverpasses(level, A) {
  const tr = level.track, road = level.road, T = level.terrain, spans = overpassSpans(level); if (!spans.length) return null;
  let mat; try { mat = await A.texMaterial('concrete', { repeat: 1, color: new THREE.Color(0.8, 0.78, 0.74) }); } catch (e) { mat = new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.9 }); }
  mat.side = THREE.DoubleSide;
  const grp = new THREE.Group(); grp.name = 'isl5:overpass'; const q = {}, P = [], U = [], I = [];
  const surf = (i, t) => tr.py[i] + road.lift[i] - t * Math.tan(road.bank[i]);
  const sweep = (a, b, prof) => {   // prof: [(i) => [t, dy]] along a..b
    const m = prof.length, base = P.length / 3;
    for (let i = a; i <= b; i++) { let acc = 0, pv = null; for (let k = 0; k < m; k++) { const [t, y] = prof[k](i); road.pt(i, t, 0, q); const Y = y; if (pv) acc += Math.hypot(t - pv[0], Y - pv[1]); pv = [t, Y]; P.push(q.x, Y, q.z); U.push(i * tr.ds / 3, acc / 3); } }
    for (let i = 0; i < b - a; i++) for (let k = 0; k < m - 1; k++) { const v = base + i * m + k, w = v + m; I.push(v, w, v + 1, v + 1, w, w + 1); }
  };
  const stats = [];
  for (const S of spans) {
    const a = Math.max(road.ia ?? 0, S.a - 5), b = Math.min((road.ib ?? road.n - 1), S.b + 5), W = (i) => road.rw[i] + road.railOff + 0.45;
    // the box girder: shoulders at road level out to past the rail, fascia, a chamfered soffit 1.6 m down
    sweep(a, b, [(i) => [-(road.rw[i] - 0.15), surf(i, -road.rw[i]) - 0.03], (i) => [-W(i), surf(i, -W(i)) - 0.03], (i) => [-W(i), surf(i, -W(i)) + 0.12], (i) => [-W(i) - 0.12, surf(i, -W(i)) + 0.12], (i) => [-W(i) - 0.12, surf(i, -W(i)) - 0.85],
      (i) => [-(W(i) - 1.0), surf(i, 0) - 1.65], (i) => [W(i) - 1.0, surf(i, 0) - 1.65], (i) => [W(i) + 0.12, surf(i, W(i)) - 0.85], (i) => [W(i) + 0.12, surf(i, W(i)) + 0.12], (i) => [W(i), surf(i, W(i)) + 0.12], (i) => [W(i), surf(i, W(i)) - 0.03], (i) => [road.rw[i] - 0.15, surf(i, road.rw[i]) - 0.03]]);
    // skirts: from the fascia down to the ground where it is close under the deck (abutments, wing walls)
    for (const sd of [-1, 1]) {
      let r0 = -1;
      const close = (i) => { const t = sd * (W(i) + 0.12); road.pt(i, t, 0, q); const g = T.height(q.x, q.z), y = surf(i, t) - 0.85; return y - g > 0.05 && y - g < 7.5 ? g : null; };
      for (let i = a; i <= b + 1; i++) {
        const g = i <= b ? close(i) : null;
        if (g !== null && r0 < 0) r0 = i;
        if ((g === null || i === b + 1) && r0 >= 0) { const r1 = g === null ? i - 1 : i;
          if (r1 > r0) sweep(r0, r1, [(k) => [sd * (W(k) + 0.12), surf(k, sd * W(k)) - 0.85], (k) => { const t = sd * (W(k) + 0.12); road.pt(k, t, 0, q); return [t, T.height(q.x, q.z) - 0.6]; }]);
          r0 = -1; }
      }
    }
    // piers under a long open span: a pair of round columns at mid-span, if neither stands on another leg of the road
    const open = []; for (let i = S.a; i <= S.b; i++) { road.pt(i, 0, 0, q); if (surf(i, 0) - T.height(q.x, q.z) > 6) open.push(i); }
    let piers = 0;
    if (open.length * tr.ds > 30) {
      const i = open[open.length >> 1];
      for (const t of [-(road.rw[i] - 0.8), road.rw[i] - 0.8]) {
        road.pt(i, t, 0, q); const pr = tr.project(q.x, q.z, -1, {}), dS = Math.abs(tr.wrap(pr.s) - tr.wrap(i * tr.ds));
        let clear = true; for (let j = 0; j < tr.n; j += 2) { const d0 = Math.abs(tr.wrap(j * tr.ds) - tr.wrap(i * tr.ds)); if (Math.min(d0, tr.lapLength - d0) < 40) continue; if (Math.hypot(tr.px[j] - q.x, tr.pz[j] - q.z) < tr.ch.rw[j] + 2.5) { clear = false; break; } }
        if (!clear || dS > 1e9) continue;
        const top = surf(i, 0) - 1.6, g = T.height(q.x, q.z) - 0.5, h = top - g; if (h < 1) continue;
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, h, 18), mat); c.position.set(q.x, g + h / 2, q.z); c.castShadow = c.receiveShadow = true; grp.add(c); piers++;
      }
    }
    stats.push({ from: Math.round(S.s0 - road.sStart), to: Math.round(S.s1 - road.sStart), piers });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('uv1', g.attributes.uv);
  const me = new THREE.Mesh(g, mat); me.castShadow = me.receiveShadow = true; me.name = 'isl5:decks'; grp.add(me);
  level.root.add(grp);
  // the deck is solid ground for a wheel that strays onto the shoulder strip (past it, the guardrail)
  { const prev = road.opts.edgeY, out = road.railOff + 0.45;   // [float] (it was only said here: the wheels sank 0.3 m into the drawn strip)
    const on = spans.map((S) => [(S.a - 5) * tr.ds, (S.b + 5) * tr.ds]);
    road.opts.edgeY = (s, d, yRoad, ...r) => (d < out && on.some((o) => s >= o[0] && s <= o[1]) ? yRoad - 0.03 : prev ? prev(s, d, yRoad, ...r) : null); }
  return stats;
}
