# [karstv6] Karst Peaks v6: the road's rock (the terrain's rock layer, the cut faces, the overhangs) from Poly Haven's
# marble_cliff_03 (CC0, Amal Kumar): a jointed, bedded cliff of warm buff stone with iron-stained blocks, dark wet seeps and
# fine fractures, toned toward the gray-tan Zhangjiajie quartz sandstone (its ochre stains kept), written to public/drift/tex:
#   karst_cliff  2048 col, nrm, arm (+ _h 1024)   ground.js GROUND.karst layer 0 (triplanar on the steep faces); was 1024
#                                                from aerial_rocks_02 (the user: "really much higher resolution rock textures")
# python3 tools/env/scripts/build_karst_tex6.py <polyhaven download dir> <project root>
import sys, os
import numpy as np
from PIL import Image
SRC, ROOT = sys.argv[1], sys.argv[2]
OUT = os.path.join(ROOT, 'public/drift/tex')
def load(n, k, r='4k'):
    return Image.open(os.path.join(SRC, f'{n}_{k}_{r}.jpg')).convert('RGB')
def save(im, name, size, q=88):
    im = im.resize((size, size), Image.LANCZOS) if im.size[0] != size else im
    im.save(os.path.join(OUT, name), quality=q, optimize=True, progressive=True)
def srgb2lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def lin2srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)
def arr(im): return srgb2lin(np.asarray(im).astype(np.float32) / 255.0)
def img(a): return Image.fromarray((lin2srgb(a) * 255 + 0.5).astype(np.uint8))
def lum(a): return (a * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True)
def sat(a, k): L = lum(a); return L + (a - L) * k

N = 'marble_cliff_03'
a = arr(load(N, 'diff').resize((2048, 2048), Image.LANCZOS))
L = lum(a)
# how ochre (iron-stained) a texel is: kept warmer than the rest, which goes to a gray-tan
ochre = np.clip(((a[..., 0:1] - a[..., 2:3]) / np.maximum(L, 1e-3) - 0.9) * 1.6, 0, 1)
base = sat(a, 0.34) * np.array([0.97, 0.98, 1.0])
stain = sat(a, 0.68) * np.array([1.01, 0.97, 0.9])
c = base * (1 - ochre) + stain * ochre
c = c / max(lum(c).mean(), 1e-4) * 0.17   # the terrain's rock layer sits at the old karst_cliff's mean
save(img(c), 'karst_cliff_col.jpg', 2048, 90)
save(load(N, 'nor_gl'), 'karst_cliff_nrm.jpg', 2048, 90)
save(load(N, 'arm'), 'karst_cliff_arm.jpg', 2048, 88)
save(Image.open(os.path.join(SRC, f'{N}_disp_4k.jpg')).convert('L').convert('RGB'), 'karst_cliff_h.jpg', 1024, 85)
print('ok', float(lum(c).mean()))
