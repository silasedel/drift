// [brgwall] bridge edge collision checks (page side; run: node dev/run_page.mjs <island|sakura> dev/brgtest.js [port], muted,
// under the headless lock). window.__BRG_SHOTS = 'tag' also saves stills (dev/shots/brg_<tag>_*.jpg).
// Along every bridge (island: the jetty 'bridge', the trestles 'bridge2'; sakura: 'bridge', 'arch', 'loop') cars are slid into
// both edges at several angles and speeds with the throttle held: no tip-up (roll from the wheels' ground, or the body lifted
// off the deck), no pass-through (the car's middle past the edge line, a water fall, a respawn), and how far the outline went
// past the line it should stop at.
const g = window.__game, L = g.level, r = L.road, tr = L.track, v = g.veh, S = {};
const W = (await import('/dev/wave.js')).W; W.play(); g.renderer.applyQuality('low');
const map = g.mapId, tagsOf = map === 'island' ? ['bridge', 'bridge2'] : map === 'karst' ? ['arch', 'gate', 'viaduct', 'sky', 'spiral', 'wrap'] : ['bridge', 'arch', 'loop'];   // [karst] the walled structures (the needle and the coil's open outside are meant to be driven off)
const runs = []; for (const tg of tagsOf) { const T = (tr.tags || []).filter((q) => q.tag === tg).sort((a, b) => a.s0 - b.s0); for (const q of T) { const p = runs[runs.length - 1]; if (p && p.tag === tg && q.s0 - p.s1 < 10) p.s1 = Math.max(p.s1, q.s1); else runs.push({ tag: tg, s0: q.s0, s1: q.s1 }); } }
// the collision line's distance from the centre line at sample i, each side (what the outline must stay inside)
const wT = [0, 1].map((sd) => { const R = r.rails[sd], a = new Float32Array(r.n); for (let i = 0; i < r.n; i++) { r.project(R[i * 2], R[i * 2 + 1], i * tr.ds, S); a[i] = Math.abs(S.t); } return a; });
let resp = 0; const oR = g.respawnToTrack.bind(g), oC = g.resetCar.bind(g); g.respawnToTrack = (s) => { resp++; return oR(s); }; g.resetCar = () => { resp++; return oC(); };
const place = (s, t, yaw, speed) => { const p = r.pose(s, t, {}); const R = g.run; if (R) { R.fall = null; R.sink = null; R.offT = 0; R.stuckT = 0; } v.reset(p.x, p.z, p.h + yaw, speed); v.hintS = s; v.t = t; v.y = r.surface(p.x, p.z, s, S).y; g._air = null; g._sw = null; g.cam.init = false; g.fade = 0; };
const c8 = new Float32Array(8), out = { map, runs: [], fails: [] };
if (map === 'island') { const s28 = r.sLine + 0.28 * r.lapLength; out.at28 = { s: Math.round(s28 - r.sStart), tags: (tr.tags || []).filter((q) => s28 > q.s0 - 20 && s28 < q.s1 + 20).map((q) => q.tag) }; }
for (const R of (window.__BRG_ONLY_SHOTS ? [] : runs)) {
  const st = { tag: R.tag, from: Math.round(R.s0 - r.sStart), to: Math.round(R.s1 - r.sStart), n: 0, tip: 0, through: 0, maxRoll: 0, maxLift: 0, maxOver: 0, hits: 0 };
  // [karst] the coil and the ledge: only their inside (the rock wall) is a wall everywhere; the outside is open over most of it
  const sidesOf = (R) => { if (map !== 'karst' || (R.tag !== 'spiral' && R.tag !== 'wrap')) return [-1, 1]; const dh = tr.heading(R.s0 + 20) - tr.heading(R.s0 + 10); return [Math.atan2(Math.sin(dh), Math.cos(dh)) > 0 ? -1 : 1]; };
  for (const f of [0.15, 0.5, 0.85]) for (const side of sidesOf(R)) for (const yaw of [0.2, 0.5, 1.1]) for (const sp of [6, 15, 27]) {
    const s = R.s0 + (R.s1 - R.s0) * f, i0 = Math.round(s / tr.ds), t0 = side * Math.max(0.3, r.rw[i0] - 1.7);
    // aim at the near edge: try the yaw that heads toward t0's side
    place(s, t0, yaw, sp); const p1 = r.pose(s, t0, {});
    { const h = v.h, fx = -Math.sin(h), fz = -Math.cos(h); r.project(p1.x + fx * 2, p1.z + fz * 2, s, S); if (Math.sign(S.t - t0) !== side) place(s, t0, -yaw, sp); }
    const r0 = resp, yRoad0 = r.surface(v.x, v.z, v.hintS, S).y; let tip = false, thr = false, roll = 0, lift = 0, over = 0, overS = 0, rollS = 0, hit = false, why = '';
    W.drive(2.4, (k, vv) => {
      const R2 = g.run; if (resp > r0 || (R2 && R2.fall)) { if (!thr) { thr = true; why = resp > r0 ? 'respawn' : 'fall'; } return {}; }
      r.project(vv.x, vv.z, vv.hintS, S); const i = S.i, sd = S.t < 0 ? 0 : 1, yR = tr.py[i] + r.lift[i] - S.t * Math.tan(r.bank[i]);
      if (Math.abs(S.t) > wT[sd][i] + 0.05) { thr = true; why = why || 'middle past the line'; }
      { const rr = Math.abs(Math.atan(vv.slopeR || 0)) * 57.3; if (rr > roll) { roll = rr; rollS = [Math.round(S.s - r.sStart), +S.t.toFixed(2), k, vv.surf.join(','), !!(g._air && g._air.on)]; } } lift = Math.max(lift, ((g._air && g._air.live ? g._air.y : vv.y) ?? yR) - yR);
      vv.corners(c8); for (let q = 0; q < 4; q++) { r.project(c8[q * 2], c8[q * 2 + 1], vv.hintS, S); const j = S.i, d = S.t < 0 ? 0 : 1, o = Math.abs(S.t) - wT[d][j]; if (o > -0.05) hit = true; if (k > 2 && o > over) { over = o; overS = [Math.round(S.s - r.sStart), +S.t.toFixed(2), +wT[d][j].toFixed(2), k]; } }
      return { throttle: 0.6, steer: 0 };
    });
    if (roll > 9 || lift > 0.25) tip = true;
    st.n++; if (tip) st.tip++; if (thr) st.through++; if (hit) st.hits++; if (roll > st.maxRoll) { st.maxRoll = +roll.toFixed(1); st.rollAt = [Math.round(s - r.sStart), side, yaw, sp, rollS]; } st.maxLift = Math.max(st.maxLift, +lift.toFixed(2)); if (over > st.maxOver) { st.maxOver = +over.toFixed(2); st.overAt = [Math.round(s - r.sStart), side, yaw, sp, overS]; }
    if ((tip || thr) && out.fails.length < 24) out.fails.push({ tag: R.tag, s: Math.round(s - r.sStart), side, yaw, sp, roll: +roll.toFixed(1), lift: +lift.toFixed(2), over: +over.toFixed(2), why: why || 'tip' });
  }
  out.runs.push(st);
}
const shots = window.__BRG_SHOTS;
if (shots) {
  for (const [k, R] of runs.entries()) {
    if (k > 3) break; const s = (R.s0 + R.s1) / 2, i = Math.round(s / tr.ds);
    place(s, -(r.rw[i] - 1.7), 0.5, 12); W.drive(1.2, () => ({ throttle: 0.5 }));
    g.cam.init = false; for (let q = 0; q < 40; q++) { g.updateCamera && g.updateCamera(1 / 60); }
    g.syncCar && g.syncCar(); const rl = r.project(v.x, v.z, v.hintS, {}), sm = rl.s - r.sStart;
    await W.look(`brg_${shots}_${map}_${k}`, sm - 9, -1.5, 3.2, sm, -(r.rw[i]), 0.4, 60);
  }
}
return out;
