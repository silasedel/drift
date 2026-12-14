// [city2] NIGHT CITY district: the city round the route, out to the skyline. dress_city.js builds the route's own street (curbs,
// sidewalks, the street wall of library buildings, closures, lamps); this builds everything between that street wall and the
// horizon so the town is continuous: a downtown LA street grid lined up on the route's own square corners (the route's straights
// are grid streets; the other lines are filled in at LA block spacing), every block paved to the curb with its sidewalks and
// filled to its edges with buildings (the user's library models near the route, procedural ones with lit window grids and
// roof plant beyond), surface parking lots with striping and cars, pocket parks with grass and trees, palm medians on the
// boulevards, cobra-head lamps and parked cars along the curbs, a freeway on piers across the far side, and a ring of distant
// towers that carries the skyline down to the ground in front of the backdrop.
//
// The ground: the terrain is pushed below the city (maps.js city: dropL / dropR / gap), so these pads, streets and lots are the
// ground everywhere in town: flat concrete, asphalt, grass and gravel, never the old undulating terrain layer. Heights follow
// one smooth field U(x, z) that equals the route's height wherever the route runs at street level (12 m in the grid, 14.7 m on
// the palm boulevard) and blends between them; every pad and street piece is tilted to that field so curbs stay 15 cm.
//
// Cost: everything here is a handful of instanced draws (streets, pads, overlays, paint, facades, roof plant, dots, trees and
// cars through dress_kit.instProp near / far bands); the procedural buildings are 12-triangle boxes with the facade drawn in
// the shader, so the far blocks are nearly free.
import { ENV3_OFF } from './env3.js';   // [env3]
import * as THREE from 'three';
import { hash, instProp } from './dress_kit.js';
import { dressBridgeJump } from './city_jump.js';   // [cjump]
import { facadeArrays, facadeMaterial2, facadeTick } from './city_facade.js';   // [cityv2]
import { rooftopBillboards } from './city_billboards.js';   // [cityv2]

const SW = 4.6, CURB = 0.15;
// bits of the planning raster (2 m cells in grid coordinates)
const NOPAD = 1, NOBLD = 2, NOSTREET = 4, BLD = 8, LAND = 16, DECK = 32, COV = 64, ROWB = 128;
const C = 2;

// ------------------------------------------------------------------------------------------------ grid and ground field
/** The street grid and the ground-height field. Called first by dressCity (the side streets off the route sit on grid lines). */
export function cityGrid(level) {
  const tr = level.track, road = level.road, ds = tr.ds, tags = tr.tags || [];
  const span = (name) => tags.filter((g) => g.tag === name);
  const ramp = span('ramp'), via = span('viaduct'), tun = span('tunnel');
  const r0 = Math.min(...ramp.map((g) => g.s0)), r1 = Math.max(...ramp.map((g) => g.s1)), v1 = Math.max(...via.map((g) => g.s1));
  const t0 = Math.min(...tun.map((g) => g.s0)), t1 = Math.max(...tun.map((g) => g.s1));
  const kind = (s) => (s >= r0 - 2 && s <= r1 + 2 ? 'ramp' : s > r1 + 2 && s < t0 - 1 ? 'bridge' : s >= t0 - 1 && s <= t1 + 1 ? 'tunnel' : 'grade');
  const bh = tr.heading(road.sStart + 60), a = [-Math.cos(bh), Math.sin(bh)], b = [Math.sin(bh), Math.cos(bh)];
  const toU = (x, z) => x * a[0] + z * a[1], toV = (x, z) => x * b[0] + z * b[1];
  const toX = (u, v) => u * a[0] + v * b[0], toZ = (u, v) => u * a[1] + v * b[1];
  const i0 = road.iMin, i1 = road.iMax;
  // grid lines from the route's own straights at street level
  const us = [], vs = [];
  let uMin = 1e9, uMax = -1e9, vMin = 1e9, vMax = -1e9;
  for (let i = i0; i <= i1; i++) {
    const s = i * ds, x = tr.px[i], z = tr.pz[i], u = toU(x, z), v = toV(x, z);
    uMin = Math.min(uMin, u); uMax = Math.max(uMax, u); vMin = Math.min(vMin, v); vMax = Math.max(vMax, v);
    if (kind(s) !== 'grade') continue;
    const dh = tr.head[i] - bh;
    if (Math.abs(Math.sin(dh)) < 0.03 && Math.abs(tr.curvature(s)) < 1 / 400) us.push(u);   // the route runs along b: a line of constant u
    else if (Math.abs(Math.cos(dh)) < 0.03 && Math.abs(tr.curvature(s)) < 1 / 400) vs.push(v);
  }
  const cluster = (list) => { list.sort((p, q) => p - q); const out = []; let g = []; for (const x of list) { if (g.length && x - g[g.length - 1] > 4) { if (g.length >= 15) out.push(g[g.length >> 1]); g = []; } g.push(x); } if (g.length >= 15) out.push(g[g.length >> 1]); return out; };
  const PADU = 760, PADV = 760, lo = [uMin - PADU, vMin - PADV], hi = [uMax + PADU, vMax + PADV];
  const fill = (base, lo, hi, sp0, sp1, seed) => {
    const out = base.slice().sort((p, q) => p - q), route = new Set(out);
    if (!out.length) out.push((lo + hi) / 2);
    for (let k = 0, x = out[0]; ; k++) { x -= sp0 + hash(seed + k * 1.7) * (sp1 - sp0); if (x < lo) break; out.unshift(x); }
    for (let k = 0, x = out[out.length - 1]; ; k++) { x += sp0 + hash(seed + 50 + k * 2.3) * (sp1 - sp0); if (x > hi) break; out.push(x); }
    const res = [out[0]];
    for (let k = 1; k < out.length; k++) { const g = out[k] - out[k - 1], m = Math.round(g / ((sp0 + sp1) / 2)); for (let j = 1; j < m; j++) res.push(out[k - 1] + g * j / m); res.push(out[k]); }
    return res.map((x) => ({ c: x, route: route.has(x) }));
  };
  const UL = fill(cluster(us), lo[0], hi[0], 96, 128, 3.1), VL = fill(cluster(vs), lo[1], hi[1], 104, 140, 7.7);
  // street widths: route lines match the route; every fourth non-route line a palm boulevard with a median; some narrow
  for (const [L, sd] of [[UL, 1.3], [VL, 4.9]]) L.forEach((l, k) => { const r = hash(k * 3.31 + sd); l.hw = l.route ? 6.5 : r < 0.18 ? 9.5 : r < 0.45 ? 5.5 : 7; l.median = !l.route && r < 0.18; l.name = k; });
  // ground field U: equals the route where the route is at street level, blends between the two street-level legs
  const legs = [[], []]; const legY = [[], []];
  for (let i = i0; i <= i1; i += 4) { const s = i * ds; if (kind(s) !== 'grade') continue; const k = s < r0 ? 0 : 1; legs[k].push(tr.px[i], tr.pz[i]); legY[k].push(tr.py[i] + road.lift[i]); }
  const UC = 16, nu = Math.ceil((hi[0] - lo[0]) / UC) + 1, nv = Math.ceil((hi[1] - lo[1]) / UC) + 1, Uf = new Float32Array(nu * nv), Df = new Float32Array(nu * nv);
  const allP = []; for (let i = i0; i <= i1; i += 4) allP.push(tr.px[i], tr.pz[i]);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u = lo[0] + i * UC, v = lo[1] + j * UC, x = toX(u, v), z = toZ(u, v); let num = 0, den = 0;
    for (let k = 0; k < 2; k++) { const P = legs[k]; if (!P.length) continue; let best = 1e18, by = 0; for (let q = 0; q < P.length; q += 2) { const d = (P[q] - x) ** 2 + (P[q + 1] - z) ** 2; if (d < best) { best = d; by = legY[k][q >> 1]; } } const w = 1 / (best ** 1.5 + 1e-3); num += w * by; den += w; }
    Uf[j * nu + i] = den ? num / den : 12;
    let dm = 1e18; for (let q = 0; q < allP.length; q += 2) { const d = (allP[q] - x) ** 2 + (allP[q + 1] - z) ** 2; if (d < dm) dm = d; } Df[j * nu + i] = Math.sqrt(dm);
  }
  const Uuv = (u, v) => { const fu = Math.min(nu - 1.001, Math.max(0, (u - lo[0]) / UC)), fv = Math.min(nv - 1.001, Math.max(0, (v - lo[1]) / UC)), iu = fu | 0, iv = fv | 0, du = fu - iu, dv = fv - iv, k = iv * nu + iu;
    return (Uf[k] * (1 - du) + Uf[k + 1] * du) * (1 - dv) + (Uf[k + nu] * (1 - du) + Uf[k + nu + 1] * du) * dv; };
  const ground = (x, z) => Uuv(toU(x, z), toV(x, z));
  const dist = (x, z) => { const u = toU(x, z), v = toV(x, z), fu = Math.min(nu - 1.001, Math.max(0, (u - lo[0]) / UC)), fv = Math.min(nv - 1.001, Math.max(0, (v - lo[1]) / UC)), iu = fu | 0, iv = fv | 0, du = fu - iu, dv = fv - iv, k = iv * nu + iu;
    return (Df[k] * (1 - du) + Df[k + 1] * du) * (1 - dv) + (Df[k + nu] * (1 - du) + Df[k + nu + 1] * du) * dv; };   // metres to the route (any part)
  return { a, b, bh, toU, toV, toX, toZ, UL, VL, lo, hi, Uuv, ground, dist, kind, spans: { r0, r1, v1, t0, t1 } };
}

// ------------------------------------------------------------------------------------------------ planning raster
function raster(G) {
  const nu = Math.ceil((G.hi[0] - G.lo[0]) / C), nv = Math.ceil((G.hi[1] - G.lo[1]) / C), a = new Uint8Array(nu * nv);
  const R = { nu, nv, a, b: new Uint8Array(nu * nv), u0: G.lo[0], v0: G.lo[1] };
  R.idx = (u, v) => { const i = Math.floor((u - R.u0) / C), j = Math.floor((v - R.v0) / C); return i < 0 || j < 0 || i >= nu || j >= nv ? -1 : j * nu + i; };
  R.get = (u, v) => { const k = R.idx(u, v); return k < 0 ? 255 : a[k]; };
  // cells whose centres lie inside the rectangle
  const ci0 = (x, o) => Math.ceil((x - o) / C - 0.5), ci1 = (x, o) => Math.floor((x - o) / C - 0.5);
  R.rectUV = (u0, u1, v0, v1, bits) => { const i0 = Math.max(0, ci0(u0, R.u0)), i1 = Math.min(nu - 1, ci1(u1, R.u0)), j0 = Math.max(0, ci0(v0, R.v0)), j1 = Math.min(nv - 1, ci1(v1, R.v0)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) a[j * nu + i] |= bits; };
  R.anyUV = (u0, u1, v0, v1, bits) => { const i0 = Math.max(0, ci0(u0, R.u0)), i1 = Math.min(nu - 1, ci1(u1, R.u0)), j0 = Math.max(0, ci0(v0, R.v0)), j1 = Math.min(nv - 1, ci1(v1, R.v0)); if (i0 > i1 || j0 > j1) return true; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (a[j * nu + i] & bits) return true; return false; };
  R.disk = (x, z, r, bits, arr = a) => { const u = G.toU(x, z), v = G.toV(x, z), i0 = Math.max(0, Math.floor((u - r - R.u0) / C)), i1 = Math.min(nu - 1, Math.floor((u + r - R.u0) / C)), j0 = Math.max(0, Math.floor((v - r - R.v0) / C)), j1 = Math.min(nv - 1, Math.floor((v + r - R.v0) / C)), r2 = r * r;
    for (let j = j0; j <= j1; j++) { const cv = R.v0 + (j + 0.5) * C - v; for (let i = i0; i <= i1; i++) { const cu = R.u0 + (i + 0.5) * C - u; if (cu * cu + cv * cv <= r2) arr[j * nu + i] |= bits; } } };
  // a rotated world rectangle (centre, size along its own x / z, yaw) with a margin
  R.rect = (cx, cz, w, d, yaw, bits, m = 0) => {
    const ux = Math.cos(yaw), uz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw), hw = w / 2 + m, hd = d / 2 + m;
    const cs = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([p, q]) => [cx + ux * p + fx * q, cz + uz * p + fz * q]);
    const U = cs.map(([x, z]) => G.toU(x, z)), V = cs.map(([x, z]) => G.toV(x, z));
    const i0 = Math.max(0, Math.floor((Math.min(...U) - R.u0) / C)), i1 = Math.min(nu - 1, Math.floor((Math.max(...U) - R.u0) / C)), j0 = Math.max(0, Math.floor((Math.min(...V) - R.v0) / C)), j1 = Math.min(nv - 1, Math.floor((Math.max(...V) - R.v0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const u = R.u0 + (i + 0.5) * C, v = R.v0 + (j + 0.5) * C, x = G.toX(u, v) - cx, z = G.toZ(u, v) - cz, p = x * ux + z * uz, q = x * fx + z * fz;
      if (Math.abs(p) <= hw + 1 && Math.abs(q) <= hd + 1) a[j * nu + i] |= bits;
    }
  };
  // greedy rectangles of cells (i0..i1, j0..j1) where ok(k) holds; cb(i, iw, j, jh) per rectangle (at most `cap` cells a side)
  R.merge = (i0, i1, j0, j1, ok, cb, cap = 20) => {
    const W = i1 - i0 + 1, Hh = j1 - j0 + 1; if (W <= 0 || Hh <= 0) return; const used = new Uint8Array(W * Hh), f = (i, j) => ok(j * nu + i) && !used[(j - j0) * W + (i - i0)];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (!f(i, j)) continue; let iw = i; while (iw + 1 <= i1 && iw - i < cap && f(iw + 1, j)) iw++;
      let jh = j; outer: while (jh + 1 <= j1 && jh - j < cap) { for (let q = i; q <= iw; q++) if (!f(q, jh + 1)) break outer; jh++; }
      for (let b2 = j; b2 <= jh; b2++) for (let a2 = i; a2 <= iw; a2++) used[(b2 - j0) * W + (a2 - i0)] = 1;
      cb(i, iw, j, jh);
    }
  };
  return R;
}

