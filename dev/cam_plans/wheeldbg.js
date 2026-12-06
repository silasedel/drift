// [cam] dev: class / mask images beside the rear wheel at 180 km/h (dev/cam_lib.js classImage), red calipers fitted, and the
// meshes under the rear-left wheel and hub (name, role, whether they spin)
const len = g.level.road.sFinish - g.level.road.sStart, orig = g.updateCamera, id = TAG.split(':')[1] || 's13', M = await import('/src/drift/carmods.js');
await K.car(id); M.dressCar(g.model, g.carOf(id), { caliper: '#c41e2a' });
g.updateCamera = function (dt, t) { orig.call(this, dt, t); const v = this.veh, cam = this.camera, sx = Math.cos(v.h), sz = -Math.sin(v.h), bx = -Math.sin(v.h) * 1.3, bz = -Math.cos(v.h) * 1.3;
  cam.position.set(v.x + sx * 2.4 + bx, v.y + 0.45, v.z + sz * 2.4 + bz); cam.lookAt(v.x + bx, v.y + 0.33, v.z + bz); cam.fov = 40; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
const kmh = +(TAG.split(':')[2] || 180);
K.launch(len * 0.12, kmh); K.drive(40, kmh); await K.snap(`cam_dbg_wheel_${id}`); await K.classImage(`cam_dbg_wheelcls_${id}`);
{ const L = g.renderer.pipe.look, s0 = L.shutter; L.shutter = 0; K.drive(1, kmh); await K.snap(`cam_dbg_wheelnoblur_${id}`); L.shutter = s0; K.drive(2, kmh); }
const P = g.renderer.pipe, spinInfo = { spin: P.wheelSpin.map((x) => +x.toFixed(1)), wa: P.velU.uWa.value.map((v) => +v.w.toFixed(3)), wh: P.velU.uWh.value.map((v) => +v.w.toFixed(3)), mb: g.renderer.q.photo.mb, wheelN: P.mRec.defines.WHEEL_N };
const list = (o) => { const r = []; o.traverse((m) => { if (m.isMesh) r.push(`${m.name}|${[].concat(m.material).map((x) => x && x.userData && x.userData.role).join('+')}|${m.visible}`); }); return r; };
const W = g.model.wheels[2], H = (g.model.hubs || [])[2];
g.updateCamera = orig; M.dressCar(g.model, g.carOf(id), {});
return { spinInfo, wheel: W && W.name, wheelMeshes: W && list(W), hub: H && H.name, hubMeshes: H && list(H).filter((s) => !s.startsWith('wheel')) };
