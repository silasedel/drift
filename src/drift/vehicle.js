// Drift-capable vehicle dynamics. Planar rigid body (x, z, yaw) riding the road surface, with:
//  - per-wheel combined-slip tires (friction ellipse, peak then a gentle fall-off so slides are holdable),
//  - longitudinal + lateral load transfer (per-car suspension lag), load-sensitive grip, per-wheel surface grip and drag,
//  - engine torque curve → gearbox → locked rear differential (optional front drive for AWD), rev limiter, turbo lag,
//    clutch kick, engine braking, auto or manual shifting. No traction control and no stability control: grip and
//    balance come from the tires (cars.js) and the chassis,
//  - ABS (plain brake behavior: the pedal never locks a wheel, and keeps some of the tire for steering),
//  - handbrake that really locks the rear axle (and cuts the clutch while it is pulled), front/rear brake bias,
//  - driver aids that only move the controls a person has: steering that follows the direction of travel (what the
//    self-aligning torque does to a loosely held wheel) and an eased throttle past a slide-angle limit. Nothing adds
//    force or yaw to the body.
//  - impulse collisions against rail segments and round obstacles.
// Frame: heading h, forward f = (sin h, cos h), right = (-cos h, sin h); +yawRate turns LEFT.
// Wheel order: FL, FR, RL, RR.
// Measured with dev/driftrig.mjs (Node) — see that file before changing a number here.
import { CAR_PLAN } from './carplan.js';   // [hitbox] each car's measured plan outline
import { clamp } from '../core/noise.js';

const G = 9.81, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
// [exit] smooth 0..1 ramp (zero slope at both ends): every slide-dependent blend uses it, so nothing in the model changes
// with a corner in it as the slip angle passes a threshold (a drift fades back to grip without a step in yaw or steering)
const ss = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
// rolling drag by surface (fraction of the wheel's load): soft ground is slow
const SURF_DRAG = { road: 0.014, kerb: 0.018, concrete: 0.016, metal: 0.014 };
// [offroad] the loose ground in absolute terms: a road tire's real peak friction there (mu), its rolling resistance (crr, a
// fraction of the wheel's load) and the share that grows with speed (crrV per m/s: the tire pushing through turf and
// throwing gravel and sand). Not a share of the game's tarmac grip, which is scaled up ~2x for steering: as a share, grass
// came out at ~1 g of absolute friction, a car braked on it as on tarmac and held a 35 deg dirt slope on its brakes.
// Real references: peak friction dry grass 0.4-0.55, gravel and dry dirt 0.55-0.7, sand 0.4-0.5, packed snow 0.2-0.35;
// rolling resistance gravel / unpaved 0.02-0.06, turf 0.06-0.10 (long grass ~0.15), loose sand 0.15-0.3, snow 0.03-0.05.
// Coasting at 100 km/h that is ~0.13 g on grass, ~0.08 g on gravel, ~0.28 g in sand (with the air).
// (grass and snow: a sliding tire keeps less of its peak, the turf and snow polish under it; gravel and sand pile up in
// front of it and keep all of it: slide, the share of the peak kept fully sliding, for the tire curve)
// plow: a tire sliding SIDEWAYS over loose ground digs in and pushes a berm of soil in front of it; the soil's resistance
// grows with the square of the sideways speed past ~2 m/s (plow x (v - 2)^2, a share of the wheel's load, up to plowMax): sliding
// sideways at ~40 km/h into sand that is ~1 g on top of the friction, the soil-trip that rolls cars over (rollover.js); in
// turf about half that. Rolling straight it is nothing.
// [offbank] at 80 km/h and 40 deg the old curve (0.012 / 0.008, up to 2x the load) braked a slide at ~1.7 g on turf, harder than tarmac:
// the car stopped as if it had hit something. Skid-test drag on turf and dirt is 0.5-1.0 g all in, so each kind now tops out there.
export const SOFT = { dirt: { mu: 0.62, crr: 0.042, crrV: 0.0006, slide: 0.95, plow: 0.007, plowMax: 0.75 }, grass: { mu: 0.5, crr: 0.062, crrV: 0.0011, slide: 0.8, plow: 0.005, plowMax: 0.6 }, sand: { mu: 0.42, crr: 0.17, crrV: 0.002, slide: 1.0, plow: 0.013, plowMax: 1.4 }, snow: { mu: 0.28, crr: 0.04, crrV: 0.0006, slide: 0.8, plow: 0.004, plowMax: 0.5 } };
const plowOf = (k, vy, Fz) => { const q = SOFT[k], a = Math.abs(vy) - 2; return q && q.plow && a > 0 ? -Math.sign(vy) * Fz * Math.min(q.plowMax, q.plow * a * a) : 0; };
const crrOf = (k, v) => { const q = SOFT[k]; return q ? q.crr + q.crrV * v : SURF_DRAG[k] ?? 0.014; };

// normalized tire curve: rises to 1 at s = 1, then eases down to `slide` for large slip
// [exit] past the peak the fall-off eases in over the first 30% of slip (ss), so the curve has no corner at the peak: a
// tire coming back from sliding to gripping gains its force smoothly (a real tire's curve is round at the top), and
// from 1.3x the peak slip on it is the same exponential as before
function tyreCurve(s, slide, fall) {
  if (s < 1) return Math.sin(s * Math.PI * 0.5);
  return slide + (1 - slide) * Math.exp(-(s - 1) * fall * ss((s - 1) / 0.3));
}

// Steering-assist helper: how hard the car's slide is carrying it toward the edge of the road in the next ~0.6 s
// (0..1) and on which side (+1 = its right). Shared by the game and the rig.
export function edgeRisk(v, road, track, out) {
  const s = v.hintS, i = clamp(Math.round(s / road.ds), 0, road.rw.length - 1), h = track.heading(s);
  const vt = v.vx * -Math.cos(h) + v.vz * Math.sin(h);                     // sideways speed across the road (+ = to its right)
  const tP = (v.t || 0) + vt * 0.6, lim = road.rw[i] - 1.2;
  out.edgeRisk = clamp((Math.abs(tP) - lim) / 1.5, 0, 1);
  // which way that is for the car: its right is (-cos h_car, sin h_car)
  const side = Math.sign(tP) || 1, dot = (-Math.cos(h) * -Math.cos(v.h) + Math.sin(h) * Math.sin(v.h));
  out.edgeSide = side * (Math.sign(dot) || 1);
  return out;
}

export class Vehicle {
  constructor(spec) {
    this.setSpec(spec);
    this.x = 0; this.z = 0; this.y = 0; this.h = 0;
    this.vx = 0; this.vz = 0; this.r = 0;
    this.wRear = 0; this.wFront = [0, 0];
    this.steer = 0; this.rpm = spec.idle; this.gear = 1; this.clutch = 1; this.shiftT = 0; this.limiter = false; this.limT = 0;
    this.throttle = 0; this.brake = 0; this.handbrake = 0;
    this.axF = 0; this.ayF = 0;                 // filtered local accelerations (forward, right)
    this.u = 0; this.vlat = 0; this.speed = 0; this.beta = 0; this.betaDot = 0;
    this.Fz = [0, 0, 0, 0]; this.slip = [0, 0, 0, 0]; this.slipV = [0, 0, 0, 0]; this.spin = [0, 0, 0, 0]; this.surf = ['road', 'road', 'road', 'road'];
    this.wheelGrip = [1, 1, 1, 1];
    this.pitch = 0; this.roll = 0; this.pitchV = 0; this.rollV = 0; this.heave = 0;
    this.boost = 0; this.kick = 0; this.engineFree = spec.idle; this.powerCut = 1; this.revT = 0; this.limHold = 0;
    this.lastImpact = 0; this.events = {};
    // [tap] this physics step's body contacts, read by scoring.js to judge a contact event (WALL TAP / SCRAPE / CRASH):
    // n touches; vn the hardest approach speed of the touching point along the contact normal (m/s); per part (rear /
    // side / front of the outline) the hardest vn; loss = speed the contacts took (m/s); yaw = the yaw-rate change they
    // caused (rad/s, signed); raw = a hit applied without a contact point (a swept push-back, a post). clearContacts() each step;
    // a caller sets cSkip around contacts that are not the body meeting an obstacle (tires on a curb, props).
    this.cl = { n: 0, vn: 0, rear: -1, side: -1, front: -1, loss: 0, yaw: 0, raw: 0 }; this.cSkip = false;
    this.hintS = 0; this.s = 0; this.t = 0;
    this._rk = [[0, 0, 0, 0], [0, 0, 0, 0]];     // rear wheel scratch: vxw, vyw, cap, den
  }

  setSpec(S) {
    this.S = S;
    this.lr = S.frontBias * S.wheelbase; this.lf = S.wheelbase - this.lr;
    this.Iz = S.mass * (S.wheelbase * S.wheelbase * 0.3 + S.track * S.track * 0.12) * (S.yawInertia || 1);
    this.Iw = S.wheelInertia || 1.3; this.Ieng = S.engineInertia || 0.16;
    const hw = S.track / 2;
    this.wp = [[this.lf, -hw], [this.lf, hw], [-this.lr, -hw], [-this.lr, hw]];     // (forward, right)
    // [hitbox] the body's plan outline for every collision: a rounded rectangle measured from the drawn model between 0.1 and
    // 0.85 m above the ground (carplan.js, from dev/hitbox/carplan.js): front and rear extents from the axle midpoint (front and
    // rear overhangs differ by up to 0.4 m), the width, and the plan-view corner radius at each end. Before: a sharp box of
    // the manifest length centred on the axle midpoint and capped at the track + 0.34 m, so a long-tailed car's bumper went
    // 15-20 cm into a wall before it touched, a wide-body car's flanks 10 cm, and the box corner stood 6-15 cm proud of a
    // round bumper corner (it caught posts and wall ends the drawn car clears).
    // [hitbox] bodyExt (game.js dress: career parts): { f, r } metres a front lip / a wing's trailing edge stand past the bumpers
    const X = this.bodyExt || {}, P = CAR_PLAN[S.id], c0 = (this.lf - this.lr) / 2, F = (P ? P.F : S.length / 2) + (X.f || 0), R = (P ? P.R : S.length / 2) + (X.r || 0), W = P ? P.W : S.width;
    const rF = Math.min(P ? P.rF : 0.25, W / 2 - 0.05, F - 0.05), rR = Math.min(P ? P.rR : 0.25, W / 2 - 0.05, R - 0.05);
    this.ol = { c: c0 + (F - R) / 2, hl: (F + R) / 2, hw: W / 2, front: c0 + F, rear: c0 - R, rF, rR, rc: [rF, rF, rR, rR] };   // rc in corners() order: FL, FR, RR, RL
  }

  reset(x, z, h, speed = 0) {
    this.x = x; this.z = z; this.h = h; this.r = 0;
    this.vx = Math.sin(h) * speed; this.vz = Math.cos(h) * speed;
    this.wRear = speed / this.S.wheelR; this.wFront[0] = this.wFront[1] = this.wRear; this._rl = null; this._gE = null;
    this.steer = 0; this.axF = this.ayF = 0; this.pitch = this.roll = this.pitchV = this.rollV = 0;
    this.rpm = this.S.idle; this.clutch = 1; this.limiter = false; this.boost = 0; this.kick = 0; this.shiftT = 0; this.revT = 0; this.limHold = 0;
    this.beta = 0; this.betaDot = 0; this.powerCut = 1; this.tcW = 0; this.tcCut = 1; this.tcOff = 0; this.cSlip = false; this.lastShift = 0; this.holdT = 0; this.holdSg = 0; this.sinceShift = 9; this.u = speed; this.vlat = 0; this.speed = speed;
    this.throttle = 0; this.brake = 0; this.handbrake = 0;
    // pick the gear a driver would be in at this speed
    const S = this.S; this.gear = 1;
    for (let g = 1; g <= S.gears.length; g++) { this.gear = g; if (speed / S.wheelR * S.gears[g - 1] * S.final * 60 / TAU < S.redline * 0.78) break; }
    this.engineFree = Math.max(S.idle, speed / S.wheelR * S.gears[this.gear - 1] * S.final * 60 / TAU);
  }

