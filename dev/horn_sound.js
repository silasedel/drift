// [horn] offline renders of every car's horn (src/drift/horn.js), through the real DriftAudio graph (OfflineAudioContext,
// nothing reaches the speakers). Run in a muted headless Chromium:
//   MOD=/dev/horn_sound.js FN=renderHorns node dev/modsound_render.mjs <outDir> horn <port> [ids]   one WAV per car:
//       a 2.5 s hold (attack, sustain loop, release), then a quick tap (60 ms key press)
//   MOD=/dev/horn_sound.js FN=renderMix  node dev/modsound_render.mjs <outDir> mix <port> [ids]     the car at a normal throttle
//       (60 % revs, 60 % throttle) for 2 s, then the same with the horn held: the horn over the engine, through the master
//   MOD=/dev/horn_sound.js FN=renderCal  node dev/modsound_render.mjs <outDir> cal <port>           the synth classes alone (CAL)
// LUFS: python3 tools/audio/... or the scratchpad's ana.py on the WAVs (K-weighted, gated).
import { render, stats } from './audio.js';
import { CAR_HORN, SYNTH, HORN_REC } from '../src/drift/horn.js';
const SR = 48000, DT = 768 / SR;
const dB = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -999);
const b64 = (f32) => { const u = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const VOL = { master: 0.8, engine: 0.85, tires: 0.8, sfx: 0.9, ambience: 0.8 };

async function carOf(id) {
  const [CB, man] = await Promise.all([import('../src/drift/cars.js'), fetch('/drift/cars/manifest.json').then((r) => r.json())]);
  const c = man.cars.find((x) => x.id === id); if (!c) return null;
  const S = CB.buildSpec(c);
  return { c, S, car: { id, engine: S.engine, cylinders: S.cylinders, idle: S.idle, redline: S.redline, turbo: S.turbo, resembles: c.resembles, name: c.name, sound: c.sound || (c.spec && c.spec.sound), eShift: S.eShift || null, mod: null } };
}
// the horn recordings, decoded once (an AudioBuffer works in any context of the same rate) and handed to each render's
// DriftAudio up front, so the first press finds them (the game fetches them when the car is chosen)
let HB = null;
async function hornBufs() {
  if (HB) return HB;
  const c = new OfflineAudioContext(1, 1, SR); HB = {};
  for (const n of Object.keys(HORN_REC)) HB[n] = await fetch('/drift/audio/' + n + '.ogg').then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b));
  return HB;
}
// a schedule of H: [[t_on, t_off], ...]
const held = (sch, t) => sch.some(([a, b]) => t >= a && t < b);
async function one(id, dur, sch, { engine = null, linear = true, inside = false } = {}) {
  const C = await carOf(id); if (!C) return null;
  const B = await hornBufs(); let pre = true;
  return render(dur, { car: C.car, vol: VOL, linear, samples: true, drive: (a, t) => {
    if (pre) { pre = false; Object.assign(a.buf, B); }
    if (engine) a.update(DT, { rpm: C.S.idle + (C.S.redline - C.S.idle) * engine.r, throttle: engine.thr, load: engine.thr, speed: 25, slip: [0, 0, 0, 0], surface: 'road', limiter: false, boost: 0, inside });
    a.horn(held(sch, t), { id, inside, dist: 6 });
  } });
}
function metrics(r, t0, t1) {
  const L = stats(r.L, t0, t1), R = stats(r.R, t0, t1), all = stats(r.L);
  return { peak: dB(Math.max(all.peak, stats(r.R).peak)), rms: dB(Math.sqrt((L.rms * L.rms + R.rms * R.rms) / 2)), nan: all.nan + stats(r.R).nan };
}

/** every car (or keys): hold 0.2 -> 2.7 s, tail to 3.6 s, a tap 3.8 -> 3.86 s, tail to 4.6 s */
export async function renderHorns(keys = null) {
  const ids = keys || Object.keys(CAR_HORN), out = {};
  for (const id of ids) {
    if (CAR_HORN[id] && CAR_HORN[id].none) { out[id] = { metrics: { none: 1 } }; continue; }
    const r = await one(id, 4.6, [[0.2, 2.7], [3.8, 3.86]]); if (!r) continue;
    const st = metrics(r, 0.8, 2.6);
    st.after = dB(stats(r.L, 3.3, 3.75).rms);     // release done: silence before the tap
    st.tap = dB(stats(r.L, 3.8, 4.0).rms);
    st.end = dB(stats(r.L, 4.4, 4.6).rms);
    out[id] = { metrics: st, L: b64(r.L), R: b64(r.R) };
  }
  return out;
}
/** a long hold (6 s): the sustain loop must not pulse, click or drift; per-100 ms level spread and the largest sample step */
export async function renderLong(keys = null) {
  const ids = keys || ['ae86', 's14', 'rtr', 'viper', 'mx5', 'rv', 'quad', 'ct680', 'golfcart', 'tempesta', 'cybertruck'], out = {};
  for (const id of ids) {
    const r = await one(id, 7.2, [[0.2, 6.2]]); if (!r) continue;
    const lv = []; for (let t = 1.0; t < 6.1; t += 0.1) lv.push(20 * Math.log10(stats(r.L, t, t + 0.1).rms + 1e-9));
    const st = metrics(r, 1.0, 6.1); st.spread = +(Math.max(...lv) - Math.min(...lv)).toFixed(1); st.maxStep = +stats(r.L, 0.25, 6.6).maxDelta.toFixed(3);
    st.after = dB(stats(r.L, 6.9, 7.2).rms);
    out[id] = { metrics: st, L: b64(r.L), R: b64(r.R) };
  }
  return out;
}
/** the car at a normal throttle 0-2 s, the horn held over it 2-4 s, through the master (compressor, limiter, clip) */
export async function renderMix(keys = null) {
  const ids = keys || ['ae86', 'rtr', 'golfcart', 'ct680', 'tempesta', 'tesla'], out = {};
  for (const id of ids) {
    const r = await one(id, 4.4, [[2.0, 4.0]], { engine: { r: 0.6, thr: 0.6 }, linear: false }); if (!r) continue;
    const e = metrics(r, 0.8, 1.9), h = metrics(r, 2.6, 3.9);
    out[id] = { metrics: { engine: e.rms, withHorn: h.rms, peak: h.peak, nan: h.nan }, L: b64(r.L), R: b64(r.R) };
  }
  return out;
}
/** the synth classes alone at 450 Hz, for their CAL trims */
export async function renderCal() {
  const out = {};
  for (const k of Object.keys(SYNTH)) {
    CAR_HORN['__cal_' + k] = { synth: k, f: k === 'buzzer' ? [395] : [400, 500], db: 0 };
    const r = await renderOneCal('__cal_' + k);
    out[k] = { metrics: metrics(r, 0.8, 2.6), L: b64(r.L), R: b64(r.R) };
  }
  return out;
}
async function renderOneCal(id) {
  return render(3.2, { car: { id: 'ae86', engine: 'i4', cylinders: 4, idle: 900, redline: 7600 }, vol: VOL, linear: true, samples: false, drive: (a, t) => { a.horn(t >= 0.2 && t < 2.7, { id, dist: 6 }); } });
}
