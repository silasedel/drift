// [isl-tube] The report's stills (dev/run_page.mjs, muted): the glass tube from the cut to the far portal, inside with the sea life,
// the curve out into the bay, a high view, and the deck-curb bumps (the Needle and the jetty) with a car going at them.
// window.__ISL_PREFIX names the files (dev/shots/<prefix><view>.jpg); on a build without the tube (before) only the
// trestle / bump views are taken.
const S = await import('/dev/isl_tube_shots.js');
const T = await import('/dev/isl_tube.js'); await T.ready();
const G = window.__game, L = G.level, tr = L.track, road = L.road, Z = tr.tube, pre = window.__ISL_PREFIX || 'f_', out = { shots: [], perf: {} };
const v = G.veh, frameAt = async (name, p, q, fov, fs) => { const cam = G.camera; L.focusS = fs; cam.position.set(...p); cam.up.set(0, 1, 0); cam.lookAt(...q); cam.fov = fov; cam.far = Math.max(cam.far, 30000); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  for (let k = 0; k < 40; k++) L.update(0.05, G.time + k * 0.05, cam, cam.position.clone()); L.scatter && L.scatter.update(fs, true); if (G.reflect && G.reflect.update) G.reflect.update(0.016, cam); for (let i = 0; i < 8; i++) G.renderer.render(0.016, G.time); out.shots.push(await S.save(pre + name)); };
// a car driven at a deck's edge: from t0 aimed at angle yaw (rad) toward side at speed, the frame taken after n steps from a fixed camera
async function bump(name, s, side, yaw, sp, n, camOff) {
  const p = road.pose(s, side * Math.max(0.3, road.rw[Math.round(s / tr.ds)] - 2.2), {}); v.reset(p.x, p.z, p.h - side * yaw, sp); v.hintS = s; G._air = null; G._hop = null; G.cam.init = false; if (G.run) { G.run.fall = null; G.run.sink = null; }
  const orig = G.input.update; G.input.update = function () { const st = this.state; st.steer = 0; st.throttle = 0.6; st.brake = 0; st.handbrake = 0; st.clutch = false; st.digital = false; st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st; };
  try { for (let i = 0; i < n; i++) G.step(1 / 60); } finally { G.input.update = orig; }
  const c = road.pose(s + camOff[0], side * camOff[1], {}), cam = G.camera; cam.position.set(c.x, tr.y(s) + camOff[2], c.z); cam.lookAt(v.x, (v.y || tr.y(s)) + 0.6, v.z); cam.fov = 50; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  for (let i = 0; i < 8; i++) G.renderer.render(0.016, G.time); out.shots.push(await S.save(pre + name));
  return { fall: !!(G.run && (G.run.fall || G.run.sink != null)), t: +(v.t || 0).toFixed(2), kmh: Math.round(v.speed * 3.6) };
}
const runs = T.runs();
async function doBumps() {
  const needle = runs.filter((r) => r.tag === 'bridge2').pop(), jetty = runs.find((r) => r.tag === 'bridge');
if (needle) { const s = needle.s0 + (needle.s1 - needle.s0) * 0.22; out.needleFast = await bump('bump_needle_fast', s, -1, 0.5, 19, 28, [-14, 5.5, 3.2]); out.needleSlow = await bump('bump_needle_slow', s, -1, 0.5, 2.5, 120, [-14, 5.5, 3.2]); }
if (jetty) { const s = jetty.s0 + (jetty.s1 - jetty.s0) * 0.15; out.jettyFast = await bump('bump_jetty_fast', s, 1, 0.5, 19, 34, [-14, -5.5, 3.2]); }

}
if (!Z) {   // before: the Old Trestle
  await doBumps();
  const tre = runs.filter((r) => r.tag === 'bridge2')[0];
  if (tre) { const m = (tre.s0 + tre.s1) / 2, P = (s, t, up) => S.P(s, t, up);
    await frameAt('trestle_deck', P(tre.s0 - 30, 0, 1.6), P(tre.s0 + 40, 0, 1.2), 60, tre.s0 - 30);
    const c = P(m, 0, 0); await frameAt('trestle_high', [c[0] - 160, 140, c[2] - 200], [c[0], 0, c[2]], 50, m); }
  return out;
}
const r = await S.run({ prefix: pre, set: 'all' }); Object.assign(out, { tube: r.tube, stats: r.stats, perf: r.perf }); out.shots.push(...r.shots);
// inside with the fish: from the deck looking out sideways at mid tube, and the car in the curve
const gm = (Z.g0 + Z.g1) / 2;
await frameAt('fish_side', S.P(gm - 16, 2.5, 1.5), S.P(gm + 2, -9, 2.6), 64, gm - 16);
await frameAt('fish_up', S.P(Z.g0 + 70, 0, 1.3), S.P(Z.g0 + 80, 6, 7.5), 74, Z.g0 + 70);
// the turtle: from the tube's nearest point, looking at it (it keeps swimming while the frame settles)
{ const tu = L.root.getObjectByName('isl-tube:turtle');
  if (tu) { const q = tr.project(tu.position.x, tu.position.z, -1, {}), s = Math.min(Z.g1 - 5, Math.max(Z.g0 + 5, q.s)), p = S.P(s, 0, 1.6); G.time += 0; const wp = tu.position.clone();
    await frameAt('turtle', p, [wp.x, wp.y, wp.z], 46, s); out.turtle = { at: [wp.x, wp.y, wp.z].map((x) => +x.toFixed(1)), s: Math.round(s - road.sStart) }; } }
{ const vl = L.root.getObjectByName('isl-tube:from-above'); out.veil = vl ? { vis: vl.visible, parentVis: vl.parent && vl.parent.visible, on: vl.material.uniforms.uOn.value, n: vl.geometry.index.count, ro: vl.renderOrder, y: vl.geometry.attributes.position.getY(0) } : null; }
await doBumps();
return out;
