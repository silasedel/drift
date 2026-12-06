// [clouds] Each map's volumetric clouds (src/core/clouds.js), set as `clouds` on its look; the flat drifting cloud layer the
// sky shader drew over the photo (cloudOver) is off wherever these are on. Layers (altitudes in m; `rel` = above the course's
// lowest point, else absolute):
//   base / top  the layer's floor and ceiling        coverage   0..1 (with covVar: how much it varies over the sky)
//   profile     1 cumulus (flat base, domed tops) .. 0 a deck / fog (soft base and top)
//   shape / detail / weather   sizes (m) of the shape noise tile, the erosion detail and the coverage pattern
//   erosion     how hard the detail eats the edges    ext   extinction (1/m at density 1)   density   the layer's density scale
//   amb         sky ambient on it    fog   how much of the map's air lies over it    near   metres from the camera kept clear
//   shadow      the baked terrain shadow darkens it (low layers)   wisp   how fast the wispy base turns to billows with height
// and for the whole: panoSoft (0..1, how far the sky photo's own clouds are softened away above the horizon), wind [x, z] m/s, silver (forward phase g), back, ms (multiple scattering), powder, sun (sun gain), far (m).
// The weather follows each map's light and sky photo: cumulus under a high sun, broken altocumulus lit from below at sunset,
// a torn stratocumulus deck over the Highlands, overcast and valley cloud in the Karst pillars.
const CUMULUS = { base: 1500, top: 3300, rel: true, coverage: 0.3, covVar: 0.9, profile: 1, shape: 5200, detail: 800, weather: 22000, erosion: 0.32, ext: 0.06, density: 1, wisp: 4 };
const ALTOCU = { base: 2700, top: 3700, rel: true, coverage: 0.42, covVar: 0.7, profile: 0.45, shape: 2600, detail: 380, weather: 11000, erosion: 0.5, ext: 0.04, density: 0.85, wisp: 3 };
const DECK = { base: 1000, top: 2100, rel: true, coverage: 0.72, covVar: 0.55, profile: 0.25, shape: 3200, detail: 460, weather: 13000, erosion: 0.4, ext: 0.03, density: 0.9, wisp: 2.5 };
const lay = (base, o = {}) => ({ ...base, ...o });

export const CLOUD_LOOKS = {
  valley: { sky: lay(ALTOCU, { coverage: 0.4 }), wind: [7, 2.5] },                                   // sunset in the canyon: broken altocumulus lit gold from below
  heights: { sky: lay(CUMULUS, { base: 2000, top: 3700, coverage: 0.3 }), wind: [6, 3] },            // clear alpine morning: fair-weather cumulus over the peaks
  redrock: { sky: lay(CUMULUS, { base: 2600, top: 4200, coverage: 0.24, covVar: 0.8 }), wind: [5, 1] },   // desert noon: a few high-based cumulus
  circuit: { sky: lay(CUMULUS, { coverage: 0.38 }), wind: [6, 2] },                                   // fair-weather cumulus field
  pg: { sky: lay(CUMULUS, { coverage: 0.34 }), wind: [6, 2] },
  island: { sky: lay(CUMULUS, { base: 900, top: 2600, coverage: 0.34, shape: 3200 }), wind: [8, 2] },   // tropical trade-wind cumulus, low bases
  cota: { sky: lay(ALTOCU, { coverage: 0.34 }), wind: [6, 1.5] },
  vine: { sky: lay(ALTOCU, { coverage: 0.36 }), wind: [5, 1.5] },
  airfield: { sky: lay(ALTOCU, { coverage: 0.3, base: 3000, top: 3900 }), wind: [6, 1] },
  coast: { sky: lay(ALTOCU, { coverage: 0.42 }), wind: [7, 2] },
  sakura: { sky: lay(ALTOCU, { coverage: 0.46, base: 2400, top: 3500 }), wind: [5, 2] },
  outback: { sky: lay(CUMULUS, { base: 2400, top: 3900, coverage: 0.2, covVar: 0.8 }), wind: [6, 2] },
  harbor: { sky: lay(DECK, { base: 500, top: 1400, coverage: 0.86, covVar: 0.35, density: 1 }), wind: [5, 2], silver: 0.6, panoSoft: 0 },   // foggy port: a low grey stratus deck
  highland: { sky: lay(DECK, { base: 900, top: 2600, coverage: 0.62, covVar: 0.7, profile: 0.5, density: 1.1 }), wind: [9, 3] },   // a slate deck torn open round the sun
  // Karst Peaks: a damp overcast morning: a broken stratocumulus deck over the pillars, and the valleys full of cloud and fog
  // banks lying among them (the low layer; absolute altitudes: the valley floor is at 150 m, the bridges at ~300-400 m)
  karst: {
    sky: lay(DECK, { base: 800, top: 1500, coverage: 0.4, covVar: 0.85, profile: 0.45, ext: 0.02, density: 0.8, rel: false }),
    low: { base: 110, top: 390, rel: false, coverage: 0.44, covVar: 0.9, profile: 0.6, shape: 1500, detail: 160, weather: 3200, erosion: 0.5, ext: 0.03, density: 1, wisp: 2, amb: 1.05, fog: 0.75, near: 60, shadow: true },
    covFar: [0, 0.2, 1500, 5000], panoSoft: 0,   // the far valleys fill with cloud (the baked ground ends ~2-3 km out)
    wind: [2.2, 0.8], silver: 0.7, sun: 1.0,
  },
};

export function cloudLooks(LOOKS) {
  for (const id in CLOUD_LOOKS) if (LOOKS[id]) { const c = CLOUD_LOOKS[id]; LOOKS[id].clouds = c; LOOKS[id].cloudOver = 0; LOOKS[id].panoSoft = c.panoSoft ?? 0.8; }
}
