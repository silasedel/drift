// [gapB] Sakura Pass extras: the gutter hairpins, the Staircase combo, the dam crossing, the cherry petals.
//
//   dressExtras(level, A)   dress_sakura.js: the gutters, the dam (crest walls, downstream face, reservoir, the closed old
//                           road), the denser cherry sections with fallen petals, and the per-step hook (road.opts.stepHook,
//                           called by game.js after the physics step) that drives the gutter rail, the bonuses and the petals
//
// Gutter hairpins (tag 'gpin'): an open concrete U-channel (0.3 m wide, 0.25 m deep) along the inside of the bend, like the
// mountain passes in Gunma. road.opts.edgeY gives the wheels its real section, so an inside wheel drops into it; while it
// runs in the channel the channel's walls hold it sideways (up to a limit), so the car pivots round the inside wheels and
// comes round tighter and faster. A wheel that arrives with too much sideways speed is thrown out (a bump and a hop).
// The Staircase (tag 'stair'): five switchbacks; consecutive ones drifted in one chain pay DOUBLE / TRIPLE / QUAD SWITCHBACK, STAIRCASE MASTER.
// The dam (tag 'dam'): the road runs straight onto a 4.5 m concrete crest with nothing at its edges (off it is into the
// reservoir or down the face: the water fall respawn); drifting most of the way across pays DAM DRIFT.
import * as THREE from 'three';
import { chainCompile } from '../run/atmos.js';
import { instProp } from './dress_kit.js';

const STAIR_TIERS = { 2: ['DOUBLE SWITCHBACK', 300], 3: ['TRIPLE SWITCHBACK', 600], 4: ['QUAD SWITCHBACK', 1000], 5: ['STAIRCASE MASTER', 1600] };   // consecutive drifted switchbacks
const STEP = 1.0;   // m: each drop on and off the dam
const _C8 = new Float64Array(8);
const CREST_R = 0.12;   // [damfix] m: the radius the crest's (and the steps') top edges are rounded to
// the crest's section: flat on top, each top edge rounded (a quarter circle of CREST_R) down to the vertical face at +-e
const crestProf = (e, y0 = 0.014) => {
  const P = [];
  for (let k = 0; k <= 4; k++) { const a = Math.PI / 2 * k / 4; P.push([-(e - CREST_R) - CREST_R * Math.cos(a), y0 - CREST_R + CREST_R * Math.sin(a)]); }
  for (let k = 4; k >= 0; k--) { const a = Math.PI / 2 * k / 4; P.push([e - CREST_R + CREST_R * Math.cos(a), y0 - CREST_R + CREST_R * Math.sin(a)]); }
  return P;
};
// track.post: every 'damdrop' segment lowers the road after its first sample by STEP; road.opts.yRoadAt (dressExtras) holds the
// upper level to that sample, so the drop is a real step the vertical model flies the car off (game.js airStep)
export function sculptSteps(tr) {
  tr.steps = [];
  for (const T of (tr.tags || []).filter((g) => g.tag === 'damdrop')) { const i0 = Math.round(T.s0 / tr.ds) + 1; for (let i = i0; i < tr.n; i++) tr.py[i] -= STEP; tr.steps.push({ s: i0 * tr.ds, drop: STEP }); }
  if (tr.bounds) tr.bounds.minY = Math.min(tr.bounds.minY, tr.py[tr.n - 1]);
  shapeDamWidth(tr);
  return tr.steps;
}
// [damfix] the paved width round the dam (before the terrain bake, which carves to it): the crest is one width from the first
// drop to the second (the channel smoothing used to flare the asphalt out beside both ends of the crest), the road on eases
// out from it, and the viewpoint ends in a round cul-de-sac bulb (BULB_R half-width, a circle) whose far side narrows,
// with a fillet, to the crest at the drop: no straight edge across the end.
export const BULB_R = 9.0;
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k / 4; };
function shapeDamWidth(tr) {
  const ST = tr.steps, V = (tr.tags || []).find((g) => g.tag === 'damview'), rw = tr.ch && tr.ch.rw, ds = tr.ds; if (!rw || ST.length < 2) return;
  const s1 = ST[0].s, s2 = ST[ST.length - 1].s, rc = rw[Math.round((s1 + s2) / 2 / ds)];
  for (let i = Math.round(s1 / ds); i <= Math.round(s2 / ds); i++) rw[i] = rc;
  for (let i = Math.round(s2 / ds) + 1, k = 0; i < tr.n && k < 12; i++, k++) { const u = k / 11, e = u * u * (3 - 2 * u); rw[i] = rc + (rw[i] - rc) * e; }   // the road on: out from the crest's width over 22 m
  if (!V) return;
  const sc = s1 - ds - 0.5 - Math.sqrt(BULB_R * BULB_R - rc * rc), rIn = rw[Math.max(0, Math.round((V.s0 - 14) / ds))];
  tr.bulb = { sc, R: BULB_R, rc, s0: sc - BULB_R - 6, s1 };
  for (let i = Math.round((sc - BULB_R - 10) / ds); i < Math.round(s1 / ds); i++) {
    const s = i * ds, c = Math.sqrt(Math.max(0, BULB_R * BULB_R - (s - sc) * (s - sc)));
    rw[i] = s < sc ? smax(rIn, c, 3.0) : smax(rc, c, 2.0);   // a broad fillet where the road opens into the bulb, a rounded corner where the crest leaves it (the step's
    // sample and the one before it are the crest's width: the drop is only as wide as the crest)
  }
}

// ---------------------------------------------------------------------------------------------------------------- helpers
const merge = (runs) => { const out = []; for (const g of runs) { const p = out[out.length - 1]; if (p && g.s0 <= p.s1 + 1) p.s1 = g.s1; else out.push({ s0: g.s0, s1: g.s1 }); } return out; };
const hsh = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// a ribbon along the road: profile [[t, y], ...] at every metre of list, uv u = s / tile, v = t / tile; y over the road's plane
function ribbon(level, list, prof, tile = 2, yOf = null) {
  const road = level.road, tr = level.track, pos = [], uv = [], idx = [], q = {}, np = prof.length;
  const run = [0]; for (let k = 1; k < np; k++) run.push(run[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));   // v along the section (metres)
  for (let r = 0; r < list.length; r++) {
    const s = list[r], i = Math.min(road.n - 2, Math.max(0, Math.floor(s / tr.ds))), f = s / tr.ds - i;
    for (let k = 0; k < np; k++) {
      const [t, y] = prof[k]; road.pt(i, t, 0, q); const x0 = q.x, y0 = q.y, z0 = q.z; road.pt(i + 1, t, 0, q);
      const x = x0 + (q.x - x0) * f, yy = y0 + (q.y - y0) * f, z = z0 + (q.z - z0) * f;
      pos.push(x, (yOf ? yOf(s, t, yy) : yy) + y, z); uv.push(s / tile, (yOf ? t : run[k]) / tile);
    }
    if (r) for (let k = 0; k < np - 1; k++) { const a = (r - 1) * np + k, b = a + 1, c = a + np, d = c + 1; idx.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const mesh = (level, g, m, name, cast = true) => { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = cast; o.receiveShadow = true; level.root.add(o); return o; };
function concreteTex(dark = 0) {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = `rgb(${150 - dark},${147 - dark},${140 - dark})`; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 900; k++) { const g = 120 + hsh(k) * 60 - dark; x.fillStyle = `rgba(${g | 0},${g - 2 | 0},${g - 8 | 0},0.35)`; x.fillRect(hsh(k * 2.1) * w, hsh(k * 3.7) * h, 1 + hsh(k * 5) * 5, 1 + hsh(k * 7) * 5); }
    for (let k = 0; k < 14; k++) { x.fillStyle = 'rgba(40,38,30,0.07)'; const xx = hsh(k * 9.1) * w; x.fillRect(xx, 0, 2 + hsh(k) * 4, h * (0.4 + hsh(k * 4.4) * 0.6)); }   // rain streaks, lime run-off
    for (let k = 0; k < 30; k++) { const cx = hsh(k * 6.6) * w, cy = h * (0.7 + hsh(k * 8.8) * 0.3), rr = 6 + hsh(k * 2.2) * 18, gr = x.createRadialGradient(cx, cy, 0, cx, cy, rr); gr.addColorStop(0, `rgba(60,80,40,${0.08 + hsh(k) * 0.1})`); gr.addColorStop(1, 'rgba(60,80,40,0)'); x.fillStyle = gr; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); }   // moss low down
  }, true);
}

// the dam's downstream face, its full height on one texture (v: 0 at the foot, 1 at the crest), 9.6 m of it across
function damFaceTex(H) {
  return canvasTex(512, 1024, (x, w, h) => {
    const pxm = h / H, lift = 1.2 * pxm, panel = 2.4 * w / 9.6;
    x.fillStyle = 'rgb(146,143,135)'; x.fillRect(0, 0, w, h);
    for (let y = 0, k = 0; y < h; y += lift, k++) { const t = (hsh(k * 3.3) - 0.5) * 14; x.fillStyle = `rgba(${t > 0 ? 255 : 0},${t > 0 ? 250 : 0},${t > 0 ? 240 : 0},${Math.abs(t) / 160})`; x.fillRect(0, y, w, lift); }   // each pour a shade apart
    for (let k = 0; k < 5000; k++) { const g = 105 + hsh(k) * 70; x.fillStyle = `rgba(${g | 0},${g - 3 | 0},${g - 9 | 0},0.22)`; x.fillRect(hsh(k * 2.1) * w, hsh(k * 3.7) * h, 1 + hsh(k * 5) * 3, 1 + hsh(k * 7) * 3); }   // aggregate
    for (let y = lift, k = 0; y < h; y += lift, k++) { x.fillStyle = 'rgba(40,38,34,0.3)'; x.fillRect(0, y - 1, w, 2); x.fillStyle = 'rgba(255,255,250,0.10)'; x.fillRect(0, y + 1, w, 1);   // lift joints
      for (let xx = panel / 4; xx < w; xx += panel / 2) { x.fillStyle = 'rgba(30,30,28,0.55)'; x.beginPath(); x.arc(xx + (k & 1) * panel / 4, y - lift / 2, 1.6, 0, 6.283); x.fill(); } }   // form tie holes
    for (let xx = 0; xx < w; xx += panel) { x.fillStyle = 'rgba(40,38,34,0.16)'; x.fillRect(xx, 0, 1, h); }   // panel joints, faint
    for (let k = 0; k < 70; k++) {   // streaks: rain and leached lime from the crest, efflorescence at the lift joints, rust under the tie holes
      const xx = hsh(k * 9.1) * w, len = h * (0.08 + hsh(k * 4.4) * hsh(k * 2.2) * 0.85), wd = 2 + hsh(k * 6.1) * 9, dark = hsh(k * 1.9) < 0.75;
      const gr = x.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, dark ? 'rgba(38,36,30,0.30)' : 'rgba(235,232,220,0.22)'); gr.addColorStop(1, 'rgba(38,36,30,0)');
      x.fillStyle = gr; x.fillRect(xx, 0, wd, len); }
    for (let k = 0; k < 40; k++) { const xx = hsh(k * 5.3) * w, y0 = hsh(k * 8.7) * h * 0.8, len = 30 + hsh(k * 2.9) * 160, gr = x.createLinearGradient(0, y0, 0, y0 + len);
      gr.addColorStop(0, 'rgba(110,64,30,0.22)'); gr.addColorStop(1, 'rgba(110,64,30,0)'); x.fillStyle = gr; x.fillRect(xx, y0, 2, len); }
    const wet = x.createLinearGradient(0, h, 0, h * 0.8); wet.addColorStop(0, 'rgba(26,30,22,0.75)'); wet.addColorStop(1, 'rgba(26,30,22,0)'); x.fillStyle = wet; x.fillRect(0, h * 0.8, w, h * 0.2);   // the wet foot
    for (let k = 0; k < 260; k++) {   // moss: clumps thick at the foot, climbing the joints a little
      const cx = hsh(k * 6.6) * w, cy = h - Math.pow(hsh(k * 8.8), 2.2) * h * 0.22, rr = 4 + hsh(k * 2.2) * 22, gr = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
      gr.addColorStop(0, `rgba(${52 + hsh(k) * 30 | 0},${74 + hsh(k * 3) * 30 | 0},${30 + hsh(k * 5) * 12 | 0},${0.35 + hsh(k * 4) * 0.4})`); gr.addColorStop(1, 'rgba(50,70,30,0)'); x.fillStyle = gr; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); }
  }, true);
}

