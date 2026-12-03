// UI mock harness: RunHUD + Menus + TouchControls against a fake `game` (Contract B), no 3D world.
//   /dev/ui.html            static (animations off, deterministic screenshots)
//   /dev/ui.html?live       animations + a looping fake run
//   /dev/ui.html?touch      pretend to be a touch device
// Drive it from the console: ui.show('title'|'main'|'runs'|'pause'|'results'|'results2'|'results3'|'settings'|'hangar'|'credits'|'connect'|'loading'|'hud')
//   ui.hudDemo(t, overrides)  ui.countdown('3')  ui.popup(text, kind)  ui.pops()  ui.split(-0.42)  ui.crash()  ui.respawn()
//   ui.toast(a, b)  ui.banner()  ui.warn('PULL UP')  ui.bg('sky'|'dark'|'')  ui.static(bool)  ui.touchMode(bool)  ui.cam('cockpit')
import '/src/ui/style.css';
import { RunHUD } from '/src/ui/runhud.js';
import { Menus } from '/src/ui/menus.js';
import { TouchControls } from '/src/ui/touch.js';

const params = new URLSearchParams(location.search);
const live = params.has('live');
if (!live) document.documentElement.classList.add('ui-static');
const bg = document.getElementById('bg');
const root = document.getElementById('ui');

const RUNS = [
  { id: 'gorge', name: 'SKYREACH GORGE', sub: 'Follow the river to the first relay', lengthKm: 15.3, par: { gold: 70, silver: 80, bronze: 94 } },
  { id: 'heights', name: 'THE HEIGHTS', sub: 'Drop from the glacier to the valley floor', lengthKm: 17.8, par: { gold: 82, silver: 93, bronze: 110 } },
  { id: 'wastes', name: 'THE WASTES', sub: 'Thread the red canyon to the fallen ark', lengthKm: 16.1, par: { gold: 76, silver: 86, bronze: 101 } },
  { id: 'quarter', name: 'THE QUARTER', sub: 'Run the canal through the sleeping megacity', lengthKm: 19.4, par: { gold: 90, silver: 102, bronze: 120 } },
  { id: 'ring', name: 'THE RING', sub: 'Dive the trench of the Vael station', lengthKm: 22.0, par: { gold: 101, silver: 115, bronze: 135 } },
];
const TIPS = ['Fly close to the walls and the water: grazing charges boost fast.', 'Perfect gates — dead centre — are worth double.'];

