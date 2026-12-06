// [cam] GPU ms of the blur passes only (dev/cam_rig.mjs), chase at speed and with the camera pushed low
const len = g.level.road.sFinish - g.level.road.sStart, S0 = { sakura: 0.31, city: 0.12, karst: 0.2 }[MAP] ?? 0.2, out = { map: MAP };
await K.car('s13'); K.launch(len * S0, 150); K.drive(90, 180); out.blurMs = K.blurMs();
const orig = g.updateCamera; g.updateCamera = function (dt, t) { orig.call(this, dt, t); this.camera.position.y -= 1.5; this.camera.updateMatrixWorld(); };
K.drive(20, 180); out.blurMsLow = K.blurMs(); await K.snap(`cam_${TAG}_${MAP}_benchlow`); g.updateCamera = orig;
return out;
