// [career] Visible parts on a car model: ride height, rear wing (ducktail / GT / swan neck), front lip, side skirts, rear
// diffuser, rim finish and exhaust tips. dressCar(model, car, looks) is idempotent: it removes what it added last time and
// fits the new set. Everything is fitted to the car's own body: the body's vertices are scanned once per car (deck height
// along the trunk, the front bumper's face and bottom edge, the sills, the rear bumper's bottom, the gap over each tire)
// and the parts are shaped to those contours, so a wing sits on the deck and a lip follows the bumper.
// looks (career.js looks()): { drop: m, wing: 'duck'|'gt'|'swan', lip, skirts, diffuser, rim: [hex, metalness, roughness], tip: 'ti'|'black'|'big' }
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// [career] wheel models (public/drift/parts): the Southline "Rim 1" five-spoke (dev/rim_export.py: subdivision 1, 12.4k
// tris, axle along glTF Z, 1.79 m across x 0.758 m deep in its own units). Loaded on first use; dressCar fits it into each wheel.
const RIM_MODELS = { '5spoke': { file: 'rim_5spoke.glb', dia: 1.7895, depth: 0.7579 } };
const RIM_GEO = {}, RIM_P = {};
const PARTS_BASE = ((import.meta.env && import.meta.env.BASE_URL) || './') + 'drift/parts/';
export function loadRim(kind) {
  const M = RIM_MODELS[kind]; if (!M) return Promise.resolve(null);
  if (RIM_GEO[kind]) return Promise.resolve(RIM_GEO[kind]);
  return RIM_P[kind] || (RIM_P[kind] = new GLTFLoader().loadAsync(PARTS_BASE + M.file).then((g) => {
    let geo = null; g.scene.traverse((o) => { if (o.isMesh && !geo) { geo = o.geometry; o.updateWorldMatrix(true, false); geo.applyMatrix4(o.matrixWorld); } });
    if (geo) { geo.rotateY(Math.PI / 2); geo.computeBoundingBox(); }   // axle +Z (Blender's Y) -> +X (the car's axle); the spokes sit toward its -Z face
    return (RIM_GEO[kind] = geo);
  }).catch((e) => { console.warn('[career] rim', e); return null; }));
}
export const rimReady = (kind) => !kind || !!RIM_GEO[kind];

export const FIT = new Map();   // car id -> body contours (the GLB is the same for every instance of a car)
const EXCL = /interior|under|engine|glass|driver|lens|lamp|plate|caster|mirror/i;
// only the body's outer skin counts (paint, bumpers, trim): exhaust pipes, mufflers, tow hooks and the floor pan never do
const SKIN = /^(paint|paint2|plastic|carbon|coloured|textured|grille)$/;
const skin = (o) => [].concat(o.material || []).some((m) => m && SKIN.test((m.userData && m.userData.role) || String(m.name || '').split(':')[0]));
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _v = new THREE.Vector3();
const NB = 24;           // bins across the width

function scan(model, car) {
  const key = car.id; if (FIT.has(key)) return FIT.get(key);
  const d = car.dims || {}, W = d.width || 1.8, front = d.front ?? -(d.length || 4.5) / 2, rear = d.rear ?? (d.length || 4.5) / 2;
  const body = model.body || model.root; model.root.updateMatrixWorld(true); _inv.copy(body.matrixWorld).invert();
  const xb = (x) => Math.max(0, Math.min(NB - 1, Math.floor((x / W + 0.5) * NB)));
  const fz = new Float32Array(NB).fill(9), fyb = new Float32Array(NB).fill(9);          // front face z (min) and the bumper's bottom (min y) near the front
  const deckN = 16, deck = new Float32Array(NB * deckN).fill(-9);                       // max y over the last 0.8 m, per x bin and z slice
  const rb = new Float32Array(NB).fill(9);                                               // rear bumper bottom
  const sillN = 12, sx = new Float32Array(sillN).fill(0), sy = new Float32Array(sillN).fill(9);   // sill outer |x| and its bottom, between the wheels
  const wz = (car.wheels || []).map((w) => w[2]), zF = Math.min(...(wz.length ? wz : [-1.3])), zR = Math.max(...(wz.length ? wz : [1.3])), r = d.wheelRadius || 0.32;
  const s0 = zF + r + 0.12, s1 = zR - r - 0.12;
  const arch = (car.wheels || []).map(() => 9), ww = d.wheelWidth || 0.24;
  const RN = 40, roof = new Float32Array(RN).fill(-9), L0 = front, LL = rear - front;   // max height along the car within 25 cm of its center line
  body.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || EXCL.test(o.name || '') || !skin(o)) return;
    _m.multiplyMatrices(_inv, o.matrixWorld);
    const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); const x = _v.x, y = _v.y, z = _v.z, b = xb(x);
      if (z < front + 0.28 && y < fyb[b]) fyb[b] = y;
      if (z > rear - 0.8) { const k = Math.min(deckN - 1, Math.floor((z - (rear - 0.8)) / 0.8 * deckN)); if (y > deck[b * deckN + k]) deck[b * deckN + k] = y; }
      if (z > rear - 0.3 && y < rb[b]) rb[b] = y;
      if (Math.abs(x) < 0.25) { const k = Math.max(0, Math.min(RN - 1, Math.floor((z - L0) / LL * RN))); if (y > roof[k]) roof[k] = y; }
      if (z > s0 && z < s1 && y < 0.45) { const k = Math.min(sillN - 1, Math.floor((z - s0) / (s1 - s0) * sillN)); const ax = Math.abs(x); if (ax > sx[k]) sx[k] = ax; }
      (car.wheels || []).forEach((w, j) => { if (Math.abs(z - w[2]) < 0.06 && Math.abs(x) > Math.abs(w[0]) + ww * 0.35 && Math.abs(x) < Math.abs(w[0]) + ww * 0.5 + 0.07 && Math.sign(x) === Math.sign(w[0]) && y > w[1] + r * 0.6 && y < arch[j]) arch[j] = y; });
    }
  });
  // the sills' bottom edge: lowest vertex near the outer sill line
  const sillX = Math.max(...sx.filter((v) => v > 0)) || W / 2 - 0.05;
  body.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || EXCL.test(o.name || '') || !skin(o)) return;
    _m.multiplyMatrices(_inv, o.matrixWorld); const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(_m); { const b = xb(_v.x); if (_v.z < front + 0.28 && _v.y < fyb[b] + 0.1 && _v.z < fz[b]) fz[b] = _v.z; } if (_v.z > s0 && _v.z < s1 && Math.abs(_v.x) > sillX - 0.07) { const k = Math.min(sillN - 1, Math.floor((_v.z - s0) / (s1 - s0) * sillN)); if (_v.y < sy[k]) sy[k] = _v.y; } }
  });
  // the roof: its top, and the trailing edge (the last slice still within 4 cm of the top)
  let rTop = -9, rk = 0; for (let k = 0; k < RN; k++) if (roof[k] > rTop) { rTop = roof[k]; rk = k; }
  let re = rk; while (re < RN - 1 && roof[re + 1] > rTop - 0.04) re++;
  const fit = { W, front, rear, fz, fyb, deck, deckN, rb, sx, sy, sillX, s0, s1, arch, zF, zR, r, roofY: roof[re], roofZ: L0 + (re + 1) / RN * LL, roofTop: rTop, roofTopZ: L0 + (rk + 0.5) / RN * LL, rc: new Map(), roofP: roof, RN, L0, LL };
  FIT.set(key, fit); return fit;
}
const binX = (b, W) => ((b + 0.5) / NB - 0.5) * W;
// piecewise-linear lookup over the bins (bins with no data take their neighbours)
function lerpBins(arr, x, W, bad) {
  const f = (x / W + 0.5) * NB - 0.5, i = Math.max(0, Math.min(NB - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i));
  let a = arr[i], c = arr[i + 1]; if (bad(a)) a = c; if (bad(c)) c = a; return a + (c - a) * t;
}

// ---- materials
let CARBON = null, ALU = null, TIPM = {};
function carbonTex() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, S, S);
  const n = 8, t = S / n;   // 2x2 twill: each tow a short sheen gradient, the weave stepping one tow per row
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const hor = ((x + y) >> 1) % 2 === 0, gr = hor ? g.createLinearGradient(x * t, y * t, x * t, (y + 1) * t) : g.createLinearGradient(x * t, y * t, (x + 1) * t, y * t);
    gr.addColorStop(0, '#16181c'); gr.addColorStop(0.5, hor ? '#3a3e46' : '#2a2d33'); gr.addColorStop(1, '#121317');
    g.fillStyle = gr; g.fillRect(x * t + 0.5, y * t + 0.5, t - 1, t - 1);
  }
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(10, 10); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  return tx;
}
const carbon = () => CARBON || (CARBON = typeof document !== 'undefined' ? new THREE.MeshPhysicalMaterial({ name: 'carbon:mod', map: carbonTex(), color: 0xffffff, metalness: 0.15, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05 }) : new THREE.MeshStandardMaterial({ color: 0x151618 }));
const alu = () => ALU || (ALU = new THREE.MeshPhysicalMaterial({ name: 'metal:mod', color: 0x9a9ea4, metalness: 1, roughness: 0.32 }));
function tipMat(kind) {
  if (TIPM[kind]) return TIPM[kind];
  if (kind === 'ti') {   // heat-tinted titanium: gold at the root, blue then violet toward the end (vertex colors along the pipe)
    return (TIPM.ti = new THREE.MeshPhysicalMaterial({ name: 'tip:ti', vertexColors: true, metalness: 1, roughness: 0.2, clearcoat: 0.3 }));
  }
  if (kind === 'straight') return (TIPM.straight = new THREE.MeshPhysicalMaterial({ name: 'tip:straight', vertexColors: true, metalness: 1, roughness: 0.34 }));   // raw stainless, straw and blue near the end
  if (kind === 'soot') return (TIPM.soot = new THREE.MeshStandardMaterial({ name: 'tip:soot', color: 0x080808, metalness: 0, roughness: 1 }));
  if (kind === 'bore') return (TIPM.bore = new THREE.MeshStandardMaterial({ name: 'tip:bore', color: 0x0d0d0e, metalness: 0.4, roughness: 0.85, side: THREE.BackSide }));   // the sooty inside
  return (TIPM.polished = new THREE.MeshPhysicalMaterial({ name: 'tip:polished', color: 0xe6e8ea, metalness: 1, roughness: 0.1 }));
}
// [modshop] one exhaust tip, built along +z from 0 (its root, inside the bumper) to len (its open end): the outer wall, the
// rolled lip (a double-wall tip) or a plain cut edge (a straight pipe), the dark bore inside and a soot cap deep in it.
// rx / ry: the outer radii (an oval tip when they differ).
function tipMesh(kind, rx, ry, len) {
  const G = new THREE.Group(), seg = 40, wall = kind === 'straight' ? 0.0025 : 0.005;
  const heat = (g, a, b, c) => { const P = g.attributes.position, col = new Float32Array(P.count * 3), k = new THREE.Color();
    for (let i = 0; i < P.count; i++) { const t = Math.max(0, Math.min(1, P.getZ(i) / len)); if (t < 0.55) k.copy(a).lerp(b, t / 0.55); else k.copy(b).lerp(c, (t - 0.55) / 0.45); col.set([k.r, k.g, k.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); };
  const tint = (g) => { if (kind === 'ti') heat(g, new THREE.Color(0xd9b46a), new THREE.Color(0x4a6fd6), new THREE.Color(0x7a4fa8)); else if (kind === 'straight') heat(g, new THREE.Color(0x9ea2a8), new THREE.Color(0xb59a62), new THREE.Color(0x56679a)); };
  const tube = (r, l, open) => { const g = new THREE.CylinderGeometry(r, r, l, seg, 4, open); g.rotateX(Math.PI / 2); g.translate(0, 0, l / 2); return g; };
  const outer = tube(1, len, true); outer.scale(rx, ry, 1); tint(outer);
  G.add(mesh(outer, tipMat(kind), 'mod_tip'));
  const inR = (r) => Math.max(0.01, r - wall);
  const inner = tube(1, len - 0.002, true); inner.scale(inR(rx), inR(ry), 1);
  G.add(mesh(inner, tipMat('bore'), 'mod_tip_bore'));
  // the end: a rolled lip (torus, scaled to the oval) or the flat cut of the pipe wall
  if (kind === 'straight') { const ring = new THREE.RingGeometry(0.999 - wall / Math.max(rx, ry), 1, seg); ring.scale(rx, ry, 1); ring.translate(0, 0, len); tint(ring); G.add(mesh(ring, tipMat(kind), 'mod_tip_lip')); }
  else { const tor = new THREE.TorusGeometry(1 - wall / 2 / Math.max(rx, ry), wall / 2 / Math.max(rx, ry), 8, seg); tor.scale(rx, ry, Math.max(rx, ry)); tor.translate(0, 0, len); tint(tor); G.add(mesh(tor, tipMat(kind), 'mod_tip_lip')); }
  const cap = new THREE.CircleGeometry(1, seg); cap.scale(inR(rx), inR(ry), 1); cap.translate(0, 0, len * 0.35);
  G.add(mesh(cap, tipMat('soot'), 'mod_tip_soot'));
  return G;
}

// ---- part geometry
function airfoil(chord, t = 0.13, camber = 0.05, n = 18) {
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos(i / n * Math.PI)) / 2, yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4), yc = -camber * 4 * x * (1 - x);   // inverted camber: a downforce wing
    up.push(new THREE.Vector2(x * chord, (yc + yt) * chord)); lo.push(new THREE.Vector2(x * chord, (yc - yt) * chord));
  }
  return new THREE.Shape(up.concat(lo.reverse().slice(1)));
}
// a ZY-plane profile extruded across X (span), centered on x = 0
function sideways(shape, span, opt = {}) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: !!opt.bevel, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: opt.seg || 12, steps: opt.steps || 1 });
  g.rotateY(-Math.PI / 2); g.translate(span / 2, 0, 0); return g;   // shape x -> car +z (rearward), shape y -> car y, extrusion -> across the car
}
function plate(shape, th) { const g = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false, curveSegments: 10 }); g.rotateY(-Math.PI / 2); g.translate(th / 2, 0, 0); return g; }
// bend a part's vertices to a height profile across the car (decks and bumpers are crowned)
function conform(g, hOf) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + hOf(P.getX(i))); P.needsUpdate = true; g.computeVertexNormals(); return g; }
const mesh = (g, m, name) => { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = true; o.receiveShadow = true; return o; };

function deckAt(F, x, k) { return lerpBins(Array.from({ length: NB }, (_, b) => F.deck[b * F.deckN + k]), x, F.W, (v) => v < -5); }
// the deck's last solid slice near the tail (where a spoiler sits) and the slice a wing stands on
function deckEdge(F) {
  const c = Array.from({ length: F.deckN }, (_, k) => deckAt(F, 0, k)), top = Math.max(...c.slice(0, F.deckN - 1));
  let k = F.deckN - 1; while (k > 0 && c[k] < top - 0.07) k--;
  return { k, y: c[k], z: F.rear - 0.8 + (k + 0.5) / F.deckN * 0.8 };
}