const input = {
  mode: 'keyboard', gyroActive: false, _askedGyro: false, touchBoost: false, touchBrake: false, state: { throttle: 0.8 }, _triggers: {},
  enableGyro: async () => false, disableGyro() {}, calibrate() {},
  setTouchStick() {}, setThrottle(v) { this.state.throttle = Math.max(0, Math.min(1, v)); }, triggerBarrelRoll() {}, triggerCamera() { game.setCamMode(game.camMode === 'chase' ? 'cockpit' : 'chase'); }, triggerPause() { game.pause(); },
};
const game = {
  state: 'boot', isTouch: params.has('touch'), camMode: 'chase', levelId: 'heights', results: null, muted: false,
  save: {
    currency: 1250, ships: { wisp: true, kestrel: true }, ship: 'wisp', modules: { thrusters: 2, boostcell: 1, gyro: 0, hull: 3, magnet: 1 }, abilities: { skimmer: true },
    runs: { gorge: { best: 68.42, medal: 'gold', score: 48250 }, heights: { best: 97.15, medal: 'bronze', score: 31900 }, wastes: { best: 118.8, medal: null, score: 12050 } },
    settings: { quality: 'auto', gyroSens: 1, invertPitch: false, assist: 0.6, mouseSens: 1, master: 0.8, music: 0.6, sfx: 0.9, camera: 'chase', fov: 80, shake: 1, twistThreshold: 1 },
  },
  audio: { play() {}, init() {}, setSong() {}, setVolumes() {} },
  input,
  remote: { available: params.has('remote'), connected: false, active: false, code: params.has('remote') ? 'KXRD' : null, kind: 'ws', info: { httpsPort: 8443, lan: [{ address: '192.168.1.24' }] }, connect() {}, padUrl() { return 'https://192.168.1.24:8443/?pad=KXRD'; } },
  player: { setShip() {} },
  get settings() { return this.save.settings; },
  runList() {
    return RUNS.map((r, i) => {
      const b = this.save.runs[r.id], prev = i > 0 ? this.save.runs[RUNS[i - 1].id] : null;
      return { ...r, locked: i > 0 && !(prev && prev.best), best: b ? { time: b.best, medal: b.medal, score: b.score } : null };
    });
  },
  nextRunId() { const i = RUNS.findIndex((r) => r.id === this.levelId); const n = RUNS[i + 1]; return n && this.save.runs[this.levelId] ? n.id : null; },
  saveSoon() {}, applySettings() { this.camMode = this.settings.camera; }, setCamMode(m) { this.camMode = m; this.settings.camera = m; },
  async startRun(id) {
    this.levelId = id; this.state = 'loading'; hud.show(false); touch.show(false); menus.hideAll();
    const run = RUNS.find((r) => r.id === id);
    for (let i = 0; i <= 4; i++) { menus.loading(true, i ? ['CARVING THE CANYON', 'GROWING FORESTS', 'FILLING THE RIVER', 'PLACING GATES'][i - 1] : 'LOADING ' + run.name, TIPS[0], i / 4); await new Promise((r) => setTimeout(r, live ? 350 : 30)); }
    menus.loading(false); this.beginRun();
  },
  restartRun() { menus.hideAll(); this.beginRun(); },
  beginRun() {
    const run = RUNS.find((r) => r.id === this.levelId) || RUNS[0];
    this.state = 'play'; T = 0; bg.className = bgName;
    hud.reset(); hud.show(true); hud.banner(run.name, run.sub);
    touch.show(this.isTouch, input.mode !== 'gyro'); ui.hudDemo(0);
    if (live) { let n = 3; const tick = () => { if (this.state !== 'play') return; hud.countdown(n > 0 ? String(n) : 'GO'); if (n-- > 0) setTimeout(tick, 1000); }; tick(); }
  },
  updateTouchVisibility() { touch.show(this.state === 'play' && this.isTouch, input.mode !== 'gyro'); },
  pause() { if (this.state !== 'play') return; this.state = 'paused'; touch.show(false); menus.showPause(); },
  resume() { menus.hideAll(); this.state = 'play'; this.updateTouchVisibility(); },
  toMainMenu() { this.state = 'menu'; hud.show(false); touch.show(false); bg.className = bgName + ' menu'; menus.showMain(); },
  halt() { this.state = 'halted'; },
};

const hud = new RunHUD(root);
const touch = new TouchControls(root, input);
const menus = new Menus(root, game);
let T = 0, bgName = '', demoOver = {};

const sampleResults = (variant = 1) => {
  const base = { id: 'heights', name: 'THE HEIGHTS', par: RUNS[1].par, gatesTotal: 44 };
  if (variant === 2) return { ...base, time: 99.87, best: 97.15, isBest: false, medal: 'bronze', score: 22140, gates: 37, crashes: 3, maxCombo: 9, nearMisses: 4, reward: 85, unlocked: null };
  if (variant === 3) return { ...base, id: 'wastes', name: 'THE WASTES', par: RUNS[2].par, time: 121.4, best: null, isBest: true, medal: null, score: 9020, gates: 29, gatesTotal: 40, crashes: 7, maxCombo: 4, nearMisses: 1, reward: 40, unlocked: 'quarter' };
  return { ...base, time: 81.33, best: 97.15, isBest: true, medal: 'gold', score: 61480, gates: 44, crashes: 0, maxCombo: 23, nearMisses: 12, reward: 640, unlocked: 'wastes' };
};

