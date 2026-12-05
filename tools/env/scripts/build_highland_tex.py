#!/usr/bin/env python3
# [highland] Highland Pass texture sets and sky, from Poly Haven scans (CC0, polyhaven.com), downloaded to
# /Users/silasedel/dw_overnight/downloads/highland/raw/ (2K jpg: <id>_{diff,nor_gl,arm,disp}_2k.jpg, the tonemapped sky jpg).
#   terrain layers (1024 px: terrain.js packs its layers at 1024)
#     hl_rock     <- mossy_rock          grey gneiss with lichen and moss: the crags and road cuts
#     hl_grass    <- grass_ground        tawny moor grass (deer grass / purple moor grass in autumn), graded from the olive scan
#     hl_heather  <- forest_leaves_02    recoloured to ling heather: dark woody brown, dull plum, flecks of faded bloom
#     hl_peat     <- brown_mud_02        black-brown peat hags and wet ground
#   props (2048 px)
#     hl_drystone <- castle_wall_slates  dry-stone walling (mortarless stacked slabs): the road walls, the bridges
#     hl_mossstone<- mossy_stone_wall    dark mossy rubble masonry: the castle ruin, the bothy, the bridge arches

#   sky: public/drift/art/sky_highland.jpg (2048x1024 equirect, the sun at the horizontal centre) <- kloppenheim_03_puresky,
#        re-projected so its sun sits 30 deg up (was 59), graded to a moody Highland sky: slate clouds, a washed-out blue
# Output: public/drift/tex/<name>_{col,nrm,arm,h}.jpg  (arm = R occlusion, G roughness, B metalness; nrm OpenGL +Y)
#   python3 -E -P tools/env/scripts/build_highland_tex.py
import os, sys
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
RAW = '/Users/silasedel/dw_overnight/downloads/highland/raw'
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OUT = R + '/public/drift/tex'

def load(id, m, S, mode='RGB'):
    return Image.open(f'{RAW}/{id}_{m}_2k.jpg').convert(mode).resize((S, S), Image.LANCZOS)

def f32(im): return np.asarray(im).astype(np.float32) / 255
def img(a, mode=None): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), mode)
def blur(a, r): return f32(img(a).filter(ImageFilter.GaussianBlur(r)))

def save(name, col, nrm, arm, h=None, q=88):
    col.save(f'{OUT}/{name}_col.jpg', quality=q); nrm.save(f'{OUT}/{name}_nrm.jpg', quality=q); arm.save(f'{OUT}/{name}_arm.jpg', quality=q)
    if h is not None: h.save(f'{OUT}/{name}_h.jpg', quality=92)
    print(name, col.size)

