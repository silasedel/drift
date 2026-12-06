// FULL LOCK — environment assets: tileable PBR texture sets, dressing props, optional sky panoramas.
// Files: public/drift/tex/<name>_{col,nrm,arm}.jpg, public/drift/props/<name>.glb + manifest.json, public/drift/art/sky_<map>.jpg.
//
//   const { map, normalMap, armMap, tile } = await loadTexSet('asphalt', { repeat: 20 / 4 });   // tile = metres one repeat was authored for
//   const mat = await texMaterial('asphalt', { repeat: [w / 4, len / 4] });                      // ready MeshStandardMaterial
//   const { scene, size, tris } = await loadProp('cone');  world.add(scene.clone());            // origin = ground, footprint centre
//   const parts = await loadPropMeshes('cone');            // [{ geometry, material }] transforms baked → THREE.InstancedMesh
//   listProps()                                            // [{ name, size:[x,y,z], tris, tags, ... }] (sync, inlined table)
//   const sky = await loadSky('valley');                   // { texture } | null
//
// Everything is cached (textures by URL, props by name); returned textures are per-(name, repeat) clones that share
// one GPU upload. Colour spaces: albedo sRGB, normal / arm linear. Normals are OpenGL (+Y up). arm = AO (R), roughness (G),
// metalness (B). A missing file never throws: textures fall back to flat neutrals, props to a box of the manifest size.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Dev server: /public is served at the web root for every page (dev/*.html too). Build: relative to index.html.
let ROOT = (import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './');
export function setAssetRoot(url) { ROOT = url.endsWith('/') ? url : url + '/'; }
const url = (p) => ROOT + 'drift/' + p;

// ---------------------------------------------------------------------------------------------------------------
// Texture sets. tile = real-world metres covered by ONE repeat (so repeat = surfaceMetres / tile).
// px = albedo resolution. See public/drift/tex/SOURCES.txt for where each came from.
export const TEX_SETS = {
  /*TEX-BEGIN*/
  asphalt: { tile: 4, px: 2048 },   // clean dark race tarmac
  asphalt_worn: { tile: 4, px: 2048 },   // grey, cracked
  asphalt_patch: { tile: 8, px: 2048 },   // patched/repaired road; 8 m tile
  asphalt_wet: { tile: 8, px: 2048 },   // rain-soaked night tarmac; puddles are mirror-smooth (rough 0.03)
  concrete: { tile: 3, px: 2048 },   // cast slab concrete with panel joints: aprons, lot paving, barriers
  concrete_wall: { tile: 3, px: 1024 },   // board-formed wall concrete (form lines run along U): tunnels, retaining / avalanche walls
  curb: { tile: 2, px: 1024 },   // U along the track: 1 repeat = 2 m (1 m red + 1 m white); V across the kerb (0..1 = full width, rubber heaviest mid-kerb)
  paint_line: { tile: 2, px: 1024, mask: true },   // white; tint with material.color for yellow. paint_line_mask.jpg = paint coverage (use as alphaMap to lay it over any road)
  grass: { tile: 3, px: 1024 },   // lush mown/meadow green
  grass_dry: { tile: 3, px: 1024 },   // straw / autumn verge grass
  dirt: { tile: 3, px: 1024 },   // brown stony soil
  gravel: { tile: 2, px: 1024 },   // fine run-off gravel
  sand: { tile: 3, px: 1024 },   // natural beach / desert sand
  forest_floor: { tile: 3, px: 1024 },   // leaf + twig litter
  rock: { tile: 6, px: 1024 },   // grey fractured cliff, strata run horizontally in U
  rock_red: { tile: 6, px: 1024 },   // red sandstone
  snow: { tile: 4, px: 1024 },   // albedo ~0.8 linear: keep exposure in mind
  metal_rail: { tile: 1, px: 1024 },   // metalness 1: needs scene.environment
  rust: { tile: 2, px: 1024 },   // heavy flaking rust
  container: { tile: 1.8, px: 1024 },   // neutral light-grey paint so material.color tints it any livery; corrugations run vertically (V up)
  deck: { tile: 2, px: 2048 },   // diamond tread plate, four 1 m plates per tile; metalness 1: needs scene.environment
  // [tg] terrain layer sets (tools/env/scripts/build_ground.py); h: true = <name>_h.jpg height map for height-blended transitions
  scree: { tile: 3, px: 1024, h: true },   // grey talus / broken rock under cliffs
  scree_red: { tile: 3, px: 1024, h: true },   // red sandstone talus / rubble
  verge: { tile: 3, px: 1024, h: true },   // bare earth with dry tufts: verges, under trees
  gravel_pale: { tile: 2.5, px: 1024, h: true },   // pale crushed-stone road shoulder
  earth_cracked: { tile: 3.5, px: 1024, h: true },   // sun-baked cracked clay pan
  concrete_cracked: { tile: 3.5, px: 1024, h: true },   // old cracked apron concrete
  sand_ripple: { tile: 4, px: 1024, h: true },   // wind-rippled drift sand
  snow_dirty: { tile: 3, px: 1024, h: true },   // plowed roadside snow, gritty and grey
  hull: { tile: 4, px: 1024, h: true },   // pale station hull plating (4 m tile, 256 px/m); arm B = bare-metal plates and fasteners
  ringdeck: { tile: 16, px: 2048 },   // [ring2] THE RING's deck: painted plates worn to rusty steel at the seams, grates, hazard paint, oil and tire marks (tools/env/scripts/build_ring_tex.py, ambientCG MetalPlates013)
  ringwall: { tile: 12, px: 2048 },   // [ring2] THE RING's painted wall plating with grime streaks (build_ring_tex.py, ambientCG Concrete034)
  ringfloor: { tile: 10.5, px: 2048 },   // [ringv2] THE RING's deck: sci-fi floor section KB014 (user-supplied high-poly kitbash) baked top-down to normal / AO / height, painted steel derived (tools: see CREDITS)
  ringcircuit: { tile: 8, px: 2048 },   // [ringv2] data-core deck: sci-fi floor section KB018 (conduits, cells, circuit runs), baked the same way
  ringpad: { tile: 8, px: 2048 },   // [ringv2] landing-pad deck: sci-fi floor section KB017 (octagonal pad plate), baked the same way
  ringhull: { tile: 8, px: 2048 },   // [ringv3] THE RING's hull plating: the user's generated image (off-white and gunmetal panels, vents, hatches, stencils), upscaled periodically to 2048, normal / AO / roughness / metal derived (gunmetal panels metallic)
  basalt: { tile: 6, px: 1024, h: true },   // [isl] near-black vesicular basalt (tools/env/scripts/build_volcanic.py)
  cinder: { tile: 3, px: 1024, h: true },   // [isl] dark scoria, ash and lava rubble
  sidewalk: { tile: 2.4, px: 1024 },   // [city] scored concrete sidewalk slabs (Poly Haven concrete_pavement, CC0)
  /*TEX-END*/
};
// [rr] Red Rock layer sets (tools/env/scripts/build_redrock_tex.py, Poly Haven scans, CC0). Kept out of the generated block above.
Object.assign(TEX_SETS, {
  navajo_cliff: { tile: 8, px: 1024, h: true },   // layered sandstone cliff, beds along U (Poly Haven cliff_side, recoloured)
  desert_pave: { tile: 3, px: 1024, h: true },   // desert pavement: pebbles in packed red fines (dry_ground_rocks)
  mud_cracked: { tile: 3.5, px: 1024, h: true },   // cracked clay of the wash floors (mud_cracked_dry_03)
  desert_gravel: { tile: 2.4, px: 1024, h: true },   // coarse grey-tan grit, road shoulders (rock_04)
});
// [outback] Mount Koora layer sets (tools/env/scripts/build_outback_tex.py, Poly Haven scans, CC0)
Object.assign(TEX_SETS, {
  red_earth: { tile: 3.2, px: 1024, h: true },   // red laterite soil with ironstone gravel (red_laterite_soil_stones)
  red_dust: { tile: 3.6, px: 1024, h: true },   // fine red bulldust (red_sand)
  gold_grass: { tile: 3.0, px: 1024, h: true },   // sun-cured dry grass over stony ground (aerial_grass_rock, graded to gold)
  koora_cliff: { tile: 8, px: 1024, h: true },   // weathered grey-buff sandstone with ochre bands and seep streaks (navajo_cliff regraded)
  koora_scree: { tile: 3.4, px: 1024, h: true },   // grey-brown sandstone rubble (scree_red regraded)
});
// [highland] Highland Pass sets (tools/env/scripts/build_highland_tex.py, Poly Haven scans, CC0)
Object.assign(TEX_SETS, {
  hl_rock: { tile: 7, px: 1024, h: true },   // grey gneiss with lichen and moss (mossy_rock)
  hl_grass: { tile: 2.6, px: 1024, h: true },   // tawny moor grass (grass_ground, graded)
  hl_heather: { tile: 2.8, px: 1024, h: true },   // ling heather: woody brown, dull plum, faded bloom (forest_leaves_02, recoloured)
  hl_peat: { tile: 3, px: 1024, h: true },   // black-brown peat (brown_mud_02)
  hl_drystone: { tile: 2.5, px: 2048 },   // dry-stone walling, no mortar (castle_wall_slates, joints darkened)
  hl_mossstone: { tile: 3, px: 2048 },   // dark mossy rubble masonry (mossy_stone_wall)
});

// [texres] anisotropic filtering for the surfaces the car drives past at grazing angles (road, ground, walls, rock: every
// texture set below and every prop that is not foliage): the GPU's maximum (three clamps to it; 16 on every Mac and
// most PCs) from medium up, 4 on low. It was 8 on the sets and 4 on props, which smeared road markings, curbs, walls and rock
// faces a few car lengths ahead into mush. Costs texture bandwidth only, no memory. game.loadMap sets the tier before a map loads.
export const TEXQ = { aniso: 16 };
export function setTexQuality(tier) { TEXQ.aniso = tier === 'low' ? 4 : 16; }
const texLoader = new THREE.TextureLoader();
const baseTex = new Map();   // url → Promise<Texture | null>
const setCache = new Map();  // name|repeat|aniso → Promise<set>

function flatTexture(r, g, b, srgb) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
}
function loadBase(file, srgb) {
  const u = url('tex/' + file);
  if (!baseTex.has(u)) {
    baseTex.set(u, new Promise((res) => {
      texLoader.load(u, (t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
        res(t);
      }, undefined, () => res(null));
    }));
  }
  return baseTex.get(u);
}
function variant(base, fallback, repeat, aniso) {
  const t = base ? base.clone() : fallback;          // clone shares the Source → one GPU upload
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (Array.isArray(repeat)) t.repeat.set(repeat[0], repeat[1]); else t.repeat.set(repeat, repeat);
  t.anisotropy = aniso; t.needsUpdate = true; return t;
}

/** → { map, normalMap, armMap, alphaMap?, tile, name, missing }. `repeat`: number or [u, v]. */
export function loadTexSet(name, { repeat = 1, aniso = TEXQ.aniso } = {}) {   // [texres] was aniso 8
  const key = name + '|' + (Array.isArray(repeat) ? repeat.join(',') : repeat) + '|' + aniso;
  if (!setCache.has(key)) {
    const info = TEX_SETS[name] || {};
    const jobs = [loadBase(name + '_col.jpg', true), loadBase(name + '_nrm.jpg', false), loadBase(name + '_arm.jpg', false)];
    if (info.mask) jobs.push(loadBase(name + '_mask.jpg', false));
    setCache.set(key, Promise.all(jobs).then(([col, nrm, arm, mask]) => {
      if (!col) console.warn(`[assets] texture set "${name}" is missing (public/drift/tex/${name}_col.jpg), using a flat fallback`);
      const set = {
        name, tile: info.tile || 1, missing: !col,
        map: variant(col, flatTexture(128, 128, 128, true), repeat, aniso),
        normalMap: variant(nrm, flatTexture(128, 128, 255, false), repeat, aniso),
        armMap: variant(arm, flatTexture(255, 220, 0, false), repeat, aniso),
      };
      if (mask) set.alphaMap = variant(mask, null, repeat, aniso);
      return set;
    }));
  }
  return setCache.get(key);
}

/** Convenience: a MeshStandardMaterial wired with a texture set (roughness / metalness / AO all read the arm map). */
export async function texMaterial(name, { repeat = 1, aniso = TEXQ.aniso, normalScale = 1, ao = true, ...params } = {}) {
  const s = await loadTexSet(name, { repeat, aniso });
  const m = new THREE.MeshStandardMaterial({
    map: s.map, normalMap: s.normalMap, roughnessMap: s.armMap, metalnessMap: s.armMap,
    roughness: 1, metalness: 1, ...params,
  });
  if (ao) { m.aoMap = s.armMap; m.aoMapIntensity = 1; }
  m.normalScale.set(normalScale, normalScale);
  m.name = 'tex:' + name; m.userData.tile = s.tile;
  return m;
}