const ui = window.ui = {
  hud, menus, touch, game,
  // deterministic in-flight frame for time t (seconds). Overrides merge into the data object.
  hudDemo(t = T, over = demoOver) {
    T = t; demoOver = over || {};
    const boosting = (t % 9) > 6;
    const s01 = 0.86 + 0.1 * Math.sin(t * 0.7) + (boosting ? 0.26 : 0);
    const gates = 42, gate = Math.min(gates, Math.floor(t / 2.4));
    const ang = t * 0.6;
    const d = {
      speed: 790 * s01 + 60, speed01: s01, boost: boosting ? 1 - ((t % 9) - 6) / 3.4 : Math.min(1, 0.25 + (t % 9) / 7), boosting,
      hull: 0.8, time: t, gate, gates, progress: Math.min(1, t / 100), checkpoints: [0.2, 0.4, 0.6, 0.8],
      score: Math.floor(t * 310 / 10) * 10, combo: 1 + Math.floor((t % 28) / 2), comboT: 1 - ((t * 0.5) % 1),
      alt: 46 + 30 * Math.sin(t * 0.9), heading: (t * 13 + 250) % 360,
      target: { x: 0.34 * Math.sin(ang), y: 0.12 + 0.16 * Math.cos(ang * 1.3), behind: false, dist: 180 + 320 * (1 - ((t / 2.4) % 1)) },
      proximity: Math.max(0, Math.sin(t * 0.8)) ** 3, ceiling: 0, wrongWay: false, finished: false,
      camMode: game.camMode, touch: game.isTouch,
    };
    Object.assign(d, demoOver);
    game.state = 'play';
    menus.loading(false);
    hud.show(true);
    for (let i = 0; i < 40; i++) hud.update(d, 0.016);
    if (game.isTouch) { touch.show(true, input.mode !== 'gyro'); touch.update(input.state.throttle); }
    return d;
  },
  show(name) {
    menus.loading(false); document.querySelectorAll('.loading, body > .modal').forEach((e) => e.remove());
    const menu = name !== 'hud';
    hud.show(false); touch.show(false);
    bg.className = bgName + (menu && name !== 'pause' && !name.startsWith('results') ? ' menu' : '');
    if (name === 'title') { game.state = 'title'; menus.showTitle(); }
    else if (name === 'main') { game.state = 'menu'; menus.showMain(); }
    else if (name === 'runs') { game.state = 'menu'; menus.showMain(); menus.push(() => menus.runsPage()); }
    else if (name === 'settings') { game.state = 'menu'; menus.showMain(); menus.push(() => menus.settingsPage()); }
    else if (name === 'hangar') { game.state = 'menu'; menus.showMain(); menus.push(() => menus.hangarPage()); }
    else if (name === 'credits') { game.state = 'menu'; menus.showMain(); menus.push(() => menus.creditsPage()); }
    else if (name === 'connect') { game.state = 'menu'; menus.showMain(); menus.push(() => menus.connectPage()); }
    else if (name === 'pause') { ui.hudDemo(T || 42); hud.show(true); game.state = 'paused'; touch.show(false); menus.showPause(); }
    else if (name.startsWith('results')) { game.state = 'results'; game.results = sampleResults(+name.slice(7) || 1); game.levelId = game.results.id; menus.showResults(game.results); }
    else if (name === 'loading') { game.state = 'loading'; menus.hideAll(); menus.loading(true, 'LOADING SKYREACH GORGE', TIPS[0], 0.62); }
    else if (name === 'hud') { menus.hideAll(); ui.hudDemo(T || 42); }
    return name;
  },
  countdown: (t = '3') => hud.countdown(t),
  popup: (text = '+250', kind = 'gate') => hud.popup(text, kind),
  pops() { hud.popup('NEAR MISS +90', 'near'); hud.popup('+250', 'gate'); hud.popup('PERFECT +500', 'perfect'); },
  split: (d = -0.42) => hud.split(d),
  crash: () => hud.crash(), respawn: () => hud.respawned(),
  toast: (a = 'PHASE SHIELD', b = 'IMPACT ABSORBED', dur = 60) => hud.toast(a, b, dur),
  banner: (a = 'SKYREACH GORGE', b = 'Follow the river to the first relay') => hud.banner(a, b),
  warn: (t = 'PULL UP') => hud.setWarning(t),
  bg(name = '') { bgName = name; bg.className = name + (bg.classList.contains('menu') ? ' menu' : ''); },
  static(on = true) { document.documentElement.classList.toggle('ui-static', on); },
  touchMode(on = true, mode = 'gyro') { game.isTouch = on; input.mode = on ? mode : 'keyboard'; input.gyroActive = on && mode === 'gyro'; input._askedGyro = on; },
  cam(m = 'cockpit') { game.setCamMode(m); },
  results: sampleResults,
  // every pair of visible HUD / touch boxes that overlap — used for layout review
  overlaps() {
    const sel = ['.rh-tl', '.rh-split.on', '.rh-tc', '.rh-tr', '.rh-combo:not(.off)', '.rh-bl', '.rh-br', '.rh-warn.on span', '.rh-toast', '.rh-pop.on span', '.rh-banner.on', '.rh-count.on b', '#touch .throttle', '#touch .brake', '#touch .roll.l', '#touch .roll.r', '#touch .pause', '#touch .cam', '.rh-gz'];
    const boxes = [];
    for (const s of sel) for (const e of document.querySelectorAll(s)) { const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none') boxes.push([s, r]); }
    const out = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const [a, ra] = boxes[i], [b, rb] = boxes[j];
      if (a === '.rh-tr' && b.startsWith('.rh-combo')) continue; if (a === '.rh-tl' && b.startsWith('.rh-split')) continue; if (a === '.rh-br' && b === '.rh-gz') continue;
      const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ox > 1 && oy > 1) out.push(`${a} × ${b} (${Math.round(ox)}×${Math.round(oy)})`);
    }
    const off = boxes.filter(([, r]) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map(([s]) => s + ' off-screen');
    return out.concat(off);
  },
};

