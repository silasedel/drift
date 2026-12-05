// [polishU] Night City street detail: what makes a downtown street read lived-in at night, on the route's own buildings.
//   - canvas awnings over most shopfronts (striped or plain, a scalloped valance), below the neon signs
//   - window air-conditioner units sticking out of the brick mid-rises' windows (on their real room grid)
//   - steel fire escapes zig-zagging down the old brick blocks' fronts (platforms, railings, stair flights, drop ladder)
//   - graffiti tags on the lower walls of the shop rows' brick back buildings (made-up letters, no brands)
//   - steam rising from a few manholes in the lanes
// Everything is out of reach of the car (the sidewalk's curb is the course's wall; awnings start 2.6 m up), so no colliders.
// Cost: a handful of draws (awnings 1, AC and fire-escape steel 1 instanced box each, graffiti 1, steam sprites).
import * as THREE from 'three';
import { steam } from './dress_kit.js';

const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), COL = new THREE.Color();

function stripeTex() {   // canvas: white / light grey stripes with a weave; tinted per awning by vertex colour
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  for (let x = 0; x < 256; x += 32) { g.fillStyle = '#f4f2ec'; g.fillRect(x, 0, 16, 64); g.fillStyle = '#9a968e'; g.fillRect(x + 16, 0, 16, 64); }
  const img = g.getImageData(0, 0, 256, 64); for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 18 + ((i / 4) % 2 ? 4 : -4); img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; } g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const SYL = ['KR', 'ZE', 'OMA', 'VEX', 'NO', 'RAS', 'TEK', 'SLO', 'JUN', 'DEZ', 'ORK', 'PYE', 'MIK', 'SUR', 'ALO', 'QWE'];
