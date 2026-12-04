// [gapB] Sakura Pass extras: the gutter hairpins, the Staircase combo, the dam crossing, the cherry petals.
//
//   sculptDam(track)        maps.js track.post: the step of a metre down onto the dam's crest road (segment tag 'damdrop')
//   dressExtras(level, A)   dress_sakura.js: the gutters, the dam (crest walls, downstream face, reservoir, the closed old
//                           road), the denser cherry sections with fallen petals, and the per-step hook (road.opts.stepHook,
//                           called by game.js after the physics step) that drives the gutter rail, the bonuses and the petals
//
// Gutter hairpins (tag 'gpin'): an open concrete U-channel (0.3 m wide, 0.25 m deep) along the inside of the bend, like the
// mountain passes in Gunma. road.opts.edgeY gives the wheels its real section, so an inside wheel drops into it; while it
// runs in the channel the channel's walls hold it sideways (up to a limit), so the car pivots round the inside wheels and
// comes round tighter and faster. A wheel that arrives with too much sideways speed is thrown out (a bump and a hop).
// The Staircase (tag 'stair'): five switchbacks; consecutive ones drifted in one chain pay DOUBLE / TRIPLE / QUAD SWITCHBACK, STAIRCASE MASTER.
// The dam (tags 'damdrop', 'dam'): the car drops a metre onto the crest (the vertical model in game.js flies it), drifting
// most of the way across pays DAM DRIFT.
import * as THREE from 'three';
import { buildJapaneseClosures } from './closure_jp.js';
import { instProp } from './dress_kit.js';

const STAIR_TIERS = { 2: ['DOUBLE SWITCHBACK', 300], 3: ['TRIPLE SWITCHBACK', 600], 4: ['QUAD SWITCHBACK', 1000], 5: ['STAIRCASE MASTER', 1600] };   // consecutive drifted switchbacks
const DROP = 1.0;   // m, the step down onto the dam

