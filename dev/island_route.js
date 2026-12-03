// [isl2] Look-dev and test helper for the Volcano Island route (the jetty and the Fumarole Climb). In the page:
//   const I = await import('/dev/island_route.js'); await I.ready();
//   await I.look('island_route_x', 1900, 0, 3, 1960, 0, 2);      // free camera along the course (s, t right, up) -> (s2, t2, up2)
//   await I.lookXYZ('island_route_top', [x, y, z], [x2, y2, z2]); // free camera in world space
//   await I.chase('island_route_c', 820, 0, 16);                  // chase camera, car rolling at 16 m/s
//   I.fall(860, 1, 18, 3)  -> drive straight off the edge on side +1 (right) / -1 at 18 m/s and report what happened
//   await I.perf()          -> draw calls, triangles, gpu ms at the current view
// Frames are saved through the dev server's /__shot (dev/shots/<name>.jpg). Nothing here plays audio.
export const g = () => window.__game;
export async function ready() {
  for (let i = 0; i < 200 && (!window.__game || ['boot', 'loading'].includes(window.__game.state)); i++) await new Promise((r) => setTimeout(r, 250));
  await new Promise((r) => setTimeout(r, 1200));
  const G = g(); G.muted = true; G.applySettings(); G.loop = () => {}; G.noAutoPause = true;
  for (let i = 0; i < 400 && G.state === 'countdown'; i++) G.step(1 / 60);
  return G.state;
}
export function step(n = 1) { const G = g(); for (let i = 0; i < n; i++) G.step(1 / 60); }
export function at(s, t = 0, speed = 0) { const G = g(), r = G.level.road, p = r.pose(r.sStart + s, t, {}); G.veh.reset(p.x, p.z, p.h, speed); G.veh.hintS = p.s; G.cam.init = false; step(30); }
export function drive(secs, fn) {
  const G = g(), v = G.veh, orig = G.input.update; let i = 0;
  G.input.update = function () { const o = fn(i, v) || {}, st = this.state; st.steer = o.steer || 0; st.throttle = o.throttle || 0; st.brake = o.brake || 0; st.handbrake = o.handbrake || 0; st.clutch = false; st.digital = false; st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st; };
  for (i = 0; i < secs * 60; i++) G.step(1 / 60);
  G.input.update = orig;
}
export async function save(name, w = 1280) {
  const G = g(); G.renderer.render(0.016, G.time);
  const src = G.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const r = await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return r.ok ? name : 'fail';
}
function frameAt(px, py, pz, tx, ty, tz, fov, focusS) {
  const G = g(), cam = G.camera; if (focusS != null) G.level.focusS = focusS;
  cam.position.set(px, py, pz); cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); cam.fov = fov; cam.far = Math.max(cam.far, 30000); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  G.level.update(0.016, G.time, cam, cam.position.clone()); G.level.scatter && G.level.scatter.update(focusS ?? G.veh.hintS, true);
  if (G.reflect && G.reflect.update) G.reflect.update(0.016, cam);
  for (let i = 0; i < 8; i++) G.renderer.render(0.016, G.time);
}
export async function look(name, s, t, up, s2, t2, up2, fov = 55) {
  const G = g(), r = G.level.road, tr = G.level.track, a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {});
  frameAt(a.x, tr.y(r.sStart + s) + up, a.z, b.x, tr.y(r.sStart + s2) + up2, b.z, fov, r.sStart + s);
  return save(name);
}
export async function lookXYZ(name, p, q, fov = 50, focusS = null) { frameAt(p[0], p[1], p[2], q[0], q[1], q[2], fov, focusS); return save(name); }
export async function chase(name, s, t = 0, spd = 16, n = 60) { at(s, t, spd); drive(n / 60, () => ({ throttle: 0.4 })); return save(name); }
// drive off the edge: from s, steer toward side (+1 right, -1 left) at speed; returns a trace of what the run saw
export function fall(s, side = 1, spd = 18, secs = 4) {
  const G = g(), v = G.veh, R = G.run, out = { start: s, side, events: [] }; at(s, 0, spd); const s0 = v.hintS; let sank = false, faded = false;
  drive(secs, (i) => {
    if (R.sink != null && !sank) { sank = true; out.events.push(['splash', i, +(v.y ?? 0).toFixed(2), Math.round(v.hintS - G.level.road.sStart)]); }
    if (G.fade > 0.9 && !faded) { faded = true; out.events.push(['fade', i, +(v.y ?? 0).toFixed(2)]); }
    return { throttle: 0.5, steer: i < 50 ? side * 0.55 : 0 };
  });
  const r = G.level.road; out.end = { s: Math.round(v.hintS - r.sStart), t: +(v.t || 0).toFixed(1), y: +(v.y ?? 0).toFixed(2), roadY: +G.level.track.y(v.hintS).toFixed(2), kmh: Math.round(v.speed * 3.6) };
  out.respawned = Math.abs(v.t || 0) < 0.5 && v.speed < 1; out.ds = Math.round(v.hintS - s0); return out;
}
export async function perf() {
  const G = g(), R = G.renderer, info = R.gl.info; const drs = R.drs && R.drs.on; if (R.drs) R.drs.on = false;
  for (let i = 0; i < 20; i++) R.render(1 / 60, G.time);
  info.autoReset = false; info.reset(); R.render(1 / 60, G.time); const o = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
  const gs = []; for (let k = 0; k < 5; k++) { for (let i = 0; i < 12; i++) R.render(1 / 60, G.time); await new Promise((r) => setTimeout(r, 50)); gs.push(+(R.pipe && R.pipe.gpuMs || 0).toFixed(2)); }
  if (R.drs) R.drs.on = drs; gs.sort((a, b) => a - b); o.gpuMs = gs[2]; o.q = R.qualityName; return o;
}
