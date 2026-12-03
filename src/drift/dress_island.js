// VOLCANO ISLAND: a lap of a small tropical island. [td]
// The sea is the engine's flat sea sheet; the stratovolcano, the beaches and the lava cliffs are baked into the terrain
// (biome.volcano, GROUND.island). Palms, rainforest, scrub, ferns, turf and boulders come from the nature planting in
// dress.js (NATURE.island). This file adds what belongs to the shore and the summit: basalt shelves and boulders along the
// waterline, and the steam plume over the crater. [isl]
import * as THREE from 'three';
import { frame, hash, instProp } from './dress_kit.js';

// A slow, billowing steam column from the crater: overlapping puffs (a cauliflower texture drawn once) that rise, swell, drift
// downwind and thin out. Dense and slightly grey at the vent, white and faint where it spreads. [isl]
function puffTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  for (let i = 0; i < 90; i++) {
    const a = hash(i * 1.7) * 6.283, r = Math.pow(hash(i * 2.9), 0.7) * S * 0.3, x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r * 0.8, R = S * (0.08 + hash(i * 4.3) * 0.16);
    const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function plume(level, x, y, z) {
  if (typeof document === 'undefined') return;
  const tex = puffTexture(), N = 46, puffs = [];
  for (let k = 0; k < N; k++) {
    const m = new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: true, rotation: hash(k * 3.1) * 6.28 });
    const sp = new THREE.Sprite(m); sp.userData.k = k / N + hash(k * 7.7) * 0.02; sp.renderOrder = 4; level.root.add(sp); puffs.push(sp);
  }
  const wind = new THREE.Vector2(0.8, 0.35).normalize(), col = new THREE.Color();
  level.updaters.push((dt, t) => {
    for (const sp of puffs) {
      const u = ((t || 0) * 0.006 + sp.userData.k) % 1, e = Math.pow(u, 0.8), k = sp.userData.k * 37;
      const r = 26 + e * 210, h = e * 420, side = e * e * 380;
      sp.position.set(x + wind.x * side + Math.sin(k) * 14 * (1 + e * 3), y + 6 + h, z + wind.y * side + Math.cos(k * 1.3) * 14 * (1 + e * 3));
      sp.scale.set(r, r * 0.86, 1);
      sp.material.opacity = 0.7 * Math.min(1, u * 9) * Math.pow(1 - u, 1.6);
      sp.material.color.copy(col.setRGB(0.78 + 0.22 * e, 0.77 + 0.22 * e, 0.76 + 0.22 * e));
    }
  });
}

