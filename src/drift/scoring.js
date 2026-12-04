// Drift scoring: angle × speed builds a chain; linked corners, distance held sideways and wall taps raise the
// multiplier; a clean exit banks it. Crash, spin, leave the road or grind a wall and the chain is gone.
//
// What it is built to reward: carrying speed sideways THROUGH corners. What it is built not to reward (each of these
// was a real exploit, measured with `node dev/driftrig.mjs exploit`):
//   - donuts on the spot: points scale with speed (nothing below 25 km/h), the multiplier grows with how far the slide
//     TURNS THE CAR'S COURSE (not with time), and circling inside a small patch goes stale after the first lap. The first
//     two donuts in a spot pay a flat style bonus and that is all;
//   - weaving down a straight: a direction change only counts as a LINK (multiplier) when both slides really turned
//     the car's course; a wiggle on a straight is a "SWITCH" with a small flat bonus, a weave never builds the
//     multiplier, and straight-line sliding scores under half;
//   - leaning on a wall: a WALL TAP needs the tail, real angle and speed, pays less each time in one chain, needs fresh
//     road between taps, and staying in contact is a WALL GRIND that loses the chain;
//   - hard cornering without sliding: the slide has to be past the tires' grip angle.
//
// Endless / looping maps: call lap() each time the car crosses the line. The chain carries across the line untouched;
// stats.laps, stats.lapScores and stats.bestLap record each lap's banked points, and `targets.per === 'lap'` makes the
// medals judge the best lap instead of the session total.
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const MIN_ANGLE = 14 * DEG, MIN_SPEED = 7, MAX_MULT = 10, MULT_TURN = 50 * DEG, TURN_FREE = 12 * DEG, BANK_DELAY = 0.8;   // [bank] a clean exit banks after 0.8 s (was 1.9, then 1.1), closer to other drift games

