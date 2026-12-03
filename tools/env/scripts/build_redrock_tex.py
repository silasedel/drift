#!/usr/bin/env python3
# [rr] Red Rock terrain layer sets -> public/drift/tex/<name>_{col,nrm,arm,h}.jpg (1024 px, like the other layers).
# All sources are Poly Haven scans (CC0) found in the user's other projects:
#   navajo_cliff   <- cliff_side (layered sedimentary cliff, beds run along U): recoloured to Navajo / Wingate orange-red
#   desert_pave    <- dry_ground_rocks: desert pavement, pebbles in packed reddish fines
#   mud_cracked    <- mud_cracked_dry_03: cracked clay of the wash floors, warmed toward the local red silt
#   desert_gravel  <- rock_04: coarse grey-tan grit for the road shoulder (graded gravel, tire-worn)
# usage: python3 -I build_redrock_tex.py <out dir>
import sys, os
import numpy as np
from PIL import Image, ImageFilter

OUT = sys.argv[1]
S = 1024
HOME = os.path.expanduser('~/Downloads/Apps_Games')
ATARI = HOME + '/SilasStories/01-atari-burial/assets/ph/tex'
RB2 = HOME + '/BusinessRabbitHole/21-gta6-pc/assets/rb2'


def load(p, mode='RGB'):
    return np.asarray(Image.open(p).convert(mode).resize((S, S), Image.LANCZOS), dtype=np.float32) / 255.0


def save(a, p, mode='RGB'):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), mode).save(p, quality=90, optimize=True)


def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def srgb(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - 0.055)


def blur(a, r):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'L')
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255.0


def recolor(col, target, keep=0.3, contrast=1.0):
    """keep the photo's light/dark detail, move its mean colour onto target (sRGB), keep a share of its own hue variation"""
    c = lin(col); L = c @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    mL = L.mean(); d = (L / max(mL, 1e-4)) ** contrast
    ratio = c / np.maximum(L[..., None], 1e-4); ratio /= ratio.reshape(-1, 3).mean(0)
    t = lin(np.array(target, np.float32))
    out = t * d[..., None] * (1 + (ratio - 1) * keep)
    return srgb(out)


def flatten(col, r=48, amt=0.6):
    """take out the large blotches a scan carries (they repeat visibly on terrain); fine detail stays"""
    c = lin(col); low = np.stack([blur(srgb(c[..., i]), r) for i in range(3)], -1); low = lin(low)
    m = low.reshape(-1, 3).mean(0)
    return srgb(c * (1 - amt + amt * m / np.maximum(low, 1e-4)))


def height_from(lum):
    h = blur(lum, 1.2) - blur(lum, 24) * 0.8
    h = (h - h.min()) / max(h.max() - h.min(), 1e-4)
    return h


def build(name, src, target, keep=0.3, contrast=1.0, rough=None, flat=0.6, hsrc=None):
    col = load(src + '/diff.jpg'); nrm = load(src + '/nor.jpg'); arm = load(src + '/arm.jpg')
    col = flatten(col, 48, flat)
    col = recolor(col, target, keep, contrast)
    if rough is not None: arm[..., 1] = np.clip(arm[..., 1] * 0.4 + rough * 0.6, 0, 1)
    arm[..., 2] = 0
    if hsrc and os.path.exists(src + '/' + hsrc): h = load(src + '/' + hsrc, 'L')
    else: h = height_from(load(src + '/diff.jpg', 'L'))
    h = (h - h.min()) / max(h.max() - h.min(), 1e-4)
    save(col, f'{OUT}/{name}_col.jpg'); save(nrm, f'{OUT}/{name}_nrm.jpg'); save(arm, f'{OUT}/{name}_arm.jpg'); save(h, f'{OUT}/{name}_h.jpg', 'L')
    print(name, 'mean', np.round(col.reshape(-1, 3).mean(0), 3))


build('navajo_cliff', RB2 + '/lib/tex/rock_cliff', [0.70, 0.40, 0.25], keep=0.35, contrast=1.05, rough=0.85, flat=0.35, hsrc='disp.jpg')
build('desert_pave', ATARI + '/dry_ground_rocks', [0.66, 0.45, 0.32], keep=0.45, contrast=1.0, rough=0.9, flat=0.7)
build('mud_cracked', ATARI + '/mud_cracked_dry_03', [0.71, 0.50, 0.37], keep=0.3, contrast=1.1, rough=0.88, flat=0.7, hsrc='disp.jpg')
build('desert_gravel', RB2 + '/sara/tex/rock_04', [0.56, 0.47, 0.40], keep=0.35, contrast=1.0, rough=0.9, flat=0.7)
