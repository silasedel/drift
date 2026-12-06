// [audit] Node: the road's start / finish gantries per map: where the legs stand against the barrier line and whether the
// barrier is open there (then the car can reach a leg). No terrain: a railMode that reads the fall sees none.
//   node dev/hitbox/gantries.mjs [ids]
import * as THREE from 'three';
import { Track } from '../../src/run/track.js';
import { MAPS, MAP_ORDER } from '../../src/drift/maps.js';
import { Road } from '../../src/drift/road.js';

const ids = (process.argv[2] || MAP_ORDER.join(',')).split(',');
for (const id of ids) {
  const def = MAPS[id]; if (!def) continue; const tr = new Track(def.track); if (def.track.post) def.track.post(tr);
  let road; try { road = new Road({ track: tr, terrain: null, root: new THREE.Group(), def }, { ...def.road, tex: {} }); } catch (e) { console.log(id, 'road failed', e.message.slice(0, 120)); continue; }
  const G = road.gantrySolids || [], rows = [];
  for (const g of G) {
    const q0 = road.track.project(g.x, g.z, -1, {}), q = road.project(g.x, g.z, q0.s, {}), i = q.i, sd = q.t > 0 ? 1 : 0, rail = road.rails && road.rails[sd] ? Math.hypot(road.rails[sd][i * 2] - road.track.px[i], road.rails[sd][i * 2 + 1] - road.track.pz[i]) : null;
    rows.push(`${g.gantry}${sd ? 'R' : 'L'} t${Math.abs(q.t).toFixed(1)} rail${rail ? rail.toFixed(1) : '-'} open${road.railOpen ? road.railOpen[sd][i] : 0} vis${road.railVis ? road.railVis[sd][i] : '-'}`);
  }
  console.log(id.padEnd(9), def.road.style || '', def.road.barrier, rows.join(' | ') || 'no gantries');
}
