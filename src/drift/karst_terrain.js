// [karst] Karst Peaks' ground: the side-terrain surface (terrain.js TG_SIDE reads it as tSide) built from the mountain legs
// only. Every leg on the massif raises the slope on its uphill side (biome.side.up) and drops it on the other, like
// Terrain._sideSurface; the legs out on the structures (the bridges, the pillar tops, the coil: biome.side.sky tags) are left
// out, so under them and all round the pillars the ground is the valley floor, ~300 m down, where the mist lies. The floor
// itself rolls gently and carries a braided stream bed toward the north-east.
const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
export const fbm2 = (x, z, oct = 4) => { let a = 0, w = 0.5, t = 0; for (let i = 0; i < oct; i++) { a += w * vnoise(x, z); t += w; w *= 0.5; const nx = x * 1.6 - z * 1.2, nz = x * 1.2 + z * 1.6; x = nx + 17.3; z = nz + 5.1; } return a / t; };
// the valley floor's height at (x, z): shared with the pillars (their feet stand in it) and the mist
export function karstFloor(x, z, floor) { return floor + (fbm2(x * 0.004, z * 0.004, 4) - 0.5) * 26 + (fbm2(x * 0.02 + 3, z * 0.02 + 7, 3) - 0.5) * 5; }

// [karstv3] mountain height over the floor at (x, z) (0 .. ~560 m): broad massifs (low-frequency domes) carved by ridged
// gorges, their tops rounded into forested shoulders, the sides steep (the terrain shader's bench and flute shaping turns
// them into bedded cliffs)
export function karstMountain(x, z) {
  const m = fbm2(x * 0.0011 + 4.1, z * 0.0011 - 2.7, 4), ridge = 1 - Math.abs(fbm2(x * 0.0026 - 7, z * 0.0026 + 3, 4) * 2 - 1), g = ss(0.3, 0.72, m);
  // domes and ridges, no plateaus (flat tops lay inside the cloud band and read as pale slabs from above)
  let h = Math.pow(g, 0.85) * (300 + 330 * ridge * ridge) + (fbm2(x * 0.009 + 2, z * 0.009 - 6, 3) - 0.5) * 90 * g;
  // [karstv5] buttresses and gullies down the flanks, crags (no smooth planes)
  const rb = 1 - Math.abs(fbm2(x * 0.017 + 5, z * 0.017 - 2, 3) * 2 - 1);
  h += ((rb * rb) - 0.45) * 55 * g + (fbm2(x * 0.05 - 3, z * 0.05 + 8, 2) - 0.5) * 16 * g;
  h *= 1 - 0.55 * ss(0.62, 0.9, 1 - Math.abs(fbm2(x * 0.006 + 1.3, z * 0.006 - 8.1, 3) * 2 - 1));   // gorges cut through the massifs
  return Math.max(0, h);
}