/** Atlas cells of public/drift/tex/grass_cards.png (u0, v0, u1, v1 with v up), blades rooted at the bottom edge of each cell. */
export const GRASS_CARDS = {
  /*CARDS-BEGIN*/
  strip_a: { uv: [0.0107, 0.8267, 0.4971, 0.9932], aspect: 2.921, height: 0.38 },
  strip_b: { uv: [0.0122, 0.6602, 0.4976, 0.7974], aspect: 3.537, height: 0.32 },
  strip_c: { uv: [0.0151, 0.4922, 0.4902, 0.6543], aspect: 2.931, height: 0.36 },
  clump_a: { uv: [0.5625, 0.7935, 0.7124, 0.9888], aspect: 0.767, height: 0.55 },
  clump_b: { uv: [0.7910, 0.7935, 0.9678, 0.9873], aspect: 0.912, height: 0.55 },
  clump_c: { uv: [0.5176, 0.5093, 0.6436, 0.7358], aspect: 0.556, height: 0.7 },
  clump_d: { uv: [0.6865, 0.5088, 0.8169, 0.7295], aspect: 0.591, height: 0.7 },
  clump_e: { uv: [0.8433, 0.5088, 0.9893, 0.7378], aspect: 0.638, height: 0.7 },
  weed_a: { uv: [0.0063, 0.2217, 0.1606, 0.3730], aspect: 1.019, height: 0.3 },
  weed_b: { uv: [0.1719, 0.2217, 0.3335, 0.3970], aspect: 0.922, height: 0.32 },
  weed_c: { uv: [0.3599, 0.2217, 0.4971, 0.3872], aspect: 0.829, height: 0.3 },
  weed_d: { uv: [0.3364, 0.0137, 0.4912, 0.1880], aspect: 0.888, height: 0.32 },
  blade_a: { uv: [0.5342, 0.0171, 0.5659, 0.4819], aspect: 0.068, height: 0.5 },
  blade_b: { uv: [0.6250, 0.0020, 0.6670, 0.4888], aspect: 0.086, height: 0.5 },
  blade_c: { uv: [0.7246, 0.0029, 0.7573, 0.4951], aspect: 0.066, height: 0.5 },
  blade_d: { uv: [0.8257, 0.0024, 0.8555, 0.4873], aspect: 0.061, height: 0.5 },
  blade_e: { uv: [0.9263, 0.0283, 0.9521, 0.4785], aspect: 0.057, height: 0.5 },
  /*CARDS-END*/
};
let cardsTex = null;
export function loadGrassCards({ aniso = 4 } = {}) {
  if (!cardsTex) {
    cardsTex = new Promise((res) => texLoader.load(url('tex/grass_cards.png'), (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; res(t);
    }, undefined, () => res(null)));
  }
  return cardsTex;   // → Texture | null; use with alphaTest ≈ 0.4, side: DoubleSide
}