  torqueAt(rpm) {
    const S = this.S, x = rpm / S.redline;
    // [ev] electric motor: full torque from standstill up to the base speed, then constant power, fading out at the motor's top speed
    if (S.electric) { const w = Math.max(1, rpm) * TAU / 60; return Math.max(0, Math.min(S.torqueNm, (S.powerKW * 1000) / w) * clamp((1.03 - x) / 0.08, 0, 1)); }
    // smooth curve through: idle 0.62·Tmax → peak torque at tq → power peak at pw → redline
    const tq = S.torquePeak, pw = S.powerPeak;
    const Tp = (S.powerKW * 1000) / (pw * S.redline * TAU / 60);       // torque at the power peak
    let T;
    if (x < tq) { const k = clamp((x - 0.12) / (tq - 0.12), 0, 1); T = S.torqueNm * ((S.torqueLow ?? 0.62) + (1 - (S.torqueLow ?? 0.62)) * Math.sin(k * Math.PI * 0.5)); }
    else if (x < pw) { const k = (x - tq) / (pw - tq); T = lerp(S.torqueNm, Tp, k * k * (3 - 2 * k)); }
    else T = Tp * (1 - 0.9 * clamp((x - pw) / (1.06 - pw), 0, 1) ** 2);
    return Math.max(0, T);
  }

