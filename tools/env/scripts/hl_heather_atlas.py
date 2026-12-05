#!/usr/bin/env python3
# [bgv2] Highland Pass moor cover from the user's ChatGPT atlas (3 heather clumps, 3 bracken fronds, 2 moor-grass tufts):
# finds each plant (connected alpha), cleans the cut-out fringe (colour bled out under the transparent texels so mip levels
# do not pick up a dark / pale halo, the alpha's soft fringe tightened), and writes a 1024 RGBA atlas plus the plant rects.
#   python3 -I tools/env/scripts/hl_heather_atlas.py <in.png> <out.png>      -> prints JSON [[kind, u0, v0, u1, v1, aspect], ...]
import sys, json
import numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); W, H = im.size
a = np.asarray(im).astype(np.float32) / 255.0
al = a[..., 3]
# components on a coarse grid (8 px), 8-connected
g = 6; gw, gh = (W + g - 1) // g, (H + g - 1) // g
occ = np.zeros((gh, gw), bool)
for j in range(gh):
    for i in range(gw):
        occ[j, i] = al[j * g:(j + 1) * g, i * g:(i + 1) * g].mean() > 0.55
lab = np.zeros((gh, gw), int); n = 0
for j in range(gh):
    for i in range(gw):
        if occ[j, i] and not lab[j, i]:
            n += 1; st = [(j, i)]; lab[j, i] = n
            while st:
                y, x = st.pop()
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        yy, xx = y + dy, x + dx
                        if 0 <= yy < gh and 0 <= xx < gw and occ[yy, xx] and not lab[yy, xx]: lab[yy, xx] = n; st.append((yy, xx))
rects = []
for k in range(1, n + 1):
    ys, xs = np.nonzero(lab == k)
    if len(ys) < 40: continue
    x0, x1, y0, y1 = xs.min() * g, min(W, (xs.max() + 1) * g), ys.min() * g, min(H, (ys.max() + 1) * g)
    rgb = a[y0:y1, x0:x1, :3]; m = al[y0:y1, x0:x1] > 0.5
    r, gg, b = [float(rgb[..., c][m].mean()) for c in range(3)]
    kind = 'heather' if r > gg * 1.05 and b > gg * 0.9 else 'bracken' if r > gg * 1.15 else 'grass'
    rects.append([kind, x0, y0, x1, y1])
# fringe: bleed colour outward (repeated max-alpha-weighted blur) under transparent texels
rgb = a[..., :3].copy(); w = (al > 0.5).astype(np.float32)
acc = rgb * w[..., None]; ww = w.copy()
for it in range(24):
    accI = Image.fromarray(np.uint8(np.clip(acc / np.maximum(ww[..., None], 1e-4), 0, 1) * 255));
    blur = np.asarray(accI.filter(ImageFilter.BoxBlur(2))).astype(np.float32) / 255.0
    wb = np.asarray(Image.fromarray(np.uint8(np.clip(ww, 0, 1) * 255)).filter(ImageFilter.BoxBlur(2))).astype(np.float32) / 255.0
    fill = (ww < 0.5) & (wb > 0.02)
    acc[fill] = blur[fill]; ww[fill] = 1.0
rgb = np.where((al > 0.5)[..., None], rgb, np.clip(acc, 0, 1))
alpha = np.clip((al - 0.25) / 0.5, 0, 1)   # the soft fringe tightened (it carried the background it was cut from)
outim = Image.fromarray(np.uint8(np.dstack([rgb, alpha]) * 255), 'RGBA').resize((1024, 1024), Image.LANCZOS)
outim.save(out, optimize=True)
print(json.dumps([[k, round(x0 / W, 4), round(1 - y1 / H, 4), round(x1 / W, 4), round(1 - y0 / H, 4), round((x1 - x0) / (y1 - y0), 3)] for k, x0, y0, x1, y1 in rects]))
