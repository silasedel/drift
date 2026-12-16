// Drift scoring, kept simple on purpose ([score2]). While the car drifts, points count up at a steady rate set by the
// ANGLE TIER (the player never sees the math, only the drift score climbing):
//   normal   14-35 degrees   x1    (the flat rate)
//   GOOD     35-62 degrees   x1.5  (the gauge's highlighted band)
//   INSANE   62+ degrees     x2.5  (the gauge's hot band at its edge)
// Named multipliers, each announced once with a popup under the drift score: TRANSITION x2 (the slide was linked into
// one the other way: both are one drift), DOCK DRIFT x2 (Volcano Island's timber decks), DAM DRIFT x2 (Sakura's dam
// crest). They multiply each other. Named flat bonuses: WALL TAP (the tail kisses a wall in a drift) plus the map bonuses
// pushed from outside (LOOP BRIDGE, the switchback tiers, PERFECT / CLEAN LANDING). A clean exit banks the drift after
// BANK_DELAY; crash, spin or leave the road and it is gone.
//
// [tap] Wall contact: every touch of the body against a wall, rock or post (vehicle.cl, logged per physics step by
// vehicle.contact) belongs to one CONTACT EVENT: touches less than EV_GAP apart are one event, judged on its peak values.
// Each event gets exactly ONE verdict, in this order (the first that holds wins, so a contact can never be two things):
//   CRASH    the front 30 % of the outline touched at more than FRONT_VN m/s (normal speed of the touching point), or any
//            part at more than HARD_VN, or the contact took more than CRASH_LOSS of the speed (within ~0.3 s), or kicked the yaw rate by
//            more than CRASH_YAW within ~0.15 s, or the car spun out before the event closed. Decided the moment it happens: the drift is
//            lost and the HUD says why (CRASH · FRONT HIT / TOO HARD / LOST SPEED / SPUN OUT).
//   WALL TAP the rear 30 % touched (bumper, rear quarter; the flank may brush too, no harder than the rear [tap4]), the car was drifting when it touched (angle, speed),
//            at TAP_VN_MIN..HARD_VN m/s, for at most TAP_TIME in contact, keeping its speed (loss under TAP_LOSS) and its
//            rotation (yaw kick under TAP_YAW). Decided when the event closes (EV_GAP after the last touch): WALL TAP +X,
//            the drift goes on. (+X falls with each tap in one drift and needs fresh road: a repeat within 30 m is a
//            WALL TAP with no points.)
//   SCRAPE   everything else: a graze while gripping, a soft side swipe, a front brush under FRONT_VN, a tail that
//            leans on the wall (a wall ride, longer than TAP_TIME). No bonus, no crash; the drift goes on, but it earns
//            nothing while the body is against the wall. The HUD says SCRAPE when a drift is running, else nothing.
// The bands are ordered: HARD_VN is both the tap ceiling and the crash floor, and the tap's speed / yaw limits sit
// below the crash ones with a SCRAPE band between, so no contact satisfies two verdicts. `node dev/walltap_test.mjs`.
//
// What it is built not to reward (each of these was a real exploit, measured with `node dev/driftrig.mjs exploit`):
//   - donuts on the spot: points scale with speed (nothing below 25 km/h), circling inside a small patch goes stale after
//     the first lap, and the new-ground rule ([prog]) pays nothing for ground already covered;
//   - weaving down a straight: TRANSITION needs both slides to really turn the car's course (a wiggle on a straight is
//     not one), it is x2 once per drift (it never stacks), and straight-line sliding scores under half;
//   - leaning on a wall: a WALL TAP needs the rear to take the contact (a side-swipe of the whole flank is not one), real angle
//     and speed, a short touch, pays less each time in one drift and needs fresh road between taps; a drift earns
//     nothing while the body is against a wall ([tap]: it used to be lost as a WALL GRIND after ~0.4 s);
//   - hard cornering without sliding: the slide has to be past the tires' grip angle.
//
// [trick] Named tricks (real drifting moves; each a flat bonus added to the running drift, so a crash before it banks loses
// it like the rest of the drift). All need fresh ground ([prog]) and are spaced (the same trick again needs TRICK_GAP m):
//   360 SPIN     the "mid-drift 360" (Matt Powers' party trick): out of a drift the car keeps rotating the same way through
//                backwards and all the way round to facing forward again, still rolling, and carries on. 720 SPIN for two
//                turns. [trick2] It has to be clean: a crash before it, during it or within SPIN_HOLD s of facing forward again and
//                it never counted (it is announced and paid only once that time has passed with the car pointing forward).
//                [trick3] And it has to be a drift all the way round: it starts from a running drift (SPIN_FROM s of it), the car
//                stays over SPIN_V m/s, on the road and sliding through the whole turn (not over SPIN_GRACE s without), and
//                the nose comes the full 360 degrees back to the direction of travel.
//   REVERSE ENTRY  the "backwards entry" (Tanner Foust, Formula Drift): travelling backwards (over 135 deg) at speed for at
//                least BACK_HELD s, then swung on round into a drift (or for BACK_T s and swung back the way it came).
//                CLEAN when it never dropped under SPIN_CLEAN_V and drives out with at least half its entry speed. A rotation that passes backwards without holding it is a 360 SPIN.
//   FEINT ENTRY  the Scandinavian flick / inertia drift: a real swing the other way just before the slide
//                started ([trick2] FLICK_YAW degrees of it, peaking over FLICK_R rad/s), then a slide past FEINT_ANGLE.
//   MANJI        swinging the car side to side down a straight while staying sideways (three linked swings, little course change).
//   DIRT DROP    a rear wheel dropped onto the dirt / grass mid-drift and back onto the road with the drift held.
// While a spin or a backwards slide is in progress (SPIN window) the drift is neither banked nor lost; it is lost if the
// car stops (under SPIN_MIN), leaves the road, crashes or takes longer than SPIN_MAXT to come round.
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
const TAP_PTS = 400;
// [trick] points (added to the drift) and limits
export const TRICK = { SPIN: 2500, SPIN2: 6000, REVERSE: 1600, REVERSE_CLEAN: 2600, FEINT: 200, MANJI: 500, DIRT: 300,
  GAP: 60, SPIN_MIN: 4, SPIN_CLEAN_V: 7, SPIN_MAXT: 4.5, BACK_T: 0.4, BACK_HELD: 0.7,
  SPIN_HOLD: 0.5, SPIN_FROM: 0.4, SPIN_V: 7, SPIN_GRACE: 0.15, CRASH_CD: 1.5, FLICK_YAW: 14, FLICK_R: 0.75, FLICK_AGO: 1.2, FEINT_ANGLE: 30 };   // [score2] the first tap of a drift (then 400 / n)
