// Driving input: keyboard, gamepad, on-screen touch pedals, tilt steering and the phone controller, merged into
// one state { steer (-1..1, + right), throttle, brake, handbrake (0..1), clutch, shiftUp, shiftDown, camera, pause, reset, horn }.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
import { MouseSteer } from './mousesteer.js';   // [ui] Settings → Steering: MOUSE / TRACKPAD
// [device] the one answer to "phone / tablet (touch UI) or computer (keyboard, mouse, gamepad, phone-as-controller)?"
// Settings → Device: 'auto' | 'computer' | 'touch'. Auto calls it a phone / tablet only when the screen is touch, the
// browser says mobile or the only pointer is coarse with no fine pointer and no hover anywhere (a touchscreen laptop
// with a trackpad, mouse or keyboard dock is a computer). In Auto a real key press or mouse move flips it to computer.
let devicePref = 'auto', autoTouch = null;
const devListeners = new Set();
const mq = (q) => { try { return typeof matchMedia === 'function' && matchMedia(q).matches; } catch (e) { return false; } };
export function detectTouchDevice() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (!(('ontouchstart' in window) || navigator.maxTouchPoints > 0)) return false;   // no touch screen at all
  const uad = navigator.userAgentData;
  if (uad && uad.mobile === true) return true;                                      // Chromium on a phone / Android tablet
  if (mq('(any-pointer: fine)') || mq('(any-hover: hover)')) return false;            // a trackpad or mouse is there: computer
  if (mq('(pointer: coarse)')) return true;                                          // touch is the only way in
  return /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent || '') || Math.min(screen.width || 0, screen.height || 0) < 600;
}
export const isTouchDevice = () => (devicePref === 'computer' ? false : devicePref === 'touch' ? true : (autoTouch ?? (autoTouch = detectTouchDevice())));
export const devicePreference = () => devicePref;
/** fn(isTouch) runs whenever the decision changes (the setting, or Auto noticing a keyboard / mouse) */
export function onDeviceChange(fn) { devListeners.add(fn); return () => devListeners.delete(fn); }
function devNotify(was) {
  const now = isTouchDevice();
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('dw-touch', now);
  if (now !== was) for (const fn of devListeners) { try { fn(now); } catch (e) { console.warn(e); } }
}
export function setDevicePref(p) {
  const was = autoTouch === null && devicePref === 'auto' ? null : isTouchDevice();
  devicePref = p === 'computer' || p === 'touch' ? p : 'auto';
  if (devicePref === 'auto') autoTouch = detectTouchDevice();
  devNotify(was === null ? isTouchDevice() : was);
}
if (typeof window !== 'undefined' && typeof addEventListener === 'function') {
  const toComputer = () => { if (devicePref !== 'auto' || !isTouchDevice()) return; autoTouch = false; devNotify(true); };
  addEventListener('keydown', (e) => {
    const t = e.target, tag = t && t.tagName;
    if (!e.isTrusted || tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable) || e.key === 'Unidentified' || e.key === 'Process') return;   // on-screen keyboards type into fields
    toComputer();
  }, true);
  addEventListener('pointermove', (e) => { if (e.isTrusted && e.pointerType === 'mouse' && (e.movementX || e.movementY)) toComputer(); }, true);
  // a keyboard dock / trackpad attached or detached: Auto looks again
  for (const q of ['(any-pointer: fine)', '(any-hover: hover)']) {
    try { const m = matchMedia(q); const f = () => { if (devicePref !== 'auto') return; const was = isTouchDevice(); autoTouch = detectTouchDevice(); devNotify(was); }; if (m.addEventListener) m.addEventListener('change', f); else if (m.addListener) m.addListener(f); } catch (e) { /* old browser */ }
  }
}

