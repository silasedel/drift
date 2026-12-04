// DRIFT WORLD — no browser zoom on touch screens (the game page and the phone controller page).
//
// iOS Safari ignores `user-scalable=no` / `maximum-scale=1` in the viewport tag (accessibility), and its double-tap zoom
// can still slip through `touch-action` inside CSS-transformed layers (the controller rotates its whole stage in
// portrait). So, once per page, at the document:
//  - gesturestart / gesturechange / gestureend (WebKit's pinch events) are cancelled: no pinch zoom;
//  - a touchmove with two or more fingers is cancelled: no pinch zoom elsewhere either;
//  - a tap that ends within 350 ms of the last one is cancelled (that is what iOS reads as a double tap) and, when it
//    landed on a button, link or any other element (not the 3D canvas), gets its click delivered by hand so a quick second
//    tap still works;
//  - dblclick is cancelled.
// Text fields, sliders and the haptic switches (.hx-sw, see haptics.js: their own touchend must reach WebKit) are left alone.
let done = false;
const EXEMPT = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], .hx-sw';

export function noZoom() {
  if (done || typeof document === 'undefined') return;
  done = true;
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  const opt = { passive: false, capture: true };
  for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(t, stop, opt);
  document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) stop(e); }, opt);
  let lastEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = performance.now(), quick = now - lastEnd < 350;
    lastEnd = now;
    if (!quick || !e.cancelable) return;
    const tg = e.target && e.target.closest ? e.target : null;
    if (tg && tg.closest(EXEMPT)) return;
    e.preventDefault();
    const b = tg && (tg.closest('button, a[href], label, [role="button"]') || (tg.tagName !== 'CANVAS' ? tg : null));
    if (b && !b.disabled) b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }, opt);
}
