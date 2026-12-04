// [isl4] VOLCANO ISLAND: the Fissure Jump in the lava canyon.
// A fresh fissure has broken the canyon road: the flow heaved the slab up into a ramp and split the road behind it. The road
// turns (a tight right), runs 54 m straight, rises on the heaved slab (a parabolic ramp: constant vertical curvature, 9.7
// degrees at the lip), stops at a broken edge with rebar hanging out, and carries on 24 m further on the far side of the
// crack (a landing slope that runs out to level), with lava glowing in the crack below. [gapB] Off the lip at 80-100 km/h the
// car flies the gap (it clears the far edge from ~78 km/h; 100 km/h puts it ~6 m down the landing slope);
// slower and it drops into the crack and is put back on the approach, far enough back to build the speed again.
//
//   sculptJump(track)  before the terrain bake (MAPS.island.track.post): reshapes the road's height profile, opens a gorge in
//                      the ground under the gap (track channels gap / dropL / dropR) and records track.holes
//   dressJump(level)   the broken slab edges, rebar, asphalt rubble, crack lines on the heaved ramp and the lava below
//
// The car flies with game.js's vertical model (airborne when the ground drops away under its ballistic path).
import * as THREE from 'three';

const RAMP = 16, LIPA = 0.17, GAP = 24, RUNUP = 54, LAND0 = 0.6, LANDK = 0.3, LANDL = 18, EASE = 12, BACK = 230;
const H = LIPA * RAMP / 2;   // heave at the lip (1.36 m): y = H * x^2 over the ramp, slope LIPA at the lip

// the height added to the road at u metres from the foot of the ramp (u < 0: before it); returns null in the gap
export function jumpProfile(u) {
  if (u <= 0) return 0;
  if (u <= RAMP) { const x = u / RAMP; return H * x * x; }
  if (u < RAMP + GAP) return null;
  let x = u - RAMP - GAP, y = H - LAND0;
  if (x <= LANDL) return y - LANDK * x;
  y -= LANDK * LANDL; x -= LANDL;
  if (x <= EASE) { const k = x / EASE; return y - LANDK * EASE * (k - k * k / 2); }   // the slope runs out to level
  y -= LANDK * EASE / 2; x -= EASE;
  const k = Math.min(1, x / BACK); return y * (1 - k * k * (3 - 2 * k));   // back up to the original profile over BACK m
}

export function sculptJump(tr) {
  const J = (tr.tags || []).find((g) => g.seg && g.seg.jump); if (!J) return null;
  const ds = tr.ds, n = tr.n;
  // foot of the ramp: a few metres into the tagged straight, snapped so the lip and the far edge fall on samples
  const iR = Math.ceil((J.s0 + RUNUP) / ds), sR = iR * ds, iT = iR + Math.round(RAMP / ds), iL = iT + Math.round(GAP / ds);
  const total = RAMP + GAP + LANDL + EASE + BACK, iE = Math.min(n - 1, iR + Math.ceil(total / ds));
  const base = Float32Array.from(tr.py);
  for (let i = iR; i <= iE; i++) {
    const u = (i - iR) * ds; let d = jumpProfile(u);
    if (d === null) { const a = jumpProfile(RAMP), b = jumpProfile(RAMP + GAP), f = (u - RAMP) / GAP; d = a + (b - a) * f; }   // (the line across the gap: only for lookups)
    tr.py[i] = base[i] + d;
  }
  // the gorge: the ground under the gap falls away (terrain.js carves min(h, floor - drop) where `gap` is set); the channels
  // were smoothed when the track was built, these are written sharp so the crack is no wider than the gap
  for (let i = iT; i <= iL; i++) { const e = i === iT || i === iL ? 0.55 : 1; tr.ch.gap[i] = Math.max(tr.ch.gap[i], e); tr.ch.dropL[i] = Math.max(tr.ch.dropL[i], 7); tr.ch.dropR[i] = Math.max(tr.ch.dropR[i], 7); }
  // sR: where a car that fell in is put back (game.js: 14 m before it, rolling at 13 m/s): the start of the run-up straight,
  // ~80 m before the lip, so the next attempt can reach the speed again
  tr.holes = [{ s0: iT * ds, s1: iL * ds, i0: iT, i1: iL, sR: Math.max(J.s0 + 14, sR - RUNUP + 14), back: sR - 40 }];
  let b = tr.bounds; for (let i = iR; i <= iE; i++) { b.minY = Math.min(b.minY, tr.py[i]); b.maxY = Math.max(b.maxY, tr.py[i]); }
  tr.jump = { sR, sT: iT * ds, sL: iL * ds, lipY: tr.py[iT], landY: tr.py[iL], angle: LIPA, gap: GAP };
  return tr.jump;
}