// ---------------------------------------------------------------------------------------------------------------- dressing
export async function dressExtras(level, A) {
  const tr = level.track, road = level.road, tags = tr.tags || [], ds = tr.ds; if (!road) return null;
  const tag = (n) => merge(tags.filter((g) => g.tag === n));
  const stats = {};
  // ---- gutter hairpins: which side is the inside (a right turn's heading falls: its inside is the right, +t)
  const pins = tag('gpin').map((R) => { const sm = (R.s0 + R.s1) / 2, dh = tr.heading(sm + 4) - tr.heading(sm - 4), sd = Math.atan2(Math.sin(dh), Math.cos(dh)) > 0 ? -1 : 1; return { s0: R.s0 + 3, s1: R.s1 - 3, sd }; });
  const W0 = 0.06, W1 = 0.36, DEPTH = 0.25, LIP = 0.5;   // channel from 6 cm to 36 cm beyond the paved edge, a 14 cm lip behind it
  const sideOf = (s, x, z) => { const h = tr.heading(s), rx = -Math.cos(h), rz = Math.sin(h); return (x - tr.x(s)) * rx + (z - tr.z(s)) * rz > 0 ? 1 : -1; };
  const pinAt = (s, sd) => pins.find((p) => s > p.s0 && s < p.s1 && p.sd === sd);
  const damR = tag('dam')[0] || null, ST0 = tr.steps || [];
  const cA = ST0.length > 1 ? ST0[0].s : damR ? damR.s0 : 0, cB = ST0.length > 1 ? ST0[ST0.length - 1].s : damR ? damR.s1 : 0;   // [damfix] the crest: from the first drop to the second
  const prev = road.opts.edgeY;
  road.opts.edgeY = (s, d, yRoad, trk, T, x, z) => {
    // the dam crest: no shoulder, the edge is the drop to the real ground (the gorge, the abutments' rock). [damfix] It was
    // min(3 m under the crest, the ground): a hidden ledge inside the dam's faces and the abutments, above the water, that
    // a car slid off the crest landed on and drove round on instead of falling in (waterfall.js saw ground over the water)
    if (damR && s > cA - 0.5 && s < cB + 0.5) return T ? T.height(x, z) : yRoad - 40;
    if (d < LIP && pins.length) { const p = pinAt(s, sideOf(s, x, z)); if (p) {
      if (d < W0) return yRoad - 0.01;
      if (d < W1) { const u = (d - W0) / (W1 - W0); return yRoad - DEPTH * Math.min(1, Math.min(u, 1 - u) * 14); }   // near-vertical walls, a flat bottom
      return yRoad + 0.03;
    } }
    return prev ? prev(s, d, yRoad, trk, T, x, z) : null;
  };
  road.opts.edgeHang = (s, d, yRoad, y) => !!damR && s > cA - 0.5 && s < cB + 0.5 && y < yRoad - 1.0;   // [damfix] a wheel off the crest over the drop hangs: the car tips off only once its middle is over
  if (pins.length) {
    const mC = new THREE.MeshStandardMaterial({ map: concreteTex(10), roughness: 0.9, metalness: 0, side: THREE.DoubleSide }); mC.name = 'gapB:gutter-concrete';
    const mW = new THREE.MeshStandardMaterial({ color: 0x1a1c1a, roughness: 0.35, metalness: 0 });   // a film of water and silt in the bottom
    for (const p of pins) {
      const list = []; for (let s = p.s0; s <= p.s1; s += 0.5) list.push(s); const sd = p.sd, rwAt = (s) => tr.val('rw', s);
      const prof = (s) => [[rwAt(s) + 0.0, -0.005], [rwAt(s) + W0, -0.01], [rwAt(s) + W0 + 0.01, -DEPTH], [rwAt(s) + W1 - 0.01, -DEPTH], [rwAt(s) + W1, 0.03], [rwAt(s) + LIP, 0.03], [rwAt(s) + LIP + 0.08, -0.25]];
      const rw0 = rwAt((p.s0 + p.s1) / 2), P0 = prof((p.s0 + p.s1) / 2).map(([t, y]) => [sd * t, y]);
      mesh(level, ribbon(level, list, sd > 0 ? P0 : P0.slice().reverse(), 1.5), mC, 'gapB:gutter');
      mesh(level, ribbon(level, list, [[sd * (rw0 + W0 + 0.02), -DEPTH + 0.03], [sd * (rw0 + W1 - 0.02), -DEPTH + 0.03]].sort((a, b) => a[0] - b[0]), 2), mW, 'gapB:gutter-water', false);
    }
    stats.gutters = pins.length;
  }
  // ---- the dam
  const dam = tag('dam')[0];
  if (tr.steps && tr.steps.length) { const ST = tr.steps; road.opts.yRoadAt = (s, y) => { for (const q of ST) if (s >= q.s - ds && s < q.s) return y + q.drop * (s - q.s + ds) / ds; return null; }; }   // the drops: the road holds its upper level to the step's sample, then falls in one go
  if (dam) Object.assign(stats, await buildDam(level, A, dam, cA, cB));
  if (tr.steps && tr.steps.length) {   // a concrete lip covers the ramp; the step's face is a wall to a car below it (stepHook)
    const ST = tr.steps;
    const mS = new THREE.MeshStandardMaterial({ map: crestTex(), roughness: 0.9, metalness: 0, side: THREE.DoubleSide }); mS.name = 'gapB:step';
    for (const q of ST) {
      const sB = q.s, sA = sB - ds, D = q.drop, rwS = road.rw[Math.round(sB / ds)] + 0.06, list = []; for (let x = sA; x <= sB + 1e-6; x += 0.5) list.push(Math.min(x, sB - 0.001));   // [damfix] the crest's width (was the widest paved width + 0.2: a slab across the pull-off's whole end)
      const lip = (x) => Math.max(0, x - (sB - 0.35)) / 0.35;   // a rounded nose over the last 35 cm
      mesh(level, ribbon(level, list, crestProf(rwS, 0.012), 4, (x, t, yy) => yy + D * (x - sA) / ds - 0.12 * lip(x) * lip(x)), mS, 'gapB:step-top', false);
      const qq = {}, pos = [], uv = [], i0 = Math.round(sB / ds);
      for (const t of [-rwS, rwS]) { road.pt(i0, t, 0, qq); pos.push(qq.x, qq.y + D - 0.11 - CREST_R, qq.z, qq.x, qq.y - 0.02, qq.z); uv.push(t / 4, D / 4, t / 4, 0); }
      for (const t of [-rwS + CREST_R, rwS - CREST_R]) { road.pt(i0, t, 0, qq); pos.push(qq.x, qq.y + D - 0.11, qq.z, qq.x, qq.y - 0.02, qq.z); uv.push(t / 4, D / 4, t / 4, 0); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([0, 4, 1, 1, 4, 5, 4, 6, 5, 5, 6, 7, 6, 2, 7, 7, 2, 3]); g.computeVertexNormals();
      mesh(level, g, mS, 'gapB:step-face');
      q.yTop = tr.y(sA); q.rw = road.rw[i0]; q.h = tr.heading(sB);   // (stepHook: the face)
    }
    stats.steps = ST.map((q) => Math.round(q.s - road.sStart));
  }
  { const V = tag('damview')[0]; if (V) stats.viewpoint = await buildViewpoint(level, A, V); }
  const archR = tag('arch')[0];
  if (archR) stats.arch = buildArch(level, archR, tags.filter((g) => g.tag === 'arch' && g.seg && g.seg.gap > 0.5)[0] || archR);
  const loopR = tag('loop')[0];
  if (loopR) stats.loop = buildLoop(level, loopR);
  try { stats.bed = await resBed(level, A); } catch (e) { console.warn('[res2] bed', e); }
  try { stats.seawall = seaWall(level); } catch (e) { console.warn('[wall2] sea wall', e); }   // [res2] after the dam and the loop: both reservoirs exist
  // ---- denser cherry sections with fallen petals
  stats.petals = await cherryZones(level, A);
  // ---- the step hook: gutter rail, bonuses
  const stairApex = (road.corners || []).filter((c) => c.angle > 2 && tags.some((g) => g.tag === 'stair' && c.sApex > g.s0 - 10 && c.sApex < g.s1 + 10)).map((c) => c.sApex).sort((a, b) => a - b);
  const st = { run: null, inG: [0, 0, 0, 0], pop: [0, 0, 0, 0], stairN: 0, stairNext: 0, stairDone: 0, damIn: 0, damDrift: 0, damDone: false, loopIn: 0, loopDrift: 0, loopHit: false, loopDone: false, imp: 0 };
  const _S = {}; road.opts.extrasState = st;   // (dev rigs read it)
  road.opts.stepHook = (game, v, rd, AIR) => {
    level.game = game; if (AIR && AIR.on) st.airSteps = (st.airSteps || 0) + 1;   // (dev rigs read it)
    const H = 1 / 240, sc = game.scoring, R = game.run;
    if (st.run !== R) { Object.assign(st, { run: R, stairN: 0, stairNext: 0, stairDone: 0, damIn: 0, damDrift: 0, damDone: false, loopIn: 0, loopDrift: 0, loopHit: false, loopDone: false }); st.inG.fill(0); st.pop.fill(0); }
    // [damfix] the drops' faces: a metre of concrete, a wall to a car below one (backing up toward it, or turned round on the
    // lower level): the body's outline cannot pass it (the vehicle's own contact, as at a barrier). Off the top going forward the
    // car flies (game.js airStep) and nothing here touches it: only an outline corner below the top, moving toward the face, is held.
    if (tr.steps) for (const q of tr.steps) {
      if (q.yTop == null || Math.abs(v.hintS - q.s) > 7) continue;
      const fx = Math.sin(q.h), fz = Math.cos(q.h), yB = AIR && AIR.on ? AIR.y : v.groundY, sh = Math.sin(v.h), ch = Math.cos(v.h);   // the face's normal: along the road, to the low side
      v.corners(_C8);
      for (let k = 0; k < 4; k++) {
        const px = _C8[k * 2], pz = _C8[k * 2 + 1]; rd.project(px, pz, q.s, _S);
        const pen = q.s - _S.s; if (!(pen > 0 && pen < 0.6) || Math.abs(_S.t) > q.rw + 0.1) continue;
        if (yB + (v.slopeF || 0) * ((px - v.x) * sh + (pz - v.z) * ch) > q.yTop - 0.35) continue;   // that corner is up over the top
        const rxp = px - v.x, rzp = pz - v.z, vn = (v.vx + v.r * rzp) * fx + (v.vz - v.r * rxp) * fz;
        if (vn > 0.05) continue;   // moving off, away from the face
        v.contact(px, pz, fx, fz, pen, 0.1, 0.45); v.lastImpact = Math.max(v.lastImpact || 0, -vn * 0.5); st.stepHits = (st.stepHits || 0) + 1;
        if (vn < -2.5) game.shake = Math.max(game.shake || 0, Math.min(0.6, -vn * 0.06));
      }
    }
    // gutter rail
    if (pins.length) {
      const sh = Math.sin(v.h), ch = Math.cos(v.h), wp = v.wp, m = v.S.mass;
      for (let i = 0; i < 4; i++) {
        if (st.pop[i] > 0) st.pop[i] -= H;
        const px = v.x + wp[i][0] * sh - wp[i][1] * ch, pz = v.z + wp[i][0] * ch + wp[i][1] * sh;
        rd.project(px, pz, v.hintS, _S); const j = _S.i, sdW = _S.t < 0 ? -1 : 1, d = Math.abs(_S.t) - rd.rw[j];
        const p = d > W0 * 0.6 && d < W1 + 0.04 ? pinAt(_S.s, sdW) : null;
        if (!p || (AIR && AIR.on && AIR.y > v.groundY + 0.3)) { st.inG[i] = 0; continue; }
        const hh = tr.head[j], nx = -Math.cos(hh) * sdW, nz = Math.sin(hh) * sdW;   // outward from the road, toward the gutter
        const rxp = px - v.x, rzp = pz - v.z, vpx = v.vx + v.r * rzp, vpz = v.vz - v.r * rxp, vn = vpx * nx + vpz * nz;
        const rn = rzp * -nx - rxp * -nz, k = 1 / (1 / m + rn * rn / v.Iz);
        let dv = 0;
        if (!st.inG[i]) {                                                           // a wheel arriving in the channel
          st.inG[i] = 1;
          if (vn > 4.2 && st.pop[i] <= 0) {                                         // clipped too hard: thrown out
            dv = vn * 1.5; st.pop[i] = 0.5; game.shake = Math.max(game.shake || 0, 0.35); v.lastImpact = Math.max(v.lastImpact || 0, 1.2 + vn * 0.1);
            if (AIR) { AIR.on = true; AIR.t = 0; AIR.sF = v.slopeF; AIR.sR = v.slopeR; AIR.vy = Math.max(AIR.vy || 0, 1.1); }
            game.audio && game.audio.play && game.audio.play('scrape', { intensity: 0.4, pos: { x: px, y: v.y || 0, z: pz } });
          }
        } else if (st.pop[i] <= 0) {
          if (vn > 0) dv = vn;                                                      // the far wall: the wheel cannot climb out outward
          else dv = Math.max(vn, -5.5);                                             // the near wall holds the slide (a limit: beyond it the wheel hops out)
          if (vn < -9) { st.pop[i] = 0.4; dv = 0; }
        }
        if (dv !== 0) { const J = dv * k; v.vx -= J * nx / m; v.vz -= J * nz / m; v.r += rn * J / v.Iz; }
      }
    }
    if (!sc || !R || R.free) return;
    const s = v.hintS;
    // the Staircase: consecutive switchbacks drifted through their apex in one unbroken chain pay a rising combo, each tier as
    // it is reached; an apex counts once per run (new ground only: backing up or a reset never pays it again)
    st.t = (st.t || 0) + H; if (sc.drifting) st.driftT = st.t; else if (st.driftT === undefined) st.driftT = -1e9;
    if (stairApex.length >= 2) {
      while (st.stairNext < stairApex.length && s > stairApex[st.stairNext]) {
        const k = st.stairNext++; if (k < st.stairDone) continue; st.stairDone = k + 1;
        if (s - stairApex[k] > 30) { st.stairN = 0; continue; }   // (a jump past it, a respawn ahead: not driven)
        if (st.t - st.driftT < 0.5) st.stairN++; else st.stairN = 0;   // drifted through it (within half a second of the apex)
        const T = STAIR_TIERS[st.stairN]; if (T) { sc.score += T[1]; sc.push(`${T[0]} +${T[1].toLocaleString('en-US')}`, 'bank'); }
      }
      if (st.stairN > 0 && stairApex[st.stairNext] !== undefined && s > stairApex[st.stairNext] - 5 && st.t - st.driftT > 3.5) st.stairN = 0;   // the link window: the legs between them are ~3 s, longer than the scoring's 1 s bank, so the combo holds across them; straight-lined through one (no drift for 3.5 s into its apex) it breaks
      if (s < stairApex[0] - 60) st.stairNext = 0;
    }
    // (DAM DRIFT is scoring.js's x2 on the 'dam' tag now; game.js sets extrasState.damDone)
    // LOOP BRIDGE: both turns of the loop in a drift (most of the way), without touching the rails
    if (loopR) {
      const imp = v.lastImpact || 0;
      if (s > loopR.s0 && s < loopR.s1) { st.loopIn += H; if (sc.drifting) st.loopDrift += H; if (imp > st.imp + 0.2) st.loopHit = true; }
      else if (s >= loopR.s1 && !st.loopDone && st.loopIn > 3) { st.loopDone = true; if (!st.loopHit && st.loopDrift / st.loopIn > 0.6) { sc.score += 2500; sc.push('LOOP BRIDGE +2,500', 'bank'); } }
      else if (s < loopR.s0 - 20) { st.loopIn = 0; st.loopDrift = 0; st.loopHit = false; st.loopDone = false; }
      st.imp = imp;
    }
  };
  level.sakuraExtras = stats;
  return stats;
}

// ---- the dam: a narrow concrete crest flush with the road (no walls: its edges are the drop), the downstream face (aged
// concrete, formwork lifts, streaks, moss) down to the river, the upstream face into the reservoir with its waterline, the
// reservoir itself (deep water: depth colour, small waves, reflections, a shoreline), a gated spillway with its chute down the
// face, the bottom outlet
async function buildDam(level, A, dam, cA = dam.s0, cB = dam.s1) {
  const tr = level.track, road = level.road, T = level.terrain, out = {}, ds = tr.ds;
  const sm = (dam.s0 + dam.s1) / 2, ym = tr.y(sm), h = tr.heading(sm), im = Math.round(sm / ds);
  const dh = tr.heading(dam.s1) - tr.heading(dam.s0), dn = Math.atan2(Math.sin(dh), Math.cos(dh)) > 0 ? -1 : 1, up = -dn;   // an arch dam bows upstream: the reservoir on the outside of the curve
  const e = road.rw[im] + 0.06;
  const list = []; for (let s = cA; s < cB; s += 1) list.push(s); list.push(cB - 0.001);   // the faces end with the crest (the gorge walls take them)
  const yOf = (s, t, yy) => { const y2 = road.opts.yRoadAt ? road.opts.yRoadAt(s, yy) : null; return y2 ?? yy; };   // [damfix] the crest's level to the second drop
  const mC = new THREE.MeshStandardMaterial({ map: concreteTex(0), roughness: 0.92, metalness: 0, side: THREE.DoubleSide }); mC.name = 'gapB:dam-concrete';
  // the crest: concrete slabs over the road's width, a joint every 10 m, an expansion joint where the asphalt ends
  // [damfix] from the first drop to the second (it began 3 m past the first and ended 3 m short of the second: asphalt between),
  // its top edges rounded (crestProf), the faces carrying on down from the rounding
  { const cl = []; for (let s = cA; s < cB - ds; s += 1) cl.push(s); cl.push(cB - ds);
    const g = ribbon(level, cl, crestProf(e), 10), U = g.attributes.uv; for (let k = 0; k < U.count; k++) U.setX(k, U.getX(k) - cA / 10);
    const m = new THREE.MeshStandardMaterial({ map: crestTex(), roughness: 0.9, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.name = 'gapB:dam-crest';
    mesh(level, g, m, 'gapB:dam-crest', false); }
  // the downstream face (one texture over its whole height) and the upstream face (a waterline, the bathtub ring above it)
  const floorAt = (s) => { const p = road.pose(s, dn * (e + 8), {}); return T ? T.height(p.x, p.z) : tr.y(s) - 40; };
  let lowest = 1e9; for (const s of list) lowest = Math.min(lowest, floorAt(s) - tr.y(s));
  const H = Math.max(20, -lowest + 4), waterY = ym - 4.2;
  const face = (P, tex, name) => {
    const g = ribbon(level, list, P, 9.6, yOf), np = P.length, run = [0]; for (let k = 1; k < np; k++) run.push(run[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    const lo = Math.min(...P.map((q) => q[1])), hi = Math.max(...P.map((q) => q[1])), U = g.attributes.uv; for (let k = 0; k < U.count; k++) U.setY(k, (P[k % np][1] - lo) / (hi - lo));
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.93, metalness: 0, side: THREE.DoubleSide }); m.name = name; return mesh(level, g, m, name);
  };
  face([[dn * e, 0.014 - CREST_R], [dn * (e + 0.05), -0.3], [dn * (e + 0.15), -1.2], [dn * (e + 0.15 + H * 0.06), -H]], damFaceTex(H), 'gapB:dam-face');
  const Hu = ym - waterY + 9;
  face([[up * (e + 0.12), -Hu], [up * (e + 0.05), -0.3], [up * e, 0.014 - CREST_R]], upFaceTex(Hu, ym - waterY), 'gapB:dam-upface');
  // the reservoir
  out.reservoir = reservoir(level, { sm, h, e, up, waterY, c: road.pose(sm, up * (e + 62), {}), side: up });
  // [res2] (the gated spillway is gone: its radial gates stood through the downstream face as odd half cylinders, its piers as
  // blocks on the crest; the bottom outlet below releases the water)
  { // below the dam: the river (a calm dark pool over the sea's shallows, its edges fading into them) and the bottom outlet
    const ox = dn * -Math.cos(h), oz = dn * Math.sin(h);
    // [res2] the tailwater: the flat gorge floor under the dam holds a shallow pool (the same water as the reservoir: depth colour,
    // shore foam, waves, a dirt bed, nothing growing in it), so the face goes down into water instead of into a forest; its
    // level is a metre and a half over the floor's typical height (was a flat plane at the sea's level, under the ground here)
    const fl = []; for (let s = dam.s0 + 10; s < dam.s1 - 10; s += 6) for (const t of [14, 24, 36, 50]) { const p = road.pose(s, dn * (e + t), {}); if (T) fl.push(T.height(p.x, p.z)); }
    fl.sort((a, b) => a - b); const sea = level.def.biome && level.def.biome.sea ? level.def.biome.sea.level : -1e9;
    const riverY = Math.max(sea + 0.6, fl.length ? fl[Math.floor(fl.length * 0.3)] + 1.6 : ym + lowest + 1.6);
    out.tail = reservoir(level, { sm, h, e, up: dn, waterY: riverY, c: road.pose(sm, dn * (e + 70), {}), Lx: dam.s1 - dam.s0 + 120, Lz: 150, name: 'res2:tailwater', side: dn });
    const sO = dam.s0 + (dam.s1 - dam.s0) * 0.38, yc = riverY + 2.4, dy = yc - ym, tF = e + 0.15 + Math.max(0, -dy - 1.2) / (H - 1.2) * H * 0.06, b = road.pose(sO, dn * tF, {});
    const G = new THREE.Group(); G.position.set(b.x, yc, b.z); G.rotation.y = Math.atan2(ox, oz); G.name = 'gapB:dam-outlet'; level.root.add(G);
    const bx = (w, hh, d, z, y, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); o.position.set(0, y, z); o.castShadow = true; o.receiveShadow = true; G.add(o); return o; };
    bx(4.4, 3.8, 2.2, 0.3, 0, mC); bx(5.4, 0.35, 2.4, 0.4, 2.05, mC);
    bx(2.6, 2.2, 0.3, 1.3, -0.2, new THREE.MeshStandardMaterial({ color: 0x0b0c0c, roughness: 1 }));
    const sheetTex = canvasTex(64, 256, (x, w, hh) => { x.fillStyle = 'rgba(230,238,240,0.55)'; x.fillRect(0, 0, w, hh); for (let k = 0; k < 160; k++) { x.fillStyle = `rgba(255,255,255,${0.3 + hsh(k) * 0.6})`; x.fillRect(hsh(k * 2.3) * w, hsh(k * 4.1) * hh, 1 + hsh(k * 3) * 3, 10 + hsh(k * 5) * 40); } }, true);
    const sp = [], si = [], su = []; const N = 10, drop = yc - 1.2 - riverY;
    for (let k = 0; k <= N; k++) { const f = k / N, z = 1.45 + f * 3.2, y = -1.25 - drop * f * f; for (const xx of [-1.15 - f * 0.5, 1.15 + f * 0.5]) { sp.push(xx, y, z); su.push(xx > 0 ? 1 : 0, f * 2); } if (k) { const q = (k - 1) * 2; si.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
    const gS = new THREE.BufferGeometry(); gS.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); gS.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); gS.setIndex(si); gS.computeVertexNormals();
    const mS2 = new THREE.MeshStandardMaterial({ map: sheetTex, transparent: true, depthWrite: false, roughness: 0.3, side: THREE.DoubleSide, emissive: 0x5a6266 }); mS2.name = 'gapB:outlet-water';
    const oS = new THREE.Mesh(gS, mS2); oS.name = 'gapB:outlet-water'; G.add(oS);
    const foamTex = canvasTex(128, 128, (x, w, hh) => { x.clearRect(0, 0, w, hh); for (let k = 0; k < 500; k++) { const r = hsh(k * 1.7) * w * 0.5 * Math.sqrt(hsh(k * 2.9)), a = hsh(k * 3.3) * 6.283; x.fillStyle = `rgba(245,248,248,${(1 - r / (w * 0.5)) * 0.6})`; x.beginPath(); x.arc(w / 2 + Math.cos(a) * r, hh / 2 + Math.sin(a) * r, 1 + hsh(k) * 4, 0, 6.283); x.fill(); } });
    const mF = new THREE.MeshStandardMaterial({ map: foamTex, transparent: true, depthWrite: false, roughness: 0.6 });
    const oF = new THREE.Mesh(new THREE.CircleGeometry(4.5, 24), mF); oF.rotation.x = -Math.PI / 2; oF.position.set(0, riverY - yc + 0.05, 5.2); oF.name = 'gapB:outlet-foam'; G.add(oF);
    level.updaters.push((dt) => { sheetTex.offset.y -= (dt || 0.016) * 1.6; oF.rotation.z += (dt || 0.016) * 0.15; });
    // off the crest: the water fall (waterfall.js) lands in the reservoir or the river
    const prevW = level.waterY, sideOf = (s, x, z) => { const hh = tr.heading(s); return (x - tr.x(s)) * -Math.cos(hh) + (z - tr.z(s)) * Math.sin(hh) > 0 ? 1 : -1; };
    level.waterY = (x, z, s) => (s > cA - 0.5 && s < cB + 0.5 ? (sideOf(s, x, z) === up ? waterY : riverY) : prevW ? prevW(x, z, s) : -1e9);
    // [damfix] off the crest anywhere along it is a fall (waterfall.js overEdge asks level.edgeFall first): into the reservoir
    // upstream, down the face into the tailwater downstream, even where the gorge's rock under the edge stands over the water
    // (the car lands on it and slides: fallCollide); only the abutments' rock at the crest's own level is ground to drive on
    level.edgeFall = (s, t, x, z, yR) => {
      if (!(s > cA - 0.5 && s < cB + 0.5)) return undefined;
      if (T && T.height(x, z) > yR - 1.0) return null;
      return level.waterY(x, z, s);
    };
    // [damfix] the falling body (waterfall.js stepFall) against the dam: its faces are solid (the downstream one battered out 6 %),
    // so a car that goes over slowly scrapes down the face instead of falling through it; over rock (the gorge walls near the
    // abutments) it lands and slides. Real contacts: the velocity into the surface is taken out (a little bounce, friction).
    const tDown = (d) => (d <= 0.3 ? e + 0.05 * d / 0.3 : d <= 1.2 ? e + 0.05 + 0.1 * (d - 0.3) / 0.9 : e + 0.15 + (d - 1.2) * H * 0.06 / (H - 1.2));
    const tUp = (d) => (d <= 0.3 ? e + 0.05 * d / 0.3 : e + 0.05 + 0.07 * (d - 0.3) / Math.max(1, Hu - 0.3));
    const PJ = {}, BODY = 0.95, LIFT = 0.45;
    out.fall = { face: 0, rock: 0 };
    level.fallCollide = (F, hStep) => {
      if (!(F.s > cA - 1 && F.s < cB + 1)) return;
      const c = F.com, V = F.vel; road.project(c.x, c.z, F.s, PJ);
      if (PJ.s > cA && PJ.s < cB) {
        // the body's half-width off the face: small while it is still tipping over the edge (the inner side up), all of it from a
        // metre down; inside it, a penalty contact pushes it out (a few m/s at most: no jump) and takes out the speed into the face
        const sd = PJ.t < 0 ? -1 : 1, depth = tr.y(PJ.s) - c.y, tf = (sd === dn ? tDown : tUp)(Math.max(0, depth)) + Math.min(BODY, 0.3 + Math.max(0, depth) * 0.65), at = Math.abs(PJ.t);
        if (depth > -1.0 && at < tf) {
          const hh = tr.heading(PJ.s), nx = -Math.cos(hh) * sd, nz = Math.sin(hh) * sd, vn = V.x * nx + V.z * nz, pen = tf - at, want = Math.min(2.5, pen * 6);
          if (vn < want) { V.x += (want - vn) * nx; V.z += (want - vn) * nz; if (vn < 0) { V.y *= 0.97; F.w.multiplyScalar(0.92); } }
          const dp = Math.min(pen, 0.01); c.x += nx * dp; c.z += nz * dp;
          out.fall.face++;
        }
      }
      if (F.tw < 0 && T) {
        const g0 = T.height(c.x, c.z); if (c.y >= g0 + LIFT) return;
        const gx = T.height(c.x + 0.5, c.z) - T.height(c.x - 0.5, c.z), gz = T.height(c.x, c.z + 0.5) - T.height(c.x, c.z - 0.5), nl = Math.hypot(gx, 1, gz), nx = -gx / nl, ny = 1 / nl, nz = -gz / nl;
        c.y = g0 + LIFT; const vn = V.x * nx + V.y * ny + V.z * nz;
        if (vn < 0) { V.x -= 1.2 * vn * nx; V.y -= 1.2 * vn * ny; V.z -= 1.2 * vn * nz; F.w.multiplyScalar(0.85); }
        const vt = Math.hypot(V.x, V.y, V.z), dec = 0.55 * 9.81 * ny * hStep; if (vt > 1e-6) V.multiplyScalar(Math.max(0, 1 - dec / vt));
        out.fall.rock++;
      }
    };
    out.river = { y: +riverY.toFixed(1) };
  }
  out.dam = { s0: Math.round(dam.s0 - road.sStart), s1: Math.round(dam.s1 - road.sStart), crest: +(2 * e).toFixed(2), face: Math.round(H), waterY: +waterY.toFixed(1) };
  return out;
}
// ---- the Akabashi: a red steel deck-arch bridge (a common Japanese mountain-road type, vermilion paint): two box-section ribs
// spring from the gorge walls and rise to just under the deck, spandrel columns stand on them every 6 m, cross bracing ties
// the ribs, a concrete deck with fascia beams, vermilion railings on both edges, concrete abutments at the ends
function buildArch(level, R, G) {
  const tr = level.track, road = level.road, T = level.terrain, ds = tr.ds;
  const rw0 = road.rw[Math.round((R.s0 + R.s1) / 2 / ds)], e = rw0 + 0.75;
  const red = new THREE.MeshStandardMaterial({ map: redSteelTex(), color: 0xffffff, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }); red.name = 'gapB:arch-red';
  const mC = new THREE.MeshStandardMaterial({ map: concreteTex(14), roughness: 0.9, metalness: 0, side: THREE.DoubleSide }); mC.name = 'gapB:arch-concrete';
  const list = []; for (let s = R.s0 - 1; s <= R.s1 + 1; s += 1) list.push(s);
  road.wallLine(Math.round((R.s0 - 1) / ds), Math.round((R.s1 + 1) / ds), () => e - 0.17); road.deckEdge(R.s0 - 1, R.s1 + 1, e);   // [brgwall] the railings' inner face is the wall (the line was the guardrail's, rw + 1.1: half a metre outside the railing, past the deck's edge)
  // the deck: slab edges, fascia beams, the soffit
  mesh(level, ribbon(level, list, [[-rw0 - 0.02, -0.03], [-e, -0.03], [-e, -1.1], [-e + 0.6, -1.5], [e - 0.6, -1.5], [e, -1.1], [e, -0.03], [rw0 + 0.02, -0.03]], 4), mC, 'gapB:arch-deck');
  // railings: a top rail and a mid rail (ribbons), posts every 2 m (instanced)
  for (const sd of [-1, 1]) for (const [y0, hh] of [[1.0, 0.1], [0.55, 0.06]]) {
    const t0 = sd * (e - 0.12); mesh(level, ribbon(level, list, sd > 0 ? [[t0 - 0.05, y0], [t0 - 0.05, y0 + hh], [t0 + 0.05, y0 + hh], [t0 + 0.05, y0], [t0 - 0.05, y0]] : [[t0 - 0.05, y0], [t0 + 0.05, y0], [t0 + 0.05, y0 + hh], [t0 - 0.05, y0 + hh], [t0 - 0.05, y0]], 2), red, 'gapB:arch-rail');
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0), boxes = [];
  const box = (x, y, z, sx, sy, sz, yaw) => boxes.push([x, y, z, sx, sy, sz, yaw]);
  for (let s = R.s0; s <= R.s1; s += 2) for (const sd of [-1, 1]) { const p = road.pose(s, sd * (e - 0.12), {}); box(p.x, tr.y(s) + 0.55, p.z, 0.09, 1.1, 0.09, tr.heading(s)); }
  // the arch under the gorge span
  const a0 = G.s0 - 6, a1 = G.s1 + 6, L = a1 - a0, rise = Math.min(26, L * 0.24), ribT = rw0 - 0.4;
  const chord = (s) => tr.y(a0) + (tr.y(a1) - tr.y(a0)) * (s - a0) / L - 2.0;
  const archY = (s) => { const u = (s - a0) / L * 2 - 1; return chord(s) - rise * u * u; };
  const rib = (sd) => {   // a 0.9 x 1.3 box section swept along the arch
    const pos = [], uv = [], idx = [], N = 48, w = 0.45, h = 0.65;
    for (let k = 0; k <= N; k++) {
      const s = a0 + L * k / N, p = road.pose(s, sd * ribT, {}), hh = tr.heading(s), rx = -Math.cos(hh), rz = Math.sin(hh), y = archY(s);
      const sl = (archY(Math.min(a1, s + 0.5)) - archY(Math.max(a0, s - 0.5))) / 1.0, fx = Math.sin(hh), fz = Math.cos(hh), nl = Math.hypot(1, sl), ny = 1 / nl, nf = -sl / nl;   // the section's up, square to the rib
      for (const [cu, cv] of [[-w, -h], [w, -h], [w, h], [-w, h]]) pos.push(p.x + rx * cu + fx * nf * cv, y + ny * cv, p.z + rz * cu + fz * nf * cv);
      for (let c = 0; c < 4; c++) uv.push(k / N * L / 3, c / 4);
      if (k) for (let c = 0; c < 4; c++) { const a = (k - 1) * 4 + c, b = (k - 1) * 4 + (c + 1) % 4, cc = k * 4 + c, d = k * 4 + (c + 1) % 4; idx.push(a, cc, b, b, cc, d); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return mesh(level, g, red, 'gapB:arch-rib');
  };
  rib(-1); rib(1);
  // spandrel columns from the ribs up to the deck, cross bracing between the ribs
  for (let s = a0 + 6; s < a1 - 3; s += 6) {
    const top = tr.y(s) - 1.5, bot = archY(s) + 0.6, hh = top - bot; if (hh < 0.6) continue;
    for (const sd of [-1, 1]) { const p = road.pose(s, sd * ribT, {}); box(p.x, bot + hh / 2, p.z, 0.55, hh, 0.55, tr.heading(s)); }
    const c = road.pose(s, 0, {}); box(c.x, top - 0.35, c.z, 2 * ribT, 0.4, 0.35, tr.heading(s));   // the cap beam under the deck
  }
  for (let s = a0 + 9; s < a1 - 6; s += 12) { const c = road.pose(s, 0, {}); box(c.x, archY(s), c.z, 2 * ribT, 0.5, 0.45, tr.heading(s)); }
  const geo = new THREE.BoxGeometry(1, 1, 1), im = new THREE.InstancedMesh(geo, red, boxes.length);
  boxes.forEach(([x, y, z, sx, sy, sz, yaw], i) => { Q.setFromAxisAngle(UPV, yaw); im.setMatrixAt(i, M.compose(V.set(x, y, z), Q, S.set(sx, sy, sz))); });
  im.castShadow = true; im.receiveShadow = true; im.name = 'gapB:arch-steel'; level.root.add(im);
  // abutments: concrete blocks at the springings and under the deck ends
  for (const [s, dir] of [[a0, 1], [a1, -1]]) {
    const c = road.pose(s, 0, {}), yTop = tr.y(s) - 1.5, yS = archY(s) - 2.5, h = tr.heading(s);
    const o = new THREE.Mesh(new THREE.BoxGeometry(2 * e + 1.4, yTop - yS, 7), mC); o.position.set(c.x - Math.sin(h) * dir * 2.5, (yTop + yS) / 2, c.z - Math.cos(h) * dir * 2.5); o.rotation.y = h; o.castShadow = o.receiveShadow = true; o.name = 'gapB:arch-abutment'; level.root.add(o);
  }
  return { s0: Math.round(R.s0 - road.sStart), span: Math.round(L), rise: Math.round(rise), steel: boxes.length };
}
function redSteelTex() {
  return canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = 'rgb(176,40,30)'; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 900; k++) { const v = hsh(k); x.fillStyle = `rgba(${v < 0.5 ? '120,24,18' : '205,70,52'},${0.08 + hsh(k * 3) * 0.12})`; x.fillRect(hsh(k * 2.1) * w, hsh(k * 3.7) * h, 1 + hsh(k * 5) * 4, 1 + hsh(k * 7) * 3); }
    for (let k = 0; k < 14; k++) { x.fillStyle = 'rgba(70,40,25,0.16)'; x.fillRect(hsh(k * 9.1) * w, hsh(k * 4.4) * h, 2, 10 + hsh(k) * 40); }   // rust weeping at the bolts
  }, true);
}

// ---- the viewpoint pull-off before the dam: a round cul-de-sac bulb (shapeDamWidth), no centre line on it; three lamps and a
// trash can along its landward edge, a bench at its far corner facing the view: along the crest to the dam, the reservoir and
// the gorge. [damfix] (was a straight 14 m wide lay-by ending square at the drop, the bench side-on to the road)
async function buildViewpoint(level, A, V) {
  const tr = level.track, road = level.road, T = level.terrain, B = tr.bulb || { sc: (V.s0 + V.s1) / 2, R: tr.val('rw', (V.s0 + V.s1) / 2), s0: V.s0, s1: V.s1 };
  if (road.uniforms && road.uniforms.uNoC) road.uniforms.uNoC.value.set(B.s0 - 2, B.s1 + 1);
  const rwAt = (s) => tr.val('rw', s);
  const fall = (sd) => { const p = road.pose(B.sc, sd * (B.R + 6), {}); return T ? tr.y(B.sc) - T.height(p.x, p.z) : 0; };
  const sd = fall(-1) < fall(1) ? -1 : 1, out = { side: sd }, S = {};   // landward: the side that falls away least
  const at = (s, off, yaw) => { const p = road.pose(s, sd * (rwAt(s) + off), {}); return [p.x, road.surface(p.x, p.z, s, S).y + 0.02, p.z, yaw, 1, null, s]; };
  // the inward normal of the landward edge at s (the edge curves round the bulb): the lamps' arms reach over the pad
  const inYaw = (s) => { const d = (rwAt(s + 1) - rwAt(s - 1)) / 2, h = tr.heading(s), Dx = d * Math.sin(h) + sd * Math.cos(h), Dz = d * Math.cos(h) - sd * Math.sin(h); return Math.atan2(Dx, Dz); };
  const lampS = [B.sc - 13, B.sc - 5, B.sc + 1.5];
  out.lamps = await instProp(level, A, 'st_lamp', lampS.map((s) => at(s, 1.4, inYaw(s) + Math.PI / 2)), {});   // (the model's arm is +90 deg from its yaw)
  for (const s of lampS) { const p = road.pose(s, sd * (rwAt(s) + 1.4), {}); level.solids.push({ x: p.x, z: p.z, r: 0.14, rigid: true }); }
  // the bench (its seat faces the model's -X) just off the bulb's far corner on the open side, where the edge has turned round
  // toward the dam, looking along the crest at the middle of the dam: the curve of the crest, the reservoir on one hand and the
  // gorge on the other (both corners of the bulb have the abutments' rock banks beside them: the view is ahead)
  const sO = -sd, sB = B.sc + 7, ex = road.pose(sB, sO * rwAt(sB), {}), d = (rwAt(sB + 1) - rwAt(sB - 1)) / 2, hB = tr.heading(sB);
  let nx = -(d * Math.sin(hB) + sO * Math.cos(hB)), nz = -(d * Math.cos(hB) - sO * Math.sin(hB)); const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;   // the edge's outward normal
  const bp = road.pose(B.sc + 5, sd * (rwAt(B.sc + 5) - 1.1), {}), bx = bp.x, bz = bp.z, ST = tr.steps || [], cm = road.pose(ST.length > 1 ? (ST[0].s + ST[ST.length - 1].s) / 2 : B.s1 + 80, 0, {}), fx = cm.x - bx, fz = cm.z - bz;
  out.bench = await instProp(level, A, 'fu_bench', [[bx, road.surface(bx, bz, sB, S).y + 0.02, bz, Math.atan2(fz, -fx), 1, null, sB]], {});
  level.solids.push({ x: bx, z: bz, r: 0.8, rigid: true });   // the bench is solid
  out.benchFacing = Math.round(((Math.atan2(fx, fz) - hB) * 180 / Math.PI + 540) % 360 - 180);   // deg from the road's heading (+ left)
  out.bin = await instProp(level, A, 'fu_trashcan', [at(B.sc + 3.3, 0.8, 0)], {});
  out.bulb = { R: B.R, sc: Math.round(B.sc - road.sStart) };
  return out;
}

// ---- the Loop Bridge: a concrete viaduct under the road the whole way round (a box girder: the deck's edge beams, the soffit,
// a walkway strip outside the guardrail), round piers down to the ground every ~22 m, but never one through the deck below
function buildLoop(level, R) {
  const tr = level.track, road = level.road, T = level.terrain, ds = tr.ds;
  const rwAt = (s) => road.rw[Math.max(0, Math.min(road.n - 1, Math.round(s / ds)))];
  const list = []; for (let s = R.s0 - 2; s <= R.s1 + 2; s += 1) list.push(s);
  const e = rwAt((R.s0 + R.s1) / 2) + 1.6, r0 = rwAt((R.s0 + R.s1) / 2);
  road.deckEdge(R.s0 - 2, R.s1 + 2, e);   // [brgwall] the deck's flat top out to its edge (outside the guardrail) is the car's ground
  const mC = new THREE.MeshStandardMaterial({ map: concreteTex(10), roughness: 0.9, metalness: 0, side: THREE.DoubleSide }); mC.name = 'gapB:loop-concrete';
  const prof = [[-r0 - 0.02, -0.03], [-e, -0.03], [-e, -1.0], [-e + 1.0, -1.9], [e - 1.0, -1.9], [e, -1.0], [e, -0.03], [r0 + 0.02, -0.03]];
  mesh(level, ribbon(level, list, prof, 4), mC, 'gapB:loop-deck');
  // piers
  const piers = []; const lower = [];
  for (let s = R.s0 + 10; s < R.s1 - 4; s += 22) {
    const p = road.pose(s, 0, {}), yb = tr.y(s) - 1.9, g = T ? T.height(p.x, p.z) : yb - 30;
    if (g > yb - 2.5) continue;
    let blocked = false;   // another part of the road under this spot (the turn below): no pier through it
    for (let s2 = R.s0 - 60; s2 < R.s1 + 100 && !blocked; s2 += 2) { if (Math.abs(s2 - s) < 40) continue; if (tr.y(s2) > tr.y(s) - 2) continue; if (Math.hypot(tr.x(s2) - p.x, tr.z(s2) - p.z) < rwAt(s2) + 3.5) blocked = true; }
    if (blocked) continue;
    piers.push([p.x, g - 1, p.z, yb - g + 1]);
  }
  if (piers.length) {
    const geo = new THREE.CylinderGeometry(1.15, 1.35, 1, 18, 1); geo.translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(geo, mC, piers.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
    piers.forEach(([x, y, z, h], i) => im.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(1, h, 1))));
    im.castShadow = true; im.receiveShadow = true; im.name = 'gapB:loop-piers'; level.root.add(im);
    // (no colliders: level.solids are 2D, and the piers stand right under the deck the car drives on)
  }
  // the water under it: the gorge floor lies under the sea's level, so the sea fills it as shallows (bright foam and glare);
  // a calm pool over them, like the reservoir's water, fading into the sea at its edges
  let wet = null; const sea = level.def.biome && level.def.biome.sea ? level.def.biome.sea.level : null;
  if (sea != null) { let cx = 0, cz = 0, n = 0; for (let s = R.s0; s <= R.s1; s += 8) { cx += tr.x(s); cz += tr.z(s); n++; }
    wet = reservoir(level, { sm: (R.s0 + R.s1) / 2, h: tr.heading(R.s0), e: 0, up: 1, waterY: sea + 0.5, c: { x: cx / n, z: cz / n }, Lx: 560, Lz: 560, name: 'gapB:loop-water' }); }
  return { s0: Math.round(R.s0 - road.sStart), s1: Math.round(R.s1 - road.sStart), piers: piers.length, water: wet };
}
// the crest slabs: broom-finished concrete, a sawn joint at u = 0 (every 10 m), tyre polish in the wheel paths, a crack or two
function crestTex() {   // weathered slabs: mottled pale concrete, exposed aggregate, rain and rust stains, tyre polish, a sawn joint at u = 0
  return canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = 'rgb(168,165,157)'; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 70; k++) { const cx = hsh(k * 3.1) * w, cy = hsh(k * 5.3) * h, rr = 20 + hsh(k * 7.7) * 70, g = x.createRadialGradient(cx, cy, 0, cx, cy, rr), d = hsh(k * 2.9) < 0.6; g.addColorStop(0, d ? 'rgba(95,92,84,0.16)' : 'rgba(205,202,192,0.14)'); g.addColorStop(1, 'rgba(128,128,120,0)'); x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); }
    for (let k = 0; k < 9000; k++) { const g = 105 + hsh(k) * 90; x.fillStyle = `rgba(${g | 0},${g - 3 | 0},${g - 9 | 0},${0.18 + hsh(k * 9) * 0.2})`; x.fillRect(hsh(k * 2.1) * w, hsh(k * 3.7) * h, 1 + hsh(k * 5) * 1.6, 1 + hsh(k * 7) * 1.6); }
    for (const c of [0.3, 0.7]) { const g = x.createLinearGradient(0, h * (c - 0.07), 0, h * (c + 0.07)); g.addColorStop(0, 'rgba(60,58,54,0)'); g.addColorStop(0.5, 'rgba(60,58,54,0.13)'); g.addColorStop(1, 'rgba(60,58,54,0)'); x.fillStyle = g; x.fillRect(0, h * (c - 0.07), w, h * 0.14); }
    for (let k = 0; k < 12; k++) { x.fillStyle = `rgba(110,70,40,${0.05 + hsh(k) * 0.06})`; x.beginPath(); x.ellipse(hsh(k * 4.3) * w, hsh(k * 6.1) * h, 8 + hsh(k) * 22, 4 + hsh(k * 2) * 8, hsh(k * 3) * 3, 0, 6.283); x.fill(); }
    x.fillStyle = 'rgba(38,36,32,0.8)'; x.fillRect(0, 0, 3, h); x.fillStyle = 'rgba(255,255,250,0.18)'; x.fillRect(3, 0, 1, h);
    x.strokeStyle = 'rgba(45,43,40,0.45)'; x.lineWidth = 1; for (let k = 0; k < 4; k++) { x.beginPath(); let px = 40 + hsh(k * 7) * 430, py = 0; x.moveTo(px, py); while (py < h) { px += (hsh(py * 0.3 + k) - 0.5) * 12; py += 6; x.lineTo(px, py); } x.stroke(); }
    for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(62,72,40,${0.1 + hsh(k) * 0.12})`; x.fillRect(hsh(k * 3.3) * w, hsh(k) < 0.5 ? 0 : h - 5, 6 + hsh(k * 5) * 26, 5); }
  }, true);
}
// the upstream face: v 0 at the foot (under water), 1 at the crest; the waterline wl metres under the crest
function upFaceTex(Hu, wl) {
  return canvasTex(256, 512, (x, w, h) => {
    const yW = h * wl / Hu;
    x.fillStyle = 'rgb(140,138,130)'; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 3000; k++) { const g = 105 + hsh(k) * 65; x.fillStyle = `rgba(${g | 0},${g - 3 | 0},${g - 9 | 0},0.22)`; x.fillRect(hsh(k * 2.1) * w, hsh(k * 3.7) * h, 1 + hsh(k * 5) * 3, 1 + hsh(k * 7) * 3); }
    for (let y = 1.2 * h / Hu; y < h; y += 1.2 * h / Hu) { x.fillStyle = 'rgba(40,38,34,0.28)'; x.fillRect(0, y, w, 1.5); }
    let gr = x.createLinearGradient(0, yW - h * 1.4 / Hu, 0, yW); gr.addColorStop(0, 'rgba(225,222,210,0)'); gr.addColorStop(1, 'rgba(225,222,210,0.35)'); x.fillStyle = gr; x.fillRect(0, yW - h * 1.4 / Hu, w, h * 1.4 / Hu);   // the bathtub ring of drawdowns
    x.fillStyle = 'rgba(42,48,34,0.85)'; x.fillRect(0, yW - 3, w, 7);   // algae at the waterline
    gr = x.createLinearGradient(0, yW, 0, h); gr.addColorStop(0, 'rgba(36,52,40,0.75)'); gr.addColorStop(1, 'rgba(20,32,28,0.95)'); x.fillStyle = gr; x.fillRect(0, yW + 4, w, h - yW);
    for (let k = 0; k < 30; k++) { const xx = hsh(k * 9.1) * w, len = 20 + hsh(k * 4.4) * yW * 0.8, g2 = x.createLinearGradient(0, 0, 0, len); g2.addColorStop(0, 'rgba(38,36,30,0.25)'); g2.addColorStop(1, 'rgba(38,36,30,0)'); x.fillStyle = g2; x.fillRect(xx, 0, 2 + hsh(k) * 6, len); }
  }, true);
}
// the spillway chute: smooth darker concrete, wet, its floor joints
function chuteTex() {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = 'rgb(108,108,102)'; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 2500; k++) { const g = 80 + hsh(k) * 50; x.fillStyle = `rgba(${g | 0},${g | 0},${g - 5 | 0},0.25)`; x.fillRect(hsh(k * 2.1) * w, hsh(k * 3.7) * h, 1 + hsh(k * 5) * 3, 1 + hsh(k * 7) * 3); }
    for (let y = 0; y < h; y += 64) { x.fillStyle = 'rgba(20,20,18,0.5)'; x.fillRect(0, y, w, 2); }
    for (let k = 0; k < 30; k++) { x.fillStyle = 'rgba(30,40,30,0.12)'; x.fillRect(hsh(k * 3.1) * w, 0, 3 + hsh(k) * 10, h); }
  }, true);
}
// the reservoir: one quad over the basin; a baked depth map (water level minus the ground) gives the colour (shallow green to
// deep blue-black), the shore (a fade and a thin line of foam where it laps), and the waves are a normal perturbation so it
// reflects the sky and the sun like real water.
// [res2] The depth grid was drawn mirrored across the dam's axis (uv.v ran away from the basin): the water stood over the
// gorge below the dam and the forest, the basin itself dry. Now v runs with r. The depth is a half-float texture (no 8-bit
// contour steps in the shore foam), 2-3 m texels; the waves are bigger: a swell that moves the surface (a 1.5 m grid) plus two
// scrolling layers of a tileable chop normal map, blended once (no stacked transparent sheets). The bed under it is plain
// dirt (a draped mesh), and nothing grows or stands under the water (resCull).
function chopTex() {   // tileable wind chop: a sum of integer-frequency waves on the torus, its normals in RG (signed, 0.5 = flat)
  const N = 256, hgt = new Float32Array(N * N), W = [];
  for (let k = 0; k < 48; k++) { const f = 2 + Math.floor(hsh(k * 3.1) * hsh(k * 1.3) * 22), a = hsh(k * 7.7) * 6.283; W.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), hsh(k * 5.9) * 6.283, 1 / (f + 2)]); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let h = 0; for (const [kx, kz, ph, am] of W) h += am * Math.sin((kx * i + kz * j) / N * 6.283 + ph); hgt[j * N + i] = h; }
  const d = new Uint8Array(N * N * 4), K = 2.6;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = hgt[j * N + ((i + 1) % N)] - hgt[j * N + ((i + N - 1) % N)], dz = hgt[((j + 1) % N) * N + i] - hgt[((j + N - 1) % N) * N + i], o = (j * N + i) * 4;
    d[o] = Math.max(0, Math.min(255, 128 - dx * K * 128)); d[o + 1] = Math.max(0, Math.min(255, 128 - dz * K * 128)); d[o + 2] = 255; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
let CHOP = null;
function reservoir(level, { sm, h, e, up, waterY, c: c0 = null, Lx = 360, Lz = 170, name = 'gapB:reservoir', side = 0 }) {   // side: only water on this side of the road near sm (the dam)
  const road = level.road, T = level.terrain, c = c0 || road.pose(sm, up * (e + 80), {}), NX = Math.min(256, Math.round(Lx / 2.2)), NZ = Math.min(256, Math.round(Lz / 2.2));
  const fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h) * up, rz = Math.sin(h) * up;   // along the dam, away from it
  // the depth grid, then only the basin connected to the dam (a flood fill from it): never through a ridge into another valley,
  // and never over another stretch of road (a texel within 14 m of the course away from the dam is dry)
  const dep = new Float32Array(NX * NZ), tr = level.track, pq = {};
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const u = (i / (NX - 1) - 0.5) * Lx, v = (j / (NZ - 1) - 0.5) * Lz, x = c.x + fx * u + rx * v, z = c.z + fz * u + rz * v;
    let d = T ? waterY - T.height(x, z) : 10;
    if (d > 0 && side) { const q = tr.project(x, z, -1, pq); if (q.d < road.rw[Math.max(0, Math.min(road.n - 1, Math.round(q.s / tr.ds)))] + 14 && Math.abs(q.s - sm) > (side ? 90 : 0)) d = -1;
      else if (side && Math.abs(q.s - sm) < 140 && q.d < 400) { const pr = road.project(x, z, q.s, {}); if (pr && Math.sign(pr.t) !== side) d = -1; } }
    if (d > 0 && !side) { const q = tr.project(x, z, -1, pq); if (q.d < road.rw[Math.max(0, Math.min(road.n - 1, Math.round(q.s / tr.ds)))] + 4 && tr.y(q.s) < waterY + 1.5) d = -1; }   // [wall2] never over a road at or under the water's level
    dep[j * NX + i] = d;
  }
  const reach = new Uint8Array(NX * NZ), stack = []; let seed = -1, bd = 1e9;
  for (let k = 0; k < NX * NZ; k++) if (dep[k] > 0.5) { const i = k % NX, j = (k / NX) | 0, dd = (i - NX / 2) ** 2 + (j - (side ? 0.15 : 0.5) * NZ) ** 2; if (dd < bd) { bd = dd; seed = k; } }
  if (seed >= 0) { reach[seed] = 1; stack.push(seed); }
  while (stack.length) { const k = stack.pop(), i = k % NX, j = (k / NX) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue; const q = b * NX + a; if (!reach[q] && dep[q] > 0) { reach[q] = 1; stack.push(q); } } }
  const dat = new Uint16Array(NX * NZ * 4), H1 = THREE.DataUtils.toHalfFloat(1); let wet = 0;
  for (let k = 0; k < NX * NZ; k++) { const d = reach[k] ? dep[k] : Math.min(0, dep[k]); dat[k * 4] = THREE.DataUtils.toHalfFloat(Math.max(-2, Math.min(40, d))); dat[k * 4 + 3] = H1; if (reach[k] && d > 0) wet++; }
  const R = { c, fx, fz, rx, rz, Lx, Lz, NX, NZ, reach, dep, y: waterY, name };
  level.reservoirs = level.reservoirs || []; level.reservoirs.push(R);
  const dTex = new THREE.DataTexture(dat, NX, NZ, THREE.RGBAFormat, THREE.HalfFloatType); dTex.magFilter = dTex.minFilter = THREE.LinearFilter; dTex.needsUpdate = true;
  const g = new THREE.PlaneGeometry(Lx, Lz, Math.min(128, Math.round(Lx / 3)), Math.min(128, Math.round(Lz / 3))); g.rotateX(-Math.PI / 2);   // local x along the dam, local z away from it (after the yaw below)
  // [res2] the depth map is looked up from the world position (u along f, v along r), never from the plane's own uv (whose v ran
  // against r for one sign of `up`: the mirror)
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, envMapIntensity: 1.15, transparent: true, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 }); m.name = 'gapB:reservoir';   // [res2] the offset: a pool a few dm over the sea's sheet never z-fights it (the stripes over the Loop Bridge's water)
  CHOP = CHOP || chopTex();
  const Un = { tDepth: { value: dTex }, uTime: { value: 0 }, tChop: { value: CHOP }, uResA: { value: new THREE.Vector4(c.x, c.z, Lx, Lz) }, uResB: { value: new THREE.Vector4(fx, fz, rx, rz) }, uResN: { value: new THREE.Vector2(NX, NZ) } };
  chainCompile(m, (sh) => {
    Object.assign(sh.uniforms, Un);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        uniform sampler2D tDepth; uniform float uTime; uniform vec4 uResA, uResB; uniform vec2 uResN; varying vec2 vDU; varying vec3 vWW;
        vec2 resUV(vec2 w) { vec2 d = w - uResA.xy, t = vec2(dot(d, uResB.xy) / uResA.z + 0.5, dot(d, uResB.zw) / uResA.w + 0.5); return (t * (uResN - 1.0) + 0.5) / uResN; }   // grid point i sits on texel centre i
        // [res2] the swell: three long crests (8-26 m), up to ~0.35 m high, calmed toward the shore
        #define SW(dx, dz, k, w, a) { vec2 d = normalize(vec2(dx, dz)); float ph = dot(p, d) * k + uTime * w; hh += a * sin(ph); gg += d * (a * k * cos(ph)); }
        float swell(vec2 p, out vec2 gg) { float hh = 0.0; gg = vec2(0.0); SW(0.8, 0.6, 0.24, 1.25, 0.16) SW(-0.45, 0.9, 0.41, 1.7, 0.09) SW(0.95, -0.3, 0.75, 2.3, 0.05) return hh; }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 w0 = modelMatrix * vec4(transformed, 1.0); vec2 gg; float dd = texture2D(tDepth, resUV(w0.xz)).r; transformed.y += swell(w0.xz, gg) * smoothstep(0.2, 2.5, dd); }`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWW = (modelMatrix * vec4(transformed, 1.0)).xyz; vDU = resUV(vWW.xz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tDepth, tChop; uniform float uTime; varying vec2 vDU; varying vec3 vWW;
        float wD() { return texture2D(tDepth, vDU).r; }
        #define SW(dx, dz, k, w, a) { vec2 d = normalize(vec2(dx, dz)); float ph = dot(p, d) * k + uTime * w; hh += a * sin(ph); gg += d * (a * k * cos(ph)); }
        float swell(vec2 p, out vec2 gg) { float hh = 0.0; gg = vec2(0.0); SW(0.8, 0.6, 0.24, 1.25, 0.16) SW(-0.45, 0.9, 0.41, 1.7, 0.09) SW(0.95, -0.3, 0.75, 2.3, 0.05) return hh; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dW = wD(); vec3 shallow = vec3(0.17, 0.25, 0.19), deep = vec3(0.012, 0.045, 0.055);
        diffuseColor.rgb = mix(shallow, deep, smoothstep(0.3, 7.0, dW));
        float lap = 0.5 + 0.5 * sin(uTime * 1.3 + vWW.x * 0.35 + vWW.z * 0.27);
        float foam = (1.0 - smoothstep(0.05, 0.3 + 0.12 * lap, dW)) * smoothstep(0.0, 0.04, dW);
        foam *= 0.55 + 0.45 * texture2D(tChop, vWW.xz * 0.11 + uTime * 0.02).r;   // broken, not a painted line
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.82, 0.8), foam * 0.55);
        diffuseColor.a = smoothstep(0.0, 0.35, dW) * mix(0.6, 1.0, smoothstep(0.35, 2.2, dW)) * smoothstep(0.0, 0.04, min(min(vDU.x, 1.0 - vDU.x), min(vDU.y, 1.0 - vDU.y)));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 p = vWW.xz, gg; swell(p, gg); float calm = smoothstep(0.2, 2.5, dW);
          vec2 n1 = texture2D(tChop, p * 0.045 + vec2(uTime * 0.011, uTime * 0.006)).rg * 2.0 - 1.0;   // ~22 m tiles
          vec2 n2 = texture2D(tChop, p * 0.13 * mat2(0.8, -0.6, 0.6, 0.8) - vec2(uTime * 0.017, -uTime * 0.021)).rg * 2.0 - 1.0;   // ~8 m, turned
          float paws = 0.75 + 0.5 * smoothstep(-0.6, 0.8, sin(p.x * 0.031 + uTime * 0.12) * sin(p.y * 0.027 - uTime * 0.09));   // cat's paws: rougher and calmer patches
          vec2 gd = gg * calm + (n1 * 0.16 + n2 * 0.1) * paws * (0.4 + 0.6 * calm);
          float fd = clamp(length(vWW - cameraPosition) / 400.0, 0.0, 1.0); gd *= 1.0 - 0.6 * fd;   // far off it settles (no shimmer)
          vec3 nW = normalize(vec3(-gd.x, 1.0, -gd.y)); normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); }`);
  }, 'res2-reservoir');
  // (after rotateX the plane's local x is uv.u and local -z is uv.v: the yaw puts local x along the dam (f), local -z away from it (r))
  const o = new THREE.Mesh(g, m); o.position.set(c.x, waterY, c.z); o.rotation.y = Math.atan2(-fz, fx); o.name = name; o.receiveShadow = true; level.root.add(o);
  level.updaters.push((dt) => { Un.uTime.value += dt || 0.016; });
  return { wet: Math.round(wet / (NX * NZ) * 100), y: +waterY.toFixed(1) };
}
// [wall2] a low sea wall where the road runs close above the water: wherever the ground 6-14 m out on one side lies under the
// sea's level and the road is within 5 m of it, the bank is a battered concrete wall (moss low down, a lip 25 cm over the road
// edge) from 2 m under the water up to the road, instead of the terrain's slope into the water. Runs of 20 m+.
function seaWall(level) {
  const tr = level.track, road = level.road, T = level.terrain, sea = level.def.biome && level.def.biome.sea ? level.def.biome.sea.level : null; if (!T || sea == null) return null;
  const ds = tr.ds, out = []; let m = null;
  for (const sd of [-1, 1]) {
    let run = [];
    const flush = () => { if (run.length * 1 >= 20) {
        const rwAt = (s) => road.rw[Math.max(0, Math.min(road.n - 1, Math.round(s / ds)))], r0 = Math.max(...run.map(rwAt)), e = r0 + 0.6, tB = r0 + 3.0;
        const prof = [[sd * (r0 + 0.05), 0.0], [sd * e, 0.25], [sd * (e + 0.45), 0.25], [sd * tB, 0]];   // the lip and the top; the face's foot is placed by yOf
        const P = sd > 0 ? prof : prof.slice().reverse();
        m = m || Object.assign(new THREE.MeshStandardMaterial({ map: concreteTex(18), roughness: 0.92, metalness: 0, side: THREE.DoubleSide }), { name: 'wall2:seawall' });
        mesh(level, ribbon(level, run, P, 3, (s, t, yy) => (Math.abs(t) > r0 + 2.9 ? sea - 2.0 : yy)), m, 'wall2:seawall');
        out.push([Math.round(run[0] - road.sStart), Math.round(run[run.length - 1] - road.sStart), sd]); }
      run = []; };
    for (let s = road.sStart - 20; s < road.sFinish + 60; s += 1) {
      const i = Math.round(s / ds), y = tr.y(s), q = {}; let wet = y - sea < 5 && y - sea > 0.3;
      if (wet) for (const d of [6, 10, 14]) { road.pt(i, sd * (road.rw[i] + d), 0, q); if (T.height(q.x, q.z) > sea - 0.3) { wet = false; break; } }
      if (wet && !(tr.tags || []).some((g) => ['bridge', 'loop', 'dam', 'arch', 'tunnel'].includes(g.tag) && s > g.s0 - 4 && s < g.s1 + 4)) run.push(s); else flush();
    }
    flush();
  }
  return out;
}
// [res2] water depth at (x, z) in any reservoir's flooded basin (null if dry there)
function resAt(level, x, z) {
  for (const R of level.reservoirs || []) {
    const dx = x - R.c.x, dz = z - R.c.z, u = (dx * R.fx + dz * R.fz) / R.Lx + 0.5, v = (dx * R.rx + dz * R.rz) / R.Lz + 0.5;
    if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    const i = Math.round(u * (R.NX - 1)), j = Math.round(v * (R.NZ - 1)), k = j * R.NX + i;
    if (R.reach[k]) return R;
  }
  return null;
}
// [res2] the bed: a draped grid of plain dirt over every flooded texel (a few cm over the terrain), and nothing under the
// water: the scatter (trees, bushes, grass, rocks, logs) and the tree colliders in the flooded basin are taken out
async function resBed(level, A) {
  const T = level.terrain; if (!T || !level.reservoirs) return null;
  let m = null; try { const s = await A.loadTexSet('dirt', { repeat: 1 / 6 }); m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughness: 1, metalness: 0, color: new THREE.Color(0x8a7a66), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); } catch (e) { /* plain colour below */ }
  m = m || new THREE.MeshStandardMaterial({ color: 0x5a4c3c, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.name = 'res2:bed';
  let tris = 0;
  for (const R of level.reservoirs) {
    const { NX, NZ, reach } = R, pos = [], uv = [], idx = [], id = new Int32Array(NX * NZ).fill(-1), K = R.Lx * R.Lz > 150000 ? 2 : 1;   // the big pool: every other texel
    const wetN = (i, j) => { for (let b = -K; b <= K; b++) for (let a = -K; a <= K; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < NX && jj < NZ && reach[jj * NX + ii]) return true; } return false; };
    for (let j = 0; j < NZ; j += K) for (let i = 0; i < NX; i += K) {
      if (!wetN(i, j)) continue;
      const u = (i / (NX - 1) - 0.5) * R.Lx, v = (j / (NZ - 1) - 0.5) * R.Lz, x = R.c.x + R.fx * u + R.rx * v, z = R.c.z + R.fz * u + R.rz * v, y = T.height(x, z);
      if (y > R.y + 0.6) continue;   // the dry bank stays the terrain's own
      id[j * NX + i] = pos.length / 3; pos.push(x, y + 0.04, z); uv.push(x / 6, z / 6);
    }
    for (let j = 0; j + K < NZ; j += K) for (let i = 0; i + K < NX; i += K) { const a = id[j * NX + i], b = id[j * NX + i + K], c = id[(j + K) * NX + i], d = id[(j + K) * NX + i + K]; if (a < 0 || b < 0 || c < 0 || d < 0) continue; idx.push(a, c, b, b, c, d); }
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // the dirt only under the water: where the bed rises out of it the terrain's own ground takes over (its edge sits under the shore foam)
    mesh(level, g, m, R.name + '-bed', false); tris += idx.length / 3;
  }
  const under = (x, z) => { const R = resAt(level, x, z); return !!R && T.height(x, z) < R.y + 0.45; };
  const n = level.scatter ? level.scatter.cull(/./, under) : 0;
  let nS = 0; for (let i = level.solids.length - 1; i >= 0; i--) { const o = level.solids[i]; if (!o.rigid && under(o.x, o.z)) { level.solids.splice(i, 1); nS++; } }
  // the water, for the splash and sink (waterfall.js overWater) and for anything placed later (level.waterY)
  level.waterAt = (x, z) => { const R = resAt(level, x, z); return R && T.height(x, z) < R.y ? R.y : null; };
  const prevW = level.waterY; level.waterY = (x, z, s) => { const w = level.waterAt(x, z); return w != null ? w : prevW ? prevW(x, z, s) : -1e9; };
  return { tris, culled: n, solids: nS };
}

// ---- the cherry sections: more cherries close to the road, petals lying on the tarmac's edges and the shoulders (a ribbon
// with a petal texture), and petals kicked up and swirled in the car's wake (a 360-petal pool, one draw)
async function cherryZones(level, A) {
  const tr = level.track, road = level.road, len = road.sFinish - road.sStart, zones = [];
  for (const f of [0.08, 0.33, 0.61]) { const s0 = road.sStart + len * f; zones.push({ s0, s1: s0 + 240 }); }
  const free = (s) => !(tr.tags || []).some((g) => ['tunnel', 'bridge', 'shed', 'dam', 'damdrop', 'gpin', 'stair', 'gutter'].includes(g.tag) && s > g.s0 - 20 && s < g.s1 + 20);
  // trees: both sides, 3-11 m past the barrier line, where the ground is near the road's level
  const T = level.terrain, trees = [[], [], []], names = ['cherry_big', 'cherry_a', 'cherry_b'];
  for (const Z of zones) for (let s = Z.s0; s < Z.s1; s += 9) for (const sd of [-1, 1]) {
    if (!free(s) || hsh(s * 0.37 + sd) < 0.35) continue;
    const t = sd * (tr.val('rw', s) + 3.5 + hsh(s * 1.7 + sd) * 8), p = road.pose(s, t, {}), y = T ? T.height(p.x, p.z) : p.y;
    if (Math.abs(y - tr.y(s)) > 3.5 || tr.project(p.x, p.z, -1, {}).d < tr.val('rw', s) + 3) continue;
    trees[Math.floor(hsh(s * 3.1 + sd) * 3) % 3].push([p.x, y - 0.1, p.z, hsh(s) * 6.28, 0.85 + hsh(s * 2) * 0.35, null, s]);
  }
  let nT = 0; for (let k = 0; k < 3; k++) if (trees[k].length) nT += await instProp(level, A, names[k], trees[k], { chunk: 200, far: 600, cast: true });
  // fallen petals: single petals (a notched oval, slightly cupped, 4-6 cm), instanced, matte: scattered thinly over the
  // lanes, more along the edges and the shoulders where the wind leaves them, now and then a few together; one draw a zone
  const pg0 = (() => {
    const sh = new THREE.Shape(), N = 14;
    for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2, notch = 1 - 0.28 * Math.exp(-((Math.atan2(Math.sin(a), Math.cos(a))) ** 2) / 0.03);
      const x = Math.cos(a) * 0.5 * notch, z = Math.sin(a) * 0.32 * (0.75 + 0.25 * Math.cos(a)); k ? sh.lineTo(x, z) : sh.moveTo(x, z); }
    const g = new THREE.ShapeGeometry(sh, 2); g.rotateX(Math.PI / 2); const P = g.attributes.position;
    for (let k = 0; k < P.count; k++) P.setY(k, 0.06 * P.getZ(k) ** 2 * 10 + 0.02 * P.getX(k) ** 2 * 10);   // cupped, the tip lifted
    g.computeVertexNormals(); return g;
  })();
  const pmat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.1, side: THREE.DoubleSide }); pmat.name = 'gapB:petal';
  const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), E4 = new THREE.Euler(), V4 = new THREE.Vector3(), S4 = new THREE.Vector3(), C4 = new THREE.Color(), sf = {};
  let nP = 0, nI = 0;
  for (const Z of zones) {
    const rw = tr.val('rw', (Z.s0 + Z.s1) / 2), W = rw + 2.0, pts = [];
    for (let s = Z.s0, k = 0; s < Z.s1; s += 0.5, k++) {
      if (!free(s)) continue;
      for (let j = 0; j < 20; j++) {
        const q = k * 7.31 + j * 1.913, t = (hsh(q) * 2 - 1) * W;   // evenly over lanes, paint, edges, kerbs and shoulders
        if (hsh(q * 3.7) > 0.36) continue;
        const n = hsh(q * 5.1) < 0.12 ? 2 + Math.floor(hsh(q * 6.3) * 3) : 1;   // now and then a few together
        for (let c = 0; c < n; c++) pts.push([s + (hsh(q * 9 + c) - 0.5) * 0.3, t + (hsh(q * 11 + c) - 0.5) * 0.3, q + c]);
      }
    }
    if (!pts.length) continue;
    const im = new THREE.InstancedMesh(pg0, pmat, pts.length); let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9, bz0 = 1e9, bz1 = -1e9;
    pts.forEach(([s, t, q], i) => {
      const p = road.pose(s, t, {}); road.surface(p.x, p.z, s, sf); const y = sf.y + 0.014, sc = 0.042 + hsh(q * 13) * 0.02;   // (over the lane paint)
      Q4.setFromEuler(E4.set((hsh(q * 17) - 0.5) * 0.3, hsh(q * 19) * 6.283, (hsh(q * 23) - 0.5) * 0.3)); M4.compose(V4.set(p.x, y, p.z), Q4, S4.set(sc, sc, sc)); im.setMatrixAt(i, M4);
      const w = hsh(q * 29); im.setColorAt(i, C4.setRGB(0.98, 0.70 + w * 0.16, 0.80 + w * 0.1).multiplyScalar(0.9 + hsh(q * 31) * 0.1));   // pale pink to almost white, an old one browner
      bx0 = Math.min(bx0, p.x); bx1 = Math.max(bx1, p.x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); bz0 = Math.min(bz0, p.z); bz1 = Math.max(bz1, p.z);
    });
    im.boundingSphere = new THREE.Sphere(new THREE.Vector3((bx0 + bx1) / 2, (by0 + by1) / 2, (bz0 + bz1) / 2), Math.hypot(bx1 - bx0, by1 - by0, bz1 - bz0) / 2 + 1);
    im.castShadow = false; im.receiveShadow = true; im.name = 'gapB:petals-ground'; level.root.add(im); nP++; nI += pts.length;
  }
  // kicked-up petals: a pool of points with a petal sprite, spawned at the rear wheels inside a zone (more in a drift)
  const NP = 360, pp = new Float32Array(NP * 3), pv = new Float32Array(NP * 3), life = new Float32Array(NP), age = new Float32Array(NP).fill(1e9), sz = new Float32Array(NP);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  const sprite = canvasTex(32, 32, (x) => { x.clearRect(0, 0, 32, 32); x.fillStyle = 'rgba(250,200,220,1)'; x.beginPath(); x.ellipse(16, 16, 12, 7, 0.6, 0, 6.283); x.fill(); });
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tMap: { value: sprite } },
    vertexShader: 'attribute float aSize; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * 520.0 / max(0.5, -mv.z); vA = clamp(aSize * 30.0, 0.0, 1.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D tMap; varying float vA; void main(){ vec4 c = texture2D(tMap, gl_PointCoord); if (c.a < 0.4) discard; gl_FragColor = vec4(c.rgb * 0.9, c.a * vA); }' });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.name = 'gapB:petals-air'; level.root.add(pts);
  let head = 0, acc = 0;
  const inZone = (s) => zones.some((Z) => s > Z.s0 - 5 && s < Z.s1 + 5);
  level.updaters.push((dt) => {
    dt = Math.min(dt || 0.016, 0.05); const G = level.game, v = G && G.veh;
    if (v && inZone(v.hintS) && v.speed > 4) {
      const drift = G.scoring && G.scoring.drifting ? 1 : 0; acc += dt * (v.speed * 1.6 + drift * 60);
      const sh = Math.sin(v.h), ch = Math.cos(v.h);
      while (acc > 1) {
        acc -= 1; const k = head; head = (head + 1) % NP;
        const side = (k & 1) ? 1 : -1, bx = v.x - sh * 1.4 + ch * side * 0.75, bz = v.z - ch * 1.4 - sh * side * 0.75;
        pp[k * 3] = bx + (Math.random() - 0.5) * 0.6; pp[k * 3 + 1] = (v.y ?? tr.y(v.hintS)) + 0.05; pp[k * 3 + 2] = bz + (Math.random() - 0.5) * 0.6;
        pv[k * 3] = v.vx * 0.35 + (Math.random() - 0.5) * 2.2; pv[k * 3 + 1] = 0.8 + Math.random() * (1.6 + drift * 1.4); pv[k * 3 + 2] = v.vz * 0.35 + (Math.random() - 0.5) * 2.2;
        age[k] = 0; life[k] = 2.2 + Math.random() * 2.2; sz[k] = 0.045 + Math.random() * 0.035;
      }
    }
    const t = performance.now() * 0.001;
    for (let k = 0; k < NP; k++) {
      if (age[k] > life[k]) { if (sz[k] !== 0) { sz[k] = 0; } continue; }
      age[k] += dt; const o = k * 3, swirl = Math.sin(t * 3.1 + k) * 0.9, drag = Math.exp(-dt * 1.8);
      pv[o] = pv[o] * drag + Math.cos(t * 2.3 + k * 1.7) * swirl * dt * 3; pv[o + 2] = pv[o + 2] * drag + Math.sin(t * 2.7 + k) * swirl * dt * 3;
      pv[o + 1] = Math.max(-0.7, pv[o + 1] * Math.exp(-dt * 1.2) - 2.2 * dt);   // light: they flutter down at ~0.7 m/s
      pp[o] += pv[o] * dt; pp[o + 1] += pv[o + 1] * dt; pp[o + 2] += pv[o + 2] * dt;
      if (age[k] > life[k] - 0.5) sz[k] *= 0.96;
    }
    pg.attributes.position.needsUpdate = true; pg.attributes.aSize.needsUpdate = true;
  });
  return { zones: zones.length, trees: nT, petalSets: nP, petals: nI, pool: NP };
}
