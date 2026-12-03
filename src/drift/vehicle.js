// Drift-capable vehicle dynamics. Planar rigid body (x, z, yaw) riding the road surface, with:
//  - per-wheel combined-slip tires (friction ellipse, peak then a gentle fall-off so slides are holdable),
//  - longitudinal + lateral load transfer (per-car suspension lag), load-sensitive grip, per-wheel surface grip and drag,
//  - engine torque curve → gearbox → locked rear differential (optional front drive for AWD), rev limiter, turbo lag,
//    clutch kick, engine braking, auto or manual shifting,
//  - handbrake that really locks the rear axle (and cuts the clutch while it is pulled), front/rear brake bias,
//  - driver aids that only move the controls a person has: steering that follows the direction of travel (what the
//    self-aligning torque does to a loosely held wheel) and an eased throttle past a slide-angle limit. Nothing adds
//    force or yaw to the body.
//  - impulse collisions against rail segments and round obstacles.
// Frame: heading h, forward f = (sin h, cos h), right = (-cos h, sin h); +yawRate turns LEFT.
// Wheel order: FL, FR, RL, RR.
// Measured with dev/driftrig.mjs (Node) — see that file before changing a number here.
import { clamp } from '../core/noise.js';

const G = 9.81, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
// rolling drag by surface (fraction of the wheel's load): soft ground is slow
const SURF_DRAG = { road: 0.014, kerb: 0.018, concrete: 0.016, metal: 0.014, dirt: 0.06, grass: 0.085, sand: 0.16, snow: 0.07 };

