// [hd] Drift driver bot + input-device models. No imports, no DOM: runs in Node (dev/driftrig.mjs) and in the page.
//
// In the page (after `const W = (await import('/dev/wave.js')).W; await W.ready();`):
//   const B = await import('/dev/driftbot.js');
//   B.run(W, 20, { skill: 'expert', device: 'ideal' })      // drive the loaded map for 20 s of game time; returns a summary
//   const bot = B.make(W, { skill: 'decent' }); W.drive(8, bot);   // or hand the driver function to W.drive yourself
//
// The bot drives the way a person does: it looks down the road, picks a slide direction for the next corner, starts the slide
// with the handbrake (or a clutch kick / weight flick), then holds the angle with countersteer and throttle, and swings the car
// through direction changes. It only uses what a driver can see or feel: speed, slip angle, yaw rate, where the road goes and
// where the front wheels point. It never reads tire forces and never writes vehicle state.
//
// Skill presets change target angle, pace, reaction delay, how late it reacts to the next corner, and input noise.
// Device models pass the bot's wishes through what the hardware can express: `keys` (binary steer, throttle, brake through the
// game's own keyboard ramp), `tilt` (30 Hz samples, lag, sensor noise, analog pedals), `pad` (stick dead zone + curve), `ideal`.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DEG = Math.PI / 180, G = 9.81;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// angle = slide angle it aims for (deg); pace = fraction of the corner speed it dares; delay = reaction time (s);
// noise = steering wobble; look = how far ahead it reads the road (s); tech = how it starts a slide; assist = the game setting it plays on
export const SKILLS = {
  naive: { naive: true, assist: 0.65, pace: 0.72 },        // NaiveKeys below: arrow keys, no technique
  beginner: { angle: 24, pace: 0.8, delay: 0.22, noise: 0.07, look: 0.75, tech: 'handbrake', assist: 0.9, feather: 0.6, link: false },
  decent: { angle: 35, pace: 0.92, delay: 0.13, noise: 0.035, look: 0.95, tech: 'handbrake', assist: 0.65, feather: 0.85, link: true },
  expert: { angle: 38, pace: 1.0, delay: 0.06, noise: 0.012, look: 1.1, tech: 'handbrake', assist: 0.3, feather: 1, link: true },
};

