// Drift-capable vehicle dynamics. Planar rigid body (x, z, yaw) riding the road surface, with:
//  - per-wheel combined-slip tyres (friction circle, peak then a gentle fall-off so slides are holdable),
//  - longitudinal + lateral load transfer, load-sensitive grip, per-wheel surface grip,
//  - engine torque curve → gearbox → locked rear differential (optional front drive for AWD), rev limiter,
//    clutch kick, engine braking, auto or manual shifting,
//  - handbrake that really locks the rear axle, front/rear brake bias,
//  - impulse collisions against rail segments and round obstacles.
// Frame: heading h, forward f = (sin h, cos h), right = (-cos h, sin h); +yawRate turns LEFT.
// Wheel order: FL, FR, RL, RR.
import { clamp } from '../core/noise.js';

const G = 9.81, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

// normalised tyre curve: rises to 1 at s = 1, then eases down to `slide` for large slip
function tyreCurve(s, slide) {
  if (s < 1) return Math.sin(s * Math.PI * 0.5);
  return slide + (1 - slide) * Math.exp(-(s - 1) * 0.9);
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
    this.u = 0; this.vlat = 0; this.speed = 0; this.beta = 0;
    this.Fz = [0, 0, 0, 0]; this.slip = [0, 0, 0, 0]; this.slipV = [0, 0, 0, 0]; this.spin = [0, 0, 0, 0]; this.surf = ['road', 'road', 'road', 'road'];
    this.wheelGrip = [1, 1, 1, 1];
    this.pitch = 0; this.roll = 0; this.pitchV = 0; this.rollV = 0; this.heave = 0;
    this.boost = 0; this.kick = 0; this.engineFree = spec.idle;
    this.lastImpact = 0; this.events = {};
    this.hintS = 0; this.s = 0; this.t = 0;
  }

  setSpec(S) {
    this.S = S;
    this.lr = S.frontBias * S.wheelbase; this.lf = S.wheelbase - this.lr;
    this.Iz = S.mass * (S.wheelbase * S.wheelbase * 0.3 + S.track * S.track * 0.12) * (S.yawInertia || 1);
    this.Iw = 1.3; this.Ieng = S.engineInertia || 0.16;
    const hw = S.track / 2;
    this.wp = [[this.lf, -hw], [this.lf, hw], [-this.lr, -hw], [-this.lr, hw]];     // (forward, right)
  }

  reset(x, z, h, speed = 0) {
    this.x = x; this.z = z; this.h = h; this.r = 0;
    this.vx = Math.sin(h) * speed; this.vz = Math.cos(h) * speed;
    this.wRear = speed / this.S.wheelR; this.wFront[0] = this.wFront[1] = this.wRear;
    this.steer = 0; this.gear = 1; this.axF = this.ayF = 0; this.pitch = this.roll = this.pitchV = this.rollV = 0;
    this.rpm = this.S.idle; this.clutch = 1; this.limiter = false; this.boost = 0;
  }

  torqueAt(rpm) {
    const S = this.S, x = rpm / S.redline;
    // smooth curve through: idle 0.62·Tmax → peak torque at tq → power peak at pw → redline
    const tq = S.torquePeak, pw = S.powerPeak;
    const Tp = (S.powerKW * 1000) / (pw * S.redline * TAU / 60);       // torque at the power peak
    let T;
    if (x < tq) { const k = clamp((x - 0.12) / (tq - 0.12), 0, 1); T = S.torqueNm * (0.62 + 0.38 * Math.sin(k * Math.PI * 0.5)); }
    else if (x < pw) { const k = (x - tq) / (pw - tq); T = lerp(S.torqueNm, Tp, k * k * (3 - 2 * k)); }
    else T = Tp * (1 - 0.9 * clamp((x - pw) / (1.06 - pw), 0, 1) ** 2);
    return Math.max(0, T);
  }

  // one physics step. inp: { steer -1..1 (+right), throttle, brake, handbrake 0..1, clutch bool, shiftUp, shiftDown }
  // world.surface(x, z, hintS, out) → out { y, grip, kind, s, t }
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
      if (!reverse && brkIn > 0.3 && thrIn < 0.1 && u < 0.6) { this.gear = -1; reverse = true; }
      else if (reverse && (thrIn > 0.15 || u > 0.5) && brkIn < 0.3) { this.gear = 1; reverse = false; }
    }
    const throttle = reverse && opt.auto ? brkIn : thrIn, brake = reverse && opt.auto ? thrIn : brkIn;
    this.throttle += (throttle - this.throttle) * Math.min(1, dt * 22);
    this.brake += (brake - this.brake) * Math.min(1, dt * 24);
    this.handbrake += (clamp(inp.handbrake, 0, 1) - this.handbrake) * Math.min(1, dt * 30);

    // steering: speed-sensitive lock + countersteer assist that follows the direction the front axle is travelling
    const lock = S.steerLock * lerp(1, S.steerHigh, clamp((speed - 12) / 45, 0, 1));
    const vFrontR = vl - this.r * this.lf;
    const align = speed > 2.5 ? Math.atan2(vFrontR, Math.abs(u) + 1.5) : 0;      // + = front axle sliding right
    const assist = opt.assist ?? 0.5;
    let sIn = clamp(inp.steer, -1, 1);
    // steering further INTO an existing slide gets less authority with assist on (holding the key through a corner must not spin the car)
    if (speed > 6 && sIn * this.beta < 0) sIn *= 1 - assist * clamp(Math.abs(this.beta) / 0.55, 0, 1) * 0.75;
    let target = -sIn * lock;                                                    // steer right → negative delta (delta + = left)
    // assist = an expert's hands: point the fronts where the car is actually going and catch the rotation
    if (u > -1) target += -(align * (0.55 + 0.5 * assist) + this.r * (S.assistDamp ?? 0.24) * (speed > 5 ? 1 : speed / 5)) * assist;
    else target += align * assist * 0.9;
    // drift stability: past the angle limit, add opposite lock and ease the power so a held slide never just spins
    // (fades in with speed, so slow donuts and burnouts stay free)
    const bLim = S.driftLimit ?? 0.62, over = u > 0 ? Math.max(0, Math.abs(this.beta) - bLim) * clamp((speed - 9) / 7, 0, 1) : 0;
    if (over > 0) target += -Math.sign(this.beta) * over * 1.6 * assist;
    this.powerCut = 1 - clamp(over / 0.4, 0, 1) * 0.9 * Math.min(1, assist * 1.4);
    target = clamp(target, -S.steerLock, S.steerLock);
    const rate = (opt.steerRate || 5.5) * (1 + assist * 0.6);
    this.steer += clamp(target - this.steer, -rate * dt, rate * dt);
    const cd = Math.cos(this.steer), sd = Math.sin(this.steer);

    // ---- loads
    const m = S.mass, hcg = S.cgH, L = S.wheelbase, W = S.track;
    const down = 0.5 * 1.2 * S.clA * speed * speed;
    const longT = m * this.axF * hcg / L;
    const latTot = m * this.ayF * hcg / W;                 // + ay (to the right) loads the LEFT wheels
    const Wf = m * G * S.frontBias + down * S.aeroBal, Wr = m * G * (1 - S.frontBias) + down * (1 - S.aeroBal);
    const Fz = this.Fz;
    Fz[0] = Math.max(0, (Wf - longT) / 2 + latTot * S.rollF); Fz[1] = Math.max(0, (Wf - longT) / 2 - latTot * S.rollF);
    Fz[2] = Math.max(0, (Wr + longT) / 2 + latTot * (1 - S.rollF)); Fz[3] = Math.max(0, (Wr + longT) / 2 - latTot * (1 - S.rollF));

    // ---- driveline
    const ratio = this.gear === -1 ? -S.reverse * S.final : this.gear === 0 ? 0 : S.gears[this.gear - 1] * S.final;
    this.shiftT -= dt;
    const kicking = !!inp.clutch || this.shiftT > 0 || ratio === 0;
    const wheelRpm = Math.abs(this.wRear * ratio) * 60 / TAU;
    let engRpm, driveT = 0;
    if (kicking) {
      // clutch open: the engine revs freely
      const tgt = S.idle + (S.redline * 1.02 - S.idle) * this.throttle;
      this.engineFree += (tgt - this.engineFree) * Math.min(1, dt * (this.throttle > 0.1 ? 7 : 3));
      engRpm = this.engineFree; this.clutch = 0;
    } else {
      if (this.clutch < 1) {
        // re-engaging: dumped revs hit the driveline as a torque kick
        this.clutch = Math.min(1, this.clutch + dt * 7);
        this.kick = Math.max(0, this.engineFree - wheelRpm) / S.redline;
        this.engineFree += (wheelRpm - this.engineFree) * Math.min(1, dt * 9);
      } else { this.kick *= Math.exp(-dt * 8); this.engineFree = Math.max(wheelRpm, S.idle); }
      const launch = S.idle + (S.launchRpm - S.idle) * this.throttle;
      engRpm = Math.max(wheelRpm, speed < 9 && Math.abs(this.gear) === 1 ? launch : S.idle);
    }
    // rev limiter with hysteresis
    if (engRpm >= S.redline) { this.limiter = true; this.limT = 0.06; } else if (this.limiter) { this.limT -= dt; if (this.limT <= 0 && engRpm < S.redline - 180) this.limiter = false; }
    // turbo boost lags behind throttle and revs
    if (S.turbo) { const tb = this.throttle * clamp((engRpm / S.redline - 0.28) / 0.3, 0, 1); this.boost += (tb - this.boost) * Math.min(1, dt * (tb > this.boost ? S.spool : 6)); } else this.boost = this.throttle;
    const boostMul = S.turbo ? 0.55 + 0.45 * this.boost : 1;
    let engT = this.limiter ? 0 : this.torqueAt(engRpm) * this.throttle * boostMul * (this.powerCut ?? 1);
    const engBrake = engRpm > S.idle + 250 ? (0.06 + 0.1 * engRpm / S.redline) * S.torqueNm * (1 - this.throttle) : 0;
    if (!kicking) driveT = (engT - engBrake + this.kick * S.torqueNm * 2.2 * this.clutch) * ratio * 0.9;
    this.rpm += (clamp(engRpm, S.idle * 0.9, S.redline * 1.02) - this.rpm) * Math.min(1, dt * 30);
    // shifting: decided on ROAD speed (not wheel speed), so wheelspin never short-shifts the box
    if (opt.auto && !reverse && this.gear >= 1) {
      const roadRpm = (g) => Math.abs(u) / wR * S.gears[g - 1] * S.final * 60 / TAU;
      this.limHold = this.limiter ? (this.limHold || 0) + dt : 0;
      if (this.shiftT <= -0.25) {
        const here = roadRpm(this.gear);
        if (this.gear < S.gears.length && (here > S.redline * 0.9 || (this.limHold > 0.45 && roadRpm(this.gear + 1) > S.redline * 0.52))) this.shift(1);
        else if (this.gear > 1 && roadRpm(this.gear - 1) < S.redline * (this.throttle > 0.6 ? 0.8 : 0.62) && wheelRpm < S.redline * 0.7) this.shift(-1);
      }
    } else if (!opt.auto) { if (inp.shiftUp) this.shift(1); if (inp.shiftDown) this.shift(-1); }
    const rearSplit = S.drivetrain === 'AWD' ? S.rearSplit : 1;

    // ---- tyres
    const brakeF = this.brake * S.brakeForce;                      // total brake force (N) at full pedal
    let Ff = 0, Fr = 0, tau = 0, rearFx = 0;
    const slideK = S.tyreSlide;
    for (let i = 0; i < 4; i++) {
      const pf = this.wp[i][0], pr = this.wp[i][1], front = i < 2;
      const uw = u + this.r * pr, vw = vl - this.r * pf;           // contact velocity (forward, right) in car frame
      const c = front ? cd : 1, s = front ? sd : 0;
      const vxw = uw * c - vw * s, vyw = uw * s + vw * c;          // in the wheel's own frame
      const mu = (front ? S.muF : S.muR) * this.wheelGrip[i] * (1 - S.loadSens * (Fz[i] / (m * G * 0.25) - 1));
      const cap = Math.max(0, mu * Fz[i]);
      const den = Math.max(Math.abs(vxw), 2.2);
      const syn = (vyw / den) / S.slipPeakA;
      let Fxw, Fyw, sl;
      if (front) {
        // non-driven (or part-driven) front: longitudinal force is commanded, lateral takes what is left of the circle
        let cmd = -Math.sign(vxw) * brakeF * S.brakeBias * 0.5 * (Math.abs(vxw) < 0.4 ? Math.abs(vxw) / 0.4 : 1);
        if (rearSplit < 1) cmd += driveT * (1 - rearSplit) * 0.5 / wR;
        Fxw = clamp(cmd, -cap, cap);
        const lat = Math.sqrt(Math.max(0, cap * cap - Fxw * Fxw));
        const a = Math.abs(syn);
        Fyw = -Math.sign(syn) * lat * tyreCurve(a, slideK);
        sl = a; this.spin[i] = vxw / wR; this.wFront[i] = this.spin[i];
        this.slipV[i] = Math.abs(vyw) * (a > 0.9 ? 1 : a) + (Math.abs(Fxw) >= cap * 0.98 ? Math.abs(vxw) * 0.5 : 0);
      } else {
        const sxn = ((this.wRear * wR - vxw) / den) / S.slipPeakK;
        sl = Math.hypot(sxn, syn);
        const F = cap * tyreCurve(sl, slideK);
        if (sl > 1e-5) { Fxw = F * sxn / sl; Fyw = -F * syn / sl; } else { Fxw = 0; Fyw = 0; }
        rearFx += Fxw; this.spin[i] = this.wRear;
        this.slipV[i] = Math.hypot(this.wRear * wR - vxw, vyw);
      }
      this.slip[i] = sl;
      const fF = Fxw * c + Fyw * s, fR = -Fxw * s + Fyw * c;
      Ff += fF; Fr += fR; tau += pr * fF - pf * fR;
    }

    // ---- rear axle rotation (locked diff: one shaft), two sub-steps for stiffness
    {
      const I = 2 * this.Iw + (kicking ? 0 : this.Ieng * ratio * ratio);
      const Tb = brakeF * (1 - S.brakeBias) * wR + this.handbrake * S.handbrakeT;
      const Tdrive = driveT * rearSplit;
      let w = this.wRear;
      for (let k = 0; k < 2; k++) {
        const hdt = dt * 0.5;
        let wn = w + (Tdrive - rearFx * wR) / I * hdt;
        const db = Tb / I * hdt;                                    // brakes can stop the shaft but never reverse it
        if (Math.abs(wn) <= db) wn = 0; else wn -= Math.sign(wn) * db;
        w = wn;
      }
      const wMax = S.redline * 1.03 * TAU / 60 / Math.max(Math.abs(ratio), 0.01);
      this.wRear = ratio !== 0 && !kicking ? clamp(w, -wMax, wMax) : w;
    }

    // ---- body
    const drag = 0.5 * 1.2 * S.cdA * speed;
    const roll = S.crr * m * G * (speed > 0.3 ? 1 : speed / 0.3);
    const dirU = speed > 0.01 ? u / speed : 0, dirV = speed > 0.01 ? vl / speed : 0;
    let aF = (Ff - (drag * speed + roll) * dirU) / m, aR = (Fr - (drag * speed + roll) * dirV) / m;
    // slope: gravity along the surface
    const n = this.normal || (this.normal = [0, 1, 0]);
    const gx = -G * n[0], gz = -G * n[2];
    const ax = aF * fx + aR * rx + gx, az = aF * fz + aR * rz + gz;
    this.vx += ax * dt; this.vz += az * dt;
    this.r += tau / this.Iz * dt;
    this.r *= 1 - Math.min(0.5, dt * 0.25);                          // a little aerodynamic/scrub yaw damping
    this.x += this.vx * dt; this.z += this.vz * dt; this.h += this.r * dt;
    // creep to a halt
    if (speed < 0.35 && this.throttle < 0.05 && (this.brake > 0.1 || this.handbrake > 0.3 || true) && Math.abs(driveT) < 30) { this.vx *= 1 - Math.min(1, dt * 6); this.vz *= 1 - Math.min(1, dt * 6); this.r *= 1 - Math.min(1, dt * 6); }
    const k = Math.min(1, dt * 14);
    this.axF += (aF - this.axF) * k; this.ayF += (aR - this.ayF) * k;
    this.beta = speed > 3 ? Math.atan2(vl, Math.abs(u)) : 0;        // body slip angle: + = sliding to the right
  }

  shift(d) {
    const g = clamp(this.gear + d, this.S.manualNeutral ? 0 : 1, this.S.gears.length);
    if (g === this.gear) return;
    this.gear = g; this.shiftT = this.S.shiftTime; this.engineFree = this.rpm;
    this.events.shift && this.events.shift(d);
  }

  // car outline corners in world space → out[8] (x,z pairs: FL, FR, RR, RL)
  corners(out) {
    const S = this.S, hl = S.length / 2, hw = S.width / 2, c0 = (this.lf - this.lr) / 2;
    const sh = Math.sin(this.h), ch = Math.cos(this.h);
    const P = [[c0 + hl, -hw], [c0 + hl, hw], [c0 - hl, hw], [c0 - hl, -hw]];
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
