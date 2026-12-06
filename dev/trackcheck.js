// [td] Track layout checker for the drift maps. Run from the project root:
//   node dev/trackcheck.js                 all maps: summary + pass/fail
//   node dev/trackcheck.js heights -v      one map, with the corner-by-corner table
//   node dev/trackcheck.js --png           also writes a plan view to dev/shots/td_plan_<id>.png
// It builds the real Track (src/run/track.js) and the real Road (src/drift/road.js, without textures or
// terrain) from src/drift/maps.js, so corner detection, kerbs and barrier lines are the ones the game uses.
//
// What it checks (FAIL = must fix, WARN = look at it):
//   length        playable length against the target for the map (+-25 %)
//   self-distance centre line to centre line, for points more than FAR_ARC metres apart along the road: >= 45 m
//   throat        the two legs of one hairpin (40..FAR_ARC m apart along the road): barriers must not overlap
//   inner radius  centre-line radius minus (paved half-width + barrier offset): the inside barrier must not fold
//   rail folds    every barrier segment must run forwards (a folded rail is a snag and a gap)
//   rail gaps     consecutive barrier points further apart than 2.6 x the sample spacing
//   grade         steepest slope, and crests sharp enough to unload the car at the speed it would carry there
//   bank          camber against what the corner speed wants; lift of the high edge
//   room          straight before the first corner (space to initiate) and after the last one
//   corners       count, tightest, how many link (same complex) and how the radius is distributed
import * as THREE from 'three';
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Track } from '../src/run/track.js';
import { MAPS, MAP_ORDER } from '../src/drift/maps.js';
import { Road } from '../src/drift/road.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), VERBOSE0 = args.includes('-v'), PNG = args.includes('--png');
const ids = args.filter((a) => !a.startsWith('-'));
const TARGET = { vine: 3300, highland: 4600, valley: 3300, heights: 2900, redrock: 3800, ring: 5900, circuit: 3350, cota: 3750, outback: 5500, harbor: 2400, city: 2700, island: 5070, coast: 3000, sakura: 8500, karst: 9500 };   // [gapB] Sakura Pass lengthened (and narrowed)   // wave 2 brief: hard maps doubled, the others lengthened
const FAR_ARC = 130, MIN_FAR = 45, G = 9.81;
const deg = (r) => r * 180 / Math.PI;

