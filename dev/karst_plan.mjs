// [karst] plan dump for Karst Peaks: node dev/karst_plan.mjs > plan.json (x east, z, y, tags), drawn by dev/karst_plan.py
import { Track } from '../src/run/track.js';
import { MAPS } from '../src/drift/maps.js';
const def = MAPS.karst, tr = new Track(def.track);
const pts = []; for (let i = 0; i < tr.n; i += 2) pts.push([+tr.px[i].toFixed(1), +tr.pz[i].toFixed(1), +tr.py[i].toFixed(1), i * tr.ds]);
const tags = tr.tags.map((g) => [g.tag, g.s0, g.s1]);
console.log(JSON.stringify({ pts, tags, s0: tr.s0, s1: tr.s1, length: tr.length }));
