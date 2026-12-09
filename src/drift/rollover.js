// [offroad] Rollover: the car's body rolling up onto two wheels and over, as a rigid body, and the tumble after it.
// Pure physics (no three.js, no DOM): game.js runs it around Vehicle.step, dev/offroad.mjs drives the same code on
// analytic ground.
//
// On its wheels the planar model carries the car; this adds the one degree of freedom it leaves out: the body rolling about
// the contact line of one side's tires (phi, + = the left side up, pivoting on the right wheels). The moments about that
// line, per unit mass:
//   overturning  A (h cos phi + t/2 sin phi)      A: the sideways load at the contact patches (m/s^2) toward the pivot side
//   restoring    g_n (t/2 cos phi - h sin phi)    g_n: gravity (and the ground's own heave) along the ground's normal
// with h the center of mass height and t the track: the static tip criterion A / g_n > t / 2h (the static stability factor),
// and past atan(t / 2h) the car goes over. The ground rolling under the car (a ridge crossed at an angle, a ditch's edge)
// carries the body with it only while the ground pushes: when it falls away faster than gravity brings the body down, the
// wheels on that side leave it (the body keeps its roll rate), the way the vertical model lifts the whole car off a crest.
//
// A: the tires' sideways force can only overturn the car with what a real tire has on that ground. On tarmac that is ~1 g,
// under any car's static stability factor (1.2-1.7), so a car does not roll over on flat tarmac on its tires alone (real
// cars don't either: untripped rollovers are an SUV's); the game's tarmac grip is scaled up ~2x for steering and that part
// is not allowed to lift the car. On loose ground the tire is already at its own friction (vehicle.js SOFT), and the soil a
// sideways slide digs into (vehicle.js plow) adds a load the friction does not cap: the soil trip, the way most real
// rollovers start. Landing back on four wheels ends the roll (the suspension and tires take the energy).
//
// Over: a rigid box (the car's length and width, 0.12 m to 1.35 m above the ground) with its real mass and inertia, under
// gravity, its eight corners pressed against the ground by a stiff damped contact with sliding friction (0.5). It tumbles,
// slides and comes to rest; then (still for 1 s, or 6 s at most) the game puts the car back on the course (respawn.js).
const G = 9.81, ROOF = 1.35, FLOOR = 0.12, BODY_MU = 0.5;
const SOFT_MU = { dirt: 0.62, grass: 0.5, sand: 0.42, snow: 0.28 }, TARMAC_MU = 1.0;   // a real tire's friction (vehicle.js SOFT; tarmac ~1)

export function makeRoll() { return { phi: 0, w: 0, bg: null, bgd: 0, bgdd: 0, tumble: null, rolled: false, done: false, land: 0 }; }

// before the vehicle step: the ground's roll angle under the wheels (+ = right side higher) and its rate / acceleration
// (low-passed over 30 ms: wheel-height noise must not rattle the body)
export function preStep(R, v, wy, dt) {
  const b = Math.atan(((wy[1] + wy[3]) - (wy[0] + wy[2])) / 2 / v.S.track);
  if (R.bg == null || Math.abs(b - R.bg) > 0.15) {   // [flip2] (was 0.6) a jump in one step is a lookup glitch or a step (trip() handles steps), never a roll rate
   R.bg = b; R.bgd = 0; R.bgdd = 0; return; }
  const d = (b - R.bg) / dt; R.bg = b;
  const k = Math.min(1, dt / 0.03), dF = R.bgd + (d - R.bgd) * k;
  R.bgdd += ((dF - R.bgd) / dt - R.bgdd) * k; R.bgd = dF;
}