  // one physics step. inp: { steer -1..1 (+right), throttle, brake, handbrake 0..1, clutch bool, shiftUp, shiftDown }
  // opt: { auto (gearbox), assist 0..1 (0 = raw wheel, 1 = holds the slide for you), steerRate? }
  step(dt, inp, world, opt) {
    const S = this.S, wR = S.wheelR;
    const sh = Math.sin(this.h), ch = Math.cos(this.h);
    const fx = sh, fz = ch, rx = -ch, rz = sh;
    const u = this.vx * fx + this.vz * fz, vl = this.vx * rx + this.vz * rz;
    const speed = Math.hypot(u, vl);
    this.u = u; this.vlat = vl; this.speed = speed;

    // ---- controls
    const thrIn = clamp(inp.throttle, 0, 1), brkIn = clamp(inp.brake, 0, 1);
    const clutchIn = !!inp.clutch && !S.noClutch;   // [phys] no clutch pedal (automatic, DCT, PDK, paddle sequential, EV): no clutch kick
    let reverse = this.gear === -1;
    if (opt.auto) {
      // reverse only once the car has actually stopped and the brake is still held (never mid-slide, when u passes through zero)
      if (!reverse) { this.revT = brkIn > 0.3 && thrIn < 0.1 && speed < 1.2 && Math.abs(this.r) < 0.6 ? this.revT + dt : 0; if (this.revT > 0.22) { this.gear = -1; reverse = true; this.revT = 0; } }
      else if ((thrIn > 0.15 && brkIn < 0.3) || u > 1.5) { this.gear = 1; reverse = false; }
    }
    const throttle = reverse && opt.auto ? brkIn : thrIn, brake = reverse && opt.auto ? thrIn : brkIn;
    this.throttle += (throttle - this.throttle) * Math.min(1, dt * 22);
    // [hs] the brake comes on over ~0.25 s (a foot squeezing the pedal, not a switch: a tap on the key is a light brake),
    // and lets go at once
    this.brake = brake > this.brake ? Math.min(brake, this.brake + dt / (S.brakeRamp ?? 0.25)) : this.brake + (brake - this.brake) * Math.min(1, dt * 24);
    this.handbrake += (clamp(inp.handbrake, 0, 1) - this.handbrake) * Math.min(1, dt * 30);

    // ---- steering
    // The input sets the road-wheel angle (the rack): full input is the lock that corners the car as hard as the tires
    // allow at this speed (the geometric angle for that radius plus the fronts' peak slip angle; full lock below ~25 km/h),
    // then the grip limiter below holds the fronts at their peak relative to where the axle is really going.
    // Steering assist (opt.assist 0..1, the menu's OFF/LOW/MEDIUM/HIGH) is a DRIFT helper and does nothing while the car
    // grips. Once the car is sideways it reads the input as the angle you want (nothing = hold a ~35 deg drift, into the
    // turn = more angle, opposite lock = less) and blends in the countersteer that holds it; past ~65 deg, or rotating fast
    // toward it, it countersteers hard and trims the throttle so the slide is caught instead of spun; and if the slide is
    // carrying the car wide into the outside edge of the road (opt.edgeRisk, from edgeRisk() below) it asks for more angle,
    // which tightens the line.
    const a = clamp(opt.assist ?? 0, 0, 1);
    const geo = Math.atan(S.wheelbase * S.muF * G * 1.05 / Math.max(speed * speed, 9));
    const lockPk = Math.min(S.steerLock, geo + S.slipPeakA * 1.0 + 0.01);
    // [tc] opposite lock in a slide works from the rack's real angle (rackLock, cars.js); steerLock is the turning lock that gives the
    // car's real turning circle in this model (a little more than the rack's angle: the model scrubs at full lock)
    const lkC = S.rackLock ?? S.steerLock;
    const sAbs = Math.abs(clamp(inp.steer || 0, -1, 1)), sSg = Math.sign(inp.steer || 0);
    // a key settles just past the peak while it stays down; full analog travel a little beyond (straight proportional)
    if (inp.digital) { this.holdT = sAbs > 0.9 && sSg === this.holdSg ? (this.holdT || 0) + dt : sAbs > 0.9 ? 0 : Math.max(0, (this.holdT || 0) - dt * 4); if (sAbs > 0.9) this.holdSg = sSg; }
    const holdK = clamp(this.holdT / (S.keyHoldT ?? 0.3), 0, 1);          // [steer] a key held past full keeps winding on a little more lock
    const lockGeo = inp.digital ? lockPk * lerp(1.0, S.keyOver ?? 1.05, holdK) : lockPk * (S.padOver ?? 1.15);
    const counter = sSg * this.beta > 0.05 ? ss((Math.abs(this.beta) - 0.05) / 0.12) : 0;
    const bR0 = speed > 3 ? Math.atan2(vl + this.r * this.lr, Math.max(Math.abs(u), 3)) : 0, counterR = sSg * bR0 > 0.14 ? ss((Math.abs(bR0) - 0.14) / 0.1) : 0;   // [drift] the extra opposite lock only in a real (rear-axle) slide
    const lockRaw = lerp(Math.min(S.steerLock, lockGeo), lerp(lkC, Math.max(lkC, S.cntLock ?? lkC), counterR), counter);   // [drift] opposite lock reaches cntLock
    const vFrontR = vl - this.r * this.lf;
    const fadeV = u > 0 ? clamp((speed - 3) / 5, 0, 1) : 0;
    const caster = fadeV > 0 ? Math.atan2(vFrontR, Math.abs(u) + 1.5) * fadeV : 0;       // + = front axle sliding right
    const sIn = clamp(inp.steer, -1, 1), sgIn = Math.sign(sIn);
    // [drift] a countersteer key in a slide is not ramped: any press is the full countersteer, shaped below into hold or catch
    // (the progressive key build-up is for turning in; a catch cannot wait 0.35 s)
    // (judged by the REAR axle's slip, signed like beta: a tight low-speed turn has body slip from geometry alone)
    const betaR = speed > 3 ? Math.atan2(vl + this.r * this.lr, Math.max(Math.abs(u), 3)) : 0;
    // [exit] faded in over 6-10 deg of rear slip (was a switch at 8 deg: the wheel angle jumped as a drift ended)
    const cntKeyW = inp.digital && sIn * betaR > 0 && sAbs > 0.03 ? ss((Math.abs(betaR) - 0.1) / 0.07) : 0, cntKey = cntKeyW > 0.5;
    let target = -lerp(sIn, sgIn, cntKeyW) * lockRaw;                                                          // steer right → negative delta (delta + = left)
    if (a > 0) {
      // assisted grip driving (as before): the front wheels trail the direction the front axle is travelling, as a wheel
      // held loosely does, and the input steers RELATIVE to that, up to the fronts' peak; rotation is damped a little.
      // Driving straight with no input it does nothing.
      const aIn = Math.abs(sIn), pkA = S.slipPeakA * 1.3 + 0.025, bigA = Math.max(pkA, Math.min(lockRaw, S.slipPeakA * (S.steerBig ?? 1.5) + 0.03));
      const off = inp.digital ? aIn * lerp(pkA, bigA, clamp((this.holdT - 0.05) / 0.22, 0, 1)) : aIn < 0.6 ? pkA * Math.pow(aIn / 0.6, 1.4) : pkA + (aIn - 0.6) * 2.5 * (bigA - pkA);
      const wA = (inp.digital ? Math.min(1, a * 2.5) : Math.min(1, a * 1.6)) * clamp((speed - 3) / 6, 0, 1) * (u > 0 ? 1 : 0);
      target = -sgIn * lerp(aIn * lockRaw, off, wA) - caster * Math.min(1, a * 1.8) - this.betaDot * (S.assistDamp ?? 0.3) * a * fadeV;
    }
    let cut = 1;
    const sb = Math.sign(this.beta) || 1, ab = Math.abs(this.beta);
    if (a > 0 && u > 0) {
      const aw = Math.min(1, a * (S.assistGain ?? 1.5)), w = aw * (S.assistHoldK ?? 1) * clamp((ab - (S.assistHoldA ?? 0.26)) / (S.assistHoldW ?? 0.2), 0, 1) * clamp((speed - 6) / 4, 0, 1);       // 0 while gripping or barely sliding (MEDIUM and up hold the angle fully)
      if (w > 0) {
        const into = Math.max(0, -sIn * sb), opp = Math.max(0, sIn * sb);               // (a slide to the right is a left-hand drift: "into" = left)
        const edge = opt.edgeRisk && opt.edgeSide === sb ? opt.edgeRisk : 0;            // drifting wide toward the road's edge
        // the angle to hold: about where the car is now (a drift that is going is kept going, not pushed somewhere else),
        // a little more for the key into the turn, less for opposite lock
        const want = clamp(clamp(ab, S.assistHoldFloor ?? 0.45, 0.85) + 0.12 * into - 0.3 * opp + 0.25 * edge, 0.2, 0.95);
        // wheels down the slide, a little inside it so the fronts keep pulling the nose round, corrected on the angle and its rate
        const hold = -caster + sb * S.slipPeakA * (S.assistLead ?? 1.0) - sb * (S.assistKp ?? 3) * (ab - want) - (S.assistKd ?? 0.2) * this.betaDot;
        target = lerp(target, hold, w);
      }
      // spin catch: past ~65 deg, or heading there fast → hard opposite lock and the throttle trimmed
      const bPred = ab + Math.max(0, sb * this.betaDot) * 0.25;
      const spin = clamp((bPred - (S.spinAt ?? 0.75)) / 0.3, 0, 1) * Math.min(1, a * (S.assistGain ?? 1.5)) * clamp((speed - 7) / 5, 0, 1);
      if (spin > 0) { target = lerp(target, -caster - sb * 0.25, spin); cut = 1 - (S.spinCut ?? 0.85) * spin; }
    }
    // [cnt] COUNTERSTEER in a slide (any input device, any assist): the input sets the front wheels relative to the front
    // axle's real path, the way a driver points them down the slide. A light countersteer keeps them a little inside the path
    // by 1.5x the tires' peak slip (the fronts pull the nose round hard: more angle), a full input 0.2x (just inside: the
    // slide straightens); in between it is linear, so more countersteer = less angle, progressively, over the whole travel of
    // the input (cntIn / cntSpan). Exiting is a full countersteer and/or a lift. (Before,
    // the input was a plain wheel angle: on a stick the whole range from "holds" to "snaps straight" sat between 40% and 60%,
    // and a held key was turned into a hold that kept the fronts pulling the nose in, so the countersteer did not countersteer.)
    // A held key builds to cntKeyMax of that range; key or stick at the end of its travel goes to the full catch when the
    // slide is getting away (past cntCatchA of rear slip, or the tail still swinging out fast).
    let cntSet = 0;   // [exit] how much of the countersteer law is in charge (0..1); the grip limiter below gets the rest
    // [swing2] a slide that is ENDING (the car rotating back out of it, faster than ~10 deg/s) is a slide until the rears grip
    // again: the law then reaches down to this car's rear peak slip (cntGateOut / cntFromOut, cars.js) instead of handing the
    // held countersteer to the plain rack mid-slide; a quick change of direction (a slalom, a feint: the car still turning
    // into the old way) keeps the old hand-over
    // (a deliberate flick keeps the old hand-over, so a feint still swings the car: a stick in its last 20%, the catch zone of
    // [cnt2]; on the keys, which are all or nothing, a countersteer key held with the gas lifted, the lift-and-flick)
    // [lift2] on the keys the intent shows over time: a countersteer key that was already down (>= cntKeyHoldT, 0.25 s) when
    // the gas came off is hands holding the wheel steady through the end of the drift, which the caster self-centers down
    // the slide: the exit, as with the gas on. A countersteer press that comes with or after the lift (a fresh press, a
    // re-press, or after a tap of the other key) is the lift-and-flick: the old hand-over, so a feint still swings the car.
    const kSg = inp.digital && sAbs > 0.9 ? sSg : 0;
    if (kSg !== 0 && kSg === this.cKSg) this.cKAge = (this.cKAge || 0) + dt; else { this.cKAge = 0; this.cKSg = kSg; this.cKLift = false; }
    const cOff = this.throttle < 0.1;
    if (cOff && !this.cOff) this.cKLift = kSg !== 0 && this.cKAge >= (S.cntKeyHoldT ?? 0.25);   // the lift: was the key already down?
    else if (!cOff) this.cKLift = false;
    this.cOff = cOff;
    const outK = ss((-this.r * Math.sign(betaR) - 0.08) / 0.17) * (inp.digital ? Math.max(ss((this.throttle - 0.08) / 0.15), this.cKLift ? 1 : 0) : 1 - ss((sAbs - 0.8) / 0.15));
    const cGate = lerp(S.cntGate ?? 0.14, S.cntGateOut ?? S.cntGate ?? 0.14, outK), cFrom = lerp(S.cntFrom ?? 0.26, S.cntFromOut ?? S.cntFrom ?? 0.26, outK), cFromW = lerp(S.cntFromW ?? 0.12, S.cntFromWOut ?? S.cntFromW ?? 0.12, outK);
    const cntOn = (S.cntLaw ?? 1) && sIn * betaR > 0 && sAbs > 0.03 && speed > 4;
    if (!cntOn) this.cntWf = 0;   // (the input left the countersteer: the plain wheel at once, the input itself changed)
    if (cntOn && (Math.abs(betaR) > cGate || (this.cntWf || 0) > 1e-3)) {
      const sb2 = Math.sign(betaR), ab2 = Math.abs(betaR), pkF = S.slipPeakA * (inp.digital ? (S.keyPeak ?? 1.1) : (S.padPeak ?? 1.2));
      const travA = Math.atan2(vl - this.r * this.lf * (this.r * sb2 < 0 ? (S.cntYawOut ?? 1) : 1), Math.max(Math.abs(u), 1));                // + = front axle moving right ([pend] cntYawOut: how much of the yaw's swing of the front axle the wheels follow while the car rotates OUT of the slide; following all of it, the fronts chased the swing and launched the car into the other way)
      const sMax = inp.digital ? (S.cntKeyMax ?? 0.75) : 1;
      // [cnt2] countersteer that fades in: on a stick the first 30% of the travel is as it was, the next 50% spans the steep middle
      // (where the slide turns from growing to straightening) slowly, the last 20% the catch, so the slide answers evenly along the whole travel instead of all of it in the
      // first ~40% (a fixed curve of the stick's position, nothing else)
      const sStick = Math.min(sAbs, 1), sMap = (S.cntFade ?? 1) ? (sStick < 0.3 ? sStick : sStick < 0.8 ? 0.3 + (sStick - 0.3) * 0.24 : 0.42 + (sStick - 0.8) * 2.9) : sStick;
      const sEff = inp.digital ? sMax * Math.min(sAbs, 1) : sMap;
      // the catch (wheels outside the path) only with the steering assist on, as a beginner's safety net: past ~55 deg of rear
      // slip and still growing, or the car rotating into the slide fast. At OFF the input alone decides (no catch at all).
      const growing = sb2 * this.betaDot, catchK = a > 0 ? Math.max(clamp((ab2 - (S.cntCatchA ?? 0.96)) / 0.15, 0, 1) * clamp(growing / 0.3, 0, 1), clamp((growing - (S.cntCatchRate ?? 1.2)) / 0.8, 0, 1)) : 0
      const span = lerp(S.cntSpan ?? 1.3, S.cntSpanAssist ?? 1.3, Math.min(1, a * 1.5)), inside = pkF * lerp((S.cntIn ?? 1.5) - span * sEff, -1, catchK);   // (with the steering assist on, the input reaches a little further toward the catch)                                     // wheels inside (+) / outside (-) the path
      const cntT = -travA + sb2 * inside, slideW0 = ab2 > cGate ? ss((ab2 - cFrom) / cFromW) : 0;   // (only in an established slide: a fishtail of a few degrees gets the plain wheel and the grip limit's catch)
      // [lift2] the hand-over between the two meanings of a held input is not instant: the rack and the hands on it take the
      // steering system's time constant (rackTau, ~0.05 s) to go from one to the other, so the wheel's rate has no step
      const slideW = this.cntWf = slideW0 >= (this.cntWf || 0) || outK < 0.5 ? slideW0 : this.cntWf + (slideW0 - this.cntWf) * Math.min(1, dt / (S.rackTau ?? 0.05));   // (taking over at once, as before; letting go over rackTau, at the end of a slide)
      target = lerp(target, clamp(cntT, -Math.max(lkC, S.cntLock ?? lkC), Math.max(lkC, S.cntLock ?? lkC)), slideW);
      cntSet = slideW;
    }
    if (u < -1) target += Math.atan2(vFrontR, Math.abs(u) + 1.5) * a * 0.9;               // rolling backwards: steer the other way
    this.powerCut += (cut - this.powerCut) * Math.min(1, dt * (cut < this.powerCut ? 30 : 6));
    // grip limiter (every input, every assist level): the road wheels go no further than the angle that puts the front
    // tires just past their peak slip RELATIVE TO WHERE THE FRONT AXLE IS ACTUALLY TRAVELLING, which is the lock a
    // skilled driver holds at the limit. As the car rotates into the corner the axle's path swings in and the lock winds
    // on with it; if the fronts would only scrub, the wheel stops short of that. Opposite lock gets the same rule, which
    // is exactly what catching a slide needs: the wheels pointed down the slide plus the tires' peak, however big the
    // slide (the axle's real path, so a spin can always be caught).
    // Measured (dev/gripturn.mjs): the speed-based lock alone left the fronts at ~2x their peak slip on a held key at
    // 100 km/h: they scrubbed, the drag asked for full throttle and the rears let go. And (dev/swing.mjs) the old rule
    // "opposite lock is never limited" also fired on every quick left-right: the second key read as countersteer and
    // got up to 41 deg at 120 km/h, a yaw kick that swung the tail past the turn (the fishtail in a slalom).
    if (this.dbg) { this.dbg.tgtIn = target; this.dbg.cntSet = cntSet; }   // [dbg]
    if (u > 3 && cntSet < 1) {
      const tFree = target;   // [exit] (was: limiter off past half of the slide blend, a step in the wheel angle at ~18 deg)
      // toward the turn the axle's path is taken from the yaw the tires are actually carrying, |ay|/u: if the car is
      // rotating faster than its grip turns it (a swing, the start of a spin) the extra rotation must not wind on more lock
      const against = target * this.r < 0;
      const rSS = -this.ayF / Math.max(Math.abs(u), 3), rEff = against ? this.r : Math.sign(this.r) * Math.min(Math.abs(this.r), Math.max(0, Math.sign(this.r) * rSS) + (S.capYawSlack ?? 1) / Math.max(Math.abs(u), 3));   // (signed: + ay is to the right, so a left turn's ay is negative)
      const fw = clamp((speed - 2.5) / 3, 0, 1), trav = Math.atan2(vl - rEff * this.lf, Math.abs(u));    // + = front axle moving right
      const pkC = S.slipPeakA * (inp.digital ? lerp(S.keyPeak ?? 1.1, S.keyPeakHeld ?? S.keyPeak ?? 1.1, holdK) : (S.padPeak ?? 1.2));
      // [drift] a held countersteer KEY in a slide holds the slide: the wheels go down the slide to just inside the front
      // axle's path, so the fronts keep pulling the nose round a little (a key can only be all or nothing: at "travel +
      // peak" it was the hardest catch there is, and held through a drift it killed the slide in a moment and swung the car
      // back; let go, the wheels point straight and the car loops). Only when the slide is getting away - past cntCatchA (rear axle),
      // or the tail still swinging out fast - does the key wind on to the full catch.
      const pkCnt = pkC;
      if (target > 0) target = Math.min(target, lerp(S.steerLock, Math.max((target * this.beta < 0 ? pkCnt : pkC) - trav, 0.02), fw));   // (the lerp's first term only matters below walking pace)
      else if (target < 0) target = Math.max(target, -lerp(S.steerLock, Math.max((target * this.beta < 0 ? pkCnt : pkC) + trav, 0.02), fw));
      target = lerp(target, tFree, cntSet);
    }
    // [drift] opposite lock may go further than turning lock (cntLock, a drift car's angle kit): at 60 deg of slide the
    // wheels could not point down the slide at 41 deg, so the fronts still pulled the nose in and a big slide could not
    // be caught however fast the countersteer came
    const cntLkW = Math.max(cntKeyW, !inp.digital && target * betaR < 0 ? ss((sIn * betaR - 0.03) / 0.04) : 0, a > 0 && target * betaR < 0 ? ss((Math.abs(betaR) - 0.1) / 0.07) : 0);   // [exit] faded, was a switch
    const cntLk = lerp(S.steerLock, Math.max(lkC, S.cntLock ?? lkC), cntLkW);
    target = clamp(target, -cntLk, cntLk);
    // [lead] a key winds lock on like hands on a wheel at speed (~0.25 s) instead of snapping it: no yaw overshoot, no twitch;
    // unwinding and opposite lock stay quick
    const keyEase = inp.digital && (S.keyEaseOn ?? 0) && Math.abs(target) > Math.abs(this.steer) && Math.sign(target || 1) === Math.sign(this.steer || target) ? clamp((S.keyEaseV ?? 5) / Math.max(speed, 1), S.keyEaseMin ?? 0.15, 1) : 1;
    const rate = (opt.steerRate || S.steerRate || 5.5) * 1.6 * (1 + a * 0.8) * keyEase;
    this.steer += clamp(target - this.steer, -rate * dt, rate * dt);
    const cd = Math.cos(this.steer), sd = Math.sin(this.steer);
    // [specs] active rear-wheel steer (S.rearSteer, max rad; the Jesko, the SVJ, the GT3 RS): the rears turn against the fronts
    // below ~50 km/h (a tighter turning circle) and with them above ~80 km/h (a calmer, quicker change of direction)
    // [cyb] S.rearSteerFade (the Cybertruck: roster rearSteer { max, fadeKmh }): counter-phase only, full at a crawl, fading
    // linearly to nothing by fadeKmh (its steer-by-wire turns the rears ~10 deg against the fronts in a car park, ~0 on the highway)
    const rsPh = S.rearSteerFade ? -clamp(1 - speed / S.rearSteerFade, 0, 1) : speed < 13.9 ? -clamp((13.9 - speed) / 6, 0, 1) * clamp(1.3 - Math.abs(this.ayF) / G, 0, 1) : clamp((speed - 16.7) / 5.5, 0, 1);   // (counter-phase eased out as the corner loads up: at 1.5 g it would only step the tail out)
    const rsA = S.rearSteer ? S.rearSteer * clamp(this.steer / lkC, -1, 1) * rsPh * (u > 0 ? 1 : 0) : 0;
    const cdR = Math.cos(rsA), sdR = Math.sin(rsA); this.rearSteerA = rsA;

    // [brk] how sideways the car is, from the REAR axle's slip angle (a tight low-speed turn has body slip from geometry alone,
    // the rear axle does not): sideK 0 below ~8 deg, 1 from ~18 deg; rearUse 0 -> 1 as the rears near their peak slip angle.
    const aRear = Math.atan2(Math.abs(vl + this.r * this.lr), Math.max(Math.abs(u), 3)) * clamp((speed - 4) / 4, 0, 1);
    const sideK = ss((aRear - 0.14) / 0.17);
    const rearUse = clamp((aRear / (S.slipPeakA * (S.rearPeakK ?? 0.72)) - (S.diveUse0 ?? 0.6)) / 0.8, 0, 1);   // rears nearing their peak
    // (sideK is also read by the tires' midGrip below)
    // ---- loads
    const m = S.mass, hcg = S.cgH, L = S.wheelbase, W = S.track;
    const down = 0.5 * 1.2 * S.clA * speed * speed;
    // [brk] under braking a little less of the pitch moment reaches the axles (anti-dive geometry), and less again once the
    // rears are near their limit, so a stab of the brake does not suddenly unload the rears: with the 0.25 s pedal ramp this keeps a
    // mid-drift brake an angle trim instead of a snap. Accelerating and lifting are unchanged.
    const longT = m * this.axF * hcg / L * (this.axF < 0 ? 1 - (1 - lerp(S.diveK ?? 1, S.diveSlideK ?? 1, rearUse)) * this.brake : 1);
    const latTot = m * this.ayF * hcg / W;                 // + ay (to the right) loads the LEFT wheels
    // [grav] the ground pushes back with m (g cos(slope) + the ground's own vertical acceleration under the car): on a slope a
    // little less (cos), over a crest less (the road falls away under the car: at v^2/R = g it carries nothing), in a dip more.
    // gLoad = 1 on flat ground. groundY is the height under the car (game.js sets it each step; the node rigs leave it unset).
    const gLoad = this.gLoad = this.groundLoad(dt);
    const Wf = m * G * gLoad * S.frontBias + down * S.aeroBal, Wr = m * G * gLoad * (1 - S.frontBias) + down * (1 - S.aeroBal);
    const Fz = this.Fz;
    // lateral transfer is split by roll stiffness (rollF), but no axle can move more than its own load: once an inside
    // wheel is light the rest of the roll moment goes to the other axle (a car on three wheels), and the total load stays
    // the car's weight. (It used to keep piling onto the outside wheel past zero on the inside: at 1.5 g and up that made
    // load out of nothing, mostly on the front axle, and a held corner swung the tail out.)
    const hF = Math.max(0, (Wf - longT) / 2), hR = Math.max(0, (Wr + longT) / 2);
    let dF = clamp(latTot * S.rollF, -hF, hF); const dR = clamp(latTot - dF, -hR, hR); dF = clamp(latTot - dR, -hF, hF);
    Fz[0] = hF + dF; Fz[1] = hF - dF; Fz[2] = hR + dR; Fz[3] = hR - dR;

    // ---- driveline
    if (this.gear > S.gears.length) this.gear = S.gears.length;     // [ev] a gear past the box (e.g. a test asking a single-speed car for 3rd) is its top gear
    const ratio = this.gear === -1 ? -S.reverse * S.final : this.gear === 0 ? 0 : S.gears[this.gear - 1] * S.final;
    this.shiftT -= dt;
    // the handbrake lever cuts the clutch while it is pulled (a drift car's clutch switch): the engine keeps its revs,
    // the rear axle is free to lock, and letting go dumps the revs back in
    // [ev] S.electric: single-speed motor drive, no clutch (no kick, no launch slip, no free revs), no rev limiter; the
    // handbrake lever cuts the motor torque so the rear axle can lock
    const elec = !!S.electric;
    const kicking = !elec && (!!clutchIn || this.handbrake > 0.45 || this.shiftT > 0 || ratio === 0);
    const wheelRpm = Math.max(0, this.wRear * ratio) * 60 / TAU;     // zero while the wheels turn against the gear (rolling back in first)
    let engRpm, driveT = 0;
    if (elec) { engRpm = Math.abs(this.wRear * ratio) * 60 / TAU; this.clutch = 1; this.kick = 0; this.engineFree = engRpm; }
    else if (kicking) {
      // clutch open: the engine revs freely
      const tgt = S.idle + (S.redline * 1.02 - S.idle) * this.throttle;
      this.engineFree += (tgt - this.engineFree) * Math.min(1, dt * (tgt > this.engineFree ? (S.revUp ?? 7) : 3));
      engRpm = this.engineFree; this.clutch = 0; this.kick = 0; this.cSlip = false;
    } else if (S.clutchSlip && (this.clutch < 1 || this.cSlip)) {
      // [clutch] re-engaging (handbrake let go, a clutch kick, a gear change): the clutch SLIPS until the engine and the
      // gearbox shaft turn together. The engine keeps its own speed (engineFree) and inertia; the plate passes at most its
      // friction torque (clutchCap x the engine's peak, rising with the pedal over ~0.14 s) from the faster side to the
      // slower. A handbrake released with the revs up therefore spins the rears up from the engine's flywheel, the way a
      // clutch dump does, instead of the road having to spin the locked axle (and the whole engine) back up: that braked the
      // car ~8 km/h after every handbrake tap and dropped the revs to ~1300 rpm, out of the power.
      if (this.clutch < 1 && !this.cSlip) {
        this.cSlip = true;
        // an automatic box blips the throttle on a down-shift (rev-matched, no lurch); a manual driver may dump it
        if (opt.auto && this.lastShift < 0 && this.shiftT > -0.05) this.engineFree = Math.max(this.engineFree, wheelRpm);
        // [shift] an up-shift (auto or paddle, clutch key and handbrake not held) goes in clean, the revs matched to the new
        // gear as a driver's lift / an ignition cut does: the free-revving engine (up near the redline during the shift) was
        // dumped through the plate at 1.6x peak torque and broke the rears loose on a 1-2 shift mid-corner (A90, GT3 RS:
        // 3 -> 25-55 deg of rear slip at 35 km/h)
        if (this.lastShift > 0 && this.shiftT > -0.05 && !clutchIn && !(this.handbrake > 0.1)) this.engineFree = Math.min(this.engineFree, Math.max(wheelRpm, S.idle));
      }
      this.clutch = Math.min(1, this.clutch + dt * 7);
      engRpm = Math.max(this.engineFree, S.idle * 0.7);
      this.kick = Math.max(0, this.engineFree - wheelRpm) / S.redline;
    } else {
      if (this.clutch < 1) {
        // re-engaging: dumped revs hit the driveline as a torque kick
        this.clutch = Math.min(1, this.clutch + dt * 7);
        this.kick = Math.max(0, this.engineFree - wheelRpm) / S.redline;
        this.engineFree += (wheelRpm - this.engineFree) * Math.min(1, dt * 9);
      } else { this.kick *= Math.exp(-dt * 8); this.engineFree = Math.max(wheelRpm, S.idle); }
      // pulling away in first (or reverse): the clutch slips at the launch revs until the wheels catch up
      const launch = this.gear === 1 ? S.idle + (S.launchRpm - S.idle) * this.throttle : this.gear === -1 ? S.idle + (Math.min(S.launchRpm, S.redline * 0.45) - S.idle) * this.throttle : S.idle;   // (reverse: kept under its governor, or a held pedal made no torque at all)
      engRpm = Math.max(wheelRpm, launch);
    }
    // rev limiter: power tapers off over the last 2.5% so the engine holds the redline instead of banging on and off
    // (the flag still pulses for the sound and the dash)
    const redl = reverse ? S.redline * 0.6 : S.redline;              // reverse is governed: about 40 km/h
    const limK = clamp((redl * 1.005 - engRpm) / (redl * 0.025), 0, 1);
    if (!elec && engRpm >= S.redline * 0.992 && this.throttle > 0.2) { this.limiter = true; this.limT = 0.05; } else if (this.limiter) { this.limT -= dt; if (this.limT <= 0) this.limiter = false; }
    // turbo boost lags behind throttle and revs
    let boostMul = 1;
    if (S.turbo) {
      const tb = this.throttle * clamp((engRpm / S.redline - (S.boostAt ?? 0.28)) / (S.boostBand ?? 0.3), 0, 1);
      this.boost += (tb - this.boost) * Math.min(1, dt * (tb > this.boost ? S.spool : 6));
      const lo = S.boostLow ?? 0.55; boostMul = lo + (1 - lo) * Math.pow(this.boost, S.boostExp ?? 1);
    } else this.boost = this.throttle;
    // No traction control and no stability control: the engine's torque reaches the rear tires as the right foot asks
    // (only the fixed per-gear engine map, S.gearCap, and the steering-assist drift limiter, which is off at assist 0).
    // What keeps a normal corner a grip corner is the tires and the chassis (see cars.js).
    const tc = 1;
    // [fun] a road-speed governor (S.vGov, m/s: the CT680's 75 mph, the Cybertruck's 130 mph): the fuel / current is cut over the last 1.5 m/s
    const gov = S.vGov ? clamp((S.vGov - u) / 1.5, 0, 1) : 1;
    const engT = gov * this.torqueAt(engRpm) * (S.driveK ?? 1) * (S.gearCap && this.gear >= 1 ? S.gearCap[this.gear - 1] : 1) * this.throttle * boostMul * this.powerCut * limK * tc;
    const engBrake = engRpm > S.idle + 250 ? (0.04 + 0.06 * engRpm / S.redline) * S.torqueNm * (S.engBrakeK ?? 1) * (engRpm > redl * 1.03 ? 1 : 1 - this.throttle) : 0;   // [hill] over-revved by the road (past where wheelspin is held, below) the fuel is cut whatever the pedal: the engine drags
    // [drift] a deliberate clutch kick (the clutch key, not a gear change) dumps harder: kickGain, and kickGripK below
    if (clutchIn) this.userKick = 1; else if (this.clutch >= 1 && this.kick < 0.01) this.userKick = 0;
    const kickK = this.userKick ? (S.kickGain ?? 4) : (S.shiftKickGain ?? 7);
    if (this.cSlip && !kicking) {
      // [clutch] slipping plate (see the driveline above): the torque that would bring engine and shaft together this step,
      // held to the plate's capacity; the engine side keeps the rest of its own torque. A clutch-key kick is a hard dump
      // (kickCapK x the capacity: a drift clutch, sidestepped).
      const wE = this.engineFree * TAU / 60, wS = this.wRear * ratio, Iws = 2 * this.Iw / (ratio * ratio), engNet = engT - engBrake;
      const cap = (S.clutchCap ?? 1.6) * S.torqueNm * (S.driveK ?? 1) * this.clutch * (this.userKick ? (S.kickCapK ?? 1) : 1);
      const Tsync = (wE - wS + engNet * dt / this.Ieng) / (dt * (1 / this.Ieng + 1 / Iws)), Tc = clamp(Tsync, -cap, cap);
      driveT = Tc * ratio * 0.9;
      this.engineFree = Math.max(S.idle * 0.5, this.engineFree + (engNet - Tc) / this.Ieng * dt * 60 / TAU);
      if (this.clutch >= 1 && Math.abs(Tsync) <= cap) { this.cSlip = false; this.engineFree = Math.max(wheelRpm, S.idle); }
    } else if (!kicking) driveT = (engT - engBrake + this.kick * S.torqueNm * kickK * this.clutch) * ratio * 0.9;
    if (elec && (this.handbrake > 0.45 || reverse)) driveT *= this.handbrake > 0.45 ? 0 : 0.25;   // [ev] handbrake cuts the motors; reverse is torque-limited
    if (elec && S.eShift) driveT *= this.eShift(dt, inp, opt, u, reverse);   // [eshift] Hyundai N e-shift / torque kick (only cars with spec.eShift)
    this.rpm += (clamp(engRpm, S.idle * 0.9, S.redline * 1.02) - this.rpm) * Math.min(1, dt * 30);
    // ---- gearbox. Decisions use the shaft speed a real box sees: the faster of the wheels and the road (so wheelspin
    // shifts up instead of sitting on the limiter, and a locked handbrake axle never asks for first at 100 km/h),
    // counted as zero while the car rolls against the gear.
    this.sinceShift = (this.sinceShift ?? 9) + dt;
    // [hill] off the pedals on a descent: gravity along the car's heading pulling harder than the tires roll against it (~3%)
    { const nn = this.normal; const gAl = nn ? G * (nn[0] * fx + nn[2] * fz) * nn[1] : 0;
      this.coastUpT = this.throttle < 0.05 && this.brake < 0.05 && this.handbrake < 0.05 && u > 2 && gAl > 0.3 ? (this.coastUpT || 0) + dt : 0; }
    if (!reverse && this.gear >= 1) {
      const k = S.gears[this.gear - 1] * S.final * 60 / TAU, dirOK = this.gear >= 1 ? 1 : -1;
      const shaft = Math.max(0, this.wRear * dirOK, u / wR * dirOK) * k, x = shaft / S.redline;
      const sliding = Math.abs(this.beta) > 0.2 && speed > 6;
      // top of the gear: the redline under power, much earlier on a light throttle
      const xUp = lerp(0.6, 0.92, clamp((this.throttle - 0.25) / 0.5, 0, 1));
      this.limHold = x > xUp && (this.throttle > 0.1 || x > 0.955) ? this.limHold + dt : Math.max(0, this.limHold - dt * 3);
      // revs the NEXT gear would show at road speed: if the wheels are only up there because they are spinning (a donut,
      // a slow slide), the next gear would bog the moment they hook up, so the box holds the gear on the limiter instead
      const kUp = this.gear < S.gears.length ? S.gears[this.gear] * S.final * 60 / TAU / wR / S.redline : 0;
      const xRoadUp = Math.max(0, u) * kUp;
      // mid-slide the same question is asked of the car's whole speed (the forward part sags with the angle): if the next
      // gear would still be at half revs, take it rather than hang on the limiter. The down-shift rule below uses the same
      // measure, so the two cannot chase each other.
      const xSpeedUp = speed * kUp;
      const up = this.gear < S.gears.length, dn = this.gear > 1;
      const xDn = dn ? x * S.gears[this.gear - 2] / S.gears[this.gear - 1] : 9;             // where the revs would land one gear down
      if (opt.auto) {
        if (this.shiftT <= 0 && !(this.handbrake > 0.45) && !clutchIn) {
          // up at the top of the gear: at once when driving straight, after a moment on the limiter mid-slide (a slide wants the revs)
          if (up && this.limHold > (sliding ? 0.4 : lerp(0.9, 0.04, clamp((this.throttle - 0.3) / 0.5, 0, 1))) && this.sinceShift > 0.3 && (sliding ? xSpeedUp > 0.5 : xRoadUp > 0.33)) { this.shift(1); this.limHold = 0; }
          // [hill] coasting down a descent (the pedals up, the grade pulling the car on), an automatic moves up as soon as the next
          // gear is clear of idle, as a real one does on a closed throttle: held in the low gear, the engine braking pinned a car
          // rolling down a 10% grade at ~25 km/h in first. Never mid-slide, never on the brakes (and on the descent it does not
          // drop back down until the revs are near idle).
          else if (up && this.coastUpT > 0.8 && xRoadUp * S.redline > S.idle * 1.15 && !sliding && this.sinceShift > 1) { this.shift(1); this.coastUpT = 0; }
          // down when the revs have fallen out of the power (sooner with the throttle down), never onto the lower gear's limiter,
          // and not straight after an up-shift unless the car has really slowed
          // (mid-slide the engine has to stay in its power: the box keeps the revs above half)
          // Sideways, the wheels only see the forward part of the car's speed, so the revs sag with the angle: judged by
          // the car's whole speed there, or the box would drop a gear at every big slide and take it back at every exit.
          else if (dn && x < (sliding ? 0.52 : this.coastUpT > 0 ? S.idle * 1.05 / S.redline : lerp(0.34, 0.48, this.throttle)) && xDn < 0.8 && (!sliding || speed / wR * k / S.redline < 0.5) && this.sinceShift > (x < 0.26 ? 0.25 : 0.9)) this.shift(-1);
        } else if (this.handbrake > 0.45 && dn && this.shiftT <= 0 && this.sinceShift > 0.12 && Math.max(0, u) / wR * k / S.redline < 0.46) {
          // handbrake pulled (clutch is cut): take the gear the slide will want, as a driver does with the lever in hand
          this.shift(-1);
        }
      } else {
        if (inp.shiftUp) this.shift(1); if (inp.shiftDown && xDn < 1.02) this.shift(-1);
        // manual, but the box will not let the engine sit on the limiter for long or lug below idle
        if (up && this.limHold > 1.1 && x > 0.955 && xRoadUp > 0.4 && this.shiftT <= 0) { this.shift(1); this.limHold = 0; }
        else if (dn && shaft < S.idle * 1.15 && this.shiftT <= 0 && this.sinceShift > 0.4) this.shift(-1);
      }
    } else if (!opt.auto) { if (inp.shiftUp) this.shift(1); if (inp.shiftDown) this.shift(-1); }
    // [awd] torque split. 'attesa' (Nissan ATTESA E-TS, R32-R34; the R35's is the same idea, quicker): all of it to the rear
    // until the rears spin faster than the car is going, then a hydraulic clutch sends up to awdMaxFront to the fronts within
    // ~0.1 s, which pull the nose straight and take the slide's power away. Otherwise a fixed split (S.rearSplit; the Model S
    // Plaid's front motor). No traction control on any of them.
    let rearSplit = 1;
    // [phys] an EV's front motor turns with the FRONT wheels (S.awdMotors): while the rears spin up in a slide its torque stays
    // at what the road speed gives (the rear motor's falls into its power limit), so the front axle keeps pulling the car
    // straight along the way the front wheels point
    this.frontMotorK = 1;
    if (S.awdMotors && elec && ratio > 0) { const rpmF = Math.max(0, u) / wR * ratio * 60 / TAU, tR = this.torqueAt(Math.max(1, engRpm)); this.frontMotorK = tR > 1 ? clamp(this.torqueAt(Math.max(1, rpmF)) / tR, 0, 3) : 1; }
    if (S.drivetrain === 'AWD') {
      // [phys] 'coupled' (a viscous / DCCD / Haldex centre: the Delta, the STI, the Aventador) is the same idea from a base
      // split (awdBase, the front share with no slip): the faster the rears turn than the fronts, the more goes forward
      if (S.awd === 'attesa' || S.awd === 'coupled') {
        const srR = (this.wRear * wR - u) / Math.max(Math.abs(u), 3), base = S.awdBase ?? 0;
        const want = base + clamp((srR - (S.awdSlip0 ?? 0.04)) / (S.awdSlipK ?? 0.1), 0, 1) * ((S.awdMaxFront ?? 0.5) - base);
        if (this.awdF == null) this.awdF = base;
        this.awdF = (this.awdF || 0) + (want - (this.awdF || 0)) * Math.min(1, dt * (want > (this.awdF || 0) ? (S.awdRate ?? 10) : 3));
        rearSplit = 1 - this.awdF;
      } else rearSplit = S.rearSplit;
    }

    // ---- tires
    // [brk] sideways, a full pedal is a soft 70%: a keyboard brake mid-drift trims the speed and adds a few degrees instead of
    // throwing the weight forward hard enough to spin the car (an analog pedal below the cap is untouched)
    const pedal = Math.min(this.brake, 1 - (1 - (S.brakeSideCap ?? 1)) * sideK);
    const brakeF = pedal * S.brakeForce;                           // total brake force (N) at full pedal
    // [brk2] the pedal's split: the car's bias while gripping; with the rears sliding more of it goes to the rear (slideBrakeRear):
    // dragging the sliding rears and loading the nose is what makes a brake mid-drift add angle
    const biasF = 1 - lerp(1 - S.brakeBias, S.slideBrakeRear ?? (1 - S.brakeBias), sideK);
    let Ff = 0, Fr = 0, tau = 0, rollF = 0, plowR = 0;   // ([offroad] plowR: the soil's sideways push, car frame)
    const slideK = S.tyreSlide, fall = S.tyreFall ?? 0.9, muX = S.muLong ?? 1.08, rk = this._rk;
    // [drift] the rear tires' drive-direction grip (muLongR): the tire grip is scaled up ~1.7x over a real car's for steering,
    // and with the cars on their real (stock) power the engine could no longer spin the rears: no clutch kick, no power-over
    // and on a clutch kick (the flywheel's energy dumped into the axle) the rears let go for a moment (kickGripK)
    const muXR = lerp(S.muLongR ?? muX, S.muLongSlide ?? S.muLongR ?? muX, sideK) * (this.userKick ? 1 - (1 - (S.kickGripK ?? 1)) * clamp(this.kick * 5, 0, 1) : 1);
    // [hs5] the extra bite at speed only once the steering is held on (a key held past ~0.5 s, a stick past ~60% of its travel):
    // a tap or a small input turns as it always did
    const hsHold = inp.digital ? holdK : ss((sAbs - 0.6) / 0.4);
    // front pair, and the rear pair's kinematics
    // [vib] a tire's grip changes over its contact patch as it rolls onto another surface (road edge, kerb, grass), not in one
    // frame: the surface grip the tire works with follows the sampled one over ~0.2 m of travel. (A wheel riding the edge
    // line in a turn flipped 1.0 <-> 0.6 from frame to frame: a buzz in the yaw.)
    const gE = this._gE || (this._gE = this.wheelGrip.slice()), kG = Math.min(1, (speed * dt + 0.002) / (S.patchLen ?? 0.2));
    for (let i = 0; i < 4; i++) { const q = SOFT[this.surf[i]]; gE[i] += ((q ? q.mu / (i < 2 ? S.muF : S.muR) : this.wheelGrip[i]) - gE[i]) * kG; }   // [offroad] loose ground: its own friction
    for (let i = 0; i < 4; i++) {
      const pf = this.wp[i][0], pr = this.wp[i][1], front = i < 2;
      const uw = u + this.r * pr, vw = vl - this.r * pf;           // contact velocity (forward, right) in car frame
      const c = front ? cd : cdR, s = front ? sd : sdR;
      const vxw = uw * c - vw * s, vyw0 = uw * s + vw * c;          // in the wheel's own frame
      // [exit] relaxation length: a tire's sideways deflection (and so its force) builds up over ~relaxLen of rolling, not at
      // once: the slip velocity the tire works from follows the contact patch's with a time constant relaxLen / speed (0.15 m: at
      // 0.35 the extra lag let a keyboard exit overshoot ~2 deg more the other way)
      const rl = this._rl || (this._rl = [0, 0, 0, 0]), kR = Math.min(1, dt * Math.max(Math.abs(vxw), 4) / (S.relaxLen ?? 0.15));
      const vyw = rl[i] += (vyw0 - rl[i]) * kR;
      // [lead] grip rises a little with speed (≈ downforce on a performance car): +12% from 60 to 150 km/h, so fast corners are not a hard wall
      const mu = (front ? S.muF : S.muR) * gE[i] * (this.wetGrip ? this.wetGrip[i] : 1) * (1 - S.loadSens * (Fz[i] / (S.fz0 || m * G * 0.25) - 1)) * (1 + (front ? (S.frontAero ?? 0.28) : (S.rearAero ?? 0.34)) * clamp((speed - 11) / 25, 0, 1) * clamp(1 - (S.clA || 0), 0, 1)) * (front ? 1 + (S.lowFront ?? 0) * clamp((22 - speed) / 14, 0, 1) : 1) * (1 + (front ? (S.midGrip ?? 0) : (S.midGripR ?? S.midGrip ?? 0)) * lerp(S.midGripHi ?? 0, 1, clamp(((S.midGripTo ?? 28) - speed) / 10, 0, 1)) * (1 - (front ? (S.midGripSlide ?? 0) : (S.midGripSlideR ?? S.midGripSlide ?? 0)) * sideK));   // [tt] midGrip / midGripR: more grip up to ~65 km/h, fading out by 100 and as the rears slide (midGripSlide x sideK): tighter low-medium speed grip turns, drift balance unchanged   // [lead] lowFront: extra front bite at city speed only (a tail-heavy car that would otherwise plow), gone by ~80 km/h   /* cars with real downforce (clA) already have it */   // [lead] the fronts gain more than the rears at speed: the nose follows the turn
      // [hs4] above ~80 km/h the tires bite harder (as the user asked: sharp turns at speed), the fronts +50% and the rears +40%
      // by ~125 km/h: the held-key radius at 120-160 km/h comes in ~33% for most cars; a light car on narrow or period tires
      // (S13, AE86) runs out of rear first and slides out on a hard high-speed turn-in, grippier cars carve. 0 below 80 km/h:
      // drift speeds and the drift builds' feel are untouched.
      const hsF = 1 + (front ? (S.hsFront ?? 0.5) : (S.hsRear ?? 0.4)) * ss((speed - 22.2) / (S.hsRamp ?? 12)) * hsHold;
      const qS = SOFT[this.surf[i]], cap = Math.max(0, (qS ? (front ? S.muF : S.muR) * gE[i] * (1 - S.loadSens * (Fz[i] / (S.fz0 || m * G * 0.25) - 1)) : mu * hsF) * Fz[i]);   // [offroad] loose ground: its own friction and the load sensitivity, none of the tarmac steering boosts (midGrip, the high-speed bite, lowFront)
      const den = Math.max(Math.abs(vxw), 2.2);
      rollF += crrOf(this.surf[i], speed) * Fz[i];
      if (!front) { const k = rk[i - 2]; k[0] = vxw; k[1] = vyw; k[2] = cap * (1 - (1 - (S.hbGripK ?? 1)) * clamp(this.handbrake, 0, 1)) * (1 - (1 - (S.lockMu ?? 1)) * clamp(1 - Math.abs(this.wRear * wR) / Math.max(Math.abs(vxw) * 0.3, 0.5), 0, 1)); k[3] = den; continue; }   // [hb] a locked rear slides on less (hbGripK): a tap starts the slide without bleeding the speed away
      const syn = (vyw / den) / S.slipPeakA;
      // non-driven (or part-driven) front: longitudinal force is commanded, lateral takes what is left of the ellipse
      let cmd = -Math.sign(vxw) * brakeF * biasF * 0.5 * (Math.abs(vxw) < 0.4 ? Math.abs(vxw) / 0.4 : 1);
      if (rearSplit < 1) cmd += driveT * (1 - rearSplit) * 0.5 / wR * (S.awdMotors && driveT > 0 ? this.frontMotorK : 1);
      // ABS: braking while the tire is also cornering keeps a share of the circle for the turn (slip held near its peak
      // instead of locking), so a keyboard brake mid-corner still steers
      const capX = cap * muX, absK = cmd * vxw < 0 ? 1 - (S.absLat ?? 0.4) * Math.min(1, Math.abs(syn)) : 1;
      let Fxw = clamp(cmd, -capX * absK, capX * absK);
      const al = Math.abs(syn);
      let lat = cap * Math.sqrt(Math.max(0, 1 - (Fxw / (capX || 1)) ** 2)), Fyw = -Math.sign(syn) * lat * tyreCurve(al, SOFT[this.surf[i]]?.slide ?? S.slideF ?? slideK, fall);
      // [abs] no ABS (S.noAbs, the F40): nothing keeps a share of the tire for the turn. Braking asks the tire for what its
      // cornering leaves (at the cornering peak half of its straight-line grip: the slip ratio rises before the wheel stops); ask more and the wheel LOCKS: it skids along its own path on lockMu of the
      // sliding grip, with no steering, until the pedal comes back under ~80% of that.
      if (S.noAbs) {
        const fl = this.fLock || (this.fLock = [0, 0]), room = capX * Math.sqrt(Math.max(0, 1 - 0.75 * Math.min(1, al) ** 2)), dem = cmd * vxw < 0 ? Math.abs(cmd) : 0;
        fl[i] = dem > room * (fl[i] ? 0.8 : 1) && Math.abs(vxw) > 1 ? 1 : 0;
        if (fl[i]) { const vs = Math.hypot(vxw, vyw) || 1, Fk = cap * (S.slideF ?? slideK) * (S.lockMu ?? 1); Fxw = -Fk * vxw / vs; Fyw = -Fk * vyw / vs; }
        else Fxw = clamp(cmd, -Math.max(room, cmd * vxw < 0 ? 0 : capX), Math.max(room, cmd * vxw < 0 ? 0 : capX));
      }
      const lk = S.noAbs && this.fLock && this.fLock[i]; this.spin[i] = lk ? 0 : vxw / wR; this.wFront[i] = this.spin[i];
      this.slipV[i] = lk ? Math.hypot(vxw, vyw) : Math.abs(vyw) * (al > 0.9 ? 1 : al) + (Math.abs(Fxw) >= capX * 0.98 ? Math.abs(vxw) * 0.5 : 0);
      this.slip[i] = al;
      { const pl = plowOf(this.surf[i], vyw0, Fz[i]); if (pl) { Fyw += pl; plowR += pl * c; } }   // [offroad] the soil a sideways slide digs into
      const fF = Fxw * c + Fyw * s, fR = -Fxw * s + Fyw * c;
      Ff += fF; Fr += fR; tau += pr * fF - pf * fR;
    }
    const tauF0 = tau, FrF0 = Fr;   // [dbg]
    // rear axle (locked diff: one shaft). The wheel speed is integrated in sub-steps against the tire force it produces,
    // with the force's own stiffness in the denominator, so it stays stable at walking pace with the clutch open.
    {
      const I = 2 * this.Iw + (kicking || this.cSlip ? 0 : this.Ieng * ratio * ratio);   // ([clutch] a slipping plate decouples the engine's inertia)
      // ABS / brake distribution on the rear axle: the pedal's rear share is held to what the rear tires can take after
      // cornering (and after the load the braking moved forward), so a stamp on the brake mid-corner never locks the
      // rears and swaps the car's ends. The handbrake is not limited: locking the rears is what it is for.
      let TbS = brakeF * (1 - biasF) * wR;
      // [brk] and once the rears are really sliding (past their peak slip angle) their brake fades to ~10% off the gas: a sideways
      // tire has no grip to spare for braking, and dragging it only lets the tail go further. With the gas down most of it stays
      // (rearSlideThr): there it only trims the wheelspin (without it, sturm's angle grew 18 deg on a held brake)
      if (TbS > 0) { let capT = 0; const rs = lerp(S.rearSlideBrake ?? 1, 1, this.throttle * (S.rearSlideThr ?? 0)); for (let j = 0; j < 2; j++) { const q = rk[j], sy = Math.abs(q[1] / q[3]) / (S.slipPeakA * (S.rearPeakK ?? 0.72)); capT += q[2] * muX * wR * Math.max(0.15 * rs, (1 - (S.noAbs ? 0 : (S.absLatR ?? 0.6)) * Math.min(1, sy)) * (1 - (1 - rs) * clamp(sy - 1, 0, 1))); } TbS = Math.min(TbS, capT * 0.9); }
      const Tb = TbS + this.handbrake * S.handbrakeT;
      let Tdrive = driveT * rearSplit; const slR = S.slideR ?? slideK, fallR = S.tyreFallR ?? fall;   // [lead] rear tires are stiffer than the fronts (rearPeakK): they peak at a smaller slip angle, so turn-in does not swing the tail out and steal the turn
      // limited-slip differential (S.diffTBR = torque bias ratio; none = locked): the axle can only take as much drive as
      // the lighter-loaded wheel can react, times the bias ratio. Hard cornering unloads the inside rear, so floored power
      // spins it up instead of overpowering the loaded outside tire. A mechanical part, not an aid.
      const TBR = S.diffTBR;   // [tt] diffMinShare: a floor on the light wheel's share (clutch-type preload), see cars.js
      // [phys] one motor per wheel (S.diffMotors, no differential): each wheel gets half the axle's torque; the light wheel
      // can react only its own grip, the rest of its half spins it up and is lost, the loaded wheel still gets its half
      if (S.diffMotors && Tdrive > 0) Tdrive = Math.min(Tdrive, Tdrive * 0.5 + Math.min(rk[0][2], rk[1][2]) * muX * wR);
      if (TBR && Tdrive > 0) { const cMin = Math.max(Math.min(rk[0][2], rk[1][2]), (S.diffMinShare ?? 0) * (rk[0][2] + rk[1][2]) * 0.5) * muX * wR; Tdrive = Math.min(Tdrive, cMin * (1 + TBR) + (S.diffPreload ?? 150)); }
      let w = this.wRear;
      const N = 3, hdt = dt / N;
      for (let k = 0; k < N; k++) {
        let Fx = 0, stiff = 0;
        for (let j = 0; j < 2; j++) {
          const q = rk[j], sxn = ((w * wR - q[0]) / q[3]) / S.slipPeakK, syn = (q[1] / q[3]) / (S.slipPeakA * (S.rearPeakK ?? 0.72)), sl = Math.hypot(sxn, syn);
          if (sl > 1e-6) Fx += q[2] * muXR * tyreCurve(sl, SOFT[this.surf[j + 2]]?.slide ?? slR, fallR) * sxn / sl;
          stiff += q[2] * muXR * 1.6 * wR / (q[3] * S.slipPeakK) / Math.max(1, sl);
        }
        let wn = w + (Tdrive - Fx * wR) * hdt / (I + stiff * wR * hdt);
        const db = Tb / I * hdt;                                    // brakes can stop the shaft but never reverse it
        if (Math.abs(wn) <= db) wn = 0; else wn -= Math.sign(wn) * db;
        w = wn;
      }
      // [hill] the engine holds the wheels to its redline only when it drives them there (wheelspin on the limiter). When the
      // road drives the wheels past it (down a hill, at the limiter in top gear) the engine is over-revved against its
      // fuel-cut drag (engBrake), up to 1.25x the redline: it was held at 1.03x, a brake that skidded the driven tires and
      // capped every car's speed down any grade at its redline in top gear (the golf cart at its motor's top speed).
      const wMax = S.redline * 1.03 * TAU / 60 / Math.max(Math.abs(ratio), 0.01), wRoad = Math.max(Math.abs(rk[0][0]), Math.abs(rk[1][0])) / wR;
      const wCap = Math.min(Math.max(wMax, wRoad), wMax * 1.25 / 1.03);
      this.wRear = ratio !== 0 && !kicking ? clamp(w, -wCap, wCap) : w;
      for (let j = 0; j < 2; j++) {
        const i = j + 2, q = rk[j], pf = this.wp[i][0], pr = this.wp[i][1];
        const sxn = ((this.wRear * wR - q[0]) / q[3]) / S.slipPeakK, syn = (q[1] / q[3]) / (S.slipPeakA * (S.rearPeakK ?? 0.72)), sl = Math.hypot(sxn, syn);
        const F = q[2] * tyreCurve(sl, SOFT[this.surf[i]]?.slide ?? slR, fallR);
        let Fxw = 0, Fyw = 0;
        if (sl > 1e-6) { Fxw = F * muXR * sxn / sl; Fyw = -F * syn / sl; }
        this.spin[i] = this.wRear; this.slip[i] = sl;
        this.slipV[i] = Math.hypot(this.wRear * wR - q[0], q[1]);
        { const pl = plowOf(this.surf[i], q[1], Fz[i]); if (pl) { Fyw += pl; plowR += pl * cdR; } }   // [offroad]
        const fF = Fxw * cdR + Fyw * sdR, fR = -Fxw * sdR + Fyw * cdR;   // (rear steer: wheel frame -> car frame, as the fronts)
        Ff += fF; Fr += fR; tau += pr * fF - pf * fR;
      }
    }

    // ---- body
    const drag = 0.5 * 1.2 * S.cdA * speed;
    const roll = rollF * (speed > 0.3 ? 1 : speed / 0.3);
    const dirU = speed > 0.01 ? u / speed : 0, dirV = speed > 0.01 ? vl / speed : 0;
    if (this.dbg) { const D = this.dbg; D.tauF = tauF0; D.tauR = tau - tauF0; D.FyF = FrF0; D.FyR = Fr - FrF0; D.Iz = this.Iz; }   // [dbg]
    this.plowAy = plowR / m;   // [offroad] (rollover.js: the soil-trip's share of the sideways load)
    const aF = (Ff - (drag * speed + roll) * dirU) / m, aR = (Fr - (drag * speed + roll) * dirV) / m;
    this.ayRaw = aR;   // [offroad] this step's sideways acceleration from the ground (rollover.js)
    // slope: gravity along the surface. [grav] g minus its part into the ground, (0,-g,0) - ((0,-g,0).n) n, whose horizontal part
    // is +g n_y (n_x, n_z): downhill (the normal leaning the way the road falls) speeds the car up, uphill slows it, a banked or
    // cambered surface pulls toward its low side. (It was -g (n_x, n_z): the wrong way round, so a climb pushed the car on, a
    // descent held it back, and a wheel riding up a bank or kerb pushed the car further up it and off the side of the road.)
    const n = this.normal || (this.normal = [0, 1, 0]);
    const gx = G * n[0] * n[1], gz = G * n[2] * n[1];
    let ax = aF * fx + aR * rx + gx, az = aF * fz + aR * rz + gz;
    // [hlpolish] off the tarmac on a slope steeper than the ground can hold a car (tan(slope) past ~0.95x the surface grip:
    // ~23 deg on grass), it slides down. At a crawl the tyre model's low-speed slip (normalised by >= 2.2 m/s) held such a car
    // in a slow creep (the user: "slowly rolls downhill"); the part of gravity the ground cannot hold is applied here, fading
    // out by 6 m/s where the tyres' own sliding forces take over. Only with all four wheels off the paved surfaces.
    {
      const sr = this.surf, soft = (k) => k !== 'road' && k !== 'kerb' && k !== 'concrete' && k !== 'metal';
      const sl = Math.hypot(n[0], n[2]);
      if (sl > 0.2 && speed < 6 && soft(sr[0]) && soft(sr[1]) && soft(sr[2]) && soft(sr[3])) {
        const tanT = sl / Math.max(n[1], 0.2), muS = 0.95 * ((SOFT[sr[0]]?.mu ?? 1) + (SOFT[sr[1]]?.mu ?? 1) + (SOFT[sr[2]]?.mu ?? 1) + (SOFT[sr[3]]?.mu ?? 1)) / 4, ex = G * n[1] * sl * clamp(1 - muS / tanT, 0, 1) * clamp(1 - speed / 6, 0, 1);
        if (ex > 0) { ax += ex * n[0] / sl; az += ex * n[2] / sl; }
      }
    }
    this.vx += ax * dt; this.vz += az * dt;
    this.r += tau / this.Iz * dt;
    this.r *= 1 - Math.min(0.5, dt * 0.25);                          // a little aerodynamic/scrub yaw damping
    // [hold] in a slide, the angle's rate of change is damped (slideDamp): tire relaxation and the fronts' aligning torque
    // that a planar model leaves out. A drift's angle then answers the throttle and the wheel progressively instead of
    // snapping straight or swinging round the moment the inputs change.
    // [lock] the damper no longer holds the angle by itself ("drift lock": the turn-in held kept a drift going forever). It
    // damps the angle's rate toward a rate the INPUT asks for: a light countersteer (~10-20% of the input, cars.js [lock]) holds the
    // angle, less (none, or the turn-in held) lets it keep rotating, progressively (slideTurn rad/s per unit of input short
    // of the balance, ~3 deg/s with the wheel straight, ~15 deg/s with the turn-in held: a spin in 2-3 s), and more
    // countersteer straightens it on top of what the front tires do. Off the gas the into-rotation is mostly gone.
    // [exit2] on the way OUT of a slide (the angle falling faster than the input asks) the damper lets go as the rears come
    // back toward their grip peak: it fades over ~10-20 deg of rear slip (slideDampOutA) instead of ~8-18 deg. It stands for
    // the SLIDING tires' relaxation and aligning moment; once the rears grip again their own cornering stiffness (the tire
    // model) damps the yaw, and the extra damper only held the nose in the corner for the last few degrees of every exit
    // (the user: "keeps going in ... you have to countersteer too much at the end"). Growing slides (entries, swings,
    // catches) and an established drift (past ~20 deg) are damped exactly as before.
    if (S.slideDamp) {
      const dw = ss((aRear - (S.slideDampA ?? 0.14)) / (S.slideDampW ?? 0.17));
      const dwOut = ss((aRear - (S.slideDampOutA ?? 0.18)) / (S.slideDampW ?? 0.17));   // [exit2] the falling side's fade
      let bdW = 0, growK = S.slideDampGrow ?? 1;
      if (dw > 0 && u > 0) {
        const sbD = Math.sign(this.beta) || 1, cIn = clamp(inp.steer || 0, -1, 1) * sbD, bal = S.slideBal ?? 0.3;   // cIn + = countersteer
        const est = ss((aRear - (S.slideTurnA ?? 0.3)) / 0.15);   // an established slide, past ~17 deg (a grip corner's few degrees of rear slip are damped as before)
        bdW = sbD * (S.slideTurn ?? 0.2) * (bal - cIn) * (cIn < bal ? lerp(S.slideTurnLift ?? 0.25, 1, clamp(this.throttle / 0.5, 0, 1)) * est : 1);
        // [swing] the tail swinging out faster than asked is only damped when the driver countersteers: with the wheel
        // straight or into the turn the entry's own yaw carries on (a harder entry swings further) until it is caught
        growK = lerp(growK, lerp(S.slideGrowFree ?? 1, growK, clamp((cIn - bal) / 0.15, 0, 1)), est);
      }
      const bdE = this.betaDot - bdW;
      this.r -= bdE * S.slideDamp * (this.beta * bdE > 0 ? dw * growK : dwOut) * dt;
      if (this.dbg) this.dbg.damp = -bdE * S.slideDamp * (this.beta * bdE > 0 ? dw * growK : dwOut);   // [dbg] rad/s^2   // (growK: how much of it acts while the angle grows faster than asked)
    }
    this.x += this.vx * dt; this.z += this.vz * dt; this.h += this.r * dt;
    // creep to a halt ([slope] not where the ground's slope pulls harder than the wheels roll against it, unless braked: a car
    // left on a steep bank rolls / slides down instead of being held there)
    if (speed < 0.35 && this.throttle < 0.05 && Math.abs(driveT) < 30 && G * Math.hypot(n[0], n[2]) * n[1] < (SOFT[this.surf[0]] ? (crrOf(this.surf[0], 0) + (this.brake + this.handbrake > 0.2 ? SOFT[this.surf[0]].mu : 0)) * G * n[1] * n[1] : 2.5 * crrOf(this.surf[0], 0) * G + (this.brake + this.handbrake > 0.2 ? 9 : 0))) { const f = 1 - Math.min(1, dt * 6); this.vx *= f; this.vz *= f; this.r *= f; }
    const k = Math.min(1, dt * (S.loadRate ?? 14));
    this.axF += (aF - this.axF) * k; this.ayF += (aR - this.ayF) * k;
    const beta = speed > 3 ? Math.atan2(vl, Math.abs(u)) : 0;        // body slip angle: + = sliding to the right
    this.betaDot += (clamp((beta - this.beta) / dt, -6, 6) - this.betaDot) * Math.min(1, dt * 25);
    this.beta = beta;
  }

