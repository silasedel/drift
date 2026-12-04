# builds the driver's compact clothes atlas (2048 x 1024) from the Southline library atlasC (CC0 MakeHuman assets):
# the casualsuit05 tile recolored (black field jacket, off-white shirt, dark slim denim), hair, shoes, eyes, brows
#   python3 tools/driver/build_atlas.py <Southline>/public/assets/humans/atlasC.webp public/drift/driver/atlas.webp
# (BOX must match ATLAS in src/drift/driver.js; skin.jpg is the library atlasS.jpg tile (3072, 0, 4096, 1024))
import numpy as np, json, sys
from PIL import Image
from scipy import ndimage as nd
src = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(np.float32) / 255.0
OUT = np.zeros((1024, 2048, 4), np.float32)
# name: (sx0, sy0, sx1, sy1) source px in the 4096 atlas -> (dx, dy) in the new one
BOX = {
  'suit': ((3100, 3332, 3845, 4093), (0, 0)),
  'hair': ((1934, 1906, 2582, 2552), (760, 0)),
  'shoes': ((1810, 1511, 2207, 1898), (1420, 0)),
  'eyes': ((3227, 798, 3623, 999), (1420, 400)),
  'brows': ((1054, 862, 1247, 975), (1420, 620)),
}
def lum(a): return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11
def recolor_suit(t):
    rgb, al = t[..., :3], t[..., 3]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    solid = (lum(rgb) > 0.05) & (al > 0.5)
    lab, n = nd.label(nd.binary_closing(solid, iterations=2))
    blue = (b > r + 0.06) & (b > g) & solid
    red = (r > g + 0.12) & solid
    kind = np.zeros(n + 1, np.int32)      # 0 jacket, 1 shirt, 2 jeans
    for i in range(1, n + 1):
        m = (lab == i) & solid; c = m.sum()
        if c == 0: continue
        if blue[m].mean() > 0.4: kind[i] = 2
        elif red[m].mean() > 0.06: kind[i] = 1
    K = kind[lab]
    L = lum(rgb)
    out = rgb.copy()
    def apply(mask, base, k, lo, hi, blur):
        if not mask.any(): return
        Lm = np.where(mask, L, 0.0); w = nd.gaussian_filter(mask.astype(np.float32), blur) + 1e-4
        avg = nd.gaussian_filter(Lm, blur) / w
        det = np.clip((np.maximum(L, 1e-3) / np.maximum(avg, 1e-3)) ** k, lo, hi)
        out[mask] = (np.array(base)[None, :] * det[mask][:, None])
    # jacket: matte black cotton with its seams, flaps and folds
    apply((K == 0) & solid, (0.135, 0.138, 0.140), 0.9, 0.55, 1.45, 6)
    # shirt: the stripes go, an off-white cotton shirt (only the folds and seams of a heavily blurred luminance stay)
    m = (K == 1) & solid
    if m.any():
        Ls = nd.gaussian_filter(np.where(m, L, 0), 5) / (nd.gaussian_filter(m.astype(np.float32), 5) + 1e-4)
        avg = nd.gaussian_filter(np.where(m, Ls, 0), 30) / (nd.gaussian_filter(m.astype(np.float32), 30) + 1e-4)
        det = np.clip((Ls / np.maximum(avg, 1e-3)) ** 0.6, 0.85, 1.1)
        rng = np.random.default_rng(3); noise = 1 + (nd.gaussian_filter(rng.random(L.shape), 0.7) - 0.5) * 0.08
        out[m] = np.array((0.80, 0.79, 0.76))[None, :] * (det * noise)[m][:, None]
    # jeans: dark rinse denim, no fades or patch (the leather label is flattened first)
    m = (K == 2) & solid
    if m.any():
        notblue = m & ~blue
        Lj = L.copy(); Lj[notblue] = np.median(L[m & blue])
        Lm = np.where(m, Lj, 0.0); w = nd.gaussian_filter(m.astype(np.float32), 25) + 1e-4
        avg = nd.gaussian_filter(Lm, 25) / w
        det = np.clip((np.maximum(Lj, 1e-3) / np.maximum(avg, 1e-3)) ** 0.75, 0.7, 1.3)
        out[m] = np.array((0.105, 0.115, 0.145))[None, :] * det[m][:, None]
    t = t.copy(); t[..., :3] = out
    return t
for name, ((x0, y0, x1, y1), (dx, dy)) in BOX.items():
    t = src[y0:y1, x0:x1].copy()
    if name == 'suit': t = recolor_suit(t)
    if name == 'shoes':   # black leather derby -> dark brown-black leather, a little less shine in the texture
        L = lum(t[..., :3]); t[..., :3] = np.clip(L[..., None] * np.array((1.05, 0.93, 0.82))[None, None, :] * 0.95, 0, 1)
    OUT[dy:dy + (y1 - y0), dx:dx + (x1 - x0)] = t
img = Image.fromarray((np.clip(OUT, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
img.save(sys.argv[2], 'WEBP', quality=90, method=6)
print(json.dumps({k: [list(v[0]), list(v[1])] for k, v in BOX.items()}))
