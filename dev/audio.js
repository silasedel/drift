// Silent test bench for src/drift/audio.js: renders scenarios through OfflineAudioContext and measures the result.
// Nothing here reaches the speakers unless a human presses "start live audio".
import { DriftAudio } from '/src/drift/audio.js';
// Tip: the dev server reloads every page whenever anyone's dependencies change, which cuts long measurements off.
// To be immune, open a non-HTML URL on the same origin (e.g. /package.json) and `await import('/dev/audio.js?v=1')`.

const SR = 48000, STEP = 768, DT = STEP / SR;   // update at 62.5 Hz, aligned to render quanta
const CARS = {
  i4: { engine: 'i4', cylinders: 4, idle: 900, redline: 7200, turbo: true },
  i6: { engine: 'i6', cylinders: 6, idle: 800, redline: 7000, turbo: true },
  v6: { engine: 'v6', cylinders: 6, idle: 800, redline: 7000, turbo: false },
  v8: { engine: 'v8', cylinders: 8, idle: 750, redline: 6500, turbo: false },
  rotary: { engine: 'rotary', cylinders: 2, idle: 900, redline: 9000, turbo: true },
  v10: { engine: 'v10', cylinders: 10, idle: 1000, redline: 8700, turbo: false },
  v12: { engine: 'v12', cylinders: 12, idle: 1000, redline: 8500, turbo: false },
  flat6: { engine: 'flat6', cylinders: 6, idle: 900, redline: 8400, turbo: false },
};
const expectedHz = (car, rpm) => (car.engine === 'rotary' ? rpm / 60 * car.cylinders : rpm / 60 * car.cylinders / 2);
const ST = (o) => Object.assign({ rpm: 900, throttle: 0, load: 0, speed: 0, slip: [0, 0, 0, 0], surface: 'road', limiter: false, boost: 0, inside: false }, o);
const dB = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -999);
const r2 = (x) => +x.toFixed(2), r1 = (x) => +x.toFixed(1), r4 = (x) => +x.toFixed(4);

// ---------------------------------------------------------------- render
export const opts = { linear: false, samples: false };   // samples: true = render with the recorded audio   // linear: bypass the master dynamics to read pre-master levels
export async function render(dur, { car = CARS.i4, vol = null, drive = null, reps = 1, linear = opts.linear, map = null, samples = opts.samples, cls = DriftAudio } = {}) {   // [pops] cls: another DriftAudio build (a before / after comparison)
  const frames = Math.ceil(dur * SR / STEP) * STEP;
  const ctx = new OfflineAudioContext(2, frames, SR);
  const audio = new cls({ context: ctx, samples });
  audio.init(); audio.setCar(car); if (map) audio.setMap(map); if (vol) audio.setVolumes(vol);
  if (samples) for (let i = 0; i < 3; i++) { await audio.whenLoaded(); await new Promise((r) => setTimeout(r, 0)); }   // recordings decoded and attached
  if (linear) { audio.comp.ratio.value = 1; audio.limiter.ratio.value = 1; }
  let updMs = 0, updN = 0;
  const tick = (i) => {
    if (!drive) return;
    const t0 = performance.now();
    for (let k = 0; k < reps; k++) drive(audio, i * DT, i, k);
    updMs += performance.now() - t0; updN += reps;
  };
  tick(0);
  const n = frames / STEP;
  for (let i = 1; i < n; i++) ctx.suspend(i * DT).then(() => { tick(i); ctx.resume(); });
  const w0 = performance.now();
  const buf = await ctx.startRendering();
  const wall = performance.now() - w0;
  return { L: buf.getChannelData(0), R: buf.getChannelData(1), dur: frames / SR, wall, updMs, updN, audio };
}

// ---------------------------------------------------------------- analysis
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0, h = len >> 1; k < h; k++) { const a = i + k, b = a + h, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
export function stats(x, t0 = 0, t1 = x.length / SR) {
  const a = Math.floor(t0 * SR), b = Math.min(x.length, Math.floor(t1 * SR));
  let s = 0, pk = 0, nan = 0, md = 0, sd = 0;
  for (let i = a; i < b; i++) { const v = x[i]; if (!isFinite(v)) { nan++; continue; } s += v * v; const av = Math.abs(v); if (av > pk) pk = av;
    if (i > a) { const d = Math.abs(v - x[i - 1]); if (d > md) md = d; sd += d * d; } }
  const n = b - a;
  return { rms: Math.sqrt(s / n), peak: pk, nan, maxDelta: md, rmsDelta: Math.sqrt(sd / n) };
}
// averaged Hann power spectrum over [t0, t1], returns { mag (amplitude), df }
export function spectrum(x, t0, t1, N = 32768) {
  const a = Math.floor(t0 * SR), b = Math.min(x.length, Math.floor(t1 * SR));
  const acc = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N);
  let frames = 0;
  for (let s = a; s + N <= b || frames === 0; s += N >> 1) {
    for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); re[i] = (s + i < x.length ? x[s + i] : 0) * w; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < N / 2; k++) acc[k] += re[k] * re[k] + im[k] * im[k];
    frames++;
    if (s + N > b) break;
  }
  const mag = new Float64Array(N / 2);
  for (let k = 0; k < N / 2; k++) mag[k] = Math.sqrt(acc[k] / frames) * 4 / N;
  return { mag, df: SR / N };
}
function interp(mag, k, df) {   // parabolic peak interpolation on log magnitude
  if (k <= 0 || k >= mag.length - 1) return k * df;
  const a = Math.log(mag[k - 1] + 1e-20), b = Math.log(mag[k] + 1e-20), c = Math.log(mag[k + 1] + 1e-20);
  const p = 0.5 * (a - c) / (a - 2 * b + c);
  return (k + (isFinite(p) ? p : 0)) * df;
}
export function peakIn(sp, f0, f1) {
  let k0 = Math.max(1, Math.floor(f0 / sp.df)), k1 = Math.min(sp.mag.length - 2, Math.ceil(f1 / sp.df)), bk = k0;
  for (let k = k0; k <= k1; k++) if (sp.mag[k] > sp.mag[bk]) bk = k;
  return { f: interp(sp.mag, bk, sp.df), a: sp.mag[bk] };
}
export function centroid(sp, f0 = 20, f1 = 16000) {
  let n = 0, d = 0; const k0 = Math.floor(f0 / sp.df), k1 = Math.min(sp.mag.length - 1, Math.ceil(f1 / sp.df));
  for (let k = k0; k <= k1; k++) { const p = sp.mag[k] * sp.mag[k]; n += p * k * sp.df; d += p; }
  return d > 0 ? n / d : 0;
}
export function band(sp, f0, f1) {   // rms amplitude in band (Hann-corrected, approximate)
  let d = 0; const k0 = Math.floor(f0 / sp.df), k1 = Math.min(sp.mag.length - 1, Math.ceil(f1 / sp.df));
  for (let k = k0; k <= k1; k++) d += sp.mag[k] * sp.mag[k];
  return Math.sqrt(d / 2 / 1.5);
}
// period by normalised autocorrelation of the decimated signal → Hz of the strongest repetition in [fmin, fmax]
export function acf(x, t0, t1, fmin, fmax) {
  const D = 4, sr = SR / D, a = Math.floor(t0 * SR), n = Math.floor((t1 - t0) * SR / D);
  const y = new Float64Array(n); let mean = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < D; j++) s += x[a + i * D + j]; y[i] = s / D; mean += y[i]; }
  mean /= n; for (let i = 0; i < n; i++) y[i] -= mean;
  const l0 = Math.max(2, Math.floor(sr / fmax)), l1 = Math.min(n >> 1, Math.ceil(sr / fmin));
  let e0 = 0; for (let i = 0; i < n; i++) e0 += y[i] * y[i];
  const r = new Float64Array(l1 + 2);
  for (let l = l0 - 1; l <= l1 + 1; l++) { let s = 0; for (let i = 0; i + l < n; i++) s += y[i] * y[i + l]; r[l] = s / e0 * n / (n - l); }
  let best = l0;
  for (let l = l0; l <= l1; l++) if (r[l] > r[best]) best = l;
  // prefer the shortest lag that is nearly as good (avoids octave-down errors)
  for (let l = l0; l < best; l++) if (r[l] > r[l - 1] && r[l] >= r[l + 1] && r[l] > 0.93 * r[best]) { best = l; break; }
  const p = 0.5 * (r[best - 1] - r[best + 1]) / (r[best - 1] - 2 * r[best] + r[best + 1]);
  return { f: sr / (best + (isFinite(p) ? p : 0)), r: r[best] };
}

// ---------------------------------------------------------------- tests
const ENG_ONLY = { master: 0.8, engine: 0.9, tires: 0, sfx: 0 };
const TIRE_ONLY = { master: 0.8, engine: 0, tires: 0.8, sfx: 0 };

export async function testEngine(id, only = null) {
  const car = CARS[id], rows = [];
  const scen = [
    ['idle', car.idle, 0, 0.06],
    ['3000 half', 3000, 0.5, 0.5],
    ['5500 WOT', Math.min(5500, car.redline - 600), 1, 1],
    ['redline WOT', car.redline, 1, 1],
    ['overrun 5000', Math.min(5000, car.redline - 800), 0, 0],
  ];
  for (const [name, rpm, thr, load] of scen) {
    if (only && name !== only) continue;
    const st = ST({ rpm, throttle: thr, load, boost: car.turbo ? thr : 0 });
    const r = await render(2.0, { car, vol: ENG_ONLY, drive: (a) => a.update(DT, st) });
    const s = stats(r.L, 0.8, 2.0), sp = spectrum(r.L, 0.8, 2.0), exp = expectedHz(car, rpm);
    const fire = peakIn(sp, exp * 0.93, exp * 1.07), dom = peakIn(sp, 15, 12000), ac = acf(r.L, 1.0, 2.0, exp / 14, exp * 1.2);
    rows.push({ eng: id, scen: name, rpm, rmsDb: dB(s.rms), peak: r2(s.peak), nan: s.nan, expHz: r2(exp), fireHz: r2(fire.f), errPct: r2((fire.f / exp - 1) * 100),
      fireVsDomDb: r1(dB(fire.a) - dB(dom.a)), domHz: r1(dom.f), domOrder: r2(dom.f / exp), acfHz: r2(ac.f), acfOrder: r2(ac.f / exp), centroid: Math.round(centroid(sp)) });
  }
  return rows;
}

