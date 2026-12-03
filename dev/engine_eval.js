// Silent engine comparison for src/drift/audio.js. Renders every car through DriftAudio in an OfflineAudioContext with
// the recorded loops (nothing reaches the speakers), then measures each render. Run from the dev server console:
//   const m = await import('/dev/engine_eval.js?v=' + Date.now()); const r = await m.evalCars(['s2000', 'ronin'], { post: 'http://localhost:5199/' });
// post (optional): a local receiver that stores each render as <id>.wav (tools/audio/wav_sink.py).
import { DriftAudio } from '/src/drift/audio.js';

const SR = 24000, STEP = 384, DT = STEP / SR;
// one programme for every car: idle, full-load sweep to the redline in 3rd, a lift, an upshift and pull, the limiter, a blip
export function drive(car, t) {
  const idle = car.idle || 900, red = car.redline || 7500;
  let rpm = idle, thr = 0, lim = false, boost = 0;
  if (t < 1.5) { rpm = idle * (1 + 0.02 * Math.sin(t * 9)); }
  else if (t < 5.5) { const u = (t - 1.5) / 4; rpm = idle + (red * 0.97 - idle) * Math.pow(u, 0.8); thr = 1; boost = Math.min(1, u * 1.6); }
  else if (t < 7) { const u = (t - 5.5) / 1.5; rpm = red * 0.97 - (red * 0.97 - red * 0.55) * u; thr = 0; }
  else if (t < 7.15) { rpm = red * 0.55; thr = 0; }
  else if (t < 9.5) { const u = (t - 7.15) / 2.35; rpm = red * 0.55 + red * 0.45 * u; thr = 1; boost = 1; }
  else if (t < 10.5) { rpm = red * (1 + 0.015 * Math.sin(t * 90)); thr = 1; lim = true; boost = 1; }
  else if (t < 11.5) { const u = (t - 10.5); rpm = red - (red - idle * 1.4) * Math.min(1, u * 1.4); thr = 0; }
  else { rpm = idle; thr = 0; }
  return { rpm, throttle: thr, load: thr, speed: 0, slip: [0, 0, 0, 0], surface: 'road', limiter: lim, boost: car.turbo ? boost : 0, inside: false };
}
export const DUR = 12.5;

export async function render(car, dur = DUR) {
  const frames = Math.ceil(dur * SR / STEP) * STEP, ctx = new OfflineAudioContext(1, frames, SR);
  const a = new DriftAudio({ context: ctx, samples: true });
  a.init(); a.setCar(car); a.setMap('none');
  for (let i = 0; i < 4; i++) { await a.whenLoaded(); await new Promise((r) => setTimeout(r, 0)); }
  a.comp.ratio.value = 1; a.limiter.ratio.value = 1;     // pre-dynamics levels
  const n = frames / STEP; let shifted = false;
  const tick = (i) => { const t = i * DT; a.update(DT, drive(car, t)); if (!shifted && t >= 7) { shifted = true; a.play('shift', { dir: 1 }); } };
  tick(0); for (let i = 1; i < n; i++) ctx.suspend(i * DT).then(() => { tick(i); ctx.resume(); });
  const buf = await ctx.startRendering();
  return { x: buf.getChannelData(0), smp: !!(a.eng && a.eng.smp), bands: a.eng && a.eng.smp ? a.eng.smp.bands.length : 0, like: a.car };
}

