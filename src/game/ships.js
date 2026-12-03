import * as THREE from 'three';
import { glowTexture } from '../core/textures.js';
import { getJet, JET_ANCHORS } from './jetmodel.js';

// Ship catalogue. Speeds in m/s. Rates in rad/s.
export const SHIPS = {
  wisp: {
    id: 'wisp', name: 'WISP', tagline: 'Balanced scout. Forgiving and nimble.', cost: 0,
    color: 0xe8eef4, accent: 0x38e8ff,
    stats: { minSpeed: 45, maxSpeed: 165, boostSpeed: 255, accel: 0.9, pitchRate: 1.55, rollRate: 3.4, yawRate: 0.45, bankTurn: 1.15, boostCap: 4.0, boostRegen: 0.22, hull: 100, grip: 6.5 },
  },
  kestrel: {
    id: 'kestrel', name: 'KESTREL', tagline: 'Racing interceptor. Blistering top speed.', cost: 1400,
    color: 0x2a2f38, accent: 0xff8a2a,
    stats: { minSpeed: 55, maxSpeed: 195, boostSpeed: 310, accel: 1.05, pitchRate: 1.4, rollRate: 3.9, yawRate: 0.4, bankTurn: 1.05, boostCap: 3.6, boostRegen: 0.25, hull: 80, grip: 6.0 },
  },
  monarch: {
    id: 'monarch', name: 'MONARCH', tagline: 'Heavy explorer. Huge boost reserves, armored hull.', cost: 2200,
    color: 0x6d5a3e, accent: 0x9dff6a,
    stats: { minSpeed: 40, maxSpeed: 170, boostSpeed: 270, accel: 0.8, pitchRate: 1.45, rollRate: 2.8, yawRate: 0.5, bankTurn: 1.2, boostCap: 7.0, boostRegen: 0.3, hull: 170, grip: 7.5 },
  },
  lumen: {
    id: 'lumen', name: 'LUMEN', tagline: 'A Vael relay-craft. Recovered from the Core.', cost: 0, unlock: 'ending',
    color: 0xf4f0ff, accent: 0xc77dff,
    stats: { minSpeed: 55, maxSpeed: 210, boostSpeed: 330, accel: 1.2, pitchRate: 1.75, rollRate: 4.2, yawRate: 0.55, bankTurn: 1.3, boostCap: 6.0, boostRegen: 0.35, hull: 140, grip: 7.0 },
  },
};

export const MODULES = {
  thrusters: { name: 'THRUSTERS', desc: '+6% top & boost speed per level', costs: [250, 500, 900, 1500, 2400] },
  boostcell: { name: 'BOOST CELL', desc: '+18% boost capacity and recharge', costs: [200, 420, 800, 1300, 2000] },
  gyro:      { name: 'GYRO STABILIZERS', desc: '+7% pitch, roll and turn rate', costs: [220, 460, 850, 1400, 2100] },
  hull:      { name: 'HULL PLATING', desc: '+20% hull integrity', costs: [180, 380, 700, 1100, 1700] },
  magnet:    { name: 'SHARD MAGNET', desc: '+40% shard pickup radius', costs: [150, 300, 600, 1000, 1500] },
};

export const ABILITIES = {
  skimmer:  { name: 'SKIMMER', desc: 'Flying close to surfaces recharges boost 3x faster.', cost: 600 },
  shield:   { name: 'PHASE SHIELD', desc: 'Absorbs one fatal impact. Recharges in 45 seconds.', cost: 1200 },
  overdrive:{ name: 'OVERDRIVE ROLL', desc: 'Barrel rolls grant a burst of speed and a brief boost refill.', cost: 900 },
};

