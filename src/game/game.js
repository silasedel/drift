// DRIFTLINE II — run-based canyon flight. Orchestrates loading, the countdown, the run itself
// (gates, combo, graze, checkpoints, crash/respawn, finish) and the attract-mode backdrop behind menus.
import * as THREE from 'three';
import { tick } from '../run/tick.js';
import { Renderer } from '../core/renderer.js';
import { initTexgen, preloadExternalTextures } from '../core/texgen.js';
import { loadJet } from './jetmodel.js';
import { MAT_QUALITY } from '../core/materials.js';
import { Input, isTouchDevice } from '../core/input.js';
import { AudioEngine } from '../core/audio.js';
import { clamp, damp, lerp } from '../core/noise.js';
import { Level } from '../run/level.js';
import { LEVELS, LEVEL_ORDER } from '../run/levels.js';
import { Player } from './player.js';
import { Cockpit } from './cockpit.js';
import { Particles, SpeedLines, Shockwaves } from './fx.js';
import { RemoteHost } from './remote.js';
import { loadSave, writeSave } from './save.js';
import { RunHUD } from '../ui/runhud.js';
import { TouchControls } from '../ui/touch.js';
import { Menus } from '../ui/menus.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const TIPS = [
  'Thread the gates to build your combo — every gate refills boost.',
  'Fly close to the walls and the water: grazing charges boost fast.',
  'Hold the airbrake to snap through tight bends, then boost out.',
  'Q / E (or a sharp twist of the phone) throws a barrel-roll dodge.',
  'Perfect gates — dead centre — are worth double.',
  'Belly-skipping the river is safe. Hitting a wall nose-first is not.',
  'Cells earned on runs buy ships and upgrades in the Hangar.',
];
const MEDAL_REWARD = { gold: 500, silver: 300, bronze: 160 };
const angDamp = (a, b, k, dt) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * (1 - Math.exp(-k * dt)); };