// ---------------------------------------------------------------------------------------------------------------
// Props. Inlined copy of public/drift/props/manifest.json (written by the asset build) so listProps() is synchronous.
export const PROPS = [
  /*PROPS-BEGIN*/
  {"name": "cone", "size": [0.39, 0.71, 0.39], "tris": 752, "tags": ["lot", "track"], "kb": 187, "credit": "Traffic Cone Set 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "cone_tall", "size": [0.47, 0.94, 0.47], "tris": 752, "tags": ["lot", "track"], "kb": 187, "credit": "Traffic Cone Set 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "cone_plain", "size": [0.43, 0.74, 0.43], "tris": 510, "tags": ["lot", "track"], "kb": 179, "credit": "Traffic Cone Set 1 - Southline Models library"},
  {"name": "cone_small", "size": [0.32, 0.49, 0.32], "tris": 510, "tags": ["lot", "track"], "kb": 179, "credit": "Traffic Cone Set 1 - Southline Models library"},
  {"name": "delineator", "size": [0.36, 1.1, 0.34], "tris": 434, "tags": ["lot", "track"], "kb": 179, "credit": "Traffic Cone Set 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "channelizer", "size": [0.57, 1.15, 0.38], "tris": 236, "tags": ["lot", "track"], "kb": 175, "credit": "Traffic Cone Set 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "jersey_barrier", "size": [1.81, 0.85, 0.52], "tris": 1400, "tags": ["lot", "redrock", "barrier"], "kb": 135, "credit": "Barrier 2 (concrete-barriers.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "jersey_striped", "size": [2.0, 0.81, 0.69], "tris": 442, "tags": ["lot", "barrier"], "kb": 740, "credit": "Fence 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "container_a", "size": [2.44, 2.59, 6.06], "tris": 992, "tags": ["lot", "ring"], "kb": 552, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "container_b", "size": [2.44, 2.6, 6.05], "tris": 959, "tags": ["lot", "ring"], "kb": 436, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "crate", "size": [0.93, 0.93, 0.93], "tris": 192, "tags": ["lot", "ring"], "kb": 158, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "pallet", "size": [0.81, 0.16, 1.2], "tris": 348, "tags": ["lot"], "kb": 168, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "pallet_stack", "size": [1.2, 1.11, 1.23], "tris": 2088, "tags": ["lot"], "kb": 658, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "crate_stack", "size": [1.47, 1.38, 1.08], "tris": 1325, "tags": ["lot", "ring"], "kb": 1191, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "barrel", "size": [0.5, 0.9, 0.5], "tris": 419, "tags": ["lot", "ring"], "kb": 151, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "generator", "size": [4.3, 1.79, 1.85], "tris": 2500, "tags": ["lot", "ring"], "kb": 467, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "work_light", "size": [0.66, 1.72, 0.62], "tris": 1500, "tags": ["lot", "ring"], "lights": {"positions": [[-0.03, 1.6, -0.0]], "aim": "down", "kind": "work light"}, "kb": 204, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "pipe_run", "size": [7.74, 0.57, 0.57], "tris": 576, "tags": ["ring"], "kb": 327, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "pipe_bend", "size": [2.13, 0.57, 2.1], "tris": 768, "tags": ["ring"], "kb": 325, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "pipe_valve", "size": [0.5, 0.91, 1.15], "tris": 999, "tags": ["ring"], "kb": 153, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "strip_light", "size": [1.35, 0.13, 0.23], "tris": 386, "tags": ["ring", "lot"], "kb": 133, "credit": "Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "fence_chainlink", "size": [5.67, 3.5, 0.11], "tris": 1200, "tags": ["lot", "ring"], "alpha": "blend", "kb": 717, "credit": "Fence 13 - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "fence_timber", "size": [5.0, 0.7, 0.93], "tris": 606, "tags": ["valley", "heights"], "kb": 775, "credit": "Fence 9 (wooden farm fence, Sketchfab) - licensed by the user"},
  {"name": "utility_pole", "size": [0.54, 6.86, 2.1], "tris": 1500, "origin": "pole-base", "tags": ["valley", "lot"], "kb": 908, "credit": "Street Lamp Pack 1 (Sketchfab) - licensed by the user"},
  {"name": "lamp_wood", "size": [0.67, 6.86, 3.24], "tris": 1250, "origin": "pole-base", "tags": ["valley", "lot"], "lights": {"positions": [[-0.0, 5.17, 1.97]], "aim": "down", "kind": "street lamp"}, "kb": 898, "credit": "Street Lamp Pack 1 (Sketchfab) - licensed by the user"},
  {"name": "lamp_arm", "size": [0.51, 7.6, 3.12], "tris": 804, "origin": "pole-base", "tags": ["valley", "lot", "heights"], "emissive": "Light", "lights": {"positions": [[-0.0, 7.21, 2.52]], "aim": "down", "kind": "street lamp"}, "kb": 37, "credit": "Street Lamp Set 1 - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "warehouse_quonset", "size": [19.22, 8.27, 27.44], "tris": 9648, "tags": ["lot", "building"], "kb": 1302, "credit": "Hangar 2 - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "boulder_a", "size": [2.24, 1.48, 3.36], "tris": 800, "tags": ["valley", "heights"], "kb": 499, "credit": "rock_moss_set_01 - Poly Haven (CC0)"},
  {"name": "boulder_b", "size": [2.14, 1.76, 1.96], "tris": 799, "tags": ["valley", "heights"], "kb": 498, "credit": "rock_moss_set_01 - Poly Haven (CC0)"},
  {"name": "boulder_c", "size": [2.65, 1.23, 3.27], "tris": 800, "tags": ["valley", "heights"], "kb": 501, "credit": "rock_moss_set_01 - Poly Haven (CC0)"},
  {"name": "redrock_a", "size": [8.06, 2.81, 3.94], "tris": 1500, "tags": ["redrock"], "kb": 871, "credit": "namaqualand_boulder_02 - Poly Haven (CC0)"},
  {"name": "redrock_c", "size": [12.26, 4.4, 16.99], "tris": 1499, "tags": ["redrock"], "kb": 3186, "note": "wide outcrop (non-uniformly scaled scan)", "credit": "namaqualand_boulder_02 - Poly Haven (CC0)"},
  {"name": "garage", "size": [10.3, 4.0, 9.27], "tris": 975, "tags": ["lot", "building"], "kb": 357, "credit": "Military Base Pack 1 - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "fuel_tank", "size": [5.19, 2.22, 1.76], "tris": 2999, "tags": ["lot", "ring"], "kb": 680, "credit": "Tank 2 - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "pine_a", "size": [6.76, 22.0, 6.48], "tris": 630, "tags": ["valley", "heights", "tree"], "alpha": "test", "kb": 621, "credit": "Tree Pack 1 - Southline Models library (source/licence not recorded: check before shipping)", "lod": "pine_a_lod"},
  {"name": "pine_b", "size": [9.27, 17.0, 9.27], "tris": 624, "tags": ["valley", "heights", "tree"], "alpha": "test", "kb": 621, "credit": "Tree Pack 1 - Southline Models library (source/licence not recorded: check before shipping)", "lod": "pine_b_lod"},
  {"name": "pine_c", "size": [6.29, 11.0, 5.82], "tris": 624, "tags": ["valley", "heights", "tree"], "alpha": "test", "kb": 620, "credit": "Tree Pack 1 - Southline Models library (source/licence not recorded: check before shipping)", "lod": "pine_c_lod"},
  {"name": "birch_autumn", "size": [6.69, 12.0, 7.75], "tris": 285, "tags": ["valley", "heights", "tree"], "alpha": "test", "kb": 176, "credit": "Tree Pack 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "pine_a_lod", "size": [5.21, 22.0, 5.18], "tris": 117, "tags": ["valley", "heights", "tree"], "alpha": "test", "kb": 438, "credit": "Tree Pack 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "pine_b_lod", "size": [7.9, 17.0, 7.9], "tris": 109, "tags": ["valley", "heights", "tree"], "alpha": "test", "kb": 438, "credit": "Tree Pack 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "pine_c_lod", "size": [2.95, 11.0, 2.98], "tris": 109, "tags": ["valley", "heights", "tree"], "alpha": "test", "kb": 438, "credit": "Tree Pack 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "conifer_card_a", "size": [7.46, 28.0, 7.2], "tris": 109, "tags": ["valley", "heights", "tree"], "alpha": "test", "kb": 438, "credit": "Tree Pack 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "conifer_card_b", "size": [6.53, 16.0, 6.53], "tris": 36, "tags": ["valley", "heights", "tree"], "alpha": "test", "kb": 435, "credit": "Tree Pack 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "oak", "size": [8.65, 10.03, 7.95], "tris": 2877, "tags": ["valley", "tree"], "alpha": "test", "kb": 1172, "credit": "Oak Tree 4 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "oak_autumn", "size": [10.28, 11.53, 9.23], "tris": 2877, "tags": ["valley", "tree"], "alpha": "test", "kb": 1179, "credit": "Oak Tree 4 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "oak_big", "size": [14.31, 12.01, 11.14], "tris": 1909, "tags": ["valley", "tree"], "alpha": "test", "kb": 748, "credit": "Oak Tree 3 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "billboard", "size": [11.07, 12.23, 3.68], "tris": 1655, "tags": ["lot", "valley", "redrock"], "face": {"material": "Face", "size": [11.07, 4.43], "faces": 2}, "kb": 240, "note": "advert panel = material 'Face' (UV 0..1, upright for three.js textures with default flipY): set .map / .emissiveMap", "credit": "Billboard 1 - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "redrock_b", "size": [7.67, 8.38, 10.29], "tris": 1500, "tags": ["redrock"], "kb": 3186, "note": "tall formation (non-uniformly scaled scan)", "credit": "namaqualand_boulder_02 - Poly Haven (CC0)"},
  {"name": "agave", "size": [1.5, 0.31, 1.49], "tris": 360, "tags": ["redrock", "plant"], "alpha": "test", "kb": 24, "credit": "Shrub 2 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "bush_dry", "size": [1.45, 1.2, 1.59], "tris": 244, "tags": ["redrock", "valley", "plant"], "alpha": "test", "alphaTest": 0.4, "kb": 264, "credit": "Shrub 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "guardrail", "size": [4.0, 0.77, 0.35], "tris": 90, "tags": ["valley", "heights", "barrier"], "emissive": "Reflector", "kb": 110, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "guardrail_end", "size": [4.0, 0.77, 0.35], "tris": 54, "tags": ["valley", "heights", "barrier"], "kb": 106, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "reflector_post", "size": [0.12, 1.05, 0.08], "tris": 35, "tags": ["valley", "heights"], "emissive": "Reflector", "kb": 5, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "snow_pole", "size": [0.06, 2.8, 0.06], "tris": 118, "tags": ["heights"], "emissive": "Reflector", "kb": 11, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "chevron_right", "size": [0.6, 1.95, 0.06], "tris": 14, "tags": ["sign"], "kb": 41, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "chevron_left", "size": [0.6, 1.95, 0.06], "tris": 14, "tags": ["sign"], "kb": 41, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "chevron_board_right", "size": [1.8, 1.95, 0.06], "tris": 24, "tags": ["sign"], "kb": 42, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "chevron_board_left", "size": [1.8, 1.95, 0.06], "tris": 24, "tags": ["sign"], "kb": 42, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "sign_curve_right", "size": [1.06, 2.27, 0.06], "tris": 14, "tags": ["sign"], "kb": 39, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "sign_curve_left", "size": [1.06, 2.27, 0.06], "tris": 14, "tags": ["sign"], "kb": 39, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "sign_winding", "size": [1.06, 2.27, 0.06], "tris": 14, "tags": ["sign"], "kb": 40, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "sign_speed", "size": [0.6, 2.27, 0.06], "tris": 14, "tags": ["sign"], "kb": 42, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "sign_slow", "size": [1.06, 2.27, 0.06], "tris": 14, "tags": ["sign"], "kb": 43, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "barrier_water_red", "size": [2.12, 0.95, 0.52], "tris": 198, "tags": ["lot", "barrier"], "kb": 15, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "barrier_water_white", "size": [2.12, 0.95, 0.52], "tris": 198, "tags": ["lot", "barrier"], "kb": 15, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "tyre", "size": [0.65, 0.21, 0.65], "tris": 440, "tags": ["lot"], "kb": 26, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "tyre_stack", "size": [0.67, 0.87, 0.69], "tris": 1760, "tags": ["lot"], "kb": 63, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "tyre_stack_tall", "size": [0.69, 1.31, 0.67], "tris": 2640, "tags": ["lot"], "kb": 88, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "light_mast", "size": [3.4, 18.0, 0.72], "tris": 200, "origin": "pole-base", "tags": ["lot", "lamp"], "emissive": "Lamp", "lights": {"positions": [[-1.25, 17.5, 0.3], [-0.42, 17.5, 0.3], [0.42, 17.5, 0.3], [1.25, 17.5, 0.3], [-1.25, 16.5, 0.3], [-0.42, 16.5, 0.3], [0.42, 16.5, 0.3], [1.25, 16.5, 0.3]], "aim": "forward (+Z) and 32 deg down", "kind": "floodlight"}, "kb": 118, "note": "floodlight heads face +Z", "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "light_pole_tech", "size": [0.36, 6.07, 1.18], "tris": 50, "origin": "pole-base", "tags": ["ring", "lamp"], "emissive": "Lamp", "lights": {"positions": [[0, 5.95, 0.5]], "aim": "down", "kind": "led bar"}, "kb": 62, "note": "LED strip + arm face +Z", "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "hazard_block", "size": [2.0, 0.86, 0.6], "tris": 42, "tags": ["ring", "barrier"], "kb": 230, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "barrier_metal", "size": [4.0, 0.9, 0.32], "tris": 92, "tags": ["ring", "barrier"], "kb": 225, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "sign_frame", "size": [6.05, 6.22, 0.6], "tris": 106, "tags": ["lot", "ring"], "emissive": "Face,Neon", "face": {"material": "Face", "size": [5.76, 2.76]}, "kb": 208, "note": "screen = material 'Face' (UV 0..1, emissive): set .map / .emissiveMap; border tubes = material 'Neon' (retint .emissive)", "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "wall_panel", "size": [4.0, 3.5, 1.6], "tris": 18, "tags": ["heights", "valley"], "kb": 403, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "cactus", "size": [2.1, 5.55, 0.5], "tris": 918, "tags": ["redrock", "plant"], "kb": 43, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "cactus_small", "size": [0.44, 3.5, 1.15], "tris": 500, "tags": ["redrock", "plant"], "kb": 28, "credit": "generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)"},
  {"name": "oak_big_autumn", "size": [14.31, 12.01, 11.14], "tris": 1909, "tags": ["valley", "tree"], "alpha": "test", "kb": 746, "credit": "Oak Tree 3 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "oak_big_gold", "size": [9.26, 10.51, 12.66], "tris": 1909, "tags": ["valley", "tree"], "alpha": "test", "kb": 751, "credit": "Oak Tree 3 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "oak_big_red", "size": [11.33, 9.51, 10.49], "tris": 1909, "tags": ["valley", "tree"], "alpha": "test", "kb": 739, "credit": "Oak Tree 3 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "bush", "size": [1.45, 1.2, 1.59], "tris": 244, "tags": ["valley", "heights", "plant"], "alpha": "test", "alphaTest": 0.4, "kb": 275, "credit": "Shrub 1 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "fern", "size": [0.55, 0.29, 0.61], "tris": 784, "tags": ["valley", "plant"], "alpha": "test", "alphaTest": 0.4, "kb": 105, "credit": "fern_02 - Poly Haven (CC0)"},
  {"name": "fern_b", "size": [0.57, 0.21, 0.59], "tris": 816, "tags": ["valley", "plant"], "alpha": "test", "alphaTest": 0.4, "kb": 106, "credit": "fern_02 - Poly Haven (CC0)"},
  {"name": "hangar_barrel", "size": [19.22, 8.27, 27.44], "tris": 9648, "tags": ["airfield", "building"], "kb": 2286, "credit": "Hangar 2 - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "hangar_arched", "size": [35.1, 10.06, 54.64], "tris": 5928, "tags": ["airfield", "building"], "kb": 2885, "credit": "Hangar 1 - Southline Models library (user-verified free for any use, Sketchfab download)"},
  {"name": "tower_dark", "size": [68.35, 105.03, 59.04], "tris": 11276, "tags": ["city"], "kb": 1078, "credit": "Building 14 - Southline Models library (source/licence not recorded: check before shipping)", "alpha": "test"},
  {"name": "tower_ribbed", "size": [69.56, 104.99, 42.81], "tris": 5999, "tags": ["city"], "kb": 293, "credit": "Building 22 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "tower_slim", "size": [66.66, 162.49, 51.3], "tris": 5999, "tags": ["city"], "kb": 714, "credit": "Building 10 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "tower_glass", "size": [60.99, 138.0, 44.28], "tris": 6000, "tags": ["city"], "kb": 399, "credit": "Building 24 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "tower_blue", "size": [59.91, 54.57, 50.77], "tris": 6887, "tags": ["city"], "kb": 2530, "credit": "Building 25 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "palm_coconut", "size": [4.68, 15.61, 4.88], "tris": 3444, "tags": ["island"], "kb": 424, "credit": "Palm Tree 2 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "palm_green", "size": [11.89, 22.8, 11.63], "tris": 2499, "tags": ["island"], "kb": 306, "credit": "Palm Tree 9 - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "banyan", "size": [12.25, 14.0, 11.26], "tris": 21428, "tags": ["island"], "kb": 1582, "credit": "Banyan Tree 1 - Southline Models library (source/licence not recorded: check before shipping)", "alpha": "test"},
  {"name": "tree_fluffy", "size": [26.83, 32.21, 30.7], "tris": 5000, "tags": ["sakura"], "kb": 1029, "credit": "Tree 1 - Southline Models library (source/licence not recorded: check before shipping)", "alpha": "test"},
  {"name": "torii", "size": [0.88, 8.5, 11.71], "tris": 1252, "tags": ["sakura"], "kb": 314, "credit": "japanese-torii-gate.zip (user download, Sketchfab)"},
  {"name": "stone_lantern", "size": [0.83, 1.9, 0.83], "tris": 1500, "tags": ["sakura"], "kb": 518, "credit": "japanese-stone-lantern.zip (user download, Sketchfab)"},
  {"name": "sakura_tree", "size": [7.74, 8.0, 7.7], "tris": 6000, "tags": ["sakura", "tree"], "alpha": "test", "kb": 508, "credit": "sakura-tree-01-low-poly-model.zip (user download, Sketchfab)"},
  {"name": "basalt_a", "size": [1.28, 1.0, 1.79], "tris": 900, "tags": ["island", "rock"], "kb": 1973, "credit": "boulder_01 - Poly Haven (CC0)"},
  {"name": "basalt_b", "size": [3.6, 2.61, 2.79], "tris": 1199, "tags": ["island", "rock"], "kb": 1830, "credit": "rock_face_01 - Poly Haven (CC0)"},
  {"name": "basalt_c", "size": [2.48, 1.11, 4.84], "tris": 900, "tags": ["island", "rock"], "kb": 1150, "credit": "rock_09 - Poly Haven (CC0)"},
  {"name": "basalt_shore", "size": [59.5, 3.24, 42.52], "tris": 5000, "tags": ["island", "rock"], "kb": 1745, "credit": "coast_rocks_01 - Poly Haven (CC0)"},
  {"name": "lavarock", "size": [1.52, 1.71, 2.79], "tris": 6000, "tags": ["island", "rock"], "kb": 1171, "credit": "vesicular lava rock photoscan (user download, DriftWorld_Incoming/model)"},
  {"name": "lavaflow", "size": [17.31, 1.65, 16.49], "tris": 16000, "tags": ["island", "rock"], "kb": 3488, "credit": "pahoehoe lava flow 3D scan (user download, DriftWorld_Incoming/lava-flow-pbr-3d-scan); [isl3] normal + roughness from the scan's height / specular maps"},
  {"name": "lavaflow_lod", "size": [17.3, 1.64, 16.47], "tris": 3999, "tags": ["island", "rock"], "kb": 1035, "credit": "pahoehoe lava flow 3D scan, far / road-cut version"},
  {"name": "lava_aa", "size": [1.34, 1.8, 1.3], "tris": 9000, "tags": ["island", "rock"], "kb": 2126, "credit": "lava rock scan (user download, DriftWorld_Incoming/lava-rock)"},
  {"name": "boat_trawler", "size": [6.7, 12.15, 15.8], "tris": 23997, "tags": ["island", "boat"], "kb": 2048, "credit": "Boat 6 - Wooden Fishing Trawler (Southline Models library, user download)"},
  {"name": "boat_yacht", "size": [8.21, 15.65, 40.33], "tris": 8534, "tags": ["island", "boat"], "kb": 641, "credit": "Boat 1 - Large Motor Yacht (Southline Models library, user download)"},
  {"name": "boulder_moss", "size": [4.83, 1.6, 4.95], "tris": 2399, "tags": ["coast", "sakura", "rock"], "kb": 1934, "credit": "mossy beach boulder photoscan (user download, DriftWorld_Incoming/mossy-beach-boulder-photoscan)"},
  {"name": "container_20", "size": [2.44, 2.58, 6.05], "tris": 12, "tags": ["harbor"], "kb": 1467, "credit": "Industrial Props Pack 1 Container_01 and Container_02, each with its own paint, rust and stencils, baked to one box with a two-variant atlas (tools/env/scripts/bake_container.py)", "note": "red rust-streaked box (Container_01); its UVs use the top half of the atlas: +0.5 on v gives container_20b"},
  {"name": "container_20b", "size": [2.44, 2.58, 6.05], "tris": 12, "tags": ["harbor"], "kb": 0, "of": "container_20", "uvShift": [0, 0.5], "credit": "Industrial Props Pack 1 Container_02 (blue), from container_20's atlas", "note": "derived: container_20's mesh with v + 0.5, same material and textures (no extra download)"},
  {"name": "car_suv", "size": [2.38, 1.92, 5.38], "tris": 8108, "tags": ["city", "car"], "kb": 476, "credit": "SUV 3 - Southline Models library (user-licensed)"},
  {"name": "car_van", "size": [2.39, 2.61, 6.12], "tris": 7183, "tags": ["city", "car"], "kb": 384, "credit": "Van 1 - Southline Models library (user-licensed)"},
  {"name": "car_sedan", "size": [2.02, 1.49, 4.74], "tris": 10701, "tags": ["city", "car"], "kb": 646, "credit": "Sedan 3 - Southline Models library (user-licensed)"},
  {"name": "car_hatch", "size": [2.09, 1.42, 4.46], "tris": 11831, "tags": ["city", "car"], "kb": 646, "credit": "Hatchback 1 - Southline Models library (user-licensed)"},
  {"name": "car_sedan2", "size": [2.0, 1.48, 4.65], "tris": 8273, "tags": ["city", "car"], "kb": 492, "credit": "Sedan 5 - Southline Models library (user-licensed)"},
  {"name": "fu_trashcan", "size": [0.94, 1.26, 0.94], "tris": 1500, "tags": ["city", "street"], "kb": 142, "credit": "Street Props Pack 1 - Southline Models library (user-licensed)"},
  {"name": "fu_trashsmall", "size": [0.6, 1.02, 0.6], "tris": 1200, "tags": ["city", "street"], "kb": 116, "credit": "Street Props Pack 1 - Southline Models library (user-licensed)"},
  {"name": "fu_bench", "size": [1.05, 1.08, 3.23], "tris": 2000, "tags": ["city", "street"], "kb": 237, "credit": "Street Props Pack 1 - Southline Models library (user-licensed)"},
  {"name": "fu_stormdrain", "size": [1.18, 0.04, 1.34], "tris": 600, "tags": ["city", "street"], "kb": 179, "credit": "Street Props Pack 1 - Southline Models library (user-licensed)"},
  {"name": "fu_dumpster", "size": [1.45, 1.48, 2.13], "tris": 2400, "tags": ["city", "street"], "kb": 260, "credit": "Street Props Pack 1 - Southline Models library (user-licensed)"},
  {"name": "fu_kiosk", "size": [1.12, 2.58, 0.51], "tris": 1400, "tags": ["city", "street"], "kb": 159, "credit": "Street Props Pack 2 - Southline Models library (user-licensed)"},
  {"name": "fu_bench2", "size": [2.89, 0.91, 1.67], "tris": 1799, "tags": ["city", "street"], "kb": 236, "credit": "Street Props Pack 2 - Southline Models library (user-licensed)"},
  {"name": "fu_clock", "size": [0.72, 3.89, 0.38], "tris": 2000, "tags": ["city", "street"], "kb": 113, "credit": "Street Props Pack 2 - Southline Models library (user-licensed)"},
  {"name": "fu_subway", "size": [8.56, 7.65, 8.37], "tris": 5000, "tags": ["city", "street"], "kb": 977, "credit": "Street Props Pack 2 - Southline Models library (user-licensed)", "alpha": "test"},
  {"name": "fu_planter", "size": [0.91, 0.76, 0.91], "tris": 162, "tags": ["city", "street"], "kb": 179, "credit": "Street Props Pack 2 - Southline Models library (user-licensed)"},
  {"name": "fu_parking", "size": [2.2, 3.83, 0.17], "tris": 98, "tags": ["city", "street"], "kb": 75, "credit": "Street Props Pack 2 - Southline Models library (user-licensed)"},
  {"name": "fu_pole", "size": [3.83, 11.5, 0.67], "tris": 1600, "tags": ["city", "street"], "kb": 86, "credit": "Utility Pole 1 - Southline Models library (user-licensed)"},
  {"name": "fu_mailbox", "size": [0.75, 1.25, 0.71], "tris": 1500, "tags": ["city", "street"], "kb": 55, "credit": "Mailbox 3 - Southline Models library (user-licensed)"},
  {"name": "bld_sf1", "size": [5.2, 7.48, 3.12], "tris": 5998, "tags": ["city", "building"], "kb": 2212, "credit": "Storefront 1 - Blue-Gray Two-Story Bookshop Front With Hanging Signs - Southline Models library (user-licensed)", "alpha": "test"},
  {"name": "bld_b23", "size": [19.19, 14.47, 21.93], "tris": 11999, "tags": ["city", "building"], "kb": 1907, "credit": "Building 23 - Green Stucco Five-Story Apartment With Orange Base - Southline Models library (user-licensed)"},
  {"name": "sg_stop", "size": [0.75, 2.9, 0.06], "tris": 80, "tags": ["city", "sign"], "kb": 110, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "sg_speed", "size": [0.65, 2.9, 0.06], "tris": 96, "tags": ["city", "sign"], "kb": 110, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "sg_oneway", "size": [1.49, 2.9, 0.06], "tris": 148, "tags": ["city", "sign"], "kb": 113, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "sg_noparking", "size": [0.51, 2.9, 0.06], "tris": 96, "tags": ["city", "sign"], "kb": 110, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "sg_donotenter", "size": [0.64, 2.9, 0.06], "tris": 96, "tags": ["city", "sign"], "kb": 110, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "sg_nouturn", "size": [0.65, 2.9, 0.06], "tris": 96, "tags": ["city", "sign"], "kb": 110, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "sg_signal", "size": [0.89, 2.9, 0.06], "tris": 96, "tags": ["city", "sign"], "kb": 111, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "sg_pedestrian", "size": [0.89, 2.9, 0.06], "tris": 96, "tags": ["city", "sign"], "kb": 111, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "sg_slow", "size": [0.94, 2.9, 0.06], "tris": 96, "tags": ["city", "sign"], "kb": 110, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "sg_chevron", "size": [0.53, 2.9, 0.06], "tris": 96, "tags": ["city", "sign"], "kb": 110, "credit": "Sign Set 6 - Southline Models library (user-licensed)"},
  {"name": "st_dockbollard", "size": [1.05, 0.62, 0.98], "tris": 1999, "tags": ["harbor"], "kb": 174, "credit": "Bollard 1 - Southline Models library (user-licensed)"},
  {"name": "bld_off4", "size": [32.0, 23.76, 31.37], "tris": 2012, "tags": ["city", "building"], "kb": 276, "credit": "Office Building 4 - Seven-Story Dark Grid Block With Roof Plant Boxes - Southline Models library (user-licensed)"},
  {"name": "bld_off5", "size": [65.51, 29.23, 56.62], "tris": 1702, "tags": ["city", "building"], "kb": 274, "credit": "Office Building 5 - Angular Dark Office Block With Shop Strip Base - Southline Models library (user-licensed)", "alpha": "test"},
  {"name": "bld_off6", "size": [32.0, 49.45, 33.29], "tris": 1893, "tags": ["city", "building"], "kb": 301, "credit": "Office Building 6 - Tall Stepped Dark Mid-Rise With Curved Corner - Southline Models library (user-licensed)"},
  {"name": "bld_off9", "size": [15.12, 14.0, 36.12], "tris": 132, "tags": ["city", "building"], "kb": 426, "credit": "Office Building 9 - Cheap Four-Story Glass Strip Office - Southline Models library (user-licensed)"},
  {"name": "bld_off7", "size": [43.2, 50.21, 43.2], "tris": 8708, "tags": ["city", "building"], "kb": 926, "credit": "Office Building 7 - Black Glass Fourteen-Story With Light Podium And Plaza Slab - Southline Models library (user-licensed)", "alpha": "test"},
  {"name": "bld_off11", "size": [56.0, 122.47, 40.0], "tris": 3954, "tags": ["city", "building"], "kb": 273, "credit": "Office Building 11 - Stepped Art Deco Stripe Tower - Southline Models library (user-licensed)"},
  {"name": "bld_b28", "size": [31.27, 10.57, 23.61], "tris": 3784, "tags": ["city", "building"], "kb": 370, "credit": "Building 28 - Dark Grimy Brick Two-Story Fire Station With Roof Units - Southline Models library (user-licensed)"},
  {"name": "bld_b18", "size": [86.7, 90.0, 86.7], "tris": 3994, "tags": ["city", "building"], "kb": 2367, "credit": "Building 18 - Weathered Concrete High-Rise On Round Base - Southline Models library (user-licensed)"},
  {"name": "bld_sf6", "size": [9.0, 5.68, 12.29], "tris": 3199, "tags": ["city", "building"], "kb": 2457, "credit": "Storefront 6 - Small Brick Gun Shop With Barred Windows And Roof Units - Southline Models library (user-licensed)"},
  {"name": "st_lamp", "size": [2.15, 6.2, 0.57], "tris": 1476, "tags": ["city", "lamp"], "kb": 77, "credit": "Street Lamp Set 1 - Southline Models library (user-licensed)"},
  {"name": "st_lamp2", "size": [2.41, 6.2, 0.71], "tris": 1204, "tags": ["city", "lamp"], "kb": 61, "credit": "Street Lamp Set 1 - Southline Models library (user-licensed)"},
  {"name": "st_signal", "size": [5.5, 7.76, 1.68], "tris": 5879, "tags": ["city"], "kb": 468, "credit": "Traffic Light 1 - Southline Models library (user-licensed)"},
  {"name": "st_hydrant", "size": [0.43, 0.78, 0.42], "tris": 1167, "tags": ["city"], "kb": 219, "credit": "Fire Hydrant 1 - Southline Models library (user-licensed)"},
  {"name": "st_meter", "size": [0.19, 1.45, 0.19], "tris": 1399, "tags": ["city"], "kb": 157, "credit": "Parking Meter 2 - Southline Models library (user-licensed)", "alpha": "test"},
  {"name": "st_shelter", "size": [1.99, 3.19, 8.84], "tris": 2748, "tags": ["city"], "kb": 516, "credit": "Bus Shelter 2 - Southline Models library (user-licensed)"},
  {"name": "st_manhole", "size": [0.69, 0.07, 0.69], "tris": 499, "tags": ["city"], "kb": 185, "credit": "Manhole 4 - Southline Models library (user-licensed)"},
  {"name": "st_barricade", "size": [1.04, 1.55, 1.85], "tris": 2500, "tags": ["city", "barrier"], "kb": 518, "credit": "Sign Set 7 - Southline Models library (user-licensed)"},
  {"name": "palm_fan", "size": [3.15, 16.98, 3.31], "tris": 4802, "tags": ["coast", "tree"], "kb": 400, "credit": "Fan Palm 7 - Mexican Fan Palm HD (Washingtonia robusta, LOD3) - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "house_coast", "size": [9.84, 7.06, 8.06], "tris": 6999, "tags": ["coast", "building"], "kb": 1400, "credit": "Building 26 - Blue Two-Story Gabled House With Porch (siding recoloured cream) - Southline Models library (source/licence not recorded: check before shipping)"},
  {"name": "cherry_a", "size": [10.12, 8.5, 10.05], "tris": 9067, "tags": ["sakura", "tree"], "alpha": "test", "alphaTest": 0.3, "kb": 1415, "credit": "cherry-blossom-trees.zip (user download, licensed by the user)"},
  {"name": "cherry_b", "size": [9.15, 8.0, 8.73], "tris": 10804, "tags": ["sakura", "tree"], "alpha": "test", "alphaTest": 0.3, "kb": 1514, "credit": "cherry-blossom-trees.zip (user download, licensed by the user)"},
  {"name": "cherry_big", "size": [15.97, 11.5, 13.51], "tris": 18815, "tags": ["sakura", "tree"], "alpha": "test", "alphaTest": 0.3, "kb": 2023, "credit": "cherry-blossom-trees.zip (user download, licensed by the user)"},
  {"name": "palm_cal", "size": [5.31, 14.5, 5.29], "tris": 7499, "tags": ["coast", "island", "city", "tree"], "kb": 433, "credit": "realistic-hd-california-fan-palm-2025 (Washingtonia filifera HD, LOD3) (user download, licensed by the user)"},
  {"name": "palm_cal_b", "size": [5.35, 14.0, 5.29], "tris": 7499, "tags": ["coast", "island", "city", "tree"], "kb": 435, "credit": "realistic-hd-california-fan-palm-2525 (Washingtonia filifera HD, curved, LOD3) (user download, licensed by the user)"},
  {"name": "palm_mex", "size": [3.91, 13.99, 3.88], "tris": 8776, "tags": ["coast", "island", "city", "tree"], "kb": 541, "credit": "realistic-hd-mexican-fan-palm-810 (Washingtonia robusta HD V2, LOD3) (user download, licensed by the user)"},
  {"name": "palm_mex_tall", "size": [3.65, 19.47, 3.85], "tris": 8804, "tags": ["coast", "island", "city", "tree"], "kb": 562, "credit": "realistic-hd-mexican-fan-palm-1010 (Washingtonia robusta HD V2, LOD3) (user download, licensed by the user)"},
  {"name": "palm_cal_lod", "size": [5.33, 14.52, 5.28], "tris": 1600, "tags": ["coast", "island", "city", "lod"], "lodOf": "palm_cal", "kb": 145, "credit": "realistic-hd-california-fan-palm-2025 (Washingtonia filifera HD, LOD3) (user download, licensed by the user)"},
  {"name": "palm_cal_b_lod", "size": [5.35, 14.03, 5.29], "tris": 1600, "tags": ["coast", "island", "city", "lod"], "lodOf": "palm_cal_b", "kb": 143, "credit": "realistic-hd-california-fan-palm-2525 (Washingtonia filifera HD, curved, LOD3) (user download, licensed by the user)"},
  {"name": "palm_mex_lod", "size": [3.8, 13.92, 3.71], "tris": 1367, "tags": ["coast", "island", "city", "lod"], "lodOf": "palm_mex", "kb": 169, "credit": "realistic-hd-mexican-fan-palm-810 (Washingtonia robusta HD V2, LOD3) (user download, licensed by the user)"},
  {"name": "palm_mex_tall_lod", "size": [3.51, 19.44, 3.62], "tris": 1403, "tags": ["coast", "island", "city", "lod"], "lodOf": "palm_mex_tall", "kb": 172, "credit": "realistic-hd-mexican-fan-palm-1010 (Washingtonia robusta HD V2, LOD3) (user download, licensed by the user)"},
  {"name": "crane_mhc", "size": [12.3, 48.82, 56.38], "tris": 53095, "origin": "base-centre", "tags": ["harbor"], "kb": 6185, "note": "origin at the centre of the portal base; boom toward +Z (reach ~58 m, tower top 48.8 m)", "credit": "harbor-crane.zip (user download, licensed by the user)"},
  {"name": "container_q", "size": [2.43, 2.59, 6.02], "tris": 12, "tags": ["harbor", "lot", "ring"], "kb": 3289, "note": "red livery; its UVs use the top-left quadrant of the atlas: +0.5 on u = green (container_qg), +0.5 on v = white (container_qw), both = blue (container_qb)", "credit": "shipping-containers.zip (user download, licensed by the user): one 12-triangle 20 ft box with Red / Green / White / Blue PBR sets, shipping-line names painted out (clean_container_tex.py), baked to a 2x2 livery atlas (build_container_quad.py)"},
  {"name": "container_qg", "size": [2.43, 2.59, 6.02], "tris": 12, "tags": ["harbor", "lot", "ring"], "kb": 0, "of": "container_q", "uvShift": [0.5, 0.0], "credit": "shipping-containers.zip (user download, licensed by the user): one 12-triangle 20 ft box with Red / Green / White / Blue PBR sets, shipping-line names painted out (clean_container_tex.py), baked to a 2x2 livery atlas (build_container_quad.py)", "note": "derived: container_q with u + 0.5 (green livery), same material"},
  {"name": "container_qw", "size": [2.43, 2.59, 6.02], "tris": 12, "tags": ["harbor", "lot", "ring"], "kb": 0, "of": "container_q", "uvShift": [0.0, 0.5], "credit": "shipping-containers.zip (user download, licensed by the user): one 12-triangle 20 ft box with Red / Green / White / Blue PBR sets, shipping-line names painted out (clean_container_tex.py), baked to a 2x2 livery atlas (build_container_quad.py)", "note": "derived: container_q with v + 0.5 (white livery)"},
  {"name": "container_qb", "size": [2.43, 2.59, 6.02], "tris": 12, "tags": ["harbor", "lot", "ring"], "kb": 0, "of": "container_q", "uvShift": [0.5, 0.5], "credit": "shipping-containers.zip (user download, licensed by the user): one 12-triangle 20 ft box with Red / Green / White / Blue PBR sets, shipping-line names painted out (clean_container_tex.py), baked to a 2x2 livery atlas (build_container_quad.py)", "note": "derived: container_q with u and v + 0.5 (blue livery)"},
  {"name": "nav_buoy", "size": [2.0, 5.34, 2.0], "tris": 3500, "tags": ["harbor", "coast"], "kb": 912, "note": "origin = keel bottom; waterline ~1.1 m up (sink it by that)", "credit": "harbor-navigation-buoy.zip (user download, licensed by the user)"},
  {"name": "lighthouse", "size": [46.12, 40.0, 22.37], "tris": 11999, "tags": ["coast", "building"], "alpha": "test", "emissive": "Glass", "lights": {"positions": [[7.58, 35.72, -1.18]], "aim": "down", "kind": "lighthouse"}, "kb": 1163, "credit": "lighthouse.zip (user download, licensed by the user)"},
  {"name": "flower_bush", "size": [1.8, 1.72, 1.8], "tris": 8, "tags": ["island", "plant"], "alpha": "test", "alphaTest": 0.35, "kb": 136, "note": "crossed-card red hibiscus shrub (4 cards); the crown fills the lower ~65% of the card", "credit": "Hibiscus 1 - Realistic HD Chinese Hibiscus Shrub (LOD1 crown baked to a two-view card atlas by render_card.py, extra blossoms by bloom_card.py) - Southline Models library (licensed by the user)"},
  {"name": "bld_gridtower", "size": [60.83, 212.0, 96.85], "tris": 16000, "tags": ["city", "building"], "alpha": "test", "kb": 1413, "credit": "Office Building 1 - Tall Black Grid Glass Tower - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "bld_redband", "size": [59.28, 105.81, 56.44], "tris": 12000, "tags": ["city", "building"], "alpha": "test", "kb": 946, "credit": "red band tower - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "bld_podium", "size": [94.97, 152.53, 94.97], "tris": 8924, "tags": ["city", "building"], "kb": 771, "credit": "Building 9 - Tall Podium Skyscraper - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "bld_oldbrick", "size": [24.73, 40.05, 39.96], "tris": 6817, "tags": ["city", "building"], "kb": 1007, "credit": "Office Building 10 - Old Brick And Orange Panel towers - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "bld_concrete", "size": [43.08, 85.63, 29.28], "tris": 842, "tags": ["city", "building"], "kb": 1180, "credit": "concrete tower - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "bld_v3_oldbrick", "size": [17.45, 8.08, 17.45], "tris": 16842, "tags": ["city", "building"], "kb": 5231, "credit": "old-brick-building - Sketchfab download delivered by the user, Dec 5 2026 (licence not stated in the archive) [cityv2]"},
  {"name": "bld_v3_citadel", "size": [40.29, 82.0, 40.29], "tris": 33632, "tags": ["city", "building"], "kb": 4123, "credit": "art-deco-citadel - Sketchfab download delivered by the user, Dec 5 2026 (licence not stated in the archive) [cityv2]"},
  {"name": "bld_diner", "size": [31.5, 5.8, 11.2], "tris": 3415, "tags": ["city", "harbor", "building"], "kb": 381, "credit": "Diner 3 - Long Low Strip Diner - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "bld_motel", "size": [50.33, 12.83, 42.64], "tris": 9000, "tags": ["city", "building"], "kb": 967, "credit": "Motel 2 - Two-Building Roadside Motel - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "bld_gas", "size": [48.41, 10.56, 24.45], "tris": 6679, "tags": ["city", "building"], "alpha": "test", "kb": 468, "credit": "Gas Station 1 - Canopy Station With Convenience Store (fictional FUEL 24) - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "bld_hotel", "size": [67.65, 150.24, 45.3], "tris": 20000, "tags": ["city", "building"], "alpha": "test", "kb": 2481, "credit": "Hotel 1 - Tall Beige Tower - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "bld_duplex", "size": [10.2, 8.03, 16.93], "tris": 4841, "tags": ["city", "building"], "kb": 1148, "credit": "brick duplex - Southline Models library via pages-gta6 web set (user-licensed)"},
  {"name": "wharf", "size": [24.04, 3.05, 23.93], "tris": 14000, "tags": ["harbor", "coast"], "kb": 2925, "credit": "the-wharf-fishing-harbor-wood-39-mb (user download, licensed by the user)"},
  {"name": "bld_cafe", "size": [29.09, 14.04, 28.89], "tris": 15999, "tags": ["harbor", "building"], "kb": 2892, "note": "the front (harbor sign, windows, benches) is the model -X side", "credit": "harbor-breakfast-building.zip (user download, licensed by the user)"},
  {"name": "sak_cagelamp", "size": [1.06, 0.16, 0.31], "tris": 2036, "origin": "mount-face", "tags": ["sakura", "lamp"], "emissive": "CageLamp", "kb": 856, "credit": "Ceiling Lamp 1 - Caged Fluorescent Ceiling Light (Southline Models library, user download)"},
  {"name": "sak_mirror", "size": [0.9, 3.28, 0.37], "tris": 6139, "origin": "pole-base", "tags": ["sakura", "sign", "mirror"], "alpha": "test", "kb": 183, "credit": "Japanese Road Signs Pack (28 road signs and more), user download; warning faces generated (sakura_sign_tex.py)"},
  {"name": "sak_mirror_b", "size": [0.82, 3.36, 0.63], "tris": 8085, "origin": "pole-base", "tags": ["sakura", "sign", "mirror"], "alpha": "test", "kb": 244, "credit": "Japanese Road Signs Pack (28 road signs and more), user download; warning faces generated (sakura_sign_tex.py)"},
  {"name": "sak_warn_r", "size": [0.85, 2.73, 0.16], "tris": 1780, "origin": "pole-base", "tags": ["sakura", "sign", "warning"], "alpha": "test", "kb": 232, "credit": "Japanese Road Signs Pack (28 road signs and more), user download; warning faces generated (sakura_sign_tex.py)"},
  {"name": "sak_warn_l", "size": [0.85, 2.73, 0.16], "tris": 1780, "origin": "pole-base", "tags": ["sakura", "sign", "warning"], "alpha": "test", "kb": 232, "credit": "Japanese Road Signs Pack (28 road signs and more), user download; warning faces generated (sakura_sign_tex.py)"},
  {"name": "sak_warn_w", "size": [0.85, 2.73, 0.16], "tris": 1780, "origin": "pole-base", "tags": ["sakura", "sign", "warning"], "alpha": "test", "kb": 232, "credit": "Japanese Road Signs Pack (28 road signs and more), user download; warning faces generated (sakura_sign_tex.py)"},
  {"name": "sak_arrow_r", "size": [0.55, 1.42, 0.07], "tris": 68, "origin": "pole-base", "tags": ["sakura", "sign", "arrow"], "alpha": "test", "kb": 173, "credit": "Japanese Road Signs Pack (28 road signs and more), user download; warning faces generated (sakura_sign_tex.py)"},
  {"name": "sak_arrow_l", "size": [0.55, 1.42, 0.07], "tris": 68, "origin": "pole-base", "tags": ["sakura", "sign", "arrow"], "alpha": "test", "kb": 173, "credit": "Japanese Road Signs Pack (28 road signs and more), user download; warning faces generated (sakura_sign_tex.py)"},
  {"name": "lava_aa2", "size": [4.0, 1.4, 3.96], "tris": 13996, "tags": ["island", "rock"], "kb": 1021, "credit": "aa lava rock photoscan (user download, DriftWorld_Incoming/aa-lava-rock)"},
  {"name": "lava_aa2_lod", "size": [4.0, 1.39, 3.96], "tris": 2196, "tags": ["island", "rock"], "kb": 285, "credit": "aa lava rock photoscan (user download, DriftWorld_Incoming/aa-lava-rock), far version"},
  {"name": "lavarock_hd", "size": [1.52, 1.7, 2.79], "tris": 14000, "tags": ["island", "rock"], "kb": 1393, "credit": "vesicular lava rock photoscan (user download, DriftWorld_Incoming/lava-rock)"},
  {"name": "lavarock_hd_lod", "size": [1.51, 1.71, 2.78], "tris": 2499, "tags": ["island", "rock"], "kb": 402, "credit": "vesicular lava rock photoscan (user download, DriftWorld_Incoming/lava-rock), far version"},
  {"name": "basalt_shore_hd", "size": [59.5, 3.28, 42.52], "tris": 24000, "tags": ["island", "rock"], "kb": 2233, "credit": "coast_rocks_01 - Poly Haven (CC0), 24k-triangle version"},
  /*PROPS-END*/
];
// [rr] Red Rock scrub, kept out of the generated block above (tools/env/scripts/build_redrock_props.py)
PROPS.push(
  { name: 'rr_sage', size: [0.78, 1.0, 0.91], tris: 2684, tags: ['redrock', 'plant'], alpha: 'test', kb: 190, credit: 'wild_rooibos_bush (LOD d) - Poly Haven (CC0)' },
  { name: 'rr_sage_lo', size: [0.91, 1.0, 0.54], tris: 1193, tags: ['redrock', 'plant'], alpha: 'test', kb: 119, credit: 'wild_rooibos_bush (LOD e) - Poly Haven (CC0)' },
);
// [imp]-BEGIN the December downloads (tools/env/scripts/build_import_props.py, written by register_import_props.py)
PROPS.push(
  {"name": "jp_speed40", "size": [0.55, 2.57, 0.15], "tris": 1498, "tags": ["sakura", "sign"], "kb": 155, "credit": "japanese-road-signs-28-road-signs-and-more (user download, licensed by the user)", "note": "Japanese regulatory sign 323 (max speed 40) on its 2.5 m pole; face toward +Z, origin at the pole base"},
  {"name": "jp_speed50", "size": [0.55, 2.57, 0.15], "tris": 1494, "tags": ["sakura", "sign"], "kb": 150, "credit": "japanese-road-signs-28-road-signs-and-more (user download, licensed by the user)", "note": "max speed 50; face +Z, origin pole base"},
  {"name": "jp_speed60", "size": [0.55, 2.57, 0.15], "tris": 1502, "tags": ["sakura", "sign"], "kb": 150, "credit": "japanese-road-signs-28-road-signs-and-more (user download, licensed by the user)", "note": "max speed 60; face +Z, origin pole base"},
  {"name": "jp_noentry", "size": [0.55, 2.57, 0.15], "tris": 1494, "tags": ["sakura", "sign"], "kb": 429, "credit": "japanese-road-signs-28-road-signs-and-more (user download, licensed by the user)", "note": "no entry (303); face +Z, origin pole base"},
  {"name": "jp_stop", "size": [0.51, 2.5, 0.14], "tris": 1246, "tags": ["sakura", "sign"], "kb": 144, "credit": "japanese-road-signs-28-road-signs-and-more (user download, licensed by the user)", "note": "tomare / STOP inverted triangle (330-A); face +Z, origin pole base"},
  {"name": "jp_slow", "size": [0.51, 2.5, 0.14], "tris": 1244, "tags": ["sakura", "sign"], "kb": 146, "credit": "japanese-road-signs-28-road-signs-and-more (user download, licensed by the user)", "note": "jokou / SLOW inverted triangle (329-A); face +Z, origin pole base"},
  {"name": "ship_container", "size": [29.35, 44.26, 180.0], "tris": 59991, "tags": ["harbor", "ship"], "kb": 2466, "credit": "cargo-ship-09 (Cargo Ship 09) (user download, licensed by the user)", "origin": "keel-centre"},
  {"name": "ship_coaster", "size": [14.71, 26.55, 95.0], "tris": 7374, "tags": ["harbor", "ship"], "kb": 874, "credit": "cargo-ship-v2-pbr (user download, licensed by the user)", "origin": "keel-centre"},
  {"name": "boat_fishing_hy", "size": [4.8, 6.75, 13.1], "tris": 9000, "tags": ["harbor", "boat"], "kb": 1735, "credit": "fishing-boat (1) (fishboat.FBX, a weathered trawler; maker placard painted out) (user download, licensed by the user)", "origin": "keel-centre", "note": "[harb2] bow +Z, keel at y 0, ~1.7 m draft"},
  {"name": "harbor_rtg", "size": [27.27, 21.87, 12.4], "tris": 4234, "tags": ["harbor", "crane"], "kb": 1520, "credit": "periphery pack (periphery_sketchfab.glb, c_rtg) (user download, licensed by the user)", "origin": "ground-centre", "note": "[harb3] rubber-tyred gantry, real size: 27.3 m across the legs (local X), 12.4 m wheelbase (Z)"},
  {"name": "harbor_reach", "size": [12.4, 8.0, 11.32], "tris": 2176, "tags": ["harbor", "vehicle"], "kb": 1383, "credit": "periphery pack (periphery_sketchfab.glb, c_reach) (user download, licensed by the user)", "origin": "ground-centre", "note": "[harb3] reach stacker, real size"},
  {"name": "cont_tank20", "size": [2.438, 2.591, 6.058], "tris": 356, "tags": ["harbor", "container"], "kb": 1173, "credit": "periphery pack (periphery_sketchfab.glb, c20tank; owner names and emblems painted out) (user download, licensed by the user)", "origin": "ground-centre"},
  {"name": "cont_ot20", "size": [2.438, 2.591, 6.058], "tris": 358, "tags": ["harbor", "container"], "kb": 1172, "credit": "periphery pack (periphery_sketchfab.glb, c20ot; owner names and emblems painted out) (user download, licensed by the user)", "origin": "ground-centre"},
  {"name": "bollard_steel", "size": [0.34, 1.22, 0.35], "tris": 2472, "tags": ["harbor", "city", "street"], "kb": 816, "credit": "industrial-traffic-barrier-pole-game-ready (user download, licensed by the user)", "note": "galvanised steel safety bollard on a base plate, 1.2 m"},
  {"name": "sag_a", "size": [2.67, 7.94, 2.31], "tris": 3604, "tags": ["redrock", "tree", "cactus"], "kb": 525, "credit": "realistic-hd-saguaro-cactus-530 (Carnegiea gigantea HD, Standard, many arms, LOD2, flowers dropped) (user download, licensed by the user)"},
  {"name": "sag_b", "size": [3.24, 7.6, 2.64], "tris": 2348, "tags": ["redrock", "tree", "cactus"], "kb": 490, "credit": "realistic-hd-saguaro-cactus-2030 (Carnegiea gigantea HD, Standard, LOD2, flowers dropped) (user download, licensed by the user)"},
  {"name": "sag_c", "size": [1.57, 6.05, 1.68], "tris": 2114, "tags": ["redrock", "tree", "cactus"], "kb": 463, "credit": "realistic-hd-saguaro-cactus-2930 (Carnegiea gigantea HD, Western, LOD2, flowers dropped) (user download, licensed by the user)"},
  {"name": "sag_d", "size": [2.38, 5.77, 2.03], "tris": 2570, "tags": ["redrock", "tree", "cactus"], "kb": 477, "credit": "realistic-hd-saguaro-cactus-1930 (Carnegiea gigantea HD, Standard, LOD2, flowers dropped) (user download, licensed by the user)"},
  {"name": "sag_e", "size": [1.71, 5.35, 1.23], "tris": 1584, "tags": ["redrock", "tree", "cactus"], "kb": 448, "credit": "realistic-hd-saguaro-cactus-1430 (Carnegiea gigantea HD, Western, LOD2, flowers dropped) (user download, licensed by the user)"},
  {"name": "sag_f", "size": [0.63, 2.84, 0.47], "tris": 778, "tags": ["redrock", "tree", "cactus"], "kb": 368, "credit": "realistic-hd-saguaro-cactus-2730 (Carnegiea gigantea HD, Western, young, LOD2, flowers dropped) (user download, licensed by the user)"},
  {"name": "sag_g", "size": [0.25, 2.39, 0.25], "tris": 374, "tags": ["redrock", "tree", "cactus"], "kb": 189, "credit": "realistic-hd-saguaro-cactus-730 (Carnegiea gigantea HD, Totem, young spear, LOD2, flowers dropped) (user download, licensed by the user)"},
  {"name": "cactus_young", "size": [0.92, 2.6, 0.39], "tris": 2600, "tags": ["redrock", "plant", "cactus"], "kb": 652, "credit": "cactus (Cactus.glb) (user download, licensed by the user)"},
  {"name": "cactus_organ", "size": [0.67, 2.3, 1.02], "tris": 2477, "tags": ["redrock", "plant", "cactus"], "kb": 508, "credit": "realistic-saguaro-cactus-1-3d-model-free (Meshy AI \"Desert Sentinel\") (user download, licensed by the user)"},
  {"name": "juniper", "size": [2.25, 3.8, 2.33], "tris": 2616, "tags": ["redrock", "tree"], "kb": 680, "credit": "juniper (Tree IT, ASCII FBX 6 read by fbx6_to_obj.py) (user download, licensed by the user)", "note": "leaf cards: material leaves_*, alpha-tested"},
  {"name": "rr_sagebrush", "size": [1.03, 1.05, 0.67], "tris": 1120, "tags": ["redrock", "plant"], "kb": 158, "credit": "dried-sagebrush (dried sagebrush.blend, 6 sprigs arranged into a clump) (user download, licensed by the user)"},
);
// [imp]-END
// [new2]-BEGIN the newest map models (tools/env/scripts/build_new2_props.py, written by register_new2_props.py)
PROPS.push(
  {"name": "jet_phenom", "size": [15.43, 4.73, 16.2], "tris": 31999, "tags": ["airfield", "aircraft"], "kb": 1920, "lod": "jet_phenom_lod", "credit": "embraer-phenom-300-private-jet-full-interior (user download, licensed by the user)", "note": "light business jet at real size, cabin stripped, airstair down on the left; nose +Z, origin ground / footprint centre"},
  {"name": "jet_phenom_lod", "size": [15.43, 4.73, 16.18], "tris": 7999, "tags": ["airfield", "aircraft", "lod"], "kb": 572, "lodOf": "jet_phenom", "credit": "embraer-phenom-300-private-jet-full-interior (user download, licensed by the user)"},
  {"name": "jet_eclipse", "size": [11.6, 3.29, 10.4], "tris": 23915, "tags": ["airfield", "aircraft"], "kb": 1315, "lod": "jet_eclipse_lod", "credit": "eclipse-550-se (user download, licensed by the user)", "note": "very light jet, registration painted out, cabin stripped; nose +Z"},
  {"name": "jet_eclipse_lod", "size": [11.65, 3.3, 9.72], "tris": 13099, "tags": ["airfield", "aircraft", "lod"], "kb": 809, "lodOf": "jet_eclipse", "credit": "eclipse-550-se (user download, licensed by the user)"},
  {"name": "plane_light", "size": [12.7, 2.83, 9.28], "tris": 13997, "tags": ["airfield", "aircraft"], "kb": 935, "lod": "plane_light_lod", "credit": "plane (planedone.fbx) (user download, licensed by the user)", "note": "single-engine high-wing light plane, cabin stripped; nose +Z"},
  {"name": "plane_light_lod", "size": [12.7, 2.83, 9.28], "tris": 2999, "tags": ["airfield", "aircraft", "lod"], "kb": 274, "lodOf": "plane_light", "credit": "plane (planedone.fbx) (user download, licensed by the user)"},
  {"name": "gse_catering", "size": [2.75, 3.42, 9.13], "tris": 11999, "tags": ["airfield", "vehicle"], "kb": 881, "credit": "Airport Truck 1 (catering hi-lift truck) - Southline Models library (the other game; user-verified free for any use)", "note": "badge and maker labels painted out; front +Z"},
  {"name": "gse_bagcart", "size": [2.06, 2.79, 4.12], "tris": 1970, "tags": ["airfield", "vehicle"], "kb": 132, "credit": "Baggage Cart 1 (enclosed baggage dolly) - Southline Models library (the other game; user-verified free for any use)"},
  {"name": "arch_longbow", "size": [119.2, 49.33, 78.64], "tris": 45000, "tags": ["redrock", "rock", "landmark"], "kb": 5443, "lod": "arch_longbow_lod", "credit": "longbow-arch (photogrammetry scan) (user download, licensed by the user)", "note": "alcove arch with its slickrock slope, 119 x 79 m, 49 m high; arch faces +Z"},
  {"name": "arch_longbow_lod", "size": [119.21, 49.32, 78.64], "tris": 8999, "tags": ["redrock", "rock", "lod"], "kb": 1086, "lodOf": "arch_longbow", "credit": "longbow-arch (user download, licensed by the user)"},
  {"name": "arch_arsenic", "size": [25.81, 26.28, 10.25], "tris": 23999, "tags": ["redrock", "rock", "landmark"], "kb": 3126, "lod": "arch_arsenic_lod", "credit": "arsenic-arch (photogrammetry scan) (user download, licensed by the user)", "note": "one-sided 26 m cliff face with an arch window, double sided; face +Z, set it against a riser"},
  {"name": "arch_arsenic_lod", "size": [25.81, 26.28, 10.25], "tris": 5999, "tags": ["redrock", "rock", "lod"], "kb": 791, "lodOf": "arch_arsenic", "credit": "arsenic-arch (user download, licensed by the user)"},
  {"name": "neon_open", "size": [1.11, 1.7, 0.15], "tris": 2600, "tags": ["city", "sign", "neon"], "kb": 342, "emissive": "Body", "credit": "neon-sign (neon_sign.fbx) (user download, licensed by the user)", "note": "projecting blade sign, OPEN on a chili pepper, emission map; mounting rods on +X"},
  {"name": "city_lime", "size": [6.82, 9.25, 8.01], "tris": 1072, "tags": ["city", "tree"], "alpha": "test", "kb": 250, "credit": "city-pack-trees-props-and-containers (tr_lime, medium LOD) (user download, licensed by the user)"},
  {"name": "city_lime_b", "size": [7.11, 10.8, 6.74], "tris": 993, "tags": ["city", "tree"], "alpha": "test", "kb": 246, "credit": "city-pack-trees-props-and-containers (tr_lime_b, medium LOD) (user download, licensed by the user)"},
  {"name": "city_oak", "size": [7.55, 10.36, 7.18], "tris": 943, "tags": ["city", "tree"], "alpha": "test", "kb": 263, "credit": "city-pack-trees-props-and-containers (tr_oak, medium LOD) (user download, licensed by the user)"},
  {"name": "city_oak_b", "size": [8.38, 9.6, 8.64], "tris": 918, "tags": ["city", "tree"], "alpha": "test", "kb": 261, "credit": "city-pack-trees-props-and-containers (tr_oak_b, medium LOD) (user download, licensed by the user)"},
);
// [new2]-END
// [city2]-BEGIN Night City district props (tools/env/scripts/build_city2_props.py)
PROPS.push(
  {"name": "city_tunlum", "size": [0.324, 0.142, 2.007], "tris": 9000, "tags": ["city", "lamp"], "kb": 347, "emissive": "T_Overhead_light", "credit": "ceiling-light (SM_overhead_light.fbx, linear LED overhead luminaire) (user download, licensed by the user)", "note": "2 m linear LED luminaire with heat-sink fins; the diffuser faces +Y in the file: hang it upside down (rotate 180 deg about Z)"},
);
// [city2]-END
// [gapB] a fishing boat for Volcano Island (fishing-boat (1).zip: fishboat.FBX from the 7z inside, decimated 14.3k -> 6k)
PROPS.push({"name": "boat_fishing", "size": [13.1, 6.75, 4.8], "tris": 5999, "tags": ["island", "boat"], "kb": 1451, "credit": "fishing-boat (fishboat.FBX) (user download, licensed by the user)"});
// [gapB]-BEGIN old Japanese houses for Sakura Pass (Blender: tools/env/scripts/conv.py; see the commit for the specs)
PROPS.push(
  {"name": "jp_minka", "size": [11.18, 8.17, 9.08], "tris": 6999, "tags": ["sakura", "building"], "kb": 1028, "credit": "japanese-house (HousComplete.fbx, trim-sheet minka; decimated 15.4k -> 7k) (user download, licensed by the user)"},
  {"name": "jp_oldhouse", "size": [15.2, 8.29, 10.71], "tris": 4499, "tags": ["sakura", "building"], "alpha": "test", "kb": 693, "credit": "dae-final-assignment-milestone-house (MainHouse_01_geo.fbx, weathered two-storey house; materials sharing a texture merged) (user download, licensed by the user)"},
);
// [gapB]-END
// [outback]-BEGIN Mount Koora Circuit: procedural gum trees and Poly Haven rocks (tools/env/scripts/register_outback_props.py)
PROPS.push(
  {"name": "gum_a", "size": [12.4, 17.36, 9.46], "tris": 3392, "tags": ["outback", "tree"], "kb": 2032, "credit": "gum tree, ghost gum form (procedural: tools/env/scripts/bl_gum_trees.py; bark: Poly Haven bark_bluegum (CC0), recoloured; leaves painted (build_outback_tex.py))", "note": "leaf cards: material leaves, alpha-tested"},
  {"name": "gum_b", "size": [13.3, 11.37, 14.42], "tris": 4186, "tags": ["outback", "tree"], "kb": 2078, "credit": "gum tree, river red gum form (procedural: bl_gum_trees.py; bark: Poly Haven bark_bluegum (CC0), recoloured; leaves painted (build_outback_tex.py))", "note": "leaf cards: material leaves, alpha-tested"},
  {"name": "gum_c", "size": [6.93, 9.48, 7.29], "tris": 3030, "tags": ["outback", "tree"], "kb": 2007, "credit": "gum tree, multi-stem mallee form (procedural: bl_gum_trees.py; bark: Poly Haven bark_bluegum (CC0), recoloured; leaves painted (build_outback_tex.py))", "note": "leaf cards: material leaves, alpha-tested"},
  {"name": "gum_dead", "size": [7.98, 14.23, 5.83], "tris": 668, "tags": ["outback", "tree"], "kb": 719, "credit": "dead gum stag (procedural: bl_gum_trees.py; bark: Poly Haven bark_bluegum (CC0), recoloured; leaves painted (build_outback_tex.py))"},
  {"name": "koora_boulder", "size": [2.52, 1.9, 2.49], "tris": 2399, "tags": ["outback", "rock"], "kb": 524, "credit": "namaqualand_boulder_04 - Poly Haven (CC0), decimated (bl_outback_rocks.py)"},
  {"name": "koora_slab", "size": [2.51, 0.88, 1.24], "tris": 1598, "tags": ["outback", "rock"], "kb": 622, "credit": "namaqualand_boulder_02 - Poly Haven (CC0), decimated (bl_outback_rocks.py)"},
  {"name": "koora_outcrop", "size": [20.21, 7.19, 6.61], "tris": 6999, "tags": ["outback", "rock"], "kb": 732, "credit": "namaqualand_cliff_02 - Poly Haven (CC0), decimated (bl_outback_rocks.py)"},
  {"name": "pn_outcrop", "size": [20.21, 7.19, 6.61], "tris": 2400, "tags": ["valley", "redrock", "rock"], "kb": 605, "credit": "namaqualand_cliff_02 - Poly Haven (CC0), koora_outcrop decimated to 2.4k (bl_polish_rocks.py) [polishN]"},
  {"name": "pn_liveoak_a", "size": [15.68, 13.6, 15.06], "tris": 6206, "tags": ["coast", "valley", "tree"], "alpha": "test", "alphaTest": 0.4, "kb": 1289, "credit": "Oak Tree 1 - Row Of Dense Oaks, tree A (Southline Models library; its optimized LOD1 liveoak_a_lod1.glb with the LOD0 textures, KTX2 decoded to PNG / JPEG by dev/ktx2_to_png_glb.js) [polishN]"},
  {"name": "pn_liveoak_b", "size": [13.06, 10.71, 14.37], "tris": 6312, "tags": ["coast", "valley", "tree"], "alpha": "test", "alphaTest": 0.4, "kb": 1302, "credit": "Oak Tree 1 - Row Of Dense Oaks, tree B (Southline Models library; its optimized LOD1 liveoak_b_lod1.glb with the LOD0 textures, KTX2 decoded to PNG / JPEG by dev/ktx2_to_png_glb.js) [polishN]"},
  {"name": "pn_liveoak_c", "size": [15.68, 9.98, 14.63], "tris": 6175, "tags": ["coast", "valley", "tree"], "alpha": "test", "alphaTest": 0.4, "kb": 1287, "credit": "Oak Tree 1 - Row Of Dense Oaks, tree C (Southline Models library; its optimized LOD1 liveoak_c_lod1.glb with the LOD0 textures, KTX2 decoded to PNG / JPEG by dev/ktx2_to_png_glb.js) [polishN]"},
  {"name": "koora_log", "size": [4.04, 1.05, 1.03], "tris": 1500, "tags": ["outback", "rock"], "kb": 645, "credit": "dead_tree_trunk_02 - Poly Haven (CC0), decimated (bl_outback_rocks.py)"},
);
// [outback]-END
// [polishU]-BEGIN older-map polish pass (tools/env/scripts/build_polishu_props.py)
PROPS.push(
  {"name": "af_tower", "size": [7.93, 24.0, 7.93], "tris": 5204, "tags": ["airfield", "building"], "kb": 1482, "credit": "Control Tower 2 - Southline Models library (user's licensed library)"},
  {"name": "hb_semi", "size": [2.2, 3.1, 7.2], "tris": 8802, "tags": ["harbor", "vehicle"], "kb": 454, "credit": "Truck 5 - Long-Nose Semi Tractor - Southline Models library (user's licensed library)"},
);
// [polishU]-END
// [gum]-BEGIN Mount Koora eucalypts, full and mid LOD (tools/env/scripts/register_gum_props.py)
PROPS.push(
  {"name": "gum2_young", "size": [9.63, 12.17, 10.03], "tris": 4486, "tags": ["outback", "tree"], "alpha": "test", "alphaTest": 0.35, "kb": 189, "credit": "young eucalypt pole (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "trunkR": 0.181, "trunk": [[-0.01, 0.27, -0.0, 0.165], [-0.14, 2.73, 0.01, 0.149], [-0.26, 5.19, 0.08, 0.084]]},
  {"name": "gum2_young_mid", "size": [9.41, 12.31, 10.11], "tris": 1490, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 72, "credit": "young eucalypt pole (mid LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_young"},
  {"name": "gum2_young_far", "size": [9.12, 12.18, 9.81], "tris": 300, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 23, "credit": "young eucalypt pole (far LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_young"},
  {"name": "gum2_mature", "size": [17.23, 22.85, 15.58], "tris": 10896, "tags": ["outback", "tree"], "alpha": "test", "alphaTest": 0.35, "kb": 507, "credit": "mature eucalypt, high fork (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "trunkR": 0.457, "trunk": [[0.02, 0.53, 0.01, 0.408], [0.35, 4.06, 0.06, 0.373], [0.75, 7.56, 0.3, 0.343], [0.82, 8.44, 0.37, 0.206]]},
  {"name": "gum2_mature_mid", "size": [16.83, 22.77, 15.87], "tris": 3879, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 207, "credit": "mature eucalypt, high fork (mid LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_mature"},
  {"name": "gum2_mature_far", "size": [17.66, 23.0, 16.25], "tris": 866, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 62, "credit": "mature eucalypt, high fork (far LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_mature"},
  {"name": "gum2_tall", "size": [21.69, 30.81, 18.95], "tris": 18353, "tags": ["outback", "tree"], "alpha": "test", "alphaTest": 0.35, "kb": 866, "credit": "tall emergent eucalypt (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "trunkR": 0.653, "trunk": [[0.06, 0.54, -0.04, 0.588], [0.14, 4.09, 0.11, 0.553], [0.5, 7.63, 0.28, 0.522], [0.95, 11.16, 0.44, 0.494], [1.22, 12.91, 0.48, 0.292]]},
  {"name": "gum2_tall_mid", "size": [21.48, 30.96, 19.69], "tris": 6042, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 337, "credit": "tall emergent eucalypt (mid LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_tall"},
  {"name": "gum2_tall_far", "size": [21.46, 30.98, 20.29], "tris": 1476, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 106, "credit": "tall emergent eucalypt (far LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_tall"},
  {"name": "gum2_twin", "size": [23.46, 22.0, 17.35], "tris": 12409, "tags": ["outback", "tree"], "alpha": "test", "alphaTest": 0.35, "kb": 564, "credit": "twin-trunk eucalypt (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "trunkR": 0.516, "trunk": [[-0.01, 0.31, -0.01, 0.453], [-0.04, 1.62, -0.03, 0.412], [-0.08, 2.6, -0.04, 0.384]]},
  {"name": "gum2_twin_mid", "size": [23.12, 22.01, 17.6], "tris": 3849, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 214, "credit": "twin-trunk eucalypt (mid LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_twin"},
  {"name": "gum2_twin_far", "size": [23.54, 21.8, 17.65], "tris": 918, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 67, "credit": "twin-trunk eucalypt (far LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_twin"},
  {"name": "gum2_lean", "size": [16.46, 16.6, 14.97], "tris": 9754, "tags": ["outback", "tree"], "alpha": "test", "alphaTest": 0.35, "kb": 464, "credit": "leaning eucalypt (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "trunkR": 0.414, "trunk": [[0.17, 0.56, -0.02, 0.368], [1.11, 4.15, -0.13, 0.334], [2.42, 7.6, 0.1, 0.187]]},
  {"name": "gum2_lean_mid", "size": [16.36, 16.71, 14.34], "tris": 3386, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 188, "credit": "leaning eucalypt (mid LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_lean"},
  {"name": "gum2_lean_far", "size": [16.98, 16.63, 15.51], "tris": 760, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 58, "credit": "leaning eucalypt (far LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_lean"},
  {"name": "gum2_stag", "size": [9.26, 16.67, 10.51], "tris": 2796, "tags": ["outback", "tree"], "alpha": "test", "alphaTest": 0.35, "kb": 76, "credit": "dead eucalypt stag (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "trunkR": 0.344, "trunk": [[0.01, 0.52, -0.01, 0.31], [0.06, 4.01, -0.07, 0.281], [0.28, 7.49, -0.1, 0.157]]},
  {"name": "gum2_stag_mid", "size": [9.26, 16.66, 10.5], "tris": 1397, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 42, "credit": "dead eucalypt stag (mid LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_stag"},
  {"name": "gum2_stag_far", "size": [9.25, 16.66, 10.51], "tris": 288, "tags": ["outback", "tree", "lod"], "alpha": "test", "alphaTest": 0.35, "kb": 13, "credit": "dead eucalypt stag (far LOD) (procedural: tools/env/scripts/bl_gum_trees2.py; textures from the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py)", "note": "materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "gum2_stag"},
  {"name": "koala", "size": [0.32, 0.72, 0.4], "tris": 5874, "tags": ["outback", "animal"], "kb": 1003, "credit": "curious-koala (Sketchfab download, source/model.glb; licensed by the user) - welded, decimated from 1.0M to 5.9k triangles, colour and normals baked (bl_koala.py)", "note": "origin under the feet, faces +Z; placed in gum forks / on trunks by dress_outback.js"},
  {"name": "roo", "size": [0.71, 1.25, 1.48], "tris": 5000, "tags": ["outback", "animal"], "kb": 482, "credit": "kangaroo (Sketchfab-style download kangaroo.zip, source/model.glb; licensed by the user) - welded, decimated from 19.7k to 5k triangles, colour and normals baked (bl_koala.py)", "note": "origin under the feet, faces +Z; animated procedurally by koora_animals.js"},
  {"name": "sea_mullet", "size": [0.37, 0.36, 1.0], "tris": 1800, "tags": ["island", "animal", "sea"], "kb": 278, "credit": "Southline model library, 'Fish 2 - Striped Silver Mullet' (source and license unknown in Models/catalog.csv) - welded, decimated, colour and normals baked [isl-tube]", "note": "centred on its middle, head +Z, 1 m long (scaled where placed); swims by a vertex-shader bend in island_tube.js"},
  {"name": "sea_mullet_lo", "size": [0.37, 0.36, 1.0], "tris": 900, "tags": ["island", "animal", "sea", "lod"], "kb": 109, "credit": "Southline model library, 'Fish 2 - Striped Silver Mullet' (source and license unknown in Models/catalog.csv) - welded, decimated, colour and normals baked [isl-tube]", "note": "the far schools' mullet (900 triangles, 512 px maps)", "lodOf": "sea_mullet"},
  {"name": "sea_silverfish", "size": [0.19, 0.36, 0.96], "tris": 5636, "tags": ["island", "animal", "sea"], "kb": 527, "credit": "Southline model library, 'Fish 1 - Silver-Brown Freshwater Fish' (source and license unknown in Models/catalog.csv) - welded, decimated, colour and normals baked [isl-tube]", "note": "centred on its middle, head +Z, 1 m long (scaled where placed); swims by a vertex-shader bend in island_tube.js"},
  {"name": "sea_goby", "size": [0.29, 0.18, 1.0], "tris": 1600, "tags": ["island", "animal", "sea"], "kb": 293, "credit": "Southline model library, 'Fish 3 - Slim Spotted Goby' (source and license unknown in Models/catalog.csv) - welded, decimated, colour and normals baked [isl-tube]", "note": "centred on its middle, head +Z, 1 m long (scaled where placed); swims by a vertex-shader bend in island_tube.js"},
  {"name": "sea_crab", "size": [0.93, 1.0, 0.48], "tris": 2998, "tags": ["island", "animal", "sea"], "kb": 580, "credit": "Southline model library, 'Crab 1 - Mangrove Crab With Raised Claws' (source and license unknown in Models/catalog.csv) - welded, decimated, colour and normals baked [isl-tube]", "note": "centred, faces +Z; placed on the sea floor round the glass tube by island_tube.js"},
  {"name": "sea_turtle", "size": [0.95, 0.3, 0.86], "tris": 12496, "tags": ["island", "animal", "sea"], "kb": 3073, "credit": "Southline model library, 'Sea Turtle 1 - Barnacled Sea Turtle' (source and license unknown in Models/catalog.csv) - welded, decimated, colour and normals baked [isl-tube]", "note": "rigged, its swim action played by island_tube.js (AnimationMixer)"},
  {"name": "koora_broom", "size": [2.69, 1.72, 2.89], "tris": 3568, "tags": ["outback", "plant"], "kb": 477, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Broom, summer; user download, licensed by the user; licence page not in the zip)", "alpha": "test", "alphaTest": 0.4},
  {"name": "koora_scrub", "size": [3.07, 1.91, 2.89], "tris": 3368, "tags": ["outback", "plant"], "kb": 357, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Scrub, summer; user download, licensed by the user; licence page not in the zip)", "alpha": "test", "alphaTest": 0.4},
  {"name": "koora_thicket", "size": [4.32, 3.73, 4.31], "tris": 3704, "tags": ["outback", "plant"], "kb": 374, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Thicket, summer; user download, licensed by the user; licence page not in the zip)", "alpha": "test", "alphaTest": 0.4},
  {"name": "koora_deadoak", "size": [5.21, 8.77, 6.52], "tris": 4776, "tags": ["outback", "tree"], "kb": 690, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Bare oak, summer; user download, licensed by the user; licence page not in the zip)"},
  {"name": "koora_deadlocust", "size": [5.99, 10.31, 4.72], "tris": 4528, "tags": ["outback", "tree"], "kb": 702, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Bare locust, summer; user download, licensed by the user; licence page not in the zip)"},
);
// [gum]-END
// [koora-gum]-BEGIN Mount Koora ghost gums, LODs, billboards and woodland floor (tools/env/scripts/glb_ghostgum_post.py)
PROPS.push(
  {"name": "ggbb_a", "size": [12.03, 16.3, 12.03], "tris": 4, "tags": ["outback", "tree"], "kb": 3, "credit": "river red gum billboard (far) - textures from the user's own ChatGPT gum atlas (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4},
  {"name": "ggbb_b", "size": [13.95, 18.3, 13.95], "tris": 4, "tags": ["outback", "tree"], "kb": 3, "credit": "river red gum billboard (far) - textures from the user's own ChatGPT gum atlas (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4},
  {"name": "ggbb_c", "size": [9.35, 15.3, 9.35], "tris": 4, "tags": ["outback", "tree"], "kb": 3, "credit": "river red gum billboard (far) - textures from the user's own ChatGPT gum atlas (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4},
  {"name": "ggum_a", "size": [14.61, 13.93, 13.67], "tris": 9230, "tags": ["outback", "tree"], "kb": 285, "credit": "ghost gum - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4, "trunkR": 0.611, "trunk": [[0.03, 0.5, -0.0, 0.529], [-0.17, 1.3, -0.0, 0.423], [-0.32, 2.1, 0.0, 0.321], [-0.37, 2.9, -0.06, 0.413]]},
  {"name": "ggum_a_far", "size": [15.99, 15.11, 14.59], "tris": 1364, "tags": ["outback", "tree", "lod"], "kb": 53, "credit": "ghost gum (far LOD) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4, "lodOf": "ggum_a"},
  {"name": "ggum_a_mid", "size": [15.07, 14.43, 14.11], "tris": 4020, "tags": ["outback", "tree", "lod"], "kb": 137, "credit": "ghost gum (mid LOD) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4, "lodOf": "ggum_a"},
  {"name": "ggum_b", "size": [14.39, 15.61, 13.88], "tris": 8768, "tags": ["outback", "tree"], "kb": 266, "credit": "ghost gum, mirrored, sparser and taller - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4, "trunkR": 0.611, "trunk": [[0.05, 0.5, -0.0, 0.494], [0.13, 1.3, -0.0, 0.414], [0.28, 2.1, -0.0, 0.379], [0.4, 2.9, -0.03, 0.364], [0.38, 3.7, -0.08, 0.437]]},
  {"name": "ggum_b_far", "size": [15.79, 16.93, 14.59], "tris": 1287, "tags": ["outback", "tree", "lod"], "kb": 50, "credit": "ghost gum, mirrored, sparser and taller (far LOD) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4, "lodOf": "ggum_b"},
  {"name": "ggum_b_mid", "size": [14.52, 16.16, 14.11], "tris": 3777, "tags": ["outback", "tree", "lod"], "kb": 127, "credit": "ghost gum, mirrored, sparser and taller (mid LOD) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4, "lodOf": "ggum_b"},
  {"name": "ggum_barkpile", "size": [2.08, 0.89, 1.85], "tris": 288, "tags": ["outback", "plant"], "kb": 22, "credit": "shed bark ribbons round a gum's foot (procedural) - textures from the user's own ChatGPT gum atlas (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)"},
  {"name": "ggum_c", "size": [17.57, 13.1, 16.08], "tris": 9558, "tags": ["outback", "tree"], "kb": 298, "credit": "ghost gum, broad and heavy (older) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4, "trunkR": 0.581, "trunk": [[0.04, 0.5, -0.0, 0.646], [-0.23, 1.3, -0.0, 0.477], [-0.48, 2.1, 0.0, 0.446], [-0.45, 2.9, -0.07, 0.473], [-0.46, 3.7, -0.09, 0.647], [0.3, 4.5, 0.53, 0.58], [0.66, 5.3, 0.4, 0.799]]},
  {"name": "ggum_c_far", "size": [19.0, 13.68, 16.82], "tris": 1490, "tags": ["outback", "tree", "lod"], "kb": 58, "credit": "ghost gum, broad and heavy (older) (far LOD) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4, "lodOf": "ggum_c"},
  {"name": "ggum_c_mid", "size": [17.86, 13.16, 16.77], "tris": 4275, "tags": ["outback", "tree", "lod"], "kb": 148, "credit": "ghost gum, broad and heavy (older) (mid LOD) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4, "lodOf": "ggum_c"},
  {"name": "ggum_limb", "size": [5.53, 0.67, 1.79], "tris": 388, "tags": ["outback", "rock"], "kb": 29, "credit": "fallen gum limb (procedural) - textures from the user's own ChatGPT gum atlas (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)"},
  {"name": "ggum_litter", "size": [2.0, 0.03, 2.0], "tris": 20, "tags": ["outback", "plant"], "kb": 4, "credit": "gum leaf litter disc - textures from the user's own ChatGPT gum atlas (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "alpha": "test", "alphaTest": 0.4},
  {"name": "ggum_stag", "size": [13.53, 13.79, 11.68], "tris": 6024, "tags": ["outback", "tree"], "kb": 151, "credit": "dead ghost gum (stag) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "trunkR": 0.66, "trunk": [[0.0, 0.5, -0.0, 0.541], [-0.08, 1.3, -0.0, 0.436], [-0.28, 2.1, -0.0, 0.386], [-0.43, 2.9, -0.03, 0.414]]},
  {"name": "ggum_stag_far", "size": [12.97, 13.46, 11.7], "tris": 662, "tags": ["outback", "tree", "lod"], "kb": 23, "credit": "dead ghost gum (stag) (far LOD) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "ggum_stag"},
  {"name": "ggum_stag_mid", "size": [13.35, 13.8, 11.68], "tris": 2167, "tags": ["outback", "tree", "lod"], "kb": 60, "credit": "dead ghost gum (stag) (mid LOD) - Ghost gum tree model (user-supplied download, 2015), textures from the user's own ChatGPT gum atlas and the model's branch maps (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)", "note": "materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)", "lodOf": "ggum_stag"},
);
// [koora-gum]-END
// [kveg]-BEGIN Karst Peaks' near and mid trees: real 3D (tools/env/scripts/bl_karst_trees.py; the summer trees of the user's gravel-rally pack)
PROPS.push(
  {"name": "kt_blackpine", "size": [7.12, 10.15, 7.13], "tris": 3018, "tags": ["karst", "tree"], "kb": 1111, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Black pine, summer; user download, licensed by the user; licence page not in the zip)", "alpha": "test", "alphaTest": 0.4},
  {"name": "kt_pine", "size": [5.97, 10.55, 5.01], "tris": 3570, "tags": ["karst", "tree"], "kb": 1144, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Pine, summer; user download, licensed by the user; licence page not in the zip)", "alpha": "test", "alphaTest": 0.4},
  {"name": "kt_cypress", "size": [2.46, 11.09, 2.73], "tris": 9612, "tags": ["karst", "tree"], "kb": 1118, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Cypress, summer; user download, licensed by the user; licence page not in the zip)", "alpha": "test", "alphaTest": 0.4},
  {"name": "kt_beech", "size": [8.69, 12.0, 7.96], "tris": 6548, "tags": ["karst", "tree"], "kb": 1149, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Beech, summer; user download, licensed by the user; licence page not in the zip)", "alpha": "test", "alphaTest": 0.4},
  {"name": "kt_hornbeam", "size": [7.34, 9.25, 7.33], "tris": 4592, "tags": ["karst", "tree"], "kb": 1044, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Hornbeam, summer; user download, licensed by the user; licence page not in the zip)", "alpha": "test", "alphaTest": 0.4},
  {"name": "kt_walnut", "size": [10.48, 10.96, 9.61], "tris": 6708, "tags": ["karst", "tree"], "kb": 1291, "credit": "gravel-rally-tree-pack-27-trees-3-seasons (Walnut, summer; user download, licensed by the user; licence page not in the zip)", "alpha": "test", "alphaTest": 0.4},
);
// [kveg]-END
const propIndex = new Map(PROPS.map((p) => [p.name, p]));

/** → [{ name, size:[x,y,z] (m), tris, tags, kb, credit, and when relevant: lod (name of the cheap far version),
 *  alpha ('test' | 'blend'), emissive (material name(s) of lamp lenses / reflectors / screens), face ({ material, size }),
 *  lights ({ positions:[[x,y,z]], aim, kind } for real light sources), note }] */
export function listProps() { return PROPS; }
export function propInfo(name) { return propIndex.get(name) || null; }
/** props tagged for a map / kind: propsByTag('heights'), propsByTag('barrier'), propsByTag('tree') ... */
export function propsByTag(tag) { return PROPS.filter((p) => (p.tags || []).includes(tag)); }
/** Find a prop instance's named material(s) — e.g. the 'Face' panel of a billboard / sign_frame, or 'Lamp' lenses to switch on at night.
 *  Materials are shared between clones of a prop: clone the material first if only one instance should change. */
export function propMaterials(object, name) {
  const out = new Set();
  object.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.name === name) out.add(m); });
  return [...out];
}

const gltfLoader = new GLTFLoader();
const propCache = new Map();
const meshCache = new Map();
const SHARED_TEX = new Map();   // [gum] 'share:*' textures across props

function tune(scene, info) {
  let tris = 0;
  // Leaf cards use a low cut-off: with mip-mapping the averaged alpha of a sparse crown drops below 0.5 at distance and the
  // leaves would vanish (bare branches); at 0.22 crowns stay full and simply get denser far away.
  const foliage = !!info && (info.tags || []).some((t) => t === 'tree' || t === 'plant');
  const cut = info && info.alphaTest != null ? info.alphaTest : (foliage ? 0.22 : 0.5);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || m.userData._tuned) continue; m.userData._tuned = true;
      if (m.name === 'Galv' && info && /^guardrail/.test(info.name)) { m.color.setHex(0xc0c3c6); m.metalness = 0.6; m.envMapIntensity = 0.9; }   // [audit] galvanized W-beam: mid-gray, as road.js's (the map's metalness 1 read white)
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) if (m[k]) {
        // [gum] textures named 'share:*' (several GLBs pointing at the same external file, e.g. the eucalypts' props/gumtex/) are one
        // texture on the GPU: the first one loaded is kept for every later prop that names it
        const nm = m[k].name || '';
        if (nm.startsWith('share:')) { const key = nm + '|' + m[k].colorSpace + '|' + m[k].channel; const c = SHARED_TEX.get(key); if (c && c !== m[k]) { m[k].dispose(); m[k] = c; } else SHARED_TEX.set(key, m[k]); }
        m[k].anisotropy = foliage ? (k === 'map' || k === 'normalMap' ? 8 : 4) : TEXQ.aniso;   // [polishN] foliage cards seen edge-on at distance: 8x (was 4x); [texres] walls, rock, barriers, buildings: the surface sets' filtering (the GPU's max from medium up)
      }
      // foliage cards: hard alpha-test (sorts correctly, writes depth, casts cut-out shadows, lights both faces);
      // fine wire mesh (manifest alpha: 'blend') keeps real blending because alpha-test mips eat thin wires at distance
      if (m.alphaTest > 0 || m.transparent) {
        m.side = THREE.DoubleSide;
        if (info && info.alpha === 'blend') { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.02; }
        else { m.transparent = false; m.alphaTest = cut; m.depthWrite = true; m.shadowSide = THREE.DoubleSide; }
      }
    }
  });
  return tris;
}
function placeholder(info) {
  const [x, y, z] = info.size;
  const m = new THREE.Mesh(new THREE.BoxGeometry(x, y, z).translate(0, y / 2, 0), new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.9 }));
  m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.add(m); return g;
}

/** → { scene (clone it per use), size: Vector3 (m), tris, info } or null for an unknown name. Origin: ground, footprint centre. */
export function loadProp(name) {
  if (!propCache.has(name)) {
    const info = propIndex.get(name);
    if (info && info.of) {   // a derived prop: the base prop's scene with its UVs shifted onto another part of a shared atlas
      propCache.set(name, loadProp(info.of).then((b) => {
        if (!b) return null;
        const scene = b.scene.clone(); scene.name = name; const [du, dv] = info.uvShift || [0, 0];
        scene.traverse((o) => { if (!o.isMesh) return; o.geometry = o.geometry.clone(); const uv = o.geometry.attributes.uv; if (uv) { for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv); uv.needsUpdate = true; } });
        scene.updateMatrixWorld(true);
        return { ...b, scene, info };
      }));
      return propCache.get(name);
    }
    propCache.set(name, new Promise((res) => {
      gltfLoader.load(url('props/' + name + '.glb'), (gltf) => {
        const scene = gltf.scene; scene.name = name;
        const tris = tune(scene, info);
        scene.updateMatrixWorld(true);
        const size = info ? new THREE.Vector3(...info.size) : new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());
        res({ scene, size, tris: info ? info.tris : tris, info: info || null });
      }, undefined, (e) => {
        if (!info) { console.warn(`[assets] unknown prop "${name}"`); res(null); return; }
        console.warn(`[assets] prop "${name}" failed to load, using a box`, e && e.message);
        res({ scene: placeholder(info), size: new THREE.Vector3(...info.size), tris: 12, info, missing: true });
      });
    }));
  }
  return propCache.get(name);
}

/** → [{ geometry, material }] with node transforms baked in and one entry per material: feed straight to InstancedMesh. */
export function loadPropMeshes(name) {
  if (!meshCache.has(name)) {
    meshCache.set(name, loadProp(name).then((p) => {
      if (!p) return [];
      p.scene.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(p.scene.matrixWorld).invert(), m4 = new THREE.Matrix4();
      const byMat = new Map();
      p.scene.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((mat, i) => {
          let g = o.geometry;
          if (mats.length > 1) {   // split multi-material meshes by group
            const grp = g.groups[i]; if (!grp) return;
            g = g.clone(); const idx = g.index.array.slice(grp.start, grp.start + grp.count); g.setIndex(Array.from(idx)); g.clearGroups();
          } else g = g.clone();
          g.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
          for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'tangent', 'color'].includes(k)) g.deleteAttribute(k);
          if (!byMat.has(mat)) byMat.set(mat, []);
          byMat.get(mat).push(g);
        });
      });
      const out = [];
      for (const [material, geos] of byMat) {
        let geometry = geos[0];
        if (geos.length > 1) {
          // mergeGeometries needs identical attribute sets
          const keys = Object.keys(geos[0].attributes).filter((k) => geos.every((g) => g.attributes[k]));
          for (const g of geos) for (const k of Object.keys(g.attributes)) if (!keys.includes(k)) g.deleteAttribute(k);
          const allIdx = geos.every((g) => g.index), noneIdx = geos.every((g) => !g.index);
          const list = (allIdx || noneIdx) ? geos : geos.map((g) => (g.index ? g.toNonIndexed() : g));
          geometry = mergeGeometries(list, false) || geos[0];
        }
        geometry.computeBoundingBox(); geometry.computeBoundingSphere();
        out.push({ geometry, material });
      }
      return out;
    }));
  }
  return meshCache.get(name);
}

// ---------------------------------------------------------------------------------------------------------------
// Optional user-supplied sky panoramas: public/drift/art/sky_<map>.jpg (equirect). null when absent.
const skyCache = new Map();
export function loadSky(mapId) {
  if (!skyCache.has(mapId)) {
    skyCache.set(mapId, new Promise((res) => {
      texLoader.load(url('art/sky_' + mapId + '.jpg'), (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
        t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
        t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; res({ texture: t });
      }, undefined, () => res(null));
    }));
  }
  return skyCache.get(mapId);
}
