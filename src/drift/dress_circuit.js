// SKYREACH CIRCUIT: the furniture of a permanent Grand Prix venue. [nat]
// Everything is derived from the road (start line, the straight it sits on, the corner list, widths), so it follows the layout
// whenever the track is redesigned: nothing here is placed at a hard-coded distance.
// Pit building with garages, pit wall and apron, timing tower and scoring pylon, a roofed main grandstand and bleachers at the
// hairpins and the Carousel, debris fencing on posts behind the tire walls, marshal posts, advertising hoardings and two
// bridges carrying the user's banner art (public/drift/art/banner_1..6.jpg), gravel traps on the outside of the corners,
// braking boards, flag poles, light masts and a paddock. The library has none of this, so it is modelled here from boxes
// and quads in track coordinates and textured with the photo sets (concrete, steel, corrugated sheet, gravel); everything
// is merged into one mesh per material (about 20 draws for the whole venue).
import * as THREE from 'three';
import { makeInside } from './dress_util.js';
import { impactsFor } from './impacts.js';   // [coll]
import { farMountains } from './far_scenery.js';   // [gapC] real 3D ranges instead of the painted strip

const ART = (import.meta.env && import.meta.env.DEV ? '/' : './') + 'drift/art/';
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const ctex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// ---- tiny modelling kit: boxes and quads in a local frame (X along the track, Y up, Z to the right of the direction of travel)
class Kit {
  constructor() { this.m = new Map(); this.at(0, 0, 0, 0); }
  at(x, y, z, h) { this.ox = x; this.oy = y; this.oz = z; this.fx = Math.sin(h); this.fz = Math.cos(h); return this; }
  world() { this.ox = this.oy = this.oz = 0; this.fx = 1; this.fz = 0; return this; }          // points given directly in world coordinates
  buf(k) { let b = this.m.get(k); if (!b) this.m.set(k, b = { p: [], n: [], u: [], i: [] }); return b; }
  // [coll] vertex ranges emitted since mark(): a board that can be bent over in place (impacts.js, level.bendRanges)
  mark() { const o = {}; for (const [k, B] of this.m) o[k] = B.p.length / 3; return o; }
  since(mk) { const r = []; for (const [k, B] of this.m) { const a = mk[k] || 0, b = B.p.length / 3; if (b > a) r.push({ kit: this, k, a, b }); } return r; }
  quad(k, a, b, c, d, uv) {            // corners counter-clockwise seen from the front, a -> b is left to right, a -> d is up
    const B = this.buf(k), o = B.p.length / 3, rx = -this.fz, rz = this.fx;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    [a, b, c, d].forEach((p, j) => { B.p.push(this.ox + this.fx * p[0] + rx * p[2], this.oy + p[1], this.oz + this.fz * p[0] + rz * p[2]); B.n.push(this.fx * nx + rx * nz, ny, this.fz * nx + rz * nz); B.u.push(uv[j][0], uv[j][1]); });
    B.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  // box from (x0, y0, z0) with size (sx, sy, sz); t = metres per texture repeat; skip: string of faces to leave out ('b' bottom by default)
  box(k, x0, y0, z0, sx, sy, sz, t = 3, skip = 'b') {
    const x1 = x0 + sx, y1 = y0 + sy, z1 = z0 + sz, U = (p, q) => [p / t, q / t];
    if (!skip.includes('+x')) this.quad(k, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [U(-z1, y0), U(-z0, y0), U(-z0, y1), U(-z1, y1)]);
    if (!skip.includes('-x')) this.quad(k, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [U(z0, y0), U(z1, y0), U(z1, y1), U(z0, y1)]);
    if (!skip.includes('+z')) this.quad(k, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [U(x0, y0), U(x1, y0), U(x1, y1), U(x0, y1)]);
    if (!skip.includes('-z')) this.quad(k, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [U(-x1, y0), U(-x0, y0), U(-x0, y1), U(-x1, y1)]);
    if (!skip.includes('t')) this.quad(k, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [U(x0, z1), U(x1, z1), U(x1, z0), U(x0, z0)]);
    if (!skip.includes('b')) this.quad(k, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [U(x0, z0), U(x1, z0), U(x1, z1), U(x0, z1)]);
  }
  // upright picture panel: face '+z' | '-z' | '+x' | '-x', centred on (cx, cz), bottom at y0; uv 0..1 (or rep across)
  panel(k, face, cx, y0, cz, w, h, rep = 1) {
    const uv = [[0, 0], [rep, 0], [rep, 1], [0, 1]], y1 = y0 + h, a = w / 2;
    if (face === '+z') this.quad(k, [cx - a, y0, cz], [cx + a, y0, cz], [cx + a, y1, cz], [cx - a, y1, cz], uv);
    else if (face === '-z') this.quad(k, [cx + a, y0, cz], [cx - a, y0, cz], [cx - a, y1, cz], [cx + a, y1, cz], uv);
    else if (face === '+x') this.quad(k, [cx, y0, cz + a], [cx, y0, cz - a], [cx, y1, cz - a], [cx, y1, cz + a], uv);
    else this.quad(k, [cx, y0, cz - a], [cx, y0, cz + a], [cx, y1, cz + a], [cx, y1, cz - a], uv);
  }
  meshes(mats, group) {
    let tris = 0;
    for (const [k, B] of this.m) {
      if (!B.i.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
      g.setIndex(B.i); g.computeBoundingSphere();
      const mat = mats[k] || mats.conc, m = new THREE.Mesh(g, mat); m.name = 'circuit:' + k; (this.meshOf || (this.meshOf = {}))[k] = m;   // [coll]
      m.castShadow = !mat.transparent && !mat.userData.flat; m.receiveShadow = true; group.add(m); tris += B.i.length / 3;
    }
    return tris;
  }
}

export async function dressCircuit(level, A, put, at, rng, ctx = {}) {
  const { track: tr, terrain, road, def } = level, ds = tr.ds, s0 = tr.s0, s1 = tr.s1, LAP = s1 - s0;
  const railOff = def.road.railOffset ?? 6, clearance = ctx.clearance || (() => Infinity);
  // [outback] the barrier's own offset at s (road.ro: Mount Koora's walls close to the tarmac across the top); ctx.skip(s): no
  // grandstand, marshal post, board or camera tower at s (the walled section, cut into the hill)
  const roAt = (s) => (road.ro ? road.ro[Math.max(0, Math.min(road.ro.length - 1, Math.round(s / ds)))] : railOff), skip = ctx.skip || (() => false);
  const rw = (s) => tr.val('rw', s), wrap = (s) => s0 + ((((s - s0) % LAP) + LAP) % LAP), H = (x, z) => terrain.height(x, z);
  const P = (s, t) => { const p = at(wrap(s), t); p.y = H(p.x, p.z); return p; };
  const K = new Kit(), solids = level.solids;
  // between the road edge and the barrier the ground is the road's own graded, banked shoulder, not the terrain underneath it
  const RS = (s, t) => { const p = at(wrap(s), t), g = H(p.x, p.z); let y = g; try { const q = road.surface(p.x, p.z, wrap(s)); if (q && Number.isFinite(q.y)) y = Math.max(g, q.y); } catch (e) { /* terrain height */ } p.y = y; return p; };

  // ------------------------------------------------------------------ materials
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, ...o });
  const set = async (name, o = {}) => { try { const m = await A.texMaterial(name, { repeat: 1, ...o }); if (m) return m; } catch (e) { /* flat fallback */ } return std({ color: 0x8a8a88 }); };
  const [conc, wall, steel, dark, sheet, gravel, apron] = await Promise.all([set('concrete'), set('concrete_wall'), set('metal_rail'), set('deck'), set('container', { color: new THREE.Color(0.62, 0.64, 0.66) }), set('gravel'), set('asphalt_worn')]);
  gravel.polygonOffset = apron.polygonOffset = true; gravel.polygonOffsetFactor = apron.polygonOffsetFactor = -2; gravel.polygonOffsetUnits = apron.polygonOffsetUnits = -2; gravel.userData.flat = apron.userData.flat = true;
  const banners = [];
  if (ctx.banners) banners.push(...ctx.banners);   // [outback] the map's own boards (no sponsor logos)
  else for (let i = 1; i <= 6; i++) { const t = new THREE.TextureLoader().load(ART + 'banner_' + i + '.jpg'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; banners.push(std({ map: t, roughness: 0.55 })); }
  // seats: rows of moulded plastic shells seen from the front and from above
  const [sc, sg] = cv(256, 64); sg.fillStyle = '#3a3d42'; sg.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 8; i++) { sg.fillStyle = ['#1d4f9e', '#1d4f9e', '#c8ccd2', '#1d4f9e', '#b3202a', '#1d4f9e', '#1d4f9e', '#c8ccd2'][i]; sg.fillRect(i * 32 + 3, 8, 26, 50); sg.fillStyle = 'rgba(0,0,0,0.28)'; sg.fillRect(i * 32 + 3, 40, 26, 18); }
  const seat = std({ map: ctex(sc, true), roughness: 0.6 });
  const seatOf = (cols) => { const [c, g] = cv(256, 64); g.fillStyle = '#34373c'; g.fillRect(0, 0, 256, 64); for (let i = 0; i < 8; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(i * 32 + 3, 8, 26, 50); g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(i * 32 + 3, 40, 26, 18); } return std({ map: ctex(c, true), roughness: 0.6 }); };
  const seatBlocks = [seatOf(['#b3202a']), seatOf(['#e9e9e4']), seatOf(['#1d4f9e']), seatOf(['#e2b91c']), seatOf(['#1f8a4a'])];
  const TEAMS = [0xc8102e, 0x00a19c, 0x1e41ff, 0xff8000, 0x006f62, 0x0090ff, 0xb6babd, 0x2b4562, 0x52e252, 0xf58020];
  // chain-link mesh (blended: wire this thin would dissolve under alpha test)
  const [lc, lg] = cv(128, 128); lg.clearRect(0, 0, 128, 128); lg.strokeStyle = 'rgba(205,210,214,0.95)'; lg.lineWidth = 2.2;
  for (let i = -128; i < 256; i += 16) { lg.beginPath(); lg.moveTo(i, 0); lg.lineTo(i + 128, 128); lg.stroke(); lg.beginPath(); lg.moveTo(i + 128, 0); lg.lineTo(i, 128); lg.stroke(); }
  const link = new THREE.MeshStandardMaterial({ map: ctex(lc, true), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.7, opacity: 0.9 });
  const board = (txt, bg = '#f4f4f0', fg = '#111') => { const [c, g] = cv(128, 128); g.fillStyle = bg; g.fillRect(0, 0, 128, 128); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(5, 5, 118, 118); g.fillStyle = fg; g.font = '900 62px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 68); return std({ map: ctex(c), roughness: 0.5 }); };
  const [pc, pg] = cv(128, 512); pg.fillStyle = '#07080a'; pg.fillRect(0, 0, 128, 512); pg.font = '900 44px Arial, sans-serif'; pg.textAlign = 'center'; pg.textBaseline = 'middle';
  ['7', '23', '4', '88', '16', '31', '9', '55'].forEach((n, i) => { pg.fillStyle = i === 0 ? '#ffd23a' : '#f2f2f2'; pg.fillText(n, 78, 36 + i * 62); pg.fillStyle = '#ff5a2a'; pg.font = '700 24px Arial'; pg.fillText(String(i + 1), 22, 36 + i * 62); pg.font = '900 44px Arial, sans-serif'; });
  const pylonT = ctex(pc);
  const M = {
    conc, wall, steel, dark, sheet, gravel, apron, seat, link,
    white: std({ color: 0xe9e9e4, roughness: 0.6 }), red: std({ color: 0xb3202a, roughness: 0.55 }), orange: std({ color: 0xe8641a, roughness: 0.6 }), int: std({ color: 0x17181b, roughness: 0.9 }),
    glass: std({ color: 0x1b2a3a, roughness: 0.08, metalness: 0.9 }), door: std({ color: 0xc9ccd0, roughness: 0.45, metalness: 0.5 }), tent: std({ color: 0xf1f1ee, roughness: 0.8, side: THREE.DoubleSide }),
    pylon: std({ color: 0x111111, emissive: 0xffffff, emissiveMap: pylonT, emissiveIntensity: 1.6, map: pylonT }),
    b300: board('300'), b200: board('200'), b150: board('150'), b100: board('100'), b50: board('50'),   // [sign] 300 / 200 / 100 after the long straights
    flagY: std({ color: 0xf2c417, side: THREE.DoubleSide, roughness: 0.8 }), flagG: std({ color: 0x1f9d4a, side: THREE.DoubleSide, roughness: 0.8 }), flagR: std({ color: 0xc8202a, side: THREE.DoubleSide, roughness: 0.8 }), flagB: std({ color: 0x2456b8, side: THREE.DoubleSide, roughness: 0.8 }), flagW: std({ color: 0xf2f2f0, side: THREE.DoubleSide, roughness: 0.8 }),
  };
  // [sign] turn-number boards: one atlas of the numbers 1..24 (white on navy, TURN over the figure), each board picks its cell
  { const [c, g] = cv(1024, 512); g.fillStyle = '#16264a'; g.fillRect(0, 0, 1024, 512); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f4f4f0';
    for (let k = 0; k < 24; k++) { const x = (k % 8) * 128, y = Math.floor(k / 8) * 170; g.strokeStyle = '#f4f4f0'; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, 116, 158); g.font = '700 22px Arial, sans-serif'; g.fillText('TURN', x + 64, y + 30); g.font = '900 88px Arial, sans-serif'; g.fillText(String(k + 1), x + 64, y + 104); }
    M.turnNo = std({ map: ctex(c), roughness: 0.5 }); }
  banners.forEach((m, i) => { M['ban' + i] = m; });
  seatBlocks.forEach((m, i) => { M['seat' + i] = m; }); TEAMS.forEach((c, i) => { M['team' + i] = std({ color: c, roughness: 0.5 }); });
  M.tecR = std({ color: 0xc2161f, roughness: 0.42 }); M.tecW = std({ color: 0xecece8, roughness: 0.42 }); M.tecB = std({ color: 0x1d4f9e, roughness: 0.42 });
  M.lampOff = std({ color: 0x1a0606, roughness: 0.3 }); M.lampRed = std({ color: 0x400404, emissive: 0xff1408, emissiveIntensity: 9.0, roughness: 0.3 }); M.cam = std({ color: 0x2a2c30, roughness: 0.4, metalness: 0.5 });
  const ban = (i) => 'ban' + (((i % 6) + 6) % 6);
  // true when a footprint (local rect around a track position) keeps clear of every leg of the course
  const free = (s, t0, t1, half, need = railOff + 1.5) => { for (let ds2 = -half; ds2 <= half; ds2 += Math.max(6, half / 4)) for (const t of [t0, (t0 + t1) / 2, t1]) { const p = at(wrap(s + ds2), t); if (clearance(p.x, p.z, need + 20) < need) return false; } return true; };
  const built = {};

