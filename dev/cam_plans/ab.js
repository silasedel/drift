// [cam] blur A/B on identical frames (the same plan on two builds): chase at speed, the camera pushed low, the F1; + blur GPU ms
const len = g.level.road.sFinish - g.level.road.sStart, S0 = { sakura: 0.31, city: 0.12, karst: 0.2 }[MAP] ?? 0.2, out = { map: MAP };
const orig = g.updateCamera, drop = (d) => { g.updateCamera = d ? function (dt, t) { orig.call(this, dt, t); this.camera.position.y -= d; this.camera.updateMatrixWorld(); } : orig; };
for (const id of ['s13', 'f1']) {
  await K.car(id); drop(0); K.launch(len * S0, 150); K.drive(100, 180); await K.snap(`cam_${TAG}_${MAP}_ab_${id}`);
  if (id === 's13') {
    out.ms = K.blurMs(120);
    drop(1.5); K.drive(12, 180); await K.snap(`cam_${TAG}_${MAP}_ab_low`); out.msLow = K.blurMs(120); drop(0);
  }
}
return out;
