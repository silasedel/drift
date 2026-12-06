// [cam] dev: class / mask images beside the rear wheel at 180 km/h (dev/cam_lib.js classImage)
const len = g.level.road.sFinish - g.level.road.sStart, orig = g.updateCamera, id = TAG.split(':')[1] || 's13';
await K.car(id);
g.updateCamera = function (dt, t) { orig.call(this, dt, t); const v = this.veh, cam = this.camera, sx = Math.cos(v.h), sz = -Math.sin(v.h), bx = -Math.sin(v.h) * 1.3, bz = -Math.cos(v.h) * 1.3;
  cam.position.set(v.x + sx * 2.4 + bx, v.y + 0.45, v.z + sz * 2.4 + bz); cam.lookAt(v.x + bx, v.y + 0.33, v.z + bz); cam.fov = 40; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
K.launch(len * 0.12, 180); K.drive(40, 180); await K.snap(`cam_dbg_wheel_${id}`); await K.classImage(`cam_dbg_wheelcls_${id}`);
const W = g.model.wheels.map((w) => ({ name: w.name, kids: w.children.length, mbR: w.userData.mbR, mbX: w.userData.mbX, mbHW: w.userData.mbHW }));
g.updateCamera = orig; return { W, hubs: (g.model.hubs || []).map((h) => h.name), steer: (g.model.steer || []).map((h) => h.name) };
