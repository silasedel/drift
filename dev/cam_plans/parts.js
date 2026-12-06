// [cam] the car's own parts at speed (exhaust tips, wing, lip, diffuser, skirts, calipers): does each stay sharp with the body?
// Per car: fresh from the garage, then dressed live with mod parts (as the mod shop does mid-session). For every exhaust tip:
// its screen position, and the motion-blur velocity buffer there (half-exposure px, class: 0 world, 1 car, 2-5 wheel).
// Stills: dev/shots/cam_<tag>_parts_<car>_<fresh|dressed>.jpg (+ the tips' screen boxes in the returned data for crops).
const len = g.level.road.sFinish - g.level.road.sStart, S0 = { sakura: 0.31, city: 0.12, karst: 0.2 }[MAP] ?? 0.12, out = {};
const M = await import('/src/drift/carmods.js');
const ids = (TAG.split(':')[1] || g.cars().map((c) => c.id).join(',')).split(','), tag = TAG.split(':')[0];
// samples on each fitted tip's wall near its outer end (body frame): how many read as world (class 0) and the largest motion
const tipsAt = () => {
  const P = g.model.body || g.model.root, c = g.camera, r = { n: 0, world: 0, maxVel: 0, px: [] };
  for (const e of (g.carOf(g.modelId).exhausts || [])) {
    const dz = e[2] > 0 ? 1 : -1;
    for (const [ox, oy, oz] of [[0, 0.042, 0.05], [0, -0.042, 0.05], [0.042, 0, 0.05], [-0.042, 0, 0.05], [0, 0.042, 0.0], [0, -0.042, 0.0]]) {
      const w = P.localToWorld(new c.position.constructor(e[0] + ox, e[1] + oy, e[2] + dz * oz)), p = w.clone().project(c);
      const u = p.x * 0.5 + 0.5, v = p.y * 0.5 + 0.5; if (p.z > 1 || u < 0.01 || u > 0.99 || v < 0.01 || v > 0.99) continue;
      const s = K.velAt([[u, v]])[0]; r.n++; if (s.vel[3] < 0.5) r.world++; r.maxVel = Math.max(r.maxVel, +Math.hypot(s.vel[0], s.vel[1]).toFixed(1));
    }
    const p = P.localToWorld(new c.position.constructor(e[0], e[1], e[2])).project(c); r.px.push([Math.round((p.x * 0.5 + 0.5) * 1280), Math.round((0.5 - p.y * 0.5) * 720)]);
  }
  return r;
};
for (const id of ids) {
  const o = (out[id] = {}); await K.car(id); g.cam.mode = 'chase';
  // the camera a little lower and closer than the chase view, behind the car: the tips large in frame, the road streaking
  const orig = g.updateCamera;
  g.updateCamera = function (dt, t) { orig.call(this, dt, t); const v = this.veh, cam = this.camera; cam.position.set(v.x - Math.sin(v.h) * 4.2, v.y + 1.0, v.z - Math.cos(v.h) * 4.2); cam.lookAt(v.x, v.y + 0.45, v.z); cam.fov = 50; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  K.launch(len * S0, 140); K.drive(60, 160);
  o.kmh = Math.round(g.veh.speed * 3.6); o.fresh = tipsAt(); await K.snap(`cam_${tag}_parts_${id}_fresh`);
  M.dressCar(g.model, g.carOf(id), { tip: 'big', wing: 'gt', lip: 'lip', diffuser: 'diffuser', skirts: 'skirts', caliper: '#c41e2a' });
  K.drive(30, 160); o.dressed = tipsAt(); await K.snap(`cam_${tag}_parts_${id}_dressed`);
  // beside the rear wheel, level with the hub: spokes should blur by their spin, the red caliper and the body stay sharp
  g.updateCamera = function (dt, t) { orig.call(this, dt, t); const v = this.veh, cam = this.camera, sx = Math.cos(v.h), sz = -Math.sin(v.h), bx = -Math.sin(v.h) * 1.4, bz = -Math.cos(v.h) * 1.4;
    cam.position.set(v.x + sx * 2.6 + bx, v.y + 0.55, v.z + sz * 2.6 + bz); cam.lookAt(v.x + bx * 0.9, v.y + 0.35, v.z + bz * 0.9); cam.fov = 45; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  K.drive(30, 160); await K.snap(`cam_${tag}_parts_${id}_side`);
  M.dressCar(g.model, g.carOf(id), {});
  g.updateCamera = orig;
  K.log(id, o);
}
return out;
