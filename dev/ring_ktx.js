// [ring2] page script for dev/run_page.mjs: what THE RING's library models actually got as textures
//   node dev/run_page.mjs ring dev/ring_ktx.js <port>
const out = {};
const seen = new Set();
window.__game.level.root.traverse((o) => {
  if (!o.isInstancedMesh || !/^ring:(grid_block|stepped_midrise|strip_office|navy_destroyer|factory_plant|turboprop|hangar_arch)/.test(o.name)) return;
  const m = o.material, k = o.name + '|' + m.uuid; if (seen.has(k)) return; seen.add(k);
  const t = m.map;
  (out[o.name] = out[o.name] || []).push({ mat: m.name, color: m.color && m.color.getHexString(), map: t ? { type: t.constructor.name, w: t.image && (t.image.width || (t.mipmaps && t.mipmaps[0] && t.mipmaps[0].width)), format: t.format, mips: t.mipmaps ? t.mipmaps.length : 0, minF: t.minFilter, channel: t.channel, version: t.version } : null,
    uv: !!o.geometry.attributes.uv, uv1: !!o.geometry.attributes.uv1, emissive: m.emissiveMap ? 1 : 0 });
});
return out;
