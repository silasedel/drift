// Road signs per country, drawn to the real standards and placed by the real rules. [sign]
// Every map picks the sign system of the place it stands for (STYLE below):
//   US (MUTCD 2009, 11th ed. 2023): Glacier Pass (Rockies), Red Rock (Arizona / Utah), Coastal Cliffs (California, Caltrans
//     wood posts), Volcano Island (Hawaii). Horizontal-alignment signs chosen by Table 2C-5 from the speed differential between
//     the posted speed and the curve's advisory speed (ball-bank criteria of 2C.08: 16 deg below 20 mph, 14 deg 25-30, 12 deg
//     35+): Turn W1-1 (advisory 30 mph or less) / Curve W1-2, Reverse Turn / Curve W1-3 / W1-4 (two opposite curves less than
//     600 ft apart), Winding Road W1-5 (three or more), Hairpin W1-11 (135 deg or more), 270-degree Loop W1-15, each with its
//     Advisory Speed plaque W13-1P; advance distance from Table 2C-4 (condition B); Chevrons W1-8 on the outside of the curve
//     spaced by Table 2C-6 (40 / 80 / 120 / 160 ft by advisory speed); sizes from Table 2C-2 (30 in diamond, 18 x 24 in chevron,
//     18 x 18 in plaque); bottom of the warning sign 5 ft over the road edge, plaque 1 ft lower, chevrons 4 ft; right-hand side.
//   AT (StVO 1960 / Vienna convention): Skyreach Valley (white centre dashes: an Austrian valley road). Warning triangles,
//     white field, red border, black bend bar: 2a / 2b curve, 2c / 2d double curve; curves under 240 m apart get one sign for
//     the first with a supplementary plate giving the length of the bendy stretch (StVO 50); Leitwinkel boards (white angle on
//     red, 47 x 70 cm, lower edge 80 cm) on the outside of the bends; round galvanized tube posts.
//   FAA (AC 150/5340-18): Airfield taxiway signs: red mandatory runway-holding signs, black / yellow location signs,
//     yellow / black direction signs, in low frangible box housings beside the taxiway connectors.
//   Harbor Yard: terminal speed-limit signs (R2-1, white) only; a container yard has no curve warnings.
// Faces are one atlas painted here (canvas) and one instanced quad mesh for every sign on the map (alpha-cut shapes, the
// grey aluminium back on the other face, a retro-reflective boost toward the camera at night); posts are one instanced mesh
// per post type (U-channel, perforated square tube, 4x4 timber, round tube), stretched to the ground. Trees and bushes
// standing on a sign or in the driver's sight line to it are taken out (scatter.cull), as for the billboards.
import * as THREE from 'three';
import { atmosInject } from '../run/atmos.js';
import { makeClearance } from './dress_util.js';
import { AIRFIELD } from './dress_airfield.js';

const IN = 0.0254, FT = 0.3048, MPH = 0.44704;

// posted speed (mph for US, km/h for AT) and the post each map's road department uses
export const SIGN_STYLE = {
  heights: { kind: 'US', posted: 45, post: 'uchan', region: 'Rocky Mountain pass' },
  redrock: { kind: 'US', posted: 55, post: 'sqtube', fade: 0.16, region: 'Arizona / Utah' },
  coast: { kind: 'US', posted: 55, post: 'wood', region: 'California (Caltrans)' },
  island: { kind: 'US', posted: 45, post: 'uchan', region: 'Hawaii (HDOT)' },
  valley: { kind: 'AT', posted: 100, post: 'round', region: 'Austria (Tirol)' },
  airfield: { kind: 'FAA', region: 'US airfield' },
  harbor: { kind: 'PORT', post: 'sqtube', region: 'US container terminal' },
};

// ================================================================ the face atlas
const C = { yel: '#f2c21b', blk: '#161616', wht: '#efefea', red: '#c0161d', faaYel: '#f0be1e', faaRed: '#b8121c' };
const FONT_US = '"Roadgeek 2005 Series E", "Highway Gothic", "DIN Alternate", "DIN Condensed", "Arial Narrow", Arial, sans-serif';
const FONT_AT = '"Tern", "DIN Alternate", "DIN 1451", Arial, sans-serif';
const FONT_FAA = '"Helvetica Neue", Helvetica, Arial, sans-serif';

