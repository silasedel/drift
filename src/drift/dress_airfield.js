// AIRFIELD: an abandoned airfield at golden hour, the second practice pad. [td]
// The whole pad is paved (216 m by 1.7 km): a runway down the middle with faded paint and rubber, a taxiway and an apron on
// the right with three hangars and a control tower behind it, open concrete on the left for the cone layouts.
// Coordinates are (s, t): s along the runway from the start of the track, t metres right of its centre line.
import { looseCone, objectFoot, objectSlices } from './hitbox.js';   // [hitbox]
import { quadCards } from './dress_util.js';   // [polishU]
import { roadWear } from './road_decals.js';   // [polishU]
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';   // [polishU]

export const AIRFIELD = { start: 230, runway: 22.5, taxi: 52, apron: [66, 104], len: 1700 };
const D2R = Math.PI / 180;
/** Knock-about cones as [s, t]. Three layouts in three places: a slalom, a donut ring with a hub, a gate course. */
export const AIRFIELD_CONES = (() => {
  const L = [];
  for (let k = 0; k < 12; k++) L.push([300 + k * 18, -52]);                              // slalom, left of the runway
  for (let k = 0; k < 10; k++) { const a = (18 + k * 36) * D2R; L.push([640 + 19 * Math.cos(a), -66 + 19 * Math.sin(a)]); }   // donut ring
  L.push([640, -66], [640.9, -66.6], [639.1, -66.6], [640, -65]);                        // its hub
  for (let k = 0; k < 8; k++) { const s = 820 + k * 46, t = -62 + (k % 2 ? 16 : -16); L.push([s, t - 5], [s, t + 5]); }   // gate course: offset gates 10 m wide
  for (let k = 0; k < 2; k++) for (const a of [0, 90, 180, 270]) L.push([420 + k * 60 + 1.2 * Math.cos(a * D2R), 84 + 1.2 * Math.sin(a * D2R)]);   // figure-eight markers on the apron
  return L;
})();

