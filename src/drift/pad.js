// DRIFT WORLD — phone-as-controller page. Loaded when the URL has ?pad=CODE (or from USE AS CONTROLLER).
// Landscape, full screen: tilt the phone like a steering wheel, pedals + handbrake under the thumbs.
//
// Protocol (docs/DRIFT_ARCH.md): link.setState({ st, th, br, hb, seq }) streamed every frame,
// link.send({ t: 'ev', e: 'up' | 'down' | 'cam' | 'pause' | 'reset' }) for buttons; the game streams back
// { spd, gear, rpm01, score, mult, slip } (slip drives the haptic rumble), plus { ui: 'menu' | 'drive', scr } which
// switches this page to the menu D-pad layout ({ t: 'ev', e: 'nav', d: 'up' | 'down' | 'left' | 'right' | 'a' | 'b' }).
//
// Steering: the wheel angle is the direction of gravity inside the screen plane, computed from the fused
// deviceorientation angles (identical on iOS and Android, unlike accelerationIncludingGravity whose sign
// differs). It therefore does not matter how far the phone is pitched back, only how it is turned.
// ±60° of wheel = full lock. In portrait (OS rotation lock on) the whole UI is CSS-rotated so it still works.
import './ui/style.css';
import { probeTransport, openLink } from '../game/link.js';
import { store } from './ui/store.js';
import { h, clamp, num, ICON, artImg, artBg, makePedal, makeHandbrake, makeButton, makeSteer, guardGestures } from './ui/pedals.js';

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
// the controller's own preferences live on the phone (store key "pad")
// lock = degrees of phone turn for full input (±1, used by the game as sent); tiltCurve() shapes everything in between
const PREFS = { lefty: false, lock: 30, dead: 1.2, haptics: true };
// [ui] tilt response, u = 0..1 from the dead zone to full lock: linear and gentle to halfway (0.85u), then a cubic Hermite
// that meets it with the same slope (no kink) and climbs to exactly 1.0 at full lock. [sens] Quicker: slope 1.0 to halfway
// (was 0.85) and full lock at 30° (was 41°): 5° 0.13, 10° 0.30, 15° 0.48, 20° 0.68, 25° 0.88, 30°+ 1.00
// (the 41° default gave 10° 0.18, 20° 0.40, 30° 0.69)
export function tiltCurve(u) {
  const K = 0.5, S1 = 1.0, S2 = 0.5;
  if (u <= 0) return 0; if (u >= 1) return 1; if (u <= K) return S1 * u;
  const D = 1 - K, t = (u - K) / D, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * S1 * K + (t3 - 2 * t2 + t) * S1 * D + (-2 * t3 + 3 * t2) + (t3 - t2) * S2 * D;
}
const WHEEL_SVG = `<svg viewBox="0 0 200 200" aria-hidden="true">
  <circle class="w-rim" cx="100" cy="100" r="86"/>
  <path class="w-spoke" d="M18 96h58l10 10H22zM182 96h-58l-10 10h64zM90 120h20l6 62H84z"/>
  <circle class="w-hub" cx="100" cy="102" r="26"/>
  <path class="w-top" d="M92 6h16v18H92z"/>
  <text class="w-txt" x="100" y="108">DW</text></svg>`;

/**
 * @param {string} code  4-letter room code (may be empty: the connect screen asks for it)
 * @param {object} [opts] dev hooks: { root, link: async (handlers, code) => link }  (fake transport for the harness)
 */
