// DRIFT WORLD — online lobbies. Everyone who enters the same 4-character code shares a lobby over the same free public
// MQTT brokers the phone controller uses (netlink.js): no account, no server of our own, works from the GitHub Pages site.
// Each player sends a small state packet (~15 Hz while driving, 1 Hz in menus): name, map, car, paint, pose, speed, score.
// Players on the same map see each other as translucent ghost cars with a name tag (no collisions), interpolated
// ~150 ms behind real time so the motion is smooth. The lobby survives map changes and trips to the main menu, and the
// code is remembered so a page reload rejoins it. Only game state goes over the wire: the name you chose, nothing else.
import * as THREE from 'three';
import { Broker, BROKERS } from '../game/netlink.js';
import { cleanName } from './namefilter.js';
import { leaderboard } from './leaderboard.js';

const NS = 'driftworld-mp-v1/', CODE_KEY = 'driftworld.mp.code', HOST_KEY = 'driftworld.mp.host', MODE_KEY = 'driftworld.mp.mode', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_TIMEOUT = 8, SEND_HZ = 20, GROUP_WAIT = 25, RUN = new Set(['play', 'countdown', 'paused']);
const _e = new THREE.Euler(), _v = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion();
const r2 = (x) => Math.round(x * 100) / 100;
const lerpAng = (a, b, f) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * f; };

export function normCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }

export class Multiplayer {
  constructor(game) {
    this.g = game; this.code = null; this.me = Math.random().toString(36).slice(2, 10);
    this.peers = new Map(); this.seen = new Map(); this.brokers = []; this.n = 0; this.sendT = 0; this.uiT = 0; this.clock = 0;
    this.onChange = null;                                     // menus refresh hook
    // [mp] modes, chosen by the lobby's host: 'ghost' = see-through cars, no contact, everyone starts on the same spot;
    // 'real' = solid cars that hit each other, starting side by side on a grid
    this.host = false; this.mode = 'ghost';
    try { this.mode = localStorage.getItem(MODE_KEY) === 'real' ? 'real' : 'ghost'; } catch (e) { /* private mode */ }
    this.badge = document.createElement('div'); this.badge.className = 'mp-badge'; this.badge.hidden = true;
    this.badge.onclick = (e) => { e.stopPropagation(); this.g.menus && this.g.menus.mpPanel && this.g.menus.mpPanel(); };
    this.tags = document.createElement('div'); this.tags.className = 'mp-tags';
    document.body.append(this.tags, this.badge);
    let saved = ''; try { saved = localStorage.getItem(CODE_KEY) || ''; } catch (e) { /* private mode */ }
    if (normCode(saved).length >= 4) this.join(saved, true);   // [mpb] back into the last lobby quietly: no badge until someone else is there
    addEventListener('pagehide', () => this.send({ t: 'bye' }));
  }
  get name() { return leaderboard.lastName() || 'PLAYER'; }
  get active() { return !!this.code; }
  get connected() { return this.brokers.some((b) => b.ok); }
  list() { return [...this.peers.values()].sort((a, b) => a.name.localeCompare(b.name)); }

