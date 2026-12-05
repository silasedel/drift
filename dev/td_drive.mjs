// [td] Headless road tests for the drift maps (Node; uses the handling rig's Sim, which steps the real Vehicle + Road).
//   node dev/td_drive.mjs run                    everything below, every map
//   node dev/td_drive.mjs run --map=ring --car=kite,sturm
// 1. LAP     a tidy centre-line driver (brakes for what is coming, no drifting) completes the course: time, wall hits,
//            hardest impact, time off the tarmac, resets. On closed circuits it drives two laps through the join.
// 2. WALLS   every 14 m, on both sides, a car is thrown at the barrier at 35 deg and 80 km/h: it must stay inside
//            (no gaps, nothing to tunnel through), and must not be stopped dead by a joint (snag).
// 3. ENDS    open roads: flat out into both barricades. Closed circuits: position, height and heading are continuous
//            across the join, and wrapS() does not move the car.
// 4. KERBS   the surface is sampled across every kerb and embankment: no step taller than 3 cm between 5 cm samples.
import { Sim, specOf, H, MAPS, MAP_ORDER } from './driftrig.mjs';

const ARG = process.argv.slice(2), FLAG = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const maps = FLAG('map', MAP_ORDER.filter((m) => m !== 'lot').join(',')).split(','), cars = FLAG('car', 'kite,brawler,skoll').split(',');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const IN = (o) => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false, ...o });
let bad = 0; const fail = (m) => { bad++; console.log('   FAIL  ' + m); };

// speed the tidy driver wants at every sample: corner limit, then what the brakes can lose before the next one
function speedPlan(tr, aLat = 8.2, aBrake = 6.5, vTop = 55) {
  const n = tr.n, v = new Float32Array(n);
  for (let i = 0; i < n; i++) { const k = Math.abs((tr.head[Math.min(n - 1, i + 1)] - tr.head[Math.max(0, i - 1)]) / (2 * tr.ds)); v[i] = Math.min(vTop, Math.sqrt(aLat / Math.max(k, 1e-4))); }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * aBrake * tr.ds));
  return v;
}
function tidy(sim, plan) {
  const tr = sim.track, v = sim.v;
  return () => {
    const s = v.hintS, look = 7 + v.speed * 0.42, e = wrapA(Math.atan2(tr.x(s + look) - v.x, tr.z(s + look) - v.z) - v.h);
    const vt = plan[clamp(Math.round((s + 4) / tr.ds), 0, tr.n - 1)];
    return IN({ steer: clamp(-e * 2.6, -1, 1), throttle: v.speed < vt - 0.5 ? (Math.abs(v.beta) > 0.25 ? 0.4 : 1) : v.speed < vt + 0.5 ? 0.3 : 0, brake: v.speed > vt + 1 ? clamp((v.speed - vt) * 0.35, 0.2, 1) : 0 });
  };
}