function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fitText(g, txt, x, y, size, maxW, weight = 700, font = FONT_US) {
  g.font = `${weight} ${size}px ${font}`; let w = g.measureText(txt).width;
  if (w > maxW) { g.font = `${weight} ${Math.floor(size * maxW / w)}px ${font}`; }
  g.fillText(txt, x, y);
}
// turtle paths in units of the sign (screen coords, y down): heading 0 = up, positive turns are to the right
function turtle(prog, x = 0, y = 0) {
  const pts = [[x, y]]; let ph = 0;
  const dir = () => [Math.sin(ph), -Math.cos(ph)];
  for (const [op, a, b] of prog) {
    if (op === 'S') { const [dx, dy] = dir(); x += dx * a; y += dy * a; pts.push([x, y]); }
    else if (op === 'T') ph += a * Math.PI / 180;                        // sharp corner
    else if (op === 'A') { const n = Math.max(4, Math.ceil(Math.abs(b) / 6)), da = b * Math.PI / 180 / n, st = Math.abs(a * da); for (let k = 0; k < n; k++) { ph += da / 2; const [dx, dy] = dir(); x += dx * st; y += dy * st; ph += da / 2; pts.push([x, y]); } }
  }
  return { pts, dir: dir() };
}
// a black arrow (or a bare bar) along a turtle path, centred on (cx, cy); unit = px per sign unit
function drawPath(g, prog, { unit, cx, cy, w, head = [0.3, 0.22], join = 'round', box = null, gap = null, color = C.blk, under = C.yel }) {
  const t = turtle(prog), P = t.pts, [dx, dy] = t.dir, end = P[P.length - 1];
  const tip = head ? [end[0] + dx * head[1], end[1] + dy * head[1]] : end;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of [...P, tip]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const ox = (box ? box[0] : 0) - (x0 + x1) / 2, oy = (box ? box[1] : 0) - (y0 + y1) / 2, X = (p) => cx + (p[0] + ox) * unit, Y = (p) => cy + (p[1] + oy) * unit;
  g.lineJoin = join; g.lineCap = 'butt'; g.miterLimit = 10;
  const stroke = (from, to, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(X(P[from]), Y(P[from])); for (let i = from + 1; i <= to; i++) g.lineTo(X(P[i]), Y(P[i])); g.stroke(); };
  if (gap != null) { stroke(0, gap, color, w * unit); stroke(gap, P.length - 1, under, w * unit * 2.1); stroke(gap, P.length - 1, color, w * unit); }   // a crossing: the later part passes over the earlier
  else stroke(0, P.length - 1, color, w * unit);
  if (head) {
    const hw = head[0] / 2, px = -dy, py = dx;
    g.fillStyle = color; g.beginPath(); g.moveTo(X(tip), Y(tip)); g.lineTo(X([end[0] + px * hw, end[1] + py * hw]), Y([end[0] + px * hw, end[1] + py * hw])); g.lineTo(X([end[0] - px * hw, end[1] - py * hw]), Y([end[0] - px * hw, end[1] - py * hw])); g.closePath(); g.fill();
  }
}
// MUTCD symbols (right-hand versions; the left ones are the same faces mirrored), in units of the diamond's side
const US_SYM = {
  turn: { prog: [['S', 0.44], ['T', 90], ['S', 0.24]], join: 'miter' },                                         // W1-1R
  curve: { prog: [['S', 0.3], ['A', 0.3, 52], ['S', 0.05]] },                                                     // W1-2R
  rturn: { prog: [['S', 0.22], ['T', 90], ['S', 0.27], ['T', -90], ['S', 0.2]], join: 'miter' },                // W1-3R
  rcurve: { prog: [['S', 0.14], ['A', 0.22, 58], ['S', 0.04], ['A', 0.22, -58], ['S', 0.08]] },                 // W1-4R
  wind: { prog: [['S', 0.1], ['A', 0.13, 58], ['A', 0.13, -116], ['A', 0.13, 116], ['A', 0.13, -58], ['S', 0.03]], w: 0.105 },   // W1-5R
  hairpin: { prog: [['S', 0.34], ['A', 0.14, 180], ['S', 0.12]] },                                               // W1-11R
  loop: { prog: [['S', 0.28], ['A', 0.15, 270], ['S', 0.34]], gap: true, w: 0.1 },                               // W1-15R
};
function usDiamond(g, W, sym) {
  const S = W / Math.SQRT2, r = S * 1.875 / 30, bw = S * 0.75 / 30, ins = S * 0.5 / 30;
  g.save(); g.translate(W / 2, W / 2); g.rotate(Math.PI / 4);
  rrect(g, -S / 2, -S / 2, S, S, r); g.fillStyle = C.yel; g.fill();
  rrect(g, -S / 2 + ins + bw / 2, -S / 2 + ins + bw / 2, S - 2 * ins - bw, S - 2 * ins - bw, r - ins); g.strokeStyle = C.blk; g.lineWidth = bw; g.stroke();
  g.restore();
  const s = US_SYM[sym], t = turtle(s.prog);
  drawPath(g, s.prog, { unit: S, cx: W / 2, cy: W / 2, w: s.w || 0.118, head: [0.31, 0.2], join: s.join || 'round', gap: s.gap ? t.pts.length - 4 : null });
}
function usRect(g, W, H, bg, fg, rIn = 1.125, bIn = 0.5, scale = W / 18) {
  rrect(g, 0, 0, W, H, rIn * scale); g.fillStyle = bg; g.fill();
  const ins = 0.375 * scale, bw = bIn * scale; rrect(g, ins + bw / 2, ins + bw / 2, W - 2 * ins - bw, H - 2 * ins - bw, (rIn - 0.375) * scale); g.strokeStyle = fg; g.lineWidth = bw; g.stroke();
}
function usChevron(g, W, H) {
  rrect(g, 0, 0, W, H, W * 1.125 / 18); g.fillStyle = C.yel; g.fill();                                         // W1-8: no border on conventional roads
  g.fillStyle = C.blk; g.beginPath();
  for (const [x, y] of [[0.2, 0.1], [0.52, 0.1], [0.84, 0.5], [0.52, 0.9], [0.2, 0.9], [0.52, 0.5]]) g.lineTo(x * W, y * H);
  g.closePath(); g.fill();
}
function atTriangle(g, W, H, sym) {
  const a = W, h = a * Math.sqrt(3) / 2, r = a * 0.06, tri = (k) => { const c = [W / 2, h * 2 / 3], s = (1 - k); const P = [[W / 2, 0], [W, h], [0, h]].map(([x, y]) => [c[0] + (x - c[0]) * s, c[1] + (y - c[1]) * s]); g.beginPath(); for (let i = 0; i < 3; i++) { const p0 = P[(i + 2) % 3], p1 = P[i], p2 = P[(i + 1) % 3]; if (!i) g.moveTo((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2); g.arcTo(p1[0], p1[1], p2[0], p2[1], r * s); } g.closePath(); };
  tri(0); g.fillStyle = C.wht; g.fill();                       // thin white rim outside the red border
  tri(0.035); g.fillStyle = C.red; g.fill();
  tri(0.26); g.fillStyle = C.wht; g.fill();
  const prog = sym === 'double' ? [['S', 0.07], ['A', 0.12, 64], ['A', 0.12, -128], ['A', 0.12, 64], ['S', 0.08]] : [['S', 0.2], ['A', 0.2, 72], ['S', 0.1]];
  drawPath(g, prog, { unit: a, cx: W / 2, cy: h * 0.63, w: 0.08, head: null });
}
function atPlate(g, W, H, txt) {
  g.fillStyle = C.wht; g.fillRect(0, 0, W, H); g.strokeStyle = C.blk; const b = H * 0.05; g.lineWidth = b; g.strokeRect(b * 1.2, b * 1.2, W - b * 2.4, H - b * 2.4);
  g.fillStyle = C.blk; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, txt, W / 2, H * 0.54, H * 0.56, W * 0.84, 700, FONT_AT);
}
function atLeitwinkel(g, W, H) {
  g.fillStyle = C.red; g.fillRect(0, 0, W, H);
  g.fillStyle = C.wht; g.beginPath(); for (const [x, y] of [[0.16, 0.16], [0.5, 0.16], [0.86, 0.5], [0.5, 0.84], [0.16, 0.84], [0.5, 0.5]]) g.lineTo(x * W, y * H); g.closePath(); g.fill();
}
function faaPanel(g, W, H, kind, txt) {
  const bg = kind === 'loc' ? C.blk : kind === 'hold' ? C.faaRed : C.faaYel, fg = kind === 'loc' ? C.faaYel : kind === 'hold' ? '#f4f4f0' : C.blk;
  g.fillStyle = kind === 'hold' ? '#111' : bg; g.fillRect(0, 0, W, H); if (kind === 'hold') { g.fillStyle = bg; g.fillRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1); }
  if (kind === 'loc') { g.strokeStyle = fg; const b = H * 0.04; g.lineWidth = b; g.strokeRect(H * 0.08, H * 0.08, W - H * 0.16, H - H * 0.16); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let tx = txt;
  if (kind === 'dir') { tx = txt.replace('<', '').trim(); const ax = H * 0.42, ay = H / 2, L = H * 0.5; g.beginPath(); g.moveTo(ax - L / 2, ay); g.lineTo(ax - L / 2 + L * 0.42, ay - L * 0.38); g.lineTo(ax - L / 2 + L * 0.42, ay - L * 0.13); g.lineTo(ax + L / 2, ay - L * 0.13); g.lineTo(ax + L / 2, ay + L * 0.13); g.lineTo(ax - L / 2 + L * 0.42, ay + L * 0.13); g.lineTo(ax - L / 2 + L * 0.42, ay + L * 0.38); g.closePath(); g.fill(); fitText(g, tx, (W + H * 0.75) / 2, H * 0.53, H * 0.62, W - H * 1.0, 700, FONT_FAA); return; }
  fitText(g, tx, W / 2, H * 0.53, H * 0.62, W * 0.86, 700, FONT_FAA);
}
// seeded wear: dust toward the foot, rain streaks, fine speckle and a few dings; sheeting stays mostly clean
function weather(g, W, H, seed) {
  let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  g.save(); g.globalCompositeOperation = 'source-atop';
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(70,62,48,0.07)'); gr.addColorStop(0.55, 'rgba(70,62,48,0.0)'); gr.addColorStop(1, 'rgba(60,52,40,0.13)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) { const x = rnd() * W, w = 1 + rnd() * W * 0.012, y = rnd() * H * 0.3; g.fillStyle = `rgba(55,50,40,${0.03 + rnd() * 0.05})`; g.fillRect(x, y, w, H * (0.3 + rnd() * 0.7)); }
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < 0.3 ? '255,255,255' : '30,26,20'},${0.04 + rnd() * 0.1})`; const r = 0.4 + rnd() * 1.4; g.fillRect(rnd() * W, rnd() * H, r, r); }
  for (let i = 0; i < 3; i++) { g.strokeStyle = `rgba(40,36,30,${0.08 + rnd() * 0.08})`; g.lineWidth = 0.8; g.beginPath(); const x = rnd() * W, y = rnd() * H; g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * W * 0.2, y + (rnd() - 0.5) * H * 0.1); g.stroke(); }
  g.restore();
}

// cell list per sign system: name, shape size in metres (w, h), px per metre, painter
function cellsFor(kind) {
  const L = [], add = (name, w, h, dens, draw) => L.push({ name, w, h, dens, draw });
  if (kind === 'US') {
    const D = 30 * IN * Math.SQRT2;
    for (const k of Object.keys(US_SYM)) add('us_' + k, D, D, 430, (g, W) => usDiamond(g, W, k));
    add('us_chev', 18 * IN, 24 * IN, 430, (g, W, H) => usChevron(g, W, H));
    for (let v = 10; v <= 55; v += 5) add('us_adv' + v, 18 * IN, 18 * IN, 430, (g, W, H) => { usRect(g, W, H, C.yel, C.blk); g.fillStyle = C.blk; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, String(v), W / 2, H * 0.4, H * 0.5, W * 0.74, 700); fitText(g, 'MPH', W / 2, H * 0.78, H * 0.21, W * 0.6, 700); });
    for (const n of [1, 2]) add('us_next' + n, 24 * IN, 18 * IN, 430, (g, W, H) => { usRect(g, W, H, C.yel, C.blk, 1.125, 0.5, W / 24); g.fillStyle = C.blk; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'NEXT', W / 2, H * 0.32, H * 0.28, W * 0.8, 700); fitText(g, n + (n === 1 ? ' MILE' : ' MILES'), W / 2, H * 0.7, H * 0.28, W * 0.84, 700); });
  }
  if (kind === 'PORT') {
    for (const v of [10, 15]) add('us_limit' + v, 24 * IN, 30 * IN, 400, (g, W, H) => { usRect(g, W, H, C.wht, C.blk, 1.5, 0.625, W / 24); g.fillStyle = C.blk; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'SPEED', W / 2, H * 0.2, H * 0.15, W * 0.74, 700); fitText(g, 'LIMIT', W / 2, H * 0.37, H * 0.15, W * 0.74, 700); fitText(g, String(v), W / 2, H * 0.7, H * 0.38, W * 0.78, 700); });
  }
  if (kind === 'AT') {
    const a = 0.9;
    add('at_curve', a, a * Math.sqrt(3) / 2, 430, (g, W, H) => atTriangle(g, W, H, 'curve'));
    add('at_double', a, a * Math.sqrt(3) / 2, 430, (g, W, H) => atTriangle(g, W, H, 'double'));
    for (const d of ['500 m', '800 m', '1 km', '1,5 km', '2 km', '2,5 km', '3 km']) add('at_zt_' + d, 0.6, 0.25, 430, (g, W, H) => atPlate(g, W, H, d));
    add('at_lw', 0.47, 0.7, 430, (g, W, H) => atLeitwinkel(g, W, H));
  }
  if (kind === 'FAA') {
    const H = 24 * IN;
    add('faa_hold', 1.5, H, 320, (g, W, h) => faaPanel(g, W, h, 'hold', '09-27'));
    for (const n of [1, 2, 3]) { add('faa_locA' + n, 0.9, H, 320, (g, W, h) => faaPanel(g, W, h, 'loc', 'A' + n)); add('faa_dirA' + n, 1.15, H, 320, (g, W, h) => faaPanel(g, W, h, 'dir', '< A' + n)); }
    add('faa_locA', 0.62, H, 320, (g, W, h) => faaPanel(g, W, h, 'loc', 'A'));
  }
  return L;
}
const ATLAS = new Map();   // kind|fade -> { tex, cells }
function atlasFor(kind, fade = 0) {
  const key = kind + '|' + fade; if (ATLAS.has(key)) return ATLAS.get(key);
  const list = cellsFor(kind), PAD = 10, Wc = 2048;
  for (const c of list) { c.pw = Math.round(c.w * c.dens); c.ph = Math.round(c.h * c.dens); c.cw = c.pw + 2 * PAD; c.ch = c.ph + 2 * PAD; }
  const order = list.slice().sort((a, b) => b.ch - a.ch);
  let x = 0, y = 0, row = 0;
  for (const c of order) { if (x + c.cw > Wc) { x = 0; y += row; row = 0; } c.x = x; c.y = y; x += c.cw; row = Math.max(row, c.ch); }
  const Hc = Math.min(4096, 2 ** Math.ceil(Math.log2(y + row)));
  const cv = document.createElement('canvas'); cv.width = Wc; cv.height = Hc; const g = cv.getContext('2d');
  const cells = {};
  list.forEach((c, i) => {
    g.save(); g.translate(c.x + PAD, c.y + PAD); g.beginPath(); g.rect(-PAD, -PAD, c.cw, c.ch); g.clip();
    c.draw(g, c.pw, c.ph); weather(g, c.pw, c.ph, i + 3);
    if (fade) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(250,246,232,${fade})`; g.fillRect(0, 0, c.pw, c.ph); }   // desert sun: sheeting bleached toward white
    g.restore();
    // uv rect of the whole cell (padding included) and the quad scale that keeps the shape at its real size
    cells[c.name] = { u: c.x / Wc, v: 1 - (c.y + c.ch) / Hc, du: c.cw / Wc, dv: c.ch / Hc, w: c.w, h: c.h, kx: c.cw / c.pw, ky: c.ch / c.ph };
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const out = { tex, cells }; ATLAS.set(key, out); return out;
}

