// [karstv9] China's road warning signs (GB 5768.2 警告标志) ahead of the blind hairpins and sharp bends of Karst Peaks (the user:
// "place the warning signs this country actually uses"): an equilateral triangle, apex up, yellow, with a black border band
// and the black pictogram, 90 cm a side on a galvanized post, its lower edge 1.6 m up:
//   向左 / 向右急弯路 (sharp curve left / right): the arrow up the plate bending hard over to that side
//   向左 / 向右回头弯 (hairpin left / right): the arrow up, round a U and back down (the switchbacks of the ladders)
// Placed 50-80 m before each bend's apex on the right of the road (traffic drives on the right), facing it, 1.3 m beyond the
// edge where the ground is there to stand on (else on the left), with a post collider.
import * as THREE from 'three';

const TEX = new Map();
// kind: 'curveL' | 'curveR' | 'hairL' | 'hairR'
function signTexture(kind) {
  if (TEX.has(kind)) return TEX.get(kind);
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const A = [N / 2, 18], B = [N - 14, N - 40], Cc = [14, N - 40];   // the triangle (apex up) in the square
  const tri = (inset) => { const cx = N / 2, cy = (A[1] + B[1] + Cc[1]) / 3, f = (p) => [cx + (p[0] - cx) * (1 - inset), cy + (p[1] - cy) * (1 - inset)];
    const a = f(A), b = f(B), d = f(Cc); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...d); g.closePath(); };
  g.clearRect(0, 0, N, N);
  g.lineJoin = 'round'; g.fillStyle = '#16120c'; tri(0); g.fill();                 // the black border band
  g.fillStyle = '#f2c21b'; tri(0.16); g.fill();                                   // the yellow field (retroreflective sheeting)
  g.strokeStyle = '#16120c'; g.fillStyle = '#16120c'; g.lineWidth = 30; g.lineCap = 'butt';
  const m = kind.endsWith('L') ? -1 : 1, X = (x) => N / 2 + m * x;
  const head = (x, y, ang) => { g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, -34); g.lineTo(30, 14); g.lineTo(-30, 14); g.closePath(); g.fill(); g.restore(); };
  g.beginPath();
  if (kind.startsWith('curve')) {   // up from the base, then hard over to the side
    g.moveTo(X(-18), N - 92); g.lineTo(X(-18), 300); g.quadraticCurveTo(X(-18), 236, X(40), 236); g.lineTo(X(58), 236); g.stroke();
    head(X(80), 236, m * Math.PI / 2);
  } else {   // a hairpin: up, round a tight U, back down
    g.moveTo(X(-40), N - 92); g.lineTo(X(-40), 250); g.arc(X(8), 250, 48, Math.PI, 0, m < 0); g.lineTo(X(56), 316); g.stroke();
    head(X(56), 338, Math.PI);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; TEX.set(kind, t); return t;
}

// the plate (a triangle 0.9 m a side, apex up, its centroid at the origin, facing +z), its back, the post (0..top)
function plateGeo(side) {
  const h = side * Math.sqrt(3) / 2, cy = h / 3, P = [-side / 2, -cy, 0, side / 2, -cy, 0, 0, h - cy, 0];
  // uv: the texture's triangle (A at (0.5, 1 - 18/512), B, C near the bottom corners)
  const UV = [14 / 512, 40 / 512, (512 - 14) / 512, 40 / 512, 0.5, 1 - 18 / 512];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex([0, 1, 2]); g.computeVertexNormals(); return g;
}

