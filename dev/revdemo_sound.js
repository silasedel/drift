// [revdemo] offline render of the shop's sound sample (own file: dev/modsound.js imports dev/_cmp builds that are not always there)
import { render, stats } from './audio.js';
const SR = 48000, DT = 768 / SR;
const ST = (o) => Object.assign({ rpm: 900, throttle: 0, load: 0, speed: 20, slip: [0, 0, 0, 0], surface: 'road', limiter: false, boost: 0, inside: false }, o);
const dB = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -999);
const b64 = (f32) => { const u = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };

// [revdemo] the shop's sound sample as the game plays it (src/drift/revdemo.js: blips, the pull on the real physics, flat out
// near the top, the lift), rendered whole per car: MOD=/dev/revdemo_sound.js FN=renderDemo node dev/modsound_render.mjs <outDir> demo <port> mx5,rtr
export async function renderDemo(keys = null, gains = null) {   // keys null: every car; gains: { id: dB } (null: revdemo_gain.json)
  const [{ RevDemo }, CB, man] = await Promise.all([import('../src/drift/revdemo.js'), import('../src/drift/cars.js'), fetch('/drift/cars/manifest.json').then((r) => r.json())]);
  const G = gains || await fetch('/src/drift/revdemo_gain.json').then((r) => r.json()).catch(() => ({})), out = {};
  for (const id of keys || man.cars.map((c) => c.id)) {
    const c = man.cars.find((x) => x.id === id), S = CB.buildSpec(c), d = new RevDemo(S);
    const car = { id, engine: S.engine, cylinders: S.cylinders, idle: S.idle, redline: S.redline, turbo: S.turbo, resembles: c.resembles, name: c.name, sound: c.sound || (c.spec && c.spec.sound), eShift: S.eShift || null, mod: null };
    const r = await render(d.dur + 0.3, { car, vol: { master: 0.8, engine: 0.8, tires: 0.8, sfx: 0.9, ambience: 0.8 }, linear: false, samples: true, drive: (a, t) => { if (t === 0) a.setPreviewGain(G[id] || 0); if (t > d.dur) return a.update(DT, ST({ rpm: S.idle, speed: 0 })); const q = d.step(DT); for (const s of d.shifts) a.play('shift', { dir: s }); a.update(DT, ST({ ...q })); } });
    const st = stats(r.L);
    out[id] = { metrics: { peak: dB(Math.max(st.peak, stats(r.R).peak)), blip: dB(stats(r.L, 0.3, 1.5).rms), pull: dB(stats(r.L, 1.6, 4.2).rms), top: dB(stats(r.L, 4.5, 5.5).rms), lift: dB(stats(r.L, 5.7, 6.2).rms), nan: st.nan }, L: b64(r.L), R: b64(r.R) };
  }
  return out;
}
