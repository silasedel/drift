// [vol2] Each map's volumetric air (src/core/volumetrics.js), set as `vol` on its look:
//   air / airH        a thin haze hugging the land (1/m at the ground, its depth in m): what the light shafts are seen in
//   ground / groundH  shallow ground fog in drifting banks (1/m, m)      patchy   0 even .. 1 torn into banks
//   amb               sky light scattered in both (x the fog color)      wide     share of the broad glow round the sun
// Densities: 0.001 = 10 % veil over 100 m. Clear noon maps keep it barely there (heat dust), low sun and wet air carry more.
//   sun               x the look's haze (sun light scattered toward the camera)
//   fog               x the map's own analytic fog, which these layers partly replace: an even veil has no light and shade in it
//   lamps             the nearest lamps' light cones in the drifting air (x the look's halo; night maps)
//   set               grade keys that go with the clearer air, written over the look's own
export const VOL_LOOKS = {
  valley: { air: 0.0008, airH: 24, ground: 0.022, groundH: 1.7, amb: 0.2, wide: 0.3, sun: 1.7, fog: 0.55 },
  vine: { air: 0.0005, airH: 26, ground: 0.014, groundH: 1.6, amb: 0.15, wide: 0.25, sun: 1.5, fog: 0.4, set: { contrast: 1.18 } },
  coast: { air: 0.0007, airH: 30, ground: 0.012, groundH: 1.8, amb: 0.25, wide: 0.3, sun: 1.6, fog: 0.7 },
  sakura: { air: 0.0007, airH: 24, ground: 0.018, groundH: 1.7, amb: 0.25, wide: 0.35, sun: 2.2, fog: 0.6 },
  highland: { air: 0.0007, airH: 28, ground: 0.016, groundH: 2.2, amb: 0.3, wide: 0.35, sun: 2.0, fog: 0.8 },
  heights: { air: 0.0006, airH: 26, ground: 0.01, groundH: 1.4, amb: 0.3, wide: 0.3, sun: 1.6, fog: 0.75 },
  karst: { air: 0.0006, airH: 30, ground: 0.018, groundH: 2.6, amb: 0.35, wide: 0.4, sun: 2.2, fog: 0.55, set: { contrast: 1.2, vibrance: 0.18 } },
  harbor: { air: 0.0007, airH: 30, ground: 0.01, groundH: 2, amb: 0.35, wide: 0.3, sun: 1.1, fog: 0.8 },
  cota: { air: 0.00035, airH: 26, ground: 0.006, groundH: 1.5, amb: 0.2, wide: 0.3, sun: 1.3, fog: 0.5, set: { contrast: 1.18, vibrance: 0.18 } },
  airfield: { air: 0.0006, airH: 22, ground: 0.022, groundH: 1.1, amb: 0.2, wide: 0.3, sun: 1.6, fog: 0.75 },
  redrock: { air: 0.0008, airH: 60, ground: 0.004, groundH: 1.5, amb: 0.12, wide: 0.35, sun: 2.4, fog: 0.8 },
  outback: { air: 0.0007, airH: 24, ground: 0.004, groundH: 1.5, amb: 0.15, wide: 0.3, sun: 2.0, fog: 0.7 },
  circuit: { air: 0.0002, airH: 30, ground: 0, groundH: 2, amb: 0.2, wide: 0.2, sun: 0.9, fog: 0.5, set: { roadTone: 0.6, saturation: 1.02, contrast: 1.2 } },
  pg: { air: 0.0002, airH: 30, ground: 0, groundH: 2, amb: 0.2, wide: 0.2, sun: 1, fog: 0.6 },
  island: { air: 0.0004, airH: 40, ground: 0, groundH: 2, amb: 0.25, wide: 0.25, sun: 1.4, fog: 0.8 },
  city: { air: 0.0008, airH: 40, ground: 0.008, groundH: 1.0, amb: 0.7, wide: 0.3, sun: 1.3, fog: 1, y: 0, lamps: 0.95, lampFall: 0.035 },
  lot: { air: 0.0008, airH: 30, ground: 0.016, groundH: 0.8, amb: 0.7, wide: 0.3, sun: 1.3, fog: 1, y: 0, lamps: 3.2, lampFall: 0.008, lampReach: 95, lampFog: 2.5 },
  // the ring turns round its driver (no height field, no up): an even air, lit through the station's windows
  ring: { air: 0.0006, airH: 1e5, ground: 0, groundH: 2, amb: 0.04, wide: 0.35, sun: 2.6, fog: 0.6, y: -3000 },
};
export function volLooks(LOOKS) {
  for (const k in VOL_LOOKS) { const L = LOOKS[k], v = VOL_LOOKS[k]; if (!L) continue; L.vol = v; if (v.set) Object.assign(L, v.set); L.haze = (L.haze ?? 1) * v.sun; if (L.fogDensity) L.fogDensity *= v.fog; if (L.fogUniform) L.fogUniform *= v.fog; }
}
