// [tap] Wall-contact scenarios for the scoring's contact judge (scoring.js: WALL TAP / SCRAPE / CRASH, one verdict per
// contact event). No imports, no DOM: dev/walltap_test.mjs runs them in Node (the driftrig Sim: rails only) and in the
// page (the full game step on a real map, muted).
//
// Each case puts the car on a straight next to the RIGHT-hand barrier at a set slide angle, course, speed and gap, and
// drives it with fixed inputs until its contact events have closed. A sliding car's own side force (~0.9 g) would carry
// it off a straight wall within a tenth of a second, so until the first touch a sliding case holds the car's speed
// toward the wall at `close` m/s: that is the drift round a bend whose outer wall the car closes on at that rate (the
// tires, the slide and the yaw are left to the game; the touching point's own speed into the wall comes out of them).
// After the touch the car is free (the bend opens out), except in the wall ride, where the bend keeps carrying it onto
// the wall (its speed toward the wall is held at 0.4 m/s or more).
// `expect` is the one verdict the case's contact must get: its first contact event must get that verdict (and `why`, the
// crash reason, when given). Each event gets one verdict by construction; the HUD check in walltap_test.mjs makes sure
// the player saw exactly that one label for it.
const DEG = Math.PI / 180;

// beta: slide angle (deg, the tail swung toward the wall); psi: course into the wall (deg); close: m/s toward the wall
// until the touch (sliding cases); kmh; gap: nearest outline point to the barrier (m); nose: the car points along its
// course (gripping); flank: the car points along the wall while it slides into it sideways; ride: a wall ride;
// throttle / steer: held inputs; secs.
export const CASES = [
  { name: 'rear kiss 50', beta: 32, psi: 2, close: 0.6, kmh: 50, gap: 0.15, expect: 'tap' },
  { name: 'rear kiss 70', beta: 32, psi: 2, close: 1.0, kmh: 70, gap: 0.15, expect: 'tap' },
  { name: 'rear kiss 95', beta: 30, psi: 1.5, close: 1.4, kmh: 95, gap: 0.15, expect: 'tap' },
  { name: 'rear kiss 70, 50 deg', beta: 50, psi: 2, close: 1.0, kmh: 70, gap: 0.15, expect: 'tap' },
  { name: 'rear firm 60', beta: 32, psi: 6, close: 3.0, kmh: 60, gap: 0.2, expect: 'tap' },   // [tap4] (was too hard)
  { name: 'rear too hard 80', beta: 32, psi: 6, close: 4.6, kmh: 80, gap: 0.2, expect: 'crash', why: 'TOO HARD' },
  { name: 'rear too hard 95', beta: 30, psi: 5, close: 4.0, kmh: 95, gap: 0.2, expect: 'crash', why: 'TOO HARD' },
  { name: 'front hit 60', beta: 0, psi: 20, kmh: 60, gap: 0.4, nose: true, expect: 'crash', why: 'FRONT HIT' },
  { name: 'front hit 40', beta: 0, psi: 12, kmh: 40, gap: 0.3, nose: true, expect: 'crash', why: 'FRONT HIT' },
  { name: 'side swipe drifting 60', beta: 30, psi: 30, kmh: 60, gap: 0.3, flank: true, expect: 'crash' },
  { name: 'side scrape gripping 60', beta: 0, psi: 1.2, kmh: 60, gap: 0.1, nose: true, expect: 'scrape' },
  { name: 'side scrape gripping 100', beta: 0, psi: 0.6, kmh: 100, gap: 0.1, nose: true, expect: 'scrape' },
  { name: 'light touch gripping 60', beta: 10, psi: 1, close: 0.5, kmh: 60, gap: 0.03, throttle: 0.2, expect: 'scrape' },
  { name: 'rear wall ride 70', beta: 32, psi: 2, close: 0.6, kmh: 70, gap: 0.15, ride: true, secs: 2.0, expect: 'scrape' },
];