function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0, h = len >> 1; k < h; k++) { const a = i + k, b = a + h, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
function spec(x, t0, t1, N = 8192) {
  const a = Math.floor(t0 * SR), b = Math.floor(t1 * SR), acc = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N); let fr = 0;
  for (let s = a; s + N <= b; s += N / 2) { for (let i = 0; i < N; i++) { re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; } fft(re, im); for (let k = 0; k < N / 2; k++) acc[k] += re[k] * re[k] + im[k] * im[k]; fr++; }
  for (let k = 0; k < N / 2; k++) acc[k] /= Math.max(1, fr); return acc;
}
// features: rms (dB), spectral centroid (Hz), 1/3-octave band energies 63 Hz-8 kHz (dB re total), engine-order profile
// (energy at orders 0.5..8 of crank speed, from a steady part), so two cars can be told apart by numbers
export function features(x, car) {
  const df = SR / 8192, out = {};
  const seg = (t0, t1) => { const P = spec(x, t0, t1); let tot = 0, c = 0; for (let k = 2; k < P.length; k++) { tot += P[k]; c += P[k] * k * df; }
    const bands = []; for (let f = 63; f <= 8000; f *= Math.pow(2, 1 / 3)) { let e = 0; for (let k = Math.floor(f / 1.122 / df); k <= Math.ceil(f * 1.122 / df); k++) e += P[k] || 0; bands.push(+(10 * Math.log10(e / tot + 1e-12)).toFixed(1)); }
    let s2 = 0; const a = Math.floor(t0 * SR), b = Math.floor(t1 * SR); for (let i = a; i < b; i++) s2 += x[i] * x[i];
    return { rmsDb: +(10 * Math.log10(s2 / (b - a) + 1e-12)).toFixed(1), centroid: Math.round(c / tot), bands, P }; };
  const idle = seg(0.3, 1.5), pull = seg(4.2, 5.4), lift = seg(5.8, 6.9), lim = seg(9.6, 10.5);
  // order profile at idle (steady revs): crank frequency = idle / 60
  const fc = (car.idle || 900) / 60, ord = [];
  for (let o = 0.5; o <= 8; o += 0.5) { const k = Math.round(o * fc / df); let e = 0; for (let j = k - 1; j <= k + 1; j++) e += idle.P[j] || 0; ord.push(e); }
  const om = Math.max(...ord);
  out.idle = { rmsDb: idle.rmsDb, centroid: idle.centroid, orders: ord.map((e) => +(10 * Math.log10(e / om + 1e-12)).toFixed(1)) };
  out.pull = { rmsDb: pull.rmsDb, centroid: pull.centroid, bands: pull.bands };
  out.lift = { rmsDb: lift.rmsDb, centroid: lift.centroid };
  out.lim = { rmsDb: lim.rmsDb, centroid: lim.centroid };
  out.vec = [...pull.bands, ...out.idle.orders.map((v) => v * 0.5)];
  // limiter modulation: envelope fluctuation 8-25 Hz in the limiter window
  { const a = Math.floor(9.6 * SR), b = Math.floor(10.5 * SR), w = Math.floor(SR / 200), env = []; for (let i = a; i < b; i += w) { let s = 0; for (let j = 0; j < w; j++) s += Math.abs(x[i + j]); env.push(s / w); }
    const m = env.reduce((p, q) => p + q, 0) / env.length; out.lim.modDepth = +(Math.sqrt(env.reduce((p, q) => p + (q - m) ** 2, 0) / env.length) / m).toFixed(2); }
  return out;
}
export function wav(x) {
  const n = x.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let pk = 1e-9; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(x[i])); const g = 0.9 / pk;
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, x[i] * g * 32767)), true);
  return new Blob([b], { type: 'audio/wav' });
}
export async function evalCars(ids, { post = null, cars = null } = {}) {
  const list = cars || (await (await fetch('/drift/cars/manifest.json')).json()).cars || [];
  const res = {};
  for (const id of ids) {
    const c = list.find((q) => q.id === id) || { id }, sp = c.spec || {};
    const car = { id: c.id, engine: sp.engine, cylinders: sp.cylinders, idle: sp.idle, redline: sp.redline, turbo: sp.turbo, resembles: c.resembles, name: c.name };
    const r = await render(car);
    const f = features(r.x, car); f.smp = r.smp; f.bands = r.bands; res[id] = f;
    if (post) await fetch(post + id + '.wav', { method: 'POST', body: wav(r.x) });
  }
  return res;
}
