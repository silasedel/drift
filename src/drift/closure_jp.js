// [gapB] A Japanese road closure (全面通行止め) at the ends of a road in Japan, instead of the US Type III ROAD CLOSED set:
//  - a row of A-frame work barricades (工事用バリケード): white folding legs, two boards printed in yellow-and-black
//    tiger stripes (虎柄), a flashing amber LED warning lamp (保安灯) clipped on every other one
//  - a line of red safety cones (カラーコーン: red with two white reflective bands on a square black base) a few metres in
//    front, linked cone to cone by yellow-and-black cone bars (コーンバー)
//  - a road-works sign board (工事看板, 550 x 1400 mm on a white steel stand) in the middle: the 301 regulatory sign
//    (red ring, white field, 通行止 in blue) over この先 / 通行止 / ご迷惑をおかけします
//  - a battery LED arrow board (LED矢印板) on its stand in the left lane: amber dot-matrix arrow, flashing
// Everything is a handful of small procedural parts drawn as instanced meshes with canvas textures: ~12 draw calls for both
// ends of the road, a few thousand triangles. The lamps and the arrow board blink from one updater.
// [gapB] Every piece is a rigid body in propphys.js (12 kg barricades carrying their lamps, 3.2 kg cones, the 18 kg sign
// stand, the 35 kg arrow board): the car hits and shoves them, light ones fly; a cone bar drops out once its cones move.
import * as THREE from 'three';
import { propsFor } from './propphys.js';   // [gapB] the barricades, cones and boards are rigid bodies

const JP_FONT = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", "Meiryo", sans-serif';
const UP = new THREE.Vector3(0, 1, 0);