const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export async function dressAirfield(level, A) {
  const { track: tr, road, def } = level, solids = level.solids, F = AIRFIELD, s0 = tr.s0, sEnd = tr.s1;
  const P = (s, t) => { const h = tr.heading(s); return { x: tr.x(s) - Math.cos(h) * t, z: tr.z(s) + Math.sin(h) * t, h, y: tr.y(s) }; };
  // ---- paint and rubber: flat quads a centimetre above the concrete, three meshes (white, yellow, rubber)
  const mk = () => ({ pos: [], idx: [] }), white = mk(), yellow = mk(), rubber = mk();
  const quad = (M, s, t, ls, lt, up = 0.012) => { const a = M.pos.length / 3; for (const [ds, dt] of [[-ls / 2, -lt / 2], [ls / 2, -lt / 2], [ls / 2, lt / 2], [-ls / 2, lt / 2]]) { const p = P(s + ds, t + dt); M.pos.push(p.x, p.y + up, p.z); } M.idx.push(a, a + 2, a + 1, a, a + 3, a + 2); };
  const a = s0 + 40, b = sEnd - 40, R = F.runway;
  for (let s = a + 110; s < b - 110; s += 60) if (hash(s) > 0.12) quad(white, s, 0, 30, 0.9);                // centre line (some dashes worn away)
  for (let s = a; s < b; s += 40) { quad(white, s + 20, -R + 0.6, 40 - (hash(s + 1) < 0.2 ? 14 : 0), 0.9); quad(white, s + 20, R - 0.6, 40 - (hash(s + 2) < 0.2 ? 14 : 0), 0.9); }   // edge lines
  for (const [s, dir] of [[a + 20, 1], [b - 20, -1]]) {
    for (let k = -5; k <= 5; k++) if (k) quad(white, s, k * 3.6 - Math.sign(k) * 0.4, 30, 1.8);              // threshold bars
    for (const t of [-9, 9]) { quad(white, s + dir * 150, t, 45, 6); for (const d of [75, 225, 300]) for (const o of [-1.8, 0, 1.8]) quad(white, s + dir * d, t + o, 22.5, 1.2); }   // aiming point, touchdown marks
    for (let k = 0; k < 46; k++) { const t = (hash(k * 3.3 + s) - 0.5) * 26, len = 30 + hash(k + s) * 150; quad(rubber, s + dir * (70 + hash(k * 7.7 + s) * 330 + len / 2), t, len, 0.35 + hash(k * 1.9) * 0.5, 0.016); }   // landing rubber
  }
  for (let s = a; s < b; s += 12) quad(yellow, s + 6, F.taxi, 12, 0.3);                                       // taxiway centre line
  for (const s of [a + 60, (a + b) / 2, b - 60]) for (let t = R + 2; t < F.taxi; t += 6) quad(yellow, s, t + 3, 0.3, 6);   // connectors to the runway
  for (let s = a; s < b; s += 12) quad(yellow, s + 6, F.apron[0], 12, 0.15);                                   // apron edge
  for (let k = 0; k < 14; k++) { const s = 380 + hash(k) * 700, t = -100 + hash(k + 20) * 60, len = 14 + hash(k + 40) * 30; quad(rubber, s, t, len, 0.3, 0.016); quad(rubber, s, t + 1.55, len, 0.3, 0.016); }   // old skid pairs on the practice side
  const build = (M, mat, name) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setIndex(M.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 1; m.name = name; level.root.add(m); };
  const paint = (hex, op) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  build(white, paint(0xbdbab0, 0.62), 'airfield:white'); build(yellow, paint(0xb8962a, 0.6), 'airfield:yellow');
  build(rubber, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }), 'airfield:rubber');
  // runway numbers
  if (typeof document !== 'undefined') for (const [s, txt, flip] of [[a + 60, '09', 0], [b - 60, '27', 1]]) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#c8c5ba'; g.font = '900 210px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 138);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const p = P(s, 0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.6, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.set(-Math.PI / 2, 0, -p.h + (flip ? 0 : Math.PI)); m.position.set(p.x, p.y + 0.013, p.z); m.renderOrder = 1; level.root.add(m);
  }

  // ---- hangars behind the apron (scanned models from the library), solid
  const edge = tr.val('rw', s0 + 400);                                                                        // the paved edge
  const place = async (name, s, t, yaw, sc = 1, foot = null) => {   // [polishU] foot: [hx, hz] of the part that stands on the ground (default: the model's bounds)
    const B = A && (await A.loadProp(name).catch(() => null)); if (!B) return null;
    const p = P(s, t), m = B.scene.clone(true); m.position.set(p.x, p.y - 0.05, p.z); m.rotation.y = p.h + yaw; m.scale.setScalar(sc);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); level.root.add(m);
    // [fit] the walls where a car meets them (its eaves, vents and slab stand up to 2.6 m further out than they do)
    const F = (!foot && objectFoot(B.scene)) || { cx: 0, cz: 0, hx: foot ? foot[0] / sc : 1, hz: foot ? foot[1] / sc : 1 }, c = Math.cos(p.h + yaw), sn = Math.sin(p.h + yaw);
    solids.push({ x: p.x + (F.cx * c + F.cz * sn) * sc, z: p.z + (-F.cx * sn + F.cz * c) * sc, hx: F.hx * sc, hz: F.hz * sc, yaw: p.h + yaw }); return m;
  };
  await place('hangar_barrel', 380, edge + 22, Math.PI / 2); await place('hangar_barrel', 430, edge + 22, Math.PI / 2); await place('hangar_arched', 560, edge + 34, Math.PI / 2);
  await place('hangar_barrel', 700, edge + 22, Math.PI / 2);
  for (const [n, s, t, y] of [['fuel_tank', 480, edge + 8, 0], ['fuel_tank', 487, edge + 8, 0], ['container_a', 640, edge + 9, 0.2], ['container_b', 652, edge + 10, -0.1], ['barrel', 474, edge + 5, 0], ['barrel', 475.2, edge + 5.4, 1], ['pallet_stack', 630, edge + 6, 0.4], ['generator', 745, edge + 8, 0]]) await place(n, s, t, y);

  const boxes = [], box = (x, y, z, sx, sy, sz, yaw, hex) => boxes.push([x, y, z, sx, sy, sz, yaw, hex]);
  await parkedAircraft(level, A, P, box);

  // ---- [polishU] the control tower is the library's concrete-shaft tower with its glass cab and gallery (was a stack of boxes),
  // 24 m to the cab roof; solid where its shaft stands. Its cab glass catches the low sun.
  { const T = await place('af_tower', 300, edge + 18, Math.PI / 2 + 0.2, 1, [1.95, 1.95]);   // the 3.9 m shaft (the cab and gallery overhang above a car)
    if (T) {   // the shaft's real plan (sliced from the model at 0-2 m): a 3.86 m square whose two x faces are recessed 0.5 m over their middle 2.92 m
      const q = level.solids.pop(), a = q.yaw, sa = Math.sin(a), ca = Math.cos(a);
      level.solids.push({ x: q.x, z: q.z, hx: 1.43, hz: 1.93, yaw: a });
      for (const dx of [-1.68, 1.68]) for (const dz of [-1.695, 1.695]) level.solids.push({ x: q.x + dx * ca + dz * sa, z: q.z - dx * sa + dz * ca, hx: 0.25, hz: 0.235, yaw: a });   // the four corner piers either side of the recesses
    }
    if (!T) { const p = P(300, edge + 18), y = p.y;   // (the model missing: the old box tower)
      box(p.x, y + 9, p.z, 7, 18, 7, p.h, 0xb9b2a2); box(p.x, y + 18.3, p.z, 9.4, 0.6, 9.4, p.h, 0x8c8678); box(p.x, y + 20.2, p.z, 8.2, 3.2, 8.2, p.h, 0x2c3a40); box(p.x, y + 22.1, p.z, 9.8, 0.5, 9.8, p.h, 0x8c8678);
      solids.push({ x: p.x, z: p.z, hx: 3.5, hz: 3.5, yaw: p.h }); } }
  // ---- [polishU] runway lights: the old elevated stubs (bare 30 cm cubes) become flush inset fittings (a steel ring round a
  // lens a couple of cm proud of the concrete, run over by tires), edge lights every 60 m, and blue taxiway edge lights;
  // one merged mesh per material.
  { const ring = [], lensW = [], lensB = [], rimGeo = new THREE.CylinderGeometry(0.2, 0.23, 0.035, 14), lensGeo = new THREE.SphereGeometry(0.11, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.32, 1);
    const at = (G, s, t, y = 0) => { const p = P(s, t), g = G.clone(); g.rotateY(p.h); g.translate(p.x, p.y + y, p.z); return g; };
    for (let s = a; s < b; s += 60) for (const t of [-R - 1.2, R + 1.2]) { ring.push(at(rimGeo, s, t, 0.012)); lensW.push(at(lensGeo, s, t, 0.028)); }
    for (let s = a + 30; s < b; s += 60) for (const t of [F.taxi - 11, F.taxi + 11]) { ring.push(at(rimGeo, s, t, 0.012)); lensB.push(at(lensGeo, s, t, 0.028)); }
    for (const [L, mat, name] of [[ring, new THREE.MeshStandardMaterial({ color: 0x8c8a84, roughness: 0.45, metalness: 0.85 }), 'airfield:lightrings'],
      [lensW, new THREE.MeshStandardMaterial({ color: 0xfff2d8, roughness: 0.08, metalness: 0, emissive: 0x2a2418, envMapIntensity: 1.6 }), 'airfield:lens'],
      [lensB, new THREE.MeshStandardMaterial({ color: 0x3058c8, roughness: 0.08, metalness: 0, emissive: 0x061030, envMapIntensity: 1.6 }), 'airfield:lensblue']]) {
      if (!L.length) continue; const m = new THREE.Mesh(mergeGeometries(L), mat); m.name = name; m.receiveShadow = true; m.frustumCulled = false; level.root.add(m); } }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.1 }), boxes.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  boxes.forEach((bx, i) => { M.compose(v.set(bx[0], bx[1], bx[2]), q.setFromAxisAngle(up, bx[6]), sc.set(bx[3], bx[4], bx[5])); im.setMatrixAt(i, M); im.setColorAt(i, col.set(bx[7])); });
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'airfield:boxes'; level.root.add(im);
  await airfieldAge(level, A, P, { a, b, R, edge, taxi: F.taxi });   // [polishU]
  level.airfieldStats = { paintQuads: (white.idx.length + yellow.idx.length + rubber.idx.length) / 6, boxes: boxes.length, cones: AIRFIELD_CONES.length };
}

