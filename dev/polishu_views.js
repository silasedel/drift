// [polishU] Fixed viewpoints for the older-map polish pass, so before / after pairs come from the same cameras.
// Page-side: (await import('/dev/polishu_views.js')).shoot(mapId, ['road1', 'high1', ...] | null)
// road*: chase camera at road level (car parked at s, rolling); high*/look*: free camera (s, t, up) -> (s2, t2, up2).
let W;
const abs = (s) => s - (window.__game.level.road.sStart - window.__game.level.track.s0);
function grab(w = 1280) {
  const g = window.__game, src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.9);
}
function chase(s, t = 0, spd = 16, n = 50, steer = 0) {
  const g = window.__game; W.at(s, t, spd); W.drive(n / 60, () => ({ throttle: 0.3, steer }));
  for (let i = 0; i < 6; i++) g.renderer.render(0.016, g.time);
  return grab();
}
function look(s, t, up, s2, t2, up2, fov = 55) {
  const g = window.__game, r = g.level.road, tr = g.level.track, a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {});
  W.at(s2, t2, 0);   // the car out of the way at the target (so the scatter / lamp pool streams round the view)
  g.level.focusS = r.sStart + s; g.camera.position.set(a.x, tr.y(r.sStart + s) + up, a.z); g.camera.up.set(0, 1, 0);
  g.camera.lookAt(b.x, tr.y(r.sStart + s2) + up2, b.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(r.sStart + s, true);
  if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera);
  for (let i = 0; i < 10; i++) g.renderer.render(0.016, g.time);
  return grab();
}
// [polishU] head-lamp beam views: the car parked at s (lamps on), the camera free: chase-high behind, side-on, three-quarter front
function camAt(s, t, up, s2, t2, up2, fov = 55) {
  const g = window.__game, r = g.level.road, tr = g.level.track, a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {});
  g.camera.position.set(a.x, tr.y(r.sStart + s) + up, a.z); g.camera.up.set(0, 1, 0); g.camera.lookAt(b.x, tr.y(r.sStart + s2) + up2, b.z);
  g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  if (g.beams) g.beams.update(0.016, { env: g.level.env, camera: g.camera, show: false, night: !!(g.level.def && g.level.def.night) });
  if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera);
  for (let i = 0; i < 10; i++) g.renderer.render(0.016, g.time);
  return grab();
}
function beams(s, t = 0) {
  const g = window.__game; W.at(s, t, 0); W.step(10); const out = {};
  out.chase = chase(s, t, 10, 30);
  W.at(s, t, 0); W.step(5); const g2 = g.veh, sc = g2.hintS - g.level.road.sStart;
  out.side = camAt(sc + 4, t - 7, 1.4, sc + 7, t, 0.6);
  out.front = camAt(sc + 16, t + 6, 1.6, sc, t, 0.8);
  out.high = camAt(sc - 9, t, 4.5, sc + 14, t, 0);
  return out;
}
export async function beamShots(id, which) {
  W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
  const tr = g.level.track, r = g.level.road, tun = (tr.tags || []).find((x) => x.tag === 'tunnel');
  const S = { lot: abs(180), city: 420, harbor: 520, sakura: 400 }[id] ?? 200;
  const img = {};
  for (const [k, v] of Object.entries(beams(S))) img['beam_' + k] = v;
  if (tun && which !== 'open') for (const [k, v] of Object.entries(beams(tun.s0 + 30 - r.sStart))) img['tunnel_' + k] = v;
  return { img, info: { tunnel: tun ? [Math.round(tun.s0), Math.round(tun.s1)] : null, sStart: Math.round(r.sStart), car: g.carId || (g.settings && g.settings.car) } };
}
const V = {
  lot: {   // course s (dress_lot.js coordinates, not from sStart): abs() converts
    road1: () => chase(abs(176), 0, 12), road2: () => chase(abs(330), -27, 12), road3: () => chase(abs(200), 50, 10, 50, 0.25), road4: () => chase(abs(250), -60, 12),
    high1: () => look(abs(150), -40, 30, abs(260), 10, 0, 60), high2: () => look(abs(420), 60, 45, abs(300), 0, 0, 60), low1: () => look(abs(200), 20, 1.6, abs(340), -30, 3, 60),
  },
  airfield: {   // course s (dress_airfield.js coordinates)
    road1: () => chase(abs(240), 0, 18), road2: () => chase(abs(480), 60, 14), road3: () => chase(abs(600), -66, 14), road4: () => chase(abs(330), 70, 12, 50, 0.2),
    high1: () => look(abs(250), -40, 30, abs(450), 90, 0, 60), high2: () => look(abs(800), 130, 40, abs(550), 90, 0, 60), low1: () => look(abs(450), 72, 1.6, abs(560), 110, 6, 60),
    tower: () => look(abs(255), 62, 1.6, abs(300), 98, 9, 55), edge1: () => chase(abs(520), 76, 12), lights: () => look(abs(400), 18, 1.1, abs(450), 23.7, 0, 50),
  },
  harbor: {
    road1: () => chase(180, 0, 16), road2: () => chase(520, 0, 16), road3: () => chase(800, 0, 16), road4: () => chase(1150, 0, 14), road5: () => chase(1550, 0, 14), road6: () => chase(2000, 0, 16),
    high1: () => look(480, -10, 30, 640, 0, 0, 60), high2: () => look(1050, 0, 40, 1200, 0, 0, 60), low1: () => look(600, 5, 1.6, 700, -8, 3, 60),
  },
  city: {
    road1: () => chase(150, 0, 14), road2: () => chase(420, 0, 14), road3: () => chase(900, 0, 16), road4: () => chase(1450, 0, 14), road5: () => chase(1750, 0, 14), road6: () => chase(2050, 0, 14),
    win1: () => look(1440, 2, 1.4, 1470, -12, 7, 50), roof1: () => look(470, 4, 9, 560, -60, -8, 60), high1: () => look(250, -12, 30, 420, 0, 0, 60), high2: () => look(1000, 20, 40, 1200, 0, 0, 60), low1: () => look(1700, 3, 1.6, 1780, 0, 3, 60),
    // [cityv2] the depth layers out to the skyline: wide elevated looks both ways off the route, a street-level look down a grid street
    wide1: () => look(1000, 0, 90, 1000, 1200, 20, 60), wide2: () => look(1000, 0, 90, 1000, -1200, 20, 60), wide3: () => look(400, 0, 140, 400, -1500, 0, 70), street1: () => look(120, 0, 1.7, 300, 0, 2.5, 60), street2: () => look(2150, 0, 1.7, 2350, 0, 4, 60),
  },
};
export async function shoot(id, names) {
  W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
  const set = V[id] || {}, img = {}, info = {};
  for (const k of names || Object.keys(set)) { if (!set[k]) continue; try { img[k] = set[k](); } catch (e) { info[k] = String(e).slice(0, 200); } }
  info.len = Math.round(g.level.road.sFinish - g.level.road.sStart); for (const k of ['cityRoofs', 'harborWear', 'airfieldAge', 'lotWear', 'harborYard', 'cityStreet']) if (g.level[k]) info[k] = g.level[k]; info.q = g.renderer.qualityName;
  return { img, info };
}
