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
  const fit = { W, front, rear, fz, fyb, deck, deckN, rb, sx, sy, sillX, s0, s1, arch, zF, zR, r, roofY: roof[re], roofZ: L0 + (re + 1) / RN * LL, roofTop: rTop, roofP: roof, RN, L0, LL };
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
    return (TIPM.ti = new THREE.MeshPhysicalMaterial({ name: 'tip:ti', vertexColors: true, metalness: 1, roughness: 0.22, clearcoat: 0.3 }));
  }
  if (kind === 'black') return (TIPM.black = new THREE.MeshPhysicalMaterial({ name: 'tip:black', color: 0x18181a, metalness: 0.3, roughness: 0.6 }));
  return (TIPM.big = new THREE.MeshPhysicalMaterial({ name: 'tip:polished', color: 0xe6e8ea, metalness: 1, roughness: 0.12 }));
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
// GT wing (aluminum plate stands), swan neck (the blade hung from carbon necks over its top) or a low street wing
function buildWing(F, kind) {
  const G = new THREE.Group(); G.name = 'mod_wing';
  const e = deckEdge(F), swan = kind === 'swan', street = kind === 'street';
  // the deck's own width where the wing stands (bins still within 12 cm of the deck's top), end plates inside the body line
  let bx0 = NB, bx1 = -1; for (let b = 0; b < NB; b++) if (F.deck[b * F.deckN + e.k] > e.y - 0.12) { bx0 = Math.min(bx0, b); bx1 = Math.max(bx1, b); }
  const deckW = bx1 >= bx0 ? (bx1 - bx0 + 1) / NB * F.W : F.W * 0.8;
  const span = Math.min(deckW * (street ? 0.8 : 0.9) - 0.04, F.W * 0.86, 1.65), chord = swan ? 0.3 : street ? 0.2 : 0.26, rise = swan ? 0.3 : street ? 0.13 : 0.22, aoa = street ? 0.08 : 0.13;
  const zW = Math.min(e.z - chord * 0.6, F.rear + 0.03 - chord), yW = e.y + rise;   // the blade over the tail, its trailing edge about level with the bumper
  const blade = sideways(airfoil(chord, 0.12, street ? 0.04 : 0.06), span, { bevel: true }); blade.rotateX(-aoa);
  const bl = mesh(blade, carbon(), 'mod_wing_blade'); bl.position.set(0, yW, zW); G.add(bl);
  for (const sgn of [-1, 1]) {   // end plates
    const s = new THREE.Shape([new THREE.Vector2(-0.03, -0.065), new THREE.Vector2(chord + 0.03, -0.035), new THREE.Vector2(chord + 0.02, street ? 0.05 : 0.075), new THREE.Vector2(0.02, street ? 0.04 : 0.055)]);
    const p = mesh(plate(s, 0.006), carbon(), 'mod_wing_plate'); p.position.set(sgn * (span / 2 + 0.003), yW, zW); G.add(p);
  }
  for (const sgn of [-1, 1]) {
    const x = sgn * span * 0.3;
    if (!swan) {   // tapered plates from the deck to the blade's underside
      const zs = zW + chord * 0.25, yb = deckY(F, x, zs), h = yW - yb - 0.01;
      const s = new THREE.Shape([new THREE.Vector2(-0.06, -0.01), new THREE.Vector2(0.07, -0.01), new THREE.Vector2(0.05, h), new THREE.Vector2(-0.03, h)]);
      const st = mesh(plate(s, 0.008), alu(), 'mod_wing_stand'); st.position.set(x, yb, zs); G.add(st);
      const foot = mesh(new THREE.BoxGeometry(0.03, 0.012, 0.15), alu(), 'mod_wing_foot'); foot.position.set(x, yb + 0.002, zs + 0.005); G.add(foot);
    } else {       // goose necks: up from the deck ahead of the blade, over its top, down onto the upper surface
      const zb = zW - 0.06, yb = deckY(F, x, zb), top = yW - yb, zt = chord * 0.42 + 0.06, pts = [];
      for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t;   // cubic bezier (0,0) (0.01, 0.75 top) (zt-0.05, top+0.16) (zt, top+0.02)
        pts.push(new THREE.Vector2(3 * u * u * t * 0.01 + 3 * u * t * t * (zt - 0.05) + t * t * t * zt, 3 * u * u * t * top * 0.75 + 3 * u * t * t * (top + 0.16) + t * t * t * (top + 0.02))); }
      const st = mesh(plate(strip(pts, 0.032), 0.01), carbon(), 'mod_wing_neck'); st.position.set(x, yb, zb); G.add(st);
      const foot = mesh(new THREE.BoxGeometry(0.035, 0.012, 0.09), alu(), 'mod_wing_foot'); foot.position.set(x, yb + 0.002, zb); G.add(foot);
    }
  }
  return G;
}
function buildLip(F) {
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
function buildSkirts(F) {
  const G = new THREE.Group(), len = F.s1 - F.s0; G.name = 'mod_skirts';
  if (!(len > 0.6)) return null;
  const yb = Math.min(...Array.from(F.sy).filter((v) => v < 5)), x0 = F.sillX;
  for (const sgn of [-1, 1]) {
    const s = new THREE.Shape([new THREE.Vector2(0, 0.035), new THREE.Vector2(len, 0.035), new THREE.Vector2(len - 0.04, -0.035), new THREE.Vector2(0.04, -0.035)]);
    const g = plate(s, 0.028); const m = mesh(g, carbon(), 'mod_skirt'); m.position.set(sgn * (x0 + 0.004), yb + 0.005, F.s0); G.add(m);
  }
  return G;
}
function buildDiffuser(F, exhausts) {
  const half = F.W * 0.34, yC = lerpBins(F.rb, 0, F.W, (v) => v > 5); if (!(yC < 1)) return null;
  const G = new THREE.Group(); G.name = 'mod_diffuser';
  // a carbon tray under the bumper whose rear third kicks up (the expansion ramp), with strakes standing 7 cm below the
  // bumper line at the back: what is seen from behind is the ramp's mouth and the fins, like a real bolt-on diffuser
  const depth = 0.42, z1 = F.rear - 0.015, z0 = z1 - depth, low = 0.075, yT = yC - 0.012;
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
// [career] roof parts at the roof's trailing edge: vortex generators (a row of small fins) or a roof spoiler blade
function buildRoof(F, kind) {
  if (!(F.roofY > 0.5)) return null;
  const G = new THREE.Group(), w = Math.min(F.W * 0.62, 1.2); G.name = 'mod_roof';
  if (kind === 'vortex') {
    for (let i = 0; i < 9; i++) {
      const x = -w / 2 + i * w / 8, s = new THREE.Shape([new THREE.Vector2(-0.1, 0), new THREE.Vector2(0.03, 0), new THREE.Vector2(0.03, 0.055)]);
      const fin = mesh(plate(s, 0.004), carbon(), 'mod_vortex'); fin.position.set(x, F.roofY - 0.004, F.roofZ - 0.03); fin.rotation.y = (i % 2 ? 1 : -1) * 0.2; G.add(fin);
    }
  } else {
    const s = new THREE.Shape([new THREE.Vector2(-0.04, 0), new THREE.Vector2(0.17, -0.035), new THREE.Vector2(0.18, -0.026), new THREE.Vector2(-0.03, 0.012)]);
    const b = mesh(sideways(s, w * 1.05, { bevel: true }), carbon(), 'mod_roofwing'); b.position.set(0, F.roofY - 0.006, F.roofZ - 0.02); G.add(b);
  }
  return G;
}
// [career] a vented hood: a carbon louver panel let into the hood's center, laid on the hood's own slope (the body's
// center-line profile between the front axle and the windshield)
function buildVent(F) {
  const hz = (z) => { const f = (z - F.L0) / F.LL * F.RN - 0.5, i = Math.max(0, Math.min(F.RN - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i)); return F.roofP[i] + (F.roofP[i + 1] - F.roofP[i]) * t; };
  const z0 = F.zF + 0.12, z1 = z0 + 0.34, y0 = hz(z0), y1 = hz(z1); if (!(y0 > 0.4 && y1 > 0.4) || Math.abs(y1 - y0) > 0.25) return null;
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
function buildFmic(F) {
  const yC = lerpBins(F.fyb, 0, F.W, (v) => v > 5), zC = lerpBins(F.fz, 0, F.W, (v) => v > 5); if (!(yC < 1) || !(zC < 5)) return null;
  const G = new THREE.Group(), w = F.W * 0.6, hgt = 0.17; G.name = 'mod_fmic';
  const core = mesh(new THREE.BoxGeometry(w, hgt, 0.06), fmicMat(), 'mod_fmic_core'); core.position.set(0, yC + 0.05 + hgt / 2, zC + 0.11); G.add(core);
  for (const sgn of [-1, 1]) { const tank = mesh(new THREE.BoxGeometry(0.07, hgt + 0.02, 0.07), alu(), 'mod_fmic_tank'); tank.position.set(sgn * (w / 2 + 0.035), core.position.y, core.position.z); G.add(tank); }
  return G;
}
// [career] tow straps (front right, rear left) and mud flaps behind each wheel
function buildHooks(F) {
  const G = new THREE.Group(), red = new THREE.MeshPhysicalMaterial({ name: 'misc:towstrap', color: 0xd0141c, roughness: 0.75, sheen: 0.6 }); G.name = 'mod_hooks';
  const yF = lerpBins(F.fyb, F.W * 0.22, F.W, (v) => v > 5), zF = lerpBins(F.fz, F.W * 0.22, F.W, (v) => v > 5), yR = lerpBins(F.rb, -F.W * 0.22, F.W, (v) => v > 5);
  const strap = () => { const g = new THREE.TorusGeometry(0.05, 0.007, 6, 18); g.scale(0.55, 1, 1.6); g.rotateY(Math.PI / 2); return g; };
  if (yF < 1 && zF < 5) { const m = mesh(strap(), red, 'mod_hook'); m.position.set(F.W * 0.22, yF + 0.02, zF - 0.025); G.add(m); }
  if (yR < 1) { const m = mesh(strap(), red, 'mod_hook'); m.position.set(-F.W * 0.22, yR + 0.02, F.rear + 0.02); G.add(m); }
  return G;
}
function buildFlaps(F, car) {
  const G = new THREE.Group(), mat = new THREE.MeshPhysicalMaterial({ name: 'plastic:flap', color: 0x111113, roughness: 0.8 }); G.name = 'mod_flaps';
  const ww = (car.dims && car.dims.wheelWidth) || 0.24, top = Math.min(...Array.from(F.sy).filter((v) => v < 5)) + 0.03;
  (car.wheels || []).forEach((w) => {
    const hgt = Math.min(0.32, Math.max(0.22, top + 0.1 - 0.08)); if (!(top < 0.6)) return;
    const m = mesh(new THREE.BoxGeometry(ww + 0.03, hgt, 0.006), mat, 'mod_flap'); m.position.set(w[0] + Math.sign(w[0]) * 0.01, 0.08 + hgt / 2, w[2] + F.r + 0.06); G.add(m);
  });
  return G;
}
// [career] underglow: a soft additive pool of light on the ground under the car (no light source: free on every tier)
let GLOW_TEX = null;
function buildGlow(car, hex) {
  if (typeof document === 'undefined') return null;
  if (!GLOW_TEX) { const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = Math.abs((x + 0.5) / S * 2 - 1), v = Math.abs((y + 0.5) / S * 2 - 1), q = Math.max(0, 1 - Math.hypot(Math.max(0, u - 0.45) / 0.55, Math.max(0, v - 0.55) / 0.45)), a = Math.round(255 * q * q); const o = (y * S + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = a; }
    g.putImageData(img, 0, 0); GLOW_TEX = new THREE.CanvasTexture(c); }
  const d = car.dims || {}, geo = new THREE.PlaneGeometry((d.width || 1.8) * 1.25, (d.length || 4.5) * 1.05); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: GLOW_TEX, color: new THREE.Color(hex).multiplyScalar(1.8), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  m.name = 'mod_glow'; m.position.y = 0.025; m.renderOrder = 2; m.castShadow = false; m.receiveShadow = false; m.userData.noShadow = true; m.raycast = () => {};
  return m;
}
// [career] window tint (per-instance copies of the car's glass, darker) and smoked tail lights (the lamp lenses darkened in place)
function setTint(model, t) {
  model.body && model.body.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = [].concat(o.material); if (!mats.some((m) => m && m.userData && m.userData.role === 'glass')) return;
    if (!o.userData._glass0) o.userData._glass0 = o.material;
    if (o.userData._glassM) { for (const m of [].concat(o.userData._glassM)) if (!mats.includes(m) || true) m !== o.userData._glass0 && m.dispose && m.dispose(); o.userData._glassM = null; }
    if (!t) { o.material = o.userData._glass0; return; }
    const out = [].concat(o.userData._glass0).map((m) => { if (!m || !m.userData || m.userData.role !== 'glass') return m; const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = { ...m.userData };
      c.opacity = Math.min(0.97, m.opacity + (0.97 - m.opacity) * t); c.color.multiplyScalar(1 - 0.6 * t); return c; });
    o.userData._glassM = Array.isArray(o.userData._glass0) ? out : out[0]; o.material = o.userData._glassM;
  });
}
function setTails(model, smoked) {
  const L = model.lightMaterials || {};
  for (const m of [...(L.tail || []), ...(L.redGlass || [])]) {
    if (!m || !m.color) continue;
    if (!m.userData._c0) m.userData._c0 = { c: m.color.clone(), o: m.opacity };
    m.color.copy(m.userData._c0.c); m.opacity = m.userData._c0.o;
    if (smoked) { m.color.multiplyScalar(0.22); if (m.transparent) m.opacity = Math.min(0.92, m.userData._c0.o + 0.3); }
  }
}
function buildTips(car, kind) {
  const G = new THREE.Group(), big = kind === 'big', R = big ? 0.052 : 0.044, L = big ? 0.16 : 0.13; G.name = 'mod_tips';
  for (const e of car.exhausts || []) {
    const g = new THREE.CylinderGeometry(R, R * 0.94, L, 28, 6, true); g.rotateX(Math.PI / 2);
    if (kind === 'ti') { const P = g.attributes.position, col = new Float32Array(P.count * 3), c = new THREE.Color(), a = new THREE.Color(0xd9b46a), b = new THREE.Color(0x4a6fd6), v = new THREE.Color(0x7a4fa8);
      for (let i = 0; i < P.count; i++) { const t = P.getZ(i) / L + 0.5; if (t < 0.5) c.copy(a).lerp(b, t * 2); else c.copy(b).lerp(v, (t - 0.5) * 2); col.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const m = new THREE.Mesh(g, tipMat(kind)); m.material.side = THREE.DoubleSide; m.name = 'mod_tip';
    const dir = e[2] > 0 ? 1 : -1; m.position.set(e[0], e[1], e[2] + dir * (L / 2 - 0.08)); G.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.004, 8, 28), tipMat(kind)); ring.position.set(e[0], e[1], e[2] + dir * (L - 0.08)); ring.name = 'mod_tip_lip'; G.add(ring);
  }
  return G;
}

const isRim = (o, m) => /^rim/i.test((m && m.userData && m.userData.role) || '') || /rim/i.test(o.name || '');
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
    // a refinish: the car's own rims in a new color (per-instance copies of their materials)
    for (const o of rims) {
      if (!o.userData._rim0) o.userData._rim0 = o.material;
      if (o.userData._rimM) { for (const m of [].concat(o.userData._rimM)) m.dispose(); o.userData._rimM = null; }
      if (!rim) { o.material = o.userData._rim0; continue; }
      const out = [].concat(o.userData._rim0).map((m) => {
        if (!m || !isRim(o, m)) return m;
        const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = { ...m.userData };
        c.color.set(rim[0]); c.metalness = rim[1]; c.roughness = rim[2]; if (c.metalnessMap) c.metalnessMap = null; if (c.roughnessMap) c.roughnessMap = null; return c;
      });
      o.userData._rimM = Array.isArray(o.userData._rim0) ? out : out[0]; o.material = o.userData._rimM;
    }
  });
}

