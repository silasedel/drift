// [horn] The car's horn (H / gamepad L3): what each of the 59 cars really has, played from real recordings where a fitting one
// exists and synthesized physically where none does. DriftAudio.horn(on, o) drives it every frame (src/drift/audio.js).
//
// How a held horn works: a recording is cut (tools: the scratchpad cut.py, see public/drift/audio/CREDITS.md) into its
// natural attack, a sustain that loops seamlessly (period-aligned loop end, crossfade baked into the file) and its natural
// release. Pressing plays attack -> sustain loop for as long as H is held; letting go crossfades (25 ms) into the release
// segment, which starts 30 ms before the real let-go so both sides of the seam are the same steady tone. A tap is never
// shorter than the horn relay and diaphragm allow (MIN_ON): a quick press gives a short real "beep", not a click.
// Air horns (the semi's Nathan K5LA chord) also bend: the reeds come up to pitch as the tank pressure reaches them, and on
// release the pitch sags as the pressure falls, under the valve's exhaust hiss.
//
// Loudness: every recording's sustain is normalized to -18 LUFS (K-weighted, gated, BS.1770) in the file; the synthesized
// voices are calibrated to the same (CAL below, measured offline with dev/horn_sound.js). Per car, `db` keeps the real
// relative character within +-3 dB (a semi's air chord a little louder, a golf cart's buzzer a little weaker: its weakness
// is mostly in its tone, never in a near-silent level). HORN_LEVEL puts the whole horn bus clearly over the engine at a
// normal throttle without pushing the master limiter (dev/horn_sound.js renderMix measures both).

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ---- recordings (public/drift/audio/<name>.ogg). loop: [start, end] s of the seamless sustain; rel: where the release
// segment starts in the file. All CC0 (CREDITS.md). hz: the measured fundamentals of the recorded horn(s).
export const HORN_REC = {
  horn_nissan: { loop: [0.292, 1.50208], rel: 1.50208, hz: [354, 450], from: '2000 Nissan Maxima, factory dual disc horns (Freesound 331540)' },
  horn_toyota: { loop: [0.18975, 0.42673], rel: 0.42673, hz: [452, 504], from: 'Toyota Camry, factory Denso dual disc horns (Freesound 563897)' },
  horn_ford: { loop: [0.15675, 0.44483], rel: 0.44483, hz: [411, 489], from: 'Mercury Grand Marquis, Ford factory dual horns (Freesound 558842)' },
  horn_dodge: { loop: [0.24475, 1.53717], rel: 1.53717, hz: [397, 500], from: '2013 Dodge Charger, factory dual horns (Freesound 331542)' },
  horn_disc: { loop: [0.229, 2.20927], rel: 2.20927, hz: [500], lp: 6500, from: 'single electromagnetic disc horn of a recent car (BigSoundBank 0850)' },   // lp: the recording has nothing above ~7 kHz; the low-pass hides the loop wrap's faint resampling tick there
  horn_pickup: { loop: [0.1925, 1.24375], rel: 1.24375, hz: [422, 502], from: 'pickup truck, factory dual horns (Freesound 450821)' },
  horn_moped: { loop: [0.2205, 0.27502], rel: 0.27502, hz: [348], from: 'Simson moped, small 12 V disc horn (Freesound 378351)' },
  horn_bus: { loop: [0.17975, 0.47123], rel: 0.47123, hz: [372], from: 'bus, heavy-duty electric horn (BigSoundBank 3594)' },
  horn_k5la: { loop: [0.55175, 2.72092], rel: 2.72092, hz: [311, 370, 415, 494, 622], from: 'Nathan Airchime K5LA five-chime air horn (Freesound 455015)' },
};