export async function testSweep(id, t = 4) {
  const car = CARS[id], lo = 1500, hi = car.redline;
  const r = await render(t + 0.5, { car, vol: ENG_ONLY, drive: (a, time) => a.update(DT, ST({ rpm: lo + (hi - lo) * Math.min(1, time / t), throttle: 1, load: 1 })) });
  const out = []; let worst = 0;
  for (let k = 1; k <= 7; k++) {
    const tc = t * k / 8, N = 8192, w = N / SR;
    const sp = spectrum(r.L, tc - w / 2, tc + w / 2, N);
    const rpm = lo + (hi - lo) * ((tc - 0.022) / t), exp = expectedHz(car, rpm);   // 22 ms parameter smoothing lag
    const pk = peakIn(sp, exp * 0.9, exp * 1.1), err = (pk.f / exp - 1) * 100;
    worst = Math.max(worst, Math.abs(err));
    out.push([Math.round(rpm), r1(exp), r1(pk.f), r2(err)]);
  }
  const s = stats(r.L);
  return { eng: id, worstErrPct: r2(worst), track: out, peak: r2(s.peak), nan: s.nan, maxDelta: r4(s.maxDelta) };
}

export async function testThrottle(id = 'i4', rpm = 4000) {
  const rows = [];
  for (const thr of [0, 0.25, 0.5, 0.75, 1]) {
    const r = await render(1.6, { car: { ...CARS[id], turbo: false }, vol: ENG_ONLY, drive: (a) => a.update(DT, ST({ rpm, throttle: thr, load: thr })) });
    const s = stats(r.L, 0.6, 1.6), sp = spectrum(r.L, 0.6, 1.6);
    rows.push({ thr, rmsDb: dB(s.rms), centroid: Math.round(centroid(sp)), hi2k8kDb: dB(band(sp, 2000, 8000)) });
  }
  return rows;
}

export async function testTires() {
  const rows = [];
  for (const [surface, speed, slip] of [['road', 20, 0], ['road', 20, 0.1], ['road', 20, 0.3], ['road', 20, 0.6], ['road', 20, 1], ['road', 0, 1], ['road', 40, 0.6],
    ['grass', 20, 0.5], ['gravel', 20, 0.5], ['sand', 20, 0.5], ['gravel', 20, 0], ['road', 55, 0]]) {
    const st = ST({ speed, slip: [slip * 0.5, slip * 0.6, slip, slip * 0.9], surface });
    const r = await render(2.0, { vol: TIRE_ONLY, drive: (a) => a.update(DT, st) });
    const s = stats(r.L, 0.8, 2.0), sR = stats(r.R, 0.8, 2.0), sp = spectrum(r.L, 0.8, 2.0), pk = peakIn(sp, 300, 3000);
    rows.push({ surface, speed, slip, rmsDb: dB(s.rms), rmsRDb: dB(sR.rms), peak: r2(Math.max(s.peak, sR.peak)), band400_2500Db: dB(band(sp, 400, 2500)), band3k_10kDb: dB(band(sp, 3000, 10000)),
      lowDb: dB(band(sp, 40, 350)), squealHz: Math.round(pk.f), tonality: r1(dB(pk.a) - dB(band(sp, 400, 2500))), centroid: Math.round(centroid(sp)) });
  }
  return rows;
}

export async function testLimiter(id = 'i4') {
  const car = CARS[id];
  const r = await render(3.0, { car, vol: ENG_ONLY, drive: (a) => a.update(DT, ST({ rpm: car.redline, throttle: 1, load: 1, limiter: true })) });
  // envelope at 1 kHz, then its spectrum
  const hop = 48, n = Math.floor((r.L.length - SR) / hop), N = 4096, re = new Float64Array(N), im = new Float64Array(N);
  let mn = 1e9, mx = 0, mean = 0;
  const env = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < hop * 4; j++) { const v = r.L[SR + i * hop + j] || 0; s += v * v; } env[i] = Math.sqrt(s / (hop * 4)); mean += env[i]; }
  mean /= n;
  for (let i = 0; i < n; i++) { if (env[i] < mn) mn = env[i]; if (env[i] > mx) mx = env[i]; }
  for (let i = 0; i < N; i++) { re[i] = i < n ? (env[i] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / Math.min(n, N))) : 0; }
  fft(re, im);
  let bk = 1; const df = 1000 / N;
  for (let k = Math.ceil(4 / df); k < 60 / df; k++) if (Math.hypot(re[k], im[k]) > Math.hypot(re[bk], im[bk])) bk = k;
  const s = stats(r.L, 1, 3);
  return { eng: id, chopHz: r2(bk * df), envMin: r4(mn), envMax: r4(mx), depthDb: r1(dB(mn / mx)), rmsDb: dB(s.rms), peak: r2(s.peak), maxDelta: r4(s.maxDelta), nan: s.nan };
}

// abrupt game-state steps every 0.25 s: look for sample discontinuities around them
export async function testClicks(id = 'v8') {
  const car = { ...CARS[id], turbo: true };
  const steps = [
    ST({ rpm: 1000 }), ST({ rpm: 6000, throttle: 1, load: 1, boost: 1 }), ST({ rpm: 3000, throttle: 0, load: 0, boost: 0.8 }), ST({ rpm: 6400, throttle: 1, load: 1, limiter: true }),
    ST({ rpm: 5000, throttle: 1, load: 1, speed: 30, slip: [1, 1, 1, 1] }), ST({ rpm: 5000, throttle: 1, load: 1, speed: 30, slip: [0, 0, 0, 0] }),
    ST({ rpm: 5000, throttle: 1, load: 1, speed: 30, slip: [0.2, 0.9, 1, 0], surface: 'gravel' }), ST({ rpm: 5000, throttle: 0.2, load: 0.2, speed: 30, slip: [0.5, 0.5, 0.5, 0.5], inside: true }),
    ST({ rpm: 2000, throttle: 1, load: 1, speed: 60, slip: [0.6, 0.6, 0.9, 0.9], surface: 'sand' }), ST({ rpm: 6500, throttle: 0, load: 0, speed: 5 }), ST({ rpm: 800 }), ST({ rpm: 6500, throttle: 1, load: 1, speed: 50, slip: [1, 1, 1, 1], limiter: true, boost: 1, inside: true }),
  ];
  const per = Math.round(0.25 / DT);
  const dur = steps.length * per * DT;
  const r = await render(dur, { car, drive: (a, t, i) => a.update(DT, steps[Math.min(steps.length - 1, Math.floor(i / per))]) });
  const x = r.L, out = [];
  let worstRatio = 0;
  for (let k = 1; k < steps.length; k++) {
    const t = k * per * DT, near = stats(x, t, t + 0.02), before = stats(x, t - 0.08, t - 0.002), after = stats(x, t + 0.1, t + 0.24);
    const ref = Math.max(before.maxDelta, after.maxDelta, 1e-4), ratio = near.maxDelta / ref;
    worstRatio = Math.max(worstRatio, ratio);
    out.push([k, r4(near.maxDelta), r4(ref), r2(ratio)]);
  }
  const s = stats(x), sR = stats(r.R);
  return { eng: id, worstStepRatio: r2(worstRatio), steps: out, maxDelta: r4(s.maxDelta), peakL: r2(s.peak), peakR: r2(sR.peak), nan: s.nan + sR.nan };
}

export async function testShots() {
  const names = ['shift', 'pop', 'crash', 'scrape', 'cone', 'ui', 'uiSelect', 'uiBack', 'count', 'go', 'bank', 'combo', 'fail'];
  const rows = [];
  for (const name of names) for (const k of name === 'combo' ? [1, 8] : name.startsWith('ui') || name === 'count' || name === 'go' || name === 'fail' ? [undefined] : [0.3, 1]) {
    const r = await render(1.8, { car: CARS.v8, drive: (a, t, i) => { if (i === 6) a.play(name, k === undefined ? undefined : { intensity: k }); } });   // engine never started: silent bed
        const t0 = 6 * DT, s = stats(r.L, t0, 1.8), sR = stats(r.R, t0, 1.8), base = stats(r.L, 0.02, t0 - 0.005);
    // duration: last 5 ms block whose rms is > 2.5× idle baseline
    let end = t0; const blk = 240;
    for (let i = Math.floor(t0 * SR); i + blk < r.L.length; i += blk) { let e = 0; for (let j = 0; j < blk; j++) e += r.L[i + j] * r.L[i + j]; if (Math.sqrt(e / blk) > Math.max(0.001, base.rms * 2.5)) end = (i + blk) / SR; }
    const sp = spectrum(r.L, t0, t0 + 0.35, 16384), w = stats(r.L, t0, t0 + 0.25);
    rows.push({ name, k: k === undefined ? '-' : k, peak: r2(Math.max(s.peak, sR.peak)), rms250Db: dB(w.rms), durMs: Math.round((end - t0) * 1000), domHz: Math.round(peakIn(sp, 30, 12000).f), centroid: Math.round(centroid(sp)), nan: s.nan + sR.nan });
  }
  return rows;
}

export async function testWorst() {
  const car = CARS.rotary;
  const r = await render(3.0, { car, vol: { master: 1, engine: 1, tires: 1, sfx: 1 }, drive: (a, t, i) => {
    a.update(DT, ST({ rpm: 9000, throttle: 1, load: 1, speed: 55, slip: [1, 1, 1, 1], boost: 1, limiter: i > 60 && i < 120 }));
    if (i === 40) a.play('crash', { intensity: 1.5 }); if (i === 42 || i === 50 || i === 58) a.play('pop', { intensity: 1.5 });
    if (i === 44) a.play('bank', { intensity: 1 }); if (i === 46) a.play('scrape', { intensity: 1.5 }); if (i === 48) a.play('go'); if (i === 100) a.play('fail');
  } });
  const s = stats(r.L), sR = stats(r.R);
  let over = 0; for (let i = 0; i < r.L.length; i++) if (Math.abs(r.L[i]) >= 0.999 || Math.abs(r.R[i]) >= 0.999) over++;
  return { peakL: r4(s.peak), peakR: r4(sR.peak), rmsDb: dB(s.rms), samplesAtFullScale: over, nan: s.nan + sR.nan, maxDelta: r4(s.maxDelta) };
}