const deckY = (F, x, z) => deckAt(F, x, Math.max(0, Math.min(F.deckN - 1, Math.floor((z - (F.rear - 0.8)) / 0.8 * F.deckN))));
// a strip of width w along a centerline (ZY plane), as a Shape for plate()
function strip(pts, w) {
  const L = [], R = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
    L.push(new THREE.Vector2(pts[i].x + nx, pts[i].y + ny)); R.push(new THREE.Vector2(pts[i].x - nx, pts[i].y - ny));
  }
  return new THREE.Shape(L.concat(R.reverse()));
}
// ---- [modshop] rear wings v3: modeled like aftermarket parts (structure after the common time-attack / GT patterns, no
// brands): a cambered airfoil main plane with a thick leading edge, a thin trailing edge and a Gurney lip on the pressure
// side; shaped carbon endplates with rounded corners and a cutout, bevelled so they catch light; CNC uprights in satin
// black anodized aluminum with lightening holes, on base plates bolted to the trunk lid (pedestal); swan-neck uprights that
// rise ahead of the wing, arch over it and bolt onto its top through brackets; a dual-element time-attack wing (a flap
// over the main plane's trailing edge, a slot between). The ducktail and the lip spoiler are body-colored and grow out of
// the trunk lid's own curve. Every foot / edge is seated by rays on the real lid (footY); sizes follow the deck's width
// (endplates just inside the body line). About 2-6k triangles a wing.
let SATIN = null, BOLT = null, CNRM = null;
const satin = () => SATIN || (SATIN = new THREE.MeshPhysicalMaterial({ name: 'metal:anodized', color: 0x17181b, metalness: 0.55, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 }));
const boltM = () => BOLT || (BOLT = new THREE.MeshPhysicalMaterial({ name: 'metal:bolt', color: 0xb8bcc2, metalness: 1, roughness: 0.25 }));
// a weave normal map for the carbon (each tow a soft ridge), made once
function carbonNormal() {
  if (CNRM || typeof document === 'undefined') return CNRM;
  const S = 128, n = 8, t = S / n, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const cx = Math.floor(x / t), cy = Math.floor(y / t), hor = ((cx + cy) >> 1) % 2 === 0, u = (x % t) / t - 0.5, v = (y % t) / t - 0.5;
    const nx = hor ? 0 : -Math.sin(u * Math.PI) * 0.55, ny = hor ? -Math.sin(v * Math.PI) * 0.55 : 0, k = (y * S + x) * 4;
    img.data[k] = 128 + nx * 127; img.data[k + 1] = 128 + ny * 127; img.data[k + 2] = 255; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0); CNRM = new THREE.CanvasTexture(c); CNRM.wrapS = CNRM.wrapT = THREE.RepeatWrapping; CNRM.repeat.set(10, 10);
  return CNRM;
}
let WCARB = null;
const wingCarbon = () => { if (WCARB) return WCARB; WCARB = carbon().clone(); WCARB.name = 'carbon:wing'; const n = carbonNormal(); if (n) { WCARB.normalMap = n; WCARB.normalScale = new THREE.Vector2(0.35, 0.35); } return WCARB; };
// box-mapped UVs (meters x 3) so the weave keeps its scale on any part
function boxUV(g, k = 3) {
  const P = g.attributes.position, N = g.attributes.normal || (g.computeVertexNormals(), g.attributes.normal), uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) { const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i)); const [a, b] = ax > ay && ax > az ? [P.getZ(i), P.getY(i)] : ay > az ? [P.getX(i), P.getZ(i)] : [P.getX(i), P.getY(i)]; uv[i * 2] = a * k; uv[i * 2 + 1] = b * k; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// an extruded plate across X with bevelled edges (profile in the car's ZY plane)
