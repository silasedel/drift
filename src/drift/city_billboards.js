// [cityv2] Rooftop billboards, the LA way: a big painted board on a steel frame on top of a two- to five-storey block, four
// gooseneck lamps on a catwalk lighting it from below. The faces are made-up ads drawn into one canvas atlas (personal-injury
// lawyers, a movie, a taqueria, an airline, a cola, a radio station; no real brands). One draw for the faces (lit by their
// own lamps: emissive, a falloff up the board), one for the steel. Out of reach of the car (on the roofs): no colliders.
import * as THREE from 'three';

const ADS = [
  { bg: ['#f2c21a', '#e8a610'], lines: [['INJURED?', '#111', 0.3, 120], ['CALL 1-800-555-0199', '#111', 0.62, 70], ['THE LAW OFFICES OF R. DELGADO', '#7a1010', 0.86, 40]] },
  { bg: ['#101828', '#2a1040'], lines: [['MIDNIGHT RUN', '#ffd23a', 0.36, 118], ['IN THEATERS FRIDAY', '#ffffff', 0.66, 52], ['RATED R', '#bbbbbb', 0.86, 34]] },
  { bg: ['#c8141c', '#901018'], lines: [['TACOS LA MERCED', '#fff6e0', 0.38, 104], ['OPEN LATE  -  EXIT 4TH ST', '#ffd23a', 0.7, 50]] },
  { bg: ['#0c4aa8', '#062a68'], lines: [['FLY PACIFICA', '#ffffff', 0.38, 120], ['LAX - HONOLULU  $189', '#ffd23a', 0.7, 58]] },
  { bg: ['#f4f0e4', '#d8d2c2'], lines: [['SOL COLA', '#c8141c', 0.4, 140], ['ICE COLD SINCE 1948', '#222', 0.74, 48]] },
  { bg: ['#141414', '#2a2a2a'], lines: [['KXLR 97.1', '#ff4fd8', 0.38, 130], ['LOS ANGELES ROCKS', '#40e0ff', 0.72, 56]] },
];
function atlas() {
  const W = 1024, H = 384, c = document.createElement('canvas'); c.width = W; c.height = H * ADS.length; const g = c.getContext('2d');
  ADS.forEach((a, i) => {
    const y0 = i * H, gr = g.createLinearGradient(0, y0, W, y0 + H); gr.addColorStop(0, a.bg[0]); gr.addColorStop(1, a.bg[1]); g.fillStyle = gr; g.fillRect(0, y0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [t, col, v, fs0] of a.lines) { let fs = fs0; g.font = `900 ${fs}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; while (g.measureText(t).width > W * 0.9 && fs > 20) { fs -= 4; g.font = `900 ${fs}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; } g.fillStyle = col; g.fillText(t, W / 2, y0 + H * v); }
    // weathering: the paper panels' seams, sun-fade at the top, dirt at the bottom edge
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = W / 6; x < W; x += W / 6) g.fillRect(x, y0, 2, H);
    const wf = g.createLinearGradient(0, y0, 0, y0 + H); wf.addColorStop(0, 'rgba(255,255,255,0.08)'); wf.addColorStop(0.8, 'rgba(0,0,0,0)'); wf.addColorStop(1, 'rgba(30,20,10,0.25)'); g.fillStyle = wf; g.fillRect(0, y0, W, H);
    g.strokeStyle = '#1a1a1a'; g.lineWidth = 10; g.strokeRect(5, y0 + 5, W - 10, H - 10);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const ROOT = () => ((import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'));
/** list: [{ x, y (roof), z, yaw (face normal), w, gpt? }]. gpt 0-3: one of the user's four generated ads (Dec 5,
 *  public/drift/art/city_ads_gpt.jpg, a 2 x 2 sheet: VALMORE watches, VORTEX energy, TERRAINEX tires, NIGHTWAVE radio) on a square
 *  "spectacular" board instead of a painted bulletin */
export function rooftopBillboards(level, list) {
  if (!list.length || typeof document === 'undefined') return 0;
  const pos = [], uv = [], lit = [], idx = [], sp = [], si = [], G = { pos: [], uv: [], lit: [], idx: [] };
  const slab = (P, n0, n1, u0, u1, y0, y1) => { const k = sp.length / 3; for (const [n, u, y] of [[n0, u0, y0], [n0, u1, y0], [n1, u0, y0], [n1, u1, y0], [n0, u0, y1], [n0, u1, y1], [n1, u0, y1], [n1, u1, y1]]) sp.push(...P(n, u, y)); for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) si.push(k + a, k + b, k + c, k + a, k + c, k + d); };
  list.forEach((b, i) => {
    const sq = b.gpt !== undefined, nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), ax = Math.cos(b.yaw), az = -Math.sin(b.yaw), W = sq ? Math.min(b.w, 10) : b.w, H = sq ? W : W * 0.375, base = 3.2, ad = i % ADS.length;
    const P = (n, u, y) => [b.x + nx * n + ax * u, b.y + y, b.z + nz * n + az * u];
    const T = sq ? G : { pos, uv, lit, idx }, k = T.pos.length / 3;
    const u0 = sq ? (b.gpt % 2) * 0.5 : 0, u1 = sq ? u0 + 0.5 : 1, v0 = sq ? (b.gpt < 2 ? 0.5 : 0) : 1 - (ad + 1) / ADS.length, v1 = sq ? v0 + 0.5 : 1 - ad / ADS.length;
    for (const [u, y, tu, tv, l] of [[W / 2, base, u1, v0, 0], [-W / 2, base, u0, v0, 0], [-W / 2, base + H, u0, v1, 1], [W / 2, base + H, u1, v1, 1]]) { T.pos.push(...P(0.02, u, y)); T.uv.push(tu, tv); T.lit.push(l); }
    T.idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
    slab(P, -0.25, 0, -W / 2 - 0.15, W / 2 + 0.15, base - 0.15, base + H + 0.15);                    // the board's back and frame
    for (let u = -W / 2 + 1; u <= W / 2 - 0.9; u += (W - 2) / 3) { slab(P, -1.6, -1.35, u - 0.12, u + 0.12, 0, base + H); slab(P, -1.6, -0.25, u - 0.06, u + 0.06, base * 0.5, base * 0.5 + 0.12); }   // posts and braces
    slab(P, 0, 1.0, -W / 2, W / 2, base - 0.35, base - 0.25);                                          // the catwalk
    for (let q = 0; q < 4; q++) { const u = -W / 2 + W * (q + 0.5) / 4; slab(P, 0.7, 0.8, u - 0.04, u + 0.04, base - 0.25, base + 0.4); slab(P, 0.35, 0.8, u - 0.16, u + 0.16, base + 0.4, base + 0.52); }   // gooseneck lamps
  });
  const faces = (A, map, name) => {
    if (!A.idx.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2)); g.setAttribute('aLit', new THREE.Float32BufferAttribute(A.lit, 1)); g.setIndex(A.idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, lampWash(new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0, emissive: 0xffffff, emissiveIntensity: 1 }))); mesh.name = name; mesh.frustumCulled = false; level.root.add(mesh);
  };
  faces({ pos, uv, lit, idx }, atlas(), 'city2:billboards');
  if (G.idx.length) { const t = new THREE.TextureLoader().load(ROOT() + 'drift/art/city_ads_gpt.jpg'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; faces(G, t, 'city2:billboards_gpt'); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals();
  const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.7, metalness: 0.5, flatShading: true })); sm.name = 'city2:billboard_steel'; sm.frustumCulled = false; level.root.add(sm);
  return list.length;
}
function lampWash(m) {
  m.onBeforeCompile = (sh) => {   // the lamps' wash: bright along the bottom where the goosenecks are, falling off up the board
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; varying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = diffuseColor.rgb * vec3(1.0, 0.9, 0.78) * (1.15 - 0.6 * vLit);');
  };
  m.customProgramCacheKey = () => 'cityv2-billboard';
  return m;
}