// [new2] The apron is no longer empty: the user's business jets and a light plane parked on the concrete in front of the
// hangars at real size (Phenom 300 with its airstair down and a catering truck beside it, an Eclipse 550, two high-wing
// singles tied down), with chocks at the wheels, cones at the wingtips and nose, a train of baggage dollies. Near / far
// meshes through THREE.LOD (far ~25-40 %). Placed clear of the figure-eight markers (s 420-480, t 84) and the cone layouts.
// Wheel / tie-down points are in each model's own frame (nose +Z, x across the span).
const PARK = [
  // name, s, t, yaw (PI/2 = nose toward the runway), wheels [[x, z]], tie-downs [[x, y, z]] (wing / tail rings)
  { name: 'jet_phenom', s: 560, t: 94, yaw: Math.PI / 2 + 0.06, wheels: [[-1.45, -0.35], [1.45, -0.35], [0, 6.4]], cones: [[-8.4, -0.8], [8.4, -0.8], [0, 9.2], [0, -8.9]] },
  { name: 'jet_eclipse', s: 378, t: 98, yaw: Math.PI / 2 - 0.22, wheels: [[-1.55, 0.2], [1.55, 0.2], [0, 3.9]], cones: [[-6.4, 0.4], [6.4, 0.4], [0, 6.2]] },
  { name: 'plane_light', s: 694, t: 99, yaw: Math.PI / 2, wheels: [[-1.25, 1.1], [1.25, 1.1], [0, 3.6]], ties: [[-4.2, 2.45, 1.45], [4.2, 2.45, 1.45], [0, 0.85, -4.1]] },
  { name: 'plane_light', s: 712, t: 100, yaw: Math.PI / 2 + 0.1, wheels: [[-1.25, 1.1], [1.25, 1.1], [0, 3.6]], ties: [[-4.2, 2.45, 1.45], [4.2, 2.45, 1.45], [0, 0.85, -4.1]] },
];
async function parkedAircraft(level, A, P, box) {
  if (!A || !A.propInfo || !A.propInfo('jet_phenom')) return;
  const solids = level.solids, up = new THREE.Vector3(0, 1, 0), stats = { aircraft: 0, gse: 0, cones: 0, chocks: 0, ties: 0 };
  const lodOf = async (name, far = 140) => {
    const B = await A.loadProp(name).catch(() => null); if (!B) return null;
    const info = A.propInfo(name), L = new THREE.LOD(); L.addLevel(B.scene.clone(true), 0);
    if (info && info.lod) { const F = await A.loadProp(info.lod).catch(() => null); if (F) L.addLevel(F.scene.clone(true), far); }
    L.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return { L, info };
  };
  const put = (obj, s, t, yaw, ox = 0, oz = 0) => {   // obj at (s, t) turned by yaw, offset (ox, oz) in its own frame
    const p = P(s, t), a = p.h + yaw, c = Math.cos(a), sn = Math.sin(a);
    const x = p.x + ox * c + oz * sn, z = p.z - ox * sn + oz * c; obj.position.set(x, P(s, t).y, z); obj.rotation.y = a; level.root.add(obj); return { x, z, a };
  };
  const local = (s, t, yaw, ox, oz) => { const p = P(s, t), a = p.h + yaw, c = Math.cos(a), sn = Math.sin(a); return { x: p.x + ox * c + oz * sn, z: p.z - ox * sn + oz * c, y: p.y, a }; };
  const cone = (await A.loadProp('cone').catch(() => null)), coneParts = await A.loadPropMeshes('cone').catch(() => []), ropes = [];
  for (const k of PARK) {
    const r = await lodOf(k.name); if (!r) continue;
    const at = put(r.L, k.s, k.t, k.yaw); stats.aircraft++;
    const [sx, , sz] = r.info.size;
    // collision: the fuselage (a long box) and the wing (a thin wide box at its own station)
    // [fit] both measured where a car (1.3 m tall) meets them: the fuselage in lengths as wide as it is there, the wing only if it
    // hangs lower than that (a car passes under a high wing; it used to be a wall 1.5 m below it)
    { const Q = objectSlices(r.L.levels[0].object, [0.45, 0.8, 1.15]), bins = new Map(), W = { x: 0, z0: 1e9, z1: -1e9 }, D = 1.2;
      for (let i = 0; i < Q.length; i += 3) { const x = Math.abs(Q[i]), z = Q[i + 2]; if (x < 1.7) { const b = Math.floor(z / D), o = bins.get(b) || bins.set(b, { z0: 1e9, z1: -1e9, x: 0 }).get(b); o.x = Math.max(o.x, x); o.z0 = Math.min(o.z0, z); o.z1 = Math.max(o.z1, z); } else if (Math.abs(z) < sz * 0.3) { W.x = Math.max(W.x, x); W.z0 = Math.min(W.z0, z); W.z1 = Math.max(W.z1, z); } }
      const add = (hx, z0, z1) => { const q = local(k.s, k.t, k.yaw, 0, (z0 + z1) / 2); solids.push({ x: q.x, z: q.z, hx, hz: Math.max(0.1, (z1 - z0) / 2), yaw: q.a }); };
      let run = null; for (const b of [...bins.keys()].sort((a, c) => a - c)) { const o = bins.get(b); if (run && b === run.b + 1 && Math.abs(run.x - o.x) < 0.3) { run.x = Math.max(run.x, o.x); run.z1 = o.z1; run.b = b; continue; } if (run) add(run.x, run.z0, run.z1); run = { ...o, b }; } if (run) add(run.x, run.z0, run.z1);
      if (W.x > 2.2) add(W.x, W.z0, W.z1); }
    for (const [wx, wz] of k.wheels) for (const d of [-0.42, 0.42]) {   // a chock fore and aft of each wheel
      const q = local(k.s, k.t, k.yaw, wx, wz + d); box(q.x, q.y + 0.09, q.z, 0.32, 0.18, 0.16, q.a, 0xd8a21c); stats.chocks++;
    }
    for (const [cx, cz] of k.cones || []) if (cone) { const q = local(k.s, k.t, k.yaw, cx, cz); if (coneParts.length && looseCone(level, coneParts, q.x, q.y, q.z, q.a, 1)) { stats.cones++; continue; } const m = cone.scene.clone(true); m.position.set(q.x, q.y, q.z); m.rotation.y = q.a; level.root.add(m); stats.cones++; }   // [hitbox] a loose cone the car can knock away
    for (const [tx, ty, tz] of k.ties || []) {   // tie-down: a rope from the ring under the wing / tail to a ground anchor just outboard
      const hi = local(k.s, k.t, k.yaw, tx, tz), lo = local(k.s, k.t, k.yaw, tx * 1.06, tz - 0.25);
      ropes.push([hi.x, hi.y + ty, hi.z, lo.x, lo.y + 0.04, lo.z]); box(lo.x, lo.y + 0.03, lo.z, 0.22, 0.06, 0.22, lo.a, 0x3c3c3a); stats.ties++;
    }
  }
  // ground equipment: the catering truck drawn up beside the Phenom's door, a baggage-dolly train behind it
  const gse = async (name, s, t, yaw, solid = true) => {
    const B = await A.loadProp(name).catch(() => null); if (!B) return;
    const m = B.scene.clone(true); m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const at = put(m, s, t, yaw); stats.gse++;
    if (solid) { const F = objectFoot(B.scene, [0.4, 0.7, 1.1]) || { cx: 0, cz: 0, hx: B.size.x / 2, hz: B.size.z / 2 }, c = Math.cos(at.a), sn = Math.sin(at.a); solids.push({ x: at.x + F.cx * c + F.cz * sn, z: at.z - F.cx * sn + F.cz * c, hx: F.hx, hz: F.hz, yaw: at.a }); }   // [fit]
  };
  await gse('gse_catering', 572.5, 93, Math.PI / 2 + 0.06);
  for (let k = 0; k < 3; k++) await gse('gse_bagcart', 590 + k * 4.9, 101.5, Math.PI * 0.0 + 0.04 * k);
  await gse('gse_bagcart', 607, 97.5, 0.5);
  if (ropes.length) {   // ropes: one instanced cylinder, each instance stretched and turned from its ring to its anchor
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xc9b47a, roughness: 0.9 }), ropes.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), d = new THREE.Vector3(), sc = new THREE.Vector3();
    ropes.forEach((r, i) => { d.set(r[3] - r[0], r[4] - r[1], r[5] - r[2]); const len = d.length(); q.setFromUnitVectors(up, d.normalize()); M.compose(v.set(r[0], r[1], r[2]), q, sc.set(1, len, 1)); im.setMatrixAt(i, M); });
    im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; im.name = 'airfield:tiedowns'; level.root.add(im);
  }
  level.airfieldPark = stats;
}

