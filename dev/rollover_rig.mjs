// [roll] Rollover rig (Node, headless): the real Vehicle stepped by driftrig's Sim on flat tarmac (or a curb), with the
// rollover model (rollover.js) after each step as game.js runs it. Per car: the static stability factor (SSF = t / 2h),
// the steady lateral load at which the inside wheels lift once the body has leaned on its springs (tipG), the tire's real
// friction (mu), and per scenario the peak real lateral load reached (g), the peak roll off the ground (deg) and whether
// it went over (ROOF / SIDE: where the body came to rest).
//   turnNN   a sharp turn at NN km/h: full lock in 0.25 s, the gas holding the speed (the default assist, as a player has it)
//   fishNN   a fishhook at NN km/h: full lock one way for 0.6 s, then full lock the other way (a lane change gone wrong)
//   slideNN  a flick into a slide at NN km/h: full lock one way for 0.45 s, then full lock the other way with the handbrake
//            pulled (0.35 s) and the gas on: the body swings from one side onto the other while it goes sideways
//   curbNN   sliding sideways at NN km/h into a 15 cm curb (a tripped rollover)
//   node dev/rollover_rig.mjs [--cars=keitruck,s13] [--tests=turn60,slide50,curb30]
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const D = await import('./driftrig.mjs'); process.argv = _argv;
const { Sim, H } = D;
const RO = await import('../src/drift/rollover.js');
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const G = 9.81, DEG = 180 / Math.PI;
const CARS = F('cars', 'keitruck,golfcart,quad,rv,ct680,cybertruck,slingshot,ioniq5n,laurel,chaser,ae86,e36,s13,gt500,r35,gokart,zgt4,amggt3,m4gt3,lc70,r18,f1').split(',');
const TESTS = F('tests', 'turn40,turn60,turn80,fish60,fish80,slide50,slide70,curb15,curb25,curb35,curb50').split(',');
const IN = (o) => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, digital: false, ...o });
const ssf = (S) => S.track / 2 / (S.cgH ?? 0.47);

function run(id, test) {
  const kind = test.replace(/\d+/g, ''), kmh = +test.replace(/\D+/g, ''), sim = new Sim(id, null, { scoring: false, assist: 0.65 }), v = sim.v, S = v.S;
  const R = RO.makeRoll(), curb = kind === 'curb';
  // ground: flat, or a 15 cm curb running along the car 1.2 m off its right side (car frame right = -x at heading 0)
  const gAt = curb ? (x) => (x < -(S.track / 2 + 1.2) ? 0.15 : 0) : () => 0;
  const top = S.vGov ? S.vGov * 3.6 : 999, V = Math.min(kmh, top * 0.95) / 3.6;
  if (curb) { v.reset(0, 0, 0, 0); v.vx = -V; } else v.reset(0, 0, 0, V);
  let pkA = 0, pkPhi = 0, t = 0;
  const secs = curb ? 2.5 : 4.5, n = Math.round(secs / H);
  for (let i = 0; i < n; i++, t += H) {
    if (!R.tumble) {
      let inp;
      if (curb) inp = IN({});
      else if (kind === 'turn') inp = IN({ steer: -Math.min(1, t / 0.25), throttle: Math.max(0, Math.min(1, (V - v.speed) * 0.5 + 0.3)) });
      else if (kind === 'fish') inp = IN({ steer: t < 0.6 ? -Math.min(1, t / 0.15) : Math.min(1, -1 + (t - 0.6) / 0.075), throttle: Math.max(0, Math.min(1, (V - v.speed) * 0.5 + 0.3)) });
      else inp = IN({ steer: t < 0.45 ? Math.min(1, t / 0.15) : Math.max(-1, 1 - (t - 0.45) / 0.075), handbrake: t > 0.5 && t < 0.85 ? 1 : 0, throttle: t > 0.85 ? 0.8 : 0.3 });
      sim.step(inp);
    }
    RO.preStep(R, v, [0, 0, 0, 0], H); RO.postStep(R, v, gAt, H);
    if (!R.tumble) { const A = R.AR != null ? Math.abs(R.AR) / G : 0; if (A > pkA) pkA = A; if (Math.abs(R.phi) > pkPhi) pkPhi = Math.abs(R.phi); }
    if (R.tumble && R.done) break;
  }
  if (R.tumble) { while (!R.done) RO.postStep(R, v, gAt, H); const uy = R.tumble.M[1][1]; return { g: pkA, phi: 90, over: uy < -0.5 ? 'ROOF' : uy < 0.5 ? 'SIDE' : 'WHEELS' }; }
  return { g: pkA, phi: pkPhi * DEG, over: '' };
}

const rows = [];
for (const id of CARS) {
  const S = D.specOf(id), row = { car: id, SSF: ssf(S).toFixed(2), tipG: RO.tipG ? RO.tipG(S).toFixed(2) : '-', mu: (S.tireMu ?? 1).toFixed(2) };
  for (const tst of TESTS) { const o = run(id, tst); row[tst] = o.over ? 'FLIP-' + o.over : (tst.startsWith('curb') || !o.g ? '' : o.g.toFixed(2) + 'g ') + (o.phi > 0.5 ? o.phi.toFixed(0) + 'd' : 'ok'); }
  rows.push(row);
}
D.table(rows);
console.log('(turn / fish / slide: peak real lateral load in g, then the peak roll off the ground in deg or ok = four wheels down; FLIP-ROOF / FLIP-SIDE = over, resting there)');