function plateB(shape, th, bev = 0.002) { const g = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 8 }); g.rotateY(-Math.PI / 2); g.translate(th / 2, 0, 0); return boxUV(g); }
function rrect(x0, y0, x1, y1, r) { const s = new THREE.Shape(); s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r); s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1); s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0); return s; }
function rpath(x0, y0, x1, y1, r) { const p = new THREE.Path(); p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y1 - r); p.quadraticCurveTo(x1, y1, x1 - r, y1); p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0); return p; }
// the main plane's section: a cambered airfoil (inverted: downforce), the Gurney tab on its trailing edge's top
function wingSection(chord, t, camber, gurney) {
  const N = 22, up = [], lo = [];
  for (let i = 0; i <= N; i++) {
    const x = (1 - Math.cos(i / N * Math.PI)) / 2, yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4), yc = -camber * 4 * x * (1 - x);
    up.push(new THREE.Vector2(x * chord, (yc + yt) * chord)); lo.push(new THREE.Vector2(x * chord, (yc - yt) * chord));
  }
  const te = up[N].y, pts = up.slice(0, N);
  if (gurney) pts.push(new THREE.Vector2(chord - 0.004, te + 0.0015), new THREE.Vector2(chord - 0.004, te + gurney), new THREE.Vector2(chord + 0.001, te + gurney), new THREE.Vector2(chord + 0.001, te - 0.001));
  else pts.push(up[N]);
  return new THREE.Shape(pts.concat(lo.reverse().slice(1)));
}
function blade(chord, span, t, camber, gurney, mat, name) {
  const g = new THREE.ExtrudeGeometry(wingSection(chord, t, camber, gurney), { depth: span, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 12, steps: 1 });
  g.rotateY(-Math.PI / 2); g.translate(span / 2, 0, 0); boxUV(g);
  return mesh(g, mat, name);
}
const bolt = (r = 0.006) => { const g = new THREE.CylinderGeometry(r, r, 0.006, 6); return mesh(g, boltM(), 'mod_wing_bolt'); };
// one wing, full (detail) or light
function wingParts(F, kind, e, span, footY, paintM, detail, hAt, Lmax = 9) {
  const G = new THREE.Group(), CARB = wingCarbon(), AN = satin();
  if (kind === 'street' || kind === 'duck') {
    // body-colored, grown out of the lid: a profile along the car, bent across to the deck's crown and along to its fall
    const duck = kind === 'duck', lift = e.trim ? 0.012 : 0, L = Math.min(duck ? (e.trim ? 0.17 : 0.26) : (e.trim ? 0.08 : 0.1), Lmax), rise = (duck ? 0.062 : 0.026) * Math.min(1, L / (duck ? 0.26 : 0.1) + 0.3), w = span;
    const s = new THREE.Shape(); s.moveTo(-L, -0.004);
    if (duck) { s.bezierCurveTo(-L * 0.55, 0.002, -0.06, rise * 0.55, 0.004, rise); s.lineTo(0.018, rise + 0.004); s.lineTo(0.022, rise - 0.006); s.bezierCurveTo(0.012, rise * 0.4, 0.004, 0.012, -0.004, -0.004); }
    else { s.bezierCurveTo(-L * 0.4, 0.0, -0.02, rise * 0.6, 0.006, rise); s.lineTo(0.016, rise - 0.004); s.bezierCurveTo(0.01, rise * 0.4, 0.002, 0.004, -0.004, -0.004); }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, curveSegments: 10, steps: 24 });
    g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0);
    // seat: each vertex follows the lid under it (x across, z along); the ends taper down into the lid
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), y = P.getY(i), end = Math.min(1, (w / 2 - Math.abs(x)) / 0.09); let d = hAt ? hAt(x, z) : deckY(F, x, e.z + z); if (!(d > e.y - 0.25 && d < e.y + 0.12)) d = e.y; P.setY(i, d - e.y + lift + (y > 0.002 ? y * (0.35 + 0.65 * end) : y)); }   // (a bin the scan left empty: the edge's height)
    P.needsUpdate = true; g.computeVertexNormals(); boxUV(g);
    const m = mesh(g, paintM || CARB, duck ? 'mod_ducktail' : 'mod_lipspoiler'); m.position.set(0, e.y, e.z - 0.005); G.add(m);
    return G;
  }
  const swan = kind === 'swan' || kind === 'twin', twin = kind === 'twin';
  const chord = twin ? 0.29 : swan ? 0.3 : 0.27, rise = twin ? 0.3 : swan ? 0.27 : 0.21, aoa = twin ? 0.1 : 0.12;
  const zW = Math.min(e.z - chord * 0.55, F.rear + 0.04 - chord), yW = e.y + rise;
  // the main plane
  const mp = blade(chord, span, 0.115, 0.065, 0.013, CARB, 'mod_wing_blade'); mp.rotation.x = -aoa; mp.position.set(0, yW, zW); G.add(mp);
  if (twin) { const fl = blade(0.13, span, 0.1, 0.08, 0.008, CARB, 'mod_wing_flap'); fl.rotation.x = -0.42; fl.position.set(0, yW + 0.045, zW + chord * 0.82); G.add(fl); }
  // endplates: rounded, a slot cut out at the back, bevelled carbon
  const ex0 = -0.04, ex1 = chord + (twin ? 0.12 : 0.05), ey0 = -0.065, ey1 = twin ? 0.13 : 0.075;
  for (const sgn of [-1, 1]) {
    // a swept endplate: short at the leading edge, its top rising toward the trailing edge, every corner rounded, a slot
    const s = new THREE.Shape(); s.moveTo(ex0 + 0.02, ey0); s.lineTo(ex1 - 0.03, ey0); s.quadraticCurveTo(ex1, ey0, ex1, ey0 + 0.03); s.lineTo(ex1, ey1 - 0.02);
    s.quadraticCurveTo(ex1, ey1 + 0.01, ex1 - 0.04, ey1); s.quadraticCurveTo((ex0 + ex1) * 0.45, ey1 - 0.02, ex0, ey0 + (ey1 - ey0) * 0.55); s.lineTo(ex0, ey0 + 0.02); s.quadraticCurveTo(ex0, ey0, ex0 + 0.02, ey0);
    if (detail) s.holes.push(rpath(chord * 0.62, ey0 + 0.025, ex1 - 0.03, ey0 + 0.048, 0.01));
    const p = mesh(plateB(s, 0.006), CARB, 'mod_wing_plate'); p.position.set(sgn * (span / 2 + 0.004), yW, zW); p.rotation.x = -aoa * 0.4; G.add(p);
  }
  for (const sgn of [-1, 1]) {
    const x = sgn * span * 0.3;
    if (!swan) {
      // pedestal: a CNC plate from the base to the blade's underside, lightening holes, a base plate with four bolts
      let zs = null, yb = null; for (const dz of [0, -0.04, -0.08]) { yb = footY(x, zW + chord * 0.3 + dz); if (yb !== null) { zs = zW + chord * 0.3 + dz; break; } }
      if (yb === null) return null;
      const h = yW - yb - 0.012, s = new THREE.Shape(); s.moveTo(-0.075, 0); s.lineTo(0.085, 0); s.bezierCurveTo(0.06, h * 0.4, 0.05, h * 0.8, 0.045, h); s.lineTo(-0.03, h); s.bezierCurveTo(-0.04, h * 0.7, -0.06, h * 0.35, -0.075, 0);
      if (detail && h > 0.12) { s.holes.push(rpath(-0.03, h * 0.22, 0.035, h * 0.42, 0.018)); s.holes.push(rpath(-0.022, h * 0.52, 0.03, h * 0.72, 0.016)); }
      const st = mesh(plateB(s, 0.01, 0.0025), AN, 'mod_wing_stand'); st.position.set(x, yb, zs); G.add(st);
      const base = mesh(boxUV(new THREE.BoxGeometry(0.05, 0.008, 0.19)), AN, 'mod_wing_base'); base.position.set(x, yb + 0.004, zs + 0.005); G.add(base);
      if (detail) for (const [bx, bz] of [[-0.016, -0.07], [0.016, -0.07], [-0.016, 0.08], [0.016, 0.08]]) { const b = bolt(); b.position.set(x + bx, yb + 0.011, zs + bz); G.add(b); }
    } else {
      // swan neck: up ahead of the blade, arching over it, down onto its top, a bracket bolted through the main plane
      let zb = null, yb = null; for (const dz of [0, -0.04, -0.08]) { yb = footY(x, zW - 0.02 + dz); if (yb !== null) { zb = zW - 0.02 + dz; break; } }
      if (yb === null) return null;
      const top = yW - yb, zt = chord * 0.45 + 0.02, pts = [];
      for (let i = 0; i <= 30; i++) { const t = i / 30, u = 1 - t; pts.push(new THREE.Vector2(3 * u * t * t * (zt + 0.03) + t * t * t * zt + 3 * u * u * t * -0.02, 3 * u * u * t * top * 0.9 + 3 * u * t * t * (top + 0.2) + t * t * t * (top + 0.035))); }
      const st = mesh(plateB(strip(pts, 0.04), 0.012, 0.0025), AN, 'mod_wing_neck'); st.position.set(x, yb, zb); G.add(st);
      const base = mesh(boxUV(new THREE.BoxGeometry(0.05, 0.008, 0.12)), AN, 'mod_wing_base'); base.position.set(x, yb + 0.004, zb); G.add(base);
      const br = mesh(boxUV(new THREE.BoxGeometry(0.045, 0.012, 0.07)), AN, 'mod_wing_bracket'); br.position.set(x, yW + 0.03, zb + zt + 0.005); br.rotation.x = -aoa; G.add(br);
      if (detail) for (const [bx, bz] of [[-0.013, -0.02], [0.013, -0.02], [-0.013, 0.025], [0.013, 0.025]]) { const b = bolt(0.005); b.position.set(x + bx, yW + 0.038, zb + zt + bz); b.rotation.x = -aoa; G.add(b); }
      if (detail) for (const [bx, bz] of [[-0.016, -0.04], [0.016, -0.04], [-0.016, 0.04], [0.016, 0.04]]) { const b = bolt(); b.position.set(x + bx, yb + 0.011, zb + bz); G.add(b); }
    }
  }
  return G;
}
function buildWing(F, kind, cast, paintM) {
  let e = deckEdge(F);
  if (cast) { const c = down(cast, 0, e.z - 0.02); if (c && c.role !== 'glass' && c.p.y < e.y + 0.03 && c.p.y > e.y - 0.6) e = { ...e, y: c.p.y }; }   // [modshop] the lid as drawn (the scan's deck top includes a factory wing)
  // the uprights / the spoiler's edge stand on the trunk lid as drawn: a ray down must meet paint (or trim), not glass, near
  // the deck height the scan found; else no wing on this car
  const footY = (x, z) => { if (!cast) return deckY(F, x, z); const h = down(cast, x, z); if (h && h.role !== 'glass' && Math.abs(h.p.y - e.y) < 0.15) return h.p.y; F.wingWhy = `${kind} foot at x ${x.toFixed(2)} z ${z.toFixed(2)}: ${h ? `${h.role} y ${h.p.y.toFixed(2)} vs deck ${e.y.toFixed(2)}` : 'no hit'}`; return null; };
  let bx0 = NB, bx1 = -1; for (let b = 0; b < NB; b++) if (F.deck[b * F.deckN + e.k] > e.y - 0.12) { bx0 = Math.min(bx0, b); bx1 = Math.max(bx1, b); }
  const deckW = bx1 >= bx0 ? (bx1 - bx0 + 1) / NB * F.W : F.W * 0.8;
  const body = kind === 'street' || kind === 'duck';
  let span = body ? Math.min(deckW * 0.94 - 0.02, F.W * 0.9) : Math.min(deckW * 0.92 - 0.04, F.W * 0.86, kind === 'twin' ? 1.7 : 1.62);
  // [modshop] a body-colored spoiler sits on PAINT at the tail's top edge: from the rear forward, the first painted point on
  // the center line is its edge; it may only run forward over painted lid (on a car whose rear glass reaches the tail, like a
  // hatchback or a C6, only the strip of paint behind the glass carries it, so it is shorter, or not fitted)
  let Lmax = 9;
  if (body && cast) {
    const P = /^(paint|paint2|plastic|carbon|coloured|textured)$/;
    // first at the lid's own height (a trunk lid: the usual case), then lower (a car whose rear glass runs to the tail)
    const tryAt = (tol, z0 = Math.min(F.rear - 0.03, e.z + 0.12), Lmin = 0.04) => {
      let edge = null; for (let z = z0; z > e.z - 0.45; z -= 0.02) { const h = down(cast, 0, z); if (h && P.test(h.role) && h.p.y > e.y - tol) { edge = { z, y: h.p.y, role: h.role }; break; } }
      if (!edge) return null;
      let L = 0, last = edge.y; for (let d = 0.02; d <= 0.3; d += 0.02) { const h = down(cast, 0, edge.z - d); if (!h || !P.test(h.role) || Math.abs(h.p.y - last) > 0.05) break; last = h.p.y; L = d; }
      return L >= Lmin ? { edge, L } : null;
    };
    // last, from the very tail: the scan's deck edge lies on rear glass that runs far back (a C6), and the painted deck behind
    // it starts more than 12 cm back; it must be a real deck (12 cm of level paint), not a bumper's top
    let tail = false, got = tryAt(0.07) || tryAt(0.3);
    if (!got) { got = tryAt(0.3, F.rear - 0.03, 0.12); tail = !!got; }
    if (!got) { F.wingWhy = `${kind}: no painted lid at the tail`; return null; }
    let { edge, L } = got;
    if (tail) {
      // a tail found this way is rounded in plan: the spoiler runs only as wide as the paint is at its edge, moved up to 8 cm
      // forward (onto the deck) where the tail is too narrow for the full span
      const half = (z) => { let x = 0; for (let t = 0.02; t <= span / 2 + 0.001; t += 0.02) { const a = down(cast, t, z), b = down(cast, -t, z); if (!a || !b || !P.test(a.role) || !P.test(b.role) || Math.abs(a.p.y - edge.y) > 0.06 || Math.abs(b.p.y - edge.y) > 0.06) break; x = t; } return x; };
      let best = { d: 0, x: half(edge.z - 0.02) };
      for (let d = 0.02; d <= Math.min(0.08, L - 0.1) + 0.001 && best.x < span / 2 - 0.02; d += 0.02) { const x = half(edge.z - d - 0.02); if (x > best.x + 0.01) best = { d, x }; }
      if (best.x < 0.3) { F.wingWhy = `${kind}: painted tail only ${(best.x * 200).toFixed(0)} cm wide`; return null; }
      span = Math.min(span, best.x * 2 - 0.04);
      const h = down(cast, 0, edge.z - best.d); edge = { ...edge, z: edge.z - best.d, y: h ? h.p.y : edge.y }; L -= best.d;
    }
    // a lid that is not paint under the spoiler's body (an MX-5's black deck cover): the spoiler is a bolted-on piece standing clear of it, shorter and
    // with no feathered blend (a body-colored blend lying within millimeters of a dark lid flickers through it)
    // the lid under the spoiler's body, voted over a grid of rays (a badge, a lock or a trim strip under one ray must not turn a
    // painted lid into a bolt-on); bolted on only when nearly all of it is unpainted
    const votes = {}; let n = 0, bare = 0;
    for (const fx of [-0.6, -0.3, 0, 0.3, 0.6]) for (const dz of [0.04, 0.08, 0.12]) { if (dz > L) continue; const h = down(cast, fx * span / 2, edge.z - dz); if (!h || Math.abs(h.p.y - edge.y) > 0.08) continue; n++; votes[h.role] = (votes[h.role] || 0) + 1; if (!/^(paint|paint2|coloured)$/.test(h.role)) bare++; }
    const trim = n >= 6 && bare >= n * 0.8;
    F.wingTrim = `${trim ? 'bolted on' : 'grown in'}: ${Object.entries(votes).map(([k, v]) => k + ' ' + v).join(', ')}`;
    Lmax = L - 0.01; e = { ...e, z: edge.z, y: edge.y, trim };
  }
  // the lid is there across (2 of 3 rays meet it near the edge's height; a slot or a badge in the middle may not)
  if (body && [-span * 0.42, 0, span * 0.42].filter((x) => footY(x, e.z - 0.02) !== null || footY(x, e.z - 0.06) !== null).length < 2) return null;
  // the lid's height for the body-colored spoilers: a grid of rays (smooth; a cell the rays miss takes the edge's height)
  let hAt = null;
  if (body && cast) {
    const XS = [-0.5, -0.33, -0.17, 0, 0.17, 0.33, 0.5].map((k) => k * span), ZS = [-0.3, -0.2, -0.1, -0.04, 0.0, 0.03], G2 = XS.map((x) => ZS.map((z) => { const h = down(cast, x, e.z + z); return h && h.role !== 'glass' && Math.abs(h.p.y - e.y) < 0.14 ? h.p.y : e.y; }));
    const li = (arr, v) => { if (v <= arr[0]) return [0, 0]; for (let i = 0; i < arr.length - 1; i++) if (v <= arr[i + 1]) return [i, (v - arr[i]) / (arr[i + 1] - arr[i])]; return [arr.length - 2, 1]; };
    hAt = (x, z) => { const [i, a] = li(XS, x), [j, b] = li(ZS, z); const v00 = G2[i][j], v10 = G2[i + 1][j], v01 = G2[i][j + 1], v11 = G2[i + 1][j + 1]; return (v00 * (1 - a) + v10 * a) * (1 - b) + (v01 * (1 - a) + v11 * a) * b; };
  }
  const G = wingParts(F, kind, e, span, footY, paintM, true, hAt, Lmax); if (!G) return null;
  G.name = 'mod_wing'; return G;
}
let LIPM = null;
const lipMat = () => LIPM || (LIPM = Object.assign(carbon().clone(), { name: 'carbon:lip', side: THREE.DoubleSide }));   // both faces: the underside shows
// [modshop] front lip: a thin splitter under the bumper's lower edge, found by rays like the skirts: across the car, a ray
// from in front just above the bumper's bottom meets its face, a ray from below meets its underside. The lip runs only as
// wide as the bumper face is there (it stops where the face wraps back into the wheel arch), stands 4.5 cm proud of the face
// at most, its underside a couple of millimeters under the bumper's, and its ends turn up a little (end fences). Without
// rays (no body to cast at) the old bin-based lip is used.
function buildLip(F, cast) {
  if (!cast) return buildLipBins(F);
  const yC = lerpBins(F.fyb, 0, F.W, (v) => v > 5), zC = lerpBins(F.fz, 0, F.W, (v) => v > 5); if (!(yC < 1) || !(zC < 5)) return null;
  // per bin: the bumper's front face z and its bottom y (scan); a station is part of the bumper while its face is within
  // 15 cm of the nose and its bottom within the bumper's band (past that the face wraps back into the wheel arch)
  const med3 = (arr) => Array.from(arr, (_, i) => { const w = [arr[Math.max(0, i - 1)], arr[i], arr[Math.min(NB - 1, i + 1)]].filter((v) => v < 5).sort((a, b) => a - b); return w.length ? w[w.length >> 1] : 9; });
  const fzS = med3(F.fz), fyS = med3(F.fyb);
  const N = 28, pts = [], zC2 = lerpBins(fzS, 0, F.W, (v) => v > 5), yC2 = lerpBins(fyS, 0, F.W, (v) => v > 5);   // (the smoothed center is the reference)
  for (let i = 0; i <= N; i++) { const x = (i / N - 0.5) * F.W * 0.98, z = lerpBins(fzS, x, F.W, (v) => v > 5), y = lerpBins(fyS, x, F.W, (v) => v > 5); pts.push({ x, z: z < zC2 + 0.22 ? z : null, y: y < yC2 + 0.07 && y > yC2 - 0.09 ? y : null }); }
  const c = N / 2; if (pts[c].z === null || pts[c].y === null) { F.lipWhy = 'no bumper face / bottom at the center'; return null; }
  let i0 = c, i1 = c;
  const good = (a, b) => b.z !== null && b.y !== null && Math.abs(b.z - a.z) < 0.12 && Math.abs(b.y - a.y) < 0.06;   // a pointed nose recedes fast
  while (i0 > 0 && good(pts[i0], pts[i0 - 1])) i0--; while (i1 < N && good(pts[i1], pts[i1 + 1])) i1++;
  const run = pts.slice(i0, i1 + 1); if (run.length < 8 || run[run.length - 1].x - run[0].x < 0.8) { F.lipWhy = `bumper face only ${(run[run.length - 1].x - run[0].x).toFixed(2)} m wide`; return null; }
  void cast;
  // smoothed (3-tap median) face and underside, then the outline: 4.5 cm proud, 9 cm tucked under, 4 cm in from the ends
  const med = (k, key) => { const w = [run[Math.max(0, k - 1)][key], run[k][key], run[Math.min(run.length - 1, k + 1)][key]].sort((a, b) => a - b); return w[1]; };
  const S = run.map((p, k) => ({ x: p.x, z: med(k, 'z'), y: med(k, 'y') }));
  // symmetric: as wide as the narrower side allows
  const hw = Math.min(-S[0].x, S[S.length - 1].x) - 0.04, x0 = -hw, x1 = hw, at = (x, key) => { for (let k = 0; k < S.length - 1; k++) if (x <= S[k + 1].x) { const t = Math.max(0, Math.min(1, (x - S[k].x) / (S[k + 1].x - S[k].x))); return S[k][key] + (S[k + 1][key] - S[k][key]) * t; } return S[S.length - 1][key]; };
  const M = 40, proud = 0.045, tuck = 0.09, th = 0.007, rise = 0.016, endL = 0.07;
  const P = [], I = [];   // a lofted strip: per station, the profile (front-top, back-top, back-bottom, front-bottom, nose tip)
  for (let i = 0; i <= M; i++) {
    const x = x0 + (x1 - x0) * i / M, zf = at(x, 'z'), y = at(x, 'y') - 0.003, e = Math.min(x - x0, x1 - x) / endL, up = e < 1 ? rise * (1 - e) * (1 - e) : 0;
    const zt = zf - proud * (e < 1 ? 0.6 + 0.4 * e : 1);
    P.push(x, y + up, zt + 0.004, x, y, zf + tuck, x, y - th, zf + tuck, x, y - th + up, zt + 0.004, x, y - th * 0.5 + up, zt);
  }
  const K = 5; for (let i = 0; i < M; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + (k + 1) % K, c2 = (i + 1) * K + k, d = (i + 1) * K + (k + 1) % K; I.push(a, c2, b, b, c2, d); }
  for (const i of [0, M]) { const o = i * K; if (i === 0) I.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 3, o + 4); else I.push(o, o + 2, o + 1, o, o + 3, o + 2, o, o + 4, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  // the carbon's weave needs UVs: a planar map from above
  const uv = []; for (let i = 0; i < P.length; i += 3) uv.push(P[i] * 2, P[i + 2] * 2); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const G = new THREE.Group(); G.name = 'mod_lip'; G.add(mesh(g, lipMat(), 'mod_lip_plate'));
  F.lipInfo = { w: +(x1 - x0).toFixed(2), half: +Math.max(-x0, x1).toFixed(2) };
  return G;
}
function buildLipBins(F) {
  const xs = [], half = F.W / 2;
  const yC = lerpBins(F.fyb, 0, F.W, (v) => v > 5), ok = (x) => lerpBins(F.fyb, x, F.W, (v) => v > 5) < yC + 0.05;
  for (let i = 0; i <= 20; i++) { const x = -half + i / 20 * F.W; if (ok(x)) xs.push(x); }
  if (xs.length < 4) return null;
  // the bumper's bottom edge and face, smoothed (a median over neighbouring bins) and kept near the center's height, so a
  // tow hook or a vent never pulls the lip into a spike
  const med = (arr) => Array.from(arr, (_, i) => { const w = [arr[Math.max(0, i - 1)], arr[i], arr[Math.min(NB - 1, i + 1)]].filter((v) => v < 5).sort((a, b) => a - b); return w.length ? w[w.length >> 1] : 9; });
  const fy = med(F.fyb).map((v) => (v < 5 ? Math.min(yC + 0.05, Math.max(yC - 0.01, v)) : v)), fzS = med(F.fz);
  const zf = (x) => lerpBins(fzS, x, F.W, (v) => v > 5), yb = (x) => lerpBins(fy, x, F.W, (v) => v > 5);
  const pts = xs.map((x) => new THREE.Vector2(x, zf(x) - 0.05)).concat(xs.slice().reverse().map((x) => new THREE.Vector2(x, zf(x) + 0.18)));
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1 });
  g.rotateX(Math.PI / 2);   // shape (x, z) -> plan view; the thickness goes down
  conform(g, (x) => yb(Math.max(xs[0], Math.min(xs[xs.length - 1], x))) - 0.002);
  const G = new THREE.Group(); G.name = 'mod_lip'; G.add(mesh(g, carbon(), 'mod_lip_plate')); return G;
}
function buildSkirts(F, cast) {
  const G = new THREE.Group(), len = F.s1 - F.s0; G.name = 'mod_skirts';
  if (!(len > 0.6)) return null;
  const yb = Math.min(...Array.from(F.sy).filter((v) => v < 5)), x0 = F.sillX, N = F.sx.length;
  // [modshop] the sill's own line (its outer face and bottom edge per slice): the skirt bends to follow it
  const at = (arr, z, bad) => { const f = (z - F.s0) / len * N - 0.5, i = Math.max(0, Math.min(N - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i)); let a = arr[i], c = arr[i + 1]; if (bad(a)) a = c; if (bad(c)) c = a; return a + (c - a) * t; };
  const sxAt = (z) => Math.max(x0 - 0.05, Math.min(x0, at(F.sx, z, (v) => !(v > 0)))), syAt = (z) => Math.min(yb + 0.05, Math.max(yb, at(F.sy, z, (v) => v > 5)));
  for (const sgn of [-1, 1]) {
    // checked: a ray from outside, a little above the sill's bottom, at three points along it, must meet the body near the line
    if (cast) { let bad = 0; for (const t of [0.25, 0.5, 0.75]) { const z = F.s0 + len * t, h = cast([sgn * (F.W / 2 + 0.4), syAt(z) + 0.07, z], [-sgn, 0, 0], 1.2); if (!h || Math.abs(Math.abs(h.p.x) - sxAt(z)) > 0.1) { bad++; F.skirtWhy = h ? `sill ${Math.abs(h.p.x).toFixed(2)} vs line ${sxAt(z).toFixed(2)} (${h.role})` : 'no sill hit'; } } if (bad > 1) return null; }
    const s = new THREE.Shape([new THREE.Vector2(0, 0.04), new THREE.Vector2(len, 0.04), new THREE.Vector2(len - 0.05, -0.03), new THREE.Vector2(len - 0.08, -0.036), new THREE.Vector2(0.08, -0.036), new THREE.Vector2(0.05, -0.03)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, steps: 1, curveSegments: 4 });
    g.rotateY(-Math.PI / 2); g.translate(0.013, 0, 0);   // shape x -> car z (0..len), extrusion -> x
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const z = P.getZ(i); P.setX(i, P.getX(i) + sgn * (sxAt(F.s0 + z) + 0.008)); P.setY(i, P.getY(i) + syAt(F.s0 + z) + 0.008); }
    P.needsUpdate = true; g.computeVertexNormals();
    const m = mesh(g, carbon(), 'mod_skirt'); m.position.set(0, 0, F.s0); G.add(m);
  }
  return G;
}
function buildDiffuser(F, exhausts) {
  const half = F.W * 0.34, yC = lerpBins(F.rb, 0, F.W, (v) => v > 5); if (!(yC < 1)) return null;
  const G = new THREE.Group(); G.name = 'mod_diffuser';
  // a carbon tray under the bumper whose rear third kicks up (the expansion ramp), with strakes standing 7 cm below the
  // bumper line at the back: what is seen from behind is the ramp's mouth and the fins, like a real bolt-on diffuser
  const depth = 0.34, z1 = F.rear - 0.03, z0 = z1 - depth, low = Math.max(0.02, Math.min(0.06, yC - 0.05)), yT = yC - 0.012;   // [modshop] tucked under the bumper, strakes stop 3.5 cm off the ground   // [modshop] the strakes stop 3.5 cm off the ground
  const prof = new THREE.Shape([new THREE.Vector2(0, -0.035), new THREE.Vector2(depth * 0.55, -0.035), new THREE.Vector2(depth, 0.0), new THREE.Vector2(depth, 0.008), new THREE.Vector2(depth * 0.55, -0.027), new THREE.Vector2(0, -0.027)]);
  const tray = mesh(sideways(prof, half * 2, { steps: 1 }), carbon(), 'mod_diff_tray'); tray.position.set(0, yT, z0); G.add(tray);
  const ex = (exhausts || []).map((e) => e[0]);
  for (let i = 0; i <= 6; i++) {
    const x = -half + i * half / 3, end = i === 0 || i === 6; if (!end && ex.some((e) => Math.abs(e - x) < 0.11)) continue;
    const s = new THREE.Shape([new THREE.Vector2(depth * 0.2, -0.03), new THREE.Vector2(depth * 0.55, -low * 0.75), new THREE.Vector2(depth, -low), new THREE.Vector2(depth, 0.004), new THREE.Vector2(depth * 0.2, -0.026)]);
    const fin = mesh(plate(s, end ? 0.012 : 0.007), carbon(), 'mod_diff_fin'); fin.position.set(x, yT, z0); G.add(fin);
  }
  return G;
}
// ---- [modshop] raycasts onto the car's own skin (body space; results cached per car in F.rc, the GLB is the same for
// every instance). The parts are seated where a ray from above (or from outside) meets the real paint / trim, so they sit on
// the roof, the deck, the sill as drawn, and a part whose mount points find no body where they should is not shown.
const _ray = new THREE.Raycaster(), _rq = new THREE.Quaternion(), _rp = new THREE.Vector3(), _rs = new THREE.Vector3();
_ray.layers.enableAll();   // the car's meshes may sit on render layers other than 0 (reflection / small-prop layers, set by tier)
const RAY_ROLES = /^(paint|paint2|plastic|carbon|coloured|textured|grille|glass|chrome|misc)$/;
function rayCtx(model, body, F) {
  body.updateMatrixWorld(true);
  const ud = model.userData || (model.userData = {});
  const meshes = ud._skinM || (ud._skinM = (() => { const out = []; body.traverse((o) => { if (o.isMesh && o.geometry && !/^mod_/.test(o.name || '') && [].concat(o.material || []).some((m) => m && RAY_ROLES.test((m.userData && m.userData.role) || String(m.name || '').split(':')[0]))) out.push(o); }); return out; })());
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(); body.matrixWorld.decompose(_rp, _rq, _rs);
  /** the first hit from a body-space point along a body-space direction: { p: Vector3 (body space), role } or null */
  return (o, dir, far = 4) => {
    const key = o.map((v) => v.toFixed(3)).join(',') + '|' + dir.join(','); if (F.rc.has(key)) return F.rc.get(key);
    _ray.set(new THREE.Vector3(o[0], o[1], o[2]).applyMatrix4(body.matrixWorld), new THREE.Vector3(dir[0], dir[1], dir[2]).applyQuaternion(_rq).normalize()); _ray.far = far * _rs.x;
    const h = _ray.intersectObjects(meshes, false)[0];
    let r = null;
    if (h) { const mats = [].concat(h.object.material), m = mats[(h.face && h.face.materialIndex) || 0] || mats[0]; r = { p: h.point.clone().applyMatrix4(inv), mat: m, role: (m && m.userData && m.userData.role) || String((m && m.name) || '').split(':')[0] }; }
    F.rc.set(key, r); return r;
  };
}
const down = (cast, x, z) => cast([x, 3, z], [0, -1, 0], 6);
// the roof's trailing edge: from the roof's top rearwards along the center line, the last painted point before the rear
// glass (or before the surface steps down), then the roof's height across the car there and its slope
function roofEdge(F, cast) {
  if (F.roofE !== undefined) return F.roofE;
  const no = (why) => { F.roofWhy = why; return (F.roofE = null); };
  let last = null, n = 0; const seen = new Set();
  let kTop = 0, yTop = -9; for (let k = Math.floor(F.RN * 0.25); k < Math.ceil(F.RN * 0.72); k++) if (F.roofP[k] > yTop) { yTop = F.roofP[k]; kTop = k; }   // the roof's top within the cabin's span (a car's own wing is often the highest point)
  const zTop = F.L0 + (kTop + 0.5) / F.RN * F.LL;
  for (let z = zTop - 0.05; z < F.rear - 0.25; z += 0.025) {
    const h = down(cast, 0, z); if (!h) break; seen.add(h.role);
    if (!/^(paint|paint2|plastic|carbon|coloured|textured)$/.test(h.role)) { if (h.role === 'glass' && n >= 4) break; continue; }   // an antenna, a fin: step past it
    if (last && last.y - h.p.y > 0.045) break;   // a step down: the roof ended (a hatch lip, a window frame)
    last = { z, y: h.p.y }; n++;
  }
  if (!last || n < 4) return no(`roof: ${n} painted samples on the center line (saw ${[...seen].join('/')}; top z ${zTop.toFixed(2)})`);
  const z = last.z - 0.015, zw = last.z - 0.07, ys = [], N = 24;   // the width and crown are read 7 cm ahead of the edge, on the roof itself
  for (let i = 0; i <= N; i++) { const x = (i / N - 0.5) * F.W * 0.9, h = down(cast, x, zw); ys.push([x, h && /^(paint|paint2|plastic|carbon|coloured|textured)$/.test(h.role) && h.p.y > last.y - 0.2 && h.p.y < last.y + 0.05 ? h.p.y : null]); }
  const c = N / 2; if (ys[c][1] === null) return no('roof: no center hit at the edge');
  let i0 = c, i1 = c; while (i0 > 0 && ys[i0 - 1][1] !== null) i0--; while (i1 < N && ys[i1 + 1][1] !== null) i1++;
  const w = (ys[i1][0] - ys[i0][0]) * 0.94; if (w < 0.55) return no(`roof: ${w.toFixed(2)} m wide at the edge`);
  const run = ys.slice(i0, i1 + 1);
  const yAt = (x) => { if (x <= run[0][0]) return run[0][1]; for (let k = 0; k < run.length - 1; k++) if (x <= run[k + 1][0]) { const t = (x - run[k][0]) / (run[k + 1][0] - run[k][0]); return run[k][1] + (run[k + 1][1] - run[k][1]) * t; } return run[run.length - 1][1]; };
  const ahead = down(cast, 0, z - 0.12), slope = ahead && ahead.role !== 'glass' ? Math.atan2(ahead.p.y - last.y, 0.105) : 0.08;   // the roof's fall toward the tail (radians, + = falling)
  F.roofWhy = ''; return (F.roofE = { z, y: last.y, w: Math.min(w, 1.3), yAt, slope });
}
// roof spoiler: a body-colored blade carrying the roof line on over the rear glass, an upturned lip on its trailing edge
// and end caps; vortex generators: bevelled carbon fins standing on a thin base strip, ahead of the trailing edge
function buildRoof(F, kind, cast, paintM) {
  if (!cast) return null;
  const E = roofEdge(F, cast); if (!E) return null;
  const G = new THREE.Group(); G.name = 'mod_roof';
  if (kind === 'vortex') {
    const w = Math.min(E.w * 0.86, 1.05), zB = E.z - 0.1, n = 9;
    const base = new THREE.BoxGeometry(w + 0.04, 0.004, 0.07, 24, 1, 1); conform(base, (x) => E.yAt(x) - E.y);
    const b = mesh(base, carbon(), 'mod_vortex_base'); b.position.set(0, E.y + 0.002, zB); b.rotation.x = E.slope * 0.6; G.add(b);
    const fin = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.085, 0), new THREE.Vector2(0.085, 0.006), new THREE.Vector2(0.07, 0.042), new THREE.Vector2(0.058, 0.042)]);
    const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 4 });
    fg.rotateY(-Math.PI / 2); fg.translate(0.0015, 0, -0.045);
    for (let i = 0; i < n; i++) { const x = -w / 2 + i * w / (n - 1), m = mesh(fg, carbon(), 'mod_vortex'); m.position.set(x, E.yAt(x) + 0.003, zB); m.rotation.set(E.slope * 0.6, (i % 2 ? 1 : -1) * 0.16, 0); G.add(m); }
    return G;
  }
  const L = 0.2, th = 0.016, w = E.w;   // the blade: overlaps the roof 4 cm, runs on 16 cm, a 1.6 cm gurney at the end
  const prof = new THREE.Shape([new THREE.Vector2(-0.04, 0.002), new THREE.Vector2(L - 0.02, -0.01), new THREE.Vector2(L, 0.004), new THREE.Vector2(L + 0.004, 0.016), new THREE.Vector2(L - 0.012, 0.012), new THREE.Vector2(L * 0.45, th), new THREE.Vector2(-0.04, th * 0.55)]);
  const g = sideways(prof, w, { bevel: true, seg: 4 }); conform(g, (x) => E.yAt(Math.max(-w / 2, Math.min(w / 2, x))) - E.y);
  const blade = mesh(g, paintM || carbon(), 'mod_roofwing'); blade.position.set(0, E.y - 0.002, E.z); blade.rotation.x = -E.slope * 0.35; G.add(blade);
  for (const sgn of [-1, 1]) {   // end caps
    const cap = new THREE.Shape([new THREE.Vector2(-0.03, -0.004), new THREE.Vector2(L + 0.004, -0.014), new THREE.Vector2(L + 0.008, 0.024), new THREE.Vector2(L * 0.4, 0.024), new THREE.Vector2(-0.03, 0.01)]);
    const m = mesh(plate(cap, 0.006), paintM || carbon(), 'mod_roofwing_cap'); m.position.set(sgn * (w / 2 + 0.003), E.yAt(sgn * w / 2) - 0.002, E.z); m.rotation.x = -E.slope * 0.35; G.add(m);
  }
  return G;
}

