// DRIFT WORLD — the instrument cluster, shared by the in-game HUD (bottom right) and the phone controller (top).
// A motorsport digital dash: shift-light bar across the top, a tachometer dome that sweeps over a big gear digit,
// a redline that glows, speed under the gear, brake and throttle bars on the flanks, a parking-brake lamp, and along the
// bottom a two-way drift-angle bar between the angle and boost / tire-slip readouts.
//
//   const dash = createDash(parent, { cls: 'dh-tach' });
//   dash.update({ rpm01, redline, limiter, gear, speed, unit, angle, drifting, grade, slip, boost, throttle, brake, handbrake });
//
// update() is safe to call every frame: every write is guarded by a "did the shown value change" check and touches
// only transform / stroke-dasharray / textContent / className of cached nodes. Fields that are undefined are left alone
// (the pad has no throttle echo, the HUD may have no boost), so both callers can share it.
import { h, clamp } from './pedals.js';

const CX = 160, CY = 150, R = 106, HALF = 100;                       // dome: ±100° around 12 o'clock (viewBox 320×200)
const LEN = R * (2 * HALF) * Math.PI / 180;
const pol = (r, deg) => { const a = deg * Math.PI / 180; return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; };
const arc = (r, a0, a1) => { const [x0, y0] = pol(r, a0), [x1, y1] = pol(r, a1); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
const LEDS = 11, LED_ON = 0.74;                                      // first light at 74% of redline, last at 96%
const A_MAX = 90;                                                    // angle bar: ±90° of slip

function face(redline, dialMax) {
  const f = (rpm) => -HALF + 2 * HALF * rpm / dialMax;
  let s = `<path class="k-track" d="${arc(R, -HALF, HALF)}"/><path class="k-redglow" d="${arc(R, f(redline), HALF)}"/><path class="k-red" d="${arc(R, f(redline), HALF)}"/>`;
  const big = dialMax > 14000, step = big ? 1000 : 500, every = big ? 2000 : 1000;   // [f1] an 18,000 rpm dial: numerals every 2000
  for (let rpm = 0; rpm <= dialMax; rpm += step) {
    const major = rpm % every === 0, a = f(rpm), hot = rpm >= redline;
    const [x0, y0] = pol(major ? R - 19 : R - 14, a), [x1, y1] = pol(R - 9, a);
    s += `<path class="k-tick${major ? ' maj' : ''}${hot ? ' hot' : ''}" d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}"/>`;
    if (major) { const [tx, ty] = pol(R - 29, a); s += `<text class="k-num${hot ? ' hot' : ''}" x="${tx.toFixed(1)}" y="${(ty + 4.5).toFixed(1)}">${rpm / 1000}</text>`; }
  }
  return s;
}

export function createDash(parent, { cls = '' } = {}) {
  const ledX = (i) => 71 + i * 16.4;
  const el = h('div', 'dash ' + cls, parent, `
    <svg viewBox="0 0 320 200" aria-hidden="true">
      <path class="k-plate" d="M26 4H294L317 34V174L297 197H23L3 174V34Z"/>
      <path class="k-edge" d="M23 197H297"/>
      <g class="k-leds">${Array.from({ length: LEDS }, (_, i) => `<rect class="${i < 4 ? 'g' : i < 8 ? 'a' : 'r'}" x="${ledX(i).toFixed(1)}" y="11" width="12.6" height="7" rx="2"/>`).join('')}</g>
      <g class="k-face"></g>
      <path class="k-sweep" d="${arc(R, -HALF, HALF)}"/>
      <g class="k-tip"><path d="M157.6 ${CY - R - 9}h4.8v20h-4.8z"/></g>
      <path class="k-bar-bg" d="M14 60v104M306 60v104"/>
      <path class="k-zone" d="M${160 - 62 * 0.9} 184.5h${(62 - 35) * 0.9}M${160 + 35 * 0.9} 184.5h${(62 - 35) * 0.9}"/>
      <path class="k-abar-bg" d="M79 184.5h162"/>
      <path class="k-amid" d="M160 179v11"/>
      <g class="k-lamp"><circle cx="44" cy="15" r="6.3"/><path d="M35.2 9.6a8.6 8.6 0 0 0 0 10.8M52.8 9.6a8.6 8.6 0 0 1 0 10.8"/><text x="44" y="18.4">P</text></g>
    </svg>
    <i class="k-brk"></i><i class="k-thr"></i>
    <i class="k-ang l"></i><i class="k-ang r"></i>
    <div class="k-gear">N</div>
    <div class="k-speed"><b>0</b><span>KM/H</span></div>
    <div class="k-side l"><span>ANG</span><b>0°</b></div>
    <div class="k-side r"><span>SLIP</span><b>0</b></div>`);
  const q = (s) => el.querySelector(s);
  const n = {
    face: q('.k-face'), sweep: q('.k-sweep'), tip: q('.k-tip'), leds: [...el.querySelectorAll('.k-leds rect')], ledBox: q('.k-leds'),
    gear: q('.k-gear'), spd: q('.k-speed b'), unit: q('.k-speed span'), brk: q('.k-brk'), thr: q('.k-thr'), angL: q('.k-ang.l'), angR: q('.k-ang.r'),
    sideL: q('.k-side.l'), sideLV: q('.k-side.l b'), sideR: q('.k-side.r'), sideRV: q('.k-side.r b'), sideRK: q('.k-side.r span'), hb: q('.k-lamp'),
  };
  const c = {};
  let redline = 0, dialMax = 0;
  const setRedline = (rpm) => {
    rpm = clamp(Math.round(Number(rpm) || 8000), 3000, 20000);   // [f1] up to the formula car's 18,000
    if (rpm === redline) return;
    redline = rpm; dialMax = (Math.floor(rpm / 1000) + 1) * 1000;
    n.face.innerHTML = face(redline, dialMax); c.rf = -1;
  };
  setRedline(8000);

  function update(d) {
    if (d.redline && d.redline !== c.redIn) { c.redIn = d.redline; setRedline(d.redline); }
    // ---- tach sweep + tip + shift lights
    const rpm01 = clamp(d.rpm01 || 0, 0, 1.04);
    const rf = Math.round(clamp(rpm01 * redline / dialMax, 0, 1) * 500) / 500;
    if (rf !== c.rf) {
      c.rf = rf;
      n.sweep.style.strokeDasharray = `${(LEN * rf).toFixed(1)} ${LEN + 4}`;
      n.tip.style.transform = `rotate(${(-HALF + 2 * HALF * rf).toFixed(1)}deg)`;
    }
    const shift = !!d.limiter || rpm01 >= 0.97;
    const lit = shift ? LEDS + 1 : rpm01 < LED_ON ? 0 : Math.min(LEDS, 1 + Math.floor((rpm01 - LED_ON) / ((0.97 - LED_ON) / LEDS)));
    if (lit !== c.lit) {
      c.lit = lit;
      for (let i = 0; i < LEDS; i++) { const on = i < lit; if (on !== c['l' + i]) { c['l' + i] = on; n.leds[i].classList.toggle('on', on); } }
      const sh = lit > LEDS; if (sh !== c.shift) { c.shift = sh; el.classList.toggle('shift', sh); }
    }
    // ---- gear + speed
    const gear = String(d.gear ?? 'N');
    if (gear !== c.gear) { c.gear = gear; n.gear.textContent = gear; n.gear.classList.remove('kick'); void n.gear.offsetWidth; n.gear.classList.add('kick'); }
    const spd = Math.max(0, Math.round(d.speed || 0));
    if (spd !== c.spd) { c.spd = spd; n.spd.textContent = spd; }
    const unit = d.unit || 'KM/H';
    if (unit !== c.unit) { c.unit = unit; n.unit.textContent = unit; }
    // ---- drift angle: number on the left, two-way bar along the bottom, colored by grade
    const ang = clamp(d.angle || 0, -A_MAX, A_MAX), aq = Math.round(ang);
    if (aq !== c.aq) {
      c.aq = aq; n.sideLV.textContent = Math.abs(aq) + '°';
      const k = Math.abs(aq) / A_MAX;
      n.angR.style.transform = `scaleX(${aq > 0 ? k.toFixed(3) : 0})`; n.angL.style.transform = `scaleX(${aq < 0 ? k.toFixed(3) : 0})`;
    }
    const gk = (d.drifting ? 1 : 0) + (d.grade === 'INSANE' ? 3 : d.grade === 'GOOD' ? 2 : 0);   // [score2] the angle tiers
    if (gk !== c.gk) { c.gk = gk; el.classList.toggle('drift', gk > 0); el.classList.toggle('g2', gk >= 2 && gk < 4); el.classList.toggle('g3', gk >= 4); }
    // ---- right readout: boost on turbo cars when the game gives it, else rear tire slip
    const boost = d.boost !== undefined && d.boost !== null, v = boost ? d.boost : d.slip;
    if (v !== undefined && v !== null) {
      const pq = Math.round(clamp(v, 0, 1) * 100), key = (boost ? 'b' : 's') + pq;
      if (key !== c.rk) { c.rk = key; n.sideRV.textContent = pq; n.sideR.classList.toggle('hot', pq >= 70); }
      if (boost !== c.boost) { c.boost = boost; n.sideRK.textContent = boost ? 'BOOST' : 'SLIP'; }
    }
    // ---- pedals + handbrake lamp
    if (d.throttle !== undefined) { const t = Math.round(clamp(d.throttle || 0, 0, 1) * 50); if (t !== c.thr) { c.thr = t; n.thr.style.transform = `scaleY(${t / 50})`; } }
    if (d.brake !== undefined) { const b = Math.round(clamp(d.brake || 0, 0, 1) * 50); if (b !== c.brk) { c.brk = b; n.brk.style.transform = `scaleY(${b / 50})`; } }
    if (d.handbrake !== undefined) { const hb = (Number(d.handbrake) || 0) > 0.5; if (hb !== c.hb) { c.hb = hb; n.hb.classList.toggle('on', hb); } }
  }
  return { el, update, setRedline, reset() { for (const k of Object.keys(c)) delete c[k]; c.rf = -1; } };
}
