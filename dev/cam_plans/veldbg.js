// [cam] the velocity buffer at a grid of points, camera normal and pushed low (the "blur drops out low" check)
const len = g.level.road.sFinish - g.level.road.sStart, S0 = { sakura: 0.31, city: 0.12, karst: 0.2 }[MAP] ?? 0.2, out = { map: MAP };
const pts = []; for (const v of [0.85, 0.7, 0.6, 0.45, 0.3]) for (const u of [0.05, 0.2, 0.8, 0.95]) pts.push([u, v]);   // v from the bottom (gl)
await K.car('s13'); K.launch(len * S0, 150); K.drive(120, 180);
out.normal = { cam: K.camH(), kmh: Math.round(g.veh.speed * 3.6), v: K.velAt(pts) };
const orig = g.updateCamera;
g.updateCamera = function (dt, t) { orig.call(this, dt, t); this.camera.position.y -= 1.5; this.camera.updateMatrixWorld(); };
K.drive(20, 180); out.low = { cam: K.camH(), kmh: Math.round(g.veh.speed * 3.6), v: K.velAt(pts) }; await K.snap(`cam_${TAG}_${MAP}_dbglow`);
g.updateCamera = orig; K.drive(20, 180); await K.snap(`cam_${TAG}_${MAP}_dbgnorm`);
return out;
