// DRIFT WORLD — on-screen controls for playing ON a phone (landscape).
//   right edge  : tall throttle pedal (touch height = amount, top 30% flat out)
//   left edge   : brake pedal (same) + a big hold-to-pull HANDBRAKE lever beside it
//   bottom mid  : steering drag zone that springs back (hidden in tilt-steering mode)
//   top left    : pause / camera / reset          beside the throttle: shift ▲▼ (manual gearbox only)
// Writes input.touch = { steer, throttle, brake, handbrake } and calls input.trigger(name).
// The drift HUD (.dh.touch) keeps its clusters clear of these zones.
import './style.css';
import { h, ICON, makePedal, makeHandbrake, makeButton, makeSteer, guardGestures } from './pedals.js';

export class TouchDrive {
  constructor(root, input) {
    this.input = input;
    const T = this.state = input.touch || (input.touch = {});   // the game may own the object (it adds .active)
    T.steer = 0; T.throttle = 0; T.brake = 0; T.handbrake = false;
    const el = this.el = h('div', 'td hidden', root);
    guardGestures(el);
    const trig = (n) => () => { try { input.trigger && input.trigger(n); } catch (e) { console.warn(e); } };
    const buzz = (ms) => { try { navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive && navigator.vibrate(ms); } catch (e) { /* unsupported */ } };

    this.gas = makePedal(el, { kind: 'gas', label: 'GAS', artFile: 'pedal_gas.png', onChange: (v) => { T.throttle = v; } });
    this.brake = makePedal(el, { kind: 'brake', label: 'BRAKE', artFile: 'pedal_brake.png', onChange: (v) => { T.brake = v; } });
    this.hb = makeHandbrake(el, { artFile: 'handbrake.png', onChange: (b) => { T.handbrake = b; if (b) buzz(12); } });
    this.steer = makeSteer(el, { onChange: (v) => { if (!this.gyro) T.steer = v; } });

    const top = h('div', 'td-top', el);
    makeButton(top, 'td-pause', ICON.pause, trig('pause'));
    makeButton(top, 'td-cam', ICON.camera, trig('camera'));
    makeButton(top, 'td-reset', ICON.reset, trig('reset'));
    // gearbox toggle: flips settings.transmission (the game reads it every frame) and tells the game so it can save it
    this.transBtn = makeButton(top, 'td-trans', '<b>AUTO</b>', () => {
      const S = input.settings; if (!S) return;
      S.transmission = S.transmission === 'manual' ? 'auto' : 'manual';
      this.setManual(S.transmission === 'manual'); trig('transmission')();
    });
    this.shift = h('div', 'td-shift hidden', el);
    makeButton(this.shift, 'td-up', ICON.up + '<b>UP</b>', () => { buzz(8); trig('shiftUp')(); });
    makeButton(this.shift, 'td-down', ICON.down + '<b>DOWN</b>', () => { buzz(8); trig('shiftDown')(); });
    this.hint = h('div', 'td-hint gone', el);

    this.visible = false; this.gyro = false; this.manual = false;
    this._hintT = 0;
  }

  /** show / hide the layer. opts.gyro = true → tilt steering, the drag zone is hidden. */
  show(b, opts = {}) {
    b = !!b;
    const gyro = !!(opts && opts.gyro);
    const was = this.visible;
    this.visible = b;
    this.el.classList.toggle('hidden', !b);
    // settings.touchLayout 'left' mirrors the pedals (the HUD mirrors its tachometer to match)
    this.el.classList.toggle('lefty', !!(this.input.settings && this.input.settings.touchLayout === 'left'));
    if (b && this.input.settings) this.setManual(this.input.settings.transmission === 'manual');
    if (gyro !== this.gyro || !was) {
      this.gyro = gyro;
      this.el.classList.toggle('gyro', gyro);
      this.steer.reset(); this.state.steer = 0;
    }
    if (b && !was) {
      const text = gyro ? 'TILT THE PHONE TO STEER' : 'DRAG HERE TO STEER';
      if (this._hint !== text) { this._hint = text; this.hint.textContent = text; }
      this.hint.classList.remove('gone');
      clearTimeout(this._hintT); this._hintT = setTimeout(() => this.hint.classList.add('gone'), 4500);
    }
    if (!b && was) this.release();
  }

  /** shift buttons are only useful (and only shown) with the manual gearbox */
  setManual(b) {
    b = !!b;
    if (b === this.manual) return; this.manual = b;
    this.shift.classList.toggle('hidden', !b);
    this.transBtn.querySelector('b').textContent = b ? 'MANUAL' : 'AUTO';
    this.el.classList.toggle('manual', b);
  }

  /** let go of everything (pause, results, hide) */
  release() {
    this.gas.reset(); this.brake.reset(); this.hb.reset(); this.steer.reset();
    const T = this.state; T.steer = 0; T.throttle = 0; T.brake = 0; T.handbrake = false;
  }
}
