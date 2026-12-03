// On-screen touch controls: throttle slider (right edge), hold-anywhere-to-boost, airbrake + dodge-roll buttons
// (bottom-left), pause / camera (top-right), optional virtual stick (left half) when gyro is off.
// The run HUD (runhud.js, .rhud.touch) keeps its clusters clear of these.
const h = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };

export class TouchControls {
  constructor(root, input) {
    this.input = input;
    this.el = h('div', 'hidden', root); this.el.id = 'touch';
    this.zone = h('div', 'zone', this.el);
    this.hint = h('div', 'boosthint gone', this.el, 'HOLD ANYWHERE TO BOOST');
    this.hintT = 0;
    this.thr = h('div', 'throttle', this.el, `<div class="lab">THROTTLE</div><div class="track"></div><div class="fill"></div><div class="knob"></div>`);
    this.fill = this.thr.querySelector('.fill'); this.knob = this.thr.querySelector('.knob');
    const ico = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
    const rollIco = ico('<path d="M19 12a7 7 0 1 1-2.6-5.4"/><path d="M17 2.5v4.5h-4.5"/>');
    this.brake = h('div', 'tbtn brake', this.el, 'AIR<br>BRAKE');
    this.rollL = h('div', 'tbtn roll l', this.el, ico('<path d="M5 12a7 7 0 1 0 2.6-5.4"/><path d="M7 2.5v4.5h4.5"/>'));
    this.rollR = h('div', 'tbtn roll r', this.el, rollIco);
    this.pause = h('div', 'tbtn small pause', this.el, ico('<path d="M8 5v14M16 5v14"/>', 'stroke-width="3"'));
    this.cam = h('div', 'tbtn small cam', this.el, ico('<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>'));
    this.stickEl = h('div', 'stick hidden', this.el, '<i></i>');
    this.stickKnob = this.stickEl.querySelector('i');
    this.boostTouches = new Set();
    this.stickId = null;
    this.useStick = false;

    const thrSet = (e) => {
      const r = this.thr.getBoundingClientRect();
      const v = 1 - (e.clientY - r.top) / r.height;
      input.setThrottle(v);
    };
    this.thr.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.thr.setPointerCapture(e.pointerId); thrSet(e); });
    this.thr.addEventListener('pointermove', (e) => { if (this.thr.hasPointerCapture(e.pointerId)) thrSet(e); });

    const hold = (el, on, off) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); el.classList.add('on'); on(); });
      const up = (e) => { el.classList.remove('on'); off && off(); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    };
    hold(this.brake, () => (input.touchBrake = true), () => (input.touchBrake = false));
    hold(this.rollL, () => input.triggerBarrelRoll(-1));
    hold(this.rollR, () => input.triggerBarrelRoll(1));
    hold(this.pause, () => input.triggerPause());
    hold(this.cam, () => input.triggerCamera());

    this.zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.useStick && e.clientX < window.innerWidth * 0.5 && this.stickId === null) {
        this.stickId = e.pointerId; this.sx = e.clientX; this.sy = e.clientY;
        this.stickEl.classList.remove('hidden'); this.stickEl.style.left = e.clientX + 'px'; this.stickEl.style.top = e.clientY + 'px';
        this.stickKnob.style.transform = '';
        input.setTouchStick(0, 0, true);
        return;
      }
      this.boostTouches.add(e.pointerId); input.touchBoost = true; this.el.classList.add('boost');
      this.hint.classList.add('gone');
    });
    this.zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      const R = 60;
      let dx = (e.clientX - this.sx) / R, dy = (e.clientY - this.sy) / R;
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      this.stickKnob.style.transform = `translate(${dx * R}px, ${dy * R}px)`;
      input.setTouchStick(dx, dy, true);
    });
    const end = (e) => {
      if (e.pointerId === this.stickId) { this.stickId = null; this.stickEl.classList.add('hidden'); input.setTouchStick(0, 0, false); return; }
      this.boostTouches.delete(e.pointerId); input.touchBoost = this.boostTouches.size > 0;
      if (!input.touchBoost) this.el.classList.remove('boost');
    };
    this.zone.addEventListener('pointerup', end); this.zone.addEventListener('pointercancel', end); this.zone.addEventListener('pointerleave', end);
  }
  show(v, useStick) {
    v = !!v;
    const was = this.visible; this.visible = v;
    this.el.classList.toggle('hidden', !v);
    this.useStick = !!useStick;
    const text = useStick ? 'LEFT THUMB: STEER  ·  RIGHT: HOLD TO BOOST' : 'TILT TO STEER  ·  HOLD ANYWHERE TO BOOST';
    if (this._hintText !== text) { this._hintText = text; this.hint.textContent = text; }
    if (v && !was) {
      // the hint shows briefly each time the controls appear, then gets out of the way
      this.hint.classList.remove('gone');
      clearTimeout(this.hintT); this.hintT = setTimeout(() => this.hint.classList.add('gone'), 5000);
    }
    if (!v) {
      this.input.touchBoost = false; this.input.touchBrake = false; this.boostTouches.clear(); this.input.setTouchStick(0, 0, false);
      this.stickId = null; this.stickEl.classList.add('hidden'); this.el.classList.remove('boost');
      this.brake.classList.remove('on');
    }
  }
  update(throttle) {
    const t = Math.round(throttle * 200) / 2;
    if (t === this._thr) return; this._thr = t;
    const p = t + '%';
    this.fill.style.height = p; this.knob.style.bottom = p;
  }
}