// ---- synthesized horn classes (no fitting CC0 recording). See SynthHorn for the physics.
//   disc:  electromagnetic disc horn: a diaphragm driven at f by its own interrupter contacts (an asymmetric pulse: rich odd
//          and even harmonics), the tone disc ringing at `res` (the buzz), contact bounce roughening the amplitude
//   snail: the same driver into a spiral trumpet ("snail", Bosch / Hella / FIAMM trumpet horns): the bell cuts the lows,
//          favors the 2nd-4th harmonics and hides most of the disc buzz: a rounder, more musical, louder note
//   buzzer: a small 12 V disc horn run through the golf cart's 48 V -> 12 V converter: a tiny diaphragm (thin, nasal, no
//          low end), a lazy interrupter (rough, unsteady), pitch sagging as the converter's current limit pulls the voltage
export const SYNTH = {
  snail: { kind: 'snail', duty: 0.38, res: 2900, resDb: 3, hp: 300, rough: 0.025, atk: 0.022, rel: 0.012, ring: 0.02, sag: 0.006, wob: 0 },
  snailHi: { kind: 'snail', duty: 0.36, res: 3300, resDb: 4, hp: 380, rough: 0.025, atk: 0.018, rel: 0.01, ring: 0.02, sag: 0.006, wob: 0 },
  buzzer: { kind: 'buzzer', duty: 0.22, res: 1900, resDb: 9, hp: 650, rough: 0.2, atk: 0.06, rel: 0.03, ring: 0.03, sag: 0.05, wob: 0.012 },
};
// output trim so each synth class sustains at -18 LUFS like the recordings (measured with dev/horn_sound.js renderCal)
const CAL = { snail: -12.0, snailHi: -12.1, buzzer: -10.0 };   // measured Dec 14 (renderCal: -16.2 / -16.1 / -18.2 LUFS vs the recordings' -28.2 in the same render)

