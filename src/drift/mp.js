// DRIFT WORLD — online lobbies. Everyone who enters the same 4-character code shares a lobby over the same free public
// MQTT brokers the phone controller uses (netlink.js): no account, no server of our own, works from the GitHub Pages site.
// Each player sends a small state packet (20 Hz while driving, 1 Hz in menus): name, map, car, paint, pose, velocity, yaw
// rate, score. Players on the same map see each other (ghost: see-through, no contact; real: solid cars). [mpfix] A remote
// car is drawn where it is NOW: dead-reckoned from its latest packet by the measured one-way latency (velocity + yaw rate),
// with the drawn pose easing onto that prediction (no 150 ms lag behind the real car, no snapping). The lobby survives map changes and trips to the main menu, and the
// code is remembered so a page reload rejoins it. Only game state goes over the wire: the name you chose, nothing else.
import * as THREE from 'three';
import { Broker, BROKERS } from '../game/netlink.js';
import { cleanName, maskText } from './namefilter.js';
import { leaderboard } from './leaderboard.js';

const NS = 'driftworld-mp-v1/', CODE_KEY = 'driftworld.mp.code', HOST_KEY = 'driftworld.mp.host', MODE_KEY = 'driftworld.mp.mode', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_TIMEOUT = 8, SEND_HZ = 20, GROUP_WAIT = 25, RUN = new Set(['play', 'countdown', 'paused']);
const CHAT_MAX = 80, CHAT_LOG = 30, CHAT_FADE = 6;   // [chat] message length, log size, seconds a message stays in the feed
const BAN_KEY = 'driftworld.mp.banned';   // [kick] lobby codes this tab was removed from (sessionStorage)
const PRED_MAX = 0.45, SMOOTH_T = 0.09, SNAP_D = 7;   // [mpfix] dead reckoning: at most 0.45 s ahead; the drawn car eases onto the prediction in ~90 ms; teleports past 7 m
const r3 = (x) => Math.round(x * 1000) / 1000;
// [mpfix] host flag per tab (sessionStorage): two tabs of one browser share localStorage, and both used to think they were the host
const ss = { get(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } }, del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* private mode */ } } };
const _e = new THREE.Euler(), _v = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion();
const r2 = (x) => Math.round(x * 100) / 100;
const lerpAng = (a, b, f) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * f; };

export function normCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }

export class Multiplayer {
  constructor(game) {
    this.g = game; this.code = null; this.me = Math.random().toString(36).slice(2, 10);
    this.peers = new Map(); this.seen = new Map(); this.brokers = []; this.n = 0; this.sendT = 0; this.uiT = 0; this.clock = performance.now() / 1000;   // [sync] a real clock (seconds): the shared start time is set in it
    this.onChange = null;                                     // menus refresh hook
    // [mp] modes, chosen by the lobby's host: 'ghost' = see-through cars, no contact, everyone starts on the same spot;
    // 'real' = solid cars that hit each other, starting side by side on a grid
    this.host = false; this.mode = 'ghost';
    try { this.mode = localStorage.getItem(MODE_KEY) === 'real' ? 'real' : 'ghost'; } catch (e) { /* private mode */ }
    this.badge = document.createElement('div'); this.badge.className = 'mp-badge'; this.badge.hidden = true;
    this.badge.onclick = (e) => { e.stopPropagation(); this.g.menus && this.g.menus.mpPanel && this.g.menus.mpPanel(); };
    this.tags = document.createElement('div'); this.tags.className = 'mp-tags';
    // [chat] lobby chat: the log (last 30), the feed (last 4, each fades after 6 s), the in-run input (T or Enter)
    this.chat = []; this.chatT = 0; this.chatSubs = new Set();
    this.feed = document.createElement('div'); this.feed.className = 'mp-feed'; this.feed.hidden = true;
    this.chatIn = document.createElement('input'); Object.assign(this.chatIn, { type: 'text', maxLength: CHAT_MAX, placeholder: 'SAY SOMETHING · ENTER SENDS · ESC CANCELS', autocomplete: 'off', spellcheck: false }); this.chatIn.className = 'mp-chatin'; this.chatIn.hidden = true;
    this.chatIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this.say(this.chatIn.value); this.closeChat(); } else if (e.code === 'Escape') { e.preventDefault(); this.closeChat(); } });
    this.chatIn.addEventListener('keyup', (e) => e.stopPropagation());
    this.chatIn.addEventListener('blur', () => this.closeChat());
    addEventListener('keydown', (e) => {
      const g = this.g, t = e.target, tag = t && t.tagName; if (e.repeat || !this.code || !this.peers.size || tag === 'INPUT' || tag === 'TEXTAREA' || (g.state !== 'play' && g.state !== 'countdown')) return;
      const coach = g.hud && g.hud.coach; if (e.code === 'KeyT' || ((e.code === 'Enter' || e.code === 'NumpadEnter') && !(coach && coach.active))) { e.preventDefault(); this.openChat(); }
    });
    document.body.append(this.tags, this.badge, this.chatIn, this.feed);
    let saved = ''; try { saved = localStorage.getItem(CODE_KEY) || ''; } catch (e) { /* private mode */ }
    if (normCode(saved).length >= 4) this.join(saved, true);   // [mpb] back into the last lobby quietly: no badge until someone else is there
    addEventListener('pagehide', () => this.send({ t: 'bye' }));
    // [mpfix] a tab in the background gets no animation frames: keep the lobby alive from a timer (state at 1 Hz, the group
    // start), so the others neither drop this player nor wait on it, and the host's next race still pulls it along
    this._upd = performance.now();
    setInterval(() => { if (!this.code || performance.now() - this._upd < 1500) return; try { this.clock = performance.now() / 1000; this.sendState(); this.groupTick(1); } catch (e) { /* next tick */ } }, 1000);
  }
  get name() { return leaderboard.lastName() || 'PLAYER'; }
  get active() { return !!this.code; }
  get connected() { return this.brokers.some((b) => b.ok); }
  list() { return [...this.peers.values()].sort((a, b) => a.name.localeCompare(b.name)); }

  create() { let c = ''; for (let i = 0; i < 4; i++) c += ABC[Math.floor(Math.random() * ABC.length)]; ss.set(HOST_KEY, c); this.join(c); return c; }
  /** [mpfix] someone in the lobby is the host (and it is not me) */
  hostPresent() { for (const p of this.peers.values()) if (p.host) return true; return false; }
  /** host only: switch the lobby between 'ghost' and 'real' (everyone follows) */
  setMode(m) {
    if (!this.host) return false;
    m = m === 'real' ? 'real' : 'ghost'; if (m === this.mode) return true;
    this.mode = m; try { localStorage.setItem(MODE_KEY, m); } catch (e) { /* private mode */ }
    this.restyle(); this.sendT = 0; this.changed(); return true;
  }
  restyle() { for (const p of this.peers.values()) if (p.ghost && p.ghost.style !== this.mode) this.dropGhost(p, true); }
  // ---- [kick] the host removes a player: it is told to leave and the host ignores it from then on (this session); the
  // kicked tab remembers the code (sessionStorage) and will not rejoin it. A kick counts only from the lobby's host
  // (the player claiming host; with two claims, the lower id, the same rule as above), never from anyone else.
  banned() { try { return JSON.parse(ss.get(BAN_KEY) || '[]'); } catch (e) { return []; } }
  isBanned(code) { return this.banned().includes(normCode(code)); }
  kick(id) {
    if (!this.host || !this.peers.has(id)) return false;
    (this.bans || (this.bans = new Set())).add(id);
    this.send({ t: 'kick', to: id, ho: 1 }); this.send({ t: 'kick', to: id, ho: 1 });
    const p = this.peers.get(id); this.dropGhost(p); this.peers.delete(id); if (this.group && this.group.members) this.group.members.delete(id);
    this.changed(); return true;
  }
  lobbyHost() { let h = null; for (const p of this.peers.values()) if (p.host && (!h || p.id < h.id)) h = p; return h; }
  kicked() {
    const code = this.code; if (!code) return;
    const b = this.banned(); if (!b.includes(code)) { b.push(code); ss.set(BAN_KEY, JSON.stringify(b)); }
    this.leave();
    const g = this.g, msg = 'Removed from the lobby by the host.';
    try { if (RUN.has(g.state) && g.hud && g.hud.toast) g.hud.toast('REMOVED FROM THE LOBBY', 'by the host', 3.5); else if (g.menus && g.menus.toastModal) g.menus.toastModal(msg); } catch (e) { /* menus gone */ }
  }
  join(code, auto = false) {
    code = normCode(code); if (code.length < 4) return false;
    if (this.isBanned(code)) return false;   // [kick] removed from this lobby earlier this session
    if (!auto) this.explicit = true;   // [mpb] joined or created from the lobby panel this session
    if (code === this.code) return true;
    this.leave(true);
    this.code = code; this.topic = NS + code + '/all';
    this.host = ss.get(HOST_KEY) === code; this.noHostT = 0;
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
    if (!quiet) { try { localStorage.removeItem(CODE_KEY); } catch (e) { /* private mode */ } ss.del(HOST_KEY); }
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
    if (this.bans && this.bans.has(d._s)) { if (this.host && this.clock - (this.banT || -9) > 2) { this.banT = this.clock; this.send({ t: 'kick', to: d._s, ho: 1 }); } return; }   // [kick] still here: told again, otherwise ignored
    if (d.t === 'kick') { const H = this.lobbyHost(); if (d.to === this.me && !this.host && H && H.id === d._s) this.kicked(); return; }   // [kick] only the lobby's host
    if (d.t === 'bye') { const p = this.peers.get(d._s); if (p) { this.dropGhost(p); this.peers.delete(d._s); this.changed(); } return; }
    // [mp] group start: the host's 'go' loads everyone into its map; its 'start' releases the grid once all are on the line
    if (d.t === 'go' && d.ho && !this.host && typeof d.id === 'string') {
      if (!this.group || this.group.id !== d.id) { this.group = { id: d.id, map: String(d.map || ''), started: false, host: false }; this.joinGroupRun(); }
      return;
    }
    if (d.t === 'start' && d.ho && this.group && this.group.id === d.id && !this.group.started) {
      // [sync] GO at the host's shared instant d.at (host clock), mapped to ours with the measured offset
      const H = this.peers.get(d._s); this.group.started = true;
      if (Number.isFinite(d.at) && H && Number.isFinite(H.coff)) this.group.goLocal = d.at - H.coff; else this.releaseHold(); this.lastSync = { at: d.at, coff: H && H.coff, goLocal: this.group.goLocal, rx: this.clock };
      this.syncTick(); return;
    }
    // [mpfix] latency probe: every 2 s each player pings, everyone answers at once; half the round trip is how far ahead a
    // remote car is predicted
    if (d.t === 'pi') { if (Number.isFinite(d.tm)) this.send({ t: 'po', to: d._s, tm: d.tm, t1: r3(this.clock) }); return; }
    if (d.t === 'po') {
      const p = this.peers.get(d._s); if (d.to !== this.me || !p || !Number.isFinite(d.tm)) return;
      const rtt = Math.min(1.5, Math.max(0.01, this.clock - d.tm)); p.rtt = p.rtt == null ? rtt : rtt < p.rtt ? p.rtt + (rtt - p.rtt) * 0.5 : p.rtt + (rtt - p.rtt) * 0.15;
      // [sync] NTP-style clock offset (their clock minus mine): ((t1 - t0) + (t2 - t3)) / 2, t2 = t1 (they answer at once);
      // the median of the last 9 samples
      // (NTP's clock filter: the samples with the shortest round trips, since a reply held up by a busy frame (a map
      // loading) skews its offset by half the hold; the median of the 5 quickest of the last 15)
      if (Number.isFinite(d.t1)) { const o = ((d.t1 - d.tm) + (d.t1 - this.clock)) / 2, S = p.offs || (p.offs = []); S.push([rtt, o]); if (S.length > 15) S.shift(); const q = S.slice().sort((a, b) => a[0] - b[0]).slice(0, 5).map((x) => x[1]).sort((a, b) => a - b); p.coff = q[q.length >> 1]; }
      return;
    }
    if (d.t === 'ch') { const p = this.peers.get(d._s); if (p && typeof d.tx === 'string') this.addChat(p.name, d.tx, false); return; }   // [chat] from a known player only
    if (d.t !== 'st') return;
    let p = this.peers.get(d._s), isNew = false;
    if (!p) { p = { id: d._s, samples: [], ghost: null, tag: null, loading: null }; this.peers.set(d._s, p); isNew = true; }
    const c = cleanName(String(d.nm || '')); const name = c.ok ? c.name : 'PLAYER';
    const moved = p.map !== d.map || p.state !== d.st || p.name !== name;
    p.name = name; p.map = String(d.map || ''); p.car = String(d.car || ''); p.paint = d.pt ?? null; p.state = String(d.st || 'menu');
    p.score = Math.max(0, Math.round(+d.sc || 0)); p.speed = +d.sp || 0; p.seen = this.clock; p.host = !!d.ho; p.rd = typeof d.rd === 'string' ? d.rd : '';
    if (p.host && !this.host && (d.md === 'real' || d.md === 'ghost') && d.md !== this.mode) { this.mode = d.md; this.restyle(); this.changed(); }
    if (p.host && this.host && d._s < this.me) { this.host = false; ss.del(HOST_KEY); this.changed(); }   // [mpfix] two hosts (a copied tab): the lower id keeps it
    // [mpfix] outline for contacts (half length, half width, center offset), mass, and the run for the race results
    if (Array.isArray(d.dm) && d.dm.length === 3 && d.dm.every(Number.isFinite)) p.dm = d.dm;
    if (Number.isFinite(d.ms) && d.ms > 300 && d.ms < 4000) p.ms = d.ms;
    p.run = Array.isArray(d.r) && d.r.length >= 5 ? { map: String(d.r[0] || ''), gid: String(d.r[1] || ''), fin: !!d.r[2], score: +d.r[3] || 0, time: +d.r[4] || 0, lap: !!d.r[5] } : null;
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
        p.samples.push({ t: ts, x: d.p[0], y: d.p[1], z: d.p[2], h: d.p[3], pi: d.p[4], ro: d.p[5], vx: Number.isFinite(d.p[6]) ? d.p[6] : 0, vz: Number.isFinite(d.p[7]) ? d.p[7] : 0, w: Number.isFinite(d.p[8]) ? d.p[8] : 0, br: +d.br || 0 });
        if (p.samples.length > 8) p.samples.splice(0, p.samples.length - 8);
      }
    }
    if (isNew || moved) this.changed();
  }
  sendState() {
    const g = this.g, inRun = RUN.has(g.state) && !!g.run, v = g.veh, R = g.run, sc = g.scoring;
    const live = sc ? (sc.score || 0) + Math.round(sc.chain || 0) : 0;
    const m = { t: 'st', nm: this.name, map: inRun ? g.mapId : '', car: g.save && g.save.car, pt: this.paintHex(), st: inRun ? g.state : g.state === 'loading' ? 'loading' : g.state === 'results' ? 'results' : 'menu', ho: this.host ? 1 : 0, md: this.mode, tm: r3(this.clock), rd: R && R.hold && this.group ? this.group.id : '', sc: sc && !(R && R.free) ? Math.round(live) : 0 };   // [ui] practice maps send no score
    // [mpfix] the run (driving and on the results): map, group, finished, score (lap maps: best lap), time, lap mode
    if (R && g.mapId && (inRun || g.state === 'results')) {
      const res = R.finished && g.results && g.results.map === g.mapId ? g.results : null, lap = !!(res ? res.lapMode : R.circuit);
      m.r = [g.mapId, this.group ? this.group.id : '', R.finished ? 1 : 0, res ? (lap ? r3(res.bestLap || 0) : Math.round(res.score || 0)) : R.free ? 0 : Math.round(live), r2(res ? res.time || R.time || 0 : R.time || 0), lap ? 1 : 0];
    }
    if (inRun && v) {
      m.p = [r2(v.x), r2(v.y ?? 0), r2(v.z), r3(v.h), r2(Math.atan(v.slopeF || 0)), r2(Math.atan(v.slopeR || 0)), r2(v.vx || 0), r2(v.vz || 0), r3(v.r || 0)]; m.sp = r2(v.speed || 0); m.br = r2(v.brake || 0);
      if (this.mode === 'real') { const O = v.ol; if (O) m.dm = [r2(O.hl), r2(O.hw), r2(O.c)]; m.ms = Math.round(v.S && v.S.mass || 1300); }
    }
    this.send(m);
  }
  paintHex() { const g = this.g; try { const c = g.save && g.save.car, p = g.paintOf ? g.paintOf(c) : null; return p && p.hex ? p.hex : g.save.paint; } catch (e) { return g.save && g.save.paint; } }
  /** [mp] the minimap's dots: lobby players driving this map, with their paint */
  minimapPeers() {
    const out = [], g = this.g; if (!this.code) return out;
    for (const p of this.peers.values()) {
      if (p.map !== g.mapId || !RUN.has(p.state) || !p.samples.length) continue;
      const G = p.ghost, L = p.samples[p.samples.length - 1];
      out.push({ id: p.id, x: G && G.live ? G.x : L.x, z: G && G.live ? G.z : L.z, color: this.colorOf(p) });
    }
    return out;
  }
  colorOf(p) {
    if (typeof p.paint === 'string' && /^#[0-9a-f]{6}$/i.test(p.paint)) return p.paint;
    try { const c = this.g.carList && this.g.carList.find((q) => q.id === p.car); if (c && c.paints && c.paints[0]) return String(c.paints[0]); } catch (e) { /* unknown car */ }
    return '#9aa3ad';
  }
  /** [mpfix] the lobby's race results for this map: rows { me, name, car, fin, score, time, lap }, or null with nobody else in it */
  raceRows(mapId) {
    const g = this.g; if (!this.code) return null;
    const gid = this.group ? this.group.id : '', rows = [];
    for (const p of this.peers.values()) {
      const r = p.run; if (!r || r.map !== mapId || (gid && r.gid && r.gid !== gid)) continue;
      rows.push({ me: false, id: p.id, name: p.name, car: p.car, color: this.colorOf(p), fin: r.fin, score: r.score, time: r.time, lap: r.lap, racing: !r.fin && RUN.has(p.state) });
    }
    if (!rows.length) return null;
    const res = g.results || {}, R = g.run;
    rows.push({ me: true, id: this.me, name: this.name, car: g.save && g.save.car, color: this.paintHex(), fin: !!(R ? R.finished : true), score: res.lapMode ? res.bestLap || 0 : res.score || 0, time: res.time || 0, lap: !!res.lapMode, racing: false });
    return rows;
  }
  // ---- [chat] lobby chat over the lobby's own channel. Text only: masked by the name filter on send AND receive, cut to 80
  // characters, at most one message a second, and always shown with textContent (never as HTML)
  say(text) {
    const tx = maskText(String(text || '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX)); if (!tx || !this.code) return false;
    const now = performance.now(); if (now - this.chatT < 1000) return false; this.chatT = now;
    this.send({ t: 'ch', tx }); this.addChat(this.name, tx, true); return true;
  }
  addChat(name, text, me) {
    const tx = maskText(String(text).replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX)); if (!tx) return;
    const m = { name: String(name || 'PLAYER').slice(0, 16), text: tx, me: !!me, t: performance.now() };
    this.chat.push(m); if (this.chat.length > CHAT_LOG) this.chat.splice(0, this.chat.length - CHAT_LOG);
    this.drawFeed(); for (const f of this.chatSubs) { try { f(); } catch (e) { /* gone */ } }
  }
  chatLine(m) { const d = document.createElement('div'); d.className = 'mp-cl' + (m.me ? ' me' : ''); const b = document.createElement('b'); b.textContent = m.name; const s = document.createElement('span'); s.textContent = m.text; d.append(b, s); return d; }
  drawFeed() {
    const F = this.feed, now = performance.now(), live = this.chat.filter((m) => now - m.t < CHAT_FADE * 1000).slice(-4);
    const key = live.map((m) => m.t).join(',') + (this.chatIn.hidden ? '' : 'i');
    if (key !== F._k) { F._k = key; F.replaceChildren(...live.map((m) => { const d = this.chatLine(m); d.style.animationDelay = (CHAT_FADE - 1 - (now - m.t) / 1000).toFixed(2) + 's'; return d; })); }
    F.hidden = !this.code || (!live.length && this.chatIn.hidden) || !!document.querySelector('.mp-chatbox');   // the panel / pause menu show the whole log instead
  }
  /** a chat box (log + input) for the lobby panel and the pause menu; it follows new messages until it leaves the page */
  chatBox(parent) {
    const W = document.createElement('div'); W.className = 'mp-chatbox';
    const L = document.createElement('div'); L.className = 'mp-chatlog';
    const I = document.createElement('input'); Object.assign(I, { type: 'text', maxLength: CHAT_MAX, placeholder: 'Message the lobby…', autocomplete: 'off', spellcheck: false }); I.className = 'lb-in mp-chatbin'; I.setAttribute('aria-label', 'Chat message');
    const draw = () => { if (!W.isConnected) { this.chatSubs.delete(draw); return; } L.replaceChildren(...(this.chat.length ? this.chat.map((m) => this.chatLine(m)) : [Object.assign(document.createElement('div'), { className: 'mp-cl none', textContent: 'No messages yet.' })])); L.scrollTop = L.scrollHeight; };
    I.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (this.say(I.value)) I.value = ''; } else if (e.code === 'Escape') { e.preventDefault(); I.blur(); } });
    W._draw = draw; W.append(L, I); parent.append(W); this.chatSubs.add(draw); draw(); this.drawFeed(); return W;
  }
  openChat() {
    const I = this.chatIn; if (!I.hidden) return;
    try { const k = this.g.input && this.g.input.keys; k && k.clear && k.clear(); } catch (e) { /* no keys */ }   // nothing held down keeps driving
    I.value = ''; I.hidden = false; this.drawFeed(); setTimeout(() => I.focus(), 0);
  }
  closeChat() { const I = this.chatIn; if (I.hidden) return; I.hidden = true; I.value = ''; try { I.blur(); } catch (e) { /* */ } this.drawFeed(); }
  changed() { this.uiT = 0; try { this.onChange && this.onChange(); } catch (e) { /* menu gone */ } }

  // ---- every frame (from game.loop, menus included)
  update(dt) {
    this.frame = (this.frame || 0) + 1;
    if (!this.code) { this.badge.hidden = true; return; }
    this.clock = performance.now() / 1000; this._upd = performance.now();
    const g = this.g, inRun = RUN.has(g.state) && !!g.run;
    // send
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = inRun && g.state !== 'paused' ? 1 / SEND_HZ : g.state === 'results' ? 0.5 : 1; this.sendState(); }
    if (this.peers.size && (this.pingT = (this.pingT || 0) - dt) <= 0) { this.pingT = [...this.peers.values()].some((p) => !p.offs || p.offs.length < 9) ? 0.4 : 2; this.send({ t: 'pi', tm: r3(this.clock) }); }   // [sync] quick pings until each clock offset has 9 samples
    // [mpfix] the host left: after 4 s without one, the player with the lowest id takes over (picks the next race)
    if (!this.host && this.peers.size) { if (this.hostPresent()) this.noHostT = 0; else if ((this.noHostT = (this.noHostT || 0) + dt) > 4 && [...this.peers.keys()].every((id) => id > this.me)) { this.host = true; ss.set(HOST_KEY, this.code); this.changed(); } }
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
    if ((this.feedT = (this.feedT || 0) - dt) <= 0) { this.feedT = 0.25; this.drawFeed(); }
    const drive = g.state === 'play' || g.state === 'countdown'; if (drive !== this._drive) { this._drive = drive; document.body.classList.toggle('mp-driving', drive); if (!drive) this.closeChat(); }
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
    if (G.started) { if (G.host && this.clock - G.startT < 10 && (G.goT -= dt) <= 0) { G.goT = 1; this.send({ t: 'start', id: G.id, ho: 1, at: r3(G.goLocal) }); } this.syncTick(); return; }   // late or lossy peers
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
    if (meReady && (allReady || this.clock - G.t0 > GROUP_WAIT)) {
      // [sync] everyone is ready (or 25 s passed: the stragglers are left out of this start). GO at one instant on the host's
      // clock: 3 s of countdown plus enough lead for the message to reach everyone (the slowest round trip + 0.4 s)
      for (const id of [...G.members]) if (this.peers.get(id).rd !== G.id) G.members.delete(id);
      let rt = 0; for (const p of this.peers.values()) rt = Math.max(rt, p.rtt || 0.3);
      G.started = true; G.startT = this.clock; G.goT = 1; G.goLocal = this.clock + 3 + Math.min(1.5, rt + 0.4);
      this.send({ t: 'start', id: G.id, ho: 1, at: r3(G.goLocal) }); this.send({ t: 'start', id: G.id, ho: 1, at: r3(G.goLocal) }); this.syncTick();
    }
  }
  // [sync] a synchronized start: WAITING FOR PLAYERS until 3 s before the shared GO, then the countdown is pinned to it
  // every frame (3, 2, 1 on the same instants on every screen, GO at goLocal)
  syncTick() {
    const G = this.group, R = this.g.run; if (!G || G.goLocal == null || !R || this.g.mapId !== G.map) return;
    const left = G.goLocal - this.clock;
    if (R.hold) { if (left <= 3) { R.hold = false; this.g.hud && this.g.hud.banner && this.g.hud.banner(''); } else return; }
    if (this.g.state === 'countdown' && left > -0.5) R.countdown = 0.4 + Math.max(0, left);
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
    // [mpbadge] driving: top left under the TIME block (free in every HUD layout); everywhere else (menus, garage, pause,
    // results): the top right corner. Always clickable: it opens the lobby panel
    const g = this.g, drive = g.state === 'play' || g.state === 'countdown', n = ps.length + 1;
    B.hidden = false; B.classList.toggle('ingame', drive); B.classList.toggle('off', !on);
    const names = ps.length ? ps.map((p) => p.name).slice(0, 3).join(', ') + (ps.length > 3 ? ` +${ps.length - 3}` : '') : 'waiting for players';
    const html = `<i class="dot"></i><div><b>${on ? (inRun ? 'IN RACE' : 'IN LOBBY') : 'CONNECTING'}<em>${this.code}</em></b><span><u>${n} PLAYER${n === 1 ? '' : 'S'}</u>${esc(names)}</span></div>`;
    if (B._h !== html) { B._h = html; B.innerHTML = html; }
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
  // [mpfix] where the remote car is NOW: its latest packet carried forward by the packet's age plus the one-way latency
  // (half the measured round trip), along an arc (velocity turned at the yaw rate). out: { x, z, h, vx, vz, w }
  predict(p, out) {
    const S = p.samples, a = S[S.length - 1], lat = Math.min(0.25, (p.rtt ?? 0.12) / 2);
    const tau = Math.min(PRED_MAX, Math.max(0, this.clock - a.t + lat)), w = Math.max(-3, Math.min(3, a.w || 0)), th = w * tau;
    let dx = a.vx * tau, dz = a.vz * tau, vx = a.vx, vz = a.vz;
    if (Math.abs(th) > 1e-4) {
      // velocity (vx, vz) along heading phi = atan2(vx, vz) turns with the car: integral of the turning vector over tau
      const sp = Math.hypot(a.vx, a.vz), ph = Math.atan2(a.vx, a.vz);
      dx = sp * (Math.cos(ph) - Math.cos(ph + th)) / w; dz = sp * (Math.sin(ph + th) - Math.sin(ph)) / w;
      vx = sp * Math.sin(ph + th); vz = sp * Math.cos(ph + th);
    }
    out.x = a.x + dx; out.z = a.z + dz; out.h = a.h + th; out.vx = vx; out.vz = vz; out.w = w; out.tau = tau;
    return out;
  }
  poseGhost(p, dt) {
    const G = this.ensureGhost(p); if (!G) return;
    const g = this.g, M = G.model, S = p.samples, a = S[S.length - 1], P = this.predict(p, G.pred || (G.pred = {}));
    // the drawn pose moves with the predicted velocity and eases onto the prediction (no jumps when a packet corrects it)
    const k = 1 - Math.exp(-dt / SMOOTH_T);
    if (!G.placed || Math.hypot(P.x - G.x, P.z - G.z) > SNAP_D) { G.x = P.x; G.z = P.z; G.h = P.h; }
    else {
      G.x += (G.vx || 0) * dt; G.z += (G.vz || 0) * dt; G.h += (G.w || 0) * dt;
      G.x += (P.x - G.x) * k; G.z += (P.z - G.z) * k; G.h = lerpAng(G.h, P.h, k);
    }
    G.vx = P.vx; G.vz = P.vz; G.w = P.w;
    // a contact this frame shoved them on our screen (kv, decays): the push shows at once, before their own packets do
    if (G.kvx || G.kvz || G.kw) { G.x += G.kvx * dt; G.z += G.kvz * dt; G.h += G.kw * dt; const dk = Math.exp(-dt / 0.18); G.kvx *= dk; G.kvz *= dk; G.kw *= dk; if (Math.abs(G.kvx) + Math.abs(G.kvz) + Math.abs(G.kw) < 0.02) G.kvx = G.kvz = G.kw = 0; }
    // height, pitch and roll: between the last two packets (they change slowly)
    const b0 = S.length > 1 ? S[S.length - 2] : a, sp = a.t - b0.t, f = sp > 1e-4 ? Math.min(1, Math.max(0, (this.clock - (p.jit ?? 0.03) - b0.t) / sp)) : 1;
    const y = b0.y + (a.y - b0.y) * f, pi = b0.pi + (a.pi - b0.pi) * f, ro = b0.ro + (a.ro - b0.ro) * f;
    G.y = G.placed && Math.abs(y - (G.y ?? y)) < 3 ? G.y + (y - G.y) * Math.min(1, dt * 15) : y;
    G.placed = true;
    if (!M.root.parent) g.scene.add(M.root);
    M.root.visible = true;
    M.root.position.set(G.x, G.y, G.z);
    _e.set(pi, G.h + Math.PI, ro, 'YXZ'); M.root.quaternion.setFromEuler(_e);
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
        const txt = esc(p.name), col = this.colorOf(p); if (p.tag._t !== txt) { p.tag._t = txt; p.tag.textContent = p.name; }   // [mpfix] the name only (no score)
        if (p.tag._c !== col) { p.tag._c = col; p.tag.style.setProperty('--pc', col); }
      }
    }
  }
  // [mp] realistic mode: the other cars are solid. Each player resolves its own car against the others (moving, heavy
  // obstacles at their latest pose), so a hit pushes both apart on both screens. corners = vehicle.corners() output.
  // [mpfix] Car against car, as two rigid bodies. Each player resolves only its own car, against the other car's PREDICTED
  // pose (where it is now, not where it was 150 ms ago), and applies its own half of one impulse computed for the pair
  // (both masses and yaw inertias): along the contact normal from the relative velocity at the contact point, with
  // restitution, plus friction along the faces. The other player's game finds the same contact on its side and applies the
  // equal and opposite half, so the two never fight. Overlap is removed gently (each car its own half, a few cm a step),
  // and no impulse is applied while the cars are already separating: no teleports, no sticking. Called every physics step
  // (h = 1/240 s); the remote car's pose is carried along its velocity between frames.
  collide(v, corners, h = 1 / 240) {
    if (this.mode !== 'real' || !this.code) return;
    const m1 = v.S.mass, I1 = v.Iz || m1 * 2.5, O = v.ol || { hl: 2.3, hw: 0.95, c: 0 };
    for (const p of this.peers.values()) {
      const G = p.ghost; if (!G || !G.live) continue;
      if (G.cs !== this.frame) { G.cs = this.frame; G.cx = G.x; G.cz = G.z; G.ch = G.h; G.cvx = G.vx + (G.kvx || 0); G.cvz = G.vz + (G.kvz || 0); G.cw = (G.w || 0) + (G.kw || 0); }
      else { G.cx += G.cvx * h; G.cz += G.cvz * h; G.ch += G.cw * h; }
      const dm = p.dm || [2.3, 0.95, 0], HL = dm[0], HW = dm[1];
      const fx = Math.sin(G.ch), fz = Math.cos(G.ch), rx = -fz, rz = fx, ox = G.cx + fx * dm[2], oz = G.cz + fz * dm[2];   // their box center, forward, right
      const dx = v.x - ox, dz = v.z - oz; if (dx * dx + dz * dz > 64 || Math.abs((v.y ?? 0) - (G.y ?? 0)) > 2.5) continue;
      const mfx = Math.sin(v.h), mfz = Math.cos(v.h), mrx = -mfz, mrz = mfx, mx = v.x + mfx * O.c, mz = v.z + mfz * O.c;
      // the deepest corner of either box inside the other: contact point, normal (toward my car), depth
      let best = null;
      for (let k = 0; k < 4; k++) {
        const px = corners[k * 2], pz = corners[k * 2 + 1], lx = px - ox, lz = pz - oz;
        const a = lx * fx + lz * fz, b = lx * rx + lz * rz, ea = HL - Math.abs(a), eb = HW - Math.abs(b);
        if (ea <= 0 || eb <= 0) continue;
        const c = ea < eb ? { px, pz, nx: fx * Math.sign(a), nz: fz * Math.sign(a), pen: ea } : { px, pz, nx: rx * Math.sign(b), nz: rz * Math.sign(b), pen: eb };
        if (!best || c.pen > best.pen) best = c;
      }
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        const px = ox + fx * HL * sa + rx * HW * sb, pz = oz + fz * HL * sa + rz * HW * sb, lx = px - mx, lz = pz - mz;
        const a = lx * mfx + lz * mfz, b = lx * mrx + lz * mrz, ea = O.hl - Math.abs(a), eb = O.hw - Math.abs(b);
        if (ea <= 0 || eb <= 0) continue;
        const c = ea < eb ? { px, pz, nx: -mfx * Math.sign(a), nz: -mfz * Math.sign(a), pen: ea } : { px, pz, nx: -mrx * Math.sign(b), nz: -mrz * Math.sign(b), pen: eb };
        if (!best || c.pen > best.pen) best = c;
      }
      if (!best) continue;
      const { px, pz, nx, nz } = best, pen = Math.min(best.pen, 1.2);
      // my half of the overlap, a few cm per step at most (~7 m/s): eased out over a few steps, never a jump
      const push = Math.min(pen * 0.5 * 0.35, 0.03); v.x += nx * push; v.z += nz * push;
      const m2 = p.ms || m1, I2 = m2 * (I1 / m1);
      const r1x = px - v.x, r1z = pz - v.z, r2x = px - G.cx, r2z = pz - G.cz;
      const v1x = v.vx + v.r * r1z, v1z = v.vz - v.r * r1x, v2x = G.cvx + G.cw * r2z, v2z = G.cvz - G.cw * r2x;
      const vrx = v1x - v2x, vrz = v1z - v2z, vn = vrx * nx + vrz * nz;
      if (vn >= -0.05) continue;                                            // separating (or resting): nothing more to do
      const e = 0.3 * Math.max(0.35, Math.min(1, 1 - Math.abs(vn) / 25));     // a hard hit crumples: less comes back
      const rn1 = r1z * nx - r1x * nz, rn2 = r2z * nx - r2x * nz;
      const j = -(1 + e) * vn / (1 / m1 + rn1 * rn1 / I1 + 1 / m2 + rn2 * rn2 / I2);
      const tx = -nz, tz = nx, vt = vrx * tx + vrz * tz, rt1 = r1z * tx - r1x * tz, rt2 = r2z * tx - r2x * tz;
      const jt = Math.max(-0.35 * j, Math.min(0.35 * j, -vt / (1 / m1 + rt1 * rt1 / I1 + 1 / m2 + rt2 * rt2 / I2)));
      v.vx += (j * nx + jt * tx) / m1; v.vz += (j * nz + jt * tz) / m1; v.r += (rn1 * j + rt1 * jt) / I1;
      // the same impulse, reversed, on our copy of them: the rest of this frame's steps see them moving away, and the
      // drawn car shows the shove at once (decays as their own packets with the real reaction come in)
      const dvx = -(j * nx + jt * tx) / m2, dvz = -(j * nz + jt * tz) / m2, dw = -(rn2 * j + rt2 * jt) / I2;
      G.cvx += dvx; G.cvz += dvz; G.cw += dw; G.kvx = (G.kvx || 0) + dvx; G.kvz = (G.kvz || 0) + dvz; G.kw = (G.kw || 0) + dw;
      v.hardHit(j / m1); this.lastHit = { t: this.clock, j, vn };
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