  // [eshift] S.eShift (Hyundai Ioniq 5 N "N e-shift"): a single-speed EV that acts out an eight-speed dual-clutch box.
  // Virtual gears from the shaft speed (road or wheelspin, whichever is faster), a virtual tach this.vRpm / this.vGear for
  // the dash and the synthetic engine sound (N Active Sound+), a torque cut and then a small shove at every virtual
  // up-shift, and a limiter bounce at the virtual redline when shifting by hand. S.eShift.tkd ("N Torque Kick Drift",
  // part of N Drift Optimizer): a quick lift-and-stab of the throttle, or the clutch key, sends a short torque spike that
  // breaks the rears loose the way a clutch kick does. Returns the multiplier on this step's drive torque; nothing else changes.
  eShift(dt, inp, opt, u, reverse) {
    const S = this.S, E = S.eShift, n = E.gears || 8, vr = E.redline || 7000, idle = E.idle || 1000;
    const v1 = (E.v1 || 60) / 3.6, kg = Math.pow(S.topSpeed * 1.03 / v1, 1 / (n - 1)), vmax = (g) => v1 * Math.pow(kg, g - 1);
    const v = Math.max(0, u, this.wRear * S.wheelR);
    if (!this.vGear) this.vGear = 1;
    let g = this.vGear; this.vShT = (this.vShT ?? 0) - dt; this.tkdT = (this.tkdT ?? 0) - dt;
    if (reverse || this.gear < 1) g = 1;
    else if (opt.auto) {
      const x = v / vmax(g), up = lerp(0.5, 0.96, clamp((this.throttle - 0.2) / 0.6, 0, 1));
      if (g < n && x > up && this.vShT < -0.3 && !(this.handbrake > 0.45)) g++;
      else if (g > 1 && v / vmax(g - 1) < lerp(0.42, 0.72, this.throttle) && this.vShT < -0.45) g--;
    } else {
      if (inp.shiftUp && g < n) g++;
      if (inp.shiftDown && g > 1 && v / vmax(g - 1) < 1.0) g--;
    }
    let k = 1;
    if (g !== this.vGear) { const d = g > this.vGear ? 1 : -1; this.vGear = g; this.vShT = E.shiftTime ?? 0.14; this.vShD = d; this.events.shift && this.events.shift(d); }
    if (this.vShT > 0 && this.vShD > 0) { const p = 1 - this.vShT / (E.shiftTime ?? 0.14); k = p < 0.55 ? 0.35 : 1.18; }   // up-shift: the cut, then the shove of the next gear
    const x = v / vmax(this.vGear), lim = x > 1.0 && this.throttle > 0.2;
    if (lim) { this.limBl = ((this.limBl ?? 0) + dt) % 0.09; k *= this.limBl < 0.04 ? 0.15 : 1; this.limiter = true; this.limT = 0.05; }
    const tgt = v < 0.4 ? idle + (vr * 0.55 - idle) * this.throttle : Math.max(idle, Math.min(vr * 1.01, x * vr));
    this.vRpm = (this.vRpm ?? idle) + (tgt - (this.vRpm ?? idle)) * Math.min(1, dt * (this.vShT > 0 ? 18 : 12));
    if (E.tkd) {
      const off = this.throttle < 0.15;
      if (off) { this.offDur = (this.wasOff ? this.offDur ?? 0 : 0) + dt; this.sinceOff = 0; } else this.sinceOff = (this.sinceOff ?? 9) + dt;
      if (this.throttle < 0.5) this.stabbed = false;
      const stab = !off && this.throttle > 0.8 && !this.stabbed && this.sinceOff < 0.25 && (this.offDur ?? 9) < 0.5;
      if ((stab || (inp.clutch && !this.tkdHeld)) && v > 5) { this.tkdT = 0.32; this.stabbed = true; }
      this.wasOff = off; this.tkdHeld = !!inp.clutch;
      if (this.tkdT > 0) k *= 1 + (E.tkd || 0.6) * Math.sin(Math.PI * clamp(1 - this.tkdT / 0.32, 0, 1));
    }
    return k;
  }

