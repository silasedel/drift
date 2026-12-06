// [respawn] Page-side respawn rig (run by dev/respawn/run.mjs in muted headless Chromium). For the loaded map it picks points
// all along the course plus the hardest places (the tightest corners, the most banked and the steepest stretches, every
// place where the course passes over or under itself, bridges, tunnels, ledges, coils, holes and, on a circuit, both sides
// of the start/finish line), pushes the car off the course there and checks where game.respawnToTrack() puts it back.
// The game's own per-frame step runs (watchOffTrack, the physics, the lap fold); only the render and the reflections are
// stubbed out while it runs. Nothing plays audio.
// Tests per point:
//   void    the barriers taken away and the ground under everything dropped 400 m (a course with open edges over a void, as
//           THE RING's will be): the car is driven off the edge at 35 deg, falls, and the game's own detection respawns it
//           (a car held on the road by a hard solid the rig leaves in place, a container wall, is noted as `blocked`)
//   side    the car teleported 14 m past the barrier line onto the real ground beside the course (lost / fallen / stuck)
//   repeat  from the respawn point, straight off the edge into the void again: the same rule, no loop
//   wall    nose into the barrier at full throttle: the stuck watch (or, over an open edge, the off-track watch) respawns it
//   reset   the R key (resetCar): the same rule
// Each respawn is checked: 10 m (RESPAWN_BACK) before the last on-course point the game recorded (more only over a hole), on
// the center line, at the road's height on the right level (3D nearest point of the whole course agrees), facing along
// the road, stopped; then 2 s idle: no second respawn, still on the road, the lap count and the score's furthest point
// not advanced. On a circuit the lap test respawns back over the line and drives across it again: the lap counts once.
import { solidAt } from '../../src/drift/respawn.js';
const BACK = 10;

