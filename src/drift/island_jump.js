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

// [isl4] the crack 50 % wider (24 -> 36 m): a steeper, higher kicker (12.4 deg, 2 m), a longer run-up and a landing slope that
// starts 1.4 m under the lip and runs 30 m down before it eases out, so a slow car clears it at ~95 km/h and a fast one lands on it
const RAMP = 18, LIPA = 0.268, GAP = 40, RUNUP = 80,   // [isl5] a 15 deg kicker (was 14): a slightly higher launch
    // [isl4] round 3: a shorter run-up off a tighter corner, a steeper kicker (14 deg); [isl5] round 4: the crack 40 m (was 36)
  LAND0 = 1.6, LANDK = 0.34, LANDL = 32, EASE = 16, BACK = 280;   // [isl5] the landing 1.6 m under the lip (was 1.4), its slope 32 m (was 30)
const FLOOR = 4.6;   // [isl5] m: the lowest the road after the jump may go (the sea is at 0.9 with its swell on top)
const H = LIPA * RAMP / 2;   // heave at the lip (1.98 m): y = H * x^2 over the ramp, slope LIPA at the lip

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
    if (u > RAMP + GAP) { const fl = FLOOR, a = tr.py[i]; tr.py[i] = (a + fl + Math.sqrt((a - fl) * (a - fl) + 4)) / 2; }   // [isl5] the landing's run-out never dips toward the sea (it held water: the 'puddles' after the jump)
  }
  // the gorge: the ground under the gap falls away (terrain.js carves min(h, floor - drop) where `gap` is set); the channels
  // were smoothed when the track was built, these are written sharp so the crack is no wider than the gap
  for (let i = iT; i <= iL; i++) { const e = i === iT || i === iL ? 0.55 : 1; tr.ch.gap[i] = Math.max(tr.ch.gap[i], e); tr.ch.dropL[i] = Math.max(tr.ch.dropL[i], 7); tr.ch.dropR[i] = Math.max(tr.ch.dropR[i], 7); }
  // sR: where a car that fell in is put back (game.js: 14 m before it, rolling at 13 m/s): the start of the run-up straight,
  // ~80 m before the lip, so the next attempt can reach the speed again
  tr.holes = [{ s0: iT * ds, s1: iL * ds, i0: iT, i1: iL, sR: Math.max(J.s0 + 14, sR - RUNUP + 14), back: sR - 40 }];
  let b = tr.bounds; for (let i = iR; i <= iE; i++) { b.minY = Math.min(b.minY, tr.py[i]); b.maxY = Math.max(b.maxY, tr.py[i]); }
  tr.jump = { sR, sT: iT * ds, sL: iL * ds, lipY: tr.py[iT], landY: tr.py[iL], angle: LIPA, gap: GAP, landLen: LANDL + EASE };   // [isl5] landLen: the landing slope (game.js landingScore)
  return tr.jump;
}

