// [gapB] Sakura Pass: the fishing town on the coastal plain, as Japanese coastal houses instead of plain boxes.
// Villages are laid out the way they grow on a narrow coastal plain: a main street along the shore, narrow lanes parallel
// to it behind, short cross lanes; houses shoulder to shoulder on lots 8-12 m wide with a metre or two between them, a
// few shops (three-storey, flat roof, signboard band and awning) along the main street, fish sheds and net stores on the
// shore side, concrete utility poles along the lanes with their wires. Houses come in four kinds:
//   - two-storey with a hipped tiled roof (寄棟, kawara) and a pent roof (下屋 / 庇) along the front at first-floor level
//   - the same with a one-storey wing at the back (L plan)
//   - an older one-storey house (平屋) under a big hipped roof
//   - two-storey with a gabled roof (切妻)
// Walls are white or cream plaster, beige siding or dark weathered timber; roofs silver-grey ibushi tile, blue-black glazed
// tile, a few red-brown Sekishu tiles and some painted metal. Each kind is one geometry (~60-100 triangles) instanced per
// material: ~14 draw calls for the whole plain and the far shore, ~110 k triangles, no shadows (it is 600 m+ below the road).
import * as THREE from 'three';
import { hash } from './dress_kit.js';

const UP = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- textures (canvas; small, mipmapped)
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// one tile of wall = 4 m wide x 3 m high (one storey): plaster with a window (aluminium sash, glass, a curtain), faint stains.
// Tinted per instance (the plaster is near white, the sash and glass dark so they survive the tint)
function wallTex() {
  return canvasTex(128, 96, (g, w, h) => {
    g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(0,0,0,0.035)'; g.fillRect(0, y, w, 1); }   // siding / board lines
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(70,60,50,0.16)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // window: 1.7 m x 1.1 m, sill 0.9 m up
    const x0 = 34, x1 = 94, y0 = 26, y1 = 66;
    g.fillStyle = '#5c6066'; g.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    g.fillStyle = '#1c242c'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = 'rgba(190,190,175,0.55)'; g.fillRect(x0 + 2, y0 + 2, 16, y1 - y0 - 4); g.fillRect(x1 - 20, y0 + 2, 18, y1 - y0 - 4);   // curtains / shoji
    g.fillStyle = '#5c6066'; g.fillRect((x0 + x1) / 2 - 1, y0, 2, y1 - y0);
    g.fillStyle = 'rgba(60,50,40,0.25)'; g.fillRect(x0 - 3, y1 + 2, x1 - x0 + 6, 3);   // sill and its drip stain
    g.fillStyle = 'rgba(60,50,40,0.08)'; g.fillRect(x0, y1 + 5, x1 - x0, 14);
  });
}
// shop front: ground floor glazed / shutter, upper floors with windows; 8 m wide x 9 m (three storeys) once
function shopTex() {
  return canvasTex(128, 144, (g, w, h) => {
    g.fillStyle = '#eeeae2'; g.fillRect(0, 0, w, h);
    const fl = h / 3;
    for (let k = 0; k < 2; k++) for (const x of [10, 70]) { const y = k * fl + 14; g.fillStyle = '#585c62'; g.fillRect(x - 1, y - 1, 50, 22); g.fillStyle = '#20282f'; g.fillRect(x, y, 48, 20); g.fillStyle = 'rgba(200,200,190,0.4)'; g.fillRect(x + 2, y + 2, 10, 16); }
    g.fillStyle = '#2a2e33'; g.fillRect(4, 2 * fl + 12, w - 8, fl - 12);   // glazed front
    g.fillStyle = 'rgba(230,220,190,0.35)'; for (let x = 8; x < w - 8; x += 12) g.fillRect(x, 2 * fl + 16, 9, fl - 20);   // goods behind the glass
    g.fillStyle = '#9a9ea2'; g.fillRect(w * 0.62, 2 * fl + 12, w * 0.34, fl - 12);   // a shutter half down
    for (let y = 2 * fl + 12; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(w * 0.62, y, w * 0.34, 1); }
  });
}
// kawara: rows of S-tiles (one row per 0.3 m up the slope), channels every 0.3 m across; u along the eave, v up the slope (1 = 1.2 m)
function tileTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h);
    const ch = w / 4, row = h / 4;
    for (let x = 0; x < w; x += ch) { const gr = g.createLinearGradient(x, 0, x + ch, 0); gr.addColorStop(0, 'rgba(0,0,0,0.32)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.3)'); g.fillStyle = gr; g.fillRect(x, 0, ch, h); }
    for (let y = 0; y < h; y += row) { g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, y + 3, w, 2); }
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(${k % 3 ? '0,0,0' : '255,255,255'},0.06)`; g.fillRect(hash(k * 3.1) * w, hash(k * 7.7) * h, 6 + hash(k) * 20, 3 + hash(k * 2.3) * 10); }   // weathering
  });
}
// painted corrugated metal (sheds): ribs every 0.2 m (u across the slope), streaks of rust
function metalTex() {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 1, h); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 2, 0, 1, h); }
    for (let k = 0; k < 10; k++) { g.fillStyle = 'rgba(120,60,20,0.18)'; g.fillRect(hash(k * 5.3) * w, 0, 2, h * (0.3 + hash(k) * 0.7)); }
  });
}

// ---------------------------------------------------------------- geometry builder (flat-shaded triangles, uv in metres / tile)
class GB {
  constructor() { this.p = []; this.u = []; this.h = [0, -50, 0]; }
  // each triangle faces away from the hint point this.h (set per part: the middle of a wall box, a point under a roof)
  tri(a, b, c, ua, ub, uc) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const o = [(a[0] + b[0] + c[0]) / 3 - this.h[0], (a[1] + b[1] + c[1]) / 3 - this.h[1], (a[2] + b[2] + c[2]) / 3 - this.h[2]];
    if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) { this.p.push(...a, ...c, ...b); this.u.push(...ua, ...uc, ...ub); } else { this.p.push(...a, ...b, ...c); this.u.push(...ua, ...ub, ...uc); }
  }
  quad(a, b, c, d, ua, ub, uc, ud) { this.tri(a, b, c, ua, ub, uc); this.tri(a, c, d, ua, uc, ud); }   // a b c d counter-clockwise seen from the front
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.computeVertexNormals(); return g; }
}
// walls of a box (x -W/2..W/2, z -D/2..D/2, y y0..y1), uv: u = metres / 4, v = metres / 3 (one storey per tile)
function walls(B, cx, cz, W, D, y0, y1) {
  const x0 = cx - W / 2, x1 = cx + W / 2, z0 = cz - D / 2, z1 = cz + D / 2, v0 = y0 / 3, v1 = y1 / 3; B.h = [cx, (y0 + y1) / 2, cz];
  const side = (ax, az, bx, bz, L) => B.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], [0, v0], [L / 4, v0], [L / 4, v1], [0, v1]);
  side(x0, z1, x1, z1, W); side(x1, z1, x1, z0, D); side(x1, z0, x0, z0, W); side(x0, z0, x0, z1, D);
}
// hipped roof over the box with eaves overhang e, pitch k (rise per run); the ridge runs along the longer side
function hipRoof(B, cx, cz, W, D, y, e, k) {
  const swap = D > W; if (swap) { const g = new GB(); hipRoof(g, 0, 0, D, W, y, e, k); for (let i = 0; i < g.p.length; i += 3) { const x = g.p[i], z = g.p[i + 2]; B.p.push(cx - z, g.p[i + 1], cz + x); } B.u.push(...g.u); return; }
  B.h = [cx, y - 6, cz];
  const a = W / 2 + e, b = D / 2 + e, r = b * k, ry = y + r, rx = a - b;   // ridge from -rx..rx at the height ry
  const s = Math.hypot(b, r) / 1.2;   // slope length in tiles
  const P = (x, yy, z) => [cx + x, yy, cz + z];
  B.quad(P(-a, y, b), P(a, y, b), P(rx, ry, 0), P(-rx, ry, 0), [-a / 1.2, 0], [a / 1.2, 0], [rx / 1.2, s], [-rx / 1.2, s]);        // front
  B.quad(P(a, y, -b), P(-a, y, -b), P(-rx, ry, 0), P(rx, ry, 0), [-a / 1.2, 0], [a / 1.2, 0], [rx / 1.2, s], [-rx / 1.2, s]);      // back
  const sh = Math.hypot(a - rx, r) / 1.2;
  B.tri(P(a, y, b), P(a, y, -b), P(rx, ry, 0), [-b / 1.2, 0], [b / 1.2, 0], [0, sh]);                                                // hips
  B.tri(P(-a, y, -b), P(-a, y, b), P(-rx, ry, 0), [-b / 1.2, 0], [b / 1.2, 0], [0, sh]);
  // soffit (seen from the plain below the road? no: keeps the eave from looking paper-thin against the sky) and fascia
  const f = 0.14; B.quad(P(-a, y - f, b), P(a, y - f, b), P(a, y, b), P(-a, y, b), [0, 0], [1, 0], [1, 0.1], [0, 0.1]); B.quad(P(a, y - f, -b), P(-a, y - f, -b), P(-a, y, -b), P(a, y, -b), [0, 0], [1, 0], [1, 0.1], [0, 0.1]);
  B.quad(P(a, y - f, b), P(a, y - f, -b), P(a, y, -b), P(a, y, b), [0, 0], [1, 0], [1, 0.1], [0, 0.1]); B.quad(P(-a, y - f, -b), P(-a, y - f, b), P(-a, y, b), P(-a, y, -b), [0, 0], [1, 0], [1, 0.1], [0, 0.1]);
  // ridge tiles (a low box along the ridge)
  if (rx > 0.2) { const rh = 0.22, rw = 0.16; B.quad(P(-rx, ry, rw), P(rx, ry, rw), P(rx, ry + rh, 0), P(-rx, ry + rh, 0), [0, 0], [rx, 0], [rx, 0.2], [0, 0.2]); B.quad(P(rx, ry, -rw), P(-rx, ry, -rw), P(-rx, ry + rh, 0), P(rx, ry + rh, 0), [0, 0], [rx, 0], [rx, 0.2], [0, 0.2]); }
}
// gabled roof (ridge along x), gable ends filled with wall
function gableRoof(B, Wl, cx, cz, W, D, y, e, k) {
  const a = W / 2 + e * 0.6, b = D / 2 + e, ry = y + b * k, s = Math.hypot(b, b * k) / 1.2, P = (x, yy, z) => [cx + x, yy, cz + z]; B.h = [cx, y - 6, cz]; Wl.h = [cx, y, cz];
  B.quad(P(-a, y, b), P(a, y, b), P(a, ry, 0), P(-a, ry, 0), [-a / 1.2, 0], [a / 1.2, 0], [a / 1.2, s], [-a / 1.2, s]);
  B.quad(P(a, y, -b), P(-a, y, -b), P(-a, ry, 0), P(a, ry, 0), [-a / 1.2, 0], [a / 1.2, 0], [a / 1.2, s], [-a / 1.2, s]);
  const yw = y + e * k, hb = D / 2, gy = y + (b) * k;   // gable triangles (walls) at the wall plane
  for (const sx of [1, -1]) { const x = sx * W / 2; if (sx > 0) Wl.tri([cx + x, yw - e * k, cz + hb], [cx + x, yw - e * k, cz - hb], [cx + x, gy, cz], [0, y / 3], [D / 4, y / 3], [D / 8, gy / 3]); else Wl.tri([cx + x, yw - e * k, cz - hb], [cx + x, yw - e * k, cz + hb], [cx + x, gy, cz], [0, y / 3], [D / 4, y / 3], [D / 8, gy / 3]); }
  B.quad(P(a, y - 0.12, b), P(a, y - 0.12, -b), P(a, y, -b), P(a, y, b), [0, 0], [1, 0], [1, 0.1], [0, 0.1]);
}
// pent roof (庇 / 下屋) along the front (+z) at height y, depth dp
function pent(B, cx, cz, W, D, y, dp) { B.h = [cx, y - 6, cz]; const z = cz + D / 2; B.quad([cx - W / 2 - 0.2, y - dp * 0.35, z + dp], [cx + W / 2 + 0.2, y - dp * 0.35, z + dp], [cx + W / 2 + 0.2, y, z], [cx - W / 2 - 0.2, y, z], [0, 0], [W / 1.2, 0], [W / 1.2, dp / 1.2], [0, dp / 1.2]); }

// The house kinds, each at a nominal size (instances scale it by up to ~+-20 %); front = +z (faces the lane)
function houseKinds() {
  const K = [];
  { const W = 8, D = 6.6, H = 5.9, w = new GB(), r = new GB(); walls(w, 0, 0, W, D, -1, H); hipRoof(r, 0, 0, W, D, H, 0.6, 0.45); pent(r, 0, 0, W, D, 3.05, 0.8); K.push({ w, r, W, D }); }   // 2-storey hipped
  { const W = 8, D = 6.4, H = 5.9, w = new GB(), r = new GB(); walls(w, 0, 0.6, W, D, -1, H); hipRoof(r, 0, 0.6, W, D, H, 0.6, 0.45); pent(r, 0, 0.6, W, D, 3.05, 0.8);
    walls(w, 1.8, -4.6, 4.2, 3.6, -1, 2.9); hipRoof(r, 1.8, -4.6, 4.2, 3.6, 2.9, 0.5, 0.42); K.push({ w, r, W, D: D + 3.4 }); }   // L plan, one-storey wing at the back
  { const W = 10.5, D = 7.6, H = 2.95, w = new GB(), r = new GB(); walls(w, 0, 0, W, D, -1, H); hipRoof(r, 0, 0, W, D, H, 0.85, 0.5); K.push({ w, r, W, D }); }   // 平屋
  { const W = 7.4, D = 6.2, H = 5.8, w = new GB(), r = new GB(); walls(w, 0, 0, W, D, -1, H); gableRoof(r, w, 0, 0, W, D, H, 0.55, 0.5); pent(r, 0, 0, W, D, 3.0, 0.7); K.push({ w, r, W, D }); }   // 切妻
  return K;
}
function shopKind() {
  const W = 8, D = 10, H = 9.2, w = new GB(), r = new GB(), s = new GB(); w.h = [0, 4, 0]; s.h = [0, 2, 0];
  { const x0 = -W / 2, x1 = W / 2, z0 = -D / 2, z1 = D / 2, sideQ = (ax, az, bx, bz, L) => w.quad([ax, -1, az], [bx, -1, bz], [bx, H, bz], [ax, H, az], [0, 1 + 1 / 9], [L / 8, 1 + 1 / 9], [L / 8, 0], [0, 0]); sideQ(x0, z1, x1, z1, W); sideQ(x1, z1, x1, z0, D); sideQ(x1, z0, x0, z0, W); sideQ(x0, z0, x0, z1, D); }
  r.h = [0, 0, 0]; r.quad([-W / 2 - 0.1, H + 0.5, D / 2 + 0.1], [W / 2 + 0.1, H + 0.5, D / 2 + 0.1], [W / 2 + 0.1, H + 0.5, -D / 2 - 0.1], [-W / 2 - 0.1, H + 0.5, -D / 2 - 0.1], [0, 0], [1, 0], [1, 1], [0, 1]);   // roof slab
  walls(r, 0, 0, W + 0.2, D + 0.2, H, H + 0.5);   // parapet
  // signboard band over the shop front and an awning
  s.quad([-W / 2, 2.95, D / 2 + 0.25], [W / 2, 2.95, D / 2 + 0.25], [W / 2, 3.65, D / 2 + 0.25], [-W / 2, 3.65, D / 2 + 0.25], [0, 0], [1, 0], [1, 1], [0, 1]);
  s.quad([-W / 2, 2.6, D / 2 + 1.3], [W / 2, 2.6, D / 2 + 1.3], [W / 2, 2.95, D / 2 + 0.25], [-W / 2, 2.95, D / 2 + 0.25], [0, 0], [1, 0], [1, 1], [0, 1]);
  return { w, r, s, W, D };
}
// [town2] a small apartment block (3 storeys, flat roof with a parapet) and a kura storehouse (thick white walls, a steep
// gabled tile roof): more shapes for the valley town
function aptKind() {
  const W = 12, D = 9, H = 9.3, w = new GB(), r = new GB(); walls(w, 0, 0, W, D, -1, H);
  r.h = [0, 0, 0]; r.quad([-W / 2 - 0.15, H + 0.6, D / 2 + 0.15], [W / 2 + 0.15, H + 0.6, D / 2 + 0.15], [W / 2 + 0.15, H + 0.6, -D / 2 - 0.15], [-W / 2 - 0.15, H + 0.6, -D / 2 - 0.15], [0, 0], [1, 0], [1, 1], [0, 1]);
  walls(r, 0, 0, W + 0.3, D + 0.3, H, H + 0.6);
  for (const y of [3.0, 6.1]) { r.quad([-W / 2 + 0.6, y, D / 2 + 1.1], [W / 2 - 0.6, y, D / 2 + 1.1], [W / 2 - 0.6, y, D / 2], [-W / 2 + 0.6, y, D / 2], [0, 0], [1, 0], [1, 1], [0, 1]); r.quad([-W / 2 + 0.6, y - 1.0, D / 2 + 1.1], [W / 2 - 0.6, y - 1.0, D / 2 + 1.1], [W / 2 - 0.6, y, D / 2 + 1.1], [-W / 2 + 0.6, y, D / 2 + 1.1], [0, 0], [1, 0], [1, 1], [0, 1]); }   // balconies: slab and solid front
  return { w, r, W, D };
}
function kuraKind() {
  const W = 5.5, D = 4.5, H = 4.4, w = new GB(), r = new GB(); walls(w, 0, 0, W, D, -1, H); gableRoof(r, w, 0, 0, W, D, H, 0.45, 0.72); return { w, r, W, D };
}
function shedKind() {
  const W = 14, D = 8, H = 4.6, w = new GB(), r = new GB(); walls(w, 0, 0, W, D, -1, H); gableRoof(r, w, 0, 0, W, D, H, 0.4, 0.3); return { w, r, W, D };
}

const WALLS = [0xf0ece2, 0xe6dfcf, 0xd8cdb8, 0xc9bda5, 0xf2f0ea, 0x5a4636, 0x4a3a2e, 0xb8b2a6, 0xe0d8c8, 0xd4dce0, 0xc4cbb8, 0xa8775a, 0x7a6a58, 0xe6d6ae, 0x9aa4a8];   // plaster, cream, beige siding, 焼杉 timber, grey; [town2] pale blue-grey and sage siding, terracotta, brown, sand, slate
const ROOFS = [0x6e737a, 0x5f646c, 0x7a7f86, 0x3c4452, 0x343a46, 0x8a4a34, 0x9a5a3e, 0x56606a, 0x2e4a6a, 0x4a6a58, 0x6a3a2a, 0x26262a, 0x8a96a0, 0xa4583a, 0x3e5a7a];   // ibushi silver, glazed blue-black, Sekishu red-brown, metal; [town2] green copper, dark brown, black, light metal, orange, blue
const SHOP_SIGNS = [0xf4f4f0, 0x1f5ea8, 0xc8281e, 0x2c8a4a, 0xf0c020, 0xf4f4f0];
const SHED_ROOFS = [0x4f7a9a, 0x6a7a6a, 0x8a5a40, 0x9aa0a6, 0x3f6688];

/** Instanced Japanese houses. items: [x, y, z, yaw, kind ('h0'..'h3' | 'shop' | 'shed'), sx, sy, sz, seed] */
export function instanceTown(level, items, name, opts = {}) {
  const kinds = houseKinds(), shop = shopKind(), shed = shedKind();
  const mats = { wall: new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.9, metalness: 0 }), shop: new THREE.MeshStandardMaterial({ map: shopTex(), roughness: 0.85, metalness: 0 }),
    tile: new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.62, metalness: 0.12 }), metal: new THREE.MeshStandardMaterial({ map: metalTex(), roughness: 0.5, metalness: 0.35 }),
    flat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 }) };
  const by = {}; for (const it of items) (by[it[4]] || (by[it[4]] = [])).push(it);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  const out = [], add = (geo, mat, list, col) => {
    if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => { Q.setFromAxisAngle(UP, it[3]); M.compose(V.set(it[0], it[1], it[2]), Q, S.set(it[5], it[6], it[7])); im.setMatrixAt(i, M); im.setColorAt(i, C.set(col(it, i))); });
    im.castShadow = false; im.receiveShadow = !!opts.receive; im.frustumCulled = false; im.name = name; level.root.add(im); out.push(im);
  };
  const pick = (arr, s) => arr[Math.floor(hash(s) * arr.length) % arr.length];
  for (let k = 0; k < kinds.length; k++) {
    const L = by['h' + k] || [], K = kinds[k];
    add(K.w.geo(), mats.wall, L, (it) => pick(WALLS, it[8] * 1.7));
    add(K.r.geo(), mats.tile, L, (it) => pick(ROOFS, it[8] * 3.9));
  }
  const SL = by.shop || []; add(shop.w.geo(), mats.shop, SL, (it) => pick([0xf0ece4, 0xe2dccf, 0xd0cdc6, 0xece6d6], it[8])); add(shop.r.geo(), mats.flat, SL, () => 0x9a968e); add(shop.s.geo(), mats.flat, SL, (it) => pick(SHOP_SIGNS, it[8] * 2.3));
  const AL = by.apt || [], apt = aptKind(); add(apt.w.geo(), mats.wall, AL, (it) => pick([0xe8e4dc, 0xd6d2c8, 0xcfd6da, 0xe2d8c4, 0xbfc4bc], it[8] * 1.9)); add(apt.r.geo(), mats.flat, AL, (it) => pick([0x9a968e, 0xb4b0a8, 0x8a8f94], it[8] * 2.7));   // [town2]
  const KL = by.kura || [], kura = kuraKind(); add(kura.w.geo(), mats.wall, KL, (it) => pick([0xf4f2ec, 0xeceae2, 0x3a3430], it[8] * 2.2)); add(kura.r.geo(), mats.tile, KL, (it) => pick([0x3c4452, 0x343a46, 0x5f646c], it[8] * 3.1));
  const HL = by.shed || []; add(shed.w.geo(), mats.wall, HL, (it) => pick([0xb8b4aa, 0x9aa0a4, 0x8c8478], it[8])); add(shed.r.geo(), mats.metal, HL, (it) => pick(SHED_ROOFS, it[8] * 1.3));
  let tris = 0; for (const im of out) tris += im.geometry.attributes.position.count / 3 * im.count;
  return { meshes: out.length, tris: Math.round(tris) };
}

/** The town on the coastal plain below the road: villages of lanes, houses, shops, sheds, poles and wires. */
export function buildTownJP(level) {
  const T = level.terrain, tr = level.track, sea = (level.def.biome.sea || {}).level ?? -1e9; if (!T || sea < -1e8) return 0;
  const pr = {}, items = [], lit = [], poles = [], spans = [];
  const okGround = (x, z) => { const y = T.height(x, z); if (y < sea + 0.7 || y > sea + 10) return null; const g = Math.abs(T.height(x + 5, z) - T.height(x - 5, z)) + Math.abs(T.height(x, z + 5) - T.height(x, z - 5)); return g > 1.7 ? null : y; };
  const farRoad = (x, z, d = 170) => tr.project(x, z, -1, pr).d > d;
  const clump = (x, z) => Math.sin(x * 0.004 + 1.3) * Math.sin(z * 0.0047 + 0.4) + Math.sin(x * 0.011 - z * 0.009) * 0.4;
  // village centres: the flat plain cells (60 m grid) where the clustering field is high, at least 300 m apart
  const cells = [];
  for (let x = T.ox + 80; x < T.ox + T.sx - 80; x += 60) for (let z = T.oz + 80; z < T.oz + T.sz - 80; z += 60) { const y = okGround(x, z); if (y === null || !farRoad(x, z, 200)) continue; cells.push([x, z, clump(x, z) + hash(x * 0.37 + z * 0.11) * 0.2]); }
  cells.sort((a, b) => b[2] - a[2]);
  const centres = []; for (const c of cells) { if (centres.length >= 9) break; if (c[2] < 0.1) break; if (centres.some((o) => Math.hypot(o[0] - c[0], o[1] - c[1]) < 300)) continue; centres.push(c); }
  const taken = [];   // [x, z, r] footprints, to keep houses from overlapping across lanes and villages
  const free = (x, z, r) => !taken.some((t) => Math.abs(t[0] - x) < t[2] + r && Math.abs(t[1] - z) < t[2] + r && Math.hypot(t[0] - x, t[1] - z) < t[2] + r);
  let seed = 1;
  for (const [vx, vz] of centres) {
    // streets run along the shore: across the downhill direction of the plain
    const gx = T.height(vx + 40, vz) - T.height(vx - 40, vz), gz = T.height(vx, vz + 40) - T.height(vx, vz - 40), down = Math.hypot(gx, gz) > 0.05 ? Math.atan2(-gx, -gz) : hash(vx) * 6.28;
    const ux = Math.cos(down), uz = -Math.sin(down), vxd = Math.sin(down), vzd = Math.cos(down);   // u along the shore, v toward the sea
    const R = 150 + hash(vx * 0.13 + vz) * 130, rows = [-3, -2, -1, 0, 1];   // lanes 26 m apart, the main street (row 0) nearest the sea
    for (const j of rows) {
      const lv = j * 26, poleLine = [];
      for (const side of [-1, 1]) {
        let su = -R + hash(j * 3.3 + side + vx) * 6;
        while (su < R) {
          const kindR = hash(seed * 1.91), main = j === 0 && side < 0, shore = j === 1 && side > 0;
          const kind = shore ? (kindR < 0.55 ? 'shed' : 'h2') : main && kindR < 0.3 ? 'shop' : kindR < 0.42 ? 'h0' : kindR < 0.6 ? 'h1' : kindR < 0.74 ? 'h2' : 'h3';
          const nomW = kind === 'shed' ? 14 : kind === 'shop' ? 8 : kind === 'h2' ? 10.5 : kind === 'h3' ? 7.4 : 8, nomD = kind === 'shed' ? 8 : kind === 'shop' ? 10 : kind === 'h1' ? 9.8 : 6.6;
          const sx = 0.86 + hash(seed * 2.7) * 0.32, sz = 0.88 + hash(seed * 4.1) * 0.24, wLot = nomW * sx;
          const cu = su + wLot / 2, edge = Math.hypot(cu, lv) / R + (hash(seed * 5.9) - 0.5) * 0.25;
          const cv = lv + side * (2.6 + nomD * sz / 2 + hash(seed * 6.3) * 1.2);   // a 5 m lane, the house set back a little
          const x = vx + ux * cu + vxd * cv, z = vz + uz * cu + vzd * cv;
          seed++;
          if (Math.abs(cu % 46) < 3.5 && j !== 0) { su += 5; continue; }   // cross lanes every ~46 m
          if (edge < 1 && hash(seed * 8.1) > 0.06) {
            const y = okGround(x, z), r = Math.max(wLot, nomD * sz) * 0.5;
            if (y !== null && farRoad(x, z) && free(x, z, r * 0.92)) {
              const yaw = down + (side > 0 ? Math.PI : 0);   // front (+z of the kind) toward the lane
              items.push([x, y - 0.05, z, yaw, kind, sx, 0.94 + hash(seed * 9.7) * 0.12, sz, seed * 0.731]);
              taken.push([x, z, r * 0.92]);
              if (hash(seed * 17) < 0.4) lit.push(x + Math.sin(yaw) * nomD * 0.5 * sz, y + 1.4 + (kind === 'h2' || kind === 'shed' ? 0 : hash(seed * 19) * 3), z + Math.cos(yaw) * nomD * 0.5 * sz);
            }
          }
          su += wLot + 1.0 + hash(seed * 3.7) * 1.8;
        }
      }
      // concrete utility poles along the lane edge every ~30 m, wires between neighbours
      for (let su = -R + 8; su < R - 8; su += 28 + hash(su + j) * 6) {
        const cv = lv - 2.7, x = vx + ux * su + vxd * cv, z = vz + uz * su + vzd * cv, y = okGround(x, z);
        if (y === null || !farRoad(x, z) || Math.hypot(su, lv) > R * 0.95) { poleLine.push(null); continue; }
        poleLine.push([x, y, z]); poles.push([x, y, z, down]);
      }
      for (let k = 0; k + 1 < poleLine.length; k++) if (poleLine[k] && poleLine[k + 1]) spans.push([poleLine[k], poleLine[k + 1]]);
    }
  }
  // a few farmhouses scattered between the villages
  for (let k = 0; k < 4000 && items.length < 1400; k++) {
    const x = T.ox + 60 + hash(k * 1.7 + 0.3) * (T.sx - 120), z = T.oz + 60 + hash(k * 2.9 + 7.1) * (T.sz - 120); if (hash(k * 9.1) > 0.05) continue;
    const y = okGround(x, z); if (y === null || !farRoad(x, z) || !free(x, z, 7)) continue;
    const yaw = Math.round(hash(k * 13) * 4) * Math.PI / 2 + Math.sin(x * 0.003) * 0.4, kind = hash(k * 4.3) < 0.5 ? 'h2' : 'h1';
    items.push([x, y - 0.05, z, yaw, kind, 0.9 + hash(k) * 0.2, 1, 0.9 + hash(k * 3) * 0.2, k * 0.913]); taken.push([x, z, 7]);
    if (hash(k * 17) < 0.4) lit.push(x, y + 1.6, z);
  }
  if (!items.length) return 0;
  const st = instanceTown(level, items, 'sakura:town', { receive: true });
  // poles: a tapered concrete pole (12 m), a crossarm, a transformer can on every third
  if (poles.length) {
    const pg = new THREE.CylinderGeometry(0.1, 0.17, 12, 6, 1); pg.translate(0, 6, 0);
    const arm = new THREE.BoxGeometry(1.8, 0.1, 0.1); arm.translate(0, 11.2, 0);
    const pm = new THREE.MeshStandardMaterial({ color: 0x9c9a94, roughness: 0.85 });
    const geo = mergeSimple([pg, arm]), im = new THREE.InstancedMesh(geo, pm, poles.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
    poles.forEach((p, i) => { Q.setFromAxisAngle(UP, p[3]); M.compose(V.set(p[0], p[1] - 0.2, p[2]), Q, S); im.setMatrixAt(i, M); });
    im.castShadow = false; im.frustumCulled = false; im.name = 'sakura:town-poles'; level.root.add(im);
  }
  // wires: three conductors on the crossarm and a telephone cable lower down, each span sagging; thin dark lines, faint
  if (spans.length) {
    const pos = [];
    for (const [a, b] of spans) {
      const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, ox = -dz / L, oz = dx / L;
      for (const [off, hgt, sag] of [[-0.8, 11.25, 0.5], [0, 11.25, 0.5], [0.8, 11.25, 0.5], [0.15, 8.6, 0.8]]) {
        const N = 6; for (let k = 0; k < N; k++) for (const f of [k / N, (k + 1) / N]) pos.push(a[0] + dx * f + ox * off, a[1] + (b[1] - a[1]) * f + hgt - sag * 4 * f * (1 - f), a[2] + dz * f + oz * off);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const ln = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1a1a1c, transparent: true, opacity: 0.35, depthWrite: false })); ln.frustumCulled = false; ln.name = 'sakura:town-wires'; level.root.add(ln);
  }
  if (lit.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lit, 3));
    const m = new THREE.PointsMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(3), size: 1.2, sizeAttenuation: true, toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'sakura:town-lights'; level.root.add(pts);
  }
  level.sakuraTown = { villages: centres.length, houses: items.length, poles: poles.length, spans: spans.length, ...st };
  return items.length;
}
function mergeSimple(geos) {
  const gs = geos.map((g) => (g.index ? g.toNonIndexed() : g)); const pos = [], nrm = [], uv = [];
  for (const g of gs) { pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return o;
}