// after the vehicle step (or instead of it while tumbling). groundAt(x, z) -> height.
export function postStep(R, v, groundAt, dt, airborne = false) {
  if (R.tumble) { stepTumble(R, v, groundAt, dt); return; }
  const S = v.S, h = S.cgH ?? 0.47, t2 = S.track / 2, m = S.mass;
  const Ip = m * ((S.width * S.width + ROOF * ROOF) / 12 + t2 * t2 + h * h);   // roll inertia about the contact line
  const gn = G * (v.gLoad ?? 1);
  // in the air the body keeps its roll rate; rolled past the tip in the air, the tumble starts where the car is (its height,
  // its sink rate and pitch from game.js's air model), not on the ground under it   [axlefix]
  if (airborne) { R.phi += R.w * dt; if (Math.abs(R.phi) > tipAngle(S)) { const a = typeof airborne === 'object' ? airborne : null; startTumble(R, v, a ? { y: a.y, vy: a.vy, pitch: a.pa, pw: a.pw } : {}); } return; }
  trip(R, v, groundAt, Ip, h);
  // the sideways load toward the right wheels: the tires' part held to a real tire's friction on that ground, plus the soil
  let mu = 0; for (let i = 0; i < 4; i++) mu += SOFT_MU[v.surf[i]] ?? TARMAC_MU; mu /= 4;
  // [fun] a car with its real tire friction (S.tireMu, cars.js rollK) tips on what its tires really carry: the tarmac part of the
  // sideways load scaled back from the game's steering grip to real, and that friction as the cap (a quad's knobblies ~0.85, a
  // truck's ~0.75, a kart's slicks ~1.5). A gripping corner at the limit loads it to tireMu; a slide, past the tires' peak, less.
  if (S.rollK) { let n = 0; for (let i = 0; i < 4; i++) if (!SOFT_MU[v.surf[i]]) n++; mu += n / 4 * (S.tireMu - TARMAC_MU); }
  const ay0 = (v.ayRaw ?? v.ayF ?? 0) - (v.plowAy || 0), ayT = S.rollK ? ay0 * (1 - (1 - S.rollK) * tarmacShare(v)) : ay0;
  const plow = v.plowAy || 0, tire = Math.max(-mu * gn, Math.min(mu * gn, ayT)), AR = -(tire + plow);
  // [fun2] a tall, softly sprung body leans out on its springs before a wheel lifts, carrying its center of mass toward the
  // outside wheels (S.rollShift, m per g of sideways load: an RV's ~0.14): what lets a motorhome roll in a hard turn on flat road
  const sh = S.rollShift ? S.rollShift * Math.min(1.2, Math.abs(AR) / G) : 0;
  const mom = (A, ph) => (A * (h * Math.cos(ph) + t2 * Math.sin(ph)) - gn * ((t2 - sh) * Math.cos(ph) - h * Math.sin(ph))) * m / Ip;   // tipping toward the pivot side
  // [flip3] the ground rolls the body through the tires and springs (a ~2 Hz roll mode), so bumps are
  // and capped; on four wheels only a real ground roll (a ridge or ditch edge crossed, > 0.35 rad/s) can start a wheel lift:
  // tarmac ripples under a car cornering hard lifted a wheel step by step and rolled it over on flat road
  const ground = Math.max(-30, Math.min(30, R.bgdd));   // the ground's roll acceleration: the body, not held by it, keeps its own (+ phi as the right side rises)
  if (R.phi === 0) {
    const gs = Math.abs(R.bgd) > 0.35 ? ground : 0, aR = mom(AR, 0) + gs, aL = -mom(-AR, 0) + gs;
    if (aR > 0) { R.phi = 1e-6; R.w = Math.max(R.w, 0); } else if (aL < 0) { R.phi = -1e-6; R.w = Math.min(R.w, 0); } else { R.w = 0; return; }
  }
  const sg = Math.sign(R.phi), acc = (sg > 0 ? mom(AR, R.phi) : -mom(-AR, -R.phi)) + ground;
  R.w += acc * dt; R.phi += R.w * dt;
  if (R.phi * sg <= 0) { R.land = Math.max(R.land, Math.abs(R.w)); R.phi = 0; R.w = 0; return; }   // back on four wheels
  if (Math.abs(R.phi) > tipAngle(S)) startTumble(R, v);
}
const tarmacShare = (v) => { let n = 0; for (let i = 0; i < 4; i++) if (!SOFT_MU[v.surf[i]]) n++; return n / 4; };
export const tipAngle = (S) => Math.atan((S.track / 2) / (S.cgH ?? 0.47));

