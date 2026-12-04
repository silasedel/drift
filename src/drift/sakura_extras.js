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
// The dam (tag 'dam'): the road runs straight onto a 3.8 m concrete crest with nothing at its edges (off it is into the
// reservoir or down the face: the water fall respawn); drifting most of the way across pays DAM DRIFT.
import * as THREE from 'three';
import { chainCompile } from '../run/atmos.js';
import { instProp } from './dress_kit.js';

const STAIR_TIERS = { 2: ['DOUBLE SWITCHBACK', 300], 3: ['TRIPLE SWITCHBACK', 600], 4: ['QUAD SWITCHBACK', 1000], 5: ['STAIRCASE MASTER', 1600] };   // consecutive drifted switchbacks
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
  const damR = tag('dam')[0] || null;
  const prev = road.opts.edgeY;
  road.opts.edgeY = (s, d, yRoad, trk, T, x, z) => {
    if (damR && s > damR.s0 - 1 && s < damR.s1 + 1) return T ? Math.min(yRoad - 3, T.height(x, z)) : yRoad - 40;   // the dam crest: no shoulder, the edge is the drop
    if (d < LIP && pins.length) { const p = pinAt(s, sideOf(s, x, z)); if (p) {
      if (d < W0) return yRoad - 0.01;
      if (d < W1) { const u = (d - W0) / (W1 - W0); return yRoad - DEPTH * Math.min(1, Math.min(u, 1 - u) * 14); }   // near-vertical walls, a flat bottom
      return yRoad + 0.03;
    } }
    return prev ? prev(s, d, yRoad, trk, T, x, z) : null;
  };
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
  if (dam) Object.assign(stats, await buildDam(level, A, dam));
  const loopR = tag('loop')[0];
  if (loopR) stats.loop = buildLoop(level, loopR);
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
    if (stairApex.length >= 2) {
      while (st.stairNext < stairApex.length && s > stairApex[st.stairNext]) {
        const k = st.stairNext++; if (k < st.stairDone) continue; st.stairDone = k + 1;
        if (s - stairApex[k] > 30) { st.stairN = 0; continue; }   // (a jump past it, a respawn ahead: not driven)
        if (sc.drifting && sc.chain > 0) st.stairN++; else st.stairN = 0;
        const T = STAIR_TIERS[st.stairN]; if (T) { sc.score += T[1]; sc.push(`${T[0]} +${T[1].toLocaleString('en-US')}`, 'bank'); }
      }
      if (st.stairN > 0 && sc.chain === 0 && !sc.drifting) st.stairN = 0;   // the chain broke between hairpins
      if (s < stairApex[0] - 60) st.stairNext = 0;
    }
    // DAM DRIFT: most of the crest in a drift
    if (dam) {
      if (s > dam.s0 && s < dam.s1) { st.damIn += H; if (sc.drifting) st.damDrift += H; }
      else if (s >= dam.s1 && !st.damDone && st.damIn > 1.5) { st.damDone = true; if (st.damDrift / st.damIn > 0.7) { sc.score += 1500; sc.push('DAM DRIFT +1,500', 'bank'); } }
      else if (s < dam.s0 - 20) { st.damIn = 0; st.damDrift = 0; st.damDone = false; }
    }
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
async function buildDam(level, A, dam) {
  const tr = level.track, road = level.road, T = level.terrain, out = {}, ds = tr.ds;
  const sm = (dam.s0 + dam.s1) / 2, ym = tr.y(sm), h = tr.heading(sm), im = Math.round(sm / ds);
  const e = road.rw[im] + 0.06, up = -1, dn = 1;
  const list = []; for (let s = dam.s0 - 14; s <= dam.s1 + 14; s += 1) list.push(s);   // the faces run on into the abutments
  const mC = new THREE.MeshStandardMaterial({ map: concreteTex(0), roughness: 0.92, metalness: 0, side: THREE.DoubleSide }); mC.name = 'gapB:dam-concrete';
  // the crest: concrete slabs over the road's width, a joint every 10 m, an expansion joint where the asphalt ends
  { const cl = []; for (let s = dam.s0; s <= dam.s1 + 1e-6; s += 1) cl.push(s);
    const g = ribbon(level, cl, [[-e, 0.014], [e, 0.014]], 10), U = g.attributes.uv; for (let k = 0; k < U.count; k++) U.setX(k, U.getX(k) - dam.s0 / 10);
    const m = new THREE.MeshStandardMaterial({ map: crestTex(), roughness: 0.9, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.name = 'gapB:dam-crest';
    mesh(level, g, m, 'gapB:dam-crest', false); }
  // the downstream face (one texture over its whole height) and the upstream face (a waterline, the bathtub ring above it)
  const floorAt = (s) => { const p = road.pose(s, dn * (e + 8), {}); return T ? T.height(p.x, p.z) : tr.y(s) - 40; };
  let lowest = 1e9; for (const s of list) lowest = Math.min(lowest, floorAt(s) - tr.y(s));
  const H = Math.max(20, -lowest + 4), waterY = ym - 4.2;
  const face = (P, tex, name) => {
    const g = ribbon(level, list, P, 9.6), np = P.length, run = [0]; for (let k = 1; k < np; k++) run.push(run[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    const lo = Math.min(...P.map((q) => q[1])), hi = Math.max(...P.map((q) => q[1])), U = g.attributes.uv; for (let k = 0; k < U.count; k++) U.setY(k, (P[k % np][1] - lo) / (hi - lo));
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.93, metalness: 0, side: THREE.DoubleSide }); m.name = name; return mesh(level, g, m, name);
  };
  face([[dn * e, 0.014], [dn * (e + 0.05), -0.3], [dn * (e + 0.15), -1.2], [dn * (e + 0.15 + H * 0.06), -H]], damFaceTex(H), 'gapB:dam-face');
  const Hu = ym - waterY + 9;
  face([[up * (e + 0.12), -Hu], [up * (e + 0.05), -0.3], [up * e, 0.014]], upFaceTex(Hu, ym - waterY), 'gapB:dam-upface');
  // the reservoir
  out.reservoir = reservoir(level, { sm, h, e, up, waterY });
  // the gated spillway near the far end: four piers into the reservoir with three radial gates between them (their tops
  // below the crest: nothing stands on it), the chute down the face below them, one gate cracked open and running
  { const s0 = dam.s1 - 46, bay = 6.5, pier = 1.4, n = 3, mS = new THREE.MeshStandardMaterial({ color: 0x4d5a52, roughness: 0.55, metalness: 0.6 }); mS.name = 'gapB:gate-steel';
    for (let k = 0; k <= n; k++) {
      const s = s0 + k * (bay + pier), p = road.pose(s, up * (e + 2.6), {}), hP = ym - 0.12 - (waterY - 5);
      const o = new THREE.Mesh(new THREE.BoxGeometry(pier, hP, 5.2), mC); o.position.set(p.x, waterY - 5 + hP / 2, p.z); o.rotation.y = h; o.castShadow = o.receiveShadow = true; o.name = 'gapB:spill-pier'; level.root.add(o);
      if (k < n) { const sg = s + pier / 2 + bay / 2, q = road.pose(sg, up * (e + 3.6), {}), gh = ym - 1.1 - (waterY - 1.2);
        const gt = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, bay, 16, 1, true, -0.28, 0.56), mS); gt.rotation.set(0, h + Math.PI / 2, Math.PI / 2); gt.position.set(q.x, waterY - 1.2 + gh / 2, q.z);
        gt.scale.set(1, 1, gh / 3.3); gt.castShadow = true; gt.name = 'gapB:spill-gate'; level.root.add(gt); }
    }
    const sl = []; for (let s = s0 + pier; s <= s0 + n * (bay + pier) + 1e-6; s += 1) sl.push(s);
    const P = [[dn * (e + 0.2), -1.4], [dn * (e + 0.24 + H * 0.06), -H + 0.4]];
    const gC = ribbon(level, sl, P, 6), mCh = new THREE.MeshStandardMaterial({ map: chuteTex(), roughness: 0.85, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); mCh.name = 'gapB:spill-chute';
    mesh(level, gC, mCh, 'gapB:spill-chute', false);
    const wl = sl.filter((s) => s > s0 + pier + bay + pier + 0.5 && s < s0 + 2 * (bay + pier) - 0.5);   // the middle bay runs
    const wTex = canvasTex(64, 256, (x, w, hh) => { x.fillStyle = 'rgba(225,235,238,0.5)'; x.fillRect(0, 0, w, hh); for (let k = 0; k < 220; k++) { x.fillStyle = `rgba(255,255,255,${0.3 + hsh(k) * 0.6})`; x.fillRect(hsh(k * 2.3) * w, hsh(k * 4.1) * hh, 1 + hsh(k * 3) * 3, 14 + hsh(k * 5) * 50); } }, true);
    const mW = new THREE.MeshStandardMaterial({ map: wTex, transparent: true, depthWrite: false, roughness: 0.25, emissive: 0x4a5256, side: THREE.DoubleSide }); mW.name = 'gapB:spill-water';
    if (wl.length > 2) mesh(level, ribbon(level, wl, [[dn * (e + 0.3), -1.5], [dn * (e + 0.34 + H * 0.06), -H + 0.5]], 4), mW, 'gapB:spill-water', false);
    level.updaters.push((dt) => { wTex.offset.y += (dt || 0.016) * 2.2; });
    out.spillway = { s: Math.round(s0 - road.sStart), bays: n };
  }
  { // below the dam: the river (a calm dark pool over the sea's shallows, its edges fading into them) and the bottom outlet
    const ox = dn * -Math.cos(h), oz = dn * Math.sin(h);
    const sea = level.def.biome && level.def.biome.sea ? level.def.biome.sea.level : -1e9, riverY = Math.max(sea, ym + lowest) + 0.35;
    const fade = canvasTex(128, 128, (x, w, hh) => { const gr = x.createRadialGradient(w / 2, hh / 2, 0, w / 2, hh / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.78, '#fff'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, w, hh); });
    const c = road.pose(sm, dn * (e + 45), {}), gR = new THREE.PlaneGeometry(dam.s1 - dam.s0 + 160, 190, 1, 1); gR.rotateX(-Math.PI / 2);
    const mR = new THREE.MeshStandardMaterial({ color: 0x1f3d38, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.97, alphaMap: fade, depthWrite: false }); mR.name = 'gapB:river';
    const oR = new THREE.Mesh(gR, mR); oR.position.set(c.x, riverY, c.z); oR.rotation.y = h + Math.PI / 2; oR.name = 'gapB:river'; oR.receiveShadow = true; level.root.add(oR);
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
    { const sc = road.pose(dam.s1 - 46 + 12, dn * (e + 0.24 + H * 0.06 + 4), {}), o = new THREE.Mesh(new THREE.CircleGeometry(9, 24), mF); o.rotation.x = -Math.PI / 2; o.position.set(sc.x, riverY + 0.06, sc.z); o.name = 'gapB:spill-foam'; level.root.add(o); }
    level.updaters.push((dt) => { sheetTex.offset.y -= (dt || 0.016) * 1.6; oF.rotation.z += (dt || 0.016) * 0.15; });
    // off the crest: the water fall (waterfall.js) lands in the reservoir or the river
    const prevW = level.waterY, sideOf = (s, x, z) => { const hh = tr.heading(s); return (x - tr.x(s)) * -Math.cos(hh) + (z - tr.z(s)) * Math.sin(hh) > 0 ? 1 : -1; };
    level.waterY = (x, z, s) => (s > dam.s0 - 3 && s < dam.s1 + 3 ? (sideOf(s, x, z) === up ? waterY : riverY) : prevW ? prevW(x, z, s) : -1e9);
    out.river = { y: +riverY.toFixed(1) };
  }
  out.dam = { s0: Math.round(dam.s0 - road.sStart), s1: Math.round(dam.s1 - road.sStart), crest: +(2 * e).toFixed(2), face: Math.round(H), waterY: +waterY.toFixed(1) };
  return out;
}
// ---- the Loop Bridge: a concrete viaduct under the road the whole way round (a box girder: the deck's edge beams, the soffit,
// a walkway strip outside the guardrail), round piers down to the ground every ~22 m, but never one through the deck below
function buildLoop(level, R) {
  const tr = level.track, road = level.road, T = level.terrain, ds = tr.ds;
  const rwAt = (s) => road.rw[Math.max(0, Math.min(road.n - 1, Math.round(s / ds)))];
  const list = []; for (let s = R.s0 - 2; s <= R.s1 + 2; s += 1) list.push(s);
  const e = rwAt((R.s0 + R.s1) / 2) + 1.6, r0 = rwAt((R.s0 + R.s1) / 2);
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
    wet = reservoir(level, { sm: (R.s0 + R.s1) / 2, h: tr.heading(R.s0), e: 0, up: 1, waterY: sea + 0.3, c: { x: cx / n, z: cz / n }, Lx: 560, Lz: 560, name: 'gapB:loop-water' }); }
  return { s0: Math.round(R.s0 - road.sStart), s1: Math.round(R.s1 - road.sStart), piers: piers.length, water: wet };
}
// the crest slabs: broom-finished concrete, a sawn joint at u = 0 (every 10 m), tyre polish in the wheel paths, a crack or two
function crestTex() {
  return canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = 'rgb(150,148,141)'; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 6000; k++) { const g = 115 + hsh(k) * 70; x.fillStyle = `rgba(${g | 0},${g - 3 | 0},${g - 8 | 0},0.25)`; x.fillRect(hsh(k * 2.1) * w, hsh(k * 3.7) * h, 1 + hsh(k * 5) * 2, 1 + hsh(k * 7) * 2); }
    for (let y = 0; y < h; y += 3) { x.fillStyle = `rgba(0,0,0,${0.03 + hsh(y) * 0.03})`; x.fillRect(0, y, w, 1); }   // broom lines across... along
    for (const c of [0.28, 0.72]) { const gr = x.createLinearGradient(0, h * (c - 0.08), 0, h * (c + 0.08)); gr.addColorStop(0, 'rgba(40,38,34,0)'); gr.addColorStop(0.5, 'rgba(40,38,34,0.16)'); gr.addColorStop(1, 'rgba(40,38,34,0)'); x.fillStyle = gr; x.fillRect(0, h * (c - 0.08), w, h * 0.16); }
    x.fillStyle = 'rgba(30,28,25,0.85)'; x.fillRect(0, 0, 3, h); x.fillStyle = 'rgba(255,255,250,0.15)'; x.fillRect(3, 0, 1, h);   // the sawn joint
    x.strokeStyle = 'rgba(35,33,30,0.5)'; x.lineWidth = 1; for (let k = 0; k < 3; k++) { x.beginPath(); let px = 60 + hsh(k * 7) * 380, py = 0; x.moveTo(px, py); while (py < h) { px += (hsh(py * 0.3 + k) - 0.5) * 14; py += 8; x.lineTo(px, py); } x.stroke(); }
    for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(60,70,40,${0.08 + hsh(k) * 0.1})`; x.fillRect(hsh(k * 3.3) * w, hsh(k) < 0.5 ? 0 : h - 6, 8 + hsh(k * 5) * 20, 6); }   // moss in the edges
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
// deep blue-black), the shore (a fade and a thin line of foam where it laps), and the waves are a normal perturbation (four
// travelling ripples, world space) so it reflects the sky and the sun like real water
function reservoir(level, { sm, h, e, up, waterY, c: c0 = null, Lx = 360, Lz = 170, name = 'gapB:reservoir' }) {
  const road = level.road, T = level.terrain, c = c0 || road.pose(sm, up * (e + 80), {}), NX = 128, NZ = 64;
  const fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h) * up, rz = Math.sin(h) * up;   // along the dam, away from it
  const dat = new Uint8Array(NX * NZ * 4); let wet = 0;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const u = (i / (NX - 1) - 0.5) * Lx, v = (j / (NZ - 1) - 0.5) * Lz, x = c.x + fx * u + rx * v, z = c.z + fz * u + rz * v;
    const d = T ? waterY - T.height(x, z) : 10; dat[(j * NX + i) * 4] = Math.max(0, Math.min(255, d / 20 * 255)); dat[(j * NX + i) * 4 + 3] = 255; if (d > 0) wet++;
  }
  const dTex = new THREE.DataTexture(dat, NX, NZ, THREE.RGBAFormat); dTex.magFilter = dTex.minFilter = THREE.LinearFilter; dTex.needsUpdate = true;
  const g = new THREE.PlaneGeometry(Lx, Lz, 1, 1); g.rotateX(-Math.PI / 2);   // local x along the dam, local z away from it (after the yaw below)
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, envMapIntensity: 1.15, transparent: true, depthWrite: true }); m.name = 'gapB:reservoir';
  const U = { tDepth: { value: dTex }, uTime: { value: 0 } };
  chainCompile(m, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDU; varying vec3 vWW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvDU = uv; vWW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDepth; uniform float uTime; varying vec2 vDU; varying vec3 vWW;\nfloat wD() { return texture2D(tDepth, vDU).r * 20.0; }')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dW = wD(); vec3 shallow = vec3(0.16, 0.26, 0.2), deep = vec3(0.012, 0.045, 0.055);
        diffuseColor.rgb = mix(shallow, deep, smoothstep(0.3, 9.0, dW));
        float lap = 0.5 + 0.5 * sin(uTime * 1.3 + vWW.x * 0.9 + vWW.z * 0.7);
        float foam = (1.0 - smoothstep(0.04, 0.22 + 0.08 * lap, dW)) * smoothstep(0.0, 0.03, dW);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.8, 0.78), foam * 0.6);
        diffuseColor.a = smoothstep(0.0, 0.6, dW) * mix(0.55, 1.0, smoothstep(0.6, 3.0, dW)) * smoothstep(0.0, 0.08, min(min(vDU.x, 1.0 - vDU.x), min(vDU.y, 1.0 - vDU.y)));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 p = vWW.xz; float t = uTime; vec2 gd = vec2(0.0);
          #define WV(dx, dz, k, w, a) { vec2 d = normalize(vec2(dx, dz)); gd += d * cos(dot(p, d) * k + t * w + sin(dot(p, vec2(d.y, -d.x)) * k * 0.31)) * k * a; }
          WV(0.8, 0.6, 0.7, 1.4, 0.012) WV(-0.5, 0.86, 1.3, 1.9, 0.008) WV(0.97, -0.24, 2.6, 2.7, 0.004) WV(0.2, -0.98, 4.9, 3.5, 0.0022)
          WV(-0.9, -0.3, 8.3, 4.6, 0.0012) WV(0.45, 0.9, 13.0, 5.8, 0.0007)
          gd *= 0.8 + 0.4 * sin(p.x * 0.05 + t * 0.2) * sin(p.y * 0.043 - t * 0.15);   // cat's paws: rougher and calmer patches
          vec3 nW = normalize(vec3(-gd.x, 1.0, -gd.y)); normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); }`);
  }, 'gapB-reservoir');
  // (after rotateX the plane's local x is uv.u and local -z is uv.v: the yaw puts local x along the dam (f), local -z away from it (r))
  const o = new THREE.Mesh(g, m); o.position.set(c.x, waterY, c.z); o.rotation.y = Math.atan2(-fz, fx); o.name = name; o.receiveShadow = true; level.root.add(o);
  level.updaters.push((dt) => { U.uTime.value += dt || 0.016; });
  return { wet: Math.round(wet / (NX * NZ) * 100), y: +waterY.toFixed(1) };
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