export function analyse(id, def = MAPS[id]) {
  const tr = new Track(def.track), ds = tr.ds;
  const road = new Road({ track: tr, terrain: null, root: new THREE.Group(), def }, { ...def.road, tex: {} });
  const loop = !!tr.loop, N = tr.lapN || 0;
  const i0 = loop ? road.ia : Math.round(road.sStart / ds), i1 = loop ? road.ib - 1 : Math.round(road.sFinish / ds);
  const out = { id, tr, road, fails: [], warns: [], info: {} };
  const fail = (m) => out.fails.push(m), warn = (m) => out.warns.push(m);
  const L = loop ? tr.lapLength : road.sFinish - road.sStart; out.info.length = L; out.info.loop = loop;
  if (loop) { out.info.closeError = tr.closeError; out.info.fit = tr.fitLengths; if (tr.closeError > ds * 3) fail(`loop does not close: ${tr.closeError.toFixed(1)} m left over`); }
  if (TARGET[id] && Math.abs(L / TARGET[id] - 1) > 0.25) fail(`length ${L.toFixed(0)} m is outside +-25 % of ${TARGET[id]} m`);

  // ---- self distance (whole built path, including the lead-in and run-out)
  let far = { d: 1e9 }, throat = { d: 1e9, need: 0 }, dy = { v: 0 };
  const railOff = road.railOff;
  const a0 = loop ? Math.round(tr.s0 / ds) : 0, a1 = loop ? a0 + N : tr.n;            // a closed circuit is scanned over one lap, distances along it both ways round
  const inLoop = (s) => (tr.tags || []).some((g) => (g.tag === 'loop' || g.tag === 'spiral') && s > g.s0 - 100 && s < g.s1 + 100);   // (its approach and exit pass under and over it too)
  for (let i = a0; i < a1; i += 2) for (let j = i + Math.ceil(40 / ds); j < a1; j += 2) {
    const d = Math.hypot(tr.px[i] - tr.px[j], tr.pz[i] - tr.pz[j]), arc = (loop ? Math.min(j - i, N - (j - i)) : j - i) * ds;
    if (arc < 40) continue;
    if (arc > FAR_ARC && inLoop(i * ds) && inLoop(j * ds) && Math.abs(tr.py[i] - tr.py[j]) > 7) continue;   // [gapB] a loop bridge: its turns stack over each other, far enough apart in height
    if (arc > FAR_ARC) {
      if (d < far.d) far = { d, a: i * ds - road.sStart, b: j * ds - road.sStart };
      if (d < 90) { const h = Math.abs(tr.py[i] - tr.py[j]) / d; if (h > dy.v) dy = { v: h, a: i * ds - road.sStart, b: j * ds - road.sStart, d, h: Math.abs(tr.py[i] - tr.py[j]) }; }
    } else {
      const need = tr.ch.rw[i] + tr.ch.rw[j] + 2 * railOff + 3;
      if (arc < need * 1.6) continue;                                   // two points this close along a wide road are simply the same stretch of it
      if (d - need < throat.d - throat.need) throat = { d, need, a: i * ds - road.sStart, b: j * ds - road.sStart };
    }
  }
  out.info.far = far; out.info.throat = throat; out.info.step = dy;
  if (far.d < MIN_FAR) fail(`legs ${far.d.toFixed(1)} m apart (< ${MIN_FAR}) at s=${far.a.toFixed(0)} and s=${far.b.toFixed(0)}`);
  else if (far.d < MIN_FAR + 5) warn(`legs only ${far.d.toFixed(1)} m apart at s=${far.a.toFixed(0)} / ${far.b.toFixed(0)}`);
  if (throat.d < throat.need) fail(`hairpin throat ${throat.d.toFixed(1)} m (needs ${throat.need.toFixed(1)}) at s=${throat.a.toFixed(0)} / ${throat.b.toFixed(0)}`);
  if (dy.v > 0.75) warn(`ground between legs is steep: ${dy.h.toFixed(1)} m over ${dy.d.toFixed(0)} m at s=${dy.a.toFixed(0)} / ${dy.b.toFixed(0)}`);

  // ---- curvature, inner radius, grade, crests
  let minR = 1e9, minRs = 0, minIn = 1e9, minIns = 0, gMin = 0, gMax = 0, crest = { v: 0 }, bankLift = 0;
  const curv = (i) => (tr.head[Math.min(tr.n - 1, i + 1)] - tr.head[Math.max(0, i - 1)]) / (2 * ds);
  const vAt = new Float32Array(tr.n);                    // rough speed profile: corner limit, then accel/brake passes
  for (let i = 0; i < tr.n; i++) vAt[i] = Math.min(52, Math.sqrt(10.5 / Math.max(Math.abs(curv(i)), 1e-4)));
  for (let i = 1; i < tr.n; i++) vAt[i] = Math.min(vAt[i], Math.sqrt(vAt[i - 1] ** 2 + 2 * 5.5 * ds));
  for (let i = tr.n - 2; i >= 0; i--) vAt[i] = Math.min(vAt[i], Math.sqrt(vAt[i + 1] ** 2 + 2 * 9 * ds));
  let time = 0; for (let i = i0; i < i1; i++) time += ds / Math.max(6, vAt[i]);
  out.info.time = time; out.vAt = vAt;
  for (let i = i0; i <= i1; i++) {
    const k = Math.abs(curv(i)), R = 1 / Math.max(k, 1e-6), s = i * ds - road.sStart;
    if (R < minR) { minR = R; minRs = s; }
    const inner = R - tr.ch.rw[i] - railOff; if (inner < minIn) { minIn = inner; minIns = s; }
    const g = (tr.py[i + 1] - tr.py[i]) / ds; gMin = Math.min(gMin, g); gMax = Math.max(gMax, g);
    const g2 = (tr.py[i + 2] - 2 * tr.py[i] + tr.py[i - 2]) / (4 * ds * ds);      // vertical curvature (- = crest)
    const unload = -g2 * vAt[i] * vAt[i] / G; if (unload > crest.v) crest = { v: unload, s, kmh: vAt[i] * 3.6 };
    bankLift = Math.max(bankLift, 2 * tr.ch.rw[i] * Math.abs(Math.tan(tr.ch.bank[i])));
    // camber must lean into the corner
    if (Math.abs(tr.ch.bank[i]) > 0.02 && k > 1 / 300 && Math.sign(tr.ch.bank[i]) === Math.sign(curv(i))) { if (!out._bankWarned) { out._bankWarned = 1; warn(`camber leans out of the corner at s=${s.toFixed(0)} (bank ${tr.ch.bank[i].toFixed(3)}, ${curv(i) > 0 ? 'left' : 'right'} turn)`); } }
  }
  Object.assign(out.info, { minR, minRs, minIn, minIns, gMin, gMax, crest, bankLift, drop: tr.py[i0] - tr.py[i1] });
  if (minIn < 3.5) fail(`inside barrier radius ${minIn.toFixed(1)} m at s=${minIns.toFixed(0)} (folds below ~3.5)`);
  else if (minIn < 6) warn(`inside barrier radius only ${minIn.toFixed(1)} m at s=${minIns.toFixed(0)}`);
  if (Math.max(-gMin, gMax) > 0.14) fail(`grade ${(Math.max(-gMin, gMax) * 100).toFixed(1)} % is too steep`);
  if (crest.v > 0.8) fail(`crest at s=${crest.s.toFixed(0)} unloads the car ${(crest.v * 100).toFixed(0)} % at ${crest.kmh.toFixed(0)} km/h`);
  else if (crest.v > 0.45) warn(`crest at s=${crest.s.toFixed(0)} goes light (${(crest.v * 100).toFixed(0)} % at ${crest.kmh.toFixed(0)} km/h)`);

  // ---- barrier lines: folds and gaps
  if (road.rails[0]) for (let sd = 0; sd < 2; sd++) {
    const Rl = road.rails[sd]; let folds = 0, gaps = 0, firstFold = -1;
    for (let i = Math.max(1, road.iMin); i < road.iMax - 1; i++) {
      const dx = Rl[i * 2 + 2] - Rl[i * 2], dz = Rl[i * 2 + 3] - Rl[i * 2 + 1], l = Math.hypot(dx, dz);
      const fw = dx * Math.sin(tr.head[i]) + dz * Math.cos(tr.head[i]);
      if (fw <= 0.05 * ds) { folds++; if (firstFold < 0) firstFold = i * ds - road.sStart; }
      if (l > ds * 2.6) gaps++;
    }
    if (folds) fail(`${sd ? 'right' : 'left'} barrier folds back on itself ${folds}x (first at s=${firstFold.toFixed(0)})`);
    if (gaps) fail(`${sd ? 'right' : 'left'} barrier has ${gaps} stretched segments`);
  }
  // barrier of one leg must not reach the paved surface of another (walls closing a neighbouring road)
  // ---- corners
  const C = road.corners.map((c, k) => ({ n: k + 1, dir: c.dir, angle: deg(c.angle), R: c.radius, s: c.sApex - road.sStart, s0: c.i0 * ds - road.sStart, s1: c.i1 * ds - road.sStart, rw: tr.ch.rw[c.apex], bank: tr.ch.bank[c.apex], grade: (tr.py[c.apex + 1] - tr.py[c.apex]) / ds, kmh: Math.sqrt(10.5 * c.radius) * 3.6 }));
  out.corners = C;
  if (C.length) {
    out.info.lead = C[0].s0; out.info.runout = L - C[C.length - 1].s1;
    if (C[0].s0 < 90) warn(`only ${C[0].s0.toFixed(0)} m before the first corner`);
    if (loop && (C[0].s0 < 25 || tr.s1 - road.sStart - C[C.length - 1].s1 < 25)) warn('a corner runs through the lap join: move the start line onto a straight');
    let links = 0; for (let k = 1; k < C.length; k++) { C[k].gap = C[k].s0 - C[k - 1].s1; if (C[k].gap < 30 && C[k].dir !== C[k - 1].dir) { links++; C[k].linked = true; } }
    out.info.links = links; out.info.hairpins = C.filter((c) => c.angle > 135).length;
    out.info.turn = C.reduce((a, c) => a + c.angle, 0);
  } else fail('no corners detected');
  out.info.menuCorners = def.track.segs.filter((s) => Math.abs(s.turn) > 30).length;
  return out;
}

