// Drift scoring, kept simple on purpose ([score2]). While the car drifts, points count up at a steady rate set by the
// ANGLE TIER (the player never sees the math, only the drift score climbing):
//   normal   14-35 degrees   x1    (the flat rate)
//   GOOD     35-62 degrees   x1.5  (the gauge's highlighted band)
//   INSANE   62+ degrees     x2.5  (the gauge's hot band at its edge)
// Named multipliers, each announced once with a popup under the drift score: TRANSITION x2 (the slide was linked into
// one the other way: both are one drift), DOCK DRIFT x2 (Volcano Island's timber decks), DAM DRIFT x2 (Sakura's dam
// crest). They multiply each other. Named flat bonuses: WALL TAP (the tail corner kisses a wall) plus the map bonuses
// pushed from outside (LOOP BRIDGE, the switchback tiers, PERFECT / CLEAN LANDING). A clean exit banks the drift after
// BANK_DELAY; crash, spin, leave the road or grind a wall and it is gone.
//
// What it is built not to reward (each of these was a real exploit, measured with `node dev/driftrig.mjs exploit`):
//   - donuts on the spot: points scale with speed (nothing below 25 km/h), circling inside a small patch goes stale after
//     the first lap, and the new-ground rule ([prog]) pays nothing for ground already covered;
//   - weaving down a straight: TRANSITION needs both slides to really turn the car's course (a wiggle on a straight is
//     not one), it is x2 once per drift (it never stacks), and straight-line sliding scores under half;
//   - leaning on a wall: a WALL TAP needs a corner-only contact (a rear corner touching while the front on that side is
//     clear: a side-swipe of the whole flank is not one), real angle and speed, pays less each time in one drift, needs
//     fresh road between taps, and staying in contact is a WALL GRIND that loses the drift;
//   - hard cornering without sliding: the slide has to be past the tires' grip angle.
//
// Endless / looping maps: call lap() each time the car crosses the line. The chain carries across the line untouched;
// stats.laps, stats.lapScores and stats.bestLap record each lap's banked points, and `targets.per === 'lap'` makes the
// medals judge the best lap instead of the session total.
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const GOOD_ANGLE = 35, INSANE_ANGLE = 62;   // [score2] degrees: the angle tiers (the HUD gauge draws the same bands)
const TIER_X = [1, 1.5, 2.5], TIER_NAME = ['', 'GOOD', 'INSANE'];
const MIN_ANGLE = 14 * DEG, MIN_SPEED = 7, RATE = 11, BANK_DELAY = 1.0;   // [score2] points per (m/s) per second at x1; a clean exit banks after 1.0 s (was 0.8)
const TAP_PTS = 400, TAP_MAX = 6.5, CRASH = 3.2;   // [score2] a corner-only wall contact up to 6.5 m/s is a tap (a broad hit over 3.2 is a crash)