export function karstSurface(T, o) {
  const tr = T.track, cell = o.cell || 8, w = Math.ceil(T.sx / cell) + 1, h = Math.ceil(T.sz / cell) + 1, ox = T.ox, oz = T.oz;
  const ul = Math.hypot(o.up[0], o.up[1]) || 1, ux = o.up[0] / ul, uz = o.up[1] / ul, rise = o.rise ?? 0.45, fall = o.fall ?? 0.6, crest = o.crest ?? 160, floor = o.floor ?? 150;
  const sky = (tr.tags || []).filter((g) => (o.sky || []).includes(g.tag));
  const inSky = (s) => sky.some((g) => s > g.s0 - 6 && s < g.s1 + 6);
  const stx = [], stz = [], sty = [], sts = [];
  for (let i = 0; i < tr.n; i += 2) { const s = i * tr.ds; if (inSky(s)) continue; stx.push(tr.px[i]); stz.push(tr.pz[i]); sty.push(tr.py[i]); sts.push(s); }
  const last = tr.n - 1; for (let d = 8; d < 1600; d += 8) for (const [i, sg] of [[0, -1], [last, 1]]) { const hd = tr.head[i]; stx.push(tr.px[i] + Math.sin(hd) * d * sg); stz.push(tr.pz[i] + Math.cos(hd) * d * sg); sty.push(tr.py[i]); sts.push(i * tr.ds + d * sg); }
  // the structures' stations: the ground nearer to them than to any mountain leg is the valley (the massif ends in a cliff
  // halfway between, instead of its slopes running out under the bridges and round the pillars)
  const kx = [], kz = []; for (let i = 0; i < tr.n; i += 4) { const s = i * tr.ds; if (!inSky(s)) continue; kx.push(tr.px[i]); kz.push(tr.pz[i]); }
  const KB = 64, kbins = new Map(); kx.forEach((x, k) => { const key = Math.floor(x / KB) * 100003 + Math.floor(kz[k] / KB); if (!kbins.has(key)) kbins.set(key, []); kbins.get(key).push(k); });
  const nearSky = (x, z, lim) => { let d = lim; const i0 = Math.floor((x - lim) / KB), i1 = Math.floor((x + lim) / KB), j0 = Math.floor((z - lim) / KB), j1 = Math.floor((z + lim) / KB); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const k of kbins.get(i * 100003 + j) || []) d = Math.min(d, Math.hypot(x - kx[k], z - kz[k])); return d; };
  const N = stx.length, B = 48, bw = Math.ceil(T.sx / B) + 1, bh = Math.ceil(T.sz / B) + 1, bins = Array.from({ length: bw * bh }, () => []);
  for (let k = 0; k < N; k++) { const bi = Math.floor((stx[k] - ox) / B), bj = Math.floor((stz[k] - oz) / B); if (bi >= 0 && bj >= 0 && bi < bw && bj < bh) bins[bj * bw + bi].push(k); }
  const near = (x, z) => {
    const ci = Math.floor((x - ox) / B), cj = Math.floor((z - oz) / B); let best = 1e18, bk = -1;
    for (let r = 0; r < Math.max(bw, bh); r++) {
      if (bk >= 0 && (r - 1) * B > Math.sqrt(best)) break;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= bw || j >= bh) continue;
        for (const k of bins[j * bw + i]) { const dx = x - stx[k], dz = z - stz[k], d = dx * dx + dz * dz; if (d < best) { best = d; bk = k; } }
      }
    }
    if (bk < 0) for (let k = 0; k < N; k++) { const dx = x - stx[k], dz = z - stz[k], d = dx * dx + dz * dz; if (d < best) { best = d; bk = k; } }
    return bk;
  };
  const soft = (a, b, k) => -Math.log(Math.exp(-a / k) + Math.exp(-b / k)) * k;
  const M0 = new Float32Array(w * h), D = new Float32Array(w * h), MT = new Float32Array(w * h), SK = new Float32Array(w * h), FL = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = ox + i * cell, z = oz + j * cell, k = near(x, z), dx = x - stx[k], dz = z - stz[k], u = dx * ux + dz * uz, c = j * w + i;
    // the massif: a forested plateau over the uphill side, stepped back in sandstone benches; a near-sheer fall to the floor
    let y = sty[k] + (u > 0 ? crest * Math.tanh(u * rise / crest) : u * fall);
    if (u > 0) y += (fbm2(x * 0.006, z * 0.006, 4) - 0.45) * 60 * ss(60, 300, u);
    const fl = karstFloor(x, z, floor);
    // [karstv5] the massif's fall was one planar wall per leg (the user: 'a generic flat unrealistic wall'): buttresses and
    // gullies of quartzite split along vertical joints (ridged noise, 20-45 m apart), only 28 m and more off the road
    { const dm0 = Math.hypot(dx, dz), rib = 1 - Math.abs(fbm2(x * 0.024 + 3.3, z * 0.024 - 1.7, 3) * 2 - 1), rib2 = 1 - Math.abs(fbm2(x * 0.06 - 9, z * 0.06 + 4, 2) * 2 - 1);
      y += ((rib * rib - 0.4) * 34 + (rib2 - 0.5) * 9) * ss(28, 70, dm0) * (u < 0 ? 1 : 0.35); }
    y = -soft(-y, -fl, 6);
    const dm = Math.hypot(dx, dz);
    // [karstv5] where the massif gives way to a structure's valley it fell as one sheer smooth plane along the bisector (seen
    // in fog from the gorge road as a pale gray wall): a wider fall, its line broken by buttresses and gullies
    if (kx.length) { const dsk = nearSky(x, z, dm + 160); if (dsk < dm + 140) { const rb = 1 - Math.abs(fbm2(x * 0.021 + 7, z * 0.021 - 4, 3) * 2 - 1);
      const kOld = ss(-30, 50, dm - dsk - 10 + (fbm2(x * 0.01, z * 0.01, 3) - 0.5) * 50), kNew = ss(-20, 170, dm - dsk - 10 + (fbm2(x * 0.01, z * 0.01, 3) - 0.5) * 70 + (rb * rb - 0.4) * 90);
      y += (fl - y) * (kOld + (kNew - kOld) * ss(35, 70, dm) * ss(50, 110, dsk)); } }   // (as before within 35 m of a leg and 50 m of a structure: the road's banks and drops, and the ground at the bridges' ends, stay as they were)
    // [karstv3] the mountains (the user: "a lot more mountainous ... just a few pillars"): away from every leg of the road and
    // every structure the valley floor rises into steep forested quartzite massifs and ridges, 250-560 m over the floor, cut by
    // gorges; the road's own valleys (the drops under the bridges, round the coils) stay open
    { const dAll = Math.min(dm, kx.length ? nearSky(x, z, 700) : 700), mk = ss(170, 460, dAll + (fbm2(x * 0.004 + 9, z * 0.004 - 3, 3) - 0.5) * 160);   // (from 120 m: the valleys between are gorges, not a plain)
      // [karstv4] the bake's edge: the terrain shader clamps the side map there and repeats the edge row out to the horizon (the
      // "pale slabs" seen from above were mountain tops and floor stretched flat into the cloud band). The last 280 m sink
      // under the valley mist (floor - 90 m), so what repeats beyond lies in the sea of cloud the horizon strip shows
      const de = Math.min(x - ox, ox + T.sx - x, z - oz, oz + T.sz - z), ke = ss(160, 460, de);   // ([karstv5] the mountains gone well before the edge: their repeated edge rows stood as pale wedges)
      // [karstv5] the mountains and the edge sink are laid on after the blur below (blurred, the far massifs were smooth planes
      // that read as flat gray wedges in the fog)
      MT[c] = mk > 0 && ke > 0 ? fl + karstMountain(x, z) * mk * ke : -1e9;
      // ([karstv5] the sink: the outermost 60-200 m always: the course never comes that near the bake's edge, but its lead-in lines do, and the massif's crest stood there repeated to the horizon)
      SK[c] = ke < 1 ? (1 - ke) * Math.max(ss(60, 160, dm), 1 - ss(60, 200, de)) : 0; FL[c] = fl; }
    M0[c] = y; D[c] = dm;
  }
  const blur = (src, r) => { const g = []; let t = 0; for (let q = -r; q <= r; q++) { const v = Math.exp(-q * q / (r * r * 0.5)); g.push(v); t += v; } const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let a = 0; for (let q = -r; q <= r; q++) a += src[j * w + Math.min(w - 1, Math.max(0, i + q))] * g[q + r]; tmp[j * w + i] = a / t; }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let a = 0; for (let q = -r; q <= r; q++) a += tmp[Math.min(h - 1, Math.max(0, j + q)) * w + i] * g[q + r]; out[j * w + i] = a / t; }
    return out; };
  // exact beside the road, lightly smoothed past the cut banks, broad forms far out; the massif's fall to the floor stays steep
  const r = Math.max(2, Math.round((o.blur ?? 24) / cell)), MB = blur(M0, r), MB2 = blur(MB, r * 2), M = new Float32Array(w * h);
  for (let c = 0; c < w * h; c++) { const d = D[c]; let y = M0[c] + (MB[c] - M0[c]) * ss(10, 28, d); y += (MB2[c] - y) * ss(60, 220, d) * 0.6; if (MT[c] > y) y = MT[c]; if (SK[c] > 0) y += (FL[c] - 90 - y) * SK[c]; M[c] = y; }
  return { data: M, w, h, ox, oz, cell };
}

