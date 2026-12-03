// Yield to the browser between heavy load steps so the loading screen can paint.
// Background pages throttle timers to ~1/s, so when hidden (or in ?dev) we don't yield at all.
// [lead] A setTimeout(0) can run before the browser paints, so the bar froze and then jumped. When the last paint was
// more than 50 ms ago, wait for a real frame (requestAnimationFrame, then a task after its paint); otherwise yield cheaply.
let lastPaint = 0;
export const tick = () => {
  if ((typeof document !== 'undefined' && document.hidden) || globalThis.__DL_FAST) return Promise.resolve();
  const now = performance.now();
  if (now - lastPaint < 50) return new Promise((r) => setTimeout(r, 0));
  return new Promise((r) => requestAnimationFrame(() => setTimeout(() => { lastPaint = performance.now(); r(); }, 0)));
};