// ---- every car: what the real vehicle has and what plays. rec: a HORN_REC file at `rate` (pitch / speed); synth: a SYNTH
// class at the frequencies `f`; db: loudness offset (kept within +-3 dB); none: no horn (nothing sounds on H, the HUD says so).
// air: the air-horn treatment (pitch bend on attack and release, valve hiss). elec: a second (electric) horn under it.
// spk: played through a speaker instead of a horn (band-limited).
export const CAR_HORN = {
  // Japanese
  mx5: { rec: 'horn_disc', rate: 0.84, db: -1, real: 'single electromagnetic disc horn (the NA came with one weak single-tone horn, ~420 Hz)' },
  ae86: { rec: 'horn_toyota', rate: 0.92, db: 0, real: 'Denso flat disc pair (GT-APEX, 1983-85)' },
  s13: { rec: 'horn_nissan', rate: 1.04, db: 0, real: 'Nissan (Hitachi) dual disc pair' },
  fc3s: { rec: 'horn_nissan', rate: 1.08, db: 0, real: 'Mazda dual disc pair' },
  laurel: { rec: 'horn_nissan', rate: 0.97, db: 0, real: 'Nissan dual disc pair (the sedan\'s lower set)' },
  altezza: { rec: 'horn_toyota', rate: 0.97, db: 0, real: 'Toyota Denso dual disc pair' },
  z432: { rec: 'horn_nissan', rate: 0.9, db: 0, vintage: 1, real: 'period (1969-73) Hitachi dual disc horns: lower, rougher' },
  brz: { rec: 'horn_toyota', rate: 1.0, db: 0, real: 'Subaru dual disc pair (ZD8 / ZN8 share it)' },
  gr86: { rec: 'horn_toyota', rate: 1.0, db: 0, real: 'dual disc pair (built by Subaru, the BRZ\'s horn)' },
  s14: { rec: 'horn_nissan', rate: 1.0, db: 0, real: 'Nissan dual disc pair' },
  s2000: { rec: 'horn_dodge', rate: 1.02, db: 0, real: 'Honda (Mitsuba) dual disc pair, ~400 / 500 Hz' },
  missile: { rec: 'horn_nissan', rate: 1.0, db: 0, real: 'Nissan dual disc pair' },
  s14rb: { rec: 'horn_nissan', rate: 1.0, db: 0, real: 'Nissan dual disc pair (the body kit changes nothing)' },
  chaser: { rec: 'horn_toyota', rate: 0.9, db: 0, real: 'Toyota Denso dual disc pair (sedan, lower set)' },
  markii: { rec: 'horn_toyota', rate: 0.9, db: 0, real: 'Toyota Denso dual disc pair (sedan, lower set)' },
  z33: { rec: 'horn_nissan', rate: 1.0, db: 0, real: 'Nissan dual disc pair' },
  spindle: { rec: 'horn_nissan', rate: 1.08, db: 0, real: 'Mazda dual disc pair' },
  z32: { rec: 'horn_nissan', rate: 0.97, db: 0, real: 'Nissan dual disc pair' },
  r32: { rec: 'horn_nissan', rate: 1.0, db: 0, real: 'Nissan dual disc pair' },
  r33: { rec: 'horn_nissan', rate: 1.0, db: 0, real: 'Nissan dual disc pair' },
  kaiju: { rec: 'horn_toyota', rate: 0.95, db: 0, real: 'Toyota Denso dual disc pair' },
  ronin: { rec: 'horn_nissan', rate: 1.0, db: 0, real: 'Nissan dual disc pair' },
  r35: { rec: 'horn_nissan', rate: 1.02, db: 0, real: 'Nissan dual disc pair' },
  lc500: { synth: 'snail', f: [400, 500], db: 0, real: 'Lexus (Denso) dual trumpet pair' },
  zgt4: { none: 1, real: 'none: a GT4 race car, not registered for the road' },
  keitruck: { rec: 'horn_disc', rate: 0.95, db: -1, real: 'one small Mitsuba disc horn (kei truck)' },
  // European
  e30: { rec: 'horn_nissan', rate: 1.16, db: 0, real: 'Bosch dual disc pair, ~410 / 520 Hz' },
  e36: { rec: 'horn_nissan', rate: 1.16, db: 0, real: 'Bosch dual disc pair' },
  m4: { synth: 'snail', f: [415, 520], db: 0, real: 'dual trumpet (snail) horns, high / low' },
  a90: { synth: 'snail', f: [410, 515], db: 0, real: 'BMW-sourced dual trumpet pair (the A90 is built on the Z4 platform)' },
  p930: { rec: 'horn_nissan', rate: 1.18, db: 0, vintage: 1, real: 'Bosch dual disc pair behind the bumper, 420 / 500 Hz (1975-77)' },
  sturm: { synth: 'snail', f: [420, 500], db: 0, real: 'Porsche dual trumpet pair' },
  taycan: { synth: 'snail', f: [425, 505], db: 0, real: 'Porsche dual trumpet pair' },
  delta: { rec: 'horn_dodge', rate: 1.04, db: 0, real: 'Fiat-group (FIAMM) dual disc pair' },
  veloce: { synth: 'snailHi', f: [500, 630], db: 1, real: 'FIAMM dual trumpets, the Italian high pair' },
  tempesta: { synth: 'snailHi', f: [520, 650], db: 1, real: 'dual trumpets, high pair' },
  skoll: { synth: 'snailHi', f: [480, 600], db: 0, real: 'dual trumpets, high pair' },
  nevera: { rec: 'horn_nissan', rate: 1.2, db: 0, real: 'dual disc pair (high)' },
  rival: { none: 1, real: 'none: the M3 GTR is a race car' },
  amggt3: { none: 1, real: 'none: GT3 race car' },
  m4gt3: { none: 1, real: 'none: GT3 race car' },
  lc70: { none: 1, real: 'none: LMP1 prototype' },
  r18: { none: 1, real: 'none: LMP1 prototype' },
  f1: { none: 1, real: 'none: Formula 1 car' },
  // American / Korean / EV
  rtr: { rec: 'horn_ford', rate: 1.0, db: 0, real: 'Ford dual disc pair (S550)' },
  gt500: { rec: 'horn_ford', rate: 0.97, db: 0, real: 'Ford dual disc pair (S550)' },
  c6: { rec: 'horn_pickup', rate: 0.98, db: 0, real: 'GM dual horns, low pitched' },
  viper: { rec: 'horn_dodge', rate: 0.97, db: 0, real: 'Chrysler / Dodge dual horns, low pitched' },
  hoonicorn: { none: 1, real: 'none: a purpose-built gymkhana car, never road-registered' },
  sti: { rec: 'horn_toyota', rate: 0.96, db: 0, real: 'Subaru dual disc pair' },
  ioniq5n: { rec: 'horn_dodge', rate: 1.06, db: 0, real: 'Hyundai dual disc pair, high / low' },
  tesla: { rec: 'horn_ford', rate: 1.05, db: 0, real: 'Tesla dual-tone horn assembly (high + low discs on one bracket)' },
  cybertruck: { rec: 'horn_pickup', rate: 0.84, db: 0, spk: 1, real: 'the Pedestrian Warning System speaker\'s truck-like horn (the 2025 update, deeper than a car horn)' },
  slingshot: { rec: 'horn_disc', rate: 0.9, db: -1, real: 'one small disc horn (autocycle)' },
  rv: { rec: 'horn_pickup', rate: 0.93, db: 1, real: 'Chevrolet P30 chassis dual truck horns (hydraulic brakes: no air system)' },
  // H answers with the dash's electric city horn at once; held past AIR_LAG the roof air horn comes in over it
  ct680: { rec: 'horn_k5la', rate: 1.0, db: 1.8, air: 1, elec: { rec: 'horn_bus', rate: 0.9, db: -3 }, real: 'electric city horn on the steering-wheel pad, plus a roof air horn: here a Nathan K5LA-style five-chime train horn' },
  // the small ones
  golfcart: { synth: 'buzzer', f: [395], db: -2, real: 'a small 12 V disc horn on the 48 V cart\'s converter: weak, thin, wavering' },
  quad: { rec: 'horn_moped', rate: 1.12, db: -2, real: 'tiny 12 V disc horn (road-registered ATV)' },
  gokart: { none: 1, real: 'none: a racing kart' },
};
const FALLBACK = { rec: 'horn_nissan', rate: 1, db: 0 };
export const hornOf = (id) => CAR_HORN[id] || FALLBACK;