// ------------------------------------------------------------------------------------------------ procedural facades
// One instanced unit box per building mass. Per instance: aB = (style, seed, floor height, bay width), aC = wall colour,
// aG = (lit share, ground-floor shops 0/1, warm/cool mix, base height above the street). The shader draws the facade in
// metres on each face: windows, mullions, spandrels, piers, sills, a parapet, the street floor's shopfronts or shutters, grime
// and streaks; at night a share of the rooms burns (whole floors in some office towers, blinds half down in others).
// styles: 0 glass curtain wall, 1 punched concrete grid, 2 brick / terracotta 1920s, 3 ribbon windows, 4 stucco low-rise,
//         5 art-deco stone with vertical piers, 6 parking structure (open decks, no glass)
function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, envMapIntensity: 0.55 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aB; attribute vec3 aC; attribute vec4 aG; varying vec3 vL; varying vec3 vNl; varying vec3 vSz; varying vec4 vB; varying vec3 vCol; varying vec4 vG;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = position * vSz; vNl = normal; vB = aB; vCol = aC; vG = aG;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL; varying vec3 vNl; varying vec3 vSz; varying vec4 vB; varying vec3 vCol; varying vec4 vG;
      float fh1(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh1(i), fh1(i + vec2(1, 0)), f.x), mix(fh1(i + vec2(0, 1)), fh1(i + vec2(1, 1)), f.x), f.y); }
      float box1(float x, float a, float b, float s){ return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float fGlass = 0.0, fLit = 0.0; vec3 litCol = vec3(0.0); float fRough = 0.85;
        {
          float style = vB.x, seed = vB.y, FH = vB.z, BW = vB.w;
          bool roof = abs(vNl.y) > 0.5;
          vec3 wall = vCol;
          if (roof) {
            float n = vn(vL.xz * 0.6 + seed) * 0.5 + vn(vL.xz * 3.1) * 0.25;
            wall = mix(vec3(0.16, 0.16, 0.17), vec3(0.24, 0.23, 0.22), n);
            float edge = min(min(vSz.x * 0.5 - abs(vL.x), vSz.z * 0.5 - abs(vL.z)), 9.0);
            wall *= mix(0.75, 1.0, smoothstep(0.0, 0.8, edge));
            diffuseColor.rgb = wall;
          } else {
            bool sx = abs(vNl.x) > 0.5;
            float W = sx ? vSz.z : vSz.x, fu = (sx ? vL.z : vL.x) * (sx ? sign(vNl.x) : -sign(vNl.z)) + W * 0.5;
            float y = vL.y + vSz.y * 0.5 + vG.w, H = vSz.y + vG.w;
            float face = sx ? (vNl.x > 0.0 ? 1.0 : 2.0) : (vNl.z > 0.0 ? 3.0 : 4.0);
            // [gapC] the window grid is fitted to this face: whole bays between corner piers (no window cut by a corner) and
            // whole floors under the parapet (no window cut by the roof line); the street floor keeps its own height
            float PIER = min(0.75, W * 0.08), Wi = W - 2.0 * PIER, fu2 = fu - PIER;
            float nb = max(1.0, floor(Wi / BW + 0.5)), bw = Wi / nb;
            float gH = vG.y > 0.5 ? max(4.2, FH * 1.25) : 0.0;
            float yy = y - gH, nf = floor(yy / FH);
            vec2 cell = vec2(floor(fu2 / bw), nf), f = vec2(fract(fu2 / bw), fract(yy / FH));
            float top = H - (style > 4.5 && style < 5.5 ? 2.4 : 1.1);
            float nFull = floor((top - gH) / FH + 0.02);
            float edgeU = min(fu, W - fu);
            // grime: darker toward the street, streaks under the sills, a little noise
            float n1 = vn(vec2(fu * 0.35, y * 0.08) + seed * 7.0), streak = vn(vec2(fu * 1.7 + seed, y * 0.05)) * smoothstep(0.0, 1.0, f.y);
            wall *= 0.86 + 0.22 * n1 - 0.08 * streak;
            float win = 0.0;
            if (style < 0.5) {            // curtain wall: glass bays, thin mullions, spandrel glass between floors
              win = box1(f.x, 0.035, 0.965, 0.01) * box1(f.y, 0.24, 0.97, 0.01);
              wall = mix(wall, vec3(0.08, 0.1, 0.12), box1(f.x, 0.03, 0.97, 0.01));
            } else if (style < 1.5) {     // punched concrete grid
              win = box1(f.x, 0.18, 0.82, 0.01) * box1(f.y, 0.26, 0.86, 0.01);
            } else if (style < 2.5) {     // brick / terracotta, paired sash windows with sills and lintels
              float pair = fract(fu2 / bw * 2.0);
              win = box1(f.x, 0.16, 0.84, 0.01) * box1(f.y, 0.22, 0.8, 0.01) * (1.0 - box1(pair, 0.47, 0.53, 0.005) * 0.85);
              float sill = box1(f.y, 0.17, 0.22, 0.004) * box1(f.x, 0.12, 0.88, 0.01);
              wall = mix(wall, wall * 1.35 + 0.05, sill);
              float brick = step(0.88, fract(y / 0.075)) + step(0.94, fract((fu + step(0.5, fract(y / 0.15)) * 0.11) / 0.22));
              wall *= 1.0 - 0.12 * clamp(brick, 0.0, 1.0);
            } else if (style < 3.5) {     // ribbon windows: continuous bands with thin mullions
              win = box1(f.y, 0.36, 0.9, 0.01) * (1.0 - box1(fract(fu / 1.5), 0.0, 0.05, 0.005));
            } else if (style < 4.5) {     // stucco low-rise: small windows
              win = box1(f.x, 0.28, 0.72, 0.01) * box1(f.y, 0.3, 0.78, 0.01);
            } else if (style < 5.5) {     // art deco: stone piers run up between recessed window columns, dark spandrels
              win = box1(f.x, 0.22, 0.78, 0.01) * box1(f.y, 0.2, 0.84, 0.01);
              wall = mix(wall, wall * 0.55, box1(f.x, 0.2, 0.8, 0.01) * (1.0 - win));
            } else {                      // parking structure: open slots between the deck edges
              win = box1(f.y, 0.38, 0.92, 0.01) * box1(f.x, 0.05, 0.95, 0.01);
            }
            win *= step(gH + 0.01, y) * (1.0 - step(nFull, nf)) * step(0.0, fu2) * step(fu2, Wi);
            wall *= 1.0 - 0.14 * box1(f.y, -0.01, 0.07, 0.005) * step(gH, y) * (1.0 - step(top, y));   // floor slab line
            wall *= 1.0 - 0.18 * smoothstep(0.9, 0.2, edgeU);   // corner shadow (the pier turns the corner)
            // street floor: shopfront glazing with a sign band, or a roll-down shutter, or a lobby
            float shop = 0.0;
            if (gH > 0.0 && y < gH) {
              float sw = fract(fu / 3.2), bay = floor(fu / 3.2), kind = fh1(vec2(bay * 0.37 + seed, face));
              float gl = box1(y, 0.35, gH - 1.1, 0.01) * box1(sw, 0.04, 0.96, 0.005) * smoothstep(0.6, 1.4, edgeU);
              if (kind < 0.22) { wall = mix(wall, vec3(0.22, 0.22, 0.23) * (0.8 + 0.25 * step(0.5, fract(y / 0.09))), box1(y, 0.05, gH - 1.0, 0.01) * box1(sw, 0.02, 0.98, 0.005)); gl = 0.0; }   // shutter
              shop = gl * 0.75;
              wall = mix(wall, vec3(0.06, 0.06, 0.07), box1(y, gH - 1.05, gH - 0.35, 0.01) * 0.85);     // sign band
              win = max(win, gl);
            }
            win = clamp(win, 0.0, 1.0);
            // night rooms: share burning, warm / cool, whole floors in some towers, blinds, the lamp's falloff into the room
            float h = fh1(cell + vec2(seed * 13.1 + face * 7.0, seed));
            float floorOn = step(0.9, fh1(vec2(nf + seed * 3.0, face * 0.3)));
            float on = max(step(1.0 - vG.x, h), floorOn * step(0.25, h)) * step(0.5, style < 5.5 ? 1.0 : 0.0);
            float tint = fh1(cell + 5.3 + seed);
            vec3 lc = tint < vG.z ? mix(vec3(0.62, 0.74, 0.92), vec3(0.82, 0.88, 0.9), fh1(cell + 8.1)) : mix(vec3(1.0, 0.6, 0.28), vec3(1.0, 0.8, 0.55), fh1(cell + 6.6));
            lc *= mix(0.55, 1.0, fh1(cell + 4.4));
            float blind = step(0.6, fh1(cell + 9.1)) * smoothstep(0.55, 0.5, f.y) * 0.6 + step(0.85, fh1(cell + 2.2)) * (0.5 + 0.5 * step(0.5, fract(f.y * 18.0))) * 0.5;
            float lamp = 0.45 + 0.6 * smoothstep(0.3, 0.95, f.y) - 0.3 * smoothstep(0.45, 0.25, f.y) * fh1(cell + 7.7);   // ceiling light; desks and sills darker below
            float inten = (0.35 + 0.9 * fh1(cell + 3.1)) * lamp * (1.0 - blind);
            float shopOn = shop * step(0.3, fh1(vec2(floor(fu / 3.2) + seed, face + 4.0)));
            litCol = lc * on * inten * (1.0 - shop) + vec3(1.0, 0.78, 0.52) * shopOn * 1.25;
            fLit = win;
            // the glass: dark, slightly blue, reflective; unlit rooms show a dim interior
            vec3 glass = mix(vec3(0.035, 0.045, 0.06), vec3(0.06, 0.07, 0.085), fh1(cell + 1.7));
            if (style > 5.5) glass = vec3(0.025, 0.025, 0.028);
            diffuseColor.rgb = mix(wall, glass, win);
            fGlass = win * (style > 5.5 ? 0.0 : 1.0);
            fRough = mix(0.86, 0.12, fGlass);
            // parapet coping
            diffuseColor.rgb *= 1.0 - 0.25 * box1(y, H - 0.25, H + 1.0, 0.02);
          }
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = fRough;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += litCol * fLit * 0.95;
        totalEmissiveRadiance += fGlass * (1.0 - step(0.001, dot(litCol, vec3(1.0)))) * vec3(0.05, 0.038, 0.045) * (0.6 + 0.8 * fract(vL.y * 0.013 + vB.y));   // dark glass mirroring the orange sky glow
        if (abs(vNl.y) < 0.5) {   // street lamps washing the lower floors (warm, fading up the wall), light pollution on the rest
          float yb = vL.y + vSz.y * 0.5 + vG.w;
          // [cjump] the sky glow is not the same on every face (it was one flat term: in the shade every wall of a block came out
          // the same, a flat cut-out): faces turned toward the bright side of the dome get more, the street's warm bounce lifts
          // the lower floors, so the corners and the setbacks read
          vec3 nW = inverseTransformDirection(normal, viewMatrix);
          float ori = 0.5 + 0.5 * dot(normalize(nW.xz + vec2(1e-4)), vec2(0.55, -0.835));
          vec3 glow = mix(vec3(0.2, 0.19, 0.25), vec3(0.27, 0.22, 0.2), exp(-yb * 0.03)) * (0.5 + 0.75 * ori);
          totalEmissiveRadiance += diffuseColor.rgb * (1.0 - fLit) * (vec3(1.0, 0.72, 0.45) * 0.7 * exp(-yb * 0.12) * step(vG.w, 0.5) + glow);
        }`);
  };
  m.customProgramCacheKey = () => 'city2-facade';
  return m;
}

// ------------------------------------------------------------------------------------------------ the district
/** ctx: { G, put, glows, pools, lampHead, foot, towers, asph, walks, X, SIDE, LAMP, spotsOut } from dressCity. */
export async function dressDistrict(level, A, ctx) {
  const { G, put } = ctx, tr = level.track, road = level.road, ds = tr.ds, R = raster(G);
  const UL = G.UL, VL = G.VL, sp = G.spans;
  const stats = { blocks: 0, streets: 0, lib: 0, proc: 0, lots: 0, parks: 0, cars: 0, lamps: 0, trees: 0, pads: 0 };
  const E = (s) => tr.val('rw', s) + (level.def.road.railOffset ?? 1);
  const routeD = G.dist;

  // ---- reserve the route, its structures and everything dress_city already placed
  for (let i = road.iMin; i <= road.iMax; i++) {
    const s = i * ds, x = tr.px[i], z = tr.pz[i], rw = road.rw[i], k = G.kind(s), e = E(s);
    if (k === 'grade') { R.disk(x, z, rw + SW - 0.6, NOPAD); R.disk(x, z, rw + SW + 0.3, NOSTREET); R.disk(x, z, rw + SW + 0.9, NOBLD); }
    else if (k === 'ramp') R.disk(x, z, e + 4.7, NOPAD | NOBLD | NOSTREET);
    else if (k === 'bridge') { R.disk(x, z, e + 3.5, NOBLD); }
    else { R.disk(x, z, e + 3.2, NOPAD | NOBLD | NOSTREET); R.disk(x, z, 74, DECK); R.disk(x, z, e + 2.6, 1, R.b); }
    if (k !== 'tunnel') R.disk(x, z, k === 'grade' ? rw + SW + 1.5 : e + (k === 'ramp' ? 7.5 : 6), 2, R.b);   // the deck over the tunnel keeps clear of every other part of the route
  }
  // the bridge's landing at the deck and the ramp's foot: no streets right under the ends
  for (const s of [sp.r1, sp.t0]) { const i = Math.round(s / ds); R.disk(tr.px[i], tr.pz[i], 26, NOSTREET | NOBLD); }
  for (const a of ctx.asph) R.rect(a[0], a[2], a[3], a[4], a[5], NOPAD | NOBLD);
  for (const w of ctx.walks) R.rect(w[0], w[2], w[3], w[4], w[5], NOBLD);
  for (const f of ctx.foot) R.rect(f.x, f.z, f.w, f.d, f.yaw, NOBLD | NOSTREET, 1.0);
  // the loop of the on-ramp: landscaped (grass, trees), no streets or buildings inside it
  const loop = ctx.loop; if (loop) R.disk(loop.x, loop.z, loop.r, LAND | NOBLD | NOSTREET);
  // the deck over the tunnel takes its own cells (built below); never streets or blocks there
  for (let k = 0; k < R.a.length; k++) if (R.a[k] & DECK) R.a[k] |= NOSTREET | NOBLD | NOPAD;

  // ---- buffers
  const streetsI = [], padsI = [], lotsI = [], grassI = [], gravelI = [], paint = [], curbs = [];
  const fac = [];   // [x, y, z, w, h, d, yaw, style, seed, floorH, bayW, colorHex, lit, shops, cool, baseOff]
  const roofBox = [], tanks = [], heli = [], dots = [];
  const steel = [], blades = [], boards = [], dishes = [];   // dishes: [x, y, z, yaw, radius]   // [cityv2] fire-escape steel ([x, y, z, sx, sy, sz, yaw, roll]), blade signs
  const trees = { city_lime: [], city_oak: [], palm_mex_tall: [] };   // (two broadleaf kinds and one palm: each kind is its own set of draws)
  const tree = (n) => trees[/^palm/.test(n) ? 'palm_mex_tall' : /oak/.test(n) ? 'city_oak' : 'city_lime'];
  const cars = { car_sedan: [], car_suv: [] }, CARS = Object.keys(cars), PAINT = [0x101214, 0xd8d8d6, 0x6a6e72, 0x2a3e64, 0x5a1414, 0x1e2a22, 0xb8b6b0, 0x3a3a3e, 0x8a8478];
  const lampsNear = [], barricades = [];
  const uv2w = (u, v) => [G.toX(u, v), G.toZ(u, v)];
  const yawA = Math.atan2(G.a[0], G.a[1]), yawB = Math.atan2(G.b[0], G.b[1]);   // a model's +Z along the grid axes
  const GY = Math.atan2(-G.a[1], G.a[0]);   // a box's local x along a (u), local z along b (v)
  const gradAt = (u, v) => [(G.Uuv(u + 4, v) - G.Uuv(u - 4, v)) / 8, (G.Uuv(u, v + 4) - G.Uuv(u, v - 4)) / 8];
  // a flat piece of ground (pad, street, lot) as an axis-aligned rectangle in grid space, tilted to the ground field
  const piece = (list, u0, u1, v0, v1, dy, thick = 0) => {
    for (let pu = u0; pu < u1 - 0.01; pu += 40) for (let pv = v0; pv < v1 - 0.01; pv += 40) {
      const a0 = pu, a1 = Math.min(u1, pu + 40), b0 = pv, b1 = Math.min(v1, pv + 40), cu = (a0 + a1) / 2, cv = (b0 + b1) / 2, [x, z] = uv2w(cu, cv);
      list.push([x, G.Uuv(cu, cv) + dy, z, a1 - a0, thick, b1 - b0, gradAt(cu, cv)]);
    }
  };

  // ---- streets: each line between its crossings, clipped where the route, the ramp or the deck is
  const runs = [];   // { fam: 'U' | 'V', c, hw, median, t0, t1 }  (t along the line)
  const famLines = [['U', UL, VL], ['V', VL, UL]];
  for (const [fam, L, X] of famLines) for (const l of L) {
    if (l.route) continue;   // the route itself is the street on this line where it runs; dress_city draws it
    const at = (t) => (fam === 'U' ? R.get(l.c, t) : R.get(t, l.c));
    let start = null; const t0 = X[0].c, t1 = X[X.length - 1].c;
    for (let t = t0; t <= t1 + 2; t += 2) {
      const blocked = t > t1 || (at(t) & NOSTREET) || (at(t) & DECK) || (at(t) & LAND);
      if (!blocked && start === null) start = t;
      if (blocked && start !== null) { if (t - start >= 18) runs.push({ fam, c: l.c, hw: l.hw, median: l.median, t0: start, t1: t - 2, line: l }); start = null; }
    }
  }
  // route lines continue as streets beyond the route's own street (past the closures)
  for (const [fam, L, X] of famLines) for (const l of L) {
    if (!l.route) continue;
    const at = (t) => (fam === 'U' ? R.get(l.c, t) : R.get(t, l.c));
    let start = null; const t0 = X[0].c, t1 = X[X.length - 1].c;
    for (let t = t0; t <= t1 + 2; t += 2) {
      const blocked = t > t1 || (at(t) & (NOSTREET | DECK | LAND | NOPAD));
      if (!blocked && start === null) start = t;
      if (blocked && start !== null) { if (t - start >= 30) runs.push({ fam, c: l.c, hw: 6.5, median: false, t0: start, t1: t - 2, line: l }); start = null; }
    }
  }
  const cw = (r) => (r.fam === 'U' ? [r.c - r.hw, r.c + r.hw, r.t0, r.t1] : [r.t0, r.t1, r.c - r.hw, r.c + r.hw]);
  for (const r of runs) {
    const [u0, u1, v0, v1] = cw(r); R.rectUV(u0, u1, v0, v1, NOPAD | NOBLD | COV | ROWB);
    const o = r.hw + SW; if (r.fam === 'U') R.rectUV(r.c - o, r.c + o, r.t0, r.t1, NOBLD); else R.rectUV(r.t0, r.t1, r.c - o, r.c + o, NOBLD);
    piece(streetsI, u0, u1, v0, v1, 0.02);
    stats.streets++;
  }
  // line markings: double yellow centre (or the median), white lane dashes, crosswalks and stop bars at every crossing
  const isX = (fam, c, t) => { const X = fam === 'U' ? VL : UL; for (const x of X) if (Math.abs(x.c - t) < 0.5) return x; return null; };
  const lineAt = (fam, c, t) => (fam === 'U' ? uv2w(c, t) : uv2w(t, c));
  const along = (fam) => (fam === 'U' ? yawB : yawA);
  const crossW = (fam, t) => { const X = fam === 'U' ? VL : UL; let best = null; for (const x of X) if (!best || Math.abs(x.c - t) < Math.abs(best.c - t)) best = x; return best; };
  for (const r of runs) {
    const yaw = along(r.fam), L = r.t1 - r.t0;
    // the crossings inside this run: the paint stops short of them
    const Xs = (r.fam === 'U' ? VL : UL).filter((x) => x.c > r.t0 - 1 && x.c < r.t1 + 1);
    const gaps = Xs.map((x) => [x.c - x.hw - SW - 0.5, x.c + x.hw + SW + 0.5]);
    const free = (t) => !gaps.some(([g0, g1]) => t > g0 && t < g1);
    for (let t = r.t0 + 1; t < r.t1 - 1; t += 4) {
      if (!free(t) || !free(t + 4)) continue;
      const [x, z] = lineAt(r.fam, r.c, t + 2), y = G.Uuv(...(r.fam === 'U' ? [r.c, t + 2] : [t + 2, r.c])) + 0.045;
      if (G.dist(x, z) > 360) continue;   // paint is invisible further out
      if (r.median) { /* the median strip carries the planting */ }
      else for (const o of [-0.14, 0.14]) { const [ox, oz] = r.fam === 'U' ? [G.a[0] * o, G.a[1] * o] : [G.b[0] * o, G.b[1] * o]; paint.push([x + ox, y, z + oz, 0.1, 4.02, yaw, 0xc8a038]); }
      if (r.hw >= 6.5 && Math.floor(t / 4) % 3 === 0) for (const o of [-r.hw / 2, r.hw / 2]) { const [ox, oz] = r.fam === 'U' ? [G.a[0] * o, G.a[1] * o] : [G.b[0] * o, G.b[1] * o]; paint.push([x + ox, y, z + oz, 0.12, 3, yaw, 0xd0d0cc]); }
    }
    for (const x of Xs) for (const sd of [-1, 1]) {
      const tc = x.c + sd * (x.hw + 2.6); if (tc < r.t0 || tc > r.t1) continue;
      { const [qx, qz] = lineAt(r.fam, r.c, tc); if (G.dist(qx, qz) > 360) continue; }
      for (let k = -Math.floor(r.hw) + 1; k <= Math.floor(r.hw) - 1; k += 1) {   // continental crosswalk bars
        const [px, pz] = lineAt(r.fam, r.c + k, tc), y = G.Uuv(...(r.fam === 'U' ? [r.c + k, tc] : [tc, r.c + k])) + 0.045;
        paint.push([px, y, pz, 0.5, 3.0, yaw, 0xd0d0cc]);
      }
      const ts = x.c + sd * (x.hw + 4.6), half = sd > 0 ? 1 : -1;   // stop bar across the inbound half
      if (ts > r.t0 && ts < r.t1) { const [px, pz] = lineAt(r.fam, r.c - half * r.hw / 2, ts), y = G.Uuv(...(r.fam === 'U' ? [r.c, ts] : [ts, r.c])) + 0.045; paint.push([px, y, pz, r.hw - 0.4, 0.45, yaw + Math.PI / 2, 0xd0d0cc]); }
    }
    // a dead end where the street meets the route's street wall or the ramp without a closure of the route's own
    for (const [t, dir] of [[r.t0, -1], [r.t1, 1]]) {
      if (isX(r.fam, r.c, t)) continue;
      const [x, z] = lineAt(r.fam, r.c, t - dir * 1.2), near = ctx.asph.some((a) => (a[0] - x) ** 2 + (a[2] - z) ** 2 < (a[4] / 2 + 8) ** 2);
      if (!near && G.dist(x, z) < 70) barricades.push([x, G.ground(x, z), z, along(r.fam) + Math.PI / 2, r.hw]);
    }
  }

  // ---- blocks: pads to the curb, buildings along every street front, lots and parks inside
  const lib = ctx.lib;   // library buildings: { name, w, d, yaw, h }
  const core = ctx.core || [];   // [x, z, radius]: the downtown cores (towers)
  const coreAt = (x, z) => core.reduce((m, c) => Math.max(m, Math.exp(-((x - c[0]) ** 2 + (z - c[1]) ** 2) / (c[2] * c[2]))), 0);
  const WALL = [0x8a8a86, 0x9c968c, 0x7c7670, 0xa89c88, 0x6e6a66, 0xb4aa98, 0x8c7a68, 0x7a5a48, 0x9a6a52, 0xc8bca4, 0x5a5e64, 0xbcb4a8];
  // [cityv2] downtown LA's building types, each in its own materials (city_facade.js): glass curtain-wall towers, precast
  // concrete grids, 1910s-20s brick lofts with stone trim and cornices, ribbon-window modernism, stucco low-rises, Beaux-Arts /
  // art-deco stone blocks (Broadway, Spring St) with rusticated bases, cornices, set-backs and floodlit crowns, parking decks.
  // Tints are LA's: cream and buff terra-cotta, tan and red brick, grey precast, sun-faded stucco; glass in bronze, grey, green.
  const PAL = {
    0: [0x2a3a44, 0x3a3026, 0x24282c, 0x1c2632, 0x34403e, 0x2c2c30, 0x40464a],
    1: [0xa8a49c, 0xb8b2a6, 0x9a968e, 0xc0b8a8, 0x8e8a84, 0xb4a898],
    2: [0x8a4a38, 0x9c6a50, 0xb08a68, 0x7a4234, 0xc0a080, 0x6e4a3c, 0xa05a40, 0xb89878],
    3: [0xb8b2a6, 0xc8c0b0, 0x9a968e, 0xd0c8b8, 0x8a8a88],
    4: [0xb8a888, 0xa8947c, 0xc0b4a0, 0x988870, 0xa47a60, 0x88907e, 0xb09868, 0xc4beb0, 0x7c8488],
    5: [0xd8cbb0, 0xc8b898, 0xe0d8c8, 0xb0a490, 0xc4a888, 0xd4c4a4, 0xa89a88],
    6: [0xa8a49c, 0x9a968e, 0xb0aaa0],
  };
  const palFor = (style, k) => { const L = PAL[style] || PAL[1]; return L[Math.floor(hash(k * 3.17 + style) * L.length)]; };
  const FHof = (style, k) => [3.9, 3.6, 3.8, 3.6, 3.2, 4.1, 3.0][style] + (hash(k * 1.7) - 0.5) * 0.3;
  const BAYof = (style, k) => [1.5 + hash(k) * 0.7, 2.4 + hash(k) * 1.2, 2.5 + hash(k) * 0.9, 6, 3.0 + hash(k) * 1.4, 2.6 + hash(k) * 0.8, 8][style];
  // trim: [x, y, z, w, h, d, yaw, 7, seed, dentils 0/1, 0, colour] (a cornice, belt course or coping, one box in the same draw)
  const trim = (x, y, z, w, h, d, proj, seed, col, dent, yaw = GY) => fac.push([x, y, z, w + 2 * proj, h, d + 2 * proj, yaw, 7, seed, dent ? 1 : 0, 0, col, 0, 0, 0, 0]);
  const crown = (x, y, z, w, h, d, seed, col, glow, tone) => fac.push([x, y, z, w, h, d, GY, 8, seed, 3.6, 1.6 + hash(seed) * 1.4, col, glow, 0, tone, 0]);
  const procBuilding = (u0, u1, v0, v1, outN, dr, seed, lowOnly = false) => {
    // outN: the street side [du, dv] (front); all four faces are drawn anyway
    const w = u1 - u0, d = v1 - v0, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, [x, z] = uv2w(cu, cv), y = G.Uuv(cu, cv) + CURB - 0.05;
    const cr = coreAt(x, z), r = hash(seed * 1.37), r2 = hash(seed * 2.1), big = Math.min(w, d);
    let floors = lowOnly ? 1 + Math.floor(r * 3) : cr > 0.35 && big > 26 ? 12 + Math.floor(r * 30 * cr) : cr > 0.15 ? 5 + Math.floor(r * 12) : 2 + Math.floor(r * r * 9);
    if (dr < 60 && !lowOnly) floors = Math.min(floors, 14);
    let style = floors > 18 ? (r2 < 0.48 ? 0 : r2 < 0.7 ? 5 : r2 < 0.88 ? 1 : 3) : floors > 7 ? [5, 5, 2, 2, 1, 0, 3, 2][Math.floor(r2 * 8)] : [2, 2, 4, 4, 4, 1, 2, 3, 5][Math.floor(r2 * 9)];
    if (!lowOnly && floors >= 3 && floors <= 6 && hash(seed * 9.7) < 0.08) style = 6;   // a parking deck between the blocks
    const FH = FHof(style, seed), bay = BAYof(style, seed), col = palFor(style, seed);
    const lit = style === 0 || style === 1 || style === 3 ? 0.16 + hash(seed * 5) * 0.2 : style === 6 ? 1 : 0.3 + hash(seed * 5) * 0.25;
    const shops = style !== 6 && floors <= 10 && hash(seed * 7) < 0.8 ? 1 : 0, cool = style === 0 || style === 3 ? 0.55 : style === 4 ? 0.35 : 0.2;
    const gH = shops ? (style === 5 || style === 0 ? Math.max(6.2, FH * 1.55) : Math.max(4.4, FH * 1.3)) : 0, topM = style === 5 ? 2.6 : style === 2 ? 1.8 : 1.1, H = gH + floors * FH + topM;
    const yawF = GY, stone = palFor(5, seed * 1.3);
    if (H > 48 && big > 30) {   // podium and a set-back tower (and a crown on the tallest)
      const pStyle = style === 0 ? (hash(seed * 3.3) < 0.5 ? 5 : 1) : style, pFH = FHof(pStyle, seed), pH = gH + pFH * (2 + Math.floor(hash(seed * 9) * 3)) + 1.1;
      fac.push([x, y, z, w, pH, d, yawF, pStyle, seed, pFH, BAYof(pStyle, seed), pStyle === style ? col : palFor(pStyle, seed * 1.9), lit, shops, cool, 0]);
      if (pStyle === 5 || pStyle === 2) trim(x, y + pH - 0.55, z, w, 0.8, d, 0.45, seed, stone, true);
      const tw = Math.min(w - 8, Math.max(22, w * (0.5 + hash(seed * 4) * 0.3))), td = Math.min(d - 8, Math.max(20, d * (0.5 + hash(seed * 6) * 0.3)));
      const oU = (hash(seed * 8) - 0.5) * (w - tw) * 0.6, oV = (hash(seed * 11) - 0.5) * (d - td) * 0.6, [tx, tz] = uv2w(cu + oU, cv + oV);
      if (style === 5) {   // art deco: the shaft, one or two set-backs, a floodlit stepped crown and a mast
        const h1 = (H - pH) * (0.62 + hash(seed * 12) * 0.12), h2 = (H - pH) - h1, f2 = 0.78, f3 = 0.56;
        fac.push([tx, y + pH, tz, tw, h1, td, yawF, 5, seed + 0.5, FH, bay, col, lit, 0, cool, pH]);
        trim(tx, y + pH + h1 - 0.5, tz, tw, 0.7, td, 0.3, seed, col, false);
        fac.push([tx, y + pH + h1, tz, tw * f2, h2, td * f2, yawF, 5, seed + 0.7, FH, bay, col, lit, 0, cool, pH + h1]);
        const ch = 5 + hash(seed * 14) * 6, glow = 0.7 + hash(seed * 15) * 0.6, tone = hash(seed * 16);
        crown(tx, y + H, tz, tw * f3, ch, td * f3, seed, col, glow, tone);
        crown(tx, y + H + ch, tz, tw * f3 * 0.62, ch * 0.7, td * f3 * 0.62, seed + 1, col, glow * 0.9, tone);
        if (hash(seed * 17) < 0.6) { crown(tx, y + H + ch * 1.7, tz, 0.9, 10 + hash(seed) * 12, 0.9, seed + 2, 0x9a9a98, glow * 0.6, tone); dots.push([tx, y + H + ch * 1.7 + 22, tz, 0xff2010, 3.5, 1]); }
        else dots.push([tx, y + H + ch * 1.7 + 0.5, tz, 0xff2010, 3.5, 1]);
        return H;
      }
      fac.push([tx, y + pH, tz, tw, H - pH, td, yawF, style, seed + 0.5, FH, bay, col, lit, 0, cool, pH]);
      if (style === 0 && hash(seed * 19) < 0.55) {   // the glass towers: a screened mechanical top, its own glass, a lit crown band
        const sh = 5 + hash(seed * 20) * 5; fac.push([tx, y + H, tz, tw * 0.82, sh, td * 0.82, yawF, 0, seed + 0.9, sh / 1.5, bay, col, 0, 0, cool, H]);
        roofTop(tx, y + H + sh, tz, tw * 0.82, td * 0.82, seed, H + sh); return H + sh;
      }
      if (style === 1 || style === 3) trim(tx, y + H - 0.2, tz, tw, 0.45, td, 0.12, seed, palFor(1, seed * 2.3), false);
      roofTop(tx, y + H, tz, tw, td, seed, H);
      return H;
    }
    fac.push([x, y, z, w, H, d, yawF, style, seed, FH, bay, col, lit, shops, cool, 0]);
    // cornices and copings: heavy and dentilled on the Beaux-Arts blocks, a pressed-metal one on the brick lofts, a thin coping
    // on the stucco; a belt course over the street floor of the stone blocks
    if (style === 5) { trim(x, y + H - 0.7, z, w, 1.25, d, 0.75, seed, stone, true); if (gH) trim(x, y + gH - 0.1, z, w, 0.5, d, 0.2, seed + 1, stone, false); }
    else if (style === 2 && hash(seed * 21) < 0.8) trim(x, y + H - 0.55, z, w, 0.85, d, 0.5, seed, hash(seed * 22) < 0.5 ? stone : 0x5a5450, hash(seed * 23) < 0.6);
    else if (style === 4) trim(x, y + H - 0.15, z, w, 0.32, d, 0.08, seed, palFor(4, seed * 2.9), false);
    else if (style === 1 || style === 3 || style === 6) trim(x, y + H - 0.2, z, w, 0.4, d, 0.06, seed, palFor(1, seed * 2.3), false);
    roofTop(x, y + H, z, w, d, seed, H, style);
    if (!lowOnly && dr < 260 && (style === 2 || style === 5)) {   // [cityv2] a fire escape / a blade sign on the street front
      const fyaw = Math.atan2(G.a[0] * outN[0] + G.b[0] * outN[1], G.a[1] * outN[0] + G.b[1] * outN[1]), alongU = Math.abs(outN[1]) > 0.5, fw = alongU ? w : d, fd = alongU ? d : w;
      if (style === 2 && hash(seed * 31) < 0.6) fireEscape(x, y, z, fyaw, fw, fd, style, FH, bay, gH, Math.floor((H - topM - gH) / FH + 0.02), seed);
      if (dr < 170) relief(x, y, z, fyaw, fw, fd, style, FH, bay, gH, H, topM, Math.floor((H - topM - gH) / FH + 0.02), seed, col);
      if (H > 16 && hash(seed * 33) < 0.3) blade(x, y, z, fyaw, fw, fd, gH, H, seed);
    }
    if (!lowOnly && dr < 170 && (style === 1 || style === 3 || style === 4)) {   // [cityv2] relief on the other near fronts too (balconies, parapets, AC units)
      const fyaw = Math.atan2(G.a[0] * outN[0] + G.b[0] * outN[1], G.a[1] * outN[0] + G.b[1] * outN[1]), alongU = Math.abs(outN[1]) > 0.5;
      relief(x, y, z, fyaw, alongU ? w : d, alongU ? d : w, style, FH, bay, gH, H, topM, Math.floor((H - topM - gH) / FH + 0.02), seed, col);
    }
    if (!lowOnly && dr < 320 && dr > 20 && H < 22 && Math.min(w, d) >= 15 && style !== 0 && style !== 6 && hash(seed * 43) < 0.16) {   // [cityv2] a rooftop billboard facing the street
      const fyaw = Math.atan2(G.a[0] * outN[0] + G.b[0] * outN[1], G.a[1] * outN[0] + G.b[1] * outN[1]), fd = Math.abs(outN[1]) > 0.5 ? d : w, fw = Math.abs(outN[1]) > 0.5 ? w : d;
      boards.push({ x: x - Math.sin(fyaw) * (fd / 2 - 3.5), y: y + H, z: z - Math.cos(fyaw) * (fd / 2 - 3.5), yaw: fyaw, w: Math.min(14.6, fw - 1), gpt: hash(seed * 61) < 0.4 ? boards.length % 4 : undefined });
    }
    return H;
  };
  // [cityv2] the route's own street wall: dress_city hands over lots (center, frontage w, depth d, yaw with the front on +Z) where
  // it used to stand a library motel, gas station or diner (not downtown LA). Here they become the historic core's mid-rises:
  // Beaux-Arts and brick blocks of 3-12 floors, shops on every street floor, cornices, a fire escape on some brick fronts.
  const procFront = (x, y, z, w, d, yaw, seed, force = -1) => {
    const r = hash(seed * 1.37), style = force >= 0 ? force : [5, 5, 2, 2, 2, 4, 1, 5, 2, 3][Math.floor(hash(seed * 2.1) * 10)];
    const floors = style === 6 ? 4 + Math.floor(r * 2) : style === 4 ? 1 + Math.floor(r * 3) : 3 + Math.floor(r * r * 10), FH = FHof(style, seed), bay = BAYof(style, seed), col = palFor(style, seed);
    const gH = style === 6 ? 0 : style === 5 ? Math.max(6.2, FH * 1.55) : Math.max(4.4, FH * 1.3), topM = style === 5 ? 2.6 : style === 2 ? 1.8 : 1.1, H = gH + floors * FH + topM, stone = palFor(5, seed * 1.3);
    const lit = style === 1 || style === 3 ? 0.18 + hash(seed * 5) * 0.2 : 0.3 + hash(seed * 5) * 0.25;
    fac.push([x, y, z, w, H, d, yaw, style, seed, FH, bay, col, style === 6 ? 1 : lit, style === 6 ? 0 : 1, style === 4 ? 0.35 : 0.2, 0]);
    if (style === 5) { trim(x, y + H - 0.7, z, w, 1.25, d, 0.75, seed, stone, true, yaw); trim(x, y + gH - 0.1, z, w, 0.5, d, 0.2, seed + 1, stone, false, yaw); }
    else if (style === 2) trim(x, y + H - 0.55, z, w, 0.85, d, 0.5, seed, hash(seed * 22) < 0.5 ? stone : 0x5a5450, hash(seed * 23) < 0.6, yaw);
    else trim(x, y + H - 0.15, z, w, 0.32, d, 0.08, seed, palFor(1, seed * 2.9), false, yaw);
    roofTop(x, y + H, z, w, d, seed, H, style, yaw);
    stats.front = (stats.front || 0) + 1;
    const nFl = Math.floor((H - topM - gH) / FH + 0.02);
    if (style === 2 && hash(seed * 31) < 0.7) fireEscape(x, y, z, yaw, w, d, style, FH, bay, gH, nFl, seed);
    relief(x, y, z, yaw, w, d, style, FH, bay, gH, H, topM, nFl, seed, col);
    if ((style === 5 || style === 2) && H > 16 && hash(seed * 33) < 0.55) blade(x, y, z, yaw, w, d, gH, H, seed);
    if (H < 20 && w >= 15 && d >= 10 && style !== 6 && hash(seed * 43) < 0.45) boards.push({ x: x - Math.sin(yaw) * (d / 2 - 3.5), y: y + H, z: z - Math.cos(yaw) * (d / 2 - 3.5), yaw, w: Math.min(14.6, w - 1), gpt: hash(seed * 61) < 0.45 ? boards.length % 4 : undefined });   // [cityv2] a rooftop billboard over the street
    return { H, style, FH, gH, bay };
  };
  for (const f of ctx.procFronts || []) f.out = procFront(f.x, f.y, f.z, f.w, f.d, f.yaw, f.seed, f.style ?? -1);
  // [cityv2] a steel fire escape down a brick front (the box's +Z face after yaw): a landing at every floor over two bays,
  // railings, the stair flights zig-zagging between them, a counterweighted drop ladder over the sidewalk. Matches the
  // facade shader's grid (corner piers, whole bays) so the landings sit under the windows.
  function fireEscape(x, y, z, yaw, w, d, style, FH, BW, gH, nFl, seed) {
    if (nFl < 2) return;
    const PIER = Math.min(style === 5 ? 1.2 : 0.75, w * 0.08), Wi = w - 2 * PIER, nb = Math.max(1, Math.floor(Wi / BW + 0.5)), bw = Wi / nb; if (nb < 3) return;
    const k = 1 + Math.floor(hash(seed * 35) * (nb - 2)), uc = -w / 2 + PIER + bw * k, half = Math.min(bw * 0.95, 2.4);
    const ax = Math.cos(yaw), az = -Math.sin(yaw), nx = Math.sin(yaw), nz = Math.cos(yaw), at = (u, n) => [x + ax * u + nx * (d / 2 + n), z + az * u + nz * (d / 2 + n)];
    const DEP = 1.15;
    for (let L = 0; L < nFl; L++) {
      const fy = y + gH + L * FH + 0.06;
      let [px, pz] = at(uc, DEP / 2); steel.push([px, fy, pz, 2 * half, 0.07, DEP, yaw, 0]);                       // the landing grate
      [px, pz] = at(uc, DEP - 0.02); steel.push([px, fy + 1.0, pz, 2 * half, 0.05, 0.05, yaw, 0]); steel.push([px, fy + 0.5, pz, 2 * half, 0.03, 0.03, yaw, 0]);   // top and mid rails
      for (const sd of [-1, 1]) { [px, pz] = at(uc + sd * (half - 0.02), DEP / 2); steel.push([px, fy + 1.0, pz, 0.05, 0.05, DEP, yaw, 0]); [px, pz] = at(uc + sd * (half - 0.02), DEP - 0.02); steel.push([px, fy + 0.5, pz, 0.05, 1.0, 0.05, yaw, 0]); }
      for (let q = -half + 0.5; q < half - 0.3; q += 0.9) { [px, pz] = at(uc + q, DEP - 0.02); steel.push([px, fy + 0.5, pz, 0.025, 1.0, 0.025, yaw, 0]); }   // balusters
      if (L < nFl - 1) {   // the flight up to the next landing, alternating direction
        const run = 2 * half - 0.7, rise = FH, len = Math.hypot(run, rise), dir = L % 2 ? 1 : -1, ang = Math.atan2(rise, run) * dir;
        [px, pz] = at(uc, DEP * 0.55); steel.push([px, fy + rise / 2, pz, len, 0.09, 0.62, yaw, ang]);
        [px, pz] = at(uc, DEP * 0.55 + 0.31); steel.push([px, fy + rise / 2 + 0.85, pz, len, 0.04, 0.04, yaw, ang]);
      }
    }
    const [lx, lz] = at(uc + half - 0.5, DEP - 0.25), ly = y + gH + 0.06;   // the drop ladder, raised: its foot ~3 m over the sidewalk
    for (const o of [-0.22, 0.22]) steel.push([lx + ax * o, ly - 0.75, lz + az * o, 0.05, 1.5, 0.05, yaw, 0]);
    for (let r = 0; r < 5; r++) steel.push([lx, ly - 1.4 + r * 0.3, lz, 0.44, 0.03, 0.03, yaw, 0]);
    stats.escapes = (stats.escapes || 0) + 1;
  }
  // [cityv2] round 2: geometric relief on the fronts near the route, so the walls are not flat boxes. All of it in the facade
  // draw (styles 9-11: plain stone / brick / concrete in the building's own tint) or the fire-escape steel and roof-plant
  // draws, aligned to the shader's bay grid:
  //   stone blocks: piers projecting 0.3 m at every other bay line from the base to the frieze, string courses every third floor
  //   brick lofts: string courses, a stepped parapet over the front on the low ones, window AC units in some windows
  //   concrete / stucco: balconies (slab, three-rail steel railing) on some bay pairs of the residential fronts, AC units, parapets
  function relief(x, y, z, yaw, w, d, style, FH, BW, gH, H, topM, nFl, seed, col) {
    if (nFl < 1 || w < 8) return;
    const PIER = Math.min(style === 5 ? 1.2 : 0.75, w * 0.08), Wi = w - 2 * PIER, nb = Math.max(1, Math.floor(Wi / BW + 0.5)), bw = Wi / nb;
    const ax = Math.cos(yaw), az = -Math.sin(yaw), nx = Math.sin(yaw), nz = Math.cos(yaw), at = (u, n) => [x + ax * u + nx * (d / 2 + n), z + az * u + nz * (d / 2 + n)];
    const rel = (u, n, y0, sx, sy, sz, st) => { const [px, pz] = at(u, n); fac.push([px, y0, pz, sx, sy, sz, yaw, st, seed, FH, BW, col, 0, 0, 0, 0]); stats.relief = (stats.relief || 0) + 1; };
    const yTop = y + H - topM;
    if (style === 5) for (let j = 2; j <= nb - 2; j += 2) rel(-w / 2 + PIER + bw * j, 0.15, y + gH, bw * 0.24, yTop - (y + gH), 0.3, 9);
    if (style === 5 || style === 2) for (let k = 3; k < nFl - 1; k += 3) trim(x, y + gH + k * FH - 0.14, z, w, 0.24, d, 0.12, seed + k, style === 5 ? col : palFor(5, seed * 1.3), false, yaw);
    if ((style === 2 || style === 4) && H < 26 && hash(seed * 47) < 0.6) {   // a stepped parapet over the middle of the front, its coping
      const pw = w * (0.3 + hash(seed * 48) * 0.2), ph = 1.0 + hash(seed * 49) * 1.0;
      rel(0, -0.22, y + H - 0.1, pw, ph, 0.44, style === 2 ? 10 : 11);
      const [cx, cz] = at(0, -0.22); fac.push([cx, y + H - 0.1 + ph - 0.05, cz, pw + 0.16, 0.18, 0.6, yaw, 7, seed, 0, 0, palFor(1, seed * 2.9), 0, 0, 0, 0]);
    }
    if ((style === 1 || style === 3 || style === 4) && nFl >= 3 && hash(seed * 51) < 0.55) {   // balconies on bay pairs
      for (let L = 0; L < nFl; L++) for (let j = 0; j + 2 <= nb; j += 2) {
        if (hash(seed * 53 + L * 7.1 + j * 3.3) > 0.55) continue;
        const u = -w / 2 + PIER + bw * (j + 1), fy = y + gH + L * FH, bwid = 2 * bw - 0.4;
        rel(u, 0.65, fy - 0.2, bwid, 0.2, 1.3, 11);
        for (const hgt of [0.35, 0.7, 1.02]) { const [px, pz] = at(u, 1.27); steel.push([px, fy + hgt, pz, bwid, 0.04, 0.04, yaw, 0]); }
        for (const sd of [-1, 1]) { let [px, pz] = at(u + sd * bwid / 2, 0.65); steel.push([px, fy + 1.02, pz, 0.04, 0.04, 1.25, yaw, 0]); [px, pz] = at(u + sd * bwid / 2, 1.27); steel.push([px, fy + 0.5, pz, 0.04, 1.0, 0.04, yaw, 0]); }
      }
    }
    if (style === 2 || style === 4) {   // window AC units, sitting on the sills
      const Rz = style === 2 ? 0.2 : 0.3;
      for (let L = 0; L < nFl; L++) for (let k = 0; k < nb; k++) {
        if (hash(seed * 57 + L * 13.7 + k * 5.9) > 0.08) continue;
        const u = -w / 2 + PIER + bw * (k + 0.5) + (style === 2 ? bw * 0.18 : 0), [px, pz] = at(u, 0.24);
        roofBox.push([px, y + gH + L * FH + Rz * FH + 0.24, pz, 0.66, 0.44, 0.56, yaw, hash(k + L) < 0.5 ? 0xbab8b0 : 0x9a9890]);
      }
    }
  }
  // [cityv2] Broadway's vertical blade signs: a tall double-faced sign off a corner of the front, hotel or theatre names in
  // neon letters stacked down it, a chaser-bulb border (canvas atlas, one draw)
  function blade(x, y, z, yaw, w, d, gH, H, seed) {
    const ax = Math.cos(yaw), az = -Math.sin(yaw), nx = Math.sin(yaw), nz = Math.cos(yaw), sd = hash(seed * 37) < 0.5 ? -1 : 1;
    const u = sd * (w / 2 - 1.6), h = Math.min(H - gH - 1.5, 6 + hash(seed * 39) * 6), y0 = y + gH + 0.6;
    if (h < 4) return;
    blades.push({ x: x + ax * u + nx * (d / 2 + 0.95), y: y0 + h / 2, z: z + az * u + nz * (d / 2 + 0.95), yaw, h, k: Math.floor(hash(seed * 41) * 8) });
  }
  // roof plant: AC units and ducts, a stair / lift penthouse, old water tanks on the 1920s blocks, antennas with red lights on
  // the tall ones, a helipad on some towers
  function roofTop(x, y, z, w, d, seed, H, style = -1, yawIn = null) {
    const yaw = yawIn ?? GY, au = yawIn == null ? G.a : [Math.cos(yawIn), -Math.sin(yawIn)], bv = yawIn == null ? G.b : [Math.sin(yawIn), Math.cos(yawIn)], at = (p, q) => [x + au[0] * p + bv[0] * q, z + au[1] * p + bv[1] * q];
    if (w < 8 || d < 8) return;
    const far = G.dist(x, z) > 520, n = far ? 0 : Math.min(4, Math.floor(w * d / 320) + 1);
    for (let k = 0; k < n; k++) { const [px, pz] = at((hash(seed + k * 3.1) - 0.5) * (w - 5), (hash(seed + k * 5.7) - 0.5) * (d - 5)); const s = 1.4 + hash(seed + k) * 2.2; roofBox.push([px, y + 0.6, pz, s, 1.2 + hash(seed * 2 + k) * 0.8, s * (1 + hash(seed + k * 9)), yaw, 0x8e9294]); }
    if (H > 14) { const [px, pz] = at((hash(seed * 4.4) - 0.5) * w * 0.4, (hash(seed * 6.6) - 0.5) * d * 0.4); roofBox.push([px, y + 1.6, pz, 4 + hash(seed) * 3, 3.2, 3.5 + hash(seed * 2) * 3, yaw, 0x6c6a66]); }   // penthouse
    // [cityv2] round 2: what else stands on a real roof, near the route only (far roofs are the shader's membrane alone):
    // galvanised duct runs from the plant to the core, mushroom and gooseneck vents, a roof hatch, packaged units in a row
    // on the big roofs, satellite dishes on the residential and brick blocks
    if (!far && G.dist(x, z) < 260) {
      const lo = w * d;
      for (let k = 0; k < Math.min(3, Math.floor(lo / 500) + 1); k++) {   // duct runs, along u or v
        const along = hash(seed * 71 + k) < 0.5, L = (along ? w : d) * (0.25 + hash(seed * 73 + k) * 0.35), [px, pz] = at((hash(seed * 75 + k) - 0.5) * (w - 6), (hash(seed * 77 + k) - 0.5) * (d - 6));
        roofBox.push([px, y + 0.55, pz, along ? L : 0.7, 0.55, along ? 0.7 : L, yaw, 0xa4a8aa]);
        for (let q = -1; q <= 1; q += 2) { const [sx, sz] = along ? [px + au[0] * q * L * 0.45, pz + au[1] * q * L * 0.45] : [px + bv[0] * q * L * 0.45, pz + bv[1] * q * L * 0.45]; roofBox.push([sx, y + 0.2, sz, 0.12, 0.4, 0.12, yaw, 0x5a5c5e]); }   // stands
      }
      for (let k = 0; k < Math.min(7, Math.floor(lo / 120) + 2); k++) { const [px, pz] = at((hash(seed * 81 + k) - 0.5) * (w - 3), (hash(seed * 83 + k) - 0.5) * (d - 3)), s = 0.35 + hash(seed * 85 + k) * 0.35; roofBox.push([px, y + 0.35, pz, s, 0.7, s, yaw, hash(k + seed) < 0.5 ? 0x707274 : 0x9a9c9e]); }   // vents
      { const [px, pz] = at((hash(seed * 87) - 0.5) * (w - 4), (hash(seed * 89) - 0.5) * (d - 4)); roofBox.push([px, y + 0.2, pz, 1.0, 0.4, 1.2, yaw, 0x4a4c4e]); }   // hatch
      if (lo > 900) { const [px, pz] = at(-w * 0.25, d * 0.2); for (let k = 0; k < 3; k++) { const [qx, qz] = [px + au[0] * k * 2.6, pz + au[1] * k * 2.6]; roofBox.push([qx, y + 0.75, qz, 2.2, 1.5, 1.6, yaw, 0xc0bcb2]); } }   // packaged units in a row
      if ((style === 2 || style === 4 || style === 1) && hash(seed * 91) < 0.3) for (let k = 0; k < 1 + Math.floor(hash(seed * 93) * 2); k++) { const [px, pz] = at((hash(seed * 95 + k) - 0.5) * (w - 2), d * 0.5 - 1.2); dishes.push([px, y, pz, yaw + 2.6 + (hash(k) - 0.5) * 0.6, 0.45 + hash(seed + k) * 0.35]); }
    }
    if (!far && H > 14 && H < 50 && hash(seed * 13.3) < (style === 2 ? 0.6 : style === 0 || style === 6 ? 0 : 0.22)) { const [px, pz] = at((hash(seed * 7.7) - 0.5) * (w - 8), (hash(seed * 8.8) - 0.5) * (d - 8)); tanks.push([px, y, pz, 1.9 + hash(seed) * 0.8, 3.2]); }
    if (H > 70) {
      const [px, pz] = at(w * 0.3, -d * 0.3); dots.push([px, y + 9, pz, 0xff2010, 3.5, 1]); roofBox.push([px, y + 4.5, pz, 0.25, 9, 0.25, yaw, 0x505458]);
      for (const [p, q] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { const [cx, cz] = at(p * (w - 1), q * (d - 1)); dots.push([cx, y + 0.6, cz, 0xff2a10, 2.2, 1]); }
      if (hash(seed * 17.1) < 0.45 && w > 24 && d > 24) { const [hx, hz] = at(-w * 0.15, d * 0.12); heli.push([hx, y + 0.8, hz, Math.min(w, d) * 0.55, yaw]); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, rr = Math.min(w, d) * 0.27; dots.push([hx + Math.cos(a) * rr, y + 1.0, hz + Math.sin(a) * rr, k % 2 ? 0xffc040 : 0x40ff70, 1.4, 0]); } }
    }
  }
  const libFit = (f, d, seed) => { const ok = lib.filter((m) => m.w <= f + 1 && m.d <= d + 3 && m.w >= f * 0.55); return ok.length ? ok[Math.floor(hash(seed) * ok.length)] : null; };

  for (let i = 0; i < UL.length - 1; i++) for (let j = 0; j < VL.length - 1; j++) {
    const lu0 = UL[i], lu1 = UL[i + 1], lv0 = VL[j], lv1 = VL[j + 1];
    const cu0 = lu0.c + lu0.hw, cu1 = lu1.c - lu1.hw, cv0 = lv0.c + lv0.hw, cv1 = lv1.c - lv1.hw;   // curb lines
    if (cu1 - cu0 < 16 || cv1 - cv0 < 16) continue;
    stats.blocks++;
    const seed = i * 131.7 + j * 17.3;
    const [bx, bz] = uv2w((cu0 + cu1) / 2, (cv0 + cv1) / 2), dr = routeD(bx, bz) - Math.max(cu1 - cu0, cv1 - cv0) / 2;
    // pads: one tilted slab per 40 m piece where the block is clear of the route; per free row elsewhere
    if (!R.anyUV(cu0, cu1, cv0, cv1, NOPAD | LAND)) { piece(padsI, cu0, cu1, cv0, cv1, CURB, 1.2); R.rectUV(cu0, cu1, cv0, cv1, COV); }
    else {
      const i0 = Math.max(0, Math.ceil((cu0 - R.u0) / C - 0.5)), i1 = Math.floor((cu1 - R.u0) / C - 0.5), j0 = Math.max(0, Math.ceil((cv0 - R.v0) / C - 0.5)), j1 = Math.floor((cv1 - R.v0) / C - 0.5);
      R.merge(i0, i1, j0, j1, (k) => !(R.a[k] & (NOPAD | COV | LAND)), (i, iw, j, jh) => {
        // snap the rectangle's outer edges to the block's curb lines (exact curbs), inner edges stay on the raster
        const u0 = i === i0 ? cu0 : R.u0 + i * C, u1 = iw === i1 ? cu1 : R.u0 + (iw + 1) * C, v0 = j === j0 ? cv0 : R.v0 + j * C, v1 = jh === j1 ? cv1 : R.v0 + (jh + 1) * C;
        piece(padsI, u0, u1, v0, v1, CURB, 1.2); R.rectUV(u0, u1, v0, v1, COV);
      });
    }
    if (R.anyUV(cu0, cu1, cv0, cv1, LAND) && !R.anyUV(cu0, cu1, cv0, cv1, NOPAD)) continue;
    // whole-block parks now and then (a Pershing Square): lawn, paths, trees, palms, benches, lamps
    const bu0 = cu0 + SW, bu1 = cu1 - SW, bv0 = cv0 + SW, bv1 = cv1 - SW;
    if (hash(seed * 3.9) < 0.06 && !R.anyUV(bu0, bu1, bv0, bv1, NOBLD | BLD) && dr < 500) { park(bu0, bu1, bv0, bv1, seed, true); R.rectUV(bu0, bu1, bv0, bv1, BLD); stats.parks++; continue; }
    // a landmark tower from the library in the middle of some downtown blocks (the parcels fill round it)
    if (ctx.towersLib && ctx.towersLib.length && (stats.towers || 0) < 3 && coreAt(bx, bz) > 0.28 && dr > 30 && hash(seed * 5.1) < 0.55) {   // [cityv2] at most three landmark towers (one model)
      const fw = bu1 - bu0 - 6, fd = bv1 - bv0 - 6, ok = [];
      for (const t of ctx.towersLib) for (const rot of [0, 1]) { const tw = rot ? t.d : t.w, td = rot ? t.w : t.d; if (tw * 0.62 <= fw && td * 0.62 <= fd) ok.push([t, rot, Math.min(1.05, fw / tw, fd / td)]); }   // [cityv2] 0.62 (was 0.8: the citadel, 40 m square, fitted no block)
      if (ok.length) {
        const [t, rot, sc] = ok[Math.floor(hash(seed * 7.3) * ok.length)], tw = (rot ? t.d : t.w) * sc, td = (rot ? t.w : t.d) * sc;
        const cu = (bu0 + bu1) / 2 + (hash(seed * 2.2) - 0.5) * (fw - tw) * 0.5, cv = (bv0 + bv1) / 2 + (hash(seed * 3.3) - 0.5) * (fd - td) * 0.5;
        if (!R.anyUV(cu - tw / 2, cu + tw / 2, cv - td / 2, cv + td / 2, NOBLD | BLD | LAND | DECK)) {
          const [x, z] = uv2w(cu, cv); put(t.name, x, G.Uuv(cu, cv) + CURB - 0.3, z, GY + (rot ? Math.PI / 2 : 0) + (hash(seed) < 0.5 ? Math.PI : 0), sc);
          R.rectUV(cu - tw / 2, cu + tw / 2, cv - td / 2, cv + td / 2, BLD); stats.lib++; stats.towers = (stats.towers || 0) + 1;
        }
      }
    }
    // parcels along the four street fronts
    const sides = [
      { o: [bu0, bv0], t: [1, 0], n: [0, 1], L: bu1 - bu0, D: bv1 - bv0, out: [0, -1] },
      { o: [bu1, bv1], t: [-1, 0], n: [0, -1], L: bu1 - bu0, D: bv1 - bv0, out: [0, 1] },
      { o: [bu0, bv1], t: [0, -1], n: [1, 0], L: bv1 - bv0, D: bu1 - bu0, out: [-1, 0] },
      { o: [bu1, bv0], t: [0, 1], n: [-1, 0], L: bv1 - bv0, D: bu1 - bu0, out: [1, 0] },
    ];
    for (let k = 0; k < 4; k++) {
      const S = sides[k], maxD = S.D < 56 ? S.D : Math.min(S.D / 2, 44);
      for (let pos = 0, q = 0; pos < S.L - 6; q++) {
        const ps = seed + k * 31 + q * 7.3, f0 = Math.min(S.L - pos, 16 + hash(ps) * 34), d0 = Math.min(maxD, 16 + hash(ps * 1.9) * 30);
        let placed = false;
        for (const [ff, dd] of [[f0, d0], [f0, d0 * 0.6], [f0 * 0.5, d0], [f0 * 0.5, d0 * 0.55]]) {
          if (ff < 8 || dd < 8) continue;
          const pA = [S.o[0] + S.t[0] * pos, S.o[1] + S.t[1] * pos], pB = [pA[0] + S.t[0] * ff + S.n[0] * dd, pA[1] + S.t[1] * ff + S.n[1] * dd];
          const u0 = Math.min(pA[0], pB[0]), u1 = Math.max(pA[0], pB[0]), v0 = Math.min(pA[1], pB[1]), v1 = Math.max(pA[1], pB[1]);
          if (R.anyUV(u0 + 0.3, u1 - 0.3, v0 + 0.3, v1 - 0.3, NOBLD | BLD | LAND | DECK)) continue;
          // a library building that fits the parcel (near the route), else a procedural one filling it
          const yawOut = Math.atan2(G.a[0] * S.out[0] + G.b[0] * S.out[1], G.a[1] * S.out[0] + G.b[1] * S.out[1]);
          const m = dr < 120 && hash(ps * 4.1) < 0.0 ? libFit(ff, dd, ps * 2.7) : null;   // [cityv2] round 2: none (was 0.4, then 0.15: the library's plain offices read generic)
          if (m) {
            const sc = Math.min(1.08, (ff - 0.4) / m.w, (dd + 2) / m.d), fu = (m.w * sc) / 2, fd = (m.d * sc) / 2;
            const cu = pA[0] + S.t[0] * fu + S.n[0] * fd, cv = pA[1] + S.t[1] * fu + S.n[1] * fd, [x, z] = uv2w(cu, cv);
            put(m.name, x, G.Uuv(cu, cv) + CURB - 0.05, z, yawOut + m.yaw, sc);
            const mu0 = Math.min(pA[0], pA[0] + S.t[0] * 2 * fu + S.n[0] * 2 * fd), mu1 = Math.max(pA[0], pA[0] + S.t[0] * 2 * fu + S.n[0] * 2 * fd), mv0 = Math.min(pA[1], pA[1] + S.t[1] * 2 * fu + S.n[1] * 2 * fd), mv1 = Math.max(pA[1], pA[1] + S.t[1] * 2 * fu + S.n[1] * 2 * fd);
            R.rectUV(mu0, mu1, mv0, mv1, BLD); stats.lib++;
            pos += 2 * fu + 0.4; placed = true; break;
          }
          if (hash(ps * 6.7) < 0.13 && ff >= 16 && dd >= 14) { parkingLot(u0, u1, v0, v1, ps, dr); R.rectUV(u0, u1, v0, v1, BLD); stats.lots++; pos += ff; placed = true; break; }   // an LA surface lot on the street
          procBuilding(u0 + 0.25, u1 - 0.25, v0 + 0.25, v1 - 0.25, S.out, dr, ps);
          R.rectUV(u0, u1, v0, v1, BLD); stats.proc++;
          pos += ff; placed = true; break;
        }
        if (!placed) pos += 6;
      }
    }
    // inside the block: what is left becomes surface parking, a low back building or a garden
    const i0 = Math.floor((bu0 - R.u0) / C), i1 = Math.floor((bu1 - R.u0) / C) - 1, j0 = Math.floor((bv0 - R.v0) / C), j1 = Math.floor((bv1 - R.v0) / C) - 1;
    const used = new Uint8Array((i1 - i0 + 1) * (j1 - j0 + 1)), W = i1 - i0 + 1;
    const freeC = (ii, jj) => !(R.a[jj * R.nu + ii] & (NOBLD | BLD | LAND | DECK | NOPAD)) && !used[(jj - j0) * W + (ii - i0)];
    for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) {
      if (!freeC(ii, jj)) continue;
      let iw = ii; while (iw + 1 <= i1 && freeC(iw + 1, jj)) iw++;
      let jh = jj; outer: while (jh + 1 <= j1) { for (let q = ii; q <= iw; q++) if (!freeC(q, jh + 1)) break outer; jh++; }
      for (let b2 = jj; b2 <= jh; b2++) for (let a2 = ii; a2 <= iw; a2++) used[(b2 - j0) * W + (a2 - i0)] = 1;
      const u0 = R.u0 + ii * C, u1 = R.u0 + (iw + 1) * C, v0 = R.v0 + jj * C, v1 = R.v0 + (jh + 1) * C, wu = u1 - u0, wv = v1 - v0, rs = hash(seed + ii * 0.37 + jj * 0.71);
      if (wu < 6 || wv < 6) { if (wu * wv >= 8) piece(gravelI, u0, u1, v0, v1, CURB + 0.015); continue; }
      const kind = wu >= 14 && wv >= 14 ? (rs < 0.5 ? 'lot' : rs < 0.75 ? 'low' : 'park') : rs < 0.5 ? 'gravel' : 'park';
      if (kind === 'lot') { parkingLot(u0, u1, v0, v1, seed + ii + jj * 3, dr); stats.lots++; }
      else if (kind === 'low') { procBuilding(u0 + 1, u1 - 1, v0 + 1, v1 - 1, [0, 1], dr, seed + ii * 3 + jj, true); stats.proc++; }
      else if (kind === 'park') { park(u0, u1, v0, v1, seed + ii + jj, false); }
      else piece(gravelI, u0, u1, v0, v1, CURB + 0.015);
      R.rectUV(u0, u1, v0, v1, BLD);
    }
    // street trees, lamps, meters and parked cars along this block's curbs (near the route only for the 3D props)
    curbSide(cu0, cu1, cv0, cv1, seed, dr);
  }

  function dr2(u, v) { const [x, z] = uv2w(u, v); return G.dist(x, z); }
  function park(u0, u1, v0, v1, seed, big) {
    piece(grassI, u0 + 0.6, u1 - 0.6, v0 + 0.6, v1 - 0.6, CURB + 0.02);
    const w = u1 - u0, d = v1 - v0, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    if (big) { piece(gravelI, cu - 1.6, cu + 1.6, v0 + 0.6, v1 - 0.6, CURB + 0.03); piece(gravelI, u0 + 0.6, u1 - 0.6, cv - 1.6, cv + 1.6, CURB + 0.03); }   // cross paths
    const n = dr2(u0, v0) > 450 ? 0 : Math.max(1, Math.floor(w * d / (big ? 160 : 120)));
    for (let k = 0; k < n; k++) {
      const pu = u0 + 3 + hash(seed + k * 2.3) * (w - 6), pv = v0 + 3 + hash(seed + k * 4.1) * (d - 6);
      if (big && (Math.abs(pu - cu) < 3.5 || Math.abs(pv - cv) < 3.5)) continue;
      const [x, z] = uv2w(pu, pv), y = G.Uuv(pu, pv) + CURB, r = hash(seed * 1.3 + k);
      const name = r < 0.15 ? 'palm_mex_tall' : r < 0.2 ? 'palm_cal' : ['city_lime', 'city_lime_b', 'city_oak', 'city_oak_b'][Math.floor(hash(seed + k * 9.1) * 4)];
      tree(name).push([x, y - 0.05, z, hash(k + seed) * 6.28, name.startsWith('palm') ? 0.8 + r * 0.4 : 0.8 + r * 0.35]); stats.trees++;
    }
    if (big && dr2(cu, cv) < 120) for (const [p, q] of [[cu - 6, cv - 3], [cu + 6, cv + 3], [cu - 3, cv + 6], [cu + 3, cv - 6]]) { const [x, z] = uv2w(p, q); put('fu_bench', x, G.Uuv(p, q) + CURB, z, hash(p) < 0.5 ? yawA : yawB); }
    if (big) for (const [p, q] of [[cu - 1.6, v0 + 8], [cu + 1.6, v1 - 8], [u0 + 8, cv + 1.6], [u1 - 8, cv - 1.6]]) { const [x, z] = uv2w(p, q), y = G.Uuv(p, q) + CURB; if (dr2(p, q) < 120) put('st_lamp', x, y, z, yawA); if (ctx.pools) ctx.pools.push([x, y + 0.05, z, 14, yawA, 0.42]); dots.push([x, y + 5.4, z, ctx.LAMP, 2.6, 0]); if (ctx.cones && dr2(p, q) < 260) ctx.cones.push([x, y + 5.4, z, 5.4, ctx.LAMP, 1]); }
  }
  function parkingLot(u0, u1, v0, v1, seed, dr) {
    piece(lotsI, u0 + 0.2, u1 - 0.2, v0 + 0.2, v1 - 0.2, CURB + 0.015);
    // rows of 2.7 m stalls along u, 5.5 m deep, back to back across a 7 m aisle
    const along = u1 - u0 >= v1 - v0, L0 = along ? u0 : v0, L1 = along ? u1 : v1, D0 = along ? v0 : u0, D1 = along ? v1 : u1;
    const yawL = along ? yawA : yawB, yawD = along ? yawB : yawA;
    for (let dd = D0 + 0.5, row = 0; dd + 5.5 <= D1 - 0.3; row++) {
      const face = row % 2 === 0 ? 1 : -1;
      for (let l = L0 + 1, k = 0; l + 2.7 <= L1 - 1; l += 2.7, k++) {
        const pL = l + 1.35, pD = dd + 2.75, [x, z] = along ? uv2w(pL, pD) : uv2w(pD, pL), y = G.Uuv(...(along ? [pL, pD] : [pD, pL])) + CURB + 0.05;
        const [sx, sz] = along ? uv2w(l, pD) : uv2w(pD, l); paint.push([sx, y - 0.03, sz, 0.1, 5.3, yawD, 0xd0d0cc]);
        if (dr < 60 && hash(seed + k * 1.31 + row * 7.7) < 0.4) { const nm = CARS[Math.floor(hash(seed * 2 + k + row) * CARS.length)]; cars[nm].push([x, y - 0.03, z, yawD + (face > 0 ? 0 : Math.PI) + (hash(k + row) - 0.5) * 0.08, 1, PAINT[Math.floor(hash(seed + k * 3.3 + row) * PAINT.length)]]); stats.cars++; }
      }
      dd += row % 2 === 0 ? 5.5 : 5.5 + 7;
    }
    // a lamp mast or two
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, [x, z] = uv2w(cu, cv), y = G.Uuv(cu, cv) + CURB;
    if ((u1 - u0) * (v1 - v0) > 500) { if (dr < 40) put('lamp_arm', x, y, z, yawL, 1.0); dots.push([x, y + 8.2, z, 0xffd8a8, 3.2, 0]); if (ctx.pools && dr < 700) ctx.pools.push([x, y + 0.06, z, 20, yawL, 0.38]); }
  }
  function curbSide(cu0, cu1, cv0, cv1, seed, dr) {
    const edges = [[cu0, cv0, cu1, cv0, [0, -1]], [cu0, cv1, cu1, cv1, [0, 1]], [cu0, cv0, cu0, cv1, [-1, 0]], [cu1, cv0, cu1, cv1, [1, 0]]];
    for (let e = 0; e < 4; e++) {
      const [a0, b0, a1, b1, out] = edges[e], L = Math.hypot(a1 - a0, b1 - b0), tu = (a1 - a0) / L, tv = (b1 - b0) / L;
      // is there a drawn street on this side? (sample the cell just outside the curb)
      const mu = (a0 + a1) / 2 + out[0] * 2, mv = (b0 + b1) / 2 + out[1] * 2; if (!(R.get(mu, mv) & ROWB)) continue;
      const near = dr < 0, yawOut = Math.atan2(G.a[0] * out[0] + G.b[0] * out[1], G.a[1] * out[0] + G.b[1] * out[1]);
      for (let t = 9, k = 0; t < L - 9; t += 7, k++) {
        const pu = a0 + tu * t - out[0] * 0.9, pv = b0 + tv * t - out[1] * 0.9; if (R.get(pu, pv) & (NOPAD)) continue;
        const [x, z] = uv2w(pu, pv), y = G.Uuv(pu, pv) + CURB, ks = seed + e * 17 + k * 1.3;
        if (k % 5 === 2) {   // cobra-head street light at the curb, arm over the street
          if (near) { put('lamp_arm', x, y, z, yawOut, 1.1); stats.lamps++; }
          const [hx, hz] = uv2w(pu + out[0] * 3.4, pv + out[1] * 3.4); dots.push([hx, y + 8.3, hz, ctx.LAMP, 3.0, 0]); if (ctx.cones && dr < 600) ctx.cones.push([hx, y + 8.3, hz, 8.3, ctx.LAMP, 0]);
          if (ctx.pools && dr < 700) { const [qx, qz] = uv2w(pu + out[0] * 4.5, pv + out[1] * 4.5); ctx.pools.push([qx, G.Uuv(pu, pv) + 0.07, qz, 15, yawOut, 0.42 + hash(ks) * 0.12]); }
          if (dr < 160) lampsNear.push([hx, y + 8.3, hz]);
          continue;
        }
        if (k % 3 === 0 && hash(ks) < 0.55 && dr < 240) {   // street tree in a well
          const [tx, tz] = uv2w(pu - out[0] * 0.6, pv - out[1] * 0.6), r = hash(ks * 2.1);
          const name = r < 0.06 ? 'palm_mex_tall' : ['city_lime', 'city_lime_b', 'city_oak', 'city_oak_b'][Math.floor(hash(ks * 3.7) * 4)];
          tree(name).push([tx, y - 0.02, tz, hash(ks) * 6.28, name.startsWith('palm') ? 0.85 + r * 0.3 : 0.7 + r * 0.25]); stats.trees++;
          continue;
        }
        // a car parked at the curb (both sides of most streets)
        if (dr < 40 && hash(ks * 5.3) < 0.4) { const [cx, cz] = uv2w(pu + out[0] * 2.1, pv + out[1] * 2.1), nm = CARS[Math.floor(hash(ks * 7.1) * CARS.length)]; cars[nm].push([cx, G.Uuv(pu, pv) + 0.02, cz, Math.atan2(G.a[0] * tu + G.b[0] * tv, G.a[1] * tu + G.b[1] * tv) + (e % 2 ? Math.PI : 0), 1, PAINT[Math.floor(hash(ks * 9.9) * PAINT.length)]]); stats.cars++; }
        else if (dr < 90 && hash(ks * 6.1) < 0.12) put(hash(ks) < 0.5 ? 'st_meter' : 'st_hydrant', x, y, z, yawOut);
      }
    }
  }
  // medians on the boulevards: grass, palms in a row
  for (const r of runs) if (r.median) {
    const [u0, u1, v0, v1] = r.fam === 'U' ? [r.c - 1.6, r.c + 1.6, r.t0, r.t1] : [r.t0, r.t1, r.c - 1.6, r.c + 1.6];
    piece(padsI, u0, u1, v0, v1, CURB, 1.2); piece(grassI, u0 + 0.3, u1 - 0.3, v0 + 0.3, v1 - 0.3, CURB + 0.02);
    for (let t = r.t0 + 8; t < r.t1 - 8; t += 11) { const [x, z] = r.fam === 'U' ? uv2w(r.c, t) : uv2w(t, r.c), y = G.ground(x, z) + CURB, k = hash(t + r.c); tree(k < 0.8 ? 'palm_mex_tall' : 'palm_cal').push([x, y - 0.05, z, k * 6.28, 0.85 + k * 0.3]); stats.trees++; }
  }
  // gaps: any cell of the district still showing the ground below gets a plain concrete pad (behind the street wall, round the
  // ramp; grass in the ramp's loop): greedy rectangles over the raster
  for (const land of [0, LAND]) R.merge(0, R.nu - 1, 0, R.nv - 1, (k) => !(R.a[k] & (NOPAD | COV | DECK)) && (R.a[k] & LAND) === land, (i, iw, j, jh) => {
    const u0 = R.u0 + i * C, u1 = R.u0 + (iw + 1) * C, v0 = R.v0 + j * C, v1 = R.v0 + (jh + 1) * C;
    piece(padsI, u0, u1, v0, v1, land ? CURB - 0.02 : CURB, 1.2); if (land) piece(grassI, u0, u1, v0, v1, CURB);
  }, 30);

  // ---- the ramp loop's landscaping: grass under oaks and palms, ice plant on the slopes (the walls are dress_city's)
  if (loop) {
    for (let k = 0; k < 26; k++) { const a = hash(k * 3.3) * Math.PI * 2, rr = Math.sqrt(hash(k * 5.1)) * (loop.r - 6), x = loop.x + Math.cos(a) * rr, z = loop.z + Math.sin(a) * rr, r = hash(k * 7.7); const name = r < 0.35 ? 'palm_mex_tall' : ['city_oak', 'city_oak_b', 'city_lime'][Math.floor(hash(k * 9.9) * 3)]; tree(name).push([x, G.ground(x, z) + CURB - 0.05, z, r * 6.28, 0.85 + r * 0.4]); stats.trees++; }
  }

  // ---- distant skyline: towers on the far blocks beyond the district out to ~1.7 km, so the city runs down to the ground in
  // front of the backdrop. No streets out there: dark ground and the towers' lit windows.
  {
    const cxu = (G.lo[0] + G.hi[0]) / 2, cxv = (G.lo[1] + G.hi[1]) / 2, ru = (G.hi[0] - G.lo[0]) / 2, rv = (G.hi[1] - G.lo[1]) / 2;
    for (let k = 0; k < 900; k++) {
      const ang = hash(k * 1.91) * Math.PI * 2, rr = 1 + 0.12 + hash(k * 3.77) * 0.9, u = cxu + Math.cos(ang) * ru * rr, v = cxv + Math.sin(ang) * rv * rr;
      if (u > G.lo[0] && u < G.hi[0] && v > G.lo[1] && v < G.hi[1]) continue;
      const [x, z] = uv2w(u, v), w = 24 + hash(k * 5.3) * 40, d = 22 + hash(k * 6.1) * 36, tall = hash(k * 7.3), floors = tall < 0.6 ? 4 + Math.floor(tall * 20) : 18 + Math.floor((tall - 0.6) * 100);
      const style = floors > 18 ? [0, 0, 3, 1, 5][Math.floor(hash(k * 8.8) * 5)] : [1, 2, 4, 3, 5, 2][Math.floor(hash(k * 8.8) * 6)];   // [cityv2] LA palettes
      fac.push([x, 11.5, z, w, floors * 3.7 + 1, d, GY, style, k + 0.25, 3.7, BAYof(style, k), palFor(style, k), style === 0 || style === 1 ? 0.12 + hash(k) * 0.18 : 0.2 + hash(k) * 0.25, 0, 0.4, 0]);
      if (style === 5 && floors > 18) crown(x, 11.5 + floors * 3.7 + 1, z, w * 0.55, 6, d * 0.55, k, palFor(5, k), 0.8, hash(k * 2.2));
      if (floors > 22) dots.push([x, 11.5 + floors * 3.7 + 3, z, 0xff2010, 5, 1]);
    }
  }
  // ---- the freeway: a deck on piers along one far line of the grid, sodium heads, a stream of tail lights and headlights
  {
    const L = UL[UL.length - 3], seed = 4.4;
    if (L) {
      const yD = 12 + 9.5, w = 26;
      for (let t = G.lo[1] + 40; t < G.hi[1] - 40; t += 30) {
        const [x, z] = uv2w(L.c + 60, t);
        roofBox.push([x, yD, z, w, 1.6, 30.4, GY, 0x8a8680]);   // local x = across (u), z = along (v)        // deck
        roofBox.push([x, (yD + 11) / 2, z, 2.4, yD - 11, 2.4, 0, 0x7e7a74]);                   // pier
        for (const o of [-w / 2 + 0.3, w / 2 - 0.3]) { const [px, pz] = uv2w(L.c + 60 + o, t); roofBox.push([px, yD + 1.3, pz, 0.4, 1.0, 30.4, GY, 0x9a968e]); }
        const [lx, lz] = uv2w(L.c + 60, t + 15); dots.push([lx, yD + 11, lz, 0xffa040, 3.4, 0]);
        for (let k = 0; k < 3; k++) { const [ax, az] = uv2w(L.c + 60 - 4 - k * 3, t + hash(t + k) * 30), [bx, bz] = uv2w(L.c + 60 + 4 + k * 3, t + hash(t * 2 + k) * 30); dots.push([ax, yD + 1.6, az, 0xff2a20, 1.2, 0]); dots.push([bx, yD + 1.6, bz, 0xfff4e0, 1.6, 0]); }
      }
      R.rectUV(L.c + 60 - 16, L.c + 60 + 16, G.lo[1], G.hi[1], NOBLD);
    }
  }

  // ---- the hill over the tunnel (Bunker Hill): terraced blocks of retained ground at the tunnel roof's level, plazas, lawns,
  // trees and towers on top, a planted lid over the tunnel itself; its faces are the retaining walls round both portals
  const hillI = [], lid = [], H_T = 5.9, WK = 1.15;
  {
    const tunI = []; for (let i = road.iMin; i <= road.iMax; i++) if (G.kind(i * ds) === 'tunnel') tunI.push(i);
    const topAt = (x, z) => { let best = 1e18, y = 0; for (const i of tunI) { const d = (tr.px[i] - x) ** 2 + (tr.pz[i] - z) ** 2; if (d < best) { best = d; y = tr.py[i]; } } return y + H_T + 1.3 + 0.3; };
    const CS2 = 2, nI = Math.floor(R.nu / CS2), nJ = Math.floor(R.nv / CS2), keep = new Float32Array(nI * nJ);
    let any = false;
    for (let J = 0; J < nJ; J++) for (let I = 0; I < nI; I++) {
      let ok = true; for (let dj = 0; dj < CS2 && ok; dj++) for (let di = 0; di < CS2; di++) { const k = (J * CS2 + dj) * R.nu + I * CS2 + di; if (!(R.a[k] & DECK) || (R.b[k] & 3)) { ok = false; break; } }
      if (!ok) continue; const u = R.u0 + (I + 0.5) * CS2 * C, v = R.v0 + (J + 0.5) * CS2 * C, [x, z] = uv2w(u, v); keep[J * nI + I] = Math.ceil(topAt(x, z)); any = true;   // terraces in 1 m steps
    }
    if (any) {
      const done = new Uint8Array(nI * nJ), W4 = CS2 * C;
      for (let J = 0; J < nJ; J++) for (let I = 0; I < nI; I++) {
        const h = keep[J * nI + I]; if (!h || done[J * nI + I]) continue;
        const same = (q, r) => keep[r * nI + q] === h && !done[r * nI + q];
        let iw = I; while (iw + 1 < nI && iw - I < 13 && same(iw + 1, J)) iw++;
        let jh = J; outer: while (jh + 1 < nJ && jh - J < 13) { for (let q = I; q <= iw; q++) if (!same(q, jh + 1)) break outer; jh++; }
        for (let r = J; r <= jh; r++) for (let q = I; q <= iw; q++) done[r * nI + q] = 1;
        const u0 = R.u0 + I * W4, u1 = R.u0 + (iw + 1) * W4, v0 = R.v0 + J * W4, v1 = R.v0 + (jh + 1) * W4, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, [x, z] = uv2w(cu, cv), base = G.Uuv(cu, cv) - 1;
        hillI.push([x, h, z, u1 - u0, h - base, v1 - v0, [0, 0]]);
        const r = hash(cu * 0.13 + cv * 0.71);
        if ((u1 - u0) * (v1 - v0) >= 300 && hash(cv * 1.7) < 0.6) { const [lx, lz] = uv2w(u0 + 2.5, v0 + 2.5); if (G.dist(lx, lz) < 70) put('st_lamp', lx, h, lz, yawA); dots.push([lx, h + 5.5, lz, ctx.LAMP, 2.6, 0]); if (ctx.cones) ctx.cones.push([lx, h + 5.5, lz, 5.5, ctx.LAMP, 1]); if (ctx.pools) ctx.pools.push([lx, h + 0.05, lz, 14, GY, 0.45]); }   // plaza lamps on the hill
        const lawn = r < 0.32 || (u1 - u0) < 16 || (v1 - v0) < 16;
        (lawn ? grassI : padsI).push([x, h + (lawn ? 0.02 : 0.015), z, u1 - u0 - 0.6, lawn ? 0 : 0.2, v1 - v0 - 0.6, [0, 0]]);
        if (lawn) { const n = Math.floor((u1 - u0) * (v1 - v0) / 110); for (let k = 0; k < n; k++) { const pu = u0 + 2 + hash(cu + k) * (u1 - u0 - 4), pv = v0 + 2 + hash(cv + k * 3.1) * (v1 - v0 - 4), [tx, tz] = uv2w(pu, pv), q = hash(k * 7.7 + cu); const nm = q < 0.3 ? 'palm_mex_tall' : ['city_oak', 'city_oak_b', 'city_lime', 'city_lime_b'][Math.floor(hash(k + cv) * 4)]; tree(nm).push([tx, h, tz, q * 6.28, 0.8 + q * 0.4]); stats.trees++; } }
        else if (hash(cu * 3.3) < 0.9) { const fw = (u1 - u0) - 8, fd = (v1 - v0) - 8; procBuildingAt(cu, cv, fw, fd, h, hash(cu + cv) * 97); }
      }
      // the lid over the tunnel shell: a swept planted strip at the roof's level
      for (const i of tunI) lid.push(i);
    }
  }
  function procBuildingAt(cu, cv, w, d, y, seed) {   // a tower on the hill (procedural, set on the given level)
    const [x, z] = uv2w(cu, cv), floors = 14 + Math.floor(hash(seed) * 26), style = [0, 0, 3, 5, 1][Math.floor(hash(seed * 2) * 5)], FH = FHof(style, seed);
    const H = floors * FH + 1.1; fac.push([x, y, z, w, H, d, GY, style, seed, FH, BAYof(style, seed), palFor(style, seed), 0.12 + hash(seed * 5) * 0.2, 0, 0.6, 0]);   // [cityv2]
    if (style === 5) crown(x, y + H, z, w * 0.6, 7, d * 0.6, seed, palFor(5, seed), 0.9, hash(seed * 2.2));
    roofTop(x, y + H, z, w, d, seed, H);
  }

  // ---- build the meshes
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), N3 = new THREE.Vector3(), COL = new THREE.Color();
  const gridYaw = GY;
  const slabs = (list, mat, name, thick, o = {}) => {
    if (!list.length) return null;
    const geo = thick ? new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0) : new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => {
      const [gu, gv] = p[6]; N3.set(-(gu * G.a[0] + gv * G.b[0]), 1, -(gu * G.a[1] + gv * G.b[1])).normalize(); Q2.setFromUnitVectors(UP, N3); Q.setFromAxisAngle(UP, gridYaw); Q2.multiply(Q);
      M4.compose(V3.set(p[0], p[1], p[2]), Q2, S3.set(p[3], thick ? (p[4] || thick) : 1, p[5])); im.setMatrixAt(i, M4);
    });
    im.receiveShadow = true; im.castShadow = false; im.frustumCulled = false; im.name = 'city2:' + name; if (o.order) im.renderOrder = o.order; level.root.add(im); return im;
  };
  const worldUV = (m, key, scale, extra = '') => {
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vec4 cw2 = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 cn2 = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
      vec2 cuv = (abs(cn2.y) > 0.5 ? cw2.xz : vec2(cw2.x + cw2.z, cw2.y * 4.0)) / ${scale.toFixed(2)};
      #ifdef USE_MAP
      vMapUv = cuv;
      #endif
      #ifdef USE_NORMALMAP
      vNormalMapUv = cuv;
      #endif
      #ifdef USE_ROUGHNESSMAP
      vRoughnessMapUv = cuv;
      #endif
      #ifdef USE_AOMAP
      vAoMapUv = cuv;
      #endif
      ${extra}`); };
    m.customProgramCacheKey = () => 'city2-' + key;
    return m;
  };
  const tex = async (name) => (A ? await A.loadTexSet(name).catch(() => null) : null);
  const [Tsw, Tas, Taw, Tgr, Tgv, Tdirt] = await Promise.all([tex('sidewalk'), tex('asphalt'), tex('asphalt_worn'), tex('grass'), tex('gravel'), tex('dirt')]);
  const pbr = (T, o) => { const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...o }); if (T) { m.map = T.map; m.normalMap = T.normalMap; m.roughnessMap = T.armMap; } return m; };
  slabs(streetsI, worldUV(pbr(Tas, { color: 0xc4c4c4, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), 'street', 4), 'streets', 0);
  slabs(padsI, worldUV(pbr(Tsw, { color: 0xb2aea6, envMapIntensity: 0.4 }), 'pad', 2.4), 'pads', 1.2);
  slabs(lotsI, worldUV(pbr(Taw, { color: 0xa4a4a4, envMapIntensity: 0.5 }), 'lot', 5), 'lots', 0);
  slabs(grassI, worldUV(pbr(Tgr, { color: 0x8a9a70, envMapIntensity: 0.3 }), 'grass', 3), 'grass', 0);
  slabs(gravelI, worldUV(pbr(Tgv || Tdirt, { color: 0x9a948a, envMapIntensity: 0.3 }), 'gravel', 2.5), 'gravel', 0);
  if (paint.length) {
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), paint.length);
    paint.forEach((d, i) => { M4.compose(V3.set(d[0], d[1], d[2]), Q.setFromAxisAngle(UP, d[5]), S3.set(d[3], 1, d[4])); im.setMatrixAt(i, M4); im.setColorAt(i, COL.set(d[6]).multiplyScalar(0.6 + hash(d[0] * 0.3 + d[2]) * 0.2)); });
    im.receiveShadow = true; im.frustumCulled = false; im.name = 'city2:paint'; im.userData.noProbe = true; level.root.add(im);
  }
  // procedural buildings: one instanced draw
  const facAll = fac, facArr = await facadeArrays();   // [cityv2] the wall-finish texture arrays (city_facade.js)
  if (facArr) level.updaters.push((dt, t) => facadeTick(t));
  // (two meshes: the blocks near the route, which the car's reflection probe sees, and the rest, which it does not)
  for (const [fac, far] of [[facAll.filter((f) => G.dist(f[0], f[2]) < 300), false], [facAll.filter((f) => G.dist(f[0], f[2]) >= 300), true]]) if (fac.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1), n = fac.length, aB = new Float32Array(n * 4), aC = new Float32Array(n * 3), aG = new Float32Array(n * 4);
    const im = new THREE.InstancedMesh(geo, facArr ? facadeMaterial2(facArr, far) : facadeMaterial(), n);   // [cityv2]
    fac.forEach((f, i) => {
      M4.compose(V3.set(f[0], f[1] + f[4] / 2, f[2]), Q.setFromAxisAngle(UP, f[6]), S3.set(f[3], f[4], f[5])); im.setMatrixAt(i, M4);
      aB.set([f[7], (f[8] * 0.137) % 97, f[9], f[10]], i * 4); COL.set(f[11]).convertSRGBToLinear(); aC.set([COL.r, COL.g, COL.b], i * 3); aG.set([f[12], f[13], f[14], f[15]], i * 4);
    });
    geo.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4)); geo.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 3)); geo.setAttribute('aG', new THREE.InstancedBufferAttribute(aG, 4));
    im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; im.name = 'city2:buildings' + (far ? '-far' : ''); im.userData.noProbe = far; level.root.add(im);
  }
  if (dishes.length) {   // [cityv2] satellite dishes: a shallow bowl on a short mast, tilted up toward the southern sky (one draw)
    const bowl = new THREE.SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, 0.55).rotateX(-Math.PI / 2 + 0.6).translate(0, 0.9, 0);
    const mast = new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4, 1, true).translate(0, 0.45, 0).scale(1 / 0.6, 1, 1 / 0.6);
    const im = new THREE.InstancedMesh(mergeGeos([bowl, mast]), new THREE.MeshStandardMaterial({ color: 0xcfcfca, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide, emissive: 0x141418 }), dishes.length);
    dishes.forEach((b, i) => { M4.compose(V3.set(b[0], b[1], b[2]), Q.setFromAxisAngle(UP, b[3]), S3.set(b[4], 0.6, b[4])); im.setMatrixAt(i, M4); });
    im.frustumCulled = false; im.name = 'city2:dishes'; im.userData.noProbe = true; level.root.add(im); stats.dishes = dishes.length;
  }
  if (steel.length) {   // [cityv2] fire escapes: one instanced draw of black-painted steel
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.55, metalness: 0.6, envMapIntensity: 0.5 }), steel.length), E3 = new THREE.Euler();
    steel.forEach((b, i) => { E3.set(0, b[6], b[7], 'YXZ'); M4.compose(V3.set(b[0], b[1], b[2]), Q.setFromEuler(E3), S3.set(b[3], b[4], b[5])); im.setMatrixAt(i, M4); });
    im.frustumCulled = false; im.name = 'city2:fire_escapes'; im.userData.noProbe = true; level.root.add(im);
  }
  if (blades.length && typeof document !== 'undefined') bladeSigns(level, blades);
  stats.billboards = rooftopBillboards(level, boards);
  if (roofBox.length) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.2, envMapIntensity: 0.4, emissive: 0x15141a }), roofBox.length);   // [cityv2] a faint city-glow fill (pure black otherwise)
    roofBox.forEach((b, i) => { M4.compose(V3.set(b[0], b[1], b[2]), Q.setFromAxisAngle(UP, b[6]), S3.set(b[3], b[4], b[5])); im.setMatrixAt(i, M4); im.setColorAt(i, COL.set(b[7])); });
    im.frustumCulled = false; im.name = 'city2:roofplant'; im.userData.noProbe = true; level.root.add(im);
  }
  if (tanks.length) {   // wooden water tanks on steel legs (the 1920s blocks)
    const g1 = new THREE.CylinderGeometry(1, 1, 1, 14, 1).translate(0, 0.5, 0), g2 = new THREE.ConeGeometry(1.08, 0.5, 14).translate(0, 1.25, 0);
    const geo = mergeGeos([g1, g2]);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.9 }), tanks.length);
    const legs = [];
    tanks.forEach((t, i) => { M4.compose(V3.set(t[0], t[1] + 2.6, t[2]), Q.identity(), S3.set(t[3], t[4], t[3])); im.setMatrixAt(i, M4); for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) legs.push([t[0] + p * t[3] * 0.62, t[1] + 1.3, t[2] + q * t[3] * 0.62, 0.16, 2.6, 0.16, 0, 0x3a3a3c]); });
    im.frustumCulled = false; im.name = 'city2:tanks'; im.userData.noProbe = true; level.root.add(im);
    if (legs.length) { const il = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.7, metalness: 0.5 }), legs.length); legs.forEach((b, i) => { M4.compose(V3.set(b[0], b[1], b[2]), Q.identity(), S3.set(b[3], b[4], b[5])); il.setMatrixAt(i, M4); }); il.frustumCulled = false; il.name = 'city2:tanklegs'; level.root.add(il); }
  }
  if (heli.length && typeof document !== 'undefined') {   // helipads: a painted H in a circle on a dark pad
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#2a2c2e'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#d8d8d0'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#d8d8d0'; g.fillRect(84, 64, 22, 128); g.fillRect(150, 64, 22, 128); g.fillRect(84, 117, 88, 22);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.3, 1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), heli.length);
    heli.forEach((h, i) => { M4.compose(V3.set(h[0], h[1], h[2]), Q.setFromAxisAngle(UP, h[4]), S3.set(h[3], 1, h[3])); im.setMatrixAt(i, M4); });
    im.frustumCulled = false; im.name = 'city2:helipads'; level.root.add(im);
  }
  // street-light heads, windows of the far towers' aviation lights, freeway traffic: one point sprite each (one draw)
  if (dots.length) {
    const n = dots.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), blink = new Float32Array(n);
    dots.forEach((d, i) => { pos.set([d[0], d[1], d[2]], i * 3); COL.set(d[3]); col.set([COL.r, COL.g, COL.b], i * 3); sz[i] = d[4]; blink[i] = d[5] ? hash(i * 1.3) * 6.28 : -1; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSz', new THREE.BufferAttribute(sz, 1)); g.setAttribute('aBl', new THREE.BufferAttribute(blink, 1));
    const U = { uT: { value: 0 }, uScale: { value: 600 }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: `attribute vec3 aCol; attribute float aSz; attribute float aBl; uniform float uT, uScale; varying vec3 vC; varying float vF;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z; float b = aBl < 0.0 ? 1.0 : step(0.55, fract(uT * 0.5 + aBl / 6.28));
          vC = aCol * b * 2.2; vF = exp(-d * 0.0009); gl_PointSize = clamp(aSz * uScale / d, 1.6, 26.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vF; void main(){ vec2 p = gl_PointCoord - 0.5; float r = dot(p, p) * 4.0; float a = exp(-r * 4.0) + 0.6 * exp(-r * 18.0); if (a < 0.01) discard; gl_FragColor = vec4(vC * a * (0.35 + 0.65 * vF), 1.0); }` });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 3; pts.name = 'city2:dots'; level.root.add(pts);
    level.updaters.push((dt, t, cam) => { U.uT.value = t || 0; });
  }
  // dead ends: a Type III barricade across each street that stops at the route's street wall
  for (const b of barricades) { const [x, y, z, yaw] = b; put('st_barricade', x, y, z, yaw + Math.PI / 2); for (const o of [-3, 3]) put('cone_plain', x + Math.sin(yaw) * o, y, z + Math.cos(yaw) * o, o); }
  // grass tufts on the lawns near the route (the user's photo grass cards: crossed cards, one instanced draw)
  if (A && A.loadGrassCards && grassI.length) {
    const tex2 = await A.loadGrassCards();
    if (tex2) {
      const Cc = A.GRASS_CARDS, cards = [Cc.strip_a, Cc.strip_b, Cc.strip_c, Cc.clump_a, Cc.clump_b, Cc.weed_a, Cc.weed_b], pos = [], uvs = [], nrm = [], idx = [];
      for (let k = 0; k < 3; k++) {   // one tuft: three cards crossed
        const c = cards[k === 2 ? 3 : k], h = c.height * 1.1, w = h * c.aspect * 0.6, a = k * Math.PI / 3, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, b = pos.length / 3;
        for (const [x, y, z, u, v] of [[-dx, -0.02, -dz, c.uv[0], c.uv[1]], [dx, -0.02, dz, c.uv[2], c.uv[1]], [dx, h, dz, c.uv[2], c.uv[3]], [-dx, h, -dz, c.uv[0], c.uv[3]]]) { pos.push(x, y, z); uvs.push(u, v); nrm.push(0, 1, 0); }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); tg.setIndex(idx);
      const tufts = [];
      for (const p of grassI) { if (G.dist(p[0], p[2]) > 240) continue; const n = Math.min(60, Math.floor(p[3] * p[5] * 0.08)); for (let k = 0; k < n; k++) { const fu = (hash(p[0] + k * 1.7) - 0.5) * (p[3] - 0.6), fv = (hash(p[2] + k * 2.9) - 0.5) * (p[5] - 0.6); tufts.push([p[0] + G.a[0] * fu + G.b[0] * fv, p[1], p[2] + G.a[1] * fu + G.b[1] * fv, hash(k + p[0]) * 6.28, 0.8 + hash(k * 3.1 + p[2]) * 0.7]); } if (tufts.length > 6000) break; }
      if (tufts.length) {
        const im = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ map: tex2, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, color: 0x9aa878 }), tufts.length);
        tufts.forEach((t, i) => { M4.compose(V3.set(t[0], t[1], t[2]), Q.setFromAxisAngle(UP, t[3]), S3.setScalar(t[4])); im.setMatrixAt(i, M4); });
        im.frustumCulled = false; im.castShadow = false; im.name = 'city2:grasstufts'; im.userData.noProbe = true; level.root.add(im); stats.tufts = tufts.length;
      }
    }
  }
  // the hill's terraces (board-formed concrete walls) and the planted lid over the tunnel
  const Tcw = await tex('concrete_wall');
  const hillM = worldUV(pbr(Tcw, { color: 0x6e6a64, envMapIntensity: 0.3 }), 'hill', 3);
  if (!ENV3_OFF) {   // [env3] the terrace walls were blank grey boxes: a real cast-in-place retaining wall has a lighter coping, form-tie
    // holes in a grid, board-form lifts, weep holes with rust and lime running down from them, dark rain streaks hanging from the
    // coping and from the soil above, and grime splashed up from the ground
    const ob = hillM.onBeforeCompile;
    hillM.onBeforeCompile = (sh, r) => {
      ob(sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHw; varying vec3 vHn; varying vec2 vHt;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          { vec4 hw = modelMatrix * instanceMatrix * vec4(position, 1.0); vHw = hw.xyz; vHn = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
            vec4 t0 = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0), b0 = modelMatrix * instanceMatrix * vec4(0.0, -1.0, 0.0, 1.0); vHt = vec2(t0.y, b0.y); }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vHw; varying vec3 vHn; varying vec2 vHt;
          float hwH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
          float hwN(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(hwH(i), hwH(i+vec2(1,0)), f.x), mix(hwH(i+vec2(0,1)), hwH(i+vec2(1,1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          if (abs(vHn.y) < 0.5) {
            vec2 hz = normalize(vHn.xz); float u = dot(vHw.xz, vec2(-hz.y, hz.x)), dT = vHt.x - vHw.y, dB = vHw.y - vHt.y;
            float fw = fwidth(u) + fwidth(vHw.y);
            float cap = 1.0 - smoothstep(0.32, 0.36, dT);                                                         // the coping
            float lift = 1.0 - smoothstep(0.0, 0.012 + fw, abs(fract(dB / 1.22) - 0.5) * 1.22 - 0.6);              // form lifts every 1.22 m
            vec2 tg = vec2(u / 0.61, dB / 0.61 + 0.5); vec2 tf = abs(fract(tg) - 0.5) * 0.61;
            float tie = (1.0 - smoothstep(0.012, 0.02 + fw, length(tf))) * step(0.5, dT);                          // form-tie holes
            float wx = abs(fract(u / 3.05 + 0.3) - 0.5) * 3.05, wy = dB - 0.45;
            float weep = (1.0 - smoothstep(0.045, 0.055 + fw, max(wx, abs(wy)))) * step(1.6, vHt.x - vHt.y);       // weep holes 0.45 m up, every 3 m
            float run = (1.0 - smoothstep(0.03, 0.1, wx)) * step(wy, 0.0) * smoothstep(-1.6, 0.0, wy) * step(1.6, vHt.x - vHt.y) * (0.5 + 0.5 * hwN(vec2(u * 9.0, dB * 3.0)));
            float st = hwN(vec2(u * 1.7, dT * 0.09)) * 0.65 + hwN(vec2(u * 5.3, dT * 0.25)) * 0.35;               // rain streaks off the coping
            float streak = smoothstep(0.52, 0.8, st) * (1.0 - smoothstep(0.4, 2.0 + 3.0 * hwN(vec2(u * 0.7, 3.1)), dT - 0.36)) * (1.0 - cap);
            float soil = (1.0 - smoothstep(0.0, 1.4, dT - 0.36)) * (1.0 - cap) * (0.5 + 0.5 * hwN(vec2(u * 2.3, dT * 4.0)));
            float splash = (1.0 - smoothstep(0.0, 0.9 + 0.5 * hwN(vec2(u * 0.9, 7.0)), dB)) * (0.6 + 0.4 * hwN(vec2(u * 6.0, dB * 8.0)));
            float tone = 0.86 + 0.28 * hwN(vec2(u * 0.11, vHw.y * 0.05 + 2.0));                                    // pour to pour
            vec3 c = diffuseColor.rgb * tone;
            c = mix(c, c * 1.28 + 0.02, cap);
            c *= 1.0 - 0.22 * lift - 0.65 * tie;
            c *= 1.0 - 0.35 * streak - 0.3 * soil * vec3(1.0, 0.95, 0.9) - 0.3 * splash;
            c = mix(c, vec3(0.03), weep);
            c = mix(c, mix(vec3(0.42, 0.25, 0.12), vec3(0.75, 0.74, 0.7), step(0.5, hwH(vec2(floor(u / 3.05 + 0.8), 3.0)))) * 0.55, run * 0.55);
            diffuseColor.rgb = c;
          }`);
    };
    hillM.customProgramCacheKey = () => 'city2-hill-env3';
  }
  slabs(hillI, hillM, 'hill', 1);
  const sweep = (rows, mat, name) => {   // rows: [[x, y, z, u, v] per profile point] per sample, consecutive rows joined
    const pos = [], uv = [], idx = []; let n0 = -1;
    for (const row of rows) { if (!row) { n0 = -1; continue; } const b = pos.length / 3; for (const p of row) { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); } if (n0 >= 0) for (let k = 0; k < row.length - 1; k++) { const a0 = n0 + k, a1 = a0 + 1, c0 = b + k, c1 = c0 + 1; idx.push(a0, c0, a1, a1, c0, c1); } n0 = b; }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; m.name = 'city2:' + name; level.root.add(m); return m;
  };
  const Pt = (i, t) => { const h = tr.head[i]; return [tr.px[i] - Math.cos(h) * t, tr.pz[i] + Math.sin(h) * t]; };
  const plainUV = (T, o) => { const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, ...o }); if (T) { m.map = T.map; m.normalMap = T.normalMap; m.roughnessMap = T.armMap; } return m; };
  if (lid.length) {
    const rows = []; for (const i of lid) { const e = road.rw[i] + 0.3 + WK + 3.6, y = tr.py[i] + H_T + 1.3 + 0.32, s = i * ds; rows.push([-e, -e * 0.5, 0, e * 0.5, e].map((t) => { const [x, z] = Pt(i, t); return [x, y, z, t / 3, s / 3]; })); }
    sweep(rows, plainUV(Tgr, { color: 0x7e9068 }), 'tunnel-lid');
  }
  // the on-ramp on retained fill: concrete walls down both sides from the parapet to the street, a paved apron at their foot.
  // [cjump] The wall stands right under the parapet (road.js's concrete barrier at rw + 0.3, 0.64 m deep), so the barrier is
  // its coping: one clean edge. (It was 4.4 m out behind a grass verge and rose 1.05 m above the road: from the car its top ran
  // as a second wall line just over the barrier's.) The deck edge between the asphalt and the barrier is a flat concrete strip
  // (the road mesh's skirt dropped 0.45 m there: a dark slot under the barrier's foot).
  const BW = 0.62;   // barrier depth at its foot, less 2 cm: the wall face sits just inside the barrier's outer face
  {
    const walls = [], edge = [], foot = [];
    for (let i = road.iMin; i <= road.iMax; i++) {
      if (G.kind(i * ds) !== 'ramp') { walls.push(null, null); edge.push(null, null); foot.push(null, null); continue; }
      const s = i * ds, rw = road.rw[i], e = rw + 0.3, y = tr.py[i] + road.lift[i];
      for (const sd of [-1, 1]) {
        const [wx, wz] = Pt(i, sd * (e + BW)), [fx, fz] = Pt(i, sd * (e + 7.6)), gy = G.ground(wx, wz);
        walls.push([[wx, y + 0.004, wz, s / 3, (y + 0.004) / 3], [wx, gy - 0.5, wz, s / 3, (gy - 0.5) / 3]]);
        const [vx, vz] = Pt(i, sd * rw); edge.push([[vx, y + 0.004, vz, s / 3, 0], [wx, y + 0.004, wz, s / 3, (0.3 + BW) / 3]]);
        foot.push([[wx, gy + CURB - 0.01, wz, s / 2.4, 0], [fx, gy + CURB - 0.01, fz, s / 2.4, (7.6 - BW) / 2.4]]);
      }
    }
    const both = (list) => [...list.filter((_, j) => j % 2 === 0), null, ...list.filter((_, j) => j % 2 === 1)];   // both sides in one mesh
    sweep(both(walls), plainUV(Tcw, { color: 0xa8a49a }), 'ramp-wall'); sweep(both(edge), plainUV(Tcw, { color: 0x86827a }), 'ramp-deck-edge'); sweep(both(foot), plainUV(Tsw, { color: 0xb2aea6 }), 'ramp-foot');
  }
  // the viaduct and the curve off it: a concrete deck with fascia beams under the road, bents (columns and a cap) every 30 m
  {
    const soffit = [], fascia = [[], []], bents = [], edge = [[], []];
    for (let i = road.iMin; i <= road.iMax; i++) {
      const s = i * ds; if (G.kind(s) !== 'bridge' || road.inHole(s)) { soffit.push(null); fascia[0].push(null); fascia[1].push(null); edge[0].push(null); edge[1].push(null); continue; }   // [cjump] no deck across the Broken Joint's gap
      const e = road.rw[i] + 0.3 + 0.7, y = tr.py[i] + road.lift[i];
      // [cjump] the deck between the asphalt and the parapet: a flat concrete strip out to the fascia (no slot under the barrier)
      for (const [k, sd] of [[0, -1], [1, 1]]) { const [x0, z0] = Pt(i, sd * road.rw[i]), [x1, z1] = Pt(i, sd * (e - 0.28)); edge[k].push([[x0, y + 0.004, z0, s / 3, 0], [x1, y + 0.004, z1, s / 3, 0.72 / 3]]); }
      soffit.push([-e, e].map((t) => { const [x, z] = Pt(i, t); return [x, y - 1.7, z, t / 3, s / 3]; }));
      for (const [k, sd] of [[0, -1], [1, 1]]) { const [x, z] = Pt(i, sd * e), [x2, z2] = Pt(i, sd * (e - 0.3)); fascia[k].push([[x2, y + 0.06, z2, s / 3, 0], [x, y + 0.06, z, s / 3, 0.1], [x, y - 1.7, z, s / 3, 0.7]]); }
      if (Math.round(s) % 30 === 0 && !road.inHole(s)) { const [cx, cz] = Pt(i, 0), gy = G.ground(cx, cz); bents.push([cx, y - 2.3, cz, 2 * e - 1, 1.2, 1.8, tr.head[i]]); for (const sd of [-1, 1]) { const [px, pz] = Pt(i, sd * (e - 2.2)); bents.push([px, (y - 2.3 + gy) / 2, pz, 1.4, y - 2.3 - gy, 1.4, tr.head[i]]); } }
    }
    const cm = plainUV(Tcw, { color: 0x9a968e }); sweep(soffit, cm, 'viaduct-soffit'); sweep([...fascia[0], null, ...fascia[1]], cm, 'viaduct-fascia'); sweep([...edge[0], null, ...edge[1]], plainUV(Tcw, { color: 0x86827a }), 'viaduct-deck-edge');
    if (tr.jump) { try { stats.jump = dressBridgeJump(level, { concrete: Tcw, rail: level.def.road.railOffset ?? 0.3, ground: G.ground }); } catch (e) { console.warn('[cjump] broken joint', e); } }   // [cjump] the torn deck faces, rebar, debris (city_jump.js)
    if (bents.length) { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), cm, bents.length); bents.forEach((b, i) => { M4.compose(V3.set(b[0], b[1], b[2]), Q.setFromAxisAngle(UP, b[6]), S3.set(b[3], b[4], b[5])); im.setMatrixAt(i, M4); }); im.frustumCulled = false; im.name = 'city2:viaduct-bents'; level.root.add(im); }
  }
  // trees and parked cars: near / far bands round the camera (dress_kit.instProp), no shadows (night)
  const LODS = { palm_mex_tall: 'palm_mex_tall_lod', palm_cal: 'palm_cal_lod' };
  // [cjump] no tree on the route's own pavement: a district tree (a median palm where a boulevard meets the route, a park tree)
  // that lands within the paved width and its curb at the road's level is dropped (one palm stood in the middle of the road)
  { const q = {}; stats.treesOnRoad = []; for (const [k, l] of Object.entries(trees)) trees[k] = l.filter((t) => { tr.project(t[0], t[2], -1, q); const i = Math.max(0, Math.min(road.n - 1, Math.round(q.s / ds))); const yR = tr.py[i] + road.lift[i], on = q.d < road.rw[i] + 1.2 && Math.abs(t[1] - yR) < 5 || (q.d < road.rw[i] + 4 && t[1] < yR - 2 && t[1] > yR - 24); if (on) stats.treesOnRoad.push([k, Math.round(q.s - road.sStart), +q.d.toFixed(1)]); return !on; }); }   // [isl5] nor one on the street under a viaduct or the ramp whose crown comes up through the deck
  for (const [k, l] of Object.entries(trees)) if (l.length) await instProp(level, A, k, l, { chunk: 300, far: 280, lod: LODS[k], lodDist: LODS[k] ? 90 : 70, cast: false });
  for (const [k, l] of Object.entries(cars)) if (l.length) await instProp(level, A, k, l, { chunk: 300, far: 130, cast: false, paintOnly: /paint/i, lodDist: 40 });
  ctx.lampsNear = lampsNear;
  level.cityDistrict = { ...stats, facades: fac.length, roofplant: roofBox.length, dots: dots.length, pads: padsI.length, streetsPieces: streetsI.length, paint: paint.length, raster: [R.nu, R.nv], lines: [UL.length, VL.length] };
  if (typeof location !== 'undefined' && /[?&]dev\b/.test(location.search)) level.cityRaster = R;   // dev: dev/city2.js rasterPng()
  return R;
}

function mergeGeos(list) {
  const pos = [], nrm = [], idx = []; let base = 0;
  for (const g of list) { const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i++) { pos.push(p[i]); nrm.push(n[i]); } const ix = g.index ? g.index.array : [...Array(p.length / 3).keys()]; for (const i of ix) idx.push(i + base); base += p.length / 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); return g;
}

// [cityv2] the blade signs' geometry and atlas: 8 vertical names (hotels and made-up theatres), letters in neon tubes down a
// dark enamel panel inside a border of chaser bulbs; both faces of every sign in one merged mesh, the frames dark steel
const BLADES = [['HOTEL', '#ff3a2a'], ['BIJOU', '#ffd23a'], ['CAMEO', '#40e0ff'], ['LYRIC', '#ff4fd8'], ['VOGUE', '#ffffff'], ['HOTEL', '#7dff6a'], ['MONARCH', '#ffb030'], ['EMBASSY', '#ff3a2a']];
function bladeSigns(level, list) {
  const CW = 128, CH = 1024, c = document.createElement('canvas'); c.width = CW * BLADES.length; c.height = CH; const g = c.getContext('2d');
  BLADES.forEach(([name, col], i) => {
    const x0 = i * CW; g.fillStyle = '#120a08'; g.fillRect(x0, 0, CW, CH); g.strokeStyle = '#3a2418'; g.lineWidth = 6; g.strokeRect(x0 + 8, 8, CW - 16, CH - 16);
    for (let y = 24; y < CH - 16; y += 26) for (const bx of [x0 + 18, x0 + CW - 18]) { g.fillStyle = '#ffe6a0'; g.shadowColor = '#ffb040'; g.shadowBlur = 8; g.beginPath(); g.arc(bx, y, 5, 0, Math.PI * 2); g.fill(); }
    g.shadowBlur = 0; const n = name.length, step = (CH - 120) / n, fs = Math.min(96, step * 0.82);
    g.font = `900 ${fs}px "Arial Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < n; k++) { const cy = 60 + step * (k + 0.5); g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 18; g.lineWidth = 7; g.strokeText(name[k], x0 + CW / 2, cy); g.shadowBlur = 0; g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.strokeText(name[k], x0 + CW / 2, cy); }
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const pos = [], uv = [], idx = [], ep = [], ei = [];
  const slab = (pts) => { const k = ep.length / 3; for (const p of pts) ep.push(...p); for (const [a, b, c2, d] of [[0, 2, 4, 6], [1, 7, 5, 3], [0, 1, 3, 2], [4, 5, 7, 6], [2, 3, 5, 4], [6, 7, 1, 0]]) ei.push(k + a, k + b, k + c2, k + a, k + c2, k + d); };
  for (const b of list) {
    const ax = Math.cos(b.yaw), az = -Math.sin(b.yaw), nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), W = 1.3, T = 0.22, u0 = b.k / BLADES.length, u1 = (b.k + 1) / BLADES.length;
    // the sign stands out from the wall along the front's normal (n); its two faces look along the street (+-a)
    const P = (dn, dy, da) => [b.x + nx * dn + ax * da, b.y + dy, b.z + nz * dn + az * da];
    for (const sd of [-1, 1]) {
      const k = pos.length / 3, q = sd > 0 ? [P(-W / 2, -b.h / 2, T / 2), P(W / 2, -b.h / 2, T / 2), P(W / 2, b.h / 2, T / 2), P(-W / 2, b.h / 2, T / 2)] : [P(W / 2, -b.h / 2, -T / 2), P(-W / 2, -b.h / 2, -T / 2), P(-W / 2, b.h / 2, -T / 2), P(W / 2, b.h / 2, -T / 2)];
      for (const p of q) pos.push(...p); uv.push(u0, 0, u1, 0, u1, 1, u0, 1); idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    const box = (n0, n1, y0, y1, a) => slab([P(n0, y0, -a), P(n0, y0, a), P(n1, y0, -a), P(n1, y0, a), P(n1, y1, -a), P(n1, y1, a), P(n0, y1, -a), P(n0, y1, a)]);
    box(-W / 2 - 0.06, W / 2 + 0.06, -b.h / 2 - 0.12, b.h / 2 + 0.12, T * 0.47);                 // the sign's steel case
    for (const yy of [b.h * 0.32, -b.h * 0.32]) box(-W / 2 - 0.95, -W / 2, yy - 0.06, yy + 0.06, 0.05);   // two struts back to the wall
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2.2, 2.2, 2.2), toneMapped: false, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.name = 'city2:blades'; m.frustumCulled = false; m.renderOrder = 3; level.root.add(m);
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); eg.setIndex(ei); eg.computeVertexNormals();
  const em = new THREE.Mesh(eg, new THREE.MeshStandardMaterial({ color: 0x18120e, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide })); em.name = 'city2:blade_frames'; em.frustumCulled = false; level.root.add(em);
  level.cityBlades = list.length; level.cityBladeList = list;
}
