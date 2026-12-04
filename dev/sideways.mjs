// [char] The drift bot on The Lot and Skyreach Valley, per car: share of the lap spent sideways (driftPct), mean angle,
// spins, finished. The same bot skill for every car, so the numbers say how readily each car drifts and how controllable
// it is.   node dev/sideways.mjs [--cars=a,b] [--skill=decent,expert] [--assist=0.65] [--maps=lot,valley]
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { lapMap } = await import('./driftrig.mjs'); process.argv = _argv;
import { readFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(','), skills = F('skill', 'decent,expert').split(','), maps = F('maps', 'lot,valley').split(','), as = +F('assist', 0.65);
console.log(`assist ${as}, ${skills.join('+')} on ${maps.join('+')}: sideways % / mean angle / spins / finished`);
const rows = [];
for (const id of cars) { let dp = 0, ang = 0, sp = 0, fin = 0, n = 0;
  for (const mp of maps) for (const sk of skills) { const r = lapMap(mp, id, sk, { assist: as }); dp += +r.driftPct; ang += +r.avgAng; sp += r.spins; fin += r.finished ? 1 : 0; n++; }
  rows.push({ id, dp: dp / n, ang: ang / n, sp, fin, n }); console.log(`${id.padEnd(10)} ${(dp / n).toFixed(0).padStart(3)}%  ${(ang / n).toFixed(0).padStart(3)} deg  spins ${String(sp).padStart(3)}  fin ${fin}/${n}`); }
console.log('most sideways -> least: ' + rows.sort((a, b) => b.dp - a.dp).map((r) => `${r.id} ${r.dp.toFixed(0)}`).join(', '));