// [horn] overall horn bus level, relative to the -18 LUFS files (dev/horn_sound.js renderMix: the horn sits clearly over a
// car at a normal throttle and the master limiter stays out of it)
export const HORN_LEVEL = 0.8;   // [horn] Dec 14 (dev/horn_sound.js renderMix, 60 % revs / throttle, chase cam): engine + horn 4-9 LU over the engine alone (s14 -29.2 -> -22.3, ae86 -32.2 -> -23.0, ct680 -27.6 -> -19.7), peaks -6.5 dBFS or lower (limiter -4)
const MIN_ON = 0.12, XF = 0.025, INSIDE = 0.56, AIR_LAG = 0.16;   // the shortest honk (relay + diaphragm), loop -> release crossfade, -5 dB inside

// ---------------------------------------------------------------- synthesized voices
// The driving waveform of a horn diaphragm: the interrupter closes for `duty` of each cycle (the coil pulls the diaphragm in),
// opens (it springs back): an asymmetric pulse, so even and odd harmonics both. The arrival of the armature on the pole
// piece adds a sharp tick each cycle (the high harmonics fall off slower than a plain pulse's).
const waves = new WeakMap();
function hornWave(ctx, duty) {
  let m = waves.get(ctx); if (!m) waves.set(ctx, (m = {}));
  const k = duty.toFixed(3); if (m[k]) return m[k];
  const N = 64, re = new Float32Array(N), im = new Float32Array(N);
  for (let n = 1; n < N; n++) {
    const a = 2 * Math.sin(Math.PI * n * duty) / (Math.PI * n), tick = 0.35 / Math.pow(n, 0.55);   // pulse + impact tick
    im[n] = a + tick * (n % 2 ? 1 : -0.6);
  }
  return (m[k] = ctx.createPeriodicWave(re, im, { disableNormalization: false }));
}
let roughBuf = null;
function noiseBuf(ctx) {
  if (roughBuf && roughBuf.sampleRate === ctx.sampleRate) return roughBuf;
  const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let s = 0x2468ace; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
  return (roughBuf = b);
}

