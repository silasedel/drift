// THE LOT: a harbor-side practice pad at night. Everything standing on and around the asphalt lives here: the practice
// layout (donuts, figure-eight, slalom, the gate loop, the container alley, the hairpin wall), the paddock, the yard
// beyond the wall, the fence, the floodlights and every lamp the wet asphalt mirrors.
//
// Course coordinates: s runs along the pad (26 .. 478 m between the end walls, start line at 180), t is metres right of
// the centre line (the side walls stand at +-89). Yaw 0 = a prop's +Z points along +s; +90 deg turns it toward -t.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { farSkyline } from './far_scenery.js';   // [gapC]
import { roadWear } from './road_decals.js';   // [polishU]
import { addTireStack } from './propphys.js';   // [props] tire stacks are rigid bodies: knocked over, sent flying

const D2R = Math.PI / 180, HALF = Math.PI / 2, TAU = Math.PI * 2;

// ---------------------------------------------------------------- practice layout (shared by the cones and the set)
const DONUT_A = [225, 0];        // tire-stack donut straight ahead of the start (painted ring r = 14 from the road shader)
const DONUT_B = [135, 0];        // cone-centre donut behind the start
const SOUTH = [45, 0];           // open skid pad at the south end
const HUB = [315, 0];            // south turn of the gate loop
const HAIRPIN = [405, 0];        // north turn of the gate loop, barrier wall on the outside
const EIGHT = [[250, -52], [286, -52]];
const SLALOM = { s0: 285, t: 52, step: 20, n: 8 };
const LOOP_R = 27, LOOP_T = 27;  // loop: north up the east side at t = +27, round the hairpin, back down through the alley
const ALLEY = { s0: 343, n: 7, pitch: 6.2, tIn: -18, tOut: -36 };
const WALL = { r: 37, a0: -62, a1: 62 };
const PADDOCK = { s0: 188, s1: 262, t: 62, gate: [220, 232] };
const GANTRY = { s: 196, half: 13 };  // lit truss over the tutorial apron (start line 180 .. donut A)
const INFIELD = [360, 0];          // tall four-way mast in the middle of the loop: the one real light for hub, alley and hairpin
/** Where the driving tutorial can run: flat, open, lit by the gantry. Course coordinates (s absolute; W.at uses s - 180). */
export const LOT_TUTORIAL = { area: { s: [182, 246], t: [-18, 18] }, start: [180, 0], gate: [[204, -5.5], [204, 5.5]], donut: { centre: DONUT_A, paintedRadius: 14, coneRadius: 17, hubRadius: 1.5 } };
// a point at radius r from centre c; deg is measured from north (+s) toward east (+t)
const polar = (c, r, deg) => [c[0] + r * Math.cos(deg * D2R), c[1] + r * Math.sin(deg * D2R)];

/** Knock-about cones as [s, t] course coordinates (s absolute, start line = 180). world.js builds the physics cones from this. */
export const LOT_CONES = (() => {
  const L = [];
  for (let k = 0; k < 8; k++) L.push(polar(DONUT_A, 17, 22.5 + k * 45));               // ring around the tire donut, open toward the start
  L.push(DONUT_B); for (let k = 0; k < 4; k++) L.push(polar(DONUT_B, 0.95, 45 + k * 90)); // cone cluster to circle
  const em = [(EIGHT[0][0] + EIGHT[1][0]) / 2, EIGHT[0][1]];                           // figure-eight: waist and the two far ends
  L.push([em[0], em[1] - 10], [em[0], em[1] + 10], [EIGHT[0][0] - 15, em[1]], [EIGHT[1][0] + 15, em[1]]);
  for (let k = 0; k < SLALOM.n; k++) L.push([SLALOM.s0 + k * SLALOM.step, SLALOM.t]);
  for (const [s, t] of [[335, LOOP_T], [360, LOOP_T + 6], [385, LOOP_T]]) L.push([s, t - 4.5], [s, t + 4.5]);   // east straight with a kink
  for (const a of [50, -50]) L.push(polar(HAIRPIN, LOOP_R - 4.5, a), polar(HAIRPIN, LOOP_R + 4.5, a));
  for (const a of [-135, 180, 135]) L.push(polar(HUB, LOOP_R - 4.5, a), polar(HUB, LOOP_R + 4.5, a));
  for (const s of PADDOCK.gate) L.push([s, PADDOCK.t - 1.6]);                          // pit entrance
  L.push(...LOT_TUTORIAL.gate);                                                        // one simple gate between the start and the donut
  return L.map(([s, t]) => [Math.round(s * 100) / 100, Math.round(t * 100) / 100]);
})();

// ---------------------------------------------------------------- small geometry kit
const _m4 = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
const xf = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(_m4.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _one));
const box = (w, h, d, x, y, z, rx, ry, rz) => xf(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
const cyl = (r0, r1, h, x, y, z, seg = 8, rx, ry, rz) => xf(new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, rx, ry, rz);
const plane = (w, h, x, y, z, rx, ry, rz) => xf(new THREE.PlaneGeometry(w, h), x, y, z, rx, ry, rz);
const tile = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; };
const uvRect = (g, u0, vTop, u1, vBot) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u0 + a.getX(i) * (u1 - u0), vTop + (1 - a.getY(i)) * (vBot - vTop)); return g; };
const merge = (list) => { const g = mergeGeometries(list, false); g.computeBoundingSphere(); return g; };
const part = (geos, material) => ({ lods: [{ geometry: merge(geos) }], material });
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const glowMat = (hex, k) => new THREE.MeshBasicMaterial({ color: hdr(hex, k), toneMapped: false, fog: false });
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texOf = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const prng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// flat quads lying on the asphalt (paint, rubber, light pools): merged into one mesh per material, facing up only so
// the wet-road mirror pass (camera under the ground) never sees them
class Flat {
  constructor() { this.p = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, col = [1, 1, 1], uv = null) {
    const n = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);          // y of (b-a) x (c-a)
    const v = n >= 0 ? [a, b, c, d] : [a, d, c, b], w = uv ? (n >= 0 ? uv : [uv[0], uv[3], uv[2], uv[1]]) : null, k = this.p.length / 3;
    v.forEach((q, j) => { this.p.push(q[0], q[1], q[2]); this.c.push(col[0], col[1], col[2], col[3] ?? 1); if (w) this.u.push(w[j][0], w[j][1]); else this.u.push(q[0] / 5, q[2] / 5); });
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh(material, order = -4) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4));
    g.setIndex(this.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.renderOrder = order; m.receiveShadow = false; m.castShadow = false; m.frustumCulled = false; return m;
  }
}

