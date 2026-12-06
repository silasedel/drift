// [cam] the old gather's dilution over the whole frame, camera at its height and pushed low (dev/cam_lib.js mbStats)
const len = g.level.road.sFinish - g.level.road.sStart, S0 = { sakura: 0.31, city: 0.12, karst: 0.2 }[MAP] ?? 0.2, out = { map: MAP };
const orig = g.updateCamera;
await K.car('s13'); K.launch(len * S0, 150); K.drive(90, 180); out.normal = { ...K.camH(), ...K.mbStats() };
for (const d of [0.8, 1.5]) { g.updateCamera = function (dt, t) { orig.call(this, dt, t); this.camera.position.y -= d; this.camera.updateMatrixWorld(); }; K.drive(12, 180); out['low' + d] = { ...K.camH(), ...K.mbStats() }; }
g.updateCamera = orig;
return out;