// bends: [{ s (apex), sd (+1 right turn, -1 left), kind }]; returns the count placed
export function karstWarningSigns(level, bends) {
  const tr = level.track, road = level.road, T = level.terrain, root = new THREE.Group(); root.name = 'karst:signs';
  const side = 0.9, post = new THREE.CylinderGeometry(0.038, 0.038, 1, 10).translate(0, 0.5, 0), back = plateGeo(side * 0.995);
  const mPost = new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: 0.45, metalness: 0.7 }); mPost.name = 'karst:sign-post';
  const mBack = new THREE.MeshStandardMaterial({ color: 0x8a8c8e, roughness: 0.55, metalness: 0.6, side: THREE.BackSide }); mBack.name = 'karst:sign-back';
  const plates = new Map(); let n = 0;
  for (const b of bends) {
    const s = b.s - b.lead; if (s < road.sStart + 10) continue;
    // the right of the road (traffic keeps right), else the left, where there is ground at the road's level to stand on
    let place = null;
    for (const sd of [1, -1]) { const t = sd * (tr.val('rw', s) + 1.3), p = road.pose(s, t), h = T.height(p.x, p.z), y = tr.y(s);
      if (h > y - 0.8 && h < y + 2.5 && !(level.karstOverKeep && level.karstOverKeep(p.x, p.z))) { place = { p, h, sd }; break; } }
    if (!place) continue;
    const hd = tr.heading(s), yaw = hd + Math.PI;   // facing the oncoming traffic (back along the road)
    const g = new THREE.Group(); g.position.set(place.p.x, place.h - 0.25, place.p.z); g.rotation.y = yaw;
    const top = 1.6 + side * 0.866 + 0.08 + 0.25;
    const pm = new THREE.Mesh(post, mPost); pm.scale.set(1, top, 1); pm.position.z = -0.05; g.add(pm);
    let mt = plates.get(b.kind); if (!mt) { mt = new THREE.MeshStandardMaterial({ map: signTexture(b.kind), roughness: 0.5, metalness: 0, transparent: false, alphaTest: 0.5, color: 0xffffff }); mt.name = 'karst:sign-face'; plates.set(b.kind, mt); }
    const y0 = 0.25 + 1.6 + side * Math.sqrt(3) / 6;   // its centroid: the lower edge 1.6 m over the ground
    const face = new THREE.Mesh(plateGeo(side), mt); face.position.set(0, y0, 0); g.add(face);
    const bk = new THREE.Mesh(back, mBack); bk.position.set(0, y0, -0.012); g.add(bk);
    for (const m of [pm, face, bk]) { m.castShadow = true; m.receiveShadow = true; }
    root.add(g); level.solids.push({ x: place.p.x, z: place.p.z, r: 0.12, rigid: true }); n++;
  }
  level.root.add(root);
  return n;
}

// the bends that get a sign: a hairpin where the course turns more than 120 degrees within 70 m, a sharp curve where it turns
// more than 55 degrees within 40 m (one sign a bend, the apex where it turns fastest), never on the structures
export function karstBends(tr, road, skip) {
  // the course's turning, integrated over 2 m steps (a 180-degree window would wrap: the sign of a hairpin's turn is lost)
  const ds = 2, s0 = road.sStart, n = Math.floor((road.sFinish - s0) / ds), k = new Float32Array(n);
  for (let i = 0; i < n; i++) { const s = s0 + i * ds; let d = tr.heading(s + ds) - tr.heading(s); k[i] = Math.atan2(Math.sin(d), Math.cos(d)); }
  const turn = (a, b) => { let t = 0; for (let i = Math.max(0, Math.floor((a - s0) / ds)); i < Math.min(n, Math.floor((b - s0) / ds)); i++) t += k[i]; return t; };
  const out = []; let last = -1e9;
  for (let s = s0 + 60; s < road.sFinish - 20; s += ds) {
    if (skip(s)) continue;
    const hp = turn(s - 35, s + 35), sh = turn(s - 20, s + 20), hair = Math.abs(hp) > 2.4, sharp = Math.abs(sh) > 0.96;
    if (!hair && !sharp) continue;
    let best = s, bk = 0; for (let q = s; q < s + 40; q += ds) { const c = Math.abs(turn(q - 4, q + 4)); if (c > bk) { bk = c; best = q; } }   // the apex: the fastest turning within 40 m on
    if (best - last < 50) { s = best + 20; continue; }   // (each hairpin of a ladder its own sign: they are 90 m apart)
    const t = turn(best - 30, best + 30), isHair = Math.abs(t) > 2.4, kind = (isHair ? 'hair' : 'curve') + (t > 0 ? 'L' : 'R');   // (the heading rises in a left turn)
    out.push({ s: best, kind, lead: Math.max(25, Math.min(55 + Math.min(25, Math.abs(t) * 7), best - last - 22)) }); last = best; s = best + 40;   // (on a ladder: on the leg out of the bend before)
  }
  return out;
}
