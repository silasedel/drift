// [kveg] Bamboo groves (moso / Phyllostachys, the bamboo of the Zhangjiajie valleys), built here culm by culm (the set's
// glTF clumps read as two or three thin lime culms; the user: "some of the bamboo looks a little unrealistic. Make it a bit
// more dense"). A grove is 26-60 culms:
//  - culms of every age: young ones bright and slim with papery sheaths still on their lower nodes, mature ones grey-green and
//    thick (to 18 cm), old ones yellowing, a few dead straw-coloured ones (bare, or snapped off a few metres up), 7-19 m,
//    the tallest in the middle; each leans a little, the outer ones out toward the light
//  - the culm: a tapered tube in the set's culm scan (its node rings, internodes short at the foot, long in the middle)
//  - the leaf mass in the upper third: sprays (karst_bamboo_crown.png: the user's atlas sprays cut clean, the set's leaf)
//    hanging off branch whorls at the nodes, drooping more toward the arching tip
//  - the floor: dry leaf litter over the grove's footprint, a fallen culm or two lying on it
// Near the road (within reach) every culm is breakable (the user: "I should be able to hit it, and it should break or get
// mowed down like real life, while slowing you by a few percent, rather than an instant hard stop"): a thin breakaway solid
// (impacts.js hitPost takes a few percent of the speed, by the hit's speed and the culm's thickness, and a small jolt; the
// crack is audio.js 'bamboo'); the culm snaps at bumper height, its stump stays, the rest topples the way the car went under
// its own weight (a rod pivoting on its foot), bounces once on the ground and lies there; leaves shaken off it flutter down.
// Restart stands them all up again (level.kvegReset).
// Instanced per part (culm, sheath-free culm far version, crowns near and far, stumps, litter, fallen culms, shaken leaves),
// each set re-sorted round the camera every half second (every frame while a culm is falling).
import * as THREE from 'three';
import { rng } from './karst_pillars.js';
import { vegDbg } from './karst_veg.js';

