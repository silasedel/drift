# [sak] Tunnel textures for Sakura Pass from the user's library (Southline Models/Textures):
#   concrete_streak : a weathered cast-concrete wall panel with rain streaks and leak stains (Concrete 1, Dirty Concrete 1,
#                     the lower-left panel), made to tile left-right; normal and AO/roughness derived from the photo
#   shotcrete       : grey poured / sprayed concrete (Concrete 3 PBR: colour, DX normal flipped to GL, AO, roughness)
# Output: public/drift/tex/<name>_{col,nrm,arm}.jpg   (arm = R ambient occlusion, G roughness, B metalness)
import os, sys
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
LIB = '/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/Models/Textures'
OUT = os.path.join(os.path.dirname(__file__), '../../../public/drift/tex')

def save(name, col, nrm, arm, q=88):
    col.save(f'{OUT}/{name}_col.jpg', quality=q); nrm.save(f'{OUT}/{name}_nrm.jpg', quality=q); arm.save(f'{OUT}/{name}_arm.jpg', quality=q)
    print(name, col.size)

def normal_from_height(h, strength):
    gy, gx = np.gradient(h)
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8))

def tile_x(a, band):
    # cross-fade the last `band` columns into the first ones so the panel repeats left-right without a seam
    w = a.shape[1]; out = a[:, :w - band].copy().astype(np.float32); k = np.linspace(0, 1, band)[None, :, None] if a.ndim == 3 else np.linspace(0, 1, band)[None, :]
    out[:, :band] = a[:, w - band:].astype(np.float32) * (1 - k) + a[:, :band].astype(np.float32) * k
    return out

# ---- concrete_streak
src = Image.open(f'{LIB}/Concrete 1 - Dirty Leaking Concrete Wall Panel With Rain Streaks/textures/Dirty Concrete 1 Color.jpeg').convert('RGB')
W = src.width
panel = src.crop((int(0.378 * W), int(0.672 * W), int(0.648 * W), int(0.958 * W)))   # the streaked panel at the bottom left (right half)
panel = panel.resize((1100, 1024), Image.LANCZOS)
a = np.asarray(panel).astype(np.float32)
a = tile_x(a, 76)
col = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)
L = np.asarray(col.convert('L')).astype(np.float32) / 255
hp = L - np.asarray(Image.fromarray((L * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255
nrm = normal_from_height(np.asarray(Image.fromarray(((hp + 0.5) * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255, 9.0)
ao = np.clip(0.75 + hp * 2.2 + (L - L.mean()) * 0.5, 0.35, 1)
rough = np.clip(0.86 - (L - L.mean()) * 0.25 - np.clip(-hp, 0, 1) * 0.3, 0.55, 0.98)
arm = Image.fromarray((np.dstack([ao, rough, np.zeros_like(ao)]) * 255).astype(np.uint8))
save('concrete_streak', col, nrm, arm)

# ---- shotcrete
d = f'{LIB}/Concrete 3 - Gray Poured Concrete PBR'
S = 1024
col = Image.open(f'{d}/Concrete Color.jpg').convert('RGB').resize((S, S), Image.LANCZOS)
nr = np.asarray(Image.open(f'{d}/Concrete Normal DX.jpg').convert('RGB').resize((S, S), Image.LANCZOS)).copy(); nr[..., 1] = 255 - nr[..., 1]
ao = np.asarray(Image.open(f'{d}/Concrete AO.jpg').convert('L').resize((S, S), Image.LANCZOS))
ro = np.asarray(Image.open(f'{d}/Concrete Roughness.jpg').convert('L').resize((S, S), Image.LANCZOS))
arm = Image.fromarray(np.dstack([ao, ro, np.zeros_like(ao)]).astype(np.uint8))
save('shotcrete', col, Image.fromarray(nr), arm)
