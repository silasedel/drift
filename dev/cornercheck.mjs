// [hd] can the keyboard make each map's tightest corners? For every map: the tightest bends of the centre line (16 m
// window), then a keyboard driver (the rig's NaiveKeys steering through the game's keyRamp, assist off, no handbrake,
// no brakes) arrives 90 m early at a fixed speed and holds it on the throttle (lifting if 10 km/h over). Reported: the
// fastest entry (km/h, 5 km/h steps) that gets through without a wall hit, two wheels off for 0.25 s, or a slide past 50 deg.
//   node dev/cornercheck.mjs run [--cars=kaiju,skoll] [--maps=heights,ring] [--n=3] [--thr=hold] [--set=keyPeak:1.2]
//   CCDBG=trace / CCDBG=lib: import attempt() from another script (trace also prints the run)
import { Sim, H, roadOf } from './driftrig.mjs';
import { NaiveKeys } from './driftbot.js';
import { keyRamp } from '../src/drift/input.js';
import { MAPS, MAP_ORDER } from '../src/drift/maps.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));   // --set=keyPeak:1 (try a number)
const THR = F('thr', 'band'), clamp01 = (x) => Math.max(0, Math.min(1, x));
const cars = F('cars', 'kaiju,missile,rival,sturm,skoll').split(','), maps = F('maps', MAP_ORDER.join(',')).split(','), N = +F('n', 3);
function corners(tr, n) {
  const win = 16, ks = [];
  for (let s = tr.s0 + 60; s < tr.s1 - 80; s += 2) ks.push([s, Math.abs(tr.heading(s + win) - tr.heading(s)) / win]);
  const pk = [];
  for (let i = 0; i < ks.length; i++) { const [s, k] = ks[i]; if (k < 1 / 90) continue; let mx = true; for (let j = Math.max(0, i - 25); j < Math.min(ks.length, i + 25); j++) if (ks[j][1] > k) { mx = false; break; } if (mx && !pk.some((p) => Math.abs(p[0] - s) < 60)) pk.push([s + win / 2, 1 / k]); }
  return pk.sort((a, b) => a[1] - b[1]).slice(0, n);
}
function attempt(id, mapId, sApex, kmh, brakes) {
  const sim = new Sim(id, mapId, { scoring: false, assist: 0 }), v = sim.v, road = sim.road, tr = sim.track; Object.assign(v.S, SET); v.setSpec(v.S);
  sim.place(sApex - 90 - road.sStart, 0, kmh / 3.6);
  const env = { half: (s) => tr.val('rw', s), curv: (s) => tr.curvature(s), heading: (s) => tr.heading(s), x: (s) => tr.x(s), z: (s) => tr.z(s), sEnd: road.sFinish };
  const bot = new NaiveKeys({ slide: false, react: 0.12, pace: 1.25 }); let ok = true, offT = 0;
  sim.run(160 / (kmh / 3.6) + 8, () => {
    const o = bot.input(v, env, H, keyRamp), want = kmh / 3.6;
    // [tc] --thr=hold: the throttle holds the entry speed (a foot that knows the car) instead of a fixed 30% between
    // the 10 km/h bands (30% of an EV's motors is 200+ kW: the EVs ran the corner 10 km/h over the speed tested)
    let thr = THR === 'hold' ? clamp01((want - v.speed) * 0.8 + 0.06) : v.speed < want ? Math.min(1, (want - v.speed) * 0.5 + 0.3) : v.speed > want + 2.8 ? 0 : 0.3, brk = 0;
    if (brakes) { thr = o.throttle; brk = o.brake; }
    sim._in = o.steer; return { steer: o.steer, digital: true, throttle: thr, brake: brk, handbrake: 0 };
  }, () => { if (process.env.CCDBG === 'trace' && Math.round(sim.t * 240) % 48 === 0) console.log(sim.t.toFixed(1), Math.round(v.hintS), (v.speed * 3.6).toFixed(0), 't', v.t?.toFixed(1), 'st', (v.steer * 57.3).toFixed(1), 'in', sim._in?.toFixed(2), 'b', (v.beta * 57.3).toFixed(1), 'r', v.r.toFixed(2), 'sl', v.slip.map((x) => x.toFixed(1)).join(','), 'thr', v.throttle.toFixed(1)); if (v.lastImpact > 0.6 || sim.hits > 0) { ok = false; return false; } if (sim.onRoad < 2) offT += H; else offT = 0; if (offT > 0.25) { ok = false; return false; } if (Math.abs(v.beta) > 0.9) { ok = false; return false; } if (v.hintS > sApex + 70) return false; });
  return ok && v.hintS > sApex + 60;
}
export { attempt };
const best = (id, mp, s, br) => { let b = 0; for (let k = 30; k <= 200; k += 5) { if (attempt(id, mp, s, k, br)) b = k; else if (k > b + 15) break; } return b; };
if (!process.env.CCDBG) for (const mp of maps) {
  if (MAPS[mp].free || /lot|airfield/.test(mp)) continue;
  const { track } = roadOf(mp), cs = corners(track, N);
  for (const [s, R] of cs) {
    const row = [mp.padEnd(9), ('s' + Math.round(s)).padEnd(6), ('R' + Math.round(R) + 'm').padEnd(6), ('road ' + (2 * track.val('rw', s)).toFixed(0) + 'm').padEnd(8)];
    for (const id of cars) row.push(`${id} ${String(best(id, mp, s, false)).padStart(3)}`);
    console.log(row.join(' '));
  }
}