export async function testMix() {   // typical drift: mid revs, rear sliding
  const rows = [];
  for (const [label, st] of [
    ['idle parked', ST({ rpm: 900 })], ['cruise 60 km/h', ST({ rpm: 2800, throttle: 0.25, load: 0.25, speed: 17 })],
    ['drift 90 km/h', ST({ rpm: 6200, throttle: 0.85, load: 0.85, speed: 25, slip: [0.25, 0.3, 0.9, 0.85], boost: 0.8 })],
    ['flat out 200 km/h', ST({ rpm: 7000, throttle: 1, load: 1, speed: 55, boost: 1 })],
    ['drift (hood cam)', ST({ rpm: 6200, throttle: 0.85, load: 0.85, speed: 25, slip: [0.25, 0.3, 0.9, 0.85], boost: 0.8, inside: true })],
  ]) {
    const r = await render(2.4, { car: CARS.i4, drive: (a) => a.update(DT, st) });
    const s = stats(r.L, 1, 2.4), sR = stats(r.R, 1, 2.4), sp = spectrum(r.L, 1, 2.4);
    rows.push({ label, rmsDb: dB(s.rms), rmsRDb: dB(sR.rms), peak: r2(Math.max(s.peak, sR.peak)), centroid: Math.round(centroid(sp)), above4kDb: dB(band(sp, 4000, 16000)) });
  }
  return rows;
}

export async function testTurbo() {
  const car = CARS.i4, rows = [];
  for (const boost of [0, 0.5, 1]) {
    const r = await render(1.6, { car, vol: ENG_ONLY, drive: (a) => a.update(DT, ST({ rpm: 5000, throttle: 1, load: 1, boost })) });
    const sp = spectrum(r.L, 0.6, 1.6), pk = peakIn(sp, 2000, 9500);
    rows.push({ boost, band2k_9kDb: dB(band(sp, 2000, 9500)), whistleHz: Math.round(pk.f), whistleDb: dB(pk.a) });
  }
  // blow-off: lift at t = 1.0 s with boost up; compare 2–6 kHz energy just before and just after
  const r = await render(2.0, { car, vol: ENG_ONLY, drive: (a, t) => a.update(DT, t < 1 ? ST({ rpm: 5500, throttle: 1, load: 1, boost: 1 }) : ST({ rpm: 5200, throttle: 0, load: 0, boost: 0.1 })) });
  const pre = spectrum(r.L, 0.8, 0.97, 8192), post = spectrum(r.L, 1.03, 1.2, 8192), late = spectrum(r.L, 1.7, 1.9, 8192);
  rows.push({ blowoff: true, pre2k_6kDb: dB(band(pre, 2000, 6000)), post2k_6kDb: dB(band(post, 2000, 6000)), late2k_6kDb: dB(band(late, 2000, 6000)), maxDelta: r4(stats(r.L, 0.95, 1.3).maxDelta) });
  return rows;
}

export async function testCpu() {
  // a busy 6 s lap fragment; update() is called 40× per step with slightly different inputs so every parameter moves each call
  let i2 = 0;
  const drive = (a, t, i, k) => { i2++; const w = Math.sin(t * 3 + k * 0.37), u = 0.5 + 0.5 * Math.sin(t * 1.7 + k * 0.11);
    S.rpm = 3500 + 3000 * w + k; S.throttle = u; S.load = u * 0.9; S.speed = 20 + 15 * w; S.slip[0] = u * 0.3; S.slip[1] = u * 0.4; S.slip[2] = u; S.slip[3] = 1 - u;
    S.boost = u; S.limiter = w > 0.95; S.inside = (i >> 6) & 1; S.surface = (i >> 7) & 1 ? 'gravel' : 'road'; a.update(DT, S); };
  const S = ST({});
  const many = await render(6, { car: CARS.i4, drive, reps: 40 });
  const one = await render(20, { car: CARS.i4, drive, reps: 1 });
  // steady state: nothing moves → update should schedule nothing
  const S2 = ST({ rpm: 4000, throttle: 0.6, load: 0.6, speed: 30, slip: [0.2, 0.2, 0.6, 0.6] });
  const still = await render(4, { car: CARS.i4, drive: (a) => a.update(DT, S2), reps: 200 });
  return { updateUs_moving: r2(many.updMs / many.updN * 1000), calls: many.updN, updateUs_steady: r2(still.updMs / still.updN * 1000),
    renderRealtimeX: r1(one.dur / (one.wall / 1000)), renderMsPerSec: r1(one.wall / one.dur), note: 'offline render incl. 62.5 Hz suspend/resume round-trips' };
}


// tone profile: octave-band levels, firing-harmonic and half-order levels, harmonic-to-noise ratio
export async function profile(id, rpm, thr, extra = {}, vol = ENG_ONLY) {
  const car = { ...CARS[id], ...(extra.car || {}) };
  const st = ST({ rpm, throttle: thr, load: thr, ...extra.state });
  const r = await render(2.2, { car, vol, drive: (a) => a.update(DT, st) });
  const s = stats(r.L, 0.8, 2.2), sp = spectrum(r.L, 0.8, 2.2), exp = expectedHz(car, rpm);
  const oct = {}; for (const fc of [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]) oct[fc] = dB(band(sp, fc / 1.414, fc * 1.414));
  const harm = [], cyc = exp / (car.engine === 'rotary' ? 3 * car.cylinders : car.cylinders);
  const ref = peakIn(sp, exp * 0.95, exp * 1.05).a;
  for (let h = 1; h <= 10; h++) harm.push(r1(dB(peakIn(sp, exp * h * 0.97, exp * h * 1.03).a) - dB(ref)));
  const nper = Math.round(exp / cyc), sub = []; for (let k = 1; k < nper; k++) sub.push(Math.round(dB(peakIn(sp, cyc * k - Math.max(2, cyc * 0.2), cyc * k + Math.max(2, cyc * 0.2)).a) - dB(ref)));
  // harmonic (multiples of the cycle frequency, ±1.2 bins... use ±2% ) vs everything else, 60 Hz – 8 kHz
  let ph = 0, pn = 0;
  for (let k = Math.ceil(60 / sp.df); k < 8000 / sp.df; k++) { const f = k * sp.df, m = f / cyc, d = Math.abs(m - Math.round(m)) * cyc; const p = sp.mag[k] * sp.mag[k]; if (d < Math.max(3 * sp.df, f * 0.012)) ph += p; else pn += p; }
  return { id, rpm, thr, rmsDb: dB(s.rms), peak: r2(s.peak), crestDb: r1(dB(s.peak / s.rms)), centroid: Math.round(centroid(sp)), firingDb: dB(ref), harm, sub, hnrDb: r1(10 * Math.log10(ph / pn)), oct };
}

// compact one-line-per-scenario tone summary for every engine (idle / part throttle / overrun / WOT)
export async function brief(linear = false, ids = Object.keys(CARS)) {
  const o = [], was = opts.linear; opts.linear = linear;
  for (const id of ids) { const c = CARS[id];
    for (const [rpm, thr] of [[c.idle, 0.06], [3000, 0.4], [5000, 0], [Math.round(c.redline * 0.85), 1]]) {
      const p = await profile(id, rpm, thr);
      o.push(`${id} ${rpm} thr${thr}: rms ${p.rmsDb} pk ${p.peak} crest ${p.crestDb} cen ${p.centroid} hnr ${p.hnrDb} | harm ${p.harm.slice(0, 6).map(Math.round).join(' ')} | sub ${p.sub.join(' ')} | oct ${Object.values(p.oct).map(Math.round).join(' ')}`);
    } }
  opts.linear = was;
  return o.join('\n');
}

// API behaviour: pause gate, mute, volumes, car swaps (incl. unknown layouts), junk input
export async function testApi() {
  const out = {};
  const drift = ST({ rpm: 5000, throttle: 0.8, load: 0.8, speed: 25, slip: [0.3, 0.3, 0.8, 0.8] });
  let r = await render(3, { car: CARS.i6, drive: (a, t, i) => { a.update(DT, drift);
    if (i === 62) a.suspend(true); if (i === 80) a.play('uiSelect'); if (i === 84) a.play('pop', { intensity: 1 }); if (i === 125) a.suspend(false); } });
  out.pause = { before: dB(stats(r.L, 0.5, 0.95).rms), paused: dB(stats(r.L, 1.2, 1.26).rms), uiWhilePaused: dB(stats(r.L, 1.28, 1.5).rms), pausedLate: dB(stats(r.L, 1.7, 1.95).rms), resumed: dB(stats(r.L, 2.5, 3).rms), maxDelta: r4(stats(r.L, 0.95, 1.2).maxDelta) };
  r = await render(2, { car: CARS.i6, drive: (a, t, i) => { a.update(DT, drift); if (i === 62) a.setMuted(true); } });
  out.mute = { before: dB(stats(r.L, 0.5, 0.95).rms), after: dB(stats(r.L, 1.3, 2).rms) };
  r = await render(2, { car: CARS.i6, drive: (a, t, i) => { a.update(DT, drift); if (i === 62) a.setVolumes({ master: 0.4, engine: 0, tires: 1 }); } });
  out.volumes = { before: dB(stats(r.L, 0.5, 0.95).rms), after: dB(stats(r.L, 1.4, 2).rms), maxDeltaAtChange: r4(stats(r.L, 0.99, 1.1).maxDelta) };
  const cars = [CARS.v8, { engine: 'i5', cylinders: 5, redline: 7000 }, { engine: 'rotary', cylinders: 3, idle: 1000, redline: 9000 }, { engine: 'w16', cylinders: 16, redline: 6500, turbo: true }, {}, CARS.i4];
  let fire = [];
  r = await render(3, { car: CARS.i4, drive: (a, t, i) => { if (i % 31 === 30) { a.setCar(cars[Math.min(cars.length - 1, (i / 31 | 0) - 1)]); fire.push(r2(a.firingHz(6000))); }
    a.update(DT, i === 100 ? { rpm: NaN, throttle: undefined, speed: -30, slip: null, surface: 'ice', boost: 9 } : drift); } });
  const s = stats(r.L), sR = stats(r.R);
  out.cars = { firingHzAt6000: fire, nan: s.nan + sR.nan, peak: r2(Math.max(s.peak, sR.peak)), rmsDb: dB(s.rms) };
  // calls before init must be harmless
  const a = new DriftAudio({ context: new OfflineAudioContext(2, 128, SR) });
  a.setCar(CARS.v12); a.setVolumes({ master: 1 }); a.setMuted(true); a.update(0.016, drift); a.play('pop'); a.suspend(true); a.suspend(false);
  out.preInit = 'ok';
  return out;
}

