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
// A: the tires' sideways force can only overturn the car with what a real tire has on that ground. [roll] Every car carries
// its real peak tire friction (cars.js S.tireMu: the compound's, ~1.0 for a street radial, 0.85 for a kei truck's LT tires,
// 1.5 for slicks) and the game's steering grip (~1.5x real) is scaled back to it (S.rollK), so a slide (past the tires'
// peak) pushes less than a gripping corner. Downforce loads the tires and holds the body down alike (it acts between the
// wheels), so it raises the cap and the restoring moment together. On loose ground the tire is already at its own
// friction (vehicle.js SOFT), and the soil a sideways slide digs into (vehicle.js plow) adds a load the friction does not
// cap: the soil trip, the way most real rollovers start.
//
// [roll] Before a wheel lifts, the body rolls on its springs: a second degree of freedom, the sprung roll angle (ps, same
// sign as phi) about the roll axis (the roll center hrc = h - e above the ground, e the roll arm), with the suspension's
// roll stiffness and damping and the body's real roll inertia:
//   Is ps'' = e A cos ps + g_n e sin ps - Kphi ps - C ps'          (per unit mass)
// Kphi comes from the car's roll gradient (S.rollGain, rad per m/s^2: ~3.8 deg/g on a sports car, ~7 on a kei truck, ~9 on
// a motorhome) and C from its roll damping ratio (S.rollZeta, 0.5 by default: dampers, bushings and the tires' own damping). The moment the ground must carry across the axles is
// hrc A + Kphi ps + C ps'; the inside wheels lift when it passes the weight's g_n t/2. In a steady turn that is the static
// criterion with the center of mass shifted out by the lean, A / g = (t/2) / (h + e ps / (A / g)); in a step or a
// reversal (a flick, a slide that bites, a fishhook) the springs overshoot and lift the wheels below it: the dynamic
// rollover of tall, softly sprung vehicles. A low, stiff car has a tip threshold far above what any tire can give.
// When the wheels leave the ground the body's roll momentum about the contact line carries into phi.
//
// Over: a rigid box (the car's length and width, from its ground clearance to its roof [roll]) with its real mass and
// inertia, under gravity, its eight corners pressed against the ground by a stiff damped contact with sliding friction
// (0.5). It tumbles, slides and comes to rest; then (still for 1 s, or 6 s at most) the game puts the car back on the
// course (respawn.js).
const G = 9.81, ROOF = 1.35, FLOOR = 0.12, BODY_MU = 0.5;
const SOFT_MU = { dirt: 0.62, grass: 0.5, sand: 0.42, snow: 0.28 }, TARMAC_MU = 1.0;   // a real tire's friction (vehicle.js SOFT; tarmac ~1)

export function makeRoll() { return { phi: 0, w: 0, ps: 0, pw: 0, bg: null, bgd: 0, bgdd: 0, tumble: null, rolled: false, done: false, land: 0 }; }

// [roll] the car's roll geometry and suspension, per unit mass (see the header): h, t2, the box (floor, roof), the roll arm
// e and roll center hrc, the body's roll radius of gyration (rg2), the roll inertia about the contact line (Ip) and the
// roll axis (Is), the roll stiffness Kphi and damping C
export function rollGeo(S) {
  const h = S.cgH ?? 0.47, t2 = S.track / 2, W = S.width || S.track + 0.3;
  const floor = Math.min(0.3, S.clear ?? FLOOR), roof = Math.max(floor + 0.5, Math.min(S.height || ROOF, 0.5 + 2 * h));   // (a wing, a roof rack or a truck's stacks are not body)
  const Hb = roof - floor, rg2 = (W * W + Hb * Hb) / 12, e = Math.min(h - 0.03, S.rollArm ?? 0.8 * h), hrc = h - e;
  const k = Math.max(0.004, (S.rollGain ?? 0.0068) * G);          // roll gradient, rad per g
  const Ks = G * e / k, Kphi = Ks + G * e, Is = rg2 + e * e;      // (Kphi - g e: the net stiffness against the lean, which sets k)
  const C = 2 * (S.rollZeta ?? 0.5) * Math.sqrt(Ks * Is);
  return { h, t2, floor, roof, rg2, e, hrc, k, Kphi, Is, C, Ip: rg2 + t2 * t2 + h * h };
}
// [roll] static stability: SSF = t / 2h, and the steady lateral load (g) at which the inside wheels lift once the body has
// leaned on its springs (the center of mass shifted out by e ps): A (hrc + e / (1 - g e / Kphi)) = g t/2
export function tipG(S) { const P = rollGeo(S); return (P.t2 + (S.riderLean || 0)) / (P.hrc + P.e / (1 - G * P.e / P.Kphi)); }
export const ssf = (S) => S.track / 2 / (S.cgH ?? 0.47);

