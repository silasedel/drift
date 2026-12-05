// [career] Silent check that fitted parts change the engine sound (OfflineAudioContext, nothing reaches the speakers).
// Open /dev/audio.html?mute in a muted headless Chromium and run `await (await import('/dev/modsound.js')).run()`.
// Each row: stock vs modded, same scripted drive. Numbers are pre-master (linear) dB.
//   level    overall RMS at 5500 rpm wide open (exhaust parts: louder)
//   bright   spectral centroid at 5500 rpm WOT (straight pipe: rawer / brighter)
//   whistle  2-9.5 kHz band on boost (turbo kit: a compressor whistle where the NA car has none)
//   bov      2-6 kHz just after a lift from full boost, minus just before (blow-off valve)
//   whine    the band around rpm/60 x 9.2 at 6000 rpm WOT (supercharger)
//   crackle  RMS on the overrun at 5000 rpm, throttle shut (tune / pipe: more crackle)
import { render, spectrum, band, centroid, stats, acf } from './audio.js';
import { voiceMod, revCurve, REV_SECONDS, SWAP } from '../src/drift/career.js';
const SR = 48000, DT = 768 / SR, ENG = { master: 0.8, engine: 0.9, tires: 0, sfx: 0 };
const ST = (o) => Object.assign({ rpm: 900, throttle: 0, load: 0, speed: 20, slip: [0, 0, 0, 0], surface: 'road', limiter: false, boost: 0, inside: false }, o);
const dB = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -999);
const CARS = {
  ae86: { id: 'ae86', engine: 'i4', cylinders: 4, idle: 900, redline: 7600, turbo: false, name: 'Toyota Sprinter Trueno GT-APEX (AE86)' },
  s13: { id: 's13', engine: 'i4', cylinders: 4, idle: 850, redline: 7500, turbo: true, name: 'Nissan 180SX Type X (RPS13)' },
  z33: { id: 'z33', engine: 'v6', cylinders: 6, idle: 700, redline: 7000, turbo: false, name: 'Nissan 350Z (Z33)' },
};
const inst = (ids) => Object.fromEntries(ids.map((id, i) => [id + i, id]));
async function measure(car, mod, samples) {
  const c = { ...car, mod, turbo: car.turbo || !!(mod && mod.turbo) };
  const wot = await render(1.4, { car: c, vol: ENG, linear: true, samples, drive: (a) => a.update(DT, ST({ rpm: 5500, throttle: 1, load: 1, boost: 1 })) });
  const sp = spectrum(wot.L, 0.6, 1.4);
  const sc = await render(1.2, { car: c, vol: ENG, linear: true, samples, drive: (a) => a.update(DT, ST({ rpm: 6000, throttle: 1, load: 1, boost: 1 })) });
  const ss = spectrum(sc.L, 0.5, 1.2), f = 6000 / 60 * 9.2;
  const lift = await render(2.0, { car: c, vol: ENG, linear: true, samples, drive: (a, t) => a.update(DT, t < 1 ? ST({ rpm: 5500, throttle: 1, load: 1, boost: 1 }) : ST({ rpm: 5000, throttle: 0, load: 0, boost: 0.1 })) });
  const pre = spectrum(lift.L, 0.8, 0.97, 8192), post = spectrum(lift.L, 1.03, 1.25, 8192);
  return { level: dB(stats(wot.L, 0.6, 1.4).rms), bright: Math.round(centroid(sp)), whistle: dB(band(sp, 2000, 9500)), bov: +(dB(band(post, 2000, 6000)) - dB(band(pre, 2000, 6000))).toFixed(1),
    whine: dB(band(ss, f * 0.97, f * 1.03)), crackle: dB(stats(lift.L, 1.3, 2.0).rms) };
}
export async function run(samples = false) {
  const rows = [];
  const cases = [['ae86', []], ['ae86', ['straight']], ['ae86', ['catback', 'ecu']], ['ae86', ['turboL']], ['ae86', ['super']], ['ae86', ['cams']], ['s13', []], ['s13', ['bigturbo']], ['z33', []], ['z33', ['super', 'straight']]];
  for (const [id, parts] of cases) rows.push({ car: id, parts: parts.join('+') || 'stock', ...(await measure(CARS[id], voiceMod(inst(parts)), samples)) });
  console.table(rows); return rows;
}

// [career] engine swaps: the 180SX with the swapped engine's voice (game.voiceFor: the swap's sound profile, its engine
// layout and cylinder count). Firing frequency at 5500 rpm from the autocorrelation: i4 ~183 Hz, i6 ~275, V8 ~367, 2-rotor ~275.
// Then the shop's sound preview: the scripted rev (career.js revCurve) rendered whole, checked for NaN, level and a clean end.
export async function runSwap(samples = true) {
  const rows = [], base = { id: 's13', engine: 'i4', cylinders: 4, idle: 850, redline: 7500, turbo: true, name: 'Nissan 180SX Type X (RPS13)' };
  const cases = [['stock', base], ...['2jz', 'rb26', 'ls3', '13b', 'k24'].map((k) => { const w = SWAP[k]; return [k, { id: w.sound, engine: w.engine, cylinders: w.cyl, idle: w.idle, redline: w.rl, turbo: w.turbo, name: w.full, sound: w.sound, mod: voiceMod({ swap: 'sw_' + k }) }]; })];
  for (const [k, car] of cases) {
    const r = await render(1.4, { car, vol: ENG, linear: true, samples, drive: (a) => a.update(DT, ST({ rpm: 5500, throttle: 1, load: 1, boost: 1 })) });
    const sp = spectrum(r.L, 0.6, 1.4);
    const rev = await render(REV_SECONDS + 0.3, { car, vol: ENG, linear: true, samples, drive: (a, t) => { const q = revCurve(t, car.idle, car.redline); a.update(DT, ST({ rpm: q.rpm, throttle: q.throttle, load: q.throttle, speed: 0, boost: car.turbo ? q.boost : q.throttle })); } });
    const st = stats(rev.L), pull = stats(rev.L, 1.6, 2.4), tail = stats(rev.L, REV_SECONDS - 0.2, REV_SECONDS + 0.3);
    rows.push({ engine: k, level: dB(stats(r.L, 0.6, 1.4).rms), firingHz: Math.round(acf(r.L, 0.6, 1.4, 60, 600).f), centroid: Math.round(centroid(sp)), revPeak: dB(st.peak), revPull: dB(pull.rms), revEnd: dB(tail.rms), nan: st.nan });
  }
  console.table(rows); return rows;
}
