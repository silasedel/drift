#!/usr/bin/env python3
# [polishN] Terrain layer sets for the photoreal pass on the older nature maps (Skyreach Valley, Glacier Pass, Coastal Cliffs,
# Red Rock, the two circuits), from Poly Haven scans (CC0, polyhaven.com), downloaded to
# /Users/silasedel/dw_overnight/downloads/polishN/raw/ (2K jpg: <id>_{diff,nor_gl,arm,disp}_2k.jpg).
#   terrain layers (1024 px: terrain.js packs its layers at 1024)
#     vl_cliff  <- aerial_rocks_02   jointed grey granite with moss and grass in the joints: the valley's walls and cuts
#     vl_scree  <- gray_rocks        angular grey talus under the walls, river bars
#     gp_snow   <- snow_02           wind-packed snow (drifts, crust): Glacier Pass cover
# Output: public/drift/tex/<name>_{col,nrm,arm,h}.jpg  (arm = R occlusion, G roughness, B metalness; nrm OpenGL +Y)
#   python3 -E -P tools/env/scripts/build_polish_tex.py [name ...]
import os, sys
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
RAW = '/Users/silasedel/dw_overnight/downloads/polishN/raw'
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OUT = R + '/public/drift/tex'
ONLY = set(sys.argv[1:])

def load(id, m, S, mode='RGB'):
    return Image.open(f'{RAW}/{id}_{m}_2k.jpg').convert(mode).resize((S, S), Image.LANCZOS)
def f32(im): return np.asarray(im).astype(np.float32) / 255
def img(a, mode=None): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), mode)
def blur(a, r): return f32(img(a).filter(ImageFilter.GaussianBlur(r)))
def lum(c): return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722
def sat(c, k): L = lum(c)[..., None]; return L + (c - L) * k

def save(name, col, nrm, arm, h=None, q=88):
    col.save(f'{OUT}/{name}_col.jpg', quality=q); nrm.save(f'{OUT}/{name}_nrm.jpg', quality=q); arm.save(f'{OUT}/{name}_arm.jpg', quality=q)
    if h is not None: h.save(f'{OUT}/{name}_h.jpg', quality=92)
    print(name, col.size)

def std_set(name, id, S, grade=None, rough=None, h=True):
    if ONLY and name not in ONLY: return
    col = f32(load(id, 'diff', S))
    if grade: col = grade(col)
    nrm = load(id, 'nor_gl', S); arm = f32(load(id, 'arm', S))
    arm[..., 2] = 0
    if rough: arm[..., 1] = rough(arm[..., 1], col)
    hh = load(id, 'disp', S, 'L') if h else None
    save(name, img(col), nrm, img(arm), hh)

S = 1024
# valley walls: the moss kept but pulled toward the valley's autumn olive (not lime), the granite a touch warmer for the sunset
def vl_cliff(c):
    L = lum(c)[..., None]; g = c[..., 1:2] - (c[..., 0:1] + c[..., 2:3]) * 0.5   # moss: green over red / blue
    m = np.clip(g * 9, 0, 1)
    moss = sat(c, 0.55) * np.array([0.92, 0.9, 0.7])
    rock = sat(c, 0.7) * np.array([1.02, 1.0, 0.97])
    return np.clip((rock * (1 - m) + moss * m) * 1.04, 0, 1)
std_set('vl_cliff', 'aerial_rocks_02', S, grade=vl_cliff, rough=lambda r, c: np.clip(r, 0.55, 1))
# talus: angular grey blocks, the scan's leaf flecks dulled
std_set('vl_scree', 'gray_rocks', S, grade=lambda c: sat(c, 0.75) * np.array([0.98, 0.98, 0.97]), rough=lambda r, c: np.clip(r, 0.55, 1))
# Glacier Pass: the old clean snow albedo, with the relief of a real scan (Poly Haven snow_02: wind-packed drifts and crust)
# in its normal and height maps and a soft drift shading in the colour (the scan's own colour carries twig marks that repeat)
def gp_snow():
    if ONLY and 'gp_snow' not in ONLY: return
    old = f32(Image.open(f'{OUT}/snow_col.jpg').convert('RGB').resize((S, S), Image.LANCZOS))
    L = lum(f32(load('snow_02', 'diff', S))); B = blur(L, 24); B = (B - B.mean()) / max(1e-3, B.std())
    col = np.clip(old * (1 + 0.035 * B)[..., None], 0, 1)
    n = f32(load('snow_02', 'nor_gl', S)); nb = blur(n, 2.5); n = nb * 0.75 + n * 0.25   # the small twig dents softened
    n[..., 0:2] = 0.5 + (n[..., 0:2] - 0.5) * 0.8
    arm = f32(load('snow_02', 'arm', S)); arm[..., 2] = 0; arm[..., 1] = np.clip(arm[..., 1], 0.35, 0.9)
    save('gp_snow', img(col), img(n), img(arm), load('snow_02', 'disp', S, 'L'))
gp_snow()