// [career] a vented hood: a carbon louver panel let into the hood's center, laid on the hood's own slope (the body's
// center-line profile between the front axle and the windshield)
function buildVent(F, cast) {
  let hz = (z) => { const f = (z - F.L0) / F.LL * F.RN - 0.5, i = Math.max(0, Math.min(F.RN - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i)); return F.roofP[i] + (F.roofP[i + 1] - F.roofP[i]) * t; };
  // [modshop] the hood as drawn (rays from above), not the center-line maximum (which a hood scoop or bulge pulls up)
  let z0 = F.zF + 0.12, z1 = z0 + 0.34;
  if (cast) {
    // a 34 cm panel on the hood's center, tried from just behind the front axle forward (on a short hood the rear spots end
    // on the cowl or the windshield): the first spot where the hood is painted, flat across and straight along wins
    const P = /^(paint|paint2|carbon|plastic)$/, hit = (x, z) => { const h = down(cast, x, z); return h && P.test(h.role) ? h.p.y : null; };
    let ok = null;
    for (const a of [0.12, 0.02, -0.08, -0.18]) {
      const q0 = F.zF + a, q1 = q0 + 0.34, c0 = hit(0, q0), c1 = hit(0, q1), cm = hit(0, (q0 + q1) / 2), l = hit(-0.2, (q0 + q1) / 2), r = hit(0.2, (q0 + q1) / 2);
      if ([c0, c1, cm, l, r].some((v) => v === null)) { F.ventWhy = `no hood under the panel (${[c0, c1, cm, l, r].map((v) => (v === null ? '-' : v.toFixed(2))).join(' ')})`; continue; }
      if (Math.abs(l - cm) > 0.06 || Math.abs(r - cm) > 0.06 || Math.abs(cm - (c0 + c1) / 2) > 0.04) { F.ventWhy = `hood too curved here (${[c0, cm, c1, l, r].map((v) => v.toFixed(3)).join(' ')})`; continue; }
      ok = [q0, q1, c0, c1]; break;
    }
    if (!ok) return null;
    [z0, z1] = ok; const [, , c0, c1] = ok; hz = (z) => c0 + (c1 - c0) * (z - z0) / (z1 - z0);
  }
  const y0 = hz(z0), y1 = hz(z1); if (!(y0 > 0.4 && y1 > 0.4) || Math.abs(y1 - y0) > 0.25) return null;
  const G = new THREE.Group(), w = 0.46, len = z1 - z0; G.name = 'mod_vent';
  const base = mesh(new THREE.BoxGeometry(w, 0.008, len), carbon(), 'mod_vent_base'); G.add(base);
  const dark = new THREE.MeshStandardMaterial({ name: 'plastic:vent', color: 0x050506, roughness: 0.9 });
  const hole = mesh(new THREE.BoxGeometry(w - 0.06, 0.009, len - 0.06), dark, 'mod_vent_hole'); hole.position.y = 0.0005; G.add(hole);
  for (let i = 0; i < 7; i++) { const sl = mesh(new THREE.BoxGeometry(w - 0.06, 0.004, 0.03), carbon(), 'mod_vent_slat'); sl.position.set(0, 0.009, -len / 2 + 0.05 + i * (len - 0.1) / 6); sl.rotation.x = -0.35; G.add(sl); }
  G.position.set(0, (y0 + y1) / 2 + 0.002, (z0 + z1) / 2); G.rotation.x = Math.atan2(y0 - y1, len);   // nose-down slope: front lower
  return G;
}
// [career] the front-mount intercooler: an aluminum bar-and-plate core with end tanks, behind the front bumper's lower
// opening (seen through the grille)
let FMIC_MAT = null;
function fmicMat() {
  if (FMIC_MAT || typeof document === 'undefined') return FMIC_MAT || alu();
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#8c9096'; g.fillRect(0, 0, 64, 64); for (let y = 0; y < 64; y += 4) { g.fillStyle = '#3c4046'; g.fillRect(0, y, 64, 1.5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 3); t.colorSpace = THREE.SRGBColorSpace;
  return (FMIC_MAT = new THREE.MeshPhysicalMaterial({ name: 'metal:fmic', map: t, metalness: 0.85, roughness: 0.42 }));
}
// [modshop] the front-mount intercooler is seen through the bumper's opening, so it is sized to that opening: rays from in
// front of the car (body space +z) find where the lower bumper is open (no skin within 12 cm of the nose: a grille, an
// intake, an empty hole) as a band of rows at the center, then how far that band reaches left and right. The core stands
// 9 cm behind the face, as wide and tall as the opening (inside its edges by 2 cm); the end tanks are kept only where
// the bumper's skin covers them (a ray at the tank meets paint / trim ahead of it), else the core is narrowed until it
// is. No opening (a closed bumper) -> no intercooler on this car.
function buildFmic(F, cast) {
  const yC = lerpBins(F.fyb, 0, F.W, (v) => v > 5), zC = lerpBins(F.fz, 0, F.W, (v) => v > 5); if (!(yC < 1) || !(zC < 5)) return null;
  if (!cast) return null;
  const SK = /^(paint|paint2|plastic|carbon|coloured|textured)$/;
  const fr = (x, y) => cast([x, y, F.front - 0.6], [0, 0, 1], 1.4);
  const open = (x, y) => { const h = fr(x, y); return !h || !SK.test(h.role) || h.p.z > zC + 0.12; };
  // the band: rows from just above the bumper's bottom up to 36 cm, open at the center and 12 cm either side
  const rows = []; for (let y = yC + 0.035; y < yC + 0.38; y += 0.025) rows.push(y);
  const ok = rows.map((y) => open(0, y) && open(-0.12, y) && open(0.12, y));
  let best = null; for (let i = 0; i < rows.length; i++) { if (!ok[i]) continue; let j = i; while (j + 1 < rows.length && ok[j + 1]) j++; if (!best || j - i > best[1] - best[0]) best = [i, j]; i = j; }
  if (!best || best[1] - best[0] < 2) { F.fmicWhy = 'no opening in the lower bumper'; return null; }
  const y0 = rows[best[0]], y1 = rows[best[1]], ym = (y0 + y1) / 2, hgt = Math.min(0.22, y1 - y0 + 0.01);
  // how far the opening reaches across, at its middle and near its top and bottom (the narrowest wins)
  const reach = (y, sgn) => { let x = 0.12; while (x < F.W * 0.42 && open(sgn * (x + 0.04), y)) x += 0.04; return x; };
  let half = Math.min(...[ym, y0 + 0.01, y1 - 0.01].flatMap((y) => [reach(y, -1), reach(y, 1)])) - 0.02;
  if (half < 0.15) { F.fmicWhy = `opening only ${(half * 2).toFixed(2)} m wide`; return null; }
  // [modshop] never in front of the bumper (the user: "a random generic gray block floating in front of the car"): the
  // bumper's face is measured around the opening (just above, below and beside it), the opening must really go through it
  // (what is behind lies well behind that face, or is a grille), and the core stands behind the face and any grille
  const hz = (x, y) => { const h = fr(x, y); return h ? { z: h.p.z, sk: SK.test(h.role), see: h.role === 'grille' } : null; };
  const ring = [];
  for (const x of [-half * 0.6, 0, half * 0.6]) for (const y of [y1 + 0.035, y0 - 0.03]) ring.push(hz(x, y));
  for (const y of [y0 + 0.02, ym, y1 - 0.02]) for (const sg of [-1, 1]) ring.push(hz(sg * (half + 0.07), y));
  const rz = ring.filter((h) => h && h.sk && h.z < zC + 0.5).map((h) => h.z).sort((a, b) => a - b);
  if (rz.length < 5) { F.fmicWhy = 'no bumper face around the opening'; return null; }
  const zFace = rz[Math.floor(rz.length * 0.75)];
  const ins = []; for (const x of [-half * 0.7, -half * 0.35, 0, half * 0.35, half * 0.7]) for (const y of [y0 + 0.015, ym, y1 - 0.015]) ins.push(hz(x, y));
  if (ins.filter((h) => !h || h.see || h.z > zFace + 0.1).length < ins.length * 0.8) { F.fmicWhy = 'the lower bumper is closed (no opening through its face)'; return null; }
  let zCore = Math.max(zC + 0.09, zFace + 0.035);
  for (const h of ins) if (h && h.see && h.z > zCore - 0.02 && h.z < zCore + 0.2) zCore = h.z + 0.02;   // behind a grille, not in front of it
  const behind = ins.filter((h) => h && !h.see).map((h) => h.z);
  if (behind.length && Math.min(...behind) < zCore + 0.065) { F.fmicWhy = 'no room behind the opening'; return null; }
  // end tanks behind the bumper skin: narrow the core until the skin covers them
  const covered = (x) => [ym - hgt * 0.3, ym, ym + hgt * 0.3].every((y) => { const h = fr(x, y); return h && SK.test(h.role) && h.p.z < zCore - 0.01; });
  let tanks = false; for (let k = 0; k < 4 && !tanks; k++) { if (covered(half + 0.035) && covered(-half - 0.035)) tanks = true; else half -= 0.03; }
  if (half < 0.15) { F.fmicWhy = 'no room for the core behind the opening'; return null; }
  const G = new THREE.Group(); G.name = 'mod_fmic';
  const core = mesh(new THREE.BoxGeometry(half * 2, hgt, 0.055), fmicMat(), 'mod_fmic_core'); core.position.set(0, ym, zCore + 0.028); G.add(core);
  if (tanks) for (const sgn of [-1, 1]) { const tank = mesh(new THREE.BoxGeometry(0.065, hgt + 0.02, 0.065), alu(), 'mod_fmic_tank'); tank.position.set(sgn * (half + 0.033), ym, zCore + 0.028); G.add(tank); }
  F.fmicInfo = { w: +(half * 2).toFixed(2), h: +hgt.toFixed(2), tanks };
  return G;
}
// [modshop] EXHAUST TIPS where the car's own are (the user: "it just put a random thing there rather than in the actual
// exhaust location"). The outlets are found on the model: faces of tip / pipe metal near the tail (role tip, chrome, misc,
// engine, or a material named exhaust / muffler / pipe / tip) are clustered on the rear plane, and a cluster that is a tip
// (a few cm across, round to oval, with depth) is an outlet; the manifest's points only say which clusters (or, with no
// cluster near one, where to look for the bumper's cut-out by rays). Each new tip is centered on its outlet, as big as the
// stock tip (a touch bigger for a cat-back, never past the cut-out), ends just proud of the stock tip and the bumper, and
// the stock tip it replaces is hidden (setStockTips). Side exits (a Viper's sills) point out sideways.
const TIPR = /^(tip|chrome|misc|engine|metal|exhaust|mirror)$/, TIPN = /exhaust|muffler|silencer|tail.?pipe|\btip|pipe/i;
const tipish = (m) => !!m && (TIPR.test(roleOf(m)) || TIPN.test(m.name || ''));
function findOutlets(model, body, F, car, cast) {
  if (F.tipsAt !== undefined) return F.tipsAt;
  const ex = (car.exhausts || []).filter((e) => Array.isArray(e) && e.length >= 3); if (!ex.length) { F.tipWhy = 'no exhaust on this car'; return (F.tipsAt = []); }
  body.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  const side = (e) => Math.abs(e[0]) > F.W / 2 - 0.22 && Math.abs(e[2]) < F.rear - 0.6;   // an exit in the sill, not the tail
  // the tip metal near the tail (or the sills): face centers in car space
  const faces = [];
  body.traverse((o) => {
    if (!o.isMesh || /^mod_/.test(o.name || '') || !o.geometry.index) return;
    for (let q = o.parent; q; q = q.parent) if (model.wheels && model.wheels.includes(q)) return;
    const mats = [].concat(o.material); if (!mats.some(tipish)) return;
    const G = o.geometry, P = G.attributes.position, A = G.index.array, nf = A.length / 3;
    const slot = new Int32Array(nf); if (G.groups.length) for (const gr of G.groups) for (let f = gr.start / 3; f < (gr.start + gr.count) / 3; f++) slot[f] = gr.materialIndex || 0;
    m4.multiplyMatrices(inv, o.matrixWorld);
    for (let f = 0; f < nf; f++) {
      if (!tipish(mats[slot[f]] || mats[0])) continue;
      v.set(0, 0, 0); for (let k = 0; k < 3; k++) { const i = A[f * 3 + k]; v.x += P.getX(i); v.y += P.getY(i); v.z += P.getZ(i); } v.multiplyScalar(1 / 3).applyMatrix4(m4);
      if (v.y > 0.8 || v.y < 0.05) continue;
      if (v.z > F.rear - 0.6 || (Math.abs(v.x) > F.W / 2 - 0.3 && v.y < 0.5)) faces.push([v.x, v.y, v.z]);
    }
  });
  const SK = /^(paint|paint2|plastic|carbon|coloured|textured)$/;
  const skin = (h) => h && SK.test(h.role) && !/exhaust_surround/.test((h.mat && h.mat.name) || '');   // (the dark cut-out lining is not the bumper)
  const out = [];
  for (const e of ex) {
    const sd = side(e), sx = Math.sign(e[0]) || 1;
    // the faces this outlet owns: near its manifest point (across the exit), closer to it than to any other outlet's point
    const across = (q) => (sd ? [q[2], q[1]] : [q[0], q[1]]), depth = (q) => (sd ? q[0] * sx : q[2]);
    const me = sd ? [e[2], e[1]] : [e[0], e[1]], others = ex.filter((o2) => o2 !== e && side(o2) === sd && (!sd || Math.sign(o2[0]) === sx)).map((o2) => (sd ? [o2[2], o2[1]] : [o2[0], o2[1]]));
    const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
    const measure = (me) => {
    const own = faces.filter((q) => { const a = across(q); if (Math.abs(a[0] - me[0]) > 0.22 || Math.abs(a[1] - me[1]) > 0.16) return false; if (sd && Math.sign(q[0]) !== sx) return false; const dm = d2(a, me); return others.every((o2) => dm <= d2(a, o2)); });
    let o = null;
    if (own.length >= 6) {
      // the outlet itself: the last few cm of metal at its open end (a muffler or the pipe further in is not the tip)
      const end = Math.max(...own.map(depth)); let sec = own.filter((q) => depth(q) > end - 0.045); if (sec.length < 6) sec = own.filter((q) => depth(q) > end - 0.09);
      const xs = sec.map((q) => across(q)[0]), ys = sec.map((q) => across(q)[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      o = { side: sd ? sx : 0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx: (x1 - x0) / 2, ry: (y1 - y0) / 2, end, how: 'model', box: sd ? null : { x0: x0 - 0.01, x1: x1 + 0.01, y0: y0 - 0.01, y1: y1 + 0.01, z0: end - 0.3, z1: end + 0.01 } };
      if (o.rx > 0.095 || o.ry > 0.08 || o.rx < 0.015 || o.ry < 0.015) { o.how = 'model (sized by the cut-out)'; o.rx = o.ry = 0; o.box = null; }
      // metal found well away from where the car's exit is (a tow hook, a muffler bracket): not this outlet
      if (Math.hypot(o.cx - me[0], o.cy - me[1]) > 0.1) o = { side: sd ? sx : 0, cx: me[0], cy: me[1], rx: 0, ry: 0, end: sd ? Math.abs(e[0]) : e[2], box: null, how: 'cut-out (metal found too far off)' };
    } else o = { side: sd ? sx : 0, cx: me[0], cy: me[1], rx: 0, ry: 0, end: sd ? Math.abs(e[0]) : e[2], box: null, how: 'cut-out' };
    return o;
    };
    let o = measure(me);
    // a manifest point on the wrong side (the Laurel's says right, its pipe is on the left): when this side has no real
    // outlet and the mirrored spot has one that no other exit claims, the tip goes there
    if (!sd && (o.how !== 'model' || o.rx < 0.03) && !ex.some((o2) => o2 !== e && Math.hypot(o2[0] + e[0], o2[1] - e[1]) < 0.15)) {
      const m = measure([-me[0], me[1]]); if (m.how === 'model' && m.rx >= 0.03) { m.how = 'model (mirror of the manifest point)'; o = m; }
    }
    // the bumper's cut-out around it (rays from behind): how far the opening reaches across and up, where the bumper's face is
    if (cast && !sd) {
      const ray = (x, y) => cast([x, y, F.rear + 0.6], [0, 0, -1], 1.2);
      const face = [];
      const reach = (dx, dy) => { for (let r = 0.02; r <= 0.16; r += 0.005) { const h = ray(o.cx + dx * r, o.cy + dy * r); if (skin(h) && h.p.z > o.end - 0.08) { face.push(h.p.z); return r; } } return null; };
      const rr = [reach(1, 0), reach(-1, 0), reach(0, 1), reach(0, -1)];
      // a cut-out only where the bumper closes around the outlet on both sides of an axis (a pipe under the bumper's lower edge
      // has bumper above it only: that is not a cut-out to fit inside)
      const cX = rr[0] !== null && rr[1] !== null ? Math.min(rr[0], rr[1]) : 9, cY = rr[2] !== null && rr[3] !== null ? Math.min(rr[2], rr[3]) : 9;
      o.cut = [cX < 9 ? cX : null, cY < 9 ? cY : null];
      if (face.length) { face.sort((a, b) => a - b); o.face = face[face.length >> 1]; }
      if (!(o.rx > 0)) {   // no stock tip to measure: center on the cut-out and size to it
        if (o.how === 'cut-out') { if (rr[0] !== null && rr[1] !== null) o.cx += (rr[0] - rr[1]) / 2; if (rr[2] !== null && rr[3] !== null) o.cy += (rr[2] - rr[3]) / 2; }
        if (o.cut[0] === null && o.cut[1] === null) { o.how += ', no cut-out: manifest size'; o.rx = o.ry = 0.038; } else { o.rx = (o.cut[0] ?? o.cut[1]) - 0.008; o.ry = (o.cut[1] ?? o.cut[0]) - 0.008; }
      }
    }
    if (!(o.rx > 0)) o.rx = o.ry = 0.038;
    o.rx = Math.max(0.022, Math.min(0.09, o.rx)); o.ry = Math.max(0.022, Math.min(0.075, o.ry));
    out.push(o);
  }
  F.tipInfo = out.map((o) => ({ how: o.how, at: [+o.cx.toFixed(3), +o.cy.toFixed(3)], r: [+o.rx.toFixed(3), +o.ry.toFixed(3)], cut: o.cut ? o.cut.map((c) => (c === null ? null : +c.toFixed(3))) : null, side: o.side || undefined }));
  return (F.tipsAt = out);
}

function buildTips(model, body, F, car, kind, cast) {
  const outs = findOutlets(model, body, F, car, cast); if (!outs.length) return null;
  const G = new THREE.Group(); G.name = 'mod_tips';
  const grow = kind === 'ti' ? 0.006 : kind === 'straight' ? -0.002 : 0.004, proud = kind === 'straight' ? 0.028 : kind === 'ti' ? 0.016 : 0.012, len = 0.16;
  for (const o of outs) {
    let rx = o.rx + grow, ry = o.ry + grow;
    // a real pipe: at least a 2.5-inch straight pipe, a 2.75-inch cat-back tip (unless a cut-out is smaller)
    const rmin = kind === 'straight' ? 0.032 : kind === 'ti' ? 0.036 : 0.035;
    rx = Math.max(rx, rmin); ry = Math.max(ry, rmin);
    if (o.cut) { if (o.cut[0] !== null) rx = Math.min(rx, o.cut[0] - 0.004); if (o.cut[1] !== null) ry = Math.min(ry, o.cut[1] - 0.004); }
    if (Math.abs(rx - ry) < 0.006) rx = ry = Math.max(rx, ry);   // round unless the stock tip / cut-out is clearly oval
    rx = Math.max(0.02, rx); ry = Math.max(0.02, ry);
    const t = tipMesh(kind, rx, ry, len), end = Math.max(o.end, o.face ?? -9) + proud;
    if (o.side) { t.rotation.y = o.side * Math.PI / 2; t.position.set(o.side * (end - len), o.cy, o.cx); }
    else t.position.set(o.cx, o.cy, end - len);
    G.add(t);
  }
  return G;
}
// the stock tips under the new ones: their faces (tip metal inside each outlet's box) are taken out of the current geometry,
// put back by the next dress (like the factory aero)
function setStockTips(model, body, F, hide) {
  const ud = model.userData || (model.userData = {});
  for (const [o, g0] of (ud._tips0 || []).reverse()) if (o.geometry !== g0) o.geometry = g0;
  ud._tips0 = [];
  if (!hide || !F || !F.tipsAt || !F.tipsAt.length) return;
  const boxes = F.tipsAt.filter((o) => o.box).map((o) => o.box); if (!boxes.length) return;
  body.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  const inB = (b) => v.x > b.x0 - 0.01 && v.x < b.x1 + 0.01 && v.y > b.y0 - 0.01 && v.y < b.y1 + 0.01 && v.z > b.z0 - 0.01 && v.z < b.z1 + 0.01;
  body.traverse((o) => {
    if (!o.isMesh || /^mod_/.test(o.name || '') || !o.geometry.index) return;
    const mats = [].concat(o.material); if (!mats.some(tipish)) return;
    const g0 = o.geometry, A = g0.index.array, P = g0.attributes.position, groups = g0.groups.length ? g0.groups : [{ start: 0, count: A.length, materialIndex: 0 }];
    m4.multiplyMatrices(inv, o.matrixWorld);
    const keep = [], ng = []; let n = 0, dropped = 0;
    for (const gr of groups) {
      const m = mats[gr.materialIndex || 0] || mats[0], ti = tipish(m), st = n;
      for (let f = gr.start / 3; f < (gr.start + gr.count) / 3; f++) {
        if (ti) { v.set(0, 0, 0); for (let k = 0; k < 3; k++) { const i = A[f * 3 + k]; v.x += P.getX(i); v.y += P.getY(i); v.z += P.getZ(i); } v.multiplyScalar(1 / 3).applyMatrix4(m4); if (boxes.some(inB)) { dropped++; continue; } }
        keep.push(A[f * 3], A[f * 3 + 1], A[f * 3 + 2]); n += 3;
      }
      if (n > st) ng.push([st, n - st, gr.materialIndex || 0]);
    }
    if (!dropped) return;
    const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g0.attributes)) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(new (A.constructor)(keep), 1)); for (const [a, c, mi] of ng) g.addGroup(a, c, mi);
    g.boundingSphere = g0.boundingSphere; g.boundingBox = g0.boundingBox;
    ud._tips0.push([o, g0]); o.geometry = g;
  });
}