export function sculptDam(tr) {
  const T = (tr.tags || []).find((g) => g.tag === 'damdrop'); if (!T) return null;
  const i0 = Math.round(T.s0 / tr.ds) + 1;
  for (let i = i0; i < tr.n; i++) tr.py[i] -= DROP;
  const b = tr.bounds; if (b) { b.minY = Math.min(b.minY, tr.py[tr.n - 1]); }
  tr.damDrop = { s: i0 * tr.ds, drop: DROP };
  return tr.damDrop;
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
  const prev = road.opts.edgeY;
  road.opts.edgeY = (s, d, yRoad, trk, T, x, z) => {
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
  const dam = tag('dam')[0], dd = tag('damdrop')[0];
  if (dam && dd) Object.assign(stats, await buildDam(level, A, dam, dd));
  if (tr.damDrop) {   // the step itself: the road holds its upper level to the sample where it drops, then falls a metre in one go
    const sB = tr.damDrop.s, sA = sB - ds, D = tr.damDrop.drop;
    road.opts.yRoadAt = (s, y) => (s >= sA && s < sB ? y + D * (s - sA) / ds : null);
    const rwS = tr.val('rw', sB) + 0.35, list = []; for (let s = sA; s <= sB + 1e-6; s += 0.5) list.push(Math.min(s, sB - 0.001));
    const mS = new THREE.MeshStandardMaterial({ map: concreteTex(38), roughness: 0.95, metalness: 0, side: THREE.DoubleSide }); mS.name = 'gapB:dam-step';
    mesh(level, ribbon(level, list, [[-rwS, 0.012], [rwS, 0.012]], 2, (s, t, yy) => yy + D * (s - sA) / ds), mS, 'gapB:dam-step-top', false);
    const q = {}, pos = [], uv = [], i0 = Math.round(sB / ds);
    for (const t of [-rwS, rwS]) { road.pt(i0, t, 0, q); pos.push(q.x, q.y + D + 0.012, q.z, q.x, q.y - 0.02, q.z); uv.push(t / 2, D / 2, t / 2, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([0, 2, 1, 1, 2, 3]); g.computeVertexNormals();
    mesh(level, g, mS, 'gapB:dam-step-face');
    stats.damStep = { s: Math.round(sB - road.sStart), drop: D };
  }
  // ---- denser cherry sections with fallen petals
  stats.petals = await cherryZones(level, A);
  // ---- the step hook: gutter rail, bonuses
  const stairApex = (road.corners || []).filter((c) => tags.some((g) => g.tag === 'stair' && c.sApex > g.s0 - 2 && c.sApex < g.s1 + 2)).map((c) => c.sApex).sort((a, b) => a - b);
  const st = { run: null, inG: [0, 0, 0, 0], pop: [0, 0, 0, 0], stairN: 0, stairNext: 0, stairDone: 0, damIn: 0, damDrift: 0, damDone: false };
  const _S = {}; road.opts.extrasState = st;   // (dev rigs read it)
  road.opts.stepHook = (game, v, rd, AIR) => {
    level.game = game; if (AIR && AIR.on) st.airSteps = (st.airSteps || 0) + 1;   // (dev rigs read it)
    const H = 1 / 240, sc = game.scoring, R = game.run;
    if (st.run !== R) { Object.assign(st, { run: R, stairN: 0, stairNext: 0, stairDone: 0, damIn: 0, damDrift: 0, damDone: false }); st.inG.fill(0); st.pop.fill(0); }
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
  };
  level.sakuraExtras = stats;
  return stats;
}

// ---- the dam: crest road walls (low, weathered), the downstream face down to the gorge, the upstream face into the
// reservoir (a still water plane in the gorge), the closed old road running on beside it with its barricade line
async function buildDam(level, A, dam, dd) {
  const tr = level.track, road = level.road, T = level.terrain, out = {};
  const list = []; for (let s = dam.s0 - 2; s <= dam.s1 + 2; s += 1) list.push(s);
  const mC = new THREE.MeshStandardMaterial({ map: concreteTex(0), roughness: 0.92, metalness: 0, side: THREE.DoubleSide }); mC.name = 'gapB:dam-concrete';
  const E = (s) => tr.val('rw', s) + (level.def.road.railOffset ?? 1.1);
  const e = E((dam.s0 + dam.s1) / 2);
  // which side falls to the downstream face: the side the gorge floor is lower beyond the dam's middle (fall away) -- both
  // are carved; take the side away from the old road (the spur goes on the left, the reservoir lies on its side)
  const up = -1, dn = 1;
  const wall = (sd) => { const P = [[e, -0.05], [e, 0.75], [e + 0.45, 0.8], [e + 0.55, 0.6]].map(([t, y]) => [sd * t, y]); return sd > 0 ? P : P.slice().reverse(); };   // the inner face on the barrier line (E)
  for (const sd of [-1, 1]) mesh(level, ribbon(level, list, wall(sd), 2.4), mC, 'gapB:dam-wall');
  // the crest slab's edges and the two faces: down to the gorge floor (downstream, sheer, a slight batter) and to the water
  const floorAt = (s) => { const p = road.pose(s, dn * (e + 8), {}); return T ? T.height(p.x, p.z) : tr.y(s) - 40; };
  let lowest = 1e9; for (const s of list) lowest = Math.min(lowest, floorAt(s) - tr.y(s));
  const H = Math.max(20, -lowest + 4);
  { // the downstream face: one texture over its whole height (formwork lifts, tie holes, rain and lime streaks from the crest,
    // a wet dark band and moss at the base), u repeats every 9.6 m along the crest
    const P = [[dn * (e + 0.55), 0.6], [dn * (e + 0.7), -0.6], [dn * (e + 0.7 + H * 0.06), -H]], g = ribbon(level, list, dn > 0 ? P : P.slice().reverse(), 9.6);
    const run = [0]; for (let k = 1; k < 3; k++) run.push(run[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    const uvA = g.attributes.uv; for (let k = 0; k < uvA.count; k++) { const j = dn > 0 ? k % 3 : 2 - (k % 3); uvA.setY(k, 1 - run[j] / run[2]); }
    const mF = new THREE.MeshStandardMaterial({ map: damFaceTex(H), roughness: 0.93, metalness: 0, side: THREE.DoubleSide }); mF.name = 'gapB:dam-face';
    mesh(level, g, mF, 'gapB:dam-face');
  }
  { // below the dam: the river (a calm dark pool over the sea's shallows, its edges fading into them) and the bottom outlet,
    // a concrete portal near the foot letting a sheet of water down into a patch of foam
    const sm = (dam.s0 + dam.s1) / 2, ym = tr.y(sm), h = tr.heading(sm), ox = dn * -Math.cos(h), oz = dn * Math.sin(h);
    const sea = level.def.biome && level.def.biome.sea ? level.def.biome.sea.level : -1e9, riverY = Math.max(sea, ym + lowest) + 0.35;
    const fade = canvasTex(128, 128, (x, w, hh) => { const gr = x.createRadialGradient(w / 2, hh / 2, 0, w / 2, hh / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.78, '#fff'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, w, hh); });
    const c = road.pose(sm, dn * (e + 45), {}), gR = new THREE.PlaneGeometry(dam.s1 - dam.s0 + 160, 190, 1, 1); gR.rotateX(-Math.PI / 2);
    const mR = new THREE.MeshStandardMaterial({ color: 0x1f3d38, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.97, alphaMap: fade, depthWrite: false }); mR.name = 'gapB:river';
    const oR = new THREE.Mesh(gR, mR); oR.position.set(c.x, riverY, c.z); oR.rotation.y = h + Math.PI / 2; oR.name = 'gapB:river'; oR.receiveShadow = true; level.root.add(oR);
    const yc = riverY + 2.4, dy = yc - ym, tF = e + 0.7 + Math.max(0, -dy - 0.6) / (H - 0.6) * H * 0.06, b = road.pose(sm, dn * tF, {});
    const G = new THREE.Group(); G.position.set(b.x, yc, b.z); G.rotation.y = Math.atan2(ox, oz); G.name = 'gapB:dam-outlet'; level.root.add(G);
    const bx = (w, hh, d, z, y, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); o.position.set(0, y, z); o.castShadow = true; o.receiveShadow = true; G.add(o); return o; };
    bx(4.4, 3.8, 2.2, 0.3, 0, mC); bx(5.4, 0.35, 2.4, 0.4, 2.05, mC);   // the portal and its lintel
    bx(2.6, 2.2, 0.3, 1.3, -0.2, new THREE.MeshStandardMaterial({ color: 0x0b0c0c, roughness: 1 }));   // the bore
    const sheetTex = canvasTex(64, 256, (x, w, hh) => { x.fillStyle = 'rgba(230,238,240,0.55)'; x.fillRect(0, 0, w, hh); for (let k = 0; k < 160; k++) { x.fillStyle = `rgba(255,255,255,${0.3 + hsh(k) * 0.6})`; x.fillRect(hsh(k * 2.3) * w, hsh(k * 4.1) * hh, 1 + hsh(k * 3) * 3, 10 + hsh(k * 5) * 40); } }, true);
    const sp = [], si = [], su = []; const N = 10, drop = yc - 1.2 - riverY;
    for (let k = 0; k <= N; k++) { const f = k / N, z = 1.45 + f * 3.2, y = -1.25 - drop * f * f; for (const xx of [-1.15 - f * 0.5, 1.15 + f * 0.5]) { sp.push(xx, y, z); su.push(xx > 0 ? 1 : 0, f * 2); } if (k) { const q = (k - 1) * 2; si.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
    const gS = new THREE.BufferGeometry(); gS.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); gS.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); gS.setIndex(si); gS.computeVertexNormals();
    const mS = new THREE.MeshStandardMaterial({ map: sheetTex, transparent: true, depthWrite: false, roughness: 0.3, side: THREE.DoubleSide, emissive: 0x5a6266 }); mS.name = 'gapB:outlet-water';
    const oS = new THREE.Mesh(gS, mS); oS.name = 'gapB:outlet-water'; G.add(oS);
    const foamTex = canvasTex(128, 128, (x, w, hh) => { x.clearRect(0, 0, w, hh); for (let k = 0; k < 500; k++) { const r = hsh(k * 1.7) * w * 0.5 * Math.sqrt(hsh(k * 2.9)), a = hsh(k * 3.3) * 6.283; x.fillStyle = `rgba(245,248,248,${(1 - r / (w * 0.5)) * 0.6})`; x.beginPath(); x.arc(w / 2 + Math.cos(a) * r, hh / 2 + Math.sin(a) * r, 1 + hsh(k) * 4, 0, 6.283); x.fill(); } });
    const oF = new THREE.Mesh(new THREE.CircleGeometry(4.5, 24), new THREE.MeshStandardMaterial({ map: foamTex, transparent: true, depthWrite: false, roughness: 0.6 })); oF.rotation.x = -Math.PI / 2; oF.position.set(0, riverY - yc + 0.05, 5.2); oF.name = 'gapB:outlet-foam'; G.add(oF);
    level.updaters.push((dt) => { sheetTex.offset.y -= (dt || 0.016) * 1.6; oF.rotation.z += (dt || 0.016) * 0.15; });
    out.river = { y: +riverY.toFixed(1) };
  }
  const waterY = tr.y((dam.s0 + dam.s1) / 2) - 3.5;
  mesh(level, ribbon(level, list, (() => { const P = [[up * (e + 0.55), 0.6], [up * (e + 0.6), waterY - tr.y((dam.s0 + dam.s1) / 2) - 6]]; return up > 0 ? P : P.slice().reverse(); })(), 3), mC, 'gapB:dam-upface');
  // the reservoir: a still, dark green plane on the upstream side (the hillsides of the carved gorge are its shores)
  { const sm = (dam.s0 + dam.s1) / 2, c = road.pose(sm, up * (e + 60), {}), L = dam.s1 - dam.s0 + 60;
    const g = new THREE.PlaneGeometry(L, 120, 1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ color: 0x1d3a36, roughness: 0.08, metalness: 0.0, envMapIntensity: 1.1, transparent: true, opacity: 0.92, depthWrite: true });
    const o = new THREE.Mesh(g, m); o.position.set(c.x, waterY, c.z); o.rotation.y = tr.heading(sm) + Math.PI / 2; o.name = 'gapB:reservoir'; o.receiveShadow = true; level.root.add(o); }
  // the closed old road: it runs on straight from the junction (the course turns onto the dam), its first 26 m paved, then
  // washed out; a barricade line across its mouth (solid), 通行止 boards, a collapse warning
  { const s0 = dd.s0, h0 = tr.heading(s0), c0 = road.pose(s0, 0, {}), rw = tr.val('rw', s0), fx = Math.sin(h0), fz = Math.cos(h0), rx = -Math.cos(h0), rz = Math.sin(h0);
    const off = -(rw * 2 + 1.0);   // its centre line, beside the course on the left
    const pos = [], idx = [], uv = [];
    for (let k = 0; k <= 13; k++) { const a = k * 2; for (const tt of [-rw, rw]) { const x = c0.x + fx * a + rx * (off + tt), z = c0.z + fz * a + rz * (off + tt); pos.push(x, tr.y(s0) - (a > 20 ? (a - 20) * 0.15 : 0) + 0.02, z); uv.push(a / 4, tt / 4); } if (k) { const b = (k - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const am = new THREE.MeshStandardMaterial({ color: 0x3e3d3b, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    mesh(level, g, am, 'gapB:old-road', false);
    // the barricade line across its mouth, 8 m in: closure_jp's set (rigid bodies) on a cap-like line; a rigid box behind
    const m0 = 8, ax = c0.x + fx * m0 + rx * (off - rw), az = c0.z + fz * m0 + rz * (off - rw), bx = c0.x + fx * m0 + rx * (off + rw), bz = c0.z + fz * m0 + rz * (off + rw);
    const cap = { ax, az, bx, bz, nx: -fx, nz: -fz, y: tr.y(s0), i: Math.round(s0 / tr.ds) };
    out.oldRoad = buildJapaneseClosures(level, [cap]);
    level.solids.push({ x: (ax + bx) / 2 + fx * 0.6, z: (az + bz) / 2 + fz * 0.6, hx: rw + 0.4, hz: 0.25, yaw: Math.atan2(-rz, rx), rigid: true });   // (collideSolids: local x = (cos yaw, -sin yaw): along the line)
  }
  out.dam = { s0: Math.round(dam.s0 - road.sStart), s1: Math.round(dam.s1 - road.sStart), face: Math.round(H), waterY: +waterY.toFixed(1) };
  return out;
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
