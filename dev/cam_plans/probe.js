// [cam] the blur with the chase camera at its height and forced lower (the "low camera" glitch), GPU ms per stage
const out = {};
out.cars = g.cars().map((c) => c.id).join(' ');
out.car0 = g.save.car;
K.launch(300, 140);
out.kmh = K.drive(90, 150);
out.camH = K.camH();
await K.snap('cam_probe_base');
const orig = g.updateCamera;
for (const drop of [0.8, 1.4, 1.8]) {
  g.updateCamera = function (dt, t) { orig.call(this, dt, t); this.camera.position.y -= drop; this.camera.updateMatrixWorld(); };
  K.drive(20, 150); out['low' + drop] = K.camH(); await K.snap('cam_probe_low' + drop);
}
g.updateCamera = orig;
out.gpu = await K.gpu(60, 150);
return out;
