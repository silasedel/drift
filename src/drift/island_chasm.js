// [isl5] VOLCANO ISLAND: the Chasm on the final straight. The road has torn open down the middle: a lens-shaped rift
// up to 18 m wide and 80 m long ([lava2]) with a pool of molten lava 5 m down, fed by a broken lava tube that pours out of its inland
// wall. Two lanes of 4-5 m are left either side, with no rails. Their inner edges are jagged, broken asphalt over a
// fracture face of base course and basalt, with slabs tilted down into the gap, cracks running out across the lanes,
// and rubble. Embers rise and a heat haze glows over the pool, and warm lights light the broken edges and the car's flank
// as it passes. Falling in counts like the sea: the screen fades and the car is put back before the split
// (game.js pitFall -> the same sink and respawn as waterFall).
//
// sculptChasm(track) runs in track.post (before the terrain bake): it records the break in track.holes ({ pit, half(s) },
// road.js inHole(s, t)), and the terrain cap digs the pit (terrain.js roadCap).
import * as THREE from 'three';
import { lavaMaterial } from './island_jump.js';

const HALF = 9.0, DEPTH = 6.5, LAVA = 5.0, LANE = 3.6;   // [isl5] round 6: a corner, not a slot: 18 m across (was 8.8), the lanes bent out round it, 3.6 m wide at the outside
const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function sculptChasm(tr) {
  const g = (tr.tags || []).find((q) => q.tag === 'chasm'); if (!g) return;
  const s0 = g.s0 + 8, s1 = g.s1 - 8, mid = (s0 + s1) / 2, hl = (s1 - s0) / 2;   // [lava2] stretched: 80 m (was 48), the lens fuller toward its tips (power 0.7, was 0.45: the lanes no longer kink out at the ends)
  const half = (s) => { const u = (tr.wrap(s) - mid) / hl; return Math.abs(u) >= 1 ? 0 : HALF * Math.pow(1 - u * u, 0.7); };
  const C = { s0, s1, half, mid }, edge = (s, sd) => jag(C, s, sd);   // [lava2] the hole the car falls into is the drawn broken edge (jag), not the smooth lens inside it
  tr.holes = tr.holes || [];
  tr.holes.push({ s0, s1, i0: Math.ceil(s0 / tr.ds), i1: Math.floor(s1 / tr.ds), t0: -HALF, t1: HALF, half, edge, depth: DEPTH, pit: true, lavaDepth: LAVA, back: s0 - 34, sR: s0 - 34 });
  // [isl5] round 6: the lanes bend out round it. The road's half-width follows the rift plus one narrow lane, eased in and
  // out either side, so each lane is a real curve (and the shove of the eruption reads in the road's outline). [lava2] eased over 40 m (was 26)
  const EZ = 40;
  for (let i = Math.floor((s0 - EZ - 4) / tr.ds); i <= Math.ceil((s1 + EZ + 4) / tr.ds); i++) {
    const s = i * tr.ds, u = s < s0 ? (s0 - s) / EZ : s > s1 ? (s - s1) / EZ : 0, e = u >= 1 ? 0 : (1 - u) * (1 - u) * (1 + 2 * u);
    const lens = s >= s0 && s <= s1 ? half(s) : 0, want = Math.max(lens + LANE, (HALF * 0.35 + LANE) * e);
    tr.ch.rw[i] = Math.max(tr.ch.rw[i], tr.ch.rw[i] + (want - tr.ch.rw[i]) * Math.min(1, e + (lens > 0 ? 1 : 0)));
  }
  tr.chasm = { ...C, edge };
}

// the jagged line of the broken edge: |t| at s on side sd (wider than the physics' smooth lens by up to ~0.35 m)
const jag = (C, s, sd) => { const h = C.half(s); if (h <= 0) return 0; const k = Math.floor(s * 2.2); return h + (rnd(k * 1.7 + sd * 9.1) - 0.3) * 0.32 + (rnd(Math.floor(s * 0.45) * 3.3 + sd) < 0.18 ? 0.35 : 0) + Math.sin(s * 0.9 + sd) * 0.08; };