export function computeStats(shipId, modules = {}) {
  const base = SHIPS[shipId].stats;
  const s = { ...base };
  const L = (k) => modules[k] || 0;
  s.maxSpeed *= 1 + 0.06 * L('thrusters');
  s.boostSpeed *= 1 + 0.06 * L('thrusters');
  s.boostCap *= 1 + 0.18 * L('boostcell');
  s.boostRegen *= 1 + 0.18 * L('boostcell');
  const g = 1 + 0.07 * L('gyro');
  s.pitchRate *= g; s.rollRate *= g; s.bankTurn *= g;
  s.hull *= 1 + 0.2 * L('hull');
  s.magnet = 14 * (1 + 0.4 * L('magnet'));
  return s;
}

// ---------- Procedural ship meshes ----------

function wing(points, depth = 0.25, bevel = 0.08) {
  const sh = new THREE.Shape();
  sh.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) sh.lineTo(points[i][0], points[i][1]);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  g.translate(0, 0, -depth / 2);
  g.rotateX(Math.PI / 2);
  return g;
}

function fuselage(profile, flatten = 0.6, segs = 16) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, segs);
  g.rotateX(Math.PI / 2);
  g.scale(1, flatten, 1);
  return g;
}

function mirrorX(geo) {
  const g = geo.clone(); g.scale(-1, 1, 1);
  const idx = g.index;
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
  } else {
    for (const key of Object.keys(g.attributes)) {
      const at = g.attributes[key], n = at.itemSize;
      for (let i = 0; i < at.count; i += 3) for (let k = 0; k < n; k++) {
        const a = at.array[(i + 1) * n + k]; at.array[(i + 1) * n + k] = at.array[(i + 2) * n + k]; at.array[(i + 2) * n + k] = a;
      }
    }
  }
  g.computeVertexNormals(); return g;
}

const LIVERY = {
  wisp: { tint: 0xffffff, metal: 0.55, rough: 0.42 },
  kestrel: { tint: 0x5a5f68, metal: 0.65, rough: 0.35 },
  monarch: { tint: 0xd8c08a, metal: 0.5, rough: 0.5 },
  lumen: { tint: 0xe6e0ff, metal: 0.7, rough: 0.3, emissive: 0x2a1650 },
};

function buildJetMesh(id, J) {
  const def = SHIPS[id] || SHIPS.wisp;
  const L = LIVERY[id] || LIVERY.wisp;
  const outer = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: J.map, normalMap: J.normal, aoMap: J.ao, aoMapIntensity: 0.9,
    color: L.tint, metalness: L.metal, roughness: L.rough, metalnessMap: J.spec,
    emissive: L.emissive || 0x000000, emissiveIntensity: 0.6,
  });
  const body = new THREE.Mesh(J.geometry, mat);
  body.castShadow = true;
  outer.add(body);
  // navigation lights: red (left) / green (right) wingtips, white tail, plus strobes
  const navs = [];
  const nav = (pos, color, strobe) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sp.position.copy(pos); sp.scale.setScalar(strobe ? 0.1 : 0.4); outer.add(sp); navs.push({ sp, strobe, base: strobe ? 1.3 : 0.4 });
  };
  const [wl, wr] = JET_ANCHORS.wingtips;
  nav(wl, 0xff2a2a, false); nav(wr, 0x2aff6a, false);
  nav(wl.clone().add(new THREE.Vector3(0.2, 0, 0.3)), 0xffffff, true); nav(wr.clone().add(new THREE.Vector3(-0.2, 0, 0.3)), 0xffffff, true);
  outer.userData = {
    engines: JET_ANCHORS.engines.map((v) => v.clone()), nozzleR: JET_ANCHORS.nozzleR,
    glows: [], spinners: [], navs, accent: new THREE.Color(def.accent),
    wingtips: JET_ANCHORS.wingtips.map((v) => v.clone()),
    vaporR: JET_ANCHORS.vaporR, vaporLen: JET_ANCHORS.vaporLen, vaporZ: JET_ANCHORS.vaporZ,
    isJet: true, material: mat,
  };
  return outer;
}

