// [vine] Long-straight finder for the drift maps: every stretch of the playable road whose curvature stays under a small
// threshold (radius above --r metres, default 500) for longer than --min metres (default 150). Uses dev/trackcheck.js's
// analyse() (the real Track and Road), so s is metres from the start line, as in trackcheck's corner table.
//   node dev/straights.mjs [ids...] [--r=500] [--min=150] [--md]
import { analyse } from './trackcheck.js';
import { MAPS, MAP_ORDER } from '../src/drift/maps.js';
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find((x) => x.startsWith('--' + k + '=')); return a ? +a.split('=')[1] : d; };
const RMIN = opt('r', 500), MIN = opt('min', 150), MD = args.includes('--md'), ids = args.filter((a) => !a.startsWith('--'));
export function straights(id, rmin = RMIN, min = MIN) {
  const A = analyse(id), tr = A.tr, road = A.road, ds = tr.ds, loop = !!tr.loop;
  const i0 = loop ? road.ia : Math.round(road.sStart / ds), i1 = loop ? road.ib - 1 : Math.round(road.sFinish / ds);
  // curvature over a 10 m window (the sampled heading is smoothed already; this ignores single-sample noise)
  const w = Math.max(1, Math.round(5 / ds)), k = (i) => Math.abs(tr.head[Math.min(tr.n - 1, i + w)] - tr.head[Math.max(0, i - w)]) / (2 * w * ds);
  const out = []; let a = -1, turn = 0;
  for (let i = i0; i <= i1 + 1; i++) {
    const st = i <= i1 && k(i) < 1 / rmin;
    if (st && a < 0) { a = i; turn = 0; }
    if (st) turn += k(i) * ds;
    if (!st && a >= 0) { const L = (i - a) * ds; if (L >= min) out.push({ s0: Math.round(a * ds - road.sStart), s1: Math.round(i * ds - road.sStart), len: Math.round(L), deg: +(turn * 180 / Math.PI).toFixed(1) }); a = -1; }
  }
  return { id, name: MAPS[id].name, length: Math.round(A.info.length), list: out, longest: out.reduce((m, x) => Math.max(m, x.len), 0), total: out.reduce((m, x) => m + x.len, 0) };
}
const REPORT = (args.find((a) => a.startsWith('--report=')) || '').slice(9);
if (REPORT) {   // the markdown report (both thresholds) for the given maps
  const fs = await import('node:fs'), maps = ids.length ? ids : MAP_ORDER.filter((m) => !MAPS[m].free), A = maps.map((id) => straights(id, 500)), B = maps.map((id) => straights(id, 300));
  const L = [fs.existsSync(REPORT + '.head') ? fs.readFileSync(REPORT + '.head', 'utf8') : '', '| Map | Length | Straights > 150 m at R > 500 m | Longest | Straights > 150 m at R > 300 m | Longest |', '|---|---|---|---|---|---|'];
  A.forEach((S, k) => L.push(`| ${S.name} (\`${S.id}\`) | ${S.length} m | ${S.list.length} | ${S.longest} m | ${B[k].list.length} | ${B[k].longest} m |`));
  for (const [title, set, r] of [['R > 500 m (straight)', A, 500], ['R > 300 m (near straight)', B, 300]]) {
    L.push('', '## ' + title);
    for (const S of set) { L.push('', `### ${S.name} (\`${S.id}\`), ${S.length} m: ${S.list.length} over ${MIN} m at R > ${r} m, longest ${S.longest} m, ${S.total} m in all (${Math.round(S.total / S.length * 100)} %)`); for (const x of S.list) L.push(`- s ${x.s0}..${x.s1} m: **${x.len} m** (turns ${x.deg} deg over it)`); }
  }
  fs.writeFileSync(REPORT, L.join('\n') + '\n'); console.log('wrote', REPORT);
} else if (import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  for (const id of ids.length ? ids : MAP_ORDER.filter((m) => !MAPS[m].free)) {
    const S = straights(id);
    if (MD) { console.log(`\n### ${S.name} (\`${id}\`), ${S.length} m: ${S.list.length} straight${S.list.length === 1 ? '' : 's'} over ${MIN} m, longest ${S.longest} m, ${S.total} m in all (${Math.round(S.total / S.length * 100)} %)`); for (const x of S.list) console.log(`- s ${x.s0}..${x.s1} m: ${x.len} m (turns ${x.deg} deg over it)`); }
    else console.log(id.padEnd(9), String(S.length).padStart(5), 'm  longest', String(S.longest).padStart(4), 'm  total', String(S.total).padStart(5), 'm ', S.list.map((x) => `${x.s0}..${x.s1}(${x.len})`).join(' '));
  }
}
