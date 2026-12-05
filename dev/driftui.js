// DRIFT WORLD — UI mock harness: DriftHUD + Menus + TouchDrive + the phone controller page against a fake `game`
// (contract in docs/archive/DRIFT_ARCH.md), no 3D world.
//   /dev/driftui.html            static (animations off → deterministic)
//   /dev/driftui.html?live       animations on + a looping fake run on the HUD
//   /dev/driftui.html?touch      pretend to be a touch device        ?remote  phone link available
// Console API (window.ui):
//   ui.show(name)                 one of ui.screens()   e.g. 'title' 'main' 'garage' 'garageHyper' 'maps' 'pause' 'results' 'hud' 'touch' 'pad'
//   ui.hudDemo(t, overrides)      deterministic single-call HUD frame
//   ui.popups() ui.countdown('3') ui.banner() ui.toast() ui.warn('WRONG WAY')
//   ui.pad() / ui.pad('connect')  controller page with a fake link; ui.padCtl.setTilt(deg)
//   ?noart                        pretend no optional art exists (pure-CSS look); default = whatever is in public/drift/art/
//   round 2 screens: coach1 coach2 coach4 coachDone coachTouch hint hudKeys hudLaps hudCorner garageCompare garagePhoto mapsLoop resultsLaps
//                    touchLefty padSetup padLefty padCaps   (the harness keeps the UI store in memory: nothing reaches the game's storage)
//   ui.fakeArt(true)              swap in generated placeholder art for every file — tests the art path without the real files
//   ui.font('fallback')           force the non-Apple display-font fallback
//   await ui.snap(name, w, h)     rasterise the UI at w×h (SVG foreignObject) → dev/shots/<name>.jpg
//   await ui.snapAll(['title', …], [[1280, 720], [812, 375]])
//   ui.check()                    numeric layout audit of the live DOM (text outside the viewport / clipped / overlapping)
import '/src/drift/ui/style.css';
import { DriftHUD } from '/src/drift/ui/hud.js';
import { Menus } from '/src/drift/ui/menus.js';
import { TouchDrive } from '/src/drift/ui/touch.js';
import { startPad } from '/src/drift/pad.js';
import { setArtOverride, artSettled } from '/src/drift/ui/pedals.js';
import { store } from '/src/drift/ui/store.js';

store.memory();   // the harness shares an origin with the real game: never write mock data to its storage
const params = new URLSearchParams(location.search);
const live = params.has('live');
if (!live) document.documentElement.classList.add('ui-static');
const bg = document.getElementById('bg');
const root = document.getElementById('ui');

