// DRIFT WORLD — mouse / trackpad steering (Settings → Steering: MOUSE / TRACKPAD), used when no phone is connected.
// The pointer's horizontal position across the window is the wheel: the middle of the window is straight ahead, a small
// dead zone sits around it, and full lock is reached MOUSE_SPAN of the window width either side of the middle (divided by
// the sensitivity setting, never further out than the window edge, so full lock is always reachable). In between the
// curve is 0.7u + 0.3u³ ([sens] was 0.55u + 0.45u³): gentle and precise around the center, steep toward full lock. An absolute position (not pointer lock) means the
// wheel stays where you leave it, holding a slide needs no constant motion, and a trackpad works the same as a mouse.
// Gas and brake stay on the keyboard, or on the mouse buttons when chosen (left = gas, right = brake).
// While it drives, the cursor is hidden over the game and a thin steering bar sits low in the middle of the screen.
// No DOM access at import time: the physics rig (dev/driftrig.mjs) imports input.js, and with it this file, under node.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const MOUSE_DEAD = 0.03, MOUSE_SPAN = 0.29, MOUSE_SENS = 1.25;   // [sens] quicker: span 0.34 -> 0.29 (full lock 23% of the width out), dead 0.035 -> 0.03;   // span at sensitivity 1; the default sensitivity puts full lock 27% of the width out
/** -1..1 pointer offset (1 = full-lock distance) → steering: a small dead zone, then 0.7u + 0.3u³ (reaches exactly 1) */
export function mouseCurve(x, dead = MOUSE_DEAD) {
  const a = Math.abs(x), u = clamp(a <= dead ? 0 : (a - dead) / (1 - dead), 0, 1);
  return Math.sign(x) * (0.7 * u + 0.3 * u * u * u);
}

const CSS = `
.ms-ind { position: fixed; left: 50%; bottom: calc(env(safe-area-inset-bottom, 0px) + 1.15rem); z-index: 30; width: 19rem; height: 1.1rem; margin-left: -9.5rem; pointer-events: none;
  opacity: 0; transition: opacity 0.3s ease; --s: 0; --a: 0; }
body.ms-drive.ingame:not(:has(.fm-pause, .fm-results, .fm-loading)) .ms-ind { opacity: calc(0.42 + var(--a) * 0.45); }
.ms-ind::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: 2px; margin-top: -1px;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.5) 12%, rgba(255, 255, 255, 0.5) 88%, rgba(255, 255, 255, 0)); }
.ms-ind .ms-dz { position: absolute; left: 50%; top: 50%; width: calc(var(--dz, 0.035) * 100%); height: 0.5rem; margin: -0.25rem 0 0 calc(var(--dz, 0.035) * -50%); background: rgba(255, 255, 255, 0.16); }
.ms-ind .ms-c { position: absolute; left: 50%; top: 0.1rem; bottom: 0.1rem; width: 2px; margin-left: -1px; background: rgba(255, 255, 255, 0.7); }
.ms-ind .ms-k { position: absolute; left: 50%; top: 0; width: 0.42rem; height: 100%; margin-left: -0.21rem; background: #fff; border-radius: 1px;
  transform: translateX(calc(var(--s) * 9.3rem)) skewX(-14deg); box-shadow: 0 0 0.5rem rgba(0, 0, 0, 0.6), 0 0 calc(var(--a) * 0.9rem) var(--acc, #ff2d55); }
.ms-ind.full .ms-k { background: var(--acc, #ff2d55); }
.ms-ind .ms-l, .ms-ind .ms-r { position: absolute; top: 0.2rem; bottom: 0.2rem; width: 1px; background: rgba(255, 255, 255, 0.35); }
.ms-ind .ms-l { left: 0.2rem; } .ms-ind .ms-r { right: 0.2rem; }
body.ms-drive.ingame:not(:has(.fm-pause, .fm-results, .fm-panel, .fm-loading)), body.ms-drive.ingame:not(:has(.fm-pause, .fm-results, .fm-panel, .fm-loading)) canvas { cursor: none; }
@media (pointer: coarse) { .ms-ind { display: none; } }
`;

export class MouseSteer {
  constructor() {
    this.px = null; this.st = 0; this.gas = false; this.brake = false; this.on = false; this.el = null; this.shown = { s: null, a: null, f: null };
    const inGame = () => document.body.classList.contains('ingame');
    const uiTarget = (t) => t && t.closest && t.closest('button, a, input, select, textarea, label, .fm-screen, .fm-page, .fm-panel, .fm-modal');
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') this.px = e.clientX; }, { passive: true });
    addEventListener('mousedown', (e) => {
      if (!this.on || !this.pedals || !inGame() || uiTarget(e.target)) return;
      if (e.button === 0) this.gas = true; else if (e.button === 2) this.brake = true; else return;
      e.preventDefault();
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.gas = false; else if (e.button === 2) this.brake = false; });
    addEventListener('contextmenu', (e) => { if (this.on && this.pedals && inGame() && !uiTarget(e.target)) e.preventDefault(); });
    addEventListener('blur', () => { this.gas = this.brake = false; });
  }
  ensureEl() {
    if (this.el) return this.el;
    if (!document.getElementById('ms-style')) { const s = document.createElement('style'); s.id = 'ms-style'; s.textContent = CSS; document.head.appendChild(s); }
    const el = this.el = document.createElement('div'); el.className = 'ms-ind'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i class="ms-l"></i><i class="ms-dz"></i><i class="ms-c"></i><i class="ms-r"></i><b class="ms-k"></b>';
    el.style.setProperty('--dz', MOUSE_DEAD);
    document.body.appendChild(el);
    return el;
  }
  /** settings.steerInput === 'mouse' and no phone / touch driving → { steer, throttle, brake }; otherwise null */
  update(dt, settings, allowed) {
    const on = !!allowed && settings && settings.steerInput === 'mouse';
    if (on !== this.on) {
      this.on = on; document.body.classList.toggle('ms-drive', on);
      if (on) this.ensureEl(); else { this.gas = this.brake = false; this.st = 0; }
    }
    if (!on) return null;
    this.pedals = settings.mousePedals === 'buttons';
    if (settings.mouseSensV !== 2) { if (settings.mouseSens === 1 || settings.mouseSens == null) settings.mouseSens = MOUSE_SENS; settings.mouseSensV = 2; }   // the old default (1) moves to the new one
    const w = innerWidth || 1, span = Math.min(0.5, MOUSE_SPAN / clamp(+settings.mouseSens || MOUSE_SENS, 0.4, 2.5));   // full lock never past the window edge
    const raw = this.px === null ? 0 : clamp((this.px - w / 2) / (w * span), -1, 1);
    const target = mouseCurve(raw);
    this.st += (target - this.st) * (1 - Math.exp(-Math.max(0, dt) / 0.03));   // a touch of smoothing: no stair-steps from a coarse mouse
    if (Math.abs(this.st - target) < 1e-4) this.st = target;
    const el = this.el, sq = Math.round(this.st * 200) / 200, aq = Math.round(Math.abs(this.st) * 20) / 20, full = Math.abs(this.st) > 0.985;
    if (el) {
      if (sq !== this.shown.s) { this.shown.s = sq; el.style.setProperty('--s', sq); }
      if (aq !== this.shown.a) { this.shown.a = aq; el.style.setProperty('--a', aq); }
      if (full !== this.shown.f) { this.shown.f = full; el.classList.toggle('full', full); }
    }
    return { steer: this.st, throttle: this.pedals && this.gas ? 1 : 0, brake: this.pedals && this.brake ? 1 : 0 };
  }
}