export class DriftBot {
  constructor(o = {}) {
    this.K = { kA: 0.7, kDd: 0.04, kS2: 12, over: 10, turnIn: 0.9, hbTo: 0.33, thrMin: 0.45, thr0: 0.8, kT: 1.6, kTd: 0.12, kp: 0.15, ki: 1.0, pred: 0.15, s0: 0.7, kV: 2, brakeG: 5.5, ...(SKILLS[o.skill] || SKILLS.decent), ...o }; this.rand = rng(o.seed || 1);
    this.reset();
  }
  reset() {
    this.mode = 'grip'; this.dir = 0; this.c = 0; this.thr = 0; this.tMode = 0; this.hbT = 0; this.q = []; this.wob = 0; this.t = 0; this.prevBeta = 0; this.dBeta = 0; this.stuckT = 0; this.revT = 0; this.sLast = null; this.sProg = 0;
    this.out = { steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
  }
  // v: Vehicle (read only). env: { curv(s), heading(s), x(s), z(s), half(s), sEnd?, project?(v) } — distance s in metres, curvature + = left
  input(v, env, dt) {
    const K = this.K, o = this.out; this.t += dt; this.tMode += dt;
    let s = v.hintS, tLat = v.t || 0, hPath;
    if (env.project) { const p = env.project(v, this); s = p.s; tLat = p.t; }
    const speed = Math.hypot(v.vx, v.vz), u = v.u, beta = v.beta, ab = Math.abs(beta);
    this.dBeta += ((beta - this.prevBeta) / dt - this.dBeta) * Math.min(1, dt * 20); this.prevBeta = beta;
    // ---- read the road ahead
    const half = env.half(s), look = Math.max(7, speed * K.look);
    const kNow = env.curv(s + 2), kNear = env.curv(s + look * 0.5), kFar = env.curv(s + look);
    let vTar = 1e9;                                                    // slowest corner inside the braking horizon sets the speed
    const horizon = 12 + speed * 2.2;
    for (let d = 0; d <= horizon; d += 4) { const vLim = this.cornerSpeed(Math.abs(env.curv(s + d)), v) * K.pace; vTar = Math.min(vTar, Math.sqrt(vLim * vLim + 2 * K.brakeG * Math.max(0, d - 3))); }
    hPath = env.headingAt ? env.headingAt(v) : env.heading(s);
    const velH = speed > 2 ? Math.atan2(v.vx, v.vz) : v.h;
    // pursuit point: where the velocity vector should be aiming
    const Ld = clamp(speed * 0.55, 6, 30);
    let aimErr;                                                         // + = the aim point is to the LEFT of where the car is travelling
    if (env.x) { const hh = env.heading(s + Ld), lt = this.lineT(env, s + Ld, env.half(s + Ld)), px = env.x(s + Ld) - Math.cos(hh) * lt, pz = env.z(s + Ld) + Math.sin(hh) * lt; aimErr = wrap(Math.atan2(px - v.x, pz - v.z) - velH); }
    else aimErr = wrap(hPath + env.curv(s) * Ld * 0.5 - velH) + Math.atan2(tLat - this.lineT(env, s, half), Ld);
    // ---- decide what we are doing
    const thrK = 1 / (K.driftR || 130);                                 // corners tighter than this get drifted
    const want = Math.abs(kNear) > thrK ? Math.sign(kNear) : Math.abs(kFar) > thrK ? Math.sign(kFar) : Math.abs(kNow) > thrK ? Math.sign(kNow) : 0;
    const spun = ab > 115 * DEG || u < -1.5;
    if (spun && speed > 2) this.set('spin');
    switch (this.mode) {
      case 'grip':
        // start the slide once the corner is coming and the speed is right for it (too fast: keep braking in a straight line first)
        if (want !== 0 && speed > 9 && this.tMode > 0.25 && (speed < vTar * 1.12 + 2.5 || Math.abs(kNow) > thrK)) { this.dir = want; this.set('init'); this.hbT = 0; }
        break;
      case 'init':
        if (ab > 17 * DEG && Math.sign(beta) === this.dir) this.set('drift');
        else if (this.tMode > 1.6) this.set(want ? 'drift' : 'grip');
        break;
      case 'drift':
        if (want !== 0 && want !== this.dir && (K.link || ab < 12 * DEG)) { this.dir = want; this.set('drift'); this.swT = this.t; }
        else if (want === 0 && Math.abs(kNow) < thrK) this.set('exit');
        else if (ab < 7 * DEG && this.tMode > 1.2 && speed > 9 && this.dir * aimErr > -0.04 && Math.sign(kNow) === this.dir && Math.abs(kNow) > thrK && Math.sign(kNear) === this.dir) { this.set('init'); this.hbT = 0; }       // lost it (and not already hugging the inside): go again
        break;
      case 'exit':
        if (want !== 0) { if (ab > 10 * DEG || !K.link) { this.dir = want; this.set(ab > 10 * DEG ? 'drift' : 'init'); this.hbT = 0; } else { this.dir = want; this.set('init'); this.hbT = 0; } }
        else if (ab < 5 * DEG && this.tMode > 0.3) this.set('grip');
        break;
      case 'spin':
        if (!spun && ab < 35 * DEG && u > 1) this.set('grip');
        break;
    }
    // ---- controls for the mode
    const lock = v.S.steerLock * (1 + (v.S.steerHigh - 1) * clamp((speed - 12) / 45, 0, 1));
    const vFrontR = v.vlat - v.r * v.lf, align = speed > 2.5 ? Math.atan2(vFrontR, Math.abs(u) + 1.5) : 0;      // what the driver sees: where the nose is sliding
    let delta = 0, thr = 0, brk = 0, hb = 0, clutch = false;                                                   // delta: wanted road-wheel angle, + = left
    const rPath = speed * env.curv(s + 3);
    if (this.mode === 'grip') {
      // grip driving: point the front tires a little off their direction of travel, toward the aim point
      delta = -align + clamp(aimErr * 0.9 - this.dBeta * 0.1, -1.1 * v.S.slipPeakA, 1.1 * v.S.slipPeakA);
      const vIn = vTar * 1.12;                                          // carry a little extra: starting the slide costs speed
      thr = speed < vIn - 1 ? 1 : speed < vIn + 1 ? 0.4 : 0.05; brk = speed > vIn + 3 ? clamp((speed - vIn - 3) / 6, 0.2, 1) : 0;
      if (ab > 6 * DEG) thr = Math.min(thr, clamp(1 - (ab - 6 * DEG) * 5, 0.1, 1));   // [real] the tail steps out while gripping: ease off (real grip, real power)
    } else if (this.mode === 'init') {
      const d = this.dir, tech = K.tech, bIn = d * (beta + this.dBeta * 0.25), tgt = this.targetAngle(v, env, s, tLat, half, speed, vTar);
      delta = -align + d * v.S.slipPeakA * K.turnIn;                   // turn in near the front tires' peak, not past it
      if (tech === 'handbrake') { if (this.tMode > 0.1 && this.hbT < 0.6 && bIn < tgt * K.hbTo) { hb = 1; this.hbT += dt; } else if (this.tMode > 0.1) this.hbT = 9; thr = 0.85; }
      else if (tech === 'clutch') { clutch = this.tMode > 0.15 && this.tMode < 0.4; thr = 1; }
      else if (tech === 'flick') { if (this.tMode < 0.3) delta = -align - d * v.S.slipPeakA * 1.2; thr = this.tMode > 0.25 && this.tMode < 0.5 ? 0 : 1; }
      else thr = 1;
      this.thrI = 0.55; this.trimI = 0;
      if (speed > vTar + 6) { thr = 0; brk = 0.5; }
    } else if (this.mode === 'drift') {
      const d = this.dir, tgt = this.targetAngle(v, env, s, tLat, half, speed, vTar) * d;
      // "point the front wheels where you want to go": the fronts aim at a point down the road (in a slide that IS the
      // countersteer), which holds the line; the throttle sets the angle through rear wheelspin (heard as revs against
      // road speed): more spin lets the tail out, less lets it bite.
      // [real] a drift is held by a modest countersteer: the fronts a little inside the direction the front axle is sliding
      // (they carry the front's share of the cornering force), trimmed on the angle and its rate; the throttle keeps the
      // rears spinning and sets the angle; the line is steered with a little of the aim on top.
      const lineE = clamp(d * aimErr, -0.6, 0.6);                      // + = running wide of the line
      const eA = Math.abs(tgt) - d * beta, bd = d * this.dBeta;      // + = want more angle
      delta = -align + d * (v.S.slipPeakA * 0.5 + clamp(eA * 0.6 - bd * 0.12, -0.25, 0.25)) + clamp(aimErr * K.kA * 0.4, -0.1, 0.1);
      const slipNow = v.wRear * v.S.wheelR - u, rDes = 0, sDes = 0;
      thr = 0.55 + eA * 2.2 - bd * 0.35 + clamp((vTar - speed) * 0.03, -0.15, 0.15);
      if (Math.sign(beta) !== d && ab > 10 * DEG) { thr = 0.12; delta += d * 0.12; }      // direction change: off the gas, let the tail swing through, help it with the wheel
      if (ab > 75 * DEG || (ab > 55 * DEG && Math.sign(beta) * this.dBeta > 0.3)) thr = 0;
      this.dbg = { tgt: tgt / DEG, wC: lineE, rDes, sDes, slipNow, aim: aimErr, vTar };
      thr = clamp(thr, 0, 1); thr = thr * K.feather + (1 - K.feather) * (thr > 0.5 ? 1 : 0.25);
      if (speed > vTar + 5) brk = 0.3;
    } else if (this.mode === 'exit') {
      delta = -align + clamp(aimErr * 0.9 - this.dBeta * 0.12, -1.1 * v.S.slipPeakA, 1.1 * v.S.slipPeakA); thr = ab > 20 * DEG ? 0.3 : ab > 8 * DEG ? 0.5 : 0.8;
      if (ab > 12 * DEG && Math.sign(beta) * this.dBeta > 0.2) thr = 0;   // [real] the slide is still growing: lift, so the rears bite
      if (speed > vTar + 3) { thr = 0; }
    } else if (this.mode === 'spin') {
      // spun: stop it, then point it down the road again
      if (speed > 3 && u < 1) { brk = 1; delta = 0; } else { const he = wrap(hPath - v.h); delta = clamp(he * 1.5, -lock, lock); thr = Math.abs(he) > 1.2 ? 0.5 : 0.7; if (speed < 1 && Math.abs(he) > 2.2) { thr = 0.55; delta = lock * Math.sign(he); } }
    }
    // stuck against something: back off for a moment
    if (speed < 0.8 && this.t > 2 && brk < 0.5) { this.stuckT += dt; if (this.stuckT > 1.2) { this.revT = 2.6; this.stuckT = 0; } } else if (speed > 2) this.stuckT = 0;
    if (this.revT > 0) { this.revT -= dt; thr = 0; brk = 1; hb = 0; delta = this.revT > 1.4 ? 0 : clamp(-wrap(hPath - v.h) * 1.2, -lock, lock); }   // back straight out first, then swing the nose round
    // ---- hands. The driver has learned what the game's steering does: with assist on, the wheels already trail the direction
    // of travel and the input is an offset from that (same formulas as Vehicle.step); raw, the input is the wheel angle itself.
    const A = clamp(env.assist ?? K.assist ?? 0.65, 0, 1);
    // the game's own input -> wheel mapping (Vehicle.steerTarget), inverted: the input that asks for the wheel angle wanted
    let cWant;
    if (v.steerTarget) { let lo = -1, hi = 1; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (v.steerTarget(m, false, A) > delta) lo = m; else hi = m; } cWant = (lo + hi) / 2; }
    else {   // (a Vehicle without steerTarget: the older mapping, wheels trailing the travel with the assist on, plain lock without)
      const cG = Math.min(1, A * 1.8), fwd = u > 0 ? 1 : 0, pkA = v.S.slipPeakA * 1.3 + 0.025, bigA = Math.max(pkA, Math.min(lock, v.S.slipPeakA * (v.S.steerBig ?? 1.5) + 0.03)), wA = Math.min(1, A * 1.6) * clamp((speed - 3) / 6, 0, 1) * fwd;
      const casterNow = fwd ? align * clamp((speed - 3) / 5, 0, 1) : 0, need = -(clamp(delta, -v.S.steerLock, v.S.steerLock) + casterNow * cG), nd = Math.abs(need);
      const give = (x) => (x * lock) * (1 - wA) + (x < 0.6 ? pkA * Math.pow(x / 0.6, 1.4) : pkA + (x - 0.6) * 2.5 * (bigA - pkA)) * wA;
      let lo = 0, hi = 1; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (give(m) < nd) lo = m; else hi = m; } cWant = Math.sign(need) * hi;
    }
    const hand = K.hand ?? clamp(0.9 / Math.max(K.delay, 0.05), 4, 14);      // how fast the hands move (full scale per second)
    this.c += clamp(cWant - this.c, -hand * dt, hand * dt);
    this.wob += (-this.wob * 4 + (this.rand() - 0.5) * 2 * K.noise * 28) * dt;
    // ---- reaction delay: everything the driver decides lands a little late
    const cmd = { steer: clamp(this.c + this.wob, -1, 1), throttle: clamp(thr, 0, 1), brake: clamp(brk, 0, 1), handbrake: hb, clutch };
    this.q.push(cmd); const lag = Math.round(K.delay / dt); const out = this.q.length > lag ? this.q.shift() : this.q[0];
    o.steer = out.steer; o.throttle = out.throttle; o.brake = out.brake; o.handbrake = out.handbrake; o.clutch = out.clutch;
    return o;
  }
  set(m) { if (this.mode !== m) { this.mode = m; this.tMode = 0; } else this.tMode = 0; }
  // speed a slide can carry round curvature k
  cornerSpeed(k, v) { const mu = Math.min(v.S.muF, v.S.muR) * (v.wheelGrip ? Math.min(v.wheelGrip[2], v.wheelGrip[3]) : 1); return Math.sqrt(0.78 * mu * G / Math.max(k, 1 / 400)); }
  // where across the road we want the car's centre (+ right): a little to the outside so the tail has room on the inside... kept near the middle
  lineT(env, s, half) { return 0; }
  // slide angle for this moment: the skill's angle, eased on fast sweepers, opened up if we are running out of road on the outside
  targetAngle(v, env, s, tLat, half, speed, vTar) {
    const K = this.K; let a = K.angle;
    a *= clamp(1.15 - speed / 90, 0.7, 1);
    const k = env.curv(s + 2), out = Math.sign(k) * tLat / Math.max(half, 1);       // + = toward the outside of the corner
    a += clamp(out, -0.8, 0.8) * 12;                                                 // wide → more angle (scrub speed, point in); tight → less
    if (speed > vTar + 2) a += Math.min(10, (speed - vTar - 2) * 1.5);
    if (speed < vTar - 1) a -= Math.min(a * 0.35, (vTar - 1 - speed) * K.kV);        // too slow for this radius: less angle, more drive
    return clamp(a, 12, 62) * DEG;
  }
}