// ------------------------------------------------------------------------------------------------ fake game
const CARS = [
  { id: 'kite', name: 'Kaido Kite TR', class: 'sedan', resembles: '', blurb: 'Big torque everywhere and long slides on the throttle. Heavy nose, forgiving once it is sideways.', drivetrain: 'RWD', stats: { speed: 4.6, accel: 4.9, control: 8.4, drift: 7.2, braking: 7.6 }, real: { hp: 276, kg: 1480, topKmh: 232, zeroTo100: 5.8 }, paints: ['#7ea6d4', '#6c7278', '#0a0b0d', '#eceeec', '#b01219', '#1b3c88'] },
  { id: 'brawler', name: 'Harlan Brawler GT', class: 'muscle', resembles: '', blurb: 'Big torque everywhere and long slides on the throttle. Heavy nose, forgiving once it is sideways.', drivetrain: 'RWD', stats: { speed: 6.3, accel: 6.6, control: 6.1, drift: 8.6, braking: 6.2 }, real: { hp: 500, kg: 1790, topKmh: 284, zeroTo100: 4.4 }, paints: ['#22344f', '#b8141a', '#1b76d0', '#0a0b0d', '#eceeed', '#1e4a30'] },
  { id: 'sledge', name: "Dixon Sledge '70", class: 'classic', resembles: '', blurb: 'Big torque everywhere and long slides on the throttle. Heavy nose, forgiving once it is sideways.', drivetrain: 'RWD', stats: { speed: 5.6, accel: 6.1, control: 4.3, drift: 9.4, braking: 4.8 }, real: { hp: 450, kg: 1750, topKmh: 262, zeroTo100: 4.9 }, paints: ['#8a1620', '#17305c', '#08090a', '#1f3d2b', '#e9b616', '#a9adb0'] },
  { id: 'sturm', name: 'Kessler Sturm RS', class: 'sports', resembles: '', blurb: 'Big torque everywhere and long slides on the throttle. Heavy nose, forgiving once it is sideways.', drivetrain: 'RWD', stats: { speed: 6.9, accel: 7.8, control: 7.9, drift: 6.8, braking: 9.1 }, real: { hp: 518, kg: 1450, topKmh: 296, zeroTo100: 3.4 }, paints: ['#c2141b', '#a4a8ac', '#1c6cc0', '#2c8a3c', '#f0c20c', '#e8e8e3'] },
  { id: 'skoll', name: 'Valdr Skoll', class: 'hyper', resembles: '', blurb: 'Big torque everywhere and long slides on the throttle. Heavy nose, forgiving once it is sideways.', drivetrain: 'RWD', stats: { speed: 10, accel: 10, control: 2.4, drift: 10, braking: 8.8 }, real: { hp: 1600, kg: 1420, topKmh: 480, zeroTo100: 2.5 }, paints: ['#d9600f', '#e9ebee', '#2b2e33', '#0e3a7a', '#8c0f1c', '#b9bec4'] },
  { id: 'ronin', name: 'Hoshi Ronin 86', class: 'coupe', resembles: '', blurb: 'Big torque everywhere and long slides on the throttle. Heavy nose, forgiving once it is sideways.', drivetrain: 'RWD', stats: { speed: 3.6, accel: 3.8, control: 9.2, drift: 8.1, braking: 7.9 }, real: { hp: 128, kg: 940, topKmh: 196, zeroTo100: 8.3 }, paints: ['#f2f2ee', '#0a0b0d', '#c2141b', '#1c6cc0', '#f0c20c', '#2c8a3c', '#6c7278', '#ff7a1a'] },
];
for (const c of CARS) c.paintInfo = c.paints.map((hex, i) => ({ hex, name: ['Race Red', 'Shadow Black', 'Circuit Blue', 'Pearl White', 'Forest Green', 'Gunmetal', 'Signal Orange', 'Bare Silver'][i % 8], finish: ['solid', 'metallic', 'pearl', 'candy'][i % 4] }));
const MAPS = [
  { id: 'lot', name: 'THE LOT', sub: 'Open practice pad under the neon skyline', difficulty: 'PRACTICE', lengthKm: 0.9, corners: 6, targets: { bronze: 15000, silver: 40000, gold: 90000 } },
  { id: 'valley', name: 'SKYREACH VALLEY', sub: 'Wide, flowing sweepers along the river', difficulty: 'EASY', lengthKm: 3.42, corners: 14, targets: { bronze: 30000, silver: 70000, gold: 130000 } },
  { id: 'heights', name: 'THE HEIGHTS', sub: 'Alpine descent with real hairpins', difficulty: 'MEDIUM', lengthKm: 4.18, corners: 22, targets: { bronze: 35000, silver: 80000, gold: 150000 } },
  { id: 'redrock', name: 'RED ROCK', sub: 'Tight, blind and lined with concrete', difficulty: 'HARD', lengthKm: 4.76, corners: 27, targets: { bronze: 40000, silver: 90000, gold: 170000 } },
  { id: 'ring', name: 'THE RING', sub: 'A trench with steel on both sides and no runoff', difficulty: 'EXTREME', lengthKm: 5.31, corners: 31, targets: { bronze: 45000, silver: 100000, gold: 190000 } },
];
const log = [];
const note = (...a) => { log.push(a.join(' ')); if (log.length > 60) log.shift(); };
const input = {
  mode: params.has('touch') ? 'touch' : 'keys', gyroActive: false, gyroOK: false, trig: {},
  touch: { steer: 0, throttle: 0, brake: 0, handbrake: false, active: false },
  async enableGyro() { note('enableGyro'); if (this.gyroOK) { this.mode = 'gyro'; this.gyroActive = true; } return this.gyroOK; },
  disableGyro() { this.gyroActive = false; if (this.mode === 'gyro') this.mode = 'touch'; },
  calibrate() { note('calibrate'); },
  trigger(n) { note('trigger', n); if (n === 'pause') game.pause(); },
};
const game = {
  state: 'boot', isTouch: params.has('touch'), results: null,
  save: {
    car: 'brawler', paint: '#b8141a', map: 'valley',
    bests: { lot: { score: 96400, stars: 3, time: 120 }, valley: { score: 74250, stars: 2, time: 131.4 }, heights: { score: 31900, stars: 0, time: 168.2 } },
    settings: { quality: 'auto', transmission: 'auto', steerAssist: 0.5, camera: 'chase', units: 'kmh', master: 0.8, engine: 0.8, tires: 0.7, sfx: 0.9, gyroSens: 1, shake: 0.6, smoke: 'high' },
  },
  get settings() { return this.save.settings; },
  audio: { play(n) { note('sfx', n); }, init() {}, setVolumes(v) { note('vol', JSON.stringify(v)); } },
  input,
  remote: {
    available: params.has('remote'), kind: 'ws', code: params.has('remote') ? 'KXRD' : null, connected: false, active: false, info: { httpsPort: 8443, lan: [{ address: '192.168.1.24' }] },
    _l: new Set(), on(fn) { this._l.add(fn); return () => this._l.delete(fn); }, emit(e) { for (const f of this._l) f(e, this); },
    connect() { note('remote.connect'); }, padUrl() { return this.code ? `https://192.168.1.24:8443/?pad=${this.code}` : null; },
  },
  cars() { return CARS; },
  maps() { const list = MAPS.map((m) => ({ ...m, best: this.save.bests[m.id] || null })); if (this.extraMaps) list.push({ id: 'oval', name: 'HARBOR LOOP', sub: 'A looping circuit around the docks', difficulty: 'MEDIUM', lengthKm: 1.6, corners: 8, loop: true, laps: 3, best: null, targets: { bronze: 20000, silver: 45000, gold: 80000 } }, { id: 'pass', name: 'CLOUD PASS', sub: 'Long downhill with a view', difficulty: 'HARD', lengthKm: 6.2, corners: 34, best: null, targets: { bronze: 30000, silver: 60000, gold: 110000 } }); return list; },
  credits() { return CARS.map((c) => `${c.name}: Southline library — model by the Southline team, CC-BY 4.0 conversion and rigging`).concat(['Road, kerb and rock textures: Southline library (ambientCG CC0 sources)', 'Skies — rendered for the flight game in this repo']); },
  selectCar(id) { note('selectCar', id); this.save.car = id; this.save.paint = null; },
  setPaint(hex) { note('setPaint', hex); this.save.paint = hex; },
  showroom(on) { note('showroom', on); bg.classList.toggle('showroom', !!on); },
  async start(id) {
    note('start', id);
    this.save.map = id; this.state = 'loading'; hud.show(false); touch.show(false); menus.hideAll();
    const steps = ['LOADING ' + MAPS.find((m) => m.id === id).name, 'LAYING ASPHALT', 'PLANTING THE SCENERY', 'WARMING THE TYRES'];
    for (let i = 0; i < steps.length; i++) { menus.loading(true, steps[i], '', i / (steps.length - 1)); await new Promise((r) => (live ? setTimeout(r, 450) : r())); }
    menus.loading(false); killLoading(); this.begin();
  },
  begin() { this.state = 'play'; bgc(''); ui.hudDemo(0, { score: 0, chain: 0, mult: 1, drifting: false, grade: '', angle: 0, time: 0, progress: 0 }); hud.banner(this.mapName(), 'DRIFT TO SCORE'); this.updateTouch(); },
  mapName() { const m = MAPS.find((x) => x.id === this.save.map); return m ? m.name : ''; },
  updateTouch() { const on = this.state === 'play' && this.isTouch; touch.show(on, { gyro: input.mode === 'gyro' }); touch.setManual(this.settings.transmission === 'manual'); },
  restart() { note('restart'); menus.hideAll(); this.begin(); },
  pause() { if (this.state !== 'play') return; note('pause'); this.state = 'paused'; touch.show(false); menus.showPause(); },
  resume() { note('resume'); menus.hideAll(); this.state = 'play'; this.updateTouch(); },
  toMenu() { note('toMenu'); this.state = 'menu'; hud.show(false); touch.show(false); bgc('menu'); menus.showMain(); },
  applySettings() { note('applySettings'); touch.setManual(this.settings.transmission === 'manual'); },
  saveSoon() {},
  halt() { note('halt'); this.state = 'halted'; hud.show(false); touch.show(false); },
};

