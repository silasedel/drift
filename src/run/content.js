// Fills a baked level with water, vegetation, set-pieces, gates and collision.
import * as THREE from 'three';
import { tick } from './tick.js';
import { createWater, WATER_DROP } from './water.js';
import { buildGates } from './gates.js';
import { Scatter } from './scatter.js';
import { SetPieces, planSetPieces, scatterRocks } from './setpieces.js';

export async function buildContent(level, progress) {
  const { track, terrain, def, env } = level;
  const water = createWater(track, terrain, env, def.biome);
  if (water) { level.root.add(water); level.water = water; level.updaters.push((dt, t) => water.userData.update(t)); }
  level.waterY = (x, z, s) => (track.val('river', s) > 0.5 ? track.y(s) - WATER_DROP : -1e9);
  level.bvh = null; level.trees = null; level.blocked = () => false;
  progress(0.55, 'Raising the ruins'); await tick();
  const sp = level.setpieces = new SetPieces(level);
  await sp.buildAll(planSetPieces(level), (k) => progress(0.55 + k * 0.2, 'Raising the ruins'));
  const scatter = level.scatter = new Scatter(level, level.q);
  scatterRocks(level, scatter, sp);
  sp.finish();
  buildGates(level, { seed: def.seed || 1 });
  progress(0.8, 'Growing the forests'); await tick();
  if (def.biome.flora) scatter.buildFlora(def.biome.flora);
  scatter.finalize();
}