// [tap] the contact verdict's bands (m/s are the touching point's speed into the wall, along its normal; see the header)
export const TAP = {
  HARD_VN: 3.8,    // [tap4] 2.55 -> 3.8     // tap ceiling = crash floor, every part
  FRONT_VN: 1.6,   // [tap4] 1.15 -> 1.6    // the nose meets the wall harder than a brush: crash
  TAP_VN_MIN: 0.15,  // a tap is a real touch, not a resting one
  TAP_TIME: 0.9,     // s in contact: longer is a wall ride (SCRAPE)   [tap4] 0.6 -> 0.9
  TAP_LOSS: 0.3, CRASH_LOSS: 0.42,   // [tap4] 0.18 / 0.3 -> 0.3 / 0.42   // share of the speed the contact took
  TAP_YAW: 3.6, CRASH_YAW: 4.0,     // [tap4] 2.45 / 2.8 -> 3.6 / 4.0     // rad/s of yaw-rate change the contact caused within ~0.15 s (a clean tail tap kicks ~0.6 x its vn)
  RAW_CRASH: 1.5,    // a hit with no contact point (vehicle.hardHit: a swept push-back, a light pole)
  TAP_HOLD: 0.5,     // [tap2] s a tap waits before it pays: a crash inside it cancels the tap (never both)
  EV_GAP: 0.25,      // s: touches closer than this are one event; the verdict of a clean event comes this long after its last touch
  TAP_ANGLE: 12, TAP_SPEED: 7,      // [tap4] 15 deg / 8 m/s -> 12 / 7      // degrees, m/s: drifting for real when it touched
};