  create() { let c = ''; for (let i = 0; i < 4; i++) c += ABC[Math.floor(Math.random() * ABC.length)]; try { localStorage.setItem(HOST_KEY, c); } catch (e) { /* private mode */ } this.join(c); return c; }
  /** host only: switch the lobby between 'ghost' and 'real' (everyone follows) */
  setMode(m) {
    if (!this.host) return false;
    m = m === 'real' ? 'real' : 'ghost'; if (m === this.mode) return true;
    this.mode = m; try { localStorage.setItem(MODE_KEY, m); } catch (e) { /* private mode */ }
    this.restyle(); this.sendT = 0; this.changed(); return true;
  }
  restyle() { for (const p of this.peers.values()) if (p.ghost && p.ghost.style !== this.mode) this.dropGhost(p, true); }
  join(code, auto = false) {
    code = normCode(code); if (code.length < 4) return false;
    if (!auto) this.explicit = true;   // [mpb] joined or created from the lobby panel this session
    if (code === this.code) return true;
    this.leave(true);
    this.code = code; this.topic = NS + code + '/all';
    let hc = ''; try { hc = localStorage.getItem(HOST_KEY) || ''; } catch (e) { /* private mode */ } this.host = hc === code;
    try { localStorage.setItem(CODE_KEY, code); } catch (e) { /* private mode */ }
    this.brokers = BROKERS.map((u) => new Broker(u, this.topic, (d) => this.recv(d), () => { this.sendT = 0; }));
    this.sendT = 0; this.changed();
    return true;
  }
  leave(quiet) {
    if (!this.code) return;
    this.send({ t: 'bye' });
    const bs = this.brokers; this.brokers = []; setTimeout(() => bs.forEach((b) => b.close()), 250);
    for (const p of this.peers.values()) this.dropGhost(p);
    this.peers.clear(); this.seen.clear(); this.code = null; this.host = false; this.group = null; this.tags.innerHTML = ''; if (!quiet) this.explicit = false;
    this.badge.hidden = true; this.badge.innerHTML = '';   // [mp] gone from the lobby at once, not on the next frame
    const R = this.g.run; if (R && R.hold) { R.hold = false; this.g.hud && this.g.hud.banner && this.g.hud.banner(''); }
    if (!quiet) { try { localStorage.removeItem(CODE_KEY); localStorage.removeItem(HOST_KEY); } catch (e) { /* private mode */ } }
    this.changed();
  }
  send(obj) {
    if (!this.code || !this.brokers.length) return;
    const s = JSON.stringify({ ...obj, _s: this.me, _n: ++this.n });
    for (const b of this.brokers) b.publish(this.topic, s);
  }
  recv(d) {
    if (!d || d._s === this.me || typeof d._s !== 'string') return;
    const last = this.seen.get(d._s) || 0; if (!(d._n > last)) return; this.seen.set(d._s, d._n);
    if (d.t === 'bye') { const p = this.peers.get(d._s); if (p) { this.dropGhost(p); this.peers.delete(d._s); this.changed(); } return; }
    // [mp] group start: the host's 'go' loads everyone into its map; its 'start' releases the grid once all are on the line
    if (d.t === 'go' && d.ho && !this.host && typeof d.id === 'string') {
      if (!this.group || this.group.id !== d.id) { this.group = { id: d.id, map: String(d.map || ''), started: false, host: false }; this.joinGroupRun(); }
      return;
    }
    if (d.t === 'start' && d.ho && this.group && this.group.id === d.id && !this.group.started) { this.group.started = true; this.releaseHold(); return; }
    if (d.t !== 'st') return;
    let p = this.peers.get(d._s), isNew = false;
    if (!p) { p = { id: d._s, samples: [], ghost: null, tag: null, loading: null }; this.peers.set(d._s, p); isNew = true; }
    const c = cleanName(String(d.nm || '')); const name = c.ok ? c.name : 'PLAYER';
    const moved = p.map !== d.map || p.state !== d.st || p.name !== name;
    p.name = name; p.map = String(d.map || ''); p.car = String(d.car || ''); p.paint = d.pt ?? null; p.state = String(d.st || 'menu');
    p.score = Math.max(0, Math.round(+d.sc || 0)); p.speed = +d.sp || 0; p.seen = this.clock; p.host = !!d.ho; p.rd = typeof d.rd === 'string' ? d.rd : '';
    if (p.host && !this.host && (d.md === 'real' || d.md === 'ghost') && d.md !== this.mode) { this.mode = d.md; this.restyle(); this.changed(); }
    if (Array.isArray(d.p) && d.p.length >= 6 && d.p.every(Number.isFinite)) {
      // [mp] place samples on the SENDER's clock (mapped to ours by the smallest seen offset, which drifts up slowly), so
      // broker jitter does not shake the car; the playback delay adapts to how jittery this player's packets are
      let ts = this.clock;
      if (Number.isFinite(d.tm)) {
        const est = this.clock - d.tm;
        p.off = p.off == null || est < p.off ? est : p.off + 0.0015;
        p.jit = (p.jit ?? 0.03) + ((est - p.off) - (p.jit ?? 0.03)) * 0.1;
        ts = d.tm + p.off;
      }
      const L = p.samples[p.samples.length - 1];
      if (!L || ts > L.t + 1e-4) {
        p.samples.push({ t: ts, x: d.p[0], y: d.p[1], z: d.p[2], h: d.p[3], pi: d.p[4], ro: d.p[5], vx: Number.isFinite(d.p[6]) ? d.p[6] : null, vz: Number.isFinite(d.p[7]) ? d.p[7] : null, br: +d.br || 0 });
        if (p.samples.length > 60) p.samples.splice(0, p.samples.length - 60);
      }
    }
    if (isNew || moved) this.changed();
  }
  changed() { this.uiT = 0; try { this.onChange && this.onChange(); } catch (e) { /* menu gone */ } }

