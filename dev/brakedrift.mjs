// [brk] What the brake does to a drift, per car, on open flat ground, keyboard path (brake = 1 through the vehicle's own
// 0.25 s pedal ramp). --nobrk runs the same with the [brk] brake changes neutralized (the code before them);
// --set=key:val,... tries a spec number; --cars=a,b.
//
//   node dev/brakedrift.mjs held [--key=none|in|counter]
//     Handbrake entry from 75 km/h (key into a left turn + Space 0.3 s + gas), steering assist MEDIUM; the key is released
//     at 0.9 s and the gas stays down, the assist holds the angle. Once the slide has sat in 22-48 deg for 0.4 s the brake
//     goes down for a tap (0.2 / 0.4 s) or a hold (1.2 s), with the steer key held as --key during it. Two right feet: GAS
//     kept down ("both pedals") or LIFT (W -> S). Against the same run with no brake:
//       dB = extra peak slip angle (deg) in the 1.5 s from the brake; yaw% = peak yaw rate / yaw rate before; kmh = speed
//       lost by the end of the brake; S = spun (> 100 deg or rolling backwards)
//   node dev/brakedrift.mjs entry
//     Brake at turn-in: from a straight at 50/70/90/110 km/h, steer key held 1.2 s (then released) + gas, with the brake for
//     0 / 0.2 / 0.35 / 0.6 s first (gas off while braking), or 0.35 s with the gas kept down. Peak slip in 2 s. Summary:
//     mean extra angle the brake adds, and "snaps" (> 30 deg where the same turn-in without the brake stays < 15).
//   node dev/brakedrift.mjs mid
//     Brake while the slide is building: handbrake entry at 50/70 km/h, brake when the slip angle first reaches 15 or 25 deg,
//     tap 0.3 s or hold 1 s, gas kept or lifted; MEDIUM with no key / key into the turn, OFF with the countersteer key.
//     Mean and max extra peak angle over the no-brake run, new spins.
import { Sim, H } from './driftrig.mjs';
import { readFileSync } from 'node:fs';
import { keyRamp } from '../src/drift/input.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const KEY = F('key', 'none'), BASE = ARG.includes('--nobrk');
const SET = { ...(BASE ? { brakeSideCap: 1, rearSlideBrake: 1, diveK: 1, diveSlideK: 1 } : {}), ...Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; })) };
const man = JSON.parse(readFileSync(new URL('../public/drift/cars/manifest.json', import.meta.url))).cars;
const cars = F('cars', man.map((c) => c.id).join(',')).split(',');
const DEG = 180 / Math.PI;
const mk = (id, as) => { const sim = new Sim(id, null, { scoring: false, assist: as }); Object.assign(sim.v.S, SET); sim.v.setSpec(sim.v.S); return sim; };
const gearFor = (v, kmh) => { for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (kmh / 3.6 / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.8) break; } };
const f1 = (x) => (x == null ? '-' : x.toFixed(1)), f0 = (x) => String(Math.round(x));

// settled drift on the keys (MEDIUM), then the brake. tb = brake seconds (0 = reference); foot 'gas' | 'lift'
export function held(id, tb, foot, key = KEY) {
  const sim = mk(id, 0.65), v = sim.v; v.reset(0, 0, 0, 75 / 3.6); gearFor(v, 75);
  let ks = 0, bph = false;
  const drive = (t) => { ks = keyRamp(ks, t < 0.9 ? -1 : bph ? (key === 'in' ? -1 : key === 'counter' ? 1 : 0) : 0, H); return { steer: ks, digital: true, throttle: 1, brake: 0, handbrake: t > 0.1 && t < 0.4 ? 1 : 0 }; };
  let inT = 0, ok = false, rS = 0;
  sim.run(9, () => drive(sim.t), () => { const b = Math.abs(v.beta) * DEG; rS += (Math.abs(v.r) - rS) * H / 0.3; inT = sim.t > 2 && b > 22 && b < 48 && v.speed > 9 ? inT + H : 0; if (inT > 0.4) { ok = true; return false; } });
  if (!ok) return null;
  const b0 = Math.abs(v.beta) * DEG, sg = Math.sign(v.beta), s0 = v.speed, t0 = sim.t;
  let pk = -99, rpk = 0, dv = 0, spun = false;
  sim.run(1.5, () => { const t = sim.t - t0; bph = t < tb + 0.15; const i = drive(sim.t); if (t < tb) { i.brake = 1; if (foot === 'lift') i.throttle = 0; } return i; }, () => {
    const b = sg * v.beta * DEG; if (b > pk) pk = b; if (Math.abs(v.r) > rpk) rpk = Math.abs(v.r); if (sim.t - t0 <= Math.max(tb, 0.05)) dv = (s0 - v.speed) * 3.6; if (b > 100 || v.u < -1) spun = true;
  });
  return { b0, pk, yaw: rpk / Math.max(rS, 0.05) * 100, dv, spun };
}
// turn-in from a straight with the brake first (tb s, gas off unless thrB = 1)
export function entry(id, kmh, as, tb, thrB = 0) {
  const sim = mk(id, as), v = sim.v; v.reset(0, 0, 0, kmh / 3.6); gearFor(v, kmh);
  sim.run(0.6, () => ({ steer: 0, throttle: 0.5, brake: 0, handbrake: 0 }));
  let ks = 0, pk = 0; const t0 = sim.t;
  sim.run(2.0, () => { const t = sim.t - t0, b = t < tb; ks = keyRamp(ks, t < 1.2 ? -1 : 0, H); return { steer: ks, digital: true, throttle: b ? thrB : 1, brake: b ? 1 : 0, handbrake: 0 }; }, () => { const b = Math.abs(v.beta) * DEG; if (b > pk) pk = b; });
  return pk;
}
// handbrake entry, brake when the slip angle first reaches trig deg
export function building(id, kmh, as, trig, tb, foot, key) {
  const sim = mk(id, as), v = sim.v; v.reset(0, 0, 0, kmh / 3.6); gearFor(v, kmh);
  let ks = 0, pk = 0, sp = false, tB = null;
  sim.run(4, () => { const t = sim.t, b = Math.abs(v.beta) * DEG; if (tB === null && tb > 0 && t > 0.3 && b >= trig) tB = t; const br = tB !== null && t - tB < tb;
    ks = keyRamp(ks, t < 0.9 ? -1 : key === 'in' ? -1 : key === 'counter' ? 1 : 0, H);
    return { steer: ks, digital: true, throttle: br && foot === 'lift' ? 0 : 1, brake: br ? 1 : 0, handbrake: t > 0.1 && t < 0.4 ? 1 : 0 }; }, () => { const b = Math.abs(v.beta) * DEG; if (sim.t < 2.5 && b > pk) pk = b; if (b > 100 || v.u < -1) sp = true; });
  return [pk, sp];
}

