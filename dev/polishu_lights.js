// [polishU] page-side (dev/polishu.mjs --eval=dev/polishu_lights.js): real lights, shadow lights and shadow casters in the scene
const g = window.__game, out = { lights: {}, casters: 0, casterTris: 0, shadowLights: [], topCasters: [] };
const cl = [];
g.scene.traverse((o) => {
  if (o.isLight && o.visible) { const k = o.type + (o.intensity > 0 ? '' : '(off)'); out.lights[k] = (out.lights[k] || 0) + 1; if (o.castShadow) out.shadowLights.push(o.type + ':' + (o.shadow && o.shadow.mapSize.x)); }
  if (o.isMesh && o.castShadow && o.visible) { out.casters++; const geo = o.geometry, t = Math.round((geo.index ? geo.index.count : geo.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1)); out.casterTris += t; cl.push([t, (o.name || (o.parent && o.parent.name) || '?') + '|' + (o.material && (o.material.name || o.material.type))]); }
});
cl.sort((a, b) => b[0] - a[0]); out.topCasters = cl.slice(0, 15).map((c) => c.join(' '));
const R = g.renderer; out.q = R.qualityName; out.shadows = R.q.shadows; out.shadowSize = R.q.shadowSize; out.planar = R.q.photo && R.q.photo.planar; out.pipeLamps = R.pipe && R.pipe.lamps ? R.pipe.lamps.length : 0; out.levelLamps = g.level.lamps ? g.level.lamps.length : 0;
return out;
