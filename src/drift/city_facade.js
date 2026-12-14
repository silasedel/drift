// [cityv2] Night City's procedural buildings, second pass: "a lot of them are very generic and lame ... make it a lot more
// detailed and realistic" (the user, Dec 5). One instanced unit box per building mass, as before (city_district.js fac list,
// one draw for the near blocks and one for the far ones), but the facade is now built like downtown LA's:
//   - real materials: a texture array of scanned wall finishes (red brick, ashlar sandstone, precast concrete, stucco, the
//     library's roll-down shutters), tinted per building, with their normal maps, macro variation, soot and rain streaks
//     running down from sills and parapets, grime rising from the sidewalk; no two buildings share a tint or a phase
//   - windows set into the wall: the glass sits in a recess and the jambs / head show with parallax as you drive past;
//     stone sills and lintels on the brick lofts, arched top floors on the Beaux-Arts blocks, rusticated stone bases,
//     pilasters, double-hung meeting rails, aluminium mullion caps and spandrel glass on the curtain walls
//   - rooms behind the glass (interior mapping): offices show fluorescent troffer grids and partition lines, a few whole
//     floors still on (cleaning crews), lofts and apartments warm lamps, curtains, the blue flicker of a TV
//   - a real street floor: lit shop interiors with shelves, backlit box signs, dark lobbies, roll-down steel shutters
//     (plain or tagged), kickplates
//   - trim and crowns as extra boxes in the same draw: cornices with dentils and a dark soffit, belt courses, set-back
//     tiers, floodlit art-deco crowns and LED crown bands on the glass towers (styles 7 and 8 below)
// styles: 0 glass curtain wall, 1 precast concrete grid, 2 brick loft (1910s-20s), 3 ribbon windows, 4 stucco low-rise,
//         5 Beaux-Arts / art-deco stone (Broadway, Spring St), 6 parking structure, 7 trim (cornice / belt course / coping),
//         8 floodlit crown / spire
// Far blocks (the second mesh) compile with FAR: no normal map, no recess parallax, no room tracing (sub-pixel out there).
import { ENV3_OFF } from './env3.js';   // [env3] unlit offices' blinds dark behind the glass (lit grey slats on every dark floor read as flat pale window bands)
import * as THREE from 'three';

const ROOT = () => ((import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'));
// the layers of public/drift/tex/city_facade_alb.jpg (a vertical strip of 1024 px squares) and their tile in meters
export const LAYER = { brick: 0, stone: 1, concrete: 2, stucco: 3, shutter: 4, shutterTag: 5 };
const TILE = [2.4, 3.2, 3.0, 2.2, 1, 1];

let _arrays = null;
function stripToArray(img, layers, srgb) {
  const S = img.width, c = document.createElement('canvas'); c.width = S; c.height = S * layers;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, S, S * layers).data, avg = [];
  for (let l = 0; l < layers; l++) {   // the layer's mean color (linear), so a tint can set a building's color without losing the scan's detail
    let r = 0, gg = 0, b = 0, n = 0; for (let i = l * S * S * 4; i < (l + 1) * S * S * 4; i += 4 * 97) { r += px[i]; gg += px[i + 1]; b += px[i + 2]; n++; }
    const lin = (v) => Math.pow(v / n / 255, 2.2); avg.push(new THREE.Vector3(lin(r), lin(gg), lin(b)));
  }
  const t = new THREE.DataArrayTexture(new Uint8Array(px.buffer.slice(0)), S, S, layers);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 16;   // [texres] facade walls at grazing angles (was 8)
  t.needsUpdate = true; return { t, avg };
}
const loadImg = (file) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = ROOT() + 'drift/tex/' + file; });
/** The wall-finish texture arrays (albedo 6 layers, normals 4), loaded once. null when there is no DOM. */
export async function facadeArrays() {
  if (_arrays !== null) return _arrays;
  if (typeof document === 'undefined') return (_arrays = false);
  const [a, n] = await Promise.all([loadImg('city_facade_alb.jpg'), loadImg('city_facade_nrm.jpg')]);
  if (!a || !n) return (_arrays = false);
  const A = stripToArray(a, 6, true), N = stripToArray(n, 4, false);
  _arrays = { alb: A.t, nrm: N.t, avg: A.avg };
  return _arrays;
}

const UNI = { uTime: { value: 0 } };
// the street floors' box signs: made-up shops of the historic core (Broadway's jewellers, bridal shops, electronics, the
// Spanish-language signs), backlit panels with their lettering, drawn once into a 1024 x 1024 canvas
const SIGNS = ['JEWELRY', 'BRIDAL', 'ELECTRONICS', 'ZAPATERIA', 'DISCOUNT SHOES', 'CHECKS CASHED', 'FARMACIA', 'LIQUOR',
  'TAQUERIA', 'DONUTS', 'PAWN', 'NAILS', 'CELL PHONES', 'MERCADO', 'BAKERY', 'LAUNDROMAT', 'PIZZA', 'BARBER', 'OPTICAL', 'WIRELESS',
  'ROPA', 'FURNITURE', 'RECORDS', 'PERFUMERIA', 'BEAUTY SUPPLY', 'TAILOR', 'DENTAL', 'PHO', 'RAMEN', 'CAFE', 'BOOKS', 'MINI MART'];