class SynthVoice {
  constructor(H, C, P) {
    const ctx = H.ctx, A = H.A; this.ctx = ctx; this.P = P; this.srcs = [];
    this.out = ctx.createGain(); this.out.gain.value = 0;
    // body: high-pass (the bell's / small diaphragm's cutoff) -> the tone disc's resonance -> air absorption
    const hp = A._biquad('highpass', P.hp, 0.8, null), res = A._biquad('peaking', P.res, 2.5, null), lp = A._biquad('lowpass', 7500, 0.6, null);
    res.gain.value = P.resDb;
    hp.connect(res); res.connect(lp);
    if (P.kind === 'snail') {   // the spiral trumpet's own resonances favor the 2nd-4th harmonics of the lower note
      const t1 = A._biquad('peaking', C.f[0] * 2, 1.6, null), t2 = A._biquad('peaking', C.f[0] * 3.1, 1.8, null); t1.gain.value = 4; t2.gain.value = 3;
      lp.connect(t1); t1.connect(t2); t2.connect(this.out);
    } else lp.connect(this.out);
    // a soft saturation where the diaphragm hits its stops (strongest on the weak buzzer: it is all edges)
    const sh = ctx.createWaveShaper(), cv = new Float32Array(1025), drv = P.kind === 'buzzer' ? 2.2 : 1.3;
    for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * drv) / Math.tanh(drv); }
    sh.curve = cv; sh.connect(hp);
    const pre = ctx.createGain(); pre.gain.value = 0.55; pre.connect(sh);
    // contact bounce: slow random roughness on the amplitude of every tone
    const nz = ctx.createBufferSource(); nz.buffer = noiseBuf(ctx); nz.loop = true;
    const nlp = A._biquad('lowpass', P.kind === 'buzzer' ? 38 : 70, 0.7, null), rough = ctx.createGain(); rough.gain.value = P.rough;
    nz.connect(nlp); nlp.connect(rough); this.srcs.push(nz);
    this.oscs = [];
    const fs = C.f.map((f) => f * (C.vintage ? 0.98 : 1));
    for (let i = 0; i < fs.length; i++) {
      const o = ctx.createOscillator(); o.setPeriodicWave(hornWave(ctx, P.duty + 0.04 * i)); o.frequency.value = fs[i];
      const g = ctx.createGain(); g.gain.value = i ? 0.85 : 1; rough.connect(g.gain);   // the higher note of a pair a touch weaker
      o.connect(g); g.connect(pre); this.oscs.push({ o, f: fs[i] }); this.srcs.push(o);
      if (P.wob) {   // the buzzer's interrupter wanders: a slow, uneven wobble on the pitch
        const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.3 + 1.7 * i; lg.gain.value = fs[i] * P.wob; l.connect(lg); lg.connect(o.frequency); this.srcs.push(l);
        const n2 = ctx.createGain(); n2.gain.value = fs[i] * P.wob * 1.5; nlp.connect(n2); n2.connect(o.frequency);
      }
    }
    this.cal = Math.pow(10, (CAL[C.synth] || 0) / 20);
  }
  start(t) {
    const P = this.P, g = this.out.gain;
    for (const s of this.srcs) s.start(t);
    // the diaphragm builds up over a few cycles; its pitch settles from a little under (the coil's current is still rising)
    for (const { o, f } of this.oscs) { o.frequency.setValueAtTime(f * (1 - 2 * P.sag - 0.012), t); o.frequency.setTargetAtTime(f, t, P.atk * 0.6);
      if (P.sag > 0.02) o.frequency.setTargetAtTime(f * (1 - P.sag), t + 0.15, 0.9); }   // the cart's converter sagging under the load
    g.setValueAtTime(0, t); g.setTargetAtTime(this.cal, t, P.atk / 3);
  }
  release(t) {
    const P = this.P, g = this.out.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(0, t, P.rel / 3);
    for (const { o, f } of this.oscs) { o.frequency.cancelScheduledValues(t); o.frequency.setTargetAtTime(f * 0.985, t, P.rel); }   // the diaphragm slows as it stops
    const end = t + P.rel * 3 + 0.08;
    for (const s of this.srcs) try { s.stop(end); } catch (e) { /* */ }
    return end;
  }
}