  // [grav] the load factor for the tires: cos(slope) from the surface normal plus the ground's vertical acceleration under the
  // car (second derivative of groundY along the car's motion, low-passed over ~40 ms so wheel-height noise off the tarmac does
  // not rattle the grip), held to 0..2.2 g. Exactly 1 on flat ground, and when no height is given (groundY unset).
  groundLoad(dt) {
    const n1 = this.normal ? this.normal[1] : 1, gy = this.groundY;
    if (!Number.isFinite(gy)) { this._gy = null; return n1; }
    const Q = this._gq || (this._gq = { y: gy, vy: 0, ay: 0 });
    if (this._gy == null || Math.abs(gy - this._gy) > 1.5) { Q.y = gy; Q.vy = 0; Q.ay = 0; this._gy = gy; return n1; }   // first step, or a reset / respawn
    const vy = (gy - this._gy) / dt; this._gy = gy;
    const k = Math.min(1, dt / 0.04), vyF = Q.vy + (vy - Q.vy) * k, ay = (vyF - Q.vy) / dt; Q.vy = vyF;
    Q.ay += (clamp(ay, -3 * G, 3 * G) - Q.ay) * k;
    return clamp(n1 + Q.ay / G, 0, 2.2);
  }

  shift(d) {
    const g = clamp(this.gear + d, this.S.manualNeutral ? 0 : 1, this.S.gears.length);
    if (g === this.gear) return;
    this.gear = g; this.shiftT = this.S.shiftTime; this.engineFree = this.rpm; this.sinceShift = 0; this.lastShift = d;
    this.events.shift && this.events.shift(d);
  }