function graffitiTex() {   // 4 x 2 atlas of made-up tags: fat outlined letters, fills in two colours, a highlight, drips
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  const FILLS = [['#e8422c', '#ffb030'], ['#2c9ae8', '#7cf0ff'], ['#9ad13a', '#f4ff7a'], ['#c23ad1', '#ff8ae6'], ['#f0f0f0', '#b8c0c8'], ['#ff6a00', '#ffd23a'], ['#1fbf8f', '#c8ffef'], ['#3a3ad1', '#a8a8ff']];
  for (let k = 0; k < 8; k++) {
    const cx = (k % 4) * 256 + 128, cy = Math.floor(k / 4) * 256 + 128, word = SYL[(k * 5) % SYL.length] + SYL[(k * 3 + 7) % SYL.length];
    g.save(); g.translate(cx, cy); g.rotate((hash(k) - 0.5) * 0.25); g.transform(1, 0, -0.25 + hash(k + 3) * 0.2, 1, 0, 0);
    let fs = 110; g.font = `900 ${fs}px "Arial Black", "Impact", sans-serif`; while (g.measureText(word).width > 220 && fs > 50) { fs -= 6; g.font = `900 ${fs}px "Arial Black", "Impact", sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 16; g.strokeStyle = '#0c0c10'; g.strokeText(word, 0, 0);
    const gr = g.createLinearGradient(0, -fs / 2, 0, fs / 2); gr.addColorStop(0, FILLS[k][1]); gr.addColorStop(1, FILLS[k][0]); g.fillStyle = gr; g.fillText(word, 0, 0);
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.75)'; g.strokeText(word, -3, -4);
    g.fillStyle = FILLS[k][0]; for (let d = 0; d < 6; d++) { const x = (hash(k * 9 + d) - 0.5) * 200, l = 10 + hash(k * 7 + d) * 40; g.fillRect(x, fs * 0.35, 3, l); g.beginPath(); g.arc(x + 1.5, fs * 0.35 + l, 3, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** o: { fronts (shopFronts), backs (back buildings [x, y, z, w, h, d, yaw]), buildings ([{ name, parts, inst }]), grids (level.facadeGrids), manholes ([x, y, z]) } */
export function streetDetail(level, o) {
  if (typeof document === 'undefined') return null;
  const st = { awnings: 0, ac: 0, escapes: 0, tags: 0, steam: 0 };
  // ---- awnings
  {
    const pos = [], uv = [], col = [], idx = [], PAL = [0x7a1c1c, 0x1c4a2c, 0x1c2c5a, 0x5a3a1c, 0x2a2a2a, 0x8a6a1c, 0x5a1c4a];
    const quad = (a, b, c, d, u0, u1, v0, v1, rgb) => { const k = pos.length / 3; pos.push(...a, ...b, ...c, ...d); uv.push(u0, v0, u1, v0, u1, v1, u0, v1); for (let i = 0; i < 4; i++) col.push(rgb.r, rgb.g, rgb.b); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (const f of o.fronts || []) {
      if (hash(f.lot * 2.71 + 1) < 0.28) continue;
      const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw), ux = Math.cos(f.yaw), uz = -Math.sin(f.yaw), w = Math.min(f.w * 0.86, 9), dep = 1.1 + hash(f.lot) * 0.5, yT = f.y + 3.15, yB = f.y + 2.62;
      const plain = hash(f.lot * 3.3) < 0.45, c = COL.set(PAL[Math.floor(hash(f.lot * 5.1) * PAL.length)]).clone(); if (!plain) c.lerp(new THREE.Color(1, 1, 1), 0.15);
      const P = (du, dn, y) => [f.x + ux * du + nx * dn, y, f.z + uz * du + nz * dn], u1 = plain ? 0.01 : w / 1.6, h = w / 2;
      quad(P(-h, 0.02, yT), P(h, 0.02, yT), P(h, dep, yB), P(-h, dep, yB), 0, u1, 1, 0, c);                       // the sloped canvas
      for (let s2 = -h; s2 < h - 0.01; s2 += 0.4) { const e = Math.min(h, s2 + 0.4); quad(P(s2, dep, yB), P(e, dep, yB), P(e, dep, yB - 0.26), P(s2, dep, yB - 0.2), 0, plain ? 0.01 : 0.25, 0.2, 0, c); }   // the valance (scalloped)
      for (const sd of [-1, 1]) { const k = pos.length / 3; pos.push(...P(sd * h, 0.02, yT), ...P(sd * h, dep, yB), ...P(sd * h, 0.02, yB)); uv.push(0, 1, 1, 0, 0, 0); for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b); idx.push(k, k + 1, k + 2); }   // the side cheeks
      st.awnings++;
    }
    if (pos.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: stripeTex(), vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }));
      m.name = 'city:awnings'; m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false; level.root.add(m);
    }
  }
  // ---- window AC units and fire escapes on the brick mid-rises (their facade grid: floor height, bay width and phase)
  const steel = [], acs = [];   // [x, y, z, sx, sy, sz, yaw, pitch, roll, hex]
  for (const b of o.buildings || []) {
    if (!/oldbrick|bld_b23|bld_b28/.test(b.name)) continue;
    const G = o.grids && o.grids[b.name]; if (!G) continue;
    const bb = new THREE.Box3(); for (const p of b.parts) { if (!p.geometry.boundingBox) p.geometry.computeBoundingBox(); bb.union(p.geometry.boundingBox); }
    const zF = bb.max.z, x0 = bb.min.x + 0.6, x1 = bb.max.x - 0.6, floors = Math.floor((bb.max.y - G.y0) / G.fh) - 1, old = /oldbrick/.test(b.name);
    b.inst.forEach((c, bi) => {
      const [X, Y, Z, yaw, sc = 1] = c, cy = Math.cos(yaw), sy = Math.sin(yaw), seed = Math.round(X * 3.1 + Z * 7.7) + bi;
      const W = (lx, ly, lz) => [X + (lx * cy + lz * sy) * sc, Y + ly * sc, Z + (-lx * sy + lz * cy) * sc];
      // the bays: first cell edge at or after x0
      const k0 = Math.ceil((x0 - G.px) / G.bx), k1 = Math.floor((x1 - G.px) / G.bx) - 1;
      for (let fl = 1; fl <= floors; fl++) for (let k = k0; k <= k1; k++) {
        if (hash(seed * 0.13 + fl * 7.1 + k * 3.7) > 0.09) continue;
        const lx = G.px + (k + 0.5) * G.bx + (hash(seed + k) - 0.5) * 0.2, ly = G.y0 + fl * G.fh + 0.3 + 0.22, p = W(lx, ly, zF + 0.24);
        acs.push([p[0], p[1], p[2], 0.68 * sc, 0.44 * sc, 0.5 * sc, yaw, 0, 0, hash(seed + fl * 9 + k) < 0.5 ? 0xb8b6ae : 0x8e8c86]); st.ac++;
      }
      if (old && hash(seed * 0.7) < 0.85 && k1 - k0 >= 3) {   // a fire escape over two bays, from the second floor to the top
        const kE = k0 + 1 + Math.floor(hash(seed * 1.3) * Math.max(1, k1 - k0 - 2)), xc = G.px + (kE + 1) * G.bx, half = G.bx * 0.95, D = 1.1, T = 0.06, dark = 0x22242a;
        const add = (lx, ly, lz, sx2, sy2, sz2, roll = 0) => { const p = W(lx, ly, lz); steel.push([p[0], p[1], p[2], sx2 * sc, sy2 * sc, sz2 * sc, yaw, 0, roll, dark]); };
        for (let fl = 1; fl <= floors; fl++) {
          const yP = G.y0 + fl * G.fh + 0.05;
          add(xc, yP, zF + D / 2 + 0.05, half * 2, T, D);                                   // grating
          add(xc, yP + 0.95, zF + D + 0.05, half * 2, 0.04, 0.04);                         // top rail
          add(xc, yP + 0.5, zF + D + 0.05, half * 2, 0.03, 0.03);                          // mid rail
          for (const sd of [-1, 1]) { add(xc + sd * half, yP + 0.48, zF + D / 2 + 0.05, 0.04, 0.95, D); }   // end rails
          for (let q = -2; q <= 2; q++) add(xc + q * half / 2, yP + 0.48, zF + D + 0.05, 0.03, 0.95, 0.03);   // posts
          if (fl > 1) {   // the flight down to the floor below, alternating direction
            const dir = fl % 2 ? 1 : -1, run = half * 1.5, ang = Math.atan2(G.fh, run), L = Math.hypot(G.fh, run);
            add(xc + dir * (half - run / 2 - 0.15) * 0.9, yP - G.fh / 2, zF + D * 0.5, L, 0.08, 0.62, dir * ang);
          }
        }
        add(xc + half * 0.6, G.y0 + 1 * G.fh - 1.2, zF + D * 0.7, 0.06, 2.4, 0.42);      // the drop ladder, hooked up
        add(xc, G.y0 + 1 * G.fh - 0.9, zF + 0.1, 0.12, 0.12, 0.12);                       // a bracket
        st.escapes++;
      }
    });
  }
  const boxes = (list, mat, name) => {
    if (!list.length) return; const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length);
    list.forEach((b, i) => { M4.compose(V.set(b[0], b[1], b[2]), Q.setFromEuler(E.set(b[7], b[6], b[8], 'YXZ')), S.set(b[3], b[4], b[5])); im.setMatrixAt(i, M4); im.setColorAt(i, COL.set(b[9])); });
    im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); im.name = name; level.root.add(im);
  };
  boxes(acs, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.4 }), 'city:window_ac');
  boxes(steel, new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.7 }), 'city:fire_escapes');
  // ---- graffiti on the back buildings' lower side walls (the faces that look along the street)
  {
    const pos = [], uv = [], idx = [];
    for (const [k0, b] of (o.backs || []).entries()) {
      const [x, y, z, w, h, d, yaw] = b, yb = y - h / 2, ux = Math.cos(yaw), uz = -Math.sin(yaw), nx = Math.sin(yaw), nz = Math.cos(yaw);
      for (const sd of [-1, 1]) {
        if (hash(k0 * 3.1 + sd) < 0.35) continue;
        const cell = Math.floor(hash(k0 * 7.3 + sd) * 8), u0 = (cell % 4) / 4, v1 = 1 - Math.floor(cell / 4) / 2, gw = 2.2 + hash(k0 + sd) * 1.6, gh = gw * 0.55, along = (hash(k0 * 5.9 + sd) - 0.5) * Math.max(0, d - gw - 1);
        const cx = x + ux * sd * (w / 2 + 0.03) + nx * along, cz = z + uz * sd * (w / 2 + 0.03) + nz * along, y0 = yb + 0.4 + hash(k0 * 2.2) * 0.6;
        const P = (a, yy) => [cx + nx * a * sd, yy, cz + nz * a * sd], kq = pos.length / 3;
        pos.push(...P(-gw / 2, y0), ...P(gw / 2, y0), ...P(gw / 2, y0 + gh), ...P(-gw / 2, y0 + gh)); uv.push(u0, v1 - 0.5, u0 + 0.25, v1 - 0.5, u0 + 0.25, v1, u0, v1); idx.push(kq, kq + 1, kq + 2, kq, kq + 2, kq + 3); st.tags++;
      }
    }
    if (pos.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: graffitiTex(), transparent: true, alphaTest: 0.05, roughness: 0.75, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
      m.name = 'city:graffiti'; m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 1; level.root.add(m);
    }
  }
  // ---- steam out of a few manholes
  const vents = (o.manholes || []).filter((p, i) => hash(i * 4.7 + 0.3) < 0.3).slice(0, 6).map((p) => [p[0], p[1] + 0.1, p[2], 1.6, 3.8]);
  if (vents.length) { steam(level, vents, { per: 3, alpha: 0.16, speed: 0.18, drift: 0.4, color: 0xd8d4cc }); st.steam = vents.length; }
  return st;
}