// ---- input shaping (pure functions: dev/driftrig.mjs drives the physics through the same code)
// keyboard steering ramp: cur → toward key (-1 | 0 | 1)
// [steer] progressive: a tap is a small input (about a third), a held key keeps building to full lock in ~0.26 s (faster spun the marginal street cars in a 120 km/h slalom).
// Letting go centres at once; the other key crosses back through zero quickly, then builds the same way.
export function keyRamp(cur, key, dt) {
  if (key === 0) return cur + clamp(-cur, -16 * dt, 16 * dt);
  if (cur !== 0 && Math.sign(key) !== Math.sign(cur)) return cur + clamp(key - cur, -28 * dt, 28 * dt);
  const a = Math.abs(cur), rate = a < (KEY_TAP ?? 0.3) ? 9 : (KEY_BUILD ?? 2.2);
  return cur + clamp(key - cur, -rate * dt, rate * dt);
}
export let KEY_TAP = 0.35, KEY_BUILD = 3.6;   // [sens] a little quicker to lock (was 0.3 / 3.0)
export function setKeyRamp(tap, build) { KEY_TAP = tap; KEY_BUILD = build; }
// gamepad stick: small dead zone, then a curve that keeps the center fine and still reaches full lock
// [sens] more steering per stick travel: dead zone 0.08 -> 0.06, 0.7x + 0.3x^3 -> 0.85x + 0.15x^3 (half stick 0.33 -> 0.42)
export function padCurve(ax) { const a = Math.abs(ax); if (a < 0.06) return 0; const x = (a - 0.06) / 0.94; return Math.sign(ax) * (0.85 * x + 0.15 * x * x * x); }
// tilt / phone steering: a One-Euro filter. Still hands → heavy smoothing (sensor noise never reaches the front
// wheels); a quick flick → almost none (no added lag when you countersteer). st = { x, dx }.
export function tiltFilter(st, raw, dt, minCut = 4, beta = 14) {
  if (st.x === undefined || !(dt > 0)) { st.x = raw; st.dx = 0; return raw; }
  const aD = 1 - Math.exp(-dt * 2 * Math.PI * 3), dx = (raw - st.x) / dt; st.dx += (dx - st.dx) * aD;
  const cut = minCut + beta * Math.abs(st.dx), a = 1 - Math.exp(-dt * 2 * Math.PI * cut);
  st.x += (raw - st.x) * a; return st.x;
}
// tilt response: a hair of dead zone and a gentle curve around center
export function tiltCurve(x) { const a = Math.abs(x); if (a < 0.012) return 0; return Math.sign(x) * Math.min(1, (a - 0.012) / 0.988); }
// degrees of tilt for full lock on the device's own sensor (was 34), and the gain on the phone controller's steering:
// the pad sends -1..1 over ITS "tilt for full lock" (40/60/80 degrees), so x3 makes those about 13/20/27 degrees.
export const TILT_FULL_DEG = 13, PHONE_GAIN = 3, TOUCH_GAIN = 2.0;   // [sens] quicker: 17 -> 13 deg, touch 1.7 -> 2.0
// used by the rig's keyboard model
export function shapeKeys(ks, key, thr, brk, dt) { ks.steer = keyRamp(ks.steer, key, dt); ks.throttle = thr; ks.brake = brk; ks.digital = true; return ks; }