export class Scoring {
  constructor() { this.events = []; this.reset(); }
  reset() {
    this.score = 0; this.chain = 0; this.mult = 1; this.xMult = 1; this.chainT = 0; this.drifting = false; this.angle = 0; this.grade = ''; this.tier = 0;
    this.dir = 0; this.driftTime = 0; this.offT = 0; this.wallCd = 0; this.linkCd = 0; this.zone = null; this.zonePop = false;
    this.slideT = 0; this.slidePeak = 0; this.slideTurn = 0; this.prev = null; this.pend = null; this.course = null;
    this.yawAcc = 0; this.ax = 0; this.az = 0; this.anchored = false; this.donuts = 0; this.stale = 1;
    this.taps = 0; this.tapX = 0; this.tapZ = 0; this.contactT = 0; this.lapMark = 0; this.lastTap = null;
    this.maxS = null; this.lastS = null; this.sOff = 0; this.prog = 1;   // [prog] new ground only (see update)
    this.stats = { longestChain: 0, bestAngle: 0, topSpeed: 0, hits: 0, drifts: 0, links: 0, wallTaps: 0, time: 0, driftDist: 0, laps: 0, lapScores: [], bestLap: 0 };
    this.events.length = 0;
  }
  // kind: 'bank' (a drift banked), 'bonus' (a named flat bonus), 'mult' (a named multiplier), 'fail'. [score2] a named bonus
  // pushed from outside as 'bank' (map extras, landings: text not starting with '+') is shown as a bonus.
  push(text, kind) { if (kind === 'bank' && text[0] !== '+') kind = 'bonus'; this.events.push({ text, kind }); }
  endChain() { this.chain = 0; this.mult = 1; this.xMult = 1; this.driftTime = 0; this.dir = 0; this.grade = ''; this.tier = 0; this.prev = null; this.pend = null; this.slideT = 0; this.slidePeak = 0; this.slideTurn = 0; this.taps = 0; this.contactT = 0; this.zonePop = false; }
  bank() {
    if (this.chain < 1) { this.endChain(); return; }
    const pts = Math.round(this.chain);
    this.score += pts; if (pts > this.stats.longestChain) this.stats.longestChain = pts;
    this.push('+' + pts.toLocaleString('en-US') + ' BANKED', 'bank');
    this.endChain();
  }
  lose(reason) {
    if (this.chain > 40) this.push(reason || 'DRIFT LOST', 'fail');
    this.endChain(); this.chainT = 0; this.drifting = false;
  }
  // v: Vehicle, ctx: { onRoad (wheels on tarmac, 0..4), impact (m/s this step), wallDist (m, rear corner to barrier),
  //   wallC ([FL, FR, RR, RL] signed distance of each outline corner to the nearest rail, 9 = none near), zone ('dock' |
  //   'dam' | null), s, lapLen, active }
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
    const zone = ctx.zone || (ctx.dock ? 'dock' : null);   // [score2] DOCK / DAM DRIFT (ctx.dock: older callers)
    if (zone !== this.zone) { this.zone = zone; this.zonePop = false; }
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
    if (Math.abs(this.yawAcc) > Math.PI * 2) { this.yawAcc = 0; this.donuts++; this.stale = this.donuts > 1 ? Math.max(0.12, Math.pow(0.5, this.donuts - 1)) : 1; }
    // ---- walls. [score2] which part of the outline touched decides a tap, not only how hard: a rear corner (the bumper
    // corner, the wing tip above it) or the rear edge touching while both front corners stay clear is a tap, so the car
    // meets the wall at an angle with only its tail end; a side-swipe (the front corner on that side at the wall too) or a
    // nose hit is not. Such a corner contact still counts when it is firm (up to TAP_MAX); a broad hit over CRASH is a crash.
    const wc = ctx.wallC, TOUCH = 0.05;
    let corner;
    if (wc) {
      const rr = wc[2] < TOUCH, rl = wc[3] < TOUCH;
      corner = (rr || rl) && wc[0] > 0.45 && wc[1] > 0.45;
    } else corner = ctx.wallDist < 0.2;   // (rigs without the per-corner distances: the old rear-corner test)
    if (ctx.impact > 0.6) this.contactT += dt * 3; else this.contactT = Math.max(0, this.contactT - dt);
    if (ctx.impact > (corner ? TAP_MAX : CRASH)) { S.hits++; this.lose('CRASH · DRIFT LOST'); }
    else if (corner && ctx.impact > 0.25 && this.drifting && this.wallCd <= 0) {
      this.wallCd = 1.0;
      const fresh = Math.hypot(v.x - this.tapX, v.z - this.tapZ) > 30 || this.taps === 0;
      this.lastTap = { impact: +ctx.impact.toFixed(2), angle: +(ab / DEG).toFixed(1), speed: +(speed * 3.6).toFixed(0), fresh, ok: fresh && ab > 18 * DEG && speed > 9 };   // (dev rigs read it)
      if (this.lastTap.ok) {
        this.taps++; S.wallTaps++; this.tapX = v.x; this.tapZ = v.z;
        const b = this.prog > 0.5 ? Math.round(TAP_PTS / this.taps / 10) * 10 : 0;
        if (b > 0) { this.chain += b; this.push('WALL TAP +' + b, 'bonus'); }
      }
    }
    if (this.contactT > 1.1 && this.chain > 0) { this.contactT = 0; this.lose('WALL GRIND · DRIFT LOST'); }
    // ---- is this a drift
    const sliding = (v.slip[2] > 0.95 || v.slip[3] > 0.95);
    const drifting = ctx.active && speed > MIN_SPEED && ab > MIN_ANGLE && ab < 105 * DEG && sliding && ctx.onRoad >= 2 && v.u > 1.2;
    if (drifting) {
      const d = Math.sign(beta);
      if (!this.drifting && this.chain <= 0) S.drifts++;
      if (d !== this.dir) {
        // a new slide direction: remember the one that just ended; it makes a TRANSITION once this one is established
        if (this.dir !== 0 && this.slideT > 0.5 && this.slidePeak > 20 * DEG) this.prev = { turn: Math.abs(this.slideTurn), peak: this.slidePeak }; else if (this.dir !== 0) this.prev = null;
        this.pend = this.prev ? { t: 0 } : null;
        this.dir = d; this.slideT = 0; this.slidePeak = 0; this.slideTurn = 0;
      }
      this.slideT += dt; if (ab > this.slidePeak) this.slidePeak = ab; this.slideTurn += dCourse;
      // TRANSITION: the slide before turned the course by a real corner's worth, and this one is doing the same the other
      // way. Decided once this slide has turned 12 degrees, or after 1.3 s of it going nowhere (then it was only a wiggle).
      const turned = this.slideTurn * this.dir;
      if (this.pend && this.slideT > 0.45 && this.slidePeak > 18 * DEG && this.linkCd <= 0 && (turned > 12 * DEG || this.slideT > 1.3 || this.prev.turn < 15 * DEG)) {
        if (this.prev.turn >= 15 * DEG && turned > 12 * DEG) {
          S.links++; this.linkCd = 1.2;
          if (this.xMult < 2 && this.prog > 0.5) { this.xMult = 2; this.push('TRANSITION ×2', 'mult'); }
        }
        this.pend = null; this.prev = null;
      }
      this.driftTime += dt; S.driftDist += speed * dt;
      // the angle tier: the flat rate, GOOD or INSANE
      const tier = ab >= INSANE_ANGLE * DEG ? 2 : ab >= GOOD_ANGLE * DEG ? 1 : 0; this.tier = tier;
      // sliding through a corner is the point: a straight-line slide (course not turning) scores 45%
      this.turnF = (this.turnF ?? 0) + (clamp(Math.abs(dCourse) / dt / 0.14, 0, 1) - (this.turnF ?? 0)) * Math.min(1, dt * 4); const cornerF = 0.45 + 0.55 * this.turnF;
      let rate = speed * RATE * TIER_X[tier] * cornerF * this.stale * this.prog;
      if (zone) {
        rate *= 2;
        if (!this.zonePop && this.prog > 0.5) { this.zonePop = true; this.push(zone === 'dam' ? 'DAM DRIFT ×2' : 'DOCK DRIFT ×2', 'mult'); }
      }
      this.chain += rate * this.xMult * dt;
      this.chainT = 1;
      if (ab / DEG > S.bestAngle) S.bestAngle = ab / DEG;
      this.grade = TIER_NAME[tier];
    } else {
      this.grade = ''; this.tier = 0;
      if (this.chain > 0) { this.chainT -= dt / BANK_DELAY; if (this.chainT <= 0) this.bank(); }
    }
    this.mult = this.xMult * (zone && drifting ? 2 : 1);
    this.drifting = drifting;
    // ---- failures
    if (this.chain > 0) {
      if (ab > 115 * DEG && speed > 6) this.lose('SPIN · DRIFT LOST');
      if (ctx.onRoad === 0) { this.offT += dt; if (this.offT > 0.7) this.lose('OFF ROAD · DRIFT LOST'); } else this.offT = 0;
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