// a curb trip: the leading side's wheels, sliding sideways, meet a step in the ground (a curb, a rut's wall, a ditch's far
// edge) higher than a tire can roll up sideways (TRIP_H, ~12 cm: a quarter of the wheel's radius; a slope it climbs). The
// rim stops that side's sideways motion (a share TRIP_K of it; the tire and the soil give a little) in an instant: the
// impulse at the ground slows the car sideways and spins the body about that side's contact line, J h / Ip. The classic
// tripped rollover: past ~15-25 km/h sideways a car goes over (the energy to lift its center of mass over the line).
const TRIP_H = 0.12, TRIP_K = 0.8;
function trip(R, v, groundAt, Ip, h) {
  R.tripT = Math.max(0, (R.tripT || 0) - 1 / 240);
  const vl = v.vlat || 0; if (Math.abs(vl) < 2 || R.tripT > 0) return;
  const side = Math.sign(vl), sh = Math.sin(v.h), ch = Math.cos(v.h), rx = -ch, rz = sh;   // + vl = moving right
  for (const i of side > 0 ? [1, 3] : [0, 2]) {
    const px = v.x + v.wp[i][0] * sh - v.wp[i][1] * ch, pz = v.z + v.wp[i][0] * ch + v.wp[i][1] * sh;
    const y0 = groundAt(px, pz), y1 = groundAt(px + rx * side * 0.15, pz + rz * side * 0.15);
    // [flip2] a real step: the ground stays up past it (0.3 m out) and is level just behind the wheel (0.15 m in). A one-sample
    // spike (a seam, a surface lookup snapping to another strip, a decal's edge) used to trip a smooth slide over
    const y2 = groundAt(px + rx * side * 0.3, pz + rz * side * 0.3), yb = groundAt(px - rx * side * 0.15, pz - rz * side * 0.15);
    if (y1 - y0 > TRIP_H && y1 - y0 < 0.45 && y2 - y0 > TRIP_H && Math.abs(y0 - yb) < 0.05) {   // [axlefix] a curb or a rut, not a wall (a wall is a collider: barriers and faces push, they never trip)
      const dv = TRIP_K * vl;                                     // the sideways speed the rim takes out
      v.vx -= dv * rx; v.vz -= dv * rz;                            // (car frame right = (rx, rz))
      const dw = v.S.mass * dv * h / Ip;                            // about that side's contact line: + phi lifts the left side (tipping right)
      R.w += dw; if (R.phi === 0) R.phi = Math.sign(dw) * 1e-6;
      R.tripT = 0.3; R.tripHit = Math.abs(dv); v.hardHit && v.hardHit(Math.abs(dv));
      return;
    }
  }
}

