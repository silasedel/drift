// [isl4] VOLCANO ISLAND: the Old Trestle, a second run out over the water, nothing like the concrete jetty.
// Off the black-sand beach the road swings out across the bay on an old timber trestle and comes back to the shore further
// on: a long S over the sea, no rails and no walkway, the deck edge a weathered timber fascia. Underneath, bents of four
// creosoted timber piles with a cap beam, X-bracing between the outer piles, longitudinal stringers, weed and barnacles
// where the swell washes them, foam round the piles. Track tag 'bridge2' (maps.js); off the edge is the sea (waterFall).
import * as THREE from 'three';

const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function timber(A, tint) {
  return A.texMaterial('pier_plank', { repeat: 1, color: tint }).catch(() => new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9 }));
}
// creosote-dark timber that is wet, weedy and crusted below the tide line
function tidal(m, seaY) {
  const U = { uSea: { value: seaY }, uT: { value: 0 } };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vTW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec4 w = vec4(transformed, 1.0);\n #ifdef USE_INSTANCING\n w = instanceMatrix * w;\n #endif\n vTW = (modelMatrix * w).xyz; }');
    sh.fragmentShader = 'varying vec3 vTW; uniform float uSea, uT;\nfloat th(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float y = vTW.y - uSea - 0.15 * sin(uT * 0.8 + vTW.x * 0.2 + vTW.z * 0.17);
          float wet = 1.0 - smoothstep(0.2, 1.6, y), weed = 1.0 - smoothstep(-0.6, 0.1, y), barn = smoothstep(-0.3, 0.0, y) * (1.0 - smoothstep(0.4, 0.9, y));
          diffuseColor.rgb *= mix(1.0, 0.55, wet);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.1, 0.05), weed * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.52, 0.46), barn * step(0.7, th(floor(vTW * 40.0))) * 0.8); }`);
  };
  m.userData.tidal = U; m.customProgramCacheKey = () => 'isl4-tidal';
  return m;
}

// [isl5] every run of 'bridge2' sections is a trestle of its own (the Old Trestle, and the Needle on the run home)
export async function dressTrestle(level, A, seaY) {
  const tr = level.track, road = level.road, tags = (tr.tags || []).filter((g) => g.tag === 'bridge2').sort((a, b) => a.s0 - b.s0); if (!tags.length || !road) return null;
  const runs = []; for (const g of tags) { const r = runs[runs.length - 1]; if (r && g.s0 - r.s1 < 10) r.s1 = Math.max(r.s1, g.s1); else runs.push({ s0: g.s0, s1: g.s1 }); }
  const out = []; for (const r of runs) out.push(await trestleRun(level, A, seaY, r.s0, r.s1));
  return out.length === 1 ? out[0] : out;
}
async function trestleRun(level, A, seaY, s0, s1) {
  const tr = level.track, road = level.road, T = level.terrain, ds = tr.ds;
  let ia = Math.round(s0 / ds), ib = Math.round(s1 / ds);
  const open = (i) => { const q = road.pt(i, 0, 0, {}); return T.height(q.x, q.z) < q.y - 0.8; };
  while (ia > 2 && open(ia - 1)) ia--; while (ib < road.n - 3 && open(ib + 1)) ib++;
  const [mFascia, mPile, mDeck] = await Promise.all([timber(A, new THREE.Color(0.72, 0.62, 0.52)), timber(A, new THREE.Color(0.42, 0.36, 0.3)), timber(A, new THREE.Color(0.6, 0.52, 0.44))]);
  tidal(mPile, seaY); mFascia.side = mDeck.side = THREE.DoubleSide;
  const grp = new THREE.Group(); grp.name = 'isl4:trestle'; const q = {};
  // the deck's timber fascia and soffit: a deep edge beam each side and the planked underside
  const DEP = 0.75, p = [], u = [], idx = [];
  const sweep = (pts) => { const m = pts.length, base = p.length / 3;
    for (let i = ia; i <= ib; i++) { let acc = 0; for (let k = 0; k < m; k++) { const [t, y] = pts[k](i); if (k) acc += 0.3; road.pt(i, t, 0, q); p.push(q.x, tr.py[i] + road.lift[i] - t * Math.tan(road.bank[i]) + y, q.z); u.push(i * ds / 1.25, acc); } }
    for (let i = 0; i < ib - ia; i++) for (let k = 0; k < m - 1; k++) { const v = base + i * m + k, w = v + m; idx.push(v, w, v + 1, v + 1, w, w + 1); } };
  // [isl4] round 3: the deck ends in a low rounded timber curb, about a foot high, and nothing else: no walkway, no rail
  const CW = 0.3, CH = 0.28, curbY = (d) => (d <= 0 || d >= CW ? 0 : CH * Math.pow(Math.sin(Math.PI * Math.min(1, d / CW * 1.15)), 0.6));
  for (const sd of [-1, 1]) sweep([(i) => [sd * (road.rw[i] - 0.02), 0.0], ...[0.04, 0.08, 0.12, 0.16, 0.2, 0.24].map((d) => (i) => [sd * (road.rw[i] + d), curbY(d)]), (i) => [sd * (road.rw[i] + CW), 0.03], (i) => [sd * (road.rw[i] + CW), -DEP], (i) => [sd * (road.rw[i] - 0.1), -DEP]]);
  sweep([(i) => [-(road.rw[i] - 0.1), -DEP + 0.02], (i) => [road.rw[i] - 0.1, -DEP + 0.02]]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv1', g.attributes.uv);
  const fm = new THREE.Mesh(g, mFascia); fm.castShadow = fm.receiveShadow = true; grp.add(fm);
  // bents every 4.5 m: four piles, a cap beam, X-bracing; stringers between the caps
  const piles = [], beams = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
  for (let s = ia * ds + 2, k = 0; s < ib * ds - 1; s += 4.5, k++) {
    const i = Math.min(road.n - 2, Math.floor(s / ds)), h = tr.heading(s), y = tr.y(s) - DEP, rw = road.rw[i], out = [];
    for (const t of [-(rw - 0.3), -rw * 0.33, rw * 0.33, rw - 0.3]) {
      const P = road.pose(s, t, {}), bed = Math.min(T.height(P.x, P.z), seaY - 1.5), lean = (rnd(k * 3.1 + t) - 0.5) * 0.04;
      if (y - bed < 0.6) continue;
      piles.push([P.x, (y + bed) / 2 - 0.25, P.z, 0.17 + rnd(k + t) * 0.03, y - bed + 0.5, h, lean]); out.push([P.x, P.z, bed]);
    }
    const C = road.pose(s, 0, {});
    beams.push([C.x, y - 0.15, C.z, 2 * rw + 0.4, 0.3, 0.32, h, 0, 0]);   // cap
    if (out.length === 4) for (const [a, b] of [[0, 1], [2, 3]]) {   // X-bracing in the outer bays, down to the waterline
      const A0 = out[a], B0 = out[b], mx = (A0[0] + B0[0]) / 2, mz = (A0[1] + B0[1]) / 2, w = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]), lo = Math.max(seaY + 0.4, Math.max(A0[2], B0[2]) + 0.5), hh = y - 0.4 - lo, L = Math.hypot(w, hh), ang = Math.atan2(hh, w);
      if (hh < 0.8) continue;
      for (const sg of [-1, 1]) beams.push([mx, (y - 0.4 + lo) / 2, mz, L, 0.2, 0.08, h, 0, sg * ang]);
    }
  }
  for (let i = ia; i < ib; i += 2) for (const t of [-0.6, 0.6]) { const h = tr.head[i], P = road.pose(i * ds + ds, t * road.rw[i], {}); beams.push([P.x, tr.py[i] - DEP - 0.35, P.z, 0.25, 0.4, ds * 2 + 0.05, h, 0, 0]); }   // stringers
  const cyl = new THREE.CylinderGeometry(1, 1.06, 1, 12, 1, false); cyl.setAttribute('uv1', cyl.attributes.uv);
  const pi = new THREE.InstancedMesh(cyl, mPile, piles.length);
  piles.forEach((b, j) => { E.set(b[6], b[5], b[6] * 0.7); Q.setFromEuler(E); M.compose(V.set(b[0], b[1], b[2]), Q, S.set(b[3], b[4], b[3])); pi.setMatrixAt(j, M); });
  pi.castShadow = pi.receiveShadow = true; pi.name = 'isl4:trestle-piles'; grp.add(pi);
  const bx = new THREE.BoxGeometry(1, 1, 1); bx.setAttribute('uv1', bx.attributes.uv);
  const bi = new THREE.InstancedMesh(bx, tidal(mDeck, seaY), beams.length);
  beams.forEach((b, j) => { E.set(0, b[6], b[8]); Q.setFromEuler(E); M.compose(V.set(b[0], b[1], b[2]), Q, S.set(b[3], b[4], b[5])); bi.setMatrixAt(j, M); });
  bi.castShadow = bi.receiveShadow = true; bi.name = 'isl4:trestle-beams'; grp.add(bi);
  // the curb is the deck's edge in the car's ground, past it the sea. [brgwall] and it is a wall: the car's outline stops at its
  // inner face (road.wallLine; it was a ramp the wheels rode up at speed, and with a wheel on the 28 cm curb and the next out over
  // the water the car stood on its side against it).
  // [isl-tube] ... but a wall only to a car that meets it gently: hit hard and fast (game.js hopOver) the tires climb it with a jolt and
  // a hop (the curb's profile is the car's ground, edgeLipU its rising face) and the car goes over the edge into the sea (the user:
  // "I hit the bump, and the car didn't go over, which if you're going really fast in real life it definitely would")
  road.wallLine(ia, ib, (i) => road.rw[i] + 0.03, [0, 1], { hop: true });
  const sA = ia * ds, sB = ib * ds, prevY = road.opts.edgeY, prevU = road.opts.edgeLipU;
  road.opts.edgeY = (s, d, yRoad, trk, Tr, x, z) => { if (s >= sA && s <= sB) { if (d < CW) return yRoad + curbY(d); const yT = Tr ? Tr.height(x, z) : -1e9; return Math.max(yT, yRoad - DEP - (d - CW) * 12); } return prevY ? prevY(s, d, yRoad, trk, Tr, x, z) : null; };
  road.opts.edgeLipU = (s, d) => { if (s >= sA && s <= sB) return d > 0 && d < CW ? d / CW : -1; return prevU ? prevU(s, d) : null; };   // [isl-tube] the curb's face
  level.root.add(grp);
  level.updaters.push((dt, t) => { if (mPile.userData.tidal) mPile.userData.tidal.uT.value = t || 0; });
  return { from: Math.round(ia * ds - road.sStart), to: Math.round(ib * ds - road.sStart), piles: piles.length, beams: beams.length };
}