  // ---- every frame (from game.loop, menus included)
  update(dt) {
    if (!this.code) { this.badge.hidden = true; return; }
    this.clock += dt;
    const g = this.g, inRun = RUN.has(g.state) && !!g.run, v = g.veh;
    // send
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = inRun && g.state !== 'paused' ? 1 / SEND_HZ : 1;
      const m = { t: 'st', nm: this.name, map: inRun ? g.mapId : '', car: g.save && g.save.car, pt: g.save && g.save.paint, st: inRun ? g.state : (g.state === 'loading' ? 'loading' : 'menu'), ho: this.host ? 1 : 0, md: this.mode, tm: Math.round(this.clock * 1000) / 1000, rd: g.run && g.run.hold && this.group ? this.group.id : '', sc: g.scoring && !(g.run && g.run.free) ? Math.round(g.scoring.score || 0) : 0 };   // [ui] practice maps send no score
      if (inRun && v) { m.p = [r2(v.x), r2(v.y ?? 0), r2(v.z), Math.round(v.h * 1000) / 1000, r2(Math.atan(v.slopeF || 0)), r2(Math.atan(v.slopeR || 0)), r2(v.vx || 0), r2(v.vz || 0)]; m.sp = r2(v.speed || 0); m.br = r2(v.brake || 0); }
      this.send(m);
    }
    this.groupTick(dt);
    // forget players who went quiet
    for (const [id, p] of this.peers) if (this.clock - p.seen > PEER_TIMEOUT) { this.dropGhost(p); this.peers.delete(id); this.changed(); }
    // ghosts
    for (const p of this.peers.values()) {
      const show = inRun && p.map === g.mapId && RUN.has(p.state) && p.samples.length > 0;
      if (show) this.poseGhost(p, dt); else this.hideGhost(p);
    }
    // badge (twice a second)
    this.uiT -= dt; if (this.uiT <= 0) { this.uiT = 0.5; this.drawBadge(inRun); }
  }

  // ---- [mp] group start (host): load everyone into the host's map, start the countdown when all are on the grid
  hostGroup(mapId) {
    if (!this.code || !this.host || !this.peers.size) { this.group = null; return; }
    const id = Math.random().toString(36).slice(2, 10);
    this.group = { id, map: mapId, started: false, host: true, members: new Set(this.peers.keys()), t0: this.clock, goT: 0 };
    this.send({ t: 'go', id, map: mapId, ho: 1 });
  }
  groupTick(dt) {
    const G = this.group, g = this.g; if (!G) return;
    if (G.started) { if (G.host && this.clock - G.startT < 10 && (G.goT -= dt) <= 0) { G.goT = 1; this.send({ t: 'start', id: G.id, ho: 1 }); } return; }   // late or lossy peers
    if (!G.host) {
      if (G.map !== g.mapId && g.state !== 'loading' && this.clock - (G.tryT || 0) > 3) this.joinGroupRun();
      // the host is already racing (we missed 'start'), or nobody answered for too long: go
      const H = [...this.peers.values()].find((q) => q.host);
      if (g.run && g.run.hold && ((H && H.map === G.map && H.state === 'play') || (g.run.holdAge = (g.run.holdAge || 0) + dt) > GROUP_WAIT + 5)) { G.started = true; this.releaseHold(); }
      return;
    }
    if ((G.goT -= dt) <= 0) { G.goT = 1; this.send({ t: 'go', id: G.id, map: G.map, ho: 1 }); }   // repeat for late or lossy peers
    for (const id of [...G.members]) if (!this.peers.has(id)) G.members.delete(id);
    const meReady = !!(g.run && g.run.hold && g.mapId === G.map);
    const allReady = [...G.members].every((id) => this.peers.get(id).rd === G.id);
    if (meReady && (allReady || this.clock - G.t0 > GROUP_WAIT)) { G.started = true; G.startT = this.clock; G.goT = 1; this.send({ t: 'start', id: G.id, ho: 1 }); this.send({ t: 'start', id: G.id, ho: 1 }); this.releaseHold(); }
  }
  joinGroupRun() {
    const G = this.group, g = this.g; if (!G) return; G.tryT = this.clock;
    if (!G.map) return;
    try { if (g.mapId === G.map && g.run && RUN.has(g.state)) g.restart(); else if (g.state !== 'loading') g.start(G.map); } catch (e) { /* stay */ }
  }
  /** game.begin() asks: should this run wait on the grid for the others? */
  holdFor(mapId) { const G = this.group; return !!(G && !G.started && G.map === mapId); }
  releaseHold() { const R = this.g.run; if (R && R.hold) { R.hold = false; this.g.hud && this.g.hud.banner && this.g.hud.banner(''); } }
  waitingNames() { const G = this.group; if (!G) return ''; const ids = G.host ? [...G.members] : [...this.peers.keys()]; return ids.map((id) => this.peers.get(id)).filter((p) => p && p.rd !== G.id).map((p) => p.name).slice(0, 4).join(', '); }

  drawBadge(inRun) {
    const B = this.badge, ps = this.list(), on = this.connected;
    // [mpb] only while really in a lobby: joined from the panel this session, or others are there. A lobby rejoined quietly
    // from the last session with nobody in it shows nothing
    if (!this.explicit && !ps.length) { B.hidden = true; return; }
    B.hidden = false; B.classList.toggle('ingame', inRun); B.classList.toggle('off', !on);
    const with_ = ps.length ? ps.map((p) => p.name).slice(0, 3).join(', ') + (ps.length > 3 ? ` +${ps.length - 3}` : '') : '';
    const where = inRun ? 'IN GAME' : 'IN LOBBY';
    B.innerHTML = `<i class="dot"></i><b>${where}</b>${with_ ? ` <span>with ${esc(with_)}</span>` : ' <span>waiting for players</span>'}<em>${this.code}</em>`;
    if (!on) B.innerHTML = `<i class="dot"></i><b>CONNECTING</b><em>${this.code}</em>`;
  }

  // ---- ghost cars
  ensureGhost(p) {
    const g = this.g;
    if (p.ghost && p.ghost.car === p.car && p.ghost.paint === p.paint && p.ghost.style === this.mode) return p.ghost;
    if (p.ghost && p.ghost.style !== this.mode && !p.loading) this.dropGhost(p, true);
    if (p.loading) return null;
    const want = p.car, paint = p.paint;
    p.loading = (async () => {
      let model = null;
      try { if (g.mCar && g.mCar.loadCar) model = await g.mCar.loadCar(want, paint != null ? { paint } : {}); } catch (e) { /* unknown car: fall back below */ }
      if (!model) { try { model = await g.mCar.loadCar(g.save.car); } catch (e) { model = null; } }
      p.loading = null;
      if (!model || !this.peers.has(p.id)) { model && model.dispose && model.dispose(); return; }
      this.dropGhost(p, true);
      const style = this.mode;
      if (style === 'ghost') model.root.traverse((o) => {
        if (!o.isMesh) return; o.castShadow = false; o.receiveShadow = false;
        const ghostly = (m) => { const c = m.clone(); c.transparent = true; c.opacity = Math.min(c.opacity ?? 1, 0.5); c.depthWrite = true; c.userData.mpGhost = true; return c; };
        o.material = Array.isArray(o.material) ? o.material.map(ghostly) : ghostly(o.material);
      });
      else model.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.noShadow; o.receiveShadow = true; } });
      p.ghost = { model, car: want, paint, wheel: 0, style, x: 0, z: 0, h: 0, vx: 0, vz: 0 };
      if (!p.tag) { p.tag = document.createElement('div'); p.tag.className = 'mp-tag'; this.tags.append(p.tag); }
    })();
    return null;
  }
  poseGhost(p, dt) {
    const G = this.ensureGhost(p); if (!G) return;
    const g = this.g, M = G.model, S = p.samples;
    // [mp] playback delay: one send interval plus twice this player's measured jitter (60..250 ms)
    const delay = Math.min(0.25, Math.max(0.06, 1 / SEND_HZ + 2 * (p.jit ?? 0.03))), t = this.clock - delay;
    let a = S[S.length - 1], b = a, ext = 0;
    if (t < S[0].t) { a = b = S[0]; }
    else if (t >= a.t) { ext = Math.min(0.35, t - a.t); }               // ran out of packets: carry on along the last velocity
    else for (let i = S.length - 1; i > 0; i--) if (S[i - 1].t <= t) { a = S[i - 1]; b = S[i]; break; }
    const span = b.t - a.t, f = span > 1e-4 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0;
    let x, y, z;
    if (ext > 0 || a === b) {
      const vx = a.vx ?? 0, vz = a.vz ?? 0; x = a.x + vx * ext; y = a.y; z = a.z + vz * ext;
    } else {
      // cubic Hermite with the sent velocities: smooth through every packet, no corners at 20 Hz
      const avx = a.vx ?? (b.x - a.x) / span, avz = a.vz ?? (b.z - a.z) / span, bvx = b.vx ?? avx, bvz = b.vz ?? avz;
      const f2 = f * f, f3 = f2 * f, h00 = 2 * f3 - 3 * f2 + 1, h10 = f3 - 2 * f2 + f, h01 = -2 * f3 + 3 * f2, h11 = f3 - f2;
      x = h00 * a.x + h10 * span * avx + h01 * b.x + h11 * span * bvx;
      z = h00 * a.z + h10 * span * avz + h01 * b.z + h11 * span * bvz;
      y = a.y + (b.y - a.y) * f;
    }
    if (!M.root.parent) g.scene.add(M.root);
    M.root.visible = true;
    // snap if they teleported (restart, new map); otherwise only soak up tiny corrections
    if (G.placed && _v.set(x, y, z).distanceToSquared(M.root.position) < 25 * 25) M.root.position.lerp(_v, Math.min(1, dt * 30)); else M.root.position.set(x, y, z);
    G.placed = true;
    const hh = ext > 0 ? a.h : lerpAng(a.h, b.h, f);
    _e.set(a.pi + (b.pi - a.pi) * f, hh + Math.PI, a.ro + (b.ro - a.ro) * f, 'YXZ'); M.root.quaternion.setFromEuler(_e);
    G.x = M.root.position.x; G.z = M.root.position.z; G.h = hh; G.y = M.root.position.y;
    G.vx = a.vx ?? (span > 1e-4 ? (b.x - a.x) / span : 0); G.vz = a.vz ?? (span > 1e-4 ? (b.z - a.z) / span : 0);
    G.live = true;
    G.wheel -= (p.speed / 0.33) * dt; if (M.wheels) for (const w of M.wheels) if (w) w.rotation.x = G.wheel;
    // name tag above the roof
    if (p.tag && g.state === 'paused') p.tag.hidden = true;
    else if (p.tag && g.camera) {
      _v.copy(M.root.position); _v.y += 1.9; _v.project(g.camera);
      const dist = g.camera.position.distanceTo(M.root.position), vis = _v.z < 1 && _v.z > -1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && dist < 600;
      p.tag.hidden = !vis;
      if (vis) {
        p.tag.style.transform = `translate(${((_v.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - _v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%) scale(${Math.max(0.6, Math.min(1, 40 / Math.max(1, dist))).toFixed(2)})`;
        const txt = `${esc(p.name)}<i>${p.score ? p.score.toLocaleString() : ''}</i>`; if (p.tag._t !== txt) { p.tag._t = txt; p.tag.innerHTML = txt; }
      }
    }
  }
  // [mp] realistic mode: the other cars are solid. Each player resolves its own car against the others (moving, heavy
  // obstacles at their latest pose), so a hit pushes both apart on both screens. corners = vehicle.corners() output.
  collide(v, corners) {
    if (this.mode !== 'real' || !this.code) return;
    const HW = 0.95, HL = 2.3;
    for (const p of this.peers.values()) {
      const G = p.ghost; if (!G || !G.live) continue;
      const dx = v.x - G.x, dz = v.z - G.z; if (dx * dx + dz * dz > 49 || Math.abs((v.y ?? 0) - (G.y ?? 0)) > 2.5) continue;
      const fx = Math.sin(G.h), fz = Math.cos(G.h), rx = -fz, rz = fx;              // their forward / right
      const mfx = Math.sin(v.h), mfz = Math.cos(v.h), mrx = -mfz, mrz = mfx;        // mine
      const hit = (px, pz, nx, nz, pen) => { v.vx -= G.vx; v.vz -= G.vz; v.contact(px, pz, nx, nz, Math.min(pen, 0.5), 0.22, 0.25); v.vx += G.vx; v.vz += G.vz; };
      // my corners inside their box
      for (let k = 0; k < 4; k++) {
        const px = corners[k * 2], pz = corners[k * 2 + 1], lx = px - G.x, lz = pz - G.z;
        const a = lx * fx + lz * fz, b = lx * rx + lz * rz, ea = HL - Math.abs(a), eb = HW - Math.abs(b);
        if (ea <= 0 || eb <= 0) continue;
        if (ea < eb) hit(px, pz, fx * Math.sign(a), fz * Math.sign(a), ea); else hit(px, pz, rx * Math.sign(b), rz * Math.sign(b), eb);
      }
      // their corners inside my box
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        const px = G.x + fx * HL * sa + rx * HW * sb, pz = G.z + fz * HL * sa + rz * HW * sb, lx = px - v.x, lz = pz - v.z;
        const a = lx * mfx + lz * mfz, b = lx * mrx + lz * mrz, ea = HL - Math.abs(a), eb = HW - Math.abs(b);
        if (ea <= 0 || eb <= 0) continue;
        if (ea < eb) hit(px, pz, -mfx * Math.sign(a), -mfz * Math.sign(a), ea); else hit(px, pz, -mrx * Math.sign(b), -mrz * Math.sign(b), eb);
      }
    }
  }
  // [mp] realistic mode start grid: players on this map, ordered by id, two abreast, rows 7 m apart.
  // Returns { side, back } in meters (side + = right of the start line's center), or null (ghost mode: same spot).
  gridSlot(mapId) {
    if (this.mode !== 'real' || !this.code) return null;
    const ids = [this.me]; for (const p of this.peers.values()) if (p.map === mapId || p.state === 'menu' || p.state === 'loading') ids.push(p.id);
    if (ids.length < 2) return null;
    ids.sort(); const i = ids.indexOf(this.me);
    return { side: (i % 2 ? 1 : -1) * 2.6, back: Math.floor(i / 2) * 7 };
  }
  hideGhost(p) { if (p.ghost) { p.ghost.model.root.visible = false; p.ghost.live = false; } if (p.tag) p.tag.hidden = true; if (p.ghost) p.ghost.placed = false; }
  dropGhost(p, keepTag) {
    if (p.ghost) { const r = p.ghost.model.root; r.parent && r.parent.remove(r); r.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.userData.mpGhost) m.dispose(); }); }); p.ghost.model.dispose && p.ghost.model.dispose(); p.ghost = null; }
    if (p.tag && !keepTag) { p.tag.remove(); p.tag = null; }
  }
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
