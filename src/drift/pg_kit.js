// [pg2] PROVING GROUND set pieces, built in code as real-world objects of a modern driving center instead of plain boxes
// (the user: "some parts are kind of generic, like the big lights, and the vans and tower"):
//   floodMast   - a 24 m tapered galvanized pole on a concrete footing: base flange and anchor bolts, hand-hole door, a caged
//                 access ladder on stand-off brackets, a service platform with handrails, a head frame of 10 LED floodlights
//                 (finned die-cast housings on yokes, LED-array lenses), lightning rod and aviation lamp
//   raceControl - a glass-fronted race-control tower: concrete core with a glazed stair slot, an outward-leaning glass cab
//                 with mullions under a deep roof, a front balcony with a glass balustrade, the timing screen, roof plant,
//                 antennas and a beacon, a steel side stair, RACE CONTROL lettering
//   gantry      - the start/timing gantry: two lattice towers and a box truss (chords, verticals and diagonals), the LED
//                 board, a timing display and start lights, concrete footings
//   garages     - the pit building: concrete frame, roller shutters, box numbers, a parapet, the steel pit canopy on I-beams
//   marshalHut  - a marshal post: insulated white cabin, window band with mullions, door, flat roof, beacon, extinguisher
//   lightbar    - a roof light bar for the support vehicles
// A Kit gathers parts per material (box, frustum, beam between two points) with world-metre UVs, merges them into one
// geometry per material, and is placed once (static) or instanced at many transforms.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _n = new THREE.Vector3(), _a = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class Kit {
  constructor() { this.parts = new Map(); this.tris = 0; }
  /** add a geometry transformed by m4; keepUV: scale the geometry's own UVs by uvs = [u, v] (curved parts), else world-metre box-projected UVs */
  add(mat, geo, m4, uvs = null) {
    const g = geo.index ? geo : geo; g.applyMatrix4(m4);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    if (uvs) { for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvs[0], uv.getY(i) * uvs[1]); }
    else for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (ay >= ax && ay >= az) uv.setXY(i, x, z); else if (ax >= az) uv.setXY(i, z, y); else uv.setXY(i, x, y);
    }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g); this.tris += (g.index ? g.index.count : p.count) / 3;
    return this;
  }
  _mat(x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) { _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); }
  /** a box centred at (x, y, z), turned ry about y (then rx, rz) */
  box(mat, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) { return this.add(mat, new THREE.BoxGeometry(sx, sy, sz), this._mat(x, y, z, ry, rx, rz)); }
  /** a frustum standing on (x, y, z): radius r0 at the foot, r1 at the top, h tall */
  cyl(mat, x, y, z, r0, r1, h, seg = 12, ry = 0, rx = 0, rz = 0, open = false) {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open); g.translate(0, h / 2, 0);
    return this.add(mat, g, this._mat(x, y, z, ry, rx, rz), [2 * Math.PI * Math.max(r0, r1), h]);
  }
  /** a member from a to b ([x, y, z]): square w x d, or round with seg sides */
  beam(mat, a, b, w, d = w, seg = 0) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _a.length(); if (L < 1e-4) return this; _a.divideScalar(L);
    const g = seg ? new THREE.CylinderGeometry(w / 2, w / 2, L, seg, 1, true) : new THREE.BoxGeometry(w, L, d);
    _q.setFromUnitVectors(UP, _a); _m.compose(_p.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _q, _s.set(1, 1, 1));
    return this.add(mat, g, _m, seg ? [Math.PI * w, L] : null);
  }
  /** a flat panel (a sign face, a lens): a plane facing +z turned by ry, keeping its 0..1 UVs */
  panel(mat, x, y, z, w, h, ry = 0, rx = 0, uvs = [1, 1]) { return this.add(mat, new THREE.PlaneGeometry(w, h), this._mat(x, y, z, ry, rx), uvs); }
  /** another kit's parts, moved by (x, y, z, ry) */
  put(kit, x, y, z, ry = 0, rx = 0, rz = 0) { const M = this._mat(x, y, z, ry, rx, rz).clone(); for (const [mat, list] of kit.parts) for (const g of list) this.add(mat, g.clone(), M, [1, 1]); return this; }
  /** one merged geometry per material */
  merged() {
    const out = [];
    for (const [material, list] of this.parts) {
      const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
      const geometry = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
      geometry.computeBoundingBox(); geometry.computeBoundingSphere(); out.push({ material, geometry });
    }
    return out;
  }
}

