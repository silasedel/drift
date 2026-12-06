// [preload6] The frame gaps of a CDP trace saved by dev/preload_trace.mjs --cdpmap (/tmp/dw_trace_<map>.json): for every
// gap between animation frames over --min ms, what each thread did in it (summed by event name), and the main thread's
// last JS calls before it.   node dev/trace_gaps.mjs /tmp/dw_trace_ring.json [--min 300]
import fs from 'node:fs';
const file = process.argv[2], mi = process.argv.indexOf('--min'), MIN = (mi > 0 ? +process.argv[mi + 1] : 300) * 1000;
const evs = JSON.parse(fs.readFileSync(file, 'utf8'));
const tn = {}; for (const e of evs) if (e.ph === 'M' && e.name === 'thread_name') tn[e.pid + ':' + e.tid] = e.args.name;
const th = (e) => tn[e.pid + ':' + e.tid] || '?';
const main = Object.keys(tn).find((k) => tn[k] === 'CrRendererMain');
const t0 = evs.filter((e) => e.ts).reduce((m, e) => Math.min(m, e.ts), Infinity);
const raf = evs.filter((e) => e.ph === 'X' && e.name === 'FireAnimationFrame' && e.pid + ':' + e.tid === main).sort((a, b) => a.ts - b.ts);
const X = evs.filter((e) => e.ph === 'X' && e.dur);
for (let i = 1; i < raf.length; i++) {
  const a = raf[i - 1].ts + raf[i - 1].dur, b = raf[i].ts; if (b - a < MIN) continue;
  console.log(`\ngap ${Math.round((b - a) / 1000)} ms at ${((a - t0) / 1e6).toFixed(2)} s`);
  const by = {}, cnt = {};
  for (const e of X) { const s = Math.max(e.ts, a), f = Math.min(e.ts + e.dur, b); if (f <= s) continue; if (/RunTask|ThreadController|Scheduler::|GPUTask|ExecuteDeferred|OnAsyncFlush|PutChanged|^WebGL$|CommandBuffer::Flush/.test(e.name)) continue; const k = th(e) + ' | ' + e.name; by[k] = (by[k] || 0) + (f - s); cnt[k] = (cnt[k] || 0) + 1; }
  for (const [k, v] of Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 22)) console.log(`  ${Math.round(v / 1000)} ms x${cnt[k]}  ${k}`);
  const before = X.filter((e) => e.pid + ':' + e.tid === main && e.ts + e.dur <= a && e.ts > a - 300000 && (e.name === 'FunctionCall' || e.name === 'TimerFire' || e.name === 'FireAnimationFrame'))
    .slice(-6).map((e) => `${e.name} ${Math.round(e.dur / 1000)}ms ${e.args && e.args.data ? (e.args.data.functionName || '') + ' ' + String(e.args.data.url || '').split('/').pop() + ':' + (e.args.data.lineNumber || '') : ''}`);
  console.log('  main thread just before:', before.join(' | '));
}