// ---- textures drawn once
function wearTex() {                                                  // worn paint: patchy coverage, tiled over 5 m
  const [c, g] = canvas(256, 256), r = prng(7), d = g.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) { const v = 150 + r() * 105; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0);
  for (let k = 0; k < 700; k++) { g.fillStyle = `rgba(0,0,0,${0.12 + r() * 0.4})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 0.6 + r() * r() * 5, 0.5 + r() * 1.6, r() * 3, 0, TAU); g.fill(); }
  const t = texOf(c, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function rubberDonutTex() {                                           // 40 m of donut marks: pairs of rear-tire arcs spiralling around the centre
  const N = 1024, [c, g] = canvas(N, N), r = prng(31); g.lineCap = 'round';
  for (let k = 0; k < 54; k++) {
    const r0 = N * (0.09 + Math.pow(r(), 0.8) * 0.3), drift = (r() - 0.5) * 110, a0 = r() * TAU, span = (0.25 + r() * r() * 1.5) * Math.PI, cx = N / 2 + (r() - 0.5) * 90, cy = N / 2 + (r() - 0.5) * 90, al = 0.08 + r() * 0.26, gap = 37 + r() * 5, lw = 5 + r() * 4;
    for (const off of [0, gap]) for (let seg = 0; seg < 3; seg++) {
      const f0 = [0, 0.12, 0.88][seg], f1 = [0.12, 0.88, 1][seg];
      g.beginPath();
      for (let i = 0; i <= 40; i++) { const f = f0 + (f1 - f0) * i / 40, a = a0 + span * f, rr = r0 + off + drift * f, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.strokeStyle = `rgba(5,5,6,${al * (seg === 1 ? 1 : 0.45)})`; g.lineWidth = lw; g.stroke();
    }
  }
  return texOf(c);
}
function rubberStreakTex() {                                          // 8 x 32 m of launch / transition marks running along V
  const [c, g] = canvas(256, 1024), r = prng(53); g.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    const x0 = 40 + r() * 130, y0 = r() * 500, len = 250 + r() * 500, amp = (r() - 0.5) * 70, ph = r() * 6, al = 0.12 + r() * 0.3, lw = 6 + r() * 3;
    for (const off of [0, 48]) for (let seg = 0; seg < 3; seg++) {
      const f0 = [0, 0.15, 0.8][seg], f1 = [0.15, 0.8, 1][seg];
      g.beginPath();
      for (let i = 0; i <= 30; i++) { const f = f0 + (f1 - f0) * i / 30, x = x0 + off + Math.sin(ph + f * 3.2) * amp, y = y0 + len * f; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.strokeStyle = `rgba(5,5,6,${al * (seg === 1 ? 1 : 0.4)})`; g.lineWidth = lw; g.stroke();
    }
  }
  return texOf(c);
}
function poolTex() {
  const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, '#9a9a9a'); gr.addColorStop(0.6, '#2c2c2c'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return texOf(c);
}
function washTex() {                                                 // light falling down a wall from a strip along its top edge
  const [c, g] = canvas(256, 64), d = g.createImageData(256, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) { const u = x / 255, v = y / 63, e = Math.min(1, Math.min(u, 1 - u) * 12), f = Math.pow(1 - v, 1.6) * e * (0.8 + 0.2 * Math.sin(u * 40)), i = (y * 256 + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.round(255 * f); d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return texOf(c);
}
function neonTex(lines, w = 1024, h = 320) {                           // glass-tube lettering: white-hot core, coloured glow
  const [c, g] = canvas(w, h); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
  for (const L of lines) {
    g.font = `italic 900 ${L.size}px "Arial Black", Impact, "Helvetica Neue", sans-serif`;
    for (const [blur, al, lw, core] of [[46, 0.6, 12, 0], [18, 0.9, 8, 0], [0, 1, 3.2, 1]]) {
      g.shadowColor = L.color; g.shadowBlur = blur; g.globalAlpha = al; g.strokeStyle = core ? '#fff6f0' : L.color; g.lineWidth = lw;
      if (L.text) g.strokeText(L.text, L.x ?? w / 2, L.y); else { g.beginPath(); g.moveTo(L.x0, L.y); g.lineTo(L.x1, L.y); g.stroke(); }
    }
  }
  g.globalAlpha = 1; g.shadowBlur = 0; return texOf(c);
}
function flagTex(bg, fg, word) {
  const [c, g] = canvas(128, 512); g.fillStyle = bg; g.fillRect(0, 0, 128, 512);
  g.fillStyle = fg; g.globalAlpha = 0.22; for (let k = -2; k < 12; k++) { g.beginPath(); g.moveTo(0, k * 60); g.lineTo(128, k * 60 - 70); g.lineTo(128, k * 60 - 44); g.lineTo(0, k * 60 + 26); g.fill(); }
  g.globalAlpha = 1; g.save(); g.translate(64, 256); g.rotate(HALF); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 900 78px "Arial Black", Impact, sans-serif'; g.fillText(word, 0, 4); g.restore();
  return texOf(c);
}
const ART = (import.meta.env && import.meta.env.DEV ? '/' : './') + 'drift/art/';
// the user's banner art at 1024 px (letterbox: aspect of the panel it goes on; the art itself is 3:1)
function bannerTex(i, aspect = 3) {
  const w = 1024, h = Math.round(w / aspect), [c, g] = canvas(w, h); g.fillStyle = '#0b0c10'; g.fillRect(0, 0, w, h);
  const t = texOf(c), img = new Image();
  img.onload = () => { const ih = w * img.height / img.width; g.drawImage(img, 0, (h - ih) / 2, w, ih); t.needsUpdate = true; };
  img.src = ART + 'banner_' + (i % 6 + 1) + '.jpg';
  return t;
}

// ---------------------------------------------------------------- the set
export async function dressLot(level, A, put, at, rng) {
  const { track: tr, road, terrain, scatter } = level, solids = level.solids, s0 = tr.s0, s1 = tr.s1;
  const RW = tr.val('rw', (s0 + s1) / 2), OUT = RW + (level.def.road.railOffset ?? 1.2);   // 88: asphalt edge, 89.2: wall
  const S_LO = s0 - 5, S_HI = tr.length - 1;                           // visible end walls (the road's invisible caps sit just behind)
  const FENCE_T = OUT + 20.5, FENCE_S0 = -12, FENCE_S1 = tr.length + 34;
  const MID = (s0 + s1) / 2;                                           // one streaming chunk for the whole set: nothing pops as the car turns round
  const q = level.renderer && level.renderer.q, tier = !q || q.shadows === false ? 0 : (q.shadowSize || 0) >= 2048 ? 2 : 1;
  const set = new THREE.Group(); set.name = 'LotSet'; level.root.add(set);
  // course -> world (also beyond the ends of the track)
  const P = (s, t) => { const sc = Math.max(0, Math.min(tr.length, s)), h = tr.heading(sc), d = s - sc; return { x: tr.x(sc) - Math.cos(h) * t + Math.sin(h) * d, z: tr.z(sc) + Math.sin(h) * t + Math.cos(h) * d, h }; };
  const Y0 = tr.y(MID);
  // [pud] hint = the course s: unhinted, a point far out on the 176 m wide pad projected onto the wrong end of the course
  // (terrain height, 0.3 m under the asphalt), which put the garages' 0.3 m floor slab exactly in the road plane (z-fighting)
  const gy = (s, t, p) => (Math.abs(t) <= RW && s >= 0 && s <= tr.length ? road.surface(p.x, p.z, s).y : terrain.height(p.x, p.z));
  const yawTo = (ds, dt) => Math.atan2(-dt, ds);                       // yaw that points a prop's +Z along (ds, dt)
  const lit = (rgb) => rgb || undefined;
  const place = async (name, s, t, yaw = 0, o = {}) => { const p = P(s, t); await put(name, MID, p.x, p.z, p.h + yaw, o.scale || 1, { y: gy(s, t, p) + (o.up || 0), range: 2400, cast: o.cast, rgb: lit(o.rgb), tint: o.tint, sy: o.sy }); return p; };
  const inst = (id, parts, s, t, yaw = 0, o = {}) => { const p = P(s, t), y = gy(s, t, p) + (o.up || 0); parts.forEach((src, i) => scatter.addRock('lot:' + id + ':' + i, src, MID, p.x, y, p.z, p.h + yaw, o.scale || 1, _c.set(o.color ?? 0xffffff), null, 0, { range: 2400, cast: o.cast ?? true, sy: o.sy ?? 1 })); return { ...p, y }; };
  const variant = async (name, fn) => (await A.loadPropMeshes(name)).map((p) => { const m = p.material.clone(); fn(m); return { lods: [{ geometry: p.geometry }], material: m }; });
  const sBox = (s, t, yaw, hx, hz) => { const p = P(s, t); solids.push({ x: p.x, z: p.z, hx, hz, yaw: p.h + yaw }); };
  const sPost = (s, t, r) => { const p = P(s, t); solids.push({ x: p.x, z: p.z, r }); };
  // every visible fixture: position, colour, radius for the halo pass, plus kind ('flood' | 'lamp' | 'neon') and, for floods, the unit aim vector
  const lamp = (x, y, z, hex, k = 1, radius = 0.45, kind = 'lamp', dir = null) => level.lampHeads.push({ position: new THREE.Vector3(x, y, z), color: hdr(hex, k), radius, kind, dir });
  const aim = (yaw, pitch) => new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const DOWN = new THREE.Vector3(0, -1, 0);
  const light = (s, t, up, hex, cd, dist, decay = 1.9) => { const p = P(s, t), L = new THREE.PointLight(hex, cd, dist, decay); L.position.set(p.x, Y0 + up, p.z); level.root.add(L); level.lamps.push(L); return L; };
  const WHITE = 0xeaf1ff, WARM = 0xffd9a8, SODIUM = 0xffa040, PINK = 0xff2d9a, CYAN = 0x22e0ff;

  // ---- materials
  const [galvT, concT] = await Promise.all([A.loadTexSet('metal_rail'), A.loadTexSet('concrete')]);
  const galv = new THREE.MeshStandardMaterial({ map: galvT.map, normalMap: galvT.normalMap, roughnessMap: galvT.armMap, metalnessMap: galvT.armMap, roughness: 1, metalness: 1, color: 0xb9bdc2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.55, metalness: 0.3 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xc8a019, roughness: 0.5, metalness: 0.1 });
  const lampWhite = glowMat(WHITE, 16), lampWarm = glowMat(WARM, 9);
  const concrete = new THREE.MeshStandardMaterial({ map: concT.map, normalMap: concT.normalMap, roughnessMap: concT.armMap, aoMap: concT.armMap, color: 0xdddddd, roughness: 1, side: THREE.DoubleSide });
  const tubes = new Map();                                             // emissive strip lights, one merged mesh per colour
  const tube = (hex, k, g) => { const key = hex + ':' + k; if (!tubes.has(key)) tubes.set(key, { mat: glowMat(hex, k), list: [] }); tubes.get(key).list.push(g); };
  // a strip light between two course points at height up (world geometry)
  const strip = (hex, k, sa, ta, sb, tb, up, w = 0.07) => { const a = P(sa, ta), b = P(sb, tb), len = Math.hypot(b.x - a.x, b.z - a.z); tube(hex, k, box(w, w, len, (a.x + b.x) / 2, Y0 + up, (a.z + b.z) / 2, 0, Math.atan2(b.x - a.x, b.z - a.z))); };

  // ---- flood head (housing + lit face), aimed along +Z and tipped down
  const head = (H, L, x, y, z, yaw, pitch, w = 0.62, h = 0.44) => { H.push(box(w, h, 0.16, x, y, z, pitch, yaw)); L.push(xf(plane(w - 0.07, h - 0.07, 0, 0, 0.083), x, y, z, pitch, yaw)); };
  // pole light: a galvanised column with four floods, for the middle of a tire bundle
  const poleLight = (H) => {
    const G = [tile(cyl(0.085, 0.14, H, 0, H / 2, 0, 10), 1, H / 2), cyl(0.3, 0.3, 0.05, 0, 0.025, 0, 10), box(1.5, 0.07, 0.07, 0, H - 0.12, 0), box(0.07, 0.07, 1.5, 0, H - 0.12, 0)], Hs = [], Ls = [];
    for (let k = 0; k < 4; k++) { const a = k * HALF; head(Hs, Ls, Math.sin(a) * 0.72, H - 0.32, Math.cos(a) * 0.72, a, 0.95); }
    return [part(G, galv), part(Hs, dark), part(Ls, lampWhite)];
  };
  // towable light tower: generator trailer on outriggers, telescopic mast, four floods facing +Z
  const lightTower = () => {
    const B = [box(1.25, 0.85, 2.1, 0, 0.98, 0), box(0.2, 0.06, 0.9, -0.74, 0.74, -0.2), box(0.2, 0.06, 0.9, 0.74, 0.74, -0.2)];
    const D = [cyl(0.33, 0.33, 0.22, -0.74, 0.33, -0.2, 14, 0, 0, HALF), cyl(0.33, 0.33, 0.22, 0.74, 0.33, -0.2, 14, 0, 0, HALF), box(1.0, 0.5, 0.04, 0, 1.0, 1.07)];
    const G = [box(0.08, 0.08, 1.4, 0, 0.52, 1.7), cyl(0.03, 0.03, 0.5, 0, 0.25, 2.3, 6), box(3.0, 0.06, 0.06, 0, 0.5, 0.85), box(3.0, 0.06, 0.06, 0, 0.5, -0.95)];
    for (const [x, z] of [[-1.5, 0.85], [1.5, 0.85], [-1.5, -0.95], [1.5, -0.95]]) G.push(cyl(0.035, 0.035, 0.5, x, 0.25, z, 6), cyl(0.12, 0.12, 0.03, x, 0.015, z, 8));
    G.push(tile(cyl(0.075, 0.075, 3.4, 0, 3.0, -0.7, 8), 1, 2), tile(cyl(0.058, 0.058, 3.0, 0, 5.9, -0.7, 8), 1, 2), tile(cyl(0.042, 0.042, 2.4, 0, 8.3, -0.7, 8), 1, 2), box(1.9, 0.06, 0.06, 0, 9.35, -0.7), box(1.9, 0.06, 0.06, 0, 8.8, -0.7));
    const Hs = [], Ls = []; for (const x of [-0.5, 0.5]) for (const y of [9.35, 8.8]) head(Hs, Ls, x, y, -0.58, 0, 0.5, 0.7, 0.42);
    return [part(B, yellow), part(D, dark), part(G, galv), part(Hs, dark), part(Ls, lampWhite)];
  };
  const POLE = { 4: poleLight(4), 10: poleLight(10), 11.5: poleLight(11.5) }, TOWER = lightTower();
  const pole = (s, t, H) => { const p = inst('pole' + H, POLE[H], s, t, 0.4); lamp(p.x, p.y + H - 0.3, p.z, WHITE, 0.8, 0.55, 'flood', DOWN); };
  const tower = (s, t, yaw, solid = true) => { const p = inst('tower', TOWER, s, t, yaw), a = p.h + yaw; lamp(p.x + Math.sin(a) * -0.6, p.y + 9.1, p.z + Math.cos(a) * -0.6, WHITE, 0.5, 0.5, 'flood', aim(a, 0.5)); if (solid) sBox(s, t, yaw, 0.8, 1.5); return p; };

  const bannerGeo = merge([plane(3.6, 1.2, 0, 1.75, 0)]), standGeo = merge([cyl(0.022, 0.022, 2.45, -1.82, 1.225, 0, 6), cyl(0.022, 0.022, 2.45, 1.82, 1.225, 0, 6), box(3.64, 0.03, 0.03, 0, 2.42, 0), box(3.64, 0.03, 0.03, 0, 1.08, 0), box(0.04, 0.03, 0.9, -1.82, 0.015, 0), box(0.04, 0.03, 0.9, 1.82, 0.015, 0)]);
  const bannerMats = Array.from({ length: 6 }, (_, i) => { const t = bannerTex(i); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.07, roughness: 0.75, side: THREE.DoubleSide }); });
  // ---- ground layers
  const paint = new Flat(), rubberD = new Flat(), rubberS = new Flat(), pools = new Flat();
  const PW = [0.82, 0.82, 0.78], PY = [0.82, 0.62, 0.08], PC = [0.1, 0.72, 0.82], PP = [0.86, 0.2, 0.5];
  const yPaint = Y0 + 0.012;
  const line = (sa, ta, sb, tb, w, col = PW) => { const a = P(sa, ta), b = P(sb, tb), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2; paint.quad([a.x - nx, yPaint, a.z - nz], [a.x + nx, yPaint, a.z + nz], [b.x + nx, yPaint, b.z + nz], [b.x - nx, yPaint, b.z - nz], col); };
  const dashed = (sa, ta, sb, tb, w, on, off, col) => { const l = Math.hypot(sb - sa, tb - ta), us = (sb - sa) / l, ut = (tb - ta) / l; for (let d = 0; d < l; d += on + off) { const e = Math.min(l, d + on); line(sa + us * d, ta + ut * d, sa + us * e, ta + ut * e, w, col); } };
  const ring = (c, r, w, col = PW, a0 = 0, a1 = 360, dash = 0) => { const n = Math.max(8, Math.round(Math.abs(a1 - a0) / 5)); for (let i = 0; i < n; i++) { if (dash && i % dash === dash - 1) continue; const p0 = polar(c, r, a0 + (a1 - a0) * i / n), p1 = polar(c, r, a0 + (a1 - a0) * (i + 1) / n); line(p0[0], p0[1], p1[0], p1[1], w, col); } };
  const arrow = (s, t, deg, col = PW, k = 1) => { const d = [Math.cos(deg * D2R), Math.sin(deg * D2R)], n = [-d[1], d[0]], pt = (f, l) => [s + d[0] * f * k + n[0] * l * k, t + d[1] * f * k + n[1] * l * k]; const a = pt(-2.2, 0), b = pt(0.6, 0); line(a[0], a[1], b[0], b[1], 0.42 * k, col); for (const sg of [-1, 1]) { const e = pt(2.2, 0), w = pt(0.2, sg * 1.25); line(e[0], e[1], w[0], w[1], 0.42 * k, col); } };
  const decal = (F, s, t, w, l, deg, alpha = 1, y = 0.009) => { const d = [Math.cos(deg * D2R), Math.sin(deg * D2R)], n = [-d[1], d[0]], c = (f, g) => { const p = P(s + d[0] * f * l / 2 + n[0] * g * w / 2, t + d[1] * f * l / 2 + n[1] * g * w / 2); return [p.x, Y0 + y, p.z]; }; F.quad(c(-1, -1), c(-1, 1), c(1, 1), c(1, -1), [1, 1, 1, alpha], [[0, 0], [1, 0], [1, 1], [0, 1]]); };
  const pool = (x, y, z, r, hex, k) => { const c = hdr(hex, k); pools.quad([x - r, y, z - r], [x - r, y, z + r], [x + r, y, z + r], [x + r, y, z - r], [c.r, c.g, c.b], [[0, 0], [0, 1], [1, 1], [1, 0]]); };
  // an upright light wash on a facade (additive card just in front of the wall), facing along (ds, dt)
  const wash = (s, t, up, w, h, ds, dt, hex, k, linear = false) => { const p = P(s, t), q2 = P(s + ds, t + dt), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), washMat(hex, k, linear)); m.position.set(p.x, gy(s, t, p) + up, p.z); m.lookAt(q2.x, gy(s, t, p) + up, q2.z); m.renderOrder = -3; set.add(m); };
  const neon = (tex, s, t, up, w, h, ds, dt, k = 3) => { const p = P(s, t), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: hdr(0xffffff, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false })); m.position.set(p.x, gy(s, t, p) + up, p.z); m.rotation.y = p.h + yawTo(ds, dt); set.add(m); return m; };
  const poolT = poolTex(), washT = washTex(), washMats = new Map();
  const washMat = (hex, k, linear) => { const key = hex + ':' + k + ':' + linear; if (!washMats.has(key)) washMats.set(key, new THREE.MeshBasicMaterial({ map: linear ? washT : poolT, color: hdr(hex, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false })); return washMats.get(key); };

  // ---- tire bundles, barrier rows
  // [props] the stacks are movable bodies (propphys.js); only the light pole or mast in the middle of a bundle (core: its radius) is solid
  const tires = async (s, t, r, n, tall = 0, core = 0.3) => { for (let k = 0; k < n; k++) { const a = (k / n) * 360 + rng.next() * 20, q2 = polar([s, t], r, a); await tyres(q2[0], q2[1], k < tall); } if (core) sPost(s, t, core); };
  const stack = async (s, t, tall = false) => { await tyres(s, t, tall); };
  // a straight row of barriers along (sa,ta)-(sb,tb): one long collision box
  const row = async (names, sa, ta, sb, tb, pitch, hz = 0.5) => {
    const l = Math.hypot(sb - sa, tb - ta), n = Math.max(1, Math.round(l / pitch)), yaw = yawTo(sb - sa, tb - ta) + HALF;
    for (let k = 0; k < n; k++) { const f = (k + 0.5) / n; await place(names[k % names.length], sa + (sb - sa) * f, ta + (tb - ta) * f, yaw + (rng.next() - 0.5) * 0.03); }
    sBox((sa + sb) / 2, (ta + tb) / 2, yaw, l / 2, hz);
  };
  // tire stacks: the library tire's own profile and rubber, re-lathed with 12 segments (a third of the triangles)
  const TYRES = await (async () => {
    const src = (await A.loadPropMeshes('tyre'))[0]; if (!src) return null;
    const pa = src.geometry.attributes.position, ua = src.geometry.attributes.uv; let prof = [];
    for (let i = 0; i < pa.count; i++) if (Math.abs(ua.getX(i)) < 1e-3) prof.push([Math.hypot(pa.getX(i), pa.getZ(i)), pa.getY(i), ua.getY(i)]);
    if (prof.length < 6) return null;
    prof.sort((a, b) => a[2] - b[2]); prof = prof.filter((q2, i) => i % 2 === 0 || i === prof.length - 1);
    const N = 12, one = (y0, dx, dz, rot) => { const pos = [], uv = [], idx = [], M = prof.length;
      for (let j = 0; j <= N; j++) { const a = rot + j / N * TAU, c = Math.cos(a), sn = Math.sin(a); for (const [r, y, v] of prof) { pos.push(dx + c * r, y0 + y, dz + sn * r); uv.push(j / N * 10, v); } }
      for (let j = 0; j < N; j++) for (let k = 0; k < M - 1; k++) { const a = j * M + k, b = a + M; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const na = g.attributes.normal; let km = 0; prof.forEach((q2, k) => { if (q2[0] > prof[km][0]) km = k; }); const out = na.getX(km) * (pos[km * 3] - dx) + na.getZ(km) * (pos[km * 3 + 2] - dz);   // tread must face outward
      if (out < 0) { g.setIndex(idx.map((v, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]])); g.computeVertexNormals(); }
      for (let k = 0; k < M; k++) { const a = k, b = N * M + k, n = _v.set(na.getX(a) + na.getX(b), na.getY(a) + na.getY(b), na.getZ(a) + na.getZ(b)).normalize(); g.attributes.normal.setXYZ(a, n.x, n.y, n.z); g.attributes.normal.setXYZ(b, n.x, n.y, n.z); }
      return g; };
    const r = prng(91), H = 0.2165, pile = (n) => ({ lods: [{ geometry: merge(Array.from({ length: n }, (_, k) => one(k * H, (r() - 0.5) * 0.035, (r() - 0.5) * 0.035, r() * TAU))) }], material: src.material });
    return { 4: [pile(4)], 6: [pile(6)], 1: [pile(1)], H };
  })();
  const tyres = async (s, t, tall = false, yaw = rng.next() * TAU) => { if (TYRES) { const p = P(s, t); addTireStack(level, { x: p.x, y: gy(s, t, p), z: p.z, yaw: p.h + yaw, n: tall ? 6 : 4, H: TYRES.H, part: { geometry: TYRES[1][0].lods[0].geometry, material: TYRES[1][0].material } }); return; } if (TYRES) inst('tyres' + (tall ? 6 : 4), TYRES[tall ? 6 : 4], s, t, yaw); else await place(tall ? 'tyre_stack_tall' : 'tyre_stack', s, t, yaw); };
  const loose = async (s, t, yaw = rng.next() * TAU) => { if (!TYRES) return place('tyre', s, t, yaw, { up: 0 }); const p = P(s, t); addTireStack(level, { x: p.x, y: gy(s, t, p), z: p.z, yaw: p.h + yaw, n: 1, H: TYRES.H, part: { geometry: TYRES[1][0].lods[0].geometry, material: TYRES[1][0].material } }); };   // [props] a single loose tire
  const LIVERY = [[1, 1, 1], [0.72, 0.86, 1.05], [1.05, 0.8, 0.62], [0.74, 1, 0.82], [1.0, 0.95, 0.6], [0.8, 0.8, 0.86]];
  // the yard's loose containers are the library's two real 20 ft boxes (as at Harbor Yard): container_20 (red, rust-streaked)
  // and container_20b (blue), in their own paint; only a subtle brightness per box, no tints
  const C20 = !!(A.propInfo && A.propInfo('container_20') && A.propInfo('container_20b')), C20V = A.propInfo && A.propInfo('container_q') ? ['container_20', 'container_20b', 'container_qg', 'container_q', 'container_qw', 'container_qb'] : ['container_20', 'container_20b', 'container_20b', 'container_20', 'container_20', 'container_20b'], C20K = [1, 0.94, 1.02, 0.92, 0.97, 1.04];   // [assets] + the shipping-containers pack's green / red / white / blue
  const cName = () => (rng.next() < 0.5 ? 'container_a' : 'container_b');
  const cont = (s, t, yaw, level2 = 0, o = {}) => { const li = o.rgb ? Math.max(0, LIVERY.indexOf(o.rgb)) : Math.floor(rng.next() * LIVERY.length); return place(C20 ? C20V[(li + level2) % C20V.length] : o.name || cName(), s, t, yaw + (level2 ? (rng.next() - 0.5) * 0.05 : 0), { up: level2 * 2.6, rgb: C20 ? undefined : o.rgb || LIVERY[li], tint: C20 ? C20K[li] : undefined, cast: o.cast }); };

  // ================================================================ on the pad
  // ---- end walls: the same concrete profile as the side walls, closing the pad where the invisible caps are
  {
    const prof = [[0, 0], [0, 0.08], [0.16, 0.3], [0.2, 0.86], [0.44, 0.86], [0.48, 0.3], [0.64, 0.08], [0.64, 0]], pos = [], uv = [], T = OUT + 0.64;
    for (const [s, dir] of [[S_LO, -1], [S_HI, 1]]) {
      let v = 0;
      for (let j = 0; j < prof.length - 1; j++) {
        const [o0, h0] = prof[j], [o1, h1] = prof[j + 1], a = P(s + dir * o0, -T), b = P(s + dir * o0, T), c = P(s + dir * o1, T), d = P(s + dir * o1, -T), v1 = v + Math.hypot(o1 - o0, h1 - h0) / 1.5, U = 2 * T / 3;
        pos.push(a.x, Y0 + h0, a.z, b.x, Y0 + h0, b.z, c.x, Y0 + h1, c.z, a.x, Y0 + h0, a.z, c.x, Y0 + h1, c.z, d.x, Y0 + h1, d.z); uv.push(0, v, U, v, U, v1, 0, v, U, v1, 0, v1); v = v1;
      }
      sBox(s + dir * 0.4, 0, HALF, 0.42, T);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, concrete); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; set.add(m);
  }

  // ---- start gantry: a lit truss over the tutorial apron (open asphalt from the start line to donut A), dressing kept well aside
  {
    const pg = P(GANTRY.s, 0), toW = (g) => xf(g, pg.x, Y0, pg.z, 0, pg.h), HW = GANTRY.half, YT = 6.0;
    const truss = (len, a, bay) => { const G = [], n = Math.round(len / bay), b = len / n, dl = Math.hypot(b, 2 * a), ang = Math.atan2(2 * a, b);
      for (const y of [-a, a]) for (const z of [-a, a]) G.push(tile(cyl(0.03, 0.03, len, 0, y, z, 6, 0, 0, HALF), 1, len));
      for (let k = 0; k <= n; k++) { const x = -len / 2 + k * b; G.push(box(0.03, 2 * a, 0.03, x, 0, -a), box(0.03, 2 * a, 0.03, x, 0, a), box(0.03, 0.03, 2 * a, x, -a, 0), box(0.03, 0.03, 2 * a, x, a, 0));
        if (k < n) { const cx = x + b / 2, sg = k % 2 ? 1 : -1; G.push(box(dl, 0.026, 0.026, cx, 0, -a, 0, 0, sg * ang), box(dl, 0.026, 0.026, cx, 0, a, 0, 0, -sg * ang), box(dl, 0.026, 0.026, cx, -a, 0, 0, sg * ang), box(dl, 0.026, 0.026, cx, a, 0, 0, -sg * ang)); } }
      return merge(G); };
    const G = [xf(truss(2 * HW + 0.8, 0.4, 1.0), 0, YT, 0)], Hs = [], Ls = [];
    for (const x of [-HW, HW]) G.push(xf(truss(YT + 0.4, 0.28, 0.8), x, (YT + 0.4) / 2, 0, 0, 0, HALF), box(0.9, 0.04, 0.9, x, 0.02, 0));
    for (const [x, back] of [[-10.5, 0], [-6.5, 1], [-3, 0], [3, 1], [6.5, 0], [10.5, 1]]) head(Hs, Ls, x, YT - 0.62, back ? -0.2 : 0.2, back ? Math.PI : 0, 1.05, 0.7, 0.42);
    for (const [geos, mat] of [[G, galv], [Hs, dark], [Ls, lampWhite]]) { const m = new THREE.Mesh(toW(merge(geos)), mat); m.castShadow = mat !== lampWhite; m.receiveShadow = true; set.add(m); }
    tube(PINK, 5, toW(box(2 * HW, 0.05, 0.05, 0, YT + 0.46, -0.42))); tube(CYAN, 5, toW(box(2 * HW, 0.05, 0.05, 0, YT - 0.46, -0.42))); tube(PINK, 5, toW(box(2 * HW, 0.05, 0.05, 0, YT + 0.46, 0.42)));
    for (const x of [-HW, HW]) for (const z of [-0.31, 0.31]) tube(CYAN, 5, toW(box(0.05, YT - 0.6, 0.05, x - Math.sign(x) * 0.31, (YT - 0.6) / 2 + 0.3, z)));
    for (const x of [-7, 7]) { const q2 = P(GANTRY.s, -x); lamp(q2.x, Y0 + YT - 0.6, q2.z, WHITE, 0.4, 0.5, 'flood', DOWN); }
    for (const [i, back] of [[4, 1], [0, 0]]) { const m = new THREE.Mesh(toW(plane(7.2, 2.4, 0, YT, back ? -0.46 : 0.46, 0, back ? Math.PI : 0)), bannerMats[i]); m.castShadow = true; set.add(m); }
    for (const side of [-1, 1]) { sPost(GANTRY.s, side * HW, 0.75); sPost(GANTRY.s, side * (HW + 1.1), 1.0); for (const [ds, dt, tall] of [[-0.75, 0.2, 1], [0.7, 0.35, 0], [0.1, -0.8, 0], [0.05, 0.95, 0]]) await tyres(GANTRY.s + ds, side * (HW + dt * 0.9), !!tall); }
    light(GANTRY.s + 9, 0, 15, WHITE, 1800, 130);                                                                          // real light 1: start line, gate and donut A
    // off to the sides: scuffed barriers and tire stacks like the photograph's foreground
    await row(['jersey_barrier'], 185, -21, 199, -24.5, 1.81, 0.32); await stack(184, -20.6, true); await stack(183.6, -21.5); await stack(200, -24.8); await stack(200.6, -25.6, true); await stack(184.4, -22.4);
    await row(['barrier_water_white', 'barrier_water_red'], 187, 22, 198, 24, 2.2, 0.4); for (let k = 0; k < 4; k++) await stack(199.4 + k * 0.76, 24.4 + k * 0.18, k === 1);
  }
  for (const t of [-6, -2, 2, 6]) line(176.6, t, 179.4, t, 0.14);
  line(LOT_TUTORIAL.gate[0][0], -7, LOT_TUTORIAL.gate[0][0], 7, 0.16, PY);
  decal(rubberS, 196, -1.6, 8, 32, 0, 1); decal(rubberS, 199, 1.9, 8, 34, 4, 0.8);

  // ---- donut A: light pole in a tire bundle, cones on the outside (LOT_CONES), rubber rings
  await tires(DONUT_A[0], DONUT_A[1], 1.0, 6, 2); pole(DONUT_A[0], DONUT_A[1], 10);
  decal(rubberD, DONUT_A[0], DONUT_A[1], 40, 40, 20, 1); ring(DONUT_A, 8, 0.12, PW, 0, 360, 2);
  arrow(DONUT_A[0] - 11, DONUT_A[1] + 0.2, 90, PY, 0.8);

  // ---- donut B: cone cluster, tight inner ring
  decal(rubberD, DONUT_B[0], DONUT_B[1], 34, 34, 200, 0.9); ring(DONUT_B, 6, 0.12, PW, 0, 360, 2);
  // ---- south skid pad: open asphalt, one tire marker, parking rows on the west side
  await tires(SOUTH[0], SOUTH[1], 0.95, 5, 1); pole(SOUTH[0], SOUTH[1], 10); decal(rubberD, SOUTH[0], SOUTH[1], 44, 44, 95, 0.75);   // lit marker only: the south end stays dark
  for (let s = 52; s <= 112; s += 2.7) line(s, -62, s, -51, 0.12); line(52, -56.5, 112, -56.5, 0.12);
  dashed(100, -30, 172, -30, 0.14, 3, 6, PW); dashed(100, 30, 172, 30, 0.14, 3, 6, PW);

  // ---- figure-eight: two tire bundles 36 m apart, painted rings and a waist box
  for (const c of EIGHT) { await tires(c[0], c[1], 0.7, 4, 1, 0); ring(c, 9, 0.14, PC); decal(rubberD, c[0], c[1], 30, 30, c[0], 0.9); }
  { const m = (EIGHT[0][0] + EIGHT[1][0]) / 2, t = EIGHT[0][1]; dashed(m - 6, t - 6, m + 6, t + 6, 0.14, 1.2, 1.2, PC); dashed(m - 6, t + 6, m + 6, t - 6, 0.14, 1.2, 1.2, PC); decal(rubberS, m, t, 7, 30, 38, 0.9); decal(rubberS, m, t, 7, 30, -38, 0.9); }

  // ---- slalom: start and finish boxes, a dashed guide down the cones
  { const a = SLALOM.s0 - 10, b = SLALOM.s0 + SLALOM.step * (SLALOM.n - 1) + 10, t = SLALOM.t; line(a, t - 7, a, t + 7, 0.3, PY); line(b, t - 7, b, t + 7, 0.3, PY); dashed(a, t, b, t, 0.12, 2, 3, PY); arrow(a + 4, t - 4, 0, PY, 0.8); for (let k = 0; k < 4; k++) decal(rubberS, SLALOM.s0 + 20 + k * 36, t + (k % 2 ? 1.5 : -1.5), 7, 34, k % 2 ? 12 : -12, 0.7); }

  // ---- gate loop: hub island, hairpin island, guide arrows
  await row(['jersey_striped'], HUB[0] - 1.9, HUB[1] - 1, HUB[0] - 1.9, HUB[1] + 1, 2); await row(['jersey_striped'], HUB[0] + 1.9, HUB[1] - 1, HUB[0] + 1.9, HUB[1] + 1, 2);
  await row(['jersey_striped'], HUB[0] - 1, HUB[1] - 1.9, HUB[0] + 1, HUB[1] - 1.9, 2); await row(['jersey_striped'], HUB[0] - 1, HUB[1] + 1.9, HUB[0] + 1, HUB[1] + 1.9, 2);
  for (const a of [45, 135, 225, 315]) { const c = polar(HUB, 2.75, a); await stack(c[0], c[1], a === 45); }
  pole(HUB[0], HUB[1], 11.5); decal(rubberD, HUB[0], HUB[1], 62, 62, 140, 0.7);
  // hairpin island: two containers and a third across the top, strip lights round the roof
  await cont(HAIRPIN[0] - 1.25, 0, HALF, 0, { name: 'container_a', rgb: LIVERY[1] }); await cont(HAIRPIN[0] + 1.25, 0, HALF, 0, { name: 'container_b', rgb: LIVERY[0] }); await cont(HAIRPIN[0], 0, HALF, 1, { name: 'container_a', rgb: LIVERY[2] });
  sBox(HAIRPIN[0], 0, HALF, 2.5, 3.05);
  for (const [ds, dt] of [[-3, -3.6], [3, -3.6], [-3, 3.6], [3, 3.6]]) await stack(HAIRPIN[0] + ds, dt, ds < 0 && dt > 0);
  for (const ds of [-1.28, 1.28]) strip(CYAN, 5, HAIRPIN[0] + ds, -2.9, HAIRPIN[0] + ds, 2.9, 5.26);
  { const p = inst('pole4', POLE[4], HAIRPIN[0], 0, 0.2, { up: 5.2 }); lamp(p.x, p.y + 3.7, p.z, WHITE, 1.1, 0.55, 'flood', DOWN); }
  neon(neonTex([{ text: '>>>>>', color: '#ff2d9a', size: 190, y: 128 }], 1024, 256), HAIRPIN[0] + 1.27, 0, 3.9, 5.6, 1.4, 1, 0, 2.6); neon(neonTex([{ text: '>>>>>', color: '#22e0ff', size: 190, y: 128 }], 1024, 256), HAIRPIN[0] - 1.27, 0, 3.9, 5.6, 1.4, -1, 0, 2.6);
  decal(rubberD, HAIRPIN[0], HAIRPIN[1], 70, 70, 300, 0.75);
  // the wall: an arc of concrete barriers on the outside of the hairpin to lean the rear bumper on
  { const n = Math.round((WALL.a1 - WALL.a0) * D2R * WALL.r / 2.03);
    for (let k = 0; k < n; k++) { const a = WALL.a0 + (WALL.a1 - WALL.a0) * (k + 0.5) / n, c = polar(HAIRPIN, WALL.r, a); await place('jersey_striped', c[0], c[1], -a * D2R + (rng.next() - 0.5) * 0.02); sBox(c[0], c[1], -a * D2R, 1.02, 0.36); }
    for (const a of [WALL.a0 - 2.2, WALL.a1 + 2.2]) { const c = polar(HAIRPIN, WALL.r, a), d = polar(HAIRPIN, WALL.r + 0.8, a + Math.sign(a) * 1.1); await stack(c[0], c[1], true); await stack(d[0], d[1]); }
    ring(HAIRPIN, WALL.r - 1.3, 0.16, PY, WALL.a0, WALL.a1); }
  for (const [s, t, a] of [[322, LOOP_T, 0], [398, LOOP_T, 0], [398, -LOOP_T, 180], [330, -LOOP_T, 180]]) arrow(s, t, a, PW, 0.9);
  dashed(315, LOOP_T, 405, LOOP_T, 0.1, 1.5, 4.5, PW);
  decal(rubberS, 350, LOOP_T + 2, 8, 44, 6, 0.8); decal(rubberS, 372, LOOP_T + 2, 8, 40, -8, 0.7);

  // ---- the alley: two container walls 15 m apart on the loop's west straight, strip-lit pink
  for (const [t, side] of [[ALLEY.tIn, 1], [ALLEY.tOut, -1]]) {
    for (let k = 0; k < ALLEY.n; k++) { const s = ALLEY.s0 + k * ALLEY.pitch; await cont(s, t, 0); if ((side < 0 && (k === 1 || k === 2 || k === 5)) || (side > 0 && k === 4)) await cont(s, t, 0, 1); }
    const a = ALLEY.s0 - 3.05, b = ALLEY.s0 + (ALLEY.n - 1) * ALLEY.pitch + 3.05;
    sBox((a + b) / 2, t, 0, 1.24, (b - a) / 2);
    await stack(a - 0.7, t - side * 0.6, true); await stack(b + 0.7, t - side * 0.6, true); await stack(a - 0.75, t + side * 0.3); await stack(b + 0.75, t + side * 0.3);
    strip(PINK, 5, a + 0.4, t - side * 1.27, b - 0.4, t - side * 1.27, 2.64);
    line(a, t - side * 1.9, b, t - side * 1.9, 0.14, PP);
  }
  { const m = ALLEY.s0 + (ALLEY.n - 1) * ALLEY.pitch / 2, t = (ALLEY.tIn + ALLEY.tOut) / 2;
    for (const [tw, sd] of [[ALLEY.tIn, -1], [ALLEY.tOut, 1]]) { wash(m, tw + sd * 1.27, 1.32, 43, 2.6, 0, sd, PINK, 0.1, true); for (let k = 0; k < 5; k++) { const p = P(ALLEY.s0 + k * 9.3, tw + sd * 2.6); pool(p.x, Y0 + 0.02, p.z, 5.5, PINK, 0.035); if (k === 1 || k === 3) lamp(p.x, Y0 + 2.64, p.z, PINK, 0.3, 0.5, 'neon'); } }
    neon(neonTex([{ text: 'WALL TAP', color: '#ff2d9a', size: 150, y: 128 }], 1024, 256), 352.3, ALLEY.tOut + 1.27, 3.9, 8.4, 2.1, 0, 1, 2.6);
    decal(rubberS, m, t + 2.5, 8, 44, 3, 0.9); decal(rubberS, m - 4, t - 2.5, 8, 40, -3, 0.7); }

  // ---- west stack by the figure-eight: three-wide, two high, neon on the top row
  for (let k = 0; k < 3; k++) { await cont(261.8 + k * 6.2, -84.6, 0, 0); await cont(261.8 + k * 6.2, -84.6, 0, 1); }
  sBox(268, -84.6, 0, 1.24, 9.3); await stack(257.6, -84.2, true); await stack(278.3, -84.4); await stack(278.9, -83.6, true);
  strip(CYAN, 5, 259, -83.33, 277, -83.33, 5.24);
  {
    const t = neonTex([{ text: 'DRIFT LOT', color: '#ff2d9a', size: 150, y: 120 }, { x0: 190, x1: 834, y: 232, color: '#22e0ff' }, { text: 'OPEN ALL NIGHT', color: '#22e0ff', size: 44, y: 280 }]);
    const p = P(268, -83.3), m = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 3.6), new THREE.MeshBasicMaterial({ map: t, color: hdr(0xffffff, 3.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    m.position.set(p.x, Y0 + 3.95, p.z); m.rotation.y = p.h + yawTo(0, 1); set.add(m);
    lamp(p.x, Y0 + 4.1, p.z, PINK, 0.5, 1.6);
  }

  // ---- storage yard inside the south-east corner
  for (let k = 0; k < 6; k++) { const s = 38 + k * 6.25; await cont(s, 85.4, 0, 0); if (k % 3 !== 2) await cont(s, 85.4, 0, 1); }
  sBox(38 + 2.5 * 6.25, 85.4, 0, 1.24, 18.7);
  await place('generator', 84, 85.6, HALF); sBox(84, 85.6, HALF, 2.15, 0.93);
  for (const [s, t] of [[92, 84], [58, 79.5], [112, 84.5]]) { await place('pallet_stack', s, t, rng.next() * 0.6); sBox(s, t, 0, 0.62, 0.62); await place('crate_stack', s + 2.1, t + 0.5, rng.next()); sBox(s + 2.1, t + 0.5, 0, 0.74, 0.6); for (let b = 0; b < 3; b++) { await place('barrel', s - 1.5 - (b % 2) * 0.55, t - 1 + b * 0.6, 0); sPost(s - 1.5 - (b % 2) * 0.55, t - 1 + b * 0.6, 0.27); } }
  tower(72, 78.5, yawTo(0.3, -1));

  // ---- paddock on the east side beside the start: pit garages, work lights, banners, flags
  {
    const { s0: a, s1: b, t: T, gate } = PADDOCK, back = yawTo(0, 1);          // garage mouths (-Z) face the pad
    for (const s of [220.2, 231.8]) { await place('garage', s, 82.3, back); sBox(s, 82.3, back, 5.15, 4.64); }
    for (const [s, t, n] of [[217, 84.4, 4], [218, 84.6, 6], [222.6, 84.2, 'barrel'], [223.3, 84.5, 'barrel'], [229, 84.4, 'crate_stack'], [233.4, 84.3, 4], [234.4, 84.5, 4], [235, 83.6, 'tyre']]) { if (typeof n === 'number') await tyres(s, t, n === 6); else if (n === 'tyre') await loose(s, t); else await place(n, s, t, rng.next() * TAU); }
    for (const s of [217.6, 222.8, 229.2, 234.4]) strip(WARM, 7, s, 80.2, s, 84.2, 3.25, 0.09);
    for (const s of [220.2, 231.8]) { const p = P(s, 80); lamp(p.x, Y0 + 3.2, p.z, WARM, 0.35, 0.7); }
    if (tier > 0) light(226, 74.5, 5.0, WARM, 430, 64, 1.8);                                                               // real light: garages and pit apron
    { const t = neonTex([{ text: 'PIT', color: '#22e0ff', size: 170, y: 150, x: 250 }, { text: 'TIRES', color: '#ff9a2a', size: 86, y: 108, x: 720 }, { text: 'FUEL', color: '#ff2d9a', size: 86, y: 212, x: 720 }], 1024, 300);
      const p = P(226, 77.5), m = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 2.7), new THREE.MeshBasicMaterial({ map: t, color: hdr(0xffffff, 3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
      m.position.set(p.x, Y0 + 5.45, p.z); m.rotation.y = p.h + yawTo(0, -1); set.add(m);
      const bk = new THREE.Mesh(box(9.6, 2.9, 0.12, 0, 0, 0), dark); bk.rotation.y = m.rotation.y; bk.position.copy(m.position).add(_v.set(0, 0, -0.1).applyEuler(m.rotation)); set.add(bk);
      for (const x of [-4, 4]) { const st = new THREE.Mesh(box(0.1, 2.7, 0.1, 0, 0, 0), galv); st.rotation.y = m.rotation.y; st.position.copy(m.position).add(_v.set(x, -0.15, -0.2).applyEuler(m.rotation)); set.add(st); }
      lamp(p.x, Y0 + 5.4, p.z, CYAN, 0.4, 1.4); }
    // pit wall: water barriers with a gap, closed at the ends by striped concrete
    await row(['jersey_striped'], a, T, gate[0] - 1, T, 2.05, 0.5); await row(['jersey_striped'], gate[1] + 1, T, b, T, 2.05, 0.5);   // [cine] the library's striped Jersey barrier (Fence 1), not the generated water barriers
    await row(['jersey_striped'], a - 1, T + 1, a - 1, T + 11, 2.05); await row(['jersey_striped'], b + 1, T + 1, b + 1, T + 11, 2.05);
    await stack(gate[0] - 0.2, T + 1.1, true); await stack(gate[1] + 0.2, T + 1.1, true);
    // kit
    await place('generator', 200, 85.3, HALF); sBox(200, 85.3, HALF, 2.15, 0.93);
    await place('fuel_tank', 247, 85.2, HALF); sBox(247, 85.2, HALF, 2.6, 0.9);
    await cont(257, 85.4, 0, 0, { rgb: LIVERY[5] }); await cont(257, 85.4, 0, 1, { rgb: LIVERY[3] }); sBox(257, 85.4, 0, 1.24, 3.05);
    for (const [s, t] of [[206.5, 80.5], [241, 79.5]]) { await place('pallet_stack', s, t, rng.next() * 0.5); sBox(s, t, 0, 0.62, 0.62); await place('crate_stack', s + 1.9, t + 1.4, rng.next()); sBox(s + 1.9, t + 1.4, 0, 0.74, 0.6); await place('crate', s - 1.4, t + 1.3, rng.next()); sBox(s - 1.4, t + 1.3, 0, 0.47, 0.47); for (let k = 0; k < 2; k++) { await place('barrel', s + 0.4 + k * 0.62, t - 1.4, 0); sPost(s + 0.4 + k * 0.62, t - 1.4, 0.27); } }
    for (let k = 0; k < 5; k++) await stack(238.2 + k * 0.78, 76.2 + (k % 2) * 0.12, k === 2);                               // fresh tires by garage two
    for (const [s, t] of [[242.6, 76.4], [243.2, 77.1], [236.9, 77.3]]) await loose(s, t);
    for (const [s, t, yaw] of [[210, 69.5, yawTo(0.5, -1)], [242, 69.5, yawTo(-0.5, -1)]]) { const p = await place('work_light', s, t, yaw); sPost(s, t, 0.3); tube(WARM, 12, box(0.36, 0.16, 0.05, p.x, Y0 + 1.6, p.z, 0, p.h + yaw)); lamp(p.x, Y0 + 1.6, p.z, WARM, 0.3, 0.3); pool(p.x, Y0 + 0.02, p.z, 5, WARM, 0.05); }
    tower(194, 74, yawTo(0.5, -0.4)); tower(258.5, 73, yawTo(-0.5, -0.5));
  }

  // ---- festoon lights strung from the garage roofs to poles on the pit wall
  {
    const wires = [], T = PADDOCK.t + 1.7, roof = 77.6;
    const string = (sa, ta, ya, sb, tb, yb, sag) => { const a = P(sa, ta), b = P(sb, tb), n = Math.max(6, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.9)); let q0 = null;
      for (let i = 0; i <= n; i++) { const f = i / n, x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, y = Y0 + ya + (yb - ya) * f - sag * 4 * f * (1 - f);
        if (q0) { const dx = x - q0[0], dy = y - q0[1], dz = z - q0[2], l = Math.hypot(dx, dy, dz); wires.push(box(0.014, 0.014, l, (x + q0[0]) / 2, (y + q0[1]) / 2, (z + q0[2]) / 2, -Math.asin(dy / l), Math.atan2(dx, dz))); }
        if (i > 0 && i < n) tube(i % 5 === 2 ? PINK : WARM, 4, cyl(0.035, 0.028, 0.08, x, y - 0.06, z, 6)); q0 = [x, y, z]; } };
    const posts = [];
    for (const s of [203, 219, 233, 249]) { const p = P(s, T); posts.push(cyl(0.04, 0.05, 4.5, p.x, Y0 + 2.25, p.z, 8)); sPost(s, T, 0.16); }
    for (const [sa, sb] of [[203, 215.3], [219, 215.3], [219, 226], [233, 226], [233, 236.7], [249, 236.7]]) string(sa, T, 4.45, sb, roof, 4.05, 0.55);
    const w = new THREE.Mesh(merge(wires), dark); w.castShadow = false; set.add(w); const pm = new THREE.Mesh(merge(posts), galv); pm.castShadow = true; set.add(pm);
  }

  // ---- banners on stands (the user's art), feather flags
  const banner = (i, s, t, ds, dt, up = 0) => inst('banner' + (i % 6), [{ lods: [{ geometry: bannerGeo }], material: bannerMats[i % 6] }, { lods: [{ geometry: standGeo }], material: galv }], s, t, yawTo(ds, dt), { up, cast: false });
  { let i = 0; const { s0: a, s1: b, t: T, gate } = PADDOCK;
    for (let s = a + 2.4; s < gate[0] - 3; s += 4.6) banner(i++, s, T + 0.85, 0, -1);
    for (let s = gate[1] + 3.4; s < b - 1; s += 4.6) banner(i++, s, T + 0.85, 0, -1);
    sBox((a + gate[0] - 1) / 2, T + 0.85, HALF, (gate[0] - 1 - a) / 2, 0.45); sBox((gate[1] + 1 + b) / 2, T + 0.85, HALF, (b - gate[1] - 1) / 2, 0.45);
    for (const a2 of [-40, -20, 0, 20, 40]) { const c = polar(HAIRPIN, WALL.r + 1.0, a2); banner(i++, c[0], c[1], -Math.cos(a2 * D2R), -Math.sin(a2 * D2R)); sBox(c[0], c[1], yawTo(-Math.cos(a2 * D2R), -Math.sin(a2 * D2R)), 1.85, 0.45); }
    for (const s of [150, 158, 166, 230, 238]) banner(i++, s, -(OUT + 1.3), 0, 1, 0.35); for (const s of [276, 284, 380, 388]) banner(i++, s, OUT + 1.3, 0, -1, 0.35); }
  {
    const sail = new THREE.PlaneGeometry(0.72, 3.5, 2, 10), pa = sail.attributes.position;
    for (let k = 0; k < pa.count; k++) { const y = pa.getY(k) + 1.75, x = pa.getX(k) + 0.36, f = y / 3.5, top = Math.max(0, (f - 0.72) / 0.28), wdt = 1 - top * top * 0.9; pa.setXYZ(k, 0.02 + x * wdt + top * top * 0.25, 0.85 + y - top * top * 0.25 * (x / 0.72), Math.sin(f * 2.6) * 0.07 * (x / 0.72)); }
    sail.computeVertexNormals();
    const poleG = merge([cyl(0.016, 0.02, 4.3, 0, 2.15, 0, 6), box(0.9, 0.025, 0.05, 0, 0.012, 0), box(0.05, 0.025, 0.9, 0, 0.012, 0)]), weightG = merge([cyl(0.27, 0.27, 0.09, 0, 0.07, 0, 14)]);
    const flags = [['#ff2d9a', '#ffffff', 'DRIFT'], ['#12c8e6', '#0a0d12', 'SLIDE'], ['#f2c416', '#0a0d12', 'PIT']].map(([bg, fg, w]) => { const t = flagTex(bg, fg, w); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.08, roughness: 0.8, side: THREE.DoubleSide }); });
    const flag = (k, s, t, yaw) => { inst('flag' + k, [{ lods: [{ geometry: sail }], material: flags[k] }, { lods: [{ geometry: poleG }], material: galv }, { lods: [{ geometry: weightG }], material: dark }], s, t, yaw, { cast: true }); };   // always beside something solid
    flag(0, GANTRY.s + 0.2, -(GANTRY.half + 2.5), Math.PI - 0.3); flag(1, GANTRY.s + 0.2, GANTRY.half + 1.75, 2.8); flag(0, PADDOCK.gate[0] - 1.6, PADDOCK.t + 0.2, 1.2); flag(1, PADDOCK.gate[1] + 1.6, PADDOCK.t + 0.2, 1.9); flag(2, PADDOCK.gate[0] - 1.6, PADDOCK.t + 2.6, 0.7); flag(2, PADDOCK.gate[1] + 1.6, PADDOCK.t + 2.6, 2.2);
    flag(2, 257.2, -83.2, 0.4); flag(0, 279.4, -83.0, 1.1);
  }
  // backlit sign frames: a banner in a neon border
  for (const [i, s, t, ds, dt] of [[3, 184.5, 68, 0.75, -1], [1, 300, -80, 0.2, 1]]) {
    const S = await A.loadProp('sign_frame'); if (!S || S.missing) break;
    const m = S.scene.clone(true), tex = bannerTex(i, 5.76 / 2.76), p = P(s, t);
    m.traverse((o) => { if (o.isMesh) { const mats = [].concat(o.material).map((mm) => { if (mm.name === 'Face') { const f = mm.clone(); f.color.set(0x111111); f.emissive.set(0xffffff); f.emissiveMap = tex; f.emissiveIntensity = 1.6; return f; } if (mm.name === 'Neon') { const f = mm.clone(); f.emissiveIntensity = 5; return f; } return mm; }); o.material = Array.isArray(o.material) ? mats : mats[0]; } });
    m.position.set(p.x, Y0, p.z); m.rotation.y = p.h + yawTo(ds, dt); set.add(m); sBox(s, t, yawTo(ds, dt), 3.0, 0.35);
    lamp(p.x, Y0 + 4.6, p.z, PINK, 0.35, 1.5);
  }

  // ================================================================ beyond the wall
  // ---- chain-link fence all the way round: light panels cut from the scanned fence's own texture
  {
    const F = await A.loadPropMeshes('fence_chainlink'), mat = F[0] && F[0].material;
    if (mat) {
      const W = 2.835, G = [];
      for (const x of [-W / 2, W / 2]) { G.push(uvRect(plane(W, 2.36, x, 2.25, 0), 0.012, 0.185, 0.49, 0.535), uvRect(plane(W, 0.9, x, 0.52, 0), 0.012, 0.565, 0.49, 0.69)); }
      for (const x of [-W, 0, W]) G.push(uvRect(box(0.07, 3.5, 0.07, x, 1.75, 0), 0.34, 0.035, 0.36, 0.125));
      for (const y of [0.05, 1.03, 3.46]) G.push(uvRect(box(W * 2, 0.05, 0.05, 0, y, 0), 0.34, 0.035, 0.64, 0.05));
      const panel = [{ lods: [{ geometry: merge(G) }], material: mat }], L = 5.67;
      const run = (sa, ta, sb, tb, skip) => { const l = Math.hypot(sb - sa, tb - ta), n = Math.round(l / L), yaw = yawTo(sb - sa, tb - ta) + HALF; for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, s = sa + (sb - sa) * f, t = ta + (tb - ta) * f; if (skip && skip(s, t)) continue; inst('fence', panel, s, t, yaw, { cast: false }); } };
      run(FENCE_S0, -FENCE_T, FENCE_S1, -FENCE_T); run(FENCE_S0, FENCE_T, FENCE_S1, FENCE_T); run(FENCE_S1, -FENCE_T, FENCE_S1, FENCE_T);
      run(FENCE_S0, -FENCE_T, FENCE_S0, FENCE_T, (s, t) => Math.abs(t) < 6);                                                // gate gap
      for (const side of [-1, 1]) inst('fence', panel, FENCE_S0 + 2.6, side * 6.6, yawTo(1, side * 0.35) + HALF, { cast: false });  // leaves swung open
    }
    // gate: striped arm and a hut
    const arm = new THREE.Mesh(merge([box(0.1, 0.1, 9.5, 0, 1.05, 0, 0, HALF), cyl(0.09, 0.09, 1.1, -4.9, 0.55, 0, 8)]), new THREE.MeshStandardMaterial({ color: 0xc8c8c0, roughness: 0.5, emissive: 0xff2010, emissiveIntensity: 0.25 }));
    const pg = P(FENCE_S0 + 0.6, 0); arm.position.set(pg.x, terrain.height(pg.x, pg.z), pg.z); arm.rotation.y = pg.h; set.add(arm);
    await cont(FENCE_S0 + 5, -11.5, 0, 0, { rgb: LIVERY[5], name: 'container_b' });
  }

  // ---- sodium lamps along the fence line, arms toward the pad
  const sodiumLamp = await variant('lamp_arm', (m) => { if (m.name === 'Light') { m.emissive.set(SODIUM); m.emissiveIntensity = 9; m.color.set(0x332211); } else m.color.set(0x8a8d90); });
  const sodium = (s, t, ds, dt) => { const yaw = yawTo(ds, dt), p = inst('sodium', sodiumLamp, s, t, yaw, { cast: false }), a = p.h + yaw, x = p.x + Math.sin(a) * 2.52, z = p.z + Math.cos(a) * 2.52; lamp(x, p.y + 7.15, z, SODIUM, 0.55, 0.4); pool(x, p.y + 0.03, z, 11, SODIUM, 0.085); };
  for (let s = 8; s < FENCE_S1; s += 56) { sodium(s + 6, -(FENCE_T - 2.2), 0, 1); sodium(s + 34, FENCE_T - 2.2, 0, -1); }
  for (const t of [-64, 0, 64]) { sodium(FENCE_S0 + 2.2, t + 16, 1, 0); sodium(FENCE_S1 - 2.2, t, -1, 0); }

  // ---- container yard along the harbor (west) side: tidy stacks, lit sodium-orange
  // the stacks are the library's two real 20 ft boxes (container_20 red, container_20b blue) with the sodium wash in their emissive;
  // the generated box is the fallback
  const sodiumWash = (m) => { m.emissive = new THREE.Color(SODIUM); m.emissiveMap = m.map; m.emissiveIntensity = 0.05; m.envMapIntensity = 0.55; };
  const yardReal = C20 ? await variant('container_20', sodiumWash).catch(() => null) : null, yardReal2 = C20 ? await variant('container_20b', sodiumWash).catch(() => null) : null;
  const contT = yardReal && yardReal.length ? null : await A.loadTexSet('container');
  const yardPart = yardReal && yardReal.length ? yardReal : (() => {
    const w = 2.44, h = 2.59, l = 6.06, T = 1.8, G = [tile(plane(l, h, w / 2, h / 2, 0, 0, HALF), l / T, h / T), tile(plane(l, h, -w / 2, h / 2, 0, 0, -HALF), l / T, h / T), tile(plane(w, h, 0, h / 2, l / 2), w / T, h / T), tile(plane(w, h, 0, h / 2, -l / 2, 0, Math.PI), w / T, h / T), tile(plane(w, l, 0, h, 0, -HALF), w / T, l / T)];
    for (const x of [-1, 1]) { for (const z of [-1, 1]) G.push(box(0.15, h, 0.15, x * (w / 2 - 0.05), h / 2, z * (l / 2 - 0.05))); for (const y of [0.07, h - 0.06]) G.push(box(0.1, 0.13, l, x * (w / 2 - 0.03), y, 0)); }
    for (const z of [-1, 1]) for (const y of [0.07, h - 0.06]) G.push(box(w, 0.13, 0.1, 0, y, z * (l / 2 - 0.03)));
    return [{ lods: [{ geometry: merge(G) }], material: new THREE.MeshStandardMaterial({ map: contT.map, normalMap: contT.normalMap, roughnessMap: contT.armMap, metalnessMap: contT.armMap, roughness: 1, metalness: 1, emissive: SODIUM, emissiveMap: contT.map, emissiveIntensity: 0.05 }) }];
  })();
  const real2 = !!(yardReal && yardReal.length && yardReal2 && yardReal2.length);
  // [assets] the shipping-containers pack's liveries join the yard (green, white, blue; real paint, same sodium wash)
  const yardQ = real2 && A.propInfo && A.propInfo('container_q') ? await Promise.all(['container_qg', 'container_qw', 'container_qb'].map((n) => variant(n, sodiumWash).catch(() => null))) : [];
  const PAINT = real2 ? [0xffffff, 0xf2f2f2, 0xe8e8e8, 0xfafafa, 0xececec, 0xf6f6f6, 0xe4e4e4, 0xffffff, 0xeeeeee, 0xf4f4f4] : [0x8c3a26, 0x24557e, 0x2c6a4c, 0xb0672a, 0x868b90, 0x97852e, 0x5c2424, 0x1b6470, 0x8c3a26, 0x24557e];   // real boxes: brightness only
  const yard = (s, t, yaw, lv) => { const j = yaw + (lv ? (rng.next() - 0.5) * 0.04 : 0), pi = Math.floor(rng.next() * PAINT.length), b = real2 && pi % 5 > 1, q = yardQ.length ? Math.floor(rng.next() * 6) : 9; if (q < 3 && yardQ[q] && yardQ[q].length) { inst('yardQ' + q, yardQ[q], s, t, j, { up: lv * 2.6, color: PAINT[pi], cast: false }); return; } inst(b ? 'yardB' : 'yard', b ? yardReal2 : yardPart, s, t, j, { up: lv * 2.6, color: PAINT[pi], cast: false }); };
  for (const [sa, n] of [[58, 7], [150, 6], [312, 5], [398, 7]]) for (let k = 0; k < n; k++) { const s = sa + k * 6.3, h = 1 + Math.floor(rng.next() * 2.6); for (let lv = 0; lv < h; lv++) yard(s, -(OUT + 5.6), 0, lv); if (rng.next() < 0.55) for (let lv = 0; lv < Math.max(1, h - 1); lv++) yard(s, -(OUT + 8.5), 0, lv); }
  for (const [s, n] of [[214, 3], [352, 2]]) for (let k = 0; k < n; k++) yard(s + k * 2.7, -(OUT + 8), HALF, 0);
  // east side: hangar, shed, tanks, billboards, poles
  const hangar = async (s, t, yaw, sc = 0.8) => { await place('warehouse_quonset', s, t, yaw, { scale: sc }); };
  await hangar(306, OUT + 10.5, 0); wash(306 - 11.05, OUT + 10.5, 3.4, 13, 7, -1, 0, WARM, 0.24); { const p = P(306 - 11.2, OUT + 10.5); tube(WARM, 10, box(0.5, 0.14, 0.2, p.x, terrain.height(p.x, p.z) + 6.1, p.z)); lamp(p.x, terrain.height(p.x, p.z) + 6.1, p.z, WARM, 0.6, 0.4); }
  await place('garage', 128, OUT + 8, yawTo(0, 1)); for (const s of [125.4, 130.6]) { strip(WARM, 7, s, OUT + 6, s, OUT + 10, 3.25, 0.09); } { const p = P(128, OUT + 7); lamp(p.x, Y0 + 3.2, p.z, WARM, 0.6, 0.6); pool(p.x - 0, Y0 + 0.03, p.z, 7, WARM, 0.06); }
  for (const [s, t] of [[352, OUT + 6], [358.5, OUT + 6]]) await place('fuel_tank', s, t, HALF, { cast: false });
  await place('generator', 372, OUT + 7, HALF, { cast: false });
  // [poles] no utility poles along the fence: a row of bare poles with no wires strung between them read as set dressing
  for (const [s, n] of [[28, 4], [420, 5], [262, 3]]) for (let k = 0; k < n; k++) { const h = 1 + Math.floor(rng.next() * 2.4); for (let lv = 0; lv < h; lv++) yard(s + k * 6.3, OUT + 5.6, 0, lv); }
  for (const [i, s, t, ds, dt] of [[0, 176, OUT + 13, -0.15, -1], [5, 404, OUT + 13, 0.25, -1], [2, 96, -(OUT + 14), 0.2, 1]]) {
    const B = await A.loadProp('billboard'); if (!B || B.missing) break;
    const m = B.scene.clone(true), tex = bannerTex(i, 11.07 / 4.43), p = P(s, t);
    m.traverse((o) => { if (o.isMesh) { const mats = [].concat(o.material).map((mm) => { if (mm.name !== 'Face') return mm; const f = mm.clone(); f.map = tex; f.color.set(0xffffff); f.emissive = new THREE.Color(0xffffff); f.emissiveMap = tex; f.emissiveIntensity = 0.55; f.roughness = 0.6; f.metalness = 0; return f; }); o.material = Array.isArray(o.material) ? mats : mats[0]; o.castShadow = false; } });
    m.position.set(p.x, terrain.height(p.x, p.z), p.z); m.rotation.y = p.h + yawTo(ds, dt); set.add(m);
    lamp(p.x, terrain.height(p.x, p.z) + 9.6, p.z, WHITE, 0.3, 2.2);
  }
  // north end: hangar with a lit door, a shed, the tank farm; south end: stacks either side of the gate
  await hangar(S_HI + 15.5, -34, 0); wash(S_HI + 4.4, -34, 3.4, 13, 7, -1, 0, WARM, 0.26); { const p = P(S_HI + 4.3, -34), y = terrain.height(p.x, p.z) + 6.1; tube(WARM, 10, box(0.2, 0.14, 0.5, p.x, y, p.z)); lamp(p.x, y, p.z, WARM, 0.6, 0.4); }
  await place('garage', S_HI + 9, 30, 0); for (const t of [27.4, 32.6]) strip(WARM, 7, S_HI + 7, t, S_HI + 11, t, 3.25, 0.09); { const p = P(S_HI + 8, 30); lamp(p.x, Y0 + 3.2, p.z, WARM, 0.6, 0.6); }
  for (const t of [60, 66.5]) await place('fuel_tank', S_HI + 8, t, 0, { cast: false });
  for (let k = 0; k < 5; k++) { const h = 1 + Math.floor(rng.next() * 2.5); for (let lv = 0; lv < h; lv++) yard(S_HI + 7, -78 + k * 2.75, 0, lv); }
  for (const [t0, n] of [[-70, 9], [22, 8]]) for (let k = 0; k < n; k++) { const h = 1 + Math.floor(rng.next() * 2.7); for (let lv = 0; lv < h; lv++) yard(12, t0 + k * 6.3, HALF, lv); if (rng.next() < 0.5) yard(8.8, t0 + k * 6.3, HALF, 0); }

  // ---- harbor cranes far beyond the west fence: silhouettes with sodium floods and red beacons
  const beacon = glowMat(0xff1a0c, 8);
  {
    const steel = new THREE.MeshStandardMaterial({ color: 0x8a3020, roughness: 0.7, metalness: 0.2, emissive: SODIUM, emissiveIntensity: 0.012 });
    const C = [], Lw = [], Lr = [];
    for (const x of [-13, 13]) { for (const z of [-15, 15]) C.push(box(1.7, 46, 1.7, x, 23, z)); C.push(box(1.9, 2.2, 32, x, 1.6, 0), box(1.4, 1.6, 31, x, 15, 0), box(1.4, 1.6, 31, x, 44, 0), box(0.8, 0.8, 42, x, 29.5, 0, 0.75), box(0.8, 0.8, 42, x, 29.5, 0, -0.75)); }
    for (const z of [-15, 15]) C.push(box(27, 1.6, 1.4, 0, 15, z), box(27, 2.0, 1.6, 0, 44, z));
    C.push(box(3.2, 3.4, 112, 0, 47.2, 21), box(11, 8, 15, 0, 53, -10));                                                    // boom girder (waterside +Z), machinery house
    for (const x of [-4, 4]) C.push(box(0.9, 26, 0.9, x, 61, 14, -0.12), box(0.9, 27, 0.9, x, 61, 9, 0.3));                 // A-frame
    C.push(box(8.8, 0.9, 0.9, 0, 73.6, 12), box(0.45, 0.45, 68, 0, 61.5, 44.5, 0.4), box(0.45, 0.45, 38, 0, 61.5, -6.5, -0.72), box(0.45, 0.45, 36, 0, 62.5, 27, 0.78), box(4, 3, 4.5, 2, 43.6, 24));
    for (const z of [-28, -6, 14, 34, 54, 74]) Lw.push(box(0.9, 0.5, 0.9, 1.9, 45.3, z)); Lw.push(box(1.2, 0.6, 0.6, 2, 42.4, 26.4), box(0.9, 0.5, 0.9, -13, 14, -15.6), box(0.9, 0.5, 0.9, 13, 14, 15.6));
    Lr.push(box(0.9, 0.9, 0.9, 0, 74.6, 12), box(0.8, 0.8, 0.8, 0, 49.6, 76.5), box(0.8, 0.8, 0.8, 0, 49.6, -34.5));
    const parts = [part(C, steel), part(Lw, glowMat(SODIUM, 14)), part(Lr, beacon)];
    for (const [s, t, sc] of [[92, -292, 1], [176, -300, 1], [372, -276, 0.92]]) { const p = inst('crane', parts, s, t, yawTo(0, -1), { scale: sc, cast: false }); lamp(p.x, p.y + 46 * sc, p.z, SODIUM, 0.5, 3); }
  }

  // ================================================================ floodlight masts round the pad
  {
    const cap = [];
    const mast = async (s, t, dt, H, real) => {
      const yaw = yawTo(0, dt), k = H / 18, p = await place('light_mast', s, t, yaw, { scale: k });
      const y = gy(s, t, p), a = p.h + yaw, hx = p.x + Math.sin(a) * 0.3 * k, hz = p.z + Math.cos(a) * 0.3 * k;
      lamp(hx, y + 17 * k, hz, WHITE, 1.3, 1.1, 'flood', aim(a, 0.56)); cap.push(box(0.35, 0.35, 0.35, p.x, y + 18.25 * k, p.z));
      if (real) light(s, t + dt * real[0], H - 1.5, WHITE, real[1], real[2]);
    };
    const edge = OUT + 3.6;
    await mast(45, -edge, 1, 24); await mast(125, -edge, 1, 24, tier > 1 ? [36, 3600, 170] : null); await mast(268, -edge, 1, 24, [30, 3000, 150]); await mast(365, -edge, 1, 24); await mast(455, -edge, 1, 24);
    await mast(60, edge, -1, 24); await mast(150, edge, -1, 24); await mast(250, edge, -1, 24); await mast(340, edge, -1, 24, [28, 3200, 150]); await mast(440, edge, -1, 24);
    // the loop's infield mast: two banks back to back, 28 m up, one real light for hub, alley, hairpin and the east straight
    await mast(INFIELD[0], INFIELD[1] - 0.25, -1, 28); await mast(INFIELD[0], INFIELD[1] + 0.25, 1, 28); light(INFIELD[0], INFIELD[1], 27, WHITE, 4600, 230);
    await tires(INFIELD[0], INFIELD[1], 1.15, 7, 2, 0.4);
    const m = new THREE.Mesh(merge(cap), beacon); m.frustumCulled = false; set.add(m);
    level.updaters.push((dt, t) => { const k = (t % 1.6) < 0.8 ? 1 : 0.12; beacon.color.setRGB(8 * k, 0.8 * k, 0.4 * k); });
  }

  // ---- [gapC] the city across the harbor, in 3D (was a painted strip): downtown towers on the far shore to the west (beyond
  // the container yard), a second cluster up the coast, low-rise sprawl all round; lit floors, neon crowns, red beacons
  {
    const c = P(MID, 0), w = P(MID, -100), n = P(MID + 100, 0), aW = Math.atan2(w.z - c.z, w.x - c.x), aN = Math.atan2(n.z - c.z, n.x - c.x);
    level.lotSkyline = farSkyline(level, { cx: c.x, cz: c.z, y: Y0 - 1,
      clusters: [{ a: aW, d: 1350, spread: 560, n: 150, hMax: 330, yaw: aW }, { a: aW + 0.75, d: 2300, spread: 380, n: 60, hMax: 190, yaw: aW }, { a: aN + 0.2, d: 2600, spread: 300, n: 40, hMax: 150 }],
      ring: { n: 240, r0: 750, r1: 2800 }, neon: 0.45 });
  }
  // ---- [polishU] an old lot's tarmac: sealed cracks all over the pad (glossy tar snakes, road_decals.js). No repair patches:
  // their matte decal surface does not take the wet road shading and read as dry slabs on the wet pad
  try { level.lotWear = await roadWear(level, A, { s0: s0 + 2, s1: s1 - 2, edge: false, patches: 0, snakes: 520, snakeLen: [5, 30], tMax: 86, seed: 31 }); } catch (e) { console.warn('[polishU] lot wear failed', e); }

  // ---- ground layers and strip lights go in last (one mesh each)
  {
    const off = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: false, transparent: true };
    const pm = paint.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, alphaMap: wearTex(), opacity: 0.8, roughness: 0.55, metalness: 0, ...off }), -5);
    const rd = rubberD.mesh(new THREE.MeshBasicMaterial({ map: rubberDonutTex(), vertexColors: true, ...off, polygonOffsetFactor: -1.5 }), -6), rs = rubberS.mesh(new THREE.MeshBasicMaterial({ map: rubberStreakTex(), vertexColors: true, ...off, polygonOffsetFactor: -1.5 }), -6);
    const pl = pools.mesh(new THREE.MeshBasicMaterial({ map: poolT, vertexColors: true, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, ...off }), -3);
    for (const m of [rd, rs, pm, pl]) if (m) set.add(m);
    for (const { mat, list } of tubes.values()) { const m = new THREE.Mesh(merge(list), mat); m.frustumCulled = false; set.add(m); }
  }
}
