// Places hero set-pieces (arches, bridges, pillars, caves, ruins, wrecks, city/station hardware) along a
// run, tints them to the biome, and bakes one triangle BVH from exactly the geometry that is drawn.
import * as THREE from 'three';
import { tick } from './tick.js';
import { MeshBVH } from 'three-mesh-bvh';
import { RNG, clamp } from '../core/noise.js';
import { triplanarMaterial } from '../core/materials.js';
import * as ROCKS from './kit/rocks.js';
import * as STRUCTS from './kit/structures.js';

const KIT = { ...ROCKS, ...STRUCTS };
const UP = new THREE.Vector3(0, 1, 0);

function materials(biome) {
  const P = biome.pal || {};
  const rockTint = new THREE.Color(P.rock1 ?? 0x9a8a7c).lerp(new THREE.Color(P.rock2 ?? 0x77695f), 0.45).multiplyScalar(biome.rockGain ?? 0.82);
  return {
    rock: triplanarMaterial('rock', { color: rockTint, roughness: 0.92 }, { t0: 'cliff', t1: 'cliff', s0: 0.03, s1: 0.03, nstr: 1.15 }),
    stone: triplanarMaterial('stone', { color: new THREE.Color(biome.stoneTint ?? 0xd6ccb8), roughness: 0.9 }, { s0: 0.05, s1: 0.05 }),
    metal: triplanarMaterial('metal', { color: new THREE.Color(biome.metalTint ?? 0x7d848e), roughness: 0.5, metalness: 0.7 }),
    ice: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xbfe4ff, roughness: 0.18, metalness: 0.0, emissive: 0x1a3a5a, emissiveIntensity: 0.5, envMapIntensity: 1.6 }),
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x6a4a30, roughness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x08090b, roughness: 1 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
}

export class SetPieces {
  constructor(level) {
    this.level = level; this.group = new THREE.Group(); level.root.add(this.group);
    this.mats = materials(level.def.biome);
    this.solid = [];      // world-space position arrays for the BVH
    this.count = 0; this.tris = 0;
    this.placed = [];     // { s, type }
    this.passages = [];   // { s, pos, t, r } points the racing line must thread
    this.spans = [];
  }
  has(name) { return typeof KIT[name] === 'function'; }