const cmd = ARG.find((a) => !a.startsWith('--'));
if (BASE) console.log('(--nobrk: [brk] brake changes neutralized)');
if (cmd === 'held') {
  console.log(`KEYS, assist MEDIUM, key during the brake: ${KEY}. dB / yaw% / kmh lost (see header)`);
  console.log('car       b0  | GAS+brake tap.2  tap.4    hold1.2 | LIFT+brake tap.2  tap.4    hold1.2');
  const T = { g2: 0, g4: 0, gh: 0, l2: 0, l4: 0, lh: 0, sp: 0, n: 0, yaw: 0, yawMax: 0, dvh: 0 };
  for (const id of cars) {
    const out = [id.padEnd(8)];
    for (const foot of ['gas', 'lift']) {
      const ref = held(id, 0, foot); if (!ref) { out.push('no settled drift'); break; }
      if (foot === 'gas') out.push(f1(ref.b0).padStart(5), '|');
      for (const tb of [0.2, 0.4, 1.2]) {
        const r = held(id, tb, foot), d = r.pk - ref.pk; out.push(`${f1(d).padStart(5)}/${f0(r.yaw).padStart(3)}/${f0(r.dv).padStart(2)}${r.spun ? 'S' : ' '}`);
        T[(foot === 'gas' ? 'g' : 'l') + (tb === 0.2 ? '2' : tb === 0.4 ? '4' : 'h')] += d; if (r.spun) T.sp++; T.yaw += r.yaw / 6; T.yawMax = Math.max(T.yawMax, r.yaw); if (tb === 1.2) T.dvh += r.dv / 2;
      }
      if (foot === 'gas') { out.push('|'); T.n++; }
    }
    console.log(out.join(' '));
  }
  const n = T.n || 1; console.log(`mean dB  gas: ${f1(T.g2 / n)} / ${f1(T.g4 / n)} / ${f1(T.gh / n)}   lift: ${f1(T.l2 / n)} / ${f1(T.l4 / n)} / ${f1(T.lh / n)}   spins ${T.sp}   yaw% mean ${f0(T.yaw / n)} max ${f0(T.yawMax)}   km/h lost in the 1.2 s hold ${f0(T.dvh / n)}`);
}
if (cmd === 'entry') {
  for (const as of [0, 0.65]) {
    console.log(`\nassist ${as}: peak slip (deg) at 50 / 70 / 90 / 110 km/h for [no brake, brake .2, .35, .6 (gas off), .35 with gas]`);
    let ex = 0, n = 0; const snaps = [];
    for (const id of cars) {
      const row = [id.padEnd(8)];
      for (const k of [50, 70, 90, 110]) {
        const none = entry(id, k, as, 0), cells = [none];
        for (const [tb, th] of [[0.2, 0], [0.35, 0], [0.6, 0], [0.35, 1]]) { const p = entry(id, k, as, tb, th); cells.push(p); if (k < 110) { ex += Math.max(0, p - none); n++; if (p > 30 && none < 15) snaps.push(`${id}${k}:${f0(p)}`); } }
        row.push(cells.map((x) => f0(x).padStart(3)).join('') + ' |');
      }
      console.log(row.join(' '));
    }
    console.log(`assist ${as} (50-90 km/h): mean extra angle from the brake ${f1(ex / n)} deg, snaps ${snaps.length}  ${snaps.join(' ')}`);
  }
}
if (cmd === 'mid') {
  for (const as of [0.65, 0]) {
    let ex = 0, mx = 0, n = 0, sp = 0, w = '';
    for (const id of cars) for (const kmh of [50, 70]) for (const key of (as ? ['none', 'in'] : ['counter'])) {
      const [r, rs] = building(id, kmh, as, 0, 0, 'gas', key);
      for (const [tr, tb, ft] of [[15, 0.3, 'gas'], [15, 0.3, 'lift'], [25, 0.3, 'gas'], [25, 0.3, 'lift'], [25, 1, 'gas'], [25, 1, 'lift']]) {
        const [p, s2] = building(id, kmh, as, tr, tb, ft, key), d = p - r; ex += Math.max(0, d); n++; if (d > mx) { mx = d; w = `${id} ${kmh} key ${key} brake ${tb} ${ft}`; } if (s2 && !rs) sp++;
      }
    }
    console.log(`mid-slide brake, assist ${as}: mean extra ${f1(ex / n)} deg, max ${f1(mx)} (${w}), new spins ${sp}`);
  }
}
