// [city2] Night City road signs in the California MUTCD style, drawn here (no brands): yellow diamond turn / curve warnings
// (W1-1, W1-2) with an advisory speed plate (W13-1P) ahead of every sharp bend, chevron alignment signs (W1-8) round the
// outside of the tight ones, and green street name blades (D3-1) on a post at every crossing of the grid along the route.
// One canvas atlas; all sign faces are one instanced quad draw (alpha-cut diamonds, plain aluminium backs), posts one more.
import * as THREE from 'three';
import { hash } from './dress_kit.js';

// LA street names: numbered streets one way, the downtown names the other (public street names)
const NUMBERED = ['1ST ST', '2ND ST', '3RD ST', '4TH ST', '5TH ST', '6TH ST', '7TH ST', '8TH ST', '9TH ST', '10TH ST', '11TH ST', '12TH ST', 'PICO BLVD', 'VENICE BLVD', '14TH ST', '15TH ST', '16TH ST', '17TH ST', '18TH ST', 'WASHINGTON BL', '21ST ST', '23RD ST', '24TH ST', '25TH ST', 'ADAMS BLVD', '28TH ST'];
const NAMED = ['ALAMEDA ST', 'CENTRAL AVE', 'SAN PEDRO ST', 'LOS ANGELES ST', 'MAIN ST', 'SPRING ST', 'BROADWAY', 'HILL ST', 'OLIVE ST', 'GRAND AVE', 'HOPE ST', 'FLOWER ST', 'FIGUEROA ST', 'FRANCISCO ST', 'BIXEL ST', 'LUCAS AVE', 'BOYLSTON ST', 'BEAUDRY AVE', 'WITMER ST', 'UNION AVE', 'BONNIE BRAE', 'ALVARADO ST'];
const YEL = '#f2c200', BLK = '#111111', GRN = '#0c6a3a';

function atlas() {
  const W = 2048, c = document.createElement('canvas'); c.width = W; c.height = W; const g = c.getContext('2d'); g.clearRect(0, 0, W, W);
  const cells = {}; let cx = 0, cy = 0, rowH = 0;
  const cell = (name, w, h, draw) => { if (cx + w > W) { cx = 0; cy += rowH + 4; rowH = 0; } if (cy + h > W) return; g.save(); g.translate(cx, cy); draw(g, w, h); g.restore(); cells[name] = [cx / W, cy / W, w / W, h / W]; cx += w + 4; rowH = Math.max(rowH, h); };
  const diamond = (g, s, inner) => {   // a yellow diamond with a black border, rounded corners
    g.save(); g.translate(s / 2, s / 2); g.rotate(Math.PI / 4); const a = s * 0.69 / 2, r = s * 0.05;
    const rr = (h, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(-h + r, -h); g.arcTo(h, -h, h, h, r); g.arcTo(h, h, -h, h, r); g.arcTo(-h, h, -h, -h, r); g.arcTo(-h, -h, h, -h, r); g.closePath(); g.fill(); };
    rr(a, BLK); rr(a * 0.94, YEL); rr(a * 0.9, BLK); rr(a * 0.875, YEL); g.restore(); inner(g, s);
  };
  const arrowHead = (g, x, y, ang, w) => { g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, -w * 0.95); g.lineTo(w * 0.85, w * 0.15); g.lineTo(-w * 0.85, w * 0.15); g.closePath(); g.fill(); g.restore(); };
  for (const dir of [1, -1]) {
    // W1-1: a sharp 90 deg turn arrow
    cell(dir > 0 ? 'turnR' : 'turnL', 256, 256, (g, s) => diamond(g, s, (g) => {
      g.save(); g.translate(s / 2, s / 2); g.scale(dir, 1); g.strokeStyle = BLK; g.fillStyle = BLK; g.lineWidth = s * 0.075; g.lineJoin = 'miter';
      g.beginPath(); g.moveTo(-s * 0.06, s * 0.24); g.lineTo(-s * 0.06, -s * 0.05); g.lineTo(s * 0.13, -s * 0.05); g.stroke(); arrowHead(g, s * 0.16, -s * 0.05, Math.PI / 2, s * 0.085); g.restore();
    }));
    // W1-2: a curve arrow
    cell(dir > 0 ? 'curveR' : 'curveL', 256, 256, (g, s) => diamond(g, s, (g) => {
      g.save(); g.translate(s / 2, s / 2); g.scale(dir, 1); g.strokeStyle = BLK; g.fillStyle = BLK; g.lineWidth = s * 0.075;
      g.beginPath(); g.moveTo(-s * 0.06, s * 0.25); g.bezierCurveTo(-s * 0.06, s * 0.02, s * 0.1, s * 0.02, s * 0.1, -s * 0.14); g.stroke(); arrowHead(g, s * 0.1, -s * 0.15, 0, s * 0.085); g.restore();
    }));
    // W1-8 chevron (portrait 18 x 24 in)
    cell(dir > 0 ? 'chevR' : 'chevL', 192, 256, (g, w, h) => {
      g.fillStyle = BLK; g.fillRect(0, 0, w, h); g.fillStyle = YEL; g.fillRect(8, 8, w - 16, h - 16);
      g.save(); g.translate(w / 2, h / 2); g.scale(dir, 1); g.fillStyle = BLK; g.beginPath(); g.moveTo(-w * 0.28, -h * 0.36); g.lineTo(-w * 0.02, -h * 0.36); g.lineTo(w * 0.3, 0); g.lineTo(-w * 0.02, h * 0.36); g.lineTo(-w * 0.28, h * 0.36); g.lineTo(w * 0.04, 0); g.closePath(); g.fill(); g.restore();
    });
  }
  // W13-1P advisory speed plates
  for (const mph of [15, 20, 25, 30, 35]) cell('mph' + mph, 192, 192, (g, s) => {
    g.fillStyle = BLK; g.fillRect(0, 0, s, s); g.fillStyle = YEL; g.fillRect(6, 6, s - 12, s - 12); g.fillStyle = BLK; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${s * 0.5}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; g.fillText(String(mph), s / 2, s * 0.4); g.font = `bold ${s * 0.2}px "Arial Narrow", Arial, sans-serif`; g.fillText('MPH', s / 2, s * 0.78);
  });
  // D3-1 street name blades: white legend and border on green, the block number at the end
  cx = 0; cy += rowH + 4; rowH = 0;
  const blade = (name, num) => cell('blade:' + name, 512, 96, (g, w, h) => {
    g.fillStyle = GRN; g.fillRect(0, 0, w, h); g.strokeStyle = '#f4f4ee'; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#f4f4ee'; g.textBaseline = 'middle'; g.textAlign = 'left'; let fs = 60; g.font = `600 ${fs}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    while (g.measureText(name).width > w - 120 && fs > 30) { fs -= 3; g.font = `600 ${fs}px "Arial Narrow", Arial, sans-serif`; }
    g.fillText(name, 22, h / 2 + 3); g.textAlign = 'right'; g.font = `600 24px Arial, sans-serif`; g.fillText(String(num), w - 18, h / 2 + 2);
  });
  return { c, cells, blade };
}

