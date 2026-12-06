// [offroad] Off-road physics against real-world numbers, on analytic ground (no map): the real Vehicle stepped the way
// driftrig's Sim steps it (per-wheel height, grip and surface from the ground, the surface normal from the wheel heights,
// groundY for the load), plus the rollover / tumble model (rollover.js) the game runs after each step.
//   coast  : coast-down from 100 km/h, clutch in (no engine braking): deceleration at 100 / 60 / 30 km/h (g) and the
//            distance to 20 km/h, per surface. Real: free rolling on tarmac ~0.015 g + air, on firm gravel ~0.03-0.05 g,
//            grass ~0.08-0.15 g, sand ~0.15-0.3 g (rolling resistance coefficients; accident-reconstruction drag factors)
//   brake  : full brakes from 100 km/h (ABS): distance (m) and mean deceleration (g). Real (vs the same car on tarmac, mu ~1):
//            dry grass mu 0.45-0.55, gravel 0.55-0.7, dirt 0.6-0.7, sand 0.4-0.5, packed snow 0.2-0.35
//   slope  : on a grass / dirt slope of 10..35 deg, facing up, stopped, no pedals: rolls back at ~g (sin - Crr cos)? on the
//            brakes (all four wheels): holds while tan(slope) < mu, slides down past it; climbing from 50 km/h on a closed
//            throttle: deceleration ~ g (sin + Crr cos)
//   bank   : across a side slope at walking pace, the slope raised until the car slides or tips: a car on grass slides down
//            at atan(mu) (~25-30 deg) long before its static tip angle atan(track / 2 cgH) (~50-60 deg) (a real car does too)
//   trip   : sliding sideways at 30-60 km/h onto soft ground with a 20 cm step / a dig-in: the rollover model's response
//   (driving off a ledge is the game's vertical model, game.js airStep, not run here)
//   node dev/offroad.mjs [coast brake slope bank trip] [--cars=s13,gt500,tesla]
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { specOf, H } = await import('./driftrig.mjs'); process.argv = _argv;
const { Vehicle } = await import('../src/drift/vehicle.js');
const { GRIP } = await import('../src/drift/road.js');
const RO = await import('../src/drift/rollover.js').catch(() => null);
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const cars = F('cars', 's13,gt500,tesla').split(','), DEG = Math.PI / 180, G = 9.81;
let tests = ARG.filter((x) => !x.startsWith('--')); if (!tests.length) tests = ['coast', 'brake', 'slope', 'bank', 'trip'];
const IN = (o) => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, digital: false, ...o });
// ground: (x, z) -> { y, kind }. The car drives along +z (heading 0).
const flat = (kind) => () => ({ y: 0, kind });
const slope = (kind, deg) => (x, z) => ({ y: z * Math.tan(deg * DEG), kind });                     // rises along +z
const side = (kind, deg) => (x, z) => ({ y: x * Math.tan(deg * DEG), kind });                      // rises to +x (the car's left)
function car(id, ground, speed = 0, h = 0) {
  const v = new Vehicle(specOf(id)); v.reset(0, 0, h, speed); v.gear = 1; v.groundY = ground(0, 0).y; v.y = v.groundY;
  const W = { v, ground, ro: RO && RO.makeRoll ? RO.makeRoll(v) : null, wy: [0, 0, 0, 0] };
  return W;
}
function step(W, inp, opt = { auto: true, assist: 0 }) {
  const v = W.v, sh = Math.sin(v.h), ch = Math.cos(v.h), wy = W.wy;
  for (let i = 0; i < 4; i++) { const px = v.x + v.wp[i][0] * sh - v.wp[i][1] * ch, pz = v.z + v.wp[i][0] * ch + v.wp[i][1] * sh, g = W.ground(px, pz); wy[i] = g.y; v.wheelGrip[i] = GRIP[g.kind] ?? 1; v.surf[i] = g.kind; }
  const sF = ((wy[0] + wy[1]) - (wy[2] + wy[3])) / 2 / v.S.wheelbase, sR = ((wy[1] + wy[3]) - (wy[0] + wy[2])) / 2 / v.S.track;
  const nx = -(sF * sh + sR * -ch), nz = -(sF * ch + sR * sh), nl = 1 / Math.hypot(nx, 1, nz);
  v.normal = v.normal || [0, 1, 0]; v.normal[0] = nx * nl; v.normal[1] = nl; v.normal[2] = nz * nl; v.slopeF = sF; v.slopeR = sR;
  v.groundY = (wy[0] + wy[1] + wy[2] + wy[3]) / 4;
  if (W.ro) RO.preStep(W.ro, v, wy, H);
  if (!(W.ro && W.ro.tumble)) v.step(H, inp, null, opt);
  if (W.ro) RO.postStep(W.ro, v, (x, z) => W.ground(x, z).y, H);
}
const KINDS = ['road', 'dirt', 'grass', 'sand', 'snow'];
const f2 = (x) => x.toFixed(2), f1 = (x) => x.toFixed(1);
if (tests.includes('coast')) {
  console.log('coast-down from 100 km/h, clutch in: decel at 100 / 60 / 30 km/h (g), m to 20 km/h');
  for (const id of cars) { const row = [id.padEnd(7)];
    for (const k of KINDS) { const W = car(id, flat(k), 100 / 3.6), v = W.v; let d = 0, a = {}, t = 0, prev = v.speed;
      while (v.speed > 20 / 3.6 && t < 60) { step(W, IN({ clutch: true })); t += H; d += v.speed * H; const kmh = v.speed * 3.6, acc = (prev - v.speed) / H / G; prev = v.speed; for (const m of [99, 60, 30]) if (a[m] == null && kmh < m) a[m] = acc; }
      row.push(`${k} ${f2(a[99] ?? 0)}/${f2(a[60] ?? 0)}/${f2(a[30] ?? 0)} ${Math.round(d)}m`); }
    console.log(row.join('  ')); }
}
if (tests.includes('brake')) {
  console.log('full brakes from 100 km/h: distance m (mean g)');
  for (const id of cars) { const row = [id.padEnd(7)];
    for (const k of KINDS) { const W = car(id, flat(k), 100 / 3.6), v = W.v; let d = 0, t = 0; while (v.speed > 0.3 && t < 30) { step(W, IN({ brake: 1 })); t += H; d += v.speed * H; }
      row.push(`${k} ${f1(d)}m (${f2((100 / 3.6) ** 2 / 2 / d / G)})`); }
    console.log(row.join('  ')); }
}
if (tests.includes('slope')) {
  console.log('slopes, facing up: roll-back accel from rest, no pedals (g) | on the brakes: m slid in 3 s | climb from 50 km/h on a closed throttle: decel (g)');
  for (const id of cars) for (const k of ['grass', 'dirt']) { const row = [`${id.padEnd(7)} ${k.padEnd(5)}`];
    for (const deg of [10, 20, 30, 35]) {
      const A = car(id, slope(k, deg)); let t = 0; while (t < 1) { step(A, IN({ clutch: true })); t += H; } const rb = -A.v.u / 1 / G;
      const B = car(id, slope(k, deg)); t = 0; while (t < 3) { step(B, IN({ brake: 1, handbrake: 1 }), { auto: false, assist: 0 }); t += H; } const sl = Math.hypot(B.v.x, B.v.z);
      const C = car(id, slope(k, deg), 50 / 3.6); t = 0; const u0 = C.v.u; while (t < 0.5) { step(C, IN({ clutch: true })); t += H; } const dc = (u0 - C.v.u) / 0.5 / G;
      row.push(`${deg}deg ${f2(rb)}g ${f1(sl)}m ${f2(dc)}g (sin ${f2(Math.sin(deg * DEG))})`); }
    console.log(row.join('  ')); }
}
if (tests.includes('bank')) {
  console.log('side slope raised under a car at walking pace, no pedals: the angle where it slides 0.5 m down / where it tips (roll past 10 deg off the ground)');
  for (const id of cars) for (const k of ['grass', 'dirt', 'road']) {
    let slid = null, tip = null;
    for (let deg = 5; deg <= 70 && (slid == null || tip == null); deg += 1) {
      const W = car(id, side(k, deg)); let t = 0; while (t < 2) { step(W, IN({ brake: 1, handbrake: 1 }), { auto: false, assist: 0 }); t += H; }
      if (slid == null && Math.abs(W.v.x) > 0.5) slid = deg;
      if (tip == null && W.ro && (W.ro.phi > 10 * DEG || W.ro.tumble)) tip = deg;
    }
    const S = specOf(id); console.log(`${id.padEnd(7)} ${k.padEnd(5)} slides at ${slid ?? '>70'} deg (atan mu ~${k === 'road' ? 45 : Math.round(Math.atan({ grass: 0.5, dirt: 0.62 }[k]) / DEG)})  tips at ${tip ?? '>70'} deg (static ${Math.round(Math.atan(S.track / 2 / S.cgH) / DEG)})`);
  }
}
// sliding sideways (to the car's right, -x) at kmh over `kind`, `ground` from the ground maker: peak roll and the outcome
function sideSlide(id, kmh, ground) {
  const W = car(id, ground, 0, 0), v = W.v; v.vx = -kmh / 3.6; v.vz = 0; v.gear = 2;
  let t = 0, pk = 0; while (t < 3 && !(W.ro && W.ro.done)) { step(W, IN({})); t += H; if (W.ro) pk = Math.max(pk, Math.abs(W.ro.phi || 0)); }
  return W.ro ? (W.ro.rolled ? (RO.upsideDown(W.ro) ? 'ROLLED (roof)' : 'ROLLED') : (pk > 1 * DEG ? f1(pk / DEG) + 'deg' : 'flat')) : '-';
}
if (tests.includes('trip')) {
  console.log('tripped: sliding sideways into a 20 cm curb 1.5 m to the side, on tarmac (real: a car trips over at ~15-25 km/h sideways)');
  for (const id of cars) console.log(id.padEnd(7) + [8, 12, 16, 20, 25, 35].map((k) => `${k}: ${sideSlide(id, k, (x) => ({ y: x < -1.5 ? 0.2 : 0, kind: 'road' }))}`).join('  '));
  console.log('soil: sliding sideways on flat ground, no curb (real: on loose soil a car digs in and can go over from ~30-40 km/h sideways)');
  for (const k of ['grass', 'dirt', 'sand', 'road']) for (const id of cars) console.log(`${id.padEnd(7)} ${k.padEnd(5)} ` + [20, 30, 45, 60].map((s) => `${s}: ${sideSlide(id, s, flat(k))}`).join('  '));
  console.log('a 40 cm ridge under the right wheels only, crossed at 30 / 60 / 90 km/h straight ahead (grass): the ground rolls the car');
  for (const id of cars) { const row = [id.padEnd(7)];
    for (const kmh of [30, 60, 90]) { const W = car(id, (x, z) => ({ y: x < -0.4 && z > 10 && z < 12 ? 0.4 * Math.sin((z - 10) / 2 * Math.PI) : 0, kind: 'grass' }), kmh / 3.6), v = W.v; let t = 0, pk = 0;
      while (t < 3 && !(W.ro && W.ro.done)) { step(W, IN({ throttle: 0.2 })); t += H; if (W.ro) pk = Math.max(pk, Math.abs(W.ro.phi || 0)); }
      row.push(`${kmh}: ${W.ro && W.ro.rolled ? 'ROLLED' : f1(pk / DEG) + 'deg off the ground'}`); }
    console.log(row.join('  ')); }
}
