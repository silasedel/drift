#!/usr/bin/env python3
# [sak] Sakura Pass tunnel lining texture from the user's library (Southline Models/Textures, photo scans):
#   tunnel_lining : smooth cast-in-place concrete of an NATM lining (Concrete 2, Gallery Concrete 2: the panel, its own scanned
#                   normal), tiled both ways, 3 m tile, 2048 px. Ring joints, soot, leak stains and efflorescence are laid over
#                   it in the game's shader (dress_sakura.js), so they follow the real geometry instead of repeating with the tile.
# Output: public/drift/tex/tunnel_lining_{col,nrm,arm}.jpg
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from texlib import *
from PIL import Image
OUT = os.path.join(os.path.dirname(__file__), '../../../public/drift/tex')
D = MOD + 'Textures/Concrete 2 - Dark Gallery Concrete Slab Scan/textures/'
box = lambda W: (int(0.06 * W), int(0.335 * W), int(0.70 * W), int(0.975 * W))
ci = Image.open(D + 'Gallery Concrete 2 Color.jpeg').convert('RGB'); ni = Image.open(D + 'Gallery Concrete 2 Normal.jpg').convert('RGB')
N = 2048
col = np.asarray(ci.crop(box(ci.width)).resize((N, N), Image.LANCZOS), np.float32) / 255
nrm = np.asarray(ni.crop(box(ni.width)).resize((N, N), Image.LANCZOS), np.float32) / 255
col = delight(col, 0.85, 0.12)                      # the scan's soft light falloff out, so it repeats quietly
col = make_tileable(col, 0.16); nrm = to_gl(make_tileable(nrm, 0.16), 'gallery')
col = set_lum(col, 0.30, sat=0.55, contrast=1.05)   # a light, slightly warm grey (lining concrete), the tint comes from the material
L = lum(s2l(col)); hp = L - blur(L, 6)
nrm = normal_strength(blend_normals(nrm, height_to_normal(blur(hp, 0.7), 6.0), 0.6), 1.2)
ao = np.clip(0.86 + hp * 3.0, 0.45, 1.0); rough = np.clip(0.82 - (L - L.mean()) * 0.4, 0.6, 0.95)
write_set(OUT, 'tunnel_lining', col, nrm, arm(ao, rough, 0.0), N)