// before the vehicle step: the ground's roll angle under the wheels (+ = right side higher) and its rate / acceleration
// (low-passed over 30 ms: wheel-height noise must not rattle the body)
// [offroll] what the ground's roll hands the body goes through the springs and tires: 60 % of the ground's roll rate, at most 1.4
// rad/s. The share already in R.w is kept (R.wg), so whatever a ridge gave is taken back as the ground levels out, and it is never
// left behind as spin (a clipped or reset kick was: cars rolled over by themselves on nearly flat grass, and left a bank's edge
// corkscrewing at the GROUND's roll rate, 2.7 rad/s, with no tilt of their own)
const GROUND_K = 0.6, GROUND_MAX = 1.4;
const groundRate = (R) => Math.max(-GROUND_MAX, Math.min(GROUND_MAX, GROUND_K * R.bgd));
function dropGround(R) { if (R.phi !== 0) R.w -= R.wg || 0; R.wg = 0; }
export function preStep(R, v, wy, dt) {
  const b = Math.atan(((wy[1] + wy[3]) - (wy[0] + wy[2])) / 2 / v.S.track);
  if (R.bg == null || Math.abs(b - R.bg) > 0.15) {   // [flip2] (was 0.6) a jump in one step is a lookup glitch or a step (trip() handles steps), never a roll rate
   R.bg = b; R.bgd = 0; R.bgdd = 0; dropGround(R); return; }
  const d = (b - R.bg) / dt; R.bg = b;
  const k = Math.min(1, dt / 0.03), dF = R.bgd + (d - R.bgd) * k;
  R.bgdd += ((dF - R.bgd) / dt - R.bgdd) * k; R.bgd = dF;
}