// the outline's distance to the right-hand barrier, per corner ([FL, FR, RR, RL], 9 = none within reach), as game.js measures it
export function rightGaps(v, road) {
  const ci = new Float32Array(8); v.cornersIn(ci); const rc = v.ol.rc, out = [9, 9, 9, 9];
  const p = road.pose(v.hintS, 0, {}), rx = -Math.cos(p.h), rz = Math.sin(p.h);
  road.segments(Math.round(v.hintS / road.ds), (ax, az, bx, bz, nx, nz, curb) => {
    if (curb || nx * rx + nz * rz > -0.5) return;   // a right-hand rail faces left, back to the road
    const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
    for (let k = 0; k < 4; k++) {
      const px = ci[k * 2] - nx * rc[k], pz = ci[k * 2 + 1] - nz * rc[k], d = (px - ax) * nx + (pz - az) * nz;
      if (d > 6 || d < -1) continue;
      const al = ((px - ax) * ex + (pz - az) * ez) / l2; if (al < -0.06 || al > 1.06) continue;
      if (d < out[k]) out[k] = d;
    }
  });
  return out;
}
function railRight(road, p) {
  let best = 99; const rx = -Math.cos(p.h), rz = Math.sin(p.h);
  road.segments(Math.round(p.s / road.ds), (ax, az, bx, bz, nx, nz, curb) => {
    if (curb || nx * rx + nz * rz > -0.5) return;
    const ex = bx - ax, ez = bz - az, al = ((p.x - ax) * ex + (p.z - az) * ez) / (ex * ex + ez * ez); if (al < -0.1 || al > 1.1) return;
    const d = (p.x - ax) * nx + (p.z - az) * nz; if (d > 0 && d < best) best = d;
  });
  return best;
}
// a straight with a right-hand barrier within 9 m of the center line (else 100 m: THE LOT's pad is 176 m wide), bending less than 1/700 over -40..+60 m, the
// barrier parallel to the road (the same distance within 5 cm from -10 to +40 m: no flare, gate or run end) and, given
// blocked(x, z) (the page: a solid near that point), nothing standing in the 6 m strip along the barrier
// probe (a Vehicle): the car must really be placeable there (a trial pose lands 0.2 m off that barrier)
// (a map with no such straight, Karst Ridge's all-bends road: the gentlest stretch bending under 1/250)
export function findStraight(road, track, from = 60, blocked = null, probe = null) { for (const [far, k] of [[9, 700], [100, 700], [9, 250]]) { const s = straightIn(road, track, from, blocked, far, probe, k); if (s != null) return s; } return null; }
function straightIn(road, track, from, blocked, far, probe, kMax) {
  for (let s = road.sStart + from; s < road.sFinish - 80; s += 5) {
    let ok = true; for (let d = -40; d <= 60; d += 5) if (Math.abs(track.curvature(s + d)) > 1 / kMax) { ok = false; break; }
    if (!ok) continue;
    const d0 = railRight(road, road.pose(s, 0, {})); if (d0 > far) continue;
    for (let d = -10; d <= 40 && ok; d += 2) {
      if (Math.abs(railRight(road, road.pose(s + d, 0, {})) - d0) > 0.05) ok = false;
      else if (blocked) for (let t = d0 - 6; t < d0 && ok; t += 1) { const p = road.pose(s + d, t, {}); if (blocked(p.x, p.z)) ok = false; }
    }
    if (ok && probe) { place(probe, road, s, { beta: 0, psi: 0, kmh: 10, gap: 0.2, nose: true }); ok = Math.abs(Math.min(...rightGaps(probe, road)) - 0.2) < 0.02; }
    if (ok) return s;
  }
  return null;
}

