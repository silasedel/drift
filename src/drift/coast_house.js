// [polishN] Coastal Cliffs: the houses on the hillside as California coastal homes (user's playtest: "a random unrealistic
// house on the hill"; the library house was a blue clapboard suburban model). A Spanish-revival / Mission-style home of the
// Central Coast: cream lime stucco, a terracotta clay-tile hipped roof with deep eaves, a two-storey block over a wider ground
// floor, deep-set windows (a stucco reveal standing proud round dark glass, white frames and mullions), a garage, a timber
// deck on posts on the sea side with a rail, a chimney; built once in house-local metres and drawn instanced (one draw per
// material for every house). Round each one: a driveway down the slope toward the road, a low stucco garden wall, Monterey
// cypress and live oaks, shrub beds (dressed by the caller with the existing props). All of it stands on the levelled pad the
// dressing already cuts (dress_coast.js), 25+ m beyond the road edge: nothing a car can reach.
import * as THREE from 'three';

// ---- geometry kit: axis-aligned boxes and roof faces in house-local metres (x across the front, y up, z toward the sea),
// UVs in metres / tile per material so every face keeps the texture's scale
class Buf {
  constructor(tile) { this.p = []; this.n = []; this.u = []; this.i = []; this.tile = tile; }
  quad(a, b, c, d, nrm, uvA, uvB, uvC, uvD) {
    const o = this.p.length / 3; for (const v of [a, b, c, d]) this.p.push(...v); for (let k = 0; k < 4; k++) this.n.push(...nrm);
    for (const t of [uvA, uvB, uvC, uvD]) this.u.push(t[0] / this.tile, t[1] / this.tile); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tri(a, b, c, nrm, uvA, uvB, uvC) {
    const o = this.p.length / 3; for (const v of [a, b, c]) this.p.push(...v); for (let k = 0; k < 3; k++) this.n.push(...nrm);
    for (const t of [uvA, uvB, uvC]) this.u.push(t[0] / this.tile, t[1] / this.tile); this.i.push(o, o + 1, o + 2);
  }
  // box from (x0, y0, z0) to (x1, y1, z1); skip: faces to leave out ('-y' bottom ...)
  box(x0, y0, z0, x1, y1, z1, skip = '-y') {
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    if (!skip.includes('+z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [x0, y0], [x1, y0], [x1, y1], [x0, y1]);
    if (!skip.includes('-z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]);
    if (!skip.includes('+x')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]);
    if (!skip.includes('-x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [z0, y0], [z1, y0], [z1, y1], [z0, y1]);
    if (!skip.includes('+y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]);
    if (!skip.includes('-y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0, z0], [x1, z0], [x1, z1], [x0, z1]);
    return this;
  }
  // hipped roof over the rectangle (x0..x1, z0..z1) at eave height y, overhang o, pitch k (rise / run); tile courses down the slope (V)
  hip(x0, z0, x1, z1, y, o, k) {
    x0 -= o; z0 -= o; x1 += o; z1 += o; const w = x1 - x0, d = z1 - z0, r = Math.min(w, d) / 2, h = r * k, yt = y + h - o * k * 0.0;
    const ye = y - o * k * 0.35;   // the eaves drop a little with the overhang
    const cx = (x0 + x1) / 2, rx0 = x0 + r, rx1 = x1 - r, rz0 = z0 + r, rz1 = z1 - r, slopeL = Math.hypot(r, h);
    const nz = [0, r / slopeL, h / slopeL], nx = [h / slopeL, r / slopeL, 0];
    if (w >= d) {   // ridge along x
      this.quad([x0, ye, z1], [x1, ye, z1], [rx1, yt, rz1], [rx0, yt, rz1], [0, nz[1], nz[2]], [x0, 0], [x1, 0], [rx1, slopeL], [rx0, slopeL]);
      this.quad([x1, ye, z0], [x0, ye, z0], [rx0, yt, rz0], [rx1, yt, rz0], [0, nz[1], -nz[2]], [-x1, 0], [-x0, 0], [-rx0, slopeL], [-rx1, slopeL]);
      this.tri([x1, ye, z1], [x1, ye, z0], [rx1, yt, (z0 + z1) / 2], [nx[0], nx[1], 0], [-z1, 0], [-z0, 0], [-(z0 + z1) / 2, slopeL]);
      this.tri([x0, ye, z0], [x0, ye, z1], [rx0, yt, (z0 + z1) / 2], [-nx[0], nx[1], 0], [z0, 0], [z1, 0], [(z0 + z1) / 2, slopeL]);
    } else {        // ridge along z
      this.quad([x1, ye, z1], [x1, ye, z0], [cx + 0, yt, rz0], [cx, yt, rz1], [nx[0], nx[1], 0], [-z1, 0], [-z0, 0], [-rz0, slopeL], [-rz1, slopeL]);
      this.quad([x0, ye, z0], [x0, ye, z1], [cx, yt, rz1], [cx, yt, rz0], [-nx[0], nx[1], 0], [z0, 0], [z1, 0], [rz1, slopeL], [rz0, slopeL]);
      this.tri([x0, ye, z1], [x1, ye, z1], [cx, yt, rz1], [0, nz[1], nz[2]], [x0, 0], [x1, 0], [cx, slopeL]);
      this.tri([x1, ye, z0], [x0, ye, z0], [cx, yt, rz0], [0, nz[1], -nz[2]], [-x1, 0], [-x0, 0], [-cx, slopeL]);
    }
    // the eave soffit (underside) so the overhang is not see-through from below
    this.quad([x0, ye, z0], [x1, ye, z0], [x1, ye, z1], [x0, ye, z1], [0, -1, 0], [x0, z0], [x1, z0], [x1, z1], [x0, z1]);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

// a window in the wall plane z = zf (facing +z): glass set in a stucco reveal that stands 0.22 m proud, white frame and mullions
function windowZ(B, x, y, w, h, zf, dir = 1, sill = true) {
  const { glass, trim, stucco } = B, d = 0.22 * dir, z0 = Math.min(zf, zf + d), z1 = Math.max(zf, zf + d);
  stucco.box(x - w / 2 - 0.16, y - 0.16, z0, x - w / 2, y + h + 0.16, z1, '-y');          // reveal: jambs and head stand out from the wall
  stucco.box(x + w / 2, y - 0.16, z0, x + w / 2 + 0.16, y + h + 0.16, z1, '-y');
  stucco.box(x - w / 2, y + h, z0, x + w / 2, y + h + 0.16, z1, '-y');
  if (sill) trim.box(x - w / 2 - 0.22, y - 0.12, z0 - 0.02, x + w / 2 + 0.22, y, z1 + 0.06 * dir, '');
  const zg = zf + 0.02 * dir;   // glass a hair in front of the wall, deep inside the reveal
  glass.box(x - w / 2, y, Math.min(zg, zg + 0.01 * dir), x + w / 2, y + h, Math.max(zg, zg + 0.01 * dir), '');
  const zt = zf + 0.05 * dir, t0 = Math.min(zt, zt + 0.05 * dir), t1 = Math.max(zt, zt + 0.05 * dir);
  trim.box(x - w / 2, y, t0, x - w / 2 + 0.07, y + h, t1, ''); trim.box(x + w / 2 - 0.07, y, t0, x + w / 2, y + h, t1, '');
  trim.box(x - w / 2, y, t0, x + w / 2, y + 0.07, t1, ''); trim.box(x - w / 2, y + h - 0.07, t0, x + w / 2, y + h, t1, '');
  trim.box(x - 0.03, y, t0, x + 0.03, y + h, t1, '');                                           // mullion
  if (h > 1.4) trim.box(x - w / 2, y + h * 0.62, t0, x + w / 2, y + h * 0.62 + 0.05, t1, '');   // transom bar
}
// the same on a side wall x = xf (facing +x or -x)
function windowX(B, z, y, w, h, xf, dir = 1) {
  const { glass, trim, stucco } = B, d = 0.22 * dir, x0 = Math.min(xf, xf + d), x1 = Math.max(xf, xf + d);
  stucco.box(x0, y - 0.16, z - w / 2 - 0.16, x1, y + h + 0.16, z - w / 2, '-y'); stucco.box(x0, y - 0.16, z + w / 2, x1, y + h + 0.16, z + w / 2 + 0.16, '-y');
  stucco.box(x0, y + h, z - w / 2, x1, y + h + 0.16, z + w / 2, '-y');
  trim.box(Math.min(xf, xf + 0.28 * dir), y - 0.12, z - w / 2 - 0.22, Math.max(xf, xf + 0.28 * dir), y, z + w / 2 + 0.22, '');
  const xg = xf + 0.02 * dir; glass.box(Math.min(xg, xg + 0.01 * dir), y, z - w / 2, Math.max(xg, xg + 0.01 * dir), y + h, z + w / 2, '');
  const xt = xf + 0.05 * dir, t0 = Math.min(xt, xt + 0.05 * dir), t1 = Math.max(xt, xt + 0.05 * dir);
  trim.box(t0, y, z - w / 2, t1, y + h, z - w / 2 + 0.07, ''); trim.box(t0, y, z + w / 2 - 0.07, t1, y + h, z + w / 2, '');
  trim.box(t0, y, z - w / 2, t1, y + 0.07, z + w / 2, ''); trim.box(t0, y + h - 0.07, z - w / 2, t1, y + h, z + w / 2, ''); trim.box(t0, y, z - 0.03, t1, y + h, z + 0.03, '');
}

// The house, centred on the pad (x across, z toward the sea), floor at y = 0. Footprint ~10.4 x 7.6 m plus a 2 m deck in front.
export function houseGeometry() {
  const B = { stucco: new Buf(3.0), roof: new Buf(2.2), trim: new Buf(1.0), glass: new Buf(1.0), wood: new Buf(2.0), dark: new Buf(1.0) };
  const { stucco, roof, trim, wood, dark } = B;
  // ground floor: 10.4 x 7.6 x 3.1 m; upper floor set back over the east two-thirds: 6.6 x 6.4 x 2.9 m; a base course of darker stucco
  stucco.box(-5.2, -0.6, -4.2, 5.2, 3.1, 3.4, '-y');
  dark.box(-5.26, -0.6, -4.26, 5.26, 0.35, 3.46, '-y');
  stucco.box(-1.4, 3.1, -3.9, 5.2, 6.0, 2.5, '-y');
  // roofs: the upper block's hip, and the ground floor's lean-to hip round the west end and along the front
  roof.hip(-1.4, -3.9, 5.2, 2.5, 6.0, 0.75, 0.42);
  roof.hip(-5.2, -4.2, -1.4, 3.4, 3.1, 0.65, 0.42);
  trim.box(-1.4, 3.1, 2.5, 5.2, 3.22, 3.4, '');                                                 // the flat roof strip in front of the upper block: a balcony
  trim.box(-1.4, 3.22, 3.32, 5.2, 4.2, 3.4, '-y'); trim.box(-1.4, 3.22, 2.5, -1.32, 4.2, 3.4, '-y'); trim.box(5.12, 3.22, 2.5, 5.2, 4.2, 3.4, '-y');   // its low white parapet
  // chimney on the west roof
  stucco.box(-4.4, 2.6, -1.0, -3.5, 6.4, -0.1, '-y'); dark.box(-4.5, 6.4, -1.1, -3.4, 6.55, 0.0, '');
  // windows, sea side (+z): big two-light windows and a glazed door to the deck downstairs, three upstairs onto the balcony
  for (const x of [-3.6, -0.9]) windowZ(B, x, 0.9, 1.9, 1.6, 3.4);
  windowZ(B, 2.3, 0.15, 2.4, 2.3, 3.4, 1, false);                                                 // French doors to the deck
  for (const x of [0.2, 2.2, 4.1]) windowZ(B, x, 3.9, 1.3, 1.4, 2.5);
  // the back (-z, uphill) and the ends
  for (const x of [-3.2, 1.6]) windowZ(B, x, 1.0, 1.2, 1.3, -4.2, -1);
  for (const x of [1.0, 3.6]) windowZ(B, x, 3.9, 1.0, 1.2, -3.9, -1);
  windowX(B, 1.7, 1.0, 1.4, 1.3, 5.2, 1); windowX(B, -1.0, 3.9, 1.1, 1.2, 5.2, 1);
  windowX(B, 1.2, 1.0, 1.4, 1.3, -5.2, -1);
  // garage door on the east end (a panelled roll-up door in a stucco reveal) and the front door with a lamp
  stucco.box(5.2, 0, -3.6, 5.42, 2.5, -3.4, '-y'); stucco.box(5.2, 0, -0.6, 5.42, 2.5, -0.4, '-y'); stucco.box(5.2, 2.3, -3.6, 5.42, 2.5, -0.4, '-y');
  for (let k = 0; k < 5; k++) wood.box(5.2, 0.05 + k * 0.45, -3.4, 5.28, 0.48 + k * 0.45, -0.6, '');
  wood.box(-5.3, 0.05, -2.9, -5.2, 2.3, -1.9, '');                                                  // front door (west end, by the drive)
  trim.box(-5.42, 2.35, -3.05, -5.2, 2.5, -1.75, '');
  // the deck on the sea side: 10 x 2.1 m of boards 0.1 m above the floor line, joists and posts down to the pad, a timber rail
  wood.box(-5.0, 0.0, 3.4, 5.0, 0.12, 5.5, '');
  for (const x of [-4.8, -1.6, 1.6, 4.8]) wood.box(x - 0.09, -1.4, 5.25, x + 0.09, 0.0, 5.43, '');
  for (let k = 0; k <= 10; k++) wood.box(-5.0 + k * 1.0 - 0.05, 0.12, 5.38, -5.0 + k * 1.0 + 0.05, 1.05, 5.48, '');   // balusters
  wood.box(-5.0, 1.0, 5.34, 5.0, 1.08, 5.52, ''); wood.box(-5.0, 0.5, 5.4, 5.0, 0.56, 5.46, '');
  for (const x of [-5.0, 5.0]) { wood.box(x - 0.05, 0.12, 3.4, x + 0.05, 1.05, 5.5, '-y'); wood.box(x - 0.07, 1.0, 3.4, x + 0.07, 1.08, 5.5, ''); }
  // pergola over the French doors: two beams and rafters
  for (const x of [0.6, 4.0]) wood.box(x - 0.08, 0.12, 5.2, x + 0.08, 2.7, 5.36, '');
  wood.box(0.4, 2.62, 3.4, 4.2, 2.8, 5.45, '-y');
  for (let k = 0; k < 7; k++) wood.box(0.5 + k * 0.6, 2.8, 3.4, 0.58 + k * 0.6, 2.92, 5.6, '');
  return Object.fromEntries(Object.entries(B).map(([k, b]) => [k, b.geo()]));
}

export async function houseMaterials(A) {
  const set = async (n) => (A && A.loadTexSet ? A.loadTexSet(n).catch(() => null) : null);
  const [pl, rf, pk] = await Promise.all([set('vine_plaster'), set('vine_roof'), set('pier_plank')]);
  const std = (s, o = {}) => new THREE.MeshStandardMaterial({ map: s && !s.missing ? s.map : null, normalMap: s && !s.missing ? s.normalMap : null, roughness: 0.9, metalness: 0, ...o });
  return {
    stucco: std(pl, { color: 0xf2e9da }),                                   // warm cream lime stucco
    dark: std(pl, { color: 0xb8ad9c }),                                     // the base course and chimney cap, a shade darker
    roof: std(rf, { color: 0xffffff, roughness: 0.8 }),                     // terracotta clay tile
    trim: new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.6, metalness: 0 }),   // white painted frames, sills, parapet
    glass: new THREE.MeshStandardMaterial({ color: 0x1a2630, roughness: 0.04, metalness: 0.1, envMapIntensity: 1.4 }),
    wood: std(pk, { color: 0xc6a888, roughness: 0.85 }),                    // weathered timber: deck, rail, pergola, doors
  };
}

// houses: rows [x, y, z, yaw, ...] (y = floor level on the pad). Returns the instanced group.
export async function buildCoastHouses(level, A, houses) {
  if (!houses.length) return null;
  const G = houseGeometry(), M = await houseMaterials(A), grp = new THREE.Group(); grp.name = 'coast:houses';
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  for (const k of Object.keys(G)) {
    const im = new THREE.InstancedMesh(G[k], M[k], houses.length);
    houses.forEach((h, i) => { mtx.compose(p.set(h[0], h[1], h[2]), q.setFromAxisAngle(up, h[3]), one); im.setMatrixAt(i, mtx); });
    im.castShadow = k !== 'glass'; im.receiveShadow = true; im.computeBoundingSphere(); im.frustumCulled = false; im.name = 'coast:house:' + k; grp.add(im);
  }
  level.root.add(grp); level.polishHouses = houses.map((h) => [h[0], h[1], h[2]]);
  return grp;
}

// ---- the grounds round each house (rows for the caller's instProp / boxes). h: [x, y, z, yaw, 1, null, s, lo, hi]
const L2W = (h, lx, lz) => { const c = Math.cos(h[3]), s = Math.sin(h[3]); return [h[0] + lx * c + lz * s, h[2] - lx * s + lz * c]; };
export function houseGrounds(level, houses, { ground, boxes, hash }) {
  const out = { pines: [], oaks: [], shrubs: [], flowers: [], sage: [] }, GREEN = [0x7c8c58, 0x6c7c4c, 0x98a870, 0xb8c098, 0x8a9a62];
  houses.forEach((h, k) => {
    const [, y, , yaw] = h, R = (j) => hash(k * 13.7 + j * 3.1);
    // a low cream stucco garden wall down both sides of the pad, capped
    for (const sx of [-1, 1]) { const [wx, wz] = L2W(h, sx * 5.95, -0.2); boxes.push([wx, y + 0.45, wz, 0.32, 0.9, 9.2, yaw, 0xe2d8c6]); boxes.push([wx, y + 0.94, wz, 0.42, 0.1, 9.3, yaw, 0xc8bca8]); }
    const at = (lx, lz, sink = 0.25) => { const [wx, wz] = L2W(h, lx, lz); return [wx, ground(wx, wz, y) - sink, wz]; };
    // Monterey pines up the slope behind the house, a live oak or two beside it
    for (let j = 0; j < 3; j++) { const p = at(-6 + j * 6 + (R(j) - 0.5) * 3, -10 - R(j + 5) * 6, 0.6); out.pines.push([p[0], p[1], p[2], R(j + 9) * 6.28, 0.62 + R(j + 11) * 0.3]); }
    for (let j = 0; j < 2; j++) { const sd = j ? 1 : -1, p = at(sd * (9 + R(j + 20) * 3), -7 - R(j + 22) * 3, 0.3); out.oaks.push([p[0], p[1], p[2], R(j + 24) * 6.28, 0.42 + R(j + 26) * 0.18]); }
    // shrub beds along the walls, bougainvillea by the deck, sage scrub on the bank below
    for (let j = 0; j < 9; j++) { const sd = j % 2 ? 1 : -1, p = at(sd * (6.6 + R(j + 30) * 1.4), -4 + j * 1.0, 0.15); out.shrubs.push([p[0], p[1], p[2], R(j + 40) * 6.28, 0.7 + R(j + 41) * 0.6, GREEN[Math.floor(R(j + 42) * GREEN.length)]]); }
    for (const sx of [-1, 1]) { const [wx, wz] = L2W(h, sx * 5.4, 5.0); out.flowers.push([wx, y - 0.05, wz, R(sx + 50) * 6.28, 0.75 + R(sx + 51) * 0.25]); }
    for (let j = 0; j < 6; j++) { const p = at(-6 + j * 2.4 + (R(j + 60) - 0.5), 7 + R(j + 61) * 4, 0.1); out.sage.push([p[0], p[1], p[2], R(j + 62) * 6.28, 1.0 + R(j + 63) * 0.6]); }
  });
  return out;
}

// ---- a concrete driveway from each house's west end down the slope toward the road (stopping short of the shoulder)
export function driveways(level, houses, { P, E, ground }) {
  if (!houses.length) return null;
  const pos = [], uv = [], idx = [];
  for (const h of houses) {
    const s = h[6]; if (s == null) continue;
    const [sx, sz] = L2W(h, -7.6, 1.5), e = P(s - 18, E(s - 18) + 3.0), cx = (sx + e.x) / 2 + (sx - h[0]) * 0.4, cz = (sz + e.z) / 2 + (sz - h[2]) * 0.4;
    const N = 28, base = pos.length / 3; let len = 0, px = sx, pz = sz;
    for (let i = 0; i <= N; i++) {
      const t = i / N, x = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * e.x, z = (1 - t) * (1 - t) * sz + 2 * (1 - t) * t * cz + t * t * e.z;
      const dx = 2 * (1 - t) * (cx - sx) + 2 * t * (e.x - cx), dz = 2 * (1 - t) * (cz - sz) + 2 * t * (e.z - cz), l = Math.hypot(dx, dz) || 1, ox = -dz / l * 1.6, oz = dx / l * 1.6;
      len += Math.hypot(x - px, z - pz); px = x; pz = z;
      for (const sd of [-1, 1]) { const qx = x + ox * sd, qz = z + oz * sd; pos.push(qx, ground(qx, qz, h[1]) + 0.08, qz); uv.push((sd + 1) * 0.55, len / 3.2); }
      if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const ct = level.road && level.road.opts && level.road.opts.tex && level.road.opts.tex.concrete;
  const m = new THREE.MeshStandardMaterial({ color: 0xcfc6b6, map: ct ? ct.map : null, normalMap: ct ? ct.normalMap : null, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'coast:driveways'; mesh.receiveShadow = true; level.root.add(mesh); return mesh;
}
