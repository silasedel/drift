// [revdemo] the shop's exhaust sound sample (about 6 s): a quick double blip in neutral, a full-throttle pull from a rolling
// start in first (the clutch dropped at the launch revs) through the gears, then flat out near the top speed, and a lift at the end (overrun crackle). The pull and the top-speed
// run are the real vehicle physics on flat tarmac (the car's own gearbox, its shift points and torque gaps, its load and
// speed), so every car sounds like itself. Between the pull and the top-speed run the car is moved to ~92 % of its top
// speed in the gear it would be in; an upshift sound and a short torque gap cover the cut. Electric cars can't blip in neutral: theirs starts at
// the pull (RevDemo.dur is the length). Used by game.js (previewRev / revStep) and dev/modsound.js (offline render check).
import { Vehicle } from './vehicle.js';

const H = 1 / 240;
export const DEMO = { blip1: 0.35, blip2: 0.85, pull: 1.5, top: 4.3, lift: 5.6, end: 6.2 };
export const REV_SECONDS = DEMO.end;

export class RevDemo {
  constructor(S) {
    this.S = S; this.t = 0; this.acc = 0; this.ev = S.engine === 'electric';
    this.rpm = S.idle || 900; this.v = null; this.shifts = [];
    if (this.ev) this.t = DEMO.pull - 0.3;   // no blips: straight to the pull
    this.dur = DEMO.end - this.t;   // seconds of sound
  }
  _car(speed) {
    const v = new Vehicle(this.S); v.reset(0, 0, 0, speed);
    for (let i = 0; i < 4; i++) { v.wheelGrip[i] = 1; if (v.surf) v.surf[i] = 'road'; }
    const inp = { steer: 0, throttle: 1, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
    for (let k = 0; k < 48; k++) v.step(H, inp, null, { auto: true, assist: 0 });   // 0.2 s unheard: the engine's revs and filters settle on the gear (a fresh car reads near idle for a few frames)
    v.events.shift = (d) => this.shifts.push(d);
    return v;
  }
  launchRpm() { const S = this.S, red = S.redline || 7000; return Math.min(red * 0.95, Math.max((S.launchRpm || 0) * 1.03, (S.idle || 900) * 1.6, red * 0.45)); }   // just past the launch-clutch revs (vehicle.js holds the engine there until the wheels catch up): the clutch is in
  /** advance by dt; returns the audio state (as game.js feeds audio.update) and any shifts this frame ({ dir }) */
  step(dt) {
    const S = this.S, D = DEMO, idle = S.idle || 900, red = S.redline || 7000, t0 = this.t; this.t += dt; const t = this.t;
    this.shifts.length = 0;
    // ---- neutral blips: a free-revving engine model (fast rise on the throttle, slower fall on the flywheel)
    if (t < D.pull) {
      const pre = t > D.pull - 0.22;   // revs brought up for the clutch drop
      const thr = this.ev ? 0 : (t > D.blip1 && t < D.blip1 + 0.16) || (t > D.blip2 && t < D.blip2 + 0.26) || pre ? 1 : 0;
      const target = pre ? this.launchRpm() : thr ? red * 1.02 : idle;
      this.rpm += (target - this.rpm) * Math.min(1, dt * (thr ? 7.5 : 2.6));
      const lim = this.rpm > red * 0.985; if (lim) this.rpm = red * 0.97;
      return { rpm: this.ev ? 0 : this.rpm, motorRpm: 0, throttle: thr, load: thr * 0.55, speed: 0, limiter: lim, boost: S.turbo ? thr * 0.3 : 0 };
    }
    // (speed to the audio capped at 12 m/s: a microphone at the tailpipe, the exhaust not drowned in 250 km/h of wind and road roar)
    // ---- the pull, then flat out near the top (real physics)
    if (!this.v) this.v = this._car(this.ev ? 0 : this.launchRpm() * Math.PI / 30 * S.wheelR / (S.gears[0] * S.final));   // rolling in 1st at the launch revs (from rest the launch clutch drones)
    if (t0 < D.top && t >= D.top) {
      const g0 = this.v.gear; this.v = this._car((S.topSpeed || 50) * 0.92);
      if (this.v.gear > g0) this.shifts.push(1);   // the cut sounds like the next upshift
    }
    const v = this.v, thr = t < D.lift && !(t >= D.top && t < D.top + 0.12) ? 1 : 0;   // (a torque gap at the cut, as on a shift)
    this.acc += dt; let n = 0;
    while (this.acc >= H && n < 60) { this.acc -= H; n++; v.step(H, { steer: 0, throttle: thr, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false }, null, { auto: true, assist: 0 }); }
    return { rpm: S.eShift ? v.vRpm || 0 : v.rpm, motorRpm: v.rpm, throttle: thr, load: thr * (v.limiter ? 0.3 : 1), speed: Math.min(v.speed, 12), limiter: v.limiter, boost: S.turbo ? v.boost : 0 };
  }
}
