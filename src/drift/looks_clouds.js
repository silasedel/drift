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
const CUMULUS = { base: 1500, top: 3300, rel: true, coverage: 0.24, covVar: 0.45, profile: 1, shape: 5200, detail: 800, weather: 22000, erosion: 0.32, ext: 0.05, density: 1, wisp: 4 };
const ALTOCU = { base: 2700, top: 3700, rel: true, coverage: 0.38, covVar: 0.55, profile: 0.45, shape: 2600, detail: 380, weather: 11000, erosion: 0.5, ext: 0.04, density: 0.85, wisp: 3 };
const DECK = { base: 1000, top: 2100, rel: true, coverage: 0.66, covVar: 0.8, profile: 0.25, shape: 3200, detail: 460, weather: 13000, erosion: 0.4, ext: 0.03, density: 0.9, wisp: 2.5 };
// low scattered cumulus humilis / fractus: at sunset they stand dark against the glowing sky photo with sun-lit rims
const FRACTUS = { base: 1100, top: 2100, rel: true, coverage: 0.17, covVar: 0.6, profile: 0.85, shape: 3400, detail: 520, weather: 16000, erosion: 0.45, ext: 0.055, density: 1, wisp: 3 };
const lay = (base, o = {}) => ({ ...base, ...o });

export const CLOUD_LOOKS = {
  valley: { sky: lay(FRACTUS, { coverage: 0.2 }), wind: [7, 2.5], panoSoft: 0, ms: 0.6 },   // sunset in the canyon: the photo's lit altocumulus above, low cumulus drifting dark across it
  heights: { sky: lay(CUMULUS, { base: 2000, top: 3700, coverage: 0.22 }), wind: [6, 3] },            // clear alpine morning: fair-weather cumulus over the peaks
  redrock: { sky: lay(CUMULUS, { base: 2600, top: 4200, coverage: 0.15, covVar: 0.45 }), wind: [5, 1] },   // desert noon: a few high-based cumulus
  circuit: { sky: lay(CUMULUS, { coverage: 0.26 }), wind: [6, 2] },                                   // fair-weather cumulus field
  pg: { sky: lay(CUMULUS, { coverage: 0.2 }), wind: [6, 2] },
  island: { sky: lay(CUMULUS, { base: 900, top: 2600, coverage: 0.25, shape: 4200 }), wind: [8, 2] },   // tropical trade-wind cumulus, low bases
  cota: { sky: lay(FRACTUS, { coverage: 0.17 }), wind: [6, 1.5], panoSoft: 0, ms: 0.6 },
  vine: { sky: lay(FRACTUS, { coverage: 0.18 }), wind: [5, 1.5], panoSoft: 0, ms: 0.6 },
  airfield: { sky: lay(FRACTUS, { coverage: 0.15 }), wind: [6, 1], panoSoft: 0, ms: 0.6 },
  coast: { sky: lay(FRACTUS, { coverage: 0.2 }), wind: [7, 2], panoSoft: 0, ms: 0.6 },
  sakura: { sky: lay(FRACTUS, { coverage: 0.15 }), wind: [5, 2], panoSoft: 0, ms: 0.6 },   // the photo's fiery sky stays; low cloud drifts dark across it
  outback: { sky: lay(CUMULUS, { base: 2400, top: 3900, coverage: 0.16, covVar: 0.45 }), wind: [6, 2] },
  // Harbor Yard: none (sea fog: the sky is the fog; its overcast photo stays as it is)
  highland: { sky: lay(FRACTUS, { base: 600, top: 1500, coverage: 0.22, covVar: 0.7, profile: 0.6 }), wind: [11, 4], panoSoft: 0, ms: 0.7 },   // the photo's slate deck torn open round the sun, low scud racing under it
  // Karst Peaks: a damp overcast morning. A light, broken stratocumulus deck (the bright overcast photo through its gaps),
  // and real fog banks lying low in the valleys between the pillars (the low layer; absolute altitudes: the valley floor is
  // at 150 m, the bridges at ~300-400 m). The banks lie low, under the pillars' shoulders, thin out with distance and are marched to 3 km; past that
  // the map's own analytic cloud bands (kept at 70 %) and air fade the far pillars layer behind layer, as in the card art.
  karst: {
    sky: lay(DECK, { base: 1100, top: 1700, coverage: 0.32, covVar: 1.0, profile: 0.5, ext: 0.025, density: 0.8, rel: false }),   // darker broken patches under the photo's own bright overcast, no brighter than it (the far strip's sky rows meet it without a line)
    low: { base: 110, top: 255, rel: false, coverage: 0.36, covVar: 1.0, profile: 0.55, shape: 1300, detail: 150, weather: 2400, erosion: 0.5, ext: 0.022, density: 1, wisp: 2, amb: 1.05, fog: 0.6, near: 60, shadow: true, reach: 3000 },
    covFar: [0, -0.22, 700, 2600],   // the banks thin out with distance: the pillars 1-3 km off stand clear of them
    bandKeep: 0.7, panoSoft: 0, div: { medium: 4, mhigh: 4 }, stepsMul: 0.6, lightMax: 2,   // [clouds] cost: overcast (a weak sun), a thin deck, low-lying banks
    wind: [2.2, 0.8], silver: 0.7, sun: 1.0, ambGain: 0.95, far: 16000,   // the deck thins out before the horizon: the far strip's ridges stand against the photo's haze
  },
};

export function cloudLooks(LOOKS) {
  for (const id in CLOUD_LOOKS) if (LOOKS[id]) { const c = CLOUD_LOOKS[id]; LOOKS[id].clouds = c; LOOKS[id].cloudOver = 0; LOOKS[id].panoSoft = c.panoSoft ?? 0.8; }
}