const root = () => ((import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'));
const TL = new THREE.TextureLoader();
const tex = (n, srgb = true) => { const t = TL.load(root() + 'drift/tex/' + n); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const UP = new THREE.Vector3(0, 1, 0), TAU = Math.PI * 2;

// the crown atlas (2048 x 1024): [x0, y0, x1, y1, stem x, stem y] in pixels; cell 0 the set's spray (stem at the bottom),
// cells 1-4 the atlas sprays hanging from their stem's tip (tools/env/scripts/build_karst_bamboo_tex.py)
const AW = 2048, AH = 1024;
const SPR = [[100, 20, 900, 1024, 530, 1020], [1082, 6, 1478, 506, 1412, 6], [1571, 6, 2012, 506, 1822, 6], [1088, 518, 1471, 1018, 1424, 519], [1553, 518, 2030, 1018, 1954, 519]];
const LEAF_UV = [160, 40, 330, 330];   // one leaf of cell 0 (the top-left one), for the shaken-off leaves

// a culm: a tapered tube, base at 0, unit height, radius 1 at the foot; v counts internodes (the scan has 8 a tile), short at
// the foot, long in the middle, shorter again toward the tip. sheaths: papery sheaths on the lowest nodes (young culms).
function culmGeo(sides, segs, nInt, sheaths, seed) {
  const r = rng(seed), P = [], U = [], C = [], I = [], u0 = r();
  const w = (t) => 1 / (0.55 + 1.4 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62));   // internodes per unit height (density)
  const cum = [0]; const K = 64; for (let k = 1; k <= K; k++) cum.push(cum[k - 1] + w((k - 0.5) / K) / K);
  const vAt = (t) => { const f = t * K, k = Math.min(K - 1, Math.floor(f)); return (cum[k] + (cum[k + 1] - cum[k]) * (f - k)) / cum[K] * nInt / 8; };
  const ring = (t, rad, v, col, ux = 0) => { const o = P.length / 3; for (let i = 0; i <= sides; i++) { const a = i / sides * TAU; P.push(Math.cos(a) * rad, t, Math.sin(a) * rad); U.push(u0 + i / sides + ux, v); C.push(...col); } return o; };
  const strip = (a, b) => { for (let i = 0; i < sides; i++) I.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1); };
  const W = [1, 1, 1]; let prev = -1;
  for (let k = 0; k <= segs; k++) { const t = k / segs, rad = 1 - 0.45 * Math.pow(t, 1.3); const o = ring(t, rad, vAt(t), W); if (prev >= 0) strip(prev, o); prev = o; }
  // sheaths: a short flared cone over the node, tan and papery (uv on a pale band of the scan), a little loose and torn
  for (let s = 0; s < sheaths; s++) {
    const t0 = cum.findIndex((c) => c / cum[K] * nInt >= s + 1.02) / K; if (t0 <= 0) continue;
    const len = 0.022 + r() * 0.012, col = [0.62 + r() * 0.1, 0.5 + r() * 0.08, 0.32 + r() * 0.06];
    const a = ring(t0 - 0.002, 1.1, 0.995, col, 0.3), b = ring(t0 + len, 1.16 + r() * 0.05, 0.985, [col[0] * 0.9, col[1] * 0.88, col[2] * 0.85], 0.3); strip(a, b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
// a stump: the culm's foot, snapped: its top ring torn (splinters up the fibres)
function stumpGeo(sides = 7) {
  const P = [], U = [], C = [], I = [], r = rng(91);
  for (let k = 0; k <= 2; k++) for (let i = 0; i <= sides; i++) {
    const a = i / sides * TAU, t = k === 0 ? 0 : k === 1 ? 0.7 : 1 + (i % 2 ? 0.35 + r() * 0.5 : -0.1 + r() * 0.2);
    P.push(Math.cos(a), t, Math.sin(a)); U.push(i / sides, t * 0.06); C.push(...(k === 2 ? [0.95, 0.85, 0.6] : [1, 1, 1]));
  }
  for (let k = 0; k < 2; k++) for (let i = 0; i < sides; i++) { const a = k * (sides + 1) + i, b = a + sides + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
// one spray card into P/UV/N/C/I: k the atlas cell, at the point `at`, its branch running along A (unit), its blade across B
// (unit, perpendicular to A), len metres along the branch; col its tone. Normals up (lit like a canopy from both sides).
function card(k, at, A, B, len, col, out) {
  const [x0, y0, x1, y1, sx, sy] = SPR[k], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let ax = cx - sx, ay = cy - sy; const al = Math.hypot(ax, ay); ax /= al; ay /= al;   // along the spray, in the atlas (y down)
  const bx = -ay, by = ax;
  let ext = 0; for (const [px, py] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) ext = Math.max(ext, (px - sx) * ax + (py - sy) * ay);
  const sc = len / ext, o = out.P.length / 3;
  for (const [px, py] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) {
    const a = ((px - sx) * ax + (py - sy) * ay) * sc, b = ((px - sx) * bx + (py - sy) * by) * sc;
    out.P.push(at.x + A.x * a + B.x * b, at.y + A.y * a + B.y * b, at.z + A.z * a + B.z * b); out.UV.push(px / AW, 1 - py / AH); out.N.push(0, 1, 0); out.C.push(...col);
  }
  out.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
// a culm's crown (unit height: instanced at the culm's height, uniformly): branch whorls at the nodes over the upper third,
// one or two sprays each, drooping, more toward the arching tip. kind 0 full, 1 thin (old), 2 a few dry leaves (dying)
function crownGeo(seed, kind, lod) {
  const r = rng(seed), out = { P: [], UV: [], N: [], C: [], I: [] }, at = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3();
  const lo = kind === 2 ? 0.7 : 0.56 + r() * 0.06, n = lod ? (kind ? 3 : 7) : kind === 0 ? 20 + Math.floor(r() * 8) : kind === 1 ? 11 : 5;
  let az = r() * TAU;
  for (let c = 0; c < n; c++) {
    const t = lo + (1 - lo) * Math.pow((c + 0.5) / n, 0.8), tip = (t - lo) / (1 - lo);
    az += 2.4 + (r() - 0.5) * 0.7;   // round the culm (the golden angle, jittered)
    const droop = 0.25 + tip * 0.75 + r() * 0.35, len = (lod ? 0.2 : 0.11 + r() * 0.07) * (1.15 - tip * 0.45), roll = (r() - 0.5) * 1.6;
    at.set(Math.cos(az) * 0.004, t, Math.sin(az) * 0.004);
    A.set(Math.cos(az) * Math.cos(droop), -Math.sin(droop), Math.sin(az) * Math.cos(droop)).normalize();
    T.set(-Math.sin(az), 0, Math.cos(az)); B.copy(T).applyAxisAngle(A, roll).normalize();
    const g = kind === 2 ? [0.95 + r() * 0.2, 0.82 + r() * 0.1, 0.42] : kind === 1 ? [0.92 + r() * 0.15, 0.95, 0.6 + r() * 0.1] : [0.7 + r() * 0.3, 0.8 + r() * 0.25, 0.62 + r() * 0.2];
    const k = lod ? 1 + (c % 4) : r() < 0.2 ? 0 : 1 + Math.floor(r() * 4);
    card(k, at, A, B, len * (k === 0 ? 0.75 : 1), k === 0 ? g.map((c) => c * 0.62) : g, out);   // (the set's spray is a bright lime: toned to the atlas sprays)
  }
  if (kind !== 2) for (let c = 0; c < (lod ? 1 : 3); c++) {   // the tip: a plume arching over
    const a2 = r() * TAU, droop = 0.9 + r() * 0.5; at.set(0, 0.985, 0);
    A.set(Math.cos(a2) * Math.cos(droop), -Math.sin(droop), Math.sin(a2) * Math.cos(droop)).normalize(); B.set(-Math.sin(a2), 0, Math.cos(a2)).applyAxisAngle(A, (r() - 0.5));
    card(1 + Math.floor(r() * 4), at, A, B, lod ? 0.16 : 0.12, [0.8, 0.95, 0.7], out);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.UV, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.C, 3)); g.setIndex(out.I); g.computeBoundingSphere();
  return g;
}
// leaf litter: a few sprays lying flat (unit size), dry
function litterGeo(seed) {
  const r = rng(seed), out = { P: [], UV: [], N: [], C: [], I: [] }, at = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
  for (let c = 0; c < 9; c++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 0.5; at.set(Math.cos(a) * d, 0.004 * c, Math.sin(a) * d);
    const b = r() * TAU; A.set(Math.cos(b), 0, Math.sin(b)); B.set(-Math.sin(b), 0, Math.cos(b));
    const t = r(), col = t < 0.6 ? [1.1 + r() * 0.2, 0.86 + r() * 0.1, 0.45 + r() * 0.1] : t < 0.85 ? [0.85, 0.72, 0.42] : [0.75, 0.85, 0.55];
    card(1 + Math.floor(r() * 4), at, A, B, 0.35 + r() * 0.25, col, out);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.UV, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.C, 3)); g.setIndex(out.I); g.computeBoundingSphere();
  return g;
}
function leafGeo() {   // one leaf, 1 m long (scaled down), pivot at its middle
  const [x0, y0, x1, y1] = LEAF_UV, w = (x1 - x0) / (y1 - y0), g = new THREE.PlaneGeometry(w, 1), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + (x1 - x0) * uv.getX(i)) / AW, 1 - (y1 - (y1 - y0) * uv.getY(i)) / AH);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(uv.count * 3).fill(1), 3));   // (the leaf material takes vertex colours)
  return g;
}

// a set: instanced meshes over one list of matrices, each showing the instances in its distance band [d0, d1) round the camera
function makeSet(level, name, list, bands) {
  const n = list.length, mats = new Float32Array(n * 16), pos = new Float32Array(n * 3), cols = new Float32Array(n * 3), M = new THREE.Matrix4();
  list.forEach((it, i) => { it.m.toArray(mats, i * 16); pos.set([it.x, it.y, it.z], i * 3); cols.set(it.c || [1, 1, 1], i * 3); });
  const meshes = bands.map(([geo, mat, d0, d1, cast]) => { const im = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); im.count = 0; im.frustumCulled = false; im.castShadow = !!cast; im.receiveShadow = true; im.name = name; im.userData.noProbe = true; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3); level.root.add(im); return { im, d0: d0 * d0, d1: d1 * d1 }; });
  void M;
  return { n, mats, pos, cols, meshes, hidden: new Uint8Array(n) };
}
function sortSet(st, cam) {
  for (const b of st.meshes) {
    const A = b.im.instanceMatrix.array, C = b.im.instanceColor.array; let k = 0;
    for (let i = 0; i < st.n; i++) {
      if (st.hidden[i]) continue; const dx = st.pos[i * 3] - cam.x, dz = st.pos[i * 3 + 2] - cam.z, d2 = dx * dx + dz * dz;
      if (d2 < b.d0 || d2 >= b.d1) continue;
      A.set(st.mats.subarray(i * 16, i * 16 + 16), k * 16); C[k * 3] = st.cols[i * 3]; C[k * 3 + 1] = st.cols[i * 3 + 1]; C[k * 3 + 2] = st.cols[i * 3 + 2]; k++;
    }
    b.im.count = k; b.im.instanceMatrix.needsUpdate = true; b.im.instanceColor.needsUpdate = true;
  }
}