// ---- the tumble: a rigid box under gravity on the ground
// o (a landing gone wrong, game.js axleAir): { pitch (rad, + nose up), pw (pitch rate), vy (vertical speed), y (the body's base height) }
export function startTumble(R, v, o = {}) {
  const S = v.S, h = S.cgH ?? 0.47, sh = Math.sin(v.h), ch = Math.cos(v.h);
  let f = [sh, 0, ch], up = [0, 1, 0], r = [-ch, 0, sh];
  const pitch = o.pitch ?? Math.atan(v.slopeF || 0); { const c = Math.cos(pitch), s = Math.sin(pitch); const f2 = add(scale(f, c), scale(up, s)); up = add(scale(up, c), scale(f, -s)); f = f2; }
  const roll = -(R.bg || 0) + R.phi; { const c = Math.cos(roll), s = Math.sin(roll); const u2 = add(scale(up, c), scale(r, s)); r = add(scale(r, c), scale(up, -s)); up = u2; }
  // the center of mass: above the pivot line's middle by its arm, or simply h along the body's up from the ground
  const y0 = (v.groundY ?? v.y ?? 0);
  const c = [v.x, (o.y ?? y0) + h * Math.cos(R.phi) + (S.track / 2) * Math.abs(Math.sin(R.phi)), v.z];
  const w = add(add(scale(f, R.w + (-(R.bgd || 0))), [0, v.r || 0, 0]), scale(r, o.pw ?? 0));   // (pitch rate about the right axis: + nose up)
  const m = S.mass, L = S.length || 4.4, W = S.width || 1.8, Hb = ROOF - FLOOR;
  R.tumble = { c, vel: [v.vx, o.vy ?? 0, v.vz], w, M: [f, up, r], m, I: [m * (W * W + Hb * Hb) / 12, v.Iz || m * (L * L + W * W) / 12, m * (L * L + Hb * Hb) / 12],
    ext: [L / 2, -(h - FLOOR), ROOF - h, W / 2], still: 0, t: 0, k: m * G / (4 * 0.025) };
  R.rolled = true;
}
function stepTumble(R, v, groundAt, dt) {
  const T = R.tumble, [f, up, r] = T.M, m = T.m, k = T.k, cD = 2 * 0.7 * Math.sqrt(k * m / 4);
  let F = [0, -m * G, 0], tau = [0, 0, 0];
  const [a, yb, yt, c] = T.ext;
  for (const sa of [-1, 1]) for (const yy of [yb, yt]) for (const sc of [-1, 1]) {
    const b = add(add(scale(f, sa * a), scale(up, yy)), scale(r, sc * c)), p = add(T.c, b), gy = groundAt(p[0], p[2]), pen = gy - p[1];
    if (pen <= 0) continue;
    const vp = add(T.vel, cross(T.w, b));
    const Fn = Math.max(0, k * pen - cD * vp[1]), vt = Math.hypot(vp[0], vp[2]), ft = vt > 1e-4 ? BODY_MU * Fn / Math.max(vt, 0.3) : 0;
    const Fc = [-vp[0] * ft, Fn, -vp[2] * ft];
    F = add(F, Fc); tau = add(tau, cross(b, Fc));
  }
  // linear
  T.vel = add(T.vel, scale(F, dt / m)); T.c = add(T.c, scale(T.vel, dt));
  // angular: world inverse inertia = M diag(1/I) M^T
  const tb = [dot(tau, f) / T.I[0], dot(tau, up) / T.I[1], dot(tau, r) / T.I[2]];
  T.w = add(T.w, scale(add(add(scale(f, tb[0]), scale(up, tb[1])), scale(r, tb[2])), dt));
  T.w = scale(T.w, Math.exp(-0.05 * dt));
  const rot = (x) => add(x, scale(cross(T.w, x), dt));
  let nf = rot(f), nu = rot(up); nf = norm(nf); nu = norm(sub(nu, scale(nf, dot(nu, nf)))); const nr = cross(nf, nu); T.M = [nf, nu, nr];
  T.t += dt;
  if (Math.hypot(...T.vel) < 0.6 && Math.hypot(...T.w) < 0.6) T.still += dt; else T.still = 0;
  if (T.still > 1.0 || T.t > 6) R.done = true;
  // the planar car follows the body (for the camera, the sound, the respawn)
  v.x = T.c[0]; v.z = T.c[2]; v.y = T.c[1] - (v.S.cgH ?? 0.47); v.vx = T.vel[0]; v.vz = T.vel[2]; v.r = T.w[1];
  v.h = Math.atan2(T.M[0][0], T.M[0][2]); v.speed = Math.hypot(v.vx, v.vz); v.throttle = 0; v.brake = 0; v.rpm = v.S.idle;
}
// upside down? (the body's up pointing below the horizon)
export const upsideDown = (R) => !!(R.tumble && R.tumble.M[1][1] < 0);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
