import * as THREE from 'three';
import { clamp } from './noise.js';

// Unified input: gyro (phone), touch, keyboard, mouse, gamepad.
// Output per frame (read via `state`): pitch, roll, yaw in [-1,1] (positive = nose up / bank right / yaw right),
// throttle [0,1], boost, brake, and one-shot triggers (barrelRoll, camera, pause, recenter).

const zee = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const tmpEuler = new THREE.Euler();
const tmpQ = new THREE.Quaternion();

function deviceQuat(out, alpha, beta, gamma, orient) {
  tmpEuler.set(beta, alpha, -gamma, 'YXZ');
  out.setFromEuler(tmpEuler);
  out.multiply(q1);
  out.multiply(tmpQ.setFromAxisAngle(zee, -orient));
  return out;
}

export const isTouchDevice = () => ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

export class Input {
  constructor(settings) {
    this.settings = settings;
    this.state = { pitch: 0, roll: 0, yaw: 0, throttle: 0.6, boost: false, brake: false, barrelRoll: 0, camera: false, pause: false, recenter: false, any: false };
    this.keys = new Set();
    this.enabled = true;
    this.mode = isTouchDevice() ? 'touch' : 'keyboard';

    // gyro
    this.gyroActive = false;
    this.gyroQ = new THREE.Quaternion();
    this.refQ = null;
    this.relQ = new THREE.Quaternion();
    this.gyro = { pitch: 0, roll: 0, yaw: 0, lastYaw: 0, lastT: 0, yawRate: 0 };
    this.twistCooldown = 0;

    // touch
    this.touchBoost = false;
    this.touchBrake = false;
    this.stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };

    // mouse
    this.mouse = { x: 0, y: 0, active: false };
    this.mouseLocked = false;

    // keyboard double-tap barrel roll
    this.lastTap = { a: 0, d: 0 };

    this._triggers = { barrelRoll: 0, camera: false, pause: false, recenter: false };

    this._onKeyDown = (e) => this.onKey(e, true);
    this._onKeyUp = (e) => this.onKey(e, false);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', () => this.keys.clear());