// after the vehicle step (or instead of it while tumbling). groundAt(x, z) -> height.
export function postStep(R, v, groundAt, dt, airborne = false) {
  if (R.tumble) { stepTumble(R, v, groundAt, dt); return; }
  const S = v.S, P = rollGeo(S), h = P.h, t2 = P.t2, Ip = P.Ip;
  R.ps = R.ps || 0; R.pw = R.pw || 0;
  const gn = G * (v.gLoad ?? 1), speed = v.speed ?? Math.hypot(v.vx, v.vz);
  const gE = gn + 0.6 * (S.clA || 0) * speed * speed / S.mass;   // [roll] gravity plus downforce, per unit mass: what holds the body down (and what the tires can push with)
  // in the air the body keeps its roll rate; rolled past the tip in the air, the tumble starts where the car is (its height,
  // its sink rate and pitch from game.js's air model), not on the ground under it   [axlefix]
  if (airborne) { if (!R.air) { R.air = true; dropGround(R); if (!(R.tripT > 0)) R.w = Math.max(-0.7, Math.min(0.7, R.w)); } R.bg = Math.atan(v.slopeR || 0); R.bgd = R.bgdd = 0;   // [offroll] in the air the body turns at its own rate only, and its tilt is its own, not that of the ground far below (leaving over an edge one wheel after the other turns it at 0.7 rad/s at most: the springs unload as it goes; a curb's trip keeps its own)
    R.phi += R.w * dt; if (Math.abs(R.phi) > tipAngle(S, R)) { const a = typeof airborne === 'object' ? airborne : null; startTumble(R, v, a ? { y: a.y, vy: a.vy, pitch: a.pa, pw: a.pw } : {}); } return; }
  if (R.air) { R.air = false; R.bg = null; }   // (touchdown: the ground's roll is read afresh)
  trip(R, v, groundAt, P);
  // the sideways load toward the right wheels: the tires' part held to a real tire's friction on that ground, plus the soil.
  // [roll] (every car: the tarmac part of the game's steering grip scaled back to the car's real tire, S.rollK, and that
  // friction as the cap; was only the FUN cars, the rest capped at 1 g)
  const tMu = S.tireMu ?? TARMAC_MU, rK = S.rollK ?? 1;
  let mu = 0; for (let i = 0; i < 4; i++) mu += SOFT_MU[v.surf[i]] ?? tMu; mu /= 4;
  const ay0 = (v.ayRaw ?? v.ayF ?? 0) - (v.plowAy || 0), ayT = ay0 * (1 - (1 - rK) * tarmacShare(v));
  const plow = v.plowAy || 0, tire = Math.max(-mu * gE, Math.min(mu * gE, ayT)), AR = -(tire + plow);
  R.AR = AR; R.gE = gE;   // (rigs)
  // tipping toward the pivot side, per unit mass over Ip; sh: the center of mass already shifted toward the pivot by the lean
  const mom = (A, ph, sh) => (A * (h * Math.cos(ph) + t2 * Math.sin(ph)) - gE * ((t2 - sh) * Math.cos(ph) - h * Math.sin(ph))) / Ip;
  // [flip3] the ground rolls the body through the tires and springs (a ~2 Hz roll mode), so bumps are
  // and capped; on four wheels only a real ground roll (a ridge or ditch edge crossed, > 0.35 rad/s) can start a wheel lift:
  // tarmac ripples under a car cornering hard lifted a wheel step by step and rolled it over on flat road
  const wg0 = R.wg || 0, wg1 = wg0 + Math.max(-30 * dt, Math.min(30 * dt, groundRate(R) - wg0)), ground = (wg1 - wg0) / dt; R.wg = wg1;   // the ground's roll acceleration: the body, not held by it, keeps its own (+ phi as the right side rises)
  if (R.phi === 0) {
    // [roll] on four wheels: the body rolls on its springs; the moment across the axles decides whether the inside wheels lift
    const ps = R.ps, acc = (P.e * AR * Math.cos(ps) + gE * P.e * Math.sin(ps) - P.Kphi * ps - P.C * R.pw) / P.Is;
    R.pw += acc * dt; R.ps += R.pw * dt;
    const Mt = P.hrc * AR + P.Kphi * R.ps + P.C * R.pw, Mr = gE * (t2 + lean(S, AR));
    const gs = Math.abs(R.bgd) > 0.35 ? ground : 0, aR = (Mt - Mr) / Ip + gs, aL = (-Mt - Mr) / Ip - gs;
    const sg = aR > 0 ? 1 : aL > 0 ? -1 : 0;
    if (!sg) { R.w = 0; return; }
    // the wheels leave the ground: the body's roll momentum about the contact line (its spin, and its center of mass
    // moving out at e ps') carries on as the roll about that line; the springs stay where they are while it is up
    R.phi = sg * 1e-6; R.w = sg * Math.max(0, sg * R.pw * (P.rg2 + P.e * h) / Ip, sg * R.w); R.pw = 0;
  }
  const sg = Math.sign(R.phi), sh = sg * P.e * Math.sin(R.ps) - lean(S, AR), acc = (sg > 0 ? mom(AR, R.phi, sh) : -mom(-AR, -R.phi, sh)) + ground;
  R.w += acc * dt; R.phi += R.w * dt;
  if (R.phi * sg <= 0) { R.land = Math.max(R.land, Math.abs(R.w)); R.phi = 0; R.w = 0; return; }   // back on four wheels (the tires and springs take the energy)
  if (Math.abs(R.phi) > tipAngle(S, R)) startTumble(R, v);
}
// [roll] a rider who hangs off the inside (the quad's: S.riderLean, m the center of mass moves in at ~0.5 g and up), as a real
// ATV rider is taught to: it widens the base the weight stands on
const lean = (S, AR) => (S.riderLean || 0) * Math.min(1, Math.abs(AR) / (0.5 * G));
const tarmacShare = (v) => { let n = 0; for (let i = 0; i < 4; i++) if (!SOFT_MU[v.surf[i]]) n++; return n / 4; };
// past this roll off the ground the center of mass is over the contact line ([roll] less the lean on the springs)
export const tipAngle = (S, R = null) => { const h = S.cgH ?? 0.47, sh = R && R.phi ? Math.sign(R.phi) * rollGeo(S).e * Math.sin(R.ps || 0) : 0; return Math.atan((S.track / 2 - Math.max(0, sh)) / h); };

