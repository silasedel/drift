#!/usr/bin/env python3
# [assets] The shipping-containers pack paints real shipping-line names (CHINA SHIPPING, YANG MING, their logos and owner
# codes) on the long side panels of the Green / Blue / White boxes. Remove them: inside each side panel the corrugation runs
# along the rows, so every pixel that differs strongly from its row's median paint is "lettering"; each lettering run of a row
# is replaced by a clean run of the SAME row further along the panel (same corrugation phase), with a feathered seam. The
# same replacement is applied to the colour, roughness and normal maps. Red has only fictional lettering and is copied as is.
#   python3 -I clean_container_tex.py <pack textures dir> <out dir> [size]
import sys, os
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
src, out = sys.argv[1], sys.argv[2]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 4096
os.makedirs(out, exist_ok=True)
F = N / 4096
PANELS = [(40, 925, 830, 3270), (1840, 2750, 830, 3270)]   # x0, x1, y0, y1 of the two long sides (4096 px layout)
def ld(name, mode):
    im = Image.open(os.path.join(src, name)).convert(mode)
    if im.size[0] != N: im = im.resize((N, N), Image.LANCZOS)
    return np.asarray(im).astype(np.float32)
for c in ['Red', 'Green', 'White', 'Blue']:
    col, rough, nrm = ld(c + '_Base_color.png', 'RGB'), ld(c + '_Roughness.png', 'L'), ld(c + '_Normal_OpenGL.png', 'RGB')
    fixed = 0
    if c != 'Red':
        lum = col @ np.array([0.299, 0.587, 0.114], np.float32)
        for (x0, x1, y0, y1) in PANELS:
            x0, x1, y0, y1 = int(x0 * F), int(x1 * F), int(y0 * F), int(y1 * F)
            P = lum[y0:y1, x0:x1]; med = np.median(P, axis=1, keepdims=True)
            def grow(m, r):   # grow the mask so anti-aliased letter edges and paint chips go too
                f = m.copy()
                for d in range(1, r + 1):
                    m[d:, :] |= f[:-d, :]; m[:-d, :] |= f[d:, :]; m[:, d:] |= f[:, :-d]; m[:, :-d] |= f[:, d:]
                return m
            m = grow(np.abs(P - med) > 22, max(2, int(6 * F)))
            hard = grow(np.abs(P - med) > 45, max(2, int(10 * F)))   # the source run only has to be free of real lettering (grime spots are fine)
            W = x1 - x0
            for yy in range(y1 - y0):
                row = m[yy]; xs = np.flatnonzero(row)
                if not len(xs): continue
                runs = np.split(xs, np.flatnonzero(np.diff(xs) > 1) + 1)
                for run in runs:
                    a, b = run[0], run[-1] + 1; L = b - a; pad = int(8 * F)
                    best = None
                    for d in sorted(range(-W, W), key=abs):
                        if abs(d) < L + pad: continue
                        if a + d - pad < 0 or b + d + pad > W: continue
                        if hard[yy, a + d - pad:b + d + pad].any() or row[a + d:b + d].sum() > 0.5 * L: continue
                        best = d; break
                    if best is None:   # no clean run on this row: the row's median paint (keeps the corrugation shading of the row)
                        Y = y0 + yy; X0 = x0 + a; X1 = x0 + b; ok = ~row
                        if ok.sum() < 8: continue
                        for arr in (col, nrm): arr[Y, X0:X1] = np.median(arr[Y, x0:x1][ok], axis=0)
                        rough[Y, X0:X1] = np.median(rough[Y, x0:x1][ok]); fixed += L; continue
                    aa, bb = max(0, a - pad), min(W, b + pad); w = np.ones(bb - aa, np.float32)
                    ramp = np.linspace(0, 1, pad + 2)[1:-1]
                    if a - aa > 0: w[:a - aa] = ramp[-(a - aa):]
                    if bb - b > 0: w[-(bb - b):] = ramp[::-1][:bb - b]
                    Y = y0 + yy; X0 = x0 + aa; X1 = x0 + bb; S0 = X0 + best; S1 = X1 + best
                    for arr in (col, nrm):
                        arr[Y, X0:X1] = arr[Y, X0:X1] * (1 - w[:, None]) + arr[Y, S0:S1] * w[:, None]
                    rough[Y, X0:X1] = rough[Y, X0:X1] * (1 - w) + rough[Y, S0:S1] * w
                    fixed += L
    Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(os.path.join(out, c + '_Base_color.png'))
    Image.fromarray(np.clip(rough, 0, 255).astype(np.uint8)).save(os.path.join(out, c + '_Roughness.png'))
    Image.fromarray(np.clip(nrm, 0, 255).astype(np.uint8)).save(os.path.join(out, c + '_Normal_OpenGL.png'))
    print(c, 'replaced px', fixed)
for n in ('Cargo_Metallic.png', 'Cargo_Mixed_AO.png'):
    im = Image.open(os.path.join(src, n)).convert('L'); im = im.resize((N, N), Image.LANCZOS) if im.size[0] != N else im; im.save(os.path.join(out, n))