export async function run(o = {}) {
  const G = window.__game, Lv = G.level, r = Lv.road, tr = Lv.track, v = G.veh, R = G.run, sc = G.scoring;
  G.loop = () => {}; G.noAutoPause = true;
  for (let i = 0; i < 600 && G.state === 'countdown'; i++) G.step(1 / 60);
  if (G.state !== 'play') return { summary: { map: G.mapId, error: 'state ' + G.state } };
  const keep = { render: G.renderer.render, refl: G.reflect && G.reflect.update, upd: G.input.update, limit: R.limit };
  G.renderer.render = () => {}; if (G.reflect) G.reflect.update = () => {}; R.limit = 0;
  let IN = { steer: 0, throttle: 0, brake: 0, handbrake: 0 };
  G.input.update = function () { const st = this.state; st.steer = IN.steer || 0; st.throttle = IN.throttle || 0; st.brake = IN.brake || 0; st.handbrake = IN.handbrake || 0; st.clutch = false; st.digital = false; st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st; };
  const L = r.loop ? r.lapLength : 0, ds = r.ds, Q = {};
  const resp = []; const oR = G.respawnToTrack.bind(G), oC = G.resetCar.bind(G);
  const snap = (kind, s) => ({ kind, U: R.lastOnU, cross: R.cross, maxS: sc.maxS, hint: v.hintS, x: v.x, y: v.y, z: v.z, arg: s });
  G.respawnToTrack = (s) => { const pre = snap('respawn', s), S = oR(s); resp.push({ pre, S }); return S; };
  G.resetCar = () => { const pre = snap('reset'); oC(); resp.push({ pre, S: v.hintS }); };
  const fold = (s, ref) => (L ? s + L * Math.round((ref - s) / L) : s);
  const surfY = (x, z, s) => r.surface(x, z, s, Q).y;
  const angErr = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 180 / Math.PI;
  const fresh = () => { R.fall = null; R.sink = null; R.offT = 0; R.stuckT = 0; R.lava = null; R.stk = null; R.near = null; R.holeT = 0; R.onJump = null; R.lastOnU = null; R.wrongT = 0; G._jls = null; G.fade = 0; R.cross = R.laps.length; IN = {}; };
  const steps = (n) => { for (let i = 0; i < n; i++) G.step(1 / 60); };
  const i0 = r.loop ? r.ia : Math.round((r.sStart + 6) / ds), i1 = r.loop ? r.ib - 1 : Math.round((r.sFinish - 60) / ds);
  const sa = i0 * ds, sb = i1 * ds;

  // ---- the points
  const pts = new Map(), add = (s, why) => { s = Math.max(sa + 1, Math.min(sb - 1, s)); const k = Math.round(s / 6); if (!pts.has(k)) pts.set(k, { s, why }); };
  const N = o.n || 24; for (let k = 0; k < N; k++) add(sa + (k + 0.5) * (sb - sa) / N, 'even');
  const samp = []; for (let i = i0 + 3; i < i1 - 3; i += 2) samp.push(i);
  const top = (f, n, why) => { const c = samp.map((i) => [i, f(i)]).sort((a, b) => b[1] - a[1]); const got = []; for (const [i] of c) { if (got.length >= n) break; if (got.every((j) => Math.abs(j - i) > 30)) { got.push(i); add(i * ds, why); } } };
  top((i) => Math.abs(r.curvAt(i)), 6, 'tight');
  top((i) => Math.abs(r.bank[i]), 3, 'bank');
  top((i) => Math.abs(tr.py[i + 2] - tr.py[i - 2]) / (4 * ds), 3, 'grade');
  { let n = 0; for (const i of samp) { if (n >= 8) break; for (let j = i0; j < i1; j += 2) { const arc = Math.abs(j - i) * ds, arcL = L ? Math.min(arc, L - arc) : arc; if (arcL < 60) continue; if (Math.hypot(tr.px[i] - tr.px[j], tr.pz[i] - tr.pz[j]) < 16 && Math.abs(tr.py[i] - tr.py[j]) > 4) { if (![...pts.values()].some((p) => p.why === 'stacked' && Math.abs(p.s - i * ds) < 40)) { add(i * ds, 'stacked'); n++; } break; } } } }
  for (const g of tr.tags || []) if (/bridge|tunnel|viaduct|ledge|loop|coil|ladder|stair|dam|cave|shed|ramp|deck|chasm|pit|gutter|arch|spoke|glass/.test(g.tag)) { const s = (g.s0 + g.s1) / 2; if (s > sa && s < sb && [...pts.values()].filter((p) => p.why.startsWith('tag')).length < 10) add(s, 'tag:' + g.tag); }
  if (r.holes) for (const h of r.holes) { add(h.s0 - 3, 'hole-in'); add(h.s1 + 4, 'hole-out'); }
  const list = [...pts.values()].sort((a, b) => a.s - b.s);   // (o.n sets how many even points; the hard ones all stay)

  // ---- one respawn checked
  const check = (e, test, s0) => {
    const S = e.S, pre = e.pre, back = pre.U != null ? pre.U - (S + L * pre.cross) : null;
    const p = r.project(v.x, v.z, S, {}), h = tr.heading(S), yS = surfY(v.x, v.z, S), i = Math.round(S / ds);
    const yC = tr.py[i] + (tr.py[Math.min(r.n - 1, i + 1)] - tr.py[i]) * (S / ds - i) + r.lift[i];
    const nr = r.nearest(v.x, v.y, v.z, 0, {}), dN = nr.d;   // 0 = on the drivable surface in 3D (the whole course)
    let hole = false; if (r.holes && back != null) for (let x = S + 0.5; x <= S + back; x += 0.5) if (r.inHole(x, 0)) { hole = true; break; }   // moved back past a break in the road
    const f = { test, s: Math.round(s0 - (r.loop ? r.sLine : r.sStart)), why: '', S: Math.round(S - (r.loop ? r.sLine : r.sStart)), back: back == null ? null : +back.toFixed(2), t: +p.t.toFixed(2), dy: +(v.y - yS).toFixed(3), lvl: +(v.y - yC).toFixed(2), dN: +dN.toFixed(1), head: +angErr(v.h, h).toFixed(2), spd: +v.speed.toFixed(2), bad: [] };
    // the jump gap (Volcano Island's fissure, Night City's broken joint: game.js airFrame): a car that falls into it is put
    // back on the run-up, rolling, by design (a stop 10 m before a 42 m gap could not clear it): checked for no gain only
    const RU = r.holes && r.holes.find((hh) => !hh.pit && hh.sR != null && Math.abs(fold(v.hintS, hh.sR) - (hh.sR - 14)) < 3);
    if (RU && v.speed > 10) { f.runup = true; f.S = Math.round(v.hintS - (r.loop ? r.sLine : r.sStart)); const n0 = resp.length; IN = {}; steps(120);
      if (resp.length > n0) f.bad.push('retrigger'); if (sc.maxS != null && pre.maxS != null && sc.maxS > pre.maxS + 0.5) f.bad.push('progress+' + (sc.maxS - pre.maxS).toFixed(1)); if (R.cross > pre.cross) f.bad.push('lap+');
      f.ok = !f.bad.length; return f; }
    const lo = r.loop ? -1e9 : r.sStart - (r.opts.backRoom ?? 0) + 4; if (S <= lo + 0.01) f.clamp = true;   // at the start of an open course: no further back
    if (back != null && back > BACK + 0.15 && !hole) for (let x = S + ds; x <= S + back - BACK + 0.01; x += ds) if (solidAt(Lv.solids, r, x)) { f.solid = true; break; }   // moved back off a solid standing on the road
    if (back == null) f.bad.push('noLastOn'); else if (Math.abs(back - BACK) > 0.15 && !(hole && back > BACK) && !(f.solid && back > BACK) && !(f.clamp && back < BACK)) f.bad.push('back' + back.toFixed(1));
    if (hole && back > BACK) f.hole = true;
    if (Math.abs(p.t) > 0.3) f.bad.push('offCenter'); if (Math.abs(f.dy) > 0.08) f.bad.push('height'); if (Math.abs(f.lvl) > 0.6) f.bad.push('level'); if (dN > 0.5) f.bad.push('nearest');
    if (f.head > 1) f.bad.push('heading'); if (f.spd > 0.05) f.bad.push('moving');
    if (L && Math.abs(v.x - r.pose(S, 0, {}).x) > 0.5) f.bad.push('frame');
    // 2 s idle: no second respawn, still on the road, no lap or score progress
    const n0 = resp.length; IN = {}; steps(1);
    const U1 = v.hintS + L * R.cross; if (pre.U != null && Math.abs(U1 - (pre.U - (back ?? BACK))) > 1.5) { f.bad.push('Ujump' + (U1 - pre.U).toFixed(1)); f.jump = { hint0: +S.toFixed(1), hint1: +v.hintS.toFixed(1), dx: +(v.x - r.pose(S, 0, {}).x).toFixed(2), dz: +(v.z - r.pose(S, 0, {}).z).toFixed(2), spd: +v.speed.toFixed(2) }; }
    if (R.cross > pre.cross) f.bad.push('lap+');
    steps(119);
    const p2 = r.surface(v.x, v.z, v.hintS, {});
    if (resp.length > n0) f.bad.push('retrigger'); if (!p2.onRoad || Math.abs(v.y - p2.y) > 0.3) f.bad.push('offAfter');
    if (sc.maxS != null && pre.maxS != null && sc.maxS > pre.maxS + 0.5) f.bad.push('progress+' + (sc.maxS - pre.maxS).toFixed(1));
    if (R.cross > pre.cross) f.bad.push('lap+');
    f.ok = !f.bad.length; return f;
  };
  // put the car stopped on the road at s (cross consistent), let the game record the on-course point
  const settle = (s, t = 0) => { fresh(); G.placeOnRoad(s); if (t) { const P = r.pose(s, t, {}); v.x = P.x; v.z = P.z; v.y = surfY(P.x, P.z, s); } G.cam.init = false; steps(12); return R.lastOnU; };
  const where = () => { const q = r.surface(v.x, v.z, v.hintS, {}); return { t: +q.t.toFixed(1), dy: +(v.y - q.y).toFixed(1), spd: +v.speed.toFixed(1), offT: +(R.offT || 0).toFixed(2), stuck: +(R.stuckT || 0).toFixed(2), fall: !!R.fall, sink: R.sink != null, onRoad: q.onRoad }; };
  // the car never left the road (a hard solid the void test does not remove, a container wall, stood at the edge): nothing to respawn
  const blocked = (at) => at.onRoad && !at.fall && !at.sink && at.offT === 0;
  const waitResp = (secs) => { const n0 = resp.length; for (let k = 0; k < secs * 60 && resp.length === n0; k++) G.step(1 / 60); return resp.length > n0 ? resp[resp.length - 1] : null; };
  // the void: no barriers, the ground 400 m down, open edges
  const T = Lv.terrain, voidOn = () => { const sv = { seg: r.segments, h: T && T.height, fo: r.opts.fallOff, ey: r.opts.edgeY, ds: Lv.solids }; r.segments = () => {}; if (T) T.height = () => -400; r.opts.fallOff = true; r.opts.edgeY = null; return sv; };
  const voidOff = (sv) => { r.segments = sv.seg; if (T) T.height = sv.h; r.opts.fallOff = sv.fo; r.opts.edgeY = sv.ey; };
  const driveOff = (s, side) => {   // from s, aimed 35 deg off the road toward `side`, 15 m/s, light throttle
    const i = Math.round(s / ds), t = side * Math.max(0, r.rw[i] - 3); settle(s, t);
    const h = tr.heading(s) - side * 0.6; v.reset(v.x, v.z, h, 15); IN = { throttle: 0.35 };
    let lastOn = null; const n0 = resp.length;
    for (let k = 0; k < 12 * 60 && resp.length === n0; k++) { G.step(1 / 60); if (resp.length > n0) break; const q = r.surface(v.x, v.z, v.hintS, {}); if (q.onRoad && !q.hole && Math.abs(v.y - q.y) < 1) { const u = v.hintS + L * R.cross; if (lastOn == null || Math.abs(u - lastOn) < 30) lastOn = u; } }   // (continuous: a fall through another leg's plane is not the road)
    IN = {}; return { e: resp.length > n0 ? resp[resp.length - 1] : null, lastOn, at: where() };
  };
  const rows = [], t0 = performance.now(); let slid = 0;
  try {
    for (const P of list) {
      const s = r.loop ? r.wrapS(P.s) : P.s;
      // void: both sides alternate by point
      { const side = rows.length % 2 ? 1 : -1, sv = voidOn(); let f;
        try {
          const d = driveOff(s, side);
          if (!d.e) f = { test: 'void', s: Math.round(s - (r.loop ? r.sLine : r.sStart)), ok: blocked(d.at), blocked: blocked(d.at), bad: blocked(d.at) ? [] : ['noTrigger'], at: d.at };
          else { f = check(d.e, 'void', s); if (d.lastOn != null && d.e.pre.U != null && Math.abs(d.lastOn - d.e.pre.U) > 3) { f.bad.push('lastOn' + (d.e.pre.U - d.lastOn).toFixed(1)); f.ok = false; }
            // repeat: from where it was put back, straight off again
            const S1 = d.e.S, side2 = -side, h = tr.heading(v.hintS) - side2 * 0.6, P2 = r.pose(v.hintS, side2 * Math.max(0, r.rw[Math.round(v.hintS / ds)] - 3), {});
            v.x = P2.x; v.z = P2.z; v.y = surfY(P2.x, P2.z, v.hintS); v.reset(v.x, v.z, h, 12); IN = { throttle: 0.35 };   // (on a wide pad from near its edge)
            const e2 = waitResp(12); IN = {};
            let g; if (!e2) { const at = where(); g = { test: 'repeat', s: f.S, ok: blocked(at), blocked: blocked(at), bad: blocked(at) ? [] : ['noTrigger'], at }; } else { g = check(e2, 'repeat', S1); if (e2.S < S1 - BACK - 0.5 && !g.hole && !g.solid && !g.runup && !f.runup) { g.bad.push('creep'); g.ok = false; } }
            g.why = P.why; rows.push(g);
          }
        } finally { voidOff(sv); }
        f.why = P.why; rows.push(f);
      }
      // side: onto the real ground 14 m past the barrier line, either side, then further out; forced when it lands on road
      { let e = null, how = 'forced'; const i = Math.round(s / ds);
        for (const [side, extra] of [[1, 14], [-1, 14], [1, 40], [-1, 40]]) {
          settle(s); const P2 = r.pose(s, side * (r.rw[i] + (r.ro ? r.ro[i] : r.railOff) + extra), {}); v.x = P2.x; v.z = P2.z; v.vx = v.vz = 0;
          e = waitResp(5); if (e) { how = 'side' + (side > 0 ? 'R' : 'L') + extra; break; }
        }
        if (!e) { settle(s); const n0 = resp.length; G.respawnToTrack(); e = resp[n0]; }
        const f = check(e, 'side', s); f.how = how; f.why = P.why; rows.push(f);
      }
      // wall: nose into the barrier (or over an open edge), full throttle: the stuck watch (or the off-track one) respawns it.
      // A car that slides along the wall instead and never stops is no failure (noted as `slid`)
      { const side = rows.length % 2 ? -1 : 1, i = Math.round(s / ds); settle(s, side * Math.max(0, r.rw[i] - 2)); v.reset(v.x, v.z, tr.heading(s) - side * 1.45, 3); IN = { throttle: 1 };
        const e = waitResp(8); IN = {};
        if (e) { const f = check(e, 'wall', s); f.why = P.why; rows.push(f); } else slid++; }
      // reset (R key) on the road
      { settle(s); const n0 = resp.length; G.resetCar(); const f = check(resp[n0], 'reset', s); f.why = P.why; rows.push(f); }
    }
    // a circuit: respawned back over the start/finish line, then driven across it again: the lap counts once
    if (r.loop) for (const d of [0.5, 4, 9.5]) {
      const s = r.sLine + d, laps0 = R.laps.length; settle(s); const c0 = R.cross, n0 = resp.length; G.respawnToTrack(); const e = resp[n0];
      const f = check(e, 'line', s); f.why = 'line+' + d;
      const cBack = R.cross;   // after the fold: c0 - 1 when the respawn point is 8 m or more behind the line
      // drive forward along the center line ~40 m: across the line again
      for (let k = 0; k < 6 * 60 && (v.hintS + L * R.cross) < s + L * c0 + 30; k++) { const sh = v.hintS, look = 8 + v.speed * 0.5, want = Math.atan2(tr.x(sh + look) - v.x, tr.z(sh + look) - v.z), er = Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h)); IN = { steer: Math.max(-1, Math.min(1, -er * 2)), throttle: v.speed < 14 ? 0.6 : 0 }; G.step(1 / 60); }
      IN = {}; const ahead = v.hintS + L * R.cross - (s + L * c0);
      f.cross = [c0, cBack, R.cross]; f.lapsDone = R.laps.length - laps0;
      if (R.cross !== c0 || R.laps.length !== laps0 || ahead < 20) { f.bad.push('lapCount ' + f.cross.join('>') + ' laps+' + f.lapsDone + ' ahead' + ahead.toFixed(0)); f.ok = false; }
      rows.push(f);
    }
  } finally {
    G.respawnToTrack = oR; G.resetCar = oC; G.renderer.render = keep.render; if (G.reflect) G.reflect.update = keep.refl; G.input.update = keep.upd; R.limit = keep.limit;
  }
  const bad = rows.filter((f) => !f.ok), by = {}; for (const f of bad) for (const b of f.bad) { const k = b.replace(/[-\d.]+$/, ''); by[k] = (by[k] || 0) + 1; }
  const tests = {}; for (const f of rows) { const t = tests[f.test] || (tests[f.test] = { n: 0, ok: 0 }); t.n++; if (f.ok) t.ok++; }
  const hard = {}; for (const f of rows) { const k = f.why.split(':')[0].replace(/\+.*/, ''); const t = hard[k] || (hard[k] = { n: 0, ok: 0 }); t.n++; if (f.ok) t.ok++; }
  const backs = rows.filter((f) => f.back != null && !f.hole && !f.solid).map((f) => f.back);
  return { summary: { map: G.mapId, loop: !!r.loop, points: list.length, respawns: resp.length, secs: +((performance.now() - t0) / 1000).toFixed(1), tests, hard, bad: bad.length, by, backMin: Math.min(...backs), backMax: Math.max(...backs), holes: rows.filter((f) => f.hole).length, runup: rows.filter((f) => f.runup).length, solid: rows.filter((f) => f.solid).length, blocked: rows.filter((f) => f.blocked).length, slid, how: rows.filter((f) => f.test === 'side').reduce((m, f) => { m[f.how] = (m[f.how] || 0) + 1; return m; }, {}), worst: bad.slice(0, 12).map((f) => `${f.test} s${f.s} ${f.why} ${f.bad.join(',')}`) }, rows };
}
