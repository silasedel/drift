// [ring2] (void round) THE BREACH: a hole torn in THE RING's floor (its outer hull: under it is space) with the course
// crossing it on a rail-less catwalk, a hairpin turning out over it and a bite out of the catwalk to keep off; and the SKY
// HAIRPIN up on the high deck, its outside open to the 9 m drop. Everything here is derived from the course's tags, once
// per track, and used three ways: the baked ground (maps_ring.js preRoad: the hole's ground is 400 m down, so a car that
// leaves the catwalk falls out of the station, drawn falling away by the bend), the road (railMode: no barrier on the open
// edges; track.holes: the bite; road.opts.edgeY: the catwalk's 1.6 m deck margin and nothing past it) and the dressing
// (dress_ring.js: the floor cut round the hole, its rim, the catwalk's deck and girders, the bite's torn edge).
export const VOID_DROP = 400;
const MEMO = new WeakMap();

export function ringVoid(tr, RING, segs) {
  if (MEMO.has(tr)) return MEMO.get(tr);
  const tag = (n) => (tr.tags || []).find((g) => g.tag === n), V = tag('void'), E = tag('voidEnd'), K = tag('sky'), ds = tr.ds;
  let out = null;
  if (V && E) {
    const s0 = V.s0 + 6, s1 = E.s0 - 4;   // the catwalk: from a few metres into the void section to just before its end
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let s = s0 + 10; s <= s1 - 10; s += ds) { const x = tr.x(s), z = tr.z(s); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const M = 24, bay = [x0 - M, Math.max(RING.ZWALL + 52, z0 - M), x1 + M, Math.min(RING.ZOPEN - 24, z1 + M)];
    // the bite: 13 m out of the right side of the straight leg after the hairpin, from 0.6 m left of the center line (keep
    // left: 3.2 m of road beside it), well clear of its ends; the respawn's hole check (t = 0) sees it
    let gap = null;
    { const list = []; let sA = tr.s0; for (const g of segs || []) { list.push([sA, sA + g.len, g]); sA += Math.max(1, Math.round(g.len / ds)) * ds; }
      const hp = list.findIndex(([a, b, g]) => a >= V.s0 && (g.turn || 0) >= 150);
      const leg = hp >= 0 ? list[hp + 1] : null;
      if (leg && !leg[2].turn) { const m = (leg[0] + leg[1]) / 2; gap = { s0: m - 6.5, s1: m + 6.5, t0: -0.6, t1: 9, cut: 'cols', roll: 0, sR: leg[0] - 30, back: leg[0] - 40, pit: true, lavaDepth: 400, lose: 'INTO THE VOID' }; /* pit: nothing holds the car up over it; it falls and fades (game.js pitFall) */ }
    }
    gap = null;   // [void2] the user: the bite out of the catwalk removed (the catwalk is whole)
    out = { s0, s1, bay, gap, sky: K ? [K.s0 - 4, K.s1 + 4] : null };
  } else out = { s0: 1e9, s1: -1e9, bay: null, gap: null, sky: K ? [K.s0 - 4, K.s1 + 4] : null };
  // inVoid(s): the catwalk (both edges open); skyOpen(side, s): the sky hairpin's outside (it turns right: the left edge)
  out.inVoid = (s) => { const w = tr.wrap ? tr.wrap(s) : s; return w > out.s0 && w < out.s1; };
  out.skyOpen = (side, s) => { if (!out.sky) return false; const w = tr.wrap ? tr.wrap(s) : s; return side < 0 && w > out.sky[0] && w < out.sky[1]; };
  out.inBay = (x, z, pad = 0) => { const b = out.bay; if (!b) return false; const P = RING.P, dx = ((x - (b[0] + b[2]) / 2) % P + P * 1.5) % P - P / 2; return Math.abs(dx) < (b[2] - b[0]) / 2 + pad && z > b[1] - pad && z < b[3] + pad; };
  MEMO.set(tr, out);
  return out;
}
