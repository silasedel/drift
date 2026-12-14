#!/usr/bin/env python3
# [env3] Italian cypress foliage card, generated (no source image): a clump of flat scale-leaf sprays (Cupressus sempervirens),
# each spray a forking frond of tiny overlapping scale segments, lit from above, darker inside the clump, lighter at the tips.
# 1024 px RGBA + an OpenGL normal map from the clump's height. Replaces the 512 px vine_cypress2 card (read as low-res blobs).
#   python3 -E -P tools/env/scripts/gen_cypress_card.py  ->  public/drift/tex/vine_cypress3_col.png, vine_cypress3_nrm.jpg
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OUT = R + '/public/drift/tex'
S = 2048; F = 1024   # drawn at 2x, saved at 1x
rnd = random.Random(7)
col = Image.new('RGBA', (S, S), (0, 0, 0, 0)); hgt = Image.new('L', (S, S), 0)
dc = ImageDraw.Draw(col); dh = ImageDraw.Draw(hgt)
DARK = np.array([12, 20, 12]); MID = np.array([44, 62, 34]); TIP = np.array([92, 112, 58])

def scale(x, y, a, L, W, depth, tone):
    # one scale segment: an elongated leaf-shaped polygon along angle a
    ca, sa = math.cos(a), math.sin(a)
    pts = []
    for k in range(9):
        t = k / 8; w = W * math.sin(math.pi * t) ** 0.8
        pts.append((x + ca * L * t - sa * w, y + sa * L * t + ca * w))
    for k in range(8, -1, -1):
        t = k / 8; w = W * math.sin(math.pi * t) ** 0.8
        pts.append((x + ca * L * t + sa * w, y + sa * L * t - ca * w))
    c = DARK + (MID - DARK) * tone if tone < 1 else MID + (TIP - MID) * (tone - 1)
    c = np.clip(c * (0.85 + 0.3 * rnd.random()), 0, 255).astype(int)
    dc.polygon(pts, fill=(int(c[0]), int(c[1]), int(c[2]), 255))
    dh.polygon(pts, fill=int(np.clip(90 + depth * 140 + rnd.random() * 25, 0, 255)))
    # highlight ridge along the scale
    dc.line([(x + ca * L * 0.15, y + sa * L * 0.15), (x + ca * L * 0.8, y + sa * L * 0.8)], fill=(int(min(255, c[0] * 1.35)), int(min(255, c[1] * 1.35)), int(min(255, c[2] * 1.3)), 255), width=1)

def frond(x, y, a, length, depth, level):
    # a spray: a chain of scales along a gently curving axis, forking into side sprays
    n = max(3, int(length / 9))
    seg = length / n
    for i in range(n):
        t = i / n
        tone = 0.1 + depth * 1.15 + t * 0.7
        scale(x, y, a + (rnd.random() - 0.5) * 0.25, seg * 1.55, seg * 0.42, depth + t * 0.25, tone)
        if level < 3 and i > 0 and rnd.random() < 0.55:
            side = 1 if (i % 2) else -1
            frond(x, y, a + side * (0.55 + rnd.random() * 0.35), length * (0.38 + rnd.random() * 0.2) * (1 - t * 0.5), depth + 0.05, level + 1)
        x += math.cos(a) * seg; y += math.sin(a) * seg
        a += (rnd.random() - 0.5) * 0.12

# the clump: sprays from a few hidden stems, mostly upward (a columnar cypress), inner ones first (darker, deeper)
cx, cy = S / 2, S * 0.98
for layer in range(4):
    for k in range(int(26 + layer * 10)):
        u = rnd.random()
        y0 = S * (0.95 - u * 0.85); w = S * 0.36 * math.sin(math.pi * min(1, (1 - u) * 1.1 + 0.05)) ** 0.7 * (1 - u * 0.35)
        x0 = cx + (rnd.random() - 0.5) * w * (0.4 + 0.25 * layer)
        a = -math.pi / 2 + (x0 - cx) / (S * 0.6) * 1.2 + (rnd.random() - 0.5) * 0.7
        frond(x0, y0, a, S * (0.12 + rnd.random() * 0.1) * (1 - u * 0.4), layer / 4 * 0.9, 1)

c = col.resize((F, F), Image.LANCZOS); h = hgt.resize((F, F), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
a = np.asarray(c).astype(np.float32)
# fill transparent texels with the clump's mean colour (no dark fringe in the mips)
m = a[..., 3] > 127
mean = a[m][:, :3].mean(0)
a[~m, :3] = mean
Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/vine_cypress3_col.png', optimize=True)
H = np.asarray(h).astype(np.float32) / 255
gx = np.roll(H, -1, 1) - np.roll(H, 1, 1); gy = np.roll(H, -1, 0) - np.roll(H, 1, 0)
k = 3.0; n = np.dstack([-gx * k, gy * k, np.ones_like(H)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8), 'RGB').save(f'{OUT}/vine_cypress3_nrm.jpg', quality=90)
print('ok', m.mean())
