// [damfix] Sakura Pass dam checks (page side; run: node dev/run_page.mjs sakura dev/damtest.js [port], muted, under the headless lock).
//   window.__DAM_SHOTS = 'tag' first to also save stills (dev/shots/dam_<tag>_*.jpg through the dev server's /__shot).
// Off each side of the crest (fast and slow, mid-span and near the abutments): it must start the water fall and be put back,
// never stand below the crest beside or inside the dam. Backing into each drop's face: held (no climb). The normal line
// forward over both drops (slow and fast): it lands, no resets.
const P = await import('/dev/sakura_polish.js'); await P.ready('high');
const g = window.__game, L = g.level, r = L.road, tr = L.track, v = g.veh, st = r.opts.extrasState, ST = tr.steps, S = {};
const cA = ST[0].s, cB = ST[ST.length - 1].s, rel = (s) => s - r.sStart, out = { crest: L.sakuraExtras.dam, viewpoint: L.sakuraExtras.viewpoint, steps: ST.map((q) => rel(q.s)) };
const shots = window.__DAM_SHOTS;
if (shots) {
  const C = await import('/dev/cine_shots.js'), B = tr.bulb;
  const free = async (name, x, y, z, lx, ly, lz, fov = 60) => { L.focusS = r.project(x, z, cA, {}).s; g.camera.position.set(x, y, z); g.camera.up.set(0, 1, 0); g.camera.lookAt(lx, ly, lz); g.camera.fov = fov; g.camera.updateProjectionMatrix(); for (let i = 0; i < 6; i++) { L.update(0.016, g.time, g.camera, g.camera.position.clone()); g.renderer.render(0.016, g.time); } return C.shot(name); };
  await P.cam(`dam_${shots}_vptop`, rel(B.sc), 0, 32, 0, -78, 70);
  await P.cam(`dam_${shots}_view`, rel(B.sc - 34), 0, 1.7, 0, -5, 60);
  await P.cam(`dam_${shots}_crest`, rel(cA + 3), 0, 1.6, 0, -6, 60);
  await P.cam(`dam_${shots}_drop2`, rel(cB - 8), 0, 1.6, 0, -10, 60);
  { const sd = out.viewpoint.side, sB = B.sc + 7, pb = r.pose(sB + 1, -sd * (tr.val('rw', sB + 1) + 1.2), {}), fa = tr.heading(sB) + out.viewpoint.benchFacing * Math.PI / 180, dx = Math.sin(fa), dz = Math.cos(fa), l = 1, y = tr.y(sB);
    await free(`dam_${shots}_bench`, pb.x - dx / l * 4, y + 2.2, pb.z - dz / l * 4, pb.x + dx / l * 30, y - 3, pb.z + dz / l * 30, 65); }
  const sm = (cA + cB) / 2, c = r.pose(sm, 0, {}), y = tr.y(sm), dn = L.sakuraExtras.dam ? 1 : 1;
  for (const [nm, t, up, look] of [['side_a', 45, 3, -3], ['side_b', -45, -12, -16]]) { const p = r.pose(sm, t, {}); await free(`dam_${shots}_${nm}`, p.x, y + up, p.z, c.x, y + look, c.z, 70); }
  { const p = r.pose(cA + 12, 9, {}), q = r.pose(cA + 2, 0, {}); await free(`dam_${shots}_abut`, p.x, tr.y(cA) + 4, p.z, q.x, tr.y(cA) - 1, q.z, 70); }
}
// ---- driving
if (window.__DAM_ONLY_SHOTS) return out;
const W = (await import('/dev/wave.js')).W; W.play(); g.renderer.applyQuality('low'); L.setupShadows(g.renderer.q);   // (W.drive stops after 22 s of wall time: the low tier keeps the runs whole)
let resp = 0; const oR = g.respawnToTrack.bind(g), oC = g.resetCar.bind(g); g.respawnToTrack = (s) => { resp++; return oR(s); }; g.resetCar = () => { resp++; return oC(); };
const place = (s, t, yaw, speed) => { const p = r.pose(s, t, {}); const R = g.run; if (R) { R.fall = null; R.sink = null; R.offT = 0; } v.reset(p.x, p.z, p.h + yaw, speed); v.hintS = s; v.t = t; v.y = r.surface(p.x, p.z, s, S).y; g._air = null; g._sw = null; g.cam.init = false; g.fade = 0; };
const crestY = (s) => tr.y(Math.min(Math.max(s, cA + 0.1), cB - 2.1));
const e = L.sakuraExtras.dam.crest / 2;
// off the edges
out.off = [];
for (const [where, s] of [['near A', cA + 4], ['mid', (cA + cB) / 2], ['3/4', cA + (cB - cA) * 0.75], ['near B', cB - 6]]) for (const yaw of [-0.55, 0.55]) for (const sp of [8, 1.8]) {
  place(s, 0, yaw, sp); const r0 = resp, f0 = L.sakuraExtras.fall ? { ...L.sakuraExtras.fall } : {}; let fell = null, bad = 0, worst = 0, side = null, minT = 1e9;
  W.drive(sp > 4 ? 10 : 14, (i) => {
    const R = g.run;
    if (R && R.fall && fell === null) { fell = +(i / 60).toFixed(2); side = R.fall.wY; }
    if (R && !R.fall && resp === r0) { r.project(v.x, v.z, v.hintS, S); const below = crestY(S.s) - (v.y ?? 0), beside = Math.abs(S.t) - e; if (S.s > cA && S.s < cB && below > 1.2 && beside < 4) { bad++; worst = Math.max(worst, below); } }
    if (R && R.fall) { r.project(R.fall.com.x, R.fall.com.z, R.fall.s, S); if (S.s > cA && S.s < cB && R.fall.com.y < crestY(S.s) - 1) minT = Math.min(minT, Math.abs(S.t) - e); }
    return { throttle: sp > 4 ? 0.25 : 0.12 };
  });
  const f1 = L.sakuraExtras.fall || {};
  out.off.push({ where, yaw, sp, fell, water: side == null ? null : +(side - crestY(s)).toFixed(1), respawned: resp > r0, bad, worst: +worst.toFixed(1), faceGap: minT < 1e8 ? +minT.toFixed(2) : null, faceHits: (f1.face || 0) - (f0.face || 0), rockHits: (f1.rock || 0) - (f0.rock || 0) });
}
// backing into each drop's face
out.reverse = [];
for (const q of ST) for (const yaw of [0, 0.25]) {
  place(q.s + 4.5, 0, yaw, 0); const h0 = st.stepHits || 0, r0 = resp, yLow = r.surface(v.x, v.z, v.hintS, S).y; let minS = 1e9, maxY = -1e9, maxRev = 0;
  W.drive(3.5, (i, vv) => { if (resp > r0) return {}; r.project(vv.x, vv.z, vv.hintS, S); minS = Math.min(minS, S.s - q.s); maxY = Math.max(maxY, (g._air && g._air.y) ?? vv.y ?? 0); maxRev = Math.max(maxRev, -(vv.vx * Math.sin(q.h) + vv.vz * Math.cos(q.h))); return { brake: 0.8 }; });
  out.reverse.push({ step: rel(q.s), yaw, held: (st.stepHits || 0) > h0, minCentreBehindFace: +minS.toFixed(2), rose: +(maxY - yLow).toFixed(2), revSpeed: +maxRev.toFixed(1), resets: resp - r0 });
}
// the normal line forward over both drops
out.forward = [];
for (const [sp, s0] of [[4, cA - 20], [4, cB - 20], [18, cA - 70]]) {
  place(s0, 0, 0, sp); const r0 = resp, a0 = st.airSteps || 0; let land = 0, maxS = 0, minY = 1e9;
  W.drive(sp > 10 ? 18 : 16, (i, vv) => {
    const s = vv.hintS; maxS = Math.max(maxS, s); if (g._air && g._air.land) land = Math.max(land, g._air.land);
    const look = 6 + vv.speed * 0.5, want = Math.atan2(tr.x(s + look) - vv.x, tr.z(s + look) - vv.z), er = Math.atan2(Math.sin(want - vv.h), Math.cos(want - vv.h));
    if (s > Math.min(cB + 30, s0 + 60 + sp * 12)) return { brake: 1 };
    return { steer: Math.max(-1, Math.min(1, -er * 2.5)), throttle: vv.speed < sp ? 0.5 : 0, brake: vv.speed > sp + 2 ? 0.4 : 0 };
  });
  out.forward.push({ sp, from: +(s0 - cA).toFixed(0), went: +(maxS - s0).toFixed(0), resets: resp - r0, reachedPastB: +(maxS - cB).toFixed(1), airSteps: (st.airSteps || 0) - a0, kmhEnd: Math.round(v.speed * 3.6) });
}
return out;
