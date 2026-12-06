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
  rtr: { id: 'rtr', engine: 'v8', cylinders: 8, idle: 700, redline: 7000, turbo: false, name: 'Ford Mustang RTR (S550)' },   // [scwhine]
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

// [sfx] Listening set for the forced-induction / exhaust / swap sounds: one scripted drive per build, rendered whole so it can
// be written out as a WAV and a spectrogram (dev/modsound_render.mjs does that from Node, muted and headless).
//   0.0-1.5 idle · 1.5-2.6 a free rev to ~6000 · 2.6-3.3 idle · 3.3-9.2 a full-throttle pull through 2nd, 3rd and 4th (a
//   0.18 s lift on each upshift) · 9.2 lift at 6000 rpm in gear, the revs falling under engine braking to 11.5 · idle to 12.5
// Boost follows vehicle.js (lags throttle and revs with the build's spool figures); a supercharger sees load, not boost.
export const SET_T = { idle: [0.3, 1.4], rev: [1.5, 2.6], pull: [3.3, 9.2], lift: 9.2, end: 12.5 };
const S13 = CARS.s13, AE86 = CARS.ae86;
export const SET = {
  s13_stock: { car: S13, parts: [], tune: { boostAt: 0.28, boostBand: 0.3, spool: 3.4 } },
  s13_bigturbo: { car: S13, parts: ['bigturbo'], tune: { boostAt: 0.38, boostBand: 0.345, spool: 2.1 } },
  ae86_stock: { car: AE86, parts: [], tune: null },
  ae86_super: { car: AE86, parts: ['super'], tune: null },
  ae86_straight: { car: AE86, parts: ['straight'], tune: null },
  ae86_turboL: { car: AE86, parts: ['turboL'], tune: { boostAt: 0.44, boostBand: 0.26, spool: 1.7 }, turbo: true },
  s13_2jz: { swap: '2jz', car: S13, parts: [], tune: null },
  // [scwhine] blowers: a JDM four, a V8, the 180SX starter (a blower in place of its turbo: the turbo voice is off)
  rtr_stock: { car: CARS.rtr, parts: [], tune: null },
  rtr_super: { car: CARS.rtr, parts: ['super'], tune: null },
  s13_super: { car: S13, parts: ['super'], tune: null },
  ae86_centri: { car: AE86, parts: ['super'], tune: null, blower: 'centri' },   // no shop part yet: the centrifugal voice
};
function buildOf(key) {
  const b = SET[key];
  if (b.swap) { const w = SWAP[b.swap]; return { car: { id: w.sound, engine: w.engine, cylinders: w.cyl, idle: w.idle, redline: w.rl, turbo: w.turbo, name: w.full, sound: w.sound, mod: voiceMod(inst(['sw_' + b.swap, ...b.parts])) }, tune: w.turbo ? w.tune : null }; }
  const mod = b.parts.length ? voiceMod(inst(b.parts)) : null; if (mod && b.blower) mod.blower = b.blower;
  return { car: { ...b.car, mod, turbo: b.car.turbo || !!b.turbo }, tune: b.tune };
}
// the scripted drive: the state at time t (m keeps the boost integrator)
function plan(t, car, tune, m) {
  const idle = car.idle, rl = car.redline, top = Math.min(7000, rl * 0.93);
  let rpm = idle, thr = 0, load = 0, speed = 0;
  if (t >= 1.5 && t < 2.6) { const k = (t - 1.5) / 1.1, up = 0.32; thr = k < up ? 1 : 0; load = thr * 0.35;
    rpm = k < up ? idle + (6000 - idle) * Math.pow(k / up, 0.85) : idle + (6000 - idle) * Math.exp(-(k - up) * 3.7); }
  else if (t >= 3.3 && t < 9.2) {
    // gears: [start rpm, end rpm, seconds]; an upshift lifts for 0.18 s while the revs drop to the next gear
    const G = [[3000, top, 1.7], [top * 0.7, top, 2.0], [top * 0.74, 6000, 1.5]]; let tt = t - 3.3; speed = 12 + 5 * tt;
    rpm = 6000; thr = 1; load = 1;
    for (let g = 0; g < G.length; g++) { const [a, b, d] = G[g];
      if (tt < d) { rpm = a + (b - a) * Math.pow(tt / d, 0.9); break; }
      tt -= d; if (g < G.length - 1) { if (tt < 0.18) { rpm = b + (G[g + 1][0] - b) * (tt / 0.18); thr = 0; load = 0; break; } tt -= 0.18; } }
  } else if (t >= 9.2 && t < 11.5) { const k = (t - 9.2) / 2.3; rpm = 6000 - (6000 - 1600) * (1 - Math.pow(1 - k, 1.6)); speed = 40 - 10 * k; }
  else if (t >= 11.5) { const k = Math.min(1, (t - 11.5) / 0.4); rpm = 1600 + (idle - 1600) * k; }
  // boost as vehicle.js: lags the throttle and the revs; without a turbo the game sends 0
  if (tune) { const tb = thr * Math.min(1, Math.max(0, (rpm / rl - tune.boostAt) / tune.boostBand)); m.b += (tb - m.b) * Math.min(1, DT * (tb > m.b ? tune.spool : 6)); }
  else m.b = 0;
  return ST({ rpm, throttle: thr, load, speed, boost: m.b });
}
const b64 = (f32) => { const u = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
// metrics on the linear (pre-master) render; the WAV is the mastered render the player hears
//   idle / pull: RMS dB · peak: linear peak · bright: centroid in 3rd gear · hi: 2-9.5 kHz in 3rd (turbo whistle lives here)
//   idleHi: the same band at idle (must not change when nothing spins) · lift: 1.5-7 kHz just after the 6000 rpm lift minus
//   just before (a blow-off) · overrun: RMS through the engine-braking fall · sc: the blower band near 6200 rpm (9.2 x crank)
function metrics(x, sc) {
  const T = SET_T, pull = spectrum(x, 5.5, 6.9, 8192), idle = spectrum(x, T.idle[0], T.idle[1], 8192);
  const pre = spectrum(x, T.lift - 0.25, T.lift - 0.02, 4096), post = spectrum(x, T.lift + 0.02, T.lift + 0.3, 4096);
  return { idle: dB(stats(x, ...T.idle).rms), pull: dB(stats(x, 5.5, 6.9).rms), peak: dB(stats(x).peak), bright: Math.round(centroid(pull)),
    hi: dB(band(pull, 2000, 9500)), idleHi: dB(band(idle, 2000, 9500)), lift: +(dB(band(post, 1500, 7000)) - dB(band(pre, 1500, 7000))).toFixed(1),
    overrun: dB(stats(x, T.lift + 0.4, T.lift + 2.0).rms), nan: stats(x).nan };
}
// fiPull / fiLift: the forced-induction layers alone (whistle, hiss, wastegate, blower, blow-off, flutter), in dB relative to
// the engine without them, in the 3rd-gear pull and in the 0.5 s after the 6000 rpm lift (the same render with those tune
// knobs at 0 is subtracted: same seed, same drive). Under the engine = negative.
export async function renderSet(keys = Object.keys(SET), samples = true, wav = true, base = null) {   // base: tune knobs for every render (a breakdown)
  const out = {}, FI0 = { whistle: 0, blowoff: 0, wastegate: 0 };
  for (const key of keys) {
    const { car, tune } = buildOf(key);
    const go = (linear, ov) => { const m = { b: 0 }; return render(SET_T.end, { car, vol: ENG, linear, samples, drive: (a, t) => { if (t === 0) Object.assign(a.tune, base || {}, ov || {}); a.update(DT, plan(t, car, tune, m)); } }); };
    const lin = await go(true), met = metrics(lin.L), bare = await go(true, FI0);
    const fi = (t0, t1) => { const a = stats(lin.L, t0, t1).rms, b = stats(bare.L, t0, t1).rms, d = Math.max(a * a - b * b, 1e-12); return +(10 * Math.log10(d) - 20 * Math.log10(b)).toFixed(1); };
    const r = wav ? await go(false) : null;
    out[key] = { metrics: { ...met, fiPull: fi(5.5, 6.9), fiLift: fi(SET_T.lift, SET_T.lift + 0.5), masterPeak: r ? dB(Math.max(stats(r.L).peak, stats(r.R).peak)) : null }, L: r ? b64(r.L) : null, R: r ? b64(r.R) : null };
  }
  return out;
}

// [exhaust] exhaust levels (career.js EXHAUST: stock / cat-back / titanium / straight pipe) on five engines, the same
// scripted drive as renderSet (idle, a free rev, a pull through the gears, a lift at 6000 rpm and the overrun).
//   pull / idle: RMS dB (linear, pre-master) · rasp: 3-9 kHz in the 3rd-gear pull · bright: its centroid · overrun RMS
//   pops: overrun transients (crackle / backfire one-shots: frames > 2.8x the running median of the sample-to-sample
//   change, 9.4-11.4 s) · masterPeak: the mastered render's peak (dBFS, after the game's compressor / limiter / clip)
export const EXH_CARS = {
  s13: { car: { ...CARS.s13 }, tune: { boostAt: 0.28, boostBand: 0.3, spool: 3.4 } },
  a90: { car: { id: 'a90', engine: 'i6', cylinders: 6, idle: 700, redline: 7000, turbo: true, name: 'Toyota GR Supra 3.0 (A90, HKS)' }, tune: { boostAt: 0.22, boostBand: 0.25, spool: 3.6 } },
  fc3s: { car: { id: 'fc3s', engine: 'rotary', cylinders: 2, idle: 850, redline: 7000, turbo: true, name: 'Mazda RX-7 GT-X (FC3S)' }, tune: { boostAt: 0.3, boostBand: 0.3, spool: 3.2 } },
  rtr: { car: { ...CARS.rtr }, tune: null },
  r32: { car: { id: 'r32', engine: 'i6', cylinders: 6, idle: 900, redline: 8000, turbo: true, name: 'Nissan Skyline GT-R (R32)' }, tune: { boostAt: 0.3, boostBand: 0.3, spool: 3.0 } },
};
export const EXH_LEVELS = ['stock', 'catback', 'ti', 'straight'];
function popsIn(x, t0, t1) {
  const a = Math.floor(t0 * SR), b = Math.floor(t1 * SR), W = 240, e = [];
  for (let i = a; i + W <= b; i += W) { let s = 0; for (let k = 1; k < W; k++) { const d = x[i + k] - x[i + k - 1]; s += d * d; } e.push(Math.sqrt(s / W)); }
  let n = 0; for (let i = 8; i < e.length; i++) { const w = e.slice(i - 8, i).sort((p, q) => p - q), med = w[4] || 1e-9; if (e[i] > med * 2.8 && e[i - 1] <= med * 2.8) n++; }
  return n;
}
export async function renderExh(keys = Object.keys(EXH_CARS), levels = EXH_LEVELS, wav = true) {
  const out = {};
  for (const id of keys) for (const lv of levels) {
    const C = EXH_CARS[id], mod = voiceMod(lv === 'stock' ? {} : { exhaust: lv }), car = { ...C.car, mod }, shots = [];
    const go = (linear) => { const m = { b: 0 }; shots.length = 0; return render(SET_T.end, { car, vol: ENG, linear, samples: true, drive: (a, t) => { if (t === 0) countShots(a, shots); a.update(DT, plan(t, car, C.tune, m)); } }); };
    const lin = await go(true), x = lin.L, sp = spectrum(x, 5.5, 6.9, 8192), liftShots = shots.filter((s) => s >= SET_T.lift && s < SET_T.end).length;
    const r = wav ? await go(false) : null;
    out[id + '_' + lv] = { metrics: { idle: dB(stats(x, ...SET_T.idle).rms), pull: dB(stats(x, 5.5, 6.9).rms), peak: dB(stats(x).peak), bright: Math.round(centroid(sp)), rasp: dB(band(sp, 3000, 9000)),
      overrun: dB(stats(x, SET_T.lift + 0.2, SET_T.lift + 2.2).rms), pops: popsIn(x, SET_T.lift + 0.2, SET_T.lift + 2.2), liftShots, allShots: shots.length, nan: stats(x).nan, masterPeak: r ? dB(Math.max(stats(r.L).peak, stats(r.R).peak)) : null },
      L: r ? b64(r.L) : null, R: r ? b64(r.R) : null };
  }
  return out;
}

// [pops] count the recorded crackle / backfire one-shots an audio instance fires (their start times, s)
function countShots(a, log) {
  const f = a._one; a._one = function (pool, bus, gain, rate, rev, when, lp) { if ((pool === 'crackle' || pool === 'backfire') && gain > 0) log.push(+(when || a.ctx.currentTime).toFixed(3)); return f.call(this, pool, bus, gain, rate, rev, when, lp); };
}
// [pops] a typical 60 s drift run, scripted and seeded (the same for every car): part-throttle cruising between corners,
// a full-throttle entry, the drift itself (throttle 0.7-1 with quick feathers to ~0.4, a limiter touch now and then),
// a hard lift at each transition, upshifts and downshifts. The game's own pop calls are replayed as game.js makes them
// (an upshift bang above 70% of the redline, the lift-off pop): through audio.popAllow() where it exists, otherwise the
// old unconditional odds. Counts: one-shots (each crackle / bang) and events (one-shots closer than 0.15 s are one burst).
export const POP_CARS = {
  'stock ae86': { car: { ...CARS.ae86 }, inst: {} },
  'stock s13': { car: { ...CARS.s13 }, inst: {} },
  'stock r32': { car: { ...EXH_CARS.r32.car }, inst: {} },
  'factory m4': { car: { id: 'm4', engine: 'i6', cylinders: 6, idle: 700, redline: 7200, turbo: true, name: 'BMW M4 Competition (G82)' }, inst: {} },
  'factory gt500': { car: { id: 'gt500', engine: 'v8', cylinders: 8, idle: 750, redline: 7500, turbo: false, name: 'Ford Mustang Shelby GT500 (2020)' }, inst: {} },
  'tuned s13 (ecu)': { car: { ...CARS.s13 }, inst: { ecu: 'ecu' } },
  'tuned s13 (cat-back)': { car: { ...CARS.s13 }, inst: { exhaust: 'catback' } },
  'straight s13': { car: { ...CARS.s13 }, inst: { exhaust: 'straight', ecu: 'ecu' } },
  'race amggt3': { car: { id: 'amggt3', engine: 'v8', cylinders: 8, idle: 1100, redline: 7500, turbo: false, name: 'Mercedes-AMG GT3 (2020 Evo)' }, inst: {} },
  'ev tesla': { car: { id: 'tesla', engine: 'electric', cylinders: 0, idle: 0, redline: 20000, turbo: false, name: 'Tesla Model S Plaid' }, inst: {} },
};
function driftRun(seed) {
  let s = seed >>> 0; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const ev = []; let t = 0;
  const seg = (dur, f) => { const t0 = t; ev.push({ t0, t1: t0 + dur, f }); t += dur; };
  while (t < 60) {
    seg(2 + 2 * R(), (k) => ({ rpm: 3200 + 600 * Math.sin(k * 6), thr: 0.32 + 0.1 * Math.sin(k * 9), lim: false }));          // cruise, part throttle
    seg(0.25, (k) => ({ rpm: 3400 + 1600 * k, thr: 0, lim: false, shift: k === 0 ? -1 : 0 }));                                   // downshift for the corner
    seg(1.4, (k) => ({ rpm: 5000 + 2000 * k, thr: 1, lim: false }));                                                              // entry, full throttle
    const fe = 3 + 3 * R();
    seg(fe, (k, tt) => { const ph = (tt * 1.25) % 1; return { rpm: 6200 + 600 * Math.sin(tt * 3), thr: ph < 0.12 ? 0.4 : 0.85 + 0.15 * Math.sin(tt * 7), lim: ph > 0.6 && ph < 0.66 && R() < 0.3 }; });   // the drift
    seg(0.45, (k) => ({ rpm: 6600 - 1500 * k, thr: 0, lim: false }));                                                              // transition: a hard lift
    seg(1.6, (k, tt) => ({ rpm: 5200 + 1800 * k, thr: 1, lim: false, shift: k > 0.98 ? 1 : 0 }));                               // back on it, upshift at the end
    seg(0.8, (k) => ({ rpm: 5000 - 1000 * k, thr: 0.5, lim: false }));
  }
  return (time) => { const e = ev.find((x) => time >= x.t0 && time < x.t1) || ev[ev.length - 1]; const k = (time - e.t0) / (e.t1 - e.t0); return e.f(Math.min(1, k), time); };
}
export async function renderPops(keys = Object.keys(POP_CARS), variant = null, seeds = [11, 23]) {   // variant ['main']: the code on main (dev/_cmp copies)
  const out = {}, old = variant && variant[0] === 'main';
  const cls = old ? (await import('/dev/_cmp/audio_main.js')).DriftAudio : undefined, VM = old ? (await import('/dev/_cmp/career_main.js')).voiceMod : voiceMod;
  for (const name of keys) {
    let a0cls = '-'; const C = POP_CARS[name], vm = VM(C.inst), car = { ...C.car, mod: vm }, popK = vm ? Math.min(1.6, vm.pops * vm.crackle) : 1;
    let shots = 0, events = 0, game = 0, wins = 0, lifts = 0;
    for (const seed of seeds) {
      const run = driftRun(seed), log = []; let sRand = seed * 7 + 1; const gr = () => ((sRand = (sRand * 1103515245 + 12345) >>> 0) / 4294967296);
      let thr0 = 0, lastShift = 0;
      await render(60, { car, vol: ENG, linear: true, samples: true, ...(cls ? { cls } : {}), drive: (a, t) => {
        if (t === 0) countShots(a, log);
        if (t === 0 && a._popP) a0cls = Object.keys(a._popP).length ? JSON.stringify(a._popP).slice(0, 24) : '-';
        const q = run(t), rl = car.redline, rpm = Math.min(q.rpm, rl), st = ST({ rpm, throttle: q.thr, load: q.thr, speed: 25, limiter: !!q.lim, boost: car.turbo ? Math.min(1, q.thr * Math.max(0, (rpm / rl - 0.3) / 0.3)) : 0 });
        if (q.shift && t - lastShift > 0.5) { lastShift = t; a.play('shift', { dir: q.shift });
          if (q.shift > 0 && rpm > rl * 0.7 && car.engine !== 'electric') { const ok = a.popAllow ? a.popAllow('shift') : gr() < Math.min(0.95, 0.6 * popK); if (ok) { game++; a.play('pop', { intensity: 0.5 }); } } }
        // the lift-off pop: the old game rolled 2% on the frame of a hard lift; game.js now asks popAllow('lift') every
        // closed-throttle frame after the audio update (it opens the overrun window itself)
        if (!a.popAllow && thr0 > 0.75 && q.thr < 0.15 && rpm / rl > 0.62 && car.engine !== 'electric' && gr() < 0.02) { game++; a.play(gr() < 0.3 ? 'backfire' : 'pop', { intensity: 0.4 + 0.5 * gr() }); }
        const w0 = a._pz ? a._pz.win : 0; if (thr0 > 0.7 && q.thr < 0.1 && rpm / rl > 0.6) lifts++;
        thr0 = q.thr; a.update(DT, st); if (a._pz && a._pz.win > w0 && !a._pz.shown) wins++;
        if (a.popAllow && q.thr < 0.15 && car.engine !== 'electric' && a.popAllow('lift')) { game++; a.play('pop', { intensity: 0.7 }); } } });
      shots += log.length; let last = -1; for (const x of log.sort((p, q) => p - q)) { if (x - last > 0.15) events++; last = x; }
    }
    const n = seeds.length; out[name] = { popClass: vm && vm.popClass || '-', shotsPerMin: +(shots / n).toFixed(1), eventsPerMin: +(events / n).toFixed(1), gameCallsPerMin: +(game / n).toFixed(1), hardLiftsPerMin: +(lifts / n).toFixed(1), windowsPerMin: +(wins / n).toFixed(1), cls: a0cls };
  }
  console.table(out); return out;
}
