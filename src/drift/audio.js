// FULL LOCK / DRIFT WORLD — fully procedural car audio. WebAudio nodes only: no samples, no worklets, no downloads.
//
//   const audio = new DriftAudio();            // or new DriftAudio({ context: someOfflineAudioContext }) for tests
//   audio.init();                              // after a user gesture
//   audio.setCar({ id, engine, cylinders, idle, redline, turbo });      // id picks one of the six tuned voices
//   audio.setMap('valley');                    // lot | valley | heights | redrock | ring: acoustics + ambience bed
//   audio.update(dt, { rpm, throttle, load, speed /*m/s*/, slip: [fl, fr, rl, rr], surface, limiter, boost, inside,
//     /* all optional: */ surfaces: [fl, fr, rl, rr], wet, enclosure, wallDist, water, spin, lock, handbrake, clutch });
//   audio.play('crash', { intensity: 0.8, wall: 'guardrail', pan: -0.5 });
//   audio.tune.squeal = 0.7;                   // live trims, see TUNE below
//
// Engine model: every engine is one "cycle oscillator" per exhaust bank running at the frequency of a complete
// firing cycle (two crank revolutions for a piston engine, one rotor revolution for a rotary). Its PeriodicWave is
// the Fourier series of that bank's actual pressure-pulse train — one pulse per cylinder at the real firing angle,
// with per-cylinder strength/timing scatter — so firing order, half-orders and bank burble fall out of the geometry
// instead of being faked with detuned saws. Two tables per bank (on-throttle: sharp pulses + induction pulse;
// overrun: softer, more irregular pulses) are crossfaded by load, the far bank is attenuated and delayed (unequal
// pipes), then: drive → asymmetric waveshaper → radiation tilt → four fixed (Hz, not order) formants → load-tracking
// low-pass → limiter chop / shift cut → level. Around that: pulse-gated intake roar and exhaust hiss, a valve-train
// tick table for idle, slow random pitch/level wander (jitter, idle lope), overrun crackle, turbo whistle, wastegate
// and blow-off.
//
// World: engine + tires + effects + ambience bed → map acoustics (trench boom, snow/hull tone, two cross-panned
// slap-back delays keyed to wall distance, a per-map generated reverb impulse) → camera filter → stinger duck →
// pause gate → master (compressor → limiter → soft clip, ≈ +9 dB make-up on quiet material). The gate is the last
// world stage, so suspend(true) leaves nothing of the car or the map audible — only the interface bus.
// dev/audio.js renders all of it through an OfflineAudioContext and reports the numbers; nothing needs speakers.

/**
 * Live trims (multipliers unless noted). `audio.tune` is a per-instance copy: change it from the console while
 * driving, e.g. `__game.audio.tune.crackle = 0.5`. Everything is read every frame, nothing needs a restart.
 */
import { Horn } from './horn.js';   // [horn] the car's horn (H): recordings and synthesized horns per car
// [mix] the whole engine bus (engine, intake, turbo / supercharger, pops): -3 dB at any Engine slider setting (Dec 5 user request)
const ENGINE_BUS_TRIM = 0.7;