// idle character: slow envelope wander (lope) and pitch wander
export async function testIdle() {
  const rows = [];
  for (const id of Object.keys(CARS)) {
    const car = CARS[id];
    const r = await render(6, { car, vol: ENG_ONLY, drive: (a) => a.update(DT, ST({ rpm: car.idle, throttle: 0, load: 0.05 })) });
    const blk = Math.round(SR / (expectedHz(car, car.idle) / car.cylinders / (car.engine === 'rotary' ? 3 : 1)));   // one full cycle per block
    const env = []; for (let i = SR; i + blk < r.L.length; i += blk) { let e = 0; for (let j = 0; j < blk; j++) e += r.L[i + j] * r.L[i + j]; env.push(Math.sqrt(e / blk)); }
    const mean = env.reduce((a, b) => a + b, 0) / env.length, sd = Math.sqrt(env.reduce((a, b) => a + (b - mean) * (b - mean), 0) / env.length);
    const s = stats(r.L, 1, 6), sp = spectrum(r.L, 1, 6);
    rows.push({ id, rmsDb: dB(s.rms), peak: r2(s.peak), cycleLevelSpreadPct: r1(sd / mean * 100), minMaxDb: r1(dB(Math.min(...env) / Math.max(...env))), centroid: Math.round(centroid(sp)), b250_2kDb: dB(band(sp, 250, 2000)) });
  }
  return rows;
}

// =============================================================================================================
// Wave 2: the six real cars, map acoustics, surface detail, events, ducking, loudness matrix
export const GAME_CARS = {
  kite: { id: 'kite', engine: 'i4', cylinders: 4, idle: 850, redline: 6800, turbo: true },
  sledge: { id: 'sledge', engine: 'v8', cylinders: 8, idle: 800, redline: 6000, turbo: false },
  brawler: { id: 'brawler', engine: 'v8', cylinders: 8, idle: 750, redline: 7500, turbo: false },
  sturm: { id: 'sturm', engine: 'flat6', cylinders: 6, idle: 900, redline: 9000, turbo: false },
  veloce: { id: 'veloce', engine: 'v8', cylinders: 8, idle: 1000, redline: 7750, turbo: true },
  skoll: { id: 'skoll', engine: 'v8', cylinders: 8, idle: 950, redline: 8500, turbo: true },
};
export const MAP_IDS = ['lot', 'valley', 'heights', 'redrock', 'ring'];
const envBlocks = (x, t0, t1, ms = 5) => { const blk = Math.round(SR * ms / 1000), e = []; for (let i = Math.floor(t0 * SR); i + blk <= Math.min(x.length, t1 * SR); i += blk) { let q = 0; for (let j = 0; j < blk; j++) q += x[i + j] * x[i + j]; e.push(Math.sqrt(q / blk)); } return e; };

// per-car voice: levels, firing line, the order lines that give each layout its character, brightness, idle lope
export async function testCars(ids = Object.keys(GAME_CARS), linear = false) {
  const rows = [], was = opts.linear; opts.linear = linear;
  for (const id of ids) {
    const car = GAME_CARS[id], n = car.cylinders;
    for (const [scen, rpm, thr, boost] of [['idle', car.idle, 0, 0], ['cruise 3000', 3000, 0.4, 0.2], ['overrun 70%', car.redline * 0.7, 0, 0], ['WOT 85%', car.redline * 0.85, 1, 1], ['WOT redline', car.redline, 1, 1]]) {
      const st = ST({ rpm, throttle: thr, load: scen === 'idle' ? 0.06 : thr, boost: car.turbo ? boost : 0 });
      const r = await render(2.6, { car, vol: ENG_ONLY, drive: (a) => a.update(DT, st) });
      const s = stats(r.L, 1, 2.6), sp = spectrum(r.L, 1, 2.6), exp = expectedHz(car, rpm), cyc = exp / n;
      const fire = peakIn(sp, exp * 0.95, exp * 1.05), ord = [];
      for (let k = 1; k <= n * 2; k++) ord.push(Math.round(dB(peakIn(sp, cyc * k - Math.max(2, cyc * 0.2), cyc * k + Math.max(2, cyc * 0.2)).a) - dB(fire.a)));
      const env = envBlocks(r.L, 1, 2.6, 1000 / cyc * 1), mean = env.reduce((a, b) => a + b, 0) / env.length;
      const spread = Math.sqrt(env.reduce((a, b) => a + (b - mean) * (b - mean), 0) / env.length) / mean;
      rows.push({ id, scen, rpm: Math.round(rpm), rmsDb: dB(s.rms), peak: r2(s.peak), expHz: r2(exp), fireHz: r2(fire.f), errPct: r2((fire.f / exp - 1) * 100), centroid: Math.round(centroid(sp)),
        hi2k8kDb: dB(band(sp, 2000, 8000)), lo40_200Db: dB(band(sp, 40, 200)), cycleSpreadPct: r1(spread * 100), orders: ord.join(' '), nan: s.nan });
    }
  }
  opts.linear = was;
  return rows;
}

// a lone impact (no engine, no bed) shows the map's echo pattern; the bed and a drift mix show its tone
export async function testMapEcho(map, o = {}) {
  const st = ST({ rpm: 900, ...o }), P = 150;   // probe after the delay times have settled
  const r = await render(5, { car: GAME_CARS.brawler, vol: { master: 0.8, engine: 0.9, tires: 0, sfx: 0, ambience: 0 }, linear: true,
    drive: (a, t, i) => { if (i === 0) { a.setMap(map); a.tune.engine = a.tune.intake = a.tune.tick = a.tune.crackle = 0; } a.update(DT, st); if (i === P) a.play('pop', { intensity: 0.5 }); } });
  const t0 = P * DT, e = envBlocks(r.L, t0, 5, 4), eR = envBlocks(r.R, t0, 5, 4), pk = Math.max(...e.slice(0, 12)), at = e.indexOf(pk);
  // echoes: local maxima of the block envelope (either channel) that stand proud of their surroundings, timed from the direct peak
  const echoes = [];
  for (let i = at + 12; i < e.length - 3; i++) { const v = Math.max(e[i], eR[i]), a = Math.max(e[i - 3], eR[i - 3]), b = Math.max(e[i + 3], eR[i + 3]), p1 = Math.max(e[i - 1], eR[i - 1]), n1 = Math.max(e[i + 1], eR[i + 1]);
    if (v >= p1 && v > n1 && v > a * 1.5 && v > b * 1.2 && v > pk * 0.004) echoes.push([(i - at) * 4, r1(dB(v / pk)), e[i] > eR[i] ? 'L' : 'R']); }
  let rt = 0; for (let i = at; i < e.length; i++) if (Math.max(e[i], eR[i]) > pk * 0.01) rt = (i - at) * 4;
  const tail = spectrum(r.L, t0 + 0.2, t0 + 0.9, 16384), dir = spectrum(r.L, t0, t0 + 0.085, 4096), wall = o.wallDist || null;
  return { map, enclosure: o.enclosure ?? 'default', wallDist: o.wallDist ?? 'default', expectMs: wall ? Math.round(2 * wall / 343 * 1000) + '/' + Math.round((2 * wall / 343 * 1.43 + 0.011) * 1000) : '-',
    echoesMsDb: echoes.slice(0, 5).map((x) => x.join('/')).join('  '), t40Ms: rt, tailDb: dB(stats(r.L, t0 + 0.2, t0 + 0.9).rms / pk), tailCentroid: Math.round(centroid(tail)), directCentroid: Math.round(centroid(dir)) };
}

export async function testMapBeds() {
  const rows = [];
  for (const map of MAP_IDS) {
    const st = ST({ rpm: 900, water: map === 'valley' ? 1 : undefined });
    const r = await render(9, { car: GAME_CARS.brawler, vol: { master: 0.8, engine: 0, tires: 0, sfx: 0, ambience: 0.8 }, drive: (a, t, i) => { if (i === 0) a.setMap(map); a.update(DT, st); } });
    const s = stats(r.L, 1, 9), sR = stats(r.R, 1, 9), sp = spectrum(r.L, 1, 9), e = envBlocks(r.L, 1, 9, 250), pk = peakIn(sp, 40, 4000);
    rows.push({ map, rmsDb: dB(s.rms), rmsRDb: dB(sR.rms), peak: r2(Math.max(s.peak, sR.peak)), gustRangeDb: r1(dB(Math.max(...e) / Math.min(...e))), centroid: Math.round(centroid(sp)), lo40_200Db: dB(band(sp, 40, 200)),
      mid200_2kDb: dB(band(sp, 200, 2000)), hi2k_10kDb: dB(band(sp, 2000, 10000)), strongestLineHz: r1(pk.f), nan: s.nan });
  }
  // valley river follows `water`
  for (const water of [0, 0.5, 1]) { const st = ST({ rpm: 900, water }); const r = await render(4, { car: GAME_CARS.brawler, vol: { master: 0.8, engine: 0, tires: 0, sfx: 0, ambience: 0.8 }, drive: (a, t, i) => { if (i === 0) a.setMap('valley'); a.update(DT, st); } });
    const sp = spectrum(r.L, 1.5, 4); rows.push({ map: 'valley water=' + water, rmsDb: dB(stats(r.L, 1.5, 4).rms), mid200_2kDb: dB(band(sp, 200, 2000)) }); }
  return rows;
}

// the same drift in each place: overall tone, what enclosure does, and how loud it ends up
export async function testMapTone(carId = 'brawler') {
  const rows = [], car = GAME_CARS[carId];
  for (const map of ['none', ...MAP_IDS]) for (const enc of [0, 1]) {
    const st = ST({ rpm: car.redline * 0.75, throttle: 0.85, load: 0.85, speed: 25, slip: [0.25, 0.3, 0.9, 0.85], enclosure: enc });
    const r = await render(3.2, { car, drive: (a, t, i) => { if (i === 0) a.setMap(map); a.update(DT, st); } });
    const s = stats(r.L, 1.4, 3.2), sR = stats(r.R, 1.4, 3.2), sp = spectrum(r.L, 1.4, 3.2);
    rows.push({ map, enc, rmsDb: dB(s.rms), peak: r2(Math.max(s.peak, sR.peak)), centroid: Math.round(centroid(sp)), boom90_190Db: dB(band(sp, 90, 190)), mid300_3kDb: dB(band(sp, 300, 3000)), hi4k_16kDb: dB(band(sp, 4000, 16000)), nan: s.nan + sR.nan });
  }
  return rows;
}