/** place a kit: list of [x, y, z, yaw] (one entry: plain meshes; several: instanced). Returns the triangles drawn per copy. */
export function placeKit(level, kit, name, list, o = {}) {
  if (!list.length) return 0;
  const parts = kit.merged(), grp = new THREE.Group(); grp.name = name;
  for (const { material, geometry } of parts) {
    let m;
    if (list.length === 1 && !o.instanced) { const [x, y, z, yaw] = list[0]; m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.y = yaw || 0; }
    else { m = new THREE.InstancedMesh(geometry, material, list.length); list.forEach(([x, y, z, yaw], i) => { _q.setFromAxisAngle(UP, yaw || 0); m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1))); }); m.computeBoundingSphere(); }
    m.castShadow = o.cast !== false && !material.transparent && !material.userData.noCast; m.receiveShadow = true; m.name = name + ':' + (material.name || 'part');
    grp.add(m);
  }
  level.root.add(grp);
  return kit.tris;
}

// ------------------------------------------------------------------ materials
function canvasTex(w, h, draw, srgb = true) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** lettering on a panel: dark or light ground, condensed bold capitals */
export function signTex(text, { w = 1024, h = 160, bg = '#1b1e22', fg = '#f2f0ea', stripe = null, font = '800 104px "Helvetica Neue", Arial, sans-serif', size = 1 } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font.replace(/\d+px/, (m) => Math.round(parseInt(m) * size) + 'px'); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (g.letterSpacing !== undefined) g.letterSpacing = '6px';
    g.fillText(text, w / 2, h * 0.54);
    if (stripe) { g.fillStyle = stripe; g.fillRect(0, h - 10, w, 10); }
    // weathering: a faint grime gradient and a few streaks under the top edge
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,36,30,0.12)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

