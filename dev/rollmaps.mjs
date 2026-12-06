// [offroad] the drift bot (naive keys, assist 0.65) round real maps with the rollover model alongside (Sim + rollover.js):
// a normal lap must never lift a wheel past a few degrees, trip or roll. Peak roll off the ground, two-wheel events, trips.
//   node dev/rollmaps.mjs run   (MAPS=heights,coast CARS=s13,gt500 to narrow it)
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const D = await import('./driftrig.mjs'); process.argv = _argv;
const { Sim, H } = D; const { DriftBot, NaiveKeys, Device, SKILLS } = await import('./driftbot.js');
const RO = await import('../src/drift/rollover.js');
const maps = (process.env.MAPS || 'heights,coast,sakura,island,city,highland,outback').split(','), cars = (process.env.CARS || 's13,gt500,ioniq5n').split(',');
for (const mp of maps) for (const id of cars) {
  const sim = new Sim(id, mp, { scoring: false, assist: 0.65 }), v = sim.v, road = sim.road, tr = sim.track, R = RO.makeRoll(), Q = {};
  const env = { half: (s) => tr.val('rw', s), curv: (s) => tr.curvature(s), heading: (s) => tr.heading(s), x: (s) => tr.x(s), z: (s) => tr.z(s), sEnd: road.sFinish };
  const bot = new NaiveKeys({ slide: true, react: 0.12, pace: 1.1 });
  let pk = 0, lifts = 0, trips = 0, rolled = 0, t = 0, on = false;
  const gAt = (x, z) => road.surface(x, z, v.hintS, Q).y;
  for (let n = 0; n < 240 * 90; n++) {
    const o = bot.input(v, env, H, (await import('../src/drift/input.js')).keyRamp);
    if (!R.tumble) sim.step({ steer: o.steer, digital: true, throttle: o.throttle, brake: o.brake, handbrake: 0 });
    RO.preStep(R, v, sim.wy, H); const tr0 = R.tripT || 0; RO.postStep(R, v, gAt, H);
    if ((R.tripT || 0) > tr0 + 0.1) trips++;
    const a = Math.abs(R.phi); pk = Math.max(pk, a); if (a > 2 / 57.3 && !on) { lifts++; on = true; } if (a < 0.5 / 57.3) on = false;
    if (R.tumble) { rolled++; break; }
    if (v.hintS > road.sFinish) break;
  }
  console.log(mp.padEnd(9), id.padEnd(8), `peak ${(pk * 57.3).toFixed(1)}deg  two-wheel events ${lifts}  trips ${trips}  ${rolled ? 'ROLLED at s ' + Math.round(v.hintS) : ''}`);
}
