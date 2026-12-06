// [cam] every car: chase camera height / look-down angle at three speeds, the hood eye (hoodcam.js), hood stills for a set.
// dev/cam_rig.mjs --map airfield --js dev/cam_plans/cars.js --tag after   (optional: window.__camCars = 'f1,s13' limits it)
const len = g.level.road.sFinish - g.level.road.sStart, S0 = 0.12, out = {};
const ids = (window.__camCars || g.cars().map((c) => c.id).join(',')).split(',');
const pitch = () => { const d = g.camera.getWorldDirection(new g.camera.position.constructor()); return +(Math.asin(-d.y) * 57.3).toFixed(1); };
for (const id of ids) {
  const r = (out[id] = {}); await K.car(id); const D = (g.model && g.model.dims) || {}; r.h = D.height;
  g.cam.mode = 'chase';
  for (const kmh of [40, 160, 260]) { K.launch(len * S0, kmh); K.drive(30, kmh); r['c' + kmh] = [Math.round(g.veh.speed * 3.6), K.camH().overGround, +(g.camera.position.y - g.veh.y).toFixed(2), pitch()]; }
  g.cam.mode = 'hood'; K.launch(len * S0, 120); K.drive(60, 140);
  const H = g.model.userData.hoodCam; r.hood = H ? { p: H.p.toArray().map((x) => +x.toFixed(3)), open: H.open, fov: H.fov, dash: H.dash, glassD: H.glassD, fwdHit: H.fwdHit, posed: H.posed, ms: H.ms } : null;
  K.drive(1, 140); await K.snap(`cam_${TAG}_hood_${id}`);
  if (['s13', 'f1', 'hoonicorn', 'gr86'].includes(id)) { g.cam.mode = 'chase'; K.launch(len * S0, 120); K.drive(80, 160); await K.snap(`cam_${TAG}_chase_${id}`); }
  g.cam.mode = 'chase';
  K.log(id, r);
}
return out;
