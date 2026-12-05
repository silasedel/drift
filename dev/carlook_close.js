// [carlook] audit shots in the garage, run through dev/carlook_shots.mjs with CL_SCRIPT=dev/carlook_close.js and either
//   CL_IDS=ids,comma CL_PREFIX=name CL_VIEWS=rear,wheel,front,paint,side,top,orbit3,orbit9 [CL_PAINT=hex:finish] [CL_LIGHTS=1]
// or CL_JOBS='[{"id":"ae86","views":["front"],"paint":"b5141c:solid","lights":1,"prefix":"x"}, ...]' (one browser session).
// Close-up camera points are in the car's own frame (forward -Z, right +X), turned into garage space through its transform;
// orbitN is the garage's own orbit camera at time N (dev/garage_shots.js at()).
const V = {
  rear: (d) => [[d.w * 0.9, 1.0, d.l * 0.5 + 1.6], [0, 0.65, d.l * 0.5 - 0.2], 30],
  front: (d) => [[-d.w * 0.9, 1.0, -d.l * 0.5 - 1.6], [0, 0.6, -d.l * 0.5 + 0.2], 30],
  wheel: (d) => [[-d.w * 0.5 - 1.3, 0.45, -d.l * 0.32 - 0.4], [-d.w * 0.45, 0.33, -d.l * 0.32], 30],
  side: (d) => [[-d.w * 0.5 - 4.2, 1.1, 0.2], [0, 0.6, 0], 38],
  paint: (d) => [[-d.w * 0.5 - 1.0, 1.05, -0.3], [-d.w * 0.4, 0.75, -d.l * 0.15], 32],
  top: (d) => [[-d.w * 0.6 - 2.0, 2.4, -d.l * 0.25 - 1.5], [0, 0.7, -0.1], 34],
  cabin: (d) => [[-d.w * 0.5 - 0.9, 1.25, -0.2], [0.1, 0.8, -0.3], 40],
};
const jobs = window.CL_JOBS ? JSON.parse(window.CL_JOBS) : (window.CL_IDS || 'veloce').split(',').map((id) => ({ id, views: (window.CL_VIEWS || 'rear,wheel,front').split(','), paint: window.CL_PAINT, lights: !!window.CL_LIGHTS, prefix: window.CL_PREFIX || 'close' }));
const out = [];
for (const j of jobs) {
  try {
    if (j.patch) { const cars = await (await import('/src/drift/carmodel.js')).listCars(); Object.assign(cars.find((c) => c.id === j.id), j.patch); if (g.model && g.model.id === j.id) await g.selectCar(g.carList[0].id === j.id ? g.carList[1].id : g.carList[0].id); }   // manifest fields to try
    if (!g.model || g.model.id !== j.id) { await g.selectCar(j.id); for (let i = 0; i < 20; i++) { g.step(1 / 60); await new Promise((r) => setTimeout(r, 30)); } }
    if (j.paint) { const [hx, fin] = j.paint.split(':'); g.model.setPaint('#' + hx, fin); } else if (g.model.entry.paints) g.model.setPaint(g.model.entry.paints[0]);
    g.model.setLights(j.lights ? { head: true, brake: 1 } : { head: 0, brake: 0 });
    await G.at(3, 'tmp_warm', 320);
    const dims = g.model.dims || g.model.entry.dims || {}; const d = { l: dims.length || 4.4, w: dims.width || 1.8 };
    const M = g.model.root.matrixWorld, T = (p) => { const v = new g.model.root.position.constructor(p[0], p[1], p[2]); v.applyMatrix4(M); return [v.x, v.y, v.z]; };
    for (const vn of j.views) {
      const name = `${j.prefix || 'close'}_${j.id}_${vn}`;
      if (vn.startsWith('orbit')) { out.push(await G.at(+vn.slice(5), name)); continue; }
      const [p, t, fov] = V[vn](d); out.push(await G.look(name, T(p), T(t), fov));
    }
    console.log('[cl] ' + j.id);
  } catch (e) { out.push(j.id + ':ERR ' + e.message); }
}
return out;