  // ---- terrain helpers
  floor(s, t = 0) { const p = this.level.track.point(s, t, 0); return this.level.terrain.height(p.x, p.z); }
  // lateral distances at which the walls rise above (floor + up): returns { l, r } (l negative)
  walls(s, up, maxT = 700) {
    const { track: tr, terrain } = this.level, y = tr.y(s) + up, h = tr.heading(s), cx = tr.x(s), cz = tr.z(s);
    const out = { l: -maxT, r: maxT };
    for (const sd of [-1, 1]) for (let t = 6; t < maxT; t += 4) {
      if (terrain.height(cx - Math.cos(h) * t * sd, cz + Math.sin(h) * t * sd) > y) { if (sd < 0) out.l = -t; else out.r = t; break; }
    }
    return out;
  }
  // slide s (±range) to where the canyon is narrowest at height `up`, so spans sit between real walls
  narrow(s, up, range = 90) {
    const tr = this.level.track; let best = s, bw = 1e9;
    for (let q = s - range; q <= s + range; q += 26) {
      if (q < tr.s0 + 60 || q > tr.s1 - 60) continue;
      const w = this.walls(q, up), width = w.r - w.l + Math.abs(w.l + w.r) * 0.6;
      if (width < bw) { bw = width; best = q; }
    }
    return best;
  }
  matrix(s, t, y, yawOff = 0, scale = 1) {
    const tr = this.level.track, p = tr.point(s, t, 0); p.y = y;
    return new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(UP, tr.heading(s) + yawOff), new THREE.Vector3(scale, scale, scale));
  }

  // marks a point the racing line threads: local (x, y) in the piece's frame, or a track-relative point
  pass(s, matrix, x, y, r) {
    const pos = new THREE.Vector3(x, y, 0).applyMatrix4(matrix);
    const pr = this.level.track.project(pos.x, pos.z, s);
    this.passages.push({ s: pr.s, pos, t: pr.t, r });
  }
  // all openings of a piece as [x, y, r], best first (wide, central, intact)
  openings(parts) {
    const o = (parts && parts.info && parts.info.openings) || [], out = [];
    for (const q of o) {
      const hw = q.rx ?? q.halfWidth ?? 20;
      const y = q.crown !== undefined ? Math.max(q.crown * 0.5, (q.spring ?? q.crown * 0.6) * 0.7) : (q.y ?? 30);
      const r = q.crown !== undefined ? Math.min(hw * 0.82, q.crown * 0.42) : Math.min(hw, q.ry ?? hw) * 0.8;
      out.push({ x: q.x, y, r, score: hw - Math.abs(q.x) * 0.25 - (q.broken ? 12 : 0) });
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }
  // passage with fall-backs: gates take the first candidate that is really clear
  passAny(s, matrix, list) {
    const mk = (c) => { const pos = new THREE.Vector3(c.x, c.y, 0).applyMatrix4(matrix); const pr = this.level.track.project(pos.x, pos.z, s); return { s: pr.s, pos, t: pr.t, r: c.r }; };
    const all = list.map(mk); if (!all.length) return;
    this.passages.push({ ...all[0], alts: all.slice(1) });
  }
  passAt(s, t, up, r) { const pos = this.level.track.point(s, t, up); this.passages.push({ s, pos, t, r }); }
  // opening of a built piece: prefers parts.info.openings (nearest to the centre), else a fallback
  opening(parts, fx, fy, frx) {
    const o = parts && parts.info && parts.info.openings;
    if (o && o.length) {
      // widest opening near the centre
      let b = null, bs = -1e9;
      for (const q of o) { const hw = q.rx ?? q.halfWidth ?? 20; const sc = hw - Math.abs(q.x) * 0.25; if (sc > bs) { bs = sc; b = q; } }
      if (b.crown !== undefined) return [b.x, Math.max(b.crown * 0.5, (b.spring ?? b.crown * 0.6) * 0.7), Math.min((b.halfWidth ?? 24) * 0.82, b.crown * 0.42)];
      return [b.x, b.y ?? fy, Math.min(b.rx ?? frx, b.ry ?? frx) * 0.8];
    }
    return [fx, fy, frx];
  }

  // add built parts with a world matrix
  add(parts, matrix, type, s) {
    if (!parts || !parts.length) return;
    for (const part of parts) {
      const g = part.geometry; if (!g || !g.attributes.position || g.attributes.position.count === 0) continue;
      const mname = String(part.mat || 'rock').split(':')[0];
      const mat = this.mats[mname] || this.mats.rock;
      const mesh = new THREE.Mesh(g, mat);
      mesh.matrixAutoUpdate = false; mesh.matrix.copy(matrix); mesh.matrixWorld.copy(matrix);
      const glow = mname === 'glow';
      mesh.castShadow = !glow; mesh.receiveShadow = !glow;
      if (!g.boundingSphere) g.computeBoundingSphere();
      this.group.add(mesh);
      this.tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (part.solid !== false && !glow) this.addSolid(g, matrix);
    }
    this.count++; this.placed.push({ s, type });
  }
  // registers geometry (local space + world matrix) as exact collision
  addSolid(g, matrix) {
    const src = g.index ? g.toNonIndexed() : g;
    const a = src.attributes.position.array, out = new Float32Array(a.length), e = matrix.elements;
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i], y = a[i + 1], z = a[i + 2];
      out[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    this.solid.push(out);
    if (src !== g) src.dispose();
  }

  // ---- individual placements (all return true if something was built)
  build(f) {
    const { track: tr } = this.level; let s = f.s; const rng = new RNG(Math.floor(s * 13 + (f.seed || 0) * 977));
    const seed = Math.floor(rng.next() * 1e6), style = this.level.def.biome.rockStyle || 'granite';
    if (['arch', 'bridge', 'viaduct', 'chain', 'wall', 'skybridge', 'stationArch', 'pipes'].includes(f.type)) {
      s = this.narrow(s, tr.val('fly', s) + 20);
      if (this.spans.some((q) => Math.abs(q - s) < 200)) return false;     // keep big spans apart
      this.spans.push(s);
    } else if (['ring', 'ribs', 'beacon'].includes(f.type)) { if (this.spans.some((q) => Math.abs(q - s) < 170)) return false; this.spans.push(s); }
    const fy = tr.y(s), fly = tr.val('fly', s);
    const mk = (name, opts) => (this.has(name) ? KIT[name]({ seed, ...opts }) : null);
    switch (f.type) {
      case 'arch': {
        const H = f.height || clamp(fly + 50 + rng.range(-10, 30), 80, 150);
        const w = this.walls(s, H * 0.55), span = clamp((w.r - w.l) * 1.0 + 30, 120, 520);
        const M = this.matrix(s, (w.l + w.r) / 2, Math.min(fy, this.floor(s, (w.l + w.r) / 2)) - 3);
        this.add(mk('rockArch', { span, height: H, thickness: 22 + span * 0.05, depth: 34 + span * 0.06, style: f.style || style }), M, 'arch', s);
        this.pass(s, M, 0, H * 0.46, Math.min(span * 0.3, H * 0.42));
        return true;
      }
      case 'bridge': {
        const H = f.height || fly + 70 + rng.range(0, 40);
        const w = this.walls(s, H + 8), span = clamp(w.r - w.l + 20, 120, 560);
        this.add(mk('rockBridge', { span, thickness: 18 + span * 0.03, width: 36 + rng.range(0, 20), style: f.style || style }), this.matrix(s, (w.l + w.r) / 2, fy + H), 'bridge', s);
        this.passAt(s, clamp((w.l + w.r) / 2, -40, 40), Math.max(34, H - span * 0.07 - 40), 30);
        return true;
      }
      case 'pillar': {
        const t = f.t ?? rng.range(-0.5, 0.5) * tr.val('w', s);
        this.add(mk('rockPillar', { height: f.height || rng.range(120, 230), radius: f.radius || rng.range(16, 28), style: f.style || (style === 'sandstone' ? rng.pick(['hoodoo', 'spire', 'stack']) : style === 'ice' ? 'ice' : rng.pick(['spire', 'column', 'stack'])) }), this.matrix(s, t, this.floor(s, t) - 2, rng.range(0, 6.28)), 'pillar', s);
        return true;
      }
      case 'fin': {
        const sd = f.side || rng.sign(), w = this.walls(s, 40), t = sd > 0 ? w.r - 30 : w.l + 30;
        const len = clamp(tr.val('w', s) * 0.9, 80, 190);
        this.add(mk('rockFin', { length: len, height: rng.range(90, 150), thickness: 14, style: f.style || style }), this.matrix(s, t - sd * len * 0.3, this.floor(s, t) - 2, rng.range(-0.25, 0.25)), 'fin', s);
        return true;
      }
      case 'overhang': {
        const sd = f.side || rng.sign(), H = fly + 30 + rng.range(0, 40), w = this.walls(s, H);
        const t = sd > 0 ? w.r : w.l, reach = rng.range(40, 70);
        // local +X reaches out of the wall: wall on the right → piece faces left
        this.add(mk('overhang', { width: rng.range(70, 120), reach, thickness: 14, style: f.style || style }), this.matrix(s, t, fy + H, sd > 0 ? 0 : Math.PI), 'overhang', s);
        return true;
      }
      case 'cave': {
        const s0 = f.s, s1 = f.s1, rings = [];
        for (let q = s0; q <= s1 + 1; q += 26) {
          const w = this.walls(q, 45), hw = clamp((w.r - w.l) / 2 + 26, 70, 190), c = tr.point(q, (w.l + w.r) / 2, -4);
          rings.push({ c, right: tr.right(q), up: UP.clone(), halfWidth: hw, height: f.height || clamp(fly + 62, 100, 150) });
        }
        this.add(mk('caveShell', { rings, style: f.style || style }), new THREE.Matrix4(), 'cave', (s0 + s1) / 2);
        for (let q = s0 + 30; q < s1; q += 190) { const w = this.walls(q, 45); this.passAt(q, (w.l + w.r) / 2, (f.height || clamp(fly + 62, 100, 150)) * 0.42, 30); }
        return true;
      }
      case 'viaduct': {
        const H = f.height || clamp(fly + 85 + rng.range(0, 40), 130, 210);
        const w = this.walls(s, H * 0.8), span = clamp(w.r - w.l + 40, 200, 620);
        const N = Math.max(2, Math.round(span / 150)), M = this.matrix(s, (w.l + w.r) / 2, fy - 2);
        const parts = mk('viaduct', { span, height: H, arches: N, deckWidth: 22, ruin: f.ruin ?? rng.range(0.1, 0.55) });
        this.add(parts, M, 'viaduct', s);
        if (parts) { const os = this.openings(parts); const top = (parts.info && parts.info.top) || H + 14; if (top + 34 < Math.max(120, tr.val('rim', s) * 0.66) - 12) os.push({ x: 0, y: top + 34, r: 30 }); if (os.length) this.passAny(s, M, os); }
        return true;
      }
      case 'ring': {
        const R = f.radius || rng.range(48, 66), t = f.t ?? rng.range(-0.25, 0.25) * tr.val('w', s);
        const M = this.matrix(s, t, this.floor(s, t) + R + 14), parts = mk('colossusRing', { radius: R, tube: R * 0.15, ruin: f.ruin ?? rng.range(0.05, 0.4) });
        this.add(parts, M, 'ring', s);
        if (parts) this.pass(s, M, 0, 0, R * 0.85 * 0.8);
        return true;
      }
      case 'beacon': {
        const R = f.radius || 48;
        this.add(mk('relayBeacon', { radius: R }), this.matrix(s, 0, Math.max(fy + fly + 10, this.floor(s, 0) + R * 1.45)), 'beacon', s);
        return true;
      }
      case 'tower': case 'pylon': case 'obelisk': {
        const sd = f.side || rng.sign(), wv = tr.val('w', s), t = f.t ?? sd * rng.range(0.62, 0.95) * wv;
        if (this.spans.some((q) => Math.abs(q - s) < 170)) return false;
        const name = f.type === 'tower' ? 'ruinTower' : f.type;
        const opts = f.type === 'tower' ? { height: rng.range(90, 150), radius: rng.range(12, 17), ruin: rng.range(0.2, 0.7) } : f.type === 'pylon' ? { height: rng.range(120, 180) } : { height: rng.range(70, 120) };
        this.add(mk(name, opts), this.matrix(s, t, this.floor(s, t) - 1.5, rng.range(0, 6.28)), f.type, s);
        return true;
      }
      case 'chain': {
        const H = f.height || fly + 62 + rng.range(0, 30), w = this.walls(s, H);
        const span = clamp(w.r - w.l + 16, 120, 520);
        const sag = clamp(span * 0.12, 18, 46), parts = mk('chainSpan', { span, sag, link: span > 300 ? 9 : 7 });
        this.add(parts, this.matrix(s, (w.l + w.r) / 2, fy + H), 'chain', s);
        if (parts) this.passAt(s, clamp((w.l + w.r) / 2, -30, 30), Math.max(32, H - sag - 34), 30);
        return true;
      }
      case 'ribs': {
        const R = clamp(tr.val('w', s) * 0.62, 70, 120);
        const parts = mk('wreckRibs', { count: f.count || 8, radius: R, spacing: 46 });
        this.add(parts, this.matrix(s, 0, fy - 3), 'ribs', s);
        if (parts) { this.passAt(s + 20, 0, R * 0.4, 28); this.passAt(s + (f.count || 8) * 46 - 40, 0, R * 0.4, 28); }
        return true;
      }
      case 'wall': {
        const w = this.walls(s, 30), len = clamp(w.r - w.l + 20, 120, 420), Hw = rng.range(62, 88);
        const M = this.matrix(s, (w.l + w.r) / 2, fy - 2), parts = mk('ruinWall', { length: len, height: Hw, thickness: 9, openings: Math.max(1, Math.round(len / 120)), ruin: rng.range(0.2, 0.6) });
        this.add(parts, M, 'wall', s);
        if (parts) {
          // thread an arch only when it is generous; otherwise the line hops over the top
          const o = parts.info && parts.info.openings && parts.info.openings.length ? this.opening(parts, 0, 28, 17) : null;
          if (o && o[2] >= 25) this.pass(s, M, o[0], o[1], o[2]); else this.passAt(s, clamp((w.l + w.r) / 2, -30, 30), Hw + 42, 30);
        }
        return true;
      }
      case 'skybridge': {
        const H = f.height || fly + rng.pick([-34, 44, 62, 85]), w = this.walls(s, Math.max(20, H));
        const span = clamp(w.r - w.l + 14, 80, 420);
        const parts = mk('skyBridge', { span, deck: 15, color: rng.pick([0xff2a8c, 0x18e0ff, 0xffa020, 0x9a5cff]) });
        this.add(parts, this.matrix(s, (w.l + w.r) / 2, fy + H), 'skybridge', s);
        if (parts) this.passAt(s, clamp((w.l + w.r) / 2, -40, 40), H > fly ? Math.max(30, H - 42) : H + 44, 30);
        return true;
      }
      case 'sign': {
        const sd = f.side || rng.sign(), H = fly + rng.range(-10, 70), w = this.walls(s, H);
        const t = sd > 0 ? w.r - 6 : w.l + 6;
        this.add(mk('holoSign', { width: rng.range(46, 80), height: rng.range(28, 44), color: rng.pick([0xff2a8c, 0x18e0ff, 0xffa020, 0x9a5cff]) }), this.matrix(s, t, fy + H, sd > 0 ? Math.PI / 2 : -Math.PI / 2), 'sign', s);
        return true;
      }
      case 'stationArch': {
        const w = this.walls(s, 50), span = clamp(w.r - w.l + 30, 120, 420);
        const Hs = clamp(fly + 70, 110, 170), M = this.matrix(s, (w.l + w.r) / 2, fy - 2), parts = mk('stationArch', { span, height: Hs, depth: 26 });
        this.add(parts, M, 'stationArch', s);
        if (parts) { const [ox, oy, or] = this.opening(parts, 0, Hs * 0.38, 28); this.pass(s, M, ox, oy, or); }
        return true;
      }
      case 'pipes': {
        const H = f.height || fly + rng.pick([-36, 46, 70]), w = this.walls(s, Math.max(16, H));
        const span = clamp(w.r - w.l + 16, 100, 420);
        const parts = mk('pipeRun', { span, radius: rng.range(3.5, 6), count: rng.int(2, 4) });
        this.add(parts, this.matrix(s, (w.l + w.r) / 2, fy + H), 'pipes', s);
        if (parts) this.passAt(s, clamp((w.l + w.r) / 2, -40, 40), H > fly ? Math.max(30, H - 40) : H + 42, 30);
        return true;
      }
      default: return false;
    }
  }

  // builds the whole list, yielding to the UI between pieces
  async buildAll(list, progress) {
    let i = 0, t0 = performance.now();
    for (const f of list) {
      try { this.build(f); } catch (e) { console.warn('set-piece failed', f.type, e); }
      i++;
      if (performance.now() - t0 > 60) { progress && progress(i / list.length); await tick(); t0 = performance.now(); }
    }
  }

  finish() {
    const level = this.level;
    let n = 0; for (const a of this.solid) n += a.length;
    if (!n) { level.bvh = null; level.blocked = () => false; return; }
    const pos = new Float32Array(n); let o = 0;
    for (const a of this.solid) { pos.set(a, o); o += a.length; }
    this.solid = null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    level.bvh = new MeshBVH(g, { maxLeafTris: 8 });
    const tmp = {};
    level.blocked = (p, r) => !!level.bvh.closestPointToPoint(p, tmp, 0, r);
  }
}