// groves: [{ x, y, z, r? }] (y: the ground at the middle). o.ground(x, z, y) -> { y, ny } | null (vegGround.drop), o.okAt(x, z)
// -> false where no culm may stand (the barriers, an overhang, the road), o.roadDist(x, z, lim), o.reach: culms nearer the road
// than this are breakable
export async function karstBamboo(level, groves, { far = 520, near = 110, seed = 7171, ground = null, okAt = null, roadDist = null, reach = 24, density = 1 } = {}) {
  if (!groves.length) return 0;
  const LK = (level.q && level.q.lodK) || 1, nearD = near * LK;
  const mCulm = new THREE.MeshStandardMaterial({ map: tex('karst_bamboo_culm.jpg'), normalMap: tex('karst_bamboo_culm_nrm.jpg', false), vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.55 }); mCulm.name = 'karst:bamboo-culm';
  mCulm.normalScale.set(0.6, 0.6);
  const crownT = tex('karst_bamboo_crown.png'); crownT.wrapS = crownT.wrapT = THREE.ClampToEdgeWrapping;
  const mLeaf = new THREE.MeshStandardMaterial({ map: crownT, color: 0x8c9c7c, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.35 }); mLeaf.name = 'karst:bamboo-leaf';
  const mLitter = new THREE.MeshStandardMaterial({ map: crownT, alphaTest: 0.4, vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.15, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); mLitter.name = 'karst:bamboo-litter';
  const NCV = 4, NKV = 6;
  const culmN = [], culmF = culmGeo(4, 2, 18, 0, 5), crownN = [], crownF = [];
  for (let v = 0; v < NCV; v++) culmN.push(culmGeo(7, 7, 16 + v * 2, v < 2 ? 3 : 0, 300 + v));   // variants 0-1 young (sheaths)
  for (let v = 0; v < NKV; v++) { const kind = v < 4 ? 0 : v === 4 ? 1 : 2; crownN.push(crownGeo(500 + v * 13, kind, false)); crownF.push(crownGeo(500 + v * 13, kind, true)); }
  const R = rng(seed), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), AX = new THREE.Vector3();
  const culmL = culmN.map(() => []), crownL = crownN.map(() => []), litL = [], fallenL = [], culms = [];
  const TONE = { young: [0.98, 1.02, 0.84], mature: [0.8, 0.85, 0.76], old: [1.02, 0.96, 0.6], dead: [1.18, 1.0, 0.56] };   // on the scan's green: fresh, grey-green, yellowing, straw
  for (const gv of groves) {
    const top = 9 + R() * 10, rad = (gv.r || 2.6 + R() * 2.2), nc = Math.round((26 + R() * 34) * density * Math.min(1, rad / 3.5 + 0.35));
    let placed = 0;
    for (let k = 0, tries = 0; k < nc && tries < nc * 3; tries++) {
      // spread: denser in the middle, a few strays outside
      const a = R() * TAU, u = R(), d = rad * (u < 0.85 ? Math.sqrt(R()) : 1 + R() * 0.5), x = gv.x + Math.cos(a) * d, z = gv.z + Math.sin(a) * d, e = d / rad;
      if (okAt && !okAt(x, z)) continue;
      const g = ground ? ground(x, z, gv.y) : { y: gv.y, ny: 1 }; if (!g || g.ny < 0.72) continue;
      k++; placed++;
      const age = R(), cls = age < 0.22 ? 'young' : age < 0.8 ? 'mature' : age < 0.93 ? 'old' : 'dead';
      let h = top * (1 - 0.45 * Math.min(1, e) * R()) * (0.62 + R() * 0.38) * (cls === 'young' ? 0.85 : 1);
      const snapped = cls === 'dead' && R() < 0.45; if (snapped) h = 1.5 + R() * 4;   // a dead culm broken off a few metres up
      const r0 = (0.028 + 0.06 * Math.pow(h / 19, 1.1) * (0.7 + R() * 0.5)) * (cls === 'young' ? 0.8 : 1);
      const lean = 0.03 + R() * 0.05 + Math.min(1.2, e) * 0.12, la = a + (R() - 0.5) * 0.9;   // out from the middle
      AX.set(Math.sin(la), 0, -Math.cos(la)); Q.setFromAxisAngle(AX, lean).multiply(Q2.setFromAxisAngle(UP, R() * TAU));
      const tone = TONE[cls].map((c) => c * (0.92 + R() * 0.16)), cv = cls === 'young' ? Math.floor(R() * 2) : 2 + Math.floor(R() * 2);
      const y = g.y - 0.15;
      M.compose(V.set(x, y, z), Q, S.set(r0, h, r0)); const ci = culmL[cv].length; culmL[cv].push({ m: M.clone(), x, y, z, c: tone });
      let kv = -1, ki = -1;
      if (!snapped) { kv = cls === 'dead' ? 5 : cls === 'old' ? (R() < 0.5 ? 4 : Math.floor(R() * 4)) : Math.floor(R() * 4); M.compose(V.set(x, y, z), Q, S.setScalar(h)); ki = crownL[kv].length; crownL[kv].push({ m: M.clone(), x, y, z, c: cls === 'dead' ? [1, 1, 1] : [0.95 + R() * 0.1, 1, 0.95 + R() * 0.1] }); }
      const rd = roadDist ? roadDist(x, z, reach + 2) : 1e9;
      culms.push({ x, y, z, r: r0, h, q: Q.clone(), cv, ci, kv, ki, tone, br: rd < reach });
    }
    if (!placed) continue;
    // the floor: litter over the footprint (each patch on its own ground), a fallen culm or two
    for (let k = 0, nl = Math.round(5 + rad * 2.2); k < nl; k++) {
      const a = R() * TAU, d = Math.sqrt(R()) * rad * 0.95, x = gv.x + Math.cos(a) * d, z = gv.z + Math.sin(a) * d;
      if (okAt && !okAt(x, z)) continue; const g = ground ? ground(x, z, gv.y) : { y: gv.y, ny: 1 }; if (!g || g.ny < 0.85) continue;
      const sc = 0.8 + R() * 0.5; Q.setFromUnitVectors(UP, V.fromArray(g.n || [0, 1, 0]).normalize()).multiply(Q2.setFromAxisAngle(UP, R() * TAU));   // flat on its own ground
      M.compose(V.set(x, g.y + 0.05, z), Q, S.set(sc, 1, sc)); litL.push({ m: M.clone(), x, y: g.y, z, c: [0.9 + R() * 0.15, 0.9, 0.85] });
    }
    for (let k = 0, nf = R() < 0.6 ? 1 + Math.floor(R() * 2) : 0; k < nf; k++) {
      const a = R() * TAU, d = R() * rad, x = gv.x + Math.cos(a) * d, z = gv.z + Math.sin(a) * d, b = R() * TAU, L = 4 + R() * 6;
      const x2 = x + Math.cos(b) * L, z2 = z + Math.sin(b) * L; if (roadDist && Math.min(roadDist(x, z, 21), roadDist(x2, z2, 21)) < 21) continue; if (okAt && (!okAt(x, z) || !okAt(x2, z2))) continue;
      const g1 = ground ? ground(x, z, gv.y) : { y: gv.y }, g2 = ground ? ground(x2, z2, gv.y) : { y: gv.y }; if (!g1 || !g2) continue;
      const r0 = 0.035 + R() * 0.03, dir = V.set(x2 - x, g2.y - g1.y, z2 - z), Lr = dir.length(); dir.normalize();
      Q.setFromUnitVectors(UP, dir); M.compose(new THREE.Vector3(x, g1.y + r0 * 0.6, z), Q, S.set(r0, Lr, r0));
      fallenL.push({ m: M.clone(), x, y: g1.y, z, c: TONE.dead.map((c) => c * (0.85 + R() * 0.2)) });
    }
  }
  if (!culms.length) return 0;
  // ---- the sets
  const FAR = far * Math.min(1, LK + 0.1), sets = [];
  const culmSets = culmL.map((L, v) => (L.length ? makeSet(level, 'karst:bamboo-culm', L, [[culmN[v], mCulm, 0, nearD, false], [culmF, mCulm, nearD, FAR, false]]) : null));   // [kveg2] no shadows from the culms (a grove of thin tubes in every shadow pass)
  const crownSets = crownL.map((L, v) => (L.length ? makeSet(level, 'karst:bamboo-leaf', L, [[crownN[v], mLeaf, 0, nearD, false], [crownF[v], mLeaf, nearD, FAR, false]]) : null));
  const litSet = litL.length ? makeSet(level, 'karst:bamboo-litter', litL, [[litterGeo(7), mLitter, 0, Math.min(140, FAR), false]]) : null;
  const fallSet = fallenL.length ? makeSet(level, 'karst:bamboo-culm', fallenL, [[culmF, mCulm, 0, Math.min(220, FAR), false]]) : null;
  sets.push(...culmSets.filter(Boolean), ...crownSets.filter(Boolean)); if (litSet) sets.push(litSet); if (fallSet) sets.push(fallSet);
  // ---- breaking: the stumps, the shaken leaves, the falling culms
  const brk = culms.filter((c) => c.br), mStump = mCulm;
  const stumpIM = new THREE.InstancedMesh(stumpGeo(), mStump, Math.max(1, brk.length)); stumpIM.count = 0; stumpIM.frustumCulled = false; stumpIM.name = 'karst:bamboo-stump'; stumpIM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, brk.length) * 3), 3); level.root.add(stumpIM);
  const NLF = 240, leafIM = new THREE.InstancedMesh(leafGeo(), mLeaf, NLF); leafIM.count = 0; leafIM.frustumCulled = false; leafIM.name = 'karst:bamboo-shaken'; leafIM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NLF * 3).fill(1), 3); level.root.add(leafIM);
  const falling = [], leaves = [], stumps = [];
  let dirty = false, broke = 0;
  const setCulm = (c, P, q, hLen, hsOff) => {   // the culm (and its crown) from the pivot P along q, hLen long
    const cs = culmSets[c.cv]; M.compose(P, q, S.set(c.r * (1 - hsOff / c.h * 0.45), hLen, c.r * (1 - hsOff / c.h * 0.45))); M.toArray(cs.mats, c.ci * 16); cs.pos.set([P.x, P.y, P.z], c.ci * 3);
    if (c.kv >= 0) { const ks = crownSets[c.kv]; M.compose(P, q, S.setScalar(c.h)).multiply(new THREE.Matrix4().makeTranslation(0, -hsOff / c.h, 0)); M.toArray(ks.mats, c.ki * 16); ks.pos.set([P.x, P.y, P.z], c.ki * 3); }
  };
  const ground0 = (x, z, y) => { const g = ground ? ground(x, z, y + 2) : null; return g ? g.y : y; };
  const onBreak = (o, v, sp, tx, tz) => {
    const c = o.culm; if (c.down) return; c.down = true; broke++;
    const hs = Math.min(c.h * 0.4, 0.3 + Math.random() * 0.45), U0 = new THREE.Vector3(0, 1, 0).applyQuaternion(c.q);
    const P0 = new THREE.Vector3(c.x, c.y + 0.15, c.z).addScaledVector(U0, hs), d = new THREE.Vector3(tx + (Math.random() - 0.5) * 0.5, 0, tz + (Math.random() - 0.5) * 0.5).normalize();
    const axis = new THREE.Vector3().crossVectors(UP, d).normalize(), L = c.h - hs;
    // where the top lands: the angle at which it meets the ground ahead
    const gy = ground0(P0.x + d.x * L * 0.95, P0.z + d.z * L * 0.95, P0.y), cosT = Math.max(-0.35, Math.min(0.4, (gy + 0.3 - P0.y) / L));
    const lean0 = Math.asin(Math.max(-0.5, Math.min(0.5, U0.dot(d))));   // the culm's own lean into the fall
    falling.push({ c, P0, d, axis, L, hs, th: Math.max(0.02, lean0 * 0.2), w: 0.5 + Math.min(1.6, sp * 0.07), to: Math.acos(cosT), set: false, t: 0, gy: ground0(P0.x, P0.z, P0.y), slide: Math.min(1.6, sp * 0.06) });
    // the stump at its foot
    const si = stumps.length; stumps.push(c); M.compose(V.set(c.x, c.y, c.z), c.q, S.set(c.r, hs + 0.15, c.r)); stumpIM.setMatrixAt(si, M); stumpIM.setColorAt(si, COL.setRGB(...c.tone)); stumpIM.count = stumps.length; stumpIM.instanceMatrix.needsUpdate = true; stumpIM.instanceColor.needsUpdate = true;
    // leaves shaken off the crown (and a few from the hit), fluttering down
    const nl = c.kv >= 0 ? 10 + Math.floor(Math.random() * 10) : 3;
    for (let k = 0; k < nl && leaves.length < NLF; k++) {
      const t = k < 3 ? 0.05 + Math.random() * 0.1 : 0.6 + Math.random() * 0.4, h0 = (c.h - hs) * t + hs;
      leaves.push({ p: new THREE.Vector3(c.x, c.y, c.z).addScaledVector(U0, h0).add(V.set((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)), v: new THREE.Vector3(tx * sp * 0.15 + (Math.random() - 0.5) * 2.5, 0.6 + Math.random() * 1.5, tz * sp * 0.15 + (Math.random() - 0.5) * 2.5), sp: (Math.random() - 0.5) * 8, ph: Math.random() * TAU, sc: 0.09 + Math.random() * 0.07, life: 4 + Math.random() * 3, t: 0, col: Math.random() < 0.3 ? [1.2, 1.0, 0.5] : [0.8, 0.95, 0.65] });
    }
    dirty = true;
  };
  for (const c of brk) {
    // [kveg] a breakaway post to the car (impacts.js: speed lost by the hit's speed and the culm's girth, a slight jolt); the
    // fall is ours (o.onBreak)
    const lo = 0.02 + c.r * 0.8, hi = 0.25 + c.r * 9;   // m/s at 0 and at 30 m/s: ~1.5-4 % of the car's speed per culm, about the same share slow
    const o = { x: c.x, z: c.z, r: Math.max(0.05, c.r), breakaway: true, loss: [lo, hi], y0: c.y - 0.5, y1: c.y + c.h, culm: c, onBreak, sound: 'bamboo' };
    level.solids.push(o); c.solid = o;
  }
  const COL = new THREE.Color(), qf = new THREE.Quaternion(), P = new THREE.Vector3(), LQ = new THREE.Quaternion(), LE = new THREE.Euler();
  const step = (dt) => {
    for (let i = falling.length - 1; i >= 0; i--) {
      const F = falling[i]; F.t += dt;
      if (!F.set) { F.w += (1.5 * 9.81 / Math.max(2, F.L)) * Math.sin(Math.max(0.04, F.th)) * dt; F.th += F.w * dt; if (F.th >= F.to) { F.th = F.to; F.w = -F.w * 0.18; F.set = true; } }
      else { F.w += (F.to - F.th) * 40 * dt - F.w * 6 * dt; F.th = Math.min(F.to, F.th + F.w * dt); if (Math.abs(F.w) < 0.03 && F.to - F.th < 0.01) { F.th = F.to; falling.splice(i, 1); } }
      const f = Math.min(1, F.th / F.to);
      P.copy(F.P0).addScaledVector(F.d, F.slide * (1 - Math.exp(-F.t * 4))); P.y += (F.gy + F.c.r - F.P0.y + 0.05) * f * f;   // the broken foot kicked along, dropping to the ground as it goes
      qf.setFromAxisAngle(F.axis, F.th).multiply(F.c.q);
      setCulm(F.c, P, qf, F.L, F.hs);
    }
    for (let i = leaves.length - 1; i >= 0; i--) {
      const l = leaves[i]; l.t += dt; if (l.t > l.life) { leaves.splice(i, 1); continue; }
      l.v.y -= 9.81 * dt; l.v.multiplyScalar(Math.exp(-dt * 3.2)); l.v.x += Math.sin(l.t * 3 + l.ph) * 1.6 * dt; l.v.z += Math.cos(l.t * 2.3 + l.ph) * 1.6 * dt;   // drag: a leaf drifts down at ~1 m/s, swaying
      l.p.addScaledVector(l.v, dt); const gy = l.gy ?? (l.gy = ground0(l.p.x, l.p.z, l.p.y)); if (l.p.y < gy + 0.02) { l.p.y = gy + 0.02; l.v.set(0, 0, 0); }
    }
    let k = 0;
    for (const l of leaves) {
      const fade = Math.min(1, (l.life - l.t) / 0.6), rest = l.v.lengthSq() === 0;
      LQ.setFromEuler(LE.set(rest ? -Math.PI / 2 : Math.sin(l.t * 4 + l.ph) * 1.2, l.ph + l.t * l.sp * (rest ? 0 : 1), Math.cos(l.t * 3 + l.ph) * 0.8));
      M.compose(l.p, LQ, S.setScalar(l.sc * fade)); leafIM.setMatrixAt(k, M); leafIM.setColorAt(k, COL.setRGB(...l.col)); k++;
    }
    leafIM.count = k; if (k) { leafIM.instanceMatrix.needsUpdate = true; leafIM.instanceColor.needsUpdate = true; }
    return falling.length > 0;
  };
  const last = new THREE.Vector3(1e9, 0, 0); let acc = 1;
  const sortAll = (cam) => { for (const st of sets) sortSet(st, cam); last.copy(cam); };
  level.updaters.push((dt, t, cam) => {
    if (!cam) return; acc += dt || 0.016;
    const anim = falling.length || leaves.length ? step(Math.min(0.05, dt || 0.016)) : false;
    if (dirty || anim) { dirty = anim; sortAll(cam.position); acc = 0; return; }
    if (acc < 0.5 && last.distanceToSquared(cam.position) < 400) return; acc = 0; sortAll(cam.position);
  });
  level.kvegReset = () => {   // restart: every culm stands again
    for (const c of brk) if (c.down) { c.down = false; c.solid.down = false; setCulm(c, V.set(c.x, c.y, c.z).clone(), c.q, c.h, 0); }
    falling.length = 0; leaves.length = 0; stumps.length = 0; stumpIM.count = 0; leafIM.count = 0; dirty = true;
  };
  sortAll(new THREE.Vector3(groves[0].x, 0, groves[0].z));
  vegDbg(level, 'bamboo', culms.map((c) => [c.x, c.y, c.z]), 'bamboo');
  level.kvegBamboo = { culms: culms.length, breakable: brk.length, broke: () => broke, list: brk };
  return { groves: groves.length, culms: culms.length, breakable: brk.length, litter: litL.length, fallen: fallenL.length };
}