export async function testSurfaces2() {
  const out = { wet: [], loose: [], kerb: [], slide: [] };
  const T = TIRE_ONLY;
  for (const [wet, speed, slip] of [[0, 30, 0], [0.5, 30, 0], [1, 30, 0], [1, 12, 0], [0, 22, 0.7], [1, 22, 0.7]]) {
    const st = ST({ speed, slip: [slip * 0.4, slip * 0.4, slip, slip], wet });
    const r = await render(2, { vol: T, drive: (a) => a.update(DT, st) });
    const sp = spectrum(r.L, 0.8, 2), pk = peakIn(sp, 400, 2500);
    out.wet.push({ wet, speed, slip, rmsDb: dB(stats(r.L, 0.8, 2).rms), hiss3k_12kDb: dB(band(sp, 3000, 12000)), squealBand600_1600Db: dB(band(sp, 600, 1600)), squealHz: Math.round(pk.f), centroid: Math.round(centroid(sp)) });
  }
  for (const [surface, speed, slip] of [['snow', 15, 0], ['snow', 15, 0.6], ['gravel', 20, 0], ['gravel', 20, 0.6], ['dirt', 20, 0.6], ['grass', 20, 0.6], ['sand', 20, 0.6], ['road', 20, 0.6]]) {
    const st = ST({ speed, slip: [slip * 0.5, slip * 0.5, slip, slip], surface });
    const r = await render(3, { vol: T, drive: (a) => a.update(DT, st) });
    const s = stats(r.L, 0.8, 3), sp = spectrum(r.L, 0.8, 3), e = envBlocks(r.L, 0.8, 3, 10);
    out.loose.push({ surface, speed, slip, rmsDb: dB(s.rms), peak: r2(s.peak), crestDb: r1(dB(s.peak / s.rms)), centroid: Math.round(centroid(sp)), lo: dB(band(sp, 60, 400)), mid: dB(band(sp, 400, 2500)), hi: dB(band(sp, 2500, 12000)),
      tonalDb: r1(dB(peakIn(sp, 500, 2000).a) - dB(band(sp, 500, 2000))), burstiness: r1(dB(Math.max(...e) / (e.slice().sort((a, b) => a - b)[e.length >> 1]))) });
  }
  // half the car on gravel, half on the road
  { const st = ST({ speed: 20, slip: [0.5, 0.5, 0.5, 0.5], surfaces: ['road', 'gravel', 'road', 'gravel'] }); const r = await render(2, { vol: T, drive: (a) => a.update(DT, st) }); const sp = spectrum(r.L, 0.8, 2);
    out.loose.push({ surface: 'road|gravel split', speed: 20, slip: 0.5, rmsDb: dB(stats(r.L, 0.8, 2).rms), mid: dB(band(sp, 400, 2500)), hi: dB(band(sp, 2500, 12000)) }); }
  for (const [speed, surfaces] of [[9, ['kerb', 'road', 'kerb', 'road']], [18, ['kerb', 'road', 'kerb', 'road']], [36, ['kerb', 'road', 'kerb', 'road']], [36, ['road', 'kerb', 'road', 'kerb']], [36, ['road', 'road', 'road', 'road']]]) {
    const st = ST({ speed, surfaces });
    const r = await render(2, { vol: T, drive: (a) => a.update(DT, st) });
    const sp = spectrum(r.L, 0.8, 2), exp = speed / 0.6, pk = peakIn(sp, exp * 0.6, exp * 1.5), L = stats(r.L, 0.8, 2), R = stats(r.R, 0.8, 2);
    out.kerb.push({ speed, side: surfaces[0] === 'kerb' ? 'left' : surfaces[1] === 'kerb' ? 'right' : 'none', expHz: r1(exp), rumbleHz: r1(pk.f), rumbleDb: dB(pk.a), rmsLDb: dB(L.rms), rmsRDb: dB(R.rms), lo30_300Db: dB(band(sp, 30, 300)), mid300_2kDb: dB(band(sp, 300, 2000)) });
  }
  for (const [kind, extra] of [['lateral', { spin: 0, lock: 0 }], ['wheelspin', { spin: [0, 0, 1, 1], lock: 0 }], ['lock-up', { spin: 0, lock: [0, 0, 1, 1] }], ['handbrake field only', { handbrake: 1 }], ['no fields, full throttle', { throttle: 1 }]]) {
    const st = ST({ speed: 22, slip: [0.1, 0.1, 0.8, 0.8], ...extra });
    const r = await render(3, { vol: T, drive: (a) => a.update(DT, st) });
    const sp = spectrum(r.L, 1, 3), pk = peakIn(sp, 400, 2500), e = envBlocks(r.L, 1, 3, 2);
    // envelope spectrum: judder shows as a line near 31 Hz
    const N = 1024, re = new Float64Array(N), im = new Float64Array(N), m = e.reduce((a, b) => a + b, 0) / e.length; for (let i = 0; i < N; i++) re[i] = i < e.length ? (e[i] - m) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)) : 0; fft(re, im);
    let jb = 1; for (let k = Math.round(20 / (500 / N)); k < 45 / (500 / N); k++) if (Math.hypot(re[k], im[k]) > Math.hypot(re[jb], im[jb])) jb = k;
    out.slide.push({ kind, rmsDb: dB(stats(r.L, 1, 3).rms), squealHz: Math.round(pk.f), tonalDb: r1(dB(pk.a) - dB(band(sp, 400, 2500))), noise3k_10kDb: dB(band(sp, 3000, 10000)), centroid: Math.round(centroid(sp)), judderHz: r1(jb * 500 / N), judderDepthPct: r1(Math.hypot(re[jb], im[jb]) * 4 / N / m * 100) });
  }
  return out;
}

export async function testEvents2() {
  const rows = [];
  const list = [['crash', { intensity: 1 }], ['crash', { intensity: 1, wall: 'guardrail' }], ['crash', { intensity: 1, wall: 'concrete' }], ['crash', { intensity: 1, wall: 'metal' }], ['crash', { intensity: 1, wall: 'tire' }], ['tirewall', { intensity: 0.6 }],
    ['scrape', { intensity: 1, wall: 'guardrail' }], ['scrape', { intensity: 1, wall: 'concrete' }], ['scrape', { intensity: 1, wall: 'steel' }], ['scrape', { intensity: 1, wall: 'tire' }],
    ['crash', { intensity: 1, wall: 'guardrail', pan: -1 }], ['handbrake', undefined], ['handbrakeOff', undefined], ['clutch', undefined], ['pop', { intensity: 1 }], ['backfire', { intensity: 1 }], ['combo', { intensity: 0.25 }], ['combo', { intensity: 1 }], ['combo', { mult: 5 }]];
  for (const [name, o] of list) {
    const r = await render(2.2, { car: GAME_CARS.brawler, drive: (a, t, i) => { if (i === 6) a.play(name, o); } });
    const t0 = 6 * DT, s = stats(r.L, t0, 2.2), sR = stats(r.R, t0, 2.2);
    const e = envBlocks(r.L, t0, 2.2, 5), eR = envBlocks(r.R, t0, 2.2, 5); let end = 0; for (let i = 0; i < e.length; i++) if (Math.max(e[i], eR[i]) > 0.001) end = (i + 1) * 5;
    const sp = spectrum(r.L.map((v, i) => v + r.R[i]), t0, t0 + 0.4, 16384), w = stats(r.L, t0, t0 + 0.25), wR = stats(r.R, t0, t0 + 0.25);
    // ring: how long the 250 Hz – 3 kHz band stays within 30 dB of its own peak (metal rings, concrete and rubber do not)
    let ring = 0; { const N = 2048, hop = 480; let pk = 0; const lv = []; for (let a = Math.floor(t0 * SR); a + N < r.L.length; a += hop) { const q = spectrum(r.L.map((v, i) => v + r.R[i]), a / SR, (a + N) / SR, N); const b = band(q, 250, 3000); lv.push(b); if (b > pk) pk = b; } for (let i = 0; i < lv.length; i++) if (lv[i] > pk * 0.0316) ring = (i + 1) * 10; }
    rows.push({ name, o: o ? Object.entries(o).filter((x) => x[0] !== 'intensity').map((x) => x.join('=')).join(',') || 'k=' + o.intensity : '-', peak: r2(Math.max(s.peak, sR.peak)), rms250Db: dB(Math.max(w.rms, wR.rms)), LminusRDb: r1(dB(w.rms) - dB(wR.rms)), durMs: end,
      ring30Ms: ring, domHz: Math.round(peakIn(sp, 30, 12000).f), centroid: Math.round(centroid(sp)), lo: dB(band(sp, 30, 250)), mid: dB(band(sp, 250, 3000)), hi: dB(band(sp, 3000, 14000)), nan: s.nan + sR.nan });
  }
  return rows;
}

// stingers push the world down: sfx volume is 0 here so only the dip is left to measure
export async function testDuck() {
  const rows = [], car = GAME_CARS.kite;
  for (const name of ['bank', 'fail', 'go', 'count', 'combo', 'uiSelect']) {
    const st = ST({ rpm: 5500, throttle: 0.8, load: 0.8, speed: 25, slip: [0.2, 0.2, 0.7, 0.7], boost: 0.7 });
    const r = await render(3, { car, vol: { master: 0.8, engine: 0.85, tires: 0.8, sfx: 0, ambience: 0.8 }, drive: (a, t, i) => { a.update(DT, st); if (i === 80) a.play(name, { intensity: 1 }); } });
    const t0 = 80 * DT, e = envBlocks(r.L, t0 - 0.4, t0 + 1.4, 40), ref = e.slice(0, 9).reduce((a, b) => a + b, 0) / 9; let mn = 1e9, at = 0, back = 0;
    for (let i = 10; i < e.length; i++) { if (e[i] < mn) { mn = e[i]; at = (i - 10) * 40; } }
    for (let i = e.length - 1; i >= 10; i--) if (e[i] < ref * 0.92) { back = (i - 9) * 40; break; }
    rows.push({ name, beforeDb: dB(ref), dipDb: r1(dB(mn / ref)), dipAtMs: at, recoveredMs: back, maxDelta: r4(stats(r.L, t0 - 0.02, t0 + 0.1).maxDelta), refDelta: r4(stats(r.L, t0 - 0.4, t0 - 0.05).maxDelta) });
  }
  return rows;
}