// ================================================================ materials
const UV_VERT = ['#include <common>', '#include <common>\nattribute vec4 aUv;'];
const UV_SET = ['#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = aUv.xy + uv * aUv.zw;\n#endif'];
function faceMaterial(tex, retro) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.42, metalness: 0, envMapIntensity: 0.6 });
  m.name = 'sign:face'; m.userData.retro = retro;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRetro = retro; sh.uniforms.uBack = { value: new THREE.Color(0x8a8d90) };
    sh.vertexShader = sh.vertexShader.replace(...UV_VERT).replace(...UV_SET);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRetro;\nuniform vec3 uBack;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = uBack * (0.85 + 0.15 * vColor.r);')   // the aluminium back (no sheeting)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (!gl_FrontFacing) { metalnessFactor = 0.55; roughnessFactor = 0.5; }')
      // retro-reflective sheeting: light from a source next to the eye (headlights) comes straight back; brightest face-on, near
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (gl_FrontFacing) { float rr = max(dot(normal, normalize(vViewPosition)), 0.0); totalEmissiveRadiance += diffuseColor.rgb * uRetro * rr * rr * min(1.0, 2500.0 / max(dot(vViewPosition, vViewPosition), 1.0)); }');
    atmosInject(sh);
  };
  m.customProgramCacheKey = () => 'sign-face';
  const d = new THREE.MeshDepthMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  d.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace(...UV_VERT).replace(...UV_SET); };
  d.customProgramCacheKey = () => 'sign-face-depth';
  return { m, d };
}
// posts: galvanized steel (spangle mottling, punched holes along the faces), weathered timber, round tube
const POST = {
  uchan: { prof: 'u', w: 3.5 * IN, d: 1.4 * IN, t: 0.2 * IN, color: 0x9a9d9e, metal: 0.75, rough: 0.42, holes: { r: 0.1875 * IN, pitch: 1 * IN, faces: 'web' } },
  sqtube: { prof: 'sq', w: 2 * IN, d: 2 * IN, color: 0xa2a5a6, metal: 0.75, rough: 0.4, holes: { r: 0.21875 * IN, pitch: 1 * IN, faces: 'all' } },
  wood: { prof: 'sq', w: 3.5 * IN, d: 3.5 * IN, color: 0x8c7e6c, metal: 0, rough: 0.88, wood: true },
  round: { prof: 'round', w: 0.06, d: 0.06, color: 0x9ea2a4, metal: 0.7, rough: 0.38 },
  leg: { prof: 'round', w: 0.05, d: 0.05, color: 0x8e9294, metal: 0.6, rough: 0.45 },
};
function postGeometry(p) {
  // a prism of height 1 (y 0..1) from the profile, uv.x = metres round the perimeter (starting at the front face), uv.y = y
  let prof;
  if (p.prof === 'round') { prof = []; for (let k = 0; k < 14; k++) { const a = Math.PI / 2 - k / 14 * Math.PI * 2; prof.push([Math.cos(a) * p.w / 2, Math.sin(a) * p.w / 2]); } }
  else if (p.prof === 'sq') { const a = p.w / 2, b = p.d / 2; prof = [[-a, b], [a, b], [a, -b], [-a, -b]]; }
  else { const a = p.w / 2, b = p.d / 2, t = p.t; prof = [[-a, b], [a, b], [a, -b], [a - t, -b], [a - t, b - t], [-a + t, b - t], [-a + t, -b], [-a, -b]]; }
  let area = 0; for (let i = 0; i < prof.length; i++) { const a = prof[i], b = prof[(i + 1) % prof.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1, pos = [], nrm = [], uv = [], idx = []; let per = 0;
  const push = (v, n, u, w) => { pos.push(...v); nrm.push(...n); uv.push(u, w); return pos.length / 3 - 1; };
  for (let i = 0; i < prof.length; i++) {
    const a = prof[i], b = prof[(i + 1) % prof.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    const no = [sg * dz / len, -sg * dx / len];                                            // outward
    const na = p.prof === 'round' ? [a[0] / Math.hypot(...a), a[1] / Math.hypot(...a)] : no, nb = p.prof === 'round' ? [b[0] / Math.hypot(...b), b[1] / Math.hypot(...b)] : no;
    const i0 = push([a[0], 0, a[1]], [na[0], 0, na[1]], per, 0), i1 = push([b[0], 0, b[1]], [nb[0], 0, nb[1]], per + len, 0), i2 = push([b[0], 1, b[1]], [nb[0], 0, nb[1]], per + len, 1), i3 = push([a[0], 1, a[1]], [na[0], 0, na[1]], per, 1);
    // triangle (i0, i1, i2) faces (-dz, dx): keep it when that is outward, else wind the other way
    if (-dz * no[0] + dx * no[1] > 0) idx.push(i0, i1, i2, i0, i2, i3); else idx.push(i0, i2, i1, i0, i3, i2);
    per += len;
  }
  const c0 = push([0, 1, 0], [0, 1, 0], 0, 1), ring = prof.map((q) => push([q[0], 1, q[1]], [0, 1, 0], 0, 1));
  for (let i = 0; i < prof.length; i++) { const a = prof[i], b = prof[(i + 1) % prof.length], up = a[1] * b[0] - a[0] * b[1]; if (up > 0) idx.push(c0, ring[i], ring[(i + 1) % prof.length]); else idx.push(c0, ring[(i + 1) % prof.length], ring[i]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
function postMaterial(p) {
  const m = new THREE.MeshStandardMaterial({ color: p.color, metalness: p.metal, roughness: p.rough });
  m.name = 'sign:post';
  const H = p.holes;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPost;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vPost = vec2(uv.x, uv.y * length(instanceMatrix[1].xyz));');   // metres up the post
    let body = `
      float sp = fract(sin(dot(floor(vec2(vPost.x * 90.0, vPost.y * 40.0)), vec2(12.9898, 78.233))) * 43758.5453);
      diffuseColor.rgb *= 0.9 + 0.12 * sp;                                              // galvanizing spangle / grain
      diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 0.35, vPost.y));             // soil splash at the foot
    `;
    if (H) body += `
      float fw = ${(H.faces === 'web' ? POST.uchan.w : p.w).toFixed(4)};
      float fi = floor(vPost.x / fw); float cx = (fi + 0.5) * fw;
      float hole = (${H.faces === 'web' ? 'fi < 0.5' : 'fi < 3.5'} ? 1.0 : 0.0) * (1.0 - smoothstep(${(H.r * 0.8).toFixed(5)}, ${H.r.toFixed(5)}, length(vec2(vPost.x - cx, (fract(vPost.y / ${H.pitch.toFixed(4)}) - 0.5) * ${H.pitch.toFixed(4)}))));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025), hole);
    `;
    if (p.wood) body += `
      float gr = sin(vPost.x * 420.0 + sin(vPost.y * 3.1 + vPost.x * 60.0) * 2.4) * 0.5 + 0.5;
      diffuseColor.rgb *= 0.82 + 0.22 * gr;                                             // weathered grain, silvered timber
    `;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPost;').replace('#include <color_fragment>', '#include <color_fragment>\n' + body);
    atmosInject(sh);
  };
  m.customProgramCacheKey = () => 'sign-post-' + (p.prof + (H ? H.faces : '') + (p.wood ? 'w' : ''));
  return m;
}

// ================================================================ the batch: faces and posts to instance
class SignBatch {
  constructor(kind, fade = 0) { this.kind = kind; this.A = atlasFor(kind, fade); this.faces = []; this.posts = {}; this.boxes = []; this.spots = []; this.list = []; this.counts = {}; }
  face(name, x, y, z, yaw, mirror = false, tint = 1) {
    const c = this.A.cells[name]; if (!c) return; this.counts[name] = (this.counts[name] || 0) + 1;
    this.faces.push([x, y, z, yaw, c.w * c.kx, c.h * c.ky, mirror ? c.u + c.du : c.u, c.v, mirror ? -c.du : c.du, c.dv, tint]);
  }
  post(type, x, y0, z, yaw, len) { (this.posts[type] || (this.posts[type] = [])).push([x, y0, z, yaw, Math.max(0.2, len)]); }
  box(x, y, z, yaw, sx, sy, sz) { this.boxes.push([x, y, z, yaw, sx, sy, sz]); }
  // A sign assembly on one post: items bottom-up [{ name, h, mirror }], their lower edges `bottom[i]` m over `roadY`.
  stack(post, x, gy, z, roadY, yaw, items, tint = 1) {
    const P = POST[post], fwd = (P ? P.d / 2 : 0.03) + 0.004, fx = Math.sin(yaw) * fwd, fz = Math.cos(yaw) * fwd;
    let top = -Infinity;   // [gapE] was 0: on a road below sea level (the coast's switchback, ~-12 m) every post ran up to y = 0
    for (const it of items) { const c = this.A.cells[it.name]; if (!c) continue; const yc = roadY + it.bottom + c.h / 2; this.face(it.name, x + fx, yc, z + fz, yaw, it.mirror, tint); top = Math.max(top, roadY + it.bottom + c.h * (it.postTop ?? 0.82)); }
    if (!Number.isFinite(top)) return;
    this.post(post, x, gy - 0.35, z, yaw, top - (gy - 0.35));
    this.spots.push({ x, z }); this.list.push({ x, y: top, z, names: items.map((i) => i.name) });
  }
  // [sign] posts bend when hit (handled by the collision pass): every mesh and solid here is flagged breakaway; posts' userData.posts = [x, y0, z, yaw, length]
  build(level, retro) {
    const root = new THREE.Group(); root.name = 'signs'; root.userData.breakaway = true; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    let draws = 0, tris = 0;
    if (this.faces.length) {
      const n = this.faces.length, g = new THREE.PlaneGeometry(1, 1), aUv = new Float32Array(n * 4);
      const { m, d } = faceMaterial(this.A.tex, retro), im = new THREE.InstancedMesh(g, m, n);
      this.faces.forEach((f, i) => { M.compose(V.set(f[0], f[1], f[2]), Q.setFromAxisAngle(UP, f[3]), S.set(f[4], f[5], 1)); im.setMatrixAt(i, M); aUv.set([f[6], f[7], f[8], f[9]], i * 4); im.setColorAt(i, col.setRGB(f[10], f[10], f[10])); });
      g.setAttribute('aUv', new THREE.InstancedBufferAttribute(aUv, 4));
      im.customDepthMaterial = d; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'signs:faces'; im.userData.breakaway = true; root.add(im); draws++; tris += n * 2;
    }
    for (const [type, list] of Object.entries(this.posts)) {
      const P = POST[type], g = postGeometry(P), im = new THREE.InstancedMesh(g, postMaterial(P), list.length);
      list.forEach((p, i) => { M.compose(V.set(p[0], p[1], p[2]), Q.setFromAxisAngle(UP, p[3]), S.set(1, p[4], 1)); im.setMatrixAt(i, M); });
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'signs:post:' + type; im.userData.breakaway = true; im.userData.posts = list; root.add(im); draws++; tris += list.length * g.index.count / 3;
    }
    if (this.boxes.length) {   // FAA sign housings
      const g = new THREE.BoxGeometry(1, 1, 1), im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.6, metalness: 0.3 }), this.boxes.length);
      this.boxes.forEach((b, i) => { M.compose(V.set(b[0], b[1], b[2]), Q.setFromAxisAngle(UP, b[3]), S.set(b[4], b[5], b[6])); im.setMatrixAt(i, M); });
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'signs:housing'; im.userData.breakaway = true; root.add(im); draws++; tris += this.boxes.length * 12;
    }
    level.root.add(root);
    return { draws, tris };
  }
}

// ================================================================ MUTCD rules
const BBI = (v) => Math.tan((v <= 20 ? 16 : v <= 30 ? 14 : 12) * Math.PI / 180);
/** advisory speed (mph, multiple of 5) for a curve of radius R m with superelevation e: the fastest speed whose side friction stays under the ball-bank criterion */
export function advisoryMph(R, e = 0.04) {
  const Rft = R / FT; let best = 10;
  for (let v = 10; v <= 60; v += 5) { const f = (v * v) / (15 * Rft) - e; if (f <= BBI(v)) best = v; }   // V^2 = 15 R (e + f), mph / ft; f = tan(ball-bank angle)
  return best;
}
// Table 2C-4, condition B (ft): rows posted speed 20..75, columns advisory 10, 20, 30, 40, 50, 60, 70; null = N/A (engineering judgment)
const T2C4 = {
  40: [100, 100, null], 45: [125, 100, 100, null], 50: [200, 175, 125, 100], 55: [275, 225, 200, 125, null],
  60: [350, 325, 275, 200, 100], 65: [450, 400, 350, 275, 200, 100], 70: [525, 500, 450, 375, 275, 150],
};
export function advanceFt(posted, adv) {
  const row = T2C4[Math.min(70, Math.max(40, Math.round(posted / 5) * 5))]; if (!row) return 100;
  const col = Math.min(row.length - 1, Math.max(0, Math.floor(adv / 10) - 1)), v = row[col];
  return v == null ? 100 : v;
}
// Table 2C-6: chevron spacing (ft) by advisory speed
export const chevronFt = (adv) => (adv <= 15 ? 40 : adv <= 30 ? 80 : adv <= 45 ? 120 : adv <= 60 ? 160 : 200);

// ================================================================ placement
export async function dressSigns(level, opts = {}) {
  const def = level.def, id = def.id, ST = SIGN_STYLE[id]; if (!ST) return null;
  const tr = level.track, road = level.road, terrain = level.terrain, ds = tr.ds;
  const railOff = def.road.railOffset ?? 1.2, railT = (s) => tr.val('rw', s) + railOff;
  const clearance = opts.clearance || level.natClearance || makeClearance(tr);
  const loop = !!tr.loop, LAP = tr.s1 - tr.s0, wrap = (s) => (loop ? tr.s0 + ((((s - tr.s0) % LAP) + LAP) % LAP) : s);
  const P = (s, t) => { const w = wrap(s), h = tr.heading(w); return { x: tr.x(w) - Math.cos(h) * t, z: tr.z(w) + Math.sin(h) * t, h, y: tr.y(w) }; };
  const ground = (x, z, y) => (terrain ? terrain.height(x, z) : y);
  const tagged = (s, pad = 10) => (tr.tags || []).some((g) => (g.tag === 'bridge' || g.tag === 'tunnel' || g.tag === 'jetty') && s > g.s0 - pad && s < g.s1 + pad);
  const B = new SignBatch(ST.kind, ST.fade || 0);
  const used = [];
  const free = (s, side, gap) => !used.some((u) => u.side === side && Math.abs(u.s - s) < gap);
  const sMin = loop ? -1e9 : road.sStart - 40, sMax = loop ? 1e9 : road.sFinish + 40;
  const faceTo = (x, z, sTo, tTo) => { const q = P(sTo, tTo); return Math.atan2(q.x - x, q.z - z) + 0.05; };   // a few degrees off square (glare)
  // a foot behind the barrier on firm ground: the first offset that has clearance from every leg and ground within reach of the road
  // where the ground falls away behind the barrier the sign is bolted to the guardrail post line instead (offs ending in the rail offset)
  const posts = level.softPosts || [], rail = def.road.barrier === 'guardrail';
  const foot = (s, side, offs, lo = 3.2, hi = 1.6) => {
    if (s < sMin || s > sMax || tagged(s)) return null;
    if (def.signKeepOut && def.signKeepOut(s, side, tr)) return null;   // [gapE] a map's own keep-outs (the coast's vista turnouts)
    for (const o of offs) {
      const t = side * (railT(s) + o), p = P(s, t), need = railOff + o - 0.25;
      if (clearance(p.x, p.z, need + 16) < need) continue;
      if (posts.some((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 4)) continue;   // not straight behind a delineator / snow pole
      const g = ground(p.x, p.z, p.y), dy = g - p.y; if (dy < -lo || dy > hi) { if (dy < -lo && o === offs[offs.length - 1] && rail) return railFoot(s, side); continue; }
      return { x: p.x, z: p.z, g, y: p.y, s };
    }
    return null;
  };
  // [gapE] bolted to the back of a guardrail post (the rail's posts stand every 2 samples, 0.2 m out from the rail line, and
  // reach the ground: road.js): the sign's post overlaps the rail post down to its foot instead of standing on air (it hung
  // 3-9 m over the bluff with its foot at road level before)
  const railFoot = (s, side) => {
    const st = 2 * ds, ss = Math.round(s / st) * st, t = side * (railT(ss) + 0.33), p = P(ss, t), g = ground(p.x, p.z, p.y);
    return { x: p.x, z: p.z, g: g > p.y - 3.2 ? Math.min(g, p.y) : p.y - 0.55, y: p.y, s: ss, rail: true };
  };
  const stats = { warn: 0, plaques: 0, chevrons: 0, reverseSide: 0 };

  if (ST.kind === 'US' || ST.kind === 'AT') {
    const cs = (road.corners || []).slice().sort((a, b) => a.sApex - b.sApex).map((c) => {
      const sA = c.i0 * ds, sB = c.i1 * ds, R = Math.max(8, c.radius);
      const adv = ST.kind === 'US' ? Math.min(advisoryMph(R), ST.posted) : 0;
      const diff = ST.kind === 'US' ? ST.posted - adv : 0;
      const need = ST.kind === 'US' ? diff >= 5 || c.angle > 2.36 : R < 110 || (R < 160 && c.angle > 1.2);
      return { ...c, sA, sB, R, adv, diff, need };
    }).filter((c) => c.need);
    // groups: consecutive curves closer than 600 ft (US, 2C.07) / 240 m (AT, StVO 50)
    const gapMax = ST.kind === 'US' ? 600 * FT : 240, groups = [];
    for (const c of cs) { const g = groups[groups.length - 1]; if (g && c.sA - g[g.length - 1].sB < gapMax) g.push(c); else groups.push([c]); }
    // a warning sign (with its plaque) on the right, `dist` m before the curve's start, never inside the previous curve
    const advance = (c, prevEnd, items, dist) => {
      let s = c.sA - dist; if (s < prevEnd + 8) s = prevEnd + 8; if (c.sA - s < 14) return false;
      for (const d of [0, -6, 6, -12, 12, -20]) {
        const ss = s + d; if (c.sA - ss < 12 || ss < prevEnd + 4 || !free(ss, 1, 14)) continue;
        const f = foot(ss, 1, ST.kind === 'AT' ? [0.6, 0.3, 1.2, 0.45] : [0.9, 0.5, 1.6, 0.45]); if (!f) continue;
        B.stack(ST.post, f.x, f.g, f.z, f.y, faceTo(f.x, f.z, ss - 70, 1.8), items, 0.93 + 0.07 * Math.sin(ss));
        used.push({ s: ss, side: 1 }); level.solids.push({ x: f.x, z: f.z, r: 0.08, breakaway: true, sign: true }); stats.warn++; return true;
      }
      return false;
    };
    // the same warning for traffic the other way: past the curve's end on our left, facing back down the road (we see its back)
    const reverse = (c, nextStart, items) => {
      let s = c.sB + Math.min(60, Math.max(20, (nextStart - c.sB) * 0.5)); if (s > nextStart - 6) return false;
      for (const d of [0, 8, -6]) { const ss = s + d; if (!free(ss, -1, 14)) continue; const f = foot(ss, -1, ST.kind === 'AT' ? [0.6, 0.3, 1.2, 0.45] : [0.9, 0.5, 1.6, 0.45]); if (!f) continue;
        B.stack(ST.post, f.x, f.g, f.z, f.y, faceTo(f.x, f.z, ss + 70, -1.8), items, 0.93); used.push({ s: ss, side: -1 }); level.solids.push({ x: f.x, z: f.z, r: 0.08, breakaway: true, sign: true }); stats.reverseSide++; return true; }
      return false;
    };
    const bottomW = ST.kind === 'US' ? 5 * FT : 1.8, bottomP = 4 * FT + 0.03;
    if (ST.kind === 'US') {
      const nm = (c) => (c.angle > 4.0 ? 'us_loop' : c.angle > 2.36 ? 'us_hairpin' : c.adv <= 30 ? 'us_turn' : 'us_curve');
      const withPlaque = (name, mirror, adv) => [{ name: 'us_adv' + adv, bottom: bottomP, mirror: false, postTop: 1 }, { name, bottom: bottomP + 18 * IN + 0.05, mirror, postTop: 0.55 }];
      for (let gi = 0; gi < groups.length; gi++) {
        const G = groups[gi], prevEnd = gi ? groups[gi - 1][groups[gi - 1].length - 1].sB : -1e9, nextStart = gi + 1 < groups.length ? groups[gi + 1][0].sA : 1e9;
        const dist = (c) => advanceFt(ST.posted, c.adv) * FT;
        if (G.length >= 3) {                                                     // Winding Road ahead of the series, NEXT X MILES when it runs on
          const miles = (G[G.length - 1].sB - G[0].sA) / 1609, lowest = Math.min(...G.map((c) => c.adv));
          const plate = miles > 0.75 ? { name: 'us_next' + (miles > 1.5 ? 2 : 1), bottom: bottomP, postTop: 1 } : { name: 'us_adv' + lowest, bottom: bottomP, postTop: 1 };
          advance(G[0], prevEnd, [plate, { name: 'us_wind', bottom: bottomP + 18 * IN + 0.05, mirror: G[0].dir === 'L', postTop: 0.55 }], Math.max(dist(G[0]), 60));
          for (let i = 0; i < G.length; i++) { const c = G[i]; if (c.diff >= 15 || c.angle > 2.36) { if (i === 0) continue; advance(c, G[i - 1].sB, withPlaque(nm(c), c.dir === 'L', c.adv), dist(c)); stats.plaques++; } }
        } else if (G.length === 2 && G[0].dir !== G[1].dir) {                     // Reverse Turn / Reverse Curve
          const adv = Math.min(G[0].adv, G[1].adv);
          advance(G[0], prevEnd, withPlaque(adv <= 30 ? 'us_rturn' : 'us_rcurve', G[0].dir === 'L', adv), dist(G[0])); stats.plaques++;
          if (G[1].angle > 2.36) advance(G[1], G[0].sB, withPlaque('us_hairpin', G[1].dir === 'L', G[1].adv), dist(G[1]));
        } else for (let i = 0; i < G.length; i++) { const c = G[i]; advance(c, i ? G[i - 1].sB : prevEnd, withPlaque(nm(c), c.dir === 'L', c.adv), dist(c)); stats.plaques++; }
        // the other direction: each curve's own sign as that traffic meets it (mirrored: their right is our left)
        for (let i = G.length - 1; i >= 0; i--) { const c = G[i]; if (c.diff < 10 && c.angle < 2.36) continue; reverse(c, i + 1 < G.length ? G[i + 1].sA : nextStart, withPlaque(nm(c), c.dir !== 'L', c.adv)); }
      }
      // chevrons along the outside (Table 2C-5: recommended from 10 mph under the limit, required from 15)
      for (const c of cs) {
        if (c.diff < 10 && c.angle < 2.36) continue;
        const out = c.dir === 'L' ? 1 : -1, sp = chevronFt(c.adv) * FT, len = c.sB - c.sA;
        let n = Math.max(3, Math.floor(len / sp) + 1), step = len / Math.max(1, n - 1);
        if (n === 3 && len < sp * 2) step = len / 2;
        for (let k = 0; k < n; k++) {
          const s = c.sA + k * step; if (!free(s, out, 6)) continue;
          let f = null; for (const dd of [0, 2.5, -2.5]) if ((f = foot(s + dd, out, [0.8, 0.5, 1.3, 0.45], 3.6, 1.8))) break; if (!f) { stats.miss = (stats.miss || 0) + 1; continue; }
          B.stack(ST.post, f.x, f.g, f.z, f.y, faceTo(f.x, f.z, s - Math.min(40, Math.max(16, c.R * 0.8)), 1.8), [{ name: 'us_chev', bottom: 4 * FT + 0.02, mirror: c.dir === 'L', postTop: 0.9 }], 0.92 + 0.08 * Math.sin(s * 3.1));
          used.push({ s, side: out }); level.solids.push({ x: f.x, z: f.z, r: 0.06, breakaway: true, sign: true }); stats.chevrons++;
        }
      }
    } else {
      // Austria: one triangle per curve or bendy stretch, the plate with its length, and Leitwinkel on the sharp ones
      const ZT = ['500 m', '800 m', '1 km', '1,5 km', '2 km', '2,5 km', '3 km'], ZTm = [500, 800, 1000, 1500, 2000, 2500, 3000];
      const plateFor = (m) => { let k = 0; for (let i = 0; i < ZTm.length; i++) if (Math.abs(ZTm[i] - m) < Math.abs(ZTm[k] - m)) k = i; return 'at_zt_' + ZT[k]; };
      const tri = (name, mirror, plate) => (plate ? [{ name: plate, bottom: bottomW - 0.3, postTop: 1 }, { name, bottom: bottomW, mirror, postTop: 0.9 }] : [{ name, bottom: bottomW, mirror, postTop: 0.9 }]);
      for (let gi = 0; gi < groups.length; gi++) {
        const G = groups[gi], prevEnd = gi ? groups[gi - 1][groups[gi - 1].length - 1].sB : -1e9, nextStart = gi + 1 < groups.length ? groups[gi + 1][0].sA : 1e9;
        if (G.length >= 3) {
          advance(G[0], prevEnd, tri('at_double', G[0].dir === 'L', plateFor(G[G.length - 1].sB - G[0].sA)), 150);
          for (let i = 1; i < G.length; i++) { const c = G[i]; if (c.R < 75 || c.angle > 1.75) advance(c, G[i - 1].sB, tri('at_curve', c.dir === 'L'), 80); }   // the sharp ones inside it again
        } else if (G.length === 2 && G[0].dir !== G[1].dir) advance(G[0], prevEnd, tri('at_double', G[0].dir === 'L'), 150);
        else for (let i = 0; i < G.length; i++) advance(G[i], i ? G[i - 1].sB : prevEnd, tri('at_curve', G[i].dir === 'L'), 150);
        for (let i = G.length - 1; i >= 0; i--) { const c = G[i]; if (c.R < 90 || c.angle > 1.5) reverse(c, i + 1 < G.length ? G[i + 1].sA : nextStart, tri('at_curve', c.dir !== 'L')); }
      }
      for (const c of cs) {
        if (!(c.R < 100 || c.angle > 1.4)) continue;
        const out = c.dir === 'L' ? 1 : -1, len = c.sB - c.sA, sp = Math.min(30, Math.max(12, c.R * 0.3)), n = Math.max(3, Math.floor(len / sp) + 1), step = len / Math.max(1, n - 1);
        for (let k = 0; k < n; k++) {
          const s = c.sA + k * step; if (!free(s, out, 6)) continue;
          let f = null; for (const dd of [0, 2.5, -2.5]) if ((f = foot(s + dd, out, [0.6, 0.35, 1.1, 0.45], 3.6, 1.8))) break; if (!f) { stats.miss = (stats.miss || 0) + 1; continue; }
          B.stack(ST.post, f.x, f.g, f.z, f.y, faceTo(f.x, f.z, s - Math.min(40, Math.max(16, c.R * 0.8)), 1.8), [{ name: 'at_lw', bottom: 0.8, mirror: c.dir === 'L', postTop: 0.92 }], 0.93 + 0.07 * Math.sin(s * 2.3));
          used.push({ s, side: out }); level.solids.push({ x: f.x, z: f.z, r: 0.05, breakaway: true, sign: true }); stats.chevrons++;
        }
      }
    }
  } else if (ST.kind === 'FAA') {
    // three connectors A1..A3 from the taxiway (t = 52) to the runway; a holding-position array at the hold line on the pilot's
    // left heading for the runway, a location / direction array on the taxiway before each turn-off
    const F = AIRFIELD;
    const a = tr.s0 + 40, b = tr.s1 - 40, conn = [a + 60, (a + b) / 2, b - 60];
    const H = 24 * IN, legs = 0.26, panel = (s, t, yaw, names) => {
      const p = P(s, t), y = p.y; const cells = names.map((n) => B.A.cells[n]); const W = cells.reduce((w, c) => w + c.w, 0) + 0.06;
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      B.box(p.x, y + legs + H / 2, p.z, yaw, W, H + 0.08, 0.2);
      let off = -W / 2 + 0.03; for (const [i, c] of cells.entries()) { const cx = off + c.w / 2; B.face(names[i], p.x + rx * cx + fx * 0.102, y + legs + H / 2, p.z + rz * cx + fz * 0.102, yaw); off += c.w; }
      for (const lx of [-W / 2 + 0.15, W / 2 - 0.15]) B.post('leg', p.x + rx * lx, y - 0.05, p.z + rz * lx, yaw, legs + 0.08);
      level.solids.push({ x: p.x, z: p.z, hx: W / 2, hz: 0.12, yaw, breakaway: true, sign: true }); B.spots.push({ x: p.x, z: p.z }); stats.warn++;
    };
    conn.forEach((s, i) => {
      const n = i + 1, hold = F.runway + 16;                                       // hold line ~ 38 m from the runway centre line
      const pHold = P(s - 9, hold), yawH = Math.atan2(P(s, F.taxi).x - pHold.x, P(s, F.taxi).z - pHold.z);   // faces a pilot coming from the taxiway
      panel(s - 9, hold, yawH, ['faa_locA' + n, 'faa_hold']);   // the location sign outboard of the holding-position sign
      const pD = P(s - 40, F.taxi - 9), yawD = Math.atan2(P(s - 120, F.taxi).x - pD.x, P(s - 120, F.taxi).z - pD.z);
      panel(s - 40, F.taxi - 9, yawD, ['faa_dirA' + n, 'faa_locA']);   // a turn to the left: its direction sign left of the location sign
    });
  } else if (ST.kind === 'PORT') {
    // terminal speed limit (R2-1) at the gate, right-hand side, where the edge is solid ground (inside the yard the stacks line the
    // road edge, so nothing further in)
    for (let s = road.sStart + 30; s < road.sStart + 31; s += 380) {
      for (const d of [0, 20, 40, -20]) {
        const ss = s + d, p = P(ss, tr.val('rw', ss) + railOff + 1.4), g = ground(p.x, p.z, p.y);
        if (Math.abs(g - p.y) > 0.6 || clearance(p.x, p.z, 20) < railOff + 1) continue;
        if (level.solids.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < (o.hx ? Math.max(o.hx, o.hz) + 1.5 : (o.r || 0) + 1.5))) continue;
        B.stack(ST.post, p.x, g, p.z, p.y, faceTo(p.x, p.z, ss - 60, 2), [{ name: 'us_limit15', bottom: 7 * FT, postTop: 0.85 }], 0.92);
        level.solids.push({ x: p.x, z: p.z, r: 0.06, breakaway: true, sign: true }); stats.warn++; break;
      }
    }
  }

  // clear trees, bushes and boulders off each sign and out of the last 45 m of the driver's view of it
  const spots = B.spots;
  if (spots.length && level.scatter && level.scatter.cull) {
    const cell = 24, grid = new Map(), keyOf = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
    const items = spots.map((p) => { const pr = tr.project ? tr.project(p.x, p.z, -1, {}) : null; let a = null; if (pr && pr.s != null) { const q = P(pr.s - 45, 0); a = [q.x, q.z]; } return { x: p.x, z: p.z, a }; });
    for (const it of items) { const xs = [it.x, it.a ? it.a[0] : it.x], zs = [it.z, it.a ? it.a[1] : it.z]; for (let gx = Math.floor(Math.min(...xs) / cell) - 1; gx <= Math.floor(Math.max(...xs) / cell) + 1; gx++) for (let gz = Math.floor(Math.min(...zs) / cell) - 1; gz <= Math.floor(Math.max(...zs) / cell) + 1; gz++) { const k = gx + ',' + gz; (grid.get(k) || grid.set(k, []).get(k)).push(it); } }
    const segD = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * u, pz - az - dz * u); };
    const out = (x, z) => { const L = grid.get(keyOf(x, z)); if (!L) return false; for (const it of L) { if (Math.hypot(x - it.x, z - it.z) < 2.6) return true; if (it.a && segD(x, z, it.a[0], it.a[1], it.x, it.z) < 1.6) return true; } return false; };
    stats.cleared = level.scatter.cull(/^(prop:(pine|oak|birch|cherry|palm|bush|fern|sakura|juniper|pinyon|sag_|cactus|rr_|agave|boulder|lavarock|basalt)|imp:|cut:|log|spruce|snowpine|deadtree|pine)/, out);
  }
  const retro = { value: def.night ? 1.6 : 0.05 };
  const built = B.build(level, retro);
  level.signRetro = retro; level.signList = B.list;
  level.signStats = { style: ST.kind, region: ST.region, ...stats, faces: B.faces.length, posts: Object.fromEntries(Object.entries(B.posts).map(([k, l]) => [k, l.length])), kinds: B.counts, ...built };
  return level.signStats;
}
