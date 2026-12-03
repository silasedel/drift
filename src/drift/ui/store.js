// DRIFT WORLD — UI-owned persistence (localStorage "driftworld.ui.v1"), separate from the game's save so the
// interface can remember things the game does not track yet: tutorial progress, hint counters, per-car bests per map,
// and (on the phone) the controller's own preferences. Everything degrades to in-memory when storage is unavailable.
const KEY = 'driftworld.ui.v1';
let data = null;
const load = () => {
  if (data) return data;
  data = {};
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') data = s; } catch (e) { /* private mode */ }
  return data;
};
let t = 0, memoryOnly = false;
const save = () => { if (memoryOnly) return; clearTimeout(t); t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ } }, 300); };

export const store = {
  get(k, d) { const v = load()[k]; return v === undefined ? d : v; },
  set(k, v) { load()[k] = v; save(); return v; },
  bump(k) { const o = load(); o[k] = (o[k] || 0) + 1; save(); return o[k]; },
  /** remember a finished run for (map, car); returns { best, isBest } for that car */
  recordRun(map, car, score, stars) {
    if (!map || !car) return { best: null, isBest: false };
    const o = load(), all = o.carBests || (o.carBests = {}), m = all[map] || (all[map] = {}), prev = m[car] || null;
    const isBest = !prev || score > prev.score;
    if (isBest) { m[car] = { score: Math.round(score), stars: stars || 0 }; save(); }
    return { best: prev, isBest };
  },
  carBest(map, car) { const o = load().carBests; return (o && o[map] && o[map][car]) || null; },
  carBests(map) { const o = load().carBests; return (o && o[map]) || {}; },
  /** dev harness: keep everything in memory so mock data never reaches the real game's storage (same origin) */
  memory() { memoryOnly = true; data = {}; },
};
