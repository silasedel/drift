#!/usr/bin/env python3
# [isl] Volcanic terrain layer sets for Volcano Island -> public/drift/tex/<name>_{col,nrm,arm,h}.jpg (1024 px, like the other layers)
#   basalt  <- rock_alpine (Poly Haven style set from the user's library): desaturated to near-black basalt, vesicles (gas pits) cut in
#   cinder  <- rock_ground (same library): dark scoria and ash, a little rust in the fines
# usage: python3 -I build_volcanic.py <library assets dir> <out dir>
import sys, os, random
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
S = 1024
rng = random.Random(7)

def load(p, mode='RGB'):
    return np.asarray(Image.open(p).convert(mode).resize((S, S), Image.LANCZOS), dtype=np.float32) / 255.0

def save(a, p, mode='RGB'):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), mode).save(p, quality=90, optimize=True)

def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def srgb(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - 0.055)

def blur(a, r):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'L')
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255.0

def tile_pits(n, rmin, rmax):
    """height offsets (<=0) of round pits on a tiling canvas"""
    h = np.zeros((S, S), np.float32)
    yy, xx = np.mgrid[0:S, 0:S]
    for _ in range(n):
        cx, cy, r = rng.random() * S, rng.random() * S, rmin + (rmax - rmin) * rng.random() ** 2.2
        R = int(r * 1.6) + 2
        x0, y0 = int(cx) - R, int(cy) - R
        sub = np.mgrid[y0:y0 + 2 * R, x0:x0 + 2 * R]
        dy, dx = sub[0] - cy, (sub[1] - cx) * (0.75 + 0.5 * rng.random())
        d = np.sqrt(dx * dx + dy * dy) / r
        pit = np.where(d < 1, -np.maximum(1 - d * d, 0) ** 0.6, 0).astype(np.float32)
        h[np.ix_(np.arange(y0, y0 + 2 * R) % S, np.arange(x0, x0 + 2 * R) % S)] = np.minimum(h[np.ix_(np.arange(y0, y0 + 2 * R) % S, np.arange(x0, x0 + 2 * R) % S)], pit)
    return h

def normal_from_h(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * k
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * k
    n = np.stack([-gx, gy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)

def combine_normals(base, detail):
    # whiteout blend of two tangent-space normals (both in -1..1)
    n = np.stack([base[..., 0] + detail[..., 0], base[..., 1] + detail[..., 1], base[..., 2] * detail[..., 2]], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)

def build(name, d, sat, gain, tint, pits, rough_add, height_src=None):
    col = lin(load(os.path.join(d, 'diff.jpg')))
    nrm = load(os.path.join(d, 'nor.jpg')) * 2 - 1
    arm = load(os.path.join(d, 'arm.jpg'))
    if height_src and os.path.exists(os.path.join(d, height_src)): h = load(os.path.join(d, height_src), 'L')
    else:
        lum = col.mean(-1); h = 0.6 * blur(lum / max(lum.mean(), 1e-3) * 0.5, 2) + 0.4 * blur(lum / max(lum.mean(), 1e-3) * 0.5, 9)
    lum = (col * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True)
    col = lum + (col - lum) * sat
    col = col / max(float(lum.mean()), 1e-4) * gain * np.array(tint, np.float32)
    col = gain * 1.7 * np.tanh(col / (gain * 1.7))                    # soft-clip pale veins: basalt has no marble streaks
    if pits:
        ph = tile_pits(*pits)
        pm = (ph < -0.02).astype(np.float32)
        col *= (1 - 0.8 * (-ph)[..., None])                          # pits are shadowed inside
        h = np.clip(h + ph * 0.35, 0, 1)
        nrm = combine_normals(nrm, normal_from_h(ph, 6.0))
        arm[..., 0] *= 1 - 0.5 * (-ph)
        arm[..., 1] = np.clip(arm[..., 1] + 0.08 * pm, 0, 1)
    arm[..., 1] = np.clip(arm[..., 1] + rough_add, 0.3, 1)
    arm[..., 2] = 0
    save(srgb(col), os.path.join(OUT, name + '_col.jpg'))
    save(nrm * 0.5 + 0.5, os.path.join(OUT, name + '_nrm.jpg'))
    save(arm, os.path.join(OUT, name + '_arm.jpg'))
    h = (h - h.min()) / max(h.max() - h.min(), 1e-4)
    save(h, os.path.join(OUT, name + '_h.jpg'), 'L')
    print(name, 'mean lin', float(col.mean()))

build('basalt', os.path.join(SRC, 'rb2/lib/tex/rock_alpine'), 0.18, 0.055, [1.0, 0.98, 0.97], (5200, 1.2, 5.5), 0.06, 'disp.jpg')
build('cinder', os.path.join(SRC, 'rb2/sara/tex/rock_ground'), 0.35, 0.06, [1.06, 0.97, 0.92], None, 0.0)
