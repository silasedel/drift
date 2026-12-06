// [audit] Node: straight stretches with a drawn barrier on a side (candidates for the scrape test), per map, built as
// dev/respawn/node.mjs builds the Road (no terrain: a railMode that reads the fall beyond the edge sees none).
//   node dev/hitbox/spots.mjs valley,coast [--n=6]
import * as THREE from 'three';
import { Track } from '../../src/run/track.js';
import { MAPS } from '../../src/drift/maps.js';
import { Road } from '../../src/drift/road.js';

const ARG = process.argv.slice(2), ids = (ARG.find((a) => !a.startsWith('-')) || 'valley').split(','), N = +((ARG.find((a) => a.startsWith('--n=')) || '--n=6').slice(4));
for (const id of ids) {
  const def = MAPS[id], tr = new Track(def.track); if (def.track.post) def.track.post(tr);
  let road; try { road = new Road({ track: tr, terrain: null, root: new THREE.Group(), def }, { ...def.road, tex: {} }); } catch (e) { console.log(id, 'road failed', e.message); continue; }
  const base = road.loop ? road.sLine : road.sStart, end = road.loop ? road.sLine + road.lapLength : road.sFinish, out = [];
  for (let s = base + 40; s < end - 40; s += 10) {
    const i = Math.round((road.loop ? road.wrapS(s) : s) / tr.ds), h0 = tr.heading(s - 15), h1 = tr.heading(s + 15), c = Math.abs(Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)));
    if (c > 0.12) continue;
    for (const sd of [0, 1]) {
      let ok = true; for (let k = -8; k <= 8; k++) { const j = i + k; if (!road.railVis || !road.railVis[sd][j] || (road.railOpen && road.railOpen[sd][j])) { ok = false; break; } }
      if (ok) out.push(`${Math.round(s - base)}:${sd ? 1 : -1}`);
    }
  }
  const pick = []; for (let k = 0; k < N && out.length; k++) pick.push(out[Math.floor((k + 0.5) * out.length / N)]);
  console.log(id, def.road.barrier, 'candidates', out.length, '->', pick.join(' '));
}
