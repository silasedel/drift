// [cityv2] dev: list meshes whose positions or instance matrices hold NaN (polishu.mjs --eval=dev/cityv2_nan.js)
const g = window.__game, out = [];
g.scene.traverse((o) => {
  if (o.geometry && o.geometry.attributes && o.geometry.attributes.position) { const a = o.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) if (!isFinite(a[i])) { out.push(o.name + ' ' + i + '/' + a.length); break; } }
  if (o.isInstancedMesh) { const a = o.instanceMatrix.array; for (let i = 0; i < a.length; i++) if (!isFinite(a[i])) { out.push('INST ' + o.name + ' ' + i); break; } }
});
return out;