// loudness consistency: the same drift, idle and flat-out run for every car on every map
export async function testMatrix(scen = 'drift', maps = MAP_IDS) {
  const rows = [];
  for (const id of Object.keys(GAME_CARS)) { const car = GAME_CARS[id], row = { car: id };
    for (const map of maps) {
      const st = scen === 'idle' ? ST({ rpm: car.idle, load: 0.06 }) : scen === 'flat' ? ST({ rpm: car.redline * 0.95, throttle: 1, load: 1, speed: 55, boost: 1 })
        : ST({ rpm: car.redline * 0.8, throttle: 0.85, load: 0.85, speed: 25, slip: [0.25, 0.3, 0.9, 0.85], boost: 0.8 });
      const r = await render(2.8, { car, drive: (a, t, i) => { if (i === 0) a.setMap(map); a.update(DT, st); } });
      const s = stats(r.L, 1.3, 2.8), sR = stats(r.R, 1.3, 2.8);
      row[map] = dB(Math.sqrt((s.rms * s.rms + sR.rms * sR.rms) / 2)) + '/' + r2(Math.max(s.peak, sR.peak));
    }
    rows.push(row); }
  return rows;
}

export async function testWorst2() {
  const out = [];
  for (const [id, map] of [['skoll', 'redrock'], ['veloce', 'valley'], ['sledge', 'ring'], ['kite', 'lot']]) {
    const car = GAME_CARS[id];
    const r = await render(3.4, { car, vol: { master: 1, engine: 1, tires: 1, sfx: 1, ambience: 1 }, drive: (a, t, i) => {
      if (i === 0) a.setMap(map);
      a.update(DT, ST({ rpm: car.redline, throttle: i > 150 ? 0 : 1, load: 1, speed: 55, slip: [1, 1, 1, 1], boost: 1, limiter: i > 60 && i < 120, enclosure: 1, wallDist: 8, wet: 1, water: 1, surfaces: ['kerb', 'gravel', 'kerb', 'gravel'], spin: 1, handbrake: i > 90 ? 1 : 0, clutch: i === 95 }));
      if (i === 40) a.play('crash', { intensity: 1.5, wall: 'steel' }); if (i === 42 || i === 50 || i === 58) a.play('backfire', { intensity: 1.5 });
      if (i === 44) a.play('bank', { intensity: 1 }); if (i === 46) a.play('scrape', { intensity: 1.5, wall: 'guardrail' }); if (i === 48) a.play('go'); if (i === 100) a.play('fail'); if (i === 110) a.play('crash', { intensity: 1.5, wall: 'concrete' });
    } });
    const s = stats(r.L), sR = stats(r.R); let over = 0; for (let i = 0; i < r.L.length; i++) if (Math.abs(r.L[i]) >= 0.999 || Math.abs(r.R[i]) >= 0.999) over++;
    out.push({ car: id, map, peakL: r4(s.peak), peakR: r4(sR.peak), rmsDb: dB(s.rms), samplesAtFullScale: over, nan: s.nan + sR.nan });
  }
  return out;
}

export async function testCpu2() {
  const out = [];
  const S = ST({ surfaces: ['road', 'road', 'road', 'road'], spin: [0, 0, 0, 0], lock: [0, 0, 0, 0] });
  const SF = ['road', 'kerb', 'gravel', 'snow', 'grass'];
  const drive = (map) => (a, t, i, k) => { if (i === 0 && k === 0) a.setMap(map); const w = Math.sin(t * 3 + k * 0.37), u = 0.5 + 0.5 * Math.sin(t * 1.7 + k * 0.11);
    S.rpm = 3500 + 3000 * w + k; S.throttle = u; S.load = u * 0.9; S.speed = 20 + 15 * w; S.slip[0] = u * 0.3; S.slip[1] = u * 0.4; S.slip[2] = u; S.slip[3] = 1 - u; S.boost = u; S.limiter = w > 0.95; S.inside = (i >> 6) & 1;
    S.surfaces[1] = SF[(i >> 5) % 5]; S.surfaces[3] = SF[(i >> 4) % 5]; S.spin[2] = u; S.lock[3] = 1 - u; S.wet = u; S.enclosure = 0.5 + 0.5 * w; S.wallDist = 20 + 15 * w; S.water = u; S.handbrake = 0; a.update(DT, S); };
  const many = await render(6, { car: GAME_CARS.veloce, drive: drive('valley'), reps: 40 });
  const S2 = ST({ rpm: 4000, throttle: 0.6, load: 0.6, speed: 30, slip: [0.2, 0.2, 0.6, 0.6], wet: 0.5, enclosure: 0.4 });
  const still = await render(4, { car: GAME_CARS.veloce, drive: (a, t, i, k) => { if (i === 0 && k === 0) a.setMap('valley'); a.update(DT, S2); }, reps: 200 });
  out.push({ updateUs_moving: r2(many.updMs / many.updN * 1000), updateUs_steady: r2(still.updMs / still.updN * 1000) });
  for (const map of ['none', ...MAP_IDS]) { const one = await render(12, { car: GAME_CARS.veloce, drive: drive(map), reps: 1 }); out.push({ map, renderMsPerSec: r1(one.wall / one.dur), realtimeX: r1(one.dur / (one.wall / 1000)) }); }
  { const ctx = new OfflineAudioContext(2, 128, SR), a = new DriftAudio({ context: ctx }); let t0 = performance.now(); a.init(); const init = performance.now() - t0; t0 = performance.now(); for (const id of Object.keys(GAME_CARS)) a.setCar(GAME_CARS[id]); const sc = (performance.now() - t0) / 6; t0 = performance.now(); for (const m of MAP_IDS) a.setMap(m); out.push({ initMs: r1(init), setCarMs: r2(sc), setMapMs: r2((performance.now() - t0) / 5) }); }
  return out;
}

// =============================================================================================================
// Play-test round: silent menus, clean resume, gearbox and limiter manners, cars/maps this file has never met
const nz = (x, t0, t1) => { let n = 0, mx = 0; for (let i = Math.floor(t0 * SR); i < Math.min(x.length, t1 * SR); i++) { const a = Math.abs(x[i]); if (a > 0) n++; if (a > mx) mx = a; } return [n, mx]; };
export async function testPause() {
  const out = {}, car = GAME_CARS.skoll, FULL = { master: 0.8, engine: 0.85, tires: 0.8, sfx: 0.9, ambience: 0.8 }, NOUI = { ...FULL, sfx: 0 };
  const drift = ST({ rpm: 7800, throttle: 0.9, load: 0.9, speed: 28, slip: [0.3, 0.3, 0.9, 0.9], boost: 0.9, enclosure: 1, wallDist: 40, water: 1 });
  const idle = ST({ rpm: 950, load: 0.06 });
  // 1. nothing before the first update(): init + car + every map in turn must leave the output at digital zero
  let r = await render(1.5, { car, vol: FULL, drive: (a, t, i) => { if (i % 10 === 0) a.setMap(MAP_IDS[(i / 10) % 5]); if (i === 25) a.setCar(GAME_CARS.sledge); } });
  out.beforeFirstUpdate = { nonZeroSamples: nz(r.L, 0, 1.5)[0] + nz(r.R, 0, 1.5)[0] };
  // 2. loud drift in an echoing canyon → suspend → menu sounds → resume at idle (as the garage would)
  const P = 62, Rz = 190;
  const run = async (vol) => render(5, { car, vol, drive: (a, t, i) => { if (i === 0) a.setMap('valley'); if (i === P) a.suspend(true); if (i === Rz) a.suspend(false);
    if (i < P) a.update(DT, drift); else if (i >= Rz) a.update(DT, idle); else a.update(DT, drift);   // update() while suspended must be ignored
    if (i === P + 12) a.play('uiSelect'); if (i === P + 40) a.play('bank', { intensity: 1 }); if (i === P + 30) a.play('pop', { intensity: 1 }); if (i === P + 31) a.play('crash', { intensity: 1 }); } });
  r = await run(NOUI);
  const tp = P * DT, tr = Rz * DT, zero = nz(r.L, tp + 0.08, tr), zeroR = nz(r.R, tp + 0.08, tr);
  out.pause = { beforeDb: dB(stats(r.L, 0.4, tp).rms), at40msDb: dB(stats(r.L, tp + 0.03, tp + 0.05).rms), nonZeroSamplesFrom80ms: zero[0] + zeroR[0], maxAbsFrom80ms: Math.max(zero[1], zeroR[1]),
    fadeMaxDelta: r4(stats(r.L, tp, tp + 0.08).maxDelta), steadyMaxDelta: r4(stats(r.L, 0.5, tp).maxDelta) };
  const e = envBlocks(r.L, tr, 5, 10), fin = stats(r.L, 4, 5).rms; let t90 = 0; for (let i = 0; i < e.length; i++) if (e[i] > fin * 0.9) { t90 = i * 10; break; }
  // stale-voice check: the drift's firing line (skoll 7800 rpm = 520 Hz) must not reappear when the gate opens on an idling engine
  const sp = spectrum(r.L, tr, tr + 0.17, 8192), stale = peakIn(sp, 500, 540), idleLine = peakIn(sp, 55, 72);
  out.resume = { first30msDb: dB(stats(r.L, tr, tr + 0.03).rms), t90Ms: t90, settledDb: dB(fin), maxDelta: r4(stats(r.L, tr, tr + 0.3).maxDelta), settledMaxDelta: r4(stats(r.L, 4, 5).maxDelta),
    staleDriftLineDb: dB(stale.a), idleFiringLineDb: dB(idleLine.a), peakFirst300ms: r2(stats(r.L, tr, tr + 0.3).peak), peakSettled: r2(stats(r.L, 4, 5).peak) };
  r = await run(FULL);
  out.uiWhilePaused = { selectDb: dB(stats(r.L, tp + 12 * DT, tp + 12 * DT + 0.2).rms), bankDb: dB(stats(r.L, tp + 40 * DT, tp + 40 * DT + 0.4).rms), popAndCrashWindowDb: dB(stats(r.L, tp + 30 * DT, tp + 38 * DT).rms) };
  // 3. the game just stops calling update() (no suspend): the watchdog has to clear the car out
  r = await render(3, { car, vol: NOUI, drive: (a, t, i) => { if (i === 0) a.setMap('valley'); if (i < 62) a.update(DT, drift); if (i === 62 + 30) a._watch(); } });
  const w = nz(r.L, 62 * DT + 0.48 + 0.3, 3);
  out.watchdog = { droneBeforeDb: dB(stats(r.L, 62 * DT + 0.1, 62 * DT + 0.45).rms), after300msDb: dB(stats(r.L, 62 * DT + 0.78, 62 * DT + 0.9).rms), lateDb: dB(stats(r.L, 2.6, 3).rms), note: 'tail is the canyon echo/reverb ringing out, then silence' };
  return out;
}