// ------------------------------------------------------------------ plan view PNG (no dependencies)
const GLYPH = { '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'], '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'], '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'], '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'], 'L': ['100', '100', '100', '100', '111'], 'R': ['110', '101', '110', '101', '101'], ' ': ['000', '000', '000', '000', '000'], '.': ['000', '000', '000', '000', '010'], 'k': ['100', '101', '110', '101', '101'], 'm': ['000', '000', '111', '111', '101'], 'S': ['111', '100', '111', '001', '111'], 'F': ['111', '100', '110', '100', '100'] };
function crcTable() { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
const CRC = crcTable();
function crc(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
export function plan(A, file, W = 1400) {
  const { tr, road } = A, ds = tr.ds, pad = 60;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < tr.n; i++) { x0 = Math.min(x0, tr.px[i]); x1 = Math.max(x1, tr.px[i]); z0 = Math.min(z0, tr.pz[i]); z1 = Math.max(z1, tr.pz[i]); }
  x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
  const sc = W / Math.max(x1 - x0, 1), H = Math.ceil((z1 - z0) * sc), img = Buffer.alloc(W * H * 3, 24);
  const px = (x, z) => [Math.round((x - x0) * sc), Math.round((z - z0) * sc)];            // true top view: +x right, +z down (heading 0 runs down the page)
  const dot = (x, y, r, c) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (i * i + j * j > r * r + 1) continue; const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const o = (Y * W + X) * 3; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; } };
  const text = (x, y, str, c, k = 2) => { let cx = x; for (const ch of String(str)) { const g = GLYPH[ch] || GLYPH[' ']; for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (g[r][q] === '1') for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) { const X = cx + q * k + a, Y = y + r * k + b; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const o = (Y * W + X) * 3; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; } cx += 4 * k; } };
  // grid every 100 m
  for (let gx = Math.ceil(x0 / 100) * 100; gx < x1; gx += 100) { const [X] = px(gx, z0); for (let y = 0; y < H; y++) { const o = (y * W + X) * 3; if (X >= 0 && X < W) img[o] = img[o + 1] = img[o + 2] = 40; } }
  for (let gz = Math.ceil(z0 / 100) * 100; gz < z1; gz += 100) { const [, Y] = px(x0, gz); for (let x = 0; x < W; x++) { const o = (Y * W + x) * 3; if (Y >= 0 && Y < H) img[o] = img[o + 1] = img[o + 2] = 40; } }
  // flat floor (w), paved width, centre line coloured by height
  const yLo = tr.bounds.minY, yHi = Math.max(tr.bounds.maxY, yLo + 1);
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < tr.n - 1; i++) for (let f = 0; f < 1; f += 0.25) {
    if (pass === 0 && tr.ch.w[i] > 40) continue;
    const h = tr.head[i], rx = -Math.cos(h), rz = Math.sin(h), x = tr.px[i] + (tr.px[i + 1] - tr.px[i]) * f, z = tr.pz[i] + (tr.pz[i + 1] - tr.pz[i]) * f;
    const half = pass === 0 ? tr.ch.w[i] : pass === 1 ? tr.ch.rw[i] + road.railOff : tr.ch.rw[i];
    const u = (tr.py[i] - yLo) / (yHi - yLo), play = i * ds >= road.sStart && i * ds <= road.sFinish;
    const c = pass === 0 ? [44, 50, 44] : pass === 1 ? [150, 150, 160] : play ? [Math.round(60 + 190 * u), Math.round(90 + 60 * (1 - Math.abs(u - 0.5) * 2)), Math.round(250 - 190 * u)] : [90, 90, 90];
    for (let t = -half; t <= half; t += 0.45 / sc) { const [X, Y] = px(x + rx * t, z + rz * t); dot(X, Y, 0, c); }
  }
  for (let s = 0; s <= road.sFinish - road.sStart; s += 100) { const [X, Y] = px(tr.x(road.sStart + s), tr.z(road.sStart + s)); dot(X, Y, s % 500 === 0 ? 4 : 2, [255, 255, 255]); if (s % 500 === 0) text(X + 8, Y - 14, s, [255, 255, 255]); }
  for (const c of A.corners) { const i = Math.round((c.s + road.sStart) / ds), h = tr.head[i], side = c.dir === 'L' ? 1 : -1, t = side * (tr.ch.rw[i] + 14); const [X, Y] = px(tr.px[i] - Math.cos(h) * t, tr.pz[i] + Math.sin(h) * t); text(X - 6, Y - 5, c.n, c.angle > 135 ? [255, 120, 90] : [255, 220, 90]); }
  { const [X, Y] = px(tr.x(road.sStart), tr.z(road.sStart)); dot(X, Y, 6, [80, 255, 120]); text(X + 10, Y + 6, 'S', [80, 255, 120], 3); }
  { const [X, Y] = px(tr.x(road.sFinish), tr.z(road.sFinish)); dot(X, Y, 6, [255, 80, 80]); text(X + 10, Y + 6, 'F', [255, 80, 80], 3); }
  text(10, 10, `${Math.round(A.info.length)}m  100m`, [200, 200, 200], 3);
  mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, png(W, H, img));
  return file;
}