export function startPad(code, opts = {}) {
  const host = opts.root || document.getElementById('ui') || document.body;
  const canvas = document.getElementById('game'); if (canvas) canvas.style.display = 'none';
  const root = h('div', 'pd-root', host); root.id = 'pad';
  const stage = h('div', 'pd-stage', root);
  guardGestures(root);
  // full-screen capability (Android Chrome, iPad: yes; iPhone Safari: no, unless installed to the home screen)
  const fsTarget = document.documentElement;
  const canFullscreen = !!(fsTarget.requestFullscreen || fsTarget.webkitRequestFullscreen);
  const standalone = !!(navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches));
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

  // ---- orientation: rotate the UI ourselves when the page is stuck in portrait
  const mq = window.matchMedia ? window.matchMedia('(orientation: portrait)') : null;
  let rot = false;
  const applyRot = () => { rot = !!(mq && mq.matches) && !opts.noRotate; root.classList.toggle('rot', rot); };
  applyRot();
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', applyRot); else if (mq.addListener) mq.addListener(applyRot); }
  const rotated = () => rot;
  const screenAngle = () => { const a = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : 0); return a + (rot ? 90 : 0); };

  // ---- state
  const S = { st: 0, th: 0, br: 0, hb: 0 };
  let link = null, seq = 0, joined = false, everJoined = false, retries = 0, retryT = 0, disposed = false;
  let mode = 'drag', tiltSeen = false, listening = false, motion = 'unknown';
  let phiRaw = 0, phi = 0, zero = 0, flat = false, dragSteer = 0;
  let limiter = false, limT = 0, capCk = false;
  let lastHud = 0, slip = 0, rumbleT = 0, sendT = 0, lastSent = '', keepT = 0, hostGone = false;
  const active = () => !!(navigator.userActivation ? navigator.userActivation.hasBeenActive : true);
  const P = Object.assign({}, PREFS, store.get('pad', {}));
  if (P.lockV !== 5) { P.lock = PREFS.lock; P.dead = PREFS.dead; P.lockV = 5; }   // [sens] v5: the quicker tilt curve, full lock at 30° (everyone moves to it once)
  // ---- haptics. Android: navigator.vibrate. iOS Safari has no vibrate(): toggling a hidden <input type="checkbox" switch>
  //      through its label plays one light system tick (Safari 17.4+), so patterns there are short runs of ticks.
  const canVibrate = typeof navigator.vibrate === 'function';
  let iosTick = null;
  if (!canVibrate && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) {
    const lab = document.createElement('label'); lab.setAttribute('aria-hidden', 'true'); lab.style.cssText = 'position:fixed;left:-99px;top:-99px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
    const sw = document.createElement('input'); sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1; lab.appendChild(sw); document.body.appendChild(lab);
    iosTick = () => { try { lab.click(); } catch (e) { /* older Safari: nothing happens */ } };
  }
  const hapticKind = canVibrate ? 'vibrate' : iosTick ? 'tick' : 'none';
  let lastTick = 0;
  /** ms = Android vibration length (or pattern); ticks = how many taps the same event gets on iPhone */
  const buzz = (ms, ticks = 1) => {
    if (!P.haptics || !active()) return;
    try {
      if (canVibrate) navigator.vibrate(ms);
      else if (iosTick) { const now = performance.now(); if (now - lastTick < 40) return; lastTick = now; iosTick(); for (let k = 1; k < ticks; k++) setTimeout(iosTick, k * 60); }
    } catch (e) { /* unsupported */ }
  };
  const HAPTIC = { tap: () => buzz(10), hbOn: () => buzz([0, 28, 30, 18], 2), hbOff: () => buzz(8), shift: () => buzz(14), limiter: () => buzz(9), hit: (ms) => buzz(clamp(ms || 40, 20, 220), ms > 100 ? 4 : 2) };
  const send = (o) => { if (link) link.send(o); };
  const ev = (e) => () => { send({ t: 'ev', e }); HAPTIC.tap(); };

  // ---- connect screen
  const cv = h('div', 'pd-connect', stage, `
    <div class="pd-cbg"></div>
    <div class="fm-logo mid"><span class="w"><span class="a">DRIFT</span><span class="b">WORLD</span></span><i class="sl"></i></div>
    <div class="pd-k">PHONE CONTROLLER</div>
    <div class="pd-coderow"><input class="fm-codein" maxlength="4" placeholder="CODE" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" /></div>
    <div class="pd-btns"><button class="fm-b primary big pd-go"><span>CONNECT</span></button><button class="fm-b big pd-motion"><span>ENABLE TILT STEERING</span></button></div>
    <div class="pd-note"></div>
    <div class="pd-fsnote hidden">For full screen: Share &gt; Add to Home Screen</div>`);
  artImg(cv.querySelector('.fm-logo'), 'logo.png', 'fm-logo-img');
  artBg(cv.querySelector('.pd-cbg'), 'title.jpg');
  const codeIn = cv.querySelector('input'), goBtn = cv.querySelector('.pd-go'), motionBtn = cv.querySelector('.pd-motion'), note = cv.querySelector('.pd-note');
  codeIn.value = code;
  codeIn.setAttribute('value', code);
  const needsPermission = !!(window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission === 'function');
  motionBtn.classList.toggle('hidden', !needsPermission);
  const DEFAULT_NOTE = 'PHONE CONTROLLER READY';
  const setNote = (t, bad) => { note.textContent = t || DEFAULT_NOTE; note.classList.toggle('bad', !!bad); };
  setNote('');

  // ---- controller
  const ctl = h('div', 'pd-ctl hidden', stage);
  const top = h('div', 'pd-top', ctl);
  const tl = h('div', 'pd-tl', top);
  makeButton(tl, 'pd-b', ICON.pause + '<b>PAUSE</b>', ev('pause'));
  makeButton(tl, 'pd-b', ICON.camera + '<b>CAM</b>', ev('cam'));
  makeButton(tl, 'pd-b', ICON.reset + '<b>RESET</b>', ev('reset'));
  const read = h('div', 'pd-read', top, `<div class="r-gear">N</div><div class="r-mid"><div class="r-spd"><b>0</b><span>KM/H</span></div><div class="r-rpm"><i></i></div></div><div class="r-ang off"><b>0</b><span>ANGLE</span></div><div class="r-score"><span>SCORE</span><b>0</b></div><div class="r-mult">×1</div>`);
  const tr = h('div', 'pd-tr', top);
  const recenter = () => { zero = clamp(phiRaw, -30, 30); HAPTIC.tap(); tip('CENTERED', 1.2); };
  makeButton(tr, 'pd-b pd-center', ICON.center + '<b>CENTER</b>', recenter);
  makeButton(tr, 'pd-b pd-setbtn', '<b>SETUP</b>', () => openSetup(true));
  const status = h('div', 'pd-status', ctl, '<i></i><span>CONNECTING…</span>');
  const statusT = status.querySelector('span');

  const brake = makePedal(ctl, { kind: 'brake', label: 'BRAKE', rotated, artFile: 'pedal_brake.png', onChange: (v) => { S.br = v; } });
  const hb = makeHandbrake(ctl, { artFile: 'handbrake.png', onChange: (b) => { S.hb = b ? 1 : 0; ctl.classList.toggle('hb-on', b); if (b) HAPTIC.hbOn(); else HAPTIC.hbOff(); } });
  const gas = makePedal(ctl, { kind: 'gas', label: 'GAS', rotated, artFile: 'pedal_gas.png', onChange: (v) => { S.th = v; } });
  const shift = h('div', 'pd-shift', ctl);
  // gearbox toggle and clutch kick appear only when the game says it understands them (stream fields `man` / `cap`)
  const transBtn = makeButton(shift, 'pd-trans hidden', '<b>AUTO</b><small>GEARBOX</small>', () => { send({ t: 'ev', e: 'trans' }); HAPTIC.tap(); setMan(!manual); });
  makeButton(shift, 'pd-up', ICON.up + '<b>UP</b>', ev('up'));
  makeButton(shift, 'pd-down', ICON.down + '<b>DOWN</b>', ev('down'));
  const clutchBtn = makeButton(ctl, 'pd-clutch hidden', '<b>CLUTCH</b><small>KICK</small>', () => { S.ck = 1; HAPTIC.tap(); }, () => { S.ck = 0; });
  let manual = null;
  function setMan(m) { manual = !!m; transBtn.classList.remove('hidden'); transBtn.querySelector('b').textContent = manual ? 'MANUAL' : 'AUTO'; shift.classList.toggle('auto', !manual); }

  const mid = h('div', 'pd-mid', ctl, `<i class="pd-notch"></i><div class="pd-wheel">${WHEEL_SVG}</div><div class="pd-lock"><i></i></div><div class="pd-hint"></div>`);
  const wheel = mid.querySelector('.pd-wheel'), lockI = mid.querySelector('.pd-lock i'), hint = mid.querySelector('.pd-hint');
  artImg(wheel, 'wheel.png', 'pd-wheel-img');
  const drag = makeSteer(ctl, { rotated, label: 'STEER', onChange: (v) => { dragSteer = v; } });

  // ---- [padnav] menu controller: while the game shows a menu (title, garage, maps, settings, pause, results) the game's
  // stream carries ui: 'menu' and the pedals give way to a D-pad + A / SELECT under the right thumb and BACK under the
  // left. Sends { t: 'ev', e: 'nav', d: 'up' | 'down' | 'left' | 'right' | 'a' | 'b' }. Tilt keeps streaming (the garage
  // turns the show car's front wheels with it); the pedals and handbrake are released.
  const SCR = { title: 'TITLE', main: 'MAIN MENU', garage: 'GARAGE', cargrid: 'ALL CARS', maps: 'CHOOSE A MAP', settings: 'SETTINGS', controls: 'CONTROLS', connect: 'PHONE CONTROLLER', credits: 'CREDITS', pause: 'PAUSED', results: 'RESULTS', leaderboards: 'LEADERBOARDS', modal: 'MENU' };
  const menuEl = h('div', 'pd-menu', ctl, `
    <div class="pm-side pm-l"></div>
    <div class="pm-mid"><div class="fm-logo mid"><span class="w"><span class="a">DRIFT</span><span class="b">WORLD</span></span><i class="sl"></i></div>
      <div class="pm-scr">MENU</div>
      <div class="pm-help"><span><i class="pm-k dp"></i>MOVE</span><span><i class="pm-k ka">A</i>SELECT</span><span><i class="pm-k kb">${ICON.left}</i>BACK</span></div></div>
    <div class="pm-side pm-r"></div>`);
  artImg(menuEl.querySelector('.fm-logo'), 'logo.png', 'fm-logo-img');
  const scrEl = menuEl.querySelector('.pm-scr');
  const nav = (d) => send({ t: 'ev', e: 'nav', d });
  makeButton(menuEl.querySelector('.pm-l'), 'pm-back', `<i>${ICON.left}</i><b>BACK</b>`, () => { nav('b'); buzz(14); });
  // D-pad: one pad, read by where the thumb is (like a rocker): sliding from one arm to the next presses the next,
  // a held arm repeats after 0.4 s. Each new press gets a click of vibration.
  const dpad = h('div', 'pm-dpad', menuEl.querySelector('.pm-r'), `<i class="pm-arm u">${ICON.up}</i><i class="pm-arm d">${ICON.down}</i><i class="pm-arm l">${ICON.left}</i><i class="pm-arm r">${ICON.right}</i><i class="pm-hub"></i>`);
  makeButton(menuEl.querySelector('.pm-r'), 'pm-a', '<b>A</b><small>SELECT</small>', () => { nav('a'); buzz(18); });
  const DIRN = { u: 'up', d: 'down', l: 'left', r: 'right' };
  let dpId = null, dpDir = '', dpRep = 0;
  const dpSet = (k) => {
    if (k === dpDir) return;
    dpad.classList.remove('u', 'd', 'l', 'r'); dpDir = k; clearTimeout(dpRep);
    if (!k) return;
    dpad.classList.add(k); nav(DIRN[k]); buzz(12);
    const rep = (ms) => { dpRep = setTimeout(() => { if (dpDir !== k) return; nav(DIRN[k]); buzz(5); rep(110); }, ms); };
    rep(400);
  };
  const dpRead = (e) => {
    const r = dpad.getBoundingClientRect(), sx = e.clientX - (r.left + r.width / 2), sy = e.clientY - (r.top + r.height / 2);
    const x = rotated() ? sy : sx, y = rotated() ? -sx : sy, R = Math.max(r.width, r.height) / 2;   // into the stage's (landscape) axes
    if (Math.hypot(x, y) < R * 0.16) return dpDir;                    // the hub: keep whatever is pressed
    return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'r' : 'l') : (y > 0 ? 'd' : 'u');
  };
  dpad.addEventListener('pointerdown', (e) => { if (dpId !== null) return; e.preventDefault(); e.stopPropagation(); dpId = e.pointerId; try { dpad.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ } dpSet(dpRead(e)); });
  dpad.addEventListener('pointermove', (e) => { if (e.pointerId === dpId) dpSet(dpRead(e)); });
  const dpUp = (e) => { if (e.pointerId !== dpId) return; dpId = null; dpSet(''); };
  dpad.addEventListener('pointerup', dpUp); dpad.addEventListener('pointercancel', dpUp); dpad.addEventListener('lostpointercapture', dpUp);
  let menuOn = false;
  function setMenu(on, scr) {
    if (scr !== undefined && scr !== shown.scr) { shown.scr = scr; scrEl.textContent = SCR[scr] || 'MENU'; }
    on = !!on; if (on === menuOn) return;
    menuOn = on; ctl.classList.toggle('menu', on);
    gas.reset(); brake.reset(); hb.reset(); S.th = 0; S.br = 0; S.hb = 0; S.ck = 0; dpSet(''); dpId = null;
    buzz(on ? 8 : [0, 12, 50, 12], on ? 1 : 2);
  }

  const rd = { gear: read.querySelector('.r-gear'), spd: read.querySelector('.r-spd b'), unit: read.querySelector('.r-spd span'), rpm: read.querySelector('.r-rpm i'), rpmBox: read.querySelector('.r-rpm'), score: read.querySelector('.r-score b'), mult: read.querySelector('.r-mult'), ang: read.querySelector('.r-ang'), angV: read.querySelector('.r-ang b') };
  const DD = { rpm01: 0, gear: 'N', speed: 0, unit: 'KM/H', throttle: 0, brake: 0, handbrake: 0, slip: 0, angle: 0 };   // what the dash shows
  const shown = {};

  function setMode(m, user) {
    if (m === 'tilt' && !tiltSeen) { if (user) { requestMotion(); tip(needsPermission && motion !== 'granted' ? 'TILT NEEDS MOTION ACCESS' : window.isSecureContext ? 'NO MOTION SENSOR FOUND' : 'TILT NEEDS AN HTTPS LINK', 4); } m = 'drag'; }
    mode = m;
    ctl.classList.toggle('tilt', m === 'tilt'); ctl.classList.toggle('drag', m !== 'tilt');
    syncSetup();
    drag.reset(); dragSteer = 0;
  }
  let hintShown = null, tipText = '', tipT = 0;
  function setHint(t) { if (t === hintShown) return; hintShown = t; hint.textContent = t; hint.classList.toggle('off', !t); }
  /** short message over the wheel (calibration, mode changes); the "phone is flat" warning wins while it applies */
  function tip(text, secs = 3) { tipText = text; tipT = secs; }

  // ---- setup sheet: layout, steering mode, tilt range, dead zone, vibration, calibration (all stored on the phone)
  const setup = h('div', 'pd-setup hidden', stage, `<div class="ps-panel">
    <div class="ps-h"><b>CONTROLLER SETUP</b><button class="fm-b primary ps-close" type="button"><span>DONE</span></button></div>
    <div class="ps-row" data-k="lefty"><label>LAYOUT<small>Which thumb gets the throttle</small></label><div class="fm-seg"><button data-v="0" type="button">GAS RIGHT</button><button data-v="1" type="button">GAS LEFT</button></div></div>
    <div class="ps-row" data-k="mode"><label>STEERING<small>Turn the phone like a wheel, or drag</small></label><div class="fm-seg"><button data-v="tilt" type="button">TILT</button><button data-v="drag" type="button">DRAG</button></div></div>
    <div class="ps-row" data-k="lock"><label>TILT FOR FULL LOCK<small>Smaller = quicker steering</small></label><div class="fm-seg"><button data-v="24" type="button">24°</button><button data-v="30" type="button">30°</button><button data-v="38" type="button">38°</button></div></div>
    <div class="ps-row" data-k="dead"><label>DEAD ZONE<small>Ignore small wobbles around center</small></label><div class="fm-seg"><button data-v="0" type="button">OFF</button><button data-v="2" type="button">SMALL</button><button data-v="5" type="button">LARGE</button></div></div>
    <div class="ps-row" data-k="haptics"><label>VIBRATION<small>${hapticKind === 'vibrate' ? 'Rumble for tire slip, handbrake, shifts and hits' : hapticKind === 'tick' ? 'Light taps for handbrake, shifts, limiter and hits' : 'Not supported by this browser'}</small></label><div class="fm-seg"><button data-v="1" type="button">ON</button><button data-v="0" type="button">OFF</button></div></div>
    <div class="ps-row" data-k="fs"><label>FULL SCREEN<small>${canFullscreen ? 'Hide the browser bars' : standalone ? 'Running as an app' : 'On iPhone: Share > Add to Home Screen'}</small></label><div class="fm-seg">${canFullscreen ? '<button data-v="1" type="button">GO FULL SCREEN</button>' : ''}</div></div>
    <div class="ps-foot"><button class="fm-b ps-cal" type="button"><span>SET CENTER NOW</span></button><span>Hold the phone the way you will drive, then tap.</span></div>
  </div>`);
  function syncSetup() {
    const cur = { lefty: P.lefty ? '1' : '0', mode, lock: String(P.lock), dead: String(P.dead), haptics: P.haptics ? '1' : '0' };
    setup.querySelectorAll('.ps-row').forEach((r) => r.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === cur[r.dataset.k])));
    ctl.classList.toggle('lefty', !!P.lefty);
  }
  function openSetup(on) { setup.classList.toggle('hidden', !on); if (on) { syncSetup(); gas.reset(); brake.reset(); hb.reset(); } }
  setup.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('ps-close')) { openSetup(false); return; }
    if (b.classList.contains('ps-cal')) { zero = clamp(phiRaw, -30, 30); buzz(15); b.querySelector('span').textContent = 'CENTER SET'; setTimeout(() => { b.querySelector('span').textContent = 'SET CENTER NOW'; }, 1200); return; }
    const row = b.closest('.ps-row'); if (!row) return;
    const k = row.dataset.k, v = b.dataset.v;
    if (k === 'fs') { goFull(); return; }
    if (k === 'mode') { userChoseDrag = v === 'drag'; setMode(v, true); }
    else { P[k] = k === 'lefty' || k === 'haptics' ? v === '1' : Number(v); store.set('pad', P); if (k === 'haptics' && P.haptics) buzz(25); }
    syncSetup();
  });

  // ---- motion
  function onOri(e) {
    if (e.beta === null || e.beta === undefined || e.gamma === null || e.gamma === undefined) return;
    const b = e.beta * D2R, g = e.gamma * D2R;
    const gx = Math.cos(b) * Math.sin(g), gy = -Math.sin(b);          // gravity in device axes (x right, y up)
    const A = screenAngle() * D2R, ca = Math.cos(A), sa = Math.sin(A);
    const sx = gx * ca - gy * sa, sy = gx * sa + gy * ca;             // … in screen axes
    flat = Math.hypot(sx, sy) < 0.3;
    if (!flat) phiRaw = Math.atan2(sx, -sy) * R2D;
    if (!tiltSeen) { tiltSeen = true; motion = 'granted'; if (!userChoseDrag) setMode('tilt'); }
  }
  let userChoseDrag = false;
  async function requestMotion() {
    try {
      const DO = window.DeviceOrientationEvent;
      if (DO && typeof DO.requestPermission === 'function') {
        const r = await DO.requestPermission();
        if (r !== 'granted') { motion = 'denied'; return false; }
        motion = 'granted';
      }
    } catch (e) { motion = 'denied'; return false; }
    if (!listening) { listening = true; window.addEventListener('deviceorientation', onOri); }
    motionBtn.classList.add('done');
    return true;
  }
  if (!needsPermission) requestMotion();   // Android / desktop: no prompt, just listen

  // ---- full screen + wake lock (fire and forget; both can hang or reject)
  let wake = null;
  const wakeLock = () => { try { navigator.wakeLock && navigator.wakeLock.request('screen').then((w) => { wake = w; }).catch(() => {}); } catch (e) { /* unsupported */ } };
  const goFull = () => {
    try {
      if (!isFull()) {
        const fs = fsTarget.requestFullscreen ? fsTarget.requestFullscreen({ navigationUI: 'hide' }) : fsTarget.webkitRequestFullscreen ? fsTarget.webkitRequestFullscreen() : null;
        fs && fs.then && fs.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
      }
    } catch (e) { /* unsupported */ }
    wakeLock();
  };
  // iPhone Safari cannot make a page full screen; installed to the home screen it runs without the browser bars (manifest.webmanifest)
  if (!canFullscreen && !standalone && /iP(hone|od)/.test(navigator.userAgent)) cv.querySelector('.pd-fsnote').classList.remove('hidden');
  // the manifest is linked from index.html; make sure it is there when the page was reached some other way
  if (!document.head.querySelector('link[rel="manifest"]')) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = './manifest.webmanifest'; document.head.appendChild(l); }
  let firstTouch = false;
  const onFirst = () => { if (firstTouch) return; firstTouch = true; if (!opts.link) goFull(); };
  root.addEventListener('pointerdown', onFirst);
  // browsers drop out of full screen on their own (rotation, a swipe): the next tap anywhere goes back in
  root.addEventListener('pointerup', () => { if (firstTouch && !opts.link && canFullscreen && !isFull()) goFull(); });
  const onVis = () => { if (document.visibilityState === 'visible' && firstTouch && !opts.link) wakeLock(); };
  document.addEventListener('visibilitychange', onVis);

  // ---- link
  const setStatus = (t, cls) => { if (shown.status === t) return; shown.status = t; statusT.textContent = t; status.className = 'pd-status ' + (cls || ''); };
  const showConnect = (msg, bad) => { joined = false; cv.classList.remove('hidden'); ctl.classList.add('hidden'); setNote(msg, bad); goBtn.disabled = false; };
  function onMsg(d) {
    if (!d) return;
    if (d.t === 'joined') {
      joined = true; everJoined = true; retries = 0; hostGone = false; lastHud = performance.now();
      cv.classList.add('hidden'); ctl.classList.remove('hidden');
      zero = 0; setStatus('CONNECTED', 'ok');
    } else if (d.t === 'error') {
      try { link && link.close(); } catch (e) { /* gone */ } link = null; joined = false;
      if (everJoined && retries < 15) { retries++; setStatus('RECONNECTING…', 'bad'); clearTimeout(retryT); retryT = setTimeout(connect, 2000); }
      else showConnect(String(d.msg || 'COULD NOT JOIN').toUpperCase(), true);
    } else if (d.t === 'hud') onHud(d);
    else if (d.t === 'haptic') HAPTIC.hit(d.ms);
    else if (d.t === 'host-left') { hostGone = true; setStatus('GAME DISCONNECTED — WAITING…', 'bad'); }
    else if (d.t === 'host-back') { hostGone = false; lastHud = performance.now(); setStatus('CONNECTED', 'ok'); }
  }
  function onHud(d) {
    lastHud = performance.now(); hostGone = false;
    if (d.ui !== undefined) setMenu(d.ui === 'menu', d.scr);   // [padnav] the game says which layout
    const mph = String(d.unit || '').toLowerCase() === 'mph', spd = Math.round((Number(d.spd) || 0) * (mph ? 0.621371 : 1));
    if (spd !== shown.spd) { shown.spd = spd; rd.spd.textContent = spd; }
    const un = mph ? 'MPH' : 'KM/H'; if (un !== shown.unit) { shown.unit = un; rd.unit.textContent = un; }
    const gear = String(d.gear ?? 'N');
    if (gear !== shown.gear) { if (shown.gear !== undefined && gear !== 'N' && gear !== '0') HAPTIC.shift(); shown.gear = gear; rd.gear.textContent = gear === '0' ? 'N' : gear === '-1' ? 'R' : gear; }
    limiter = d.lim !== undefined ? !!d.lim : (Number(d.rpm01) || 0) >= 0.985;
    if (d.man !== undefined && !!d.man !== manual) setMan(d.man);
    if (d.cap !== undefined) { const ck = String(d.cap).includes('ck'); if (ck !== capCk) { capCk = ck; clutchBtn.classList.toggle('hidden', !ck); } }
    const rpm = Math.round(clamp(Number(d.rpm01) || 0, 0, 1) * 50);
    if (rpm !== shown.rpm) { shown.rpm = rpm; rd.rpm.style.transform = `scaleX(${rpm / 50})`; rd.rpmBox.classList.toggle('hot', rpm >= 46); }
    if (d.pr !== undefined && !!d.pr !== read.classList.contains('practice')) read.classList.toggle('practice', !!d.pr);   // [ui] practice maps: no score on the phone
    const score = Math.round(Number(d.score) || 0);
    if (score !== shown.score) { shown.score = score; rd.score.textContent = num(score); }
    const mult = Math.round((Number(d.mult) || 1) * 10) / 10;
    if (mult !== shown.mult) { shown.mult = mult; rd.mult.textContent = '×' + (mult % 1 ? mult.toFixed(1) : mult); rd.mult.classList.toggle('big', mult >= 2); }
    slip = clamp(Number(d.slip) || 0, 0, 1);
    // optional drift fields (ang: slip angle in degrees, drift: 0/1, grade): shown when the game streams them
    if (d.ang !== undefined) {
      const a = Math.round(Math.abs(Number(d.ang) || 0)), on = !!d.drift, g = String(d.grade || '');
      if (a !== shown.ang) { shown.ang = a; rd.angV.textContent = a + '°'; }
      const cls = 'r-ang' + (on ? ' on' : '') + (g === 'INSANE' ? ' g3' : g === 'GREAT' ? ' g2' : '');
      if (cls !== shown.angCls) { shown.angCls = cls; rd.ang.className = cls; }
    }
  }
  const handlers = {
    onMsg,
    onState: onHud,
    onPeers: (n) => { hostGone = n <= 0; if (joined) setStatus(n > 0 ? 'CONNECTED' : 'WAITING FOR THE GAME…', n > 0 ? 'ok' : 'bad'); },
  };
  async function connect() {
    if (disposed) return;
    try {
      if (opts.link) { link = await opts.link(handlers, code); onMsg({ t: 'joined' }); return; }
      const t = await probeTransport();
      if (!t) { showConnect('NO LINK HERE — OPEN THE LINK FROM THE QR CODE ON YOUR COMPUTER', true); return; }
      link = await openLink(t, 'pad', code, handlers);
      if (t.kind === 'room') onMsg({ t: 'joined' });
    } catch (e) {
      if (everJoined && retries < 15) { retries++; clearTimeout(retryT); retryT = setTimeout(connect, 2000); }
      else showConnect('COULD NOT JOIN — CHECK THE CODE', true);
    }
  }
  codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); codeIn.classList.remove('bad'); });
  goBtn.addEventListener('click', () => {
    code = codeIn.value.trim().toUpperCase();
    if (code.length !== 4) { codeIn.classList.add('bad'); setNote('ENTER THE 4-LETTER CODE SHOWN ON YOUR COMPUTER', true); return; }
    codeIn.blur(); onFirst();
    requestMotion();                       // inside the tap: iOS only grants motion access from a gesture
    goBtn.disabled = true; setNote('CONNECTING…');
    if (link) { try { link.close(); } catch (e) { /* gone */ } link = null; }
    everJoined = false; retries = 0;
    connect();
  });
  motionBtn.addEventListener('click', async () => {
    const ok = await requestMotion();
    setNote(ok ? 'TILT STEERING READY' : 'MOTION ACCESS DENIED — YOU CAN STILL STEER BY DRAGGING', !ok);
  });

  // ---- frame
  function tick(dt) {
    dt = clamp(dt || 0, 0, 0.1);
    let st;
    if (mode === 'tilt') {
      const target = clamp(phiRaw - zero, -90, 90);
      phi += (target - phi) * (1 - Math.exp(-dt / 0.02));   // light smoothing only: sensor jitter out, little lag
      // dead zone around center, then rescale so full lock is still reached at P.lock degrees
      const a = Math.abs(phi), dz = Math.min(P.dead, P.lock - 5);
      // [ui] gentle and precise around center, steep past ~25°, exactly 1.0 at P.lock (tiltCurve above)
      const u = clamp(a <= dz ? 0 : (a - dz) / (P.lock - dz), 0, 1);
      st = Math.sign(phi) * tiltCurve(u);
      if (tipT > 0) tipT -= dt;
      setHint(flat ? 'TIP THE PHONE UP TO STEER' : tipT > 0 ? tipText : '');
    } else { st = dragSteer; phi = st * P.lock; if (tipT > 0) tipT -= dt; setHint(tipT > 0 ? tipText : ''); }
    S.st = st;
    const wq = Math.round(clamp(phi, -90, 90) * 2) / 2;
    if (wq !== shown.w) { shown.w = wq; wheel.style.transform = `rotate(${wq}deg)`; }
    const lq = Math.round(st * 50);
    if (lq !== shown.l) { shown.l = lq; lockI.style.transform = `translate3d(${lq}%,0,0)`; mid.classList.toggle('full', Math.abs(lq) >= 50); }

    const now = performance.now();
    if (link) {
      // stream at up to 60 Hz while changing, 10 Hz keep-alive when still (the host treats > 0.8 s of silence as gone)
      sendT += dt; keepT += dt;
      const msg = `${st.toFixed(3)},${S.th.toFixed(2)},${S.br.toFixed(2)},${S.hb},${S.ck || 0}`;
      const minGap = link.kind === 'room' ? 0.033 : link.kind === 'net' ? 0.02 : 0.008;
      if ((msg !== lastSent && sendT >= minGap) || keepT >= 0.1) {
        lastSent = msg; sendT = 0; keepT = 0; seq++;
        const o = { st: +st.toFixed(3), th: +S.th.toFixed(2), br: +S.br.toFixed(2), hb: S.hb, seq };
        if (capCk) o.ck = S.ck ? 1 : 0;
        link.setState(o);
      }
      if (link.poll) link.poll();
      if (joined && !hostGone) setStatus(now - lastHud > 6000 ? 'GAME NOT RESPONDING…' : 'CONNECTED', now - lastHud > 6000 ? 'bad' : 'ok');
    }
    // tire-slip rumble: short pulses, longer and closer together the more the tires slide
    if (slip > 0.12 && now - lastHud < 600) {
      rumbleT -= dt;
      if (rumbleT <= 0) { buzz(Math.round(6 + slip * 26)); rumbleT = (canVibrate ? 0.14 : 0.2) - slip * 0.07; }
    } else rumbleT = 0;
    // rev limiter: a quick, even patter
    if (limiter && now - lastHud < 600) { limT -= dt; if (limT <= 0) { HAPTIC.limiter(); limT = 0.11; } } else limT = 0;
  }
  let last = performance.now(), raf = 0;
  const loop = (now) => { if (disposed) return; tick((now - last) / 1000); last = now; raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  setMode('drag');

  if (code.length === 4 && opts.autoConnect) { goBtn.disabled = true; connect(); }

  return {
    el: root, state: S, tick,
    /** dev: feed a wheel angle in degrees as if the phone were turned */
    setTilt(deg) { phiRaw = deg; flat = false; if (!tiltSeen) { tiltSeen = true; } setMode('tilt'); phi = clamp(deg - zero, -90, 90); },
    openSetup, prefs: P, hapticKind, canFullscreen,
    feed: onMsg,
    get mode() { return mode; },
    get menu() { return menuOn; },
    dispose() {
      disposed = true; cancelAnimationFrame(raf); clearTimeout(retryT);
      window.removeEventListener('deviceorientation', onOri); document.removeEventListener('visibilitychange', onVis);
      try { link && link.close(); } catch (e) { /* gone */ }
      try { wake && wake.release(); } catch (e) { /* gone */ }
      root.remove();
    },
  };
}
