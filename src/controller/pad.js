// Phone controller page. Loaded when the URL has ?pad=CODE (or /pad).
import { Input } from '../core/input.js';
import { probeTransport, openLink } from '../game/link.js';

const h = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };

const CSS = `
#pad { position: fixed; inset: 0; background: radial-gradient(ellipse at 40% 50%, #0b2a35 0%, #03090c 70%); color: #e8f6fa; font-family: 'Rajdhani', sans-serif; overflow: hidden; touch-action: none; pointer-events: auto; }
#pad .connect { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; text-align: center; padding: 24px; }
#pad .connect .code { font-family: 'Orbitron'; font-weight: 900; font-size: 40px; letter-spacing: 0.3em; color: #46e6ff; }
#pad .connect input { font-family: 'Orbitron'; font-size: 30px; letter-spacing: 0.3em; text-transform: uppercase; width: 220px; text-align: center; background: #041016; color: #46e6ff; border: 1px solid rgba(70,230,255,0.4); padding: 10px; }
#pad .bigbtn { font-family: 'Orbitron'; font-weight: 700; letter-spacing: 0.2em; font-size: 16px; padding: 18px 30px; background: #46e6ff; color: #021014; border: none; clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 14px 100%, 0 calc(100% - 14px)); }
#pad .status { font-family: 'Orbitron'; font-size: 11px; letter-spacing: 0.3em; color: #8fb2bd; }
#pad .ctl { position: absolute; inset: 0; }
#pad .boostzone { position: absolute; left: 0; top: 0; bottom: 0; right: 110px; }
#pad .boostzone.on { background: radial-gradient(ellipse at 50% 60%, rgba(70,230,255,0.18), transparent 60%); }
#pad .tilt { position: absolute; left: 50%; top: 52%; width: 200px; height: 200px; transform: translate(-60%, -50%); pointer-events: none; }
#pad .tilt .ring { position: absolute; inset: 0; border: 2px solid rgba(70,230,255,0.35); border-radius: 50%; }
#pad .tilt .ring2 { position: absolute; inset: 30%; border: 1px dashed rgba(70,230,255,0.25); border-radius: 50%; }
#pad .tilt svg { position: absolute; left: 50%; top: 50%; width: 90px; height: 90px; margin: -45px 0 0 -45px; filter: drop-shadow(0 0 10px #46e6ff); }
#pad .thr { position: absolute; right: 22px; top: 16%; bottom: 12%; width: 70px; }
#pad .thr .track { position: absolute; left: 50%; top: 0; bottom: 0; width: 8px; transform: translateX(-50%); background: rgba(70,230,255,0.15); border-radius: 4px; }
#pad .thr .fill { position: absolute; left: 50%; bottom: 0; width: 8px; transform: translateX(-50%); background: #46e6ff; box-shadow: 0 0 14px #46e6ff; border-radius: 4px; }
#pad .thr .knob { position: absolute; left: 50%; width: 46px; height: 46px; transform: translate(-50%, 50%); border-radius: 50%; background: #041016; border: 3px solid #46e6ff; box-shadow: 0 0 16px #46e6ff; }
#pad .thr .lab { position: absolute; top: -24px; width: 100%; text-align: center; font-family: 'Orbitron'; font-size: 10px; letter-spacing: 0.15em; color: #46e6ff; }
#pad .thr .pct { position: absolute; bottom: -24px; width: 100%; text-align: center; font-family: 'Orbitron'; font-size: 11px; color: #fff; }
#pad .btn2 { position: absolute; display: flex; align-items: center; justify-content: center; font-family: 'Orbitron'; font-weight: 700; font-size: 10px; letter-spacing: 0.12em; color: #fff; background: rgba(4,16,22,0.7); border: 2px solid rgba(70,230,255,0.4); border-radius: 50%; }
#pad .btn2.on { background: rgba(255,154,46,0.45); border-color: #ff9a2e; }
#pad .brake { left: 20px; bottom: 20px; width: 92px; height: 92px; border-color: rgba(255,154,46,0.7); }
#pad .rl { left: 124px; bottom: 26px; width: 60px; height: 60px; font-size: 22px; }
#pad .rr { left: 192px; bottom: 26px; width: 60px; height: 60px; font-size: 22px; }
#pad .top { position: absolute; top: 12px; left: 16px; display: flex; gap: 10px; }
#pad .top .btn2 { position: static; width: auto; height: 38px; padding: 0 14px; border-radius: 19px; }
#pad .hudline { position: absolute; top: 14px; left: 50%; transform: translateX(-50%); text-align: center; font-family: 'Orbitron'; }
#pad .hudline .spd { font-size: 30px; font-weight: 700; }
#pad .hudline .u { font-size: 9px; letter-spacing: 0.3em; color: #46e6ff; }
#pad .hudline .bb { width: 160px; height: 5px; margin: 6px auto 0; background: rgba(70,230,255,0.15); }
#pad .hudline .bb i { display: block; height: 100%; background: #46e6ff; }
#pad .msg { position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); font-family: 'Orbitron'; font-size: 10px; letter-spacing: 0.25em; color: #8fb2bd; white-space: nowrap; }
#pad .portrait { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; text-align: center; background: #03090c; font-family: 'Orbitron'; letter-spacing: 0.2em; color: #46e6ff; font-size: 13px; padding: 30px; }
@media (orientation: portrait) { #pad .portrait.need { display: flex; } }
`;