  // car outline corners in world space → out[8] (x,z pairs: FL, FR, RR, RL): [hitbox] the outermost point of each rounded
  // corner (on its 45-degree line), where the drawn bumper corner is
  corners(out) { return this._olPts(out, 1 - Math.SQRT1_2); }
  // [hitbox] the centres of the four corner arcs (same order; radius this.ol.rc[k]): a rail or a box face meets the rounded
  // outline at centre - n * rc, so a wall is hit by the real corner shape, not by a box corner
  cornersIn(out) { return this._olPts(out, 1); }
  _olPts(out, k) {
    const O = this.ol, sh = Math.sin(this.h), ch = Math.cos(this.h), P = this._cp || (this._cp = [[0, 0], [0, 0], [0, 0], [0, 0]]);
    const f = O.front - O.rF * k, b = O.rear + O.rR * k, wf = O.hw - O.rF * k, wb = O.hw - O.rR * k;
    P[0][0] = f; P[0][1] = -wf; P[1][0] = f; P[1][1] = wf; P[2][0] = b; P[2][1] = wb; P[3][0] = b; P[3][1] = -wb;
    for (let i = 0; i < 4; i++) { out[i * 2] = this.x + P[i][0] * sh + P[i][1] * -ch; out[i * 2 + 1] = this.z + P[i][0] * ch + P[i][1] * sh; }
    return out;
  }
  // [hitbox] a circle (ox, oz, r) against the rounded outline: { px, pz (contact point on the car), nx, nz (out of the
  // obstacle, toward the car), pen } in out, or false. (The end half the circle is in sets the corner radius.)
  circleHit(ox, oz, r, out) {
    const O = this.ol, sh = Math.sin(this.h), ch = Math.cos(this.h), dx = ox - this.x, dz = oz - this.z, lf = dx * sh + dz * ch, lr = dx * -ch + dz * sh;
    const rc = lf > O.c ? O.rF : O.rR, f1 = O.front - O.rF, f0 = O.rear + O.rR, hw = O.hw - rc;
    const qf = lf < f0 ? f0 : lf > f1 ? f1 : lf, qr = lr < -hw ? -hw : lr > hw ? hw : lr, ef = lf - qf, er = lr - qr, d = Math.hypot(ef, er);
    if (d >= r + rc) return false;
    let nf, nr, pen;
    if (d > 1e-4) { nf = -ef / d; nr = -er / d; pen = r + rc - d; }
    else { const pf = Math.min(f1 - lf, lf - f0), pr = hw - Math.abs(lr); if (pf < pr) { nf = lf > (f0 + f1) / 2 ? -1 : 1; nr = 0; pen = pf + r + rc; } else { nf = 0; nr = lr > 0 ? -1 : 1; pen = pr + r + rc; } }
    const cf = qf - nf * rc, cr = qr - nr * rc;   // the point on the car's skin facing the obstacle
    out.px = this.x + cf * sh - cr * ch; out.pz = this.z + cf * ch + cr * sh; out.nx = nf * sh - nr * ch; out.nz = nf * ch + nr * sh; out.pen = pen;
    return out;
  }