def tile_noise(S, cell, seed):
    # smooth tileable value noise in 0..1 (bilinear-upsampled random grid, wrapped)
    rng = np.random.default_rng(seed); n = max(2, S // cell); g = rng.random((n, n)).astype(np.float32)
    g = np.pad(g, ((0, 1), (0, 1)), mode='wrap')
    x = np.linspace(0, n, S, endpoint=False); i = np.floor(x).astype(int); f = x - i; f = f * f * (3 - 2 * f)
    a = g[i][:, i] * (1 - f)[None, :] + g[i][:, i + 1] * f[None, :]
    b = g[i + 1][:, i] * (1 - f)[None, :] + g[i + 1][:, i + 1] * f[None, :]
    return a * (1 - f)[:, None] + b * f[:, None]

def std_set(name, id, S, grade=None, rough=None, h=True):
    col = f32(load(id, 'diff', S))
    if grade: col = grade(col)
    nrm = load(id, 'nor_gl', S); arm = f32(load(id, 'arm', S))
    arm[..., 2] = 0
    if rough: arm[..., 1] = rough(arm[..., 1], col)
    hh = load(id, 'disp', S, 'L') if h else None
    save(name, img(col), nrm, img(arm), hh)
    return col

def lum(c): return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722
def sat(c, k): L = lum(c)[..., None]; return L + (c - L) * k

# ---------------------------------------------------------------------------------------------------------------- terrain
S = 1024
# crags: keep the grey stone and the yellow-green lichen, a touch cooler and darker (wet Highland gneiss)
std_set('hl_rock', 'mossy_rock', S, grade=lambda c: sat(c, 0.85) * np.array([0.92, 0.95, 0.98]),
        rough=lambda r, c: np.clip(r * 0.95, 0.4, 1))
# tawny moor grass: the olive scan pushed toward straw and russet (late-season purple moor grass / deer grass)
def tawny(c):
    L = lum(c); D = np.clip((L + 0.01) / (blur(L, 10) + 0.01), 0.4, 1.8)[..., None] ** 1.35   # the blade detail, kept and sharpened
    n = tile_noise(S, 160, 3)[..., None]; n2 = tile_noise(S, 48, 4)[..., None]
    straw = np.array([0.30, 0.33, 0.17]); russet = np.array([0.40, 0.33, 0.20]); olive = np.array([0.22, 0.29, 0.13])   # [highland2] the grass carpet: deep green-olive, tawny deer grass through it
    t = straw * (1 - n * 0.6) + russet * n * 0.6
    t = t * (1 - 0.5 * n2) + olive * 0.5 * n2
    return np.clip(t * D * (0.75 + 0.6 * blur(L, 10)[..., None] / max(1e-3, L.mean())) * 0.85, 0, 1)
std_set('hl_grass', 'grass_ground', S, grade=tawny, rough=lambda r, c: np.clip(r * 1.02, 0.6, 1))
# ling heather: dark woody stems and old growth, dull plum foliage, faded purple bloom on the crowns of the clumps
def heather(c):
    L = lum(c); H = L - blur(L, 6)                                  # crowns of the clumps: the bright local detail
    n1 = tile_noise(S, 128, 11); n2 = tile_noise(S, 40, 12)
    stem = np.array([0.17, 0.14, 0.12]); plum = np.array([0.33, 0.25, 0.25]); bloom = np.array([0.43, 0.3, 0.38]); fade = np.array([0.38, 0.31, 0.26])
    k = np.clip((L - 0.12) / 0.5, 0, 1)[..., None]
    base = stem * (1 - k) + plum * k
    fl = np.clip((H * 5 + (n1 - 0.5) * 1.4 + (n2 - 0.5) * 0.6), 0, 1)[..., None] * k * 0.8
    out = base * (1 - fl) + bloom * fl
    brown = np.clip((n1 - 0.62) * 3, 0, 1)[..., None] * 0.6         # patches gone over to brown
    out = out * (1 - brown) + fade * k * brown + stem * (1 - k) * brown
    return np.clip(out * (0.85 + 0.3 * L[..., None]), 0, 1)
std_set('hl_heather', 'forest_leaves_02', S, grade=heather, rough=lambda r, c: np.clip(r, 0.65, 1))
# peat: dark, a little wet in the hollows
std_set('hl_peat', 'brown_mud_02', S, grade=lambda c: sat(c, 0.8) * np.array([0.78, 0.72, 0.66]),
        rough=lambda r, c: np.clip(r * 0.9 - 0.08 * (1 - lum(c) / max(1e-3, lum(c).mean())), 0.3, 1))

# ---------------------------------------------------------------------------------------------------------------- props
S2 = 2048
# dry-stone: no mortar. The scan's pale lime joints (low in its displacement map) become deep shadowed gaps between the stones
def drystone(c):
    # the joints by colour: the lime is pale and yellow-beige, the stones grey to brown
    L = lum(c); yel = (c[..., 0] + c[..., 1]) * 0.5 - c[..., 2]
    m = np.clip((L - 0.4) / 0.12, 0, 1) * np.clip((yel - 0.085) / 0.06, 0, 1)
    m = np.clip(blur(m, 1.0) * 1.9 - 0.1, 0, 1)
    m = np.maximum(m, blur(m, 2.5) * 0.35)[..., None]                 # the gap's shadow reaches a little under the stone edges
    st = sat(c, 0.6) * np.array([0.98, 1.0, 1.02])
    return st * (1 - m) + np.array([0.05, 0.047, 0.043]) * m
std_set('hl_drystone', 'castle_wall_slates', S2, grade=drystone, rough=lambda r, c: np.clip(r, 0.7, 1), h=False)
std_set('hl_mossstone', 'mossy_stone_wall', S2, grade=lambda c: c * np.array([0.95, 0.97, 0.98]), h=False)

# ---------------------------------------------------------------------------------------------------------------- sky
src = f32(Image.open(f'{RAW}/kloppenheim_03_puresky.jpg').convert('RGB').resize((4096, 2048), Image.LANCZOS))
H0, W0 = src.shape[:2]
SUN_X, SUN_E, OUT_E = 1221 / 2048, 59.0, 30.0
OH, OW = 1024, 2048
e = 90 - (np.arange(OH) + 0.5) / OH * 180
p = np.log(SUN_E / 90) / np.log(OUT_E / 90)                         # e_src = 90 (e / 90)^p maps 30 deg to 59 deg
esrc = np.where(e >= 0, 90 * np.clip(e / 90, 0, 1) ** p, e)
rows = (90 - esrc) / 180 * H0 - 0.5
cols = ((np.arange(OW) + 0.5) / OW + SUN_X - 0.5) % 1.0 * W0 - 0.5
r0 = np.clip(np.floor(rows).astype(int), 0, H0 - 2); fr = (rows - r0)[:, None, None]
c0 = np.floor(cols).astype(int) % W0; c1 = (c0 + 1) % W0; fc = (cols - np.floor(cols))[None, :, None]
o = (src[r0][:, c0] * (1 - fc) + src[r0][:, c1] * fc) * (1 - fr) + (src[r0 + 1][:, c0] * (1 - fc) + src[r0 + 1][:, c1] * fc) * fr
lin = o ** 2.2
L = lum(lin)[..., None]
bl = lin.max(2, keepdims=True) - lin.min(2, keepdims=True)
cloud = np.clip(1 - bl / (lin.max(2, keepdims=True) + 1e-3) * 2.2, 0, 1)   # grey = cloud, saturated = clear sky
# slate undersides: the darker parts of the clouds go cool grey, the clear blue is washed toward a pale steel
g = lin * (1 - cloud) * 0.85 + (L * np.array([0.93, 0.97, 1.04])) * cloud
g = sat(g, 0.72)
ee = np.clip(e, 0, 90)[:, None, None]
g = g * (0.62 + 0.3 * np.exp(-ee / 14))                            # darker overhead: a heavy cloud deck, brighter at the horizon
Lg = lum(g)[..., None]; g = Lg + (g - Lg) * 1.0; g = np.clip((g - 0.5 * Lg.mean()) * 1.18 + 0.5 * Lg.mean(), 0, None)   # more contrast in the cloud forms
az = ((np.arange(OW) + 0.5) / OW - 0.5) * 360
warm = np.exp(-(az / 30) ** 2)[None, :, None] * np.exp(-np.abs(ee - OUT_E) / 22)
g = g * (1 + warm * np.array([0.10, 0.05, -0.02]))                 # the sun's side faintly warm
below = (e < 0)[:, None, None]
g = np.where(below, g * 0.6, g)
out = np.clip(g, 0, 1) ** (1 / 2.2)
img(out).save(R + '/public/drift/art/sky_highland.jpg', quality=92)
print('sky ok', out.shape, 'p', round(p, 3))
