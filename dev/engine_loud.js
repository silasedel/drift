// [loud] Engine loudness per car, measured silently: every roster car renders the same full-load programme through
// DriftAudio in an OfflineAudioContext (dev/engine_eval.js, nothing reaches the speakers, master dynamics off), and the
// energy of the two full-throttle pulls is reported in dB. Used to fill CAR_CAL in src/drift/audio.js:
//   const m = await import('/dev/engine_loud.js?v=' + Date.now()); const r = await m.measure(window.__game.carList);
// r.rows: { id, db (as heard now), base (db minus the car's current CAR_DB + CAR_CAL), cal (the CAR_CAL that levels base) }
import { render } from '/dev/engine_eval.js';

const SR = 24000;
const energy = (x, t0, t1) => { let s = 0; const a = Math.floor(t0 * SR), b = Math.floor(t1 * SR); for (let i = a; i < b; i++) s += x[i] * x[i]; return s / (b - a); };

export async function measure(cars, now = {}) {
  const rows = [];
  for (const car of cars) {
    const r = await render(car);
    const e = (energy(r.x, 2.0, 5.5) * 3.5 + energy(r.x, 7.3, 9.5) * 2.2) / 5.7;   // both pulls (sweep to the redline, pull after the shift)
    const db = 10 * Math.log10(e + 1e-12), set = now[car.id] || 0;
    rows.push({ id: car.id, db: +db.toFixed(2), base: +(db - set).toFixed(2), smp: r.smp });
  }
  const ref = [...rows].filter((r) => r.id !== 'tesla').map((r) => r.base).sort((a, b) => a - b)[Math.floor((rows.length - 1) / 2)];
  for (const r of rows) r.cal = +(ref - r.base).toFixed(1);
  return { ref: +ref.toFixed(2), rows };
}
