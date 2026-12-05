// [cityv2] dev: bisect the orange street-lamp haze in the chase view (road4). Each switch is applied in code (pipeline
// uniforms, scene objects, atmosphere uniforms), the TAA history is invalidated before every frame set (so the toggles are
// not averaged away), and the frame goes to dev/shots/cityv2_hz_<k>.jpg. polishu.mjs --eval=dev/cityv2_haze2.js
const g = window.__game, P = g.renderer.pipe, L = P.look, V = await import('/dev/polishu_views.js'), AT = (await import('/src/run/atmos.js')).ATMOS.uniforms;
const view = (window.__hzView || 'road4'), out = {};
const shot = async (name) => { P.histValid = false; P.havePrev = false; const r = V.shoot ? await V.shoot('city', [view]) : null; const url = r && r.img && r.img[view]; if (url) await fetch('/__shot?name=cityv2_hz_' + name, { method: 'POST', body: url }); out[name] = !!url; };
const hide = (re) => { const l = []; g.scene.traverse((o) => { if (o.visible && re.test(o.name || '')) { o.visible = false; l.push(o); } }); return () => l.forEach((o) => { o.visible = true; }); };
const keep = { ...L, bloom: L.bloom.slice() }, restore = () => { Object.assign(L, keep); L.bloom = keep.bloom.slice(); };
await shot('0_base');
if (window.__hzSplit !== false) {
  for (const [k, re] of [['a_cones', /lampCones/], ['b_dots', /dots/], ['c_kitlamps', /kit:lamps/], ['d_pools', /lightpools/], ['e_halosprites', /halo|Halo/], ['f_beams', /lampBeam|beam/]]) { const r = hide(re); await shot('s' + k); r(); }
  const names = new Set(); g.scene.traverse((o) => { if (o.visible && o.material && (o.material.blending === 2 || o.material.transparent)) names.add(o.name); }); out.additive = [...names].slice(0, 60);
  return out;
}
L.halo = 0; await shot('1_nohalo'); restore();
L.haze = 0; await shot('2_nohaze'); restore();
L.bloom[0] = 0; await shot('3_nobloom'); restore();
{ const r = hide(/lampCones|lightpools|halo|Halo|glow|Glow|dots/); await shot('4_nocones_glows'); r(); }
{ const f = AT.uAtFog.value.clone(), f2 = AT.uAtFog2.value.clone(), m = AT.uAtMist.value.clone(); AT.uAtFog.value.x = 0; AT.uAtFog2.value.x = 0; AT.uAtMist.value.x = 0; await shot('5_noatmos'); AT.uAtFog.value.copy(f); AT.uAtFog2.value.copy(f2); AT.uAtMist.value.copy(m); }
{ const l = []; g.scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && o.intensity > 0) { l.push([o, o.intensity]); o.intensity = 0; } }); await shot('6_nolights'); l.forEach(([o, i]) => { o.intensity = i; }); }
{ const f = AT.uAtFog.value.clone(), f2 = AT.uAtFog2.value.clone(), m = AT.uAtMist.value.clone(); AT.uAtFog.value.x = 0; AT.uAtFog2.value.x = 0; AT.uAtMist.value.x = 0; L.halo = 0; L.haze = 0; L.bloom[0] = 0; const r = hide(/lampCones|lightpools|halo|Halo|glow|Glow|dots/); await shot('7_alloff'); r(); restore(); AT.uAtFog.value.copy(f); AT.uAtFog2.value.copy(f2); AT.uAtMist.value.copy(m); }
out.look = { halo: L.halo, haze: L.haze, hazeIso: L.hazeIso, bloom: L.bloom, exposure: L.exposure, ae: L.ae, flare: L.flare };
out.atm = { fog: AT.uAtFog.value.toArray(), fog2: AT.uAtFog2.value.toArray(), mist: AT.uAtMist.value.toArray(), fogCol: AT.uAtFogCol.value.getHexString(), sunCol: AT.uAtSunCol.value.getHexString(), mistCol: AT.uAtMistCol.value.getHexString() };
return out;