export async function testShift() {
  const rows = [];
  for (const [label, car, pre, post, o, name] of [
    ['upshift, dir sent', GAME_CARS.brawler, { rpm: 7200, throttle: 1, load: 1 }, { rpm: 5300, throttle: 1, load: 1 }, { dir: 1 }, 'shift'],
    ['upshift, inferred', GAME_CARS.brawler, { rpm: 7200, throttle: 1, load: 1 }, { rpm: 5300, throttle: 1, load: 1 }, undefined, 'shift'],
    ['upshift turbo (kite)', GAME_CARS.kite, { rpm: 6500, throttle: 1, load: 1, boost: 1 }, { rpm: 4800, throttle: 1, load: 1, boost: 0.8 }, { dir: 1 }, 'shift'],
    ['downshift, dir sent', GAME_CARS.brawler, { rpm: 3600, throttle: 0.1, load: 0.1 }, { rpm: 5200, throttle: 0.1, load: 0.1 }, { dir: -1 }, 'shift'],
    ['downshift, inferred', GAME_CARS.brawler, { rpm: 3600, throttle: 0.1, load: 0.1 }, { rpm: 5200, throttle: 0.1, load: 0.1 }, undefined, 'shift'],
    ['shiftDown alias', GAME_CARS.sturm, { rpm: 4500, throttle: 0, load: 0 }, { rpm: 6400, throttle: 0, load: 0 }, undefined, 'shiftDown'],
    ['no rpm change (unknown)', GAME_CARS.brawler, { rpm: 5000, throttle: 0.6, load: 0.6 }, { rpm: 5000, throttle: 0.6, load: 0.6 }, undefined, 'shift'],
  ]) {
    const S0 = ST({ speed: 30, ...pre }), S1 = ST({ speed: 30, ...post }), P = 100;
    // the revs move to the new gear's over ~80 ms, as the vehicle model does when the clutch closes
    const r = await render(3.2, { car, vol: ENG_ONLY, drive: (a, t, i) => { const k = Math.min(1, Math.max(0, (i - P - 4) / 5)); S1.rpm = pre.rpm + (post.rpm - pre.rpm) * k; a.update(DT, i <= P ? S0 : S1); if (i === P) a.play(name, o); } });
    const t0 = P * DT, e = envBlocks(r.L, t0 - 0.5, t0 + 0.8, 10), ref = e.slice(0, 45).reduce((a, b) => a + b, 0) / 45, after = e.slice(-30).reduce((a, b) => a + b, 0) / 30;
    let mn = 1e9, mnAt = 0, mx = 0, mxAt = 0, gap = 0; for (let i = 50; i < e.length - 30; i++) { if (e[i] < mn) { mn = e[i]; mnAt = (i - 50) * 10; } if (e[i] > mx) { mx = e[i]; mxAt = (i - 50) * 10; } if (i < 75 && e[i] < ref * 0.5) gap += 10; }
    const pre3k = spectrum(r.L, t0 - 0.4, t0 - 0.05, 4096), at3k = spectrum(r.L, t0, t0 + 0.25, 4096);
    rows.push({ label, beforeDb: dB(ref), gapDb: r1(dB(mn / ref)), gapAtMs: mnAt, gapBelow6dBMs: gap, kickDb: r1(dB(mx / Math.max(ref, after))), kickAtMs: mxAt, afterDb: dB(after),
      mid300_1500Db: r1(dB(band(at3k, 300, 1500)) - dB(band(pre3k, 300, 1500))), hf3k_10kDb: r1(dB(band(at3k, 3000, 10000)) - dB(band(pre3k, 3000, 10000))),
      maxDelta: r4(stats(r.L, t0, t0 + 0.3).maxDelta), steadyMaxDelta: r4(stats(r.L, t0 - 0.5, t0).maxDelta), peak: r2(stats(r.L, t0, t0 + 0.4).peak), nan: stats(r.L).nan });
  }
  return rows;
}

export async function testLimiter2() {
  const rows = [];
  for (const [id, mode] of [['kite', 'held'], ['sledge', 'held'], ['skoll', 'held'], ['brawler', 'flicker'], ['brawler', 'bounce'], ['brawler', 'off']]) {
    const car = GAME_CARS[id];
    // held: flag stays on. flicker: flag alternates every physics frame. bounce: 0.25 s on / 0.1 s off, revs sagging 4 % (a bad auto box)
    const r = await render(4, { car, vol: ENG_ONLY, drive: (a, t, i) => { const on = mode === 'held' ? true : mode === 'flicker' ? i % 2 === 0 : mode === 'bounce' ? (t % 0.35) < 0.25 : false;
      a.update(DT, ST({ rpm: car.redline * (mode === 'bounce' && !on ? 0.96 : 1), throttle: 1, load: on ? 0.3 : 1, limiter: on, boost: car.turbo ? 1 : 0 })); } });
    const hop = 48, n = Math.floor((r.L.length - SR) / hop), N = 4096, re = new Float64Array(N), im = new Float64Array(N), env = new Float64Array(n);
    let mean = 0; for (let i = 0; i < n; i++) { let q = 0; for (let j = 0; j < hop * 4; j++) { const v = r.L[SR + i * hop + j] || 0; q += v * v; } env[i] = Math.sqrt(q / (hop * 4)); mean += env[i]; } mean /= n;
    const sorted = Array.from(env).sort((a, b) => a - b), lo = sorted[Math.floor(n * 0.05)], hi = sorted[Math.floor(n * 0.95)];
    for (let i = 0; i < N; i++) re[i] = i < n ? (env[i] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / Math.min(n, N))) : 0;
    fft(re, im); const df = 1000 / N; let bk = Math.ceil(4 / df); for (let k = bk; k < 60 / df; k++) if (Math.hypot(re[k], im[k]) > Math.hypot(re[bk], im[bk])) bk = k;
    let rough = 0, tot = 0; for (let k = Math.ceil(4 / df); k < 200 / df; k++) { const p = re[k] * re[k] + im[k] * im[k]; tot += p; if (k * df > 40) rough += p; }
    const s = stats(r.L, 1, 4), sp = spectrum(r.L, 1, 4);
    rows.push({ car: id, mode, chopHz: r1(bk * df), swingDb: r1(dB(lo / hi)), envAbove40HzPct: r1(100 * rough / tot), rmsDb: dB(s.rms), peak: r2(s.peak), crestDb: r1(dB(s.peak / s.rms)), centroid: Math.round(centroid(sp)), hi3k_10kDb: dB(band(sp, 3000, 10000)), nan: s.nan });
  }
  return rows;
}

// cars and maps nobody has tuned: generic layouts, a voice override, an unknown map id
export async function testGeneric() {
  const out = { cars: [], maps: [] };
  const list = [['v12 supercar', { id: 'aurora', engine: 'v12', cylinders: 12, idle: 1000, redline: 9000, turbo: false }], ['v10 supercar', { id: 'tempest', engine: 'v10', cylinders: 10, idle: 1000, redline: 8700, turbo: false }],
    ['v12 + voice override', { id: 'aurora', engine: 'v12', cylinders: 12, idle: 1000, redline: 9000, voice: { tilt: 10, burble: 0.8, lope: 0.05 } }], ['i6 turbo', { id: 'x', engine: 'i6', cylinders: 6, idle: 800, redline: 7000, turbo: true }],
    ['v6', { engine: 'v6', cylinders: 6, redline: 7000 }], ['rotary turbo', { engine: 'rotary', cylinders: 2, idle: 900, redline: 9000, turbo: true }], ['unknown v8 (new car)', { id: 'newv8', engine: 'v8', cylinders: 8, idle: 800, redline: 7000 }],
    ['voice by name', { id: 'newcar', engine: 'v8', cylinders: 8, idle: 900, redline: 8200, turbo: true, voice: 'skoll' }], ['w16 (unknown layout)', { engine: 'w16', cylinders: 16, idle: 900, redline: 6700, turbo: true }], ['i5', { engine: 'i5', cylinders: 5, redline: 7000, turbo: true }]];
  for (const [label, car] of list) {
    const row = { label };
    for (const [scen, f, thr] of [['idle', 0, 0], ['wot85', 0.85, 1]]) {
      let fire = 0, idleRpm = 0, red = 0;
      const r = await render(2.4, { car, vol: ENG_ONLY, drive: (a, t, i) => { if (i === 0) { idleRpm = a.car.idle; red = a.car.redline; } const rpm = f ? red * f : idleRpm; fire = a.firingHz(rpm); a.update(DT, ST({ rpm, throttle: thr, load: f ? 1 : 0.06, boost: car.turbo ? thr : 0 })); } });
      const s = stats(r.L, 1, 2.4), sp = spectrum(r.L, 1, 2.4), pk = peakIn(sp, fire * 0.95, fire * 1.05);
      row[scen] = `${dB(s.rms)} dB pk ${r2(s.peak)} fire ${r1(pk.f)}/${r1(fire)} Hz cen ${Math.round(centroid(sp))}` + (s.nan ? ' NaN!' : '');
    }
    out.cars.push(row);
  }
  for (const [label, id, o] of [['unknown id', 'circuit', undefined], ['like valley', 'circuit', { like: 'valley' }], ['own preset', 'circuit', { slap: 0.4, wallDist: 15, beds: ['wind', 'leaves'], shelf: -2 }], ['empty id', '', undefined]]) {
    const st = ST({ rpm: 6000, throttle: 0.85, load: 0.85, speed: 25, slip: [0.25, 0.3, 0.9, 0.85] });
    let env = null; const r = await render(3, { car: GAME_CARS.brawler, drive: (a, t, i) => { if (i === 0) { a.setMap(id, o); env = { map: a.map, slap: a.env.slap, wall: a.env.wall, beds: a.env.beds.join('+') }; } a.update(DT, st); } });
    const s = stats(r.L, 1.4, 3); out.maps.push({ label, ...env, rmsDb: dB(s.rms), peak: r2(s.peak), nan: s.nan });
  }
  return out;
}

