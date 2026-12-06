// DRIFT WORLD — the showroom garage [garage]. A premium tuner / detailing garage the cars are shown in (garage page of
// the menus), instead of parking the car on the last map. Its own THREE.Scene, swapped into the renderer while the
// garage page is open; the map stays loaded underneath (driving again needs no reload).
//
//   const G = new Garage(renderer); await G.load();     // idempotent; props, textures, environment map, shader warm-up
//   G.enter(game) / G.leave(game)                       // swap the world: scene, look, reflection probe, atmosphere
//   G.attach(model)                                     // the shown car lives in the garage scene while it is open
//   G.placeCar(model)                                   // on the turntable (after the physics placed it on the map)
//   G.update(dt, t, camera)                             // per frame, before the reflection probe: floor mirror
//   G.orbit(camera, dt, t, state, dims)                 // slow orbit around the turntable
//
// Room: 24 x 20 m, 5.6 m to the roof deck. Sealed, polished concrete floor that mirrors the car and the lights (planar
// reflection at the tier's planar scale; low: the room's environment map only), a black open ceiling with a hexagon LED
// grid over the turntable (one emissive mesh: its reflections are the stripes in the paint) and fluorescent fixtures
// elsewhere (the user's fixture model, one instanced draw). Light: one large area light over the car (key + the soft top light on the paint), one shadow spot (the car's
// shadow, drawn once: nothing moves), two warm/cool point fills; everything else comes from an environment map rendered
// from the room itself (so props and the car's ambient light are the garage, not a map sky). Static geometry is merged by
// material: the whole room is ~45 draw calls before the car.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { loadTexSet } from './assets.js';
import { ATMOS, chainCompile, atmosInject } from '../run/atmos.js';

const RX = 12, RZ = 10, RH = 5.6;                                   // half width (x), half depth (z), height
const SPOT = { x: 0, y: 0.055, z: 0, h: 2.45 };                    // turntable centre, car heading (physics convention)
const ROOT = (import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './');
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _look = new THREE.Vector3(), _rot = new THREE.Matrix4(), _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q4 = new THREE.Vector4();
const HEX_Y = 3.6, FIX_Y = 3.3;                                       // light heights (tube / diffuser level, m)
const AUTO_SPIN = 0.16, SPIN_DECAY = 1.6;                            // [garage] auto orbit (rad/s), how fast a flick dies away (1/s)
const SMALL = 6;                                                     // layer of small props: in the main view, left out of the floor mirror
const SMALL_KEYS = new Set(['wire', 'cord', 'chrome', 'jug', 'jug2', 'wood', 'signal', 'cable', 'galv', 'cardboard', 'extRed', 'hoseYellow', 'rubber', 'kick']);
const SMALL_PROPS = new Set(['turbo', 'battery_charger', 'air_compressor', 'gas_can', 'gas_bottle', 'jack_stand', 'trash_can', 'top_chest', 'wall_vent', 'hand_truck', 'step_ladder', 'drum']);
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// [modshop] camera presets for the MOD SHOP's preview: a = angle from the car's nose (0 = straight ahead of it), r = distance
// from the spot looked at, y = camera height, f / s / ly = the spot (along the car as a share of its half length, or the front
// wheel; across; height), fov
const FOCUS = {
  front: { a: 0.62, r: 3.6, y: 0.85, f: 0.72, s: 0, ly: 0.42, fov: 44 },
  rear: { a: Math.PI - 0.62, r: 3.9, y: 1.55, f: -0.68, s: 0, ly: 0.86, fov: 44 },
  side: { a: Math.PI / 2 + 0.3, r: 5.9, y: 0.95, f: -0.05, s: 0, ly: 0.48, fov: 46 },
  wheel: { a: 1.05, r: 3.1, y: 0.72, f: 'wheel', s: 'wheel', ly: 0.32, fov: 40 },
  top: { a: 0.45, r: 3.4, y: 2.15, f: 0.42, s: 0, ly: 0.75, fov: 44 },
  exhaust: { a: Math.PI - 0.5, r: 2.9, y: 0.62, f: -0.95, s: 0, ly: 0.3, fov: 40 },   // [modshop] low behind the tail: the tips
  under: { a: Math.PI - 0.12, r: 2.6, y: 0.24, f: -0.95, s: 0, ly: 0.26, fov: 44 },    // [modshop] audits: straight behind, from below the bumper
  nose: { a: 0.0, r: 3.3, y: 0.62, f: 0.95, s: 0, ly: 0.36, fov: 40 },                  // [modshop] audits: the front head-on (an intercooler)
};

// the garage's own grade: neutral white light, a little contrast, no haze, no sun
// [carlook] 'cine' (AgX with the maps' look) instead of the bare AgX curve: bare AgX drained the paint (a gloss red read as salmon,
// yellow as cream, a matte blue as pastel). Exposure carries the look's midtone power (the maps' cineGain 1.18).
export const GARAGE_LOOK = { exposure: 1.06, tone: 'cine', lookPower: 1.2, lookSat: 1.18, ao: 1.0, aoPower: 1.5, aoRadius: 0.7, aoDist: 30, haze: 0, halo: 0, sunRays: 0, flare: 0, flareLamps: 0,
  ae: 0.0, aeRef: 0.16, aeMin: 1, aeMax: 1, grain: 0.004, vignette: 0.82, sharpen: 0.12, shutter: 0, toe: 0.02, vibrance: 0.1 };

// ------------------------------------------------------------------------------------------------ geometry batching
// static parts are collected per material and merged into one mesh each
class Batch {
  constructor() { this.parts = new Map(); }
  add(key, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.clone(); _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _s.set(sx, sy, sz); _m.compose(_p.set(x, y, z), _q, _s); g.applyMatrix4(_m);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    (this.parts.get(key) || this.parts.set(key, []).get(key)).push(g);
    return g;
  }
  box(key, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(key, new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx, rz); }
  cyl(key, r0, r1, h, x, y, z, seg = 16, ry = 0, rx = 0, rz = 0) { return this.add(key, new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, ry, rx, rz); }
  build(mats, parent, opts = {}) {
    const out = {};
    for (const [key, list] of this.parts) {
      const geo = mergeGeometries(list, false); list.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(geo, mats[key]); mesh.name = 'garage_' + key; mesh.matrixAutoUpdate = false;
      const sh = opts[key] || {}; mesh.castShadow = sh.cast ?? false; mesh.receiveShadow = sh.receive ?? true; if (SMALL_KEYS.has(key)) mesh.layers.set(SMALL);
      parent.add(mesh); out[key] = mesh;
    }
    this.parts.clear();
    return out;
  }
}
// a world-scaled plane: uv in metres / tile
function plane(w, h, tile) { const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile); return g; }

