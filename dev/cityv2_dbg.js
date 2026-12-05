// [cityv2] dev: is the citadel model known to the asset layer, and how many landmark towers did the district place?
const A = await import('/src/drift/assets.js'), L = window.__game.level, out = {};
out.info = A.propInfo ? A.propInfo('bld_v3_citadel') : 'no propInfo';
out.towers = (L.cityDistrict || {}).towers; out.lib = (L.cityDistrict || {}).lib;
let n = 0; window.__game.scene.traverse((o) => { if (/bld_v3/.test(o.name || '')) n += o.isInstancedMesh ? o.count : 1; }); out.v3meshes = n;
return out;