// [modshop] a rim's color texture as neutral gray detail: luminance only (no hue), normalized around one bright level by the
// texels the rim's own faces use (its UVs: the texture may be an atlas), so a finish multiplied over it reads the same on a
// black, white, green or gold rim; small differences (spoke edges, lettering, machined lips) stay
const RIM_NEUTRAL = new WeakMap();
function rimNeutral(tex, o, opaque = true) {
  if (!tex || typeof document === 'undefined') return null;
  const key = tex.source || tex, ck = opaque ? 'o' : 'a', hit = RIM_NEUTRAL.get(key); if (hit && hit[ck]) return hit[ck];
  const im = tex.image, w0 = im && (im.width || im.naturalWidth), h0 = im && (im.height || im.naturalHeight); if (!w0 || !h0) return null;
  const sc = Math.min(1, 1024 / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * sc)), h = Math.max(1, Math.round(h0 * sc));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true });
  try { x.drawImage(im, 0, 0, w, h); } catch (e) { return null; }
  const D = x.getImageData(0, 0, w, h), d = D.data, lum = (i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
  let n = 0, s1 = 0, s2 = 0; const uv = o && o.geometry && o.geometry.attributes.uv;
  if (uv) { const st = Math.max(1, Math.floor(uv.count / 4000)); for (let i = 0; i < uv.count; i += st) { const u = uv.getX(i) - Math.floor(uv.getX(i)), v = uv.getY(i) - Math.floor(uv.getY(i)); for (const vv of [v, 1 - v]) { const L = lum((Math.min(h - 1, Math.floor(vv * h)) * w + Math.min(w - 1, Math.floor(u * w))) * 4); s1 += L; s2 += L * L; n++; } } }
  if (n < 16) for (let i = 0; i < d.length; i += 16) { const L = lum(i); s1 += L; s2 += L * L; n++; }
  const mean = s1 / n, sd = Math.max(0.06, Math.sqrt(Math.max(0, s2 / n - mean * mean)));
  // (an opaque material ignores the texture's alpha, but the canvas would premultiply it away: a rim texture that is clear
  // where it is painted, the Altezza's, came out black; it is written fully opaque)
  for (let i = 0; i < d.length; i += 4) { const v = Math.round(255 * Math.max(0.55, Math.min(1, 0.92 + 0.05 * Math.max(-3.5, Math.min(1.6, (lum(i) - mean) / sd))))); d[i] = d[i + 1] = d[i + 2] = v; if (opaque) d[i + 3] = 255; }
  x.putImageData(D, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
  t.repeat.copy(tex.repeat); t.offset.copy(tex.offset); t.rotation = tex.rotation; t.center.copy(tex.center); t.channel = tex.channel || 0; t.anisotropy = tex.anisotropy || 4;
  RIM_NEUTRAL.set(key, { ...(hit || {}), [ck]: t }); return t;
}
// [modshop] under a wheel node, the wheel's own metal counts as rim too: a model may draw its spokes and lip in a chrome or
// 'wheel' material (the Altezza's chrome spokes kept their color under any finish); tire, disc and caliper never
const isRim = (o, m) => { const r = (m && m.userData && m.userData.role) || ''; if (/^(tire|disc|caliper|lamp|glass)/.test(r)) return false; return /^rim/i.test(r) || /^(chrome|wheel)$/.test(r) || /rim/i.test(o.name || '') || (r === 'textured' && /(^|:)rim(?!_air)/i.test((m && m.name) || '')); };   // [fun2] (a textured wheel part whose own material is the rim: the Slingshot's)
const _bb = new THREE.Box3(), _wm = new THREE.Matrix4();
function setRims(model, rim, kind) {
  const geo = kind ? RIM_GEO[kind] : null;
  (model.wheels || []).forEach((w, i) => {
    // a fitted wheel model: the original rims are hidden (the tire, disc and caliper stay), the new one scaled to their size
    for (const o of w.userData._rimNew || []) { o.removeFromParent(); for (const m of [].concat(o.material)) m.dispose(); }
    w.userData._rimNew = [];
    const rims = []; w.traverse((o) => { if (o.isMesh && !o.userData._modRim && [].concat(o.material).some((m) => isRim(o, m))) rims.push(o); });
    for (const o of rims) o.visible = o.userData._rimHidden0 ?? o.visible;
    const pure = rims.every((o) => [].concat(o.material).every((m) => isRim(o, m)));   // (a mesh that also holds the tire keeps its rim and gets a refinish)
    if (geo && rims.length && pure) {
      w.updateWorldMatrix(true, true); _wm.copy(w.matrixWorld).invert(); const box = new THREE.Box3();
      for (const o of rims) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _bb.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(_wm, o.matrixWorld)); box.union(_bb); }
      const sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), M = RIM_MODELS[kind];
      const dia = Math.max(sz.y, sz.z) * 0.98, depth = Math.max(0.07, sz.x * 0.5);   // the model's spokes sit mid-barrel: a shallow barrel, pushed out to the old rim's face, puts them near the face
      const mat = new THREE.MeshPhysicalMaterial({ name: 'rim:mod', color: (rim && rim[0]) || '#d8dadd', metalness: rim ? rim[1] : 1, roughness: rim ? rim[2] : 0.08, clearcoat: 0.6, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat); m.name = 'mod_rim'; m.userData._modRim = true; m.castShadow = true; m.receiveShadow = true;
      // spokes face outward on both sides: the side of the car, and whether this wheel node's own X axis points along the car's
      // (a front wheel's node can be turned 180 degrees in the GLB); the model's spoke face is at its -X end once turned
      const side = (model.hubs && model.hubs[i] ? Math.sign(model.hubs[i].position.x) : (i % 2 ? 1 : -1)) || 1;
      const ax = new THREE.Vector3(1, 0, 0).transformDirection(w.matrixWorld), rx = new THREE.Vector3(1, 0, 0).transformDirection(model.root.matrixWorld);
      const out = side * (ax.dot(rx) < 0 ? -1 : 1);
      m.scale.set(-depth / M.depth * out, dia / M.dia, dia / M.dia); m.position.copy(c); m.position.x += out * Math.max(0, sz.x * 0.47 - depth / 2);
      w.add(m); w.userData._rimNew.push(m);
      for (const o of rims) { o.userData._rimHidden0 = o.userData._rimHidden0 ?? o.visible; o.visible = false; }
      return;
    }
    // a refinish: the car's own rims in a new color (per-instance copies of their materials). [modshop] The finish REPLACES
    // the rim's color: its color texture is swapped for a neutral gray copy that keeps only the detail (rimNeutral), its
    // vertex colors and per-texel metal / roughness maps go, so white is white and gold is gold whatever the rim was
    // (a green rim tinted white came out green, a black one tinted gold a dark brown)
    for (const o of rims) {
      if (!o.userData._rim0) o.userData._rim0 = o.material;
      if (o.userData._rimM) { for (const m of [].concat(o.userData._rimM)) m.dispose(); o.userData._rimM = null; }
      if (!rim) { o.material = o.userData._rim0; continue; }
      const out = [].concat(o.userData._rim0).map((m) => {
        if (!m || !isRim(o, m)) return m;
        const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = { ...m.userData };
        if (c.map) c.map = rimNeutral(m.map, o, !m.transparent && !(m.alphaTest > 0)) || null;
        c.color.set(rim[0]); c.metalness = rim[1]; c.roughness = rim[2]; c.metalnessMap = null; c.roughnessMap = null; c.vertexColors = false;
        if (c.emissive) c.emissive.set(0); c.emissiveMap = null;
        if (c.isMeshPhysicalMaterial) { c.clearcoat = rim[1] < 0.6 ? 0.7 : 0.25; c.clearcoatRoughness = 0.06; c.sheen = 0; c.iridescence = 0; }
        if (rim[1] >= 0.95) c.envMapIntensity = Math.max(c.envMapIntensity || 1, 1.6);   // a chrome / polished finish reads as metal, not a dark mirror
        c.needsUpdate = true; return c;
      });
      o.userData._rimM = Array.isArray(o.userData._rim0) ? out : out[0]; o.material = o.userData._rimM;
    }
  });
}