export const TUNE = {
  engine: 0.71,   // whole engine voice ([mix] -1.5 dB under the drive music)
  intake: 1,      // pulse-gated induction/combustion roar (raise if the engine sounds like a synth, lower if hissy)
  tick: 1,        // valve-train tick at idle (lower if idle sounds diesel-like)
  crackle: 1,     // overrun burble bed
  lope: 1,        // idle lump depth
  whistle: 1,     // turbo compressor whistle
  blowoff: 1,     // blow-off / flutter on lift
  wastegate: 1,   // wastegate roar at full boost
  pops: 0.71,     // 'pop' / 'backfire' one-shots and the recorded overrun crackle ([mix] -1.5 dB)
  limiter: 1,     // depth of the rev-limiter stutter (0 = just holds at the limit, 1.6 = hard cut)
  shift: 1,       // gearbox sounds and the size of the torque gap / kick around a shift
  squeal: 1,      // pitched tire howl
  scrub: 1,       // broadband tire scrub hiss
  spray: 1,       // wet-road spray
  kerb: 1,        // rumble strips
  kerbPitch: 0.6, // metres between kerb ridges (rumble Hz = speed / kerbPitch)
  loose: 1,       // grass / gravel / sand / snow layers
  road: 1,        // rolling roar
  wind: 1,        // speed wind
  ambience: 1,    // map bed (wind, river, city, rain, station)
  slap: 1,        // wall slap-back echoes
  reverb: 1,      // map reverb on the world
  boom: 1,        // low-mid boost in trenches / tunnels
  duck: 1,        // how hard scoring stingers push the world down (0 = never)
  impacts: 1,     // crash / scrape / cone / tire wall
  ui: 1,          // menu and scoring sounds
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// In-place radix-2 FFT (used once per car to turn pulse trains into PeriodicWave coefficients).
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0, h = len >> 1; k < h; k++) {
        const a = i + k, b = a + h;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Engine recipes.
//   revs     crank (eccentric-shaft) revolutions per synthesis cycle
//   fire     [cycle fraction, bank] per combustion event
//   on/off   pressure pulse [rise°, decay°] of crank angle, on throttle / on overrun (undershoot = 3 × decay)
//   tilt     dB of high shelf above ~900 Hz: tailpipe radiation is the time-derivative of the flow pulse
//   cylVar   per-cylinder strength scatter (on throttle); overrun uses offVar
//   bankGain level of the far bank, bankDelay its extra path (s) — unequal banks are what make V engines burble
//   formants [Hz, Q, dB] fixed exhaust/intake resonances
//   lp       [closed-throttle idle cutoff, wide-open redline cutoff]
//   gain/top level trim overall / at full load (top is what keeps the six cars equally loud flat out)
const even = (n, banks) => Array.from({ length: n }, (_, i) => [i / n, banks ? banks[i % banks.length] : 0]);
const ENGINES = {
  // even 180° firing: hard 2nd-order buzz, a little 1st-order roughness from unequal runners
  i4: { revs: 2, fire: even(4), on: [2.5, 15], off: [5, 18], cylVar: 0.16, offVar: 0.28, bankGain: 0, bankDelay: 0,
    formants: [[140, 1.2, 4], [420, 2.0, 4], [1050, 2.5, 5], [2600, 2.0, 5]], lp: [1500, 7000], hp: 32, tilt: 6,
    drive: 1.1, lope: 0.04, jitter: 7, intake: 0.55, hiss: 0.9, burble: 0.7, chop: 15, disp: 0.55, tick: 0.6, gain: 1.0, seed: 11 },
  // even 120° firing: smooth 3rd order, very little scatter — silky, turbine-like
  i6: { revs: 2, fire: even(6), on: [3.5, 16], off: [6, 20], cylVar: 0.04, offVar: 0.18, bankGain: 0, bankDelay: 0,
    formants: [[170, 1.2, 3], [520, 2.2, 5], [1350, 2.5, 5], [3100, 2.0, 3]], lp: [1500, 7500], hp: 32, tilt: 6,
    drive: 0.8, lope: 0.03, jitter: 5, intake: 0.5, hiss: 0.8, burble: 0.45, chop: 15, disp: 0.7, tick: 0.45, gain: 1.2, seed: 23 },
  // even 120° overall, but each bank only sees 240° spacing: 1.5-order growl under the 3rd
  v6: { revs: 2, fire: even(6, [0, 1]), on: [3, 14], off: [5, 18], cylVar: 0.07, offVar: 0.22, bankGain: 0.62, bankDelay: 0.0005,
    formants: [[130, 1.3, 4], [430, 2.0, 5], [1050, 2.5, 6], [2300, 2.0, 4]], lp: [1400, 7000], hp: 32, tilt: 6,
    drive: 1.0, lope: 0.05, jitter: 7, intake: 0.5, hiss: 0.8, burble: 0.55, chop: 15, disp: 0.6, tick: 0.5, gain: 1.25, seed: 37 },
  // cross-plane: 90° overall, banks fire L R L R R L R L so each pipe gets 180/270/180/90 — 1.5/2.5-order burble
  v8: { revs: 2, fire: even(8, [0, 1, 0, 1, 1, 0, 1, 0]), on: [3, 13], off: [5, 18], cylVar: 0.12, offVar: 0.3, bankGain: 0.5, bankDelay: 0.0006,
    formants: [[95, 1.5, 6], [260, 2.0, 5], [640, 2.2, 5], [1700, 2.0, 3]], lp: [1200, 5600], hp: 28, tilt: 6,
    drive: 1.3, lope: 0.22, jitter: 10, intake: 0.45, hiss: 0.7, burble: 0.9, chop: 13, disp: 0.6, tick: 0.4, gain: 1.2, seed: 41 },
  // two rotors, three faces each: abrupt port timing = needle pulses, thin low end, lumpy "brap" idle, 9k scream
  rotary: { revs: 3, fire: even(6, [0, 1]), on: [1.5, 10], off: [3, 14], cylVar: 0.08, offVar: 0.35, bankGain: 0.9, bankDelay: 0.0003,
    formants: [[240, 1.5, 2], [880, 2.5, 5], [2100, 3.0, 6], [4200, 2.5, 5]], lp: [2000, 10500], hp: 60, tilt: 8,
    drive: 1.5, lope: 0.2, jitter: 9, intake: 0.6, hiss: 1.0, burble: 1.0, chop: 17, disp: 0.45, tick: 0.25, gain: 0.9, seed: 53 },
  // even 72°: 5th order with a 2.5-order bank component, dense upper harmonics
  v10: { revs: 2, fire: even(10, [0, 1]), on: [2, 10], off: [4, 15], cylVar: 0.05, offVar: 0.2, bankGain: 0.75, bankDelay: 0.0004,
    formants: [[180, 1.2, 2], [620, 2.2, 5], [1650, 2.8, 7], [3600, 2.5, 6]], lp: [1700, 10000], hp: 36, tilt: 8,
    drive: 1.1, lope: 0.03, jitter: 6, intake: 0.6, hiss: 0.9, burble: 0.6, chop: 16, disp: 0.6, tick: 0.5, gain: 0.68, seed: 67 },
  // two inline sixes: 6th order, almost no scatter — dense and smooth
  v12: { revs: 2, fire: even(12, [0, 1]), on: [2.5, 10], off: [4, 15], cylVar: 0.03, offVar: 0.15, bankGain: 0.9, bankDelay: 0.0001,
    formants: [[160, 1.2, 2], [560, 2.0, 4], [1500, 2.5, 6], [3300, 2.5, 5]], lp: [1700, 9500], hp: 36, tilt: 7,
    drive: 0.9, lope: 0.02, jitter: 5, intake: 0.55, hiss: 0.9, burble: 0.4, chop: 16, disp: 0.7, tick: 0.45, gain: 0.8, seed: 71 },
  // boxer six: even 120°, strongly separated banks and hard upper-mid resonances = metallic rasp
  flat6: { revs: 2, fire: even(6, [0, 1]), on: [2.5, 11], off: [4, 16], cylVar: 0.08, offVar: 0.24, bankGain: 0.6, bankDelay: 0.0005,
    formants: [[150, 1.3, 3], [480, 2.2, 5], [1250, 3.0, 5], [2900, 3.0, 6]], lp: [1500, 8500], hp: 34, tilt: 7,
    drive: 1.4, lope: 0.05, jitter: 8, intake: 0.6, hiss: 0.9, burble: 0.65, chop: 15, disp: 0.5, tick: 0.65, gain: 0.92, seed: 83 },
};
// [roster] boxer four: even 180° firing, but unequal-length headers pair the cylinders 1-3 / 2-4 into two "banks" a
// few cm apart, so the pulses arrive unevenly — the off-beat burble under a flat-four's rasp
ENGINES.flat4 = { ...ENGINES.i4, fire: [[0, 0], [0.25, 1], [0.5, 0], [0.75, 1]], bankGain: 0.72, bankDelay: 0.0009, on: [2.6, 14], off: [5, 18], cylVar: 0.14, offVar: 0.3,
  formants: [[120, 1.3, 5], [380, 2.0, 5], [980, 2.4, 5], [2400, 2.0, 4]], lp: [1400, 6800], lope: 0.12, lopeRate: 0.2, burble: 0.85, chop: 14, disp: 0.6, gain: 1.05, seed: 17 };
// flat-plane V8: even 90°, banks strictly alternate, so each pipe is an even-firing four (2nd-order howl, no burble)
ENGINES.v8f = { ...ENGINES.v8, fire: even(8, [0, 1]), bankGain: 0.72, bankDelay: 0.0004, lope: 0.05, cylVar: 0.09, seed: 97 };
// [snd2] inline three (kei trucks, 1.0-1.5 L): even 240 deg firing, so the strongest line is the 1.5 order, a gruff thrum
// with a lumpy idle (no second-order balance to hide the odd cylinder's rock)
ENGINES.i3 = { ...ENGINES.i4, fire: even(3), on: [2.8, 16], off: [5, 19], cylVar: 0.14, offVar: 0.3,
  formants: [[115, 1.3, 5], [360, 2.0, 5], [960, 2.4, 5], [2400, 2.0, 4]], lp: [1300, 6400], lope: 0.1, lopeRate: 0.26, jitter: 9,
  burble: 0.6, chop: 14, disp: 0.55, tick: 0.7, gain: 1.05, seed: 13 };
// [snd2] single-cylinder four-stroke (a 450 cc quad, a thumper): one fat pulse every two crank turns and a long silence
// after it. At idle it is a row of separate thumps (13 Hz at 1600 rpm), at 9000 a hard 75 Hz drone; the airbox and the
// short muffler give it a hollow 300 Hz bark, cycle-to-cycle scatter (no other cylinder to average it) makes the idle lope
ENGINES.single = { revs: 2, fire: [[0, 0]], on: [5, 38], off: [7, 42], cylVar: 0, offVar: 0, bankGain: 0, bankDelay: 0,
  formants: [[85, 1.4, 6], [300, 2.0, 6], [840, 2.4, 5], [2100, 2.2, 4]], lp: [1000, 4600], hp: 24, tilt: 5,
  drive: 1.2, lope: 0.2, lopeRate: 0.5, jitter: 16, intake: 0.35, hiss: 0.4, burble: 0.9, chop: 11, disp: 0.45, tick: 0.55, gain: 1.15, top: 0.95, seed: 101 };
// [snd2] single-cylinder two-stroke (a 125 cc kart): a pulse on EVERY crank turn (233 Hz at 14,000 rpm), needle sharp, into an
// expansion chamber whose nasal resonances make the "ring-ding" buzz; no valve train at all; the idle four-strokes (skips
// every other firing now and then), which the deep slow lope stands in for
ENGINES.twostroke = { revs: 1, fire: [[0, 0]], on: [2, 22], off: [4, 30], cylVar: 0, offVar: 0, bankGain: 0, bankDelay: 0,
  formants: [[230, 1.6, 4], [650, 3.0, 8], [1550, 3.2, 7], [3300, 2.6, 5]], lp: [1700, 9000], hp: 60, tilt: 8,
  drive: 1.6, lope: 0.26, lopeRate: 0.7, jitter: 14, intake: 0.9, hiss: 0.9, burble: 0.5, chop: 18, disp: 0.5, tick: 0, gain: 0.95, top: 0.8, seed: 107 };
// [snd2] heavy turbodiesel inline six (a 13 L truck engine, 600-2100 rpm): even 120 deg firing like any six, but compression
// ignition is abrupt (the pressure rises in a degree or two): needle pulses, and the knock of each firing (the "clatter",
// here the tick table, kept up at every rpm: clat) rides on a deep, heavily silenced drone. A big low-pitched turbo, no
// blow-off valve, no overrun crackle; a lift with revs up brings the compression-release brake (jake) on: a hard bark
// at the firing frequency
ENGINES.diesel = { revs: 2, fire: even(6), on: [1.2, 9], off: [1.6, 8], cylVar: 0.1, offVar: 0.16, bankGain: 0, bankDelay: 0,
  formants: [[72, 1.4, 7], [190, 1.8, 6], [560, 2.2, 4], [1700, 2.4, 5]], lp: [900, 4200], hp: 22, tilt: 5,
  drive: 1.25, lope: 0.05, lopeRate: 0.18, jitter: 5, intake: 0.35, hiss: 0.5, burble: 0, chop: 10, disp: 0.7, tick: 1.6, clat: 0.6, gain: 1.2, top: 1.0, seed: 131, jake: 1,
  turbo: { whistle: 1.2, hiss: 1.1, bov: 0, flutter: 0, wg: 0, f0: 1100, f1: 3400 } };
const DEFAULT_CYL = { flat4: 4, i4: 4, i6: 6, v6: 6, v8: 8, v8f: 8, rotary: 2, v10: 10, v12: 12, flat6: 6, i3: 3, single: 1, twostroke: 1, diesel: 6 };
// [snd2] a layout the roster spells as its nearest neighbor: a one-cylinder 'i4' is a single (a two-stroke when its spec or
// description says so: the kart), a slow-revving diesel (the CT680's C13) a 'diesel'. The car's own spec.engine may say
// 'single' / 'twostroke' / 'diesel' directly.
function sndEngine(e, cyl, redline, txt) {
  if (cyl === 1 && (e === 'i4' || e === 'i3' || e === 'single' || e === 'twostroke' || !e)) return e === 'twostroke' || /two-?stroke|2-?stroke/i.test(txt) ? 'twostroke' : 'single';
  if (e !== 'electric' && e !== 'diesel' && /diesel/i.test(txt) && redline > 0 && redline <= 3500) return 'diesel';
  return e;
}
// turbo voicing: whistle/hiss/bov/wg levels, flutter 0..1 (how readily the blow-off stutters), whistle range Hz
const TURBO = { whistle: 1, hiss: 1, bov: 1, flutter: 0.6, wg: 0, f0: 1800, f1: 4800 };
// [sfx] fitted forced induction (career parts), set by ear-by-analysis (dev/modsound.js renderSet): SC_FIT scales a fitted
// blower's whine, SC_X its harmonic/air layer; SPOOL_HZ is the compressor line in turbo_spool_01 (10477 Hz at rate 1), so a
// fitted turbo's recorded whistle can be pitched onto the same line as the synthesized one (one whistle, not two)
// [scwhine] a FITTED blower (car.mod.induction 'sc', career.js voiceMod; the stock supercharged voices keep their own tuning):
//   screw  roots / twin-screw, the default: the whine is the rotors' lobe-pass frequency = crank rev/s x pulley ratio x lobes
//          (an Eaton TVS-type 4-lobe rotor on a 2.9:1 pulley: 11.6 x crank, 1.2 kHz at 6000 rpm, 2.3 kHz in its mesh partial),
//          a gear-driven tone locked to the revs (no lag), its upper partials brighter with load, a little gear-mesh noise
//   centri centrifugal: a turbine-like whistle tied to rpm (impeller ~36 x crank as heard), rising with rpm squared like its boost
// SCW.on / off: levels on full throttle / closed throttle (the bypass opens, the rotors still spin: softer but there)
// [exhaust] the exhaust's rasp layer (career.js EXHAUST: mod.raw / ring / edge / deep): a parallel saturation of the
// recorded engine, high-passed so only the grit it adds is heard (the engine's own firing note stays dry underneath).
//   rasp   level of the layer at raw 1, full load, redline   drive / edgeDrive  how hard it is driven (edge: grows with rpm)
//   ring   titanium: two narrow resonances of a thin-wall pipe (dB)   deep  cat-back low shelf (dB)   bang  overrun backfire share
const EXH = { rasp: 0.55, drive: 1.6, edgeDrive: 3.2, hp: 750, ring: [[2350, 7, 5.5], [3900, 9, 4]], deep: 2.5, bang: 0.16, popCap: 1.2 };
const SCW = { mult: 11.6, on: 0.085, off: 0.32, hi: 0.9, noise: 5, centri: 36, cw: 0.07 };
const scFit = (m) => !!(m && (m.induction === 'sc' || m.sc || m.scK));
const SC_FIT = 0.65, SC_X = 1.2, SPOOL_HZ = 10477, FLUTTER_LVL = 0.3, FIT_TW = 0.18, KIT_SPOOL = 2.2;

// ---------------------------------------------------------------------------------------------------------------
// The six cars. Each is an engine recipe above with its own pulse shape, bank balance, formants and manners.
const VOICES = {
  // 2.0 turbo four: raspy, hard upper-mid edge, lots of overrun pops, eager whistle
  kite: { ...ENGINES.i4, on: [2.2, 13], off: [4.5, 17], cylVar: 0.18, offVar: 0.3,
    formants: [[150, 1.2, 3], [460, 2.0, 4], [1250, 2.8, 6], [3000, 2.5, 6]], lp: [1600, 7800], tilt: 7,
    drive: 1.3, lope: 0.04, jitter: 8, intake: 0.6, hiss: 1.1, burble: 0.95, chop: 16, disp: 0.5, tick: 0.7, gain: 1.0, top: 0.72, seed: 211,
    turbo: { ...TURBO, whistle: 1.0, hiss: 1.0, bov: 1.0, flutter: 0.7, f0: 1900, f1: 5400 } },
  // 7.4 big-block, true duals: wide lazy pulses, deep formants, heavy cam lope, strong 1.5/2.5-order burble
  sledge: { ...ENGINES.v8, on: [4, 17], off: [6, 22], cylVar: 0.2, offVar: 0.38, bankGain: 0.42, bankDelay: 0.0009,
    formants: [[78, 1.6, 7], [205, 2.0, 6], [520, 2.2, 5], [1350, 2.0, 3]], lp: [1000, 4600], hp: 26, tilt: 5,
    drive: 1.45, lope: 0.42, lopeRate: 0.14, jitter: 13, intake: 0.4, hiss: 0.6, burble: 0.7, chop: 12, disp: 0.65, tick: 0.3, gain: 1.0, top: 1.23, seed: 223 },
  // modern 5.0 cross-plane with an H-pipe: same firing order, tighter pulses, banks better blended, sings on top
  brawler: { ...ENGINES.v8, on: [2.8, 12], off: [5, 17], cylVar: 0.1, offVar: 0.26, bankGain: 0.62, bankDelay: 0.0005,
    formants: [[105, 1.4, 5], [290, 2.0, 5], [760, 2.4, 5], [2000, 2.2, 4]], lp: [1300, 6400], hp: 28, tilt: 7,
    drive: 1.25, lope: 0.1, lopeRate: 0.22, jitter: 8, intake: 0.5, hiss: 0.8, burble: 0.85, chop: 14, disp: 0.6, tick: 0.45, gain: 1.0, top: 1.05, seed: 227 },
  // 4.0 flat six to 9000: needle pulses, hard 1.3k/3.1k resonances, mechanical at idle
  sturm: { ...ENGINES.flat6, on: [2.2, 10], off: [4, 15], cylVar: 0.08, offVar: 0.22, bankGain: 0.68, bankDelay: 0.0005,
    formants: [[160, 1.3, 3], [520, 2.2, 5], [1350, 3.0, 6], [3100, 3.0, 7]], lp: [1600, 9500], hp: 34, tilt: 8,
    drive: 1.45, lope: 0.05, jitter: 8, intake: 0.65, hiss: 0.95, burble: 0.6, chop: 16, disp: 0.5, tick: 0.7, gain: 1.0, top: 0.7, seed: 229 },
  // 2.9 twin-turbo flat-plane: hollow howl, loud wastegates and a big blow-off
  veloce: { ...ENGINES.v8f, on: [2.4, 11], off: [4.5, 16], cylVar: 0.1, offVar: 0.26, bankGain: 0.7, bankDelay: 0.0004,
    formants: [[120, 1.3, 4], [380, 2.0, 5], [980, 2.6, 6], [2500, 2.4, 5]], lp: [1400, 7600], hp: 30, tilt: 7,
    drive: 1.35, lope: 0.06, jitter: 8, intake: 0.55, hiss: 1.0, burble: 0.9, chop: 15, disp: 0.55, tick: 0.4, gain: 1.0, top: 0.64, seed: 233,
    turbo: { ...TURBO, whistle: 1.3, hiss: 1.4, bov: 1.9, flutter: 1.0, wg: 1.0, f0: 1600, f1: 4600 } },
  // 5.0 twin-turbo flat-plane to 8500: the sharpest pulses and highest formants of the six, almost no lope
  skoll: { ...ENGINES.v8f, on: [1.9, 9], off: [4, 14], cylVar: 0.06, offVar: 0.2, bankGain: 0.8, bankDelay: 0.0003,
    formants: [[140, 1.2, 3], [480, 2.2, 5], [1300, 2.8, 7], [3200, 2.6, 6]], lp: [1700, 9800], hp: 34, tilt: 9,
    drive: 1.3, lope: 0.03, jitter: 6, intake: 0.6, hiss: 1.1, burble: 0.75, chop: 17, disp: 0.6, tick: 0.35, gain: 1.0, top: 0.52, seed: 239,
    turbo: { ...TURBO, whistle: 1.0, hiss: 1.2, bov: 1.3, flutter: 0.4, wg: 0.5, f0: 2200, f1: 6200 } },
};

// [eng] the rest of the roster. Firing geometry from the ENGINES recipes; pulse shape, formants and manners per engine.
Object.assign(VOICES, {
  // 4A-GE 1.6 16v: light flywheel, individual-throttle-body honk, thin and nasal, 7600
  ae86: { ...ENGINES.i4, on: [2.0, 12], off: [4.5, 17], cylVar: 0.2, formants: [[170, 1.2, 2], [560, 2.2, 5], [1500, 2.8, 7], [3300, 2.4, 6]], lp: [1700, 8200], tilt: 8,
    drive: 1.35, lope: 0.05, jitter: 8, intake: 0.85, hiss: 1.0, burble: 0.6, chop: 17, disp: 0.45, tick: 0.8, gain: 1.0, top: 0.7, seed: 301 },
  // F20C 2.0 to 9000: VTEC crossover at 5800 opens the high-lift cams (intake roar jumps), needle-sharp pulses
  s2000: { ...ENGINES.i4, on: [1.8, 10], off: [4, 16], cylVar: 0.1, formants: [[180, 1.2, 2], [620, 2.2, 5], [1700, 3.0, 7], [3800, 2.5, 6]], lp: [1800, 9500], tilt: 9,
    drive: 1.3, lope: 0.03, jitter: 6, intake: 0.7, hiss: 1.0, burble: 0.5, chop: 18, disp: 0.45, tick: 0.7, gain: 1.0, top: 0.66, vtec: 5800, seed: 307 },
  // 3S-GE "Beams" 2.0: smooth for a four, VVT-i, a hard-edged top end
  altezza: { ...ENGINES.i4, on: [2.3, 13], off: [4.5, 17], cylVar: 0.12, formants: [[150, 1.2, 3], [500, 2.0, 4], [1300, 2.6, 6], [3000, 2.4, 5]], lp: [1600, 8000], tilt: 7,
    drive: 1.2, lope: 0.04, jitter: 7, intake: 0.65, hiss: 0.9, burble: 0.6, chop: 16, disp: 0.5, tick: 0.6, gain: 1.0, top: 0.72, seed: 311 },
  // BMW S14 2.3 16v: four individual throttles, a hard metallic bark, race-bred to 7250
  e30: { ...ENGINES.i4, on: [2.0, 11], off: [4.5, 16], cylVar: 0.14, formants: [[160, 1.3, 3], [520, 2.2, 5], [1400, 3.0, 7], [3200, 2.6, 6]], lp: [1700, 8500], tilt: 8,
    drive: 1.45, lope: 0.06, jitter: 8, intake: 0.85, hiss: 1.0, burble: 0.7, chop: 15, disp: 0.45, tick: 0.75, gain: 1.0, top: 0.7, seed: 313 },
  // SR20DET: the kite recipe (turbo four, chatty overrun, eager whistle)
  s13: { ...VOICES.kite, formants: [[110, 1.5, 6], [330, 2.0, 5], [900, 2.4, 4], [2200, 2.2, 4]], drive: 1.4, burble: 1.05, seed: 317 }, s14: { ...VOICES.kite, formants: [[140, 1.2, 4], [440, 2.0, 4], [1200, 2.8, 6], [2900, 2.5, 5]], seed: 331 },
  // FA20 / FA24 boxer: unequal-length headers pair the cylinders, the off-beat burble under a flat rasp
  brz: { ...ENGINES.flat4, seed: 337 }, gr86: { ...ENGINES.flat4, formants: [[115, 1.3, 6], [360, 2.0, 5], [940, 2.4, 5], [2300, 2.0, 5]], seed: 347 },
  // 2JZ-GTE: big, round, smooth straight six; sequential twin turbo with a soft whoosh
  kaiju: { ...ENGINES.i6, on: [3.8, 17], off: [6, 21], cylVar: 0.04, formants: [[150, 1.2, 4], [460, 2.0, 5], [1200, 2.4, 4], [2800, 2.0, 3]], lp: [1300, 6800], tilt: 5,
    drive: 0.85, lope: 0.03, jitter: 5, intake: 0.5, hiss: 0.8, burble: 0.5, chop: 15, disp: 0.7, tick: 0.4, gain: 1.15, top: 0.9, seed: 349,
    turbo: { ...TURBO, whistle: 0.8, hiss: 1.0, bov: 1.1, flutter: 0.4, f0: 1500, f1: 4200 } },
  // RB26DETT: rawer and revvier than the 2JZ, six throttle bodies, two ceramic turbos that whistle hard
  rb26: { ...ENGINES.i6, on: [3.0, 14], off: [5.5, 19], cylVar: 0.06, formants: [[175, 1.2, 3], [540, 2.2, 5], [1450, 2.6, 6], [3300, 2.2, 4]], lp: [1500, 8000], tilt: 7,
    drive: 0.95, lope: 0.04, jitter: 6, intake: 0.65, hiss: 0.9, burble: 0.6, chop: 16, disp: 0.65, tick: 0.45, gain: 1.15, top: 0.82, seed: 353,
    turbo: { ...TURBO, whistle: 1.3, hiss: 1.2, bov: 1.2, flutter: 0.8, f0: 2000, f1: 5600 } },
  // RB20DET: the small RB, single turbo, softer and thinner
  laurel: { ...ENGINES.i6, on: [3.2, 15], off: [5.5, 19], formants: [[180, 1.2, 3], [560, 2.2, 4], [1400, 2.5, 5], [3200, 2.0, 3]], lp: [1500, 7400], tilt: 6, gain: 1.15, top: 0.85, seed: 359,
    turbo: { ...TURBO, whistle: 0.9, hiss: 0.9, bov: 1.0, flutter: 0.7, f0: 1900, f1: 5000 } },
  // B58: modern, muffled, smooth; sport-mode crackle on lift; turbo mostly hiss
  a90: { ...ENGINES.i6, on: [3.6, 16], off: [6, 20], cylVar: 0.03, formants: [[130, 1.3, 5], [400, 2.0, 4], [1000, 2.2, 3], [2400, 2.0, 2]], lp: [1100, 5600], tilt: 4,
    drive: 0.8, lope: 0.02, jitter: 4, intake: 0.4, hiss: 0.7, burble: 0.8, chop: 14, disp: 0.75, tick: 0.3, gain: 1.2, top: 0.95, seed: 367,
    turbo: { ...TURBO, whistle: 0.4, hiss: 1.0, bov: 0.3, flutter: 0.1, f0: 1600, f1: 4000 } },
  // S54 3.2 to 8000: six individual throttles, metallic howl
  e46: { ...ENGINES.i6, on: [2.6, 12], off: [5, 17], cylVar: 0.05, formants: [[170, 1.2, 3], [560, 2.2, 5], [1550, 3.0, 7], [3500, 2.4, 5]], lp: [1700, 9000], tilt: 8,
    drive: 1.05, intake: 0.8, gain: 1.15, top: 0.75, seed: 373 },
  // VQ35DE: the 350Z's raspy V6 "trumpet" at the top, a hollow drone mid-range
  z33: { ...ENGINES.v6, on: [2.8, 13], off: [5, 18], formants: [[120, 1.3, 4], [400, 2.0, 5], [1150, 2.6, 7], [2500, 2.4, 6]], lp: [1400, 7600], tilt: 7,
    drive: 1.15, lope: 0.05, jitter: 7, intake: 0.6, hiss: 0.9, burble: 0.6, chop: 15, disp: 0.6, tick: 0.5, gain: 1.2, top: 0.85, seed: 379 },
  // VR38DETT: muted twin-turbo V6, the turbos and intake louder than the pipes
  r35: { ...ENGINES.v6, on: [3.2, 15], off: [5.5, 19], formants: [[110, 1.3, 5], [360, 2.0, 4], [950, 2.2, 4], [2200, 2.0, 3]], lp: [1200, 6200], tilt: 5,
    drive: 0.9, lope: 0.03, intake: 0.5, hiss: 0.9, burble: 0.7, gain: 1.2, top: 0.95, seed: 383,
    turbo: { ...TURBO, whistle: 1.1, hiss: 1.4, bov: 0.6, flutter: 0.2, wg: 0.3, f0: 1700, f1: 4800 } },
  // 13B rotary: needle pulses, lumpy "brap" idle from the bridge/peripheral-port overlap, buzzsaw to 9000
  spindle: { ...ENGINES.rotary, lope: 0.26, lopeRate: 0.3, seed: 389, turbo: { ...TURBO, whistle: 1.0, hiss: 1.1, bov: 1.0, flutter: 0.9, f0: 1800, f1: 5200 } },
  fc3s: { ...ENGINES.rotary, on: [1.8, 11], formants: [[220, 1.5, 3], [800, 2.4, 5], [1900, 3.0, 5], [3800, 2.5, 4]], lp: [1800, 9000], lope: 0.3, lopeRate: 0.26, seed: 397,
    turbo: { ...TURBO, whistle: 0.8, hiss: 1.0, bov: 0.8, flutter: 1.0, f0: 1600, f1: 4400 } },
  // LS9 6.2 supercharged cross-plane: heavy burble, big lope, Eaton TVS blower at ~2.2x crank with 4-lobe rotors
  c6: { ...VOICES.sledge, on: [3.5, 15], formants: [[90, 1.5, 6], [240, 2.0, 5], [620, 2.2, 5], [1600, 2.0, 3]], lp: [1100, 5200], lope: 0.3, top: 1.15, sc: [8.8, 0.05], seed: 401 },
  // Coyote 5.0 cross-plane: the brawler recipe; the RTR with an aftermarket cat-back is louder and lumpier
  rtr: { ...VOICES.brawler, lope: 0.14, burble: 0.95, formants: [[100, 1.5, 6], [280, 2.0, 5], [720, 2.4, 5], [1900, 2.2, 4]], seed: 409 },
  // P60B40 4.0 race V8 (M3 GTR): straight-cut gears, straight pipes, high and hard
  rival: { ...ENGINES.v8, on: [2.2, 10], off: [4.5, 15], cylVar: 0.08, offVar: 0.24, bankGain: 0.7, bankDelay: 0.0004, formants: [[130, 1.3, 4], [420, 2.0, 5], [1150, 2.6, 7], [2800, 2.4, 6]],
    lp: [1600, 9000], hp: 32, tilt: 8, drive: 1.35, lope: 0.08, jitter: 7, intake: 0.6, hiss: 1.0, burble: 0.85, chop: 17, disp: 0.55, tick: 0.5, gain: 1.0, top: 0.7, seed: 419 },
  // R32: the early RB26 on its stock pipe: thinner, raspier, the turbos louder than the exhaust
  r32: { ...ENGINES.i6, on: [2.8, 13], off: [5.5, 19], cylVar: 0.07, formants: [[190, 1.2, 2], [600, 2.4, 5], [1650, 2.8, 7], [3600, 2.4, 5]], lp: [1600, 8600], tilt: 8,
    drive: 1.05, lope: 0.04, jitter: 7, intake: 0.75, hiss: 1.0, burble: 0.7, chop: 16, disp: 0.6, tick: 0.5, gain: 1.15, top: 0.8, seed: 431,
    turbo: { ...TURBO, whistle: 1.5, hiss: 1.3, bov: 1.3, flutter: 0.9, f0: 2200, f1: 6000 } },
  // R33 on a big-bore cat-back: deeper, boomier, a fat flutter on lift
  r33: { ...ENGINES.i6, on: [3.4, 15], off: [6, 21], cylVar: 0.06, formants: [[140, 1.4, 6], [430, 2.0, 5], [1150, 2.4, 4], [2700, 2.0, 3]], lp: [1300, 7000], tilt: 5,
    drive: 1.0, lope: 0.07, jitter: 6, intake: 0.55, hiss: 0.8, burble: 0.9, chop: 15, disp: 0.7, tick: 0.4, gain: 1.15, top: 0.9, seed: 433,
    turbo: { ...TURBO, whistle: 1.0, hiss: 1.1, bov: 1.6, flutter: 1.0, f0: 1800, f1: 5000 } },
  // S14 Rocket Bunny drift build: front-mount, straight-through exhaust, loud anti-lag-ish crackle
  s14rb: { ...VOICES.kite, formants: [[160, 1.3, 5], [500, 2.2, 6], [1350, 2.8, 7], [3300, 2.4, 6]], drive: 1.5, intake: 0.75, burble: 1.1, seed: 439,
    turbo: { ...TURBO, whistle: 1.3, hiss: 1.2, bov: 1.5, flutter: 0.9, f0: 2100, f1: 5800 } },
  // [f1] 2011 Formula 1 2.4 V8 to 18,000 rpm: a flat-plane, naturally aspirated V8 (the Jesko's flat-plane recipe without
  // its turbos), needle-sharp even pulses, higher formants and a hard top; the revs themselves carry the pitch (1200 Hz firing at the limit)
  f1: { ...VOICES.skoll, on: [1.6, 8], off: [3.5, 12], cylVar: 0.04, offVar: 0.16, bankGain: 0.85, formants: [[220, 1.2, 3], [700, 2.2, 5], [1900, 2.8, 7], [4200, 2.6, 6]],
    lp: [2200, 11000], hp: 40, tilt: 10, lope: 0.02, jitter: 5, intake: 0.7, hiss: 0.9, burble: 0.5, tick: 0.3, top: 0.5, seed: 443 },
  // Aventador 6.5 V12 to 8700: dense 6th order, a scream on top, single-clutch shift bark
  tempesta: { ...ENGINES.v12, on: [2.2, 9.5], formants: [[170, 1.2, 2], [600, 2.2, 5], [1650, 2.8, 7], [3600, 2.5, 6]], lp: [1800, 10500], tilt: 8, drive: 1.0, gain: 0.85, top: 0.7, seed: 421 },
});

// [evrace] the EVs' sound-generator voice, the rally / one-off cars, the GT race cars and the Le Mans prototypes
Object.assign(VOICES, {
  // Ford 410 cu in (6.7 L) cross-plane V8, twin turbos on methanol, open dumps through the bonnet: lumpy race-cam idle, a
  // huge low burble, screaming wastegates and the turbos' whistle over everything
  hoonicorn: { ...ENGINES.v8, on: [3.2, 14], off: [5, 19], cylVar: 0.14, offVar: 0.32, bankGain: 0.55, bankDelay: 0.0007, formants: [[85, 1.5, 7], [230, 2.0, 6], [600, 2.2, 5], [1500, 2.0, 4]],
    lp: [1100, 6200], hp: 26, tilt: 6, drive: 1.5, lope: 0.28, lopeRate: 0.18, jitter: 11, intake: 0.6, hiss: 1.1, burble: 1.1, chop: 14, disp: 0.65, tick: 0.35, gain: 1.0, top: 1.05, seed: 461,
    turbo: { ...TURBO, whistle: 1.5, hiss: 1.5, bov: 0.4, flutter: 1.0, wg: 1.4, f0: 1500, f1: 4200 } },
  // EJ257 2.5 turbo boxer: unequal-length headers pair cylinders 1-3 / 2-4 a long way apart, so the pulses arrive bunched:
  // the off-beat "rumble" under a flat rasp, a soft turbo, a chatty blow-off
  sti: { ...ENGINES.flat4, on: [2.8, 15], off: [5, 19], bankGain: 0.78, bankDelay: 0.0014, cylVar: 0.16, formants: [[105, 1.4, 7], [330, 2.0, 5], [900, 2.4, 4], [2200, 2.0, 4]], lp: [1300, 6400],
    lope: 0.17, lopeRate: 0.22, drive: 1.25, burble: 1.0, gain: 1.05, top: 0.82, seed: 467,
    turbo: { ...TURBO, whistle: 0.9, hiss: 1.0, bov: 1.2, flutter: 0.6, f0: 1700, f1: 4600 } },
  // Lancia 2.0 16v turbo four in rally trim: a hard, nasal four with a big Garrett whistle and anti-lag bangs on every lift
  delta: { ...VOICES.kite, formants: [[140, 1.3, 4], [440, 2.0, 5], [1200, 2.8, 6], [2900, 2.4, 5]], drive: 1.4, burble: 1.25, seed: 479,
    turbo: { ...TURBO, whistle: 1.2, hiss: 1.3, bov: 1.4, flutter: 0.9, wg: 0.6, f0: 1700, f1: 4800 } },
  // Lexus 2UR-GSE 5.0 V8: cross-plane but free-revving to 7300, a hard metallic top end (the intake sound pipe), refined below
  lc500: { ...VOICES.brawler, formants: [[115, 1.4, 5], [330, 2.0, 5], [880, 2.4, 6], [2300, 2.2, 5]], lp: [1300, 7200], intake: 0.75, lope: 0.06, burble: 0.75, top: 1.0, seed: 487 },
  // VR30DDTT 3.0 twin-turbo V6 on a race exhaust: rawer and louder than the road Z, turbo hiss on top
  zgt4: { ...VOICES.r35, formants: [[120, 1.3, 5], [400, 2.0, 5], [1100, 2.4, 6], [2600, 2.2, 5]], lp: [1400, 7600], drive: 1.15, burble: 0.85, gain: 1.15, top: 0.9, seed: 491,
    turbo: { ...TURBO, whistle: 0.9, hiss: 1.3, bov: 0.5, flutter: 0.2, wg: 0.6, f0: 1800, f1: 5000 } },
  // P58 3.0 twin-turbo straight six, race exhaust exiting at the sills: hard, even, metallic, a wastegate chatter on lift
  m4gt3: { ...ENGINES.i6, on: [2.6, 12], off: [5, 17], cylVar: 0.05, formants: [[160, 1.2, 3], [520, 2.2, 5], [1450, 2.8, 7], [3300, 2.4, 6]], lp: [1700, 9000], tilt: 8,
    drive: 1.2, lope: 0.03, jitter: 5, intake: 0.7, hiss: 1.0, burble: 0.8, chop: 17, disp: 0.6, tick: 0.4, gain: 1.15, top: 0.75, seed: 499,
    turbo: { ...TURBO, whistle: 0.8, hiss: 1.3, bov: 0.3, flutter: 0.2, wg: 0.9, f0: 1900, f1: 5200 } },
  // M159 6.2 naturally aspirated cross-plane V8 with side exits: the thunder of the GT3 field, deep and lumpy on overrun
  amggt3: { ...ENGINES.v8, on: [2.8, 12], off: [5, 17], cylVar: 0.1, offVar: 0.28, bankGain: 0.6, bankDelay: 0.0006, formants: [[90, 1.5, 6], [250, 2.0, 6], [680, 2.4, 6], [1800, 2.2, 5]],
    lp: [1300, 7600], hp: 28, tilt: 7, drive: 1.5, lope: 0.12, lopeRate: 0.2, jitter: 8, intake: 0.6, hiss: 0.9, burble: 1.0, chop: 15, disp: 0.6, tick: 0.4, gain: 1.0, top: 1.0, seed: 503 },
  // Mugen 90-degree racing V8, flat-plane, to 9500: the F1-style shriek an octave lower, almost no lope
  lc70: { ...ENGINES.v8f, on: [1.9, 9], off: [4, 13], cylVar: 0.05, offVar: 0.18, bankGain: 0.82, bankDelay: 0.0003, formants: [[180, 1.2, 3], [600, 2.2, 5], [1650, 2.8, 7], [3600, 2.5, 6]],
    lp: [1900, 11000], hp: 36, tilt: 9, drive: 1.3, lope: 0.03, jitter: 5, intake: 0.7, hiss: 1.0, burble: 0.6, chop: 17, disp: 0.55, tick: 0.3, gain: 1.0, top: 0.6, seed: 509 },
  // Audi 3.7 TDI 120-degree V6 diesel, one big variable-geometry turbo and particulate filters: soft rounded pulses deep in a
  // muffled band, diesel clatter at idle, no overrun bangs, and the turbo's whoosh and whine carrying the sound
  r18: { ...ENGINES.v6, fire: even(6, [0, 1]), on: [5, 22], off: [7, 26], cylVar: 0.05, offVar: 0.12, bankGain: 0.7, bankDelay: 0.0004, formants: [[90, 1.4, 5], [260, 2.0, 4], [700, 2.2, 3], [1800, 2.0, 2]],
    lp: [700, 3200], hp: 30, tilt: 3, drive: 0.7, lope: 0.02, jitter: 4, intake: 0.9, hiss: 1.6, burble: 0.1, chop: 12, disp: 0.8, tick: 0.9, gain: 1.1, top: 0.9, seed: 521,
    turbo: { ...TURBO, whistle: 1.8, hiss: 2.0, bov: 0, flutter: 0, wg: 0, f0: 900, f1: 3200 } },
});

// [cA] car batch A voices (firing geometry from the ENGINES recipes; manners per engine)
Object.assign(VOICES, {
  // B6-ZE 1.6 twin-cam four, one throttle body, a free-revving stock exhaust: light, thin, eager, a soft crackle on lift
  mx5: { ...ENGINES.i4, on: [2.2, 13], off: [4.5, 17], cylVar: 0.14, formants: [[160, 1.2, 3], [520, 2.2, 5], [1350, 2.6, 6], [3100, 2.4, 5]], lp: [1600, 7800], tilt: 7,
    drive: 1.2, lope: 0.04, jitter: 7, intake: 0.6, hiss: 0.9, burble: 0.55, chop: 16, disp: 0.5, tick: 0.7, gain: 1.0, top: 0.72, seed: 461 },
  // S20 2.0 DOHC 24-valve six on three twin-choke carburetors to ~8000: a hard, hollow intake howl over an even 120 deg six
  z432: { ...ENGINES.i6, on: [2.6, 12], off: [5, 17], cylVar: 0.07, offVar: 0.22, formants: [[180, 1.2, 3], [580, 2.2, 5], [1500, 2.8, 7], [3400, 2.4, 5]], lp: [1600, 8800], tilt: 8,
    drive: 1.1, lope: 0.06, jitter: 7, intake: 0.95, hiss: 0.9, burble: 0.6, chop: 16, disp: 0.6, tick: 0.6, gain: 1.15, top: 0.78, seed: 463 },
  // 1JZ-GTE on a big single turbo and a straight-through drift exhaust: smooth six, loud, a big whoosh, flutter and crackle on lift
  markii: { ...ENGINES.i6, on: [3.0, 14], off: [5.5, 19], cylVar: 0.06, formants: [[150, 1.3, 5], [470, 2.0, 5], [1250, 2.5, 5], [2900, 2.2, 4]], lp: [1400, 7600], tilt: 6,
    drive: 1.1, lope: 0.05, jitter: 6, intake: 0.55, hiss: 0.9, burble: 0.95, chop: 15, disp: 0.7, tick: 0.4, gain: 1.15, top: 0.88, seed: 467,
    turbo: { ...TURBO, whistle: 1.4, hiss: 1.3, bov: 1.8, flutter: 1.0, wg: 0.8, f0: 1600, f1: 4600 } },
  // S50B30 3.0 with six individual throttles and VANOS: smooth, metallic, a rising howl to 7200
  e36: { ...VOICES.e46, on: [2.8, 13], formants: [[160, 1.2, 3], [520, 2.2, 5], [1400, 2.8, 6], [3200, 2.4, 4]], lp: [1600, 8200], intake: 0.75, gain: 1.15, top: 0.8, seed: 479 },
  // clatter at idle, the cooling fan's whine (~20 blade passes per crank rev), a wastegate chuff instead of a blow-off valve
  p930: { ...ENGINES.flat6, on: [2.8, 12], off: [4.5, 17], cylVar: 0.09, formants: [[140, 1.3, 4], [440, 2.1, 5], [1150, 2.8, 5], [2700, 2.6, 4]], lp: [1300, 6800], tilt: 6,
    drive: 1.2, lope: 0.06, jitter: 8, intake: 0.5, hiss: 1.0, burble: 0.55, chop: 14, disp: 0.55, tick: 0.9, gain: 1.0, top: 0.85, sc: [19.8, 0.02], seed: 487,
    turbo: { ...TURBO, whistle: 0.7, hiss: 1.4, bov: 0.4, flutter: 0.7, wg: 1.2, f0: 1300, f1: 3800 } },
  // Predator 5.2 cross-plane V8 with a 2.65 L Eaton TVS blower: deep burble, the blower's whine on top, active-exhaust crackle
  gt500: { ...VOICES.brawler, lope: 0.12, burble: 1.0, formants: [[95, 1.5, 6], [260, 2.0, 5], [700, 2.3, 5], [1800, 2.1, 4]], top: 1.1, sc: [8.0, 0.06], seed: 491 },
  // bank arrives late and weaker, deep and raspy rather than the high BMW V10 scream
  viper: { ...ENGINES.v10, fire: [0, 90, 144, 234, 288, 378, 432, 522, 576, 666].map((d, i) => [d / 720, i % 2]), on: [3, 13], off: [5, 18], cylVar: 0.1, offVar: 0.28, bankGain: 0.85, bankDelay: 0.0012, formants: [[110, 1.4, 6], [330, 2.0, 5], [850, 2.4, 5], [2100, 2.2, 4]],
    lp: [1200, 6200], hp: 28, tilt: 6, drive: 1.3, lope: 0.08, jitter: 8, intake: 0.5, hiss: 0.8, burble: 0.9, chop: 13, disp: 0.6, tick: 0.4, gain: 0.85, top: 0.95, seed: 499 },
});

// [eng] which roster car a car sounds like: its own id when it has a profile, else the engine named in its description
// (car.resembles / car.name), so a car added later (another RB26, a second S54, an E46) picks up the right engine
const SOUND_LIKE = [[/P60|M3 GTR/i, 'rival'], [/Tesla|electric|tri-motor/i, 'tesla'], [/B58|GR Supra|\(A90/i, 'a90'], [/2JZ|Supra/i, 'kaiju'], [/RB26|GT-R \((?:R3[234]|BNR|BCNR)|Skyline GT-R/i, 'ronin'],
  [/RB2[05]|Laurel|Cefiro/i, 'laurel'], [/13B|20B|26B|rotary|RX-?[78]/i, 'spindle'], [/4A-?GE|AE86|Trueno|Levin/i, 'ae86'], [/SR20|Silvia|180SX|200SX|240SX/i, 's14'],
  [/F20C|F22C|S2000/i, 's2000'], [/3S-GE|Altezza/i, 'altezza'], [/FA2[04]|BRZ|GR ?86|GT ?86|FR-S/i, 'brz'], [/VR38|GT-R \(R35|Nissan GT-R/i, 'r35'], [/VQ3[57]|350Z|370Z/i, 'z33'],
  [/F40|F50|288 GTO/i, 'veloce'], [/Jesko|Koenigsegg|Agera|Regera/i, 'skoll'], [/V12|Aventador|Murci/i, 'tempesta'], [/LS9|LS7|ZR1|Z06|Corvette/i, 'c6'], [/Coyote|Mustang/i, 'rtr'],
  [/S54|E46/i, 'e46'], [/E30|BMW.*S14\b/i, 'e30'], [/flat-six|911|GT3|Porsche/i, 'sturm']];
// synth voice per roster id where it is not the id itself
const VOICE_OF = { ronin: 'rb26', missile: 'kite', tesla: 'kite' };
function likeId(car) {
  if (car.like) return car.like;
  const id = car.id || '';
  if (CAR_SMP[id] || VOICES[id] || VOICE_OF[id]) return id;
  const txt = `${car.resembles || ''} ${car.name || ''}`;
  for (const [re, to] of SOUND_LIKE) if (re.test(txt)) return to;
  return id;
}

function engineDef(car) {
  const d = baseDef(car), v = car.voice;
  return modVoice(v && typeof v === 'object' ? { ...d, ...v, turbo: v.turbo ? { ...TURBO, ...d.turbo, ...v.turbo } : d.turbo } : d, car.mod);
}
// [career] fitted parts (career.js voiceMod): { gain dB, raw 0..1 (straight pipe), crackle x, pops x, intake x, lope x,
// turbo {..} (a turbo kit's voicing), turboK {..} (a bigger turbo: whistle / bov / flutter / wastegate x, f0 x), sc [ratio,
// level] (a blower), scK (a smaller pulley) }. A louder, brighter pipe opens the low-pass and the tailpipe tilt, a cam adds
// lope, a tune adds overrun crackle; the turbo and blower voices are the same ones the factory turbo / supercharged cars use.
function modVoice(d, m) {
  if (!m) return d;
  const o = { ...d }, raw = clamp(+m.raw || 0, 0, 1);
  o.gain = (d.gain || 1) * Math.pow(10, (+m.gain || 0) / 20);
  o.intake = (d.intake || 0.5) * (m.intake || 1); o.lope = (d.lope || 0.04) * (m.lope || 1); o.burble = (d.burble || 0.6) * (m.crackle || 1);
  if (raw) { o.lp = [d.lp[0] * (1 + 0.3 * raw), d.lp[1] * (1 + 0.4 * raw)]; o.tilt = (d.tilt || 6) + 3 * raw; o.drive = (d.drive || 1) * (1 + 0.2 * raw + 0.25 * (+m.edge || 0)); }   // [exhaust] edge: harder
  if (m.turbo) o.turbo = { ...TURBO, ...m.turbo };
  if (m.turboK) { const t = { ...TURBO, ...(o.turbo || d.turbo || {}) }, k = m.turboK;
    o.turbo = { ...t, whistle: t.whistle * (k.whistle || 1), bov: Math.max(0.3, t.bov) * (k.bov || 1), flutter: clamp(t.flutter * (k.flutter || 1), 0, 1), wg: Math.max(t.wg || 0, 0.3) * (k.wg || 1), f0: t.f0 * (k.f0 || 1), f1: t.f1 * (k.f0 || 1) }; }
  if (m.sc) o.sc = m.sc;
  if (m.scK && o.sc) o.sc = [o.sc[0] * 1.08, o.sc[1] * m.scK];
  // [scwhine] a fitted blower: its lobe-pass multiple (a kit: SCW.mult; a pulley on a factory blower: that blower's own,
  // either way x1.08 for the smaller pulley) and its type
  if (scFit(m)) { o.scFit = true; o.blower = m.blower === 'centri' ? 'centri' : 'screw'; o.scMult = (m.sc || !d.sc ? SCW.mult : d.sc[0]) * (m.scK ? 1.08 : 1); }
  return o;
}
function baseDef(car) {
  // an explicit voice name wins, then a known car id; otherwise recognise the layout from the spec, so a new car
  // (or one whose id is not wired yet) still lands on the closest tuned voice
  const named = typeof car.voice === 'string' ? car.voice : car.voice && car.voice.like;
  if (named && (VOICES[named] || ENGINES[named])) return VOICES[named] || ENGINES[named];
  const lk = likeId(car), vk = VOICE_OF[lk] || lk;
  if (vk && VOICES[vk]) return VOICES[vk];
  if (car.engine === 'v8') return car.turbo ? (car.redline >= 8000 ? VOICES.skoll : VOICES.veloce) : (car.redline <= 6300 ? VOICES.sledge : VOICES.brawler);
  if (car.engine === 'flat6') return VOICES.sturm;
  if (car.engine === 'i4' && car.turbo) return VOICES.kite;
  const base = ENGINES[car.engine];
  const cyl = car.cylinders | 0;
  if (base) {
    if (car.engine === 'rotary' && cyl >= 3 && cyl <= 4) {   // 3/4-rotor: same voice, more faces per rotor revolution
      return { ...base, fire: even(3 * cyl, Array.from({ length: cyl }, (_, i) => i % 2)) };
    }
    return base;
  }
  // unknown layout: even-firing engine with the stated cylinder count, voiced like the nearest known one
  const n = clamp(cyl || 4, 1, 16);
  const like = n <= 4 ? ENGINES.i4 : n <= 6 ? ENGINES.i6 : n <= 8 ? ENGINES.v8 : n <= 10 ? ENGINES.v10 : ENGINES.v12;
  return { ...like, fire: even(n, like.bankGain ? [0, 1] : null) };
}

const TABLE = 2048;   // samples per synthesis cycle → 1024 partials

// One bank's pulse train over one cycle → { real, imag } Fourier coefficients.
function buildWave(def, mode, bank) {
  const N = TABLE, re = new Float32Array(N), im = new Float32Array(N);
  const rand = mulberry(def.seed * 7919 + bank * 131 + (mode === 'on' ? 1 : 2));
  const cycleDeg = 360 * def.revs;
  const [riseDeg, decayDeg] = mode === 'on' ? def.on : mode === 'off' ? def.off : [0.3, 1.4];   // 'tick': valve-train needles
  const variance = mode === 'on' ? def.cylVar : mode === 'off' ? def.offVar : 0.45;
  // DC-free pulse: fast positive blow-down spike, slower negative undershoot of equal area
  const add = (frac, amp, rDeg, dDeg) => {
    const r = Math.max(0.5, rDeg / cycleDeg * N), d1 = dDeg / cycleDeg * N, d2 = d1 * 3;
    const span = Math.min(N, Math.ceil(d2 * 8)), start = frac * N;
    const i0 = Math.ceil(start);
    for (let i = 0; i < span; i++) {
      const x = i0 + i - start;
      re[(i0 + i) % N] += amp * (1 - Math.exp(-x / r)) * (Math.exp(-x / d1) - (d1 / d2) * Math.exp(-x / d2));
    }
  };
  let any = false;
  for (const [frac, b] of def.fire) {
    if (b !== bank && mode !== 'tick') continue;
    any = true;
    const amp = 1 + variance * (rand() * 2 - 1);
    const f = frac + (rand() * 2 - 1) * (mode === 'on' ? 1.2 : 4) / cycleDeg;   // timing scatter in degrees
    const at = ((f % 1) + 1) % 1;
    add(at, amp, riseDeg, decayDeg);                                              // exhaust blow-down (or valve event)
    if (mode === 'tick') add((at + 0.31) % 1, -0.6 * amp * (0.5 + rand()), riseDeg, decayDeg);
    if (mode === 'on') add((at + 0.52) % 1, -0.25 * amp, riseDeg * 3, decayDeg * 1.7);   // induction pulse, a little over a rev later
  }
  if (!any) return null;
  fft(re, im);
  // Pipe dispersion: rotate the phase of the upper partials (same rotation for the on/off tables of a bank, so the
  // load crossfade stays coherent). Keeps the magnitude spectrum, turns needle pulses into a roar and wins headroom.
  const prand = mulberry(def.seed * 104729 + bank * 17 + (mode === 'tick' ? 5 : 0)), nf = def.fire.length;
  const half = N / 2, real = new Float32Array(half + 1), imag = new Float32Array(half + 1);
  for (let k = 1; k <= half; k++) {
    const roll = 1 / (1 + Math.pow(k / (half * 0.85), 8));   // gentle guard against the very top partials
    const spread = mode === 'tick' ? 0.25 : def.disp * Math.min(1, Math.max(0, (k - nf * 0.5) / (nf * 4)));
    const ph = (prand() * 2 - 1) * Math.PI * spread, c = Math.cos(ph), sn = Math.sin(ph);
    const ar = 2 * re[k] / N * roll, ai = -2 * im[k] / N * roll;
    real[k] = ar * c - ai * sn; imag[k] = ar * sn + ai * c;
  }
  return { real, imag };
}

// loose-surface voicing: [grain centre Hz, grain Q, grain level, hiss centre Hz, hiss level, rolling level, grain rate]
const SURF = {
  1: [750, 0.5, 0.65, 2600, 0.5, 0.25, 1],      // grass: soft swish with dull thumps
  2: [2300, 0.6, 0.75, 3800, 0.25, 0.45, 1],    // gravel / dirt: crisp crunch (plus stone pings)
  3: [520, 0.5, 0.5, 1700, 0.8, 0.3, 1],        // sand: muffled hiss
  4: [1250, 1.7, 0.85, 5200, 0.1, 0.5, 0.55],   // snow: slow, squeaky compression crunch, almost no hiss
};
const surfCode = (k) => (k === 'kerb' ? 5 : k === 'grass' ? 1 : k === 'gravel' || k === 'dirt' ? 2 : k === 'sand' ? 3 : k === 'snow' ? 4 : 0);

// ---------------------------------------------------------------------------------------------------------------
// Map acoustics and ambience.
//   lp / shelf / low   world tone: low-pass Hz, dB above 3 kHz, dB below 200 Hz
//   slap, slapLP, fb   slap-back echo level, its darkness (Hz) and how much it repeats
//   wall, enc          default distance (m) to the reflecting wall and default enclosure when the game sends none
//   rev, ir            world reverb send and the generated impulse (seconds, decay power, dark, early slaps, modes)
//   boom               strength of the low-mid trench/tunnel resonance driven by enclosure
//   wind, road         speed-wind and rolling-roar multipliers
//   wet, rain, water   defaults for road wetness, rain bed and river proximity
const ENVS = {
  none: { lp: 20000, shelf: 0, low: 0, slap: 0, slapLP: 4000, fb: 0, wall: 30, enc: 0, rev: 0, boom: 1,
    ir: { dur: 0.85, pow: 3.2, dark: 0, early: 6, span: 0.11 }, wind: 1, road: 1, wet: 0, rain: 0, water: 0, beds: [] },
  // any outdoor map this file has not met: light air, one faint distant slap
  open: { lp: 20000, shelf: 0, low: 0, slap: 0.1, slapLP: 3000, fb: 0.1, wall: 40, enc: 0.2, rev: 0.04, boom: 1,
    ir: { dur: 0.8, pow: 3.6, dark: 0, early: 5, span: 0.14 }, wind: 1, road: 1, wet: 0, rain: 0, water: 0, beds: ['breeze'] },
  // open wet harbor pad at night: dry and wide, one late soft slap off the sheds, city far away, rain on everything
  lot: { lp: 20000, shelf: 0, low: 0, slap: 0.12, slapLP: 2400, fb: 0.1, wall: 46, enc: 0.15, rev: 0.04, boom: 0.6,
    ir: { dur: 0.7, pow: 4.5, dark: 0, early: 4, span: 0.16 }, wind: 1, road: 1, wet: 0.55, rain: 0.5, water: 0, beds: ['breeze', 'city', 'rain'] },
  // river canyon: clear repeating echoes off rock, long bright tail, water below
  valley: { lp: 20000, shelf: 0, low: 0, slap: 0.26, slapLP: 3400, fb: 0.32, wall: 38, enc: 0.4, rev: 0.12, boom: 1,
    ir: { dur: 1.5, pow: 2.6, dark: 0, early: 8, span: 0.2 }, wind: 1, road: 1, wet: 0, rain: 0, water: 0.35, beds: ['wind', 'leaves', 'river'] },
  // snowy pass: snow soaks up the top end, echoes come back dull and short, wind whistles
  heights: { lp: 20000, shelf: -5, low: 0, slap: 0.18, slapLP: 1500, fb: 0.14, wall: 30, enc: 0.3, rev: 0.05, boom: 0.8,
    ir: { dur: 0.6, pow: 4, dark: 1, early: 3, span: 0.12 }, wind: 1.25, road: 0.8, wet: 0, rain: 0, water: 0, beds: ['gale', 'whistle'] },
  // desert slot canyons: hard, bright, close echoes; boomy when the walls close in
  redrock: { lp: 20000, shelf: 0, low: 0, slap: 0.3, slapLP: 4800, fb: 0.36, wall: 26, enc: 0.35, rev: 0.1, boom: 1.25,
    ir: { dur: 1.2, pow: 2.8, dark: 0, early: 9, span: 0.14 }, wind: 1, road: 1, wet: 0, rain: 0, water: 0, beds: ['drywind'] },
  // station hull: treated as open air between steel walls — a short bright slap and a trace of metallic ring
  ring: { lp: 20000, shelf: 0, low: 0, slap: 0.2, slapLP: 5200, fb: 0.2, wall: 14, enc: 0.35, rev: 0.06, boom: 0.9,
    ir: { dur: 0.9, pow: 3, dark: 1, early: 5, span: 0.05, modes: [[96, 0.5, 0.5], [231, 0.35, 0.35], [412, 0.3, 0.25], [733, 0.2, 0.15]] },
    wind: 0.6, road: 1, wet: 0, rain: 0, water: 0, beds: ['station'] },
};

ENVS.lot.beds = ['rain', 'port', 'city'];
ENVS.valley.beds = ['wind', 'river', 'birds', 'leaves'];
ENVS.ring.beds = ['station', 'hum'];
// purpose-built circuit: open air, a little grandstand slap, crowd murmur
ENVS.circuit = { ...ENVS.open, slap: 0.14, wall: 55, beds: ['wind', 'crowd'] };

// ---------------------------------------------------------------------------------------------------------------
// Recorded audio (public/drift/audio/, sources and licenses in CREDITS.md there). Loaded in the background after
// init(); until a set has arrived the synthesis above plays instead, and it stays as the fallback if a file fails.
const seq = (p, n) => Array.from({ length: n }, (_, i) => p + '0' + (i + 1));
const POOLS = { crackle: seq('crackle_', 8), backfire: seq('backfire_', 4), blowoff: seq('blowoff_', 5), shift: seq('shift_', 6), clunk: seq('clunk_', 6),
  crashL: seq('crash_light_', 6), crashM: seq('crash_medium_', 6), crashH: seq('crash_heavy_', 6), metal: seq('metal_impact_', 2), debris: seq('debris_metal_', 3),
  glass: ['glass_shatter_02', 'glass_shatter_03'], body: seq('body_car_hit_', 4), flutter: seq('flutter_', 3) };   // [sfx] flutter: compressor surge on a lift (fitted turbos)
// [snd2] silence before the hit in some takes (s, measured: the first 10 % of peak, less 8 ms): skipped, so every layer of an
// impact lands on the same instant instead of the recording trailing the synthesized thud by up to 75 ms
const ONSET = { body_car_hit_01: 0.044, body_car_hit_02: 0.012, body_car_hit_04: 0.015, crash_medium_01: 0.002, crash_medium_03: 0.024, crash_medium_04: 0.039,
  crash_medium_06: 0.043, crash_heavy_01: 0.067, crash_heavy_02: 0.012, crash_heavy_04: 0.061, crash_heavy_06: 0.043, metal_impact_01: 0.033, metal_impact_02: 0.031 };
// [snd2] what a crash sounds like against each surface (_crashRec): kind = its own voice; body / rate / mass = the car's
// recorded thud (level, playback rate) and its sine drop; crunch = how much of the car crumples (soft plastic gives, a bollard
// concentrates it); glass = headlights break on a hard hit. Game names: road.barrier (guardrail | concrete | circuit | metal |
// tires) and what the game finds it hit (rock, plastic, bollard, wood, car)
const IMPACT_MAT = {
  guardrail: { kind: 'rail', body: 0.85, rate: 1, mass: 0.9, crunch: 1, glass: 1 },
  steel: { kind: 'plate', body: 0.85, rate: 0.95, mass: 1, crunch: 0.9, glass: 1 },
  concrete: { kind: 'dead', body: 1.05, rate: 0.9, mass: 1.15, crunch: 1, glass: 1 },
  rock: { kind: 'stone', body: 1.0, rate: 0.86, mass: 1.15, crunch: 0.9, glass: 1 },
  plastic: { kind: 'plastic', body: 0.75, rate: 1.12, mass: 0.6, crunch: 0.35, glass: 0 },
  bollard: { kind: 'pole', body: 0.9, rate: 1, mass: 1, crunch: 1.25, glass: 1 },
  wood: { kind: 'wood', body: 0.95, rate: 0.92, mass: 1, crunch: 0.8, glass: 1 },
  car: { kind: 'car', body: 1, rate: 1, mass: 0.9, crunch: 1.1, glass: 1 },
};
const WALL_MAT = { metal: 'steel', tires: 'tire', tirewall: 'tire', circuit: 'concrete', stone: 'rock', cliff: 'rock', boulder: 'rock', post: 'bollard', pole: 'bollard',
  water: 'plastic', barrel: 'plastic', block: 'plastic', tree: 'wood', timber: 'wood' };
// [snd2] the grind voice per surface (_scrape): bp = friction body [Hz, Q, level]; grit [Hz, Q, level]; crk = chips / sparks;
// sq = the squeal [Hz at ~10 m/s, level] (metal and plastic only); lo = the panel's drumming; chat = stick-slip [Hz at ~10 m/s,
// depth]; rec / recLvl / recRate = the recorded grind loop on metal
const SCRAPE_MAT = {
  guardrail: { bp: [1100, 1.2, 0.7], grit: [1700, 0.9, 0.8], crk: 0.35, sq: [1900, 0.45], lo: 0.4, chat: [42, 0.35], rec: 'scrape_metal_01', recLvl: 0.8, recRate: 1 },
  steel: { bp: [800, 1.4, 0.7], grit: [1400, 0.9, 0.6], crk: 0.4, sq: [1300, 0.7], lo: 0.5, chat: [36, 0.3], rec: 'scrape_metal_02', recLvl: 0.7, recRate: 0.85 },
  concrete: { bp: [650, 0.9, 1.1], grit: [1100, 1.0, 0.9], crk: 0.2, sq: [1000, 0], lo: 1.0, chat: [28, 0.4], rec: null, recLvl: 0, recRate: 1 },
  rock: { bp: [520, 0.8, 1.0], grit: [900, 0.8, 1.1], crk: 0.35, sq: [1000, 0], lo: 1.2, chat: [22, 0.5], rec: null, recLvl: 0, recRate: 1 },
  plastic: { bp: [700, 1.6, 0.8], grit: [1800, 1.2, 0.35], crk: 0.15, sq: [950, 0.5], lo: 0.6, chat: [60, 0.5], rec: null, recLvl: 0, recRate: 1 },
  wood: { bp: [600, 1.2, 0.8], grit: [1300, 0.8, 0.9], crk: 0.6, sq: [1000, 0], lo: 0.6, chat: [30, 0.4], rec: null, recLvl: 0, recRate: 1 },
  tire: { bp: [480, 1.2, 1.0], grit: [900, 1.0, 0.3], crk: 0, sq: [950, 0.2], lo: 0.8, chat: [18, 0.6], rec: null, recLvl: 0, recRate: 1 },
};
SCRAPE_MAT.bollard = SCRAPE_MAT.guardrail; SCRAPE_MAT.car = { ...SCRAPE_MAT.guardrail, sq: [1500, 0.3], recLvl: 0.5 };
const SMP_CORE = [].concat(...Object.values(POOLS), ['turbo_spool_01', 'squeal_asphalt_01', 'squeal_asphalt_02', 'squeal_asphalt_03', 'skid_concrete_01', 'skid_concrete_02', 'skid_gravel_01', 'scrape_metal_01', 'scrape_metal_02']);
// engine sets: [loop, rpm at which it plays at its recorded pitch] low → high; eq = dB [below 150 Hz, at 1.2 kHz, above 4 kHz]
// Firing frequency (Hz) of each engine loop as recorded: combustion events per second, measured from the loop
// (library rpm tag × its cylinder count, or the harmonic series of the cut). A band's reference rpm is derived from
// this for the car it is used on — Hz × 60 / pulses per rev (i4 and twin-rotor 2, sixes 3, V8 4, V10 5, V12 6) — so a
// loop borrowed from another layout still lands on the right pitch.
const LOOP_HZ = { n_2750: 36.7, i4turbo_idle: 24, i4_low: 73, i4_mid: 130, i4_high: 143, v6_idle: 48.5, v6_low: 113, v8_idle: 50, v8_low: 112.7, v8_mid: 192, v8_high: 368,
  v10_mid: 267, v10_high: 612, v12_idle: 109, v12_mid: 280, v12_high: 400, rs_2200: 37.5, rs_4750: 240, rs_6250: 311, rs_7200: 370, rs_8750: 433,
  f40_2800: 184, f40_5900: 420, gt350_850: 56.6, gt350_1900: 126, gt_1950: 130 };
const pulses = (car) => (car.engine === 'rotary' ? (car.cylinders || 2) : (car.cylinders || 4) / 2);
// engine sets: [loop, level] low → high; eq = dB [below 150 Hz, at 1.2 kHz, above 4 kHz]; pop = [overrun crackle, upshift bang, downshift crackle, big-bang share, pitch]
// [eng] car-specific loops cut for Drift World from real recordings of that engine (tools/audio/engine_loops.py: firing-
// frequency tracking, pitch-flattened to one rpm, crossfade-looped; CREDITS.md): e_<source>_<on|off>_<rpm>. `on` was cut
// from rising revs under load, `off` from falling revs on a closed throttle.
const cut = (src, P, rpm, off, lvl) => ({ on: `e_${src}_on_${rpm}`, off: off ? `e_${src}_off_${rpm}` : null, hz: rpm / 60 * P, lvl: lvl || 1 });
// engine sets per car, low → high: [loop, level] (firing Hz from LOOP_HZ) or cut(...) pairs. eq = dB [below 150 Hz, at 1.2 kHz,
// above 4 kHz]; pop = [overrun crackle, upshift bang, downshift crackle, big-bang share, pitch]; layer = share of the car's own
// firing-pulse synth voice kept under the recording (more where the loops are borrowed from a related engine)
const I4 = [['n_2750'], ['i4_low'], ['i4_mid'], ['i4_high']];
const CAR_SMP = {
  // SR20DET: turbo four, chatty overrun, sharp upshift bangs. The top band is the cleanest 240 Hz loop in the set.
  missile: { bands: [...I4, ['rs_4750', 0.8]], eq: [2, 1, 2], gain: 1.02, pop: [1, 0.75, 0.7, 0.45, 1.05], layer: 0.3 },
  s13: { bands: [...I4, ['rs_4750', 0.8]], eq: [5, -2, -1], gain: 1.02, pop: [0.9, 0.6, 0.6, 0.4, 1.0], layer: 0.5 },
  s14: { bands: [...I4, ['rs_4750', 0.8]], eq: [0, 2, 2], gain: 1.02, pop: [0.95, 0.7, 0.65, 0.45, 1.02], layer: 0.4 },
  // 13B twin rotor: two pulses per rev like a four, but even and seamless, bright and buzzy to 9000; the synth adds the brap
  spindle: { bands: [['n_2750'], ['i4_low', 0.9], ['i4_mid'], ['rs_4750', 0.85], ['rs_6250']], eq: [-3, 3, 5], gain: 1.0, pop: [1, 0.85, 0.8, 0.6, 1.15], layer: 0.45 },
  fc3s: { bands: [['n_2750'], ['i4_low', 0.9], ['i4_mid'], ['rs_4750', 0.85]], eq: [0, 2, 2], gain: 1.0, pop: [0.9, 0.6, 0.8, 0.5, 1.05], layer: 0.5 },
  // RB26: the R34's own low/mid loops, the six-cylinder upper loops above them
  ronin: { bands: [['v6_idle'], cut('r34', 3, 2100, 1), cut('r34', 3, 2900), cut('r34', 3, 3800), ['rs_6250'], ['rs_7200'], ['rs_8750']], eq: [1, 1, 1], gain: 1.05, pop: [0.8, 0.55, 0.6, 0.35, 0.95], layer: 0.3 },
  r32: { bands: [['v6_idle'], cut('r34', 3, 2100, 1), cut('r34', 3, 2900), cut('r34', 3, 3800), ['rs_6250'], ['rs_7200']], eq: [-3, 3, 5], gain: 1.02, pop: [0.9, 0.7, 0.7, 0.45, 1.08], layer: 0.45 },
  r33: { bands: [['v6_idle'], cut('r34', 3, 2100, 1), cut('r34', 3, 2900), cut('r34', 3, 3800), ['rs_6250'], ['rs_7200']], eq: [5, -3, -5], gain: 1.04, pop: [0.8, 0.5, 0.7, 0.5, 0.88], layer: 0.55 },
  // RB20/25: a non-GT-R Skyline recording through the middle
  laurel: { bands: [['v6_idle'], ['v6_low'], cut('skyline', 3, 3800), ['rs_6250', 0.85]], eq: [-2, 1, -3], gain: 1.06, pop: [0.6, 0.4, 0.5, 0.3, 0.95], layer: 0.55 },
  // 2JZ: big turbo six, deeper and rounder, done by 7400
  kaiju: { bands: [['v6_idle'], ['v6_low'], ['rs_4750', 0.72], ['rs_6250'], ['rs_7200']], eq: [3, 3, 2], gain: 1.08, pop: [0.75, 0.5, 0.55, 0.45, 0.9], layer: 0.3 },
  // B58: smoother and more muffled again, sport-exhaust crackle
  a90: { bands: [['v6_low'], ['rs_4750', 0.72], ['rs_6250', 0.9]], eq: [6, -3, -9], gain: 1.1, pop: [0.9, 0.3, 0.8, 0.2, 0.85], layer: 0.55 },
  // VQ35: the 350Z's own loops, the flat-six top above them for the rasp
  z33: { bands: [['v6_idle'], ['v6_low'], cut('z33', 3, 2600), cut('z33', 3, 3400, 1), ['rs_4750', 0.8], ['rs_6250', 0.85]], eq: [1, 2, 0], gain: 1.08, pop: [0.5, 0.2, 0.45, 0.1, 0.95], layer: 0.3 },
  // VR38: the VQ family's loops, darker, more synth (turbos, intake)
  r35: { bands: [['v6_idle'], ['v6_low'], cut('z33', 3, 2600), cut('z33', 3, 3400, 1), ['rs_6250', 0.8]], eq: [1, -3, -6], gain: 1.06, pop: [0.6, 0.35, 0.5, 0.3, 0.9], layer: 0.6 },
  // F20C: its own loops to 6200 (on and off throttle), the synth carries the VTEC top end
  s2000: { bands: [['n_2750'], cut('s2000', 2, 1800), cut('s2000', 2, 2600, 1), cut('s2000', 2, 3600, 1), cut('s2000', 2, 4800, 1), cut('s2000', 2, 6200, 1)], eq: [-1, 2, 3], gain: 1.0, pop: [0.35, 0.1, 0.4, 0.05, 1.1], layer: 0.3 },
  // naturally aspirated fours on the generic four loops, each with its own voice on top
  ae86: { bands: I4, eq: [-3, 3, 3], gain: 0.98, pop: [0.3, 0.05, 0.35, 0, 1.15], layer: 0.5 },
  altezza: { bands: I4, eq: [-1, 1, 1], gain: 1.0, pop: [0.35, 0.05, 0.35, 0, 1.08], layer: 0.45 },
  e30: { bands: I4, eq: [1, 1, 5], gain: 1.0, pop: [0.45, 0.1, 0.45, 0.05, 1.05], layer: 0.5 },
  // FA20/FA24 boxers: the four loops darkened, the unequal-pulse synth carries the boxer burble
  brz: { bands: I4, eq: [0, -3, -4], gain: 1.0, pop: [0.3, 0.05, 0.3, 0, 0.95], layer: 0.5 },
  gr86: { bands: I4, eq: [7, 3, 3], gain: 1.04, pop: [0.7, 0.15, 0.65, 0.1, 0.9], layer: 0.65 },
  // race V8 to 8200: road V8 at the bottom, the flat-plane F40 loop through the middle, the hard top loop above
  rival: { bands: [['v8_idle'], ['v8_low'], ['v8_mid'], ['f40_5900'], ['v10_high']], eq: [0, 2, 4], gain: 1.0, pop: [0.8, 0.45, 0.6, 0.4, 1], layer: 0.25 },
  brawler: { bands: [['v8_idle'], ['gt_1950'], ['v8_mid'], ['v8_high']], eq: [1, 2, 2], gain: 1.16, pop: [0.7, 0.2, 0.5, 0.1, 0.85], layer: 0.2 },
  rtr: { bands: [['gt350_850'], ['gt_1950'], ['v8_mid'], ['v8_high']], eq: [3, 2, 1], gain: 1.16, pop: [0.85, 0.3, 0.7, 0.2, 0.82], layer: 0.3 },
  // LS9: the big-block-ish V8 loops, heavy low end, the synth adds the lope and the blower whine
  c6: { bands: [['v8_idle'], ['v8_low'], ['v8_mid'], ['v8_high', 0.9]], eq: [4, 0, -2], gain: 1.12, pop: [0.6, 0.2, 0.55, 0.15, 0.8], layer: 0.35 },
  veloce: { bands: [['v8_idle'], ['f40_2800'], ['f40_5900']], eq: [-2, 3, 4], gain: 0.9, pop: [0.9, 0.5, 0.5, 0.5, 0.95], layer: 0.2 },
  skoll: { bands: [['v8_idle'], ['v8_low'], ['f40_2800'], ['f40_5900'], ['v10_high']], eq: [0, 3, 5], gain: 0.95, pop: [1, 0.8, 0.7, 0.8, 1], layer: 0.3 },
  sturm: { bands: [['rs_2200'], ['v6_low'], ['rs_4750', 0.75], ['rs_6250'], ['rs_7200'], ['rs_8750']], eq: [0, 2, 2], gain: 1.05, pop: [0.4, 0.1, 0.4, 0, 1.15], layer: 0.15 },
  tempesta: { bands: [['v12_idle'], ['v12_mid'], ['v12_high'], ['v10_high']], eq: [0, 2, 3], gain: 1.08, pop: [0.6, 0.35, 0.6, 0.3, 1], layer: 0.2 },
  // [f1] the 2.4 V8 at 4500-18,000 rpm: the road V8's mid loop at idle, the flat-plane F40 loop through the middle and the V10's
  // top loop above, each re-pitched to the live revs (the top one ~2x at the limit: the scream), the synth voice carries more of it
  f1: { bands: [['v8_mid'], ['f40_5900'], ['v10_high']], eq: [-4, 2, 6], gain: 0.95, pop: [0.5, 0.3, 0.5, 0.2, 1.1], layer: 0.45 },
};
CAR_SMP.s14rb = { ...CAR_SMP.s14, eq: [2, 5, 6], gain: 1.05, pop: [1, 0.9, 0.85, 0.65, 1.0], layer: 0.5 };
CAR_SMP.e46 = { ...CAR_SMP.ronin, eq: [-1, 3, 3], pop: [0.4, 0.1, 0.4, 0, 1.05], layer: 0.45 };
// [cA] car batch A loops: the closest recordings in the set, each car's own synth voice layered on top
CAR_SMP.mx5 = { bands: I4, eq: [-2, 2, 2], gain: 1.0, pop: [0.35, 0.05, 0.35, 0, 1.12], layer: 0.5 };   // NA four on the generic four loops
CAR_SMP.z432 = { ...CAR_SMP.ronin, eq: [-1, 3, 4], pop: [0.3, 0.05, 0.35, 0, 1.08], layer: 0.55 };   // [audit] stock carbs: little overrun crackle      // twin-cam six: the RB26 / flat-six loops, brighter
CAR_SMP.markii = { bands: [['v6_idle'], cut('r34', 3, 2100, 1), cut('r34', 3, 2900), cut('skyline', 3, 3800), ['rs_6250', 0.85], ['rs_7200']], eq: [4, 1, 0], gain: 1.06, pop: [1, 0.85, 0.85, 0.6, 0.95], layer: 0.5 };   // turbo six: Skyline recordings
CAR_SMP.e36 = { ...CAR_SMP.e46, eq: [0, 2, 2], layer: 0.45 };                                             // BMW straight six (the E46 set)
CAR_SMP.p930 = { bands: [['rs_2200'], ['v6_low'], ['rs_4750', 0.75], ['rs_6250']], eq: [2, 0, -3], gain: 1.0, pop: [0.35, 0.15, 0.35, 0.1, 0.95], layer: 0.35 };   // Porsche flat-six recordings, darkened by the turbo
CAR_SMP.gt500 = { bands: [['v8_idle'], ['gt_1950'], ['v8_mid'], ['v8_high']], eq: [4, 2, 1], gain: 1.16, pop: [0.9, 0.45, 0.8, 0.35, 0.85], layer: 0.35 };   // S550 Mustang V8 recordings
CAR_SMP.viper = { bands: [['v8_idle'], ['v8_low'], ['v10_mid'], ['v10_high', 0.9]], eq: [3, 1, 0], gain: 1.05, pop: [0.7, 0.4, 0.6, 0.3, 0.9], layer: 0.45 };   // V8 below, the V10 loops above, more synth (deeper than the BMW V10)
// [evrace] recordings under the new cars (layer: the share of each car's own synth voice kept on top)
CAR_SMP.hoonicorn = { bands: [['v8_idle'], ['v8_low'], ['v8_mid'], ['v8_high']], eq: [5, 2, 3], gain: 1.18, pop: [1, 0.9, 0.9, 0.7, 0.85], layer: 0.35 };
CAR_SMP.sti = { ...CAR_SMP.gr86, eq: [6, 2, 1], gain: 1.04, pop: [0.8, 0.5, 0.7, 0.3, 0.92], layer: 0.65 };
CAR_SMP.delta = { ...CAR_SMP.missile, eq: [1, 2, 2], pop: [1, 0.95, 1, 0.85, 1.0], layer: 0.4 };   // rally anti-lag: dense crackle and bangs
CAR_SMP.lc500 = { ...CAR_SMP.brawler, eq: [1, 3, 3], gain: 1.12, pop: [0.3, 0.05, 0.35, 0.05, 0.9], layer: 0.3 };   // [audit] factory valved exhaust: a light burble on lift, no bangs
CAR_SMP.zgt4 = { ...CAR_SMP.r35, eq: [1, 2, 2], gain: 1.08, pop: [0.7, 0.4, 0.6, 0.3, 0.92], layer: 0.5 };
CAR_SMP.m4gt3 = { ...CAR_SMP.ronin, eq: [0, 3, 4], gain: 1.05, pop: [0.7, 0.4, 0.6, 0.3, 1.0], layer: 0.4 };
CAR_SMP.amggt3 = { bands: [['v8_idle'], ['v8_low'], ['v8_mid'], ['v8_high']], eq: [3, 3, 3], gain: 1.15, pop: [0.9, 0.6, 0.8, 0.4, 0.9], layer: 0.3 };
CAR_SMP.lc70 = { bands: [['v8_mid'], ['f40_5900'], ['v10_high']], eq: [-2, 2, 5], gain: 0.95, pop: [0.6, 0.4, 0.5, 0.3, 1.05], layer: 0.4 };
CAR_SMP.r18 = { bands: [['v6_idle'], ['v6_low']], eq: [2, -6, -12], gain: 0.8, pop: [0, 0, 0, 0, 1], layer: 0.75 };   // diesel: the low loops muffled, the synth's whoosh on top
const POP0 = [0.6, 0.2, 0.4, 0.1, 1];
// [pops] who crackles, and when. The user: "so many weird engine pops ... constantly crackling on just normal cars". Overrun
// pops now come only after a hard lift (throttle > 0.7 within the last 0.35 s, closed, at high revs) that wins its roll,
// for a short window, then a cooldown; never while cruising or on part throttle, never on every throttle twitch.
//   lift  odds that a qualifying lift pops   minR  revs needed (of the redline)   win  the overrun window (s)
//   rate  crackles / s in the window          cool  cooldown after it (s)          up / down  upshift bang / downshift crackle odds
//   lim   limiter crackle (0..1)              lvl   crackle level                  bang  share of the window's shots that are backfires
// classes: stock (almost none: a soft burble on a hard lift at most), burble (factory sport exhausts with a burble map),
// tuned (ECU tune, cat-back / titanium, aftermarket builds), race (straight pipe, race cars, anti-lag); EVs / diesel none.
const POP_POLICY = {
  stock: { lift: 0.15, minR: 0.72, win: 0.3, rate: 3, cool: 6, up: 0, down: 0, lim: 0, lvl: 0.55, bang: 0 },
  burble: { lift: 0.5, minR: 0.66, win: 0.55, rate: 4.5, cool: 3, up: 0.08, down: 0.2, lim: 0, lvl: 0.7, bang: 0 },
  tuned: { lift: 0.75, minR: 0.58, win: 0.9, rate: 5.5, cool: 1.6, up: 0.3, down: 0.4, lim: 0.4, lvl: 0.85, bang: 0.05 },
  race: { lift: 1, minR: 0.48, win: 1.6, rate: 8, cool: 0.6, up: 0.6, down: 0.7, lim: 1, lvl: 1, bang: 0.16 },
};
const POP_RANK = { none: 0, stock: 1, burble: 2, tuned: 3, race: 4 };
// factory exceptions by voice id (a swapped engine speaks with its donor's id): sport exhausts with a burble map, the
// roster's aftermarket builds, race cars and the rally car's anti-lag; the diesel never pops
const FACTORY_POPS = { m4: 'burble', gt500: 'burble', lc500: 'burble', sturm: 'burble', tempesta: 'burble', rtr: 'burble', skoll: 'burble', amggt: 'burble', ftype: 'burble',
  a90: 'tuned', markii: 'tuned', s14rb: 'tuned', r33: 'tuned', s2000: 'tuned', r35: 'tuned', veloce: 'tuned', sti: 'tuned',
  hoonicorn: 'race', delta: 'race', amggt3: 'race', m4gt3: 'race', rival: 'race', zgt4: 'race', lc70: 'race', f1: 'race', r18: 'none' };
function popClass(car) {
  if (car.engine === 'electric' || car.engine === 'diesel' || car.engine === 'twostroke') return 'none';   // [snd2] no afterfire: a diesel has no unburnt fuel to light, a two-stroke burbles (its synth crackle bed)
  const f = FACTORY_POPS[car.id] || 'stock'; if (f === 'none') return 'none';
  const m = car.mod && car.mod.popClass;
  return m && (POP_RANK[m] || 0) > POP_RANK[f] ? m : f;
}
// [snd2] what an overrun pop sounds like on each engine. An afterfire is unburnt fuel lighting in the hot pipe: a sharp
// broadband crack (the flame front), a low thump of the pressure wave in the silencer (lower and fuller the bigger the
// bore and the pipe), and the pipe ringing for a few ms; firings come in clusters, one per cylinder that dumps fuel.
// Big, slow V8s give a few deep, spaced "booms"; a high-revving four a quick chatter; a rotary a machine-gun crackle.
//   pitch  playback of the recorded crackle (used where the car has no tuned set of its own)   rate  clusters x the pop policy
//   n      shots per cluster [min, max]          gap  seconds between them [min, max]
//   body   Hz of the pipe's thump and its level   crack  level of the flame front's crack   ring  the tailpipe's resonance (Hz)
const POP_CHAR = {
  big: { pitch: 0.76, rate: 0.6, n: [1, 2], gap: [0.1, 0.18], body: 58, bodyLvl: 1.0, crack: 0.55, ring: 165 },      // big-bore cross-plane V8
  v8: { pitch: 0.84, rate: 0.7, n: [1, 3], gap: [0.07, 0.13], body: 70, bodyLvl: 0.85, crack: 0.7, ring: 200 },     // a revvier or flat-plane V8
  v10: { pitch: 0.95, rate: 0.8, n: [1, 3], gap: [0.05, 0.1], body: 88, bodyLvl: 0.6, crack: 0.85, ring: 260 },    // V10 / V12
  six: { pitch: 0.92, rate: 0.85, n: [1, 3], gap: [0.05, 0.11], body: 84, bodyLvl: 0.7, crack: 0.8, ring: 235 },   // straight / V / flat six
  four: { pitch: 1.1, rate: 0.8, n: [2, 4], gap: [0.03, 0.065], body: 112, bodyLvl: 0.5, crack: 1.0, ring: 330 },  // fours and threes
  boxer: { pitch: 1.0, rate: 0.85, n: [2, 3], gap: [0.04, 0.075], body: 98, bodyLvl: 0.6, crack: 0.9, ring: 290 }, // flat four: a lower, lumpier chatter
  rotary: { pitch: 1.22, rate: 0.7, n: [3, 5], gap: [0.02, 0.042], body: 132, bodyLvl: 0.4, crack: 1.15, ring: 390 },
  single: { pitch: 1.02, rate: 0.6, n: [1, 2], gap: [0.09, 0.16], body: 92, bodyLvl: 0.9, crack: 0.9, ring: 280 },   // a thumper's decel pops
};
// the car's pop character: its layout, then its exhaust (career mod: raw 0..1 straight pipe, deep cat-back, edge) and turbo
function popChar(car) {
  const e = car.engine, cyl = car.cylinders | 0;
  const b = e === 'v8' && !car.turbo && car.redline <= 6800 ? POP_CHAR.big : e === 'v8' || e === 'v8f' ? POP_CHAR.v8 : e === 'v10' || e === 'v12' || cyl >= 10 ? POP_CHAR.v10
    : e === 'i6' || e === 'v6' || e === 'flat6' || cyl === 5 || cyl === 6 ? POP_CHAR.six : e === 'flat4' ? POP_CHAR.boxer : e === 'rotary' ? POP_CHAR.rotary
      : e === 'single' ? POP_CHAR.single : POP_CHAR.four;
  const m = car.mod || {}, raw = clamp(+m.raw || 0, 0, 1), deep = clamp(+m.deep || 0, 0, 1), tb = car.turbo ? 0.85 : 1;
  return { pitch: b.pitch * (1 - 0.05 * deep), rate: b.rate * (1 + 0.6 * raw + 0.3 * deep), n0: b.n[0], n1: b.n[1] + Math.round(1.5 * raw), gap: b.gap,
    body: b.body * (1 - 0.08 * deep), bodyLvl: b.bodyLvl * (1 + 0.6 * deep + 0.3 * raw) * tb, crack: b.crack * (1 + 0.5 * raw) * tb, ring: b.ring * (1 - 0.06 * raw), own: false };
}
// [audit] how each car changes gear (the rest: H-pattern manual, a lever, the clutch and a 0.12 s torque gap):
//   seq       dog-ring sequential: a short hard cut (ignition cut), a sharp dog click, no lever or clutch clunk
//   seamless  the F1 seamless-shift box: next to no gap, no mechanical sound
//   dct       dual-clutch / multi-clutch: a ~50 ms torque handover, no mechanical sound (the upshift bark is the engine's)
//   auto      torque-converter automatic: a soft, longer dip, nothing mechanical
const SHIFT_KIND = { rival: 'seq', hoonicorn: 'seq', amggt3: 'seq', m4gt3: 'seq', zgt4: 'seq', lc70: 'seq', r18: 'seq', tempesta: 'seq',
  f1: 'seamless', sturm: 'dct', r35: 'dct', gt500: 'dct', skoll: 'dct', a90: 'auto', lc500: 'auto' };
const SHIFT_FEEL = { h: [0.12, 0.13, 0.008], seq: [0.07, 0.06, 0.004], seamless: [0.03, 0.7, 0.005], dct: [0.05, 0.35, 0.006], auto: [0.18, 0.55, 0.03] };   // [gap s, depth, attack tc]
// [loud] Engine loudness per car, in two steps.
// 1) The loops: integrated loudness of every engine loop (ffmpeg ebur128, the loop played 16x; Dec 3). The car-specific
//    e_* cuts sit near -15.5 LUFS, the library loops near -21, so a car's bands jumped by up to ~9 dB as the revs crossed
//    from one file to the next. Each band is now levelled to the mean of its car's bands (at most ±6 dB).
const LOOP_LUFS = { e_r34_off_2100: -16.5, e_r34_on_2100: -15.8, e_r34_on_2900: -15.5, e_r34_on_3800: -15.5, e_s2000_off_2600: -16.6, e_s2000_off_3600: -16.4, e_s2000_off_4800: -16.0, e_s2000_off_6200: -15.6, e_s2000_on_1800: -15.4, e_s2000_on_2600: -16.1, e_s2000_on_3600: -16.2, e_s2000_on_4800: -16.0, e_s2000_on_6200: -15.6, e_skyline_on_3800: -14.9, e_z33_off_3400: -15.1, e_z33_on_2600: -15.2, e_z33_on_3400: -15.0, n_2750: -20.9, i4_high: -21.6, i4_low: -21.3, i4_mid: -21.4, i4turbo_idle: -22.6, v6_idle: -24.9, v6_low: -21.4, v8_high: -20.8, v8_idle: -21.4, v8_low: -21.0, v8_mid: -21.4, v10_high: -17.9, v10_mid: -21.5, v12_high: -19.6, v12_idle: -20.3, v12_mid: -19.7, rs_2200: -18.4, rs_4750: -19.2, rs_6250: -20.6, rs_7200: -20.0, rs_8750: -19.9, f40_2800: -20.7, f40_5900: -19.8, gt350_1900: -22.2, gt350_850: -21.9, gt_1950: -20.2 };
// 2) The car: CAR_CAL (dB) levels every car's rendered engine to the same loudness (dev/engine_loud.js: an offline
//    render of the same full-load pull for each car, before the master dynamics), then CAR_DB sets how loud the real
//    car is next to an average one. Sources per car in CREDITS.md → "Engine loudness"; spread kept playable
//    (the EV at -14 dB, nothing above +4). Missing ids: 0.
const CAR_DB = { tesla: -14, brz: -2.5, gr86: -2, altezza: -1.5, s14: -1, s13: -0.5, laurel: 0, missile: 0, ae86: 0, fc3s: -0.5, spindle: 0,
  kaiju: -0.5, r35: -0.5, r32: -0.5, ronin: 0, r33: 0.5, a90: 0, z33: 0.5, s2000: 1, e30: 1.5, s14rb: 1.5, rtr: 1, brawler: 1.5, c6: 1.5,
  skoll: 2.5, sturm: 3, veloce: 4, rival: 4, tempesta: 4, f1: 4 };   // [f1] a 2011 F1 V8: as loud as the loudest (~130 dB at the car)
// measured Dec 3 (dev/engine_loud.js; reference = median car, -23.8 dB RMS over both pulls, pre-dynamics)
const CAR_CAL = { ae86: -2.4, s13: 0.1, laurel: 0, e30: -2.5, fc3s: 0.6, altezza: -0.2, gr86: -4.2, brz: -1.8, s14: 1.3, s14rb: -0.9, missile: 1, s2000: -3.6, z33: 0.3, spindle: 1.4, kaiju: 0.9, r32: -2.1, r33: -1.7, ronin: -1.3, a90: 0, brawler: -0.8, rtr: -1.3, rival: 0.6, c6: -1.1, r35: 0, sturm: 0.6, veloce: 1.6, tempesta: 0.6, skoll: 0.7, tesla: 9.6, f1: -0.3 };   // [f1] measured Dec 3 against r35 (the calibrated median), dev/engine_loud.js
// [cA] batch A loudness: CAR_DB from the real cars (CREDITS.md "Engine loudness"), CAR_CAL measured with dev/engine_loud.js
Object.assign(CAR_DB, { mx5: -1.5, z432: 1, markii: 2.5, e36: 0.5, p930: 1, gt500: 2.5, viper: 3.5 });
Object.assign(CAR_CAL, { mx5: -2.0, z432: -1.3, markii: -1.3, e36: -1.3, p930: 0.6, gt500: -1.3, viper: 0 });
// [evrace] loudness: the R18 is famously near-silent (the diesel through two particulate filters: the turbo is what you hear),
// the EVs as quiet as the Model S, the Ioniq's speakers a little louder, the Hoonicorn and the GT3 / LMP cars at the top of the scale
Object.assign(CAR_DB, { ioniq5n: -12, taycan: -14, nevera: -12, lc500: 1.5, delta: 1.5, sti: 1, hoonicorn: 4, zgt4: 3, m4gt3: 3.5, amggt3: 4, lc70: 4, r18: -6 });
Object.assign(CAR_CAL, { ioniq5n: 9.6, taycan: 6.7, nevera: 8.4, lc500: -0.8, delta: 0.8, sti: -3.5, hoonicorn: -2.1, zgt4: -0.6, m4gt3: -2, amggt3: -1.3, lc70: 0.4, r18: -0.9 });   // measured with dev/engine_loud.js like the rest
// [c3] car batch 3 voices, loops and loudness (BMW M4 Competition G82, Fairlady Z / 300ZX Twin Turbo Z32, Chaser Tourer V JZX100)
Object.assign(VOICES, {
  // crackle on lift in Sport+; the 8-speed automatic's soft shifts (SHIFT_KIND)
  m4: { ...ENGINES.i6, on: [3.0, 14], off: [5.5, 19], cylVar: 0.04, formants: [[150, 1.2, 4], [480, 2.1, 5], [1300, 2.6, 6], [3000, 2.2, 4]], lp: [1500, 7800], tilt: 6,
    drive: 1.0, lope: 0.03, jitter: 5, intake: 0.55, hiss: 0.9, burble: 0.95, chop: 15, disp: 0.65, tick: 0.35, gain: 1.15, top: 0.85, seed: 541,
    turbo: { ...TURBO, whistle: 0.5, hiss: 1.2, bov: 0.3, flutter: 0.15, wg: 0.6, f0: 1700, f1: 4600 } },
  // VG30DETT 60-degree V6 with two small Garretts: a hollow, slightly gruff V6 drone, rising to a rasp at 7000, a soft whistle and a stock blow-off
  z32: { ...ENGINES.v6, on: [3.0, 14], off: [5.5, 19], formants: [[115, 1.3, 5], [380, 2.0, 5], [1050, 2.4, 6], [2400, 2.2, 4]], lp: [1300, 7000], tilt: 6,
    drive: 1.05, lope: 0.05, jitter: 7, intake: 0.55, hiss: 0.9, burble: 0.7, chop: 15, disp: 0.65, tick: 0.45, gain: 1.2, top: 0.9, seed: 547,
    turbo: { ...TURBO, whistle: 1.0, hiss: 1.1, bov: 1.1, flutter: 0.6, f0: 1800, f1: 5000 } },
  // 1JZ-GTE VVT-i on its stock CT15B single turbo and exhaust: the Mark II's smooth six, quieter, a stock whoosh and flutter
  chaser: { ...VOICES.markii, drive: 1.0, burble: 0.7, gain: 1.15, top: 0.9, seed: 557,
    turbo: { ...TURBO, whistle: 1.1, hiss: 1.0, bov: 1.2, flutter: 0.7, wg: 0, f0: 1800, f1: 5000 } },
});
CAR_SMP.m4 = { ...CAR_SMP.m4gt3, eq: [2, 1, 0], gain: 1.05, pop: [0.85, 0.4, 0.75, 0.3, 0.92], layer: 0.5 };   // BMW straight six (the M4 GT3 set: RB26 / six loops), road exhaust
CAR_SMP.z32 = { ...CAR_SMP.z33, eq: [1, 0, -2], pop: [0.6, 0.3, 0.55, 0.2, 0.92], layer: 0.45 };            // Nissan V6: the VQ loops, darker
CAR_SMP.chaser = { ...CAR_SMP.markii, eq: [2, 0, -1], gain: 1.04, pop: [0.7, 0.4, 0.6, 0.35, 0.95], layer: 0.5 };   // 1JZ: the Mark II's Skyline loops
Object.assign(SHIFT_KIND, { m4: 'auto' });   // ZF 8HP torque-converter automatic
// loudness: CAR_DB from the real cars (CREDITS.md "Engine loudness"), CAR_CAL measured with dev/engine_loud.js like the rest
Object.assign(CAR_DB, { m4: 1.5, z32: 0, chaser: -0.5 });
Object.assign(CAR_CAL, { m4: -1.2, z32: 0.6, chaser: -1.2 });
// [snd2] FUN class loudness: a 125 cc kart and a 450 cc quad are loud for their size, the CT680 louder still (straight stack,
// jake brake), the kei truck's 656 cc three quiet. CAR_CAL from an offline full-load render against 'missile' (WOT, pre-dynamics)
Object.assign(CAR_DB, { gokart: 1, quad: 1, ct680: 1.5, keitruck: -2 });
Object.assign(CAR_CAL, { gokart: -5.7, quad: -1.2, ct680: -2.5, keitruck: -0.8 });   // measured Dec 4 against e36, markii, z33, a90, r35 (their base + CAR_CAL, mean -25.9 dB)
// [evrace] per-car electric voices for _evVoice: o = the orders (x motor revolutions per second) of the whine, the reduction-gear
// hum, the gear mesh and the regen tone; g = their levels and the inverter hiss; top = the motor's top revs; synth = a sound
// generator layered on top. Model S: the original voice. Nevera R: four motors with straight-cut reduction gears, a higher
// whine and a loud mesh (the "spaceship" sound). Taycan: lower orders, a stronger hum and the Porsche Electric Sport Sound
// (a synthesized low tone that rises with speed). Ioniq 5 N: its two motors' whine (no N Active Sound+ engine: electric only).
const EV_VOICE = {
  tesla: { o: [6, 1.5, 19, 12.06], g: [1, 1, 1, 1, 1], top: 18000 },
  nevera: { o: [8, 2, 23, 15.9], g: [1.25, 0.9, 3.2, 1.1, 1.5], top: 21000 },
  taycan: { o: [4, 1, 14, 9.03], g: [0.85, 1.8, 0.8, 0.9, 0.8], top: 19000, synth: { order: 0.42, base: 38, gain: 0.05, lp: 900 } },
  ioniq5n: { o: [6, 1.5, 17, 12.06], g: [1, 1, 1.2, 1, 1], top: 21000 },
};
const carDb = (car) => { const k = CAR_DB[car.id] !== undefined || CAR_CAL[car.id] !== undefined ? car.id : likeId(car); return (CAR_DB[k] || 0) + (CAR_CAL[k] || 0); };
const bandFiles = (sd) => [...new Set(sd.bands.flatMap((b) => (Array.isArray(b) ? [b[0]] : [b.on, b.off].filter(Boolean))))];
// [snd2] the diesel: the truck-cab and idle V6 loops under a mostly synthesized six (the clatter and the jake are the synth's);
// a single or a two-stroke has no recording that fits (a four's loops at 14,000 rpm buzz like a four): synthesis only
const DIESEL_SMP = { bands: [['v6_idle'], ['v6_low']], eq: [4, -2, -8], gain: 0.9, pop: [0, 0, 0, 0, 1], layer: 0.7 };
const smpDef = (car) => car.engine === 'electric' || car.engine === 'single' || car.engine === 'twostroke' ? null : car.engine === 'diesel' && !CAR_SMP[likeId(car)] ? DIESEL_SMP : CAR_SMP[likeId(car)] || (car.engine === 'i4' || car.engine === 'i3' || car.engine === 'flat4' ? CAR_SMP.missile : car.engine === 'v8' ? CAR_SMP.brawler
  : car.engine === 'v12' || car.engine === 'v10' ? CAR_SMP.tempesta : car.engine === 'flat6' || car.engine === 'v6' ? CAR_SMP.sturm : car.engine === 'i6' ? CAR_SMP.ronin : car.engine === 'rotary' ? CAR_SMP.spindle : null);
// ambience beds: [file, gain, playback rate, low-pass Hz (0 = none)]
const BED_REC = { rain: ['bed_rain_01', 0.080, 1, 0], port: ['bed_port_02', 0.072, 1, 0], city: ['bed_downtown_01', 0.048, 1, 1400], wind: ['bed_wind_coast_01', 0.056, 1, 0],
  breeze: ['bed_wind_coast_01', 0.032, 0.9, 2500], gale: ['bed_wind_coast_01', 0.120, 1.15, 0], drywind: ['bed_wind_coast_01', 0.064, 0.8, 1600], river: ['fountain_01', 0.112, 1, 0],
  birds: ['bed_park_day_01', 0.035, 1, 0], station: ['bed_industrial_01', 0.080, 1, 0], hum: ['ac_hum_02', 0.048, 1, 0], crowd: ['bed_crowd_01', 0.072, 1, 0] };
// [music] playlists: 'menu' (title, map select), 'garage' (car select) and one per map id for the drive slot (a run, its
// finish and results). Each song is one file in public/drift/audio/ (Ogg Opus 128 kbps, every track normalized to
// -16 LUFS by tools/audio/music_prep.py) with its loop: the intro plays once, then loopStart → loopEnd (seconds, whole
// bars, matched at the seam) repeats. loopEnd 0 = the whole song repeats (where no seam inside it was clean enough).
// gain = per-song trim. hitOffset/bpm (menu): the first strong downbeat and the tempo, for startMenuMusic(). A song is
// fetched only when its slot or map starts, never up front. An empty list is silence (the circuits: engine and ambience
// only); a map id not listed here is silent too.
const song = (file, loopStart, loopEnd, extra) => ({ file, loopStart, loopEnd, gain: 10 ** ((SONG_DB[file.slice(6)] || 0) / 20), ...extra });
// [music] loudness match: what each song's loop (whole song where there is none) measures, integrated, with ffmpeg ebur128
// (Dec 3): the files are all -16 LUFS overall, but their loops run -17.6 to -15.3. dB trim per song = -16 - loop LUFS.
//   menu -16.5 · garage -15.7 · lot -16.0 · airfield -16.7 · harbor -15.8 · valley -17.6 · heights -15.9 · coast -15.6
//   redrock -16.0 · city -15.3 · sakura -15.3 · island -15.8 · ring -16.0   (true peaks -1.2 to -6.1 dBTP: headroom kept)
// [music] heights (Glacier Pass) -4 dB under its loudness match: the user found it too loud
const SONG_DB = { menu: 0.5, garage: -0.3, lot: 0, airfield: 0.7, harbor: -0.2, valley: 1.6, heights: -4.1, coast: -0.4, redrock: 0, city: -0.7, sakura: -0.7, island: -0.2, ring: 0, vine: 0, highland: -0.3, pg: -0.2, karst: -0.2 };   // [music] Dec 5 loops: vine -16.0 · highland -15.7 · pg -15.8 · karst -15.8
const MUSIC_LISTS = {
  menu: [song('music_menu', 10.1998, 47.1229, { hitOffset: 0.9691, bpm: 130 })],   // Future Chillout Beat: 20 bars on the downbeat grid
  garage: [song('music_garage', 11.2967, 160.63)],      // Let It Flow - Scientific
  lot: [song('music_lot', 65.73, 146.37)],              // Neon Raceway - ELFL
  airfield: [song('music_airfield', 42.2241, 200.8328)], // Erupt - AGST
  harbor: [song('music_harbor', 70.17, 178.1703)],      // Dark Tech Beat
  valley: [song('music_valley', 14.7457, 49.0316)],     // Ardie Son - The New World (12 bars)
  heights: [song('music_heights', 0, 0)],               // Danny Shields - Tethered to the Sky (free tempo: whole song)
  coast: [song('music_coast', 29.3883, 123.0468)],      // Igor Vitte - Malibu
  redrock: [song('music_redrock', 0, 0)],               // Sunset Rider - Speedy The Spider (whole song)
  city: [song('music_city', 19.5304, 103.0087)],        // Matrix - BLUE STEEL
  sakura: [song('music_sakura', 37.3309, 127.6838)],    // ZISO - Thank God You Left
  island: [song('music_island', 25.2076, 114.5869)],    // Takiti - Lawd Ito
  ring: [song('music_ring', 0, 0)],                     // Ben Elson - Callisto 8 (whole song)
  vine: [song('music_vine', 9.7797, 120.0402)],         // California Sunset - OTE (68 bars at 148, user's pick Dec 5)
  highland: [song('music_highland', 69.2809, 149.2809)], // Skywards - Aiyo (44 bars at 132, user's pick Dec 5)
  pg: [song('music_pg', 16.2722, 157.1417)],            // Hype Stickers - Dusty Decks (54 bars at 92, user's pick Dec 5)
  karst: [song('music_karst', 5.22, 125.22)],          // Ancient World - Envato (48 bars at 96, user's pick Dec 5, round 2)
  circuit: [], cota: [], outback: [],   // [outback]                                // no music: lap times, engine and ambience
};
// [intro] title-drop sting (startMenuMusic sting: true): intro_whoosh is loudest INTRO_PEAK s in, intro_boom hits at once
const MASTER_TRIM = 0.6;   // [vol2] the user: everything quieter overall (-4.4 dB), the percentages unchanged
const INTRO_STING = ['intro_whoosh', 'intro_boom'], INTRO_PEAK = 0.455;
// slot level before the Music volume: driving sits lower so the engine stays on top
// [music] +3 dB on all three (Dec 3: the music sat too low); the Music slider still scales these
const MUSIC_LEVEL = { menu: 0.565, garage: 0.593, drive: 0.78 };   // [mix] drive +6.5 dB over 0.367 (measured: the songs sat ~7 dB under the engine on throttle)

// indices into the parameter cache (update() only schedules automation for values that actually moved)
const FREQ = 0, LOAD = 1, DRIVE = 2, LPF = 3, LEVEL = 4, INT_F = 5, INT_G = 6, HISS = 7, CRK = 8, CRK_R = 9, CHOP = 10,
  LOPE_A = 11, LOPE_D = 12, TW_F = 13, TW_G = 14, TH_G = 15, TH_F = 16, TICK = 17, WG_G = 18, AX0 = 19, AX1 = 28,
  ROAD_F = 37, ROAD_G = 38, WIND_F = 39, WIND_G = 40, OFF_F = 41, OFF_G = 42, OFF_R = 43, OFFH_F = 44, OFFH_G = 45, OFF_Q = 46,
  PING_G = 47, PING_R = 48, KERB_F = 49, KERB_G = 50, KERB_P = 51, SPRAY_G = 52, IN_LP = 53, IN_ENG = 54, IN_TIRE = 55,
  SLAP_T1 = 56, SLAP_T2 = 57, SLAP_G = 58, REV_G = 59, BOOM = 60, BED_RIVER = 61, BED_RAIN = 62, BED_LIVE = 63, S_LP = 64, S_LV = 65, SB0 = 66, SPOOL_R = 78, SPOOL_G = 79, SLAP_GL = 80, SLAP_GR = 81, MUS_DRV = 82, SC_F = 83, SC_G = 84, SC_N = 85, SC_NG = 86, SC_HF = 87, SC_N1 = 88, SC_NN = 89, EX_RG = 90, EX_RD = 91, CLAT_G = 92, NPARAM = 93;   // [exhaust] EX_RG / EX_RD: rasp gain / drive   // [sfx] SC_N / SC_NG / SC_HF: the fitted blower's air whine (noise band)
const A_SCR_F = 0, A_SCR_G = 1, A_SQ_F1 = 2, A_SQ_F2 = 3, A_SQ_O = 4, A_SQ_G = 5, A_PAN = 6, A_OSC_G = 7, A_JUD = 8;
const UNSET = 1e30;

const MIN_GAP = { bamboo: 0.035, wood: 0.06, pop: 0.03, backfire: 0.06, crash: 0.08, tirewall: 0.08, scrape: 0.11, cone: 0.04, shift: 0.05, ui: 0.02, combo: 0.03,
  handbrake: 0.25, handbrakeOff: 0.2, clutch: 0.2 };
const WORLD_SHOTS = { bamboo: 1, wood: 1, shift: 1, pop: 1, backfire: 1, crash: 1, tirewall: 1, scrape: 1, cone: 1, handbrake: 1, handbrakeOff: 1, clutch: 1 };
const COMBO_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class DriftAudio {
  /** @param {{ context?: BaseAudioContext, seed?: number }} opts  pass an OfflineAudioContext to render silently */
  constructor(opts = {}) {
    this.ctx = opts.context || null;
    this._ownCtx = !opts.context;
    this._seed = opts.seed || 0x51ed27;
    this.offline = false;
    this.ready = false;
    this.muted = false;
    this.vol = { master: 0.8, engine: 0.85, tires: 0.8, sfx: 0.9, ambience: 0.8, music: 0.7 };
    this.tune = { ...TUNE };
    this.car = { id: '', voice: null, engine: 'i4', cylinders: 4, idle: 900, redline: 7200, turbo: false };
    this.def = ENGINES.i4;
    this.map = 'none';
    this.env = ENVS.none;
    this.bed = null;
    this._pv = new Float64Array(NPARAM).fill(UNSET);
    this._cnt = new Int8Array(6);
    this._t = 0;
    this._paused = false;
    this._crk = 0; this._lim = 0; this._boostHold = 0; this._bovArmed = false; this._hbOn = false; this._clutch = false;
    this._live = false; this._rpm = 0; this._shT = -1; this._shRpm = 0; this._wdT = 0; this._hasCam = false; this._side = 1;
    this._last = {};
    this._sleepT = 0;
    this._rand = mulberry(this._seed ^ 0x9e3779b9);
    this.samples = opts.samples !== false;
    this._base = opts.base || (typeof document !== 'undefined' ? new URL('drift/audio/', document.baseURI).href : 'drift/audio/');
    this.buf = {}; this._req = {}; this.smpCore = false; this._lastPick = {}; this._sv = null;
  }

  // ---------------------------------------------------------------- recorded samples
  /** Promise that settles when every file asked for so far has been decoded (or has failed). For tests. */
  whenLoaded() { return Promise.all(Object.values(this._req)); }
  _load(names) {
    const ctx = this.ctx;
    return Promise.all(names.map((n) => this._req[n] || (this._req[n] = fetch(this._base + n + '.ogg')
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(n))))
      .then((b) => ctx.decodeAudioData(b)).then((b) => { this.buf[n] = b; return b; }).catch(() => null))));
  }
  _pick(pool) {
    const a = POOLS[pool]; let i = (this._rand() * a.length) | 0;
    if (a.length > 1 && i === this._lastPick[pool]) i = (i + 1 + ((this._rand() * (a.length - 1)) | 0)) % a.length;   // never the same take twice running
    this._lastPick[pool] = i; this._pk = a[i];
    return this.buf[a[i]];
  }
  // one recorded hit: random take, its own level and speed, optional low-pass, optional reverb send
  _one(pool, bus, gain, rate, rev, when, lp) {
    const b = this._pick(pool); if (!b || !(gain > 0) || !(gain - gain === 0) || !(rate > 0) || !(rate - rate === 0)) return;   // [nf]
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; src.connect(f); f.connect(g); } else src.connect(g);
    // [pop2] exhaust pops are a sharp crack, not a boom: the backfire takes carry ~0.6 s of their recording space's tail, so
    // they are cut to a short exponential decay (gone by ~0.25 s), and pops / crackles send far less to the map's reverb
    const pop = pool === 'backfire' || pool === 'crackle', t0 = when || ctx.currentTime;
    if (pool === 'backfire') { g.gain.setValueAtTime(gain, t0); g.gain.setTargetAtTime(0, t0 + 0.035, 0.04); }
    g.connect(bus); if (rev) this._send(g, pop ? rev * 0.25 : rev, bus);
    src.start(t0, Math.min(ONSET[this._pk] || 0, b.duration * 0.5)); if (pool === 'backfire') src.stop(t0 + 0.4);   // [snd2] from the take's own onset   // (stop only after start: Web Audio throws otherwise)
    if (bus._srcs) bus._srcs.push(src);   // an impact: _impacts() may cut it short
  }
  // [snd2] one afterfire: the recorded crackle (with a backfire's bang under it when `bang`) at the engine's pitch, the flame
  // front's sharp crack on top (the recordings stop at ~1.5 kHz: dull on their own), the pipe's low thump under it and, on
  // the first shot of a cluster, the tailpipe ringing. lvl is the crackle take's gain.
  _popShot(t, lvl, bang, first, pitch) {
    const E = this.eng, C = this._popC || POP_CHAR.four, R = this._rand; if (!(lvl > 0) || !(lvl < 10)) return;
    if (bang) this._one('backfire', E.out, lvl * 0.4, (0.85 + 0.25 * R()) * Math.sqrt(pitch), 0.12, t);
    this._one('crackle', E.out, lvl, pitch * (0.9 + 0.2 * R()), 0.15, t);
    this._noise(E.out, t, 'highpass', 2400 + 2000 * R(), 1900, 0.7, 0.0004, 0.005 + 0.006 * R(), lvl * 0.42 * C.crack, 0);
    this._tone(E.out, t, C.body * 1.9, C.body * (0.9 + 0.15 * R()), 'sine', 0.0015, 0.04 + 0.035 * R() + (bang ? 0.06 : 0), lvl * 0.5 * C.bodyLvl * (bang ? 1.4 : 1), 0);
    if (first) this._noise(E.out, t + 0.002, 'bandpass', C.ring * (0.94 + 0.12 * R()), C.ring * 0.9, 7, 0.001, 0.05 + 0.04 * R(), lvl * 2.2, 0.05);
  }
  // a cluster of afterfires, shot count and spacing by the engine (POP_CHAR); bangP: odds that the first one is a backfire
  _popCluster(t, lvl, bangP, P, raw) {
    const C = this._popC || POP_CHAR.four, R = this._rand, pitch = (C.own ? P[4] : C.pitch) * (1 - 0.08 * raw);
    const n = C.n0 + ((R() * (C.n1 - C.n0 + 1)) | 0);
    for (let i = 0, tt = t; i < n; i++) {
      this._popShot(tt, lvl * (i ? 0.5 + 0.45 * R() : 1), i === 0 && R() < bangP, i === 0, pitch);
      tt += C.gap[0] + (C.gap[1] - C.gap[0]) * R();
    }
  }
  // [snd2] a car hitting something, from the recordings and synthesis together. Every hit has the car's own body in it: the
  // recorded thud (lower and fuller the harder the hit, its top end opening with it), the mass behind it (a sine drop) and,
  // only when something really gives (k > 0.3), the panel crunch: a recorded crash and the crumple's grit. Over that the
  // surface's own voice (IMPACT_MAT): a guardrail's ringing beam and rattling posts, a steel wall's struck plate, a concrete
  // wall's dead thud and chips, rock's clack and falling grit, a plastic water barrier's hollow bonk and slosh, a steel
  // bollard's clang, timber's knock and splinter, a tire stack's rubbery thump. k 0..1.5 (1 = a full-speed hit).
  _crashRec(k, wall, o, t) {
    const R = this._rand, K = this.tune.impacts, kc = clamp(k, 0, 1), b = this._impact(o && o.pan, k);
    let kk = k * K; if (!(kk > 0)) return;
    if (wall === 'tire') {   // [pg2] a heavy rubbery thump: the recorded body hit pitched down, under it a low sine drop (the stack's mass) and the rubber's soft slap; the stack shuffles after a hard one
      this._one('body', b, 1.0 * kk, 0.66 + 0.12 * R(), 0.1, t, 1300); this._tone(b, t, 74, 38, 'sine', 0.006, 0.26, 0.75 * kk, 0.05); this._noise(b, t, 'bandpass', 380, 200, 1.3, 0.005, 0.1, 0.55 * kk, 0.1);
      if (k > 0.45) this._one('body', b, 0.45 * kk, 0.48 + 0.1 * R(), 0.1, t + 0.09 + 0.04 * R(), 700);
      return;
    }
    const M = IMPACT_MAT[wall] || (wall ? IMPACT_MAT.guardrail : IMPACT_MAT.car);   // no surface named (a landing, a roll): the car's body alone
    kk = (0.2 + 0.8 * k) * K;   // a light knock is still heard: ~16 dB from a tap to a full-speed hit, not 25
    // the car: thud, mass, and (a real hit) the crunch
    this._one('body', b, 0.8 * M.body * kk, M.rate * (0.96 - 0.2 * kc) * (0.94 + 0.12 * R()), 0.15, t, 1200 + 3800 * kc);
    if (k > 0.2) this._tone(b, t, (95 - 32 * kc) * M.rate, 36, 'sine', 0.003, 0.14 + 0.24 * kc, 0.22 * kk * M.mass, 0.04);
    const cr = clamp((k - 0.3) / 0.6, 0, 1.3) * M.crunch * K;
    if (cr > 0.02) {
      this._one(k > 0.8 ? 'crashH' : k > 0.55 ? 'crashM' : 'crashL', b, (k > 0.55 ? 0.7 : 0.4) * cr, 0.9 + 0.15 * R(), 0.2, t + 0.003, 2400 + 9000 * kc);
      this._noise(b, t + 0.002, 'bandpass', 1800 + 1000 * R(), 1100, 0.7, 0.002, 0.1 + 0.25 * kc, 0.85 * cr, 0.12, this.grainBuf);   // the crumple's grit
    }
    switch (M.kind) {
      case 'rail': {   // W-beam on posts: the beam rings (its modes, a rattle on them as the posts shake), the recorded clang
        this._one('metal', b, 0.42 * kk, 0.95 + 0.2 * R(), 0.3, t, 2500 + 6000 * kc);
        const rattle = this._gain(0.55, b); rattle._rv = b._rv; const lfo = this.ctx.createOscillator(); lfo.type = 'triangle';
        lfo.frequency.setValueAtTime(34 + 10 * R(), t); lfo.frequency.exponentialRampToValueAtTime(15, t + 0.6);
        lfo.connect(this._gain(0.45, rattle.gain)); lfo.start(t); lfo.stop(t + 0.75); b._srcs.push(lfo);
        this._modes(rattle, t, [287, 643, 1132, 1748, 2590], 34, 0.3 + 0.2 * kc, 5 * kk, 0.3);
        break; }
      case 'plate':   // a steel wall / container: a struck plate, low modes that ring long
        this._one('metal', b, 0.6 * kk, 0.8 + 0.14 * R(), 0.3, t);
        this._modes(b, t, [142, 371, 683, 1102, 1670, 2390], 60, 0.5 + 0.5 * kc, 6 * kk, 0.35);
        break;
      case 'pole':   // a steel bollard / post: a short bright clang, all the force on one point
        this._one('metal', b, 0.38 * kk, 1.25 + 0.2 * R(), 0.25, t, 7000);
        this._modes(b, t, [480, 1290, 2380, 3720], 80, 0.45 + 0.4 * kc, 5 * kk, 0.25);
        break;
      case 'dead': {   // concrete: nothing rings; a dead slap, chips and dust
        this._noise(b, t, 'bandpass', 950, 500, 1.1, 0.001, 0.06, 0.8 * kk, 0.2);
        this._noise(b, t, 'bandpass', 1300, 500, 0.6, 0.002, 0.2 + 0.2 * kc, 0.9 * kk, 0.2, this.grainBuf);
        const bits = 2 + (k * 6 | 0);
        for (let i = 0; i < bits; i++) { const dt = 0.06 + 0.5 * R() * R() + 0.03 * i, f = 1500 + 2500 * R(); this._noise(b, t + dt, 'bandpass', f, f * 0.7, 2.5, 0.001, 0.02 + 0.03 * R(), 0.4 * kk * Math.max(0.06, 1 - dt), 0.15, this.grainBuf); }
        break; }
      case 'stone': {   // rock: a hard clack (stone is stiffer than concrete: higher, shorter), grit, then loose stones falling
        const n = 2 + (kc * 3 | 0);
        for (let i = 0; i < n; i++) { const f = 1600 + 2200 * R(); this._noise(b, t + 0.004 * i + 0.01 * R() * i, 'bandpass', f, f * 0.9, 9, 0.0005, 0.014 + 0.012 * R(), 3.2 * kk / (1 + 0.5 * i), 0.15); }
        this._noise(b, t, 'bandpass', 900, 500, 0.7, 0.002, 0.18 + 0.2 * kc, 1.0 * kk, 0.2, this.grainBuf);
        if (k > 0.35) this._noise(b, t + 0.05 + 0.05 * R(), 'highpass', 1400, 1100, 0.6, 0.02, 0.35 + 0.45 * kc, 0.7 * kk, 0.25, this.pingBuf);
        break; }
      case 'plastic':   // a water-filled barrier / plastic bollard: a hollow bonk, the wall flexing, the water sloshing
        this._tone(b, t, 205 + 40 * R(), 160, 'triangle', 0.002, 0.11 + 0.05 * kc, 0.45 * kk, 0.1);
        this._noise(b, t, 'bandpass', 430 + 60 * R(), 330, 3, 0.001, 0.08, 1.6 * kk, 0.1);
        this._noise(b, t, 'highpass', 2600, 2000, 0.6, 0.0008, 0.02, 0.25 * kk, 0);   // the skin's slap
        if (k > 0.3) this._noise(b, t + 0.03, 'lowpass', 750, 260, 0.9, 0.04, 0.45 + 0.3 * kc, 0.5 * kk, 0.15);
        break;
      case 'wood': {   // a timber post / tree / boardwalk: a short knock and, on a hard one, the splinter
        this._modes(b, t, [170, 390, 720, 1150], 14, 0.14 + 0.1 * kc, 4 * kk, 0.15);
        this._one('clunk', b, 0.5 * kk, 0.72 + 0.1 * R(), 0.1, t + 0.004);
        if (k > 0.45) { this._noise(b, t + 0.004, 'highpass', 2400, 1800, 0.7, 0.0006, 0.04, 0.5 * kk, 0.1); this._noise(b, t + 0.02, 'bandpass', 2600, 1800, 0.8, 0.01, 0.25 + 0.2 * kc, 1.2 * kk, 0.15, this.crackleBuf); }
        break; }
      default: this._one('metal', b, 0.25 * kk, 0.9 + 0.2 * R(), 0.2, t);   // another car: body on body
    }
    if (k > 0.85 && M.glass) this._one('glass', b, 0.28 * kk, 0.95 + 0.1 * R(), 0.2, t + 0.03);
  }
  // [hit] one crash event's bus: dry and reverb send both pass a fader, so the whole hit (recorded takes, synth
  // voices, their reverb sends) can be faded out together the moment the crash is over (see _impacts)
  _impact(pan, k) {
    const b = this._group(this.worldSfx, 1, pan), t = this.ctx.currentTime;
    b._rv = this._gain(1, this.reverb); b._srcs = [];
    (this._imp || (this._imp = [])).push({ b, t0: t, hold: 0.14 + 0.4 * clamp(k, 0, 1) });
    if (this._imp.length > 8) this._cutImpact(this._imp.shift(), t);
    return b;
  }
  _cutImpact(I, t) {
    const end = t + 0.12;
    for (const p of [I.b.gain, I.b._rv.gain]) { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0, end); }
    for (const src of I.b._srcs) try { src.stop(end + 0.02); } catch (e) { /* */ }
  }
  // [hit] crash sounds last only while the crash does: a hit rings for its hold (longer the harder it was) and on while
  // the car keeps sliding along the wall; once the contact reports stop or the car is at rest, a 120 ms fade ends it
  _impacts() {
    const A = this._imp; if (!A || !A.length) return;
    const t = this._t, C = this._hit, sp = this._spd || 0, touching = C && t - C.last < 0.1 && sp >= 1.5;
    for (let i = A.length - 1; i >= 0; i--) {
      const I = A[i], age = t - I.t0;
      if (age > 6 || (sp < 0.8 && age > Math.min(I.hold, 0.2)) || (age > I.hold && !touching)) { this._cutImpact(I, t); A.splice(i, 1); }
    }
  }
  _loadCar() {
    const sd = this.samples && smpDef(this.car); this._killSmpEngine();
    if (!sd || !this.ready) return;
    const files = bandFiles(sd);
    this._load(files).then(() => { if (this.ready && smpDef(this.car) === sd && files.every((n) => this.buf[n])) this._buildSmpEngine(sd); });
  }
  _killSmpEngine() {
    const S = this.eng && this.eng.smp; if (!S) return;
    for (const b of S.bands) for (const src of [b.src, b.srcOff]) if (src) { try { src.stop(); } catch (e) { /* */ } src.disconnect(); }
    this.eng.chopDepth.disconnect(S.cut.gain); S.cut.disconnect(); this.eng.smp = null; this._pv.fill(UNSET);
  }
  // rpm-band loops, crossfaded and re-pitched to the live revs → per-car EQ → load low-pass → level → limiter/shift cut
  _buildSmpEngine(sd) {
    const E = this.eng, S = { def: sd, bands: [] };
    S.cut = this._gain(1, E.out); E.chopDepth.connect(S.cut.gain);
    S.level = this._gain(0, S.cut);
    S.lp = this._biquad('lowpass', 1500, 0.6, S.level, true);
    // [sfx] an open exhaust (career raw 0..1: cat-back 0.3, titanium 0.6, straight pipe 1): rawer (upper-mid rasp), and a pipe
    // resonance, the boom of an unsilenced tube (~110 Hz, narrow) under it; the louder level itself comes from mod.gain
    const M = this.car.mod || {}, raw = clamp(+M.raw || 0, 0, 1), ring = clamp(+M.ring || 0, 0, 1), deep = clamp(+M.deep || 0, 0, 1);
    const hi = this._biquad('highshelf', 4000, 0.7, S.lp); hi.gain.value = sd.eq[2] + 1.5 * raw;
    // [exhaust] titanium: a thin-wall pipe's metallic ring, two narrow resonances between the mid and the top shelf
    let top = hi; if (ring > 0) for (const [f, q, g] of EXH.ring) { const r = this._biquad('peaking', f, q, top); r.gain.value = g * ring; top = r; }
    const mid = this._biquad('peaking', 1200, 0.9, top); mid.gain.value = sd.eq[1] + 2.5 * raw;
    const lo = this._biquad('lowshelf', 150, 0.7, mid); lo.gain.value = sd.eq[0] + EXH.deep * deep;   // [exhaust] cat-back: fuller low end
    if (raw > 0) { const res = this._biquad('peaking', 110, 4, mid); res.gain.value = 5 * raw; lo.disconnect(); lo.connect(res); }
    // [exhaust] the rasp layer: the equalized engine driven into a soft clipper, high-passed (only the grit), mixed back in
    if (raw >= 0.5) {
      S.raspIn = this._gain(EXH.drive, null); S.lp.connect(S.raspIn);
      const sh = this.ctx.createWaveShaper(), n = 1025, c = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(3 * x) / Math.tanh(3); }
      sh.curve = c; sh.oversample = '2x'; S.raspIn.connect(sh);
      const hp = this._biquad('highpass', EXH.hp, 0.7, null); sh.connect(hp);
      const hp2 = this._biquad('highpass', EXH.hp, 0.7, null); hp.connect(hp2);
      S.raspG = this._gain(0, S.level); hp2.connect(S.raspG);
    }
    const P = pulses(this.car);
    // [loud] level each band to the mean loudness of this car's loops
    const lu = (n) => LOOP_LUFS[n] ?? -20, onF = sd.bands.map((b) => (Array.isArray(b) ? b[0] : b.on)), mean = onF.reduce((a, n) => a + lu(n), 0) / onF.length;
    // each band: the on-throttle loop and, where the car has one, the overrun loop cut at the same revs (crossfaded by load)
    for (const bd of sd.bands) {
      const B = Array.isArray(bd) ? { on: bd[0], lvl: bd[1], hz: LOOP_HZ[bd[0]] } : bd;
      const g = this._gain(0, lo), b = this.buf[B.on], X = { g, rpm: B.hz * 60 / P, lvl: (B.lvl || 1) * 10 ** (clamp(mean - lu(B.on), -6, 6) / 20), src: this._loop(b, 1, g, this._rand() * b.duration * 0.8), gOff: null, srcOff: null };
      if (B.off && this.buf[B.off]) { const bo = this.buf[B.off]; X.gOff = this._gain(0, lo); X.srcOff = this._loop(bo, 1, X.gOff, this._rand() * bo.duration * 0.8); }
      S.bands.push(X);
    }
    S.bands.sort((x, y) => x.rpm - y.rpm);
    S.pv = new Float64Array(S.bands.length * 3).fill(UNSET); S.hasOff = S.bands.some((b) => b.srcOff); S.top = S.bands[S.bands.length - 1].rpm;
    E.smp = S; this._pv.fill(UNSET);
  }
  // recorded tire loops replace the synthetic squeal; the gravel recording replaces the synthetic grains
  _attachTires() {
    const T = this.tire;
    T.ax.forEach((X, a) => {
      X.sqAm.disconnect(); X.rec = [];
      (a ? ['squeal_asphalt_03', 'squeal_asphalt_02', 'skid_concrete_02'] : ['squeal_asphalt_01', 'squeal_asphalt_02', 'skid_concrete_01']).forEach((n, i) => {
        const g = this._gain(i ? 0 : 1, X.sqG), b = this.buf[n]; X.rec.push({ g, src: this._loop(b, 1, g, this._rand() * b.duration * 0.8) });
      });
    });
    try { T.grain.stop(); } catch (e) { /* */ } T.grain.disconnect();
    T.grain = this._loop(this.buf.skid_gravel_01, 1, T.offBP, 0); T.recGrain = true;
    const E = this.eng; E.spoolG = this._gain(0, E.auxCut); E.spool = this._loop(this.buf.turbo_spool_01, 0.3, E.spoolG, 0);   // recorded compressor whistle
    this._pv.fill(UNSET);
  }
  // [snd2] the grind of the car sliding along a wall, rail or rock: ONE persistent voice (built the first time, then only
  // re-voiced and re-scaled: nothing is created per frame), its surface from SCRAPE_MAT. Layers: friction noise through the
  // contact's body resonance; grit (a dense impulse buffer played faster the faster the slide: paint, the surface's
  // texture); a sparse crackle (chips, sparks); metal's narrow squeal, its pitch rising with the sliding speed; the body
  // panel's low drumming; on metal the recorded grind loops, re-pitched by the speed. A sawtooth at a rate that follows the
  // speed modulates it all: the stick-slip chatter. Loudness follows the sliding speed and the contact pressure (the game's
  // impact intensity); the contact ending (no report for 0.12 s) or the car stopping fades it out.
  _buildScrape() {
    const ctx = this.ctx, V = this._sv = { on: false, mat: null, k: 0, kT: 0, slide: 0, pan: 0, lvl: 0, rec: null, pv: new Float64Array(20).fill(UNSET) };
    V.out = this._gain(0, null); V.panner = ctx.createStereoPanner(); V.out.connect(V.panner); V.panner.connect(this.worldSfx); this._send(V.out, 0.14);
    V.am = this._gain(0.7, V.out); V.lfo = ctx.createOscillator(); V.lfo.type = 'sawtooth'; V.lfo.frequency.value = 30; V.amD = this._gain(0.3, V.am.gain); V.lfo.connect(V.amD); V.lfo.start();
    V.n = this._loop(this.noiseBuf, 1, null, 0.7);
    V.bp = this._biquad('bandpass', 900, 1, null, true); V.n.connect(V.bp); V.bpG = this._gain(0, V.am); V.bp.connect(V.bpG);
    V.g = this._loop(this.grainBuf, 1, null, 0.3); V.gbp = this._biquad('bandpass', 1800, 0.8, null, true); V.g.connect(V.gbp); V.gG = this._gain(0, V.am); V.gbp.connect(V.gG);
    V.c = this._loop(this.crackleBuf, 1, null, 1.1); V.chp = this._biquad('highpass', 1800, 0.7, null, true); V.c.connect(V.chp); V.cG = this._gain(0, V.out); V.chp.connect(V.cG);
    V.sq = this._biquad('bandpass', 1800, 32, null, true); V.n.connect(V.sq); V.sqG = this._gain(0, V.am); V.sq.connect(V.sqG);
    V.sq2 = this._biquad('bandpass', 2900, 45, null, true); V.n.connect(V.sq2); V.sq2.connect(this._gain(0.7, V.sqG));   // the squeal's second mode (a plate's overtone, not harmonic)
    V.lo = this._biquad('lowpass', 200, 0.8, null, true); V.n.connect(V.lo); V.loG = this._gain(0, V.am); V.lo.connect(V.loG);
  }
  _scrapeRec() {   // the recorded grind loops, once they are decoded
    const V = this._sv; if (V.rec || !this.buf.scrape_metal_01 || !this.buf.scrape_metal_02) return;
    V.rec = ['scrape_metal_01', 'scrape_metal_02'].map((n) => { const g = this._gain(0, V.out); return { n, g, src: this._loop(this.buf[n], 1, g, this._rand() * 1.5) }; });
  }
  _scrape(wall, k, pan, slide) {
    if (!this._sv) this._buildScrape();
    const V = this._sv; if (!V.rec && this.smpCore) this._scrapeRec();
    const M = SCRAPE_MAT[wall] || (wall ? SCRAPE_MAT.guardrail : SCRAPE_MAT.concrete), t = this.ctx.currentTime;   // nothing named: the body on the road
    if (M !== V.mat) {   // re-voice for the surface
      V.mat = M; const tc = V.on ? 0.03 : 0.005;
      V.bp.Q.setTargetAtTime(M.bp[1], t, tc); V.gbp.Q.setTargetAtTime(M.grit[1], t, tc); V.pv.fill(UNSET);
      if (V.rec) for (const r of V.rec) if (r.n !== M.rec) r.g.gain.setTargetAtTime(0, t, 0.05);
    }
    if (!V.on) { V.on = true; V.k = 0; }
    V.kT = clamp(k / 0.8, 0, 1); V.pan = clamp(pan || 0, -1, 1) * 0.8; V.slide = slide >= 0 ? slide : -1; V.last = t;
  }
  // per frame while a grind is on (update)
  _scrapeTick(dt) {
    const V = this._sv, M = V.mat, t = this._t, C = this._hit, sp = this._spd || 0, pv = V.pv;
    const live = V.on && C && t - C.last < 0.12 && sp >= 1.2;
    if (!live) {
      if (V.lvl > 0) { const g = V.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.12); if (V.rec) for (const r of V.rec) r.g.gain.setTargetAtTime(0, t + 0.12, 0.03); }
      V.on = false; V.lvl = 0; pv.fill(UNSET); return;
    }
    V.k += (V.kT - V.k) * Math.min(1, dt * (V.kT > V.k ? 25 : 6));
    const vs = V.slide >= 0 ? Math.min(V.slide, sp) : sp, sk = clamp((vs - 1) / 20, 0, 1), pk = V.k, K = this.tune.impacts;
    V.lvl = K * 0.45 * (0.25 + 0.75 * Math.sqrt(sk)) * (0.3 + 0.7 * pk);
    if (V.lvl > 0 && pv[0] === UNSET) { const g = V.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }   // a new grind: from wherever the fade left it
    this._setp(pv, 0, V.out.gain, V.lvl, pv[0] === UNSET ? 0.015 : 0.05);
    this._setp(pv, 1, V.panner.pan, V.pan, 0.05);
    this._setp(pv, 2, V.bp.frequency, M.bp[0] * (0.8 + 0.45 * sk), 0.05);
    this._setp(pv, 3, V.bpG.gain, M.bp[2] * 2.2, 0.03);
    this._setp(pv, 4, V.g.playbackRate, 0.45 + 1.15 * sk, 0.05);
    this._setp(pv, 5, V.gbp.frequency, M.grit[0] * (0.75 + 0.5 * sk), 0.05);
    this._setp(pv, 6, V.gG.gain, M.grit[2] * 3.2 * (0.6 + 0.4 * pk), 0.03);
    this._setp(pv, 7, V.c.playbackRate, 0.5 + 1.5 * sk, 0.05);
    this._setp(pv, 8, V.cG.gain, M.crk * 1.6 * (0.3 + 0.7 * pk) * (0.4 + 0.6 * sk), 0.03);
    const sf = M.sq[0] * (0.72 + 0.6 * sk);
    this._setp(pv, 9, V.sq.frequency, sf, 0.04); this._setp(pv, 10, V.sq2.frequency, sf * 1.61, 0.04);
    this._setp(pv, 11, V.sqG.gain, M.sq[1] * 11 * sstep(0.08, 0.45, sk) * (0.5 + 0.5 * pk), 0.04);
    this._setp(pv, 12, V.loG.gain, M.lo * 3.5 * (0.4 + 0.6 * pk), 0.04);
    this._setp(pv, 13, V.lfo.frequency, M.chat[0] * (0.45 + 1.1 * sk), 0.05);
    this._setp(pv, 14, V.amD.gain, M.chat[1], 0.05);
    if (V.rec) for (let i = 0; i < 2; i++) { const r = V.rec[i]; if (r.n === M.rec) { this._setp(pv, 15 + 2 * i, r.g.gain, M.recLvl * (0.4 + 0.6 * pk), 0.04); this._setp(pv, 16 + 2 * i, r.src.playbackRate, M.recRate * (0.65 + 0.7 * sk), 0.05); } }
  }
  // recorded version of an event; false = not covered (or not loaded yet), so the caller falls back to synthesis
  _playRec(name, k, wall, o, t) {
    const R = this._rand, K = this.tune, E = this.eng;
    switch (name) {
      case 'pop': { const P = (E.smp && E.smp.def.pop) || POP0; if (R() > 0.25 + P[0]) return true; const kk = k * K.pops * (0.45 + 0.55 * P[0]); k = k * (0.6 + 0.5 * P[3]);
        this._popCluster(t, kk * 0.8, k < 0.6 ? 0 : 0.7, P, this.car.mod ? clamp(+this.car.mod.raw || 0, 0, 1) : 0);   // [snd2] the engine's own cluster
        return true; }
      case 'backfire': { const kk = Math.max(k, 0.8) * K.pops;
        this._popCluster(t, kk * 0.9, 1, (E.smp && E.smp.def.pop) || POP0, this.car.mod ? clamp(+this.car.mod.raw || 0, 0, 1) : 0);
        return true; }
      case 'crash': this._crashRec(k, wall, o, t); return true;   // [snd2]
      case 'cone': this._one('body', this._group(this.worldSfx, 1, o && o.pan), 0.7 * k * K.impacts, 1.5 + 0.3 * R(), 0.1, t); return true;
      case 'wood': { const b = this._group(this.worldSfx, 1, o && o.pan); this._one('body', b, 0.6 * k * K.impacts, 0.5 + 0.08 * R(), 0.1, t, 900); this._one('clunk', b, 0.35 * k, 0.55 + 0.1 * R(), 0, t + 0.012); return true; }   // [isl4] a hardwood wheel guard / boardwalk: the body thud pitched down and dulled, a knock under it (no wood sample in the library)
      case 'clutch': this._one('clunk', E.out, 0.35 * k, 1.15 + 0.2 * R(), 0, t); return true;
      case 'handbrake': this._one('shift', this.worldSfx, 0.45, 0.78 + 0.08 * R(), 0, t); return true;
      case 'handbrakeOff': this._one('shift', this.worldSfx, 0.28, 1.1 + 0.1 * R(), 0, t); return true;
      default: return false;
    }
  }

  static get ENGINES() { return Object.keys(ENGINES); }
  static get VOICES() { return Object.keys(VOICES); }
  static get MAPS() { return Object.keys(ENVS).filter((k) => k !== 'none' && k !== 'open'); }

  /** Combustion events per second at `rpm` for the current car (piston: rpm/60 × cylinders/2; rotary: rpm/60 × rotors). */
  firingHz(rpm) { return rpm / 60 / this.def.revs * this.def.fire.length; }

  /**
   * [init] Create the AudioContext and build the graph ahead of time, during loading (no user gesture needed: before
   * one the context is simply suspended). Creating a context costs ~0.5-0.9 s of main thread in some browsers, so it
   * must not happen inside the first key press. The graph is built over several frames. Returns a promise.
   */
  prepare() {
    if (this.ready) return Promise.resolve(this);
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return Promise.resolve(this);
      try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return Promise.resolve(this); }
    }
    return this._building || (this._building = this._build(true));
  }
  /**
   * After a user gesture: unlock audio. Cheap when prepare() ran during loading (just resume()); otherwise it creates
   * the context now and builds the graph over the next frames. An OfflineAudioContext (tests) is built at once.
   */
  init() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return this;
      this.ctx = new AC({ latencyHint: 'interactive' });
    }
    const off = typeof OfflineAudioContext !== 'undefined' && this.ctx instanceof OfflineAudioContext;
    if (!off && this.ctx.state === 'suspended') { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); }   // inside the gesture: this is the unlock
    if (this.ready) { this._wake(); return this; }
    if (off) { this._build(false); return this; }
    if (!this._building) this._building = this._build(true);
    return this;
  }
  /** Promise that resolves once the graph exists (after prepare() or init()). */
  whenReady() { return this.ready ? Promise.resolve(this) : this._building || Promise.resolve(this); }
  // build the graph; async = one stage per frame so no single task blocks the page for long
  _build(async) {
    const ctx = this.ctx, step = async ? () => new Promise((r) => setTimeout(r, 0)) : null;
    this.offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    const stages = [() => this._buildBuffers(), () => this._buildMaster(), () => { this._buildEngine(); this._buildTires(); }, () => {
      this.ready = true;
      this._applyVolumes(0);
      this._applyCar(true);
    }, () => {
      this._applyEnv();
      if (this.samples && typeof fetch === 'function') {
        this._load(SMP_CORE).then(() => { if (this.ready && SMP_CORE.every((n) => this.buf[n])) { this.smpCore = true; this._attachTires(); } });
        this._loadCar(); this._loadBeds();
      }
      if (!this.offline) this._wdT = setInterval(() => this._watch(), 250);
      if (this.muted) this.mute.gain.value = 0;
      this._wake();
    }];
    if (!async) { for (const f of stages) f(); return Promise.resolve(this); }
    return (async () => { for (const f of stages) { await step(); if (!this.ctx) return this; f(); } return this; })();
  }

  // ---------------------------------------------------------------- public controls
  /** [level] the shop sound sample's loudness trim in dB (each car's sample is leveled to the same loudness: revdemo_gain.json); 0 = off */
  setPreviewGain(db) { if (this.previewG) { const g = this.previewG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(Math.pow(10, (+db || 0) / 20), t, 0.03); } }
  setVolumes(v) {
    const m0 = this.vol.music > 0;
    if (v) for (const k of ['master', 'engine', 'tires', 'sfx', 'ambience', 'music']) if (typeof v[k] === 'number' && isFinite(v[k])) this.vol[k] = clamp(v[k], 0, 1.5);
    if (this.vol.music < 0.02) this.vol.music = 0;   // [music2] the slider at its bottom is off, never a whisper
    if (this.ready) { this._applyVolumes(0.04); if (m0 !== this.vol.music > 0) this._musicSync(0.8); }
  }

  // [music] Three slots: 'menu' (title, map select), 'garage' (car select), 'drive' (from the start of a run through the
  // finish and the results, until you leave to the menu). Entering a slot picks the next song of its playlist
  // (MUSIC_LISTS: the map's own list for 'drive'), rotating so a song never repeats back to back; a retry stays in the
  // drive slot, so the song keeps playing. Slot changes crossfade (out linear, in quarter-sine). The menu or garage song
  // left for less than 30 s comes back where it was. Music volume 0 (Settings → Music: OFF) means nothing is fetched or
  // played; ?mute silences it with the rest. The map's ambience bed is off in the menu and garage.
  // setGarage(on) is the old one-slot call, kept working.
  setGarage(on) { this.setMusic(on ? 'garage' : null); }
  /** @param {'menu'|'garage'|'drive'|null} slot  'drive' plays the playlist of the map last given to setMap() */
  setMusic(slot) {
    if (slot === 'garage') slot = 'menu';   // [music] the garage keeps the menu song playing: one continuous song outside a run
    slot = slot && MUSIC_LEVEL[slot] ? slot : null;
    if (slot === this._mSlot && this._mReady === !!this.ready) return;
    const prev = this._mSlot;
    this._mSlot = slot; this._mReady = !!this.ready; this._mEnter = true;
    this._garage = slot === 'menu' || slot === 'garage';   // map ambience bed off outside a run
    if (!this.ready) return;
    const bed = this.bedLive && this.bedLive.gain; if (bed) { const t = this.ctx.currentTime; bed.cancelScheduledValues(t); bed.setTargetAtTime(this._garage ? 0 : this.tune.ambience, t, 0.3); }
    this._musicSync(prev === 'drive' && slot === 'menu' ? 2.6 : prev === 'drive' && !slot ? 3 : 1.6);   // [music] a run's end: a 3 s fade over the results
  }
  _musicOn() { return !!(this._mSlot && this.vol.music > 0 && !this.muted); }
  _musicList(slot) { const k = slot === 'drive' ? this.map : slot; return [k, MUSIC_LISTS[k] || []]; }
  // next song of a playlist: a random start, then round the list (never the same song twice running)
  _nextSong(slot) {
    const [k, list] = this._musicList(slot), rot = this._mRot || (this._mRot = {});
    if (!list.length) return null;
    rot[k] = rot[k] === undefined ? (this._rand() * list.length) | 0 : (rot[k] + 1) % list.length;
    return list[rot[k]];
  }
  // bring the voices in line with the slot / music volume / mute; xf = crossfade seconds
  _musicSync(xf = 1.6) {
    if (!this.ready) return;
    const ctx = this.ctx, mv = this._mv || (this._mv = []), want = this._musicOn() ? this._mSlot : null;
    if (!this.musicBus) {
      this.musicBus = this._gain(this.vol.music, this.master);
      this.musicDuck = this._gain(1, this.musicBus);     // brief dip under a hard crash
      this.musicDrive = this._gain(1, this.musicDuck);   // a dB or two under the engine on throttle (drive slot)
    }
    let cur = this._mCur && !this._mCur.dead ? this._mCur : null;
    if (want && (this._mEnter || !cur || cur.slot !== want)) {
      this._mEnter = false;
      const back = want !== 'drive' && mv.find((v) => v.slot === want && v.src && !v.dead);   // menu/garage resume
      const sg = back ? null : this._nextSong(want);
      cur = back || (sg ? { slot: want, song: sg, g: this._gain(0, this.musicDrive), src: null, buf: null, stopT: 0, dead: false, t0: 0 } : null);   // no song: silence
      if (cur && !back) mv.push(cur);
    } else if (!want) cur = null;
    this._mCur = cur;
    const kill = (v) => { v.dead = true; if (v.src) { try { v.src.stop(); } catch (e) { /* stopped */ } v.src.disconnect(); v.src = null; } v.g.disconnect(); const i = mv.indexOf(v); if (i >= 0) mv.splice(i, 1); };
    for (const v of mv.slice()) {
      if (v === cur) continue;
      const g = v.g.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + xf * 0.85);
      clearTimeout(v.stopT);
      // a menu/garage song waits 30 s in case you come back; a finished run's song, or music switched off, just ends
      v.stopT = setTimeout(() => { if (this._mCur !== v) kill(v); }, v.slot !== 'drive' && want ? 30000 : xf * 1000 + 250);
    }
    if (!cur) return;
    clearTimeout(cur.stopT);
    if (!this.offline && ctx.state === 'suspended') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }   // a sleeping context (paused menus) wakes for its music
    const fadeIn = (dur = xf, at = ctx.currentTime) => {
      const t = ctx.currentTime, g = cur.g.gain, n = 32, from = g.value, to = MUSIC_LEVEL[cur.slot] * (cur.song.gain ?? 1), curve = new Float32Array(n);
      for (let i = 0; i < n; i++) curve[i] = from + (to - from) * Math.sin(i / (n - 1) * Math.PI / 2);
      g.cancelScheduledValues(t); try { g.setValueCurveAtTime(curve, Math.max(t, at), dur); } catch (e) { g.setTargetAtTime(to, t, dur / 3); }
    };
    if (cur.paused != null) return;   // [pause] held at its spot until pauseMusic(false)
    if (cur.src) { fadeIn(); return; }
    this._musicBuf(cur.song).then((r) => {
      if (!r || cur.dead || this._mCur !== cur || cur.src) { if (this._mHit && this._mCur === cur && !cur.src) this._hitDone(null); return; }
      const src = ctx.createBufferSource(); src.buffer = r.buf; src.loop = true; src.loopStart = r.song.loopStart || 0; src.loopEnd = r.song.loopEnd || 0;
      src.connect(cur.g); cur.g.gain.setValueAtTime(0, ctx.currentTime);
      // the title intro: the song starts right on its first downbeat, `lead` s from now (the quiet pickup is skipped, the
      // intro whoosh fills the gap), or, after a first click, right on it
      const hit = cur.slot === 'menu' ? cur.song.hitOffset : undefined; let when = ctx.currentTime, off = 0, fast = false;
      if (hit != null && this._mHit) { when += this._mHit.lead; off = hit; fast = true; }
      else if (hit != null && (this._mFromHit || (!this.offline && ctx.state !== 'running'))) { off = hit; fast = true; }   // not unlocked yet: it will start on the click, right on the downbeat
      if (cur.slot === 'menu') this._mFromHit = false;
      if (!this._musicOn() || cur.dead) { src.disconnect(); return; }   // [music2] switched off while the song loaded: it never starts
      src.start(when, off); cur.src = src; cur.buf = r.buf; cur.t0 = when - off;
      fadeIn(fast ? 0.03 : xf, when);
      if (this._mHit) this._hitDone(cur);
    });
  }
  _musicBuf(song) { return this._load([song.file]).then(([b]) => (b ? { buf: b, song } : null)); }

  /**
   * [music] Title intro sync. Starts (or joins) the menu song so its first strong downbeat (song.hitOffset) plays `lead`
   * seconds from now, scheduled on the AudioContext clock.
   * Resolves { synced: true, hitAt (AudioContext time of the hit), hitPerf (performance.now() ms when it is heard,
   * output latency included), bar (seconds per bar) } and calls onHit(hitAt) at that moment. If the menu song is already
   * playing, the hit is its next downbeat at least `lead` away.
   * Not possible yet (no user gesture so far, music OFF, ?mute, or the file failed): resolves { synced: false } at once.
   * Run the intro unsynced then; the menu song starts on the first click right on its downbeat (unless music is off).
   */
  // [intro] sting: true also plays the intro whoosh (loudest right on the hit) and a low boom on it, on the audio clock.
  // Called inside the unlocking gesture the context is still resuming (or the graph still building): wait for that, up
  // to 0.7 s, rather than giving up.
  startMenuMusic({ onHit = null, lead = 0.35, sting = false } = {}) {
    return new Promise((resolve) => {
      const H = { onHit, lead: Math.max(0.05, +lead || 0.35), resolve, sting };
      if (this._mHit) this._mHit.resolve({ synced: false, hitAt: null });
      this._mHit = null; this._mHitAt = null; this._mWait = H;
      const no = () => { if (this._mWait === H) this._mWait = null; this._mFromHit = true; resolve({ synced: false, hitAt: null }); };
      if (this.muted || !(this.vol.music > 0) || !this.ctx) { no(); return; }
      if (sting) this._load(INTRO_STING);
      const ok = () => this.ready && (this.offline || this.ctx.state === 'running');
      const go = () => {
        if (this._mWait !== H) { resolve({ synced: false, hitAt: null }); return; }   // a newer call took over
        if (!ok()) { no(); return; }
        this._mWait = null; this._mHit = H;
        const v = this._mCur;
        if (v && v.slot === 'menu' && v.src && !v.dead) { this._hitDone(v); return; }
        if (this._mSlot === 'menu') { this._mEnter = true; this._musicSync(0.3); } else this.setMusic('menu');
        setTimeout(() => { if (this._mHit === H) this._hitDone(null); }, 8000);   // never left hanging (file failed to load)
      };
      if (ok()) go();
      else Promise.race([this.whenReady().then(() => (ok() ? 0 : this.ctx.resume())), new Promise((r) => setTimeout(r, 700))]).then(go, go);
    });
  }
  // [intro] the whoosh peaks on `at` (AudioContext time), the boom lands on it; both on the interface bus (SFX volume)
  _sting(at) {
    const ctx = this.ctx, now = ctx.currentTime, out = this._gain(1, this.uiBus || this.master);
    const play = (buf, t, g) => {
      if (!buf) return; const off = Math.max(0, now - t); if (off >= buf.duration) return;
      const s = ctx.createBufferSource(), gg = this._gain(g, out); s.buffer = buf; s.connect(gg); s.start(Math.max(now, t), off);
      s.onended = () => { s.disconnect(); gg.disconnect(); };
    };
    play(this.buf.intro_whoosh, at - INTRO_PEAK, 0.75); play(this.buf.intro_boom, at - 0.01, 0.45);
    setTimeout(() => out.disconnect(), (at - now + 4) * 1000);
  }
  /**
   * [pause] The run's song pauses with the pause menu: a 0.25 s fade, then it stops and remembers its exact spot;
   * pauseMusic(false) starts it again from there with a 0.4 s fade-in. Only the drive slot (menus keep their music).
   * Leaving the run while paused just lets the held song go with the slot change.
   */
  pauseMusic(on) {
    on = !!on; this._mPaused = on;
    if (!this.ready || this.offline) return;
    const ctx = this.ctx;
    if (on) {
      if (this._mPv) return;   // already held
      const v = this._mCur;
      if (!v || v.dead || !v.src || v.slot !== 'drive') return;
      const t = ctx.currentTime, F = 0.25, g = v.g.gain, src = v.src;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + F);
      try { src.stop(t + F + 0.02); } catch (e) { /* stopped */ }
      src.onended = () => src.disconnect();
      v.src = null; v.paused = this._songPos(v, t + F + 0.02); this._mPv = v;
      return;
    }
    const v = this._mPv; this._mPv = null; if (!v) return;
    // a beat later, so quitting to the menu from the pause screen (resume, then the slot change) does not restart it
    setTimeout(() => {
      if (v.dead || this._mCur !== v || v.src || this._mPaused || v.paused == null) { v.paused = null; return; }
      if (!this._musicOn()) { v.paused = null; return; }   // [music2]
      const src = ctx.createBufferSource(), s = v.song, t = ctx.currentTime + 0.02, pos = v.paused;
      src.buffer = v.buf; src.loop = true; src.loopStart = s.loopStart || 0; src.loopEnd = s.loopEnd || 0; src.connect(v.g);
      src.start(t, pos); v.src = src; v.t0 = t - pos; v.paused = null;
      const g = v.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.linearRampToValueAtTime(MUSIC_LEVEL[v.slot] * (s.gain ?? 1), t + 0.4);
    }, 80);
  }
  // play position (s into the file) of a music voice at AudioContext time `at`, loop-aware
  _songPos(v, at) {
    let pos = Math.max(0, at - v.t0); const s = v.song, ls = s.loopStart || 0, le = s.loopEnd || (v.buf ? v.buf.duration : 0);
    if (le > ls && pos >= le) pos = ls + ((pos - ls) % (le - ls));
    return pos;
  }
  /** AudioContext time of the last synced menu hit (startMenuMusic), or null. */
  musicHitAt() { return this._mHitAt ?? null; }
  /** Fetch the menu song early (during loading) so startMenuMusic() can start at once. Does nothing with music off / muted. */
  preloadMenuMusic() { const s = (MUSIC_LISTS.menu || [])[0]; if (s && this.ready && !this.muted && this.vol.music > 0) { this._musicBuf(s); this._load(INTRO_STING); } }
  _hitDone(v) {
    const H = this._mHit; this._mHit = null; if (!H) return;
    const s = v && v.song;
    if (!v || !v.src || !s || s.hitOffset == null) { H.resolve({ synced: false, hitAt: null }); return; }
    const ctx = this.ctx, now = ctx.currentTime, bar = s.bpm ? 240 / s.bpm : 0;
    let pos = now - v.t0; const ls = s.loopStart || 0, le = s.loopEnd || v.buf.duration;
    if (pos >= le) pos = ls + ((pos - ls) % (le - ls));
    // first downbeat (hitOffset + n bars) at least `lead` ahead of the play position
    const n = bar ? Math.max(0, Math.ceil((pos + H.lead - s.hitOffset - 1e-4) / bar)) : 0;
    const hitAt = now + (s.hitOffset + n * bar - pos), lat = ctx.outputLatency || ctx.baseLatency || 0, ms = (hitAt - now + lat) * 1000;
    this._mHitAt = hitAt;
    if (H.sting) this._sting(hitAt);
    if (H.onHit) setTimeout(() => { try { H.onHit(hitAt); } catch (e) { console.warn('[audio] onHit', e); } }, Math.max(0, ms));
    H.resolve({ synced: true, hitAt, hitPerf: (typeof performance !== 'undefined' ? performance.now() : 0) + ms, bar });
  }
  // a hard hit pushes the music down a little for a moment (only in the drive slot, never more than ~3 dB)
  _musicHit(k) {
    if (!this.musicDuck || this._mSlot !== 'drive' || !(k > 0.45)) return;
    const g = this.musicDuck.gain, t = this.ctx.currentTime, to = Math.pow(10, -3.2 * Math.min(1, k) / 20);
    g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + 0.35, 0.5);
  }

  setMuted(b) {
    this.muted = !!b;
    if (this.ready) { this.mute.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02); this._musicSync(0.6); }
  }

  /**
   * [horn] Call every frame while driving: on = H held. o: { id (car id), pos (world), inside (hood view), dist (camera to car, m) }.
   * Plays on the world sfx bus (Sound effects volume, mute, pause). Returns false the frame H is pressed on a car with no horn.
   */
  horn(on, o) {
    if (!this.ready || !this.ctx) return true;
    if (this._paused) on = false;
    const H = this._horn || (this._horn = new Horn(this));
    return H.update(!!on, o);
  }

  /**
   * Pause/resume the game world. suspend(true) fades engine, tyres and world effects out but keeps the context
   * alive so pause-menu UI sounds still play; the context itself is put to sleep after 15 s of silence, or at once
   * with suspend(true, true) (tab hidden). suspend(false) brings everything back.
   */
  suspend(on, hard = false) {
    const was = this._paused;
    this._paused = !!on;
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime, g = this.worldGate.gain;
    if (was !== this._paused) {
      // linear ramps reach exactly 0 / 1: a paused world is digital silence, and coming back is click-free
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(on ? 0 : 1, t + (on ? 0.07 : 0.12));
      // drop every car and map voice behind the closed gate, so nothing stale is there when it opens again:
      // the engine only comes back from the first update() after the resume, fading in at its true revs
      this._silenceWorld();
    }
    if (this.offline) return;
    clearTimeout(this._sleepT);
    if (!on) { this._wake(); return; }
    if (hard) { ctx.suspend(); return; }
    this._sleepT = setTimeout(() => { if (this._paused && ctx.state === 'running' && !this._musicOn()) ctx.suspend(); }, 15000);   // [music] menus keep their music
  }

  // Fade all continuous car/map voices to nothing (the graph keeps running). update() brings them back.
  _silenceWorld() {
    if (!this.ready) return;
    const t = this.ctx.currentTime, E = this.eng, T = this.tire;
    const z = (p) => { p.cancelScheduledValues(t); p.setTargetAtTime(0, t, 0.02); };
    z(E.level.gain); if (E.scG) z(E.scG.gain); z(E.intG.gain); z(E.hissG.gain); z(E.tickG.gain); z(E.crkG.gain); z(E.twG.gain); z(E.thG.gain); z(E.wgG.gain); z(E.chopDepth.gain);
    for (const X of T.ax) { z(X.scrG.gain); z(X.sqG.gain); z(X.judG.gain); }
    z(T.roadG.gain); z(T.windG.gain); z(T.offG.gain); z(T.offHG.gain); z(T.pingG.gain); z(T.kerbG.gain); z(T.sprayG.gain);
    z(this.slapSend.gain); z(this.revWorld.gain); z(this.bedLive.gain);
    if (E.smp) z(E.smp.level.gain);
    if (this._sv) { z(this._sv.out.gain); this._sv.on = false; this._sv.lvl = 0; this._sv.pv.fill(UNSET); }   // [snd2]
    if (this._horn) this._horn.cut();   // [horn]
    this._pv.fill(UNSET);
    this._live = false; this._crk = 0; this._lim = 0; this._bovArmed = false; this._boostHold = 0; this._shT = -1; this._hbOn = false; this._clutch = false;
  }
  // Safety net for a live context: if the game stops calling update() without suspending (loading screen, hidden
  // tab, a crash in the frame loop) the car must not drone on.
  _watch() {
    if (this.ready && this._live && !this._paused && (this.offline || this.ctx.state === 'running') && this.ctx.currentTime - this._t > 0.45) this._silenceWorld();
  }

  /**
   * @param {{ id?: string, engine: string, cylinders?: number, idle?: number, redline?: number, turbo?: boolean, voice?: string|object }} car
   *   engine: 'i4'|'flat4'|'i6'|'v6'|'v8'|'v8f' (flat-plane)|'v10'|'v12'|'flat6'|'rotary' — [snd2] also 'i3', 'single' (one-cylinder
   *   four-stroke), 'twostroke' (one-cylinder two-stroke), 'diesel' (heavy turbodiesel six); any other name becomes an even-firing
   *   engine with `cylinders`. id selects a tuned voice when one exists. voice: the name of a voice/engine to use
   *   instead, or an object of recipe overrides ({ like: 'skoll', tilt: 8, lope: 0.1, turbo: { bov: 2 } … }).
   */
  setCar(car) {
    const c = this.car;
    if (car) {
      c.id = car.id ? String(car.id).toLowerCase() : '';
      c.voice = car.voice || null; c.mod = car.mod || null;   // [career]
      c.resembles = car.resembles || ''; c.name = car.name || ''; c.like = typeof car.sound === 'string' ? car.sound : '';   // [eng] see likeId()
      if (car.engine) c.engine = String(car.engine).toLowerCase();
      c.cylinders = car.cylinders > 0 ? car.cylinders | 0 : (DEFAULT_CYL[c.engine] || 4);
      if (car.redline > 0) c.redline = +car.redline;
      c.idle = car.idle > 0 ? +car.idle : Math.max(650, Math.min(1100, c.redline * 0.125));
      if (c.idle > c.redline * 0.5) c.idle = c.redline * 0.5;
      c.engine = sndEngine(c.engine, c.cylinders, c.redline, c.resembles + ' ' + c.name);   // [snd2] single / two-stroke / diesel
      c.turbo = !!car.turbo && !scFit(c.mod);   // [scwhine] a fitted blower takes the turbo voice's place: never both at once
      c.eShift = car.eShift || null;   // [ev] the Ioniq 5 N's N e-shift: physics only; the car sounds electric (motorRpm drives the motor voice)
      if (c.engine === 'electric') c.turbo = false;   // [ev] no combustion voice, turbo, pops or blow-off on an electric car
    }
    this.def = engineDef(c);
    if (!this.ready) return;
    if (this.samples) this._loadCar();
    // swap wavetables under a short fade when the engine is already running
    const live = !this.offline && this.ctx.state === 'running' && this._hadCar;
    if (live) {
      const g = this.eng.out.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.006); g.setTargetAtTime(1, t + 0.06, 0.05);
      setTimeout(() => this._applyCar(false), 35);
    } else this._applyCar(true);
  }

  /**
   * Choose the map's acoustics and ambience bed.
   * @param {string} id  'lot' | 'valley' | 'heights' | 'redrock' | 'ring'; any other id gets a generic open-air preset
   * @param {object} [o]  `like`: borrow a known map's preset for a new map (e.g. setMap('circuit', { like: 'valley' }));
   *   map-wide defaults `wet`, `rain`, `water`, `enclosure`, `wallDist`; or any preset key (slap, rev, shelf, lp, beds …)
   */
  setMap(id, o) {
    const base = ENVS[id] || (o && ENVS[o.like]) || (id ? ENVS.open : ENVS.none);
    const was = this.map; this.map = id || 'none';
    // [music] a new map while its slot is still up (next level straight from a run): the old map's song goes, the new one's starts
    if (was !== this.map && this._mSlot === 'drive') { this._mEnter = true; this._mPv = null; this._mPaused = false; if (this.ready) this._musicSync(1.2); }
    if (o) {
      const env = { ...base, ...o };
      if (o.enclosure != null) env.enc = o.enclosure;
      if (o.wallDist != null) env.wall = o.wallDist;
      if (!Array.isArray(env.beds)) env.beds = base.beds;
      this.env = env;
    } else this.env = base;
    if (this.ready) { this._applyEnv(); this._loadBeds(); }
  }
  _loadBeds() {
    if (!this.samples) return; const env = this.env, files = env.beds.filter((n) => BED_REC[n]).map((n) => BED_REC[n][0]);
    if (files.length) this._load(files).then(() => { if (this.ready && this.env === env) { this._buildBeds(); this._pv.fill(UNSET); } });
  }

  // ---------------------------------------------------------------- graph
  _gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  _biquad(type, f, q, to, krate) {
    const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
    if (krate) { try { b.frequency.automationRate = 'k-rate'; b.Q.automationRate = 'k-rate'; b.detune.automationRate = 'k-rate'; b.gain.automationRate = 'k-rate'; } catch (e) { /* older engines */ } }
    if (to) b.connect(to);
    return b;
  }
  _loop(buffer, rate, to, offset) {
    const s = this.ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate;
    if (to) s.connect(to);
    s.start(0, offset || 0);
    return s;
  }
  _const(v) { const c = this.ctx.createConstantSource(); c.offset.value = v; c.start(); return c; }

  _buildBuffers() {
    const ctx = this.ctx, sr = ctx.sampleRate, R = mulberry(this._seed);
    // white noise
    let b = this.noiseBuf = ctx.createBuffer(1, Math.floor(sr * 3), sr), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    // slow random "wobble" (≈30 Hz band-limited, seamless loop) for jitter, idle lope and squeal waver
    const wsr = 8000;
    b = this.wobbleBuf = ctx.createBuffer(1, wsr * 8, wsr); d = b.getChannelData(0);
    { const a = 1 - Math.exp(-2 * Math.PI * 30 / wsr); let y1 = 0, y2 = 0, sum = 0;
      const src = new Float32Array(d.length); for (let i = 0; i < src.length; i++) src[i] = R() * 2 - 1;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < d.length; i++) { y1 += a * (src[i] - y1); y2 += a * (y1 - y2); d[i] = y2; }
      for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
      const k = 0.4 / Math.sqrt(sum / d.length); for (let i = 0; i < d.length; i++) d[i] = clamp(d[i] * k, -1, 1); }
    // overrun crackle: sparse, clustered afterfire ticks (some with a little body under them)
    b = this.crackleBuf = ctx.createBuffer(1, Math.floor(sr * 6), sr); d = b.getChannelData(0);
    { let t = 0.05;
      while (t < 5.9) {
        const n = 1 + Math.floor(R() * R() * 5);                       // cluster of 1–5 ticks
        for (let j = 0; j < n && t < 5.9; j++) {
          const amp = 0.25 + 0.75 * R() * R(), len = Math.floor(sr * (0.004 + 0.016 * R())), i0 = Math.floor(t * sr);
          const tau = len / 5, bodyF = 90 + 80 * R(), body = R() < 0.4 ? 0.6 : 0;
          for (let i = 0; i < len * 3 && i0 + i < d.length; i++) {
            const e = Math.exp(-i / tau);
            d[i0 + i] += amp * ((R() * 2 - 1) * e + body * Math.sin(2 * Math.PI * bodyF * i / sr) * Math.exp(-i / (tau * 2.5)));
          }
          t += 0.018 + 0.07 * R();
        }
        t += 0.05 + 0.32 * R() * R();
      }
      for (let i = 0; i < d.length; i++) d[i] = clamp(d[i], -1, 1); }
    // loose-surface grains: dense, heavy-tailed impulses (stones/roots/sand hitting tread and floor)
    b = this.grainBuf = ctx.createBuffer(1, Math.floor(sr * 4), sr); d = b.getChannelData(0);
    { const count = 4 * 650;
      for (let k = 0; k < count; k++) {
        const i0 = Math.floor(R() * (d.length - 400)), amp = Math.pow(R(), 3) * (R() < 0.5 ? 1 : -1), tau = sr * (0.0002 + 0.0016 * R());
        const len = Math.floor(tau * 5);
        for (let i = 0; i < len; i++) d[i0 + i] += amp * (R() * 2 - 1) * Math.exp(-i / tau);
      }
      for (let i = 0; i < d.length; i++) d[i] = clamp(d[i] * 1.6 + (R() * 2 - 1) * 0.03, -1, 1); }
    // stone pings: sparse, bright, ringing ticks (gravel thrown at the floor pan and arches)
    b = this.pingBuf = ctx.createBuffer(1, Math.floor(sr * 5), sr); d = b.getChannelData(0);
    { let t = 0.03;
      while (t < 4.9) {
        const f = 1800 + 4200 * R() * R(), amp = 0.25 + 0.75 * R() * R(), tau = sr * (0.004 + 0.012 * R()), i0 = Math.floor(t * sr), len = Math.floor(tau * 6);
        for (let i = 0; i < len && i0 + i < d.length; i++) d[i0 + i] += amp * Math.exp(-i / tau) * (Math.sin(2 * Math.PI * f * i / sr) + 0.5 * Math.sin(2 * Math.PI * f * 1.61 * i / sr) + (i < 40 ? (R() * 2 - 1) : 0));
        t += 0.03 + 0.22 * R() * R();
      }
      for (let i = 0; i < d.length; i++) d[i] = clamp(d[i], -1, 1); }
    this.revBuf = this._makeIR(ENVS.none.ir);
  }

  // Reverb impulse for a map: a few discrete early slaps, a noise tail that darkens as it decays, optional ringing
  // modes (the station hull). Deterministic, so every run of a map sounds the same.
  _makeIR(ir) {
    const ctx = this.ctx, sr = ctx.sampleRate, R = mulberry(this._seed ^ Math.floor(ir.dur * 1000 + ir.pow * 37 + ir.early));
    const len = Math.floor(sr * ir.dur), b = ctx.createBuffer(2, len, sr);
    const a0 = ir.dark ? 0.05 : 0.18, a1 = ir.dark ? 0.22 : 0.6;
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { const x = i / len; lp += (a0 + a1 * (1 - x)) * ((R() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - x, ir.pow) * 0.5; }
      for (let k = 0; k < ir.early; k++) { const i0 = Math.floor(sr * (0.012 + ir.span * R())); if (i0 < len) d[i0] += (R() < 0.5 ? -1 : 1) * Math.max(0.15, 0.7 - k * 0.08); }
      if (ir.modes) for (const [f, dec, amp] of ir.modes) {
        const ph = R() * 6.28, ff = f * (1 + (c ? 0.004 : -0.004));
        for (let i = 0; i < len; i++) d[i] += amp * 0.25 * Math.sin(2 * Math.PI * ff * i / sr + ph) * Math.exp(-i / (sr * dec * 0.35));
      }
    }
    return b;
  }

  _buildMaster() {
    const ctx = this.ctx;
    // output: master → compressor → brick-wall limiter → soft clip → mute → destination
    this.mute = this._gain(this.muted ? 0 : 1, ctx.destination);
    const clip = this.clip = ctx.createWaveShaper();
    { const n = 2049, curve = new Float32Array(n);   // input is pre-scaled by 0.5, so the curve spans ±2.0
      for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
      clip.curve = curve; }
    clip.connect(this.mute);
    const clipIn = this._gain(0.5, clip);
    const lim = this.limiter = ctx.createDynamicsCompressor();
    lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09;
    lim.connect(clipIn);
    const comp = this.comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.008; comp.release.value = 0.2;
    comp.connect(lim);
    this.master = this._gain(0, comp);
    // world (everything that stops when the game pauses):
    //   buses → trench boom → snow/air shelf → hull warmth → camera low-pass → stinger duck → pause gate → master
    this.previewG = this._gain(1, this.master);   // [level] the shop sound sample's loudness trim (setPreviewGain)
    this.worldGate = this._gain(1, this.previewG);
    this.worldDuck = this._gain(1, this.worldGate);
    this.insideLP = this._biquad('lowpass', 20000, 0.6, this.worldDuck, true);
    this.envLow = this._biquad('lowshelf', 200, 0.7, this.insideLP); this.envLow.gain.value = 0;
    this.envShelf = this._biquad('highshelf', 3000, 0.7, this.envLow); this.envShelf.gain.value = 0;
    this.envBoom = this._biquad('peaking', 135, 1.1, this.envShelf, true); this.envBoom.gain.value = 0;
    this.worldSum = this._gain(1, this.envBoom);
    this.engineBus = this._gain(0, null); this.insideEng = this._gain(1, this.worldSum); this.engineBus.connect(this.insideEng);
    this.tireBus = this._gain(0, null); this.insideTire = this._gain(1, this.worldSum); this.tireBus.connect(this.insideTire);
    this.ambBus = this._gain(0, this.worldSum);         // road roar + wind (tire volume, no camera duck)
    this.bedBus = this._gain(0, this.worldSum);         // map ambience bed …
    this.bedLive = this._gain(0, this.bedBus);          // … which only exists while the game is feeding update()
    this.worldSfx = this._gain(0, this.worldSum);       // crash / scrape / cone / cabin clicks
    // slap-back off the nearest wall: two cross-panned delay lines with a little regeneration, darkened by distance
    this.slapSend = this._gain(0, null); this.worldSum.connect(this.slapSend);
    this.slap = [];
    for (let i = 0; i < 2; i++) {
      const dl = ctx.createDelay(1.2); dl.delayTime.value = 0.2 + i * 0.09;
      const lp = this._biquad('lowpass', 3000, 0.5, null);
      const fb = this._gain(0, dl), pan = ctx.createStereoPanner(); pan.pan.value = i ? 0.65 : -0.65;
      const g = this._gain(1, pan);
      this.slapSend.connect(dl); dl.connect(lp); lp.connect(fb); lp.connect(g); pan.connect(this.insideLP);
      this.slap.push({ dl, lp, fb, g });
    }
    // world reverb: impacts and pops send to it directly, everything else by map and enclosure; it sits behind the gate
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this.revBuf;
    this.reverbOut = this._gain(0.5, this.worldGate); this.reverb.connect(this.reverbOut);
    this.revWorld = this._gain(0, this.reverb); this.worldSum.connect(this.revWorld);
    // interface: dry bus, never paused or ducked, with its own small shimmer instead of the world's reverb
    this.uiBus = this._gain(0, this.master);
    this.uiFx = this._gain(1, null);
    { const dl = ctx.createDelay(0.5); dl.delayTime.value = 0.083; const lp = this._biquad('lowpass', 3600, 0.5, null);
      this.uiFx.connect(dl); dl.connect(lp); lp.connect(this._gain(0.3, dl)); lp.connect(this._gain(0.7, this.uiBus)); }
  }

  _applyVolumes(tc) {
    const t = this.ctx.currentTime, v = this.vol;
    const set = (p, x) => (tc ? p.setTargetAtTime(x, t, tc) : p.setValueAtTime(x, t));
    set(this.master.gain, v.master * MASTER_TRIM);   // [vol2] the whole game quieter at the same slider
    set(this.engineBus.gain, v.engine * ENGINE_BUS_TRIM);   // [mix] the user: the engine a notch quieter at the same slider
    set(this.tireBus.gain, v.tires);
    set(this.ambBus.gain, v.tires);
    set(this.bedBus.gain, v.ambience);
    set(this.worldSfx.gain, v.sfx);
    set(this.uiBus.gain, v.sfx);
    if (this.musicBus) set(this.musicBus.gain, v.music);
  }

  _applyEnv() {
    const env = this.env, t = this.ctx.currentTime;
    const set = (p, v) => p.setTargetAtTime(v, t, 0.08);
    set(this.envShelf.gain, env.shelf);
    set(this.envLow.gain, env.low);
    for (const sl of this.slap) { set(sl.lp.frequency, env.slapLP); set(sl.fb.gain, env.fb); }
    this.reverb.buffer = this._makeIR(env.ir);
    this._buildBeds();
    this._pv.fill(UNSET);
  }

  // Ambience bed for the current map. Only the layers a map uses exist, so an unused river costs nothing.
  _buildBeds() {
    if (this.bed) { for (const src of this.bed.src) { try { src.stop(); } catch (e) { /* not started */ } src.disconnect(); } this.bed.out.disconnect(); }
    const ctx = this.ctx, B = this.bed = { src: [], out: this._gain(1, this.bedLive), river: null, rain: null };
    const noise = (rate, off) => { const n = this._loop(this.noiseBuf, rate, null, off); B.src.push(n); return n; };
    const wob = (rate, off) => { const n = this._loop(this.wobbleBuf, rate, null, off); B.src.push(n); return n; };
    const tone = (f) => { const o = ctx.createOscillator(); o.frequency.value = f; o.start(); B.src.push(o); return o; };
    const pan = (p, to) => { const n = ctx.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
    // filtered noise whose level wanders with a slow gust (depth 0..0.45)
    const gusty = (type, f, q, level, depth, rate, off, to) => {
      const g = this._gain(level, to || B.out); noise(0.7 + 0.37 * off, off).connect(this._biquad(type, f, q, g));
      if (depth) wob(rate, off * 2.3).connect(this._gain(level * depth * 2, g.gain));
      return g;
    };
    for (const name of this.env.beds) {
      const rec = BED_REC[name], b = rec && this.buf[rec[0]];
      if (!b) continue;
      // real bed: the mono loop twice, half a loop apart, left and right
      const to = name === 'rain' ? (B.rain = this._gain(0, B.out)) : name === 'river' ? (B.river = this._gain(0, B.out)) : B.out;
      for (let i = 0; i < 2; i++) {
        const src = this._loop(b, rec[2], null, i * b.duration * 0.5); B.src.push(src);
        const g = this._gain(rec[1], pan(i ? 0.6 : -0.6, to));
        if (rec[3]) src.connect(this._biquad('lowpass', rec[3], 0.6, g)); else src.connect(g);
      }
    }
    for (const name of this.env.beds) if (!(BED_REC[name] && this.buf[BED_REC[name][0]])) switch (name) {
      case 'breeze': gusty('bandpass', 380, 0.5, 0.022, 0.3, 0.02, 0.4); break;
      case 'wind': gusty('bandpass', 420, 0.5, 0.032, 0.4, 0.025, 0.4); break;
      case 'drywind': gusty('bandpass', 300, 0.45, 0.058, 0.45, 0.02, 0.9); gusty('bandpass', 1900, 1.2, 0.008, 0.45, 0.035, 1.6); break;
      case 'gale': gusty('bandpass', 520, 0.5, 0.058, 0.45, 0.03, 0.2); gusty('lowpass', 160, 0.7, 0.07, 0.4, 0.02, 1.2); break;
      case 'whistle': gusty('bandpass', 1150, 11, 0.14, 0.45, 0.05, 0.7, pan(-0.3, B.out)); gusty('bandpass', 1730, 14, 0.085, 0.45, 0.04, 1.9, pan(0.4, B.out)); break;
      case 'leaves': gusty('highpass', 3800, 0.5, 0.005, 0.45, 0.04, 1.4); break;
      case 'city': {   // far traffic wash, a low rumble and a trace of mains hum
        gusty('lowpass', 150, 0.7, 0.08, 0.25, 0.015, 0.3); gusty('bandpass', 480, 0.4, 0.009, 0.3, 0.02, 1.1);
        tone(120).connect(this._gain(0.001, B.out)); tone(180.4).connect(this._gain(0.0004, B.out));
        break;
      }
      case 'rain': {   // steady hiss plus individual drops on metal and puddles; level follows `rain`
        B.rain = this._gain(0, B.out);
        noise(1.0, 0.6).connect(this._biquad('highpass', 5200, 0.5, this._gain(0.014, B.rain)));
        const drops = this._loop(this.grainBuf, 1.3, null, 0.8); B.src.push(drops);
        drops.connect(this._biquad('highpass', 2600, 0.5, this._gain(0.045, B.rain)));
        const patter = this._loop(this.pingBuf, 0.7, null, 1.5); B.src.push(patter);
        patter.connect(this._biquad('bandpass', 3200, 0.6, this._gain(0.005, B.rain)));
        break;
      }
      case 'river': {  // rush left, babble right, a little weight underneath; level follows `water`
        B.river = this._gain(0, B.out);
        noise(0.9, 0.3).connect(this._biquad('bandpass', 520, 0.5, this._gain(0.11, pan(-0.45, B.river))));
        const bab = this._gain(0.075, pan(0.45, B.river)); noise(1.07, 1.7).connect(this._biquad('bandpass', 1700, 0.9, bab));
        wob(1.6, 3.1).connect(this._gain(0.07, bab.gain));
        noise(0.6, 2.2).connect(this._biquad('lowpass', 190, 0.7, this._gain(0.13, B.river)));
        break;
      }
      case 'station': { // reactor/pump hum through the deck: beating low partials and a band of air handling
        const lp = this._biquad('lowpass', 420, 0.7, this._gain(1, B.out));
        tone(55).connect(this._gain(0.008, lp)); tone(55.6).connect(this._gain(0.006, lp));
        tone(110.3).connect(this._gain(0.007, lp)); tone(165.2).connect(this._gain(0.004, lp)); tone(220.9).connect(this._gain(0.0022, lp));
        gusty('bandpass', 250, 1.2, 0.02, 0.2, 0.02, 0.5);
        break;
      }
      default: break;
    }
  }

  // [ev] electric motor voice: no samples. A pitch-tracking motor / inverter whine (the motor's electrical order), a
  // lower gear-reduction hum and a faint high gear-mesh order, plus inverter hiss under load. Louder and brighter on
  // power than on regen (lift); silent at standstill. Built the first time an electric car drives.
  _evVoice(rpm, thr, load, on, K, lvl = 1) {
    if (!this.ev) {
      if (!on) return;
      const ctx = this.ctx, V = this.ev = {};
      V.out = this._gain(0, this.eng.carLvl || this.engineBus);
      V.lp = this._biquad('lowpass', 5000, 0.7, V.out);
      V.hp = this._biquad('highpass', 70, 0.7, V.lp);
      const osc = (type) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = 0; const g = this._gain(0, V.hp); o.connect(g); o.start(); return [o, g]; };
      [V.o1, V.g1] = osc('sine'); [V.o2, V.g2] = osc('triangle'); [V.o3, V.g3] = osc('sine'); [V.o4, V.g4] = osc('sine');
      V.wob = ctx.createOscillator(); V.wob.frequency.value = 5.3; V.wobG = this._gain(0, V.o1.frequency); V.wob.connect(V.wobG); V.wob.start();
      V.n = this._loop(this.noiseBuf, 1, null); V.nbp = this._biquad('bandpass', 6500, 2.5, null); V.n.connect(V.nbp); V.ng = this._gain(0, V.lp); V.nbp.connect(V.ng);
    }
    const V = this.ev, t = this._t, set = (p, v, tc) => { if (v - v === 0) p.setTargetAtTime(v, t, tc); };   // [nf] finite only
    const P = EV_VOICE[this.car.id] || EV_VOICE.tesla, O = P.o, Gl = P.g;   // [evrace] the car's own electric voice
    const f = rpm / 60, k = clamp(rpm / (P.top || 18000), 0, 1.1), live = on ? 1 : 0;
    const fade = sstep(0, 400, rpm) * live, pw = 0.35 + 0.65 * clamp(load, 0, 1), regen = clamp(1 - thr, 0, 1) * sstep(1500, 5000, rpm);
    set(V.out.gain, (on ? 1 : 0) * K.engine * 0.9 * lvl, 0.05);
    set(V.o1.frequency, f * O[0], 0.02); set(V.o2.frequency, f * O[1], 0.02); set(V.o3.frequency, f * O[2], 0.02); set(V.o4.frequency, f * O[3], 0.02);
    set(V.wobG.gain, f * 0.012, 0.1);
    set(V.g1.gain, Gl[0] * fade * (0.045 * pw + 0.018 * regen) * (0.55 + 0.45 * k), 0.04);       // motor / inverter whine
    set(V.g2.gain, Gl[1] * fade * 0.035 * pw * (0.7 + 0.3 * k), 0.05);                           // reduction gear hum
    set(V.g3.gain, Gl[2] * fade * 0.006 * (0.4 + 0.6 * pw) * k, 0.05);                           // gear mesh, high and faint
    set(V.g4.gain, Gl[3] * fade * 0.012 * regen, 0.06);                                          // regen tone (slightly detuned octave)
    set(V.nbp.frequency, 4500 + 4000 * k, 0.1); set(V.ng.gain, Gl[4] * fade * 0.012 * clamp(load, 0, 1) * (0.3 + 0.7 * k), 0.05);
    set(V.lp.frequency, 2600 + 7000 * (0.4 * k + 0.6 * clamp(load, 0, 1)), 0.06);
    // [evrace] a sound generator on top (Porsche Electric Sport Sound): a filtered saw that rises with the motor, louder on power
    if (P.synth && !V.syn) { const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 40; V.synLp = this._biquad('lowpass', P.synth.lp || 900, 0.9, V.hp); V.synG = this._gain(0, V.synLp); o.connect(V.synG); o.start(); V.syn = o; }
    if (V.syn) { const Y = P.synth || { order: 0, base: 40, gain: 0 }; set(V.syn.frequency, Y.base + f * Y.order, 0.03); set(V.synG.gain, fade * (Y.gain || 0) * (0.35 + 0.65 * pw) * (0.6 + 0.4 * k), 0.05); }
  }
  _buildEngine() {
    const ctx = this.ctx, E = this.eng = {};
    E.carLvl = this._gain(1, this.engineBus);   // [loud] the car's own loudness (CAR_DB + CAR_CAL), engine and EV voice
    E.out = this._gain(1, E.carLvl);
    E.level = this._gain(0, E.out);
    E.shiftCut = this._gain(1, E.level);
    E.limCut = this._gain(1, E.shiftCut);
    E.am = this._gain(1, E.limCut);
    E.hp = this._biquad('highpass', 32, 0.7, E.am);
    E.lp = this._biquad('lowpass', 900, 0.75, E.hp, true);
    E.f = [];
    let next = E.lp;
    for (let i = 3; i >= 0; i--) { const f = this._biquad('peaking', 500, 2, next); f.gain.value = 0; E.f[i] = f; next = f; }
    E.rad = ctx.createBiquadFilter(); E.rad.type = 'highshelf'; E.rad.frequency.value = 900; E.rad.gain.value = 10; E.rad.connect(E.f[0]);
    E.post = this._gain(0.9, E.rad);
    E.shaper = ctx.createWaveShaper();
    { const n = 2049, curve = new Float32Array(n), k = 1.7, norm = Math.tanh(k * 1.18);
      for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; curve[i] = Math.tanh(k * (x + 0.18 * x * x)) / norm; }   // asymmetric: even harmonics too
      E.shaper.curve = curve; E.shaper.oversample = '2x'; }
    E.shaper.connect(E.post);
    E.drive = this._gain(0.3, E.shaper);
    E.sum = this._gain(0.5, E.drive);
    E.bankDelay = ctx.createDelay(0.02); E.bankDelay.delayTime.value = 0.001; E.bankDelay.connect(E.sum);
    E.bank1 = this._gain(0, E.bankDelay);

    // cycle oscillators: [bank][on, off], all slaved to one frequency source and one load source
    E.freq = this._const(900 / 60 / 2);
    E.load = this._const(0);
    E.loadNeg = this._gain(-0.85, null); E.load.connect(E.loadNeg);
    E.detune = this._gain(1, null);                  // summed jitter + lope, in cents
    E.osc = []; E.xf = [];
    for (let bnk = 0; bnk < 2; bnk++) for (let m = 0; m < 2; m++) {
      const o = ctx.createOscillator(); o.frequency.value = 0;
      E.freq.connect(o.frequency); E.detune.connect(o.detune);
      const g = this._gain(m === 0 ? 0 : 1, bnk === 0 ? E.sum : E.bank1);
      (m === 0 ? E.load : E.loadNeg).connect(g.gain);
      o.connect(g); o.start();
      E.osc.push(o); E.xf.push(g);
    }
    // valve-train / injector tick: needle pulses at every cylinder event, audible at idle and low revs
    E.tick = ctx.createOscillator(); E.tick.frequency.value = 0; E.freq.connect(E.tick.frequency); E.detune.connect(E.tick.detune);
    E.tickG = this._gain(0, E.rad); E.tick.connect(E.tickG); E.tick.start();
    // [snd2] a diesel's combustion knock: the same needles, radiated by the block (not through the exhaust's low-pass), 1-4 kHz
    E.clatBP = this._biquad('bandpass', 2100, 0.8, null); E.tick.connect(E.clatBP); E.clatG = this._gain(0, E.am); E.clatBP.connect(E.clatG);
    // cycle-to-cycle irregularity
    E.wobFast = this._loop(this.wobbleBuf, 1, null, 1.3);
    E.jit = this._gain(6, E.detune); E.wobFast.connect(E.jit);
    E.wobSlow = this._loop(this.wobbleBuf, 0.22, null, 4.1);
    E.lopeDet = this._gain(0, E.detune); E.wobSlow.connect(E.lopeDet);
    E.lopeAm = this._gain(0, null); E.wobSlow.connect(E.lopeAm); E.lopeAm.connect(E.am.gain);
    E.jitAm = this._gain(0.12, null); E.wobFast.connect(E.jitAm); E.jitAm.connect(E.am.gain);

    // combustion/intake roar: band noise gated by the pulse train itself, coloured by the same formants
    E.noise = this._loop(this.noiseBuf, 1, null, 0);
    E.intBP = this._biquad('bandpass', 600, 0.8, null, true); E.noise.connect(E.intBP);
    E.pulseAm = this._gain(0.25, null); E.intBP.connect(E.pulseAm);
    E.pmDepth = this._gain(0.7, null); E.sum.connect(E.pmDepth); E.pmDepth.connect(E.pulseAm.gain);
    E.intG = this._gain(0, E.rad); E.pulseAm.connect(E.intG);
    // exhaust flow hiss
    E.hissHP = this._biquad('highpass', 2600, 0.5, null); E.noise.connect(E.hissHP);
    E.hissAm = this._gain(0.3, null); E.hissHP.connect(E.hissAm); E.pmDepth.connect(E.hissAm.gain);
    E.hissG = this._gain(0, E.limCut); E.hissAm.connect(E.hissG);

    // rev limiter: 12–18 Hz ignition chop. gain = 1 − d·(1 + square)/2, the square rounded almost to a sine
    E.chop = ctx.createOscillator(); E.chop.type = 'square'; E.chop.frequency.value = 15;
    E.chopLP = this._biquad('lowpass', 34, 0.6, null); E.chop.connect(E.chopLP);
    E.chopDepth = this._gain(0, null); E.chopLP.connect(E.chopDepth); E.one = this._const(1); E.one.connect(E.chopDepth);
    E.chopDepth.connect(E.limCut.gain); E.chop.start();

    // overrun burble
    E.crk = this._loop(this.crackleBuf, 1, null, 0);
    E.crkBP = this._biquad('bandpass', 1300, 0.45, null); E.crk.connect(E.crkBP);
    E.crkLow = this._biquad('lowpass', 260, 0.7, null); E.crk.connect(E.crkLow);
    E.crkG = this._gain(0, E.out); E.crkBP.connect(E.crkG); E.crkLow.connect(this._gain(0.8, E.crkG));

    // turbo: compressor whistle (tone + narrow noise) and intake hiss
    E.tw = ctx.createOscillator(); E.tw.type = 'sine'; E.tw.frequency.value = 2400;
    E.twBP = this._biquad('bandpass', 2400, 14, null, true); E.noise.connect(E.twBP);
    E.auxCut = this._gain(1, E.out);                 // turbo layers dip with the torque gap of a shift too
    E.twG = this._gain(0, E.auxCut); E.tw.connect(E.twG);
    E.twN = this._gain(9, E.twG); E.twBP.connect(E.twN);
    E.wobFast.connect(this._gain(25, E.tw.detune));
    E.thBP = this._biquad('bandpass', 3500, 1.4, null, true); E.noise.connect(E.thBP);
    E.thG = this._gain(0, E.auxCut); E.thBP.connect(E.thG);
    E.tw.start();
    // wastegate: a hard, pulse-gated roar that opens at full boost
    E.wgBP = this._biquad('bandpass', 1500, 1.1, null); E.noise.connect(E.wgBP);
    E.wgAm = this._gain(0.2, null); E.wgBP.connect(E.wgAm); E.pmDepth.connect(E.wgAm.gain);
    E.wgG = this._gain(0, E.auxCut); E.wgAm.connect(E.wgG);
    // supercharger whine: rotor-pass tone plus its octave, narrow and a little rough (gear noise rides on it)
    { const re = new Float32Array([0, 0, 0, 0, 0]), im = new Float32Array([0, 1, 0.35, 0.12, 0.05]);
      E.sc = ctx.createOscillator(); E.sc.setPeriodicWave(ctx.createPeriodicWave(re, im)); E.sc.frequency.value = 100;
      E.scG = this._gain(0, E.auxCut); E.sc.connect(E.scG); E.wobFast.connect(this._gain(12, E.sc.detune)); E.sc.start();
      // [sfx] a fitted blower's upper whine: the rotor mesh's 2nd-5th harmonics (a twin-screw's whine is a buzzy stack, not a
      // sine) and the air it squeezes, a narrow noise band on the 2nd harmonic. Only a fitted kit opens it (SC_NG).
      const im2 = new Float32Array([0, 0, 1, 0.55, 0.3, 0.12]);
      E.scH = ctx.createOscillator(); E.scH.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(6), im2)); E.scH.frequency.value = 100;
      E.scXG = this._gain(0, E.auxCut); E.scH.connect(this._gain(0.8, E.scXG)); E.wobFast.connect(this._gain(12, E.scH.detune)); E.scH.start();
      E.scBP = this._biquad('bandpass', 2000, 9, null, true); E.noise.connect(E.scBP); E.scBP.connect(this._gain(6, E.scXG));
      // [scwhine] gear-mesh noise riding on the fundamental (a narrow band, so it roughens the tone instead of hissing)
      E.scBP1 = this._biquad('bandpass', 1000, 16, null, true); E.noise.connect(E.scBP1); E.scNG = this._gain(0, E.auxCut); E.scBP1.connect(E.scNG); }
  }

  _applyCar(force) {
    if (!this.ready) return;
    const E = this.eng, def = this.def, ctx = this.ctx, t = ctx.currentTime;
    let i = 0;
    for (let bnk = 0; bnk < 2; bnk++) for (const mode of ['on', 'off']) {
      const w = buildWave(def, mode, bnk), o = E.osc[i++];
      if (w) o.setPeriodicWave(ctx.createPeriodicWave(w.real, w.imag));
    }
    const twoBanks = def.fire.some((f) => f[1] === 1);
    const set = (p, v) => (force ? p.setValueAtTime(v, t) : p.setTargetAtTime(v, t, 0.03));
    set(E.bank1.gain, twoBanks ? def.bankGain : 0);
    set(E.bankDelay.delayTime, def.bankDelay || 0.0005);
    def.formants.forEach((f, k) => { set(E.f[k].frequency, f[0]); set(E.f[k].Q, f[1]); set(E.f[k].gain, f[2]); });
    set(E.hp.frequency, def.hp);
    set(E.carLvl.gain, 10 ** (clamp(carDb(this.car), -24, 10) / 20));   // [loud]
    set(E.rad.gain, def.tilt);
    set(E.jit.gain, def.jitter);
    set(E.chop.frequency, def.chop);
    set(E.wobSlow.playbackRate, def.lopeRate || 0.22);
    set(E.crkBP.frequency, def.burble > 0.8 ? 1100 : 1500);
    const tw = buildWave(def, 'tick', 0); E.tick.setPeriodicWave(ctx.createPeriodicWave(tw.real, tw.imag));
    this._pv.fill(UNSET);
    this._crk = 0; this._boostHold = 0; this._bovArmed = false;
    this._popP = POP_POLICY[popClass(this.car)] || null; this._pz = { hi: -9, thr: 0, win: -9, cool: 0, shown: true };   // [pops]
    this._popC = popChar(this.car); this._popC.own = !!CAR_SMP[likeId(this.car)];   // [snd2] a car with its own tuned set keeps its crackle pitch (pop[4])
    this._hadCar = true;
  }

  _buildTires() {
    const ctx = this.ctx, T = this.tire = {};
    T.noise = this._loop(this.noiseBuf, 0.93, null, 1.1);
    T.wob = this._loop(this.wobbleBuf, 0.45, null, 2.2);
    const sqWave = ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.45, 0.28, 0.12, 0.06]));
    // lock-up judder: one shared ~31 Hz shudder, each axle takes as much as it is locked
    T.jud = ctx.createOscillator(); T.jud.type = 'triangle'; T.jud.frequency.value = 31; T.jud.start();
    T.ax = [];
    for (let a = 0; a < 2; a++) {
      const X = {};
      X.pan = ctx.createStereoPanner(); X.pan.connect(this.tireBus);
      // scrub: wide band hiss that is there as soon as the tire starts to slide
      X.scrBP = this._biquad('bandpass', 900, 0.7, null, true); T.noise.connect(X.scrBP);
      X.scrG = this._gain(0, X.pan); X.scrBP.connect(X.scrG);
      // squeal/howl: two narrow resonances excited by noise (naturally wavering) + a pitched stick-slip tone
      X.sqG = this._gain(0, X.pan);
      X.sqAm = this._gain(1, X.sqG);
      X.judG = this._gain(0, X.sqAm.gain); T.jud.connect(X.judG);
      X.bp1 = this._biquad('bandpass', 700, 22, null, true); T.noise.connect(X.bp1); X.bp1.connect(this._gain(11, X.sqAm));
      X.bp2 = this._biquad('bandpass', 1040, 16, null, true); T.noise.connect(X.bp2); X.bp2.connect(this._gain(5, X.sqAm));
      X.osc = ctx.createOscillator(); X.osc.setPeriodicWave(sqWave); X.osc.frequency.value = 700;
      X.wobG = this._gain(a ? 38 : 30, X.osc.detune); T.wob.connect(X.wobG);
      X.oscG = this._gain(0.22, X.sqAm); X.osc.connect(X.oscG);
      X.oscAm = this._gain(0.07, X.oscG.gain); T.wob.connect(X.oscAm);
      X.osc.start();
      T.ax.push(X);
    }
    // rolling roar and wind
    T.amb = this._loop(this.noiseBuf, 0.81, null, 2.0);
    T.roadBP = this._biquad('bandpass', 220, 0.55, null, true); T.amb.connect(T.roadBP);
    T.roadG = this._gain(0, this.ambBus); T.roadBP.connect(T.roadG);
    T.windBP = this._biquad('bandpass', 500, 0.45, null, true); T.amb.connect(T.windBP);
    T.windG = this._gain(0, this.ambBus); T.windBP.connect(T.windG);
    // loose surfaces: granular crunch + soft hiss, no squeal; gravel adds stone pings
    T.grain = this._loop(this.grainBuf, 1, null, 0);
    T.offBP = this._biquad('bandpass', 2000, 0.6, null, true); T.grain.connect(T.offBP);
    T.offG = this._gain(0, this.tireBus); T.offBP.connect(T.offG);
    T.offHBP = this._biquad('bandpass', 3000, 0.5, null, true); T.noise.connect(T.offHBP);
    T.offHG = this._gain(0, this.tireBus); T.offHBP.connect(T.offHG);
    T.ping = this._loop(this.pingBuf, 1, null, 0.4);
    T.pingG = this._gain(0, this.tireBus); T.ping.connect(T.pingG);
    // kerb rumble strips: a pulse per ridge (rate = speed / ridge pitch) thumping the body and slapping the tread
    { const n = 40, im = new Float32Array(n), re = new Float32Array(n);
      for (let k = 1; k < n; k++) im[k] = Math.exp(-k / 9) * (k % 2 ? 1 : 0.8);
      T.kerbOsc = ctx.createOscillator(); T.kerbOsc.setPeriodicWave(ctx.createPeriodicWave(re, im)); T.kerbOsc.frequency.value = 30; T.kerbOsc.start(); }
    T.kerbPan = ctx.createStereoPanner(); T.kerbPan.connect(this.tireBus);
    T.kerbG = this._gain(0, T.kerbPan);
    T.kerbOsc.connect(this._biquad('lowpass', 520, 0.9, this._gain(0.5, T.kerbG)));
    T.kerbBP = this._biquad('bandpass', 760, 0.9, null); T.noise.connect(T.kerbBP);
    T.kerbAm = this._gain(0.3, T.kerbG); T.kerbBP.connect(T.kerbAm); T.kerbOsc.connect(this._gain(1.8, T.kerbAm.gain));
    // wet road: fine spray hiss and the wash thrown into the arches
    T.sprayG = this._gain(0, this.tireBus);
    T.noise.connect(this._biquad('highpass', 3200, 0.5, this._gain(0.5, T.sprayG)));
    T.amb.connect(this._biquad('bandpass', 1100, 0.6, this._gain(0.55, T.sprayG)));
    // [water] standing water under the tires (fx/puddles.js -> setWater): the wash and slosh of the tread through it, the
    // fine hiss of the spray at speed, and a slap as a tire goes in
    T.waterG = this._gain(0, this.tireBus);
    T.noise.connect(this._biquad('bandpass', 650, 0.7, this._gain(0.8, T.waterG)));
    T.amb.connect(this._biquad('lowpass', 320, 0.8, this._gain(0.6, T.waterG)));
    T.waterH = this._gain(0, this.tireBus);
    T.noise.connect(this._biquad('highpass', 2600, 0.6, this._gain(0.5, T.waterH)));
  }

  /** [water] fx/puddles.js, every frame on a map with standing water: level 0..1 (water under the tires x speed), speed
   *  (m/s), entry 0..1 (a tire has just gone into the water: the slap). Muted like everything else under ?mute. */
  setWater(level, speed, entry) { this._water = +level || 0; this._waterV = +speed || 0; if (entry > 0.12) this._waterIn = Math.max(this._waterIn || 0, entry); }

  // ---------------------------------------------------------------- per-frame update (allocation-free)
  _setp(c, i, p, v, tc) {   // _set against a private cache (the recorded-engine bands)
    if (!(v - v === 0)) return; const d = v - c[i];
    if (d > 2e-4 * (1 + Math.abs(v)) || d < -2e-4 * (1 + Math.abs(v))) { c[i] = v; p.setTargetAtTime(v, this._t, tc); }
  }
  _set(i, p, v, tc) {
    if (!(v - v === 0)) return;   // [nf] NaN / ±Infinity never reach an AudioParam (it throws)
    const c = this._pv, d = v - c[i];
    if (d > 2e-4 * (1 + Math.abs(v)) || d < -2e-4 * (1 + Math.abs(v))) { c[i] = v; p.setTargetAtTime(v, this._t, tc); }
  }
  // number | [fl, fr, rl, rr] | undefined → 0..1 for the wheel pair (i, j); −1 when the game did not send it
  _pair(x, i, j) {
    if (x == null) return -1;
    if (typeof x === 'number') return clamp(x || 0, 0, 1);   // [nf] NaN → 0 (clamp passes NaN through)
    const a = +x[i] || 0, b = +x[j] || 0;
    return clamp(a > b ? a : b, 0, 1);
  }

  /**
   * @param {number} dt seconds
   * @param {object} s
   *   required: rpm, throttle 0..1, speed (m/s), slip [FL, FR, RL, RR] 0..1
   *   optional: load 0..1 (engine torque fraction, defaults to throttle), limiter, boost 0..1, inside (hood camera),
   *     surface ('road'|'kerb'|'grass'|'gravel'|'dirt'|'sand'|'snow'|'metal'|'concrete') or surfaces [FL, FR, RL, RR],
   *     wet 0..1 (road wetness), enclosure 0..1 (0 open ground … 1 tunnel/slot canyon), wallDist (m to the nearest
   *     cliff/building/hull wall — not the guardrail), water 0..1 (river proximity),
   *     spin / lock: 0..1 or [FL, FR, RL, RR] (driven-wheel overspeed / wheel locked while moving),
   *     handbrake 0..1 and clutch (bool): edges play the lever ratchet / release and the driveline thunk,
   *     wallDistL / wallDistR (m to the nearest wall or cliff on each side; omit or 0 = open) for per-side echoes,
   *     camPos, camRight, carRight (world-space {x,y,z}) so play(name, { pos }) and the tires pan to where they are on screen
   */
  update(dt, s) {
    if (!this.ready || this._paused || !s) return;
    this._t = this.ctx.currentTime;
    const car = this.car, def = this.def, E = this.eng, T = this.tire, env = this.env, K = this.tune;
    dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0.016;

    // ---- engine
    const rpm = clamp(+s.rpm || car.idle, 250, car.redline * 1.2);
    const thr = clamp(+s.throttle || 0, 0, 1);
    const lim = s.limiter ? 1 : 0;
    const L = s.load == null ? thr : clamp(+s.load || 0, 0, 1);
    const r01 = clamp((rpm - car.idle) / (car.redline - car.idle), 0, 1.15);
    const inside = s.inside ? 1 : 0;
    const Ls0 = Math.pow(L, 0.7);
    // [snd2] diesel engine brake (def.jake): off the throttle with the revs up and the truck rolling, the compression release
    // opens the exhaust valve at the top of each compression stroke, a hard bark at the firing frequency. It sounds like
    // full load (open filters, sharp pulses, louder), so the load the voice sees is lifted to it
    const jkT = def.jake && thr < 0.05 && (+s.speed || 0) > 4 ? def.jake * sstep(0.28, 0.55, r01) : 0;
    this._jk = (this._jk || 0) + (jkT - (this._jk || 0)) * Math.min(1, dt * (jkT > (this._jk || 0) ? 9 : 5));
    const jk = this._jk, Ls = Math.max(Ls0, 0.9 * jk);
    this._live = true;
    // listener for positional one-shots and tire panning: camera position and its right vector (world space)
    const cp = s.camPos, cr = s.camRight;
    if (cp && cr) { this._cx = cp.x; this._cy = cp.y; this._cz = cp.z; this._rx = cr.x; this._ry = cr.y; this._rz = cr.z; this._hasCam = true;
      const kr = s.carRight; this._side = kr ? clamp(kr.x * cr.x + kr.y * cr.y + kr.z * cr.z || 0, -1, 1) : 1;
      if (!(this._cx - this._cx === 0 && this._rx - this._rx === 0)) this._hasCam = false; }   // [nf] a camera matrix with NaN in it (first frame of a map load) gives no pan
    // the limiter flag may flicker at physics rate: follow it with a short memory so the stutter stays even
    this._lim += (lim - this._lim) * Math.min(1, dt * (lim > this._lim ? 20 : 7));
    const limS = this._lim;
    // a shift that came without a direction: read it off what the revs do next
    if (this._shT >= 0) {
      const ratio = rpm / this._shRpm, el = this._t - this._shT;
      if (ratio < 0.88 || ratio > 1.12 || el > 0.3) this._shiftTail(ratio < 0.96 ? 1 : ratio > 1.04 ? -1 : 0);
    }
    this._rpm = rpm;
    // [ev] electric drive (car.engine 'electric'): the engine voice is muted and a motor whine plays instead (_evVoice)
    const isEv = car.engine === 'electric';
    if (isEv !== !!this._evMuted) { const g = E.out.gain; g.cancelScheduledValues(this._t); g.setTargetAtTime(isEv ? 0 : 1, this._t, 0.02); this._evMuted = isEv; }
    // [ev] with N e-shift the game's rpm is the virtual tach; the motor's own revs (motorRpm) drive the whine
    if (isEv || this.ev) this._evVoice(clamp(car.eShift ? +s.motorRpm || 0 : +s.rpm || 0, 0, Math.max(car.redline, 21000) * 1.1), thr, L, isEv, K);

    // recorded engine: crossfade the two rpm bands around the live revs, each re-pitched to them; the synth steps aside
    // [eng] the synth stays under a recording at the car's `layer` share: its firing-order wave, induction roar and
    // valve tick carry the character the borrowed or free-revving loops lack (0 = recording only)
    const S = E.smp, syn = S ? Math.min(1, ((S.def.layer || 0) + (car.mod ? 0.25 * (+car.mod.raw || 0) : 0)) * (1 + 0.9 * sstep(S.top * 1.05, S.top * 1.45, rpm))) : 1;   // past the top loop the synth takes more of it
    if (S) {
      const Bn = S.bands, n = Bn.length, pv = S.pv; let i = 0; while (i < n - 2 && rpm > Bn[i + 1].rpm) i++;
      let x = n > 1 ? clamp(Math.log(rpm / Bn[i].rpm) / Math.log(Bn[i + 1].rpm / Bn[i].rpm), 0, 1) : 0; x = x * x * (3 - 2 * x);
      // on/off: equal-power crossfade by engine load, so a lift swaps the pulling loop for the same engine on overrun
      const lo = clamp(L * 1.25 - 0.1, 0, 1), wOn = Math.sin(lo * 1.5708), wOff = Math.cos(lo * 1.5708);
      for (let k = 0; k < n; k++) {
        const w = (k === i ? Math.cos(x * 1.5708) : k === i + 1 ? Math.sin(x * 1.5708) : 0) * Bn[k].lvl, X = Bn[k], rate = clamp(rpm / X.rpm, 0.4, 2.4);
        this._setp(pv, 3 * k, X.g.gain, X.srcOff ? w * wOn : w, 0.03);
        if (X.srcOff) this._setp(pv, 3 * k + 1, X.gOff.gain, w * wOff * (S.def.offLvl || 0.9), 0.03);
        if (w > 0 || pv[3 * k + 2] === UNSET) { this._setp(pv, 3 * k + 2, X.src.playbackRate, rate, 0.016); if (X.srcOff) X.srcOff.playbackRate.setTargetAtTime(rate, this._t, 0.016); }
      }
      // with real overrun loops the low-pass only takes a little edge off a lift; without them it fakes the overrun
      this._set(S_LP, S.lp.frequency, S.hasOff ? lerp(2400 + 5000 * r01, 18000, Ls) : lerp(650 + 2600 * r01, 18000, Ls), 0.05);
      this._set(S_LV, S.level.gain, S.def.gain * (car.mod ? Math.pow(10, (+car.mod.gain || 0) / 20) : 1) * K.engine * (S.hasOff ? 0.62 + 0.38 * Ls : 0.4 + 0.6 * Ls) * (0.72 + 0.28 * r01) * (1 - 0.15 * limS) * 0.9, 0.05);
      // [exhaust] the rasp layer: more grit with revs and load; the straight pipe's edge drives it harder toward the top
      if (S.raspG) { const M = car.mod || {}, rw = clamp(+M.raw || 0, 0, 1), ed = clamp(+M.edge || 0, 0, 1);
        this._set(EX_RD, S.raspIn.gain, EXH.drive + EXH.edgeDrive * ed * Math.pow(r01, 1.5), 0.05);
        this._set(EX_RG, S.raspG.gain, EXH.rasp * Math.pow(rw, 1.5) * (0.12 + 0.88 * Math.pow(r01, 1.4)) * (0.35 + 0.65 * L) / (1 + 0.35 * ed * r01), 0.05); }
    }
    // [eng] supercharger (roots / twin-screw): a whine locked to crank speed × drive ratio × lobes, louder under boost
    // [scwhine] a fitted blower (def.scFit) has its own voice below; a factory one (def.sc on a stock voice) keeps its tuning
    if (E.scG) { const fitSc = !!def.scFit, sc = fitSc ? null : (S && S.def.sc) || def.sc, rr = clamp(rpm / car.redline, 0, 1.1);
      if (fitSc) {
        const Lw = clamp(L, 0, 1), lv = SCW.off + (1 - SCW.off) * Math.pow(Lw, 1.2), cen = def.blower === 'centri';
        const ff = rpm / 60 * def.scMult, A = K.whistle * SCW.on * lv;
        // screw: fundamental (rises with the revs, there from idle), upper partials and mesh noise brighter with load
        this._set(SC_F, E.sc.frequency, ff, 0.016); this._set(SC_HF, E.scH.frequency, ff, 0.016); this._set(SC_N, E.scBP.frequency, 2 * ff, 0.016);
        if (E.scBP1) this._set(SC_N1, E.scBP1.frequency, ff, 0.016);
        this._set(SC_G, E.scG.gain, cen ? 0 : A * (0.35 + 0.65 * rr), 0.03);
        this._set(SC_NG, E.scXG.gain, cen ? 0 : A * SCW.hi * (0.3 + 0.7 * Lw) * (0.2 + 0.8 * rr), 0.03);
        if (E.scNG) this._set(SC_NN, E.scNG.gain, cen ? 0 : A * SCW.noise * (0.2 + 0.8 * Lw) * rr, 0.03);
        // centrifugal: the turbo whistle's nodes (the turbo voice is off with a blower fitted), on the crank, rising with rpm²
        if (cen) { const wf = rpm / 60 * SCW.centri; this._set(TW_F, E.tw.frequency, wf, 0.02); this._set(TH_F, E.twBP.frequency, wf, 0.02);
          this._set(TW_G, E.twG.gain, K.whistle * SCW.cw * rr * rr * (0.4 + 0.6 * Lw), 0.03); this._set(TH_G, E.thG.gain, K.whistle * SCW.cw * 0.5 * rr * rr * Lw, 0.05);
          if (E.spool) { this._set(SPOOL_R, E.spool.playbackRate, wf / SPOOL_HZ, 0.02); this._set(SPOOL_G, E.spoolG.gain, K.whistle * 0.25 * rr * rr * (0.4 + 0.6 * Lw), 0.03); } }
      } else {
        this._set(SC_F, E.sc.frequency, sc ? rpm / 60 * sc[0] : 100, 0.016);
        this._set(SC_G, E.scG.gain, sc ? sc[1] * K.whistle * (0.15 + 0.85 * Math.pow(L, 1.5)) * Math.pow(rr, 1.3) : 0, 0.05);
        if (E.scXG) this._set(SC_NG, E.scXG.gain, 0, 0.05);
        if (E.scNG) this._set(SC_NN, E.scNG.gain, 0, 0.05);
      } }
    this._set(FREQ, E.freq.offset, rpm / 60 / def.revs, 0.016);
    this._set(LOAD, E.load.offset, L, 0.035);
    this._set(DRIVE, E.drive.gain, 0.5 + (0.35 + 0.4 * r01) * Math.max(L, jk) * def.drive, 0.04);
    this._set(LPF, E.lp.frequency, lerp(def.lp[0] * (1 + 1.6 * r01), def.lp[1] * (0.38 + 0.62 * r01), Ls), 0.05);
    // the drive stage, the brighter table and the opening low-pass already make it louder with load; this only trims
    this._set(LEVEL, E.level.gain, syn * def.gain * K.engine * (0.14 + 0.085 * r01 - 0.045 * Ls) * (1 + ((def.top || 1) - 1) * Ls) * (1 - 0.15 * limS) * (1 + 0.6 * jk), 0.05);
    this._set(INT_F, E.intBP.frequency, 450 + 1500 * r01, 0.08);
    this._set(INT_G, E.intG.gain, syn * def.intake * K.intake * (1 + (2 + 3 * r01) * L) * (def.vtec ? 1 + 0.9 * sstep(def.vtec - 250, def.vtec + 250, rpm) : 1), 0.05);   // [eng] VTEC: the high-lift cam opens the intake roar
    this._set(HISS, E.hissG.gain, syn * def.hiss * K.intake * L * (0.15 + 0.85 * r01) * 0.5, 0.06);
    this._set(CLAT_G, E.clatG.gain, def.clat ? syn * def.clat * K.tick * (1 - 0.45 * Ls) * (1 - 0.6 * jk) * 4 : 0, 0.08);   // [snd2]
    this._set(TICK, E.tickG.gain, syn * def.tick * K.tick * Math.max(def.clat || 0, 0.1 + 0.9 * (1 - sstep(0.05, 0.6, r01))) * (def.clat ? 1 - 0.5 * Ls : 1) * 0.35, 0.1);   // [snd2] clat: a diesel's knock stays at every rpm, loudest unloaded
    // idle lope fades out as revs rise
    const lope = def.lope * K.lope * (1 - sstep(0.02, 0.3, r01));
    this._set(LOPE_A, E.lopeAm.gain, Math.min(0.85, lope * 1.6), 0.1);
    this._set(LOPE_D, E.lopeDet.gain, lope * 260, 0.1);
    // limiter chop + overrun burble (closed throttle at high revs, or sitting on the limiter)
    // limiter: a firm, rounded stutter (gain swings 1 ↔ ≈0.4 at 12–17 Hz), not an on/off gate
    this._set(CHOP, E.chopDepth.gain, limS * -0.31 * K.limiter, 0.012);
    // [pops] the overrun window: opened only by a hard lift at high revs that wins the car's roll (POP_POLICY)
    const PP = this._popP, pz = this._pz || (this._pz = { hi: -9, thr: 0, win: -9, cool: 0, shown: true });
    if (thr > 0.7) pz.hi = this._t;
    // back on the throttle: the overrun is over, so the window closes and the cooldown runs from here
    if (PP && thr > 0.3 && pz.win > this._t) { pz.win = this._t; pz.cool = this._t + PP.cool; }
    if (PP && thr < 0.1 && pz.thr >= 0.1 && this._t - pz.hi < 0.35 && rpm >= PP.minR * car.redline && this._t >= pz.cool) {
      if (this._rand() < PP.lift) { pz.win = this._t + PP.win * (0.7 + 0.6 * this._rand()); pz.cool = pz.win + PP.cool; pz.shown = false; }
      else pz.cool = this._t + 0.8;   // this lift stays quiet; a flutter of the pedal right after does not get a re-roll
    }
    pz.thr = thr;
    const popOpen = !!PP && this._t < pz.win && thr < 0.06, limPop = PP ? PP.lim : 0;
    const crkT = Math.max(popOpen ? sstep(0.3, 0.8, r01) * def.burble : 0, limS * 0.3 * limPop);
    this._crk += (crkT - this._crk) * Math.min(1, dt * (crkT > this._crk ? 14 : 3));
    this._set(CRK, E.crkG.gain, this.smpCore ? 0 : this._crk * 1.5 * K.crackle, 0.03);
    // recorded overrun crackle: single anti-lag reports fired at random, denser and louder the harder the overrun
    // [sfx] an open pipe's pops are louder and a little lower (no muffler to take the crack off): raw 1 = +4 dB, pitch x0.92
    if (this.smpCore && this._crk > 0.04 && PP && (popOpen || limS * limPop > 0.15)) { const P = (S && S.def.pop) || POP0, mk = car.mod ? (car.mod.crackle || 1) * (car.mod.pops || 1) : 1, rw = car.mod ? clamp(+car.mod.raw || 0, 0, 1) : 0, C = this._popC || POP_CHAR.four;
      // [snd2] clusters at the engine's own rate (C.rate, 0.59 keeps a six at the old shot count): a V8 fewer, deeper shots, a four or a rotary quicker chatter
      if (this._rand() < dt * PP.rate * C.rate * 0.59 * Math.min(1.2, this._crk) * clamp(0.55 + 0.45 * P[0] * mk, 0.5, 1.8)) {
        this._popCluster(this._t, (0.15 + 0.35 * this._rand()) * this._crk * (0.5 + 0.5 * P[0]) * K.crackle * K.pops * PP.lvl * (1 + 0.6 * rw), PP.bang + EXH.bang * (+(car.mod && car.mod.edge) || 0), P, rw); } }
    // [hit] grind loops: follow the sliding speed while the contact is reported; when it stops (no report for 0.1 s,
    // or the car below walking pace) a 0.12 s linear fade from wherever the level is — no click, nothing left looping
    this._impacts();
    if (this._sv && (this._sv.on || this._sv.lvl > 0)) this._scrapeTick(dt);   // [snd2] the grind voice
    this._set(CRK_R, E.crk.playbackRate, 0.75 + 0.7 * r01, 0.1);
    // turbo
    if (car.turbo) {
      const tb = def.turbo || TURBO;
      const boost = clamp(+s.boost || 0, 0, 1);
      if (!(this._boostHold - this._boostHold === 0)) this._boostHold = 0;   // [nf] Math.max(NaN, x) is NaN: never let the blow-off memory go non-finite
      const wf = tb.f0 + (tb.f1 - tb.f0) * Math.pow(boost, 0.7) + 500 * r01;
      this._set(TW_F, E.tw.frequency, wf, 0.06);
      this._set(TH_F, E.twBP.frequency, wf, 0.06);
      const fit = car.mod && (car.mod.turbo || car.mod.turboK) ? 1 : 0;   // [career] a fitted / bigger turbo is heard over the recording too (the recording is the stock engine); [sfx] at FIT_TW
      this._set(TW_G, E.twG.gain, boost * boost * (S ? 0.05 * FIT_TW * fit : 0.05) * tb.whistle * K.whistle * (0.45 + 0.55 * thr), 0.07);
      this._set(TH_G, E.thG.gain, Math.pow(boost, 1.5) * (S ? 0.03 * FIT_TW * fit : 0.03) * tb.hiss * K.whistle, 0.07);
      this._set(WG_G, E.wgG.gain, sstep(0.78, 1, boost) * thr * (0.4 + 0.6 * r01) * (S ? 0.2 * fit : 1.2) * tb.wg * K.wastegate, 0.05);   // [sfx] a fitted kit's wastegate is heard over the recording too
      // [sfx] a fitted turbo: the recorded compressor line is pitched onto the synthesized whistle (wf), so the two make one
      // whistle that rises with boost (a bigger turbo's lower f0/f1 brings both down; a swapped engine whistles at its donor's
      // pitch); stock cars keep their tuned spool pitch
      if (E.spool) { this._set(SPOOL_R, E.spool.playbackRate, fit || (car.mod && car.mod.swap) ? wf / SPOOL_HZ : 0.28 + 0.3 * Math.pow(boost, 0.7) + 0.05 * r01, 0.06); this._set(SPOOL_G, E.spoolG.gain, boost * boost * 0.12 * tb.whistle * (car.mod && car.mod.turbo ? KIT_SPOOL : 1) * K.whistle * (0.4 + 0.6 * thr), 0.07); }   // [sfx] a kit on an NA engine: nothing in its recording whistles, so the kit carries more
      if (boost > this._boostHold) this._boostHold = boost; else this._boostHold = Math.max(boost, this._boostHold - dt * 0.9);
      if (thr > 0.45 && boost > 0.3) this._bovArmed = true;
      else if (this._bovArmed && thr < 0.2) { this._bovArmed = false; if (this._boostHold > 0.25) this._blowoff(this._boostHold, r01); }
    } else if (!(def.scFit && def.blower === 'centri')) {   // [scwhine] a centrifugal blower drives these nodes itself
      this._set(TW_G, E.twG.gain, 0, 0.05);
      this._set(TH_G, E.thG.gain, 0, 0.05);
      this._set(WG_G, E.wgG.gain, 0, 0.05);
      if (E.spool) this._set(SPOOL_G, E.spoolG.gain, 0, 0.05);
    } else this._set(WG_G, E.wgG.gain, 0, 0.05);

    // ---- tires
    const v = Math.abs(+s.speed || 0); this._spd = v;
    const sl = s.slip;
    const fl = sl ? clamp(+sl[0] || 0, 0, 1) : 0, fr = sl ? clamp(+sl[1] || 0, 0, 1) : 0;
    const rl = sl ? clamp(+sl[2] || 0, 0, 1) : 0, rr = sl ? clamp(+sl[3] || 0, 0, 1) : 0;
    const sf = s.surfaces;
    let c0, c1, c2, c3;
    if (sf) { c0 = surfCode(sf[0]); c1 = surfCode(sf[1]); c2 = surfCode(sf[2]); c3 = surfCode(sf[3]); } else c0 = c1 = c2 = c3 = surfCode(s.surface);
    const cnt = this._cnt; cnt[0] = cnt[1] = cnt[2] = cnt[3] = cnt[4] = cnt[5] = 0; cnt[c0]++; cnt[c1]++; cnt[c2]++; cnt[c3]++;
    const tarF = ((c0 === 0 || c0 === 5 ? 1 : 0) + (c1 === 0 || c1 === 5 ? 1 : 0)) * 0.5;
    const tarR = ((c2 === 0 || c2 === 5 ? 1 : 0) + (c3 === 0 || c3 === 5 ? 1 : 0)) * 0.5;
    const tar = (tarF + tarR) * 0.5;
    const wet = s.wet == null ? env.wet : clamp(+s.wet || 0, 0, 1);
    const hb = s.handbrake == null ? 0 : clamp(+s.handbrake || 0, 0, 1);
    const fmax = fl > fr ? fl : fr, rmax = rl > rr ? rl : rr;
    // slide type per axle; without the fields, guess the obvious cases (power-on rear spin, handbrake lock)
    let spF = this._pair(s.spin, 0, 1), spR = this._pair(s.spin, 2, 3), lkF = this._pair(s.lock, 0, 1), lkR = this._pair(s.lock, 2, 3);
    if (spF < 0) spF = 0;
    if (spR < 0) spR = thr * clamp(rmax - fmax, 0, 1);
    if (lkF < 0) lkF = 0;
    if (lkR < 0) lkR = v > 2 ? hb * rmax : 0;
    this._axle(T.ax[0], AX0, fl, fr, v, tarF, 1.17, spF, lkF, wet);
    this._axle(T.ax[1], AX1, rl, rr, v, tarR, 1.0, spR, lkR, wet);

    const vr = clamp(v / 45, 0, 1.3), vf = clamp(v / 14, 0, 1), sy = this.smpCore ? 0.3 : 1;   // synthetic beds nearly off under recordings
    this._set(ROAD_F, T.roadBP.frequency, 110 + 3.5 * Math.min(v, 70), 0.15);
    this._set(ROAD_G, T.roadG.gain, Math.pow(vr, 1.3) * (0.2 + 0.22 * tar) * env.road * K.road * sy, 0.12);
    this._set(WIND_F, T.windBP.frequency, 420 + 20 * Math.min(v, 80), 0.15);
    this._set(WIND_G, T.windG.gain, vr * vr * 0.11 * (1 - 0.25 * inside) * env.wind * K.wind * sy, 0.15);
    // wet tarmac: spray grows with speed, more when the tires are sliding through it
    const savg = (fl + fr + rl + rr) * 0.25;
    this._set(SPRAY_G, T.sprayG.gain, wet * tar * (Math.pow(clamp(v / 32, 0, 1.2), 1.6) * 0.12 + savg * vf * 0.09) * K.spray * sy, 0.1);
    if (T.waterG) {   // [water] puddles: wash + slosh with the water and the speed, a hiss at speed, a slap on the way in
      const wl = this._water || 0, wv = clamp((this._waterV || 0) / 25, 0, 1.3), c = this._wc || (this._wc = new Float32Array([UNSET, UNSET]));
      const slap = this._waterIn || 0; this._waterIn = 0;
      const WT = 0.29;   // [pud3] a touch louder (0.22 -> 0.29, +2.4 dB)
      //   // [mix] the user: driving through water "a LOT quieter" (about -13 dB on the wash, hiss and slap)
      this._setp(c, 0, T.waterG.gain, (wl * (0.3 + 0.5 * wv) + slap * 0.55) * K.spray * WT, slap ? 0.012 : 0.07);
      this._setp(c, 1, T.waterH.gain, wl * wv * wv * 0.28 * K.spray * WT, 0.08);
    }
    // kerb rumble: wheels on the ridges, pitch from ground speed
    const nk = cnt[5];
    if (nk) {
      this._set(KERB_F, T.kerbOsc.frequency, clamp(v / K.kerbPitch, 6, 170), 0.04);
      this._set(KERB_P, T.kerbPan.pan, clamp(((c1 === 5 ? 1 : 0) + (c3 === 5 ? 1 : 0) - (c0 === 5 ? 1 : 0) - (c2 === 5 ? 1 : 0)) / nk, -1, 1) * 0.6, 0.06);
    }
    this._set(KERB_G, T.kerbG.gain, nk ? (0.45 + 0.18 * nk) * clamp(v / 9, 0, 1) * (0.7 + 0.3 * vr) * 0.38 * K.kerb * (this.smpCore ? 0.45 : 1) : 0, 0.035);
    // loose ground: the commonest loose surface under the wheels sets the voice, the share of wheels on it the level
    let surf = 0, on = 0;
    for (let k = 1; k <= 4; k++) if (cnt[k] > on) { on = cnt[k]; surf = k; }
    if (surf) {
      const S = SURF[surf], smax = Math.max(fl, fr, rl, rr), share = 0.4 + 0.15 * on;
      const slide = 0.6 * smax + 0.4 * savg;
      const amt = (S[5] * clamp(v / 22, 0, 1) + slide * (0.4 + 0.6 * vf)) * share * K.loose;
      this._set(OFF_F, T.offBP.frequency, S[0] * (0.8 + 0.5 * vf), 0.08);
      this._set(OFF_Q, T.offBP.Q, S[1], 0.08);
      this._set(OFF_R, T.grain.playbackRate, (0.55 + Math.min(v, 40) / 28 + 0.3 * slide) * S[6], 0.1);
      this._set(OFF_G, T.offG.gain, amt * S[2] * (T.recGrain ? 2 : 1.5), 0.06);
      this._set(OFFH_F, T.offHBP.frequency, S[3] * (0.8 + 0.4 * vf), 0.08);
      this._set(OFFH_G, T.offHG.gain, amt * S[4] * 0.3, 0.06);
      this._set(PING_R, T.ping.playbackRate, 0.5 + Math.min(v, 40) / 22 + 0.6 * slide, 0.1);
      this._set(PING_G, T.pingG.gain, surf === 2 ? (clamp(v / 18, 0, 1) * 0.5 + slide * 0.6) * share * 0.16 * K.loose : 0, 0.06);
    } else {
      this._set(OFF_G, T.offG.gain, 0, 0.07);
      this._set(OFFH_G, T.offHG.gain, 0, 0.07);
      this._set(PING_G, T.pingG.gain, 0, 0.07);
    }

    // ---- map acoustics
    // walls: one distance per side when the game sends them (left wall → left echo, right wall → right echo),
    // otherwise a single wallDist/enclosure or the map defaults
    let enc, tauL, tauR, gL = 1, gR = 1, encS = -1;
    if (s.wallDistL != null || s.wallDistR != null) {
      const dL = s.wallDistL > 0 ? +s.wallDistL : 1e3, dR = s.wallDistR > 0 ? +s.wallDistR : 1e3;
      const eL = clamp(1 - dL / 70, 0, 1), eR = clamp(1 - dR / 70, 0, 1);
      tauL = clamp(2 * dL / 343, 0.024, 0.7); tauR = clamp(2 * dR / 343, 0.024, 0.7);
      gL = eL * 1.4; gR = eR * 1.4; encS = 0.7 * (eL > eR ? eL : eR);   // one wall is enough for an echo, a trench needs two
      enc = s.enclosure == null ? Math.sqrt(eL * eR) * (dL + dR < 60 ? 1 : 0.6) : clamp(+s.enclosure || 0, 0, 1);
    } else {
      enc = s.enclosure == null ? env.enc : clamp(+s.enclosure || 0, 0, 1);
      tauL = clamp(2 * (s.wallDist > 0 ? +s.wallDist : env.wall) / 343, 0.024, 0.7); tauR = tauL * 1.43 + 0.011;
    }
    this._set(SLAP_T1, this.slap[0].dl.delayTime, tauL, 0.3);
    this._set(SLAP_T2, this.slap[1].dl.delayTime, tauR, 0.3);
    this._set(SLAP_GL, this.slap[0].g.gain, gL, 0.2);
    this._set(SLAP_GR, this.slap[1].g.gain, gR, 0.2);
    this._set(SLAP_G, this.slapSend.gain, env.slap * (0.2 + 0.8 * (encS > enc ? encS : enc)) * K.slap * (this.smpCore ? 0.6 : 1), 0.15);
    this._set(REV_G, this.revWorld.gain, (env.rev * (0.4 + 0.6 * enc) + 0.1 * enc * enc * (env.slap > 0 ? 1 : 0.4)) * K.reverb, 0.15);
    this._set(BOOM, this.envBoom.gain, 8 * enc * Math.sqrt(enc) * env.boom * K.boom, 0.15);
    const B = this.bed;
    if (B) {
      if (B.river) this._set(BED_RIVER, B.river.gain, (s.water == null ? env.water : clamp(+s.water || 0, 0, 1)), 0.3);
      if (B.rain) this._set(BED_RAIN, B.rain.gain, env.rain * (1 - 0.3 * inside), 0.3);
    }
    this._set(BED_LIVE, this.bedLive.gain, this._garage ? 0 : K.ambience, 0.25);
    // [music] drive slot: the music gives the engine ~2 dB on throttle at high revs, back up on lift
    if (this.musicDrive) this._set(MUS_DRV, this.musicDrive.gain, this._mSlot === 'drive' ? 1 - 0.1 * thr * (0.4 + 0.6 * Math.min(1, r01)) : 1, 0.35);   // [mix] at most -0.9 dB (was -2)

    // ---- camera
    this._set(IN_LP, this.insideLP.frequency, inside ? Math.min(3400, env.lp) : env.lp, 0.09);
    this._set(IN_ENG, this.insideEng.gain, inside ? 1.3 : 1, 0.09);
    this._set(IN_TIRE, this.insideTire.gain, inside ? 0.55 : 1, 0.09);

    // ---- cabin controls: lever and clutch edges
    if (s.handbrake != null) {
      if (hb > 0.5 && !this._hbOn) { this._hbOn = true; this.play('handbrake'); }
      else if (hb < 0.2 && this._hbOn) { this._hbOn = false; this.play('handbrakeOff'); }
    }
    if (s.clutch != null) { const c = !!s.clutch; if (c && !this._clutch) this.play('clutch'); this._clutch = c; }
  }

  // One axle. The same slip sounds different by cause:
  //   lateral scrub — the classic two-note howl;  wheelspin — higher, hissier, less tone;
  //   lock-up — lower, strongly tonal, shuddering.  Wet tarmac takes most of the squeal and gives hiss back.
  _axle(X, base, l, r, v, tar, pitch, spin, lock, wet) {
    const K = this.tune;
    const hi = l > r ? l : r, slip = 0.7 * hi + 0.15 * (l + r);
    const vf = clamp(v / 14, 0, 1), vc = v < 45 ? v : 45;
    const sp = spin * slip, lk = lock * (slip > 0.25 ? 1 : slip * 4);
    const grip = 1 - 0.65 * wet;
    const scrub = tar * Math.sqrt(slip < 0.4 ? slip * 2.5 : 1) * (0.3 + 0.7 * vf) * (0.6 + 0.4 * slip) * (1 + 0.8 * sp - 0.4 * lk + 0.6 * wet);
    const squeal = tar * sstep(0.16, 0.6, slip) * (0.38 + 0.62 * vf) * (1 - 0.3 * sstep(0.85, 1, slip)) * (1 - 0.4 * sp) * grip;
    const f = (540 + 300 * slip + 8.5 * vc) * pitch * (1 + 0.28 * sp - 0.3 * lk) * (1 - 0.1 * wet);
    this._set(base + A_SCR_F, X.scrBP.frequency, (650 + 950 * slip + 14 * vc) * (1 + 0.5 * sp), 0.07);
    this._set(base + A_SCR_G, X.scrG.gain, scrub * 0.3 * K.scrub, 0.05);
    if (X.rec) {   // recorded loops: cornering squeal / burnout / locked-wheel skid, pitched a little with slip and speed
      const rate = (0.8 + 0.28 * slip + 0.005 * vc) * (1 + 0.15 * sp - 0.18 * lk) * (1 - 0.08 * wet), top = sp > lk ? sp : lk;
      this._set(base + A_SQ_F1, X.rec[0].src.playbackRate, rate, 0.09);
      this._set(base + A_SQ_F2, X.rec[1].src.playbackRate, rate, 0.09);
      this._set(base + A_SQ_O, X.rec[2].src.playbackRate, rate * 0.9, 0.09);
      this._set(base + A_OSC_G, X.rec[0].g.gain, 1 - 0.85 * top, 0.06);
      this._set(base + A_JUD, X.rec[1].g.gain, sp, 0.06);
      this._set(base + A_SQ_G, X.sqG.gain, squeal * 0.85 * K.squeal, 0.06);
      this._set(base + A_PAN, X.pan.pan, clamp((r - l) * 0.9 * this._side, -0.75, 0.75), 0.08);
      if (lk !== X._lk && lk - lk === 0) { X._lk = lk; X.rec[2].g.gain.setTargetAtTime(lk, this._t, 0.06); }   // [nf] (NaN !== NaN would re-send it every frame)
      this._set(base + A_SCR_F, X.scrBP.frequency, (650 + 950 * slip + 14 * vc) * (1 + 0.5 * sp), 0.07);
      this._set(base + A_SCR_G, X.scrG.gain, scrub * 0.05 * K.scrub, 0.05);
      return;
    }
    this._set(base + A_SQ_F1, X.bp1.frequency, f, 0.09);
    this._set(base + A_SQ_F2, X.bp2.frequency, f * 1.485, 0.09);
    this._set(base + A_SQ_O, X.osc.frequency, f, 0.09);
    this._set(base + A_SQ_G, X.sqG.gain, squeal * 0.2 * K.squeal, 0.06);
    this._set(base + A_PAN, X.pan.pan, clamp((r - l) * 0.7, -0.6, 0.6), 0.08);
    this._set(base + A_OSC_G, X.oscG.gain, 0.22 * (1 - 0.6 * sp + 2.4 * lk), 0.06);
    this._set(base + A_JUD, X.judG.gain, 0.45 * lk, 0.06);
  }

  // ---------------------------------------------------------------- one-shots
  _wake() {
    if (this.offline || !this.ctx) return;
    if (this.ctx.state === 'suspended' && !this._paused) { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); }
  }

  _env(g, t, a, d, peak) {
    if (!(peak - peak === 0) || peak <= 0) peak = 1e-4; if (!(a - a === 0)) a = 0.002; if (!(d - d === 0)) d = 0.05;   // [nf]
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(peak * 0.001, t + a + d);
    g.gain.linearRampToValueAtTime(0, t + a + d + 0.012);
  }
  _send(node, amt, bus) { if (amt > 0) { const s = this._gain(amt, bus && bus._ui ? this.uiFx : bus && bus._rv ? bus._rv : this.reverb); node.connect(s); } }
  // a bus for one event: level trim and, for things that happen on one side of the car, a pan
  _group(to, level, pan) {
    const g = this._gain(level, null);
    if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1) * 0.8; g.connect(p); p.connect(to); } else g.connect(to);
    return g;
  }
  // [snd2] pan of a positional event without building a new options object: o.pos against the camera, else o.pan
  _panOf(o) {
    if (!o) return 0;
    if (o.pos && this._hasCam) { const dx = o.pos.x - this._cx, dy = o.pos.y - this._cy, dz = o.pos.z - this._cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; return clamp((dx * this._rx + dy * this._ry + dz * this._rz) / d * 1.6, -1, 1) || 0; }
    return clamp(+o.pan || 0, -1, 1);
  }
  // push the world down briefly so a scoring stinger reads; depth in dB, hold in seconds
  _duck(db, hold) {
    const k = this.tune.duck; if (!(k > 0)) return;
    const g = this.worldDuck.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(Math.pow(10, -db * k / 20), t, 0.018); g.setTargetAtTime(1, t + hold, 0.14);
  }

  /** pitched voice: f0 → f1 glide, attack a, decay d */
  _tone(bus, t, f0, f1, type, a, d, peak, rev) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = type;
    if (!(f0 - f0 === 0)) f0 = 440; if (!(f1 - f1 === 0)) f1 = 0;   // [nf]
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    const g = ctx.createGain(); this._env(g, t, a, d, peak);
    o.connect(g); g.connect(bus); if (rev) this._send(g, rev, bus);
    o.start(t); o.stop(t + a + d + 0.03);
    return g;
  }

  /** filtered noise voice (buf: white noise by default, or the grain/crackle buffer) */
  _noise(bus, t, type, f0, f1, q, a, d, peak, rev, buf) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = buf || this.noiseBuf; s.loop = true;
    if (!(f0 - f0 === 0)) f0 = 1000; if (!(f1 - f1 === 0)) f1 = 0;   // [nf]
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    const g = ctx.createGain(); this._env(g, t, a, d, peak);
    s.connect(fl); fl.connect(g); g.connect(bus); if (rev) this._send(g, rev, bus);
    s.start(t, this._rand() * (s.buffer.duration - 0.1)); s.stop(t + a + d + 0.03);
    return g;
  }
  // struck-object modes: narrow noise resonances that ring for `ring` seconds, each a little detuned per hit
  _modes(bus, t, modes, q, ring, peak, rev) {
    const R = this._rand;
    for (let i = 0; i < modes.length; i++) {
      const f = modes[i] * (0.9 + 0.2 * R());
      this._noise(bus, t + 0.002 * i, 'bandpass', f, f * 0.985, q, 0.002, ring * (0.6 + 0.6 * R()), peak / (1 + i * 0.3), rev);
    }
  }

  // second half of a gear change. dir +1: the next gear takes up with a thump and a surge; −1: rev-match blip and a
  // burst of overrun burble; 0 (could not tell): a small neutral take-up
  /**
   * [pops] may the game show an exhaust pop (flame + bang) now? 'shift': an upshift near the redline, by the car's odds and
   * cooldown; 'lift': once per overrun window that a hard lift opened (the flame goes with the pops you hear).
   */
  popAllow(kind) {
    const PP = this._popP, pz = this._pz; if (!PP || !pz || this.car.engine === 'electric') return false;
    if (kind === 'shift') { if (this._t < pz.cool || this._rand() >= PP.up) return false; pz.cool = this._t + PP.cool; return true; }
    if (this._t < pz.win && !pz.shown) { pz.shown = true; return this._rand() < 0.35 + 0.65 * (PP.up / 0.6); }
    return false;
  }
  _shiftTail(dir) {
    this._shT = -1;
    const ks = this.tune.shift; if (!(ks > 0) || this._paused) return;
    const E = this.eng, t = this.ctx.currentTime + 0.002, at = Math.max(t, this._shEnd || t), g = E.shiftCut.gain;
    if (E.smp) { const gs = E.smp.cut.gain; gs.setTargetAtTime(dir < 0 ? 1.4 : dir > 0 ? 1.32 : 1.1, at, 0.02); gs.setTargetAtTime(1, at + 0.11, 0.07); }
    if (this.smpCore) {   // no synthetic thump over a recorded engine: a downshift just lets the overrun crackle loose
      const P = (E.smp && E.smp.def.pop) || POP0, R = this._rand, kp = ks * this.tune.pops, hot = this._rpm > this.car.redline * 0.6;
      // [pops] a downshift blip may crackle (the car's odds, outside the cooldown); the upshift bang is the game's
      // (popAllow('shift')), so one gear change never bangs twice
      const PP = this._popP, pz = this._pz;
      if (dir < 0 && PP && pz && this._t >= pz.cool && R() < PP.down) { pz.win = this._t + 0.3 * PP.win + 0.15; pz.cool = pz.win + 0.5 * PP.cool; pz.shown = true;
        this._popCluster(at + 0.03, 0.55 * kp * PP.lvl, 0, P, this.car.mod ? clamp(+this.car.mod.raw || 0, 0, 1) : 0); }   // [snd2]
      void hot;
      return;
    }
    const b = this._group(E.out, Math.min(1.4, ks), 0);
    if (dir < 0) {
      g.setTargetAtTime(1.4, at, 0.018); g.setTargetAtTime(1, at + 0.13, 0.08);
      this._noise(b, at, 'bandpass', 620, 330, 1.1, 0.004, 0.1, 0.5, 0.1);
      this._tone(b, at, 150, 80, 'sine', 0.004, 0.09, 0.22, 0);
      this._crk = Math.max(this._crk, 0.55 * this.def.burble);
    } else {
      g.setTargetAtTime(dir > 0 ? 1.32 : 1.1, at, 0.02); g.setTargetAtTime(1, at + 0.1, 0.07);
      this._tone(b, at, 118, 58, 'sine', 0.005, 0.1, dir > 0 ? 0.32 : 0.2, 0);
      this._noise(b, at, 'lowpass', 520, 190, 0.7, 0.004, 0.08, dir > 0 ? 0.4 : 0.25, 0.08);
      if (dir > 0 && this.car.turbo && this._boostHold > 0.4) this._noise(b, t, 'bandpass', 2600, 1300, 1.4, 0.004, 0.07, 0.1 * (this.def.turbo || TURBO).bov * this.tune.blowoff, 0.05);
    }
  }

  _blowoff(k, r01) {
    const ctx = this.ctx, t = ctx.currentTime, E = this.eng, R = this._rand, tb = this.def.turbo || TURBO;
    const lvl = tb.bov * this.tune.blowoff; if (!(lvl > 0)) return;
    if (this.smpCore) {
      // [sfx] a fitted turbo (kit / hybrid / big single) also surges on the lift: a recorded compressor-surge flutter, its
      // chatter firmed into a "stu-tu-tu" by a chop falling from ~22 to ~11 Hz. The more readily the build flutters, the more of the
      // lift is flutter and the less a vented "pssh". Stock turbo cars keep their blow-off only.
      const m = this.car.mod, fl = m && (m.turbo || m.turboK) && this.buf.flutter_01 ? Math.pow(clamp(tb.flutter, 0, 1), 2) : 0;
      this._one('blowoff', E.out, clamp(0.28 * k * lvl * (1 - 0.5 * fl), 0, 0.8), 0.9 + 0.25 * R() + 0.15 * r01, 0.1, t);
      if (fl > 0.05) {
        const bus = ctx.createGain(), d = 0.75 * fl, dur = 0.35 + 0.35 * k; bus.gain.value = 1 - 0.5 * d; bus.connect(E.out);
        const lfo = ctx.createOscillator(); lfo.type = 'sawtooth';
        lfo.frequency.setValueAtTime(19 + 6 * R(), t); lfo.frequency.exponentialRampToValueAtTime(10 + 2 * R(), t + dur);
        const dep = ctx.createGain(); dep.gain.value = -0.5 * d; lfo.connect(dep); dep.connect(bus.gain); lfo.start(t); lfo.stop(t + dur + 0.5);
        // a bigger compressor (lower whistle) surges lower and slower
        this._one('flutter', bus, clamp(FLUTTER_LVL * k * fl * Math.sqrt(lvl) * this.tune.blowoff, 0, 0.8), (0.85 + 0.2 * R()) * Math.pow(tb.f0 / 1900, 0.35), 0.1, t);
      }
      return;
    }
    // vented "pssh" at high boost/revs, compressor-surge flutter ("stu-tu-tu") when the turbo is caught lower down
    const flutter = clamp((1.25 - k - 0.4 * r01) * (0.4 + tb.flutter), 0, 1), dur = 0.22 + 0.3 * k + 0.12 * (tb.bov - 1);
    const out = ctx.createGain(); out.gain.value = 1; out.connect(E.out);
    this._noise(out, t, 'bandpass', 3000 + 1500 * R(), 900, 1.1, 0.008, dur, 0.5 * k * lvl, 0.12);
    this._noise(out, t, 'highpass', 5000, 3500, 0.5, 0.004, dur * 0.6, 0.1 * k * lvl, 0);
    if (flutter > 0.05) {
      const lfo = ctx.createOscillator(); lfo.type = 'sawtooth';
      lfo.frequency.setValueAtTime(30 + 8 * R(), t); lfo.frequency.exponentialRampToValueAtTime(11, t + dur);
      const depth = ctx.createGain(); depth.gain.value = -0.45 * flutter; lfo.connect(depth); depth.connect(out.gain);
      out.gain.value = 1 - 0.45 * flutter;
      lfo.start(t); lfo.stop(t + dur + 0.1);
    }
  }

  /**
   * @param {string} name
   *   car:     'shift' (or 'shiftUp' / 'shiftDown') | 'pop' | 'backfire' | 'clutch' | 'handbrake' | 'handbrakeOff'
   *   impacts: 'crash' | 'scrape' | 'cone' | 'tirewall'
   *   interface / scoring: 'ui' | 'uiSelect' | 'uiBack' | 'count' | 'go' | 'bank' | 'combo' | 'fail'
   * @param {{ intensity?: number, dir?: number, wall?: string, slide?: number, pan?: number, mult?: number }} [o]
   *   [snd2] wall: 'guardrail' | 'concrete' (or 'circuit') | 'metal' / 'steel' | 'tire' / 'tires' | 'rock' | 'plastic' | 'bollard' |
   *   'wood' | 'car' (IMPACT_MAT / SCRAPE_MAT); slide: m/s along the wall for 'scrape' (the grind's pitch; default the car's speed)
   *   dir: +1 upshift / −1 downshift for 'shift' (without it the direction is read from what the revs do next);
   *   intensity 0..1 (default ≈ 0.75); wall chooses the crash/scrape material; pan −1 (left) … 1 (right) for impacts;
   *   'combo' steps its pitch by `mult` (1, 2, 3 …), or by intensity read as mult / 8 when that is all it gets
   */
  play(name, o) {
    if (!this.ready) return;
    const ctx = this.ctx;
    let dir = o && o.dir ? (o.dir > 0 ? 1 : -1) : 0;
    if (name === 'shiftUp') { name = 'shift'; dir = 1; } else if (name === 'shiftDown') { name = 'shift'; dir = -1; }
    const world = WORLD_SHOTS[name] === 1;
    if (world && this._paused) return;
    if (this.car.engine === 'electric' && (name === 'pop' || name === 'backfire' || name === 'shift' || name === 'clutch')) return;   // [ev] no exhaust, no gearbox: N e-shift's jolts stay silent
    if (!this.offline && ctx.state !== 'running') {
      // a UI sound while the context sleeps: wake it, and put it back to sleep later if the game is still paused
      const p = ctx.resume(); if (p && p.catch) p.catch(() => {});
      if (this._paused) { clearTimeout(this._sleepT); this._sleepT = setTimeout(() => { if (this._paused && ctx.state === 'running' && !this._musicOn()) ctx.suspend(); }, 15000); }
    }
    const t = ctx.currentTime + 0.002, R = this._rand, K = this.tune;
    // [hit] the game reports wall contact every frame it happens (crash above a hard dv, scrape below). Only a NEW impact
    // makes a crash: the first report after 0.3 s without contact, or a hit clearly harder than the contact that is
    // already going on (a second corner striking, a bounce back in), at most one per 0.3 s. Everything else is the same
    // contact continuing: it grinds only while the car is actually moving along the wall, scaled by that speed, and the
    // grind loop fades out (update) as soon as the reports stop or the car stops. A car resting against a wall is silent.
    if (name === 'crash' || name === 'scrape') {
      const C = this._hit || (this._hit = { last: -1, lvl: 0, crashT: -1 }), kin = o && typeof o.intensity === 'number' && isFinite(o.intensity) ? clamp(o.intensity, 0, 1.5) : 0.75;
      const since = t - C.last, fresh = C.last < 0 || since > 0.3, lvl = fresh ? 0 : C.lvl * Math.exp(-since / 0.25);
      C.last = t; C.lvl = Math.max(lvl, kin);
      if (name === 'crash') {
        if ((fresh || kin > lvl * 1.7 + 0.15) && t - C.crashT > 0.3) { C.crashT = t; this._musicHit(kin); }
        else name = 'scrape';
      }
      if (name === 'scrape') {   // [snd2] the contact continuing: the grind voice (no allocation per report: this runs every frame of a slide)
        if ((this._spd || 0) < 1.5) return;
        let w = o && o.wall ? String(o.wall) : ''; if (WALL_MAT[w]) w = WALL_MAT[w];
        this._scrape(w, Math.min(kin, 0.8), this._panOf(o), o && typeof o.slide === 'number' && isFinite(o.slide) ? Math.abs(o.slide) : -1);
        return;
      }
    }
    const gap = MIN_GAP[name];
    if (gap && this._last[name] !== undefined && t - this._last[name] < gap) return;
    this._last[name] = t;
    // where it happened: o.pos (world) against the camera gives the pan; an explicit o.pan still works
    if (o && o.pos && this._hasCam) {
      const dx = o.pos.x - this._cx, dy = o.pos.y - this._cy, dz = o.pos.z - this._cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      o = { intensity: o.intensity, wall: o.wall, dir: o.dir, mult: o.mult, pan: clamp((dx * this._rx + dy * this._ry + dz * this._rz) / d * 1.6, -1, 1) };
    }
    const raw = o && typeof o.intensity === 'number' && isFinite(o.intensity) ? o.intensity : NaN;
    const k = isNaN(raw) ? 0.75 : clamp(raw, 0.05, 1.5);
    const E = this.eng;
    let wall = o && o.wall ? String(o.wall) : '';
    if (name === 'tirewall') { name = 'crash'; wall = 'tire'; }
    if (WALL_MAT[wall]) wall = WALL_MAT[wall];   // [snd2] game names → materials
    if (this.smpCore && this._playRec(name, k, wall, o, t)) return;

    switch (name) {
      case 'shift': {   // torque gap, selector, dogs — then _shiftTail() brings the power back (up) or blips (down)
        const ks = k * K.shift / 0.75; if (!(ks > 0)) break;
        const kind = SHIFT_KIND[likeId(this.car)] || 'h', [cut, dep, atk] = SHIFT_FEEL[kind];   // [audit] the car's own gearbox
        const g = E.shiftCut.gain, ga = E.auxCut.gain;
        g.cancelScheduledValues(t); g.setTargetAtTime(dep, t, atk); g.setTargetAtTime(1, t + cut, 0.025);
        ga.cancelScheduledValues(t); ga.setTargetAtTime(Math.max(0.3, dep), t, 0.01); ga.setTargetAtTime(1, t + cut, 0.04);
        if (E.smp) { const gs = E.smp.cut.gain; gs.cancelScheduledValues(t); gs.setTargetAtTime(dep, t, atk); gs.setTargetAtTime(1, t + cut, 0.025); }
        if (kind !== 'h') {   // no lever, no clutch: a sequential's dogs click; the clutch boxes are silent
          if (kind === 'seq' && this.smpCore) this._one('shift', E.out, 0.28 * Math.min(1.4, ks), 1.35 + 0.15 * R(), 0.02, t);
          this._shEnd = t + cut;
          if (dir) this._shiftTail(dir); else { this._shT = t; this._shRpm = this._rpm || this.car.idle; }
          break;
        }
        if (this.smpCore) {   // recorded lever and driveline
          this._one('shift', E.out, 0.5 * Math.min(1.4, ks), 0.92 + 0.16 * R(), 0.03, t);
          this._one('clunk', E.out, 0.22 * Math.min(1.4, ks), 1.1 + 0.2 * R(), 0.03, t + 0.06);
          this._shEnd = t + cut;
          if (dir) this._shiftTail(dir); else { this._shT = t; this._shRpm = this._rpm || this.car.idle; }
          break;
        }
        // everything sits below ~2.5 kHz so it reads as metal moving, not as a click
        const b = this._group(E.out, Math.min(1.4, ks), 0);
        this._noise(b, t + 0.006, 'bandpass', 1150, 800, 3, 0.0015, 0.018, 0.6, 0.03);
        this._noise(b, t + 0.05, 'bandpass', 460, 300, 2.4, 0.002, 0.05, 1.1, 0.06);
        this._tone(b, t + 0.05, 165, 95, 'sine', 0.003, 0.055, 0.3, 0);
        this._shEnd = t + cut;
        if (dir) this._shiftTail(dir); else { this._shT = t; this._shRpm = this._rpm || this.car.idle; }
        break;
      }
      case 'clutch': {  // clutch kick: the driveline snapping tight
        const b = this._group(E.out, 1, 0);
        this._tone(b, t, 96, 48, 'sine', 0.004, 0.09, 0.3 * k, 0);
        this._noise(b, t, 'bandpass', 520, 320, 2, 0.002, 0.045, 0.7 * k, 0.05);
        this._noise(b, t + 0.004, 'bandpass', 1500, 1000, 1.6, 0.001, 0.02, 0.35 * k, 0.05);
        break;
      }
      case 'pop':
      case 'backfire': { // afterfire: sharp crack over a short pressure thump, sometimes a ragged tail; backfire adds the boom
        const big = name === 'backfire', kk = (big ? Math.max(k, 0.8) * 1.25 : k) * K.pops;
        if (!(kk > 0)) break;
        const f = (big ? 800 : 1000) + 900 * R();
        this._noise(E.out, t, 'bandpass', f * 1.9, f * 0.55, 0.8, 0.0012, 0.06 + 0.06 * k, 0.9 * kk, 0.3);
        this._noise(E.out, t, 'highpass', 4200, 2600, 0.5, 0.0008, 0.018, 0.28 * kk, 0.1);
        this._tone(E.out, t, 165 + 40 * R(), 52, 'sine', 0.002, 0.085 + 0.04 * k, 0.42 * kk, 0.1);
        if (big) { this._tone(E.out, t, 110, 38, 'sine', 0.003, 0.22, 0.5 * kk, 0.2); this._noise(E.out, t, 'lowpass', 900, 160, 0.7, 0.003, 0.2, 0.5 * kk, 0.35); }
        if (k > 0.55 || big) {
          const n = 1 + (R() * 2.5 * k | 0) + (big ? 2 : 0);
          for (let i = 0; i < n; i++) this._noise(E.out, t + 0.035 + 0.05 * i + 0.03 * R(), 'bandpass', f * (1.1 + R()), f * 0.6, 1, 0.001, 0.04, 0.3 * kk * (0.5 + 0.5 * R()), 0.2);
        }
        break;
      }
      case 'handbrake': { // lever ratchet, then the shoes biting
        const b = this._group(this.worldSfx, 0.55 * (isNaN(raw) ? 1 : 0.5 + 0.5 * k), 0);
        let tt = t;
        for (let i = 0; i < 5; i++) {
          this._noise(b, tt, 'bandpass', 2500 + 500 * R(), 1900, 4, 0.0006, 0.007, 0.5, 0);
          this._tone(b, tt, 1350 + 140 * i, 1100, 'triangle', 0.0006, 0.009, 0.1, 0);
          tt += 0.017 + 0.006 * i;
        }
        this._tone(b, tt, 190, 120, 'sine', 0.002, 0.05, 0.28, 0.05);
        this._noise(b, tt, 'bandpass', 900, 600, 2, 0.001, 0.03, 0.5, 0.05);
        break;
      }
      case 'handbrakeOff': {
        const b = this._group(this.worldSfx, 0.45, 0);
        this._noise(b, t, 'bandpass', 2200, 1600, 3, 0.0006, 0.01, 0.55, 0);
        this._tone(b, t, 240, 170, 'sine', 0.002, 0.035, 0.16, 0);
        this._noise(b, t + 0.01, 'highpass', 3500, 2500, 0.5, 0.01, 0.07, 0.035, 0);
        break;
      }
      case 'crash': {
        const kk = k * K.impacts; if (!(kk > 0)) break;
        const b = this._impact(o && o.pan, k);
        if (wall === 'tire') {            // tire wall: a deep rubbery thump, the stack shuffling, no metal at all
          this._tone(b, t, 78, 40, 'sine', 0.008, 0.3, 0.8 * kk, 0.05);
          this._noise(b, t, 'lowpass', 520, 110, 0.7, 0.006, 0.22, 0.8 * kk, 0.15);
          this._noise(b, t, 'bandpass', 300, 180, 1.5, 0.006, 0.12, 0.7 * kk, 0.1);
          this._noise(b, t, 'bandpass', 720, 420, 1.2, 0.004, 0.07, 0.9 * kk, 0.1);   // the slap that small speakers can carry
          for (let i = 0; i < 3; i++) { const dt = 0.08 + 0.09 * i + 0.05 * R(); this._tone(b, t + dt, 95 - 12 * i, 55, 'sine', 0.006, 0.12, 0.3 * kk / (1 + i), 0.05); this._noise(b, t + dt, 'lowpass', 380, 140, 0.7, 0.005, 0.08, 0.25 * kk / (1 + i), 0.1); }
        } else if (wall === 'concrete') { // concrete: hard dead thud, crunch and grit — nothing rings
          this._tone(b, t, 88, 34, 'sine', 0.002, 0.3, 0.75 * kk, 0.1);
          this._noise(b, t, 'lowpass', 2600, 150, 0.7, 0.0015, 0.42, 0.85 * kk, 0.3);
          this._noise(b, t, 'bandpass', 950, 500, 1.1, 0.001, 0.07, 0.9 * kk, 0.3);
          this._noise(b, t, 'bandpass', 1300, 500, 0.6, 0.002, 0.36, 1.2 * kk, 0.3, this.grainBuf);
          const bits = 4 + (k * 6 | 0);
          for (let i = 0; i < bits; i++) { const dt = 0.08 + 0.6 * R() * R() + 0.04 * i, f = 1500 + 2500 * R(); this._noise(b, t + dt, 'bandpass', f, f * 0.7, 2.5, 0.001, 0.025 + 0.03 * R(), 0.45 * kk * Math.max(0.06, 1 - dt), 0.2, this.grainBuf); }
        } else {                          // guardrail (default): thud, crumple, ringing beam and rattling posts; steel: a struck plate
          const steel = wall === 'steel';
          this._tone(b, t, steel ? 82 : 96, 33, 'sine', 0.003, 0.42, 0.65 * kk, 0.1);
          this._noise(b, t, 'lowpass', 3200, 140, 0.7, 0.002, 0.6, 0.75 * kk, 0.35);
          this._noise(b, t, 'bandpass', 1500, 600, 0.6, 0.002, 0.3, (steel ? 0.5 : 1.0) * kk, 0.3, this.grainBuf);
          if (steel) this._modes(b, t, [142, 371, 683, 1102, 1670, 2390], 60, 0.9, 9 * kk, 0.4);
          else {
            const rattle = this._gain(0.55, b); rattle._rv = b._rv; const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.setValueAtTime(34 + 10 * R(), t); lfo.frequency.exponentialRampToValueAtTime(15, t + 0.6);
            lfo.connect(this._gain(0.45, rattle.gain)); lfo.start(t); lfo.stop(t + 0.75);
            this._modes(rattle, t, [287, 643, 1132, 1748, 2590], 34, 0.36, 7 * kk, 0.3);
          }
          const bits = (steel ? 2 : 5) + (k * 6 | 0);
          for (let i = 0; i < bits; i++) {
            const dt = 0.1 + 0.8 * R() * R() + 0.05 * i, f = 2400 + 4200 * R();
            this._noise(b, t + dt, 'bandpass', f, f * 0.8, 7, 0.001, 0.03 + 0.05 * R(), 0.5 * kk * Math.max(0.06, 1 - dt * 0.7), 0.25);
          }
        }
        break;
      }
      case 'bamboo': {  // [kveg] a culm snapping (karst_bamboo.js): a dry crack, the hollow tube's knock, the leaves' rustle; kept low
        const kk = k * K.impacts * 0.55; if (!(kk > 0)) break;
        const b = this._group(this.worldSfx, 1, o && o.pan), f = 330 + 120 * R();
        this._noise(b, t, 'highpass', 2600 + 1400 * R(), 1800, 0.8, 0.0008, 0.018, 0.9 * kk, 0.08);         // the crack: fibres splitting
        this._noise(b, t + 0.006, 'bandpass', 1500 + 700 * R(), 900, 2.5, 0.001, 0.05, 0.45 * kk, 0.1);
        this._tone(b, t + 0.002, f, f * 0.86, 'triangle', 0.001, 0.07, 0.32 * kk, 0.15);                       // the hollow knock
        this._tone(b, t + 0.002, f * 2.6, f * 2.4, 'sine', 0.001, 0.04, 0.12 * kk, 0.1);
        this._noise(b, t + 0.05, 'bandpass', 5200 + 1500 * R(), 4200, 0.9, 0.06, 0.45 + 0.2 * R(), 0.16 * kk, 0.25);   // the leaves
        break;
      }
      case 'cone': {    // hollow plastic: two body modes, a dull click, one bounce
        const kk = k * K.impacts; if (!(kk > 0)) break;
        const b = this._group(this.worldSfx, 1, o && o.pan);
        const f = 205 + 50 * R();
        this._tone(b, t, f, f * 0.8, 'sine', 0.001, 0.09, 0.36 * kk, 0.15);
        this._tone(b, t, f * 2.37, f * 2.1, 'triangle', 0.001, 0.055, 0.26 * kk, 0.15);
        this._tone(b, t, f * 4.1, f * 3.8, 'sine', 0.001, 0.03, 0.1 * kk, 0.1);
        this._noise(b, t, 'lowpass', 2300, 650, 0.7, 0.001, 0.03, 0.36 * kk, 0.15);
        this._tone(b, t + 0.12 + 0.05 * R(), f * 0.9, f * 0.75, 'sine', 0.001, 0.06, 0.1 * kk, 0.1);
        this._noise(b, t + 0.125, 'lowpass', 1500, 500, 0.7, 0.001, 0.02, 0.07 * kk, 0.1);
        break;
      }
      default: {        // interface and scoring: dry, on their own bus
        const ui = this._group(this.uiBus, K.ui, 0); ui._ui = true;
        switch (name) {
          case 'ui':
            this._tone(ui, t, 2100, 1750, 'sine', 0.001, 0.035, 0.11, 0);
            this._tone(ui, t, 4200, 3900, 'sine', 0.001, 0.014, 0.03, 0);
            break;
          case 'uiTick':   // [garage] changing cars: a crisp, clearly audible mechanical tick
            this._tone(ui, t, 3400, 2600, 'square', 0.0005, 0.016, 0.07, 0);
            this._tone(ui, t, 1700, 1250, 'sine', 0.001, 0.035, 0.24, 0);
            break;
          case 'uiSelect':
            this._tone(ui, t, 1318.5, 0, 'sine', 0.002, 0.06, 0.13, 0.08);
            this._tone(ui, t + 0.055, 1975.5, 0, 'sine', 0.002, 0.11, 0.14, 0.12);
            this._tone(ui, t + 0.055, 3951, 0, 'sine', 0.002, 0.05, 0.03, 0);
            break;
          case 'uiBack':
            this._tone(ui, t, 987.8, 0, 'sine', 0.002, 0.05, 0.12, 0.05);
            this._tone(ui, t + 0.05, 659.3, 620, 'sine', 0.002, 0.1, 0.13, 0.08);
            break;
          case 'count':
            this._duck(2.5, 0.16);
            this._tone(ui, t, 660, 0, 'sine', 0.004, 0.17, 0.2, 0.1);
            this._tone(ui, t, 1320, 0, 'triangle', 0.004, 0.11, 0.05, 0.05);
            break;
          case 'go':
            this._duck(3, 0.4);
            this._tone(ui, t, 1320, 0, 'sine', 0.004, 0.5, 0.2, 0.2);
            this._tone(ui, t, 2640, 0, 'triangle', 0.004, 0.25, 0.04, 0.1);
            this._tone(ui, t, 660, 0, 'triangle', 0.006, 0.55, 0.08, 0.2);
            this._tone(ui, t, 990, 0, 'triangle', 0.006, 0.55, 0.06, 0.2);
            break;
          case 'bank': {    // rising confirm; bigger banks climb one note further
            const notes = [659.3, 880, 1108.7, 1318.5, 1760], n = k > 0.9 ? 5 : 4;
            this._duck(4.5, 0.12 + n * 0.055 + 0.2);
            for (let i = 0; i < n; i++) {
              const last = i === n - 1;
              this._tone(ui, t + i * 0.055, notes[i], 0, 'triangle', 0.003, last ? 0.42 : 0.12, last ? 0.16 : 0.12, last ? 0.35 : 0.12);
              this._tone(ui, t + i * 0.055, notes[i] * 2, 0, 'sine', 0.003, last ? 0.3 : 0.08, 0.05, 0.1);
            }
            this._noise(ui, t + (n - 1) * 0.055, 'highpass', 6500, 9000, 0.5, 0.004, 0.16, 0.035, 0.2);
            break;
          }
          case 'combo': {   // bright blip that walks up a pentatonic scale with the multiplier
            const m = o && o.mult > 0 ? o.mult : isNaN(raw) ? 1 : raw <= 1 ? raw * 8 : raw;
            const step = clamp(Math.round(m) - 1, 0, COMBO_SCALE.length - 1);
            const f = 784 * Math.pow(2, COMBO_SCALE[step] / 12);
            this._duck(1.5, 0.09);
            this._tone(ui, t, f, 0, 'triangle', 0.002, 0.075, 0.15, 0.1);
            this._tone(ui, t, f * 2, 0, 'sine', 0.002, 0.05, 0.06, 0.05);
            this._tone(ui, t + 0.04, f * 1.5, 0, 'sine', 0.002, 0.06, 0.05, 0.1);
            break;
          }
          case 'fail':      // chain lost: dull thud and a falling minor third
            this._duck(4, 0.32);
            this._tone(ui, t, 118, 42, 'sine', 0.004, 0.36, 0.28, 0.05);
            this._noise(ui, t, 'lowpass', 520, 90, 0.7, 0.003, 0.26, 0.2, 0.1);
            this._tone(ui, t, 233.1, 0, 'triangle', 0.005, 0.16, 0.09, 0.15);
            this._tone(ui, t + 0.13, 196, 185, 'triangle', 0.005, 0.3, 0.09, 0.2);
            break;
          default: break;
        }
      }
    }
  }

  dispose() {
    clearTimeout(this._sleepT); clearInterval(this._wdT);
    this.ready = false;
    if (this.ctx && this._ownCtx && this.ctx.close) { try { this.ctx.close(); } catch (e) { /* already closed */ } }
    this.ctx = null;
  }
}