// ------------------------------------------------------------------ report
export function report(A, VERBOSE = VERBOSE0) {
  const I = A.info, f = (v, d = 0) => v.toFixed(d);
  console.log(`\n== ${A.id.toUpperCase()}${I.loop ? '  CLOSED LOOP (join error ' + f(I.closeError, 2) + ' m, fit straights ' + I.fit.map((v) => f(v)).join(' / ') + ' m)' : ''}  ${f(I.length)} m   drop ${f(I.drop, 1)} m   grade ${f(I.gMin * 100, 1)} .. ${f(I.gMax * 100, 1)} %   est. clean run ${f(I.time)} s`);
  console.log(`   corners ${A.corners.length} (menu counts ${I.menuCorners})   hairpins(>135) ${I.hairpins}   linked transitions ${I.links}   total turning ${f(I.turn)} deg   tightest R ${f(I.minR, 1)} m at s=${f(I.minRs)}`);
  console.log(`   first corner after ${f(I.lead ?? 0)} m, run-out ${f(I.runout ?? 0)} m   far self-distance ${f(I.far.d, 1)} m (s=${f(I.far.a ?? 0)}/${f(I.far.b ?? 0)})   throat margin ${f(I.throat.d - I.throat.need, 1)} m   inside-barrier R ${f(I.minIn, 1)} m`);
  console.log(`   max ground step between legs ${f(I.step.h ?? 0, 1)} m over ${f(I.step.d ?? 0)} m   sharpest crest unload ${f(I.crest.v * 100)} % (s=${f(I.crest.s ?? 0)})   banked high edge lift ${f(I.bankLift, 2)} m`);
  if (VERBOSE) {
    console.log('    #  dir  angle   R(m)  ~km/h   apex s   from..to     width  bank(deg) grade%  gap-before');
    for (const c of A.corners) console.log(`   ${String(c.n).padStart(2)}   ${c.dir}   ${f(c.angle).padStart(4)}  ${f(c.R, 1).padStart(6)}  ${f(c.kmh).padStart(5)}  ${f(c.s).padStart(7)}   ${f(c.s0).padStart(4)}..${f(c.s1).padEnd(5)}  ${f(c.rw * 2, 1).padStart(5)}   ${f(deg(c.bank), 1).padStart(5)}   ${f(c.grade * 100, 1).padStart(6)}   ${c.gap === undefined ? '' : f(c.gap) + (c.linked ? ' linked' : '')}`);
  }
  for (const w of A.warns) console.log('   WARN  ' + w);
  for (const w of A.fails) console.log('   FAIL  ' + w);
  if (!A.fails.length) console.log('   PASS');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let bad = 0;
  const mins = [];
  for (const id of (ids.length ? ids : MAP_ORDER.filter((m) => !MAPS[m].free))) {
    const A = analyse(id); report(A); bad += A.fails.length; mins.push(`${id} ${A.info.far.d.toFixed(0)} m`);
    if (PNG) console.log('   plan → ' + plan(A, path.join(ROOT, 'dev/shots', `td_plan_${id}.png`)));
  }
  console.log('\nminimum leg separation (centre line to centre line, points > ' + FAR_ARC + ' m apart along the road): ' + mins.join(', '));
  process.exit(bad ? 1 : 0);
}
