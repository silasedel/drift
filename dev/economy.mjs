// [career] Economy check: how long a player needs for the first parts, a mid-tier car and a supercar.
//   node dev/economy.mjs [--per=0.1]
// Each player type drives the drift maps in rotation (the circuits now and then), scoring a fixed share of each map's
// bronze / silver / gold targets, at an average speed for the run's length, plus ~45 s of loading, results and menus per
// run. A personal best (+25%) is likely early on a map and rarer later. Money in = career.js driftPay / lapPay.
import { MAPS } from '../src/drift/maps.js';
import { driftPay, lapPay, PAY, START_MONEY, LAP_TARGETS } from '../src/drift/career.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? +a.split('=')[1] : d; };
PAY.perPoint = F('per', PAY.perPoint);
const DRIFT = ['valley', 'harbor', 'vine', 'heights', 'coast', 'redrock', 'city', 'island', 'sakura'].filter((id) => MAPS[id]);
const kmOf = (m) => (m.track.stats ? +m.track.stats.km : 3) * (m.laps || 1);
const TYPES = {
  beginner: { share: (t) => t.bronze * 0.7, kmh: 42, lapK: 1.12 },
  typical: { share: (t) => (t.bronze + t.silver) / 2, kmh: 52, lapK: 1.02 },
  good: { share: (t) => (t.silver + t.gold) / 2, kmh: 62, lapK: 0.95 },
};
const GOALS = [['first parts ($3,000 total spend)', 3000], ['a mid-tier car ($40,000)', 40000], ['an R35 GT-R ($145,000)', 145000], ['a 911 GT3 RS ($310,000)', 310000], ['an F40 ($2.8M)', 2.8e6]];
for (const [name, T] of Object.entries(TYPES)) {
  let money = START_MONEY, earned = 0, t = 0, run = 0; const seen = {}, hit = {}, firstRuns = [];
  while (t < 200 * 3600 && Object.keys(hit).length < GOALS.length) {
    run++;
    let pay, dur;
    if (run % 6 === 0) {   // a circuit session: 5 laps on Skyreach or Lone Star
      const id = run % 12 === 0 ? 'cota' : 'circuit', L = LAP_TARGETS[id], lap = (L.bronze + L.silver) / 2 * T.lapK;
      pay = lapPay(id, [lap * 1.06, lap, lap * 0.99, lap * 1.01, lap]).total; dur = 5.3 * lap + 45;
    } else {
      const id = DRIFT[run % DRIFT.length], m = MAPS[id], km = kmOf(m), score = T.share(m.targets) * (m.laps || 1) * (0.85 + 0.3 * ((run * 7919) % 100) / 100);
      const best = !seen[id] || ((run * 104729) % 100) < 100 * Math.max(0.1, 0.5 - seen[id] * 0.05); seen[id] = (seen[id] || 0) + 1;
      pay = driftPay(m, score, best).total; dur = km / T.kmh * 3600 + 45;
    }
    money += pay; earned += pay; t += dur; if (run <= 3) firstRuns.push(pay);
    for (const [g, need] of GOALS) if (!hit[g] && earned + START_MONEY >= need) hit[g] = { t, run };
  }
  console.log(`\n${name.toUpperCase()}  $${Math.round(earned / (t / 3600)).toLocaleString('en-US')}/hour, first three runs pay ${firstRuns.map((x) => '$' + x).join(', ')}`);
  for (const [g] of GOALS) { const h = hit[g]; console.log(`  ${g.padEnd(34)} ${h ? `${(h.t / 3600).toFixed(1)} h (${h.run} runs)` : 'not within 200 h'}`); }
}