export function buildShipMesh(id) {
  const J = getJet();
  if (J) return buildJetMesh(id, J);
  const def = SHIPS[id] || SHIPS.wisp;
  const outer = new THREE.Group();
  const group = new THREE.Group();
  group.rotation.y = Math.PI; // authored nose at +Z; flip so forward = -Z
  outer.add(group);
  const hullMat = new THREE.MeshStandardMaterial({ color: def.color, metalness: 0.55, roughness: 0.32 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.7, roughness: 0.45 });
  const accentMat = new THREE.MeshStandardMaterial({ color: def.accent, emissive: def.accent, emissiveIntensity: 2.2, metalness: 0.2, roughness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b2a35, metalness: 0.95, roughness: 0.06, emissive: 0x06303b, emissiveIntensity: 0.6 });

  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m; };
  const engines = [];

  if (id === 'kestrel') {
    add(fuselage([[0, 4.6], [0.35, 3.6], [0.7, 1.8], [0.85, 0], [0.9, -2.2], [0.75, -3.2], [0, -3.3]], 0.55), hullMat);
    const w = wing([[0.5, 1.2], [5.2, -2.2], [5.4, -2.9], [0.6, -2.6]], 0.16);
    add(w, hullMat, 0, -0.05, 0); add(mirrorX(w), hullMat, 0, -0.05, 0);
    const tail = wing([[0, 0], [0.2, 0], [1.4, -1.1], [1.0, -1.2]], 0.1, 0.04);
    for (const s of [-1, 1]) { const t = add(tail.clone(), darkMat, s * 1.3, 0.2, -1.6); t.rotation.z = s * (Math.PI / 2 - 0.35); }
    add(new THREE.SphereGeometry(0.55, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glassMat, 0, 0.28, 1.4).scale.set(0.9, 0.7, 2.2);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.06, 0.04, 3.6), accentMat, s * 2.9, 0.06, -1.0).rotation.y = s * -0.75;
      engines.push(new THREE.Vector3(s * 0.45, 0, -3.35));
    }
    add(new THREE.CylinderGeometry(0.42, 0.5, 0.6, 14).rotateX(Math.PI / 2), darkMat, 0.45, 0, -3.1);
    add(new THREE.CylinderGeometry(0.42, 0.5, 0.6, 14).rotateX(Math.PI / 2), darkMat, -0.45, 0, -3.1);
  } else if (id === 'monarch') {
    add(fuselage([[0, 4.2], [0.55, 3.4], [1.1, 1.6], [1.25, 0], [1.25, -2.4], [1.0, -3.4], [0, -3.5]], 0.62, 12), hullMat);
    const w = wing([[0.9, 1.0], [4.6, -0.4], [4.8, -2.4], [0.9, -2.8]], 0.3, 0.1);
    add(w, hullMat, 0, 0, 0); add(mirrorX(w), hullMat, 0, 0, 0);
    const can = wing([[0.6, 3.0], [1.9, 2.4], [1.9, 2.0], [0.6, 2.2]], 0.12, 0.04);
    add(can, darkMat, 0, 0.1, 0); add(mirrorX(can), darkMat, 0, 0.1, 0);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.55, 0.65, 3.4, 14).rotateX(Math.PI / 2), darkMat, s * 2.6, -0.1, -1.2);
      add(new THREE.TorusGeometry(0.5, 0.07, 8, 20), accentMat, s * 2.6, -0.1, -2.9);
      engines.push(new THREE.Vector3(s * 2.6, -0.1, -2.95));
      add(new THREE.BoxGeometry(0.08, 0.05, 2.2), accentMat, s * 4.7, 0.1, -1.4);
    }
    add(new THREE.SphereGeometry(0.7, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glassMat, 0, 0.42, 1.5).scale.set(0.9, 0.7, 1.8);
    const fin = wing([[0, 0], [0.3, 0], [1.6, -1.6], [1.1, -1.7]], 0.12, 0.04);
    const f = add(fin, darkMat, 0, 0.5, -1.4); f.rotation.z = Math.PI / 2;
  } else if (id === 'lumen') {
    add(fuselage([[0, 5.0], [0.3, 4.0], [0.65, 2.0], [0.7, 0], [0.55, -2.4], [0, -2.8]], 0.5, 20), hullMat);
    const w = wing([[0.4, 0.8], [3.0, 2.6], [6.0, -1.6], [5.6, -2.0], [2.6, -0.6], [0.5, -2.0]], 0.12, 0.05);
    add(w, hullMat, 0, 0, 0); add(mirrorX(w), hullMat, 0, 0, 0);
    for (const s of [-1, 1]) {
      const r = add(new THREE.TorusGeometry(0.9, 0.08, 8, 28), accentMat, s * 3.2, 0, -0.4);
      r.rotation.y = Math.PI / 2; r.userData.spin = s;
      add(new THREE.BoxGeometry(0.05, 0.03, 5.2), accentMat, s * 3.0, 0.08, 0.4).rotation.y = s * 0.95;
    }
    engines.push(new THREE.Vector3(0, 0, -2.85));
    add(new THREE.SphereGeometry(0.45, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glassMat, 0, 0.24, 2.0).scale.set(0.9, 0.7, 2.6);
  } else {
    // WISP
    add(fuselage([[0, 4.4], [0.3, 3.5], [0.62, 1.8], [0.75, 0], [0.7, -2.0], [0.5, -2.9], [0, -3.0]], 0.58), hullMat);
    const w = wing([[0.5, 0.4], [4.3, -1.0], [4.6, -1.5], [4.2, -1.9], [0.5, -2.3]], 0.18, 0.06);
    add(w, hullMat, 0, -0.08, 0); add(mirrorX(w), hullMat, 0, -0.08, 0);
    const can = wing([[0.4, 2.6], [1.3, 1.7], [1.3, 1.4], [0.4, 1.6]], 0.1, 0.03);
    add(can, darkMat, 0, -0.05, 0); add(mirrorX(can), darkMat, 0, -0.05, 0);
    for (const s of [-1, 1]) {
      const tip = wing([[0, 0], [0.15, 0], [0.7, -0.8], [0.45, -0.9]], 0.08, 0.03);
      const t = add(tip, darkMat, s * 4.3, -0.05, -1.0); t.rotation.z = s * (Math.PI / 2 - 0.2);
      add(new THREE.BoxGeometry(0.05, 0.04, 2.0), accentMat, s * 2.4, 0.06, -1.15).rotation.y = s * -0.35;
      engines.push(new THREE.Vector3(s * 0.38, -0.05, -3.0));
    }
    add(new THREE.SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glassMat, 0, 0.3, 1.5).scale.set(0.9, 0.75, 2.2);
    add(new THREE.CylinderGeometry(0.34, 0.42, 0.5, 14).rotateX(Math.PI / 2), darkMat, 0.38, -0.05, -2.8);
    add(new THREE.CylinderGeometry(0.34, 0.42, 0.5, 14).rotateX(Math.PI / 2), darkMat, -0.38, -0.05, -2.8);
  }

  // Engine glows
  const glows = [];
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: def.accent, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  for (const e of engines) {
    const sp = new THREE.Sprite(glowMat.clone());
    sp.position.copy(e); sp.scale.setScalar(1.8); group.add(sp); glows.push(sp);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    core.position.copy(e); core.position.z -= 0.02; core.rotation.y = Math.PI; group.add(core);
  }
  const span = id === 'monarch' ? 4.8 : id === 'lumen' ? 5.9 : id === 'kestrel' ? 5.3 : 4.5;
  const flip = (v) => new THREE.Vector3(-v.x, v.y, -v.z);
  const spinners = [];
  group.traverse((o) => { if (o.userData && o.userData.spin) spinners.push(o); });
  outer.userData = {
    engines: engines.map(flip), glows, spinners, accent: new THREE.Color(def.accent),
    wingtips: [flip(new THREE.Vector3(-span, 0, -1.6)), flip(new THREE.Vector3(span, 0, -1.6))],
  };
  return outer;
}