const SKIN = [['#f4f0e4', '#b01818'], ['#c8141c', '#fff6e0'], ['#141418', '#ffd23a'], ['#ffd400', '#1a1a1a'], ['#0c3a8a', '#ffffff'], ['#f4f0e4', '#0c3a8a'], ['#0d6a3a', '#fff6e0'], ['#141418', '#ff3b3b'], ['#e8e8e8', '#141414'], ['#7a1a8a', '#fff0ff']];
let _signs = null;
function signAtlas() {
  if (_signs) return _signs;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d');
  SIGNS.forEach((name, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 64, [bg, fg] = SKIN[(i * 7) % SKIN.length];
    g.fillStyle = bg; g.fillRect(x, y, 512, 64);
    const gr = g.createLinearGradient(0, y, 0, y + 64); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)'); g.fillStyle = gr; g.fillRect(x, y, 512, 64);
    let fs = 46; g.font = `800 ${fs}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; while (g.measureText(name).width > 440 && fs > 20) { fs -= 2; g.font = `800 ${fs}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, x + 256, y + 34);
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, 508, 60);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return (_signs = t);
}
/** call once a frame (level.updaters) for the TV flicker and the crown chase */
export const facadeTick = (t) => { UNI.uTime.value = t || 0; };

export function facadeMaterial2(arr, far = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, envMapIntensity: 0.6 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAlb = { value: arr.alb }; sh.uniforms.uNrm = { value: arr.nrm }; sh.uniforms.uAvg = { value: arr.avg }; sh.uniforms.uTime = UNI.uTime;
    sh.uniforms.uTile = { value: TILE }; sh.uniforms.uSigns = { value: signAtlas() };
    if (far) sh.defines = Object.assign(sh.defines || {}, { FAR: 1 });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aB; attribute vec3 aC; attribute vec4 aG;
      varying vec3 vL; varying vec3 vNl; varying vec3 vSz; varying vec4 vB; varying vec3 vCol; varying vec4 vG; varying vec3 vVL; varying vec3 vTv; varying vec3 vUpv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = position * vSz; vNl = normal; vB = aB; vCol = aC; vG = aG;
        mat4 mLoc = modelMatrix * instanceMatrix;
        vVL = (position - (inverse(mLoc) * vec4(cameraPosition, 1.0)).xyz) * vSz;   // the view ray in the box's own frame, meters
        vec3 uL = abs(normal.x) > 0.5 ? vec3(0.0, 0.0, sign(normal.x)) : abs(normal.z) > 0.5 ? vec3(-sign(normal.z), 0.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vTv = normalize(mat3(viewMatrix) * normalize(mat3(mLoc) * uL));
        vUpv = normalize(mat3(viewMatrix) * (abs(normal.y) > 0.5 ? normalize(mat3(mLoc) * vec3(0.0, 0.0, 1.0)) : vec3(0.0, 1.0, 0.0)));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL; varying vec3 vNl; varying vec3 vSz; varying vec4 vB; varying vec3 vCol; varying vec4 vG; varying vec3 vVL; varying vec3 vTv; varying vec3 vUpv;
      uniform sampler2DArray uAlb; uniform sampler2DArray uNrm; uniform vec3 uAvg[6]; uniform float uTime; uniform float uTile[6]; uniform sampler2D uSigns;
      float fh1(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh1(i), fh1(i + vec2(1, 0)), f.x), mix(fh1(i + vec2(0, 1)), fh1(i + vec2(1, 1)), f.x), f.y); }
      float box1(float x, float a, float b, float s){ return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
      // a window opening in cell fractions: r = (x0, x1, y0, y1); arch > 0 rounds the head (arch = bay width / floor height)
      float opening(vec2 f, vec4 r, float arch, float aa) {
        float m = box1(f.x, r.x, r.y, aa) * box1(f.y, r.z, r.w + 0.2, aa) * (1.0 - smoothstep(r.w - aa, r.w + aa, f.y) * step(arch, 0.0));
        if (arch > 0.0) {
          float cx = (r.x + r.y) * 0.5, hw = (r.y - r.x) * 0.5, yt = r.w - hw * arch;
          vec2 d = vec2((f.x - cx) / hw, (f.y - yt) / (hw * arch));
          m *= 1.0 - step(yt, f.y) * smoothstep(1.0 - aa * 6.0, 1.0 + aa * 2.0, length(d));
        }
        return m;
      }
      // one room behind the glass, traced from the glass point ro (cell fractions) along rd (x per bay, y per floor, z per depth)
      // kind 0 home / loft, 1 office, 2 shop, 3 parking deck
      float room(vec2 ro, vec3 rd, float kind, vec4 h) {
        float tx = rd.x > 0.0 ? (1.0 - ro.x) / rd.x : -ro.x / min(rd.x, -1e-4), ty = rd.y > 0.0 ? (1.0 - ro.y) / rd.y : -ro.y / min(rd.y, -1e-4), tz = 1.0 / max(rd.z, 1e-4);
        float t = min(tz, min(tx, ty)); vec3 hp = vec3(ro, 0.0) + rd * t; float v;
        if (t == tz) {                                                   // back wall
          v = 0.3 + 0.3 * hp.y;
          if (kind > 1.5 && kind < 2.5) {                                // shop: shelving with goods
            float sh = step(0.12, fract(hp.y * 5.0)) * box1(hp.y, 0.08, 0.86, 0.01);
            v = 0.25 + sh * (0.45 + 0.55 * fh1(floor(vec2(hp.x * 14.0, hp.y * 5.0)) + h.x * 9.0));
          } else if (kind > 0.5 && kind < 1.5) v *= 1.0 - 0.55 * step(hp.y, 0.3) * step(0.12, fract(hp.x * 1.6 + h.z));   // desks, partitions
          else if (kind < 0.5) {
            v *= 1.0 - 0.7 * step(hp.y, 0.26 + 0.1 * h.w) * step(0.18 + 0.3 * h.y, hp.x) * step(hp.x, 0.62 + 0.3 * h.z);   // a sofa, a bed
            v += 0.5 * step(0.6, h.y) * box1(hp.x, 0.2 + 0.4 * h.x, 0.34 + 0.4 * h.x, 0.01) * box1(hp.y, 0.45, 0.68, 0.01);   // a picture
          }
        } else if (t == ty) {
          if (rd.y > 0.0) {                                              // ceiling and its fittings
            if (kind > 0.5 && kind < 2.5) v = 0.45 + 3.2 * box1(fract(hp.x * 2.0 + 0.25 + h.x), 0.3, 0.7, 0.03) * box1(fract(hp.z * 2.6 + h.y), 0.3, 0.7, 0.03);   // fluorescent troffers
            else if (kind > 2.5) v = 0.3 + 4.0 * box1(fract(hp.z * 1.5), 0.45, 0.55, 0.02) * box1(fract(hp.x * 0.7), 0.15, 0.85, 0.02);   // deck tubes
            else v = 0.55 + 2.2 * (1.0 - smoothstep(0.05, 0.32, length(hp.xz - vec2(0.5, 0.45))));
          } else v = (kind > 2.5 ? 0.25 : 0.1) + 0.12 * hp.z;           // floor
        } else v = (0.22 + 0.34 * hp.y) * (kind < 0.5 && h.w < 0.3 ? 1.6 : 1.0);   // side walls (a lamp in the corner)
        return v * (1.0 - 0.5 * hp.z);
      }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float fGlass = 0.0, fRough = 0.85, fMetal = 0.0, fWall = 1.0; vec3 fEmis = vec3(0.0); vec3 fTN = vec3(0.0, 0.0, 1.0); float fNs = 0.0, fGy = 0.0, fSide = 0.0, fRoofGlow = 0.0;
        {
          float style = vB.x, seed = vB.y, FH = vB.z, BW = vB.w;
          int st = int(style + 0.5);
          bool roof = vNl.y > 0.5, under = vNl.y < -0.5;
          int layer = st == 2 || st == 10 ? 0 : st == 5 || st == 7 || st == 8 || st == 9 ? 1 : st == 4 ? 3 : 2;   // [cityv2] 9-11: relief (piers, parapets, balcony slabs) in stone / brick / concrete
          vec3 tint = vCol / max(uAvg[layer], vec3(0.02));
          float distF = length(vVL);
          if (roof || under) {
            vec2 ruv = vL.xz / 3.0 + seed;
            vec3 tx = texture(uAlb, vec3(ruv, 3.0)).rgb;
            float n = vn(vL.xz * 0.35 + seed) * 0.6 + vn(vL.xz * 2.1) * 0.4;
            vec3 col = under ? vCol * 0.45 : mix(vec3(0.11, 0.11, 0.115), vec3(0.2, 0.19, 0.18), n) * (0.6 + 0.8 * dot(tx, vec3(0.333)));
            float edge0 = min(vSz.x * 0.5 - abs(vL.x), vSz.z * 0.5 - abs(vL.z));
            if (roof && (st <= 6 || st == 7)) {   // (st 7: a coping / cornice box covers its whole building, so its top IS the roof)
              // [cityv2] round 2: a real roof instead of a black slab. Kind per building: light-grey gravel ballast, a white / gray
              // membrane in rolled sheets with lapped seams, or old tar; tonal patches (repairs, sun-faded sheets), dark ponding
              // where water stands (smoother, so it catches the sky), a lighter coping along the parapet with a dark gutter inside;
              // the parking decks' top level is asphalt with stall stripes. Far: the same colors without the detail terms.
              float rk = fh1(vec2(seed, 41.0));
              vec3 base = rk < 0.4 ? vec3(0.27, 0.26, 0.245) : rk < 0.75 ? vec3(0.35, 0.35, 0.34) : vec3(0.12, 0.115, 0.11);
              if (st == 6) base = vec3(0.16, 0.16, 0.165);
              float grav = dot(tx, vec3(0.333));
              col = base * (0.7 + 0.6 * grav) * (0.82 + 0.3 * n);
              float patchN = vn(vL.xz * 0.12 + seed * 3.0);
              col *= 1.0 + 0.18 * (step(0.7, patchN) - step(patchN, 0.25));
              float pond = smoothstep(0.62, 0.7, vn(vL.xz * 0.08 + seed * 9.0)) * step(edge0, 1e3);
              #ifndef FAR
                if (rk >= 0.4 && rk < 0.75 && st != 6) col *= 1.0 - 0.18 * box1(fract(vL.x / 0.95 + seed), 0.0, 0.05, 0.01);   // membrane seams
                if (rk >= 0.75) col *= 0.85 + 0.3 * vn(vL.xz * 1.7);
                if (st == 6) { float stall = box1(fract(vL.x / 2.7), 0.0, 0.03, 0.004) * step(2.5, abs(vL.z)) * step(abs(vL.z), vSz.z * 0.5 - 1.0); col = mix(col, vec3(0.6, 0.6, 0.56), stall * 0.8); }
              #endif
              col = mix(col, col * 0.45, pond);
              fRough = mix(0.9, 0.25, pond);
              col = mix(col, vCol * 0.75 + 0.12, smoothstep(0.32, 0.18, edge0) * (1.0 - step(edge0, 0.0)));   // the coping
              col *= 1.0 - 0.3 * box1(edge0, 0.32, 0.6, 0.04);                                                  // the gutter inside it
              diffuseColor.rgb = col;
              fRoofGlow = 1.0;
            }
            if (st == 7 && under) {   // the cornice's soffit: modillions in a row
              float a = abs(vNl.x) > 0.5 ? vL.z : vL.x; col *= 0.55 + 0.45 * step(0.5, fract(a / 0.7));
            }
            if (st == 7 || st == 8) col = mix(col, vCol * 0.7, roof ? 0.6 : 0.0);
            float edge = min(vSz.x * 0.5 - abs(vL.x), vSz.z * 0.5 - abs(vL.z));
            if (!(roof && (st <= 6 || st == 7))) { col *= mix(0.7, 1.0, smoothstep(0.0, 0.9, edge)); diffuseColor.rgb = col; fRough = 0.92; }
          } else {
            bool sx = abs(vNl.x) > 0.5;
            vec3 U = sx ? vec3(0.0, 0.0, sign(vNl.x)) : vec3(-sign(vNl.z), 0.0, 0.0);
            float W = sx ? vSz.z : vSz.x, fu = dot(vL, U) + W * 0.5;
            float y = vL.y + vSz.y * 0.5 + vG.w, H = vSz.y + vG.w;
            float face = sx ? (vNl.x > 0.0 ? 1.0 : 2.0) : (vNl.z > 0.0 ? 3.0 : 4.0);
            float du = dot(vVL, U), dy = vVL.y, dn = max(-dot(vVL, vNl), 1e-3);
            // ---- the wall finish: the scan, tinted; macro variation, grime from the street, streaks from the top
            vec2 wuv = vec2(fu + seed * 17.0 + face * 5.3, y) / uTile[layer];
            vec3 tex = texture(uAlb, vec3(wuv, float(layer))).rgb;
            if (layer == 1) tex = mix(vec3(dot(tex, vec3(0.333))), tex, 0.7) * 0.5 + uAvg[1] * 0.5;   // the ashlar's joints softer (it read as cinder block)
            if (layer == 0) tex = mix(vec3(dot(tex, vec3(0.333))), tex, 0.8);
            vec3 wall = tex * mix(vec3(1.0), tint, 0.85);
            float mac = vn(vec2(fu, y) * 0.09 + seed * 3.1) * 0.6 + vn(vec2(fu, y) * 0.33 + seed) * 0.4;
            float streakN = vn(vec2(fu * 1.3 + seed * 7.0, y * 0.04)), streakT = streakN * smoothstep(H - 14.0, H - 0.5, y);
            wall *= (0.8 + 0.4 * mac) * (1.0 - 0.32 * streakT) * mix(0.7, 1.0, smoothstep(0.0, 2.6, y));
            float edgeU = min(fu, W - fu);
            wall *= 1.0 - 0.22 * smoothstep(0.8, 0.1, edgeU);
            #ifndef FAR
              fTN = texture(uNrm, vec3(wuv, float(layer))).xyz * 2.0 - 1.0; fNs = 0.9 * (1.0 - smoothstep(60.0, 180.0, distF));
            #endif
            if (st == 7) {   // trim: cornice / belt course / coping. A moulded profile up the box (vSz.y high)
              float yr = (vL.y / vSz.y) + 0.5, hh = vSz.y;
              float dent = box1(yr, 0.08, 0.34, 0.01) * step(0.45, fract(fu / 0.32));
              float prof = 0.78 + 0.32 * smoothstep(0.34, 0.5, yr) - 0.35 * box1(yr, 0.34, 0.42, 0.02) + 0.2 * box1(yr, 0.72, 0.85, 0.02) - 0.25 * box1(yr, 0.62, 0.7, 0.02);
              diffuseColor.rgb = wall * prof * (1.0 - 0.45 * dent * step(0.5, FH)); fRough = 0.8;
              fNs *= 0.5;
            } else if (st == 8) {   // a crown lit from below: the floodlights' wash fades up each tier, piers catch it harder
              float yr = (vL.y / vSz.y) + 0.5;
              float pier = step(0.5, fract(fu / max(1.2, BW))), wash = mix(0.35, 1.0, pier) * (1.0 - smoothstep(0.0, 1.0, yr) * 0.75);
              vec3 lc = vG.z < 0.33 ? vec3(1.0, 0.82, 0.6) : vG.z < 0.66 ? vec3(0.85, 0.92, 1.0) : vec3(1.0, 0.55, 0.35);
              diffuseColor.rgb = wall;
              fEmis += wall * lc * wash * 1.6 * vG.x;
              fRough = 0.7;
            } else if (st >= 9) {   // [cityv2] relief: plain wall in its finish, its edges catching less light
              float yr = (vL.y / vSz.y) + 0.5;
              diffuseColor.rgb = wall * (1.0 - 0.2 * smoothstep(0.25, 0.0, min(edgeU, 9.0))) * (1.0 - 0.25 * smoothstep(0.08, 0.0, yr) * step(4.0, vSz.y));
              fRough = 0.88;
            } else {
              // ---- the window grid: whole bays between corner piers, whole floors under the parapet
              float PIER = min(st == 5 ? 1.2 : 0.75, W * 0.08), Wi = W - 2.0 * PIER;
              float nb = max(1.0, floor(Wi / BW + 0.5)), bw = Wi / nb;
              float gH = vG.y > 0.5 ? (st == 5 || st == 0 ? max(6.2, FH * 1.55) : max(4.4, FH * 1.3)) : 0.0;   // [cityv2] double-height bases on the stone blocks and the towers
              float topM = st == 5 ? 2.6 : st == 2 ? 1.8 : 1.1;
              float nFull = floor((H - topM - gH) / FH + 0.02);
              float fu2 = fu - PIER, yy = y - gH;
              vec4 R = vec4(0.2, 0.8, 0.2, 0.82); float recess = 0.2, arch = 0.0, kind = 0.0;
              float topFloor = step(nFull - 1.0, floor(yy / FH));
              if (st == 0) { R = vec4(0.012, 0.988, 0.0, 1.0); recess = 0.04; kind = 1.0; }
              else if (st == 1) { R = vec4(0.16, 0.84, 0.26, 0.86); recess = 0.4; kind = 1.0; }
              else if (st == 2) { R = vec4(0.22, 0.78, 0.2, 0.8); recess = 0.22; arch = fh1(vec2(seed, 3.0)) < 0.5 ? topFloor * bw / FH * 0.35 : 0.0; kind = fh1(vec2(seed, 1.0)) < 0.5 ? 0.0 : 1.0; }
              else if (st == 3) { R = vec4(0.0, 1.0, 0.34, 0.88); recess = 0.08; kind = 1.0; }
              else if (st == 4) { R = vec4(0.26, 0.74, 0.3, 0.78); recess = 0.12; kind = 0.0; }
              else if (st == 5) { R = vec4(0.24, 0.76, 0.16, 0.86); recess = 0.32; arch = topFloor * bw / FH; kind = fh1(vec2(seed, 2.0)) < 0.65 ? 1.0 : 0.0; }
              else { R = vec4(0.0, 1.0, 0.36, 0.94); recess = 1.6; kind = 3.0; }
              // [cityv2] base / shaft / crown: the first upper floor of the taller blocks has wider, taller windows; the brick lofts'
              // attic floor small squares; the concrete grids' top floor a recessed band; paired windows on some brick shafts
              float flr = floor(yy / FH), baseZ = step(flr, 0.5) * step(4.5, nFull);
              if (baseZ > 0.5 && (st == 5 || st == 1 || st == 2)) { R.x -= 0.07; R.y += 0.07; R.z -= 0.04; R.w = min(R.w + 0.06, 0.95); }
              if (topFloor > 0.5 && st == 2 && arch == 0.0) { R.z = 0.3; R.w = 0.7; R.x += 0.06; R.y -= 0.06; }
              if (topFloor > 0.5 && st == 1) { R = vec4(0.06, 0.94, 0.34, 0.8); }
              float aa = 0.012;
              vec2 cell = vec2(floor(fu2 / bw), floor(yy / FH)), f = vec2(fract(fu2 / bw), fract(yy / FH));
              float inGrid = step(0.0, fu2) * step(fu2, Wi) * step(0.0, yy) * (1.0 - step(nFull, cell.y));
              float win = opening(f, R, arch, aa) * inGrid;
              bool paired = st == 2 && baseZ < 0.5 && topFloor < 0.5 && fh1(vec2(seed, 7.0)) < 0.45;
              if (paired) win *= 1.0 - box1(f.x, 0.47, 0.53, 0.004);   // two sashes to a bay, a brick mullion between
              if (st == 3) win *= 1.0 - box1(fract(fu / 1.5), 0.0, 0.03, 0.004);
              // the glass sits \`recess\` back: where the ray meets the glass plane outside the opening we see the jamb / head
              vec2 gp = vec2(fu2 + du * recess / dn, yy + dy * recess / dn);
              vec2 gf = vec2(fract(gp.x / bw), fract(gp.y / FH));
              float seeGlass = win;
              #ifndef FAR
                seeGlass = win * opening(gf, R, arch, aa) * step(floor(gp.x / bw), cell.x + 0.5) * step(cell.x - 0.5, floor(gp.x / bw)) * step(floor(gp.y / FH), cell.y + 0.5) * step(cell.y - 0.5, floor(gp.y / FH));
              #else
                gf = f;
              #endif
              float reveal = win - seeGlass;
              // style details on the wall
              if (st == 0) {   // curtain wall: spandrel glass between the vision glass, aluminium caps on the mullions
                float spand = box1(f.y, -0.01, 0.24, 0.01);
                float cap = 1.0 - box1(f.x, 0.012, 0.988, 0.004);
                wall = mix(vCol * 0.5, vec3(0.42, 0.44, 0.45) * (0.7 + 0.5 * fh1(vec2(seed, 9.0))), cap);
                win *= 1.0 - spand; seeGlass *= 1.0 - spand; reveal = 0.0;
                fNs = 0.0;
                float sp = spand * inGrid * (1.0 - cap);
                diffuseColor.rgb = vCol * 0.35; fGlass = sp; fRough = mix(0.85, 0.18, sp); fMetal = cap * 0.8;
              }
              if (st == 1) wall *= 1.0 - 0.3 * box1(f.x, 0.08, 0.16, 0.01) * inGrid - 0.15 * box1(f.y, 0.86, 0.9, 0.01) * inGrid;   // the precast fins' shade
              if (st == 2) {   // stone sills and lintels, a belt course over the street floor
                float sill = box1(f.y, R.z - 0.06, R.z, 0.004) * box1(f.x, R.x - 0.05, R.y + 0.05, 0.004);
                float lint = arch > 0.0 ? 0.0 : box1(f.y, R.w, R.w + 0.07, 0.004) * box1(f.x, R.x - 0.04, R.y + 0.04, 0.004);
                wall = mix(wall, vec3(0.62, 0.58, 0.52) * (0.8 + 0.3 * mac), (sill + lint) * inGrid);
                wall = mix(wall, vec3(0.55, 0.52, 0.47) * (0.8 + 0.3 * mac), box1(y, gH - 0.05, gH + 0.35, 0.01) * step(0.5, vG.y));
                wall *= 1.0 - 0.35 * box1(f.y, R.z - 0.09, R.z - 0.06, 0.004) * box1(f.x, R.x - 0.05, R.y + 0.05, 0.004) * inGrid;   // the sill's shadow
              }
              if (st == 5) {   // pilasters every other bay, a rusticated base, a frieze under the cornice, spandrel panels
                float pil = box1(fract(fu2 / bw * 0.5 + 0.5), 0.44, 0.56, 0.006) * inGrid;
                wall *= 1.0 + 0.12 * pil - 0.25 * box1(fract(fu2 / bw * 0.5 + 0.5), 0.42, 0.44, 0.004) * inGrid;
                float rust = (1.0 - step(gH + FH, y)) * step(0.85, fract(y / 0.62));
                wall *= 1.0 - 0.4 * rust;
                wall *= 1.0 - 0.18 * box1(f.y, -0.01, R.z - 0.02, 0.01) * box1(f.x, R.x, R.y, 0.01) * inGrid;   // recessed spandrel panel
                wall *= 1.0 - 0.3 * box1(y, H - topM - 0.2, H - topM + 0.1, 0.02);
              }
              if (st != 0 && st != 6) wall *= 1.0 - (st == 5 || st == 2 ? 0.38 : 0.2) * smoothstep(H - topM - 2.4, H - topM + 0.2, y) * (1.0 - step(H - 0.6, y));   // [cityv2] the cornice's shadow on the top floor
              wall *= 1.0 - 0.12 * box1(f.y, -0.01, 0.05, 0.005) * inGrid * step(1.5, float(st == 1 || st == 3 ? 2 : 0));   // slab line on the concrete fronts
              // ---- the rooms
              vec2 key = cell + vec2(seed * 13.1 + face * 7.0, seed);
              vec4 hh = vec4(fh1(key), fh1(key + 7.3), fh1(key + 3.1), fh1(key + 9.7));
              float floorOn = step(kind > 0.5 ? 0.88 : 0.96, fh1(vec2(cell.y + seed * 3.0, face * 0.3)));
              // [cityv2] lights in clusters: offices lit in patches (a department working late) and the odd whole floor, homes warm and
              // sparse, a few lit rooms next to each other on a floor
              float clus = vn(vec2(cell.x * 0.33 + seed * 5.0, cell.y * 0.75 + face * 3.0));
              float on = kind > 0.5 && kind < 2.5 ? max(step(1.0 - vG.x * 1.6, clus) * step(0.22, hh.x), floorOn * step(0.15, hh.x))
                                                 : max(step(1.0 - vG.x, hh.x) * step(0.3, clus), step(0.82, clus) * step(0.45, hh.x));
              if (st == 6) on = 1.0;
              vec3 lc = kind > 0.5 && kind < 2.5 ? mix(vec3(0.78, 0.86, 0.95), vec3(0.95, 0.95, 0.88), hh.y) : kind > 2.5 ? vec3(0.85, 0.92, 0.95) * 0.6
                      : (hh.y < 0.85 ? mix(vec3(1.0, 0.58, 0.28), vec3(1.0, 0.75, 0.5), hh.z) : vec3(0.75, 0.85, 1.0));
              if (vG.z > 0.5 && kind < 0.5 && hh.y > 0.6) lc = vec3(0.85, 0.9, 0.95);
              float depth = max(bw, FH) * (0.9 + 0.6 * hh.z) * (st == 6 ? 3.0 : 1.0);
              float rl = 0.6;
              #ifndef FAR
                rl = room(gf, vec3(du / bw, dy / FH, dn / depth), kind, hh);
              #endif
              float blind = kind < 0.5 ? (step(0.7, hh.w) * smoothstep(0.62, 0.58, 1.0 - gf.y) * 0.75 + step(0.9, hh.z) * smoothstep(0.32, 0.4, abs(gf.x - 0.5)) * 0.8)
                          : step(0.55, hh.w) * (0.4 + 0.6 * step(0.5, fract(gf.y * 22.0))) * smoothstep(0.5, 0.45, 1.0 - gf.y) * 0.7;   // drapes, a curtain / office blinds
              float tv = kind < 0.5 && hh.y > 0.85 ? 0.55 + 0.45 * sin(uTime * (5.0 + 9.0 * hh.z) + hh.x * 40.0) * sin(uTime * 2.3 + hh.w * 20.0) : 1.0;
              // [cityv2] blinds at every height (offices: venetian slats from the head down to a different level in every window;
              // homes: drapes drawn in from the sides by different amounts, a roller shade); they also show on the unlit windows
              float wy = clamp((gf.y - R.z) / max(R.w - R.z, 0.01), 0.0, 1.0), h5 = fh1(key + 11.3), h6 = fh1(key + 17.9);
              float cover = kind > 0.5 && kind < 2.5 ? step(st == 0 ? 0.8 : 0.35, h5) * step(1.0 - mix(0.12, 0.95, h6), wy) * (0.75 + 0.25 * step(0.45, fract(gf.y * 30.0)))
                          : kind < 0.5 ? max(step(0.4, h5) * smoothstep(mix(0.42, 0.1, h6), mix(0.42, 0.1, h6) + 0.03, abs(gf.x - 0.5)), step(0.8, h6) * step(1.0 - mix(0.2, 0.7, h5), wy)) : 0.0;
              vec3 blindC = kind > 0.5 ? (st == 0 ? vec3(0.16, 0.16, 0.15) : vec3(0.42, 0.42, 0.4) * ${ENV3_OFF ? '1.0' : '(on > 0.5 ? 1.0 : 0.38)'}) : mix(vec3(0.5, 0.38, 0.26), vec3(0.62, 0.6, 0.55), h5);
              float board = (st == 2 ? step(0.968, fh1(key + 21.7)) : st == 4 ? step(0.985, fh1(key + 21.7)) : 0.0) * (1.0 - step(nFull - 0.5, cell.y + 0.0) * 0.0);
              if (board > 0.5) on = 0.0;
              vec3 lit = lc * rl * (1.0 - blind * 0.8) * (0.6 + 0.8 * hh.w) * tv;
              vec3 dim = vec3(0.016, 0.017, 0.02) * rl * (0.5 + hh.z);   // unlit: dark rooms, a hall light's spill
              vec3 roomE = on > 0.5 ? lit * (1.0 - cover * 0.8) + lc * cover * 0.22 : dim * (1.0 - cover);
              // ---- the street floor: shops, signs, shutters, lobbies
              float shopG = 0.0;
              if (gH > 0.0 && y < gH) {
                float sb = 3.0 + 2.5 * fh1(vec2(seed, 5.0)), bay = floor(fu / sb), sf = fract(fu / sb), kindS = fh1(vec2(bay * 0.37 + seed, face));
                float door = box1(sf, 0.38, 0.62, 0.004) * step(fh1(vec2(bay, seed + 2.0)), 0.35);
                float gl = box1(y, 0.5, gH - 1.15, 0.008) * box1(sf, 0.05, 0.95, 0.004) * smoothstep(0.6, 1.2, edgeU);
                if (gH > 5.5) gl *= 1.0 - box1(y, 3.3, 3.45, 0.006);   // [cityv2] the tall bases' transom bar
                gl = max(gl, door * box1(y, 0.02, gH - 1.15, 0.008));
                float shut = step(kindS, 0.32), lobby = step(0.88, kindS);
                vec3 front = mix(vec3(0.05), wall * 0.6, 0.3);
                if (shut > 0.5) {
                  float sU = box1(sf, 0.03, 0.97, 0.004) * box1(y, 0.02, gH - 1.05, 0.008);
                  vec3 sc = texture(uAlb, vec3(1.0 - sf, 1.0 - y / (gH - 1.05), fh1(vec2(bay, seed)) < 0.45 ? 5.0 : 4.0)).rgb;
                  sc *= 0.3 * (0.7 + 0.3 * step(0.2, fract(y / 0.085))) * (0.75 + 0.5 * vn(vec2(fu * 0.8, y * 1.5) + seed));   // dull galvanized steel, grimy
                  wall = mix(wall, sc, sU); fMetal = mix(fMetal, 0.5, sU); gl = 0.0;
                }
                wall = mix(wall, vec3(0.08, 0.08, 0.085), box1(y, 0.0, 0.5, 0.004) * box1(sf, 0.05, 0.95, 0.004) * (1.0 - shut));   // kickplate
                // the sign band: a backlit box sign over most shops (blocky letters), dark fascia otherwise
                float band = box1(y, gH - 1.05, gH - 0.3, 0.008) * box1(sf, 0.04, 0.96, 0.004);
                float signOn = step(0.4, fh1(vec2(bay + 3.0, seed))) * (1.0 - lobby);
                float ly = (y - (gH - 1.05)) / 0.75, sRow = floor(fh1(vec2(bay + 5.0, seed)) * 32.0);
                // the sign itself: one of 32 made-up shop names (a canvas atlas, 2 x 16 signs of 512 x 64 px), read left to right
                vec2 suv = vec2((mod(sRow, 2.0) + clamp((1.0 - sf - 0.04) / 0.92, 0.0, 1.0)) * 0.5, 1.0 - (floor(sRow / 2.0) + 1.0 - clamp(ly, 0.0, 1.0)) / 16.0);
                vec3 sTex = texture(uSigns, suv).rgb;
                wall = mix(wall, vec3(0.04), band * (1.0 - signOn) * 0.85);
                fEmis += band * signOn * sTex * 1.5; wall = mix(wall, sTex * 0.4, band * signOn);
                diffuseColor.rgb = wall;
                float sKind = lobby > 0.5 ? 1.0 : 2.0;
                float srl = 0.7;
                #ifndef FAR
                  srl = room(vec2(sf, clamp(y / gH, 0.0, 1.0)), vec3(du / sb, dy / gH, dn / 6.0), sKind, vec4(fh1(vec2(bay, 1.0)), fh1(vec2(bay, 2.0)), 0.5, 0.5));
                #endif
                float sOn = step(0.45, fh1(vec2(bay + seed, face + 4.0)));
                vec3 sl = (lobby > 0.5 ? vec3(1.0, 0.8, 0.55) * 0.5 : mix(vec3(1.0, 0.85, 0.65), vec3(0.85, 0.95, 1.0), step(0.5, fh1(vec2(bay, 4.0))))) * srl * mix(0.05, 0.75, sOn);
                win = gl; seeGlass = gl; reveal = 0.0; roomE = sl; shopG = gl;
              }
              // ---- the sash / frames inside the opening: painted wood on the old blocks, dark aluminium on the rest
              float frameW = st == 0 ? 0.0 : st == 2 || st == 5 ? 0.05 : 0.03;
              float inR = box1(gf.x, R.x + frameW, R.y - frameW, 0.006) * box1(gf.y, R.z + frameW * 1.4, R.w - frameW * 1.4 + (arch > 0.0 ? 0.3 : 0.0), 0.006);
              float rail = (st == 2 || st == 4) ? box1(gf.y, (R.z + R.w) * 0.5 - 0.02, (R.z + R.w) * 0.5 + 0.02, 0.004) : st == 5 ? box1(gf.x, 0.49, 0.51, 0.004) + box1(gf.y, R.w - 0.24 * (R.w - R.z), R.w - 0.22 * (R.w - R.z), 0.004) * step(arch, 0.0) : st == 1 ? box1(gf.x, 0.49, 0.515, 0.004) : 0.0;
              float sash = clamp((1.0 - inR) + rail, 0.0, 1.0) * seeGlass * step(0.5, frameW * 100.0) * (1.0 - shopG);
              vec3 sashC = st == 2 || st == 5 ? (fh1(vec2(seed, 31.0)) < 0.5 ? vec3(0.52, 0.5, 0.46) : vec3(0.1, 0.12, 0.1)) : vec3(0.12, 0.12, 0.13);
              wall = mix(wall, sashC, sash); seeGlass *= 1.0 - sash; reveal = max(reveal, 0.0);
              // ---- reflections in the glass: the night sky glow above, the lit city below the horizon (specks of other windows
              // and lamps), each pane slightly bowed so a curtain wall's reflection breaks up panel by panel; Fresnel-weighted
              vec3 vdir = normalize(vVL);
              float bow = st == 0 ? 0.012 : 0.05;   // [cityv2] round 2: the towers' panes barely bowed (0.06 made a checkerboard of pink sky glow)
              vec3 nn = vNl + U * (fh1(cell + seed) - 0.5) * bow + vec3(0.0, (fh1(cell + seed + 4.0) - 0.5) * bow, 0.0);
              vec3 rr = reflect(vdir, normalize(nn));
              float cosI = clamp(-dot(vdir, vNl), 0.0, 1.0), fres = 0.04 + 0.96 * pow(1.0 - cosI, 5.0);
              vec3 skyR = mix(vec3(0.26, 0.13, 0.07), vec3(0.03, 0.03, 0.05), smoothstep(0.0, 0.5, rr.y));
              float az = atan(rr.x, rr.z);
              float specks = step(0.86, vn(vec2(az * 140.0, rr.y * 260.0) + seed)) * step(rr.y, 0.1) * step(-0.35, rr.y) * (0.3 + 0.7 * vn(vec2(az * 9.0, rr.y * 20.0)));
              vec3 cityR = vec3(0.05, 0.035, 0.03) * (1.0 - smoothstep(-0.4, 0.0, -rr.y) * 0.5) + vec3(1.0, 0.72, 0.42) * specks * 0.9;
              vec3 refl = (rr.y > 0.02 ? skyR : cityR) * (0.12 + 1.4 * fres) * (st == 0 ? 0.8 : 1.0);
              // ---- compose
              wall = mix(wall, wall * 0.45, reveal);
              if (st != 0 || gH > 0.0 && y < gH) diffuseColor.rgb = mix(wall, vec3(0.02, 0.022, 0.026), seeGlass);
              else diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - inGrid) + wall * 0.0 + diffuseColor.rgb * 0.0, vec3(0.018, 0.022, 0.026), seeGlass);
              if (st == 0) diffuseColor.rgb = mix(mix(vCol * 0.35, wall, 1.0 - box1(f.x, 0.012, 0.988, 0.004)) * inGrid + wall * (1.0 - inGrid), vec3(0.016, 0.02, 0.024), seeGlass);
              {   // [cityv2] blinds / drapes and boarded-up windows over the glass
                float cv = clamp(cover, 0.0, 1.0) * seeGlass * (1.0 - shopG) * 0.92, bd = board * win * (1.0 - shopG);
                diffuseColor.rgb = mix(diffuseColor.rgb, blindC * (0.55 + 0.45 * hh.z), cv);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.28, 0.19) * (0.7 + 0.4 * vn(vec2(fu * 3.0, y * 9.0))) * (1.0 - 0.3 * step(0.93, fract(fu * 0.82))), bd);
                seeGlass *= 1.0 - cv * 0.85; seeGlass *= 1.0 - bd; roomE *= 1.0 - bd; reveal *= 1.0 - bd * 0.5;
              }
              fGlass = max(fGlass, seeGlass * (st == 6 ? 0.0 : 1.0));
              if (st == 6) diffuseColor.rgb = mix(wall, vec3(0.03), seeGlass);
              fWall = 1.0 - max(seeGlass, reveal);
              fNs *= fWall;
              fRough = mix(st == 0 ? fRough : 0.86, 0.06 + 0.06 * hh.z, fGlass);
              fEmis += roomE * seeGlass * (st == 0 || st == 3 ? 1.25 : 1.4) + (on > 0.5 ? lc * 0.15 * reveal : vec3(0.0)) + refl * fGlass * (st == 6 ? 0.0 : 1.0);
              // the glass towers' crown: an LED band round the top floor on some
              if (st == 0 && fh1(vec2(seed, 11.0)) < 0.35) fEmis += vec3(0.7, 0.85, 1.0) * 1.6 * box1(y, H - 1.4, H - 1.0, 0.02);
            }
            // the street's warm bounce on the lower floors and the sky glow on the rest (the faces toward the bright side get more)
            fGy = y; fSide = 1.0;
          }
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = fRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = fMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (fNs > 0.001) { vec3 bv = normalize(vUpv - dot(vUpv, normal) * normal); vec3 tv = normalize(cross(bv, normal)) * sign(dot(cross(bv, normal), vTv)); normal = normalize(normal * fTN.z + (tv * fTN.x + bv * fTN.y) * fNs); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += fEmis;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.12, 0.105, 0.11) * fRoofGlow;   // [cityv2] the city glow on the roofs (they went pure black)
        if (fSide > 0.5) {
          vec3 nW = inverseTransformDirection(normal, viewMatrix);
          float ori = 0.5 + 0.5 * dot(normalize(nW.xz + vec2(1e-4)), vec2(0.55, -0.835));
          vec3 glow = mix(vec3(0.15, 0.14, 0.18), vec3(0.22, 0.17, 0.15), exp(-fGy * 0.03)) * (0.45 + 0.7 * ori);
          totalEmissiveRadiance += diffuseColor.rgb * fWall * (vec3(1.0, 0.72, 0.45) * 0.75 * exp(-fGy * 0.11) * step(vG.w, 0.5) + glow * 0.8);
        }`);
  };
  m.customProgramCacheKey = () => 'cityv2-facade' + (far ? '-far' : '');
  return m;
}
