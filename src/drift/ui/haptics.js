// DRIFT WORLD — haptics for the phone controller page (pad.js).
//
// Android (Chrome, Firefox, Samsung Internet): navigator.vibrate, so everything can be felt: taps, pedals, shifts, the
// tire-slip rumble, kerbs, wall scrapes and hits streamed from the game, the start of a drift.
//
// iPhone / iPad: Safari has no Vibration API. The only haptic a web page can cause is the system tick WebKit plays when an
// <input type="checkbox" switch> (Safari 17.4+) is toggled. WebKit's rules (Source/WebCore/html/CheckboxSwitch.cpp):
//  - the toggle must come from a trusted click while a user gesture is being processed;
//  - since iOS 26.5 a script-made click (label.click(), input.click()) never ticks, even inside a touch handler;
//  - a real tap on the switch itself does: the switch takes the touch on touchstart and toggles (and ticks) on touchend,
//    also while other fingers are down elsewhere (it only needs one touch on itself).
// So on iOS:
//  1. attach(el) lays a transparent real switch over a control: lifting the finger off it gives one tick, on every iOS
//     version. This is the only path that still works on iOS 26.5 and later; the tick comes on release, never on press.
//  2. On iOS 17.4 - 26.4 a script-made click on a hidden switch also ticks while a touch event is being handled, and WebKit
//     forwards that gesture to first-level timers of up to 1 s. tap() ticks at once inside a touch handler (pedal press),
//     and game events (shift, hit, kerb, scrape, drift start) are queued and played by a short run of timers armed by
//     every touch, i.e. only within ~1 s of the last touch on the screen. Outside that window they cannot be felt.
// Nothing here throws: on browsers without either path every call is a no-op.

const IOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** Safari's own version on iOS (the OS version in the UA is frozen at 18_6 from iOS 26 on); NaN for other iOS browsers */
const safariVer = () => { const m = /Version\/(\d+)\.(\d+)/.exec(navigator.userAgent || ''); return m ? +m[1] + +m[2] / 100 : NaN; };

/**
 * @param {() => boolean} enabled  read on every call (the controller's HAPTICS setting)
 */
export function createHaptics(enabled) {
  const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && !IOS;
  const ver = IOS ? safariVer() : NaN;
  // script-made ticks: iOS whose Safari version is unknown (Chrome / Firefox on iOS) or older than 26.5
  const scripted = IOS && !(ver >= 26.05);
  const kind = canVibrate ? 'vibrate' : IOS ? (scripted ? 'tick' : 'tap') : 'none';
  const sticky = () => !!(navigator.userActivation ? navigator.userActivation.hasBeenActive : true);

  // ---- iOS: one hidden switch for script-made ticks (17.4 - 26.4)
  let lab = null;
  if (scripted && typeof document !== 'undefined') {
    lab = document.createElement('label'); lab.setAttribute('aria-hidden', 'true');
    lab.style.cssText = 'position:fixed;left:-99px;top:-99px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
    const sw = document.createElement('input'); sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
    lab.appendChild(sw); document.body.appendChild(lab);
  }
  let lastTick = 0;
  const tickNow = () => {
    if (!lab) return false;
    const now = performance.now(); if (now - lastTick < 35) return false;   // the Taptic Engine blurs closer ticks into one
    lastTick = now; try { lab.click(); } catch (e) { /* nothing to feel */ }
    return true;
  };
  // queued game events, played inside the gesture window (see 2. above)
  const queue = [];   // { at, n }: n ticks wanted, at = when the event happened
  let winT = [];
  const flush = () => {
    const now = performance.now();
    while (queue.length && now - queue[0].at > 160) queue.shift();   // too late to mean anything: drop
    if (!queue.length) return;
    if (tickNow() && --queue[0].n <= 0) queue.shift();
  };
  const arm = () => {
    if (!lab) return;
    for (const t of winT) clearTimeout(t);
    winT = [];
    // first-level timers only: WebKit does not forward a gesture to a timer set from inside another timer
    for (let ms = 30; ms <= 960; ms += 30) winT.push(setTimeout(flush, ms));
  };
  if (lab) { const o = { capture: true, passive: true }; document.addEventListener('touchstart', arm, o); document.addEventListener('touchend', arm, o); }

  const on = () => { try { return !!enabled(); } catch (e) { return false; } };
  const H = {
    kind,
    /**
     * A control was touched: call from inside the pointer / touch handler. ms = Android vibration (number or pattern),
     * ticks = iPhone ticks (17.4 - 26.4; on 26.5+ the overlay from attach() gives the tick on release).
     */
    tap(ms = 10, ticks = 1) {
      if (!on()) return;
      if (canVibrate) { if (sticky()) try { navigator.vibrate(ms); } catch (e) { /* blocked */ } return; }
      if (lab && tickNow() && ticks > 1) queue.push({ at: performance.now(), n: ticks - 1 });
    },
    /** A game event (no touch behind it): Android vibrates now; iOS plays it only inside the gesture window. */
    event(ms = 20, ticks = 1) {
      if (!on()) return;
      if (canVibrate) { if (sticky()) try { navigator.vibrate(ms); } catch (e) { /* blocked */ } return; }
      if (lab) { queue.push({ at: performance.now(), n: Math.max(1, ticks) }); if (queue.length > 6) queue.splice(0, queue.length - 6); }
    },
    /**
     * iOS: lay a transparent real switch over el (the whole box, or over `over` when the touch target is a child) so a tap
     * on it ticks when the finger lifts. el's own pointer handlers keep working (the events bubble up from the switch).
     */
    attach(el, over) {
      if (!IOS || !el) return null;
      const host = over || el;
      const sw = document.createElement('input'); sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.className = 'hx-sw';
      sw.tabIndex = -1; sw.setAttribute('aria-hidden', 'true');
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      host.appendChild(sw);
      return sw;
    },
    /** true when the event's target is one of the overlay switches (its touchstart / touchend must not be cancelled) */
    isSwitch(e) { const t = e && e.target; return !!(t && t.classList && t.classList.contains('hx-sw')); },
  };
  return H;
}

/** the description under the HAPTICS setting on the controller */
export function hapticsNote(kind) {
  return kind === 'vibrate' ? 'Rumble for slides, kerbs, scrapes and hits; clicks for pedals, buttons and shifts'
    : kind === 'tick' ? 'iPhone: a tick for each button and pedal; game events only right after a touch'
    : kind === 'tap' ? 'iPhone: a tick when you lift off a button (iOS allows no more)'
    : 'Not supported by this browser';
}
