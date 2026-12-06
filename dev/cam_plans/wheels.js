// [cam] rolling wheels at 1/100 s: beside the rear wheel at walking pace, town, highway and track speed (red calipers fitted)
// dev/cam_rig.mjs --map airfield --js dev/cam_plans/wheels.js --tag 'w:s13,c6'   stills: cam_<tag>_wheel_<car>_<kmh>.jpg
const len = g.level.road.sFinish - g.level.road.sStart, out = {}, M = await import('/src/drift/carmods.js');
const ids = (TAG.split(':')[1] || 's13,gr86,c6,r35').split(','), tag = TAG.split(':')[0], orig = g.updateCamera;
for (const id of ids) {
  await K.car(id); M.dressCar(g.model, g.carOf(id), { caliper: '#c41e2a' }); out[id] = {};
  g.updateCamera = function (dt, t) { orig.call(this, dt, t); const v = this.veh, cam = this.camera, sx = Math.cos(v.h), sz = -Math.sin(v.h), bx = -Math.sin(v.h) * 1.3, bz = -Math.cos(v.h) * 1.3;
    cam.position.set(v.x + sx * 2.4 + bx, v.y + 0.45, v.z + sz * 2.4 + bz); cam.lookAt(v.x + bx, v.y + 0.33, v.z + bz); cam.fov = 40; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  for (const kmh of [8, 40, 100, 180]) { K.launch(len * 0.12, kmh); K.drive(40, kmh); out[id][kmh] = Math.round(g.veh.speed * 3.6); await K.snap(`cam_${tag}_wheel_${id}_${kmh}`); }
  g.updateCamera = orig; M.dressCar(g.model, g.carOf(id), {});
  K.log(id, out[id]);
}
return out;