// [modshop] the WHEELS tiles show the wheel itself: each option rendered once, front-on, on its own (a clone of the first
// wheel, tire and all, in a small studio: the garage's reflections, a key and a fill light) -> data URLs, same order as opts
// ({ rim, kind }). The car's own look is put back afterwards.
export function rimThumbs(gl, model, opts, env, size = 128) {
  const w = model && model.wheels && model.wheels[0]; if (!gl || !w) return [];
  const T = new THREE.WebGLRenderTarget(size, size, { samples: 4 }); T.texture.colorSpace = THREE.SRGBColorSpace;
  const S = new THREE.Scene(); S.environment = env || null; if ('environmentIntensity' in S) S.environmentIntensity = 1.8; S.add(new THREE.AmbientLight(0xffffff, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 4.5); key.position.set(0, 2, 1); S.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 2.2); fill.position.set(0, -1, 2); S.add(fill);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10); cam.layers.enableAll();   // (the car's meshes may sit on other layers than 0)
  const side = (model.hubs && model.hubs[0] ? Math.sign(model.hubs[0].position.x) : -1) || -1;
  const prev = gl.getRenderTarget(), cc0 = gl.getClearColor(new THREE.Color()), ca0 = gl.getClearAlpha(), px = new Uint8Array(size * size * 4), out = [], ud = model.userData || {};   // (all in one go: no frame is drawn with a thumbnail's wheels on the car)
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const cx = cv.getContext('2d'), img = cx.createImageData(size, size);
  try {
    for (const o of opts) {
      setRims(model, o.rim || null, o.kind && RIM_GEO[o.kind] ? o.kind : null);
      const c = w.clone(true); c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1); c.updateMatrixWorld(true);
      c.traverse((q) => { if (q.isMesh) q.frustumCulled = false; });
      const box = new THREE.Box3().setFromObject(c), ctr = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
      // the face is on the outside: the wheel node's X axis against the car's (as setRims places a new wheel's spokes)
      w.updateWorldMatrix(true, false); const ax = new THREE.Vector3(1, 0, 0).transformDirection(w.matrixWorld), rx = new THREE.Vector3(1, 0, 0).transformDirection(model.root.matrixWorld);
      const out1 = side * (ax.dot(rx) < 0 ? -1 : 1), r = Math.max(sz.y, sz.z) / 2 * 1.04;
      cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.updateProjectionMatrix();
      cam.position.set(ctr.x + out1 * 3, ctr.y, ctr.z); cam.up.set(0, 1, 0); cam.lookAt(ctr);
      key.position.set(ctr.x + out1 * 2, ctr.y + 2.5, ctr.z + 1.2); fill.position.set(ctr.x + out1 * 2, ctr.y - 1, ctr.z - 1.5);
      S.add(c); gl.setRenderTarget(T); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(S, cam); gl.readRenderTargetPixels(T, 0, 0, size, size, px); S.remove(c);
      for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      cx.putImageData(img, 0, 0); out.push(cv.toDataURL('image/png'));
    }
  } finally {
    gl.setRenderTarget(prev); gl.setClearColor(cc0, ca0); T.dispose();
    const L = ud._rimLook || [null, null]; setRims(model, L[0], L[1]);
  }
  return out;
}

