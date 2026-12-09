// [fun2] every mod-shop step on a car, fitted alone: the bars as the garage shows them (game.js modRate), the figures, what the
// physics spec changes and what shows on the car (career.js looks). A step that moves none of them does nothing.
//   node dev/funmods.mjs [ids...]   (default: the 8 FUN cars and the s13)
import { readFileSync } from 'node:fs';
import { buildSpec, ratings } from '../src/drift/cars.js';
import { CAR_REAL } from '../src/drift/carspecs.js';
import * as CA from '../src/drift/career.js';
import { ROWS, GROUPS, rowOptions, withOption } from '../src/drift/modtiers.js';
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['keitruck', 'golfcart', 'gokart', 'quad', 'slingshot', 'cybertruck', 'rv', 'ct680', 's13'];
const r1 = (x) => Math.round(x * 10) / 10, KEYS = ['powerKW', 'torqueNm', 'mass', 'final', 'shiftTime', 'clutchCap', 'diffTBR', 'muF', 'muR', 'cgH', 'brakeForce', 'vGov', 'slipPeakA', 'loadRate', 'redline', 'cdA', 'clA', 'turbo'];
let n = 0;
for (const id of ids) {
  const c = { ...man.find((x) => x.id === id) }; const I = CA.carInfo(c, CAR_REAL[id] || {}); const S0 = buildSpec(c), b = ratings(S0).stats, r0 = ratings({ ...S0, id: id + '#stock' });
  console.log(`== ${id}  ${JSON.stringify(b)}`);
  for (const g of GROUPS) for (const [, rows] of g.sections) for (const rid of rows) {
    const opts = rowOptions(rid, c, I, {}); if (!opts.length) continue;
    for (const o of opts.slice(1)) {
      const inst = withOption(rid, {}, o), S = buildSpec(c, CA.modSpec(c, inst, S0, I, null)), rr = ratings({ ...S, id: id + '#' + (n++) }), out = {};
      for (const k of Object.keys(b)) { let d = rr.stats[k] - r0.stats[k]; if ((k === 'accel' || k === 'speed') && d < 0) d = 0; const M = Math.min(2, Math.max(0.6, 2.2 - 0.15 * b[k])); const v = r1(Math.min(9.8, Math.max(Math.min(0.5, b[k]), b[k] + (d > 0 ? M * Math.tanh(d / M) : d)))); if (v !== b[k]) out[k] = (v > b[k] ? '+' : '') + r1(v - b[k]); }
      const sp = KEYS.filter((k) => S[k] !== S0[k] && !(Array.isArray(S[k]))).map((k) => `${k} ${typeof S0[k] === 'number' ? +S0[k].toFixed(3) : S0[k]}->${typeof S[k] === 'number' ? +S[k].toFixed(3) : S[k]}`);
      const L = CA.looks(inst); delete L.drop; const look = Object.keys(L).length || (CA.looks(inst).drop ? 1 : 0) ? JSON.stringify(CA.looks(inst)) : '';
      const sp0 = c.spec || {}, fig = [];
      if (sp0.zeroTo100 && r0.real.zeroTo100 && rr.real.zeroTo100) { const z = r1(sp0.zeroTo100 * Math.min(1, rr.real.zeroTo100 / r0.real.zeroTo100)); if (z !== r1(sp0.zeroTo100)) fig.push(`0-100 ${sp0.zeroTo100}->${z}`); }
      if (sp0.topKmh) { const t = Math.round(sp0.topKmh * Math.max(1, rr.real.topKmh / r0.real.topKmh)); if (t !== sp0.topKmh) fig.push(`top ${sp0.topKmh}->${t}`); }
      if (fig.length) out.fig = fig.join(' ');
      const none = !Object.keys(out).length && !sp.length && !look;
      console.log(`  ${(rid + ':' + o.id).padEnd(14)} ${o.name.padEnd(24)} ${(o.sub || '').slice(0, 40).padEnd(40)} bars ${JSON.stringify(out)} | ${sp.join(', ')} ${look ? '| look ' + look : ''}${none ? '  <<< NOTHING' : ''}`);
    }
  }
}
