// [cam] hood view stills + the measured eye for a list of cars (dev/cam_rig.mjs --map airfield --js dev/cam_plans/hood.js)
const len = g.level.road.sFinish - g.level.road.sStart, S0 = { sakura: 0.31, city: 0.12, karst: 0.2 }[MAP] ?? 0.12, out = {};
const ids = (TAG.split(':')[1] || 'f1,lc70,p930,markii,amggt3,tesla,gr86,s13,nevera,r18,hoonicorn,c6,ae86,delta,mx5,veloce').split(',');
for (const id of ids) {
  await K.car(id); g.cam.mode = 'hood'; K.launch(len * S0, 120); K.drive(70, 140);
  const H = g.model.userData.hoodCam; out[id] = H ? { p: H.p.toArray().map((x) => +x.toFixed(3)), open: H.open, scuttle: H.scuttle, fov: H.fov, dash: H.dash, top: H.top, pitch: H.pitch && +(H.pitch * 57.3).toFixed(1), glassD: H.glassD, ms: H.ms } : null;
  K.drive(1, 140); await K.snap(`cam_${TAG.split(":")[0]}_hood_${id}`);
  K.log(id, out[id]);
}
g.cam.mode = 'chase';
return out;