if (params.has('touch')) ui.touchMode(true, params.get('touch') || 'gyro');
ui.show(params.get('show') || 'title');
if (live) {
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (game.state === 'play' && hud.visible) {
      const prevGate = Math.floor(T / 2.4); T += dt;
      const d = ui.hudDemoLive(T, dt);
      if (Math.floor(T / 2.4) !== prevGate) { hud.popup(prevGate % 4 === 3 ? 'PERFECT +' + 200 * d.combo : '+' + 100 * d.combo, prevGate % 4 === 3 ? 'perfect' : 'gate'); if (prevGate % 8 === 7) { hud.popup('CHECKPOINT', 'checkpoint'); hud.split(Math.sin(prevGate) * 1.4); } }
    }
    requestAnimationFrame(loop);
  };
  ui.hudDemoLive = (t, dt) => {
    const boosting = (t % 9) > 6, s01 = 0.86 + 0.1 * Math.sin(t * 0.7) + (boosting ? 0.26 : 0), ang = t * 0.6;
    const d = {
      speed: 790 * s01 + 60, speed01: s01, boost: boosting ? 1 - ((t % 9) - 6) / 3.4 : Math.min(1, 0.25 + (t % 9) / 7), boosting, hull: 0.8, time: t,
      gate: Math.min(42, Math.floor(t / 2.4)), gates: 42, progress: Math.min(1, t / 100), checkpoints: [0.2, 0.4, 0.6, 0.8], score: Math.floor(t * 31) * 10,
      combo: 1 + Math.floor((t % 28) / 2), comboT: 1 - ((t * 0.5) % 1), alt: 46 + 30 * Math.sin(t * 0.9), heading: (t * 13 + 250) % 360,
      target: { x: 1.3 * Math.sin(ang), y: 0.12 + 0.16 * Math.cos(ang * 1.3), behind: false, dist: 180 + 320 * (1 - ((t / 2.4) % 1)) },
      proximity: Math.max(0, Math.sin(t * 0.8)) ** 3, ceiling: 0, wrongWay: false, camMode: game.camMode, touch: game.isTouch,
    };
    hud.update(d, dt); if (game.isTouch) touch.update(input.state.throttle);
    return d;
  };
  requestAnimationFrame(loop);
}
