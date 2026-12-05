# [karstv2] Karst Peaks v2 texture sets from Poly Haven scans (CC0), written to public/drift/tex as <name>_col/_nrm/_arm(/_h).jpg:
#   karst_rock   2048 col, nrm, arm           aerial_rocks_02: fractured grey quartzite blocks split by vertical joints, moss and
#                                            lichen in the cracks (the pillars' macro layer, ~16 m a repeat)
#   karst_rockd  2048                       rock_face_03, turned grey: the close-up detail layer (cracks, pits, ~3.5 m a repeat)
#   karst_cliff  1024 (+ _h)                the macro rock at terrain-layer size (ground.js GROUND.karst layer 0: the massif)
#   karst_stone  2048                       castle_wall_varriation: coursed grey-green stone (the arch's spandrels, the gate walls)
#   karst_ashlar 2048                       stone_wall_04: dressed ashlar (voussoirs, coping, balustrades, curbs)
# python3 tools/env/scripts/build_karst_tex2.py <polyhaven download dir> <project root>
import sys, os
import numpy as np
from PIL import Image
SRC, ROOT = sys.argv[1], sys.argv[2]
OUT = os.path.join(ROOT, 'public/drift/tex')
def load(n, k, r):
    return Image.open(os.path.join(SRC, f'{n}_{k}_{r}.jpg')).convert('RGB')
def save(im, name, size, q=86):
    im = im.resize((size, size), Image.LANCZOS) if im.size[0] != size else im
    im.save(os.path.join(OUT, name), quality=q, optimize=True, progressive=True)
def srgb2lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def lin2srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)
def arr(im): return srgb2lin(np.asarray(im).astype(np.float32) / 255.0)
def img(a): return Image.fromarray((lin2srgb(a) * 255 + 0.5).astype(np.uint8))
def lum(a): return (a * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True)
def sat(a, k): L = lum(a); return L + (a - L) * k

# the macro rock: keep the scan's own greys and greens, the lime moss pulled to a deep damp green, the rock a cool grey
a = arr(load('aerial_rocks_02', 'diff', '4k'))
g = np.clip((a[..., 1:2] - np.maximum(a[..., 0:1], a[..., 2:3])) * 9.0, 0, 1)   # how green (moss) a texel is
rockc = sat(a, 0.35) * np.array([0.98, 0.99, 1.0]) * 0.92
mossc = sat(a, 0.85) * np.array([0.62, 0.78, 0.48])
a2 = rockc * (1 - g) + mossc * g
a2 = a2 / max(lum(a2).mean(), 1e-4) * 0.17
save(img(a2), 'karst_rock_col.jpg', 2048, 90)   # (renderer.js caps image textures at 2048: the detail layer carries the close-up resolution)
save(load('aerial_rocks_02', 'nor_gl', '4k'), 'karst_rock_nrm.jpg', 2048, 90)
arm = np.asarray(load('aerial_rocks_02', 'arm', '4k')).copy()
save(Image.fromarray(arm), 'karst_rock_arm.jpg', 2048, 88)
# terrain layer 0 (the massif): the same rock, its height from the scan's displacement
save(img(a2), 'karst_cliff_col.jpg', 1024, 88)
save(load('aerial_rocks_02', 'nor_gl', '4k'), 'karst_cliff_nrm.jpg', 1024, 90)
save(Image.fromarray(arm), 'karst_cliff_arm.jpg', 1024, 88)
save(Image.open(os.path.join(SRC, 'aerial_rocks_02_disp_2k.jpg')).convert('L').convert('RGB'), 'karst_cliff_h.jpg', 1024, 85)

# the detail layer: rock_face_03 to a neutral grey (its luminance and relief are what the shader uses)
d = arr(load('rock_face_03', 'diff', '2k'))
d2 = sat(d, 0.12) * np.array([0.95, 0.98, 1.04]); d2 = d2 / max(lum(d2).mean(), 1e-4) * 0.2
save(img(d2), 'karst_rockd_col.jpg', 2048, 86)
save(load('rock_face_03', 'nor_gl', '2k'), 'karst_rockd_nrm.jpg', 2048, 90)
save(load('rock_face_03', 'arm', '2k'), 'karst_rockd_arm.jpg', 2048, 88)

# the arch's walls: coursed stone, the rusty blocks toned down toward grey-green
s = arr(load('castle_wall_varriation', 'diff', '2k'))
s2 = sat(s, 0.55) * np.array([0.96, 1.0, 0.98]); s2 = s2 / max(lum(s2).mean(), 1e-4) * 0.16
save(img(s2), 'karst_stone_col.jpg', 2048, 86)
save(load('castle_wall_varriation', 'nor_gl', '2k'), 'karst_stone_nrm.jpg', 2048, 90)
save(load('castle_wall_varriation', 'arm', '2k'), 'karst_stone_arm.jpg', 2048, 88)

# dressed ashlar: a weathered grey granite
t = arr(load('stone_wall_04', 'diff', '2k'))
t2 = sat(t, 0.4) * np.array([0.97, 0.99, 1.0]); t2 = t2 / max(lum(t2).mean(), 1e-4) * 0.2
save(img(t2), 'karst_ashlar_col.jpg', 2048, 86)
save(load('stone_wall_04', 'nor_gl', '2k'), 'karst_ashlar_nrm.jpg', 2048, 90)
save(load('stone_wall_04', 'arm', '2k'), 'karst_ashlar_arm.jpg', 2048, 88)
print('ok')