// ---------------------------------------------------------------- recorded voices
class RecVoice {
  constructor(H, name, rate, air) {
    this.H = H; this.name = name; this.meta = HORN_REC[name]; this.buf = H.A.buf[name]; this.rate = rate; this.air = air;
    this.out = H.ctx.createGain(); this.out.gain.value = 1;
    this.dst = this.out;
    if (this.meta.lp) { this.dst = H.A._biquad('lowpass', this.meta.lp, 0.6, this.out); }
  }
  get ok() { return !!this.buf; }
  start(t) {
    const ctx = this.H.ctx, M = this.meta, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = this.buf; s.loop = true; s.loopStart = M.loop[0]; s.loopEnd = M.loop[1];
    s.playbackRate.value = this.rate; s.connect(g); g.connect(this.dst);
    if (this.air) {   // the reeds come up to pitch as the pressure arrives behind the valve
      s.playbackRate.setValueAtTime(this.rate * 0.955, t); s.playbackRate.setTargetAtTime(this.rate, t, 0.05);
      g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(1, t, 0.035);
    } else { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.003); }
    s.start(t); this.s = s; this.g = g;
  }
  release(t) {
    const ctx = this.H.ctx, M = this.meta, r = ctx.createBufferSource(), rg = ctx.createGain();
    // loop out, release in: the release segment opens with 30 ms of the same sustain, so the seam is steady tone on both sides
    this.g.gain.cancelScheduledValues(t); this.g.gain.setValueAtTime(this.g.gain.value, t); this.g.gain.linearRampToValueAtTime(0, t + XF);
    try { this.s.stop(t + XF + 0.01); } catch (e) { /* */ }
    r.buffer = this.buf; r.playbackRate.value = this.rate; r.connect(rg); rg.connect(this.dst);
    rg.gain.setValueAtTime(0, t); rg.gain.linearRampToValueAtTime(1, t + XF);
    const left = (this.buf.duration - M.rel) / this.rate;
    if (this.air) {   // the pressure falls: the chord sags in pitch and dies a little slower than an electric horn
      r.playbackRate.setValueAtTime(this.rate, t + 0.02); r.playbackRate.linearRampToValueAtTime(this.rate * 0.9, t + left);
      const H = this.H, A = H.A, n = ctx.createBufferSource(), bp = A._biquad('bandpass', 3800, 0.7, null), ng = ctx.createGain();
      n.buffer = noiseBuf(ctx); n.connect(bp); bp.connect(ng); ng.connect(this.out);   // the valve exhausting the line
      ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.05, t + 0.03); ng.gain.setTargetAtTime(0, t + 0.06, 0.09);
      n.start(t, Math.random()); n.stop(t + 0.6);
    }
    r.start(t, M.rel); r.stop(t + left + 0.05);
    return t + left + 0.06;
  }
}

