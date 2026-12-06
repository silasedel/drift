// [cam] the camera pushed low at speed: 10 consecutive frames (does the blur hold, frame to frame, everywhere it should?)
const len = g.level.road.sFinish - g.level.road.sStart, S0 = { sakura: 0.31, city: 0.12, karst: 0.2 }[MAP] ?? 0.2, out = { map: MAP };
const orig = g.updateCamera;
await K.car('s13'); K.launch(len * S0, 150); K.drive(90, 180);
for (const d of [0, 1.5]) {
  g.updateCamera = d ? function (dt, t) { orig.call(this, dt, t); this.camera.position.y -= d; this.camera.updateMatrixWorld(); } : orig;
  K.drive(10, 180);
  for (let i = 0; i < 10; i++) { K.drive(1, 180); await K.snap(`cam_${TAG}_${MAP}_fl${d ? 'low' : 'mid'}${i}`); }
}
g.updateCamera = orig;
return out;