// ---- the plan: which pieces go where. Tags on track segments place the big moments; the rest is
// filled so that something worth flying through appears every few hundred metres.
const THEMES = {
  gorge:   { fill: ['arch', 'viaduct', 'ring', 'chain', 'bridge', 'tower', 'pylon', 'obelisk', 'overhang', 'wall'], w: [3, 2.2, 1.6, 1.2, 1.4, 1.2, 1, 0.8, 1.2, 0.8] },
  heights: { fill: ['arch', 'bridge', 'viaduct', 'chain', 'pylon', 'ring', 'overhang', 'pillar', 'tower'], w: [2.6, 2.2, 1.8, 1.2, 1.2, 1.2, 1.4, 1.2, 0.8] },
  wastes:  { fill: ['arch', 'fin', 'bridge', 'pillar', 'overhang', 'obelisk', 'chain', 'ring'], w: [3.4, 1.6, 2, 2, 1.6, 0.8, 0.8, 0.8] },
  quarter: { fill: ['skybridge', 'sign', 'pylon', 'ring', 'skybridge', 'sign'], w: [3, 2.4, 0.8, 0.8, 2, 2] },
  ring:    { fill: ['stationArch', 'pipes', 'pylon', 'stationArch', 'pipes', 'ribs'], w: [2.6, 2.6, 0.8, 2, 2, 0.6] },
};