export async function dressChasm(level, A) {
  const tr = level.track, road = level.road, C = tr.chasm; if (!C || !road) return null;
  const H = road.holes.find((h) => h.pit); if (!H) return null;
  const grp = new THREE.Group(); grp.name = 'isl5:chasm'; const q = {}, q2 = {};
  // a point at distance s (fractional, between samples) and offset t, dy above the road plane there
  const P = (s, t, dy = 0) => { const f = s / tr.ds, i = Math.floor(f), u = f - i; road.pt(i, t, 0, q); road.pt(i + 1, t, 0, q2); return { x: q.x + (q2.x - q.x) * u, y: q.y + (q2.y - q.y) * u + dy, z: q.z + (q2.z - q.z) * u, ox: q.ox, oz: q.oz }; };
  const rwAt = (s) => { const f = s / tr.ds, i = Math.floor(f), u = f - i; return road.rw[i] + (road.rw[i + 1] - road.rw[i]) * u; };
  // ---- the two lanes: the road's own surface material over the rows the road leaves out (holeAt), with the broken inner edge
  let iA = 1e9, iB = -1; for (let i = road.ia; i <= road.ib; i++) if (road.holeAt(i) && road.inHole((i + 0.5) * tr.ds, 0) === H) { iA = Math.min(iA, i); iB = Math.max(iB, i); }
  const sA = iA * tr.ds, sB = (iB + 1) * tr.ds, DS = 0.25, rows = Math.round((sB - sA) / DS);   // [isl5] 25 cm rows: a finer torn edge
  const lp = [], ln = [], luv = [], lrd = [], li = [];
  for (const sd of [-1, 1]) {
    const base = lp.length / 3, cols = [0, 0.33, 0.66, 1, 1.04];
    for (let r = 0; r <= rows; r++) {
      const s = sA + r * DS, rw = rwAt(s), tin = Math.min(rw - 1.2, jag(C, s, sd));
      for (let c = 0; c < cols.length; c++) {
        const skirt = c === cols.length - 1, t = sd * (c === cols.length - 1 ? rw * 1.04 : tin + (rw - tin) * cols[c]), p = P(s, t, skirt ? -0.45 : 0);
        lp.push(p.x, p.y, p.z); ln.push(0, 1, 0); luv.push(t / 4, s / 4); lrd.push(t, s, rw);
      }
    }
    const m = cols.length;
    for (let r = 0; r < rows; r++) for (let c = 0; c < m - 1; c++) { const a = base + r * m + c, b = a + 1, d = a + m, e = d + 1; if (sd > 0) li.push(a, b, d, d, b, e); else li.push(a, d, b, b, d, e); }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3));
  lg.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2)); lg.setAttribute('aRoad', new THREE.Float32BufferAttribute(lrd, 3)); lg.setIndex(li); lg.computeBoundingSphere();
  const lanes = new THREE.Mesh(lg, road.surfaceMesh.material); lanes.receiveShadow = true; lanes.name = 'isl5:chasm-lanes'; grp.add(lanes);
  // ---- the fracture faces: from the torn edge down to the melt; asphalt, base course and gravel, then basalt, darkened
  // and glowing toward the bottom (vertex colours; the lights below do the rest)
  const fp = [], fc = [], fi = [], col = new THREE.Color();
  const DEP = [0, 0.025, 0.06, 0.1, 0.16, 0.3, 0.45, 0.6, 0.85, 1.1, 1.5, 1.9, 2.4, 2.8, 3.3, 3.8, 4.4, LAVA + 0.4];   // [isl5] more rows: the asphalt's rounded, crumbled lip, the strata, the basalt below
  for (const sd of [-1, 1]) {
    const base = fp.length / 3, m = DEP.length;
    for (let r = 0; r <= rows; r++) {
      const s = sA + r * DS, h = C.half(s), tin = h > 0 ? jag(C, s, sd) : 0;
      for (let k = 0; k < m; k++) {
        const d = DEP[k], back = k === 0 ? 0 : k < 4 ? [0, 0.05, 0.1, 0.12][k] + (rnd(r * 3.1 + k * 7.7 + sd) - 0.5) * 0.04 : (k < 8 ? 0.16 : -0.04 * k) + (rnd(Math.floor(r / 2) * 3.1 + k * 7.7 + sd) - 0.5) * (k < 9 ? 0.12 : 0.6);   // [isl5] the lip rounded back, the base course undercut, the rock bellying   // the asphalt overhangs, the rock below bellies out and in
        const t = sd * Math.max(0, tin - back * (h > 0 ? 1 : 0) - (k >= 10 ? (k - 9) * 0.14 * Math.min(1, h / HALF) : 0)), p = P(s, t, -d);
        fp.push(p.x, p.y, p.z);
        const n = rnd(r * 1.3 + k * 5.1 + sd * 2.2) * 0.25;
        if (d < 0.11) col.setRGB(0.07 + n * 0.1, 0.07 + n * 0.1, 0.075 + n * 0.1); else if (d < 0.5) col.setRGB(0.34 + n * 0.4, 0.32 + n * 0.4, 0.29 + n * 0.4); else if (d < 1.2) col.setRGB(0.3 + n * 0.3, 0.24 + n * 0.25, 0.18 + n * 0.2);
        else { const g = Math.min(1, (d - 1.2) / (LAVA - 1.2)); col.setRGB(0.09 + n * 0.12 + g * 0.35, 0.075 + n * 0.08 + g * 0.05, 0.07 + n * 0.07); }   // basalt, reddening down toward the melt
        fc.push(col.r, col.g, col.b);
      }
    }
    for (let r = 0; r < rows; r++) for (let k = 0; k < m - 1; k++) { const a = base + r * m + k, b = a + 1, d = a + m, e = d + 1; if (sd > 0) fi.push(a, d, b, b, d, e); else fi.push(a, b, d, d, b, e); }
  }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); fg.setIndex(fi); fg.computeVertexNormals();
  const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, side: THREE.DoubleSide });
  const faces = new THREE.Mesh(fg, fm); faces.castShadow = true; faces.receiveShadow = true; faces.name = 'isl5:chasm-faces'; grp.add(faces);
  // ---- slabs broken off the edge and tilted down into the gap, and rubble on the lanes' edges and down on the crust
  const box = new THREE.BoxGeometry(1, 1, 1); let slabM; try { slabM = await A.texMaterial('asphalt_worn', { repeat: 1, color: new THREE.Color(0.8, 0.8, 0.8) }); } catch (e) { slabM = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.92 }); }   // the slabs' tops are the road's own worn asphalt
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(), slabs = [];
  for (let k = 0; k < 64; k++) {
    const sd = k % 2 ? 1 : -1, s = C.mid + (rnd(k * 3.7) - 0.5) * (H.s1 - H.s0) * 0.85, h = C.half(s); if (h < 1.0) continue;
    const w = 0.9 + rnd(k * 5.1) * 1.4, tilt = 0.35 + rnd(k * 7.3) * 0.5, th = 0.28 + rnd(k) * 0.2, tin = jag(C, s, sd), p = P(s, sd * (tin - 0.5 * w * Math.cos(tilt) - 0.06), -0.08 - 0.5 * w * Math.sin(tilt) - 0.5 * th * Math.cos(tilt));   // [lava2] hung wholly inside the broken edge and under its lip (they stood up to 0.3 m proud onto the lane, where the car drove through them)
    E.set(0, tr.heading(s) + (rnd(k * 2.2) - 0.5) * 0.4, sd * tilt + (rnd(k * 9.1) - 0.5) * 0.15); Q.setFromEuler(E);
    M.compose(V.set(p.x, p.y, p.z), Q, S.set(w, th, 1.2 + rnd(k * 4.4) * 1.8)); slabs.push(M.clone());
  }
  const si = new THREE.InstancedMesh(box, slabM, slabs.length); slabs.forEach((m, k) => si.setMatrixAt(k, m)); si.castShadow = si.receiveShadow = true; si.name = 'isl5:chasm-slabs'; grp.add(si);
  const lump = new THREE.IcosahedronGeometry(0.5, 1); const rub = [];
  for (let k = 0; k < 170; k++) {
    const s = H.s0 + rnd(k * 1.9) * (H.s1 - H.s0), sd = rnd(k * 4.1) < 0.5 ? -1 : 1, h = C.half(s), deep = k < 80, sc = deep ? 0.4 + rnd(k * 6.6) * 1.1 : 0.05 + rnd(k * 6.6) * 0.09;   // [lava2] on the lanes only chips and grit (lumps up to 0.3 m stood on the lane, the car drove through them)
    if (deep && h < 0.8) continue;
    const t = deep ? (rnd(k * 3.3) - 0.5) * 2 * h * 0.8 : sd * (jag(C, s, sd) + 0.2 + rnd(k * 2.7) * 0.9), p = P(s, t, deep ? -LAVA + 0.1 : sc * 0.25);
    E.set(rnd(k) * 3, rnd(k * 2) * 6.28, rnd(k * 3) * 3); Q.setFromEuler(E); M.compose(V.set(p.x, p.y, p.z), Q, S.set(sc * 1.3, sc * 0.6, sc)); rub.push(M.clone());
  }
  const ri = new THREE.InstancedMesh(lump, new THREE.MeshStandardMaterial({ color: 0x1b1a1a, roughness: 0.95 }), rub.length); rub.forEach((m, k) => ri.setMatrixAt(k, m)); ri.castShadow = true; ri.name = 'isl5:chasm-rubble'; grp.add(ri);
  // ---- cracks running out across the lanes from the torn edge
  const cp = [], ci = [];
  const crack = (pts, w) => { for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w, o = cp.length / 3; cp.push(a.x - nx, a.y + 0.012, a.z - nz, a.x + nx, a.y + 0.012, a.z + nz, b.x + nx, b.y + 0.012, b.z + nz, b.x - nx, b.y + 0.012, b.z - nz); ci.push(o, o + 2, o + 1, o, o + 3, o + 2); } };
  for (let c = 0; c < 26; c++) {
    const sd = c % 2 ? 1 : -1, s = H.s0 - 6 + rnd(c * 4.4) * (H.s1 - H.s0 + 12), t0 = Math.max(0.2, jag(C, s, sd)), len = 1.5 + rnd(c * 2.3) * 3.5, pts = [];
    for (let k = 0; k <= 8; k++) pts.push(P(s + (rnd(c * 17 + k) - 0.5) * 0.6 + k * (rnd(c) - 0.5) * 0.3, sd * Math.min(rwAt(s) - 0.3, t0 + len * k / 8)));
    crack(pts, 0.012 + rnd(c * 1.1) * 0.02);
  }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci); cg.computeVertexNormals();
  const cm = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); cm.name = 'isl5:chasm-cracks'; grp.add(cm);
  // ---- the melt: the island's lava shader, the length of the rift
  const mid = P(C.mid, 0, -LAVA), hd = tr.heading(C.mid), lm = lavaMaterial();
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 1.5, H.s1 - H.s0 + 2, 1, 1).rotateX(-Math.PI / 2), lm); lava.position.set(mid.x, mid.y, mid.z); lava.rotation.y = hd; lava.name = 'isl5:chasm-lava'; grp.add(lava);
  lm.uniforms.uDir.value.set(Math.sin(hd), Math.cos(hd));
  // ---- the broken lava tube in the inland (right) wall, pouring into the pool: a ring of crusted rock round a glowing
  // mouth and a falling sheet of melt, its streaks running down
  const sT = C.mid + (H.s1 - H.s0) * 0.18, tm = jag(C, sT, 1) - 0.2, mouth = P(sT, tm, -1.4), pool = P(sT, Math.max(0.2, tm - 1.6), -LAVA);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.42, 8, 16), new THREE.MeshStandardMaterial({ color: 0x1c1513, roughness: 0.95, emissive: 0x3a0800, emissiveIntensity: 0.6 }));
  ring.position.set(mouth.x, mouth.y, mouth.z); ring.lookAt(pool.x, mouth.y, pool.z); ring.name = 'isl5:lava-tube'; grp.add(ring);
  const fallM = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vU; uniform float uT;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float y = vU.y + uT * 0.9, a = n(vec2(vU.x * 9.0, y * 2.5)) * 0.6 + n(vec2(vU.x * 23.0, y * 6.0)) * 0.4;
        float edge = smoothstep(0.0, 0.25, vU.x) * smoothstep(1.0, 0.75, vU.x); if (a * edge < 0.18) discard;
        vec3 c = mix(vec3(0.9, 0.12, 0.01), vec3(1.0, 0.62, 0.15), smoothstep(0.45, 0.85, a)) * (2.6 + 1.6 * a);
        gl_FragColor = vec4(c * mix(0.55, 1.0, vU.y), 1.0); }` });
  const fpts = []; for (let k = 0; k <= 10; k++) { const f = k / 10; fpts.push(new THREE.Vector3(mouth.x + (pool.x - mouth.x) * f, mouth.y + (pool.y - mouth.y) * f * f - 0.3 * f * (1 - f), mouth.z + (pool.z - mouth.z) * f)); }
  const fall = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fpts), 24, 0.32, 8, false), fallM); fall.name = 'isl5:lava-fall'; grp.add(fall);
  // ---- embers: a few hundred sparks rising out of the pit and fading, all on the GPU
  const NE = 260, ep = new Float32Array(NE * 3), es = new Float32Array(NE);
  for (let k = 0; k < NE; k++) { const s = H.s0 + 4 + rnd(k * 2.1) * (H.s1 - H.s0 - 8), t = (rnd(k * 3.9) - 0.5) * 2 * C.half(s) * 0.8, p = P(s, t, -LAVA + 0.2); ep.set([p.x, p.y, p.z], k * 3); es[k] = rnd(k * 7.7); }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('aSeed', new THREE.BufferAttribute(es, 1));
  const emM = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute float aSeed; uniform float uT; varying float vA;
      void main(){ float life = fract(uT * (0.18 + aSeed * 0.12) + aSeed * 7.3), up = life * (6.5 + aSeed * 7.0);
        vec3 p = position + vec3(sin(uT * 1.3 + aSeed * 40.0) * life * 1.2, up, cos(uT * 1.1 + aSeed * 23.0) * life * 1.2);
        vA = (1.0 - life) * smoothstep(0.0, 0.08, life); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, (0.35 + aSeed * 0.6) * 120.0 / -mv.z); }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d); if (r > 0.25) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.75, 0.3), 1.0 - r * 4.0) * 2.6 * vA, 1.0); }` });
  const embers = new THREE.Points(eg, emM); embers.frustumCulled = false; embers.name = 'isl5:chasm-embers'; grp.add(embers);
  // ---- heat haze: soft glowing veils standing over the rift, drifting and breathing
  const hzM = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vU; uniform float uT;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float a = n(vec2(vU.x * 6.0 + sin(vU.y * 5.0 + uT) * 0.4, vU.y * 3.0 - uT * 0.5)) * smoothstep(0.0, 0.25, vU.y) * smoothstep(1.0, 0.3, vU.y) * smoothstep(0.0, 0.15, vU.x) * smoothstep(1.0, 0.85, vU.x);
        gl_FragColor = vec4(vec3(1.0, 0.32, 0.06) * a * 0.045, 1.0); }` });
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(H.s1 - H.s0 - 6, LAVA + 4), hzM); const vm = P(C.mid, 0, -LAVA / 2 + 1.2);
  veil.position.set(vm.x, vm.y, vm.z); veil.rotation.y = hd + Math.PI / 2; veil.name = 'isl5:chasm-haze'; grp.add(veil);
  // ---- rebar: the mesh in the base course, snapped and bent where the slab tore, sticking out over the gap
  const rodG = new THREE.CylinderGeometry(0.011, 0.011, 1, 5, 1, true); rodG.translate(0, 0.5, 0); rodG.rotateX(Math.PI / 2);
  const rods = [], A3 = new THREE.Vector3(), B3 = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  for (let k = 0; k < 220; k++) {
    const sd = k % 2 ? 1 : -1, s = H.s0 + 2 + rnd(k * 2.9) * (H.s1 - H.s0 - 4), h = C.half(s); if (h < 0.5) continue;
    const tin = jag(C, s, sd), y0 = -0.2 - rnd(k * 1.3) * 0.25, len = 0.3 + rnd(k * 4.7) * 0.9, droop = 0.1 + rnd(k * 6.1) * 0.6, yaw = (rnd(k * 8.3) - 0.5) * 0.8;
    let p0 = P(s, sd * (tin + 0.25), y0); const steps = 3;
    for (let j = 0; j < steps; j++) { const f = (j + 1) / steps, p1 = P(s + yaw * len * f, sd * (tin + 0.25 - len * f), y0 - droop * f * f); rods.push([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z]); p0 = p1; }
  }
  const rodI = new THREE.InstancedMesh(rodG, new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.7, metalness: 0.5 }), rods.length);
  rods.forEach((r, k) => { A3.set(r[0], r[1], r[2]); B3.set(r[3], r[4], r[5]); const d = B3.clone().sub(A3), Ln = d.length(); Q.setFromUnitVectors(Z, d.normalize()); M.compose(A3, Q, S.set(1, 1, Ln)); rodI.setMatrixAt(k, M); });
  rodI.castShadow = true; rodI.name = 'isl5:chasm-rebar'; grp.add(rodI);
  // ---- a car going into the melt: a burst of molten spatter and a flash (level._chasmFx.splash, from game.js)
  const NB = 160, bp = new Float32Array(NB * 3), bv = new Float32Array(NB * 3);
  for (let k = 0; k < NB; k++) { const a = rnd(k * 3.3) * 6.283, r = 1.5 + rnd(k * 5.1) * 4.5; bv.set([Math.cos(a) * r * 0.5, 4 + rnd(k * 7.7) * 7, Math.sin(a) * r * 0.5], k * 3); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('aV', new THREE.BufferAttribute(bv, 3));
  const bM = new THREE.ShaderMaterial({ uniforms: { uT: { value: 99 }, uO: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec3 aV; uniform float uT; uniform vec3 uO; varying float vA;
      void main(){ vec3 p = uO + aV * uT + vec3(0.0, -4.9 * uT * uT, 0.0); vA = clamp(1.0 - uT / 1.6, 0.0, 1.0) * step(uO.y - 0.3, p.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(2.0, 0.22 * 300.0 / -mv.z); }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; if (dot(d, d) > 0.25 || vA <= 0.0) discard; gl_FragColor = vec4(vec3(1.0, 0.4, 0.05) * 3.0 * vA, 1.0); }` });
  const burst = new THREE.Points(bg, bM); burst.frustumCulled = false; burst.visible = false; burst.name = 'isl5:chasm-splash'; grp.add(burst);
  const flash = new THREE.PointLight(0xff5a14, 0, 22, 1.4); flash.castShadow = false; grp.add(flash);
  let bt = 99; level._chasmFx = { splash: (x, y, z) => { bt = 0; burst.visible = true; bM.uniforms.uO.value.set(x, y, z); flash.position.set(x, y + 1.5, z); } };
  level.updaters.push((dt) => { if (bt < 3) { bt += dt || 0.016; bM.uniforms.uT.value = bt; flash.intensity = 160 * Math.max(0, 1 - bt / 1.2); if (bt >= 3) burst.visible = false; } });
  // ---- the glow: warm lights down in the rift light its torn edges, the slabs and the side of a passing car
  const lights = [];
  for (const f of [-0.28, 0.05, 0.32]) { const p = P(C.mid + f * (H.s1 - H.s0), 0, -1.6), L = new THREE.PointLight(0xff3a0c, 26, 16, 1.5); L.position.set(p.x, p.y, p.z); L.castShadow = false; grp.add(L); lights.push(L); }
  level.updaters.push((dt, t) => { t = t || 0; lm.uniforms.uT.value = t; fallM.uniforms.uT.value = t; emM.uniforms.uT.value = t; hzM.uniforms.uT.value = t;
    lights.forEach((L, k) => { L.intensity = 26 * (0.85 + 0.1 * Math.sin(t * 2.1 + k * 1.7) + 0.05 * Math.sin(t * 5.3 + k)); }); });
  level.root.add(grp);
  return { from: Math.round(H.s0 - road.sStart), to: Math.round(H.s1 - road.sStart), slabs: slabs.length, rubble: rub.length, rebar: rods.length, embers: NE };
}