  // [hitbox] this step's touches of a barrier: T = [{ d (< 0, the depth), px, pz, nx, nz }] gathered over every rail segment
  // (touch() keeps one per outline corner and face, the deepest: two segments meeting at a joint no longer push the same corner
  // twice, the snag at a seam). Touches against one face (normals within ~18 deg) act as ONE contact at their middle with the
  // deepest depth: a car flat against a wall, or square into it, is pushed through its middle (one corner after the other
  // used to spin it: sequential impulses on a symmetric hit). Returns the contacts applied ({ px, pz, nx, nz, dv }) in out.
  touch(T, n, k, d, px, pz, nx, nz) {
    for (let i = 0; i < n; i++) { const q = T[i]; if (q.k === k && q.nx * nx + q.nz * nz > 0.87) { if (d < q.d) { q.d = d; q.px = px; q.pz = pz; q.nx = nx; q.nz = nz; } return n; } }
    const q = T[n] || (T[n] = {}); q.k = k; q.d = d; q.px = px; q.pz = pz; q.nx = nx; q.nz = nz; q.g = -1; return n + 1;
  }
  resolveTouches(T, n, restitution, friction, out) {
    let m = 0;
    for (let i = 0; i < n; i++) {
      if (T[i].g >= 0) continue; T[i].g = i;
      let sx = T[i].px, sz = T[i].pz, nx = T[i].nx, nz = T[i].nz, d = T[i].d, c = 1;
      for (let j = i + 1; j < n; j++) { const q = T[j]; if (q.g >= 0 || q.nx * T[i].nx + q.nz * T[i].nz < 0.95) continue; q.g = i; sx += q.px; sz += q.pz; nx += q.nx; nz += q.nz; if (q.d < d) d = q.d; c++; }
      const l = Math.hypot(nx, nz) || 1, px = sx / c, pz = sz / c, dv = this.contact(px, pz, nx / l, nz / l, -d, restitution, friction);
      const o = out[m] || (out[m] = {}); o.px = px; o.pz = pz; o.nx = nx / l; o.nz = nz / l; o.dv = dv; m++;
    }
    return m;
  }

