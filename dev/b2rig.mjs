// [b2] quick rig for the second car batch: the measured test programme of cars.js (launch, top speed, braking, skidpad,
// handbrake / power slides, raw handbrake entry) next to the real figures from the manifest.
//   node dev/b2rig.mjs [ids...]      (default: the batch-2 cars plus a few references)
import { readFileSync } from 'node:fs';
import { buildSpec, ratings } from '../src/drift/cars.js';
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url)));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['ae86', 's14', 'missile', 'ronin', 'brawler', 'altezza', 's14rb', 's2000', 'laurel', 'r32', 'r33', 'a90', 'rtr', 'c6', 'r35', 'tesla'];
const f = (v, n = 1) => (v == null ? '-' : (+v).toFixed(n));
console.log('id        hp   kg   0-100 real/game  top real/game  brake  g     hbPeak hold@kmh  pwrPeak rawSwing snap  | speed accel ctrl drift brake');
for (const id of ids) {
  const c = man.cars.find((x) => x.id === id); if (!c) { console.log(id, 'not in manifest'); continue; }
  const S = buildSpec(c), R = ratings(S), M = R.measured, s = R.stats;
  console.log(`${id.padEnd(8)} ${String(R.real.hp).padStart(4)} ${String(R.real.kg).padStart(4)}   ${f(c.spec.zeroTo100)} / ${f(M.t100, 2)}     ${f(c.spec.topKmh, 0)} / ${f(M.top, 0)}    ${f(M.brake)}  ${f(M.g, 2)}  ${f(M.hbPeak, 0).padStart(4)}   ${f(M.hold, 0)}@${f(M.holdKmh, 0)}    ${f(M.powerPeak, 0).padStart(4)}    ${f(M.rawSwing, 0).padStart(4)}   ${f(M.snap, 0).padStart(3)}  | ${f(s.speed)} ${f(s.accel)} ${f(s.control)} ${f(s.drift)} ${f(s.braking)}`);
}
