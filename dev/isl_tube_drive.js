// [isl-tube] Driving the glass tube (dev/run_page.mjs, muted): straight through at speed on three lines, pressed against the walls
// both sides in the cut, the boxes and the glass, and respawned from inside it. Physics only (no frames drawn while it runs).
const T = await import('/dev/isl_tube.js'); await T.ready();
const G = window.__game, L = G.level, tr = L.track, road = L.road, Z = tr.tube, v = G.veh, A = road.sStart, out = { tube: Z, runs: [], walls: [], respawn: [] };
const rOrig = G.renderer.render; G.renderer.render = () => {};
try {
  for (const [t, kmh] of [[0, 120], [-2.5, 100], [2.5, 100], [0, 60]]) {
    const r = T.through(Z.s0 - 80 - A, Z.s1 + 40 - A, t, kmh);
    // the road's height under the car all the way (the ground the car stood on against the road surface)
    out.runs.push({ t, kmh, minKmh: r.minKmh, minAt: r.minAt, brakes: r.brakes.length, impacts: r.impacts.length, firstImpacts: r.impacts.slice(0, 3), end: r.end, maxAir: r.maxAir });
  }
  // pressed against the walls: hold a line 1.2 m beyond each wall face and see where the car's middle gets to
  for (const [name, sa, sb] of [['cut', Z.s0 + 10, Z.pA - 5], ['box', Z.pA + 10, Z.g0 - 10], ['glass', Z.g0 + 20, Z.g1 - 20], ['box2', Z.g1 + 10, Z.pB - 10], ['cut2', Z.pB + 5, Z.s1 - 10]]) for (const sd of [-1, 1]) {
    const i = Math.round((sa + sb) / 2 / tr.ds), tw = road.rw[i] + 0.95, maxT = { v: 0 };
    const r = T.through(sa - A, sb - A, sd * (tw + 1.2), 70);
    out.walls.push({ name, side: sd, wallAt: +tw.toFixed(2), endT: r.end.t, endKmh: r.end.kmh, impacts: r.impacts.length, fell: !!r.end.sink || r.end.fade > 0.5 });
  }
  // respawn from the glass and the boxes: where does it put the car?
  for (const s of [Z.g0 + 60, (Z.g0 + Z.g1) / 2, Z.pA + 30, Z.pB - 30]) {
    const p = road.pose(s, 1, {}); v.reset(p.x, p.z, p.h, 10); v.hintS = s; if (G.run) { G.run.lastOnU = null; G.run.onJump = null; } for (let k = 0; k < 60; k++) G.step(1 / 60);   // (a teleported car: the last on-course point starts over)
    const s1 = v.hintS; G.respawnToTrack(); out.respawn.push({ from: Math.round(s - A), leftAt: Math.round(s1 - A), to: Math.round(v.hintS - A), y: +(v.y || 0).toFixed(2), roadY: +tr.y(v.hintS).toFixed(2), t: +(v.t || 0).toFixed(2) });
  }
} finally { G.renderer.render = rOrig; }
return out;
