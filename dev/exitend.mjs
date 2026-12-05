// [exit2] The END of a drift exit on a stick, assist OFF (the user: "keeps going in ... you have to countersteer too much at the
// end"). A held 35 deg drift (exitrig's skilled hold), then countersteer 0.6 with the gas at --thr until the rear slip is down
// to X deg, then the stick held at a fixed value:
//   time : from 20 deg, the stick held at 0 (let go) and at 0.3 (a light countersteer): s to straight (rear slip under 3 deg),
//          or 'held NN' if the car keeps rotating in and goes back into the drift (NN = its peak angle, deg)
//   need : from 22 and 18 deg, the least stick (0..1, steps of 0.05) that finishes the exit (under 3 deg within 1.5 s, never
//          back above X + 2) and the time it took. Lower = less countersteer needed at the end.
//   node dev/exitend.mjs [time|need] [--cars=a,b] [--kmh=65,90] [--thr=0.3,0.6] [--set=k:v]
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { Sim, H } = await import('./driftrig.mjs'); process.argv = _argv;
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cars = F('cars', 'ae86,missile,gr86,s13,m4,r35,gt500,viper').split(','), KMH = F('kmh', '65,90').split(',').map(Number), THR = F('thr', '0.3,0.6').split(',').map(Number);
let tests = ARG.filter((x) => !x.startsWith('--')); if (!tests.length) tests = ['time', 'need'];
const rearA = (v) => (v.speed > 3 ? Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3)) : 0);
const frontPath = (v) => Math.atan2(v.vlat - v.r * v.lf, Math.max(Math.abs(v.u), 1));
// returns { done: s to under 3 deg after reaching X (null if not), back: the peak angle after X }
function run(id, X, s2, thr, kmh, limit) {
  const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v; Object.assign(v.S, SET); v.setSpec(v.S);
  const sp = kmh / 3.6, b = 35 / DEG; v.reset(0, 0, b, sp); v.vx = 0; v.vz = sp; v.r = sp / 25;
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (sp / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.7) break; }
  v.wRear = sp * Math.cos(b) * 1.3 / v.S.wheelR;
  let c = 0, sg = 0, tX = null, done = null, back = 0; const t0 = 1.5;
  const hands = (delta) => { const e = clamp((v.steer - delta) / (v.S.rackLock ?? v.S.steerLock), -1, 1); c = clamp(c + clamp(e * 9 * H * 8, -6 * H, 6 * H), -1, 1); return { steer: c, digital: false }; };
  const hold = () => { const ab = rearA(v), e = 35 / DEG - ab; return { delta: -frontPath(v) + v.S.slipPeakA * 0.5 + clamp(e * 0.6 - v.betaDot * 0.12, -0.25, 0.25), thr: clamp(0.55 + e * 2.2 - v.betaDot * 0.35, 0.05, 1) }; };
  sim.run(t0 + 4, (s, t) => {
    if (t < t0) { const q = hold(); return { ...hands(q.delta), throttle: q.thr, brake: 0, handbrake: 0 }; }
    if (!sg) sg = Math.sign(rearA(v)) || 1;
    if (tX == null && rearA(v) * sg * DEG < X) tX = t;
    if (tX != null && (done != null || t - tX > limit)) return null;
    return { steer: (tX == null ? 0.6 : s2) * sg, digital: false, throttle: thr, brake: 0, handbrake: 0 };
  }, (s, t) => { if (tX == null) return; const a = rearA(v) * sg * DEG; back = Math.max(back, a); if (done == null && Math.abs(a) < 3) done = t - tX; });
  return { done, back };
}
const f2 = (o) => (o.done == null ? `held ${o.back.toFixed(0)}` : o.done.toFixed(2)).padStart(7);
console.log(`[exitend] end of a drift exit on a stick, assist OFF${Object.keys(SET).length ? ', set ' + JSON.stringify(SET) : ''}`);
if (tests.includes('time')) {
  console.log('time: from 20 deg, stick let go (0) / light countersteer (0.3): s to straight, or held (peak deg)');
  for (const kmh of KMH) for (const thr of THR) console.log(`  ${kmh} km/h gas ${thr}: ` + cars.map((id) => `${id} ${f2(run(id, 20, 0, thr, kmh, 2.5))} ${f2(run(id, 20, 0.3, thr, kmh, 2.5))}`).join(' |'));
}
if (tests.includes('need')) {
  console.log('need: least stick held from 22 / 18 deg that finishes the exit, and the time it took');
  let sum = 0;
  for (const kmh of KMH) for (const thr of THR) {
    const row = [`  ${kmh} km/h gas ${thr}:`];
    for (const id of cars) { const cell = [];
      for (const X of [22, 18]) { let need = null, tt = null; for (let s2 = 0; s2 <= 1.001; s2 += 0.05) { const o = run(id, X, s2, thr, kmh, 1.5); if (o.done != null && o.back <= X + 2) { need = s2; tt = o.done; break; } } sum += need ?? 1.1; cell.push(`${need == null ? '>1' : need.toFixed(2)}/${tt == null ? '-' : tt.toFixed(2)}s`); }
      row.push(`${id} ${cell.join(' ')}`); }
    console.log(row.join(' |'));
  }
  console.log(`  sum of the least sticks: ${sum.toFixed(2)}`);
}