// ?noart: pretend no optional art exists (the pure-CSS look); otherwise whatever is in public/drift/art/ is used
if (params.has('noart')) setArtOverride(() => null);
// a made-up course for the minimap and the corner call (same shape of data as level.track / level.road)
const fakeTrack = (() => {
  const ds = 8, n = 300, px = [], pz = [], head = [];
  let x = 0, z = 0, hd = 0;
  for (let i = 0; i < n; i++) { const t = i / n; hd += (Math.sin(t * 17) * 0.055 + (t > 0.3 && t < 0.38 ? 0.2 : 0) - (t > 0.62 && t < 0.7 ? 0.21 : 0)); px.push(x); pz.push(z); head.push(hd); x += Math.sin(hd) * ds; z += Math.cos(hd) * ds; }
  const at = (a, sv) => { const f = Math.min(n - 1.001, Math.max(0, sv / ds)), i = Math.floor(f); return a[i] + (a[i + 1] - a[i]) * (f - i); };
  return { ds, n, x: (sv) => at(px, sv), z: (sv) => at(pz, sv), heading: (sv) => at(head, sv) };
})();
const fakeRoad = { sStart: 40, sFinish: 2300, corners: [{ i0: 86, sApex: 760, dir: 'L', radius: 13, angle: 2.6 }, { i0: 140, sApex: 1180, dir: 'R', radius: 44, angle: 0.9 }, { i0: 182, sApex: 1560, dir: 'R', radius: 14, angle: 2.7 }, { i0: 240, sApex: 1980, dir: 'L', radius: 90, angle: 0.5 }] };
const hud = new DriftHUD(root);
const touch = new TouchDrive(root, input);
game.hud = hud; game.carList = CARS; game.mapId = 'valley';
game.level = { track: fakeTrack, road: fakeRoad }; game.veh = { x: 0, z: 0, hintS: 0 }; game.run = { free: false, limit: 0, time: 0 };
const menus = new Menus(root, game);
let padCtl = null;

const bgc = (cls) => { bg.className = cls || ''; };
const killLoading = () => { root.querySelectorAll('.fm-loading').forEach((e) => e.remove()); menus.loadingEl = null; };
const clear = () => {
  if (padCtl) { padCtl.dispose(); padCtl = null; ui.padCtl = null; }
  hud.show(false); hud.reset(); touch.show(false); menus.hideAll(); menus.loading(false); killLoading();
  game.isTouch = params.has('touch'); input.mode = game.isTouch ? 'touch' : 'keys'; input.gyroActive = false;
  game.remote.available = params.has('remote'); game.remote.code = game.remote.available ? 'KXRD' : null; game.remote.connected = false;
  game.save.car = 'brawler'; game.save.paint = '#b8141a'; game.save.map = 'valley'; delete game.settings.touchSteer; delete game.settings.touchLayout; game.settings.units = 'kmh'; game.settings.transmission = 'auto';
  input.settings = game.settings; delete game.settings.hudHints; game.extraMaps = false;
  store.set('coachDone', true); store.set('carBests', { valley: { brawler: { score: 61200, stars: 2 }, kite: { score: 74250, stars: 2 }, skoll: { score: 18900, stars: 0 } }, lot: { brawler: { score: 96400, stars: 3 } }, heights: { sturm: { score: 31900, stars: 0 } } });
};
const RES = { map: 'valley', mapName: 'SKYREACH VALLEY', car: 'brawler', score: 138450, best: 74250, isBest: true, stars: 3, targets: MAPS[1].targets, time: 127.36, longestChain: 41250, bestAngle: 63.4, topSpeedKmh: 171.2, hits: 0, drifts: 23 };

