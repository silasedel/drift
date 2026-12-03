import * as THREE from 'three';
import { Simplex, RNG } from './noise.js';

const cache = new Map();
function cached(key, fn) { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

export function glowTexture() {
  return cached('glow', () => {
    const c = canvas(128, 128), g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.15, 'rgba(255,255,255,0.85)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.25)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}

export function flareTexture() {
  return cached('flare', () => {
    const c = canvas(256, 256), g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.08, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.2)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'lighter';
    const streak = g.createLinearGradient(0, 128, 256, 128);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    streak.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = streak; g.fillRect(0, 124, 256, 8);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}

export function cloudTexture(seed = 3) {
  return cached('cloud' + seed, () => {
    const S = 256, c = canvas(S, S), g = c.getContext('2d');
    const img = g.createImageData(S, S);
    const n = new Simplex(seed);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = (x - S / 2) / (S / 2), dy = (y - S / 2) / (S / 2);
      const r = Math.sqrt(dx * dx + dy * dy);
      let f = n.fbm2(x / 50, y / 50, 5) * 0.5 + 0.5;
      let a = Math.max(0, 1 - r) ** 1.4 * (0.35 + f * 0.95);
      a = Math.max(0, Math.min(1, a * 1.5 - 0.08));
      const shade = 200 + f * 55 - dy * 30;
      const i = (y * S + x) * 4;
      img.data[i] = shade; img.data[i + 1] = shade; img.data[i + 2] = shade; img.data[i + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}

// Building window emissive texture (night city)
export function windowTexture(seed = 7, lit = 0.35, hue = 'warm') {
  return cached('win' + seed + lit + hue, () => {
    const W = 128, H = 256, c = canvas(W, H), g = c.getContext('2d');
    const r = new RNG(seed);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const cols = 8, rows = 32;
    const cw = W / cols, ch = H / rows;
    const palettes = {
      warm: ['#ffd29a', '#ffb870', '#fff1d0', '#9fe8ff'],
      cool: ['#8fe9ff', '#b6c8ff', '#e9f4ff', '#ff9ee8'],
    };
    const pal = palettes[hue] || palettes.warm;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (r.next() < lit) {
        g.fillStyle = r.pick(pal);
        g.globalAlpha = r.range(0.35, 1);
        g.fillRect(x * cw + 2, y * ch + 2, cw - 4, ch - 3);
      }
    }
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
    return t;
  });
}

// Neon sign with text (supports CJK if the system has fonts)
export function neonSignTexture(text, color = '#ff3df5', vertical = true, bg = 'rgba(10,0,20,0.85)') {
  return cached('neon' + text + color + vertical, () => {
    const W = vertical ? 128 : 512, H = vertical ? 128 * Math.max(1, [...text].length) : 160;
    const c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = color; g.lineWidth = 5; g.shadowColor = color; g.shadowBlur = 18;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = '#fff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = [...text];
    if (vertical) {
      g.font = 'bold 92px "Hiragino Sans", "Noto Sans CJK JP", "Yu Gothic", "Microsoft YaHei", sans-serif';
      chars.forEach((ch, i) => {
        g.shadowBlur = 24; g.fillStyle = color; g.fillText(ch, W / 2, 64 + i * 128);
        g.shadowBlur = 6; g.fillStyle = '#ffffff'; g.globalAlpha = 0.85; g.fillText(ch, W / 2, 64 + i * 128); g.globalAlpha = 1;
      });
    } else {
      g.font = 'bold 96px "Orbitron", "Hiragino Sans", sans-serif';
      g.shadowBlur = 24; g.fillStyle = color; g.fillText(text, W / 2, H / 2 + 4);
      g.shadowBlur = 6; g.fillStyle = '#fff'; g.globalAlpha = 0.85; g.fillText(text, W / 2, H / 2 + 4); g.globalAlpha = 1;
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}

// Generic noisy rock / ground detail texture (grayscale, used as map to break up vertex colours)
export function detailTexture(seed = 11) {
  return cached('detail' + seed, () => {
    const S = 256, c = canvas(S, S), g = c.getContext('2d');
    const img = g.createImageData(S, S);
    const n = new Simplex(seed);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // tileable via 4D-ish trick: sample on torus
      const a = (x / S) * Math.PI * 2, b = (y / S) * Math.PI * 2;
      const v = n.fbm3(Math.cos(a) * 1.6, Math.sin(a) * 1.6 + Math.cos(b) * 1.6, Math.sin(b) * 1.6, 5) * 0.5 + 0.5;
      const s = 170 + v * 85;
      const i = (y * S + x) * 4;
      img.data[i] = s; img.data[i + 1] = s; img.data[i + 2] = s; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  });
}

export function stripeTexture() {
  return cached('stripe', () => {
    const c = canvas(64, 256), g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.2, 'rgba(255,255,255,0.9)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}
