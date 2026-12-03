// DRIFT WORLD — game orchestration: garage, map loading, fixed-step vehicle physics on the road, barrier
// collisions, tire smoke / skid / exhaust hooks, drift scoring, cameras, HUD and menus.
import * as THREE from 'three';
import { Renderer, QUALITY } from '../core/renderer.js';
import { BootScreen } from './bootscreen.js';
import { initTexgen } from '../core/texgen.js';
import { MAT_QUALITY } from '../core/materials.js';
import { clamp, damp } from '../core/noise.js';
import { Level } from '../run/level.js';
import { tick } from '../run/tick.js';
import { MAPS, MAP_ORDER } from './maps.js';
import { prepareMap, updateCones, resetCones, collideSolids } from './world.js';
import { Vehicle } from './vehicle.js';
import { buildSpec, ratings, FALLBACK_CAR } from './cars.js';
import { Scoring } from './scoring.js';
import { DriveInput, isTouchDevice } from './input.js';
import { DriftRemote } from './remote.js';
import { Reflections } from './reflect.js';

const H = 1 / 240;                                  // physics step
const KEY = 'driftworld.save.v1';
const DEFAULT_SETTINGS = { quality: 'auto', transmission: 'auto', steerAssist: 0.65, camera: 'chase', units: 'kmh', master: 0.8, engine: 0.8, tires: 0.8, sfx: 0.9, gyroSens: 1, shake: 1, smoke: 'high' };
const TIPS = [
  'Flick the car in, then hold the slide on the throttle — steering sets the angle, throttle holds it.',
  'Tap the handbrake to start a drift or to tighten the line mid-corner.',
  'Link one drift straight into the next: every direction change raises your multiplier.',
  'A clean exit banks the chain. Touch a wall hard and it is gone.',
  'Rear bumper close to the wall while sliding scores a wall ride.',
  'Steering assist (Settings) adds countersteer for you — turn it down as you improve.',
];
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _S = {}, _c8 = new Float32Array(8);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const noop = () => {};
const stubHud = new Proxy({}, { get: () => noop });

function loadSave() {
  const d = { car: null, paint: null, map: 'lot', bests: {}, settings: { ...DEFAULT_SETTINGS } };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } }; } catch (e) { /* private mode */ }
  return d;
}