// ---------------------------------------------------------------------------------------------------------------- dressing
export function lavaMaterial() {   // [isl5] also the chasm's pool (island_chasm.js)
  // [isl4] molten lava: an incandescent melt (white-yellow in the widest cracks, orange-red where it cools) under plates of
  // black-red crust that drift slowly along the crack, split, and glow at their edges; the melt itself boils and churns
  // (domain-warped noise at five scales, so it holds up close), emissive well over 1 so the bloom takes it
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uDir: { value: new THREE.Vector2(1, 0) } }, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; uniform float uT; uniform vec2 uDir;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 5; i++) { a += w * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 1.7; w *= 0.5; } return a; }
      vec2 cell(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(h(i + g), h(i + g + 7.3)); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return vec2(d1, d2); }
      void main(){
        float t = uT;
        vec2 p = vW.xz, flow = uDir * t * 0.18;                                                       // the whole crust creeps along the crack
        vec2 w = vec2(fb(p * 0.22 + t * 0.03), fb(p * 0.22 + 5.2 - t * 0.025)) - 0.5;                 // slow warp: plates buckle and shear
        vec2 q = p * 0.32 - flow * 0.32 + w * 2.6 + vec2(fb(p * 0.6) - 0.5, fb(p * 0.6 + 3.3) - 0.5) * 0.9;   // big, irregular plates
        vec2 c = cell(q);                                                                            // crust plates (Voronoi), their seams = the cracks
        float seam = 1.0 - smoothstep(0.0, 0.05 + 0.09 * fb(p * 1.7 + t * 0.1), c.y - c.x - 0.02 * fb(p * 6.0));
        float melt = fb(p * 1.3 - flow * 1.3 + vec2(t * 0.11, -t * 0.07)) * 0.6 + fb(p * 4.1 + vec2(-t * 0.23, t * 0.19)) * 0.4;   // the boiling melt
        float open = smoothstep(0.55, 0.8, fb(p * 0.07 + vec2(t * 0.004, 0.0)) + 0.25 * (melt - 0.5));   // broad pools where the crust has sunk
        float crustK = (1.0 - open) * (1.0 - seam);
        float heat = clamp(melt * 1.25 - 0.1, 0.0, 1.0);
        vec3 hot = mix(vec3(0.75, 0.04, 0.005), vec3(1.0, 0.22, 0.02), heat * heat);                // deep blood-red to red-orange
        hot = mix(hot, vec3(1.0, 0.55, 0.12), smoothstep(0.82, 0.98, heat) * (0.3 + 0.7 * seam));     // orange-yellow only in the hottest seams
        float pulse = 0.85 + 0.15 * sin(t * 1.7 + melt * 11.0);
        vec3 em = hot * (2.4 + 3.0 * heat) * pulse;
        float rim = smoothstep(0.0, 0.35, c.y - c.x) * (1.0 - smoothstep(0.35, 0.6, c.y - c.x));      // plate edges still glowing dull red
        float gr = fb(p * 9.0) * 0.6 + fb(p * 27.0) * 0.4;
        vec3 crust = vec3(0.035, 0.024, 0.022) * (0.5 + 1.0 * gr) + vec3(0.6, 0.05, 0.01) * (1.0 - rim) * 0.5 * (0.5 + 0.5 * melt);
        crust += vec3(0.9, 0.12, 0.02) * smoothstep(0.55, 0.9, melt) * 0.25 * (1.0 - smoothstep(0.1, 0.3, c.x));   // thin crust over hot spots glows through
        gl_FragColor = vec4(mix(em, crust, crustK), 1.0); }`,
  });
}

export function dressJump(level) {
  const tr = level.track, road = level.road, T = level.terrain, Jp = tr.jump, hole = tr.holes && tr.holes[0]; if (!Jp || !road || !hole) return null;
  const grp = new THREE.Group(); grp.name = 'isl4:fissure';
  const ds = tr.ds, q = {}, rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  // [isl4] the broken slab edge at sample i (dir +1: the face looks forward, over the gap; -1: back across it), one closed
  // solid: a lid of asphalt from the road's last sample out to a torn line across the road, the fracture face below it in
  // strata (10 cm of asphalt, a crushed-rock base course, coarse gravel sub-base), each stratum broken back by its own amount
  // (the asphalt overhangs, the base crumbles away under it), closed underneath and capped at both ends, so nothing is open
  // to see through. 160 columns across, every vertex knows its depth under the road (aD) for the strata shader below.
  const conc = { p: [], d: [], i: [] };
  const vtx = (x, y, z, dep) => { conc.p.push(x, y, z); conc.d.push(dep); return conc.p.length / 3 - 1; };
  const quad = (a, b2, c2, d2, flip) => { if (flip) conc.i.push(a, c2, b2, a, d2, c2); else conc.i.push(a, b2, c2, a, c2, d2); };
  const DEP = [0, 0.1, 0.13, 0.34, 0.4, 0.7, 1.05, 1.5];                        // strata boundaries (m under the surface)
  const BACK = [0, 0.0, 0.06, 0.1, 0.2, 0.26, 0.42, 0.7];                       // how far each stratum has broken back from the torn line
  const edge = (i, dir, seed) => {
    const rw = road.rw[i] + 0.5, N = 160, h = tr.head[i], fx = Math.sin(h) * dir, fz = Math.cos(h) * dir, y0 = tr.py[i], slope = (tr.py[i + dir] - tr.py[i - dir]) / (2 * ds) * dir;
    const cols = [];
    for (let k = 0; k <= N; k++) {
      // the torn line: broad lobes, teeth every few decimetres, the odd long tongue of slab
      const t = -rw + 2 * rw * k / N, tooth = (rnd(seed + Math.floor(k / 3) * 2.9) - 0.5) * (rnd(seed + Math.floor(k / 3) * 4.3) < 0.4 ? 0.5 : 0.16), tongue = rnd(seed + Math.floor(k / 9) * 0.37) < 0.12 ? 0.3 + rnd(seed + Math.floor(k / 9)) * 0.45 : 0;
      const bite = 0.45 + Math.sin(k * 0.1 + seed) * 0.22 + Math.sin(k * 0.33 + seed * 2.1) * 0.1 + tooth + tongue + (rnd(seed + k * 1.7) - 0.5) * 0.06;
      road.pt(i, t, 0, q); const bx = q.x, bz = q.z, col = [];
      for (let r = 0; r < DEP.length; r++) {   // down the fracture face
        const d = DEP[r] + (r ? (rnd(seed + k * 5.3 + r) - 0.5) * 0.04 : 0), back = BACK[r] + (r ? rnd(seed + k * 3.1 + r * 7.7) * 0.12 * r / 3 : 0), o = bite - back;
        col.push(vtx(bx + fx * o, y0 + slope * o - d, bz + fz * o, d));
      }
      col.push(vtx(bx - fx * 1.2, y0 - slope * 1.2 - DEP[DEP.length - 1], bz - fz * 1.2, DEP[DEP.length - 1]));   // back under the road: the bottom of the block
      col.push(vtx(bx - fx * 0.02, y0 + 0.004, bz - fz * 0.02, 0));               // the lid's inner edge, just over the road's last sample
      cols.push(col);
    }
    const R = DEP.length, f = dir < 0;
    for (let k = 0; k < N; k++) {
      const A = cols[k], B2 = cols[k + 1];
      quad(A[R + 1], B2[R + 1], B2[0], A[0], f);                                   // lid
      for (let r = 0; r < R - 1; r++) quad(A[r], B2[r], B2[r + 1], A[r + 1], f);   // fracture face
      quad(A[R - 1], B2[R - 1], B2[R], A[R], f);                                   // underside back under the road
    }
    for (const [C, fl] of [[cols[0], !f], [cols[N], f]]) { for (let r = 0; r < R - 1; r++) quad(C[R + 1], C[r], C[r + 1], C[R], fl); quad(C[R + 1], C[R - 1], C[R], C[R], fl); }   // end caps
    // rebar: the mesh in the base course, snapped and bent at the break
    const bars = [];
    for (let k = 0; k < 64; k++) {
      const t = -rw + 0.4 + (2 * rw - 0.8) * rnd(seed + k * 9.7); road.pt(i, t, 0, q);
      const len = 0.35 + rnd(seed + k * 2.3) * 1.0, droop = 0.15 + rnd(seed + k * 4.1) * 0.6, yb = y0 - 0.16 - rnd(seed + k) * 0.12;
      bars.push([q.x + fx * 0.3, yb, q.z + fz * 0.3, fx, fz, len, droop, (rnd(seed + k * 6.1) - 0.5) * 0.6]);
    }
    return bars;
  };
  const bars = [...edge(hole.i0, 1, 11), ...edge(hole.i1, -1, 37)];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(conc.p, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(conc.d, 1)); g.setIndex(conc.i); g.computeVertexNormals();
  // the strata, shaded per pixel from the depth and a world-space grain: black asphalt with pale aggregate, the grey crushed
  // rock base, coarse brown gravel below; a bump from the same grain so the face catches the light like broken material
  const mEdge = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  mEdge.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aD; varying float vD; varying vec3 vEW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vD = aD; vEW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying float vD; varying vec3 vEW;
      float eh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float en(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(eh(i), eh(i + vec3(1,0,0)), f.x), mix(eh(i + vec3(0,1,0)), eh(i + vec3(1,1,0)), f.x), f.y), mix(mix(eh(i + vec3(0,0,1)), eh(i + vec3(1,0,1)), f.x), mix(eh(i + vec3(0,1,1)), eh(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float grain(vec3 p, float s){ return en(p * s) * 0.55 + en(p * s * 2.7 + 3.1) * 0.3 + en(p * s * 7.3 + 7.7) * 0.15; }
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gA = grain(vEW, 38.0), gB = grain(vEW, 12.0), stone = smoothstep(0.62, 0.7, en(vEW * 55.0));
        vec3 asph = vec3(0.075, 0.075, 0.08) * (0.85 + 0.3 * gA) + vec3(0.12, 0.115, 0.11) * stone * 0.35;   // dark binder, the odd pale stone
        vec3 base = mix(vec3(0.33, 0.31, 0.28), vec3(0.5, 0.47, 0.42), gA) * (0.75 + 0.35 * stone);
        vec3 sub = mix(vec3(0.26, 0.2, 0.15), vec3(0.42, 0.34, 0.26), gB) * (0.7 + 0.5 * smoothstep(0.55, 0.75, en(vEW * 18.0)));
        float lay = vD + (gB - 0.5) * 0.04;
        diffuseColor.rgb = mix(mix(asph, base, smoothstep(0.1, 0.14, lay)), sub, smoothstep(0.36, 0.44, lay));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e = 0.004, g0 = grain(vEW, 38.0); vec3 gd = vec3(grain(vEW + vec3(e, 0, 0), 38.0) - g0, grain(vEW + vec3(0, e, 0), 38.0) - g0, grain(vEW + vec3(0, 0, e), 38.0) - g0) / e;
          normal = normalize(normal - mat3(viewMatrix) * gd * 0.012); }`);
  };
  mEdge.customProgramCacheKey = () => 'isl4-slab-edge';
  const me = new THREE.Mesh(g, mEdge); me.castShadow = me.receiveShadow = true; me.name = 'isl4:slab-edges'; grp.add(me);
  // rebar as bent tubes: out of the face, drooping
  const rodG = new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true); rodG.translate(0, 0.5, 0); rodG.rotateX(Math.PI / 2);   // along +z, from 0 to 1
  const mRod = new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.7, metalness: 0.5 });
  const segs = []; for (const b of bars) { let x = b[0], y = b[1], z = b[2]; const st = 4; for (let k = 0; k < st; k++) { const f = (k + 1) / st, dx = (b[3] + (-b[4]) * b[7]) * b[5] / st, dz = (b[4] + b[3] * b[7]) * b[5] / st, dy = -b[6] * (f * f - (k / st) ** 2); segs.push([x, y, z, x + dx, y + dy, z + dz]); x += dx; y += dy; z += dz; } }
  const im = new THREE.InstancedMesh(rodG, mRod, segs.length), M = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  segs.forEach((s, k) => { A.set(s[0], s[1], s[2]); B.set(s[3], s[4], s[5]); const d = B.clone().sub(A), L = d.length(); Q.setFromUnitVectors(Z, d.normalize()); M.compose(A, Q, S.set(1, 1, L)); im.setMatrixAt(k, M); });
  im.castShadow = true; im.name = 'isl4:rebar'; grp.add(im);
  // [gapB] asphalt rubble on the shoulders either side of both edges (off the wheel paths: the landing stays clean to drive onto)
  const rub = [];
  for (let k = 0; k < 70; k++) {   // [isl4] broken slab and base course down in the crack, half sunk in the melt's crust on its walls
    const i = hole.i0 + Math.floor(rnd(k * 3.3) * (hole.i1 - hole.i0 + 1)), t = (rnd(k * 5.7) - 0.5) * 2 * (road.rw[i] + 2.5); road.pt(i, t, 0, q);
    const y = T ? T.height(q.x, q.z) : tr.py[i] - 5, sc = 0.3 + rnd(k * 7.1) * 0.7;
    rub.push([q.x, y + sc * 0.1, q.z, sc * (1.2 + rnd(k) * 0.6), sc * 0.45, sc * (0.9 + rnd(k * 3.1) * 0.5), rnd(k * 9.9) * 6.28, (rnd(k * 2.2) - 0.5) * 0.6]);
  }
  for (const [i, dir] of [[hole.i0, -1], [hole.i1, 1]]) for (let k = 0; k < 26; k++) {
    const side = k % 2 ? 1 : -1, rw = road.rw[i], t = side * (rw - 0.7 + rnd(k * 3.7 + i) * 1.4), j = Math.max(0, Math.min(road.n - 1, i + dir * Math.floor(rnd(k * 5.1 + i) * 4)));
    road.pt(j, t, 0, q); const sc = 0.08 + Math.pow(rnd(k * 9.3 + i), 2) * 0.28;
    rub.push([q.x + (rnd(k * 1.9) - 0.5) * 0.8, tr.py[j] + sc * 0.06, q.z + (rnd(k * 2.7) - 0.5) * 0.8, sc * (1.1 + rnd(k) * 0.6), sc * 0.35, sc * (0.8 + rnd(k * 3.1) * 0.5), rnd(k * 6.1) * 6.28, (rnd(k * 4.4) - 0.5) * 0.3]);
  }
  const lump = new THREE.IcosahedronGeometry(0.62, 3); { const a = lump.attributes.position; for (let k = 0; k < a.count; k++) { const x = a.getX(k), y = a.getY(k), z = a.getZ(k), f = 0.82 + 0.16 * Math.sin(x * 6.1 + 1.3) * Math.sin(y * 7.3 + 0.4) * Math.sin(z * 5.2 + 2.2) + 0.1 * Math.sin(x * 15.0 + z * 11.0) * Math.sin(y * 13.0); a.setXYZ(k, x * f, y * f, z * f); } lump.computeVertexNormals(); }   // [isl4] rounded and broken by smooth noise (was a 12-face lump)
  const lumpM = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.95 });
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
  // [isl4] the melt's level: over most of the crack's floor (the ground there is uneven: the 70th percentile of it across the
  // road and its shoulders, plus 0.4 m), never closer than 1.6 m under the lower edge
  const fl = []; for (let i = hole.i0 + 1; i < hole.i1; i++) for (let t = -road.rw[i] - 2; t <= road.rw[i] + 2; t += 1.5) { road.pt(i, t, 0, q); fl.push(T ? T.height(q.x, q.z) : tr.py[i] - 7); }
  fl.sort((a, b) => a - b); const lavaY = Math.min(Jp.lipY, Jp.landY) - 1.6;   // [isl5] raised again (was 2.4 m): the melt brimming up the crack, 1.6 m under the lower edge (the floor of the gorge, whatever its shape, is under it)
  const lm = lavaMaterial(), lava = new THREE.Mesh(new THREE.PlaneGeometry(70, GAP + 8, 1, 1).rotateX(-Math.PI / 2), lm);   // 70 m across the canyon, the crack's width along the road
  lava.position.set(c.x, lavaY, c.z); lava.rotation.y = tr.head[iM]; lm.uniforms.uDir.value.set(Math.cos(tr.head[iM]), -Math.sin(tr.head[iM])); lava.name = 'isl4:lava'; lava.frustumCulled = true; grp.add(lava);   // [isl4] raised: the melt sits high in the crack, in view from the lip
  level.updaters.push((dt, t) => { lm.uniforms.uT.value = t || 0; });
  // the glow on the walls of the crack and the underside of the broken slabs: one warm light down in it (no shadows)
  const glow = new THREE.PointLight(0xff4a10, 45, 26, 1.6); glow.position.set(c.x, lavaY + 1.2, c.z); glow.castShadow = false; glow.name = 'isl4:lava-light'; grp.add(glow);
  level.updaters.push((dt, t) => { glow.intensity = 45 * (0.85 + 0.1 * Math.sin((t || 0) * 2.3) + 0.05 * Math.sin((t || 0) * 5.1)); });
  level.root.add(grp);
  return { lipS: Math.round(Jp.sT - road.sLine), gap: GAP, lipY: +Jp.lipY.toFixed(2), landY: +Jp.landY.toFixed(2), lava: +lavaY.toFixed(2), rebar: segs.length / 4, cracks: cr.i.length / 6 };
}
