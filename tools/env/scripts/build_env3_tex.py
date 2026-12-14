#!/usr/bin/env python3
# [env3] Texture sets for the environment pass 3 (Poly Haven scans, CC0, https://polyhaven.com/a/<id>, 2K JPG, downloaded
# Dec 13 2026 to the session scratchpad: <RAW>/<id>_{diff,nor_gl,arm,disp}_2k.jpg).
#   vl_cliff3  <- rock_face_04   a real vertical rock face (fractured, jointed), graded to weathered grey: the valley's walls and
#                                road cuts (was aerial_rocks_02, a top-down boulder field that smeared on the faces; tried and
#                                dropped: rock_face_03 read as flat plaster across a 40 m face, cliff_side's beds became evenly
#                                spaced contour stripes in the terrain's 4.8x copy)
#   python3 -E -P build_env3_tex.py <RAW dir> [source id] [vl_cliff3]
# Output: public/drift/tex/<name>_{col,nrm,arm,h}.jpg (1024 px: terrain.js packs its layers at 1024)
#   python3 -I tools/env/scripts/build_env3_tex.py <RAW dir> [name ...]
import os, sys
import numpy as np
from PIL import Image
RAW = sys.argv[1]
ONLY = set(a for a in sys.argv[2:] if a.startswith('vl_'))
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OUT = R + '/public/drift/tex'
S = 1024
def load(id, m, mode='RGB'): return Image.open(f'{RAW}/{id}_{m}_2k.jpg').convert(mode).resize((S, S), Image.LANCZOS)
def f32(im): return np.asarray(im).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def lum(c): return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722
def sat(c, k): L = lum(c)[..., None]; return L + (c - L) * k

SRC = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('vl_') else 'rock_face_04'
def vl_cliff3():
    if ONLY and 'vl_cliff3' not in ONLY: return
    c = f32(load(SRC, 'diff'))
    # pulled to a weathered grey with a little warmth left in the stains, contrast raised so the fractures still read across a 40 m face
    g = sat(c, 0.28) * np.array([1.0, 0.99, 0.96])
    L = lum(g)[..., None]; m = L.mean()
    g = np.clip(0.46 + (g - m) * 1.35, 0, 1)
    # the scan's broad light and dark bands (whole beds, ~0.3 of the tile) flattened: the terrain's 4.8x larger copy of the layer
    # turned them into evenly spaced contour stripes across whole mountainsides; the ledges and joints stay
    from scipy import ndimage as ndi
    lo = np.stack([ndi.gaussian_filter(g[..., i], S / 14, mode='wrap') for i in range(3)], -1)
    g = np.clip(g - lo + lo.mean((0, 1)), 0, 1)
    nrm = load(SRC, 'nor_gl')
    arm = f32(load(SRC, 'arm')); arm[..., 2] = 0; arm[..., 1] = np.clip(arm[..., 1], 0.6, 1)
    img(g).save(f'{OUT}/vl_cliff3_col.jpg', quality=88); nrm.save(f'{OUT}/vl_cliff3_nrm.jpg', quality=88)
    img(arm).save(f'{OUT}/vl_cliff3_arm.jpg', quality=88); load(SRC, 'disp', 'L').save(f'{OUT}/vl_cliff3_h.jpg', quality=92)
    print('vl_cliff3', SRC, S)
vl_cliff3()
