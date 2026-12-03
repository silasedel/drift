// Drift scoring: angle × speed builds a chain, links and wall-rides raise the multiplier, a clean exit banks it.
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Scoring {
  constructor() { this.events = []; this.reset(); }
  reset() {
    this.score = 0; this.chain = 0; this.mult = 1; this.chainT = 0; this.drifting = false; this.angle = 0; this.grade = '';
    this.dir = 0; this.driftTime = 0; this.multT = 0; this.offT = 0; this.wallT = 0; this.wallCd = 0; this.linkCd = 0;
    this.stats = { longestChain: 0, bestAngle: 0, topSpeed: 0, hits: 0, drifts: 0, links: 0, wallTaps: 0, time: 0 };
    this.events.length = 0;
  }
  push(text, kind) { this.events.push({ text, kind }); }
  bank() {
    if (this.chain < 1) { this.chain = 0; this.mult = 1; return; }
    const pts = Math.round(this.chain);
    this.score += pts; if (pts > this.stats.longestChain) this.stats.longestChain = pts;
    this.push('+' + pts.toLocaleString('en-US') + ' BANKED', 'bank');
    this.chain = 0; this.mult = 1; this.driftTime = 0; this.multT = 0; this.dir = 0; this.grade = '';
  }
  lose(reason) {
    if (this.chain > 40) this.push(reason || 'CHAIN LOST', 'fail');
    this.chain = 0; this.mult = 1; this.chainT = 0; this.driftTime = 0; this.multT = 0; this.dir = 0; this.grade = ''; this.drifting = false;
  }
  // v: Vehicle, ctx: { onRoad (wheels on tarmac, 0..4), impact (m/s this step), wallDist (m, rear corner to barrier), active }
  update(dt, v, ctx) {
    const S = this.stats; S.time += dt;
    const speed = v.speed, beta = v.beta, ab = Math.abs(beta);
    if (speed * 3.6 > S.topSpeed) S.topSpeed = speed * 3.6;
    this.angle = beta / DEG;
    this.wallCd -= dt; this.linkCd -= dt;
    // impacts
    if (ctx.impact > 0.6) {
      if (ctx.impact > 3.2) { S.hits++; this.lose('CRASH · CHAIN LOST'); }
      else if (this.drifting && this.wallCd <= 0) { this.wallCd = 1.2; S.wallTaps++; const b = Math.round(300 * this.mult); this.chain += b; this.push('WALL TAP +' + b, 'wall'); }
    }
    const sliding = (v.slip[2] > 0.95 || v.slip[3] > 0.95);
    const drifting = ctx.active && speed > 5 && ab > 11 * DEG && ab < 105 * DEG && sliding && ctx.onRoad >= 2 && v.u > 1.2;
    if (drifting) {
      if (!this.drifting) { S.drifts++; if (this.chainT <= 0) this.mult = 1; }
      const d = Math.sign(beta);
      if (this.dir !== 0 && d !== this.dir && this.linkCd <= 0) { this.mult = Math.min(this.mult + 1, 10); S.links++; this.linkCd = 0.8; this.push('LINK  x' + this.mult, 'link'); }
      this.dir = d;
      this.driftTime += dt; this.multT += dt;
      if (this.multT > 3.2) { this.multT = 0; this.mult = Math.min(this.mult + 1, 10); this.push('x' + this.mult, 'link'); }
      const angF = ab < 35 * DEG ? 0.35 + 0.65 * (ab - 11 * DEG) / (24 * DEG) : ab < 62 * DEG ? 1 + 0.3 * (ab - 35 * DEG) / (27 * DEG) : Math.max(0.3, 1.3 - (ab - 62 * DEG) / (40 * DEG));
      let rate = (speed * 5.2 + 26) * angF;
      if (ctx.wallDist < 1.1) { rate *= 1.6; this.wallT += dt; if (this.wallT > 0.7 && this.wallCd <= 0) { this.wallCd = 2.5; this.push('WALL RIDE', 'wall'); } } else this.wallT = 0;
      this.chain += rate * this.mult * dt;
      this.chainT = 1;
      if (ab / DEG > S.bestAngle) S.bestAngle = ab / DEG;
      this.grade = ab > 48 * DEG && speed > 22 ? 'INSANE' : ab > 32 * DEG && speed > 16 ? 'GREAT' : ab > 20 * DEG ? 'GOOD' : '';
    } else {
      this.grade = '';
      if (this.chain > 0) { this.chainT -= dt / 1.9; if (this.chainT <= 0) this.bank(); }
    }
    this.drifting = drifting;
    // failures
    if (this.chain > 0) {
      if (ab > 115 * DEG && speed > 6) this.lose('SPIN · CHAIN LOST');
      if (ctx.onRoad === 0) { this.offT += dt; if (this.offT > 0.7) this.lose('OFF ROAD · CHAIN LOST'); } else this.offT = 0;
    }
  }
  finish() { if (this.chain > 0) this.bank(); return this.score; }
  stars(targets) { return this.score >= targets.gold ? 3 : this.score >= targets.silver ? 2 : this.score >= targets.bronze ? 1 : 0; }
}