  // impulse at world point (px,pz) with contact normal (nx,nz) pointing away from the obstacle, penetration depth pen
  contact(px, pz, nx, nz, pen, restitution = 0.18, friction = 0.32) {
    const m = this.S.mass, rxp = px - this.x, rzp = pz - this.z;
    const vpx = this.vx + this.r * rzp, vpz = this.vz - this.r * rxp;
    const vn = vpx * nx + vpz * nz, sp0 = this.cSkip ? 0 : Math.hypot(this.vx, this.vz), r0 = this.r;
    this.x += nx * pen * 0.9; this.z += nz * pen * 0.9;
    if (vn >= 0) { if (!this.cSkip) this._logContact(px, pz, vn, sp0, r0); return 0; }
    restitution *= clamp(1 - Math.abs(vn) / 25, 0.35, 1);   // [lead] hard hits crumple: the faster the impact, the less comes back
    const rn = rzp * nx - rxp * nz;                                  // (ρ × n)·y
    const j = -(1 + restitution) * vn / (1 / m + rn * rn / this.Iz);
    this.vx += j * nx / m; this.vz += j * nz / m; this.r += rn * j / this.Iz;
    // friction along the wall
    const tx = -nz, tz = nx, vt = vpx * tx + vpz * tz, rt = rzp * tx - rxp * tz;
    const jt = clamp(-vt / (1 / m + rt * rt / this.Iz), -friction * j, friction * j);
    this.vx += jt * tx / m; this.vz += jt * tz / m; this.r += rt * jt / this.Iz;
    const hit = j / m;
    if (hit > this.lastImpact) this.lastImpact = hit;
    if (!this.cSkip) this._logContact(px, pz, vn, sp0, r0);
    return hit;
  }

  // [tap] per-step contact record (see the constructor)
  clearContacts() { const c = this.cl; c.n = 0; c.vn = 0; c.rear = c.side = c.front = -1; c.loss = 0; c.yaw = 0; c.raw = 0; }
  // [tap] a hit with no contact point (a push-back, a breakaway post): the thud, and a raw impact for the contact judge
  hardHit(h) { if (h > this.lastImpact) this.lastImpact = h; if (!this.cSkip && h > this.cl.raw) this.cl.raw = h; }
  _logContact(px, pz, vn, sp0, r0) {
    const c = this.cl, O = this.ol, lf = (px - this.x) * Math.sin(this.h) + (pz - this.z) * Math.cos(this.h), L = O.front - O.rear;
    const part = lf < O.rear + 0.3 * L ? 'rear' : lf > O.front - 0.3 * L ? 'front' : 'side', a = vn < 0 ? -vn : 0;   // the rear / front 30 % of the outline: bumper and quarter
    c.n++; if (a > c.vn) c.vn = a; if (a > c[part]) c[part] = a;
    c.loss += sp0 - Math.hypot(this.vx, this.vz); c.yaw += this.r - r0;
  }

  // body attitude springs (visual): call once per frame
  updateBody(dt) {
    const S = this.S;
    const tp = clamp(-this.axF * S.pitchGain, -0.07, 0.07), tr = clamp(this.ayF * S.rollGain, -0.09, 0.09);
    this.pitchV += ((tp - this.pitch) * 90 - this.pitchV * 11) * dt; this.pitch += this.pitchV * dt;
    this.rollV += ((tr - this.roll) * 80 - this.rollV * 10) * dt; this.roll += this.rollV * dt;
  }
}