const SCREENS = {
  title() { bgc('menu'); game.state = 'title'; menus.showTitle(); },
  main() { bgc('menu'); game.state = 'menu'; menus.showMain(); },
  mainConnected() { bgc('menu'); game.state = 'menu'; game.remote.available = true; game.remote.code = 'KXRD'; game.remote.connected = true; menus.showMain(); },
  garage() { bgc('menu'); game.state = 'menu'; menus.showMain(); menus.push(() => menus.garagePage()); },
  garageHyper() { bgc('menu'); game.state = 'menu'; game.save.car = 'skoll'; game.save.paint = null; menus.showMain(); menus.push(() => menus.garagePage()); },
  garageLong() { bgc('menu'); game.state = 'menu'; game.save.car = 'kite'; game.save.paint = '#eceeec'; game.settings.units = 'mph'; menus.showMain(); menus.push(() => menus.garagePage()); },
  maps() { bgc('menu'); game.state = 'menu'; menus.showMain(); menus.push(() => menus.mapsPage()); },
  settings() { bgc('menu'); game.state = 'menu'; menus.showMain(); menus.push(() => menus.settingsPage()); },
  settingsTouch() { bgc('menu'); game.state = 'menu'; game.isTouch = true; input.mode = 'touch'; menus.showMain(); menus.push(() => menus.settingsPage()); },
  controls() { bgc('menu'); game.state = 'menu'; menus.showMain(); menus.push(() => menus.controlsPage()); },
  credits() { bgc('menu'); game.state = 'menu'; menus.showMain(); menus.push(() => menus.creditsPage()); },
  connect() { bgc('menu'); game.state = 'menu'; game.remote.available = true; game.remote.code = 'KXRD'; menus.showMain(); menus.push(() => menus.connectPage()); },
  connectOff() { bgc('menu'); game.state = 'menu'; game.remote.available = false; menus.showMain(); menus.push(() => menus.connectPage()); },
  pause() { bgc(''); ui.hudDemo(3); game.state = 'paused'; menus.showPause(); },
  pauseTouch() { bgc(''); game.isTouch = true; input.mode = 'touch'; ui.hudDemo(3, { touch: true }); game.state = 'paused'; menus.showPause(); },
  results() { bgc(''); game.state = 'results'; game.results = { ...RES }; menus.showResults(game.results); },
  resultsSilver() { bgc(''); game.state = 'results'; game.results = { ...RES, score: 82300, isBest: true, stars: 2, hits: 3, map: 'heights', mapName: 'THE HEIGHTS', targets: MAPS[2].targets, best: 31900 }; menus.showResults(game.results); },
  resultsNone() { bgc('night'); game.state = 'results'; game.results = { ...RES, map: 'ring', mapName: 'THE RING', targets: MAPS[4].targets, score: 21850, best: null, isBest: false, stars: 0, hits: 7, longestChain: 6400, bestAngle: 41, drifts: 9, time: 203.9 }; menus.showResults(game.results); },
  loading() { bgc('menu'); game.state = 'loading'; game.save.map = 'heights'; menus.loading(true, 'PLANTING THE SCENERY', '', 0.62); },
  loadingBoot() { bgc('menu'); game.state = 'boot'; game.save.map = null; menus.loading(true, 'STARTING ENGINES', 'Angle scores, speed multiplies.', 0); },
  hud() { bgc(''); game.state = 'play'; ui.hudDemo(3); },
  hudIdle() { bgc('snow'); game.state = 'play'; ui.hudDemo(1, { drifting: false, chain: 0, mult: 1, grade: '', angle: -2, score: 0, best: null, progress: null, gear: '2', rpm01: 0.42, speed: 61, throttle: 0.4, steer: 0.1, time: 12.4 }); },
  hudInsane() { bgc('night'); game.state = 'play'; ui.hudDemo(5, { grade: 'INSANE', angle: -71, mult: 8, chain: 187650, score: 1204500, rpm01: 1, limiter: true, gear: '2', handbrake: 1, steer: 1, chainT: 0.18, unit: 'MPH', speed: 212, redline: 9000, progress: 0.93, time: 599.99, best: 1190000 }); ui.popups(); },
  hudPops() { bgc(''); game.state = 'play'; ui.hudDemo(3); ui.popups(); },
  hudCount() { bgc(''); game.state = 'play'; ui.hudDemo(0, { drifting: false, chain: 0, mult: 1, grade: '', angle: 0, score: 0, speed: 0, rpm01: 0.3, gear: 'N', throttle: 0.5, time: 0, progress: 0 }); hud.countdown('3'); },
  hudBanner() { bgc(''); game.state = 'play'; ui.hudDemo(0, { drifting: false, chain: 0, mult: 1, grade: '', angle: 0, score: 0, speed: 0, rpm01: 0.12, gear: 'N', time: 0, progress: 0 }); hud.banner('SKYREACH VALLEY', 'DRIFT TO SCORE'); hud.toast('PHONE CONNECTED', 'TILT TO STEER'); },
  hudWarn() { bgc(''); game.state = 'play'; ui.hudDemo(3, { wrongWay: true }); hud.toast('RUN COMPLETE', '138,450 PTS'); },
  touch() { bgc(''); game.isTouch = true; input.mode = 'touch'; game.state = 'play'; game.settings.transmission = 'manual'; ui.hudDemo(3, { touch: true }); game.updateTouch(); touch.gas.set(0.8); touch.hb.el.classList.add('on'); ui.popups(); },
  touchGyro() { bgc('night'); game.isTouch = true; input.mode = 'gyro'; game.state = 'play'; ui.hudDemo(3, { touch: true, offRoad: true }); game.updateTouch(); touch.brake.set(0.55); },
  preflight() { bgc('menu'); game.isTouch = true; input.mode = 'touch'; game.state = 'menu'; menus.showMain(); menus.push(() => menus.mapsPage()); menus.launch('valley'); },
  controllerModal() { bgc('menu'); game.isTouch = true; game.state = 'menu'; menus.showMain(); menus.controllerModeModal(); },
  coach1() { bgc('night'); game.state = 'play'; ui.hudDemo(1, { drifting: false, chain: 0, mult: 1, grade: '', angle: 2, score: 0, best: null, progress: null, speed: 34, gear: '2', rpm01: 0.5 }); hud.coach.start(); hud.update(ui.lastHud, 0.016); },
  coach2() { SCREENS.coach1(); hud.coach.go(1, ui.lastHud); hud.coach.sub('Turn, then pull the handbrake for half a second.'); },
  coach4() { bgc('night'); game.state = 'play'; ui.hudDemo(3, { progress: null, mult: 1, best: null }); hud.coach.start(); hud.coach.go(3, ui.lastHud); hud.coach.bar(0.6); },
  coachDone() { SCREENS.coach4(); hud.coach.finish(true); },
  coachTouch() { bgc('night'); game.isTouch = true; input.mode = 'touch'; game.state = 'play'; ui.hudDemo(3, { touch: true, progress: null, mult: 1 }); game.updateTouch(); hud.coach.start(); hud.coach.go(2, ui.lastHud); hud.coach.bar(0.4); },
  hudKeys() { bgc(''); game.state = 'play'; game.settings.hudHints = 'on'; ui.hudDemo(3, { progress: 0.3, handbrake: 1 }); },
  hudLaps() { bgc(''); game.state = 'play'; game.settings.hudHints = 'on'; ui.hudDemo(3, { progress: 0.62, lap: 1, laps: 3, lapScore: 9100 }); hud.update({ ...ui.lastHud, lap: 2, lapScore: 0 }, 0.016); },
  mapsLoop() { bgc('menu'); game.state = 'menu'; game.extraMaps = true; menus.showMain(); menus.push(() => menus.mapsPage()); },
  resultsLaps() { bgc(''); game.state = 'results'; game.results = { ...RES, map: 'oval', mapName: 'HARBOR LOOP', laps: [{ score: 31200, time: 41.2 }, { score: 58900, time: 39.8 }, { score: 48350, time: 40.9 }] }; menus.showResults(game.results); },
  padCaps() { ui.pad(); ui.padCtl.feed({ t: 'hud', spd: 96, gear: 3, rpm01: 0.99, score: 12500, mult: 4, slip: 0.7, ang: -41, drift: 1, grade: 'GREAT', man: 0, cap: 'ck,trans' }); },
  garageFromPause() { bgc('menu'); game.state = 'menu'; menus.showMain(); menus.push(() => menus.mapsPage()); menus.push(() => menus.garagePage({ drive: { label: 'DRIVE SKYREACH VALLEY', fn() {} } })); },
  hudBoost() { bgc('night'); game.state = 'play'; ui.hudDemo(5, { grade: 'INSANE', angle: -58, mult: 8, chain: 187650, score: 1204500, rpm01: 0.99, limiter: true, gear: '2', handbrake: 1, brake: 0.4, steer: 1, chainT: 0.18, speed: 142, redline: 9000, progress: 0.93, boost: 0.86 }); },
  hudCorner() { bgc(''); game.state = 'play'; ui.hudDemo(3, { progress: 0.3 }); },
  garagePhoto() { SCREENS.garage(); menus.pageAlt(); },
  garageCompare() { bgc('menu'); game.state = 'menu'; menus.showMain(); menus.push(() => menus.garagePage()); menus.pageKey(1, 0, true); menus.pageKey(1, 0, true); menus.pageKey(1, 0, true); },
  touchLefty() { bgc(''); game.isTouch = true; input.mode = 'touch'; game.state = 'play'; game.settings.transmission = 'manual'; game.settings.touchLayout = 'left'; ui.hudDemo(3, { touch: true }); game.updateTouch(); },
  padSetup() { ui.pad(); ui.padCtl.openSetup(true); },
  padLefty() { ui.pad(); ui.padCtl.prefs.lefty = true; ui.padCtl.openSetup(true); ui.padCtl.openSetup(false); ui.padCtl.feed({ t: 'hud', spd: 96, gear: 3, rpm01: 0.8, score: 12500, mult: 4, slip: 0.7, ang: -41, drift: 1, grade: 'GREAT' }); },
  pad() { ui.pad(); },
  padDrag() { ui.pad('drag'); },
  padConnect() { ui.pad('connect'); },
};