export async function kitMaterials(A) {
  const set = async (name, rep) => { const s = A && await A.loadTexSet(name).catch(() => null); if (!s || s.missing) return null; for (const k of ['map', 'normalMap', 'armMap']) { const t = s[k].clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.needsUpdate = true; s[k] = t; } return s; };
  const [conc, rail, cont] = await Promise.all([set('concrete_wall', 1 / 3), set('metal_rail', 1 / 1.5), set('container', 1 / 1.8)]);
  const std = (name, p, tex = null, nScale = 1) => { const m = new THREE.MeshStandardMaterial(p); m.name = name; if (tex) { m.map = tex.map; m.normalMap = tex.normalMap; m.normalScale = new THREE.Vector2(nScale, nScale); m.roughnessMap = tex.armMap; m.aoMap = null; } return m; };
  // the LED array of a floodlight: rows of yellow phosphor chips in silver reflector cups behind clear glass (off by day)
  const led = canvasTex(256, 192, (g, w, h) => {
    g.fillStyle = '#5a5e62'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) { const x = 18 + i * 31, y = 18 + j * 31; const r = g.createRadialGradient(x, y, 2, x, y, 14); r.addColorStop(0, '#fff6c8'); r.addColorStop(0.32, '#f1d66a'); r.addColorStop(0.42, '#cfd3d6'); r.addColorStop(1, '#7c8186'); g.fillStyle = r; g.beginPath(); g.arc(x, y, 14, 0, 6.283); g.fill(); }
  });
  // a roller shutter: horizontal slats with a shadowed joint every 8 cm, a bottom rail, scuffs low down
  const shutter = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#c9ccce'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, y, w, 2); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, y + 2, w, 1); }
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(60,55,50,${0.05 + 0.1 * hash(k)})`; g.fillRect(hash(k * 3) * w, h * (0.75 + 0.25 * hash(k * 7)), 4 + 30 * hash(k * 5), 2 + 6 * hash(k * 9)); }
    g.fillStyle = '#4a4e52'; g.fillRect(0, h - 14, w, 14);
  });
  // chain-link mesh for the debris fence (alpha-tested)
  const mesh = canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#b8bcbf'; g.lineWidth = 3; for (let k = -2; k < 6; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 128, 128); g.stroke(); g.beginPath(); g.moveTo(k * 32 + 128, 0); g.lineTo(k * 32, 128); g.stroke(); } });
  const M = {
    conc: std('concrete', { color: 0xd2cfc8, roughness: 0.92, metalness: 0 }, conc, 0.8),
    concDark: std('concrete_dark', { color: 0x9a978f, roughness: 0.95, metalness: 0 }, conc, 1),
    galv: std('galvanized', { color: 0xb4b8ba, roughness: 0.44, metalness: 0.72 }, rail, 0.5),
    steel: std('steel_dark', { color: 0x33373b, roughness: 0.52, metalness: 0.55 }),
    housing: std('led_housing', { color: 0x2a2d30, roughness: 0.45, metalness: 0.6 }),
    white: std('cladding', { color: 0xeeede8, roughness: 0.48, metalness: 0.08 }, cont, 0.25),
    whiteFlat: std('paint_white', { color: 0xe8e7e2, roughness: 0.55, metalness: 0.05 }),
    trim: std('trim', { color: 0x5b6066, roughness: 0.4, metalness: 0.6 }),
    glass: std('glass', { color: 0x16212a, roughness: 0.04, metalness: 0.92, envMapIntensity: 1.5 }),
    clear: std('glass_clear', { color: 0x9ab2bc, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.28, depthWrite: false }),
    lens: std('led_lens', { color: 0xffffff, roughness: 0.12, metalness: 0.1, map: led, emissive: 0xfff2c8, emissiveMap: led, emissiveIntensity: 0.12 }),
    rubber: std('rubber', { color: 0x141516, roughness: 0.92, metalness: 0 }),
    yellow: std('safety_yellow', { color: 0xe2a91c, roughness: 0.55, metalness: 0.15 }),
    red: std('signal_red', { color: 0xb8231c, roughness: 0.5, metalness: 0.1 }),
    amber: std('amber_lens', { color: 0xffa21a, roughness: 0.2, metalness: 0, emissive: 0xff8a00, emissiveIntensity: 0.35 }),
    blue: std('blue_lens', { color: 0x2b5cff, roughness: 0.2, metalness: 0, emissive: 0x1840ff, emissiveIntensity: 0.25 }),
    redLamp: std('red_lamp', { color: 0xff2a1a, roughness: 0.2, metalness: 0, emissive: 0xff1a0a, emissiveIntensity: 0.6 }),
    shutter: std('shutter', { color: 0xffffff, roughness: 0.5, metalness: 0.45, map: shutter }),
    fence: std('fence_mesh', { color: 0xffffff, map: mesh, alphaMap: mesh, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 }),
    dark: std('dark_interior', { color: 0x0c0d0e, roughness: 0.9, metalness: 0 }),
  };
  M.fence.userData.noCast = true;   // (its UVs are in tiles of 0.2 m: four 50 mm diamonds across one texture)
  M.clear.userData.noCast = true;
  return M;
}

// ------------------------------------------------------------------ the floodlight mast (front, +z, toward the pad)
export function floodMast(M, H = 24) {
  const k = new Kit(), r0 = 0.34, r1 = 0.15, rAt = (y) => r0 + (r1 - r0) * (y / H);
  const fh = 0.75;                                                                       // the footing stands 0.75 m proud: a bumper meets concrete (the collider, r 0.8)
  k.cyl(M.concDark, 0, -0.3, 0, 0.8, 0.78, fh + 0.3, 16);
  k.box(M.galv, 0, fh + 0.02, 0, 0.92, 0.05, 0.92);                                     // base flange
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.39, x = Math.cos(a) * 0.38, z = Math.sin(a) * 0.38; k.cyl(M.galv, x, fh + 0.04, z, 0.028, 0.028, 0.1, 6); k.box(M.galv, x, fh + 0.07, z, 0.07, 0.04, 0.07); }   // anchor bolts and nuts
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.785; k.box(M.galv, Math.cos(a) * 0.36, fh + 0.27, Math.sin(a) * 0.36, 0.02, 0.45, 0.2, -a); }   // gussets
  k.cyl(M.galv, 0, fh + 0.04, 0, r0, rAt(9), 9 - fh - 0.04, 16);                       // three tapered sections, slip joints
  k.cyl(M.galv, 0, 9, 0, rAt(9) - 0.01, rAt(17), 8, 16); k.cyl(M.galv, 0, 17, 0, rAt(17) - 0.01, r1, H - 17, 16);
  for (const y of [9, 17]) k.cyl(M.galv, 0, y - 0.12, 0, rAt(y) + 0.025, rAt(y) + 0.02, 0.3, 16);
  k.box(M.galv, 0, 1.6, -r0 + 0.01, 0.2, 0.55, 0.04); k.box(M.trim, 0, 1.6, -r0 - 0.012, 0.03, 0.06, 0.02);   // hand-hole door and its lock
  k.box(M.trim, 0.42, 1.95, 0, 0.32, 0.46, 0.2); k.beam(M.galv, [0.42, 1.72, 0], [0.42, fh, 0], 0.05, 0.05, 6);   // the control box and its conduit
  // the caged ladder up the back (-z) on stand-off brackets, from 2.6 m to the platform
  const zl = -0.62, y0 = 2.6, y1 = H - 1.0;
  for (const x of [-0.21, 0.21]) k.box(M.galv, x, (y0 + y1) / 2, zl, 0.05, y1 - y0, 0.05);
  for (let y = y0 + 0.15; y < y1; y += 0.3) k.box(M.galv, 0, y, zl, 0.42, 0.026, 0.026);
  for (let y = y0 + 0.6; y < y1; y += 3) k.box(M.galv, 0, y, (zl - rAt(y)) / 2 - 0.02, 0.06, 0.06, Math.abs(zl) - rAt(y) + 0.06);
  for (let y = 4.6; y < y1; y += 1.2) { const n = 9; let prev = null; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, p = [Math.cos(a) * 0.36, y, zl - Math.sin(a) * 0.4]; if (prev) k.beam(M.galv, prev, p, 0.035); prev = p; } }   // cage hoops
  for (const a of [0.2, 0.5, 0.8].map((f) => Math.PI * f)) { const x = Math.cos(a) * 0.36, z = zl - Math.sin(a) * 0.4; k.box(M.galv, x, (4.6 + y1) / 2, z, 0.04, y1 - 4.6, 0.012); }   // cage straps
  // service platform round the head, grating floor, handrails with knee rails and toe boards
  const yp = H - 1.0, pw = 4.4, pd = 1.4, pz = -0.15;
  k.box(M.galv, 0, yp, pz, pw, 0.06, pd); for (const x of [-pw / 2 + 0.05, pw / 2 - 0.05]) k.beam(M.galv, [x, yp - 0.03, pz - pd / 2], [0, yp - 1.6, -0.1], 0.07);   // floor and its knee braces
  for (const [x, z] of [[-pw / 2, pz - pd / 2], [pw / 2, pz - pd / 2], [-pw / 2, pz + pd / 2], [pw / 2, pz + pd / 2], [-0.8, pz - pd / 2], [0.8, pz - pd / 2]]) k.box(M.galv, x, yp + 0.55, z, 0.045, 1.1, 0.045);
  for (const yy of [0.55, 1.08]) { k.box(M.galv, 0, yp + yy, pz - pd / 2, pw, 0.045, 0.045); for (const x of [-pw / 2, pw / 2]) k.box(M.galv, x, yp + yy, pz, 0.045, 0.045, pd); }
  k.box(M.galv, 0, yp + 0.08, pz - pd / 2, pw, 0.12, 0.012);
  // head frame: two cross-arms on a spigot, 2 rows of 5 LED floods tilted 18 deg down toward the pad
  k.cyl(M.galv, 0, H - 0.2, 0, r1, r1 * 0.9, 1.9, 12);
  for (const yy of [H + 0.15, H + 1.25]) { k.box(M.galv, 0, yy, 0.22, pw - 0.2, 0.1, 0.1); k.box(M.galv, 0, yy, 0.05, 0.3, 0.1, 0.3); }
  for (const x of [-(pw - 0.2) / 2, (pw - 0.2) / 2]) k.box(M.galv, x, H + 0.7, 0.22, 0.08, 1.2, 0.08);
  const tilt = 18 * Math.PI / 180;
  for (const [row, yy] of [[0, H + 0.15], [1, H + 1.25]]) for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.84, z = 0.62, ys = yy + 0.08;
    for (const e of [-1, 1]) k.box(M.galv, x + e * 0.36, ys, 0.38, 0.03, 0.34, 0.32);                       // yoke
    const f = new Kit();   // one flood in its own frame, then tilted and placed
    f.box(M.housing, 0, 0, 0, 0.66, 0.5, 0.1); for (let j = 0; j < 7; j++) f.box(M.housing, -0.3 + j * 0.1, 0, -0.09, 0.025, 0.46, 0.1);   // die-cast body, cooling fins
    f.box(M.housing, 0, 0.27, 0.04, 0.7, 0.03, 0.14); f.panel(M.lens, 0, 0, 0.052, 0.58, 0.42);              // visor, LED array behind glass
    k.put(f, x, ys, z - 0.12, 0, tilt + row * 0.04);
  }
  k.beam(M.galv, [0, H + 1.3, 0], [0, H + 3.0, 0], 0.03, 0.03, 6); k.cyl(M.redLamp, 0, H + 1.85, -0.25, 0.06, 0.06, 0.1, 8);   // lightning rod, aviation lamp
  return k;
}

// ------------------------------------------------------------------ race control (front +z to the pad; core at the origin)
export function raceControl(M, signs = {}) {
  const k = new Kit();
  // the core: board-marked concrete 6 x 6, a glazed stair slot on the front, a plinth
  k.box(M.concDark, 0, 0.15, 0, 6.4, 0.3, 6.4); k.box(M.conc, 0, 6.5, 0, 6, 13, 6);
  k.box(M.glass, 0, 6.6, 3.01, 1.3, 11.4, 0.05); for (let y = 1.4; y < 12.4; y += 1.4) k.box(M.trim, 0, y, 3.04, 1.4, 0.06, 0.06); for (const x of [-0.68, 0.68]) k.box(M.trim, x, 6.6, 3.04, 0.07, 11.4, 0.07);
  // the timing room below the cab: a ribbon window round three sides
  k.box(M.glass, 0, 10.4, 3.02, 5.4, 1.4, 0.04); for (const x of [-2.25, -1.1, 1.1, 2.25]) k.box(M.trim, x, 10.4, 3.05, 0.06, 1.4, 0.05); k.box(M.trim, 0, 9.67, 3.08, 6.0, 0.08, 0.14);
  // entrance: a glazed door bay with a canopy
  k.box(M.glass, 1.9, 1.5, 3.02, 1.8, 2.6, 0.04); k.box(M.trim, 1.9, 2.82, 3.05, 1.9, 0.08, 0.08); k.box(M.trim, 1.9, 1.5, 3.05, 0.05, 2.6, 0.05); k.box(M.whiteFlat, 1.9, 3.1, 3.9, 2.6, 0.16, 1.9);
  // the cab: floor slab cantilevered toward the pad, leaning glass on three sides, mullions, a deep roof with fascia
  const yF = 13, hC = 3.4, zF = 5.0, xH = 5.6, zB = -3.4, lean = 0.2;
  k.box(M.whiteFlat, 0, yF - 0.25, (zF + zB) / 2 + 0.4, 2 * xH + 0.6, 0.5, zF - zB + 1.2);
  k.box(M.white, 0, yF + hC / 2, zB + 0.1, 2 * xH, hC, 0.2);                                        // back wall
  const zc = zF + Math.sin(lean) * hC / 2;
  k.box(M.glass, 0, yF + hC / 2, zc, 2 * xH, hC / Math.cos(lean), 0.05, 0, lean);
  for (let x = -xH; x <= xH + 0.01; x += 1.4) k.box(M.trim, x, yF + hC / 2, zc + 0.04, 0.07, hC / Math.cos(lean), 0.1, 0, lean);
  for (const e of [-1, 1]) {   // side glass (vertical) with mullions
    k.box(M.glass, e * xH, yF + hC / 2, (zF + zB) / 2, 0.05, hC, zF - zB);
    for (let z = zB + 1.4; z < zF; z += 1.4) k.box(M.trim, e * (xH + 0.03), yF + hC / 2, z, 0.08, hC, 0.07);
  }
  k.box(M.trim, 0, yF + 0.9, zF + 0.15, 2 * xH, 0.06, 0.08);                                      // glazing transom (the desk line)
  k.box(M.dark, 0, yF + 0.45, 0, 2 * xH - 0.4, 0.9, zF - zB - 1);                                // consoles and the dark interior seen through the glass
  k.box(M.whiteFlat, 0, yF + hC + 0.3, (zF + zB) / 2 + 0.7, 2 * xH + 1.6, 0.6, zF - zB + 2.6);   // roof slab, deep overhang (sun shade)
  k.box(M.steel, 0, yF + hC + 0.3, zF + 2.04, 2 * xH + 1.62, 0.62, 0.06);                       // fascia (lettering panel goes on it)
  // balcony: a slab under the cab's front, glass balustrade, steel top rail and posts
  const yB = 9.4, zb0 = 3.0, zb1 = 5.0;
  k.box(M.whiteFlat, 0, yB, (zb0 + zb1) / 2, 2 * xH - 1, 0.22, zb1 - zb0);
  k.box(M.clear, 0, yB + 0.62, zb1 - 0.05, 2 * xH - 1, 1.0, 0.03); for (const e of [-1, 1]) k.box(M.clear, e * (xH - 0.5), yB + 0.62, (zb0 + zb1) / 2, 0.03, 1.0, zb1 - zb0);
  k.box(M.galv, 0, yB + 1.14, zb1 - 0.05, 2 * xH - 1, 0.05, 0.08); for (let x = -xH + 0.5; x <= xH - 0.49; x += 1.6) k.box(M.galv, x, yB + 0.62, zb1 - 0.05, 0.05, 1.04, 0.05);
  // the timing screen on the core below the balcony, framed
  k.box(M.steel, 0, 6.6, 3.06, 4.6, 2.5, 0.12);
  // roof plant: two condensers with fan discs, a cable tray, antenna mast with dishes and a beacon, a flagpole
  for (const x of [-2.6, 1.8]) { k.box(M.whiteFlat, x, yF + hC + 1.15, -1.2, 1.8, 1.1, 1.2); for (const dx of [-0.42, 0.42]) { k.cyl(M.steel, x + dx, yF + hC + 1.7, -1.2, 0.36, 0.36, 0.04, 16); k.cyl(M.trim, x + dx, yF + hC + 1.72, -1.2, 0.08, 0.08, 0.04, 8); } }
  k.beam(M.galv, [3.8, yF + hC + 0.6, -1.5], [3.8, yF + hC + 6.2, -1.5], 0.08, 0.08, 8);
  for (const [y, ry] of [[yF + hC + 3.4, 0.6], [yF + hC + 4.6, -1.1]]) { k.cyl(M.whiteFlat, 3.8 + Math.sin(ry) * 0.25, y, -1.5 + Math.cos(ry) * 0.25, 0.32, 0.32, 0.08, 14, ry, Math.PI / 2); }
  k.cyl(M.amber, 3.8, yF + hC + 6.2, -1.5, 0.09, 0.07, 0.18, 10); k.cyl(M.redLamp, -5.6, yF + hC + 0.6, 4.6, 0.08, 0.06, 0.14, 10);
  k.beam(M.galv, [-4.2, yF + hC + 0.6, -2.6], [-4.2, yF + hC + 7.5, -2.6], 0.07, 0.07, 8);
  // the steel side stair (x +), four flights with landings, stringers, treads and handrails, up to the balcony level
  const sx = 4.2, sw = 1.3, flights = 4, rise = yB / flights;
  k.box(M.concDark, sx, 0.5, 0.55, 1.5, 1.0, 6.3);                                          // the stair's concrete base (its collider)
  for (let f = 0; f < flights; f++) {
    const dir = f % 2 ? -1 : 1, za = dir > 0 ? -2.4 : 2.4, zb = -za, ya = f * rise, yb = ya + rise;
    for (const e of [-1, 1]) k.beam(M.steel, [sx + e * sw / 2, ya, za], [sx + e * sw / 2, yb, zb], 0.06, 0.2);
    for (let i = 1; i < 12; i++) { const u = i / 12; k.box(M.galv, sx, ya + rise * u - 0.08, za + (zb - za) * u, sw, 0.04, 0.3); }
    k.beam(M.galv, [sx + sw / 2 + 0.02, ya + 1.0, za], [sx + sw / 2 + 0.02, yb + 1.0, zb], 0.045, 0.045, 6);
    k.box(M.galv, sx, yb - 0.05, zb + Math.sign(zb) * 0.6, sw + 0.1, 0.08, 1.2);   // landing
    k.box(M.steel, sx + sw / 2 - 0.05, yb / 2, zb + Math.sign(zb) * 1.15, 0.12, yb, 0.12);   // landing post
  }
  return k;
}

// ------------------------------------------------------------------ the start / timing gantry, spanning x = -span/2 .. span/2, front +z
export function gantry(M, span = 74, H = 7.4) {
  const k = new Kit(), tw = 1.3, tt = 1.2, th = 1.5, bay = 2.0;
  for (const e of [-1, 1]) {   // lattice towers on footings
    const cx = e * span / 2;
    k.box(M.concDark, cx, 0.35, 0, 2.2, 0.9, 2.2);                                    // plinth 0.8 m proud (the collider)
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.beam(M.galv, [cx + dx * tw / 2, 0.8, dz * tw / 2], [cx + dx * tw / 2, H + th, dz * tw / 2], 0.11, 0.11, 8);
    for (let y = 0.8; y < H + th - 0.1; y += 1.3) {
      for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
        k.beam(M.galv, [cx + a[0] * tw / 2, y, a[1] * tw / 2], [cx + b[0] * tw / 2, y, b[1] * tw / 2], 0.05, 0.05, 6);
        k.beam(M.galv, [cx + a[0] * tw / 2, y, a[1] * tw / 2], [cx + b[0] * tw / 2, Math.min(y + 1.3, H + th), b[1] * tw / 2], 0.04, 0.04, 6);
      }
    }
    for (let y = 1.2; y < H; y += 0.3) k.box(M.galv, cx, y, -tw / 2 - 0.25, 0.42, 0.025, 0.025);   // climbing ladder on the back
    for (const x of [-0.21, 0.21]) k.box(M.galv, cx + x, H / 2 + 0.5, -tw / 2 - 0.25, 0.04, H - 0.4, 0.04);
  }
  // the box truss: four chords, verticals and alternating diagonals on every face
  const x0 = -span / 2 + tw / 2, x1 = span / 2 - tw / 2, n = Math.round((x1 - x0) / bay);
  for (const [y, z] of [[H, -tt / 2], [H, tt / 2], [H + th, -tt / 2], [H + th, tt / 2]]) k.beam(M.galv, [x0, y, z], [x1, y, z], 0.1, 0.1, 8);
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, xn = x0 + (x1 - x0) * (i + 1) / n, d = i % 2;
    for (const z of [-tt / 2, tt / 2]) k.beam(M.galv, [x, H, z], [x, H + th, z], 0.05, 0.05, 6);
    for (const y of [H, H + th]) k.beam(M.galv, [x, y, -tt / 2], [x, y, tt / 2], 0.05, 0.05, 6);
    if (i < n) { for (const z of [-tt / 2, tt / 2]) k.beam(M.galv, [x, d ? H : H + th, z], [xn, d ? H + th : H, z], 0.045, 0.045, 6); k.beam(M.galv, [x, H + th, d ? -tt / 2 : tt / 2], [xn, H + th, d ? tt / 2 : -tt / 2], 0.04, 0.04, 6); }
  }
  // the LED board (lettering panel faces go on it), a timing display, start lights, cable trays and a service walkway
  k.box(M.steel, 0, H - 1.25, 0, 26, 2.5, 0.32); k.box(M.trim, 0, H - 2.55, 0, 26.2, 0.1, 0.4); k.box(M.trim, 0, H + 0.04, 0, 26.2, 0.1, 0.4);
  for (const x of [-12, -6, 0, 6, 12]) k.beam(M.galv, [x, H - 0.02, 0], [x, H - 0.4, 0], 0.08, 0.08);
  k.box(M.steel, 17.5, H - 0.75, 0.05, 5.2, 1.3, 0.25);                                                       // timing display housing
  k.box(M.steel, -16.5, H - 0.55, 0.12, 3.2, 0.62, 0.22); for (let i = 0; i < 5; i++) for (const e of [-1, 1]) { k.cyl(M.redLamp, -18.0 + i * 0.75, H - 0.55, 0.12 + e * 0.13, 0.2, 0.2, 0.04, 14, 0, e * Math.PI / 2); k.box(M.steel, -18.0 + i * 0.75, H - 0.55 + 0.24, 0.12 + e * 0.2, 0.46, 0.04, 0.16); }   // start lights, hoods
  k.box(M.galv, 0, H + 0.05, 0, x1 - x0, 0.04, 0.6);                                                          // walkway grating inside the truss
  return k;
}

// ------------------------------------------------------------------ pit garages: n bays of width bay, depth d, height h; front (+z) is the pit lane
export function garages(M, n = 8, bay = 8.75, d = 15, h = 6) {
  const k = new Kit(), W = n * bay;
  k.box(M.conc, 0, h / 2, -d / 2 + 0.2, W + 0.6, h, 0.4);                         // back wall
  for (let i = 0; i <= n; i++) k.box(M.conc, -W / 2 + i * bay, h / 2, 0, 0.5, h, d);   // party walls / frame
  k.box(M.whiteFlat, 0, h + 0.15, 0, W + 0.6, 0.3, d + 0.4); k.box(M.white, 0, h + 0.75, d / 2 + 0.15, W + 0.6, 0.9, 0.12);   // roof slab, parapet fascia
  k.box(M.conc, 0, h - 0.6, d / 2 - 0.1, W, 1.2, 0.3);                             // lintel band (the box numbers go on it)
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + (i + 0.5) * bay, open = i === 2 || i === 5, hd = h - 1.2;
    k.box(M.dark, x, hd / 2, d / 2 - 0.22, bay - 0.6, hd, 0.06);                    // the dark interior behind (close behind the door: the collider is the frame's face)
    if (open) { k.panel(M.shutter, x, hd - 0.45, d / 2 - 0.12, bay - 0.6, 0.9); k.box(M.dark, x, 0.02, d / 2 - 0.3, bay - 0.7, 0.03, 0.4); }   // rolled up: only the shutter's bottom shows
    else k.panel(M.shutter, x, hd / 2, d / 2 - 0.12, bay - 0.6, hd);
    k.box(M.trim, x, hd + 0.18, d / 2 - 0.2, bay - 0.4, 0.36, 0.42);              // the shutter's roll box
    for (const e of [-1, 1]) k.box(M.trim, x + e * (bay / 2 - 0.32), hd / 2, d / 2 - 0.22, 0.08, hd, 0.12);   // guide rails
    k.box(M.yellow, x + (bay / 2 - 0.55), 0.6, d / 2 - 0.05, 0.16, 1.2, 0.16);   // bollard by the door jamb
  }
  return k;
}

// the pit canopy: columns, I-beam rafters, purlins, a metal roof deck. Spans x = -L/2..L/2, z from 0 (columns, pad side) back to D.
export function canopy(M, L = 70, D = 13, H = 5.2, every = 11.5) {
  const k = new Kit();
  for (let x = -L / 2; x <= L / 2 + 0.01; x += every) {   // (the columns stand where dress_pg.js puts their pole colliders)
    k.box(M.steel, x, H / 2, 0, 0.3, H, 0.3); k.box(M.concDark, x, 0.1, 0, 0.6, 0.2, 0.6);
    k.box(M.steel, x, H + 0.25, D / 2, 0.16, 0.5, D + 0.6); k.box(M.steel, x, H + 0.02, D / 2, 0.3, 0.04, D + 0.6); k.box(M.steel, x, H + 0.48, D / 2, 0.3, 0.04, D + 0.6);   // I-beam rafter
  }
  for (let z = 0.4; z < D; z += 1.6) k.box(M.galv, 0, H + 0.56, z, L + 0.6, 0.12, 0.08);
  k.box(M.trim, 0, H + 0.68, D / 2, L + 1, 0.08, D + 1); k.box(M.white, 0, H + 0.45, -0.3, L + 1, 0.55, 0.08);   // roof deck, front fascia
  return k;
}

// ------------------------------------------------------------------ a marshal post (front +z), 2.6 x 2.4, on a plinth
export function marshalHut(M) {
  const k = new Kit(), w = 2.6, d = 2.4, h = 2.5;
  k.box(M.concDark, 0, 0.1, 0, w + 0.4, 0.2, d + 0.4);
  k.box(M.white, 0, 0.2 + 0.5, 0, w, 1.0, d); k.box(M.white, 0, 0.2 + h - 0.25, 0, w, 0.5, d);   // below and above the window band
  for (const [x, z, ww, dd] of [[0, d / 2, w, 0.05], [0, -d / 2, w, 0.05], [w / 2, 0, 0.05, d], [-w / 2, 0, 0.05, d]]) k.box(M.glass, x, 0.2 + 1.5, z, ww, 1.0, dd);
  for (const x of [-w / 2, -w / 6, w / 6, w / 2]) for (const z of [-d / 2, d / 2]) k.box(M.trim, x, 0.2 + 1.5, z, 0.08, 1.0, 0.08);
  for (const x of [-w / 2, w / 2]) k.box(M.trim, x, 0.2 + 1.5, 0, 0.08, 1.0, 0.08);
  k.box(M.dark, 0, 0.2 + 1.5, 0, w - 0.1, 1.0, d - 0.1);
  k.box(M.white, -w / 2 - 0.01, 0.2 + 1.0, -0.3, 0.04, 2.0, 0.9); k.box(M.trim, -w / 2 - 0.04, 0.2 + 1.0, -0.62, 0.04, 0.12, 0.05);   // door on the left side and its handle
  k.box(M.whiteFlat, 0, 0.2 + h + 0.08, 0.15, w + 0.6, 0.16, d + 0.9); k.box(M.trim, 0, 0.2 + h + 0.2, 0.15, w + 0.62, 0.08, d + 0.92);   // flat roof, overhang to the front
  k.cyl(M.steel, 0.8, 0.2 + h + 0.28, -0.5, 0.11, 0.11, 0.06, 10); k.cyl(M.amber, 0.8, 0.2 + h + 0.34, -0.5, 0.09, 0.07, 0.17, 10);   // beacon
  k.box(M.yellow, w / 2 - 0.5, 0.2 + 2.62, d / 2 + 0.5, 0.06, 0.06, 0.06);
  k.box(M.red, w / 2 + 0.3, 0.75, d / 2 - 0.2, 0.42, 0.9, 0.3); k.cyl(M.red, w / 2 + 0.3, 0.2, d / 2 + 0.25, 0.09, 0.09, 0.55, 10);   // extinguisher cabinet, extinguisher
  k.box(M.yellow, 0, 0.2 + h - 0.25, d / 2 + 0.01, w, 0.12, 0.02);                // a stripe on the fascia
  return k;
}

// ------------------------------------------------------------------ a roof light bar (front +z), length L
export function lightbar(M, L = 1.25, cols = ['amber', 'amber']) {
  const k = new Kit();
  k.box(M.steel, 0, 0.03, 0, L, 0.06, 0.32);
  const n = 6; for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * L / n; k.box(M[cols[i < n / 2 ? 0 : 1]], x, 0.11, 0, L / n - 0.02, 0.1, 0.28); }
  for (const e of [-1, 1]) k.box(M.steel, e * L * 0.38, -0.02, 0, 0.06, 0.06, 0.4);
  return k;
}
