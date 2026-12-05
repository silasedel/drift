// [perf] Node rig for dynamic resolution (renderer.autoScale), no browser: a 60 Hz display with vsync, a GPU whose frame
// costs fixed + pixels x scale^2 ms, frames presented on the next vsync after the GPU is done (16.7 / 33.3 / 50 ms), with or
// without GPU timer queries (Safari / Firefox have none: only the frame interval). Prints the scale over time, the share of
// frames that missed 60, and how often the scale changed. In headless Chromium requestAnimationFrame does not wait for the GPU,
// so the no-timer path can only be checked like this.
//   node dev/drs_sim.mjs [--timer 0|1] [--noback] [--px 16] [--fixed 3] [--secs 120] [--tier mhigh]
import { Renderer } from '../src/core/renderer.js';

const A = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => { if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return acc; }, []));
const timer = A.timer === undefined ? true : A.timer !== '0', px = +(A.px || 16), fixed = +(A.fixed || 3), secs = +(A.secs || 120);
const pipe = { scale: 1, gpuMs: 0, setScale(s) { this.scale = Math.min(1, Math.max(0.5, Math.round(s * 20) / 20)); } };
const fake = { _showroom: false, pipe, drs: { on: true, target: 1000 / 60 * 0.82, min: 0.6, hold: 0, slow: 0, noBack: !!A.noback }, qualityName: A.tier || 'mhigh', onSlow: () => 'defer' };
global.document = { hidden: false };
const vs = 1000 / 60; let t = 0, miss = 0, n = 0, changes = 0, last = 1; const trace = [];
while (t < secs * 1000) {
  const gpu = fixed + px * pipe.scale ** 2 * (0.97 + Math.random() * 0.06);
  const dt = Math.ceil(gpu / vs - 1e-6) * vs;                    // presented on the next vsync after the GPU finishes
  if (timer) pipe.gpuMs = pipe.gpuMs ? pipe.gpuMs * 0.9 + gpu * 0.1 : gpu;
  t += dt; n++; if (dt > vs * 1.5) miss++;
  Renderer.prototype.autoScale.call(fake, dt / 1000);
  if (pipe.scale !== last) { changes++; trace.push(`${(t / 1000).toFixed(1)}s ${last}->${pipe.scale}`); last = pipe.scale; }
}
console.log(JSON.stringify({ timer, noBack: !!A.noback, px, fixed, secs, frames: n, missedPct: +(100 * miss / n).toFixed(1), scaleChanges: changes, finalScale: pipe.scale, tierDue: fake.drs.slowR || null }));
console.log(trace.slice(0, 14).join('  '), trace.length > 14 ? `... (${trace.length})` : '');