// ---------------------------------------------------------------- the horn
export class Horn {
  /** @param {import('./audio.js').DriftAudio} A */
  constructor(A) {
    this.A = A; this.ctx = A.ctx; this.id = ''; this.on = false; this.voices = null; this.t0 = 0; this.want = false;
    const ctx = this.ctx;
    this.level = ctx.createGain(); this.level.gain.value = 0;
    this.pan = ctx.createStereoPanner(); this.level.connect(this.pan); this.pan.connect(A.worldSfx);
    A._send(this.level, 0.18, null);   // into the map's reverb: a horn is loud enough to come back off the walls
    this.loaded = {};
  }
  /** the recordings a car needs (fetched once, on the first press of a car or when the car is chosen) */
  prepare(id) {
    const C = hornOf(id), names = [];
    if (C.rec) names.push(C.rec); if (C.elec && C.elec.rec) names.push(C.elec.rec);
    if (names.length && this.A._load) this.A._load(names);
  }
  _make(C) {
    if (C.rec) { const v = new RecVoice(this, C.rec, C.rate || 1, !!C.air); return v.ok ? v : null; }
    if (C.synth && SYNTH[C.synth]) return new SynthVoice(this, C, SYNTH[C.synth]);
    return null;
  }
  _press(id, t) {
    const C = hornOf(id); if (C.none) return false;
    const vs = [];
    if (C.elec) this._add(C.elec, false, t, vs);   // a truck: the dash button's electric horn answers at once ...
    const lag = C.elec && C.air ? AIR_LAG : 0;      // ... the air horn's valve and line need a moment, and only sound if still held
    if (lag) this.pend = { C, at: t + lag }; else this._add(C, !!C.spk, t, vs);
    if (!vs.length && !lag) { this.prepare(id); return false; }   // recording not decoded yet: fetch it, sound on the next press
    this.voices = vs; this.t0 = t; this.on = true; this.id = id;
    return true;
  }
  _add(c, spk, t, vs) {
    const v = this._make(c); if (!v) return;
    const g = this.ctx.createGain(); g.gain.value = Math.pow(10, (c.db || 0) / 20); v.out.connect(g);
    if (spk) {   // a speaker, not a horn: no deep end, a cone's presence peak, nothing above ~7 kHz
      const A = this.A, h = A._biquad('highpass', 280, 0.7, null), pk = A._biquad('peaking', 1600, 1.2, null), l = A._biquad('lowpass', 6500, 0.7, null);
      pk.gain.value = 3; g.connect(h); h.connect(pk); pk.connect(l); l.connect(this.level);
    } else g.connect(this.level);
    v.start(t); vs.push(v);
  }
  _release(t) {
    this.pend = null;
    if (!this.voices) return;
    for (const v of this.voices) v.release(t);
    this.voices = null; this.on = false;
  }
  /**
   * Called every frame. on: H held (and driving); o: { id, pos, inside, dist }. Returns false when this car has no horn
   * and H was just pressed (the game shows NO HORN).
   */
  update(on, o) {
    const ctx = this.ctx, t = ctx.currentTime + 0.002, A = this.A;
    let res = true;
    if (o && o.id && o.id !== this._prep) { this._prep = o.id; this.prepare(o.id); }   // the car's recordings, fetched once
    if (on && !this.want) {   // pressed
      const id = (o && o.id) || '';
      if (hornOf(id).none) res = false;
      else if (!this.on) this._press(id, t);
    }
    this.want = !!on;
    if (this.pend && this.want && t >= this.pend.at && this.voices) { const P = this.pend; this.pend = null; this._add(P.C, false, t, this.voices); }
    if (this.on && !this.want && t >= this.t0 + MIN_ON) this._release(t);
    // where the car is against the camera, and the cabin around the hood view
    const inside = o && o.inside ? INSIDE : 1, d = o && o.dist > 0 ? o.dist : 6, far = clamp(Math.sqrt(7 / Math.max(7, d)), 0.45, 1);
    const lvl = HORN_LEVEL * inside * far, pan = o && o.inside ? 0 : clamp(A._panOf(o) * 0.6, -0.6, 0.6);
    if (!(lvl - lvl === 0)) return res;   // [nf]
    this.level.gain.setTargetAtTime(lvl, ctx.currentTime, 0.03);
    this.pan.pan.setTargetAtTime(pan, ctx.currentTime, 0.05);
    return res;
  }
  /** stop at once (pause, map change, the world fading out) */
  cut() {
    this.pend = null;
    if (!this.voices) { this.want = false; return; }
    const t = this.ctx.currentTime;
    for (const v of this.voices) { try { v.out.gain.cancelScheduledValues(t); v.out.gain.setTargetAtTime(0, t, 0.01); } catch (e) { /* */ } v.release(t + 0.05); }
    this.voices = null; this.on = false; this.want = false;
  }
}