export class Scoring {
  constructor() { this.events = []; this.reset(); }
  reset() {
    this.score = 0; this.chain = 0; this.mult = 1; this.chainT = 0; this.drifting = false; this.angle = 0; this.grade = '';
    this.dir = 0; this.driftTime = 0; this.multD = 0; this.offT = 0; this.wallT = 0; this.wallCd = 0; this.linkCd = 0;
    this.slideT = 0; this.slidePeak = 0; this.slideTurn = 0; this.prev = null; this.pend = null; this.course = null;
    this.yawAcc = 0; this.ax = 0; this.az = 0; this.anchored = false; this.donuts = 0; this.stale = 1; this.switches = 0;
    this.taps = 0; this.tapX = 0; this.tapZ = 0; this.contactT = 0; this.lapMark = 0;
    this.maxS = null; this.lastS = null; this.sOff = 0; this.prog = 1;   // [prog] new ground only (see update)
    this.stats = { longestChain: 0, bestAngle: 0, topSpeed: 0, hits: 0, drifts: 0, links: 0, wallTaps: 0, time: 0, driftDist: 0, laps: 0, lapScores: [], bestLap: 0 };
    this.events.length = 0;
  }
  push(text, kind) { this.events.push({ text, kind }); }
  endChain() { this.chain = 0; this.mult = 1; this.driftTime = 0; this.multD = 0; this.dir = 0; this.grade = ''; this.prev = null; this.pend = null; this.slideT = 0; this.slidePeak = 0; this.slideTurn = 0; this.taps = 0; this.switches = 0; this.contactT = 0; }
  bank() {
    if (this.chain < 1) { this.endChain(); return; }
    const pts = Math.round(this.chain);
    this.score += pts; if (pts > this.stats.longestChain) this.stats.longestChain = pts;
    this.push('+' + pts.toLocaleString('en-US') + ' BANKED', 'bank');
    this.endChain();
  }
  lose(reason) {
    if (this.chain > 40) this.push(reason || 'CHAIN LOST', 'fail');
    this.endChain(); this.chainT = 0; this.drifting = false;
  }
  addMult(text) { if (this.mult < MAX_MULT) { this.mult++; this.push((text ? text + '  ' : '') + 'x' + this.mult, 'link'); } else if (text) this.push(text, 'link'); }
  // v: Vehicle, ctx: { onRoad (wheels on tarmac, 0..4), impact (m/s this step), wallDist (m, rear corner to barrier), active }
  update(dt, v, ctx) {
    const S = this.stats; S.time += dt;
    // [prog] points only for NEW ground: the slide must carry the car further along the track than it has been this run.
    // Donuts in one spot, going back up the road to redo a corner, or respawning behind: nothing scores until the car is
    // past its furthest point again. prog 0..1 = how much of this step's travel was new track (smoothed).
    if (ctx.s != null && isFinite(ctx.s)) {
      const L = ctx.lapLen || 0;
      if (this.lastS != null && L > 0) { const d = ctx.s - this.lastS; if (d < -L / 2) this.sOff += L; else if (d > L / 2) this.sOff -= L; }
      this.lastS = ctx.s; const us = ctx.s + this.sOff;
      if (this.maxS == null) this.maxS = us;
      const fresh = Math.max(0, us - this.maxS); if (us > this.maxS) this.maxS = us;
      const g = clamp(fresh / Math.max(0.02, v.speed * dt * 0.55), 0, 1);
      this.prog += (g - this.prog) * Math.min(1, dt * 6);
    }
    const speed = v.speed, beta = v.beta, ab = Math.abs(beta);
    if (ctx.dock && !this.onDock) this.push('DOCK x2', 'link'); this.onDock = !!ctx.dock;   // [isl5]
    if (speed * 3.6 > S.topSpeed) S.topSpeed = speed * 3.6;
    this.angle = beta / DEG;
    this.wallCd -= dt; this.linkCd -= dt;
    // how fast the car's direction of travel is turning (0 on a straight, whatever the nose is doing)
    const crs = speed > 3 ? Math.atan2(v.vx, v.vz) : null;
    const dCourse = crs !== null && this.course !== null ? wrap(crs - this.course) : 0; this.course = crs;
    // donut watch: yaw wound up inside a small patch of ground
    if (!this.anchored) { this.ax = v.x; this.az = v.z; this.anchored = true; }
    const far = Math.hypot(v.x - this.ax, v.z - this.az);
    if (far > 45) { this.ax = v.x; this.az = v.z; this.yawAcc = 0; this.donuts = 0; this.stale = 1; }
    this.yawAcc += v.r * dt;
    if (Math.abs(this.yawAcc) > Math.PI * 2) { this.yawAcc = 0; this.donuts++; this.stale = this.donuts > 1 ? Math.max(0.12, Math.pow(0.5, this.donuts - 1)) : 1; /* [prog] donuts pay nothing (they never cover new ground) */ }
    // ---- walls
    if (ctx.impact > 0.6) {
      this.contactT += dt * 3;
      if (ctx.impact > 3.2) { S.hits++; this.lose('CRASH · CHAIN LOST'); }
      else if (this.drifting && this.wallCd <= 0) {
        this.wallCd = 1.0;
        const rear = ctx.wallDist < 0.2, fresh = Math.hypot(v.x - this.tapX, v.z - this.tapZ) > 30 || this.taps === 0;
        if (rear && fresh && ab > 20 * DEG && speed > 11) {
          this.taps++; S.wallTaps++; this.tapX = v.x; this.tapZ = v.z;
          const b = this.prog > 0.5 ? Math.round(350 / this.taps) * Math.min(this.mult, 4) : 0; this.chain += b;
          this.push('WALL TAP +' + b, 'wall'); if (this.taps === 1) this.addMult();
        }
      }
    } else this.contactT = Math.max(0, this.contactT - dt);
    if (this.contactT > 1.1 && this.chain > 0) { this.contactT = 0; this.lose('WALL GRIND · CHAIN LOST'); }
    // ---- is this a drift
    const sliding = (v.slip[2] > 0.95 || v.slip[3] > 0.95);
    const drifting = ctx.active && speed > MIN_SPEED && ab > MIN_ANGLE && ab < 105 * DEG && sliding && ctx.onRoad >= 2 && v.u > 1.2;
    if (drifting) {
      const d = Math.sign(beta);
      if (!this.drifting) { S.drifts++; if (this.chainT <= 0) this.mult = 1; }
      if (d !== this.dir) {
        // a new slide direction: remember the one that just ended; it becomes a LINK once this one is established
        if (this.dir !== 0 && this.slideT > 0.5 && this.slidePeak > 20 * DEG) this.prev = { turn: Math.abs(this.slideTurn), peak: this.slidePeak }; else if (this.dir !== 0) this.prev = null;
        this.pend = this.prev ? { t: 0 } : null;
        this.dir = d; this.slideT = 0; this.slidePeak = 0; this.slideTurn = 0;
      }
      this.slideT += dt; if (ab > this.slidePeak) this.slidePeak = ab; this.slideTurn += dCourse;
      // LINK: the slide before turned the course by a real corner's worth, and this one is doing the same the other way.
      // Decided once this slide has turned 15 degrees, or after 1.3 s of it going nowhere (then it was only a SWITCH).
      const turned = this.slideTurn * this.dir;
      if (this.pend && this.slideT > 0.45 && this.slidePeak > 18 * DEG && this.linkCd <= 0 && (turned > 15 * DEG || this.slideT > 1.3 || this.prev.turn < 20 * DEG)) {
        const cornered = this.prev.turn >= 20 * DEG && turned > 15 * DEG;
        if (cornered) { S.links++; this.linkCd = 1.2; this.switches = 0; this.addMult('LINK'); }
        else { this.switches++; this.linkCd = 1.2; const b = this.prog > 0.5 ? Math.round(120 / this.switches) : 0; if (b >= 30) { this.chain += b; this.push('SWITCH +' + b, 'clip'); } }
        this.pend = null; this.prev = null;
      }
      this.driftTime += dt;
      // multiplier: every MULT_TURN of corner carried sideways. Each slide's first TURN_FREE of course change is free
      // (a weave never gets past it), so only real corners count, and it cannot be farmed standing still
      S.driftDist += speed * dt;
      const tn = Math.abs(this.slideTurn) - TURN_FREE;
      if (tn > 0 && Math.abs(dCourse) > 0 && Math.sign(dCourse) === Math.sign(this.slideTurn)) { this.multD += Math.min(Math.abs(dCourse), tn) * this.stale * this.prog; if (this.multD > MULT_TURN) { this.multD -= MULT_TURN; this.addMult(); } }
      const a0 = (ab - MIN_ANGLE) / (35 * DEG - MIN_ANGLE);
      const angF = ab < 35 * DEG ? 0.3 + 0.7 * a0 : ab < 62 * DEG ? 1 + 0.3 * (ab - 35 * DEG) / (27 * DEG) : Math.max(0.3, 1.3 - (ab - 62 * DEG) / (40 * DEG));
      // sliding through a corner is the point: a straight-line slide (course not turning) scores 45%
      this.turnF = (this.turnF ?? 0) + (clamp(Math.abs(dCourse) / dt / 0.14, 0, 1) - (this.turnF ?? 0)) * Math.min(1, dt * 4); const cornerF = 0.45 + 0.55 * this.turnF;
      let rate = speed * 6.4 * angF * cornerF * this.stale * this.prog;
      if (ctx.wallDist < 1.1 && speed > 11 && ab > 20 * DEG) { rate *= 1.5; this.wallT += dt; if (this.wallT > 0.7 && this.wallCd <= 0) { this.wallCd = 2.5; this.push('WALL RIDE', 'wall'); } } else this.wallT = 0;
      if (ctx.dock) rate *= 2;   // [isl5] DOCK x2: drifting on a timber deck (Volcano Island's trestles) pays double (rate carries prog: new ground only)
      this.chain += rate * this.mult * dt;
      this.chainT = 1;
      if (ab / DEG > S.bestAngle) S.bestAngle = ab / DEG;
      this.grade = ab > 48 * DEG && speed > 22 ? 'INSANE' : ab > 32 * DEG && speed > 16 ? 'GREAT' : ab > 20 * DEG ? 'GOOD' : '';
      if (ctx.dock) this.grade = (this.grade ? this.grade + ' · ' : '') + 'DOCK x2';
    } else {
      this.grade = ctx.dock ? 'DOCK x2' : '';
      if (this.chain > 0) { this.chainT -= dt / BANK_DELAY; if (this.chainT <= 0) this.bank(); }
    }
    this.drifting = drifting;
    // ---- failures
    if (this.chain > 0) {
      if (ab > 115 * DEG && speed > 6) this.lose('SPIN · CHAIN LOST');
      if (ctx.onRoad === 0) { this.offT += dt; if (this.offT > 0.7) this.lose('OFF ROAD · CHAIN LOST'); } else this.offT = 0;
    }
  }
  // crossing the start/finish line of a looping map. Nothing about the live chain changes.
  lap() {
    const S = this.stats, pts = this.score - this.lapMark; this.lapMark = this.score;
    S.laps++; S.lapScores.push(pts); if (pts > S.bestLap) S.bestLap = pts;
    this.push('LAP ' + S.laps + '  +' + pts.toLocaleString('en-US'), 'bank');
    return { lap: S.laps, lapScore: pts, bestLap: S.bestLap, total: this.score };
  }
  finish() { if (this.chain > 0) this.bank(); const S = this.stats; if (S.laps > 0) { const pts = this.score - this.lapMark; if (pts > S.bestLap && S.laps === 0) S.bestLap = pts; } return this.score; }
  // medals: targets { bronze, silver, gold, per?: 'lap' }
  stars(targets) { const v = targets.per === 'lap' ? Math.max(this.stats.bestLap, this.stats.laps ? 0 : this.score) : this.score; return v >= targets.gold ? 3 : v >= targets.silver ? 2 : v >= targets.bronze ? 1 : 0; }
}