function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = o.wrapS ?? THREE.ClampToEdgeWrapping; t.wrapT = o.wrapT ?? THREE.ClampToEdgeWrapping; return t;
}
// yellow-and-black diagonal stripes with grime toward the bottom edge and scuffs
function stripeTex() {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#e8b414'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a1a1a';
    for (let x = -h * 2; x < w + h; x += 96) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 48, h); g.lineTo(x + 48 + h, 0); g.lineTo(x + h, 0); g.closePath(); g.fill(); }
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.08)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,45,25,0.28)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 140; k++) { const x = (Math.sin(k * 12.9898) * 43758.5453 % 1 + 1) % 1 * w, y = (Math.sin(k * 78.233) * 12345.678 % 1 + 1) % 1 * h; g.fillStyle = `rgba(${k % 2 ? '255,255,240' : '40,30,20'},${0.05 + (k % 5) * 0.02})`; g.fillRect(x, y, 2 + (k % 7) * 3, 1 + (k % 3)); }
    g.strokeStyle = 'rgba(20,20,20,0.5)'; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
  });
}
// cone body: red with two white reflective bands (v = 0 at the foot, 1 at the tip)
function coneTex() {
  return canvasTex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#a8180f'); gr.addColorStop(1, '#d8281a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2f2ee'; g.fillRect(0, h * (1 - 0.74), w, h * 0.12); g.fillRect(0, h * (1 - 0.5), w, h * 0.1);
    g.fillStyle = 'rgba(40,20,10,0.25)'; g.fillRect(0, h * 0.9, w, h * 0.1);   // road grime at the foot
  });
}
// the cone bar: yellow / black bands every 20 cm (u along the bar, repeated)
function barTex() {
  return canvasTex(64, 16, (g, w, h) => { g.fillStyle = '#e8b414'; g.fillRect(0, 0, w, h); g.fillStyle = '#161616'; g.fillRect(w / 2, 0, w / 2, h); }, { wrapS: THREE.RepeatWrapping });
}
// 工事看板: the 301 sign over the closure notice
function boardTex() {
  return canvasTex(352, 896, (g, w, h) => {
    g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1f3f9a'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
    // 301 通行止め: red ring, white field, blue text
    const cx = w / 2, cy = 190, R = 140;
    g.fillStyle = '#c8161d'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f6f6f2'; g.beginPath(); g.arc(cx, cy, R * 0.8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1d3f9e'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 70px ${JP_FONT}`; g.fillText('通行止', cx, cy + 4, R * 1.5);
    g.fillStyle = '#161616'; g.font = `700 52px ${JP_FONT}`; g.fillText('この先', cx, 405);
    g.fillStyle = '#c8161d'; g.font = `900 118px ${JP_FONT}`;
    g.fillText('通', cx, 505); g.fillText('行', cx, 625); g.fillText('止', cx, 745);
    g.fillStyle = '#161616'; g.font = `700 30px ${JP_FONT}`; g.fillText('ご迷惑をおかけします', cx, 838, w - 50);
  });
}
// LED arrow board: amber dot-matrix arrow (emissive) on black; the unlit dots dark
function arrowTex(lit) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = lit ? '#000' : '#121212'; g.fillRect(0, 0, w, h);
    const N = 17, step = w / N, on = (i, j) => {   // a right-pointing arrow on a 17 x 17 grid
      const x = i - 8, y = j - 8;
      if (x <= 2 && x >= -7 && Math.abs(y) <= 1) return true;                // shaft
      if (x >= 0 && x <= 7 && Math.abs(y) <= 7 - x && Math.abs(y) >= 4 - x) return true;   // head (a thick chevron)
      return x > 2 && x <= 7 && Math.abs(y) <= 7 - x;
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const l = on(i, j); if (lit && !l) continue;
      g.fillStyle = lit ? '#ffb020' : (l ? '#3a3226' : '#252525');
      g.beginPath(); g.arc((i + 0.5) * step, (j + 0.5) * step, step * 0.33, 0, Math.PI * 2); g.fill();
    }
    if (!lit) { g.strokeStyle = '#5a5a5a'; g.lineWidth = 8; g.strokeRect(0, 0, w, h); }
  });
}

// geometry helpers: boxes merged into one BufferGeometry (each box keeps its 0..1 face uvs)
function boxes(list) {
  const geos = list.map(([x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0]) => { const b = new THREE.BoxGeometry(sx, sy, sz); b.rotateX(rx); b.rotateY(ry); b.rotateZ(rz); b.translate(x, y, z); return b; });
  return merge(geos);
}
function merge(geos) {
  let nv = 0, ni = 0; for (const g of geos) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of geos) {
    const n = g.attributes.position.count; pos.set(g.attributes.position.array, ov * 3); nrm.set(g.attributes.normal.array, ov * 3); uv.set(g.attributes.uv.array, ov * 2);
    const I = g.index ? g.index.array : Array.from({ length: n }, (_, k) => k); for (let k = 0; k < I.length; k++) idx[oi + k] = I[k] + ov; ov += n; oi += I.length; g.dispose();
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** Build the closures at every cap of the road. Returns the counts. */
export function buildJapaneseClosures(level, capList = null) {   // [gapB] capList: other closure lines (cap-like { ax, az, bx, bz, nx, nz, y, i }), default the road's ends
  const road = level.road, caps = capList || (road && road.caps); if (!road || !caps || !caps.length) return null;
  const sets = { bar: [], cone: [], cbar: [], lamp: [], board: [], arrow: [] };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  const place = (list, x, y, z, yaw, sx = 1) => { Q.setFromAxisAngle(UP, yaw); list.push(new THREE.Matrix4().compose(V.set(x, y, z), Q, S.set(sx, 1, 1))); };
  const T = level.terrain, gy = (x, z, y) => { if (!T) return y; const h = T.height(x, z); return Math.abs(h - y) < 0.6 ? Math.max(h, y - 0.1) : y; };
  for (const c of caps) {
    const w = Math.hypot(c.bx - c.ax, c.bz - c.az), ux = (c.bx - c.ax) / w, uz = (c.bz - c.az) / w, yaw = Math.atan2(c.nx, c.nz);   // local +Z faces the driver coming up to it
    const at = (f, dn) => ({ x: c.ax + (c.bx - c.ax) * f + c.nx * dn, z: c.az + (c.bz - c.az) * f + c.nz * dn });
    // barricades shoulder to shoulder across the whole width, 1.32 m apart, a little irregular (set down by hand)
    const nB = Math.max(2, Math.floor((w - 0.4) / 1.32));
    for (let k = 0; k < nB; k++) {
      const f = ((w - nB * 1.32) / 2 + 0.66 + k * 1.32) / w, j = Math.sin(k * 7.3 + c.i) * 0.06, p = at(Math.min(0.97, Math.max(0.03, f)), 0.4 + j);
      const y = gy(p.x, p.z, c.y); place(sets.bar, p.x, y, p.z, yaw + Math.sin(k * 3.1 + c.i) * 0.04);
      if (k % 2 === 0) place(sets.lamp, p.x + ux * 0.4, y, p.z + uz * 0.4, yaw);
    }
    // cones 3.2 m out, every ~1.9 m, cone bars between neighbours
    const nC = Math.max(3, Math.round((w - 1.2) / 1.9) + 1), cones = [];
    for (let k = 0; k < nC; k++) { const p = at(0.6 / w + k * (w - 1.2) / w / (nC - 1), 3.2 + Math.sin(k * 5.7 + c.i) * 0.08); const y = gy(p.x, p.z, c.y); cones.push([p.x, y, p.z]); place(sets.cone, p.x, y, p.z, yaw + k * 1.3); }
    for (let k = 0; k + 1 < cones.length; k++) {
      const a = cones[k], b = cones[k + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]);
      Q.setFromAxisAngle(UP, Math.atan2(b[0] - a[0], b[2] - a[2])); sets.cbar.push(new THREE.Matrix4().compose(V.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.6, (a[2] + b[2]) / 2), Q, S.set(1, 1, L)));
    }
    // the sign board in the middle, between the cones and the barricades; the arrow board in the driver's left lane
    { const p = at(0.5, 1.7); place(sets.board, p.x, gy(p.x, p.z, c.y), p.z, yaw); }
    { const lx = -c.nz, lz = c.nx, side = (ux * lx + uz * lz) > 0 ? 1 : 0, p = at(side ? 0.8 : 0.2, 6.5); place(sets.arrow, p.x, gy(p.x, p.z, c.y), p.z, yaw + 0.06); }
  }

  // ---- parts (local: x across, +z toward the driver, y up from the ground)
  const white = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.55, metalness: 0.05 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.6, metalness: 0.5 });
  const stripe = new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.5, metalness: 0 });
  const coneM = new THREE.MeshStandardMaterial({ map: coneTex(), roughness: 0.45, metalness: 0 });
  const baseM = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.85 });
  const barT = barTex(); barT.repeat.set(1, 1);
  const barM = new THREE.MeshStandardMaterial({ map: barT, roughness: 0.45 });
  const boardM = new THREE.MeshStandardMaterial({ map: boardTex(), roughness: 0.5 });
  const lensM = new THREE.MeshStandardMaterial({ color: 0x3a2a08, emissive: new THREE.Color(0xffa018), emissiveIntensity: 0, roughness: 0.3, toneMapped: false });
  const ledM = new THREE.MeshStandardMaterial({ map: arrowTex(false), emissiveMap: arrowTex(true), emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, roughness: 0.4, toneMapped: false });

  // A-frame barricade: legs splayed fore and aft at each end, two boards
  const legs = [];
  for (const x of [-0.6, 0.6]) for (const sz of [-1, 1]) legs.push([x, 0.4, sz * 0.13, 0.05, 0.84, 0.035, sz * 0.32, 0, 0]);
  for (const x of [-0.6, 0.6]) legs.push([x, 0.05, 0, 0.06, 0.04, 0.58]);   // feet
  const barLegs = boxes(legs), barBoards = boxes([[0, 0.7, 0.03, 1.22, 0.24, 0.03], [0, 0.7, -0.03, 1.22, 0.24, 0.03], [0, 0.36, 0.1, 1.22, 0.15, 0.025], [0, 0.36, -0.1, 1.22, 0.15, 0.025]]);
  const lampBody = boxes([[0, 0.86, 0, 0.13, 0.09, 0.07], [0, 0.82, 0, 0.04, 0.06, 0.12]]);
  const lampLens = new THREE.CylinderGeometry(0.052, 0.052, 0.03, 16); lampLens.rotateX(Math.PI / 2); lampLens.translate(0, 0.865, 0.045);
  const lampLens2 = lampLens.clone(); lampLens2.translate(0, 0, -0.09);
  // cone: a lathe (0.7 m), square base, the top collar the bar sits in
  const prof = [[0.0, 0.035], [0.17, 0.035], [0.155, 0.1], [0.04, 0.66], [0.032, 0.7], [0.0, 0.705]].map(([r, y]) => new THREE.Vector2(r, y));
  const coneG = new THREE.LatheGeometry(prof, 18); { const uv = coneG.attributes.uv, p = coneG.attributes.position; for (let k = 0; k < uv.count; k++) uv.setY(k, p.getY(k) / 0.7); }
  const coneBase = boxes([[0, 0.018, 0, 0.38, 0.036, 0.38]]);
  const cbarG = new THREE.CylinderGeometry(0.022, 0.022, 1, 8, 1); cbarG.rotateX(Math.PI / 2);
  { const uv = cbarG.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getY(k) * 5); }   // bands every 20 cm along a 1 m bar
  // sign stand: two white posts on feet with the board between them (board 0.55 x 1.4 m, its foot 0.45 m up)
  const standG = boxes([[-0.3, 1.05, -0.04, 0.04, 2.1, 0.04], [0.3, 1.05, -0.04, 0.04, 2.1, 0.04], [-0.3, 0.02, -0.04, 0.06, 0.04, 0.7], [0.3, 0.02, -0.04, 0.06, 0.04, 0.7], [0, 1.9, -0.05, 0.64, 0.04, 0.03], [0, 0.42, -0.05, 0.64, 0.04, 0.03]]);
  const boardG = new THREE.PlaneGeometry(0.55, 1.4); boardG.translate(0, 1.15, 0);
  const boardBack = boxes([[0, 1.15, -0.012, 0.56, 1.41, 0.02]]);
  // LED arrow board: a 1.0 m panel 1.1 m up on a tripod stand with its battery box
  const arrowFrame = boxes([[0, 1.6, -0.04, 1.06, 1.06, 0.07], [0, 0.55, -0.06, 0.06, 1.1, 0.06], [-0.4, 0.4, -0.35, 0.05, 0.9, 0.05, -0.55, 0, 0.35], [0.4, 0.4, -0.35, 0.05, 0.9, 0.05, -0.55, 0, -0.35], [0, 0.17, -0.25, 0.42, 0.34, 0.28]]);
  const arrowFace = new THREE.PlaneGeometry(1.0, 1.0); arrowFace.translate(0, 1.6, 0.0);

  const root = new THREE.Group(); root.name = 'jp:closure'; let tris = 0;
  const inst = (geo, mat, list, cast = true) => {
    if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, k) => im.setMatrixAt(k, m));
    im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false; root.add(im); tris += (geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3) * list.length;
    return im;
  };
  const P = {
    bar: [inst(barLegs, white, sets.bar), inst(barBoards, stripe, sets.bar)], lamp: [inst(lampBody, baseM, sets.lamp), inst(merge([lampLens, lampLens2]), lensM, sets.lamp, false)],
    cone: [inst(coneG, coneM, sets.cone), inst(coneBase, baseM, sets.cone)], cbar: [inst(cbarG, barM, sets.cbar)],
    board: [inst(standG, white, sets.board), inst(boardG, boardM, sets.board), inst(boardBack, grey, sets.board)], arrow: [inst(arrowFrame, grey, sets.arrow), inst(arrowFace, ledM, sets.arrow, false)],
  };
  level.root.add(root);
  // [gapB] rigid bodies: each body drives the instances of its own parts (and a barricade the lamp clipped on it)
  const W = propsFor(level), Mb = new THREE.Matrix4(), Mt = new THREE.Matrix4(), _o = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), one = new THREE.Vector3(1, 1, 1);
  for (const l of Object.values(P)) for (const im of l) if (im) W.meshes.add(im);
  const lampOf = sets.lamp.map((m) => { const lp = new THREE.Vector3().setFromMatrixPosition(m); let best = -1, bd = 1; sets.bar.forEach((b, k) => { const d = lp.distanceTo(new THREE.Vector3().setFromMatrixPosition(b)); if (d < bd) { bd = d; best = k; } }); return best; });
  const lampRel = sets.lamp.map((m, i) => lampOf[i] < 0 ? null : new THREE.Matrix4().copy(sets.bar[lampOf[i]]).invert().multiply(m));
  const barsOfCone = sets.cone.map(() => []); sets.cbar.forEach((m, j) => { const cp = new THREE.Vector3().setFromMatrixPosition(m); sets.cone.forEach((c, k) => { const q = new THREE.Vector3().setFromMatrixPosition(c); if (Math.hypot(q.x - cp.x, q.z - cp.z) < 1.3) barsOfCone[k].push(j); }); });
  const coneBodies = [];
  const pose = (b) => { _o.set(0, -b.hh, 0).applyQuaternion(b.q); return Mb.compose(_o.set(b.x + _o.x, b.cy + _o.y, b.z + _o.z), b.q, one); };
  const put = (ims, k, m) => { for (const im of ims) if (im) { im.setMatrixAt(k, m); im.userData.dirty = true; } };
  const body = (kind, m, list, k, o, parts, extra) => {
    const e = list[k], p = new THREE.Vector3().setFromMatrixPosition(e), yaw = Math.atan2(e.elements[8], e.elements[10]);
    const b = W.add({ kind, shape: o.shape, r: o.r, cr: o.r, hx: o.hx, hz: o.hz, hh: o.hh, chh: o.hh, cyl: o.shape === 'circle', x: p.x, y: p.y, z: p.z, yaw, m, canFly: o.fly, mesh: parts[0],
      sync: (bb) => { const M = pose(bb); put(parts, k, M); if (extra) extra(bb, M); } });
    return b;
  };
  sets.bar.forEach((_, k) => body('block', 12, sets.bar, k, { shape: 'box', hx: 0.66, hz: 0.3, hh: 0.45, fly: true }, P.bar, (bb, M) => {
    sets.lamp.forEach((m, i) => { if (lampOf[i] === k) put(P.lamp, i, Mt.copy(M).multiply(lampRel[i])); });
  }));
  sets.cone.forEach((_, k) => coneBodies.push(body('cone', 3.2, sets.cone, k, { shape: 'circle', r: 0.19, hh: 0.36, fly: true }, P.cone, (bb) => {
    const moved = Math.hypot(bb.x - bb.home.x, bb.z - bb.home.z) > 0.04 || bb.fly;
    for (const j of barsOfCone[k]) { const other = coneBodies.find((c, i) => i !== k && barsOfCone[i].includes(j)); const om = other && (Math.hypot(other.x - other.home.x, other.z - other.home.z) > 0.04 || other.fly); put(P.cbar, j, moved || om ? ZERO : sets.cbar[j]); }
  })));
  sets.board.forEach((_, k) => body('block', 18, sets.board, k, { shape: 'box', hx: 0.36, hz: 0.38, hh: 1.0, fly: false }, P.board));
  sets.arrow.forEach((_, k) => body('block', 35, sets.arrow, k, { shape: 'box', hx: 0.55, hz: 0.45, hh: 0.9, fly: false }, P.arrow));
  // the lamps flash 1 Hz (a short bright pulse), the arrow board 0.6 s on / 0.4 s off
  level.updaters.push((dt, t) => {
    t = t || 0; const ph = t % 1;
    lensM.emissiveIntensity = ph < 0.18 ? 9 : ph < 0.26 ? 9 * (1 - (ph - 0.18) / 0.08) : 0.05;
    const pa = t % 1; ledM.emissiveIntensity = pa < 0.6 ? 7 * Math.min(1, pa / 0.04) : 0;
  });
  return { barricades: sets.bar.length, cones: sets.cone.length, lamps: sets.lamp.length, boards: sets.board.length, arrows: sets.arrow.length, tris: Math.round(tris) };
}
