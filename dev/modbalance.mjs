// [modshop] Balance check, every car: the garage bars stock and fully built (the last step of every PERFORMANCE row in
// modtiers.js), as the garage shows them (game.js modRate), plus power and the performance class.
//   node dev/modbalance.mjs [--base=/path/to/older/checkout] [--cars=a,b] [--json=out.json]
// --base: also computes the "before" numbers with that checkout's career.js modSpec and the raw (uncapped) bar deltas.
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSpec, ratings } from '../src/drift/cars.js';
import { CAR_REAL } from '../src/drift/carspecs.js';
import * as CA from '../src/drift/career.js';
import { ROWS, GROUPS, rowOptions, perfIndex, perfClass } from '../src/drift/modtiers.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const only = F('cars', null) ? F('cars').split(',') : null, baseDir = F('base', null);
const OLD = baseDir ? await import(baseDir + '/src/drift/career.js') : null;
const PERF = GROUPS.find((g) => g.id === 'perf').sections.flatMap((s) => s[1]);
const r1 = (x) => Math.round(x * 10) / 10;
// the game's display: stock bars (STATS / measured) plus the rated change of the modded spec
const display = (c, S, cap) => {
  const r0 = ratings({ ...c._spec0, id: c.id + '#stock' }), rr = ratings({ ...S, id: c.id + '#' + Math.random() }), b = c._rate.stats, out = {};
  for (const k of Object.keys(b)) { let d = rr.stats[k] - r0.stats[k]; if (cap && (k === 'accel' || k === 'speed') && d < 0) d = 0; const M = Math.min(2, Math.max(0.6, 2.2 - 0.15 * b[k])); out[k] = r1(Math.min(9.8, Math.max(0.5, b[k] + (cap ? (d > 0 ? M * Math.tanh(d / M) : d) : d)))); }
  return out;
};
const rows = [];
for (const c0 of man) {
  if (only && !only.includes(c0.id)) continue;
  const c = { ...c0 }; c._spec0 = buildSpec(c); c._rate = ratings(c._spec0); c._info = CA.carInfo(c, CAR_REAL[c.id] || {});
  // fully built: the last step of each performance row, rows in order (a swap first changes what the later rows offer)
  let inst = {};
  for (const rid of ['swap', ...PERF.filter((r) => r !== 'swap')]) {
    const o = rowOptions(rid, c, c._info, inst); if (o.length < 2) continue;
    let pick = o[o.length - 1];
    if (rid === 'tires') { let bestA = -9; for (const t of o.slice(1)) { const tr = { ...inst }; for (const s of ROWS[rid].slots) delete tr[s]; for (const p of t.parts) tr[CA.PART[p].slot] = p; const a = ratings({ ...buildSpec(c, CA.modSpec(c, tr, c._spec0, c._info, null)), id: c.id + '#t' + t.id + Object.keys(tr).length }).stats.accel; if (a > bestA) { bestA = a; pick = t; } } }
    for (const s of ROWS[rid].slots) delete inst[s]; for (const p of pick.parts) inst[CA.PART[p].slot] = p;
  }
  const built = Object.keys(inst).length ? buildSpec(c, CA.modSpec(c, inst, c._spec0, c._info, null)) : c._spec0;
  const st0 = c._rate.stats, st1 = display(c, built, true);
  const row = { id: c.id, kw0: Math.round(c._spec0.powerKW), kw1: Math.round(built.powerKW), stock: st0, built: st1, pi0: perfIndex(st0), pi1: perfIndex(st1), parts: Object.values(inst).join('+') };
  if (OLD) { const bo = Object.keys(inst).length ? buildSpec(c, OLD.modSpec(c, inst, c._spec0, c._info, null)) : c._spec0; row.kwOld = Math.round(bo.powerKW); row.old = display(c, bo, false); row.piOld = perfIndex(row.old); }
  rows.push(row);
}
const K = ['speed', 'accel', 'control', 'drift', 'braking'], pad = (s, n) => String(s).padEnd(n);
console.log(pad('car', 9) + pad('kW', 12) + K.map((k) => pad(k, 18)).join('') + 'PI / class');
for (const r of rows) console.log(pad(r.id, 9) + pad(`${r.kw0}->${r.kw1}${r.kwOld ? ` (${r.kwOld})` : ''}`, 12) + K.map((k) => pad(`${r.stock[k]}->${r.built[k]}${r.old ? ` (${r.old[k]})` : ''}`, 18)).join('') + `${r.pi0}${perfClass(r.pi0).letter} -> ${r.pi1}${perfClass(r.pi1).letter}${r.old ? ` (${r.piOld}${perfClass(r.piOld).letter})` : ''}`);
const gain = (k, which) => rows.map((r) => r[which][k] - r.stock[k]);
console.log('\ngain per bar, fully built (min / median / max)' + (OLD ? '  [before: old modSpec, uncapped bars]' : ''));
for (const k of K) {
  const s = (a) => { const b = [...a].sort((x, y) => x - y); return `${r1(b[0])} / ${r1(b[b.length >> 1])} / ${r1(b[b.length - 1])}`; };
  console.log(pad(k, 9) + 'after ' + pad(s(gain(k, 'built')), 22) + (OLD ? 'before ' + s(gain(k, 'old')) : ''));
}
const mx = (w) => Math.max(...rows.map((r) => Math.max(...K.map((k) => r[w][k]))));
console.log(`highest bar on any built car: after ${mx('built')}${OLD ? `, before ${mx('old')}` : ''}`);
const cls = (w) => { const m = {}; for (const r of rows) { const l = perfClass(w === 'stock' ? r.pi0 : w === 'built' ? r.pi1 : r.piOld).letter; m[l] = (m[l] || 0) + 1; } return JSON.stringify(m); };
console.log('classes stock', cls('stock'), '| built', cls('built'), OLD ? '| built before ' + cls('old') : '');
console.log('\nacceleration, stock -> fully built, sorted by built');
for (const r of [...rows].sort((a, b) => b.built.accel - a.built.accel)) console.log(`  ${r.id.padEnd(9)} ${String(r.stock.accel).padStart(4)} -> ${String(r.built.accel).padStart(4)}${r.built.accel < r.stock.accel ? '  SLOWER' : ''}`);
const HYPER = new Set(['hyper', 'ev']), over = rows.filter((r) => r.built.accel > 9.5 && !HYPER.has(String((man.find((c) => c.id === r.id) || {}).class || '').toLowerCase()));
console.log('non-hyper / non-EV cars above 9.5 acceleration when built:', over.length ? over.map((r) => `${r.id} ${r.built.accel}`).join(', ') : 'none');
if (F('json', null)) writeFileSync(F('json'), JSON.stringify(rows, null, 1));