export class DriveInput {
  constructor(settings) {
    this.settings = settings; this.keys = new Set(); this.trig = {}; this.enabled = true;
    this.state = { steer: 0, digital: false, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false, camera: false, pause: false, reset: false, horn: false };   // [horn] horn: held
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
    // keyboard: a held key reaches full in about a tenth of a second, a tap is a small correction, letting go
    // centers at once, and reversing is quicker still. (The vehicle turns "full" into the front tires' peak at any
    // speed when assist is on, so the same press means the same thing at 40 or 200 km/h.)
    const kd = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0);
    this.keySteer = keyRamp(this.keySteer, kd, dt);
    steer += this.keySteer;
    let digital = kd !== 0 || Math.abs(this.keySteer) > 0.02;
    if (has('ArrowUp', 'KeyW')) throttle = 1;
    if (has('ArrowDown', 'KeyS')) brake = 1;
    if (has('Space')) hb = 1;
    if (has('ShiftLeft', 'ShiftRight')) clutch = true;
    let horn = has('KeyH');   // [horn] H, held (the menus use H only while a menu is open)
    // gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = Math.abs(p.axes[0]) > 0.08 ? p.axes[0] : 0;
      const b = (i) => (p.buttons[i] ? p.buttons[i].value : 0);
      if (ax || b(7) > 0.05 || b(6) > 0.05 || b(0)) this.mode = this.mode === 'remote' ? 'remote' : 'gamepad';
      steer += padCurve(ax); if (ax) digital = false;
      throttle = Math.max(throttle, b(7)); brake = Math.max(brake, b(6)); hb = Math.max(hb, b(0), b(5)); clutch = clutch || b(4) > 0.5;
      const edge = (i, name) => { const k = 'gp' + i, v = b(i) > 0.5; if (v && !this[k]) this.trig[name] = true; this[k] = v; };
      edge(2, 'shiftDown'); edge(1, 'shiftUp'); edge(3, 'camera'); edge(9, 'pause'); edge(8, 'reset');
      if (b(10) > 0.5) horn = true;   // [horn] L3 (left-stick press): free while driving
      break;
    }
    // touch / tilt
    const T = this.touch;
    if (T.active) { throttle = Math.max(throttle, T.throttle); brake = Math.max(brake, T.brake); hb = Math.max(hb, T.handbrake ? 1 : 0); if (!this.gyroActive) steer += clamp(T.steer * (this.settings.touchGain ?? TOUCH_GAIN), -1, 1); }
    if (this.gyroActive && this.mode === 'gyro') { const lim = (TILT_FULL_DEG * Math.PI / 180) / (this.settings.gyroSens || 1); steer += tiltCurve(tiltFilter(this._tf || (this._tf = {}), clamp((this.gyro.raw - this.gyro.zero) / lim, -1, 1), dt)); }
    // phone controller
    const R = this.remote;
    if (R && R.active) {
      // [lead] phone steering used as sent: the phone already smooths it and sets the tilt for full lock (no extra gain, curve or lag)
      const r = R.state; steer += clamp(+r.st || 0, -1, 1); throttle = Math.max(throttle, r.th); brake = Math.max(brake, r.br); hb = Math.max(hb, r.hb);
      for (const e of R.take()) { if (e === 'up') this.trig.shiftUp = true; else if (e === 'down') this.trig.shiftDown = true; else if (e === 'cam') this.trig.camera = true; else if (e === 'pause') this.trig.pause = true; else if (e === 'reset') this.trig.reset = true; }
      this.mode = 'remote';
    } else if (this.mode === 'remote') this.mode = isTouchDevice() ? 'touch' : 'keys';
    // [ui] mouse / trackpad steering (a setting): only while no phone controller or touch layer is driving
    const MS = typeof window !== 'undefined' ? (this.mouse || (this.mouse = new MouseSteer())) : null;
    const ms = MS && MS.update(dt, this.settings, !(R && R.active) && !T.active && !this.gyroActive);
    if (ms) { steer += ms.steer; throttle = Math.max(throttle, ms.throttle); brake = Math.max(brake, ms.brake); }
    if (T.active || (this.gyroActive && this.mode === 'gyro') || (R && R.active) || ms) digital = digital && Math.abs(steer - this.keySteer) < 0.02;
    s.digital = digital;                                             // [hd] steering is coming from keys (read by Vehicle.step)
    s.steer = clamp(steer, -1, 1); s.throttle = clamp(throttle, 0, 1); s.brake = clamp(brake, 0, 1); s.handbrake = clamp(hb, 0, 1); s.clutch = clutch;
    s.horn = horn;
    for (const k of ['shiftUp', 'shiftDown', 'camera', 'pause', 'reset']) { s[k] = !!this.trig[k]; this.trig[k] = false; }
    if (!this.enabled) { s.steer = s.throttle = s.brake = s.handbrake = 0; s.clutch = false; s.horn = false; }
    return s;
  }
}