// [karstv6] the verge plan (the user: "it's lame with the consistent angle towards the road ... some parts flat, some parts
// more of a cliff, some parts up, and even an overhang"). The road used to meet the ground at one cut and one fill slope all
// the way down the mountain. Now each side of the road changes every 50-200 m between
//   cut      the old cut bank / fill bank
//   wall     a quartzite wall straight up from the inside edge (cut slope x2.7: ~80 degrees, its foot wandering a metre)
//   gentle   a forested slope that rises (or falls) at a third of the angle
//   terrace  a flat ledge 5-11 m wide before a wall (on the hill side and on level ground): grass, shrubs, bamboo
//   drop     a sheer fall on the outside of the road
//   over     an overhang: a 3 m alcove at road level under a rock roof (karst_overhang.js draws the roof; the alcove's back
//            wall is the terrain, so the car meets solid ground exactly where the rock is)
// Per side and station: [extra bench (m), cut slope x, fill slope x, foot wander (m)] and [rise (m), reach (m), -, -]: the
// slope surface lifted to at least `rise` over the road out to `reach` m from the line (a wall that really stands up, a bluff
// over an overhang), or, negative, sunk that far under it (a deeper sheer drop); all ramped over 12-24 m between zones.
// Returns { data: 4 texture rows [t < 0, t > 0, their rises], rows, zones: [{ side, s0, s1, kind }] } (terrain.js TG_KVARY).
export const VERGE_KINDS = { cut: [0, 1, 1, 0], wall: [0.3, 2.9, 1, 0.5], gentle: [1.5, 0.3, 0.42, 0], terrace: [7, 2.2, 4, 0.6], drop: [0.2, 1, 7, 0.6], over: [3.0, 8, 1, 0.1] };   // ([karstv9] an overhang's rock stands straight up behind its alcove: the roof is held by it)   // (walls 2.7x the cut: 77-81 degrees, steeper aliases on the 1 m grid)
export function karstVerge(T, o, S) {
  const tr = T.track, n = tr.n, ds = tr.ds, rwA = tr.ch.rw;
  let seed = (o.vergeSeed ?? 6061) >>> 0; const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const Mat = (x, z) => { const fx = Math.min(S.w - 1.001, Math.max(0, (x - S.ox) / S.cell)), fz = Math.min(S.h - 1.001, Math.max(0, (z - S.oz) / S.cell)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, D = S.data, w = S.w;
    return (D[j * w + i] * (1 - u) + D[j * w + i + 1] * u) * (1 - v) + (D[(j + 1) * w + i] * (1 - u) + D[(j + 1) * w + i + 1] * u) * v; };
  const at = (i, t) => [tr.px[i] - Math.cos(tr.head[i]) * t, tr.pz[i] + Math.sin(tr.head[i]) * t];   // the path field's lateral (terrain.js: t > 0 along (-cos h, sin h))
  const tags = tr.tags || [], inTag = (s, names, pad) => tags.some((g) => names.includes(g.tag) && s > g.s0 - pad && s < g.s1 + pad);
  const SKY = o.sky || [];
  // other legs near a station (the ladders' switchbacks, the coils): no overhang there
  const B = 32, bins = new Map(); for (let i = 0; i < n; i += 2) { const k = Math.floor(tr.px[i] / B) * 100003 + Math.floor(tr.pz[i] / B); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(i); }
  const otherLeg = (i, r) => { const x = tr.px[i], z = tr.pz[i]; for (let a = Math.floor((x - r) / B); a <= Math.floor((x + r) / B); a++) for (let b = Math.floor((z - r) / B); b <= Math.floor((z + r) / B); b++) for (const k of bins.get(a * 100003 + b) || []) if (Math.abs(k - i) * ds > 160 && Math.hypot(tr.px[k] - x, tr.pz[k] - z) < r) return true; return false; };
  const rows = [new Float32Array(n * 4), new Float32Array(n * 4)], lifts = [new Float32Array(n * 4), new Float32Array(n * 4)], zones = [];
  let nOver = 0;
  for (let side = 0; side < 2; side++) {
    const sd = side ? 1 : -1, row = rows[side], lift = lifts[side]; let i = 0, prev = '';
    while (i < n) {
      const L = Math.round((50 + R() * 150) / ds), i1 = Math.min(n, i + L), s0 = i * ds, s1 = (i1 - 1) * ds;
      let up = 0, upFar = 1e9, keep = 0, cnt = 0, nearEnds = false, cliffSide = 0;
      for (let k = i; k < i1; k += 2) {
        const s = k * ds, rw = rwA ? rwA[k] : 3, [x, z] = at(k, sd * (rw + 14)), [x2, z2] = at(k, sd * (rw + 30));
        up += Mat(x, z) - tr.py[k]; upFar = Math.min(upFar, Mat(x2, z2) - tr.py[k]); cnt++;
        if (inTag(s, SKY, 40) || inTag(s, ['ladder'], 24) || s < 40 || s > (n - 1) * ds - 60) keep++;
        if (s < 330 || s > (n - 1) * ds - 430) nearEnds = true;   // (the start grid and the finish: no roof over them)
        const dA = sd < 0 ? tr.ch.dropL : tr.ch.dropR; if (dA && dA[k] > 0.5) cliffSide++;   // (a cliff ledge's drop side: the track's channel forces the fall)
      }
      up /= Math.max(1, cnt);
      if (cliffSide) up = Math.min(up, -4);   // never a wall, a terrace or a roof over a forced drop
      let kind = 'cut';
      if (keep < cnt * 0.3) {
        const pick = (w) => { let t = 0; for (const k in w) if (k !== prev) t += w[k]; let r = R() * t; for (const k in w) { if (k === prev) continue; r -= w[k]; if (r <= 0) return k; } return 'cut'; };
        if (up > 3) {
          const G = o.gallery, nearGal = G && s1 > G.s0 - 80 && s0 < G.s1 + 80;
          const canOver = false && nOver < 7 && upFar > 4 && !nearEnds && !nearGal && !otherLeg(Math.floor((i + i1) / 2), 55);   // [karstv10] no more free-standing overhang roofs (they read as panels laid on the cliff; the Hanging Gallery is the road's one roof of rock)
          kind = pick({ wall: 0.3, gentle: 0.2, terrace: 0.18, cut: 0.08, ...(canOver ? { over: 0.4 } : {}) });
        } else if (up < -3) kind = pick({ drop: 0.45, gentle: 0.25, cut: 0.3 });   // (no terrace on the fall side: a car slid along its flat and off its unrailed edge)
        else kind = pick({ gentle: 0.32, terrace: 0.3, wall: 0.2, cut: 0.18 });
      }
      let i1z = i1;
      if (kind === 'over') { i1z = Math.min(i1, i + Math.round((45 + R() * 45) / ds)); nOver++; }   // the roof 45-90 m long; the rest of the zone a wall
      const P = VERGE_KINDS[kind];
      const v = kind === 'over' ? P.slice() : P.map((a, k) => (k === 0 || k === 3 ? a * (0.7 + R() * 0.6) : 1 + (a - 1) * (0.8 + R() * 0.4)));
      // the rise: walls 16-32 m, a bluff of 26-34 m over an overhang, 12-22 m behind a terrace; drops 20-45 m deeper
      const lv = kind === 'over' ? [30 + R() * 6, 26 + R() * 8, 1, 0] : kind === 'wall' ? [16 + R() * 16, 24 + R() * 16, 0, 0] : kind === 'terrace' && up > -3 ? [12 + R() * 10, 28 + R() * 10, 0, 0]
        : kind === 'drop' ? [-(20 + R() * 25), 30 + R() * 12, 0, 0] : [0, 30, 0, 0];
      for (let k = i; k < i1z; k++) { row.set(v, k * 4); lift.set(lv, k * 4); }
      if (i1z < i1) { const wv = VERGE_KINDS.wall, wl = [16 + R() * 12, 26, 0, 0]; for (let k = i1z; k < i1; k++) { row.set(wv, k * 4); lift.set(wl, k * 4); } }
      zones.push({ side: sd, s0, s1: (i1z - 1) * ds, kind });
      if (i1z < i1) zones.push({ side: sd, s0: i1z * ds, s1, kind: 'wall' });
      prev = kind; i = i1;
    }
    // ramps between zones: 12 m box filter (twice: a smooth start and end)
    // [karstv7] the gallery (o.gallery { s0, s1, side }): on its inside a steep wall behind the tunnel's inner wall and a bluff
    // 46 m over the road above it (the rock the tunnel is cut into)
    if (o.gallery && o.gallery.side === sd) { const G = o.gallery; for (let k = Math.max(0, Math.floor((G.s0 - 30) / ds)); k <= Math.min(n - 1, Math.ceil((G.s1 + 30) / ds)); k++) { { const inG = k * ds > G.s0 - 3 && k * ds < G.s1 + 3; row.set([inG ? 1.6 : 0.2, inG ? 8 : 5, 1, 0], k * 4); lift.set([46, 34, inG ? 1 : 0, 0], k * 4); } } zones.push({ side: sd, s0: G.s0, s1: G.s1, kind: 'gallery' }); }   // ([karstv11] the hard, steeper foot under the gallery only: past its portals it made a saw-tooth toe again)   // ([karstv8] cut slope x5, and 30 m past each portal: the bluff right behind the gallery and its brows, its face runs into it)
    const box = (arr, r) => { for (let pass = 0; pass < 2; pass++) { const src = arr.slice(); for (let k = 0; k < n; k++) for (let c = 0; c < 4; c++) { let a = 0, m = 0; for (let q = -r; q <= r; q++) { const kk = Math.min(n - 1, Math.max(0, k + q)); a += src[kk * 4 + c]; m++; } arr[k * 4 + c] = a / m; } } };
    box(row, Math.round(6 / ds)); box(lift, Math.round(12 / ds));
  }
  // the texture: every station, or every other one past 4096 (WebGL's guaranteed width; the zones ramp over 12 m and more)
  const st = Math.ceil(n / 4096), tw = Math.ceil(n / st), data = new Float32Array(tw * 4 * 4);
  [rows[0], rows[1], lifts[0], lifts[1]].forEach((src, r) => { for (let i = 0; i < tw; i++) data.set(src.subarray(i * st * 4, i * st * 4 + 4), (r * tw + i) * 4); });
  return { data, tw, tds: ds * st, n, ds, rows, lifts, zones };
}