// [polishU] Years of disuse on the pad: weeds and dry grass in the joints and cracks (thick along the pad's edge, where the
// field creeps onto the concrete, in tufts along the runway edge lines and scattered clumps out on the practice side), a
// crumbled, dusty band at the edge, asphalt repairs cut into the slabs and sealed cracks (road_decals.js), and a windsock on
// its mast in the grass beside the runway. Weeds are soft (no collision); the windsock mast is solid.
async function airfieldAge(level, A, P, o) {
  const stats = {};
  try { stats.wear = await roadWear(level, A, { s0: o.a - 30, s1: o.b + 30, edge: true, patches: 46, patchScale: 2.4, snakes: 420, snakeLen: [4, 26], tMax: 78, patchColor: 0x8a8682, edgeColor: 0xcdbfa2, seed: 21 }); } catch (e) { console.warn('[polishU] airfield wear failed', e); }
  const tex = A && A.loadGrassCards ? await A.loadGrassCards() : null, C = A && A.GRASS_CARDS;
  if (tex && C) {
    const cards = [C.weed_a, C.weed_b, C.weed_c, C.weed_d, C.strip_a, C.strip_b, C.strip_c, C.clump_a, C.clump_b], list = [];
    let k = 0; const rnd = () => hash(++k * 0.7311 + 0.13);
    const tuft = (s, t, scale, n = 3) => {
      const p = P(s, t);
      for (let i = 0; i < n; i++) {
        const c = cards[Math.floor(rnd() * cards.length)], h = c.height * scale * (0.7 + rnd() * 0.6), w = h * c.aspect, ang = rnd() * Math.PI, ox = (rnd() - 0.5) * 0.4 * scale, oz = (rnd() - 0.5) * 0.4 * scale;
        const dx = Math.cos(ang) * w / 2, dz = Math.sin(ang) * w / 2, lx = (rnd() - 0.5) * 0.3 * h, lz = (rnd() - 0.5) * 0.3 * h, x = p.x + ox, z = p.z + oz, y = p.y + 0.005;
        list.push({ a: [x - dx, y - 0.02, z - dz], b: [x + dx, y - 0.02, z + dz], c: [x + dx + lx, y + h, z + dz + lz], d: [x - dx + lx, y + h, z - dz + lz], uv: c.uv, nb: [0, 0.8, 0], nt: [0, 1, 0] });
      }
    };
    const E = o.edge;
    for (let s = o.a - 40; s < o.b + 40; s += 0.9) for (const sd of [-1, 1]) {   // the edge: the field growing in over the last metre or two
      const n = hash(Math.floor(s / 9) * 1.7 + sd), d = 0.2 + rnd() * (0.6 + 1.6 * n);
      if (rnd() < 0.85) tuft(s, sd * (E - d), 0.8 + 0.9 * n * (1 - d / 2.4), 2 + Math.floor(rnd() * 2));
    }
    for (let s = o.a; s < o.b; s += 3.1) for (const t of [-o.R - 0.4, o.R + 0.4, o.taxi - 11.5, o.taxi + 11.5]) if (hash(s * 0.37 + t) < 0.3) tuft(s + rnd() * 2, t + (rnd() - 0.5) * 0.3, 0.6 + rnd() * 0.5, 2);   // along the edge lines
    for (let c = 0; c < 110; c++) {   // loose clumps in old cracks out on the practice side
      const s = o.a + rnd() * (o.b - o.a), t = -o.R - 6 - rnd() * (E - o.R - 8);
      for (let i = 0, m = 2 + Math.floor(rnd() * 5); i < m; i++) tuft(s + (rnd() - 0.5) * 2.2, t + (rnd() - 0.5) * 1.4, 0.4 + rnd() * 0.45, 2);
    }
    const geo = quadCards(list), mat = new THREE.MeshStandardMaterial({ map: tex, color: 0xd8c89a, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
    const m = new THREE.Mesh(geo, mat); m.name = 'airfield:weeds'; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; level.root.add(m); stats.weeds = list.length;
  }
  // windsock: a 6 m galvanised mast in the grass left of the runway, a hoop and a striped sock drooping in the light air
  { const p = P(o.a + 760, -(o.edge + 16)), g = [], mats = [];
    const mast = new THREE.CylinderGeometry(0.055, 0.075, 6, 8).translate(0, 3, 0), base = new THREE.CylinderGeometry(0.42, 0.46, 0.08, 10).translate(0, 0.04, 0), hoop = new THREE.TorusGeometry(0.32, 0.018, 5, 16).rotateY(Math.PI / 2).translate(0.15, 5.8, 0);
    const metal = mergeGeometriesLocal([mast, base, hoop]);
    const sock = new THREE.CylinderGeometry(0.3, 0.13, 3.2, 14, 5, true).rotateZ(Math.PI / 2).translate(1.75, 0, 0), sp = sock.attributes.position, col = [];
    for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), f = (x - 0.15) / 3.2; sp.setY(i, sp.getY(i) - f * f * 1.1 + 5.8); const band = Math.min(4, Math.floor(f * 5)); const c = band % 2 ? [0.92, 0.9, 0.86] : [0.95, 0.36, 0.08]; col.push(...c); }
    sock.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); sock.computeVertexNormals();
    for (const [G, M] of [[metal, new THREE.MeshStandardMaterial({ color: 0xa8aaa8, roughness: 0.4, metalness: 0.9 })], [sock, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })]]) {
      const m = new THREE.Mesh(G, M); m.position.set(p.x, p.y, p.z); m.rotation.y = p.h + 2.3; m.castShadow = true; m.receiveShadow = true; m.name = 'airfield:windsock'; level.root.add(m);
    }
    level.solids.push({ x: p.x, z: p.z, r: 0.11 }); stats.windsock = 1;   // the mast (its footing is flush with the grass)
  }
  level.airfieldAge = stats;
}
function mergeGeometriesLocal(list) { return mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))); }