export function planSetPieces(level) {
  const tr = level.track, def = level.def, T = THEMES[def.id] || THEMES.gorge;
  const rng = new RNG((def.seed || 1) * 7717 + 3);
  const list = [], taken = [];
  const free = (s, pad) => taken.every(([a, b]) => s + pad < a || s - pad > b);
  const push = (f, pad = 90) => { list.push(f); taken.push([f.s - pad, (f.s1 || f.s) + pad]); };
  const natural = !def.biome.city;
  for (const tg of tr.tags) {
    const mid = (tg.s0 + tg.s1) / 2;
    if (tg.tag === 'cave' && natural) push({ type: 'cave', s: tg.s0 + 120, s1: tg.s1 - 160 }, 60);
    if (tg.tag === 'cave' && !natural) for (let q = tg.s0 + 80; q < tg.s1 - 60; q += 170) push({ type: def.id === 'ring' ? 'stationArch' : 'skybridge', s: q }, 40);
    if (tg.tag === 'ark') { push({ type: 'ribs', s: mid - 180, count: 9 }, 230); }
    if (tg.tag === 'lake' && natural) { push({ type: 'ring', s: mid, t: 0, radius: 64 }, 120); push({ type: 'viaduct', s: tg.s1 - 150 }, 80); }
    if (tg.tag === 'lake' && def.id === 'quarter') push({ type: 'ring', s: mid, t: 0, radius: 60 }, 120);
    if (tg.tag === 'slot' && natural) { push({ type: 'arch', s: tg.s0 + 160 }, 80); push({ type: 'bridge', s: mid + 40 }, 80); }
    if (tg.tag === 'finish') push({ type: 'beacon', s: tr.s1, radius: 50 }, 160);
  }
  // fill
  let s = tr.s0 + 420, tw = 0; for (const w of T.w) tw += w;
  let last = '';
  while (s < tr.s1 - 260) {
    if (free(s, 110)) {
      let x = rng.next() * tw, type = T.fill[0];
      for (let i = 0; i < T.fill.length; i++) { x -= T.w[i]; if (x <= 0) { type = T.fill[i]; break; } }
      if (type === last) type = T.fill[(T.fill.indexOf(type) + 1 + rng.int(0, 2)) % T.fill.length];
      last = type;
      const wv = tr.val('w', s);
      if ((type === 'ring' || type === 'wall' || type === 'ribs') && wv < 100) type = natural ? 'arch' : T.fill[0];
      if (type === 'fin' && wv < 110) type = 'overhang';
      if (type === 'pillar' && (wv < 120 || tr.val('spires', s) > 0.2)) type = 'overhang';
      push({ type, s }, 100);
    }
    s += rng.range(350, 480);
  }
  // companions (masts, obelisks, towers, signs) go on the valley sides, midway between the big pieces
  const mains = list.map((f) => f.s1 ? (f.s + f.s1) / 2 : f.s).sort((a, b) => a - b);
  for (let i = 0; i + 1 < mains.length; i++) {
    const gap = mains[i + 1] - mains[i]; if (gap < 380) continue;
    const mid = (mains[i] + mains[i + 1]) / 2;
    if (natural && rng.chance(0.7)) list.push({ type: rng.pick(['pylon', 'obelisk', 'tower']), s: mid + rng.range(-20, 20), seed: 5 });
    if (!natural && def.id === 'quarter' && rng.chance(0.9)) list.push({ type: 'sign', s: mid + rng.range(-30, 30), seed: 5 });
    if (!natural && def.id === 'ring' && rng.chance(0.5)) list.push({ type: 'pylon', s: mid, seed: 5 });
  }
  list.sort((a, b) => a.s - b.s);
  return list;
}

