// Driving input: keyboard, gamepad, on-screen touch pedals, tilt steering and the phone controller, merged into
// one state { steer (-1..1, + right), throttle, brake, handbrake (0..1), clutch, shiftUp, shiftDown, camera, pause, reset }.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const isTouchDevice = () => ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

export class DriveInput {
  constructor(settings) {
    this.settings = settings; this.keys = new Set(); this.trig = {}; this.enabled = true;
    this.state = { steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false, camera: false, pause: false, reset: false };
    this.touch = { steer: 0, throttle: 0, brake: 0, handbrake: false, active: false };
    this.keySteer = 0; this.mode = isTouchDevice() ? 'touch' : 'keys'; this.remote = null;
    this.gyro = { active: false, steer: 0, zero: 0, raw: 0 }; this.gyroActive = false; this._askedGyro = false;
    const tap = { KeyE: 'shiftUp', KeyX: 'shiftUp', KeyQ: 'shiftDown', KeyZ: 'shiftDown', KeyC: 'camera', KeyR: 'reset', Escape: 'pause', KeyP: 'pause' };
    addEventListener('keydown', (e) => { if (e.repeat) return; this.keys.add(e.code); if (tap[e.code]) this.trig[tap[e.code]] = true; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); if (this.mode !== 'remote') this.mode = 'keys'; });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    this.onMotion = (e) => {
      const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
      const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      // gravity in screen axes; rotate into landscape so tilting the phone like a wheel gives an angle around zero
      let sx = g.x, sy = g.y;
      if (a === 90) { const t = sx; sx = -sy; sy = t; } else if (a === 270 || a === -90) { const t = sx; sx = sy; sy = -t; } else if (a === 180) { sx = -sx; sy = -sy; }
      const ang = Math.atan2(sx, -sy);                              // 0 when the top edge is up
      this.gyro.raw += (ang - this.gyro.raw) * 0.35; this.gyro.active = true;
    };
  }
  trigger(name) { this.trig[name] = true; }
  async enableGyro() {
    this._askedGyro = true;
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') { const r = await DeviceMotionEvent.requestPermission(); if (r !== 'granted') return false; }
      addEventListener('devicemotion', this.onMotion);
      await new Promise((r) => setTimeout(r, 700));
      this.gyroActive = this.gyro.active; if (this.gyroActive) { this.mode = 'gyro'; this.calibrate(); }
      return this.gyroActive;
    } catch (e) { return false; }
  }
  disableGyro() { removeEventListener('devicemotion', this.onMotion); this.gyroActive = false; this.gyro.active = false; if (this.mode === 'gyro') this.mode = 'touch'; }
  calibrate() { this.gyro.zero = this.gyro.raw; }
  update(dt) {
    const s = this.state, K = this.keys, has = (...c) => c.some((k) => K.has(k));
    let steer = 0, throttle = 0, brake = 0, hb = 0, clutch = false;
    // keyboard: steering ramps so taps make small corrections
    const kd = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0);
    const rate = kd === 0 ? 5.5 : (Math.sign(kd) !== Math.sign(this.keySteer) && this.keySteer !== 0 ? 9 : 3.6);
    this.keySteer += clamp(kd - this.keySteer, -rate * dt, rate * dt);
    steer += this.keySteer;
    if (has('ArrowUp', 'KeyW')) throttle = 1;
    if (has('ArrowDown', 'KeyS')) brake = 1;
    if (has('Space')) hb = 1;
    if (has('ShiftLeft', 'ShiftRight')) clutch = true;
    // gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = Math.abs(p.axes[0]) > 0.08 ? p.axes[0] : 0;
      const b = (i) => (p.buttons[i] ? p.buttons[i].value : 0);
      if (ax || b(7) > 0.05 || b(6) > 0.05 || b(0)) this.mode = this.mode === 'remote' ? 'remote' : 'gamepad';
      steer += Math.sign(ax) * Math.pow(Math.abs(ax), 1.6);
      throttle = Math.max(throttle, b(7)); brake = Math.max(brake, b(6)); hb = Math.max(hb, b(0), b(5)); clutch = clutch || b(4) > 0.5;
      const edge = (i, name) => { const k = 'gp' + i, v = b(i) > 0.5; if (v && !this[k]) this.trig[name] = true; this[k] = v; };
      edge(2, 'shiftDown'); edge(1, 'shiftUp'); edge(3, 'camera'); edge(9, 'pause'); edge(8, 'reset');
      break;
    }
    // touch / tilt
    const T = this.touch;
    if (T.active) { throttle = Math.max(throttle, T.throttle); brake = Math.max(brake, T.brake); hb = Math.max(hb, T.handbrake ? 1 : 0); if (!this.gyroActive) steer += T.steer; }
    if (this.gyroActive && this.mode === 'gyro') { const lim = (34 * Math.PI / 180) / (this.settings.gyroSens || 1); steer += clamp((this.gyro.raw - this.gyro.zero) / lim, -1, 1); }
    // phone controller
    const R = this.remote;
    if (R && R.active) {
      const r = R.state; steer += r.st; throttle = Math.max(throttle, r.th); brake = Math.max(brake, r.br); hb = Math.max(hb, r.hb);
      for (const e of R.take()) { if (e === 'up') this.trig.shiftUp = true; else if (e === 'down') this.trig.shiftDown = true; else if (e === 'cam') this.trig.camera = true; else if (e === 'pause') this.trig.pause = true; else if (e === 'reset') this.trig.reset = true; }
      this.mode = 'remote';
    } else if (this.mode === 'remote') this.mode = isTouchDevice() ? 'touch' : 'keys';
    s.steer = clamp(steer, -1, 1); s.throttle = clamp(throttle, 0, 1); s.brake = clamp(brake, 0, 1); s.handbrake = clamp(hb, 0, 1); s.clutch = clutch;
    for (const k of ['shiftUp', 'shiftDown', 'camera', 'pause', 'reset']) { s[k] = !!this.trig[k]; this.trig[k] = false; }
    if (!this.enabled) { s.steer = s.throttle = s.brake = s.handbrake = 0; s.clutch = false; }
    return s;
  }
}
