// [tap] Wall-contact scenarios for the scoring's contact judge (scoring.js: WALL TAP / SCRAPE / CRASH, one verdict per
// contact event). No imports, no DOM: dev/walltap_test.mjs runs them in Node (the driftrig Sim: rails only) and in the
// page (the full game step on a real map, muted).
//
// Each case puts the car on a straight next to the RIGHT-hand barrier at a set slide angle, course into the wall, speed
// and gap, and drives it with fixed inputs until its contact events have closed. A slide's own side force (~0.9 g)
// would carry the car off a straight wall in a tenth of a second, so a sliding case adds a steady sideways pull toward
// the wall of the same size, BEND m/s^2: that is the drift round a bend whose outer wall curves with the car's path. The
// pull stops at the first touch (the bend opens out), except in the wall ride, where it holds the tail on the wall.
// `expect` is the one verdict the case must get: it passes when every contact event of the case got that verdict (and
// `why`, the crash reason, when given).
const DEG = Math.PI / 180;
export const BEND = 9;

// beta: slide angle (deg, the tail swung toward the wall); psi: course into the wall (deg); kmh; gap: nearest outline
// point to the barrier (m); nose: the car points along its course (gripping); flank: the car points along the wall while
// it slides into it sideways; ride: the pull stays on after the first touch; throttle / steer: held inputs; secs.
export const CASES = [
  { name: 'rear kiss 50', beta: 32, psi: 3.5, kmh: 50, gap: 0.2, expect: 'tap' },
  { name: 'rear kiss 70', beta: 32, psi: 3, kmh: 70, gap: 0.2, expect: 'tap' },
  { name: 'rear kiss 95', beta: 30, psi: 2, kmh: 95, gap: 0.2, expect: 'tap' },
  { name: 'rear kiss 70, 50 deg', beta: 50, psi: 3, kmh: 70, gap: 0.2, expect: 'tap' },
  { name: 'rear too hard 60', beta: 32, psi: 9, kmh: 60, gap: 0.2, expect: 'crash', why: 'TOO HARD' },
  { name: 'rear too hard 95', beta: 30, psi: 7, kmh: 95, gap: 0.2, expect: 'crash', why: 'TOO HARD' },
  { name: 'front hit 60', beta: 0, psi: 20, kmh: 60, gap: 0.4, nose: true, expect: 'crash', why: 'FRONT HIT' },
  { name: 'front hit 25', beta: 0, psi: 10, kmh: 25, gap: 0.3, nose: true, expect: 'crash', why: 'FRONT HIT' },
  { name: 'side swipe drifting 60', beta: 30, psi: 30, kmh: 60, gap: 0.3, flank: true, expect: 'crash' },
  { name: 'side scrape gripping 60', beta: 0, psi: 1.2, kmh: 60, gap: 0.1, nose: true, expect: 'scrape' },
  { name: 'side scrape gripping 100', beta: 0, psi: 0.6, kmh: 100, gap: 0.1, nose: true, expect: 'scrape' },
  { name: 'rear wall ride 70', beta: 32, psi: 2, kmh: 70, gap: 0.15, ride: true, pull: 12, secs: 2.2, expect: 'scrape' },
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
// a straight with a right-hand barrier within 9 m of the center line, bending less than 1/700 over -40..+60 m, the
// barrier parallel to the road (the same distance within 5 cm from -10 to +40 m: no flare, gate or run end)
export function findStraight(road, track, from = 60) {
  for (let s = road.sStart + from; s < road.sFinish - 80; s += 5) {
    let ok = true; for (let d = -40; d <= 60; d += 5) if (Math.abs(track.curvature(s + d)) > 1 / 700) { ok = false; break; }
    if (!ok) continue;
    const d0 = railRight(road, road.pose(s, 0, {})); if (d0 > 9) continue;
    for (let d = -10; d <= 40 && ok; d += 2) if (Math.abs(railRight(road, road.pose(s + d, 0, {})) - d0) > 0.05) ok = false;
    if (ok) return s;
  }
  return null;
}

// put the car in its case's pose at s (heading h: forward is (sin h, cos h), a larger h turns left)
export function place(v, road, s, c) {
  const H0 = road.pose(s, 0, {}).h, course = H0 - c.psi * DEG;       // the course turned toward the right-hand wall
  const h = c.nose ? course : c.flank ? H0 : course + c.beta * DEG;   // sliding: the nose left of the course, the tail out toward the wall
  const sp = c.kmh / 3.6, put = (t) => { const p = road.pose(s, t, {}); v.reset(p.x, p.z, h, sp); v.hintS = s; v.vx = Math.sin(course) * sp; v.vz = Math.cos(course) * sp; v.r = 0; };
  let t = 0;
  for (let it = 0; it < 10; it++) { put(t); const m = Math.min(...rightGaps(v, road)); if (m > 8) { t += 3; continue; } t += m - c.gap; if (Math.abs(m - c.gap) < 0.003) break; }
  put(t);
}

// drive one case. env: { v (Vehicle), road, sc (Scoring), H, step(input): one physics step }. Returns its row.
export function runCase(env, c, s) {
  const v = env.v, sc = env.sc, road = env.road, slide = c.beta >= 18 && !c.nose;
  place(v, road, s, c);
  sc.reset(); sc.drifting = slide; sc.driftAgo = slide ? 0 : 9;   // (as if the slide was already on)
  const p0 = road.pose(s, 0, {}), rx = -Math.cos(p0.h), rz = Math.sin(p0.h), steps = Math.round((c.secs || 1.4) / env.H);
  const inp = { steer: c.steer ?? 0, throttle: c.throttle ?? (slide ? 0.75 : 0.35), brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
  let pull = slide && !c.flank ? (c.pull ?? BEND) : 0, touched = false, quiet = 0;
  for (let i = 0; i < steps; i++) {
    if (pull) { v.vx += rx * pull * env.H; v.vz += rz * pull * env.H; }
    env.step(inp);
    if (env.trace && (i % 6 === 0 || v.cl.n > 0)) { const g = rightGaps(v, road); env.trace.push([+(i * env.H).toFixed(3), Math.round(v.beta / DEG), Math.round(v.speed * 3.6), +v.r.toFixed(2), g.map((x) => +x.toFixed(2)).join(' '), +((v.vx * rx + v.vz * rz)).toFixed(2), v.cl.n ? `n${v.cl.n} vn ${v.cl.vn.toFixed(2)} r ${v.cl.rear.toFixed(2)} s ${v.cl.side.toFixed(2)} f ${v.cl.front.toFixed(2)} raw ${v.cl.raw.toFixed(2)}` : '', +v.hintS.toFixed(1)].join('  ')); }
    if (v.cl.n > 0) { touched = true; if (!c.ride) pull = 0; }
    quiet = touched && !sc.ev ? quiet + env.H : 0;
    if (quiet > 0.4) break;   // the event closed and the car is clear
  }
  inp.throttle = 0.3;
  for (let i = 0; sc.ev && i < Math.round(1.5 / env.H); i++) env.step(inp);   // let an open event close
  const vs = sc.verdicts.slice(), first = vs[0] || null, wrong = vs.filter((x) => x.kind !== c.expect);
  const ok = !!first && !wrong.length && (!c.why || first.why === c.why);
  return { case: c.name, expect: c.expect + (c.why ? ' (' + c.why + ')' : ''), got: vs.map((x) => x.kind + (x.why ? ' (' + x.why + ')' : '')).join(', ') || (touched ? 'open' : 'no contact'), ok: ok ? 'PASS' : 'FAIL',
    vn: first ? first.vn : '-', parts: first ? first.parts : '-', touchS: first ? first.t : '-', loss: first ? first.loss : '-', yaw: first ? first.yaw : '-', drift: first ? (first.drift ? 'y' : 'n') : '-', kmhIn: first ? first.kmh : '-', kmhOut: Math.round(v.speed * 3.6), text: vs.map((x) => x.text).filter(Boolean).join(' | ') };
}