// ------------------------------------------------------------------------------------------------ fake art
const FAKE = {};
function makeFakeArt() {
  if (FAKE.done) return; FAKE.done = true;
  const cv = (w, hh, fn, type = 'image/png') => { const c = document.createElement('canvas'); c.width = w; c.height = hh; fn(c.getContext('2d'), w, hh); return c.toDataURL(type, 0.85); };
  const label = (x, w, hh, t, col = '#fff', size = 40) => { x.fillStyle = col; x.font = `italic 900 ${size}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, hh / 2); };
  FAKE['logo.png'] = cv(900, 300, (x, w, hh) => { x.transform(1, 0, -0.2, 1, 40, 0); label(x, w, hh, 'DRIFT WORLD', '#ffe14a', 120); x.strokeStyle = '#fff'; x.lineWidth = 4; x.strokeText('DRIFT WORLD', w / 2, hh / 2); });
  FAKE['title.jpg'] = cv(1280, 720, (x, w, hh) => { const g = x.createLinearGradient(0, 0, w, hh); g.addColorStop(0, '#0c3b46'); g.addColorStop(1, '#d9601a'); x.fillStyle = g; x.fillRect(0, 0, w, hh); x.fillStyle = 'rgba(255,255,255,0.25)'; for (let i = 0; i < 9; i++) x.fillRect(700 + i * 60, 0, 22, hh); label(x, w * 1.5, hh, 'title.jpg', 'rgba(255,255,255,0.7)', 60); }, 'image/jpeg');
  for (const m of MAPS) FAKE[`load_${m.id}.jpg`] = cv(800, 450, (x, w, hh) => { const g = x.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, '#1e5a2a'); g.addColorStop(1, '#0a1d36'); x.fillStyle = g; x.fillRect(0, 0, w, hh); x.strokeStyle = '#ffe14a'; x.lineWidth = 14; x.strokeRect(20, 20, w - 40, hh - 40); label(x, w, hh, `load_${m.id}.jpg`, '#ffe14a', 54); }, 'image/jpeg');
  for (const [k, c] of [['bronze', '#c9712c'], ['silver', '#bcc6d0'], ['gold', '#f2bf2a']]) FAKE[`medal_${k}.png`] = cv(300, 300, (x, w, hh) => { x.fillStyle = c; x.beginPath(); x.moveTo(150, 10); for (let i = 1; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 110 : 140; x.lineTo(150 + Math.sin(a) * r, 150 - Math.cos(a) * r); } x.fill(); label(x, w, hh, 'PNG', '#111', 50); });
  FAKE['wheel.png'] = cv(400, 400, (x) => { x.strokeStyle = '#2f8f5a'; x.lineWidth = 44; x.beginPath(); x.arc(200, 200, 170, 0, 7); x.stroke(); x.fillStyle = '#2f8f5a'; x.fillRect(30, 180, 340, 44); x.fillRect(178, 200, 44, 170); x.fillStyle = '#ffe14a'; x.fillRect(186, 6, 28, 48); });
  const pedal = (c, t) => cv(200, 440, (x, w, hh) => { x.fillStyle = c; x.beginPath(); x.roundRect(20, 10, 160, 420, 40); x.fill(); x.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 8; i++) x.fillRect(46, 50 + i * 44, 108, 16); label(x, w, hh * 1.8, t, '#fff', 30); });
  FAKE['pedal_gas.png'] = pedal('#2f6fbf', 'PNG'); FAKE['pedal_brake.png'] = pedal('#7a4fbf', 'PNG');
  FAKE['handbrake.png'] = cv(220, 400, (x, w, hh) => { x.fillStyle = '#2f8f8f'; x.beginPath(); x.roundRect(80, 20, 60, 330, 30); x.fill(); x.fillRect(30, 340, 160, 50); label(x, w, hh, 'PNG', '#fff', 26); });
  FAKE['btn.png'] = cv(400, 80, (x, w, hh) => { x.fillStyle = '#243042'; x.fillRect(0, 0, w, hh); x.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = -hh; i < w; i += 14) { x.beginPath(); x.moveTo(i, hh); x.lineTo(i + hh, 0); x.lineTo(i + hh + 5, 0); x.lineTo(i + 5, hh); x.fill(); } });
}

// ------------------------------------------------------------------------------------------------ snapshot (DOM → SVG foreignObject → canvas → /__shot)
const blobToData = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
const urlCache = new Map();
async function toData(url) {
  if (url.startsWith('data:')) return url;
  let d = urlCache.get(url);
  if (!d) { d = await blobToData(await (await fetch(url)).blob()); urlCache.set(url, d); }
  return d;
}
// wait for optional-art probes (and the <img> elements they insert) so a snapshot never catches a half-dressed screen
async function settle() {
  for (let i = 0; i < 3; i++) { await artSettled(); await Promise.resolve(); }
  await Promise.all([...root.querySelectorAll('img')].map((im) => (im.complete ? 0 : im.decode().catch(() => 0))));
}
async function collectCss() {
  let out = '';
  const walk = async (sheet) => {
    let rules; try { rules = sheet.cssRules; } catch (e) { return; }
    for (const r of rules) {
      if (r instanceof CSSImportRule) { if (r.styleSheet) await walk(r.styleSheet); continue; }
      if (r instanceof CSSFontFaceRule) {
        const m = /url\(["']?([^"')]+\.woff2[^"')]*)["']?\)/.exec(r.style.getPropertyValue('src'));
        if (!m) continue;
        try {
          const data = await toData(new URL(m[1], sheet.href || location.href).href);
          const ur = r.style.getPropertyValue('unicode-range');
          out += `@font-face{font-family:${r.style.getPropertyValue('font-family')};font-style:${r.style.getPropertyValue('font-style') || 'normal'};font-weight:${r.style.getPropertyValue('font-weight') || 400};src:url(${data}) format("woff2");${ur ? `unicode-range:${ur};` : ''}}\n`;
        } catch (e) { /* font not reachable: the snapshot falls back to a system face */ }
        continue;
      }
      out += r.cssText + '\n';
    }
  };
  for (const s of document.styleSheets) await walk(s);
  return out;
}
async function inlineUrls(str) {
  const urls = [...str.matchAll(/url\((["']?)([^"')]+)\1\)/g)].map((m) => m[2]).filter((u) => !u.startsWith('data:'));
  for (const u of new Set(urls)) { try { str = str.split(u).join(await toData(new URL(u, location.href).href)); } catch (e) { /* leave it */ } }
  return str;
}
async function domClone(el) {
  const c = el.cloneNode(true);
  const oc = el.querySelectorAll('canvas'), cc = c.querySelectorAll('canvas');
  cc.forEach((cv, i) => { const img = document.createElement('img'); try { img.src = oc[i].toDataURL(); } catch (e) { /* tainted */ } img.className = cv.className; img.style.cssText = cv.style.cssText; cv.replaceWith(img); });
  const oi = el.querySelectorAll('input'), ci = c.querySelectorAll('input');
  ci.forEach((inp, i) => inp.setAttribute('value', oi[i].value));
  for (const img of c.querySelectorAll('img')) { const s = img.getAttribute('src'); if (s && !s.startsWith('data:')) { try { img.setAttribute('src', await toData(new URL(s, location.href).href)); } catch (e) { /* leave it */ } } }
  for (const e of [c, ...c.querySelectorAll('[style]')]) { const s = e.getAttribute && e.getAttribute('style'); if (s && s.includes('url(')) e.setAttribute('style', await inlineUrls(s)); }
  return c;
}
async function snap(name = 'driftui', w = 1280, hh = 720, scale) {
  await settle();
  scale = scale || (w < 1000 ? 2 : 1);
  const css = (await collectCss())
    + '\n*,*::before,*::after{animation:none !important;transition:none !important;}'
    + '\n#ui,#bg,.pd-root{position:absolute !important;}';
  const wrap = document.createElement('div');
  wrap.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  wrap.setAttribute('style', `position:relative;width:${w}px;height:${hh}px;overflow:hidden;background:#000;`);
  wrap.appendChild(await domClone(bg)); wrap.appendChild(await domClone(root));
  const xml = new XMLSerializer().serializeToString(wrap);
  const rootStyle = (document.documentElement.getAttribute('style') || '').replace(/"/g, "'");   // e.g. ui.font('fallback')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}" style="${rootStyle}"><style><![CDATA[${css.replace(/]]>/g, '')}]]></style><foreignObject x="0" y="0" width="${w}" height="${hh}">${xml}</foreignObject></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement('canvas'); c.width = w * scale; c.height = hh * scale;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, c.width, c.height);
  await new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = r; ch.port2.postMessage(0); });   // let embedded fonts settle
  x.clearRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  const r = await fetch('/__shot?name=' + encodeURIComponent(name), { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) });
  return r.ok ? `dev/shots/${name}.jpg` : 'failed ' + r.status;
}
async function snapAll(names = Object.keys(SCREENS), sizes = [[1280, 720], [812, 375]]) {
  const out = [];
  for (const n of names) {
    ui.show(n);
    await new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = r; ch.port2.postMessage(0); });
    await Promise.resolve();
    for (const [w, hh] of sizes) out.push(await snap(`dw_${n}_${w}`, w, hh));
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ numeric layout audit (live DOM)
const inScroller = (el) => { for (let a = el; a && a !== root; a = a.parentElement) { const s = getComputedStyle(a); if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && a.scrollHeight > a.clientHeight + 1) return true; if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && a.scrollWidth > a.clientWidth + 1) return true; } return false; };
function check(minOverlap = 9) {
  const vw = innerWidth, vh = innerHeight, out = [], texts = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    const el = n.parentElement;
    if (!el || !el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const id = `${el.className || el.tagName}"${n.nodeValue.trim().slice(0, 22)}"`;
    // clipped by a non-scrolling ancestor?
    let clip = null, scrolls = false;
    for (let a = el; a && a !== root.parentElement; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.display === 'none') { clip = 'hidden'; break; }
      const ox = s.overflowX, oy = s.overflowY;
      if (ox === 'visible' && oy === 'visible') continue;
      const q = a.getBoundingClientRect();
      const offX = r.left < q.left - 1.5 || r.right > q.right + 1.5, offY = r.top < q.top - 1.5 || r.bottom > q.bottom + 1.5;
      if ((offX && (ox === 'auto' || ox === 'scroll')) || (offY && (oy === 'auto' || oy === 'scroll'))) { scrolls = true; continue; }
      if ((offX && ox !== 'visible') || (offY && oy !== 'visible')) { clip = `${a.className || a.tagName}`; break; }
    }
    if (clip === 'hidden') continue;
    if (clip && inScroller(el)) clip = null;
    if (clip) out.push(`CLIPPED by .${clip}: ${id}`);
    else if (!scrolls && (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1)) out.push(`OFFSCREEN (${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}): ${id}`);
    if (el.scrollWidth > el.clientWidth + 1 && cs.textOverflow === 'ellipsis') out.push(`ELLIPSIS: ${id}`);
    if (!scrolls) texts.push({ el, r, id });
  }
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (ox > minOverlap && oy > minOverlap) out.push(`OVERLAP ${Math.round(ox)}×${Math.round(oy)}: ${a.id} ⟷ ${b.id}`);
  }
  return { size: `${vw}×${vh}`, issues: out };
}