export default DriftAudio;

/** Attribution lines the Credits page must show (CC BY 3.0 recordings). The full list is public/drift/audio/CREDITS.md. */
export const AUDIO_CREDITS = [
  'Engine and exhaust recordings: "Oldsmobile 442 - engine and exhaust sound" by Luciano\'s Classics, "BMW M5 E60 - engine and exhaust sound" by asTUBE, "Peugeot 406 Turbo (HKS blow-off valve) - engine and exhaust sound" by nick7100, via Wikimedia Commons, CC BY 3.0 (edited: trimmed, looped, pitch-shifted).',
  'Engine recordings (CC BY 3.0, via Wikimedia Commons, edited): "Porsche 911 GT3 RS (991)" by Automotion Media, "Porsche 911 GT3 RS" by Supercars67, "Ferrari F40" by Car Trends, "Shelby GT350" by Triple A Dogs, "Ford Mustang GT (S550)" by Cestni dirkač, "Hyundai i30 N" by DL Automotive Experience (each titled "… - engine and exhaust sound").',
  'Car-specific engine loops (CC BY 3.0, via Wikimedia Commons, edited: pitch-tracked, pitch-flattened, looped): "Honda S2000" by Y Racing, "Nissan 350Z" by KG\'s Garage, "Nissan Skyline GT-R R34" by Matteo Torrisi Officina Del Pilota, "Nissan Skyline" by D9 x (each titled "… - engine and exhaust sound").',
  'Music: Future Chillout Beat and Dark Tech Beat (Envato Elements); Let It Flow by Scientific, Neon Raceway by ELFL, Erupt by AGST, Sunset Rider by Speedy The Spider, Matrix by BLUE STEEL, Takiti by Lawd Ito, Callisto 8 by Ben Elson (Epidemic Sound); The New World by Ardie Son, Tethered to the Sky by Danny Shields, Malibu by Igor Vitte, Thank God You Left by ZISO (Artlist). Used under license.',
  'All other sound effects and ambiences: freesound.org contributors (CC0) and Pixabay Content License; full list in drift/audio/CREDITS.md.',
];