// a curb trip: the leading side's wheels, sliding sideways, meet a step in the ground (a curb, a rut's wall, a ditch's far
// edge) higher than a tire can roll up sideways (TRIP_H, ~12 cm: a quarter of the wheel's radius; a slope it climbs). The
// rim stops that side's sideways motion in an instant (the tire's sidewall and the soil give a little: TRIP_K of the
// sliding speed is caught). [roll] The curb pushes on the tire's side, from the ground to the curb's top (its resultant at
// about half the step, yc), so the impulse spins the body about the struck edge with the arm h - yc, not h: angular
// momentum about the edge, m v (h - yc) = I_edge w. A tall car (a kei truck, ~18 km/h sideways) goes over, a sedan at
// ~30-35 km/h, while a car whose center of mass is barely above the curb (a formula car, a prototype) mostly stops or
// skips sideways: the classic tripped rollover (NHTSA's critical sliding velocity, ~15-25 mph for passenger cars).
const TRIP_H = 0.12, TRIP_K = 0.8;
function trip(R, v, groundAt, P) {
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
      const vc = TRIP_K * vl, arm = Math.max(0, P.h - 0.5 * Math.min(y1 - y0, v.S.wheelR || 0.33)), Ie = P.rg2 + P.t2 * P.t2 + arm * arm;
      const dw = vc * arm / Ie, dv = vc - dw * arm;                 // about that side's edge: + phi lifts the left side (tipping right); the center of mass keeps w x arm sideways
      v.vx -= dv * rx; v.vz -= dv * rz;                            // (car frame right = (rx, rz))
      R.w += dw; if (R.phi === 0) { R.phi = Math.sign(dw) * 1e-6; R.pw = 0; }   // (the body's spin, carried on as the roll about the contact line)
      R.tripT = 0.3; R.tripHit = Math.abs(vc); v.hardHit && v.hardHit(Math.abs(dv));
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
  const roll = -(R.bg || 0) + R.phi + (R.ps || 0); {   // ([roll] with the body's lean on its springs)
  const c = Math.cos(roll), s = Math.sin(roll); const u2 = add(scale(up, c), scale(r, s)); r = add(scale(r, c), scale(up, -s)); up = u2; }
  // the center of mass: above the pivot line's middle by its arm, or simply h along the body's up from the ground
  const y0 = (v.groundY ?? v.y ?? 0);
  const c = [v.x, (o.y ?? y0) + h * Math.cos(R.phi) + (S.track / 2) * Math.abs(Math.sin(R.phi)), v.z];
  const w = add(add(scale(f, R.w + (-(R.bgd || 0))), [0, v.r || 0, 0]), scale(r, o.pw ?? 0));   // (pitch rate about the right axis: + nose up)
  const P = rollGeo(S), m = S.mass, L = S.length || 4.4, W = S.width || 1.8, Hb = P.roof - P.floor;   // [roll] the car's own box
  R.tumble = { c, vel: [v.vx, o.vy ?? 0, v.vz], w, M: [f, up, r], m, I: [m * (W * W + Hb * Hb) / 12, v.Iz || m * (L * L + W * W) / 12, m * (L * L + Hb * Hb) / 12],
    ext: [L / 2, -(h - P.floor), P.roof - h, W / 2], still: 0, t: 0, k: m * G / (4 * 0.025) };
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