// ------------------------------------------------------------------------------------------------ the first-evening player
// No car control theory at all: this is somebody on the arrow keys who has been told three things. Look where the road goes
// and hold the key that way. Lift or brake when it feels too fast. Tap Space while turning in to start a slide, keep the gas
// down and the key held to keep it. Everything else is left to the game's assist. If THIS gets round a map sliding, the
// default settings are doing their job. Output is keys: steer -1/0/1, throttle 0/1, brake 0/1, handbrake 0/1.
//   opts: { pace 0.7 (how fast it dares), slide true (uses the handbrake), react 0.18 s, seed }
export class NaiveKeys {
  constructor(o = {}) { this.K = { pace: 0.72, slide: true, react: 0.18, dead: 0.045, nose: 0.6, ...o }; this.rand = rng(o.seed || 3); this.reset(); }
  reset() { this.t = 0; this.key = 0; this.keyT = 0; this.hbT = 0; this.hbCd = 0; this.q = []; this.stuckT = 0; this.revT = 0; this.sProg = 0; this.out = { steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false, digital: true }; this.ks = 0; this.mode = 'keys'; this.dir = 0; }
  input(v, env, dt, keyRamp) {
    const K = this.K; this.t += dt; this.keyT -= dt; this.hbCd -= dt;
    let s = v.hintS; if (env.project) s = env.project(v, this).s;
    const speed = Math.hypot(v.vx, v.vz), ab = Math.abs(v.beta), mu = Math.min(v.S.muF, v.S.muR) * (v.wheelGrip ? Math.min(v.wheelGrip[2], v.wheelGrip[3]) : 1);
    let vTar = 1e9; for (let d = 0; d <= 14 + speed * 2.4; d += 4) { const k = Math.abs(env.curv(s + d)), vl = Math.sqrt(0.78 * mu * G / Math.max(k, 1 / 400)) * K.pace; vTar = Math.min(vTar, Math.sqrt(vl * vl + 2 * 5 * Math.max(0, d - 4))); }
    const Ld = clamp(speed * 0.7, 7, 32), hh = env.heading(s + Ld), velH = speed > 3 ? Math.atan2(v.vx, v.vz) : v.h;
    // eyes: where the road is a moment ahead, against where the car is going (and a little of where the nose points)
    const bearing = Math.atan2(env.x(s + Ld) - v.x, env.z(s + Ld) - v.z), aim = wrap(bearing - velH) * (1 - K.nose) + wrap(bearing - v.h) * K.nose, back = Math.abs(wrap(env.heading(s) - v.h)) > 1.9;
    let key = this.key, thr = 0, brk = 0, hb = 0;
    if (this.keyT <= 0) {                                               // a finger moves at most every react/2
      const want = Math.abs(aim) > K.dead * (this.key ? 0.4 : 1) ? -Math.sign(aim) : 0;      // aim + = left → key -1 (left)
      if (want !== key) { key = want; this.keyT = K.react * 0.5 + this.rand() * 0.05; }
    }
    this.key = key;
    thr = speed < vTar ? 1 : 0; brk = speed > vTar + 4 ? 1 : 0;
    // handbrake: a real corner is coming, we are turning in, the car is not sliding yet
    const kAhead = env.curv(s + speed * 0.5), tight = Math.abs(kAhead) > 1 / 140;
    if (K.slide && tight && speed > 11 && ab < 0.14 && key === -Math.sign(kAhead) && this.hbCd <= 0 && this.hbT <= 0) { this.hbT = 0.3; this.hbCd = 2.2; }
    if (this.hbT > 0) { this.hbT -= dt; hb = 1; thr = 1; brk = 0; }
    if (ab > 0.2 && speed > 8) { thr = 1; brk = speed > vTar + 9 ? 1 : 0; }          // sliding: stay on it
    if (ab > 1.2 || v.u < -1) { thr = 0; brk = 1; key = 0; }                          // spun: stop
    // facing the wrong way: creep round on full lock toward the road (what anyone does after a spin)
    if (back && speed < 9 && this.revT <= 0) { key = -Math.sign(wrap(env.heading(s) - v.h)) || 1; thr = speed < 4 ? 1 : 0; brk = 0; hb = 0; }
    if (speed < 0.8 && this.t > 2 && brk < 0.5) { this.stuckT += dt; if (this.stuckT > 1.2) { this.revT = 2.4; this.stuckT = 0; } } else if (speed > 2) this.stuckT = 0;
    if (this.revT > 0) { this.revT -= dt; thr = 0; brk = 1; hb = 0; key = this.revT > 1.2 ? 0 : Math.sign(wrap(env.heading(s) - v.h)); }
    // reaction time on everything
    this.q.push([key, thr, brk, hb]); const lag = Math.round(K.react / dt), c = this.q.length > lag ? this.q.shift() : this.q[0];
    const o = this.out; this.ks = keyRamp ? keyRamp(this.ks, c[0], dt) : this.ks + clamp(c[0] - this.ks, -9 * dt, 9 * dt);
    o.steer = this.ks; o.throttle = c[1]; o.brake = c[2]; o.handbrake = c[3]; this.dir = Math.sign(kAhead);
    return o;
  }
}

