// Yield to the browser between heavy load steps so the loading screen can paint.
// Background pages throttle timers to ~1/s, so when hidden (or in ?dev) we don't yield at all.
export const tick = () => ((typeof document !== 'undefined' && document.hidden) || globalThis.__DL_FAST ? Promise.resolve() : new Promise((r) => setTimeout(r, 0)));