for (const id of maps) {
  const probe = new Sim(cars[0], id, { scoring: false }), road = probe.road, tr = probe.track, ds = tr.ds, loop = road.loop;
  console.log(`\n== ${id.toUpperCase()}${loop ? ' (closed, lap ' + road.lapLength + ' m)' : ''}`);
  // ---- 1. lap
  const plan = speedPlan(tr);
  for (const car of cars) {
    const sim = new Sim(car, id, { scoring: false, assist: 0.65 }), v = sim.v, drive = tidy(sim, plan);
    const goal = loop ? 2 : 1; let laps = 0, offT = 0, stuckT = 0, lastS = v.hintS, resets = 0, hitsAt = [], lastHits = 0, vmax = 0, seamJump = 0, py = null;
    const limit = (loop ? road.lapLength * 2 : road.sFinish - road.sStart) / 9;
    sim.run(limit, () => drive(), () => {
      if (loop) { const w = road.wrapS(v.hintS); if (w !== v.hintS && tr.period) v.x += (w < v.hintS ? -1 : 1) * tr.period;   // [ring2] a periodic lap (THE RING) moves the car back one period, as game.js ringWrap
        if (w < v.hintS) { laps++; const y0 = road.surface(v.x, v.z, v.hintS, {}).y, y1 = road.surface(v.x, v.z, w, {}).y; seamJump = Math.max(seamJump, Math.abs(y0 - y1)); } v.hintS = w; }
      if (sim.onRoad === 0) offT += H; vmax = Math.max(vmax, v.speed);
      if (sim.hits > lastHits) { lastHits = sim.hits; hitsAt.push(Math.round(road.lapS(v.hintS))); }
      if (v.hintS > lastS + 1 || (loop && v.hintS < lastS - 100)) { lastS = v.hintS; stuckT = 0; } else if ((stuckT += H) > 5) { stuckT = 0; resets++; const p = road.pose(v.hintS, 0, {}); v.reset(p.x, p.z, p.h, 0); }
      if (loop ? laps >= goal : v.hintS >= road.sFinish) return false;
    });
    const done = loop ? laps >= goal : v.hintS >= road.sFinish;
    console.log(`   lap   ${car.padEnd(8)} ${done ? 'finished' : 'DID NOT FINISH'} in ${sim.t.toFixed(1)} s${loop ? ' (2 laps)' : ''}, top ${(vmax * 3.6).toFixed(0)} km/h, wall hits ${sim.hits}${hitsAt.length ? ' @' + hitsAt.slice(0, 8).join(',') : ''}, hardest ${sim.maxImpact.toFixed(1)}, off tarmac ${offT.toFixed(1)} s, resets ${resets}${loop ? ', height step at the join ' + seamJump.toFixed(3) + ' m' : ''}`);
    if (!done) fail(`${car} did not finish ${id}`);
    if (resets) fail(`${car} got stuck ${resets}x on ${id}`);
  }
  // ---- 2. walls
  {
    let out = 0, snag = 0, n = 0, worst = 0, firstOut = null, firstSnag = null;
    const a = loop ? road.sLine : road.iMin * ds + 12, b = loop ? road.sLine + road.lapLength : road.iMax * ds - 70;   // (the last 70 m before the far barricade is covered by the ENDS test)
    for (let s = a; s < b; s += 14) for (const side of [-1, 1]) {
      const sim = new Sim(cars[0], id, { scoring: false }), v = sim.v, p = road.pose(s, 0, {});
      v.reset(p.x, p.z, p.h - side * 0.61, 22); v.hintS = s; n++;        // heading swung toward the wall on that side
      let minV = 99, touched = false, escaped = false;
      sim.run(2.2, () => IN({ throttle: 0.5 }), () => {
        const q = road.project(v.x, v.z, v.hintS, {}), i = clamp(q.i, 0, tr.n - 2), lim = road.rw[i] + road.railOff + 0.25;
        if (sim.wallDist < 0.3) touched = true; if (touched) minV = Math.min(minV, v.speed);
        if (Math.abs(q.t) > lim + 1.2) { escaped = true; return false; }
        worst = Math.max(worst, Math.abs(q.t) - lim);
      });
      if (escaped) { out++; firstOut ??= `s=${Math.round(road.lapS(s))} ${side < 0 ? 'left' : 'right'}`; }
      else if (touched && minV < 3) { snag++; firstSnag ??= `s=${Math.round(road.lapS(s))} ${side < 0 ? 'left' : 'right'}`; }
    }
    console.log(`   walls ${n} impacts at 35 deg / 80 km/h: escaped ${out}${firstOut ? ' (first ' + firstOut + ')' : ''}, stopped dead ${snag}${firstSnag ? ' (first ' + firstSnag + ')' : ''}, deepest centre excursion past the rail line ${worst.toFixed(2)} m`);
    if (out) fail(`${out} wall impacts got through the barrier on ${id}`);
    if (snag > n * 0.02) fail(`${snag} wall impacts snagged on ${id}`);
  }
  // ---- 3. ends / join
  if (!loop) {
    for (const [name, s, h] of [['finish barricade', road.sFinish + 20, 0], ['start barricade', road.sStart - 4, Math.PI]]) {
      const sim = new Sim(cars[0], id, { scoring: false }), v = sim.v, p = road.pose(s, 0, {}); v.reset(p.x, p.z, p.h + h, 30); v.hintS = s;
      let far = 0; sim.run(8, () => IN({ throttle: 1 }), () => { far = Math.max(far, h ? road.sStart - v.hintS : v.hintS - road.sFinish); });
      const lim = h ? (road.sStart - road.iMin * ds) : (road.iMax * ds - road.sFinish);
      console.log(`   ends  flat out into the ${name}: got ${far.toFixed(1)} m ${h ? 'behind the start' : 'past the finish'} (barricade at ${lim.toFixed(0)} m)`);
      if (far > lim + 2.5) fail(`car passed the ${name} on ${id}`);
    }
  } else {
    const i0 = Math.round(tr.s0 / ds), N = tr.lapN; let dp = 0, dh = 0, dy = 0, dk = 0;
    for (let k = -40; k <= 40; k++) { const a = i0 + k + N, b = i0 + k; if (b < 0 || a >= tr.n) continue; dp = Math.max(dp, Math.hypot(tr.px[a] - tr.px[b] - (tr.period || 0), tr.pz[a] - tr.pz[b])); dy = Math.max(dy, Math.abs(tr.py[a] - tr.py[b])); dh = Math.max(dh, Math.abs(wrapA(tr.head[a] - tr.head[b]))); dk = Math.max(dk, Math.abs(road.kerbW[0][a] - road.kerbW[0][b]) + Math.abs(road.kerbW[1][a] - road.kerbW[1][b])); }
    console.log(`   join  copies of the lap either side of the join differ by ${dp.toExponential(1)} m in position, ${dy.toExponential(1)} m in height, ${dh.toExponential(1)} rad in heading, kerbs ${dk.toFixed(3)}; join error spread round the lap ${tr.closeError.toFixed(2)} m`);
    if (dp > 1e-3 || dy > 1e-3 || dh > 1e-3 || dk > 1e-3) fail(`lap copies do not coincide on ${id}`);
  }
  // ---- 4. kerbs and embankments
  {
    let worst = 0, at = '', kerbM = 0;
    const a = loop ? road.ia : road.iMin, b = loop ? road.ib : road.iMax;
    for (let i = a + 1; i < b - 1; i++) for (const side of [-1, 1]) {
      const sd = side < 0 ? 0 : 1; if (road.kerbW[sd][i] > 0.05) kerbM += ds;
      if (road.kerbW[sd][i] <= 0.05 && road.lift[i] < 0.02) continue;
      let prev = null;
      for (let d = -0.3; d <= road.railOff - 0.05; d += 0.05) { const p = road.pose(i * ds, side * (road.rw[i] + d), {}), y = road.surface(p.x, p.z, i * ds, {}).y; if (prev !== null && Math.abs(y - prev) > worst) { worst = Math.abs(y - prev); at = `s=${Math.round(road.lapS(i * ds))} ${side < 0 ? 'left' : 'right'} d=${d.toFixed(2)}`; } prev = y; }
    }
    console.log(`   kerbs ${kerbM} m of kerb; tallest step in the driven surface across kerbs and embankments ${(worst * 100).toFixed(1)} cm${at ? ' at ' + at : ''}`);
    if (worst > 0.03) fail(`step of ${(worst * 100).toFixed(1)} cm in the surface on ${id}`);
  }
}
console.log(bad ? `\n${bad} FAILURES` : '\nall road tests passed');
process.exit(bad ? 1 : 0);