  // ------------------------------------------------------------------ pit straight: pit wall, apron, garages, tower, pylon
  // the start straight: walk both ways from the line while the road stays straight
  let sa = road.sLine, sb = road.sLine;
  while (sb - sa < LAP * 0.45 && Math.abs(tr.curvature(wrap(sa - 6))) < 0.0025) sa -= 6;
  while (sb - sa < LAP * 0.45 && Math.abs(tr.curvature(wrap(sb + 6))) < 0.0025) sb += 6;
  const Lst = sb - sa;
  let LbP = Math.max(60, Math.min(288, Math.floor((Lst - 24) / 12) * 12));                     // pit building: as long as the straight allows, in 12 m team units
  let sPit = (sa + sb) / 2, pitHalf = 0;
  // the track owner's pit lane (def.road.pit: side, from, to, taper in metres from the start of the lap; road.pitLane once it is built):
  // the garages line up with it and stay out of its entry and exit tapers
  const PD = def.road.pit && Number.isFinite(def.road.pit.from) && Number.isFinite(def.road.pit.to) ? def.road.pit : null, PL = road.pitLane || null;
  if (PD) {
    let cPit = s0 + (PD.from + PD.to) / 2; while (cPit - road.sLine > LAP / 2) cPit -= LAP; while (road.sLine - cPit > LAP / 2) cPit += LAP;
    pitHalf = (PD.to - PD.from) / 2;
    LbP = Math.max(60, Math.min(LbP, Math.floor((PD.to - PD.from - 2 * (PD.taper ?? 60) - 12) / 12) * 12));
    sPit = Math.max(sa + LbP / 2 + 6, Math.min(sb - LbP / 2 - 6, cPit));
  }
  const hP = tr.heading(wrap(sPit)), oP = P(sPit, 0), wT = rw(wrap(sPit)) + railOff;          // local frame on the straight, at the middle of the pit building
  const laneOut = PL ? (PL.outer ?? PL.tOuter ?? PL.tOut ?? PL.edge ?? (Number.isFinite(PL.offset) && Number.isFinite(PL.width) ? PL.offset + PL.width : null)) : null;   // far edge of their lane from the centre line, if they publish one
  const lapDist = (s, c) => { const d = ((((s - c) % LAP) + LAP) % LAP); return Math.min(d, LAP - d); };
  const inside = makeInside(tr), pIn = at(wrap(sPit), 30), side = inside(pIn.x, pIn.z) ? 1 : -1;    // infield side (the pits), found by testing a point 30 m to the right
  const pitOK = free(sPit, side * (wT + 2.2), side * (wT + 36), LbP / 2 + 6, railOff + 1.2);
  K.at(oP.x, oP.y, oP.z, hP);
  const Z = (z) => side * z, zb = (z0, w) => (side > 0 ? z0 : -z0 - w);                       // mirror helper: distances from the centre line toward the infield
  if (pitOK) {
    const z0 = wT + 1.3, zl = wT + 2.2, zg = Math.max(wT + 15.5, Number.isFinite(laneOut) ? Math.abs(laneOut) + 5 : 0), gd = 12, Lb = LbP, bays = Lb / 6, bw = 6, Lw = Lb + 18;
    if (!PL) {                                                                                 // no pit lane from the road yet: lay our own wall, apron and timing stands
      K.box('conc', -Lw / 2, -0.5, zb(z0, 0.3), Lw, 1.5, 0.3, 3);                                  // pit wall
      K.box('apron', -Lw / 2 - 4, -0.5, zb(zl, zg - zl), Lw + 8, 0.56, zg - zl, 4);                        // pit lane apron
      K.box('white', -Lw / 2, 0.062, zb(zl + 3.6, 0.15), Lw, 0.004, 0.15, 3, 'b+x-x+z-z');
      // pit wall: debris screen on top and a timing stand (canopied perch) per team
      for (let x = -Lw / 2; x <= Lw / 2; x += 4) K.box('steel', x - 0.03, 1.0, zb(z0 + 0.1, 0.06), 0.06, 1.6, 0.06, 1);
      K.panel('link', side > 0 ? '-z' : '+z', 0, 1.0, Z(z0 + 0.13), Lw, 1.6, Lw / 1.2);
      for (let b = 0; b < bays / 2; b++) { const x = -Lb / 2 + b * 12 + 4.5, tm = 'team' + (b % 10);
        for (const dx of [0, 3]) K.box('steel', x + dx - 0.04, 1.0, zb(z0 + 0.5, 0.08), 0.08, 1.7, 0.08, 1);
        K.box(tm, x - 0.3, 2.7, zb(z0 + 0.2, 1.6), 3.6, 0.1, 1.6, 2, ''); K.box('dark', x + 0.3, 1.0, zb(z0 + 0.45, 0.5), 2.4, 0.5, 0.5, 2); }         // pit lane line
    } else K.box('apron', -Lb / 2 - 4, -0.5, zb(zg - 6, 6), Lb + 8, 0.56, 6, 4);              // working apron in front of the garages, up to their lane
    // garages: pillars, header, dark interiors, every third door rolled down; hospitality level with glass and a balcony
    K.box('wall', -Lb / 2, -0.5, zb(zg + gd - 0.3, 0.3), Lb, 8.3, 0.3, 3);                    // back wall
    for (const x of [-Lb / 2, Lb / 2 - 0.3]) K.box('wall', x, -0.5, zb(zg, gd), 0.3, 8.3, gd, 3);
    K.box('int', -Lb / 2 + 0.3, 0.02, zb(zg + 4.5, 0.1), Lb - 0.6, 3.5, 0.1, 3, 'bt');        // interior shadow wall
    K.box('conc', -Lb / 2, 0.0, zb(zg, gd), Lb, 0.06, gd, 3, 'b+x-x+z-z');                    // garage floor
    for (let b = 0; b <= bays; b++) K.box('white', -Lb / 2 + b * bw - 0.25, 0, zb(zg, 0.5), 0.5, 3.5, 0.5, 3);
    for (let b = 0; b < bays; b++) K.panel('team' + ((b >> 1) % 10), side > 0 ? '-z' : '+z', -Lb / 2 + b * bw + bw / 2, 3.0, Z(zg - 0.03), bw - 0.6, 0.5);   // team colour band over each garage
    for (let b = 0; b < bays; b++) {
      const x = -Lb / 2 + b * bw;
      K.panel(ban(b >> 1), side > 0 ? '-z' : '+z', x + bw / 2, 3.55, Z(zg - 0.02), bw - 0.1, 0.6);   // sponsor fascia over each door
      if (b % 3 === 1) K.panel('door', side > 0 ? '-z' : '+z', x + bw / 2, 0, Z(zg + 0.2), bw - 0.5, 3.5);
      else K.box('int', x + 0.25, 0.02, zb(zg + 0.5, 4), 0.12, 3.4, 4, 3, 'bt');              // partition between bays
    }
    K.box('white', -Lb / 2, 3.5, zb(zg, gd), Lb, 0.75, gd, 3, 'b');                           // header beam / first floor slab
    K.box('conc', -Lb / 2, 4.05, zb(zg - 1.8, 1.8), Lb, 0.2, 1.8, 3, '');                     // balcony
    K.box('steel', -Lb / 2, 5.25, zb(zg - 1.8, 0.05), Lb, 0.05, 0.05, 1);
    for (let x = -Lb / 2; x <= Lb / 2; x += 3) K.box('steel', x - 0.03, 4.25, zb(zg - 1.8, 0.05), 0.05, 1.0, 0.05, 1);
    K.panel('glass', side > 0 ? '-z' : '+z', 0, 4.25, Z(zg + 0.05), Lb - 0.6, 3.1);
    for (let x = -Lb / 2; x <= Lb / 2; x += 3) K.box('dark', x - 0.05, 4.25, zb(zg, 0.12), 0.1, 3.1, 0.12, 2);
    K.box('sheet', -Lb / 2 - 0.6, 7.6, zb(zg - 2.6, gd + 3.2), Lb + 1.2, 0.3, gd + 3.2, 1.8, '');   // roof with overhang
    for (let x = -Lb / 2; x <= Lb / 2; x += 12) K.box('steel', x - 0.06, 4.25, zb(zg - 1.75, 0.12), 0.12, 3.35, 0.12, 1);
    // timing / race control tower at the end of the building, scoring pylon on the pit wall at the line
    const xt = Lb / 2 + 1;
    K.box('wall', xt, -0.5, zb(zg + 1, 9), 9, 21.5, 9, 3); K.box('white', xt - 0.6, 21, zb(zg + 0.4, 10.2), 10.2, 0.5, 10.2, 3, ''); K.box('steel', xt + 4.4, 21.5, zb(zg + 5.4, 0.2), 0.2, 6, 0.2, 1);
    for (const y of [8.6, 11.8, 15.0, 18.2]) { K.panel('glass', side > 0 ? '-z' : '+z', xt + 4.5, y, Z(zg + 0.96), 8.2, 2.3); K.panel('glass', '-x', xt - 0.04, y, Z(zg + 5.5), 8.2, 2.3); K.panel('glass', '+x', xt + 9.04, y, Z(zg + 5.5), 8.2, 2.3); }
    K.panel(ban(2), side > 0 ? '-z' : '+z', xt + 4.5, 4.3, Z(zg + 0.95), 8.2, 3.4);
    const xl = (road.sLine - sPit);                                                            // the start line in this frame
    K.box('dark', xl + 6, 0, zb(z0 + 0.5, 1.0), 1.5, 13, 1.0, 2); K.panel('pylon', side > 0 ? '-z' : '+z', xl + 6.75, 4.2, Z(z0 + 0.48), 1.3, 8.6); K.panel('pylon', '-x', xl + 5.98, 4.2, Z(z0 + 1.0), 0.9, 8.6);
    // flags along the roof edge
    ['flagR', 'flagW', 'flagB', 'flagY', 'flagG', 'flagW', 'flagR', 'flagB'].forEach((f, i) => { const x = -Lb / 2 + (i + 0.5) * Lb / 8, zf = Z(zg - 2.3); K.box('steel', x - 0.04, 7.9, zf - 0.04, 0.08, 5.2, 0.08, 1); K.quad(f, [x + 0.05, 11.6, zf], [x + 2.0, 11.45, zf + 0.25], [x + 2.0, 12.75, zf + 0.25], [x + 0.05, 12.9, zf], [[0, 0], [1, 0], [1, 1], [0, 1]]); });
    // paddock behind the garages: marquees, then containers, crates and tires from the prop library
    for (let i = 0; i < Math.floor(Lb / 20); i++) {
      const x = -Lb / 2 + 6 + i * 20, zt = zg + gd + 5, w = 9, d = 6;
      for (const [dx, dz] of [[0, 0], [w, 0], [0, d], [w, d]]) K.box('steel', x + dx - 0.04, 0, zb(zt + dz - 0.04, 0.08), 0.08, 2.6, 0.08, 1);
      const zA = Z(zt), zB = Z(zt + d), zM = Z(zt + d / 2);
      K.quad('tent', [x, 2.6, zA], [x + w, 2.6, zA], [x + w, 3.9, zM], [x, 3.9, zM], [[0, 0], [1, 0], [1, 1], [0, 1]]); K.quad('tent', [x + w, 2.6, zB], [x, 2.6, zB], [x, 3.9, zM], [x + w, 3.9, zM], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      K.quad(i % 2 ? 'flagR' : 'flagB', [x, 2.2, zA], [x + w, 2.2, zA], [x + w, 2.6, zA], [x, 2.6, zA], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    const props = [['container_a', 6.2], ['container_b', 6.2], ['container_a', 6.2], ['crate_stack', 2], ['tyre_stack', 1.2], ['container_b', 6.2], ['barrel', 1], ['pallet_stack', 1.6], ['container_a', 6.2], ['tyre_stack_tall', 1.2], ['generator', 4.6], ['container_b', 6.2]];
    let px = -Lb / 2 + 4;
    // paddock containers: the library's two real 20 ft boxes (container_20 red / container_20b blue) in their own paint, brightness only
    const C20 = A && A.propInfo && A.propInfo('container_20') && A.propInfo('container_20b'), PAINT = [[1, 1, 1], [0.93, 0.93, 0.93], [0.97, 0.97, 0.97], [0.9, 0.9, 0.9], [1.03, 1.03, 1.03]];
    for (let pi = 0; px < Lb / 2 - 8 && pi < 40; pi++) { const [name0, len] = props[pi % props.length], box = name0.startsWith('container') && C20, name = box ? (A.propInfo('container_q') ? ['container_20', 'container_20b', 'container_qg', 'container_qw', 'container_q', 'container_qb'][(pi * 7 + (name0 === 'container_b' ? 3 : 0)) % 6] : ((name0 === 'container_b') !== (pi % 24 >= 12) ? 'container_20b' : 'container_20')) : name0;   /* [assets] six real liveries */ const p = at(wrap(sPit + px + len / 2), side * (zg + gd + 16 + rng.next() * 3)); await put(name, wrap(sPit), p.x, p.z, hP + Math.PI / 2 + (rng.next() - 0.5) * 0.08, 1, { range: 700, clear: railOff + 6, rgb: box ? PAINT[pi % PAINT.length] : undefined }); px += len + 1.5 + rng.next() * 4; }
    built.pit = 1;
  }

  // ------------------------------------------------------------------ grandstands
  // seating rake on a concrete frame; roof = cantilevered sheet canopy on columns
  const stand = (s, sd, len, rows, roof, gap = 7) => {
    const t0 = rw(s) + railOff + gap, depth = rows * 0.85 + 2.5;
    if (skip(s) || !free(s, sd * (t0 + 0.5), sd * (t0 + depth), len / 2, Math.min(railOff + gap - 0.6, railOff + 3))) return false;
    const o = P(s, 0), zs = (z0, w) => (sd > 0 ? z0 : -z0 - w), fz = sd > 0 ? '-z' : '+z';
    K.at(o.x, o.y, o.z, tr.heading(wrap(s)));
    K.box('wall', -len / 2, -0.6, zs(t0, 0.25), len, 2.2, 0.25, 3);                           // front wall
    K.panel(ban(Math.floor(s / 37)), fz, 0, 0.25, sd * (t0 - 0.02), len - 1, 1.2, Math.max(1, Math.round(len / 9)));
    for (let r = 0; r < rows; r++) {
      const z = t0 + 0.25 + r * 0.85, y = 1.6 + r * 0.42;
      K.box('conc', -len / 2, -0.6, zs(z, 0.85), len, y + 0.6, 0.85, 3, 'b' + (r < rows - 1 ? (sd > 0 ? '+z' : '-z') : ''));
      const nb = Math.max(1, Math.round((len - 2) / 17.6)), wb = (len - 2) / nb;                // seat backs in colour blocks
      for (let b = 0; b < nb; b++) K.panel('seat' + ((b + (r > rows * 0.55 ? 1 : 0) + Math.floor(s / 90)) % 5), fz, -len / 2 + 1 + (b + 0.5) * wb, y, sd * (z + 0.46), wb - 0.5, 0.42, Math.round(wb / 4.4));
    }
    const zB = t0 + 0.25 + rows * 0.85, top = 1.6 + rows * 0.42;
    K.box('wall', -len / 2, -0.6, zs(zB, 0.3), len, top + (roof ? 5.4 : 1.7), 0.3, 3);        // back wall
    for (const x of [-len / 2 - 0.3, len / 2]) K.box('wall', x, -0.6, zs(t0, zB - t0 + 0.3), 0.3, 2.4, zB - t0 + 0.3, 3);
    if (roof) {
      for (let x = -len / 2; x <= len / 2 + 0.01; x += 10) { K.box('steel', x - 0.15, top, zs(zB - 0.6, 0.3), 0.3, 4.9, 0.3, 1); K.box('steel', x - 0.1, top + 4.6, zs(t0 + 1.5, zB - t0 - 1.5), 0.2, 0.35, zB - t0 - 1.5, 1); }
      K.box('sheet', -len / 2 - 1, top + 4.95, zs(t0 + 0.6, zB - t0 + 0.6), len + 2, 0.18, zB - t0 + 0.6, 1.8, '');
      K.panel(ban(4), fz, 0, top + 3.6, sd * (t0 + 0.55), len * 0.5, 1.3, 3);
    }
    return true;
  };
  built.main = stand(sPit, -side, Math.max(60, Math.min(260, Lst - 16)), 22, true, 3.2) ? 1 : 0;
  const hair = road.corners.filter((c) => c.sApex >= s0 && c.sApex < s1).sort((a, b) => b.angle - a.angle);
  built.stands = 0;
  const standAt = new Set();
  hair.slice(0, 7).forEach((c, k) => { const out = c.dir === 'L' ? 1 : -1; if (lapDist(c.sApex, sPit) < Lst / 2 + 60) return; if (stand(c.sApex, out, c.radius > 60 ? 80 : 44, k < 2 ? 14 : 9, k < 2, c.radius > 60 ? 15 : 13)) { built.stands++; standAt.add(c); } });

  // ------------------------------------------------------------------ debris fence on posts + hoardings, all round the outside
  let fences = 0, hoard = 0;
  for (const sd of [-side, side]) {
    let prev = null, run = 0;
    for (let s = s0; s < s1 - 0.01; s += 4) {
      const ro = roAt(s), fo = ro < 4 ? ro + 0.42 : ro + 1.7, t = sd * (rw(s) + fo), p = P(s, t), h = tr.heading(s);   // [outback] a close wall carries the fence on its top
      const inPit = sd === side && ((built.pit && lapDist(s, sPit) < LbP / 2 + 14) || (PD && lapDist(s, sPit) < pitHalf + 20));   // the pit wall takes over; entry and exit stay open
      if (ro < 4) p.y = Math.max(p.y, RS(s, t).y);
      const ok = !inPit && clearance(p.x, p.z, 30) > fo - 0.4 && (sd !== side || Math.abs(tr.curvature(s)) < 0.012 || clearance(p.x, p.z, 60) > railOff + 20);
      if (ok) {
        K.at(p.x, p.y, p.z, h); K.box('steel', -0.04, -0.3, -0.04, 0.08, 3.9, 0.08, 1);
        if (prev && Math.hypot(prev.x - p.x, prev.z - p.z) < 5) {
          K.world();
          K.quad('link', [prev.x, prev.y + 0.05, prev.z], [p.x, p.y + 0.05, p.z], [p.x, p.y + 3.5, p.z], [prev.x, prev.y + 3.5, prev.z], [[0, 0], [5, 0], [5, 4.4], [0, 4.4]]); fences++;
          for (const yc of [1.25, 2.4, 3.5]) { const a = [prev.x, prev.y + yc, prev.z], b = [p.x, p.y + yc, p.z], a2 = [a[0], a[1] + 0.03, a[2]], b2 = [b[0], b[1] + 0.03, b[2]], uv = [[0, 0], [1, 0], [1, 0.05], [0, 0.05]]; K.quad('steel', a, b, b2, a2, uv); K.quad('steel', b, a, a2, b2, uv); }   // tensioned cables
          // hoardings: runs of boards against the fence, facing the track (denser on the outside of corners)
          const corner = Math.abs(tr.curvature(s)) > 0.006, on = sd === -side && (corner || Math.sin(s * 0.013 + 1.3) > 0.35);
          if (on) {
            const k = ban(Math.floor(s / 48)), nx = (p.z - prev.z), nz = -(p.x - prev.x), nl = Math.hypot(nx, nz) || 1, q = at(wrap(s), 0), toward = ((q.x - p.x) * nx + (q.z - p.z) * nz) > 0 ? 1 : -1, ox = nx / nl * 0.12 * toward, oz = nz / nl * 0.12 * toward;
            const a = [prev.x + ox, prev.y + 0.15, prev.z + oz], b = [p.x + ox, p.y + 0.15, p.z + oz], u0 = (run % 3) / 3, u1 = u0 + 1 / 3;
            const A2 = toward > 0 ? b : a, B2 = toward > 0 ? a : b;       // counter-clockwise seen from the track
            K.quad(k, A2, B2, [B2[0], B2[1] + 1.4, B2[2]], [A2[0], A2[1] + 1.4, A2[2]], toward > 0 ? [[1 - u1, 0], [1 - u0, 0], [1 - u0, 1], [1 - u1, 1]] : [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]); hoard++; run++;
          } else run = 0;
        }
        prev = p;
      } else prev = null;
    }
  }

  // ------------------------------------------------------------------ corners: marshal posts, gravel traps, braking boards
  let marshals = 0, traps = 0, boards = 0, tecpro = 0, turnBoards = 0;
  const jugs = [];
  const lapCorners = road.corners.filter((c) => c.sApex >= s0 && c.sApex < s1);
  for (const c of lapCorners) {
    const out = c.dir === 'L' ? 1 : -1, sA = c.i0 * ds, sB = c.i1 * ds;
    // marshal post just before turn-in, behind the fence line
    if (c.angle > 0.5 && !skip(sA - 6)) {
      const sM = sA - 6, tM = out * (rw(sM) + railOff + 3.6), p = P(sM, tM);
      if (clearance(p.x, p.z, 30) > railOff + 2.6) {
        K.at(p.x, p.y, p.z, tr.heading(wrap(sM))); const zin = out > 0 ? -1.3 : 1.2;       // open side toward the track
        K.box('conc', -1.5, -0.4, -1.5, 3, 0.75, 3, 3); K.box('orange', -1.3, 0.35, out > 0 ? 1.2 : -1.3, 2.6, 2.2, 0.1, 3); K.box('white', -1.3, 0.35, -1.3, 0.1, 2.2, 2.6, 3); K.box('white', 1.2, 0.35, -1.3, 0.1, 1.0, 2.6, 3);
        K.box('orange', -1.5, 2.55, -1.5, 3, 0.12, 3, 3, ''); K.box('steel', 1.2, 0.35, zin, 0.06, 3.3, 0.06, 1);
        K.quad(marshals % 2 ? 'flagG' : 'flagY', [1.26, 2.9, zin + 0.03], [1.26, 2.82, zin + 0.03 - out * 0.9], [1.26, 3.52, zin + 0.03 - out * 0.9], [1.26, 3.6, zin + 0.03], [[0, 0], [1, 0], [1, 1], [0, 1]]); marshals++;
      }
    }
    // gravel trap between the curb and the tires on the outside
    if (c.angle > 0.8 && !road.runoff && roAt(c.sApex) > 4) {
      for (let s = Math.max(sA - 8, c.sApex - 50), k = 0; s <= Math.min(sB + 18, c.sApex + 70); s += 1.56, k++) {   // the impact zone, not the whole corner     // moulded energy-absorbing blocks, alternating colours, against the tire wall
        const p = RS(s, out * (rw(s) + railOff - 0.72)); if (clearance(p.x, p.z, 20) < 2.5) continue;
        jugs.push({ x: p.x, y: p.y, z: p.z, yaw: tr.heading(wrap(s)) - Math.PI / 2, red: k % 2 === 0 }); tecpro++;   // [coll] molded water-filled barriers (impacts.js): shoved, not a wall
      }
      let rowPrev = null;
      for (let s = sA - 14; s <= sB + 30; s += 2) {
        const f = Math.min(1, (s - (sA - 14)) / 10, (sB + 30 - s) / 10), tA = rw(s) + 1.7, tB = tA + (railOff - 2.5) * Math.max(0.15, f), a = RS(s, out * tA), b = RS(s, out * tB);
        if (clearance(b.x, b.z, 20) < 1.5) { rowPrev = null; continue; }
        const row = [[a.x, a.y + 0.035, a.z], [b.x, b.y + 0.035, b.z], s / 2, tB - tA];
        if (rowPrev) { K.world(); const q = out > 0 ? [rowPrev[1], row[1], row[0], rowPrev[0]] : [rowPrev[0], row[0], row[1], rowPrev[1]]; K.quad('gravel', q[0], q[1], q[2], q[3], [[0, rowPrev[2]], [0, row[2]], [row[3] / 2, row[2]], [rowPrev[3] / 2, rowPrev[2]]]); }
        rowPrev = row;
      }
      traps++;
    }
    // braking boards on the outside before the heavy stops: 300 / 200 / 100 m after a long straight, 150 / 100 / 50 after a short one [sign]
    const ci = lapCorners.indexOf(c), prevC = lapCorners[(ci - 1 + lapCorners.length) % lapCorners.length], runIn = ((sA - prevC.i1 * ds) % LAP + LAP) % LAP;
    if (c.angle > 1.2) for (const d of runIn > 420 ? [300, 200, 100] : [150, 100, 50]) {
      const s = sA - d; if (Math.abs(tr.curvature(wrap(s))) > 0.004 || roAt(s) < 4) continue;
      const p = RS(s, out * (rw(s) + 3.4)); if (clearance(p.x, p.z, 20) < 2.5) continue;
      const mk = K.mark(); K.at(p.x, p.y, p.z, tr.heading(wrap(s))); K.box('steel', -0.03, 0, -0.03, 0.06, 1.3, 0.06, 1); K.box('white', -0.03, 0.75, -0.4, 0.05, 0.75, 0.8, 1); K.panel('b' + d, '-x', -0.04, 0.78, 0, 0.74, 0.7);
      solids.push({ x: p.x, z: p.z, r: 0.08, breakaway: true }); (level.bendRanges || (level.bendRanges = [])).push({ x: p.x, y: p.y, z: p.z, ranges: K.since(mk) }); boards++;   // [coll] folds over when hit
    }
    // [sign] turn number on the outside at the turn-in point, square to the approach, in front of the barrier
    const turnNo = road.sLine != null ? lapCorners.filter((o) => (((o.sApex - road.sLine) % LAP) + LAP) % LAP <= (((c.sApex - road.sLine) % LAP) + LAP) % LAP).length - 1 : ci;   // Turn 1 = first corner past the start line
    if (c.angle > 0.45 && turnNo < 24) {
      for (const sN of [sA - 4, sA - 12, sA + 4]) {
        if (roAt(sN) < 4) continue;   // [outback] no room in front of a close wall
        const tN = out * (rw(sN) + railOff - 0.9), p = RS(sN, tN); if (clearance(p.x, p.z, 20) < railOff - 1.6) continue;
        const k = turnNo, u0 = (k % 8) / 8, u1 = u0 + 1 / 8, v1 = 1 - Math.floor(k / 8) * 170 / 512, v0 = v1 - 170 / 512;
        const mk = K.mark(); K.at(p.x, p.y, p.z, tr.heading(wrap(sN))); K.box('steel', -0.03, 0, -0.03, 0.06, 2.1, 0.06, 1); K.box('dark', -0.025, 1.17, -0.36, 0.05, 0.96, 0.72, 1);   // over the top of the barrier blocks
        K.quad('turnNo', [-0.055, 1.2, -0.33], [-0.055, 1.2, 0.33], [-0.055, 2.1, 0.33], [-0.055, 2.1, -0.33], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
        solids.push({ x: p.x, z: p.z, r: 0.08, breakaway: true }); (level.bendRanges || (level.bendRanges = [])).push({ x: p.x, y: p.y, z: p.z, ranges: K.since(mk) }); turnBoards++; break;   // [coll]
      }
    }
  }

  impactsFor(level).addBlocks(jugs);

  // ------------------------------------------------------------------ bridges with banner faces over two straights
  let bridges = 0, lastB = -1e9;
  for (let s = s0 + 240; s < s1 - 260 && bridges < 2; s += 30) {
    if (s - lastB < 700 || Math.abs(s - road.sLine) < 120) continue;
    let straight = true; for (let d = -40; d <= 40; d += 10) if (Math.abs(tr.curvature(s + d)) > 0.0015) straight = false;
    const half = rw(s) + railOff + 3.2; if (!straight || skip(s) || !free(s, half - 1.5, half + 1.5, 3, railOff + 1) || !free(s, -half - 1.5, -half + 1.5, 3, railOff + 1)) continue;
    const o = P(s, 0); K.at(o.x, o.y, o.z, tr.heading(s));
    for (const z of [-half, half]) { K.box('dark', -1.6, -0.5, z - 1.4, 3.2, 7.2, 2.8, 2); for (let k = 0; k < 6; k++) K.box('conc', 1.6 + k * 0.9, -0.5, z - 1.2, 0.9, 6.7 - k * 1.1, 2.4, 3); }   // towers with stair blocks
    K.box('dark', -1.6, 6.2, -half, 3.2, 0.35, half * 2, 2, ''); K.box('dark', -1.6, 8.55, -half, 3.2, 0.2, half * 2, 2, '');
    for (let z = -half; z <= half; z += 4) for (const x of [-1.6, 1.5]) K.box('dark', x, 6.55, z - 0.05, 0.1, 2.0, 0.1, 2);
    K.panel(ban(bridges * 3), '-x', -1.66, 6.6, 0, half * 2 - 3, 1.9, 2); K.panel(ban(bridges * 3 + 1), '+x', 1.66, 6.6, 0, half * 2 - 3, 1.9, 2);
    lastB = s; bridges++;
  }

  // ------------------------------------------------------------------ TV camera towers, giant screens of banner art, start lights (a daytime venue: no floodlights)
  let towers = 0, giants = 0;
  lapCorners.slice().sort((a, b) => b.angle - a.angle).slice(0, 8).forEach((c, k) => {
    const out = c.dir === 'L' ? 1 : -1, sT = c.i1 * ds + 14, tT = out * (rw(sT) + railOff + 6.5), p = P(sT, tT);
    if (!skip(sT) && clearance(p.x, p.z, 40) > railOff + 4.5) {
      K.at(p.x, p.y, p.z, tr.heading(wrap(sT)));
      for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) K.box('steel', x - 0.05, -0.3, z - 0.05, 0.1, 7.9, 0.1, 1);
      for (const y of [2.5, 5.0]) { K.box('steel', -1.25, y, -1.25, 2.5, 0.06, 0.06, 1); K.box('steel', -1.25, y, 1.19, 2.5, 0.06, 0.06, 1); K.box('steel', -1.25, y, -1.25, 0.06, 0.06, 2.5, 1); K.box('steel', 1.19, y, -1.25, 0.06, 0.06, 2.5, 1); }
      K.box('dark', -1.4, 6.4, -1.4, 2.8, 0.12, 2.8, 2, ''); for (const z of [-1.4, 1.34]) K.box('steel', -1.4, 7.5, z, 2.8, 0.06, 0.06, 1);
      K.box('steel', -0.05, 6.5, -0.05, 0.1, 1.0, 0.1, 1); K.box('cam', -0.2, 7.5, out > 0 ? -0.7 : -0.2, 0.4, 0.4, 0.9, 1); K.panel(ban(k), out > 0 ? '-z' : '+z', 0, 5.2, out > 0 ? -1.42 : 1.42, 2.6, 1.1);
      towers++;
    }
    // a giant board on the outside of the corners that have no grandstand
    const sG = c.sApex, tG = out * (rw(sG) + railOff + 10), q = P(sG, tG);
    if (!standAt.has(c) && giants < 4 && !skip(sG) && free(sG, tG - out * 1.5, tG + out * 1.5, 9, railOff + 5)) {
      K.at(q.x, q.y, q.z, tr.heading(wrap(sG))); const fzG = out > 0 ? '-z' : '+z';
      for (const x of [-6, 0, 6]) K.box('dark', x - 0.15, -0.5, -0.15, 0.3, 9.6, 0.3, 2);
      K.box('dark', -8.2, 3.1, -0.25, 16.4, 6.0, 0.4, 2); K.panel(ban(k + 2), fzG, 0, 3.3, out > 0 ? -0.27 : 0.27, 16, 5.6);
      giants++;
    }
  });
  // five pairs of start lights under the gantry at the line, facing the grid
  { const o = P(road.sLine + 0.9, 0); K.at(o.x, o.y, o.z, tr.heading(wrap(road.sLine)));
    K.box('dark', -0.2, 4.55, -3.4, 0.35, 0.9, 6.8, 2, '');
    for (let i = 0; i < 5; i++) for (const y of [4.68, 5.08]) K.panel(y > 5 ? 'lampOff' : 'lampRed', '-x', -0.21, y, -2.6 + i * 1.3, 0.3, 0.3); }
  const masts = 0;

  const group = new THREE.Group(); group.name = 'circuit:set';
  const tris = K.meshes(M, group); level.root.add(group);
  // [gapC] Skyreach: the Alps round the foothills in 3D (backdrop.js no longer paints a strip here): forested foothills out
  // of the map's own rim, rock and snow on the high ranges 4-8 km out, each row paler with distance
  const mountains = def.id === 'circuit' ? farMountains(level, { r1: 8600, foot: 240, peak: 1850, tree: 760, snow: 980, air: 10000, airMax: 0.62, mistTop: 120, seed: 2.3, bump: 1, rect: true }) : null;   // [polishN] bump: ridges and gullies on the ranges (far_scenery.js)
  level.natCircuit = { ...built, mountains, straight: Math.round(Lst), pitLen: LbP, fences, hoard, marshals, traps, tecpro, boards, turnBoards, bridges, towers, giants, tris, draws: group.children.length };
  return level.natCircuit;
}