export function dressCar(model, car, L = {}) {
  if (!model || !model.root || !car || car.id === 'proto') return;
  const body = model.body || model.root, ud = model.userData || (model.userData = {});
  for (const o of ud._modParts || []) { o.removeFromParent(); o.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); }
  ud._modParts = [];
  let F = null; const need = L.wing || L.lip || L.skirts || L.diffuser || L.drop || L.roof || L.fmic || L.hooks || L.flaps || L.hood;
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
  if (F) {
    if (L.wing) add(buildWing(F, L.wing));
    if (L.lip) add(buildLip(F));
    if (L.skirts) add(buildSkirts(F));
    if (L.diffuser) add(buildDiffuser(F, car.exhausts));
    if (L.roof) add(buildRoof(F, L.roof));
    if (L.hood) add(buildVent(F));
    if (L.fmic) add(buildFmic(F));
    if (L.hooks) add(buildHooks(F));
    if (L.flaps) add(buildFlaps(F, car));
  }
  if (L.glow) { const gm = buildGlow(car, L.glow); if (gm) { model.root.add(gm); ud._modParts.push(gm); } }   // on the root: it stays on the ground, not on the sprung body
  setTint(model, L.tint || 0); setTails(model, L.tails === 'smoked');
  if (L.tip && typeof document !== 'undefined') add(buildTips(car, L.tip));
  setRims(model, L.rim || null, L.rimModel && RIM_GEO[L.rimModel] ? L.rimModel : null);
  ud._modDirty = true;
}