// [modshop] big brakes show: painted calipers in the wheels. A model with its own caliper meshes has them repainted (a
// per-instance copy of the material); one without gets a caliper modelled for it on the node that steers but does not spin.
// [brkfit] fitted to the wheel as drawn (it used to be a flat curved block sized from the wheel's bounding box and pushed
// 18% "inboard" by the sign of the wheel node's own x, which is 0: on every right-hand wheel it went OUTBOARD and stood
// in front of the spokes). Measured in the wheel's own frame (spin-independent): the tire's bead radius is the rim's barrel,
// the rim's spokes in the caliper's radial band set how far out it may come. The caliper hugs the disc's edge (the car's
// own disc, else a rotor added with it, filling the barrel), sits behind the spokes and inside the barrel, rear-top of the
// axle; a rounded four-piston body (round ends, a raised bridge over the disc). No caliper where it cannot sit in a real
// wheel: small wheels (kart, quad, golf cart: < 15 cm bead radius), drum brakes (the CT680), closed aero covers (the
// Cybertruck), a barrel with no room left.
const NO_CALIPER = new Set(['gokart', 'golfcart', 'quad', 'ct680', 'cybertruck']);   // tiny wheels / drum brakes / the Cybertruck's closed aero covers (its own caliper sits behind them)
const _cv = new THREE.Vector3(), _cm = new THREE.Matrix4();
const calGeo = new Map();
function caliperGeometry(r0, r1, t) {
  const key = [r0, r1, t].map((x) => Math.round(x * 1000)).join('/'); if (calGeo.has(key)) return calGeo.get(key);
  const half = Math.min(0.62, Math.asin(Math.min(0.95, 0.105 / r1))), e = (r1 - r0) / 2, rm = (r0 + r1) / 2;   // ~21 cm long
  const body = new THREE.Shape();
  body.absarc(0, 0, r1, -half, half, false);
  body.absarc(rm * Math.cos(half), rm * Math.sin(half), e, half, half + Math.PI, false);       // round end
  body.absarc(0, 0, r0, half, -half, true);
  body.absarc(rm * Math.cos(-half), rm * Math.sin(-half), e, -half + Math.PI, -half + 2 * Math.PI, false);
  const bev = Math.min(0.012, t * 0.18, e * 0.35);
  const g1 = new THREE.ExtrudeGeometry(body, { depth: Math.max(0.005, t - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 14 });
  g1.translate(0, 0, -(t - 2 * bev) / 2);
  // the bridge over the disc's edge: a raised strip along the outer edge, a little longer than half the body
  const bh = half * 0.6, br = new THREE.Shape(); br.absarc(0, 0, r1 + e * 0.28, -bh, bh, false); br.absarc(0, 0, r1 - e * 0.5, bh, -bh, true);
  const g2 = new THREE.ExtrudeGeometry(br, { depth: t * 0.5, bevelEnabled: true, bevelThickness: bev * 0.6, bevelSize: bev * 0.6, bevelSegments: 2, curveSegments: 10 });
  g2.translate(0, 0, -t * 0.25);
  const g = mergeGeos([g1, g2]); g1.dispose(); g2.dispose();
  g.rotateY(Math.PI / 2);   // shape x -> car forward (-z), y -> up, the thickness along the axle (x)
  calGeo.set(key, g); return g;
}
function mergeGeos(list) {
  let n = 0, m = 0; for (const g of list) { n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), ind = []; let o = 0;
  for (const g of list) { const gn = g; const P = gn.attributes.position, N = gn.attributes.normal; pos.set(P.array, o * 3); nor.set(N.array, o * 3);
    if (gn.index) for (let i = 0; i < gn.index.count; i++) ind.push(gn.index.array[i] + o); else for (let i = 0; i < P.count; i++) ind.push(i + o); o += P.count; }
  void m; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ind); return g;
}
const discMat = new THREE.MeshStandardMaterial({ name: 'disc:mod', color: 0x8b8f93, metalness: 1, roughness: 0.42 }), hatMat = new THREE.MeshStandardMaterial({ name: 'disc:modhat', color: 0x3a3c3f, metalness: 0.6, roughness: 0.5 });
/** where a caliper can sit in this wheel (host = the node it hangs on, frame of the wheel): null = it cannot */
export function caliperFit(model, w) {
  const host = w.parent; if (!host) return null;
  w.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(w.matrixWorld).invert(), tir = [], rim = [], disc = [];
  w.traverse((o) => {
    if (!o.isMesh || /^mod_(caliper|disc)/.test(o.name || '')) return;
    const roles = [].concat(o.material || []).map((m) => (m && m.userData && m.userData.role) || String((m && m.name) || '').split(':')[0]);
    const nm = [].concat(o.material || []).map((m) => (m && m.name) || '').join(' ');
    const list = roles.includes('tire') ? tir : roles.includes('caliper') ? null : roles.includes('disc') || /disc|disk|rotor/i.test(nm) ? disc : rim;
    if (!list) return;
    _cm.copy(inv).multiply(o.matrixWorld); const P = o.geometry.attributes.position, A = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { _cv.fromBufferAttribute(P, i).applyMatrix4(_cm); A[i * 3] = _cv.x; A[i * 3 + 1] = _cv.y; A[i * 3 + 2] = _cv.z; }
    A.ix = o.geometry.index ? o.geometry.index.array : null;
    list.push(A);
  });
  if (!tir.length) return null;
  // the wheel's center in its own frame, its outboard side, the tire's bead radius and edges
  let y0 = 9, y1 = -9, z0 = 9, z1 = -9; for (const A of tir) for (let i = 0; i < A.length; i += 3) { y0 = Math.min(y0, A[i + 1]); y1 = Math.max(y1, A[i + 1]); z0 = Math.min(z0, A[i + 2]); z1 = Math.max(z1, A[i + 2]); }
  const cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, rad = (A, i) => Math.hypot(A[i + 1] - cy, A[i + 2] - cz);
  const root = model.root; root.updateMatrixWorld(true); w.getWorldPosition(_cv); root.worldToLocal(_cv);
  const s = Math.sign(_cv.x) || 1;
  let R = 0; for (const A of tir) for (let i = 0; i < A.length; i += 3) R = Math.max(R, rad(A, i));
  let r0 = 9, xin = 9, xout = -9; for (const A of tir) for (let i = 0; i < A.length; i += 3) { const r = rad(A, i); if (r > 0.3 * R && r < r0) r0 = r; const x = s * A[i]; if (x < xin) xin = x; if (x > xout) xout = x; }
  // the barrel's inside: going in from the bead, the rings of rim surface that run across most of the wheel's width
  let rb = r0 - Math.max(0.012, 0.045 * r0);
  { const NR = Math.ceil(r0 * 0.6 / 0.003), NX = 48, occ2 = new Uint8Array(NR * NX), dx = (xout - xin) / NX;
    for (const A of rim) {
      const n = A.ix ? A.ix.length / 3 : A.length / 9, st = Math.max(1, Math.floor(n / 40000));
      for (let f = 0; f < n; f += st) {
        let ra = 9, rz = -9, xa = 9, xz = -9;
        for (let k = 0; k < 3; k++) { const i = (A.ix ? A.ix[f * 3 + k] : f * 3 + k) * 3, r = rad(A, i), x = s * A[i]; ra = Math.min(ra, r); rz = Math.max(rz, r); xa = Math.min(xa, x); xz = Math.max(xz, x); }
        if (rz < r0 * 0.4 || ra > r0 + 0.01 || rz - ra > 0.03) continue;   // (the barrel is a surface of nearly one radius)
        const k0 = Math.max(0, Math.floor((r0 - rz) / 0.003)), k1 = Math.min(NR - 1, Math.floor((r0 - ra) / 0.003));
        const b0 = Math.max(0, Math.floor((xa - xin) / dx)), b1 = Math.min(NX - 1, Math.floor((xz - xin) / dx));
        for (let k = k0; k <= k1; k++) for (let b = b0; b <= b1; b++) occ2[k * NX + b] = 1;
      }
    }
    let k = 0, found = -1;
    const frac = (k) => { let c = 0; for (let b = 0; b < NX; b++) c += occ2[k * NX + b]; return c / NX; };
    while (k < NR && frac(k) < 0.4 && k * 0.003 < 0.03) k++;          // a rim lip drawn a little inside the bead
    while (k < NR && frac(k) >= 0.4) { found = k; k++; }
    if (found >= 0) rb = Math.min(rb, r0 - (found + 1) * 0.003 - 0.004);
  }
  // the disc: the car's own (its radius and where it sits), else one added to fill the barrel
  let rd = 0, dx0 = 9, dx1 = -9; for (const A of disc) for (let i = 0; i < A.length; i += 3) { rd = Math.max(rd, rad(A, i)); dx0 = Math.min(dx0, s * A[i]); dx1 = Math.max(dx1, s * A[i]); }
  const own = rd > 0.08 && rd < rb;
  if (!own) rd = rb - 0.03;
  const r1 = Math.min(rd + 0.014, rb - 0.01), r0c = r1 - Math.min(0.085, Math.max(0.05, 0.3 * r1));
  // what of the rim stands in the caliper's band, axially (5 mm bins, whole triangles: a big flat spoke back has its vertices
  // outside the band): from the rim's face inward, the first clear gap is behind the spokes
  const B0 = xin - 0.06, NB = Math.max(1, Math.ceil((xout + 0.02 - B0) / 0.005)), occ = new Uint8Array(NB), lo = r0c - 0.005, hi = rb - 0.002;
  let face = -9;
  for (const A of rim) {
    const n = A.ix ? A.ix.length / 3 : A.length / 9, st = Math.max(1, Math.floor(n / 40000));
    for (let f = 0; f < n; f += st) {
      let ra = 9, rz = -9, xa = 9, xz = -9;
      for (let k = 0; k < 3; k++) { const i = (A.ix ? A.ix[f * 3 + k] : f * 3 + k) * 3, r = rad(A, i), x = s * A[i]; ra = Math.min(ra, r); rz = Math.max(rz, r); xa = Math.min(xa, x); xz = Math.max(xz, x); }
      if (ra < rb) face = Math.max(face, xz);
      if (rz < lo || ra > hi) continue;
      for (let q = Math.max(0, Math.floor((xa - B0) / 0.005)); q <= Math.min(NB - 1, Math.floor((xz - B0) / 0.005)); q++) occ[q] = 1;
    }
  }
  let q = NB - 1; while (q >= 0 && !occ[q]) q--;          // the outermost rim surface in the band (the spokes' face)
  let back = xout - 0.02, gap = 0;
  if (q >= 0) { while (q >= 0 && occ[q]) q--; back = B0 + (q + 1) * 0.005; let g = q; while (g >= 0 && !occ[g]) g--; gap = (q - g) * 0.005; }
  else gap = xout - B0;                                     // nothing in the band: an open wheel
  const out = back - 0.006;
  let t = Math.min(0.085, gap - 0.012), xc = out - t / 2;
  if (own) { const dc = (dx0 + dx1) / 2; t = Math.min(0.085, Math.max(0.035, 2 * (out - dc))); xc = Math.min(dc, out - t / 2); }
  return { s, cy, cz, r0, rb, rd, own, r0c, r1, out, t, xc, xin, xout, face, back, gap, ok: r0 >= 0.15 && t >= 0.035 && r0c > 0.05 };
}
function setCalipers(model, color, carId) {
  const ud = model.userData || (model.userData = {});
  for (const o of ud._calM || []) { o.removeFromParent(); if (!/^mod_caliper/.test(o.name)) o.geometry.dispose(); }
  ud._calM = [];
  for (const [o, m0] of ud._cal0 || []) { if (o.material !== m0) { o.material.dispose && o.material.dispose(); o.material = m0; } }
  ud._cal0 = []; ud._calFit = [];
  if (!color) return;
  const own = []; model.root.traverse((o) => { if (o.isMesh && [].concat(o.material || []).some((m) => m && m.userData && m.userData.role === 'caliper')) own.push(o); });
  if (own.length) {
    for (const o of own) { const m0 = o.material, c = (Array.isArray(m0) ? m0 : [m0]).map((m) => { if (!m || !m.userData || m.userData.role !== 'caliper') return m; const k = m.clone(); k.onBeforeCompile = m.onBeforeCompile; k.customProgramCacheKey = m.customProgramCacheKey; k.color = new THREE.Color(color); k.map = null; return k; }); ud._cal0.push([o, m0]); o.material = Array.isArray(m0) ? c : c[0]; }
    return;
  }
  if (NO_CALIPER.has(carId || model.id)) return;
  const mat = ud._calMat || (ud._calMat = new THREE.MeshPhysicalMaterial({ name: 'caliper:mod', metalness: 0.15, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }));
  mat.color.set(color);
  const ws = model.wheels || [];
  for (const w of ws) { let F = null; if (w && w.parent) { try { F = caliperFit(model, w); } catch (e) { F = null; } } ud._calFit.push(F); }
  // an axle is fitted on both sides or neither (one side's spokes a few mm thicker must not leave it with one caliper)
  for (const a of [0, 2]) { const L = ud._calFit[a], R = ud._calFit[a + 1]; if (L && R && (!L.ok || !R.ok)) L.ok = R.ok = false; }
  ws.forEach((w, j) => {
    const F = ud._calFit[j];
    if (!F || !F.ok) return;
    const host = w.parent, t = F.t, xc = F.xc;
    // the caliper on the carrier (steers, never spins), rear-top of the axle
    const m = new THREE.Mesh(caliperGeometry(F.r0c, F.r1, t), mat); m.name = 'mod_caliper'; m.castShadow = false; m.receiveShadow = true;
    _cv.set(F.s * xc, F.cy, F.cz).applyMatrix4(w.matrix); m.position.copy(_cv);
    m.rotation.x = Math.PI * 0.72;   // the shape's front (0 deg) turned up and back: centered ~130 deg, behind the top of the wheel
    host.add(m); ud._calM.push(m);
    if (!F.own) {
      // the rotor that comes with the kit, on the spinning wheel, in the caliper's slot: a vented disc and its darker hat
      const dg = new THREE.CylinderGeometry(F.rd, F.rd, 0.026, 40, 1, false); dg.rotateZ(Math.PI / 2);
      const d = new THREE.Mesh(dg, discMat); d.name = 'mod_disc'; d.position.set(F.s * xc, F.cy, F.cz); d.receiveShadow = true;
      const hg = new THREE.CylinderGeometry(F.rd * 0.5, F.rd * 0.5, 0.05, 24, 1, false); hg.rotateZ(Math.PI / 2);
      const hm = new THREE.Mesh(hg, hatMat); hm.name = 'mod_disc_hat'; hm.position.set(F.s * (xc + 0.02), F.cy, F.cz);
      w.add(d); w.add(hm); ud._calM.push(d, hm);
    }
  });
}