// ------------------------------------------------------------------------------------------------ API
const ui = window.ui = {
  game, hud, menus, touch, input, log, store, padCtl: null,
  screens: () => Object.keys(SCREENS),
  show(name) { clear(); const fn = SCREENS[name]; if (!fn) return 'unknown screen: ' + name + ' — ' + Object.keys(SCREENS).join(' '); fn(); return name; },
  /** deterministic HUD frame at "time" t (seconds into a made-up drift); overrides patch the data object */
  hudDemo(t = 3, o = {}) {
    const d = {
      speed: 104 + 22 * Math.sin(t * 0.7), unit: game.settings.units === 'mph' ? 'MPH' : 'KM/H', rpm01: 0.62 + 0.3 * Math.abs(Math.sin(t * 1.3)), gear: '3', limiter: false, redline: 7500,
      throttle: 0.86, brake: 0, handbrake: 0, steer: -0.55 + 0.2 * Math.sin(t * 2.1),
      angle: 34 + 9 * Math.sin(t * 0.9), drifting: true, grade: 'GREAT', score: 48250, chain: Math.round(6200 + 2100 * t), mult: 3, chainT: 0.74,
      progress: 0.42 + 0.01 * t, time: 48.31 + t, best: 74250, targets: MAPS[1].targets, offRoad: false, wrongWay: false, touch: game.isTouch,
    };
    Object.assign(d, o);
    const sv = fakeRoad.sStart + (fakeRoad.sFinish - fakeRoad.sStart) * (d.progress === null ? 0 : d.progress || 0);
    game.veh.hintS = sv; game.veh.x = fakeTrack.x(sv); game.veh.z = fakeTrack.z(sv); game.run.free = d.progress === null;
    hud.reset(); hud.show(true); hud.update(d, 0); hud.update(d, 30);
    ui.lastHud = d;
    return d;
  },
  popups() { hud.popup('+12,450 BANKED', 'bank'); hud.popup('LINK ×3', 'link'); hud.popup('CLIPPING POINT +500', 'clip'); hud.popup('WALL TAP', 'wall'); },
  popupsB() { hud.popup('CHAIN LOST', 'fail'); hud.popup('SPEED BONUS', 'speed'); hud.popup('CONE +450', 'info'); },
  countdown(t = '3') { hud.countdown(t); }, banner(a = 'SKYREACH VALLEY', b = 'DRIFT TO SCORE') { hud.banner(a, b); }, toast(a = 'PHONE CONNECTED', b = 'TILT TO STEER') { hud.toast(a, b); },
  warn(t = 'WRONG WAY') { hud.setWarning(t); if (ui.lastHud) hud.update(ui.lastHud, 0); },
  bg: bgc,
  /** controller page with a fake link. mode: undefined (tilt, joined) | 'drag' | 'connect' */
  pad(mode) {
    clear(); bgc('menu');
    const sent = [];
    const link = { kind: 'ws', sent, send(o) { sent.push(o); if (sent.length > 50) sent.shift(); }, setState(o) { this.last = o; }, close() {} };
    padCtl = ui.padCtl = startPad('KXRD', { root, link: async () => link });
    padCtl.link = link;
    if (mode === 'connect') return padCtl;
    padCtl.feed({ t: 'joined' });
    padCtl.feed({ t: 'hud', spd: 118, gear: '3', rpm01: 0.94, score: 48250, mult: 3, slip: 0.6, ang: 38, drift: 1, grade: 'GREAT' });
    if (mode !== 'drag') padCtl.setTilt(-26);
    padCtl.state.th = 0; padCtl.el.querySelector('.pd-gas').style.setProperty('--v', '0.8'); padCtl.el.querySelector('.pd-gas').classList.add('on');
    padCtl.tick(0.016); padCtl.tick(0.016);
    return padCtl;
  },
  fakeArt(on = true) { if (on) { makeFakeArt(); setArtOverride((f) => (f in FAKE ? FAKE[f] : null)); } else setArtOverride(params.has('noart') ? () => null : null); return on; },
  /** only some files present, e.g. ui.onlyArt(['medal_gold.png']) — tests partial art (silver / bronze derived from gold) */
  onlyArt(list) { setArtOverride((f) => (list.includes(f) ? undefined : null)); },
  font(mode) { document.documentElement.style.setProperty('--disp', mode === 'fallback' ? '"Rajdhani", "Arial Narrow", sans-serif' : ''); if (mode !== 'fallback') document.documentElement.style.removeProperty('--disp'); },
  static(b) { document.documentElement.classList.toggle('ui-static', !!b); },
  snap, snapAll, check, settle,
};

