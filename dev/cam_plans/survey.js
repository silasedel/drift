// [cam] before / after survey (dev/cam_rig.mjs --tag before|after): per map, four cars in chase and hood at speed, a short
// frame sequence, a forced low camera, camera heights against speed, GPU ms of the blur. Shots: dev/shots/cam_<tag>_<map>_*.jpg
const out = { map: MAP }, len = g.level.road.sFinish - g.level.road.sStart;
const S0 = { sakura: 0.31, city: 0.12, karst: 0.2 }[MAP] ?? 0.2;
const cars = MAP === 'sakura' ? ['s13', 'f1', 'hoonicorn', 'gr86'] : ['s13', 'f1'];
const name = (s) => `cam_${TAG}_${MAP}_${s}`;
for (const id of cars) {
  out[id] = { car: await K.car(id) };
  g.cam.mode = 'chase';
  K.launch(len * S0, 120); K.drive(150, 170);
  out[id].chase = { kmh: Math.round(g.veh.speed * 3.6), ...K.camH() }; await K.snap(name(id + '_chase'));
  // camera height against speed (chase), held on the same stretch
  out[id].h = {};
  for (const kmh of [40, 120, 220]) { K.launch(len * S0, kmh); K.drive(40, kmh); out[id].h[kmh] = { kmh: Math.round(g.veh.speed * 3.6), ...K.camH() }; }
  g.cam.mode = 'hood'; g.cam.init = false;
  K.launch(len * S0, 120); K.drive(150, 170);
  out[id].hood = { kmh: Math.round(g.veh.speed * 3.6), ...K.camH() }; await K.snap(name(id + '_hood'));
  g.cam.mode = 'chase';
}
// a short sequence at speed (chase, first car)
await K.car(cars[0]); K.launch(len * S0, 150); K.drive(120, 180);
for (let i = 0; i < 4; i++) { K.drive(1, 180); await K.snap(name('seq' + i)); }
// the low camera moment: the chase camera pushed down toward the road
const orig = g.updateCamera;
for (const drop of [0.9, 1.5]) {
  g.updateCamera = function (dt, t) { orig.call(this, dt, t); this.camera.position.y -= drop; this.camera.updateMatrixWorld(); };
  K.drive(20, 180); out['low' + drop] = K.camH(); await K.snap(name('low' + drop));
}
g.updateCamera = orig;
// GPU ms of the blur passes at speed (synced pass timing, chase), and in the low camera
K.launch(len * S0, 150); K.drive(60, 180); out.blurMs = K.blurMs();
g.updateCamera = function (dt, t) { orig.call(this, dt, t); this.camera.position.y -= 1.5; this.camera.updateMatrixWorld(); };
K.drive(20, 180); out.blurMsLow = K.blurMs(); g.updateCamera = orig;
if (g.model) out.hoodEye = g.model.userData.hoodCam || null;
return out;