// normalized tire curve: rises to 1 at s = 1, then eases down to `slide` for large slip
function tyreCurve(s, slide, fall) {
  if (s < 1) return Math.sin(s * Math.PI * 0.5);
  return slide + (1 - slide) * Math.exp(-(s - 1) * fall);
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
  }

  reset(x, z, h, speed = 0) {
    this.x = x; this.z = z; this.h = h; this.r = 0;
    this.vx = Math.sin(h) * speed; this.vz = Math.cos(h) * speed;
    this.wRear = speed / this.S.wheelR; this.wFront[0] = this.wFront[1] = this.wRear;
    this.steer = 0; this.axF = this.ayF = 0; this.pitch = this.roll = this.pitchV = this.rollV = 0;
    this.rpm = this.S.idle; this.clutch = 1; this.limiter = false; this.boost = 0; this.kick = 0; this.shiftT = 0; this.revT = 0; this.limHold = 0;
    this.beta = 0; this.betaDot = 0; this.powerCut = 1; this.tcW = 0; this.tcCut = 1; this.tcOff = 0; this.holdT = 0; this.holdSg = 0; this.sinceShift = 9; this.u = speed; this.vlat = 0; this.speed = speed;
    this.throttle = 0; this.brake = 0; this.handbrake = 0;
    // pick the gear a driver would be in at this speed
    const S = this.S; this.gear = 1;
    for (let g = 1; g <= S.gears.length; g++) { this.gear = g; if (speed / S.wheelR * S.gears[g - 1] * S.final * 60 / TAU < S.redline * 0.78) break; }
    this.engineFree = Math.max(S.idle, speed / S.wheelR * S.gears[this.gear - 1] * S.final * 60 / TAU);
  }

  torqueAt(rpm) {
    const S = this.S, x = rpm / S.redline;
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
    let reverse = this.gear === -1;
    if (opt.auto) {
      // reverse only once the car has actually stopped and the brake is still held (never mid-slide, when u passes through zero)
      if (!reverse) { this.revT = brkIn > 0.3 && thrIn < 0.1 && speed < 1.2 && Math.abs(this.r) < 0.6 ? this.revT + dt : 0; if (this.revT > 0.22) { this.gear = -1; reverse = true; this.revT = 0; } }
      else if ((thrIn > 0.15 && brkIn < 0.3) || u > 1.5) { this.gear = 1; reverse = false; }
    }
    const throttle = reverse && opt.auto ? brkIn : thrIn, brake = reverse && opt.auto ? thrIn : brkIn;
    this.throttle += (throttle - this.throttle) * Math.min(1, dt * 22);
    this.brake += (brake - this.brake) * Math.min(1, dt * 24);
    this.handbrake += (clamp(inp.handbrake, 0, 1) - this.handbrake) * Math.min(1, dt * 30);

    // ---- steering
    // raw (assist 0): the stick/wheel sets the road-wheel angle (speed-sensitive lock).
    // assisted: the front wheels trail the direction the front axle is travelling, as a wheel held loosely does, and the
    // input steers RELATIVE to that. So "left" always means "rotate left", in a straight line or at 40 degrees of slide.
    // The first half of the travel works the front tires up to their peak (the hardest the car can corner at that
    // speed); the rest, or a key that stays down, adds only a little more: measured, more lock than that turns the car
    // LESS (the fronts scrub and the path opens), so how tightly the car turns is set by tire grip, in cars.js.
    const a = clamp(opt.assist ?? 0.5, 0, 1);
    // steering ratio (no aid: this is the rack). Full input gives the angle that corners the car as hard as the tires
    // allow at this speed: the geometric angle for that radius plus the fronts' peak slip angle. More than that only
    // scrubs the fronts and opens the line. Full lock below ~25 km/h; opposite lock (catching a slide) is never limited.
    const geo = Math.atan(S.wheelbase * S.muF * G * 1.05 / Math.max(speed * speed, 9));
    const lockPk = Math.min(S.steerLock, geo + S.slipPeakA * 1.0 + 0.01);   // [lead] was ×1.35: the fronts sat past their peak and washed out on a held key at speed                 // the angle that corners hardest
    const lockFull = Math.min(S.steerLock, geo + S.slipPeakA * (S.steerOver ?? 2.4) + 0.07); // all the rack gives at this speed: past the peak, so it CAN be overdone (scrub, then slide)
    const sAbs = Math.abs(clamp(inp.steer || 0, -1, 1)), sSg = Math.sign(inp.steer || 0);
    // the peak sits at 60% of an analog input's travel; a key reaches the peak at once and winds on the rest while it stays down
    if (inp.digital) { this.holdT = sAbs > 0.9 && sSg === this.holdSg ? (this.holdT || 0) + dt : sAbs > 0.9 ? 0 : Math.max(0, (this.holdT || 0) - dt * 4); if (sAbs > 0.9) this.holdSg = sSg; }
    const lockGeo = inp.digital ? lockPk * lerp(0.95, S.keyOver ?? 1.05, clamp((this.holdT - 0.1) / 0.7, 0, 1)) : lockPk * (S.padOver ?? 1.15);   // [lead] the fronts' best-grip angle: a held key settles just past it, full tilt a little beyond (straight proportional)
    const counter = sSg * this.beta > 0.05 ? clamp((Math.abs(this.beta) - 0.05) / 0.12, 0, 1) : 0;
    const lockRaw = lerp(Math.min(S.steerLock, lockGeo), S.steerLock, counter);
    const vFrontR = vl - this.r * this.lf;
    const fadeV = u > 0 ? clamp((speed - 3) / 5, 0, 1) : 0;
    const caster = fadeV > 0 ? Math.atan2(vFrontR, Math.abs(u) + 1.5) * fadeV : 0;       // + = front axle sliding right
    const sIn = clamp(inp.steer, -1, 1), aIn = Math.abs(sIn), sgIn = Math.sign(sIn);
    const pkA = S.slipPeakA * 1.3 + 0.025, bigA = Math.max(pkA, Math.min(lockRaw, S.slipPeakA * (S.steerBig ?? 1.5) + 0.03));
    let off;                                                                              // wanted front angle off the direction of travel (rad, magnitude)
    if (inp.digital) {
      off = aIn * lerp(pkA, bigA, clamp((this.holdT - 0.05) / 0.22, 0, 1));
    } else off = aIn < 0.6 ? pkA * Math.pow(aIn / 0.6, 1.4) : pkA + (aIn - 0.6) * 2.5 * (bigA - pkA);   // analog: fine near the center, the tires' peak at 60% of travel
    const wA = (inp.digital ? Math.min(1, a * 2.5) : Math.min(1, a * 1.6)) * clamp((speed - 3) / 6, 0, 1) * (u > 0 ? 1 : 0);
    const cGain = Math.min(1, a * 1.8);                                                   // hands off = wheels trail the travel direction from ~0.55 up
    // the rate damping can be told to stand down while the driver steers into the rotation (spec.freeK); off by default:
    // measured with the keyboard bot, standing it down trebled the spins
    const sb = Math.sign(this.beta), rotSg = Math.sign(this.betaDot) || sb;
    const fk = S.freeK ?? 0, into = clamp(-sIn * rotSg, 0, 1), free = 1 - into * fk;
    let target = -sgIn * lerp(aIn * lockRaw, off, wA) - caster * cGain - this.betaDot * (S.assistDamp ?? 0.3) * a * fadeV * free;   // steer right → negative delta (delta + = left)
    if (u < -1) target += Math.atan2(vFrontR, Math.abs(u) + 1.5) * a * 0.9;               // rolling backwards: steer the other way
    // drift limit: past the angle, ease the power (and, wheel free or countersteering, add opposite lock) so a held slide
    // does not simply spin (fades in with speed, so slow donuts and burnouts stay free; the limit opens up as assist comes down)
    const bLim = (S.driftLimit ?? 0.66) + (1 - a) * 0.3;
    const bPred = Math.abs(this.beta) + Math.max(0, sb * this.betaDot) * 0.25;          // where the angle will be in a quarter of a second
    const over = u > 0 ? Math.max(0, bPred - bLim) * clamp((speed - 9) / 7, 0, 1) : 0;
    if (over > 0) target += -sb * over * 1.6 * a;                                         // (the one place the assist overrules a held key: past the limit it is a spin, not steering)
    const cut = 1 - clamp(over / 0.35, 0, 1) * 0.92 * Math.min(1, a * 1.4);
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
    if (u > 3) {
      // toward the turn the axle's path is taken from the yaw the tires are actually carrying, |ay|/u: if the car is
      // rotating faster than its grip turns it (a swing, the start of a spin) the extra rotation must not wind on more lock
      const against = target * this.r < 0;
      const rSS = -this.ayF / Math.max(Math.abs(u), 3), rEff = against ? this.r : Math.sign(this.r) * Math.min(Math.abs(this.r), Math.max(0, Math.sign(this.r) * rSS) + (S.capYawSlack ?? 1) / Math.max(Math.abs(u), 3));   // (signed: + ay is to the right, so a left turn's ay is negative)
      const fw = clamp((speed - 2.5) / 3, 0, 1), trav = Math.atan2(vl - rEff * this.lf, Math.abs(u));    // + = front axle moving right
      const pkC = S.slipPeakA * (inp.digital ? (S.keyPeak ?? 1.1) : (S.padPeak ?? 1.2));
      if (target > 0) target = Math.min(target, lerp(S.steerLock, Math.max(pkC - trav, 0.02), fw));
      else if (target < 0) target = Math.max(target, -lerp(S.steerLock, Math.max(pkC + trav, 0.02), fw));
    }
    target = clamp(target, -S.steerLock, S.steerLock);
    // [lead] a key winds lock on like hands on a wheel at speed (~0.25 s) instead of snapping it: no yaw overshoot, no twitch;
    // unwinding and opposite lock stay quick
    const keyEase = inp.digital && Math.abs(target) > Math.abs(this.steer) && Math.sign(target || 1) === Math.sign(this.steer || target) ? clamp((S.keyEaseV ?? 5) / Math.max(speed, 1), S.keyEaseMin ?? 0.15, 1) : 1;
    const rate = (opt.steerRate || S.steerRate || 5.5) * 1.6 * (1 + a * 0.8) * keyEase;
    this.steer += clamp(target - this.steer, -rate * dt, rate * dt);
    const cd = Math.cos(this.steer), sd = Math.sin(this.steer);

    // ---- loads
    const m = S.mass, hcg = S.cgH, L = S.wheelbase, W = S.track;
    const down = 0.5 * 1.2 * S.clA * speed * speed;
    const longT = m * this.axF * hcg / L;
    const latTot = m * this.ayF * hcg / W;                 // + ay (to the right) loads the LEFT wheels
    const Wf = m * G * S.frontBias + down * S.aeroBal, Wr = m * G * (1 - S.frontBias) + down * (1 - S.aeroBal);
    const Fz = this.Fz;
    // lateral transfer is split by roll stiffness (rollF), but no axle can move more than its own load: once an inside
    // wheel is light the rest of the roll moment goes to the other axle (a car on three wheels), and the total load stays
    // the car's weight. (It used to keep piling onto the outside wheel past zero on the inside: at 1.5 g and up that made
    // load out of nothing, mostly on the front axle, and a held corner swung the tail out.)
    const hF = Math.max(0, (Wf - longT) / 2), hR = Math.max(0, (Wr + longT) / 2);
    let dF = clamp(latTot * S.rollF, -hF, hF); const dR = clamp(latTot - dF, -hR, hR); dF = clamp(latTot - dR, -hF, hF);
    Fz[0] = hF + dF; Fz[1] = hF - dF; Fz[2] = hR + dR; Fz[3] = hR - dR;

    // ---- driveline
    const ratio = this.gear === -1 ? -S.reverse * S.final : this.gear === 0 ? 0 : S.gears[this.gear - 1] * S.final;
    this.shiftT -= dt;
    // the handbrake lever cuts the clutch while it is pulled (a drift car's clutch switch): the engine keeps its revs,
    // the rear axle is free to lock, and letting go dumps the revs back in
    const kicking = !!inp.clutch || this.handbrake > 0.45 || this.shiftT > 0 || ratio === 0;
    const wheelRpm = Math.max(0, this.wRear * ratio) * 60 / TAU;     // zero while the wheels turn against the gear (rolling back in first)
    let engRpm, driveT = 0;
    if (kicking) {
      // clutch open: the engine revs freely
      const tgt = S.idle + (S.redline * 1.02 - S.idle) * this.throttle;
      this.engineFree += (tgt - this.engineFree) * Math.min(1, dt * (tgt > this.engineFree ? (S.revUp ?? 7) : 3));
      engRpm = this.engineFree; this.clutch = 0; this.kick = 0;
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
    if (engRpm >= S.redline * 0.992 && this.throttle > 0.2) { this.limiter = true; this.limT = 0.05; } else if (this.limiter) { this.limT -= dt; if (this.limT <= 0) this.limiter = false; }
    // turbo boost lags behind throttle and revs
    let boostMul = 1;
    if (S.turbo) {
      const tb = this.throttle * clamp((engRpm / S.redline - (S.boostAt ?? 0.28)) / (S.boostBand ?? 0.3), 0, 1);
      this.boost += (tb - this.boost) * Math.min(1, dt * (tb > this.boost ? S.spool : 6));
      const lo = S.boostLow ?? 0.55; boostMul = lo + (1 - lo) * Math.pow(this.boost, S.boostExp ?? 1);
    } else this.boost = this.throttle;
    // traction help (assist 0.5 and up, fading out below): while the car is not sliding, the right foot is eased to keep
    // the rears at the top of their grip instead of smoking them, so a floored launch or a floored corner exit hooks up
    // rather than sitting on the limiter. It lets go the moment the car is sideways, or you pull the handbrake, kick the
    // clutch or brake: wheelspin on purpose is always yours. (With assist low, flooring it in a corner is a power-over.)
    if (inp.clutch || this.handbrake > 0.3) this.tcOff = 1.2; else if (this.tcOff > 0) this.tcOff -= dt;
    if (this.tcOff > 0 && Math.abs(this.beta) > 0.12) this.tcOff = Math.max(this.tcOff, 0.3);   // [lead] a drift you started stays yours until the car is straight again
    // a feint (Scandinavian flick): off the throttle, lock one way, then the other inside half a second. That is a
    // deliberate drift entry and the help stands back. (Without the lift it is just a quick correction on the keys, and
    // counting those as feints turned the stability help off mid-corner whenever a keyboard driver corrected.)
    this.liftT = thrIn < 0.25 ? 0 : (this.liftT ?? 9) + dt;
    const sgNow = Math.abs(inp.steer || 0) > 0.6 ? Math.sign(inp.steer) : 0;
    if (sgNow) { if (this.flSg && sgNow !== this.flSg && this.flT < 0.5 && this.liftT < 0.4 && speed > 8) this.tcOff = Math.max(this.tcOff, 1.2); if (sgNow !== this.flSg) this.flT = 0; this.flSg = sgNow; }
    this.flT = (this.flT ?? 9) + dt;
    // Drifts start from what a driver does on purpose: the handbrake, a clutch kick, a feint, or (a drift car only) the
    // throttle buried in first or second. Anything else (a held corner, a lift, a stab of brake, a floored exit in a
    // higher gear) is a grip corner and the traction control keeps it one, on every car, at full strength.
    const deliberate = this.deliberate = this.tcOff > 0 || ((S.tcBase ?? 0.6) < 1 && this.gear >= 1 && this.gear <= 2);
    const tcL = deliberate ? Math.max(clamp(a / 0.5, 0, 1), S.tcBase ?? 0.6) : 1;   // [lead] every car has traction control (S.tcBase), as real ones do; the assist setting can only add
    let tc = 1;
    {
      // "sliding" = the rear axle is moving sideways well past its grip angle (judged by speed at donut pace, where angles mean little)
      const vRl = Math.abs(vl + this.r * this.lr), aR = vRl / Math.max(Math.abs(u), 3) / S.slipPeakA;
      const slidingK = speed > 5 ? clamp((aR - 1.35) / 0.8, 0, 1) : clamp((vRl - 0.9) / 1.0, 0, 1);
      // (asking for turn AND power at speed is asking for the tail: the help backs off with steering input, above walking pace)
      const want = tcL * (deliberate ? (1 - slidingK * (1 - 0.85 * (S.tcBase ?? 0.6))) * (1 - (S.tcSteer ?? 0.3) * aIn * clamp((speed - 7) / 6, 0, 1)) : 1) * (this.tcOff > 0 || this.brake > 0.15 || reverse || u < -0.5 ? 0 : 1);
      // (measured against the OUTSIDE rear wheel: with a locked diff the inside one always scrubs in a tight turn, and
      // judging by the axle's middle would stall the car at full lock)
      const uOut = u + Math.abs(this.r) * S.track * 0.5;
      const sx = (this.wRear * wR - uOut) / Math.max(Math.abs(uOut), 2.2) / S.slipPeakK;      // rear slip against its peak
      // cornering already uses part of the tire: the drive gets what is left of the circle
      const room = speed > 8 ? Math.sqrt(Math.max(0.05, 1.08 - Math.min(aR, 1.02) ** 2)) : 1.05;   // (walking pace: full drive, or full lock would stall it)
      const hold = clamp(1 - (sx - room) / ((S.tcBase ?? 0.6) >= 1 ? 0.45 : 0.9), 0.04, 1);   // [lead] strong systems cut sooner
      this.tcW = (this.tcW ?? 0) + (want - (this.tcW ?? 0)) * Math.min(1, dt * 10);
      tc = 1 - this.tcW * (1 - hold);
      // stability: not a deliberate slide, and the rear axle is past its grip angle → the power comes off until it is back
      // (the drive was eating the circle the rears need to hold the corner)
      if (!deliberate && speed > 8 && u > 0) tc = Math.min(tc, clamp(1 - (aR / (S.rearPeakK ?? 0.72) - (S.escAt ?? 1.0)) / 0.45, 0.06, 1));
      // mid-slide the same foot keeps the wheelspin useful (a few m/s over road speed, more as speed rises) instead of
      // pinning the engine on the limiter; a clutch kick or a handbrake release gets its burst first
      // (a donut or a slow power turn gets more spin to work with, but still short of the limiter in first)
      const spinCap = 3 + 0.2 * Math.max(u, 0) + 4.5 * clamp(1 - (speed - 4) / 6, 0, 1), wS = tcL * (this.tcOff > 0 || reverse ? 0 : 1);   // [hs] a drift you started is yours to the end: no wheelspin cap (it ate up to 40% of the power mid-drift and the car bled speed with the gas flat)
      tc = Math.min(tc, 1 - wS * (1 - clamp(1 - (this.wRear * wR - uOut - spinCap) / 2, 0.08, 1)));
      this.tcCut = (this.tcCut ?? 1) + (tc - (this.tcCut ?? 1)) * Math.min(1, dt * (tc < (this.tcCut ?? 1) ? 60 : 12)); tc = this.tcCut;
    }
    const engT = this.torqueAt(engRpm) * (S.driveK ?? 1) * (S.gearCap && this.gear >= 1 ? S.gearCap[this.gear - 1] : 1) * this.throttle * boostMul * this.powerCut * limK * tc;
    const engBrake = engRpm > S.idle + 250 ? (0.06 + 0.1 * engRpm / S.redline) * S.torqueNm * (S.engBrakeK ?? 1) * (1 - this.throttle) : 0;
    if (!kicking) driveT = (engT - engBrake + this.kick * S.torqueNm * (S.kickGain ?? 4) * this.clutch) * ratio * 0.9;
    this.rpm += (clamp(engRpm, S.idle * 0.9, S.redline * 1.02) - this.rpm) * Math.min(1, dt * 30);
    // ---- gearbox. Decisions use the shaft speed a real box sees: the faster of the wheels and the road (so wheelspin
    // shifts up instead of sitting on the limiter, and a locked handbrake axle never asks for first at 100 km/h),
    // counted as zero while the car rolls against the gear.
    this.sinceShift = (this.sinceShift ?? 9) + dt;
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
        if (this.shiftT <= 0 && !(this.handbrake > 0.45) && !inp.clutch) {
          // up at the top of the gear: at once when driving straight, after a moment on the limiter mid-slide (a slide wants the revs)
          if (up && this.limHold > (sliding ? 0.4 : lerp(0.9, 0.04, clamp((this.throttle - 0.3) / 0.5, 0, 1))) && this.sinceShift > 0.3 && (sliding ? xSpeedUp > 0.5 : xRoadUp > 0.33)) { this.shift(1); this.limHold = 0; }
          // down when the revs have fallen out of the power (sooner with the throttle down), never onto the lower gear's limiter,
          // and not straight after an up-shift unless the car has really slowed
          // (mid-slide the engine has to stay in its power: the box keeps the revs above half)
          // Sideways, the wheels only see the forward part of the car's speed, so the revs sag with the angle: judged by
          // the car's whole speed there, or the box would drop a gear at every big slide and take it back at every exit.
          else if (dn && x < (sliding ? 0.52 : lerp(0.34, 0.48, this.throttle)) && xDn < 0.8 && (!sliding || speed / wR * k / S.redline < 0.5) && this.sinceShift > (x < 0.26 ? 0.25 : 0.9)) this.shift(-1);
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
    const rearSplit = S.drivetrain === 'AWD' ? S.rearSplit : 1;

    // ---- tires
    const brakeF = this.brake * S.brakeForce;                      // total brake force (N) at full pedal
    let Ff = 0, Fr = 0, tau = 0, rollF = 0;
    // stability control (what a modern car's ESC does): no drift was asked for, the rear axle is sliding past its grip
    // angle and the slide is turning the car further into the corner → brake the OUTSIDE front wheel, which yaws the
    // nose back out, and let go as the rear hooks up. A real wheel's real brake, so it slows the car a little too.
    // Measured (dev/swing.mjs): without it a quick left-right on the keys at 120 km/h swung the tail further at every
    // change of direction until the car spun (every RWD coupe).
    this.escB = 0; this.escW = -1;
    if (!this.deliberate && speed > 8 && u > 3 && (S.escYaw ?? 1) > 0) {
      const vRr = vl + this.r * this.lr, aRr = Math.abs(vRr) / Math.max(Math.abs(u), 3) / (S.slipPeakA * (S.rearPeakK ?? 0.72));
      if (vRr * this.r > 0) { this.escB = clamp((aRr - (S.escYawAt ?? 0.85)) / 0.5, 0, 1) * (S.escYaw ?? 1); this.escW = this.r > 0 ? 1 : 0; }
    }
    const slideK = S.tyreSlide, fall = S.tyreFall ?? 0.9, muX = S.muLong ?? 1.08, rk = this._rk;
    // front pair, and the rear pair's kinematics
    for (let i = 0; i < 4; i++) {
      const pf = this.wp[i][0], pr = this.wp[i][1], front = i < 2;
      const uw = u + this.r * pr, vw = vl - this.r * pf;           // contact velocity (forward, right) in car frame
      const c = front ? cd : 1, s = front ? sd : 0;
      const vxw = uw * c - vw * s, vyw = uw * s + vw * c;          // in the wheel's own frame
      // [lead] grip rises a little with speed (≈ downforce on a performance car): +12% from 60 to 150 km/h, so fast corners are not a hard wall
      const mu = (front ? S.muF : S.muR) * this.wheelGrip[i] * (1 - S.loadSens * (Fz[i] / (m * G * 0.25) - 1)) * (1 + (front ? (S.frontAero ?? 0.28) : (S.rearAero ?? 0.34)) * clamp((speed - 11) / 25, 0, 1) * clamp(1 - (S.clA || 0), 0, 1)) * (front ? 1 + (S.lowFront ?? 0) * clamp((22 - speed) / 14, 0, 1) : 1);   // [lead] lowFront: extra front bite at city speed only (a tail-heavy car that would otherwise plow), gone by ~80 km/h   /* cars with real downforce (clA) already have it */   // [lead] the fronts gain more than the rears at speed: the nose follows the turn
      const cap = Math.max(0, mu * Fz[i]);
      const den = Math.max(Math.abs(vxw), 2.2);
      rollF += (SURF_DRAG[this.surf[i]] ?? 0.014) * Fz[i];
      if (!front) { const k = rk[i - 2]; k[0] = vxw; k[1] = vyw; k[2] = cap; k[3] = den; continue; }
      const syn = (vyw / den) / S.slipPeakA;
      // non-driven (or part-driven) front: longitudinal force is commanded, lateral takes what is left of the ellipse
      let cmd = -Math.sign(vxw) * brakeF * S.brakeBias * 0.5 * (Math.abs(vxw) < 0.4 ? Math.abs(vxw) / 0.4 : 1);
      if (i === this.escW) cmd -= Math.sign(vxw) * this.escB * cap * muX * 0.85;
      if (rearSplit < 1) cmd += driveT * (1 - rearSplit) * 0.5 / wR;
      // ABS: braking while the tire is also cornering keeps a share of the circle for the turn (slip held near its peak
      // instead of locking), so a keyboard brake mid-corner still steers
      const capX = cap * muX, absK = cmd * vxw < 0 ? 1 - (S.absLat ?? 0.4) * Math.min(1, Math.abs(syn)) : 1, Fxw = clamp(cmd, -capX * absK, capX * absK);
      const lat = cap * Math.sqrt(Math.max(0, 1 - (Fxw / (capX || 1)) ** 2));
      const al = Math.abs(syn);
      const Fyw = -Math.sign(syn) * lat * tyreCurve(al, S.slideF ?? slideK, fall);
      this.spin[i] = vxw / wR; this.wFront[i] = this.spin[i];
      this.slipV[i] = Math.abs(vyw) * (al > 0.9 ? 1 : al) + (Math.abs(Fxw) >= capX * 0.98 ? Math.abs(vxw) * 0.5 : 0);
      this.slip[i] = al;
      const fF = Fxw * c + Fyw * s, fR = -Fxw * s + Fyw * c;
      Ff += fF; Fr += fR; tau += pr * fF - pf * fR;
    }
    // rear axle (locked diff: one shaft). The wheel speed is integrated in sub-steps against the tire force it produces,
    // with the force's own stiffness in the denominator, so it stays stable at walking pace with the clutch open.
    {
      const I = 2 * this.Iw + (kicking ? 0 : this.Ieng * ratio * ratio);
      // ABS / brake distribution on the rear axle: the pedal's rear share is held to what the rear tires can take after
      // cornering (and after the load the braking moved forward), so a stamp on the brake mid-corner never locks the
      // rears and swaps the car's ends. The handbrake is not limited: locking the rears is what it is for.
      let TbS = brakeF * (1 - S.brakeBias) * wR;
      if (TbS > 0) { let capT = 0; for (let j = 0; j < 2; j++) { const q = rk[j], sy = Math.abs(q[1] / q[3]) / (S.slipPeakA * (S.rearPeakK ?? 0.72)); capT += q[2] * muX * wR * Math.max(0.15, 1 - (S.absLatR ?? 0.6) * Math.min(1, sy)); } TbS = Math.min(TbS, capT * 0.9); }
      const Tb = TbS + this.handbrake * S.handbrakeT;
      const Tdrive = driveT * rearSplit, slR = S.slideR ?? slideK;   // [lead] rear tires are stiffer than the fronts (rearPeakK): they peak at a smaller slip angle, so turn-in does not swing the tail out and steal the turn
      let w = this.wRear;
      const N = 3, hdt = dt / N;
      for (let k = 0; k < N; k++) {
        let Fx = 0, stiff = 0;
        for (let j = 0; j < 2; j++) {
          const q = rk[j], sxn = ((w * wR - q[0]) / q[3]) / S.slipPeakK, syn = (q[1] / q[3]) / (S.slipPeakA * (S.rearPeakK ?? 0.72)), sl = Math.hypot(sxn, syn);
          if (sl > 1e-6) Fx += q[2] * muX * tyreCurve(sl, slR, fall) * sxn / sl;
          stiff += q[2] * muX * 1.6 * wR / (q[3] * S.slipPeakK) / Math.max(1, sl);
        }
        let wn = w + (Tdrive - Fx * wR) * hdt / (I + stiff * wR * hdt);
        const db = Tb / I * hdt;                                    // brakes can stop the shaft but never reverse it
        if (Math.abs(wn) <= db) wn = 0; else wn -= Math.sign(wn) * db;
        w = wn;
      }
      const wMax = S.redline * 1.03 * TAU / 60 / Math.max(Math.abs(ratio), 0.01);
      this.wRear = ratio !== 0 && !kicking ? clamp(w, -wMax, wMax) : w;
      for (let j = 0; j < 2; j++) {
        const i = j + 2, q = rk[j], pf = this.wp[i][0], pr = this.wp[i][1];
        const sxn = ((this.wRear * wR - q[0]) / q[3]) / S.slipPeakK, syn = (q[1] / q[3]) / (S.slipPeakA * (S.rearPeakK ?? 0.72)), sl = Math.hypot(sxn, syn);
        const F = q[2] * tyreCurve(sl, slR, fall);
        let Fxw = 0, Fyw = 0;
        if (sl > 1e-6) { Fxw = F * muX * sxn / sl; Fyw = -F * syn / sl; }
        this.spin[i] = this.wRear; this.slip[i] = sl;
        this.slipV[i] = Math.hypot(this.wRear * wR - q[0], q[1]);
        Ff += Fxw; Fr += Fyw; tau += pr * Fxw - pf * Fyw;
      }
    }

    // ---- body
    const drag = 0.5 * 1.2 * S.cdA * speed;
    const roll = rollF * (speed > 0.3 ? 1 : speed / 0.3);
    const dirU = speed > 0.01 ? u / speed : 0, dirV = speed > 0.01 ? vl / speed : 0;
    const aF = (Ff - (drag * speed + roll) * dirU) / m, aR = (Fr - (drag * speed + roll) * dirV) / m;
    // slope: gravity along the surface
    const n = this.normal || (this.normal = [0, 1, 0]);
    const gx = -G * n[0], gz = -G * n[2];
    const ax = aF * fx + aR * rx + gx, az = aF * fz + aR * rz + gz;
    this.vx += ax * dt; this.vz += az * dt;
    this.r += tau / this.Iz * dt;
    this.r *= 1 - Math.min(0.5, dt * 0.25);                          // a little aerodynamic/scrub yaw damping
    this.x += this.vx * dt; this.z += this.vz * dt; this.h += this.r * dt;
    // creep to a halt
    if (speed < 0.35 && this.throttle < 0.05 && Math.abs(driveT) < 30) { const f = 1 - Math.min(1, dt * 6); this.vx *= f; this.vz *= f; this.r *= f; }
    const k = Math.min(1, dt * (S.loadRate ?? 14));
    this.axF += (aF - this.axF) * k; this.ayF += (aR - this.ayF) * k;
    const beta = speed > 3 ? Math.atan2(vl, Math.abs(u)) : 0;        // body slip angle: + = sliding to the right
    this.betaDot += (clamp((beta - this.beta) / dt, -6, 6) - this.betaDot) * Math.min(1, dt * 25);
    this.beta = beta;
  }

  shift(d) {
    const g = clamp(this.gear + d, this.S.manualNeutral ? 0 : 1, this.S.gears.length);
    if (g === this.gear) return;
    this.gear = g; this.shiftT = this.S.shiftTime; this.engineFree = this.rpm; this.sinceShift = 0;
    this.events.shift && this.events.shift(d);
  }

  // car outline corners in world space → out[8] (x,z pairs: FL, FR, RR, RL)
  corners(out) {
    const S = this.S, hl = S.length / 2, hw = S.width / 2, c0 = (this.lf - this.lr) / 2;
    const sh = Math.sin(this.h), ch = Math.cos(this.h);
    const P = this._cp || (this._cp = [[0, 0], [0, 0], [0, 0], [0, 0]]);
    P[0][0] = c0 + hl; P[0][1] = -hw; P[1][0] = c0 + hl; P[1][1] = hw; P[2][0] = c0 - hl; P[2][1] = hw; P[3][0] = c0 - hl; P[3][1] = -hw;
    for (let i = 0; i < 4; i++) { out[i * 2] = this.x + P[i][0] * sh + P[i][1] * -ch; out[i * 2 + 1] = this.z + P[i][0] * ch + P[i][1] * sh; }
    return out;
  }

  // impulse at world point (px,pz) with contact normal (nx,nz) pointing away from the obstacle, penetration depth pen
  contact(px, pz, nx, nz, pen, restitution = 0.18, friction = 0.32) {
    const m = this.S.mass, rxp = px - this.x, rzp = pz - this.z;
    const vpx = this.vx + this.r * rzp, vpz = this.vz - this.r * rxp;
    const vn = vpx * nx + vpz * nz;
    this.x += nx * pen * 0.9; this.z += nz * pen * 0.9;
    if (vn >= 0) return 0;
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
    return hit;
  }

  // body attitude springs (visual): call once per frame
  updateBody(dt) {
    const S = this.S;
    const tp = clamp(-this.axF * S.pitchGain, -0.07, 0.07), tr = clamp(this.ayF * S.rollGain, -0.09, 0.09);
    this.pitchV += ((tp - this.pitch) * 90 - this.pitchV * 11) * dt; this.pitch += this.pitchV * dt;
    this.rollV += ((tr - this.roll) * 80 - this.rollV * 10) * dt; this.roll += this.rollV * dt;
  }
}