if (live) {
  let t = 0, last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    if (game.state === 'play' && hud.visible) {
      const ph = t % 14, drifting = ph > 2 && ph < 11;
      hud.update({
        speed: 90 + 40 * Math.sin(t * 0.5), unit: 'KM/H', rpm01: 0.5 + 0.5 * ((t * 0.35) % 1), gear: String(2 + Math.floor((t * 0.35) % 3)), limiter: (t * 0.35) % 1 > 0.97, redline: 7500,
        throttle: input.touch.throttle || 0.5 + 0.5 * Math.sin(t * 1.7), brake: input.touch.brake || 0, handbrake: input.touch.handbrake ? 1 : (ph > 2 && ph < 2.5 ? 1 : 0), steer: input.touch.steer || Math.sin(t * 1.1),
        angle: drifting ? 40 * Math.sin((ph - 2) * 0.7) + 12 : 2 * Math.sin(t), drifting, grade: drifting ? (ph > 8 ? 'INSANE' : ph > 5 ? 'GREAT' : 'GOOD') : '',
        score: Math.floor(t / 14) * 21500, chain: drifting ? Math.round((ph - 2) * 2400) : 0, mult: drifting ? 1 + Math.floor((ph - 2) / 2.2) : 1, chainT: drifting ? 1 - ((ph * 0.9) % 1) * 0.8 : 1,
        progress: (t / 90) % 1, time: t, best: 74250, targets: MAPS[1].targets, offRoad: ph > 12.5, wrongWay: false, touch: game.isTouch,
      }, dt);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
ui.show(params.get('show') || 'title');