// ------------------------------------------------------------------------------------------------ input devices
// What the hardware can actually express. `mod` is the game's input module (for the real keyboard ramp), may be null.
export class Device {
  constructor(kind = 'ideal', mod = null, seed = 1) { this.kind = kind; this.mod = mod; this.rand = rng(seed + 77); this.o = { steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false }; this.ks = { steer: 0, throttle: 0, brake: 0 }; this.key = 0; this.keyT = 0; this.pw = 0; this.thrKey = 0; this.acc = 0; this.held = 0; this.lagS = 0; this.n = 0; }
  filter(i, v, dt) {
    const o = this.o; o.handbrake = i.handbrake > 0.5 ? 1 : 0; o.clutch = i.clutch;
    if (this.kind === 'ideal') { o.steer = i.steer; o.throttle = i.throttle; o.brake = i.brake; return o; }
    if (this.kind === 'keys') {
      // fingers: left / none / right, changed at most every 70 ms; the wanted amount is approximated by tapping
      this.keyT -= dt; this.pw += dt;
      if (this.keyT <= 0) {
        const cur = this.ks.steer, want = i.steer, e = want - cur; let k = 0;
        if (Math.abs(want) > 0.85) k = Math.sign(want); else if (Math.abs(e) > 0.14) k = Math.sign(e); else k = Math.abs(want) > 0.5 ? Math.sign(want) : 0;
        if (k !== this.key) { this.key = k; this.keyT = 0.07; }
      }
      // throttle: pulse-width on a ~6 Hz tap
      if (this.pw > 0.16) this.pw = 0;
      const tk = i.throttle > 0.9 ? 1 : i.throttle < 0.12 ? 0 : (this.pw / 0.16 < i.throttle ? 1 : 0);
      const bk = i.brake > 0.3 ? 1 : 0;
      if (this.mod && this.mod.shapeKeys) this.mod.shapeKeys(this.ks, this.key, tk, bk, dt, v);
      else { const rate = this.key === 0 ? 5.5 : (Math.sign(this.key) !== Math.sign(this.ks.steer) && this.ks.steer !== 0 ? 9 : 3.6); this.ks.steer += clamp(this.key - this.ks.steer, -rate * dt, rate * dt); this.ks.throttle = tk; this.ks.brake = bk; }
      o.steer = this.ks.steer; o.throttle = this.ks.throttle; o.brake = this.ks.brake; o.digital = true; return o;
    }
    if (this.kind === 'tilt') {
      // phone: the hand lags a little, the sensor is sampled at ~30 Hz with noise, and the link adds a frame or two
      this.lagS += (i.steer - this.lagS) * Math.min(1, dt / 0.06);
      this.acc += dt; if (this.acc >= 1 / 30) { this.acc = 0; this.held = clamp(this.lagS + (this.rand() - 0.5) * 0.09, -1, 1); this.heldT = Math.round(i.throttle * 20) / 20; this.heldB = Math.round(i.brake * 20) / 20; }
      let st = this.held, th = this.heldT ?? 0, br = this.heldB ?? 0;
      if (this.mod && this.mod.tiltFilter) st = this.mod.tiltCurve(this.mod.tiltFilter(this.tf || (this.tf = {}), st, dt));
      o.steer = st; o.throttle = th; o.brake = br; return o;
    }
    if (this.kind === 'pad') {
      // a thumb: coarse (about 5% steps of stick travel) and a little noisy, through the game's stick curve
      const raw = clamp(Math.round(i.steer * 20) / 20 + (this.rand() - 0.5) * 0.05, -1, 1); const st = this.mod && this.mod.padCurve ? this.mod.padCurve(raw) : raw;
      o.steer = clamp(st, -1, 1); o.throttle = i.throttle; o.brake = i.brake; return o;
    }
    return o;
  }
}

