const KEY = 'driftline2.save.v1';

export const DEFAULT_SETTINGS = {
  quality: 'auto',
  gyroSens: 1.0,
  invertPitch: false,
  invertKeys: false,
  assist: 1.0,
  flightModel: 'arcade',
  mouseSens: 1.0,
  master: 0.8, music: 0.6, sfx: 0.9,
  camera: 'chase',
  fov: 82,
  shake: 1.0,
  twistThreshold: 1.0,
  subtitles: true,
};

export function defaultSave() {
  return {
    version: 2,
    runs: {},        // runId -> { best, medal, score, splits }
    lastRun: null,
    started: false,
    currency: 0,
    totalShards: 0,
    relays: {},
    shards: {},
    races: {},       // raceId -> { best, medal }
    ships: { wisp: true },
    ship: 'wisp',
    modules: { thrusters: 0, boostcell: 0, gyro: 0, hull: 0, magnet: 0 },
    abilities: {},
    codex: [],       // relay ids heard
    zone: 'hub',
    seenZones: {},
    ending: false,
    settings: { ...DEFAULT_SETTINGS },
    playTime: 0,
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const s = JSON.parse(raw);
    const d = defaultSave();
    const out = { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) }, modules: { ...d.modules, ...(s.modules || {}) } };
    if (s.version !== 2) { out.version = 2; out.runs = {}; out.settings.fov = d.settings.fov; out.settings.camera = d.settings.camera; }
    return out;
  } catch (e) {
    return defaultSave();
  }
}

export function writeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* storage full / private mode */ }
}

export function resetSave(keepSettings = true) {
  const old = loadSave();
  const s = defaultSave();
  if (keepSettings) s.settings = old.settings;
  writeSave(s);
  return s;
}

export const relayCount = (save) => Object.keys(save.relays).length;
