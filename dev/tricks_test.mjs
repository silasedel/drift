// [trick2] Scripted checks of scoring.js's spins and feint: a kinematic stand-in car (the slip and yaw share a sign in a slide, as in vehicle.js; exact slip, yaw and speed), so each case
// is the same every run.   node dev/tricks_test.mjs
import { Scoring } from '../src/drift/scoring.js';
const D = Math.PI / 180, H = 1 / 240;
// segs: [seconds, yaw rate deg/s, throttle of the course turn deg/s]; crash: time of a hard front hit
function play(segs, { speed = 18, crash = -1, road = 4, grip = null } = {}) {
  const sc = new Scoring(), ev = []; let h = 0, c = 0, x = 0, z = 0, s = 0, t = 0;
  for (const [T, r, cr] of segs) for (let k = 0; k < T / H; k++, t += H) {
    h += r * D * H; c += cr * D * H; x += Math.sin(c) * speed * H; z += Math.cos(c) * speed * H; s += speed * H;
    const a = h - c, u = Math.cos(a) * speed, vlat = Math.sin(a) * speed, hit = Math.abs(t - crash) < H, sl = grip && t > grip[0] && t < grip[1] ? 0.4 : Math.abs(a) > 0.1 || Math.abs(r) > 150 ? 2 : 0;
    const beta = Math.atan2(vlat, Math.abs(u)), v = { x, z, h, speed, vx: Math.sin(c) * speed, vz: Math.cos(c) * speed, u, vlat, beta, r: r * D, slip: [1, 1, sl, sl], surf: [] };
    sc.update(H, v, { onRoad: road, active: true, s, lapLen: 0, contact: hit ? { n: 1, vn: 5, rear: -1, side: -1, front: 5, loss: 0, yaw: 0, raw: 0 } : { n: 0, raw: 0 } });
    while (sc.events.length) ev.push(sc.events.shift().text);
  }
  return ev.join(' | ');
}
let bad = 0; const ok = (name, out, want, not) => { const p = (!want || want.test(out)) && !(not && not.test(out)); if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name.padEnd(34), out); };
// in: a 40 degree slide held 1 s; spin: the rest of the turn at 300 deg/s; out: straight
const slide = [[0.4, 100, 0], [1, 20, 20]], spin = (n) => [[(360 * n - 40) / 300, 300, 0]], out = [[2.5, 0, 0]];
ok('360', play([...slide, ...spin(1), ...out]), /360 SPIN \+2,500.*BANKED/);
ok('720', play([...slide, ...spin(2), ...out]), /720 SPIN \+6,000.*BANKED/, /360 SPIN/);
ok('360, crash in the drift before', play([...slide, ...spin(1), ...out], { crash: 1.3 }), /CRASH/, /SPIN \+/);
ok('360, crash half way', play([...slide, ...spin(1), ...out], { crash: 1.9 }), /CRASH/, /SPIN \+/);
ok('360, crash just after', play([...slide, ...spin(1), ...out], { crash: 2.6 }), /CRASH/, /SPIN \+/);
ok('720, crash in the second turn', play([...slide, ...spin(2), ...out], { crash: 3.2 }), /CRASH/, /SPIN \+/);
ok('360, tires gripping for 0.4 s of it', play([...slide, ...spin(1), ...out], { grip: [1.7, 2.1] }), null, /SPIN \+/);
ok('360, too slow (22 km/h)', play([...slide, ...spin(1), ...out], { speed: 6.1 }), null, /SPIN \+/);
ok('360 stopped at 300 deg', play([...slide, [(300 - 40) / 300, 300, 0], [2, 0, 0]]), null, /SPIN \+/);
ok('360 from straight, no drift first', play([[1, 0, 0], [1.2, 300, 0], ...out]), null, /SPIN \+/);
ok('360 with two wheels off', play([...slide, ...spin(1), ...out], { road: 1 }), null, /SPIN \+/);
ok('reverse entry', play([...slide, [0.45, 310, 0], [0.9, 0, 0], [0.6, 300, 0], ...out]), /REVERSE ENTRY \+2,600/);
ok('reverse entry, crash in it', play([...slide, [0.45, 310, 0], [0.9, 0, 0], [0.6, 300, 0], ...out], { crash: 2.3 }), /CRASH/, /REVERSE/);
const feint = (deg, rate, peak) => [[1, 0, 0], [deg / rate, -rate, 0], [(deg + peak) / 110, 110, 0], [1.2, 20, 20], [1.5, 0, 0]];
ok('feint: 25 deg flick, 45 deg slide', play(feint(25, 60, 45)), /FEINT ENTRY \+200/);
ok('feint: 8 deg flick', play(feint(8, 60, 45)), null, /FEINT/);
ok('feint: lazy 25 deg at 30 deg/s', play(feint(25, 30, 45)), null, /FEINT/);
ok('feint: 25 deg flick, 25 deg slide', play(feint(25, 60, 25)), null, /FEINT/);
console.log(bad ? 'FAILED ' + bad : 'all ok'); process.exit(bad ? 1 : 0);