// ---- instanced boulders and wall outcrops that break up the heightfield
export function scatterRocks(level, scatter, sp) {
  const mats = sp.mats, _mx = new THREE.Matrix4(), _qq = new THREE.Quaternion(), _pp = new THREE.Vector3(), _ss = new THREE.Vector3();
  const { track: tr, terrain, def } = level, B = def.biome;
  if (B.city || !terrain || typeof KIT.boulder !== 'function') return;   // maps without a heightfield (the Lot) have nothing to scatter on
  const style = B.rockStyle || 'granite', rng = new RNG(4242 + (def.seed || 1));
  const geoOf = (parts) => parts && parts.find((p) => p.mat === 'rock' || p.mat === 'ice');
  const variants = (name, n, mk) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const hi = geoOf(KIT[name](mk(i, 0)));
      let lo = null; try { lo = geoOf(KIT[name](mk(i, 1))); } catch (e) { lo = null; }
      if (hi) out.push({ lods: lo && lo.geometry !== hi.geometry ? [{ geometry: hi.geometry }, { geometry: lo.geometry }] : [{ geometry: hi.geometry }], material: mats.rock });
    }
    return out;
  };
  const boulders = variants('boulder', 4, (i, lod) => ({ radius: 1, style, seed: 31 + i * 17, lod }));
  const chunks = typeof KIT.cliffChunk === 'function' ? variants('cliffChunk', 3, (i, lod) => ({ width: 60, height: 80, depth: 30, style, seed: 77 + i * 13, lod })) : [];
  const col = new THREE.Color(), n = new THREE.Vector3();
  const dens = level.q.scatter;
  for (let s = 0; s < tr.length; s += 9) {
    const w = tr.val('w', s), run = tr.val('run', s), h = tr.heading(s);
    // boulders: talus at the wall foot + a few on the floor
    for (let rep = 0; rep < 3; rep++) if (boulders.length && rng.chance(0.6 * dens)) {
      const sd = rng.sign(), t = sd * (rng.chance(0.75) ? w * rng.range(0.85, 1.25) : w * rng.range(0.2, 0.85));
      const x = tr.x(s) - Math.cos(h) * t, z = tr.z(s) + Math.sin(h) * t;
      if (terrain.mask(x, z, 2) < 0.5) {
        const y = terrain.height(x, z); terrain.normal(x, z, n, 6);
        const r = rng.chance(0.16) ? rng.range(7, 15) : rng.range(2.2, 6.5);
        const v = rng.int(0, boulders.length - 1);
        col.setScalar(0.8 + rng.next() * 0.3);
        scatter.addRock('boulder' + v, boulders[v], s, x, y - r * 0.3, z, rng.range(0, 6.28), r, col, n.clone(), 0.6, { lodDist: 420, sy: rng.range(0.7, 1.1) });
        if (r > 3 && Math.abs(t) < w + 40) {
          const ck = Math.floor(x / scatter.cell) + ',' + Math.floor(z / scatter.cell);
          let arr = scatter.treeGrid.get(ck); if (!arr) scatter.treeGrid.set(ck, arr = []);
          arr.push({ x, z, y: y - r * 0.3, h: r * 1.5, r: r * 0.9, tr: r * 0.85, solid: true });
        }
      }
    }
    // outcrops fused into the walls
    for (let rep = 0; rep < 2; rep++) if (chunks.length && rng.chance(0.34 * dens)) {
      const sd = rng.sign(), up = rng.range(10, Math.min(190, tr.val('rim', s) * 0.7));
      const y0 = tr.y(s) + up;
      let t = 0; for (t = w * 0.6; t < w + run * 1.6; t += 5) { if (terrain.height(tr.x(s) - Math.cos(h) * t * sd, tr.z(s) + Math.sin(h) * t * sd) > y0) break; }
      const x = tr.x(s) - Math.cos(h) * t * sd, z = tr.z(s) + Math.sin(h) * t * sd;
      terrain.normal(x, z, n, 10);
      if (n.y < 0.82) {
        const yaw = Math.atan2(n.x, n.z);            // local +Z projects out of the wall
        const sc = rng.range(0.45, 1.25) * clamp(w / 110, 0.45, 1), v = rng.int(0, chunks.length - 1);
        col.setScalar(0.85 + rng.next() * 0.25);
        const px = x - n.x * 4 * sc, py = y0 - 34 * sc, pz = z - n.z * 4 * sc;
        scatter.addRock('chunk' + v, chunks[v], s, px, py, pz, yaw, sc, col, null, 0, { lodDist: 520 });
        const lodG = chunks[v].lods[chunks[v].lods.length - 1].geometry;
        sp.addSolid(lodG, _mx.compose(_pp.set(px, py, pz), _qq.setFromAxisAngle(UP, yaw), _ss.set(sc, sc, sc)));
      }
    }
  }
}
