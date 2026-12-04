// [rate] Garage ratings from measured behavior + the real spec sheet. Every car through the same tests (flat ground, assist
// OFF, a skilled driver: dev/realrig.mjs hands and hold, dev/character.mjs power / lift), then:
//   DRIFT   how readily and how far it slides: handbrake entry (yaw rate, angle at 0.8 s), power-over from a 45 km/h
//           corner, the speed a held drift keeps (hold, handbrake tap), the angle still there after the tap
//   CONTROL how easy it is to keep in hand: angle range while holding 35 deg (stick and keys), spins (turned into a held
//           drift, holding, a 120 km/h slalom), the tail's swing on a lift-off at the limit, the swing on raw steering
//           after a handbrake entry (cars.js measure), the other-way transition
//   SPEED   real top speed; ACCEL real 0-100 and the measured 0-200; BRAKING measured 100-0
// All on decimals, no 0 and no 10 (0.5 .. 9.8). Style: entry rate (quick / progressive / lazy).
//   node dev/rate.mjs [--cars=a,b] [--json=out.json]      (prints a table and the STATS lines for cars.js)
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { R, Hands, holdCtl, rearA } = await import('./realrig.mjs'); const CH = await import('./character.mjs'); const { specOf, Sim, H } = await import('./driftrig.mjs'); process.argv = _argv;
import { measured } from '../src/drift/cars.js';
import { keyRamp } from '../src/drift/input.js';
import { readFileSync, writeFileSync } from 'node:fs';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(',');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), map = (v, a, b, c, d) => c + (d - c) * clamp((v - a) / (b - a), 0, 1), r1 = (x) => Math.round(x * 10) / 10;
const nums = (s) => (String(s).match(/-?\d+(\.\d+)?/g) || []).map(Number);
// [rate] a HUMAN holding a drift: the skilled hold of realrig, but seen and acted on `lag` s late (reaction time), the stick
// turned at most 4/s and the throttle foot easing at 3/s. Handbrake entry at 70 km/h, then 6 s asking 35 deg. A forgiving
// chassis stays near 35 with a small spread; a twitchy or snappy one swings (bigger spread) or spins; a lazy one sags.
// Returns the rear slip's spread (sd, deg), its mean, the speed kept and whether it spun.
export function human(id, lag = 0.2, kmh = 70) {
  // the input is what a player gives: in a slide the stick IS the countersteer (vehicle.js [cnt]: ~15-20% holds the angle on
  // the gas, more straightens it), so the driver sets a countersteer from the angle and its rate as seen `lag` s ago, moving
  // the stick at most 4/s, and trims the angle with the right foot (eased at 3/s)
  const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v, q = [], nLag = Math.round(lag / H), DEG = 180 / Math.PI; v.reset(0, 0, 0, kmh / 3.6);
  let thr = 0.8, st = 0, n = 0, sum = 0, sq = 0, spun = false, spd = 0;
  sim.run(7, (s, t) => {
    if (t < 0.4) { st = Math.max(-1, st - 6 * H); return { steer: st, digital: false, throttle: 0.8, brake: 0, handbrake: t > 0.05 && t < 0.35 ? 1 : 0 }; }
    q.push({ a: rearA(v), bd: v.betaDot }); const o = q.length > nLag ? q.shift() : q[0], e = 35 / DEG - o.a;   // + = wants more angle
    const want = clamp(0.2 - e * 1.2 + o.bd * 0.25, -0.4, 1), thrW = clamp(0.6 + e * 1.6 - o.bd * 0.25, 0, 1);
    st += clamp(want - st, -4 * H, 4 * H); thr += clamp(thrW - thr, -3 * H, 3 * H);
    return { steer: st, digital: false, throttle: thr, brake: 0, handbrake: 0 };
  }, (s, t) => { const a = rearA(v) * DEG; if (Math.abs(a) > 100 || v.u < -0.5) spun = true; if (t > 2 && !spun) { n++; sum += a; sq += a * a; spd += v.speed * 3.6; } });
  const m = n ? sum / n : 0; return { sd: n ? Math.sqrt(Math.max(0, sq / n - m * m)) : 40, mean: m, kmh: n ? spd / n : 0, spun };
}
// [feel] how a drift actually goes for a human (reacting `lag` s late, stick and foot rate-limited as in human()), by three
// ways in: 'hb' a handbrake entry at 70 km/h; 'power' 40 km/h, turn in and floor it (power-over); 'lift' 110 km/h, turn in
// hard, lift for 0.4 s, then back on the gas (lift-off oversteer); 'kick' 70 km/h, turn in, clutch kick on full throttle. Then the same hands try to hold 35 deg for 6 s.
// held = seconds within 20-55 deg; sd = spread while held; spun; peak angle.
export function feel(id, tech = 'hb', lag = 0.22, keys = false) {
  const kmh = tech === 'hb' || tech === 'kick' ? 70 : tech === 'power' ? 40 : 110, sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v, q = [], nLag = Math.round(lag / H), DEG = 180 / Math.PI;
  v.reset(0, 0, 0, kmh / 3.6); if (tech === 'power') { for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.55) break; } }
  const tIn = tech === 'lift' ? 0.9 : tech === 'power' ? 1.2 : tech === 'kick' ? 0.6 : 0.4;
  let thr = tech === 'lift' ? 0.5 : 0.8, st = 0, held = 0, n = 0, sum = 0, sq = 0, spun = false, pk = 0, entered = false;
  sim.run(tIn + 6, (s, t) => {
    if (t < tIn) { st = Math.max(-1, st - 6 * H); const th = tech === 'power' || tech === 'kick' ? 1 : tech === 'lift' ? (t > 0.4 ? 0 : 0.5) : 0.8; return { steer: st, digital: false, throttle: th, brake: 0, handbrake: tech === 'hb' && t > 0.05 && t < 0.35 ? 1 : 0, clutch: tech === 'kick' && t > 0.1 && t < 0.35 }; }
    q.push({ a: rearA(v), bd: v.betaDot }); const o = q.length > nLag ? q.shift() : q[0], e = 35 / DEG - o.a;
    const want = clamp(0.2 - e * 1.2 + o.bd * 0.25, -0.4, 1), thrW = clamp(0.6 + e * 1.6 - o.bd * 0.25, 0, 1);
    if (keys) { const kk = want > 0.35 ? 1 : want < -0.2 ? -1 : 0; st = keyRamp(st, kk, H); return { steer: st, digital: true, throttle: thrW > 0.5 ? 1 : 0, brake: 0, handbrake: 0 }; }   // a keyboard player: keys on / off
    st += clamp(want - st, -4 * H, 4 * H); thr += clamp(thrW - thr, -3 * H, 3 * H);
    return { steer: st, digital: false, throttle: thr, brake: 0, handbrake: 0 };
  }, (s, t) => { const a = rearA(v) * DEG; pk = Math.max(pk, Math.abs(a)); if (Math.abs(a) > 100 || v.u < -0.5) spun = true; if (spun) return; if (a > 20 && a < 55) { held += H; n++; sum += a; sq += a * a; } });
  const m = n ? sum / n : 0; return { held, sd: n ? Math.sqrt(Math.max(0, sq / n - m * m)) : 0, spun, pk };
}
export function metrics(id) {
  const S = specOf(id), car = man.find((c) => c.id === id), M = measured(S), o = { id };
  let n = nums(R.entry(id, 'pad')); o.rate = n[0]; o.a8 = n[2];
  for (const dev of ['pad', 'keys']) { const s = R.hold(id, dev), q = s.match(/(-?\d+)-(-?\d+) avg (-?\d+) (\d+)kmh/); o['hold_' + dev] = +q[2] - +q[1]; o['holdKmh_' + dev] = +q[4]; o['holdSpun_' + dev] = /SPUN/.test(s); }
  let s = R.hbtap(id, 'pad'); n = nums(s); o.tapKmh = n[1]; o.tapAng = Math.abs(n[2]); o.tapSpun = /SPUN/.test(s);
  s = R.into(id, 'pad'); o.intoSpin = /SPIN/.test(s); o.intoT = o.intoSpin ? nums(s.split('SPIN')[1])[0] : 9;
  s = R.slalom(id); o.slalom = nums(s)[0];
  s = R.switch(id, 'pad'); o.switchOK = /OK/.test(s);
  { let sd = 0, mean = 0, kmh = 0, spins = 0; for (const [lag, k] of [[0.15, 80], [0.22, 80], [0.3, 80]]) { const h = human(id, lag, k); sd += h.sd / 3; mean += h.mean / 3; kmh += h.kmh / 3; spins += h.spun ? 1 : 0; } Object.assign(o, { hSd: sd, hMean: mean, hKmh: kmh, hSpins: spins }); }
  const p = CH.power(id), l = CH.lift(id); o.power = p.pk; o.powerSpun = p.spun; o.lift = l.pk;
  o.rawSwing = M.rawSwing; o.brake = M.brake; o.t100 = car.spec.zeroTo100 || M.t100; o.t200 = M.t200; o.top = car.spec.topKmh || M.top;
  return o;
}
export function score(o) {
  // DRIFT: readiness (entry rate / angle, power-over) + carry (speed held sideways, angle kept after the tap)
  const ready = map(o.rate, 30, 80, 0, 2.6) + map(o.a8, 18, 40, 0, 1.2) + map(o.power, 6, 45, 0, 1.6);
  const carry = map((o.holdKmh_pad + o.holdKmh_keys) / 2, 15, 60, 0, 1.6) + map(o.tapKmh, 15, 55, 0, 1.0) + map(o.tapAng, 10, 30, 0, 1.0);
  const drift = clamp(0.6 + ready + carry - (o.holdSpun_pad ? 0.5 : 0), 0.5, 9.8);
  // CONTROL: steady angle in the hold, no spins, a calm tail on a lift, a moderate swing on raw steering, a clean transition
  const steady = map(o.hSd, 12, 1.5, 0, 2.4) + map(o.hold_keys, 30, 4, 0, 0.8) - o.hSpins * 0.6 - map(Math.abs(35 - o.hMean), 4, 20, 0, 1.0);
  const spins = (o.intoSpin ? map(o.intoT, 1, 3, 1.6, 0.6) : 0) + (o.holdSpun_pad ? 1 : 0) + (o.holdSpun_keys ? 0.8 : 0) + (o.tapSpun ? 0.8 : 0) + (o.powerSpun ? 0.8 : 0) + map(o.slalom, 8, 30, 0, 1.2);
  const tail = map(o.lift, 5, 2.5, 0, 1.4) + map(o.rawSwing, 95, 55, 0, 2.2) + map(o.power, 50, 10, 0, 0.8) + (o.switchOK ? 0.6 : 0);
  const control = clamp(2.2 + steady + tail - spins, 0.5, 9.8);
  const speed = clamp(map(o.top, 180, 480, 1.2, 9.8), 0.5, 9.8);
  // ACCEL: 0-100 (log scale) 60%, 0-200 40%; anchors: Nevera R (1.8 s / 4.3 s) 9.8
  const a100 = map(Math.log(o.t100), Math.log(9), Math.log(1.8), 1.0, 9.8), a200 = map(Math.log(Math.min(o.t200, 60)), Math.log(50), Math.log(4.3), 1.0, 9.8);
  const accel = clamp(0.6 * a100 + 0.4 * a200, 0.5, 9.8);
  const braking = clamp(map(o.brake, 44, 13, 1.5, 9.8), 0.5, 9.8);
  const style = o.rate >= 68 ? 'quick, twitchy' : o.rate >= 52 ? 'balanced' : o.rate >= 42 ? 'progressive' : 'lazy, slow to rotate';
  // [rate] how it drifts, or fails to, for a delayed human: entry (handbrake yaw rate; no handbrake = none) and the hold
  const entry = o.rate < 15 ? 'no way in' : o.rate >= 60 ? 'easy in' : o.rate >= 45 ? 'medium in' : 'hard in';
  const hold = o.hSpins ? 'spins' : o.hSd > 8 ? 'over-rotates, snaps' : o.hMean < 15 ? 'snaps back to grip' : o.hMean < 28 ? 'fades, cannot keep the angle' : o.hSd > 2 ? 'uneven hold' : 'holds smoothly';
  const mode = entry + ', ' + hold;
  return { speed: r1(speed), accel: r1(accel), control: r1(control), drift: r1(drift), braking: r1(braking), style, mode };
}
if (process.argv[1].endsWith('rate.mjs')) {
  const rows = [];
  for (const id of cars) { const o = metrics(id), sc = score(o); rows.push({ o, sc }); console.error(id, JSON.stringify(o)); }
  if (F('json', null)) writeFileSync(F('json'), JSON.stringify(rows.map((r) => r.o)));
  console.log('car        speed accel control drift braking  overall  style');
  for (const { o, sc } of rows) console.log(`${o.id.padEnd(10)} ${String(sc.speed).padStart(5)} ${String(sc.accel).padStart(5)} ${String(sc.control).padStart(7)} ${String(sc.drift).padStart(5)} ${String(sc.braking).padStart(7)}  ${r1((sc.speed + sc.accel + sc.control + sc.drift + sc.braking) / 5).toFixed(1).padStart(7)}  ${sc.style}; ${sc.mode}`);
}
