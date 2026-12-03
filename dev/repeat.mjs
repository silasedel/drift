// [hd] same key, same speed → same corner? Every car, 10 entries at each speed with the small differences real driving has
// (a tap of the key or a little yaw left over from the last correction, throttle ±10%, the key pressed 0-0.2 s after a
// release), then the full key held 3 s with the throttle holding speed. Reported: mean radius over the last 1.5 s, its
// spread (sd, and max-min) across the 10 entries, and at the limit the fronts' and rears' slip against their peaks
// (1.0 = at peak; the axle nearer 1 is the one setting the limit).
//   node dev/repeat.mjs run [--cars=a,b] [--speeds=40,70,100] [--analog] [--set=key:val]
import { Sim, H } from './driftrig.mjs';
import { keyRamp } from '../src/drift/input.js';
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const ANALOG = ARG.includes('--analog'), SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(','), speeds = F('speeds', '40,70,100').split(',').map(Number);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function entry(id, kmh, seed) {
  const rnd = rng(seed * 7919 + kmh), sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v, vt = kmh / 3.6;
  if (typeof id === 'string') { Object.assign(v.S, SET); v.setSpec(v.S); }
  v.reset(0, 0, 0, vt); v.r = (rnd() - 0.5) * 0.1;
  const tap = rnd() < 0.5 ? rnd() * 0.15 : 0, gap = rnd() * 0.2, thrK = 0.9 + rnd() * 0.2, pre = 0.3;
  let ks = 0, t = 0, R = 0, n = 0, fs = 0, rs = 0;
  const rearPk = v.S.slipPeakA * (v.S.rearPeakK ?? 0.72);
  sim.run(pre + tap + gap + 3, () => {
    t += H; const key = t < pre ? 0 : t < pre + tap ? -1 : t < pre + tap + gap ? 0 : -1;
    ks = keyRamp(ks, key, H);
    const thr = Math.max(0, Math.min(1, ((vt - v.speed) * 0.5 + 0.25) * thrK));
    return { steer: ANALOG ? key : ks, digital: !ANALOG, throttle: thr, brake: 0, handbrake: 0 };
  }, () => {
    if (t > pre + tap + gap + 1.5) { R += v.speed / Math.max(Math.abs(v.r), 1e-3); n++; fs += (v.slip[0] + v.slip[1]) / 2; rs += Math.abs(Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3))) / rearPk; }
  });
  return { R: R / n, fs: fs / n, rs: rs / n };
}
export function repeat(id, kmh, N = 10) {
  const rs = []; let f = 0, r = 0;
  for (let k = 0; k < N; k++) { const e = entry(id, kmh, k + 1); rs.push(e.R); f += e.fs; r += e.rs; }
  const m = rs.reduce((a, b) => a + b, 0) / N, sd = Math.sqrt(rs.reduce((a, b) => a + (b - m) ** 2, 0) / N);
  return { m, sd, span: Math.max(...rs) - Math.min(...rs), f: f / N, r: r / N };
}
if (!process.env.RP_LIB) {
  const cell = (s) => String(s).padStart(30);
  console.log(`REPEATABILITY (${ANALOG ? 'analog' : 'keys'}): radius mean m (sd, max-min) over 10 entries; front / rear slip vs peak at the limit`);
  console.log('car     ' + speeds.map((s) => cell(s + 'km/h')).join(''));
  for (const id of cars) console.log(id.padEnd(8) + speeds.map((k) => { const o = repeat(id, k); return cell(`${o.m.toFixed(1)} (${o.sd.toFixed(2)}, ${o.span.toFixed(1)}) F${o.f.toFixed(2)} R${o.r.toFixed(2)}`); }).join(''));
}