export class Game {
  constructor() {
    this.save = loadSave(); this.settings = this.save.settings;
    this.isTouch = isTouchDevice();
    const q = this.settings.quality === 'auto' ? (this.isTouch ? 'medium' : 'high') : this.settings.quality;
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas, q, { photoreal: true });   // [render] HDR pipeline: see src/core/photoreal.js
    initTexgen(this.renderer.gl); MAT_QUALITY.normals = q !== 'low';
    this.level = new Level(this.renderer); this.scene = this.level.scene;
    this.reflect = new Reflections(this.renderer, this.level);                   // [render] car reflection probe + wet-road mirror
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.12, 9000);
    this.scene.add(this.camera); this.renderer.setWorld(this.scene, this.camera);
    this.input = new DriveInput(this.settings);
    this.remote = new DriftRemote(); this.input.remote = this.remote;
    this.scoring = new Scoring();
    this.state = 'boot'; this.time = 0; this.acc = 0; this.shake = 0; this.fade = 1;
    this.cam = { yaw: 0, init: false, mode: this.settings.camera || 'chase' };
    this.wheelAng = [0, 0, 0, 0]; this.carList = []; this.mapId = null; this.run = null; this.results = null;
    this.hud = stubHud; this.menus = stubHud; this.touch = stubHud; this.audio = stubHud; this.smoke = null; this.skids = null; this.exhaust = null;
    this.headL = [];
    document.addEventListener('visibilitychange', () => { if (document.hidden && (this.state === 'play' || this.state === 'countdown') && !this.noAutoPause) this.pause(); });
    this.remote.probe().then((t) => { if (t) this.remote.connect(); });
    this.remote.on((ev) => { if (ev === 'join') { this.hud.toast('PHONE CONNECTED', 'TILT TO STEER', 2.4); this.audio.play('uiSelect'); } if (ev === 'leave') this.hud.toast('PHONE DISCONNECTED', '', 2); this.menus.refreshConnect && this.menus.refreshConnect(); });
  }

  // ------------------------------------------------------------------ boot
  async boot() {
    const P = new URLSearchParams(location.search);
    if (P.has('dev')) { this.noAutoPause = true; this.muted = true; globalThis.__DL_FAST = true; }
    const ui = document.getElementById('ui');
    const opt = async (f) => { try { return await f(); } catch (e) { console.warn('[drift] optional module failed', e); return null; } };
    const [mCar, mSmoke, mEx, mSkid, mAudio, mHud, mMenus, mTouch] = await Promise.all([
      opt(() => import('./carmodel.js')), opt(() => import('./fx/smoke.js')), opt(() => import('./fx/exhaust.js')), opt(() => import('./fx/skid.js')),
      opt(() => import('./audio.js')), opt(() => import('./ui/hud.js')), opt(() => import('./ui/menus.js')), opt(() => import('./ui/touch.js')),
    ]);
    this.mCar = mCar;
    if (mAudio) { this.audio = new mAudio.DriftAudio(); if (this.muted) this.audio.setMuted(true); }
    if (mHud) this.hud = new mHud.DriftHUD(ui);
    if (mTouch) this.touch = new mTouch.TouchDrive(ui, this.input);
    if (mMenus) this.menus = new mMenus.Menus(ui, this);
    this.boot_ = new BootScreen(ui); this.booting = true; this.boot_.set(0.04, 'Starting engines', TIPS[Math.floor(Math.random() * TIPS.length)]);
    if (mSmoke) this.smoke = new mSmoke.TireSmoke(this.scene, { max: this.isTouch ? 2200 : 5000, quality: this.settings.smoke === 'low' || this.isTouch ? 'low' : 'high', renderer: this.renderer.gl });
    if (mSkid) this.skids = new mSkid.SkidMarks(this.scene, { max: 6000 });
    if (mEx) { this.exhaust = new mEx.ExhaustFX(this.scene); if (this.exhaust.light) this.scene.add(this.exhaust.light); }
    { const mFx = await opt(() => import('./fx/driftfx.js')); if (mFx) this.fxw = new mFx.DriftFX(this); }   // [fx] effects director: soft-particle stage, surface plumes, sparks, weather
    // cars
    try { this.carList = mCar ? await mCar.listCars() : []; } catch (e) { this.carList = []; }
    if (!this.carList.length) this.carList = [FALLBACK_CAR];
    for (const c of this.carList) { c._spec = buildSpec(c); c._rate = ratings(c._spec); }
    const devCar = P.get('car'), devMap = P.get('map');
    if (!this.carList.find((c) => c.id === this.save.car)) this.save.car = this.carList[0].id;
    if (devCar && this.carList.find((c) => c.id === devCar)) this.save.car = devCar;
    this.veh = new Vehicle(this.carOf(this.save.car)._spec);
    this.veh.events.shift = () => { this.audio.play('shift'); if (this.veh.rpm > this.veh.S.redline * 0.7 && this.exhaust && Math.random() < 0.6) { this.exhaust.pop(0.5); this.audio.play('pop', { intensity: 0.5 }); } };
    await this.loadMap(devMap && MAPS[devMap] ? devMap : (MAPS[this.save.map] ? this.save.map : 'lot'));
    this.boot_.set(0.9, 'Rolling the car out');
    await this.loadCarModel(this.save.car);
    this.booting = false; this.menus.loading(false);
    if (devMap) { this.boot_.el && this.boot_.el.remove(); this.boot_.el = null; } else await this.boot_.finish();
    // sound needs a first tap or key press; after that the menus and the engine can be heard
    const wake = () => { removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); try { this.audio.init && this.audio.init(); this.applySettings(); } catch (e) { /* later */ } };
    addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    if (devMap) { this.start(this.mapId); return; }
    this.state = 'menu'; this.parkCar(); this.menus.showMain();
  }

  carOf(id) { return this.carList.find((c) => c.id === id) || this.carList[0]; }
  cars() { return this.carList.map((c) => ({ id: c.id, name: c.name, class: c.class, resembles: '', blurb: c.blurb || '', drivetrain: c._spec.drivetrain, stats: c._rate.stats, real: c._rate.real, paints: c.paints || [] })); }
  maps() { return MAP_ORDER.map((id) => { const m = MAPS[id]; let L = 0; for (const s of m.track.segs) L += s.len; return { id, name: m.name, sub: m.sub, difficulty: m.difficulty, lengthKm: +(L / 1000).toFixed(2), corners: m.track.segs.filter((s) => Math.abs(s.turn) > 30).length, best: this.save.bests[id] || null, targets: m.targets }; }); }
  credits() { return this.carList.filter((c) => c.credit).map((c) => `${c.name}: ${c.credit}`); }
  saveSoon() { clearTimeout(this._st); this._st = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch (e) { /* ignore */ } }, 500); }
  applySettings() {
    const s = this.settings;
    this.audio.setVolumes({ master: this.muted ? 0 : s.master, engine: s.engine, tires: s.tires, sfx: s.sfx });
    this.cam.mode = s.camera || 'chase';
    if (s.quality !== 'auto' && s.quality !== this.renderer.qualityName) { this.renderer.applyQuality(s.quality); this.level.setupShadows(this.renderer.q); }
    this.touch.setManual && this.touch.setManual(s.transmission === 'manual');
    this.saveSoon();
  }

  async loadCarModel(id) {
    const car = this.carOf(id), token = (this._carTok = (this._carTok || 0) + 1);
    let model = null;
    if (this.mCar && car !== FALLBACK_CAR) { try { model = await this.mCar.loadCar(id, { paint: this.save.paint ?? undefined }); } catch (e) { console.warn('[drift] car model failed', e); } }
    if (token !== this._carTok) { model && model.dispose && model.dispose(); return; }
    if (!model) model = this.protoModel(car);
    if (this.model) { this.scene.remove(this.model.root); this.model.dispose && this.model.dispose(); }
    this.model = model; this.scene.add(model.root);
    model.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.veh.setSpec(car._spec);
    if (this.exhaust) this.exhaust.attach(model.root, model.exhausts || []);
    this.audio.setCar && this.audio.setCar({ engine: car._spec.engine, cylinders: car._spec.cylinders, idle: car._spec.idle, redline: car._spec.redline, turbo: car._spec.turbo });
    // headlights for night maps
    for (const l of this.headL) l.parent && l.parent.remove(l);
    this.headL = (model.headlights || []).slice(0, 2).map((p) => { const L = new THREE.SpotLight(0xfff4e0, 0, 110, 0.5, 0.65, 1.6); L.position.copy(p); L.target.position.set(p.x * 0.6, p.y - 0.9, p.z - 30); model.root.add(L); model.root.add(L.target); return L; });
    // [car] dynamic car effects (carfx.js): cookie beams + tail light that replace headL, suspension, driver, brake heat, dust
    if (this.carfx) { this.carfx.dispose(); this.carfx = null; }
    if (this.mCar && this.mCar.CarFX && model.entry) { this.carfx = new this.mCar.CarFX(model); for (const l of this.headL) { l.parent && l.parent.remove(l); l.target.parent && l.target.parent.remove(l.target); } this.headL = []; model.root.traverse((o) => { if (o.userData.noShadow) o.castShadow = false; }); }   // [car]
    this.syncCar(0);
    this.reflect.setCar(model);                                                   // [render]
  }
  protoModel(car) {
    const d = car.dims, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(d.width, d.height * 0.55, d.length), new THREE.MeshPhysicalMaterial({ color: 0xc8102e, metalness: 0.6, roughness: 0.35, clearcoat: 1 })); shell.position.y = d.height * 0.5; body.add(shell);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(d.width * 0.82, d.height * 0.4, d.length * 0.45), new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.1, metalness: 0.6 })); cab.position.set(0, d.height * 0.92, d.length * 0.05); body.add(cab);
    const wheels = [], steer = [], hubs = [], wg = new THREE.CylinderGeometry(d.wheelRadius, d.wheelRadius, d.wheelWidth, 20); wg.rotateZ(Math.PI / 2);
    const wm = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.85 });
    car.wheels.forEach((p, i) => { const hub = new THREE.Group(); hub.position.set(p[0], p[1], p[2]); const st = new THREE.Group(); const w = new THREE.Mesh(wg, wm); st.add(w); hub.add(st); root.add(hub); wheels.push(w); hubs.push(hub); if (i < 2) steer.push(st); });
    const V = (a) => (a || []).map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    return { root, body, wheels, steer, hubs, dims: d, exhausts: V(car.exhausts), headlights: V(car.headlights), taillights: V(car.taillights), setPaint: (h) => shell.material.color.set(h), setLights: noop, dispose: noop };
  }
  async selectCar(id) { if (id === this.save.car && this.model) return; this.save.car = id; this.save.paint = null; this.saveSoon(); const ld = (this._carLoad = this.loadCarModel(id)); await ld; if (this.state === 'menu' || this.state === 'title') this.parkCar(); }   // [qa] a slow car load must not re-park the car mid-run
  setPaint(hex) { this.save.paint = hex; this.saveSoon(); this.model && this.model.setPaint && this.model.setPaint(hex); }
  showroom(on) { this.showroomOn = !!on; this.cam.init = false; }

  async loadMap(id) {
    if (this.mapId === id && this.level.terrain) return;
    const def = await prepareMap(MAPS[id]);
    const names = ['low', 'medium', 'high', 'ultra'], qn = names.includes(this.renderer.qualityName) ? this.renderer.qualityName : 'high';
    await this.level.load(def, qn, this.renderer.q, (p, msg) => (this.booting ? this.boot_.set(0.06 + p * 0.82, msg || 'Loading') : this.menus.loading(true, (msg || 'LOADING').toUpperCase(), this.tip || TIPS[0], p)));
    this.mapId = id;
    this.camera.far = this.level.farPlane || 9000; this.camera.updateProjectionMatrix();
    const env = this.level.env, L = this.level;
    L.sky.loadPanorama('../drift/art/sky_' + id, env.sunDir);
    setTimeout(() => { if (L.sky.uniforms.uPanoMix.value > 0.5 && this.mapId === id) L.buildEnvironmentMap(); }, 2500);
    const road = L.road;
    if (this.smoke) { this.smoke.clear(); this.smoke.setEnvironment({ sunDir: env.sunDir, sunColor: new THREE.Color(env.sunColor).multiplyScalar(env.sunIntensity || 3), ambient: new THREE.Color(env.hemiSky).multiplyScalar(env.ambient || 1), wind: new THREE.Vector3(1.2, 0, 0.6), groundY: (x, z) => road.surface(x, z, this.veh.hintS, _S).y, night: def.night ? 1 : 0 }); }
    if (this.exhaust && this.exhaust.setEnvironment) this.exhaust.setEnvironment({ sunColor: new THREE.Color(env.sunColor).multiplyScalar(env.sunIntensity || 3), ambient: new THREE.Color(env.hemiSky).multiplyScalar(env.ambient || 1), wind: new THREE.Vector3(1.2, 0, 0.6), night: def.night ? 1 : 0 });
    this.skids && this.skids.clear();
    this.renderer.fx.uVignette.value = env.vignette ?? 0.85;
    this.reflect.setLevel(L, def);                                                // [render]
    this.fxw && this.fxw.setMap(id);                                              // [fx]
  }

  // ------------------------------------------------------------------ flow
  async start(mapId) {
    if (!MAPS[mapId]) mapId = 'lot';
    this.audio.init && this.audio.init(); this.applySettings();
    this.state = 'loading'; this.hud.show(false); this.touch.show(false); this.menus.hideAll(); this.showroomOn = false;
    this.tip = TIPS[Math.floor(Math.random() * TIPS.length)];
    this.menus.loading(true, 'LOADING ' + MAPS[mapId].name, this.tip, 0); await tick();
    try { await this.loadMap(mapId); } catch (e) { console.error(e); this.menus.loading(false); this.state = 'menu'; this.menus.showMain(); this.menus.toastModal && this.menus.toastModal('Could not load that map.'); return; }
    if (this._carLoad) { try { await this._carLoad; } catch (e) { /* falls back to the current model */ } }   // [qa] wait for a car picked in the garage that is still loading
    this.menus.loading(false);
    this.save.map = mapId; this.saveSoon();
    this.begin();
  }
  restart() { this.menus.hideAll(); this.begin(); }
  begin() {
    const def = MAPS[this.mapId];
    this.parkCar();
    this.scoring.reset(); this.skids && this.skids.clear(); this.smoke && this.smoke.clear(); resetCones(this.level);
    this.run = { countdown: 3.4, last: 4, time: 0, finished: false, finishT: 0, wrongT: 0, limit: def.timeLimit || 0, free: !!def.free };
    this.state = 'countdown'; this.fade = 1; this.cam.init = false; this.acc = 0;
    document.body.classList.add('ingame');
    this.hud.reset(); this.hud.show(true); this.hud.banner(def.name, def.sub);
    if (this.input.gyroActive) this.input.calibrate();
    this.updateTouch(); this.last = performance.now();
  }
  parkCar() {
    const road = this.level.road; if (!road) return;
    const p = road.startPose(_S); this.veh.reset(p.x, p.z, p.h, 0); this.veh.hintS = p.s; this.veh.y = road.surface(p.x, p.z, p.s, _S).y; this.syncCar(0);
  }
  updateTouch() { const on = (this.state === 'play' || this.state === 'countdown') && this.isTouch && !this.remote.active; this.touch.show(on, { gyro: this.input.mode === 'gyro' }); if (this.input.touch) this.input.touch.active = on; }
  pause() { if (this.state !== 'play' && this.state !== 'countdown') return; this.pausedFrom = this.state; this.state = 'paused'; this.touch.show(false); this.audio.suspend && this.audio.suspend(true); this.menus.showPause(); }
  resume() { this.menus.hideAll(); this.input.trig && Object.keys(this.input.trig).forEach((k) => { this.input.trig[k] = false; }); this.state = this.pausedFrom || 'play'; this.audio.suspend && this.audio.suspend(false); if (this.input.gyroActive) this.input.calibrate(); this.updateTouch(); this.last = performance.now(); }
  toMenu() { this.state = 'menu'; this.run = null; this.hud.show(false); this.touch.show(false); document.body.classList.remove('ingame'); this.audio.suspend && this.audio.suspend(false); this.parkCar(); this.cam.init = false; this.saveSoon(); this.menus.showMain(); }
  halt() { this.halted = true; this.state = 'halted'; this.audio.suspend && this.audio.suspend(true); this.hud.show(false); this.touch.show(false); this.canvas.style.display = 'none'; }
  finish() {
    const def = MAPS[this.mapId], sc = this.scoring, R = this.run; if (R.finished) return;
    R.finished = true; sc.finish();
    const stars = sc.stars(def.targets), prev = this.save.bests[this.mapId], isBest = !prev || sc.score > prev.score;
    if (isBest) this.save.bests[this.mapId] = { score: sc.score, stars, time: +sc.stats.time.toFixed(2) };
    this.saveSoon();
    const i = MAP_ORDER.indexOf(this.mapId);
    this.results = { map: this.mapId, mapName: def.name, car: this.save.car, score: sc.score, best: prev ? prev.score : null, isBest, stars, targets: def.targets, time: sc.stats.time, longestChain: sc.stats.longestChain, bestAngle: Math.round(sc.stats.bestAngle), topSpeedKmh: Math.round(sc.stats.topSpeed), hits: sc.stats.hits, drifts: sc.stats.drifts, wallTaps: sc.stats.wallTaps, links: sc.stats.links, next: MAP_ORDER[i + 1] || null };
    this.audio.play('bank', { intensity: 1 }); this.hud.toast('RUN COMPLETE', sc.score.toLocaleString('en-US') + ' PTS', 2.2);
  }

  // ------------------------------------------------------------------ loop
  loop(now) { if (this.halted) return; requestAnimationFrame((t) => this.loop(t)); let dt = (now - this.last) / 1000; this.last = now; if (!(dt > 0)) dt = 0.016; this.govern(dt); this.step(Math.min(dt, 0.05)); }
  // [lead] frame-rate governor: when frames run long, render fewer pixels; creep back up when there is headroom.
  // (A stopgap until the renderer's own dynamic resolution lands; remove then.)
  govern(dt) {
    const G = this._gov || (this._gov = { t: 0, n: 0, acc: 0, scale: 1, hold: 0, q: null });
    if (document.hidden || this.covered || this.state === 'loading' || dt > 0.25) { G.t = 0; G.n = 0; G.acc = 0; return; }
    G.t += dt; G.n++; G.acc += dt; G.hold = Math.max(0, G.hold - dt);
    if (G.t < 1.5) return;
    const avg = G.acc / G.n; G.t = 0; G.n = 0; G.acc = 0;
    let s = G.scale;
    if (avg > 0.0205 && s > 0.5) { s = Math.max(0.5, s - (avg > 0.03 ? 0.2 : 0.1)); G.hold = 12; }
    else if (avg < 0.0172 && s < 1 && G.hold <= 0) { s = Math.min(1, s + 0.05); G.hold = 4; }
    const base = QUALITY[this.renderer.qualityName] || this.renderer.q;
    if (s === G.scale && G.q === this.renderer.qualityName) return;
    G.scale = s; G.q = this.renderer.qualityName;
    this.renderer.q = { ...this.renderer.q, pixelRatio: Math.max(0.5, base.pixelRatio * s) }; this.renderer.resize();
  }
  step(dt) {
    this.time += dt; const t = this.time;
    this.remote.poll();
    const inp = this.input.update(dt), R = this.run, v = this.veh;
    // the engine is heard only while the car is on screen: driving, or idling in the garage
    const aud = this.state === 'play' || this.state === 'countdown' || (this.state === 'menu' && !!this.showroomOn);
    if (aud !== this._aud) { this._aud = aud; this.audio.suspend && this.audio.suspend(!aud); }
    // menu pages that sit on the title art need no 3D frame at all
    const covered = (this.state === 'menu' || this.state === 'title' || this.state === 'boot') && !this.showroomOn;
    if (covered !== this.covered) { this.covered = covered; this.boot_ && this.boot_.setArt(covered); if (!covered) this.cam.init = false; }
    if (covered) return;
    if (this.state === 'play' || this.state === 'countdown') {
      if (inp.pause) { this.pause(); }
      if (inp.camera) { const m = ['chase', 'far', 'hood']; this.cam.mode = m[(m.indexOf(this.cam.mode) + 1) % 3]; this.settings.camera = this.cam.mode; this.saveSoon(); this.audio.play('ui'); }
    }
    if (this.state === 'countdown') {
      R.countdown -= dt; const n = Math.ceil(R.countdown - 0.4);
      if (n !== R.last && n <= 3) { R.last = n; if (n >= 1) { this.hud.countdown(String(n)); this.audio.play('count'); } }
      if (R.countdown <= 0.4) { this.state = 'play'; this.hud.countdown('GO'); this.audio.play('go'); }
      this.simulate(dt, { steer: inp.steer, throttle: inp.throttle, brake: 0, handbrake: 1, clutch: true }, false);
    } else if (this.state === 'play') {
      if (inp.reset) this.resetCar();
      const drive = R.finished ? { steer: inp.steer, throttle: 0, brake: 0.7, handbrake: 0, clutch: false } : inp;
      this.simulate(dt, drive, !R.finished);
      R.time += dt;
      if (!R.finished) {
        const road = this.level.road, tr = this.level.track;
        if (!R.free && v.hintS >= road.sFinish) this.finish();
        if (R.limit && R.time >= R.limit) this.finish();
        const along = v.vx * Math.sin(tr.heading(v.hintS)) + v.vz * Math.cos(tr.heading(v.hintS));
        R.wrongT = !R.free && along < -4 ? R.wrongT + dt : 0;
        this.hud.setWarning(R.wrongT > 1.2 ? 'WRONG WAY' : null);
      } else { R.finishT += dt; if (R.finishT > 2.2) { this.state = 'results'; this.hud.show(false); this.touch.show(false); document.body.classList.remove('ingame'); this.menus.showResults(this.results); } }
    } else if (this.state !== 'paused' && this.state !== 'loading') {
      this.simulate(dt, { steer: 0, throttle: 0, brake: 0, handbrake: 1, clutch: false }, false);
    }
    this.updateCamera(dt, t);
    this.level.focusS = v.hintS;
    this.level.update(dt, t, this.camera, _v.set(v.x, v.y, v.z));
    this.fxw && this.fxw.update(this.state === 'paused' ? 0 : dt, t);             // [fx] before smoke.update (it emits into the pools)
    if (this.smoke) this.smoke.update(this.state === 'paused' ? 0 : dt, this.camera);
    this.fade = Math.max(0, this.fade - dt * 1.4); this.shake = Math.max(0, this.shake - dt * 3);
    const fx = this.renderer.fx, live = this.state === 'play';
    fx.uFade.value = this.fade; fx.uFlash.value = 0; fx.uDamage.value = 0;
    fx.uRadial.value = live ? clamp((v.speed - 30) / 60, 0, 0.35) : 0; fx.uAberration.value = 0.0008 + (live ? clamp(v.speed / 90, 0, 1) * 0.0012 : 0);
    const sp = this.level.sunScreen(this.camera, this._sun || (this._sun = {}));
    fx.uSunPos.value.set(sp.x, sp.y); fx.uSunVis.value = damp(fx.uSunVis.value, sp.vis, 5, dt);
    this.reflect.update(dt, this.camera, { menu: this.state === 'title' || this.state === 'menu' || this.state === 'results' || this.state === 'boot', showroom: !!this.showroomOn, photo: this.photo || null });   // [rp] before the main render; menus get depth of field, driving gets motion blur (this.photo = { aperture, focus } is the photo-mode hook)
    this.renderer.render(dt, t);
    if (this.state === 'play' || this.state === 'countdown') this.pushHUD(dt);
  }

  resetCar() {
    const road = this.level.road, v = this.veh, s = clamp(v.hintS - 8, road.sStart, road.sFinish);
    const p = road.pose(s, 0, _S); v.reset(p.x, p.z, p.h, 0); v.hintS = s; this.scoring.lose('RESET'); this.cam.init = false; this.fade = 0.6;
    this.skids && [0, 1, 2, 3].forEach((i) => this.skids.lift(i));
  }

  // fixed-step physics + everything that hangs off it
  simulate(dt, inp, scoring) {
    const v = this.veh, road = this.level.road, sc = this.scoring; if (!road) return;
    const opt = this._opt || (this._opt = {}); opt.auto = this.settings.transmission !== 'manual'; opt.assist = this.settings.steerAssist;
    this.acc = Math.min(this.acc + dt, 0.1);
    let impactMax = 0, popped = false;
    const m = v.S.mass, wR = v.S.wheelR, wp = v.wp;
    while (this.acc >= H) {
      this.acc -= H;
      const sh = Math.sin(v.h), ch = Math.cos(v.h);
      road.surface(v.x, v.z, v.hintS, _S); v.hintS = _S.s; v.s = _S.s; v.t = _S.t;
      let onRoad = 0; const wy = this._wy || (this._wy = [0, 0, 0, 0]);
      for (let i = 0; i < 4; i++) {
        const px = v.x + wp[i][0] * sh - wp[i][1] * ch, pz = v.z + wp[i][0] * ch + wp[i][1] * sh;
        road.surface(px, pz, v.hintS, _S); wy[i] = _S.y; v.wheelGrip[i] = _S.grip; v.surf[i] = _S.kind; if (_S.onRoad) onRoad++;
        this._wx = this._wx || []; this._wx[i] = px; this._wz = this._wz || []; this._wz[i] = pz;
      }
      const sF = ((wy[0] + wy[1]) - (wy[2] + wy[3])) / 2 / v.S.wheelbase, sR = ((wy[1] + wy[3]) - (wy[0] + wy[2])) / 2 / v.S.track;
      const nx = -(sF * sh + sR * -ch), nz = -(sF * ch + sR * sh), nl = 1 / Math.hypot(nx, 1, nz);
      v.normal = v.normal || [0, 1, 0]; v.normal[0] = nx * nl; v.normal[1] = nl; v.normal[2] = nz * nl;
      v.slopeF = sF; v.slopeR = sR; v.groundY = (wy[0] + wy[1] + wy[2] + wy[3]) / 4;
      const thr0 = v.throttle;
      v.lastImpact = 0;
      v.step(H, inp, null, opt);
      // barriers
      v.corners(_c8); let wallDist = 9;
      road.segments(Math.round(v.hintS / road.ds), (ax, az, bx, bz, nx2, nz2) => {
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
        for (let k = 0; k < 4; k++) {
          const px = _c8[k * 2], pz = _c8[k * 2 + 1], d = (px - ax) * nx2 + (pz - az) * nz2;
          if (d > 1.6 || d < -1.8) continue;
          const al = ((px - ax) * ex + (pz - az) * ez) / l2; if (al < -0.06 || al > 1.06) continue;
          if (k >= 2 && d < wallDist) wallDist = d;
          if (d < 0) v.contact(px, pz, nx2, nz2, -d);
        }
      });
      if (this.level.solids && this.level.solids.length) { collideSolids(this.level, v, _c8); }
      if (v.lastImpact > impactMax) impactMax = v.lastImpact;
      // smoke + skid marks
      for (let i = 0; i < 4; i++) {
        const sv = v.slipV[i], load = clamp(v.Fz[i] / (m * 9.81 * 0.25), 0, 1.6), tar = v.surf[i] === 'road' || v.surf[i] === 'kerb';
        const amt = clamp((sv - (i < 2 ? 4.5 : 2.4)) / 9, 0, 1) * Math.min(1, load) * (tar ? 1 : 0.15);
        if (amt > 0.03 && v.speed + Math.abs(v.wRear * wR) > 3) {
          if (this.smoke && (this._smk = ((this._smk || 0) + 1) % 2) === 0) {
            const spin = i >= 2 ? (v.wRear * wR - v.u) : 0;
            _v.set(this._wx[i], wy[i] + 0.12, this._wz[i]); _v2.set(v.vx * 0.3 - sh * spin * 0.22, 0.5 + amt * 1.2, v.vz * 0.3 - ch * spin * 0.22);
            this.smoke.emit(_v, _v2, amt * (tar ? 1 : 0.5));
          }
          if (this.skids && tar) { _v.set(this._wx[i], wy[i] + 0.012, this._wz[i]); _v2.set(v.normal[0], v.normal[1], v.normal[2]); this.skids.mark(i, _v, _v2, (this.model.dims.wheelWidth || 0.24) * 0.95, clamp(amt * 1.3 + 0.15, 0, 1), Math.atan2(v.vx, v.vz)); }
        } else if (this.skids) this.skids.lift(i);
      }
      if (scoring) sc.update(H, v, { onRoad, impact: v.lastImpact, wallDist, active: true });
      // lift-off overrun pops
      if (!popped && thr0 > 0.75 && inp.throttle < 0.15 && v.rpm > v.S.redline * 0.62 && Math.random() < 0.02) { popped = true; if (this.exhaust) this.exhaust.pop(0.4 + Math.random() * 0.5); this.audio.play('pop', { intensity: 0.7 }); }
    }
    v.updateBody(dt);
    v.y = damp(v.y ?? v.groundY, v.groundY ?? 0, 30, dt);
    // feedback
    if (impactMax > 0.5) { this.shake = Math.max(this.shake, clamp(impactMax / 6, 0.15, 1)); this.audio.play(impactMax > 3 ? 'crash' : 'scrape', { intensity: clamp(impactMax / 8, 0.1, 1) }); this.remote.haptic(impactMax > 3 ? 200 : 40); navigator.vibrate && navigator.vibrate(impactMax > 3 ? 80 : 20); }
    for (const e of sc.events) { this.hud.popup(e.text, e.kind); this.audio.play(e.kind === 'bank' ? 'bank' : e.kind === 'fail' ? 'fail' : 'combo', { intensity: clamp(sc.mult / 8, 0.1, 1) }); }
    sc.events.length = 0;
    updateCones(this.level, dt, v, () => { this.audio.play('cone', { intensity: 0.7 }); if (scoring && sc.drifting) { sc.chain += 150 * sc.mult; this.hud.popup('CONE +' + 150 * sc.mult, 'clip'); } });
    this.syncCar(dt);
    // exhaust + audio
    const rpm01 = v.rpm / v.S.redline, load = v.throttle * (v.limiter ? 0.3 : 1);
    if (this.exhaust) this.exhaust.update(dt, { rpm01, throttle: v.throttle, load, speed: v.speed, limiter: v.limiter, cold: this.mapId === 'heights' ? 0.7 : 0 }, this.camera);
    if (this.smoke && this.model.taillights && MAPS[this.mapId].night) { const tl = this.model.taillights; for (let i = 0; i < 2 && i < tl.length; i++) { _v.copy(tl[i]); this.model.root.localToWorld(_v); this.smoke.setLight(i, _v, (this._tlc || (this._tlc = new THREE.Color())).setRGB(1, 0.1, 0.05).multiplyScalar(0.1 + v.brake * 0.45), 3.6); } }
    this.audio.update && this.audio.update(dt, { rpm: v.rpm, throttle: v.throttle, load, speed: v.speed, slip: this._slipN || (this._slipN = [0, 0, 0, 0]), surface: v.surf[2] === 'road' || v.surf[2] === 'kerb' ? 'road' : v.surf[2] === 'sand' ? 'sand' : 'grass', limiter: v.limiter, boost: v.S.turbo ? v.boost : 0, inside: this.cam.mode === 'hood' });
    for (let i = 0; i < 4; i++) this._slipN[i] = clamp((v.slipV[i] - 1.5) / 10, 0, 1);
    this.remote.hud(dt, { spd: Math.round(v.speed * 3.6), gear: v.gear, rpm01: +rpm01.toFixed(2), score: sc.score + Math.round(sc.chain), mult: sc.mult, slip: +Math.max(this._slipN[2], this._slipN[3]).toFixed(2) });
  }

  // put the 3D model where the physics says
  syncCar(dt) {
    const v = this.veh, M = this.model; if (!M) return;
    const pitch = Math.atan(v.slopeF || 0), roll = Math.atan(v.slopeR || 0);
    M.root.position.set(v.x, (v.y ?? 0), v.z);
    _e.set(pitch, v.h + Math.PI, roll, 'YXZ'); M.root.quaternion.setFromEuler(_e);
    if (M.body) { M.body.rotation.x = -v.pitch; M.body.rotation.z = v.roll; }
    for (let i = 0; i < 4; i++) { this.wheelAng[i] -= v.spin[i] * dt; if (M.wheels[i]) M.wheels[i].rotation.x = this.wheelAng[i]; }
    if (M.steer) for (const s of M.steer) s.rotation.y = v.steer;
    const night = MAPS[this.mapId] && MAPS[this.mapId].night;
    M.setLights && M.setLights({ head: !!night, brake: clamp(v.brake * 2 + (v.handbrake > 0.5 ? 0.4 : 0), 0, 1), reverse: v.gear === -1 });
    for (const l of this.headL) l.intensity = night ? 900 : 0;
    this.carfx && this.carfx.update(dt, v, { night: !!night, wy: this._wy, map: this.mapId, showroom: this.showroomOn && this.state !== 'play', camera: this.camera });   // [car]
  }

  updateCamera(dt, t) {
    const v = this.veh, cam = this.camera, C = this.cam, terrain = this.level.terrain;
    const menu = this.state === 'title' || this.state === 'menu' || this.state === 'results' || this.state === 'boot';
    if (menu) {
      // slow orbit around the parked car (the garage turntable)
      const a = t * (this.showroomOn ? 0.28 : 0.12) + 0.6, r = this.showroomOn ? 7.4 : 8.8, hgt = this.showroomOn ? 1.3 : 1.9;
      _v.set(v.x + Math.sin(a) * r, v.y + hgt, v.z + Math.cos(a) * r);
      if (!C.init) { cam.position.copy(_v); C.init = true; }
      cam.position.lerp(_v, 1 - Math.exp(-dt * 4)); cam.up.set(0, 1, 0); cam.lookAt(_v2.set(v.x, v.y + 0.7, v.z));
      cam.fov = damp(cam.fov, this.showroomOn ? 38 : 46, 4, dt); cam.updateProjectionMatrix();
      return;
    }
    const velYaw = v.speed > 4 ? Math.atan2(v.vx, v.vz) : v.h;
    const want = v.h + clamp(angDiff(velYaw, v.h), -1.0, 1.0) * 0.42;
    if (!C.init) { C.yaw = want; C.init = true; C.px = v.x; C.pz = v.z; }
    C.yaw += angDiff(want, C.yaw) * (1 - Math.exp(-dt * 8));
    const sh = (Math.random() - 0.5) * this.shake * (this.settings.shake ?? 1) * 0.25;
    if (C.mode === 'hood') {
      _v.set(0, (this.model.dims.height || 1.3) * 0.86, -0.25).applyQuaternion(this.model.root.quaternion); cam.position.set(v.x + _v.x, v.y + _v.y + sh, v.z + _v.z);
      _e.set(-0.03, v.h + Math.PI, 0, 'YXZ'); cam.quaternion.setFromEuler(_e); cam.fov = damp(cam.fov, 72, 5, dt);
    } else {
      const far = C.mode === 'far', dist = (far ? 9.5 : 5.7) + v.speed * 0.022, hgt = far ? 3.4 : 1.62;
      const cx = v.x - Math.sin(C.yaw) * dist, cz = v.z - Math.cos(C.yaw) * dist;
      let cy = v.y + hgt; const g = terrain ? terrain.height(cx, cz) + 0.5 : cy; if (cy < g) cy = g;
      cam.position.set(cx + sh, cy + sh, cz); cam.up.set(0, 1, 0);
      cam.lookAt(_v.set(v.x + Math.sin(C.yaw) * 2.5, v.y + 0.95, v.z + Math.cos(C.yaw) * 2.5));
      cam.fov = damp(cam.fov, 58 + clamp(v.speed * 0.22, 0, 16), 4, dt);
    }
    cam.updateProjectionMatrix();
  }

  pushHUD(dt) {
    const v = this.veh, sc = this.scoring, R = this.run, def = MAPS[this.mapId], road = this.level.road;
    const d = this._hud || (this._hud = {}), mph = this.settings.units === 'mph';
    d.redline = v.S.redline; d.speed = v.speed * (mph ? 2.237 : 3.6); d.unit = mph ? 'MPH' : 'KM/H'; d.rpm01 = v.rpm / v.S.redline; d.gear = v.gear === -1 ? 'R' : v.gear === 0 ? 'N' : String(v.gear); d.limiter = v.limiter;
    d.throttle = v.throttle; d.brake = v.brake; d.handbrake = v.handbrake; d.steer = this.input.state.steer;
    d.angle = sc.angle; d.drifting = sc.drifting; d.grade = sc.grade; d.score = sc.score; d.chain = Math.round(sc.chain); d.mult = sc.mult; d.chainT = sc.chainT;
    d.progress = R.free ? (R.limit ? clamp(R.time / R.limit, 0, 1) : null) : clamp((v.hintS - road.sStart) / (road.sFinish - road.sStart), 0, 1);
    d.time = R.limit ? Math.max(0, R.limit - R.time) : R.time; d.best = (this.save.bests[this.mapId] || {}).score ?? null; d.targets = def.targets;
    d.offRoad = v.surf[0] !== 'road' && v.surf[1] !== 'road' && v.surf[2] !== 'road' && v.surf[3] !== 'road' && v.surf[2] !== 'kerb'; d.wrongWay = R.wrongT > 1.2; d.touch = this.isTouch && !this.remote.active;
    this.hud.update(d, dt);
  }

  // dev: save the current frame through the dev server (dev/shots/<name>.jpg)
  async shot(name, w = 1280) {
    this.renderer.render(0.016, this.time);
    const src = this.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    const r = await fetch('http://localhost:5173/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.85) }); return r.ok ? name : 'fail';
  }
}