// put the car in its case's pose at s (heading h: forward is (sin h, cos h), a larger h turns left)
export function place(v, road, s, c) {
  const H0 = road.pose(s, 0, {}).h, course = H0 - c.psi * DEG;       // the course turned toward the right-hand wall
  const h = c.nose ? course : c.flank ? H0 : course + c.beta * DEG;   // sliding: the nose left of the course, the tail out toward the wall
  const sp = c.kmh / 3.6, put = (t) => { const p = road.pose(s, t, {}); v.reset(p.x, p.z, h, sp); v.hintS = s; v.vx = Math.sin(course) * sp; v.vz = Math.cos(course) * sp; v.r = 0; };
  let t = Math.max(0, railRight(road, road.pose(s, 0, {})) - 3);
  for (let it = 0; it < 10; it++) { put(t); const m = Math.min(...rightGaps(v, road)); if (m > 8) { t += 3; continue; } t += m - c.gap; if (Math.abs(m - c.gap) < 0.003) break; }
  put(t);
}

// drive one case. env: { v (Vehicle), road, sc (Scoring), H, step(input): one physics step }. Returns its row.
export function runCase(env, c, s) {
  const v = env.v, sc = env.sc, road = env.road, slide = c.beta >= 18 && !c.nose;
  place(v, road, s, c);
  sc.reset(); sc.drifting = slide; sc.driftAgo = slide ? 0 : 9;   // (as if the slide was already on)
  let rx = 0, rz = 0; const across = () => { const p = road.pose(v.hintS, 0, {}); rx = -Math.cos(p.h); rz = Math.sin(p.h); };   // the road's right, where the car is
  const steps = Math.round((c.secs || 1.4) / env.H);
  const inp = { steer: c.steer ?? 0, throttle: c.throttle ?? (slide ? 0.75 : 0.35), brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
  const hold = (w) => { const vl = v.vx * rx + v.vz * rz; v.vx += (w - vl) * rx; v.vz += (w - vl) * rz; };
  let touched = false, quiet = 0;
  for (let i = 0; i < steps; i++) {
    across(); if (c.close != null && !touched) hold(c.close);   // the bend: closing on the wall at `close` m/s
    env.step(inp);
    if (c.ride && touched && v.vx * rx + v.vz * rz < 0.4) hold(0.4);   // the wall ride: the bend keeps carrying the car onto the wall
    if (env.trace && (i % 6 === 0 || v.cl.n > 0)) { const g = rightGaps(v, road); env.trace.push([+(i * env.H).toFixed(3), Math.round(v.beta / DEG), Math.round(v.speed * 3.6), +v.r.toFixed(2), g.map((x) => +x.toFixed(2)).join(' '), +((v.vx * rx + v.vz * rz)).toFixed(2), v.cl.n ? `n${v.cl.n} vn ${v.cl.vn.toFixed(2)} r ${v.cl.rear.toFixed(2)} s ${v.cl.side.toFixed(2)} f ${v.cl.front.toFixed(2)} raw ${v.cl.raw.toFixed(2)}` : '', +v.hintS.toFixed(1)].join('  ')); }
    if (v.cl.n > 0) touched = true;
    quiet = touched && !sc.ev ? quiet + env.H : 0;
    if (quiet > 0.4) break;   // the event closed and the car is clear
  }
  inp.throttle = 0.3;
  for (let i = 0; sc.ev && i < Math.round(1.5 / env.H); i++) env.step(inp);   // let an open event close
  // the case's own contact is its first event; a later one (the car bounced off and came back) is listed, not judged
  const vs = sc.verdicts.slice(), first = vs[0] || null;
  const ok = !!first && first.kind === c.expect && (!c.why || first.why === c.why);
  return { case: c.name, expect: c.expect + (c.why ? ' (' + c.why + ')' : ''), got: vs.map((x) => x.kind + (x.why ? ' (' + x.why + ')' : '')).join(', ') || (touched ? 'open' : 'no contact'), ok: ok ? 'PASS' : 'FAIL',
    vn: first ? first.vn : '-', parts: first ? first.parts : '-', touchS: first ? first.t : '-', loss: first ? first.loss : '-', yaw: first ? first.yaw : '-', drift: first ? (first.drift ? 'y' : 'n') : '-', kmhIn: first ? first.kmh : '-', kmhOut: Math.round(v.speed * 3.6), text: vs.map((x) => x.text).filter(Boolean).join(' | ') };
}
