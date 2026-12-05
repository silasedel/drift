// [cityv2] dev: what the district built (polishu.mjs --eval=dev/cityv2_stats.js)
const g = window.__game, L = g.level, out = { blades: L.cityBlades || 0 };
g.scene.traverse((o) => { if (/^city2:(fire_escapes|buildings|blades)/.test(o.name)) out[o.name] = o.isInstancedMesh ? o.count : (o.geometry.index ? o.geometry.index.count / 3 : 0); });
out.district = L.cityDistrict || L.districtStats || null;
return out;
