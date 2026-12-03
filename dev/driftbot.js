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
  beginner: { angle: 24, pace: 0.8, delay: 0.22, noise: 0.07, look: 0.75, tech: 'handbrake', assist: 0.9, feather: 0.6, link: false },
  decent: { angle: 35, pace: 0.92, delay: 0.13, noise: 0.035, look: 0.95, tech: 'handbrake', assist: 0.65, feather: 0.85, link: true },
  expert: { angle: 46, pace: 1.0, delay: 0.06, noise: 0.012, look: 1.1, tech: 'handbrake', assist: 0.3, feather: 1, link: true },
};

export class DriftBot {
  constructor(o = {}) {
    this.K = { kB: 1.5, kD: 0.4, kS: 3, kp: 0.15, ki: 1.0, pred: 0.12, s0: 0.7, kL: 4, kLd: 0, kI: 0.2, kV: 2, ...(SKILLS[o.skill] || SKILLS.decent), ...o }; this.rand = rng(o.seed || 1);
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
    for (let d = 0; d <= horizon; d += 4) { const vLim = this.cornerSpeed(Math.abs(env.curv(s + d)), v) * K.pace; vTar = Math.min(vTar, Math.sqrt(vLim * vLim + 2 * 6.0 * Math.max(0, d - 3))); }
    hPath = env.headingAt ? env.headingAt(v) : env.heading(s);
    const velH = speed > 2 ? Math.atan2(v.vx, v.vz) : v.h;
    // pursuit point: where the velocity vector should be aiming
    const Ld = clamp(speed * 0.55, 6, 30);
    let aimErr;                                                         // + = the aim point is to the LEFT of where the car is travelling
    if (env.x) { const hh = env.heading(s + Ld), lt = this.lineT(env, s + Ld, env.half(s + Ld)), px = env.x(s + Ld) - Math.cos(hh) * lt, pz = env.z(s + Ld) + Math.sin(hh) * lt; aimErr = wrap(Math.atan2(px - v.x, pz - v.z) - velH); }
    else aimErr = wrap(hPath + env.curv(s) * Ld * 0.5 - velH) + Math.atan2(tLat - this.lineT(env, s, half), Ld);
    // ---- decide what we are doing
    const thrK = 1 / 85;                                                // corners tighter than 85 m get drifted
    const want = Math.abs(kNear) > thrK ? Math.sign(kNear) : Math.abs(kFar) > thrK ? Math.sign(kFar) : Math.abs(kNow) > thrK ? Math.sign(kNow) : 0;
    const spun = ab > 115 * DEG || u < -1.5;
    if (spun && speed > 2) this.set('spin');
    switch (this.mode) {
      case 'grip':
        if (want !== 0 && speed > 9 && this.tMode > 0.25) { this.dir = want; this.set('init'); this.hbT = 0; }
        break;
      case 'init':
        if (ab > 17 * DEG && Math.sign(beta) === this.dir) this.set('drift');
        else if (this.tMode > 1.6) this.set(want ? 'drift' : 'grip');
        break;
      case 'drift':
        if (want !== 0 && want !== this.dir && (K.link || ab < 12 * DEG)) { this.dir = want; this.set('drift'); this.swT = this.t; }
        else if (want === 0 && Math.abs(kNow) < thrK) this.set('exit');
        else if (ab < 7 * DEG && this.tMode > 1.2 && speed > 9) { this.set('init'); this.hbT = 0; }       // lost it: go again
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
      delta = aimErr * 1.9 - v.r * 0.05 - beta * 0.6;
      thr = speed < vTar - 1 ? 1 : speed < vTar + 1 ? 0.35 : 0; brk = speed > vTar + 3 ? clamp((speed - vTar - 3) / 6, 0.2, 1) : 0;
    } else if (this.mode === 'init') {
      const d = this.dir, tech = K.tech, bIn = d * (beta + this.dBeta * 0.25), tgt = this.targetAngle(v, env, s, tLat, half, speed, vTar);
      delta = -align + d * (v.S.slipPeakA * 1.25 + 0.02);              // turn in on the front tires' peak, not past it
      if (tech === 'handbrake') { if (this.tMode > 0.1 && this.hbT < 0.6 && bIn < tgt * 0.4) { hb = 1; this.hbT += dt; } else if (this.tMode > 0.1) this.hbT = 9; thr = 0.85; }
      else if (tech === 'clutch') { clutch = this.tMode > 0.15 && this.tMode < 0.4; thr = 1; }
      else if (tech === 'flick') { if (this.tMode < 0.3) delta = -align - d * v.S.slipPeakA * 1.2; thr = this.tMode > 0.25 && this.tMode < 0.5 ? 0 : 1; }
      else thr = 1;
      this.thrI = 0.55; this.trimI = 0;
      if (speed > vTar + 6) { thr = 0; brk = 0.5; }
    } else if (this.mode === 'drift') {
      const d = this.dir, tgt = this.targetAngle(v, env, s, tLat, half, speed, vTar) * d;
      // a slide's cornering force is pinned near the limit, so its radius is set by speed: the line is steered with the
      // throttle (running tight → more power, running wide → less and more angle); steering and wheelspin set the angle
      const lineE = clamp(d * aimErr, -0.6, 0.6);                      // + = running wide of the line
      const wFF = speed * env.curv(s + 3 + speed * 0.25);
      const bPred = beta + this.dBeta * K.pred;
      const rDes = wFF + K.kB * (tgt - bPred), eR = rDes - v.r;
      // front wheels along the direction of travel, then trim: toward the turn to add rotation, away to catch it
      this.trimI = clamp((this.trimI || 0) + (tgt - bPred) * K.kI * dt, -0.3, 0.3);
      delta = -align + clamp(eR * K.kD + d * lineE * K.kLd + this.trimI, -0.5, 0.5) + d * 0.02;
      // throttle works the rear wheelspin (heard as revs against road speed): more spin loosens the rear, less lets it bite
      const slipNow = v.wRear * v.S.wheelR - u;
      const sDes = clamp(K.s0 * Math.max(u, 4) * Math.tan(Math.abs(tgt)) + d * eR * K.kS - lineE * K.kL, 0, 12);
      const eS = sDes - slipNow;
      this.thrI = clamp((this.thrI ?? 0.55) + eS * K.ki * dt, 0.25, 1);
      thr = this.thrI + eS * K.kp;
      if (speed < vTar - 3) thr += 0.1;
      this.dbg = { tgt: tgt / DEG, wC: lineE, rDes, sDes, slipNow, aim: aimErr, vTar };
      if (Math.sign(beta) !== d && ab > 8 * DEG) thr = Math.min(thr, this.t - (this.swT || 0) < 0.35 ? 0.1 : 0.6);   // mid-transition: breathe off, let it swing
      if (ab > 75 * DEG) thr = 0;
      thr = clamp(thr, 0, 1); thr = thr * K.feather + (1 - K.feather) * (thr > 0.5 ? 1 : 0.25);
      if (speed > vTar + 5) brk = 0.3;
    } else if (this.mode === 'exit') {
      delta = -align * 0.9 + aimErr * 1.4 - this.dBeta * 0.1; thr = ab > 20 * DEG ? 0.45 : 0.8;
      if (speed > vTar + 3) { thr = 0; }
    } else if (this.mode === 'spin') {
      // spun: stop it, then point it down the road again
      if (speed > 3 && u < 1) { brk = 1; delta = 0; } else { const he = wrap(hPath - v.h); delta = clamp(he * 1.5, -lock, lock); thr = Math.abs(he) > 1.2 ? 0.5 : 0.7; if (speed < 1 && Math.abs(he) > 2.2) { thr = 0.55; delta = lock * Math.sign(he); } }
    }
    // stuck against something: back off for a moment
    if (speed < 0.8 && (thr > 0.5 || this.revT > 0) && this.t > 2) { this.stuckT += dt; if (this.stuckT > 1.5) { this.revT = 1.6; this.stuckT = 0; } } else if (speed > 2) this.stuckT = 0;
    if (this.revT > 0) { this.revT -= dt; thr = 0; brk = 1; delta = -wrap(hPath - v.h) * 1.2; hb = 0; }
    // ---- hands: turn the wheel until the front wheels point where we want them (works with or without the game's assist)
    const err = clamp(delta, -lock, lock) - v.steer;
    let c = this.c - err / lock * Math.min(1, dt * 11);
    this.wob += (-this.wob * 4 + (this.rand() - 0.5) * 2 * K.noise * 28) * dt;
    this.c = clamp(c, -1, 1);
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
      o.steer = this.ks.steer; o.throttle = this.ks.throttle; o.brake = this.ks.brake; return o;
    }
    if (this.kind === 'tilt') {
      // phone: the hand lags a little, the sensor is sampled at ~30 Hz with noise, and the link adds a frame or two
      this.lagS += (i.steer - this.lagS) * Math.min(1, dt / 0.06);
      this.acc += dt; if (this.acc >= 1 / 30) { this.acc = 0; this.held = clamp(this.lagS + (this.rand() - 0.5) * 0.09, -1, 1); this.heldT = Math.round(i.throttle * 20) / 20; this.heldB = Math.round(i.brake * 20) / 20; }
      let st = this.held, th = this.heldT ?? 0, br = this.heldB ?? 0;
      if (this.mod && this.mod.shapeAnalog) { const r = this.mod.shapeAnalog(this.ks, st, dt, v, 'tilt'); st = r; }
      o.steer = st; o.throttle = th; o.brake = br; return o;
    }
    if (this.kind === 'pad') {
      const ax = Math.abs(i.steer) > 0.08 ? i.steer : 0; let st = Math.sign(ax) * Math.pow(Math.abs(ax), 1.6);
      // a thumb overshoots: invert the game's curve imperfectly
      st = Math.sign(i.steer) * Math.pow(Math.pow(Math.abs(i.steer), 1 / 1.6), 1.6) + (this.rand() - 0.5) * 0.04;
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