    document.addEventListener('pointerlockchange', () => {
      this.mouseLocked = document.pointerLockElement != null;
      if (!this.mouseLocked) { this.mouse.x = 0; this.mouse.y = 0; }
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.mouseLocked) return;
      const s = 0.0028 * (this.settings.mouseSens ?? 1);
      this.mouse.x = clamp(this.mouse.x + e.movementX * s, -1, 1);
      this.mouse.y = clamp(this.mouse.y + e.movementY * s, -1, 1);
      const l = Math.hypot(this.mouse.x, this.mouse.y);
      if (l > 1) { this.mouse.x /= l; this.mouse.y /= l; }
    });
    window.addEventListener('mousedown', (e) => {
      if (!this.mouseLocked) return;
      if (e.button === 0) this.keys.add('MouseBoost');
      if (e.button === 2) this.keys.add('MouseBrake');
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.keys.delete('MouseBoost');
      if (e.button === 2) this.keys.delete('MouseBrake');
    });
    window.addEventListener('contextmenu', (e) => { if (this.mouseLocked) e.preventDefault(); });
    window.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      this.state.throttle = clamp(this.state.throttle - Math.sign(e.deltaY) * 0.08, 0, 1);
    }, { passive: true });

    this._onOrient = (e) => this.onOrientation(e);
  }

  get screenOrientation() {
    const so = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
    return THREE.MathUtils.degToRad(so || 0);
  }

  async enableGyro() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') return false;
      }
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        try { await DeviceMotionEvent.requestPermission(); } catch (e) { /* optional */ }
      }
    } catch (e) {
      return false;
    }
    window.removeEventListener('deviceorientation', this._onOrient);
    window.addEventListener('deviceorientation', this._onOrient);
    return await new Promise((res) => {
      let done = false;
      const probe = (e) => {
        if (done) return;
        if (e.alpha == null && e.beta == null) return;
        done = true; window.removeEventListener('deviceorientation', probe);
        this.gyroActive = true; this.mode = 'gyro'; this.refQ = null; res(true);
      };
      window.addEventListener('deviceorientation', probe);
      setTimeout(() => { if (!done) { done = true; window.removeEventListener('deviceorientation', probe); res(false); } }, 1500);
    });
  }

  disableGyro() {
    window.removeEventListener('deviceorientation', this._onOrient);
    this.gyroActive = false;
    if (this.mode === 'gyro') this.mode = 'touch';
  }

  calibrate() { this.refQ = null; }

  onOrientation(e) {
    if (e.alpha == null) return;
    const D = THREE.MathUtils.degToRad;
    deviceQuat(this.gyroQ, D(e.alpha), D(e.beta), D(e.gamma), this.screenOrientation);
    if (!this.refQ) { this.refQ = this.gyroQ.clone(); this.gyro.lastYaw = 0; }
    this.relQ.copy(this.refQ).invert().multiply(this.gyroQ);
    tmpEuler.setFromQuaternion(this.relQ, 'YXZ');
    const now = performance.now() / 1000;
    const yaw = tmpEuler.y;
    const dt = Math.max(0.001, now - (this.gyro.lastT || now - 0.016));
    let dy = yaw - this.gyro.lastYaw;
    if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2;
    this.gyro.yawRate = this.gyro.yawRate * 0.5 + (dy / dt) * 0.5;
    this.gyro.lastYaw = yaw; this.gyro.lastT = now;
    this.gyro.pitch = tmpEuler.x;
    this.gyro.roll = tmpEuler.z;
    this.gyro.yaw = yaw;
    // Twist flick → barrel roll
    if (this.twistCooldown <= 0 && Math.abs(this.gyro.yawRate) > 5.0 * (this.settings.twistThreshold ?? 1)) {
      this._triggers.barrelRoll = this.gyro.yawRate > 0 ? -1 : 1;
      this.twistCooldown = 0.9;
    }
    // Slowly drift the yaw reference so the player's body turning doesn't matter
    if (Math.abs(yaw) > 0.02) {
      const corr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw * Math.min(1, dt * 1.5));
      this.refQ.multiply(corr);
    }
  }

  onKey(e, down) {
    const k = e.code;
    if (down) {
      if (!this.keys.has(k)) {
        if (k === 'KeyC' || k === 'KeyV') this._triggers.camera = true;
        if (k === 'Escape' || k === 'KeyP') this._triggers.pause = true;
        if (k === 'KeyQ') this._triggers.barrelRoll = -1;
        if (k === 'KeyE') this._triggers.barrelRoll = 1;
        const now = performance.now();
        if (k === 'KeyA' || k === 'ArrowLeft') { if (now - this.lastTap.a < 260) this._triggers.barrelRoll = -1; this.lastTap.a = now; }
        if (k === 'KeyD' || k === 'ArrowRight') { if (now - this.lastTap.d < 260) this._triggers.barrelRoll = 1; this.lastTap.d = now; }
      }
      this.keys.add(k);
      if (this.mode !== 'gyro') this.mode = 'keyboard';
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k) && this.enabled) e.preventDefault();
    } else {
      this.keys.delete(k);
    }
  }

  // Touch API used by the HUD's touch layer
  setTouchStick(x, y, active) { this.stick.active = active; this.stick.x = x; this.stick.y = y; }
  setThrottle(v) { this.state.throttle = clamp(v, 0, 1); }
  triggerBarrelRoll(dir) { this._triggers.barrelRoll = dir; }
  triggerCamera() { this._triggers.camera = true; }
  triggerPause() { this._triggers.pause = true; }

  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const dz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);
      const g = {
        roll: dz(p.axes[0] || 0),
        pitch: -dz(p.axes[1] || 0),
        yaw: dz(p.axes[2] || 0),
        thr: -dz(p.axes[3] || 0),
        boost: (p.buttons[7] && p.buttons[7].value > 0.3) || (p.buttons[0] && p.buttons[0].pressed),
        brake: (p.buttons[6] && p.buttons[6].value > 0.3) || (p.buttons[1] && p.buttons[1].pressed),
        lb: p.buttons[4] && p.buttons[4].pressed, rb: p.buttons[5] && p.buttons[5].pressed,
        y: p.buttons[3] && p.buttons[3].pressed, start: p.buttons[9] && p.buttons[9].pressed,
      };
      const prev = this._padPrev || {};
      if (g.lb && !prev.lb) this._triggers.barrelRoll = -1;
      if (g.rb && !prev.rb) this._triggers.barrelRoll = 1;
      if (g.y && !prev.y) this._triggers.camera = true;
      if (g.start && !prev.start) this._triggers.pause = true;
      this._padPrev = g;
      if (Math.abs(g.roll) + Math.abs(g.pitch) + Math.abs(g.yaw) + Math.abs(g.thr) > 0 || g.boost || g.brake) this.mode = 'gamepad';
      return g;
    }
    return null;
  }

  update(dt) {
    const s = this.state, K = this.keys, set = this.settings;
    this.twistCooldown -= dt;
    let pitch = 0, roll = 0, yaw = 0, boost = false, brake = false;
    // keyboard
    const kp = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);   // up = climb (Invert in settings)
    const kr = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0);
    const ky = (K.has('KeyX') ? 1 : 0) - (K.has('KeyZ') ? 1 : 0);
    pitch += kp; roll += kr; yaw += ky;
    if (K.has('KeyR')) s.throttle = clamp(s.throttle + dt * 0.7, 0, 1);
    if (K.has('KeyF')) s.throttle = clamp(s.throttle - dt * 0.7, 0, 1);
    boost = boost || K.has('ShiftLeft') || K.has('ShiftRight') || K.has('MouseBoost');
    brake = brake || K.has('Space') || K.has('MouseBrake');
    if (set.invertPitch) pitch = -pitch;

    // mouse (virtual stick, recenters slowly)
    if (this.mouseLocked) {
      roll += this.mouse.x;
      pitch += -this.mouse.y * (set.invertPitch ? -1 : 1);
      const rc = Math.exp(-dt * 0.9);
      this.mouse.x *= rc; this.mouse.y *= rc;
    }

    // gamepad
    const g = this.pollGamepad();
    if (g) {
      roll += g.roll; pitch += g.pitch * (set.invertPitch ? -1 : 1); yaw += g.yaw;
      if (g.thr) s.throttle = clamp(s.throttle + g.thr * dt * 0.8, 0, 1);
      boost = boost || g.boost; brake = brake || g.brake;
    }

    // gyro
    if (this.gyroActive && this.mode === 'gyro') {
      const sens = set.gyroSens ?? 1;
      const maxRoll = THREE.MathUtils.degToRad(32) / sens;
      const maxPitch = THREE.MathUtils.degToRad(24) / sens;
      const shape = (v) => { const a = clamp(Math.abs(v), 0, 1); const d = 0.06; return a < d ? 0 : Math.sign(v) * Math.pow((a - d) / (1 - d), 1.25); };
      roll += shape(-this.gyro.roll / maxRoll);
      pitch += shape(this.gyro.pitch / maxPitch) * (set.invertPitch ? -1 : 1);
    }

    // phone controller (desktop)
    const R = this.remote;
    if (R && R.active) {
      const r = R.state;
      roll += r.r || 0;
      pitch += (r.p || 0) * (set.invertPitch ? -1 : 1);
      if (typeof r.thr === 'number') s.throttle = clamp(r.thr, 0, 1);
      boost = boost || !!r.b; brake = brake || !!r.br;
      if (R.trig.roll) { this._triggers.barrelRoll = R.trig.roll; R.trig.roll = 0; }
      if (R.trig.cam) { this._triggers.camera = true; R.trig.cam = false; }
      if (R.trig.pause) { this._triggers.pause = true; R.trig.pause = false; }
      if (R.trig.recenter) { this._triggers.recenter = true; R.trig.recenter = false; }
      this.mode = 'remote';
    }

    // touch stick
    if (this.stick.active) {
      roll += this.stick.x;
      pitch += -this.stick.y * (set.invertPitch ? -1 : 1);
    }
    boost = boost || this.touchBoost;
    brake = brake || this.touchBrake;

    s.pitch = clamp(pitch, -1, 1);
    s.roll = clamp(roll, -1, 1);
    s.yaw = clamp(yaw, -1, 1);
    s.boost = boost; s.brake = brake;
    s.barrelRoll = this._triggers.barrelRoll; this._triggers.barrelRoll = 0;
    s.camera = this._triggers.camera; this._triggers.camera = false;
    s.pause = this._triggers.pause; this._triggers.pause = false;
    s.recenter = this._triggers.recenter; this._triggers.recenter = false;
    s.any = boost || brake || Math.abs(s.pitch) + Math.abs(s.roll) > 0.1;
    if (!this.enabled) { s.pitch = s.roll = s.yaw = 0; s.boost = s.brake = false; s.barrelRoll = 0; }
    return s;
  }
}