export class Scoring {
  constructor() { this.events = []; this.reset(); }
  reset() {
    this.score = 0; this.chain = 0; this.mult = 1; this.xMult = 1; this.chainT = 0; this.drifting = false; this.angle = 0; this.grade = ''; this.tier = 0;
    this.dir = 0; this.driftTime = 0; this.offT = 0; this.wallCd = 0; this.linkCd = 0; this.zone = null; this.zonePop = false;
    this.slideT = 0; this.slidePeak = 0; this.slideTurn = 0; this.prev = null; this.pend = null; this.course = null;
    this.yawAcc = 0; this.ax = 0; this.az = 0; this.anchored = false; this.donuts = 0; this.stale = 1;
    this.taps = 0; this.tapX = 0; this.tapZ = 0; this.lapMark = 0; this.lastTap = null;
    this.ev = null; this.driftAgo = 9; this.verdicts = []; this.walled = false;   // [tap] the open contact event, the closed ones (dev rigs read them)
    this.maxS = null; this.lastS = null; this.sOff = 0; this.prog = 1;   // [prog] new ground only (see update)
    this.slipU = 0; this.spinW = null; this.spinHold = null; this.crashAgo = 9; this.swing = null; this.lastSpin = null; this.trickAt = {}; this.flick = null; this.feintPend = null; this.manji = null; this.dirtT = 0; this.dirtDone = false;   // [trick]
    this.stats = { spins: 0, reverses: 0, feints: 0, manjis: 0, dirtDrops: 0, longestChain: 0, bestAngle: 0, topSpeed: 0, hits: 0, drifts: 0, links: 0, wallTaps: 0, scrapes: 0, time: 0, driftDist: 0, laps: 0, lapScores: [], bestLap: 0 };
    this.events.length = 0;
  }
  // kind: 'bank' (a drift banked), 'bonus' (a named flat bonus), 'mult' (a named multiplier), 'fail'. [score2] a named bonus
  // pushed from outside as 'bank' (map extras, landings: text not starting with '+') is shown as a bonus.
  push(text, kind) { if (kind === 'bank' && text[0] !== '+') kind = 'bonus'; this.events.push({ text, kind }); }
  endChain() { this.chain = 0; this.mult = 1; this.xMult = 1; this.driftTime = 0; this.dir = 0; this.grade = ''; this.tier = 0; this.prev = null; this.pend = null; this.slideT = 0; this.slidePeak = 0; this.slideTurn = 0; this.taps = 0; this.zonePop = false; this.feintPend = null; this.manji = null; this.dirtDone = false; this.dirtT = 0; }
  bank() {
    if (this.chain < 1) { this.endChain(); return; }
    const pts = Math.round(this.chain);
    this.score += pts; if (pts > this.stats.longestChain) this.stats.longestChain = pts;
    this.push('+' + pts.toLocaleString('en-US') + ' BANKED', 'bank');
    this.endChain();
  }
  lose(reason) {
    if (this.chain > 40) this.push(reason || 'DRIFT LOST', 'fail');
    this.ev = null; this.tapHold = null; this.spinW = null; this.spinHold = null;   // [trick] a lost drift ends the spin window   // [tap] a reset / fall ends any open contact event unjudged (and a held tap)
    this.endChain(); this.chainT = 0; this.drifting = false;
  }
  // [tap] one contact event's verdict, exactly once: 'crash' | 'tap' | 'scrape'
  judge(ev, kind, why, v) {
    ev.verdict = kind; const S = this.stats;
    const rec = { kind, why, vn: +ev.vn.toFixed(2), parts: Object.keys(ev.parts).join('+') || (ev.raw ? 'raw' : ''), t: +ev.touchT.toFixed(2), loss: +(ev.loss / Math.max(1, ev.v0)).toFixed(2), yaw: +ev.yaw.toFixed(2), drift: ev.drifting, kmh: Math.round(ev.v0 * 3.6), angle: Math.round(ev.angle), pts: 0, text: '' };
    this.verdicts.push(rec); if (this.verdicts.length > 64) this.verdicts.shift();
    if (kind === 'crash') {
      if (this.tapHold) { const r0 = this.verdicts.find((x) => x.held && x.kind === 'tap' && !x.paid); if (r0) r0.kind = 'tap-cancelled'; this.tapHold = null; }   // [tap2] a crash right after a tap: only the crash counts
      this.spinW = null; this.spinHold = null; this.crashAgo = 0;   // [trick2] no spin or reverse entry survives a crash
      S.hits++; rec.lost = this.chain > 0;
      if (this.chain >= 1) this.push('+' + Math.round(this.chain).toLocaleString('en-US'), 'fail');   // [crash2] the drift's points, struck out
      this.push(rec.text = 'CRASH', 'crash'); this.endChain();   // [crash2] just CRASH (why stays in the verdict log) this.chainT = 0; this.drifting = false;
    } else if (kind === 'tap' && !ev.held) {   // [tap2] held first (TAP_HOLD): paid by contacts() unless a crash comes first
      this.tapHold = { t: TAP.TAP_HOLD, ev, v: { x: v.x, z: v.z } }; rec.held = true;
    } else if (kind === 'tap') {
      const fresh = Math.hypot(v.x - this.tapX, v.z - this.tapZ) > 30 || this.taps === 0;
      this.taps++; S.wallTaps++; this.tapX = v.x; this.tapZ = v.z;
      const b = fresh && this.prog > 0.5 ? Math.round(TAP_PTS / this.taps / 10) * 10 : 0;
      rec.pts = b; if (b > 0) this.chain += b;
      this.push(rec.text = b > 0 ? 'WALL TAP +' + b : 'WALL TAP', 'bonus');
      this.lastTap = { impact: rec.vn, angle: rec.angle, speed: rec.kmh, fresh, ok: true };   // (dev rigs read it)
    } else {
      S.scrapes++;
      if (this.chain > 0) this.push(rec.text = 'SCRAPE', 'info');
    }
    return rec;
  }
  // [tap] the contact event watch (see the header): c = vehicle.cl of this step
  contacts(dt, v, c) {
    const T = TAP, ab = Math.abs(v.beta);
    if (this.tapHold && (this.tapHold.t -= dt) <= 0) { const H = this.tapHold; this.tapHold = null; if (this.chain <= 0 && !this.drifting) return void (this.tapHold = null); H.ev.held = true; const r0 = this.verdicts.find((x) => x.held && x.kind === 'tap' && !x.paid); if (r0) r0.paid = true; this.judge(H.ev, 'tap', '', H.v); this.verdicts.pop(); }   // [tap2] the held tap pays now
    const touching = !!c && c.n > 0, raw = c ? c.raw : 0;
    let ev = this.ev;
    if ((touching || raw > 0) && !ev) {
      ev = this.ev = { touchT: 0, gap: 0, vn: 0, parts: {}, loss: 0, lossK: 0, yaw: 0, yawK: 0, raw: 0, v0: v.speed, angle: ab / DEG, drifting: this.driftAgo < 0.25 && ab > T.TAP_ANGLE * DEG && v.speed > T.TAP_SPEED, verdict: null };
    }
    if (!ev) return;
    if (touching || raw > 0) {
      ev.gap = 0;
      if (touching) {
        ev.touchT += dt; if (c.vn > ev.vn) ev.vn = c.vn;
        ev.lossK += c.loss; if (ev.lossK > ev.loss) ev.loss = ev.lossK;   // the speed the wall took within ~0.3 s (a long grind under power is not a crash for it)
        ev.yawK += c.yaw; if (Math.abs(ev.yawK) > ev.yaw) ev.yaw = Math.abs(ev.yawK);   // the yaw kick: what the contact did to the rotation within ~0.15 s (a long ride's slow drag is not a kick)
        if (c.rear >= 0) ev.parts.rear = Math.max(ev.parts.rear ?? 0, c.rear);
        if (c.side >= 0) ev.parts.side = Math.max(ev.parts.side ?? 0, c.side);
        if (c.front >= 0) ev.parts.front = Math.max(ev.parts.front ?? 0, c.front);
      }
      if (raw > ev.raw) ev.raw = raw;
      if (!ev.verdict) {   // a crash is called the moment it is one
        const P = ev.parts, loss = ev.loss / Math.max(1, ev.v0);
        if ((P.front ?? 0) > T.FRONT_VN) this.judge(ev, 'crash', 'FRONT HIT', v);
        else if (ev.vn > T.HARD_VN || ev.raw > T.RAW_CRASH) this.judge(ev, 'crash', 'TOO HARD', v);
        else if (loss > T.CRASH_LOSS) this.judge(ev, 'crash', 'LOST SPEED', v);
        else if (ev.yaw > T.CRASH_YAW) this.judge(ev, 'crash', 'SPUN OUT', v);
      }
    } else ev.gap += dt;
    ev.yawK *= Math.exp(-dt / 0.15); ev.lossK *= Math.exp(-dt / 0.3);
    if (!ev.verdict && ab > 100 * DEG && v.speed > 4) this.judge(ev, 'crash', 'SPUN OUT', v);   // the contact turned the car round before it closed
    if (ev.gap >= T.EV_GAP) {   // closed
      if (!ev.verdict) {
        const P = ev.parts, loss = ev.loss / Math.max(1, ev.v0);
        const tap = ev.drifting && P.rear !== undefined && (P.side === undefined || P.side <= P.rear) && P.front === undefined && ev.vn >= T.TAP_VN_MIN
          && ev.touchT <= T.TAP_TIME && loss <= T.TAP_LOSS && ev.yaw <= T.TAP_YAW;
        this.judge(ev, tap ? 'tap' : 'scrape', '', v);
      }
      this.ev = null;
    }
  }
  // v: Vehicle, ctx: { onRoad (wheels on tarmac, 0..4), contact (vehicle.cl: this step's body contacts, [tap]), impact
  //   (m/s this step: older callers without `contact`), zone ('dock' | 'dam' | 'tube' | null), s, lapLen, active }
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
    // ---- walls ([tap]: one verdict per contact event, see contacts())
    this.driftAgo = this.drifting ? 0 : this.driftAgo + dt;
    const cc = ctx.contact || (ctx.impact > 0.25 ? { n: 1, vn: ctx.impact, rear: -1, side: ctx.impact, front: -1, loss: 0, yaw: 0, raw: 0 } : null);   // (older callers: an impact with no part)
    this.contacts(dt, v, cc);
    this.walled = !!cc && cc.n > 0;   // the body against a wall this step: the drift earns nothing
    this.tricks(dt, v, ctx);   // [trick]
    // ---- is this a drift
    const sliding = (v.slip[2] > 0.95 || v.slip[3] > 0.95);
    const drifting = ctx.active && speed > MIN_SPEED && ab > MIN_ANGLE && ab < 105 * DEG && sliding && ctx.onRoad >= 2 && v.u > 1.2;
    if (drifting) {
      const d = Math.sign(beta);
      if (!this.drifting && this.chain <= 0) S.drifts++;
      // (a big flick can break the tail loose for a moment itself: that short first slide is part of the feint)
      if ((this.dir === 0 && !this.drifting || this.dir === -d && this.driftTime < 0.6) && this.flick && this.flick[-d] < TRICK.FLICK_AGO && speed > 11) this.feintPend = { dir: d };   // [trick] a slide starting right after a yaw THE OTHER WAY (in a slide the yaw rate and the slip share a sign)
      if (d !== this.dir) {
        // [trick] MANJI: swings linked down a straight (each a real slide, the course barely turning across them)
        if (this.dir !== 0 && this.slideT > 0.3 && this.slidePeak > 20 * DEG && Math.abs(this.slideTurn) < 40 * DEG && speed > 11) { const M = this.manji || (this.manji = { n: 0, turn: 0, done: false }); M.n++; if (Math.abs(M.turn) > 30 * DEG) { M.n = 1; M.turn = 0; } if (M.n >= 3 && !M.done && this.trick('MANJI', TRICK.MANJI, v)) { M.done = true; S.manjis++; } }
        else this.manji = null;
        // a new slide direction: remember the one that just ended; it makes a TRANSITION once this one is established
        if (this.dir !== 0 && this.slideT > 0.5 && this.slidePeak > 20 * DEG) this.prev = { turn: Math.abs(this.slideTurn), peak: this.slidePeak }; else if (this.dir !== 0) this.prev = null;
        this.pend = this.prev ? { t: 0 } : null;
        this.dir = d; this.slideT = 0; this.slidePeak = 0; this.slideTurn = 0;
      }
      this.slideT += dt; if (ab > this.slidePeak) this.slidePeak = ab; this.slideTurn += dCourse; if (this.manji) this.manji.turn += dCourse;
      this.lastDriftV = speed;
      // [trick] FEINT ENTRY: the flick was the other way to this slide (the yaw that loaded it), and the slide got established
      if (this.feintPend && this.slideT > 0.8) { if (this.feintPend.dir === this.dir && this.slidePeak > TRICK.FEINT_ANGLE * DEG && this.trick('FEINT ENTRY', TRICK.FEINT, v)) S.feints++; this.feintPend = null; }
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
      let rate = this.walled ? 0 : speed * RATE * TIER_X[tier] * cornerF * this.stale * this.prog;   // [tap] nothing while leaning on a wall
      if (zone) {
        rate *= 2;
        if (!this.zonePop && this.prog > 0.5) { this.zonePop = true; this.push(zone === 'dam' ? 'DAM DRIFT ×2' : zone === 'tube' ? 'TUBE DRIFT ×2' : zone === 'void' ? 'VOID DRIFT ×2' : 'DOCK DRIFT ×2', 'mult'); }   // [isl-tube] TUBE DRIFT
      }
      this.chain += rate * this.xMult * dt;
      this.chainT = 1;
      if (ab / DEG > S.bestAngle) S.bestAngle = ab / DEG;
      this.grade = TIER_NAME[tier];
    } else {
      this.grade = ''; this.tier = 0;
      if (this.chain > 0 && !this.spinW) { this.chainT -= dt / BANK_DELAY; if (this.chainT <= 0) this.bank(); }
    }
    this.mult = this.xMult * (zone && drifting ? 2 : 1);
    this.drifting = drifting;
    // ---- failures
    if (this.chain > 0) {
      if (ab > 115 * DEG && speed > 6 && !this.spinW) this.lose('SPIN · DRIFT LOST');   // [trick] a spin in progress is judged by tricks()
      if (ctx.onRoad === 0) { this.offT += dt; if (this.offT > 0.7) this.lose('OFF ROAD · DRIFT LOST'); } else this.offT = 0;
    }
  }
  // [trick] a named trick: points into the running drift (fresh ground, and the same trick needs TRICK.GAP m since its last)
  trick(name, pts, v) {
    const a = this.trickAt[name]; if (this.prog < 0.5 || (a && Math.hypot(v.x - a[0], v.z - a[1]) < TRICK.GAP)) return false;
    this.trickAt[name] = [v.x, v.z]; this.chain += pts; this.chainT = 1;
    this.push(name + ' +' + pts.toLocaleString('en-US'), 'bonus'); return true;
  }
  // [trick] spins, backwards slides, the flick, manji and dirt drops (see the header). Runs every step before the drift test.
  tricks(dt, v, ctx) {
    // the true slip angle 0..180 deg (v.beta folds a car sliding backwards back into +-90: it measures the slide, not the facing)
    const T = TRICK, S = this.stats, speed = v.speed, ab = speed > 1 ? Math.abs(Math.atan2(v.vlat, v.u)) : 0;
    // the slip unwrapped (slipU, degrees): continuous through backwards and on round, so a full turn of the body relative to
    // its direction of travel reads 360 more than where it started
    const sl = speed > 1 ? Math.atan2(v.vlat, v.u) / DEG : 0;
    if (!this.spinW) { if (ab < 60 * DEG) this.slipU = sl; else this.slipU += wrap((sl - this.slipU) * DEG) / DEG; }
    else this.slipU += wrap((sl - this.slipU) * DEG) / DEG;
    // the spin window: opens when a drift (or one just ended) goes past the drift range at speed
    this.crashAgo += dt;
    if (!this.spinW && this.crashAgo > T.CRASH_CD && ab > 105 * DEG && speed > 6 && (this.chain > 0 || this.driftAgo < 0.6) && ctx.onRoad >= 1) {
      this.spinW = { t: 0, back: 0, from: this.driftAgo < 0.4 && this.driftTime >= T.SPIN_FROM, bad: 0, v0: Math.max(speed, this.lastDriftV || speed), vmin: speed };
    }
    const W = this.spinW, lost = speed < T.SPIN_V || ctx.onRoad < 2 || !(v.slip[2] > 0.95 || v.slip[3] > 0.95);   // [trick3] not drifting right now
    if (W) {
      W.bad = lost ? W.bad + dt : W.bad;
      W.t += dt; if (speed < W.vmin) W.vmin = speed; if (ab > 135 * DEG && speed > 6) W.back += dt;
      this.chainT = 1;   // held: neither banked nor lost while it is in progress
      if (speed < T.SPIN_MIN || W.t > T.SPIN_MAXT || ctx.onRoad === 0 && W.t > 0.7) { this.spinW = null; if (this.chain > 0) this.lose('SPIN · DRIFT LOST'); else this.chainT = 0; return; }
      if (ab < 100 * DEG && v.u > 0.5) {   // facing forward again, still rolling
        this.spinW = null; const H = this.spinHold;
        const turns = Math.abs(Math.round(this.slipU / 360)), clean = W.vmin >= T.SPIN_CLEAN_V && speed >= 0.5 * W.v0;
        W.turns = turns; this.lastSpin = { turns, back: +W.back.toFixed(2), vmin: +(W.vmin * 3.6).toFixed(0), v0: +(W.v0 * 3.6).toFixed(0), out: +(speed * 3.6).toFixed(0), clean };   // (rigs read it)
        const dir = Math.sign(this.slipU), more = H && H.full && H.dir === dir;   // [trick3] straight on out of a full turn into the next
        if (turns >= 1 && (H || W.back < T.BACK_HELD)) this.spinHold = (more || W.from) && W.bad + (more ? H.bad : 0) <= T.SPIN_GRACE ? { t: T.SPIN_HOLD, age: 0, n: (more ? H.n : 0) + turns, dir, full: false, bad: W.bad + (more ? H.bad : 0) } : null;   // [trick2] paid below, once it is clean
        else if (turns === 1) { if (this.trick(clean ? 'CLEAN REVERSE ENTRY' : 'REVERSE ENTRY', clean ? T.REVERSE_CLEAN : T.REVERSE, v)) S.reverses++; }   // held backwards, then swung on round
        else if (W.back >= T.BACK_T) { if (this.trick(clean ? 'CLEAN REVERSE ENTRY' : 'REVERSE ENTRY', clean ? T.REVERSE_CLEAN : T.REVERSE, v)) S.reverses++; }
        this.slipU = sl;
      }
    }
    // [trick2] a finished spin waits until the car has faced forward for SPIN_HOLD s without a crash; still turning the same
    // way into another one makes it a 720. A crash, or losing the drift, cancels it (judge(), lose()).
    const P = this.spinHold;
    if (P && !this.spinW) {
      this.chainT = 1; P.age += dt;
      if (!P.full) {   // [trick3] the last part of the circle: still sliding until the nose points where the car is going
        if (lost) P.bad += dt;
        if (P.bad > T.SPIN_GRACE || P.age > 1.5) this.spinHold = null;
        else if (ab < 60 * DEG && sl * P.dir > -5) P.full = true;
      } else { if (ab < 60 * DEG) P.t -= dt; if (P.t <= 0 || P.age > 2.5) this.paySpin(v); }
    }
    // the flick: remember the last moment the car was yawing hard while (nearly) straight, and which way
    // (per direction: the swing into the slide itself is a yaw too, the other way, and must not overwrite the flick's)
    // [trick2] a swing counts once it has turned the nose FLICK_YAW degrees in one go and peaked over FLICK_R: a lane change or
    // the corner before does not
    const F = this.flick || (this.flick = { '1': 9, '-1': 9 }); F['1'] += dt; F['-1'] += dt;
    const w = Math.sign(v.r), Q = this.swing && this.swing.w === w ? this.swing : (this.swing = { w, yaw: 0, pk: 0 });
    if (Math.abs(v.r) > 0.3) { Q.yaw += Math.abs(v.r) * dt; Q.pk = Math.max(Q.pk, Math.abs(v.r)); } else { Q.yaw = 0; Q.pk = 0; }
    if (w && ab < 30 * DEG && speed > MIN_SPEED && Q.yaw > T.FLICK_YAW * DEG && Q.pk > T.FLICK_R) F[w] = 0;
    // dirt drop: a rear wheel on the loose verge mid-drift, the fronts on the road, then back on
    const loose = (k) => /dirt|grass|sand|gravel|snow/.test(v.surf && v.surf[k] || '');
    const rearOff = loose(2) || loose(3), frontOn = !loose(0) && !loose(1);
    if (this.drifting && rearOff && frontOn && ab > 25 * DEG) this.dirtT += dt;
    else if (!rearOff && this.dirtT > 0) { if (this.drifting && this.dirtT >= 0.12 && this.dirtT < 1.5 && !this.dirtDone && this.trick('DIRT DROP', T.DIRT, v)) { this.dirtDone = true; S.dirtDrops++; } this.dirtT = 0; }
    else if (!this.drifting) this.dirtT = 0;
  }
  // [trick2] the held spin pays
  paySpin(v) { const P = this.spinHold; this.spinHold = null; if (this.trick(P.n >= 2 ? '720 SPIN' : '360 SPIN', P.n >= 2 ? TRICK.SPIN2 : TRICK.SPIN, v)) this.stats.spins++; }
  // crossing the start/finish line of a looping map. Nothing about the live chain changes.
  lap() {
    const S = this.stats, pts = this.score - this.lapMark; this.lapMark = this.score;
    S.laps++; S.lapScores.push(pts); if (pts > S.bestLap) S.bestLap = pts;
    this.push('LAP ' + S.laps + '  +' + pts.toLocaleString('en-US'), 'bank');
    return { lap: S.laps, lapScore: pts, bestLap: S.bestLap, total: this.score };
  }
  finish() { this.spinHold = null; if (this.chain > 0) this.bank(); const S = this.stats; if (S.laps > 0) { const pts = this.score - this.lapMark; if (pts > S.bestLap && S.laps === 0) S.bestLap = pts; } return this.score; }
  // medals: targets { bronze, silver, gold, per?: 'lap' }
  stars(targets) { const v = targets.per === 'lap' ? Math.max(this.stats.bestLap, this.stats.laps ? 0 : this.score) : this.score; return v >= targets.gold ? 3 : v >= targets.silver ? 2 : v >= targets.bronze ? 1 : 0; }
}