// Wave 3: recorded audio. One pass: every car (idle / part / full / redline / overrun), tires, hits, beds.
export async function testSamples() {
  const was = opts.samples; opts.samples = true; const out = { cars: [], misc: [] };
  const CARS9 = { ...GAME_CARS, roan: { id: 'roan', engine: 'v8', cylinders: 8, idle: 800, redline: 6500 }, lama: { id: 'lama', engine: 'v12', cylinders: 12, idle: 900, redline: 6800 }, tempesta: { id: 'tempesta', engine: 'v12', cylinders: 12, idle: 950, redline: 8700 } };
  for (const id of Object.keys(CARS9)) { const car = CARS9[id], row = { id };
    for (const [scen, f, thr] of [['idle', 0, 0], ['part', 0.45, 0.4], ['wot85', 0.85, 1], ['redline', 1, 1], ['overrun', 0.7, 0]]) {
      let rec = false; const st = ST({ rpm: f ? car.redline * f : car.idle, throttle: thr, load: f ? thr : 0.06, boost: car.turbo ? thr : 0 });
      const r = await render(2.4, { car, vol: ENG_ONLY, drive: (a) => { rec = !!a.eng.smp; a.update(DT, st); } });
      const s = stats(r.L, 1, 2.4), sp = spectrum(r.L, 1, 2.4);
      row[scen] = `${dB(s.rms)}/${r2(s.peak)} c${Math.round(centroid(sp))}` + (s.nan ? ' NaN' : '') + (rec ? '' : ' SYNTH');
    }
    // sweep: level must move smoothly through the band crossfades (largest step between 100 ms blocks)
    const r = await render(5, { car, vol: ENG_ONLY, drive: (a, t) => a.update(DT, ST({ rpm: car.idle + (car.redline - car.idle) * Math.min(1, t / 4.5), throttle: 1, load: 1 })) });
    const e = envBlocks(r.L, 0.5, 4.5, 100); let step = 0, mn = 1e9, mx = 0; for (let i = 1; i < e.length; i++) { step = Math.max(step, Math.abs(dB(e[i] / e[i - 1]))); mn = Math.min(mn, e[i]); mx = Math.max(mx, e[i]); }
    row.sweep = `maxStep ${r1(step)} dB, range ${r1(dB(mx / mn))} dB, maxΔ ${r4(stats(r.L).maxDelta)}`;
    out.cars.push(row); }
  const m = async (label, o, t0 = 1, t1 = 2.4) => { const r = await render(2.6, o); const s = stats(r.L, t0, t1), sR = stats(r.R, t0, t1), sp = spectrum(r.L, t0, t1, 16384); out.misc.push(`${label}: ${dB(s.rms)}/${dB(sR.rms)} dB pk ${r2(Math.max(s.peak, sR.peak))} cen ${Math.round(centroid(sp))}` + (s.nan + sR.nan ? ' NaN' : '') + (r.audio.smpCore ? '' : ' NO-SAMPLES')); };
  for (const [label, st] of [['squeal lateral', { speed: 22, slip: [0.2, 0.2, 0.8, 0.8], spin: 0, lock: 0 }], ['squeal spin', { speed: 22, slip: [0.1, 0.1, 0.9, 0.9], spin: 1, lock: 0 }], ['skid lock', { speed: 22, slip: [0.1, 0.1, 0.9, 0.9], spin: 0, lock: 1 }], ['low slip 0.3', { speed: 22, slip: [0.1, 0.1, 0.3, 0.3] }], ['gravel', { speed: 20, slip: [0.5, 0.5, 0.5, 0.5], surface: 'gravel' }], ['snow', { speed: 15, slip: [0.5, 0.5, 0.5, 0.5], surface: 'snow' }]])
    await m('tires ' + label, { vol: TIRE_ONLY, drive: (a) => a.update(DT, ST(st)) });
  for (const [name, o] of [['pop', { intensity: 0.4 }], ['pop', { intensity: 0.9 }], ['backfire', { intensity: 1 }], ['crash', { intensity: 0.3 }], ['crash', { intensity: 1 }], ['crash', { intensity: 1, wall: 'concrete' }], ['crash', { intensity: 1, wall: 'metal' }], ['crash', { intensity: 1, wall: 'tires' }], ['cone', { intensity: 0.7 }], ['shift', { dir: 1 }], ['clutch', undefined]])
    await m(name + ' ' + JSON.stringify(o || {}), { car: GAME_CARS.brawler, drive: (a, t, i) => { if (i === 62) a.play(name, o); } }, 62 * DT, 62 * DT + 0.4);
  await m('scrape guardrail (held 1 s)', { car: GAME_CARS.brawler, drive: (a, t, i) => { a.update(DT, ST({ rpm: 800 })); a.tune.engine = 0; if (i > 62 && i < 125) a.play('scrape', { intensity: 0.7, wall: 'guardrail' }); } }, 1.3, 1.9);
  await m('scrape released (+0.6 s)', { car: GAME_CARS.brawler, drive: (a, t, i) => { a.update(DT, ST({ rpm: 800 })); a.tune.engine = 0; if (i > 62 && i < 100) a.play('scrape', { intensity: 0.7, wall: 'guardrail' }); } }, 2.2, 2.5);
  for (const map of [...MAP_IDS, 'circuit']) await m('bed ' + map, { map, vol: { master: 0.8, engine: 0, tires: 0, sfx: 0, ambience: 0.8 }, drive: (a) => a.update(DT, ST({ rpm: 900 })) });
  // overrun crackle: how many separate reports in 3 s, and the takes used by ten pops in a row
  { let picks = []; const r = await render(4, { car: GAME_CARS.kite, vol: ENG_ONLY, drive: (a, t, i) => { a.update(DT, ST({ rpm: 5500, throttle: 0, load: 0 })); if (i === 0) { const op = a._pick.bind(a); a._pick = (p) => { const b = op(p); picks.push(a._lastPick[p]); return b; }; } } });
    let rep = 0; for (let i = 1; i < picks.length; i++) if (picks[i] === picks[i - 1]) rep++;
    out.misc.push(`overrun crackle (kite 5500 rpm, 4 s): ${picks.length} reports, immediate repeats ${rep}, level ${dB(stats(r.L, 1, 4).rms)} dB pk ${r2(stats(r.L, 1, 4).peak)}`); }
  opts.samples = was; return out;
}

export async function runAll() {
  const out = {};
  out.engines = []; for (const id of Object.keys(CARS)) out.engines.push(...await testEngine(id));
  out.sweeps = []; for (const id of Object.keys(CARS)) out.sweeps.push(await testSweep(id));
  out.throttle = await testThrottle();
  out.tires = await testTires();
  out.limiter = [await testLimiter('i4'), await testLimiter('v8'), await testLimiter('rotary')];
  out.clicks = [await testClicks('v8'), await testClicks('rotary')];
  out.shots = await testShots();
  out.worst = await testWorst();
  out.mix = await testMix();
  out.turbo = await testTurbo();
  out.cpu = await testCpu();
  out.api = await testApi();
  out.idle = await testIdle();
  return out;
}

window.AT = { testSamples, testPause, testShift, testLimiter2, testGeneric, GAME_CARS, MAP_IDS, testCars, testMapEcho, testMapBeds, testMapTone, testSurfaces2, testEvents2, testDuck, testMatrix, testWorst2, testCpu2, testApi, testIdle, brief, opts, profile, render, stats, spectrum, peakIn, centroid, band, acf, testEngine, testSweep, testThrottle, testTires, testLimiter, testClicks, testShots, testWorst, testMix, testTurbo, testCpu, runAll, CARS, ST, DriftAudio, ready: true };

// long suites from a tool with a per-call time limit: AT.run(() => AT.testCars()); then poll `await AT.wait()` and read AT.job.res
window.AT.job = null;
window.AT.run = (fn) => { const J = window.AT.job = { done: false, err: null, res: null }; (async () => { try { const t0 = performance.now(); J.res = await fn(); J.ms = Math.round(performance.now() - t0); } catch (e) { J.err = String((e && e.stack) || e); } J.done = true; })(); return J; };
window.AT.wait = async (ms = 38000) => { const t0 = Date.now(), J = window.AT.job; while (!J.done && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 300)); return J.done; };

// ---------------------------------------------------------------- manual audition (human click only)
const $ = (id) => document.getElementById(id);
if ($('live')) {
  const ALL = { ...GAME_CARS, 'generic v12': { engine: 'v12', cylinders: 12, idle: 1000, redline: 9000 }, 'generic v10': { engine: 'v10', cylinders: 10, idle: 1000, redline: 8700 }, 'generic i6 turbo': { id: 'x', engine: 'i6', cylinders: 6, idle: 800, redline: 7000, turbo: true }, 'generic rotary': { engine: 'rotary', cylinders: 2, idle: 900, redline: 9000, turbo: true } };
  for (const id of Object.keys(ALL)) { const o = document.createElement('option'); o.textContent = id; $('eng').appendChild(o); }
  let live = null;
  $('live').addEventListener('click', () => {
    if (live) return;
    live = window.liveAudio = new DriftAudio(); live.init();
    const setCar = () => { const c = ALL[$('eng').value]; live.setCar(c); $('rpm').max = c.redline; };
    setCar(); live.setMap($('map').value);
    $('eng').onchange = setCar; $('map').onchange = () => live.setMap($('map').value); $('susp').onchange = () => live.suspend($('susp').checked);
    for (const n of ['shiftUp', 'shiftDown', 'pop', 'backfire', 'clutch', 'handbrake', 'handbrakeOff', 'crash', 'scrape', 'cone', 'ui', 'uiSelect', 'uiBack', 'count', 'go', 'bank', 'combo', 'fail']) {
      const b = document.createElement('button'); b.textContent = n; b.onclick = () => live.play(n, n === 'combo' ? { mult: 1 + (Math.random() * 8 | 0) } : { intensity: 0.9, wall: $('wall').value }); $('shots').appendChild(b);
    }
    const S = ST({ surfaces: ['road', 'road', 'road', 'road'], spin: 0, lock: 0 });
    setInterval(() => {
      const thr = $('thr').value / 100, sl = $('slip').value / 100;
      S.rpm = +$('rpm').value; S.throttle = thr; S.load = thr; S.boost = thr; S.speed = +$('spd').value; S.slip[0] = sl * 0.4; S.slip[1] = sl * 0.5; S.slip[2] = sl; S.slip[3] = sl * 0.9;
      S.limiter = $('lim').checked; S.inside = $('ins').checked; S.surfaces[1] = S.surfaces[3] = $('surf').value; S.surface = $('surf').value;
      S.wet = $('wet').value / 100; S.enclosure = $('enc').value / 100; S.water = $('water').value / 100; S.spin = $('spin').checked ? 1 : 0; S.lock = $('lock').checked ? 1 : 0;
      live.update(1 / 60, S);
    }, 16);
  });
}