// a figure-eight laid on an open pad (two circles of radius R side by side): gives the bot something to drift round on THE LOT
export function figure8(road, track, R = 24) {
  const s0 = road.sStart + 60, cx = track.x(s0), cz = track.z(s0), h0 = track.heading(s0);
  // path: left circle then right circle, each one full turn, joined at the centre (cx, cz) heading h0
  const per = 2 * Math.PI * R, total = per * 2;
  const pos = (s) => { s = ((s % total) + total) % total; const left = s < per, a = (left ? s : s - per) / R, d = left ? 1 : -1;
    // circle centre is R to the left (d=1) or right (d=-1) of the start pose; left = (cos h, -sin h)
    const ox = cx + Math.cos(h0) * R * d, oz = cz - Math.sin(h0) * R * d, hh = h0 + d * a;
    return { x: ox - Math.cos(hh) * R * d, z: oz + Math.sin(hh) * R * d, h: hh, k: d / R }; };
  const env = { half: () => 10, free: true, total, curv: (s) => pos(s).k, heading: (s) => pos(s).h, x: (s) => pos(s).x, z: (s) => pos(s).z,
    project(v, bot) { let best = 1e9, bs = bot.sProg; for (let d = -4; d <= 14; d += 0.5) { const p = pos(bot.sProg + d), e = (p.x - v.x) ** 2 + (p.z - v.z) ** 2; if (e < best) { best = e; bs = bot.sProg + d; } } bot.sProg = bs; const p = pos(bs); return { s: bs, t: (v.x - p.x) * -Math.cos(p.h) + (v.z - p.z) * Math.sin(p.h) }; } };
  return env;
}

// ------------------------------------------------------------------------------------------------ browser glue
export function envOf(g) { const tr = g.level.track, road = g.level.road; return g.run && g.run.free ? figure8(road, tr) : { half: (s) => tr.val('rw', s), curv: (s) => tr.curvature(s), heading: (s) => tr.heading(s), x: (s) => tr.x(s), z: (s) => tr.z(s), sEnd: road.sFinish }; }
export function make(W, o = {}) { const g = W.g, env = envOf(g), bot = new DriftBot(o), dev = new Device(o.device || 'ideal', o.mod || null, o.seed || 1); const fn = (i, v) => dev.filter(bot.input(v, env, 1 / 60), v, 1 / 60); fn.bot = bot; return fn; }
export function run(W, secs, o = {}) { const g = W.g; W.play(); if (o.assist != null) g.settings.steerAssist = o.assist; const fn = (run._fn && !o.fresh) ? run._fn : (run._fn = make(W, o)); const r = W.drive(secs, fn), sc = g.scoring; return { ...r, mode: fn.bot.mode, state: g.state, score: sc.score, chain: Math.round(sc.chain), mult: sc.mult, hits: sc.stats.hits, links: sc.stats.links, drifts: sc.stats.drifts }; }
