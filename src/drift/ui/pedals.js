// DRIFT WORLD — shared control widgets (pedals, handbrake, steering drag zone, hold buttons) used by both the
// on-phone touch layer (touch.js) and the phone-as-controller page (../pad.js), plus the tiny DOM / optional-art
// helpers every UI module needs.
//
// Pointer handling rules (all widgets): one pointer id per widget, setPointerCapture, preventDefault on
// pointerdown + touchstart so nothing scrolls / zooms / selects, release on up / cancel / lostpointercapture.
// `rotated()` → true when the whole UI is CSS-rotated by +90° (the pad page does that in portrait so it works with
// the OS rotation lock on); widgets then read the pointer along the swapped axis.

import { noZoom } from './nozoom.js';

export const h = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const num = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');

const ico = (d, sw = 2.2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICON = {
  pause: ico('<path d="M8 5v14M16 5v14"/>', 3.2),
  camera: ico('<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>'),
  reset: ico('<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4 3.5v4.5h4.5"/>'),
  up: ico('<path d="M5 15l7-7 7 7"/>', 3),
  down: ico('<path d="M5 9l7 7 7-7"/>', 3),
  left: ico('<path d="M15 4l-8 8 8 8"/>', 3),
  right: ico('<path d="M9 4l8 8-8 8"/>', 3),
  center: ico('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
  phone: ico('<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>'),
  star: '<svg viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 4.9 1.3 7.1L12 17.9l-6.3 3.4 1.3-7.1-5.2-4.9 7.1-.9z" fill="currentColor"/></svg>',
};

// ------------------------------------------------------------------------------------------------ optional art
// Files the user may drop into public/drift/art/. art(file) resolves to a usable URL or null (missing / broken),
// probed once with an Image. Everything that uses art must look finished without it.
export const ART_BASE = (import.meta.env && import.meta.env.BASE_URL ? import.meta.env.BASE_URL : './') + 'drift/art/';
const artCache = new Map();
let artOverride = null;
/** dev harness hook: fn(file) → url | null | undefined (undefined = probe the real file) */
export function setArtOverride(fn) { artOverride = fn; artCache.clear(); }
export function art(file) {
  let p = artCache.get(file);
  if (p) return p;
  p = new Promise((res) => {
    const o = artOverride ? artOverride(file) : undefined;
    if (o !== undefined) { res(o); return; }
    const url = ART_BASE + file.replace(/^(pedal_brake|pedal_gas|wheel|handbrake)\.png$/, '$1.webp'), img = new Image();   // [lead] phone art as small WebP (was ~5 MB of PNG on cellular)
    img.onload = () => res(img.naturalWidth > 1 ? url : null);
    img.onerror = () => res(null);
    img.src = url;
  });
  artCache.set(file, p);
  return p;
}
/** resolves once every art probe started so far has finished (dev harness: wait before a snapshot) */
export function artSettled() { return Promise.all([...artCache.values()]); }
/** put <img class=cls> into parent when the file exists; parent gets .has-art (CSS hides the drawn fallback). Resolves to the url or null. */
export function artImg(parent, file, cls = 'art') {
  return art(file).then((url) => {
    if (!url) return null;
    const img = h('img', cls); img.alt = ''; img.draggable = false; img.src = url;
    parent.insertBefore(img, parent.firstChild); parent.classList.add('has-art');
    return url;
  });
}
/** use the file as el's background when it exists; el gets .has-art */
export function artBg(el, file) {
  return art(file).then((url) => {
    if (!url) return false;
    el.style.backgroundImage = `url("${url}")`; el.classList.add('has-art');
    return true;
  });
}

// ------------------------------------------------------------------------------------------------ widgets
// [hx] a touch on an iPhone haptic switch laid over a control (ui/haptics.js) keeps its default: WebKit's switch takes the
// touch on touchstart and ticks on touchend. Scrolling and zoom stay off through touch-action and noZoom().
const onSwitch = (e) => !!(e.target && e.target.classList && e.target.classList.contains('hx-sw'));
const noTouchDefault = (el) => {
  el.addEventListener('touchstart', (e) => { if (e.cancelable && !onSwitch(e)) e.preventDefault(); }, { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
};
const release = (el, fn) => { el.addEventListener('pointerup', fn); el.addEventListener('pointercancel', fn); el.addEventListener('lostpointercapture', fn); };
const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ } };

/**
 * Analogue pedal. Touch height within the pedal = amount; the top 30% is full travel.
 * opts: { kind: 'gas' | 'brake', label, onChange(v 0..1), rotated(), artFile }
 */
export function makePedal(parent, { kind = 'gas', label = '', onChange, rotated, artFile } = {}) {
  const el = h('div', `pd pd-${kind}`, parent, `<div class="pd-plate"><div class="pd-tint"><i class="pd-fill"></i></div><div class="pd-ribs"></div><b class="pd-lab">${label}</b></div>`);
  const plate = el.firstChild;
  // with art, the press level is shown as a tint masked to the pedal's own silhouette
  if (artFile) artImg(plate, artFile, 'pd-art').then((url) => { if (url) { el.classList.add('art'); plate.style.setProperty('--art', `url("${url}")`); } });
  const P = { el, value: 0, id: null };
  let shown = -1;
  const paint = (v) => {
    const q = Math.round(v * 50) / 50;
    if (q === shown) return; shown = q;
    el.style.setProperty('--v', q.toFixed(2));
    el.classList.toggle('on', q > 0);
  };
  const set = (v) => { if (v === P.value) return; P.value = v; paint(v); onChange && onChange(v); };
  const read = (e) => {
    const r = el.getBoundingClientRect();
    const f = rotated && rotated() ? (e.clientX - r.left) / r.width : (r.bottom - e.clientY) / r.height;
    set(clamp(0.1 + 0.9 * (f - 0.05) / 0.65, 0.1, 1));   // any touch gives a little; ≥ 70% of the height is flat out
  };
  noTouchDefault(el);
  el.addEventListener('pointerdown', (e) => { if (P.id !== null) return; e.preventDefault(); e.stopPropagation(); P.id = e.pointerId; capture(el, e); read(e); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === P.id) read(e); });
  release(el, (e) => { if (e.pointerId !== P.id) return; P.id = null; set(0); });
  P.reset = () => { P.id = null; set(0); paint(0); };
  P.set = set;
  paint(0);
  return P;
}

/** Hold-to-pull handbrake lever. The whole box (.hb-zone) is the touch target: size it generously in CSS. opts: { onChange(bool), artFile } */
export function makeHandbrake(parent, { onChange, artFile } = {}) {
  const el = h('div', 'hb', parent, `<i class="hb-zone"></i><div class="hb-base"></div><div class="hb-lever"><i class="hb-grip"></i><i class="hb-btn"></i></div><b class="hb-lab"><span>HANDBRAKE</span><small>HOLD</small></b>`);
  if (artFile) artImg(el, artFile, 'hb-art');
  const H = { el, on: false, id: null };
  const set = (b) => { if (b === H.on) return; H.on = b; el.classList.toggle('on', b); onChange && onChange(b); };
  noTouchDefault(el);
  el.addEventListener('pointerdown', (e) => { if (H.id !== null) return; if (!onSwitch(e)) e.preventDefault(); e.stopPropagation(); H.id = e.pointerId; capture(el, e); set(true); });
  release(el, (e) => { if (e.pointerId !== H.id) return; H.id = null; set(false); });
  H.reset = () => { H.id = null; set(false); };
  return H;
}

/** Tap / hold button. down() fires on pointerdown (no click delay), up() on release. */
export function makeButton(parent, cls, html, down, up) {
  const el = h('div', 'tb ' + cls, parent, html);
  let id = null;
  noTouchDefault(el);
  el.addEventListener('pointerdown', (e) => { if (id !== null) return; if (!onSwitch(e)) e.preventDefault(); e.stopPropagation(); id = e.pointerId; capture(el, e); el.classList.add('on'); down && down(e); });
  release(el, (e) => { if (e.pointerId !== id) return; id = null; el.classList.remove('on'); up && up(e); });
  return el;
}

/**
 * Horizontal steering drag zone that springs back. The drag is relative to where the thumb lands, so there is
 * no dead reach: ±(42% of the track) = full lock. opts: { onChange(v -1..1), rotated(), label }
 */
export function makeSteer(parent, { onChange, rotated, label = 'STEER' } = {}) {
  const el = h('div', 'sz', parent, `<div class="sz-track"><i class="sz-mid"></i><div class="sz-knob"><span>${ICON.left}</span><span>${ICON.right}</span></div></div><b class="sz-lab">${label}</b>`);
  const track = el.firstChild, knob = track.querySelector('.sz-knob');
  const S = { el, value: 0, id: null };
  let o = 0, range = 1;
  const along = (e) => (rotated && rotated() ? e.clientY : e.clientX);
  const set = (v) => {
    if (v === S.value) return; S.value = v;
    knob.style.transform = `translate3d(${(v * range).toFixed(1)}px,0,0)`;
    onChange && onChange(v);
  };
  noTouchDefault(el);
  el.addEventListener('pointerdown', (e) => {
    if (S.id !== null) return; e.preventDefault(); e.stopPropagation();
    S.id = e.pointerId; capture(el, e);
    const r = track.getBoundingClientRect();
    range = Math.max(40, (rotated && rotated() ? r.height : r.width) * 0.42);
    o = along(e) - S.value * range;
    el.classList.add('on');
  });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === S.id) set(clamp((along(e) - o) / range, -1, 1)); });
  release(el, (e) => { if (e.pointerId !== S.id) return; S.id = null; el.classList.remove('on'); set(0); });
  S.reset = () => { S.id = null; el.classList.remove('on'); set(0); knob.style.transform = ''; };
  return S;
}

/** Stop the browser's pinch / double-tap zoom and rubber-banding while a full-screen control layer is up. */
export function guardGestures(el) {
  noZoom();   // the document-wide guard as well (iOS ignores the viewport's user-scalable=no)
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  el.addEventListener('gesturestart', stop); el.addEventListener('gesturechange', stop);
  el.addEventListener('dblclick', stop);
  el.addEventListener('touchmove', stop, { passive: false });
}