export function startPad(code) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  document.getElementById('game').style.display = 'none';
  const root = h('div', '', document.getElementById('ui')); root.id = 'pad';
  const settings = { gyroSens: 1, invertPitch: false, twistThreshold: 1 };
  const input = new Input(settings);
  input.enabled = true;

  const connectView = h('div', 'connect', root);
  const renderConnect = (note = '') => {
    connectView.innerHTML = `
      <div style="font-family:Orbitron;font-weight:900;font-style:italic;font-size:30px;letter-spacing:0.05em">DRIFTLINE <span style="color:#46e6ff">II</span></div>
      <div class="status">PHONE CONTROLLER</div>
      ${code ? `<div class="code">${code}</div>` : `<input maxlength="4" placeholder="CODE" />`}
      <button class="bigbtn">TAP TO CONNECT</button>
      <div class="status" style="max-width:420px;line-height:1.8">${note || 'HOLD YOUR PHONE SIDEWAYS LIKE A STEERING WHEEL'}</div>`;
    const inp = connectView.querySelector('input');
    connectView.querySelector('.bigbtn').onclick = async () => {
      if (inp) code = inp.value.trim().toUpperCase();
      if (!code || code.length < 4) { renderConnect('ENTER THE 4-LETTER CODE SHOWN ON YOUR COMPUTER'); return; }
      const okP = input.enableGyro();
      // fire-and-forget: these can hang or reject on some browsers
      try { const fs = document.documentElement.requestFullscreen?.(); fs && fs.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch (e) {}
      try { navigator.wakeLock?.request('screen').catch(() => {}); } catch (e) {}
      const ok = await okP;
      if (!ok) { useStick = true; msg.textContent = window.isSecureContext ? 'NO MOTION SENSORS · LEFT: STEER · RIGHT: HOLD TO BOOST' : 'GYRO NEEDS HTTPS · USING TOUCH STICK'; }
      connect();
    };
  };
  renderConnect();

  const ctl = h('div', 'ctl', root);
  ctl.style.display = 'none';
  const boostZone = h('div', 'boostzone', ctl);
  const tilt = h('div', 'tilt', ctl, `<div class="ring"></div><div class="ring2"></div><svg viewBox="0 0 90 90"><path d="M45 10 L80 66 L45 54 L10 66 Z" fill="none" stroke="#46e6ff" stroke-width="4" stroke-linejoin="round"/></svg>`);
  const ship = tilt.querySelector('svg');
  const thr = h('div', 'thr', ctl, `<div class="lab">THROTTLE</div><div class="track"></div><div class="fill"></div><div class="knob"></div><div class="pct"></div>`);
  const brake = h('div', 'btn2 brake', ctl, 'AIRBRAKE');
  const rl = h('div', 'btn2 rl', ctl, '⟲');
  const rr = h('div', 'btn2 rr', ctl, '⟳');
  const top = h('div', 'top', ctl);
  const bRec = h('div', 'btn2', top, 'RECENTER');
  const bCam = h('div', 'btn2', top, 'CAMERA');
  const bPause = h('div', 'btn2', top, 'PAUSE');
  const hud = h('div', 'hudline', ctl, `<div class="spd">0</div><div class="u">KM/H</div><div class="bb"><i></i></div>`);
  const msg = h('div', 'msg', ctl, 'TILT TO STEER · HOLD TO BOOST · TWIST TO ROLL');
  h('div', 'portrait need', root, 'ROTATE YOUR PHONE SIDEWAYS');

  let link = null, throttle = 0.6, boost = false, brakeOn = false, seq = 0, useStick = false;
  const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
  const send = (o) => { if (link) link.send(o); };
  const ev = (e, d) => send({ t: 'ev', e, d });

  const setThr = (e) => { const r = thr.getBoundingClientRect(); throttle = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)); };
  thr.addEventListener('pointerdown', (e) => { e.preventDefault(); thr.setPointerCapture(e.pointerId); setThr(e); });
  thr.addEventListener('pointermove', (e) => { if (thr.hasPointerCapture(e.pointerId)) setThr(e); });
  const holdBtn = (el, down, up) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); down(); navigator.vibrate?.(8); });
    const u = () => { el.classList.remove('on'); up && up(); };
    el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u);
  };
  const touches = new Set();
  boostZone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (useStick && e.clientX < boostZone.clientWidth * 0.5 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; boostZone.setPointerCapture(e.pointerId); return; }
    touches.add(e.pointerId); boost = true; boostZone.classList.add('on');
  });
  boostZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    let x = (e.clientX - stick.ox) / 60, y = (e.clientY - stick.oy) / 60; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    stick.x = x; stick.y = y;
  });
  const bEnd = (e) => {
    if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; return; }
    touches.delete(e.pointerId); boost = touches.size > 0; boostZone.classList.toggle('on', boost);
  };
  boostZone.addEventListener('pointerup', bEnd); boostZone.addEventListener('pointercancel', bEnd);
  holdBtn(brake, () => (brakeOn = true), () => (brakeOn = false));
  holdBtn(rl, () => ev('roll', -1));
  holdBtn(rr, () => ev('roll', 1));
  holdBtn(bRec, () => { input.calibrate(); ev('recenter'); });
  holdBtn(bCam, () => ev('cam'));
  holdBtn(bPause, () => ev('pause'));

  const onMsg = (d) => {
    if (d.t === 'joined') { connectView.style.display = 'none'; ctl.style.display = ''; input.calibrate(); }
    else if (d.t === 'error') { renderConnect(String(d.msg || '').toUpperCase()); connectView.style.display = ''; ctl.style.display = 'none'; link && link.close(); link = null; }
    else if (d.t === 'hud') onHud(d);
    else if (d.t === 'haptic') { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(d.ms); }
    else if (d.t === 'host-left') msg.textContent = 'GAME DISCONNECTED — WAITING...';
    else if (d.t === 'host-back') msg.textContent = 'RECONNECTED';
  };
  const onHud = (d) => {
    hud.querySelector('.spd').textContent = String(Math.round(Number(d.spd) || 0));
    hud.querySelector('.bb i').style.width = (Math.max(0, Math.min(1, Number(d.boost) || 0)) * 100) + '%';
  };
  async function connect() {
    const t = await probeTransport();
    if (!t) { renderConnect('NO LINK AVAILABLE — OPEN THE LINK FROM THE QR CODE ON YOUR COMPUTER'); return; }
    try {
      link = await openLink(t, 'pad', code, { onMsg, onState: onHud, onPeers: (n) => { msg.textContent = n > 0 ? 'CONNECTED · TILT TO STEER · HOLD TO BOOST' : 'WAITING FOR THE GAME ON YOUR COMPUTER…'; } });
      if (t.kind === 'room') onMsg({ t: 'joined' });
    } catch (e) { renderConnect('COULD NOT JOIN — CHECK THE CODE'); }
  }

  let last = performance.now();
  const loop = () => {
    const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
    input.update(dt);
    const s = input.state;
    if (s.barrelRoll) ev('roll', s.barrelRoll);
    let pitch = s.pitch, roll = s.roll;
    if (useStick) { roll = stick.x; pitch = -stick.y; }
    if (link) {
      seq++;
      link.setState({ p: +pitch.toFixed(3), r: +roll.toFixed(3), thr: +throttle.toFixed(3), b: boost, br: brakeOn, seq });
      link.poll && link.poll();
    }
    ship.style.transform = `translate(${roll * 40}px, ${-pitch * 40}px) rotate(${roll * 40}deg)`;
    thr.querySelector('.fill').style.height = (throttle * 100) + '%';
    thr.querySelector('.knob').style.bottom = (throttle * 100) + '%';
    thr.querySelector('.pct').textContent = Math.round(throttle * 100) + '%';
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
