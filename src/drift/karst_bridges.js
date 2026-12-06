// [karst] Karst Peaks' structures and their collision lines:
//  - the IMMORTAL BRIDGE: a dressed-stone arch (one semi-elliptic barrel vault, solid spandrels, a projecting ring of
//    voussoirs, coped parapets) from the mountain to the gate pillar; the parapets' inner faces are the walls
//  - the GATE: the pillar the arch lands on, its top a forest cleared for the road, two rock fins either side of the road
//  - the NEEDLE: a bare concrete viaduct on tall slender piers, nothing at its edges but a 12 cm lip (drive off = reset)
//  - the CLOUD VIADUCT and the SKY BRIDGE: concrete box decks, steel railings (walls), piers into the mist; the Sky Bridge
//    is a concrete deck arch (two ribs, spandrel columns)
//  - the coil's and the ledge's edges: the rock wall at the inner edge, a stone curb or nothing outside
import * as THREE from 'three';
import { columnGeo, capGeo, ledgeGeo, mergeGeos, genome, natR, KN } from './karst_pillars.js';
import { chainCompile } from '../run/atmos.js';
import { carvedMaterial, postGeo, panelGeo, cPostGeo, cRailGeo, lanternGeo, railRun, instanced, mergeParts, postGeoLo, panelGeoLo, cPostGeoLo, cRailGeoLo } from './karst_kit.js';
// [kperf] the railings' parts in spatial chunks with plain-box stand-ins from 60 m (karst_kit.js instanced lods)
const LOD_POST = () => [[postGeoLo(), 60]], LOD_PANEL = () => [[panelGeoLo(), 60]], LOD_CPOST = () => [[cPostGeoLo(0.82), 60]], LOD_CRAIL = () => [[cRailGeoLo(2.3), 60], [cRailGeoLo(2.3, false), 180]];
import { karstFloor } from './karst_terrain.js';
import { KARST_GALLERY } from './maps_karst.js';