// ------------------------------------------------------------------------------------------------ procedural textures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// floor wear in world space over the whole room: R = darkening (oil, rubber), G = dull (scuffed sealer), B = damp-looking gloss
function grimeTexture() {
  const W = 1024, H = Math.round(W * RZ / RX), [c, g] = canvas(W, H), R = rng(7);
  const X = (x) => (x + RX) / (2 * RX) * W, Z = (z) => (z + RZ) / (2 * RZ) * H, S = W / (2 * RX);
  g.fillStyle = 'rgb(0,0,0)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  const blob = (x, z, r, rr, gg, bb, a) => { const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * S); gr.addColorStop(0, `rgba(${rr},${gg},${bb},${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(X(x), Z(z), r * S, 0, 7); g.fill(); };
  // broad mottling of the sealer
  for (let i = 0; i < 140; i++) blob(-RX + R() * 2 * RX, -RZ + R() * 2 * RZ, 0.8 + R() * 2.6, 10 + R() * 18, 18 + R() * 40, 0, 0.5);
  // traffic lanes from the two roller doors (x = +RX) to the turntable and the lift bay: dull, slightly dark
  const lane = (pts, w, rr, gg, a) => { g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = `rgba(${rr},${gg},0,${a})`; g.lineWidth = w * S; g.filter = `blur(${Math.round(w * S * 0.35)}px)`; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); g.filter = 'none'; };
  lane([[RX, -4.5], [7, -4], [2.5, -1.2], [0, 0]], 2.2, 18, 50, 0.5);
  lane([[RX, 4.5], [6, 4.2], [-2, 3.2], [-6, -1.5], [-9.3, -4.5]], 2.0, 16, 46, 0.45);
  // tire marks: pairs of dark rubber arcs coming in through the doors
  g.globalCompositeOperation = 'source-over';
  const tracks = (pts, gauge, a) => {
    for (const side of [-1, 1]) {
      g.strokeStyle = `rgba(90,0,0,${a})`; g.lineWidth = 0.2 * S; g.filter = 'blur(2px)'; g.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [x, z] = pts[i], [x2, z2] = pts[Math.min(pts.length - 1, i + 1)], [x0, z0] = pts[Math.max(0, i - 1)];
        let dx = x2 - x0, dz = z2 - z0; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const px = x - dz * side * gauge / 2, pz = z + dx * side * gauge / 2; i ? g.lineTo(X(px), Z(pz)) : g.moveTo(X(px), Z(pz));
      }
      g.stroke(); g.filter = 'none';
    }
  };
  const curve = (a, b, c2, n = 24) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c2[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c2[1]]); } return o; };
  tracks(curve([RX + 1, -4.6], [5, -4.2], [2.2, -1.4]), 1.56, 0.32);
  tracks(curve([RX + 1, -4.3], [6.5, -2.4], [3.0, -1.8]), 1.6, 0.18);
  tracks(curve([RX + 1, 4.4], [1, 3.8], [-6.5, -4.4]), 1.55, 0.26);
  tracks(curve([RX + 1, 4.7], [4, 6.2], [-3.5, 8.0]), 1.55, 0.2);
  // oil and fluid stains: under the lift, by the cabinets, by the covered car, by the compressor
  g.globalCompositeOperation = 'lighter';
  const stain = (x, z, r, a) => { for (let k = 0; k < 4; k++) blob(x + (R() - 0.5) * r, z + (R() - 0.5) * r * 0.7, r * (0.3 + R() * 0.5), 120 * a, 30 * a, 60 * a, 0.9); };
  stain(-9.3, -4.2, 1.1, 0.8); stain(-9.0, -5.4, 0.6, 0.6); stain(-8.6, -3.4, 0.4, 0.5); stain(-1.5, -8.7, 0.8, 0.45); stain(5.2, -8.4, 0.6, 0.4);
  stain(-6.2, 7.9, 0.9, 0.5); stain(9.6, 8.2, 0.5, 0.6); stain(-10.8, 7.2, 0.5, 0.5); stain(10.5, -8.6, 0.7, 0.45);
  for (let i = 0; i < 60; i++) { const x = -RX + R() * 2 * RX, z = -RZ + R() * 2 * RZ; if (Math.hypot(x, z) < 3.2) continue; blob(x, z, 0.05 + R() * 0.18, 140, 20, 40, 0.8); }   // drips
  // grime along the walls (dust and splash at the skirting)
  g.globalCompositeOperation = 'lighter';
  const edge = (x0, z0, x1, z1) => { const gr = g.createLinearGradient(X(x0), Z(z0), X(x1), Z(z1)); gr.addColorStop(0, 'rgba(60,90,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(Math.min(X(x0), X(x1)), Math.min(Z(z0), Z(z1)), Math.max(Math.abs(X(x1) - X(x0)), 4), Math.max(Math.abs(Z(z1) - Z(z0)), 4)); };
  g.save(); g.fillStyle = 'black';
  const e = 0.9;
  { const gr = g.createLinearGradient(0, 0, e * S, 0); gr.addColorStop(0, 'rgba(50,80,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, e * S, H); }
  { const gr = g.createLinearGradient(W, 0, W - e * S, 0); gr.addColorStop(0, 'rgba(50,80,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(W - e * S, 0, e * S, H); }
  { const gr = g.createLinearGradient(0, 0, 0, e * S); gr.addColorStop(0, 'rgba(50,80,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, e * S); }
  { const gr = g.createLinearGradient(0, H, 0, H - e * S); gr.addColorStop(0, 'rgba(50,80,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, H - e * S, W, e * S); }
  g.restore(); void edge;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}
// perforated hardboard / steel pegboard, 25 mm pitch
function pegTexture() {
  const [c, g] = canvas(256, 256); g.fillStyle = '#7a7d80'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#1a1b1c'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(16 + x * 32, 16 + y * 32, 4.2, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// plain corrugated cardboard boxes
function cardboardTexture() {
  const [c, g] = canvas(256, 256), R = rng(3); g.fillStyle = '#a27c52'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '60,40,20' : '200,170,130'},${0.04 + R() * 0.05})`; g.fillRect(R() * 256, R() * 256, 1 + R() * 3, 1 + R() * 3); }
  g.fillStyle = 'rgba(205,180,120,0.55)'; g.fillRect(0, 118, 256, 20);               // packing tape
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ------------------------------------------------------------------------------------------------ the garage
export class Garage {
  constructor(renderer) {
    this.r = renderer; this.gl = renderer.gl;
    this.scene = new THREE.Scene(); this.scene.name = 'garage';
    this.scene.fog = new THREE.FogExp2(0x000000, 0);      // same program variants as the map scene (car shaders are shared); ATMOS fog is zeroed while inside
    this.scene.background = new THREE.Color(0x000000);
    this.ready = false; this.on = false; this.car = null; this.spot = SPOT;
    this.spin = { off: 0, v: 0, drag: false, samples: [] };     // [garage] drag to spin (see spinStart)
    this.planarCam = new THREE.PerspectiveCamera(); this.texMat = new THREE.Matrix4();
    this.stats = { calls: 0 };
    this.uPlanar = { tPlanar: { value: null }, uPlanarMat: { value: new THREE.Matrix4() }, uPlanarOn: { value: 0 } };
  }

  load() { return this._load || (this._load = this.build().then(() => { this.ready = true; return this; })); }

  async build() {
    RectAreaLightUniformsLib.init();
    const S = this.scene, B = new Batch();
    const [conc, wall, deck, rail, cont] = await Promise.all([
      loadTexSet('concrete', { repeat: 1, aniso: 8 }), loadTexSet('concrete_wall', { repeat: 1, aniso: 8 }), loadTexSet('deck', { repeat: 1, aniso: 8 }),
      loadTexSet('metal_rail', { repeat: 1, aniso: 4 }), loadTexSet('container', { repeat: 1, aniso: 8 })]);
    const M = this.mats = this.materials({ conc, wall, deck, rail, cont });

    // ---- shell
    const floor = new THREE.Mesh(plane(2 * RX, 2 * RZ, 3), M.floor); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.name = 'garage_floor'; S.add(floor); this.floor = floor;
    const W = new THREE.Group(); W.name = 'garage_shell'; S.add(W);
    const wallAt = (w, x, z, ry) => { const up = new THREE.Mesh(plane(w, RH - 1.2, 3), M.wall); up.position.set(x, 1.2 + (RH - 1.2) / 2, z); up.rotation.y = ry; W.add(up);
      const lo = new THREE.Mesh(plane(w, 1.2, 1), M.wainscot); lo.position.set(x, 0.6, z); lo.rotation.y = ry; W.add(lo); up.receiveShadow = lo.receiveShadow = true; };
    wallAt(2 * RX, 0, -RZ, 0); wallAt(2 * RX, 0, RZ, Math.PI); wallAt(2 * RZ, -RX, 0, Math.PI / 2);
    // right wall (x = +RX) has the two roller doors: wall pieces around the openings
    const doorZ = [-4.5, 4.5], doorW = 3.8, doorH = 4.0;
    { const segs = [[-RZ, doorZ[0] - doorW / 2], [doorZ[0] + doorW / 2, doorZ[1] - doorW / 2], [doorZ[1] + doorW / 2, RZ]];
      for (const [a, b] of segs) { const w = b - a, c = (a + b) / 2; const up = new THREE.Mesh(plane(w, RH - 1.2, 3), M.wall); up.position.set(RX, 1.2 + (RH - 1.2) / 2, c); up.rotation.y = -Math.PI / 2; W.add(up);
        const lo = new THREE.Mesh(plane(w, 1.2, 1), M.wainscot); lo.position.set(RX, 0.6, c); lo.rotation.y = -Math.PI / 2; W.add(lo); }
      for (const z of doorZ) { const hd = new THREE.Mesh(plane(doorW, RH - doorH, 3), M.wall); hd.position.set(RX, doorH + (RH - doorH) / 2, z); hd.rotation.y = -Math.PI / 2; W.add(hd); } }
    // ceiling: black roof deck, steel portal beams every 4 m, purlins
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2 * RX, 2 * RZ), M.ceiling); ceil.rotation.x = Math.PI / 2; ceil.position.y = RH; S.add(ceil);
    for (let x = -RX + 2; x <= RX - 2; x += 4) { B.box('beam', 0.22, 0.5, 2 * RZ, x, RH - 0.25, 0); B.box('beam', 0.3, 0.025, 2 * RZ, x, RH - 0.5, 0); }
    for (let z = -RZ + 2.5; z < RZ; z += 2.5) B.box('beam', 2 * RX, 0.16, 0.08, 0, RH - 0.58, z);
    for (let x = -RX + 2; x <= RX - 2; x += 4) for (const z of [-RZ, RZ]) B.box('beam', 0.3, RH, 0.22, x, RH / 2, z + Math.sign(-z) * 0.11);   // wall columns
    // skirting kick and a corner guard line
    for (const z of [-RZ + 0.01, RZ - 0.01]) B.box('kick', 2 * RX, 0.1, 0.02, 0, 0.05, z);
    B.box('kick', 0.02, 0.1, 2 * RZ, -RX + 0.01, 0.05, 0);

    // ---- roller doors (x = +RX): slatted curtain, guides, the roll box, a window row of daylight, rubber seal
    for (const z of doorZ) {
      const cur = new THREE.Mesh(plane(doorW, doorH, 1.2), M.door); cur.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) { const u = a[i], vv = a[i + 1]; a[i] = vv; a[i + 1] = u; } });
      cur.position.set(RX - 0.06, doorH / 2, z); cur.rotation.y = -Math.PI / 2; cur.receiveShadow = true; S.add(cur);
      for (const s of [-1, 1]) { B.box('steel', 0.14, doorH + 0.3, 0.1, RX - 0.08, (doorH + 0.3) / 2, z + s * (doorW / 2 + 0.05)); }
      B.box('steel', 0.62, 0.62, doorW + 0.5, RX - 0.36, doorH + 0.32, z);                       // roll housing
      B.box('rubber', 0.08, 0.05, doorW, RX - 0.08, 0.025, z);                                      // bottom seal
      for (let k = 0; k < 6; k++) B.box('daylight', 0.02, 0.22, 0.5, RX - 0.07, 2.95, z - doorW / 2 + 0.42 + k * (doorW - 0.84) / 5);   // vision panels
      B.box('steel', 0.14, 0.24, 0.14, RX - 0.1, 1.3, z + doorW / 2 + 0.45); B.box('signal', 0.03, 0.05, 0.05, RX - 0.18, 1.34, z + doorW / 2 + 0.45);   // push-button box
    }

    // ---- turntable: fine dark tread-plate deck (tire scuffs where the cars stand), brushed anodised alloy edge band, a
    // faint light line at the floor
    { const top = new THREE.CircleGeometry(2.86, 96); top.rotateX(-Math.PI / 2); const t = new THREE.Mesh(top, M.turntable); t.position.set(SPOT.x, 0.05, SPOT.z); t.receiveShadow = true; S.add(t);
      const band = new THREE.CylinderGeometry(2.9, 2.92, 0.05, 128, 1, true); const uv = band.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 18, uv.getY(i) * 0.05);
      const b = new THREE.Mesh(band, M.ringAlloy); b.position.set(SPOT.x, 0.025, SPOT.z); b.receiveShadow = true; S.add(b);
      B.add('alloy', new THREE.TorusGeometry(2.88, 0.022, 8, 128), SPOT.x, 0.05, SPOT.z, 0, Math.PI / 2);   // rounded lip between deck and band
      B.add('glowring', new THREE.TorusGeometry(2.95, 0.008, 6, 128), SPOT.x, 0.004, SPOT.z, 0, Math.PI / 2); }

    // ---- ceiling light: a hexagon LED grid suspended 3.6 m over the turntable, fluorescent twin-tube fixtures elsewhere.
    // Fixtures hang under the portal beams (x = -10, -6, -2, 2, 6, 10; bottom flange 5.1 m) on two steel cables each with a
    // drooping power cord to the beam, tubes ~3.3 m above the floor (models placed in props()).
    this.hexGrid(B, 0, HEX_Y, 0, 0.62, 3.9, 2.9);
    this.fixtures = [[-10, -7.6], [-10, -4.2], [-10, -0.8], [-10, 3.6], [-6, 7.6], [-6, -7.6], [-2, -7.6], [2, -7.6], [6, -7.6], [10, -4.6], [10, 0], [10, 4.6], [6, 7.6], [2, 7.6], [-2, 7.6]];
    for (const [x, z] of this.fixtures) {
      const top = RH - 0.5, y0 = FIX_Y + 0.11;
      for (const s of [-1, 1]) { B.cyl('wire', 0.0025, 0.0025, top - y0, x, (top + y0) / 2, z + s * 0.55, 5); B.box('steel', 0.03, 0.03, 0.03, x, top - 0.012, z + s * 0.55); B.cyl('steel', 0.006, 0.006, 0.04, x, y0 + 0.01, z + s * 0.55, 6); }
      const pts = []; for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push(new THREE.Vector3(x + 0.06 + Math.sin(k * Math.PI) * 0.12, y0 + (top - y0) * k - Math.sin(k * Math.PI) * 0.18, z + 0.15 + k * 0.35)); }
      B.add('cord', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.005, 5));
    }

    // ---- back wall (z = -RZ): tool cabinets, pegboard with tools, workbench, shelving
    this.cabinets(B, -3.2, -RZ + 0.34);
    { const pb = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.25), M.peg); pb.position.set(-3.2, 2.05, -RZ + 0.03); S.add(pb);
      M.peg.map.repeat.set(4.2 / 0.25, 1.25 / 0.25);
      B.box('alloy', 4.26, 0.03, 0.04, -3.2, 2.69, -RZ + 0.03); B.box('alloy', 4.26, 0.03, 0.04, -3.2, 1.41, -RZ + 0.03);
      this.wallTools(B, -3.2, -RZ + 0.05); }
    // air line along the walls at 3.1 m, drops with couplers
    B.cyl('galv', 0.025, 0.025, 2 * RX - 0.4, 0, 3.1, -RZ + 0.12, 8, 0, 0, Math.PI / 2);
    B.cyl('galv', 0.025, 0.025, 2 * RZ - 0.4, -RX + 0.12, 3.1, 0, 8, 0, Math.PI / 2);
    for (const [x, z] of [[-6.4, -RZ + 0.12], [1.5, -RZ + 0.12], [-RX + 0.12, -6.5], [-RX + 0.12, 1.5]]) { B.cyl('galv', 0.018, 0.018, 1.6, x, 2.3, z, 8); B.box('signal', 0.06, 0.09, 0.06, x, 1.48, z); B.cyl('steel', 0.02, 0.02, 0.1, x, 1.39, z, 8); }
    // electrical conduit and outlet boxes along the wainscot
    B.cyl('galv', 0.012, 0.012, 2 * RX - 0.4, 0, 1.32, -RZ + 0.04, 6, 0, 0, Math.PI / 2);
    for (let x = -10; x <= 10; x += 2.5) B.box('steel', 0.1, 0.14, 0.05, x, 1.2, -RZ + 0.04);
    B.cyl('galv', 0.012, 0.012, 2 * RZ - 0.4, -RX + 0.04, 1.32, 0, 6, 0, Math.PI / 2);
    for (let z = -8; z <= 8; z += 2.5) B.box('steel', 0.05, 0.14, 0.1, -RX + 0.04, 1.2, z);
    // breaker panel and switch box by the doors
    B.box('greyPaint', 0.12, 1.0, 0.7, RX - 0.07, 1.75, 0); B.box('steel', 0.02, 0.9, 0.6, RX - 0.135, 1.75, 0);
    // fire extinguishers on brackets (by each door) and a hose reel at the lift
    this.extinguisher(B, RX - 0.14, 0.95, -1.6, -Math.PI / 2); this.extinguisher(B, -RX + 0.14, 0.95, 4.4, Math.PI / 2); this.extinguisher(B, 6.2, 0.95, -RZ + 0.14, 0);
    this.hoseReel(B, -RX + 0.2, 2.2, -1.2);
    // two-post lift on the left (the lift bay), yellow safety line around it
    // two-post lift bays (the lift models are placed in props()): yellow safety lines around them
    for (const [x0, z0, x1, z1] of [[-11.9, -7.6, -7.0, -7.6], [-7.0, -7.6, -7.0, -0.8], [-7.0, -0.8, -11.9, -0.8], [5.3, 5.7, 11.9, 5.7], [5.3, 5.7, 5.3, 9.9]]) { const l = Math.hypot(x1 - x0, z1 - z0); B.box('lineYellow', Math.abs(x1 - x0) + 0.1, 0.004, Math.abs(z1 - z0) + 0.1, (x0 + x1) / 2, 0.002, (z0 + z1) / 2); void l; }
    // tire rack on the left wall, front corner
    this.tireRackFrame(B, -RX + 0.45, 5.2);
    // floor drain
    B.box('steel', 0.5, 0.01, 0.5, -3.6, 0.004, -3.6);
    B.build(M, S, { beam: { cast: false }, steel: { cast: true }, galvanised: { cast: false }, cabinetRed: { cast: true }, cabinetBlack: { cast: true }, alloy: { cast: true }, liftGrey: { cast: true }, tireBlack: { cast: true } });

    // ---- library props
    await this.props();

    // ---- lights
    const key = this.key = new THREE.RectAreaLight(0xfff8f0, 3.4, 7.6, 5.6); key.position.set(SPOT.x, HEX_Y - 0.03, SPOT.z); key.lookAt(SPOT.x, 0, SPOT.z); S.add(key);
    const sp = this.shadowLight = new THREE.SpotLight(0xfff6ee, 70, 14, 0.7, 0.95, 1.6); sp.position.set(SPOT.x + 0.4, HEX_Y + 0.4, SPOT.z + 0.3); sp.target.position.set(SPOT.x, 0, SPOT.z);
    sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.0002; sp.shadow.normalBias = 0.02; sp.shadow.radius = 6; sp.shadow.camera.near = 1.5; sp.shadow.camera.far = 6;
    S.add(sp); S.add(sp.target);
    // fills where the fixture rows are (the rows' own light; the walls and corners stay darker than the turntable)
    const f1 = new THREE.PointLight(0xfff1df, 16, 11, 1.8); f1.position.set(-10, FIX_Y - 0.1, -4.2); S.add(f1);
    const f2 = new THREE.PointLight(0xeef2ff, 13, 11, 1.8); f2.position.set(10, FIX_Y - 0.1, 0); S.add(f2);
    const f3 = new THREE.PointLight(0xfff4e6, 12, 10, 1.8); f3.position.set(0, FIX_Y - 0.1, -7.6); S.add(f3);
    this.fills = [f1, f2, f3];
    this.hemi = new THREE.HemisphereLight(0xdfe4ea, 0x2a2725, 0.12); S.add(this.hemi);
    // [refl] probeRoom: the car probe's reflections are box-projected onto the room itself (walls, floor, and the light level:
    // the hex grid and the fixtures hang at 3.3-3.6 m), so the lights and doors sit where they are in the paint and the glass
    // from every orbit angle (reflect.js PARALLAX_CHUNK)
    // [carlook] probeSize: the room never moves and the car stands still, so its probe is drawn once (until it converges) and can
    // be sharp: 512 px faces instead of the tier's 128-256 (mip 0 is what the clear coat reads; 16 MB, only while the garage is open)
    this.proxy = { scene: S, sun: sp, sky: null, env: { probeRoom: [[-RX, 0, -RZ], [RX, HEX_Y, RZ]], probeSize: 512 }, root: S, _xsHold: false };

    S.traverse((o) => { if (o.isMesh) o.matrixAutoUpdate = false; o.updateMatrix && o.updateMatrix(); });
    S.updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------------------------------------- materials
  materials({ conc, wall, deck, rail, cont }) {
    const std = (o) => new THREE.MeshStandardMaterial(o), phys = (o) => new THREE.MeshPhysicalMaterial(o);
    const M = {};
    // floor: grey sealed concrete, polished: low roughness from the slab texture, wear from the grime map, the floor mirror
    const grime = this.grime = grimeTexture();
    M.floor = std({ map: conc.map, normalMap: conc.normalMap, roughnessMap: conc.armMap, aoMap: null, color: new THREE.Color(0.4, 0.4, 0.41), roughness: 1, metalness: 0, envMapIntensity: 1 });
    M.floor.normalScale.set(0.35, 0.35); M.floor.name = 'garage:floor';
    const U = this.uPlanar; U.tGrime = { value: grime }; U.uRoom = { value: new THREE.Vector4(-RX, -RZ, 1 / (2 * RX), 1 / (2 * RZ)) };
    chainCompile(M.floor, (sh) => {
      atmosInject(sh);                                          // [shader] declares vAtW: the prototype hook can miss these materials (a no-op when it ran)
      Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D tPlanar, tGrime; uniform mat4 uPlanarMat; uniform float uPlanarOn; uniform vec4 uRoom;
          vec3 gPlanar(vec3 ibl, float rough, vec2 ripple, vec3 wp) {
            if (uPlanarOn < 0.5) return ibl;
            vec4 pc = uPlanarMat * vec4(wp, 1.0); vec2 uv = pc.xy / pc.w + ripple * 0.03;
            float lod = rough * 7.0; vec3 a = textureLod(tPlanar, uv, lod).rgb;
            a += textureLod(tPlanar, uv + vec2(0.0, 0.004 + rough * 0.02), lod + 1.0).rgb;
            a += textureLod(tPlanar, uv - vec2(0.0, 0.004 + rough * 0.02), lod + 1.0).rgb;
            return a / 3.0;
          }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec4 gW = texture2D(tGrime, (vAtW.xz - uRoom.xy) * uRoom.zw);
          diffuseColor.rgb *= 1.0 - 0.55 * gW.r;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(0.07, 0.26, smoothstep(0.25, 0.95, roughnessFactor)) + 0.42 * gW.g + 0.15 * gW.r;`)
        .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('radiance += iblRadiance;', 'iblRadiance = gPlanar(iblRadiance, material.roughness, (normal - nonPerturbedNormal).xz, vAtW);\n\tradiance += iblRadiance;'));
    }, 'garage-floor');
    // walls: painted board-formed concrete, a little dirtier toward the floor; lower band: diamond tread plate
    M.wall = std({ map: wall.map, normalMap: wall.normalMap, roughnessMap: wall.armMap, color: new THREE.Color(0.36, 0.37, 0.385), roughness: 1, metalness: 0 });
    M.wall.normalScale.set(0.5, 0.5);
    chainCompile(M.wall, (sh) => { atmosInject(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(1.2, 2.6, vAtW.y)) * mix(0.9, 1.0, smoothstep(5.4, 4.2, vAtW.y));`); }, 'garage-wall');
    M.wainscot = std({ map: deck.map, normalMap: deck.normalMap, roughnessMap: deck.armMap, metalnessMap: deck.armMap, color: new THREE.Color(0.34, 0.35, 0.36), roughness: 1, metalness: 1 });
    // roller door: light grey painted corrugated slats (the container sheet turned on its side)
    M.door = std({ map: cont.map, normalMap: cont.normalMap, roughnessMap: cont.armMap, color: new THREE.Color(0.72, 0.73, 0.74), roughness: 1, metalness: 0.15 });
    M.ceiling = std({ color: 0x0b0b0c, roughness: 0.92 });
    M.beam = std({ color: 0x141516, roughness: 0.7, metalness: 0.3 });
    M.kick = std({ color: 0x1b1c1d, roughness: 0.6 });
    M.steel = std({ map: rail.map, roughnessMap: rail.armMap, color: new THREE.Color(0.42, 0.43, 0.45), roughness: 1, metalness: 0.85 });
    M.galv = std({ color: 0x9a9da0, roughness: 0.42, metalness: 0.9 });
    M.greyPaint = std({ color: 0x8c8f92, roughness: 0.45, metalness: 0.2 });
    M.alloy = std({ color: 0xc9cdd1, roughness: 0.22, metalness: 1 });
    M.chrome = std({ color: 0xe2e5e8, roughness: 0.06, metalness: 1 });
    M.rubber = std({ color: 0x0d0d0e, roughness: 0.85 });
    M.cable = std({ color: 0x111111, roughness: 0.6 });
    M.housing = std({ color: 0x1c1d1f, roughness: 0.45, metalness: 0.6 });
    // turntable deck: the tread-plate set at a fine scale, dark anodised; the cars' tire band scuffed and duller
    M.turntable = std({ map: deck.map.clone(), normalMap: deck.normalMap.clone(), roughnessMap: deck.armMap.clone(), metalnessMap: deck.armMap.clone(), color: new THREE.Color(0.16, 0.165, 0.175), roughness: 1.15, metalness: 0.85 });
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) { const t = M.turntable[k]; t.repeat.set(5.7 / 1.4, 5.7 / 1.4); t.needsUpdate = true; }
    M.turntable.normalScale.set(0.7, 0.7);
    { const uS = { value: new THREE.Vector2(SPOT.x, SPOT.z) };
      chainCompile(M.turntable, (sh) => { atmosInject(sh); sh.uniforms.uSpot = uS; sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uSpot;\nfloat tth(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec2 tq = vAtW.xz - uSpot; float tr = length(tq), ta = atan(tq.y, tq.x);
          float scuff = smoothstep(0.55, 0.0, abs(tr - 1.15)) * (0.55 + 0.45 * tth(vec2(floor(ta * 40.0), floor(tr * 30.0))));
          float edge = smoothstep(2.5, 2.86, tr);
          diffuseColor.rgb *= (1.0 - 0.28 * scuff) * (1.0 + 0.25 * edge);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * 0.75 + 0.2 * scuff, 0.18, 0.85);'); }, 'garage-turntable'); }
    M.ringAlloy = std({ map: rail.map.clone(), roughnessMap: rail.armMap.clone(), color: new THREE.Color(0.78, 0.8, 0.83), roughness: 0.75, metalness: 1 });
    for (const k of ['map', 'roughnessMap']) { M.ringAlloy[k].repeat.set(18, 0.05); M.ringAlloy[k].needsUpdate = true; }
    M.wire = std({ color: 0x8c9095, roughness: 0.35, metalness: 1 });
    M.cord = std({ color: 0x0c0c0d, roughness: 0.55 });
    M.cabinetRed = phys({ color: 0x7a0f12, roughness: 0.3, metalness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.12 });
    M.cabinetBlack = phys({ color: 0x18191b, roughness: 0.32, metalness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.15 });
    M.liftGrey = phys({ color: 0x2b2e33, roughness: 0.4, metalness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.3 });
    M.yellow = std({ color: 0xd9a514, roughness: 0.5, metalness: 0.1 });
    M.lineYellow = std({ color: 0xc9a227, roughness: 0.5, metalness: 0 });
    M.extRed = phys({ color: 0xa10d0d, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 });
    M.hoseYellow = std({ color: 0xc8a018, roughness: 0.5 });
    M.tireBlack = std({ color: 0x101011, roughness: 0.78 });
    M.wood = std({ color: 0x6b4a2c, roughness: 0.75 });
    M.cardboard = std({ map: cardboardTexture(), roughness: 0.9 });
    M.jug = std({ color: 0x2f3a46, roughness: 0.5 });
    M.jug2 = std({ color: 0xb8b3a4, roughness: 0.55 });
    M.peg = std({ map: pegTexture(), color: 0xb5b8bb, roughness: 0.55, metalness: 0.3 });
    // light emitters (HDR: well above 1 so they bloom and light the probe / environment map)
    const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false });
    M.led = glow(0xfff6ec, 4); M.hex = glow(0xfffaf4, 4.2); M.glowring = glow(0xdfe8ff, 0.9); M.daylight = glow(0xcfe0f5, 2.6); M.signal = glow(0x3aff6a, 1.4);
    return M;
  }

  // hexagon LED grid (flat-top hexes, edge s) inside an ellipse (ax, az) around (cx, cz): one tube per unique edge
  hexGrid(B, cx, y, cz, s, ax, az) {
    const seen = new Set(), h3 = Math.sqrt(3), N = Math.ceil(Math.max(ax, az) / s) + 2;
    for (let q = -N; q <= N; q++) for (let r = -N; r <= N; r++) {
      const x = s * 1.5 * q, z = s * h3 * (r + q / 2); if ((x / ax) ** 2 + (z / az) ** 2 > 1) continue;
      const v = []; for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k; v.push([x + s * Math.cos(a), z + s * Math.sin(a)]); }
      for (let k = 0; k < 6; k++) {
        const [x0, z0] = v[k], [x1, z1] = v[(k + 1) % 6], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, id = Math.round(mx * 100) + ',' + Math.round(mz * 100);
        if (seen.has(id)) continue; seen.add(id);
        const ang = Math.atan2(x1 - x0, z1 - z0);
        B.box('hex', 0.05, 0.03, s - 0.03, cx + mx, y, cz + mz, ang);
        B.box('housing', 0.062, 0.025, s - 0.03, cx + mx, y + 0.026, cz + mz, ang);
      }
      if ((q + r) % 3 === 0) { const hx = cx + x + s, hz = cz + z, top = RH - 0.66; B.cyl('wire', 0.0025, 0.0025, top - y, hx, (top + y) / 2, hz, 5); B.box('steel', 0.04, 0.02, 0.04, hx, y + 0.045, hz); }   // steel drops to the purlins
    }
  }

  // roll cabinets + top chests along the back wall, a black one and a red one
  cabinets(B, cx, z) {
    const unit = (x, w, key) => {
      const d = 0.62, h = 1.02, top = 0.6;
      B.box(key, w, h - 0.12, d, x, 0.12 + (h - 0.12) / 2, z);                                     // body
      for (const s of [-1, 1]) for (const zz of [-1, 1]) { B.cyl('rubber', 0.055, 0.055, 0.05, x + s * (w / 2 - 0.1), 0.06, z + zz * (d / 2 - 0.1), 12, 0, 0, Math.PI / 2); B.box('steel', 0.09, 0.05, 0.07, x + s * (w / 2 - 0.1), 0.105, z + zz * (d / 2 - 0.1)); }
      B.box('rubber', w + 0.02, 0.02, d + 0.02, x, h + 0.01, z);                                       // worktop mat
      // drawers: fronts proud of the body with a gap, full-width alloy pulls
      const rows = [0.09, 0.09, 0.09, 0.12, 0.12, 0.17, 0.17]; let y = h - 0.04;
      for (const rh of rows) { y -= rh; B.box(key, w - 0.06, rh - 0.012, 0.02, x, y + rh / 2, z + d / 2 + 0.008); B.box('alloy', w - 0.16, 0.018, 0.03, x, y + rh - 0.025, z + d / 2 + 0.028); }
      // top chest with a lid
      const tz = z - 0.08, td = 0.46; let ty = h + 0.02;
      B.box(key, w, top, td, x, ty + top / 2, tz);
      const trows = [0.07, 0.07, 0.07, 0.09, 0.11]; let yy = ty + top - 0.12;
      for (const rh of trows) { yy -= rh; if (yy < ty) break; B.box(key, w - 0.06, rh - 0.012, 0.02, x, yy + rh / 2, tz + td / 2 + 0.008); B.box('alloy', w - 0.16, 0.014, 0.024, x, yy + rh - 0.02, tz + td / 2 + 0.024); }
      B.box(key, w + 0.02, 0.05, td + 0.02, x, ty + top + 0.02, tz); B.box('alloy', w * 0.6, 0.02, 0.03, x, ty + top - 0.05, tz + td / 2 + 0.03);
      // side handle
      B.cyl('alloy', 0.014, 0.014, d - 0.12, x - w / 2 - 0.06, 0.92, z, 8, 0, Math.PI / 2); for (const zz of [-1, 1]) B.box('alloy', 0.07, 0.02, 0.02, x - w / 2 - 0.03, 0.92, z + zz * (d / 2 - 0.06));
    };
    unit(cx - 1.05, 1.9, 'cabinetBlack'); unit(cx + 1.1, 1.6, 'cabinetRed');
    // small items on the worktop: a parts tray, a few sockets, a spray can (no labels)
    B.box('steel', 0.36, 0.04, 0.24, cx - 1.4, 1.06, z + 0.05); for (let i = 0; i < 6; i++) B.cyl('chrome', 0.012 + i * 0.002, 0.012 + i * 0.002, 0.05, cx - 1.54 + i * 0.05, 1.08, z + 0.05, 10);
    B.cyl('jug', 0.033, 0.033, 0.2, cx + 0.7, 1.13, z + 0.12, 12); B.cyl('chrome', 0.02, 0.02, 0.03, cx + 0.7, 1.245, z + 0.12, 10);
  }
  // pegboard tools: wrenches in a fan, screwdrivers, pliers, a hammer (simple shapes, no brands)
  wallTools(B, cx, z) {
    for (let i = 0; i < 11; i++) { const L = 0.14 + i * 0.022, x = cx - 1.8 + i * 0.075; B.box('chrome', 0.016, L, 0.006, x, 1.95 - L / 2, z + 0.02); B.cyl('chrome', 0.017, 0.017, 0.007, x, 1.95, z + 0.02, 10, 0, Math.PI / 2); B.cyl('chrome', 0.014, 0.014, 0.007, x, 1.95 - L, z + 0.02, 10, 0, Math.PI / 2); }
    for (let i = 0; i < 8; i++) { const x = cx - 0.6 + i * 0.07; B.cyl(i % 2 ? 'cabinetRed' : 'cabinetBlack', 0.014, 0.012, 0.11, x, 2.4, z + 0.03, 8); B.cyl('chrome', 0.003, 0.003, 0.16, x, 2.265, z + 0.03, 6); }
    for (let i = 0; i < 4; i++) { const x = cx + 0.25 + i * 0.13; B.box('rubber', 0.02, 0.12, 0.012, x - 0.016, 1.72, z + 0.02, 0, 0, 0.12); B.box('rubber', 0.02, 0.12, 0.012, x + 0.016, 1.72, z + 0.02, 0, 0, -0.12); B.box('steel', 0.04, 0.06, 0.012, x, 1.81, z + 0.02); }
    B.box('wood', 0.03, 0.32, 0.03, cx + 1.1, 1.9, z + 0.03); B.box('steel', 0.13, 0.04, 0.04, cx + 1.1, 2.07, z + 0.03);
    for (let i = 0; i < 3; i++) B.cyl('galv', 0.045, 0.045, 0.1, cx + 1.45 + i * 0.16, 2.3, z + 0.06, 14, 0, Math.PI / 2);      // tape / wire rolls
    B.box('steel', 0.5, 0.02, 0.16, cx + 1.6, 1.62, z + 0.08); for (let i = 0; i < 4; i++) B.cyl(i % 2 ? 'jug2' : 'jug', 0.035, 0.035, 0.18, cx + 1.42 + i * 0.12, 1.72, z + 0.08, 10);   // small shelf, bottles (no labels)
  }
  extinguisher(B, x, y, z, ry) {
    const c = Math.cos(ry), s = Math.sin(ry), off = (d) => [x + s * d, z + c * d];
    const [bx, bz] = off(0.1);
    B.add('extRed', new THREE.LatheGeometry([[0, 0], [0.075, 0], [0.08, 0.02], [0.08, 0.44], [0.07, 0.5], [0.03, 0.54], [0, 0.55]].map(([a, b]) => new THREE.Vector2(a, b)), 20), bx, y, bz);
    B.cyl('chrome', 0.018, 0.018, 0.05, bx, y + 0.575, bz, 10); B.box('rubber', 0.12, 0.02, 0.03, bx, y + 0.61, bz, ry); B.box('rubber', 0.1, 0.015, 0.03, bx, y + 0.585, bz, ry);
    B.add('rubber', new THREE.TorusGeometry(0.06, 0.008, 6, 16, Math.PI * 1.4), bx + c * 0.06, y + 0.4, bz - s * 0.06, ry + Math.PI / 2, 0, -0.4);
    B.box('steel', 0.06, 0.2, 0.02, ...[x + s * 0.01, y + 0.42, z + c * 0.01], ry);
  }
  hoseReel(B, x, y, z) {
    B.box('steel', 0.04, 0.5, 0.5, x, y, z); B.cyl('steel', 0.03, 0.03, 0.3, x + 0.15, y, z, 8, 0, 0, Math.PI / 2);
    for (const d of [0.05, 0.3]) B.cyl('liftGrey', 0.24, 0.24, 0.015, x + d, y, z, 24, 0, 0, Math.PI / 2);
    for (let k = 0; k < 4; k++) B.add('hoseYellow', new THREE.TorusGeometry(0.15, 0.012, 6, 32), x + 0.1 + k * 0.05, y, z, Math.PI / 2);
    // the hose drooping to a coupler hook
    const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(x + 0.18 + t * 0.4, y - 0.15 - Math.sin(t * Math.PI) * 0.9 - t * 0.2, z + 0.1 + t * 0.6)); }
    B.add('hoseYellow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.011, 6));
  }
  tireRackFrame(B, x, cz) {
    const L = 3.8, h1 = 0.42, h2 = 1.32, depth = 0.6;
    for (const dz of [-L / 2, 0, L / 2]) { B.box('steel', 0.05, 2.2, 0.05, x + depth / 2, 1.1, cz + dz); B.box('steel', 0.05, 2.2, 0.05, x - depth / 2 + 0.05, 1.1, cz + dz); }
    for (const y of [h1, h2]) for (const dx of [-0.16, 0.16]) B.box('liftGrey', 0.04, 0.04, L, x + dx, y, cz);
    this.rack = { x, cz, L, h1, h2 };
  }

  // ---------------------------------------------------------------------------------------------- library models
  async props() {
    const loader = new GLTFLoader(), S = this.scene;
    const load = (n) => new Promise((res) => loader.load(ROOT + 'drift/garage/' + n + '.glb', (g) => res(g.scene), undefined, (e) => { console.warn('[garage] prop failed', n, e); res(null); }));
    const names = ['parts_shelf', 'shop_door', 'turbo', 'battery_charger', 'air_compressor', 'lift_2post', 'tool_cabinet', 'top_chest', 'tire_rack', 'tire_pile', 'fluor_lamp', 'covered_scan', 'covered_car', 'shelf_tall', 'shelf_low', 'workbench', 'lockers', 'hand_truck', 'gas_bottle', 'wall_vent', 'drum', 'tire', 'jack_stand', 'trash_can', 'gas_can', 'step_ladder'];
    const P = {}; (await Promise.all(names.map(load))).forEach((s, i) => { P[names[i]] = s; });
    const put = (name, x, z, ry = 0, y = 0, cast = true, s = 1) => {
      const src = P[name]; if (!src) return null; const o = src.clone(true); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s);
      o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = true; if (SMALL_PROPS.has(name)) m.layers.set(SMALL); } }); S.add(o); return o;
    };
    // front wall: the covered second car, a drum, the compressor
    // the user's garage set: two-post lifts (one in the lift bay, a free one in the back bay), roll cabs and a top chest,
    // a rusty tire rack and a worn tire pile, the covered cars
    put('lift_2post', -9.6, -4.2, 0); put('lift_2post', 8.6, 7.8, Math.PI / 2);
    // the scanned car cover: dark charcoal fabric with a sheen (folds catch the light). The mesh is the scan's good side
    // mirrored (tools/env/scripts/garage_cover_fix.py: the side facing the turntable was a hole), closed, normals outward.
    // One flat color: the scan's photo texture was a patchwork of lit and shaded atlas islands, so the folds carry the look.
    { const c = put('covered_scan', -6.0, 8.1, Math.PI / 2 + 0.04);
      if (c) c.traverse((m) => { if (!m.isMesh) return; const o = m.material; o.map && o.map.dispose(); m.material = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.075, 0.08, 0.088), roughness: 0.9, metalness: 0, sheen: 1, sheenColor: new THREE.Color(0.42, 0.44, 0.47), sheenRoughness: 0.5 }); o.dispose(); }); }
    put('covered_car', 1.6, 8.35, -Math.PI / 2 - 0.03);
    put('tool_cabinet', -0.55, -RZ + 0.3, 0); put('top_chest', -0.55, -RZ + 0.33, 0.04, 1.05);
    put('top_chest', 1.6, -RZ + 0.55, -0.12, 0.94);
    put('tire_rack', 4.9, RZ - 0.45, Math.PI); put('tire_pile', -10.9, 7.9, 0.6); put('tire_pile', 10.9, -7.8, 2.2);
    put('parts_shelf', -RX + 0.36, 1.4, Math.PI / 2); put('shop_door', -2.2, RZ - 0.33, Math.PI, 0, false);
    put('turbo', 2.65, -RZ + 0.42, 0.5, 0.94); put('battery_charger', -5.3, -RZ + 0.45, 0.25);
    put('drum', -10.9, 9.3, 0.3); put('drum', -10.3, 9.45, 1.4); put('gas_can', -9.7, 9.5, 2.6);
    put('air_compressor', 4.75, RZ - 0.5, Math.PI / 2); put('trash_can', -0.4, 9.6, 0.4);
    put('step_ladder', 11.55, 1.3, -Math.PI / 2 + 0.05, 0, true);
    // back wall: shelving with stock, workbench, lockers
    put('workbench', 2.0, -RZ + 0.58, 0); put('shelf_tall', 5.4, -RZ + 0.42, 0); put('shelf_tall', 7.65, -RZ + 0.42, 0); put('shelf_low', 9.8, -RZ + 0.36, 0);
    put('lockers', -7.4, -RZ + 0.25, 0);
    put('gas_bottle', 3.45, -RZ + 0.3, 0.6); put('hand_truck', 3.95, -RZ + 0.62, 0.25);
    put('wall_vent', -RX + 0.05, 3.6, Math.PI / 2, 3.6 - 0.3, false); put('wall_vent', 0.6, -RZ + 0.05, 0, 3.4, false);
    // lift bay: jack stands, a trash can
    put('jack_stand', -7.4, -7.1, 0.4); put('jack_stand', -7.8, -7.3, 1.2); put('trash_can', -11.5, -9.4, 0.2);
    // door side: drum, gas can
    put('drum', 11.2, -8.9, 0.5); put('gas_can', 10.6, -9.2, 1.0);
    // ceiling fixtures: one instanced mesh, the tubes glow from the model's own emission map
    if (P.fluor_lamp) {
      const emit = await new Promise((res) => new THREE.TextureLoader().load(ROOT + 'drift/garage/fluor_emit.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; res(t); }, undefined, () => res(null)));
      P.fluor_lamp.updateMatrixWorld(true);
      P.fluor_lamp.traverse((m) => {
        if (!m.isMesh) return;
        const mat = m.material.clone(); mat.emissive.set(0xfff6ea); mat.emissiveMap = emit; mat.emissiveIntensity = emit ? 5 : 0;
        const im = new THREE.InstancedMesh(m.geometry, mat, this.fixtures.length); im.name = 'garage_fixtures';
        this.fixtures.forEach(([x, z], i) => { _q.setFromEuler(_e.set(0, Math.abs(x) > 8 && Math.abs(z) < 6 ? 0 : 0, 0)); _m.compose(_p.set(x, FIX_Y, z), _q, _s.set(1, 1, 1)).multiply(m.matrixWorld); im.setMatrixAt(i, _m); });
        im.computeBoundingSphere(); S.add(im);
      });
    }
    S.traverse((o) => { if (o.isMesh && o.material && o.material.specularColor && o.material.name === 'Tools chest') o.material.specularColor.setScalar(1); });
    // shelf stock: cardboard boxes, jugs, tires (instanced where repeated)
    const B = new Batch();
    const shelfLevels = [0.08, 0.72, 1.36, 2.0];
    for (const [sx, n] of [[5.4, 4], [7.65, 4]]) for (let k = 0; k < n; k++) {
      const y = shelfLevels[k] + 0.02, R = rng(17 + sx * 10 + k);
      let x = sx - 0.95;
      while (x < sx + 0.9) { const w = 0.25 + R() * 0.3, h = 0.18 + R() * 0.26; if (k === 3 && R() < 0.3) { x += w; continue; } B.box(R() < 0.75 ? 'cardboard' : (R() < 0.5 ? 'jug' : 'jug2'), w * 0.92, Math.min(h, 0.5), 0.36 + R() * 0.2, x + w / 2, y + Math.min(h, 0.5) / 2, -RZ + 0.42 + (R() - 0.5) * 0.08, (R() - 0.5) * 0.1); x += w; }
    }
    B.build(this.mats, S, { cardboard: { cast: true } });
    // tires: on the rack (two tiers, standing), stacked beside the lift, under the shelf
    const tire = P.tire; if (tire) {
      const parts = []; tire.updateMatrixWorld(true); tire.traverse((m) => { if (m.isMesh) parts.push(m); });
      const list = [], rk = this.rack;
      // [x, y, z] = tire centre, then rotations; the tire model lies flat with its base at y = 0 (centre 0.142 up)
      for (const y of [rk.h1, rk.h2]) for (let i = 0; i < 12; i++) list.push([rk.x, y + 0.35, rk.cz - rk.L / 2 + 0.17 + i * 0.3, (i % 3 - 1) * 0.04, Math.PI / 2, 0]);
      for (let i = 0; i < 3; i++) list.push([-11.3, 0.142 + i * 0.284, -0.2, i * 0.7, 0, 0]);
      for (const y of [0.62, 1.1]) for (let i = 0; i < 5; i++) list.push([4.9 - 0.68 + i * 0.34, y + 0.33, RZ - 0.45, (i % 2) * 0.05, Math.PI / 2, Math.PI / 2]);   // standing on the rusty rack
      for (let i = 0; i < 3; i++) list.push([9.8 - 0.55 + i * 0.55, 0.06 + 0.33, -RZ + 0.36, 0, 0, Math.PI / 2]);
      const lift = new THREE.Matrix4().makeTranslation(0, -0.142, 0);
      for (const part of parts) {
        const im = new THREE.InstancedMesh(part.geometry, part.material, list.length); im.castShadow = true; im.receiveShadow = true; im.name = 'garage_tires';
        list.forEach(([x, y, z, ry, rx, rz], i) => { _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1)).multiply(lift).multiply(part.matrixWorld); im.setMatrixAt(i, _m); });
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); S.add(im);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- warm-up + environment
  // compile every garage material (and the shown car's garage variants) in parallel, then render the room's own
  // environment map from the turntable (the car is not in it yet): the ambient light and the fallback reflections
  async warm(camera, model) {
    const gl = this.gl;
    // the car joins the scene only for the (synchronous) program build, then goes back where it was shown
    const root = model && model.root, parent = root && root.parent;
    if (root && !this.on) this.scene.add(root);
    let done = null;
    try { done = gl.compileAsync ? gl.compileAsync(this.scene, camera) : (gl.compile(this.scene, camera), null); } catch (e) { console.warn('[garage] compile', e); }
    if (root && !this.on) { this.scene.remove(root); if (parent) parent.add(root); }
    try { await done; } catch (e) { console.warn('[garage] compile', e); }
    if (!this.envRT) {
      const hide = this.on ? this.car : null; if (hide) hide.visible = false;
      // shadow maps must exist before any garage material is first drawn (a material drawn without them keeps an unbound
      // shadow sampler and every later draw of it is rejected): the first cube face renders them
      const pm = new THREE.PMREMGenerator(gl), prevAuto = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = true; this.shadowLight.shadow.needsUpdate = true;
      try { this.envRT = pm.fromScene(this.scene, 0.02, 0.1, 60, { size: 256, position: new THREE.Vector3(SPOT.x, 1.3, SPOT.z) }); } finally { gl.shadowMap.autoUpdate = prevAuto; }
      pm.dispose(); if (hide) hide.visible = true;
      this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = 0.75;
    }
  }

  // ---------------------------------------------------------------------------------------------- the shown car
  attach(model) {
    const root = model && model.root; if (!root) return;
    if (this.car && this.car !== root && this.car.parent === this.scene) this.scene.remove(this.car);
    if (root.parent !== this.scene) { this.scene.add(root); this.shadowLight.shadow.needsUpdate = true; }
    if (this.car !== root) { this.car = root; this.shadowLight.shadow.needsUpdate = true; }
  }
  placeCar(model) {
    const root = model && model.root; if (!root) return;
    root.position.set(SPOT.x, SPOT.y, SPOT.z); _e.set(0, SPOT.h + Math.PI, 0, 'YXZ'); root.quaternion.setFromEuler(_e);
    if (model.body) { model.body.rotation.x = 0; model.body.rotation.z = 0; }
  }

  // ---------------------------------------------------------------------------------------------- world swap
  enter(g) {
    if (this.on) return; this.on = true;
    const r = g.renderer, pipe = r.pipe, A = ATMOS.uniforms, R = g.reflect;
    this.saved = {
      atmos: { fog: A.uAtFog.value.clone(), fog2: A.uAtFog2.value.clone(), mist: A.uAtMist.value.clone(), sky: A.uAtSky.value.clone(), shadow: A.uAtShadow.value.clone(), far: A.uAtFar.value.clone(), lamp: A.uAtLamp.value.clone() },
      grade: r.grade ? { c: r.grade.uContrast.value, s: r.grade.uSaturation.value, st: r.grade.uShadowTint.value.clone(), ht: r.grade.uHighTint.value.clone() } : null,
      vignette: r.fx.uVignette.value, bloom: pipe ? pipe.look.bloom.slice() : null, lamps: pipe ? pipe.lamps : null, fxPass: pipe ? pipe.fxPass : null,
      reflect: R ? { level: R.level, scene: R.scene, road: R.road, wet: R.wet, gain: R.gain } : null,
      white: r.fx.uWhite ? r.fx.uWhite.value.clone() : null,
    };
    if (g.model) this.attach(g.model);
    r.setWorld(this.scene, g.camera); g.camera.layers.enable(SMALL);
    r.setLook && r.setLook(GARAGE_LOOK);
    if (pipe) { pipe.setBloom(0.08, 0.45, 1.25); pipe.setLamps([]); pipe.fxPass = null; pipe.resetHistory(); }
    if (r.grade) { r.grade.uContrast.value = 1.04; r.grade.uSaturation.value = 1.04; r.grade.uShadowTint.value.setRGB(0, 0, 0); r.grade.uHighTint.value.setRGB(0, 0, 0); }
    this.zeroAtmos();
    if (R) { R.level = this.proxy; R.scene = this.scene; R.road = null; R.wet = false; R.gain = 1; R.applyGain(); R.dirty = true; R.stillN = 0; }
    this.shadowLight.shadow.needsUpdate = true;
  }
  leave(g) {
    if (!this.on) return; this.on = false;
    if (g.camera && g.camera.view && g.camera.view.enabled) g.camera.clearViewOffset(); if (g.cam) g.cam._vs = 0;   // [modshop] no lens shift on the road
    const r = g.renderer, pipe = r.pipe, A = ATMOS.uniforms, R = g.reflect, S = this.saved || {};
    if (this.car && this.car.parent === this.scene) { this.scene.remove(this.car); }
    if (g.model && g.model.root && g.model.root.parent !== g.scene) g.scene.add(g.model.root);
    this.car = null;
    r.setWorld(g.scene, g.camera); g.camera.layers.disable(SMALL);
    if (g.level && g.level.env) r.setLook && r.setLook(g.level.env);
    if (S.atmos) { A.uAtFog.value.copy(S.atmos.fog); A.uAtFog2.value.copy(S.atmos.fog2); A.uAtMist.value.copy(S.atmos.mist); A.uAtSky.value.copy(S.atmos.sky); A.uAtShadow.value.copy(S.atmos.shadow); A.uAtFar.value.copy(S.atmos.far); A.uAtLamp.value.copy(S.atmos.lamp); }
    if (S.grade && r.grade) { r.grade.uContrast.value = S.grade.c; r.grade.uSaturation.value = S.grade.s; r.grade.uShadowTint.value.copy(S.grade.st); r.grade.uHighTint.value.copy(S.grade.ht); }
    r.fx.uVignette.value = S.vignette ?? r.fx.uVignette.value;
    if (S.white && r.fx.uWhite) r.fx.uWhite.value.copy(S.white);
    if (pipe) { if (S.bloom) pipe.setBloom(S.bloom[0], S.bloom[1], S.bloom[2]); pipe.setLamps(S.lamps || []); pipe.fxPass = S.fxPass || null; pipe.resetHistory(); }
    if (R && S.reflect) { Object.assign(R, S.reflect); R.applyGain(); R.dirty = true; R.stillN = 0; }
    if (g.level) { g.level.farC = null; if (g.level.sun && g.level.sun.shadow) g.level.sun.shadow.needsUpdate = true; if (g.level.farSun) g.level.farSun.shadow.needsUpdate = true; }
    this.uPlanar.uPlanarOn.value = 0;
  }
  zeroAtmos() {
    const A = ATMOS.uniforms;
    A.uAtFog.value.x = 0; A.uAtFog2.value.x = 0; A.uAtMist.value.x = 0; A.uAtSky.value.x = 0; A.uAtShadow.value.x = 0; A.uAtFar.value.x = 0; A.uAtLamp.value.w = 0;
  }

  // ---------------------------------------------------------------------------------------------- per frame
  update(dt, t, camera, q) {
    if (!this.on) return;
    this.zeroAtmos();
    const fx = this.r.fx; if (fx.uSunVis) fx.uSunVis.value = 0;
    // three replaces PCFSoftShadowMap by PCFShadowMap only inside its shadow pass. The mirror and the probe draw the garage
    // before that pass with shadow updates off, so after a quality change (level.setupShadows sets PCFSoft) they compiled
    // programs for the other shadow sampler type: GL errors until the main view's first frame. Settle the type up front.
    const sm = this.gl.shadowMap; if (sm.type === THREE.PCFSoftShadowMap) sm.type = THREE.PCFShadowMap;
    const P = (q && q.photo) || {}, pipe = this.r.pipe, U = this.uPlanar;
    // the floor mirror on high / ultra (medium and low: the room's environment map on the floor)
    if (!(P.planar >= 0.5) || !pipe || !camera) { U.uPlanarOn.value = 0; if (this.planar) { this.planar.dispose(); this.planar = null; } return; }
    const w = Math.max(64, Math.round(pipe.w * Math.min(0.5, P.planar))), h = Math.max(64, Math.round(pipe.h * Math.min(0.5, P.planar)));
    if (!this.planar || this.planar.width !== w || this.planar.height !== h) {
      if (this.planar) this.planar.dispose();
      this.planar = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    }
    this.mirror(camera);
    const gl = this.gl, prevRT = gl.getRenderTarget(), prevAuto = gl.autoClear, prevSh = gl.shadowMap.autoUpdate;
    gl.autoClear = true; gl.shadowMap.autoUpdate = false;
    this.floor.visible = false; U.uPlanarOn.value = 0;
    gl.setRenderTarget(this.planar); gl.render(this.scene, this.planarCam);
    this.floor.visible = true;
    gl.setRenderTarget(prevRT); gl.autoClear = prevAuto; gl.shadowMap.autoUpdate = prevSh;
    U.tPlanar.value = this.planar.texture; U.uPlanarMat.value.copy(this.texMat); U.uPlanarOn.value = 1;
  }
  // the camera mirrored in the floor plane (y = 0), oblique near plane on the floor (as three's Reflector)
  mirror(camera) {
    const cam = this.planarCam, n = _v2.set(0, 1, 0), p0 = _p.set(0, 0.001, 0);
    camera.updateMatrixWorld();
    const camPos = _look.setFromMatrixPosition(camera.matrixWorld);
    const view = new THREE.Vector3().subVectors(p0, camPos).reflect(n).negate().add(p0);
    _rot.extractRotation(camera.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(_rot).add(camPos);
    const target = new THREE.Vector3().subVectors(p0, look).reflect(n).negate().add(p0);
    cam.position.copy(view); cam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(n); cam.lookAt(target);
    cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    this.texMat.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    _plane.setFromNormalAndCoplanarPoint(n, p0).applyMatrix4(cam.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const e = cam.projectionMatrix.elements;
    _q4.x = (Math.sign(_clip.x) + e[8]) / e[0]; _q4.y = (Math.sign(_clip.y) + e[9]) / e[5]; _q4.z = -1; _q4.w = (1 + e[10]) / e[14];
    _clip.multiplyScalar(2 / _clip.dot(_q4));
    e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z + 1 - 0.003; e[14] = _clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  // slow orbit around the turntable at a crouching photographer's height; the lens widens to keep the whole car
  orbit(cam, dt, t, C, D = {}) {
    this.orbitView(cam, dt, t, C, D);
    // [modshop] a page with a panel over one side (the MOD SHOP's steps) asks for the car to sit in the free space: the lens
    // is shifted (an off-center projection, so nothing about the camera's position or framing changes), easing in and out
    const want = C.viewShift || 0; C._vs = damp(C._vs || 0, want, 5, dt);
    if (Math.abs(C._vs) > 1e-4) { const w = 1000, hgt = w / (cam.aspect || 1.78); cam.setViewOffset(w, hgt, -C._vs * w, 0, w, hgt); }
    else if (cam.view && cam.view.enabled) { C._vs = 0; cam.clearViewOffset(); }
  }
  orbitView(cam, dt, t, C, D = {}) {
    const hl = (D.length || 4.6) / 2, hw = (D.width || 1.9) / 2, hh = D.height || 1.3;
    // [modshop] the MOD SHOP frames the area a part changes (C.focus = 'front' | 'rear' | 'side' | 'wheel' | 'top'): the camera
    // eases there (and back to the orbit when it is cleared), looking at that spot of the car, the lens a little longer
    if (C.focus && FOCUS[C.focus] && !C.pose) {
      const P = FOCUS[C.focus], fx = Math.sin(SPOT.h), fz = Math.cos(SPOT.h), rx = fz, rz = -fx;   // the car's forward and right in the floor plane
      const a = SPOT.h + P.a, cx = Math.sin(a), cz = Math.cos(a), side = Math.sign(cx * rx + cz * rz) || 1;
      const wb = (D.wheelbase || 2.6) / 2, tr = (D.trackF || 1.55) / 2;
      const f = P.f === 'wheel' ? wb : P.f * hl, s = P.s === 'wheel' ? side * tr : 0;
      const lx = SPOT.x + fx * f + rx * s, lz = SPOT.z + fz * f + rz * s, ly = SPOT.y + P.ly * (P.f === 'wheel' ? 1 : hh / 1.3);
      _v.set(lx + cx * P.r, P.y * (P.f === 'wheel' ? 1 : Math.max(0.8, hh / 1.3)), lz + cz * P.r);
      const k = C.init ? 1 - Math.exp(-dt * 3.2) : 1;
      cam.position.lerp(_v, k); C.init = true;
      C.look = (C.look || new THREE.Vector3(SPOT.x, SPOT.y + 0.58, SPOT.z)).lerp(_look.set(lx, ly, lz), k);
      cam.up.set(0, 1, 0); cam.lookAt(C.look); cam.fov = damp(cam.fov, P.fov, 3.5, dt); cam.updateProjectionMatrix();
      C.fromPose = true; return;
    }
    // [cargrid] fixed pose for thumbnails (C.pose = { a: angle from the car's heading, r, y, fill }): the whole car framed
    if (C.pose) {
      const P = C.pose, a = SPOT.h + (P.a || 0), r = P.r || 6.2;
      cam.position.set(SPOT.x + Math.sin(a) * r, P.y || 1.1, SPOT.z + Math.cos(a) * r); cam.up.set(0, 1, 0); cam.lookAt(_v2.set(SPOT.x, SPOT.y + 0.5, SPOT.z));
      const ph = angDiff(a + Math.PI, SPOT.h), sp = Math.abs(Math.sin(ph)), cp = Math.abs(Math.cos(ph)), half = (hl * sp + hw * cp) * (P.fill || 1) + 0.25;
      const dEff = Math.max(1.6, r - (hl * cp + hw * sp) * 0.5), aspect = cam.aspect || 1.78;
      cam.fov = clamp(Math.max(2 * Math.atan(Math.tan(Math.atan(half / dEff)) / Math.min(aspect, 1.6)), 2 * Math.atan(hh * 0.9 / dEff)) * 180 / Math.PI, 18, 74); cam.updateProjectionMatrix();
      C.init = true; C.fromPose = true; return;
    }
    // [garage] the slow orbit plus whatever the drag added (spinStart): the angle eases after the pointer; the camera rides the
    // circle (no chord through the car on a fast flick), except while it comes back from a fixed pose
    const S = this.spin;
    if (S.drag) S.off -= AUTO_SPIN * dt;                                 // held: the car stays under the finger
    else if (S.v) { S.off += S.v * dt; S.v *= Math.exp(-SPIN_DECAY * dt); if (Math.abs(S.v) < 1e-3) S.v = 0; }   // the flick dies away into the auto orbit
    const aT = t * AUTO_SPIN + 0.9 + S.off, r = 6.3 + Math.sin(t * 0.07) * 0.4, y = 1.2 + Math.sin(t * 0.11 + 1) * 0.25;
    C.a = C.init && C.a !== undefined && !C.fromPose ? damp(C.a, aT, 22, dt) : aT;
    const a = C.a;
    _v.set(SPOT.x + Math.sin(a) * r, y, SPOT.z + Math.cos(a) * r);
    if (!C.init) { cam.position.copy(_v); C.init = true; }
    if (C.fromPose) { cam.position.lerp(_v, 1 - Math.exp(-dt * 4)); if (cam.position.distanceToSquared(_v) < 0.003) C.fromPose = false; } else cam.position.copy(_v);
    _v2.set(SPOT.x, SPOT.y + 0.58, SPOT.z);
    if (C.look) { C.look.lerp(_v2, 1 - Math.exp(-dt * 4)); if (C.look.distanceToSquared(_v2) < 1e-4) C.look = null; else _v2.copy(C.look); }   // [modshop] back from a framed part
    cam.up.set(0, 1, 0); cam.lookAt(_v2);
    const dx = SPOT.x - cam.position.x, dz = SPOT.z - cam.position.z, d = Math.hypot(dx, dz), ph = angDiff(Math.atan2(dx, dz), SPOT.h), sp = Math.abs(Math.sin(ph)), cp = Math.abs(Math.cos(ph));
    const dEff = Math.max(1.6, d - (hl * cp + hw * sp) * 0.55), aspect = cam.aspect || 1.78;
    const needH = 2 * Math.atan(Math.tan(Math.atan((hl * sp + hw * cp) * 1.22 / dEff)) / aspect), needV = 2 * Math.atan(hh * 0.95 / dEff);
    cam.fov = damp(cam.fov, clamp(Math.max(needH, needV) * 180 / Math.PI, 36, 74), 4, dt); cam.updateProjectionMatrix();
  }

  // [garage] drag to spin the car (garage page: mouse or touch across the stage). Horizontal motion turns the orbit under
  // the pointer (a full turn per ~1.3 window widths, the car follows the finger); on release the last ~0.1 s of motion carries
  // on as a flick that dies away, and the slow auto orbit takes over again on its own (no snap back)
  spinStart() { const S = this.spin; S.drag = true; S.v = 0; S.samples.length = 0; }
  spinMove(dxPx, widthPx) {
    const S = this.spin; if (!S.drag) return;
    const d = -dxPx * Math.PI * 2 / (1.3 * Math.max(320, widthPx || 1280)), now = performance.now();
    S.off += d; S.samples.push([now, d]); while (S.samples.length && now - S.samples[0][0] > 140) S.samples.shift();
  }
  spinEnd() {
    const S = this.spin; if (!S.drag) return; S.drag = false;
    const now = performance.now(), recent = S.samples.filter(([t0]) => now - t0 < 100);
    const span = recent.length ? Math.max(0.03, (now - recent[0][0]) / 1000) : 1, sum = recent.reduce((a, [, d]) => a + d, 0);
    S.v = clamp(sum / span, -9, 9) - AUTO_SPIN;                           // relative to the auto orbit: a still release eases back into it
    S.samples.length = 0;
  }

  drawCalls() { let n = 0; this.scene.traverseVisible((o) => { if (o.isMesh) n += Array.isArray(o.material) ? o.material.length : 1; }); return n; }
}