// ---------------------------------------------------------------------------------------------------------------- dressing
function lavaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } }, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; uniform float uT;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 4; i++) { a += w * n(p); p = p * 2.03 + 1.7; w *= 0.5; } return a; }
      void main(){
        vec2 p = vW.xz * 0.45; float t = uT * 0.05;
        float c = fb(p + vec2(t, -t * 0.7) + fb(p * 0.5 - t) * 1.5);                 // crust plates drifting on the melt
        float crack = smoothstep(0.42, 0.5, c) * (1.0 - smoothstep(0.5, 0.6, c));
        float hot = 1.0 - smoothstep(0.35, 0.62, c);
        vec3 melt = mix(vec3(1.0, 0.28, 0.03), vec3(1.0, 0.75, 0.25), crack) * (2.2 + 1.6 * crack + 0.6 * sin(uT * 1.3 + c * 9.0));
        vec3 crust = vec3(0.05, 0.03, 0.025) * (0.6 + 0.8 * n(p * 6.0));
        gl_FragColor = vec4(mix(crust, melt, clamp(hot * 0.75 + crack, 0.0, 1.0)), 1.0); }`,
  });
}

export function dressJump(level) {
  const tr = level.track, road = level.road, T = level.terrain, Jp = tr.jump, hole = tr.holes && tr.holes[0]; if (!Jp || !road || !hole) return null;
  const grp = new THREE.Group(); grp.name = 'isl4:fissure';
  const ds = tr.ds, q = {}, rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  // the broken slab edge at sample i (dir +1: the face looks forward, over the gap; -1: back across it): asphalt and base
  // course 0.45 m deep, the edge torn in a ragged line across the road, a jagged underside
  const conc = { p: [], c: [], i: [] };
  const vtx = (x, y, z, r, g, b) => { conc.p.push(x, y, z); conc.c.push(r, g, b); return conc.p.length / 3 - 1; };
  const edge = (i, dir, seed) => {
    const rw = road.rw[i] + 0.35, N = 44, h = tr.head[i], fx = Math.sin(h) * dir, fz = Math.cos(h) * dir, y0 = tr.py[i], slope = (tr.py[i + dir] - tr.py[i - dir]) / (2 * ds) * dir;
    const top = [], mid = [], bot = [];
    for (let k = 0; k <= N; k++) {
      // [gapB] a torn, jagged line: broad lobes, sawtooth teeth every few decimetres and the odd long tongue of slab (always
      // out past the road's last sample, where the road mesh ends)
      const t = -rw + 2 * rw * k / N, tooth = (rnd(seed + k * 2.9) - 0.5) * (rnd(seed + k * 4.3) < 0.4 ? 0.55 : 0.18), tongue = rnd(seed + k * 0.37) < 0.1 ? 0.35 + rnd(seed + k) * 0.5 : 0;
      const bite = 0.5 + (rnd(seed + k * 1.7) - 0.5) * 0.35 + Math.sin(k * 0.41 + seed) * 0.24 + Math.sin(k * 1.37 + seed * 2.1) * 0.1 + tooth + tongue;
      road.pt(i, t, 0, q); const x = q.x + fx * bite, z = q.z + fz * bite, y = y0 + slope * bite + 0.01;
      const dk = 0.12 + rnd(seed + k * 3.1) * 0.12, under = 0.5 + rnd(seed + k * 5.3) * 0.6;
      const sh = 0.8 + 0.4 * rnd(seed + k * 7.7); top.push(vtx(x, y, z, 0.07, 0.07, 0.072)); mid.push(vtx(x - fx * 0.05, y - dk, z - fz * 0.05, 0.1 * sh, 0.095 * sh, 0.09 * sh)); bot.push(vtx(x - fx * (0.1 + rnd(seed + k) * 0.25), y - under, z - fz * (0.1 + rnd(seed + k) * 0.25), 0.2 * sh, 0.17 * sh, 0.14 * sh));   // asphalt over a crushed-rock base, torn
    }
    for (let k = 0; k < N; k++) for (const [A, B] of [[top, mid], [mid, bot]]) { if (dir > 0) conc.i.push(A[k], B[k], A[k + 1], A[k + 1], B[k], B[k + 1]); else conc.i.push(A[k], A[k + 1], B[k], A[k + 1], B[k + 1], B[k]); }
    // the road's own surface ends at the sample: fill the strip between it and the ragged edge with a lid of the same asphalt
    const lid = [];
    for (let k = 0; k <= N; k++) { const t = -rw + 2 * rw * k / N; road.pt(i, t, 0, q); lid.push(vtx(q.x - fx * 0.02, y0 + 0.004, q.z - fz * 0.02, 0.1, 0.1, 0.105)); }
    for (let k = 0; k < N; k++) { if (dir > 0) conc.i.push(lid[k], top[k], lid[k + 1], lid[k + 1], top[k], top[k + 1]); else conc.i.push(lid[k], lid[k + 1], top[k], lid[k + 1], top[k + 1], top[k]); }
    // rebar: the mesh in the base course, snapped and bent at the break
    const bars = [];
    for (let k = 0; k < 54; k++) {
      const t = -rw + 0.3 + (2 * rw - 0.6) * rnd(seed + k * 9.7); road.pt(i, t, 0, q);
      const len = 0.35 + rnd(seed + k * 2.3) * 1.0, droop = 0.15 + rnd(seed + k * 4.1) * 0.6, yb = y0 - 0.14 - rnd(seed + k) * 0.12;
      bars.push([q.x + fx * 0.35, yb, q.z + fz * 0.35, fx, fz, len, droop, (rnd(seed + k * 6.1) - 0.5) * 0.6]);
    }
    // [gapB] broken slabs still hanging off the edge on their rebar: plates of asphalt and base course tipped down into the crack
    for (let k = 0; k < 7; k++) {
      const t = -rw + 0.6 + (2 * rw - 1.2) * (k + rnd(seed + k * 4.7) * 0.7) / 7, w = 0.7 + rnd(seed + k * 3.3) * 1.1, L = 0.6 + rnd(seed + k * 8.1) * 0.9;
      if (rnd(seed + k * 5.9) < 0.25) continue; road.pt(i, t, 0, q);
      const pitch = 0.45 + rnd(seed + k * 6.7) * 0.75, reach = 0.55 + rnd(seed + k) * 0.35;
      plates.push([q.x + fx * (reach + Math.cos(pitch) * L / 2), y0 - 0.12 - Math.sin(pitch) * L / 2, q.z + fz * (reach + Math.cos(pitch) * L / 2), w, 0.24 + rnd(seed + k * 2.1) * 0.1, L, h + (dir > 0 ? 0 : Math.PI), pitch, (rnd(seed + k * 7.3) - 0.5) * 0.5]);
    }
    return bars;
  };
  const plates = [], bars = [...edge(hole.i0, 1, 11), ...edge(hole.i1, -1, 37)];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(conc.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(conc.c, 3)); g.setIndex(conc.i); g.computeVertexNormals();
  const mEdge = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  const me = new THREE.Mesh(g, mEdge); me.castShadow = me.receiveShadow = true; me.name = 'isl4:slab-edges'; grp.add(me);
  // rebar as bent tubes: out of the face, drooping
  const rodG = new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true); rodG.translate(0, 0.5, 0); rodG.rotateX(Math.PI / 2);   // along +z, from 0 to 1
  const mRod = new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.7, metalness: 0.5 });
  const segs = []; for (const b of bars) { let x = b[0], y = b[1], z = b[2]; const st = 4; for (let k = 0; k < st; k++) { const f = (k + 1) / st, dx = (b[3] + (-b[4]) * b[7]) * b[5] / st, dz = (b[4] + b[3] * b[7]) * b[5] / st, dy = -b[6] * (f * f - (k / st) ** 2); segs.push([x, y, z, x + dx, y + dy, z + dz]); x += dx; y += dy; z += dz; } }
  const im = new THREE.InstancedMesh(rodG, mRod, segs.length), M = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  segs.forEach((s, k) => { A.set(s[0], s[1], s[2]); B.set(s[3], s[4], s[5]); const d = B.clone().sub(A), L = d.length(); Q.setFromUnitVectors(Z, d.normalize()); M.compose(A, Q, S.set(1, 1, L)); im.setMatrixAt(k, M); });
  im.castShadow = true; im.name = 'isl4:rebar'; grp.add(im);
  // chunks of the broken slab on the gorge walls and in the crack, and a scatter on the ramp's shoulders
  const chunks = [];
  for (let k = 0; k < 80; k++) {
    const i = hole.i0 + Math.floor(rnd(k * 3.3) * (hole.i1 - hole.i0 + 1)), t = (rnd(k * 5.7) - 0.5) * 2 * (road.rw[i] + 1.5); road.pt(i, t, 0, q);
    const y = T ? T.height(q.x, q.z) : tr.py[i] - 5, s = 0.25 + rnd(k * 7.1) * 0.55;
    chunks.push([q.x, y + s * 0.2, q.z, s * (1.4 + rnd(k)), s * 0.35, s, rnd(k * 9.9) * 6.28, (rnd(k * 2.2) - 0.5) * 0.8]);
  }
  const cg = new THREE.BoxGeometry(1, 1, 1), ci = new THREE.InstancedMesh(cg, mEdge.clone(), chunks.length); ci.material.vertexColors = false; ci.material.color.setRGB(0.14, 0.14, 0.145);
  chunks.forEach((c, k) => { Q.setFromEuler(new THREE.Euler(c[7], c[6], c[7] * 0.6)); M.compose(A.set(c[0], c[1], c[2]), Q, S.set(c[3], c[4], c[5])); ci.setMatrixAt(k, M); });
  ci.castShadow = ci.receiveShadow = true; ci.name = 'isl4:slab-chunks'; grp.add(ci);
  // [gapB] the hanging plates: the asphalt course dark on top, the base course paler (two boxes per plate)
  const pm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), pi = new THREE.InstancedMesh(cg, pm, plates.length * 2), E = new THREE.Euler(0, 0, 0, 'YXZ'), O = new THREE.Vector3(), Cc = new THREE.Color();
  plates.forEach((p, k) => {
    E.set(p[7], p[6], p[8]); Q.setFromEuler(E);
    O.set(0, p[4] * 0.3, 0).applyQuaternion(Q); M.compose(A.set(p[0] + O.x, p[1] + O.y, p[2] + O.z), Q, S.set(p[3], p[4] * 0.4, p[5])); pi.setMatrixAt(k * 2, M); pi.setColorAt(k * 2, Cc.setRGB(0.075, 0.075, 0.08));
    O.set(0, -p[4] * 0.2, 0).applyQuaternion(Q); M.compose(A.set(p[0] + O.x, p[1] + O.y, p[2] + O.z), Q, S.set(p[3] * 0.94, p[4] * 0.6, p[5] * 0.92)); pi.setMatrixAt(k * 2 + 1, M); pi.setColorAt(k * 2 + 1, Cc.setRGB(0.21, 0.19, 0.16));
  });
  pi.castShadow = pi.receiveShadow = true; pi.name = 'gapB:hanging-slabs'; grp.add(pi);
  // [gapB] asphalt rubble on the shoulders either side of both edges (off the wheel paths: the landing stays clean to drive onto)
  const rub = [];
  for (const [i, dir] of [[hole.i0, -1], [hole.i1, 1]]) for (let k = 0; k < 26; k++) {
    const side = k % 2 ? 1 : -1, rw = road.rw[i], t = side * (rw - 0.7 + rnd(k * 3.7 + i) * 1.4), j = Math.max(0, Math.min(road.n - 1, i + dir * Math.floor(rnd(k * 5.1 + i) * 4)));
    road.pt(j, t, 0, q); const sc = 0.08 + Math.pow(rnd(k * 9.3 + i), 2) * 0.28;
    rub.push([q.x + (rnd(k * 1.9) - 0.5) * 0.8, tr.py[j] + sc * 0.06, q.z + (rnd(k * 2.7) - 0.5) * 0.8, sc * (1.1 + rnd(k) * 0.6), sc * 0.35, sc * (0.8 + rnd(k * 3.1) * 0.5), rnd(k * 6.1) * 6.28, (rnd(k * 4.4) - 0.5) * 0.3]);
  }
  const lump = new THREE.DodecahedronGeometry(0.62, 0); { const a = lump.attributes.position; for (let k = 0; k < a.count; k++) { const x = a.getX(k), y = a.getY(k), z = a.getZ(k), f = 0.75 + 0.5 * rnd(Math.round((x * 7.1 + y * 3.3 + z * 5.9) * 100)); a.setXYZ(k, x * f, y * f, z * f); } lump.computeVertexNormals(); }
  const lumpM = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.95, flatShading: true });
  const ri = new THREE.InstancedMesh(lump, lumpM, rub.length);
  rub.forEach((c, k) => { Q.setFromEuler(new THREE.Euler(c[7], c[6], c[7] * 0.7)); M.compose(A.set(c[0], c[1], c[2]), Q, S.set(c[3], c[4], c[5])); ri.setMatrixAt(k, M); });
  ri.castShadow = true; ri.receiveShadow = true; ri.name = 'gapB:edge-rubble'; grp.add(ri);
  // cracks on the heaved ramp: thin dark lines, mostly across it, a few running along (the slab bent up and split)
  const cr = { p: [], i: [] }, iR = Math.round(Jp.sR / ds), iT = hole.i0;
  const crack = (pts, w) => { for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w, o = cr.p.length / 3; cr.p.push(a[0] - nx, a[1], a[2] - nz, a[0] + nx, a[1], a[2] + nz, b[0] - nx, b[1], b[2] - nz, b[0] + nx, b[1], b[2] + nz); cr.i.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } };
  for (let c = 0; c < 9; c++) {
    const i = iR + 2 + Math.floor(rnd(c * 4.4) * (iT - iR - 2)), rw = road.rw[i], pts = [];
    for (let k = 0; k <= 12; k++) { const t = -rw + 2 * rw * k / 12, j = i + Math.round((rnd(c * 17 + k) - 0.5) * 0.9); road.pt(Math.min(iT - 1, Math.max(iR, j)), t, 0, q); const ss = (rnd(c * 31 + k * 1.3) - 0.5) * 0.5, h = tr.head[i]; pts.push([q.x + Math.sin(h) * ss, q.y + 0.012, q.z + Math.cos(h) * ss]); }
    crack(rnd(c * 2.9) < 0.35 ? pts.slice(0, 7 + Math.floor(rnd(c) * 5)) : pts, 0.012 + rnd(c * 1.1) * 0.02);
  }
  for (const t0 of [-0.35, 0.3]) { const pts = []; for (let i = iR + 3; i <= iT; i++) { road.pt(i, road.rw[i] * t0 + (rnd(i * 1.3 + t0) - 0.5) * 0.4, 0, q); pts.push([q.x, q.y + 0.012, q.z]); } crack(pts, 0.016); }
  const cgeo = new THREE.BufferGeometry(); cgeo.setAttribute('position', new THREE.Float32BufferAttribute(cr.p, 3)); cgeo.setIndex(cr.i); cgeo.computeVertexNormals();
  const cm = new THREE.Mesh(cgeo, new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); cm.name = 'isl4:ramp-cracks'; cm.receiveShadow = true; grp.add(cm);
  // the lava in the crack: a sheet at the bottom of the gorge, from wall to wall across the canyon
  const iM = (hole.i0 + hole.i1) >> 1, c = road.pt(iM, 0, 0, {}), floor = Math.min(...[-6, -3, 0, 3, 6].map((t) => { road.pt(iM, t, 0, q); return T ? T.height(q.x, q.z) : tr.py[iM] - 7; }));
  const lm = lavaMaterial(), lava = new THREE.Mesh(new THREE.PlaneGeometry(70, GAP + 6, 1, 1).rotateX(-Math.PI / 2), lm);   // 70 m across the canyon, the crack's width along the road
  lava.position.set(c.x, floor + 0.6, c.z); lava.rotation.y = tr.head[iM]; lava.name = 'isl4:lava'; lava.frustumCulled = true; grp.add(lava);
  level.updaters.push((dt, t) => { lm.uniforms.uT.value = t || 0; });
  // the glow on the walls of the crack and the underside of the broken slabs: one warm light down in it (no shadows)
  const glow = new THREE.PointLight(0xff5a14, 28, 16, 1.7); glow.position.set(c.x, floor + 1.6, c.z); glow.castShadow = false; glow.name = 'isl4:lava-light'; grp.add(glow);
  level.updaters.push((dt, t) => { glow.intensity = 28 * (0.85 + 0.1 * Math.sin((t || 0) * 2.3) + 0.05 * Math.sin((t || 0) * 5.1)); });
  level.root.add(grp);
  return { lipS: Math.round(Jp.sT - road.sLine), gap: GAP, lipY: +Jp.lipY.toFixed(2), landY: +Jp.landY.toFixed(2), lava: +(floor + 0.6).toFixed(2), rebar: segs.length / 4, cracks: cr.i.length / 6 };
}