/** ctx: { G, P, E, tr, road, X, SIDE, raised, inTag, clearOf } */
export function usSigns(level, ctx) {
  if (typeof document === 'undefined') return null;
  const { G, P, E, tr, road, X, SIDE } = ctx, ds = tr.ds, A = atlas(), faces = [], posts = [];
  // street names for the grid lines (route lines included)
  const nameOf = (fam, l) => (fam === 'U' ? NAMED : NUMBERED)[((fam === 'U' ? G.UL : G.VL).indexOf(l)) % (fam === 'U' ? NAMED : NUMBERED).length];
  const nearestLine = (fam, x, z) => { const L = fam === 'U' ? G.UL : G.VL, c = fam === 'U' ? G.toU(x, z) : G.toV(x, z); let b = L[0]; for (const l of L) if (Math.abs(l.c - c) < Math.abs(b.c - c)) b = l; return b; };
  // face: [x, y, z, w, h, yaw, cell]
  const sign = (x, y0, z, yaw, cellsStack) => {   // a post with signs stacked downward from the top (W1 over W13-1P)
    let top = y0 + 2.1; const hs = cellsStack.map(([, , h]) => h); top += hs.reduce((a, h) => a + h + 0.05, 0);
    posts.push([x, y0 + top / 2 - y0 / 2 + 0.0, z, 0.06, top - y0 + 0.08, 0.06, yaw]);
    let y = top; for (const [cell, w, h] of cellsStack) { y -= h / 2; faces.push([x + Math.sin(yaw) * 0.045, y, z + Math.cos(yaw) * 0.045, w, h, yaw, A.cells[cell]]); y -= h / 2 + 0.05; }
  };
  const mphFor = (R) => (R < 32 ? 15 : R < 45 ? 20 : R < 70 ? 25 : R < 100 ? 30 : 35);
  let nWarn = 0, nChev = 0, nBlade = 0; const where = [];
  for (const c of road.corners || []) {
    if (c.angle < 0.5) continue;
    const R = c.radius || 60, sharp = c.angle > 1.2 && R < 50, dir = c.dir === 'R' ? 1 : -1;
    // the warning ahead of the bend on the right-hand side (US), facing the approaching driver
    const sW = c.i0 * ds - (sharp ? 38 : 55), q = P(sW, (E(sW) + (ctx.raised(sW, 0) ? 0.55 : 0.75))), h = tr.heading(sW);
    if (!ctx.inTag('tunnel', sW, 4) && ctx.clearOf(q.x, q.z, 0.3)) { sign(q.x, tr.y(sW) + (ctx.raised(sW, 0) ? 0.85 : 0.15), q.z, h + Math.PI - 0.12, [[sharp ? (dir > 0 ? 'turnR' : 'turnL') : (dir > 0 ? 'curveR' : 'curveL'), 1.08, 1.08], ['mph' + mphFor(R), 0.46, 0.46]]); nWarn++; where.push([Math.round(sW - road.sStart), +q.x.toFixed(1), +q.z.toFixed(1)]); }
    // chevrons round the outside of the tighter bends, each turned toward the driver coming round
    if (c.angle > 0.9 && R < 95 && !ctx.inTag('tunnel', c.sApex, 30)) {
      const s0 = c.i0 * ds, s1 = c.i1 * ds, step = R < 35 ? 9 : R < 60 ? 12 : 16;
      for (let s = s0 + 2; s <= s1 - 2; s += step) {
        const out = -dir, p = P(s, out * (E(s) + (ctx.raised(s, 0) ? 0.5 : 1.6))), hh = tr.heading(s - 18);
        if (!ctx.clearOf(p.x, p.z, 0.3)) continue;
        sign(p.x, tr.y(s) + (ctx.raised(s, 0) ? 0.85 : 0.15), p.z, hh + Math.PI, [[dir > 0 ? 'chevR' : 'chevL', 0.46, 0.61]]); nChev++;
      }
    }
  }
  // street name blades: on the near-side corner of every intersection and side street crossing (two blades at right angles)
  const corners = [];
  for (const x of X) corners.push([x.V[0] - x.f0[0] * (x.rw + 2.2) + x.f0[1] * (x.rw + 2.4) * (x.out > 0 ? -1 : 1), x.V[1] - x.f0[1] * (x.rw + 2.2) - x.f0[0] * (x.rw + 2.4) * (x.out > 0 ? -1 : 1), x.y]);
  for (const q of SIDE) { const i = Math.round(q.s / ds), h = tr.head[i], e = road.rw[i] + 0.3; for (const sd of [-1, 1]) { const p = P(q.s - sd * (q.w / 2 + 1.6), sd * (e + 0.9)); corners.push([p.x, p.z, tr.py[i]]); } }
  const used = new Set();
  for (const [x, z, y] of corners) {
    if (!ctx.clearOf(x, z, 0.3)) continue;
    const lu = nearestLine('U', x, z), lv = nearestLine('V', x, z), nu = nameOf('U', lu), nv = nameOf('V', lv), base = y + 0.15;
    for (const [nm, num] of [[nu, 100 * (1 + Math.abs(Math.round(G.toV(x, z) / 110)) % 20)], [nv, 100 * (1 + Math.abs(Math.round(G.toU(x, z) / 110)) % 20)]]) if (!used.has(nm + num)) { A.blade(nm, num); used.add(nm + num); }
    posts.push([x, base + 1.55, z, 0.07, 3.1, 0.07, 0]);
    // the blade for the u-line street runs along it (along b), the v-line's along a; legend on both faces
    const ya = Math.atan2(G.b[0], G.b[1]) + Math.PI / 2, yb = Math.atan2(G.a[0], G.a[1]) + Math.PI / 2;
    const nU = 'blade:' + nu, nV = 'blade:' + nv, cu = Object.keys(A.cells).find((k) => k.startsWith(nU)), cv = Object.keys(A.cells).find((k) => k.startsWith(nV));
    for (const [cell, yaw, yy] of [[cu, ya, base + 3.0], [cv, yb, base + 2.75]]) if (cell) for (const f of [0, Math.PI]) faces.push([x + Math.sin(yaw + f) * 0.012, yy, z + Math.cos(yaw + f) * 0.012, 1.25, 0.24, yaw + f, A.cells[cell]]);
    nBlade++;
  }
  // build: faces (front from the atlas; the back of a W sign is plain aluminium with the same outline), posts
  const tex = new THREE.CanvasTexture(A.c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.flipY = true;
  const geo = new THREE.PlaneGeometry(1, 1), n = faces.length, aUV = new Float32Array(n * 4);
  const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 }), n);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  faces.forEach((f, i) => { M4.compose(V.set(f[0], f[1], f[2]), Q.setFromAxisAngle(UP, f[5]), S.set(f[3], f[4], 1)); im.setMatrixAt(i, M4); const c = f[6]; aUV.set([c[0], 1 - c[1] - c[3], c[2], c[3]], i * 4); });
  geo.setAttribute('aUV', new THREE.InstancedBufferAttribute(aUV, 4));
  im.material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aUV;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = aUV.xy + uv * aUV.zw;\n#endif\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv = aUV.xy + uv * aUV.zw;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.42, 0.43, 0.44);')   // the aluminium back
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (!gl_FrontFacing) totalEmissiveRadiance *= 0.0;');
  };
  im.material.customProgramCacheKey = () => 'city2-signs';
  im.frustumCulled = false; im.name = 'city2:signs'; level.root.add(im);
  if (posts.length) { const ip = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x9ea2a6, roughness: 0.45, metalness: 0.7 }), posts.length); posts.forEach((p, i) => { M4.compose(V.set(p[0], p[1], p[2]), Q.setFromAxisAngle(UP, p[6]), S.set(p[3], p[4], p[5])); ip.setMatrixAt(i, M4); }); ip.frustumCulled = false; ip.name = 'city2:signposts'; level.root.add(ip); }
  return { warn: nWarn, chevrons: nChev, blades: nBlade, where };
}
