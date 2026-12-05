# [karst] Karst Peaks texture sets from Poly Haven scans (CC0), written to public/drift/tex as <name>_col/_nrm/_arm/_h.jpg:
#   karst_rock   2048  cliff_side recoloured from orange Utah beds to Zhangjiajie quartz sandstone: pale buff-grey, a cool
#                      grey cast in the recesses, the horizontal bedding kept (the pillars and the massif faces)
#   karst_cliff  1024  the same at terrain-layer size (ground.js GROUND.karst layer 0)
#   karst_lichen 1024  lichen_rock, a touch darker and greener: wet, lichen-blotched rock (blended in where water runs)
#   karst_moss   1024  mossy_rock: moss-covered ledges
#   karst_stone  2048  japanese_stone_wall, cooler and greyer: the dressed-stone arch bridge and its parapets
# python3 tools/env/scripts/build_karst_tex.py <polyhaven download dir> <project root>
import sys, os
import numpy as np
from PIL import Image, ImageFilter
SRC, ROOT = sys.argv[1], sys.argv[2]
OUT = os.path.join(ROOT, 'public/drift/tex')
def load(n, k): return Image.open(os.path.join(SRC, f'{n}_{k}_2k.jpg')).convert('RGB')
def save(im, name, size, q=88):
    im = im.resize((size, size), Image.LANCZOS) if im.size[0] != size else im
    im.save(os.path.join(OUT, name), quality=q, optimize=True)
def srgb2lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def lin2srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)
def recolor(im, tint, keep=0.18, gamma=1.0, gain=1.0, cool=None):
    a = srgb2lin(np.asarray(im).astype(np.float32) / 255.0)
    lum = (a * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True)
    lum = (lum / max(lum.mean(), 1e-4)) ** gamma
    out = lum * np.array(tint, np.float32) * gain
    if cool is not None:   # the darker recesses drift toward a cool grey
        d = np.clip(1.0 - lum, 0, 1); out = out * (1 - 0.5 * d) + lum * np.array(cool, np.float32) * gain * 0.5 * d
    out = out * (1 - keep) + a * keep * (np.array(tint).mean() * gain / max(a.mean(), 1e-4))
    return Image.fromarray((lin2srgb(out) * 255).astype(np.uint8))
def set_(src, name, size, col, h=False):
    save(col, f'{name}_col.jpg', size)
    save(load(src, 'nor_gl'), f'{name}_nrm.jpg', size, 90)
    save(load(src, 'arm'), f'{name}_arm.jpg', size)
    if h: save(load(src, 'disp').convert('L').convert('RGB'), f'{name}_h.jpg', size, 85)   # terrain layers only (height-blended transitions)
rock = recolor(load('cliff_side', 'diff'), [0.42, 0.40, 0.36], keep=0.12, gamma=1.1, cool=[0.30, 0.32, 0.33])
set_('cliff_side', 'karst_rock', 2048, rock)
set_('cliff_side', 'karst_cliff', 1024, rock, h=True)
lich = recolor(load('lichen_rock', 'diff'), [0.25, 0.26, 0.23], keep=0.45, gamma=1.0)
set_('lichen_rock', 'karst_lichen', 1024, lich)
moss = recolor(load('mossy_rock', 'diff'), [0.2, 0.25, 0.12], keep=0.7, gamma=0.9)
set_('mossy_rock', 'karst_moss', 1024, moss)
stone = recolor(load('japanese_stone_wall', 'diff'), [0.38, 0.38, 0.36], keep=0.35, gamma=1.0)
set_('japanese_stone_wall', 'karst_stone', 2048, stone)
print('ok')