const merge = (list) => { const out = []; for (const g of [...list].sort((a, b) => a.s0 - b.s0)) { const p = out[out.length - 1]; if (p && g.s0 <= p.s1 + 1) p.s1 = Math.max(p.s1, g.s1); else out.push({ s0: g.s0, s1: g.s1, tag: g.tag }); } return out; };
const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// faces swept along the road: face(s) -> [[t, y, shade], ...] (absolute y); one strip per face, u along the road, v along the profile
export function sweepFaces(tr, s0, s1, ds, faces, uv = 1 / 3) {
  const pos = [], uvs = [], col = [], idx = [];
  for (const face of faces) {
    let prev = -1, P0 = null;
    for (let s = s0; s <= s1 + 1e-6; s += ds) {
      const h = tr.heading(s), rx = -Math.cos(h), rz = Math.sin(h), cx = tr.x(s), cz = tr.z(s), prof = face(s);
      if (!prof) { prev = -1; continue; }
      const base = pos.length / 3; let run = 0;
      prof.forEach(([t, y, sh = 1], k) => { if (k) run += Math.hypot(t - prof[k - 1][0], y - prof[k - 1][1]); pos.push(cx + rx * t, y, cz + rz * t); uvs.push(s * uv, (face.v === 'y' ? y : run) * uv); col.push(sh, sh, sh); });
      if (prev >= 0 && P0 === prof.length) for (let k = 0; k < prof.length - 1; k++) { const a = prev + k, b = a + 1, c = base + k, d = c + 1; idx.push(a, c, b, b, c, d); }
      prev = base; P0 = prof.length;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
export const face = (fn, v) => { fn.v = v; return fn; };

export async function buildKarstBridges(level, A, ctx) {
  const tr = level.track, road = level.road, ds = tr.ds, out = {};
  const tags = (n) => merge((tr.tags || []).filter((g) => g.tag === n));
  const floorAt = (x, z) => karstFloor(x, z, ctx.floor);
  const iOf = (s) => Math.round(s / ds);
  const rwAt = (s) => tr.val('rw', s);
  const add = (geo, mat, name, cast = true) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = cast; m.receiveShadow = true; level.root.add(m); return m; };
  const [stoneT, concT, ashT, detT] = await Promise.all([A.loadTexSet('karst_stone', { aniso: 12 }), A.loadTexSet('concrete'), A.loadTexSet('karst_ashlar', { aniso: 12 }), A.loadTexSet('karst_rockd', { aniso: 12 })]);
  // [karstv2] the arch's spandrels in coursed grey-green stone (castle_wall_varriation), the plinths, copings and curbs in
  // dressed ashlar; both with the weathering below (and the drain spouts' stains on the spandrels)
  const stoneMat = (T, name) => { const m = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, roughnessMap: T.armMap, aoMap: null, color: 0xd8d6d0, roughness: 1, metalness: 0, vertexColors: true, side: THREE.DoubleSide }); m.name = name; m.normalScale.setScalar(1.5); return m; };
  const mStone = stoneMat(stoneT, 'karst:stone'), mAsh = stoneMat(ashT, 'karst:ashlar');
  // [karstv2] carved granite (balustrades, lanterns, spouts) and cast concrete (decks, piers, railings): world-space triplanar
  const mCarved = carvedMaterial(detT, { name: 'karst:carved', tile: 1.4, tint: 0x6e706a });
  const mCRail = carvedMaterial(concT, { name: 'karst:conc-rail', tile: 2.2, tint: 0x8a8984, mossK: 0.7, streakK: 1.2 });
  // [karst] weathering: dark rain stains running down from the coping and the joints, green algae and moss low on the faces
  // and on everything that faces up (the coping, the vault's crown, the ledges of the ring), lichen blotches, damp toward
  // the springings
  for (const mS of [mStone, mAsh]) chainCompile(mS, (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW; varying vec3 vKN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKW = (modelMatrix * vec4(transformed, 1.0)).xyz; vKN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.uniforms.uKSpout = mS.userData.spout || (mS.userData.spout = { value: 0 }); sh.uniforms.uKSpoutOn = { value: mS === mStone ? 1 : 0 };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW; varying vec3 vKN; uniform float uKSpout, uKSpoutOn;\n' + KN)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 n = normalize(vKN); float h = dot(vKW.xz, vec2(0.7, 0.7));
          float streak = kF(vec2(h * 0.9 + vKW.y * 0.02, vKW.y * 0.035)) * (1.0 - abs(n.y));
          diffuseColor.rgb *= mix(1.0, 0.45, smoothstep(0.52, 0.8, streak));
          // [karstv2] the drain spouts (every 8 m of road, karst_bridges.js) each leave a black-green stain down the face
          { float sp = mod(vMapUv.x * 4.2 + 4.0, 8.0) - 4.0, sw = exp(-sp * sp / (0.09 + 0.02 * kF(vKW.xz + vKW.y * 0.3))) * step(0.3, 1.0 - abs(n.y));
            diffuseColor.rgb *= 1.0 - 0.6 * sw * smoothstep(0.35, 0.6, kF(vec2(sp * 3.0, vKW.y * 0.12)) + 0.3) * (1.0 - smoothstep(4.0, 26.0, uKSpout - vKW.y)) * uKSpoutOn; }
          float moss = clamp(smoothstep(0.35, 0.8, n.y) * 0.9 + (1.0 - abs(n.y)) * smoothstep(0.55, 0.85, kF(vKW.xz * 0.2 + vKW.y * 0.15)) * 0.7, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.22, 0.07) * (0.7 + 0.6 * kF(vKW.xz * 1.3 + vKW.y)), moss * 0.85);
          float lich = smoothstep(0.62, 0.72, kF(vKW.xz * 0.9 + vKW.y * 0.8 + 11.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.56, 0.5), lich * 0.4);
          diffuseColor.rgb *= 0.78; }`);
  }, 'karst-stone-v2');
  const mConc = carvedMaterial(concT, { name: 'karst:concrete', tile: 3.2, tint: 0x7e7e78, mossK: 0.8, streakK: 1.3, vertexColors: true }); mConc.side = THREE.DoubleSide;
  const mConcB = carvedMaterial(concT, { name: 'karst:concrete-piers', tile: 3.2, tint: 0x7e7e78, mossK: 0.8, streakK: 1.4 });   // [karstv2] the instanced boxes have no vertex colours (with them they drew black)   // [karstv2] triplanar: the piers' and decks' concrete no longer stretched over a 300 m box
  const mSteel = new THREE.MeshStandardMaterial({ color: 0x5d6266, roughness: 0.5, metalness: 0.7 }); mSteel.name = 'karst:steel';
  const mPaint = new THREE.MeshStandardMaterial({ color: 0xd8d4c4, roughness: 0.55, metalness: 0.3 }); mPaint.name = 'karst:rail-paint';
  const boxes = [];   // [x, y, z, sx, sy, sz, yaw, mat]
  const box = (x, y, z, sx, sy, sz, yaw, mat) => boxes.push([x, y, z, sx, sy, sz, yaw, mat]);
  const pose = (s, t) => road.pose(s, t, {});

  // ---------------------------------------------------------------- the Immortal Bridge (stone arch) and the gate
  const arch = tags('arch')[0], gate = tags('gate')[0];
  if (arch) {
    const sA = arch.s0, sB = arch.s1, L = sB - sA, sm = (sA + sB) / 2, rise = Math.min(52, L * 0.4), yD = (s) => tr.y(s);
    const crown = 2.6, ySpring = Math.min(yD(sA), yD(sB)) - crown - rise;
    const yI = (s) => { const u = (s - sm) / (L / 2); return Math.abs(u) >= 1 ? ySpring - 40 : ySpring + rise * Math.sqrt(1 - u * u); };
    const ein = (s) => rwAt(s) + 0.25, eout = (s) => ein(s) + 0.55, PH = 0.95;
    const sa = sA - 10, sb = (gate ? gate.s0 : sB) + 2;
    const grime = (y, yr) => 0.62 + 0.38 * ss(yr - 60, yr - 4, y);
    const faces = [], vfaces = [], plinth = [];
    // [karstv2] open spandrels (the user's reference picture: small arches over the haunches, like Zhaozhou Bridge): three
    // stilted round-headed openings over each haunch, through the bridge's width, the masonry 1.7 m deep over their crowns
    const ops = [];
    if (L > 80) for (const sg of [-1, 1]) for (const [uc, wf] of [[0.875, 0.066], [0.715, 0.06], [0.565, 0.052]]) {
      const c = sm + sg * uc * L / 2, w = wf * L / 2; let yF = -1e9; for (let s = c - w; s <= c + w; s += 0.5) yF = Math.max(yF, yI(s) + 3.4);
      const yS = Math.min(yD(c - w), yD(c + w)) - 0.3 - 1.7 - w; if (yS - yF > 1.2) ops.push({ c, w, yF, yS });
    }
    const opAt = (s) => ops.find((o) => Math.abs(s - o.c) < o.w);
    const hA = (s) => { const o = opAt(s); return o ? o.yS + Math.sqrt(Math.max(0, o.w * o.w - (s - o.c) ** 2)) : Math.max(yI(s), ySpring - 40); };
    for (const sd of [-1, 1]) {
      // spandrel face: from under the string course down to the vault (or deep into the rock past the springings); over an
      // opening down to its arch, and again from its sill down to the vault
      faces.push(face((s) => { const yr = yD(s), e = eout(s), y0 = hA(s), top = [sd * e, yr - 0.3, 0.9], bot = [sd * e, y0, grime(y0, yr)]; return sd < 0 ? [top, bot] : [bot, top]; }, 'y'));
      faces.push(face((s) => { const o = opAt(s); if (!o) return null; const yr = yD(s), e = eout(s), y0 = Math.max(yI(s), ySpring - 40), top = [sd * e, o.yF, 0.8], bot = [sd * e, y0, grime(y0, yr)]; return sd < 0 ? [top, bot] : [bot, top]; }, 'y'));
      // [karstv2] the ring of voussoirs standing 20 cm proud of the face along the vault, 2.3 m deep (its joints drawn by
      // the voussoir material at equal angles round the ellipse, the keystone at the crown)
      vfaces.push(face((s) => { const u = (s - sm) / (L / 2); if (Math.abs(u) > 0.995) return null; const y = yI(s), e = eout(s) + 0.2, sh = 0.85; const r = [[sd * (e - 0.2), y + 2.4, sh], [sd * (e - 0.02), y + 2.36, sh], [sd * e, y + 2.25, sh], [sd * e, y - 0.02, sh * 0.85], [sd * (e - 0.2), y - 0.02, sh * 0.75]]; return sd < 0 ? r : r.reverse(); }, 'y'));
      // [karstv2] a string course at deck level (projecting 12 cm), the ashlar plinth the balustrade stands on; its inner
      // face (ein) is the wall
      plinth.push(face((s) => { const yr = yD(s), a = ein(s), b = eout(s); const r = [[sd * b, yr - 0.32, 0.8], [sd * (b + 0.12), yr - 0.29, 0.85], [sd * (b + 0.12), yr - 0.07, 0.95], [sd * b, yr - 0.04, 0.9], [sd * b, yr + 0.24, 0.95], [sd * (b - 0.03), yr + 0.27, 1], [sd * (a + 0.03), yr + 0.27, 1], [sd * a, yr + 0.24, 0.95], [sd * a, yr - 0.04, 0.72]]; return sd < 0 ? r.reverse() : r; }, 'y'));
    }
    // the vault's underside (the soffit), across between the faces
    vfaces.push(face((s) => { const u = (s - sm) / (L / 2); if (Math.abs(u) > 0.995) return null; const y = yI(s), e = eout(s), sh = 0.6; return [[-e, y, sh], [-e * 0.5, y + 0.03, sh * 0.85], [0, y + 0.05, sh * 0.8], [e * 0.5, y + 0.03, sh * 0.85], [e, y, sh]]; }));
    // the openings' arched soffits and sills across the width (shaded dark: the bridge's damp inside)
    faces.push(face((s) => { const o = opAt(s); if (!o) return null; const y = hA(s), e = eout(s); return [[-e, y, 0.5], [e, y, 0.5]]; }));
    faces.push(face((s) => { const o = opAt(s); if (!o) return null; const e = eout(s); return [[e, o.yF, 0.55], [-e, o.yF, 0.55]]; }));
    add(sweepFaces(tr, sa, sb, 0.25, faces, 1 / 4.2), mStone, 'karst:arch');
    if (ops.length) {   // the jambs: vertical faces across the width at each side of every opening, sill to springing
      const P = [], UV = [], C = [], I = [];
      for (const o of ops) for (const s of [o.c - o.w, o.c + o.w]) {
        const e = eout(s), b = P.length / 3, A0 = pose(s, -e), B0 = pose(s, e);
        for (const [p, y, t] of [[A0, o.yF, -e], [B0, o.yF, e], [A0, o.yS, -e], [B0, o.yS, e]]) { P.push(p.x, y, p.z); UV.push(t / 4.2, y / 4.2); C.push(0.5, 0.5, 0.5); }
        I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
      add(g, mStone, 'karst:arch-jambs');
    }
    mStone.userData.spout = mStone.userData.spout || { value: 0 }; mStone.userData.spout.value = yD(sm) - 0.45;
    const mVouss = carvedMaterial(detT, { name: 'karst:voussoir', tile: 1.3, tint: 0x8c8d86, mossK: 0.8, vouss: { sm, half: L / 2, rise, ySpring, uvS: 1 / 4.2, n: 170 } });
    { const vg = sweepFaces(tr, sa, sb, 1, vfaces, 1 / 4.2); vg.setAttribute('kUv', vg.attributes.uv); add(vg, mVouss, 'karst:arch-ring'); }
    add(sweepFaces(tr, sa, sb, 1, plinth, 1 / 2.4), mAsh, 'karst:arch-plinth');
    // the springing on the mountain side grows out of a rock buttress (the far one lands on the gate pillar)
    { const p = pose(sA - 6, 0), Gb = genome(55, { poly: true }), yTb = yD(sA) - 3, yBb = floorAt(p.x, p.z) - 10, bc = columnGeo(Gb, 13, yBb, yTb, 48, 1.8);
      add(bc.geo, ctx.mRock, 'karst:arch-buttress').position.set(p.x, 0, p.z); ctx.hero.push({ x: p.x, z: p.z, r: 24 }); ctx.heroColsX = { x: p.x, z: p.z, G: Gb, R: 13, y0: yBb + 30, yT: yTb - 6 }; }
    // plants in the joints and on the ledges of the faces, ferns hanging from the coping
    ctx.archCling = [];
    for (let s = sA + 3; s < sB - 3; s += 2.2) for (const sd of [-1, 1]) {
      const h = tr.heading(s), ob = Math.atan2(Math.sin(h) * sd, -Math.cos(h) * sd);   // outward bearing (atan2(z, x) of the outward normal)
      const r1 = Math.sin(s * 12.9898 + sd * 78.233) * 43758.5453, u = r1 - Math.floor(r1), r2 = (Math.sin(s * 3.3 + sd) * 9137.1) % 1, v = Math.abs(r2);
      const y0 = Math.max(yI(s), ySpring), yr = yD(s);
      if (u < 0.3) { const p = pose(s, sd * (eout(s) - 0.08)); ctx.archCling.push([p.x, yr + 0.22, p.z, ob, 1, 1.2 + v * 1.0, 1.4 + v * 0.4]); }   // ferns out of the plinth's outer edge, hanging over the string course ([karstv2] the balustrade stands on it)
      if (u > 0.6) { const y = y0 + 1 + v * (yr - y0 - 2), p = pose(s, sd * (eout(s) - 0.2)), op = opAt(s); if (op && y > op.yF - 0.5 && y < hA(s) + 0.5) continue; ctx.archCling.push([p.x, y, p.z, ob, v < 0.6 ? 0 : 1, v < 0.6 ? 1.2 + v * 1.4 : 1.6 + v * 1.2, 0.4 + v * 0.5]); }
    }
    // the deck slab under the road between the parapets (covers the gap to the road's skirt)
    add(sweepFaces(tr, sa, sb, 2, [face((s) => { const e = ein(s), y = yD(s) - 0.03; return [[e, y, 0.6], [-e, y, 0.6]]; })], 1 / 2.6), mStone, 'karst:arch-deck', false);
    road.wallLine(iOf(sa), iOf(sb), (i) => road.rw[i] + 0.25); road.deckEdge(sa, sb, 0);   // the parapets' inner faces are the walls
    out.arch = { span: Math.round(L), rise: Math.round(rise), spring: Math.round(yD(sm) - ySpring) };
  }
  if (gate) {
    // the gate pillar: its top under the road, the arch landing on its side; a cleft between two rock fins on its top
    const sm = (gate.s0 + gate.s1) / 2, c = pose(sm, 0), yT = tr.y(sm) - 0.35, R = Math.max(22, (gate.s1 - gate.s0) / 2 + 4), G = genome(77, { poly: true }); G.poly.w = 0.6;   // [karstv4] jointed, not a cylinder
    const yB = floorAt(c.x, c.z) - 15, col = columnGeo(G, R, yB, yT, 72, 1.6);
    add(col.geo, ctx.mRock, 'karst:gate-pillar').position.set(c.x, 0, c.z);
    // the forest on its top, cleared 2 m beyond the parapets for the road
    const cap = mergeGeos([capGeo(col.rim, yT, 31, { crown: 0.7, drape: 4, rings: 14 }), ledgeGeo(G, R, yB, yT - 30, 32, { rate: 1.8, detail: 1, max: 300 })]), cp = cap.attributes.position, h = c.h, rx = -Math.cos(h), rz = Math.sin(h);
    for (let i = 0; i < cp.count; i++) { const t = cp.getX(i) * rx + cp.getZ(i) * rz; if (Math.abs(t) < rwAt(sm) + 2.4 && cp.getY(i) > yT - 1.5) cp.setY(i, yT - 0.6); }
    cap.computeVertexNormals(); add(cap, ctx.mCanopy, 'karst:gate-cap').position.set(c.x, 0, c.z);
    // parapets carried on across the top (low stone walls), the walls for the car
    const faces = [];
    for (const sd of [-1, 1]) faces.push(face((s) => { const yr = tr.y(s), a = rwAt(s) + 0.25, b = a + 0.55, r = [[sd * b, yr - 0.6, 0.7], [sd * b, yr + 0.24, 0.9], [sd * (b - 0.03), yr + 0.27, 1], [sd * (a + 0.03), yr + 0.27, 1], [sd * a, yr + 0.24, 0.95], [sd * a, yr - 0.04, 0.7]]; return sd < 0 ? r.reverse() : r; }, 'y'));   // [karstv2] the ashlar plinth carried on over the gate (the balustrade on it)
    add(sweepFaces(tr, gate.s0 - 2, gate.s1 + 1, 1, faces, 1 / 2.4), mAsh, 'karst:gate-walls');
    road.wallLine(Math.floor((gate.s0 - 2) / ds), Math.ceil((gate.s1 + 1) / ds) + 1, (i) => road.rw[i] + 0.25);   // [hitbox] to the walls' drawn ends: the line stopped a sample short (the needle's open edge after it drops the last segment) and the last 3.5 m of stone had no collider
    // the fins: two rock towers either side of the road, 24-36 m over it
    out.gate = { R, fins: [] };
    for (const [sd, sOff, fr, fh, seed] of [[-1, -6, 7.5, 34, 91], [1, 5, 6.2, 26, 92]]) {
      const s = sm + sOff, t = sd * (rwAt(s) + 0.9 + fr), p = pose(s, t), Gf = genome(seed), fc = columnGeo(Gf, fr, yT - 6, yT + fh, 40, 1.2);
      add(fc.geo, ctx.mRock, 'karst:gate-fin').position.set(p.x, 0, p.z);
      add(ledgeGeo(Gf, fr, yT - 6, yT + fh - 8, seed + 1, { rate: 0.35, max: 14 }), ctx.mCanopy, 'karst:fin-shrubs').position.set(p.x, 0, p.z);
      (ctx.fins || (ctx.fins = [])).push({ x: p.x, z: p.z, rim: fc.rim, y: yT + fh - 1.5, G: Gf, R: fr, y0: yT - 6, yT: yT + fh });   // [karst4] the shape, for the fin's crown   // real trees on the fins' tops (a green cap read as a mushroom)
      out.gate.fins.push(Math.round(fh));
      ctx.hero.push({ x: p.x, z: p.z, r: fr + 4 });
    }
    ctx.hero.push({ x: c.x, z: c.z, r: R * 1.4 + 10 });
    ctx.gate = { x: c.x, z: c.z, R, yT, yB, G, h, rim: col.rim, clear: (x, z) => Math.abs((x - c.x) * rx + (z - c.z) * rz) < rwAt(sm) + 2.2 };
  }

  // ---------------------------------------------------------------- [karstv2] the stone balustrade, lanterns and spouts
  // One run each side from the arch's mountain end over the gate: posts with lotus-bud caps every ~2 m, carved panels with
  // a rounded hand rail between them, a stone lantern at each end of the bridge and at the gate's mouth (in place of a
  // post); drain spouts every 8 m under the string course. All of it stands outside the wall line (the plinth's inner face).
  if (arch) {
    const s0 = arch.s0 - 8.5, s1 = gate ? gate.s1 - 0.2 : arch.s1 + 1, a = (s) => rwAt(s) + 0.25, posts = [], panels = [], lamps = [], spouts = [];
    for (const sd of [-1, 1]) {
      const run = railRun(tr, road, s0, s1, sd, a, (s) => tr.y(s), { step: 2.05, base: 0.27 }), N = run.stations.length;
      const lampAt = new Set([1, N - 2]);   // (one post in from each end: inside the wall line's reach) if (gate) { let bi = 0, bd = 1e9; run.stations.forEach((st, i) => { const d = Math.abs(st[4] - gate.s0); if (d < bd) { bd = d; bi = i; } }); lampAt.add(bi); }
      run.post.forEach((m, i) => { if (!lampAt.has(i)) posts.push(m); });
      panels.push(...run.panel);
      for (const i of lampAt) { const [, , , h, s] = run.stations[i], p = pose(s, sd * (a(s) + 0.33)); lamps.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, tr.y(s) + 0.27, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h), new THREE.Vector3(1, 1, 1))); }
      for (let s = Math.ceil(arch.s0 / 8) * 8; s < arch.s1; s += 8) { const p = pose(s, sd * (rwAt(s) + 0.25 + 0.55 + 0.12 + 0.16)); spouts.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, tr.y(s) - 0.42, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tr.heading(s)), new THREE.Vector3(1, 1, 1))); }
    }
    instanced(level, postGeo(), mCarved, posts, 'karst:balustrade-post', true, 0, LOD_POST());
    instanced(level, panelGeo(), mCarved, panels, 'karst:balustrade-panel', true, 0, LOD_PANEL());
    instanced(level, lanternGeo(), mCarved, lamps, 'karst:lantern');
    instanced(level, mergeParts([new THREE.BoxGeometry(0.42, 0.07, 0.2).translate(0, -0.045, 0), new THREE.BoxGeometry(0.42, 0.09, 0.05).translate(0, 0.035, -0.075), new THREE.BoxGeometry(0.42, 0.09, 0.05).translate(0, 0.035, 0.075)]), mCarved, spouts, 'karst:spout', false);   // a stone channel (a trough), across the face
    out.balustrade = { posts: posts.length, panels: panels.length, lanterns: lamps.length, spouts: spouts.length };
  }

  // ---------------------------------------------------------------- concrete decks: the Needle, the Cloud Viaduct, the Sky Bridge
  const crail = { post: [], rail: [] };
  const deck = (R0, name, { lip = false, rails = false, depth = 1.8, pierEvery = 46, archRibs = false } = {}) => {
    const sa = R0.s0 - 4, sb = R0.s1 + 4, e = (s) => rwAt(s) + (rails ? 0.55 : 0.18);
    const faces = [face((s) => { const y = tr.y(s), E = e(s), r = [[-E, y - 0.04, 0.8], [-E, y - 0.45, 0.75], [-E + 0.25, y - depth, 0.6], [E - 0.25, y - depth, 0.6], [E, y - 0.45, 0.75], [E, y - 0.04, 0.8]]; return r; })];
    faces.push(face((s) => { const y = tr.y(s) - 0.035, E = e(s); return [[E, y, 0.7], [-E, y, 0.7]]; }));
    if (lip) for (const sd of [-1, 1]) faces.push(face((s) => { const y = tr.y(s), a = rwAt(s) + 0.02, b = a + 0.16, r = [[sd * a, y - 0.02, 0.85], [sd * (a + 0.03), y + 0.12, 0.9], [sd * b, y + 0.12, 0.9], [sd * b, y - 0.2, 0.8]]; return sd < 0 ? r.reverse() : r; }, 'y'));
    add(sweepFaces(tr, sa, sb, 1, faces, 1 / 3), mConc, name);
    // piers: twin tapered concrete shafts into the mist, a crosshead under the deck
    let np = 0;
    for (let s = sa + pierEvery * 0.7; s < sb - pierEvery * 0.4; s += pierEvery) {
      const c = pose(s, 0), yTop = tr.y(s) - depth, yB = floorAt(c.x, c.z) - 4, H = yTop - yB; if (H < 8) continue;
      for (const sd of [-1, 1]) { const p = pose(s, sd * (rwAt(s) - 0.9)); box(p.x, yB + H / 2, p.z, 1.6, H, 2.2, c.h, mConcB); }
      box(c.x, yTop - 0.6, c.z, 2 * rwAt(s) + 0.6, 1.2, 2.6, c.h, mConcB);
      for (let y = yTop - 60; y > yB + 30; y -= 70) box(c.x, y, c.z, 2 * rwAt(s) - 1.4, 1.4, 1.2, c.h, mConcB);   // tie beams
      np++;
    }
    if (rails) {   // [karstv2] a mountain-road concrete railing: a curb upstand (its inner face is the wall), square posts every ~2.3 m, two rails
      const a = (s) => rwAt(s) + 0.24;
      // not over the first / last metres a coil or a ledge shares with the deck: their outer edge is open (no wall there)
      const cutNear = (s) => tr.tags.some((g) => (g.tag === 'spiral' || g.tag === 'wrap') && s > g.s0 - 7 && s < g.s1 + 7);
      let ra = sa, rb = sb; while (ra < rb && cutNear(ra)) ra += 1; while (rb > ra && cutNear(rb)) rb -= 1;
      for (const sd of [-1, 1]) {
        add(sweepFaces(tr, ra, rb, 1, [face((s) => { const y = tr.y(s), A0 = a(s), r = [[sd * A0, y - 0.04, 0.8], [sd * A0, y + 0.27, 0.9], [sd * (A0 + 0.03), y + 0.3, 1], [sd * (A0 + 0.3), y + 0.3, 1], [sd * (A0 + 0.33), y + 0.27, 0.9], [sd * (A0 + 0.33), y - 0.5, 0.75]]; return sd < 0 ? r.reverse() : r; }, 'y')], 1 / 2.2), mCRail, name + '-curb', true);
        const run = railRun(tr, road, ra, rb, sd, a, (s) => tr.y(s), { step: 2.3, base: 0.3, pw: 0.2, L0: 2.3 });
        (crail.post).push(...run.post); crail.rail.push(...run.panel);
      }
      road.wallLine(iOf(sa), iOf(sb), (i) => road.rw[i] + 0.24);
    } else {
      // open: no rail (railMode 'open'); the deck's flat top out to its edge is the ground, then the drop
      if (road.railOpen) for (let i = iOf(sa); i <= iOf(sb); i++) for (const sd of [0, 1]) if (!(road.railWall && road.railWall[sd][i])) road.railOpen[sd][i] = 1;   // [hitbox] (not over the gate walls' end: a structure's face stays a wall)
    }
    road.deckEdge(sa, sb, e((sa + sb) / 2) + (lip ? 0.0 : 0));
    return { len: Math.round(sb - sa), piers: np };
  };
  // [karst] every deck of each kind (the course has two needles and two viaducts)
  // ([karstv2] the concrete railings' parts collected over every deck, drawn as two instanced meshes below)
  out.needle = tags('needle').map((R0) => deck(R0, 'karst:needle', { rails: true, depth: 1.5, pierEvery: 52 }));   // [karstv3] railed (the user: rails on every bridge)
  out.viaduct = tags('viaduct').map((R0) => deck(R0, 'karst:viaduct', { rails: true, depth: 2.0, pierEvery: 44 }));
  out.sky = tags('sky').map((R0) => deck(R0, 'karst:sky', { rails: true, depth: 2.2, pierEvery: 60 }));
  instanced(level, cPostGeo(0.82), mCRail, crail.post, 'karst:rail-post', true, 0, LOD_CPOST()); instanced(level, cRailGeo(2.3), mCRail, crail.rail, 'karst:rail-bars', true, 0, LOD_CRAIL());

  // ---------------------------------------------------------------- the coil's and the ledge's edges
  // inside: the rock wall (karst_pillars.js cuts it at rw + curbW); outside: a low stone curb on the coil's first and last
  // stretch, open over the middle; the Hanging Ledge open all the way round
  for (const { R: R0, P, curb: curbParts } of level.karstCuts || []) {
    if (!R0 || !P) continue;
    // [karstv9] the inside is the side the pillar stands on (the heading's turn over the first metres picked the wrong side on the
    // Serpent Coil: its curb was drawn inside the rock and the open side got an invisible wall the user drove into)
    const sm = (R0.s0 + R0.s1) / 2, hm = tr.heading(sm), inner = ((P.C.x - tr.x(sm)) * -Math.cos(hm) + (P.C.z - tr.z(sm)) * Math.sin(hm)) > 0 ? 1 : 0, outer = 1 - inner;
    const ia = iOf(R0.s0 - 6), ib = iOf(R0.s1 + 6), cw = P.curbW;
    const onRock = (i) => { const s = i * ds; return Math.max(0, Math.min(1, (s - R0.s0 - 1) / 3, (R0.s1 - 1 - s) / 3)); };   // [audit] 0 on the decks' railings at both ends, 1 inside the coil
    road.wallLine(iOf(R0.s0 - 12), ib, (i) => road.rw[i] + cw + 0.3 * onRock(i), [inner]);   // [audit] on the drawn rock, not 0.3-0.45 m in front of it on the grass at its foot (an invisible wall round the coils' inside: dev/hitbox edges)   // [hitbox] from 12 m before the coil: the cut rock face starts there (a car drove 4 m into it at the Dragon Coil's mouth)
    if (road.railOpen) for (let i = ia; i <= ib; i++) road.railOpen[outer][i] = 1;
    const sideSign = outer ? 1 : -1, curbFaces = [];
    for (const [f0, f1] of curbParts) {
      const s0 = R0.s0 + (R0.s1 - R0.s0) * f0 - (f0 <= 0 ? 7 : 0), s1 = R0.s0 + (R0.s1 - R0.s0) * f1 + (f1 >= 1 ? 7 : 0);   // [karstv3] on to the decks' railings (they stop 7 m short of a coil)
      curbFaces.push([s0, s1]);
      road.wallLine(iOf(s0), iOf(s1), (i) => road.rw[i] + 0.03, [outer]);
    }
    for (const [s0, s1] of curbFaces) add(sweepFaces(tr, s0, s1, 1, [face((s) => { const y = tr.y(s), a = rwAt(s) + 0.02, b = a + 0.42, r = [[sideSign * a, y - 0.05, 0.8], [sideSign * a, y + 0.86, 0.9], [sideSign * (a + 0.04), y + 0.92, 1], [sideSign * (b - 0.04), y + 0.92, 1], [sideSign * b, y + 0.86, 0.9], [sideSign * b, y - 0.6, 0.7]]; return sideSign < 0 ? r.reverse() : r; }, 'y')], 1 / 2.4), mAsh, 'karst:curb');   // [karstv3] a 0.9 m dressed-stone parapet the whole way round (the user: rails on every gallery deck)
    road.deckEdge(R0.s0 - 6, R0.s1 + 6, 0);
  }

  // all the boxes: two instanced meshes (concrete, steel paint)
  for (const mat of [mConcB, mPaint]) {
    const list = boxes.filter((b) => b[7] === mat); if (!list.length) continue;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    list.forEach((b, i) => { M.compose(V.set(b[0], b[1], b[2]), Q.setFromAxisAngle(UP, b[6]), S.set(b[3], b[4], b[5])); im.setMatrixAt(i, M); });
    im.castShadow = true; im.receiveShadow = true; im.name = mat.name + '-boxes'; level.root.add(im);
  }
  // ---------------------------------------------------------------- the mountain road's margins
  // moss, leaf litter and grit creeping in over the worn edges (a soft decal, patchy, thickest at the very edge), and a
  // concrete drainage gutter along the foot of the cut wall on the uphill side
  {
    const T = level.terrain, skyTags = ['arch', 'gate', 'needle', 'spiral', 'viaduct', 'wrap', 'sky'];
    const onStruct = (s) => tr.tags.some((g) => skyTags.includes(g.tag) && s > g.s0 - 6 && s < g.s1 + 6);
    const s0 = road.sStart - 30, s1 = road.sFinish + 40;
    const uphill = (s, sd) => { if (!T || onStruct(s)) return false; const p = pose(s, sd * (rwAt(s) + 4)); return T.height(p.x, p.z) > tr.y(s) + 1.2; };
    const mM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); mM.name = 'karst:margin';
    chainCompile(mM, (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW; varying vec2 vKU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKW = (modelMatrix * vec4(transformed, 1.0)).xyz; vKU = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW; varying vec2 vKU;\n' + KN)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float e = vKU.y, nA = kF(vKW.xz * 0.55), nB = kF(vKW.xz * 2.7 + 3.0), nC = kF(vKW.xz * 0.12 + 9.0);
          float cover = smoothstep(0.0, 0.75, e) * (0.35 + 0.65 * smoothstep(0.35, 0.65, nA + (e - 0.5) * 0.6));
          vec3 moss = mix(vec3(0.05, 0.08, 0.025), vec3(0.11, 0.15, 0.04), nB), litter = mix(vec3(0.12, 0.08, 0.04), vec3(0.2, 0.14, 0.07), nB);
          diffuseColor.rgb = mix(litter, moss, smoothstep(0.35, 0.65, nC)) * (0.8 + 0.4 * nB);
          diffuseColor.a = cover * (0.75 + 0.25 * nB);`);
    }, 'karst-margin');
    for (const sd of [-1, 1]) {
      const g = sweepFaces(tr, s0, s1, 2, [face((s) => { if (onStruct(s)) return null; const y = tr.y(s), a = rwAt(s); const r = [[sd * (a - 0.5), y + 0.012], [sd * (a + 0.08), y + 0.012], [sd * (a + 0.7), y - 0.12]]; return sd < 0 ? r.reverse() : r; })], 1);
      // the across coordinate (0 inside .. 1 at the edge) for the shader: rebuild uv.y from the profile order
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const k = i % 3; uv.setY(i, sd < 0 ? [1, 0.75, 0][k] * 1 + (k === 0 ? 0 : 0) : [0, 0.75, 1][k]); }
      const m = add(g, mM, 'karst:margin', false); m.renderOrder = 1;
      add(sweepFaces(tr, s0, s1, 2, [face((s) => { if (!uphill(s, sd)) return null; const y = tr.y(s), a = rwAt(s) + 0.12; const r = [[sd * a, y + 0.01, 0.75], [sd * (a + 0.08), y - 0.13, 0.5], [sd * (a + 0.4), y - 0.13, 0.5], [sd * (a + 0.48), y + 0.06, 0.8], [sd * (a + 0.62), y + 0.06, 0.85]]; return sd < 0 ? r.reverse() : r; }, 'y')], 1 / 2), mConc, 'karst:gutter', false);
    }
  }
  // ---------------------------------------------------------------- [karstv3] the road's own edge barriers
  // maps_karst.js karstRail decides where (the drop, the bend, onto the structures; railTidy evens the runs) and the road's
  // collision line stands at rw + railOffset; the road never draws its W-beam on this map. Drawn here on that line: a stone
  // balustrade on an ashlar plinth along the old scenic ledges and the ladders, a concrete curb with square posts and two bars
  // elsewhere (a Chinese mountain road's railing), big end posts where a run stops short of a structure.
  if (road.railOpen && road.rails && road.rails[0]) {
    const STRUCT = ['arch', 'gate', 'viaduct', 'sky', 'needle', 'spiral', 'wrap'], ro = (road.opts.railOffset ?? 0.55);
    const inTag = (s, list, pad = 0) => tr.tags.some((g) => list.includes(g.tag) && s > g.s0 - pad && s < g.s1 + pad);
    const i0 = road.iMin ?? 0, i1 = road.iMax ?? road.n - 1, CH = 400, groups = new Map();
    const grp = (key) => { let q = groups.get(key); if (!q) groups.set(key, (q = { post: [], panel: [], cpost: [], crail: [], end: [] })); return q; };
    let total = 0, stoneM = 0;
    // [karstv9] the plinth's / curb's outer face goes down to the ground under it (it stopped 1.4-1.6 m down: over the falls
    // it hung in the air, "attached falsely"), as a retaining wall up to 12 m deep where the ground drops away
    const TT = level.terrain, footY = (s, sd, B, y, d0) => { if (!TT || !TT.height) return y - d0; const p = pose(s, sd * (B + 0.15)), h = TT.height(p.x, p.z); return Math.max(y - 12, Math.min(y - d0, h - 0.5)); };
    const edgeRuns = [];
    for (const sdi of [0, 1]) {
      const sd = sdi ? 1 : -1, OP = road.railOpen[sdi];
      for (let i = i0; i <= i1; i++) {
        const gal = (q) => sd === -KARST_GALLERY.side && q * ds > KARST_GALLERY.s0 - 1.5 && q * ds < KARST_GALLERY.s1 + 1.5;   // [karstv7] the gallery's window wall is its edge
        if (OP[i] || inTag(i * ds, STRUCT) || gal(i)) continue;
        let j = i; while (j + 1 <= i1 && !OP[j + 1] && !inTag((j + 1) * ds, STRUCT) && !gal(j + 1)) j++;
        const s0 = i * ds, s1 = j * ds; i = j; if (s1 - s0 < 3) continue;
        total += s1 - s0;
        const scenic = inTag((s0 + s1) / 2, ['ledge', 'ladder'], 20), a = (s) => rwAt(s) + ro;
        edgeRuns.push([sd, s0, s1, ro, scenic ? 0.5 : 0.36]);   // [karstv9] the wall's footprint (level.karstEdgeClear)
        if (scenic) {
          stoneM += s1 - s0;
          add(sweepFaces(tr, s0, s1, 1, [face((s) => { const y = tr.y(s), A0 = a(s), B = A0 + 0.45, r = [[sd * A0, y - 0.04, 0.72], [sd * A0, y + 0.24, 0.95], [sd * (A0 + 0.03), y + 0.27, 1], [sd * (B - 0.03), y + 0.27, 1], [sd * B, y + 0.24, 0.95], [sd * B, footY(s, sd, B, y, 1.6), 0.7]]; return sd < 0 ? r.reverse() : r; }, 'y')], 1 / 2.4), mAsh, 'karst:edge-plinth');
          const run = railRun(tr, road, s0 + 0.3, s1 - 0.3, sd, a, (s) => tr.y(s), { step: 2.1, base: 0.27 });
          run.post.forEach((m, k) => grp(Math.floor(run.stations[k][4] / CH)).post.push(m)); run.panel.forEach((m, k) => grp(Math.floor(run.stations[k][4] / CH)).panel.push(m));
        } else {
          add(sweepFaces(tr, s0, s1, 1, [face((s) => { const y = tr.y(s), A0 = a(s), r = [[sd * A0, y - 0.04, 0.8], [sd * A0, y + 0.27, 0.9], [sd * (A0 + 0.03), y + 0.3, 1], [sd * (A0 + 0.3), y + 0.3, 1], [sd * (A0 + 0.33), y + 0.27, 0.9], [sd * (A0 + 0.33), footY(s, sd, A0 + 0.33, y, 1.4), 0.75]]; return sd < 0 ? r.reverse() : r; }, 'y')], 1 / 2.2), mCRail, 'karst:edge-curb');
          const run = railRun(tr, road, s0 + 0.2, s1 - 0.2, sd, a, (s) => tr.y(s), { step: 2.3, base: 0.3, pw: 0.2, L0: 2.3 });
          run.post.forEach((m, k) => grp(Math.floor(run.stations[k][4] / CH)).cpost.push(m)); run.panel.forEach((m, k) => grp(Math.floor(run.stations[k][4] / CH)).crail.push(m));
        }
        // a free end (not running on to a structure): a squat end block, the run's terminal
        for (const se of [s0, s1]) if (!inTag(se, STRUCT, 6)) { const p = pose(se, sd * (a(se) + 0.25)); grp(Math.floor(se / CH)).end.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, tr.y(se), p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.h), new THREE.Vector3(1, 1, 1))); }
      }
    }
    // [karstv9] for the vegetation scatter: is (x, z) within `m` m of an edge wall's footprint (its outer face to 0.5 m in front)?
    level.karstEdgeRuns = edgeRuns;
    level.karstEdgeClear = (x, z, m = 0.3) => { const q = tr.project(x, z, -1, {}); if (!q) return true; for (const [sd, a0, a1, o, w] of edgeRuns) { if (q.s < a0 - m || q.s > a1 + m) continue; const u = sd * q.t - (rwAt(q.s) + o); if (u > -0.5 - m && u < w + m) return false; } return true; };
    const gPost = postGeo(), gPanel = panelGeo(), gCP = cPostGeo(0.82), gCR = cRailGeo(2.3), lPost = LOD_POST(), lPanel = LOD_PANEL(), lCP = LOD_CPOST(), lCR = LOD_CRAIL(), gEnd = mergeParts([new THREE.BoxGeometry(0.5, 1.0, 0.7).translate(0, 0.5, 0), new THREE.BoxGeometry(0.42, 0.12, 0.62).translate(0, 1.06, 0)]);
    for (const q of groups.values()) {
      instanced(level, gPost, mCarved, q.post, 'karst:edge-post', true, 520, lPost); instanced(level, gPanel, mCarved, q.panel, 'karst:edge-panel', true, 520, lPanel);
      instanced(level, gCP, mCRail, q.cpost, 'karst:edge-cpost', true, 520, lCP); instanced(level, gCR, mCRail, q.crail, 'karst:edge-crail', true, 520, lCR); instanced(level, gEnd, mCRail, q.end, 'karst:edge-end', true, 520);
    }
    out.edges = { m: Math.round(total), stone: Math.round(stoneM), chunks: groups.size };
  }
  return out;
}
