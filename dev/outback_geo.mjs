// [outback] print Mount Koora's course in world coordinates (x, z, y every 250 m, top-section flag): node dev/outback_geo.mjs
import { Track } from '../src/run/track.js';
import { MAPS } from '../src/drift/maps.js';
const tr = new Track(MAPS.outback.track), L = tr.lapLength, s0 = tr.s0;
console.log('bounds', JSON.stringify(tr.bounds));
for (let d = 0; d < L; d += 250) { const s = s0 + d; console.log(d, Math.round(tr.x(s)), Math.round(tr.z(s)), Math.round(tr.y(s)), tr.tags.some((g) => g.tag === 'top' && s >= g.s0 && s <= g.s1) ? 'top' : ''); }
