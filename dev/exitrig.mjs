// [exit] The end of a drift, traced: yaw rate and rear slip angle through the exit, step by step (1/240 s), on keys and a pad.
// A held 35 deg drift at 65 km/h (realrig's skilled hold), then one of:
//   lift  : the gas lifted, the countersteer held where it is (the classic exit)
//   ease  : the gas eased off over 1 s, the hands following the slide
//   cnt   : full countersteer with a lift until the tail comes back
//   rel   : (keys) the countersteer key let go, the gas at 30%: the car straightens by itself
// Reports, per car and exit, the time to under 8 deg, the overshoot the other way and the kinks: the largest step in yaw
// acceleration (deg/s^2 between steps, a jolt; from the start of the exit to 0.3 s after it is straight) and in the front-wheel angle rate. A smooth exit has no spikes; --plot prints
// the trace (t, rear slip, yaw rate, wheel angle) every 20 ms.
//   node dev/exitrig.mjs [--cars=a,b] [--exits=lift,ease,cnt] [--dev=pad,keys] [--plot] [--set=k:v]
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { Sim, H } = await import('./driftrig.mjs'); process.argv = _argv;
import { keyRamp } from '../src/drift/input.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const SET = Object.fromEntries(F('set', '').split(',').filter(Boolean).map((kv) => { const [k, x] = kv.split(':'); return [k, +x]; }));
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), PLOT = ARG.includes('--plot');
const cars = F('cars', 's13,missile,ae86,spindle,p930,tesla').split(','), exits = F('exits', 'lift,ease,cnt').split(','), devs = F('dev', 'pad,keys').split(',');
const rearA = (v) => (v.speed > 3 ? Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3)) : 0);
const frontPath = (v) => Math.atan2(v.vlat - v.r * v.lf, Math.max(Math.abs(v.u), 1));
function run(id, exit, dev) {
  const sim = new Sim(id, null, { scoring: false, assist: 0 }), v = sim.v; Object.assign(v.S, SET); v.setSpec(v.S);
  const sp = 65 / 3.6, b = 35 / DEG; v.reset(0, 0, b, sp); v.vx = 0; v.vz = sp; v.r = sp / 25;
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (sp / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.7) break; }
  v.wRear = sp * Math.cos(b) * 1.3 / v.S.wheelR;
  let c = 0, ks = 0, t0 = 1.5, out = null, opp = 0, oppR = 0, r0s = null, phase = 0, prev = null, jR = 0, jS = 0, jRt = 0;
  // hands: closed loop on the road wheels (see realrig Hands), on a stick or the keys
  const hands = (delta) => { const e = clamp((v.steer - delta) / (v.S.rackLock ?? v.S.steerLock), -1, 1);
    if (dev === 'pad') { c = clamp(c + clamp(e * 9 * H * 8, -6 * H, 6 * H), -1, 1); return { steer: c, digital: false }; }
    ks = keyRamp(ks, Math.abs(e) < 0.05 ? 0 : Math.sign(e), H); return { steer: ks, digital: true }; };
  const hold = () => { const ab = rearA(v), e = 35 / DEG - ab; return { delta: -frontPath(v) + v.S.slipPeakA * 0.5 + clamp(e * 0.6 - v.betaDot * 0.12, -0.25, 0.25), thr: clamp(0.55 + e * 2.2 - v.betaDot * 0.35, 0.05, 1) }; };
  sim.run(t0 + 3, (s, t) => {
    if (t < t0) { const q = hold(); return { ...hands(q.delta), throttle: q.thr, brake: 0, handbrake: 0 }; }
    const te = t - t0, a = rearA(v);
    // on the keys the exits are plain key patterns (no closed loop, so every jolt is the car's): the countersteer key held
    // (lift / ease), or held until the tail is back under 10 deg and then released (cnt)
    if (dev === 'keys' && exit === 'rel') { ks = keyRamp(ks, te < 0.15 ? 1 : 0, H); return { steer: ks, digital: true, throttle: 0.3, brake: 0, handbrake: 0 }; }   // rel: let go of the countersteer key, part throttle: the car comes back straight on its own
    if (dev === 'keys') { if (phase === 0 && a < 10 / DEG) phase = 1; ks = keyRamp(ks, exit === 'cnt' && phase ? 0 : 1, H);
      const q = hold(); return { steer: ks, digital: true, throttle: exit === 'ease' ? q.thr * clamp(1 - te, 0, 1) : exit === 'cnt' && phase ? 0.3 : 0, brake: 0, handbrake: 0 }; }
    if (exit === 'lift') return { ...hands(-frontPath(v) + v.S.slipPeakA * 0.5), throttle: 0, brake: 0, handbrake: 0 };
    if (exit === 'ease') { const q = hold(); return { ...hands(-frontPath(v) + v.S.slipPeakA * 0.5), throttle: q.thr * clamp(1 - te, 0, 1), brake: 0, handbrake: 0 }; }
    if (phase === 0 && a < 10 / DEG) phase = 1;
    return { ...hands(phase === 0 ? -frontPath(v) - v.S.slipPeakA : 0), throttle: phase ? 0.3 : 0, brake: 0, handbrake: 0 };
  }, (s, t) => {
    if (t < t0) return; const te = t - t0, a = rearA(v) * DEG, r = v.r * DEG, st = v.steer * DEG;
    if (out == null && a < 8) out = te; opp = Math.max(opp, -a); if (r0s == null) r0s = Math.sign(r) || 1; oppR = Math.max(oppR, -r * r0s);
    if (prev) { const ar = (r - prev.r) / H, as = (st - prev.st) / H; if (prev.ar != null && te > 0.05 && Math.abs(a) < 32 && (out == null || te < out + 0.3)) { const d = Math.abs(ar - prev.ar); if (d > jR) { jR = d; jRt = te; } jS = Math.max(jS, Math.abs(as - prev.as)); } prev = { r, st, ar, as }; } else prev = { r, st };
    if (PLOT && Math.round(te / H) % 5 === 0 && te < 2) console.log(`  ${id} ${exit} ${dev} t ${te.toFixed(3)} slip ${a.toFixed(1)} yaw ${r.toFixed(1)} wheel ${st.toFixed(1)}`);
  });
  return `${out == null ? '  -  ' : out.toFixed(2)}s opp ${opp.toFixed(1).padStart(4)} oppYaw ${oppR.toFixed(0).padStart(3)} jolt ${(jR / 1000).toFixed(1).padStart(4)}k@${jRt.toFixed(2)} wheel-jolt ${(jS / 1000).toFixed(1).padStart(4)}k`;
}
console.log('exit: s to under 8 deg / overshoot / largest step in yaw accel (k deg/s^2 per step, at t) / in wheel rate');
for (const ex of exits) for (const dev of devs) for (const id of cars) console.log(`${ex.padEnd(4)} ${dev.padEnd(4)} ${id.padEnd(9)} ${run(id, ex, dev)}`);