export class Game {
  constructor() {
    this.save = loadSave();
    this.settings = this.save.settings;
    this.isTouch = isTouchDevice();
    const q = this.settings.quality === 'auto' ? (this.isTouch ? 'medium' : 'high') : this.settings.quality;
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas, q);
    initTexgen(this.renderer.gl);
    MAT_QUALITY.normals = q !== 'low';
    this.audio = new AudioEngine();
    this.input = new Input(this.settings);
    this.remote = new RemoteHost();
    this.input.remote = this.remote;
    this.level = new Level(this.renderer);
    this.scene = this.level.scene;
    this.camera = new THREE.PerspectiveCamera(this.settings.fov || 82, window.innerWidth / window.innerHeight, 0.6, 40000);
    this.scene.add(this.camera);
    this.renderer.setWorld(this.scene, this.camera);
    this.cockpit = new Cockpit(this.renderer.overlayScene, this.renderer.overlayCamera);
    this.player = new Player(this.scene);
    this.particles = new Particles(this.scene, this.renderer.q.particles < 0.6 ? 1500 : 3500);
    this.speedLines = new SpeedLines(this.scene, 160);
    this.shock = new Shockwaves(this.scene);
    const ui = document.getElementById('ui');
    this.hud = new RunHUD(ui);
    this.touch = new TouchControls(ui, this.input);
    this.menus = new Menus(ui, this);
    this.state = 'boot';
    this.camMode = this.settings.camera || 'chase';
    this.time = 0; this.shake = 0;
    this.fx = { flash: 0, radial: 0, fade: 1, damage: 0 };
    this.cam = { yaw: 0, pitch: 0, init: false };
    this.run = null; this.levelId = null; this.results = null;
    this.attract = { s: 0 };
    this.fpsSamples = []; this.autoQ = this.settings.quality === 'auto';
    this.bindPlayerEvents();
    this.onResize = () => {
      const h = window.innerHeight * Math.min(window.devicePixelRatio, this.renderer.q.pixelRatio);
      this.particles.setViewportHeight(h); this.level.weather.setViewportHeight(h);
    };
    window.addEventListener('resize', this.onResize); this.onResize();
    document.addEventListener('visibilitychange', () => { if (document.hidden && (this.state === 'play' || this.state === 'countdown') && !this.noAutoPause) this.pause(); });
    this.player.setShip(this.save.ship, this.save.modules, this.save.abilities);
    this.audio.setVolumes({ master: this.settings.master, music: this.settings.music, sfx: this.settings.sfx });
    this.remote.probe().then((info) => { if (info) this.remote.connect(); });
    this.remote.on((ev) => {
      if (ev === 'join') { this.hud.toast('PHONE CONNECTED', 'TILT TO FLY · HOLD TO BOOST', 2.4); this.audio.play('unlock'); }
      if (ev === 'leave') this.hud.toast('PHONE DISCONNECTED', '', 2);
      this.menus.refreshConnect && this.menus.refreshConnect();
    });
  }

  // ------------------------------------------------------------------ boot
  async boot() {
    const params = new URLSearchParams(location.search);
    const devRun = params.get('run');
    if (params.has('dev')) this.noAutoPause = true;
    if (params.has('dev')) globalThis.__DL_FAST = true;
    if (params.has('dev') || params.has('mute')) { this.muted = true; this.audio.setVolumes({ master: 0 }); }   // automated testing is always silent
    this.menus.loading(true, 'INITIALISING DRIFTLINE', TIPS[0]);
    try { await preloadExternalTextures(); } catch (e) { /* optional */ }
    if (await loadJet()) this.player.setShip(this.save.ship, this.save.modules, this.save.abilities);
    const first = devRun && LEVELS[devRun] ? devRun : (this.save.lastRun && LEVELS[this.save.lastRun] ? this.save.lastRun : LEVEL_ORDER[0]);
    await this.loadLevel(first);
    this.menus.loading(false);
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    if (devRun) { this.startRun(first); return; }
    this.state = 'title';
    this.enterAttract();
    this.menus.showTitle();
  }

  async loadLevel(id) {
    if (this.levelId === id && this.level.terrain) return;
    const def = LEVELS[id];
    this.particles.clear();
    const order = ['low', 'medium', 'high', 'ultra'];
    await this.level.load(def, order.includes(this.renderer.qualityName) ? this.renderer.qualityName : 'high', this.renderer.q,
      (p, msg) => this.menus.loading(true, (msg || 'LOADING').toUpperCase(), this.tip, p));
    this.levelId = id;
    const env = this.level.env;
    if (this.player.smoke) this.player.smoke.setLighting(env.sunDir, env.sunColor ?? 0xffffff, env.hemiSky ?? 0x8899cc);
    this.onResize();
  }

  // ------------------------------------------------------------------ menu API
  runList() {
    return LEVEL_ORDER.map((id, i) => {
      const d = LEVELS[id], best = this.save.runs[id] || null;
      const prev = i > 0 ? this.save.runs[LEVEL_ORDER[i - 1]] : null;
      return { id, name: d.name, sub: d.sub, lengthKm: +(this.courseLength(d) / 1000).toFixed(1), par: this.parTimes(d), locked: i > 0 && !(prev && prev.best), best: best && best.best ? { time: best.best, medal: best.medal, score: best.score } : null };
    });
  }
  courseLength(def) { let L = 0; for (const s of def.track.segs) L += s.len; return L; }
  parTimes(def) {
    if (def.par) return def.par;
    const L = this.courseLength(def), v = 198;
    return { gold: Math.round(L / (v * 1.1)), silver: Math.round(L / (v * 0.97)), bronze: Math.round(L / (v * 0.82)) };
  }
  nextRunId() {
    const i = LEVEL_ORDER.indexOf(this.levelId);
    const n = LEVEL_ORDER[i + 1];
    return n && this.save.runs[this.levelId] && this.save.runs[this.levelId].best ? n : null;
  }
  saveSoon() { clearTimeout(this._saveT); this._saveT = setTimeout(() => writeSave(this.save), 600); }
  applySettings() {
    const s = this.settings;
    this.audio.setVolumes({ master: this.muted ? 0 : s.master, music: s.music, sfx: s.sfx });
    this.camMode = s.camera || 'chase';
    this.autoQ = s.quality === 'auto';
    if (!this.autoQ && s.quality !== this.renderer.qualityName) { this.renderer.applyQuality(s.quality); MAT_QUALITY.normals = s.quality !== 'low'; this.onResize(); this.level.setupShadows(this.renderer.q); }
    this.saveSoon();
  }
  setCamMode(m) { this.camMode = m; this.settings.camera = m; this.saveSoon(); }

  async startRun(id) {
    if (!LEVELS[id]) id = LEVEL_ORDER[0];
    this.audio.init();
    this.state = 'loading';
    this.hud.show(false); this.touch.show(false);
    this.menus.hideAll();
    this.tip = TIPS[Math.floor(Math.random() * TIPS.length)];
    this.menus.loading(true, 'LOADING ' + LEVELS[id].name, this.tip, 0);
    await tick();
    await this.loadLevel(id);
    this.menus.loading(false);
    this.save.lastRun = id; this.saveSoon();
    this.beginRun();
  }
  restartRun() { this.menus.hideAll(); this.audio.setMuffle(false); this.beginRun(); }

  beginRun() {
    const L = this.level, tr = L.track, def = L.def, P = this.player;
    const saved = this.save.runs[def.id] || {};
    this.run = {
      id: def.id, time: 0, gateIdx: 0, score: 0, combo: 1, comboT: 0, maxCombo: 1, crashes: 0, nearMisses: 0, gatesHit: 0,
      checkpointS: tr.s0, splits: [], bestSplits: saved.splits || null, grazeT: 0, grazing: false, wrongT: 0, highT: 0, finished: false,
      countdown: 3.6, lastCount: 4, par: this.parTimes(def),
    };
    for (const g of L.gates || []) { g.passed = false; g.setState && g.setState('idle'); }
    this.markNextGate();
    P.shieldReady = true; P.boost = P.stats.boostCap; P.time = 0;
    P.spawn(L, Math.max(20, tr.s0 - 640), { speed: P.stats.cruise * 0.92 });
    this.cam.init = false;
    this.particles.clear();
    this.state = 'countdown';
    this.fx.fade = 1;
    document.body.classList.add('ingame');
    this.hud.reset(); this.hud.show(true);
    this.hud.banner(def.name, def.sub || '');
    this.audio.setSong(def.song || 'hub'); this.audio.setMode('race'); this.audio.setMuffle(false);
    if (this.input.gyroActive) this.input.calibrate();
    this.input.state.throttle = 1;
    this.updateTouchVisibility();
    this.last = performance.now();
  }

  updateTouchVisibility() {
    const playing = this.state === 'play' || this.state === 'countdown';
    this.touch.show(playing && this.isTouch && !this.remote.active, this.input.mode !== 'gyro');
  }
  pause() {
    if (this.state !== 'play' && this.state !== 'countdown') return;
    this.pausedFrom = this.state;
    this.state = 'paused';
    this.audio.setMuffle(true);
    this.touch.show(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this.menus.showPause();
  }
  resume() {
    this.input._triggers.pause = false;
    if (this.input.gyroActive) this.input.calibrate();
    this.menus.hideAll();
    this.state = this.pausedFrom || 'play';
    this.audio.setMuffle(false);
    this.updateTouchVisibility();
    this.last = performance.now();
  }
  toMainMenu() {
    this.state = 'menu';
    this.run = null;
    this.hud.show(false); this.touch.show(false);
    document.body.classList.remove('ingame');
    this.audio.setMuffle(false); this.audio.setSong('menu'); this.audio.setMode('explore');
    writeSave(this.save);
    this.enterAttract();
    this.menus.showMain();
  }
  halt() {
    this.halted = true; this.state = 'halted';
    this.audio.suspend(true);
    this.hud.show(false); this.touch.show(false);
    document.body.classList.remove('ingame');
    this.canvas.style.display = 'none';
  }
  enterAttract() {
    const tr = this.level.track; if (!tr) return;
    this.attract.s = tr.s0 + 200 + Math.random() * (tr.s1 - tr.s0) * 0.5;
    this.player.spawn(this.level, this.attract.s);
    this.cam.init = false;
    this.renderer.overlayEnabled = false; this.cockpit.setVisible(false);
  }

  // ------------------------------------------------------------------ events
  bindPlayerEvents() {
    const P = this.player;
    P.events.crash = (kind) => this.onCrash(kind);
    P.events.scrape = (ang, kind, n) => {
      this.shake = Math.max(this.shake, 0.5 + ang * 2);
      this.fx.damage = Math.min(1, this.fx.damage + 0.45);
      this.audio.play('scrape', { impact: 20 + ang * 100 });
      this.remote.haptic(40); navigator.vibrate?.(25);
      const c = kind === 'ground' ? 0xd8c8a0 : 0xffb060;
      this.particles.burst(P.pos, 30, c, { speed: 70, size: 1.4, life: 0.6, drag: 2, grav: 30, baseVel: P.vel.clone().multiplyScalar(0.6) });
      this.particles.burst(P.pos, 14, 0x8a8078, { speed: 30, size: 5, life: 1.0, drag: 1.5, baseVel: P.vel.clone().multiplyScalar(0.3) });
      this.breakCombo();
    };
    P.events.splash = (ang) => {
      this.shake = Math.max(this.shake, 0.35 + ang);
      this.audio.play('scrape', { impact: 12 });
      this.particles.burst(P.pos, 40, 0xe8f6ff, { speed: 45, size: 3.5, life: 0.9, drag: 1.2, grav: 40, baseVel: P.vel.clone().multiplyScalar(0.5).setY(18) });
    };
    P.events.brush = () => {
      this.shake = Math.max(this.shake, 0.3);
      if ((this._brushT || 0) < this.time) { this._brushT = this.time + 0.12; this.particles.burst(P.pos, 16, 0x6f9a3a, { speed: 40, size: 2.2, life: 0.9, drag: 2, grav: 12, baseVel: P.vel.clone().multiplyScalar(0.4) }); this.audio.play('scrape', { impact: 6 }); }
    };
    P.events.roll = () => this.audio.play('roll');
    P.events.sonicBoom = () => {
      this.audio.play('boom'); this.shake = Math.max(this.shake, 0.8); this.fx.flash = Math.max(this.fx.flash, 0.12);
      this.remote.haptic(120); navigator.vibrate?.(60);
      this.shock.spawn(P.pos.clone().addScaledVector(P.fwd, 4), P.quat.clone(), 0xeaf6ff, 45, 0.7);
    };
    P.events.shieldHit = () => { this.audio.play('shield'); this.hud.toast('PHASE SHIELD', 'IMPACT ABSORBED', 1.6); this.fx.flash = 0.6; this.shake = 1; };
  }

  onCrash(kind) {
    const P = this.player, R = this.run;
    this.audio.play('crash');
    this.shake = 1.6; this.fx.flash = 0.35; this.fx.damage = 1;
    this.remote.haptic(400); navigator.vibrate?.([100, 50, 200]);
    this.particles.burst(P.pos, 170, 0xff8a3a, { speed: 95, size: 4, life: 1.5, drag: 1.4, grav: 10 });
    this.particles.burst(P.pos, 80, 0xffffff, { speed: 150, size: 2, life: 0.8, drag: 2 });
    this.particles.burst(P.pos, 70, 0x555555, { speed: 45, size: 10, life: 2.2, drag: 0.8, grav: -5 });
    this.shock.spawn(P.pos, this.camera.quaternion, 0xffa040, 60, 0.6);
    this.hud.crash && this.hud.crash();
    if (R) { R.crashes++; this.breakCombo(true); R.respawnT = 1.15; }
  }
  respawn() {
    const R = this.run, L = this.level;
    this.player.spawn(L, R.checkpointS);
    // gates behind the checkpoint stay passed; continue from the first one ahead
    R.gateIdx = L.gates.findIndex((g) => g.s > R.checkpointS + 30 && !g.passed);
    if (R.gateIdx < 0) R.gateIdx = L.gates.length;
    this.markNextGate();
    this.fx.fade = 0.9; this.cam.init = false;
    this.hud.respawned && this.hud.respawned();
  }
  breakCombo(hard) {
    const R = this.run; if (!R) return;
    if (R.combo > 2 && hard) this.hud.popup('COMBO LOST', 'bad');
    R.combo = 1; R.comboT = 0;
  }
  markNextGate() {
    const R = this.run, gates = this.level.gates || [];
    for (let i = 0; i < gates.length; i++) { const g = gates[i]; if (!g.setState) continue; g.setState(g.passed ? 'passed' : i === R.gateIdx ? 'next' : i === R.gateIdx + 1 ? 'after' : 'idle'); }
  }

  // ------------------------------------------------------------------ main loop
  loop(now) {
    if (this.halted) return;
    requestAnimationFrame((t) => this.loop(t));
    let dt = (now - this.last) / 1000; this.last = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.05);
    this.step(dt);
  }
  step(dt) {
    this.time += dt;
    const t = this.time;
    this.autoQuality(dt);
    this.remote.poll();
    const inp = this.input.update(dt);
    if (inp.recenter) this.input.calibrate();
    const P = this.player;
    if (this.bot && this.state === 'play') this.botInput(inp);
    if (this.state === 'play') this.updatePlay(dt, t, inp);
    else if (this.state === 'countdown') this.updateCountdown(dt, t, inp);
    else if (this.state === 'finish') this.updateFinish(dt, t, inp);
    else if (this.state === 'paused' || this.state === 'loading') this.audio.engineUpdate({ speed01: 0, throttle: 0, alive: false, active: false, skim: 0 });
    else this.updateAttract(dt, t);

    this.level.focusS = P.s;
    this.level.update(dt, t, this.camera, P.pos);
    this.particles.update(dt);
    this.shock.update(dt);
    const F = this.fx, live = this.state === 'play' || this.state === 'countdown' || this.state === 'finish';
    F.flash = Math.max(0, F.flash - dt * 1.6); F.damage = Math.max(0, F.damage - dt * 1.2); F.fade = Math.max(0, F.fade - dt * 1.5);
    const fxu = this.renderer.fx, bv = live ? (P.boostVis || 0) : 0;
    fxu.uFlash.value = F.flash; fxu.uDamage.value = F.damage; fxu.uFade.value = F.fade;
    fxu.uRadial.value = bv * 0.55 + (live ? P.skim * 0.12 : 0);
    fxu.uAberration.value = 0.0012 + bv * 0.005;
    const sp = this.level.sunScreen(this.camera, this._sun || (this._sun = {}));
    fxu.uSunPos.value.set(sp.x, sp.y);
    fxu.uSunVis.value = damp(fxu.uSunVis.value, sp.vis, 5, dt);
    this.renderer.render(dt, t);
  }

  // dev: render the current frame and save it through the dev server (dev/shots/<name>.jpg)
  async shot(name, w = 960) {
    this.renderer.render(0.016, this.time);
    const src = this.renderer.gl.domElement, c = document.createElement('canvas');
    c.width = w; c.height = Math.round(w * src.height / src.width);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    const r = await fetch('http://localhost:5173/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.82) });
    return r.ok ? name : 'fail';
  }
  // dev autopilot (window.__game.bot = true | 'boost'): flies the racing line to test courses
  botInput(inp) {
    const P = this.player, R = this.run, L = this.level, g = (L.gates || []).find((x) => x.s > P.s + 15);
    if (!g || !P.alive) return;
    const look = clamp(P.speed * 0.9, 120, 260), d = g.pos.distanceTo(P.pos);
    if (d > look && L.line) { const tr = L.track; tr.point(P.s + look, clamp(tr.project(g.pos.x, g.pos.z, g.s).t * (look / d), -200, 200), 0, _v); _v.y = lerp(P.pos.y, g.pos.y, look / d); } else _v.copy(g.pos);
    const dx = _v.x - P.pos.x, dy = _v.y - P.pos.y, dz = _v.z - P.pos.z, hd = Math.hypot(dx, dz);
    let dh = Math.atan2(dx, dz) - P.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    inp.roll = clamp(-dh * 3.2, -1, 1);
    inp.pitch = clamp((Math.atan2(dy, hd) - P.pitch) * 4 + (P.alt < 22 ? 1 : 0), -1, 1);
    inp.boost = this.bot === 'boost' && Math.abs(dh) < 0.2; inp.brake = Math.abs(dh) > 0.7; inp.throttle = 1;
    // obstacle sense: three feelers (ahead, left, right); steer to the clearest, climb over low ground
    const feel = (yaw) => {
      const h = P.heading + yaw, dx2 = Math.sin(h), dz2 = Math.cos(h); let free = 170;
      for (let q = 25; q <= 170; q += 18) { if (L.terrain.height(P.pos.x + dx2 * q, P.pos.z + dz2 * q) > P.pos.y + Math.sin(P.pitch) * q - 9) { free = q; break; } }
      if (L.bvh) { this._br = this._br || new THREE.Ray(); this._br.origin.copy(P.pos); this._br.direction.set(dx2 * Math.cos(P.pitch), Math.sin(P.pitch), dz2 * Math.cos(P.pitch)); const hit = L.bvh.raycastFirst(this._br, THREE.DoubleSide, 0, free); if (hit) free = Math.min(free, hit.distance); }
      return free;
    };
    const fa = Math.min(feel(0), feel(0.07), feel(-0.07));
    const tooHigh = P.pos.y - L.track.y(P.s) > L.track.val('fly', P.s) + 38;
    if (tooHigh) inp.pitch = Math.min(inp.pitch, -0.3);
    if (fa < 120) {
      const fl = feel(0.42), fr = feel(-0.42);
      if (Math.max(fl, fr) > fa + 15) inp.roll = fl > fr ? -1 : 1; else if (!tooHigh) inp.pitch = 1;
      if (!tooHigh && fa < 80 && L.terrain.height(P.pos.x + Math.sin(P.heading) * 80, P.pos.z + Math.cos(P.heading) * 80) < P.pos.y + 40) inp.pitch = Math.max(inp.pitch, 0.6);
    }
  }

  autoQuality(dt) {
    if (!this.autoQ || this.state !== 'play') return;
    this.fpsSamples.push(dt);
    if (this.fpsSamples.length < 240) return;
    const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
    this.fpsSamples = [];
    const order = ['low', 'medium', 'high', 'ultra'], i = order.indexOf(this.renderer.qualityName);
    if (avg > 1 / 38 && i > 0) { this.renderer.applyQuality(order[i - 1]); this.onResize(); this.level.setupShadows(this.renderer.q); }
  }

  // jet on rails along the track (attract mode, countdown roll-in, finish fly-out)
  autopilot(dt, speed, t, sway = 1) {
    const P = this.player, tr = this.level.track;
    P.s += speed * dt;
    if (P.s > tr.s1 + 300 && this.state !== 'finish') P.s = tr.s0 + 100;
    const s = P.s, lat = Math.sin(t * 0.31) * 18 * sway + Math.sin(t * 0.73) * 7 * sway;
    tr.point(s, lat, tr.val('fly', s) + Math.sin(t * 0.47) * 8 * sway + (this.state === 'finish' ? (this.run.finishT || 0) * 18 : 0), _v);
    const g = this.level.terrain.height(_v.x, _v.z); if (_v.y < g + 22) _v.y = g + 22;
    P.vel.copy(_v).sub(P.pos).multiplyScalar(1 / Math.max(dt, 1e-3));
    P.pos.copy(_v);
    const curv = tr.curvature(s);
    P.heading = tr.heading(s) + Math.cos(t * 0.31) * 0.03 * sway;
    P.pitch = damp(P.pitch, Math.atan(tr.grade(s)) + Math.cos(t * 0.47) * 0.02 * sway + (this.state === 'finish' ? 0.12 : 0), 3, dt);
    P.bank = damp(P.bank, clamp(-curv * speed * 5.5, -1.1, 1.1) + Math.cos(t * 0.31) * 0.12 * sway, 3, dt);
    P.speed = speed; P.boosting = false; P.skim = 0; P.gForce = 1 + Math.abs(curv) * speed * speed / 9.81;
    P.updateBasis(); P.syncMesh();
  }

  updateAttract(dt, t) {
    const P = this.player, tr = this.level.track;
    if (!tr) return;
    this.autopilot(dt, 150, t);
    // slow orbiting chase camera
    const a = t * 0.11, dist = 34 + Math.sin(t * 0.07) * 10;
    _v.set(Math.sin(P.heading + Math.PI + Math.sin(a) * 0.9) * dist, 9 + Math.sin(t * 0.13) * 5, Math.cos(P.heading + Math.PI + Math.sin(a) * 0.9) * dist).add(P.pos);
    const g = this.level.terrain.height(_v.x, _v.z); if (_v.y < g + 4) _v.y = g + 4;
    if (!this.cam.init) { this.camera.position.copy(_v); this.cam.init = true; }
    this.camera.position.lerp(_v, 1 - Math.exp(-dt * 3));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(_v2.copy(P.pos).addScaledVector(P.fwd, 12));
    this.camera.fov = damp(this.camera.fov, 62, 3, dt); this.camera.updateProjectionMatrix();
    this.renderer.overlayEnabled = false; this.cockpit.setVisible(false);
    P.updateVisuals(dt, t, this.camera, { throttle: 0.7 }, true);
    this.speedLines.update(dt, this.camera, _v.set(0, 0, 0), 0);
    this.audio.engineUpdate({ speed01: 0.4, throttle: 0.5, alive: true, active: false, skim: 0 });
  }

  updateCountdown(dt, t, inp) {
    const R = this.run, P = this.player;
    if (inp.pause) { this.pause(); return; }
    R.countdown -= dt;
    const n = Math.ceil(R.countdown - 0.6);
    if (n !== R.lastCount && n <= 3) {
      R.lastCount = n;
      if (n >= 1) { this.hud.countdown(String(n)); this.audio.play('beep'); }
    }
    this.autopilot(dt, P.stats.cruise * 0.92, t, 0);
    if (R.countdown <= 0.6 && !R.go) { R.go = true; this.hud.countdown('GO'); this.audio.play('go'); this.fx.flash = 0.2; }
    if (R.countdown <= 0.6) {
      this.state = 'play';
      P.vel.copy(P.fwd).multiplyScalar(P.speed);
      P.sx = P.sy = 0; P.invuln = 1.0;
    }
    this.updateCamera(dt, t, inp);
    P.updateVisuals(dt, t, this.camera, inp, this.camMode !== 'cockpit');
    this.audio.engineUpdate({ speed01: P.speed / P.stats.boostV, throttle: 0.8, boost: false, alive: true, active: true, skim: 0, cockpit: this.camMode === 'cockpit' });
    this.pushHUD(dt, t);
  }

  updatePlay(dt, t, inp) {
    const P = this.player, L = this.level, R = this.run, tr = L.track;
    if (inp.pause) { this.pause(); return; }
    if (inp.camera) { this.setCamMode(this.camMode === 'cockpit' ? 'chase' : 'cockpit'); this.audio.play('ui'); }
    this.touch.update(inp.throttle);

    if (!P.alive) {
      R.respawnT -= dt; R.time += dt;
      if (R.respawnT <= 0) this.respawn();
    } else {
      const wasBoost = P.boosting;
      _v3.copy(P.pos);
      P.update(dt, inp, L, this.settings);
      if (P.boosting && !wasBoost) { this.audio.play('boostStart'); this.remote.haptic(30); this.shake = Math.max(this.shake, 0.4); }
      R.time += dt;
      if (P.alive) this.updateRunLogic(dt, t, _v3);
    }
    this.updateCamera(dt, t, inp);
    P.updateVisuals(dt, t, this.camera, inp, this.camMode !== 'cockpit');
    // water spray when skimming the river
    if (P.alive && P.overWater && P.alt < 9) {
      this._sprayAcc = (this._sprayAcc || 0) + dt * 90 * (1 - P.alt / 9);
      while (this._sprayAcc > 1) {
        this._sprayAcc -= 1;
        _v.copy(P.pos).addScaledVector(P.right, (Math.random() - 0.5) * 12); _v.y -= P.alt - 0.3;
        this.particles.emit(_v, _v2.copy(P.vel).multiplyScalar(0.35).add(_v3.set((Math.random() - 0.5) * 24, 10 + Math.random() * 16, (Math.random() - 0.5) * 24)), 0xeaf6ff, 2.5 + Math.random() * 3, 0.9, { drag: 1.2, grav: 30 });
      }
    }
    this.audio.engineUpdate({ speed01: P.speed / P.stats.boostV, throttle: inp.throttle, boost: P.boosting, brake: P.braking, alive: P.alive, active: true, skim: P.skim, cockpit: this.camMode === 'cockpit' });
    this.remote.hud(dt, { spd: Math.round(P.speed * 3.6), boost: +(P.boost / P.stats.boostCap).toFixed(2) });
    this.pushHUD(dt, t);
  }

  updateRunLogic(dt, t, prev) {
    const P = this.player, L = this.level, R = this.run, tr = L.track, gates = L.gates || [];
    // ---- gates
    while (R.gateIdx < gates.length) {
      const g = gates[R.gateIdx];
      const d0 = _v.copy(prev).sub(g.pos).dot(g.fwd), d1 = _v2.copy(P.pos).sub(g.pos).dot(g.fwd);
      if (d0 < 0 && d1 >= 0) {
        const k = d0 / (d0 - d1);
        const r = _v.copy(prev).lerp(P.pos, k).distanceTo(g.pos);
        if (r < g.radius) this.gateHit(g, r); else this.gateMiss(g);
      } else if (P.s > g.s + 70) this.gateMiss(g);
      else break;
      if (this.state !== 'play') return;
    }
    // ---- combo timer
    if (R.combo > 1) { R.comboT -= dt / 7; if (R.comboT <= 0) { R.combo = 1; } }
    // ---- graze
    const fast = P.speed > P.stats.cruise * 0.6;
    if (P.skim > 0.5 && fast) {
      R.grazeT += dt; R.score += 60 * R.combo * dt * P.skim; R.comboT = Math.min(1, R.comboT + dt * 0.12);
      if (!R.grazing) { R.grazing = true; R.nearMisses++; }
      if (R.grazeT > 0.75) { R.grazeT = 0; this.hud.popup('GRAZE +' + Math.round(45 * R.combo), 'near'); }
    } else { R.grazing = false; R.grazeT = Math.max(0, R.grazeT - dt); }
    // ---- stay in the canyon
    const ceil = tr.y(P.s) + Math.max(120, tr.val('rim', P.s) * 0.66);
    const over = (P.pos.y - ceil) / 70;
    R.ceiling = clamp(over + 0.4, 0, 1);
    if (over > 0) { P.pitch -= Math.min(over, 1.5) * dt * 0.9; P.speed *= 1 - Math.min(over, 1) * dt * 0.25; R.highT += dt; if (R.highT > 0.6) this.breakCombo(); } else R.highT = 0;
    const along = Math.sin(P.heading) * Math.sin(tr.heading(P.s)) + Math.cos(P.heading) * Math.cos(tr.heading(P.s));
    R.wrongWay = along < -0.25;
    R.wrongT = R.wrongWay ? R.wrongT + dt : 0;
    const lost = Math.abs(P.t) > tr.val('w', P.s) + tr.val('run', P.s) * 2.2;
    if (R.wrongT > 3.5 || over > 2.2 || lost) { this.hud.toast('OFF COURSE', 'RETURNING TO THE LINE', 1.6); R.crashes++; this.breakCombo(); this.respawn(); }
    let warn = null;
    if (R.wrongWay) warn = 'WRONG WAY';
    else if (over > 0.1) warn = 'DESCEND';
    else if (P.hull / P.stats.hull < 0.3) warn = 'HULL CRITICAL';
    this.hud.setWarning(warn);
  }

  gateHit(g, r) {
    const P = this.player, R = this.run, L = this.level;
    g.passed = true; R.gateIdx++; R.gatesHit++;
    const perfect = r < g.radius * 0.36;
    if (g.kind === 'finish') { this.finishRun(); return; }
    R.combo = Math.min(R.combo + 1, 30); R.comboT = 1; R.maxCombo = Math.max(R.maxCombo, R.combo);
    const pts = (perfect ? 200 : 100) * R.combo;
    R.score += pts;
    P.boost = Math.min(P.stats.boostCap, P.boost + P.stats.boostCap * (perfect ? 0.3 : 0.18));
    P.hull = Math.min(P.stats.hull, P.hull + 6);
    this.audio.play(perfect ? 'relay' : 'checkpoint'); this.remote.haptic(20);
    this.fx.flash = Math.max(this.fx.flash, perfect ? 0.16 : 0.08);
    this.particles.burst(g.pos, perfect ? 60 : 30, g.color ?? 0x7af6ff, { speed: 60, size: 2.4, life: 0.9, drag: 1.4, baseVel: P.vel.clone().multiplyScalar(0.7) });
    this.hud.popup(perfect ? 'PERFECT +' + pts : '+' + pts, perfect ? 'perfect' : 'gate');
    if (R.combo > 1 && R.combo % 5 === 0) this.hud.popup('COMBO x' + R.combo, 'combo');
    if (g.kind === 'boost') { P.boost = P.stats.boostCap; P.speed = Math.max(P.speed, P.stats.boostV * 0.95); this.hud.popup('BOOST', 'boost'); this.audio.play('boostStart'); this.shock.spawn(g.pos, P.quat.clone(), 0xffb040, 50, 0.6); }
    if (g.kind === 'checkpoint') {
      R.checkpointS = g.s; const i = R.splits.length; R.splits.push(R.time);
      this.hud.popup('CHECKPOINT', 'checkpoint');
      this.hud.split(R.bestSplits && R.bestSplits[i] != null ? R.time - R.bestSplits[i] : null);
    }
    g.setState && g.setState('passed');
    this.markNextGate();
  }
  gateMiss(g) {
    const R = this.run;
    R.gateIdx++;
    if (g.kind === 'finish') { this.finishRun(); return; }
    if (g.kind === 'checkpoint') { R.checkpointS = g.s; R.splits.push(R.time); }
    this.hud.popup('MISSED', 'bad');
    this.breakCombo(true);
    g.setState && g.setState('missed');
    this.markNextGate();
  }

  finishRun() {
    const R = this.run, def = this.level.def, par = R.par;
    R.finished = true; R.finishT = 0;
    this.state = 'finish';
    const medal = R.time <= par.gold ? 'gold' : R.time <= par.silver ? 'silver' : R.time <= par.bronze ? 'bronze' : null;
    const prev = this.save.runs[def.id] || {};
    const isBest = !prev.best || R.time < prev.best;
    const rank = { gold: 3, silver: 2, bronze: 1 };
    const reward = (medal ? MEDAL_REWARD[medal] : 60) + Math.round(R.score / 40);
    const gatesTotal = (this.level.gates || []).length - 1;
    const wasLocked = !prev.best;
    this.save.runs[def.id] = {
      best: isBest ? R.time : prev.best, medal: (rank[medal] || 0) >= (rank[prev.medal] || 0) ? medal : prev.medal,
      score: Math.max(prev.score || 0, Math.round(R.score)), splits: isBest ? R.splits.slice() : prev.splits,
    };
    this.save.currency = (this.save.currency || 0) + reward;
    writeSave(this.save);
    const i = LEVEL_ORDER.indexOf(def.id);
    this.results = {
      id: def.id, name: def.name, time: R.time, best: prev.best || null, isBest, medal, par, score: Math.round(R.score), gates: R.gatesHit, gatesTotal,
      crashes: R.crashes, maxCombo: R.maxCombo, nearMisses: R.nearMisses, reward, unlocked: wasLocked && LEVEL_ORDER[i + 1] ? LEVEL_ORDER[i + 1] : null,
    };
    this.audio.play('finish'); this.fx.flash = 0.4;
    this.shock.spawn(this.player.pos.clone(), this.player.quat.clone(), 0x7af6ff, 120, 1.2);
    this.hud.setWarning(null);
    this.hud.toast('RUN COMPLETE', medal ? medal.toUpperCase() + ' MEDAL' : '', 2.4);
    this.touch.show(false);
  }
  updateFinish(dt, t, inp) {
    const R = this.run, P = this.player;
    R.finishT += dt;
    this.autopilot(dt, P.stats.cruise * 1.05, t, 0);
    // camera lets the jet pull away
    const cam = this.camera;
    cam.fov = damp(cam.fov, 60, 2, dt); cam.updateProjectionMatrix();
    cam.position.addScaledVector(P.vel, dt * Math.max(0, 0.92 - R.finishT * 0.3));
    cam.up.set(0, 1, 0); cam.lookAt(P.pos);
    this.renderer.overlayEnabled = false; this.cockpit.setVisible(false);
    P.boostVis = 1;
    P.updateVisuals(dt, t, cam, { throttle: 1 }, true);
    this.speedLines.update(dt, cam, _v.set(0, 0, 0), 0);
    this.audio.engineUpdate({ speed01: 0.8, throttle: 1, boost: true, alive: true, active: true, skim: 0 });
    this.pushHUD(dt, t);
    if (R.finishT > 2.6) {
      this.state = 'results';
      this.hud.show(false);
      document.body.classList.remove('ingame');
      if (document.pointerLockElement) document.exitPointerLock();
      this.audio.setMode('explore');
      this.enterAttractFromFinish();
      this.menus.showResults(this.results);
    }
  }
  enterAttractFromFinish() { const tr = this.level.track; this.player.s = tr.s0 + 300; this.player.spawn(this.level, this.player.s); this.cam.init = false; }

  // ------------------------------------------------------------------ camera
  updateCamera(dt, t, inp) {
    const P = this.player, cam = this.camera, C = this.cam, S = P.stats;
    const shakeAmt = this.shake * (this.settings.shake ?? 1);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const bv = P.boostVis || 0, sp01 = clamp(P.speed / S.cruise, 0, 1.6);
    const sh = shakeAmt + bv * 0.14 + P.skim * 0.1 * sp01 + Math.max(0, sp01 - 0.9) * 0.05;
    const baseFov = this.settings.fov || 82;
    const fov = baseFov + clamp(sp01 - 0.7, 0, 0.5) * 12 + bv * 13;
    cam.fov = damp(cam.fov, Math.min(fov, 118), 5, dt); cam.updateProjectionMatrix();
    const jit = (k) => (Math.random() - 0.5) * k;
    if (!P.alive) {
      cam.up.set(0, 1, 0); cam.lookAt(P.pos);
      cam.position.y += dt * 6;
      this.renderer.overlayEnabled = false; this.cockpit.setVisible(false);
      this.speedLines.update(dt, cam, _v.set(0, 0, 0), 0);
      return;
    }
    if (!C.init) { C.yaw = P.heading; C.pitch = P.pitch; C.roll = 0; C.init = true; }
    if (this.camMode === 'cockpit') {
      cam.position.copy(P.pos).addScaledVector(P.up, 0.9).addScaledVector(P.fwd, 1.2);
      cam.quaternion.copy(P.quat);
      if (sh > 0.01) { _q.setFromEuler(_e.set(jit(sh * 0.02), jit(sh * 0.02), jit(sh * 0.01))); cam.quaternion.multiply(_q); }
      this.renderer.overlayEnabled = true; this.cockpit.setVisible(true);
      this.cockpit.shake.set(jit(sh * 0.01), jit(sh * 0.01), 0);
      C.yaw = P.heading; C.pitch = P.pitch;
    } else {
      // lagged chase: the jet swings across the frame as it turns, the horizon tilts a little with the bank
      C.yaw = angDamp(C.yaw, P.heading, 10, dt);
      C.pitch = damp(C.pitch, P.pitch * 0.82, 8, dt);
      C.roll = damp(C.roll || 0, P.bank * 0.3, 8, dt);
      const dist = 17.5 + bv * 5 + clamp(sp01 - 0.8, 0, 0.4) * 5, height = 4.6;
      const cp = Math.cos(C.pitch), fx = Math.sin(C.yaw) * cp, fy = Math.sin(C.pitch), fz = Math.cos(C.yaw) * cp;
      cam.position.set(P.pos.x - fx * dist, P.pos.y - fy * dist + height, P.pos.z - fz * dist);
      const g = this.level.terrain.height(cam.position.x, cam.position.z) + 2.2;
      if (cam.position.y < g) cam.position.y = g;
      cam.position.x += jit(sh * 0.5); cam.position.y += jit(sh * 0.5);
      _e.set(C.pitch - 0.085, C.yaw + Math.PI, -C.roll, 'YXZ');
      cam.quaternion.setFromEuler(_e);
      if (sh > 0.01) { _q.setFromEuler(_e.set(jit(sh * 0.012), jit(sh * 0.012), jit(sh * 0.012), 'YXZ')); cam.quaternion.multiply(_q); }
      this.renderer.overlayEnabled = false; this.cockpit.setVisible(false);
    }
    const sl = clamp((P.speed - S.cruise * 0.8) / (S.boostV - S.cruise * 0.8), 0, 1);
    this.speedLines.update(dt, cam, P.vel, sl * 0.85 + P.skim * 0.3);
  }

  // ------------------------------------------------------------------ HUD
  pushHUD(dt, t) {
    const P = this.player, R = this.run, L = this.level, tr = L.track, S = P.stats, gates = L.gates || [];
    let target = null;
    const g = gates[R.gateIdx];
    if (g && P.alive) {
      _v.copy(g.pos).project(this.camera);
      const behind = _v2.copy(g.pos).sub(this.camera.position).dot(_v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion)) < 0;
      target = { x: _v.x, y: _v.y, behind, dist: g.pos.distanceTo(P.pos) };
    }
    if (!this._cps || this._cpsFor !== L) { this._cpsFor = L; this._cps = gates.filter((x) => x.kind === 'checkpoint').map((x) => (x.s - tr.s0) / (tr.s1 - tr.s0)); }
    const hdg = ((-P.heading * 180 / Math.PI) % 360 + 360) % 360;
    const d = this._hud || (this._hud = {});
    d.speed = P.speed * 3.6; d.speed01 = P.speed / S.cruise; d.boost = P.boost / S.boostCap; d.boosting = P.boosting; d.hull = Math.max(0, P.hull / S.hull);
    d.time = R.time; d.finished = R.finished; d.gate = R.gatesHit; d.gates = Math.max(0, gates.length - 1);
    d.progress = clamp((P.s - tr.s0) / (tr.s1 - tr.s0), 0, 1); d.checkpoints = this._cps;
    d.score = Math.round(R.score); d.combo = R.combo; d.comboT = R.comboT; d.alt = P.alt; d.heading = hdg; d.target = target;
    d.proximity = P.alive ? P.skim : 0; d.ceiling = R.ceiling || 0; d.wrongWay = !!R.wrongWay; d.camMode = this.camMode; d.touch = this.isTouch && !this.remote.active;
    d.best = (this.save.runs[R.id] || {}).best || null;
    this.hud.update(d, dt);
    if (this.camMode === 'cockpit' && this.state !== 'finish') {
      const data = { heading: P.heading, pos: P.pos, vel: P.vel, speedKmh: d.speed, alt: P.pos.y, agl: P.alt, vspeed: P.vel.y, boostFrac: d.boost, hullFrac: d.hull, boosting: P.boosting, braking: P.braking, skim: P.skim, objective: null, throttleKmh: d.speed, rollRate: 0, pitchRate: 0, warning: false, zoneShort: '' };
      if (g) { _v.copy(g.pos).sub(P.pos).applyQuaternion(_q.copy(P.quat).invert()); data.objective = { x: _v.x / 800, y: -_v.z / 800 }; }
      try { this.cockpit.update(dt, t, data, this.camera, this.level.env); } catch (e) { /* cockpit expects legacy fields */ }
    }
  }
}
