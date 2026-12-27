// [pr2] Real HDRI skies. Each daylight map takes a Poly Haven "pure sky" HDRI (CC0, tools/sky/build_hdr_skies.py; files in
// public/drift/sky, measurements in sky_hdr.json) for three things at once:
//   - the visible sky (sky.js: <name>_4k.jpg on high / ultra, _2k.jpg below; the photo's own sun, turned to face env.sunDir)
//   - the image-based light (level.buildEnvironmentMap: <name>_light.jpg, the HDRI with its sun disc taken out, log-encoded,
//     prefiltered by PMREM; below the horizon a ground of the map's own albedo lit by that sky and sun)
//   - the sun: its colour is the HDRI's (measured from the disc); its direction stays where the map was laid out for (baked
//     terrain shadows, the baked GI, the road's light) and the photo is turned and tilted (panoLift, the lift at the horizon: sky.js fades it out toward the zenith) to put its sun there; its
//     intensity stays the map's tuned key (exposure unchanged).
// Everything is in one unit: S = sunIntensity / the HDRI's sun irradiance (its brightest channel), so the sky's radiance, the
// sky fill and the sun keep the photographed key : fill ratio (no hemisphere light added on top: ambient 0, envIntensity 1).
// The night maps (The Lot, Night City), the space station, Highland Pass (its torn slate deck: no HDRI with that sky and a
// sun at 27 deg), and the golden-hour / sunset maps whose painted cloudscapes are their identity keep their own skies: in A / B
// shots against the clear or hazy HDRIs available (Sakura, the Valley, Cota, the Airfield, the Coast, Vineyard Hills) the
// photo read plainer and lost the warm glow, and Volcano Island's (kloppenheim_05) read dull navy against its bright tropical
// sky. ?nohdr turns all of this off (A / B).
import * as THREE from 'three';
import META from './sky_hdr.json';

// view: the drawn sky x this, the light it casts unchanged (a veiled sky is far brighter than the ground under it and clipped to paper white)
export const HDR_SKY = {
  heights: { hdri: 'kloofendal_43d_clear_puresky' },            // clear deep-blue alpine sky
  redrock: { hdri: 'drakensberg_solitary_mountain_puresky' },   // hard clear desert sky
  circuit: { hdri: 'kloofendal_48d_partly_cloudy_puresky' },    // summer cumulus
  pg: { hdri: 'kloofendal_48d_partly_cloudy_puresky' },        // summer cumulus over the open plain (as the circuit)
  harbor: { hdri: 'kloofendal_28d_misty_puresky', tilt: 14, view: 0.42 },   // a veiled sun in sea mist (an even misty horizon: tilts further unseen)
  outback: { hdri: 'qwantani_late_afternoon_puresky' },         // the same sky its old photo came from
  karst: { hdri: 'kloofendal_38d_partly_cloudy_puresky' },      // humid broken cloud
};
const off = typeof location !== 'undefined' && /[?&]nohdr\b/.test(location.search);
const toHex = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace).getHex();   // linear -> the sRGB hex the looks use

export function hdrLooks(LOOKS, sun) {
  if (off) return;
  for (const id in HDR_SKY) {
    const L = LOOKS[id], H = HDR_SKY[id], M = META[H.hdri]; if (!L || !M) continue;
    // the photo tilts at most 8 deg (H.tilt; past that its horizon band shows): a sun further from the photo's moves part of the way
    const d0 = L.sunDir.clone().normalize(), el0 = Math.asin(d0.y) * 180 / Math.PI, tl = H.tilt ?? 8, el = Math.min(Math.max(el0, M.sunEl - tl), M.sunEl + tl);
    const d = sun(Math.atan2(d0.x, d0.z) * 180 / Math.PI, el);
    const E = M.Esun, mx = Math.max(E[0], E[1], E[2]), key = L.sunIntensity ?? 6, S = key / mx, K = M.EskyH, km = Math.max(...K);
    Object.assign(L, {
      hdrSky: { name: H.hdri, S, light: M.light, gain: M.display.gain, Esun: M.Esun, EskyH: M.EskyH, sunEl: M.sunEl },
      sunDir: d, sunColor: toHex(E[0] / mx, E[1] / mx, E[2] / mx),
      // the photo replaces the procedural sky, its sun, glow and drifting overlay; the swinging photo would walk its sun off the light
      panoGain: (H.view ?? 1) * S / (1.6 * M.display.gain), panoSat: 1, panoLift: (M.sunEl - el) / Math.cos(el * Math.PI / 180), panoYaw: -M.sunAz, panoDrift: 0, panoFull: 1, panoSoft: 0,
      // the photo's sun is clipped in an 8-bit photo: a real-size hot disc (0.53 deg) over it carries the sun into the bloom
      sunOverPano: 1, sunOverGlow: 0, sunOverSize: 0.3, skyAureole: 0, cloudOver: 0, skyPhoto: undefined,
      // all fill from the sky itself: the level drops its hemisphere light (a second, uncorrelated fill on top of the environment
      // map) on HDRI maps; hemiSky / ambient now state the sky's measured irradiance for what still reads them (smoke, water)
      hemiSky: toHex(...K.map((v) => v / km)), ambient: km * S, envIntensity: 1, envTint: [1, 1, 1],
      // the sky light 30 % desaturated: the light map is sky only, while in the real scene the sunlit ground, hills and walls
      // round a shaded spot add a warm-neutral bounce (and the eye / camera adapts): a full-blue fill turned shade navy
      envSat: 0.7,
      fogFromSky: Math.max(L.fogFromSky || 0, 0.75), fogStrip: true,
      // no colour grade on top of measured light: the cool shadow / warm highlight tints and white balances were tuned to fake
      // the skylight / sun split the hemisphere light could not; with the real sky they doubled it (navy shade)
      shadowTint: [0, 0, 0], highTint: [0, 0, 0], whiteBalance: [1, 1, 1],
      ...(H.over || {}),
    });
    // the HDRI's own clouds are the sky (and what the IBL was measured under): no volumetric layer over them; low fog banks that
    // lie in the scene (Karst Peaks' valley fog) stay
    if (L.clouds) L.clouds = L.clouds.low ? { ...L.clouds, sky: null, panoSoft: 0 } : undefined;
  }
}
