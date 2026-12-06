// [swing2] The end of a drift the way a player ends it ("at the very end it launches the other way and launches you into the
// drift on the other side"). A held drift (exitrig's skilled hold, 1.5 s, --ang deg at --kmh), then a human exit, assist OFF:
//   keys  rel    : the countersteer key let go at once
//         unwind : the countersteer key held until the rear slip is under 15 deg, then let go
//         tap    : the countersteer key let go, then tapped back for 0.1 s when the slip is under 15 deg
//   pad   unwind : the stick wound back from its countersteer to center over 0.5 s
//         late   : the stick held where it is until the rear slip is under 12 deg, then wound back over 0.25 s
//         follow : the hands keep the wheels pointed along the car's direction of travel until straight
//         rel    : the stick let go at once
// and the gas: /ease (eased from the hold to 30% over 0.5 s, the default), /keep (kept at the hold's), /lift (off).
// Reported: the overshoot (rear-axle slip the other way, deg), the body slip the other way, the yaw rate the other way once
// it is straight (deg/s), the path's swing the other way after it is straight (deg: how far the car's direction of travel
// turns back past where it was going), the time until it is straight (rear slip under 3 deg for 0.5 s), and FLICK when the
// other way passes 10 deg (a drift the other way). --trace prints t, rear slip, body slip, yaw rate, wheel angle, input,
// the axles' lateral forces (kN), their yaw accelerations and the slide damper's (deg/s^2), every 25 ms of the exit.
//   node dev/exitswing.mjs run [--cars=a,b] [--exits=keys:rel/ease,pad:late/keep] [--kmh=65] [--ang=35] [--trace] [--set=k:v] [--tune=k:v]
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { Sim, H } = await import('./driftrig.mjs'); process.argv = _argv;
import { keyRamp } from '../src/drift/input.js';
import { TUNE } from '../src/drift/cars.js';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const kv = (s) => Object.fromEntries(String(s).split(',').filter(Boolean).map((q) => { const [k, x] = q.split(':'); return [k, +x]; }));
const SET = kv(F('set', '')), TUN = kv(F('tune', ''));
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, TRACE = ARG.includes('--trace');
const cars = F('cars', 's13,ae86,missile,gt500').split(','), KMH = +F('kmh', 65), ANG = +F('ang', 35), AS = +F('assist', 0), REACT = +F('react', 0.2), PADC = +F('padc', 0.6), THRU = +F('thru', 3);
const DEFX = 'keys:rel/ease,keys:rel/keep,keys:unwind/ease,keys:unwind/keep,keys:tap/keep,pad:unwind/ease,pad:unwind/keep,pad:late/keep,pad:follow/ease,pad:rel/keep';
const exits = F('exits', DEFX).split(',');
const rearA = (v) => (v.speed > 3 ? Math.atan2(v.vlat + v.r * v.lr, Math.max(Math.abs(v.u), 3)) : 0);
const frontPath = (v) => Math.atan2(v.vlat - v.r * v.lf, Math.max(Math.abs(v.u), 1));
if (Object.keys(TUN).length) for (const id of cars) TUNE[id] = { ...(TUNE[id] || {}), ...TUN };
export function run(id, exit, trace = false) {
  const [dev, rest] = exit.split(':'), [kind, gas = 'ease'] = rest.split('/');
  const sim = new Sim(id, null, { scoring: false, assist: AS }), v = sim.v; Object.assign(v.S, SET); v.setSpec(v.S); v.dbg = {};
  const sp = KMH / 3.6, b = ANG / DEG; v.reset(0, 0, b, sp); v.vx = 0; v.vz = sp; v.r = sp / 25;
  for (let g = 1; g <= v.S.gears.length; g++) { v.gear = g; if (sp / v.S.wheelR * v.S.gears[g - 1] * v.S.final * 60 / (2 * Math.PI) < v.S.redline * 0.7) break; }
  v.wRear = sp * Math.cos(b) * 1.3 / v.S.wheelR;
  let c = 0, ks = 0, phase = 0, c0 = null, thr0 = null, tPh = 0, opp = 0, oppB = 0, oppR = 0, swing = 0, crs0 = null, straightT = null, okT = 0, sg = 1, out = null, rows = [], lastIn = null;
  const t0 = 1.5;
  const hands = (delta) => { const e = clamp((v.steer - delta) / (v.S.rackLock ?? v.S.steerLock), -1, 1);
    if (dev === 'pad') { c = clamp(c + clamp(e * 9 * H * 8, -6 * H, 6 * H), -1, 1); return { steer: c, digital: false }; }
    ks = keyRamp(ks, Math.abs(e) < 0.05 ? 0 : Math.sign(e), H); return { steer: ks, digital: true }; };
  const hold = () => { const ab = rearA(v), e = ANG / DEG - ab; return { delta: -frontPath(v) + v.S.slipPeakA * 0.5 + clamp(e * 0.6 - v.betaDot * 0.12, -0.25, 0.25), thr: clamp(0.55 + e * 2.2 - v.betaDot * 0.35, 0.05, 1) }; };
  sim.run(t0 + 4, (s, t) => {
    if (t < t0) { const q = hold(), o = { ...hands(q.delta), throttle: q.thr, brake: 0, handbrake: 0 }; lastIn = o; return o; }
    const te = t - t0, a = rearA(v);
    if (c0 == null) { c0 = dev === 'pad' ? c : ks; thr0 = lastIn.throttle; sg = Math.sign(a) || 1; }
    const thr = gas === 'keep' ? thr0 : gas === 'lift' ? 0 : lerp(thr0, 0.3, clamp(te / 0.5, 0, 1)), cs = sg;   // cs: the countersteer's sign on the input
    let o;
    if (dev === 'keys') {
      if (phase === 0 && a * sg < (kind === 'through' ? THRU : 15) / DEG) { phase = 1; tPh = te; }
      const key = kind === 'unwind' && phase === 0 ? cs : kind === 'tap' && phase === 1 && te - tPh < 0.1 ? cs : kind === 'through' && (phase === 0 || te - tPh < REACT) ? cs : 0; ks = keyRamp(ks, key, H);
      o = { steer: ks, digital: true, throttle: thr };
    } else if (kind === 'unwind') { c = c0 * clamp(1 - te / 0.5, 0, 1); o = { steer: c, digital: false, throttle: thr }; }
    else if (kind === 'late') { if (phase === 0 && a * sg < 12 / DEG) { phase = 1; tPh = te; } c = phase ? c0 * clamp(1 - (te - tPh) / 0.25, 0, 1) : c0; o = { steer: c, digital: false, throttle: thr }; }
    else if (kind === 'through') { if (phase === 0 && a * sg < THRU / DEG) { phase = 1; tPh = te; } c = cs * PADC * (phase ? clamp(1 - (te - tPh - REACT) / 0.15, 0, 1) : clamp(te / 0.15, 0, 1)); o = { steer: c, digital: false, throttle: thr }; }
    else if (kind === 'follow') { o = { ...hands(-v.beta), throttle: thr }; }
    else { c = 0; o = { steer: 0, digital: false, throttle: thr }; }
    o.brake = 0; o.handbrake = 0; lastIn = o; return o;
  }, (s, t) => {
    if (t < t0) return;
    const te = t - t0, a = rearA(v) * DEG * sg, bb = v.beta * DEG * sg, r = v.r * DEG * sg, crs = Math.atan2(v.vx, v.vz) * DEG * sg;
    if (out == null && a < 3) { out = te; crs0 = crs; }
    opp = Math.max(opp, -a); oppB = Math.max(oppB, -bb); if (out != null) { oppR = Math.max(oppR, -r); swing = Math.max(swing, ((crs0 - crs + 540) % 360) - 180); }
    if (Math.abs(a) < 3) { okT += H; if (okT >= 0.5 && straightT == null) straightT = te - 0.5; } else okT = 0;
    if (trace && Math.round(te / H) % 6 === 0 && te < 1.6) { const D = v.dbg;
      rows.push(`  ${te.toFixed(3)} rear ${a.toFixed(1).padStart(6)} body ${bb.toFixed(1).padStart(6)} yaw ${r.toFixed(1).padStart(6)} wheel ${(v.steer * DEG * sg).toFixed(1).padStart(6)} in ${(lastIn.steer * sg).toFixed(2).padStart(5)} thr ${lastIn.throttle.toFixed(2)} FyF ${(D.FyF * sg / 1000).toFixed(2).padStart(6)} FyR ${(D.FyR * sg / 1000).toFixed(2).padStart(6)} yawAcc F ${(D.tauF / D.Iz * DEG * sg).toFixed(0).padStart(5)} R ${(D.tauR / D.Iz * DEG * sg).toFixed(0).padStart(5)} damp ${((D.damp || 0) * DEG * sg).toFixed(0).padStart(5)} slipR ${((v.wRear * v.S.wheelR - v.u) / Math.max(v.u, 3)).toFixed(2)} kmh ${(v.speed * 3.6).toFixed(0)}`); }
  });
  return { out, opp, oppB, oppR, swing, straightT, flick: opp > 10, rows };
}
if (!process.env.EXS_LIB) {
  console.log(`exit swing, ${KMH} km/h ${ANG} deg hold, assist ${AS}${Object.keys(SET).length ? ' set ' + JSON.stringify(SET) : ''}${Object.keys(TUN).length ? ' tune ' + JSON.stringify(TUN) : ''}: overshoot rear / body (deg), yaw the other way after (deg/s), path swing back (deg), s to straight`);
  for (const ex of exits) for (const id of cars) {
    const o = run(id, ex, TRACE);
    console.log(`${ex.padEnd(17)} ${id.padEnd(8)} opp ${o.opp.toFixed(1).padStart(5)} body ${o.oppB.toFixed(1).padStart(5)} yaw ${o.oppR.toFixed(0).padStart(4)} swing ${o.swing.toFixed(1).padStart(5)} straight ${o.straightT == null ? '  -  ' : o.straightT.toFixed(2)}s${o.flick ? '  FLICK' : ''}`);
    if (TRACE) console.log(o.rows.join('\n'));
  }
}