// [modshop] tires and stance you can see. A tire step changes the sidewall: the tire's inner (bead) radius moves out toward
// its tread while the outer radius stays (a lower profile), and the rims grow to meet it (a bigger wheel in the same
// tire diameter); the tread's look follows the compound (a semi-slick is nearly smooth and a little glossier). Coilovers
// add negative camber (hub z rotation, the top of each wheel leaning in). Per instance: the shared GLB geometry is cloned
// before it is bent and put back when the step comes off.
const TIRE_LOOK = { sport: { k: 0.2, rough: 0.92, nrm: 0.9 }, drift: { k: 0.12, rough: 0.8, nrm: 0.75 }, semi: { k: 0.36, rough: 0.62, nrm: 0.25 }, street: { k: -0.08, rough: 1, nrm: 1 } };
const roleOf = (m) => (m && m.userData && m.userData.role) || String((m && m.name) || '').split(':')[0];
function setStance(model, tire, camber) {
  const ud = model.userData || (model.userData = {});
  // undo the last look
  for (const [o, g0, m0] of ud._tire0 || []) { if (o.geometry !== g0) { o.geometry.dispose(); o.geometry = g0; } if (m0 && o.material !== m0) { o.material.dispose && o.material.dispose(); o.material = m0; } }
  for (const [o, s0] of ud._rimS || []) o.scale.copy(s0);
  ud._tire0 = []; ud._rimS = [];
  for (const h of model.hubs || []) if (h) h.rotation.z = 0;
  const T = TIRE_LOOK[tire]; ud._tireK = 1;
  if (T) for (const w of model.wheels || []) {
    if (!w) continue;
    const tires = [], rims = []; w.traverse((o) => { if (!o.isMesh) return; const r = [].concat(o.material || []).map(roleOf); if (r.includes('tire')) tires.push(o); else if (r.includes('rim') || /^mod_rim/.test(o.name || '')) rims.push(o); });
    for (const o of tires) {
      const g0 = o.geometry, P0 = g0.attributes.position; let R = 0, r0 = 9;
      for (let i = 0; i < P0.count; i++) { const rr = Math.hypot(P0.getY(i), P0.getZ(i)); if (rr > R) R = rr; if (rr < r0) r0 = rr; }
      if (!(R > 0.15 && r0 > 0.05 && R - r0 > 0.03)) continue;
      const r1 = Math.max(r0 * 0.85, Math.min(R - 0.03, r0 + (R - r0) * T.k)), g = g0.clone(), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i), rr = Math.hypot(y, z); if (rr < 1e-6) continue; const s = (rr - r0) / (R - r0), n = r1 + s * (R - r1), f = n / rr; P.setY(i, y * f); P.setZ(i, z * f); }
      P.needsUpdate = true; g.computeVertexNormals();
      const m0 = o.material, mats = [].concat(m0).map((m) => { if (roleOf(m) !== 'tire') return m; const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.roughness = Math.min(1, (m.roughness ?? 0.9) * T.rough); if (c.normalScale) c.normalScale = m.normalScale.clone().multiplyScalar(T.nrm); return c; });
      ud._tire0.push([o, g0, m0]); o.geometry = g; o.material = Array.isArray(m0) ? mats : mats[0];
      ud._tireK = r1 / r0;
    }
    if (ud._tireK && ud._tireK !== 1) for (const o of rims) { ud._rimS.push([o, o.scale.clone()]); o.scale.y *= ud._tireK; o.scale.z *= ud._tireK; }
  }
  if (camber) (model.hubs || []).forEach((h, j) => { if (!h) return; const side = Math.sign(h.position.x) || (j % 2 ? 1 : -1); h.rotation.z = side * camber * Math.PI / 180; });
}
/** [modshop] a short signature of what the car shows (the parts added, ride height, camber, tires, rims, calipers): the MOD
 *  SHOP compares it before / after a step to say "no visible change on this car", the visual audit to list such steps */
export function visualSig(model) {
  if (!model) return '';
  const ud = model.userData || {}, out = [];
  for (const o of ud._modParts || []) { let n = 0; o.traverse((m) => { if (m.isMesh) n++; }); out.push(o.name + ':' + n); }
  out.push('drop:' + (model.rideDrop || 0).toFixed(3));
  out.push('cam:' + (model.hubs || []).map((h) => (h ? h.rotation.z : 0).toFixed(3)).join(','));
  out.push('tire:' + (ud._tire0 || []).length + ':' + (ud._tireK || 1).toFixed(3));
  out.push('cal:' + (ud._calM || []).length + ':' + (ud._cal0 || []).length);
  const rims = []; (model.wheels || []).forEach((w) => w && w.traverse((o) => { if (o.isMesh && (/^mod_rim/.test(o.name || '') || [].concat(o.material || []).some((m) => roleOf(m) === 'rim'))) rims.push((o.visible ? 1 : 0) + [].concat(o.material).map((m) => (m && m.color ? m.color.getHexString() : '')).join('')); }));
  out.push('rim:' + rims.slice(0, 6).join('|'));
  return out.join(' ');
}

// [modshop] the car's own spoiler / wing comes off when an aftermarket one goes on. It is found by what it is, not by
// name: on the rear of the car, above the tail lights, the faces of the outer skin are grouped into connected pieces
// (vertices welded by position); a piece is factory aero when most of it floats over the trunk lid (a ray down from just
// under its faces meets the lid 1.5-60 cm below). The lid itself, the rear glass and a ducktail molded into the lid have
// nothing under them and stay. Per instance: the meshes get their own index (the GLB's buffers are shared), restored
// when the aftermarket part comes off. The pieces found are cached per car.
const _ac = new THREE.Vector3(), _am = new THREE.Matrix4();
function factoryAero(model, body, F, cast) {
  if (F.aero !== undefined) return F.aero;
  const out = [];   // [meshName, Set(face)]
  let lampTop = -9; body.traverse((o) => { if (!o.isMesh || ![].concat(o.material || []).some((m) => roleOf(m) === 'lamp_tail' || roleOf(m) === 'glass_red')) return; o.geometry.computeBoundingBox(); _am.copy(body.matrixWorld).invert().multiply(o.matrixWorld); const b = o.geometry.boundingBox.clone().applyMatrix4(_am); lampTop = Math.max(lampTop, b.max.y); });
  const yMin = lampTop > 0 ? lampTop + 0.02 : deckEdge(F).y - 0.3, zMin = F.rear - 0.95;
  for (const o of model.userData._skinM || []) {
    const g = o.geometry, idx = g.index; if (!idx) continue;
    const P = g.attributes.position, A = idx.array, nf = A.length / 3;
    _am.copy(body.matrixWorld).invert().multiply(o.matrixWorld);
    // faces in the region, then pieces: union-find over welded vertex positions
    const faces = [], cen = [];
    for (let f = 0; f < nf; f++) {
      _ac.set(0, 0, 0); for (let k = 0; k < 3; k++) { const i = A[f * 3 + k]; _ac.x += P.getX(i); _ac.y += P.getY(i); _ac.z += P.getZ(i); }
      _ac.multiplyScalar(1 / 3).applyMatrix4(_am); if (_ac.z > zMin && _ac.y > yMin) { faces.push(f); cen.push(_ac.x, _ac.y, _ac.z); }
    }
    if (faces.length < 6) continue;
    const key = new Map(), par = []; const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const vid = (i) => { const k = Math.round(P.getX(i) * 2000) + ',' + Math.round(P.getY(i) * 2000) + ',' + Math.round(P.getZ(i) * 2000); let v = key.get(k); if (v === undefined) { v = par.length; par.push(v); key.set(k, v); } return v; };
    const fv = faces.map((f) => [vid(A[f * 3]), vid(A[f * 3 + 1]), vid(A[f * 3 + 2])]);
    for (const [a, b, c] of fv) { const ra = find(a), rb = find(b), rc = find(c); par[rb] = ra; par[find(rc)] = ra; }
    const comp = new Map(); fv.forEach((v, j) => { const r = find(v[0]); (comp.get(r) || comp.set(r, []).get(r)).push(j); });
    for (const js of comp.values()) {
      if (js.length < 4 || js.length > faces.length * 0.75) continue;
      let z0 = 9, z1 = -9; for (const j of js) { const z = cen[j * 3 + 2]; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      if (z1 - z0 > 0.6) continue;   // a whole trunk lid / hatch is long; a wing, its stands or a spoiler lip are not
      const step = Math.max(1, Math.floor(js.length / 8)); let n = 0, fl = 0;
      for (let t = 0; t < js.length && n < 8; t += step) {
        const j = js[t], x = cen[j * 3], y = cen[j * 3 + 1], z = cen[j * 3 + 2]; n++;
        const h = cast([x, y - 0.012, z], [0, -1, 0], 0.6); if (h && /^(paint|paint2|plastic|carbon|coloured|textured)$/.test(h.role) && y - h.p.y > 0.015 && h.p.y > yMin - 0.05) fl++;   // what is under it is the lid (at the tail lights' height or above), not the trunk's floor under a lid panel
      }
      if (n && fl / n >= 0.6) { let e = out.find((q) => q[0] === o); if (!e) out.push(e = [o, new Set()]); for (const j of js) e[1].add(faces[j]); }
    }
  }
  F.aeroN = out.reduce((a, [, s]) => a + s.size, 0);
  if (F.aeroN > 6000) { F.aeroN = 0; return (F.aero = []); }   // that much is body (a whale tail, an engine lid), not a bolt-on: keep it
  return (F.aero = out.map(([o, s]) => [o.name, s]));
}
function setFactoryAero(model, body, F, cast, hide) {
  const ud = model.userData || (model.userData = {});
  for (const [o, g0] of ud._aero0 || []) if (o.geometry !== g0) o.geometry = g0;
  ud._aero0 = [];
  if (!hide || !cast) return 0;
  const list = factoryAero(model, body, F, cast); if (!list.length) return 0;
  for (const [name, drop] of list) {
    const o = (ud._skinM || []).find((m) => m.name === name); if (!o) continue;
    const g0 = o.geometry, A = g0.index.array, g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g0.attributes)) g.setAttribute(k, a);
    const groups = g0.groups.length ? g0.groups : [{ start: 0, count: A.length, materialIndex: 0 }], out = []; let n = 0;
    for (const gr of groups) { const st = n; for (let f = gr.start / 3; f < (gr.start + gr.count) / 3; f++) if (!drop.has(f)) { out.push(A[f * 3], A[f * 3 + 1], A[f * 3 + 2]); n += 3; } if (n > st) g.addGroup(st, n - st, gr.materialIndex || 0); }
    g.setIndex(new THREE.BufferAttribute(new (A.constructor)(out), 1));
    g.boundingSphere = g0.boundingSphere; g.boundingBox = g0.boundingBox;
    ud._aero0.push([o, g0]); o.geometry = g;
  }
  return F.aeroN || 0;
}

export function dressCar(model, car, L = {}) {
  if (!model || !model.root || !car || car.id === 'proto') return;
  const body = model.body || model.root, ud = model.userData || (model.userData = {});
  for (const o of ud._modParts || []) { o.removeFromParent(); o.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); }
  ud._modParts = [];
  setStance(model, null, 0);   // [modshop] the last tire / camber look comes off first (the rims are measured unscaled)
  setStockTips(model, body, null, false);   // [modshop] the stock exhaust tips come back (before the aero: put back in the reverse order)
  setFactoryAero(model, body, null, null, false);   // [modshop] and the factory wing comes back until an aftermarket one is fitted again
  let F = null; const need = L.wing || L.lip || L.skirts || L.diffuser || L.drop || L.roof || L.fmic || L.hood || L.tip;
  if (need) { try { F = scan(model, car); } catch (e) { console.warn('[career] fit', e); } }
  // ride height: the body drops, the wheels stay on the road; never more than the gap over the tires allows
  let drop = 0;
  if (L.drop && F) {   // the gap between each fender lip and the top of its tire as drawn (the wheel meshes' own height, not the nominal radius)
    model.root.updateMatrixWorld(true); body.position.y = 0; body.updateMatrixWorld(true);
    const gap = Math.min(...F.arch.map((a, j) => { const w = model.wheels && model.wheels[j]; if (!w || a > 5) return 9; const top = new THREE.Box3().setFromObject(w).max.y; return body.localToWorld(_v.set(0, a, 0)).y - top; }));
    drop = Math.max(0, Math.min(L.drop, (Number.isFinite(gap) ? gap : L.drop) + 0.025));   // up to 2.5 cm of tuck: the tire top slips behind the fender lip, as on a stanced car
  }
  model.rideDrop = drop;
  if (body !== model.root) body.position.y = -drop;   // (CarFX re-sets it every frame: heave - rideDrop)
  const add = (o) => { if (o) { body.add(o); ud._modParts.push(o); } };
  let cast = null; if (F && (L.wing || L.roof || L.skirts || L.hood || L.lip || L.fmic || L.tip)) { try { cast = rayCtx(model, body, F); } catch (e) { console.warn('[modshop] ray', e); } }
  ud._modMiss = [];   // [modshop] parts asked for that could not be fitted well on this car (hidden): the audit reads this
  const want = (k, o) => { if (!o) ud._modMiss.push(k); add(o); };
  if (F) {
    // [modshop] an aftermarket wing / ducktail / lip spoiler takes the car's own off first (its feet then find the lid)
    ud._aeroHidden = setFactoryAero(model, body, F, cast, !!L.wing);
    if (L.wing) { const wg = buildWing(F, L.wing, cast, (model.paintMaterials || [])[0]); want('wing', wg); if (!wg) ud._aeroHidden = setFactoryAero(model, body, F, cast, false); }
    if (L.lip) want('lip', buildLip(F, cast));
    if (L.skirts) want('skirts', buildSkirts(F, cast));
    if (L.diffuser) want('diffuser', buildDiffuser(F, car.exhausts));
    if (L.roof) want('roof', buildRoof(F, L.roof, cast, (model.paintMaterials || [])[0]));
    if (L.hood) want('hood', buildVent(F, cast));
    if (L.fmic) { const fm = buildFmic(F, cast); want('fmic', fm); if (!fm && !L.hood) { const v = buildVent(F, cast); if (v) { add(v); ud._modMiss = ud._modMiss.filter((k) => k !== 'fmic'); } } }   // [modshop] closed bumper: the turbo shows as a vented hood
  }
  if (L.tip && F && typeof document !== 'undefined') { const t = buildTips(model, body, F, car, L.tip, cast); want('tips', t); if (t) setStockTips(model, body, F, true); }
  setRims(model, L.rim || null, L.rimModel && RIM_GEO[L.rimModel] ? L.rimModel : null); ud._rimLook = [L.rim || null, L.rimModel && RIM_GEO[L.rimModel] ? L.rimModel : null];
  setCalipers(model, L.caliper || null, car.id);   // [modshop] [brkfit]
  setStance(model, L.tire || null, L.camber || 0);   // [modshop] tire profile / tread, camber
  ud._modDirty = true;
}