export async function dressIsland(level, A) {
  const { tr, P, E, other, ground } = frame(level), a = tr.s0, b = tr.s1, sea = -1;   // the sea is on the left of a clockwise lap
  const seaY = level.def.biome.sea ? level.def.biome.sea.level : 0.9;
  const shelves = [], boulders = [];
  // walk out from the rail toward the sea until the ground meets the water: that is where the surf breaks on the rocks
  const shoreAt = (s) => { for (let t = E(s) + 3; t < E(s) + 120; t += 1.5) { const p = P(s, sea * t); if (ground(p.x, p.z, p.y) < seaY + 0.35) return { t, p }; } return null; };
  for (let s = a, n = 0; s < b; s += 6, n++) {
    if (tr.val('dropL', s) < 1) continue;
    const sh = shoreAt(s + hash(n * 2.3) * 6); if (!sh) continue;
    const rocky = tr.val('cliffW', s) < 22;                                     // lava cliffs: shelves and piles of blocks; beaches: the odd boulder
    if (rocky && hash(n * 4.1) < 0.24) {
      const p = P(s, sea * (sh.t + 1 + hash(n * 6.7) * 6)); if (!other(p.x, p.z, sh.t)) shelves.push([p.x, seaY - 1.1 - hash(n) * 0.6, p.z, hash(n * 9.1) * 6.28, 0.16 + hash(n * 3.7) * 0.18, null, s]);
    }
    const k = rocky ? 3 : hash(n * 5.9) < 0.3 ? 1 : 0;
    for (let j = 0; j < k; j++) {
      const t = sh.t + (hash(n * 7.3 + j) - 0.45) * 9, p = P(s + (hash(n + j * 3) - 0.5) * 6, sea * t); if (other(p.x, p.z, t)) continue;
      const y = ground(p.x, p.z, p.y), sc = 0.5 + Math.pow(hash(n * 11 + j), 2) * 2.2;
      boulders.push([p.x, Math.min(y, seaY + 0.6) - 0.35 * sc, p.z, hash(n * 13 + j) * 6.28, sc, null, s, j % 3]);
    }
  }
  // lava fields: slabs of a scanned pahoehoe flow and loose blocks of vesicular lava on the land side, thickest along the
  // Lava Field esses (where noise says so elsewhere)
  const flows = [];
  for (let s = a, n = 0; s < b; s += 11, n++) {
    const field = Math.max(Math.sin(s * 0.0042 + 1.1), 0) ** 3;
    if (hash(n * 3.9 + 1) > 0.08 + 0.5 * field) continue;
    const t = -sea * (E(s) + 5 + Math.pow(hash(n * 2.1), 1.4) * 70), p = P(s, t); if (other(p.x, p.z, t, 6)) continue;
    const y = ground(p.x, p.z, p.y);
    if (hash(n * 8.3) < 0.55) flows.push([p.x, y - 1.05, p.z, hash(n * 5.1) * 6.28, 0.7 + hash(n * 6.1) * 0.6, null, s]);
    else boulders.push([p.x, y - 0.4, p.z, hash(n * 9.7) * 6.28, 0.6 + hash(n * 4.4) * 1.4, null, s, 0]);
  }
  const n1 = await instProp(level, A, 'basalt_shore', shelves, { chunk: 300, far: 900 });
  const n3 = await instProp(level, A, 'lavaflow', flows, { chunk: 300, far: 700 });
  const byKind = [[], [], []]; for (const r of boulders) byKind[r[7]].push(r);
  let n2 = 0; for (let k = 0; k < 3; k++) n2 += await instProp(level, A, ['lavarock', 'basalt_a', 'basalt_c'][k], byKind[k], { chunk: 260, far: 520 });
  // [assets] fan palms (California / Mexican, the user's HD palms) planted along the road on the land side, as round a Hawaiian
  // town or resort drive: pairs and short rows every ~130 m. Coconut palms stay on the beaches (the nature planting).
  const fans = [[], [], []], FAN = ['palm_mex_tall', 'palm_cal', 'palm_mex'];
  for (let s = a + 60, n = 0; s < b - 60; s += 110 + hash(n * 2.9) * 70, n++) {
    if (hash(n * 1.7 + 3) < 0.3) continue;
    const k = 2 + Math.floor(hash(n * 4.3) * 3), kind = Math.floor(hash(n * 6.1) * 3);
    for (let j = 0; j < k; j++) {
      const ss = s + j * (9 + hash(n + j) * 3), t = -sea * (E(ss) + 4 + hash(n * 3 + j) * 3), p = P(ss, t); if (other(p.x, p.z, t, 6)) continue;
      const y = ground(p.x, p.z, p.y); if (Math.abs(y - p.y) > 2.5) continue;   // level ground beside the road only
      fans[kind].push([p.x, y - 0.25, p.z, hash(n * 9 + j) * 6.28, (kind === 0 ? 0.78 : 0.9) + hash(n * 7 + j) * 0.25, null, ss]);
    }
  }
  let nF = 0; for (let k = 0; k < 3; k++) nF += await instProp(level, A, FAN[k], fans[k], { chunk: 300, far: 1500, lod: FAN[k] + '_lod', lodDist: 320 });
  // [assets] a band of red flowering hibiscus along the guardrail on both sides (the mockup): crossed-card shrubs baked from the
  // library's HD hibiscus, in drifts with gaps, just behind the rail; only on ground level with the road (not over a drop)
  const flowers = [];
  for (let s = a + 4, n = 0; s < b - 4; s += 1.0, n++) for (const side of [-1, 1]) for (let row = 0; row < 2; row++) {
    const drift = Math.sin(s * 0.021 + side * 1.7 + Math.sin(s * 0.0063) * 2.5) * 0.5 + 0.5;
    if (hash(n * 3.31 + side + row * 0.71) > (row ? 0.25 + 0.55 * drift : 0.55 + 0.45 * drift)) continue;
    const ss = s + (hash(n * 5.7 + side) - 0.5) * 1.4, t = side * (E(ss) + 0.8 + row * 1.6 + Math.pow(hash(n * 7.9 + side + row), 1.6) * (row ? 3.5 : 1.4)), p = P(ss, t);
    if (other(p.x, p.z, t, 2)) continue;
    const y = ground(p.x, p.z, p.y); if (y < p.y - 1.4 || y > p.y + 2.5) continue;
    flowers.push([p.x, y - 0.1, p.z, hash(n * 11.3 + side + row) * 6.28, 0.85 + hash(n * 13.1 + side + row) * 0.7 + row * 0.25, null, ss]);
  }
  const nFl = await instProp(level, A, 'flower_bush', flowers, { chunk: 160, far: 520, cast: false });
  // steam from the crater: a broad slow column leaning downwind, a thinner wisp from the breach
  const V = level.terrain && level.terrain.volcano; let top = 0;
  if (V) { top = V.top; const c = V.crater || V; plume(level, c.x, level.terrain.height(c.x, c.z), c.z); }
  level.islandStats = { flowers: nFl, fanPalms: nF, shelves: n1, boulders: n2, flows: n3, summit: Math.round(top - tr.py[Math.round(a / tr.ds)]) };
}
