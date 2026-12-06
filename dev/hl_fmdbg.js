// [hlpolish2] page script: what the far ranges were built with
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game;
const out = { meshes: [] };
g.level.root.traverse((o) => { if (o.name === 'far:mountains') out.meshes.push({ verts: o.geometry.attributes.position.count, key: o.material.customProgramCacheKey ? o.material.customProgramCacheKey() : null, prog: !!o.material.program }); });
out.stats = g.level.highland ? { ranges: g.level.highland.ranges } : null;
return out;
